import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  BagTagRelayMessage,
  ClaimIncidentType,
  HumanConciergeAgent,
  HumanConciergeMessage,
  HumanConciergeRequestRecord,
  InsuranceClaimRecord,
  TravelerTrustBadgeRecord,
  TravelerTrustSummary,
  TrustDocumentType,
  VoyaBagTagRecord,
} from '../../types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BAG_TAGS_FILE = path.join(DATA_DIR, 'voya-bag-tags.json');
const TRUST_BADGES_FILE = path.join(DATA_DIR, 'trust-badges.json');
const CLAIMS_FILE = path.join(DATA_DIR, 'insurance-claims.json');
const CONCIERGE_FILE = path.join(DATA_DIR, 'concierge-requests.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonArray<T>(filePath: string): T[] {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeJsonArray<T>(filePath: string, data: T[]) {
  ensureDataDir();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function makeShortId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

// =========================================================================
// 1. NAVIA BAG TAG (QR Anonymous Lost-Luggage Relay)
// =========================================================================

export function createVoyaBagTag(params: {
  ownerUid: string;
  ownerAlias: string;
  homeCountry: string;
  bagLabel: string;
  bagColorOrModel: string;
  rewardNote?: string;
  paidPassReceipt?: string;
}): VoyaBagTagRecord {
  const tags = readJsonArray<VoyaBagTagRecord>(BAG_TAGS_FILE);
  const now = Date.now();
  const token = `bg_${crypto.randomBytes(14).toString('base64url')}`;
  const cleanAlias = params.ownerAlias.trim().slice(0, 60) || 'Navia Traveler';
  const cleanCountry = params.homeCountry.trim().slice(0, 60) || 'Global';
  const cleanLabel = params.bagLabel.trim().slice(0, 90) || 'Checked Suitcase';
  const cleanModel = params.bagColorOrModel.trim().slice(0, 90) || 'Carry-On / Luggage';
  const cleanReward =
    (params.rewardNote || '').trim().slice(0, 140) ||
    'Scan & message privately via NaviaGlobal relay — no personal phone shared.';

  const newTag: VoyaBagTagRecord = {
    id: makeShortId('bag'),
    token,
    ownerUid: params.ownerUid,
    ownerAlias: cleanAlias,
    homeCountry: cleanCountry,
    bagLabel: cleanLabel,
    bagColorOrModel: cleanModel,
    rewardNote: cleanReward,
    status: 'active',
    paidPassReceipt: params.paidPassReceipt?.slice(0, 80),
    messages: [],
    createdAtMs: now,
    updatedAtMs: now,
  };

  tags.unshift(newTag);
  writeJsonArray(BAG_TAGS_FILE, tags);
  return newTag;
}

export function listBagTagsForOwner(ownerUid: string): VoyaBagTagRecord[] {
  const tags = readJsonArray<VoyaBagTagRecord>(BAG_TAGS_FILE);
  return tags
    .filter((t) => t.ownerUid === ownerUid)
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export function updateBagTagStatusForOwner(params: {
  ownerUid: string;
  tagId: string;
  status: 'active' | 'lost_reported' | 'reunited';
}): VoyaBagTagRecord | null {
  const tags = readJsonArray<VoyaBagTagRecord>(BAG_TAGS_FILE);
  const idx = tags.findIndex((t) => t.id === params.tagId && t.ownerUid === params.ownerUid);
  if (idx === -1) return null;
  tags[idx] = {
    ...tags[idx],
    status: params.status,
    updatedAtMs: Date.now(),
  };
  writeJsonArray(BAG_TAGS_FILE, tags);
  return tags[idx];
}

export function postOwnerReplyToBagTag(params: {
  ownerUid: string;
  tagId: string;
  body: string;
}): VoyaBagTagRecord | null {
  const tags = readJsonArray<VoyaBagTagRecord>(BAG_TAGS_FILE);
  const idx = tags.findIndex((t) => t.id === params.tagId && t.ownerUid === params.ownerUid);
  if (idx === -1) return null;

  const cleanBody = params.body.trim().slice(0, 600);
  if (!cleanBody) return tags[idx];

  const msg: BagTagRelayMessage = {
    id: makeShortId('bm'),
    senderRole: 'owner',
    senderAlias: tags[idx].ownerAlias,
    body: cleanBody,
    createdAtMs: Date.now(),
  };

  tags[idx] = {
    ...tags[idx],
    messages: [...tags[idx].messages.slice(-49), msg],
    updatedAtMs: Date.now(),
  };
  writeJsonArray(BAG_TAGS_FILE, tags);
  return tags[idx];
}

export interface PublicBagTagPayload {
  id: string;
  token: string;
  ownerAlias: string;
  homeCountry: string;
  bagLabel: string;
  bagColorOrModel: string;
  rewardNote: string;
  status: 'active' | 'lost_reported' | 'reunited';
  messages: BagTagRelayMessage[];
  createdAtMs: number;
}

/** Strictly strips ownerUid, email, phone, and private fields before returning public scan data. */
export function getPublicBagTagByToken(token: string): PublicBagTagPayload | null {
  const clean = token.trim();
  if (!/^bg_[A-Za-z0-9_-]{10,64}$/.test(clean)) return null;
  const tags = readJsonArray<VoyaBagTagRecord>(BAG_TAGS_FILE);
  const found = tags.find((t) => t.token === clean);
  if (!found) return null;
  return {
    id: found.id,
    token: found.token,
    ownerAlias: found.ownerAlias,
    homeCountry: found.homeCountry,
    bagLabel: found.bagLabel,
    bagColorOrModel: found.bagColorOrModel,
    rewardNote: found.rewardNote,
    status: found.status,
    messages: found.messages,
    createdAtMs: found.createdAtMs,
  };
}

export function postPublicFinderMessage(params: {
  token: string;
  senderAlias: string;
  locationHint?: string;
  body: string;
}): PublicBagTagPayload | null {
  const clean = params.token.trim();
  if (!/^bg_[A-Za-z0-9_-]{10,64}$/.test(clean)) return null;
  const tags = readJsonArray<VoyaBagTagRecord>(BAG_TAGS_FILE);
  const idx = tags.findIndex((t) => t.token === clean);
  if (idx === -1) return null;

  const cleanBody = params.body.trim().slice(0, 600);
  if (!cleanBody) return null;

  const msg: BagTagRelayMessage = {
    id: makeShortId('fm'),
    senderRole: 'finder',
    senderAlias: params.senderAlias.trim().slice(0, 60) || 'Bag Finder',
    locationHint: params.locationHint?.trim().slice(0, 120) || undefined,
    body: cleanBody,
    createdAtMs: Date.now(),
  };

  tags[idx] = {
    ...tags[idx],
    messages: [...tags[idx].messages.slice(-49), msg],
    updatedAtMs: Date.now(),
  };
  writeJsonArray(BAG_TAGS_FILE, tags);

  return getPublicBagTagByToken(clean);
}

// =========================================================================
// 2. TRAVELER TRUST BADGE (Verify ID Once -> Host/Guide Reliability)
// =========================================================================

interface StoredTrustRecord extends TravelerTrustBadgeRecord {
  documentNumberHash: string;
}

export function verifyAndSaveTrustBadge(params: {
  uid: string;
  displayName: string;
  documentType: TrustDocumentType;
  issuingCountry: string;
  rawDocumentNumber: string;
  noShowPledgeAccepted: boolean;
  completedTrips?: number;
}): TravelerTrustBadgeRecord {
  const records = readJsonArray<StoredTrustRecord>(TRUST_BADGES_FILE);
  const cleanedDoc = params.rawDocumentNumber.replace(/\s+/g, '').toUpperCase();
  const docLast4 = cleanedDoc.slice(-4) || '0000';
  const documentNumberHash = crypto
    .createHash('sha256')
    .update(`${params.uid}:${params.issuingCountry}:${cleanedDoc}`)
    .digest('hex');

  const now = Date.now();
  const existingIdx = records.findIndex((r) => r.uid === params.uid);
  const trips = Math.max(
    existingIdx >= 0 ? records[existingIdx].completedTrips : 0,
    Number(params.completedTrips || 0)
  );
  const noShowCount = existingIdx >= 0 ? records[existingIdx].noShowCount : 0;

  const nextRec: StoredTrustRecord = {
    uid: params.uid,
    displayName: params.displayName.trim().slice(0, 80) || 'Navia Traveler',
    verified: true,
    tier: trips >= 3 ? 'trusted_gold' : 'verified_traveler',
    documentType: params.documentType,
    issuingCountry: params.issuingCountry.trim().slice(0, 60) || 'KE',
    docLast4,
    noShowPledgeAccepted: params.noShowPledgeAccepted,
    reliabilityScorePct: noShowCount === 0 ? 99 : Math.max(70, 99 - noShowCount * 8),
    completedTrips: trips,
    noShowCount,
    verifiedAtMs: existingIdx >= 0 ? records[existingIdx].verifiedAtMs : now,
    updatedAtMs: now,
    documentNumberHash,
  };

  if (existingIdx >= 0) {
    records[existingIdx] = nextRec;
  } else {
    records.unshift(nextRec);
  }
  writeJsonArray(TRUST_BADGES_FILE, records);

  const { documentNumberHash: _omit, ...publicOwnerView } = nextRec;
  return publicOwnerView;
}

export function getOwnerTrustBadge(uid: string): TravelerTrustBadgeRecord | null {
  const records = readJsonArray<StoredTrustRecord>(TRUST_BADGES_FILE);
  const found = records.find((r) => r.uid === uid);
  if (!found) return null;
  const { documentNumberHash: _omit, ...safeOwner } = found;
  return safeOwner;
}

export function getPublicTrustSummary(uid: string): TravelerTrustSummary {
  const records = readJsonArray<StoredTrustRecord>(TRUST_BADGES_FILE);
  const found = records.find((r) => r.uid === uid);
  if (!found || !found.verified) {
    return {
      uid,
      verified: false,
      tier: 'unverified',
      reliabilityScorePct: 85,
      completedTrips: 0,
      noShowCount: 0,
    };
  }
  return {
    uid: found.uid,
    verified: found.verified,
    tier: found.tier,
    issuingCountry: found.issuingCountry,
    reliabilityScorePct: found.reliabilityScorePct,
    completedTrips: found.completedTrips,
    noShowCount: found.noShowCount,
  };
}

// =========================================================================
// 3. INSURANCE CLAIM HELPER (Incident Claim Packs)
// =========================================================================

export function listInsuranceClaimsForUser(uid: string): InsuranceClaimRecord[] {
  const claims = readJsonArray<InsuranceClaimRecord>(CLAIMS_FILE);
  return claims
    .filter((c) => c.userId === uid)
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export function saveInsuranceClaimForUser(
  uid: string,
  payload: {
    id?: string;
    incidentType: ClaimIncidentType;
    incidentDate: string;
    city: string;
    country: string;
    policyNumber: string;
    insurerName: string;
    summary: string;
    claimedAmountUsd: number;
    attachedBookingIds: string[];
    attachedTransactionIds: string[];
    photoNotes: Array<{ title: string; dataUrl?: string }>;
    policeOrPirReference: string;
    policeReportFiles?: Array<{ title: string; mimeType: string; dataUrl?: string }>;
    checklistCompleted: {
      incidentStatement: boolean;
      receiptsAttached: boolean;
      photosUploaded: boolean;
      policeOrAirlineReport: boolean;
    };
    status: 'draft' | 'pack_ready' | 'submitted';
  }
): InsuranceClaimRecord {
  const claims = readJsonArray<InsuranceClaimRecord>(CLAIMS_FILE);
  const now = Date.now();
  const idx = payload.id
    ? claims.findIndex((c) => c.id === payload.id && c.userId === uid)
    : -1;

  const cleanPoliceFiles = Array.isArray(payload.policeReportFiles)
    ? payload.policeReportFiles.slice(0, 4).map((f) => ({
        title: String(f.title || 'Police / Clinic Report').slice(0, 80),
        mimeType: /^application\/pdf$|^image\/(jpeg|jpg|png|webp)$/i.test(String(f.mimeType || ''))
          ? String(f.mimeType)
          : 'application/octet-stream',
        dataUrl:
          typeof f.dataUrl === 'string' && f.dataUrl.length < 1_600_000
            ? f.dataUrl
            : undefined,
      }))
    : [];

  const record: InsuranceClaimRecord = {
    id: idx >= 0 ? claims[idx].id : makeShortId('clm'),
    userId: uid,
    incidentType: payload.incidentType,
    incidentDate: String(payload.incidentDate || new Date().toISOString().slice(0, 10)).slice(0, 20),
    city: String(payload.city || '').slice(0, 80),
    country: String(payload.country || '').slice(0, 80),
    policyNumber: String(payload.policyNumber || '').slice(0, 60),
    insurerName: String(payload.insurerName || 'Travel Shield Partner').slice(0, 100),
    summary: String(payload.summary || '').slice(0, 1200),
    claimedAmountUsd: Math.max(0, Number(payload.claimedAmountUsd || 0)),
    attachedBookingIds: Array.isArray(payload.attachedBookingIds)
      ? payload.attachedBookingIds.slice(0, 20)
      : [],
    attachedTransactionIds: Array.isArray(payload.attachedTransactionIds)
      ? payload.attachedTransactionIds.slice(0, 25)
      : [],
    photoNotes: Array.isArray(payload.photoNotes)
      ? payload.photoNotes.slice(0, 8).map((p) => ({
          title: String(p.title || 'Evidence photo').slice(0, 80),
          dataUrl:
            typeof p.dataUrl === 'string' && p.dataUrl.length < 450_000
              ? p.dataUrl
              : undefined,
        }))
      : [],
    policeOrPirReference: String(payload.policeOrPirReference || '').slice(0, 80),
    policeReportFiles: cleanPoliceFiles,
    checklistCompleted: {
      incidentStatement: Boolean(payload.checklistCompleted?.incidentStatement),
      receiptsAttached: Boolean(payload.checklistCompleted?.receiptsAttached),
      photosUploaded: Boolean(payload.checklistCompleted?.photosUploaded),
      policeOrAirlineReport: Boolean(payload.checklistCompleted?.policeOrAirlineReport),
    },
    status: payload.status || 'pack_ready',
    createdAtMs: idx >= 0 ? claims[idx].createdAtMs : now,
    updatedAtMs: now,
  };

  if (idx >= 0) {
    claims[idx] = record;
  } else {
    claims.unshift(record);
  }
  writeJsonArray(CLAIMS_FILE, claims);
  return record;
}

// =========================================================================
// 4. HUMAN CONCIERGE (PREMIUM LOCAL SPECIALISTS DURING SET HOURS)
// =========================================================================

export const HUMAN_CONCIERGE_AGENTS: HumanConciergeAgent[] = [
  {
    id: 'hc_nairobi_amara',
    name: 'Amara Wanjiku',
    cityId: 'nairobi',
    city: 'Nairobi',
    country: 'Kenya',
    timezone: 'Africa/Nairobi',
    languages: ['English', 'Swahili'],
    specialties: ['Safari & Balloon Charters', 'Diplomatic / VIP Transfers', 'Wedding Venues'],
    openHourLocal: 8,
    closeHourLocal: 22,
    avgResponseMins: 6,
  },
  {
    id: 'hc_paris_claire',
    name: 'Claire Beaumont',
    cityId: 'paris',
    city: 'Paris',
    country: 'France',
    timezone: 'Europe/Paris',
    languages: ['French', 'English', 'Spanish'],
    specialties: ['Private Museum Access', 'Michelin Reservations', 'Chauffeur & Proposals'],
    openHourLocal: 8,
    closeHourLocal: 22,
    avgResponseMins: 8,
  },
  {
    id: 'hc_tokyo_kenji',
    name: 'Kenji Takahashi',
    cityId: 'tokyo',
    city: 'Tokyo',
    country: 'Japan',
    timezone: 'Asia/Tokyo',
    languages: ['Japanese', 'English'],
    specialties: ['Omakase Bookings', 'Ryokan & Onsen Permits', 'Shinkansen Baggage Relay'],
    openHourLocal: 8,
    closeHourLocal: 22,
    avgResponseMins: 5,
  },
  {
    id: 'hc_london_oliver',
    name: 'Oliver Vance',
    cityId: 'london',
    city: 'London',
    country: 'United Kingdom',
    timezone: 'Europe/London',
    languages: ['English', 'French'],
    specialties: ['West End Box Seats', 'Mayfair Private Dining', 'Heathrow VIP Fast-Track'],
    openHourLocal: 8,
    closeHourLocal: 22,
    avgResponseMins: 7,
  },
  {
    id: 'hc_newyork_maya',
    name: 'Maya Chen',
    cityId: 'new_york',
    city: 'New York',
    country: 'United States',
    timezone: 'America/New_York',
    languages: ['English', 'Mandarin', 'Spanish'],
    specialties: ['Heliport Transfers', 'Broadway House Seats', 'Family Multi-Stop Routes'],
    openHourLocal: 8,
    closeHourLocal: 22,
    avgResponseMins: 6,
  },
  {
    id: 'hc_dubai_tariq',
    name: 'Tariq Al-Mansoor',
    cityId: 'dubai',
    city: 'Dubai',
    country: 'UAE',
    timezone: 'Asia/Dubai',
    languages: ['Arabic', 'English'],
    specialties: ['Private Yacht Charters', 'Desert Camps', 'VIP Immigration Concierge'],
    openHourLocal: 8,
    closeHourLocal: 22,
    avgResponseMins: 5,
  },
  {
    id: 'hc_zanzibar_juma',
    name: 'Juma Salum',
    cityId: 'zanzibar',
    city: 'Zanzibar',
    country: 'Tanzania',
    timezone: 'Africa/Dar_es_Salaam',
    languages: ['Swahili', 'English', 'Italian'],
    specialties: ['Dhow Sunset Cruises', 'Beachfront Wedding Logistics', 'Ferry & Bush Flights'],
    openHourLocal: 8,
    closeHourLocal: 21,
    avgResponseMins: 9,
  },
];

export function evaluateAgentSchedule(agent: HumanConciergeAgent): HumanConciergeAgent {
  try {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: agent.timezone,
      hour: 'numeric',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const hourVal = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
    const minVal = parts.find((p) => p.type === 'minute')?.value ?? '00';
    const isOnDutyNow = hourVal >= agent.openHourLocal && hourVal < agent.closeHourLocal;
    const localTimeLabel = `${String(hourVal).padStart(2, '0')}:${minVal}`;
    const openLabel = `${String(agent.openHourLocal).padStart(2, '0')}:00`;
    const closeLabel = `${String(agent.closeHourLocal).padStart(2, '0')}:00`;
    return {
      ...agent,
      localTimeLabel,
      isOnDutyNow,
      statusNote: isOnDutyNow
        ? `Live Desk Open (${openLabel}–${closeLabel} local · ~${agent.avgResponseMins}m reply)`
        : `After Hours (${localTimeLabel} local · Opens ${openLabel} ${agent.timezone.split('/')[1]?.replace(/_/g, ' ') || 'local'})`,
    };
  } catch {
    return {
      ...agent,
      localTimeLabel: '12:00',
      isOnDutyNow: true,
      statusNote: `Hours ${agent.openHourLocal}:00–${agent.closeHourLocal}:00 local`,
    };
  }
}

export function getLiveConciergeAgents(cityId?: string): HumanConciergeAgent[] {
  const enriched = HUMAN_CONCIERGE_AGENTS.map(evaluateAgentSchedule);
  if (!cityId) return enriched;
  return [...enriched].sort((a, b) => {
    if (a.cityId === cityId && b.cityId !== cityId) return -1;
    if (b.cityId === cityId && a.cityId !== cityId) return 1;
    return Number(b.isOnDutyNow) - Number(a.isOnDutyNow);
  });
}

export function listConciergeRequestsForUser(uid: string): HumanConciergeRequestRecord[] {
  const items = readJsonArray<HumanConciergeRequestRecord>(CONCIERGE_FILE);
  return items
    .filter((r) => r.userId === uid)
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export function createConciergeRequestForUser(params: {
  uid: string;
  userName: string;
  cityId: string;
  agentId?: string;
  subject: string;
  urgency: 'standard' | 'same_day' | 'complex_multi_stop';
  initialMessage: string;
}): HumanConciergeRequestRecord {
  const items = readJsonArray<HumanConciergeRequestRecord>(CONCIERGE_FILE);
  const rawAgent =
    HUMAN_CONCIERGE_AGENTS.find((a) => a.id === params.agentId) ||
    HUMAN_CONCIERGE_AGENTS.find((a) => a.cityId === params.cityId) ||
    HUMAN_CONCIERGE_AGENTS[0];
  const agent = evaluateAgentSchedule(rawAgent);
  const now = Date.now();

  const travelerMsg: HumanConciergeMessage = {
    id: makeShortId('cm'),
    sender: 'traveler',
    senderName: params.userName.trim().slice(0, 60) || 'VIP Traveler',
    body: params.initialMessage.trim().slice(0, 1200),
    createdAtMs: now,
  };

  const agentMsg: HumanConciergeMessage = {
    id: makeShortId('cm'),
    sender: 'agent',
    senderName: `${agent.name} (${agent.city} Concierge)`,
    body: agent.isOnDutyNow
      ? `Hi ${travelerMsg.senderName}, I'm ${agent.name} on the ground in ${agent.city} (local time ${agent.localTimeLabel}). I've picked up your "${params.subject.trim().slice(0, 70)}" request directly—checking live partner availability & custom clearances now.`
      : `Thanks ${travelerMsg.senderName} — it's currently ${agent.localTimeLabel} in ${agent.city}, outside our ${String(agent.openHourLocal).padStart(2, '0')}:00–${String(agent.closeHourLocal).padStart(2, '0')}:00 local concierge hours. Your VIP request is first in queue as soon as our ${agent.city} desk opens.`,
    createdAtMs: now + 500,
  };

  const reqRec: HumanConciergeRequestRecord = {
    id: makeShortId('hcr'),
    userId: params.uid,
    userName: travelerMsg.senderName,
    cityId: agent.cityId,
    city: agent.city,
    agentId: agent.id,
    agentName: agent.name,
    subject: params.subject.trim().slice(0, 140),
    urgency: params.urgency || 'complex_multi_stop',
    status: agent.isOnDutyNow ? 'active_agent' : 'queued_after_hours',
    messages: [travelerMsg, agentMsg],
    createdAtMs: now,
    updatedAtMs: now + 500,
  };

  items.unshift(reqRec);
  writeJsonArray(CONCIERGE_FILE, items);
  return reqRec;
}

export function replyToConciergeRequest(params: {
  uid: string;
  requestId: string;
  userName: string;
  body: string;
}): HumanConciergeRequestRecord | null {
  const items = readJsonArray<HumanConciergeRequestRecord>(CONCIERGE_FILE);
  const idx = items.findIndex((r) => r.id === params.requestId && r.userId === params.uid);
  if (idx === -1) return null;

  const req = items[idx];
  const rawAgent =
    HUMAN_CONCIERGE_AGENTS.find((a) => a.id === req.agentId) || HUMAN_CONCIERGE_AGENTS[0];
  const agent = evaluateAgentSchedule(rawAgent);
  const now = Date.now();
  const cleanBody = params.body.trim().slice(0, 1000);
  if (!cleanBody) return req;

  const userMsg: HumanConciergeMessage = {
    id: makeShortId('cm'),
    sender: 'traveler',
    senderName: params.userName.trim().slice(0, 60) || req.userName,
    body: cleanBody,
    createdAtMs: now,
  };

  const followUp: HumanConciergeMessage = {
    id: makeShortId('cm'),
    sender: 'agent',
    senderName: `${agent.name} (${agent.city} Concierge)`,
    body: agent.isOnDutyNow
      ? `Noted — updating your ${agent.city} briefing with those exact preferences and holding the local partner slot while you review.`
      : `Added to your queued VIP brief for morning opening in ${agent.city} (${String(agent.openHourLocal).padStart(2, '0')}:00 local).`,
    createdAtMs: now + 400,
  };

  items[idx] = {
    ...req,
    status: agent.isOnDutyNow ? 'active_agent' : 'queued_after_hours',
    messages: [...req.messages, userMsg, followUp],
    updatedAtMs: now + 400,
  };
  writeJsonArray(CONCIERGE_FILE, items);
  return items[idx];
}
