import { auth } from '../firebase';

export interface MpesaGatewayStatus {
  stkConfigured: boolean;
  b2cConfigured: boolean;
  env: 'sandbox' | 'production';
  mode: 'daraja_live' | 'daraja_sandbox' | 'local_validation';
  shortcodeMasked: string | null;
  transactionType: string;
  callbackUrl: string;
  b2cResultUrl: string;
  b2cTimeoutUrl?: string;
  kesRate: number;
  ownerMpesaDisplay?: string;
  ownerMpesaLocal?: string;
  activeUpgradePayoutChannel?: 'paypal' | 'mpesa';
  missingStkVars?: string[];
  missingB2cVars?: string[];
}

const AUTO_SETTLE_ALL_STORAGE_KEY = 'vg_daraja_auto_settle_all_v1';

export function readAutoSettleAllOwnerRevenue(): boolean {
  if (typeof window === 'undefined') return true;
  const raw = window.localStorage.getItem(AUTO_SETTLE_ALL_STORAGE_KEY);
  return raw === 'false' ? false : true;
}

export function writeAutoSettleAllOwnerRevenue(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(AUTO_SETTLE_ALL_STORAGE_KEY, enabled ? 'true' : 'false');
}

export interface MpesaConnectionTestResult {
  ok: boolean;
  configured: boolean;
  env: 'sandbox' | 'production';
  mode: 'daraja_live' | 'daraja_sandbox' | 'local_validation';
  stkConfigured: boolean;
  b2cConfigured: boolean;
  shortcodeMasked?: string | null;
  missingStkVars?: string[];
  missingB2cVars?: string[];
  message?: string;
  error?: string;
}

export const SAMPLE_MPESA_PHONE = '+254712345678';

async function getBearerHeaders(includeJson = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  const token = await auth.currentUser?.getIdToken().catch(() => undefined);
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function normalizeMpesaPhoneInput(raw: string): {
  valid: boolean;
  msisdn: string;
  displayPhone: string;
  isKenyaMsisdn: boolean;
  isSampleDefault: boolean;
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
  const valid =
    isKenyaMsisdn ||
    (/^\d{9,15}$/.test(digitsOnly) && /^\+?[0-9\s\-()]{9,20}$/.test(trimmed));
  const displayPhone = isKenyaMsisdn ? `+${msisdn}` : trimmed;
  const isSampleDefault =
    displayPhone === SAMPLE_MPESA_PHONE || msisdn === '254712345678';

  return {
    valid,
    msisdn,
    displayPhone,
    isKenyaMsisdn,
    isSampleDefault,
  };
}

export async function fetchMpesaGatewayStatus(): Promise<MpesaGatewayStatus> {
  const headers = await getBearerHeaders(false);
  const res = await fetch('/api/mpesa/status', { headers });
  if (!res.ok) {
    throw new Error('Unable to fetch M-Pesa gateway status.');
  }
  return (await res.json()) as MpesaGatewayStatus;
}

export async function syncMpesaOwnerConfig(payload: {
  mpesaPhone?: string;
  upgradePayoutChannel?: 'mpesa' | 'paypal';
}): Promise<MpesaGatewayStatus> {
  const headers = await getBearerHeaders(true);
  const res = await fetch('/api/mpesa/connect', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as MpesaGatewayStatus & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Could not update M-Pesa Daraja configuration.');
  }
  return data;
}

export async function testMpesaDarajaConnection(): Promise<MpesaConnectionTestResult> {
  const headers = await getBearerHeaders(true);
  const res = await fetch('/api/mpesa/test-connection', {
    method: 'POST',
    headers,
  });
  const data = (await res.json().catch(() => ({}))) as MpesaConnectionTestResult;
  return {
    ok: Boolean(data.ok && res.ok),
    configured: Boolean(data.configured),
    env: data.env || 'sandbox',
    mode: data.mode || 'local_validation',
    stkConfigured: Boolean(data.stkConfigured),
    b2cConfigured: Boolean(data.b2cConfigured),
    shortcodeMasked: data.shortcodeMasked ?? null,
    missingStkVars: data.missingStkVars || [],
    missingB2cVars: data.missingB2cVars || [],
    message: data.message,
    error: data.error,
  };
}

export async function pollStkPushCompletion(
  checkoutRequestId: string,
  onProgress?: (message: string) => void
): Promise<{
  receiptCode: string;
  resultDesc: string;
}> {
  const maxAttempts = 24; // ~60 seconds total at 2.5s intervals
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    onProgress?.(
      `M-Pesa STK prompt sent. Enter your M-Pesa PIN on your phone (${attempt}/${maxAttempts})...`
    );

    await new Promise((resolve) => setTimeout(resolve, 2500));

    const res = await fetch('/api/mpesa/stkquery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkoutRequestId }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      status?: 'pending' | 'completed' | 'failed';
      resultDesc?: string;
      mpesaReceiptNumber?: string;
    };

    if (data.status === 'completed') {
      return {
        receiptCode: (data.mpesaReceiptNumber || checkoutRequestId).slice(0, 38),
        resultDesc: data.resultDesc || 'M-Pesa payment confirmed.',
      };
    }

    if (data.status === 'failed') {
      throw new Error(
        data.resultDesc || 'M-Pesa transaction was cancelled or failed on the handset.'
      );
    }
  }

  throw new Error(
    'Timed out waiting for M-Pesa PIN confirmation. Check your phone and try again.'
  );
}
