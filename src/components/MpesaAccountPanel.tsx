import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Link2,
  Link2Off,
  RefreshCw,
  Server,
  Smartphone,
  X,
} from 'lucide-react';
import {
  SAMPLE_MPESA_PHONE,
  fetchMpesaGatewayStatus,
  normalizeMpesaPhoneInput,
  testMpesaDarajaConnection,
  type MpesaConnectionTestResult,
  type MpesaGatewayStatus,
} from '../utils/mpesa';

interface MpesaAccountCardProps {
  savedPhone: string;
  isAdmin?: boolean;
  upgradePayoutChannel?: 'paypal' | 'mpesa';
  autoSettleAllOwnerRevenue?: boolean;
  onToggleAutoSettleAll?: (next: boolean) => void;
  onSavePhone: (phone: string) => Promise<void>;
  onSaveMpesaConfig?: (payload: {
    mpesaPhone: string;
    upgradePayoutChannel: 'paypal' | 'mpesa';
  }) => Promise<void>;
  onTopUpWithMpesa?: () => void;
}

export function MpesaAccountCard({
  savedPhone,
  isAdmin = false,
  upgradePayoutChannel = 'mpesa',
  autoSettleAllOwnerRevenue = true,
  onToggleAutoSettleAll,
  onSavePhone,
  onSaveMpesaConfig,
  onTopUpWithMpesa,
}: MpesaAccountCardProps) {
  const [phoneInput, setPhoneInput] = useState(savedPhone || '');
  const [channelDraft, setChannelDraft] = useState<'paypal' | 'mpesa'>(
    upgradePayoutChannel
  );
  const [gateway, setGateway] = useState<MpesaGatewayStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [testingDaraja, setTestingDaraja] = useState(false);
  const [darajaTestResult, setDarajaTestResult] =
    useState<MpesaConnectionTestResult | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<'stk' | 'b2c' | 'b2cTimeout' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setPhoneInput(savedPhone || gateway?.ownerMpesaDisplay || '');
  }, [savedPhone, gateway?.ownerMpesaDisplay]);

  useEffect(() => {
    setChannelDraft(upgradePayoutChannel);
  }, [upgradePayoutChannel]);

  const refreshStatus = async () => {
    try {
      const res = await fetchMpesaGatewayStatus();
      setGateway(res);
    } catch {
      // Non-blocking status fetch
    }
  };

  useEffect(() => {
    let cancelled = false;
    void fetchMpesaGatewayStatus()
      .then((res) => {
        if (!cancelled) setGateway(res);
      })
      .catch(() => {
        // Non-blocking status fetch
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentNorm = normalizeMpesaPhoneInput(savedPhone);
  const draftNorm = normalizeMpesaPhoneInput(phoneInput);
  const hasRealConnectedPhone =
    Boolean(savedPhone.trim()) && currentNorm.valid && !currentNorm.isSampleDefault;
  const hasSamplePhone =
    Boolean(savedPhone.trim()) && currentNorm.isSampleDefault;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!draftNorm.valid) {
      setError(
        `Enter a valid M-Pesa phone number (e.g. ${SAMPLE_MPESA_PHONE}, 0712345678, or 0112345678).`
      );
      return;
    }

    setBusy(true);
    try {
      if (isAdmin && onSaveMpesaConfig) {
        await onSaveMpesaConfig({
          mpesaPhone: draftNorm.displayPhone,
          upgradePayoutChannel: channelDraft,
        });
        setPhoneInput(draftNorm.displayPhone);
        await refreshStatus();
        setNotice(
          channelDraft === 'mpesa'
            ? `M-Pesa Daraja connected (${draftNorm.displayPhone}). All upgrade payments now route automatically to your M-Pesa Daraja account.`
            : `M-Pesa number ${draftNorm.displayPhone} updated (active upgrade destination remains PayPal).`
        );
      } else {
        await onSavePhone(draftNorm.displayPhone);
        setPhoneInput(draftNorm.displayPhone);
        setNotice(
          `M-Pesa account ${draftNorm.displayPhone} connected and synced to your profile.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save M-Pesa configuration.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleQuickRouteToDaraja = async () => {
    setError(null);
    setNotice(null);
    const target = draftNorm.valid
      ? draftNorm.displayPhone
      : gateway?.ownerMpesaDisplay || savedPhone || '';
    if (!target) {
      setError('Enter your M-Pesa number first before switching upgrade routing.');
      return;
    }
    setBusy(true);
    try {
      setChannelDraft('mpesa');
      setPhoneInput(target);
      if (isAdmin && onSaveMpesaConfig) {
        await onSaveMpesaConfig({
          mpesaPhone: target,
          upgradePayoutChannel: 'mpesa',
        });
      } else {
        await onSavePhone(target);
      }
      await refreshStatus();
      setNotice(
        `Upgrade payments are now connected to route automatically to M-Pesa Daraja (${target}).`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not switch upgrade routing to M-Pesa Daraja.'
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
      await onSavePhone('');
      setPhoneInput('');
      setNotice('Disconnected linked M-Pesa phone number.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not disconnect M-Pesa number.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleTestDaraja = async () => {
    setTestingDaraja(true);
    setDarajaTestResult(null);
    setError(null);
    try {
      const res = await testMpesaDarajaConnection();
      setDarajaTestResult(res);
      await refreshStatus();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to test Safaricom Daraja OAuth.'
      );
    } finally {
      setTestingDaraja(false);
    }
  };

  const handleCopyUrl = (kind: 'stk' | 'b2c' | 'b2cTimeout', value?: string) => {
    if (!value) return;
    void navigator.clipboard.writeText(value);
    setCopiedUrl(kind);
    setTimeout(() => setCopiedUrl(null), 1800);
  };

  return (
    <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600/15 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                {isAdmin ? 'M-Pesa Daraja Upgrade & Settlement Account' : 'Connected M-Pesa Account'}
              </h3>
              {hasRealConnectedPhone ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    {isAdmin && upgradePayoutChannel === 'mpesa'
                      ? 'Active Upgrade Target'
                      : 'Linked'}
                  </span>
                </span>
              ) : hasSamplePhone ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                  Demo Placeholder
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 border border-neutral-300 dark:border-neutral-700">
                  Not Connected
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              {hasRealConnectedPhone
                ? isAdmin
                  ? `Receiving automatic upgrade payouts & M-Pesa Express / STK settlements via ${currentNorm.displayPhone}.`
                  : `Active M-Pesa Express & STK Push number: ${currentNorm.displayPhone}`
                : hasSamplePhone
                  ? 'Replace the sample number (+254712345678) with your real Safaricom M-Pesa mobile number.'
                  : 'Link your Safaricom M-Pesa mobile number for instant wallet top-ups, bookings, and settlements.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && upgradePayoutChannel !== 'mpesa' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleQuickRouteToDaraja()}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Route Upgrades to M-Pesa Daraja
            </button>
          )}
          {onTopUpWithMpesa && (
            <button
              type="button"
              onClick={onTopUpWithMpesa}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Top Up via M-Pesa
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Smartphone className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder={`${SAMPLE_MPESA_PHONE} or 0712345678`}
              aria-label="M-Pesa mobile phone number"
              maxLength={32}
              className="w-full pl-9 pr-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>
              {busy
                ? 'Saving...'
                : isAdmin
                  ? 'Save Daraja M-Pesa'
                  : hasRealConnectedPhone
                    ? 'Update Number'
                    : 'Connect M-Pesa'}
            </span>
          </button>

          {savedPhone.trim() && !isAdmin && (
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

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
          {phoneInput.trim() && draftNorm.valid ? (
            <span>
              Safaricom MSISDN: <span className="text-neutral-900 dark:text-neutral-200">{draftNorm.msisdn}</span> · Display: <span className="text-neutral-900 dark:text-neutral-200">{draftNorm.displayPhone}</span>
            </span>
          ) : (
            <span>Enter your Kenyan M-Pesa number (07xx / 01xx / +2547xx)</span>
          )}
          {isAdmin && gateway?.ownerMpesaDisplay && draftNorm.displayPhone !== gateway.ownerMpesaDisplay && (
            <button
              type="button"
              onClick={() => setPhoneInput(gateway.ownerMpesaDisplay || '')}
              className="text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Use Owner ({gateway.ownerMpesaLocal || gateway.ownerMpesaDisplay})
            </button>
          )}
        </div>

        {isAdmin && onSaveMpesaConfig && (
          <div className="p-3 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-2">
            <div className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
              Active Auto-Route Upgrade Destination
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setChannelDraft('mpesa')}
                className={`p-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                  channelDraft === 'mpesa'
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                    : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <div className="font-semibold">M-Pesa Daraja (Default)</div>
                <div className="text-[11px] font-mono opacity-80">
                  {draftNorm.valid ? draftNorm.displayPhone : gateway?.ownerMpesaDisplay || 'Enter M-Pesa phone above'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setChannelDraft('paypal')}
                className={`p-2.5 rounded-lg border text-left text-xs transition-colors cursor-pointer ${
                  channelDraft === 'paypal'
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200'
                    : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                }`}
              >
                <div className="font-semibold">PayPal Account</div>
                <div className="text-[11px] opacity-80">Route to Owner PayPal email</div>
              </button>
            </div>

            {onToggleAutoSettleAll && channelDraft === 'mpesa' && (
              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold text-neutral-800 dark:text-neutral-200">
                    Auto-Route All Owner Payments &amp; Commissions
                  </div>
                  <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                    {autoSettleAllOwnerRevenue
                      ? 'Automatically dispatches upgrades, booking commissions, ad boosts & referrals to M-Pesa Daraja.'
                      : 'Auto-routes upgrades & passes; holds booking/referral commissions in pool for manual withdrawal.'}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSettleAllOwnerRevenue}
                  onClick={() => onToggleAutoSettleAll(!autoSettleAllOwnerRevenue)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    autoSettleAllOwnerRevenue
                      ? 'bg-emerald-600'
                      : 'bg-neutral-300 dark:bg-neutral-700'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition ${
                      autoSettleAllOwnerRevenue ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            )}
          </div>
        )}
      </form>

      {/* Server Safaricom Daraja Gateway Status */}
      {gateway && (
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 font-semibold text-neutral-800 dark:text-neutral-200">
              <Server className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Safaricom Daraja API Gateway</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                  gateway.stkConfigured
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30'
                    : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                }`}
              >
                {gateway.mode === 'daraja_live'
                  ? `Daraja Live (${gateway.shortcodeMasked})`
                  : gateway.mode === 'daraja_sandbox'
                    ? `Daraja Sandbox (${gateway.shortcodeMasked})`
                    : 'Local Validation Mode'}
              </span>
              {isAdmin && (
                <button
                  type="button"
                  disabled={testingDaraja}
                  onClick={() => void handleTestDaraja()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 hover:border-emerald-500 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${testingDaraja ? 'animate-spin' : ''}`} />
                  <span>{testingDaraja ? 'Testing...' : 'Test Daraja OAuth'}</span>
                </button>
              )}
            </div>
          </div>

          {gateway.stkConfigured ? (
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
              Daraja STK Push is active ({gateway.transactionType}, 1 USD = {gateway.kesRate.toFixed(2)} KES).{' '}
              B2C auto-payouts to{' '}
              <span className="font-mono">{gateway.ownerMpesaDisplay || 'configured owner phone'}</span>:{' '}
              <strong>
                {gateway.b2cConfigured
                  ? 'Live B2C Enabled'
                  : `Add ${gateway.missingB2cVars?.join(', ') || 'MPESA_INITIATOR_NAME & MPESA_SECURITY_CREDENTIAL'} for automatic B2C`}
              </strong>
              .
            </p>
          ) : (
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
              Owner destination{' '}
              <span className="font-mono">{gateway.ownerMpesaLocal || 'configured in server env'}</span> is active in local-validation mode. To connect your live or sandbox Safaricom Daraja PayBill/Till directly, add{' '}
              <code className="font-mono text-[10px]">MPESA_ENV</code>,{' '}
              <code className="font-mono text-[10px]">MPESA_CONSUMER_KEY</code>,{' '}
              <code className="font-mono text-[10px]">MPESA_CONSUMER_SECRET</code>,{' '}
              <code className="font-mono text-[10px]">MPESA_SHORTCODE</code>, and{' '}
              <code className="font-mono text-[10px]">MPESA_PASSKEY</code> (plus{' '}
              <code className="font-mono text-[10px]">MPESA_INITIATOR_NAME</code> &amp;{' '}
              <code className="font-mono text-[10px]">MPESA_SECURITY_CREDENTIAL</code> for automated B2C payouts) in server environment Secrets.
            </p>
          )}

          {darajaTestResult && (
            <div
              className={`p-2.5 rounded-lg border text-[11px] ${
                darajaTestResult.ok
                  ? 'border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300'
                  : 'border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300'
              }`}
            >
              {darajaTestResult.ok ? darajaTestResult.message : darajaTestResult.error}
            </div>
          )}

          {isAdmin && (
            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                    Daraja STK Callback URL:
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyUrl('stk', gateway.callbackUrl)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                  >
                    {copiedUrl === 'stk' ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedUrl === 'stk' ? 'Copied' : 'Copy STK URL'}</span>
                  </button>
                </div>
                <code className="block px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 font-mono text-[11px] text-neutral-700 dark:text-neutral-300 break-all">
                  {gateway.callbackUrl}
                </code>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                    Daraja B2C Result URL:
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyUrl('b2c', gateway.b2cResultUrl)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                  >
                    {copiedUrl === 'b2c' ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedUrl === 'b2c' ? 'Copied' : 'Copy B2C URL'}</span>
                  </button>
                </div>
                <code className="block px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 font-mono text-[11px] text-neutral-700 dark:text-neutral-300 break-all">
                  {gateway.b2cResultUrl}
                </code>
              </div>

              {gateway.b2cTimeoutUrl && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                      Daraja B2C Queue Timeout URL:
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyUrl('b2cTimeout', gateway.b2cTimeoutUrl)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                    >
                      {copiedUrl === 'b2cTimeout' ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedUrl === 'b2cTimeout' ? 'Copied' : 'Copy Timeout URL'}</span>
                    </button>
                  </div>
                  <code className="block px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 font-mono text-[11px] text-neutral-700 dark:text-neutral-300 break-all">
                    {gateway.b2cTimeoutUrl}
                  </code>
                </div>
              )}
            </div>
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

interface MpesaConnectModalProps {
  open: boolean;
  onClose: () => void;
  savedPhone: string;
  isAdmin?: boolean;
  upgradePayoutChannel?: 'paypal' | 'mpesa';
  autoSettleAllOwnerRevenue?: boolean;
  onToggleAutoSettleAll?: (next: boolean) => void;
  onSavePhone: (phone: string) => Promise<void>;
  onSaveMpesaConfig?: (payload: {
    mpesaPhone: string;
    upgradePayoutChannel: 'paypal' | 'mpesa';
  }) => Promise<void>;
  onTopUpWithMpesa?: () => void;
}

export function MpesaConnectModal({
  open,
  onClose,
  savedPhone,
  isAdmin = false,
  upgradePayoutChannel = 'mpesa',
  autoSettleAllOwnerRevenue = true,
  onToggleAutoSettleAll,
  onSavePhone,
  onSaveMpesaConfig,
  onTopUpWithMpesa,
}: MpesaConnectModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Connect M-Pesa Account"
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl">
        <div className="sticky top-0 z-10 px-5 py-4 border-b border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                {isAdmin ? 'Connect M-Pesa Daraja Account' : 'Connect M-Pesa Account'}
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Safaricom Daraja STK Push, Auto-Upgrade Routing &amp; B2C Settlements
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close M-Pesa connect modal"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          <MpesaAccountCard
            savedPhone={savedPhone}
            isAdmin={isAdmin}
            upgradePayoutChannel={upgradePayoutChannel}
            autoSettleAllOwnerRevenue={autoSettleAllOwnerRevenue}
            onToggleAutoSettleAll={onToggleAutoSettleAll}
            onSavePhone={onSavePhone}
            onSaveMpesaConfig={onSaveMpesaConfig}
            onTopUpWithMpesa={
              onTopUpWithMpesa
                ? () => {
                    onClose();
                    onTopUpWithMpesa();
                  }
                : undefined
            }
          />
        </div>
      </div>
    </div>
  );
}
