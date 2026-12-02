import { auth } from '../firebase';

export interface PayPalGatewayStatus {
  configured: boolean;
  env: 'sandbox' | 'live';
  mode: 'paypal_live' | 'paypal_sandbox' | 'local_validation';
  ownerPaypalEmail: string;
  activeUpgradePayoutChannel: 'paypal' | 'mpesa';
  ownerMpesaDisplay: string;
  ownerMpesaLocal: string;
}

export const OWNER_PAYPAL_EMAIL = 'jacobsembele@gmail.com';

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

export function isValidPayPalEmail(raw: string): boolean {
  const email = String(raw || '').trim();
  return email.length >= 3 && email.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function fetchPayPalGatewayStatus(): Promise<PayPalGatewayStatus> {
  const headers = await getBearerHeaders(false);
  const res = await fetch('/api/paypal/status', { headers });
  if (!res.ok) {
    throw new Error('Unable to fetch PayPal gateway status.');
  }
  return (await res.json()) as PayPalGatewayStatus;
}

export async function syncPayPalOwnerConfig(payload: {
  paypalEmail?: string;
  upgradePayoutChannel?: 'paypal' | 'mpesa';
}): Promise<PayPalGatewayStatus> {
  const headers = await getBearerHeaders(true);
  const res = await fetch('/api/paypal/connect', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as PayPalGatewayStatus & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to connect PayPal payout account.');
  }
  return data;
}
