import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Globe2,
  QrCode,
  Radio,
  ShieldCheck,
  Signal,
  Smartphone,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import {
  COUNTRY_CONFIGS,
  getCountryConfig,
  resolveCountryCode,
} from '../config/countryConfig';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import { CURATED_ESIM_PLANS } from '../data/fieldToolkitData';
import { GLOBAL_CITIES } from '../data/globalData';
import { EXTENDED_GLOBAL_ESIM_PLANS } from '../data/phaseUpgradesData';
import type { EsimPlanItem } from '../types';
import { OfflineBadge } from './OfflineBadge';
import { formatCurrencyAmount } from '../utils/localization';

export interface ActivatedEsimRecord {
  id: string;
  plan: EsimPlanItem;
  activationCode: string;
  purchasedAtIso: string;
  countryName: string;
}

interface GlobalEsimHubProps {
  selectedCityId: string;
  currentUserUid: string;
  walletBalanceUsd: number;
  isOnline?: boolean;
  onPurchaseEsim: (plan: EsimPlanItem) => Promise<{ activationCode: string }>;
  onOpenWalletDeposit?: () => void;
  compact?: boolean;
}

const REGIONAL_PACKS: EsimPlanItem[] = [
  {
    id: 'esim-global-universal',
    cityId: 'global',
    regionLabel: 'Global Universal (140+ Countries)',
    carrier: 'Navia Roam · Multi-IMSI Global',
    dataLabel: '5 GB High-Speed',
    validityDays: 30,
    priceUsd: 26,
    networkSpeed: '5G',
    hotspotAllowed: true,
  },
  {
    id: 'esim-global-nomad',
    cityId: 'global',
    regionLabel: 'Global Nomad Worldwide',
    carrier: 'Navia Roam · Global Tier-1',
    dataLabel: '20 GB High-Speed',
    validityDays: 30,
    priceUsd: 48,
    networkSpeed: '5G',
    hotspotAllowed: true,
  },
  {
    id: 'esim-reg-europe',
    cityId: 'london',
    regionLabel: 'Europe & UK (39 Countries All-Inclusive)',
    carrier: 'Vodafone & Orange Europe 5G',
    dataLabel: '15 GB Euro-Roam',
    validityDays: 30,
    priceUsd: 21,
    networkSpeed: '5G',
    hotspotAllowed: true,
  },
  {
    id: 'esim-reg-africa',
    cityId: 'nairobi',
    regionLabel: 'Africa Safari Corridor (18 Countries)',
    carrier: 'Safaricom & MTN Regional 5G',
    dataLabel: '12 GB Safari Pack',
    validityDays: 30,
    priceUsd: 24,
    networkSpeed: '5G',
    hotspotAllowed: true,
  },
  {
    id: 'esim-reg-apac',
    cityId: 'tokyo',
    regionLabel: 'Asia-Pacific Explorer (16 Countries)',
    carrier: 'Docomo & Singtel APAC 5G',
    dataLabel: '10 GB APAC Data',
    validityDays: 30,
    priceUsd: 22,
    networkSpeed: '5G',
    hotspotAllowed: true,
  },
  {
    id: 'esim-reg-latam',
    cityId: 'global',
    regionLabel: 'Americas & Caribbean (22 Countries)',
    carrier: 'Claro & AT&T Americas 5G',
    dataLabel: '10 GB Pan-American',
    validityDays: 30,
    priceUsd: 25,
    networkSpeed: '5G',
    hotspotAllowed: true,
  },
];

const LOCAL_CARRIER_HINTS: Record<string, string> = {
  KE: 'Safaricom 5G / Airtel Kenya',
  UG: 'MTN Uganda / Airtel 5G',
  TZ: 'Vodacom Tanzania / Airtel',
  ZA: 'Vodacom SA / MTN 5G',
  NG: 'MTN Nigeria / Airtel 5G',
  GB: 'Vodafone UK / EE 5G',
  US: 'T-Mobile / AT&T 5G',
  FR: 'Orange France / Free 5G',
  DE: 'Telekom / Vodafone 5G',
  IT: 'TIM / Vodafone Italia 5G',
  ES: 'Movistar / Orange España 5G',
  JP: 'NTT Docomo / SoftBank 5G',
  AE: 'du / e& (Etisalat) 5G',
  TH: 'AIS / True 5G Thailand',
  ID: 'Telkomsel 5G / Indosat',
  IN: 'Jio / Airtel 5G India',
  BR: 'Vivo / Claro Brasil 5G',
  TR: 'Turkcell / Vodafone TR 5G',
  CN: 'China Mobile / China Unicom 5G',
};

