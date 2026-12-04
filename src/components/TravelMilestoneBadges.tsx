import { useMemo } from 'react';
import {
  Award,
  CheckCircle2,
  Compass,
  Globe2,
  Lock,
  MapPin,
  Navigation,
  Route,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  GLOBAL_CITIES,
  HOTEL_LISTINGS,
  POINTS_OF_INTEREST,
  STAY_LISTINGS,
} from '../data/globalData';
import { AR_HISTORICAL_RECONSTRUCTIONS } from '../data/geoAudioToursData';
import { haversineDistanceKm } from '../utils/offlineMapPacks';
import type { VisitedPlaceRecord } from '../types';

interface TravelMilestoneBadgesProps {
  visitedPlaces: VisitedPlaceRecord[];
  onNavigateHistory?: () => void;
}

interface MilestoneDefinition {
  id: string;
  title: string;
  subtitle: string;
  tierLabel: string;
  currentValue: number;
  targetValue: number;
  unit: string;
  accentFrom: string;
  accentTo: string;
  motif: 'distance' | 'cities' | 'footprint' | 'countries' | 'pathfinder' | 'stars' | 'globe' | 'chronicler';
}

function resolveVisitedPlaceCoords(
  visit: VisitedPlaceRecord
): { lat: number; lng: number } | null {
  const needle = visit.placeName.trim().toLowerCase();
  const cityMatch =
    GLOBAL_CITIES.find((c) => c.id === visit.cityId) ||
    GLOBAL_CITIES.find(
      (c) => c.city.toLowerCase() === visit.city.trim().toLowerCase()
    );

  const poi = POINTS_OF_INTEREST.find(
    (p) =>
      p.cityId === visit.cityId &&
      (p.name.toLowerCase() === needle ||
        p.name.toLowerCase().includes(needle) ||
        needle.includes(p.name.toLowerCase()))
  );
  if (poi) return poi.coordinates;

  const hotel = HOTEL_LISTINGS.find(
    (h) =>
      h.cityId === visit.cityId &&
      (h.name.toLowerCase() === needle ||
        h.name.toLowerCase().includes(needle) ||
        needle.includes(h.name.toLowerCase()))
  );
  if (hotel) return hotel.coordinates;

  const stay = STAY_LISTINGS.find(
    (s) =>
      s.cityId === visit.cityId &&
      (s.title.toLowerCase() === needle ||
        s.title.toLowerCase().includes(needle) ||
        needle.includes(s.title.toLowerCase()))
  );
  if (stay) return stay.coordinates;

  const archive = AR_HISTORICAL_RECONSTRUCTIONS.find(
    (a) =>
      a.cityId === visit.cityId &&
      (a.title.toLowerCase() === needle ||
        a.title.toLowerCase().includes(needle) ||
        needle.includes(a.title.toLowerCase()))
  );
  if (archive) return archive.coordinates;

  return cityMatch ? cityMatch.center : null;
}

