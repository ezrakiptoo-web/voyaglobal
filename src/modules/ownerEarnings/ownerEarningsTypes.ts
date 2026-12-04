import { CURRENCY_RATE_MAP, SUPPORTED_CURRENCIES } from '../../config/countryConfig';
import type {
  OwnerActivityLogItem,
  OwnerAiForecastResult,
  OwnerCustomRevenueSource,
  OwnerDailySummaryConfig,
  OwnerDashboardPreferences,
  OwnerDashboardSectionId,
  OwnerFinancialNotification,
  OwnerInvestorLinkRecord,
  OwnerLedgerEntry,
  OwnerNotificationTriggerType,
  OwnerPaymentChannel,
  OwnerPayoutHistoryRecord,
  OwnerRevenueSourceKey,
  OwnerTaxReserveConfig,
  OwnerUnusualAlertItem,
  SupportedCurrencyCode,
  VideoPanelAdCampaign,
} from '../../types';

export const OWNER_SOURCE_META: Record<
  OwnerRevenueSourceKey,
  { label: string; shortLabel: string; description: string }
> = {
  booking_commission: {
    label: 'Booking Commissions',
    shortLabel: 'Bookings',
    description: 'Platform commissions from stays, flights, taxis, cars & tours',
  },
  member_subscription: {
    label: 'Member Subscriptions',
    shortLabel: 'Subscriptions',
    description: 'NaviaGlobal Plus & VIP recurring and annual memberships',
  },
  video_panel_ad: {
    label: 'Video Panel Advertising',
    shortLabel: 'Video Ads',
    description: 'Paid partner campaigns & boosted reels in the Video Panel',
  },
  market_sales_commission: {
    label: 'Market Sales Commissions',
    shortLabel: 'Market',
    description: 'Commissions from Navia Global Marketplace & local seller orders',
  },
  tip: {
    label: 'Tips & Gratuity Fees',
    shortLabel: 'Tips',
    description: 'Platform handling & gratuity shares from guide/host tips',
  },
  featured_listing: {
    label: 'Featured Listings',
    shortLabel: 'Featured',
    description: 'Sponsored placement boosts in Explore & Business directory',
  },
  pay_in_chat_booking: {
    label: 'Pay-in-Chat Bookings',
    shortLabel: 'Pay-in-Chat',
    description: 'Escrow commissions settled directly via chat quote cards',
  },
  custom_other: {
    label: 'Custom / Other Streams',
    shortLabel: 'Custom',
    description: 'Future revenue lines, partner retainers & custom integrations',
  },
};

export const OWNER_PAYMENT_CHANNEL_LABELS: Record<OwnerPaymentChannel, string> = {
  mpesa: 'M-Pesa',
  card: 'Credit / Debit Cards',
  paypal: 'PayPal',
  wallet: 'Navia Wallet',
  bank: 'Bank Transfer',
};

export const OWNER_KPI_CATALOG: Array<{ id: string; label: string; category: 'period' | 'balance' | 'health' }> = [
  { id: 'today', label: "Today's Earnings", category: 'period' },
  { id: 'week', label: "This Week's Earnings", category: 'period' },
  { id: 'month', label: "This Month's Earnings", category: 'period' },
  { id: 'year', label: "This Year's Earnings", category: 'period' },
  { id: 'lifetime', label: 'Total Lifetime Earnings', category: 'period' },
  { id: 'available', label: 'Available Balance', category: 'balance' },
  { id: 'pending', label: 'Pending Payments', category: 'balance' },
  { id: 'withdrawable', label: 'Withdrawable Balance', category: 'balance' },
  { id: 'completed_payouts', label: 'Completed Payouts', category: 'balance' },
  { id: 'gross_vs_fees', label: 'Gross / Fees / Refunds / Failed', category: 'health' },
];

export const DEFAULT_OWNER_SECTION_ORDER: OwnerDashboardSectionId[] = [
  'overview',
  'net_profit_tax',
  'unusual_alerts',
  'ai_forecast',
  'owner_comms_investor',
  'sources',
  'charts',
  'breakdowns',
  'video_ads',
  'notifications',
  'ledger',
  'activity_log',
];

export const DEFAULT_OWNER_PREFERENCES: OwnerDashboardPreferences = {
  visibleKpiIds: OWNER_KPI_CATALOG.map((k) => k.id),
  showCharts: true,
  sectionOrder: DEFAULT_OWNER_SECTION_ORDER,
  monthlyGoalUsd: 12000,
  yearlyGoalUsd: 140000,
  accentColor: 'teal',
  layoutDensity: 'comfortable',
  displayCurrency: 'USD',
  activeTimeframe: 'monthly',
  hideAmounts: false,
};

export const NOTIFICATION_TRIGGER_LABELS: Record<OwnerNotificationTriggerType, string> = {
  payment_failed: 'Payment Failed',
  refund_processed: 'Refund Processed',
  partner_payout_due: 'Partner Payout Due',
  withdrawal_completed: 'Withdrawal Completed',
  unusual_transaction: 'Unusual Transaction',
  ad_payment_received: 'Video Ad Payment',
};

