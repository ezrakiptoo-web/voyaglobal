import { auth } from '../firebase';
import type { BiometricCredentialRecord } from '../types';
import { generateSecureId } from './securityValidation';

const CLIENT_DEVICE_ID_KEY = 'vg_device_fingerprint_id_v1';

export function isWebAuthnSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.credentials) &&
    typeof navigator.credentials.create === 'function' &&
    typeof navigator.credentials.get === 'function'
  );
}

export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  if (!isWebAuthnSupported()) return false;
  try {
    if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
      return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
    return true;
  } catch {
    return false;
  }
}

export function getCurrentDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Unknown Device';
  const ua = navigator.userAgent || '';
  const platform =
    /iPhone|iPad|iPod/i.test(ua)
      ? 'iPhone / iPad (Face ID / Touch ID)'
      : /Android/i.test(ua)
        ? 'Android Device (Fingerprint / Face)'
        : /Mac OS X/i.test(ua)
          ? 'macOS (Touch ID)'
          : /Windows/i.test(ua)
            ? 'Windows (Windows Hello)'
            : 'Linux / Desktop Browser';
  const browser =
    /Edg\//i.test(ua)
      ? 'Edge'
      : /Chrome\//i.test(ua)
        ? 'Chrome'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : /Firefox\//i.test(ua)
            ? 'Firefox'
            : 'Browser';
  return `${platform} · ${browser}`.slice(0, 96);
}

export function getOrCreateClientDeviceId(): string {
  if (typeof window === 'undefined') return 'server-device';
  const existing = window.localStorage.getItem(CLIENT_DEVICE_ID_KEY);
  if (existing && existing.length >= 8) return existing;
  const created = generateSecureId('dev');
  window.localStorage.setItem(CLIENT_DEVICE_ID_KEY, created);
  return created;
}

function base64UrlToUint8Array(b64Url: string): Uint8Array {
  const padded = b64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const raw = window.atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    out[i] = raw.charCodeAt(i);
  }
  return out;
}

function arrayBufferToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return window
    .btoa(bin)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function arrayBufferToBase64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return window.btoa(bin);
}

async function fetchWebAuthnChallenge(): Promise<{
  challengeId: string;
  challengeB64Url: string;
}> {
  const token = await auth.currentUser?.getIdToken().catch(() => undefined);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch('/api/security/webauthn/challenge', {
    method: 'POST',
    headers,
    body: JSON.stringify({ purpose: 'biometric_security' }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    challengeId?: string;
    challengeB64Url?: string;
    error?: string;
  };
  if (!res.ok || !data.challengeId || !data.challengeB64Url) {
    throw new Error(data.error || 'Unable to start biometric challenge.');
  }
  return {
    challengeId: data.challengeId,
    challengeB64Url: data.challengeB64Url,
  };
}

function explainWebAuthnError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err);
  if (/NotAllowedError/i.test(msg) || /cancelled|timed out|abort/i.test(msg)) {
    return new Error(
      'Biometric prompt was cancelled or blocked. If you are viewing inside an embedded preview iframe, open NaviaGlobal in a full browser tab to register/use Fingerprint or Face ID, or confirm with your 4-digit PIN.'
    );
  }
  if (/SecurityError|publickey-credentials|permissions/i.test(msg)) {
    return new Error(
      'This browser frame restricts WebAuthn passkeys. Open the app in its own tab or enter your 4-digit PIN instead.'
    );
  }
  return new Error(msg || 'Biometric verification failed.');
}

