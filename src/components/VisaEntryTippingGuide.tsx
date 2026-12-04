import { useMemo, useState } from 'react';
import { sanitizeHttpUrl } from '../utils/securityValidation';
import {
  AlertCircle,
  BadgeDollarSign,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronRight,
  Compass,
  ExternalLink,
  FileCheck,
  Globe,
  Info,
  Lightbulb,
  MessageSquare,
  Percent,
  Plug,
  Scale,
  ShieldAlert,
  Shirt,
  Sparkles,
  Users,
  UtensilsCrossed,
  Zap,
} from 'lucide-react';
import {
  COUNTRY_CONFIGS,
  PASSPORT_OPTIONS,
  getCountryConfig,
  resolveCountryCode,
  resolvePassportGroup,
} from '../config/countryConfig';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import { formatCurrencyAmount } from '../utils/localization';
import { ENTRY_REQUIREMENT_GUIDES } from '../data/coveredHubData';
import { CITY_ETIQUETTE_GUIDES } from '../data/etiquetteGuides';
import { GLOBAL_CITIES } from '../data/globalData';
import { FAIR_PRICE_SCAM_GUIDES } from '../data/phaseUpgradesData';
import type { CountryLocalizationConfig } from '../types';

interface VisaEntryTippingGuideProps {
  selectedCityId: string;
  onSelectCity?: (cityId: string) => void;
  onAskNaviaAi?: (prompt: string) => void;
  compact?: boolean;
}

