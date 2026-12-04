import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Clock,
  Globe,
  Lock,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { PublicInvestorViewPayload } from '../types';
import { safeParseResponseJson } from '../utils/safeFetch';

export interface PublicInvestorViewProps {
  token: string;
  onExitToMainApp: () => void;
  embeddedPreview?: boolean;
}

export const PublicInvestorView: React.FC<PublicInvestorViewProps> = ({
  token,
  onExitToMainApp,
  embeddedPreview = false,
}) => {
  const [payload, setPayload] = useState<PublicInvestorViewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchInvestorSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/investor-view/${encodeURIComponent(token)}`, {
        cache: 'no-store',
      });
      const parsed = await safeParseResponseJson<
        PublicInvestorViewPayload & { error?: string }
      >(res);
      if (!parsed.ok || !parsed.data || !parsed.data.valid) {
        throw new Error(
          parsed.error ||
            parsed.data?.error ||
            'This Investor View link has expired or been cancelled by the platform owner.'
        );
      }
      setPayload(parsed.data);
      setError(null);
    } catch (err) {
      setPayload(null);
      setError(
        err instanceof Error
          ? err.message
          : 'This Investor View link is unavailable.'
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void fetchInvestorSnapshot();
  }, [fetchInvestorSnapshot]);

  const formatRemaining = (expiresAtMs: number) => {
    const diffMs = Math.max(0, expiresAtMs - Date.now());
    const hrs = Math.floor(diffMs / 3600000);
    const days = Math.floor(hrs / 24);
    if (days >= 1) return `${days}d ${hrs % 24}h remaining`;
    if (hrs >= 1) return `${hrs}h remaining`;
    const mins = Math.max(1, Math.floor(diffMs / 60000));
    return `${mins}m remaining`;
  };

  return (
    <div
      className={`${
        embeddedPreview ? 'min-h-[75vh]' : 'min-h-screen'
      } bg-neutral-50 dark:bg-[#05080f] text-neutral-950 dark:text-neutral-100 flex flex-col`}
    >
      <header className="border-b border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-black/90 backdrop-blur-xs sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#0D9488] text-white flex items-center justify-center shrink-0">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <div className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                NaviaGlobal · Read-Only Investor View
              </div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1.5">
                <Lock className="w-3 h-3" />
                <span>Aggregated Growth Metrics Only · Zero Payout or Private Owner Data</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchInvestorSnapshot()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onExitToMainApp}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-semibold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{embeddedPreview ? 'Close Preview' : 'Return to NaviaGlobal'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-6 space-y-5">
        {loading && !payload && (
          <div className="p-8 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs text-neutral-500 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin" />
            <span>Verifying expiring Investor View token...</span>
          </div>
        )}

        {error && (
          <div className="p-6 rounded-xl border border-rose-300 dark:border-rose-500/35 bg-white dark:bg-neutral-950 space-y-3">
            <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-bold text-sm">
              <AlertTriangle className="w-5 h-5" />
              <span>Investor View Link Expired or Cancelled</span>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              {error}
            </p>
            <button
              type="button"
              onClick={onExitToMainApp}
              className="px-4 py-2 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-semibold cursor-pointer"
            >
              {embeddedPreview ? 'Close Preview' : 'Go to NaviaGlobal'}
            </button>
          </div>
        )}

        {payload && !error && (
          <>
            {/* Snapshot Header */}
            <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0D9488] dark:text-teal-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verified Read-Only Snapshot</span>
                </div>
                <h1 className="font-display text-lg font-bold text-neutral-950 dark:text-white mt-0.5">
                  {payload.label}
                </h1>
                {payload.recipientHint && (
                  <div className="text-xs text-neutral-500 mt-0.5">
                    Prepared for: <span className="font-semibold text-neutral-800 dark:text-neutral-200">{payload.recipientHint}</span>
                  </div>
                )}
              </div>

              <div className="text-right space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 text-[11px] font-semibold">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatRemaining(payload.expiresAtMs)}</span>
                </div>
                <div className="text-[11px] text-neutral-500">
                  Expires {new Date(payload.expiresAtMs).toLocaleString()}
                </div>
              </div>
            </div>

            {/* Selected Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {typeof payload.metrics.grossCustomerVolumeUsd === 'number' && (
                <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
                  <div className="text-[11px] font-medium text-neutral-500">
                    Gross Marketplace Volume
                  </div>
                  <div className="font-mono text-xl font-bold text-[#0D9488] dark:text-teal-300 mt-1 tabular-nums">
                    ${payload.metrics.grossCustomerVolumeUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  {typeof payload.metrics.confirmedPlatformRevenueUsd === 'number' && (
                    <div className="text-[11px] text-neutral-500 mt-1 font-mono tabular-nums">
                      Platform Gross: ${payload.metrics.confirmedPlatformRevenueUsd.toLocaleString()}
                    </div>
                  )}
                </div>
              )}

              {typeof payload.metrics.bookingsCount === 'number' && (
                <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
                  <div className="text-[11px] font-medium text-neutral-500">
                    Confirmed Bookings &amp; Orders
                  </div>
                  <div className="font-mono text-xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
                    {payload.metrics.bookingsCount.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-neutral-500 mt-1 font-mono tabular-nums">
                    {payload.metrics.confirmedTransactionsCount ?? 0} total settled transactions
                  </div>
                </div>
              )}

              {typeof payload.metrics.growthPct === 'number' && (
                <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
                  <div className="text-[11px] font-medium text-neutral-500">
                    30-Day Growth Momentum
                  </div>
                  <div
                    className={`font-mono text-xl font-bold mt-1 tabular-nums flex items-center gap-1 ${
                      payload.metrics.growthPct >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    <TrendingUp className="w-4 h-4" />
                    <span>
                      {payload.metrics.growthPct >= 0 ? '+' : ''}
                      {payload.metrics.growthPct}%
                    </span>
                  </div>
                  <div className="text-[11px] text-neutral-500 mt-1">
                    vs. trailing 30-day window
                  </div>
                </div>
              )}

              {typeof payload.metrics.netMarginPct === 'number' && (
                <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
                  <div className="text-[11px] font-medium text-neutral-500">
                    Platform Net Margin
                  </div>
                  <div className="font-mono text-xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
                    {payload.metrics.netMarginPct}%
                  </div>
                  <div className="text-[11px] text-neutral-500 mt-1">
                    After partner &amp; gateway shares
                  </div>
                </div>
              )}
            </div>

            {/* Monthly Trend Chart (if allowed) */}
            {payload.metrics.monthlyTrend && payload.metrics.monthlyTrend.length > 0 && (
              <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                    Monthly Gross Volume Trend (USD)
                  </h2>
                  <span className="text-[11px] text-neutral-500">
                    Confirmed settlements only
                  </span>
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={payload.metrics.monthlyTrend}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="grossVolumeUsd"
                        name="Gross Volume (USD)"
                        stroke="#0D9488"
                        fill="#0D9488"
                        fillOpacity={0.2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Top Countries & Revenue Mix */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {payload.metrics.topCountries && payload.metrics.topCountries.length > 0 && (
                <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
                  <h2 className="font-display text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-[#0D9488]" />
                    <span>Top Countries by Volume Share</span>
                  </h2>
                  <div className="space-y-2.5 text-xs">
                    {payload.metrics.topCountries.map((c) => (
                      <div key={c.country} className="space-y-1">
                        <div className="flex justify-between font-semibold">
                          <span>{c.country}</span>
                          <span className="font-mono tabular-nums">
                            {c.sharePct}% ({c.count} txns)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-neutral-100 dark:bg-neutral-900 overflow-hidden">
                          <div
                            className="h-full bg-[#0D9488]"
                            style={{ width: `${Math.min(100, c.sharePct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {payload.metrics.sourceMix && payload.metrics.sourceMix.length > 0 && (
                <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
                  <h2 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                    Revenue Stream Mix (%)
                  </h2>
                  <div className="space-y-2.5 text-xs">
                    {payload.metrics.sourceMix.map((s) => (
                      <div key={s.label} className="space-y-1">
                        <div className="flex justify-between font-semibold">
                          <span>{s.label}</span>
                          <span className="font-mono tabular-nums">{s.sharePct}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-neutral-100 dark:bg-neutral-900 overflow-hidden">
                          <div
                            className="h-full bg-[#EA580C]"
                            style={{ width: `${Math.min(100, s.sharePct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-100/70 dark:bg-neutral-900/50 text-[11px] text-neutral-600 dark:text-neutral-400 flex items-center justify-between flex-wrap gap-2">
              <span>
                Security Guarantee: Owner bank accounts, M-Pesa/PayPal destinations, personal balances, tax reserves, and traveler PII are strictly excluded from Investor View tokens.
              </span>
              <span className="font-mono">
                Synced {new Date(payload.generatedAtMs).toLocaleTimeString()}
              </span>
            </div>
          </>
        )}
      </main>
    </div>
  );
};

export default PublicInvestorView;
