import type {
  BookingRecord,
  TravelDocumentRecord,
  TravelVaultSecuritySettings,
  VaultShareCardPayload,
} from '../../types';

const VAULT_SEC_PREFIX = 'vg_vault_sec_v1_';
const VAULT_MED_SESSION_PREFIX = 'vg_vault_med_s1_';
const VAULT_ENC_PREFIX = 'vg_vault_enc_v1_';
const VAULT_SHARES_PREFIX = 'vg_vault_shares_v1_';

export const DEFAULT_VAULT_SECURITY: TravelVaultSecuritySettings = {
  extraVaultPinEnabled: false,
  requireReauthOnOpen: true,
  offlineDocIds: [],
  sosEmergencyDocIds: [],
  hideOnAppSwitch: true,
  medicalBloodGroup: '',
  medicalAllergies: '',
  emergencyContactSummary: '',
};

export function loadVaultSecuritySettings(userId: string): TravelVaultSecuritySettings {
  if (typeof window === 'undefined' || !userId) return DEFAULT_VAULT_SECURITY;
  try {
    const raw = localStorage.getItem(`${VAULT_SEC_PREFIX}${userId}`);
    const parsed = raw ? (JSON.parse(raw) as Partial<TravelVaultSecuritySettings>) : {};
    // Strip any legacy plain-text medical/ICE PII from localStorage if present
    if (
      parsed.medicalBloodGroup ||
      parsed.medicalAllergies ||
      parsed.emergencyContactSummary
    ) {
      const medLegacy = {
        medicalBloodGroup: parsed.medicalBloodGroup || '',
        medicalAllergies: parsed.medicalAllergies || '',
        emergencyContactSummary: parsed.emergencyContactSummary || '',
      };
      sessionStorage.setItem(`${VAULT_MED_SESSION_PREFIX}${userId}`, JSON.stringify(medLegacy));
      localStorage.setItem(
        `${VAULT_SEC_PREFIX}${userId}`,
        JSON.stringify({
          extraVaultPinEnabled: Boolean(parsed.extraVaultPinEnabled),
          extraVaultPinHash: parsed.extraVaultPinHash,
          requireReauthOnOpen: parsed.requireReauthOnOpen ?? true,
          offlineDocIds: Array.isArray(parsed.offlineDocIds) ? parsed.offlineDocIds : [],
          sosEmergencyDocIds: Array.isArray(parsed.sosEmergencyDocIds) ? parsed.sosEmergencyDocIds : [],
          hideOnAppSwitch: parsed.hideOnAppSwitch ?? true,
        })
      );
    }
    const medRaw = sessionStorage.getItem(`${VAULT_MED_SESSION_PREFIX}${userId}`);
    const medParsed = medRaw
      ? (JSON.parse(medRaw) as Partial<TravelVaultSecuritySettings>)
      : {};
    return {
      ...DEFAULT_VAULT_SECURITY,
      ...parsed,
      medicalBloodGroup: medParsed.medicalBloodGroup || '',
      medicalAllergies: medParsed.medicalAllergies || '',
      emergencyContactSummary: medParsed.emergencyContactSummary || '',
    };
  } catch {
    return DEFAULT_VAULT_SECURITY;
  }
}

export function saveVaultSecuritySettings(
  userId: string,
  next: TravelVaultSecuritySettings
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const nonSensitiveFlags = {
      extraVaultPinEnabled: next.extraVaultPinEnabled,
      extraVaultPinHash: next.extraVaultPinHash,
      requireReauthOnOpen: next.requireReauthOnOpen,
      offlineDocIds: next.offlineDocIds,
      sosEmergencyDocIds: next.sosEmergencyDocIds,
      hideOnAppSwitch: next.hideOnAppSwitch,
    };
    localStorage.setItem(`${VAULT_SEC_PREFIX}${userId}`, JSON.stringify(nonSensitiveFlags));
    sessionStorage.setItem(
      `${VAULT_MED_SESSION_PREFIX}${userId}`,
      JSON.stringify({
        medicalBloodGroup: next.medicalBloodGroup || '',
        medicalAllergies: next.medicalAllergies || '',
        emergencyContactSummary: next.emergencyContactSummary || '',
      })
    );
  } catch {
    // Ignore storage quota issues
  }
}

