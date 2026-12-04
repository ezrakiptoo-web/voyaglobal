import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Laptop,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Timer,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { auth } from '../firebase';
import type {
  HelperRoleKey,
  OwnerKnownDeviceRecord,
  OwnerPrivatePayoutSettings,
  OwnerSecuritySettings,
  PlatformHelperRecord,
} from '../types';
import { safeParseResponseJson } from '../utils/safeFetch';

interface OwnerSecurityConsoleProps {
  isAdmin: boolean;
  adminEmail: string;
  onSecuritySettingsUpdated?: () => void;
  onPayoutSettingsSynced?: (settings: OwnerPrivatePayoutSettings) => void;
}

const DEFAULT_SECURITY_SETTINGS: OwnerSecuritySettings = {
  autoLogoutMinutes: 5,
  requireTwoStepOnOwnerOpen: false,
  twoStepChannel: 'email',
  recoveryPhone: '',
  recoveryEmail: '',
  hideAmountsDefault: false,
};

export const OwnerSecurityConsole: React.FC<OwnerSecurityConsoleProps> = ({
  isAdmin,
  adminEmail,
  onSecuritySettingsUpdated,
  onPayoutSettingsSynced,
}) => {
  const [loading, setLoading] = useState(true);
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [savingPayouts, setSavingPayouts] = useState(false);
  const [savingHelper, setSavingHelper] = useState(false);
  const [ackDeviceId, setAckDeviceId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [securitySettings, setSecuritySettings] = useState<OwnerSecuritySettings>({
    ...DEFAULT_SECURITY_SETTINGS,
    recoveryEmail: adminEmail || '',
  });
  const [knownDevices, setKnownDevices] = useState<OwnerKnownDeviceRecord[]>([]);

  const [payoutSettings, setPayoutSettings] = useState<OwnerPrivatePayoutSettings>({
    paypalEmail: '',
    mpesaPhone: '',
    bankSummary: '',
    upgradePayoutChannel: 'mpesa',
    updatedAtMs: 0,
  });

  const [helpers, setHelpers] = useState<PlatformHelperRecord[]>([]);
  const [newHelperEmail, setNewHelperEmail] = useState('');
  const [newHelperName, setNewHelperName] = useState('');
  const [newHelperRole, setNewHelperRole] = useState<HelperRoleKey>('support_only');

  const getBearerHeaders = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      throw new Error('Verified owner session required.');
    }
    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };
  }, []);

  const loadAllOwnerSecurity = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const headers = await getBearerHeaders();
      const [secRes, payRes, rolesRes] = await Promise.all([
        fetch('/api/owner/security/settings', { headers, cache: 'no-store' }),
        fetch('/api/owner/payout-settings', { headers, cache: 'no-store' }),
        fetch('/api/owner/roles', { headers, cache: 'no-store' }),
      ]);

      const [secParsed, payParsed, rolesParsed] = await Promise.all([
        safeParseResponseJson<{
          securitySettings?: OwnerSecuritySettings;
          knownDevices?: OwnerKnownDeviceRecord[];
          error?: string;
        }>(secRes),
        safeParseResponseJson<{
          payoutSettings?: OwnerPrivatePayoutSettings;
          error?: string;
        }>(payRes),
        safeParseResponseJson<{
          helpers?: PlatformHelperRecord[];
          error?: string;
        }>(rolesRes),
      ]);

      if (!secRes.ok) {
        throw new Error(secParsed.data?.error || secParsed.error || 'Failed to load owner security settings.');
      }
      if (secParsed.data?.securitySettings) {
        setSecuritySettings(secParsed.data.securitySettings);
      }
      if (Array.isArray(secParsed.data?.knownDevices)) {
        setKnownDevices(secParsed.data.knownDevices);
      }

      if (payRes.ok && payParsed.data?.payoutSettings) {
        setPayoutSettings(payParsed.data.payoutSettings);
      }

      if (rolesRes.ok && Array.isArray(rolesParsed.data?.helpers)) {
        setHelpers(rolesParsed.data.helpers);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load owner security console.');
    } finally {
      setLoading(false);
    }
  }, [getBearerHeaders, isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void loadAllOwnerSecurity();
    }
  }, [isAdmin, loadAllOwnerSecurity]);

  if (!isAdmin) return null;

  const handleSaveSecuritySettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSecurity(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/owner/security/settings', {
        method: 'PUT',
        headers,
        body: JSON.stringify(securitySettings),
      });
      const parsed = await safeParseResponseJson<{
        ok?: boolean;
        securitySettings?: OwnerSecuritySettings;
        knownDevices?: OwnerKnownDeviceRecord[];
        error?: string;
      }>(res);
      if (!res.ok) {
        throw new Error(parsed.data?.error || parsed.error || 'Failed to update security lock settings.');
      }
      if (parsed.data?.securitySettings) {
        setSecuritySettings(parsed.data.securitySettings);
      }
      if (Array.isArray(parsed.data?.knownDevices)) {
        setKnownDevices(parsed.data.knownDevices);
      }
      onSecuritySettingsUpdated?.();
      setFeedback('Owner session locks, inactivity auto-logout, and 2-step settings saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save security settings.');
    } finally {
      setSavingSecurity(false);
    }
  };

  const handleAcknowledgeDevice = async (deviceId: string) => {
    setAckDeviceId(deviceId);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch(`/api/owner/security/devices/${encodeURIComponent(deviceId)}/acknowledge`, {
        method: 'POST',
        headers,
      });
      const parsed = await safeParseResponseJson<{
        ok?: boolean;
        knownDevices?: OwnerKnownDeviceRecord[];
        error?: string;
      }>(res);
      if (!res.ok) {
        throw new Error(parsed.data?.error || parsed.error || 'Failed to acknowledge device.');
      }
      if (Array.isArray(parsed.data?.knownDevices)) {
        setKnownDevices(parsed.data.knownDevices);
      }
      onSecuritySettingsUpdated?.();
      setFeedback('Device marked as trusted in your private owner registry.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to acknowledge device.');
    } finally {
      setAckDeviceId(null);
    }
  };

  const handleSavePayoutSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPayouts(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/owner/payout-settings', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          paypalEmail: payoutSettings.paypalEmail.trim(),
          mpesaPhone: payoutSettings.mpesaPhone.trim(),
          bankSummary: payoutSettings.bankSummary.trim(),
          upgradePayoutChannel: payoutSettings.upgradePayoutChannel,
        }),
      });
      const parsed = await safeParseResponseJson<{
        ok?: boolean;
        payoutSettings?: OwnerPrivatePayoutSettings;
        error?: string;
      }>(res);
      if (!res.ok) {
        throw new Error(parsed.data?.error || parsed.error || 'Failed to update server payout settings.');
      }
      if (parsed.data?.payoutSettings) {
        setPayoutSettings(parsed.data.payoutSettings);
        onPayoutSettingsSynced?.(parsed.data.payoutSettings);
      }
      setFeedback('Private server payout accounts updated securely (never bundled in client code).');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update payout settings.');
    } finally {
      setSavingPayouts(false);
    }
  };

  const handleAddHelper = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHelper(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/owner/roles', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          email: newHelperEmail.trim(),
          displayName: newHelperName.trim() || undefined,
          role: newHelperRole,
        }),
      });
      const parsed = await safeParseResponseJson<{
        ok?: boolean;
        helpers?: PlatformHelperRecord[];
        error?: string;
      }>(res);
      if (!res.ok) {
        throw new Error(parsed.data?.error || parsed.error || 'Failed to assign limited helper role.');
      }
      if (Array.isArray(parsed.data?.helpers)) {
        setHelpers(parsed.data.helpers);
      }
      setNewHelperEmail('');
      setNewHelperName('');
      setFeedback('Limited helper role granted. Financial, earnings, and payout access remain strictly blocked.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to grant helper role.');
    } finally {
      setSavingHelper(false);
    }
  };

  const handleRevokeHelper = async (helperId: string) => {
    setSavingHelper(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch(`/api/owner/roles/${encodeURIComponent(helperId)}`, {
        method: 'DELETE',
        headers,
      });
      const parsed = await safeParseResponseJson<{
        ok?: boolean;
        helpers?: PlatformHelperRecord[];
        error?: string;
      }>(res);
      if (!res.ok) {
        throw new Error(parsed.data?.error || parsed.error || 'Failed to revoke helper role.');
      }
      if (Array.isArray(parsed.data?.helpers)) {
        setHelpers(parsed.data.helpers);
      }
      setFeedback('Helper access revoked.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to revoke helper role.');
    } finally {
      setSavingHelper(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600/15 text-[#0D9488] dark:text-teal-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-neutral-950 dark:text-white">
              Owner Security, Session Locks &amp; Private Roles
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Verified single-owner console ({adminEmail}). Every request is authorized server-side.
            </p>
          </div>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          <Lock className="w-3.5 h-3.5" />
          <span>0 Other Admins by Default</span>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/35 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-lg border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/35 text-xs font-medium text-rose-900 dark:text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="p-8 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-center text-xs text-neutral-500">
          Loading encrypted owner security &amp; role configuration...
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* 1. Extra Login & Session Locks */}
          <section className="xl:col-span-6 p-6 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#0D9488] dark:text-teal-400" />
              <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                Extra Login Locks &amp; Inactivity Auto-Logout
              </h3>
            </div>

            <form onSubmit={handleSaveSecuritySettings} className="space-y-4 text-xs">
              <label className="flex items-start justify-between gap-3 p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black cursor-pointer">
                <div>
                  <div className="font-semibold text-neutral-950 dark:text-white">
                    Require 2-Step Verification on Owner Bar Open
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                    Prompts for a verified SMS, Email, or Authenticator code before opening private Owner views.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={securitySettings.requireTwoStepOnOwnerOpen}
                  onChange={(e) =>
                    setSecuritySettings((prev) => ({
                      ...prev,
                      requireTwoStepOnOwnerOpen: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 accent-teal-600 cursor-pointer"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black cursor-pointer">
                <div>
                  <div className="font-semibold text-neutral-950 dark:text-white">
                    Default &ldquo;Hide Amounts&rdquo; in Public Spaces
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                    Automatically mask all dollar/shilling figures when opening Earnings or Settlements.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={securitySettings.hideAmountsDefault}
                  onChange={(e) =>
                    setSecuritySettings((prev) => ({
                      ...prev,
                      hideAmountsDefault: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 accent-teal-600 cursor-pointer"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1">
                    <Timer className="w-3.5 h-3.5" />
                    Auto-Logout After Inactivity
                  </span>
                  <select
                    value={securitySettings.autoLogoutMinutes}
                    onChange={(e) =>
                      setSecuritySettings((prev) => ({
                        ...prev,
                        autoLogoutMinutes: Number(e.target.value) as OwnerSecuritySettings['autoLogoutMinutes'],
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-medium"
                  >
                    <option value={2}>2 minutes (Strictest)</option>
                    <option value={5}>5 minutes (Recommended)</option>
                    <option value={10}>10 minutes</option>
                    <option value={15}>15 minutes</option>
                    <option value={0}>Off</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1">
                    <Smartphone className="w-3.5 h-3.5" />
                    Default 2-Step Method
                  </span>
                  <select
                    value={securitySettings.twoStepChannel}
                    onChange={(e) =>
                      setSecuritySettings((prev) => ({
                        ...prev,
                        twoStepChannel: e.target.value as OwnerSecuritySettings['twoStepChannel'],
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-medium"
                  >
                    <option value="email">Email Code</option>
                    <option value="sms">SMS Text Code</option>
                    <option value="totp">Authenticator App (TOTP)</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                    2-Step Recovery Email
                  </span>
                  <input
                    type="email"
                    value={securitySettings.recoveryEmail}
                    onChange={(e) =>
                      setSecuritySettings((prev) => ({
                        ...prev,
                        recoveryEmail: e.target.value,
                      }))
                    }
                    placeholder="Private owner recovery email"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                    2-Step Recovery SMS Phone
                  </span>
                  <input
                    type="tel"
                    value={securitySettings.recoveryPhone}
                    onChange={(e) =>
                      setSecuritySettings((prev) => ({
                        ...prev,
                        recoveryPhone: e.target.value,
                      }))
                    }
                    placeholder="+254 7XX XXX XXX"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={savingSecurity}
                className="w-full py-2.5 px-4 rounded-lg bg-[#0D9488] hover:bg-teal-700 disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {savingSecurity ? 'Saving Lock Settings...' : 'Save Session Lock & 2-Step Settings'}
              </button>
            </form>
          </section>

          {/* 2. Server-Only Private Payout Settings */}
          <section className="xl:col-span-6 p-6 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-[#EA580C] dark:text-orange-400" />
                <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  Server-Only Private Payout Settings
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 text-[10px] font-mono text-neutral-600 dark:text-neutral-400">
                Server Vault Only
              </span>
            </div>

            <div className="p-3 rounded-lg border border-sky-200 dark:border-sky-500/25 bg-sky-50/70 dark:bg-sky-950/25 text-[11px] text-sky-900 dark:text-sky-200">
              Your payout phone number, PayPal email, and bank summary are stored privately on the server and never included in the public app bundle.
            </div>

            <form onSubmit={handleSavePayoutSettings} className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                  Private PayPal Payout Email
                </span>
                <input
                  type="email"
                  value={payoutSettings.paypalEmail}
                  onChange={(e) =>
                    setPayoutSettings((prev) => ({
                      ...prev,
                      paypalEmail: e.target.value,
                    }))
                  }
                  placeholder="Configured privately on server"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                  Private M-Pesa Payout Number
                </span>
                <input
                  type="tel"
                  value={payoutSettings.mpesaPhone}
                  onChange={(e) =>
                    setPayoutSettings((prev) => ({
                      ...prev,
                      mpesaPhone: e.target.value,
                    }))
                  }
                  placeholder="+254 7XX XXX XXX"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                  Bank Account Label (Server-Only)
                </span>
                <input
                  type="text"
                  value={payoutSettings.bankSummary}
                  onChange={(e) =>
                    setPayoutSettings((prev) => ({
                      ...prev,
                      bankSummary: e.target.value,
                    }))
                  }
                  placeholder="e.g. Primary Settlement Bank •••• 4821"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                  Default Revenue Routing Channel
                </span>
                <select
                  value={payoutSettings.upgradePayoutChannel}
                  onChange={(e) =>
                    setPayoutSettings((prev) => ({
                      ...prev,
                      upgradePayoutChannel: e.target.value as 'paypal' | 'mpesa',
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-medium"
                >
                  <option value="mpesa">M-Pesa Daraja (KES)</option>
                  <option value="paypal">PayPal Merchant Settlement (USD)</option>
                </select>
              </label>

              <button
                type="submit"
                disabled={savingPayouts}
                className="w-full py-2.5 px-4 rounded-lg bg-[#EA580C] hover:bg-orange-700 disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {savingPayouts ? 'Saving Server Payout Vault...' : 'Save Private Server Payout Settings'}
              </button>
            </form>
          </section>

          {/* 3. New Phone / Laptop Sign-In History */}
          <section className="xl:col-span-6 p-6 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Laptop className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  Signed-In Phones &amp; Laptops ({knownDevices.length})
                </h3>
              </div>
              <span className="text-[11px] text-neutral-500">Alerts on unrecognized devices</span>
            </div>

            {knownDevices.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Your current signed-in device will appear here once recorded.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto text-xs">
                {knownDevices.map((dev) => (
                  <div
                    key={dev.id}
                    className={`p-3 rounded-lg border flex flex-wrap items-center justify-between gap-3 ${
                      dev.acknowledged
                        ? 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black'
                        : 'border-amber-400 dark:border-amber-500/45 bg-amber-50/70 dark:bg-amber-950/25'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-2">
                        <span>{dev.deviceLabel}</span>
                        {!dev.acknowledged && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-bold uppercase">
                            New Sign-In
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                        IP: {dev.ipMasked} · Last active {new Date(dev.lastSeenAtMs).toLocaleString()}
                      </div>
                    </div>
                    {dev.acknowledged ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Trusted
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={ackDeviceId === dev.id}
                        onClick={() => void handleAcknowledgeDevice(dev.id)}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        {ackDeviceId === dev.id ? 'Confirming...' : 'Trust Device'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 4. Limited Helper Roles (Zero Other Admins by Default) */}
          <section className="xl:col-span-6 p-6 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  Limited Helper Roles ({helpers.length})
                </h3>
              </div>
              <span className="px-2 py-0.5 rounded bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/30 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                Earnings &amp; Payouts: Permanently Blocked
              </span>
            </div>

            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              No other admins exist by default. If you add support or moderation helpers later, their accounts are permanently excluded from Earnings, Activity Logs, Payout Settings, and Withdrawals.
            </p>

            <form onSubmit={handleAddHelper} className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
              <input
                type="email"
                required
                value={newHelperEmail}
                onChange={(e) => setNewHelperEmail(e.target.value)}
                placeholder="helper@example.com"
                className="sm:col-span-5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono"
              />
              <input
                type="text"
                value={newHelperName}
                onChange={(e) => setNewHelperName(e.target.value)}
                placeholder="Display name"
                className="sm:col-span-3 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              />
              <select
                value={newHelperRole}
                onChange={(e) => setNewHelperRole(e.target.value as HelperRoleKey)}
                className="sm:col-span-2 px-2 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-medium"
              >
                <option value="support_only">Support Only</option>
                <option value="moderation_only">Moderation Only</option>
              </select>
              <button
                type="submit"
                disabled={savingHelper}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>

            {helpers.length === 0 ? (
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-xs text-neutral-500 dark:text-neutral-400">
                No helpers added. Only your single Owner account has administrative capabilities.
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
                {helpers.map((h) => (
                  <div
                    key={h.id}
                    className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-neutral-950 dark:text-white truncate">
                        {h.displayName} · <span className="font-mono text-[11px]">{h.email}</span>
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Role:{' '}
                        <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                          {h.role === 'support_only' ? 'Support Tickets Only' : 'Moderation Only'}
                        </span>{' '}
                        · No Earnings/Payout Access
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={savingHelper}
                      onClick={() => void handleRevokeHelper(h.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Revoke</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
