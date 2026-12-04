import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Compass,
  Flame,
  Gem,
  MapPin,
  Navigation,
  Search,
  Shuffle,
  Sparkles,
  Star,
  Sun,
  Sunrise,
  Sunset,
  Tag,
  TrendingUp,
  Users,
  Utensils,
} from 'lucide-react';
import { GLOBAL_CITIES, POINTS_OF_INTEREST } from '../data/globalData';
import { EXCLUSIVE_PARTNER_DEALS } from '../data/coveredHubData';
import {
  CITY_SHOWCASE_VISUALS,
  HIDDEN_GEMS_CATALOG,
  PERSONALITY_QUIZ_RESULTS,
  SCENIC_ROUTES_CATALOG,
  TRADITIONAL_DISHES_CATALOG,
} from '../data/ultimateTourismData';
import { WorldGlobe3D } from './WorldGlobe3D';
import { WorldTimeTopBar } from '../modules/liveTracker/WorldTimeTopBar';
import type {
  AppTab,
  BookingRecord,
  FeatureSwitchesState,
  LocalEventRecord,
  PassportStampRecord,
  TravelJournalEntryRecord,
  TripPlanRecord,
  VisitedPlaceRecord,
} from '../types';
import type { FieldKitSubView } from './FieldToolkitHub';
import { TripCountdownMemoriesPanel } from './TripCountdownMemoriesPanel';

interface HomeDashboardProps {
  displayName: string;
  selectedCityId: string;
  recentlyViewedCityIds: string[];
  tripPlans: TripPlanRecord[];
  bookings: BookingRecord[];
  visitedPlaces?: VisitedPlaceRecord[];
  journalEntries?: TravelJournalEntryRecord[];
  localEvents: LocalEventRecord[];
  passportStamps: PassportStampRecord[];
  rewardsPoints: number;
  familyModeEnabled: boolean;
  featureSwitches?: FeatureSwitchesState;
  onToggleFamilyMode: () => void;
  onSelectCity: (cityId: string) => void;
  onNavigateTab: (tab: AppTab) => void;
  onOpenAiGuide: () => void;
  onOpenFieldKit?: (subView: FieldKitSubView) => void;
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
}

type CategoryFilter = 'all' | 'landmarks' | 'nature' | 'culture' | 'luxury' | 'budget';

