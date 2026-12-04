import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bug,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Flag,
  Globe,
  Landmark,
  SlidersHorizontal,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  COMMISSION_CATEGORY_LABELS,
  buildCommissionCsvReport,
  loadCommissionSettings,
  saveCommissionSettings,
  type CommissionSettingsConfig,
} from '../config/commissionConfig';
import { GLOBAL_CITIES, SITE_REFERRAL_PARTNERS } from '../data/globalData';
import type {
  AdminCommissionRecord,
  BookingRecord,
  BusinessProfileRecord,
  CommissionCategoryKey,
  FeatureSwitchKey,
  FeatureSwitchesState,
  ModerationReportRecord,
  MpesaWithdrawalRecord,
  OwnerAuditLogRecord,
  PayPalPayoutRecord,
} from '../types';
import { getT } from '../i18n/translations';
import { MpesaAccountCard } from './MpesaAccountPanel';
import { PayPalAccountCard } from './PayPalAccountPanel';
import { isValidPayPalEmail } from '../utils/paypal';
import { auth } from '../firebase';
import { safeParseResponseJson } from '../utils/safeFetch';
import { OwnerExtensionsPanel } from '../modules/trustEscrow/OwnerExtensionsPanel';
import OwnerGlobalConsole from './OwnerGlobalConsole';
import { EarningsDashboard } from './EarningsDashboard';
import { VideoAdvertisingPanel } from './VideoAdvertisingPanel';
import { OwnerSecurityConsole } from './OwnerSecurityConsole';

interface ReserveLedgerState {
  reserveBalanceUsd: number;
  reserveTargetUsd: number;
  totalAllocatedFromCommissionsUsd: number;
  totalAdminTopUpsUsd: number;
  totalClaimsPaidUsd: number;
  claimsCount: number;
  rebooksCount: number;
  fundedRatioPct: number;
  reserveHealth: 'healthy' | 'watch' | 'underfunded';
  recentEvents: Array<{
    id: string;
    kind: string;
    amountUsd: number;
    note: string;
    createdAtMs: number;
  }>;
}

interface AdminSettlementsProps {
  isAdmin: boolean;
  adminEmail: string;
  commissions: AdminCommissionRecord[];
  withdrawals: MpesaWithdrawalRecord[];
  paypalPayouts: PayPalPayoutRecord[];
  businesses?: BusinessProfileRecord[];
  bookings?: BookingRecord[];
  auditLogs?: OwnerAuditLogRecord[];
  moderationReports?: ModerationReportRecord[];
  featureSwitches?: FeatureSwitchesState;
  newDeviceAlert?: string | null;
  onDismissDeviceAlert?: () => void;
  onToggleFeatureSwitch?: (key: FeatureSwitchKey) => void;
  onResolveModerationReport?: (
    reportId: string,
    action: 'resolved' | 'dismissed' | 'delete_post',
    targetPostId?: string
  ) => Promise<void>;
  onVerifyPartner?: (businessId: string, status: 'verified' | 'pending') => Promise<void>;
  onTogglePartnerPayout?: (businessId: string, status: 'pending' | 'paid') => Promise<void>;
  savedMpesaPhone: string;
  savedPaypalEmail: string;
  upgradePayoutChannel: 'paypal' | 'mpesa';
  autoSettleAllOwnerRevenue?: boolean;
  onToggleAutoSettleAll?: (next: boolean) => void;
  language: string;
  twoFactorEnabled: boolean;
  isOnline?: boolean;
  pendingAdminOfflineUsd?: number;
  onRequire2fa: (actionLabel: string, callback: () => Promise<void>) => void;
  onRecordAppDownload: (partnerSite: string, bonusUsd: number) => Promise<void>;
  onWithdrawMpesa: (mpesaNumber: string, amountUsd: number) => Promise<void>;
  onWithdrawPayPal: (paypalEmail: string, amountUsd: number) => Promise<void>;
  onQueueOfflineAdminWithdraw?: (payload: {
    channel: 'mpesa' | 'paypal';
    destination: string;
    amountUsd: number;
  }) => { voucherCode: string };
  onSaveMpesaPhone: (phone: string) => Promise<void>;
  onSaveMpesaConfig?: (payload: {
    mpesaPhone: string;
    upgradePayoutChannel: 'paypal' | 'mpesa';
  }) => Promise<void>;
  onSavePayPalConfig: (payload: {
    paypalEmail: string;
    upgradePayoutChannel: 'paypal' | 'mpesa';
  }) => Promise<void>;
  onSecuritySettingsUpdated?: () => void;
}

const FEATURE_SWITCH_LABELS: Record<FeatureSwitchKey, { title: string; subtitle: string }> = {
  aiConcierge: {
    title: 'AI Travel Concierge',
    subtitle: 'Grounded AI answers, citations & voice/photo Q&A',
  },
  aiTripPlanner: {
    title: 'Trip-in-a-Sentence & Photo Recap',
    subtitle: '1-sentence itinerary builder, memory & recap reel',
  },
  worldTimeBar: {
    title: 'Home & Local World Time Bar',
    subtitle: 'Auto-detect timezone shifts, call window & jet-lag tips',
  },
  compassWayfinder: {
    title: 'Sensor Compass & Wayfinder',
    subtitle: 'Heading dial, Find-My-Way-Back return pin',
  },
  liveTripTracker: {
    title: 'Live Trip GPS Tracker',
    subtitle: 'Real-time route, stop auto-tickoff & live replanner',
  },
  dangerZoneAlerts: {
    title: 'Danger Zone Safety Alerts',
    subtitle: 'Time-aware area warnings & traveler hazard reports',
  },
  familyWalletHub: {
    title: 'Family Group & Shared Wallet',
    subtitle: 'Family Head approvals, savings goals & safety map',
  },
  inAppCalls: {
    title: 'In-App Voice & Video Calls',
    subtitle: 'Zero-airtime 1:1 & up-to-8 group calls',
  },
  localExperiences: {
    title: 'Local Hosts, Skills & Bucket List',
    subtitle: 'Home dinners, crafts, sunset club & 100-item lists',
  },
  creatorDiaries: {
    title: 'Creator Diaries & Leaderboard',
    subtitle: 'Tagged bookable diaries & verified guides ranking',
  },
  communityFundImpact: {
    title: 'Community Fund & Impact Scores',
    subtitle: 'Receipt-line impact donations & Wildlife-Safe checks',
  },
  corporateWeddings: {
    title: 'Weddings, ID Discounts & Corporate',
    subtitle: 'Student/senior/resident IDs & consolidated billing',
  },
  hotelEmbedWidget: {
    title: 'Hotel Booking Embed Widget',
    subtitle: 'White-label snippet & partner widget generator',
  },
  communityStories: {
    title: '24-Hour Community Stories',
    subtitle: 'Live ephemeral traveler postcard strip on Community Hub',
  },
  groupSplitter: {
    title: 'Group Expense Splitter',
    subtitle: 'Multi-currency shared bills inside Wallet & Savings',
  },
  offlineWithdrawals: {
    title: 'Offline Voucher Withdrawal Queue',
    subtitle: 'Queue PayPal/M-Pesa settlements locally while offline',
  },
  messageCenter: {
    title: 'Message Center (Inbox & Support)',
    subtitle: 'Chats, bookings threads, notifications & owner support',
  },
  payInChat: {
    title: 'Pay-in-Chat Quotes & Requests',
    subtitle: 'Official bookable Quote Cards with escrow protection',
  },
  travelVault: {
    title: 'Travel Vault Document Locker',
    subtitle: 'PIN/biometric encrypted passports, visas, offline passes & shares',
  },
};

