import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  HelperRoleKey,
  OwnerKnownDeviceRecord,
  OwnerPrivatePayoutSettings,
  OwnerSecuritySettings,
  PlatformHelperRecord,
} from '../../types';

export interface OwnerSecurityStoreData {
  payoutSettings: OwnerPrivatePayoutSettings;
  helpers: PlatformHelperRecord[];
  knownDevices: OwnerKnownDeviceRecord[];
  securitySettings: OwnerSecuritySettings;
}

interface PendingOtpChallenge {
  id: string;
  uid: string;
  channel: 'email' | 'sms';
  targetMasked: string;
  codeHash: string;
  expiresAtMs: number;
  attempts: number;
}

export function maskPhone(phone: string): string {
  const cleaned = String(phone || '').trim();
  if (!cleaned) return 'Not configured';
  if (cleaned.length <= 4) return '••••';
  return `${cleaned.slice(0, 4)}••••${cleaned.slice(-3)}`;
}

export function maskEmail(email: string): string {
  const trimmed = String(email || '').trim();
  const [local, domain] = trimmed.split('@');
  if (!local || !domain) return 'Not configured';
  const visible = local.length <= 2 ? local[0] || '' : local.slice(0, 2);
  return `${visible}••••@${domain}`;
}

export function summarizeUserAgent(ua: string): { deviceLabel: string; userAgentSummary: string } {
  const s = String(ua || '').trim();
  if (!s) return { deviceLabel: 'Unknown Device', userAgentSummary: 'Unknown Browser' };
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(s);
  const os = /iPhone/i.test(s)
    ? 'iPhone'
    : /iPad/i.test(s)
      ? 'iPad'
      : /Android/i.test(s)
        ? 'Android'
        : /Mac OS X/i.test(s)
          ? 'Mac'
          : /Windows/i.test(s)
            ? 'Windows PC'
            : /Linux/i.test(s)
              ? 'Linux'
              : 'Device';
  const browser = /Edg\//i.test(s)
    ? 'Edge'
    : /Chrome\//i.test(s)
      ? 'Chrome'
      : /Firefox\//i.test(s)
        ? 'Firefox'
        : /Safari\//i.test(s)
          ? 'Safari'
          : 'Browser';
  return {
    deviceLabel: `${os} · ${browser}${isMobile ? ' (Mobile)' : ''}`,
    userAgentSummary: s.slice(0, 140),
  };
}

