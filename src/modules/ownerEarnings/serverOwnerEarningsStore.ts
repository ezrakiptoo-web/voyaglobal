import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  OwnerActivityCategory,
  OwnerActivityLogItem,
  OwnerAiForecastResult,
  OwnerCustomRevenueSource,
  OwnerDailySummaryConfig,
  OwnerDailySummaryDeliveryRecord,
  OwnerDashboardPreferences,
  OwnerFinancialNotification,
  OwnerInvestorLinkRecord,
  OwnerInvestorMetricKey,
  OwnerLedgerEntry,
  OwnerLedgerStatus,
  OwnerPaymentChannel,
  OwnerPayoutHistoryRecord,
  OwnerRevenueSourceKey,
  OwnerTaxReserveConfig,
  OwnerUnusualAlertItem,
  PublicInvestorViewPayload,
  SupportedCurrencyCode,
  VideoPanelAdCampaign,
} from '../../types';
import type {
  MonthlyAccountantReportRow,
  OwnerNetProfitSummary,
} from './ownerEarningsTypes';

export const SERVER_EXCHANGE_RATES: Record<SupportedCurrencyCode, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  KES: 129.5,
  TZS: 2620,
  UGX: 3710,
  ZAR: 18.2,
  NGN: 1580,
  EGP: 48.6,
  MAD: 9.85,
  AED: 3.67,
  INR: 84.1,
  THB: 34.4,
  JPY: 152.8,
  CNY: 7.22,
  IDR: 15750,
  SGD: 1.34,
  AUD: 1.53,
  NZD: 1.68,
  CAD: 1.39,
  BRL: 5.75,
  MXN: 19.9,
  TRY: 34.3,
  PEN: 3.76,
  ISK: 138.2,
};

export interface OwnerEarningsStoreData {
  entries: OwnerLedgerEntry[];
  payouts: OwnerPayoutHistoryRecord[];
  customSources: OwnerCustomRevenueSource[];
  notifications: OwnerFinancialNotification[];
  activityLog: OwnerActivityLogItem[];
  preferences: OwnerDashboardPreferences;
  videoAds: VideoPanelAdCampaign[];
  taxConfig: OwnerTaxReserveConfig;
  dailySummaryConfig: OwnerDailySummaryConfig;
  investorLinks: OwnerInvestorLinkRecord[];
  acknowledgedAnomalyIds: string[];
  lastForecast: OwnerAiForecastResult | null;
}

const DEFAULT_PREFS: OwnerDashboardPreferences = {
  visibleKpiIds: [
    'today',
    'week',
    'month',
    'year',
    'lifetime',
    'available',
    'pending',
    'withdrawable',
    'completed_payouts',
    'gross_vs_fees',
  ],
  showCharts: true,
  sectionOrder: [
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
  ],
  monthlyGoalUsd: 12000,
  yearlyGoalUsd: 140000,
  accentColor: 'teal',
  layoutDensity: 'comfortable',
  displayCurrency: 'USD',
  activeTimeframe: 'monthly',
  hideAmounts: false,
};

const DEFAULT_TAX_CONFIG: OwnerTaxReserveConfig = {
  enabled: true,
  taxRatePct: 20,
  reserveLabel: 'Business Income & Digital Tax Reserve',
  jurisdictionNote: 'Automated reserve on True Owner Net Profit for accountant filing',
  updatedAtMs: Date.now(),
};

const DEFAULT_DAILY_SUMMARY_CONFIG: OwnerDailySummaryConfig = {
  enabled: true,
  channel: 'email',
  sendHourLocal: 8,
  history: [],
};

export function computeGatewayFeeUsd(grossUsd: number, channel: OwnerPaymentChannel): number {
  if (grossUsd <= 0) return 0;
  if (channel === 'mpesa') return Number((grossUsd * 0.015).toFixed(2));
  if (channel === 'card') return Number((grossUsd * 0.029 + 0.3).toFixed(2));
  if (channel === 'paypal') return Number((grossUsd * 0.034 + 0.3).toFixed(2));
  if (channel === 'bank') return Number((grossUsd * 0.008).toFixed(2));
  return 0;
}

export function normalizeCurrencyCode(raw?: string): SupportedCurrencyCode {
  const upper = String(raw || 'USD').trim().toUpperCase() as SupportedCurrencyCode;
  return upper in SERVER_EXCHANGE_RATES ? upper : 'USD';
}

export function convertToUsd(originalAmount: number, originalCurrency: SupportedCurrencyCode): {
  usd: number;
  rate: number;
} {
  const rate = SERVER_EXCHANGE_RATES[originalCurrency] || 1;
  const usd = Number((originalAmount / rate).toFixed(2));
  return { usd, rate };
}

export function deriveEntryAllocations(entry: OwnerLedgerEntry): {
  grossCustomerVolumeUsd: number;
  partnerShareUsd: number;
  partnerShareHeldUsd: number;
  creatorShareUsd: number;
  communityFundUsd: number;
  gatewayFeeUsd: number;
  refundedUsd: number;
  trueOwnerNetProfitUsd: number;
} {
  if (entry.status === 'failed') {
    return {
      grossCustomerVolumeUsd: 0,
      partnerShareUsd: 0,
      partnerShareHeldUsd: 0,
      creatorShareUsd: 0,
      communityFundUsd: 0,
      gatewayFeeUsd: 0,
      refundedUsd: 0,
      trueOwnerNetProfitUsd: 0,
    };
  }
  if (entry.status === 'refunded') {
    const refundedAmt = Number((entry.refundedUsd || entry.grossUsd || 0).toFixed(2));
    return {
      grossCustomerVolumeUsd: refundedAmt,
      partnerShareUsd: 0,
      partnerShareHeldUsd: 0,
      creatorShareUsd: 0,
      communityFundUsd: 0,
      gatewayFeeUsd: 0,
      refundedUsd: refundedAmt,
      trueOwnerNetProfitUsd: 0,
    };
  }
  if (entry.status === 'pending') {
    return {
      grossCustomerVolumeUsd: 0,
      partnerShareUsd: 0,
      partnerShareHeldUsd: 0,
      creatorShareUsd: 0,
      communityFundUsd: 0,
      gatewayFeeUsd: 0,
      refundedUsd: 0,
      trueOwnerNetProfitUsd: 0,
    };
  }

  // Confirmed transaction: derive or use stored customer volume & splits
  const hasExplicitCustomerVol =
    typeof entry.grossCustomerVolumeUsd === 'number' &&
    Number.isFinite(entry.grossCustomerVolumeUsd) &&
    entry.grossCustomerVolumeUsd >= entry.grossUsd;

  let partnerShareUsd =
    typeof entry.partnerShareUsd === 'number' && Number.isFinite(entry.partnerShareUsd)
      ? Math.max(0, Number(entry.partnerShareUsd.toFixed(2)))
      : 0;

  let grossCustomerVolumeUsd = hasExplicitCustomerVol
    ? Number(entry.grossCustomerVolumeUsd!.toFixed(2))
    : entry.grossUsd;

  if (!hasExplicitCustomerVol && typeof entry.partnerShareUsd !== 'number') {
    if (entry.source === 'booking_commission' || entry.source === 'pay_in_chat_booking') {
      // Standard ~12% booking commission implies ~88% partner share of customer checkout
      partnerShareUsd = Number((entry.grossUsd * 4.5).toFixed(2));
      grossCustomerVolumeUsd = Number((entry.grossUsd + partnerShareUsd).toFixed(2));
    } else if (entry.source === 'market_sales_commission') {
      partnerShareUsd = Number((entry.grossUsd * 3.0).toFixed(2));
      grossCustomerVolumeUsd = Number((entry.grossUsd + partnerShareUsd).toFixed(2));
    } else if (entry.source === 'tip') {
      partnerShareUsd = Number((entry.grossUsd * 4.0).toFixed(2));
      grossCustomerVolumeUsd = Number((entry.grossUsd + partnerShareUsd).toFixed(2));
    }
  } else if (hasExplicitCustomerVol && typeof entry.partnerShareUsd !== 'number') {
    partnerShareUsd = Math.max(0, Number((grossCustomerVolumeUsd - entry.grossUsd).toFixed(2)));
  } else if (!hasExplicitCustomerVol && typeof entry.partnerShareUsd === 'number') {
    grossCustomerVolumeUsd = Number((entry.grossUsd + partnerShareUsd).toFixed(2));
  }

  const creatorShareUsd =
    typeof entry.creatorShareUsd === 'number' && Number.isFinite(entry.creatorShareUsd)
      ? Math.max(0, Number(entry.creatorShareUsd.toFixed(2)))
      : entry.source === 'booking_commission' ||
          entry.source === 'pay_in_chat_booking' ||
          entry.source === 'market_sales_commission'
        ? Number((entry.grossUsd * 0.04).toFixed(2))
        : 0;

  const communityFundUsd =
    typeof entry.communityFundUsd === 'number' && Number.isFinite(entry.communityFundUsd)
      ? Math.max(0, Number(entry.communityFundUsd.toFixed(2)))
      : Number((entry.grossUsd * 0.02).toFixed(2));

  const gatewayFeeUsd = Number((entry.gatewayFeeUsd || 0).toFixed(2));
  const isSettledToPartner =
    entry.partnerPayoutSettled === true || (partnerShareUsd > 0 && entry.payoutDue === false);
  const partnerShareHeldUsd = partnerShareUsd > 0 && !isSettledToPartner ? partnerShareUsd : 0;

  const trueOwnerNetProfitUsd = Number(
    Math.max(
      0,
      grossCustomerVolumeUsd -
        gatewayFeeUsd -
        partnerShareUsd -
        creatorShareUsd -
        communityFundUsd
    ).toFixed(2)
  );

  return {
    grossCustomerVolumeUsd,
    partnerShareUsd,
    partnerShareHeldUsd,
    creatorShareUsd,
    communityFundUsd,
    gatewayFeeUsd,
    refundedUsd: 0,
    trueOwnerNetProfitUsd,
  };
}