export async function enrollPlatformBiometric(payload: {
  uid: string;
  userEmail: string;
  displayName: string;
}): Promise<BiometricCredentialRecord> {
  if (!isWebAuthnSupported()) {
    throw new Error(
      'This browser or device does not support WebAuthn Fingerprint / Face ID passkeys.'
    );
  }

  const { challengeB64Url } = await fetchWebAuthnChallenge();
  const challengeBytes = base64UrlToUint8Array(challengeB64Url);
  const userIdBytes = new TextEncoder().encode(payload.uid.slice(0, 48));

  try {
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: challengeBytes.buffer as ArrayBuffer,
        rp: {
          name: 'NaviaGlobal',
          id: window.location.hostname || undefined,
        },
        user: {
          id: userIdBytes.buffer as ArrayBuffer,
          name: payload.userEmail || `${payload.uid}@naviaglobal.app`,
          displayName: payload.displayName || 'NaviaGlobal Traveler',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256 (ECDSA P-256)
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      throw new Error('No biometric passkey returned by device.');
    }

    const response = credential.response as AuthenticatorAttestationResponse & {
      getPublicKey?: () => ArrayBuffer | null;
      getPublicKeyAlgorithm?: () => number;
    };

    const spkiBuf = typeof response.getPublicKey === 'function' ? response.getPublicKey() : null;
    if (!spkiBuf) {
      throw new Error(
        'Your browser returned a credential without an exportable ECDSA P-256 public key. Please update your browser or use your 4-digit PIN.'
      );
    }

    const publicKeySpkiB64 = arrayBufferToBase64(spkiBuf);
    const credIdB64Url = credential.id || arrayBufferToBase64Url(credential.rawId);

    return {
      id: credIdB64Url.slice(0, 256),
      publicKeySpkiB64,
      deviceLabel: getCurrentDeviceLabel(),
      createdAtMs: Date.now(),
    };
  } catch (err) {
    throw explainWebAuthnError(err);
  }
}

export async function authenticatePlatformBiometric(
  storedCredentials: BiometricCredentialRecord[]
): Promise<{
  verified: boolean;
  credentialId: string;
  deviceLabel: string;
}> {
  if (!isWebAuthnSupported()) {
    throw new Error(
      'WebAuthn biometrics are unavailable on this browser. Please enter your 4-digit PIN or account password.'
    );
  }
  if (!storedCredentials || storedCredentials.length === 0) {
    throw new Error(
      'No Fingerprint / Face ID passkey is registered on your account yet. Enroll biometrics in Security Settings first.'
    );
  }

  const { challengeId, challengeB64Url } = await fetchWebAuthnChallenge();
  const challengeBytes = base64UrlToUint8Array(challengeB64Url);

  try {
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: challengeBytes.buffer as ArrayBuffer,
        rpId: window.location.hostname || undefined,
        allowCredentials: storedCredentials.map((cred) => ({
          type: 'public-key' as const,
          id: base64UrlToUint8Array(cred.id).buffer as ArrayBuffer,
        })),
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      throw new Error('Biometric verification did not complete.');
    }

    const response = assertion.response as AuthenticatorAssertionResponse;
    const matchedCred =
      storedCredentials.find((c) => c.id === assertion.id) || storedCredentials[0];

    const token = await auth.currentUser?.getIdToken().catch(() => undefined);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const verifyRes = await fetch('/api/security/webauthn/verify', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        challengeId,
        credentialId: assertion.id,
        publicKeySpkiB64: matchedCred.publicKeySpkiB64,
        authenticatorDataB64Url: arrayBufferToBase64Url(response.authenticatorData),
        clientDataJSONB64Url: arrayBufferToBase64Url(response.clientDataJSON),
        signatureB64Url: arrayBufferToBase64Url(response.signature),
      }),
    });

    const verifyData = (await verifyRes.json().catch(() => ({}))) as {
      verified?: boolean;
      error?: string;
    };

    if (!verifyRes.ok || !verifyData.verified) {
      throw new Error(
        verifyData.error || 'Server could not verify biometric signature.'
      );
    }

    return {
      verified: true,
      credentialId: assertion.id,
      deviceLabel: matchedCred.deviceLabel,
    };
  } catch (err) {
    throw explainWebAuthnError(err);
  }
}
