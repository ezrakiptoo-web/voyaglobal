import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Fingerprint,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type { BiometricCredentialRecord } from '../types';
import { verifySecuritySecret } from './PaymentPinPasswordModal';
import { authenticatePlatformBiometric, isWebAuthnSupported } from '../utils/webauthn';

interface AppLockOverlayProps {
  locked: boolean;
  userEmail: string;
  displayName: string;
  biometricEnabled: boolean;
  biometricCredentials: BiometricCredentialRecord[];
  hasPaymentPin: boolean;
  storedPinHash: string;
  hasAccountPassword: boolean;
  storedPasswordHash: string;
  onUnlock: () => void;
  onGoogleReauthUnlock: () => Promise<void>;
  onOpenSecuritySettings?: (tab?: 'pin' | 'password') => void;
  onSignOut: () => void;
}

export function AppLockOverlay({
  locked,
  userEmail,
  displayName,
  biometricEnabled,
  biometricCredentials,
  hasPaymentPin,
  storedPinHash,
  hasAccountPassword,
  storedPasswordHash,
  onUnlock,
  onGoogleReauthUnlock,
  onOpenSecuritySettings,
  onSignOut,
}: AppLockOverlayProps) {
  const canBiometric =
    biometricEnabled && biometricCredentials.length > 0 && isWebAuthnSupported();

  const [mode, setMode] = useState<'pin' | 'password'>(
    hasPaymentPin ? 'pin' : hasAccountPassword ? 'password' : 'pin'
  );
  const [pinInput, setPinInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntilMs, setLockedUntilMs] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    if (!locked) {
      setPinInput('');
      setPasswordInput('');
      setError(null);
      setBusy(false);
    } else {
      setMode(hasPaymentPin ? 'pin' : hasAccountPassword ? 'password' : 'pin');
    }
  }, [locked, hasPaymentPin, hasAccountPassword]);

  useEffect(() => {
    if (!lockedUntilMs || lockedUntilMs <= Date.now()) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [lockedUntilMs]);

  if (!locked) return null;

  const isTimedLockout = lockedUntilMs > nowMs;
  const lockoutSeconds = isTimedLockout
    ? Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 1000))
    : 0;

  const registerFailure = (label: string) => {
    const next = failedAttempts + 1;
    setFailedAttempts(next);
    if (next >= 5) {
      setLockedUntilMs(Date.now() + 30000);
      setNowMs(Date.now());
      setFailedAttempts(0);
      setError('Too many failed unlock attempts. Locked for 30 seconds — or use Fingerprint / Google Re-Auth.');
    } else {
      setError(`Incorrect ${label} (${5 - next} attempt${5 - next === 1 ? '' : 's'} left).`);
    }
  };

  const handleBiometricUnlock = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await authenticatePlatformBiometric(biometricCredentials);
      if (res.verified) {
        setFailedAttempts(0);
        onUnlock();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Biometric unlock could not complete.');
    } finally {
      setBusy(false);
    }
  };

  const handlePinUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isTimedLockout) return;
    if (!/^\d{4}$/.test(pinInput)) {
      setError('Enter your 4-digit PIN.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const ok = await verifySecuritySecret('pin', pinInput, storedPinHash);
      if (!ok) {
        setPinInput('');
        registerFailure('4-digit PIN');
        return;
      }
      setFailedAttempts(0);
      setPinInput('');
      onUnlock();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isTimedLockout) return;
    if (!passwordInput) {
      setError('Enter your security password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const ok = await verifySecuritySecret('password', passwordInput, storedPasswordHash);
      if (!ok) {
        setPasswordInput('');
        registerFailure('password');
        return;
      }
      setFailedAttempts(0);
      setPasswordInput('');
      onUnlock();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify password.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotGoogleUnlock = async () => {
    setBusy(true);
    setError(null);
    try {
      await onGoogleReauthUnlock();
      onUnlock();
      onOpenSecuritySettings?.(mode);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google verification popup was cancelled or blocked.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] bg-neutral-950/95 backdrop-blur-xl flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="NaviaGlobal App Lock"
    >
      <div className="w-full max-w-md rounded-2xl border border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl overflow-hidden">
        <div className="px-6 py-5 border-b border-neutral-200 dark:border-orange-500/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-600 text-white flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                NaviaGlobal Locked
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate max-w-[230px]">
                {displayName} · {userEmail}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:text-red-500 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign out</span>
          </button>
        </div>

        <div className="p-6 space-y-5">
          {canBiometric && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleBiometricUnlock()}
              className="w-full py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Fingerprint className="w-5 h-5" />
              <span>{busy ? 'Checking Biometrics...' : 'Unlock with Fingerprint / Face ID'}</span>
            </button>
          )}

          {hasPaymentPin && hasAccountPassword && (
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-neutral-800 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('pin');
                  setError(null);
                }}
                className={`py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  mode === 'pin'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>4-Digit PIN</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('password');
                  setError(null);
                }}
                className={`py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  mode === 'password'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Password</span>
              </button>
            </div>
          )}

          {mode === 'pin' && hasPaymentPin ? (
            <form onSubmit={handlePinUnlock} className="space-y-3">
              <label className="block text-center text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Enter your 4-Digit PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pinInput}
                disabled={busy || isTimedLockout}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                autoFocus
                className="w-full py-3 px-4 text-center font-mono text-2xl font-bold tracking-[0.5em] rounded-xl border border-neutral-300 dark:border-orange-500/35 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <button
                type="submit"
                disabled={busy || isTimedLockout || pinInput.length !== 4}
                className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
                <span>Unlock With PIN</span>
              </button>
            </form>
          ) : hasAccountPassword ? (
            <form onSubmit={handlePasswordUnlock} className="space-y-3">
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Enter your Account Security Password
              </label>
              <input
                type="password"
                value={passwordInput}
                disabled={busy || isTimedLockout}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter saved security password"
                autoFocus
                className="w-full py-2.5 px-3.5 rounded-xl border border-neutral-300 dark:border-orange-500/35 bg-neutral-50 dark:bg-black text-sm text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <button
                type="submit"
                disabled={busy || isTimedLockout || !passwordInput}
                className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
                <span>Unlock With Password</span>
              </button>
            </form>
          ) : (
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-xs text-center space-y-3">
              <p className="text-neutral-600 dark:text-neutral-300">
                No PIN or local password set yet. Verify your Google session to unlock and configure App Lock.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleForgotGoogleUnlock()}
                className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 text-white font-bold cursor-pointer"
              >
                Verify Google Account &amp; Unlock
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                {isTimedLockout
                  ? `Locked for ${lockoutSeconds}s due to incorrect attempts.`
                  : error}
              </span>
            </div>
          )}

          <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1 text-[11px] text-neutral-500 dark:text-neutral-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>5-attempt lockout protection active</span>
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleForgotGoogleUnlock()}
              className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
            >
              Forgot PIN / Password? Reset via Google
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
