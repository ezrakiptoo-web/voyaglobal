import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  buildOtpAuthUri,
  generateBase32Secret,
  generateTotpCode,
  getSecondsRemainingInPeriod,
  verifyTotpCode,
} from '../utils/totp';

interface Security2faModalProps {
  open: boolean;
  mode: 'manage' | 'challenge';
  actionLabel?: string;
  email: string;
  twoFactorEnabled: boolean;
  totpSecret: string;
  mpesaPhone: string;
  onClose: () => void;
  onSaveSecurity: (patch: {
    twoFactorEnabled: boolean;
    totpSecret: string;
    mpesaPhone: string;
  }) => Promise<void>;
  onChallengePassed?: () => Promise<void>;
}

export function Security2faModal({
  open,
  mode,
  actionLabel,
  email,
  twoFactorEnabled,
  totpSecret,
  mpesaPhone,
  onClose,
  onSaveSecurity,
  onChallengePassed,
}: Security2faModalProps) {
  const [draftSecret, setDraftSecret] = useState(
    () => totpSecret || generateBase32Secret()
  );
  const [phoneInput, setPhoneInput] = useState(mpesaPhone || '+254712345678');
  const [codeInput, setCodeInput] = useState('');
  const [liveCode, setLiveCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(getSecondsRemainingInPeriod());
  const [showHelperCode, setShowHelperCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (totpSecret) setDraftSecret(totpSecret);
  }, [totpSecret]);

  useEffect(() => {
    if (mpesaPhone) setPhoneInput(mpesaPhone);
  }, [mpesaPhone]);

  useEffect(() => {
    if (!open) {
      setCodeInput('');
      setError(null);
      setNotice(null);
      return;
    }

    let cancelled = false;
    const tick = async () => {
      const rem = getSecondsRemainingInPeriod();
      if (!cancelled) setSecondsLeft(rem);
      const code = await generateTotpCode(draftSecret);
      if (!cancelled) setLiveCode(code);
    };

    void tick();
    const id = window.setInterval(() => {
      void tick();
    }, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [open, draftSecret]);

  if (!open) return null;

  const otpUri = buildOtpAuthUri(email, draftSecret);

  const handleCopySecret = () => {
    void navigator.clipboard.writeText(draftSecret);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleRotateSecret = () => {
    if (twoFactorEnabled) return;
    setDraftSecret(generateBase32Secret());
    setCodeInput('');
    setNotice('Generated a fresh 2FA secret key.');
  };

  const handleChallengeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const ok = await verifyTotpCode(totpSecret || draftSecret, codeInput);
      if (!ok) {
        setError('Invalid 6-digit verification code. Check your authenticator timer and retry.');
        return;
      }
      if (onChallengePassed) {
        await onChallengePassed();
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleManageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!twoFactorEnabled) {
      const ok = await verifyTotpCode(draftSecret, codeInput);
      if (!ok) {
        setError('Enter the current 6-digit verification code to activate 2FA.');
        return;
      }
    }

    setBusy(true);
    try {
      await onSaveSecurity({
        twoFactorEnabled: !twoFactorEnabled,
        totpSecret: draftSecret,
        mpesaPhone: phoneInput.trim() || '+254712345678',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update 2FA settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePhoneOnly = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await onSaveSecurity({
        twoFactorEnabled,
        totpSecret: draftSecret,
        mpesaPhone: phoneInput.trim() || '+254712345678',
      });
      setNotice('Updated linked M-Pesa / recovery number.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save phone number.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Two-Factor Authentication (2FA)"
    >
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 px-5 py-4 border-b border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                {mode === 'challenge'
                  ? '2FA Security Verification'
                  : 'Two-Factor Authentication (2FA)'}
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {mode === 'challenge'
                  ? 'Verify 6-digit TOTP authenticator code to authorize action'
                  : 'Protect Savings Vault transfers, ledger views & payouts'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close 2FA modal"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={mode === 'challenge' ? handleChallengeSubmit : handleManageSubmit}
          className="p-5 space-y-4"
        >
          {mode === 'challenge' && actionLabel && (
            <div className="p-3 rounded-xl border border-orange-300 dark:border-orange-500/30 bg-orange-50 dark:bg-orange-950/30 text-xs text-orange-950 dark:text-orange-200">
              Pending action: <strong className="font-semibold">{actionLabel}</strong>
            </div>
          )}

          {mode === 'manage' && (
            <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-neutral-950 dark:text-white">
                  2FA Status
                </div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {twoFactorEnabled
                    ? 'Active on wallet transfers, ledger & settlements'
                    : 'Not enabled yet'}
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  twoFactorEnabled
                    ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                    : 'bg-neutral-200 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                {twoFactorEnabled ? 'Active' : 'Ready to Enable'}
              </span>
            </div>
          )}

          {mode === 'manage' && !twoFactorEnabled && (
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-orange-500" />
                  <span>Authenticator Setup Key</span>
                </span>
                <button
                  type="button"
                  onClick={handleRotateSecret}
                  className="inline-flex items-center gap-1 text-[11px] text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>New Key</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <code className="flex-1 px-2.5 py-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-orange-500/25 font-mono text-xs text-neutral-950 dark:text-orange-300 tracking-wider overflow-x-auto">
                  {draftSecret}
                </code>
                <button
                  type="button"
                  onClick={handleCopySecret}
                  className="px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                Add this Base32 key to Google Authenticator, Authy, or 1Password (Time-based, 6 digits).{' '}
                <a
                  href={otpUri}
                  className="text-orange-600 dark:text-orange-400 underline font-medium"
                >
                  Open in Authenticator app
                </a>
              </p>
            </div>
          )}

          {/* Built-in live code helper for testing or recovery verification */}
          <div className="p-3 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black/60 flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => setShowHelperCode((v) => !v)}
              className="text-left text-neutral-700 dark:text-neutral-300 hover:text-orange-600 dark:hover:text-orange-400 font-medium cursor-pointer"
            >
              {showHelperCode ? 'Hide live TOTP authenticator code' : 'Preview current 6-digit TOTP code'}
            </button>
            <div className="flex items-center gap-2 font-mono tabular-nums">
              {showHelperCode && (
                <button
                  type="button"
                  onClick={() => setCodeInput(liveCode)}
                  title="Fill code into input"
                  className="px-2 py-0.5 rounded bg-orange-600 text-white font-bold tracking-widest cursor-pointer"
                >
                  {liveCode}
                </button>
              )}
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {secondsLeft}s
              </span>
            </div>
          </div>

          {(mode === 'challenge' || !twoFactorEnabled) && (
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                Enter 6-Digit 2FA Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                required
                className="w-full px-3.5 py-2.5 text-center text-lg font-mono tracking-[0.4em] rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white focus:outline-none focus:ring-2 focus:ring-orange-500/40"
              />
            </div>
          )}

          {mode === 'manage' && (
            <div>
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1.5">
                Linked M-Pesa / Recovery Phone
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Smartphone className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="+254712345678"
                    className="w-full pl-9 pr-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSavePhoneOnly}
                  disabled={busy}
                  className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                >
                  Save Phone
                </button>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100 dark:border-orange-500/15">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-60 ${
                mode === 'manage' && twoFactorEnabled
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-orange-600 hover:bg-orange-500'
              }`}
            >
              {busy
                ? 'Verifying...'
                : mode === 'challenge'
                  ? 'Verify & Proceed'
                  : twoFactorEnabled
                    ? 'Disable 2FA Protection'
                    : 'Verify & Enable 2FA'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
