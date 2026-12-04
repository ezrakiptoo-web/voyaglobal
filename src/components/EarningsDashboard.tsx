import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Film,
  History,
  Lock,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { auth } from '../firebase';
import { SUPPORTED_CURRENCIES } from '../config/countryConfig';
import type {
  OwnerDashboardPreferences,
  OwnerDashboardSectionId,
  OwnerLedgerStatus,
  OwnerPaymentChannel,
  OwnerPrivatePayoutSettings,
  OwnerRevenueSourceKey,
  SupportedCurrencyCode,
} from '../types';
import {
  DEFAULT_OWNER_PREFERENCES,
  NOTIFICATION_TRIGGER_LABELS,
  OWNER_KPI_CATALOG,
  OWNER_PAYMENT_CHANNEL_LABELS,
  OWNER_SOURCE_META,
  type OwnerEarningsOverviewPayload,
  convertUsdToDisplayCurrency,
  formatMoneyInCurrency,
  formatUsdConverted,
} from '../modules/ownerEarnings/ownerEarningsTypes';
import {
  AiEarningsForecastPanel,
  DailySummaryAndInvestorPanel,
  NetProfitAndTaxPanel,
  UnusualActivityPanel,
} from './OwnerAnalyticsPanels';

export interface EarningsDashboardProps {
  isAdmin: boolean;
  adminEmail: string;
  savedMpesaPhone?: string;
  savedPaypalEmail?: string;
  hideAmounts?: boolean;
  onToggleHideAmounts?: (next: boolean) => void;
  onOpenVideoAdsPanel?: () => void;
}

type DatePresetKey = '7d' | '30d' | '90d' | 'ytd' | 'all' | 'custom';

const SECTION_TITLES: Record<OwnerDashboardSectionId, string> = {
  overview: 'Earnings Overview & Lifetime Summary',
  net_profit_tax: 'Net Profit, Money Held vs Yours & Tax Reserve',
  unusual_alerts: 'Unusual Activity Alerts',
  ai_forecast: 'AI Next-Month Earnings Estimate',
  owner_comms_investor: 'Daily Private Summary & Investor View',
  sources: 'Income Sources Breakdown',
  charts: 'Lifetime Trajectory & Source Analytics',
  breakdowns: 'Country, Partner & Period Reports',
  video_ads: 'Earnings per Video Ad Campaign',
  notifications: 'Owner Private Financial Alerts',
  ledger: 'Multi-Currency Transaction Ledger',
  activity_log: 'Private Owner Activity Log',
};

const ACCENT_CLASSES: Record<
  OwnerDashboardPreferences['accentColor'],
  { text: string; bg: string; border: string; barFill: string }
> = {
  teal: {
    text: 'text-[#0D9488] dark:text-teal-300',
    bg: 'bg-[#0D9488] hover:bg-teal-700',
    border: 'border-teal-500/35',
    barFill: '#0D9488',
  },
  orange: {
    text: 'text-[#EA580C] dark:text-orange-400',
    bg: 'bg-[#EA580C] hover:bg-orange-700',
    border: 'border-orange-500/35',
    barFill: '#EA580C',
  },
  indigo: {
    text: 'text-indigo-600 dark:text-indigo-300',
    bg: 'bg-indigo-600 hover:bg-indigo-700',
    border: 'border-indigo-500/35',
    barFill: '#4F46E5',
  },
  emerald: {
    text: 'text-emerald-600 dark:text-emerald-300',
    bg: 'bg-emerald-600 hover:bg-emerald-700',
    border: 'border-emerald-500/35',
    barFill: '#059669',
  },
};