export interface VideoAdCampaignEarningsRow {
  adId: string;
  title: string;
  partnerName: string;
  city: string;
  country: string;
  status: VideoPanelAdCampaign['status'];
  paymentMethod: OwnerPaymentChannel;
  originalCurrency: SupportedCurrencyCode;
  originalAmount: number;
  grossUsd: number;
  feesUsd: number;
  confirmedNetUsd: number;
  pendingUsd: number;
  failedUsd: number;
  impressions: number;
  clicks: number;
  ctrPct: number;
  rpmUsd: number;
  videoUrl?: string;
  autoPlayMuted?: boolean;
  scheduledStartAtMs?: number;
  scheduledEndAtMs?: number;
  receiptCode: string;
  createdAtMs: number;
}

export interface OwnerNetProfitSummary {
  grossMoneyCameInUsd: number;
  paymentFeesDeductedUsd: number;
  refundsDeductedUsd: number;
  partnerSharesTotalUsd: number;
  partnerSharesPaidUsd: number;
  partnerMoneyHeldUsd: number;
  creatorEarningsUsd: number;
  communityFundUsd: number;
  trueOwnerNetProfitUsd: number;
  netProfitMarginPct: number;
  taxReserveRatePct: number;
  taxReserveTotalUsd: number;
  taxReserveThisMonthUsd: number;
  taxReserveThisYearUsd: number;
  pendingEscrowHeldUsd: number;
  totalMoneyHeldUsd: number;
  trulyYoursBeforeTaxUsd: number;
  trulySpendableAfterTaxUsd: number;
  spendableCashAfterPayoutsUsd: number;
}

export interface MonthlyAccountantReportRow {
  month: string;
  grossMoneyInUsd: number;
  paymentFeesUsd: number;
  refundsUsd: number;
  partnerSharesUsd: number;
  creatorSharesUsd: number;
  communityFundUsd: number;
  trueOwnerNetProfitUsd: number;
  taxRatePct: number;
  taxReserveUsd: number;
  spendableAfterTaxUsd: number;
  confirmedCount: number;
}

export interface OwnerEarningsOverviewPayload {
  summary: {
    todayUsd: number;
    weekUsd: number;
    monthUsd: number;
    yearUsd: number;
    lifetimeUsd: number;
    availableBalanceUsd: number;
    pendingPaymentsUsd: number;
    withdrawableBalanceUsd: number;
    completedPayoutsUsd: number;
    completedPayoutsCount: number;
    grossReceivedUsd: number;
    transactionFeesUsd: number;
    refundedTotalUsd: number;
    failedTotalUsd: number;
    failedCount: number;
    refundedCount: number;
    pendingCount: number;
    confirmedCount: number;
  };
  netProfitSummary: OwnerNetProfitSummary;
  partnerHeldItems: Array<{
    entryId: string;
    referenceCode: string;
    partnerName: string;
    city: string;
    country: string;
    partnerShareHeldUsd: number;
    description: string;
    createdAtMs: number;
  }>;
  monthlyAccountantReports: MonthlyAccountantReportRow[];
  taxConfig: OwnerTaxReserveConfig;
  dailySummaryConfig: OwnerDailySummaryConfig;
  lastForecast: OwnerAiForecastResult | null;
  investorLinks: OwnerInvestorLinkRecord[];
  unusualAlerts: OwnerUnusualAlertItem[];
  sourceTotals: Record<
    OwnerRevenueSourceKey,
    { grossUsd: number; feesUsd: number; netUsd: number; count: number; pendingUsd: number }
  >;
  paymentMethodTotals: Record<
    OwnerPaymentChannel,
    { grossUsd: number; feesUsd: number; netUsd: number; count: number; failedCount: number; refundedUsd: number }
  >;
  byCountry: Array<{ country: string; grossUsd: number; netUsd: number; count: number; feesUsd: number }>;
  byPartner: Array<{ partnerName: string; grossUsd: number; netUsd: number; count: number; payoutDueCount: number }>;
  byMember: Array<{ memberName: string; grossUsd: number; netUsd: number; count: number }>;
  adCampaignEarnings: VideoAdCampaignEarningsRow[];
  customSources: OwnerCustomRevenueSource[];
  entries: OwnerLedgerEntry[];
  payouts: OwnerPayoutHistoryRecord[];
  notifications: OwnerFinancialNotification[];
  activityLog: OwnerActivityLogItem[];
  preferences: OwnerDashboardPreferences;
  videoAds: VideoPanelAdCampaign[];
  exchangeRates: Record<SupportedCurrencyCode, number>;
}

export function convertUsdToDisplayCurrency(
  amountUsd: number,
  targetCurrency: SupportedCurrencyCode,
  rates: Record<string, number> = CURRENCY_RATE_MAP
): number {
  const rate = Number(rates[targetCurrency] || CURRENCY_RATE_MAP[targetCurrency] || 1);
  return amountUsd * rate;
}

export function formatMoneyInCurrency(
  amount: number,
  currency: SupportedCurrencyCode
): string {
  const meta = SUPPORTED_CURRENCIES.find((c) => c.code === currency);
  const decimals = meta?.decimals ?? 2;
  const sym = meta?.symbol || `${currency} `;
  const safeVal = Number.isFinite(amount) ? amount : 0;
  return `${sym}${safeVal.toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatUsdConverted(
  amountUsd: number,
  displayCurrency: SupportedCurrencyCode,
  rates: Record<string, number> = CURRENCY_RATE_MAP
): string {
  const converted = convertUsdToDisplayCurrency(amountUsd, displayCurrency, rates);
  return formatMoneyInCurrency(converted, displayCurrency);
}
