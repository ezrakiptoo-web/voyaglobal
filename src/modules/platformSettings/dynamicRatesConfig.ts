import type { SubscriptionTier } from '../../types';

/**
 * Dynamic Platform Rates, Escrow, Protection, Creator Share, Community Fund & Plan Limits.
 * Configurable live from the Owner Bar (`AdminSettlements`) and persisted cleanly.
 * No money math is hardcoded inside UI components — all features read from these helpers.
 */

export interface PlatformDynamicConfig {
  escrowAutoReleaseHours: number;
  protectionClaimWindowHours: number;
  protectionMaxClaimUsd: number;
  protectionReserveAllocationPct: number;
  creatorCommissionSharePct: number;
  communityFundRatePct: number;
  studentDiscountPct: number;
  seniorDiscountPct: number;
  residentDiscountPct: number;
  verifiedMinRating: number;
  dailyAiLimitFree: number;
  dailyAiLimitExplorer: number;
  dailyAiLimitPremium: number;
  dailyAiLimitTripPass: number;
  maxCallDurationMinsFree: number;
  maxGroupCallParticipants: number;
  familyWalletDailySpendCapUsd: number;
  familyExternalWithdrawalCoolingHours: number;
  freeDailyTranslationLimit: number;
  freeVaultDocLimit: number;
  explorerVaultDocLimit: number;
  explorerGroupChatMaxMembers: number;
  quoteExpiryHoursDefault: number;
  dailyNewChatsCapNewAccount: number;
}

export const DEFAULT_PLATFORM_CONFIG: PlatformDynamicConfig = {
  escrowAutoReleaseHours: 48,
  protectionClaimWindowHours: 72,
  protectionMaxClaimUsd: 5000,
  protectionReserveAllocationPct: 2.5,
  creatorCommissionSharePct: 3.0,
  communityFundRatePct: 1.0,
  studentDiscountPct: 10,
  seniorDiscountPct: 12,
  residentDiscountPct: 15,
  verifiedMinRating: 4.5,
  dailyAiLimitFree: 10,
  dailyAiLimitExplorer: 50,
  dailyAiLimitPremium: 500,
  dailyAiLimitTripPass: 80,
  maxCallDurationMinsFree: 30,
  maxGroupCallParticipants: 8,
  familyWalletDailySpendCapUsd: 1500,
  familyExternalWithdrawalCoolingHours: 24,
  freeDailyTranslationLimit: 20,
  freeVaultDocLimit: 5,
  explorerVaultDocLimit: 50,
  explorerGroupChatMaxMembers: 20,
  quoteExpiryHoursDefault: 48,
  dailyNewChatsCapNewAccount: 8,
};

const STORAGE_KEY = 'vg_platform_dynamic_config_v1';
const COUNTRY_FEATURE_KEY = 'vg_country_feature_switches_v1';
export const PLATFORM_CONFIG_EVENT = 'vg:platform-config-updated';

export interface CountryModuleFlags {
  messageCenter: boolean;
  payInChat: boolean;
  travelVault: boolean;
}

export function loadCountryModuleFlags(): Record<string, CountryModuleFlags> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(COUNTRY_FEATURE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, CountryModuleFlags>) : {};
  } catch {
    return {};
  }
}

export function saveCountryModuleFlags(
  map: Record<string, CountryModuleFlags>
): Record<string, CountryModuleFlags> {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(COUNTRY_FEATURE_KEY, JSON.stringify(map));
      window.dispatchEvent(new CustomEvent(PLATFORM_CONFIG_EVENT, { detail: map }));
    } catch {
      // Ignore quota failures
    }
  }
  return map;
}

export function isCountryModuleEnabled(
  countryName: string,
  moduleKey: keyof CountryModuleFlags
): boolean {
  const all = loadCountryModuleFlags();
  const entry = all[countryName];
  if (!entry) return true;
  return entry[moduleKey] !== false;
}