export function VisaEntryTippingGuide({
  selectedCityId,
  onSelectCity,
  onAskNaviaAi,
  compact = false,
}: VisaEntryTippingGuideProps) {
  const { userCurrency, fxRates } = useGlobalPreferences();

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const allCountries = useMemo(
    () =>
      Object.values(COUNTRY_CONFIGS).sort((a, b) =>
        a.countryName.localeCompare(b.countryName)
      ),
    []
  );

  const [destCountryCode, setDestCountryCode] = useState<string>(() =>
    resolveCountryCode(activeCity.country)
  );
  const [passportCode, setPassportCode] = useState<string>('KE');
  const [activeTab, setActiveTab] = useState<'visa' | 'plugs' | 'tipping' | 'culture'>('visa');

  // Tip Calculator state
  const [billInput, setBillInput] = useState('100');
  const [billCurrencyMode, setBillCurrencyMode] = useState<'local' | 'user'>('local');
  const [tipPercent, setTipPercent] = useState<number>(10);
  const [customTipPct, setCustomTipPct] = useState('');
  const [splitDiners, setSplitDiners] = useState<number>(1);

  const destCountry: CountryLocalizationConfig =
    COUNTRY_CONFIGS[destCountryCode] || getCountryConfig(activeCity.country);
  const passportGroup = resolvePassportGroup(passportCode);
  const passportLabel =
    PASSPORT_OPTIONS.find((p) => p.code === passportCode)?.label || 'Passport';

  // Entry requirements
  const curatedEntry = useMemo(
    () =>
      ENTRY_REQUIREMENT_GUIDES.find(
        (g) =>
          g.destinationCountry.toLowerCase() === destCountry.countryName.toLowerCase() ||
          g.cityId === activeCity.id
      ),
    [destCountry.countryName, activeCity.id]
  );

  const visaGroupRule =
    destCountry.visaByPassportGroup?.[passportGroup] ||
    destCountry.visaByPassportGroup?.US || {
      tier: 'e_visa',
      stayDays: 30,
      note: 'Check official immigration embassy requirements',
    };

  // Etiquette and scams
  const etiquette =
    CITY_ETIQUETTE_GUIDES[activeCity.id] || CITY_ETIQUETTE_GUIDES.nairobi;
  const scamGuide =
    FAIR_PRICE_SCAM_GUIDES.find((g) => g.cityId === activeCity.id) ||
    FAIR_PRICE_SCAM_GUIDES[0];

  // FX rates for calculator
  const localCurrencyCode = destCountry.currencyCode;
  const localRatePerUsd = fxRates[localCurrencyCode] || 1;
  const userRatePerUsd = fxRates[userCurrency] || 1;

  // Compute tip calculations
  const parsedBill = Math.max(0, parseFloat(billInput) || 0);
  const activePct = customTipPct ? Math.max(0, parseFloat(customTipPct) || 0) : tipPercent;

  const tipCalc = useMemo(() => {
    // Standardize bill into USD first
    let billUsd = 0;
    if (billCurrencyMode === 'local') {
      billUsd = localRatePerUsd > 0 ? parsedBill / localRatePerUsd : parsedBill;
    } else {
      billUsd = userRatePerUsd > 0 ? parsedBill / userRatePerUsd : parsedBill;
    }

    const tipUsd = (billUsd * activePct) / 100;
    const totalUsd = billUsd + tipUsd;
    const diners = Math.max(1, splitDiners);
    const perPersonUsd = totalUsd / diners;

    const billLocal = billUsd * localRatePerUsd;
    const tipLocal = tipUsd * localRatePerUsd;
    const totalLocal = totalUsd * localRatePerUsd;
    const perPersonLocal = totalLocal / diners;

    return {
      billUsd,
      tipUsd,
      totalUsd,
      perPersonUsd,
      billLocal,
      tipLocal,
      totalLocal,
      perPersonLocal,
    };
  }, [
    parsedBill,
    activePct,
    billCurrencyMode,
    localRatePerUsd,
    userRatePerUsd,
    splitDiners,
  ]);

  const handleAskNaviaForCheck = () => {
    const prompt = `Provide an up-to-date travel advisory for a traveler holding a ${passportLabel} visiting ${destCountry.countryName} (${destCountry.countryCode}): include visa status, passport validity requirements, mandatory vaccines, local plug types, tipping norms, and top safety rules.`;
    if (onAskNaviaAi) {
      onAskNaviaAi(prompt);
    }
  };

  const visaTierLabel =
    visaGroupRule.tier === 'visa_free'
      ? 'Visa-Free Entry'
      : visaGroupRule.tier === 'e_visa'
        ? 'e-Visa / Online Pre-Auth Required'
        : visaGroupRule.tier === 'visa_on_arrival'
          ? 'Visa on Arrival Available'
          : 'Consular Visa Required';

  const visaTierBadgeColor =
    visaGroupRule.tier === 'visa_free'
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200 border-emerald-300 dark:border-emerald-600'
      : visaGroupRule.tier === 'e_visa' || visaGroupRule.tier === 'visa_on_arrival'
        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200 border-amber-300 dark:border-amber-600'
        : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200 border-rose-300 dark:border-rose-600';

  return (
    <section
      aria-label="Interactive Visa, Entry and Tipping Guide"
      className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A]/95 p-5 sm:p-6 space-y-5"
    >
      {/* Header and Destination + Passport Selectors */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0D9488] dark:text-teal-300">
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Interactive Visa, Entry, Plugs &amp; Tipping Intelligence</span>
            <span className="text-slate-400">·</span>
            <span>Worldwide Destination Intelligence</span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1D3A] dark:text-white">
            {destCountry.countryName} · Visa Rules, Electric Plugs &amp; Local Tipping
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Select your home passport to instantly evaluate visa requirements, electrical adapters, water safety, tipping calculators, and cultural etiquette.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
              Dest:
            </span>
            <select
              value={destCountryCode}
              onChange={(e) => setDestCountryCode(e.target.value)}
              aria-label="Destination country"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
            >
              {allCountries.map((c) => (
                <option key={c.countryCode} value={c.countryCode}>
                  {c.countryName} ({c.countryCode})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
              Passport:
            </span>
            <select
              value={passportCode}
              onChange={(e) => setPassportCode(e.target.value)}
              aria-label="Traveler passport"
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
            >
              {PASSPORT_OPTIONS.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleAskNaviaForCheck}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Ask Navia AI</span>
          </button>
        </div>
      </div>

      {/* Segmented Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'visa', label: 'Visa & Entry Checker', icon: FileCheck },
            { id: 'plugs', label: 'Plugs, Voltage & Utilities', icon: Plug },
            { id: 'tipping', label: 'Tipping Norms & Calculator', icon: Calculator },
            { id: 'culture', label: "Cultural Do's & Don'ts", icon: Scale },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  active
                    ? 'bg-[#0D9488] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#102A52]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
          {destCountry.countryName} ({destCountry.currencyCode})
        </div>
      </div>

      {/* Tab 1: Visa & Entry Checker */}
      {activeTab === 'visa' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Passport Match Assessment
                </div>
                <div className="font-bold text-base text-[#0B1D3A] dark:text-white">
                  {passportLabel} ➔ {destCountry.countryName}
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold border ${visaTierBadgeColor}`}
              >
                {visaTierLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
              <div className="p-3 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Maximum Allowed Stay</div>
                <div className="font-bold font-mono text-sm text-[#0B1D3A] dark:text-white mt-0.5">
                  {visaGroupRule.stayDays > 0 ? `${visaGroupRule.stayDays} Days` : 'Varies by Visa'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Passport Validity Rule</div>
                <div className="font-semibold text-xs text-[#0B1D3A] dark:text-white mt-0.5">
                  {curatedEntry?.passportValidityRule || '6+ months beyond planned date of departure'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Official Portal</div>
                {destCountry.officialVisaSourceUrl ? (
                  <a
                    href={sanitizeHttpUrl(destCountry.officialVisaSourceUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold text-xs text-[#0D9488] dark:text-teal-300 hover:underline mt-0.5"
                  >
                    <span>Immigration Site</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <span className="font-semibold text-xs text-slate-600 dark:text-slate-300">
                    Official Embassy
                  </span>
                )}
              </div>
            </div>

            <div className="p-3 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200">
              <strong className="text-[#0B1D3A] dark:text-white">Visa Policy Note: </strong>
              {destCountry.visaSummaryNote || visaGroupRule.note}
            </div>
          </div>

          {/* Vaccines & Customs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 space-y-2">
              <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                <span>Health, Vaccine &amp; Quarantine Rules</span>
              </div>
              <ul className="space-y-1.5 text-slate-600 dark:text-slate-300 list-disc list-inside">
                {curatedEntry?.vaccineRules && curatedEntry.vaccineRules.length > 0 ? (
                  curatedEntry.vaccineRules.map((rule, idx) => <li key={idx}>{rule}</li>)
                ) : (
                  <>
                    <li>Yellow Fever card required if traveling through endemic African or South American territories.</li>
                    <li>Ensure routine vaccinations (MMR, Tetanus, Hepatitis A) are updated prior to arrival.</li>
                  </>
                )}
              </ul>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 space-y-2">
              <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                <Info className="w-4 h-4 text-[#0D9488]" />
                <span>Customs Allowances &amp; Prohibitions</span>
              </div>
              <ul className="space-y-1.5 text-slate-600 dark:text-slate-300 list-disc list-inside">
                {curatedEntry?.customsAllowances && curatedEntry.customsAllowances.length > 0 ? (
                  curatedEntry.customsAllowances.map((c, idx) => <li key={idx}>{c}</li>)
                ) : (
                  <>
                    <li>Standard tourist personal effects (cameras, laptop, phones) duty-free.</li>
                    <li>Declare currency exceeding $10,000 USD equivalent at customs.</li>
                  </>
                )}
                {curatedEntry?.prohibitedItemsNote && (
                  <li className="text-rose-600 dark:text-rose-400 font-semibold">
                    {curatedEntry.prohibitedItemsNote}
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Plugs, Voltage & Utilities */}
      {activeTab === 'plugs' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 space-y-2">
            <div className="flex items-center gap-2 text-[#0D9488] font-bold text-sm">
              <Plug className="w-4 h-4" />
              <span>Plug Types &amp; Sockets</span>
            </div>
            <div className="font-mono font-bold text-base text-[#0B1D3A] dark:text-white">
              {destCountry.plugTypes?.join(', ') || 'Type G / C'}
            </div>
            <p className="text-slate-600 dark:text-slate-300 text-[11px]">
              Carry a universal adapter with dual USB-C ports before flying.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 space-y-2">
            <div className="flex items-center gap-2 text-amber-500 font-bold text-sm">
              <Zap className="w-4 h-4" />
              <span>Voltage &amp; Frequency</span>
            </div>
            <div className="font-mono font-bold text-base text-[#0B1D3A] dark:text-white">
              {destCountry.voltage || '230V · 50Hz'}
            </div>
            <p className="text-slate-600 dark:text-slate-300 text-[11px]">
              Laptops &amp; phone chargers support 100-240V; hairdryers need dual-voltage.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 space-y-2">
            <div className="flex items-center gap-2 text-sky-500 font-bold text-sm">
              <Compass className="w-4 h-4" />
              <span>Tap Water Safety</span>
            </div>
            <div className="font-bold text-base text-[#0B1D3A] dark:text-white">
              {destCountry.tapWaterSafe ? 'Potable Tap Water' : 'Bottled Water Only'}
            </div>
            <p className="text-slate-600 dark:text-slate-300 text-[11px]">
              {destCountry.tapWaterNote ||
                (destCountry.tapWaterSafe
                  ? 'Safe to drink straight from tap or refill stations.'
                  : 'Drink filtered or sealed bottled water outside 5-star hotels.')}
            </p>
          </div>

          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 space-y-2">
            <div className="flex items-center gap-2 text-indigo-500 font-bold text-sm">
              <Globe className="w-4 h-4" />
              <span>Driving Side &amp; Taxes</span>
            </div>
            <div className="font-bold text-base text-[#0B1D3A] dark:text-white">
              Drives on the {destCountry.drivingSide?.toUpperCase()}
            </div>
            <p className="text-slate-600 dark:text-slate-300 text-[11px]">
              VAT / GST: {destCountry.vatOrGstPct}% · Tourism Levy: {destCountry.tourismLevyPct}%.
            </p>
          </div>
        </div>
      )}

      {/* Tab 3: Tipping Norms & Interactive Tip Calculator */}
      {activeTab === 'tipping' && (
        <div className="space-y-5">
          {/* Tipping Baseline card */}
          <div className="p-4 rounded-xl border border-teal-200/60 dark:border-teal-500/20 bg-teal-50/50 dark:bg-teal-950/20 text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
            <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-2">
              <UtensilsCrossed className="w-4 h-4 text-[#0D9488]" />
              <span>Tipping Norms in {destCountry.countryName}</span>
            </div>
            <p>
              <strong>General Rule: </strong>
              {destCountry.tippingNorm || etiquette?.tippingNorms?.summaryBadge || '10% in restaurants if service charge is not included.'}
            </p>
            {etiquette?.tippingNorms && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                <div className="p-2.5 rounded-lg bg-white dark:bg-[#061021] border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Restaurants &amp; Dining</div>
                  <div className="font-semibold text-xs text-[#0B1D3A] dark:text-white mt-0.5">
                    {etiquette.tippingNorms.restaurants}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-white dark:bg-[#061021] border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Taxis &amp; Drivers</div>
                  <div className="font-semibold text-xs text-[#0B1D3A] dark:text-white mt-0.5">
                    {etiquette.tippingNorms.taxisAndDrivers}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-white dark:bg-[#061021] border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Tour &amp; Safari Guides</div>
                  <div className="font-semibold text-xs text-[#0B1D3A] dark:text-white mt-0.5">
                    {etiquette.tippingNorms.hotelsAndGuides}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Interactive Global Tip Calculator */}
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/80 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#0D9488]" />
                <span>Interactive Global Tip &amp; Split Calculator</span>
              </h3>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-[#0B1D3A] text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setBillCurrencyMode('local')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    billCurrencyMode === 'local'
                      ? 'bg-[#0D9488] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Local ({localCurrencyCode})
                </button>
                <button
                  type="button"
                  onClick={() => setBillCurrencyMode('user')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    billCurrencyMode === 'user'
                      ? 'bg-[#0D9488] text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  My Currency ({userCurrency})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  Bill Amount ({billCurrencyMode === 'local' ? localCurrencyCode : userCurrency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={billInput}
                  onChange={(e) => setBillInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-base font-bold font-mono text-[#0B1D3A] dark:text-white"
                />
              </div>

              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  Tip Percentage ({activePct}%)
                </label>
                <div className="flex flex-wrap gap-1">
                  {[0, 10, 12.5, 15, 20].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        setTipPercent(pct);
                        setCustomTipPct('');
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        !customTipPct && tipPercent === pct
                          ? 'bg-[#0D9488] text-white font-mono'
                          : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-slate-700 dark:text-slate-200 font-mono'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  Split Diners: {splitDiners} {splitDiners === 1 ? 'person' : 'people'}
                </label>
                <input
                  type="range"
                  min="1"
                  max="12"
                  value={splitDiners}
                  onChange={(e) => setSplitDiners(parseInt(e.target.value, 10) || 1)}
                  className="w-full accent-[#0D9488] mt-2 cursor-pointer"
                />
              </div>
            </div>

            {/* Calculated Breakdown Display */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div className="p-3 rounded-xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Calculated Tip</div>
                <div className="font-mono font-bold text-base text-[#0D9488] dark:text-teal-300 mt-0.5 tabular-nums">
                  {destCountry.currencySymbol}
                  {tipCalc.tipLocal.toFixed(2)}
                </div>
                <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                  ≈ {formatCurrencyAmount(tipCalc.tipUsd, userCurrency, fxRates)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Bill + Tip</div>
                <div className="font-mono font-bold text-base text-[#0B1D3A] dark:text-white mt-0.5 tabular-nums">
                  {destCountry.currencySymbol}
                  {tipCalc.totalLocal.toFixed(2)}
                </div>
                <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                  ≈ {formatCurrencyAmount(tipCalc.totalUsd, userCurrency, fxRates)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Per Person Share</div>
                <div className="font-mono font-bold text-base text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
                  {destCountry.currencySymbol}
                  {tipCalc.perPersonLocal.toFixed(2)}
                </div>
                <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                  ≈ {formatCurrencyAmount(tipCalc.perPersonUsd, userCurrency, fxRates)} / person
                </div>
              </div>

              <div className="p-3 rounded-xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Live Rate</div>
                <div className="font-mono font-bold text-xs text-[#0B1D3A] dark:text-white mt-1 tabular-nums">
                  1 USD ≈ {localRatePerUsd.toFixed(2)} {localCurrencyCode}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  NaviaGlobal Multi-Currency FX
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Cultural Do's & Don'ts */}
      {activeTab === 'culture' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-sm text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Cultural Respect &amp; Do&apos;s</span>
            </div>
            <ul className="space-y-2 text-slate-700 dark:text-slate-200 leading-relaxed list-disc list-inside">
              <li>
                <strong>Dress Etiquette: </strong>
                {etiquette?.dressCodes?.religiousAndCultural || 'Cover shoulders and knees when visiting cultural and religious places.'}
              </li>
              <li>
                <strong>Bargaining: </strong>
                {etiquette?.bargainingRules?.expectedVenues || 'Bargaining is expected at craft markets, never at metered taxis or hotels.'}
              </li>
              <li>
                <strong>Greetings: </strong>
                Warm respectful greetings are highly valued. Learn a local greeting phrase before departure.
              </li>
            </ul>
          </div>

          <div className="p-4 rounded-xl border border-rose-300 dark:border-rose-500/35 bg-rose-50/40 dark:bg-rose-950/20 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-sm text-rose-800 dark:text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-600" />
              <span>Strict Laws &amp; Common Scams</span>
            </div>
            <ul className="space-y-2 text-slate-700 dark:text-slate-200 leading-relaxed list-disc list-inside">
              <li>
                <strong>Local Laws: </strong>
                {etiquette?.localLawsAndScams?.strictLaws?.[0] || 'Do not photograph military, police, government compounds, or airport checkpoints.'}
              </li>
              {scamGuide && scamGuide.scamWarnings?.[0] && (
                <li>
                  <strong>Scams to Avoid: </strong>
                  {scamGuide.scamWarnings[0].title} — {scamGuide.scamWarnings[0].avoidanceTip}
                </li>
              )}
              <li>
                <strong>Drones: </strong>
                Strict licensing permits required for drones; illegal operation risks confiscation.
              </li>
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
