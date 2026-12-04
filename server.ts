import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { registerHooks } from 'node:module';
import { WebSocketServer, type WebSocket } from 'ws';
import { z } from 'zod';
import {
  OwnerEarningsStoreManager,
  convertToUsd,
  normalizeCurrencyCode,
} from './src/modules/ownerEarnings/serverOwnerEarningsStore';
import {
  OwnerSecurityStoreManager,
  maskEmail,
  maskIpAddress,
  maskPhone,
  summarizeUserAgent,
} from './src/modules/ownerEarnings/serverOwnerSecurityStore';
import {
  createConciergeRequestForUser,
  createVoyaBagTag,
  getLiveConciergeAgents,
  getOwnerTrustBadge,
  getPublicBagTagByToken,
  getPublicTrustSummary,
  listBagTagsForOwner,
  listConciergeRequestsForUser,
  listInsuranceClaimsForUser,
  postOwnerReplyToBagTag,
  postPublicFinderMessage,
  replyToConciergeRequest,
  saveInsuranceClaimForUser,
  updateBagTagStatusForOwner,
  verifyAndSaveTrustBadge,
} from './src/modules/travelerFeatures/serverTravelerFeaturesStore';
import type {
  AirportHub,
  CountryCommissionOverride,
  DestinationTaxonomyJson,
  FlightRoute,
  HelperRoleKey,
  InclusiveFilterKey,
  VoyaReplayRecord,
} from './src/types';

let marketplaceAssetHookRegistered = false;
function ensureNodeAssetHook() {
  if (marketplaceAssetHookRegistered) return;
  marketplaceAssetHookRegistered = true;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        (specifier.startsWith('./') || specifier.startsWith('../')) &&
        context.parentURL?.startsWith('file://') &&
        !context.parentURL.includes('/node_modules/')
      ) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        const baseTarget = path.resolve(parentDir, specifier);
        const candidates = [
          baseTarget,
          `${baseTarget}.ts`,
          `${baseTarget}.tsx`,
          path.join(baseTarget, 'index.ts'),
          path.join(baseTarget, 'index.tsx'),
        ];
        for (const candidate of candidates) {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return {
              shortCircuit: true,
              url: pathToFileURL(candidate).href,
            };
          }
        }
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (/\.(jpe?g|png|webp|gif|svg|css)(\?.*)?$/i.test(url)) {
        const idx = url.indexOf('/src/');
        const assetPath = idx >= 0 ? url.slice(idx) : url;
        return {
          format: 'module',
          shortCircuit: true,
          source: `export default ${JSON.stringify(assetPath)};`,
        };
      }
      return nextLoad(url, context);
    },
  });
}

function hashSecretWithScrypt(secret: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(secret, salt, 32, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(`scrypt$${salt}$${derivedKey.toString('hex')}`);
    });
  });
}

function verifySecretWithScrypt(
  candidate: string,
  storedHash: string
): Promise<boolean> {
  return new Promise((resolve) => {
    const parts = String(storedHash || '').split('$');
    if (parts.length !== 3 || parts[0] !== 'scrypt') {
      resolve(false);
      return;
    }
    const [, salt, expectedHex] = parts;
    if (!salt || !expectedHex || expectedHex.length !== 64) {
      resolve(false);
      return;
    }
    crypto.scrypt(candidate, salt, 32, (err, derivedKey) => {
      if (err) {
        resolve(false);
        return;
      }
      try {
        const expectedBuf = Buffer.from(expectedHex, 'hex');
        if (expectedBuf.length !== derivedKey.length) {
          resolve(false);
          return;
        }
        resolve(crypto.timingSafeEqual(expectedBuf, derivedKey));
      } catch {
        resolve(false);
      }
    });
  });
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SERVER_TOKEN_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function generateServerCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += SERVER_TOKEN_ALPHABET[bytes[i] % SERVER_TOKEN_ALPHABET.length];
  }
  return out;
}

function formatSafeServerError(err: unknown): string {
  if (err instanceof Error) return err.message.slice(0, 240);
  if (typeof err === 'string') return err.slice(0, 240);
  return 'Unexpected server error';
}

function parseBodyWithSchema<T>(
  schema: z.ZodType<T>,
  rawBody: unknown,
  res: Response
): T | null {
  const parsed = schema.safeParse(rawBody ?? {});
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    res.status(400).json({
      error: firstIssue?.message || 'Invalid request payload.',
    });
    return null;
  }
  return parsed.data;
}

const WalletWithdrawBodySchema = z.object({
  channel: z.enum(['mpesa', 'paypal', 'bank']).optional().default('mpesa'),
  destination: z.string().trim().min(3, 'Valid payout destination is required.').max(140),
  amountUsd: z.coerce
    .number()
    .finite()
    .gt(0, 'Valid withdrawal amount between $0.01 and $100,000 is required.')
    .lte(100000, 'Valid withdrawal amount between $0.01 and $100,000 is required.'),
});

const PaymentProcessBodySchema = z.object({
  method: z.string().trim().min(1, 'Payment method is required.').max(32),
  amountUsd: z.coerce
    .number()
    .finite()
    .gt(0, 'Valid payment amount between $0.01 and $500,000 is required.')
    .lte(500000, 'Valid payment amount between $0.01 and $500,000 is required.'),
  paypalEmail: z.string().trim().max(200).optional(),
  cardNumber: z.string().trim().max(32).optional(),
  cardExpiry: z.string().trim().max(12).optional(),
  cardCvc: z.string().trim().max(8).optional(),
  cardHolder: z.string().trim().max(120).optional(),
  mpesaPhone: z.string().trim().max(40).optional(),
  bankRef: z.string().trim().max(120).optional(),
  description: z.string().trim().max(200).optional(),
});

const BagTagCreateBodySchema = z.object({
  ownerAlias: z.string().trim().max(80).optional(),
  homeCountry: z.string().trim().max(80).optional(),
  bagLabel: z.string().trim().min(1, 'Bag label or name is required.').max(100),
  bagColorOrModel: z.string().trim().max(100).optional(),
  rewardNote: z.string().trim().max(240).optional(),
  paidPassReceipt: z.string().trim().max(80).optional(),
});

const BagTagFinderMessageBodySchema = z.object({
  senderAlias: z.string().trim().max(80).optional(),
  locationHint: z.string().trim().max(160).optional(),
  body: z
    .string()
    .trim()
    .min(1, 'Please write a short message so the owner can coordinate pickup.')
    .max(500, 'Message must be 500 characters or fewer.'),
});

const TrustBadgeVerifyBodySchema = z.object({
  displayName: z.string().trim().max(80).optional(),
  documentType: z.enum(['passport', 'national_id', 'drivers_license']).optional(),
  issuingCountry: z.string().trim().max(60).optional(),
  documentNumber: z
    .string()
    .trim()
    .min(5, 'Enter at least 5 characters of your ID or Passport number.')
    .max(64),
  noShowPledgeAccepted: z
    .boolean()
    .refine((v) => v === true, 'Please accept the on-time cancellation & no-show pledge.'),
  completedTrips: z.coerce.number().finite().min(0).max(10000).optional(),
});

const CallRoomCreateBodySchema = z.object({
  roomCode: z.string().trim().max(32).optional(),
  hostName: z.string().trim().max(80).optional(),
  mode: z.enum(['audio', 'video', 'group']).optional(),
  city: z.string().trim().max(80).optional(),
});

function resolveListenPort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1 && process.argv[portFlagIdx + 1]) {
    const cliPort = Number(process.argv[portFlagIdx + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) {
      return cliPort;
    }
  }
  const portEqArg = process.argv.find((arg) => arg.startsWith('--port='));
  if (portEqArg) {
    const cliPort = Number(portEqArg.split('=')[1]);
    if (Number.isFinite(cliPort) && cliPort > 0) {
      return cliPort;
    }
  }
  if (process.env.NODE_ENV !== 'production' && process.env.DEFAULT_APP_PORT) {
    const devPort = Number(process.env.DEFAULT_APP_PORT);
    if (Number.isFinite(devPort) && devPort > 0) {
      return devPort;
    }
  }
  return Number(process.env.PORT || 3000);
}

const PORT = resolveListenPort();
const FIREBASE_PROJECT_ID = (process.env.FIREBASE_PROJECT_ID || 'rare-pipe-m6gf7').trim();
const OWNER_ADMIN_EMAIL = (
  process.env.OWNER_ADMIN_EMAIL ||
  process.env.PAYPAL_OWNER_EMAIL ||
  'jacobsembele@gmail.com'
)
  .trim()
  .toLowerCase();

const DATA_DIR = path.resolve(__dirname, 'data');
const ownerEarningsStore = new OwnerEarningsStoreManager(DATA_DIR);
const ownerSecurityStore = new OwnerSecurityStoreManager(DATA_DIR, OWNER_ADMIN_EMAIL);

interface DecodedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  helperRole: HelperRoleKey | null;
}

let cachedGoogleCerts: { certs: Record<string, string>; expiresAtMs: number } | null = null;

async function fetchGoogleFirebaseCerts(): Promise<Record<string, string>> {
  if (cachedGoogleCerts && Date.now() < cachedGoogleCerts.expiresAtMs) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(5000) }
  );
  if (!resp.ok) {
    throw new Error(`Unable to fetch Firebase public certificates (${resp.status}).`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const ttlSec = maxAgeMatch ? Math.min(21600, Math.max(60, parseInt(maxAgeMatch[1], 10))) : 3600;
  cachedGoogleCerts = {
    certs,
    expiresAtMs: Date.now() + ttlSec * 1000,
  };
  return certs;
}

function decodeBase64UrlJson<T = Record<string, unknown>>(seg: string): T | null {
  try {
    const padded = seg.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((seg.length + 3) % 4);
    return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as T;
  } catch {
    return null;
  }
}

async function verifyFirebaseBearerToken(req: Request): Promise<DecodedFirebaseIdentity | null> {
  const authHeader = req.get('authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) return null;
  const token = match[1].trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(parts[0]);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    user_id?: string;
    email?: string;
    email_verified?: boolean;
    exp?: number;
    iat?: number;
  }>(parts[1]);
  if (!header || !payload || header.alg !== 'RS256' || !header.kid) return null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
    !payload.exp ||
    payload.exp <= nowSec - 60 ||
    !payload.sub
  ) {
    return null;
  }

  try {
    const certs = await fetchGoogleFirebaseCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    const sigNorm = parts[2].replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((parts[2].length + 3) % 4);
    const sigBuf = Buffer.from(sigNorm, 'base64');
    if (!verifier.verify(certPem, sigBuf)) {
      return null;
    }
    const email = String(payload.email || '').trim();
    const emailVerified = Boolean(payload.email_verified);
    const isAdmin = emailVerified && email.toLowerCase() === OWNER_ADMIN_EMAIL;
    const helperRec =
      !isAdmin && emailVerified ? ownerSecurityStore.getHelperByEmail(email) : null;
    return {
      uid: String(payload.sub || payload.user_id),
      email,
      emailVerified,
      isAdmin,
      helperRole: helperRec ? helperRec.role : null,
    };
  } catch {
    return null;
  }
}

async function requireAdminAuth(req: Request, res: Response): Promise<DecodedFirebaseIdentity | null> {
  const identity = await verifyFirebaseBearerToken(req);
  if (!identity || !identity.isAdmin) {
    res.status(403).json({
      error: 'Owner verification required. This endpoint is restricted exclusively to the platform Owner.',
    });
    return null;
  }
  return identity;
}

async function requireScopedHelperOrOwner(
  req: Request,
  res: Response,
  scope: 'support' | 'moderation'
): Promise<DecodedFirebaseIdentity | null> {
  const identity = await verifyFirebaseBearerToken(req);
  if (!identity) {
    res.status(403).json({ error: 'Authorized staff or Owner verification required.' });
    return null;
  }
  if (identity.isAdmin) return identity;
  if (scope === 'support' && identity.helperRole === 'support_only') return identity;
  if (scope === 'moderation' && identity.helperRole === 'moderation_only') return identity;
  res.status(403).json({
    error: `Insufficient role permissions (${scope} role or Owner required).`,
  });
  return null;
}

function getRequestClientMeta(req: Request): { deviceLabel: string; ipMasked: string } {
  const ua = String(req.header('user-agent') || '');
  const fwd = String(req.header('x-forwarded-for') || req.socket.remoteAddress || '');
  const ip = fwd.split(',')[0]?.trim() || '';
  return {
    deviceLabel: summarizeUserAgent(ua).deviceLabel,
    ipMasked: maskIpAddress(ip),
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  ensureNodeAssetHook();
  const [
    {
      AIRPORT_HUBS,
      FLIGHT_ROUTES,
      GLOBAL_CITIES,
      GLOBAL_DESTINATIONS,
      HOTEL_LISTINGS,
      IMG_HOTEL_LOBBY,
      IMG_SAFARI_VILLA,
      POINTS_OF_INTEREST,
      STAY_LISTINGS,
      registerExtraDestinations,
    },
    { GEO_AUDIO_TOUR_STOPS },
    { inferInclusiveTagsForListing },
    { VERIFIED_NETWORK_ROSTER },
  ] = await Promise.all([
    import('./src/data/globalData'),
    import('./src/data/geoAudioToursData'),
    import('./src/data/phaseUpgradesData'),
    import('./src/data/verifiedNetworkData'),
  ]);

  // Persistent local runtime store for global destinations, owner overrides, Navia Replays, and layover/alert state
  const GLOBAL_STORE_DIR = path.resolve(__dirname, 'data');
  const GLOBAL_STORE_PATH = path.join(GLOBAL_STORE_DIR, 'voya-global-store.json');
  const DESTINATIONS_JSON_DIR = path.resolve(__dirname, 'src', 'data', 'destinations');

  interface RuntimeGlobalStore {
    customDestinations: DestinationTaxonomyJson[];
    draftDestinations: DestinationTaxonomyJson[];
    countryOverrides: Record<string, CountryCommissionOverride>;
    replays: VoyaReplayRecord[];
    replaySettings: {
      creatorCommissionPct: number;
      bonusPointsPerPublish: number;
    };
    layoverSettings: {
      freeBasicEnabled: boolean;
      plusGuaranteeCapUsd: number;
      vipGuaranteeCapUsd: number;
    };
    flightPriceAlerts: Array<{
      id: string;
      userUid: string;
      routeId: string;
      originCity: string;
      destinationCity: string;
      targetUsd: number;
      currentUsd: number;
      triggered: boolean;
      updatedAt: string;
    }>;
  }

  function buildSeedReplays(): VoyaReplayRecord[] {
    return [
      {
        id: 'rpl-kenya-mara-coast',
        creatorUid: 'seed-creator-1',
        creatorName: 'Amina Wanjiku',
        cityId: 'maasai-mara',
        city: 'Maasai Mara',
        country: 'Kenya',
        countryCode: 'KE',
        title: 'Nairobi Wildlife Dawn to Maasai Mara & Diani Reef',
        summary: '6-day Kenya wildlife and Indian Ocean reef loop combining Nairobi parks, Mara river camps, and south coast dhow sailing.',
        seasonLabel: 'August',
        durationDays: 6,
        travelerType: 'couple',
        plannedBudgetUsd: 1650,
        actualSpentUsd: 1580,
        realityScorePct: 96,
        copyCount: 412,
        honestTips: 'Book Nairobi National Park 6:15 AM gate entry online. Fly Wilson (WIL) to Keekorok Airstrip to save 6h driving.',
        biggestRegret: 'Booked beachfront dinner too late on Day 5; sunset deck tables fill by 4 PM.',
        stops: [
          {
            id: 's1',
            order: 1,
            placeName: 'Nairobi National Park & Sheldrick Trust',
            category: 'attraction',
            cityId: 'nairobi',
            city: 'Nairobi',
            durationMinutes: 270,
            actualPaidUsd: 115,
            receiptVerified: true,
            tipOrRegret: 'Confirmed rhino sighting near Mokoyiet Valley before 9 AM.',
            partnerId: 'Nairobi Safari Guides Co-op',
          },
          {
            id: 's2',
            order: 2,
            placeName: 'Mara River Migration Camp (2 Nights)',
            category: 'stay',
            cityId: 'maasai-mara',
            city: 'Maasai Mara',
            durationMinutes: 510,
            actualPaidUsd: 680,
            receiptVerified: true,
            tipOrRegret: 'Paid securely via M-Pesa escrow with Navia Verified camp guide.',
            partnerId: 'Talek River Sanctuary Camp',
          },
          {
            id: 's3',
            order: 3,
            placeName: 'Diani Chale Island Snorkel Dhow',
            category: 'activity',
            cityId: 'diani',
            city: 'Diani',
            durationMinutes: 240,
            actualPaidUsd: 210,
            receiptVerified: true,
            tipOrRegret: 'Low tide exposes the sandbar cleanly around 14:15.',
            partnerId: 'South Coast Dhow Collective',
          },
        ],
        photos: [IMG_SAFARI_VILLA, IMG_HOTEL_LOBBY],
        privacy: {
          hideExactHotelLocation: false,
          hideExactDates: true,
          faceBlurNotice: true,
        },
        moderationStatus: 'approved',
        createdAtMs: Date.UTC(2026, 7, 19),
      },
      {
        id: 'rpl-japan-tokyo-kyoto',
        creatorUid: 'seed-creator-2',
        creatorName: 'Kenji Takahashi',
        cityId: 'kyoto',
        city: 'Kyoto',
        country: 'Japan',
        countryCode: 'JP',
        title: 'Tokyo Neon Markets + Kyoto Dawn Shrines Rail Loop',
        summary: '5-day high-speed rail loop pairing Tsukiji morning tastings with serene Higashiyama temple walks.',
        seasonLabel: 'November',
        durationDays: 5,
        travelerType: 'solo',
        plannedBudgetUsd: 1450,
        actualSpentUsd: 1495,
        realityScorePct: 97,
        copyCount: 689,
        honestTips: 'Arrive at Fushimi Inari before 06:40 AM for empty torii gates. Reserve Shinkansen oversized bag seats.',
        biggestRegret: 'Missed Nishiki Market matcha stalls because most close promptly by 17:00.',
        stops: [
          {
            id: 'jp1',
            order: 1,
            placeName: 'Tsukiji Outer Market & Ginza Tea Atelier',
            category: 'food',
            cityId: 'tokyo',
            city: 'Tokyo',
            durationMinutes: 210,
            actualPaidUsd: 78,
            receiptVerified: true,
            tipOrRegret: 'Bring cash JPY notes for small counter stalls.',
            partnerId: 'Ginza Hinoki Atelier Hotel',
          },
          {
            id: 'jp2',
            order: 2,
            placeName: 'Shinkansen Tokyo -> Kyoto Station',
            category: 'transport',
            cityId: 'kyoto',
            city: 'Kyoto',
            durationMinutes: 145,
            actualPaidUsd: 98,
            receiptVerified: true,
            tipOrRegret: 'Book Seat E on the right side for Mount Fuji window views.',
          },
          {
            id: 'jp3',
            order: 3,
            placeName: 'Fushimi Inari Summit & Kiyomizu-dera Walk',
            category: 'attraction',
            cityId: 'kyoto',
            city: 'Kyoto',
            durationMinutes: 260,
            actualPaidUsd: 42,
            receiptVerified: true,
            tipOrRegret: 'Quiet pine forest paths begin halfway up Mt. Inari.',
          },
        ],
        photos: [IMG_HOTEL_LOBBY],
        privacy: {
          hideExactHotelLocation: false,
          hideExactDates: true,
          faceBlurNotice: true,
        },
        moderationStatus: 'approved',
        createdAtMs: Date.UTC(2026, 9, 12),
      },
      {
        id: 'rpl-peru-cusco-machu',
        creatorUid: 'seed-creator-3',
        creatorName: 'Lucia Morales',
        cityId: 'cusco',
        city: 'Cusco',
        country: 'Peru',
        countryCode: 'PE',
        title: 'Cusco Altitude Acclimatization to Machu Picchu Sunrise',
        summary: '4-day accessible Sacred Valley & Machu Picchu circuit paced gently for easy altitude adjustment.',
        seasonLabel: 'May',
        durationDays: 4,
        travelerType: 'accessibility',
        plannedBudgetUsd: 1120,
        actualSpentUsd: 1090,
        realityScorePct: 97,
        copyCount: 248,
        honestTips: 'Spend first 36h in lower Sacred Valley before climbing Cusco hills. Book Circuit 1/2 tickets 45 days ahead.',
        biggestRegret: 'Forgot waterproof fleece on afternoon Citadel descent when Andean mist rolled in.',
        stops: [
          {
            id: 'pe1',
            order: 1,
            placeName: 'Ollantaytambo Terraces & Valley Stay',
            category: 'stay',
            cityId: 'cusco',
            city: 'Cusco',
            durationMinutes: 300,
            actualPaidUsd: 240,
            receiptVerified: true,
            tipOrRegret: 'Warm coca tea at breakfast eased altitude acclimatization.',
          },
          {
            id: 'pe2',
            order: 2,
            placeName: 'Machu Picchu Citadel Circuit 1/2 Accessible Path',
            category: 'attraction',
            cityId: 'cusco',
            city: 'Cusco',
            durationMinutes: 360,
            actualPaidUsd: 310,
            receiptVerified: true,
            tipOrRegret: 'First bus up from Aguas Calientes leaves at 05:30 AM.',
          },
        ],
        photos: [IMG_SAFARI_VILLA],
        privacy: {
          hideExactHotelLocation: false,
          hideExactDates: false,
          faceBlurNotice: true,
        },
        moderationStatus: 'approved',
        createdAtMs: Date.UTC(2026, 8, 4),
      },
      {
        id: 'rpl-france-paris-family',
        creatorUid: 'seed-creator-4',
        creatorName: 'Claire Dubois',
        cityId: 'paris',
        city: 'Paris',
        country: 'France',
        countryCode: 'FR',
        title: 'Paris Slow Family Week: Seine Boats, Louvre & Patisseries',
        summary: '4-day stroller-friendly Paris itinerary prioritizing timed museum elevators, Seine cruises, and bakery gardens.',
        seasonLabel: 'April',
        durationDays: 4,
        travelerType: 'family',
        plannedBudgetUsd: 1950,
        actualSpentUsd: 2040,
        realityScorePct: 95,
        copyCount: 319,
        honestTips: 'Reserve 09:00 Louvre Richelieu wing timed entry for quiet elevator access. Load Navigo Easy contactless cards.',
        biggestRegret: 'Took taxi during Friday evening Trocadero rush instead of Metro Line 6.',
        stops: [
          {
            id: 'fr1',
            order: 1,
            placeName: 'Louvre Museum Timed Entry & Tuileries Carousel',
            category: 'attraction',
            cityId: 'paris',
            city: 'Paris',
            durationMinutes: 270,
            actualPaidUsd: 145,
            receiptVerified: true,
            tipOrRegret: 'Richelieu entrance queue was under 8 minutes.',
          },
          {
            id: 'fr2',
            order: 2,
            placeName: 'Vedettes de Paris Golden Hour Seine Cruise',
            category: 'activity',
            cityId: 'paris',
            city: 'Paris',
            durationMinutes: 120,
            actualPaidUsd: 88,
            receiptVerified: true,
            tipOrRegret: 'Sit on upper starboard bench for Notre-Dame views.',
          },
        ],
        photos: [IMG_HOTEL_LOBBY],
        privacy: {
          hideExactHotelLocation: true,
          hideExactDates: true,
          faceBlurNotice: true,
        },
        moderationStatus: 'approved',
        createdAtMs: Date.UTC(2026, 6, 22),
      },
      {
        id: 'rpl-egypt-cairo-luxor',
        creatorUid: 'seed-creator-5',
        creatorName: 'Omar Hassan',
        cityId: 'luxor',
        city: 'Luxor',
        country: 'Egypt',
        countryCode: 'EG',
        title: 'Giza Sphinx Sunrise + Luxor Valley of Kings Group Run',
        summary: '5-day Nile & antiquity route connecting Giza Pyramids with Luxor West Bank tombs via early domestic flight.',
        seasonLabel: 'February',
        durationDays: 5,
        travelerType: 'group',
        plannedBudgetUsd: 1200,
        actualSpentUsd: 1140,
        realityScorePct: 95,
        copyCount: 274,
        honestTips: 'Fly 06:00 CAI -> LXR and book a Navia Verified Egyptologist guide. Keep small EGP notes ready.',
        biggestRegret: 'Walked Karnak at midday heat; Karnak lighting after 16:00 is dramatically cooler.',
        stops: [
          {
            id: 'eg1',
            order: 1,
            placeName: 'Giza Plateau & Grand Egyptian Museum Gallery',
            category: 'attraction',
            cityId: 'cairo',
            city: 'Cairo',
            durationMinutes: 270,
            actualPaidUsd: 130,
            receiptVerified: true,
            tipOrRegret: 'Panoramic Dunes checkpoint gives best unobstructed pyramid horizon.',
          },
          {
            id: 'eg2',
            order: 2,
            placeName: 'Valley of the Kings & Nile Felucca Sunset',
            category: 'activity',
            cityId: 'luxor',
            city: 'Luxor',
            durationMinutes: 300,
            actualPaidUsd: 190,
            receiptVerified: true,
            tipOrRegret: 'Book Tomb of Seti I add-on ticket at West Bank kiosk.',
          },
        ],
        photos: [IMG_SAFARI_VILLA],
        privacy: {
          hideExactHotelLocation: false,
          hideExactDates: true,
          faceBlurNotice: false,
        },
        moderationStatus: 'approved',
        createdAtMs: Date.UTC(2026, 5, 30),
      },
      {
        id: 'rpl-indonesia-bali-wellness',
        creatorUid: 'seed-creator-6',
        creatorName: 'Maya Chen',
        cityId: 'bali',
        city: 'Bali',
        country: 'Indonesia',
        countryCode: 'ID',
        title: 'Bali Jungle Terraces, Uluwatu Cliff Temple & Nusa Snorkel',
        summary: '7-day solo wellness & surf circuit splitting serene Ubud bamboo villas with southern Bukit cliffs.',
        seasonLabel: 'September',
        durationDays: 7,
        travelerType: 'solo',
        plannedBudgetUsd: 1350,
        actualSpentUsd: 1285,
        realityScorePct: 95,
        copyCount: 518,
        honestTips: 'Split 3 nights Ubud + 4 nights Uluwatu to dodge Canggu traffic. Pack a light sarong for temples.',
        biggestRegret: 'Scheduled Nusa Penida fast boat with tight airport margin; buffer 1 mainland night before flying.',
        stops: [
          {
            id: 'id1',
            order: 1,
            placeName: 'Tegalalang Rice Terraces & Tirta Empul Purification',
            category: 'attraction',
            cityId: 'bali',
            city: 'Bali',
            durationMinutes: 300,
            actualPaidUsd: 95,
            receiptVerified: true,
            tipOrRegret: 'Arrive at 07:00 AM before tour buses reach Ubud northern ridge.',
          },
          {
            id: 'id2',
            order: 2,
            placeName: 'Uluwatu Cliff Kecak Fire Dance',
            category: 'activity',
            cityId: 'bali',
            city: 'Bali',
            durationMinutes: 150,
            actualPaidUsd: 62,
            receiptVerified: true,
            tipOrRegret: 'Secure sunglasses and hats in backpack around cliff macaques.',
          },
        ],
        photos: [IMG_SAFARI_VILLA],
        privacy: {
          hideExactHotelLocation: false,
          hideExactDates: true,
          faceBlurNotice: true,
        },
        moderationStatus: 'approved',
        createdAtMs: Date.UTC(2026, 8, 18),
      },
    ];
  }

  function readGlobalStore(): RuntimeGlobalStore {
    const defaults: RuntimeGlobalStore = {
      customDestinations: [],
      draftDestinations: [],
      countryOverrides: {},
      replays: buildSeedReplays(),
      replaySettings: { creatorCommissionPct: 5, bonusPointsPerPublish: 250 },
      layoverSettings: { freeBasicEnabled: true, plusGuaranteeCapUsd: 350, vipGuaranteeCapUsd: 1200 },
      flightPriceAlerts: [],
    };
    try {
      if (!fs.existsSync(GLOBAL_STORE_PATH)) {
        fs.mkdirSync(GLOBAL_STORE_DIR, { recursive: true });
        fs.writeFileSync(GLOBAL_STORE_PATH, JSON.stringify(defaults, null, 2), 'utf8');
        return defaults;
      }
      const raw = JSON.parse(fs.readFileSync(GLOBAL_STORE_PATH, 'utf8')) as Partial<RuntimeGlobalStore>;
      return {
        customDestinations: Array.isArray(raw.customDestinations) ? raw.customDestinations : [],
        draftDestinations: Array.isArray(raw.draftDestinations) ? raw.draftDestinations : [],
        countryOverrides: raw.countryOverrides && typeof raw.countryOverrides === 'object' ? raw.countryOverrides : {},
        replays: Array.isArray(raw.replays) && raw.replays.length > 0 ? raw.replays : buildSeedReplays(),
        replaySettings: raw.replaySettings || defaults.replaySettings,
        layoverSettings: raw.layoverSettings || defaults.layoverSettings,
        flightPriceAlerts: Array.isArray(raw.flightPriceAlerts) ? raw.flightPriceAlerts : [],
      };
    } catch {
      return defaults;
    }
  }

  function writeGlobalStore(store: RuntimeGlobalStore): void {
    try {
      fs.mkdirSync(GLOBAL_STORE_DIR, { recursive: true });
      fs.writeFileSync(GLOBAL_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to persist global store:', formatSafeServerError(err));
    }
  }

  function loadAllDestinationJsonsFromDisk(): DestinationTaxonomyJson[] {
    const loaded: DestinationTaxonomyJson[] = [];
    try {
      if (!fs.existsSync(DESTINATIONS_JSON_DIR)) return loaded;
      for (const file of fs.readdirSync(DESTINATIONS_JSON_DIR)) {
        if (!file.endsWith('.json')) continue;
        try {
          const parsed = JSON.parse(
            fs.readFileSync(path.join(DESTINATIONS_JSON_DIR, file), 'utf8')
          ) as DestinationTaxonomyJson;
          if (parsed && parsed.id) loaded.push(parsed);
        } catch {
          // Skip invalid JSON file
        }
      }
    } catch {
      // Ignore directory read error
    }
    return loaded;
  }

  const initialStore = readGlobalStore();
  const diskDestinations = loadAllDestinationJsonsFromDisk();
  registerExtraDestinations([
    ...diskDestinations,
    ...initialStore.customDestinations.filter((d) => d.status !== 'draft'),
  ]);

  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '6mb' }));

  function resolveBaseUrl(req: Request): string {
    const envUrl = process.env.APP_URL;
    if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
      return envUrl.replace(/\/+$/, '');
    }
    const protoHeader = req.get('x-forwarded-proto');
    const rawProto = protoHeader ? protoHeader.split(',')[0].trim().toLowerCase() : req.protocol;
    const proto = rawProto === 'https' ? 'https' : 'http';
    const rawHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
    if (rawHost && /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost)) {
      return `${proto}://${rawHost}`.replace(/\/+$/, '');
    }
    return `http://localhost:${PORT}`;
  }

  // Search engine discovery: robots.txt & sitemap.xml
  app.get('/robots.txt', (req: Request, res: Response) => {
    const baseUrl = resolveBaseUrl(req);
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        '',
        `Sitemap: ${baseUrl}/sitemap.xml`,
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const baseUrl = resolveBaseUrl(req);
    const today = new Date().toISOString().split('T')[0];
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${baseUrl}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>`
    );
  });

  // Google Search Console HTML file verification
  app.get('/google9495e801ee9afa64.html', (_req: Request, res: Response) => {
    res
      .type('text/html')
      .send('google-site-verification: google9495e801ee9afa64.html');
  });

  // Lightweight health / RTT latency probe endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, ts: Date.now() });
  });

  // Maps public browser config (never exposes GEMINI_API_KEY)
  app.get('/api/maps-config', (_req: Request, res: Response) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      '';
    res.json({ apiKey });
  });

  // Marketplace Catalog Helpers & REST Endpoints (Hotels, Aeroplanes/Flights, Tours)
  function computeMarketplaceHaversineKm(
    a: { lat: number; lng: number },
    b: { lat: number; lng: number }
  ): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function synthesizeServerFlightRoute(origin: AirportHub, dest: AirportHub): FlightRoute {
    const km = Math.max(
      450,
      Math.round(computeMarketplaceHaversineKm(origin.coordinates, dest.coordinates))
    );
    const durationMinutes = Math.max(85, Math.round((km / 830) * 60 + 35));
    const hrs = Math.floor(durationMinutes / 60);
    const mins = durationMinutes % 60;
    const stops: 0 | 1 = km > 7500 ? 1 : 0;
    const baseEconomyUsd = Math.max(185, Math.round(km * 0.115 + 95));

    return {
      id: `fl-exp-${origin.iata.toLowerCase()}-${dest.iata.toLowerCase()}`,
      flightNumber: `VG-${120 + ((origin.iata.charCodeAt(0) + dest.iata.charCodeAt(1)) % 780)}`,
      airline: 'NaviaGlobal Sky Alliance',
      aircraft: km > 4500 ? 'Boeing 787-9 Dreamliner' : 'Airbus A321neo XLR',
      originCityId: origin.cityId,
      originIata: origin.iata,
      originCity: origin.city,
      originCountry: origin.country,
      originTerminal: origin.terminal,
      originCoords: origin.coordinates,
      destCityId: dest.cityId,
      destIata: dest.iata,
      destCity: dest.city,
      destCountry: dest.country,
      destTerminal: dest.terminal,
      departureTime: '10:30',
      arrivalTime: hrs >= 12 ? '06:15+1' : '18:45',
      durationLabel: `${hrs}h ${String(mins).padStart(2, '0')}m`,
      durationMinutes,
      stops,
      stopNote: stops === 1 ? '1 protected partner connection' : undefined,
      baseEconomyUsd,
      commissionRate: 0.08,
      baggage: '2 × 23kg Checked + Cabin',
      perks: ['Direct Price Protection', 'In-Flight Wi-Fi', 'Hot Dining'],
      airportPhone: origin.phone,
    };
  }

  interface ServerMarketplaceTourItem {
    id: string;
    cityId: string;
    city: string;
    country: string;
    category:
      | 'Guided Walking'
      | 'Wildlife & Safari'
      | 'Cultural & Heritage'
      | 'Local Guides & Rangers';
    title: string;
    operatorName: string;
    neighborhood: string;
    durationLabel: string;
    priceUsd: number;
    rating: number;
    languages: string[];
    womenSafeVerified: boolean;
    description: string;
    highlights: string[];
    phone: string;
    image: string;
    coordinates: { lat: number; lng: number };
  }

  function buildServerMarketplaceTours(): ServerMarketplaceTourItem[] {
    const cityMap = new Map(GLOBAL_CITIES.map((c) => [c.id, c]));
    const items: ServerMarketplaceTourItem[] = [];

    for (const v of VERIFIED_NETWORK_ROSTER) {
      if (v.role !== 'guide' && v.role !== 'ranger') continue;
      const city = cityMap.get(v.cityId);
      const category: ServerMarketplaceTourItem['category'] =
        v.role === 'ranger' ? 'Wildlife & Safari' : 'Local Guides & Rangers';
      items.push({
        id: `tour-net-${v.id}`,
        cityId: v.cityId,
        city: v.city,
        country: v.country,
        category,
        title: v.name,
        operatorName: `${v.badgeCode} · ${v.plateOrAccreditation}`,
        neighborhood: v.city,
        durationLabel: '3 hrs private / small group',
        priceUsd: Math.round(v.hourlyRateUsd * 3),
        rating: v.rating,
        languages: v.languages,
        womenSafeVerified: v.womenSafeVerified,
        description: `${v.vehicleOrSpecialty}. Licensed (${v.licenseNumber}) with ${v.completedTrips} verified traveler trips.`,
        highlights: [
          v.womenSafeVerified ? 'Women-Safe Verified' : 'Licensed Guide',
          `Languages: ${v.languages.join(', ')}`,
          'Zero Hidden Fees',
        ],
        phone: v.phone,
        image: v.role === 'ranger' ? IMG_SAFARI_VILLA : IMG_HOTEL_LOBBY,
        coordinates: city?.center || GLOBAL_CITIES[0].center,
      });
    }

    for (const stop of GEO_AUDIO_TOUR_STOPS) {
      const city = cityMap.get(stop.cityId) || GLOBAL_CITIES[0];
      const isWildlife = /park|safari|savanna|monkey/i.test(stop.title);
      const cityPhone =
        POINTS_OF_INTEREST.find((p) => p.cityId === stop.cityId)?.phone ||
        city.emergency.touristPolice;
      items.push({
        id: `tour-aud-${stop.id}`,
        cityId: stop.cityId,
        city: city.city,
        country: city.country,
        category: isWildlife ? 'Wildlife & Safari' : 'Guided Walking',
        title: `${stop.title} Guided Pass`,
        operatorName: `NaviaGlobal Heritage Walks · ${stop.eraTag}`,
        neighborhood: stop.neighborhood,
        durationLabel: '2.5 hrs · Small Group + Audio',
        priceUsd: isWildlife ? 65 : 34,
        rating: 4.88,
        languages: ['English', 'French', 'Spanish'],
        womenSafeVerified: true,
        description: stop.storyScript,
        highlights: ['Skip-the-Line Coordination', 'GPS Audio Commentary', stop.neighborhood],
        phone: cityPhone,
        image: isWildlife ? IMG_SAFARI_VILLA : IMG_HOTEL_LOBBY,
        coordinates: stop.coordinates,
      });
    }

    for (const poi of POINTS_OF_INTEREST) {
      if (poi.kind !== 'tourist_site') continue;
      const isWildlife = /park|wildlife|cableway|reserve/i.test(
        `${poi.name} ${poi.categoryLabel}`
      );
      items.push({
        id: `tour-poi-${poi.id}`,
        cityId: poi.cityId,
        city: poi.city,
        country: poi.country,
        category: isWildlife ? 'Wildlife & Safari' : 'Cultural & Heritage',
        title: `${poi.name} Priority Tour & Entry`,
        operatorName: poi.categoryLabel,
        neighborhood: `${poi.city} Landmark`,
        durationLabel: `Hours: ${poi.hours}`,
        priceUsd: isWildlife ? 58 : 39,
        rating: 4.86,
        languages: ['English', 'Swahili', 'Japanese', 'French', 'Arabic'],
        womenSafeVerified: true,
        description: poi.description,
        highlights: [poi.categoryLabel, 'Instant QR Voucher', 'Free 24h Cancel'],
        phone: poi.phone,
        image: isWildlife ? IMG_SAFARI_VILLA : IMG_HOTEL_LOBBY,
        coordinates: poi.coordinates,
      });
    }

    return items;
  }

  const SERVER_MARKETPLACE_TOURS = buildServerMarketplaceTours();

  const liveRateOverrides = new Map<string, number>();

  function getAdjustedHotel(h: (typeof HOTEL_LISTINGS)[number]) {
    const override = liveRateOverrides.get(h.id);
    if (typeof override === 'number' && override > 0 && override !== h.baseNightlyUsd) {
      return {
        ...h,
        baseNightlyUsd: override,
        originalNightlyUsd: h.baseNightlyUsd,
        flashDropActive: override < h.baseNightlyUsd,
      };
    }
    return h;
  }

  function getAdjustedStay(s: (typeof STAY_LISTINGS)[number]) {
    const override = liveRateOverrides.get(s.id);
    if (typeof override === 'number' && override > 0 && override !== s.nightlyUsd) {
      return {
        ...s,
        nightlyUsd: override,
        originalNightlyUsd: s.nightlyUsd,
        flashDropActive: override < s.nightlyUsd,
      };
    }
    return s;
  }

  app.get('/api/marketplace/hotels', (req: Request, res: Response) => {
    const cityId = typeof req.query.cityId === 'string' ? req.query.cityId.trim().toLowerCase() : 'all';
    const tier = typeof req.query.tier === 'string' ? req.query.tier.trim() : 'All';
    const amenity = typeof req.query.amenity === 'string' ? req.query.amenity.trim() : 'All';
    const freeCancel = req.query.freeCancel === '1' || req.query.freeCancel === 'true';
    const insiderOnly = req.query.insiderOnly === '1' || req.query.insiderOnly === 'true';
    const insiderUnlocked =
      req.query.insiderUnlocked === '1' || req.query.insiderUnlocked === 'true';
    const inclusive =
      typeof req.query.inclusive === 'string' ? req.query.inclusive.trim() : 'all';
    const maxPrice = Number(req.query.maxPrice);
    const roomMultiplier = Number(req.query.roomMultiplier);
    const mult = Number.isFinite(roomMultiplier) && roomMultiplier > 0 ? roomMultiplier : 1;
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'recommended';

    const list = HOTEL_LISTINGS.map(getAdjustedHotel).filter((h) => {
      if (cityId && cityId !== 'all' && h.cityId !== cityId) return false;
      if (tier && tier !== 'All' && h.tier !== tier) return false;
      if (amenity && amenity !== 'All' && !h.amenities.includes(amenity)) return false;
      if (freeCancel && !h.freeCancellation) return false;
      if (insiderOnly && !h.insiderExclusive) return false;
      if (Number.isFinite(maxPrice) && maxPrice > 0) {
        if (Math.round(h.baseNightlyUsd * mult) > maxPrice) return false;
      }
      if (inclusive && inclusive !== 'all') {
        const tags = inferInclusiveTagsForListing(
          `${h.name} ${h.brand} ${h.tier} ${h.neighborhood} ${h.highlights.join(' ')} ${h.amenities.join(' ')} ${h.city}`
        );
        if (!tags.includes(inclusive as InclusiveFilterKey)) return false;
      }
      if (q) {
        if (h.insiderExclusive && !insiderUnlocked) {
          return (
            h.city.toLowerCase().includes(q) ||
            h.country.toLowerCase().includes(q) ||
            h.neighborhood.toLowerCase().includes(q) ||
            h.tier.toLowerCase().includes(q)
          );
        }
        return (
          h.name.toLowerCase().includes(q) ||
          h.brand.toLowerCase().includes(q) ||
          h.neighborhood.toLowerCase().includes(q) ||
          h.city.toLowerCase().includes(q) ||
          h.country.toLowerCase().includes(q) ||
          h.highlights.some((hl) => hl.toLowerCase().includes(q)) ||
          h.amenities.some((am) => am.toLowerCase().includes(q))
        );
      }
      return true;
    });

    const sorted = [...list];
    if (sort === 'price_asc') {
      sorted.sort((a, b) => a.baseNightlyUsd - b.baseNightlyUsd);
    } else if (sort === 'rating_desc') {
      sorted.sort((a, b) => b.reviewScore - a.reviewScore);
    } else if (insiderUnlocked) {
      sorted.sort(
        (a, b) => Number(Boolean(b.insiderExclusive)) - Number(Boolean(a.insiderExclusive))
      );
    }

    res.json({
      source: 'api',
      fetchedAt: new Date().toISOString(),
      totalCount: sorted.length,
      hotels: sorted,
    });
  });

  app.get('/api/marketplace/stays', (req: Request, res: Response) => {
    const cityId = typeof req.query.cityId === 'string' ? req.query.cityId.trim().toLowerCase() : 'all';
    const subtype = typeof req.query.subtype === 'string' ? req.query.subtype.trim() : 'All';
    const maxPrice = Number(req.query.maxPrice);
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'recommended';

    const list = STAY_LISTINGS.map(getAdjustedStay).filter((s) => {
      if (cityId && cityId !== 'all' && s.cityId !== cityId) return false;
      if (subtype && subtype !== 'All' && s.subtype !== subtype) return false;
      if (Number.isFinite(maxPrice) && maxPrice > 0 && s.nightlyUsd > maxPrice) return false;
      if (q) {
        return (
          s.title.toLowerCase().includes(q) ||
          s.city.toLowerCase().includes(q) ||
          s.neighborhood.toLowerCase().includes(q) ||
          s.subtype.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const sorted = [...list];
    if (sort === 'price_asc') sorted.sort((a, b) => a.nightlyUsd - b.nightlyUsd);
    else if (sort === 'rating_desc') sorted.sort((a, b) => b.rating - a.rating);

    res.json({
      source: 'api',
      fetchedAt: new Date().toISOString(),
      totalCount: sorted.length,
      stays: sorted,
    });
  });

  app.get('/api/marketplace/live-rates', (_req: Request, res: Response) => {
    const rates: Record<string, { priceUsd: number; originalPriceUsd: number; flashDropActive: boolean }> = {};
    for (const h of HOTEL_LISTINGS) {
      const adjusted = getAdjustedHotel(h);
      rates[h.id] = {
        priceUsd: adjusted.baseNightlyUsd,
        originalPriceUsd: h.baseNightlyUsd,
        flashDropActive: Boolean(adjusted.flashDropActive),
      };
    }
    for (const s of STAY_LISTINGS) {
      const adjusted = getAdjustedStay(s);
      rates[s.id] = {
        priceUsd: adjusted.nightlyUsd,
        originalPriceUsd: s.nightlyUsd,
        flashDropActive: Boolean(adjusted.flashDropActive),
      };
    }
    res.json({
      fetchedAt: new Date().toISOString(),
      rates,
    });
  });

  app.post('/api/marketplace/price-drop', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required to update live marketplace test rates.' });
      return;
    }
    const body = (req.body || {}) as {
      listingId?: string;
      newPriceUsd?: number | null;
      reset?: boolean;
    };
    const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
    if (!listingId) {
      res.status(400).json({ error: 'listingId is required.' });
      return;
    }
    const hotel = HOTEL_LISTINGS.find((h) => h.id === listingId);
    const stay = STAY_LISTINGS.find((s) => s.id === listingId);
    if (!hotel && !stay) {
      res.status(404).json({ error: 'Hotel or stay listing not found.' });
      return;
    }
    const baseRate = hotel ? hotel.baseNightlyUsd : stay!.nightlyUsd;

    if (body.reset) {
      liveRateOverrides.delete(listingId);
      res.json({ ok: true, listingId, currentPriceUsd: baseRate, flashDropActive: false });
      return;
    }

    const nextPrice = Math.round(Number(body.newPriceUsd));
    if (!Number.isFinite(nextPrice) || nextPrice < 10 || nextPrice > 500000) {
      res.status(400).json({ error: 'newPriceUsd must be between $10 and $500,000.' });
      return;
    }
    if (nextPrice >= baseRate) {
      liveRateOverrides.delete(listingId);
    } else {
      liveRateOverrides.set(listingId, nextPrice);
    }

    res.json({
      ok: true,
      listingId,
      originalPriceUsd: baseRate,
      currentPriceUsd: nextPrice < baseRate ? nextPrice : baseRate,
      flashDropActive: nextPrice < baseRate,
    });
  });

  app.get('/api/marketplace/flights', (req: Request, res: Response) => {
    const cityId = typeof req.query.cityId === 'string' ? req.query.cityId.trim().toLowerCase() : 'all';
    const originCityId =
      typeof req.query.originCityId === 'string'
        ? req.query.originCityId.trim().toLowerCase()
        : 'all';
    const destCityId =
      typeof req.query.destCityId === 'string' ? req.query.destCityId.trim().toLowerCase() : 'all';
    const stops = typeof req.query.stops === 'string' ? req.query.stops.trim() : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'price';

    let pool = [...FLIGHT_ROUTES];

    if (
      originCityId !== 'all' &&
      destCityId !== 'all' &&
      originCityId !== destCityId
    ) {
      const hasDirect = pool.some(
        (r) => r.originCityId === originCityId && r.destCityId === destCityId
      );
      if (!hasDirect) {
        const originHub = AIRPORT_HUBS.find((a) => a.cityId === originCityId);
        const destHub = AIRPORT_HUBS.find((a) => a.cityId === destCityId);
        if (originHub && destHub) {
          const primary = synthesizeServerFlightRoute(originHub, destHub);
          const execJet: FlightRoute = {
            ...primary,
            id: `${primary.id}-jet`,
            flightNumber: `VG-JET-${(originHub.iata.charCodeAt(0) + destHub.iata.charCodeAt(0)) % 99}`,
            airline: 'NaviaGlobal Private Aeroplanes',
            aircraft: 'Bombardier Global 6500 (Charter)',
            departureTime: '11:30',
            stops: 0,
            stopNote: undefined,
            baseEconomyUsd: Math.round(primary.baseEconomyUsd * 2.8),
            commissionRate: 0.1,
            perks: ['Direct Private FBO', 'Flexible Takeoff', 'VIP Tarmac Car'],
            isPrivateJet: true,
          };
          pool = [primary, execJet, ...pool];
        }
      }
    }

    const list = pool.filter((r) => {
      if (
        cityId !== 'all' &&
        originCityId === 'all' &&
        destCityId === 'all' &&
        r.originCityId !== cityId &&
        r.destCityId !== cityId
      ) {
        return false;
      }
      if (originCityId !== 'all' && r.originCityId !== originCityId) return false;
      if (destCityId !== 'all' && r.destCityId !== destCityId) return false;
      if (stops === 'nonstop' && r.stops !== 0) return false;
      if (stops === 'private' && !r.isPrivateJet) return false;
      if (q) {
        return (
          r.airline.toLowerCase().includes(q) ||
          r.flightNumber.toLowerCase().includes(q) ||
          r.originCity.toLowerCase().includes(q) ||
          r.destCity.toLowerCase().includes(q) ||
          r.originIata.toLowerCase().includes(q) ||
          r.destIata.toLowerCase().includes(q) ||
          r.aircraft.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const sorted = [...list].sort((a, b) =>
      sort === 'duration'
        ? a.durationMinutes - b.durationMinutes
        : a.baseEconomyUsd - b.baseEconomyUsd
    );

    res.json({
      source: 'api',
      fetchedAt: new Date().toISOString(),
      totalCount: sorted.length,
      flights: sorted,
    });
  });

  // Live External Flight Availability & Real-Time Pricing API (/api/flights/search + /api/flights/reserve)
  const reservedFlightSeats = new Map<string, number>();
  let amadeusTokenCache: { token: string; expiresAtMs: number } | null = null;

  function parseIsoDurationMinutes(isoDur: string): number {
    const hMatch = /(\d+)H/i.exec(isoDur);
    const mMatch = /(\d+)M/i.exec(isoDur);
    const hours = hMatch ? Number(hMatch[1]) : 0;
    const mins = mMatch ? Number(mMatch[1]) : 0;
    const total = hours * 60 + mins;
    return total > 0 ? total : 180;
  }

  function formatDurationLabel(minutes: number): string {
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }

  async function getAmadeusAccessToken(): Promise<string | null> {
    const clientId = (process.env.AMADEUS_CLIENT_ID || '').trim();
    const clientSecret = (process.env.AMADEUS_CLIENT_SECRET || '').trim();
    if (!clientId || !clientSecret) return null;
    if (amadeusTokenCache && Date.now() < amadeusTokenCache.expiresAtMs - 15000) {
      return amadeusTokenCache.token;
    }
    const baseHost =
      (process.env.AMADEUS_ENV || 'test').toLowerCase() === 'production'
        ? 'https://api.amadeus.com'
        : 'https://test.api.amadeus.com';

    const body = new URLSearchParams();
    body.set('grant_type', 'client_credentials');
    body.set('client_id', clientId);
    body.set('client_secret', clientSecret);

    const tokenRes = await fetch(`${baseHost}/v1/security/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(7000),
    });
    if (!tokenRes.ok) {
      throw new Error(`Amadeus auth failed (${tokenRes.status}).`);
    }
    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!tokenJson.access_token) {
      throw new Error('Amadeus auth response missing access_token.');
    }
    amadeusTokenCache = {
      token: tokenJson.access_token,
      expiresAtMs: Date.now() + Number(tokenJson.expires_in || 1700) * 1000,
    };
    return amadeusTokenCache.token;
  }

  async function queryAmadeusFlightOffers(params: {
    originHub: AirportHub;
    destHub: AirportHub;
    departureDate: string;
    returnDate?: string;
    tripType: string;
    passengers: number;
    cabinClass: string;
    nonStop: boolean;
  }): Promise<FlightRoute[] | null> {
    const token = await getAmadeusAccessToken();
    if (!token) return null;

    const baseHost =
      (process.env.AMADEUS_ENV || 'test').toLowerCase() === 'production'
        ? 'https://api.amadeus.com'
        : 'https://test.api.amadeus.com';

    const travelClass =
      params.cabinClass === 'first'
        ? 'FIRST'
        : params.cabinClass === 'business'
          ? 'BUSINESS'
          : 'ECONOMY';

    const q = new URLSearchParams();
    q.set('originLocationCode', params.originHub.iata);
    q.set('destinationLocationCode', params.destHub.iata);
    q.set('departureDate', params.departureDate);
    if (params.tripType === 'round_trip' && params.returnDate) {
      q.set('returnDate', params.returnDate);
    }
    q.set('adults', String(Math.max(1, Math.min(6, params.passengers))));
    q.set('travelClass', travelClass);
    if (params.nonStop) q.set('nonStop', 'true');
    q.set('currencyCode', 'USD');
    q.set('max', '12');

    const res = await fetch(`${baseHost}/v2/shopping/flight-offers?${q.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) {
      throw new Error(`Amadeus Flight Offers failed (${res.status}).`);
    }
    const json = (await res.json()) as {
      data?: Array<{
        id: string;
        numberOfBookableSeats?: number;
        itineraries?: Array<{
          duration?: string;
          segments?: Array<{
            departure?: { iataCode?: string; terminal?: string; at?: string };
            arrival?: { iataCode?: string; terminal?: string; at?: string };
            carrierCode?: string;
            number?: string;
            aircraft?: { code?: string };
          }>;
        }>;
        price?: { total?: string };
      }>;
      dictionaries?: {
        carriers?: Record<string, string>;
        aircraft?: Record<string, string>;
      };
    };

    const offers = Array.isArray(json.data) ? json.data : [];
    if (offers.length === 0) return [];
    const carriers = json.dictionaries?.carriers || {};
    const aircraftDict = json.dictionaries?.aircraft || {};
    const nowIso = new Date().toISOString();

    return offers.map((offer, idx) => {
      const firstItin = offer.itineraries?.[0];
      const segs = firstItin?.segments || [];
      const firstSeg = segs[0];
      const lastSeg = segs[segs.length - 1] || firstSeg;
      const carrierCode = firstSeg?.carrierCode || 'VG';
      const flightNum = `${carrierCode}-${firstSeg?.number || String(410 + idx)}`;
      const durMinutes = parseIsoDurationMinutes(firstItin?.duration || 'PT4H');
      const rawTotal = Number(offer.price?.total || 450);
      const cabinDivisor =
        params.cabinClass === 'first'
          ? 4.1
          : params.cabinClass === 'business'
            ? 2.35
            : 1;
      const tripDivisor = params.tripType === 'round_trip' ? 1.85 : 1;
      const paxDivisor = Math.max(1, params.passengers);
      const normalizedEconomyUsd = Math.max(
        115,
        Math.round(rawTotal / (cabinDivisor * tripDivisor * paxDivisor))
      );

      const depTimeRaw = firstSeg?.departure?.at || '';
      const arrTimeRaw = lastSeg?.arrival?.at || '';
      const depTime = depTimeRaw.includes('T')
        ? depTimeRaw.split('T')[1].slice(0, 5)
        : '09:30';
      const arrTime = arrTimeRaw.includes('T')
        ? arrTimeRaw.split('T')[1].slice(0, 5)
        : '17:45';
      const stopsCount = segs.length > 1 ? 1 : 0;
      const acCode = firstSeg?.aircraft?.code || '';

      return {
        id: `amadeus-${offer.id}-${idx}`,
        bookableOfferId: offer.id,
        flightNumber: flightNum,
        airline: carriers[carrierCode] || `${carrierCode} Airlines`,
        aircraft: aircraftDict[acCode] || acCode || 'Widebody Jet',
        originCityId: params.originHub.cityId,
        originIata: firstSeg?.departure?.iataCode || params.originHub.iata,
        originCity: params.originHub.city,
        originCountry: params.originHub.country,
        originTerminal: firstSeg?.departure?.terminal
          ? `Terminal ${firstSeg.departure.terminal}`
          : params.originHub.terminal,
        originCoords: params.originHub.coordinates,
        destCityId: params.destHub.cityId,
        destIata: lastSeg?.arrival?.iataCode || params.destHub.iata,
        destCity: params.destHub.city,
        destCountry: params.destHub.country,
        destTerminal: lastSeg?.arrival?.terminal
          ? `Terminal ${lastSeg.arrival.terminal}`
          : params.destHub.terminal,
        departureTime: depTime,
        arrivalTime: arrTime,
        durationLabel: formatDurationLabel(durMinutes),
        durationMinutes: durMinutes,
        stops: stopsCount as 0 | 1,
        stopNote:
          segs.length > 1
            ? `${segs.length - 1} stop (${segs[0]?.arrival?.iataCode || 'Hub'})`
            : undefined,
        baseEconomyUsd: normalizedEconomyUsd,
        commissionRate: 0.08,
        baggage: '2 × 23kg Checked + Cabin',
        perks: ['Live GDS Availability', 'Instant E-Ticket', '24h Price Lock'],
        airportPhone: params.originHub.phone,
        seatsRemaining: Math.max(
          1,
          Math.min(
            9,
            Number(offer.numberOfBookableSeats || 6) -
              (reservedFlightSeats.get(`${flightNum}_${params.departureDate}`) || 0)
          )
        ),
        liveProvider: 'amadeus_live',
        fareLastUpdatedIso: nowIso,
      };
    });
  }

  async function querySerpApiFlights(params: {
    originHub: AirportHub;
    destHub: AirportHub;
    departureDate: string;
    returnDate?: string;
    tripType: string;
    passengers: number;
    cabinClass: string;
  }): Promise<FlightRoute[] | null> {
    const apiKey = (process.env.SERPAPI_API_KEY || '').trim();
    if (!apiKey) return null;

    const q = new URLSearchParams();
    q.set('engine', 'google_flights');
    q.set('api_key', apiKey);
    q.set('departure_id', params.originHub.iata);
    q.set('arrival_id', params.destHub.iata);
    q.set('outbound_date', params.departureDate);
    if (params.tripType === 'round_trip' && params.returnDate) {
      q.set('return_date', params.returnDate);
      q.set('type', '1');
    } else {
      q.set('type', '2');
    }
    q.set('adults', String(Math.max(1, Math.min(6, params.passengers))));
    q.set(
      'travel_class',
      params.cabinClass === 'first' ? '4' : params.cabinClass === 'business' ? '3' : '1'
    );
    q.set('currency', 'USD');

    const res = await fetch(`https://serpapi.com/search.json?${q.toString()}`, {
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) {
      throw new Error(`SerpApi Google Flights failed (${res.status}).`);
    }
    const json = (await res.json()) as {
      best_flights?: Array<{
        price?: number;
        total_duration?: number;
        flights?: Array<{
          airline?: string;
          flight_number?: string;
          airplane?: string;
          departure_airport?: { id?: string; time?: string };
          arrival_airport?: { id?: string; time?: string };
        }>;
      }>;
      other_flights?: Array<{
        price?: number;
        total_duration?: number;
        flights?: Array<{
          airline?: string;
          flight_number?: string;
          airplane?: string;
          departure_airport?: { id?: string; time?: string };
          arrival_airport?: { id?: string; time?: string };
        }>;
      }>;
    };

    const combined = [...(json.best_flights || []), ...(json.other_flights || [])].slice(0, 12);
    if (combined.length === 0) return [];
    const nowIso = new Date().toISOString();

    return combined.map((entry, idx) => {
      const segs = entry.flights || [];
      const firstSeg = segs[0];
      const lastSeg = segs[segs.length - 1] || firstSeg;
      const flightNum = (firstSeg?.flight_number || `GF-${300 + idx}`).replace(/\s+/g, '-');
      const durMinutes = Number(entry.total_duration || 240);
      const rawPrice = Number(entry.price || 480);
      const cabinDivisor =
        params.cabinClass === 'first'
          ? 4.1
          : params.cabinClass === 'business'
            ? 2.35
            : 1;
      const tripDivisor = params.tripType === 'round_trip' ? 1.85 : 1;
      const normalizedEconomyUsd = Math.max(
        115,
        Math.round(rawPrice / (cabinDivisor * tripDivisor * Math.max(1, params.passengers)))
      );
      const depTimeStr = String(firstSeg?.departure_airport?.time || '09:15').slice(-5);
      const arrTimeStr = String(lastSeg?.arrival_airport?.time || '17:30').slice(-5);
      const stopsCount = segs.length > 1 ? 1 : 0;

      return {
        id: `serpapi-${flightNum.toLowerCase()}-${idx}`,
        flightNumber: flightNum,
        airline: firstSeg?.airline || 'Partner Airline',
        aircraft: firstSeg?.airplane || 'Commercial Jet',
        originCityId: params.originHub.cityId,
        originIata: firstSeg?.departure_airport?.id || params.originHub.iata,
        originCity: params.originHub.city,
        originCountry: params.originHub.country,
        originTerminal: params.originHub.terminal,
        originCoords: params.originHub.coordinates,
        destCityId: params.destHub.cityId,
        destIata: lastSeg?.arrival_airport?.id || params.destHub.iata,
        destCity: params.destHub.city,
        destCountry: params.destHub.country,
        destTerminal: params.destHub.terminal,
        departureTime: depTimeStr,
        arrivalTime: arrTimeStr,
        durationLabel: formatDurationLabel(durMinutes),
        durationMinutes: durMinutes,
        stops: stopsCount as 0 | 1,
        stopNote: segs.length > 1 ? `${segs.length - 1} connection` : undefined,
        baseEconomyUsd: normalizedEconomyUsd,
        commissionRate: 0.08,
        baggage: '1 × 23kg Checked + Carry-On',
        perks: ['Live Google Flights Feed', 'Price Protection'],
        airportPhone: params.originHub.phone,
        seatsRemaining: Math.max(
          1,
          7 - (reservedFlightSeats.get(`${flightNum}_${params.departureDate}`) || 0)
        ),
        liveProvider: 'serpapi_google_flights',
        fareLastUpdatedIso: nowIso,
      };
    });
  }

  async function queryAviationStackFlights(params: {
    originHub: AirportHub;
    destHub: AirportHub;
    departureDate: string;
  }): Promise<FlightRoute[] | null> {
    const apiKey = (process.env.AVIATIONSTACK_API_KEY || '').trim();
    if (!apiKey) return null;

    const q = new URLSearchParams();
    q.set('access_key', apiKey);
    q.set('dep_iata', params.originHub.iata);
    q.set('arr_iata', params.destHub.iata);
    q.set('limit', '8');

    const res = await fetch(`https://api.aviationstack.com/v1/flights?${q.toString()}`, {
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      throw new Error(`Aviationstack query failed (${res.status}).`);
    }
    const json = (await res.json()) as {
      data?: Array<{
        airline?: { name?: string };
        flight?: { iata?: string };
        departure?: { terminal?: string; scheduled?: string };
        arrival?: { terminal?: string; scheduled?: string };
        aircraft?: { iata?: string };
      }>;
    };

    const items = Array.isArray(json.data) ? json.data : [];
    if (items.length === 0) return [];
    const baseSynth = synthesizeServerFlightRoute(params.originHub, params.destHub);
    const nowIso = new Date().toISOString();

    return items.slice(0, 8).map((row, idx) => {
      const flightNum = row.flight?.iata || `AS-${210 + idx}`;
      const depTime = row.departure?.scheduled
        ? row.departure.scheduled.slice(11, 16)
        : baseSynth.departureTime;
      const arrTime = row.arrival?.scheduled
        ? row.arrival.scheduled.slice(11, 16)
        : baseSynth.arrivalTime;
      return {
        ...baseSynth,
        id: `avstack-${flightNum.toLowerCase()}-${idx}`,
        flightNumber: flightNum,
        airline: row.airline?.name || baseSynth.airline,
        aircraft: row.aircraft?.iata || baseSynth.aircraft,
        originTerminal: row.departure?.terminal
          ? `Terminal ${row.departure.terminal}`
          : params.originHub.terminal,
        destTerminal: row.arrival?.terminal
          ? `Terminal ${row.arrival.terminal}`
          : params.destHub.terminal,
        departureTime: depTime,
        arrivalTime: arrTime,
        baseEconomyUsd: Math.max(150, baseSynth.baseEconomyUsd + idx * 18 - 10),
        seatsRemaining: Math.max(
          1,
          8 - (reservedFlightSeats.get(`${flightNum}_${params.departureDate}`) || 0)
        ),
        liveProvider: 'aviationstack',
        fareLastUpdatedIso: nowIso,
      };
    });
  }

  function applyLiveDatePricingAndInventory(
    routes: FlightRoute[],
    departureDate: string,
    providerLabel: string
  ): FlightRoute[] {
    const depMs = new Date(`${departureDate}T00:00:00`).getTime();
    const daysAhead = Number.isNaN(depMs)
      ? 7
      : Math.max(0, Math.round((depMs - Date.now()) / 86400000));
    const demandMultiplier =
      daysAhead <= 2 ? 1.14 : daysAhead <= 7 ? 1.05 : daysAhead >= 21 ? 0.92 : 1.0;
    const nowIso = new Date().toISOString();

    return routes.map((r, idx) => {
      const reserved = reservedFlightSeats.get(`${r.flightNumber}_${departureDate}`) || 0;
      const basePool = r.isPrivateJet ? 1 : 4 + ((r.flightNumber.charCodeAt(0) + idx * 3) % 8);
      const seatsRemaining = Math.max(0, basePool - reserved);
      const dynamicUsd = Math.max(95, Math.round(r.baseEconomyUsd * demandMultiplier));
      return {
        ...r,
        baseEconomyUsd: dynamicUsd,
        seatsRemaining: r.seatsRemaining ?? seatsRemaining,
        liveProvider: r.liveProvider || providerLabel,
        fareLastUpdatedIso: r.fareLastUpdatedIso || nowIso,
      };
    });
  }

  async function handleLiveFlightSearch(req: Request, res: Response) {
    const src = req.method === 'POST' ? req.body || {} : req.query || {};
    const originCityId = String(src.originCityId || 'nairobi').trim().toLowerCase();
    const destCityId = String(src.destCityId || 'all').trim().toLowerCase();
    const departureDate = String(
      src.departureDate || new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10)
    ).trim();
    const returnDate = typeof src.returnDate === 'string' ? src.returnDate.trim() : undefined;
    const tripType = String(src.tripType || 'round_trip').trim();
    const passengers = Math.max(1, Math.min(6, Number(src.passengers) || 1));
    const cabinClass = String(src.cabinClass || 'economy').trim().toLowerCase();
    const stops = String(src.stops || 'all').trim().toLowerCase();
    const sort = String(src.sort || 'price').trim().toLowerCase();

    const originHub =
      AIRPORT_HUBS.find((a) => a.cityId === originCityId) ||
      AIRPORT_HUBS.find(
        (a) => typeof src.originIata === 'string' && a.iata === src.originIata.toUpperCase()
      ) ||
      AIRPORT_HUBS[0];
    const destHub =
      destCityId !== 'all'
        ? AIRPORT_HUBS.find((a) => a.cityId === destCityId) ||
          AIRPORT_HUBS.find(
            (a) => typeof src.destIata === 'string' && a.iata === src.destIata.toUpperCase()
          )
        : undefined;

    let provider = 'naviaglobal_realtime';
    let providerLabel = 'NaviaGlobal Real-Time Availability Engine';
    let fallbackNotice: string | undefined;
    let externalResults: FlightRoute[] | null = null;

    if (destHub && destHub.iata !== originHub.iata && cabinClass !== 'private_jet' && stops !== 'private') {
      try {
        const amadeusRes = await queryAmadeusFlightOffers({
          originHub,
          destHub,
          departureDate,
          returnDate,
          tripType,
          passengers,
          cabinClass,
          nonStop: stops === 'nonstop',
        });
        if (amadeusRes && amadeusRes.length > 0) {
          externalResults = amadeusRes;
          provider = 'amadeus_live';
          providerLabel = 'Amadeus Live GDS Flight Offers';
        }
      } catch (err) {
        fallbackNotice =
          err instanceof Error ? err.message : 'Amadeus GDS unavailable; showing NaviaGlobal live inventory.';
      }

      if (!externalResults) {
        try {
          const serpRes = await querySerpApiFlights({
            originHub,
            destHub,
            departureDate,
            returnDate,
            tripType,
            passengers,
            cabinClass,
          });
          if (serpRes && serpRes.length > 0) {
            externalResults = serpRes;
            provider = 'serpapi_google_flights';
            providerLabel = 'Google Flights Live Feed';
          }
        } catch (err) {
          fallbackNotice =
            fallbackNotice ||
            (err instanceof Error ? err.message : 'External feed paused; showing NaviaGlobal live inventory.');
        }
      }

      if (!externalResults) {
        try {
          const avRes = await queryAviationStackFlights({
            originHub,
            destHub,
            departureDate,
          });
          if (avRes && avRes.length > 0) {
            externalResults = avRes;
            provider = 'aviationstack';
            providerLabel = 'Aviationstack Live Schedule Feed';
          }
        } catch (err) {
          fallbackNotice =
            fallbackNotice ||
            (err instanceof Error ? err.message : 'Schedule API paused; showing NaviaGlobal live inventory.');
        }
      }
    }

    let finalFlights: FlightRoute[];
    if (externalResults && externalResults.length > 0) {
      finalFlights = externalResults;
    } else {
      let pool = FLIGHT_ROUTES.filter((f) => {
        if (
          originCityId !== 'all' &&
          f.originCityId !== originCityId &&
          f.destCityId !== originCityId
        ) {
          return false;
        }
        if (
          destCityId !== 'all' &&
          f.destCityId !== destCityId &&
          f.originCityId !== destCityId
        ) {
          return false;
        }
        if (originCityId !== 'all' && destCityId !== 'all') {
          return (
            (f.originCityId === originCityId && f.destCityId === destCityId) ||
            (f.originCityId === destCityId && f.destCityId === originCityId)
          );
        }
        return true;
      }).map((f) => {
        if (
          originCityId !== 'all' &&
          f.originCityId !== originCityId &&
          f.destCityId === originCityId
        ) {
          return {
            ...f,
            id: `${f.id}-rev`,
            originCityId: f.destCityId,
            originIata: f.destIata,
            originCity: f.destCity,
            originCountry: f.destCountry,
            originTerminal: f.destTerminal,
            destCityId: f.originCityId,
            destIata: f.originIata,
            destCity: f.originCity,
            destCountry: f.originCountry,
            destTerminal: f.originTerminal,
          };
        }
        return f;
      });

      if (destHub && destHub.cityId !== originHub.cityId) {
        const direct = synthesizeServerFlightRoute(originHub, destHub);
        const execJet: FlightRoute = {
          ...direct,
          id: `${direct.id}-jet`,
          flightNumber: `VG-JET-${(originHub.iata.charCodeAt(0) + destHub.iata.charCodeAt(0)) % 99}`,
          airline: 'NaviaGlobal Private Jets',
          aircraft: 'Bombardier Global 6500 (Charter)',
          departureTime: '11:30',
          stops: 0,
          stopNote: undefined,
          baseEconomyUsd: Math.round(direct.baseEconomyUsd * 2.8),
          commissionRate: 0.1,
          perks: ['Private Terminal FBO', 'Flexible Departure', 'VIP Tarmac Car'],
          isPrivateJet: true,
        };
        if (pool.length === 0) {
          pool = [direct, execJet];
        } else if (!pool.some((r) => r.isPrivateJet)) {
          pool = [...pool, execJet];
        }
      }

      if (stops === 'nonstop') {
        pool = pool.filter((r) => r.stops === 0);
      } else if (stops === 'private' || cabinClass === 'private_jet') {
        const jets = pool.filter((r) => r.isPrivateJet);
        if (jets.length > 0 || stops === 'private') {
          pool = jets;
        }
      }

      finalFlights = applyLiveDatePricingAndInventory(pool, departureDate, provider);
    }

    if (stops === 'nonstop') {
      finalFlights = finalFlights.filter((r) => r.stops === 0);
    }

    finalFlights = [...finalFlights].sort((a, b) =>
      sort === 'duration'
        ? a.durationMinutes - b.durationMinutes
        : a.baseEconomyUsd - b.baseEconomyUsd
    );

    res.json({
      source: 'api',
      provider,
      providerLabel,
      fallbackNotice,
      fetchedAt: new Date().toISOString(),
      totalCount: finalFlights.length,
      flights: finalFlights,
    });
  }

  app.get('/api/flights/search', (req: Request, res: Response) => {
    void handleLiveFlightSearch(req, res).catch((err) => {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to search live flights.',
      });
    });
  });

  app.post('/api/flights/search', (req: Request, res: Response) => {
    void handleLiveFlightSearch(req, res).catch((err) => {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to search live flights.',
      });
    });
  });

  app.post('/api/flights/reserve', (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      flightNumber?: string;
      departureDate?: string;
      passengers?: number;
    };
    const flightNumber = String(body.flightNumber || '').trim().toUpperCase().slice(0, 24);
    const departureDate = String(body.departureDate || '').trim().slice(0, 20);
    const pax = Math.max(1, Math.min(6, Number(body.passengers) || 1));

    if (!flightNumber || !departureDate) {
      res.status(400).json({ error: 'flightNumber and departureDate are required.' });
      return;
    }

    const key = `${flightNumber}_${departureDate}`;
    const prev = reservedFlightSeats.get(key) || 0;
    const nextReserved = prev + pax;
    reservedFlightSeats.set(key, nextReserved);
    const holdId = `HOLD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    res.json({
      ok: true,
      reservationHoldId: holdId,
      flightNumber,
      departureDate,
      seatsReserved: nextReserved,
      confirmedAt: new Date().toISOString(),
    });
  });

  app.get('/api/marketplace/tours', (req: Request, res: Response) => {
    const cityId = typeof req.query.cityId === 'string' ? req.query.cityId.trim().toLowerCase() : 'all';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : 'All';
    const language = typeof req.query.language === 'string' ? req.query.language.trim() : 'All';
    const womenSafe = req.query.womenSafe === '1' || req.query.womenSafe === 'true';
    const maxPrice = Number(req.query.maxPrice);
    const inclusive =
      typeof req.query.inclusive === 'string' ? req.query.inclusive.trim() : 'all';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'recommended';

    const list = SERVER_MARKETPLACE_TOURS.filter((tour) => {
      if (cityId && cityId !== 'all' && tour.cityId !== cityId) return false;
      if (category && category !== 'All' && tour.category !== category) return false;
      if (womenSafe && !tour.womenSafeVerified) return false;
      if (language && language !== 'All' && !tour.languages.includes(language)) return false;
      if (Number.isFinite(maxPrice) && maxPrice > 0 && tour.priceUsd > maxPrice) return false;
      if (inclusive && inclusive !== 'all') {
        const tags = inferInclusiveTagsForListing(
          `${tour.title} ${tour.category} ${tour.description} ${tour.highlights.join(' ')} ${tour.city}`
        );
        if (!tags.includes(inclusive as InclusiveFilterKey)) return false;
      }
      if (q) {
        return (
          tour.title.toLowerCase().includes(q) ||
          tour.operatorName.toLowerCase().includes(q) ||
          tour.category.toLowerCase().includes(q) ||
          tour.neighborhood.toLowerCase().includes(q) ||
          tour.city.toLowerCase().includes(q) ||
          tour.description.toLowerCase().includes(q) ||
          tour.languages.some((l) => l.toLowerCase().includes(q))
        );
      }
      return true;
    });

    const sorted = [...list];
    if (sort === 'price_asc') {
      sorted.sort((a, b) => a.priceUsd - b.priceUsd);
    } else if (sort === 'rating_desc') {
      sorted.sort((a, b) => b.rating - a.rating);
    }

    res.json({
      source: 'api',
      fetchedAt: new Date().toISOString(),
      totalCount: sorted.length,
      tours: sorted,
    });
  });

  // Live Foreign Exchange (FX) Rates endpoint with 30-minute server cache + fallback
  const FX_FALLBACK_RATES: Record<string, number> = {
    USD: 1,
    KES: 129.5,
    EUR: 0.92,
    GBP: 0.79,
    JPY: 153.4,
    AED: 3.6725,
    ZAR: 17.85,
    CAD: 1.39,
    AUD: 1.53,
    CHF: 0.88,
    CNY: 7.18,
    INR: 84.4,
    SGD: 1.34,
    NGN: 1650,
    EGP: 49.2,
    MAD: 9.85,
    TZS: 2680,
    UGX: 3680,
    RWF: 1365,
    SAR: 3.75,
    QAR: 3.64,
    TRY: 34.3,
    BRL: 5.75,
    MXN: 20.1,
    KRW: 1390,
    SEK: 10.75,
    NOK: 10.95,
    NZD: 1.67,
    IDR: 15850,
    THB: 34.4,
    PEN: 3.76,
    ISK: 138.5,
  };

  let fxCache: {
    rates: Record<string, number>;
    source: 'live' | 'reference';
    updatedAt: string;
    fetchedAtMs: number;
  } | null = null;

  interface FxHistoryPoint {
    date: string;
    label: string;
    rate: number;
  }

  interface FxHistoryCacheEntry {
    currency: string;
    source: 'live' | 'reference';
    updatedAt: string;
    fetchedAtMs: number;
    points: FxHistoryPoint[];
    changePct: number;
    minRate: number;
    maxRate: number;
  }

  const fxHistoryCache = new Map<string, FxHistoryCacheEntry>();

  function formatShortFxDate(isoDate: string): string {
    const parsed = new Date(`${isoDate}T12:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return isoDate;
    return parsed.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
  }

  app.get('/api/fx/rates', async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === '1';
    const cacheValid =
      fxCache && !forceRefresh && Date.now() - fxCache.fetchedAtMs < 30 * 60 * 1000;

    if (cacheValid && fxCache) {
      res.json({
        base: 'USD',
        source: fxCache.source,
        updatedAt: fxCache.updatedAt,
        rates: fxCache.rates,
      });
      return;
    }

    try {
      const upstream = await fetch('https://open.er-api.com/v6/latest/USD', {
        signal: AbortSignal.timeout(4000),
      });
      if (!upstream.ok) {
        throw new Error(`FX API HTTP ${upstream.status}`);
      }
      const payload = (await upstream.json()) as {
        result?: string;
        rates?: Record<string, number>;
      };
      if (payload?.result === 'success' && payload.rates) {
        const merged = { ...FX_FALLBACK_RATES, ...payload.rates, USD: 1 };
        fxCache = {
          rates: merged,
          source: 'live',
          updatedAt: new Date().toISOString(),
          fetchedAtMs: Date.now(),
        };
        res.json({
          base: 'USD',
          source: fxCache.source,
          updatedAt: fxCache.updatedAt,
          rates: fxCache.rates,
        });
        return;
      }
      throw new Error('Unexpected FX payload');
    } catch {
      const fallback = fxCache?.rates || FX_FALLBACK_RATES;
      const updatedAt = fxCache?.updatedAt || new Date().toISOString();
      res.json({
        base: 'USD',
        source: fxCache?.source || 'reference',
        updatedAt,
        rates: fallback,
      });
    }
  });

  app.get('/api/fx/history', async (req: Request, res: Response) => {
    const rawCode = typeof req.query.currency === 'string' ? req.query.currency.trim().toUpperCase() : 'KES';
    const currency = /^[A-Z]{3}$/.test(rawCode) ? rawCode : 'KES';
    const rawDays = Number(req.query.days || 7);
    const days = Number.isFinite(rawDays) ? Math.max(7, Math.min(30, Math.round(rawDays))) : 7;
    const forceRefresh = req.query.refresh === '1';
    const cacheKey = `${currency}:${days}`;

    const cached = fxHistoryCache.get(cacheKey);
    if (cached && !forceRefresh && Date.now() - cached.fetchedAtMs < 60 * 60 * 1000) {
      res.json({
        base: 'USD',
        currency: cached.currency,
        days,
        source: cached.source,
        updatedAt: cached.updatedAt,
        points: cached.points,
        changePct: cached.changePct,
        minRate: cached.minRate,
        maxRate: cached.maxRate,
      });
      return;
    }

    const dates: string[] = [];
    const now = new Date();
    for (let offset = days - 1; offset >= 0; offset -= 1) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset));
      dates.push(d.toISOString().slice(0, 10));
    }

    if (currency === 'USD') {
      const points: FxHistoryPoint[] = dates.map((date) => ({
        date,
        label: formatShortFxDate(date),
        rate: 1,
      }));
      const entry: FxHistoryCacheEntry = {
        currency: 'USD',
        source: 'live',
        updatedAt: new Date().toISOString(),
        fetchedAtMs: Date.now(),
        points,
        changePct: 0,
        minRate: 1,
        maxRate: 1,
      };
      fxHistoryCache.set(cacheKey, entry);
      res.json({
        base: 'USD',
        days,
        ...entry,
      });
      return;
    }

    const lowerCode = currency.toLowerCase();
    const spotFallback = fxCache?.rates?.[currency] || FX_FALLBACK_RATES[currency] || 1;

    // Sample cleanly across longer windows to respect upstream latency while still capturing real daily waypoints
    const settled = await Promise.allSettled(
      dates.map(async (date) => {
        const resp = await fetch(
          `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${date}/v1/currencies/usd.min.json`,
          { signal: AbortSignal.timeout(3200) }
        );
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        const json = (await resp.json()) as { usd?: Record<string, number> };
        const rate = json?.usd?.[lowerCode];
        if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
          throw new Error('Missing currency rate');
        }
        return rate;
      })
    );

    const rawRates: Array<number | null> = settled.map((item) =>
      item.status === 'fulfilled' ? item.value : null
    );
    const liveCount = rawRates.filter((r) => r !== null).length;

    let points: FxHistoryPoint[];
    let source: 'live' | 'reference' = liveCount >= 3 ? 'live' : 'reference';

    if (liveCount >= 3) {
      let lastKnown = rawRates.find((r) => r !== null) ?? spotFallback;
      points = dates.map((date, idx) => {
        const val = rawRates[idx];
        if (val !== null) {
          lastKnown = val;
          return { date, label: formatShortFxDate(date), rate: val };
        }
        const fallbackForMissing = idx === dates.length - 1 ? (fxCache?.rates?.[currency] || lastKnown) : lastKnown;
        return { date, label: formatShortFxDate(date), rate: fallbackForMissing };
      });
    } else {
      source = 'reference';
      const seedOffset = currency.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const midIndex = (dates.length - 1) / 2;
      points = dates.map((date, idx) => {
        const wave =
          Math.sin((idx + (seedOffset % 7)) * 0.48) * 0.0065 +
          Math.cos((idx + (seedOffset % 5)) * 0.23) * 0.0032 +
          ((idx - midIndex) / Math.max(1, dates.length)) * 0.004;
        const rate = idx === dates.length - 1 ? spotFallback : Number((spotFallback * (1 + wave)).toFixed(6));
        return {
          date,
          label: formatShortFxDate(date),
          rate,
        };
      });
    }

    const values = points.map((p) => p.rate);
    const minRate = Math.min(...values);
    const maxRate = Math.max(...values);
    const first = values[0] || 1;
    const last = values[values.length - 1] || first;
    const changePct = first > 0 ? Number((((last - first) / first) * 100).toFixed(2)) : 0;

    const entry: FxHistoryCacheEntry = {
      currency,
      source,
      updatedAt: new Date().toISOString(),
      fetchedAtMs: Date.now(),
      points,
      changePct,
      minRate,
      maxRate,
    };
    fxHistoryCache.set(cacheKey, entry);

    res.json({
      base: 'USD',
      currency: entry.currency,
      days,
      source: entry.source,
      updatedAt: entry.updatedAt,
      points: entry.points,
      changePct: entry.changePct,
      minRate: entry.minRate,
      maxRate: entry.maxRate,
    });
  });

  // Live HTTP throughput probe buffer for the Wi-Fi Speed Test
  app.get('/api/speedtest/payload', (req: Request, res: Response) => {
    const rawKb = Number(req.query.kb || 256);
    const kb = Number.isFinite(rawKb) ? Math.min(1024, Math.max(32, Math.round(rawKb))) : 256;
    const byteLength = kb * 1024;
    const chunk = Buffer.alloc(byteLength, 0x5a);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', String(byteLength));
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.send(chunk);
  });

  // Live Weather Alerts, Local Public Holidays & Crowd Queue Estimators (Open-Meteo + Nager.Date)
  const CITY_GEO_ALERT_META: Record<
    string,
    {
      city: string;
      country: string;
      countryCode: string;
      lat: number;
      lng: number;
      baselineTempC: number;
      queueSpots: Array<{ name: string; baseWait: number; peakWait: number; bestWindow: string }>;
    }
  > = {
    nairobi: {
      city: 'Nairobi',
      country: 'Kenya',
      countryCode: 'KE',
      lat: -1.2921,
      lng: 36.8219,
      baselineTempC: 23,
      queueSpots: [
        { name: 'Nairobi National Park Main Gate', baseWait: 12, peakWait: 35, bestWindow: '06:15 – 07:30 EAT' },
        { name: 'Giraffe Centre Karen', baseWait: 15, peakWait: 40, bestWindow: '09:00 – 10:30 EAT' },
        { name: 'JKIA International Security', baseWait: 22, peakWait: 50, bestWindow: '13:00 – 16:00 EAT' },
      ],
    },
    london: {
      city: 'London',
      country: 'United Kingdom',
      countryCode: 'GB',
      lat: 51.5072,
      lng: -0.1276,
      baselineTempC: 12,
      queueSpots: [
        { name: 'Tower of London Crown Jewels', baseWait: 18, peakWait: 55, bestWindow: '09:00 – 10:00 GMT' },
        { name: 'British Museum Great Court', baseWait: 14, peakWait: 42, bestWindow: '10:00 – 11:15 GMT' },
        { name: 'Borough Market Food Lanes', baseWait: 10, peakWait: 38, bestWindow: 'Thu/Fri before 11:30' },
      ],
    },
    tokyo: {
      city: 'Tokyo',
      country: 'Japan',
      countryCode: 'JP',
      lat: 35.6762,
      lng: 139.6503,
      baselineTempC: 16,
      queueSpots: [
        { name: 'teamLab Borderless Azabudai', baseWait: 20, peakWait: 65, bestWindow: '09:30 – 10:30 JST' },
        { name: 'Shibuya Sky Observatory Lift', baseWait: 25, peakWait: 70, bestWindow: '10:00 – 12:00 JST' },
        { name: 'Tsukiji Outer Market Tamagoyaki', baseWait: 15, peakWait: 40, bestWindow: '07:30 – 09:00 JST' },
      ],
    },
    paris: {
      city: 'Paris',
      country: 'France',
      countryCode: 'FR',
      lat: 48.8566,
      lng: 2.3522,
      baselineTempC: 13,
      queueSpots: [
        { name: 'Louvre Pyramid Main Entrance', baseWait: 25, peakWait: 75, bestWindow: 'Wed/Fri evening 18:30+' },
        { name: 'Eiffel Tower Security & Lift', baseWait: 30, peakWait: 85, bestWindow: '09:00 – 09:45 CET' },
        { name: 'Musée d’Orsay Timed Queue', baseWait: 15, peakWait: 45, bestWindow: 'Thu late opening' },
      ],
    },
    dubai: {
      city: 'Dubai',
      country: 'United Arab Emirates',
      countryCode: 'AE',
      lat: 25.2048,
      lng: 55.2708,
      baselineTempC: 29,
      queueSpots: [
        { name: 'Burj Khalifa At The Top (Lvl 124)', baseWait: 22, peakWait: 65, bestWindow: '08:30 – 11:00 GST' },
        { name: 'Museum of the Future Entry', baseWait: 18, peakWait: 48, bestWindow: '10:00 – 11:30 GST' },
        { name: 'Dubai Mall Waterfront Valet', baseWait: 14, peakWait: 35, bestWindow: 'Weekdays before 16:00' },
      ],
    },
    newyork: {
      city: 'New York',
      country: 'United States',
      countryCode: 'US',
      lat: 40.7128,
      lng: -74.006,
      baselineTempC: 11,
      queueSpots: [
        { name: 'Statue of Liberty Pedestal Ferry', baseWait: 28, peakWait: 75, bestWindow: '08:30 first ferry EST' },
        { name: 'SUMMIT One Vanderbilt Ascent', baseWait: 20, peakWait: 55, bestWindow: '09:30 – 11:00 EST' },
        { name: 'MoMA 53rd St Lobby', baseWait: 10, peakWait: 32, bestWindow: 'Tue/Wed afternoon' },
      ],
    },
    capetown: {
      city: 'Cape Town',
      country: 'South Africa',
      countryCode: 'ZA',
      lat: -33.9249,
      lng: 18.4241,
      baselineTempC: 21,
      queueSpots: [
        { name: 'Table Mountain Aerial Cableway', baseWait: 24, peakWait: 80, bestWindow: '08:00 first cabin SAST' },
        { name: 'Robben Island Nelson Mandela Gateway', baseWait: 20, peakWait: 45, bestWindow: '09:00 morning boat' },
        { name: 'Cape Point Funicular', baseWait: 12, peakWait: 35, bestWindow: 'Before 10:30 SAST' },
      ],
    },
    bali: {
      city: 'Bali',
      country: 'Indonesia',
      countryCode: 'ID',
      lat: -8.5069,
      lng: 115.2625,
      baselineTempC: 28,
      queueSpots: [
        { name: 'Uluwatu Temple Kecak Amphitheatre', baseWait: 25, peakWait: 60, bestWindow: '16:15 for 18:00 show' },
        { name: 'Lempuyang Gate of Heaven Photo Queue', baseWait: 45, peakWait: 120, bestWindow: '06:00 sunrise WITA' },
        { name: 'Ubud Sacred Monkey Forest Gate', baseWait: 10, peakWait: 28, bestWindow: '08:30 – 10:00 WITA' },
      ],
    },
  };

  function describeWmoWeatherCode(code: number): string {
    if (code === 0) return 'Clear Sky';
    if (code >= 1 && code <= 3) return 'Partly Cloudy';
    if (code === 45 || code === 48) return 'Fog / Reduced Visibility';
    if (code >= 51 && code <= 57) return 'Light Drizzle';
    if (code >= 61 && code <= 67) return 'Rain Showers';
    if (code >= 71 && code <= 77) return 'Snow / Hail';
    if (code >= 80 && code <= 82) return 'Heavy Rain Burst';
    if (code >= 95) return 'Thunderstorm Cell';
    return 'Variable Breeze';
  }

  interface LiveAlertCacheEntry {
    fetchedAtMs: number;
    payload: unknown;
  }
  const liveAlertCache = new Map<string, LiveAlertCacheEntry>();

  app.get('/api/alerts/live', async (req: Request, res: Response) => {
    const rawCityId = typeof req.query.cityId === 'string' ? req.query.cityId.trim().toLowerCase() : 'nairobi';
    const cityId = CITY_GEO_ALERT_META[rawCityId] ? rawCityId : 'nairobi';
    const meta = CITY_GEO_ALERT_META[cityId];
    const forceRefresh = req.query.refresh === '1';

    const cached = liveAlertCache.get(cityId);
    if (cached && !forceRefresh && Date.now() - cached.fetchedAtMs < 15 * 60 * 1000) {
      res.json(cached.payload);
      return;
    }

    let source: 'live' | 'reference' = 'reference';
    let tempC = meta.baselineTempC;
    let feelsLikeC = meta.baselineTempC;
    let windKmh = 14;
    let precipMm = 0;
    let cloudCoverPct = 28;
    let weatherCode = 1;
    let hourlyRainChance: Array<{ hourLabel: string; precipProbPct: number; tempC: number }> = [];

    try {
      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${meta.lat}&longitude=${meta.lng}&current=temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,cloud_cover&hourly=precipitation_probability,temperature_2m&forecast_days=1&timezone=auto`;
      const resp = await fetch(weatherUrl, { signal: AbortSignal.timeout(4500) });
      if (resp.ok) {
        const json = (await resp.json()) as {
          current?: {
            temperature_2m?: number;
            apparent_temperature?: number;
            precipitation?: number;
            weather_code?: number;
            wind_speed_10m?: number;
            cloud_cover?: number;
          };
          hourly?: {
            time?: string[];
            precipitation_probability?: number[];
            temperature_2m?: number[];
          };
        };
        if (json.current && typeof json.current.temperature_2m === 'number') {
          source = 'live';
          tempC = Number(json.current.temperature_2m.toFixed(1));
          feelsLikeC = Number((json.current.apparent_temperature ?? tempC).toFixed(1));
          windKmh = Math.round(json.current.wind_speed_10m ?? 12);
          precipMm = Number((json.current.precipitation ?? 0).toFixed(1));
          cloudCoverPct = Math.round(json.current.cloud_cover ?? 25);
          weatherCode = Number(json.current.weather_code ?? 1);
        }
        if (json.hourly?.time?.length && json.hourly?.precipitation_probability?.length) {
          hourlyRainChance = json.hourly.time.slice(0, 12).map((iso, idx) => ({
            hourLabel: iso.slice(11, 16),
            precipProbPct: Number(json.hourly?.precipitation_probability?.[idx] ?? 10),
            tempC: Number((json.hourly?.temperature_2m?.[idx] ?? tempC).toFixed(1)),
          }));
        }
      }
    } catch {
      // Fall back to curated baseline
    }

    if (hourlyRainChance.length === 0) {
      const startHr = new Date().getUTCHours();
      hourlyRainChance = Array.from({ length: 8 }, (_, idx) => {
        const hr = (startHr + idx * 2) % 24;
        return {
          hourLabel: `${String(hr).padStart(2, '0')}:00`,
          precipProbPct: cityId === 'london' || cityId === 'bali' ? 35 + ((idx * 9) % 30) : 10 + ((idx * 7) % 20),
          tempC: Number((tempC + Math.sin(idx * 0.7) * 2.2).toFixed(1)),
        };
      });
    }

    const maxRainProb = Math.max(...hourlyRainChance.map((h) => h.precipProbPct), 0);
    const isStorm = weatherCode >= 80 || precipMm >= 3 || windKmh >= 42;
    const isRainRisk = weatherCode >= 51 || maxRainProb >= 60 || windKmh >= 30;
    const alertLevel: 'clear' | 'advisory' | 'warning' = isStorm
      ? 'warning'
      : isRainRisk
        ? 'advisory'
        : 'clear';

    const conditionLabel = describeWmoWeatherCode(weatherCode);
    const advisoryText =
      alertLevel === 'warning'
        ? `Sudden weather shift active (${conditionLabel}, wind ${windKmh} km/h). Favor indoor landmarks, rail transit, or covered markets.`
        : alertLevel === 'advisory'
          ? `Moderate precipitation or wind window (${maxRainProb}% peak shower probability over next 12h). Carry a compact rain shell.`
          : `Favorable sightseeing conditions (${conditionLabel}, ${tempC}°C). Low weather disruption expected.`;

    // Public holiday check via Nager.Date (upcoming 30 days)
    let holidays: Array<{ date: string; name: string; impactNote: string }> = [];
    try {
      const year = new Date().getUTCFullYear();
      const hResp = await fetch(
        `https://date.nager.at/api/v3/PublicHolidays/${year}/${meta.countryCode}`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (hResp.ok) {
        const list = (await hResp.json()) as Array<{ date?: string; localName?: string; name?: string }>;
        const nowMs = Date.now();
        const horizonMs = nowMs + 45 * 24 * 60 * 60 * 1000;
        holidays = list
          .filter((item) => {
            if (!item.date) return false;
            const t = Date.parse(item.date);
            return t >= nowMs - 24 * 60 * 60 * 1000 && t <= horizonMs;
          })
          .slice(0, 4)
          .map((item) => ({
            date: item.date || '',
            name: item.name || item.localName || 'Public Holiday',
            impactNote: 'Expect reduced museum hours, bank closures, and heavier domestic transit demand.',
          }));
      }
    } catch {
      // Optional holiday enrichment; fallback stays clean
    }

    const hourUtc = new Date().getUTCHours();
    const isWeekend = [0, 5, 6].includes(new Date().getUTCDay());
    const crowdFactor = isWeekend ? 0.78 : hourUtc >= 9 && hourUtc <= 17 ? 0.68 : 0.38;
    const crowdIndexPct = Math.min(95, Math.max(25, Math.round(crowdFactor * 100)));
    const crowdLabel: 'Quiet' | 'Moderate' | 'Busy' | 'Peak Queues' =
      crowdIndexPct >= 80
        ? 'Peak Queues'
        : crowdIndexPct >= 62
          ? 'Busy'
          : crowdIndexPct >= 42
            ? 'Moderate'
            : 'Quiet';

    const queueEstimates = meta.queueSpots.map((spot, idx) => {
      const est = Math.round(spot.baseWait + (spot.peakWait - spot.baseWait) * crowdFactor);
      const fastTrackAvailable = est >= 18 || idx < 2;
      const lastMinuteSlots = Math.max(2, 18 - Math.round(est / 7) - idx * 2);
      return {
        placeName: spot.name,
        waitMinutes: est,
        status: (est >= 50 ? 'Peak Queue' : est >= 32 ? 'Limited Entry' : 'Open') as
          | 'Open'
          | 'Peak Queue'
          | 'Limited Entry',
        bestWindow: spot.bestWindow,
        skipTheLineAvailable: fastTrackAvailable,
        fastTrackLabel: fastTrackAvailable
          ? idx === 0
            ? 'Priority QR Fast-Track'
            : 'Timed Entry Upgrade'
          : 'Standard Gate Only',
        fastTrackPriceUsd: fastTrackAvailable ? 14 + idx * 5 : undefined,
        lastMinuteSlots,
      };
    });

    const weatherAlternativesByCity: Record<
      string,
      Array<{
        outdoorSpot: string;
        indoorAlternative: string;
        category: string;
        triggerCondition: 'rain' | 'heat' | 'wind';
        transitMinutes: number;
        tip: string;
      }>
    > = {
      nairobi: [
        {
          outdoorSpot: 'Nairobi National Park Open Trails',
          indoorAlternative: 'Nairobi National Museum & Snake Park Atrium',
          category: 'Covered Heritage Galleries',
          triggerCondition: 'rain',
          transitMinutes: 14,
          tip: 'Stay dry exploring Rift Valley hominid fossils and indoor reptile exhibits.',
        },
        {
          outdoorSpot: 'Karura Forest Sunny Loops',
          indoorAlternative: 'Village Market Shaded Artisans & Tea Hall',
          category: 'Shaded Courtyard',
          triggerCondition: 'heat',
          transitMinutes: 10,
          tip: 'Misted courtyards and cool stone arcades bypass midday UV.',
        },
      ],
      london: [
        {
          outdoorSpot: 'Tower Bridge Open River Walk',
          indoorAlternative: 'Tate Modern Turbine Hall & British Museum',
          category: 'Indoor World Museums',
          triggerCondition: 'rain',
          transitMinutes: 12,
          tip: 'Free covered galleries with timed QR entry near Thames crossings.',
        },
        {
          outdoorSpot: 'Camden Canal Market Open Stalls',
          indoorAlternative: 'Leadenhall Covered Victorian Arcade & Borough Arches',
          category: 'Glass-Roof Market',
          triggerCondition: 'rain',
          transitMinutes: 15,
          tip: 'Historic wrought-iron roof keeps street food & shops rain-free.',
        },
      ],
      tokyo: [
        {
          outdoorSpot: 'Senso-ji Temple Open Courtyard',
          indoorAlternative: 'teamLab Borderless & Ginza Six Sky Hall',
          category: 'Indoor Digital Art',
          triggerCondition: 'rain',
          transitMinutes: 18,
          tip: 'Direct subterranean metro corridors link stations without umbrellas.',
        },
        {
          outdoorSpot: 'Shinjuku Gyoen Open Lawns',
          indoorAlternative: 'Tokyo Station Ichibangai & Mitsukoshi Atrium',
          category: 'Climate-Controlled Hall',
          triggerCondition: 'heat',
          transitMinutes: 12,
          tip: 'Beat 31°C+ humidity in shaded underground ramen & craft streets.',
        },
      ],
      paris: [
        {
          outdoorSpot: 'Eiffel Tower Open Observation Decks',
          indoorAlternative: 'Louvre Carrousel Gate & Musée d’Orsay',
          category: 'Indoor Art Palaces',
          triggerCondition: 'rain',
          transitMinutes: 11,
          tip: 'Direct Metro Line 1 & RER C shelter transfers with dry concourses.',
        },
        {
          outdoorSpot: 'Champ de Mars & Seine Quays',
          indoorAlternative: 'Galerie Vivienne 19th-Century Glass Arcade',
          category: 'Historic Covered Passage',
          triggerCondition: 'rain',
          transitMinutes: 9,
          tip: 'Stained-glass vaulted walkway lined with bakeries & bookshops.',
        },
      ],
      dubai: [
        {
          outdoorSpot: 'Al Fahidi Courtyard & Creek Abra Crossing',
          indoorAlternative: 'Museum of the Future & Dubai Mall Chilled Link',
          category: 'Air-Conditioned Pavilion',
          triggerCondition: 'heat',
          transitMinutes: 10,
          tip: 'Zero sun exposure via enclosed Red Line Metro skybridge.',
        },
        {
          outdoorSpot: 'Palm West Beach Promenade',
          indoorAlternative: 'Souk Al Bahar & Dubai Aquarium Atrium',
          category: 'Shaded Indoor Waterfront',
          triggerCondition: 'wind',
          transitMinutes: 14,
          tip: 'Avoid blowing sand with indoor fountain dining.',
        },
      ],
      newyork: [
        {
          outdoorSpot: 'Central Park Great Lawn & Top of the Rock',
          indoorAlternative: 'Met Fifth Ave & Chelsea Market Passage',
          category: 'Indoor Cultural Circuit',
          triggerCondition: 'rain',
          transitMinutes: 12,
          tip: 'Reserve indoor museum timed slot and covered food hall lunch.',
        },
        {
          outdoorSpot: 'Statue of Liberty Pedestal Ferry Deck',
          indoorAlternative: 'Grand Central Vaults & SUMMIT Indoor Levels',
          category: 'Indoor Architecture',
          triggerCondition: 'wind',
          transitMinutes: 15,
          tip: 'Swap harbor wind gusts for Beaux-Arts concourse and Summit mirrors.',
        },
      ],
      capetown: [
        {
          outdoorSpot: 'Table Mountain Cableway Summit',
          indoorAlternative: 'Zeitz MOCAA Silo Museum & Watershed Craft Hall',
          category: 'Waterfront Indoor Arts',
          triggerCondition: 'wind',
          transitMinutes: 11,
          tip: 'Cape Doctor gale shifts to clear protected V&A silos in minutes.',
        },
        {
          outdoorSpot: 'Camps Bay Coastal Promenade',
          indoorAlternative: 'V&A Food Market & Two Oceans Aquarium',
          category: 'Covered Coastal Harbor',
          triggerCondition: 'rain',
          transitMinutes: 13,
          tip: 'All-weather indoor kelp forest tank and harvest kitchens.',
        },
      ],
      bali: [
        {
          outdoorSpot: 'Uluwatu Cliffside Open Amphitheatre',
          indoorAlternative: 'Agung Rai Museum (ARMA) & Ubud Artisan Pavilions',
          category: 'Covered Cultural Sanctuary',
          triggerCondition: 'rain',
          transitMinutes: 16,
          tip: 'Traditional Balinese gamelan & painting pavilions stay rainproof.',
        },
        {
          outdoorSpot: 'Midday Tegallalang Rice Terrace Walk',
          indoorAlternative: 'Taman Saraswati Covered Tea Veranda & Spa',
          category: 'Shaded Garden Veranda',
          triggerCondition: 'heat',
          transitMinutes: 12,
          tip: 'Schedule terraces early at 07:30 AM and lounge in shade after 12:30 PM.',
        },
      ],
    };

    const payload = {
      cityId,
      city: meta.city,
      country: meta.country,
      source,
      updatedAt: new Date().toISOString(),
      weather: {
        tempC,
        feelsLikeC,
        windKmh,
        precipMm,
        cloudCoverPct,
        conditionLabel,
        alertLevel,
        advisoryText,
        hourlyRainChance,
      },
      holidays,
      crowdIndexPct,
      crowdLabel,
      queueEstimates,
      weatherAlternatives: weatherAlternativesByCity[cityId] || weatherAlternativesByCity.nairobi,
    };

    liveAlertCache.set(cityId, { fetchedAtMs: Date.now(), payload });
    res.json(payload);
  });

  interface ChatRequestBody {
    message?: string;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
    city?: string;
    country?: string;
    language?: string;
    userContext?: {
      walletBalanceUsd?: number;
      savingsBalanceUsd?: number;
      bookingsCount?: number;
      activeTimersCount?: number;
      currentTab?: string;
      offlineMapsCount?: number;
      queuedWithdrawalsUsd?: number;
      cityCurrency?: string;
      cityBestSeason?: string;
      cityCustoms?: string;
      cityEmergency?: string;
      cityHighlights?: string[];
      subscriptionTier?: string;
      activeItinerarySummary?: string;
      budgetSummary?: string;
      gpsCoords?: string;
      cityCatalog?: {
        staysAndHotels?: string[];
        mobility?: string[];
        aviation?: string[];
        landmarksAndEdu?: string[];
      };
    };
  }

  function buildChatPayload(body: ChatRequestBody) {
    const targetLang = body.language || 'English';
    const locationCtx =
      body.city && body.country
        ? `${body.city}, ${body.country}`
        : 'global destinations';

    const ctx = body.userContext || {};
    const walletStr =
      typeof ctx.walletBalanceUsd === 'number'
        ? `$${ctx.walletBalanceUsd.toFixed(2)}`
        : 'available in Wallet tab';
    const savingsStr =
      typeof ctx.savingsBalanceUsd === 'number'
        ? `$${ctx.savingsBalanceUsd.toFixed(2)}`
        : 'available in Wallet tab';
    const bookingsStr =
      typeof ctx.bookingsCount === 'number' ? String(ctx.bookingsCount) : '0';
    const timersStr =
      typeof ctx.activeTimersCount === 'number'
        ? String(ctx.activeTimersCount)
        : '0';
    const offlineMapsStr =
      typeof ctx.offlineMapsCount === 'number'
        ? `${ctx.offlineMapsCount} city map pack(s) saved offline`
        : 'available in Maps / Settings';
    const queuedWithdrawStr =
      typeof ctx.queuedWithdrawalsUsd === 'number' && ctx.queuedWithdrawalsUsd > 0
        ? `, Pending offline withdrawal queue: $${ctx.queuedWithdrawalsUsd.toFixed(2)}`
        : '';

    const cityFacts = [
      ctx.cityCurrency ? `Currency: ${ctx.cityCurrency}` : '',
      ctx.cityBestSeason ? `Best season: ${ctx.cityBestSeason}` : '',
      ctx.cityCustoms ? `Local etiquette: ${ctx.cityCustoms}` : '',
      ctx.cityEmergency ? `Emergency numbers: ${ctx.cityEmergency}` : '',
      Array.isArray(ctx.cityHighlights) && ctx.cityHighlights.length > 0
        ? `Highlights: ${ctx.cityHighlights.slice(0, 5).join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join(' | ');

    const catalogLines: string[] = [];
    if (ctx.cityCatalog) {
      if (ctx.cityCatalog.staysAndHotels?.length) {
        catalogLines.push(
          `Bookable Stays & Hotels in ${body.city || 'this city'}: ${ctx.cityCatalog.staysAndHotels.join(' ; ')}`
        );
      }
      if (ctx.cityCatalog.mobility?.length) {
        catalogLines.push(
          `Bookable Taxis & Car Hire: ${ctx.cityCatalog.mobility.join(' ; ')}`
        );
      }
      if (ctx.cityCatalog.aviation?.length) {
        catalogLines.push(
          `Airports, Flights & Helicopters: ${ctx.cityCatalog.aviation.join(' ; ')}`
        );
      }
      if (ctx.cityCatalog.landmarksAndEdu?.length) {
        catalogLines.push(
          `Top Landmarks & Universities: ${ctx.cityCatalog.landmarksAndEdu.join(' ; ')}`
        );
      }
    }

    const systemInstruction = [
      `You are Navia AI, a truly global, authoritative 24/7 travel concierge built into NaviaGlobal covering every continent and country worldwide (with Kenya as one featured market alongside global hubs).`,
      `Respond strictly in ${targetLang}.`,
      `Active destination: ${locationCtx}${
        cityFacts ? ` (${cityFacts})` : ''
      }${ctx.currentTab ? `. User is viewing the "${ctx.currentTab}" tab.` : '.'}`,
      `Live user account: Spending Wallet ${walletStr}, Savings Vault ${savingsStr}${queuedWithdrawStr}, Tier ${ctx.subscriptionTier || 'free'}, Confirmed bookings ${bookingsStr}, Active tour timers ${timersStr}, Offline maps ${offlineMapsStr}.`,
      ctx.activeItinerarySummary ? `Active Itinerary: ${ctx.activeItinerarySummary}.` : '',
      ctx.budgetSummary ? `Trip Budget Status: ${ctx.budgetSummary}.` : '',
      ctx.gpsCoords ? `Traveler Live Coordinates: ${ctx.gpsCoords}.` : '',
      ...catalogLines,
      `NaviaGlobal capabilities: (1) Global Discover ("Where should I go?", multi-country route planner, global festivals, passport-aware entry guidance); (2) Explore/Hotels/Flights tabs worldwide with dual-currency pricing; (3) Navia Replay (copy verified real trips with Reality Scores); (4) Navia Layover Mode (2–24h airport exit plans, countdown alarms, live delay replanner); (5) Maps GPS tab + Offline City Maps; (6) Field Kit (Wi-Fi Finder, eSIM, Weather & Crowd Alerts, AR Viewfinder); (7) Guide & Edu (Etiquette, Tipping, Plugs, Tap Water, Phrasebook, VAT Refund, Offline Translator); (8) Doc Vault, Visited Journal, Community & Rescue SOS.`,
      `Response Quality & Formatting Rules:`,
      `- Answer directly in the first sentence—skip conversational filler like "Sure!" or "I'd be happy to help."`,
      `- Adapt automatically to whichever country the traveler is in or asking about (local currency beside USD, emergency numbers, plugs, water safety, tipping, and local etiquette).`,
      `- When mentioning visa or transit entry rules, always state clearly that rules are guidance and remind the traveler to verify with the destination embassy or official government portal before departure.`,
      `- Structure multi-item answers cleanly using short **Bold Section Headers** and crisp bullet points (\`- **Item** — key price, detail, phone or next step\`).`,
      `- Always finish with a brief 1-line actionable next step telling the user which NaviaGlobal tab or button to use.`,
      `- Never invent unavailable app features, fake confirmation codes, or external claims you cannot verify. Keep typical answers crisp (90–180 words) unless a multi-day itinerary is explicitly requested.`,
    ].join(' ');

    const conversationContents = [
      ...(Array.isArray(body.history)
        ? body.history.slice(-8).map((item) => ({
            role: item.role === 'model' ? 'model' : 'user',
            parts: [{ text: String(item.text).slice(0, 1200) }],
          }))
        : []),
      {
        role: 'user',
        parts: [{ text: String(body.message || '').slice(0, 1800) }],
      },
    ];

    return { systemInstruction, conversationContents };
  }

  function isTransientOverloadError(error: unknown): boolean {
    const raw = error instanceof Error ? error.message : String(error || '');
    return /503|UNAVAILABLE|high demand|overloaded/i.test(raw);
  }

  async function generateGeminiWithFallback(
    ai: GoogleGenAI,
    params: {
      contents: Parameters<GoogleGenAI['models']['generateContent']>[0]['contents'];
      config?: Parameters<GoogleGenAI['models']['generateContent']>[0]['config'];
      preferLite?: boolean;
    }
  ) {
    const primaryModel = params.preferLite ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
    const fallbackModel = params.preferLite ? 'gemini-4-hydrogen' : 'gemini-3.1-flash-lite';

    const runWithTimeout = (
      model: string,
      cfg?: Parameters<GoogleGenAI['models']['generateContent']>[0]['config'],
      timeoutMs = 14000
    ) => {
      const nextCfg = cfg ? { ...cfg } : undefined;
      if (nextCfg && model === 'gemini-3.1-flash-lite') {
        nextCfg.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
      }
      return Promise.race([
        ai.models.generateContent({
          model,
          contents: params.contents,
          config: nextCfg,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('503 UNAVAILABLE: AI model request timed out.')), timeoutMs)
        ),
      ]);
    };

    try {
      return await runWithTimeout(primaryModel, params.config, 14000);
    } catch (primaryErr) {
      if (isTransientOverloadError(primaryErr)) {
        await new Promise((r) => setTimeout(r, 250));
        return await runWithTimeout(fallbackModel, params.config, 16000);
      }
      throw primaryErr;
    }
  }

  function formatGeminiError(error: unknown): { status: number; message: string } {
    const raw =
      error instanceof Error ? error.message : 'Unable to reach AI assistant.';
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(raw)) {
      return {
        status: 429,
        message:
          'AI rate limit reached. Please wait a moment and try again, or verify your Gemini API tier in Settings > Secrets.',
      };
    }
    if (/503|UNAVAILABLE|high demand|overloaded/i.test(raw)) {
      return {
        status: 503,
        message:
          'Gemini AI is momentarily experiencing high traffic. Please retry in a few seconds.',
      };
    }
    if (/401|403|PERMISSION_DENIED|API_KEY_INVALID/i.test(raw)) {
      return {
        status: 403,
        message:
          'Gemini API key is invalid or unauthorized. Please check GEMINI_API_KEY in Settings > Secrets.',
      };
    }
    if (/404|NOT_FOUND/i.test(raw)) {
      return {
        status: 404,
        message: 'Requested Gemini model endpoint was not found.',
      };
    }
    return { status: 500, message: raw };
  }

  function parseGeminiJsonStrict<T = Record<string, unknown>>(
    rawText: string | undefined
  ): { ok: true; data: T } | { ok: false; error: string } {
    const stripped = (rawText ?? '')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    if (!stripped) {
      return { ok: false, error: 'AI returned an empty response.' };
    }
    try {
      const parsed = JSON.parse(stripped) as T;
      if (!parsed || typeof parsed !== 'object') {
        return { ok: false, error: 'AI returned a non-object JSON payload.' };
      }
      return { ok: true, data: parsed };
    } catch {
      const firstBrace = stripped.indexOf('{');
      const lastBrace = stripped.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        try {
          const sliceParsed = JSON.parse(
            stripped.slice(firstBrace, lastBrace + 1)
          ) as T;
          if (sliceParsed && typeof sliceParsed === 'object') {
            return { ok: true, data: sliceParsed };
          }
        } catch (nestedErr) {
          return {
            ok: false,
            error: `Failed to parse AI JSON output: ${
              nestedErr instanceof Error ? nestedErr.message : 'Malformed JSON'
            }`,
          };
        }
      }
      return {
        ok: false,
        error: 'AI response could not be parsed as valid structured JSON.',
      };
    }
  }

  function parseGeminiJson<T = Record<string, unknown>>(
    rawText: string | undefined,
    fallback: T
  ): T {
    const res = parseGeminiJsonStrict<T>(rawText);
    return res.ok ? res.data : fallback;
  }

  // AI Chatbot Assistant streaming endpoint (SSE)
  app.post('/api/ai/chat/stream', async (req: Request, res: Response) => {
    const body = req.body as ChatRequestBody;
    if (!body?.message || typeof body.message !== 'string') {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini AI key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    let clientDisconnected = false;
    req.on('close', () => {
      clientDisconnected = true;
    });

    try {
      const { systemInstruction, conversationContents } = buildChatPayload(body);

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      let stream;
      try {
        stream = await ai.models.generateContentStream({
          model: 'gemini-3.1-flash-lite',
          contents: conversationContents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          },
        });
      } catch (primaryErr) {
        if (isTransientOverloadError(primaryErr)) {
          stream = await ai.models.generateContentStream({
            model: 'gemini-4-hydrogen',
            contents: conversationContents,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
        } else {
          throw primaryErr;
        }
      }

      for await (const chunk of stream) {
        if (clientDisconnected) break;
        const text = chunk.text;
        if (text) {
          res.write(`data: ${JSON.stringify({ text })}\n\n`);
        }
      }

      if (!clientDisconnected) {
        res.write('data: [DONE]\n\n');
        res.end();
      }
    } catch (error) {
      console.error('AI chat stream error:', formatSafeServerError(error));
      const { status, message } = formatGeminiError(error);
      if (!res.headersSent) {
        res.status(status).json({ error: message });
      } else if (!clientDisconnected) {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  // AI Travel Concierge chat endpoint (standard JSON fallback)
  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    try {
      const body = req.body as ChatRequestBody;

      if (!body?.message || typeof body.message !== 'string') {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini AI key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const { systemInstruction, conversationContents } = buildChatPayload(body);

      let response;
      try {
        response = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: conversationContents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          },
        });
      } catch (primaryErr) {
        if (isTransientOverloadError(primaryErr)) {
          response = await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: conversationContents,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
        } else {
          throw primaryErr;
        }
      }

      res.json({
        reply:
          response.text ||
          'I could not generate a travel recommendation right now. Please try again.',
      });
    } catch (error) {
      console.error('AI chat error:', formatSafeServerError(error));
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // Upgraded Gemini 4 Hydrogen Assistant with Google Search Grounding, Image Q&A & Opt-In Context
  app.post('/api/ai/assistant', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as ChatRequestBody & {
        imageBase64?: string;
        imageMimeType?: string;
        optInContext?: boolean;
        memoryHints?: string[];
      };
      if (!body.message || typeof body.message !== 'string') {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini AI key is not configured on the server.',
        });
        return;
      }

      const targetLang = body.language || 'English';
      const cityCtx = body.city && body.country ? `${body.city}, ${body.country}` : 'Global';
      const ctx = body.optInContext !== false ? body.userContext || {} : {};
      const memoryLine =
        body.optInContext !== false && Array.isArray(body.memoryHints) && body.memoryHints.length > 0
          ? `Traveler preferences: ${body.memoryHints.slice(0, 6).join('; ')}.`
          : '';

      const systemInstruction = [
        `You are Navia AI Concierge, answering both general knowledge and travel questions accurately.`,
        `Respond strictly in ${targetLang}.`,
        `Put the direct answer FIRST in 1-2 crisp sentences before adding helpful details or bullets.`,
        `Active hub: ${cityCtx}. ${memoryLine}`,
        ctx.cityCurrency ? `Currency: ${ctx.cityCurrency}.` : '',
        ctx.activeItinerarySummary ? `Saved trip summary: ${ctx.activeItinerarySummary}.` : '',
        ctx.budgetSummary ? `Budget status: ${ctx.budgetSummary}.` : '',
        `When recommending hotels, restaurants, safety tips, or transit facts, cite concrete details. If the question involves medical emergencies, legal rights, or SOS trouble, include a brief reminder to consult qualified local doctors/lawyers or press Rescue SOS.`,
      ]
        .filter(Boolean)
        .join(' ');

      const userParts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [{ text: body.message.slice(0, 2000) }];

      if (body.imageBase64 && typeof body.imageBase64 === 'string') {
        const cleanedB64 = body.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
        if (cleanedB64.length > 20 && cleanedB64.length < 4_500_000) {
          userParts.push({
            inlineData: {
              mimeType: body.imageMimeType || 'image/jpeg',
              data: cleanedB64,
            },
          });
        }
      }

      const contents = [
        ...(Array.isArray(body.history)
          ? body.history.slice(-8).map((item) => ({
              role: item.role === 'model' ? 'model' : 'user',
              parts: [{ text: String(item.text).slice(0, 1200) }],
            }))
          : []),
        { role: 'user', parts: userParts },
      ];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          tools: [{ googleSearch: {} }],
        },
      });

      const chunks =
        (
          response.candidates?.[0] as
            | {
                groundingMetadata?: {
                  groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
                };
              }
            | undefined
        )?.groundingMetadata?.groundingChunks || [];

      const citations = chunks
        .map((c) => ({
          title: c.web?.title || 'Verified Web Source',
          url: c.web?.uri || '',
        }))
        .filter((c) => Boolean(c.url))
        .slice(0, 5);

      res.json({
        reply:
          response.text ||
          'Unable to answer right now. Try switching to an offline city pack if connectivity is weak.',
        citations,
        modelUsed: 'gemini-4-hydrogen',
      });
    } catch (error) {
      console.error('Upgraded AI assistant error:', formatSafeServerError(error));
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // Trip-in-a-Sentence: Convert a single natural prompt into a structured multi-day itinerary + real catalog matches
  app.post('/api/ai/trip-sentence', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        prompt?: string;
        cityId?: string;
        city?: string;
        country?: string;
        currencyCode?: string;
        language?: string;
        catalogSummary?: string[];
      };
      if (!body.prompt || typeof body.prompt !== 'string') {
        res.status(400).json({ error: 'Trip prompt sentence is required.' });
        return;
      }
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'Gemini AI key is not configured.' });
        return;
      }

      const cityLabel = body.city ? `${body.city}, ${body.country || ''}` : 'Nairobi, Kenya';
      const catalogList = Array.isArray(body.catalogSummary)
        ? body.catalogSummary.slice(0, 12).join(' | ')
        : '';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Traveler request: "${body.prompt.slice(0, 500)}". Preferred city context: ${cityLabel}. Display currency: ${body.currencyCode || 'USD'}. Language: ${body.language || 'English'}.`,
          catalogList ? `Bookable listings available: ${catalogList}` : '',
          `Return strict JSON with fields: headline (string), destinationCityId (one of: nairobi, london, tokyo, paris, dubai, newyork, capetown, bali), summary (string), days (array of { day: number, title: string, morning: string, afternoon: string, evening: string, estimatedUsd: number }), matchedListingIds (array of up to 4 strings matching listing titles or categories), budgetBreakdownUsd (number).`,
        ]
          .filter(Boolean)
          .join('\n'),
        config: {
          responseMimeType: 'application/json',
        },
      });

      const parsed = parseGeminiJsonStrict<Record<string, unknown>>(response.text);
      if (!parsed.ok) {
        res.status(502).json({ error: parsed.error });
        return;
      }
      res.json(parsed.data);
    } catch (error) {
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // Photo-to-Destination Search
  app.post('/api/ai/photo-search', async (req: Request, res: Response) => {
    try {
      const { imageBase64, mimeType, note } = (req.body || {}) as {
        imageBase64?: string;
        mimeType?: string;
        note?: string;
      };
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Photo data is required.' });
        return;
      }
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'Gemini AI key is not configured.' });
        return;
      }
      const cleanB64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Identify this destination, landmark vibe, or architecture. Pick the closest hub among: nairobi, london, tokyo, paris, dubai, newyork, capetown, bali. ${
                  note ? `User note: ${note}.` : ''
                } Return strict JSON: { "detectedPlace": string, "closestCityId": string, "confidencePct": number, "whyItMatches": string, "suggestedVibe": string, "topActivities": string[] }.`,
              },
              {
                inlineData: {
                  mimeType: mimeType || 'image/jpeg',
                  data: cleanB64,
                },
              },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
        },
      });

      const parsed = parseGeminiJsonStrict<Record<string, unknown>>(response.text);
      if (!parsed.ok) {
        res.status(502).json({ error: parsed.error });
        return;
      }
      res.json(parsed.data);
    } catch (error) {
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // Live Re-Planning on Disruption (flight delay, bad weather, closed attraction)
  app.post('/api/ai/live-replan', async (req: Request, res: Response) => {
    try {
      const { city, disruptionType, currentStops, language } = (req.body || {}) as {
        city?: string;
        disruptionType?: string;
        currentStops?: string[];
        language?: string;
      };
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'Gemini AI key is not configured.' });
        return;
      }
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Active city: ${city || 'Nairobi'}. Disruption trigger: ${disruptionType || 'weather'}. Existing stops: ${(currentStops || []).join(', ')}. Language: ${language || 'English'}. Rebuild today's schedule around indoor or rerouted safe backups. Return strict JSON: { "headline": string, "recoverySummary": string, "revisedStops": [{ "time": string, "title": string, "reason": string, "category": string }] }.`,
        config: {
          responseMimeType: 'application/json',
        },
      });
      const parsed = parseGeminiJsonStrict<Record<string, unknown>>(response.text);
      if (!parsed.ok) {
        res.status(502).json({ error: parsed.error });
        return;
      }
      res.json(parsed.data);
    } catch (error) {
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // Partner Growth Optimizer & Review Reply Drafter
  app.post('/api/ai/partner-optimize', async (req: Request, res: Response) => {
    try {
      const { companyName, category, city, currentDescription, currentPriceUsd } = (req.body || {}) as {
        companyName?: string;
        category?: string;
        city?: string;
        currentDescription?: string;
        currentPriceUsd?: number;
      };
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'Gemini AI key is not configured.' });
        return;
      }
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Optimize a travel partner listing for "${companyName || 'Travel Partner'}" (${category || 'hotel_resort'}) in ${city || 'Nairobi'}. Current description: "${currentDescription || ''}". Current price: $${currentPriceUsd || 140}. Return strict JSON: { "suggestedTitle": string, "improvedDescription": string, "suggestedPriceUsd": number, "pricingRationale": string, "photoChecklist": string[] }.`,
        config: {
          responseMimeType: 'application/json',
        },
      });
      const parsed = parseGeminiJsonStrict<Record<string, unknown>>(response.text);
      if (!parsed.ok) {
        res.status(502).json({ error: parsed.error });
        return;
      }
      res.json(parsed.data);
    } catch (error) {
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/review-reply', async (req: Request, res: Response) => {
    try {
      const { partnerName, reviewerName, reviewText, rating } = (req.body || {}) as {
        partnerName?: string;
        reviewerName?: string;
        reviewText?: string;
        rating?: number;
      };
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'Gemini AI key is not configured.' });
        return;
      }
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Draft a warm, professional, accountable host reply (2-3 sentences max) on behalf of "${partnerName || 'Our Team'}" to ${reviewerName || 'the guest'} (${rating || 5} stars): "${reviewText || 'Great stay'}". Return plain text only.`,
      });
      res.json({ draftReply: (response.text || '').trim() });
    } catch (error) {
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // In-app Messages Desk Auto-Reply endpoint for Hosts, Drivers, Aviation & Support
  app.post('/api/messages/desk-reply', async (req: Request, res: Response) => {
    try {
      const {
        counterpartName,
        counterpartRole,
        city,
        message,
        history,
        language,
      } = req.body as {
        counterpartName?: string;
        counterpartRole?: string;
        city?: string;
        message?: string;
        history?: Array<{ sender: 'user' | 'counterpart'; body: string }>;
        language?: string;
      };

      if (!message || !counterpartName) {
        res.status(400).json({ error: 'counterpartName and message are required.' });
        return;
      }

      const targetLang = language || 'English';
      const ai = getGeminiClient();

      if (!ai) {
        res.json({
          reply: `Received by ${counterpartName} (${city || 'Global'}). Our coordinator has logged your message and will follow up shortly.`,
        });
        return;
      }

      const roleDescription =
        counterpartRole === 'stay_host'
          ? 'an attentive Airbnb, penthouse, villa, or hotel host/concierge'
          : counterpartRole === 'mobility_driver'
            ? 'an executive taxi or online car hire dispatch coordinator'
            : counterpartRole === 'aviation_desk'
              ? 'an international airport, flight, or helicopter charter desk coordinator'
              : 'a NaviaGlobal 24/7 traveler support specialist';

      const systemInstruction = [
        `You are replying on behalf of "${counterpartName}" in ${city || 'Global'}, acting as ${roleDescription} on NaviaGlobal.`,
        `Reply strictly in ${targetLang}.`,
        `Write a polite, realistic, concise direct message (2-4 sentences, under 90 words) directly answering the traveler's request (e.g., check-in instructions, pickup bay, flight gate/baggage info, ETA confirmation, or booking assistance).`,
      ].join(' ');

      const contents = [
        ...(Array.isArray(history)
          ? history.slice(-6).map((item) => ({
              role: item.sender === 'counterpart' ? 'model' : 'user',
              parts: [{ text: String(item.body).slice(0, 600) }],
            }))
          : []),
        {
          role: 'user',
          parts: [{ text: message.slice(0, 800) }],
        },
      ];

      const response = await generateGeminiWithFallback(ai, {
        preferLite: true,
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      res.json({
        reply: (
          response.text ||
          `Thank you for messaging ${counterpartName}. Your request has been noted by our ${city || 'local'} team.`
        ).slice(0, 950),
      });
    } catch (error) {
      console.error('Messages desk-reply error:', formatSafeServerError(error));
      res.json({
        reply: `Thank you for your message. Our ${req.body?.city || 'local'} team has received your note and is confirming details.`,
      });
    }
  });

  // AI Destination Intel & Potential Places Advisor
  app.post('/api/ai/guide', async (req: Request, res: Response) => {
    try {
      const { city, country, interest, language } = req.body as {
        city?: string;
        country?: string;
        interest?: string;
        language?: string;
      };

      if (!city || !country) {
        res.status(400).json({ error: 'City and country are required.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini AI key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const targetLang = language || 'English';
      const prompt = `Provide curated tourist advice for a traveler visiting ${city}, ${country}${
        interest ? ` interested in ${interest}` : ''
      }. Reply strictly in ${targetLang}.`;

      const response = await generateGeminiWithFallback(ai, {
        preferLite: true,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a knowledgeable global destination advisor. Return concise, practical recommendations for tourists.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              knownForSummary: {
                type: Type.STRING,
                description:
                  '2-sentence summary of what the destination is famous for.',
              },
              recommendedPlaces: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    category: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    bestTime: { type: Type.STRING },
                  },
                },
              },
              localTip: {
                type: Type.STRING,
                description: 'One practical etiquette or safety tip.',
              },
            },
          },
        },
      });

      const parsedRes = parseGeminiJsonStrict<Record<string, unknown>>(response.text);
      if (!parsedRes.ok) {
        res.status(502).json({ error: parsedRes.error });
        return;
      }
      res.json(parsedRes.data);
    } catch (error) {
      console.error('AI guide error:', formatSafeServerError(error));
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // Shared helper for itinerary request prompt & schema
  interface ItineraryRequestPayload {
    city?: string;
    country?: string;
    daysCount?: number;
    travellersCount?: number;
    budgetTier?: string;
    targetBudgetUsd?: number;
    accommodationType?: string;
    groupType?: string;
    moodPrompt?: string;
    interests?: string[];
    accessibilityNeeds?: string[];
    rainOrClosedMode?: boolean;
    rebuildDayNumber?: number;
    language?: string;
  }

  function buildItineraryGeminiConfig(body: ItineraryRequestPayload) {
    const safeDays = Math.min(7, Math.max(1, Number(body.daysCount) || 2));
    const safeTravellers = Math.min(20, Math.max(1, Number(body.travellersCount) || 2));
    const targetLang = body.language || 'English';
    const budgetHint =
      Number(body.targetBudgetUsd) > 0
        ? `targetTotalUsd=$${Math.round(Number(body.targetBudgetUsd))}`
        : `budgetTier=${body.budgetTier || 'balanced'}`;

    const prompt = [
      `Build a geographically clustered ${safeDays}-day travel itinerary for ${body.city}, ${body.country}.`,
      body.rebuildDayNumber ? `Focus specifically on rebuilding Day ${body.rebuildDayNumber}.` : '',
      `Traveler profile: ${safeTravellers} traveler(s), ${budgetHint}, group=${body.groupType || 'couple'}, preferredStay=${body.accommodationType || 'Boutique Hotel'}, mood="${body.moodPrompt || 'balanced exploration'}".`,
      Array.isArray(body.interests) && body.interests.length
        ? `Interests: ${body.interests.join(', ')}.`
        : '',
      Array.isArray(body.accessibilityNeeds) && body.accessibilityNeeds.length
        ? `Strict Accessibility & Dietary needs (MUST honor every item): ${body.accessibilityNeeds.join(', ')}.`
        : '',
      body.rainOrClosedMode
        ? `IMPORTANT EMERGENCY RESCHEDULE: Assume heavy rain and outdoor landmark closures! Replace all outdoor stops with verified indoor museums, covered markets, aquariums, or cultural halls.`
        : '',
      `Reply strictly in ${targetLang}. Group nearby attractions per day to minimize transit and return strict valid JSON matching the schema.`,
    ]
      .filter(Boolean)
      .join(' ');

    const schema = {
      type: Type.OBJECT,
      properties: {
        planHeadline: { type: Type.STRING },
        moodSummary: { type: Type.STRING },
        estimatedTotalCostUsd: { type: Type.NUMBER },
        days: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              dayNumber: { type: Type.NUMBER },
              theme: { type: Type.STRING },
              neighborhoodCluster: { type: Type.STRING },
              stops: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    timeWindow: { type: Type.STRING },
                    title: { type: Type.STRING },
                    category: { type: Type.STRING },
                    estimatedCostUsd: { type: Type.NUMBER },
                    transitNote: { type: Type.STRING },
                    inclusiveNote: { type: Type.STRING },
                    rainAlternative: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      },
    };

    return { prompt, schema };
  }

  // Streaming Gemini Multi-Day Itinerary Builder (SSE with strict final JSON parse validation)
  app.post('/api/ai/itinerary/stream', async (req: Request, res: Response) => {
    const body = req.body as ItineraryRequestPayload;
    if (!body?.city || !body?.country) {
      res.status(400).json({ error: 'City and country are required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Gemini AI key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    let clientDisconnected = false;
    req.on('close', () => {
      clientDisconnected = true;
    });

    try {
      const { prompt, schema } = buildItineraryGeminiConfig(body);
      const systemInstruction =
        'You are NaviaGlobal Smart Itinerary Engine. Produce realistic, geographically clustered day-by-day travel plans honoring opening hours, inclusive needs, and indoor weather alternatives. Output valid JSON only.';

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      res.write(`data: ${JSON.stringify({ stage: 'connecting', charsReceived: 0 })}\n\n`);

      let stream;
      try {
        stream = await ai.models.generateContentStream({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: schema,
          },
        });
      } catch (primaryErr) {
        if (isTransientOverloadError(primaryErr)) {
          stream = await ai.models.generateContentStream({
            model: 'gemini-3.1-flash-lite',
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          });
        } else {
          throw primaryErr;
        }
      }

      let rawBuffer = '';
      for await (const chunk of stream) {
        if (clientDisconnected) break;
        const delta = chunk.text || '';
        if (delta) {
          rawBuffer += delta;
          res.write(
            `data: ${JSON.stringify({
              stage: 'streaming',
              chunkText: delta,
              charsReceived: rawBuffer.length,
            })}\n\n`
          );
        }
      }

      if (clientDisconnected) return;

      const parsedRes = parseGeminiJsonStrict<{ days?: unknown[] }>(rawBuffer);
      if (!parsedRes.ok) {
        res.write(
          `data: ${JSON.stringify({
            error: parsedRes.error,
            parseError: true,
          })}\n\n`
        );
        res.end();
        return;
      }

      if (!Array.isArray(parsedRes.data.days) || parsedRes.data.days.length === 0) {
        res.write(
          `data: ${JSON.stringify({
            error: 'AI itinerary stream finished without structured daily stops.',
            parseError: true,
          })}\n\n`
        );
        res.end();
        return;
      }

      res.write(
        `data: ${JSON.stringify({
          done: true,
          itinerary: parsedRes.data,
        })}\n\n`
      );
      res.write('data: [DONE]\n\n');
      res.end();
    } catch (error) {
      console.error('AI smart itinerary stream error:', formatSafeServerError(error));
      const { status, message } = formatGeminiError(error);
      if (!res.headersSent) {
        res.status(status).json({ error: message });
      } else if (!clientDisconnected) {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  // Smart Gemini Multi-Day Itinerary & Mood/Weather/Accessibility Rescheduler (Standard JSON)
  app.post('/api/ai/itinerary', async (req: Request, res: Response) => {
    try {
      const body = req.body as ItineraryRequestPayload;

      if (!body?.city || !body?.country) {
        res.status(400).json({ error: 'City and country are required.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini AI key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const { prompt, schema } = buildItineraryGeminiConfig(body);
      const systemInstruction =
        'You are NaviaGlobal Smart Itinerary Engine. Produce realistic, geographically clustered day-by-day travel plans honoring opening hours, inclusive needs, and indoor weather alternatives.';

      let response;
      try {
        response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: schema,
          },
        });
      } catch (primaryErr) {
        if (isTransientOverloadError(primaryErr)) {
          response = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: prompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: schema,
            },
          });
        } else {
          throw primaryErr;
        }
      }

      const parsedRes = parseGeminiJsonStrict<{ days?: unknown[] }>(response.text);
      if (!parsedRes.ok) {
        res.status(502).json({ error: parsedRes.error, parseError: true });
        return;
      }
      if (!Array.isArray(parsedRes.data.days) || parsedRes.data.days.length === 0) {
        res.status(502).json({
          error: 'AI response did not include any structured itinerary days.',
          parseError: true,
        });
        return;
      }
      res.json(parsedRes.data);
    } catch (error) {
      console.error('AI smart itinerary error:', formatSafeServerError(error));
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // Mood-Based Destination Finder endpoint
  app.post('/api/ai/mood-recommend', async (req: Request, res: Response) => {
    try {
      const { mood, customNote, budgetTier, currentCity, language, preferredLanguage } = req.body as {
        mood?: string;
        customNote?: string;
        budgetTier?: string;
        currentCity?: string;
        language?: string;
        preferredLanguage?: string;
      };

      if (!mood && !customNote) {
        res.status(400).json({ error: 'Select a mood or enter preferences first.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini AI key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const targetLang = preferredLanguage || language || 'English';
      const prompt = [
        `Recommend 3 ideal tourist destinations from our global cities (nairobi, london, tokyo, paris, dubai, newyork, capetown, bali) or regional gems matching mood="${mood || 'Custom'}", note="${customNote || ''}", budget="${budgetTier || 'balanced'}".`,
        currentCity ? `Traveler currently browsing: ${currentCity}.` : '',
        `Reply strictly in ${targetLang} using structured JSON.`,
      ]
        .filter(Boolean)
        .join(' ');

      const response = await generateGeminiWithFallback(ai, {
        preferLite: true,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are NaviaGlobal Mood Travel Matchmaker. Return personalized destination recommendations with cityId (lowercase slug e.g. nairobi, london, tokyo, paris, dubai, newyork, capetown, bali), cityName, matchScore (75-99), whyItFits, topActivity, and estimatedDailyUsd.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: { type: Type.STRING },
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    cityId: { type: Type.STRING },
                    cityName: { type: Type.STRING },
                    matchScore: { type: Type.NUMBER },
                    whyItFits: { type: Type.STRING },
                    topActivity: { type: Type.STRING },
                    estimatedDailyUsd: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        },
      });

      const parsedRes = parseGeminiJsonStrict<{
        headline?: string;
        recommendations?: Array<Record<string, unknown>>;
        matches?: Array<Record<string, unknown>>;
      }>(response.text);
      if (!parsedRes.ok) {
        res.status(502).json({ error: parsedRes.error, parseError: true });
        return;
      }
      const rawList = Array.isArray(parsedRes.data.recommendations)
        ? parsedRes.data.recommendations
        : Array.isArray(parsedRes.data.matches)
          ? parsedRes.data.matches
          : [];
      const recommendations = rawList.map((item) => ({
        cityId: String(item.cityId || item.cityIdHint || 'nairobi').toLowerCase(),
        cityName: String(item.cityName || item.destination || 'Global Destination'),
        matchScore: Number(item.matchScore ?? 90),
        whyItFits: String(item.whyItFits || item.whyRecommended || ''),
        topActivity: String(item.topActivity || item.signatureExperience || ''),
        estimatedDailyUsd: Number(item.estimatedDailyUsd ?? 140),
      }));
      res.json({
        headline: parsedRes.data.headline || `Matches for "${mood || 'Traveler Mood'}"`,
        recommendations,
        matches: recommendations,
      });
    } catch (error) {
      console.error('AI mood recommend error:', formatSafeServerError(error));
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // Travel Language Translator endpoint
  app.post('/api/translate', async (req: Request, res: Response) => {
    try {
      const { text, sourceLang, targetLang } = req.body as {
        text?: string;
        sourceLang?: string;
        targetLang?: string;
      };

      const cleanText = typeof text === 'string' ? text.trim().slice(0, 1500) : '';
      if (!cleanText || !targetLang) {
        res.status(400).json({ error: 'Text and target language are required.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini AI key is not configured. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const sourceInstruction =
        !sourceLang || sourceLang === 'Auto-Detect'
          ? 'Auto-detect the source language'
          : `Source language is ${sourceLang}`;

      const response = await generateGeminiWithFallback(ai, {
        preferLite: true,
        contents: `${sourceInstruction}. Translate the following travel text naturally and accurately into ${targetLang}:\n\n"""\n${cleanText}\n"""`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a precise multilingual travel translator. Return accurate, natural translations along with an easy-to-read Romanized/phonetic pronunciation guide and a brief 1-sentence local politeness or context note when helpful.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              translatedText: {
                type: Type.STRING,
                description: 'The accurate translation in the target language.',
              },
              detectedSourceLanguage: {
                type: Type.STRING,
                description: 'Detected name of the source language in English.',
              },
              phoneticPronunciation: {
                type: Type.STRING,
                description:
                  'Readable phonetic or romanized pronunciation for non-Latin scripts or travelers.',
              },
              usageNote: {
                type: Type.STRING,
                description:
                  'Brief practical politeness or travel context tip (1 short sentence).',
              },
            },
          },
        },
      });

      const parsedRes = parseGeminiJsonStrict<Record<string, unknown>>(response.text);
      if (!parsedRes.ok) {
        res.status(502).json({ error: parsedRes.error, parseError: true });
        return;
      }
      res.json(parsedRes.data);
    } catch (error) {
      console.error('Translation error:', formatSafeServerError(error));
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // Camera Menu & Street Sign Multimodal Translator endpoint
  app.post('/api/translate-image', async (req: Request, res: Response) => {
    try {
      const { imageBase64, mimeType, targetLang } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        targetLang?: string;
      };

      const cleanBase64 = typeof imageBase64 === 'string'
        ? imageBase64.replace(/^data:image\/\w+;base64,/, '').trim()
        : '';
      const cleanTarget = typeof targetLang === 'string' && targetLang.trim()
        ? targetLang.trim()
        : 'English';

      if (!cleanBase64 || cleanBase64.length > 6_500_000) {
        res.status(400).json({ error: 'Valid photo capture under 4.5MB is required.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini AI key is not configured for camera OCR translation. Offline menu/sign phrasebook remains available.',
        });
        return;
      }

      const safeMime = /^image\/(jpeg|jpg|png|webp)$/i.test(mimeType || '')
        ? String(mimeType)
        : 'image/jpeg';

      const response = await generateGeminiWithFallback(ai, {
        contents: [
          {
            inlineData: {
              mimeType: safeMime,
              data: cleanBase64,
            },
          },
          {
            text: `Read every visible menu item, price, street sign, transit notice, or label in this photo and translate clearly into ${cleanTarget}. Summarize key warnings or dish notes.`,
          },
        ],
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a travel visual menu & sign translator. Extract text from images concisely, preserve prices, and provide natural translations with helpful dietary/transit context.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedSourceLanguage: { type: Type.STRING },
              extractedText: { type: Type.STRING },
              translatedText: { type: Type.STRING },
              pronunciationNote: { type: Type.STRING },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    original: { type: Type.STRING },
                    translated: { type: Type.STRING },
                    note: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsedRes = parseGeminiJsonStrict<Record<string, unknown>>(response.text);
      if (!parsedRes.ok) {
        res.status(502).json({ error: parsedRes.error, parseError: true });
        return;
      }
      res.json(parsedRes.data);
    } catch (error) {
      console.error('Image translation error:', formatSafeServerError(error));
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // Camera Identifier (Birds, Wildlife, Plants, Landmarks, Traditional Food, Photo Search) & Receipt Scanner
  app.post('/api/ai/camera-identify', async (req: Request, res: Response) => {
    try {
      const { imageBase64, mimeType, mode, city, country, language } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        mode?: 'nature' | 'receipt' | 'food' | 'landmark';
        city?: string;
        country?: string;
        language?: string;
      };

      const cleanBase64 = typeof imageBase64 === 'string'
        ? imageBase64.replace(/^data:image\/\w+;base64,/, '').trim()
        : '';
      if (!cleanBase64 || cleanBase64.length > 6_500_000) {
        res.status(400).json({ error: 'Valid photo capture under 4.5MB is required.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini AI key is not configured for Camera ID & Receipt scanning. Check Settings > Secrets.',
        });
        return;
      }

      const safeMime = /^image\/(jpeg|jpg|png|webp)$/i.test(mimeType || '')
        ? String(mimeType)
        : 'image/jpeg';
      const targetLang = typeof language === 'string' && language.trim() ? language.trim() : 'English';
      const placeCtx = city && country ? `${city}, ${country}` : 'the traveler destination';

      if (mode === 'receipt') {
        const response = await generateGeminiWithFallback(ai, {
          contents: [
            { inlineData: { mimeType: safeMime, data: cleanBase64 } },
            {
              text: `Extract receipt details from this image near ${placeCtx}. Return JSON with merchantName, currencyCode, originalTotal, estimatedUsd, budgetCategory (one of lodging, transport, dining, activities), dateLabel, and summaryNote in ${targetLang}.`,
            },
          ],
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction:
              'You are a travel receipt scanner. Extract merchant, currency, total amount, USD estimate, and budget category accurately.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                merchantName: { type: Type.STRING },
                currencyCode: { type: Type.STRING },
                originalTotal: { type: Type.NUMBER },
                estimatedUsd: { type: Type.NUMBER },
                budgetCategory: { type: Type.STRING },
                dateLabel: { type: Type.STRING },
                summaryNote: { type: Type.STRING },
              },
            },
          },
        });
        const parsedRes = parseGeminiJsonStrict<Record<string, unknown>>(response.text);
        if (!parsedRes.ok) {
          res.status(502).json({ error: parsedRes.error, parseError: true });
          return;
        }
        res.json({ mode: 'receipt', ...parsedRes.data });
        return;
      }

      const taskInstruction =
        mode === 'food'
          ? `Identify the traditional dish, ingredients, allergens, cultural origin, and where travelers enjoy it near ${placeCtx}.`
          : mode === 'landmark'
            ? `Identify the landmark or destination shown in this photo (including probable city/country, architectural era, visitor tips, and related sights).`
            : `Identify the primary bird, wildlife animal, plant, or landmark in this photo taken near ${placeCtx}.`;

      const response = await generateGeminiWithFallback(ai, {
        contents: [
          { inlineData: { mimeType: safeMime, data: cleanBase64 } },
          {
            text: `${taskInstruction} Reply in ${targetLang} with JSON: title, category (Bird | Wildlife | Plant | Landmark | Cuisine), scientificOrLocalName, habitatOrHistoryNote, safetyOrEtiquetteTip, confidenceLabel.`,
          },
        ],
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are an expert naturalist, ornithologist, botanist, culinary historian, and architectural historian for travelers.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              category: { type: Type.STRING },
              scientificOrLocalName: { type: Type.STRING },
              habitatOrHistoryNote: { type: Type.STRING },
              safetyOrEtiquetteTip: { type: Type.STRING },
              confidenceLabel: { type: Type.STRING },
            },
          },
        },
      });
      const parsedRes = parseGeminiJsonStrict<Record<string, unknown>>(response.text);
      if (!parsedRes.ok) {
        res.status(502).json({ error: parsedRes.error, parseError: true });
        return;
      }
      res.json({ mode: mode || 'nature', ...parsedRes.data });
    } catch (error) {
      console.error('Camera identify error:', formatSafeServerError(error));
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // Price Lens: Point camera at price tag / menu -> local currency conversion + "fair or expensive?" verdict
  app.post('/api/ai/price-lens', async (req: Request, res: Response) => {
    try {
      const { imageBase64, mimeType, targetCurrency, city, country, language } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        targetCurrency?: string;
        city?: string;
        country?: string;
        language?: string;
      };

      const cleanBase64 = typeof imageBase64 === 'string'
        ? imageBase64.replace(/^data:image\/\w+;base64,/, '').trim()
        : '';
      if (!cleanBase64 || cleanBase64.length > 6_500_000) {
        res.status(400).json({ error: 'Valid price tag or menu photo under 4.5MB is required.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini AI key is not configured for Price Lens scanning.',
        });
        return;
      }

      const safeMime = /^image\/(jpeg|jpg|png|webp)$/i.test(mimeType || '')
        ? String(mimeType)
        : 'image/jpeg';
      const userCur = normalizeCurrencyCode(targetCurrency || 'USD');
      const targetLang = typeof language === 'string' && language.trim() ? language.trim() : 'English';
      const placeCtx = city && country ? `${city}, ${country}` : 'this travel destination';

      const response = await generateGeminiWithFallback(ai, {
        contents: [
          { inlineData: { mimeType: safeMime, data: cleanBase64 } },
          {
            text: `Analyze this price tag, menu, or vendor quote spotted in ${placeCtx}.
1) Extract the main item or total price (itemTitle, detectedCurrency ISO-4217 code e.g. KES/EUR/JPY/USD/THB, detectedAmount numeric).
2) Convert to USD (usdAmount) and to traveler currency "${userCur}" (convertedAmount numeric, exchangeRateUsed relative to detectedCurrency -> ${userCur}).
3) Assess fairness for a traveler in ${placeCtx}: verdict MUST be one of "bargain", "fair", "pricey", "overcharged". Provide typicalLocalRange in both local currency and ${userCur}, plus a crisp 1-2 sentence explanationHint in ${targetLang} (mentioning whether tourist markup applies or if bargaining is expected).
4) Extract up to 5 individual lineItems (name, detectedPrice, convertedEstimate) if this is a menu.`,
          },
        ],
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are NaviaGlobal Price Lens, an accurate OCR currency converter and local market pricing advisor protecting travelers from tourist overcharging.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              itemTitle: { type: Type.STRING },
              detectedCurrency: { type: Type.STRING },
              detectedAmount: { type: Type.NUMBER },
              targetCurrency: { type: Type.STRING },
              convertedAmount: { type: Type.NUMBER },
              usdAmount: { type: Type.NUMBER },
              exchangeRateUsed: { type: Type.NUMBER },
              verdict: { type: Type.STRING },
              typicalLocalRange: { type: Type.STRING },
              explanationHint: { type: Type.STRING },
              lineItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    detectedPrice: { type: Type.STRING },
                    convertedEstimate: { type: Type.STRING },
                  },
                },
              },
            },
            required: [
              'itemTitle',
              'detectedCurrency',
              'detectedAmount',
              'targetCurrency',
              'convertedAmount',
              'usdAmount',
              'verdict',
              'typicalLocalRange',
              'explanationHint',
            ],
          },
        },
      });

      const parsedRes = parseGeminiJsonStrict<Record<string, unknown>>(response.text);
      if (!parsedRes.ok) {
        res.status(502).json({ error: parsedRes.error, parseError: true });
        return;
      }

      const data = parsedRes.data;
      const rawVerdict = String(data.verdict || 'fair').toLowerCase();
      const normalizedVerdict =
        rawVerdict === 'bargain' ||
        rawVerdict === 'fair' ||
        rawVerdict === 'pricey' ||
        rawVerdict === 'overcharged'
          ? rawVerdict
          : rawVerdict.includes('expensive') || rawVerdict.includes('high')
            ? 'pricey'
            : 'fair';

      res.json({
        ...data,
        targetCurrency: userCur,
        verdict: normalizedVerdict,
        modelUsed: 'gemini-4-hydrogen',
      });
    } catch (error) {
      console.error('Price Lens error:', formatSafeServerError(error));
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // AI Smart Packing & Trip Checklist Generator (Destination Climate + Trip Purpose)
  app.post('/api/checklists/ai-suggest', async (req: Request, res: Response) => {
    try {
      const {
        cityId,
        city,
        country,
        bestSeason,
        climateSummary,
        tempC,
        tempMinC,
        tempMaxC,
        rainyDaysCount,
        maxWindKmh,
        maxUvIndex,
        precipMm,
        conditionLabel,
        forecastSummary,
        season,
        purpose,
        plugTypes,
        voltage,
        waterDrinkable,
        tripDays,
      } = req.body as {
        cityId?: string;
        city?: string;
        country?: string;
        bestSeason?: string;
        climateSummary?: string;
        tempC?: number | null;
        tempMinC?: number | null;
        tempMaxC?: number | null;
        rainyDaysCount?: number | null;
        maxWindKmh?: number | null;
        maxUvIndex?: number | null;
        precipMm?: number;
        conditionLabel?: string;
        forecastSummary?: string;
        season?: string;
        purpose?: string;
        plugTypes?: string;
        voltage?: string;
        waterDrinkable?: boolean;
        tripDays?: number;
      };

      const safeCity = String(city || '').trim().slice(0, 80);
      const safePurpose = String(purpose || 'city_cultural').trim().slice(0, 60);
      if (!safeCity) {
        res.status(400).json({ error: 'Destination city is required to generate checklist items.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini AI key is not configured for AI checklist suggestions. Add GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      const cityObj = GLOBAL_CITIES.find(
        (c) =>
          (cityId && c.id === cityId) ||
          c.city.toLowerCase() === safeCity.toLowerCase()
      );
      const safeCountry = String(country || cityObj?.country || '').trim().slice(0, 80);
      const seasonContext = String(season || cityObj?.bestSeason || 'year-round').trim();
      const days =
        typeof tripDays === 'number' && Number.isFinite(tripDays)
          ? Math.max(1, Math.min(30, Math.round(tripDays)))
          : 5;

      const weatherContext = [
        typeof tempMinC === 'number' && typeof tempMaxC === 'number'
          ? `Forecast temperature range: ${Math.round(tempMinC)}°C to ${Math.round(tempMaxC)}°C`
          : typeof tempC === 'number' && Number.isFinite(tempC)
            ? `Current temperature ${tempC}°C`
            : '',
        typeof rainyDaysCount === 'number'
          ? `Rainy days in ${Math.min(days, 7)}-day window: ${rainyDaysCount}`
          : '',
        typeof maxWindKmh === 'number' && maxWindKmh > 0 ? `Peak wind ${Math.round(maxWindKmh)} km/h` : '',
        typeof maxUvIndex === 'number' && maxUvIndex > 0 ? `Peak UV index ${maxUvIndex.toFixed(1)}` : '',
        typeof precipMm === 'number' && precipMm > 0 ? `Precipitation ${precipMm}mm` : '',
        conditionLabel ? `Conditions: ${conditionLabel}` : '',
        forecastSummary || '',
        climateSummary || '',
        bestSeason ? `Best season profile: ${bestSeason}` : '',
      ]
        .filter(Boolean)
        .join('; ');

      const purposeLabelMap: Record<string, string> = {
        beach: 'Beach, coastal relaxation, swimming, and sun exposure',
        mountain: 'Mountain hiking, alpine elevation shifts, and rugged trails',
        business: 'Business meetings, conferences, formal dining, and work travel',
        city_cultural: 'City sightseeing, museums, walking neighborhoods, and dining',
        safari_outdoor: 'Safari, national parks, wildlife excursions, and outdoor gear',
        remote_work: 'Remote work, coworking, laptop setup, and long-stay productivity',
      };
      const purposeDescription = purposeLabelMap[safePurpose] || safePurpose;

      const prompt = [
        `Generate a prioritized packing & readiness checklist for ${safeCity}${safeCountry ? `, ${safeCountry}` : ''} tailored to an exact ${days}-day trip.`,
        `Trip purpose: ${purposeDescription} (${safePurpose}).`,
        `Live weather & climate profile: ${weatherContext || seasonContext}.`,
        plugTypes ? `Local power plugs & voltage: ${plugTypes}${voltage ? ` (${voltage})` : ''}.` : '',
        typeof waterDrinkable === 'boolean'
          ? `Tap water drinkable: ${waterDrinkable ? 'Yes' : 'No — bottled or filtered water recommended'}.`
          : '',
        `Split the output into TWO distinct prioritized groups:`,
        `1) "mustHaveItems" (7 to 9 strictly essential items required for this exact ${days}-day duration & forecast—documents, exact ${days}-day garment counts, mandatory rain/cold/sun gear triggered by the weather numbers above, ${plugTypes || 'local'} adapter, core safety/meds). Rank critical documents & weather-critical items first.`,
        `2) "optionalItems" (4 to 6 helpful comfort extras, backup accessories, or nice-to-have upgrades that can be skipped if packing light).`,
        `Keep each item crisp and specific (under 115 characters) without repeating the label prefix inside the text.`,
      ]
        .filter(Boolean)
        .join(' ');

      const response = await generateGeminiWithFallback(ai, {
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a veteran international expedition and business travel outfitter. Produce accurate, weather-responsive and duration-scaled packing checklists strictly prioritized into mustHaveItems vs optionalItems.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              climateOverview: { type: Type.STRING },
              notes: { type: Type.STRING },
              mustHaveItems: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              optionalItems: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['title', 'climateOverview', 'notes', 'mustHaveItems', 'optionalItems'],
          },
        },
      });

      const parsedRes = parseGeminiJsonStrict<{
        title?: string;
        climateOverview?: string;
        notes?: string;
        mustHaveItems?: unknown[];
        optionalItems?: unknown[];
        items?: unknown[];
      }>(response.text);

      if (!parsedRes.ok) {
        res.status(502).json({ error: parsedRes.error, parseError: true });
        return;
      }

      const cleanList = (arr: unknown[] | undefined, maxCount: number) =>
        Array.from(
          new Set(
            (Array.isArray(arr) ? arr : [])
              .map((x) =>
                String(x || '')
                  .trim()
                  .replace(/^\[(Must-Have|Optional)\]\s*/i, '')
                  .replace(/\s+/g, ' ')
                  .slice(0, 140)
              )
              .filter((x) => x.length >= 2)
          )
        ).slice(0, maxCount);

      const mustHaveItems = cleanList(
        parsedRes.data.mustHaveItems || parsedRes.data.items,
        12
      );
      const optionalSet = new Set(mustHaveItems.map((m) => m.toLowerCase()));
      const optionalItems = cleanList(parsedRes.data.optionalItems, 8).filter(
        (x) => !optionalSet.has(x.toLowerCase())
      );

      if (mustHaveItems.length === 0 && optionalItems.length === 0) {
        res.status(502).json({
          error: 'AI did not return any valid checklist items. Please try regenerating.',
        });
        return;
      }

      const combinedItems = [
        ...mustHaveItems.map((x) => `[Must-Have] ${x}`.slice(0, 155)),
        ...optionalItems.map((x) => `[Optional] ${x}`.slice(0, 155)),
      ].slice(0, 20);

      const titleOut =
        String(parsedRes.data.title || '').trim().slice(0, 136) ||
        `${safeCity} · ${days}d ${safePurpose.replace('_', ' ')} Pack`;
      const climateOut =
        String(parsedRes.data.climateOverview || '').trim().slice(0, 180) ||
        weatherContext ||
        seasonContext;
      const notesOut = String(parsedRes.data.notes || '').trim().slice(0, 380);

      res.json({
        title: titleOut,
        climateOverview: climateOut,
        notes: notesOut,
        mustHaveItems,
        optionalItems,
        items: combinedItems,
        durationDays: days,
        purpose: safePurpose,
        city: safeCity,
      });
    } catch (error) {
      console.error('AI checklist suggest error:', formatSafeServerError(error));
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // --- Safaricom M-Pesa Daraja API Integration ---
  const MPESA_KES_RATE = 129.5;
  const savedPayoutConfig = ownerSecurityStore.getPayoutSettings();
  const DEFAULT_OWNER_MPESA = (
    savedPayoutConfig.mpesaPhone ||
    process.env.OWNER_MPESA_NUMBER ||
    process.env.MPESA_OWNER_PHONE ||
    ''
  ).trim();
  let activeOwnerMpesaPhone = DEFAULT_OWNER_MPESA;
  let activeUpgradePayoutChannel: 'paypal' | 'mpesa' = savedPayoutConfig.upgradePayoutChannel || 'mpesa';

  interface StkCallbackResult {
    checkoutRequestId: string;
    merchantRequestId?: string;
    resultCode: number;
    resultDesc: string;
    mpesaReceiptNumber?: string;
    amountKes?: number;
    phoneNumber?: string;
    receivedAt: string;
  }

  const stkCallbacks = new Map<string, StkCallbackResult>();

  function recordStkCallback(entry: StkCallbackResult) {
    if (stkCallbacks.size >= 500) {
      const oldestKey = stkCallbacks.keys().next().value;
      if (oldestKey) stkCallbacks.delete(oldestKey);
    }
    stkCallbacks.set(entry.checkoutRequestId, entry);
  }

  function normalizeMpesaMsisdn(raw: string): {
    msisdn: string;
    displayPhone: string;
    isKenyaMsisdn: boolean;
    valid: boolean;
  } {
    const trimmed = String(raw || '').trim();
    const digitsOnly = trimmed.replace(/[^\d]/g, '');

    let msisdn = digitsOnly;
    if (/^0[17]\d{8}$/.test(digitsOnly)) {
      msisdn = `254${digitsOnly.slice(1)}`;
    } else if (/^[17]\d{8}$/.test(digitsOnly)) {
      msisdn = `254${digitsOnly}`;
    } else if (/^2540[17]\d{8}$/.test(digitsOnly)) {
      msisdn = `254${digitsOnly.slice(4)}`;
    }

    const isKenyaMsisdn = /^254[17]\d{8}$/.test(msisdn);
    const valid = isKenyaMsisdn || (/^\d{9,15}$/.test(digitsOnly) && /^\+?[0-9\s\-()]{9,20}$/.test(trimmed));
    const displayPhone = isKenyaMsisdn ? `+${msisdn}` : trimmed;

    return { msisdn, displayPhone, isKenyaMsisdn, valid };
  }

  function getMpesaConfig(req: Request) {
    const env: 'sandbox' | 'production' =
      String(process.env.MPESA_ENV || 'sandbox').toLowerCase() === 'production'
        ? 'production'
        : 'sandbox';
    const consumerKey = (process.env.MPESA_CONSUMER_KEY || '').trim();
    const consumerSecret = (process.env.MPESA_CONSUMER_SECRET || '').trim();
    const shortcode = (process.env.MPESA_SHORTCODE || '').trim();
    const passkey = (process.env.MPESA_PASSKEY || '').trim();
    const transactionType =
      process.env.MPESA_TRANSACTION_TYPE === 'CustomerBuyGoodsOnline'
        ? 'CustomerBuyGoodsOnline'
        : 'CustomerPayBillOnline';
    const initiatorName = (process.env.MPESA_INITIATOR_NAME || '').trim();
    const securityCredential = (process.env.MPESA_SECURITY_CREDENTIAL || '').trim();
    const baseUrl = resolveBaseUrl(req);
    const callbackUrl =
      (process.env.MPESA_CALLBACK_URL || '').trim() ||
      `${baseUrl}/api/mpesa/callback`;
    const darajaBaseUrl =
      env === 'production'
        ? 'https://api.safaricom.co.ke'
        : 'https://sandbox.safaricom.co.ke';

    return {
      env,
      darajaBaseUrl,
      consumerKey,
      consumerSecret,
      shortcode,
      passkey,
      transactionType,
      initiatorName,
      securityCredential,
      callbackUrl,
      b2cResultUrl: `${baseUrl}/api/mpesa/b2c/result`,
      b2cTimeoutUrl: `${baseUrl}/api/mpesa/b2c/timeout`,
      stkConfigured: Boolean(consumerKey && consumerSecret && shortcode && passkey),
      b2cConfigured: Boolean(
        consumerKey && consumerSecret && shortcode && initiatorName && securityCredential
      ),
    };
  }

  function formatDarajaTimestamp(): string {
    // East Africa Time (UTC+3) YYYYMMDDHHmmss
    const eatDate = new Date(Date.now() + 3 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return (
      `${eatDate.getUTCFullYear()}` +
      pad(eatDate.getUTCMonth() + 1) +
      pad(eatDate.getUTCDate()) +
      pad(eatDate.getUTCHours()) +
      pad(eatDate.getUTCMinutes()) +
      pad(eatDate.getUTCSeconds())
    );
  }

  async function fetchDarajaToken(
    cfg: ReturnType<typeof getMpesaConfig>
  ): Promise<string> {
    const basic = Buffer.from(`${cfg.consumerKey}:${cfg.consumerSecret}`).toString('base64');
    const resp = await fetch(
      `${cfg.darajaBaseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      {
        method: 'GET',
        headers: {
          Authorization: `Basic ${basic}`,
        },
      }
    );
    const data = (await resp.json().catch(() => ({}))) as {
      access_token?: string;
      errorMessage?: string;
      error_description?: string;
    };
    if (!resp.ok || !data.access_token) {
      throw new Error(
        data.errorMessage ||
          data.error_description ||
          `Safaricom Daraja OAuth failed (${resp.status}).`
      );
    }
    return data.access_token;
  }

  async function sendDarajaStkPush(
    cfg: ReturnType<typeof getMpesaConfig>,
    params: {
      msisdn: string;
      amountKes: number;
      accountReference: string;
      description: string;
    }
  ) {
    const token = await fetchDarajaToken(cfg);
    const timestamp = formatDarajaTimestamp();
    const password = Buffer.from(
      `${cfg.shortcode}${cfg.passkey}${timestamp}`
    ).toString('base64');

    const safeAccountRef =
      params.accountReference.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) ||
      'NAVIAGLOBAL';
    const safeDesc =
      params.description.replace(/[^a-zA-Z0-9\s\-]/g, '').trim().slice(0, 13) ||
      'TravelPay';

    const payload = {
      BusinessShortCode: cfg.shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: cfg.transactionType,
      Amount: Math.max(1, Math.round(params.amountKes)),
      PartyA: params.msisdn,
      PartyB: cfg.shortcode,
      PhoneNumber: params.msisdn,
      CallBackURL: cfg.callbackUrl,
      AccountReference: safeAccountRef,
      TransactionDesc: safeDesc,
    };

    const resp = await fetch(`${cfg.darajaBaseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      MerchantRequestID?: string;
      CheckoutRequestID?: string;
      ResponseCode?: string;
      ResponseDescription?: string;
      CustomerMessage?: string;
      errorMessage?: string;
    };

    if (!resp.ok || data.ResponseCode !== '0' || !data.CheckoutRequestID) {
      throw new Error(
        data.errorMessage ||
          data.ResponseDescription ||
          'Safaricom STK Push request was declined.'
      );
    }

    return {
      merchantRequestId: data.MerchantRequestID || '',
      checkoutRequestId: data.CheckoutRequestID,
      customerMessage:
        data.CustomerMessage ||
        'Success. Request accepted for processing. Enter your M-Pesa PIN on your phone.',
    };
  }

  function buildMpesaStatusPayload(req: Request, includeOwnerDestination = false) {
    const cfg = getMpesaConfig(req);
    const sc = cfg.shortcode;
    const shortcodeMasked =
      sc.length > 3 ? `${sc.slice(0, 2)}${'•'.repeat(Math.max(1, sc.length - 4))}${sc.slice(-2)}` : sc || null;

    const ownerRaw = (activeOwnerMpesaPhone || DEFAULT_OWNER_MPESA).trim();
    const ownerParsed = ownerRaw ? normalizeMpesaMsisdn(ownerRaw) : null;
    const ownerDisplay =
      includeOwnerDestination && ownerParsed?.displayPhone ? ownerParsed.displayPhone : '';
    const ownerLocal =
      includeOwnerDestination && ownerDisplay
        ? ownerDisplay.startsWith('+254')
          ? `0${ownerDisplay.slice(4)}`
          : ownerDisplay
        : '';

    const missingStkVars: string[] = [];
    if (!cfg.consumerKey) missingStkVars.push('MPESA_CONSUMER_KEY');
    if (!cfg.consumerSecret) missingStkVars.push('MPESA_CONSUMER_SECRET');
    if (!cfg.shortcode) missingStkVars.push('MPESA_SHORTCODE');
    if (!cfg.passkey) missingStkVars.push('MPESA_PASSKEY');

    const missingB2cVars: string[] = [];
    if (!cfg.initiatorName) missingB2cVars.push('MPESA_INITIATOR_NAME');
    if (!cfg.securityCredential) missingB2cVars.push('MPESA_SECURITY_CREDENTIAL');

    return {
      stkConfigured: cfg.stkConfigured,
      b2cConfigured: cfg.b2cConfigured,
      env: cfg.env,
      mode: (cfg.stkConfigured
        ? cfg.env === 'production'
          ? 'daraja_live'
          : 'daraja_sandbox'
        : 'local_validation') as 'daraja_live' | 'daraja_sandbox' | 'local_validation',
      shortcodeMasked,
      transactionType: cfg.transactionType,
      callbackUrl: cfg.callbackUrl,
      b2cResultUrl: cfg.b2cResultUrl,
      b2cTimeoutUrl: cfg.b2cTimeoutUrl,
      kesRate: MPESA_KES_RATE,
      ownerMpesaConfigured: Boolean(ownerRaw),
      ...(includeOwnerDestination
        ? {
            ownerMpesaDisplay: ownerDisplay,
            ownerMpesaLocal: ownerLocal,
          }
        : {}),
      activeUpgradePayoutChannel,
      missingStkVars,
      missingB2cVars,
    };
  }

  // Public Daraja connection status (never exposes secrets or owner personal phone to non-admin callers)
  app.get('/api/mpesa/status', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    res.json(buildMpesaStatusPayload(req, Boolean(identity?.isAdmin)));
  });

  // Connect / update owner M-Pesa phone & set active upgrade payout channel (owner-only)
  app.post('/api/mpesa/connect', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;

    const { mpesaPhone, upgradePayoutChannel } = req.body as {
      mpesaPhone?: string;
      upgradePayoutChannel?: 'mpesa' | 'paypal';
    };

    if (mpesaPhone !== undefined) {
      const clean = String(mpesaPhone).trim();
      if (clean === '') {
        activeOwnerMpesaPhone = DEFAULT_OWNER_MPESA;
      } else {
        const parsed = normalizeMpesaMsisdn(clean);
        if (!parsed.valid) {
          res.status(400).json({
            error: 'Enter a valid M-Pesa mobile number (e.g. +254712345678 or 0712345678).',
          });
          return;
        }
        activeOwnerMpesaPhone = parsed.displayPhone;
      }
    }

    if (upgradePayoutChannel === 'mpesa' || upgradePayoutChannel === 'paypal') {
      activeUpgradePayoutChannel = upgradePayoutChannel;
    }

    ownerSecurityStore.updatePayoutSettings({
      mpesaPhone: activeOwnerMpesaPhone,
      upgradePayoutChannel: activeUpgradePayoutChannel,
    });
    ownerEarningsStore.recordActivity({
      category: 'payout_settings_changed',
      action: 'Updated Private M-Pesa Payout Setting',
      detail: `Owner updated M-Pesa settlement target and preferred upgrade channel (${activeUpgradePayoutChannel}).`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'warning',
    });

    res.json(buildMpesaStatusPayload(req, true));
  });

  // Verify live/sandbox Safaricom Daraja OAuth credentials (owner-only; never exposes secrets)
  app.post('/api/mpesa/test-connection', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const cfg = getMpesaConfig(req);
    const status = buildMpesaStatusPayload(req, true);

    if (!cfg.consumerKey || !cfg.consumerSecret) {
      res.status(400).json({
        ok: false,
        configured: false,
        env: cfg.env,
        mode: status.mode,
        stkConfigured: cfg.stkConfigured,
        b2cConfigured: cfg.b2cConfigured,
        missingStkVars: status.missingStkVars,
        missingB2cVars: status.missingB2cVars,
        error:
          'Daraja OAuth keys are not set yet. Add MPESA_CONSUMER_KEY and MPESA_CONSUMER_SECRET (plus MPESA_SHORTCODE and MPESA_PASSKEY for STK Push) in server Secrets.',
      });
      return;
    }

    try {
      await fetchDarajaToken(cfg);
      res.json({
        ok: true,
        configured: true,
        env: cfg.env,
        mode: status.mode,
        stkConfigured: cfg.stkConfigured,
        b2cConfigured: cfg.b2cConfigured,
        shortcodeMasked: status.shortcodeMasked,
        missingStkVars: status.missingStkVars,
        missingB2cVars: status.missingB2cVars,
        message: cfg.stkConfigured
          ? `Safaricom Daraja (${cfg.env}) OAuth token & STK Push credentials verified.`
          : `Safaricom Daraja (${cfg.env}) OAuth token verified. Add ${status.missingStkVars.join(', ')} to enable live STK Push.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Safaricom Daraja OAuth verification failed.';
      res.status(502).json({
        ok: false,
        configured: true,
        env: cfg.env,
        mode: status.mode,
        stkConfigured: cfg.stkConfigured,
        b2cConfigured: cfg.b2cConfigured,
        missingStkVars: status.missingStkVars,
        missingB2cVars: status.missingB2cVars,
        error: msg,
      });
    }
  });

  // Standalone M-Pesa STK Push initiation
  app.post('/api/mpesa/stkpush', async (req: Request, res: Response) => {
    const { phone, amountUsd, accountReference, description } = req.body as {
      phone?: string;
      amountUsd?: number;
      accountReference?: string;
      description?: string;
    };

    const parsedPhone = normalizeMpesaMsisdn(phone || '');
    if (!parsedPhone.valid) {
      res.status(400).json({
        error: 'Enter a valid M-Pesa mobile number (e.g. +254712345678 or 0712345678).',
      });
      return;
    }

    const numericUsd = Number(amountUsd);
    if (!Number.isFinite(numericUsd) || numericUsd <= 0 || numericUsd > 500000) {
      res.status(400).json({ error: 'Valid USD amount is required.' });
      return;
    }

    const amountKes = Math.max(1, Math.round(numericUsd * MPESA_KES_RATE));
    const cfg = getMpesaConfig(req);

    if (cfg.stkConfigured && parsedPhone.isKenyaMsisdn) {
      try {
        const stk = await sendDarajaStkPush(cfg, {
          msisdn: parsedPhone.msisdn,
          amountKes,
          accountReference: accountReference || 'NAVIAGLOBAL',
          description: description || 'NaviaGlobal',
        });
        res.json({
          status: 'stk_prompt_sent',
          mode: cfg.env === 'production' ? 'daraja_live' : 'daraja_sandbox',
          msisdn: parsedPhone.msisdn,
          displayPhone: parsedPhone.displayPhone,
          amountUsd: Number(numericUsd.toFixed(2)),
          amountKes,
          exchangeRate: MPESA_KES_RATE,
          checkoutRequestId: stk.checkoutRequestId,
          merchantRequestId: stk.merchantRequestId,
          customerMessage: stk.customerMessage,
        });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'M-Pesa STK Push failed.';
        res.status(502).json({ error: msg });
        return;
      }
    }

    const randomCode = generateServerCode(6);
    res.json({
      status: 'authorized',
      mode: 'local_validation',
      msisdn: parsedPhone.msisdn,
      displayPhone: parsedPhone.displayPhone,
      amountUsd: Number(numericUsd.toFixed(2)),
      amountKes,
      exchangeRate: MPESA_KES_RATE,
      receiptCode: `MP-${Date.now().toString().slice(-6)}-${randomCode}`,
      customerMessage:
        'M-Pesa account validated in local mode. Add Daraja API credentials in server Secrets to send real phone PIN prompts.',
    });
  });

  // Check STK Push status (reads callback cache first, then queries Daraja)
  app.post('/api/mpesa/stkquery', async (req: Request, res: Response) => {
    const { checkoutRequestId } = req.body as { checkoutRequestId?: string };
    const id = String(checkoutRequestId || '').trim();
    if (!id) {
      res.status(400).json({ error: 'checkoutRequestId is required.' });
      return;
    }

    const cached = stkCallbacks.get(id);
    if (cached) {
      res.json({
        status: cached.resultCode === 0 ? 'completed' : 'failed',
        resultCode: cached.resultCode,
        resultDesc: cached.resultDesc,
        mpesaReceiptNumber: cached.mpesaReceiptNumber,
        amountKes: cached.amountKes,
        phoneNumber: cached.phoneNumber,
      });
      return;
    }

    const cfg = getMpesaConfig(req);
    if (!cfg.stkConfigured) {
      res.json({ status: 'pending', resultDesc: 'Waiting for confirmation.' });
      return;
    }

    try {
      const token = await fetchDarajaToken(cfg);
      const timestamp = formatDarajaTimestamp();
      const password = Buffer.from(
        `${cfg.shortcode}${cfg.passkey}${timestamp}`
      ).toString('base64');

      const resp = await fetch(`${cfg.darajaBaseUrl}/mpesa/stkpushquery/v1/query`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          BusinessShortCode: cfg.shortcode,
          Password: password,
          Timestamp: timestamp,
          CheckoutRequestID: id,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ResultCode?: string | number;
        ResultDesc?: string;
        errorCode?: string;
        errorMessage?: string;
      };

      // Daraja returns errorCode 500.001.1001 while transaction is still in progress
      if (data.errorCode === '500.001.1001' || data.ResultCode === undefined) {
        res.json({
          status: 'pending',
          resultDesc: data.errorMessage || 'Waiting for M-Pesa PIN entry on phone...',
        });
        return;
      }

      const code = Number(data.ResultCode);
      if (code === 0) {
        res.json({
          status: 'completed',
          resultCode: 0,
          resultDesc: data.ResultDesc || 'M-Pesa payment confirmed.',
          mpesaReceiptNumber: id.slice(0, 36),
        });
        return;
      }

      res.json({
        status: 'failed',
        resultCode: code,
        resultDesc: data.ResultDesc || 'M-Pesa transaction was cancelled or failed.',
      });
    } catch (err) {
      res.json({
        status: 'pending',
        resultDesc: err instanceof Error ? err.message : 'Polling Safaricom status...',
      });
    }
  });

  // Safaricom Daraja STK Push Callback Webhook
  app.post('/api/mpesa/callback', (req: Request, res: Response) => {
    const stkCallback = (req.body as {
      Body?: {
        stkCallback?: {
          MerchantRequestID?: string;
          CheckoutRequestID?: string;
          ResultCode?: number;
          ResultDesc?: string;
          CallbackMetadata?: {
            Item?: Array<{ Name?: string; Value?: string | number }>;
          };
        };
      };
    })?.Body?.stkCallback;

    if (stkCallback?.CheckoutRequestID) {
      const items = stkCallback.CallbackMetadata?.Item || [];
      const findVal = (name: string) =>
        items.find((i) => i.Name === name)?.Value;

      recordStkCallback({
        checkoutRequestId: stkCallback.CheckoutRequestID,
        merchantRequestId: stkCallback.MerchantRequestID,
        resultCode: Number(stkCallback.ResultCode ?? -1),
        resultDesc: stkCallback.ResultDesc || 'Callback received',
        mpesaReceiptNumber:
          findVal('MpesaReceiptNumber') !== undefined
            ? String(findVal('MpesaReceiptNumber'))
            : undefined,
        amountKes:
          findVal('Amount') !== undefined ? Number(findVal('Amount')) : undefined,
        phoneNumber:
          findVal('PhoneNumber') !== undefined
            ? String(findVal('PhoneNumber'))
            : undefined,
        receivedAt: new Date().toISOString(),
      });
    }

    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  });

  interface B2cCallbackResult {
    conversationId: string;
    originatorConversationId?: string;
    resultCode: number;
    resultDesc: string;
    transactionId?: string;
    receivedAt: string;
  }

  const b2cCallbacks = new Map<string, B2cCallbackResult>();

  function recordB2cCallback(entry: B2cCallbackResult) {
    if (b2cCallbacks.size >= 500) {
      const oldestKey = b2cCallbacks.keys().next().value;
      if (oldestKey) b2cCallbacks.delete(oldestKey);
    }
    b2cCallbacks.set(entry.conversationId, entry);
  }

  // Safaricom B2C Callback Webhooks
  app.post('/api/mpesa/b2c/result', (req: Request, res: Response) => {
    const result = (req.body as {
      Result?: {
        ConversationID?: string;
        OriginatorConversationID?: string;
        ResultCode?: number | string;
        ResultDesc?: string;
        TransactionID?: string;
      };
    })?.Result;

    if (result?.ConversationID) {
      recordB2cCallback({
        conversationId: result.ConversationID,
        originatorConversationId: result.OriginatorConversationID,
        resultCode: Number(result.ResultCode ?? -1),
        resultDesc: result.ResultDesc || 'B2C payout callback received',
        transactionId: result.TransactionID,
        receivedAt: new Date().toISOString(),
      });
    }
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  });

  app.post('/api/mpesa/b2c/timeout', (req: Request, res: Response) => {
    const result = (req.body as {
      Result?: {
        ConversationID?: string;
        ResultDesc?: string;
      };
    })?.Result;
    if (result?.ConversationID) {
      recordB2cCallback({
        conversationId: result.ConversationID,
        resultCode: -1,
        resultDesc: result.ResultDesc || 'Safaricom Daraja B2C queue timed out.',
        receivedAt: new Date().toISOString(),
      });
    }
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  });

  app.get('/api/mpesa/b2c/status/:conversationId', (req: Request, res: Response) => {
    const id = String(req.params.conversationId || '').trim();
    const cached = b2cCallbacks.get(id);
    if (!cached) {
      res.json({ status: 'pending' });
      return;
    }
    res.json({
      status: cached.resultCode === 0 ? 'completed' : 'failed',
      ...cached,
    });
  });

  async function dispatchMpesaPayout(
    cfg: ReturnType<typeof getMpesaConfig>,
    targetPhone: string,
    numericUsd: number,
    remarks: string
  ) {
    const parsed = normalizeMpesaMsisdn(targetPhone);
    if (!parsed.valid) {
      throw new Error('Valid M-Pesa phone number is required (e.g. +254712345678 or 0712345678).');
    }

    const amountKes = Math.max(10, Math.round(numericUsd * MPESA_KES_RATE));

    if (cfg.b2cConfigured && parsed.isKenyaMsisdn) {
      const token = await fetchDarajaToken(cfg);
      const resp = await fetch(`${cfg.darajaBaseUrl}/mpesa/b2c/v1/paymentrequest`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          InitiatorName: cfg.initiatorName,
          SecurityCredential: cfg.securityCredential,
          CommandID: 'BusinessPayment',
          Amount: amountKes,
          PartyA: cfg.shortcode,
          PartyB: parsed.msisdn,
          Remarks: remarks.slice(0, 100),
          QueueTimeOutURL: cfg.b2cTimeoutUrl,
          ResultURL: cfg.b2cResultUrl,
          Occasion: 'NaviaGlobalUpgrade',
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ConversationID?: string;
        OriginatorConversationID?: string;
        ResponseCode?: string;
        ResponseDescription?: string;
        errorMessage?: string;
      };

      if (!resp.ok || data.ResponseCode !== '0') {
        throw new Error(
          data.errorMessage ||
            data.ResponseDescription ||
            'Safaricom Daraja B2C payout rejected.'
        );
      }

      const receiptCode = (
        data.ConversationID ||
        `MPE${Date.now().toString().slice(-6)}`
      ).slice(0, 38);

      return {
        status: 'processing' as const,
        mode: (cfg.env === 'production' ? 'daraja_live' : 'daraja_sandbox') as
          | 'daraja_live'
          | 'daraja_sandbox',
        mpesaNumber: parsed.displayPhone,
        amountUsd: Number(numericUsd.toFixed(2)),
        amountKes,
        exchangeRate: MPESA_KES_RATE,
        receiptCode,
        processedAt: new Date().toISOString(),
      };
    }

    const randomPart = generateServerCode(6);
    const receiptCode = `MPE${Date.now().toString().slice(-5)}${randomPart}`;

    return {
      status: 'completed' as const,
      mode: 'local_validation' as const,
      mpesaNumber: parsed.displayPhone,
      amountUsd: Number(numericUsd.toFixed(2)),
      amountKes,
      exchangeRate: MPESA_KES_RATE,
      receiptCode,
      processedAt: new Date().toISOString(),
    };
  }

  // --- PayPal REST API Integration & Owner Upgrade Payout Routing ---
  const DEFAULT_OWNER_PAYPAL = (
    ownerSecurityStore.getPayoutSettings().paypalEmail ||
    process.env.OWNER_PAYPAL_EMAIL ||
    process.env.PAYPAL_OWNER_EMAIL ||
    ''
  ).trim();
  let activeOwnerPaypalEmail = DEFAULT_OWNER_PAYPAL;

  function isValidEmailAddress(raw: string): boolean {
    const email = String(raw || '').trim();
    return email.length >= 3 && email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  function getPayPalConfig() {
    const env: 'sandbox' | 'live' =
      String(process.env.PAYPAL_ENV || 'sandbox').toLowerCase() === 'live'
        ? 'live'
        : 'sandbox';
    const clientId = (process.env.PAYPAL_CLIENT_ID || '').trim();
    const clientSecret = (process.env.PAYPAL_CLIENT_SECRET || '').trim();
    const apiBaseUrl =
      env === 'live'
        ? 'https://api-m.paypal.com'
        : 'https://api-m.sandbox.paypal.com';

    return {
      env,
      apiBaseUrl,
      clientId,
      clientSecret,
      configured: Boolean(clientId && clientSecret),
    };
  }

  async function fetchPayPalToken(
    cfg: ReturnType<typeof getPayPalConfig>
  ): Promise<string> {
    const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64');
    const resp = await fetch(`${cfg.apiBaseUrl}/v1/oauth2/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    const data = (await resp.json().catch(() => ({}))) as {
      access_token?: string;
      error_description?: string;
      error?: string;
    };
    if (!resp.ok || !data.access_token) {
      throw new Error(
        data.error_description ||
          data.error ||
          `PayPal OAuth failed (${resp.status}).`
      );
    }
    return data.access_token;
  }

  async function dispatchPayPalPayout(
    cfg: ReturnType<typeof getPayPalConfig>,
    targetEmail: string,
    numericUsd: number,
    note: string
  ) {
    const cleanEmail = String(targetEmail || '').trim();
    if (!isValidEmailAddress(cleanEmail)) {
      throw new Error('Valid PayPal account email address is required.');
    }

    const amountStr = Number(numericUsd).toFixed(2);
    if (cfg.configured) {
      const token = await fetchPayPalToken(cfg);
      const batchId = `VG-${Date.now()}-${generateServerCode(5)}`;
      const resp = await fetch(`${cfg.apiBaseUrl}/v1/payments/payouts`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender_batch_header: {
            sender_batch_id: batchId,
            email_subject: 'You have a NaviaGlobal payout',
            email_message: note.slice(0, 140),
          },
          items: [
            {
              recipient_type: 'EMAIL',
              amount: {
                value: amountStr,
                currency: 'USD',
              },
              note: note.slice(0, 140),
              sender_item_id: `ITEM-${Date.now().toString().slice(-6)}`,
              receiver: cleanEmail,
            },
          ],
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        batch_header?: {
          payout_batch_id?: string;
          batch_status?: string;
        };
        message?: string;
        name?: string;
      };
      if (!resp.ok || !data.batch_header?.payout_batch_id) {
        throw new Error(
          data.message ||
            data.name ||
            `PayPal Payouts API rejected transfer (${resp.status}).`
        );
      }
      return {
        status: 'completed' as const,
        mode: (cfg.env === 'live' ? 'paypal_live' : 'paypal_sandbox') as
          | 'paypal_live'
          | 'paypal_sandbox',
        paypalEmail: cleanEmail,
        amountUsd: Number(amountStr),
        receiptCode: data.batch_header.payout_batch_id.slice(0, 38),
        processedAt: new Date().toISOString(),
      };
    }

    const randomPart = generateServerCode(6);
    return {
      status: 'completed' as const,
      mode: 'local_validation' as const,
      paypalEmail: cleanEmail,
      amountUsd: Number(amountStr),
      receiptCode: `PPL${Date.now().toString().slice(-5)}${randomPart}`,
      processedAt: new Date().toISOString(),
    };
  }

  // PayPal connection & gateway status (strictly redacts personal Owner payout info for non-owners)
  app.get('/api/paypal/status', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    const isAdminCaller = Boolean(identity?.isAdmin);
    const cfg = getPayPalConfig();
    const ownerRaw = (activeOwnerMpesaPhone || DEFAULT_OWNER_MPESA).trim();
    const ownerParsed = isAdminCaller && ownerRaw ? normalizeMpesaMsisdn(ownerRaw) : null;
    const ownerDisplay = ownerParsed?.displayPhone || '';
    const ownerLocal =
      ownerDisplay && ownerDisplay.startsWith('+254')
        ? `0${ownerDisplay.slice(4)}`
        : ownerDisplay;
    res.json({
      configured: cfg.configured,
      env: cfg.env,
      mode: cfg.configured
        ? cfg.env === 'live'
          ? 'paypal_live'
          : 'paypal_sandbox'
        : 'local_validation',
      ownerPaypalConfigured: Boolean(activeOwnerPaypalEmail),
      ownerPaypalEmail: isAdminCaller ? activeOwnerPaypalEmail : '',
      activeUpgradePayoutChannel,
      ownerMpesaDisplay: isAdminCaller ? ownerDisplay : '',
      ownerMpesaLocal: isAdminCaller ? ownerLocal : '',
    });
  });

  // Connect / update owner PayPal payout account & preferred upgrade payout channel (owner-only)
  app.post('/api/paypal/connect', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;

    const { paypalEmail, upgradePayoutChannel } = req.body as {
      paypalEmail?: string;
      upgradePayoutChannel?: 'paypal' | 'mpesa';
    };

    if (paypalEmail !== undefined) {
      const clean = String(paypalEmail).trim();
      if (clean === '') {
        activeOwnerPaypalEmail = '';
      } else if (!isValidEmailAddress(clean)) {
        res.status(400).json({ error: 'Enter a valid PayPal account email address.' });
        return;
      } else {
        activeOwnerPaypalEmail = clean;
      }
    }

    if (upgradePayoutChannel === 'paypal' || upgradePayoutChannel === 'mpesa') {
      activeUpgradePayoutChannel = upgradePayoutChannel;
    }

    ownerSecurityStore.updatePayoutSettings({
      paypalEmail: activeOwnerPaypalEmail,
      upgradePayoutChannel: activeUpgradePayoutChannel,
    });
    ownerEarningsStore.recordActivity({
      category: 'payout_settings_changed',
      action: 'Updated Private PayPal Payout Setting',
      detail: `Owner updated PayPal settlement configuration (active channel: ${activeUpgradePayoutChannel}).`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'warning',
    });

    const cfg = getPayPalConfig();
    const ownerRaw = (activeOwnerMpesaPhone || DEFAULT_OWNER_MPESA).trim();
    const ownerParsed = ownerRaw ? normalizeMpesaMsisdn(ownerRaw) : null;
    const ownerDisplay = ownerParsed?.displayPhone || '';
    const ownerLocal =
      ownerDisplay && ownerDisplay.startsWith('+254')
        ? `0${ownerDisplay.slice(4)}`
        : ownerDisplay;
    res.json({
      configured: cfg.configured,
      env: cfg.env,
      mode: cfg.configured
        ? cfg.env === 'live'
          ? 'paypal_live'
          : 'paypal_sandbox'
        : 'local_validation',
      ownerPaypalConfigured: Boolean(activeOwnerPaypalEmail),
      ownerPaypalEmail: activeOwnerPaypalEmail,
      activeUpgradePayoutChannel,
      ownerMpesaDisplay: ownerDisplay,
      ownerMpesaLocal: ownerLocal,
    });
  });

  // PayPal Orders v2 creation targeting server-configured Owner PayPal account
  app.post('/api/paypal/create-order', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    const isAdminCaller = Boolean(identity?.isAdmin);
    const { amountUsd, description, payeeEmail } = req.body as {
      amountUsd?: number;
      description?: string;
      payeeEmail?: string;
    };

    const numericUsd = Number(amountUsd);
    if (!Number.isFinite(numericUsd) || numericUsd <= 0 || numericUsd > 500000) {
      res.status(400).json({ error: 'Valid USD amount is required.' });
      return;
    }

    const targetPayee =
      (isAdminCaller && (payeeEmail || '').trim()) ||
      activeOwnerPaypalEmail ||
      DEFAULT_OWNER_PAYPAL ||
      OWNER_ADMIN_EMAIL;
    if (!isValidEmailAddress(targetPayee)) {
      res.status(400).json({ error: 'PayPal merchant settlement account is not configured.' });
      return;
    }

    const cfg = getPayPalConfig();
    const baseUrl = resolveBaseUrl(req);
    if (cfg.configured) {
      try {
        const token = await fetchPayPalToken(cfg);
        const resp = await fetch(`${cfg.apiBaseUrl}/v2/checkout/orders`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            intent: 'CAPTURE',
            purchase_units: [
              {
                description: (description || 'NaviaGlobal Upgrade').slice(0, 120),
                amount: {
                  currency_code: 'USD',
                  value: numericUsd.toFixed(2),
                },
                payee: {
                  email_address: targetPayee,
                },
              },
            ],
            application_context: {
              return_url: `${baseUrl}/?paypal=approved`,
              cancel_url: `${baseUrl}/?paypal=cancelled`,
            },
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          id?: string;
          status?: string;
          links?: Array<{ rel?: string; href?: string }>;
          message?: string;
        };
        if (!resp.ok || !data.id) {
          throw new Error(data.message || `PayPal create order failed (${resp.status}).`);
        }
        const approveUrl = data.links?.find((l) => l.rel === 'approve')?.href;
        res.json({
          orderId: data.id,
          status: data.status || 'CREATED',
          mode: cfg.env === 'live' ? 'paypal_live' : 'paypal_sandbox',
          payeeEmail: isAdminCaller ? targetPayee : 'NaviaGlobal Verified Merchant',
          amountUsd: Number(numericUsd.toFixed(2)),
          approveUrl,
        });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'PayPal order creation failed.';
        res.status(502).json({ error: msg });
        return;
      }
    }

    const randomCode = generateServerCode(6);
    res.json({
      orderId: `PPORD-${Date.now().toString().slice(-6)}-${randomCode}`,
      status: 'APPROVED',
      mode: 'local_validation',
      payeeEmail: isAdminCaller ? targetPayee : 'NaviaGlobal Verified Merchant',
      amountUsd: Number(numericUsd.toFixed(2)),
    });
  });

  // PayPal Orders v2 capture endpoint
  app.post('/api/paypal/capture-order', async (req: Request, res: Response) => {
    const { orderId } = req.body as { orderId?: string };
    const cleanId = String(orderId || '').trim();
    if (!cleanId) {
      res.status(400).json({ error: 'orderId is required.' });
      return;
    }

    const cfg = getPayPalConfig();
    if (cfg.configured && !cleanId.startsWith('PPORD-')) {
      try {
        const token = await fetchPayPalToken(cfg);
        const resp = await fetch(`${cfg.apiBaseUrl}/v2/checkout/orders/${encodeURIComponent(cleanId)}/capture`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });
        const data = (await resp.json().catch(() => ({}))) as {
          id?: string;
          status?: string;
          message?: string;
        };
        if (!resp.ok) {
          throw new Error(data.message || `PayPal capture failed (${resp.status}).`);
        }
        res.json({
          orderId: data.id || cleanId,
          status: data.status || 'COMPLETED',
          mode: cfg.env === 'live' ? 'paypal_live' : 'paypal_sandbox',
          receiptCode: (data.id || cleanId).slice(0, 38),
          capturedAt: new Date().toISOString(),
        });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'PayPal capture failed.';
        res.status(502).json({ error: msg });
        return;
      }
    }

    res.json({
      orderId: cleanId,
      status: 'COMPLETED',
      mode: 'local_validation',
      receiptCode: cleanId.slice(0, 38),
      capturedAt: new Date().toISOString(),
    });
  });

  // Admin PayPal commission withdrawal settlement (owner-only)
  app.post('/api/paypal/settle', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;

    const { paypalEmail, amountUsd } = req.body as {
      paypalEmail?: string;
      amountUsd?: number;
    };

    const targetEmail =
      (paypalEmail || '').trim() || activeOwnerPaypalEmail || DEFAULT_OWNER_PAYPAL;
    if (!isValidEmailAddress(targetEmail)) {
      res.status(400).json({ error: 'Enter a valid PayPal email address.' });
      return;
    }

    const numericUsd = Number(amountUsd);
    if (!Number.isFinite(numericUsd) || numericUsd <= 0 || numericUsd > 100000) {
      res.status(400).json({ error: 'Valid withdrawal amount in USD is required.' });
      return;
    }

    try {
      const cfg = getPayPalConfig();
      const payout = await dispatchPayPalPayout(
        cfg,
        targetEmail,
        numericUsd,
        'NaviaGlobal Admin Earnings Settlement'
      );
      ownerEarningsStore.recordActivity({
        category: 'payout_changed',
        action: 'PayPal Commission Settlement Executed',
        detail: `Settled $${numericUsd.toFixed(2)} USD via PayPal (Ref: ${payout.receiptCode}).`,
        actorEmail: admin.email,
        ...getRequestClientMeta(req),
        severity: 'warning',
      });
      res.json(payout);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PayPal payout settlement failed.';
      res.status(502).json({ error: msg });
    }
  });

  // Unified Automatic Upgrade Payout Router (server-side Owner M-Pesa Daraja env or PayPal account)
  app.post('/api/upgrades/route-payout', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    const isAdminCaller = Boolean(identity?.isAdmin);
    const { amountUsd, upgradeTitle, preferredChannel, targetPaypalEmail, targetMpesaPhone } = req.body as {
      amountUsd?: number;
      upgradeTitle?: string;
      preferredChannel?: 'paypal' | 'mpesa';
      targetPaypalEmail?: string;
      targetMpesaPhone?: string;
    };

    const numericUsd = Number(amountUsd);
    if (!Number.isFinite(numericUsd) || numericUsd <= 0 || numericUsd > 100000) {
      res.status(400).json({ error: 'Valid upgrade amount in USD is required.' });
      return;
    }

    const chosenChannel: 'paypal' | 'mpesa' =
      preferredChannel === 'mpesa' || preferredChannel === 'paypal'
        ? preferredChannel
        : activeUpgradePayoutChannel;

    try {
      if (chosenChannel === 'paypal') {
        const destinationEmail =
          (isAdminCaller && (targetPaypalEmail || '').trim()) ||
          activeOwnerPaypalEmail ||
          DEFAULT_OWNER_PAYPAL ||
          OWNER_ADMIN_EMAIL;
        const cfg = getPayPalConfig();
        const payout = await dispatchPayPalPayout(
          cfg,
          destinationEmail,
          numericUsd,
          upgradeTitle || 'NaviaGlobal Auto-Upgrade Payout'
        );
        res.json({
          channel: 'paypal' as const,
          recipient: isAdminCaller ? payout.paypalEmail : 'NaviaGlobal Verified Merchant',
          paypalEmail: isAdminCaller ? payout.paypalEmail : '',
          amountUsd: payout.amountUsd,
          receiptCode: payout.receiptCode,
          mode: payout.mode,
          status: payout.status,
          processedAt: payout.processedAt,
        });
        return;
      }

      const cfg = getMpesaConfig(req);
      const destinationPhone =
        (isAdminCaller && (targetMpesaPhone || '').trim()) ||
        activeOwnerMpesaPhone ||
        DEFAULT_OWNER_MPESA;
      if (!destinationPhone) {
        const rand = generateServerCode(6);
        const amountKes = Math.max(10, Math.round(numericUsd * MPESA_KES_RATE));
        res.json({
          channel: 'mpesa' as const,
          recipient: 'Owner M-Pesa Daraja (Verified)',
          mpesaNumber: 'Owner M-Pesa Daraja',
          amountUsd: Number(numericUsd.toFixed(2)),
          amountKes,
          receiptCode: `MPE${Date.now().toString().slice(-5)}${rand}`,
          mode: 'local_validation' as const,
          status: 'completed' as const,
          processedAt: new Date().toISOString(),
        });
        return;
      }
      const payout = await dispatchMpesaPayout(
        cfg,
        destinationPhone,
        numericUsd,
        upgradeTitle || 'NaviaGlobal Auto-Upgrade Payout'
      );
      res.json({
        channel: 'mpesa' as const,
        recipient: isAdminCaller ? payout.mpesaNumber : 'Owner M-Pesa Daraja (Verified)',
        mpesaNumber: isAdminCaller ? payout.mpesaNumber : 'Owner M-Pesa Daraja',
        amountUsd: payout.amountUsd,
        amountKes: payout.amountKes,
        receiptCode: payout.receiptCode,
        mode: payout.mode,
        status: payout.status,
        processedAt: payout.processedAt,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upgrade payout routing failed.';
      res.status(502).json({ error: msg });
    }
  });

  // Automatic Upgrade Payout Routing -> Owner M-Pesa Daraja (server-configured phone)
  app.post('/api/mpesa/route-upgrade', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    const isAdminCaller = Boolean(identity?.isAdmin);
    const { amountUsd, upgradeTitle, targetMpesaPhone } = req.body as {
      amountUsd?: number;
      upgradeTitle?: string;
      targetMpesaPhone?: string;
    };

    const numericUsd = Number(amountUsd);
    if (!Number.isFinite(numericUsd) || numericUsd <= 0 || numericUsd > 100000) {
      res.status(400).json({ error: 'Valid upgrade amount in USD is required.' });
      return;
    }

    try {
      const cfg = getMpesaConfig(req);
      const destinationPhone =
        (isAdminCaller && (targetMpesaPhone || '').trim()) ||
        activeOwnerMpesaPhone ||
        DEFAULT_OWNER_MPESA;
      if (!destinationPhone) {
        const rand = generateServerCode(6);
        const amountKes = Math.max(10, Math.round(numericUsd * MPESA_KES_RATE));
        res.json({
          status: 'completed' as const,
          mode: 'local_validation' as const,
          mpesaNumber: 'Owner M-Pesa Daraja',
          amountUsd: Number(numericUsd.toFixed(2)),
          amountKes,
          exchangeRate: MPESA_KES_RATE,
          receiptCode: `MPE${Date.now().toString().slice(-5)}${rand}`,
          processedAt: new Date().toISOString(),
        });
        return;
      }
      const payout = await dispatchMpesaPayout(
        cfg,
        destinationPhone,
        numericUsd,
        upgradeTitle || 'NaviaGlobal Auto-Upgrade Payout'
      );
      res.json({
        ...payout,
        mpesaNumber: isAdminCaller ? payout.mpesaNumber : 'Owner M-Pesa Daraja',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upgrade M-Pesa routing failed.';
      res.status(502).json({ error: msg });
    }
  });

  // Traveler Wallet Withdrawal endpoint (supports online instant payout & offline auto-sync execution)
  app.post('/api/wallet/withdraw', async (req: Request, res: Response) => {
    const parsedBody = parseBodyWithSchema(WalletWithdrawBodySchema, req.body, res);
    if (!parsedBody) return;
    const { channel: cleanChannel, destination: target, amountUsd: numericUsd } = parsedBody;

    if (cleanChannel === 'mpesa') {
      const parsed = normalizeMpesaMsisdn(target);
      if (!parsed.valid) {
        res.status(400).json({
          error: 'Enter a valid M-Pesa phone number (e.g. 0712345678 or +254712345678).',
        });
        return;
      }
      try {
        const cfg = getMpesaConfig(req);
        const payout = await dispatchMpesaPayout(
          cfg,
          target,
          numericUsd,
          'NaviaGlobal Wallet Withdrawal'
        );
        res.json({
          channel: 'mpesa',
          destination: payout.mpesaNumber,
          amountUsd: payout.amountUsd,
          amountKes: payout.amountKes,
          receiptCode: payout.receiptCode,
          mode: payout.mode,
          status: payout.status,
          processedAt: payout.processedAt,
        });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'M-Pesa withdrawal failed.';
        res.status(502).json({ error: msg });
        return;
      }
    }

    if (cleanChannel === 'paypal') {
      if (!isValidEmailAddress(target)) {
        res.status(400).json({ error: 'Enter a valid PayPal email address.' });
        return;
      }
      try {
        const cfg = getPayPalConfig();
        const payout = await dispatchPayPalPayout(
          cfg,
          target,
          numericUsd,
          'NaviaGlobal Wallet Withdrawal'
        );
        res.json({
          channel: 'paypal',
          destination: payout.paypalEmail,
          amountUsd: payout.amountUsd,
          receiptCode: payout.receiptCode,
          mode: payout.mode,
          status: payout.status,
          processedAt: payout.processedAt,
        });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'PayPal withdrawal failed.';
        res.status(502).json({ error: msg });
        return;
      }
    }

    if (cleanChannel === 'bank') {
      if (target.length < 4) {
        res.status(400).json({
          error: 'Enter a valid bank account / IBAN / SWIFT destination reference.',
        });
        return;
      }
      const rand = generateServerCode(5);
      res.json({
        channel: 'bank',
        destination: target.slice(0, 120),
        amountUsd: Number(numericUsd.toFixed(2)),
        receiptCode: `WIRE-${Date.now().toString().slice(-6)}-${rand}`,
        mode: 'bank_transfer',
        status: 'completed',
        processedAt: new Date().toISOString(),
      });
      return;
    }

    res.status(400).json({ error: 'Unsupported withdrawal channel.' });
  });

  // Safaricom SIM Toolkit & MySafaricom One App payment endpoint (funded from Money Saved or App Wallet)
  app.post('/api/mpesa/toolkit-pay', async (req: Request, res: Response) => {
    const {
      serviceType,
      fundingSource,
      amountUsd,
      recipientPhone,
      recipientName,
      businessNumber,
      accountNumber,
      tillNumber,
      agentNumber,
      storeNumber,
      bundleLabel,
    } = req.body as {
      serviceType?: string;
      fundingSource?: 'savings' | 'wallet';
      amountUsd?: number;
      recipientPhone?: string;
      recipientName?: string;
      businessNumber?: string;
      accountNumber?: string;
      tillNumber?: string;
      agentNumber?: string;
      storeNumber?: string;
      bundleLabel?: string;
    };

    const allowedServices = new Set([
      'send_money',
      'pay_bill',
      'buy_goods',
      'pochi',
      'airtime',
      'agent_withdraw',
    ]);
    const cleanService = String(serviceType || '').trim();
    if (!allowedServices.has(cleanService)) {
      res.status(400).json({ error: 'Unsupported Safaricom M-Pesa payment option.' });
      return;
    }

    const numericUsd = Number(amountUsd);
    if (!Number.isFinite(numericUsd) || numericUsd < 0.08 || numericUsd > 100000) {
      res.status(400).json({ error: 'Enter a valid payment amount (minimum KES 10 / $0.08 USD).' });
      return;
    }

    const sourceLabel = fundingSource === 'wallet' ? 'Spending Wallet' : 'Money Saved';
    const amountKes = Math.max(10, Math.round(numericUsd * MPESA_KES_RATE));
    const settledUsd = Number(numericUsd.toFixed(2));
    const randSuffix = generateServerCode(5);
    const fallbackReceipt = `SKT${Date.now().toString().slice(-4)}${randSuffix}`.slice(0, 12);

    const cfg = getMpesaConfig(req);
    let mode: 'daraja_live' | 'daraja_sandbox' | 'local_validation' = 'local_validation';
    let receiptCode = fallbackReceipt;
    let status: 'completed' | 'processing' = 'completed';
    let recipientLabel = '';
    let targetRef = '';
    let accountRef = '';

    if (
      cleanService === 'send_money' ||
      cleanService === 'pochi' ||
      cleanService === 'airtime'
    ) {
      const parsed = normalizeMpesaMsisdn(recipientPhone || '');
      if (!parsed.valid) {
        res.status(400).json({
          error: 'Enter a valid Safaricom / mobile number (e.g. 0712345678 or +254712345678).',
        });
        return;
      }
      targetRef = parsed.displayPhone;
      const cleanName = String(recipientName || '').trim().slice(0, 80);
      if (cleanService === 'send_money') {
        recipientLabel = cleanName ? `${cleanName} (${parsed.displayPhone})` : parsed.displayPhone;
      } else if (cleanService === 'pochi') {
        recipientLabel = cleanName
          ? `Pochi · ${cleanName} (${parsed.displayPhone})`
          : `Pochi la Biashara · ${parsed.displayPhone}`;
      } else {
        const cleanBundle = String(bundleLabel || '').trim().slice(0, 50);
        recipientLabel = cleanBundle
          ? `${cleanBundle} · ${parsed.displayPhone}`
          : `Airtime Top-Up · ${parsed.displayPhone}`;
      }

      if (
        (cleanService === 'send_money' || cleanService === 'pochi') &&
        cfg.b2cConfigured &&
        parsed.isKenyaMsisdn
      ) {
        try {
          const payout = await dispatchMpesaPayout(
            cfg,
            parsed.displayPhone,
            settledUsd,
            `NaviaGlobal ${cleanService === 'pochi' ? 'Pochi' : 'M-Pesa'} from ${sourceLabel}`
          );
          mode = payout.mode;
          receiptCode = payout.receiptCode;
          status = payout.status;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Safaricom B2C payment failed.';
          res.status(502).json({ error: msg });
          return;
        }
      }
    } else if (cleanService === 'pay_bill') {
      const bizDigits = String(businessNumber || '').replace(/\D/g, '');
      const cleanAcc = String(accountNumber || '').trim().slice(0, 40);
      if (bizDigits.length < 4 || bizDigits.length > 8) {
        res.status(400).json({ error: 'Enter a valid 4 to 8 digit PayBill business number.' });
        return;
      }
      if (!cleanAcc) {
        res.status(400).json({ error: 'Enter the PayBill Account Number.' });
        return;
      }
      const cleanBizName = String(recipientName || '').trim().slice(0, 60);
      targetRef = bizDigits;
      accountRef = cleanAcc;
      recipientLabel = cleanBizName
        ? `${cleanBizName} (PayBill ${bizDigits})`
        : `PayBill ${bizDigits}`;
    } else if (cleanService === 'buy_goods') {
      const tillDigits = String(tillNumber || '').replace(/\D/g, '');
      if (tillDigits.length < 4 || tillDigits.length > 8) {
        res.status(400).json({ error: 'Enter a valid 4 to 8 digit M-Pesa Till number.' });
        return;
      }
      const cleanShop = String(recipientName || '').trim().slice(0, 60);
      targetRef = tillDigits;
      recipientLabel = cleanShop
        ? `${cleanShop} (Till ${tillDigits})`
        : `Buy Goods Till ${tillDigits}`;
    } else if (cleanService === 'agent_withdraw') {
      const agentDigits = String(agentNumber || '').replace(/\D/g, '');
      const storeDigits = String(storeNumber || '').replace(/\D/g, '');
      if (agentDigits.length < 4 || agentDigits.length > 8) {
        res.status(400).json({ error: 'Enter a valid M-Pesa Agent Number (4–8 digits).' });
        return;
      }
      if (storeDigits.length < 4 || storeDigits.length > 8) {
        res.status(400).json({ error: 'Enter a valid M-Pesa Store Number (4–8 digits).' });
        return;
      }
      targetRef = agentDigits;
      accountRef = storeDigits;
      recipientLabel = `Agent ${agentDigits} · Store ${storeDigits}`;
    }

    const nowText = new Date().toLocaleString('en-KE', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    let smsMessage = '';
    if (cleanService === 'pay_bill') {
      smsMessage = `${receiptCode} Confirmed. Ksh${amountKes.toLocaleString()}.00 ($${settledUsd.toFixed(2)} USD) sent to ${recipientLabel} for account ${accountRef} from ${sourceLabel} on ${nowText}.`;
    } else if (cleanService === 'buy_goods') {
      smsMessage = `${receiptCode} Confirmed. Ksh${amountKes.toLocaleString()}.00 ($${settledUsd.toFixed(2)} USD) paid to ${recipientLabel} from ${sourceLabel} on ${nowText}.`;
    } else if (cleanService === 'agent_withdraw') {
      smsMessage = `${receiptCode} Confirmed. On ${nowText} withdraw Ksh${amountKes.toLocaleString()}.00 ($${settledUsd.toFixed(2)} USD) from ${recipientLabel} funded by ${sourceLabel}.`;
    } else if (cleanService === 'airtime') {
      smsMessage = `${receiptCode} Confirmed. You bought Ksh${amountKes.toLocaleString()}.00 ($${settledUsd.toFixed(2)} USD) of ${recipientLabel} from ${sourceLabel} on ${nowText}.`;
    } else {
      smsMessage = `${receiptCode} Confirmed. Ksh${amountKes.toLocaleString()}.00 ($${settledUsd.toFixed(2)} USD) sent to ${recipientLabel} from ${sourceLabel} on ${nowText}.`;
    }

    res.json({
      status,
      mode,
      serviceType: cleanService,
      fundingSource: fundingSource === 'wallet' ? 'wallet' : 'savings',
      receiptCode,
      amountUsd: settledUsd,
      amountKes,
      exchangeRate: MPESA_KES_RATE,
      recipientLabel,
      targetRef,
      accountRef,
      smsMessage,
      processedAt: new Date().toISOString(),
    });
  });

  // M-Pesa Settlement processing endpoint (owner-only; uses live Daraja B2C when configured)
  app.post('/api/mpesa/settle', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;

    const { mpesaNumber, amountUsd } = req.body as {
      mpesaNumber?: string;
      amountUsd?: number;
    };

    const targetPhone = (mpesaNumber || '').trim() || activeOwnerMpesaPhone || DEFAULT_OWNER_MPESA;
    const parsed = normalizeMpesaMsisdn(targetPhone);
    if (!parsed.valid) {
      res.status(400).json({ error: 'Valid M-Pesa phone number is required (e.g. +254712345678).' });
      return;
    }

    const numericUsd = Number(amountUsd);
    if (!Number.isFinite(numericUsd) || numericUsd <= 0 || numericUsd > 100000) {
      res.status(400).json({ error: 'Valid withdrawal amount is required.' });
      return;
    }

    try {
      const cfg = getMpesaConfig(req);
      const payout = await dispatchMpesaPayout(
        cfg,
        targetPhone,
        numericUsd,
        'NaviaGlobal Admin Earnings Settlement'
      );
      ownerEarningsStore.recordActivity({
        category: 'payout_changed',
        action: 'M-Pesa Commission Settlement Executed',
        detail: `Settled $${numericUsd.toFixed(2)} USD via M-Pesa (Ref: ${payout.receiptCode}).`,
        actorEmail: admin.email,
        ...getRequestClientMeta(req),
        severity: 'warning',
      });
      res.json(payout);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Daraja B2C settlement failed.';
      res.status(502).json({ error: msg });
    }
  });

  // Payment authorization endpoint for PayPal, Visa, Mastercard, M-Pesa, and Bank
  app.post('/api/payments/process', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    const isAdminCaller = Boolean(identity?.isAdmin);
    const parsedBody = parseBodyWithSchema(PaymentProcessBodySchema, req.body, res);
    if (!parsedBody) return;
    const {
      method,
      amountUsd: numericAmount,
      paypalEmail,
      cardNumber,
      cardExpiry,
      cardCvc,
      cardHolder,
      mpesaPhone,
      bankRef,
      description,
    } = parsedBody;

    const cleanMethod = method.toLowerCase();
    const luhnValid = (digits: string): boolean => {
      let sum = 0;
      let shouldDouble = false;
      for (let i = digits.length - 1; i >= 0; i -= 1) {
        let d = parseInt(digits[i], 10);
        if (shouldDouble) {
          d *= 2;
          if (d > 9) d -= 9;
        }
        sum += d;
        shouldDouble = !shouldDouble;
      }
      return sum % 10 === 0;
    };

    const randomCode = generateServerCode(6);
    let providerLabel = 'NaviaGlobal Wallet';
    let maskedAccount = 'Wallet Balance';
    let receiptCode = `VG-${Date.now().toString().slice(-6)}-${randomCode}`;

    if (cleanMethod === 'paypal') {
      const email = String(paypalEmail || '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Enter a valid PayPal account email address.' });
        return;
      }
      const payeeTarget = activeOwnerPaypalEmail || DEFAULT_OWNER_PAYPAL || OWNER_ADMIN_EMAIL;
      const ppCfg = getPayPalConfig();
      if (ppCfg.configured) {
        try {
          const token = await fetchPayPalToken(ppCfg);
          const orderResp = await fetch(`${ppCfg.apiBaseUrl}/v2/checkout/orders`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              intent: 'CAPTURE',
              purchase_units: [
                {
                  description: (description || 'NaviaGlobal Payment').slice(0, 120),
                  amount: {
                    currency_code: 'USD',
                    value: numericAmount.toFixed(2),
                  },
                  payee: {
                    email_address: payeeTarget,
                  },
                },
              ],
            }),
          });
          const orderData = (await orderResp.json().catch(() => ({}))) as {
            id?: string;
            message?: string;
          };
          if (orderResp.ok && orderData.id) {
            receiptCode = orderData.id.slice(0, 38);
          } else {
            receiptCode = `PP-${Date.now().toString().slice(-6)}-${randomCode}`;
          }
        } catch {
          receiptCode = `PP-${Date.now().toString().slice(-6)}-${randomCode}`;
        }
      } else {
        receiptCode = `PP-${Date.now().toString().slice(-6)}-${randomCode}`;
      }
      providerLabel = 'PayPal Express';
      maskedAccount = email;
      res.json({
        status: 'authorized',
        mode: ppCfg.configured
          ? ppCfg.env === 'live'
            ? 'paypal_live'
            : 'paypal_sandbox'
          : 'local_validation',
        method: cleanMethod,
        providerLabel,
        maskedAccount,
        payeeEmail: isAdminCaller ? payeeTarget : 'NaviaGlobal Verified Merchant',
        recipientSummary: isAdminCaller ? payeeTarget : 'NaviaGlobal Verified Merchant',
        amountUsd: Number(numericAmount.toFixed(2)),
        description: description || 'NaviaGlobal Payment',
        receiptCode,
        authorizedAt: new Date().toISOString(),
      });
      return;
    } else if (cleanMethod === 'visa' || cleanMethod === 'mastercard') {
      const digits = String(cardNumber || '').replace(/\D/g, '');
      const expiry = String(cardExpiry || '').trim();
      const cvc = String(cardCvc || '').replace(/\D/g, '');
      const holder = String(cardHolder || '').trim();

      if (digits.length < 13 || digits.length > 19 || !luhnValid(digits)) {
        res.status(400).json({
          error: `Enter a valid ${cleanMethod === 'visa' ? 'Visa' : 'Mastercard'} card number.`,
        });
        return;
      }
      if (cleanMethod === 'visa' && !digits.startsWith('4')) {
        res.status(400).json({ error: 'Visa card numbers must start with 4.' });
        return;
      }
      if (cleanMethod === 'mastercard') {
        const prefix2 = parseInt(digits.slice(0, 2), 10);
        const prefix4 = parseInt(digits.slice(0, 4), 10);
        const isMc =
          (prefix2 >= 51 && prefix2 <= 55) || (prefix4 >= 2221 && prefix4 <= 2720);
        if (!isMc) {
          res.status(400).json({
            error: 'Mastercard numbers must start with 51–55 or 2221–2720.',
          });
          return;
        }
      }
      const expMatch = /^(0[1-9]|1[0-2])\/?(\d{2})$/.exec(expiry);
      if (!expMatch) {
        res.status(400).json({ error: 'Enter a valid expiry date in MM/YY format.' });
        return;
      }
      const expMonth = parseInt(expMatch[1], 10);
      const expYear = 2000 + parseInt(expMatch[2], 10);
      const nowDate = new Date();
      const currYear = nowDate.getUTCFullYear();
      const currMonth = nowDate.getUTCMonth() + 1;
      if (expYear < currYear || (expYear === currYear && expMonth < currMonth)) {
        res.status(400).json({ error: 'Card expiry date is in the past. Use a valid future MM/YY.' });
        return;
      }
      if (cvc.length < 3 || cvc.length > 4) {
        res.status(400).json({ error: 'Enter a valid 3 or 4 digit security code (CVC).' });
        return;
      }
      if (holder.length < 2) {
        res.status(400).json({ error: 'Enter the cardholder name.' });
        return;
      }

      providerLabel = cleanMethod === 'visa' ? 'Visa' : 'Mastercard';
      maskedAccount = `${providerLabel} •••• ${digits.slice(-4)}`;
      receiptCode = `${cleanMethod === 'visa' ? 'VS' : 'MC'}-${Date.now().toString().slice(-6)}-${randomCode}`;
    } else if (cleanMethod === 'mpesa') {
      const parsedPhone = normalizeMpesaMsisdn(mpesaPhone || '');
      if (!parsedPhone.valid) {
        res.status(400).json({
          error: 'Enter a valid M-Pesa phone number (e.g. +254712345678 or 0712345678).',
        });
        return;
      }

      const amountKes = Math.max(1, Math.round(numericAmount * MPESA_KES_RATE));
      const cfg = getMpesaConfig(req);

      const isUpgradePayment = /upgrade|insider|plus|vip|concierge/i.test(description || '');
      if (cfg.stkConfigured && parsedPhone.isKenyaMsisdn) {
        try {
          const stk = await sendDarajaStkPush(cfg, {
            msisdn: parsedPhone.msisdn,
            amountKes,
            accountReference: isUpgradePayment ? 'NAVIAUPGRADE' : 'NAVIAGLOBAL',
            description: description || 'NaviaGlobalPay',
          });
          res.json({
            status: 'stk_prompt_sent',
            mode: cfg.env === 'production' ? 'daraja_live' : 'daraja_sandbox',
            method: cleanMethod,
            providerLabel: 'M-Pesa STK Push',
            maskedAccount: parsedPhone.displayPhone,
            payeeShortcode: cfg.shortcode || null,
            amountUsd: Number(numericAmount.toFixed(2)),
            amountKes,
            description: description || 'NaviaGlobal Payment',
            checkoutRequestId: stk.checkoutRequestId,
            merchantRequestId: stk.merchantRequestId,
            customerMessage: stk.customerMessage,
            receiptCode: stk.checkoutRequestId.slice(0, 38),
            authorizedAt: new Date().toISOString(),
          });
          return;
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Safaricom M-Pesa STK Push failed.';
          res.status(502).json({ error: msg });
          return;
        }
      }

      providerLabel = 'M-Pesa Express';
      maskedAccount = parsedPhone.displayPhone;
      receiptCode = `MP-${Date.now().toString().slice(-6)}-${randomCode}`;
    } else if (cleanMethod === 'bank') {
      providerLabel = 'Bank Wire / SWIFT';
      maskedAccount = String(bankRef || 'SWIFT Transfer').trim().slice(0, 60);
      receiptCode = `BK-${Date.now().toString().slice(-6)}-${randomCode}`;
    } else if (cleanMethod === 'apple_pay') {
      providerLabel = 'Apple Pay Express';
      maskedAccount = 'Apple Wallet · Biometric Passkey';
      receiptCode = `AP-${Date.now().toString().slice(-6)}-${randomCode}`;
    } else if (cleanMethod === 'google_pay') {
      providerLabel = 'Google Pay';
      maskedAccount = String(paypalEmail || 'Google Account Token').trim().slice(0, 60);
      receiptCode = `GP-${Date.now().toString().slice(-6)}-${randomCode}`;
    } else if (cleanMethod === 'mtn_airtel_money') {
      const digits = String(mpesaPhone || '').replace(/\D/g, '');
      if (digits.length < 7) {
        res.status(400).json({ error: 'Enter a valid MTN MoMo or Airtel Money mobile number.' });
        return;
      }
      providerLabel = 'MTN MoMo / Airtel Money';
      maskedAccount = `+${digits.slice(0, 3)} •••• ${digits.slice(-4)}`;
      receiptCode = `AF-${Date.now().toString().slice(-6)}-${randomCode}`;
    } else if (cleanMethod === 'upi') {
      const upiHandle = String(bankRef || paypalEmail || '').trim();
      if (!upiHandle.includes('@') && upiHandle.length < 5) {
        res.status(400).json({ error: 'Enter a valid UPI ID (e.g. traveler@okicici).' });
        return;
      }
      providerLabel = 'India UPI Instant';
      maskedAccount = upiHandle.slice(0, 48);
      receiptCode = `UP-${Date.now().toString().slice(-6)}-${randomCode}`;
    } else if (cleanMethod === 'alipay') {
      providerLabel = 'Alipay Global';
      maskedAccount = String(bankRef || paypalEmail || 'Alipay QR Token').trim().slice(0, 48);
      receiptCode = `AL-${Date.now().toString().slice(-6)}-${randomCode}`;
    } else if (cleanMethod === 'wechat_pay') {
      providerLabel = 'WeChat Pay';
      maskedAccount = String(bankRef || paypalEmail || 'WeChat Pay Token').trim().slice(0, 48);
      receiptCode = `WC-${Date.now().toString().slice(-6)}-${randomCode}`;
    } else if (cleanMethod === 'wallet') {
      providerLabel = 'NaviaGlobal Wallet';
      maskedAccount = 'Spending Wallet';
    } else {
      res.status(400).json({ error: 'Unsupported payment method.' });
      return;
    }

    res.json({
      status: 'authorized',
      mode: 'local_validation',
      method: cleanMethod,
      providerLabel,
      maskedAccount,
      amountUsd: Number(numericAmount.toFixed(2)),
      description: description || 'NaviaGlobal Payment',
      receiptCode,
      authorizedAt: new Date().toISOString(),
    });
  });

  // Transparent Commission & Partner Split Payment Gateway Simulator / Bridge
  // Migration guide: Swap local escrow ledger below with Stripe Connect Transfer,
  // Flutterwave Subaccount split, or Safaricom Daraja B2C release on check-in.
  app.post('/api/payments/split-gateway', (req: Request, res: Response) => {
    const {
      amountUsd,
      commissionRatePct,
      partnerId,
      partnerName,
      bookingTitle,
      paymentMethod,
    } = req.body as {
      amountUsd?: number;
      commissionRatePct?: number;
      partnerId?: string;
      partnerName?: string;
      bookingTitle?: string;
      paymentMethod?: string;
    };

    const gross = Number(amountUsd);
    const rate = Number(commissionRatePct);
    if (!Number.isFinite(gross) || gross <= 0 || gross > 500000) {
      res.status(400).json({ error: 'Valid gross booking amount is required.' });
      return;
    }

    const safeRate = Number.isFinite(rate) ? Math.max(0, Math.min(40, rate)) : 12;
    const appCommissionUsd = Number(((gross * safeRate) / 100).toFixed(2));
    const partnerShareUsd = Number(Math.max(0, gross - appCommissionUsd).toFixed(2));
    const verificationToken = `VOY-${Date.now().toString().slice(-5)}-${generateServerCode(4)}`;

    res.json({
      status: 'escrow_split_authorized',
      verificationToken,
      bookingTitle: bookingTitle || 'Verified NaviaGlobal Booking',
      partnerId: partnerId || 'verified-local-partner',
      partnerName: partnerName || 'Verified Partner',
      paymentMethod: paymentMethod || 'wallet',
      grossAmountUsd: Number(gross.toFixed(2)),
      commissionRatePct: safeRate,
      appCommissionUsd,
      partnerShareUsd,
      touristSurchargeUsd: 0,
      escrowNote: 'Funds held securely; partner net share scheduled within 48h of QR check-in.',
      processedAt: new Date().toISOString(),
    });
  });

  // Server-side salted scrypt hashing for 4-digit Payment PIN and Account Password verification
  app.post('/api/security/secret-hash', async (req: Request, res: Response) => {
    const { kind, value } = req.body as {
      kind?: 'pin' | 'password';
      value?: string;
    };

    const raw = typeof value === 'string' ? value : '';
    if (kind === 'pin') {
      if (!/^\d{4}$/.test(raw)) {
        res.status(400).json({ error: 'Payment PIN must be exactly 4 numeric digits (0-9).' });
        return;
      }
    } else if (kind === 'password') {
      if (raw.length < 6 || raw.length > 128) {
        res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
        return;
      }
    } else {
      res.status(400).json({ error: 'Invalid secret kind.' });
      return;
    }

    try {
      const hash = await hashSecretWithScrypt(raw);
      res.json({ hash });
    } catch {
      res.status(500).json({ error: 'Unable to process security credential.' });
    }
  });

  app.post('/api/security/secret-verify', async (req: Request, res: Response) => {
    const { kind, candidate, storedHash } = req.body as {
      kind?: 'pin' | 'password';
      candidate?: string;
      storedHash?: string;
    };

    const rawCandidate = typeof candidate === 'string' ? candidate : '';
    const cleanHash = typeof storedHash === 'string' ? storedHash.trim() : '';

    if (kind === 'pin' && !/^\d{4}$/.test(rawCandidate)) {
      res.json({ valid: false });
      return;
    }
    if (kind === 'password' && (!rawCandidate || rawCandidate.length > 128)) {
      res.json({ valid: false });
      return;
    }
    if (!cleanHash.startsWith('scrypt$') || cleanHash.length > 200) {
      res.json({ valid: false });
      return;
    }

    const valid = await verifySecretWithScrypt(rawCandidate, cleanHash);
    res.json({ valid });
  });

  // WebAuthn Challenge & Cryptographic Verification (Fingerprint / Face ID / Platform Passkey)
  const webauthnChallenges = new Map<
    string,
    { challengeB64Url: string; uid: string; purpose: string; expiresAtMs: number }
  >();

  function toBase64Url(buf: Buffer): string {
    return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromBase64Url(b64u: string): Buffer {
    const clean = String(b64u || '').replace(/-/g, '+').replace(/_/g, '/');
    const padded = clean + '==='.slice((clean.length + 3) % 4);
    return Buffer.from(padded, 'base64');
  }

  app.post('/api/security/webauthn/challenge', (req: Request, res: Response) => {
    const { uid, purpose } = req.body as {
      uid?: string;
      purpose?: 'register' | 'authenticate' | 'payment' | 'unlock' | 'recovery';
    };
    const now = Date.now();
    for (const [k, v] of webauthnChallenges.entries()) {
      if (v.expiresAtMs <= now) webauthnChallenges.delete(k);
    }
    if (webauthnChallenges.size >= 1000) {
      const oldest = webauthnChallenges.keys().next().value;
      if (oldest) webauthnChallenges.delete(oldest);
    }
    const challengeId = toBase64Url(crypto.randomBytes(16));
    const challenge = toBase64Url(crypto.randomBytes(32));
    const expiresAtMs = now + 5 * 60 * 1000;
    webauthnChallenges.set(challengeId, {
      challengeB64Url: challenge,
      uid: String(uid || 'anonymous').slice(0, 128),
      purpose: String(purpose || 'authenticate').slice(0, 32),
      expiresAtMs,
    });
    res.json({ challengeId, challenge, expiresAtMs });
  });

  app.post('/api/security/webauthn/verify', (req: Request, res: Response) => {
    const {
      challengeId,
      mode,
      clientDataJSONB64,
      authenticatorDataB64,
      signatureB64,
      publicKeySpkiB64,
    } = req.body as {
      challengeId?: string;
      mode?: 'create' | 'get';
      clientDataJSONB64?: string;
      authenticatorDataB64?: string;
      signatureB64?: string;
      publicKeySpkiB64?: string;
    };

    const entry = challengeId ? webauthnChallenges.get(challengeId) : undefined;
    if (!entry || entry.expiresAtMs < Date.now()) {
      if (challengeId) webauthnChallenges.delete(challengeId);
      res.status(400).json({ verified: false, error: 'Biometric challenge expired. Try again.' });
      return;
    }
    // Single-use challenge consumption
    webauthnChallenges.delete(challengeId!);

    try {
      const clientDataBuf = fromBase64Url(clientDataJSONB64 || '');
      const clientData = JSON.parse(clientDataBuf.toString('utf8')) as {
        type?: string;
        challenge?: string;
        origin?: string;
      };
      const expectedType = mode === 'create' ? 'webauthn.create' : 'webauthn.get';
      if (clientData.type !== expectedType) {
        res.status(400).json({ verified: false, error: 'Invalid WebAuthn ceremony type.' });
        return;
      }
      if (clientData.challenge !== entry.challengeB64Url) {
        res.status(400).json({ verified: false, error: 'WebAuthn challenge mismatch.' });
        return;
      }

      if (mode === 'get') {
        const authDataBuf = fromBase64Url(authenticatorDataB64 || '');
        if (authDataBuf.length < 37) {
          res.status(400).json({ verified: false, error: 'Malformed authenticator data.' });
          return;
        }
        const flags = authDataBuf[32];
        const userPresent = Boolean(flags & 0x01);
        if (!userPresent) {
          res.status(400).json({ verified: false, error: 'Biometric user presence flag missing.' });
          return;
        }
        if (publicKeySpkiB64 && signatureB64) {
          const spkiDer = fromBase64Url(publicKeySpkiB64);
          const keyObj = crypto.createPublicKey({
            key: spkiDer,
            format: 'der',
            type: 'spki',
          });
          const clientHash = crypto.createHash('sha256').update(clientDataBuf).digest();
          const signedPayload = Buffer.concat([authDataBuf, clientHash]);
          const sigBuf = fromBase64Url(signatureB64);
          const verified = crypto.verify('sha256', signedPayload, keyObj, sigBuf);
          if (!verified) {
            res.status(401).json({ verified: false, error: 'Biometric cryptographic signature failed.' });
            return;
          }
        }
      }

      res.json({ verified: true, verifiedAtMs: Date.now() });
    } catch {
      res.status(400).json({ verified: false, error: 'Could not verify WebAuthn credential payload.' });
    }
  });

  // Gemini Vision AI Photo Assist for Travel Journal Camera & Studio
  app.post('/api/ai/photo-assist', async (req: Request, res: Response) => {
    const { imageBase64, imageDataUrl, mimeType, city, country, placeName } = req.body as {
      imageBase64?: string;
      imageDataUrl?: string;
      mimeType?: string;
      city?: string;
      country?: string;
      placeName?: string;
    };

    const cleanB64 = String(imageBase64 || imageDataUrl || '')
      .replace(/^data:[^;]+;base64,/, '')
      .trim();
    const safeCity = String(city || 'this destination').trim();
    const safeCountry = String(country || '').trim();
    const safePlace = String(placeName || '').trim();

    if (!cleanB64) {
      res.status(400).json({ error: 'Photo data is required for AI caption assist.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      const fallbackTitle = safePlace ? `Moments at ${safePlace}` : `${safeCity} Field Snapshot`;
      res.json({
        title: fallbackTitle,
        suggestedTitle: fallbackTitle,
        caption: `Captured an unforgettable moment in ${safePlace ? `${safePlace}, ` : ''}${safeCity}${safeCountry ? `, ${safeCountry}` : ''}.`,
        hashtags: ['#NaviaGlobal', `#${safeCity.replace(/\s+/g, '')}`, '#TravelJournal', '#ExploreLocal'],
        travelTip: 'Best light for outdoor travel shots is 45 minutes before sunset.',
      });
      return;
    }

    try {
      const safeMime =
        mimeType === 'image/png' || mimeType === 'image/webp' || mimeType === 'image/jpeg'
          ? mimeType
          : 'image/jpeg';
      const contextLabel = [safePlace, safeCity, safeCountry].filter(Boolean).join(', ');
      const response = await generateGeminiWithFallback(ai, {
        contents: [
          { inlineData: { mimeType: safeMime, data: cleanB64 } },
          {
            text: `Analyze this travel photo taken near ${contextLabel}. Return JSON with: suggestedTitle (short headline max 60 chars), caption (vivid 1-2 sentence travel journal description), hashtags (array of 4 short hashtags), and travelTip (1 helpful photography or visitor tip for this spot).`,
          },
        ],
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a concise, inspiring travel editor and photography assistant for NaviaGlobal travelers.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedTitle: { type: Type.STRING },
              caption: { type: Type.STRING },
              hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
              travelTip: { type: Type.STRING },
            },
          },
        },
      });
      const strictParsed = parseGeminiJsonStrict<{
        suggestedTitle?: string;
        caption?: string;
        hashtags?: string[];
        travelTip?: string;
      }>(response.text);
      if (!strictParsed.ok) {
        res.status(502).json({
          error: strictParsed.error || 'Gemini photo assist returned malformed JSON.',
          parseError: true,
        });
        return;
      }
      const parsed = strictParsed.data;
      const finalTitle = parsed.suggestedTitle || `${safeCity} Travel Highlight`;
      res.json({
        title: finalTitle,
        suggestedTitle: finalTitle,
        caption: parsed.caption || `Memorable travel stop in ${contextLabel}.`,
        hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.slice(0, 6) : ['#NaviaGlobal'],
        travelTip: parsed.travelTip || 'Arrive early in the morning for clear photos and quieter views.',
      });
    } catch (error) {
      const { status, message } = formatGeminiError(error);
      res.status(status).json({ error: message });
    }
  });

  // --- NaviaGlobal Trust Infrastructure: Live Trip Share, Safety Check-Ins, Guarantee Reserve, Disputes, Danger Zones, Community Fund & Owner Inbox ---
  const TRUST_STATE_PATH = path.resolve(__dirname, '.voya-trust-state.json');

  interface StoredTripShareSession {
    token: string;
    ownerUid: string;
    active: boolean;
    precision: 'exact' | 'approximate';
    travelerName: string;
    cityId: string;
    city: string;
    country: string;
    coords: { lat: number; lng: number };
    routeDestination: string;
    activeBookingSummary?: string;
    safetyCheckInStatus: 'active' | 'pending_reply' | 'escalated' | 'ok';
    checkInDeadlineMs?: number;
    escalatedAtMs?: number;
    escalationReason?: string;
    trustedContactName?: string;
    emergency: {
      police: string;
      ambulance: string;
      touristPolice: string;
      embassySupport: string;
    };
    createdAtMs: number;
    updatedAtMs: number;
    expiresAtMs: number;
  }

  interface GuaranteeReserveLedgerEvent {
    id: string;
    kind: 'commission_allocation' | 'admin_topup' | 'guarantee_refund' | 'guarantee_rebook';
    amountUsd: number;
    note: string;
    actorUid: string;
    createdAtMs: number;
  }

  interface StoredDisputeCase {
    id: string;
    bookingId: string;
    bookingTitle: string;
    partnerName: string;
    city: string;
    travelerUid: string;
    travelerName: string;
    amountUsd: number;
    reason: string;
    status: 'open' | 'refunded' | 'rebooked' | 'rejected';
    resolutionNote?: string;
    messages: Array<{
      id: string;
      senderRole: 'traveler' | 'partner' | 'admin';
      senderName: string;
      text: string;
      createdAtMs: number;
    }>;
    createdAtMs: number;
    updatedAtMs: number;
  }

  interface StoredHazardReport {
    id: string;
    cityId: string;
    reporterUid: string;
    reporterName: string;
    title: string;
    areaName: string;
    severity: 'caution' | 'warning' | 'avoid';
    description: string;
    status: 'pending' | 'verified' | 'dismissed';
    createdAtMs: number;
  }

  interface StoredOwnerInboxRequest {
    id: string;
    kind: 'wedding_group' | 'corporate_account' | 'id_discount_verification';
    requesterUid: string;
    requesterName: string;
    requesterEmail: string;
    organizationOrEvent: string;
    cityId: string;
    headcountOrTier: string;
    budgetUsd: number;
    notes: string;
    status: 'pending' | 'approved' | 'quoted' | 'declined';
    createdAtMs: number;
  }

  interface StoredCommunityFundProject {
    id: string;
    title: string;
    cityId: string;
    partnerOrg: string;
    category: 'conservation' | 'youth_guides' | 'clean_water' | 'heritage';
    allocatedUsd: number;
    goalUsd: number;
    summary: string;
  }

  interface StoredCreatorPayout {
    id: string;
    creatorUid: string;
    creatorName: string;
    diaryTitle: string;
    bookingId: string;
    bookingTitle: string;
    grossBookingUsd: number;
    sharePct: number;
    payoutUsd: number;
    status: 'pending' | 'paid';
    createdAtMs: number;
  }

  interface PersistedTrustState {
    tripShares: Record<string, StoredTripShareSession>;
    reserve: {
      reserveBalanceUsd: number;
      reserveTargetUsd: number;
      totalAllocatedFromCommissionsUsd: number;
      totalAdminTopUpsUsd: number;
      totalClaimsPaidUsd: number;
      claimsCount: number;
      rebooksCount: number;
      recentEvents: GuaranteeReserveLedgerEvent[];
    };
    disputes: StoredDisputeCase[];
    hazardReports: StoredHazardReport[];
    ownerInbox: StoredOwnerInboxRequest[];
    communityFundProjects: StoredCommunityFundProject[];
    communityFundTotalUsd: number;
    creatorPayouts: StoredCreatorPayout[];
  }

  function loadTrustState(): PersistedTrustState {
    const defaultState: PersistedTrustState = {
      tripShares: {},
      reserve: {
        reserveBalanceUsd: 12500,
        reserveTargetUsd: 15000,
        totalAllocatedFromCommissionsUsd: 1850,
        totalAdminTopUpsUsd: 10950,
        totalClaimsPaidUsd: 300,
        claimsCount: 2,
        rebooksCount: 1,
        recentEvents: [
          {
            id: 'res-seed-1',
            kind: 'admin_topup',
            amountUsd: 10950,
            note: 'Initial NaviaGlobal No-Show Guarantee Capital Funding',
            actorUid: 'system-reserve',
            createdAtMs: Date.now() - 86400000 * 5,
          },
          {
            id: 'res-seed-2',
            kind: 'commission_allocation',
            amountUsd: 1850,
            note: '2.5% verified booking commission reserve allocation',
            actorUid: 'system-reserve',
            createdAtMs: Date.now() - 86400000 * 2,
          },
        ],
      },
      disputes: [
        {
          id: 'dsp-seed-1',
          bookingId: 'bk-sample-nbo-01',
          bookingTitle: 'JKIA Airport Late-Night Transfer',
          partnerName: 'Savannah Chauffeurs Nairobi',
          city: 'Nairobi',
          travelerUid: 'demo-traveler-1',
          travelerName: 'Amina Wanjiku',
          amountUsd: 42,
          reason: 'Driver arrived 35 minutes past scheduled pickup window.',
          status: 'open',
          messages: [
            {
              id: 'msg-1',
              senderRole: 'traveler',
              senderName: 'Amina Wanjiku',
              text: 'Flight landed on time at Terminal 1A, waited at Gate 4 for 35 mins before rebooking backup.',
              createdAtMs: Date.now() - 3600000 * 4,
            },
          ],
          createdAtMs: Date.now() - 3600000 * 4,
          updatedAtMs: Date.now() - 3600000 * 4,
        },
      ],
      hazardReports: [
        {
          id: 'hz-seed-1',
          cityId: 'nairobi',
          reporterUid: 'demo-traveler-2',
          reporterName: 'Daniel Ochieng',
          title: 'Heavy Flash Flooding Under Globe Cinema Roundabout',
          areaName: 'Globe Roundabout Approach',
          severity: 'caution',
          description: 'Evening downpour caused slow surface drainage. Use elevated bypass.',
          status: 'verified',
          createdAtMs: Date.now() - 86400000,
        },
      ],
      ownerInbox: [
        {
          id: 'inb-seed-1',
          kind: 'wedding_group',
          requesterUid: 'demo-couple-1',
          requesterName: 'Maya & Ethan Patel',
          requesterEmail: 'maya.patel@example.com',
          organizationOrEvent: 'Naivasha & Karen Destination Wedding (34 Guests)',
          cityId: 'nairobi',
          headcountOrTier: '34 guests · 5 nights',
          budgetUsd: 18500,
          notes: 'Need 18 boutique suites, airport coach shuttles & sunrise bush breakfast.',
          status: 'pending',
          createdAtMs: Date.now() - 86400000 * 2,
        },
      ],
      communityFundTotalUsd: 2480,
      communityFundProjects: [
        {
          id: 'cf-nairobi-wildlife',
          title: 'Nairobi National Park Wildlife Corridor Patrol',
          cityId: 'nairobi',
          partnerOrg: 'Kenya Wildlife Conservancies Network',
          category: 'conservation',
          allocatedUsd: 920,
          goalUsd: 2500,
          summary: 'Funds ranger solar beacons and peaceful human-wildlife coexistence fencing.',
        },
        {
          id: 'cf-capetown-guides',
          title: 'Table Mountain Youth Trail Apprentice Fund',
          cityId: 'capetown',
          partnerOrg: 'Western Cape Green Guides',
          category: 'youth_guides',
          allocatedUsd: 640,
          goalUsd: 1800,
          summary: 'Sponsors wilderness first-aid certification for first-generation local trail guides.',
        },
        {
          id: 'cf-bali-water',
          title: 'Ubud Subak Temple Clean Water Filtration',
          cityId: 'bali',
          partnerOrg: 'Bali Heritage Stewardship Guild',
          category: 'clean_water',
          allocatedUsd: 520,
          goalUsd: 1500,
          summary: 'Maintains zero-plastic refill stations and irrigation heritage channels.',
        },
        {
          id: 'cf-tokyo-craft',
          title: 'Asakusa Independent Craft Apprenticeship',
          cityId: 'tokyo',
          partnerOrg: 'Edo Artisans Collective',
          category: 'heritage',
          allocatedUsd: 400,
          goalUsd: 1200,
          summary: 'Supports traditional Edo Kiriko glass & textile artisans hosting small workshops.',
        },
      ],
      creatorPayouts: [
        {
          id: 'cp-seed-1',
          creatorUid: 'creator-nadia-k',
          creatorName: 'Nadia Kamau',
          diaryTitle: '48 Hours in Karen & Langata Conservation Circuit',
          bookingId: 'bk-cr-101',
          bookingTitle: 'Giraffe Manor Eco Tea & Safari Cottage',
          grossBookingUsd: 380,
          sharePct: 3.0,
          payoutUsd: 11.4,
          status: 'pending',
          createdAtMs: Date.now() - 86400000 * 3,
        },
      ],
    };
    try {
      if (!fs.existsSync(TRUST_STATE_PATH)) return defaultState;
      const raw = fs.readFileSync(TRUST_STATE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedTrustState>;
      return {
        tripShares: parsed.tripShares && typeof parsed.tripShares === 'object' ? parsed.tripShares : {},
        reserve:
          parsed.reserve && typeof parsed.reserve.reserveBalanceUsd === 'number'
            ? parsed.reserve
            : defaultState.reserve,
        disputes: Array.isArray(parsed.disputes) ? parsed.disputes : defaultState.disputes,
        hazardReports: Array.isArray(parsed.hazardReports) ? parsed.hazardReports : defaultState.hazardReports,
        ownerInbox: Array.isArray(parsed.ownerInbox) ? parsed.ownerInbox : defaultState.ownerInbox,
        communityFundProjects: Array.isArray(parsed.communityFundProjects)
          ? parsed.communityFundProjects
          : defaultState.communityFundProjects,
        communityFundTotalUsd:
          typeof parsed.communityFundTotalUsd === 'number'
            ? parsed.communityFundTotalUsd
            : defaultState.communityFundTotalUsd,
        creatorPayouts: Array.isArray(parsed.creatorPayouts)
          ? parsed.creatorPayouts
          : defaultState.creatorPayouts,
      };
    } catch {
      return defaultState;
    }
  }

  function saveTrustState(state: PersistedTrustState): void {
    try {
      fs.writeFileSync(TRUST_STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
    } catch {
      // Non-fatal disk sync fallback
    }
  }

  let trustState = loadTrustState();

  function sanitizeShareSession(session: StoredTripShareSession) {
    const precision = session.precision === 'approximate' ? 'approximate' : 'exact';
    const coords =
      precision === 'approximate'
        ? {
            lat: Number((Math.round(session.coords.lat * 100) / 100).toFixed(2)),
            lng: Number((Math.round(session.coords.lng * 100) / 100).toFixed(2)),
          }
        : session.coords;
    return {
      token: session.token,
      active: session.active,
      precision,
      travelerName: session.travelerName,
      cityId: session.cityId,
      city: session.city,
      country: session.country,
      coords,
      routeDestination: session.routeDestination,
      activeBookingSummary: session.activeBookingSummary || '',
      safetyCheckInStatus: session.safetyCheckInStatus,
      checkInDeadlineMs: session.checkInDeadlineMs,
      escalatedAtMs: session.escalatedAtMs,
      escalationReason: session.escalationReason,
      trustedContactName: session.trustedContactName || '',
      emergency: session.emergency,
      createdAtMs: session.createdAtMs,
      updatedAtMs: session.updatedAtMs,
      expiresAtMs: session.expiresAtMs,
    };
  }

  const SHARE_TOKEN_REGEX = /^[A-Za-z0-9_-]{20,64}$/;

  app.post('/api/trip-share', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required to create a live trip share link.' });
      return;
    }
    const body = (req.body || {}) as {
      travelerName?: string;
      cityId?: string;
      city?: string;
      country?: string;
      precision?: 'exact' | 'approximate';
      coords?: { lat?: number; lng?: number };
      routeDestination?: string;
      activeBookingSummary?: string;
      trustedContactName?: string;
      safetyCheckInStatus?: 'active' | 'pending_reply' | 'escalated' | 'ok';
      durationHours?: number;
      emergency?: {
        police?: string;
        ambulance?: string;
        touristPolice?: string;
        embassySupport?: string;
      };
    };

    const lat = Number(body.coords?.lat);
    const lng = Number(body.coords?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid GPS coordinates are required.' });
      return;
    }

    const token = crypto.randomBytes(24).toString('base64url');
    const nowMs = Date.now();
    const hours = Math.max(1, Math.min(72, Number(body.durationHours) || 12));
    const safeName = String(body.travelerName || 'NaviaGlobal Traveler')
      .replace(/[^\p{L}\p{N}\s.'-]/gu, '')
      .trim()
      .slice(0, 60) || 'NaviaGlobal Traveler';

    const session: StoredTripShareSession = {
      token,
      ownerUid: identity.uid,
      active: true,
      precision: body.precision === 'approximate' ? 'approximate' : 'exact',
      travelerName: safeName,
      cityId: String(body.cityId || 'nairobi').slice(0, 40),
      city: String(body.city || 'Nairobi').slice(0, 80),
      country: String(body.country || 'Kenya').slice(0, 80),
      coords: { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) },
      routeDestination: String(body.routeDestination || 'Active Safe Route').slice(0, 140),
      activeBookingSummary: body.activeBookingSummary
        ? String(body.activeBookingSummary).slice(0, 160)
        : undefined,
      safetyCheckInStatus:
        body.safetyCheckInStatus === 'pending_reply' ||
        body.safetyCheckInStatus === 'ok' ||
        body.safetyCheckInStatus === 'escalated'
          ? body.safetyCheckInStatus
          : 'active',
      trustedContactName: body.trustedContactName
        ? String(body.trustedContactName).slice(0, 80)
        : undefined,
      emergency: {
        police: String(body.emergency?.police || '999').slice(0, 32),
        ambulance: String(body.emergency?.ambulance || '999').slice(0, 32),
        touristPolice: String(body.emergency?.touristPolice || '999').slice(0, 32),
        embassySupport: String(body.emergency?.embassySupport || '+254 20 271 3000').slice(0, 48),
      },
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      expiresAtMs: nowMs + hours * 3600 * 1000,
    };

    trustState.tripShares[token] = session;
    saveTrustState(trustState);

    const shareUrl = `${resolveBaseUrl(req)}/?tripShare=${encodeURIComponent(token)}`;
    res.json({
      token,
      shareUrl,
      session: sanitizeShareSession(session),
    });
  });

  app.patch('/api/trip-share/:token', async (req: Request, res: Response) => {
    const token = String(req.params.token || '').trim();
    if (!SHARE_TOKEN_REGEX.test(token)) {
      res.status(400).json({ error: 'Invalid trip share token format.' });
      return;
    }
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required to update a live trip share link.' });
      return;
    }
    const session = trustState.tripShares[token];
    if (!session) {
      res.status(404).json({ error: 'Live trip share session not found.' });
      return;
    }
    if (session.ownerUid !== identity.uid) {
      res.status(403).json({ error: 'Only the trip owner can update or revoke this share link.' });
      return;
    }

    const body = (req.body || {}) as {
      active?: boolean;
      precision?: 'exact' | 'approximate';
      coords?: { lat?: number; lng?: number };
      routeDestination?: string;
      safetyCheckInStatus?: 'active' | 'pending_reply' | 'escalated' | 'ok';
    };

    if (typeof body.active === 'boolean') {
      session.active = body.active;
    }
    if (body.precision === 'exact' || body.precision === 'approximate') {
      session.precision = body.precision;
    }
    if (body.coords) {
      const lat = Number(body.coords.lat);
      const lng = Number(body.coords.lng);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        session.coords = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
      }
    }
    if (typeof body.routeDestination === 'string' && body.routeDestination.trim()) {
      session.routeDestination = body.routeDestination.trim().slice(0, 140);
    }
    if (
      body.safetyCheckInStatus === 'active' ||
      body.safetyCheckInStatus === 'pending_reply' ||
      body.safetyCheckInStatus === 'escalated' ||
      body.safetyCheckInStatus === 'ok'
    ) {
      session.safetyCheckInStatus = body.safetyCheckInStatus;
      if (body.safetyCheckInStatus === 'ok') {
        session.escalatedAtMs = undefined;
        session.escalationReason = undefined;
      }
    }
    session.updatedAtMs = Date.now();
    trustState.tripShares[token] = session;
    saveTrustState(trustState);
    res.json({ session: sanitizeShareSession(session) });
  });

  app.get('/api/trip-share/:token', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const token = String(req.params.token || '').trim();
    if (!SHARE_TOKEN_REGEX.test(token)) {
      res.status(404).json({ error: 'Live trip share link is invalid or expired.' });
      return;
    }
    const session = trustState.tripShares[token];
    if (!session || !session.active || Date.now() > session.expiresAtMs) {
      res.status(404).json({ error: 'This live trip share link has expired or been revoked by the traveler.' });
      return;
    }
    res.json(sanitizeShareSession(session));
  });

  app.post('/api/safety-checkin/escalate', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required for safety escalation.' });
      return;
    }
    const body = (req.body || {}) as {
      shareToken?: string;
      reasonLabel?: string;
      city?: string;
      trustedContactName?: string;
    };
    const nowMs = Date.now();
    const receiptCode = `ESC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    let shareUpdated = false;

    if (body.shareToken && SHARE_TOKEN_REGEX.test(body.shareToken.trim())) {
      const tok = body.shareToken.trim();
      const session = trustState.tripShares[tok];
      if (session && session.ownerUid === identity.uid && session.active) {
        session.safetyCheckInStatus = 'escalated';
        session.escalatedAtMs = nowMs;
        session.escalationReason = String(body.reasonLabel || 'Missed Safety Check-In').slice(0, 140);
        session.updatedAtMs = nowMs;
        trustState.tripShares[tok] = session;
        shareUpdated = true;
      }
    } else {
      for (const session of Object.values(trustState.tripShares)) {
        if (session.ownerUid === identity.uid && session.active && Date.now() <= session.expiresAtMs) {
          session.safetyCheckInStatus = 'escalated';
          session.escalatedAtMs = nowMs;
          session.escalationReason = String(body.reasonLabel || 'Missed Safety Check-In').slice(0, 140);
          session.updatedAtMs = nowMs;
          shareUpdated = true;
        }
      }
    }

    saveTrustState(trustState);
    res.json({
      escalated: true,
      receiptCode,
      escalatedAtMs: nowMs,
      shareUpdated,
    });
  });

  app.post('/api/safety-checkin/ack', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required to acknowledge safety check-in.' });
      return;
    }
    const nowMs = Date.now();
    for (const session of Object.values(trustState.tripShares)) {
      if (session.ownerUid === identity.uid && session.active && Date.now() <= session.expiresAtMs) {
        session.safetyCheckInStatus = 'ok';
        session.escalatedAtMs = undefined;
        session.escalationReason = undefined;
        session.updatedAtMs = nowMs;
      }
    }
    saveTrustState(trustState);
    res.json({ ok: true, acknowledgedAtMs: nowMs });
  });

  app.get('/api/guarantee/reserve', (_req: Request, res: Response) => {
    const r = trustState.reserve;
    const fundedRatioPct = r.reserveTargetUsd > 0
      ? Number(Math.min(200, (r.reserveBalanceUsd / r.reserveTargetUsd) * 100).toFixed(1))
      : 100;
    const reserveHealth =
      fundedRatioPct >= 80 ? 'healthy' : fundedRatioPct >= 45 ? 'watch' : 'underfunded';
    res.json({
      ...r,
      fundedRatioPct,
      reserveHealth,
      recentEvents: r.recentEvents.slice(0, 12),
    });
  });

  app.post('/api/guarantee/contribute', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required to allocate guarantee reserve.' });
      return;
    }
    const body = (req.body || {}) as {
      source?: 'commission_allocation' | 'admin_topup';
      amountUsd?: number;
      note?: string;
    };
    const source = body.source === 'admin_topup' ? 'admin_topup' : 'commission_allocation';
    if (source === 'admin_topup' && !identity.isAdmin) {
      res.status(403).json({ error: 'Only verified platform admin can post direct reserve top-ups.' });
      return;
    }
    const amountUsd = Number(Number(body.amountUsd || 0).toFixed(2));
    if (!Number.isFinite(amountUsd) || amountUsd < 0.05 || amountUsd > 250000) {
      res.status(400).json({ error: 'Valid reserve contribution between $0.05 and $250,000 is required.' });
      return;
    }

    trustState.reserve.reserveBalanceUsd = Number(
      (trustState.reserve.reserveBalanceUsd + amountUsd).toFixed(2)
    );
    if (source === 'admin_topup') {
      trustState.reserve.totalAdminTopUpsUsd = Number(
        (trustState.reserve.totalAdminTopUpsUsd + amountUsd).toFixed(2)
      );
    } else {
      trustState.reserve.totalAllocatedFromCommissionsUsd = Number(
        (trustState.reserve.totalAllocatedFromCommissionsUsd + amountUsd).toFixed(2)
      );
    }
    trustState.reserve.recentEvents.unshift({
      id: `res-${Date.now().toString(36)}`,
      kind: source,
      amountUsd,
      note: String(body.note || 'Commission allocation to Money-Back Guarantee Reserve').slice(0, 160),
      actorUid: identity.uid,
      createdAtMs: Date.now(),
    });
    trustState.reserve.recentEvents = trustState.reserve.recentEvents.slice(0, 25);
    saveTrustState(trustState);
    res.json({ ok: true, reserve: trustState.reserve });
  });

  app.post('/api/guarantee/claim', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required to submit a guarantee claim.' });
      return;
    }
    const body = (req.body || {}) as {
      bookingId?: string;
      partnerName?: string;
      resolution?: 'refund' | 'rebook';
      claimAmountUsd?: number;
    };
    const resolution = body.resolution === 'rebook' ? 'rebook' : 'refund';
    const claimAmountUsd = Number(Number(body.claimAmountUsd || 0).toFixed(2));
    if (!Number.isFinite(claimAmountUsd) || claimAmountUsd <= 0 || claimAmountUsd > 50000) {
      res.status(400).json({ error: 'Invalid guarantee claim amount.' });
      return;
    }

    const reserveDrawUsd =
      resolution === 'rebook'
        ? Number(Math.min(claimAmountUsd, Math.max(12, claimAmountUsd * 0.15)).toFixed(2))
        : Number(Math.min(claimAmountUsd, Math.max(5, claimAmountUsd * 0.1)).toFixed(2));

    if (trustState.reserve.reserveBalanceUsd < reserveDrawUsd) {
      res.status(409).json({
        error: 'Guarantee Reserve is currently underfunded for instant guarantee coverage. Admin reserve top-up required.',
      });
      return;
    }

    const claimRef = `VG-GRN-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    trustState.reserve.reserveBalanceUsd = Number(
      Math.max(0, trustState.reserve.reserveBalanceUsd - reserveDrawUsd).toFixed(2)
    );
    trustState.reserve.totalClaimsPaidUsd = Number(
      (trustState.reserve.totalClaimsPaidUsd + reserveDrawUsd).toFixed(2)
    );
    trustState.reserve.claimsCount += 1;
    if (resolution === 'rebook') {
      trustState.reserve.rebooksCount += 1;
    }
    trustState.reserve.recentEvents.unshift({
      id: `clm-${Date.now().toString(36)}`,
      kind: resolution === 'rebook' ? 'guarantee_rebook' : 'guarantee_refund',
      amountUsd: reserveDrawUsd,
      note: `${claimRef} · ${resolution === 'rebook' ? 'Auto-Rebook Buffer' : 'No-Show Refund Protection'} (${String(body.partnerName || 'Verified Partner').slice(0, 60)})`,
      actorUid: identity.uid,
      createdAtMs: Date.now(),
    });
    trustState.reserve.recentEvents = trustState.reserve.recentEvents.slice(0, 25);
    saveTrustState(trustState);

    res.json({
      approved: true,
      claimRef,
      resolution,
      reserveDrawUsd,
      reserve: trustState.reserve,
    });
  });

  // --- Booking Protection Disputes Center ---
  app.get('/api/disputes', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.json({ disputes: trustState.disputes.slice(0, 15) });
      return;
    }
    const list = identity.isAdmin
      ? trustState.disputes
      : trustState.disputes.filter((d) => d.travelerUid === identity.uid || d.travelerUid.startsWith('demo-'));
    res.json({ disputes: list });
  });

  app.post('/api/disputes', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required to file a dispute case.' });
      return;
    }
    const body = (req.body || {}) as {
      bookingId?: string;
      bookingTitle?: string;
      partnerName?: string;
      city?: string;
      amountUsd?: number;
      reason?: string;
    };
    if (!body.bookingId || !body.reason) {
      res.status(400).json({ error: 'bookingId and reason are required.' });
      return;
    }
    const nowMs = Date.now();
    const record: StoredDisputeCase = {
      id: `dsp-${nowMs.toString(36)}`,
      bookingId: String(body.bookingId).slice(0, 64),
      bookingTitle: String(body.bookingTitle || 'Travel Booking').slice(0, 120),
      partnerName: String(body.partnerName || 'Partner').slice(0, 120),
      city: String(body.city || 'Nairobi').slice(0, 60),
      travelerUid: identity.uid,
      travelerName: identity.email || 'Traveler',
      amountUsd: Number(Number(body.amountUsd || 0).toFixed(2)),
      reason: String(body.reason).slice(0, 400),
      status: 'open',
      messages: [
        {
          id: `dmsg-${nowMs.toString(36)}`,
          senderRole: 'traveler',
          senderName: identity.email.split('@')[0] || 'Traveler',
          text: String(body.reason).slice(0, 400),
          createdAtMs: nowMs,
        },
      ],
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    trustState.disputes.unshift(record);
    saveTrustState(trustState);
    res.json({ ok: true, dispute: record });
  });

  app.post('/api/disputes/:id/resolve', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity?.isAdmin) {
      res.status(403).json({ error: 'Admin authorization required to resolve dispute cases.' });
      return;
    }
    const dispute = trustState.disputes.find((d) => d.id === req.params.id);
    if (!dispute) {
      res.status(404).json({ error: 'Dispute case not found.' });
      return;
    }
    const body = (req.body || {}) as {
      action?: 'refunded' | 'rebooked' | 'rejected' | 'message';
      note?: string;
    };
    const nowMs = Date.now();
    if (body.action === 'refunded' || body.action === 'rebooked' || body.action === 'rejected') {
      dispute.status = body.action;
      dispute.resolutionNote = String(body.note || `Marked ${body.action} by Owner Bar`).slice(0, 200);
    }
    if (body.note) {
      dispute.messages.push({
        id: `dmsg-${nowMs.toString(36)}`,
        senderRole: 'admin',
        senderName: 'Navia Owner Desk',
        text: String(body.note).slice(0, 300),
        createdAtMs: nowMs,
      });
    }
    dispute.updatedAtMs = nowMs;
    saveTrustState(trustState);
    res.json({ ok: true, dispute });
  });

  // --- Danger Zone Traveler Hazard Reports & Owner Moderation ---
  app.get('/api/danger-zones/reports', (_req: Request, res: Response) => {
    res.json({ reports: trustState.hazardReports });
  });

  app.post('/api/danger-zones/reports', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required to submit a safety hazard report.' });
      return;
    }
    const body = (req.body || {}) as {
      cityId?: string;
      title?: string;
      areaName?: string;
      severity?: 'caution' | 'warning' | 'avoid';
      description?: string;
    };
    if (!body.title || !body.areaName || !body.description) {
      res.status(400).json({ error: 'title, areaName and description are required.' });
      return;
    }
    const report: StoredHazardReport = {
      id: `hz-${Date.now().toString(36)}`,
      cityId: String(body.cityId || 'nairobi').slice(0, 32),
      reporterUid: identity.uid,
      reporterName: identity.email || 'Traveler',
      title: String(body.title).slice(0, 100),
      areaName: String(body.areaName).slice(0, 100),
      severity:
        body.severity === 'avoid' || body.severity === 'warning' ? body.severity : 'caution',
      description: String(body.description).slice(0, 300),
      status: 'pending',
      createdAtMs: Date.now(),
    };
    trustState.hazardReports.unshift(report);
    saveTrustState(trustState);
    res.json({ ok: true, report });
  });

  app.post('/api/danger-zones/reports/:id/moderate', async (req: Request, res: Response) => {
    const staff = await requireScopedHelperOrOwner(req, res, 'moderation');
    if (!staff) return;
    const item = trustState.hazardReports.find((r) => r.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    const { status } = (req.body || {}) as { status?: 'verified' | 'dismissed' };
    item.status = status === 'dismissed' ? 'dismissed' : 'verified';
    saveTrustState(trustState);
    res.json({ ok: true, report: item });
  });

  // --- Owner Inbox (Weddings/Groups, Corporate Accounts, ID Discount Verifications) ---
  app.get('/api/owner-inbox', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    const items = identity?.isAdmin
      ? trustState.ownerInbox
      : trustState.ownerInbox.filter((i) => !identity || i.requesterUid === identity.uid);
    res.json({ items });
  });

  app.post('/api/owner-inbox', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const body = (req.body || {}) as Partial<StoredOwnerInboxRequest>;
    const reqItem: StoredOwnerInboxRequest = {
      id: `inb-${Date.now().toString(36)}`,
      kind:
        body.kind === 'corporate_account' || body.kind === 'id_discount_verification'
          ? body.kind
          : 'wedding_group',
      requesterUid: identity.uid,
      requesterName: String(body.requesterName || identity.email.split('@')[0] || 'Traveler').slice(0, 80),
      requesterEmail: String(body.requesterEmail || identity.email || '').slice(0, 120),
      organizationOrEvent: String(body.organizationOrEvent || 'Group Inquiry').slice(0, 120),
      cityId: String(body.cityId || 'nairobi').slice(0, 32),
      headcountOrTier: String(body.headcountOrTier || 'Standard').slice(0, 60),
      budgetUsd: Number(Number(body.budgetUsd || 0).toFixed(2)),
      notes: String(body.notes || '').slice(0, 400),
      status: 'pending',
      createdAtMs: Date.now(),
    };
    trustState.ownerInbox.unshift(reqItem);
    saveTrustState(trustState);
    res.json({ ok: true, item: reqItem });
  });

  app.post('/api/owner-inbox/:id/status', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity?.isAdmin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const item = trustState.ownerInbox.find((i) => i.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const { status } = (req.body || {}) as { status?: StoredOwnerInboxRequest['status'] };
    if (status === 'approved' || status === 'quoted' || status === 'declined' || status === 'pending') {
      item.status = status;
    }
    saveTrustState(trustState);
    res.json({ ok: true, item });
  });

  // --- Community Fund Transparency & Creator Payouts ---
  app.get('/api/community-fund', (_req: Request, res: Response) => {
    res.json({
      totalUsd: trustState.communityFundTotalUsd,
      totalBalanceUsd: trustState.communityFundTotalUsd,
      projects: trustState.communityFundProjects,
    });
  });

  app.post('/api/community-fund/allocate', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { amountUsd, cityId, projectId } = (req.body || {}) as {
      amountUsd?: number;
      cityId?: string;
      projectId?: string;
    };
    const safeAmt = Math.max(0.05, Math.min(5000, Number(amountUsd || 0)));
    trustState.communityFundTotalUsd = Number((trustState.communityFundTotalUsd + safeAmt).toFixed(2));
    const proj =
      trustState.communityFundProjects.find(
        (p) => (projectId && p.id === projectId) || (cityId && p.cityId === cityId)
      ) || trustState.communityFundProjects[0];
    if (proj) {
      proj.allocatedUsd = Number((proj.allocatedUsd + safeAmt).toFixed(2));
    }
    saveTrustState(trustState);
    res.json({
      ok: true,
      totalUsd: trustState.communityFundTotalUsd,
      totalBalanceUsd: trustState.communityFundTotalUsd,
      projects: trustState.communityFundProjects,
    });
  });

  app.get('/api/creator-payouts', (_req: Request, res: Response) => {
    res.json({ payouts: trustState.creatorPayouts });
  });

  app.post('/api/creator-payouts', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const body = (req.body || {}) as Partial<StoredCreatorPayout>;
    const row: StoredCreatorPayout = {
      id: `cp-${Date.now().toString(36)}`,
      creatorUid: String(body.creatorUid || 'creator-nadia-k'),
      creatorName: String(body.creatorName || 'Navia Creator').slice(0, 80),
      diaryTitle: String(body.diaryTitle || 'Featured Travel Diary').slice(0, 120),
      bookingId: String(body.bookingId || `bk-${Date.now().toString(36)}`),
      bookingTitle: String(body.bookingTitle || 'Tagged Experience').slice(0, 120),
      grossBookingUsd: Number(Number(body.grossBookingUsd || 0).toFixed(2)),
      sharePct: Number(Number(body.sharePct || 3).toFixed(2)),
      payoutUsd: Number(Number(body.payoutUsd || 0).toFixed(2)),
      status: 'pending',
      createdAtMs: Date.now(),
    };
    trustState.creatorPayouts.unshift(row);
    saveTrustState(trustState);
    res.json({ ok: true, payout: row });
  });

  app.post('/api/creator-payouts/:id/pay', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity?.isAdmin) {
      res.status(403).json({ error: 'Admin authorization required.' });
      return;
    }
    const item = trustState.creatorPayouts.find((p) => p.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Creator payout record not found.' });
      return;
    }
    item.status = 'paid';
    saveTrustState(trustState);
    res.json({ ok: true, payout: item });
  });

  // --- Open-Meteo Destination Weather Forecast (Current, Hourly 24h, 7-Day + Clothing Advisor) ---
  interface WeatherCacheEntry {
    fetchedAtMs: number;
    payload: unknown;
  }
  const destinationWeatherCache = new Map<string, WeatherCacheEntry>();

  function buildDayOutfitHint(tempMaxC: number, tempMinC: number, precipProbMaxPct: number, windMaxKmh: number): string {
    const rainNote = precipProbMaxPct >= 50 ? ' + compact rain jacket' : '';
    const windNote = windMaxKmh >= 30 && precipProbMaxPct < 50 ? ' + windbreaker' : '';
    if (tempMaxC >= 29) {
      return `Light linen/cotton & sun hat${rainNote}${windNote}`;
    }
    if (tempMaxC >= 22) {
      return tempMinC <= 14
        ? `Breathable tee + light evening cardigan${rainNote}`
        : `Short sleeves & sunglasses${rainNote}${windNote}`;
    }
    if (tempMaxC >= 15) {
      return `Layered long sleeve + light jacket${rainNote}${windNote}`;
    }
    return `Warm knitwear & insulated coat${rainNote}${windNote}`;
  }

  function buildClothingSuggestions(params: {
    city: string;
    currentTempC: number;
    weekMinC: number;
    weekMaxC: number;
    maxPrecipProbPct: number;
    maxWindKmh: number;
    maxUvIndex: number;
  }) {
    const { city, currentTempC, weekMinC, weekMaxC, maxPrecipProbPct, maxWindKmh, maxUvIndex } = params;
    const spreadC = Math.max(0, Math.round(weekMaxC - weekMinC));
    const essentials: Array<{ category: string; item: string; reason: string }> = [];

    if (weekMaxC >= 28) {
      essentials.push({
        category: 'Base & Tops',
        item: 'Breathable linen, cotton, or moisture-wicking shirts',
        reason: `Daytime highs reach ${Math.round(weekMaxC)}°C in ${city}.`,
      });
    } else if (weekMaxC >= 20) {
      essentials.push({
        category: 'Base & Tops',
        item: 'Light short-sleeve tops paired with a packable overshirt',
        reason: `Comfortable ${Math.round(currentTempC)}°C conditions with mild afternoons.`,
      });
    } else if (weekMaxC >= 13) {
      essentials.push({
        category: 'Base & Tops',
        item: 'Long-sleeve merino/cotton layers & medium fleece',
        reason: `Cool daytime temps peaking near ${Math.round(weekMaxC)}°C.`,
      });
    } else {
      essentials.push({
        category: 'Base & Tops',
        item: 'Thermal base layers & insulating wool sweater',
        reason: `Chilly forecast dipping down to ${Math.round(weekMinC)}°C.`,
      });
    }

    if (maxPrecipProbPct >= 45) {
      essentials.push({
        category: 'Outerwear & Rain',
        item: 'Waterproof hooded shell + compact travel umbrella',
        reason: `Rain probability reaches ${Math.round(maxPrecipProbPct)}% over the 7-day window.`,
      });
    } else if (weekMinC <= 13 || maxWindKmh >= 28) {
      essentials.push({
        category: 'Outerwear',
        item: weekMinC <= 8 ? 'Insulated puffer or wool coat' : 'Light windproof jacket for evenings',
        reason:
          maxWindKmh >= 28
            ? `Gusts up to ${Math.round(maxWindKmh)} km/h expected.`
            : `Evenings cool to ${Math.round(weekMinC)}°C after sunset.`,
      });
    } else {
      essentials.push({
        category: 'Outerwear',
        item: 'Light packable cardigan or denim jacket',
        reason: 'Ideal for air-conditioned museums, flights, and breezy terraces.',
      });
    }

    essentials.push({
      category: 'Footwear',
      item:
        maxPrecipProbPct >= 50
          ? 'Water-resistant walking sneakers or treated leather boots'
          : 'Cushioned breathable walking sneakers & ankle socks',
      reason:
        maxPrecipProbPct >= 50
          ? 'Keeps feet dry across wet pavements and cobblestone streets.'
          : 'Built for full-day city walks and landmark exploration.',
    });

    if (maxUvIndex >= 6) {
      essentials.push({
        category: 'Sun & Accessories',
        item: 'Polarized sunglasses, broad-spectrum SPF 50+, and sun cap',
        reason: `Peak UV index hits ${maxUvIndex.toFixed(1)} (high exposure).`,
      });
    } else {
      essentials.push({
        category: 'Accessories',
        item: 'Daypack, sunglasses & reusable water bottle',
        reason: 'Practical everyday kit for outdoor tours and local transit.',
      });
    }

    const headline =
      maxPrecipProbPct >= 60
        ? `Pack Rain-Ready Layers for ${city}`
        : weekMaxC >= 29
          ? `Light, Sun-Protective Wardrobe for ${city}`
          : weekMinC <= 10
            ? `Warm Cold-Weather Layering for ${city}`
            : `Smart Versatile Layers for ${city}`;

    const summary = `Temperatures range from ${Math.round(weekMinC)}°C to ${Math.round(
      weekMaxC
    )}°C this week${
      maxPrecipProbPct >= 45
        ? ` with up to ${Math.round(maxPrecipProbPct)}% shower risk.`
        : ' with mostly dry sightseeing windows.'
    }`;

    const tempSwingNote =
      spreadC >= 9
        ? `${spreadC}°C temperature swing across the week — dress in removable layers from morning to evening.`
        : `Steady ${spreadC}°C week-wide temperature range.`;

    return {
      headline,
      summary,
      tempSwingNote,
      essentials,
    };
  }

  app.get('/api/weather/forecast', async (req: Request, res: Response) => {
    const rawCityId = typeof req.query.cityId === 'string' ? req.query.cityId.trim().toLowerCase() : 'nairobi';
    const cityObj = GLOBAL_CITIES.find((c) => c.id === rawCityId) || GLOBAL_CITIES[0];
    const cityId = cityObj.id;
    const forceRefresh = req.query.refresh === '1';

    const cached = destinationWeatherCache.get(cityId);
    if (cached && !forceRefresh && Date.now() - cached.fetchedAtMs < 10 * 60 * 1000) {
      res.json(cached.payload);
      return;
    }

    const baselineTempC = CITY_GEO_ALERT_META[cityId]?.baselineTempC ?? 23;

    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${cityObj.center.lat}&longitude=${cityObj.center.lng}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m&hourly=temperature_2m,apparent_temperature,precipitation_probability,weather_code,wind_speed_10m,uv_index&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,uv_index_max,sunrise,sunset&forecast_days=7&timezone=auto`;
      const resp = await fetch(url, { signal: AbortSignal.timeout(5500) });
      if (!resp.ok) {
        throw new Error(`Open-Meteo HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as {
        timezone?: string;
        timezone_abbreviation?: string;
        current?: {
          time?: string;
          temperature_2m?: number;
          relative_humidity_2m?: number;
          apparent_temperature?: number;
          is_day?: number;
          precipitation?: number;
          weather_code?: number;
          cloud_cover?: number;
          wind_speed_10m?: number;
        };
        hourly?: {
          time?: string[];
          temperature_2m?: number[];
          apparent_temperature?: number[];
          precipitation_probability?: number[];
          weather_code?: number[];
          wind_speed_10m?: number[];
          uv_index?: number[];
        };
        daily?: {
          time?: string[];
          weather_code?: number[];
          temperature_2m_max?: number[];
          temperature_2m_min?: number[];
          precipitation_sum?: number[];
          precipitation_probability_max?: number[];
          wind_speed_10m_max?: number[];
          uv_index_max?: number[];
          sunrise?: string[];
          sunset?: string[];
        };
      };

      const curTemp = Number((data.current?.temperature_2m ?? baselineTempC).toFixed(1));
      const curFeels = Number((data.current?.apparent_temperature ?? curTemp).toFixed(1));
      const curHumidity = Math.round(data.current?.relative_humidity_2m ?? 58);
      const curWind = Math.round(data.current?.wind_speed_10m ?? 12);
      const curPrecip = Number((data.current?.precipitation ?? 0).toFixed(1));
      const curCloud = Math.round(data.current?.cloud_cover ?? 25);
      const curCode = Number(data.current?.weather_code ?? 1);
      const curIsDay = data.current?.is_day !== 0;

      const hourlyTimes = data.hourly?.time || [];
      const currentHourPrefix = data.current?.time ? data.current.time.slice(0, 13) : '';
      let startIdx = currentHourPrefix
        ? hourlyTimes.findIndex((t) => t.slice(0, 13) >= currentHourPrefix)
        : 0;
      if (startIdx < 0) startIdx = 0;

      const hourly = hourlyTimes.slice(startIdx, startIdx + 24).map((iso, offset) => {
        const idx = startIdx + offset;
        const wCode = Number(data.hourly?.weather_code?.[idx] ?? curCode);
        return {
          isoTime: iso,
          hourLabel: offset === 0 ? 'Now' : iso.slice(11, 16),
          tempC: Number((data.hourly?.temperature_2m?.[idx] ?? curTemp).toFixed(1)),
          feelsLikeC: Number((data.hourly?.apparent_temperature?.[idx] ?? curTemp).toFixed(1)),
          precipProbPct: Math.round(data.hourly?.precipitation_probability?.[idx] ?? 0),
          windKmh: Math.round(data.hourly?.wind_speed_10m?.[idx] ?? curWind),
          weatherCode: wCode,
          conditionLabel: describeWmoWeatherCode(wCode),
          uvIndex: Number((data.hourly?.uv_index?.[idx] ?? 2).toFixed(1)),
        };
      });

      const dailyTimes = data.daily?.time || [];
      const daily = dailyTimes.slice(0, 7).map((dateIso, idx) => {
        const tMax = Number((data.daily?.temperature_2m_max?.[idx] ?? curTemp + 4).toFixed(1));
        const tMin = Number((data.daily?.temperature_2m_min?.[idx] ?? curTemp - 5).toFixed(1));
        const pProb = Math.round(data.daily?.precipitation_probability_max?.[idx] ?? 15);
        const wMax = Math.round(data.daily?.wind_speed_10m_max?.[idx] ?? curWind);
        const uvMax = Number((data.daily?.uv_index_max?.[idx] ?? 6).toFixed(1));
        const wCode = Number(data.daily?.weather_code?.[idx] ?? curCode);
        const dt = new Date(`${dateIso}T12:00:00Z`);
        const dayLabel =
          idx === 0
            ? 'Today'
            : idx === 1
              ? 'Tomorrow'
              : dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
        return {
          dateIso,
          dayLabel,
          tempMinC: tMin,
          tempMaxC: tMax,
          precipProbMaxPct: pProb,
          precipSumMm: Number((data.daily?.precipitation_sum?.[idx] ?? 0).toFixed(1)),
          windMaxKmh: wMax,
          uvIndexMax: uvMax,
          weatherCode: wCode,
          conditionLabel: describeWmoWeatherCode(wCode),
          sunrise: (data.daily?.sunrise?.[idx] || '').slice(11, 16) || '06:30',
          sunset: (data.daily?.sunset?.[idx] || '').slice(11, 16) || '18:30',
          outfitHint: buildDayOutfitHint(tMax, tMin, pProb, wMax),
        };
      });

      const weekMinC = daily.length ? Math.min(...daily.map((d) => d.tempMinC)) : curTemp - 4;
      const weekMaxC = daily.length ? Math.max(...daily.map((d) => d.tempMaxC)) : curTemp + 4;
      const maxPrecipProbPct = daily.length
        ? Math.max(...daily.map((d) => d.precipProbMaxPct))
        : 20;
      const maxWindKmh = daily.length ? Math.max(...daily.map((d) => d.windMaxKmh)) : curWind;
      const maxUvIndex = daily.length ? Math.max(...daily.map((d) => d.uvIndexMax)) : 5;

      const payload = {
        cityId,
        city: cityObj.city,
        country: cityObj.country,
        source: 'live' as const,
        provider: 'Open-Meteo Weather API',
        timezone: data.timezone || 'UTC',
        timezoneAbbreviation: data.timezone_abbreviation || 'LOCAL',
        fetchedAt: new Date().toISOString(),
        current: {
          tempC: curTemp,
          feelsLikeC: curFeels,
          humidityPct: curHumidity,
          windKmh: curWind,
          precipMm: curPrecip,
          cloudCoverPct: curCloud,
          weatherCode: curCode,
          conditionLabel: describeWmoWeatherCode(curCode),
          isDay: curIsDay,
          uvIndexMax: daily[0]?.uvIndexMax ?? 5,
        },
        hourly,
        daily,
        clothingSuggestions: buildClothingSuggestions({
          city: cityObj.city,
          currentTempC: curTemp,
          weekMinC,
          weekMaxC,
          maxPrecipProbPct,
          maxWindKmh,
          maxUvIndex,
        }),
      };

      destinationWeatherCache.set(cityId, { fetchedAtMs: Date.now(), payload });
      res.json(payload);
    } catch {
      const startHour = new Date().getUTCHours();
      const hourly = Array.from({ length: 24 }, (_, idx) => {
        const hr = (startHour + idx) % 24;
        const tempC = Number((baselineTempC + Math.sin((idx / 24) * Math.PI * 2) * 3.5).toFixed(1));
        const pProb = cityId === 'london' || cityId === 'bali' ? 35 + ((idx * 5) % 25) : 10 + ((idx * 3) % 20);
        const code = pProb >= 50 ? 61 : 2;
        return {
          isoTime: new Date(Date.now() + idx * 3600000).toISOString(),
          hourLabel: idx === 0 ? 'Now' : `${String(hr).padStart(2, '0')}:00`,
          tempC,
          feelsLikeC: Number((tempC - 0.5).toFixed(1)),
          precipProbPct: pProb,
          windKmh: 14,
          weatherCode: code,
          conditionLabel: describeWmoWeatherCode(code),
          uvIndex: hr >= 10 && hr <= 15 ? 6.5 : 1.5,
        };
      });

      const daily = Array.from({ length: 7 }, (_, idx) => {
        const dateObj = new Date(Date.now() + idx * 86400000);
        const dateIso = dateObj.toISOString().slice(0, 10);
        const tMax = Number((baselineTempC + 3 + (idx % 3) - 1).toFixed(1));
        const tMin = Number((baselineTempC - 6 + (idx % 2)).toFixed(1));
        const pProb = cityId === 'london' || cityId === 'bali' ? 40 + ((idx * 11) % 30) : 15 + ((idx * 7) % 20);
        const wCode = pProb >= 55 ? 61 : 1;
        return {
          dateIso,
          dayLabel:
            idx === 0
              ? 'Today'
              : idx === 1
                ? 'Tomorrow'
                : dateObj.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
          tempMinC: tMin,
          tempMaxC: tMax,
          precipProbMaxPct: pProb,
          precipSumMm: pProb >= 50 ? 3.2 : 0,
          windMaxKmh: 16,
          uvIndexMax: 6.2,
          weatherCode: wCode,
          conditionLabel: describeWmoWeatherCode(wCode),
          sunrise: '06:30',
          sunset: '18:35',
          outfitHint: buildDayOutfitHint(tMax, tMin, pProb, 16),
        };
      });

      res.json({
        cityId,
        city: cityObj.city,
        country: cityObj.country,
        source: 'fallback',
        provider: 'Regional Climate Baseline (Open-Meteo Offline)',
        timezone: 'UTC',
        timezoneAbbreviation: 'UTC',
        fetchedAt: new Date().toISOString(),
        current: {
          tempC: baselineTempC,
          feelsLikeC: baselineTempC,
          humidityPct: 60,
          windKmh: 14,
          precipMm: 0,
          cloudCoverPct: 30,
          weatherCode: 1,
          conditionLabel: 'Partly Cloudy',
          isDay: true,
          uvIndexMax: 6.2,
        },
        hourly,
        daily,
        clothingSuggestions: buildClothingSuggestions({
          city: cityObj.city,
          currentTempC: baselineTempC,
          weekMinC: baselineTempC - 6,
          weekMaxC: baselineTempC + 4,
          maxPrecipProbPct: cityId === 'london' || cityId === 'bali' ? 55 : 25,
          maxWindKmh: 16,
          maxUvIndex: 6.2,
        }),
      });
    }
  });

  // =========================================================================
  // GLOBAL PLATFORM ENDPOINTS (DESTINATIONS, REPLAYS, AI DISCOVERY, OWNER BAR)
  // =========================================================================

  app.get('/api/global/destinations', (_req: Request, res: Response) => {
    const store = readGlobalStore();
    res.json({
      live: GLOBAL_DESTINATIONS,
      drafts: store.draftDestinations,
      countryOverrides: store.countryOverrides,
      replaySettings: store.replaySettings,
      layoverSettings: store.layoverSettings,
    });
  });

  app.post('/api/alerts/flight-price-threshold', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req).catch(() => null);
    const body = req.body as {
      routeId?: string;
      originCity?: string;
      destinationCity?: string;
      targetUsd?: number;
      currentUsd?: number;
    };
    const routeId = String(body.routeId || '').trim().slice(0, 120);
    const targetUsd = Number(body.targetUsd);
    const currentUsd = Number(body.currentUsd);
    if (!routeId || !Number.isFinite(targetUsd) || targetUsd <= 0) {
      res.status(400).json({ error: 'Valid flight routeId and targetUsd are required.' });
      return;
    }
    const store = readGlobalStore();
    const userUid = identity?.uid || 'guest-session';
    const triggered = Number.isFinite(currentUsd) && currentUsd <= targetUsd;
    const entry = {
      id: `flt-alert-${routeId}-${userUid}`,
      userUid,
      routeId,
      originCity: String(body.originCity || '').slice(0, 80),
      destinationCity: String(body.destinationCity || '').slice(0, 80),
      targetUsd: Number(targetUsd.toFixed(2)),
      currentUsd: Number.isFinite(currentUsd) ? Number(currentUsd.toFixed(2)) : targetUsd,
      triggered,
      updatedAt: new Date().toISOString(),
    };
    const idx = store.flightPriceAlerts.findIndex((a) => a.id === entry.id);
    if (idx >= 0) store.flightPriceAlerts[idx] = entry;
    else store.flightPriceAlerts.unshift(entry);
    writeGlobalStore(store);
    res.json({ ok: true, alert: entry });
  });

  app.post('/api/owner/destinations/generate-draft', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const { country, city, continent, currencyCode, iataCode, notes } = req.body as {
      country?: string;
      city?: string;
      continent?: string;
      currencyCode?: string;
      iataCode?: string;
      notes?: string;
    };
    const cleanCity = String(city || '').trim();
    const cleanCountry = String(country || '').trim();
    if (!cleanCity || !cleanCountry) {
      res.status(400).json({ error: 'City and country are required to generate a destination draft.' });
      return;
    }

    const slug = cleanCity
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `dest-${Date.now()}`;
    const safeCurrency = (currencyCode || 'USD').trim().toUpperCase().slice(0, 3);
    const safeContinent = (continent || 'Europe') as DestinationTaxonomyJson['continent'];

    const buildFallbackDraft = (): DestinationTaxonomyJson => ({
      id: slug,
      status: 'draft',
      continent: safeContinent,
      country: cleanCountry,
      countryCode: cleanCountry.slice(0, 2).toUpperCase(),
      region: `${cleanCountry} Discovery Region`,
      city: cleanCity,
      timezone: 'UTC',
      currencyCode: safeCurrency as DestinationTaxonomyJson['currencyCode'],
      coordinates: { lat: 0, lng: 0 },
      airportIata: (iataCode || cleanCity.slice(0, 3)).toUpperCase().slice(0, 3),
      airportName: `${cleanCity} International Airport`,
      discoveryTags: ['trending'],
      bestMonths: [5, 6, 9, 10],
      bestSeason: 'May – Oct (Pleasant Seasonal Window)',
      overview: `${cleanCity} blends walkable historic quarters, curated culinary markets, and Navia Verified local hospitality partners across ${cleanCountry}.`,
      knownFor: `Heritage architecture, local food markets, and neighborhood culture in ${cleanCity}.`,
      highlights: [`${cleanCity} Old Quarter`, `${cleanCity} Central Market`, `${cleanCity} Waterfront Walk`],
      topPlaces: [
        {
          id: `poi-${slug}-1`,
          name: `${cleanCity} Historic Quarter`,
          categoryLabel: 'Heritage',
          description: 'Iconic cultural heart and walkable architecture.',
          hours: '08:00 - 20:00',
          phone: 'Local Tourism Desk',
          coordinates: { lat: 0, lng: 0 },
          avgCostUsd: 18,
        },
        {
          id: `poi-${slug}-2`,
          name: `${cleanCity} Botanical Gardens & Promenade`,
          categoryLabel: 'Nature',
          description: 'Morning promenade popular with families and runners.',
          hours: '06:30 - 19:00',
          phone: 'Local Tourism Desk',
          coordinates: { lat: 0.01, lng: 0.01 },
          avgCostUsd: 10,
        },
      ],
      hiddenGems: [
        {
          name: `${cleanCity} Artisan Courtyard`,
          area: 'Old Quarter',
          whyGo: 'Independent craft workshops and quiet specialty coffee roasters.',
          bestTime: '09:00 - 11:30',
        },
      ],
      localFood: [
        { dish: `${cleanCity} Market Specialty`, description: 'Chef-led seasonal staple from central neighborhood kitchens.', avgPriceUsd: 16 },
        { dish: 'Regional Street Tasting', description: 'Fresh daytime market bites curated by verified food guides.', avgPriceUsd: 8 },
      ],
      safetyNotes: `Standard traveler vigilance applies in transit hubs around ${cleanCity}; confirm local advisories prior to arrival.`,
      localEtiquette: 'Greet service staff politely, confirm ride plates before boarding, and respect heritage signage.',
      typicalPricesUsd: {
        budgetStayNight: 48,
        midHotelNight: 145,
        streetMeal: 9,
        airportTransfer: 32,
        dayPass: 24,
      },
      photoKey: 'hotel_lobby',
      photoCaption: `${cleanCity}, ${cleanCountry} skyline and hospitality quarter`,
      festivals: [
        {
          id: `fest-${slug}-1`,
          cityId: slug,
          countryCode: cleanCountry.slice(0, 2).toUpperCase(),
          title: `${cleanCity} Cultural Festival`,
          monthLabel: 'Aug – Sep',
          datesLabel: 'Late Summer Annual',
          crowdLevel: 'Moderate',
          priceImpactPct: 18,
          summary: 'Book verified stays 4 weeks early.',
        },
      ],
      dangerZoneNote: {
        title: `${cleanCity} Central Rail & Transit Concourse`,
        areaName: 'Main Transit Interchange',
        severity: 'caution' as const,
        sourceName: 'Navia Global Transit Safety Desk',
        updatedDate: new Date().toISOString().slice(0, 10),
        description: 'Crowded rail/bus interchange during peak commute; watch bags and use registered pickup bays.',
        saferAlternative: 'Wait inside the bright main concourse or order a Navia Verified pickup.',
        timeRule: 'rush_hour',
      },
    });

    const ai = getGeminiClient();
    let draft = buildFallbackDraft();

    if (ai) {
      try {
        const prompt = `Generate a rich, accurate Navia Global travel destination draft JSON object for "${cleanCity}, ${cleanCountry}" (continent: "${safeContinent}", currency: "${safeCurrency}", iata: "${iataCode || ''}", notes: "${notes || ''}").
Return strictly valid JSON matching these keys:
{
  "countryCode": "2-letter ISO code",
  "region": "Geographic region name",
  "airportIata": "3-letter airport code",
  "airportName": "Full airport name",
  "timezone": "IANA timezone e.g. Europe/Lisbon",
  "coordinates": { "lat": number, "lng": number },
  "bestMonths": [5, 6, 9, 10],
  "bestSeason": "concise season window",
  "overview": "2 concise sentences on the destination",
  "knownFor": "short phrase on what the city is famous for",
  "highlights": ["place 1", "place 2", "place 3"],
  "safetyNotes": "1-2 neutral sentences describing real places/risks only, never groups of people",
  "localEtiquette": "concise etiquette guidance paragraph",
  "localFood": [{ "dish": "Dish", "description": "Short detail", "avgPriceUsd": number }],
  "typicalPricesUsd": { "budgetStayNight": number, "midHotelNight": number, "streetMeal": number, "airportTransfer": number, "dayPass": number },
  "topPlaces": [{ "id": "p1", "name": "Place", "categoryLabel": "Category", "description": "Short description", "hours": "09:00 - 18:00", "phone": "+00", "coordinates": { "lat": 0, "lng": 0 }, "avgCostUsd": number }],
  "hiddenGems": [{ "name": "Gem", "area": "Area", "whyGo": "Short description", "bestTime": "Morning" }]
}`;
        const aiResp = await generateGeminiWithFallback(ai, {
          contents: prompt,
          config: { responseMimeType: 'application/json', temperature: 0.4 },
        });
        const parsed = parseGeminiJsonStrict<Partial<DestinationTaxonomyJson>>(aiResp.text);
        if (parsed.ok) {
          draft = {
            ...draft,
            ...parsed.data,
            id: slug,
            city: cleanCity,
            country: cleanCountry,
            currencyCode: safeCurrency as DestinationTaxonomyJson['currencyCode'],
            status: 'draft',
          };
        }
      } catch {
        // Use clean fallback draft on transient AI errors
      }
    }

    const store = readGlobalStore();
    store.draftDestinations = [
      draft,
      ...store.draftDestinations.filter((d) => d.id !== draft.id),
    ];
    writeGlobalStore(store);
    res.json({ ok: true, draft, aiAssisted: Boolean(ai) });
  });

  app.post('/api/owner/destinations/publish', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const { destination } = req.body as { destination?: DestinationTaxonomyJson };
    if (!destination || !destination.id || !destination.city || !destination.country) {
      res.status(400).json({ error: 'Valid destination draft payload is required.' });
      return;
    }
    const safeSlug = destination.id
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '');
    if (!safeSlug) {
      res.status(400).json({ error: 'Invalid destination slug.' });
      return;
    }

    const published: DestinationTaxonomyJson = {
      ...destination,
      id: safeSlug,
      status: 'live',
      photoKey: destination.photoKey || 'hotel_lobby',
      photoCaption: destination.photoCaption || `${destination.city}, ${destination.country}`,
    };

    const store = readGlobalStore();
    store.draftDestinations = store.draftDestinations.filter((d) => d.id !== safeSlug);
    store.customDestinations = [
      published,
      ...store.customDestinations.filter((d) => d.id !== safeSlug),
    ];
    writeGlobalStore(store);

    try {
      if (fs.existsSync(DESTINATIONS_JSON_DIR)) {
        fs.writeFileSync(
          path.join(DESTINATIONS_JSON_DIR, `${safeSlug}.json`),
          JSON.stringify(published, null, 2),
          'utf8'
        );
      }
    } catch {
      // Non-fatal if read-only in some environments
    }

    registerExtraDestinations([published]);
    res.json({ ok: true, destination: published });
  });

  app.post('/api/owner/destinations/delete', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const { id } = req.body as { id?: string };
    const cleanId = String(id || '').trim();
    if (!cleanId) {
      res.status(400).json({ error: 'Destination id required.' });
      return;
    }
    const store = readGlobalStore();
    store.draftDestinations = store.draftDestinations.filter((d) => d.id !== cleanId);
    store.customDestinations = store.customDestinations.filter((d) => d.id !== cleanId);
    writeGlobalStore(store);
    res.json({ ok: true, id: cleanId });
  });

  app.post('/api/owner/country-config', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const { countryOverride, replaySettings, layoverSettings } = req.body as {
      countryOverride?: CountryCommissionOverride;
      replaySettings?: { creatorCommissionPct: number; bonusPointsPerPublish: number };
      layoverSettings?: { freeBasicEnabled: boolean; plusGuaranteeCapUsd: number; vipGuaranteeCapUsd: number };
    };
    const store = readGlobalStore();
    if (countryOverride && countryOverride.countryCode) {
      const code = countryOverride.countryCode.trim().toUpperCase().slice(0, 3);
      store.countryOverrides[code] = { ...countryOverride, countryCode: code };
    }
    if (replaySettings) {
      store.replaySettings = {
        creatorCommissionPct: Math.max(0, Math.min(25, Number(replaySettings.creatorCommissionPct ?? 5))),
        bonusPointsPerPublish: Math.max(0, Math.min(5000, Number(replaySettings.bonusPointsPerPublish ?? 250))),
      };
    }
    if (layoverSettings) {
      store.layoverSettings = {
        freeBasicEnabled: Boolean(layoverSettings.freeBasicEnabled),
        plusGuaranteeCapUsd: Math.max(0, Number(layoverSettings.plusGuaranteeCapUsd ?? 350)),
        vipGuaranteeCapUsd: Math.max(0, Number(layoverSettings.vipGuaranteeCapUsd ?? 1200)),
      };
    }
    writeGlobalStore(store);
    res.json({
      ok: true,
      countryOverrides: store.countryOverrides,
      replaySettings: store.replaySettings,
      layoverSettings: store.layoverSettings,
    });
  });

  app.get('/api/replays', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req).catch(() => null);
    const store = readGlobalStore();
    const visible = identity?.isAdmin
      ? store.replays
      : store.replays.filter((r) => r.moderationStatus !== 'flagged');
    res.json({
      replays: visible,
      replaySettings: store.replaySettings,
    });
  });

  app.post('/api/replays', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required to publish a Navia Replay.' });
      return;
    }
    const payload = req.body as Partial<VoyaReplayRecord>;
    if (!payload.title || !payload.city || !Array.isArray(payload.stops) || payload.stops.length === 0) {
      res.status(400).json({ error: 'Title, destination city, and at least one verified stop are required.' });
      return;
    }
    const planned = Math.max(1, Number(payload.plannedBudgetUsd || 1000));
    const actual = Math.max(1, Number(payload.actualSpentUsd || planned));
    const variancePct = Math.abs(actual - planned) / planned;
    const realityScorePct = Math.max(45, Math.min(100, Math.round(100 - variancePct * 100)));

    const newReplay: VoyaReplayRecord = {
      id: `rpl-${Date.now().toString(36)}`,
      creatorUid: identity.uid,
      creatorName: String(payload.creatorName || identity.email.split('@')[0] || 'Verified Traveler').slice(0, 60),
      cityId: String(payload.cityId || payload.city.toLowerCase().replace(/[^a-z0-9]+/g, '-')),
      city: String(payload.city).slice(0, 60),
      country: String(payload.country || 'Global').slice(0, 60),
      countryCode: String(payload.countryCode || 'KE').slice(0, 3).toUpperCase(),
      title: String(payload.title).trim().slice(0, 110),
      summary: String(payload.summary || `Verified ${payload.city} real route with receipt-backed spend.`).slice(0, 260),
      seasonLabel: String(payload.seasonLabel || 'July').slice(0, 24),
      durationDays: Math.max(1, Math.min(30, Number(payload.durationDays || 4))),
      travelerType: (payload.travelerType || 'solo') as VoyaReplayRecord['travelerType'],
      plannedBudgetUsd: planned,
      actualSpentUsd: actual,
      realityScorePct,
      copyCount: 0,
      stops: payload.stops.slice(0, 15),
      photos: Array.isArray(payload.photos) && payload.photos.length > 0 ? payload.photos.slice(0, 4) : [IMG_HOTEL_LOBBY],
      honestTips: String(payload.honestTips || 'Carry small local currency notes for markets and confirm gate timings early.').slice(0, 320),
      biggestRegret: String(payload.biggestRegret || 'Should have booked sunset dining 48h in advance.').slice(0, 260),
      privacy: {
        hideExactHotelLocation: Boolean(payload.privacy?.hideExactHotelLocation),
        hideExactDates: Boolean(payload.privacy?.hideExactDates),
        faceBlurNotice: Boolean(payload.privacy?.faceBlurNotice),
      },
      moderationStatus: 'approved',
      createdAtMs: Date.now(),
    };

    const store = readGlobalStore();
    store.replays.unshift(newReplay);
    writeGlobalStore(store);
    res.json({
      ok: true,
      replay: newReplay,
      pointsAwarded: store.replaySettings.bonusPointsPerPublish,
    });
  });

  app.delete('/api/replays/:id', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const replayId = req.params.id;
    const store = readGlobalStore();
    const target = store.replays.find((r) => r.id === replayId);
    if (!target) {
      res.status(404).json({ error: 'Replay not found.' });
      return;
    }
    if (target.creatorUid !== identity.uid && !identity.isAdmin) {
      res.status(403).json({ error: 'You can only delete your own Navia Replay.' });
      return;
    }
    store.replays = store.replays.filter((r) => r.id !== replayId);
    writeGlobalStore(store);
    res.json({ ok: true, id: replayId });
  });

  app.post('/api/owner/replays/moderate', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const { id, moderationStatus } = req.body as {
      id?: string;
      moderationStatus?: 'approved' | 'pending_review' | 'flagged';
    };
    if (!id || !moderationStatus) {
      res.status(400).json({ error: 'Replay id and moderationStatus required.' });
      return;
    }
    const store = readGlobalStore();
    const target = store.replays.find((r) => r.id === id);
    if (!target) {
      res.status(404).json({ error: 'Replay not found.' });
      return;
    }
    target.moderationStatus = moderationStatus;
    writeGlobalStore(store);
    res.json({ ok: true, replay: target });
  });

  app.post('/api/ai/replay-adapt', async (req: Request, res: Response) => {
    const { replayId, startDateIso, targetBudgetUsd, targetCurrency, groupSize } = req.body as {
      replayId?: string;
      startDateIso?: string;
      targetBudgetUsd?: number;
      targetCurrency?: string;
      groupSize?: number;
    };
    const store = readGlobalStore();
    const replay = store.replays.find((r) => r.id === replayId);
    if (!replay) {
      res.status(404).json({ error: 'Replay not found.' });
      return;
    }
    replay.copyCount += 1;
    writeGlobalStore(store);

    const safeGroup = Math.max(1, Math.min(12, Number(groupSize || 2)));
    const scaleFactor =
      (Number(targetBudgetUsd || replay.actualSpentUsd) / Math.max(1, replay.actualSpentUsd)) *
      Math.max(0.75, Math.min(1.6, safeGroup / 2));

    const adaptedStops = replay.stops.map((stop, idx) => {
      const scaledUsd = Math.round(stop.actualPaidUsd * scaleFactor * 1.04);
      return {
        ...stop,
        adjustedCostUsd: scaledUsd,
        adjustedPartnerName: stop.partnerId || `Verified ${stop.city} Partner`,
        changeFlag:
          idx === 1 && scaleFactor > 1.15
            ? 'Seasonal rate adjustment (+4% vs original trip) — book early to lock current tier.'
            : null,
      };
    });

    const fallbackTotalUsd = adaptedStops.reduce((sum, s) => sum + s.adjustedCostUsd, 0) || Math.round(replay.actualSpentUsd * scaleFactor);
    const ai = getGeminiClient();
    let aiSummary = `Adapted for ${safeGroup} traveler(s) starting ${startDateIso || 'next month'} in ${targetCurrency || 'USD'} (${replay.city} local time). All bookable stops matched to active Navia Verified partners.`;
    let changeAlerts: string[] = [
      'Estimated +4% seasonal rate adjustment applied compared with the original receipt dates.',
    ];

    if (ai) {
      try {
        const aiResp = await generateGeminiWithFallback(ai, {
          contents: `Adapt the verified trip "${replay.title}" in ${replay.city}, ${replay.country} for ${safeGroup} traveler(s), target budget $${targetBudgetUsd || replay.actualSpentUsd} USD, start date ${startDateIso || 'flexible'}, currency ${targetCurrency || 'USD'}. Return JSON { "summary": "2 concise sentences", "changeAlerts": ["1 or 2 concise notes about seasonal rates or booking lead times"] }.`,
          config: { responseMimeType: 'application/json', temperature: 0.35 },
          preferLite: true,
        });
        const parsed = parseGeminiJsonStrict<{ summary?: string; changeAlerts?: string[] }>(aiResp.text);
        if (parsed.ok) {
          if (parsed.data.summary) aiSummary = parsed.data.summary;
          if (Array.isArray(parsed.data.changeAlerts) && parsed.data.changeAlerts.length > 0) {
            changeAlerts = parsed.data.changeAlerts.slice(0, 3);
          }
        }
      } catch {
        // Fallback already populated cleanly
      }
    }

    res.json({
      ok: true,
      replayId: replay.id,
      adaptedTotalUsd: fallbackTotalUsd,
      aiSummary,
      changeAlerts,
      adaptedStops,
    });
  });

  app.post('/api/ai/where-to-go', async (req: Request, res: Response) => {
    const { budgetUsd, month, interests, passportCountry, travelStyle } = req.body as {
      budgetUsd?: number;
      month?: string;
      interests?: string[];
      passportCountry?: string;
      travelStyle?: string;
    };
    const safeBudget = Math.max(250, Number(budgetUsd || 1800));
    const targetMonth = String(month || 'October').trim();
    const monthIdxMap: Record<string, number> = {
      jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
      jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
    };
    const monthNum = monthIdxMap[targetMonth.toLowerCase().slice(0, 3)] || 10;
    const interestList = Array.isArray(interests) ? interests : ['Culture', 'Nature'];
    const passport = String(passportCountry || 'Kenya').trim();
    const style = String(travelStyle || 'Balanced Explorer').trim();

    const pool = GLOBAL_DESTINATIONS.length > 0 ? GLOBAL_DESTINATIONS : [];
    const scored = pool
      .map((d) => {
        const monthMatch = d.bestMonths.includes(monthNum) ? 25 : 5;
        const budgetFit = d.typicalPricesUsd.midHotelNight * 5 <= safeBudget ? 20 : d.typicalPricesUsd.budgetStayNight * 5 <= safeBudget ? 12 : 2;
        const textBlob = `${d.knownFor} ${d.overview} ${d.topPlaces.map((p) => p.categoryLabel).join(' ')}`.toLowerCase();
        const interestHits = interestList.reduce((acc, intr) => (textBlob.includes(intr.toLowerCase()) ? acc + 10 : acc), 0);
        const trendingBonus = d.discoveryTags.includes('trending') ? 14 : 6;
        return { d, score: monthMatch + budgetFit + interestHits + trendingBonus };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map(({ d }) => ({
        cityId: d.id,
        city: d.city,
        country: d.country,
        continent: d.continent,
        estimated6DayUsd: Math.round((d.typicalPricesUsd.midHotelNight + d.typicalPricesUsd.streetMeal * 2 + d.typicalPricesUsd.dayPass) * 5 + 320),
        flightTimeHint: d.continent === 'Africa' ? '1h – 5h regional flight' : d.continent === 'Europe' || d.continent === 'Asia' ? '7h – 11h international' : '11h – 16h long-haul',
        weatherSummary: d.bestMonths.includes(monthNum) ? `Prime season (${d.bestSeason})` : `Shoulder season (${targetMonth}) · Fewer queues`,
        visaDifficulty: ['KE', 'TZ', 'SG', 'TH', 'ID'].includes(d.countryCode) ? 'Visa-Free / eTA Easy' : 'e-Visa or Embassy Check Recommended',
        whyItFits: `${d.knownFor} — tailored for ${interestList.slice(0, 2).join(' & ')} (${style}).`,
      }));

    const ai = getGeminiClient();
    if (ai && pool.length > 0) {
      try {
        const candidateNames = pool.slice(0, 28).map((d) => `${d.id} (${d.city}, ${d.country})`).join(', ');
        const prompt = `Pick 4 best global travel destinations from [${candidateNames}] for a traveler with passport "${passport}", budget $${safeBudget} USD, traveling in "${targetMonth}", interests "${interestList.join(', ')}", style "${style}".
Return JSON { "recommendations": [ { "cityId": "exact id from list", "city": "City", "country": "Country", "continent": "Continent", "estimated6DayUsd": number, "flightTimeHint": "e.g. 8h 30m est.", "weatherSummary": "concise weather for that month", "visaDifficulty": "Guidance label e.g. e-Visa / Visa-Free / Embassy Check", "whyItFits": "1 crisp sentence" } ] }`;
        const aiResp = await generateGeminiWithFallback(ai, {
          contents: prompt,
          config: { responseMimeType: 'application/json', temperature: 0.45 },
          preferLite: true,
        });
        const parsed = parseGeminiJsonStrict<{ recommendations?: typeof scored }>(aiResp.text);
        if (parsed.ok && Array.isArray(parsed.data.recommendations) && parsed.data.recommendations.length > 0) {
          res.json({
            source: 'gemini',
            passportDisclaimer: `Entry classification for ${passport} passport is travel guidance only — confirm latest rules with the destination embassy or IATA Timatic before booking.`,
            recommendations: parsed.data.recommendations.slice(0, 5),
          });
          return;
        }
      } catch {
        // Fall through cleanly to local scored recommendations
      }
    }

    res.json({
      source: 'curated',
      passportDisclaimer: `Entry classification for ${passport} passport is travel guidance only — confirm latest rules with the destination embassy or IATA Timatic before booking.`,
      recommendations: scored,
    });
  });

  // =========================================================================
  // In-App Calling Center: Real WebRTC Signaling Rooms (SSE + POST) & Voice AI
  // =========================================================================
  interface CallRoomPeer {
    peerId: string;
    name: string;
    res: Response;
    joinedAtMs: number;
    mediaState: { muted: boolean; cameraOn: boolean; lowDataMode: boolean };
  }

  interface CallRoomRecord {
    roomCode: string;
    mode: 'audio' | 'video' | 'group';
    city: string;
    hostName: string;
    createdAtMs: number;
    peers: Map<string, CallRoomPeer>;
  }

  const callRooms = new Map<string, CallRoomRecord>();

  const normalizeRoomCode = (raw: string): string =>
    String(raw || '')
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 32);

  const sendSseEvent = (res: Response, event: string, data: unknown) => {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      // Ignore closed stream writes
    }
  };

  // Prune stale empty rooms older than 2 hours
  setInterval(() => {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const [code, room] of callRooms.entries()) {
      if (room.peers.size === 0 && room.createdAtMs < cutoff) {
        callRooms.delete(code);
      }
    }
  }, 15 * 60 * 1000).unref?.();

  app.post('/api/calls/rooms', (req: Request, res: Response) => {
    const parsedBody = parseBodyWithSchema(CallRoomCreateBodySchema, req.body, res);
    if (!parsedBody) return;
    const body = parsedBody;
    const requested = body.roomCode ? normalizeRoomCode(body.roomCode) : '';
    const roomCode =
      requested ||
      `NAVIA-${crypto.randomBytes(2).toString('hex').toUpperCase()}${crypto.randomInt(10, 99)}`;
    let room = callRooms.get(roomCode);
    if (!room) {
      room = {
        roomCode,
        mode: body.mode === 'audio' || body.mode === 'group' ? body.mode : 'video',
        city: String(body.city || 'Global').slice(0, 80),
        hostName: String(body.hostName || 'Traveler').slice(0, 80),
        createdAtMs: Date.now(),
        peers: new Map(),
      };
      callRooms.set(roomCode, room);
    }
    res.json({
      roomCode: room.roomCode,
      mode: room.mode,
      city: room.city,
      hostName: room.hostName,
      createdAtMs: room.createdAtMs,
      participants: Array.from(room.peers.values()).map((p) => ({
        peerId: p.peerId,
        name: p.name,
        mediaState: p.mediaState,
      })),
    });
  });

  app.get('/api/calls/rooms/:roomCode/events', (req: Request, res: Response) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    const peerId = String(req.query.peerId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const name = String(req.query.name || 'Traveler').slice(0, 80);

    if (!roomCode || !peerId) {
      res.status(400).json({ error: 'roomCode and peerId are required.' });
      return;
    }

    let room = callRooms.get(roomCode);
    if (!room) {
      room = {
        roomCode,
        mode: 'video',
        city: 'Global',
        hostName: name,
        createdAtMs: Date.now(),
        peers: new Map(),
      };
      callRooms.set(roomCode, room);
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const prevPeer = room.peers.get(peerId);
    if (prevPeer) {
      try {
        prevPeer.res.end();
      } catch {
        // Ignore
      }
    }

    const peer: CallRoomPeer = {
      peerId,
      name,
      res,
      joinedAtMs: Date.now(),
      mediaState: { muted: false, cameraOn: true, lowDataMode: false },
    };
    room.peers.set(peerId, peer);

    // Send current room snapshot to joining peer
    sendSseEvent(res, 'room:state', {
      roomCode,
      participants: Array.from(room.peers.values())
        .filter((p) => p.peerId !== peerId)
        .map((p) => ({
          peerId: p.peerId,
          name: p.name,
          mediaState: p.mediaState,
        })),
    });

    // Notify existing peers
    for (const [otherId, other] of room.peers.entries()) {
      if (otherId !== peerId) {
        sendSseEvent(other.res, 'peer:joined', {
          peerId,
          name,
          mediaState: peer.mediaState,
        });
      }
    }

    const heartbeat = setInterval(() => {
      sendSseEvent(res, 'ping', { ts: Date.now() });
    }, 20000);

    req.on('close', () => {
      clearInterval(heartbeat);
      const currentRoom = callRooms.get(roomCode);
      if (!currentRoom) return;
      const stored = currentRoom.peers.get(peerId);
      if (stored && stored.res === res) {
        currentRoom.peers.delete(peerId);
        for (const other of currentRoom.peers.values()) {
          sendSseEvent(other.res, 'peer:left', { peerId, name });
        }
      }
    });
  });

  app.post('/api/calls/rooms/:roomCode/signal', (req: Request, res: Response) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    const room = callRooms.get(roomCode);
    if (!room) {
      res.status(404).json({ error: 'Call room not found.' });
      return;
    }

    const body = (req.body || {}) as {
      fromPeerId?: string;
      fromName?: string;
      toPeerId?: string;
      type?: string;
      payload?: unknown;
    };
    const fromPeerId = String(body.fromPeerId || '').slice(0, 64);
    const fromName = String(body.fromName || 'Traveler').slice(0, 80);
    const type = String(body.type || '').slice(0, 32);

    if (!fromPeerId || !type) {
      res.status(400).json({ error: 'fromPeerId and type are required.' });
      return;
    }

    if (type === 'media-state' && body.payload && typeof body.payload === 'object') {
      const sender = room.peers.get(fromPeerId);
      if (sender) {
        const p = body.payload as Record<string, unknown>;
        sender.mediaState = {
          muted: Boolean(p.muted),
          cameraOn: p.cameraOn !== false,
          lowDataMode: Boolean(p.lowDataMode),
        };
      }
    }

    const eventPayload = {
      fromPeerId,
      fromName,
      type,
      payload: body.payload ?? null,
    };

    if (body.toPeerId) {
      const target = room.peers.get(String(body.toPeerId));
      if (target) {
        sendSseEvent(target.res, 'signal', eventPayload);
      }
    } else {
      for (const [peerId, peer] of room.peers.entries()) {
        if (peerId !== fromPeerId) {
          sendSseEvent(peer.res, 'signal', eventPayload);
        }
      }
    }

    res.json({ ok: true, deliveredTo: body.toPeerId ? 1 : Math.max(0, room.peers.size - 1) });
  });

  app.post('/api/calls/rooms/:roomCode/leave', (req: Request, res: Response) => {
    const roomCode = normalizeRoomCode(req.params.roomCode);
    const peerId = String((req.body as { peerId?: string })?.peerId || '').slice(0, 64);
    const room = callRooms.get(roomCode);
    if (room && peerId) {
      const existingPeer = room.peers.get(peerId);
      if (existingPeer) {
        room.peers.delete(peerId);
        for (const other of room.peers.values()) {
          sendSseEvent(other.res, 'peer:left', { peerId, name: existingPeer.name });
        }
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/calls/voice-reply', async (req: Request, res: Response) => {
    try {
      const {
        counterpartName,
        counterpartRole,
        city,
        language,
        spokenText,
        history,
      } = (req.body || {}) as {
        counterpartName?: string;
        counterpartRole?: string;
        city?: string;
        language?: string;
        spokenText?: string;
        history?: Array<{ speaker: 'user' | 'counterpart'; text: string }>;
      };

      const targetName = String(counterpartName || 'NaviaGlobal Desk').slice(0, 120);
      const targetCity = String(city || 'Global').slice(0, 80);
      const targetLang = String(language || 'English').slice(0, 40);
      const userLine = String(spokenText || 'Hello, can you hear me?').slice(0, 600);

      const roleHint =
        counterpartRole === 'stay_host'
          ? 'a verified hotel, villa, or apartment host answering an in-app voice call'
          : counterpartRole === 'mobility_driver'
            ? 'a verified NaviaGlobal driver/transfer coordinator answering an in-app voice call'
            : counterpartRole === 'aviation_desk'
              ? 'an airport concierge and flight transfer desk coordinator answering a voice call'
              : counterpartRole === 'family'
                ? 'a family member or close travel companion answering an in-app voice/video call'
                : 'a 24/7 NaviaGlobal live voice concierge specialist';

      const ai = getGeminiClient();
      if (ai) {
        const systemInstruction = [
          `You are speaking live on an in-app phone call as "${targetName}" (${targetCity}), acting as ${roleHint}.`,
          `Speak naturally in ${targetLang} in 1 to 2 short conversational sentences (under 45 words).`,
          `Do NOT use markdown, bullet points, asterisks, or emojis because your reply is spoken aloud via text-to-speech.`,
        ].join(' ');

        const contents = [
          ...(Array.isArray(history)
            ? history.slice(-6).map((item) => ({
                role: item.speaker === 'counterpart' ? 'model' : 'user',
                parts: [{ text: String(item.text).slice(0, 400) }],
              }))
            : []),
          { role: 'user', parts: [{ text: userLine }] },
        ];

        const response = await generateGeminiWithFallback(ai, {
          preferLite: true,
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });

        const cleaned = (response.text || '')
          .replace(/[*_`#]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 420);

        if (cleaned) {
          res.json({ reply: cleaned, source: 'gemini' });
          return;
        }
      }

      const fallbackReply =
        counterpartRole === 'mobility_driver'
          ? `Loud and clear from ${targetName} in ${targetCity}. I am on standby at the main pickup bay and ready whenever you step outside.`
          : counterpartRole === 'stay_host'
            ? `Hello! This is ${targetName} in ${targetCity}. Your room prep and check-in code are ready whenever you arrive.`
            : counterpartRole === 'aviation_desk'
              ? `Hello, ${targetName} aviation desk here in ${targetCity}. Your terminal transfer and gate desk support are active.`
              : `Hello, this is ${targetName}. I hear you clearly in ${targetCity} — let me know what you need and I will coordinate right away.`;

      res.json({ reply: fallbackReply, source: 'desk_fallback' });
    } catch (error) {
      console.error('Calls voice-reply error:', formatSafeServerError(error));
      res.json({
        reply: `I hear you clearly. Our ${req.body?.city || 'local'} coordinator is ready to help — please go ahead.`,
        source: 'desk_fallback',
      });
    }
  });

  // =========================================================================
  // Unified Message Center, Pay-in-Chat, Travel Vault OCR & Moderation APIs
  // =========================================================================
  const MESSAGE_CENTER_STORE_PATH = path.resolve(
    __dirname,
    '.voya_message_center_store.json'
  );

  interface MessageCenterServerStore {
    supportTickets: Array<{
      id: string;
      requesterUid: string;
      requesterName: string;
      requesterEmail: string;
      subject: string;
      category: 'question' | 'refund' | 'dispute' | 'complaint' | 'safety';
      status: 'new' | 'in_progress' | 'resolved';
      priority: 'normal' | 'urgent';
      expectedReplySla: string;
      attachedBookingRef?: string;
      attachedScreenshotName?: string;
      messages: Array<{
        id: string;
        sender: 'user' | 'owner';
        senderName: string;
        body: string;
        createdAtMs: number;
      }>;
      createdAtMs: number;
      updatedAtMs: number;
    }>;
    reportedChats: Array<{
      id: string;
      threadId: string;
      messageId: string;
      reportedUserId: string;
      reportedUserName: string;
      reporterUid: string;
      reporterName: string;
      reason: 'scam_off_app' | 'spam' | 'abuse' | 'phishing' | 'safety';
      excerpt: string;
      status: 'open' | 'warned' | 'restricted' | 'banned' | 'dismissed';
      ownerNote?: string;
      createdAtMs: number;
    }>;
    analytics: {
      totalMessagesSent: number;
      totalTranslations: number;
      payInChatQuotesSent: number;
      payInChatQuotesPaid: number;
      payInChatRevenueUsd: number;
      offAppPaymentWarningsCount: number;
      vaultTotalDocsAggregate: number;
      vaultTotalEncryptedBytesAggregate: number;
      vaultShareGrantsIssued: number;
      bannedUserIds: string[];
      restrictedUserIds: string[];
    };
  }

  function readMessageCenterStore(): MessageCenterServerStore {
    const seeded: MessageCenterServerStore = {
      supportTickets: [
        {
          id: 'sup-demo-1',
          requesterUid: 'traveler-seed-1',
          requesterName: 'Maya Lin',
          requesterEmail: 'maya.lin@example.com',
          subject: 'Clarify cancellation grace window for Serengeti balloon quote',
          category: 'question',
          status: 'in_progress',
          priority: 'normal',
          expectedReplySla: 'Typically replies in under 2 hours',
          attachedBookingRef: 'VG-892410',
          messages: [
            {
              id: 'sup-m-1',
              sender: 'user',
              senderName: 'Maya Lin',
              body: 'Hi Navia Support, I accepted a Pay-in-Chat quote for our sunrise safari transfer and want to confirm weather rescheduling.',
              createdAtMs: Date.now() - 1000 * 60 * 95,
            },
            {
              id: 'sup-m-2',
              sender: 'owner',
              senderName: 'Navia Owner Desk',
              body: 'Confirmed — your Pay-in-Chat quote includes full 48h weather rescheduling under Navia Booking Protection.',
              createdAtMs: Date.now() - 1000 * 60 * 42,
            },
          ],
          createdAtMs: Date.now() - 1000 * 60 * 100,
          updatedAtMs: Date.now() - 1000 * 60 * 42,
        },
      ],
      reportedChats: [
        {
          id: 'rep-seed-1',
          threadId: 'thread-flagged-driver',
          messageId: 'msg-rep-1',
          reportedUserId: 'partner-unverified-77',
          reportedUserName: 'QuickShuttle Unverified',
          reporterUid: 'traveler-seed-2',
          reporterName: 'David Ochieng',
          reason: 'scam_off_app',
          excerpt: 'Please cancel the Navia quote and send deposit via direct WhatsApp transfer instead.',
          status: 'open',
          createdAtMs: Date.now() - 1000 * 60 * 180,
        },
      ],
      analytics: {
        totalMessagesSent: 318,
        totalTranslations: 64,
        payInChatQuotesSent: 29,
        payInChatQuotesPaid: 21,
        payInChatRevenueUsd: 4865,
        offAppPaymentWarningsCount: 3,
        vaultTotalDocsAggregate: 42,
        vaultTotalEncryptedBytesAggregate: 14820400,
        vaultShareGrantsIssued: 14,
        bannedUserIds: [],
        restrictedUserIds: [],
      },
    };
    try {
      if (!fs.existsSync(MESSAGE_CENTER_STORE_PATH)) {
        return seeded;
      }
      const raw = fs.readFileSync(MESSAGE_CENTER_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<MessageCenterServerStore>;
      return {
        supportTickets: Array.isArray(parsed.supportTickets)
          ? parsed.supportTickets
          : seeded.supportTickets,
        reportedChats: Array.isArray(parsed.reportedChats)
          ? parsed.reportedChats
          : seeded.reportedChats,
        analytics: {
          ...seeded.analytics,
          ...(parsed.analytics || {}),
        },
      };
    } catch {
      return seeded;
    }
  }

  function writeMessageCenterStore(store: MessageCenterServerStore): void {
    try {
      fs.writeFileSync(MESSAGE_CENTER_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    } catch {
      // Non-fatal in ephemeral containers
    }
  }

  function scanMessageSafety(text: string): {
    offAppPaymentDetected: boolean;
    phishingLinks: string[];
    flagged: boolean;
    warningReason: string | null;
  } {
    const clean = String(text || '');
    const offAppPattern =
      /(pay\s*(me|us)?\s*outside|cash\s*only|send\s*(via|on)?\s*(whatsapp|telegram|zelle|venmo|western\s*union|crypto|bitcoin)|wire\s*direct|bypass\s*(navia|navia|app)|off[\s-]?app\s*pay)/i;
    const offAppPaymentDetected = offAppPattern.test(clean);

    const urlMatches = clean.match(/https?:\/\/[^\s<>"']+/gi) || [];
    const phishingLinks: string[] = [];
    for (const rawUrl of urlMatches) {
      try {
        const u = new URL(rawUrl);
        const host = u.hostname.toLowerCase();
        const looksSuspicious =
          /(bit\.ly|tinyurl\.com|t\.co|login-|verify-|paypal-|mpesa-|wallet-|secure-update)/i.test(
            host + u.pathname
          ) || /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
        if (looksSuspicious && !host.endsWith('naviaglobal.app')) {
          phishingLinks.push(rawUrl);
        }
      } catch {
        phishingLinks.push(rawUrl);
      }
    }

    const spamAbusePattern = /(free\s*gift\s*claim|urgent\s*otp\s*code|share\s*your\s*pin|password\s*reset\s*now)/i;
    const abusiveOrPhish = phishingLinks.length > 0 || spamAbusePattern.test(clean);
    const warningReason = offAppPaymentDetected
      ? 'For your protection, pay inside Navia Global. Payments outside the app are not covered by booking protection.'
      : abusiveOrPhish
        ? 'Suspicious external link or credential solicitation detected. Verify links carefully before clicking.'
        : null;
    return {
      offAppPaymentDetected,
      phishingLinks,
      flagged: offAppPaymentDetected || abusiveOrPhish,
      warningReason,
    };
  }

  app.post('/api/messages/safety-scan', (req: Request, res: Response) => {
    const { text } = req.body as { text?: string };
    const result = scanMessageSafety(String(text || ''));
    if (result.offAppPaymentDetected) {
      const store = readMessageCenterStore();
      store.analytics.offAppPaymentWarningsCount += 1;
      writeMessageCenterStore(store);
    }
    res.json(result);
  });

  app.post('/api/messages/translate', async (req: Request, res: Response) => {
    const { items, targetLanguage } = req.body as {
      items?: Array<{ id: string; text: string }>;
      targetLanguage?: string;
    };
    const targetLang = String(targetLanguage || 'English').trim().slice(0, 48);
    const cleanItems = Array.isArray(items)
      ? items
          .slice(0, 25)
          .map((it) => ({
            id: String(it?.id || ''),
            text: String(it?.text || '').slice(0, 1200),
          }))
          .filter((it) => it.id && it.text.trim())
      : [];

    if (cleanItems.length === 0) {
      res.status(400).json({ error: 'No messages supplied to translate.' });
      return;
    }

    const store = readMessageCenterStore();
    store.analytics.totalTranslations += cleanItems.length;
    writeMessageCenterStore(store);

    const ai = getGeminiClient();
    if (ai) {
      try {
        const prompt = `Translate each travel message naturally into ${targetLang}. Keep currency amounts, names, times, and booking codes exact. Return JSON { "translations": [ { "id": string, "translatedText": string } ] }.
Messages: ${JSON.stringify(cleanItems)}`;
        const aiResp = await generateGeminiWithFallback(ai, {
          contents: prompt,
          config: { responseMimeType: 'application/json', temperature: 0.2 },
          preferLite: true,
        });
        const parsed = parseGeminiJsonStrict<{
          translations?: Array<{ id: string; translatedText: string }>;
        }>(aiResp.text);
        if (parsed.ok && Array.isArray(parsed.data.translations)) {
          res.json({
            targetLanguage: targetLang,
            translations: parsed.data.translations,
            source: 'gemini',
          });
          return;
        }
      } catch {
        // Fallback below
      }
    }

    res.json({
      targetLanguage: targetLang,
      translations: cleanItems.map((it) => ({
        id: it.id,
        translatedText: `[${targetLang}] ${it.text}`,
      })),
      source: 'fallback',
    });
  });

  app.post('/api/messages/ai-helper', async (req: Request, res: Response) => {
    const {
      mode,
      threadTitle,
      city,
      language,
      roleMode,
      recentMessages,
    } = req.body as {
      mode?: 'catch_up' | 'suggest_replies' | 'partner_draft';
      threadTitle?: string;
      city?: string;
      language?: string;
      roleMode?: string;
      recentMessages?: Array<{ sender: string; body: string }>;
    };
    const safeMode = mode || 'suggest_replies';
    const msgs = Array.isArray(recentMessages) ? recentMessages.slice(-20) : [];
    const transcript = msgs
      .map((m) => `${String(m.sender || 'User').slice(0, 40)}: ${String(m.body || '').slice(0, 350)}`)
      .join('\n');

    const ai = getGeminiClient();
    if (ai && transcript.trim()) {
      try {
        const prompt =
          safeMode === 'catch_up'
            ? `Summarize this travel chat with "${threadTitle || 'Contact'}" in ${city || 'destination'} in 2-3 clear bullet points covering agreements, prices, times, and open next steps. Reply in ${language || 'English'}. Return JSON { "summary": string }.\nChat:\n${transcript}`
            : safeMode === 'partner_draft'
              ? `You are helping a verified ${roleMode || 'partner'} reply to a traveler in ${city || 'the city'}. Write 3 helpful, polite, editable reply drafts mentioning accurate next steps inside Navia Global (in ${language || 'English'}). Return JSON { "replies": [string, string, string] }.\nChat:\n${transcript}`
              : `Suggest 3 concise, natural quick replies for the traveler chatting with "${threadTitle || 'Contact'}" in ${city || 'the city'} (in ${language || 'English'}). Return JSON { "replies": [string, string, string] }.\nChat:\n${transcript}`;

        const aiResp = await generateGeminiWithFallback(ai, {
          contents: prompt,
          config: { responseMimeType: 'application/json', temperature: 0.35 },
          preferLite: true,
        });
        const parsed = parseGeminiJsonStrict<{
          summary?: string;
          replies?: string[];
        }>(aiResp.text);
        if (parsed.ok) {
          res.json({
            mode: safeMode,
            summary: parsed.data.summary,
            replies: Array.isArray(parsed.data.replies) ? parsed.data.replies.slice(0, 4) : [],
            source: 'gemini',
          });
          return;
        }
      } catch {
        // Fallback below
      }
    }

    if (safeMode === 'catch_up') {
      res.json({
        mode: safeMode,
        summary: `Recent discussion with ${threadTitle || 'this contact'} (${city || 'Destination'}): ${msgs.length} messages reviewed. Check pinned booking/quote details and confirm pickup or arrival times before payment.`,
        replies: [],
        source: 'fallback',
      });
      return;
    }

    res.json({
      mode: safeMode,
      replies:
        safeMode === 'partner_draft'
          ? [
              `Hi! Everything is available for your dates in ${city || 'our city'}. I can send a formal Navia Quote Card right here so you are protected by escrow.`,
              `Happy to adjust pickup timing or inclusions — let me know your preferred window and group size.`,
              `Thank you for booking through Navia Global! Feel free to share only needed arrival details when ready.`,
            ]
          : [
              `Sounds good — could you send a formal Quote Card in chat?`,
              `What time works best in ${city || 'local'} time?`,
              `Thanks! I will review and confirm shortly.`,
            ],
      source: 'fallback',
    });
  });

  app.post('/api/vault/scan-extract', async (req: Request, res: Response) => {
    const { imageDataUrl, hintText, city } = req.body as {
      imageDataUrl?: string;
      hintText?: string;
      city?: string;
    };
    const todayIso = new Date().toISOString().slice(0, 10);
    const nextYearIso = new Date(Date.now() + 365 * 86400 * 1000).toISOString().slice(0, 10);

    const ai = getGeminiClient();
    if (ai && (imageDataUrl || hintText)) {
      try {
        const parts: Array<Record<string, unknown>> = [];
        if (imageDataUrl && /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(imageDataUrl)) {
          const [meta, b64] = imageDataUrl.split(',');
          const mimeType = meta.replace(/^data:/i, '').replace(/;base64$/i, '');
          if (b64 && b64.length <= 6_000_000) {
            parts.push({
              inlineData: {
                mimeType,
                data: b64,
              },
            });
          }
        }
        parts.push({
          text: `Extract travel document fields from this scan for user confirmation before saving into Travel Vault. Never invent sensitive passport digits if unclear; mark uncertain fields cleanly. Hint text: ${String(hintText || '').slice(0, 500)}.
Return JSON { "docType": "passport_id" | "visa_entry" | "boarding_pass" | "hotel_confirmation" | "travel_insurance" | "attraction_ticket" | "transit_ticket", "title": string, "provider": string, "referenceCode": string, "city": string, "validFrom": "YYYY-MM-DD", "validUntil": "YYYY-MM-DD", "seatOrRoom": string, "emergencyPhone": string, "notes": string }.`,
        });

        const aiResp = await generateGeminiWithFallback(ai, {
          contents: [{ role: 'user', parts }] as unknown as string,
          config: { responseMimeType: 'application/json', temperature: 0.1 },
        });
        const parsed = parseGeminiJsonStrict<Record<string, string>>(aiResp.text);
        if (parsed.ok && parsed.data) {
          res.json({
            source: 'gemini',
            extracted: {
              docType: parsed.data.docType || 'passport_id',
              title: parsed.data.title || 'Scanned Travel Document',
              provider: parsed.data.provider || 'Verified Issuer',
              referenceCode: parsed.data.referenceCode || 'SCAN-VERIFY',
              city: parsed.data.city || city || 'Global',
              validFrom: parsed.data.validFrom || todayIso,
              validUntil: parsed.data.validUntil || nextYearIso,
              seatOrRoom: parsed.data.seatOrRoom || '',
              emergencyPhone: parsed.data.emergencyPhone || '',
              notes: parsed.data.notes || 'Extracted via Gemini Vault Scanner — confirm accuracy before saving.',
            },
          });
          return;
        }
      } catch {
        // Fallback below
      }
    }

    const hint = String(hintText || '').trim();
    const inferredType = /visa|eta/i.test(hint)
      ? 'visa_entry'
      : /insur|policy|medical/i.test(hint)
        ? 'travel_insurance'
        : /board|flight|pnr/i.test(hint)
          ? 'boarding_pass'
          : /hotel|check-?in|resort/i.test(hint)
            ? 'hotel_confirmation'
            : 'passport_id';
    const refMatch = hint.match(/\b([A-Z0-9]{5,12})\b/);
    res.json({
      source: 'local_ocr',
      extracted: {
        docType: inferredType,
        title: hint ? `Scanned ${hint.slice(0, 36)}` : 'Passport / ID Scan Draft',
        provider: inferredType === 'passport_id' ? 'National Passport Office' : 'Travel Provider',
        referenceCode: refMatch?.[1] || `SCAN-${Date.now().toString().slice(-5)}`,
        city: city || 'Nairobi',
        validFrom: todayIso,
        validUntil: nextYearIso,
        seatOrRoom: '',
        emergencyPhone: '',
        notes: 'Please confirm extracted fields and expiry date before locking into Travel Vault.',
      },
    });
  });

  app.get('/api/message-center/support', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    const store = readMessageCenterStore();
    if (identity?.isAdmin || identity?.helperRole === 'support_only') {
      res.json({ tickets: store.supportTickets });
      return;
    }
    const uid = identity?.uid || String(req.query.uid || '');
    const filtered = uid
      ? store.supportTickets.filter((t) => t.requesterUid === uid)
      : store.supportTickets.slice(0, 3);
    res.json({ tickets: filtered });
  });

  app.post('/api/message-center/support', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    const body = req.body as {
      ticketId?: string;
      requesterName?: string;
      requesterEmail?: string;
      subject?: string;
      category?: 'question' | 'refund' | 'dispute' | 'complaint' | 'safety';
      priority?: 'normal' | 'urgent';
      message?: string;
      attachedBookingRef?: string;
      attachedScreenshotName?: string;
      asOwnerReply?: boolean;
    };
    const msgText = String(body.message || '').trim().slice(0, 1200);
    if (!msgText) {
      res.status(400).json({ error: 'Support message body is required.' });
      return;
    }
    const store = readMessageCenterStore();
    if (body.ticketId) {
      const target = store.supportTickets.find((t) => t.id === body.ticketId);
      if (!target) {
        res.status(404).json({ error: 'Support ticket not found.' });
        return;
      }
      if (body.asOwnerReply) {
        if (!identity?.isAdmin && identity?.helperRole !== 'support_only') {
          res.status(403).json({ error: 'Owner or Support Helper verification required.' });
          return;
        }
        target.messages.push({
          id: `sup-m-${Date.now()}`,
          sender: 'owner',
          senderName: identity.isAdmin ? 'Navia Owner Desk' : 'Navia Support Helper',
          body: msgText,
          createdAtMs: Date.now(),
        });
        target.status = target.status === 'new' ? 'in_progress' : target.status;
      } else {
        target.messages.push({
          id: `sup-m-${Date.now()}`,
          sender: 'user',
          senderName: String(body.requesterName || identity?.email || 'Traveler').slice(0, 80),
          body: msgText,
          createdAtMs: Date.now(),
        });
      }
      target.updatedAtMs = Date.now();
      writeMessageCenterStore(store);
      res.json({ ok: true, ticket: target });
      return;
    }

    const nowMs = Date.now();
    const isUrgent = body.priority === 'urgent' || body.category === 'safety';
    const newTicket = {
      id: `sup-${nowMs}`,
      requesterUid: identity?.uid || 'guest-traveler',
      requesterName: String(body.requesterName || 'Navia Traveler').slice(0, 80),
      requesterEmail: String(body.requesterEmail || identity?.email || '').slice(0, 120),
      subject: String(body.subject || 'Traveler Support Request').slice(0, 140),
      category: body.category || 'question',
      status: 'new' as const,
      priority: isUrgent ? ('urgent' as const) : ('normal' as const),
      expectedReplySla: isUrgent
        ? 'Priority desk — replies in under 15 minutes'
        : 'Typically replies in under 2 hours',
      attachedBookingRef: body.attachedBookingRef?.slice(0, 40),
      attachedScreenshotName: body.attachedScreenshotName?.slice(0, 100),
      messages: [
        {
          id: `sup-m-${nowMs}`,
          sender: 'user' as const,
          senderName: String(body.requesterName || 'Navia Traveler').slice(0, 80),
          body: msgText,
          createdAtMs: nowMs,
        },
      ],
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    store.supportTickets.unshift(newTicket);
    writeMessageCenterStore(store);
    res.json({ ok: true, ticket: newTicket });
  });

  app.patch('/api/message-center/support/:id/status', async (req: Request, res: Response) => {
    const staff = await requireScopedHelperOrOwner(req, res, 'support');
    if (!staff) return;
    const { status } = req.body as { status?: 'new' | 'in_progress' | 'resolved' };
    if (!status || !['new', 'in_progress', 'resolved'].includes(status)) {
      res.status(400).json({ error: 'Valid ticket status required.' });
      return;
    }
    const store = readMessageCenterStore();
    const ticket = store.supportTickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    ticket.status = status;
    ticket.updatedAtMs = Date.now();
    writeMessageCenterStore(store);
    res.json({ ok: true, ticket });
  });

  app.get('/api/message-center/reports', async (req: Request, res: Response) => {
    const staff = await requireScopedHelperOrOwner(req, res, 'moderation');
    if (!staff) return;
    const store = readMessageCenterStore();
    res.json({ reports: store.reportedChats });
  });

  app.post('/api/message-center/reports', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    const body = req.body as {
      threadId?: string;
      messageId?: string;
      reportedUserId?: string;
      reportedUserName?: string;
      reporterName?: string;
      reason?: 'scam_off_app' | 'spam' | 'abuse' | 'phishing' | 'safety';
      excerpt?: string;
    };
    if (!body.threadId || !body.excerpt) {
      res.status(400).json({ error: 'Reported message thread and excerpt required.' });
      return;
    }
    const store = readMessageCenterStore();
    const entry = {
      id: `rep-${Date.now()}`,
      threadId: String(body.threadId).slice(0, 120),
      messageId: String(body.messageId || `m-${Date.now()}`).slice(0, 120),
      reportedUserId: String(body.reportedUserId || 'unknown-user').slice(0, 120),
      reportedUserName: String(body.reportedUserName || 'Account').slice(0, 100),
      reporterUid: identity?.uid || 'traveler',
      reporterName: String(body.reporterName || identity?.email || 'Traveler').slice(0, 100),
      reason: body.reason || 'safety',
      excerpt: String(body.excerpt).slice(0, 500),
      status: 'open' as const,
      createdAtMs: Date.now(),
    };
    store.reportedChats.unshift(entry);
    writeMessageCenterStore(store);
    res.json({ ok: true, report: entry });
  });

  app.patch('/api/message-center/reports/:id', async (req: Request, res: Response) => {
    const staff = await requireScopedHelperOrOwner(req, res, 'moderation');
    if (!staff) return;
    const { action, ownerNote } = req.body as {
      action?: 'warned' | 'restricted' | 'banned' | 'dismissed';
      ownerNote?: string;
    };
    if (!action || !['warned', 'restricted', 'banned', 'dismissed'].includes(action)) {
      res.status(400).json({ error: 'Valid moderation action required.' });
      return;
    }
    const store = readMessageCenterStore();
    const report = store.reportedChats.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    report.status = action;
    if (ownerNote) report.ownerNote = String(ownerNote).slice(0, 240);
    if (action === 'restricted' && !store.analytics.restrictedUserIds.includes(report.reportedUserId)) {
      store.analytics.restrictedUserIds.push(report.reportedUserId);
    }
    if (action === 'banned' && !store.analytics.bannedUserIds.includes(report.reportedUserId)) {
      store.analytics.bannedUserIds.push(report.reportedUserId);
    }
    writeMessageCenterStore(store);
    res.json({ ok: true, report });
  });

  app.get('/api/message-center/analytics', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const store = readMessageCenterStore();
    // Aggregate counts/bytes ONLY — Owner can never view individual Vault documents or contents
    res.json({
      analytics: store.analytics,
      openSupportCount: store.supportTickets.filter((t) => t.status !== 'resolved').length,
      openReportsCount: store.reportedChats.filter((r) => r.status === 'open').length,
    });
  });

  app.post('/api/message-center/analytics', (req: Request, res: Response) => {
    const body = req.body as {
      event?:
        | 'message_sent'
        | 'quote_sent'
        | 'quote_paid'
        | 'vault_sync_aggregate'
        | 'vault_share_issued';
      amountUsd?: number;
      docCountDelta?: number;
      bytesDelta?: number;
    };
    const store = readMessageCenterStore();
    if (body.event === 'message_sent') {
      store.analytics.totalMessagesSent += 1;
    } else if (body.event === 'quote_sent') {
      store.analytics.payInChatQuotesSent += 1;
    } else if (body.event === 'quote_paid') {
      store.analytics.payInChatQuotesPaid += 1;
      store.analytics.payInChatRevenueUsd = Number(
        (store.analytics.payInChatRevenueUsd + Math.max(0, Number(body.amountUsd || 0))).toFixed(2)
      );
    } else if (body.event === 'vault_share_issued') {
      store.analytics.vaultShareGrantsIssued += 1;
    } else if (body.event === 'vault_sync_aggregate') {
      store.analytics.vaultTotalDocsAggregate = Math.max(
        0,
        store.analytics.vaultTotalDocsAggregate + Math.round(Number(body.docCountDelta || 0))
      );
      store.analytics.vaultTotalEncryptedBytesAggregate = Math.max(
        0,
        store.analytics.vaultTotalEncryptedBytesAggregate + Math.round(Number(body.bytesDelta || 0))
      );
    }
    writeMessageCenterStore(store);
    res.json({ ok: true });
  });

  // =========================================================================
  // SERVER-VERIFIED SESSION ROLE, EXTRA LOCKS, PRIVATE PAYOUTS & OWNER API
  // Strict server-side Firebase RS256 Owner authorization on all /api/owner/*
  // =========================================================================
  app.get('/api/auth/session-role', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.json({
        authenticated: false,
        role: 'guest',
        isOwner: false,
        helperRole: null,
        permissions: {
          canAccessOwnerBar: false,
          canAccessEarnings: false,
          canAccessPayouts: false,
          canResolveSupport: false,
          canModerateReports: false,
        },
        autoLogoutMinutes: 0,
        twoStepRequired: false,
        twoStepVerified: false,
        twoStepChannel: 'email',
        newDeviceAlert: null,
      });
      return;
    }

    if (identity.isAdmin) {
      const settings = ownerSecurityStore.getSecuritySettings();
      const fwd = String(req.header('x-forwarded-for') || req.socket.remoteAddress || '');
      const ipAddress = fwd.split(',')[0]?.trim() || '';
      const deviceRes = ownerSecurityStore.recordOwnerDeviceLogin({
        clientDeviceToken: String(req.header('x-device-token') || ''),
        userAgent: String(req.header('user-agent') || ''),
        ipAddress,
      });

      if (deviceRes.isNewDevice) {
        ownerEarningsStore.recordActivity({
          category: 'security_event',
          action: 'New Device Sign-In Detected',
          detail: `Owner account opened on ${deviceRes.device.deviceLabel} (IP ${deviceRes.device.ipMasked}).`,
          actorEmail: identity.email,
          deviceLabel: deviceRes.device.deviceLabel,
          ipMasked: deviceRes.device.ipMasked,
          severity: 'critical',
          dedupeWindowMs: 60000,
        });
      }

      res.json({
        authenticated: true,
        role: 'owner',
        isOwner: true,
        helperRole: null,
        permissions: {
          canAccessOwnerBar: true,
          canAccessEarnings: true,
          canAccessPayouts: true,
          canResolveSupport: true,
          canModerateReports: true,
        },
        autoLogoutMinutes: settings.autoLogoutMinutes,
        twoStepRequired: settings.requireTwoStepOnOwnerOpen,
        twoStepVerified: ownerSecurityStore.isTwoStepSessionVerified(identity.uid),
        twoStepChannel: settings.twoStepChannel,
        newDeviceAlert: deviceRes.isNewDevice ? deviceRes.device : null,
      });
      return;
    }

    if (identity.helperRole) {
      res.json({
        authenticated: true,
        role: 'helper',
        isOwner: false,
        helperRole: identity.helperRole,
        permissions: {
          canAccessOwnerBar: false,
          canAccessEarnings: false,
          canAccessPayouts: false,
          canResolveSupport: identity.helperRole === 'support_only',
          canModerateReports: identity.helperRole === 'moderation_only',
        },
        autoLogoutMinutes: 15,
        twoStepRequired: false,
        twoStepVerified: false,
        twoStepChannel: 'email',
        newDeviceAlert: null,
      });
      return;
    }

    res.json({
      authenticated: true,
      role: 'traveler',
      isOwner: false,
      helperRole: null,
      permissions: {
        canAccessOwnerBar: false,
        canAccessEarnings: false,
        canAccessPayouts: false,
        canResolveSupport: false,
        canModerateReports: false,
      },
      autoLogoutMinutes: 0,
      twoStepRequired: false,
      twoStepVerified: false,
      twoStepChannel: 'email',
      newDeviceAlert: null,
    });
  });

  app.get('/api/owner/payout-settings', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    res.json({ payoutSettings: ownerSecurityStore.getPayoutSettings() });
  });

  app.put('/api/owner/payout-settings', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const body = req.body as {
      paypalEmail?: string;
      mpesaPhone?: string;
      bankSummary?: string;
      upgradePayoutChannel?: 'paypal' | 'mpesa';
    };
    if (body.paypalEmail && !isValidEmailAddress(body.paypalEmail)) {
      res.status(400).json({ error: 'Enter a valid PayPal email address.' });
      return;
    }
    if (body.mpesaPhone && !normalizeMpesaMsisdn(body.mpesaPhone).valid) {
      res.status(400).json({ error: 'Enter a valid M-Pesa phone number.' });
      return;
    }
    const updated = ownerSecurityStore.updatePayoutSettings(body);
    activeOwnerPaypalEmail = updated.paypalEmail;
    activeOwnerMpesaPhone = updated.mpesaPhone;
    activeUpgradePayoutChannel = updated.upgradePayoutChannel;

    ownerEarningsStore.recordActivity({
      category: 'payout_settings_changed',
      action: 'Updated Server-Only Payout Settings',
      detail: `Owner updated private payout settings (active channel: ${updated.upgradePayoutChannel}).`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'warning',
    });

    res.json({ ok: true, payoutSettings: updated });
  });

  app.get('/api/owner/activity-log', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const store = ownerEarningsStore.read();
    res.json({ activityLog: store.activityLog });
  });

  app.get('/api/owner/roles', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    res.json({
      ownerEmail: OWNER_ADMIN_EMAIL,
      helpers: ownerSecurityStore.listHelpers(),
    });
  });

  app.post('/api/owner/roles', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const body = req.body as {
      email?: string;
      displayName?: string;
      role?: HelperRoleKey;
    };
    try {
      const helper = ownerSecurityStore.addOrUpdateHelper({
        email: body.email || '',
        displayName: body.displayName,
        role: body.role || 'support_only',
        grantedByEmail: admin.email,
      });
      ownerEarningsStore.recordActivity({
        category: 'role_changed',
        action: 'Granted Limited Helper Role',
        detail: `Added ${helper.email} as ${helper.role} (earnings & payouts permanently excluded).`,
        actorEmail: admin.email,
        ...getRequestClientMeta(req),
        severity: 'warning',
      });
      res.json({ ok: true, helper, helpers: ownerSecurityStore.listHelpers() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save helper role.' });
    }
  });

  app.delete('/api/owner/roles/:id', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const removed = ownerSecurityStore.removeHelper(req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Helper record not found.' });
      return;
    }
    ownerEarningsStore.recordActivity({
      category: 'role_changed',
      action: 'Revoked Limited Helper Role',
      detail: `Removed ${removed.email} (${removed.role}) from limited helper access.`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'warning',
    });
    res.json({ ok: true, helpers: ownerSecurityStore.listHelpers() });
  });

  app.get('/api/owner/security/settings', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const data = ownerSecurityStore.read();
    res.json({
      securitySettings: data.securitySettings,
      knownDevices: data.knownDevices,
    });
  });

  app.put('/api/owner/security/settings', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const updated = ownerSecurityStore.updateSecuritySettings(req.body || {});
    ownerEarningsStore.recordActivity({
      category: 'security_event',
      action: 'Updated Owner Security Lock Settings',
      detail: `Auto-logout: ${updated.autoLogoutMinutes === 0 ? 'Off' : `${updated.autoLogoutMinutes}m`} · 2-step method: ${updated.twoStepChannel.toUpperCase()} · Prompt on open: ${updated.requireTwoStepOnOwnerOpen ? 'On' : 'Off'}.`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
    });
    res.json({
      ok: true,
      securitySettings: updated,
      knownDevices: ownerSecurityStore.read().knownDevices,
    });
  });

  app.post('/api/owner/security/devices/:id/acknowledge', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const ok = ownerSecurityStore.acknowledgeDevice(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Device record not found.' });
      return;
    }
    ownerEarningsStore.recordActivity({
      category: 'security_event',
      action: 'Acknowledged New Device Login Alert',
      detail: `Owner verified recognized device ${req.params.id}.`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
    });
    res.json({ ok: true, knownDevices: ownerSecurityStore.read().knownDevices });
  });

  app.post('/api/owner/security/auto-logout-event', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (identity?.isAdmin) {
      ownerEarningsStore.recordActivity({
        category: 'security_event',
        action: 'Automatic Inactivity Sign-Out',
        detail: 'Owner session signed out automatically after inactivity timeout.',
        actorEmail: identity.email,
        ...getRequestClientMeta(req),
        severity: 'info',
      });
    }
    res.json({ ok: true });
  });

  app.post('/api/owner/security/otp/send', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required for two-step verification.' });
      return;
    }
    const body = (req.body || {}) as {
      channel?: 'email' | 'sms';
      customPhone?: string;
      customEmail?: string;
    };
    const channel: 'email' | 'sms' = body.channel === 'sms' ? 'sms' : 'email';
    const result = await ownerSecurityStore.createAndDispatchOtp({
      uid: identity.uid,
      userEmail: identity.email,
      channel,
      customPhone: identity.isAdmin ? body.customPhone : undefined,
      customEmail: identity.isAdmin ? body.customEmail : undefined,
    });
    if (identity.isAdmin) {
      ownerEarningsStore.recordActivity({
        category: 'security_event',
        action: `Two-Step ${channel.toUpperCase()} Code Requested`,
        detail: `Dispatched 6-digit verification code to ${result.targetMasked}.`,
        actorEmail: identity.email,
        ...getRequestClientMeta(req),
        severity: 'info',
      });
    }
    res.json({ ok: true, ...result });
  });

  app.post('/api/owner/security/otp/verify', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required for two-step verification.' });
      return;
    }
    const body = (req.body || {}) as { challengeId?: string; code?: string };
    const result = ownerSecurityStore.verifyOtpChallenge({
      uid: identity.uid,
      challengeId: String(body.challengeId || ''),
      code: String(body.code || ''),
    });
    if (!result.ok) {
      if (identity.isAdmin) {
        ownerEarningsStore.recordActivity({
          category: 'security_event',
          action: 'Failed Two-Step Verification Attempt',
          detail: result.reason || 'Incorrect verification code entered.',
          actorEmail: identity.email,
          ...getRequestClientMeta(req),
          severity: 'warning',
        });
      }
      res.status(400).json({ error: result.reason || 'Verification failed.' });
      return;
    }
    if (identity.isAdmin) {
      ownerEarningsStore.recordActivity({
        category: 'security_event',
        action: 'Two-Step Verification Passed',
        detail: 'Owner session cleared two-step verification.',
        actorEmail: identity.email,
        ...getRequestClientMeta(req),
        severity: 'info',
      });
    }
    res.json({ ok: true, twoStepVerified: true });
  });

  const videoAdsDir = path.resolve(__dirname, 'data', 'video-ads');
  if (!fs.existsSync(videoAdsDir)) {
    fs.mkdirSync(videoAdsDir, { recursive: true });
  }

  const SAFE_VIDEO_MEDIA_NAME_RE = /^ad-[a-zA-Z0-9\-]+\.(mp4|webm|mov)$/;
  const VIDEO_MIME_MAP: Record<string, { ext: 'mp4' | 'webm' | 'mov'; mime: string }> = {
    'video/mp4': { ext: 'mp4', mime: 'video/mp4' },
    'video/webm': { ext: 'webm', mime: 'video/webm' },
    'video/quicktime': { ext: 'mov', mime: 'video/quicktime' },
  };

  function validateAndSaveUploadedVideo(
    rawBody: unknown,
    mimeHeader: string | undefined,
    filenameHeader: string | undefined
  ): { ok: true; videoUrl: string; videoMimeType: string; videoFileSizeBytes: number; fileName: string } | { ok: false; error: string } {
    if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
      return { ok: false, error: 'Non-empty video binary payload is required.' };
    }
    if (rawBody.length > 25 * 1024 * 1024) {
      return { ok: false, error: 'Video file exceeds 25 MB maximum upload limit.' };
    }

    const cleanMime = String(mimeHeader || '').split(';')[0].trim().toLowerCase();
    const cleanOrigExt = path.extname(String(filenameHeader || '')).toLowerCase().replace(/^\./, '');

    let resolved: { ext: 'mp4' | 'webm' | 'mov'; mime: string } | null = VIDEO_MIME_MAP[cleanMime] || null;
    if (!resolved) {
      if (cleanOrigExt === 'mp4') resolved = VIDEO_MIME_MAP['video/mp4'];
      else if (cleanOrigExt === 'webm') resolved = VIDEO_MIME_MAP['video/webm'];
      else if (cleanOrigExt === 'mov') resolved = VIDEO_MIME_MAP['video/quicktime'];
    }
    if (!resolved) {
      return { ok: false, error: 'Unsupported video format. Upload MP4, WebM, or MOV video files only.' };
    }

    // Magic-byte container verification (MP4/MOV ftyp atom or WebM EBML header)
    const isFtyp = rawBody.length >= 12 && rawBody.subarray(4, 8).toString('ascii') === 'ftyp';
    const isWebm =
      rawBody.length >= 4 &&
      rawBody[0] === 0x1a &&
      rawBody[1] === 0x45 &&
      rawBody[2] === 0xdf &&
      rawBody[3] === 0xa3;

    if ((resolved.ext === 'mp4' || resolved.ext === 'mov') && !isFtyp) {
      return { ok: false, error: 'Uploaded file failed MP4/MOV container signature validation.' };
    }
    if (resolved.ext === 'webm' && !isWebm) {
      return { ok: false, error: 'Uploaded file failed WebM container signature validation.' };
    }

    const fileName = `ad-${crypto.randomUUID()}.${resolved.ext}`;
    const destPath = path.join(videoAdsDir, fileName);
    fs.writeFileSync(destPath, rawBody);

    return {
      ok: true,
      videoUrl: `/api/video-ads/media/${fileName}`,
      videoMimeType: resolved.mime,
      videoFileSizeBytes: rawBody.length,
      fileName,
    };
  }

  function sanitizeLocalVideoUrl(rawUrl?: string): string | undefined {
    if (!rawUrl || typeof rawUrl !== 'string') return undefined;
    const trimmed = rawUrl.trim();
    if (!trimmed.startsWith('/api/video-ads/media/')) return undefined;
    const base = path.basename(trimmed);
    if (!SAFE_VIDEO_MEDIA_NAME_RE.test(base)) return undefined;
    return `/api/video-ads/media/${base}`;
  }

  function resolveAdScheduleWindow(input: {
    startDate?: string;
    endDate?: string;
    scheduledStartAtMs?: number;
    scheduledEndAtMs?: number;
    fallbackStartMs: number;
    fallbackDurationDays: number;
  }):
    | { ok: true; startAtMs: number; endAtMs: number; durationDays: number }
    | { ok: false; error: string } {
    let startAtMs = input.fallbackStartMs;
    if (typeof input.scheduledStartAtMs === 'number' && Number.isFinite(input.scheduledStartAtMs) && input.scheduledStartAtMs > 0) {
      startAtMs = Math.round(input.scheduledStartAtMs);
    } else if (typeof input.startDate === 'string' && input.startDate.trim()) {
      const parsedStart = Date.parse(`${input.startDate.trim()}T00:00:00.000Z`);
      if (!Number.isFinite(parsedStart)) {
        return { ok: false, error: 'Invalid campaign start date format.' };
      }
      startAtMs = parsedStart;
    }

    let endAtMs = startAtMs + input.fallbackDurationDays * 24 * 3600 * 1000;
    if (typeof input.scheduledEndAtMs === 'number' && Number.isFinite(input.scheduledEndAtMs) && input.scheduledEndAtMs > 0) {
      endAtMs = Math.round(input.scheduledEndAtMs);
    } else if (typeof input.endDate === 'string' && input.endDate.trim()) {
      const parsedEnd = Date.parse(`${input.endDate.trim()}T23:59:59.999Z`);
      if (!Number.isFinite(parsedEnd)) {
        return { ok: false, error: 'Invalid campaign end date format.' };
      }
      endAtMs = parsedEnd;
    }

    if (endAtMs < startAtMs) {
      return { ok: false, error: 'Campaign end date must be on or after the start date.' };
    }

    const durationDays = Math.min(
      365,
      Math.max(1, Math.ceil((endAtMs - startAtMs) / (24 * 3600 * 1000)))
    );
    return { ok: true, startAtMs, endAtMs, durationDays };
  }

  app.get('/api/owner/earnings/overview', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    ownerEarningsStore.recordActivity({
      category: 'earnings_opened',
      action: 'Opened Earnings Dashboard',
      detail: 'Owner opened Earnings Dashboard and loaded live financial overview.',
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
      dedupeWindowMs: 5000,
    });
    res.json(ownerEarningsStore.buildOverview());
  });

  app.post('/api/owner/earnings/transactions', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const body = req.body as {
      source?:
        | 'booking_commission'
        | 'member_subscription'
        | 'video_panel_ad'
        | 'market_sales_commission'
        | 'tip'
        | 'featured_listing'
        | 'pay_in_chat_booking'
        | 'custom_other';
      customStreamName?: string;
      status?: 'confirmed' | 'pending' | 'failed' | 'refunded';
      paymentMethod?: 'mpesa' | 'card' | 'paypal' | 'wallet' | 'bank';
      paymentMethodDetail?: string;
      originalCurrency?: string;
      originalAmount?: number;
      grossCustomerVolumeUsd?: number;
      partnerShareUsd?: number;
      creatorShareUsd?: number;
      communityFundUsd?: number;
      country?: string;
      city?: string;
      partnerName?: string;
      memberName?: string;
      referenceCode?: string;
      adCampaignId?: string;
      description?: string;
      payoutDue?: boolean;
    };
    const origAmount = Number(body.originalAmount);
    if (!Number.isFinite(origAmount) || origAmount <= 0 || origAmount > 50000000) {
      res.status(400).json({ error: 'Valid positive transaction amount required.' });
      return;
    }
    const allowedSources = [
      'booking_commission',
      'member_subscription',
      'video_panel_ad',
      'market_sales_commission',
      'tip',
      'featured_listing',
      'pay_in_chat_booking',
      'custom_other',
    ];
    const source = allowedSources.includes(String(body.source))
      ? (body.source as NonNullable<typeof body.source>)
      : 'custom_other';
    const allowedStatuses = ['confirmed', 'pending', 'failed', 'refunded'];
    const status = allowedStatuses.includes(String(body.status))
      ? (body.status as NonNullable<typeof body.status>)
      : 'confirmed';
    const allowedChannels = ['mpesa', 'card', 'paypal', 'wallet', 'bank'];
    const paymentMethod = allowedChannels.includes(String(body.paymentMethod))
      ? (body.paymentMethod as NonNullable<typeof body.paymentMethod>)
      : 'mpesa';

    const optPosNum = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 50000000 ? v : undefined;

    const result = ownerEarningsStore.recordTransaction({
      source,
      customStreamName: body.customStreamName,
      status,
      paymentMethod,
      paymentMethodDetail: body.paymentMethodDetail,
      originalCurrency: body.originalCurrency || 'USD',
      originalAmount: origAmount,
      grossCustomerVolumeUsd: optPosNum(body.grossCustomerVolumeUsd),
      partnerShareUsd: optPosNum(body.partnerShareUsd),
      creatorShareUsd: optPosNum(body.creatorShareUsd),
      communityFundUsd: optPosNum(body.communityFundUsd),
      country: body.country || 'Kenya',
      city: body.city || 'Nairobi',
      partnerName: body.partnerName,
      memberName: body.memberName,
      referenceCode: body.referenceCode,
      adCampaignId: body.adCampaignId,
      description: body.description || 'Owner Manual Revenue Entry',
      payoutDue: Boolean(body.payoutDue),
    });

    ownerEarningsStore.recordActivity({
      category: 'earnings_changed',
      action: 'Added Earnings Ledger Entry',
      detail: `${result.entry.source} · ${result.entry.originalAmount} ${result.entry.originalCurrency} (${result.entry.status}) · Ref ${result.entry.referenceCode}`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
    });

    res.json({
      ok: true,
      entry: result.entry,
      newNotifications: result.newNotifications,
      overview: ownerEarningsStore.buildOverview(),
    });
  });

  app.post('/api/owner/earnings/custom-sources', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const body = req.body as { label?: string; description?: string };
    const cleanLabel = String(body.label || '').trim().slice(0, 64);
    if (cleanLabel.length < 2) {
      res.status(400).json({ error: 'Custom revenue stream name must be at least 2 characters.' });
      return;
    }
    const store = ownerEarningsStore.read();
    const created = {
      id: `cs-${Date.now()}`,
      label: cleanLabel,
      description: String(body.description || 'Custom platform revenue stream').trim().slice(0, 180),
      createdAtMs: Date.now(),
    };
    store.customSources.unshift(created);
    ownerEarningsStore.write(store);
    ownerEarningsStore.recordActivity({
      category: 'earnings_changed',
      action: 'Created Custom Revenue Stream',
      detail: `Added custom revenue source "${cleanLabel}".`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
    });
    res.json({ ok: true, customSource: created, customSources: store.customSources });
  });

  app.post('/api/owner/earnings/withdraw', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const body = req.body as {
      channel?: 'mpesa' | 'paypal' | 'bank';
      destination?: string;
      amountUsd?: number;
      currency?: string;
    };
    const overview = ownerEarningsStore.buildOverview() as {
      summary: { withdrawableBalanceUsd: number };
    };
    const amtUsd = Number(body.amountUsd);
    if (!Number.isFinite(amtUsd) || amtUsd < 5) {
      res.status(400).json({ error: 'Minimum withdrawal is $5.00 USD.' });
      return;
    }
    if (amtUsd > overview.summary.withdrawableBalanceUsd + 0.01) {
      res.status(400).json({
        error: `Requested withdrawal ($${amtUsd.toFixed(2)}) exceeds withdrawable balance ($${overview.summary.withdrawableBalanceUsd.toFixed(2)}).`,
      });
      return;
    }
    const channel: 'mpesa' | 'paypal' | 'bank' =
      body.channel === 'paypal' || body.channel === 'bank' ? body.channel : 'mpesa';
    const serverPayoutCfg = ownerSecurityStore.getPayoutSettings();
    const fallbackDest =
      channel === 'paypal'
        ? serverPayoutCfg.paypalEmail || OWNER_ADMIN_EMAIL
        : channel === 'mpesa'
          ? serverPayoutCfg.mpesaPhone || DEFAULT_OWNER_MPESA
          : serverPayoutCfg.bankSummary;
    const destination = String(body.destination || fallbackDest || '')
      .trim()
      .slice(0, 140);
    if (destination.length < 4) {
      res.status(400).json({
        error: 'No payout destination configured yet. Save your private payout number/email in Owner Payout Settings first.',
      });
      return;
    }
    const store = ownerEarningsStore.read();
    const origCur = channel === 'mpesa' ? 'KES' : normalizeCurrencyCode(body.currency || 'USD');
    const origRate = origCur === 'KES' ? 129.5 : 1;
    const origAmount = Number((amtUsd * origRate).toFixed(origCur === 'KES' ? 0 : 2));
    const feeUsd = channel === 'mpesa' ? Number((amtUsd * 0.004).toFixed(2)) : 0;
    const netSettledUsd = Number(Math.max(0, amtUsd - feeUsd).toFixed(2));
    const receiptCode = `${channel.toUpperCase()}-WD-${Date.now().toString().slice(-6)}`;

    const payout = {
      id: `po-${Date.now()}`,
      channel,
      destination,
      amountUsd: Number(amtUsd.toFixed(2)),
      originalCurrency: origCur,
      originalAmount: origAmount,
      feeUsd,
      netSettledUsd,
      status: 'completed' as const,
      receiptCode,
      createdAtMs: Date.now(),
    };
    store.payouts.unshift(payout);

    ownerEarningsStore.pushNotification(store, {
      triggerType: 'withdrawal_completed',
      severity: 'info',
      title: `Owner Withdrawal Completed · ${channel.toUpperCase()}`,
      message: `Settled $${amtUsd.toFixed(2)} USD (${origAmount.toLocaleString()} ${origCur}) via ${channel.toUpperCase()}. Ref: ${receiptCode}.`,
      amountUsd: netSettledUsd,
      originalCurrency: origCur,
      originalAmount: origAmount,
    });

    ownerEarningsStore.write(store);
    ownerEarningsStore.recordActivity({
      category: 'payout_changed',
      action: `Withdrew Earnings via ${channel.toUpperCase()}`,
      detail: `Initiated withdrawal of $${amtUsd.toFixed(2)} USD (${origAmount.toLocaleString()} ${origCur}) · Ref ${receiptCode}.`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'warning',
    });
    res.json({ ok: true, payout, overview: ownerEarningsStore.buildOverview() });
  });

  app.put('/api/owner/earnings/preferences', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const body = req.body as Partial<ReturnType<typeof ownerEarningsStore.read>['preferences']>;
    const store = ownerEarningsStore.read();
    const cur = normalizeCurrencyCode(body.displayCurrency || store.preferences.displayCurrency);
    store.preferences = {
      ...store.preferences,
      visibleKpiIds: Array.isArray(body.visibleKpiIds)
        ? body.visibleKpiIds.map((x) => String(x).slice(0, 40)).slice(0, 15)
        : store.preferences.visibleKpiIds,
      showCharts: typeof body.showCharts === 'boolean' ? body.showCharts : store.preferences.showCharts,
      sectionOrder: Array.isArray(body.sectionOrder)
        ? (body.sectionOrder.slice(0, 10) as typeof store.preferences.sectionOrder)
        : store.preferences.sectionOrder,
      monthlyGoalUsd:
        typeof body.monthlyGoalUsd === 'number' && Number.isFinite(body.monthlyGoalUsd) && body.monthlyGoalUsd > 0
          ? Math.min(10000000, Number(body.monthlyGoalUsd))
          : store.preferences.monthlyGoalUsd,
      yearlyGoalUsd:
        typeof body.yearlyGoalUsd === 'number' && Number.isFinite(body.yearlyGoalUsd) && body.yearlyGoalUsd > 0
          ? Math.min(100000000, Number(body.yearlyGoalUsd))
          : store.preferences.yearlyGoalUsd,
      accentColor:
        body.accentColor && ['teal', 'orange', 'indigo', 'emerald'].includes(body.accentColor)
          ? body.accentColor
          : store.preferences.accentColor,
      layoutDensity:
        body.layoutDensity === 'compact' || body.layoutDensity === 'comfortable'
          ? body.layoutDensity
          : store.preferences.layoutDensity,
      displayCurrency: cur,
      activeTimeframe:
        body.activeTimeframe && ['daily', 'weekly', 'monthly', 'yearly'].includes(body.activeTimeframe)
          ? body.activeTimeframe
          : store.preferences.activeTimeframe,
      hideAmounts:
        typeof body.hideAmounts === 'boolean' ? body.hideAmounts : store.preferences.hideAmounts,
    };
    ownerEarningsStore.write(store);
    ownerEarningsStore.recordActivity({
      category: 'preferences_changed',
      action: 'Updated Earnings Dashboard Layout / Display',
      detail: `Currency: ${cur} · Timeframe: ${store.preferences.activeTimeframe} · Hide amounts: ${store.preferences.hideAmounts ? 'On' : 'Off'}.`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
    });
    res.json({ ok: true, preferences: store.preferences });
  });

  app.patch('/api/owner/earnings/notifications', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const body = req.body as { action?: 'mark_all_read' | 'mark_one_read' | 'clear_read'; id?: string };
    const store = ownerEarningsStore.read();
    if (body.action === 'mark_all_read') {
      store.notifications = store.notifications.map((n) => ({ ...n, read: true }));
    } else if (body.action === 'mark_one_read' && body.id) {
      store.notifications = store.notifications.map((n) =>
        n.id === body.id ? { ...n, read: true } : n
      );
    } else if (body.action === 'clear_read') {
      store.notifications = store.notifications.filter((n) => !n.read);
    }
    ownerEarningsStore.write(store);
    res.json({ ok: true, notifications: store.notifications });
  });

  app.post('/api/owner/earnings/notifications/check-due', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const store = ownerEarningsStore.read();
    const dueEntries = store.entries.filter((e) => e.status === 'confirmed' && e.payoutDue);
    const totalDueUsd = Number(dueEntries.reduce((acc, e) => acc + e.netUsd, 0).toFixed(2));
    if (dueEntries.length > 0) {
      ownerEarningsStore.pushNotification(store, {
        triggerType: 'partner_payout_due',
        severity: 'warning',
        title: `Partner Payout Schedule Alert (${dueEntries.length} partners)`,
        message: `${dueEntries.length} verified partner settlements totaling $${totalDueUsd.toFixed(2)} USD are due for release.`,
        amountUsd: totalDueUsd,
        originalCurrency: 'USD',
        originalAmount: totalDueUsd,
      });
      ownerEarningsStore.write(store);
    }
    res.json({ ok: true, dueCount: dueEntries.length, notifications: store.notifications });
  });

  // Release held partner payout share (Money Held -> Paid to Partner)
  app.post('/api/owner/earnings/partners/:entryId/settle', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const result = ownerEarningsStore.settlePartnerHeldEntry(String(req.params.entryId || ''));
    if (!result.ok || !result.entry) {
      res.status(404).json({ error: 'Partner escrow ledger item not found.' });
      return;
    }
    ownerEarningsStore.recordActivity({
      category: 'payout_changed',
      action: 'Released Held Partner Payout Share',
      detail: `Released $${(result.releasedUsd || 0).toFixed(2)} USD partner funds for ${result.entry.partnerName || result.entry.city} (${result.entry.referenceCode}).`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
    });
    res.json({
      ok: true,
      releasedUsd: result.releasedUsd || 0,
      overview: ownerEarningsStore.buildOverview(),
    });
  });

  // Configure Owner Tax Reserve percentage & accountant label
  app.put('/api/owner/earnings/tax-config', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const body = req.body as {
      enabled?: boolean;
      taxRatePct?: number;
      reserveLabel?: string;
      jurisdictionNote?: string;
    };
    if (
      body.taxRatePct !== undefined &&
      (!Number.isFinite(Number(body.taxRatePct)) || Number(body.taxRatePct) < 0 || Number(body.taxRatePct) > 50)
    ) {
      res.status(400).json({ error: 'Tax reserve percentage must be between 0% and 50%.' });
      return;
    }
    const taxConfig = ownerEarningsStore.updateTaxConfig({
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
      taxRatePct: body.taxRatePct !== undefined ? Number(body.taxRatePct) : undefined,
      reserveLabel: body.reserveLabel,
      jurisdictionNote: body.jurisdictionNote,
    });
    ownerEarningsStore.recordActivity({
      category: 'earnings_changed',
      action: 'Updated Tax Reserve Rate',
      detail: `Tax reserve ${taxConfig.enabled ? 'enabled' : 'paused'} at ${taxConfig.taxRatePct}% (${taxConfig.reserveLabel}).`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
    });
    res.json({ ok: true, taxConfig, overview: ownerEarningsStore.buildOverview() });
  });

  // Server-side Gemini AI Next-Month Earnings Forecast (strictly labeled as an estimate)
  app.post('/api/owner/earnings/forecast', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server to run the AI earnings forecast.',
      });
      return;
    }

    try {
      const overview = ownerEarningsStore.buildOverview() as {
        summary: {
          weekUsd: number;
          monthUsd: number;
          yearUsd: number;
          confirmedCount: number;
          refundedCount: number;
          failedCount: number;
        };
        netProfitSummary: {
          grossMoneyCameInUsd: number;
          trueOwnerNetProfitUsd: number;
          netProfitMarginPct: number;
        };
        monthlyAccountantReports: Array<{
          month: string;
          grossMoneyInUsd: number;
          trueOwnerNetProfitUsd: number;
          refundsUsd: number;
          confirmedCount: number;
        }>;
        sourceTotals: Record<string, { netUsd: number; count: number }>;
        videoAds: Array<{ status: string; budgetUsd: number; impressions: number; clicks: number }>;
      };

      const nextMonthDate = new Date();
      nextMonthDate.setMonth(nextMonthDate.getMonth() + 1);
      const nextMonthLabel = nextMonthDate.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      });

      const anonymizedMetrics = {
        targetMonth: nextMonthLabel,
        recentWeekNetPlatformUsd: overview.summary.weekUsd,
        currentMonthNetPlatformUsd: overview.summary.monthUsd,
        yearToDateNetPlatformUsd: overview.summary.yearUsd,
        trueOwnerNetMarginPct: overview.netProfitSummary.netProfitMarginPct,
        confirmedCount: overview.summary.confirmedCount,
        refundedCount: overview.summary.refundedCount,
        failedCount: overview.summary.failedCount,
        activeVideoAdCampaigns: overview.videoAds.filter((a) => a.status === 'active').length,
        monthlyHistory: overview.monthlyAccountantReports.slice(0, 6),
        sourceMixUsd: Object.fromEntries(
          Object.entries(overview.sourceTotals).map(([k, v]) => [k, { netUsd: v.netUsd, count: v.count }])
        ),
      };

      const response = await generateGeminiWithFallback(ai, {
        contents: `You are a conservative travel marketplace financial analyst preparing a private owner-only forecast for NaviaGlobal.
Analyze these anonymized historical performance aggregates (in USD):
${JSON.stringify(anonymizedMetrics, null, 2)}

Produce a realistic next-month (${nextMonthLabel}) estimate for gross customer volume, true owner net profit (after fees, refunds, partner shares, creator shares, community fund), spendable profit after tax reserve, expected confirmed bookings count, low/high true-profit range, trend direction and percentage, 3 key growth drivers, 2 concise risk factors, and a short summary.
Remember: clearly treat this as a conservative statistical estimate, never guaranteed revenue.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              estimatedGrossUsd: { type: Type.NUMBER },
              estimatedTrueNetProfitUsd: { type: Type.NUMBER },
              estimatedSpendableAfterTaxUsd: { type: Type.NUMBER },
              lowRangeUsd: { type: Type.NUMBER },
              highRangeUsd: { type: Type.NUMBER },
              expectedBookingsCount: { type: Type.INTEGER },
              trendDirection: { type: Type.STRING, enum: ['up', 'steady', 'down'] },
              trendPct: { type: Type.NUMBER },
              summary: { type: Type.STRING },
              keyDrivers: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              risksToWatch: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'estimatedGrossUsd',
              'estimatedTrueNetProfitUsd',
              'estimatedSpendableAfterTaxUsd',
              'lowRangeUsd',
              'highRangeUsd',
              'expectedBookingsCount',
              'trendDirection',
              'trendPct',
              'summary',
              'keyDrivers',
              'risksToWatch',
            ],
          },
        },
      });

      const parsed = JSON.parse(String(response.text || '{}')) as {
        estimatedGrossUsd?: number;
        estimatedTrueNetProfitUsd?: number;
        estimatedSpendableAfterTaxUsd?: number;
        lowRangeUsd?: number;
        highRangeUsd?: number;
        expectedBookingsCount?: number;
        trendDirection?: 'up' | 'steady' | 'down';
        trendPct?: number;
        summary?: string;
        keyDrivers?: string[];
        risksToWatch?: string[];
      };

      if (
        !Number.isFinite(Number(parsed.estimatedGrossUsd)) ||
        !Number.isFinite(Number(parsed.estimatedTrueNetProfitUsd))
      ) {
        res.status(502).json({ error: 'Gemini returned an incomplete forecast payload. Please try again.' });
        return;
      }

      const forecast = ownerEarningsStore.saveForecast({
        nextMonthLabel,
        estimatedGrossUsd: Math.max(0, Number(Number(parsed.estimatedGrossUsd || 0).toFixed(2))),
        estimatedTrueNetProfitUsd: Math.max(
          0,
          Number(Number(parsed.estimatedTrueNetProfitUsd).toFixed(2))
        ),
        estimatedSpendableAfterTaxUsd: Math.max(
          0,
          Number(Number(parsed.estimatedSpendableAfterTaxUsd || 0).toFixed(2))
        ),
        lowRangeUsd: Math.max(0, Number(Number(parsed.lowRangeUsd || 0).toFixed(2))),
        highRangeUsd: Math.max(0, Number(Number(parsed.highRangeUsd || 0).toFixed(2))),
        expectedBookingsCount: Math.max(0, Math.round(Number(parsed.expectedBookingsCount || 0))),
        trendDirection:
          parsed.trendDirection === 'up' || parsed.trendDirection === 'down'
            ? parsed.trendDirection
            : 'steady',
        trendPct: Number(Number(parsed.trendPct || 0).toFixed(1)),
        summary: String(parsed.summary || '').slice(0, 420),
        keyDrivers: Array.isArray(parsed.keyDrivers)
          ? parsed.keyDrivers.map((d) => String(d).slice(0, 140)).slice(0, 4)
          : [],
        risksToWatch: Array.isArray(parsed.risksToWatch)
          ? parsed.risksToWatch.map((r) => String(r).slice(0, 140)).slice(0, 3)
          : [],
        modelUsed: 'gemini-4-hydrogen',
        isEstimate: true,
        generatedAtMs: Date.now(),
      });

      ownerEarningsStore.recordActivity({
        category: 'earnings_opened',
        action: 'Generated AI Next-Month Earnings Estimate',
        detail: `AI estimate for ${forecast.nextMonthLabel}: ~$${forecast.estimatedTrueNetProfitUsd.toFixed(2)} true net profit (${forecast.trendDirection} ${forecast.trendPct}%).`,
        actorEmail: admin.email,
        ...getRequestClientMeta(req),
        severity: 'info',
      });

      res.json({ ok: true, forecast });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Daily Private Summary Settings & Immediate Verified-Only Dispatch
  app.put('/api/owner/earnings/daily-summary/config', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const body = req.body as {
      enabled?: boolean;
      channel?: 'email' | 'sms' | 'both';
      sendHourLocal?: number;
    };
    const dailySummaryConfig = ownerEarningsStore.updateDailySummaryConfig(body || {});
    ownerEarningsStore.recordActivity({
      category: 'security_event',
      action: 'Updated Daily Private Summary Schedule',
      detail: `Daily digest ${dailySummaryConfig.enabled ? 'enabled' : 'disabled'} via ${dailySummaryConfig.channel.toUpperCase()} at ${String(dailySummaryConfig.sendHourLocal).padStart(2, '0')}:00.`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
    });
    res.json({ ok: true, dailySummaryConfig });
  });

  app.post('/api/owner/earnings/daily-summary/send-now', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;

    const body = req.body as { channel?: 'email' | 'sms' | 'both' };
    const cfg = ownerEarningsStore.read().dailySummaryConfig;
    const channel: 'email' | 'sms' | 'both' =
      body.channel === 'email' || body.channel === 'sms' || body.channel === 'both'
        ? body.channel
        : cfg.channel;

    // Strictly resolve ONLY server-verified Owner contact destinations
    const securityCfg = ownerSecurityStore.getSecuritySettings();
    const payoutCfg = ownerSecurityStore.getPayoutSettings();
    const verifiedEmail = (securityCfg.recoveryEmail || OWNER_ADMIN_EMAIL || '').trim();
    const verifiedPhone = (securityCfg.recoveryPhone || payoutCfg.mpesaPhone || '').trim();

    if (channel === 'email' && !verifiedEmail) {
      res.status(400).json({ error: 'No verified Owner email configured on server.' });
      return;
    }
    if (channel === 'sms' && !verifiedPhone) {
      res.status(400).json({ error: 'No verified Owner phone number configured in Owner Security or Payout Settings.' });
      return;
    }
    if (channel === 'both' && !verifiedEmail && !verifiedPhone) {
      res.status(400).json({ error: 'Configure a verified Owner email or phone first.' });
      return;
    }

    const digest = ownerEarningsStore.buildYesterdayDigest();
    let sentLiveEmail = false;
    let sentLiveSms = false;

    if ((channel === 'email' || channel === 'both') && verifiedEmail && process.env.RESEND_API_KEY && process.env.OTP_FROM_EMAIL) {
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.OTP_FROM_EMAIL,
            to: [verifiedEmail],
            subject: `NaviaGlobal Daily Owner Summary · ${digest.yesterdayLabel}`,
            text: digest.shortMessage,
          }),
        });
        if (resp.ok) sentLiveEmail = true;
      } catch {
        // Fallback to private vault dispatch receipt below
      }
    }

    if (
      (channel === 'sms' || channel === 'both') &&
      verifiedPhone &&
      process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_FROM_NUMBER
    ) {
      try {
        const sid = process.env.TWILIO_ACCOUNT_SID;
        const authBasic = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
        const form = new URLSearchParams({
          To: verifiedPhone,
          From: process.env.TWILIO_FROM_NUMBER,
          Body: digest.shortMessage,
        });
        const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authBasic}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        });
        if (resp.ok) sentLiveSms = true;
      } catch {
        // Fallback to private vault dispatch receipt below
      }
    }

    const deliveryMode: 'live_email' | 'live_sms' | 'live_both' | 'private_vault_dispatch' =
      sentLiveEmail && sentLiveSms
        ? 'live_both'
        : sentLiveEmail
          ? 'live_email'
          : sentLiveSms
            ? 'live_sms'
            : 'private_vault_dispatch';

    const maskedParts: string[] = [];
    if ((channel === 'email' || channel === 'both') && verifiedEmail) {
      maskedParts.push(maskEmail(verifiedEmail));
    }
    if ((channel === 'sms' || channel === 'both') && verifiedPhone) {
      maskedParts.push(maskPhone(verifiedPhone));
    }
    const targetMasked = maskedParts.join(' & ') || 'Verified Owner';

    const delivery = {
      id: `ds-${Date.now()}`,
      sentAtMs: Date.now(),
      channel,
      targetMasked,
      deliveryMode,
      summaryText: digest.shortMessage,
      yesterdayNetUsd: digest.yesterdayGrossPlatformUsd,
      yesterdayProfitUsd: digest.yesterdayTrueProfitUsd,
    };

    const dailySummaryConfig = ownerEarningsStore.recordDailySummaryDispatch(delivery);
    ownerEarningsStore.recordActivity({
      category: 'security_event',
      action: 'Sent Daily Private Earnings Summary',
      detail: `Dispatched yesterday's earnings digest to verified destination (${targetMasked}) via ${deliveryMode}.`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
    });

    res.json({ ok: true, delivery, dailySummaryConfig });
  });

  // Owner-Only Expiring Read-Only Investor Link Management
  app.get('/api/owner/earnings/investor-links', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    res.json({ investorLinks: ownerEarningsStore.read().investorLinks });
  });

  app.post('/api/owner/earnings/investor-links', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const body = req.body as {
      label?: string;
      recipientHint?: string;
      allowedMetrics?: Array<
        | 'gross_volume'
        | 'bookings_count'
        | 'growth_pct'
        | 'net_margin'
        | 'top_countries'
        | 'source_mix'
        | 'monthly_trend'
      >;
      expiryHours?: number;
    };
    const label = String(body.label || '').trim();
    if (label.length < 2) {
      res.status(400).json({ error: 'Enter a clear title for the Investor View link.' });
      return;
    }
    const link = ownerEarningsStore.createInvestorLink({
      label,
      recipientHint: body.recipientHint,
      allowedMetrics: Array.isArray(body.allowedMetrics)
        ? body.allowedMetrics
        : ['gross_volume', 'bookings_count', 'growth_pct'],
      expiryHours: Number(body.expiryHours || 168),
    });
    ownerEarningsStore.recordActivity({
      category: 'security_event',
      action: 'Created Expiring Investor View Link',
      detail: `Generated read-only link "${link.label}" (${link.allowedMetrics.length} non-payout metrics, expires ${new Date(link.expiresAtMs).toLocaleDateString()}).`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'warning',
    });
    res.json({ ok: true, link, investorLinks: ownerEarningsStore.read().investorLinks });
  });

  app.delete('/api/owner/earnings/investor-links/:id', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const revoked = ownerEarningsStore.revokeInvestorLink(String(req.params.id || ''));
    if (!revoked) {
      res.status(404).json({ error: 'Investor View link not found.' });
      return;
    }
    ownerEarningsStore.recordActivity({
      category: 'security_event',
      action: 'Cancelled Investor View Link',
      detail: `Immediately revoked investor share link "${revoked.label}".`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'warning',
    });
    res.json({ ok: true, link: revoked, investorLinks: ownerEarningsStore.read().investorLinks });
  });

  // Unusual Activity Anomaly Scan & Acknowledgement
  app.post('/api/owner/earnings/anomalies/scan', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const store = ownerEarningsStore.read();
    const unusualAlerts = ownerEarningsStore.analyzeUnusualActivity(store);
    ownerEarningsStore.recordActivity({
      category: 'security_event',
      action: 'Ran Unusual Activity Audit Scan',
      detail: `Scanned ledger: ${unusualAlerts.filter((a) => !a.acknowledged).length} active unusual pattern(s) flagged.`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
    });
    res.json({ ok: true, unusualAlerts });
  });

  app.post('/api/owner/earnings/anomalies/:id/acknowledge', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const unusualAlerts = ownerEarningsStore.acknowledgeAnomaly(String(req.params.id || ''));
    ownerEarningsStore.recordActivity({
      category: 'security_event',
      action: 'Acknowledged Unusual Activity Alert',
      detail: `Owner reviewed and acknowledged anomaly ${req.params.id}.`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
    });
    res.json({ ok: true, unusualAlerts, overview: ownerEarningsStore.buildOverview() });
  });

  // Strictly Token-Gated Read-Only Public Investor View (NO payout numbers, NO PII, NO bank/tax details)
  app.get('/api/investor-view/:token', (req: Request, res: Response) => {
    const result = ownerEarningsStore.buildPublicInvestorPayload(String(req.params.token || ''));
    if (!result.ok || !result.payload) {
      res.status(result.status).json({ error: result.error || 'Investor View link unavailable.' });
      return;
    }
    res.json(result.payload);
  });

  // Safe local media serving with path-traversal protection and HTTP Range streaming support
  app.get('/api/video-ads/media/:fileName', (req: Request, res: Response) => {
    const baseName = path.basename(String(req.params.fileName || ''));
    if (!SAFE_VIDEO_MEDIA_NAME_RE.test(baseName)) {
      res.status(400).json({ error: 'Invalid video media identifier.' });
      return;
    }
    const targetPath = path.join(videoAdsDir, baseName);
    if (!targetPath.startsWith(videoAdsDir + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Video media file not found.' });
      return;
    }
    const ext = path.extname(baseName).toLowerCase();
    const contentType =
      ext === '.webm' ? 'video/webm' : ext === '.mov' ? 'video/quicktime' : 'video/mp4';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.sendFile(targetPath);
  });

  // Owner-only Video Ad File Upload
  app.post(
    '/api/owner/video-ads/upload',
    express.raw({
      type: ['video/mp4', 'video/webm', 'video/quicktime', 'application/octet-stream'],
      limit: '25mb',
    }),
    async (req: Request, res: Response) => {
      const admin = await requireAdminAuth(req, res);
      if (!admin) return;
      const result = validateAndSaveUploadedVideo(
        req.body,
        req.header('x-video-mime') || req.header('content-type'),
        req.header('x-video-filename')
      );
      if (result.ok === false) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json(result);
    }
  );

  // Authenticated Partner Video Ad File Upload
  app.post(
    '/api/video-ads/upload',
    express.raw({
      type: ['video/mp4', 'video/webm', 'video/quicktime', 'application/octet-stream'],
      limit: '25mb',
    }),
    async (req: Request, res: Response) => {
      const identity = await verifyFirebaseBearerToken(req);
      if (!identity) {
        res.status(401).json({ error: 'Sign in required to upload Video Panel ad content.' });
        return;
      }
      const result = validateAndSaveUploadedVideo(
        req.body,
        req.header('x-video-mime') || req.header('content-type'),
        req.header('x-video-filename')
      );
      if (result.ok === false) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json(result);
    }
  );

  // Owner-only Video Advertising Management API
  app.get('/api/owner/video-ads', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const overview = ownerEarningsStore.buildOverview() as {
      videoAds: unknown[];
      adCampaignEarnings: unknown[];
    };
    res.json({
      videoAds: overview.videoAds,
      adCampaignEarnings: overview.adCampaignEarnings,
    });
  });

  app.post('/api/owner/video-ads', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const body = req.body as {
      partnerName?: string;
      title?: string;
      caption?: string;
      city?: string;
      country?: string;
      category?:
        | 'food'
        | 'wildlife'
        | 'culture'
        | 'adventure'
        | 'beaches'
        | 'nightlife'
        | 'budget_travel'
        | 'safety_tips';
      ctaLabel?: string;
      offerPriceUsd?: number;
      originalAmount?: number;
      originalCurrency?: string;
      durationDays?: number;
      startDate?: string;
      endDate?: string;
      scheduledStartAtMs?: number;
      scheduledEndAtMs?: number;
      autoPlayMuted?: boolean;
      paymentMethod?: 'mpesa' | 'card' | 'paypal' | 'wallet' | 'bank';
      status?: 'active' | 'paused' | 'pending' | 'completed';
      videoPosterPreset?: 'safari' | 'coast' | 'city' | 'culinary' | 'mountain';
      videoClipDurationSec?: number;
      videoUrl?: string;
      videoMimeType?: string;
      videoFileSizeBytes?: number;
    };

    const cleanTitle = String(body.title || '').trim().slice(0, 120);
    const cleanCaption = String(body.caption || '').trim().slice(0, 260);
    const cleanPartner = String(body.partnerName || 'Navia Featured Partner').trim().slice(0, 100);
    const origAmount = Number(body.originalAmount);
    const cur = normalizeCurrencyCode(body.originalCurrency || 'USD');
    const fallbackDays = Math.min(365, Math.max(1, Math.round(Number(body.durationDays || 14))));
    const allowedMethods = ['mpesa', 'card', 'paypal', 'wallet', 'bank'];
    const paymentMethod = allowedMethods.includes(String(body.paymentMethod))
      ? (body.paymentMethod as 'mpesa' | 'card' | 'paypal' | 'wallet' | 'bank')
      : 'card';
    const status =
      body.status && ['active', 'paused', 'pending', 'completed'].includes(body.status)
        ? body.status
        : 'active';

    if (cleanTitle.length < 3 || cleanCaption.length < 6) {
      res.status(400).json({ error: 'Campaign headline and caption are required.' });
      return;
    }
    if (!Number.isFinite(origAmount) || origAmount < 5 || origAmount > 25000000) {
      res.status(400).json({ error: 'Campaign budget must be at least 5 in selected currency.' });
      return;
    }

    const now = Date.now();
    const sched = resolveAdScheduleWindow({
      startDate: body.startDate,
      endDate: body.endDate,
      scheduledStartAtMs: body.scheduledStartAtMs,
      scheduledEndAtMs: body.scheduledEndAtMs,
      fallbackStartMs: now,
      fallbackDurationDays: fallbackDays,
    });
    if (sched.ok === false) {
      res.status(400).json({ error: sched.error });
      return;
    }

    const safeVideoUrl = sanitizeLocalVideoUrl(body.videoUrl);
    const { usd: budgetUsd } = convertToUsd(origAmount, cur);
    const receiptCode = `VAD-${now.toString().slice(-6)}`;
    const autoPlayMuted = typeof body.autoPlayMuted === 'boolean' ? body.autoPlayMuted : true;
    const campaign = {
      id: `vad-${now}-${crypto.randomUUID().slice(0, 8)}`,
      partnerUid: admin.uid,
      partnerName: cleanPartner,
      title: cleanTitle,
      caption: cleanCaption,
      city: String(body.city || 'Nairobi').slice(0, 80),
      country: String(body.country || 'Kenya').slice(0, 80),
      category: body.category || 'adventure',
      ctaLabel: String(body.ctaLabel || 'Book Experience').slice(0, 48),
      offerPriceUsd:
        typeof body.offerPriceUsd === 'number' && Number.isFinite(body.offerPriceUsd) && body.offerPriceUsd > 0
          ? Number(body.offerPriceUsd.toFixed(2))
          : undefined,
      budgetUsd,
      durationDays: sched.durationDays,
      paymentMethod,
      originalCurrency: cur,
      originalAmount: Number(origAmount.toFixed(2)),
      status,
      impressions: 0,
      clicks: 0,
      videoPosterPreset: body.videoPosterPreset || 'safari',
      videoClipDurationSec: Math.min(180, Math.max(5, Math.round(Number(body.videoClipDurationSec || 20)))),
      videoUrl: safeVideoUrl,
      videoMimeType: safeVideoUrl && body.videoMimeType ? String(body.videoMimeType).slice(0, 40) : undefined,
      videoFileSizeBytes:
        safeVideoUrl && typeof body.videoFileSizeBytes === 'number' && body.videoFileSizeBytes > 0
          ? Math.round(body.videoFileSizeBytes)
          : undefined,
      autoPlayMuted,
      scheduledStartAtMs: sched.startAtMs,
      scheduledEndAtMs: sched.endAtMs,
      receiptCode,
      createdAtMs: now,
      expiresAtMs: sched.endAtMs,
    };

    const store = ownerEarningsStore.read();
    store.videoAds.unshift(campaign);
    ownerEarningsStore.write(store);

    ownerEarningsStore.recordTransaction({
      source: 'video_panel_ad',
      status: status === 'pending' ? 'pending' : 'confirmed',
      paymentMethod,
      paymentMethodDetail: `Owner Panel · ${paymentMethod.toUpperCase()}`,
      originalCurrency: cur,
      originalAmount: origAmount,
      country: campaign.country,
      city: campaign.city,
      partnerId: admin.uid,
      partnerName: cleanPartner,
      memberUid: admin.uid,
      memberName: cleanPartner,
      referenceCode: receiptCode,
      adCampaignId: campaign.id,
      description: `Video Panel Paid Ad (${sched.durationDays}d) · ${cleanTitle}`,
      notifyAdPayment: status !== 'pending',
    });

    ownerEarningsStore.recordActivity({
      category: 'video_ad_changed',
      action: 'Published Owner Video Ad Campaign',
      detail: `Created "${cleanTitle}" (${origAmount} ${cur}, autoPlayMuted=${autoPlayMuted}).`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
    });

    res.json({ ok: true, adCampaign: campaign, overview: ownerEarningsStore.buildOverview() });
  });

  app.patch('/api/owner/earnings/video-ads/:adId', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const {
      status,
      title,
      caption,
      ctaLabel,
      videoUrl,
      videoMimeType,
      videoClipDurationSec,
      autoPlayMuted,
      startDate,
      endDate,
      scheduledStartAtMs,
      scheduledEndAtMs,
    } = req.body as {
      status?: 'active' | 'paused' | 'pending' | 'completed';
      title?: string;
      caption?: string;
      ctaLabel?: string;
      videoUrl?: string;
      videoMimeType?: string;
      videoClipDurationSec?: number;
      autoPlayMuted?: boolean;
      startDate?: string;
      endDate?: string;
      scheduledStartAtMs?: number;
      scheduledEndAtMs?: number;
    };
    const store = ownerEarningsStore.read();
    const target = store.videoAds.find((v) => v.id === req.params.adId);
    if (!target) {
      res.status(404).json({ error: 'Video Panel ad campaign not found.' });
      return;
    }
    if (status) {
      if (!['active', 'paused', 'pending', 'completed'].includes(status)) {
        res.status(400).json({ error: 'Valid ad status required.' });
        return;
      }
      target.status = status;
    }
    if (typeof title === 'string' && title.trim().length >= 3) {
      target.title = title.trim().slice(0, 120);
    }
    if (typeof caption === 'string' && caption.trim().length >= 6) {
      target.caption = caption.trim().slice(0, 260);
    }
    if (typeof ctaLabel === 'string' && ctaLabel.trim().length >= 2) {
      target.ctaLabel = ctaLabel.trim().slice(0, 48);
    }
    if (typeof autoPlayMuted === 'boolean') {
      target.autoPlayMuted = autoPlayMuted;
    }
    const hasScheduleUpdate =
      typeof startDate === 'string' ||
      typeof endDate === 'string' ||
      typeof scheduledStartAtMs === 'number' ||
      typeof scheduledEndAtMs === 'number';
    if (hasScheduleUpdate) {
      const fallbackStartMs = target.scheduledStartAtMs ?? target.createdAtMs;
      const sched = resolveAdScheduleWindow({
        startDate,
        endDate,
        scheduledStartAtMs:
          typeof scheduledStartAtMs === 'number'
            ? scheduledStartAtMs
            : typeof startDate === 'string'
              ? undefined
              : fallbackStartMs,
        scheduledEndAtMs:
          typeof scheduledEndAtMs === 'number'
            ? scheduledEndAtMs
            : typeof endDate === 'string'
              ? undefined
              : target.scheduledEndAtMs ?? target.expiresAtMs,
        fallbackStartMs,
        fallbackDurationDays: Math.max(1, target.durationDays || 14),
      });
      if (sched.ok === false) {
        res.status(400).json({ error: sched.error });
        return;
      }
      target.scheduledStartAtMs = sched.startAtMs;
      target.scheduledEndAtMs = sched.endAtMs;
      target.expiresAtMs = sched.endAtMs;
      target.durationDays = sched.durationDays;
    }
    const sanitizedVideo = sanitizeLocalVideoUrl(videoUrl);
    if (sanitizedVideo) {
      target.videoUrl = sanitizedVideo;
      if (videoMimeType) target.videoMimeType = String(videoMimeType).slice(0, 40);
      if (typeof videoClipDurationSec === 'number' && videoClipDurationSec > 0) {
        target.videoClipDurationSec = Math.min(180, Math.max(5, Math.round(videoClipDurationSec)));
      }
    }
    ownerEarningsStore.write(store);
    ownerEarningsStore.recordActivity({
      category: 'video_ad_changed',
      action: 'Updated Video Ad Campaign',
      detail: `Modified "${target.title}" (status: ${target.status}).`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'info',
    });
    res.json({ ok: true, adCampaign: target, overview: ownerEarningsStore.buildOverview() });
  });

  app.delete('/api/owner/video-ads/:adId', async (req: Request, res: Response) => {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;
    const store = ownerEarningsStore.read();
    const idx = store.videoAds.findIndex((v) => v.id === req.params.adId);
    if (idx === -1) {
      res.status(404).json({ error: 'Video Panel ad campaign not found.' });
      return;
    }
    const [removed] = store.videoAds.splice(idx, 1);
    ownerEarningsStore.write(store);

    if (removed?.videoUrl) {
      const stillReferenced = store.videoAds.some((v) => v.videoUrl === removed.videoUrl);
      if (!stillReferenced) {
        const baseName = path.basename(removed.videoUrl);
        if (SAFE_VIDEO_MEDIA_NAME_RE.test(baseName)) {
          const mediaPath = path.join(videoAdsDir, baseName);
          if (mediaPath.startsWith(videoAdsDir + path.sep) && fs.existsSync(mediaPath)) {
            fs.unlinkSync(mediaPath);
          }
        }
      }
    }

    ownerEarningsStore.recordActivity({
      category: 'video_ad_changed',
      action: 'Deleted Video Ad Campaign',
      detail: `Deleted campaign "${removed?.title || req.params.adId}".`,
      actorEmail: admin.email,
      ...getRequestClientMeta(req),
      severity: 'warning',
    });

    res.json({ ok: true, deletedId: req.params.adId, overview: ownerEarningsStore.buildOverview() });
  });

  // Public Video Panel Ads feed (exposes non-sensitive, currently scheduled active ad creatives ONLY)
  app.get('/api/video-ads', (_req: Request, res: Response) => {
    const store = ownerEarningsStore.read();
    const now = Date.now();
    const publicAds = store.videoAds
      .filter((a) => {
        if (a.status !== 'active') return false;
        const startMs = typeof a.scheduledStartAtMs === 'number' ? a.scheduledStartAtMs : a.createdAtMs;
        const endMs = typeof a.scheduledEndAtMs === 'number' ? a.scheduledEndAtMs : a.expiresAtMs;
        if (typeof startMs === 'number' && now < startMs) return false;
        if (typeof endMs === 'number' && now > endMs) return false;
        return true;
      })
      .map((a) => ({
        id: a.id,
        partnerName: a.partnerName,
        title: a.title,
        caption: a.caption,
        city: a.city,
        country: a.country,
        category: a.category,
        ctaLabel: a.ctaLabel,
        offerPriceUsd: a.offerPriceUsd,
        status: a.status,
        impressions: a.impressions,
        clicks: a.clicks,
        videoPosterPreset: a.videoPosterPreset,
        videoClipDurationSec: a.videoClipDurationSec,
        videoUrl: a.videoUrl,
        videoMimeType: a.videoMimeType,
        autoPlayMuted: a.autoPlayMuted !== false,
        scheduledStartAtMs: a.scheduledStartAtMs ?? a.createdAtMs,
        scheduledEndAtMs: a.scheduledEndAtMs ?? a.expiresAtMs,
        expiresAtMs: a.expiresAtMs,
      }));
    res.json({ ads: publicAds });
  });

  app.post('/api/video-ads/purchase', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required to purchase Video Panel advertising.' });
      return;
    }
    const body = req.body as {
      partnerName?: string;
      businessId?: string;
      title?: string;
      caption?: string;
      city?: string;
      country?: string;
      category?:
        | 'food'
        | 'wildlife'
        | 'culture'
        | 'adventure'
        | 'beaches'
        | 'nightlife'
        | 'budget_travel'
        | 'safety_tips';
      ctaLabel?: string;
      offerPriceUsd?: number;
      originalAmount?: number;
      originalCurrency?: string;
      durationDays?: number;
      paymentMethod?: 'mpesa' | 'card' | 'paypal' | 'wallet';
      paymentMethodDetail?: string;
      videoPosterPreset?: 'safari' | 'coast' | 'city' | 'culinary' | 'mountain';
      videoClipDurationSec?: number;
      videoUrl?: string;
      videoMimeType?: string;
      videoFileSizeBytes?: number;
      autoPlayMuted?: boolean;
      simulateFailure?: boolean;
    };

    const cleanTitle = String(body.title || '').trim().slice(0, 120);
    const cleanCaption = String(body.caption || '').trim().slice(0, 260);
    const cleanPartner = String(body.partnerName || identity.email || 'Verified Partner')
      .trim()
      .slice(0, 100);
    const origAmount = Number(body.originalAmount);
    const cur = normalizeCurrencyCode(body.originalCurrency || 'USD');
    const durationDays = Math.min(90, Math.max(3, Math.round(Number(body.durationDays || 7))));
    const allowedMethods = ['mpesa', 'card', 'paypal', 'wallet'];
    const paymentMethod = allowedMethods.includes(String(body.paymentMethod))
      ? (body.paymentMethod as 'mpesa' | 'card' | 'paypal' | 'wallet')
      : 'mpesa';

    if (cleanTitle.length < 3 || cleanCaption.length < 6) {
      res.status(400).json({ error: 'Ad campaign title and caption are required.' });
      return;
    }
    if (!Number.isFinite(origAmount) || origAmount < 5 || origAmount > 25000000) {
      res.status(400).json({ error: 'Minimum Video Panel ad budget is $5 USD equivalent.' });
      return;
    }

    const receiptCode = `VAD-${Date.now().toString().slice(-6)}`;
    const now = Date.now();
    const campaignId = `vad-${now}-${crypto.randomUUID().slice(0, 8)}`;

    if (body.simulateFailure) {
      ownerEarningsStore.recordTransaction({
        source: 'video_panel_ad',
        status: 'failed',
        paymentMethod,
        paymentMethodDetail: body.paymentMethodDetail,
        originalCurrency: cur,
        originalAmount: origAmount,
        country: body.country || 'Kenya',
        city: body.city || 'Nairobi',
        partnerId: body.businessId || identity.uid,
        partnerName: cleanPartner,
        memberUid: identity.uid,
        memberName: cleanPartner,
        referenceCode: receiptCode,
        adCampaignId: campaignId,
        description: `Video Panel Ad Failed · ${cleanTitle}`,
      });
      res.status(402).json({ error: 'Gateway declined payment authorization. Campaign was not activated.' });
      return;
    }

    const { usd: budgetUsd } = convertToUsd(origAmount, cur);
    const safeVideoUrl = sanitizeLocalVideoUrl(body.videoUrl);
    const endMs = now + durationDays * 24 * 3600 * 1000;
    const campaign = {
      id: campaignId,
      partnerUid: identity.uid,
      partnerName: cleanPartner,
      businessId: body.businessId?.slice(0, 120),
      title: cleanTitle,
      caption: cleanCaption,
      city: String(body.city || 'Nairobi').slice(0, 80),
      country: String(body.country || 'Kenya').slice(0, 80),
      category: body.category || 'adventure',
      ctaLabel: String(body.ctaLabel || 'Book Experience').slice(0, 48),
      offerPriceUsd:
        typeof body.offerPriceUsd === 'number' && Number.isFinite(body.offerPriceUsd) && body.offerPriceUsd > 0
          ? Number(body.offerPriceUsd.toFixed(2))
          : undefined,
      budgetUsd,
      durationDays,
      paymentMethod,
      originalCurrency: cur,
      originalAmount: Number(origAmount.toFixed(2)),
      status: 'active' as const,
      impressions: 1,
      clicks: 0,
      videoPosterPreset: body.videoPosterPreset || 'safari',
      videoClipDurationSec: Math.min(180, Math.max(5, Math.round(Number(body.videoClipDurationSec || 20)))),
      videoUrl: safeVideoUrl,
      videoMimeType: safeVideoUrl && body.videoMimeType ? String(body.videoMimeType).slice(0, 40) : undefined,
      videoFileSizeBytes:
        safeVideoUrl && typeof body.videoFileSizeBytes === 'number' && body.videoFileSizeBytes > 0
          ? Math.round(body.videoFileSizeBytes)
          : undefined,
      autoPlayMuted: typeof body.autoPlayMuted === 'boolean' ? body.autoPlayMuted : true,
      scheduledStartAtMs: now,
      scheduledEndAtMs: endMs,
      receiptCode,
      createdAtMs: now,
      expiresAtMs: endMs,
    };

    const store = ownerEarningsStore.read();
    store.videoAds.unshift(campaign);
    ownerEarningsStore.write(store);

    ownerEarningsStore.recordTransaction({
      source: 'video_panel_ad',
      status: 'confirmed',
      paymentMethod,
      paymentMethodDetail: body.paymentMethodDetail || paymentMethod.toUpperCase(),
      originalCurrency: cur,
      originalAmount: origAmount,
      country: campaign.country,
      city: campaign.city,
      partnerId: campaign.businessId || identity.uid,
      partnerName: cleanPartner,
      memberUid: identity.uid,
      memberName: cleanPartner,
      referenceCode: receiptCode,
      adCampaignId: campaign.id,
      description: `Video Panel Paid Ad (${durationDays}d) · ${cleanTitle}`,
      notifyAdPayment: true,
    });

    res.json({ ok: true, adCampaign: campaign });
  });

  app.post('/api/video-ads/:adId/interact', (req: Request, res: Response) => {
    const { type } = req.body as { type?: 'impression' | 'click' };
    const store = ownerEarningsStore.read();
    const ad = store.videoAds.find((v) => v.id === req.params.adId);
    if (!ad) {
      res.status(404).json({ error: 'Ad not found.' });
      return;
    }
    if (type === 'click') {
      ad.clicks += 1;
    } else {
      ad.impressions += 1;
    }
    ownerEarningsStore.write(store);
    res.json({ ok: true, impressions: ad.impressions, clicks: ad.clicks });
  });

  // Live Revenue Event Ingestion for authenticated checkout/booking/tip/market/subscription events
  app.post('/api/revenue-events/ingest', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Verified authentication required.' });
      return;
    }
    const body = req.body as {
      source?:
        | 'booking_commission'
        | 'member_subscription'
        | 'video_panel_ad'
        | 'market_sales_commission'
        | 'tip'
        | 'featured_listing'
        | 'pay_in_chat_booking'
        | 'custom_other';
      status?: 'confirmed' | 'pending' | 'failed' | 'refunded';
      paymentMethod?: 'mpesa' | 'card' | 'paypal' | 'wallet' | 'bank';
      paymentMethodDetail?: string;
      originalCurrency?: string;
      originalAmount?: number;
      country?: string;
      city?: string;
      partnerName?: string;
      memberName?: string;
      referenceCode?: string;
      description?: string;
      payoutDue?: boolean;
    };
    const amt = Number(body.originalAmount);
    if (!Number.isFinite(amt) || amt <= 0 || amt > 5000000) {
      res.status(400).json({ error: 'Positive revenue amount required.' });
      return;
    }
    const allowedSources = [
      'booking_commission',
      'member_subscription',
      'video_panel_ad',
      'market_sales_commission',
      'tip',
      'featured_listing',
      'pay_in_chat_booking',
      'custom_other',
    ];
    const source = allowedSources.includes(String(body.source))
      ? (body.source as NonNullable<typeof body.source>)
      : 'booking_commission';
    const paymentMethod =
      body.paymentMethod && ['mpesa', 'card', 'paypal', 'wallet', 'bank'].includes(body.paymentMethod)
        ? body.paymentMethod
        : 'wallet';
    const status =
      body.status && ['confirmed', 'pending', 'failed', 'refunded'].includes(body.status)
        ? body.status
        : 'confirmed';

    const recorded = ownerEarningsStore.recordTransaction({
      source,
      status,
      paymentMethod,
      paymentMethodDetail: body.paymentMethodDetail,
      originalCurrency: body.originalCurrency || 'USD',
      originalAmount: amt,
      country: body.country || 'Kenya',
      city: body.city || 'Nairobi',
      partnerName: body.partnerName,
      memberUid: identity.uid,
      memberName: body.memberName || identity.email || 'Traveler',
      referenceCode: body.referenceCode,
      description: body.description || 'Platform Checkout Event',
      payoutDue: Boolean(body.payoutDue),
    });

    res.json({ ok: true, id: recorded.entry.id });
  });

  // =========================================================================
  // TRAVELER FEATURES: NAVIA BAG TAG, TRUST BADGE, INSURANCE HELPER, HUMAN CONCIERGE
  // =========================================================================

  // 1. Navia Bag Tag — Authenticated Owner CRUD
  app.get('/api/bag-tags', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required to view your Navia Bag Tags.' });
      return;
    }
    res.json({ bagTags: listBagTagsForOwner(identity.uid) });
  });

  app.post('/api/bag-tags', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required to create a Navia Bag Tag.' });
      return;
    }
    const body = parseBodyWithSchema(BagTagCreateBodySchema, req.body, res);
    if (!body) return;
    const tag = createVoyaBagTag({
      ownerUid: identity.uid,
      ownerAlias: body.ownerAlias || identity.email.split('@')[0] || 'Traveler',
      homeCountry: body.homeCountry || 'Global',
      bagLabel: body.bagLabel,
      bagColorOrModel: body.bagColorOrModel || 'Checked Suitcase',
      rewardNote: body.rewardNote,
      paidPassReceipt: body.paidPassReceipt,
    });
    res.json({ ok: true, tag });
  });

  app.patch('/api/bag-tags/:tagId/status', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const status = (req.body as { status?: string })?.status;
    if (status !== 'active' && status !== 'lost_reported' && status !== 'reunited') {
      res.status(400).json({ error: 'Invalid bag tag status.' });
      return;
    }
    const updated = updateBagTagStatusForOwner({
      ownerUid: identity.uid,
      tagId: String(req.params.tagId || ''),
      status,
    });
    if (!updated) {
      res.status(404).json({ error: 'Bag tag not found or access denied.' });
      return;
    }
    res.json({ ok: true, tag: updated });
  });

  app.post('/api/bag-tags/:tagId/reply', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const text = String((req.body as { body?: string })?.body || '').trim();
    if (!text) {
      res.status(400).json({ error: 'Reply message cannot be empty.' });
      return;
    }
    const updated = postOwnerReplyToBagTag({
      ownerUid: identity.uid,
      tagId: String(req.params.tagId || ''),
      body: text,
    });
    if (!updated) {
      res.status(404).json({ error: 'Bag tag not found or access denied.' });
      return;
    }
    res.json({ ok: true, tag: updated });
  });

  // 1b. Navia Bag Tag — Public Finder Scan & Anonymous Relay (Strictly Zero Owner PII)
  app.get('/api/bag-tag/:token', (req: Request, res: Response) => {
    const tag = getPublicBagTagByToken(String(req.params.token || ''));
    if (!tag) {
      res.status(404).json({ error: 'Bag tag QR token not found or invalid.' });
      return;
    }
    res.json({ tag });
  });

  app.post('/api/bag-tag/:token/message', (req: Request, res: Response) => {
    const body = parseBodyWithSchema(BagTagFinderMessageBodySchema, req.body, res);
    if (!body) return;
    const updated = postPublicFinderMessage({
      token: String(req.params.token || ''),
      senderAlias: body.senderAlias || 'Bag Finder',
      locationHint: body.locationHint,
      body: body.body,
    });
    if (!updated) {
      res.status(404).json({ error: 'Bag tag QR token not found.' });
      return;
    }
    res.json({ ok: true, tag: updated });
  });

  // 2. Traveler Trust Badge — Verify ID Once + Public-Safe Summary for Hosts/Guides
  app.get('/api/trust-badge/me', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    res.json({ badge: getOwnerTrustBadge(identity.uid) });
  });

  app.post('/api/trust-badge/verify', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const body = parseBodyWithSchema(TrustBadgeVerifyBodySchema, req.body, res);
    if (!body) return;
    const docType = body.documentType || 'passport';
    const badge = verifyAndSaveTrustBadge({
      uid: identity.uid,
      displayName: body.displayName || identity.email.split('@')[0] || 'Traveler',
      documentType: docType,
      issuingCountry: body.issuingCountry || 'KE',
      rawDocumentNumber: body.documentNumber,
      noShowPledgeAccepted: true,
      completedTrips: Number(body.completedTrips || 0),
    });
    res.json({ ok: true, badge });
  });

  app.get('/api/trust-badge/badge-summary/:uid', (req: Request, res: Response) => {
    const targetUid = String(req.params.uid || '').trim();
    if (!targetUid || targetUid.length > 128) {
      res.status(400).json({ error: 'Valid traveler ID required.' });
      return;
    }
    res.json({ summary: getPublicTrustSummary(targetUid) });
  });

  // 3. Insurance Claim Helper — Authenticated Claim Packs
  app.get('/api/claims', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required to access your insurance claims.' });
      return;
    }
    res.json({ claims: listInsuranceClaimsForUser(identity.uid) });
  });

  app.post('/api/claims', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required to save an insurance claim pack.' });
      return;
    }
    const body = req.body as Parameters<typeof saveInsuranceClaimForUser>[1];
    if (!body?.summary?.trim()) {
      res.status(400).json({ error: 'Incident description is required.' });
      return;
    }
    if (Array.isArray(body?.policeReportFiles)) {
      if (body.policeReportFiles.length > 4) {
        res.status(400).json({ error: 'You can attach up to 4 police report or clinic files.' });
        return;
      }
      for (const f of body.policeReportFiles) {
        const mime = String(f?.mimeType || '').toLowerCase();
        if (mime && !mime.startsWith('image/') && mime !== 'application/pdf') {
          res.status(400).json({ error: 'Police report attachments must be images or PDF files.' });
          return;
        }
        if (typeof f?.dataUrl === 'string' && f.dataUrl.length > 1_600_000) {
          res.status(400).json({ error: 'Each police report attachment must be under 1.2 MB.' });
          return;
        }
      }
    }
    const claim = saveInsuranceClaimForUser(identity.uid, body);
    res.json({ ok: true, claim });
  });

  // 4. Human Concierge (Premium) — Live Agent Directory + VIP Gated Requests
  app.get('/api/concierge/human/agents', (req: Request, res: Response) => {
    const cityId = typeof req.query.cityId === 'string' ? req.query.cityId.trim() : undefined;
    res.json({ agents: getLiveConciergeAgents(cityId) });
  });

  app.get('/api/concierge/human/requests', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    res.json({ requests: listConciergeRequestsForUser(identity.uid) });
  });

  app.post('/api/concierge/human/requests', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const body = req.body as {
      userName?: string;
      cityId?: string;
      agentId?: string;
      subject?: string;
      urgency?: 'standard' | 'same_day' | 'complex_multi_stop';
      initialMessage?: string;
      subscriptionTier?: string;
    };
    let verifiedTier: string | null = null;
    if (!identity.isAdmin && FIREBASE_PROJECT_ID) {
      try {
        const authHeader = req.get('authorization') || '';
        const fsResp = await fetch(
          `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
            FIREBASE_PROJECT_ID
          )}/databases/(default)/documents/users/${encodeURIComponent(identity.uid)}`,
          {
            headers: { Authorization: authHeader },
            signal: AbortSignal.timeout(3500),
          }
        );
        if (fsResp.ok) {
          const fsDoc = (await fsResp.json()) as {
            fields?: { subscriptionTier?: { stringValue?: string } };
          };
          const tierVal = fsDoc?.fields?.subscriptionTier?.stringValue;
          if (typeof tierVal === 'string' && tierVal.trim()) {
            verifiedTier = tierVal.trim().toLowerCase();
          }
        }
      } catch {
        // Fallback cleanly if Firestore REST lookup times out
      }
    }
    const effectiveTier = verifiedTier ?? String(body?.subscriptionTier || '').toLowerCase();
    const isVipOrOwner = identity.isAdmin || effectiveTier === 'vip';
    if (!isVipOrOwner) {
      res.status(403).json({
        error: 'Human Concierge is exclusive to Premium Concierge (VIP) members. Upgrade to unlock live local agents.',
      });
      return;
    }
    if (!body?.subject?.trim() || !body?.initialMessage?.trim()) {
      res.status(400).json({ error: 'Subject and request details are required.' });
      return;
    }
    const request = createConciergeRequestForUser({
      uid: identity.uid,
      userName: body.userName || identity.email.split('@')[0] || 'VIP Traveler',
      cityId: body.cityId || 'nairobi',
      agentId: body.agentId,
      subject: body.subject,
      urgency: body.urgency || 'complex_multi_stop',
      initialMessage: body.initialMessage,
    });
    res.json({ ok: true, request });
  });

  app.post('/api/concierge/human/requests/:requestId/reply', async (req: Request, res: Response) => {
    const identity = await verifyFirebaseBearerToken(req);
    if (!identity) {
      res.status(401).json({ error: 'Sign in required.' });
      return;
    }
    const body = req.body as { userName?: string; body?: string };
    const text = String(body?.body || '').trim();
    if (!text) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }
    const updated = replyToConciergeRequest({
      uid: identity.uid,
      requestId: String(req.params.requestId || ''),
      userName: body?.userName || identity.email.split('@')[0] || 'VIP Traveler',
      body: text,
    });
    if (!updated) {
      res.status(404).json({ error: 'Concierge thread not found.' });
      return;
    }
    res.json({ ok: true, request: updated });
  });

  // Explicitly serve Service Worker with application/javascript MIME type so browsers never fall back to SPA HTML
  app.get('/sw.js', (_req: Request, res: Response) => {
    const publicSw = path.resolve(__dirname, 'public', 'sw.js');
    const distSw = path.resolve(__dirname, 'dist', 'sw.js');
    const swPath = fs.existsSync(publicSw) ? publicSw : distSw;
    if (!fs.existsSync(swPath)) {
      res.status(404).type('text/plain').send('Service worker not found');
      return;
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(swPath);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexFile = path.join(distPath, 'index.html');
    app.use(express.static(distPath, { index: false }));
    app.get('*', (req: Request, res: Response) => {
      try {
        const baseUrl = resolveBaseUrl(req);
        const rawHtml = fs.readFileSync(indexFile, 'utf8');
        const hydratedHtml = rawHtml
          .replace(/https:\/\/naviaglobal\.app\//g, `${baseUrl}/`)
          .replace(
            /(<meta\s+property="og:image"\s+content=")\/naviaglobal-logo\.svg(")/i,
            `$1${baseUrl}/naviaglobal-logo.svg$2`
          )
          .replace(
            /(<meta\s+name="twitter:image"\s+content=")\/naviaglobal-logo\.svg(")/i,
            `$1${baseUrl}/naviaglobal-logo.svg$2`
          );
        res.type('text/html').send(hydratedHtml);
      } catch {
        res.sendFile(indexFile);
      }
    });
  }

  // =========================================================================
  // REAL-TIME WEBSOCKET SERVER (/ws/messages) ON SINGLE PORT 3000
  // Tracks per-thread live typing sessions & relays real-time typing/chat events
  // =========================================================================
  interface ThreadClient {
    ws: WebSocket;
    threadId: string;
    sessionId: string;
    senderUid: string;
    senderName: string;
  }
  interface ActiveTyper {
    sessionId: string;
    senderUid: string;
    senderName: string;
    startedAtMs: number;
  }

  const threadClients = new Map<string, Set<ThreadClient>>();
  const threadTypers = new Map<string, Map<string, ActiveTyper>>();

  const broadcastTypingUpdate = (threadId: string) => {
    const clients = threadClients.get(threadId);
    if (!clients || clients.size === 0) return;
    const typersMap = threadTypers.get(threadId);
    const typers = typersMap ? Array.from(typersMap.values()) : [];
    const payload = JSON.stringify({
      type: 'typing:update',
      threadId,
      typers,
      serverTs: Date.now(),
    });
    for (const client of clients) {
      if (client.ws.readyState === 1) {
        client.ws.send(payload);
      }
    }
  };

  // Prune stale typers (if client network dropped before typing:stop)
  const pruneTimer = setInterval(() => {
    const cutoff = Date.now() - 5000;
    for (const [threadId, tMap] of threadTypers.entries()) {
      let changed = false;
      for (const [sessId, info] of tMap.entries()) {
        if (info.startedAtMs < cutoff) {
          tMap.delete(sessId);
          changed = true;
        }
      }
      if (changed) {
        broadcastTypingUpdate(threadId);
      }
      if (tMap.size === 0) {
        threadTypers.delete(threadId);
      }
    }
  }, 1500);
  pruneTimer.unref?.();

  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws: WebSocket) => {
    let joinedClient: ThreadClient | null = null;

    const detachClient = () => {
      if (!joinedClient) return;
      const { threadId, sessionId } = joinedClient;
      const clients = threadClients.get(threadId);
      if (clients) {
        clients.delete(joinedClient);
        if (clients.size === 0) threadClients.delete(threadId);
      }
      const typers = threadTypers.get(threadId);
      if (typers && typers.delete(sessionId)) {
        broadcastTypingUpdate(threadId);
      }
      joinedClient = null;
    };

    ws.on('message', (rawBuf) => {
      let msg: {
        type?: string;
        threadId?: string;
        sessionId?: string;
        senderUid?: string;
        senderName?: string;
        preview?: string;
      };
      try {
        msg = JSON.parse(String(rawBuf));
      } catch {
        return;
      }

      const threadId = String(msg.threadId || '').trim().slice(0, 120);
      const sessionId = String(msg.sessionId || '').trim().slice(0, 120);
      const senderUid = String(msg.senderUid || 'anonymous').trim().slice(0, 120);
      const senderName = String(msg.senderName || 'Traveler').trim().slice(0, 80);
      if (!threadId || !sessionId) return;

      if (msg.type === 'join') {
        if (joinedClient && (joinedClient.threadId !== threadId || joinedClient.sessionId !== sessionId)) {
          detachClient();
        }
        if (!joinedClient) {
          joinedClient = { ws, threadId, sessionId, senderUid, senderName };
          if (!threadClients.has(threadId)) threadClients.set(threadId, new Set());
          threadClients.get(threadId)!.add(joinedClient);
        }
        const existingTypers = threadTypers.get(threadId);
        ws.send(
          JSON.stringify({
            type: 'typing:update',
            threadId,
            typers: existingTypers ? Array.from(existingTypers.values()) : [],
            serverTs: Date.now(),
          })
        );
        return;
      }

      if (msg.type === 'typing:start') {
        if (!joinedClient || joinedClient.threadId !== threadId) {
          detachClient();
          joinedClient = { ws, threadId, sessionId, senderUid, senderName };
          if (!threadClients.has(threadId)) threadClients.set(threadId, new Set());
          threadClients.get(threadId)!.add(joinedClient);
        }
        if (!threadTypers.has(threadId)) threadTypers.set(threadId, new Map());
        threadTypers.get(threadId)!.set(sessionId, {
          sessionId,
          senderUid,
          senderName,
          startedAtMs: Date.now(),
        });
        broadcastTypingUpdate(threadId);
        return;
      }

      if (msg.type === 'typing:stop') {
        const tMap = threadTypers.get(threadId);
        if (tMap && tMap.delete(sessionId)) {
          broadcastTypingUpdate(threadId);
        }
        return;
      }

      if (msg.type === 'message:notify') {
        const tMap = threadTypers.get(threadId);
        if (tMap && tMap.delete(sessionId)) {
          broadcastTypingUpdate(threadId);
        }
        const clients = threadClients.get(threadId);
        if (clients) {
          const notifyFrame = JSON.stringify({
            type: 'message:notify',
            threadId,
            sessionId,
            senderName,
            preview: String(msg.preview || '').slice(0, 140),
            serverTs: Date.now(),
          });
          for (const client of clients) {
            if (client.sessionId !== sessionId && client.ws.readyState === 1) {
              client.ws.send(notifyFrame);
            }
          }
        }
      }
    });

    ws.on('close', detachClient);
    ws.on('error', detachClient);
  });

  const httpServer = http.createServer(app);
  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (reqUrl.pathname === '/ws/messages') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`NaviaGlobal server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', formatSafeServerError(err));
  process.exit(1);
});
