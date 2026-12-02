const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateBase32Secret(length = 20): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let secret = '';
  for (let i = 0; i < length; i += 1) {
    secret += BASE32_ALPHABET[bytes[i] % BASE32_ALPHABET.length];
  }
  return secret;
}

function base32ToBytes(base32: string): Uint8Array {
  const cleaned = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const ch of cleaned) {
    const val = BASE32_ALPHABET.indexOf(ch);
    if (val === -1) continue;
    bits += val.toString(2).padStart(5, '0');
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  return new Uint8Array(bytes);
}

export function buildOtpAuthUri(
  email: string,
  secret: string,
  issuer = 'VoyaGlobal'
): string {
  const cleanIssuer = encodeURIComponent(issuer);
  const cleanAccount = encodeURIComponent(email || 'traveler@voyaglobal.app');
  const cleanSecret = encodeURIComponent(secret.replace(/\s+/g, '').toUpperCase());
  return `otpauth://totp/${cleanIssuer}:${cleanAccount}?secret=${cleanSecret}&issuer=${cleanIssuer}&algorithm=SHA1&digits=6&period=30`;
}

export function getSecondsRemainingInPeriod(periodSeconds = 30): number {
  const nowSec = Math.floor(Date.now() / 1000);
  return periodSeconds - (nowSec % periodSeconds);
}

export async function generateTotpCode(
  secret: string,
  forTimeMs = Date.now(),
  periodSeconds = 30
): Promise<string> {
  const keyBytes = base32ToBytes(secret);
  if (keyBytes.length === 0) return '000000';

  const counter = Math.floor(forTimeMs / 1000 / periodSeconds);
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  view.setUint32(0, high, false);
  view.setUint32(4, low, false);

  const rawBuffer = keyBytes.buffer.slice(
    keyBytes.byteOffset,
    keyBytes.byteOffset + keyBytes.byteLength
  ) as ArrayBuffer;

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    rawBuffer,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );

  const signature = new Uint8Array(
    await crypto.subtle.sign('HMAC', cryptoKey, counterBuf)
  );
  const offset = signature[signature.length - 1] & 0x0f;
  const binary =
    ((signature[offset] & 0x7f) << 24) |
    ((signature[offset + 1] & 0xff) << 16) |
    ((signature[offset + 2] & 0xff) << 8) |
    (signature[offset + 3] & 0xff);

  return (binary % 1_000_000).toString().padStart(6, '0');
}

export async function verifyTotpCode(
  secret: string,
  candidateCode: string,
  windowSteps = 1
): Promise<boolean> {
  const clean = candidateCode.replace(/\D/g, '');
  if (clean.length !== 6) return false;

  const nowMs = Date.now();
  for (let delta = -windowSteps; delta <= windowSteps; delta += 1) {
    const expected = await generateTotpCode(secret, nowMs + delta * 30_000);
    if (expected === clean) return true;
  }
  return false;
}
