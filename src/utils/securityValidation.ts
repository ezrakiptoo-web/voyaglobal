import { z } from 'zod';

const BASE36_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Generates a cryptographically strong unique identifier using Web Crypto.
 */
export function generateSecureId(prefix?: string): string {
  const uuid =
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
  return prefix ? `${prefix}_${uuid}` : uuid;
}

/**
 * Generates a short cryptographically random alphanumeric token (e.g. room or voucher codes).
 */
export function generateSecureToken(length = 6, alphabet = BASE36_ALPHABET): string {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.getRandomValues) {
    throw new Error('Cryptographically secure random generator is unavailable.');
  }
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

const URL_STRING_SCHEMA = z.string().trim().min(1).max(2048);

/**
 * Validates and sanitizes an HTTP/HTTPS URL, blocking dangerous schemes
 * such as javascript:, data:, vbscript:, or file:. Returns '#' if invalid.
 */
export function sanitizeHttpUrl(raw: unknown, fallback = '#'): string {
  const parsedStr = URL_STRING_SCHEMA.safeParse(raw);
  if (!parsedStr.success) return fallback;
  const candidate = parsedStr.data;
  if (/[\u0000-\u001F\u007F]/.test(candidate)) return fallback;

  try {
    const url = new URL(candidate);
    if (url.protocol === 'https:' || url.protocol === 'http:') {
      return url.toString();
    }
    return fallback;
  } catch {
    // Support bare domain inputs if explicitly http-normalized safely
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(candidate)) {
      try {
        const url = new URL(`https://${candidate}`);
        if (url.protocol === 'https:') return url.toString();
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

/**
 * Validates user-entered optional website URLs (used in Partner/Business forms).
 */
export function isValidSafeWebsiteUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  return sanitizeHttpUrl(trimmed, '') !== '';
}

/**
 * Sanitizes tel: links by allowing only valid dialing characters.
 */
export function sanitizeTelHref(raw: unknown): string {
  if (typeof raw !== 'string') return '#';
  const cleaned = raw.replace(/[^\d+*#-]/g, '').slice(0, 32);
  if (!cleaned || !/\d/.test(cleaned)) return '#';
  return `tel:${cleaned}`;
}

/**
 * Sanitizes sms: links while keeping body query parameter intact.
 */
export function sanitizeSmsHref(raw: unknown): string {
  const parsedStr = URL_STRING_SCHEMA.safeParse(raw);
  if (!parsedStr.success) return '#';
  try {
    const url = new URL(parsedStr.data);
    if (url.protocol !== 'sms:') return '#';
    return url.toString();
  } catch {
    return '#';
  }
}

/**
 * Sanitizes mailto: links safely.
 */
export function sanitizeMailtoHref(raw: unknown): string {
  const parsedStr = URL_STRING_SCHEMA.safeParse(raw);
  if (!parsedStr.success) return '#';
  try {
    const url = new URL(parsedStr.data);
    if (url.protocol !== 'mailto:') return '#';
    return url.toString();
  } catch {
    return '#';
  }
}

/**
 * Sanitizes otpauth:// links for authenticator app enrollment.
 */
export function sanitizeOtpAuthHref(raw: unknown): string {
  const parsedStr = URL_STRING_SCHEMA.safeParse(raw);
  if (!parsedStr.success) return '#';
  try {
    const url = new URL(parsedStr.data);
    if (url.protocol !== 'otpauth:') return '#';
    return url.toString();
  } catch {
    return '#';
  }
}

const TOKEN_TRIP_SHARE_SCHEMA = z.string().trim().regex(/^[A-Za-z0-9_-]{20,64}$/);
const TOKEN_INVESTOR_SCHEMA = z.string().trim().regex(/^[A-Za-z0-9_-]{20,80}$/);
const TOKEN_BAG_TAG_SCHEMA = z.string().trim().regex(/^[A-Za-z0-9_-]{12,64}$/);
const INVITE_CODE_SCHEMA = z.string().trim().regex(/^[A-Za-z0-9_-]{3,32}$/);
const REF_PARTNER_SCHEMA = z.string().trim().regex(/^[A-Za-z0-9._-]{2,80}$/);
const CALL_ROOM_SCHEMA = z.string().trim().regex(/^[A-Za-z0-9_-]{3,32}$/);
const CITY_ID_SCHEMA = z.string().trim().regex(/^[a-z0-9_-]{2,48}$/);
const DESK_LABEL_SCHEMA = z
  .string()
  .trim()
  .max(120)
  .transform((val) => val.replace(/[\u0000-\u001F\u007F<>]/g, '').trim());

export interface ValidatedQueryParams {
  tripShareToken: string | null;
  investorToken: string | null;
  bagTagToken: string | null;
  inviteCode: string | null;
  refPartner: string | null;
  callRoomCode: string | null;
  cityId: string | null;
  deskLabel: string | null;
}

/**
 * Strictly validates URL query parameters and route tokens with Zod.
 */
export function parseValidatedQueryParams(
  search: string,
  pathname = ''
): ValidatedQueryParams {
  const params = new URLSearchParams(search || '');

  const tripShareParam = TOKEN_TRIP_SHARE_SCHEMA.safeParse(params.get('tripShare'));
  const sharePathMatch = /^\/share\/([A-Za-z0-9_-]{20,64})$/.exec(pathname);
  const tripShareToken = tripShareParam.success
    ? tripShareParam.data
    : sharePathMatch
      ? sharePathMatch[1]
      : null;

  const investorParam = TOKEN_INVESTOR_SCHEMA.safeParse(params.get('investorView'));
  const investorPathMatch = /^\/investor\/([A-Za-z0-9_-]{20,80})$/.exec(pathname);
  const investorToken = investorParam.success
    ? investorParam.data
    : investorPathMatch
      ? investorPathMatch[1]
      : null;

  const bagTagParam = TOKEN_BAG_TAG_SCHEMA.safeParse(params.get('bagTag'));
  const bagPathMatch = /^\/bag\/([A-Za-z0-9_-]{12,64})$/.exec(pathname);
  const bagTagToken = bagTagParam.success
    ? bagTagParam.data
    : bagPathMatch
      ? bagPathMatch[1]
      : null;

  const inviteParam = INVITE_CODE_SCHEMA.safeParse(params.get('invite'));
  const inviteCode = inviteParam.success ? inviteParam.data.toUpperCase() : null;

  const refParam = REF_PARTNER_SCHEMA.safeParse(params.get('ref'));
  const refPartner = refParam.success ? refParam.data : null;

  const callRoomParam = CALL_ROOM_SCHEMA.safeParse(params.get('callRoom'));
  const callRoomCode = callRoomParam.success ? callRoomParam.data.toUpperCase() : null;

  const cityParam = CITY_ID_SCHEMA.safeParse(params.get('city'));
  const cityId = cityParam.success ? cityParam.data : null;

  const rawDesk = params.get('desk');
  const deskParsed = rawDesk ? DESK_LABEL_SCHEMA.safeParse(rawDesk) : null;
  const deskLabel =
    deskParsed && deskParsed.success && deskParsed.data.length > 0
      ? deskParsed.data
      : null;

  return {
    tripShareToken,
    investorToken,
    bagTagToken,
    inviteCode,
    refPartner,
    callRoomCode,
    cityId,
    deskLabel,
  };
}

export const BagTagFinderMessageSchema = z.object({
  finderName: z.string().trim().min(1, 'Please enter your name or desk name.').max(80),
  locationHint: z
    .string()
    .trim()
    .min(2, 'Please provide where the bag is being held.')
    .max(140),
  messageBody: z.string().trim().max(400).optional().default(''),
});

export const SharedTripBundleSchema = z.object({
  v: z.literal(1),
  tab: z.enum(['explore', 'maps']),
  cityId: CITY_ID_SCHEMA,
  itinerary: z
    .array(
      z.object({
        destinationName: z.string().trim().min(1).max(100),
        primaryIntent: z.enum([
          'stays',
          'mobility',
          'flights',
          'sightseeing',
          'education',
          'community',
          'business',
        ]),
        intendedActions: z.string().max(160),
        travelDate: z.string().max(24),
      })
    )
    .max(6),
  aiHeadline: z.string().max(120).optional(),
  itineraryStops: z.array(z.string().max(80)).max(6).optional(),
  savedPlaces: z
    .array(
      z.object({
        placeName: z.string().trim().min(1).max(100),
        category: z.string().max(32),
        city: z.string().max(60),
        country: z.string().max(60),
        rating: z.number().min(0).max(5).optional(),
      })
    )
    .max(8),
  route: z
    .object({
      label: z.string().max(100),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .optional(),
  sharedAtIso: z.string().max(20),
});

export function maskEmailValue(email: string): string {
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 1) return '';
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx);
  return `${local[0]}***${local.slice(-1)}${domain}`;
}

export function maskPhoneValue(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (digits.length < 6) return '';
  return `${digits.slice(0, 4)}****${digits.slice(-2)}`;
}
