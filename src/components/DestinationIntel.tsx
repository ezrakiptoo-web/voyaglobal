import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeDollarSign,
  Banknote,
  Bus,
  Car,
  Compass,
  CreditCard,
  GraduationCap,
  Landmark,
  Leaf,
  Phone,
  Plane,
  Scale,
  ShieldAlert,
  Shirt,
  Smartphone,
  Sparkles,
  Stamp,
  Star,
} from 'lucide-react';
import { CITY_ETIQUETTE_GUIDES } from '../data/etiquetteGuides';
import { LOCAL_BUSINESS_SPOTLIGHTS } from '../data/discoveryPassportData';
import {
  AVIATION_LISTINGS,
  GLOBAL_CITIES,
  POINTS_OF_INTEREST,
} from '../data/globalData';
import {
  FAIR_PRICE_SCAM_GUIDES,
  TRANSIT_MOBILITY_GUIDES,
} from '../data/phaseUpgradesData';
import { getT } from '../i18n/translations';
import { WORLD_CURRENCIES, getCityCurrencyCode } from './CurrencyConverter';
import { DietaryAllergyCards } from './DietaryAllergyCards';
import { LanguageTranslatorPanel } from './LanguageTranslator';
import { TaxFreeBargainPanel } from './TaxFreeBargainPanel';
import { WorldClockPanel } from './WorldClockSystem';
import { DestinationWeatherForecast } from './DestinationWeatherForecast';
import { VisaEntryTippingGuide } from './VisaEntryTippingGuide';

interface AiRecommendation {
  knownForSummary?: string;
  recommendedPlaces?: Array<{
    name: string;
    category: string;
    reason: string;
    bestTime: string;
  }>;
  localTip?: string;
}

interface DestinationIntelProps {
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  language: string;
  languageName: string;
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
  onOpenDocVault?: () => void;
  onOpenFieldKit?: (view: 'wifi' | 'alerts' | 'ar' | 'passport') => void;
}