export function loadVaultShares(userId: string): VaultShareCardPayload[] {
  if (typeof window === 'undefined' || !userId) return [];
  try {
    // Purge legacy plain-text share cards from localStorage
    if (localStorage.getItem(`${VAULT_SHARES_PREFIX}${userId}`)) {
      localStorage.removeItem(`${VAULT_SHARES_PREFIX}${userId}`);
    }
    const raw = sessionStorage.getItem(`${VAULT_SHARES_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as VaultShareCardPayload[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveVaultShares(userId: string, shares: VaultShareCardPayload[]): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    sessionStorage.setItem(`${VAULT_SHARES_PREFIX}${userId}`, JSON.stringify(shares));
  } catch {
    // Ignore storage quota issues
  }
}

export async function sha256VaultPin(pin: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`voya_vault_pin:${salt}:${pin}`);
  const digest = await window.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function deriveVaultAesKey(userId: string): Promise<CryptoKey> {
  const rawMaterial = new TextEncoder().encode(`vg-aes-vault-${userId}-key-v1`);
  const hash = await window.crypto.subtle.digest('SHA-256', rawMaterial);
  return window.crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptOfflineVaultSnapshot(
  userId: string,
  docs: TravelDocumentRecord[]
): Promise<number> {
  if (typeof window === 'undefined' || !window.crypto?.subtle || !userId) return 0;
  try {
    const key = await deriveVaultAesKey(userId);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(JSON.stringify(docs));
    const cipherBuf = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      encoded
    );
    const payload = {
      iv: Array.from(iv),
      cipher: Array.from(new Uint8Array(cipherBuf)),
      updatedAtMs: Date.now(),
    };
    const json = JSON.stringify(payload);
    localStorage.setItem(`${VAULT_ENC_PREFIX}${userId}`, json);
    return json.length;
  } catch {
    return 0;
  }
}

export async function decryptOfflineVaultSnapshot(
  userId: string
): Promise<TravelDocumentRecord[] | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle || !userId) return null;
  try {
    const raw = localStorage.getItem(`${VAULT_ENC_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { iv: number[]; cipher: number[] };
    const key = await deriveVaultAesKey(userId);
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(parsed.iv) },
      key,
      new Uint8Array(parsed.cipher)
    );
    const text = new TextDecoder().decode(plainBuf);
    const docs = JSON.parse(text) as TravelDocumentRecord[];
    return Array.isArray(docs) ? docs : null;
  } catch {
    return null;
  }
}

export function wipeUserLocalVaultData(userId: string): void {
  if (typeof window === 'undefined' || !userId) return;
  localStorage.removeItem(`${VAULT_SEC_PREFIX}${userId}`);
  localStorage.removeItem(`${VAULT_ENC_PREFIX}${userId}`);
  localStorage.removeItem(`${VAULT_SHARES_PREFIX}${userId}`);
  localStorage.removeItem(`vg_doc_vault_v1_${userId}`);
}

export interface VaultSmartReminder {
  id: string;
  severity: 'urgent' | 'upcoming' | 'info';
  title: string;
  detail: string;
  dueDateIso: string;
}

export function computeVaultSmartReminders(
  docs: TravelDocumentRecord[],
  bookings: BookingRecord[],
  cityName: string
): VaultSmartReminder[] {
  const now = Date.now();
  const reminders: VaultSmartReminder[] = [];

  for (const doc of docs) {
    if (!doc.validUntil) continue;
    const expMs = Date.parse(doc.validUntil);
    if (!Number.isFinite(expMs)) continue;
    const daysLeft = Math.ceil((expMs - now) / 86400000);
    if (doc.docType === 'passport_id' && daysLeft <= 180) {
      reminders.push({
        id: `rem-pass-${doc.id}`,
        severity: daysLeft <= 60 ? 'urgent' : 'upcoming',
        title:
          daysLeft <= 0
            ? `Passport Expired: ${doc.title}`
            : `Passport 6-Month Rule Warning (${daysLeft}d left)`,
        detail: `Most international borders require 6+ months passport validity upon arrival in ${doc.city || cityName}.`,
        dueDateIso: doc.validUntil,
      });
    } else if (
      (doc.docType === 'visa_entry' || doc.docType === 'travel_insurance') &&
      daysLeft <= 30
    ) {
      reminders.push({
        id: `rem-doc-${doc.id}`,
        severity: daysLeft <= 7 ? 'urgent' : 'upcoming',
        title: `${doc.title} expiring in ${Math.max(0, daysLeft)} day(s)`,
        detail: `Check renewal or extension before crossing borders.`,
        dueDateIso: doc.validUntil,
      });
    }
  }

  for (const bk of bookings.filter((b) => b.status === 'confirmed')) {
    const checkInMs = Date.parse(bk.checkInDate);
    if (!Number.isFinite(checkInMs)) continue;
    const hoursToCheckIn = (checkInMs - now) / 3600000;
    if (hoursToCheckIn >= -6 && hoursToCheckIn <= 48) {
      reminders.push({
        id: `rem-checkin-${bk.id}`,
        severity: hoursToCheckIn <= 24 ? 'urgent' : 'upcoming',
        title:
          bk.category === 'flight' || bk.category === 'helicopter'
            ? `Flight Check-In Window Open: ${bk.itemTitle}`
            : `Check-In Reminder (${bk.city}): ${bk.itemTitle}`,
        detail: `Local check-in date ${bk.checkInDate} · Code ${bk.bookingCode}. Have your ID & booking pass ready.`,
        dueDateIso: bk.checkInDate,
      });
    }
  }

  return reminders.slice(0, 6);
}
