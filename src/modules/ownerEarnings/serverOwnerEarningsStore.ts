import fs from 'fs';
import path from 'path';
import type {
  OwnerCustomRevenueSource,
  OwnerDashboardPreferences,
  OwnerFinancialNotification,
  OwnerLedgerEntry,
  OwnerLedgerStatus,
  OwnerNotificationTriggerType,
  OwnerPaymentChannel,
  OwnerPayoutHistoryRecord,
  OwnerRevenueSourceKey,
  SupportedCurrencyCode,
  VideoPanelAdCampaign,
} from '../../types';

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
  preferences: OwnerDashboardPreferences;
  videoAds: VideoPanelAdCampaign[];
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
  sectionOrder: ['overview', 'sources', 'charts', 'breakdowns', 'video_ads', 'notifications', 'ledger'],
  monthlyGoalUsd: 12000,
  yearlyGoalUsd: 140000,
  accentColor: 'teal',
  layoutDensity: 'comfortable',
  displayCurrency: 'USD',
  activeTimeframe: 'monthly',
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
      gatewayFeeUsd: 2.25,
      netUsd: 147.75,
      refundedUsd: 0,
      country: 'Kenya',
      city: 'Nairobi',
      memberUid: 'usr-traveler-3',
      memberName: 'Faith Wambui',
      referenceCode: 'SUB-VIP-910',
      description: 'VoyaGlobal VIP Annual Pass',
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
      description: 'Escrow Awaiting Check-In Release (Estimated — not in confirmed earnings)',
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
      description: 'Video Panel Campaign Card Authorization Declined (Insufficient Funds)',
      createdAtMs: now - 8 * h,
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
      id: 'oe-113',
      source: 'member_subscription',
      status: 'confirmed',
      paymentMethod: 'card',
      paymentMethodDetail: 'Apple Pay / Visa',
      originalCurrency: 'USD',
      originalAmount: 290,
      exchangeRateToUsd: 1,
      grossUsd: 290,
      gatewayFeeUsd: 8.71,
      netUsd: 281.29,
      refundedUsd: 0,
      country: 'United States',
      city: 'Los Angeles',
      memberUid: 'usr-traveler-9',
      memberName: 'Maya Lin',
      referenceCode: 'SUB-Q1-822',
      description: 'VoyaGlobal Plus Annual Memberships Batch',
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
      destination: '+254 712 000 001',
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
      destination: 'jacobsembele@gmail.com',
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
      title: 'Payment Failed · Video Panel Campaign',
      message: 'Barcelona Night Tapas ($180.00 USD) card authorization declined. Excluded from confirmed earnings.',
      amountUsd: 180,
      originalCurrency: 'USD',
      originalAmount: 180,
      relatedTransactionId: 'oe-111',
      read: false,
      createdAtMs: now - 8 * h,
    },
    {
      id: 'onf-3',
      triggerType: 'partner_payout_due',
      severity: 'warning',
      title: 'Partner Payouts Due for Settlement',
      message: '2 verified partner bookings (Mara River Luxury Camp, Arashiyama Heritage Ryokan) have partner payouts awaiting settlement.',
      amountUsd: 2699,
      originalCurrency: 'USD',
      originalAmount: 2699,
      relatedTransactionId: 'oe-101',
      read: false,
      createdAtMs: now - 2 * h,
    },
    {
      id: 'onf-4',
      triggerType: 'refund_processed',
      severity: 'warning',
      title: 'Refund Processed · Old Town Dhow Charters',
      message: '15,540 KES ($120.00 USD) Pay-in-Chat booking refunded due to weather cancellation.',
      amountUsd: 120,
      originalCurrency: 'KES',
      originalAmount: 15540,
      relatedTransactionId: 'oe-112',
      read: false,
      createdAtMs: now - 3 * d,
    },
    {
      id: 'onf-5',
      triggerType: 'withdrawal_completed',
      severity: 'info',
      title: 'Owner Withdrawal Completed · M-Pesa',
      message: 'Settled $1,200.00 USD (KSh 155,400) to +254 712 000 001 (Ref: MPESA-STL-88412).',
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
      title: 'Unusual High-Value Transaction Flagged',
      message: 'Kyoto Ryokan Charter commission (¥366,720 JPY / $2,400.00 USD) exceeded your $1,800 single-entry alert rule.',
      amountUsd: 2330.1,
      originalCurrency: 'JPY',
      originalAmount: 366720,
      relatedTransactionId: 'oe-108',
      read: false,
      createdAtMs: now - 11 * d,
    },
  ];

  return {
    entries,
    payouts,
    customSources,
    notifications,
    preferences: DEFAULT_PREFS,
    videoAds,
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
          if (!mergedSectionOrder.includes('video_ads')) {
            const notifIdx = mergedSectionOrder.indexOf('notifications');
            if (notifIdx >= 0) mergedSectionOrder.splice(notifIdx, 0, 'video_ads');
            else mergedSectionOrder.push('video_ads');
          }

          const data: OwnerEarningsStoreData = {
            entries: parsed.entries,
            payouts: Array.isArray(parsed.payouts) ? parsed.payouts : [],
            customSources: Array.isArray(parsed.customSources) ? parsed.customSources : [],
            notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
            preferences: {
              ...DEFAULT_PREFS,
              ...(parsed.preferences || {}),
              sectionOrder: mergedSectionOrder,
            },
            videoAds: Array.isArray(parsed.videoAds) ? parsed.videoAds : [],
          };

          let migrated = false;
          const seed1Entry = data.entries.find((e) => e.id === 'oe-102');
          if (seed1Entry && !seed1Entry.adCampaignId) {
            seed1Entry.adCampaignId = 'vad-seed-1';
            migrated = true;
          }
          const hasSeed2Ad = data.videoAds.some((v) => v.id === 'vad-seed-2');
          const hasSeed2Entry = data.entries.some(
            (e) => e.adCampaignId === 'vad-seed-2' || e.referenceCode === 'VAD-30114' || e.id === 'oe-114'
          );
          if (hasSeed2Ad && !hasSeed2Entry) {
            const seed2Ad = data.videoAds.find((v) => v.id === 'vad-seed-2')!;
            data.entries.push({
              id: 'oe-114',
              source: 'video_panel_ad',
              status: 'confirmed',
              paymentMethod: 'mpesa',
              paymentMethodDetail: 'M-Pesa Till',
              originalCurrency: 'KES',
              originalAmount: 33670,
              exchangeRateToUsd: 129.5,
              grossUsd: 260,
              gatewayFeeUsd: 3.9,
              netUsd: 256.1,
              refundedUsd: 0,
              country: seed2Ad.country || 'Kenya',
              city: seed2Ad.city || 'Maasai Mara',
              partnerId: 'ptr-mara-camp',
              partnerName: seed2Ad.partnerName || 'Mara River Luxury Camp',
              memberUid: 'ptr-mara-camp',
              memberName: seed2Ad.partnerName || 'Mara River Luxury Camp',
              referenceCode: seed2Ad.receiptCode || 'VAD-30114',
              adCampaignId: 'vad-seed-2',
              description: 'Video Panel Paid Ad · 10-Day Dawn Migration Balloon & River Camp',
              createdAtMs: seed2Ad.createdAtMs || Date.now() - 3 * 24 * 3600 * 1000,
            });
            migrated = true;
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

  pushNotification(
    store: OwnerEarningsStoreData,
    notif: Omit<OwnerFinancialNotification, 'id' | 'read' | 'createdAtMs'>
  ): OwnerFinancialNotification {
    const created: OwnerFinancialNotification = {
      id: `onf-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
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

  recordTransaction(input: {
    source: OwnerRevenueSourceKey;
    customStreamName?: string;
    status: OwnerLedgerStatus;
    paymentMethod: OwnerPaymentChannel;
    paymentMethodDetail?: string;
    originalCurrency?: string;
    originalAmount: number;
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
      status === 'confirmed'
        ? Number(Math.max(0, grossUsd - gatewayFeeUsd).toFixed(2))
        : status === 'pending'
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
    const isUnusual = grossUsd >= 1800 || recentSameMember;
    const unusualReason =
      grossUsd >= 1800
        ? 'Single transaction >= $1,800 USD threshold'
        : recentSameMember
          ? 'Duplicate-value transaction within 10 minutes'
          : undefined;

    const entry: OwnerLedgerEntry = {
      id: `oe-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      source: input.source,
      customStreamName: input.customStreamName?.slice(0, 80),
      status,
      paymentMethod: input.paymentMethod,
      paymentMethodDetail: input.paymentMethodDetail?.slice(0, 60),
      originalCurrency: cur,
      originalAmount: origAmt,
      exchangeRateToUsd: rate,
      grossUsd,
      gatewayFeeUsd,
      netUsd,
      refundedUsd,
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

    store.entries.unshift(entry);
    const newNotifications: OwnerFinancialNotification[] = [];

    if (status === 'failed') {
      newNotifications.push(
        this.pushNotification(store, {
          triggerType: 'payment_failed',
          severity: 'critical',
          title: `Payment Failed · ${entry.referenceCode}`,
          message: `${entry.partnerName || entry.memberName || 'Transaction'} (${origAmt.toLocaleString()} ${cur} / $${grossUsd.toFixed(2)}) failed via ${entry.paymentMethod.toUpperCase()}. Excluded from confirmed earnings.`,
          amountUsd: grossUsd,
          originalCurrency: cur,
          originalAmount: origAmt,
          relatedTransactionId: entry.id,
        })
      );
    }

    if (status === 'refunded') {
      newNotifications.push(
        this.pushNotification(store, {
          triggerType: 'refund_processed',
          severity: 'warning',
          title: `Refund Processed · ${entry.referenceCode}`,
          message: `Refunded ${origAmt.toLocaleString()} ${cur} ($${grossUsd.toFixed(2)}) for ${entry.description}.`,
          amountUsd: grossUsd,
          originalCurrency: cur,
          originalAmount: origAmt,
          relatedTransactionId: entry.id,
        })
      );
    }

    if (entry.payoutDue && status === 'confirmed') {
      newNotifications.push(
        this.pushNotification(store, {
          triggerType: 'partner_payout_due',
          severity: 'warning',
          title: `Partner Payout Due · ${entry.partnerName || entry.city}`,
          message: `Confirmed booking ${entry.referenceCode} queued partner settlement.`,
          amountUsd: netUsd,
          originalCurrency: cur,
          originalAmount: origAmt,
          relatedTransactionId: entry.id,
        })
      );
    }

    if (isUnusual) {
      newNotifications.push(
        this.pushNotification(store, {
          triggerType: 'unusual_transaction',
          severity: 'warning',
          title: `Unusual Transaction Detected · ${entry.referenceCode}`,
          message: `${unusualReason}: ${origAmt.toLocaleString()} ${cur} ($${grossUsd.toFixed(2)}) from ${entry.country}.`,
          amountUsd: grossUsd,
          originalCurrency: cur,
          originalAmount: origAmt,
          relatedTransactionId: entry.id,
        })
      );
    }

    if ((entry.source === 'video_panel_ad' || input.notifyAdPayment) && status === 'confirmed') {
      newNotifications.push(
        this.pushNotification(store, {
          triggerType: 'ad_payment_received',
          severity: 'info',
          title: `Video Panel Ad Payment Received · ${entry.partnerName || entry.city}`,
          message: `Received ${origAmt.toLocaleString()} ${cur} ($${netUsd.toFixed(2)} net) for ${entry.description}.`,
          amountUsd: netUsd,
          originalCurrency: cur,
          originalAmount: origAmt,
          relatedTransactionId: entry.id,
        })
      );
    }

    this.write(store);
    return { entry, newNotifications };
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

      if (entry.status === 'confirmed') {
        confirmedCount += 1;
        lifetimeUsd += entry.netUsd;
        grossReceivedUsd += entry.grossUsd;
        transactionFeesUsd += entry.gatewayFeeUsd;
        if (entry.createdAtMs >= todayMs) todayUsd += entry.netUsd;
        if (entry.createdAtMs >= weekMs) weekUsd += entry.netUsd;
        if (entry.createdAtMs >= monthMs) monthUsd += entry.netUsd;
        if (entry.createdAtMs >= startOfYear) yearUsd += entry.netUsd;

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
        if (entry.payoutDue) pItem.payoutDueCount += 1;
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
        refundedTotalUsd += entry.refundedUsd || entry.grossUsd;
        mBucket.refundedUsd += entry.refundedUsd || entry.grossUsd;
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
        receiptCode: ad.receiptCode,
        createdAtMs: ad.createdAtMs,
      };
    });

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
      preferences: store.preferences,
      videoAds: store.videoAds,
      exchangeRates: SERVER_EXCHANGE_RATES,
    };
  }
}