export function maskIpAddress(ipRaw: string): string {
  const ip = String(ipRaw || '').trim();
  if (!ip) return 'unknown';
  if (ip.includes('.')) {
    const parts = ip.split('.');
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.•.${parts[3]}`;
  }
  if (ip.includes(':')) {
    const parts = ip.split(':').filter(Boolean);
    return `${parts.slice(0, 2).join(':')}:••••`;
  }
  return 'masked';
}

export class OwnerSecurityStoreManager {
  private readonly filePath: string;
  private readonly ownerEmail: string;
  private readonly otpChallenges = new Map<string, PendingOtpChallenge>();
  private readonly twoStepVerifiedUntilByUid = new Map<string, number>();

  constructor(dataDir: string, ownerEmail: string) {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    this.filePath = path.join(dataDir, 'voya-owner-security.json');
    this.ownerEmail = ownerEmail.trim().toLowerCase();
  }

  private buildInitialData(): OwnerSecurityStoreData {
    const envPaypal = (process.env.OWNER_PAYPAL_EMAIL || process.env.PAYPAL_OWNER_EMAIL || '').trim();
    const envMpesa = (process.env.OWNER_MPESA_NUMBER || process.env.MPESA_OWNER_PHONE || '').trim();
    return {
      payoutSettings: {
        paypalEmail: envPaypal,
        mpesaPhone: envMpesa,
        bankSummary: '',
        upgradePayoutChannel: envPaypal ? 'paypal' : 'mpesa',
        updatedAtMs: Date.now(),
      },
      // Strictly 0 other admins by default. Only limited non-financial helper roles can be added later.
      helpers: [],
      knownDevices: [],
      securitySettings: {
        autoLogoutMinutes: 5,
        requireTwoStepOnOwnerOpen: false,
        twoStepChannel: 'email',
        recoveryPhone: envMpesa,
        recoveryEmail: this.ownerEmail,
        hideAmountsDefault: false,
      },
    };
  }

  read(): OwnerSecurityStoreData {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<OwnerSecurityStoreData>;
        const defaults = this.buildInitialData();
        const helpers: PlatformHelperRecord[] = Array.isArray(parsed.helpers)
          ? parsed.helpers
              .filter(
                (h): h is PlatformHelperRecord =>
                  Boolean(h && h.email && (h.role === 'support_only' || h.role === 'moderation_only'))
              )
              .map((h) => ({
                ...h,
                email: String(h.email).trim().toLowerCase(),
                canAccessEarnings: false as const,
                canAccessPayouts: false as const,
              }))
          : [];
        return {
          payoutSettings: {
            ...defaults.payoutSettings,
            ...(parsed.payoutSettings || {}),
          },
          helpers,
          knownDevices: Array.isArray(parsed.knownDevices) ? parsed.knownDevices : [],
          securitySettings: {
            ...defaults.securitySettings,
            ...(parsed.securitySettings || {}),
          },
        };
      }
    } catch {
      // Fallback to secure defaults if corrupted
    }
    const init = this.buildInitialData();
    this.write(init);
    return init;
  }

  write(data: OwnerSecurityStoreData): void {
    fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2), 'utf8');
  }

  getPayoutSettings(): OwnerPrivatePayoutSettings {
    return this.read().payoutSettings;
  }

  updatePayoutSettings(patch: Partial<OwnerPrivatePayoutSettings>): OwnerPrivatePayoutSettings {
    const data = this.read();
    data.payoutSettings = {
      ...data.payoutSettings,
      paypalEmail:
        typeof patch.paypalEmail === 'string'
          ? patch.paypalEmail.trim().slice(0, 160)
          : data.payoutSettings.paypalEmail,
      mpesaPhone:
        typeof patch.mpesaPhone === 'string'
          ? patch.mpesaPhone.trim().slice(0, 32)
          : data.payoutSettings.mpesaPhone,
      bankSummary:
        typeof patch.bankSummary === 'string'
          ? patch.bankSummary.trim().slice(0, 160)
          : data.payoutSettings.bankSummary,
      upgradePayoutChannel:
        patch.upgradePayoutChannel === 'paypal' || patch.upgradePayoutChannel === 'mpesa'
          ? patch.upgradePayoutChannel
          : data.payoutSettings.upgradePayoutChannel,
      updatedAtMs: Date.now(),
    };
    this.write(data);
    return data.payoutSettings;
  }

  getHelperByEmail(email: string): PlatformHelperRecord | null {
    const norm = String(email || '').trim().toLowerCase();
    if (!norm || norm === this.ownerEmail) return null;
    const data = this.read();
    const match = data.helpers.find((h) => h.active && h.email === norm);
    if (!match) return null;
    return {
      ...match,
      canAccessEarnings: false,
      canAccessPayouts: false,
    };
  }

  listHelpers(): PlatformHelperRecord[] {
    return this.read().helpers;
  }

  addOrUpdateHelper(input: {
    email: string;
    displayName?: string;
    role: HelperRoleKey;
    grantedByEmail: string;
  }): PlatformHelperRecord {
    const email = String(input.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Provide a valid helper email address.');
    }
    if (email === this.ownerEmail) {
      throw new Error('The Owner account already holds full exclusive control.');
    }
    if (input.role !== 'support_only' && input.role !== 'moderation_only') {
      throw new Error('Helpers may only hold limited Support or Moderation roles without financial access.');
    }

    const data = this.read();
    const existingIdx = data.helpers.findIndex((h) => h.email === email);
    const record: PlatformHelperRecord = {
      id: existingIdx >= 0 ? data.helpers[existingIdx].id : `hlp-${Date.now()}-${crypto.randomInt(100, 999)}`,
      email,
      displayName: String(input.displayName || email.split('@')[0] || 'Helper').slice(0, 80),
      role: input.role,
      canAccessEarnings: false,
      canAccessPayouts: false,
      grantedByEmail: input.grantedByEmail,
      createdAtMs: existingIdx >= 0 ? data.helpers[existingIdx].createdAtMs : Date.now(),
      active: true,
    };
    if (existingIdx >= 0) {
      data.helpers[existingIdx] = record;
    } else {
      data.helpers.unshift(record);
    }
    this.write(data);
    return record;
  }

  removeHelper(id: string): PlatformHelperRecord | null {
    const data = this.read();
    const idx = data.helpers.findIndex((h) => h.id === id);
    if (idx < 0) return null;
    const [removed] = data.helpers.splice(idx, 1);
    this.write(data);
    return removed;
  }

  recordOwnerDeviceLogin(input: {
    clientDeviceToken?: string;
    userAgent: string;
    ipAddress: string;
  }): { isNewDevice: boolean; device: OwnerKnownDeviceRecord } {
    const data = this.read();
    const { deviceLabel, userAgentSummary } = summarizeUserAgent(input.userAgent);
    const seedMaterial = `${String(input.clientDeviceToken || '').trim()}|${userAgentSummary}`;
    const fingerprint = crypto.createHash('sha256').update(seedMaterial).digest('hex').slice(0, 24);
    const ipMasked = maskIpAddress(input.ipAddress);
    const now = Date.now();

    const existing = data.knownDevices.find((d) => d.fingerprint === fingerprint);
    if (existing) {
      existing.lastSeenAtMs = now;
      existing.ipMasked = ipMasked;
      this.write(data);
      return {
        isNewDevice: !existing.acknowledged && data.knownDevices.length > 1,
        device: existing,
      };
    }

    const isFirstEverDevice = data.knownDevices.length === 0;
    const created: OwnerKnownDeviceRecord = {
      id: `dev-${now}-${crypto.randomInt(100, 999)}`,
      fingerprint,
      deviceLabel,
      userAgentSummary,
      ipMasked,
      firstSeenAtMs: now,
      lastSeenAtMs: now,
      acknowledged: isFirstEverDevice,
    };
    data.knownDevices.unshift(created);
    if (data.knownDevices.length > 25) {
      data.knownDevices = data.knownDevices.slice(0, 25);
    }
    this.write(data);
    return {
      isNewDevice: !isFirstEverDevice,
      device: created,
    };
  }

  acknowledgeDevice(deviceId: string): boolean {
    const data = this.read();
    const target = data.knownDevices.find((d) => d.id === deviceId);
    if (!target) return false;
    target.acknowledged = true;
    this.write(data);
    return true;
  }

  getSecuritySettings(): OwnerSecuritySettings {
    return this.read().securitySettings;
  }

  updateSecuritySettings(patch: Partial<OwnerSecuritySettings>): OwnerSecuritySettings {
    const data = this.read();
    const allowedMinutes = new Set([0, 2, 5, 10, 15]);
    const nextAuto =
      typeof patch.autoLogoutMinutes === 'number' && allowedMinutes.has(patch.autoLogoutMinutes)
        ? (patch.autoLogoutMinutes as OwnerSecuritySettings['autoLogoutMinutes'])
        : data.securitySettings.autoLogoutMinutes;

    data.securitySettings = {
      autoLogoutMinutes: nextAuto,
      requireTwoStepOnOwnerOpen:
        typeof patch.requireTwoStepOnOwnerOpen === 'boolean'
          ? patch.requireTwoStepOnOwnerOpen
          : data.securitySettings.requireTwoStepOnOwnerOpen,
      twoStepChannel:
        patch.twoStepChannel === 'email' || patch.twoStepChannel === 'sms' || patch.twoStepChannel === 'totp'
          ? patch.twoStepChannel
          : data.securitySettings.twoStepChannel,
      recoveryPhone:
        typeof patch.recoveryPhone === 'string'
          ? patch.recoveryPhone.trim().slice(0, 32)
          : data.securitySettings.recoveryPhone,
      recoveryEmail:
        typeof patch.recoveryEmail === 'string' && patch.recoveryEmail.includes('@')
          ? patch.recoveryEmail.trim().slice(0, 140)
          : data.securitySettings.recoveryEmail,
      hideAmountsDefault:
        typeof patch.hideAmountsDefault === 'boolean'
          ? patch.hideAmountsDefault
          : data.securitySettings.hideAmountsDefault,
    };
    this.write(data);
    return data.securitySettings;
  }

  isTwoStepSessionVerified(uid: string): boolean {
    const until = this.twoStepVerifiedUntilByUid.get(uid) || 0;
    return until > Date.now();
  }

  markTwoStepSessionVerified(uid: string, durationMs = 30 * 60 * 1000): void {
    this.twoStepVerifiedUntilByUid.set(uid, Date.now() + durationMs);
  }

  async createAndDispatchOtp(input: {
    uid: string;
    userEmail: string;
    channel: 'email' | 'sms';
    customPhone?: string;
    customEmail?: string;
  }): Promise<{
    challengeId: string;
    channel: 'email' | 'sms';
    targetMasked: string;
    deliveryMode: 'live_email' | 'live_sms' | 'in_app_dispatch';
    expiresInSeconds: number;
    previewCode?: string;
  }> {
    const settings = this.getSecuritySettings();
    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = crypto.createHash('sha256').update(`${input.uid}:${code}`).digest('hex');
    const challengeId = `otp-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;

    const targetEmail = (input.customEmail || settings.recoveryEmail || input.userEmail || '').trim();
    const targetPhone = (input.customPhone || settings.recoveryPhone || this.getPayoutSettings().mpesaPhone || '').trim();
    const targetMasked = input.channel === 'sms' ? maskPhone(targetPhone) : maskEmail(targetEmail);

    this.otpChallenges.set(challengeId, {
      id: challengeId,
      uid: input.uid,
      channel: input.channel,
      targetMasked,
      codeHash,
      expiresAtMs: Date.now() + 5 * 60 * 1000,
      attempts: 0,
    });

    let deliveryMode: 'live_email' | 'live_sms' | 'in_app_dispatch' = 'in_app_dispatch';

    // Optional live SMS delivery via Twilio if configured
    if (
      input.channel === 'sms' &&
      targetPhone &&
      process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_FROM_NUMBER
    ) {
      try {
        const sid = process.env.TWILIO_ACCOUNT_SID;
        const authBasic = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
        const body = new URLSearchParams({
          To: targetPhone,
          From: process.env.TWILIO_FROM_NUMBER,
          Body: `Your NaviaGlobal verification code is ${code}. Valid for 5 minutes.`,
        });
        const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${authBasic}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: body.toString(),
        });
        if (resp.ok) {
          deliveryMode = 'live_sms';
        }
      } catch {
        // Fallback to in-app dispatch preview below
      }
    }

    // Optional live Email delivery via Resend if configured
    if (
      input.channel === 'email' &&
      targetEmail &&
      process.env.RESEND_API_KEY &&
      process.env.OTP_FROM_EMAIL
    ) {
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: process.env.OTP_FROM_EMAIL,
            to: [targetEmail],
            subject: 'NaviaGlobal Two-Step Verification Code',
            text: `Your NaviaGlobal two-step verification code is ${code}. It expires in 5 minutes.`,
          }),
        });
        if (resp.ok) {
          deliveryMode = 'live_email';
        }
      } catch {
        // Fallback to in-app dispatch preview below
      }
    }

    return {
      challengeId,
      channel: input.channel,
      targetMasked,
      deliveryMode,
      expiresInSeconds: 300,
      ...(deliveryMode === 'in_app_dispatch' ? { previewCode: code } : {}),
    };
  }

  verifyOtpChallenge(input: { uid: string; challengeId: string; code: string }): {
    ok: boolean;
    reason?: string;
  } {
    const ch = this.otpChallenges.get(input.challengeId);
    if (!ch || ch.uid !== input.uid) {
      return { ok: false, reason: 'Verification code session expired or invalid.' };
    }
    if (Date.now() > ch.expiresAtMs) {
      this.otpChallenges.delete(input.challengeId);
      return { ok: false, reason: 'Verification code expired. Request a new code.' };
    }
    ch.attempts += 1;
    if (ch.attempts > 5) {
      this.otpChallenges.delete(input.challengeId);
      return { ok: false, reason: 'Too many incorrect codes. Request a new code.' };
    }
    const candidateHash = crypto
      .createHash('sha256')
      .update(`${input.uid}:${String(input.code || '').trim()}`)
      .digest('hex');
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(ch.codeHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { ok: false, reason: 'Incorrect 6-digit verification code.' };
    }
    this.otpChallenges.delete(input.challengeId);
    this.markTwoStepSessionVerified(input.uid);
    return { ok: true };
  }
}