export function HomeDashboard({
  displayName,
  selectedCityId,
  recentlyViewedCityIds,
  tripPlans,
  bookings,
  visitedPlaces = [],
  journalEntries = [],
  localEvents,
  passportStamps,
  rewardsPoints,
  familyModeEnabled,
  featureSwitches,
  onToggleFamilyMode,
  onSelectCity,
  onNavigateTab,
  onOpenAiGuide,
  onOpenFieldKit,
  onDirectionsTo,
}: HomeDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [quizStep, setQuizStep] = useState<number>(0);
  const [quizAnswers, setQuizAnswers] = useState<string[]>([]);

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const activeVisual =
    CITY_SHOWCASE_VISUALS[activeCity.id] || CITY_SHOWCASE_VISUALS.nairobi;

  const firstName = useMemo(() => {
    const clean = (displayName || 'Traveler').trim();
    return clean.split(/\s+/)[0] || 'Traveler';
  }, [displayName]);

  const filteredCities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return GLOBAL_CITIES.filter((c) => {
      const visual = CITY_SHOWCASE_VISUALS[c.id];
      const textMatch =
        !q ||
        c.city.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.knownFor.toLowerCase().includes(q) ||
        POINTS_OF_INTEREST.some(
          (p) => p.cityId === c.id && p.name.toLowerCase().includes(q)
        );
      if (!textMatch) return false;
      if (categoryFilter === 'all') return true;
      if (!visual) return true;
      if (categoryFilter === 'landmarks') {
        return visual.vibes.some((v) => v === 'history' || v === 'heritage' || v === 'urban');
      }
      if (categoryFilter === 'nature') {
        return visual.vibes.some((v) => v === 'wildlife' || v === 'nature' || v === 'beach' || v === 'scenic');
      }
      if (categoryFilter === 'culture') {
        return visual.vibes.some((v) => v === 'culture' || v === 'food' || v === 'art');
      }
      if (categoryFilter === 'luxury') {
        return visual.avgDailyUsd >= 175 || visual.vibes.includes('luxury');
      }
      if (categoryFilter === 'budget') {
        return visual.avgDailyUsd < 150;
      }
      return true;
    });
  }, [searchQuery, categoryFilter]);

  const recentlyViewedCities = useMemo(() => {
    const seen = new Set<string>();
    const out = [];
    for (const id of recentlyViewedCityIds) {
      if (seen.has(id)) continue;
      const city = GLOBAL_CITIES.find((c) => c.id === id);
      if (city) {
        seen.add(id);
        out.push(city);
      }
    }
    return out;
  }, [recentlyViewedCityIds]);

  const nextTripInfo = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const upcoming = tripPlans
      .filter((p) => p.travelDate && p.travelDate >= todayIso)
      .sort((a, b) => a.travelDate.localeCompare(b.travelDate))[0];
    if (!upcoming) return null;
    const diffMs = new Date(`${upcoming.travelDate}T08:00:00`).getTime() - Date.now();
    const days = Math.max(0, Math.ceil(diffMs / 86400000));
    return { plan: upcoming, days };
  }, [tripPlans]);

  const cityHiddenGems = useMemo(
    () =>
      HIDDEN_GEMS_CATALOG.filter((g) => g.cityId === activeCity.id).length > 0
        ? HIDDEN_GEMS_CATALOG.filter((g) => g.cityId === activeCity.id)
        : HIDDEN_GEMS_CATALOG.slice(0, 2),
    [activeCity.id]
  );

  const cityDishes = useMemo(
    () =>
      TRADITIONAL_DISHES_CATALOG.filter((d) => d.cityId === activeCity.id).length > 0
        ? TRADITIONAL_DISHES_CATALOG.filter((d) => d.cityId === activeCity.id)
        : TRADITIONAL_DISHES_CATALOG.slice(0, 2),
    [activeCity.id]
  );

  const cityScenicRoutes = useMemo(
    () =>
      SCENIC_ROUTES_CATALOG.filter((r) => r.cityId === activeCity.id).length > 0
        ? SCENIC_ROUTES_CATALOG.filter((r) => r.cityId === activeCity.id)
        : SCENIC_ROUTES_CATALOG.slice(0, 2),
    [activeCity.id]
  );

  const cityEvents = useMemo(
    () => localEvents.filter((e) => e.cityId === activeCity.id).slice(0, 3),
    [localEvents, activeCity.id]
  );

  const cityDeals = useMemo(
    () =>
      EXCLUSIVE_PARTNER_DEALS.filter((d) => d.cityId === activeCity.id).length > 0
        ? EXCLUSIVE_PARTNER_DEALS.filter((d) => d.cityId === activeCity.id).slice(0, 2)
        : EXCLUSIVE_PARTNER_DEALS.slice(0, 2),
    [activeCity.id]
  );

  const handleSurpriseMe = () => {
    const others = GLOBAL_CITIES.filter((c) => c.id !== activeCity.id);
    const pick = others[Math.floor(Math.random() * others.length)] || GLOBAL_CITIES[0];
    onSelectCity(pick.id);
  };

  const quizQuestions = [
    {
      prompt: 'Which morning energy fits you best?',
      choices: [
        { id: 'wildlife_outdoor', label: 'Sunrise trails & wild nature encounters' },
        { id: 'culinary_culture', label: 'Traditional markets & heritage alleyways' },
        { id: 'art_romance', label: 'Riverfront cafés & world-class art' },
        { id: 'history_urban', label: 'Iconic landmarks & lively districts' },
      ],
    },
    {
      prompt: 'Preferred evening highlight?',
      choices: [
        { id: 'wildlife_outdoor', label: 'Stargazing or canopy lodge dinner' },
        { id: 'culinary_culture', label: 'Hands-on street food & craft workshops' },
        { id: 'art_romance', label: 'Golden hour cruise or gallery late hours' },
        { id: 'history_urban', label: 'West End theater or illuminated skyline' },
      ],
    },
    {
      prompt: 'Ideal travel pace?',
      choices: [
        { id: 'wildlife_outdoor', label: 'Active outdoor expedition' },
        { id: 'culinary_culture', label: 'Slow neighborhood immersion' },
        { id: 'art_romance', label: 'Unrushed architectural strolls' },
        { id: 'history_urban', label: 'Packed cultural itinerary' },
      ],
    },
  ];

  const quizWinner = useMemo(() => {
    if (quizAnswers.length < quizQuestions.length) return null;
    const counts: Record<string, number> = {};
    for (const ans of quizAnswers) {
      counts[ans] = (counts[ans] || 0) + 1;
    }
    const topKey = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'wildlife_outdoor';
    return PERSONALITY_QUIZ_RESULTS[topKey] || PERSONALITY_QUIZ_RESULTS.wildlife_outdoor;
  }, [quizAnswers, quizQuestions.length]);

  return (
    <div className="space-y-8">
      {featureSwitches?.worldTimeBar !== false && (
        <WorldTimeTopBar
          selectedCityId={selectedCityId}
          onSelectCity={onSelectCity}
          compact
        />
      )}

      {/* Deep Navy & Turquoise Editorial Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-[#0B1D3A] text-white shadow-xl border border-[#14B8A6]/25">
        <div
          className="absolute inset-0 opacity-25 bg-cover bg-center"
          style={{ backgroundImage: `url(${activeVisual.image})` }}
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#0B1D3A]/95 via-[#0F294A]/90 to-[#0D9488]/65" />

        <div className="relative z-10 p-6 sm:p-8 lg:p-10 grid lg:grid-cols-[1.35fr_0.85fr] gap-8 items-center">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-teal-200">
              <span className="inline-flex items-center gap-1.5 font-semibold tracking-wide uppercase">
                <Compass className="w-4 h-4 text-[#14B8A6]" />
                Welcome back, {firstName}
              </span>
              {nextTripInfo && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 text-amber-200">
                  <CalendarDays className="w-3.5 h-3.5" />
                  {nextTripInfo.days === 0
                    ? `Departing today: ${nextTripInfo.plan.destinationName}`
                    : `${nextTripInfo.days}d until ${nextTripInfo.plan.destinationName}`}
                </span>
              )}
              {familyModeEnabled && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-500/20 text-teal-100">
                  <Users className="w-3.5 h-3.5" />
                  Family Mode Active
                </span>
              )}
            </div>

            <div className="space-y-2">
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.08] text-white">
                Explore {activeCity.city}, {activeCity.country}
              </h1>
              <p className="text-sm sm:text-base text-slate-200 max-w-2xl leading-relaxed">
                {activeVisual.tagline}. Intelligent itinerary planning, offline routes, trusted bookings, and live local intelligence built for every mile.
              </p>
            </div>

            {/* Unified Destination Search Bar */}
            <div className="flex flex-col sm:flex-row gap-2.5 max-w-2xl">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search destinations, landmarks, beaches, or cuisine..."
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white text-[#0B1D3A] placeholder:text-slate-400 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#14B8A6]"
                />
              </div>
              <button
                type="button"
                onClick={handleSurpriseMe}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-semibold transition cursor-pointer shrink-0"
              >
                <Shuffle className="w-4 h-4" />
                <span>Surprise Me</span>
              </button>
              <button
                type="button"
                onClick={onOpenAiGuide}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold transition cursor-pointer shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>AI Guide</span>
              </button>
            </div>

            {/* Quick Action Strip */}
            <div className="flex flex-wrap gap-2.5 pt-1 text-xs">
              <button
                type="button"
                onClick={() => onNavigateTab('maps')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold transition cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-[#14B8A6]" />
                <span>Interactive Map</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('mytrips')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold transition cursor-pointer"
              >
                <CalendarDays className="w-3.5 h-3.5 text-[#14B8A6]" />
                <span>My Trips ({tripPlans.length})</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('passport')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold transition cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-amber-300" />
                <span>Passport ({passportStamps.length} stamps)</span>
              </button>
              <button
                type="button"
                onClick={onToggleFamilyMode}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold transition cursor-pointer ${
                  familyModeEnabled
                    ? 'bg-teal-500 text-white'
                    : 'bg-white/10 hover:bg-white/20 text-slate-100'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>{familyModeEnabled ? 'Family Mode: ON' : 'Family Mode'}</span>
              </button>
              {featureSwitches?.liveTripTracker !== false && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('live_trip')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0D9488] hover:bg-teal-600 text-white font-semibold transition cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Live Trip &amp; Compass</span>
                </button>
              )}
              {featureSwitches?.dangerZoneAlerts !== false && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('safety_alerts')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold transition cursor-pointer"
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>Safety Alerts</span>
                </button>
              )}
              {featureSwitches?.familyWalletHub !== false && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('family')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold transition cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-teal-300" />
                  <span>Family Wallet</span>
                </button>
              )}
              {featureSwitches?.inAppCalls !== false && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('calls')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold transition cursor-pointer"
                >
                  <span>In-App Calls</span>
                </button>
              )}
              {featureSwitches?.localExperiences !== false && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('experiences')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold transition cursor-pointer"
                >
                  <Utensils className="w-3.5 h-3.5 text-amber-300" />
                  <span>Hosts &amp; Bucket List</span>
                </button>
              )}
              {featureSwitches?.creatorDiaries !== false && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('creators')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-teal-300" />
                  <span>Creators &amp; Impact</span>
                </button>
              )}
            </div>
          </div>

          {/* Right Live Destination Weather & Quick Stats Card */}
          <div className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-200">
                  Live Destination Brief
                </p>
                <h2 className="font-display text-xl font-bold text-white mt-0.5">
                  {activeCity.city} · {activeVisual.crowdStatus} Crowds
                </h2>
              </div>
              <div className="text-right">
                <div className="flex items-center justify-end gap-1.5 text-2xl font-bold tabular-nums text-white">
                  <Sun className="w-5 h-5 text-amber-300" />
                  <span>{activeVisual.tempC}°C</span>
                </div>
                <p className="text-[11px] text-slate-200">{activeVisual.weatherLabel}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl bg-[#0B1D3A]/60 border border-white/10 p-2.5">
                <div className="flex items-center gap-1 text-teal-200 text-[10px] font-semibold">
                  <Sunrise className="w-3.5 h-3.5" />
                  <span>Sunrise</span>
                </div>
                <p className="font-mono font-bold text-white mt-1 tabular-nums">
                  {activeVisual.sunrise}
                </p>
              </div>
              <div className="rounded-xl bg-[#0B1D3A]/60 border border-white/10 p-2.5">
                <div className="flex items-center gap-1 text-amber-200 text-[10px] font-semibold">
                  <Sunset className="w-3.5 h-3.5" />
                  <span>Sunset</span>
                </div>
                <p className="font-mono font-bold text-white mt-1 tabular-nums">
                  {activeVisual.sunset}
                </p>
              </div>
              <div className="rounded-xl bg-[#0B1D3A]/60 border border-white/10 p-2.5">
                <div className="flex items-center gap-1 text-teal-200 text-[10px] font-semibold">
                  <Tag className="w-3.5 h-3.5" />
                  <span>Avg / Day</span>
                </div>
                <p className="font-mono font-bold text-white mt-1 tabular-nums">
                  ${activeVisual.avgDailyUsd}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1 border-t border-white/15">
              <span className="text-slate-200">
                Active bookings: <strong className="text-white tabular-nums">{bookings.filter((b) => b.status !== 'cancelled').length}</strong> · Points: <strong className="text-amber-300 tabular-nums">{rewardsPoints}</strong>
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('destination')}
                className="text-teal-200 hover:text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>City Intel</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Recently Viewed Shelf */}
      {recentlyViewedCities.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white">
              Recently Viewed Destinations
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Jump back in with one tap
            </span>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {recentlyViewedCities.map((city) => {
              const vis = CITY_SHOWCASE_VISUALS[city.id] || CITY_SHOWCASE_VISUALS.nairobi;
              const isCurrent = city.id === activeCity.id;
              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => onSelectCity(city.id)}
                  className={`shrink-0 w-56 rounded-2xl border p-2.5 text-left transition cursor-pointer flex items-center gap-3 ${
                    isCurrent
                      ? 'border-[#0D9488] bg-teal-50/70 dark:bg-teal-950/35'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/65 hover:border-[#0D9488]'
                  }`}
                >
                  <img
                    src={vis.image}
                    alt={`${city.city}, ${city.country}`}
                    className="w-12 h-12 rounded-xl object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[#0B1D3A] dark:text-white truncate">
                      {city.city}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-300 truncate">
                      {city.country} · {vis.tempC}°C
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Interactive 3D World Map & Country Profile Discovery */}
      <WorldGlobe3D
        selectedCityId={activeCity.id}
        onSelectCity={onSelectCity}
        onNavigateTab={onNavigateTab}
      />

      {/* Featured & Trending Destinations with Category Filters */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#0D9488]" />
              <span>Featured & Trending Destinations</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Select a destination to update your live guides, offline maps, bookings, and AI recommendations.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'landmarks', label: 'Landmarks' },
                { id: 'nature', label: 'Nature & Beaches' },
                { id: 'culture', label: 'Culture & Food' },
                { id: 'luxury', label: 'Luxury' },
                { id: 'budget', label: 'Budget-Friendly' },
              ] as Array<{ id: CategoryFilter; label: string }>
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  categoryFilter === cat.id
                    ? 'bg-[#0B1D3A] dark:bg-[#0D9488] text-white'
                    : 'bg-white dark:bg-[#0F294A]/70 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:border-[#0D9488]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCities.map((city) => {
            const vis = CITY_SHOWCASE_VISUALS[city.id] || CITY_SHOWCASE_VISUALS.nairobi;
            const selected = city.id === activeCity.id;
            return (
              <div
                key={city.id}
                className={`group rounded-2xl overflow-hidden border transition flex flex-col bg-white dark:bg-[#0B1D3A]/85 ${
                  selected
                    ? 'border-[#0D9488] ring-2 ring-[#0D9488]/25 shadow-lg'
                    : 'border-slate-200 dark:border-slate-800 hover:border-[#0D9488]/60 shadow-xs'
                }`}
              >
                <div className="relative h-40 overflow-hidden">
                  <img
                    src={vis.image}
                    alt={`${city.city}, ${city.country}`}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B1D3A]/85 via-transparent to-transparent" />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-[#0B1D3A]/85 text-white text-[11px] font-semibold">
                      {vis.tempC}°C · {vis.crowdStatus}
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between text-white">
                    <div>
                      <h3 className="font-display text-lg font-bold leading-tight">
                        {city.city}
                      </h3>
                      <p className="text-xs text-slate-200">{city.country}</p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-teal-200 tabular-nums">
                      ~${vis.avgDailyUsd}/day
                    </span>
                  </div>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {vis.tagline}
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => onSelectCity(city.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
                        selected
                          ? 'bg-[#0D9488] text-white'
                          : 'bg-[#0B1D3A] hover:bg-[#102A52] text-white'
                      }`}
                    >
                      {selected ? 'Active City' : 'Select City'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCity(city.id);
                        onNavigateTab('explore');
                      }}
                      className="text-xs font-semibold text-[#0D9488] dark:text-teal-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Stays & Tours</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recommended Attractions & Hidden Gems + Scenic Routes */}
      <section className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
                <Star className="w-4 h-4 text-[#EA580C]" />
                <span>Nearby Highlights in {activeCity.city}</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-300">
                {familyModeEnabled
                  ? 'Sorted with family comfort and daytime access in mind.'
                  : 'Top attractions with verified GPS navigation.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('search')}
              className="text-xs font-semibold text-[#0D9488] dark:text-teal-300 hover:underline cursor-pointer"
            >
              View Directory
            </button>
          </div>
          <div className="space-y-2.5">
            {POINTS_OF_INTEREST.filter((p) => p.cityId === activeCity.id)
              .slice(0, 4)
              .map((site) => (
                <div
                  key={site.id}
                  className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/70 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0B1D3A] dark:text-white truncate">
                      {site.name}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {site.categoryLabel} · {site.description}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDirectionsTo(site.name, site.coordinates)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Go</span>
                  </button>
                </div>
              ))}
          </div>
        </div>

        {/* Hidden Gems & Scenic Routes */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
                <Gem className="w-4 h-4 text-[#0D9488]" />
                <span>Hidden Gems & Scenic Loops</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-300">
                Quiet local spots away from crowded bus queues.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAiGuide}
              className="text-xs font-semibold text-[#EA580C] hover:underline cursor-pointer"
            >
              Ask AI Guide
            </button>
          </div>

          <div className="space-y-2.5">
            {cityHiddenGems.map((gem) => (
              <div
                key={gem.id}
                className="rounded-xl border border-teal-200/70 dark:border-teal-500/25 bg-teal-50/50 dark:bg-teal-950/25 p-3 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[#0B1D3A] dark:text-white">
                      {gem.title}
                    </div>
                    <div className="text-[11px] text-[#0D9488] dark:text-teal-300 font-semibold">
                      {gem.neighborhood} · Quietest {gem.quietBestWindow} · Crowd score {gem.touristCrowdScore}/100
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDirectionsTo(gem.title, gem.coordinates)}
                    className="px-2.5 py-1 rounded-lg bg-[#0B1D3A] text-white text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    Route
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{gem.whyHidden}</p>
              </div>
            ))}

            {cityScenicRoutes.slice(0, 1).map((route) => (
              <div
                key={route.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/70 p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase tracking-wide text-[#EA580C]">
                    Scenic {route.mode} · {route.distanceKm} km · {route.durationMins}m
                  </div>
                  <div className="text-sm font-semibold text-[#0B1D3A] dark:text-white truncate">
                    {route.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-300 truncate">
                    Best light: {route.bestLightWindow}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDirectionsTo(route.title, route.startCoords)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#0D9488] text-[#0D9488] dark:text-teal-300 text-xs font-semibold cursor-pointer shrink-0"
                >
                  Start Loop
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Traditional Dishes, Upcoming Events & Travel Offers */}
      <section className="grid lg:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
              <Utensils className="w-4 h-4 text-[#EA580C]" />
              <span>Local Traditional Food</span>
            </h3>
            <button
              type="button"
              onClick={onOpenAiGuide}
              className="text-xs font-semibold text-[#0D9488] dark:text-teal-300 hover:underline cursor-pointer"
            >
              Scan Dish
            </button>
          </div>
          {cityDishes.map((dish) => (
            <div key={dish.id} className="rounded-xl bg-slate-50 dark:bg-[#061021]/70 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#0B1D3A] dark:text-white">
                  {dish.dishName}
                </span>
                <span className="text-xs font-mono font-bold text-[#0D9488] tabular-nums">
                  {dish.fairPriceUsd}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{dish.originStory}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Try at: {dish.whereToTry}
              </p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#0D9488]" />
              <span>Upcoming Events & Meetups</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('community')}
              className="text-xs font-semibold text-[#0D9488] dark:text-teal-300 hover:underline cursor-pointer"
            >
              Community
            </button>
          </div>
          {cityEvents.length === 0 ? (
            <div className="rounded-xl bg-slate-50 dark:bg-[#061021]/70 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-2">
              <p>No live community meetups scheduled yet in {activeCity.city}.</p>
              <button
                type="button"
                onClick={() => onNavigateTab('community')}
                className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white font-semibold cursor-pointer"
              >
                Host or Browse Meetups
              </button>
            </div>
          ) : (
            cityEvents.map((evt) => (
              <div key={evt.id} className="rounded-xl bg-slate-50 dark:bg-[#061021]/70 p-3 space-y-1">
                <div className="text-sm font-semibold text-[#0B1D3A] dark:text-white">
                  {evt.title}
                </div>
                <div className="text-[11px] text-[#0D9488] dark:text-teal-300 font-semibold">
                  {evt.dateLabel} · {evt.timeLabel} · {evt.meetingSpot}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#EA580C]" />
              <span>Special Travel Offers</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('rewards')}
              className="text-xs font-semibold text-[#0D9488] dark:text-teal-300 hover:underline cursor-pointer"
            >
              All Rewards
            </button>
          </div>
          {cityDeals.map((deal) => (
            <div key={deal.id} className="rounded-xl bg-orange-50/70 dark:bg-orange-950/25 border border-orange-200/70 dark:border-orange-500/20 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#0B1D3A] dark:text-white">
                  {deal.title}
                </span>
                <span className="text-xs font-mono font-bold text-[#EA580C] tabular-nums">
                  ${deal.dealPriceUsd}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{deal.partnerName}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Trip Countdowns & One-Year-Ago Travel Memories */}
      <TripCountdownMemoriesPanel
        tripPlans={tripPlans}
        bookings={bookings}
        visitedPlaces={visitedPlaces}
        journalEntries={journalEntries}
        onSelectCity={onSelectCity}
        onNavigateTab={onNavigateTab}
        onOpenBagTag={
          onOpenFieldKit
            ? () => onOpenFieldKit('bag_tag')
            : () => onNavigateTab('fieldkit')
        }
      />

      {/* Quick Smart Travel Tools Bar */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-[#0B1D3A] dark:text-white">
          Traveler Smart Protection &amp; Extras:
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              onOpenFieldKit ? onOpenFieldKit('price_lens') : onNavigateTab('fieldkit')
            }
            className="px-3 py-1.5 rounded-lg bg-orange-500/15 text-orange-700 dark:text-orange-300 font-semibold hover:bg-orange-500/25 cursor-pointer"
          >
            Price Lens Camera
          </button>
          <button
            type="button"
            onClick={() =>
              onOpenFieldKit ? onOpenFieldKit('bag_tag') : onNavigateTab('fieldkit')
            }
            className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold hover:bg-emerald-500/25 cursor-pointer"
          >
            Navia QR Bag Tag
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('explore')}
            className="px-3 py-1.5 rounded-lg bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold hover:bg-sky-500/25 cursor-pointer"
          >
            Book Photographers
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('covered')}
            className="px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold hover:bg-amber-500/25 cursor-pointer"
          >
            Insurance Claim Helper
          </button>
        </div>
      </section>

      {/* Interactive Travel Personality Quiz */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-[#0B1D3A] to-[#0F294A] text-white p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-300">
              Interactive Travel Inspiration
            </p>
            <h2 className="font-display text-xl font-bold">
              Find Your Destination Match in 3 Questions
            </h2>
          </div>
          {quizAnswers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuizAnswers([]);
                setQuizStep(0);
              }}
              className="text-xs font-semibold text-teal-200 hover:text-white underline cursor-pointer self-start"
            >
              Retake Quiz
            </button>
          )}
        </div>

        {!quizWinner ? (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-slate-100">
              Question {quizStep + 1} of {quizQuestions.length}: {quizQuestions[quizStep].prompt}
            </p>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {quizQuestions[quizStep].choices.map((ch) => (
                <button
                  key={ch.label}
                  type="button"
                  onClick={() => {
                    setQuizAnswers((prev) => [...prev, ch.id]);
                    setQuizStep((s) => s + 1);
                  }}
                  className="text-left p-3.5 rounded-xl bg-white/10 hover:bg-[#0D9488]/40 border border-white/15 text-xs sm:text-sm font-medium transition cursor-pointer"
                >
                  {ch.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-white/10 border border-teal-400/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-teal-300">
                Your Match: {quizWinner.title}
              </div>
              <p className="text-sm text-slate-100">{quizWinner.whyMatch}</p>
              <p className="text-xs text-slate-300">Suggested AI Mood: “{quizWinner.sampleMood}”</p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onSelectCity(quizWinner.cityId);
                  onNavigateTab('aiguide');
                }}
                className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold cursor-pointer"
              >
                Build This Trip in AI Guide
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