export function AdminSettlements({
  isAdmin,
  adminEmail,
  commissions,
  withdrawals,
  paypalPayouts,
  businesses = [],
  bookings = [],
  auditLogs = [],
  moderationReports = [],
  featureSwitches = {
    aiConcierge: true,
    aiTripPlanner: true,
    worldTimeBar: true,
    compassWayfinder: true,
    liveTripTracker: true,
    dangerZoneAlerts: true,
    familyWalletHub: true,
    inAppCalls: true,
    localExperiences: true,
    creatorDiaries: true,
    communityFundImpact: true,
    corporateWeddings: true,
    hotelEmbedWidget: true,
    communityStories: true,
    groupSplitter: true,
    offlineWithdrawals: true,
    messageCenter: true,
    payInChat: true,
    travelVault: true,
  },
  newDeviceAlert = null,
  onDismissDeviceAlert,
  onToggleFeatureSwitch,
  onResolveModerationReport,
  onVerifyPartner,
  onTogglePartnerPayout,
  savedMpesaPhone,
  savedPaypalEmail,
  upgradePayoutChannel,
  autoSettleAllOwnerRevenue = true,
  onToggleAutoSettleAll,
  language,
  twoFactorEnabled,
  isOnline = true,
  pendingAdminOfflineUsd = 0,
  onRequire2fa,
  onRecordAppDownload,
  onWithdrawMpesa,
  onWithdrawPayPal,
  onQueueOfflineAdminWithdraw,
  onSaveMpesaPhone,
  onSaveMpesaConfig,
  onSavePayPalConfig,
  onSecuritySettingsUpdated,
}: AdminSettlementsProps) {
  const t = getT(language);
  const resolvedMpesa = savedMpesaPhone ? savedMpesaPhone.trim() : '';
  const resolvedMpesaLocal = resolvedMpesa.startsWith('+254')
    ? `0${resolvedMpesa.slice(4)}`
    : resolvedMpesa;
  const resolvedPaypal =
    savedPaypalEmail && isValidPayPalEmail(savedPaypalEmail)
      ? savedPaypalEmail
      : '';

  const [payoutChannel, setPayoutChannel] = useState<'paypal' | 'mpesa'>(
    upgradePayoutChannel || 'mpesa'
  );
  const [mpesaNumber, setMpesaNumber] = useState(resolvedMpesa);
  const [paypalEmailInput, setPaypalEmailInput] = useState(resolvedPaypal);
  const [withdrawAmount, setWithdrawAmount] = useState('50');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<'all' | 'daily' | 'weekly' | 'monthly'>('all');
  const [settingsDraft, setSettingsDraft] = useState<CommissionSettingsConfig>(() =>
    loadCommissionSettings()
  );
  const [reserveData, setReserveData] = useState<ReserveLedgerState | null>(null);
  const [reserveTopUpUsd, setReserveTopUpUsd] = useState('500');
  const [reserveBusy, setReserveBusy] = useState(false);
  const [ownerBarView, setOwnerBarView] = useState<'earnings' | 'video_ads' | 'settlements' | 'security'>('earnings');
  const [hideAmounts, setHideAmounts] = useState(false);
  const maskMoney = (text: string) => (hideAmounts ? '••••••' : text);

  const loadReserveState = async () => {
    try {
      const res = await fetch('/api/guarantee/reserve', { cache: 'no-store' });
      const parsed = await safeParseResponseJson<ReserveLedgerState>(res);
      if (parsed.ok && parsed.data && typeof parsed.data.reserveBalanceUsd === 'number') {
        setReserveData(parsed.data);
      }
    } catch {
      // Non-fatal UI fallback
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    void loadReserveState();
    let cancelled = false;
    void (async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token || cancelled) return;
        const headers = { Authorization: `Bearer ${token}` };
        const [payRes, secRes] = await Promise.all([
          fetch('/api/owner/payout-settings', { headers, cache: 'no-store' }),
          fetch('/api/owner/security/settings', { headers, cache: 'no-store' }),
        ]);
        if (payRes.ok) {
          const payParsed = await safeParseResponseJson<{
            payoutSettings?: { paypalEmail?: string; mpesaPhone?: string };
          }>(payRes);
          if (!cancelled && payParsed.data?.payoutSettings) {
            if (payParsed.data.payoutSettings.paypalEmail && !resolvedPaypal) {
              setPaypalEmailInput(payParsed.data.payoutSettings.paypalEmail);
            }
            if (payParsed.data.payoutSettings.mpesaPhone && !resolvedMpesa) {
              setMpesaNumber(payParsed.data.payoutSettings.mpesaPhone);
            }
          }
        }
        if (secRes.ok) {
          const secParsed = await safeParseResponseJson<{
            securitySettings?: { hideAmountsDefault?: boolean };
          }>(secRes);
          if (!cancelled && secParsed.data?.securitySettings?.hideAmountsDefault) {
            setHideAmounts(true);
          }
        }
      } catch {
        // Non-fatal hydration
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, resolvedMpesa, resolvedPaypal]);

  const handleTopUpReserve = async () => {
    const amount = Number(reserveTopUpUsd);
    if (!Number.isFinite(amount) || amount < 10) {
      setFeedback('Enter a reserve top-up amount of at least $10.00.');
      return;
    }
    setReserveBusy(true);
    setFeedback(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Verified admin token required.');
      const res = await fetch('/api/guarantee/contribute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          source: 'admin_topup',
          amountUsd: amount,
          note: `Admin Guarantee Reserve funding ($${amount.toFixed(2)})`,
        }),
      });
      const parsed = await safeParseResponseJson<{ ok?: boolean; error?: string }>(res);
      if (!parsed.ok) {
        throw new Error(parsed.error || parsed.data?.error || 'Failed to fund Guarantee Reserve.');
      }
      await loadReserveState();
      setFeedback(`Added $${amount.toFixed(2)} to the Money-Back Guarantee Protection Reserve.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to top up Guarantee Reserve.');
    } finally {
      setReserveBusy(false);
    }
  };

  useEffect(() => {
    setMpesaNumber(resolvedMpesa);
  }, [resolvedMpesa]);

  useEffect(() => {
    setPaypalEmailInput(resolvedPaypal);
  }, [resolvedPaypal]);

  useEffect(() => {
    setPayoutChannel(upgradePayoutChannel);
  }, [upgradePayoutChannel]);

  const timeframeStartMs = useMemo(() => {
    const now = Date.now();
    if (timeframe === 'daily') return now - 24 * 60 * 60 * 1000;
    if (timeframe === 'weekly') return now - 7 * 24 * 60 * 60 * 1000;
    if (timeframe === 'monthly') return now - 30 * 24 * 60 * 60 * 1000;
    return 0;
  }, [timeframe]);

  const filteredCommissions = useMemo(
    () =>
      commissions.filter(
        (c) => (timeframeStartMs === 0 ? true : c.createdAtMs >= timeframeStartMs)
      ),
    [commissions, timeframeStartMs]
  );

  const filteredBookings = useMemo(
    () =>
      bookings.filter(
        (b) => (timeframeStartMs === 0 ? true : b.createdAtMs >= timeframeStartMs)
      ),
    [bookings, timeframeStartMs]
  );

  const categoryBreakdown = useMemo(() => {
    const map: Record<CommissionCategoryKey, { count: number; gross: number; commission: number }> = {
      tours_activities: { count: 0, gross: 0, commission: 0 },
      accommodation: { count: 0, gross: 0, commission: 0 },
      transport_drivers: { count: 0, gross: 0, commission: 0 },
      restaurants_experiences: { count: 0, gross: 0, commission: 0 },
      park_attraction_tickets: { count: 0, gross: 0, commission: 0 },
      photographers_studios: { count: 0, gross: 0, commission: 0 },
    };
    for (const c of filteredCommissions) {
      if (c.status === 'reversed' || c.sourceType !== 'booking_commission') continue;
      const key: CommissionCategoryKey = c.commissionCategory || 'tours_activities';
      map[key].count += 1;
      map[key].gross += c.grossAmountUsd;
      map[key].commission += c.commissionUsd;
    }
    return map;
  }, [filteredCommissions]);

  const categoryChartData = useMemo(
    () =>
      (Object.keys(COMMISSION_CATEGORY_LABELS) as CommissionCategoryKey[]).map((key) => ({
        name: COMMISSION_CATEGORY_LABELS[key].split(' ')[0],
        Gross: Number(categoryBreakdown[key].gross.toFixed(2)),
        Commission: Number(categoryBreakdown[key].commission.toFixed(2)),
      })),
    [categoryBreakdown]
  );

  const metrics = useMemo(() => {
    const activeCommissions = filteredCommissions.filter((c) => c.status !== 'reversed');
    const allActiveCommissions = commissions.filter((c) => c.status !== 'reversed');
    const totalEarnedAll = allActiveCommissions.reduce((acc, c) => acc + c.commissionUsd, 0);
    const totalEarned = activeCommissions.reduce((acc, c) => acc + c.commissionUsd, 0);
    const totalBookingComm = activeCommissions
      .filter((c) => c.sourceType === 'booking_commission')
      .reduce((acc, c) => acc + c.commissionUsd, 0);
    const totalMonetizationRev = activeCommissions
      .filter(
        (c) =>
          c.sourceType === 'subscription_revenue' ||
          c.sourceType === 'addon_purchase'
      )
      .reduce((acc, c) => acc + c.commissionUsd, 0);
    const totalDownloadComm = activeCommissions
      .filter((c) => c.sourceType === 'app_download_referral')
      .reduce((acc, c) => acc + c.commissionUsd, 0);
    const totalMpesaWithdrawn = withdrawals.reduce((acc, w) => acc + w.amountUsd, 0);
    const totalPaypalWithdrawn = paypalPayouts.reduce((acc, p) => acc + p.amountUsd, 0);
    const totalWithdrawn = totalMpesaWithdrawn + totalPaypalWithdrawn;
    const totalPayoutCount = withdrawals.length + paypalPayouts.length;
    const availableUsd = Math.max(0, totalEarnedAll - totalWithdrawn - pendingAdminOfflineUsd);
    return {
      totalEarned,
      totalBookingComm,
      totalMonetizationRev,
      totalDownloadComm,
      totalWithdrawn,
      totalPayoutCount,
      availableUsd,
    };
  }, [commissions, filteredCommissions, withdrawals, paypalPayouts, pendingAdminOfflineUsd]);

  const handleDownloadCsv = () => {
    const csv = buildCommissionCsvReport(
      filteredCommissions.map((c) => ({
        id: c.id,
        dateIso: new Date(c.createdAtMs).toISOString(),
        category: c.commissionCategory
          ? COMMISSION_CATEGORY_LABELS[c.commissionCategory]
          : c.sourceType,
        sourceSite: c.sourceSite,
        bookingTitle: c.bookingTitle,
        grossAmountUsd: c.grossAmountUsd,
        commissionUsd: c.commissionUsd,
        partnerShareUsd: Math.max(0, Number((c.grossAmountUsd - c.commissionUsd).toFixed(2))),
        status: c.status,
      }))
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `naviaglobal-commissions-${timeframe}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setFeedback(`Downloaded CSV settlement report (${filteredCommissions.length} rows).`);
  };

  const handleSaveCommissionSettings = (e: React.FormEvent) => {
    e.preventDefault();
    saveCommissionSettings(settingsDraft);
    setFeedback('Saved category commission rates, payout delay window, and referral settings.');
  };

  const handleCopyLink = (partnerId: string) => {
    const url = `${window.location.origin}/?ref=${partnerId}&download=app`;
    void navigator.clipboard.writeText(url);
    setCopiedId(partnerId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDownloadTrigger = async (partnerName: string, bonusUsd: number) => {
    setBusy(true);
    setFeedback(null);
    try {
      await onRecordAppDownload(partnerName, bonusUsd);
      setFeedback(
        `App download referral from "${partnerName}" recorded (+$${bonusUsd.toFixed(2)} credited to Admin Earnings).`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(withdrawAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFeedback('Enter a valid withdrawal amount in USD.');
      return;
    }
    if (amt > metrics.availableUsd) {
      setFeedback(
        `Withdrawal exceeds available unsettled earnings ($${metrics.availableUsd.toFixed(2)}).`
      );
      return;
    }

    if (payoutChannel === 'paypal') {
      const targetEmail = paypalEmailInput.trim();
      if (!isValidPayPalEmail(targetEmail)) {
        setFeedback('Enter a valid PayPal account email address.');
        return;
      }

      const executePayPal = async () => {
        setBusy(true);
        setFeedback(null);
        try {
          if (!isOnline && onQueueOfflineAdminWithdraw) {
            const q = onQueueOfflineAdminWithdraw({
              channel: 'paypal',
              destination: targetEmail,
              amountUsd: amt,
            });
            setFeedback(
              `Offline PayPal settlement queued (${q.voucherCode}): $${amt.toFixed(2)} USD to ${targetEmail}. Auto-dispatches when internet reconnects.`
            );
            return;
          }
          await onWithdrawPayPal(targetEmail, amt);
          setFeedback(
            `PayPal payout of $${amt.toFixed(2)} USD dispatched to ${targetEmail}.`
          );
        } catch (err) {
          setFeedback(err instanceof Error ? err.message : 'PayPal settlement failed.');
        } finally {
          setBusy(false);
        }
      };

      if (twoFactorEnabled) {
        onRequire2fa(
          `Withdraw $${amt.toFixed(2)} via PayPal to ${targetEmail}`,
          executePayPal
        );
      } else {
        await executePayPal();
      }
      return;
    }

    const executeMpesa = async () => {
      setBusy(true);
      setFeedback(null);
      try {
        if (!isOnline && onQueueOfflineAdminWithdraw) {
          const q = onQueueOfflineAdminWithdraw({
            channel: 'mpesa',
            destination: mpesaNumber.trim(),
            amountUsd: amt,
          });
          setFeedback(
            `Offline M-Pesa settlement queued (${q.voucherCode}): $${amt.toFixed(2)} to ${mpesaNumber.trim()}. Auto-dispatches on reconnect.`
          );
          return;
        }
        await onWithdrawMpesa(mpesaNumber.trim(), amt);
        setFeedback(
          `M-Pesa settlement of $${amt.toFixed(2)} dispatched to ${mpesaNumber.trim()}.`
        );
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'M-Pesa settlement failed.');
      } finally {
        setBusy(false);
      }
    };

    if (twoFactorEnabled) {
      onRequire2fa(
        `Withdraw $${amt.toFixed(2)} via M-Pesa to ${mpesaNumber.trim()}`,
        executeMpesa
      );
    } else {
      await executeMpesa();
    }
  };

  if (!isAdmin) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 p-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
        <div className="inline-flex flex-wrap rounded-lg border border-neutral-200 dark:border-neutral-800 p-0.5 bg-neutral-50 dark:bg-black text-xs">
          <button
            type="button"
            onClick={() => setOwnerBarView('earnings')}
            className={`px-4 py-2 rounded-md font-bold cursor-pointer ${
              ownerBarView === 'earnings'
                ? 'bg-[#0D9488] text-white'
                : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            Earnings Dashboard
          </button>
          <button
            type="button"
            onClick={() => setOwnerBarView('video_ads')}
            className={`px-4 py-2 rounded-md font-bold cursor-pointer ${
              ownerBarView === 'video_ads'
                ? 'bg-[#EA580C] text-white'
                : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            Video Advertising
          </button>
          <button
            type="button"
            onClick={() => setOwnerBarView('settlements')}
            className={`px-4 py-2 rounded-md font-bold cursor-pointer ${
              ownerBarView === 'settlements'
                ? 'bg-orange-600 text-white'
                : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            Settlements, Partners &amp; Governance
          </button>
          <button
            type="button"
            onClick={() => setOwnerBarView('security')}
            className={`px-4 py-2 rounded-md font-bold cursor-pointer ${
              ownerBarView === 'security'
                ? 'bg-neutral-900 dark:bg-teal-700 text-white'
                : 'text-neutral-600 dark:text-neutral-300'
            }`}
          >
            Security, Locks &amp; Roles
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-1">
          <button
            type="button"
            onClick={() => setHideAmounts((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
              hideAmounts
                ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300'
                : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-300'
            }`}
            title="Mask financial amounts when viewing in public"
          >
            {hideAmounts ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hideAmounts ? 'Show Amounts' : 'Hide Amounts'}</span>
          </button>
          <span className="text-[11px] font-mono text-neutral-500 px-1">
            Owner-Only Bar · {adminEmail}
          </span>
        </div>
      </div>

      {ownerBarView === 'earnings' && (
        <EarningsDashboard
          isAdmin={isAdmin}
          adminEmail={adminEmail}
          savedMpesaPhone={mpesaNumber || savedMpesaPhone}
          savedPaypalEmail={paypalEmailInput || savedPaypalEmail}
          hideAmounts={hideAmounts}
          onToggleHideAmounts={(next) => setHideAmounts(next)}
          onOpenVideoAdsPanel={() => setOwnerBarView('video_ads')}
        />
      )}

      {ownerBarView === 'video_ads' && (
        <VideoAdvertisingPanel
          isAdmin={isAdmin}
          adminEmail={adminEmail}
          onOpenEarningsDashboard={() => setOwnerBarView('earnings')}
        />
      )}

      {ownerBarView === 'security' && (
        <OwnerSecurityConsole
          isAdmin={isAdmin}
          adminEmail={adminEmail}
          onSecuritySettingsUpdated={onSecuritySettingsUpdated}
          onPayoutSettingsSynced={(synced) => {
            if (synced.paypalEmail) setPaypalEmailInput(synced.paypalEmail);
            if (synced.mpesaPhone) setMpesaNumber(synced.mpesaPhone);
            setPayoutChannel(synced.upgradePayoutChannel);
          }}
        />
      )}

      {ownerBarView === 'settlements' && (
      <>
      {/* Header + Timeframe Filter + CSV Export */}
      <div className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
            Platform Revenue, Download Commissions &amp; PayPal / M-Pesa Settlements
          </p>
          <h2 className="font-display text-2xl font-bold text-neutral-950 dark:text-white mt-0.5">
            {t.mpesaTitle}
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Designated Owner Account: <span className="font-mono">{adminEmail}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-neutral-200 dark:border-orange-500/25 p-0.5 bg-neutral-50 dark:bg-black text-xs">
            {(
              [
                { id: 'all', label: 'All Time' },
                { id: 'daily', label: 'Daily' },
                { id: 'weekly', label: 'Weekly' },
                { id: 'monthly', label: 'Monthly' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeframe(opt.id)}
                className={`px-2.5 py-1.5 rounded-md font-semibold whitespace-nowrap cursor-pointer ${
                  timeframe === opt.id
                    ? 'bg-orange-600 text-white'
                    : 'text-neutral-600 dark:text-neutral-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Download CSV Report</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Available for Settlement
          </div>
          <div className="font-mono text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1 tabular-nums">
            {maskMoney(`$${metrics.availableUsd.toFixed(2)}`)}
          </div>
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono mt-1 tabular-nums">
            {upgradePayoutChannel === 'mpesa'
              ? hideAmounts
                ? '•••••• (M-Pesa KES)'
                : `≈ KES ${Math.round(metrics.availableUsd * 129.5).toLocaleString()} (M-Pesa KES)`
              : 'Global USD Settlement Vault'}
          </div>
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
            {autoSettleAllOwnerRevenue && upgradePayoutChannel === 'mpesa'
              ? 'Auto-settling to M-Pesa Daraja'
              : 'Ready to withdraw manually'}
          </div>
        </div>

        <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Booking Commissions
          </div>
          <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
            {maskMoney(`$${metrics.totalBookingComm.toFixed(2)}`)}
          </div>
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
            Stays, taxis, cars &amp; aviation
          </div>
        </div>

        <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Plans &amp; Travel Passes
          </div>
          <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
            {maskMoney(`$${metrics.totalMonetizationRev.toFixed(2)}`)}
          </div>
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
            Plus/VIP tiers &amp; digital passes
          </div>
        </div>

        <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Site App Downloads
          </div>
          <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
            {maskMoney(`$${metrics.totalDownloadComm.toFixed(2)}`)}
          </div>
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
            Partner installs &amp; referrals
          </div>
        </div>

        <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Total Settled
          </div>
          <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
            {maskMoney(`$${metrics.totalWithdrawn.toFixed(2)}`)}
          </div>
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
            {metrics.totalPayoutCount} completed payouts
          </div>
        </div>
      </div>

      {/* Funded Guarantee Protection Reserve & Active Escrow Tracker */}
      {isAdmin && reserveData && (() => {
        const activeEscrowHeldUsd = bookings
          .filter((b) => b.status === 'confirmed')
          .reduce(
            (sum, b) =>
              sum +
              (typeof b.partnerShareUsd === 'number'
                ? b.partnerShareUsd
                : Math.max(0, b.amountUsd - b.commissionUsd)),
            0
          );
        return (
          <section className="p-5 rounded-xl border border-emerald-500/35 bg-white/95 dark:bg-neutral-950/90 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Money-Back Guarantee Reserve Management · {reserveData.reserveHealth.toUpperCase()}
                </div>
                <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  Escrow Liabilities &amp; Partner No-Show Protection Pool
                </h3>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <input
                  type="number"
                  min={10}
                  step="50"
                  value={reserveTopUpUsd}
                  onChange={(e) => setReserveTopUpUsd(e.target.value)}
                  aria-label="Guarantee Reserve Top-up Amount"
                  className="w-24 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-emerald-500/30 bg-neutral-50 dark:bg-black font-mono tabular-nums text-neutral-950 dark:text-white"
                />
                <button
                  type="button"
                  disabled={reserveBusy}
                  onClick={() => void handleTopUpReserve()}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-semibold cursor-pointer whitespace-nowrap"
                >
                  {reserveBusy ? 'Funding...' : 'Fund Reserve ($)'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                <div className="text-[11px] text-neutral-500">Funded Reserve Balance</div>
                <div className="font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400">
                  {maskMoney(`$${reserveData.reserveBalanceUsd.toLocaleString(undefined, { minimumFractionDigits: 2 })}`)}
                </div>
                <div className="text-[10px] text-neutral-500">
                  {reserveData.fundedRatioPct}% of {maskMoney(`$${reserveData.reserveTargetUsd.toLocaleString()}`)} target
                </div>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                <div className="text-[11px] text-neutral-500">Partner Escrow Held</div>
                <div className="font-mono text-lg font-bold text-amber-600 dark:text-amber-400">
                  {maskMoney(`$${activeEscrowHeldUsd.toFixed(2)}`)}
                </div>
                <div className="text-[10px] text-neutral-500">
                  Released only on check-in
                </div>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                <div className="text-[11px] text-neutral-500">Commission Reserve Feed</div>
                <div className="font-mono text-lg font-bold text-neutral-950 dark:text-white">
                  {maskMoney(`$${reserveData.totalAllocatedFromCommissionsUsd.toFixed(2)}`)}
                </div>
                <div className="text-[10px] text-neutral-500">
                  2.5% auto-funded per booking
                </div>
              </div>
              <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                <div className="text-[11px] text-neutral-500">No-Show Claims Resolved</div>
                <div className="font-mono text-lg font-bold text-neutral-950 dark:text-white">
                  {reserveData.claimsCount} ({reserveData.rebooksCount} rebooks)
                </div>
                <div className="text-[10px] text-neutral-500">
                  {maskMoney(`$${reserveData.totalClaimsPaidUsd.toFixed(2)}`)} guarantee payouts
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      {feedback && (
        <div className="p-3.5 rounded-lg border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-950/40 text-xs font-medium text-orange-950 dark:text-orange-200">
          {feedback}
        </div>
      )}

      {isAdmin && newDeviceAlert && (
        <div className="p-4 rounded-xl border border-amber-400 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/35 text-xs text-amber-950 dark:text-amber-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              <strong>New Device Sign-In Detected:</strong> {newDeviceAlert}
            </span>
          </div>
          {onDismissDeviceAlert && (
            <button
              type="button"
              onClick={onDismissDeviceAlert}
              className="p-1 rounded hover:bg-amber-200/50 dark:hover:bg-amber-900/50 cursor-pointer shrink-0"
              aria-label="Dismiss device alert"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {isAdmin && (
        <div
          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            upgradePayoutChannel === 'paypal'
              ? 'border-blue-300 dark:border-blue-500/35 bg-blue-50/80 dark:bg-blue-950/30'
              : 'border-emerald-300 dark:border-emerald-500/35 bg-emerald-50/80 dark:bg-emerald-950/30'
          }`}
        >
          <div
            className={`flex items-center gap-2 font-medium ${
              upgradePayoutChannel === 'paypal'
                ? 'text-blue-900 dark:text-blue-200'
                : 'text-emerald-900 dark:text-emerald-200'
            }`}
          >
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${
                upgradePayoutChannel === 'paypal'
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            />
            <span>
              {upgradePayoutChannel === 'paypal' ? (
                <>
                  Auto-Route Active: All membership upgrades, Hotels Insider ($5/mo) passes, and travel add-ons route automatically into Owner PayPal{' '}
                  <strong className="font-mono">{paypalEmailInput || resolvedPaypal || 'Server-Configured PayPal'}</strong> and settle immediately.
                </>
              ) : (
                <>
                  M-Pesa Daraja Connected: {autoSettleAllOwnerRevenue
                    ? 'All membership upgrades, booking commissions, ad boosts & owner payments route automatically to'
                    : 'Membership upgrades & travel passes route automatically (and commissions withdraw on demand) to'}{' '}
                  <strong className="font-mono">
                    {resolvedMpesa
                      ? `${resolvedMpesaLocal} (${resolvedMpesa})`
                      : mpesaNumber
                        ? mpesaNumber
                        : 'Server-Configured Owner Line'}
                  </strong>
                  .
                </>
              )}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void (upgradePayoutChannel === 'paypal' && onSaveMpesaConfig
                  ? onSaveMpesaConfig({
                      mpesaPhone: resolvedMpesa || mpesaNumber.trim(),
                      upgradePayoutChannel: 'mpesa',
                    })
                  : onSavePayPalConfig({
                      paypalEmail: resolvedPaypal || paypalEmailInput.trim(),
                      upgradePayoutChannel:
                        upgradePayoutChannel === 'paypal' ? 'mpesa' : 'paypal',
                    }))
              }
              className="px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black text-neutral-800 dark:text-neutral-200 font-semibold hover:border-orange-500 cursor-pointer whitespace-nowrap"
            >
              {upgradePayoutChannel === 'paypal'
                ? `Switch to M-Pesa Daraja${resolvedMpesaLocal ? ` (${resolvedMpesaLocal})` : ''}`
                : `Switch to PayPal${resolvedPaypal || paypalEmailInput ? ` (${resolvedPaypal || paypalEmailInput})` : ''}`}
            </button>
          </div>
        </div>
      )}

      {isAdmin && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {upgradePayoutChannel === 'mpesa' ? (
            <>
              <MpesaAccountCard
                savedPhone={resolvedMpesa || mpesaNumber}
                isAdmin={true}
                upgradePayoutChannel={upgradePayoutChannel}
                autoSettleAllOwnerRevenue={autoSettleAllOwnerRevenue}
                onToggleAutoSettleAll={onToggleAutoSettleAll}
                onSavePhone={onSaveMpesaPhone}
                onSaveMpesaConfig={onSaveMpesaConfig}
              />
              <PayPalAccountCard
                savedPaypalEmail={savedPaypalEmail || paypalEmailInput}
                upgradePayoutChannel={upgradePayoutChannel}
                isAdmin={true}
                onSavePayPalConfig={onSavePayPalConfig}
              />
            </>
          ) : (
            <>
              <PayPalAccountCard
                savedPaypalEmail={savedPaypalEmail || paypalEmailInput}
                upgradePayoutChannel={upgradePayoutChannel}
                isAdmin={true}
                onSavePayPalConfig={onSavePayPalConfig}
              />
              <MpesaAccountCard
                savedPhone={resolvedMpesa || mpesaNumber}
                isAdmin={true}
                upgradePayoutChannel={upgradePayoutChannel}
                autoSettleAllOwnerRevenue={autoSettleAllOwnerRevenue}
                onToggleAutoSettleAll={onToggleAutoSettleAll}
                onSavePhone={onSaveMpesaPhone}
                onSaveMpesaConfig={onSaveMpesaConfig}
              />
            </>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* PayPal / M-Pesa Withdrawal Form (Admin Only) */}
        <section className="lg:col-span-5 p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {payoutChannel === 'paypal' ? (
                <Wallet className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              ) : (
                <Smartphone className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              )}
              <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                Withdraw Earnings
              </h3>
            </div>
            <div className="inline-flex rounded-lg border border-neutral-200 dark:border-orange-500/25 p-0.5 text-[11px]">
              {(
                [
                  { id: 'paypal', label: 'PayPal' },
                  { id: 'mpesa', label: 'M-Pesa' },
                ] as const
              ).map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setPayoutChannel(ch.id)}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                    payoutChannel === ch.id
                      ? ch.id === 'paypal'
                        ? 'bg-blue-600 text-white'
                        : 'bg-emerald-600 text-white'
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            {payoutChannel === 'paypal'
              ? 'Route settled platform revenue directly to your connected PayPal account in USD.'
              : 'Settle platform commissions directly to your registered M-Pesa mobile money number in KES.'}
          </p>

          <form onSubmit={handleWithdrawSubmit} className="space-y-4">
            {payoutChannel === 'paypal' ? (
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                  PayPal Account Email
                </label>
                <input
                  type="email"
                  value={paypalEmailInput}
                  onChange={(e) => setPaypalEmailInput(e.target.value)}
                  placeholder="Private server-configured PayPal email"
                  required
                  disabled={!isAdmin}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                  M-Pesa Mobile Number
                </label>
                <input
                  type="tel"
                  value={mpesaNumber}
                  onChange={(e) => setMpesaNumber(e.target.value)}
                  placeholder="+254 7XX XXX XXX"
                  required
                  disabled={!isAdmin}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono"
                />
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Withdrawal Amount (USD)
                </label>
                {metrics.availableUsd > 0 && (
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => setWithdrawAmount(metrics.availableUsd.toFixed(2))}
                    className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Withdraw All ({maskMoney(`$${metrics.availableUsd.toFixed(2)}`)})
                  </button>
                )}
              </div>
              <input
                type="number"
                min={0.01}
                step="0.01"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                required
                disabled={!isAdmin}
                className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono tabular-nums"
              />
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1 font-mono tabular-nums">
                {payoutChannel === 'paypal'
                  ? `Estimated PayPal transfer: $${(Number(withdrawAmount) || 0).toFixed(2)} USD`
                  : `Estimated M-Pesa Daraja B2C payout: KES ${Math.round((Number(withdrawAmount) || 0) * 129.5).toLocaleString()} (1 USD = 129.50 KES)`}
              </p>
            </div>

            <button
              type="submit"
              disabled={!isAdmin || busy || metrics.availableUsd <= 0}
              className={`w-full py-2.5 px-4 rounded-lg disabled:opacity-50 text-white text-xs font-semibold cursor-pointer ${
                payoutChannel === 'paypal'
                  ? 'bg-blue-600 hover:bg-blue-500'
                  : 'bg-orange-600 hover:bg-orange-500'
              }`}
            >
              {busy
                ? `Processing ${payoutChannel === 'paypal' ? 'PayPal' : 'M-Pesa'} Settlement...`
                : !isOnline
                  ? `Queue Offline ${payoutChannel === 'paypal' ? 'PayPal' : 'M-Pesa'} Withdrawal`
                  : twoFactorEnabled
                    ? `Verify 2FA & Withdraw to ${payoutChannel === 'paypal' ? 'PayPal' : 'M-Pesa'}`
                    : `Withdraw to ${payoutChannel === 'paypal' ? 'PayPal' : 'M-Pesa'}`}
            </button>
          </form>

          {/* Recent PayPal Payouts */}
          {isAdmin && paypalPayouts.length > 0 && (
            <div className="pt-4 border-t border-neutral-100 dark:border-orange-500/15 space-y-2">
              <div className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Recent PayPal Payouts
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {paypalPayouts.map((p) => (
                  <div
                    key={p.id}
                    className="p-2.5 rounded-lg bg-neutral-50 dark:bg-black border border-blue-200 dark:border-blue-500/25 flex items-center justify-between text-xs gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono font-semibold text-neutral-950 dark:text-neutral-100 truncate">
                        {p.receiptCode}
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                        {p.paypalEmail} · {p.sourceTitle}
                      </div>
                    </div>
                    <div className="text-right font-mono font-bold text-blue-600 dark:text-blue-400 tabular-nums shrink-0">
                      {maskMoney(`$${p.amountUsd.toFixed(2)}`)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent M-Pesa Settlements */}
          {isAdmin && withdrawals.length > 0 && (
            <div className="pt-4 border-t border-neutral-100 dark:border-orange-500/15 space-y-2">
              <div className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Recent M-Pesa Settlements
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {withdrawals.map((w) => (
                  <div
                    key={w.id}
                    className="p-2.5 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-orange-500/20 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-mono font-semibold text-neutral-950 dark:text-neutral-100">
                        {w.receiptCode} ·{' '}
                        <span className="text-[10px] font-normal uppercase text-emerald-700 dark:text-emerald-400">
                          {w.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {w.mpesaNumber} · {maskMoney(`KES ${w.amountKes.toLocaleString()}`)}
                      </div>
                    </div>
                    <div className="text-right font-mono font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                      {maskMoney(`$${w.amountUsd.toFixed(2)}`)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* App Download Referral Distribution & Commission Ledger */}
        <section className="lg:col-span-7 space-y-6">
          <div className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
            <div className="flex items-center gap-2">
              <Download className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                App Download Commissions Across Sites
              </h3>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Distribute NaviaGlobal across partner websites, app directories, and airport arrival portals. Each verified app download credits a distribution commission to your Admin Earnings Pool.
            </p>

            <div className="divide-y divide-neutral-100 dark:divide-orange-500/15">
              {SITE_REFERRAL_PARTNERS.map((partner) => (
                <div
                  key={partner.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-neutral-950 dark:text-neutral-100">
                      {partner.name}
                    </div>
                    <div className="text-neutral-500 dark:text-neutral-400 font-mono">
                      Commission per site install: +${partner.bonusUsd.toFixed(2)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyLink(partner.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                    >
                      {copiedId === partner.id ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-orange-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === partner.id ? 'Copied Link' : 'Copy Link'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDownloadTrigger(partner.name, partner.bonusUsd)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white font-medium cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Track Site Install</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Commission Ledger */}
          <div className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-3">
            <div className="flex items-center gap-2">
              <Landmark className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                Commission Stream ({filteredCommissions.length})
              </h3>
            </div>
            {filteredCommissions.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 py-4">
                No commissions recorded in this timeframe yet. Confirm a booking or track an app download referral above.
              </p>
            ) : (
              <div className="overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-orange-500/20 text-neutral-500 dark:text-neutral-400">
                      <th className="py-2 pr-3 font-medium">Source</th>
                      <th className="py-2 pr-3 font-medium">Site / Booking</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 text-right font-medium">Commission</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {filteredCommissions.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 pr-3 text-neutral-600 dark:text-neutral-300">
                          {c.commissionCategory
                            ? COMMISSION_CATEGORY_LABELS[c.commissionCategory]
                            : c.sourceType === 'app_download_referral'
                              ? 'App Download'
                              : c.sourceType === 'subscription_revenue'
                                ? 'Membership Plan'
                                : c.sourceType === 'addon_purchase'
                                  ? 'Travel Pass'
                                  : 'Booking Fee'}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-neutral-950 dark:text-neutral-100">
                            {c.bookingTitle}
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {c.sourceSite}
                          </div>
                        </td>
                        <td
                          className={`py-2.5 pr-3 font-medium ${
                            c.status === 'reversed'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-orange-600 dark:text-orange-400'
                          }`}
                        >
                          {c.status}
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold text-neutral-950 dark:text-neutral-100 tabular-nums">
                          {maskMoney(c.status === 'reversed' ? '$0.00' : `+$${c.commissionUsd.toFixed(2)}`)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Admin Category Revenue Breakdown, Partner Verification & Bookings/Refunds Console */}
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Commission Settings Editor */}
          <section className="lg:col-span-5 p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                Commission Rates &amp; Payout Settings
              </h3>
            </div>
            <form onSubmit={handleSaveCommissionSettings} className="space-y-3 text-xs">
              {(Object.keys(COMMISSION_CATEGORY_LABELS) as CommissionCategoryKey[]).map((key) => (
                <div key={key} className="flex items-center justify-between gap-3">
                  <span className="text-neutral-700 dark:text-neutral-300">
                    {COMMISSION_CATEGORY_LABELS[key]}
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={40}
                      step="0.5"
                      value={settingsDraft.categoryRatesPct[key]}
                      onChange={(e) =>
                        setSettingsDraft((prev) => ({
                          ...prev,
                          categoryRatesPct: {
                            ...prev.categoryRatesPct,
                            [key]: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-16 px-2 py-1 rounded border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black font-mono text-right"
                    />
                    <span className="font-mono text-neutral-500">%</span>
                  </div>
                </div>
              ))}

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <label className="block space-y-1">
                  <span className="text-[11px] text-neutral-500">Payout Delay (Days)</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={settingsDraft.partnerPayoutDelayDays}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        partnerPayoutDelayDays: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-neutral-500">Walk-In Discount (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    value={settingsDraft.walkInReferralDiscountPct}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        walkInReferralDiscountPct: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black font-mono"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white font-semibold cursor-pointer"
              >
                Save Commission Rules
              </button>
            </form>

            {/* Category Breakdown + Recharts Chart */}
            <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-3">
              <div className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Category Revenue Breakdown ({timeframe})
              </div>
              <div className="h-40 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryChartData} margin={{ top: 4, right: 6, left: -18, bottom: 0 }}>
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis
                      tick={{ fontSize: 10 }}
                      tickFormatter={(val: number) => (hideAmounts ? '••' : `$${val}`)}
                    />
                    <Tooltip
                      formatter={(value: unknown) =>
                        hideAmounts ? '••••••' : `$${Number(value ?? 0).toFixed(2)}`
                      }
                      contentStyle={{
                        fontSize: '11px',
                        borderRadius: '8px',
                        backgroundColor: '#111',
                        border: '1px solid #f97316',
                        color: '#fff',
                      }}
                    />
                    <Bar dataKey="Gross" fill="#737373" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Commission" fill="#ea580c" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 text-[11px]">
                {(Object.keys(COMMISSION_CATEGORY_LABELS) as CommissionCategoryKey[]).map((key) => {
                  const row = categoryBreakdown[key];
                  return (
                    <div key={key} className="flex items-center justify-between">
                      <span className="text-neutral-600 dark:text-neutral-400 truncate pr-2">
                        {COMMISSION_CATEGORY_LABELS[key]} ({row.count})
                      </span>
                      <span className="font-mono font-semibold text-neutral-950 dark:text-white tabular-nums">
                        {maskMoney(`$${row.gross.toFixed(2)}`)} ·{' '}
                        <span className="text-orange-600 dark:text-orange-400">
                          {maskMoney(`+$${row.commission.toFixed(2)}`)}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Partner Verification, Payouts & Bookings/Refunds Ledger */}
          <section className="lg:col-span-7 space-y-6">
            <div className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                    Partner Verification &amp; Payout Queue ({businesses.length})
                  </h3>
                </div>
              </div>

              {businesses.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  No registered business partners yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {businesses.map((biz) => {
                    const isVerified = biz.verificationStatus === 'verified';
                    const isPaid = biz.payoutStatus === 'paid';
                    return (
                      <div
                        key={biz.id}
                        className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-neutral-950 dark:text-white truncate">
                            {biz.companyName}
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            {biz.city}, {biz.country} · {biz.ownerName}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {onVerifyPartner && (
                            <button
                              type="button"
                              onClick={() =>
                                void onVerifyPartner(biz.id, isVerified ? 'pending' : 'verified')
                              }
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                                isVerified
                                  ? 'bg-emerald-600 text-white'
                                  : 'border border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {isVerified ? 'Verified Partner' : 'Approve Partner'}
                            </button>
                          )}
                          {onTogglePartnerPayout && (
                            <button
                              type="button"
                              onClick={() =>
                                void onTogglePartnerPayout(biz.id, isPaid ? 'pending' : 'paid')
                              }
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                                isPaid
                                  ? 'bg-sky-600 text-white'
                                  : 'border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                              }`}
                            >
                              {isPaid ? 'Payout Paid' : 'Mark Payout Paid'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
              <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                Bookings, Check-Ins &amp; Refunds Ledger ({filteredBookings.length})
              </h3>
              {filteredBookings.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  No bookings in this timeframe yet.
                </p>
              ) : (
                <div className="overflow-x-auto max-h-60 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                        <th className="py-2 pr-2">Code / Booking</th>
                        <th className="py-2 pr-2 text-right">Gross</th>
                        <th className="py-2 pr-2 text-right">App Fee</th>
                        <th className="py-2 pr-2 text-right">Partner</th>
                        <th className="py-2 text-right">State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 font-mono tabular-nums">
                      {filteredBookings.map((b) => {
                        const partnerNet =
                          typeof b.partnerShareUsd === 'number'
                            ? b.partnerShareUsd
                            : Math.max(0, b.amountUsd - b.commissionUsd);
                        return (
                          <tr key={b.id}>
                            <td className="py-2 pr-2 font-sans">
                              <div className="font-semibold text-neutral-900 dark:text-white truncate max-w-[200px]">
                                {b.bookingCode || b.id.slice(0, 10)} · {b.itemTitle}
                              </div>
                              <div className="text-[11px] text-neutral-500 truncate max-w-[200px]">
                                {b.city} · {b.placeName}
                              </div>
                            </td>
                            <td className="py-2 pr-2 text-right">{maskMoney(`$${b.amountUsd.toFixed(2)}`)}</td>
                            <td className="py-2 pr-2 text-right text-orange-600 dark:text-orange-400">
                              {maskMoney(`$${b.commissionUsd.toFixed(2)}`)}
                            </td>
                            <td className="py-2 pr-2 text-right text-emerald-600 dark:text-emerald-400">
                              {maskMoney(`$${partnerNet.toFixed(2)}`)}
                            </td>
                            <td className="py-2 text-right font-sans uppercase text-[10px] font-bold">
                              <span
                                className={
                                  b.status === 'cancelled'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : b.status === 'completed'
                                      ? 'text-sky-600 dark:text-sky-400'
                                      : 'text-emerald-600 dark:text-emerald-400'
                                }
                              >
                                {b.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          {/* Tourism Board Anonymized Visitor Analytics + App Diagnostics Telemetry */}
          <div className="lg:col-span-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                  <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                    Tourism Board Anonymized City Analytics
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                  <Globe className="w-3.5 h-3.5" />
                  <span>Zero PII · Aggregated Metrics</span>
                </span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                City-level demand volume, average basket spend, and community eco-partner coverage for regional destination partners.
              </p>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                      <th className="py-2 pr-3 font-medium">Destination City</th>
                      <th className="py-2 pr-3 text-right font-medium">Bookings</th>
                      <th className="py-2 pr-3 text-right font-medium">Gross Volume</th>
                      <th className="py-2 pr-3 text-right font-medium">Avg Spend</th>
                      <th className="py-2 text-right font-medium">Verified / Eco Partners</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 font-mono tabular-nums">
                    {GLOBAL_CITIES.map((cityObj) => {
                      const cityBookings = bookings.filter(
                        (b) =>
                          b.status !== 'cancelled' &&
                          b.city.toLowerCase() === cityObj.city.toLowerCase()
                      );
                      const grossUsd = cityBookings.reduce((acc, b) => acc + b.amountUsd, 0);
                      const avgUsd =
                        cityBookings.length > 0 ? grossUsd / cityBookings.length : 0;
                      const cityPartners = businesses.filter(
                        (bz) => bz.cityId === cityObj.id
                      );
                      const ecoPartners = cityPartners.filter(
                        (bz) => bz.communityTourismBadge || bz.verificationStatus === 'verified'
                      ).length;

                      return (
                        <tr key={cityObj.id}>
                          <td className="py-2 pr-3 font-sans font-semibold text-neutral-950 dark:text-white">
                            {cityObj.city}, {cityObj.country}
                          </td>
                          <td className="py-2 pr-3 text-right">{cityBookings.length}</td>
                          <td className="py-2 pr-3 text-right">{maskMoney(`$${grossUsd.toFixed(0)}`)}</td>
                          <td className="py-2 pr-3 text-right">{maskMoney(`$${avgUsd.toFixed(0)}`)}</td>
                          <td className="py-2 text-right">
                            {ecoPartners} / {cityPartners.length}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="lg:col-span-5 p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bug className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                  <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                    App Diagnostics &amp; Crash Telemetry
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const errs =
                      (
                        window as unknown as {
                          __vgErrors?: Array<{ time: string; message: string; source?: string }>;
                        }
                      ).__vgErrors || [];
                    const report = JSON.stringify(
                      {
                        capturedAt: new Date().toISOString(),
                        online: isOnline,
                        errorCount: errs.length,
                        errors: errs,
                      },
                      null,
                      2
                    );
                    void navigator.clipboard.writeText(report);
                    setFeedback('Copied runtime diagnostics telemetry snapshot to clipboard.');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 hover:border-orange-500 cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy Diagnostics</span>
                </button>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                Real-time browser runtime &amp; unhandled promise rejection ring buffer (last 25 events).
              </p>

              {(() => {
                const errs =
                  typeof window !== 'undefined'
                    ? (
                        window as unknown as {
                          __vgErrors?: Array<{ time: string; message: string; source?: string }>;
                        }
                      ).__vgErrors || []
                    : [];
                if (errs.length === 0) {
                  return (
                    <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-950/20 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>0 unhandled runtime exceptions recorded in this session.</span>
                    </div>
                  );
                }
                return (
                  <div className="space-y-2 max-h-56 overflow-y-auto text-[11px]">
                    {errs.map((err, idx) => (
                      <div
                        key={`${err.time}-${idx}`}
                        className="p-2.5 rounded-lg border border-rose-200 dark:border-rose-500/25 bg-rose-50/70 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200 space-y-0.5"
                      >
                        <div className="font-mono text-[10px] opacity-80">
                          {err.time} {err.source ? `· ${err.source}` : ''}
                        </div>
                        <div className="font-medium break-words">{err.message}</div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </section>
          </div>

          {/* Owner Governance Suite: Feature Switches, Moderation Reports & Audit Log */}
          <div className="lg:col-span-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Feature Switches */}
            <section className="lg:col-span-4 p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  Platform Feature Switches
                </h3>
              </div>
              <div className="space-y-2.5 text-xs">
                {(Object.keys(FEATURE_SWITCH_LABELS) as FeatureSwitchKey[]).map((key) => {
                  const enabled = featureSwitches[key];
                  const meta = FEATURE_SWITCH_LABELS[key];
                  return (
                    <div
                      key={key}
                      className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-neutral-950 dark:text-white">
                          {meta.title}
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {meta.subtitle}
                        </div>
                      </div>
                      {onToggleFeatureSwitch && (
                        <button
                          type="button"
                          onClick={() => onToggleFeatureSwitch(key)}
                          aria-label={`Toggle ${meta.title}`}
                          className="shrink-0 cursor-pointer text-orange-600 dark:text-orange-400"
                        >
                          {enabled ? (
                            <ToggleRight className="w-7 h-7" />
                          ) : (
                            <ToggleLeft className="w-7 h-7 text-neutral-400" />
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Content Moderation Reports */}
            <section className="lg:col-span-4 p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Flag className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                  <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                    Content Moderation ({moderationReports.filter((r) => r.status === 'open').length} open)
                  </h3>
                </div>
              </div>
              {moderationReports.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  No traveler community reports submitted yet.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto text-xs">
                  {moderationReports.map((rep) => (
                    <div
                      key={rep.id}
                      className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-neutral-950 dark:text-white truncate">
                          {rep.reason}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            rep.status === 'open'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : rep.status === 'resolved'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                          }`}
                        >
                          {rep.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Author: {rep.targetAuthorName} · Reported by {rep.reporterName}
                      </div>
                      {rep.status === 'open' && onResolveModerationReport && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {rep.targetType === 'community_post' && (
                            <button
                              type="button"
                              onClick={() =>
                                void onResolveModerationReport(rep.id, 'delete_post', rep.targetId)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete Post</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void onResolveModerationReport(rep.id, 'resolved')}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Resolve
                          </button>
                          <button
                            type="button"
                            onClick={() => void onResolveModerationReport(rep.id, 'dismissed')}
                            className="px-2.5 py-1 rounded border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 text-[11px] font-medium cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Owner Audit Log */}
            <section className="lg:col-span-4 p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  Owner Security &amp; Audit Log ({auditLogs.length})
                </h3>
              </div>
              {auditLogs.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Admin actions, payouts, partner approvals, and device alerts will appear here.
                </p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto text-[11px]">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-neutral-500">
                        <span className="uppercase font-bold text-orange-600 dark:text-orange-400">
                          {log.actionType}
                        </span>
                        <span>{new Date(log.createdAtMs).toLocaleString()}</span>
                      </div>
                      <div className="font-medium text-neutral-950 dark:text-white">
                        {log.summary}
                      </div>
                      {log.deviceLabel && (
                        <div className="text-[10px] text-neutral-500 font-mono truncate">
                          Device: {log.deviceLabel}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <OwnerGlobalConsole bookings={bookings} />
          <OwnerExtensionsPanel bookings={bookings} />
        </div>
      )}
      </>
      )}
    </div>
  );
}
