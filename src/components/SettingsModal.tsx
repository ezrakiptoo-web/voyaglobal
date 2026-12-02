import { useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Download,
  Eye,
  Globe,
  HardDrive,
  Moon,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../i18n/translations';
import { PASSPORT_OPTIONS, SUPPORTED_CURRENCIES } from '../config/countryConfig';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import { formatBytesCompact } from '../utils/offlineCache';
import { normalizeMpesaPhoneInput } from '../utils/mpesa';
import { isValidPayPalEmail } from '../utils/paypal';
import type {
  DateFormatPref,
  OfflineTravelCache,
  SupportedCurrencyCode,
  ThemeMode,
} from '../types';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  offlineModeEnabled: boolean;
  onToggleOfflineMode: (next: boolean) => Promise<void>;
  offlineCache: OfflineTravelCache | null;
  offlineCacheBytes: number;
  savedMapsCount?: number;
  savedRoutesCount?: number;
  offlineMapsBytes?: number;
  isOnline: boolean;
  onRefreshOfflineCache: () => void;
  onClearOfflineCache: () => void;
  onOpenOfflineVault: () => void;
  onSaveAllOfflineMaps?: () => void;
  onOpenOfflineMaps?: () => void;
  language: string;
  onChangeLanguage: (lang: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  twoFactorEnabled: boolean;
  onOpenSecuritySettings: () => void;
  paymentPinEnabled?: boolean;
  onOpenPinPasswordModal?: (tab?: 'pin' | 'password') => void;
  savedMpesaPhone: string;
  onOpenMpesaConnect: () => void;
  savedPaypalEmail: string;
  upgradePayoutChannel: 'paypal' | 'mpesa';
  onOpenPayPalConnect: () => void;
  accessibilityPrefs?: {
    largeText?: boolean;
    highContrast?: boolean;
    audioBlindMode?: boolean;
  };
  onUpdateAccessibilityPrefs?: (next: {
    largeText?: boolean;
    highContrast?: boolean;
    audioBlindMode?: boolean;
  }) => Promise<void>;
  onExportUserData?: () => void;
  onDeleteUserAccountData?: () => Promise<void>;
}

export function SettingsModal({
  open,
  onClose,
  offlineModeEnabled,
  onToggleOfflineMode,
  offlineCache,
  offlineCacheBytes,
  savedMapsCount = 0,
  savedRoutesCount = 0,
  offlineMapsBytes = 0,
  isOnline,
  onRefreshOfflineCache,
  onClearOfflineCache,
  onOpenOfflineVault,
  onSaveAllOfflineMaps,
  onOpenOfflineMaps,
  language,
  onChangeLanguage,
  theme,
  onToggleTheme,
  twoFactorEnabled,
  onOpenSecuritySettings,
  paymentPinEnabled = false,
  onOpenPinPasswordModal,
  savedMpesaPhone,
  onOpenMpesaConnect,
  savedPaypalEmail,
  upgradePayoutChannel,
  onOpenPayPalConnect,
  accessibilityPrefs = {},
  onUpdateAccessibilityPrefs,
  onExportUserData,
  onDeleteUserAccountData,
}: SettingsModalProps) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const {
    userCurrency,
    setUserCurrency,
    distanceUnit,
    setDistanceUnit,
    temperatureUnit,
    setTemperatureUnit,
    timeFormat,
    setTimeFormat,
    dateFormat,
    setDateFormat,
    passportCountry,
    setPassportCountry,
  } = useGlobalPreferences();

  if (!open) return null;

  const flightsCount = offlineCache?.flights.length ?? 0;
  const lodgingCount = offlineCache?.lodging.length ?? 0;
  const mobilityCount = offlineCache?.transportAndPasses.length ?? 0;
  const guidesAndPlansCount =
    (offlineCache?.cityGuides.length ?? 0) + (offlineCache?.tripPlans.length ?? 0);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Traveler Settings & Offline Mode"
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 px-6 py-4 border-b border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-neutral-950 dark:text-white">
              Traveler Settings
            </h2>
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Offline local storage cache, display preferences, and account protection
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-950 dark:hover:text-white hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Offline Mode Section */}
          <section className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                  <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                    Offline Mode (Local Device Cache)
                  </h3>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Automatically save booked flights, hotel addresses, GPS coordinates, dispatch numbers, and emergency contacts to browser local storage for access without internet.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={offlineModeEnabled}
                aria-label="Toggle Offline Mode"
                onClick={() => void onToggleOfflineMode(!offlineModeEnabled)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
                  offlineModeEnabled
                    ? 'bg-orange-600'
                    : 'bg-neutral-300 dark:bg-neutral-700'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-200 ${
                    offlineModeEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Connection & Cache Status Bar */}
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {isOnline ? (
                    <>
                      <Wifi className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-700 dark:text-emerald-400">
                        Online · Live Sync Active
                      </span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span className="text-amber-700 dark:text-amber-400">
                        No Internet · Local Storage Mode
                      </span>
                    </>
                  )}
                </span>

                <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                  {offlineCache
                    ? `${formatBytesCompact(offlineCacheBytes)} cached · ${new Date(
                        offlineCache.cachedAtMs
                      ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : 'No local cache stored'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-neutral-200/80 dark:border-neutral-800 text-xs">
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Flights
                  </div>
                  <div className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                    {flightsCount}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Hotel Addresses
                  </div>
                  <div className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                    {lodgingCount}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Transport &amp; Passes
                  </div>
                  <div className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                    {mobilityCount}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Plans &amp; SOS Cities
                  </div>
                  <div className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                    {guidesAndPlansCount}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Offline Maps
                  </div>
                  <div className="font-mono font-bold text-orange-600 dark:text-orange-400 tabular-nums mt-0.5">
                    {savedMapsCount} · {savedRoutesCount} rt
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={onOpenOfflineVault}
                  disabled={!offlineCache}
                  className="px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Open Offline Travel Vault
                </button>
                {onOpenOfflineMaps && (
                  <button
                    type="button"
                    onClick={onOpenOfflineMaps}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-orange-300 dark:border-orange-500/35 bg-orange-50 dark:bg-orange-950/30 text-xs font-semibold text-orange-800 dark:text-orange-200 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Offline Maps ({formatBytesCompact(offlineMapsBytes)})</span>
                  </button>
                )}
                {onSaveAllOfflineMaps && (
                  <button
                    type="button"
                    onClick={onSaveAllOfflineMaps}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save All Maps</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRefreshOfflineCache}
                  disabled={!offlineModeEnabled}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:border-orange-400 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sync Cache Now</span>
                </button>
                {(offlineCache || savedMapsCount > 0) && (
                  <button
                    type="button"
                    onClick={onClearOfflineCache}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer whitespace-nowrap ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Cache</span>
                  </button>
                )}
              </div>
            </div>

            {offlineModeEnabled && offlineCache && (
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Offline Mode is active. Your travel passes and hotel addresses stay updated in local storage.
                </span>
              </div>
            )}
          </section>

          {/* Preferences & Security Section */}
          <section className="pt-5 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Preferences &amp; Account Security
            </h3>

            <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-orange-500/20 rounded-xl px-4">
              {/* Language */}
              <div className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-xs">
                  <Globe className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                  <div>
                    <div className="font-medium text-neutral-950 dark:text-white">
                      Interface Language
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Applied across navigation, labels &amp; concierge
                    </div>
                  </div>
                </div>
                <select
                  value={language}
                  onChange={(e) => onChangeLanguage(e.target.value)}
                  aria-label="Settings language selector"
                  className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-900 dark:text-neutral-100 cursor-pointer"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeName} ({l.label})
                    </option>
                  ))}
                </select>
              </div>

              {/* Currency & Passport */}
              <div className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <div className="font-medium text-neutral-950 dark:text-white">
                    Display Currency &amp; Passport
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Live conversion beside local prices · Personalized visa guidance
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={userCurrency}
                    onChange={(e) =>
                      setUserCurrency(e.target.value as SupportedCurrencyCode)
                    }
                    aria-label="Preferred display currency"
                    className="px-2.5 py-1.5 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-900 dark:text-neutral-100 cursor-pointer"
                  >
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} ({c.symbol})
                      </option>
                    ))}
                  </select>
                  <select
                    value={passportCountry}
                    onChange={(e) => setPassportCountry(e.target.value)}
                    aria-label="Traveler passport country"
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-900 dark:text-neutral-100 cursor-pointer"
                  >
                    {PASSPORT_OPTIONS.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Units & Formats */}
              <div className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <div className="font-medium text-neutral-950 dark:text-white">
                    Units &amp; Time Formats
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Distance ({distanceUnit}), Temperature (°{temperatureUnit}), Clock ({timeFormat})
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setDistanceUnit(distanceUnit === 'km' ? 'mi' : 'km')
                    }
                    className="px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black font-mono text-neutral-800 dark:text-neutral-200 cursor-pointer"
                  >
                    {distanceUnit.toUpperCase()}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTemperatureUnit(temperatureUnit === 'C' ? 'F' : 'C')
                    }
                    className="px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black font-mono text-neutral-800 dark:text-neutral-200 cursor-pointer"
                  >
                    °{temperatureUnit}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTimeFormat(timeFormat === '24h' ? '12h' : '24h')
                    }
                    className="px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black font-mono text-neutral-800 dark:text-neutral-200 cursor-pointer"
                  >
                    {timeFormat}
                  </button>
                  <select
                    value={dateFormat}
                    onChange={(e) =>
                      setDateFormat(e.target.value as DateFormatPref)
                    }
                    aria-label="Date format"
                    className="px-2 py-1 text-[11px] font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-800 dark:text-neutral-200 cursor-pointer"
                  >
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                  </select>
                </div>
              </div>

              {/* Theme */}
              <div className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-xs">
                  {theme === 'dark' ? (
                    <Moon className="w-4 h-4 text-orange-400" />
                  ) : (
                    <Sun className="w-4 h-4 text-orange-600" />
                  )}
                  <div>
                    <div className="font-medium text-neutral-950 dark:text-white">
                      Appearance Theme
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Currently using {theme === 'dark' ? 'Dark' : 'Light'} display mode
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                >
                  Switch to {theme === 'dark' ? 'Light' : 'Dark'}
                </button>
              </div>

              {/* PayPal Payout Account */}
              <div className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-xs">
                  <Wallet className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <div>
                    <div className="font-medium text-neutral-950 dark:text-white">
                      PayPal Payout Account
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
                      {isValidPayPalEmail(savedPaypalEmail)
                        ? `Linked: ${savedPaypalEmail}${
                            upgradePayoutChannel === 'paypal' ? ' (Active upgrade target)' : ''
                          }`
                        : 'No PayPal account connected yet'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPayPalConnect();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  {isValidPayPalEmail(savedPaypalEmail) ? 'Manage PayPal' : 'Connect PayPal'}
                </button>
              </div>

              {/* M-Pesa Mobile Money Account */}
              <div className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-xs">
                  <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <div className="font-medium text-neutral-950 dark:text-white">
                      M-Pesa Mobile Money Account
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
                      {savedMpesaPhone.trim()
                        ? normalizeMpesaPhoneInput(savedMpesaPhone).isSampleDefault
                          ? `${savedMpesaPhone} (demo placeholder — update yours)`
                          : `Linked: ${savedMpesaPhone}${
                              upgradePayoutChannel === 'mpesa' ? ' (Active upgrade target)' : ''
                            }`
                        : 'No M-Pesa number connected yet'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMpesaConnect();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  {savedMpesaPhone.trim() ? 'Manage M-Pesa' : 'Connect M-Pesa'}
                </button>
              </div>

              {/* 2FA */}
              <div className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-xs">
                  <ShieldCheck className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                  <div>
                    <div className="font-medium text-neutral-950 dark:text-white">
                      Two-Factor Authentication (2FA)
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {twoFactorEnabled
                        ? 'Enabled for Savings transfers & transaction logs'
                        : 'Optional 6-digit TOTP authenticator protection'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSecuritySettings();
                  }}
                  className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                >
                  {twoFactorEnabled ? 'Manage 2FA' : 'Setup 2FA'}
                </button>
              </div>

              {onOpenPinPasswordModal && (
                <div className="py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5 text-xs">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <div>
                      <div className="font-medium text-neutral-950 dark:text-white">
                        4-Digit Payment PIN &amp; Password Check
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {paymentPinEnabled
                          ? '4-Digit Payment PIN active on transfers · Verify or update password'
                          : 'Set a 4-digit PIN for sending money & check your security password'}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPinPasswordModal('pin');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                    >
                      {paymentPinEnabled ? 'Manage PIN' : 'Set 4-Digit PIN'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPinPasswordModal('password');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                    >
                      Check Password
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Accessibility Controls (Large Text, High Contrast, Blind/Audio Mode) */}
          {onUpdateAccessibilityPrefs && (
            <section className="pt-5 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                  Accessibility &amp; Screen-Reader Audio Mode
                </h3>
              </div>

              <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-orange-500/20 rounded-xl px-4 text-xs">
                {(
                  [
                    {
                      key: 'largeText',
                      label: 'Large Reading Text',
                      desc: 'Scales travel guides, receipts, and buttons up for easier reading',
                    },
                    {
                      key: 'highContrast',
                      label: 'High-Contrast Visual Borders',
                      desc: 'Sharpens bright outdoor sunlight readability across cards',
                    },
                    {
                      key: 'audioBlindMode',
                      label: 'Low-Vision Audio Narration Cue',
                      desc: 'Announces tab switches and SOS coordinates via device voice synthesis',
                    },
                  ] as const
                ).map((item) => {
                  const enabled = Boolean(accessibilityPrefs[item.key]);
                  return (
                    <div key={item.key} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <div className="font-medium text-neutral-950 dark:text-white">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {item.desc}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void onUpdateAccessibilityPrefs({
                            ...accessibilityPrefs,
                            [item.key]: !enabled,
                          })
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                          enabled
                            ? 'bg-orange-600 text-white'
                            : 'border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        {enabled ? 'Enabled' : 'Off'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Privacy & Data Ownership Controls */}
          <section className="pt-5 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
            <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
              Privacy &amp; Data Ownership
            </h3>
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-neutral-600 dark:text-neutral-300">
                  Download a portable JSON archive of your profile, bookings, transactions &amp; offline caches.
                </span>
                {onExportUserData && (
                  <button
                    type="button"
                    onClick={onExportUserData}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-orange-500/30 bg-white dark:bg-neutral-950 font-semibold text-neutral-900 dark:text-white hover:border-orange-500 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-orange-500" />
                    <span>Export My Data JSON</span>
                  </button>
                )}
              </div>

              {onDeleteUserAccountData && (
                <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-neutral-600 dark:text-neutral-400">
                    Erase saved preferences, local caches &amp; reset personal profile data.
                  </span>
                  {!confirmDeleteOpen ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteOpen(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-500/35 text-red-700 dark:text-red-300 font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete My Data</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteOpen(false)}
                        className="px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={deleteBusy}
                        onClick={() => {
                          setDeleteBusy(true);
                          void onDeleteUserAccountData().finally(() => {
                            setDeleteBusy(false);
                            setConfirmDeleteOpen(false);
                            onClose();
                          });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer"
                      >
                        {deleteBusy ? 'Erasing...' : 'Confirm Wipe & Reset'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