function buildInitialSeedStore(): OwnerEarningsStoreData {
  const now = Date.now();
  const h = 3600 * 1000;
  const d = 24 * h;

  const entries: OwnerLedgerEntry[] = [
    {
      id: 'oe-101',
      source: 'booking_commission',
      status: 'confirmed',
      paymentMethod: 'mpesa',
      paymentMethodDetail: 'M-Pesa Daraja',
      originalCurrency: 'KES',
      originalAmount: 48500,
      exchangeRateToUsd: 129.5,
      grossUsd: 374.52,
      grossCustomerVolumeUsd: 2060.0,
      partnerShareUsd: 1685.48,
      partnerPayoutSettled: false,
      creatorShareUsd: 14.98,
      communityFundUsd: 7.49,
      gatewayFeeUsd: 5.62,
      netUsd: 368.9,
      refundedUsd: 0,
      country: 'Kenya',
      city: 'Maasai Mara',
      partnerId: 'ptr-mara-camp',
      partnerName: 'Mara River Luxury Camp',
      memberUid: 'usr-traveler-1',
      memberName: 'Brian Otieno',
      referenceCode: 'VG-BK-8842',
      description: '3-Night Safari Lodge Commission (12%)',
      payoutDue: true,
      createdAtMs: now - 2 * h,
    },
    {
      id: 'oe-102',
      source: 'video_panel_ad',
      status: 'confirmed',
      paymentMethod: 'card',
      paymentMethodDetail: 'Visa Business',
      originalCurrency: 'USD',
      originalAmount: 420,
      exchangeRateToUsd: 1,
      grossUsd: 420,
      grossCustomerVolumeUsd: 420,
      partnerShareUsd: 0,
      creatorShareUsd: 0,
      communityFundUsd: 8.4,
      gatewayFeeUsd: 12.48,
      netUsd: 407.52,
      refundedUsd: 0,
      country: 'Kenya',
      city: 'Diani',
      partnerId: 'ptr-diani-reef',
      partnerName: 'Diani Oceanfront Villas',
      memberUid: 'ptr-diani-reef',
      memberName: 'Salma Bakari',
      referenceCode: 'VAD-40918',
      adCampaignId: 'vad-seed-1',
      description: 'Video Panel Paid Ad · 14-Day Reef Sunset Reel Campaign',
      createdAtMs: now - 5 * h,
    },
    {
      id: 'oe-103',
      source: 'pay_in_chat_booking',
      status: 'confirmed',
      paymentMethod: 'paypal',
      paymentMethodDetail: 'PayPal Checkout',
      originalCurrency: 'EUR',
      originalAmount: 580,
      exchangeRateToUsd: 0.92,
      grossUsd: 630.43,
      grossCustomerVolumeUsd: 3152.15,
      partnerShareUsd: 2521.72,
      partnerPayoutSettled: true,
      creatorShareUsd: 25.22,
      communityFundUsd: 12.61,
      gatewayFeeUsd: 21.73,
      netUsd: 608.7,
      refundedUsd: 0,
      country: 'France',
      city: 'Paris',
      partnerId: 'ptr-seine-concierge',
      partnerName: 'Maison Seine Concierge',
      memberUid: 'usr-traveler-2',
      memberName: 'Elena Moreau',
      referenceCode: 'PIC-77210',
      description: 'Pay-in-Chat Quote Settlement · Private Louvre & Bistro Tour',
      createdAtMs: now - 14 * h,
    },
    {
      id: 'oe-104',
      source: 'member_subscription',
      status: 'confirmed',
      paymentMethod: 'mpesa',
      paymentMethodDetail: 'M-Pesa STK',
      originalCurrency: 'KES',
      originalAmount: 19425,
      exchangeRateToUsd: 129.5,
      grossUsd: 150,
      grossCustomerVolumeUsd: 150,
      partnerShareUsd: 0,
      creatorShareUsd: 0,
      communityFundUsd: 3.0,
      gatewayFeeUsd: 2.25,
      netUsd: 147.75,
      refundedUsd: 0,
      country: 'Kenya',
      city: 'Nairobi',
      memberUid: 'usr-traveler-3',
      memberName: 'Faith Wambui',
      referenceCode: 'SUB-VIP-910',
      description: 'NaviaGlobal VIP Annual Pass',
      createdAtMs: now - 1 * d,
    },
    {
      id: 'oe-105',
      source: 'market_sales_commission',
      status: 'confirmed',
      paymentMethod: 'card',
      paymentMethodDetail: 'Mastercard',
      originalCurrency: 'GBP',
      originalAmount: 245,
      exchangeRateToUsd: 0.79,
      grossUsd: 310.13,
      grossCustomerVolumeUsd: 1240.52,
      partnerShareUsd: 930.39,
      partnerPayoutSettled: true,
      creatorShareUsd: 12.41,
      communityFundUsd: 6.2,
      gatewayFeeUsd: 9.29,
      netUsd: 300.84,
      refundedUsd: 0,
      country: 'United Kingdom',
      city: 'London',
      partnerId: 'ptr-nomad-gear',
      partnerName: 'Nomad eSIM & Gear Market',
      memberUid: 'usr-traveler-4',
      memberName: 'Oliver Grant',
      referenceCode: 'MKT-5519',
      description: 'Marketplace Commission · Global eSIM + Leather Passport Kit',
      createdAtMs: now - 2 * d,
    },
    {
      id: 'oe-106',
      source: 'featured_listing',
      status: 'confirmed',
      paymentMethod: 'paypal',
      paymentMethodDetail: 'PayPal Express',
      originalCurrency: 'AED',
      originalAmount: 734,
      exchangeRateToUsd: 3.67,
      grossUsd: 200,
      grossCustomerVolumeUsd: 200,
      partnerShareUsd: 0,
      creatorShareUsd: 0,
      communityFundUsd: 4.0,
      gatewayFeeUsd: 7.1,
      netUsd: 192.9,
      refundedUsd: 0,
      country: 'United Arab Emirates',
      city: 'Dubai',
      partnerId: 'ptr-desert-falcon',
      partnerName: 'Dubai Dunes Horizon Club',
      memberUid: 'ptr-desert-falcon',
      memberName: 'Tariq Al-Mansoor',
      referenceCode: 'FLT-BOOST-88',
      description: 'Featured Listing Placement · 30 Days Homepage Pin',
      createdAtMs: now - 4 * d,
    },
    {
      id: 'oe-107',
      source: 'tip',
      status: 'confirmed',
      paymentMethod: 'mpesa',
      paymentMethodDetail: 'M-Pesa Direct',
      originalCurrency: 'KES',
      originalAmount: 6475,
      exchangeRateToUsd: 129.5,
      grossUsd: 50,
      grossCustomerVolumeUsd: 250,
      partnerShareUsd: 200,
      partnerPayoutSettled: true,
      creatorShareUsd: 0,
      communityFundUsd: 1.0,
      gatewayFeeUsd: 0.75,
      netUsd: 49.25,
      refundedUsd: 0,
      country: 'Tanzania',
      city: 'Zanzibar',
      partnerId: 'ptr-stone-guide',
      partnerName: 'Juma Stone Town Guides',
      memberUid: 'usr-traveler-5',
      memberName: 'Chloe Bennett',
      referenceCode: 'TIP-2041',
      description: 'Guide Gratuity Pool & Handling Share',
      createdAtMs: now - 6 * d,
    },
    {
      id: 'oe-108',
      source: 'booking_commission',
      status: 'confirmed',
      paymentMethod: 'card',
      paymentMethodDetail: 'Visa Corporate',
      originalCurrency: 'JPY',
      originalAmount: 366720,
      exchangeRateToUsd: 152.8,
      grossUsd: 2400,
      grossCustomerVolumeUsd: 12000,
      partnerShareUsd: 9600,
      partnerPayoutSettled: false,
      creatorShareUsd: 96.0,
      communityFundUsd: 48.0,
      gatewayFeeUsd: 69.9,
      netUsd: 2330.1,
      refundedUsd: 0,
      country: 'Japan',
      city: 'Kyoto',
      partnerId: 'ptr-kyoto-ryokan',
      partnerName: 'Arashiyama Heritage Ryokan',
      memberUid: 'usr-traveler-6',
      memberName: 'Kenji Sato',
      referenceCode: 'VG-BK-9901',
      description: 'Private Group Ryokan Charter Commission',
      isUnusual: true,
      unusualReason: 'Single commission above $1,800 anomaly threshold',
      payoutDue: true,
      createdAtMs: now - 11 * d,
    },
    {
      id: 'oe-109',
      source: 'custom_other',
      customStreamName: 'Airport Lounge B2B Retainer',
      status: 'confirmed',
      paymentMethod: 'bank',
      paymentMethodDetail: 'SWIFT Wire',
      originalCurrency: 'USD',
      originalAmount: 950,
      exchangeRateToUsd: 1,
      grossUsd: 950,
      grossCustomerVolumeUsd: 950,
      partnerShareUsd: 0,
      creatorShareUsd: 0,
      communityFundUsd: 19.0,
      gatewayFeeUsd: 7.6,
      netUsd: 942.4,
      refundedUsd: 0,
      country: 'United States',
      city: 'New York',
      partnerId: 'ptr-jfk-lounge',
      partnerName: 'Skyline Lounge Partners',
      memberUid: 'ptr-jfk-lounge',
      memberName: 'Skyline Corp',
      referenceCode: 'RET-2026-11',
      description: 'Monthly Lounge Affiliate Retainer',
      createdAtMs: now - 19 * d,
    },
    {
      id: 'oe-110',
      source: 'booking_commission',
      status: 'pending',
      paymentMethod: 'paypal',
      paymentMethodDetail: 'PayPal Hold',
      originalCurrency: 'USD',
      originalAmount: 340,
      exchangeRateToUsd: 1,
      grossUsd: 340,
      gatewayFeeUsd: 11.86,
      netUsd: 328.14,
      refundedUsd: 0,
      country: 'South Africa',
      city: 'Cape Town',
      partnerId: 'ptr-table-bay',
      partnerName: 'Cape Peninsula Helitours',
      memberUid: 'usr-traveler-7',
      memberName: 'Liam Nkosi',
      referenceCode: 'VG-PND-312',
      description: 'Escrow Awaiting Check-In Release (Held — not in spendable earnings)',
      createdAtMs: now - 3 * h,
    },
    {
      id: 'oe-111',
      source: 'video_panel_ad',
      status: 'failed',
      paymentMethod: 'card',
      paymentMethodDetail: 'Visa',
      originalCurrency: 'USD',
      originalAmount: 180,
      exchangeRateToUsd: 1,
      grossUsd: 180,
      gatewayFeeUsd: 0,
      netUsd: 0,
      refundedUsd: 0,
      country: 'Spain',
      city: 'Barcelona',
      partnerId: 'ptr-bcn-tapas',
      partnerName: 'Barcelona Night Tapas',
      memberUid: 'ptr-bcn-tapas',
      memberName: 'Mateo Ruiz',
      referenceCode: 'VAD-FAIL-09',
      description: 'Video Panel Campaign Card Authorization Declined (Attempt 1)',
      createdAtMs: now - 8 * h,
    },
    {
      id: 'oe-115',
      source: 'video_panel_ad',
      status: 'failed',
      paymentMethod: 'card',
      paymentMethodDetail: 'Visa',
      originalCurrency: 'USD',
      originalAmount: 180,
      exchangeRateToUsd: 1,
      grossUsd: 180,
      gatewayFeeUsd: 0,
      netUsd: 0,
      refundedUsd: 0,
      country: 'Spain',
      city: 'Barcelona',
      partnerId: 'ptr-bcn-tapas',
      partnerName: 'Barcelona Night Tapas',
      memberUid: 'ptr-bcn-tapas',
      memberName: 'Mateo Ruiz',
      referenceCode: 'VAD-FAIL-10',
      description: 'Video Panel Campaign Card Authorization Declined (Attempt 2)',
      isUnusual: true,
      unusualReason: 'Repeated failed card authorizations from same account within 24h',
      createdAtMs: now - 7 * h,
    },
    {
      id: 'oe-112',
      source: 'pay_in_chat_booking',
      status: 'refunded',
      paymentMethod: 'mpesa',
      paymentMethodDetail: 'M-Pesa Reversal',
      originalCurrency: 'KES',
      originalAmount: 15540,
      exchangeRateToUsd: 129.5,
      grossUsd: 120,
      gatewayFeeUsd: 0,
      netUsd: 0,
      refundedUsd: 120,
      country: 'Kenya',
      city: 'Mombasa',
      partnerId: 'ptr-mombasa-dhow',
      partnerName: 'Old Town Dhow Charters',
      memberUid: 'usr-traveler-8',
      memberName: 'Grace Muthoni',
      referenceCode: 'PIC-REF-441',
      description: 'Weather Cancellation Full Refund Issued to Traveler',
      createdAtMs: now - 3 * d,
    },
    {
      id: 'oe-116',
      source: 'booking_commission',
      status: 'refunded',
      paymentMethod: 'mpesa',
      paymentMethodDetail: 'M-Pesa Reversal',
      originalCurrency: 'KES',
      originalAmount: 12302,
      exchangeRateToUsd: 129.5,
      grossUsd: 95,
      gatewayFeeUsd: 0,
      netUsd: 0,
      refundedUsd: 95,
      country: 'Kenya',
      city: 'Mombasa',
      partnerId: 'ptr-mombasa-dhow',
      partnerName: 'Old Town Dhow Charters',
      memberUid: 'usr-traveler-8',
      memberName: 'Grace Muthoni',
      referenceCode: 'VG-REF-442',
      description: 'Second Schedule Change Refund Requested by Traveler Account',
      isUnusual: true,
      unusualReason: 'Multiple refunds issued to the same traveler account',
      createdAtMs: now - 2 * d,
    },
    {
      id: 'oe-113',
      source: 'member_subscription',
      status: 'confirmed',
      paymentMethod: 'card',
      paymentMethodDetail: 'Apple Pay / Visa',
      originalCurrency: 'USD',
      originalAmount: 290,
      exchangeRateToUsd: 1,
      grossUsd: 290,
      grossCustomerVolumeUsd: 290,
      partnerShareUsd: 0,
      creatorShareUsd: 0,
      communityFundUsd: 5.8,
      gatewayFeeUsd: 8.71,
      netUsd: 281.29,
      refundedUsd: 0,
      country: 'United States',
      city: 'Los Angeles',
      memberUid: 'usr-traveler-9',
      memberName: 'Maya Lin',
      referenceCode: 'SUB-Q1-822',
      description: 'NaviaGlobal Plus Annual Memberships Batch',
      createdAtMs: now - 45 * d,
    },
    {
      id: 'oe-114',
      source: 'video_panel_ad',
      status: 'confirmed',
      paymentMethod: 'mpesa',
      paymentMethodDetail: 'M-Pesa Till',
      originalCurrency: 'KES',
      originalAmount: 33670,
      exchangeRateToUsd: 129.5,
      grossUsd: 260,
      grossCustomerVolumeUsd: 260,
      partnerShareUsd: 0,
      creatorShareUsd: 0,
      communityFundUsd: 5.2,
      gatewayFeeUsd: 3.9,
      netUsd: 256.1,
      refundedUsd: 0,
      country: 'Kenya',
      city: 'Maasai Mara',
      partnerId: 'ptr-mara-camp',
      partnerName: 'Mara River Luxury Camp',
      memberUid: 'ptr-mara-camp',
      memberName: 'Mara River Luxury Camp',
      referenceCode: 'VAD-30114',
      adCampaignId: 'vad-seed-2',
      description: 'Video Panel Paid Ad · 10-Day Dawn Migration Balloon & River Camp',
      createdAtMs: now - 3 * d,
    },
  ];

  const payouts: OwnerPayoutHistoryRecord[] = [
    {
      id: 'po-201',
      channel: 'mpesa',
      destination: 'Private M-Pesa Settlement Account',
      amountUsd: 1200,
      originalCurrency: 'KES',
      originalAmount: Math.round(1200 * 129.5),
      feeUsd: 4.5,
      netSettledUsd: 1195.5,
      status: 'completed',
      receiptCode: 'MPESA-STL-88412',
      createdAtMs: now - 5 * d,
    },
    {
      id: 'po-202',
      channel: 'paypal',
      destination: 'Private PayPal Settlement Account',
      amountUsd: 850,
      originalCurrency: 'USD',
      originalAmount: 850,
      feeUsd: 0,
      netSettledUsd: 850,
      status: 'completed',
      receiptCode: 'PPL-STL-44201',
      createdAtMs: now - 14 * d,
    },
  ];

  const customSources: OwnerCustomRevenueSource[] = [
    {
      id: 'cs-lounge-retainer',
      label: 'Airport Lounge B2B Retainer',
      description: 'Fixed monthly partner retainers for global priority airport lounges',
      createdAtMs: now - 20 * d,
    },
  ];

  const videoAds: VideoPanelAdCampaign[] = [
    {
      id: 'vad-seed-1',
      partnerUid: 'ptr-diani-reef',
      partnerName: 'Diani Oceanfront Villas',
      title: 'Diani Reef Sunset Dhow & Coral Villas',
      caption: 'Sponsored · Private oceanfront villas with reef snorkeling & solar transfers from Ukunda Airstrip.',
      city: 'Diani',
      country: 'Kenya',
      category: 'beaches',
      ctaLabel: 'Book Reef Villa ($185/nt)',
      offerPriceUsd: 185,
      budgetUsd: 420,
      durationDays: 14,
      paymentMethod: 'card',
      originalCurrency: 'USD',
      originalAmount: 420,
      status: 'active',
      impressions: 18420,
      clicks: 912,
      videoPosterPreset: 'coast',
      videoClipDurationSec: 18,
      autoPlayMuted: true,
      scheduledStartAtMs: now - 5 * h,
      scheduledEndAtMs: now + 14 * d,
      receiptCode: 'VAD-40918',
      createdAtMs: now - 5 * h,
      expiresAtMs: now + 14 * d,
    },
    {
      id: 'vad-seed-2',
      partnerUid: 'ptr-mara-camp',
      partnerName: 'Mara River Luxury Camp',
      title: 'Dawn Migration Balloon & River Camp',
      caption: 'Sponsored · Watch sunrise over the Mara plains with certified naturalist guides and private bush breakfast.',
      city: 'Maasai Mara',
      country: 'Kenya',
      category: 'wildlife',
      ctaLabel: 'Reserve Safari Slot',
      offerPriceUsd: 390,
      budgetUsd: 260,
      durationDays: 10,
      paymentMethod: 'mpesa',
      originalCurrency: 'KES',
      originalAmount: 33670,
      status: 'active',
      impressions: 11250,
      clicks: 640,
      videoPosterPreset: 'safari',
      videoClipDurationSec: 22,
      autoPlayMuted: true,
      scheduledStartAtMs: now - 3 * d,
      scheduledEndAtMs: now + 7 * d,
      receiptCode: 'VAD-30114',
      createdAtMs: now - 3 * d,
      expiresAtMs: now + 7 * d,
    },
  ];

  const notifications: OwnerFinancialNotification[] = [
    {
      id: 'onf-1',
      triggerType: 'ad_payment_received',
      severity: 'info',
      title: 'New Video Panel Ad Payment Received',
      message: 'Diani Oceanfront Villas paid $420.00 USD via Visa Business for a 14-day Video Panel campaign.',
      amountUsd: 407.52,
      originalCurrency: 'USD',
      originalAmount: 420,
      relatedTransactionId: 'oe-102',
      read: false,
      createdAtMs: now - 5 * h,
    },
    {
      id: 'onf-2',
      triggerType: 'payment_failed',
      severity: 'critical',
      title: 'Repeated Failed Payments · Barcelona Night Tapas',
      message: 'Mateo Ruiz had 2 declined Visa card attempts totaling $360.00 USD within 24h. Excluded from confirmed earnings.',
      amountUsd: 360,
      originalCurrency: 'USD',
      originalAmount: 360,
      relatedTransactionId: 'oe-115',
      read: false,
      createdAtMs: now - 7 * h,
    },
    {
      id: 'onf-3',
      triggerType: 'partner_payout_due',
      severity: 'warning',
      title: 'Partner Payouts Held & Waiting for Release',
      message: '2 verified partner bookings (Mara River Luxury Camp, Arashiyama Heritage Ryokan) have $11,285.48 held waiting to be paid to partners.',
      amountUsd: 11285.48,
      originalCurrency: 'USD',
      originalAmount: 11285.48,
      relatedTransactionId: 'oe-101',
      read: false,
      createdAtMs: now - 2 * h,
    },
    {
      id: 'onf-4',
      triggerType: 'refund_processed',
      severity: 'warning',
      title: 'Multiple Refunds From One Account · Grace Muthoni',
      message: '2 refunds totaling $215.00 USD issued to Grace Muthoni within 3 days.',
      amountUsd: 215,
      originalCurrency: 'KES',
      originalAmount: 27842,
      relatedTransactionId: 'oe-116',
      read: false,
      createdAtMs: now - 2 * d,
    },
    {
      id: 'onf-5',
      triggerType: 'withdrawal_completed',
      severity: 'info',
      title: 'Owner Withdrawal Completed · M-Pesa',
      message: 'Settled $1,200.00 USD (KSh 155,400) to Private M-Pesa Settlement Account (Ref: MPESA-STL-88412).',
      amountUsd: 1195.5,
      originalCurrency: 'KES',
      originalAmount: 155400,
      read: true,
      createdAtMs: now - 5 * d,
    },
    {
      id: 'onf-6',
      triggerType: 'unusual_transaction',
      severity: 'warning',
      title: 'Sudden Revenue Spike · Kyoto Ryokan Charter',
      message: 'Kyoto Ryokan Charter commission (¥366,720 JPY / $2,400.00 USD) exceeded your $1,800 single-entry spike alert rule.',
      amountUsd: 2330.1,
      originalCurrency: 'JPY',
      originalAmount: 366720,
      relatedTransactionId: 'oe-108',
      read: false,
      createdAtMs: now - 11 * d,
    },
  ];

  const activityLog: OwnerActivityLogItem[] = [
    {
      id: 'act-seed-1',
      category: 'security_event',
      action: 'Owner Financial Vault Initialized',
      detail: 'Private earnings vault created with zero extra admins and server-only payout storage.',
      actorEmail: 'owner-session',
      severity: 'info',
      createdAtMs: now - 20 * d,
    },
  ];

  return {
    entries,
    payouts,
    customSources,
    notifications,
    activityLog,
    preferences: DEFAULT_PREFS,
    videoAds,
    taxConfig: { ...DEFAULT_TAX_CONFIG, updatedAtMs: now },
    dailySummaryConfig: { ...DEFAULT_DAILY_SUMMARY_CONFIG },
    investorLinks: [],
    acknowledgedAnomalyIds: [],
    lastForecast: null,
  };
}

