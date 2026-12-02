import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Link2,
  Link2Off,
  Mail,
  Server,
  Wallet,
  X,
} from 'lucide-react';
import {
  OWNER_PAYPAL_EMAIL,
  fetchPayPalGatewayStatus,
  isValidPayPalEmail,
  type PayPalGatewayStatus,
} from '../utils/paypal';

interface PayPalAccountCardProps {
  savedPaypalEmail: string;
  upgradePayoutChannel: 'paypal' | 'mpesa';
  isAdmin?: boolean;
  onSavePayPalConfig: (payload: {
    paypalEmail: string;
    upgradePayoutChannel: 'paypal' | 'mpesa';
  }) => Promise<void>;
}

export function PayPalAccountCard({
  savedPaypalEmail,
  upgradePayoutChannel,
  isAdmin = false,
  onSavePayPalConfig,
}: PayPalAccountCardProps) {
  const [emailInput, setEmailInput] = useState(savedPaypalEmail || OWNER_PAYPAL_EMAIL);
  const [gateway, setGateway] = useState<PayPalGatewayStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setEmailInput(savedPaypalEmail || '');
  }, [savedPaypalEmail]);

  useEffect(() => {
    let cancelled = false;
    void fetchPayPalGatewayStatus()
      .then((res) => {
        if (!cancelled) setGateway(res);
      })
      .catch(() => {
        // Non-blocking status check
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const hasConnectedPaypal = Boolean(savedPaypalEmail.trim()) && isValidPayPalEmail(savedPaypalEmail);
  const draftValid = isValidPayPalEmail(emailInput);

  const mpesaDisplayText = gateway?.ownerMpesaLocal
    ? `${gateway.ownerMpesaLocal}${gateway.ownerMpesaDisplay ? ` (${gateway.ownerMpesaDisplay})` : ''}`
    : 'Owner M-Pesa Daraja';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanEmail = emailInput.trim();
    if (!isValidPayPalEmail(cleanEmail)) {
      setError('Enter a valid PayPal account email address (e.g. jacobsembele@gmail.com).');
      return;
    }

    setBusy(true);
    try {
      await onSavePayPalConfig({
        paypalEmail: cleanEmail,
        upgradePayoutChannel: 'paypal',
      });
      const updated = await fetchPayPalGatewayStatus().catch(() => null);
      if (updated) setGateway(updated);
      setNotice(
        `PayPal account ${cleanEmail} connected. Upgrade payments will now route to PayPal automatically.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not connect PayPal payout account.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await onSavePayPalConfig({
        paypalEmail: '',
        upgradePayoutChannel: 'mpesa',
      });
      setEmailInput('');
      const updated = await fetchPayPalGatewayStatus().catch(() => null);
      if (updated) setGateway(updated);
      setNotice(
        `PayPal account disconnected. Upgrade payouts switched back to ${updated?.ownerMpesaLocal ? `M-Pesa ${updated.ownerMpesaLocal}` : 'Owner M-Pesa Daraja'}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not disconnect PayPal account.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchChannel = async (channel: 'paypal' | 'mpesa') => {
    setError(null);
    setNotice(null);

    const targetEmail =
      channel === 'paypal'
        ? emailInput.trim() || savedPaypalEmail.trim() || OWNER_PAYPAL_EMAIL
        : savedPaypalEmail.trim();

    if (channel === 'paypal' && !isValidPayPalEmail(targetEmail)) {
      setError('Enter a valid PayPal email address before setting PayPal as active payout channel.');
      return;
    }

    setBusy(true);
    try {
      await onSavePayPalConfig({
        paypalEmail: targetEmail,
        upgradePayoutChannel: channel,
      });
      if (channel === 'paypal') {
        setEmailInput(targetEmail);
      }
      const updated = await fetchPayPalGatewayStatus().catch(() => null);
      if (updated) setGateway(updated);
      setNotice(
        channel === 'paypal'
          ? `Active upgrade payout channel set to PayPal (${targetEmail}).`
          : `Active upgrade payout channel set to ${updated?.ownerMpesaLocal ? `M-Pesa ${updated.ownerMpesaLocal}` : 'Owner M-Pesa Daraja'}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not switch upgrade payout channel.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600/15 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-500/25 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                Connected PayPal Payout Account
              </h3>
              {hasConnectedPaypal ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Linked</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border border-neutral-300 dark:border-neutral-700">
                  Not Connected
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              {hasConnectedPaypal
                ? `Upgrade payments & settlements route to PayPal: ${savedPaypalEmail}`
                : 'Connect your PayPal email so membership upgrades, Hotels Insider ($5/mo), and add-on payouts deposit directly into your PayPal account.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setEmailInput(OWNER_PAYPAL_EMAIL)}
          className="px-3 py-1.5 rounded-lg border border-blue-300 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-950/50 cursor-pointer whitespace-nowrap"
        >
          Use Owner Email ({OWNER_PAYPAL_EMAIL})
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Mail className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder={OWNER_PAYPAL_EMAIL}
              aria-label="PayPal payout account email"
              maxLength={200}
              className="w-full pl-9 pr-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <button
            type="submit"
            disabled={busy || !draftValid}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>
              {busy
                ? 'Connecting...'
                : hasConnectedPaypal
                  ? 'Update PayPal'
                  : 'Connect PayPal'}
            </span>
          </button>

          {savedPaypalEmail.trim() && (
            <button
              type="button"
              onClick={handleDisconnect}
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:text-red-600 dark:hover:text-red-400 cursor-pointer whitespace-nowrap"
            >
              <Link2Off className="w-3.5 h-3.5" />
              <span>Disconnect</span>
            </button>
          )}
        </div>
      </form>

      {/* Auto-Route Upgrade Payout Destination Selector */}
      <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-neutral-800 dark:text-neutral-200">
            Active Auto-Route Upgrade Destination
          </span>
          <span className="font-mono text-[11px] text-orange-600 dark:text-orange-400">
            {upgradePayoutChannel === 'paypal'
              ? `PayPal · ${savedPaypalEmail || emailInput || OWNER_PAYPAL_EMAIL}`
              : mpesaDisplayText}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSwitchChannel('paypal')}
            className={`p-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
              upgradePayoutChannel === 'paypal'
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200'
                : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 hover:border-blue-400'
            }`}
          >
            <div className="font-semibold flex items-center justify-between gap-2">
              <span>PayPal Account</span>
              {upgradePayoutChannel === 'paypal' && (
                <span className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-300">
                  Active
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono opacity-80 truncate mt-0.5">
              {savedPaypalEmail || emailInput || OWNER_PAYPAL_EMAIL}
            </div>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSwitchChannel('mpesa')}
            className={`p-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
              upgradePayoutChannel === 'mpesa'
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300 hover:border-emerald-400'
            }`}
          >
            <div className="font-semibold flex items-center justify-between gap-2">
              <span>M-Pesa Express</span>
              {upgradePayoutChannel === 'mpesa' && (
                <span className="text-[10px] font-bold uppercase text-emerald-600 dark:text-emerald-300">
                  Active
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono opacity-80 truncate mt-0.5">
              {mpesaDisplayText}
            </div>
          </button>
        </div>
      </div>

      {/* PayPal REST Gateway Mode */}
      {gateway && (
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-1.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 font-semibold text-neutral-800 dark:text-neutral-200">
              <Server className="w-3.5 h-3.5 text-blue-500" />
              <span>PayPal REST Payouts &amp; Checkout v2 Gateway</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                gateway.configured
                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30'
                  : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-500/30'
              }`}
            >
              {gateway.mode === 'paypal_live'
                ? 'Live PayPal REST API'
                : gateway.mode === 'paypal_sandbox'
                  ? 'PayPal Sandbox API'
                  : 'Local Validation Mode'}
            </span>
          </div>

          {gateway.configured ? (
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
              Live PayPal REST OAuth credentials are active ({gateway.env}). Upgrade payouts and withdrawals dispatch via PayPal Payouts v1 &amp; Orders v2.
            </p>
          ) : (
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Your PayPal account is connected and synced in local validation mode. To settle live USD funds over the PayPal network, set{' '}
              <code className="font-mono text-[10px]">PAYPAL_CLIENT_ID</code> and{' '}
              <code className="font-mono text-[10px]">PAYPAL_CLIENT_SECRET</code> in server environment Secrets
              {isAdmin ? ' (PAYPAL_ENV="live" for production).' : '.'}
            </p>
          )}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
    </section>
  );
}

interface PayPalConnectModalProps {
  open: boolean;
  onClose: () => void;
  savedPaypalEmail: string;
  upgradePayoutChannel: 'paypal' | 'mpesa';
  isAdmin?: boolean;
  onSavePayPalConfig: (payload: {
    paypalEmail: string;
    upgradePayoutChannel: 'paypal' | 'mpesa';
  }) => Promise<void>;
}

export function PayPalConnectModal({
  open,
  onClose,
  savedPaypalEmail,
  upgradePayoutChannel,
  isAdmin = false,
  onSavePayPalConfig,
}: PayPalConnectModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Connect PayPal Payout Account"
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl">
        <div className="sticky top-0 z-10 px-5 py-4 border-b border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                Connect PayPal Account
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Direct Upgrade Payouts &amp; Commission Settlements
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PayPal connect modal"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          <PayPalAccountCard
            savedPaypalEmail={savedPaypalEmail}
            upgradePayoutChannel={upgradePayoutChannel}
            isAdmin={isAdmin}
            onSavePayPalConfig={onSavePayPalConfig}
          />
        </div>
      </div>
    </div>
  );
}