export function loadPlatformConfig(): PlatformDynamicConfig {
  if (typeof window === 'undefined') return DEFAULT_PLATFORM_CONFIG;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PLATFORM_CONFIG;
    const parsed = JSON.parse(raw) as Partial<PlatformDynamicConfig>;
    return {
      ...DEFAULT_PLATFORM_CONFIG,
      ...Object.fromEntries(
        Object.entries(parsed).filter(([, val]) => typeof val === 'number' && Number.isFinite(val))
      ),
    } as PlatformDynamicConfig;
  } catch {
    return DEFAULT_PLATFORM_CONFIG;
  }
}

export function savePlatformConfig(next: PlatformDynamicConfig): PlatformDynamicConfig {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(PLATFORM_CONFIG_EVENT, { detail: next }));
    } catch {
      // Ignore quota failures
    }
  }
  return next;
}

/**
 * Separates the Community Fund contribution line on every booking receipt from configurable Owner rates.
 */
export function calculateCommunityFundAllocationUsd(
  grossAmountUsd: number,
  cfg: PlatformDynamicConfig = loadPlatformConfig()
): { ratePct: number; amountUsd: number } {
  const ratePct = Math.max(0, Math.min(10, cfg.communityFundRatePct));
  const amountUsd = Number(((Math.max(0, grossAmountUsd) * ratePct) / 100).toFixed(2));
  return { ratePct, amountUsd };
}

/**
 * Computes Creator Diary referral share on tagged bookings.
 */
export function calculateCreatorShareUsd(
  grossAmountUsd: number,
  cfg: PlatformDynamicConfig = loadPlatformConfig()
): { sharePct: number; payoutUsd: number } {
  const sharePct = Math.max(0, Math.min(15, cfg.creatorCommissionSharePct));
  const payoutUsd = Number(((Math.max(0, grossAmountUsd) * sharePct) / 100).toFixed(2));
  return { sharePct, payoutUsd };
}

/**
 * Computes Guarantee Protection Reserve funding per booking commission.
 */
export function calculateProtectionReserveDrawUsd(
  commissionUsd: number,
  cfg: PlatformDynamicConfig = loadPlatformConfig()
): number {
  const rate = Math.max(0, Math.min(25, cfg.protectionReserveAllocationPct));
  return Math.max(0.1, Number(((Math.max(0, commissionUsd) * rate) / 100).toFixed(2)));
}

/**
 * Computes verified traveler ID discount (Student / Senior / Resident).
 */
export type TravelerDiscountTier = 'none' | 'student' | 'senior' | 'resident';

export function getDiscountPctForTier(
  tier: TravelerDiscountTier,
  cfg: PlatformDynamicConfig = loadPlatformConfig()
): number {
  if (tier === 'student') return Math.max(0, Math.min(40, cfg.studentDiscountPct));
  if (tier === 'senior') return Math.max(0, Math.min(40, cfg.seniorDiscountPct));
  if (tier === 'resident') return Math.max(0, Math.min(50, cfg.residentDiscountPct));
  return 0;
}

export function getDailyAiQuestionLimit(
  tier: SubscriptionTier | 'trip_pass',
  cfg: PlatformDynamicConfig = loadPlatformConfig()
): number {
  if (tier === 'vip') return cfg.dailyAiLimitPremium;
  if (tier === 'plus') return cfg.dailyAiLimitExplorer;
  if (tier === 'trip_pass') return cfg.dailyAiLimitTripPass;
  return cfg.dailyAiLimitFree;
}

export function getVaultDocLimit(
  tier: SubscriptionTier,
  cfg: PlatformDynamicConfig = loadPlatformConfig()
): number {
  if (tier === 'vip') return 10000;
  if (tier === 'plus') return Math.max(10, cfg.explorerVaultDocLimit);
  return Math.max(1, cfg.freeVaultDocLimit);
}

