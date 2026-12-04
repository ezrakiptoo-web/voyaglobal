import { BookingCategory, CommissionCategoryKey } from '../types';
import { generateSecureToken } from '../utils/securityValidation';

/**
 * NaviaGlobal Modular Commission & Payment Split Configuration
 *
 * PRODUCTION MIGRATION NOTES:
 * 1. Persistence: Currently persisted in browser `localStorage` (`voyaglobal_commission_settings_v1`)
 *    and synchronized into booking payloads & admin ledger. To move to PostgreSQL/Firestore Admin Docs,
 *    read/write this object via `/api/admin/commission-settings` authenticated by Admin JWT or
 *    Firestore `/app_settings/commission_config`.
 * 2. Live Split Payouts: Today `/api/payments/process` and `/api/payments/split-gateway` authorize
 *    tourist payments and hold funds in escrow while calculating the partner share (`gross - commission`).
 *    To trigger live automated payouts after check-in verification:
 *      - Stripe Connect: Pass `transfer_data: { destination: partner.stripeAccountId }` + `application_fee_amount`
 *        on PaymentIntent creation (or call `stripe.transfers.create(...)` when booking status flips to `completed`).
 *      - Safaricom Daraja M-Pesa: Trigger B2C payout (`sendDarajaB2cPayout`) for `partnerShareKes` after service confirmation.
 *      - Flutterwave Subaccounts: Attach `subaccounts: [{ id: partner.subaccountId, transaction_charge }]`.
 */

export interface CommissionSettingsConfig {
  categoryRatesPct: Record<CommissionCategoryKey, number>;
  customPartnerRatesPct: Record<string, number>;
  featuredListingFeeUsd: number;
  partnerPayoutDelayDays: number;
  defaultCancellationWindowHours: number;
  walkInReferralDiscountPct: number;
}

export const COMMISSION_CATEGORY_LABELS: Record<CommissionCategoryKey, string> = {
  tours_activities: 'Tours & Activities',
  accommodation: 'Accommodation (Stays & Hotels)',
  transport_drivers: 'Transport & Drivers',
  restaurants_experiences: 'Restaurants & Local Experiences',
  park_attraction_tickets: 'Park & Attraction Tickets',
  photographers_studios: 'Photographers & Wedding Shoots',
};

export const DEFAULT_COMMISSION_SETTINGS: CommissionSettingsConfig = {
  categoryRatesPct: {
    tours_activities: 14,
    accommodation: 12,
    transport_drivers: 10,
    restaurants_experiences: 11,
    park_attraction_tickets: 9,
    photographers_studios: 18,
  },
  customPartnerRatesPct: {
    // Example lower onboarding rate for verified new partners
    'partner-new-welcome': 7.5,
  },
  featuredListingFeeUsd: 29,
  partnerPayoutDelayDays: 2,
  defaultCancellationWindowHours: 24,
  walkInReferralDiscountPct: 5,
};

const STORAGE_KEY = 'voyaglobal_commission_settings_v1';

export function loadCommissionSettings(): CommissionSettingsConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_COMMISSION_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<CommissionSettingsConfig>;
    return {
      categoryRatesPct: {
        ...DEFAULT_COMMISSION_SETTINGS.categoryRatesPct,
        ...(parsed.categoryRatesPct || {}),
      },
      customPartnerRatesPct: {
        ...DEFAULT_COMMISSION_SETTINGS.customPartnerRatesPct,
        ...(parsed.customPartnerRatesPct || {}),
      },
      featuredListingFeeUsd:
        typeof parsed.featuredListingFeeUsd === 'number' && parsed.featuredListingFeeUsd >= 0
          ? parsed.featuredListingFeeUsd
          : DEFAULT_COMMISSION_SETTINGS.featuredListingFeeUsd,
      partnerPayoutDelayDays:
        typeof parsed.partnerPayoutDelayDays === 'number' && parsed.partnerPayoutDelayDays >= 0
          ? parsed.partnerPayoutDelayDays
          : DEFAULT_COMMISSION_SETTINGS.partnerPayoutDelayDays,
      defaultCancellationWindowHours:
        typeof parsed.defaultCancellationWindowHours === 'number' &&
        parsed.defaultCancellationWindowHours >= 0
          ? parsed.defaultCancellationWindowHours
          : DEFAULT_COMMISSION_SETTINGS.defaultCancellationWindowHours,
      walkInReferralDiscountPct:
        typeof parsed.walkInReferralDiscountPct === 'number' &&
        parsed.walkInReferralDiscountPct >= 0
          ? parsed.walkInReferralDiscountPct
          : DEFAULT_COMMISSION_SETTINGS.walkInReferralDiscountPct,
    };
  } catch {
    return DEFAULT_COMMISSION_SETTINGS;
  }
}

