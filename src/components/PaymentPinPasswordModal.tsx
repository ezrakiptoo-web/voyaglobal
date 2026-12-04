import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Delete,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldCheck,
  Smartphone,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type { AppLockTimeout, BiometricCredentialRecord } from '../types';
import {
  authenticatePlatformBiometric,
  enrollPlatformBiometric,
  isPlatformAuthenticatorAvailable,
  isWebAuthnSupported,
} from '../utils/webauthn';

const KES_RATE = 129.5;

export async function hashSecuritySecret(
  kind: 'pin' | 'password',
  value: string
): Promise<string> {
  const res = await fetch('/api/security/secret-hash', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, value }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    hash?: string;
    error?: string;
  };
  if (!res.ok || !data.hash) {
    throw new Error(data.error || `Unable to secure ${kind}.`);
  }
  return data.hash;
}

export async function verifySecuritySecret(
  kind: 'pin' | 'password',
  candidate: string,
  storedHash: string
): Promise<boolean> {
  if (!storedHash) return false;
  const res = await fetch('/api/security/secret-verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind, candidate, storedHash }),
  });
  const data = (await res.json().catch(() => ({}))) as { valid?: boolean };
  return Boolean(res.ok && data.valid);
}

export function evaluatePasswordStrength(password: string): {
  score: number;
  label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  checks: Array<{ id: string; label: string; ok: boolean }>;
} {
  const checks = [
    { id: 'len6', label: 'At least 6 characters', ok: password.length >= 6 },
    { id: 'len8', label: '8+ characters recommended', ok: password.length >= 8 },
    { id: 'upper', label: 'Uppercase letter (A-Z)', ok: /[A-Z]/.test(password) },
    { id: 'lower', label: 'Lowercase letter (a-z)', ok: /[a-z]/.test(password) },
    { id: 'num', label: 'Number (0-9)', ok: /[0-9]/.test(password) },
    {
      id: 'sym',
      label: 'Symbol (!@#$...)',
      ok: /[^A-Za-z0-9]/.test(password),
    },
  ];
  const score = checks.filter((c) => c.ok).length;
  const label: 'Weak' | 'Fair' | 'Good' | 'Strong' =
    score >= 5 ? 'Strong' : score >= 4 ? 'Good' : score >= 2 ? 'Fair' : 'Weak';
  return { score, label, checks };
}

/* -------------------------------------------------------------------------- */
/* 4-Digit PIN Input Strip (reusable, accessible, keyboard + touch friendly)  */
/* -------------------------------------------------------------------------- */
interface FourDigitPinInputProps {
  value: string;
  onChange: (next: string) => void;
  masked: boolean;
  onToggleMask: () => void;
  disabled?: boolean;
  autoFocus?: boolean;
  idPrefix?: string;
  showKeypad?: boolean;
}