export function DestinationIntel({
  selectedCityId,
  onSelectCity,
  language,
  languageName,
  onDirectionsTo,
  onOpenDocVault,
  onOpenFieldKit,
}: DestinationIntelProps) {
  const t = getT(language);
  const city =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const etiquette =
    CITY_ETIQUETTE_GUIDES[city.id] || CITY_ETIQUETTE_GUIDES['nairobi'];

  const touristSites = POINTS_OF_INTEREST.filter(
    (p) => p.cityId === city.id && p.kind === 'tourist_site'
  );
  const educationSites = POINTS_OF_INTEREST.filter(
    (p) => p.cityId === city.id && p.kind === 'education'
  );
  const airports = AVIATION_LISTINGS.filter(
    (a) => a.cityId === city.id && a.kind === 'airport'
  );
  const localSpotlights = LOCAL_BUSINESS_SPOTLIGHTS.filter(
    (loc) => loc.cityId === city.id
  );

  const [interest, setInterest] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiGuide, setAiGuide] = useState<AiRecommendation | null>(null);
  const [etiquetteFilter, setEtiquetteFilter] = useState<
    'all' | 'dress' | 'tipping' | 'bargaining' | 'laws'
  >('all');
  const [displayCurrency, setDisplayCurrency] = useState<string>(() =>
    getCityCurrencyCode(selectedCityId)
  );
  const [fxRates, setFxRates] = useState<Record<string, number>>(() =>
    Object.fromEntries(WORLD_CURRENCIES.map((c) => [c.code, c.fallbackPerUsd]))
  );
  const [fxSource, setFxSource] = useState<'live' | 'reference'>('reference');

  useEffect(() => {
    setDisplayCurrency(getCityCurrencyCode(selectedCityId));
  }, [selectedCityId]);

  useEffect(() => {
    let active = true;
    fetch('/api/fx/rates')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { source?: string; rates?: Record<string, number> } | null) => {
        if (!active || !data?.rates) return;
        setFxRates((prev) => ({ ...prev, ...data.rates, USD: 1 }));
        setFxSource(data.source === 'live' ? 'live' : 'reference');
      })
      .catch(() => {
        // Offline reference FX fallback already seeded
      });
    return () => {
      active = false;
    };
  }, []);

  const fairPriceGuide = useMemo(
    () =>
      FAIR_PRICE_SCAM_GUIDES.find((g) => g.cityId === city.id) ||
      FAIR_PRICE_SCAM_GUIDES[0],
    [city.id]
  );

  const transitGuide = useMemo(
    () =>
      TRANSIT_MOBILITY_GUIDES.find((g) => g.cityId === city.id) ||
      TRANSIT_MOBILITY_GUIDES[0],
    [city.id]
  );

  const selectedCurrencyMeta = useMemo(
    () =>
      WORLD_CURRENCIES.find((c) => c.code === displayCurrency) ||
      WORLD_CURRENCIES[0],
    [displayCurrency]
  );

  const formatConverted = (usdAmount: number): string => {
    const rate = fxRates[selectedCurrencyMeta.code] || selectedCurrencyMeta.fallbackPerUsd || 1;
    const val = usdAmount * rate;
    const zeroDec = ['JPY', 'KRW', 'UGX', 'TZS', 'RWF', 'IDR'].includes(
      selectedCurrencyMeta.code
    );
    const numStr = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: zeroDec ? 0 : val >= 100 ? 0 : 2,
      maximumFractionDigits: zeroDec ? 0 : val >= 100 ? 0 : 2,
    }).format(val);
    return `${selectedCurrencyMeta.symbol}${numStr}`;
  };

  const handleFetchAdvice = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: city.city,
          country: city.country,
          interest: interest.trim() || 'culture, landmarks, food, and hidden gems',
          language: languageName,
        }),
      });
      const rawText = await res.text();
      let data: (AiRecommendation & { error?: string }) = {};
      try {
        data = rawText.trim() ? (JSON.parse(rawText) as AiRecommendation & { error?: string }) : {};
      } catch {
        throw new Error(`Received malformed JSON from AI Destination Advisor (HTTP ${res.status}).`);
      }
      if (!res.ok) {
        throw new Error(data.error || 'Could not load AI tourist advice.');
      }
      setAiGuide(data);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to fetch guide.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & City Switcher */}
      <div className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
              {t.knownForTitle}
            </p>
            <h2 className="font-display text-2xl font-bold text-neutral-950 dark:text-white mt-0.5">
              {city.city}, {city.country}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenFieldKit && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenFieldKit('alerts')}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-800 dark:text-neutral-200 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                >
                  Live Crowd &amp; Weather Alerts
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFieldKit('wifi')}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-800 dark:text-neutral-200 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                >
                  Wi-Fi &amp; eSIM
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFieldKit('passport')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-800 dark:text-neutral-200 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                >
                  <Stamp className="w-3.5 h-3.5 text-orange-500" />
                  <span>Passport &amp; Quests</span>
                </button>
              </>
            )}
            {onOpenDocVault && (
              <button
                type="button"
                onClick={onOpenDocVault}
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-800 dark:text-neutral-200 hover:border-orange-400 cursor-pointer whitespace-nowrap"
              >
                Open Document Vault
              </button>
            )}
            <select
              value={selectedCityId}
              onChange={(e) => {
                onSelectCity(e.target.value);
                setAiGuide(null);
              }}
              aria-label="Select destination guide city"
              className="px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-medium cursor-pointer"
            >
              {GLOBAL_CITIES.map((c) => (
                <option key={c.id} value={c.id} className="bg-white dark:bg-neutral-950">
                  {c.city}, {c.country}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed max-w-4xl">
          {city.knownFor}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-neutral-100 dark:border-orange-500/15 text-xs">
          <div>
            <div className="text-neutral-500 dark:text-neutral-400">Local Currency</div>
            <div className="font-semibold text-neutral-950 dark:text-neutral-100 mt-0.5">
              {city.currency}
            </div>
          </div>
          <div>
            <div className="text-neutral-500 dark:text-neutral-400">Best Season to Visit</div>
            <div className="font-semibold text-neutral-950 dark:text-neutral-100 mt-0.5">
              {city.bestSeason}
            </div>
          </div>
          <div>
            <div className="text-neutral-500 dark:text-neutral-400">Tipping Baseline</div>
            <div className="font-medium text-neutral-800 dark:text-neutral-200 mt-0.5">
              {etiquette.tippingNorms.summaryBadge}
            </div>
          </div>
        </div>
      </div>

      {/* Live Open Weather Forecast & Clothing Advisor */}
      <DestinationWeatherForecast
        cityId={city.id}
        cityName={city.city}
        countryName={city.country}
      />

      {/* Interactive Visa, Entry, Plugs & Tipping Guide */}
      <VisaEntryTippingGuide
        selectedCityId={selectedCityId}
        onSelectCity={onSelectCity}
      />

      {/* Etiquette & Tipping Guides */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
              Etiquette, Tipping &amp; Safety Guide · {city.city}
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              Brief rules on dress codes, tipping norms, bargaining etiquette, local laws, and tourist scams to avoid.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
            {(
              [
                { id: 'all', label: 'All Topics' },
                { id: 'dress', label: 'Dress Codes' },
                { id: 'tipping', label: 'Tipping Norms' },
                { id: 'bargaining', label: 'Bargaining' },
                { id: 'laws', label: 'Laws & Scams' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEtiquetteFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  etiquetteFilter === tab.id
                    ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(etiquetteFilter === 'all' || etiquetteFilter === 'dress') && (
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/70 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-neutral-950 dark:text-white">
                <Shirt className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <span>Dress Codes</span>
              </div>
              <div className="space-y-1.5 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                <p>
                  <strong className="text-neutral-950 dark:text-white">Everyday:</strong>{' '}
                  {etiquette.dressCodes.everyday}
                </p>
                <p>
                  <strong className="text-neutral-950 dark:text-white">Cultural &amp; Religious Sites:</strong>{' '}
                  {etiquette.dressCodes.religiousAndCultural}
                </p>
                <p>
                  <strong className="text-neutral-950 dark:text-white">Dining &amp; Business:</strong>{' '}
                  {etiquette.dressCodes.diningAndBusiness}
                </p>
              </div>
            </div>
          )}

          {(etiquetteFilter === 'all' || etiquetteFilter === 'tipping') && (
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/70 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-neutral-950 dark:text-white">
                  <BadgeDollarSign className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                  <span>Tipping Norms</span>
                </div>
                <span className="text-[11px] font-medium text-orange-600 dark:text-orange-400">
                  {etiquette.tippingNorms.summaryBadge}
                </span>
              </div>
              <div className="space-y-1.5 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                <p>
                  <strong className="text-neutral-950 dark:text-white">Restaurants:</strong>{' '}
                  {etiquette.tippingNorms.restaurants}
                </p>
                <p>
                  <strong className="text-neutral-950 dark:text-white">Taxis &amp; Drivers:</strong>{' '}
                  {etiquette.tippingNorms.taxisAndDrivers}
                </p>
                <p>
                  <strong className="text-neutral-950 dark:text-white">Hotels &amp; Guides:</strong>{' '}
                  {etiquette.tippingNorms.hotelsAndGuides}
                </p>
              </div>
            </div>
          )}

          {(etiquetteFilter === 'all' || etiquetteFilter === 'bargaining') && (
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/70 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-neutral-950 dark:text-white">
                <Scale className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <span>Bargaining Rules</span>
              </div>
              <div className="space-y-1.5 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                <p>
                  <strong className="text-neutral-950 dark:text-white">Where to Negotiate:</strong>{' '}
                  {etiquette.bargainingRules.expectedVenues}
                </p>
                <p>
                  <strong className="text-neutral-950 dark:text-white">Fixed-Price Venues:</strong>{' '}
                  {etiquette.bargainingRules.fixedPriceVenues}
                </p>
                <p>
                  <strong className="text-neutral-950 dark:text-white">Local Rule:</strong>{' '}
                  {etiquette.bargainingRules.etiquetteTip}
                </p>
              </div>
            </div>
          )}

          {(etiquetteFilter === 'all' || etiquetteFilter === 'laws') && (
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/70 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-neutral-950 dark:text-white">
                <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                <span>Local Laws &amp; Scams to Watch</span>
              </div>
              <div className="space-y-2 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                <div>
                  <div className="font-semibold text-neutral-950 dark:text-white mb-0.5">
                    Key Local Laws
                  </div>
                  <ul className="list-disc pl-4 space-y-1">
                    {etiquette.localLawsAndScams.strictLaws.map((law, idx) => (
                      <li key={idx}>{law}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-semibold text-red-700 dark:text-red-400 mb-0.5">
                    Scams to Watch Out For
                  </div>
                  <ul className="list-disc pl-4 space-y-1">
                    {etiquette.localLawsAndScams.scamsToWatch.map((scam, idx) => (
                      <li key={idx}>{scam}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Fair-Price & Scam Estimator */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <Scale className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <span>Fair-Price &amp; Scam Estimator · {fairPriceGuide.city}</span>
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              Compare local street &amp; taxi benchmarks against common tourist markups in your chosen currency ({fxSource === 'live' ? 'live FX' : 'offline FX'}).
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="fair-price-currency"
              className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400"
            >
              Show prices in:
            </label>
            <select
              id="fair-price-currency"
              value={displayCurrency}
              onChange={(e) => setDisplayCurrency(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
            >
              {WORLD_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code} className="bg-white dark:bg-neutral-950">
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {fairPriceGuide.items.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/75 dark:bg-black/70 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                  {item.category.replace('_', ' ')}
                </div>
                <div className="font-semibold text-sm text-neutral-950 dark:text-white leading-snug">
                  {item.itemLabel}
                </div>
              </div>

              <div className="space-y-1 pt-1 border-t border-neutral-200/70 dark:border-neutral-800 text-xs font-mono tabular-nums">
                <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Fair Range:</span>
                  <strong>
                    {formatConverted(item.fairMinUsd)} – {formatConverted(item.fairMaxUsd)}
                  </strong>
                </div>
                <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
                  <span>Tourist Trap Quote:</span>
                  <span className="line-through">{formatConverted(item.touristTrapAskUsd)}</span>
                </div>
              </div>

              <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-relaxed bg-white dark:bg-neutral-900 p-2 rounded-lg border border-neutral-200/70 dark:border-neutral-800">
                <strong className="text-neutral-900 dark:text-white">Script:</strong>{' '}
                {item.bargainingScript}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {fairPriceGuide.scamWarnings.map((warn, idx) => (
            <div
              key={idx}
              className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                warn.riskLevel === 'high'
                  ? 'border-red-300 dark:border-red-500/35 bg-red-50/70 dark:bg-red-950/30'
                  : 'border-amber-300 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/30'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-semibold text-neutral-950 dark:text-white">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                  <span>{warn.title}</span>
                </span>
                <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10">
                  {warn.riskLevel} risk
                </span>
              </div>
              <p className="text-neutral-700 dark:text-neutral-300">{warn.description}</p>
              <p className="text-emerald-800 dark:text-emerald-300 font-medium">
                Avoidance: {warn.avoidanceTip}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Local Transit & Micro-Mobility Aggregator */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <Bus className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <span>Local Transit, Ride-Hail &amp; Payment Guide · {transitGuide.city}</span>
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              {transitGuide.airportToCenterSummary}
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap self-start ${
              transitGuide.tapToPaySupported
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30'
            }`}
          >
            {transitGuide.tapToPaySupported
              ? 'Tap-to-Pay / Metro NFC Ready'
              : 'Dedicated Transit App / M-Pesa'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/70 space-y-1">
            <div className="font-semibold text-neutral-950 dark:text-white">
              Local Pass / Payment Card: {transitGuide.localTransitCardName}
            </div>
            <p className="text-neutral-600 dark:text-neutral-400">
              Where to get it: {transitGuide.cardWhereToBuy}
            </p>
          </div>
          <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/70 space-y-1">
            <div className="font-semibold text-neutral-950 dark:text-white">
              Card vs Mobile Money vs Cash Acceptance
            </div>
            <p className="text-neutral-600 dark:text-neutral-400">
              {transitGuide.paymentAcceptanceSummary}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {transitGuide.routeExamples.map((rt) => (
            <div
              key={rt.id}
              className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/60 dark:bg-black/60 text-xs space-y-1.5"
            >
              <div className="font-semibold text-neutral-950 dark:text-white">
                {rt.fromLabel} → {rt.toLabel}
              </div>
              <div className="text-neutral-600 dark:text-neutral-400">{rt.mode}</div>
              <div className="flex items-center justify-between font-mono tabular-nums pt-1 border-t border-neutral-200/60 dark:border-neutral-800">
                <span className="text-orange-600 dark:text-orange-400 font-bold">
                  {formatConverted(rt.costMinUsd)} – {formatConverted(rt.costMaxUsd)}
                </span>
                <span className="text-neutral-500 dark:text-neutral-400">
                  ~{rt.durationMins} mins · {rt.paymentNote}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {transitGuide.apps.map((app) => (
            <div
              key={app.appName}
              className="p-3 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-black text-xs space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-neutral-950 dark:text-white inline-flex items-center gap-1.5">
                  <Car className="w-3.5 h-3.5 text-orange-500" />
                  <span>{app.appName}</span>
                </span>
                <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                  {app.typicalFareUsd}
                </span>
              </div>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                {app.availabilityNote}
              </p>
              <div className="flex flex-wrap gap-1 pt-0.5">
                {app.paymentMethods.map((pm) => (
                  <span
                    key={pm}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[10px] font-medium text-neutral-700 dark:text-neutral-300"
                  >
                    {pm === 'card' ? (
                      <CreditCard className="w-2.5 h-2.5 text-sky-500" />
                    ) : pm === 'mpesa' ? (
                      <Smartphone className="w-2.5 h-2.5 text-emerald-500" />
                    ) : (
                      <Banknote className="w-2.5 h-2.5 text-amber-500" />
                    )}
                    {pm === 'mpesa' ? 'M-Pesa' : pm === 'card' ? 'Card' : 'Cash'}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* AI Potential Places to Visit Advisor */}
      <div className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-orange-600 dark:text-orange-400" />
              <span>AI Tourist Visit Advisor ({languageName})</span>
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              Get personalized recommendations on potential places to visit in {city.city}.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={interest}
              onChange={(e) => setInterest(e.target.value)}
              placeholder="Optional focus (e.g. architecture, wildlife, coffee)"
              className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 w-64"
            />
            <button
              type="button"
              onClick={handleFetchAdvice}
              disabled={aiLoading}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {aiLoading ? 'Advising...' : 'Advise Places to Visit'}
            </button>
          </div>
        </div>

        {aiError && (
          <p className="text-xs text-red-600 dark:text-red-400">{aiError}</p>
        )}

        {aiGuide && (
          <div className="space-y-4 pt-3 border-t border-neutral-100 dark:border-orange-500/15">
            {aiGuide.knownForSummary && (
              <p className="text-sm text-neutral-700 dark:text-neutral-300">
                {aiGuide.knownForSummary}
              </p>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(aiGuide.recommendedPlaces || []).map((place, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-1.5"
                >
                  <div className="text-[11px] font-medium text-orange-600 dark:text-orange-400">
                    {place.category} · {place.bestTime}
                  </div>
                  <div className="font-semibold text-sm text-neutral-950 dark:text-neutral-100">
                    {place.name}
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {place.reason}
                  </p>
                </div>
              ))}
            </div>
            {aiGuide.localTip && (
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                <strong className="text-neutral-950 dark:text-neutral-100">Visitor Tip:</strong>{' '}
                {aiGuide.localTip}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Two-Column Directory: Tourist Sites & Education Facilities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Tourist Destination Sites */}
        <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
          <div className="flex items-center gap-2">
            <Landmark className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
              {t.touristSitesTitle}
            </h3>
          </div>
          <div className="divide-y divide-neutral-100 dark:divide-orange-500/15">
            {touristSites.map((site) => (
              <div key={site.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">
                      {site.categoryLabel} · Hours: {site.hours}
                    </div>
                    <h4 className="font-semibold text-sm text-neutral-950 dark:text-neutral-100">
                      {site.name}
                    </h4>
                  </div>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  {site.description}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <a
                    href={`tel:${site.phone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{site.phone}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => onDirectionsTo(site.name, site.coordinates)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-medium cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>{t.getDirections}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Education Facilities in Place Visited */}
        <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
              {t.educationTitle}
            </h3>
          </div>
          <div className="divide-y divide-neutral-100 dark:divide-orange-500/15">
            {educationSites.map((edu) => (
              <div key={edu.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                <div className="text-xs text-neutral-500 dark:text-neutral-400">
                  {edu.categoryLabel} · Open {edu.hours}
                </div>
                <h4 className="font-semibold text-sm text-neutral-950 dark:text-neutral-100">
                  {edu.name}
                </h4>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  {edu.description}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <a
                    href={`tel:${edu.phone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{edu.phone}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => onDirectionsTo(edu.name, edu.coordinates)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-medium cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>{t.getDirections}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          {airports.length > 0 && (
            <div className="pt-4 border-t border-neutral-200 dark:border-orange-500/20 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                <Plane className="w-4 h-4 text-orange-500" />
                <span>Airport Desk Contacts in {city.city}</span>
              </div>
              {airports.map((ap) => (
                <div
                  key={ap.id}
                  className="flex items-center justify-between gap-2 text-xs py-1.5"
                >
                  <span className="font-medium text-neutral-800 dark:text-neutral-200 truncate">
                    {ap.title}
                  </span>
                  <a
                    href={`tel:${ap.phone.replace(/\s+/g, '')}`}
                    className="text-orange-600 dark:text-orange-400 font-mono shrink-0 hover:underline"
                  >
                    {ap.phone}
                  </a>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Local Business & Eco-Certified Spotlights */}
      {localSpotlights.length > 0 && (
        <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                <Leaf className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <span>Local Business &amp; Eco Spotlights · {city.city}</span>
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                Independently owned kitchens, regional artisans, and eco-certified boutique stays—never global chains.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {localSpotlights.map((loc) => (
              <article
                key={loc.id}
                className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    <span>
                      {loc.category === 'local_restaurant'
                        ? 'Independent Kitchen'
                        : loc.category === 'artisan'
                          ? 'Local Artisan Studio'
                          : 'Eco-Certified Stay'}
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-mono text-amber-600 dark:text-amber-400">
                      <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                      {loc.rating.toFixed(1)}
                    </span>
                  </div>
                  <h4 className="font-semibold text-sm text-neutral-950 dark:text-white">
                    {loc.name}
                  </h4>
                  <p className="text-[11px] font-medium text-orange-600 dark:text-orange-400">
                    {loc.sustainabilityBadge}
                  </p>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {loc.description}
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-neutral-200/70 dark:border-neutral-800">
                  <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                    {loc.neighborhood} · {loc.hours} · {loc.priceLabel}
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${loc.phone.replace(/\s+/g, '')}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200"
                    >
                      <Phone className="w-3 h-3" />
                      <span>Call</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => onDirectionsTo(loc.name, loc.coordinates)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-medium cursor-pointer"
                    >
                      <Compass className="w-3 h-3" />
                      <span>Directions</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Translated Dietary & Allergy Communication Cards */}
      <DietaryAllergyCards selectedCityId={selectedCityId} />

      {/* Tax-Free Shopping & Bargain Helper */}
      <TaxFreeBargainPanel selectedCityId={selectedCityId} />

      {/* Live World Time System */}
      <WorldClockPanel
        selectedCityId={selectedCityId}
        onSelectCity={onSelectCity}
      />

      {/* Live Travel Language Translator & Offline Phrasebook */}
      <LanguageTranslatorPanel
        selectedCityId={selectedCityId}
        appLanguageName={languageName}
      />
    </div>
  );
}
