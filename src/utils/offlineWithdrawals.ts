import {
  generateSecureId,
  generateSecureToken,
  maskEmailValue,
  maskPhoneValue,
} from './securityValidation';

export type OfflineWithdrawalScope =
  | 'wallet_external'
  | 'savings_to_wallet'
  | 'admin_mpesa'
  | 'admin_paypal';

export type OfflineWithdrawalChannel =
  | 'mpesa'
  | 'paypal'
  | 'bank'
  | 'internal_wallet';

export interface OfflineWithdrawalItem {
  id: string;
  uid: string;
  scope: OfflineWithdrawalScope;
  channel: OfflineWithdrawalChannel;
  destination: string;
  amountUsd: number;
  amountKes?: number;
  voucherCode: string;
  status: 'queued_offline' | 'syncing' | 'synced' | 'failed';
  errorMsg?: string;
  receiptCode?: string;
  createdAtMs: number;
  syncedAtMs?: number;
}

export interface OfflineWalletSnapshot {
  uid: string;
  walletBalanceUsd: number;
  savingsBalanceUsd: number;
  savedMpesaPhone: string;
  paypalEmail: string;
  updatedAtMs: number;
}

export const OFFLINE_WITHDRAWALS_KEY = 'vg_offline_withdrawals_v1';
export const OFFLINE_WALLET_SNAPSHOT_KEY = 'vg_offline_wallet_snapshot_v1';
const KES_RATE = 129.5;

export function generateOfflineVoucherCode(): string {
  const ts = Date.now().toString().slice(-6);
  const rand = generateSecureToken(4);
  return `OFFW-${ts}-${rand}`;
}

export function readOfflineWalletSnapshot(
  uid?: string
): OfflineWalletSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(OFFLINE_WALLET_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineWalletSnapshot>;
    if (!parsed || typeof parsed.walletBalanceUsd !== 'number') return null;
    if (uid && parsed.uid && parsed.uid !== uid) return null;
    return {
      uid: String(parsed.uid || ''),
      walletBalanceUsd: Number(parsed.walletBalanceUsd || 0),
      savingsBalanceUsd: Number(parsed.savingsBalanceUsd || 0),
      savedMpesaPhone: '',
      paypalEmail: '',
      updatedAtMs: Number(parsed.updatedAtMs || Date.now()),
    };
  } catch {
    return null;
  }
}

export function saveOfflineWalletSnapshot(snapshot: OfflineWalletSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    const sanitized = {
      uid: snapshot.uid,
      walletBalanceUsd: snapshot.walletBalanceUsd,
      savingsBalanceUsd: snapshot.savingsBalanceUsd,
      savedMpesaHint: snapshot.savedMpesaPhone
        ? maskPhoneValue(snapshot.savedMpesaPhone)
        : '',
      paypalHint: snapshot.paypalEmail
        ? maskEmailValue(snapshot.paypalEmail)
        : '',
      updatedAtMs: snapshot.updatedAtMs,
    };
    localStorage.setItem(
      OFFLINE_WALLET_SNAPSHOT_KEY,
      JSON.stringify(sanitized)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function readOfflineWithdrawals(uid?: string): OfflineWithdrawalItem[] {
  if (typeof window === 'undefined') return [];
  try {
    // Purge any legacy plain-text withdrawal destinations stored in localStorage
    if (localStorage.getItem(OFFLINE_WITHDRAWALS_KEY)) {
      localStorage.removeItem(OFFLINE_WITHDRAWALS_KEY);
    }
    const raw = sessionStorage.getItem(OFFLINE_WITHDRAWALS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OfflineWithdrawalItem[];
    if (!Array.isArray(parsed)) return [];
    const list = parsed.filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.amountUsd === 'number' &&
        item.amountUsd > 0
    );
    if (uid) {
      return list.filter((item) => item.uid === uid);
    }
    return list;
  } catch {
    return [];
  }
}

function writeAllOfflineWithdrawals(items: OfflineWithdrawalItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(
      OFFLINE_WITHDRAWALS_KEY,
      JSON.stringify(items.slice(0, 100))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueueOfflineWithdrawal(params: {
  uid: string;
  scope: OfflineWithdrawalScope;
  channel: OfflineWithdrawalChannel;
  destination: string;
  amountUsd: number;
}): OfflineWithdrawalItem {
  const cleanUsd = Number(Math.max(0.01, params.amountUsd).toFixed(2));
  const item: OfflineWithdrawalItem = {
    id: generateSecureId('offw'),
    uid: params.uid,
    scope: params.scope,
    channel: params.channel,
    destination: params.destination.trim().slice(0, 140),
    amountUsd: cleanUsd,
    amountKes:
      params.channel === 'mpesa'
        ? Math.max(1, Math.round(cleanUsd * KES_RATE))
        : undefined,
    voucherCode: generateOfflineVoucherCode(),
    status: 'queued_offline',
    createdAtMs: Date.now(),
  };

  const existing = readOfflineWithdrawals();
  writeAllOfflineWithdrawals([item, ...existing]);
  return item;
}

export function updateOfflineWithdrawal(
  id: string,
  patch: Partial<OfflineWithdrawalItem>
): OfflineWithdrawalItem[] {
  const all = readOfflineWithdrawals();
  const next = all.map((item) =>
    item.id === id ? { ...item, ...patch } : item
  );
  writeAllOfflineWithdrawals(next);
  return next;
}

export function removeOfflineWithdrawal(id: string): OfflineWithdrawalItem[] {
  const all = readOfflineWithdrawals();
  const next = all.filter((item) => item.id !== id);
  writeAllOfflineWithdrawals(next);
  return next;
}

export function clearCompletedOfflineWithdrawals(
  uid?: string
): OfflineWithdrawalItem[] {
  const all = readOfflineWithdrawals();
  const next = all.filter(
    (item) =>
      (uid ? item.uid !== uid : false) ||
      (item.status !== 'synced' && item.status !== 'failed')
  );
  writeAllOfflineWithdrawals(next);
  return next;
}

export function getPendingOfflineTotals(uid: string): {
  walletExternalUsd: number;
  savingsToWalletUsd: number;
  adminSettlementUsd: number;
  pendingCount: number;
} {
  const mine = readOfflineWithdrawals(uid).filter(
    (item) => item.status === 'queued_offline' || item.status === 'syncing'
  );
  let walletExternalUsd = 0;
  let savingsToWalletUsd = 0;
  let adminSettlementUsd = 0;

  for (const item of mine) {
    if (item.scope === 'wallet_external') {
      walletExternalUsd += item.amountUsd;
    } else if (item.scope === 'savings_to_wallet') {
      savingsToWalletUsd += item.amountUsd;
    } else {
      adminSettlementUsd += item.amountUsd;
    }
  }

  return {
    walletExternalUsd: Number(walletExternalUsd.toFixed(2)),
    savingsToWalletUsd: Number(savingsToWalletUsd.toFixed(2)),
    adminSettlementUsd: Number(adminSettlementUsd.toFixed(2)),
    pendingCount: mine.length,
  };
}
