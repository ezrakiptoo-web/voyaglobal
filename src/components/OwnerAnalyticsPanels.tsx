import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Landmark,
  Link2,
  Mail,
  MessageSquare,
  PiggyBank,
  RefreshCw,
  Scale,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { jsPDF } from 'jspdf';
import type {
  OwnerInvestorMetricKey,
  SupportedCurrencyCode,
} from '../types';
import {
  type OwnerEarningsOverviewPayload,
  convertUsdToDisplayCurrency,
} from '../modules/ownerEarnings/ownerEarningsTypes';
import { PublicInvestorView } from './PublicInvestorView';

export interface OwnerAnalyticsPanelsProps {
  data: OwnerEarningsOverviewPayload;
  displayCurrency: SupportedCurrencyCode;
  amountsHidden: boolean;
  adminEmail: string;
  accent: { text: string; bg: string; border: string; barFill: string };
  pad: string;
  fmt: (usd: number) => string;
  maskTextAmounts: (text: string) => string;
  getAdminHeaders: () => Promise<HeadersInit>;
  onRefreshOverview: () => Promise<void>;
  onNotice: (msg: string) => void;
}

const INVESTOR_METRIC_OPTIONS: Array<{
  key: OwnerInvestorMetricKey;
  label: string;
  desc: string;
}> = [
  { key: 'gross_volume', label: 'Gross Volume & Platform Revenue', desc: 'Total marketplace & platform totals' },
  { key: 'bookings_count', label: 'Confirmed Bookings Count', desc: 'Booking & marketplace order count' },
  { key: 'growth_pct', label: '30-Day Growth %', desc: 'Trailing 30d momentum percentage' },
  { key: 'net_margin', label: 'Net Margin %', desc: 'Margin percentage without payout amounts' },
  { key: 'top_countries', label: 'Top Countries Share', desc: 'Geographic volume % breakdown' },
  { key: 'source_mix', label: 'Revenue Stream Mix %', desc: 'Bookings vs Ads vs Subscriptions %' },
  { key: 'monthly_trend', label: 'Monthly Trend Chart', desc: 'Month-by-month gross volume chart' },
];