export class OwnerEarningsStoreManager {
  private readonly filePath: string;

  constructor(dataDir: string) {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    this.filePath = path.join(dataDir, 'voya-owner-earnings.json');
  }

  read(): OwnerEarningsStoreData {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<OwnerEarningsStoreData>;
        if (Array.isArray(parsed.entries)) {
          const mergedSectionOrder = Array.isArray(parsed.preferences?.sectionOrder)
            ? [...parsed.preferences.sectionOrder]
            : [...DEFAULT_PREFS.sectionOrder];
          const requiredSections: Array<OwnerDashboardPreferences['sectionOrder'][number]> = [
            'net_profit_tax',
            'unusual_alerts',
            'ai_forecast',
            'owner_comms_investor',
            'video_ads',
            'activity_log',
          ];
          let migrated = false;
          for (const sec of requiredSections) {
            if (!mergedSectionOrder.includes(sec)) {
              if (sec === 'net_profit_tax') {
                const idx = mergedSectionOrder.indexOf('overview');
                mergedSectionOrder.splice(idx >= 0 ? idx + 1 : 0, 0, sec);
              } else if (sec === 'unusual_alerts' || sec === 'ai_forecast' || sec === 'owner_comms_investor') {
                const idx = mergedSectionOrder.indexOf('sources');
                mergedSectionOrder.splice(idx >= 0 ? idx : mergedSectionOrder.length, 0, sec);
              } else {
                mergedSectionOrder.push(sec);
              }
              migrated = true;
            }
          }

          const data: OwnerEarningsStoreData = {
            entries: parsed.entries,
            payouts: Array.isArray(parsed.payouts) ? parsed.payouts : [],
            customSources: Array.isArray(parsed.customSources) ? parsed.customSources : [],
            notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
            activityLog: Array.isArray(parsed.activityLog) ? parsed.activityLog : [],
            preferences: {
              ...DEFAULT_PREFS,
              ...(parsed.preferences || {}),
              sectionOrder: mergedSectionOrder,
            },
            videoAds: Array.isArray(parsed.videoAds) ? parsed.videoAds : [],
            taxConfig: {
              ...DEFAULT_TAX_CONFIG,
              ...(parsed.taxConfig || {}),
            },
            dailySummaryConfig: {
              ...DEFAULT_DAILY_SUMMARY_CONFIG,
              ...(parsed.dailySummaryConfig || {}),
              history: Array.isArray(parsed.dailySummaryConfig?.history)
                ? parsed.dailySummaryConfig.history
                : [],
            },
            investorLinks: Array.isArray(parsed.investorLinks) ? parsed.investorLinks : [],
            acknowledgedAnomalyIds: Array.isArray(parsed.acknowledgedAnomalyIds)
              ? parsed.acknowledgedAnomalyIds
              : [],
            lastForecast: parsed.lastForecast || null,
          };

          const seedData = buildInitialSeedStore();
          // Ensure seed anomaly demonstration entries exist if migrating an older store
          for (const extraId of ['oe-114', 'oe-115', 'oe-116']) {
            if (!data.entries.some((e) => e.id === extraId)) {
              const found = seedData.entries.find((e) => e.id === extraId);
              if (found) {
                data.entries.push(found);
                migrated = true;
              }
            }
          }
          // Scrub any legacy phone literals from old seed notifications
          for (const n of data.notifications) {
            if (n.message && n.message.includes('+254 712 000 001')) {
              n.message = n.message.replace('+254 712 000 001', 'Private M-Pesa Settlement Account');
              migrated = true;
            }
          }
          for (const ad of data.videoAds) {
            if (typeof ad.autoPlayMuted !== 'boolean') {
              ad.autoPlayMuted = true;
              migrated = true;
            }
            if (typeof ad.scheduledStartAtMs !== 'number') {
              ad.scheduledStartAtMs = ad.createdAtMs;
              migrated = true;
            }
            if (typeof ad.scheduledEndAtMs !== 'number') {
              ad.scheduledEndAtMs = ad.expiresAtMs;
              migrated = true;
            }
          }
          if (migrated) {
            this.write(data);
          }
          return data;
        }
      }
    } catch {
      // Fallback to initial store seed if corrupted
    }
    const seed = buildInitialSeedStore();
    this.write(seed);
    return seed;
  }

  write(data: OwnerEarningsStoreData): void {
    fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2), 'utf8');
  }

  recordActivity(input: {
    category: OwnerActivityCategory;
    action: string;
    detail: string;
    actorEmail: string;
    deviceLabel?: string;
    ipMasked?: string;
    severity?: 'info' | 'warning' | 'critical';
    dedupeWindowMs?: number;
  }): OwnerActivityLogItem | null {
    const store = this.read();
    const now = Date.now();
    const dedupeMs = input.dedupeWindowMs ?? (input.category === 'earnings_opened' ? 5000 : 0);
    if (dedupeMs > 0) {
      const recent = store.activityLog.find(
        (item) =>
          item.category === input.category &&
          item.actorEmail === input.actorEmail &&
          now - item.createdAtMs < dedupeMs
      );
      if (recent) return null;
    }

    const item: OwnerActivityLogItem = {
      id: `act-${now}-${crypto.randomInt(1000, 9999)}`,
      category: input.category,
      action: String(input.action || 'Activity').slice(0, 120),
      detail: String(input.detail || '').slice(0, 300),
      actorEmail: String(input.actorEmail || 'owner').slice(0, 140),
      deviceLabel: input.deviceLabel ? String(input.deviceLabel).slice(0, 80) : undefined,
      ipMasked: input.ipMasked ? String(input.ipMasked).slice(0, 64) : undefined,
      severity: input.severity || 'info',
      createdAtMs: now,
    };

    store.activityLog.unshift(item);
    if (store.activityLog.length > 500) {
      store.activityLog = store.activityLog.slice(0, 500);
    }
    this.write(store);
    return item;
  }

  pushNotification(
    store: OwnerEarningsStoreData,
    notif: Omit<OwnerFinancialNotification, 'id' | 'read' | 'createdAtMs'>
  ): OwnerFinancialNotification {
    const created: OwnerFinancialNotification = {
      id: `onf-${Date.now()}-${crypto.randomInt(100, 999)}`,
      read: false,
      createdAtMs: Date.now(),
      ...notif,
    };
    store.notifications.unshift(created);
    if (store.notifications.length > 200) {
      store.notifications = store.notifications.slice(0, 200);
    }
    return created;
  }

  analyzeUnusualActivity(store: OwnerEarningsStoreData): OwnerUnusualAlertItem[] {
    const alerts: OwnerUnusualAlertItem[] = [];
    const ackSet = new Set(store.acknowledgedAnomalyIds || []);
    const now = Date.now();

    // 1. Sudden spike detection (single large entry >= $1,800 or 24h volume >= 2.5x daily avg)
    const confirmedEntries = store.entries.filter((e) => e.status === 'confirmed');
    const last14dConfirmed = confirmedEntries.filter((e) => e.createdAtMs >= now - 14 * 24 * 3600 * 1000);
    const trailingDailyAvg =
      last14dConfirmed.reduce((acc, e) => acc + e.grossUsd, 0) / Math.max(1, 14);
    const last24hConfirmed = confirmedEntries.filter((e) => e.createdAtMs >= now - 24 * 3600 * 1000);
    const last24hGross = last24hConfirmed.reduce((acc, e) => acc + e.grossUsd, 0);

    for (const e of confirmedEntries) {
      if (e.grossUsd >= 1800) {
        const id = `anom-spike-entry-${e.id}`;
        alerts.push({
          id,
          kind: 'revenue_spike',
          severity: 'warning',
          title: `Sudden High-Value Spike · ${e.referenceCode}`,
          detail: `Single entry of $${e.grossUsd.toFixed(2)} USD from ${e.partnerName || e.memberName || e.city} exceeded the $1,800 spike threshold.`,
          accountLabel: e.partnerName || e.memberName || e.city,
          count: 1,
          exposureUsd: Number(e.grossUsd.toFixed(2)),
          acknowledged: ackSet.has(id),
          createdAtMs: e.createdAtMs,
        });
      }
    }

    if (trailingDailyAvg > 0 && last24hGross > trailingDailyAvg * 2.5 && last24hGross > 900) {
      const id = `anom-spike-24h-${new Date().toISOString().slice(0, 10)}`;
      alerts.push({
        id,
        kind: 'revenue_spike',
        severity: 'warning',
        title: '24-Hour Revenue Volume Spike Detected',
        detail: `Last 24h platform volume ($${last24hGross.toFixed(2)}) is ${(last24hGross / trailingDailyAvg).toFixed(1)}× higher than your 14-day daily average ($${trailingDailyAvg.toFixed(2)}).`,
        accountLabel: '24h Platform Volume',
        count: last24hConfirmed.length,
        exposureUsd: Number(last24hGross.toFixed(2)),
        acknowledged: ackSet.has(id),
        createdAtMs: now,
      });
    }

    // 2. Many refunds from one account (>= 2 refunds in 30 days)
    const refundBuckets = new Map<
      string,
      { label: string; count: number; totalUsd: number; latestMs: number }
    >();
    for (const e of store.entries) {
      if (e.status !== 'refunded') continue;
      if (e.createdAtMs < now - 30 * 24 * 3600 * 1000) continue;
      const key = (e.memberUid || e.memberName || e.partnerName || 'unknown').toLowerCase();
      const label = e.memberName || e.partnerName || e.memberUid || 'Traveler Account';
      const bucket = refundBuckets.get(key) || { label, count: 0, totalUsd: 0, latestMs: 0 };
      bucket.count += 1;
      bucket.totalUsd += e.refundedUsd || e.grossUsd;
      bucket.latestMs = Math.max(bucket.latestMs, e.createdAtMs);
      refundBuckets.set(key, bucket);
    }
    for (const [key, b] of refundBuckets.entries()) {
      if (b.count >= 2) {
        const id = `anom-refund-${key}`;
        alerts.push({
          id,
          kind: 'multi_refund_account',
          severity: 'critical',
          title: `Many Refunds From One Account · ${b.label}`,
          detail: `${b.count} refunded transactions totaling $${b.totalUsd.toFixed(2)} USD in the past 30 days from ${b.label}.`,
          accountLabel: b.label,
          count: b.count,
          exposureUsd: Number(b.totalUsd.toFixed(2)),
          acknowledged: ackSet.has(id),
          createdAtMs: b.latestMs,
        });
      }
    }

    // 3. Repeated failed payments (>= 2 failed payments from one account or partner within 7 days)
    const failBuckets = new Map<
      string,
      { label: string; count: number; totalUsd: number; latestMs: number }
    >();
    for (const e of store.entries) {
      if (e.status !== 'failed') continue;
      if (e.createdAtMs < now - 7 * 24 * 3600 * 1000) continue;
      const key = (e.memberUid || e.memberName || e.partnerName || e.paymentMethod || 'unknown').toLowerCase();
      const label = e.memberName || e.partnerName || e.paymentMethod.toUpperCase();
      const bucket = failBuckets.get(key) || { label, count: 0, totalUsd: 0, latestMs: 0 };
      bucket.count += 1;
      bucket.totalUsd += e.grossUsd;
      bucket.latestMs = Math.max(bucket.latestMs, e.createdAtMs);
      failBuckets.set(key, bucket);
    }
    for (const [key, b] of failBuckets.entries()) {
      if (b.count >= 2) {
        const id = `anom-failed-${key}`;
        alerts.push({
          id,
          kind: 'repeated_failed_payments',
          severity: 'critical',
          title: `Repeated Failed Payments · ${b.label}`,
          detail: `${b.count} consecutive/repeated failed payment attempts totaling $${b.totalUsd.toFixed(2)} USD from ${b.label}.`,
          accountLabel: b.label,
          count: b.count,
          exposureUsd: Number(b.totalUsd.toFixed(2)),
          acknowledged: ackSet.has(id),
          createdAtMs: b.latestMs,
        });
      }
    }

    return alerts.sort((a, b) => Number(a.acknowledged) - Number(b.acknowledged) || b.createdAtMs - a.createdAtMs);
  }

  acknowledgeAnomaly(anomalyId: string): OwnerUnusualAlertItem[] {
    const store = this.read();
    if (!store.acknowledgedAnomalyIds.includes(anomalyId)) {
      store.acknowledgedAnomalyIds.push(anomalyId);
      if (store.acknowledgedAnomalyIds.length > 200) {
        store.acknowledgedAnomalyIds = store.acknowledgedAnomalyIds.slice(-200);
      }
      this.write(store);
    }
    return this.analyzeUnusualActivity(store);
  }

  recordTransaction(input: {
    source: OwnerRevenueSourceKey;
    customStreamName?: string;
    status: OwnerLedgerStatus;
    paymentMethod: OwnerPaymentChannel;
    paymentMethodDetail?: string;
    originalCurrency?: string;
    originalAmount: number;
    grossCustomerVolumeUsd?: number;
    partnerShareUsd?: number;
    creatorShareUsd?: number;
    communityFundUsd?: number;
    country: string;
    city: string;
    partnerId?: string;
    partnerName?: string;
    memberUid?: string;
    memberName?: string;
    referenceCode?: string;
    adCampaignId?: string;
    description: string;
    payoutDue?: boolean;
    notifyAdPayment?: boolean;
  }): { entry: OwnerLedgerEntry; newNotifications: OwnerFinancialNotification[] } {
    const store = this.read();
    const cur = normalizeCurrencyCode(input.originalCurrency);
    const origAmt = Number(Math.max(0.01, Number(input.originalAmount || 0)).toFixed(2));
    const { usd: grossUsd, rate } = convertToUsd(origAmt, cur);
    const status: OwnerLedgerStatus = input.status || 'confirmed';

    const gatewayFeeUsd =
      status === 'failed' || status === 'refunded'
        ? 0
        : computeGatewayFeeUsd(grossUsd, input.paymentMethod);
    const netUsd =
      status === 'confirmed' || status === 'pending'
        ? Number(Math.max(0, grossUsd - gatewayFeeUsd).toFixed(2))
        : 0;
    const refundedUsd = status === 'refunded' ? grossUsd : 0;

    // Unusual transaction detector
    const recentSameMember = store.entries.some(
      (e) =>
        e.memberUid &&
        input.memberUid &&
        e.memberUid === input.memberUid &&
        Date.now() - e.createdAtMs < 10 * 60 * 1000 &&
        Math.abs(e.grossUsd - grossUsd) < 0.5
    );
    const recentRefundsSameMember =
      status === 'refunded' &&
      store.entries.filter(
        (e) =>
          e.status === 'refunded' &&
          ((input.memberUid && e.memberUid === input.memberUid) ||
            (input.memberName && e.memberName?.toLowerCase() === input.memberName.toLowerCase()))
      ).length >= 1;
    const recentFailsSameMember =
      status === 'failed' &&
      store.entries.filter(
        (e) =>
          e.status === 'failed' &&
          ((input.memberUid && e.memberUid === input.memberUid) ||
            (input.memberName && e.memberName?.toLowerCase() === input.memberName.toLowerCase()))
      ).length >= 1;

    const isUnusual =
      grossUsd >= 1800 || recentSameMember || recentRefundsSameMember || recentFailsSameMember;
    const unusualReason =
      recentRefundsSameMember
        ? 'Multiple refunds issued to same account'
        : recentFailsSameMember
          ? 'Repeated failed payment attempts from same account'
          : grossUsd >= 1800
            ? 'Single transaction >= $1,800 USD spike threshold'
            : recentSameMember
              ? 'Duplicate-value transaction within 10 minutes'
              : undefined;

    const baseEntry: OwnerLedgerEntry = {
      id: `oe-${Date.now()}-${crypto.randomInt(100, 999)}`,
      source: input.source,
      customStreamName: input.customStreamName?.slice(0, 80),
      status,
      paymentMethod: input.paymentMethod,
      paymentMethodDetail: input.paymentMethodDetail?.slice(0, 60),
      originalCurrency: cur,
      originalAmount: origAmt,
      exchangeRateToUsd: rate,
      grossUsd,
      grossCustomerVolumeUsd:
        typeof input.grossCustomerVolumeUsd === 'number'
          ? Number(input.grossCustomerVolumeUsd.toFixed(2))
          : undefined,
      gatewayFeeUsd,
      netUsd,
      refundedUsd,
      partnerShareUsd:
        typeof input.partnerShareUsd === 'number'
          ? Number(input.partnerShareUsd.toFixed(2))
          : undefined,
      partnerPayoutSettled: input.payoutDue ? false : true,
      creatorShareUsd:
        typeof input.creatorShareUsd === 'number'
          ? Number(input.creatorShareUsd.toFixed(2))
          : undefined,
      communityFundUsd:
        typeof input.communityFundUsd === 'number'
          ? Number(input.communityFundUsd.toFixed(2))
          : undefined,
      country: String(input.country || 'Kenya').slice(0, 80),
      city: String(input.city || 'Nairobi').slice(0, 80),
      partnerId: input.partnerId?.slice(0, 120),
      partnerName: input.partnerName?.slice(0, 120),
      memberUid: input.memberUid?.slice(0, 120),
      memberName: input.memberName?.slice(0, 120),
      referenceCode: String(input.referenceCode || `VG-${Date.now().toString().slice(-6)}`).slice(0, 64),
      adCampaignId: input.adCampaignId?.slice(0, 128),
      description: String(input.description || 'Platform Revenue Event').slice(0, 220),
      payoutDue: Boolean(input.payoutDue),
      isUnusual,
      unusualReason,
      createdAtMs: Date.now(),
    };

    const alloc = deriveEntryAllocations(baseEntry);
    baseEntry.grossCustomerVolumeUsd = alloc.grossCustomerVolumeUsd;
    baseEntry.partnerShareUsd = alloc.partnerShareUsd;
    baseEntry.creatorShareUsd = alloc.creatorShareUsd;
    baseEntry.communityFundUsd = alloc.communityFundUsd;

    store.entries.unshift(baseEntry);
    const newNotifications: OwnerFinancialNotification[] = [];

    if (status === 'failed') {
      newNotifications.push(
        this.pushNotification(store, {
          triggerType: 'payment_failed',
          severity: 'critical',
          title: `${recentFailsSameMember ? 'Repeated ' : ''}Payment Failed · ${baseEntry.referenceCode}`,
          message: `${baseEntry.partnerName || baseEntry.memberName || 'Transaction'} (${origAmt.toLocaleString()} ${cur} / $${grossUsd.toFixed(2)}) failed via ${baseEntry.paymentMethod.toUpperCase()}. Excluded from confirmed earnings.`,
          amountUsd: grossUsd,
          originalCurrency: cur,
          originalAmount: origAmt,
          relatedTransactionId: baseEntry.id,
        })
      );
    }

    if (status === 'refunded') {
      newNotifications.push(
        this.pushNotification(store, {
          triggerType: 'refund_processed',
          severity: recentRefundsSameMember ? 'critical' : 'warning',
          title: `${recentRefundsSameMember ? 'Multiple Refunds Alert · ' : 'Refund Processed · '}${baseEntry.referenceCode}`,
          message: `Refunded ${origAmt.toLocaleString()} ${cur} ($${grossUsd.toFixed(2)}) for ${baseEntry.description}.`,
          amountUsd: grossUsd,
          originalCurrency: cur,
          originalAmount: origAmt,
          relatedTransactionId: baseEntry.id,
        })
      );
    }

    if (baseEntry.payoutDue && status === 'confirmed') {
      newNotifications.push(
        this.pushNotification(store, {
          triggerType: 'partner_payout_due',
          severity: 'warning',
          title: `Partner Payout Held · ${baseEntry.partnerName || baseEntry.city}`,
          message: `Booking ${baseEntry.referenceCode} holds $${alloc.partnerShareHeldUsd.toFixed(2)} USD waiting to be paid to partner.`,
          amountUsd: alloc.partnerShareHeldUsd || netUsd,
          originalCurrency: cur,
          originalAmount: origAmt,
          relatedTransactionId: baseEntry.id,
        })
      );
    }

    if (isUnusual) {
      newNotifications.push(
        this.pushNotification(store, {
          triggerType: 'unusual_transaction',
          severity: 'warning',
          title: `Unusual Activity Detected · ${baseEntry.referenceCode}`,
          message: `${unusualReason}: ${origAmt.toLocaleString()} ${cur} ($${grossUsd.toFixed(2)}) in ${baseEntry.country}.`,
          amountUsd: grossUsd,
          originalCurrency: cur,
          originalAmount: origAmt,
          relatedTransactionId: baseEntry.id,
        })
      );
    }

    if ((baseEntry.source === 'video_panel_ad' || input.notifyAdPayment) && status === 'confirmed') {
      newNotifications.push(
        this.pushNotification(store, {
          triggerType: 'ad_payment_received',
          severity: 'info',
          title: `Video Panel Ad Payment Received · ${baseEntry.partnerName || baseEntry.city}`,
          message: `Received ${origAmt.toLocaleString()} ${cur} ($${netUsd.toFixed(2)} net) for ${baseEntry.description}.`,
          amountUsd: netUsd,
          originalCurrency: cur,
          originalAmount: origAmt,
          relatedTransactionId: baseEntry.id,
        })
      );
    }

    this.write(store);
    return { entry: baseEntry, newNotifications };
  }

  settlePartnerHeldEntry(entryId: string): {
    ok: boolean;
    entry?: OwnerLedgerEntry;
    releasedUsd?: number;
  } {
    const store = this.read();
    const entry = store.entries.find((e) => e.id === entryId);
    if (!entry) return { ok: false };
    const alloc = deriveEntryAllocations(entry);
    entry.partnerPayoutSettled = true;
    entry.payoutDue = false;
    this.write(store);
    return { ok: true, entry, releasedUsd: alloc.partnerShareHeldUsd };
  }

  updateTaxConfig(patch: Partial<OwnerTaxReserveConfig>): OwnerTaxReserveConfig {
    const store = this.read();
    const rate =
      typeof patch.taxRatePct === 'number' && Number.isFinite(patch.taxRatePct)
        ? Math.max(0, Math.min(50, Number(patch.taxRatePct.toFixed(1))))
        : store.taxConfig.taxRatePct;
    store.taxConfig = {
      enabled: typeof patch.enabled === 'boolean' ? patch.enabled : store.taxConfig.enabled,
      taxRatePct: rate,
      reserveLabel:
        typeof patch.reserveLabel === 'string' && patch.reserveLabel.trim()
          ? patch.reserveLabel.trim().slice(0, 80)
          : store.taxConfig.reserveLabel,
      jurisdictionNote:
        typeof patch.jurisdictionNote === 'string'
          ? patch.jurisdictionNote.trim().slice(0, 160)
          : store.taxConfig.jurisdictionNote,
      updatedAtMs: Date.now(),
    };
    this.write(store);
    return store.taxConfig;
  }

  updateDailySummaryConfig(patch: Partial<OwnerDailySummaryConfig>): OwnerDailySummaryConfig {
    const store = this.read();
    const nextHour =
      typeof patch.sendHourLocal === 'number' && Number.isFinite(patch.sendHourLocal)
        ? Math.max(0, Math.min(23, Math.round(patch.sendHourLocal)))
        : store.dailySummaryConfig.sendHourLocal;
    store.dailySummaryConfig = {
      ...store.dailySummaryConfig,
      enabled: typeof patch.enabled === 'boolean' ? patch.enabled : store.dailySummaryConfig.enabled,
      channel:
        patch.channel === 'email' || patch.channel === 'sms' || patch.channel === 'both'
          ? patch.channel
          : store.dailySummaryConfig.channel,
      sendHourLocal: nextHour,
    };
    this.write(store);
    return store.dailySummaryConfig;
  }

  recordDailySummaryDispatch(rec: OwnerDailySummaryDeliveryRecord): OwnerDailySummaryConfig {
    const store = this.read();
    store.dailySummaryConfig.lastSentAtMs = rec.sentAtMs;
    store.dailySummaryConfig.history.unshift(rec);
    if (store.dailySummaryConfig.history.length > 60) {
      store.dailySummaryConfig.history = store.dailySummaryConfig.history.slice(0, 60);
    }
    this.write(store);
    return store.dailySummaryConfig;
  }

  createInvestorLink(input: {
    label: string;
    recipientHint?: string;
    allowedMetrics: OwnerInvestorMetricKey[];
    expiryHours: number;
  }): OwnerInvestorLinkRecord {
    const store = this.read();
    const validMetrics: OwnerInvestorMetricKey[] = [
      'gross_volume',
      'bookings_count',
      'growth_pct',
      'net_margin',
      'top_countries',
      'source_mix',
      'monthly_trend',
    ];
    const filteredMetrics = (input.allowedMetrics || []).filter((m) => validMetrics.includes(m));
    const hours = Math.max(1, Math.min(24 * 90, Math.round(input.expiryHours || 168)));
    const record: OwnerInvestorLinkRecord = {
      id: `inv-${Date.now()}-${crypto.randomInt(100, 999)}`,
      token: crypto.randomBytes(24).toString('base64url'),
      label: String(input.label || 'Partner Growth Snapshot').trim().slice(0, 80),
      recipientHint: input.recipientHint ? String(input.recipientHint).trim().slice(0, 80) : undefined,
      allowedMetrics: filteredMetrics.length > 0 ? filteredMetrics : ['gross_volume', 'bookings_count', 'growth_pct'],
      expiresAtMs: Date.now() + hours * 3600 * 1000,
      revoked: false,
      viewsCount: 0,
      createdAtMs: Date.now(),
    };
    store.investorLinks.unshift(record);
    if (store.investorLinks.length > 50) {
      store.investorLinks = store.investorLinks.slice(0, 50);
    }
    this.write(store);
    return record;
  }

  revokeInvestorLink(linkId: string): OwnerInvestorLinkRecord | null {
    const store = this.read();
    const target = store.investorLinks.find((l) => l.id === linkId);
    if (!target) return null;
    target.revoked = true;
    target.revokedAtMs = Date.now();
    this.write(store);
    return target;
  }

  buildPublicInvestorPayload(token: string): {
    ok: boolean;
    status: 200 | 404 | 410;
    error?: string;
    payload?: PublicInvestorViewPayload;
  } {
    const cleanToken = String(token || '').trim();
    if (!/^[A-Za-z0-9_-]{20,80}$/.test(cleanToken)) {
      return { ok: false, status: 404, error: 'Investor view link not found.' };
    }
    const store = this.read();
    const link = store.investorLinks.find((l) => {
      const a = Buffer.from(l.token);
      const b = Buffer.from(cleanToken);
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    });
    if (!link) {
      return { ok: false, status: 404, error: 'Investor view link not found.' };
    }
    if (link.revoked || Date.now() > link.expiresAtMs) {
      return {
        ok: false,
        status: 410,
        error: 'This Investor View link has expired or been cancelled by the platform owner.',
      };
    }

    link.viewsCount += 1;
    link.lastViewedAtMs = Date.now();
    this.write(store);

    const overview = this.buildOverview() as {
      netProfitSummary: OwnerNetProfitSummary;
      monthlyAccountantReports: MonthlyAccountantReportRow[];
      sourceTotals: Record<string, { netUsd: number; count: number }>;
      byCountry: Array<{ country: string; grossUsd: number; netUsd: number; count: number }>;
    };
    const confirmed = store.entries.filter((e) => e.status === 'confirmed');
    const bookingEntries = confirmed.filter(
      (e) =>
        e.source === 'booking_commission' ||
        e.source === 'pay_in_chat_booking' ||
        e.source === 'market_sales_commission'
    );

    const now = Date.now();
    const last30 = confirmed
      .filter((e) => e.createdAtMs >= now - 30 * 24 * 3600 * 1000)
      .reduce((acc, e) => acc + e.grossUsd, 0);
    const prev30 = confirmed
      .filter(
        (e) =>
          e.createdAtMs >= now - 60 * 24 * 3600 * 1000 &&
          e.createdAtMs < now - 30 * 24 * 3600 * 1000
      )
      .reduce((acc, e) => acc + e.grossUsd, 0);
    const growthPct =
      prev30 > 0 ? Number((((last30 - prev30) / prev30) * 100).toFixed(1)) : last30 > 0 ? 100 : 0;

    const allowed = new Set(link.allowedMetrics);
    const metrics: PublicInvestorViewPayload['metrics'] = {};

    if (allowed.has('gross_volume')) {
      metrics.grossCustomerVolumeUsd = overview.netProfitSummary.grossMoneyCameInUsd;
      metrics.confirmedPlatformRevenueUsd = Number(
        confirmed.reduce((acc, e) => acc + e.grossUsd, 0).toFixed(2)
      );
    }
    if (allowed.has('bookings_count')) {
      metrics.bookingsCount = bookingEntries.length;
      metrics.confirmedTransactionsCount = confirmed.length;
    }
    if (allowed.has('growth_pct')) {
      metrics.growthPct = growthPct;
    }
    if (allowed.has('net_margin')) {
      metrics.netMarginPct = overview.netProfitSummary.netProfitMarginPct;
    }
    if (allowed.has('top_countries')) {
      const totalC = Math.max(
        1,
        overview.byCountry.reduce((acc, c) => acc + c.grossUsd, 0)
      );
      metrics.topCountries = overview.byCountry.slice(0, 5).map((c) => ({
        country: c.country,
        sharePct: Number(((c.grossUsd / totalC) * 100).toFixed(1)),
        count: c.count,
      }));
    }
    if (allowed.has('source_mix')) {
      const totalS = Math.max(
        1,
        Object.values(overview.sourceTotals).reduce((acc, s) => acc + s.netUsd, 0)
      );
      const labels: Record<string, string> = {
        booking_commission: 'Bookings',
        member_subscription: 'Subscriptions',
        video_panel_ad: 'Video Advertising',
        market_sales_commission: 'Marketplace',
        tip: 'Tips',
        featured_listing: 'Featured Listings',
        pay_in_chat_booking: 'Pay-in-Chat',
        custom_other: 'Partner Retainers',
      };
      metrics.sourceMix = Object.entries(overview.sourceTotals)
        .filter(([, v]) => v.netUsd > 0)
        .map(([k, v]) => ({
          label: labels[k] || k,
          sharePct: Number(((v.netUsd / totalS) * 100).toFixed(1)),
        }))
        .sort((a, b) => b.sharePct - a.sharePct);
    }
    if (allowed.has('monthly_trend')) {
      metrics.monthlyTrend = overview.monthlyAccountantReports
        .slice()
        .reverse()
        .map((m) => ({
          month: m.month,
          grossVolumeUsd: m.grossMoneyInUsd,
          bookingsCount: m.confirmedCount,
        }));
    }

    return {
      ok: true,
      status: 200,
      payload: {
        valid: true,
        label: link.label,
        recipientHint: link.recipientHint,
        expiresAtMs: link.expiresAtMs,
        generatedAtMs: Date.now(),
        allowedMetrics: link.allowedMetrics,
        metrics,
      },
    };
  }

  saveForecast(forecast: OwnerAiForecastResult): OwnerAiForecastResult {
    const store = this.read();
    store.lastForecast = forecast;
    this.write(store);
    return forecast;
  }

  buildYesterdayDigest(): {
    yesterdayLabel: string;
    yesterdayGrossPlatformUsd: number;
    yesterdayTrueProfitUsd: number;
    yesterdayBookingsCount: number;
    moneyHeldForPartnersUsd: number;
    taxReserveAccruedUsd: number;
    shortMessage: string;
  } {
    const store = this.read();
    const overview = this.buildOverview() as {
      netProfitSummary: OwnerNetProfitSummary;
    };
    const now = new Date();
    const yStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0).getTime();
    const yEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
    const yLabel = new Date(yStart).toISOString().slice(0, 10);

    let yEntries = store.entries.filter(
      (e) => e.status === 'confirmed' && e.createdAtMs >= yStart && e.createdAtMs < yEnd
    );
    let labelPrefix = `Yesterday (${yLabel})`;
    if (yEntries.length === 0) {
      // Include trailing 24h confirmed if seed timestamps fell just inside today/48h window
      yEntries = store.entries.filter(
        (e) => e.status === 'confirmed' && e.createdAtMs >= Date.now() - 48 * 3600 * 1000
      );
      labelPrefix = `Recent 24-48h (${yLabel})`;
    }

    let yGross = 0;
    let yProfit = 0;
    for (const e of yEntries) {
      const alloc = deriveEntryAllocations(e);
      yGross += e.netUsd;
      yProfit += alloc.trueOwnerNetProfitUsd;
    }

    const shortMessage =
      `NaviaGlobal Owner Daily Summary (${labelPrefix}): ` +
      `Net Profit $${yProfit.toFixed(2)} USD (${yEntries.length} confirmed txns, Platform Net $${yGross.toFixed(2)}). ` +
      `Held for Partners: $${overview.netProfitSummary.partnerMoneyHeldUsd.toFixed(2)} | ` +
      `Tax Reserve (${store.taxConfig.taxRatePct}%): $${overview.netProfitSummary.taxReserveTotalUsd.toFixed(2)} | ` +
      `Spendable Yours: $${overview.netProfitSummary.spendableCashAfterPayoutsUsd.toFixed(2)}.`;

    return {
      yesterdayLabel: yLabel,
      yesterdayGrossPlatformUsd: Number(yGross.toFixed(2)),
      yesterdayTrueProfitUsd: Number(yProfit.toFixed(2)),
      yesterdayBookingsCount: yEntries.length,
      moneyHeldForPartnersUsd: overview.netProfitSummary.partnerMoneyHeldUsd,
      taxReserveAccruedUsd: overview.netProfitSummary.taxReserveTotalUsd,
      shortMessage,
    };
  }

  buildOverview(): Record<string, unknown> {
    const store = this.read();
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();
    const weekMs = now - 7 * 24 * 3600 * 1000;
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);
    const monthMs = startOfMonth.getTime();
    const startOfYear = new Date(new Date().getFullYear(), 0, 1).getTime();

    let todayUsd = 0;
    let weekUsd = 0;
    let monthUsd = 0;
    let yearUsd = 0;
    let lifetimeUsd = 0;
    let pendingPaymentsUsd = 0;
    let grossReceivedUsd = 0;
    let transactionFeesUsd = 0;
    let refundedTotalUsd = 0;
    let failedTotalUsd = 0;
    let failedCount = 0;
    let refundedCount = 0;
    let pendingCount = 0;
    let confirmedCount = 0;

    // Net Profit & Money Held vs Yours accumulators
    let grossMoneyCameInUsd = 0;
    let partnerSharesTotalUsd = 0;
    let partnerSharesPaidUsd = 0;
    let partnerMoneyHeldUsd = 0;
    let creatorEarningsUsd = 0;
    let communityFundUsd = 0;
    let trueOwnerNetProfitUsd = 0;
    let monthTrueNetProfitUsd = 0;
    let yearTrueNetProfitUsd = 0;

    const partnerHeldItems: Array<{
      entryId: string;
      referenceCode: string;
      partnerName: string;
      city: string;
      country: string;
      partnerShareHeldUsd: number;
      description: string;
      createdAtMs: number;
    }> = [];

    const monthlyAccMap = new Map<
      string,
      {
        month: string;
        grossMoneyInUsd: number;
        paymentFeesUsd: number;
        refundsUsd: number;
        partnerSharesUsd: number;
        creatorSharesUsd: number;
        communityFundUsd: number;
        trueOwnerNetProfitUsd: number;
        confirmedCount: number;
      }
    >();

    const sourcesKeys: OwnerRevenueSourceKey[] = [
      'booking_commission',
      'member_subscription',
      'video_panel_ad',
      'market_sales_commission',
      'tip',
      'featured_listing',
      'pay_in_chat_booking',
      'custom_other',
    ];
    const sourceTotals = Object.fromEntries(
      sourcesKeys.map((k) => [k, { grossUsd: 0, feesUsd: 0, netUsd: 0, count: 0, pendingUsd: 0 }])
    ) as Record<OwnerRevenueSourceKey, { grossUsd: number; feesUsd: number; netUsd: number; count: number; pendingUsd: number }>;

    const methods: OwnerPaymentChannel[] = ['mpesa', 'card', 'paypal', 'wallet', 'bank'];
    const paymentMethodTotals = Object.fromEntries(
      methods.map((m) => [m, { grossUsd: 0, feesUsd: 0, netUsd: 0, count: 0, failedCount: 0, refundedUsd: 0 }])
    ) as Record<OwnerPaymentChannel, { grossUsd: number; feesUsd: number; netUsd: number; count: number; failedCount: number; refundedUsd: number }>;

    const countryMap = new Map<string, { country: string; grossUsd: number; netUsd: number; count: number; feesUsd: number }>();
    const partnerMap = new Map<string, { partnerName: string; grossUsd: number; netUsd: number; count: number; payoutDueCount: number }>();
    const memberMap = new Map<string, { memberName: string; grossUsd: number; netUsd: number; count: number }>();

    for (const entry of store.entries) {
      const sBucket = sourceTotals[entry.source] || sourceTotals.custom_other;
      const mBucket = paymentMethodTotals[entry.paymentMethod] || paymentMethodTotals.card;
      const alloc = deriveEntryAllocations(entry);
      const monthKey = new Date(entry.createdAtMs).toISOString().slice(0, 7);
      const mRow = monthlyAccMap.get(monthKey) || {
        month: monthKey,
        grossMoneyInUsd: 0,
        paymentFeesUsd: 0,
        refundsUsd: 0,
        partnerSharesUsd: 0,
        creatorSharesUsd: 0,
        communityFundUsd: 0,
        trueOwnerNetProfitUsd: 0,
        confirmedCount: 0,
      };

      if (entry.status === 'confirmed') {
        confirmedCount += 1;
        lifetimeUsd += entry.netUsd;
        grossReceivedUsd += entry.grossUsd;
        transactionFeesUsd += entry.gatewayFeeUsd;
        if (entry.createdAtMs >= todayMs) todayUsd += entry.netUsd;
        if (entry.createdAtMs >= weekMs) weekUsd += entry.netUsd;
        if (entry.createdAtMs >= monthMs) {
          monthUsd += entry.netUsd;
          monthTrueNetProfitUsd += alloc.trueOwnerNetProfitUsd;
        }
        if (entry.createdAtMs >= startOfYear) {
          yearUsd += entry.netUsd;
          yearTrueNetProfitUsd += alloc.trueOwnerNetProfitUsd;
        }

        grossMoneyCameInUsd += alloc.grossCustomerVolumeUsd;
        partnerSharesTotalUsd += alloc.partnerShareUsd;
        partnerMoneyHeldUsd += alloc.partnerShareHeldUsd;
        partnerSharesPaidUsd += Math.max(0, alloc.partnerShareUsd - alloc.partnerShareHeldUsd);
        creatorEarningsUsd += alloc.creatorShareUsd;
        communityFundUsd += alloc.communityFundUsd;
        trueOwnerNetProfitUsd += alloc.trueOwnerNetProfitUsd;

        if (alloc.partnerShareHeldUsd > 0) {
          partnerHeldItems.push({
            entryId: entry.id,
            referenceCode: entry.referenceCode,
            partnerName: entry.partnerName || entry.city,
            city: entry.city,
            country: entry.country,
            partnerShareHeldUsd: alloc.partnerShareHeldUsd,
            description: entry.description,
            createdAtMs: entry.createdAtMs,
          });
        }

        mRow.grossMoneyInUsd += alloc.grossCustomerVolumeUsd;
        mRow.paymentFeesUsd += alloc.gatewayFeeUsd;
        mRow.partnerSharesUsd += alloc.partnerShareUsd;
        mRow.creatorSharesUsd += alloc.creatorShareUsd;
        mRow.communityFundUsd += alloc.communityFundUsd;
        mRow.trueOwnerNetProfitUsd += alloc.trueOwnerNetProfitUsd;
        mRow.confirmedCount += 1;
        monthlyAccMap.set(monthKey, mRow);

        sBucket.grossUsd += entry.grossUsd;
        sBucket.feesUsd += entry.gatewayFeeUsd;
        sBucket.netUsd += entry.netUsd;
        sBucket.count += 1;

        mBucket.grossUsd += entry.grossUsd;
        mBucket.feesUsd += entry.gatewayFeeUsd;
        mBucket.netUsd += entry.netUsd;
        mBucket.count += 1;

        const cKey = entry.country || 'Global';
        const cItem = countryMap.get(cKey) || { country: cKey, grossUsd: 0, netUsd: 0, count: 0, feesUsd: 0 };
        cItem.grossUsd += entry.grossUsd;
        cItem.netUsd += entry.netUsd;
        cItem.feesUsd += entry.gatewayFeeUsd;
        cItem.count += 1;
        countryMap.set(cKey, cItem);

        const pKey = entry.partnerName || 'Direct Platform';
        const pItem = partnerMap.get(pKey) || { partnerName: pKey, grossUsd: 0, netUsd: 0, count: 0, payoutDueCount: 0 };
        pItem.grossUsd += entry.grossUsd;
        pItem.netUsd += entry.netUsd;
        pItem.count += 1;
        if (alloc.partnerShareHeldUsd > 0) pItem.payoutDueCount += 1;
        partnerMap.set(pKey, pItem);

        const uKey = entry.memberName || 'Traveler Member';
        const uItem = memberMap.get(uKey) || { memberName: uKey, grossUsd: 0, netUsd: 0, count: 0 };
        uItem.grossUsd += entry.grossUsd;
        uItem.netUsd += entry.netUsd;
        uItem.count += 1;
        memberMap.set(uKey, uItem);
      } else if (entry.status === 'pending') {
        pendingCount += 1;
        pendingPaymentsUsd += entry.netUsd;
        sBucket.pendingUsd += entry.netUsd;
      } else if (entry.status === 'failed') {
        failedCount += 1;
        failedTotalUsd += entry.grossUsd;
        mBucket.failedCount += 1;
      } else if (entry.status === 'refunded') {
        refundedCount += 1;
        const rAmt = entry.refundedUsd || entry.grossUsd;
        refundedTotalUsd += rAmt;
        grossMoneyCameInUsd += rAmt;
        mRow.grossMoneyInUsd += rAmt;
        mRow.refundsUsd += rAmt;
        monthlyAccMap.set(monthKey, mRow);
        mBucket.refundedUsd += rAmt;
      }
    }

    const completedPayoutsList = store.payouts.filter((p) => p.status === 'completed');
    const completedPayoutsUsd = completedPayoutsList.reduce((acc, p) => acc + p.amountUsd, 0);
    const processingPayoutsUsd = store.payouts
      .filter((p) => p.status === 'processing')
      .reduce((acc, p) => acc + p.amountUsd, 0);

    const availableBalanceUsd = Math.max(0, Number((lifetimeUsd - completedPayoutsUsd).toFixed(2)));
    const withdrawableBalanceUsd = Math.max(
      0,
      Number((availableBalanceUsd - processingPayoutsUsd).toFixed(2))
    );

    const taxRatePct = store.taxConfig.enabled ? store.taxConfig.taxRatePct : 0;
    const taxReserveTotalUsd = Number(((Math.max(0, trueOwnerNetProfitUsd) * taxRatePct) / 100).toFixed(2));
    const taxReserveThisMonthUsd = Number(((Math.max(0, monthTrueNetProfitUsd) * taxRatePct) / 100).toFixed(2));
    const taxReserveThisYearUsd = Number(((Math.max(0, yearTrueNetProfitUsd) * taxRatePct) / 100).toFixed(2));

    const totalMoneyHeldUsd = Number(
      (partnerMoneyHeldUsd + pendingPaymentsUsd + taxReserveTotalUsd).toFixed(2)
    );
    const trulySpendableAfterTaxUsd = Number(
      Math.max(0, trueOwnerNetProfitUsd - taxReserveTotalUsd).toFixed(2)
    );
    const spendableCashAfterPayoutsUsd = Number(
      Math.max(0, trulySpendableAfterTaxUsd - completedPayoutsUsd).toFixed(2)
    );

    const netProfitMarginPct =
      grossMoneyCameInUsd > 0
        ? Number(((trueOwnerNetProfitUsd / grossMoneyCameInUsd) * 100).toFixed(1))
        : 0;

    const netProfitSummary: OwnerNetProfitSummary = {
      grossMoneyCameInUsd: Number(grossMoneyCameInUsd.toFixed(2)),
      paymentFeesDeductedUsd: Number(transactionFeesUsd.toFixed(2)),
      refundsDeductedUsd: Number(refundedTotalUsd.toFixed(2)),
      partnerSharesTotalUsd: Number(partnerSharesTotalUsd.toFixed(2)),
      partnerSharesPaidUsd: Number(partnerSharesPaidUsd.toFixed(2)),
      partnerMoneyHeldUsd: Number(partnerMoneyHeldUsd.toFixed(2)),
      creatorEarningsUsd: Number(creatorEarningsUsd.toFixed(2)),
      communityFundUsd: Number(communityFundUsd.toFixed(2)),
      trueOwnerNetProfitUsd: Number(trueOwnerNetProfitUsd.toFixed(2)),
      netProfitMarginPct,
      taxReserveRatePct: taxRatePct,
      taxReserveTotalUsd,
      taxReserveThisMonthUsd,
      taxReserveThisYearUsd,
      pendingEscrowHeldUsd: Number(pendingPaymentsUsd.toFixed(2)),
      totalMoneyHeldUsd,
      trulyYoursBeforeTaxUsd: Number(trueOwnerNetProfitUsd.toFixed(2)),
      trulySpendableAfterTaxUsd,
      spendableCashAfterPayoutsUsd,
    };

    const monthlyAccountantReports: MonthlyAccountantReportRow[] = Array.from(monthlyAccMap.values())
      .sort((a, b) => b.month.localeCompare(a.month))
      .map((row) => {
        const taxReserveUsd = Number(((Math.max(0, row.trueOwnerNetProfitUsd) * taxRatePct) / 100).toFixed(2));
        return {
          month: row.month,
          grossMoneyInUsd: Number(row.grossMoneyInUsd.toFixed(2)),
          paymentFeesUsd: Number(row.paymentFeesUsd.toFixed(2)),
          refundsUsd: Number(row.refundsUsd.toFixed(2)),
          partnerSharesUsd: Number(row.partnerSharesUsd.toFixed(2)),
          creatorSharesUsd: Number(row.creatorSharesUsd.toFixed(2)),
          communityFundUsd: Number(row.communityFundUsd.toFixed(2)),
          trueOwnerNetProfitUsd: Number(row.trueOwnerNetProfitUsd.toFixed(2)),
          taxRatePct,
          taxReserveUsd,
          spendableAfterTaxUsd: Number(Math.max(0, row.trueOwnerNetProfitUsd - taxReserveUsd).toFixed(2)),
          confirmedCount: row.confirmedCount,
        };
      });

    const roundObj = <T extends Record<string, number>>(obj: T): T => {
      const out = { ...obj } as Record<string, number>;
      for (const k of Object.keys(out)) {
        if (typeof out[k] === 'number') {
          out[k] = Number(out[k].toFixed(2));
        }
      }
      return out as T;
    };

    const adCampaignEarnings = store.videoAds.map((ad) => {
      const linked = store.entries.filter(
        (e) =>
          e.adCampaignId === ad.id ||
          (e.source === 'video_panel_ad' && e.referenceCode === ad.receiptCode)
      );
      let grossUsd = 0;
      let feesUsd = 0;
      let confirmedNetUsd = 0;
      let pendingUsd = 0;
      let failedUsd = 0;
      for (const e of linked) {
        if (e.status === 'confirmed') {
          grossUsd += e.grossUsd;
          feesUsd += e.gatewayFeeUsd;
          confirmedNetUsd += e.netUsd;
        } else if (e.status === 'pending') {
          pendingUsd += e.netUsd;
        } else if (e.status === 'failed') {
          failedUsd += e.grossUsd;
        }
      }
      const ctrPct = ad.impressions > 0 ? Number(((ad.clicks / ad.impressions) * 100).toFixed(2)) : 0;
      const rpmUsd = ad.impressions > 0 ? Number(((confirmedNetUsd / ad.impressions) * 1000).toFixed(2)) : 0;
      return {
        adId: ad.id,
        title: ad.title,
        partnerName: ad.partnerName,
        city: ad.city,
        country: ad.country,
        status: ad.status,
        paymentMethod: ad.paymentMethod,
        originalCurrency: ad.originalCurrency,
        originalAmount: ad.originalAmount,
        grossUsd: Number(grossUsd.toFixed(2)),
        feesUsd: Number(feesUsd.toFixed(2)),
        confirmedNetUsd: Number(confirmedNetUsd.toFixed(2)),
        pendingUsd: Number(pendingUsd.toFixed(2)),
        failedUsd: Number(failedUsd.toFixed(2)),
        impressions: ad.impressions,
        clicks: ad.clicks,
        ctrPct,
        rpmUsd,
        videoUrl: ad.videoUrl,
        autoPlayMuted: ad.autoPlayMuted !== false,
        scheduledStartAtMs: ad.scheduledStartAtMs ?? ad.createdAtMs,
        scheduledEndAtMs: ad.scheduledEndAtMs ?? ad.expiresAtMs,
        receiptCode: ad.receiptCode,
        createdAtMs: ad.createdAtMs,
      };
    });

    const unusualAlerts = this.analyzeUnusualActivity(store);

    return {
      summary: {
        todayUsd: Number(todayUsd.toFixed(2)),
        weekUsd: Number(weekUsd.toFixed(2)),
        monthUsd: Number(monthUsd.toFixed(2)),
        yearUsd: Number(yearUsd.toFixed(2)),
        lifetimeUsd: Number(lifetimeUsd.toFixed(2)),
        availableBalanceUsd,
        pendingPaymentsUsd: Number(pendingPaymentsUsd.toFixed(2)),
        withdrawableBalanceUsd,
        completedPayoutsUsd: Number(completedPayoutsUsd.toFixed(2)),
        completedPayoutsCount: completedPayoutsList.length,
        grossReceivedUsd: Number(grossReceivedUsd.toFixed(2)),
        transactionFeesUsd: Number(transactionFeesUsd.toFixed(2)),
        refundedTotalUsd: Number(refundedTotalUsd.toFixed(2)),
        failedTotalUsd: Number(failedTotalUsd.toFixed(2)),
        failedCount,
        refundedCount,
        pendingCount,
        confirmedCount,
      },
      netProfitSummary,
      partnerHeldItems,
      monthlyAccountantReports,
      taxConfig: store.taxConfig,
      dailySummaryConfig: store.dailySummaryConfig,
      lastForecast: store.lastForecast,
      investorLinks: store.investorLinks,
      unusualAlerts,
      sourceTotals: Object.fromEntries(
        Object.entries(sourceTotals).map(([k, v]) => [k, roundObj(v)])
      ),
      paymentMethodTotals: Object.fromEntries(
        Object.entries(paymentMethodTotals).map(([k, v]) => [k, roundObj(v)])
      ),
      byCountry: Array.from(countryMap.values())
        .map((c) => ({ ...c, grossUsd: Number(c.grossUsd.toFixed(2)), netUsd: Number(c.netUsd.toFixed(2)), feesUsd: Number(c.feesUsd.toFixed(2)) }))
        .sort((a, b) => b.netUsd - a.netUsd),
      byPartner: Array.from(partnerMap.values())
        .map((p) => ({ ...p, grossUsd: Number(p.grossUsd.toFixed(2)), netUsd: Number(p.netUsd.toFixed(2)) }))
        .sort((a, b) => b.netUsd - a.netUsd),
      byMember: Array.from(memberMap.values())
        .map((m) => ({ ...m, grossUsd: Number(m.grossUsd.toFixed(2)), netUsd: Number(m.netUsd.toFixed(2)) }))
        .sort((a, b) => b.netUsd - a.netUsd),
      adCampaignEarnings,
      customSources: store.customSources,
      entries: store.entries,
      payouts: store.payouts,
      notifications: store.notifications,
      activityLog: store.activityLog,
      preferences: store.preferences,
      videoAds: store.videoAds,
      exchangeRates: SERVER_EXCHANGE_RATES,
    };
  }
}
