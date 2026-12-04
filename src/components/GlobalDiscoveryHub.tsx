import { useMemo, useState } from 'react';
import { sanitizeHttpUrl } from '../utils/securityValidation';
import {
  AlertTriangle,
  Calendar,
  Compass,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  Plane,
  Plus,
  Route,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  getCountryConfig,
  PASSPORT_OPTIONS,
  resolvePassportGroup,
} from '../config/countryConfig';
import { GLOBAL_FESTIVALS } from '../data/globalData';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import type { MultiCountryLeg } from '../types';
import { safeParseResponseJson } from '../utils/safeFetch';

interface GlobalDiscoveryHubProps {
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  onSaveMultiCountryTrip: (trip: {
    title: string;
    cityId: string;
    cityName: string;
    days: number;
    budgetUsd: number;
    notes: string;
  }) => Promise<void>;
  onJumpToTab: (tab: 'explore' | 'hotels' | 'flights' | 'replays' | 'layover') => void;
}

interface WhereToGoRec {
  cityId: string;
  city: string;
  country: string;
  continent: string;
  estimated6DayUsd: number;
  flightTimeHint: string;
  weatherSummary: string;
  visaDifficulty: string;
  whyItFits: string;
}

const INTEREST_OPTIONS = [
  'Wildlife & Nature',
  'Culture & History',
  'Food Markets',
  'Beaches & Diving',
  'Mountains & Hiking',
  'Architecture & Design',
  'Family Friendly',
  'Wellness & Slow Travel',
];

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function GlobalDiscoveryHub({
  onSelectCity,
  onSaveMultiCountryTrip,
  onJumpToTab,
}: GlobalDiscoveryHubProps) {
  const {
    destinations,
    passportCountry,
    setPassportCountry,
    userCurrency,
    formatPrice,
  } = useGlobalPreferences();

  const [subTab, setSubTab] = useState<'where_to_go' | 'multi_country' | 'festivals'>('where_to_go');

  // 1) Where Should I Go AI State
  const [budgetUsd, setBudgetUsd] = useState(2200);
  const [month, setMonth] = useState('October');
  const [travelStyle, setTravelStyle] = useState('Balanced Explorer');
  const [selectedInterests, setSelectedInterests] = useState<string[]>([
    'Culture & History',
    'Food Markets',
  ]);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [recsError, setRecsError] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<WhereToGoRec[]>([]);
  const [passportDisclaimer, setPassportDisclaimer] = useState<string>('');

  // 2) Multi-Country Trip Planner State
  const [tripTitle, setTripTitle] = useState('East Africa & Red Sea Grand Route');
  const [legs, setLegs] = useState<MultiCountryLeg[]>([
    {
      id: 'leg-1',
      cityId: 'nairobi',
      city: 'Nairobi',
      country: 'Kenya',
      countryCode: 'KE',
      nights: 3,
      transferMode: 'flight',
      estimatedTransferUsd: 0,
      estimatedDailyUsd: 160,
    },
    {
      id: 'leg-2',
      cityId: 'zanzibar',
      city: 'Zanzibar',
      country: 'Tanzania',
      countryCode: 'TZ',
      nights: 4,
      transferMode: 'flight',
      estimatedTransferUsd: 210,
      estimatedDailyUsd: 185,
    },
    {
      id: 'leg-3',
      cityId: 'cairo',
      city: 'Cairo',
      country: 'Egypt',
      countryCode: 'EG',
      nights: 3,
      transferMode: 'flight',
      estimatedTransferUsd: 340,
      estimatedDailyUsd: 145,
    },
  ]);
  const [addCityId, setAddCityId] = useState('istanbul');
  const [savingTrip, setSavingTrip] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  // 3) Global Events filter
  const [eventSearch, setEventSearch] = useState('');

  const handleToggleInterest = (item: string) => {
    setSelectedInterests((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item].slice(0, 4)
    );
  };

  const handleAskWhereToGo = async () => {
    setLoadingRecs(true);
    setRecsError(null);
    try {
      const passportLabel =
        PASSPORT_OPTIONS.find((p) => p.code === passportCountry)?.label || passportCountry;
      const resp = await fetch('/api/ai/where-to-go', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          budgetUsd,
          month,
          interests: selectedInterests,
          passportCountry: passportLabel,
          travelStyle,
        }),
      });
      const parsed = await safeParseResponseJson<{
        recommendations?: WhereToGoRec[];
        passportDisclaimer?: string;
        error?: string;
      }>(resp);
      if (!resp.ok || !parsed.data?.recommendations) {
        throw new Error(parsed.data?.error || 'Could not load destination recommendations.');
      }
      setRecommendations(parsed.data.recommendations);
      setPassportDisclaimer(parsed.data.passportDisclaimer || '');
    } catch (err) {
      setRecsError(err instanceof Error ? err.message : 'Unable to reach AI advisor.');
    } finally {
      setLoadingRecs(false);
    }
  };

  const handleAddLeg = () => {
    const dest = destinations.find((d) => d.id === addCityId) || destinations[0];
    if (!dest) return;
    const prevLeg = legs[legs.length - 1];
    const sameContinent = prevLeg
      ? getCountryConfig(prevLeg.countryCode).continent === dest.continent
      : false;
    setLegs((prev) => [
      ...prev,
      {
        id: `leg-${Date.now()}`,
        cityId: dest.id,
        city: dest.city,
        country: dest.country,
        countryCode: dest.countryCode,
        nights: 3,
        transferMode: sameContinent ? 'rail' : 'flight',
        estimatedTransferUsd: sameContinent ? 145 : 420,
        estimatedDailyUsd: dest.typicalPricesUsd.midHotelNight + dest.typicalPricesUsd.streetMeal * 2,
      },
    ]);
  };

  const multiCountrySummary = useMemo(() => {
    const passportGrp = resolvePassportGroup(passportCountry);
    let totalNights = 0;
    let totalUsd = 0;
    const borderChecks = legs.map((leg, idx) => {
      totalNights += leg.nights;
      const legStayCost = leg.nights * leg.estimatedDailyUsd + (idx > 0 ? leg.estimatedTransferUsd : 0);
      totalUsd += legStayCost;
      const cfg = getCountryConfig(leg.countryCode);
      const visaInfo = cfg.visaByPassportGroup[passportGrp] || {
        tier: 'visa_required' as const,
        stayDays: 30,
        note: 'Verify with embassy',
      };
      const prevCurrency = idx > 0 ? getCountryConfig(legs[idx - 1].countryCode).currencyCode : null;
      return {
        leg,
        cfg,
        visaInfo,
        legStayCost,
        currencyChanged: prevCurrency !== null && prevCurrency !== cfg.currencyCode,
      };
    });
    return { totalNights, totalUsd, borderChecks };
  }, [legs, passportCountry]);

  const handleSaveRoute = async () => {
    if (legs.length === 0) return;
    setSavingTrip(true);
    setSavedBanner(null);
    try {
      const notes = multiCountrySummary.borderChecks
        .map(
          (b, idx) =>
            `Leg ${idx + 1}: ${b.leg.city}, ${b.leg.country} (${b.leg.nights}n · ${b.cfg.currencyCode} · Visa: ${b.visaInfo.tier.replace(/_/g, ' ')})`
        )
        .join(' | ');
      await onSaveMultiCountryTrip({
        title: tripTitle.trim() || `${legs[0].city} to ${legs[legs.length - 1].city}`,
        cityId: legs[0].cityId,
        cityName: legs.map((l) => l.city).join(' → '),
        days: multiCountrySummary.totalNights,
        budgetUsd: multiCountrySummary.totalUsd,
        notes,
      });
      setSavedBanner('Multi-country itinerary saved to My Trips.');
    } finally {
      setSavingTrip(false);
    }
  };

  const allFestivals = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    const fromDests = destinations.flatMap((d) => d.festivals || []);
    const seen = new Set<string>();
    const combined = [...GLOBAL_FESTIVALS, ...fromDests].filter((f) => {
      if (seen.has(f.id)) return false;
      seen.add(f.id);
      return true;
    });
    if (!q) return combined;
    return combined.filter(
      (f) =>
        f.title.toLowerCase().includes(q) ||
        f.monthLabel.toLowerCase().includes(q) ||
        f.cityId.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q)
    );
  }, [destinations, eventSearch]);

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-sky-950 to-emerald-950 text-white p-6 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-300">
              <Globe className="w-4 h-4" /> Global AI Discovery & Multi-Border Routing
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
              Discover Your Next Country
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
              Match worldwide destinations to your budget & passport, chain multi-country rail/flight routes with automatic border checks, and plan around global festivals.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onJumpToTab('replays')}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold"
            >
              Browse Navia Replays
            </button>
            <button
              type="button"
              onClick={() => onJumpToTab('layover')}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
            >
              Open Layover Mode
            </button>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab('where_to_go')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition ${
              subTab === 'where_to_go' ? 'bg-white text-slate-900' : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" /> Where Should I Go? (AI)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('multi_country')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition ${
              subTab === 'multi_country' ? 'bg-white text-slate-900' : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
          >
            <Route className="w-3.5 h-3.5 text-sky-600" /> Multi-Country Planner ({legs.length} Legs)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('festivals')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition ${
              subTab === 'festivals' ? 'bg-white text-slate-900' : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-amber-500" /> Global Events & Festivals ({allFestivals.length})
          </button>
        </div>
      </div>

      {/* TAB 1: WHERE SHOULD I GO? */}
      {subTab === 'where_to_go' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-3xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm h-fit">
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Compass className="w-4 h-4 text-emerald-600" /> Trip Preferences
            </h2>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Total Trip Budget (USD · shown in {userCurrency})
              </label>
              <input
                type="number"
                min={300}
                max={25000}
                step={100}
                value={budgetUsd}
                onChange={(e) => setBudgetUsd(Number(e.target.value) || 1500)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono tabular-nums"
              />
              <div className="text-[11px] text-slate-500 mt-1">
                Approx. {formatPrice(budgetUsd, passportCountry).primary}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Month</label>
                <select
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                >
                  {MONTHS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Travel Style</label>
                <select
                  value={travelStyle}
                  onChange={(e) => setTravelStyle(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                >
                  <option>Balanced Explorer</option>
                  <option>Backpacker / Budget</option>
                  <option>Luxury & Wellness</option>
                  <option>Solo Digital Nomad</option>
                  <option>Family Slow Pace</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Passport Country</label>
              <select
                value={passportCountry}
                onChange={(e) => setPassportCountry(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
              >
                {PASSPORT_OPTIONS.map((p) => (
                  <option key={p.code} value={p.code}>{p.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Interests (up to 4)</label>
              <div className="flex flex-wrap gap-1.5">
                {INTEREST_OPTIONS.map((item) => {
                  const active = selectedInterests.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => handleToggleInterest(item)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        active
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={loadingRecs}
              onClick={handleAskWhereToGo}
              className="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition"
            >
              {loadingRecs ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {loadingRecs ? 'Matching Worldwide Destinations...' : 'Recommend Global Destinations'}
            </button>

            {recsError && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-2.5">
                {recsError}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 space-y-4">
            {passportDisclaimer && (
              <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                <span>{passportDisclaimer}</span>
              </div>
            )}

            {recommendations.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <Globe className="w-10 h-10 text-emerald-600 mx-auto" />
                <h3 className="text-lg font-extrabold text-slate-900 mt-3">
                  Ready to Scout {destinations.length}+ Destinations Worldwide
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-md mx-auto">
                  Choose your budget, month, interests, and passport on the left to get ranked global matches with visa difficulty, weather, flight duration, and cost estimates.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {recommendations.map((rec) => {
                  const destCfg = getCountryConfig(rec.country);
                  const priceObj = formatPrice(rec.estimated6DayUsd, destCfg.countryCode);
                  return (
                    <div
                      key={`${rec.cityId}-${rec.city}`}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                              {rec.continent} · {rec.country}
                            </div>
                            <h3 className="text-lg font-extrabold text-slate-900">{rec.city}</h3>
                          </div>
                          <div className="text-right">
                            <div className="text-xs text-slate-500">Est. 6-day trip</div>
                            <div className="text-sm font-extrabold font-mono tabular-nums text-slate-900">
                              {priceObj.primary}
                            </div>
                            {priceObj.showLocalBeside && (
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                {priceObj.local}
                              </div>
                            )}
                          </div>
                        </div>

                        <p className="text-xs text-slate-700 mt-2">{rec.whyItFits}</p>

                        <div className="mt-3 space-y-1 text-xs text-slate-600">
                          <div>✈ Flight: <strong className="text-slate-900">{rec.flightTimeHint}</strong></div>
                          <div>☀ Weather ({month}): <strong className="text-slate-900">{rec.weatherSummary}</strong></div>
                          <div>🛂 Passport Guidance: <strong className="text-sky-800">{rec.visaDifficulty}</strong></div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            if (destinations.some((d) => d.id === rec.cityId)) {
                              onSelectCity(rec.cityId);
                            }
                            onJumpToTab('explore');
                          }}
                          className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                        >
                          Explore City & Stays
                        </button>
                        <a
                          href={sanitizeHttpUrl(destCfg.officialVisaSourceUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
                        >
                          Visa <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MULTI-COUNTRY TRIP PLANNER */}
      {subTab === 'multi_country' && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                Multi-Country Route Name
              </label>
              <input
                type="text"
                value={tripTitle}
                onChange={(e) => setTripTitle(e.target.value)}
                className="w-full md:max-w-md px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold text-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={addCityId}
                onChange={(e) => setAddCityId(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800"
              >
                {destinations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.city}, {d.country} ({d.currencyCode})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAddLeg}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
              >
                <Plus className="w-4 h-4" /> Add Border Stop
              </button>
            </div>
          </div>

          {/* Combined Budget Summary Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
            <div>
              <div className="text-xs text-slate-500">Total Route Stops</div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums">
                {legs.length} Cities · {new Set(legs.map((l) => l.countryCode)).size} Countries
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Total Duration</div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums">
                {multiCountrySummary.totalNights} Nights
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Combined Route Budget ({userCurrency})</div>
              <div className="text-lg font-extrabold font-mono tabular-nums text-emerald-700">
                {formatPrice(multiCountrySummary.totalUsd, passportCountry).primary}
              </div>
            </div>
          </div>

          {/* Legs Cards */}
          <div className="space-y-3">
            {multiCountrySummary.borderChecks.map(({ leg, cfg, visaInfo, legStayCost, currencyChanged }, idx) => (
              <div
                key={leg.id}
                className="rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold inline-flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <span className="font-extrabold text-slate-900 text-base">
                      {leg.city}, {leg.country}
                    </span>
                    <span className="text-xs font-mono font-semibold text-slate-500">
                      {cfg.currencyCode} · {cfg.timezone}
                    </span>
                    {currencyChanged && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                        Currency Switch → {cfg.currencyCode}
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-slate-600 flex flex-wrap items-center gap-3">
                    <span>
                      🛂 {passportCountry} Passport: <strong className="text-sky-800">{visaInfo.tier.replace(/_/g, ' ').toUpperCase()}</strong> ({visaInfo.stayDays}d) — {visaInfo.note}
                    </span>
                    <a
                      href={sanitizeHttpUrl(cfg.officialVisaSourceUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-700 font-bold hover:underline inline-flex items-center gap-1"
                    >
                      Verify Entry <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {idx > 0 && (
                    <select
                      value={leg.transferMode}
                      onChange={(e) => {
                        const mode = e.target.value as 'flight' | 'rail' | 'road';
                        setLegs((prev) =>
                          prev.map((x) => (x.id === leg.id ? { ...x, transferMode: mode } : x))
                        );
                      }}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold"
                    >
                      <option value="flight">✈ Inter-Country Flight</option>
                      <option value="rail">🚆 High-Speed Rail</option>
                      <option value="road">🚐 Cross-Border Shuttle</option>
                    </select>
                  )}

                  <label className="text-xs text-slate-600 flex items-center gap-1">
                    Nights:
                    <input
                      type="number"
                      min={1}
                      max={21}
                      value={leg.nights}
                      onChange={(e) => {
                        const n = Math.max(1, Number(e.target.value) || 1);
                        setLegs((prev) => prev.map((x) => (x.id === leg.id ? { ...x, nights: n } : x)));
                      }}
                      className="w-14 px-2 py-1 rounded-lg border border-slate-300 text-xs font-mono text-center"
                    />
                  </label>

                  <div className="text-right min-w-[110px]">
                    <div className="text-xs font-extrabold font-mono tabular-nums text-slate-900">
                      {formatPrice(legStayCost, leg.countryCode).primary}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      {formatPrice(legStayCost, leg.countryCode).local}
                    </div>
                  </div>

                  {legs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLegs((prev) => prev.filter((x) => x.id !== leg.id))}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      aria-label="Remove leg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div className="text-xs text-slate-500">
              Entry statuses are planning guidance — always confirm transit & entry rules on official government portals.
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onJumpToTab('flights')}
                className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5"
              >
                <Plane className="w-3.5 h-3.5" /> Price Connecting Flights
              </button>
              <button
                type="button"
                disabled={savingTrip}
                onClick={handleSaveRoute}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold"
              >
                {savingTrip ? 'Saving...' : 'Save Multi-Country Plan to My Trips'}
              </button>
            </div>
          </div>

          {savedBanner && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-900">
              {savedBanner}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GLOBAL FESTIVALS & EVENTS */}
      {subTab === 'festivals' && (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Global Seasonal Events, Crowds & Surge Alerts</h2>
              <p className="text-xs text-slate-600">
                Plan around or book early for major cultural festivals worldwide.
              </p>
            </div>
            <input
              type="text"
              value={eventSearch}
              onChange={(e) => setEventSearch(e.target.value)}
              placeholder="Filter event, city, or month..."
              className="w-full sm:w-64 px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {allFestivals.map((fest) => (
              <div key={fest.id} className="rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-emerald-700">
                      {fest.monthLabel} · {fest.countryCode}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                        fest.crowdLevel === 'Peak'
                          ? 'bg-rose-100 text-rose-800'
                          : fest.crowdLevel === 'High'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {fest.crowdLevel} Crowds · +{fest.priceImpactPct}% Rates
                    </span>
                  </div>
                  <h3 className="font-extrabold text-slate-900 mt-1">{fest.title}</h3>
                  <div className="text-xs text-slate-500 mt-0.5">{fest.datesLabel}</div>
                  <p className="text-xs text-slate-700 mt-2">{fest.summary}</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSelectCity(fest.cityId);
                    onJumpToTab('hotels');
                  }}
                  className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5" /> Lock Early Rates in {fest.cityId.replace(/-/g, ' ')}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