export function saveCommissionSettings(next: CommissionSettingsConfig): CommissionSettingsConfig {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return next;
}

export function mapBookingCategoryToCommissionCategory(
  category: BookingCategory | string
): CommissionCategoryKey {
  if (category === 'stay') return 'accommodation';
  if (category === 'taxi' || category === 'car_hire' || category === 'flight' || category === 'helicopter') {
    return 'transport_drivers';
  }
  if (category === 'travel_pass') return 'park_attraction_tickets';
  if (category === 'photographer') return 'photographers_studios';
  if (category === 'dining_lounge' || category === 'restaurant') return 'restaurants_experiences';
  return 'tours_activities';
}

export interface BookingSplitBreakdown {
  grossAmountUsd: number;
  commissionCategory: CommissionCategoryKey;
  commissionRatePct: number;
  appCommissionUsd: number;
  partnerShareUsd: number;
  touristSurchargeUsd: 0;
  payoutReleaseNote: string;
}

/**
 * Computes transparent gross -> partner share / app commission split.
 * Commission is NEVER added as a tourist surcharge (`touristSurchargeUsd` is always 0).
 */
export function calculateBookingSplit(params: {
  grossAmountUsd: number;
  bookingCategory: BookingCategory | string;
  partnerId?: string;
  customPartnerRatePct?: number;
  settings?: CommissionSettingsConfig;
}): BookingSplitBreakdown {
  const cfg = params.settings || loadCommissionSettings();
  const commissionCategory = mapBookingCategoryToCommissionCategory(params.bookingCategory);
  const overrideRate =
    typeof params.customPartnerRatePct === 'number'
      ? params.customPartnerRatePct
      : params.partnerId && typeof cfg.customPartnerRatesPct[params.partnerId] === 'number'
        ? cfg.customPartnerRatesPct[params.partnerId]
        : undefined;

  const ratePct =
    typeof overrideRate === 'number' && Number.isFinite(overrideRate)
      ? Math.max(0, Math.min(40, overrideRate))
      : cfg.categoryRatesPct[commissionCategory] ?? 12;

  const gross = Math.max(0, Number(params.grossAmountUsd.toFixed(2)));
  const appCommissionUsd = Number(((gross * ratePct) / 100).toFixed(2));
  const partnerShareUsd = Number(Math.max(0, gross - appCommissionUsd).toFixed(2));

  return {
    grossAmountUsd: gross,
    commissionCategory,
    commissionRatePct: ratePct,
    appCommissionUsd,
    partnerShareUsd,
    touristSurchargeUsd: 0,
    payoutReleaseNote: `Partner payout released within ${cfg.partnerPayoutDelayDays} day(s) of QR/service check-in.`,
  };
}

export function generateBookingVerificationCode(cityCode = 'VG'): string {
  const cleanCity = cityCode.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 3) || 'VOY';
  const rand = generateSecureToken(5);
  const stamp = String(Date.now()).slice(-4);
  return `${cleanCity}-${stamp}-${rand}`;
}

export function buildCommissionCsvReport(
  rows: Array<{
    id: string;
    dateIso: string;
    category: string;
    sourceSite: string;
    bookingTitle: string;
    grossAmountUsd: number;
    commissionUsd: number;
    partnerShareUsd: number;
    status: string;
  }>
): string {
  const esc = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const header = [
    'Record ID',
    'Date (ISO)',
    'Category',
    'Partner / Source',
    'Booking / Item',
    'Gross Amount (USD)',
    'App Commission (USD)',
    'Partner Net Share (USD)',
    'Status',
  ].join(',');
  const lines = rows.map((r) =>
    [
      esc(r.id),
      esc(r.dateIso),
      esc(r.category),
      esc(r.sourceSite),
      esc(r.bookingTitle),
      r.grossAmountUsd.toFixed(2),
      r.commissionUsd.toFixed(2),
      r.partnerShareUsd.toFixed(2),
      esc(r.status),
    ].join(',')
  );
  return [header, ...lines].join('\n');
}