function toIsoDateInput(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export const EarningsDashboard: React.FC<EarningsDashboardProps> = ({
  isAdmin,
  adminEmail,
  savedMpesaPhone,
  savedPaypalEmail,
  hideAmounts: hideAmountsProp,
  onToggleHideAmounts,
  onOpenVideoAdsPanel,
}) => {
  const [data, setData] = useState<OwnerEarningsOverviewPayload | null>(null);
  const [prefs, setPrefs] = useState<OwnerDashboardPreferences>(DEFAULT_OWNER_PREFERENCES);
  const [serverPayoutSettings, setServerPayoutSettings] = useState<OwnerPrivatePayoutSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Global Date Range & Source Filters
  const [datePreset, setDatePreset] = useState<DatePresetKey>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [countryFilter, setCountryFilter] = useState<string>('all');

  // Sub-views
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [reportDimension, setReportDimension] = useState<
    'country' | 'partner' | 'member' | 'gateway' | 'monthly_stmt' | 'yearly_stmt'
  >('country');
  const [notifFilter, setNotifFilter] = useState<string>('all');
  const [activityFilter, setActivityFilter] = useState<'all' | 'opens' | 'changes' | 'security'>('all');

  // Action drawers/forms
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawChannel, setWithdrawChannel] = useState<'mpesa' | 'paypal' | 'bank'>('mpesa');
  const [withdrawDest, setWithdrawDest] = useState(savedMpesaPhone || '');
  const [withdrawAmtUsd, setWithdrawAmtUsd] = useState('150');
  const [withdrawBusy, setWithdrawBusy] = useState(false);

  const [newEntryOpen, setNewEntryOpen] = useState(false);
  const [entrySource, setEntrySource] = useState<OwnerRevenueSourceKey>('custom_other');
  const [entryCustomStream, setEntryCustomStream] = useState('');
  const [entryStatus, setEntryStatus] = useState<OwnerLedgerStatus>('confirmed');
  const [entryMethod, setEntryMethod] = useState<OwnerPaymentChannel>('mpesa');
  const [entryCurrency, setEntryCurrency] = useState<SupportedCurrencyCode>('KES');
  const [entryAmount, setEntryAmount] = useState('12950');
  const [entryCountry, setEntryCountry] = useState('Kenya');
  const [entryCity, setEntryCity] = useState('Nairobi');
  const [entryPartner, setEntryPartner] = useState('');
  const [entryMember, setEntryMember] = useState('');
  const [entryDesc, setEntryDesc] = useState('');
  const [entryPayoutDue, setEntryPayoutDue] = useState(false);

  const [newCustomLabel, setNewCustomLabel] = useState('');
  const [newCustomDesc, setNewCustomDesc] = useState('');

  const getAdminHeaders = useCallback(async (): Promise<HeadersInit> => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      throw new Error('Verified Owner Firebase session required.');
    }
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  }, []);

  const loadOverview = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setAuthError(null);
    try {
      const headers = await getAdminHeaders();
      const [res, payoutRes] = await Promise.all([
        fetch('/api/owner/earnings/overview', {
          headers,
          cache: 'no-store',
        }),
        fetch('/api/owner/payout-settings', {
          headers,
          cache: 'no-store',
        }).catch(() => null),
      ]);
      const json = (await res.json()) as OwnerEarningsOverviewPayload & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || `Owner API rejected access (${res.status}).`);
      }
      setData(json);
      if (json.preferences) {
        setPrefs(json.preferences);
      }
      if (payoutRes?.ok) {
        const payoutJson = (await payoutRes.json()) as {
          payoutSettings?: OwnerPrivatePayoutSettings;
        };
        if (payoutJson.payoutSettings) {
          setServerPayoutSettings(payoutJson.payoutSettings);
        }
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to load Owner Earnings.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, getAdminHeaders]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const applyDatePreset = (preset: DatePresetKey) => {
    setDatePreset(preset);
    const now = new Date();
    const endIso = toIsoDateInput(now.getTime());
    if (preset === 'all') {
      setDateFrom('');
      setDateTo('');
    } else if (preset === '7d') {
      setDateFrom(toIsoDateInput(now.getTime() - 7 * 24 * 3600 * 1000));
      setDateTo(endIso);
    } else if (preset === '30d') {
      setDateFrom(toIsoDateInput(now.getTime() - 30 * 24 * 3600 * 1000));
      setDateTo(endIso);
    } else if (preset === '90d') {
      setDateFrom(toIsoDateInput(now.getTime() - 90 * 24 * 3600 * 1000));
      setDateTo(endIso);
    } else if (preset === 'ytd') {
      setDateFrom(`${now.getFullYear()}-01-01`);
      setDateTo(endIso);
    }
  };

  const accent = ACCENT_CLASSES[prefs.accentColor] || ACCENT_CLASSES.teal;
  const rates = data?.exchangeRates;
  const amountsHidden = Boolean(hideAmountsProp ?? prefs.hideAmounts);
  const fmt = useCallback(
    (usd: number) =>
      amountsHidden ? '••••••' : formatUsdConverted(usd, prefs.displayCurrency, rates),
    [amountsHidden, prefs.displayCurrency, rates]
  );
  const fmtOrig = useCallback(
    (amount: number, currency: SupportedCurrencyCode) =>
      amountsHidden ? '••••••' : formatMoneyInCurrency(amount, currency),
    [amountsHidden]
  );
  const maskTextAmounts = useCallback(
    (text: string) =>
      amountsHidden
        ? text.replace(/(?:[$€£¥]|KES|USD|EUR|GBP|TZS|UGX)\s?[\d,]+(?:\.\d+)?/gi, '••••••')
        : text,
    [amountsHidden]
  );

  const savePreferences = async (nextPrefs: OwnerDashboardPreferences) => {
    setPrefs(nextPrefs);
    try {
      const headers = await getAdminHeaders();
      await fetch('/api/owner/earnings/preferences', {
        method: 'PUT',
        headers,
        body: JSON.stringify(nextPrefs),
      });
      setNotice('Saved dashboard customization preferences.');
    } catch {
      // Keep local preference update
    }
  };

  const toggleKpi = (kpiId: string) => {
    const exists = prefs.visibleKpiIds.includes(kpiId);
    const nextIds = exists
      ? prefs.visibleKpiIds.filter((x) => x !== kpiId)
      : [...prefs.visibleKpiIds, kpiId];
    void savePreferences({ ...prefs, visibleKpiIds: nextIds });
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= prefs.sectionOrder.length) return;
    const next = [...prefs.sectionOrder];
    const [item] = next.splice(index, 1);
    next.splice(targetIdx, 0, item);
    void savePreferences({ ...prefs, sectionOrder: next });
  };

  const countriesList = useMemo(() => {
    if (!data) return [];
    const set = new Set<string>();
    for (const e of data.entries) set.add(e.country);
    return Array.from(set).sort();
  }, [data]);

  const dateBounds = useMemo(() => {
    const fromMs = dateFrom ? Date.parse(`${dateFrom}T00:00:00`) : 0;
    const toMs = dateTo ? Date.parse(`${dateTo}T23:59:59`) : Number.MAX_SAFE_INTEGER;
    return {
      fromMs: Number.isFinite(fromMs) ? fromMs : 0,
      toMs: Number.isFinite(toMs) ? toMs : Number.MAX_SAFE_INTEGER,
      isFiltered: Boolean(dateFrom || dateTo),
    };
  }, [dateFrom, dateTo]);

  // Date-scoped entries drive dynamic summaries & charts when a date range is active
  const dateScopedEntries = useMemo(() => {
    if (!data) return [];
    return data.entries.filter(
      (e) => e.createdAtMs >= dateBounds.fromMs && e.createdAtMs <= dateBounds.toMs
    );
  }, [data, dateBounds]);

  // Full filter (date range + search + source + status + gateway + country) for the ledger
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dateScopedEntries.filter((e) => {
      if (sourceFilter !== 'all') {
        if (sourceFilter === 'advertising_all') {
          if (e.source !== 'video_panel_ad' && e.source !== 'featured_listing') return false;
        } else if (e.source !== sourceFilter) {
          return false;
        }
      }
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (methodFilter !== 'all' && e.paymentMethod !== methodFilter) return false;
      if (countryFilter !== 'all' && e.country !== countryFilter) return false;
      if (q) {
        const dateStr = new Date(e.createdAtMs).toISOString().slice(0, 10);
        const matches =
          e.referenceCode.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          (e.partnerName || '').toLowerCase().includes(q) ||
          (e.memberName || '').toLowerCase().includes(q) ||
          e.country.toLowerCase().includes(q) ||
          e.city.toLowerCase().includes(q) ||
          String(e.originalAmount).includes(q) ||
          String(e.netUsd).includes(q) ||
          dateStr.includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [dateScopedEntries, searchQuery, sourceFilter, statusFilter, methodFilter, countryFilter]);

  // Dynamic date-filtered source totals
  const scopedSourceTotals = useMemo(() => {
    const keys: OwnerRevenueSourceKey[] = [
      'booking_commission',
      'member_subscription',
      'video_panel_ad',
      'market_sales_commission',
      'tip',
      'featured_listing',
      'pay_in_chat_booking',
      'custom_other',
    ];
    const map = Object.fromEntries(
      keys.map((k) => [k, { grossUsd: 0, feesUsd: 0, netUsd: 0, count: 0, pendingUsd: 0 }])
    ) as Record<
      OwnerRevenueSourceKey,
      { grossUsd: number; feesUsd: number; netUsd: number; count: number; pendingUsd: number }
    >;

    let periodConfirmedNetUsd = 0;
    let periodGrossUsd = 0;
    let periodFeesUsd = 0;
    let periodPendingUsd = 0;
    let periodRefundedUsd = 0;
    let periodFailedCount = 0;
    let periodConfirmedCount = 0;

    for (const e of dateScopedEntries) {
      const bucket = map[e.source] || map.custom_other;
      if (e.status === 'confirmed') {
        periodConfirmedNetUsd += e.netUsd;
        periodGrossUsd += e.grossUsd;
        periodFeesUsd += e.gatewayFeeUsd;
        periodConfirmedCount += 1;
        bucket.grossUsd += e.grossUsd;
        bucket.feesUsd += e.gatewayFeeUsd;
        bucket.netUsd += e.netUsd;
        bucket.count += 1;
      } else if (e.status === 'pending') {
        periodPendingUsd += e.netUsd;
        bucket.pendingUsd += e.netUsd;
      } else if (e.status === 'refunded') {
        periodRefundedUsd += e.refundedUsd || e.grossUsd;
      } else if (e.status === 'failed') {
        periodFailedCount += 1;
      }
    }

    return {
      bySource: map,
      periodConfirmedNetUsd: Number(periodConfirmedNetUsd.toFixed(2)),
      periodGrossUsd: Number(periodGrossUsd.toFixed(2)),
      periodFeesUsd: Number(periodFeesUsd.toFixed(2)),
      periodPendingUsd: Number(periodPendingUsd.toFixed(2)),
      periodRefundedUsd: Number(periodRefundedUsd.toFixed(2)),
      periodFailedCount,
      periodConfirmedCount,
    };
  }, [dateScopedEntries]);

  // Lifetime cumulative trajectory + period confirmed net chart
  const lifetimeChartData = useMemo(() => {
    if (!dateScopedEntries.length) return [];
    const bucketMap = new Map<
      string,
      { label: string; PeriodNet: number; Fees: number; Pending: number; sortKey: number }
    >();
    const sorted = [...dateScopedEntries].sort((a, b) => a.createdAtMs - b.createdAtMs);
    for (const e of sorted) {
      const d = new Date(e.createdAtMs);
      let key = '';
      if (prefs.activeTimeframe === 'daily') {
        key = d.toISOString().slice(0, 10);
      } else if (prefs.activeTimeframe === 'weekly') {
        const weekStart = new Date(d);
        weekStart.setDate(d.getDate() - d.getDay());
        key = `Wk ${weekStart.toISOString().slice(5, 10)}`;
      } else if (prefs.activeTimeframe === 'yearly') {
        key = String(d.getFullYear());
      } else {
        key = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
      }
      const existing = bucketMap.get(key) || {
        label: key,
        PeriodNet: 0,
        Fees: 0,
        Pending: 0,
        sortKey: e.createdAtMs,
      };
      if (e.status === 'confirmed') {
        existing.PeriodNet += convertUsdToDisplayCurrency(e.netUsd, prefs.displayCurrency, rates);
        existing.Fees += convertUsdToDisplayCurrency(e.gatewayFeeUsd, prefs.displayCurrency, rates);
      } else if (e.status === 'pending') {
        existing.Pending += convertUsdToDisplayCurrency(e.netUsd, prefs.displayCurrency, rates);
      }
      bucketMap.set(key, existing);
    }

    let runningCumulative = 0;
    return Array.from(bucketMap.values())
      .sort((a, b) => a.sortKey - b.sortKey)
      .map((b) => {
        runningCumulative += b.PeriodNet;
        return {
          label: b.label,
          PeriodNet: Number(b.PeriodNet.toFixed(2)),
          CumulativeLifetime: Number(runningCumulative.toFixed(2)),
          Fees: Number(b.Fees.toFixed(2)),
          Pending: Number(b.Pending.toFixed(2)),
        };
      });
  }, [dateScopedEntries, prefs.activeTimeframe, prefs.displayCurrency, rates]);

  const sourceChartData = useMemo(() => {
    return (Object.keys(OWNER_SOURCE_META) as OwnerRevenueSourceKey[]).map((key) => ({
      name: OWNER_SOURCE_META[key].shortLabel,
      ConfirmedNet: Number(
        convertUsdToDisplayCurrency(
          scopedSourceTotals.bySource[key]?.netUsd || 0,
          prefs.displayCurrency,
          rates
        ).toFixed(2)
      ),
      Pending: Number(
        convertUsdToDisplayCurrency(
          scopedSourceTotals.bySource[key]?.pendingUsd || 0,
          prefs.displayCurrency,
          rates
        ).toFixed(2)
      ),
    }));
  }, [scopedSourceTotals, prefs.displayCurrency, rates]);

  // Per-campaign earnings filtered by date range
  const adCampaignRows = useMemo(() => {
    if (!data) return [];
    const baseRows = data.adCampaignEarnings || [];
    return baseRows
      .filter((r) => r.createdAtMs >= dateBounds.fromMs && r.createdAtMs <= dateBounds.toMs)
      .map((r) => ({
        ...r,
        displayNet: Number(
          convertUsdToDisplayCurrency(r.confirmedNetUsd, prefs.displayCurrency, rates).toFixed(2)
        ),
        shortTitle: r.title.length > 22 ? `${r.title.slice(0, 20)}…` : r.title,
      }));
  }, [data, dateBounds, prefs.displayCurrency, rates]);

  const monthlyStatementRows = useMemo(() => {
    const map = new Map<
      string,
      { period: string; grossUsd: number; feesUsd: number; netUsd: number; refundedUsd: number; count: number }
    >();
    for (const e of dateScopedEntries) {
      const period = new Date(e.createdAtMs).toISOString().slice(0, 7);
      const row = map.get(period) || {
        period,
        grossUsd: 0,
        feesUsd: 0,
        netUsd: 0,
        refundedUsd: 0,
        count: 0,
      };
      if (e.status === 'confirmed') {
        row.grossUsd += e.grossUsd;
        row.feesUsd += e.gatewayFeeUsd;
        row.netUsd += e.netUsd;
        row.count += 1;
      } else if (e.status === 'refunded') {
        row.refundedUsd += e.refundedUsd || e.grossUsd;
      }
      map.set(period, row);
    }
    return Array.from(map.values()).sort((a, b) => b.period.localeCompare(a.period));
  }, [dateScopedEntries]);

  const yearlyStatementRows = useMemo(() => {
    const map = new Map<
      string,
      { period: string; grossUsd: number; feesUsd: number; netUsd: number; refundedUsd: number; count: number }
    >();
    for (const e of dateScopedEntries) {
      const period = String(new Date(e.createdAtMs).getFullYear());
      const row = map.get(period) || {
        period,
        grossUsd: 0,
        feesUsd: 0,
        netUsd: 0,
        refundedUsd: 0,
        count: 0,
      };
      if (e.status === 'confirmed') {
        row.grossUsd += e.grossUsd;
        row.feesUsd += e.gatewayFeeUsd;
        row.netUsd += e.netUsd;
        row.count += 1;
      } else if (e.status === 'refunded') {
        row.refundedUsd += e.refundedUsd || e.grossUsd;
      }
      map.set(period, row);
    }
    return Array.from(map.values()).sort((a, b) => b.period.localeCompare(a.period));
  }, [dateScopedEntries]);

  const handleExportPdf = () => {
    if (!data) return;
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('NaviaGlobal Owner Financial & Tax Statement', 14, 18);
    doc.setFontSize(9);
    doc.text(
      `Owner: ${adminEmail} | Generated: ${new Date().toISOString()} | Currency: ${prefs.displayCurrency}`,
      14,
      25
    );
    if (dateBounds.isFiltered) {
      doc.text(`Date Range Filter: ${dateFrom || 'Start'} to ${dateTo || 'Present'}`, 14, 30);
    }

    doc.setFontSize(11);
    doc.text('Confirmed Earnings Summary', 14, 38);
    doc.setFontSize(9);
    const lines = [
      `Today: ${fmt(data.summary.todayUsd)}  |  This Week: ${fmt(data.summary.weekUsd)}  |  This Month: ${fmt(data.summary.monthUsd)}`,
      `This Year: ${fmt(data.summary.yearUsd)}  |  Lifetime Net: ${fmt(data.summary.lifetimeUsd)}`,
      `Selected Range Net: ${fmt(scopedSourceTotals.periodConfirmedNetUsd)}  |  Withdrawable: ${fmt(data.summary.withdrawableBalanceUsd)}`,
      `Gross Received: ${fmt(scopedSourceTotals.periodGrossUsd)}  |  Gateway Fees: ${fmt(scopedSourceTotals.periodFeesUsd)}  |  Refunds: ${fmt(scopedSourceTotals.periodRefundedUsd)}`,
    ];
    lines.forEach((line, idx) => doc.text(line, 14, 45 + idx * 6));

    doc.setFontSize(11);
    doc.text('Income Sources Breakdown', 14, 74);
    doc.setFontSize(8.5);
    let y = 80;
    (Object.keys(OWNER_SOURCE_META) as OwnerRevenueSourceKey[]).forEach((srcKey) => {
      const s = scopedSourceTotals.bySource[srcKey];
      doc.text(
        `${OWNER_SOURCE_META[srcKey].label}: Net ${fmt(s?.netUsd || 0)} (Gross ${fmt(s?.grossUsd || 0)}, Fees ${fmt(s?.feesUsd || 0)}, ${s?.count || 0} txns)`,
        14,
        y
      );
      y += 5.5;
    });

    y += 4;
    doc.setFontSize(11);
    doc.text(`Filtered Transactions (${Math.min(20, filteredEntries.length)} shown)`, 14, y);
    y += 6;
    doc.setFontSize(8);
    filteredEntries.slice(0, 20).forEach((entry) => {
      if (y > 278) {
        doc.addPage();
        y = 18;
      }
      doc.text(
        `${new Date(entry.createdAtMs).toISOString().slice(0, 10)} | ${entry.referenceCode} | ${entry.source} | ${entry.originalAmount} ${entry.originalCurrency} -> Net $${entry.netUsd.toFixed(2)} | ${entry.status.toUpperCase()}`,
        14,
        y
      );
      y += 5;
    });

    doc.save(`naviaglobal-owner-earnings-${new Date().toISOString().slice(0, 10)}.pdf`);
    setNotice('Exported Owner Financial PDF Report.');
  };

  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const summarySheet = XLSX.utils.json_to_sheet([
      { Metric: "Today's Confirmed Earnings", USD: data.summary.todayUsd, Display: fmt(data.summary.todayUsd) },
      { Metric: "This Week's Confirmed Earnings", USD: data.summary.weekUsd, Display: fmt(data.summary.weekUsd) },
      { Metric: "This Month's Confirmed Earnings", USD: data.summary.monthUsd, Display: fmt(data.summary.monthUsd) },
      { Metric: "This Year's Confirmed Earnings", USD: data.summary.yearUsd, Display: fmt(data.summary.yearUsd) },
      { Metric: 'Lifetime Confirmed Net Earnings', USD: data.summary.lifetimeUsd, Display: fmt(data.summary.lifetimeUsd) },
      { Metric: 'Selected Range Confirmed Net', USD: scopedSourceTotals.periodConfirmedNetUsd, Display: fmt(scopedSourceTotals.periodConfirmedNetUsd) },
      { Metric: 'Available Balance', USD: data.summary.availableBalanceUsd, Display: fmt(data.summary.availableBalanceUsd) },
      { Metric: 'Pending Payments (Unconfirmed)', USD: data.summary.pendingPaymentsUsd, Display: fmt(data.summary.pendingPaymentsUsd) },
      { Metric: 'Withdrawable Balance', USD: data.summary.withdrawableBalanceUsd, Display: fmt(data.summary.withdrawableBalanceUsd) },
      { Metric: 'Completed Payouts', USD: data.summary.completedPayoutsUsd, Display: fmt(data.summary.completedPayoutsUsd) },
      { Metric: 'Gateway Fees Deducted', USD: data.summary.transactionFeesUsd, Display: fmt(data.summary.transactionFeesUsd) },
      { Metric: 'Refunds Issued', USD: data.summary.refundedTotalUsd, Display: fmt(data.summary.refundedTotalUsd) },
    ]);
    XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');

    const txSheet = XLSX.utils.json_to_sheet(
      filteredEntries.map((e) => ({
        Date: new Date(e.createdAtMs).toISOString(),
        Reference: e.referenceCode,
        Source: e.customStreamName || OWNER_SOURCE_META[e.source]?.label || e.source,
        Status: e.status,
        PaymentMethod: e.paymentMethod,
        OriginalCurrency: e.originalCurrency,
        OriginalAmount: e.originalAmount,
        GrossUSD: e.grossUsd,
        GatewayFeeUSD: e.gatewayFeeUsd,
        ConfirmedNetUSD: e.netUsd,
        RefundedUSD: e.refundedUsd,
        Country: e.country,
        City: e.city,
        Partner: e.partnerName || '',
        Member: e.memberName || '',
        Description: e.description,
      }))
    );
    XLSX.utils.book_append_sheet(wb, txSheet, 'Transactions');

    const adsSheet = XLSX.utils.json_to_sheet(adCampaignRows);
    XLSX.utils.book_append_sheet(wb, adsSheet, 'Video_Ad_Earnings');

    const countrySheet = XLSX.utils.json_to_sheet(data.byCountry);
    XLSX.utils.book_append_sheet(wb, countrySheet, 'By_Country');

    XLSX.writeFile(wb, `naviaglobal-accounting-${new Date().toISOString().slice(0, 10)}.xlsx`);
    setNotice(`Exported multi-sheet Excel accounting workbook (${filteredEntries.length} transactions).`);
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawBusy(true);
    setNotice(null);
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/owner/earnings/withdraw', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          channel: withdrawChannel,
          destination: withdrawDest,
          amountUsd: Number(withdrawAmtUsd),
          currency: prefs.displayCurrency,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        payout?: { receiptCode: string; amountUsd: number };
        overview?: OwnerEarningsOverviewPayload;
      };
      if (!res.ok) throw new Error(json.error || 'Withdrawal rejected.');
      if (json.overview) setData(json.overview);
      setWithdrawOpen(false);
      setNotice(
        `Completed withdrawal $${Number(json.payout?.amountUsd || withdrawAmtUsd).toFixed(2)} via ${withdrawChannel.toUpperCase()} (${json.payout?.receiptCode}).`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to complete withdrawal.');
    } finally {
      setWithdrawBusy(false);
    }
  };

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/owner/earnings/transactions', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          source: entrySource,
          customStreamName: entrySource === 'custom_other' ? entryCustomStream : undefined,
          status: entryStatus,
          paymentMethod: entryMethod,
          originalCurrency: entryCurrency,
          originalAmount: Number(entryAmount),
          country: entryCountry,
          city: entryCity,
          partnerName: entryPartner || undefined,
          memberName: entryMember || undefined,
          description: entryDesc || 'Manual Owner Financial Entry',
          payoutDue: entryPayoutDue,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        overview?: OwnerEarningsOverviewPayload;
      };
      if (!res.ok) throw new Error(json.error || 'Failed to record entry.');
      if (json.overview) setData(json.overview);
      setNewEntryOpen(false);
      setEntryDesc('');
      setNotice('Recorded transaction entry and updated Owner financial ledger.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save entry.');
    }
  };

  const handleAddCustomSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomLabel.trim()) return;
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/owner/earnings/custom-sources', {
        method: 'POST',
        headers,
        body: JSON.stringify({ label: newCustomLabel.trim(), description: newCustomDesc.trim() }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setNotice(json.error || 'Unable to add custom revenue stream.');
        return;
      }
      setNewCustomLabel('');
      setNewCustomDesc('');
      await loadOverview();
      setNotice('Added custom revenue stream.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to add custom revenue stream.');
    }
  };

  const handleMarkNotifs = async (
    action: 'mark_all_read' | 'mark_one_read' | 'clear_read',
    id?: string
  ) => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/owner/earnings/notifications', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ action, id }),
      });
      const json = (await res.json()) as { notifications?: OwnerEarningsOverviewPayload['notifications'] };
      if (res.ok && json.notifications && data) {
        setData({ ...data, notifications: json.notifications });
      }
    } catch {
      // Ignore
    }
  };

  const handleScanPayoutsDue = async () => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch('/api/owner/earnings/notifications/check-due', {
        method: 'POST',
        headers,
      });
      const json = (await res.json()) as {
        dueCount?: number;
        notifications?: OwnerEarningsOverviewPayload['notifications'];
      };
      if (res.ok && json.notifications && data) {
        setData({ ...data, notifications: json.notifications });
        setNotice(`Checked partner payout queue (${json.dueCount || 0} payouts due).`);
      }
    } catch {
      // Ignore
    }
  };

  const handleToggleVideoAdStatus = async (adId: string, nextStatus: 'active' | 'paused') => {
    try {
      const headers = await getAdminHeaders();
      const res = await fetch(`/api/owner/earnings/video-ads/${encodeURIComponent(adId)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setNotice(json.error || 'Failed to update Video Panel campaign status.');
        return;
      }
      await loadOverview();
      setNotice(`Video Panel campaign status updated to ${nextStatus}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to update Video Panel campaign status.');
    }
  };

  // Exclusive Owner Role Gate — non-owners never see this screen
  if (!isAdmin) {
    return null;
  }

  if (loading && !data) {
    return (
      <div className="p-8 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs text-neutral-500 flex items-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin" />
        <span>Verifying Owner RS256 credentials &amp; loading private Earnings Dashboard...</span>
      </div>
    );
  }

  if (authError && !data) {
    return (
      <div className="p-6 rounded-xl border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200 space-y-2">
        <div className="font-bold">Owner Financial Backend Authorization Error</div>
        <p>{authError}</p>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
        >
          Retry Owner Verification
        </button>
      </div>
    );
  }

  if (!data) return null;

  const pad = prefs.layoutDensity === 'compact' ? 'p-3.5' : 'p-5';
  const unreadNotifsCount = data.notifications.filter((n) => !n.read).length;
  const monthProgressPct = Math.min(
    100,
    Math.round((data.summary.monthUsd / Math.max(1, prefs.monthlyGoalUsd)) * 100)
  );
  const yearProgressPct = Math.min(
    100,
    Math.round((data.summary.yearUsd / Math.max(1, prefs.yearlyGoalUsd)) * 100)
  );
  const visibleNotifs = data.notifications.filter((n) =>
    notifFilter === 'all' ? true : n.triggerType === notifFilter
  );

  // Core 4 revenue verticals requested: Booking Commissions, Subscriptions, Advertising (Video + Featured), Market Sales
  const coreAdvertisingNetUsd =
    (scopedSourceTotals.bySource.video_panel_ad?.netUsd || 0) +
    (scopedSourceTotals.bySource.featured_listing?.netUsd || 0);
  const coreAdvertisingCount =
    (scopedSourceTotals.bySource.video_panel_ad?.count || 0) +
    (scopedSourceTotals.bySource.featured_listing?.count || 0);

  const renderSection = (sectionId: OwnerDashboardSectionId) => {
    if (sectionId === 'overview') {
      const kpiCards: Array<{
        id: string;
        label: string;
        value: string;
        sub: string;
        highlight?: boolean;
      }> = [
        {
          id: 'today',
          label: "Today's Confirmed Earnings",
          value: fmt(data.summary.todayUsd),
          sub: amountsHidden ? 'Amounts hidden' : `Confirmed USD: $${data.summary.todayUsd.toFixed(2)}`,
        },
        {
          id: 'week',
          label: "This Week's Earnings",
          value: fmt(data.summary.weekUsd),
          sub: 'Confirmed 7-day rolling net',
        },
        {
          id: 'month',
          label: "This Month's Earnings",
          value: fmt(data.summary.monthUsd),
          sub: `${monthProgressPct}% of monthly goal`,
          highlight: true,
        },
        {
          id: 'year',
          label: "This Year's Earnings",
          value: fmt(data.summary.yearUsd),
          sub: `${yearProgressPct}% of annual goal`,
        },
        {
          id: 'lifetime',
          label: dateBounds.isFiltered ? 'Selected Range Confirmed Net' : 'Total Lifetime Earnings',
          value: fmt(
            dateBounds.isFiltered
              ? scopedSourceTotals.periodConfirmedNetUsd
              : data.summary.lifetimeUsd
          ),
          sub: dateBounds.isFiltered
            ? `All-time lifetime: ${fmt(data.summary.lifetimeUsd)} (${scopedSourceTotals.periodConfirmedCount} txns in range)`
            : `${data.summary.confirmedCount} confirmed transactions`,
          highlight: true,
        },
        {
          id: 'available',
          label: 'Available Balance',
          value: fmt(data.summary.availableBalanceUsd),
          sub: 'Confirmed net minus completed payouts',
          highlight: true,
        },
        {
          id: 'pending',
          label: 'Pending Payments (Unconfirmed)',
          value: fmt(
            dateBounds.isFiltered
              ? scopedSourceTotals.periodPendingUsd
              : data.summary.pendingPaymentsUsd
          ),
          sub: `${data.summary.pendingCount} held in escrow · excluded from confirmed net`,
        },
        {
          id: 'withdrawable',
          label: 'Withdrawable Balance',
          value: fmt(data.summary.withdrawableBalanceUsd),
          sub: 'Ready for M-Pesa / PayPal / Bank settlement',
        },
        {
          id: 'completed_payouts',
          label: 'Completed Payouts',
          value: fmt(data.summary.completedPayoutsUsd),
          sub: `${data.summary.completedPayoutsCount} settled withdrawals`,
        },
        {
          id: 'gross_vs_fees',
          label: 'Gross / Fees / Refunds / Failed',
          value: fmt(scopedSourceTotals.periodGrossUsd),
          sub: `Fees ${fmt(scopedSourceTotals.periodFeesUsd)} · Refunds ${fmt(scopedSourceTotals.periodRefundedUsd)} · Failed ${scopedSourceTotals.periodFailedCount}`,
        },
      ];

      return (
        <section key="overview" className="space-y-4">
          {/* Core 4 Revenue Verticals Highlight Strip (Respects Date Range Filter) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950`}>
              <div className="text-[11px] font-semibold text-neutral-500">
                Booking Commissions {dateBounds.isFiltered ? '(Filtered)' : '(Lifetime)'}
              </div>
              <div className={`font-mono text-xl font-bold mt-1 tabular-nums ${accent.text}`}>
                {fmt(scopedSourceTotals.bySource.booking_commission?.netUsd || 0)}
              </div>
              <div className="text-[11px] text-neutral-500 mt-1 font-mono tabular-nums">
                {scopedSourceTotals.bySource.booking_commission?.count || 0} confirmed · Stays, flights &amp; tours
              </div>
            </div>

            <div className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950`}>
              <div className="text-[11px] font-semibold text-neutral-500">
                Member Subscriptions {dateBounds.isFiltered ? '(Filtered)' : '(Lifetime)'}
              </div>
              <div className={`font-mono text-xl font-bold mt-1 tabular-nums ${accent.text}`}>
                {fmt(scopedSourceTotals.bySource.member_subscription?.netUsd || 0)}
              </div>
              <div className="text-[11px] text-neutral-500 mt-1 font-mono tabular-nums">
                {scopedSourceTotals.bySource.member_subscription?.count || 0} confirmed · Plus &amp; VIP tiers
              </div>
            </div>

            <div className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950`}>
              <div className="text-[11px] font-semibold text-neutral-500">
                Advertising (Video Ads + Featured)
              </div>
              <div className={`font-mono text-xl font-bold mt-1 tabular-nums text-[#EA580C] dark:text-orange-400`}>
                {fmt(coreAdvertisingNetUsd)}
              </div>
              <div className="text-[11px] text-neutral-500 mt-1 font-mono tabular-nums">
                {coreAdvertisingCount} campaigns · Video Panel: {fmt(scopedSourceTotals.bySource.video_panel_ad?.netUsd || 0)}
              </div>
            </div>

            <div className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950`}>
              <div className="text-[11px] font-semibold text-neutral-500">
                Market Sales Commissions
              </div>
              <div className={`font-mono text-xl font-bold mt-1 tabular-nums ${accent.text}`}>
                {fmt(scopedSourceTotals.bySource.market_sales_commission?.netUsd || 0)}
              </div>
              <div className="text-[11px] text-neutral-500 mt-1 font-mono tabular-nums">
                {scopedSourceTotals.bySource.market_sales_commission?.count || 0} confirmed · Gear, eSIM &amp; Market
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {kpiCards
              .filter((card) => prefs.visibleKpiIds.includes(card.id))
              .map((card) => (
                <div
                  key={card.id}
                  className={`${pad} rounded-xl border ${
                    card.highlight
                      ? accent.border
                      : 'border-neutral-200 dark:border-neutral-800'
                  } bg-white dark:bg-neutral-950`}
                >
                  <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    {card.label}
                  </div>
                  <div
                    className={`font-mono text-xl font-bold mt-1 tabular-nums ${
                      card.highlight ? accent.text : 'text-neutral-950 dark:text-white'
                    }`}
                  >
                    {card.value}
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1 tabular-nums">
                    {card.sub}
                  </div>
                </div>
              ))}
          </div>

          {/* Monthly & Yearly Earnings Goals Progress */}
          <div className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 grid grid-cols-1 md:grid-cols-2 gap-5`}>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-[#0D9488]" />
                  <span>Monthly Goal Progress</span>
                </span>
                <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                  {fmt(data.summary.monthUsd)} / {fmt(prefs.monthlyGoalUsd)} ({monthProgressPct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-neutral-100 dark:bg-neutral-900 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${monthProgressPct}%`, backgroundColor: accent.barFill }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-[#EA580C]" />
                  <span>Yearly Goal Progress</span>
                </span>
                <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                  {fmt(data.summary.yearUsd)} / {fmt(prefs.yearlyGoalUsd)} ({yearProgressPct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-neutral-100 dark:bg-neutral-900 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${yearProgressPct}%`, backgroundColor: accent.barFill }}
                />
              </div>
            </div>
          </div>
        </section>
      );
    }

    if (sectionId === 'sources') {
      const denom = Math.max(0.01, scopedSourceTotals.periodConfirmedNetUsd);
      return (
        <section
          key="sources"
          className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                Income Sources — Individual &amp; Combined Confirmed Earnings
              </h3>
              <p className="text-xs text-neutral-500">
                {dateBounds.isFiltered ? 'Range Confirmed Net:' : 'Lifetime Confirmed Net:'}{' '}
                <span className="font-mono font-bold tabular-nums">
                  {fmt(scopedSourceTotals.periodConfirmedNetUsd)}
                </span>
                {data.customSources.length > 0 && ` · ${data.customSources.length} custom streams registered`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNewEntryOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-semibold cursor-pointer ${accent.bg}`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Revenue / Refund / Custom Stream</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(Object.keys(OWNER_SOURCE_META) as OwnerRevenueSourceKey[]).map((key) => {
              const meta = OWNER_SOURCE_META[key];
              const stat = scopedSourceTotals.bySource[key] || {
                grossUsd: 0,
                feesUsd: 0,
                netUsd: 0,
                count: 0,
                pendingUsd: 0,
              };
              const sharePct =
                scopedSourceTotals.periodConfirmedNetUsd > 0
                  ? Math.round((stat.netUsd / denom) * 100)
                  : 0;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSourceFilter(sourceFilter === key ? 'all' : key)}
                  className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    sourceFilter === key
                      ? `${accent.border} bg-neutral-50 dark:bg-neutral-900`
                      : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300 dark:hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-neutral-900 dark:text-white">
                    <span className="truncate">{meta.label}</span>
                    <span className="font-mono text-[11px] text-neutral-500 tabular-nums">{sharePct}%</span>
                  </div>
                  <div className={`font-mono text-lg font-bold mt-1 tabular-nums ${accent.text}`}>
                    {fmt(stat.netUsd)}
                  </div>
                  <div className="text-[11px] text-neutral-500 mt-1 font-mono tabular-nums">
                    {stat.count} confirmed · Fees {fmt(stat.feesUsd)}
                    {stat.pendingUsd > 0 ? ` · Pending ${fmt(stat.pendingUsd)}` : ''}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      );
    }

    if (sectionId === 'charts') {
      if (!prefs.showCharts) return null;
      return (
        <section key="charts" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className={`lg:col-span-7 ${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                  Lifetime Cumulative Earnings &amp; Period Net ({prefs.activeTimeframe.toUpperCase()})
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Running cumulative net trajectory vs. per-period confirmed earnings &amp; gateway fees
                </p>
              </div>
              <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                {prefs.displayCurrency} · {dateBounds.isFiltered ? `${dateFrom || 'Start'} → ${dateTo || 'Now'}` : 'All Time'}
              </span>
            </div>
            {lifetimeChartData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-xs text-neutral-500 border border-dashed border-neutral-200 dark:border-neutral-800 rounded-lg">
                No confirmed transactions in the selected date window.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={lifetimeChartData}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => (amountsHidden ? '•••' : String(v))} />
                    <Tooltip
                      formatter={(val: unknown) =>
                        amountsHidden ? ['••••••', 'Hidden'] : [String(val), '']
                      }
                    />
                    <Area
                      type="monotone"
                      name="Cumulative Lifetime Net"
                      dataKey="CumulativeLifetime"
                      stroke="#0D9488"
                      fill="#0D9488"
                      fillOpacity={0.14}
                    />
                    <Area
                      type="monotone"
                      name="Period Confirmed Net"
                      dataKey="PeriodNet"
                      stroke="#EA580C"
                      fill="#EA580C"
                      fillOpacity={0.18}
                    />
                    <Area
                      type="monotone"
                      name="Gateway Fees"
                      dataKey="Fees"
                      stroke="#94A3B8"
                      fill="#94A3B8"
                      fillOpacity={0.1}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className={`lg:col-span-5 ${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3`}>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                Revenue by Income Stream ({prefs.displayCurrency})
              </h3>
              <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                Net Confirmed
              </span>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sourceChartData}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => (amountsHidden ? '•••' : String(v))} />
                  <Tooltip
                    formatter={(val: unknown) =>
                      amountsHidden ? ['••••••', 'Hidden'] : [String(val), '']
                    }
                  />
                  <Bar dataKey="ConfirmedNet" name="Confirmed Net" fill={accent.barFill} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      );
    }

    if (sectionId === 'breakdowns') {
      return (
        <section
          key="breakdowns"
          className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
              Country, Partner, Member, Gateway &amp; Period Reports
            </h3>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  { id: 'country', label: 'By Country' },
                  { id: 'partner', label: 'By Partner' },
                  { id: 'member', label: 'By Member' },
                  { id: 'gateway', label: 'By Gateway' },
                  { id: 'monthly_stmt', label: 'Monthly Reports' },
                  { id: 'yearly_stmt', label: 'Yearly Reports' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReportDimension(tab.id)}
                  className={`px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                    reportDimension === tab.id
                      ? `${accent.border} bg-neutral-100 dark:bg-neutral-900 ${accent.text}`
                      : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            {reportDimension === 'country' && (
              <table className="w-full text-xs text-left">
                <thead className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                  <tr>
                    <th className="py-2 pr-4">Country</th>
                    <th className="py-2 pr-4">Transactions</th>
                    <th className="py-2 pr-4">Gross Received</th>
                    <th className="py-2 pr-4">Gateway Fees</th>
                    <th className="py-2">Confirmed Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900 font-mono tabular-nums">
                  {data.byCountry.map((row) => (
                    <tr key={row.country}>
                      <td className="py-2 pr-4 font-sans font-semibold">{row.country}</td>
                      <td className="py-2 pr-4">{row.count}</td>
                      <td className="py-2 pr-4">{fmt(row.grossUsd)}</td>
                      <td className="py-2 pr-4 text-neutral-500">{fmt(row.feesUsd)}</td>
                      <td className={`py-2 font-bold ${accent.text}`}>{fmt(row.netUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportDimension === 'partner' && (
              <table className="w-full text-xs text-left">
                <thead className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                  <tr>
                    <th className="py-2 pr-4">Partner</th>
                    <th className="py-2 pr-4">Confirmed Entries</th>
                    <th className="py-2 pr-4">Payouts Due</th>
                    <th className="py-2 pr-4">Gross Volume</th>
                    <th className="py-2">Confirmed Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900 font-mono tabular-nums">
                  {data.byPartner.map((row) => (
                    <tr key={row.partnerName}>
                      <td className="py-2 pr-4 font-sans font-semibold">{row.partnerName}</td>
                      <td className="py-2 pr-4">{row.count}</td>
                      <td className="py-2 pr-4">{row.payoutDueCount}</td>
                      <td className="py-2 pr-4">{fmt(row.grossUsd)}</td>
                      <td className={`py-2 font-bold ${accent.text}`}>{fmt(row.netUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportDimension === 'member' && (
              <table className="w-full text-xs text-left">
                <thead className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                  <tr>
                    <th className="py-2 pr-4">Member / Buyer</th>
                    <th className="py-2 pr-4">Confirmed Payments</th>
                    <th className="py-2 pr-4">Gross Paid</th>
                    <th className="py-2">Confirmed Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900 font-mono tabular-nums">
                  {data.byMember.map((row) => (
                    <tr key={row.memberName}>
                      <td className="py-2 pr-4 font-sans font-semibold">{row.memberName}</td>
                      <td className="py-2 pr-4">{row.count}</td>
                      <td className="py-2 pr-4">{fmt(row.grossUsd)}</td>
                      <td className={`py-2 font-bold ${accent.text}`}>{fmt(row.netUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {reportDimension === 'gateway' && (
              <table className="w-full text-xs text-left">
                <thead className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                  <tr>
                    <th className="py-2 pr-4">Payment Gateway</th>
                    <th className="py-2 pr-4">Confirmed</th>
                    <th className="py-2 pr-4">Gross</th>
                    <th className="py-2 pr-4">Gateway Fees</th>
                    <th className="py-2 pr-4">Refunded</th>
                    <th className="py-2 pr-4">Failed</th>
                    <th className="py-2">Confirmed Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900 font-mono tabular-nums">
                  {(Object.keys(OWNER_PAYMENT_CHANNEL_LABELS) as OwnerPaymentChannel[]).map((ch) => {
                    const m = data.paymentMethodTotals[ch];
                    return (
                      <tr key={ch}>
                        <td className="py-2 pr-4 font-sans font-semibold">{OWNER_PAYMENT_CHANNEL_LABELS[ch]}</td>
                        <td className="py-2 pr-4">{m?.count || 0}</td>
                        <td className="py-2 pr-4">{fmt(m?.grossUsd || 0)}</td>
                        <td className="py-2 pr-4 text-neutral-500">{fmt(m?.feesUsd || 0)}</td>
                        <td className="py-2 pr-4 text-amber-600">{fmt(m?.refundedUsd || 0)}</td>
                        <td className="py-2 pr-4 text-rose-600">{m?.failedCount || 0}</td>
                        <td className={`py-2 font-bold ${accent.text}`}>{fmt(m?.netUsd || 0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            {(reportDimension === 'monthly_stmt' || reportDimension === 'yearly_stmt') && (
              <table className="w-full text-xs text-left">
                <thead className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                  <tr>
                    <th className="py-2 pr-4">Period</th>
                    <th className="py-2 pr-4">Confirmed Txns</th>
                    <th className="py-2 pr-4">Gross</th>
                    <th className="py-2 pr-4">Fees</th>
                    <th className="py-2 pr-4">Refunded</th>
                    <th className="py-2">Confirmed Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900 font-mono tabular-nums">
                  {(reportDimension === 'monthly_stmt' ? monthlyStatementRows : yearlyStatementRows).map((row) => (
                    <tr key={row.period}>
                      <td className="py-2 pr-4 font-semibold">{row.period}</td>
                      <td className="py-2 pr-4">{row.count}</td>
                      <td className="py-2 pr-4">{fmt(row.grossUsd)}</td>
                      <td className="py-2 pr-4 text-neutral-500">{fmt(row.feesUsd)}</td>
                      <td className="py-2 pr-4 text-amber-600">{fmt(row.refundedUsd)}</td>
                      <td className={`py-2 font-bold ${accent.text}`}>{fmt(row.netUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      );
    }

    if (sectionId === 'video_ads') {
      const totalCampaignNetUsd = adCampaignRows.reduce((acc, r) => acc + r.confirmedNetUsd, 0);
      return (
        <section
          key="video_ads"
          className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                <Film className="w-4 h-4 text-[#EA580C]" />
                <span>Earnings per Video Ad Campaign ({adCampaignRows.length})</span>
              </h3>
              <p className="text-xs text-neutral-500">
                Linked campaign revenue, gateway fees, impressions, clicks &amp; CTR%
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                Campaign Confirmed Net: <strong>{fmt(totalCampaignNetUsd)}</strong>
              </span>
              {onOpenVideoAdsPanel && (
                <button
                  type="button"
                  onClick={onOpenVideoAdsPanel}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-orange-700 text-white font-semibold cursor-pointer"
                >
                  <span>Manage &amp; Upload Video Ads</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {prefs.showCharts && adCampaignRows.length > 0 && (
            <div className="h-52 w-full border border-neutral-200 dark:border-neutral-800 rounded-lg p-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={adCampaignRows}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="shortTitle" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => (amountsHidden ? '•••' : String(v))} />
                  <Tooltip
                    formatter={(val: unknown) =>
                      amountsHidden ? ['••••••', 'Hidden'] : [String(val), '']
                    }
                  />
                  <Bar
                    dataKey="displayNet"
                    name={`Confirmed Net (${prefs.displayCurrency})`}
                    fill="#EA580C"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="overflow-x-auto">
            {adCampaignRows.length === 0 ? (
              <div className="py-6 text-center text-xs text-neutral-500">
                No Video Ad campaigns fall within the selected date range.
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                  <tr>
                    <th className="py-2 pr-3">Campaign</th>
                    <th className="py-2 pr-3">Partner / Location</th>
                    <th className="py-2 pr-3">Original Paid</th>
                    <th className="py-2 pr-3">Impressions / Clicks</th>
                    <th className="py-2 pr-3">CTR</th>
                    <th className="py-2 pr-3">Fees</th>
                    <th className="py-2 pr-3">Confirmed Net ({prefs.displayCurrency})</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2">Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900">
                  {adCampaignRows.map((ad) => (
                    <tr key={ad.adId} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40">
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-neutral-900 dark:text-white">{ad.title}</div>
                        <div className="text-[11px] font-mono text-neutral-500">
                          {ad.receiptCode} {ad.videoUrl ? '· Uploaded Video' : ''}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-neutral-600 dark:text-neutral-300">
                        {ad.partnerName} · {ad.city}, {ad.country}
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums whitespace-nowrap">
                        {fmtOrig(ad.originalAmount, ad.originalCurrency)} ({ad.originalCurrency}) · {ad.paymentMethod.toUpperCase()}
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums">
                        {ad.impressions.toLocaleString()} / {ad.clicks.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums">{ad.ctrPct.toFixed(2)}%</td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-neutral-500">
                        {fmt(ad.feesUsd)}
                      </td>
                      <td className={`py-2.5 pr-3 font-mono font-bold tabular-nums ${accent.text}`}>
                        {fmt(ad.confirmedNetUsd)}
                      </td>
                      <td className="py-2.5 pr-3 font-mono uppercase text-[11px]">
                        <span
                          className={
                            ad.status === 'active'
                              ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                              : ad.status === 'paused'
                                ? 'text-amber-600 dark:text-amber-400 font-bold'
                                : 'text-neutral-500 font-bold'
                          }
                        >
                          {ad.status}
                        </span>
                      </td>
                      <td className="py-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            void handleToggleVideoAdStatus(
                              ad.adId,
                              ad.status === 'active' ? 'paused' : 'active'
                            )
                          }
                          className="px-2.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 text-[11px] font-semibold cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-900"
                        >
                          {ad.status === 'active' ? 'Pause' : 'Resume'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      );
    }

    if (sectionId === 'notifications') {
      return (
        <section
          key="notifications"
          className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#0D9488]" />
              <span>Owner Private Financial Notifications ({unreadNotifsCount} unread)</span>
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={notifFilter}
                onChange={(e) => setNotifFilter(e.target.value)}
                aria-label="Filter notifications by trigger"
                className="px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-xs"
              >
                <option value="all">All Alert Types</option>
                {Object.entries(NOTIFICATION_TRIGGER_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleScanPayoutsDue()}
                className="px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-800 font-semibold cursor-pointer"
              >
                Scan Partner Payouts Due
              </button>
              <button
                type="button"
                onClick={() => void handleMarkNotifs('mark_all_read')}
                className="px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-neutral-800 font-semibold cursor-pointer"
              >
                Mark All Read
              </button>
            </div>
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {visibleNotifs.map((n) => (
              <div
                key={n.id}
                className={`p-3 rounded-lg border flex items-start justify-between gap-3 text-xs ${
                  n.read
                    ? 'border-neutral-200 dark:border-neutral-800 opacity-75'
                    : n.severity === 'critical'
                      ? 'border-rose-300 dark:border-rose-500/40 bg-rose-50/60 dark:bg-rose-950/20'
                      : 'border-amber-300 dark:border-amber-500/35 bg-amber-50/50 dark:bg-amber-950/15'
                }`}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 text-[11px] font-mono text-neutral-500">
                    <span className="font-bold text-neutral-800 dark:text-neutral-200">
                      {NOTIFICATION_TRIGGER_LABELS[n.triggerType]}
                    </span>
                    <span>·</span>
                    <span>{new Date(n.createdAtMs).toLocaleString()}</span>
                  </div>
                  <div className="font-semibold text-neutral-950 dark:text-white">{maskTextAmounts(n.title)}</div>
                  <p className="text-neutral-600 dark:text-neutral-300">{maskTextAmounts(n.message)}</p>
                </div>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => void handleMarkNotifs('mark_one_read', n.id)}
                    className="p-1.5 rounded border border-neutral-200 dark:border-neutral-700 hover:bg-white dark:hover:bg-neutral-900 shrink-0 cursor-pointer"
                    title="Mark as read"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      );
    }

    if (sectionId === 'ledger') {
      return (
        <section
          key="ledger"
          className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
              Transaction Ledger — Original Currency &amp; Converted Net ({filteredEntries.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search date, amount, partner, member, ref..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-xs w-60"
                />
              </div>
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                aria-label="Filter income source"
                className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
              >
                <option value="all">All Income Sources</option>
                <option value="booking_commission">Booking Commissions</option>
                <option value="member_subscription">Subscriptions</option>
                <option value="advertising_all">All Advertising (Video + Featured)</option>
                <option value="video_panel_ad">Video Panel Ads Only</option>
                <option value="market_sales_commission">Market Sales</option>
                <option value="pay_in_chat_booking">Pay-in-Chat</option>
                <option value="tip">Tips</option>
                <option value="custom_other">Custom Streams</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter status"
                className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
              >
                <option value="all">All Statuses</option>
                <option value="confirmed">Confirmed Only</option>
                <option value="pending">Pending (Unconfirmed)</option>
                <option value="failed">Failed</option>
                <option value="refunded">Refunded</option>
              </select>
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                aria-label="Filter gateway"
                className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
              >
                <option value="all">All Gateways</option>
                <option value="mpesa">M-Pesa</option>
                <option value="card">Cards</option>
                <option value="paypal">PayPal</option>
                <option value="wallet">Wallet</option>
                <option value="bank">Bank</option>
              </select>
              <select
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
                aria-label="Filter country"
                className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
              >
                <option value="all">All Countries</option>
                {countriesList.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            {filteredEntries.length === 0 ? (
              <div className="py-8 text-center text-xs text-neutral-500">
                No ledger entries match the active filters or date range.
              </div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                  <tr>
                    <th className="py-2 pr-3">Date &amp; Ref</th>
                    <th className="py-2 pr-3">Income Source</th>
                    <th className="py-2 pr-3">Partner / Member / Country</th>
                    <th className="py-2 pr-3">Gateway</th>
                    <th className="py-2 pr-3">Original Amount (Preserved)</th>
                    <th className="py-2 pr-3">Fees / Refund</th>
                    <th className="py-2 pr-3">Confirmed Net ({prefs.displayCurrency})</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900">
                  {filteredEntries.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2.5 pr-3 font-mono text-[11px] whitespace-nowrap">
                        <div>{new Date(entry.createdAtMs).toLocaleDateString()}</div>
                        <div className="text-neutral-500">{entry.referenceCode}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-neutral-900 dark:text-white">
                          {entry.customStreamName || OWNER_SOURCE_META[entry.source]?.label || entry.source}
                        </div>
                        <div className="text-[11px] text-neutral-500 truncate max-w-[230px]">
                          {entry.description}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-[11px]">
                        <div className="font-medium text-neutral-800 dark:text-neutral-200">
                          {entry.partnerName || entry.memberName || 'Platform Direct'}
                        </div>
                        <div className="text-neutral-500">
                          {entry.city}, {entry.country}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-[11px] font-mono uppercase">
                        {entry.paymentMethodDetail || entry.paymentMethod}
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums">
                        <div>
                          {fmtOrig(entry.originalAmount, entry.originalCurrency)}{' '}
                          <span className="text-neutral-500">{entry.originalCurrency}</span>
                        </div>
                        <div className="text-[10px] text-neutral-500">
                          Gross {amountsHidden ? '••••••' : `$${entry.grossUsd.toFixed(2)}`}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-[11px]">
                        <div>Fee: {fmt(entry.gatewayFeeUsd)}</div>
                        {entry.refundedUsd > 0 && (
                          <div className="text-amber-600">Refund: {fmt(entry.refundedUsd)}</div>
                        )}
                      </td>
                      <td className={`py-2.5 pr-3 font-mono font-bold tabular-nums ${entry.status === 'confirmed' ? accent.text : 'text-neutral-400'}`}>
                        {entry.status === 'confirmed' ? fmt(entry.netUsd) : '—'}
                      </td>
                      <td className="py-2.5 font-mono text-[11px] uppercase font-bold">
                        <span
                          className={
                            entry.status === 'confirmed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : entry.status === 'pending'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {entry.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      );
    }

    if (sectionId === 'activity_log') {
      const logs = (data.activityLog || []).filter((item) => {
        if (activityFilter === 'opens') return item.category === 'earnings_opened';
        if (activityFilter === 'changes')
          return (
            item.category === 'earnings_changed' ||
            item.category === 'payout_changed' ||
            item.category === 'payout_settings_changed' ||
            item.category === 'preferences_changed' ||
            item.category === 'video_ad_changed'
          );
        if (activityFilter === 'security')
          return item.category === 'security_event' || item.category === 'role_changed';
        return true;
      });
      return (
        <section
          key="activity_log"
          className={`${pad} rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                <History className="w-4 h-4 text-[#0D9488]" />
                <span>Private Owner Activity Log ({logs.length})</span>
              </h3>
              <p className="text-xs text-neutral-500">
                Records every time Earnings was opened, changed, or exported, plus security &amp; role updates — visible only to you.
              </p>
            </div>
            <div className="inline-flex flex-wrap rounded-lg border border-neutral-200 dark:border-neutral-800 p-0.5 bg-neutral-50 dark:bg-black text-xs">
              {(
                [
                  { id: 'all', label: 'All Events' },
                  { id: 'opens', label: 'Opens' },
                  { id: 'changes', label: 'Changes & Payouts' },
                  { id: 'security', label: 'Security & Roles' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActivityFilter(opt.id)}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    activityFilter === opt.id
                      ? `${accent.bg} text-white`
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {logs.length === 0 ? (
            <div className="py-6 text-center text-xs text-neutral-500">
              No private owner activity events match this filter yet.
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {logs.map((item) => (
                <div
                  key={item.id}
                  className={`p-3 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    item.severity === 'critical'
                      ? 'border-rose-300 dark:border-rose-500/35 bg-rose-50/60 dark:bg-rose-950/20'
                      : item.severity === 'warning'
                        ? 'border-amber-300 dark:border-amber-500/35 bg-amber-50/50 dark:bg-amber-950/15'
                        : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-black/40'
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-neutral-500">
                      <span className="uppercase font-bold text-neutral-800 dark:text-neutral-200">
                        {item.category.replace(/_/g, ' ')}
                      </span>
                      <span>·</span>
                      <span>{new Date(item.createdAtMs).toLocaleString()}</span>
                    </div>
                    <div className="font-semibold text-neutral-950 dark:text-white">
                      {item.action}
                    </div>
                    <p className="text-neutral-600 dark:text-neutral-300">
                      {maskTextAmounts(item.detail)}
                    </p>
                  </div>
                  <div className="text-[11px] font-mono text-neutral-500 sm:text-right shrink-0 space-y-0.5">
                    <div>{item.actorEmail}</div>
                    {(item.deviceLabel || item.ipMasked) && (
                      <div>
                        {item.deviceLabel || 'Device'}
                        {item.ipMasked ? ` · ${item.ipMasked}` : ''}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      );
    }

    if (sectionId === 'net_profit_tax') {
      return (
        <NetProfitAndTaxPanel
          key="net_profit_tax"
          data={data}
          displayCurrency={prefs.displayCurrency}
          amountsHidden={amountsHidden}
          adminEmail={adminEmail}
          accent={accent}
          pad={pad}
          fmt={fmt}
          maskTextAmounts={maskTextAmounts}
          getAdminHeaders={getAdminHeaders}
          onRefreshOverview={loadOverview}
          onNotice={setNotice}
        />
      );
    }

    if (sectionId === 'unusual_alerts') {
      return (
        <UnusualActivityPanel
          key="unusual_alerts"
          data={data}
          displayCurrency={prefs.displayCurrency}
          amountsHidden={amountsHidden}
          adminEmail={adminEmail}
          accent={accent}
          pad={pad}
          fmt={fmt}
          maskTextAmounts={maskTextAmounts}
          getAdminHeaders={getAdminHeaders}
          onRefreshOverview={loadOverview}
          onNotice={setNotice}
        />
      );
    }

    if (sectionId === 'ai_forecast') {
      return (
        <AiEarningsForecastPanel
          key="ai_forecast"
          data={data}
          displayCurrency={prefs.displayCurrency}
          amountsHidden={amountsHidden}
          adminEmail={adminEmail}
          accent={accent}
          pad={pad}
          fmt={fmt}
          maskTextAmounts={maskTextAmounts}
          getAdminHeaders={getAdminHeaders}
          onRefreshOverview={loadOverview}
          onNotice={setNotice}
        />
      );
    }

    if (sectionId === 'owner_comms_investor') {
      return (
        <DailySummaryAndInvestorPanel
          key="owner_comms_investor"
          data={data}
          displayCurrency={prefs.displayCurrency}
          amountsHidden={amountsHidden}
          adminEmail={adminEmail}
          accent={accent}
          pad={pad}
          fmt={fmt}
          maskTextAmounts={maskTextAmounts}
          getAdminHeaders={getAdminHeaders}
          onRefreshOverview={loadOverview}
          onNotice={setNotice}
        />
      );
    }

    return null;
  };

  return (
    <div className="space-y-5">
      {/* Top Owner Earnings Control Ribbon */}
      <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <div className={`text-xs font-semibold ${accent.text} flex items-center gap-1.5`}>
              <Lock className="w-3.5 h-3.5" />
              <span>Private Owner-Only Earnings Dashboard · {adminEmail}</span>
            </div>
            <h2 className="font-display text-xl font-bold text-neutral-950 dark:text-white mt-0.5">
              Revenue Analytics, Date Range Filters &amp; Lifetime Summary
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Timeframe switcher */}
            <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 p-0.5 bg-neutral-50 dark:bg-black">
              {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => void savePreferences({ ...prefs, activeTimeframe: tf })}
                  className={`px-2.5 py-1.5 rounded-md font-semibold capitalize cursor-pointer ${
                    prefs.activeTimeframe === tf
                      ? `${accent.bg} text-white`
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>

            {/* Display Currency Switcher */}
            <select
              value={prefs.displayCurrency}
              onChange={(e) =>
                void savePreferences({
                  ...prefs,
                  displayCurrency: e.target.value as SupportedCurrencyCode,
                })
              }
              aria-label="Dashboard Display Currency"
              className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black font-mono font-bold"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                const nextHidden = !amountsHidden;
                if (onToggleHideAmounts) onToggleHideAmounts(nextHidden);
                void savePreferences({ ...prefs, hideAmounts: nextHidden });
              }}
              aria-pressed={amountsHidden}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                amountsHidden
                  ? 'border-amber-500/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                  : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-900'
              }`}
            >
              {amountsHidden ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
              <span>{amountsHidden ? 'Show Amounts' : 'Hide Amounts'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCustomizeOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 font-semibold cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-900"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Customize</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setWithdrawDest(
                  withdrawChannel === 'paypal'
                    ? serverPayoutSettings?.paypalEmail || savedPaypalEmail || ''
                    : withdrawChannel === 'bank'
                      ? serverPayoutSettings?.bankSummary || ''
                      : serverPayoutSettings?.mpesaPhone || savedMpesaPhone || ''
                );
                setWithdrawOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white font-semibold cursor-pointer ${accent.bg}`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Withdraw Balance</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 font-semibold cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-900"
            >
              <FileText className="w-3.5 h-3.5 text-rose-600" />
              <span>Export PDF</span>
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 font-semibold cursor-pointer hover:bg-neutral-50 dark:hover:bg-neutral-900"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Export Excel</span>
            </button>

            <button
              type="button"
              onClick={() => void loadOverview()}
              className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 cursor-pointer"
              title="Refresh Ledger"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Global Date Range Filter Strip */}
        <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-neutral-500 font-semibold mr-1">
              <Calendar className="w-3.5 h-3.5" />
              <span>Date Range:</span>
            </span>
            {(
              [
                { id: '7d', label: 'Last 7D' },
                { id: '30d', label: 'Last 30D' },
                { id: '90d', label: 'Last 90D' },
                { id: 'ytd', label: 'YTD' },
                { id: 'all', label: 'All Time' },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyDatePreset(preset.id)}
                className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer ${
                  datePreset === preset.id
                    ? `${accent.border} bg-neutral-100 dark:bg-neutral-900 ${accent.text}`
                    : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-neutral-500">
              <span>From</span>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setDatePreset('custom');
                }}
                aria-label="Filter start date"
                className="px-2 py-1 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-900 dark:text-white font-mono"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-neutral-500">
              <span>To</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setDatePreset('custom');
                }}
                aria-label="Filter end date"
                className="px-2 py-1 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-900 dark:text-white font-mono"
              />
            </label>
            {dateBounds.isFiltered && (
              <button
                type="button"
                onClick={() => applyDatePreset('all')}
                className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 text-[11px] font-semibold cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-900"
              >
                Clear Dates
              </button>
            )}
          </div>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Dashboard Customization Panel */}
      {customizeOpen && (
        <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-5 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
              Personalize Owner Earnings Dashboard (Saved Server-Side)
            </h3>
            <button
              type="button"
              onClick={() => setCustomizeOpen(false)}
              className="text-neutral-500 font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="space-y-2">
              <div className="font-semibold text-neutral-700 dark:text-neutral-300">
                Visible Financial Cards
              </div>
              <div className="space-y-1 max-h-48 overflow-y-auto pr-1">
                {OWNER_KPI_CATALOG.map((k) => {
                  const checked = prefs.visibleKpiIds.includes(k.id);
                  return (
                    <label key={k.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleKpi(k.id)}
                      />
                      <span>{k.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-neutral-700 dark:text-neutral-300">
                Rearrange Dashboard Sections
              </div>
              <div className="space-y-1.5">
                {prefs.sectionOrder.map((secId, idx) => (
                  <div
                    key={secId}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800"
                  >
                    <span className="truncate">{SECTION_TITLES[secId]}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSection(idx, -1)}
                        className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === prefs.sectionOrder.length - 1}
                        onClick={() => moveSection(idx, 1)}
                        className="p-1 rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Monthly Goal (USD)</label>
                  <input
                    type="number"
                    min={100}
                    value={prefs.monthlyGoalUsd}
                    onChange={(e) =>
                      void savePreferences({
                        ...prefs,
                        monthlyGoalUsd: Math.max(100, Number(e.target.value) || 1000),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Yearly Goal (USD)</label>
                  <input
                    type="number"
                    min={1000}
                    value={prefs.yearlyGoalUsd}
                    onChange={(e) =>
                      void savePreferences({
                        ...prefs,
                        yearlyGoalUsd: Math.max(1000, Number(e.target.value) || 12000),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="font-semibold mb-1">Accent Color</div>
                <div className="flex gap-2">
                  {(['teal', 'orange', 'indigo', 'emerald'] as const).map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => void savePreferences({ ...prefs, accentColor: col })}
                      className={`px-2.5 py-1 rounded border capitalize cursor-pointer ${
                        prefs.accentColor === col
                          ? 'border-neutral-900 dark:border-white font-bold'
                          : 'border-neutral-200 dark:border-neutral-800'
                      }`}
                    >
                      {col}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={prefs.showCharts}
                    onChange={(e) =>
                      void savePreferences({ ...prefs, showCharts: e.target.checked })
                    }
                  />
                  <span>Show Analytics Charts</span>
                </label>

                <button
                  type="button"
                  onClick={() =>
                    void savePreferences({
                      ...prefs,
                      layoutDensity: prefs.layoutDensity === 'compact' ? 'comfortable' : 'compact',
                    })
                  }
                  className="px-2.5 py-1 rounded border border-neutral-200 dark:border-neutral-800 font-semibold cursor-pointer"
                >
                  Density: {prefs.layoutDensity}
                </button>
              </div>

              <form onSubmit={handleAddCustomSource} className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
                <div className="font-semibold">Add Custom Revenue Stream</div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newCustomLabel}
                    onChange={(e) => setNewCustomLabel(e.target.value)}
                    placeholder="e.g. Travel Insurance Affiliate"
                    className="flex-1 px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                  />
                  <button
                    type="submit"
                    className={`px-3 py-1.5 rounded text-white font-semibold cursor-pointer ${accent.bg}`}
                  >
                    Add
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Render Dashboard Sections in Owner-Configured Order */}
      {(prefs.sectionOrder.includes('activity_log')
        ? prefs.sectionOrder
        : [...prefs.sectionOrder, 'activity_log' as const]
      ).map((secId) => renderSection(secId))}

      {/* Withdrawal Modal */}
      {withdrawOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-6 space-y-4 text-xs">
            <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
              Withdraw Owner Available Balance
            </h3>
            <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 font-mono tabular-nums">
              Withdrawable Balance: <strong>{fmt(data.summary.withdrawableBalanceUsd)}</strong>{' '}
              ({amountsHidden ? '••••••' : `$${data.summary.withdrawableBalanceUsd.toFixed(2)} USD`})
            </div>
            <form onSubmit={handleWithdraw} className="space-y-3">
              <div>
                <label className="block font-semibold mb-1">Payout Channel</label>
                <select
                  value={withdrawChannel}
                  onChange={(e) => {
                    const ch = e.target.value as 'mpesa' | 'paypal' | 'bank';
                    setWithdrawChannel(ch);
                    setWithdrawDest(
                      ch === 'paypal'
                        ? serverPayoutSettings?.paypalEmail || savedPaypalEmail || ''
                        : ch === 'bank'
                          ? serverPayoutSettings?.bankSummary || ''
                          : serverPayoutSettings?.mpesaPhone || savedMpesaPhone || ''
                    );
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                >
                  <option value="mpesa">M-Pesa Daraja (KES)</option>
                  <option value="paypal">PayPal Settlement (USD)</option>
                  <option value="bank">Bank SWIFT Settlement</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Destination Account / Phone / Email</label>
                <input
                  type="text"
                  required
                  value={withdrawDest}
                  onChange={(e) => setWithdrawDest(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Amount (USD)</label>
                <input
                  type="number"
                  min={5}
                  step="0.01"
                  required
                  value={withdrawAmtUsd}
                  onChange={(e) => setWithdrawAmtUsd(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black font-mono tabular-nums"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setWithdrawOpen(false)}
                  className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={withdrawBusy}
                  className={`px-4 py-2 rounded-lg text-white font-bold cursor-pointer ${accent.bg}`}
                >
                  {withdrawBusy ? 'Settling...' : 'Confirm Withdrawal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Revenue / Refund / Failed / Custom Entry Modal */}
      {newEntryOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto">
            <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
              Record Financial Transaction / Custom Stream / Refund
            </h3>
            <form onSubmit={handleAddTransaction} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Income Source</label>
                  <select
                    value={entrySource}
                    onChange={(e) => setEntrySource(e.target.value as OwnerRevenueSourceKey)}
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                  >
                    {(Object.keys(OWNER_SOURCE_META) as OwnerRevenueSourceKey[]).map((k) => (
                      <option key={k} value={k}>
                        {OWNER_SOURCE_META[k].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Status</label>
                  <select
                    value={entryStatus}
                    onChange={(e) => setEntryStatus(e.target.value as OwnerLedgerStatus)}
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                  >
                    <option value="confirmed">Confirmed Payment</option>
                    <option value="pending">Pending (Not in Confirmed)</option>
                    <option value="failed">Failed Transaction</option>
                    <option value="refunded">Refund Processed</option>
                  </select>
                </div>
              </div>

              {entrySource === 'custom_other' && (
                <div>
                  <label className="block font-semibold mb-1">Custom Stream Name</label>
                  <input
                    type="text"
                    value={entryCustomStream}
                    onChange={(e) => setEntryCustomStream(e.target.value)}
                    placeholder="e.g. eSIM Bulk Affiliate Retainer"
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                  />
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Gateway</label>
                  <select
                    value={entryMethod}
                    onChange={(e) => setEntryMethod(e.target.value as OwnerPaymentChannel)}
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                  >
                    <option value="mpesa">M-Pesa</option>
                    <option value="card">Credit/Debit Card</option>
                    <option value="paypal">PayPal</option>
                    <option value="wallet">Wallet</option>
                    <option value="bank">Bank</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Original Currency</label>
                  <select
                    value={entryCurrency}
                    onChange={(e) => setEntryCurrency(e.target.value as SupportedCurrencyCode)}
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black font-mono"
                  >
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Original Amount</label>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={entryAmount}
                    onChange={(e) => setEntryAmount(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Country</label>
                  <input
                    type="text"
                    value={entryCountry}
                    onChange={(e) => setEntryCountry(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">City</label>
                  <input
                    type="text"
                    value={entryCity}
                    onChange={(e) => setEntryCity(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Partner Name (Optional)</label>
                  <input
                    type="text"
                    value={entryPartner}
                    onChange={(e) => setEntryPartner(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Member Name (Optional)</label>
                  <input
                    type="text"
                    value={entryMember}
                    onChange={(e) => setEntryMember(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Description</label>
                <input
                  type="text"
                  required
                  value={entryDesc}
                  onChange={(e) => setEntryDesc(e.target.value)}
                  placeholder="e.g. Custom B2B Concierge Commission"
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={entryPayoutDue}
                  onChange={(e) => setEntryPayoutDue(e.target.checked)}
                />
                <span>Flag partner payout as due</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewEntryOpen(false)}
                  className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-lg text-white font-bold cursor-pointer ${accent.bg}`}
                >
                  Save Entry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default EarningsDashboard;