export function GlobalEsimHub({
  selectedCityId,
  currentUserUid,
  walletBalanceUsd,
  isOnline = true,
  onPurchaseEsim,
  onOpenWalletDeposit,
  compact = false,
}: GlobalEsimHubProps) {
  const { userCurrency, fxRates } = useGlobalPreferences();
  const passesStorageKey = `vg_esim_passes_v1_${currentUserUid || 'guest'}`;

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const allCountries = useMemo(
    () =>
      Object.values(COUNTRY_CONFIGS).sort((a, b) =>
        a.countryName.localeCompare(b.countryName)
      ),
    []
  );

  const [targetCountryCode, setTargetCountryCode] = useState<string>(() =>
    resolveCountryCode(activeCity.country)
  );
  useEffect(() => {
    setTargetCountryCode(resolveCountryCode(activeCity.country));
  }, [activeCity.country]);

  const targetCountry = useMemo(
    () => COUNTRY_CONFIGS[targetCountryCode] || getCountryConfig(activeCity.country),
    [targetCountryCode, activeCity.country]
  );

  const [activeTab, setActiveTab] = useState<'destination' | 'regional' | 'my_passes'>('destination');
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<ActivatedEsimRecord | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Stored activated passes for offline presentation
  const [activatedPasses, setActivatedPasses] = useState<ActivatedEsimRecord[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(passesStorageKey);
      return raw ? (JSON.parse(raw) as ActivatedEsimRecord[]) : [];
    } catch {
      return [];
    }
  });

  const savePassLocally = (record: ActivatedEsimRecord) => {
    setActivatedPasses((prev) => {
      const updated = [record, ...prev.filter((p) => p.id !== record.id)];
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(passesStorageKey, JSON.stringify(updated.slice(0, 20)));
        } catch {
          // Ignore storage quota
        }
      }
      return updated;
    });
  };

  // Build country-specific plans dynamically if not already curated
  const destinationPlans = useMemo<EsimPlanItem[]>(() => {
    const curatedMatches = [
      ...CURATED_ESIM_PLANS.filter((p) => p.cityId === activeCity.id),
      ...EXTENDED_GLOBAL_ESIM_PLANS.filter((p) => p.cityId === activeCity.id),
    ];
    if (curatedMatches.length >= 2 && targetCountry.countryName === activeCity.country) {
      return curatedMatches;
    }

    const carrierName =
      LOCAL_CARRIER_HINTS[targetCountry.countryCode] ||
      `${targetCountry.countryName} National Telecom`;

    return [
      {
        id: `esim_${targetCountry.countryCode.toLowerCase()}_5gb`,
        cityId: activeCity.id,
        regionLabel: `${targetCountry.countryName} Local Data`,
        carrier: `${carrierName} · Navia Connect`,
        dataLabel: '5 GB High-Speed Data',
        validityDays: 7,
        priceUsd: 11,
        networkSpeed: '5G',
        hotspotAllowed: true,
      },
      {
        id: `esim_${targetCountry.countryCode.toLowerCase()}_15gb`,
        cityId: activeCity.id,
        regionLabel: `${targetCountry.countryName} Holiday Pack`,
        carrier: `${carrierName} · Navia Pro`,
        dataLabel: '15 GB High-Speed Data',
        validityDays: 30,
        priceUsd: 19,
        networkSpeed: '5G',
        hotspotAllowed: true,
      },
      {
        id: `esim_${targetCountry.countryCode.toLowerCase()}_unlim`,
        cityId: activeCity.id,
        regionLabel: `${targetCountry.countryName} Nomad Pass`,
        carrier: `${carrierName} · Unlimited Roam`,
        dataLabel: 'Unlimited 5G Data + Hotspot',
        validityDays: 30,
        priceUsd: 34,
        networkSpeed: '5G',
        hotspotAllowed: true,
      },
    ];
  }, [activeCity.id, activeCity.country, targetCountry]);

  const handleBuy = async (plan: EsimPlanItem) => {
    if (busyPlanId) return;
    setPurchaseError(null);
    setBusyPlanId(plan.id);
    try {
      const res = await onPurchaseEsim(plan);
      const record: ActivatedEsimRecord = {
        id: `pass_${Date.now()}`,
        plan,
        activationCode: res.activationCode,
        purchasedAtIso: new Date().toISOString(),
        countryName: targetCountry.countryName,
      };
      savePassLocally(record);
      setActiveReceipt(record);
    } catch (err) {
      setPurchaseError(
        err instanceof Error ? err.message : 'Unable to complete eSIM activation.'
      );
    } finally {
      setBusyPlanId(null);
    }
  };

  const copyActivationCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  return (
    <section
      aria-label="Global eSIM and Connectivity Hub"
      className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A]/95 p-5 sm:p-6 space-y-5"
    >
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0D9488] dark:text-teal-300">
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>Global eSIM &amp; High-Speed Connectivity Hub</span>
            <span className="text-slate-400">·</span>
            <OfflineBadge
              label={isOnline ? 'Pre-Arrival Ready' : 'Saved Passes Offline'}
              compact
            />
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1D3A] dark:text-white">
            Instant 5G/LTE Data Plans · {targetCountry.countryName} &amp; 140+ Countries
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Zero physical SIM swap. Purchase and install before arrival using your Navia Spending Wallet (${walletBalanceUsd.toFixed(2)} USD available).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={targetCountryCode}
            onChange={(e) => setTargetCountryCode(e.target.value)}
            aria-label="Destination country for eSIM"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
          >
            {allCountries.map((c) => (
              <option key={c.countryCode} value={c.countryCode}>
                {c.countryName} ({c.countryCode})
              </option>
            ))}
          </select>

          {onOpenWalletDeposit && walletBalanceUsd < 15 && (
            <button
              type="button"
              onClick={onOpenWalletDeposit}
              className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Top Up Wallet
            </button>
          )}
        </div>
      </div>

      {purchaseError && (
        <div className="p-3 rounded-xl border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/25 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2">
          <span>{purchaseError}</span>
          <button
            type="button"
            onClick={() => setPurchaseError(null)}
            className="font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Pre-Arrival Instructions Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl border border-teal-200/60 dark:border-teal-500/20 bg-teal-50/50 dark:bg-teal-950/15 text-xs">
        <div className="flex items-start gap-2">
          <Signal className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-[#0B1D3A] dark:text-white">
              1. Keep Primary SIM Active
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              Leave home line active for 2FA SMS &amp; bank logins, turning mobile data roaming OFF on it.
            </div>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <QrCode className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-[#0B1D3A] dark:text-white">
              2. Add Navia eSIM Pre-Arrival
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              Scan SM-DP+ QR in SIM Manager before departure. Set Navia eSIM as the Mobile Data line.
            </div>
          </div>
        </div>
        <div className="flex items-start gap-2">
          <Zap className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-[#0B1D3A] dark:text-white">
              3. Automatic Landing Connect
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              Turn Data Roaming ON solely on the Navia eSIM line to attach to local {targetCountry.countryName} towers.
            </div>
          </div>
        </div>
      </div>

      {/* Section Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('destination')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              activeTab === 'destination'
                ? 'bg-[#0D9488] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#102A52]'
            }`}
          >
            {targetCountry.countryName} Local Packs
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('regional')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              activeTab === 'regional'
                ? 'bg-[#0D9488] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#102A52]'
            }`}
          >
            Regional &amp; Global Universal
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('my_passes')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition inline-flex items-center gap-1.5 ${
              activeTab === 'my_passes'
                ? 'bg-[#0D9488] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#102A52]'
            }`}
          >
            <span>My Activated eSIMs</span>
            {activatedPasses.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-black text-[10px] font-bold font-mono">
                {activatedPasses.length}
              </span>
            )}
          </button>
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
          Prices displayed in {userCurrency}
        </div>
      </div>

      {/* Plan Cards Grid */}
      {activeTab === 'destination' && (
        <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-4`}>
          {destinationPlans.map((plan) => {
            const isBusy = busyPlanId === plan.id;
            return (
              <div
                key={plan.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/70 dark:bg-[#061021]/80 flex flex-col justify-between gap-3 hover:border-[#0D9488] transition"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#0D9488] dark:text-teal-300">
                    <span>{plan.regionLabel}</span>
                    <span className="px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-200 font-mono">
                      {plan.networkSpeed}
                    </span>
                  </div>
                  <div className="font-bold text-sm text-[#0B1D3A] dark:text-white">
                    {plan.carrier}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    {plan.dataLabel} · {plan.validityDays} Days
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {plan.hotspotAllowed ? 'Hotspot & Tethering included' : 'Personal device data'}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-base font-bold font-mono tabular-nums text-[#0B1D3A] dark:text-white">
                      {formatCurrencyAmount(plan.priceUsd, userCurrency, fxRates)}
                    </div>
                    {userCurrency !== 'USD' && (
                      <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                        ${plan.priceUsd.toFixed(2)} USD
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleBuy(plan)}
                    className="px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isBusy ? 'Activating...' : 'Activate Now'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'regional' && (
        <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-4`}>
          {REGIONAL_PACKS.map((plan) => {
            const isBusy = busyPlanId === plan.id;
            return (
              <div
                key={plan.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/70 dark:bg-[#061021]/80 flex flex-col justify-between gap-3 hover:border-[#0D9488] transition"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#0D9488] dark:text-teal-300">
                    <span>{plan.regionLabel}</span>
                    <span className="px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-200 font-mono">
                      {plan.networkSpeed}
                    </span>
                  </div>
                  <div className="font-bold text-sm text-[#0B1D3A] dark:text-white">
                    {plan.carrier}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                    {plan.dataLabel} · {plan.validityDays} Days
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Seamless cross-border switching across member countries
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-base font-bold font-mono tabular-nums text-[#0B1D3A] dark:text-white">
                      {formatCurrencyAmount(plan.priceUsd, userCurrency, fxRates)}
                    </div>
                    {userCurrency !== 'USD' && (
                      <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                        ${plan.priceUsd.toFixed(2)} USD
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleBuy(plan)}
                    className="px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isBusy ? 'Activating...' : 'Activate Pack'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'my_passes' && (
        <div className="space-y-3">
          {activatedPasses.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl space-y-2">
              <QrCode className="w-8 h-8 mx-auto text-slate-400" />
              <div className="font-bold text-sm text-[#0B1D3A] dark:text-white">
                No Activated eSIM Passes Yet
              </div>
              <p>
                When you activate any country or regional eSIM, your SM-DP+ QR code and credentials are saved here permanently for offline airport access.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activatedPasses.map((pass) => (
                <div
                  key={pass.id}
                  className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Ready For Travel · {pass.countryName}</span>
                      </div>
                      <div className="font-bold text-sm text-[#0B1D3A] dark:text-white mt-0.5">
                        {pass.plan.carrier}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {pass.plan.dataLabel} · {pass.plan.validityDays} Days Validity
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveReceipt(pass)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Show QR
                    </button>
                  </div>

                  <div className="p-2.5 rounded-lg bg-white dark:bg-[#061021] border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      SM-DP+ Activation Code (Offline Cached)
                    </div>
                    <div className="font-mono font-bold text-xs text-[#0B1D3A] dark:text-white break-all">
                      {pass.activationCode}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* QR Code Presentation Modal */}
      {activeReceipt && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-teal-500/30 bg-white dark:bg-[#0B1D3A] p-6 space-y-4 shadow-2xl text-left">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                <ShieldCheck className="w-5 h-5 shrink-0" />
                <span>eSIM Successfully Provisioned</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <h4 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white">
                {activeReceipt.plan.carrier}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {activeReceipt.plan.dataLabel} · {activeReceipt.plan.validityDays} Days · {activeReceipt.countryName}
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 space-y-3 text-center">
              <div className="flex justify-center">
                <OfflineBadge label="Offline Airport Pass Cached" compact />
              </div>
              <QrCode className="w-24 h-24 mx-auto text-[#0B1D3A] dark:text-teal-300" />
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                LPA SM-DP+ Address &amp; Activation Code
              </div>
              <div className="font-mono text-xs font-bold text-[#0B1D3A] dark:text-white break-all px-2 py-1.5 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                {activeReceipt.activationCode}
              </div>
              <button
                type="button"
                onClick={() => void copyActivationCode(activeReceipt.activationCode)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer hover:border-[#0D9488]"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Copied LPA String</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Activation Code</span>
                  </>
                )}
              </button>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
              <div className="font-semibold text-[#0B1D3A] dark:text-white">Installation Guide:</div>
              <p>• iOS: Settings &gt; Cellular &gt; Add eSIM &gt; Use QR Code.</p>
              <p>• Android: Settings &gt; Network &amp; Internet &gt; SIMs &gt; Add eSIM &gt; Scan QR.</p>
            </div>

            <button
              type="button"
              onClick={() => setActiveReceipt(null)}
              className="w-full py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold cursor-pointer"
            >
              Done &amp; Saved
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