function BadgeMedallionSvg({
  motif,
  unlocked,
  accentFrom,
  accentTo,
  idSuffix,
}: {
  motif: MilestoneDefinition['motif'];
  unlocked: boolean;
  accentFrom: string;
  accentTo: string;
  idSuffix: string;
}) {
  const gradId = `milestone_grad_${idSuffix}`;

  return (
    <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
      <svg
        viewBox="0 0 64 64"
        className={`w-14 h-14 ${unlocked ? 'drop-shadow-sm' : 'opacity-65'}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={unlocked ? accentFrom : '#475569'} />
            <stop offset="100%" stopColor={unlocked ? accentTo : '#1e293b'} />
          </linearGradient>
        </defs>
        <polygon
          points="32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5"
          fill={`url(#${gradId})`}
          stroke={unlocked ? '#FDE68A' : '#64748B'}
          strokeWidth="2"
        />
        <circle
          cx="32"
          cy="32"
          r="20"
          fill="none"
          stroke={unlocked ? 'rgba(255,255,255,0.45)' : 'rgba(148,163,184,0.3)'}
          strokeDasharray={unlocked ? undefined : '3 3'}
          strokeWidth="1.5"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-white">
        {motif === 'distance' && <Route className="w-5 h-5" />}
        {motif === 'cities' && <Compass className="w-5 h-5" />}
        {motif === 'footprint' && <MapPin className="w-5 h-5" />}
        {motif === 'countries' && <Globe2 className="w-5 h-5" />}
        {motif === 'pathfinder' && <Navigation className="w-5 h-5" />}
        {motif === 'stars' && <Star className="w-5 h-5" />}
        {motif === 'globe' && <Sparkles className="w-5 h-5" />}
        {motif === 'chronicler' && <Award className="w-5 h-5" />}
      </div>
    </div>
  );
}

export function TravelMilestoneBadges({
  visitedPlaces,
  onNavigateHistory,
}: TravelMilestoneBadgesProps) {
  const stats = useMemo(() => {
    const ordered = [...visitedPlaces].sort((a, b) => {
      const dateCmp = String(a.visitedDate || '').localeCompare(
        String(b.visitedDate || '')
      );
      if (dateCmp !== 0) return dateCmp;
      return (a.createdAtMs || 0) - (b.createdAtMs || 0);
    });

    let totalDistanceKm = 0;
    let prevCoords: { lat: number; lng: number } | null = null;
    for (const visit of ordered) {
      const coords = resolveVisitedPlaceCoords(visit);
      if (coords) {
        if (prevCoords) {
          totalDistanceKm += haversineDistanceKm(prevCoords, coords);
        }
        prevCoords = coords;
      }
    }

    const uniqueCities = new Set(
      visitedPlaces.map((v) => (v.cityId || v.city).trim().toLowerCase()).filter(Boolean)
    ).size;

    const uniqueCountries = new Set(
      visitedPlaces.map((v) => v.country.trim().toLowerCase()).filter(Boolean)
    ).size;

    const curatedReviewsCount = visitedPlaces.filter(
      (v) => v.rating === 5 || Boolean(v.reviewNote && v.reviewNote.trim().length >= 8)
    ).length;

    return {
      totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
      uniqueCities,
      uniqueCountries,
      totalPlaces: visitedPlaces.length,
      curatedReviewsCount,
    };
  }, [visitedPlaces]);

  const milestones = useMemo<MilestoneDefinition[]>(
    () => [
      {
        id: 'first_100km',
        title: 'First 100km Traveled',
        subtitle: 'Log destinations spanning 100+ km between stops.',
        tierLabel: 'Distance Milestone',
        currentValue: stats.totalDistanceKm,
        targetValue: 100,
        unit: 'km',
        accentFrom: '#0D9488',
        accentTo: '#0B1D3A',
        motif: 'distance',
      },
      {
        id: 'five_city_explorer',
        title: '5-City Explorer',
        subtitle: 'Record visited places across 5 distinct global cities.',
        tierLabel: 'City Milestone',
        currentValue: stats.uniqueCities,
        targetValue: 5,
        unit: 'cities',
        accentFrom: '#EA580C',
        accentTo: '#9A3412',
        motif: 'cities',
      },
      {
        id: 'first_footprint',
        title: 'First Journey Footprint',
        subtitle: 'Check in and rate your first visited place.',
        tierLabel: 'Starter Badge',
        currentValue: stats.totalPlaces,
        targetValue: 1,
        unit: 'place',
        accentFrom: '#10B981',
        accentTo: '#065F46',
        motif: 'footprint',
      },
      {
        id: 'three_country_nomad',
        title: '3-Country Nomad',
        subtitle: 'Explore and log places across 3 countries.',
        tierLabel: 'Border Milestone',
        currentValue: stats.uniqueCountries,
        targetValue: 3,
        unit: 'countries',
        accentFrom: '#0284C7',
        accentTo: '#0B1D3A',
        motif: 'countries',
      },
      {
        id: 'pathfinder_1000km',
        title: '1,000km Pathfinder',
        subtitle: 'Accumulate 1,000+ km across your visited route.',
        tierLabel: 'Distance Tier II',
        currentValue: stats.totalDistanceKm,
        targetValue: 1000,
        unit: 'km',
        accentFrom: '#D97706',
        accentTo: '#78350F',
        motif: 'pathfinder',
      },
      {
        id: 'five_star_curator',
        title: 'Trusted Place Critic',
        subtitle: 'Leave 3+ detailed reviews or 5-star ratings.',
        tierLabel: 'Community Quality',
        currentValue: stats.curatedReviewsCount,
        targetValue: 3,
        unit: 'reviews',
        accentFrom: '#EC4899',
        accentTo: '#831843',
        motif: 'stars',
      },
      {
        id: 'intercontinental_5000km',
        title: '5,000km Intercontinental',
        subtitle: 'Span 5,000+ km across continents in your log.',
        tierLabel: 'Elite Navigator',
        currentValue: stats.totalDistanceKm,
        targetValue: 5000,
        unit: 'km',
        accentFrom: '#7C3AED',
        accentTo: '#1E1B4B',
        motif: 'globe',
      },
      {
        id: 'chronicle_10',
        title: '10-Stop Chronicler',
        subtitle: 'Build a personal archive of 10+ visited places.',
        tierLabel: 'Archive Milestone',
        currentValue: stats.totalPlaces,
        targetValue: 10,
        unit: 'places',
        accentFrom: '#F59E0B',
        accentTo: '#0B1D3A',
        motif: 'chronicler',
      },
    ],
    [stats]
  );

  const unlockedCount = milestones.filter(
    (m) => m.currentValue >= m.targetValue
  ).length;

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/90 p-5 sm:p-6 space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-bold uppercase tracking-wider text-[#EA580C] flex items-center gap-1.5">
            <Award className="w-4 h-4" />
            <span>Visited History Milestone Badges</span>
          </div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B1D3A] dark:text-white">
            Traveler Achievement Medallions ({unlockedCount}/{milestones.length} Earned)
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Unlocked automatically from your Visited Places coordinates, unique cities, countries explored, and travel reviews.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Distance
              </div>
              <div className="font-mono text-xs sm:text-sm font-bold text-[#0D9488] tabular-nums">
                {stats.totalDistanceKm.toLocaleString()} km
              </div>
            </div>
            <div className="border-x border-slate-200 dark:border-slate-800 px-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Cities
              </div>
              <div className="font-mono text-xs sm:text-sm font-bold text-[#0B1D3A] dark:text-white tabular-nums">
                {stats.uniqueCities}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Countries
              </div>
              <div className="font-mono text-xs sm:text-sm font-bold text-[#EA580C] tabular-nums">
                {stats.uniqueCountries}
              </div>
            </div>
          </div>

          {onNavigateHistory && (
            <button
              type="button"
              onClick={onNavigateHistory}
              className="px-3.5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Log Visited Place
            </button>
          )}
        </div>
      </div>

      {visitedPlaces.length === 0 && (
        <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#061021]/70 text-xs text-slate-600 dark:text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            No visited places logged yet. Add visited hotels, landmarks, or cities in your Visited History to start unlocking distance and city explorer badges.
          </span>
          {onNavigateHistory && (
            <button
              type="button"
              onClick={onNavigateHistory}
              className="text-[#EA580C] font-semibold hover:underline cursor-pointer shrink-0 self-start sm:self-auto"
            >
              Open Visited History →
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {milestones.map((m) => {
          const unlocked = m.currentValue >= m.targetValue;
          const pct = Math.min(
            100,
            Math.round((m.currentValue / Math.max(1, m.targetValue)) * 100)
          );
          return (
            <article
              key={m.id}
              className={`rounded-xl p-4 border transition flex flex-col justify-between gap-3 ${
                unlocked
                  ? 'border-amber-300/90 dark:border-amber-500/40 bg-gradient-to-br from-amber-50/50 via-white to-teal-50/40 dark:from-[#0F2747] dark:via-[#0B1D3A] dark:to-[#07162E] shadow-xs'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#061021]/60'
              }`}
            >
              <div className="flex items-start gap-3">
                <BadgeMedallionSvg
                  motif={m.motif}
                  unlocked={unlocked}
                  accentFrom={m.accentFrom}
                  accentTo={m.accentTo}
                  idSuffix={m.id}
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                      {m.tierLabel}
                    </span>
                    {unlocked ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        Earned
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-400 shrink-0">
                        <Lock className="w-3 h-3" />
                        Locked
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-[#0B1D3A] dark:text-white leading-tight">
                    {m.title}
                  </h3>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                    {m.subtitle}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  <span>
                    {Math.min(m.currentValue, m.targetValue).toLocaleString()} /{' '}
                    {m.targetValue.toLocaleString()} {m.unit}
                  </span>
                  <span
                    className={
                      unlocked
                        ? 'font-bold text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    {pct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      unlocked ? 'bg-emerald-500' : 'bg-[#0D9488]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