export const NetProfitAndTaxPanel: React.FC<OwnerAnalyticsPanelsProps> = ({
  data,
  displayCurrency,
  amountsHidden,
  adminEmail,
  accent,
  pad,
  fmt,
  getAdminHeaders,
  onRefreshOverview,
  onNotice,
}) => {
  const np = data.netProfitSummary;
  const [taxEnabled, setTaxEnabled] = useState(data.taxConfig.enabled);
  const [taxRatePct, setTaxRatePct] = useState(String(data.taxConfig.taxRatePct));
  const [reserveLabel, setReserveLabel] = useState(data.taxConfig.reserveLabel);
  const [jurisdictionNote, setJurisdictionNote] = useState(data.taxConfig.jurisdictionNote);
  const [savingTax, setSavingTax] = useState(false);
  const [settlingEntryId, setSettlingEntryId] = useState<string | null>(null);

  useEffect(() => {
    setTaxEnabled(data.taxConfig.enabled);
    setTaxRatePct(String(data.taxConfig.taxRatePct));
    setReserveLabel(data.taxConfig.reserveLabel);
    setJurisdictionNote(data.taxConfig.jurisdictionNote);
  }, [data.taxConfig]);

  const rates = data.exchangeRates;
  const waterfallData = [
    {
      name: 'Gross In',
      amount: Number(convertUsdToDisplayCurrency(np.grossMoneyCameInUsd, displayCurrency, rates).toFixed(2)),
      fill: '#0284c7',
    },
    {
      name: 'Partner Shares',
      amount: Number(convertUsdToDisplayCurrency(np.partnerSharesTotalUsd, displayCurrency, rates).toFixed(2)),
      fill: '#f59e0b',
    },
    {
      name: 'Gateway Fees',
      amount: Number(convertUsdToDisplayCurrency(np.paymentFeesDeductedUsd, displayCurrency, rates).toFixed(2)),
      fill: '#64748b',
    },
    {
      name: 'Refunds',
      amount: Number(convertUsdToDisplayCurrency(np.refundsDeductedUsd, displayCurrency, rates).toFixed(2)),
      fill: '#e11d48',
    },
    {
      name: 'Creators & Fund',
      amount: Number(
        convertUsdToDisplayCurrency(np.creatorEarningsUsd + np.communityFundUsd, displayCurrency, rates).toFixed(2)
      ),
      fill: '#8b5cf6',
    },
    {
      name: 'True Net Profit',
      amount: Number(convertUsdToDisplayCurrency(np.trueOwnerNetProfitUsd, displayCurrency, rates).toFixed(2)),
      fill: '#0D9488',
    },
  ];

  const handleSaveTaxConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTax(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/owner/earnings/tax-config', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          enabled: taxEnabled,
          taxRatePct: Number(taxRatePct),
          reserveLabel,
          jurisdictionNote,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotice(json.error || 'Unable to update Tax Reserve settings.');
        return;
      }
      await onRefreshOverview();
      onNotice(`Saved Tax Reserve setting (${taxEnabled ? `${taxRatePct}% active` : 'paused'}).`);
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Unable to update Tax Reserve settings.');
    } finally {
      setSavingTax(false);
    }
  };

  const handleSettlePartner = async (entryId: string, partnerName: string) => {
    setSettlingEntryId(entryId);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/owner/earnings/partners/${encodeURIComponent(entryId)}/settle`, {
        method: 'POST',
        headers,
      });
      const json = (await res.json()) as { error?: string; releasedUsd?: number };
      if (!res.ok) {
        onNotice(json.error || 'Unable to release partner held payout.');
        return;
      }
      await onRefreshOverview();
      onNotice(
        `Marked partner share ($${(json.releasedUsd || 0).toFixed(2)} USD) paid to ${partnerName}.`
      );
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Unable to release partner payout.');
    } finally {
      setSettlingEntryId(null);
    }
  };

  const handleExportAccountantCsv = () => {
    const headers = [
      'Month',
      'Gross Customer Money In (USD)',
      'Gateway Fees (USD)',
      'Refunds Deducted (USD)',
      'Partner Shares (USD)',
      'Creator Earnings (USD)',
      'Community Fund 2% (USD)',
      'True Owner Net Profit (USD)',
      'Tax Reserve Rate (%)',
      'Tax Reserve Accrued (USD)',
      'Spendable After Tax (USD)',
      'Confirmed Txns',
    ];
    const rows = data.monthlyAccountantReports.map((r) => [
      r.month,
      r.grossMoneyInUsd.toFixed(2),
      r.paymentFeesUsd.toFixed(2),
      r.refundsUsd.toFixed(2),
      r.partnerSharesUsd.toFixed(2),
      r.creatorSharesUsd.toFixed(2),
      r.communityFundUsd.toFixed(2),
      r.trueOwnerNetProfitUsd.toFixed(2),
      String(r.taxRatePct),
      r.taxReserveUsd.toFixed(2),
      r.spendableAfterTaxUsd.toFixed(2),
      String(r.confirmedCount),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NaviaGlobal-Accountant-Monthly-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotice('Downloaded Monthly Accountant CSV report.');
  };

  const handleExportAccountantPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(15);
    doc.text('NaviaGlobal Monthly Accountant & Tax Reserve Statement', 14, 16);
    doc.setFontSize(9);
    doc.text(
      `Owner: ${adminEmail} | Tax Reserve: ${data.taxConfig.enabled ? `${data.taxConfig.taxRatePct}% (${data.taxConfig.reserveLabel})` : 'Paused'} | Generated: ${new Date().toISOString().slice(0, 10)}`,
      14,
      22
    );
    doc.text(
      `Totals -> Gross In: $${np.grossMoneyCameInUsd.toFixed(2)} | Partner Shares: $${np.partnerSharesTotalUsd.toFixed(2)} | Fees: $${np.paymentFeesDeductedUsd.toFixed(2)} | True Owner Net Profit: $${np.trueOwnerNetProfitUsd.toFixed(2)} | Tax Reserve: $${np.taxReserveTotalUsd.toFixed(2)}`,
      14,
      28
    );

    let y = 38;
    doc.setFontSize(8.5);
    doc.text(
      'Month | Gross In | Fees | Refunds | Partners | Creators+Fund | True Net Profit | Tax Reserve | Spendable',
      14,
      y
    );
    y += 6;
    data.monthlyAccountantReports.forEach((r) => {
      if (y > 190) {
        doc.addPage();
        y = 18;
      }
      doc.text(
        `${r.month} | $${r.grossMoneyInUsd.toFixed(2)} | $${r.paymentFeesUsd.toFixed(2)} | $${r.refundsUsd.toFixed(2)} | $${r.partnerSharesUsd.toFixed(2)} | $${(r.creatorSharesUsd + r.communityFundUsd).toFixed(2)} | $${r.trueOwnerNetProfitUsd.toFixed(2)} | $${r.taxReserveUsd.toFixed(2)} (${r.taxRatePct}%) | $${r.spendableAfterTaxUsd.toFixed(2)}`,
        14,
        y
      );
      y += 6;
    });
    doc.save(`NaviaGlobal-Accountant-Tax-${new Date().toISOString().slice(0, 10)}.pdf`);
    onNotice('Downloaded Monthly Accountant PDF statement.');
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#0D9488]" />
            <span>True Net Profit, Money Held vs. Money Yours &amp; Tax Reserve</span>
          </h3>
          <p className="text-[11px] text-neutral-500">
            Shows what is genuinely yours after payment fees, refunds, partner shares, creator shares, and the 2% community fund.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 text-[11px] font-mono font-semibold text-neutral-600 dark:text-neutral-300">
          True Net Margin: {amountsHidden ? '••%' : `${np.netProfitMarginPct}%`}
        </span>
      </div>

      {/* 1. Net Profit Waterfall + Money Held vs Money Yours */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Net Profit View */}
        <div className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-neutral-950 dark:text-white">
                Net Profit View (What Is Really Yours)
              </div>
              <div className="text-[11px] text-neutral-500">
                Waterfall from total money collected to true owner profit
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-neutral-500 font-semibold">
                True Owner Profit
              </div>
              <div className={`font-mono text-lg font-bold tabular-nums ${accent.text}`}>
                {fmt(np.trueOwnerNetProfitUsd)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800">
              <div className="text-[11px] text-neutral-500">Total Money Came In</div>
              <div className="font-mono font-bold mt-0.5 tabular-nums">{fmt(np.grossMoneyCameInUsd)}</div>
            </div>
            <div className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800">
              <div className="text-[11px] text-neutral-500">- Partner Shares</div>
              <div className="font-mono font-bold text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
                -{fmt(np.partnerSharesTotalUsd)}
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800">
              <div className="text-[11px] text-neutral-500">- Payment Fees</div>
              <div className="font-mono font-bold text-neutral-700 dark:text-neutral-300 mt-0.5 tabular-nums">
                -{fmt(np.paymentFeesDeductedUsd)}
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800">
              <div className="text-[11px] text-neutral-500">- Refunds Issued</div>
              <div className="font-mono font-bold text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
                -{fmt(np.refundsDeductedUsd)}
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800">
              <div className="text-[11px] text-neutral-500">- Creators &amp; 2% Fund</div>
              <div className="font-mono font-bold text-violet-600 dark:text-violet-400 mt-0.5 tabular-nums">
                -{fmt(np.creatorEarningsUsd + np.communityFundUsd)}
              </div>
            </div>
            <div className={`p-2.5 rounded-lg border ${accent.border} bg-teal-50/40 dark:bg-teal-950/20`}>
              <div className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">= True Net Profit</div>
              <div className={`font-mono font-bold mt-0.5 tabular-nums ${accent.text}`}>
                {fmt(np.trueOwnerNetProfitUsd)}
              </div>
            </div>
          </div>

          <div className="h-44 w-full">
            {amountsHidden ? (
              <div className="h-full rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-xs text-neutral-500">
                Net Profit chart masked while Hide Amounts is active.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={waterfallData}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                    {waterfallData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Money Held vs Money Yours */}
        <div className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4`}>
          <div>
            <div className="text-xs font-bold text-neutral-950 dark:text-white">
              Money Held vs. Money Yours
            </div>
            <div className="text-[11px] text-neutral-500">
              Clear split between partner/escrow/tax funds held and what you can actually keep &amp; spend
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl border border-amber-300/70 dark:border-amber-500/35 bg-amber-50/50 dark:bg-amber-950/20 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-900 dark:text-amber-200">
                  Cash Held (Not Spendable)
                </span>
                <span className="font-mono font-bold text-amber-800 dark:text-amber-300 tabular-nums">
                  {fmt(np.totalMoneyHeldUsd)}
                </span>
              </div>
              <div className="space-y-1 text-[11px] text-amber-900/80 dark:text-amber-200/80">
                <div className="flex justify-between">
                  <span>Waiting to pay partners</span>
                  <span className="font-mono font-semibold tabular-nums">{fmt(np.partnerMoneyHeldUsd)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Pending unconfirmed escrow</span>
                  <span className="font-mono font-semibold tabular-nums">{fmt(np.pendingEscrowHeldUsd)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tax reserve set aside ({np.taxReserveRatePct}%)</span>
                  <span className="font-mono font-semibold tabular-nums">{fmt(np.taxReserveTotalUsd)}</span>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl border border-emerald-300/80 dark:border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-900 dark:text-emerald-200">
                  Money Truly Yours
                </span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {fmt(np.spendableCashAfterPayoutsUsd)}
                </span>
              </div>
              <div className="space-y-1 text-[11px] text-emerald-900/85 dark:text-emerald-200/80">
                <div className="flex justify-between">
                  <span>True Owner Net Profit</span>
                  <span className="font-mono font-semibold tabular-nums">{fmt(np.trulyYoursBeforeTaxUsd)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Keepable after tax reserve</span>
                  <span className="font-mono font-semibold tabular-nums">{fmt(np.trulySpendableAfterTaxUsd)}</span>
                </div>
                <div className="flex justify-between font-bold text-emerald-900 dark:text-emerald-200 pt-0.5 border-t border-emerald-200 dark:border-emerald-800/40">
                  <span>Spendable after owner withdrawals</span>
                  <span className="font-mono tabular-nums">{fmt(np.spendableCashAfterPayoutsUsd)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Partner Escrow Release Queue */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              <span>Partner Cash Held ({data.partnerHeldItems.length} awaiting payout)</span>
              <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">
                {fmt(np.partnerMoneyHeldUsd)}
              </span>
            </div>
            {data.partnerHeldItems.length === 0 ? (
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-500 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>All verified partner shares have been settled.</span>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                {data.partnerHeldItems.map((item) => (
                  <div
                    key={item.entryId}
                    className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate text-neutral-900 dark:text-white">
                        {item.partnerName} · <span className="font-mono text-[11px] text-neutral-500">{item.referenceCode}</span>
                      </div>
                      <div className="text-[11px] text-neutral-500 truncate">
                        {item.city}, {item.country} · {item.description}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                        {fmt(item.partnerShareHeldUsd)}
                      </span>
                      <button
                        type="button"
                        disabled={settlingEntryId === item.entryId}
                        onClick={() => void handleSettlePartner(item.entryId, item.partnerName)}
                        className="px-2.5 py-1 rounded-md bg-neutral-900 dark:bg-white text-white dark:text-black text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {settlingEntryId === item.entryId ? 'Settling...' : 'Mark Paid'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Tax Reserve & Monthly Accountant Statements */}
      <div className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="font-display text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <PiggyBank className="w-4 h-4 text-[#0D9488]" />
              <span>Automatic Tax Reserve &amp; Monthly Accountant Pack</span>
            </h4>
            <p className="text-[11px] text-neutral-500">
              Set your reserve percentage once and watch tax savings accumulate automatically on true owner net profit.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportAccountantCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-semibold cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-900"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Accountant CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportAccountantPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-semibold cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-900"
            >
              <FileText className="w-3.5 h-3.5 text-rose-600" />
              <span>Accountant PDF</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          <form onSubmit={handleSaveTaxConfig} className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-neutral-900 dark:text-white">Tax Reserve Percentage</span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold">
                <input
                  type="checkbox"
                  checked={taxEnabled}
                  onChange={(e) => setTaxEnabled(e.target.checked)}
                />
                <span>{taxEnabled ? 'Auto-Accruing' : 'Paused'}</span>
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] text-neutral-500">Rate (% of True Net Profit)</span>
                <span className="font-mono font-bold text-[#0D9488]">{taxRatePct}%</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={50}
                  step={0.5}
                  value={Number(taxRatePct) || 0}
                  onChange={(e) => setTaxRatePct(e.target.value)}
                  className="flex-1"
                />
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={taxRatePct}
                  onChange={(e) => setTaxRatePct(e.target.value)}
                  className="w-16 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black font-mono text-right"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <input
                type="text"
                value={reserveLabel}
                onChange={(e) => setReserveLabel(e.target.value)}
                placeholder="Reserve label (e.g. Corporate Income Tax)"
                className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
              />
              <input
                type="text"
                value={jurisdictionNote}
                onChange={(e) => setJurisdictionNote(e.target.value)}
                placeholder="Accountant note / jurisdiction"
                className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-[11px]"
              />
            </div>

            <button
              type="submit"
              disabled={savingTax}
              className={`w-full py-2 rounded-lg text-white font-bold cursor-pointer disabled:opacity-50 ${accent.bg}`}
            >
              {savingTax ? 'Saving...' : 'Save Tax Reserve Rate'}
            </button>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800 text-center">
              <div>
                <div className="text-[10px] text-neutral-500">This Month</div>
                <div className="font-mono font-bold tabular-nums">{fmt(np.taxReserveThisMonthUsd)}</div>
              </div>
              <div>
                <div className="text-[10px] text-neutral-500">This Year</div>
                <div className="font-mono font-bold tabular-nums">{fmt(np.taxReserveThisYearUsd)}</div>
              </div>
              <div>
                <div className="text-[10px] text-neutral-500">Total Saved</div>
                <div className={`font-mono font-bold tabular-nums ${accent.text}`}>{fmt(np.taxReserveTotalUsd)}</div>
              </div>
            </div>
          </form>

          <div className="lg:col-span-2 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-500">
                  <th className="py-2 pr-3">Month</th>
                  <th className="py-2 pr-3">Gross In</th>
                  <th className="py-2 pr-3">Fees &amp; Refunds</th>
                  <th className="py-2 pr-3">Partner / Creator / Fund</th>
                  <th className="py-2 pr-3">True Net Profit</th>
                  <th className="py-2 pr-3">Tax Reserve ({np.taxReserveRatePct}%)</th>
                  <th className="py-2">Spendable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800 font-mono tabular-nums">
                {data.monthlyAccountantReports.map((row) => (
                  <tr key={row.month}>
                    <td className="py-2 pr-3 font-bold text-neutral-900 dark:text-white">{row.month}</td>
                    <td className="py-2 pr-3">{fmt(row.grossMoneyInUsd)}</td>
                    <td className="py-2 pr-3 text-rose-600 dark:text-rose-400">
                      -{fmt(row.paymentFeesUsd + row.refundsUsd)}
                    </td>
                    <td className="py-2 pr-3 text-amber-600 dark:text-amber-400">
                      -{fmt(row.partnerSharesUsd + row.creatorSharesUsd + row.communityFundUsd)}
                    </td>
                    <td className={`py-2 pr-3 font-bold ${accent.text}`}>{fmt(row.trueOwnerNetProfitUsd)}</td>
                    <td className="py-2 pr-3 font-semibold">{fmt(row.taxReserveUsd)}</td>
                    <td className="py-2 font-semibold text-emerald-600 dark:text-emerald-400">
                      {fmt(row.spendableAfterTaxUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};

export const UnusualActivityPanel: React.FC<OwnerAnalyticsPanelsProps> = ({
  data,
  pad,
  fmt,
  maskTextAmounts,
  getAdminHeaders,
  onRefreshOverview,
  onNotice,
}) => {
  const [scanning, setScanning] = useState(false);
  const [ackBusyId, setAckBusyId] = useState<string | null>(null);

  const activeAlerts = data.unusualAlerts.filter((a) => !a.acknowledged);

  const handleScan = async () => {
    setScanning(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/owner/earnings/anomalies/scan', { method: 'POST', headers });
      if (res.ok) {
        await onRefreshOverview();
        onNotice('Completed ledger scan for sudden spikes, multi-refund accounts & repeated failures.');
      }
    } catch {
      onNotice('Unable to run unusual activity scan.');
    } finally {
      setScanning(false);
    }
  };

  const handleAck = async (id: string) => {
    setAckBusyId(id);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/owner/earnings/anomalies/${encodeURIComponent(id)}/acknowledge`, {
        method: 'POST',
        headers,
      });
      if (res.ok) {
        await onRefreshOverview();
        onNotice('Acknowledged unusual activity alert.');
      }
    } finally {
      setAckBusyId(null);
    }
  };

  return (
    <section className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600" />
            <span>Unusual Activity Alerts ({activeAlerts.length} Active)</span>
          </h3>
          <p className="text-[11px] text-neutral-500">
            Detects sudden spikes, many refunds from one account, and repeated failed payment attempts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleScan()}
          disabled={scanning}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-semibold cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
          <span>Run Anomaly Scan</span>
        </button>
      </div>

      {data.unusualAlerts.length === 0 ? (
        <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>No unusual spikes, multi-refund accounts, or repeated failed payment bursts detected.</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {data.unusualAlerts.map((alert) => (
            <div
              key={alert.id}
              className={`p-3.5 rounded-xl border space-y-2 ${
                alert.acknowledged
                  ? 'border-neutral-200 dark:border-neutral-800 opacity-65'
                  : alert.severity === 'critical'
                    ? 'border-rose-300 dark:border-rose-500/40 bg-rose-50/40 dark:bg-rose-950/20'
                    : 'border-amber-300 dark:border-amber-500/40 bg-amber-50/40 dark:bg-amber-950/20'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-neutral-950 dark:text-white">
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${
                      alert.severity === 'critical' ? 'text-rose-600' : 'text-amber-600'
                    }`}
                  />
                  <span>{alert.title}</span>
                </div>
                <span className="font-mono font-bold tabular-nums shrink-0">{fmt(alert.exposureUsd)}</span>
              </div>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
                {maskTextAmounts(alert.detail)}
              </p>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[10px] uppercase font-bold tracking-wider text-neutral-500">
                  {alert.kind.replace(/_/g, ' ')} · {alert.count} events
                </span>
                {alert.acknowledged ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600">
                    <Check className="w-3.5 h-3.5" />
                    Reviewed
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={ackBusyId === alert.id}
                    onClick={() => void handleAck(alert.id)}
                    className="px-2.5 py-1 rounded-md bg-neutral-900 dark:bg-white text-white dark:text-black text-[11px] font-semibold cursor-pointer"
                  >
                    {ackBusyId === alert.id ? 'Saving...' : 'Acknowledge'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export const AiEarningsForecastPanel: React.FC<OwnerAnalyticsPanelsProps> = ({
  accent,
  data,
  pad,
  fmt,
  maskTextAmounts,
  getAdminHeaders,
  onRefreshOverview,
  onNotice,
}) => {
  const [generating, setGenerating] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const forecast = data.lastForecast;

  const handleGenerate = async () => {
    setGenerating(true);
    setForecastError(null);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/owner/earnings/forecast', {
        method: 'POST',
        headers,
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(json.error || `Unable to generate AI estimate (${res.status}).`);
      }
      await onRefreshOverview();
      onNotice('Generated AI next-month earnings estimate (strictly labeled as an estimate).');
    } catch (err) {
      setForecastError(err instanceof Error ? err.message : 'Unable to reach Gemini AI service.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <section className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#EA580C]" />
              <span>AI Earnings Forecast (Next Month)</span>
            </h3>
            <span className="px-2 py-0.5 rounded border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 text-[10px] font-bold uppercase tracking-wider">
              AI ESTIMATE · NOT CONFIRMED REVENUE
            </span>
          </div>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            Uses historical bookings, platform trends, and active campaigns to estimate next month — never mixed with confirmed cash.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleGenerate()}
          disabled={generating}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-xs font-bold cursor-pointer disabled:opacity-50 ${accent.bg}`}
        >
          <Sparkles className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
          <span>{generating ? 'Analyzing Trends...' : forecast ? 'Refresh AI Estimate' : 'Generate AI Estimate'}</span>
        </button>
      </div>

      {forecastError && (
        <div className="p-3 rounded-lg border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
          {forecastError}
        </div>
      )}

      {!forecast && !forecastError && (
        <div className="p-4 rounded-xl border border-dashed border-neutral-200 dark:border-neutral-800 text-xs text-neutral-500">
          Click <strong>Generate AI Estimate</strong> to run a conservative next-month revenue and booking projection from your live historical ledger.
        </div>
      )}

      {forecast && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800">
              <div className="text-[11px] text-neutral-500">Est. True Net Profit ({forecast.nextMonthLabel})</div>
              <div className={`font-mono text-lg font-bold mt-1 tabular-nums ${accent.text}`}>
                ~{fmt(forecast.estimatedTrueNetProfitUsd)}
              </div>
              <div className="text-[10px] text-neutral-500 mt-0.5">
                Range: {fmt(forecast.lowRangeUsd)} – {fmt(forecast.highRangeUsd)}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800">
              <div className="text-[11px] text-neutral-500">Est. Spendable After Tax</div>
              <div className="font-mono text-lg font-bold mt-1 tabular-nums text-neutral-950 dark:text-white">
                ~{fmt(forecast.estimatedSpendableAfterTaxUsd)}
              </div>
              <div className="text-[10px] text-neutral-500 mt-0.5">
                Projected keepable owner cash
              </div>
            </div>
            <div className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800">
              <div className="text-[11px] text-neutral-500">Est. Gross Customer Volume</div>
              <div className="font-mono text-lg font-bold mt-1 tabular-nums text-neutral-950 dark:text-white">
                ~{fmt(forecast.estimatedGrossUsd)}
              </div>
              <div className="text-[10px] text-neutral-500 mt-0.5">Total projected traveler spend</div>
            </div>
            <div className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800">
              <div className="text-[11px] text-neutral-500">Est. Confirmed Bookings</div>
              <div className="font-mono text-lg font-bold mt-1 tabular-nums text-neutral-950 dark:text-white">
                ~{forecast.expectedBookingsCount}
              </div>
              <div className="text-[10px] text-neutral-500 mt-0.5 uppercase">
                Trend: {forecast.trendDirection} ({forecast.trendPct >= 0 ? '+' : ''}
                {forecast.trendPct}%) · {forecast.modelUsed}
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 space-y-2">
            <div className="font-semibold text-neutral-900 dark:text-white">Forecast Rationale (Estimate)</div>
            <p className="text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {maskTextAmounts(forecast.summary)}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div>
                <div className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">Key Drivers</div>
                <ul className="space-y-1 text-[11px] text-neutral-600 dark:text-neutral-300 list-disc pl-4">
                  {forecast.keyDrivers.map((d, i) => (
                    <li key={i}>{maskTextAmounts(d)}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-amber-700 dark:text-amber-400 mb-1">Risk Factors</div>
                <ul className="space-y-1 text-[11px] text-neutral-600 dark:text-neutral-300 list-disc pl-4">
                  {forecast.risksToWatch.map((r, i) => (
                    <li key={i}>{maskTextAmounts(r)}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export const DailySummaryAndInvestorPanel: React.FC<OwnerAnalyticsPanelsProps> = ({
  accent,
  data,
  pad,
  maskTextAmounts,
  getAdminHeaders,
  onRefreshOverview,
  onNotice,
}) => {
  const ds = data.dailySummaryConfig;
  const [summaryEnabled, setSummaryEnabled] = useState(ds.enabled);
  const [summaryChannel, setSummaryChannel] = useState<'email' | 'sms' | 'both'>(ds.channel);
  const [summaryHour, setSummaryHour] = useState(String(ds.sendHourLocal));
  const [sendingSummary, setSendingSummary] = useState(false);

  const [invLabel, setInvLabel] = useState('Partner Growth Snapshot');
  const [invRecipient, setInvRecipient] = useState('');
  const [invExpiryHours, setInvExpiryHours] = useState('168');
  const [invMetrics, setInvMetrics] = useState<OwnerInvestorMetricKey[]>([
    'gross_volume',
    'bookings_count',
    'growth_pct',
    'top_countries',
    'monthly_trend',
  ]);
  const [creatingLink, setCreatingLink] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewToken, setPreviewToken] = useState<string | null>(null);

  useEffect(() => {
    setSummaryEnabled(ds.enabled);
    setSummaryChannel(ds.channel);
    setSummaryHour(String(ds.sendHourLocal));
  }, [ds]);

  const handleSaveSummaryConfig = async () => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/owner/earnings/daily-summary/config', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          enabled: summaryEnabled,
          channel: summaryChannel,
          sendHourLocal: Number(summaryHour),
        }),
      });
      if (!res.ok) {
        onNotice('Unable to save Daily Private Summary preferences.');
        return;
      }
      await onRefreshOverview();
      onNotice('Saved Daily Private Summary delivery schedule.');
    } catch {
      onNotice('Unable to save Daily Private Summary preferences.');
    }
  };

  const handleSendSummaryNow = async () => {
    setSendingSummary(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/owner/earnings/daily-summary/send-now', {
        method: 'POST',
        headers,
        body: JSON.stringify({ channel: summaryChannel }),
      });
      const json = (await res.json()) as {
        error?: string;
        delivery?: { targetMasked: string; deliveryMode: string };
      };
      if (!res.ok) {
        onNotice(json.error || 'Unable to send Daily Private Summary.');
        return;
      }
      await onRefreshOverview();
      onNotice(
        `Sent yesterday's private summary to verified destination (${json.delivery?.targetMasked || 'Owner'}).`
      );
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Unable to send Daily Private Summary.');
    } finally {
      setSendingSummary(false);
    }
  };

  const toggleMetric = (k: OwnerInvestorMetricKey) => {
    setInvMetrics((prev) =>
      prev.includes(k) ? prev.filter((item) => item !== k) : [...prev, k]
    );
  };

  const handleCreateInvestorLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invMetrics.length === 0) {
      onNotice('Select at least one metric to include in the Investor View.');
      return;
    }
    setCreatingLink(true);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/owner/earnings/investor-links', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          label: invLabel,
          recipientHint: invRecipient || undefined,
          allowedMetrics: invMetrics,
          expiryHours: Number(invExpiryHours),
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotice(json.error || 'Unable to create Investor View link.');
        return;
      }
      setInvRecipient('');
      await onRefreshOverview();
      onNotice('Created expiring read-only Investor View link.');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Unable to create Investor View link.');
    } finally {
      setCreatingLink(false);
    }
  };

  const handleRevokeLink = async (id: string) => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/owner/earnings/investor-links/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
      });
      if (res.ok) {
        await onRefreshOverview();
        onNotice('Cancelled Investor View link immediately.');
      }
    } catch {
      onNotice('Unable to cancel Investor View link.');
    }
  };

  const handleCopyLink = async (id: string, token: string) => {
    const shareUrl = `${window.location.origin}/?investorView=${encodeURIComponent(token)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2500);
      onNotice('Copied expiring read-only Investor View link to clipboard.');
    } catch {
      onNotice('Copy blocked by browser permissions.');
    }
  };

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 1. Daily Private Summary */}
      <div className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4 text-xs`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <BellRing className="w-4 h-4 text-[#0D9488]" />
              <span>Daily Private Summary</span>
            </h3>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Sends a short summary of yesterday&apos;s earnings ONLY to your server-verified Owner phone or email.
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={summaryEnabled}
              onChange={(e) => setSummaryEnabled(e.target.checked)}
            />
            <span>{summaryEnabled ? 'Scheduled' : 'Off'}</span>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">Verified Channel</label>
            <select
              value={summaryChannel}
              onChange={(e) => setSummaryChannel(e.target.value as 'email' | 'sms' | 'both')}
              className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
            >
              <option value="email">Verified Owner Email</option>
              <option value="sms">Verified Owner Phone (SMS)</option>
              <option value="both">Both Verified Email &amp; SMS</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Daily Dispatch Hour</label>
            <select
              value={summaryHour}
              onChange={(e) => setSummaryHour(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black font-mono"
            >
              {[6, 7, 8, 9, 12, 18, 20, 21].map((hr) => (
                <option key={hr} value={hr}>
                  {String(hr).padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleSaveSummaryConfig()}
            className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 font-semibold cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-900"
          >
            Save Schedule
          </button>
          <button
            type="button"
            onClick={() => void handleSendSummaryNow()}
            disabled={sendingSummary}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white font-bold cursor-pointer disabled:opacity-50 ${accent.bg}`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sendingSummary ? 'Dispatching...' : "Send Yesterday's Summary Now"}</span>
          </button>
        </div>

        <div className="space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
          <div className="font-semibold text-neutral-700 dark:text-neutral-300">
            Recent Verified Owner Dispatches ({ds.history.length})
          </div>
          {ds.history.length === 0 ? (
            <div className="p-3 rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-500">
              No daily private summaries dispatched yet. Click <strong>Send Yesterday&apos;s Summary Now</strong> to send a private digest.
            </div>
          ) : (
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {ds.history.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-bold text-neutral-900 dark:text-white">
                      {item.channel === 'sms' ? <MessageSquare className="w-3 h-3" /> : <Mail className="w-3 h-3" />}
                      <span>To {item.targetMasked}</span>
                    </span>
                    <span className="font-mono text-neutral-500">
                      {new Date(item.sentAtMs).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed">
                    {maskTextAmounts(item.summaryText)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 2. Expiring Read-Only Investor View */}
      <div className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4 text-xs`}>
        <div>
          <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <Landmark className="w-4 h-4 text-[#0D9488]" />
            <span>Expiring Read-Only Investor View</span>
          </h3>
          <p className="text-[11px] text-neutral-500 mt-0.5">
            Share chosen growth metrics (like bookings and volume) with a prospective partner — never payout details, and cancel anytime.
          </p>
        </div>

        <form onSubmit={handleCreateInvestorLink} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={invLabel}
              onChange={(e) => setInvLabel(e.target.value)}
              placeholder="Snapshot label"
              className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
            />
            <input
              type="text"
              value={invRecipient}
              onChange={(e) => setInvRecipient(e.target.value)}
              placeholder="Partner name (optional)"
              className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
            />
            <select
              value={invExpiryHours}
              onChange={(e) => setInvExpiryHours(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
            >
              <option value="24">Expires in 24 Hours</option>
              <option value="168">Expires in 7 Days</option>
              <option value="720">Expires in 30 Days</option>
            </select>
          </div>

          <div>
            <div className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400 mb-1.5">
              Choose Allowed Metrics (Payout accounts &amp; private numbers permanently excluded):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {INVESTOR_METRIC_OPTIONS.map((opt) => (
                <label
                  key={opt.key}
                  className="flex items-start gap-2 p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={invMetrics.includes(opt.key)}
                    onChange={() => toggleMetric(opt.key)}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-semibold text-neutral-900 dark:text-white leading-tight">
                      {opt.label}
                    </div>
                    <div className="text-[10px] text-neutral-500">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={creatingLink}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white font-bold cursor-pointer disabled:opacity-50 ${accent.bg}`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{creatingLink ? 'Creating Link...' : 'Create Expiring Investor Link'}</span>
          </button>
        </form>

        <div className="space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
          <div className="font-semibold text-neutral-700 dark:text-neutral-300">
            Investor Share Links ({data.investorLinks.length})
          </div>
          {data.investorLinks.length === 0 ? (
            <div className="p-3 rounded-lg border border-dashed border-neutral-200 dark:border-neutral-800 text-[11px] text-neutral-500">
              No Investor View links created yet.
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {data.investorLinks.map((lnk) => {
                const isExpired = lnk.revoked || Date.now() > lnk.expiresAtMs;
                return (
                  <div
                    key={lnk.id}
                    className={`p-2.5 rounded-lg border space-y-1.5 ${
                      isExpired
                        ? 'border-neutral-200 dark:border-neutral-800 opacity-60'
                        : 'border-teal-500/35 bg-teal-50/30 dark:bg-teal-950/15'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-neutral-950 dark:text-white truncate">
                        {lnk.label} {lnk.recipientHint ? `· ${lnk.recipientHint}` : ''}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          lnk.revoked
                            ? 'bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                            : Date.now() > lnk.expiresAtMs
                              ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600'
                              : 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {lnk.revoked ? 'Cancelled' : Date.now() > lnk.expiresAtMs ? 'Expired' : 'Active'}
                      </span>
                    </div>

                    <div className="text-[11px] text-neutral-500 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        {lnk.allowedMetrics.length} metrics · {lnk.viewsCount} views · Expires{' '}
                        {new Date(lnk.expiresAtMs).toLocaleDateString()}
                      </span>
                      {!isExpired && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleCopyLink(lnk.id, lnk.token)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 font-semibold cursor-pointer hover:bg-white dark:hover:bg-neutral-900"
                          >
                            {copiedId === lnk.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedId === lnk.id ? 'Copied' : 'Copy Link'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewToken(lnk.token)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 font-semibold cursor-pointer hover:bg-white dark:hover:bg-neutral-900"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRevokeLink(lnk.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Cancel</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* In-app Embedded Investor View Preview Modal (avoids window.open inside iFrame) */}
      {previewToken && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-2xl">
            <PublicInvestorView
              token={previewToken}
              embeddedPreview
              onExitToMainApp={() => setPreviewToken(null)}
            />
          </div>
        </div>
      )}
    </section>
  );
};
