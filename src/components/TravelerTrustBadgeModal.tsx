import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  CheckCircle2,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import { getCountryConfig } from '../config/countryConfig';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import type {
  TravelerTrustBadgeRecord,
  TravelerTrustSummary,
  TrustDocumentType,
} from '../types';
import { safeParseResponseJson } from '../utils/safeFetch';

export function TravelerTrustPill({
  uid,
  compact = false,
}: {
  uid: string;
  compact?: boolean;
}) {
  const [summary, setSummary] = useState<TravelerTrustSummary | null>(null);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    fetch(`/api/trust-badge/badge-summary/${encodeURIComponent(uid)}`)
      .then((r) => r.json())
      .then((json: { summary?: TravelerTrustSummary }) => {
        if (active && json?.summary) setSummary(json.summary);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [uid]);

  if (!summary || !summary.verified) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-neutral-200/70 dark:bg-neutral-800 text-[10px] font-semibold text-neutral-600 dark:text-neutral-300">
        <ShieldCheck className="w-3 h-3 opacity-60" />
        <span>ID Unverified</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
      <BadgeCheck className="w-3 h-3 shrink-0" />
      <span>
        {summary.tier === 'trusted_gold' ? 'Trusted Gold' : 'ID Verified'}
        {!compact ? ` · ${summary.reliabilityScorePct}% Show-Up` : ''}
      </span>
    </span>
  );
}

interface TravelerTrustBadgeCardProps {
  displayName: string;
  completedTripsCount: number;
  defaultOpenModal?: boolean;
}

export function TravelerTrustBadgeCard({
  displayName,
  completedTripsCount,
  defaultOpenModal = false,
}: TravelerTrustBadgeCardProps) {
  const { passportCountry, homeCountry } = useGlobalPreferences();
  const preferredCountryName =
    getCountryConfig(passportCountry || homeCountry || 'KE').countryName || 'Kenya';

  const [badge, setBadge] = useState<TravelerTrustBadgeRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(defaultOpenModal);

  useEffect(() => {
    if (defaultOpenModal) setModalOpen(true);
  }, [defaultOpenModal]);

  const [documentType, setDocumentType] = useState<TrustDocumentType>('passport');
  const [issuingCountry, setIssuingCountry] = useState(preferredCountryName);
  const [documentNumber, setDocumentNumber] = useState('');
  const [pledgeAccepted, setPledgeAccepted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const token = await auth.currentUser?.getIdToken().catch(() => null);
        if (!token) return;
        const resp = await fetch('/api/trust-badge/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const parsed = await safeParseResponseJson<{
          badge?: TravelerTrustBadgeRecord | null;
        }>(resp);
        if (active && resp.ok && parsed.data) {
          setBadge(parsed.data.badge || null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async () => {
    setError(null);
    if (documentNumber.trim().length < 5) {
      setError('Enter at least 5 characters of your ID/Passport number.');
      return;
    }
    if (!pledgeAccepted) {
      setError('Please accept the on-time arrival & cancellation pledge.');
      return;
    }
    setSubmitting(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) throw new Error('Sign in required.');
      const resp = await fetch('/api/trust-badge/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          displayName,
          documentType,
          issuingCountry,
          documentNumber,
          noShowPledgeAccepted: pledgeAccepted,
          completedTrips: completedTripsCount,
        }),
      });
      const parsed = await safeParseResponseJson<{
        badge?: TravelerTrustBadgeRecord;
        error?: string;
      }>(resp);
      if (!resp.ok || !parsed.data?.badge) {
        throw new Error(parsed.data?.error || 'Verification failed.');
      }
      setBadge(parsed.data.badge);
      setDocumentNumber('');
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify ID.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              badge?.verified
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-orange-500/15 text-orange-600 dark:text-orange-400'
            }`}
          >
            {badge?.verified ? (
              <BadgeCheck className="w-5 h-5" />
            ) : (
              <Award className="w-5 h-5" />
            )}
          </div>
          <div>
            <div className="font-display text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <span>Traveler Trust Badge</span>
              {badge?.verified && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                  {badge.tier === 'trusted_gold' ? 'TRUSTED GOLD' : 'ID VERIFIED'}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Verify your ID once so local guides, drivers, photographers &amp; hosts accept your bookings faster with higher reliability confidence.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
            badge?.verified
              ? 'border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
              : 'bg-orange-500 hover:bg-orange-400 text-black'
          }`}
        >
          {loading
            ? 'Checking...'
            : badge?.verified
              ? 'Update Verification'
              : 'Verify ID Once'}
        </button>
      </div>

      {badge?.verified && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          <div className="rounded-lg bg-neutral-50 dark:bg-neutral-900 px-3 py-2 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] text-neutral-500 uppercase">Document</div>
            <div className="text-xs font-bold text-neutral-900 dark:text-white">
              {badge.documentType.replace('_', ' ').toUpperCase()} ••••{badge.docLast4}
            </div>
          </div>
          <div className="rounded-lg bg-neutral-50 dark:bg-neutral-900 px-3 py-2 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] text-neutral-500 uppercase">Issuing Country</div>
            <div className="text-xs font-bold text-neutral-900 dark:text-white">
              {badge.issuingCountry}
            </div>
          </div>
          <div className="rounded-lg bg-neutral-50 dark:bg-neutral-900 px-3 py-2 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] text-neutral-500 uppercase">Show-Up Score</div>
            <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              {badge.reliabilityScorePct}% Reliable
            </div>
          </div>
          <div className="rounded-lg bg-neutral-50 dark:bg-neutral-900 px-3 py-2 border border-neutral-200 dark:border-neutral-800">
            <div className="text-[10px] text-neutral-500 uppercase">Completed Trips</div>
            <div className="text-xs font-bold text-neutral-900 dark:text-white">
              {Math.max(badge.completedTrips, completedTripsCount)} trips ({badge.noShowCount} no-shows)
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>One-Time Traveler ID Verification</span>
                </h4>
                <p className="text-xs text-neutral-500">
                  Partners only see your &quot;ID Verified&quot; shield and reliability score — never your raw document number.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-neutral-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 space-y-1">
                <span>Document Type</span>
                <select
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value as TrustDocumentType)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs"
                >
                  <option value="passport">International Passport</option>
                  <option value="national_id">National Identity Card</option>
                  <option value="drivers_license">Driver&apos;s License</option>
                </select>
              </label>

              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 space-y-1">
                <span>Issuing Country</span>
                <input
                  type="text"
                  value={issuingCountry}
                  onChange={(e) => setIssuingCountry(e.target.value)}
                  placeholder="e.g. Kenya, United States, France"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs"
                />
              </label>

              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 space-y-1">
                <span>ID / Passport Number (Hashed &amp; Last-4 Only Stored)</span>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    value={documentNumber}
                    onChange={(e) => setDocumentNumber(e.target.value)}
                    placeholder="Enter full document number once"
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs"
                  />
                </div>
              </label>

              <label className="flex items-start gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pledgeAccepted}
                  onChange={(e) => setPledgeAccepted(e.target.checked)}
                  className="mt-0.5 rounded border-neutral-400"
                />
                <span>
                  I pledge to honor confirmed check-in times with hosts &amp; guides or cancel within the partner&apos;s free window to protect no-show reliability.
                </span>
              </label>

              {error && (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{submitting ? 'Verifying...' : 'Issue My Verified Trust Badge'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