function FourDigitPinInput({
  value,
  onChange,
  masked,
  onToggleMask,
  disabled = false,
  autoFocus = false,
  idPrefix = 'pin-digit',
  showKeypad = false,
}: FourDigitPinInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = [
    value[0] || '',
    value[1] || '',
    value[2] || '',
    value[3] || '',
  ];

  useEffect(() => {
    if (autoFocus) {
      const t = window.setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 40);
      return () => window.clearTimeout(t);
    }
  }, [autoFocus]);

  const setDigitAt = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (clean.length > 1) {
      const sliced = clean.slice(0, 4);
      onChange(sliced);
      const nextIdx = Math.min(3, sliced.length);
      inputRefs.current[nextIdx]?.focus();
      return;
    }
    const arr = [value[0] || '', value[1] || '', value[2] || '', value[3] || ''];
    arr[idx] = clean;
    const joined = arr.join('').slice(0, 4);
    onChange(joined);
    if (clean && idx < 3) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[idx]) {
        const arr = [...digits];
        arr[idx] = '';
        onChange(arr.join(''));
      } else if (idx > 0) {
        const arr = [...digits];
        arr[idx - 1] = '';
        onChange(arr.join(''));
        inputRefs.current[idx - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 3) {
      inputRefs.current[idx + 1]?.focus();
    }
  };

  const pushKeypadDigit = (d: string) => {
    if (disabled || value.length >= 4) return;
    onChange(`${value}${d}`.slice(0, 4));
  };

  const popKeypadDigit = () => {
    if (disabled || value.length === 0) return;
    onChange(value.slice(0, -1));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-center gap-2.5">
        {[0, 1, 2, 3].map((idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            id={`${idPrefix}-${idx}`}
            type={masked ? 'password' : 'text'}
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={4}
            disabled={disabled}
            value={digits[idx]}
            onChange={(e) => setDigitAt(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            aria-label={`PIN digit ${idx + 1}`}
            placeholder="•"
            className="w-12 h-13 text-center font-mono text-xl font-bold rounded-xl border border-neutral-300 dark:border-orange-500/35 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white tabular-nums focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500"
          />
        ))}
        <button
          type="button"
          onClick={onToggleMask}
          aria-label={masked ? 'Show PIN digits' : 'Hide PIN digits'}
          className="p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
        >
          {masked ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </button>
      </div>

      {showKeypad && (
        <div className="grid grid-cols-3 gap-1.5 max-w-[230px] mx-auto pt-1">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              disabled={disabled || value.length >= 4}
              onClick={() => pushKeypadDigit(d)}
              className="py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:border-orange-400 font-mono text-sm font-bold text-neutral-900 dark:text-white cursor-pointer disabled:opacity-40"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            disabled={disabled || value.length === 0}
            onClick={() => onChange('')}
            className="py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs font-semibold text-neutral-600 dark:text-neutral-300 cursor-pointer disabled:opacity-40"
          >
            Clear
          </button>
          <button
            type="button"
            disabled={disabled || value.length >= 4}
            onClick={() => pushKeypadDigit('0')}
            className="py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 hover:border-orange-400 font-mono text-sm font-bold text-neutral-900 dark:text-white cursor-pointer disabled:opacity-40"
          >
            0
          </button>
          <button
            type="button"
            disabled={disabled || value.length === 0}
            onClick={popKeypadDigit}
            aria-label="Backspace PIN digit"
            className="py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 flex items-center justify-center text-neutral-700 dark:text-neutral-200 cursor-pointer disabled:opacity-40"
          >
            <Delete className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal 1: 4-Digit Payment PIN Challenge Before Sending Money                */
/* -------------------------------------------------------------------------- */
export interface PaymentPinChallengeRequest {
  title: string;
  amountUsd: number;
  subtitle?: string;
  fundingSourceLabel?: string;
}

interface PaymentPinChallengeModalProps {
  open: boolean;
  request: PaymentPinChallengeRequest | null;
  storedPinHash: string;
  biometricEnabled?: boolean;
  biometricCredentials?: BiometricCredentialRecord[];
  onConfirmSuccess: () => void;
  onCancel: () => void;
  onOpenManagePin?: () => void;
}

export function PaymentPinChallengeModal({
  open,
  request,
  storedPinHash,
  biometricEnabled = false,
  biometricCredentials = [],
  onConfirmSuccess,
  onCancel,
  onOpenManagePin,
}: PaymentPinChallengeModalProps) {
  const [pin, setPin] = useState('');
  const [masked, setMasked] = useState(true);
  const [busy, setBusy] = useState(false);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntilMs, setLockedUntilMs] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());
  const canBiometric =
    biometricEnabled && biometricCredentials.length > 0 && isWebAuthnSupported();

  useEffect(() => {
    if (!open) {
      setPin('');
      setError(null);
      setBusy(false);
      setBiometricBusy(false);
      return;
    }
    setPin('');
    setError(null);
  }, [open, request]);

  useEffect(() => {
    if (!lockedUntilMs || lockedUntilMs <= Date.now()) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [lockedUntilMs]);

  if (!open || !request) return null;

  const handleBiometricConfirm = async () => {
    if (!canBiometric) return;
    setBiometricBusy(true);
    setError(null);
    try {
      const res = await authenticatePlatformBiometric(biometricCredentials);
      if (res.verified) {
        setFailedAttempts(0);
        setPin('');
        onConfirmSuccess();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Biometric confirmation cancelled.');
    } finally {
      setBiometricBusy(false);
    }
  };

  const isLockedOut = lockedUntilMs > nowMs;
  const lockoutSeconds = isLockedOut
    ? Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 1000))
    : 0;
  const kesEstimate = Math.round(request.amountUsd * KES_RATE);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedOut) return;
    if (!/^\d{4}$/.test(pin)) {
      setError('Enter your 4-digit Payment PIN to confirm this transaction.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const valid = await verifySecuritySecret('pin', pin, storedPinHash);
      if (!valid) {
        const nextFails = failedAttempts + 1;
        setFailedAttempts(nextFails);
        setPin('');
        if (nextFails >= 5) {
          setLockedUntilMs(Date.now() + 30000);
          setNowMs(Date.now());
          setFailedAttempts(0);
          setError('Too many incorrect PIN attempts. Wait 30 seconds before trying again.');
        } else {
          setError(
            `Incorrect 4-digit Payment PIN (${5 - nextFails} attempt${
              5 - nextFails === 1 ? '' : 's'
            } left).`
          );
        }
        return;
      }
      setFailedAttempts(0);
      setPin('');
      onConfirmSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify PIN right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm Payment with 4-Digit PIN"
    >
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-orange-500/35 bg-white dark:bg-neutral-950 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-orange-500/20 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                Confirm Payment With 4-Digit PIN
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Enter your personal 4-digit PIN to authorize sending money
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel payment confirmation"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/25 space-y-1.5 text-xs">
            <div className="font-semibold text-neutral-950 dark:text-white">
              {request.title}
            </div>
            {request.subtitle && (
              <div className="text-neutral-600 dark:text-neutral-300">
                {request.subtitle}
              </div>
            )}
            <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-emerald-200/70 dark:border-emerald-500/20">
              <span className="text-[11px] text-neutral-600 dark:text-neutral-400">
                {request.fundingSourceLabel || 'Selected Balance'}
              </span>
              <div className="text-right font-mono tabular-nums">
                <span className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                  ${request.amountUsd.toFixed(2)} USD
                </span>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400 ml-1.5">
                  (KES {kesEstimate.toLocaleString()})
                </span>
              </div>
            </div>
          </div>

          {canBiometric && (
            <div className="space-y-2">
              <button
                type="button"
                disabled={busy || biometricBusy}
                onClick={() => void handleBiometricConfirm()}
                className="w-full py-2.5 px-4 rounded-xl bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Fingerprint className="w-4 h-4" />
                <span>
                  {biometricBusy
                    ? 'Verifying Fingerprint / Face ID...'
                    : 'Confirm Instant with Fingerprint / Face ID'}
                </span>
              </button>
              <div className="text-center text-[10px] font-medium uppercase tracking-wider text-neutral-400">
                or type your 4-digit Payment PIN
              </div>
            </div>
          )}

          <div className="space-y-2">
            <div className="text-center text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Enter 4-Digit Payment PIN
            </div>
            <FourDigitPinInput
              value={pin}
              onChange={setPin}
              masked={masked}
              onToggleMask={() => setMasked((m) => !m)}
              disabled={busy || biometricBusy || isLockedOut}
              autoFocus={!canBiometric}
              idPrefix="challenge-pin"
              showKeypad
            />
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                {isLockedOut
                  ? `Locked for ${lockoutSeconds}s due to multiple incorrect attempts.`
                  : error}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
            {onOpenManagePin ? (
              <button
                type="button"
                onClick={() => {
                  onCancel();
                  onOpenManagePin();
                }}
                className="text-[11px] font-medium text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
              >
                Forgot PIN?
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || isLockedOut || pin.length !== 4}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {busy ? 'Verifying PIN...' : 'Confirm & Send Money'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal 2: Manage 4-Digit Payment PIN & Check / Manage Account Password      */
/* -------------------------------------------------------------------------- */
interface SecurityPinPasswordModalProps {
  open: boolean;
  initialTab?: 'pin' | 'password' | 'biometrics';
  uid?: string;
  displayName?: string;
  email: string;
  emailVerified: boolean;
  providerLabel: string;
  paymentPinEnabled: boolean;
  hasPaymentPin: boolean;
  storedPinHash: string;
  pinUpdatedAtMs?: number;
  hasAccountPassword: boolean;
  storedPasswordHash: string;
  passwordUpdatedAtMs?: number;
  biometricEnabled?: boolean;
  biometricCredentials?: BiometricCredentialRecord[];
  appLockTimeout?: AppLockTimeout;
  onClose: () => void;
  onSaveCredentials: (patch: {
    paymentPinEnabled?: boolean;
    paymentPinHash?: string;
    pinUpdatedAtMs?: number;
    accountPasswordHash?: string;
    passwordUpdatedAtMs?: number;
    biometricEnabled?: boolean;
    biometricCredentials?: BiometricCredentialRecord[];
  }) => Promise<void>;
  onSaveAppLockTimeout?: (timeout: AppLockTimeout) => Promise<void>;
  onGoogleReauthVerify?: () => Promise<void>;
}

export function SecurityPinPasswordModal({
  open,
  initialTab = 'pin',
  uid = '',
  displayName = 'Traveler',
  email,
  emailVerified,
  providerLabel,
  paymentPinEnabled,
  hasPaymentPin,
  storedPinHash,
  pinUpdatedAtMs,
  hasAccountPassword,
  storedPasswordHash,
  passwordUpdatedAtMs,
  biometricEnabled = false,
  biometricCredentials = [],
  appLockTimeout = 'off',
  onClose,
  onSaveCredentials,
  onSaveAppLockTimeout,
  onGoogleReauthVerify,
}: SecurityPinPasswordModalProps) {
  const [activeTab, setActiveTab] = useState<'pin' | 'password' | 'biometrics'>(initialTab);
  const [platformBioAvailable, setPlatformBioAvailable] = useState<boolean>(isWebAuthnSupported());
  const [recoveryVerifiedFor, setRecoveryVerifiedFor] = useState<'pin' | 'password' | null>(null);

  // PIN form state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [testPin, setTestPin] = useState('');
  const [pinMasked, setPinMasked] = useState(true);
  const [enableOnSave, setEnableOnSave] = useState(true);
  const [pinDisableConfirm, setPinDisableConfirm] = useState('');
  const [showDisablePrompt, setShowDisablePrompt] = useState(false);

  // Password check & set form state
  const [checkPasswordInput, setCheckPasswordInput] = useState('');
  const [showCheckPassword, setShowCheckPassword] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    status: 'matched' | 'mismatch';
    message: string;
  } | null>(null);

  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void isPlatformAuthenticatorAvailable().then(setPlatformBioAvailable);
  }, []);

  useEffect(() => {
    if (!open) {
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setTestPin('');
      setPinDisableConfirm('');
      setShowDisablePrompt(false);
      setCheckPasswordInput('');
      setCheckResult(null);
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setRecoveryVerifiedFor(null);
      setError(null);
      setNotice(null);
      return;
    }
    setActiveTab(initialTab);
    setEnableOnSave(true);
    setRecoveryVerifiedFor(null);
    setError(null);
    setNotice(null);
  }, [open, initialTab]);

  const checkStrength = useMemo(
    () => evaluatePasswordStrength(checkPasswordInput),
    [checkPasswordInput]
  );
  const newStrength = useMemo(
    () => evaluatePasswordStrength(newPasswordInput),
    [newPasswordInput]
  );

  if (!open) return null;

  const handleTogglePinRequirement = async () => {
    setError(null);
    setNotice(null);
    if (!paymentPinEnabled) {
      if (!hasPaymentPin) {
        setEnableOnSave(true);
        setNotice('Enter a 4-digit PIN below to activate PIN confirmation on payments.');
        return;
      }
      setBusy(true);
      try {
        await onSaveCredentials({ paymentPinEnabled: true });
        setNotice('4-Digit Payment PIN confirmation enabled for all money transfers.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to enable Payment PIN.');
      } finally {
        setBusy(false);
      }
    } else {
      setShowDisablePrompt((v) => !v);
    }
  };

  const handleConfirmDisablePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!/^\d{4}$/.test(pinDisableConfirm)) {
      setError('Enter your current 4-digit PIN to disable payment PIN confirmation.');
      return;
    }
    setBusy(true);
    try {
      const ok = await verifySecuritySecret('pin', pinDisableConfirm, storedPinHash);
      if (!ok) {
        setError('Current 4-digit PIN is incorrect.');
        return;
      }
      await onSaveCredentials({ paymentPinEnabled: false });
      setPinDisableConfirm('');
      setShowDisablePrompt(false);
      setNotice('4-Digit Payment PIN confirmation turned off. Your PIN remains saved if you re-enable it.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disable Payment PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNewPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!/^\d{4}$/.test(newPin)) {
      setError('New Payment PIN must be exactly 4 numeric digits.');
      return;
    }
    if (newPin !== confirmPin) {
      setError('New 4-digit PIN and confirmation PIN do not match.');
      return;
    }

    setBusy(true);
    try {
      if (hasPaymentPin && storedPinHash && recoveryVerifiedFor !== 'pin') {
        if (!/^\d{4}$/.test(currentPin)) {
          setError('Enter your current 4-digit PIN before setting a new one (or verify via Forgot PIN below).');
          setBusy(false);
          return;
        }
        const currentOk = await verifySecuritySecret('pin', currentPin, storedPinHash);
        if (!currentOk) {
          setError('Current 4-digit PIN does not match.');
          setBusy(false);
          return;
        }
      }

      const hash = await hashSecuritySecret('pin', newPin);
      await onSaveCredentials({
        paymentPinHash: hash,
        paymentPinEnabled: enableOnSave,
        pinUpdatedAtMs: Date.now(),
      });
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setRecoveryVerifiedFor(null);
      setNotice(
        enableOnSave
          ? '4-Digit Payment PIN saved and enabled for sending money and payments.'
          : '4-Digit Payment PIN updated (toggle ON above to require it on transfers).'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save Payment PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestExistingPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!/^\d{4}$/.test(testPin)) {
      setError('Enter 4 digits to check your saved Payment PIN.');
      return;
    }
    setBusy(true);
    try {
      const ok = await verifySecuritySecret('pin', testPin, storedPinHash);
      if (ok) {
        setNotice('4-Digit Payment PIN verified and matches your saved PIN.');
        setTestPin('');
      } else {
        setError('Entered 4-digit PIN does not match your saved Payment PIN.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCheckPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setCheckResult(null);

    if (!checkPasswordInput) {
      setError('Enter a password to check.');
      return;
    }
    if (!hasAccountPassword || !storedPasswordHash) {
      setError(
        'No saved password yet. Set your security password in the form below first, then test it here.'
      );
      return;
    }

    setBusy(true);
    try {
      const ok = await verifySecuritySecret(
        'password',
        checkPasswordInput,
        storedPasswordHash
      );
      setCheckResult(
        ok
          ? {
              status: 'matched',
              message: `Password verified & matched your saved security credential (${checkStrength.label} strength).`,
            }
          : {
              status: 'mismatch',
              message:
                'Password does not match your saved password. Check Caps Lock or update your password below.',
            }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password check failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setCheckResult(null);

    if (newPasswordInput.length < 6 || newPasswordInput.length > 128) {
      setError('Password must be between 6 and 128 characters.');
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setError('New password and confirmation do not match.');
      return;
    }

    setBusy(true);
    try {
      if (hasAccountPassword && storedPasswordHash && recoveryVerifiedFor !== 'password') {
        if (!currentPasswordInput) {
          setError('Enter your current saved password to update it (or verify via Forgot Password below).');
          setBusy(false);
          return;
        }
        const ok = await verifySecuritySecret(
          'password',
          currentPasswordInput,
          storedPasswordHash
        );
        if (!ok) {
          setError('Current password does not match.');
          setBusy(false);
          return;
        }
      }

      const hash = await hashSecuritySecret('password', newPasswordInput);
      await onSaveCredentials({
        accountPasswordHash: hash,
        passwordUpdatedAtMs: Date.now(),
      });
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmPasswordInput('');
      setRecoveryVerifiedFor(null);
      setNotice(
        'Security password saved. You can verify it anytime in Check Your Password above.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save security password.');
    } finally {
      setBusy(false);
    }
  };

  const handleEnrollBiometric = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const cred = await enrollPlatformBiometric({
        uid: uid || email,
        userEmail: email,
        displayName,
      });
      const updated = [cred, ...biometricCredentials.filter((c) => c.id !== cred.id)].slice(0, 8);
      await onSaveCredentials({
        biometricEnabled: true,
        biometricCredentials: updated,
      });
      setNotice(`Biometric passkey registered for ${cred.deviceLabel}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not enroll Fingerprint / Face ID.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveBiometric = async (credId: string) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const remaining = biometricCredentials.filter((c) => c.id !== credId);
      await onSaveCredentials({
        biometricCredentials: remaining,
        biometricEnabled: remaining.length > 0 ? biometricEnabled : false,
      });
      setNotice('Biometric passkey removed from your account.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove passkey.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyRecovery = async (
    target: 'pin' | 'password',
    method: 'biometric' | 'google'
  ) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (method === 'biometric') {
        const res = await authenticatePlatformBiometric(biometricCredentials);
        if (!res.verified) {
          throw new Error('Biometric verification failed.');
        }
      } else if (onGoogleReauthVerify) {
        await onGoogleReauthVerify();
      } else {
        throw new Error('Google re-authentication handler unavailable.');
      }
      setRecoveryVerifiedFor(target);
      setNotice(
        `Identity verified via ${
          method === 'biometric' ? 'Fingerprint / Face ID' : 'Google Account'
        }. Enter your new ${target === 'pin' ? '4-digit PIN' : 'password'} below.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Identity verification failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="4-Digit Payment PIN & Password Check"
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 px-5 py-4 border-b border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                Payment PIN &amp; Password Check
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Set a 4-digit PIN for sending money &amp; check or manage your password
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PIN & Password modal"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-neutral-800 text-xs">
            <button
              type="button"
              onClick={() => {
                setActiveTab('pin');
                setError(null);
                setNotice(null);
              }}
              className={`py-2 px-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'pin'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>4-Digit PIN</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('password');
                setError(null);
                setNotice(null);
              }}
              className={`py-2 px-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'password'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
              <span>Password</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('biometrics');
                setError(null);
                setNotice(null);
              }}
              className={`py-2 px-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === 'biometrics'
                  ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              <Fingerprint className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Biometrics &amp; Lock</span>
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {activeTab === 'pin' ? (
            <div className="space-y-4">
              {/* Option Toggle Card */}
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black flex items-center justify-between gap-4">
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                    {paymentPinEnabled ? (
                      <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5 text-neutral-500" />
                    )}
                    <span>Require 4-Digit PIN to Send Money &amp; Pay</span>
                  </div>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {paymentPinEnabled
                      ? 'Active · Prompts for your 4-digit PIN before M-Pesa Pay, Withdrawals, Vault moves, and Checkouts.'
                      : hasPaymentPin
                        ? 'Disabled · Turn ON to require your saved 4-digit PIN before sending funds.'
                        : 'Not set yet · Choose a 4-digit PIN below to lock outgoing payments.'}
                  </p>
                  {pinUpdatedAtMs && (
                    <p className="text-[10px] font-mono text-neutral-400">
                      PIN updated {new Date(pinUpdatedAtMs).toLocaleDateString()}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={paymentPinEnabled}
                  aria-label="Toggle 4-Digit Payment PIN confirmation"
                  disabled={busy}
                  onClick={() => void handleTogglePinRequirement()}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                    paymentPinEnabled
                      ? 'bg-emerald-600'
                      : 'bg-neutral-300 dark:bg-neutral-700'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ${
                      paymentPinEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {showDisablePrompt && paymentPinEnabled && (
                <form
                  onSubmit={handleConfirmDisablePin}
                  className="p-4 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/25 space-y-3 text-xs"
                >
                  <div className="font-semibold text-amber-950 dark:text-amber-200">
                    Enter your current 4-digit PIN to turn off payment confirmation:
                  </div>
                  <FourDigitPinInput
                    value={pinDisableConfirm}
                    onChange={setPinDisableConfirm}
                    masked={pinMasked}
                    onToggleMask={() => setPinMasked((m) => !m)}
                    idPrefix="disable-pin"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDisablePrompt(false);
                        setPinDisableConfirm('');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy || pinDisableConfirm.length !== 4}
                      className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-semibold cursor-pointer"
                    >
                      Turn Off PIN Requirement
                    </button>
                  </div>
                </form>
              )}

              {/* Set / Change 4-Digit PIN Form */}
              <form
                onSubmit={handleSaveNewPin}
                className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-neutral-950 space-y-4 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-sm text-neutral-950 dark:text-white">
                    {hasPaymentPin ? 'Change 4-Digit Payment PIN' : 'Create Your 4-Digit Payment PIN'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setPinMasked((m) => !m)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:text-orange-500 cursor-pointer"
                  >
                    {pinMasked ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{pinMasked ? 'Show Digits' : 'Hide Digits'}</span>
                  </button>
                </div>

                {hasPaymentPin && recoveryVerifiedFor !== 'pin' && (
                  <div className="space-y-1.5">
                    <div className="text-center font-medium text-neutral-600 dark:text-neutral-400">
                      Current 4-Digit PIN
                    </div>
                    <FourDigitPinInput
                      value={currentPin}
                      onChange={setCurrentPin}
                      masked={pinMasked}
                      onToggleMask={() => setPinMasked((m) => !m)}
                      idPrefix="curr-pin"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="text-center font-medium text-neutral-700 dark:text-neutral-300">
                      {hasPaymentPin ? 'New 4-Digit PIN' : 'Enter 4-Digit PIN'}
                    </div>
                    <FourDigitPinInput
                      value={newPin}
                      onChange={setNewPin}
                      masked={pinMasked}
                      onToggleMask={() => setPinMasked((m) => !m)}
                      idPrefix="new-pin"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-center font-medium text-neutral-700 dark:text-neutral-300">
                      Confirm 4-Digit PIN
                    </div>
                    <FourDigitPinInput
                      value={confirmPin}
                      onChange={setConfirmPin}
                      masked={pinMasked}
                      onToggleMask={() => setPinMasked((m) => !m)}
                      idPrefix="confirm-pin"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableOnSave}
                    onChange={(e) => setEnableOnSave(e.target.checked)}
                    className="accent-emerald-600 cursor-pointer"
                  />
                  <span>
                    Enable PIN confirmation immediately for all outgoing payments &amp; transfers
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={busy || newPin.length !== 4 || confirmPin.length !== 4}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold cursor-pointer"
                >
                  {busy
                    ? 'Saving PIN...'
                    : recoveryVerifiedFor === 'pin'
                      ? 'Save Recovered 4-Digit Payment PIN'
                      : hasPaymentPin
                        ? 'Update 4-Digit Payment PIN'
                        : 'Save & Activate 4-Digit Payment PIN'}
                </button>
              </form>

              {hasPaymentPin && (
                <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-neutral-900 dark:text-white">
                      Forgot Your 4-Digit PIN?
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Reset it using Fingerprint / Face ID or Google Account Re-Authentication
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {biometricCredentials.length > 0 && isWebAuthnSupported() && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleVerifyRecovery('pin', 'biometric')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                      >
                        <Fingerprint className="w-3.5 h-3.5" />
                        <span>Biometrics</span>
                      </button>
                    )}
                    {onGoogleReauthVerify && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleVerifyRecovery('pin', 'google')}
                        className="px-2.5 py-1.5 rounded-lg border border-orange-500/40 text-orange-700 dark:text-orange-300 font-semibold hover:bg-orange-50 dark:hover:bg-orange-950/30 cursor-pointer"
                      >
                        Verify via Google
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Quick PIN Check Box */}
              {hasPaymentPin && (
                <form
                  onSubmit={handleTestExistingPin}
                  className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-neutral-900 dark:text-white">
                      Check Your 4-Digit PIN
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Verify you remember your current PIN before sending funds
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type={pinMasked ? 'password' : 'text'}
                      inputMode="numeric"
                      maxLength={4}
                      value={testPin}
                      onChange={(e) =>
                        setTestPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder="••••"
                      className="w-24 px-3 py-1.5 text-center font-mono font-bold tracking-[0.35em] rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={busy || testPin.length !== 4}
                      className="px-3 py-1.5 rounded-lg border border-emerald-500 text-emerald-700 dark:text-emerald-300 font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      Check PIN
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : activeTab === 'password' ? (
            <div className="space-y-4">
              {/* Sign-In & Verification Identity Strip */}
              <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-neutral-950 dark:text-white">
                    {email}
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Sign-in provider: {providerLabel}
                    {passwordUpdatedAtMs
                      ? ` · Password updated ${new Date(
                          passwordUpdatedAtMs
                        ).toLocaleDateString()}`
                      : ''}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                    emailVerified
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{emailVerified ? 'Account Verified' : 'Unverified Email'}</span>
                </span>
              </div>

              {/* Check Your Password Verifier */}
              <form
                onSubmit={handleCheckPasswordSubmit}
                className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-sm text-neutral-950 dark:text-white">
                      Check Your Password
                    </h3>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Test if your password matches your saved credential &amp; inspect password strength
                    </p>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                    {hasAccountPassword ? 'Password Saved' : 'Not Set Yet'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showCheckPassword ? 'text' : 'password'}
                      value={checkPasswordInput}
                      onChange={(e) => {
                        setCheckPasswordInput(e.target.value);
                        setCheckResult(null);
                      }}
                      placeholder="Enter password to verify & check strength"
                      className="w-full pl-3 pr-10 py-2.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-xs text-neutral-950 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCheckPassword((v) => !v)}
                      aria-label={showCheckPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-white cursor-pointer"
                    >
                      {showCheckPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <button
                    type="submit"
                    disabled={busy || !checkPasswordInput}
                    className="px-4 py-2.5 rounded-xl bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 disabled:opacity-50 text-white font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {busy ? 'Checking...' : 'Check Password'}
                  </button>
                </div>

                {checkPasswordInput && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-neutral-500 dark:text-neutral-400">
                        Password strength check:
                      </span>
                      <span
                        className={`font-semibold ${
                          checkStrength.label === 'Strong'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : checkStrength.label === 'Good'
                              ? 'text-orange-600 dark:text-orange-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {checkStrength.label} ({checkStrength.score}/6)
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[11px] text-neutral-600 dark:text-neutral-400">
                      {checkStrength.checks.map((c) => (
                        <div key={c.id} className="flex items-center gap-1">
                          <CheckCircle2
                            className={`w-3 h-3 shrink-0 ${
                              c.ok
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-neutral-300 dark:text-neutral-700'
                            }`}
                          />
                          <span>{c.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {checkResult && (
                  <div
                    role="status"
                    className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                      checkResult.status === 'matched'
                        ? 'border-emerald-400 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300'
                        : 'border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300'
                    }`}
                  >
                    {checkResult.status === 'matched' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{checkResult.message}</span>
                  </div>
                )}
              </form>

              {/* Set / Change Password Form */}
              <form
                onSubmit={handleSaveNewPassword}
                className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-sm text-neutral-950 dark:text-white">
                    {hasAccountPassword
                      ? 'Update Security Password'
                      : 'Set Security Password'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:text-orange-500 cursor-pointer"
                  >
                    {showNewPassword ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>{showNewPassword ? 'Hide' : 'Show'}</span>
                  </button>
                </div>

                {hasAccountPassword && recoveryVerifiedFor !== 'password' && (
                  <label className="block space-y-1">
                    <span className="font-medium text-neutral-700 dark:text-neutral-300">
                      Current Password
                    </span>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={currentPasswordInput}
                      onChange={(e) => setCurrentPasswordInput(e.target.value)}
                      placeholder="Enter current password"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                    />
                  </label>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-medium text-neutral-700 dark:text-neutral-300">
                      New Password (min 6 chars)
                    </span>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      placeholder="Create strong password"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-medium text-neutral-700 dark:text-neutral-300">
                      Confirm Password
                    </span>
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={confirmPasswordInput}
                      onChange={(e) => setConfirmPasswordInput(e.target.value)}
                      placeholder="Repeat password"
                      className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                    />
                  </label>
                </div>

                {newPasswordInput && (
                  <div className="flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-400">
                    <span>Strength: {newStrength.label}</span>
                    <span className="font-mono tabular-nums">{newStrength.score}/6 checks</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    busy ||
                    newPasswordInput.length < 6 ||
                    confirmPasswordInput.length < 6
                  }
                  className="w-full py-2.5 px-4 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white font-bold cursor-pointer"
                >
                  {busy
                    ? 'Saving Password...'
                    : recoveryVerifiedFor === 'password'
                      ? 'Save Recovered Security Password'
                      : hasAccountPassword
                        ? 'Update Security Password'
                        : 'Save Security Password'}
                </button>
              </form>

              {hasAccountPassword && (
                <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-neutral-900 dark:text-white">
                      Forgot Security Password?
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Reset password using Fingerprint / Face ID or Google Account Re-Authentication
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {biometricCredentials.length > 0 && isWebAuthnSupported() && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleVerifyRecovery('password', 'biometric')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                      >
                        <Fingerprint className="w-3.5 h-3.5" />
                        <span>Biometrics</span>
                      </button>
                    )}
                    {onGoogleReauthVerify && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleVerifyRecovery('password', 'google')}
                        className="px-2.5 py-1.5 rounded-lg border border-orange-500/40 text-orange-700 dark:text-orange-300 font-semibold hover:bg-orange-50 dark:hover:bg-orange-950/30 cursor-pointer"
                      >
                        Verify via Google
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              {/* Platform Biometric Passkey Enrollment */}
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-sm text-neutral-950 dark:text-white flex items-center gap-1.5">
                      <Fingerprint className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Fingerprint &amp; Face ID (WebAuthn Passkey)</span>
                    </div>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {platformBioAvailable
                        ? 'Approve payments without typing your 4-digit PIN and unlock NaviaGlobal with device biometrics.'
                        : 'Platform WebAuthn authenticator is unavailable or restricted in this frame.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={biometricEnabled}
                    disabled={busy || biometricCredentials.length === 0}
                    onClick={() =>
                      void onSaveCredentials({ biometricEnabled: !biometricEnabled })
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-40 ${
                      biometricEnabled
                        ? 'bg-emerald-600'
                        : 'bg-neutral-300 dark:bg-neutral-700'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ${
                        biometricEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleEnrollBiometric()}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Fingerprint className="w-4 h-4" />
                  <span>
                    {busy ? 'Registering Device Passkey...' : 'Enroll This Device Biometrics'}
                  </span>
                </button>

                {biometricCredentials.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                    <div className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                      Registered Passkeys ({biometricCredentials.length})
                    </div>
                    {biometricCredentials.map((cred) => (
                      <div
                        key={cred.id}
                        className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-semibold text-neutral-900 dark:text-white truncate">
                              {cred.deviceLabel}
                            </div>
                            <div className="text-[10px] font-mono text-neutral-500">
                              Added {new Date(cred.createdAtMs).toLocaleDateString()}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRemoveBiometric(cred.id)}
                          aria-label={`Remove ${cred.deviceLabel}`}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Auto-Lock Timer */}
              {onSaveAppLockTimeout && (
                <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-neutral-950 space-y-2.5">
                  <div>
                    <div className="font-semibold text-sm text-neutral-950 dark:text-white">
                      Automatic App Lock Timer
                    </div>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Lock NaviaGlobal when switching tabs or sitting idle. Unlock via Fingerprint/Face ID, 4-digit PIN, or Password.
                    </p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'off', label: 'Off' },
                        { id: 'immediately', label: 'Immediately' },
                        { id: '1m', label: '1 Minute' },
                        { id: '5m', label: '5 Minutes' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void onSaveAppLockTimeout(opt.id)}
                        className={`py-2 px-3 rounded-lg border font-semibold cursor-pointer ${
                          appLockTimeout === opt.id
                            ? 'border-orange-600 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300'
                            : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
