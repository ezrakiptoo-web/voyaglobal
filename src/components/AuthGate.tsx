import { useState } from 'react';
import { Bot, Building2, Globe, HardDrive, Moon, ShieldCheck, Sun, UserCheck, WifiOff } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { IMG_HAPPY_TRAVELERS, IMG_HERO_PENTHOUSE } from '../data/globalData';
import { SUPPORTED_LANGUAGES, getT } from '../i18n/translations';
import type { ThemeMode } from '../types';

export type LoginEntryRole = 'traveler' | 'business';

interface AuthGateProps {
  onSignIn: (role: LoginEntryRole) => Promise<void>;
  theme: ThemeMode;
  onToggleTheme: () => void;
  language: string;
  onChangeLanguage: (lang: string) => void;
  error: string | null;
  onOpenChatbot?: () => void;
  isOnline?: boolean;
  hasOfflineCache?: boolean;
  onOpenOfflineVault?: () => void;
}

export function AuthGate({
  onSignIn,
  theme,
  onToggleTheme,
  language,
  onChangeLanguage,
  error,
  onOpenChatbot,
  isOnline = true,
  hasOfflineCache = false,
  onOpenOfflineVault,
}: AuthGateProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [entryRole, setEntryRole] = useState<LoginEntryRole>('traveler');
  const t = getT(language);

  const handleLogin = async () => {
    setSigningIn(true);
    try {
      await onSignIn(entryRole);
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-transparent text-neutral-950 dark:text-neutral-100 flex flex-col">
      {/* Minimal 3-Zone Top Bar */}
      <header className="w-full border-b border-orange-200/80 dark:border-orange-500/20 bg-white/90 dark:bg-black/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <BrandLogo />
          <div className="hidden md:flex items-center gap-6 text-sm text-neutral-600 dark:text-neutral-300">
            <span className="whitespace-nowrap">Stays &amp; Penthouses</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Maps &amp; Aviation</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Business Ads &amp; M-Pesa</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <label className="sr-only" htmlFor="gate-lang">
              Language
            </label>
            <div className="inline-flex items-center gap-1.5 border border-neutral-200 dark:border-orange-500/25 rounded-lg px-2.5 py-1.5 bg-white dark:bg-black">
              <Globe className="w-4 h-4 text-orange-600 dark:text-orange-400" />
              <select
                id="gate-lang"
                value={language}
                onChange={(e) => onChangeLanguage(e.target.value)}
                className="bg-transparent text-xs font-medium text-neutral-800 dark:text-neutral-200 focus:outline-none cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-white dark:bg-neutral-950">
                    {l.nativeName}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-orange-400" />
              ) : (
                <Moon className="w-4 h-4 text-orange-600" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <section className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <div className="space-y-4">
            <p className="text-xs font-medium tracking-wide text-orange-600 dark:text-orange-400">
              Verified Global Hospitality, Navigation, Tour Guide &amp; Settlement Platform
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold leading-tight tracking-tight text-neutral-950 dark:text-white [text-wrap:balance]">
              {t.heroTitle}
            </h1>
            <p className="text-base text-neutral-600 dark:text-neutral-300 leading-relaxed max-w-xl">
              {t.heroSubtitle}
            </p>
          </div>

          {/* Security & Sign-in Box */}
          <div className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4 max-w-lg">
            {/* Account Entry Mode Selector */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-orange-500/20">
              <button
                type="button"
                onClick={() => setEntryRole('traveler')}
                className={`py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  entryRole === 'traveler'
                    ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5 text-orange-500" />
                <span>Traveler Sign-In</span>
              </button>
              <button
                type="button"
                onClick={() => setEntryRole('business')}
                className={`py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  entryRole === 'business'
                    ? 'bg-orange-600 text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Company Owner Login</span>
              </button>
            </div>

            <div className="flex items-start gap-3">
              {entryRole === 'business' ? (
                <Building2 className="w-5 h-5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
              ) : (
                <ShieldCheck className="w-5 h-5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
              )}
              <div>
                <h2 className="font-display text-lg font-semibold text-neutral-950 dark:text-neutral-100">
                  {entryRole === 'business'
                    ? 'Company Owner & Business Advertising Portal'
                    : t.signInTitle}
                </h2>
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-0.5">
                  {entryRole === 'business'
                    ? 'Sign in to register your company, publish ads & promos, and reply to customer comments directly.'
                    : 'Protected by Firebase Google Authentication, optional 6-digit TOTP 2FA, and verified transaction ledgers.'}
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleLogin}
              disabled={signingIn}
              className="w-full py-3 px-5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
            >
              <span>
                {signingIn
                  ? 'Verifying session...'
                  : entryRole === 'business'
                    ? 'Continue with Google as Company Owner'
                    : t.signInBtn}
              </span>
            </button>

            {onOpenChatbot && (
              <button
                type="button"
                onClick={onOpenChatbot}
                className="w-full py-2.5 px-4 rounded-lg border border-orange-500/35 bg-orange-50/70 dark:bg-orange-950/30 hover:bg-orange-100 dark:hover:bg-orange-950/50 text-orange-800 dark:text-orange-300 font-medium text-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                <Bot className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <span>Ask Navia AI</span>
              </button>
            )}

            {hasOfflineCache && onOpenOfflineVault && (
              <button
                type="button"
                onClick={onOpenOfflineVault}
                className="w-full py-2.5 px-4 rounded-lg border border-neutral-300 dark:border-orange-500/35 bg-neutral-100 dark:bg-neutral-900 hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-900 dark:text-neutral-100 font-medium text-xs transition-colors cursor-pointer flex items-center justify-center gap-2"
              >
                {isOnline ? (
                  <HardDrive className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                ) : (
                  <WifiOff className="w-4 h-4 text-amber-500" />
                )}
                <span>
                  {isOnline
                    ? 'Open Cached Offline Travel Vault'
                    : 'No Internet — Open Offline Travel Vault'}
                </span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-4 pt-2 max-w-lg text-sm">
            <div className="border-t border-neutral-200 dark:border-orange-500/25 pt-3">
              <div className="font-mono font-semibold text-neutral-950 dark:text-orange-300 tabular-nums">
                $2 / week
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Yield above $500 saved
              </div>
            </div>
            <div className="border-t border-neutral-200 dark:border-orange-500/25 pt-3">
              <div className="font-mono font-semibold text-neutral-950 dark:text-orange-300 tabular-nums">
                $0.50 / 2 wks
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Yield up to $500 saved
              </div>
            </div>
            <div className="border-t border-neutral-200 dark:border-orange-500/25 pt-3">
              <div className="font-mono font-semibold text-neutral-950 dark:text-orange-300 tabular-nums">
                M-Pesa
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Global admin payouts
              </div>
            </div>
          </div>
        </section>

        <aside className="lg:col-span-6 flex flex-col gap-4">
          <div className="relative flex-1 rounded-2xl overflow-hidden border border-neutral-200 dark:border-orange-500/25 bg-gradient-to-br from-neutral-900 to-black min-h-[240px]">
            <img
              src={IMG_HERO_PENTHOUSE}
              alt="Luxury glass penthouse terrace overlooking coastal city skyline at dusk"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
            <div className="absolute bottom-0 inset-x-0 p-5 sm:p-6 text-white">
              <p className="text-xs text-orange-400 font-medium">
                Worldwide Hospitality &amp; Mobility Network
              </p>
              <p className="font-display text-lg font-semibold mt-1">
                Airbnbs, sky penthouses, private villas, executive cabs, car hire, airports &amp; helicopters.
              </p>
            </div>
          </div>

          <div className="relative flex-1 rounded-2xl overflow-hidden border border-neutral-200 dark:border-orange-500/25 bg-gradient-to-br from-neutral-900 to-black min-h-[240px]">
            <img
              src={IMG_HAPPY_TRAVELERS}
              alt="Smiling group of happy travelers rolling luggage together along a sunlit coastal promenade"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
            <div className="absolute bottom-0 inset-x-0 p-5 sm:p-6 text-white">
              <p className="text-xs text-orange-400 font-medium">
                Global Traveler Community &amp; Journeys
              </p>
              <p className="font-display text-lg font-semibold mt-1">
                Explore destinations with friends, share verified ratings, and coordinate smooth group trips.
              </p>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
