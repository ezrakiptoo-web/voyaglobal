import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Globe,
  Pin,
  Search,
  Sparkles,
  Sun,
  Moon,
  X,
  ArrowRightLeft,
} from 'lucide-react';
import { GLOBAL_CITIES, GLOBAL_DESTINATIONS } from '../data/globalData';

export interface WorldZone {
  id: string;
  city: string;
  country: string;
  timeZone: string;
  code: string;
  region: string;
}

export const WORLD_TIME_ZONES: WorldZone[] = [
  {
    id: 'nairobi',
    city: 'Nairobi',
    country: 'Kenya',
    timeZone: 'Africa/Nairobi',
    code: 'EAT',
    region: 'East Africa',
  },
  {
    id: 'london',
    city: 'London',
    country: 'United Kingdom',
    timeZone: 'Europe/London',
    code: 'GMT/BST',
    region: 'Europe',
  },
  {
    id: 'tokyo',
    city: 'Tokyo',
    country: 'Japan',
    timeZone: 'Asia/Tokyo',
    code: 'JST',
    region: 'East Asia',
  },
  {
    id: 'paris',
    city: 'Paris',
    country: 'France',
    timeZone: 'Europe/Paris',
    code: 'CET',
    region: 'Europe',
  },
  {
    id: 'dubai',
    city: 'Dubai',
    country: 'United Arab Emirates',
    timeZone: 'Asia/Dubai',
    code: 'GST',
    region: 'Middle East',
  },
  {
    id: 'newyork',
    city: 'New York',
    country: 'United States',
    timeZone: 'America/New_York',
    code: 'ET',
    region: 'North America',
  },
  {
    id: 'capetown',
    city: 'Cape Town',
    country: 'South Africa',
    timeZone: 'Africa/Johannesburg',
    code: 'SAST',
    region: 'Southern Africa',
  },
  {
    id: 'bali',
    city: 'Bali',
    country: 'Indonesia',
    timeZone: 'Asia/Makassar',
    code: 'WITA',
    region: 'Southeast Asia',
  },
  {
    id: 'losangeles',
    city: 'Los Angeles',
    country: 'United States',
    timeZone: 'America/Los_Angeles',
    code: 'PT',
    region: 'North America',
  },
  {
    id: 'singapore',
    city: 'Singapore',
    country: 'Singapore',
    timeZone: 'Asia/Singapore',
    code: 'SGT',
    region: 'Southeast Asia',
  },
  {
    id: 'sydney',
    city: 'Sydney',
    country: 'Australia',
    timeZone: 'Australia/Sydney',
    code: 'AET',
    region: 'Oceania',
  },
  {
    id: 'frankfurt',
    city: 'Frankfurt',
    country: 'Germany',
    timeZone: 'Europe/Berlin',
    code: 'CET',
    region: 'Europe',
  },
  {
    id: 'mumbai',
    city: 'Mumbai',
    country: 'India',
    timeZone: 'Asia/Kolkata',
    code: 'IST',
    region: 'South Asia',
  },
  {
    id: 'cairo',
    city: 'Cairo',
    country: 'Egypt',
    timeZone: 'Africa/Cairo',
    code: 'EET',
    region: 'North Africa',
  },
  {
    id: 'saopaulo',
    city: 'São Paulo',
    country: 'Brazil',
    timeZone: 'America/Sao_Paulo',
    code: 'BRT',
    region: 'South America',
  },
  {
    id: 'seoul',
    city: 'Seoul',
    country: 'South Korea',
    timeZone: 'Asia/Seoul',
    code: 'KST',
    region: 'East Asia',
  },
];

const PINNED_STORAGE_KEY = 'vg_world_clocks_v1';

export function getAllWorldZones(): WorldZone[] {
  const existingIds = new Set(WORLD_TIME_ZONES.map((z) => z.id));
  const extra: WorldZone[] = GLOBAL_DESTINATIONS.filter(
    (d) => !existingIds.has(d.id)
  ).map((d) => ({
    id: d.id,
    city: d.city,
    country: d.country,
    timeZone: d.timezone,
    code: d.airportIata || d.countryCode,
    region: d.continent,
  }));
  return [...WORLD_TIME_ZONES, ...extra];
}

export function getCityTimeZone(cityId: string): WorldZone {
  const all = getAllWorldZones();
  return all.find((z) => z.id === cityId) || all[0];
}

function getTimezoneOffsetMinutes(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = Number(p.value);
    }
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  const asUtc = Date.UTC(
    map.year,
    map.month - 1,
    map.day,
    hour,
    map.minute,
    map.second
  );
  return Math.round((asUtc - date.getTime()) / 60000);
}

function formatOffsetLabel(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m === 0 ? `UTC${sign}${h}` : `UTC${sign}${h}:${String(m).padStart(2, '0')}`;
}

function formatDiffLabel(diffMinutes: number): string {
  if (diffMinutes === 0) return 'Same time';
  const sign = diffMinutes > 0 ? '+' : '-';
  const abs = Math.abs(diffMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const part = m === 0 ? `${h}h` : `${h}h ${m}m`;
  return `${sign}${part} ${diffMinutes > 0 ? 'ahead' : 'behind'}`;
}

function getZoneSnapshot(date: Date, timeZone: string, use24h: boolean) {
  const timeStr = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: !use24h,
  }).format(date);

  const shortTimeStr = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: !use24h,
  }).format(date);

  const dateStr = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date);

  const hourNum = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      hour12: false,
    }).format(date)
  ) % 24;

  const isDaytime = hourNum >= 6 && hourNum < 19;
  const offsetMinutes = getTimezoneOffsetMinutes(date, timeZone);

  return {
    timeStr,
    shortTimeStr,
    dateStr,
    hourNum,
    isDaytime,
    offsetMinutes,
    utcLabel: formatOffsetLabel(offsetMinutes),
  };
}

interface WorldClockChipProps {
  selectedCityId: string;
  onClick: () => void;
}

export function WorldClockChip({
  selectedCityId,
  onClick,
}: WorldClockChipProps) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const destZone = getCityTimeZone(selectedCityId);
  const destSnap = getZoneSnapshot(now, destZone.timeZone, false);

  return (
    <button
      type="button"
      onClick={onClick}
      title="Open World Time System & Timezone Converter"
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black hover:border-orange-400 text-neutral-800 dark:text-neutral-200 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
    >
      <Clock className="w-3 h-3 text-orange-600 dark:text-orange-400" />
      <span className="font-mono tabular-nums">
        {destZone.city} {destSnap.shortTimeStr}
      </span>
      <span className="hidden sm:inline text-neutral-400">·</span>
      <span className="hidden sm:inline font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
        {destSnap.utcLabel}
      </span>
    </button>
  );
}

interface WorldClockPanelProps {
  selectedCityId: string;
  onSelectCity?: (cityId: string) => void;
  compact?: boolean;
}

export function WorldClockPanel({
  selectedCityId,
  onSelectCity,
  compact = false,
}: WorldClockPanelProps) {
  const [now, setNow] = useState(() => new Date());
  const [use24h, setUse24h] = useState(false);
  const [search, setSearch] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') {
      return ['nairobi', 'london', 'tokyo', 'newyork', 'dubai'];
    }
    try {
      const saved = localStorage.getItem(PINNED_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback defaults
    }
    return ['nairobi', 'london', 'tokyo', 'newyork', 'dubai'];
  });

  // Timezone planner state
  const [plannerMode, setPlannerMode] = useState<'live' | 'custom'>('live');
  const [plannerBaseZoneId, setPlannerBaseZoneId] = useState<string>(selectedCityId);
  const [plannerTimeInput, setPlannerTimeInput] = useState('09:00');

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setPlannerBaseZoneId(selectedCityId);
  }, [selectedCityId]);

  const togglePin = (id: string) => {
    setPinnedIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id];
      try {
        localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const localZone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    []
  );
  const localSnap = getZoneSnapshot(now, localZone, use24h);
  const activeDest = getCityTimeZone(selectedCityId);

  // Reference instant either live or offset to plannerTimeInput in plannerBaseZoneId
  const referenceDate = useMemo(() => {
    if (plannerMode === 'live') return now;
    const [hhStr, mmStr] = plannerTimeInput.split(':');
    const targetH = Number(hhStr) || 0;
    const targetM = Number(mmStr) || 0;
    const baseZone = getCityTimeZone(plannerBaseZoneId);
    const currentOffset = getTimezoneOffsetMinutes(now, baseZone.timeZone);
    const localParts = new Intl.DateTimeFormat('en-US', {
      timeZone: baseZone.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const map: Record<string, number> = {};
    for (const p of localParts) {
      if (p.type !== 'literal') map[p.type] = Number(p.value);
    }
    const utcMs =
      Date.UTC(map.year, map.month - 1, map.day, targetH, targetM, 0) -
      currentOffset * 60000;
    return new Date(utcMs);
  }, [now, plannerMode, plannerTimeInput, plannerBaseZoneId]);

  const activeDestSnap = getZoneSnapshot(
    referenceDate,
    activeDest.timeZone,
    use24h
  );
  const activeDiff = activeDestSnap.offsetMinutes - localSnap.offsetMinutes;

  const filteredZones = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = WORLD_TIME_ZONES.filter((z) => {
      if (!q) return true;
      return (
        z.city.toLowerCase().includes(q) ||
        z.country.toLowerCase().includes(q) ||
        z.code.toLowerCase().includes(q) ||
        z.region.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const aPin = pinnedIds.includes(a.id) ? 0 : 1;
      const bPin = pinnedIds.includes(b.id) ? 0 : 1;
      if (aPin !== bPin) return aPin - bPin;
      if (a.id === selectedCityId) return -1;
      if (b.id === selectedCityId) return 1;
      return 0;
    });
  }, [search, pinnedIds, selectedCityId]);

  const isHubCity = (id: string) => GLOBAL_CITIES.some((c) => c.id === id);

  return (
    <section className="p-5 sm:p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
              NaviaGlobal World Time System
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Synchronized live destination clocks, UTC offsets, and flight/meeting time converter across global travel hubs.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-neutral-200 dark:border-orange-500/25 p-0.5 bg-neutral-50 dark:bg-black text-xs">
            <button
              type="button"
              onClick={() => setUse24h(false)}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                !use24h
                  ? 'bg-orange-600 text-white'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              12-Hour
            </button>
            <button
              type="button"
              onClick={() => setUse24h(true)}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                use24h
                  ? 'bg-orange-600 text-white'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              24-Hour
            </button>
          </div>

          <div className="inline-flex rounded-lg border border-neutral-200 dark:border-orange-500/25 p-0.5 bg-neutral-50 dark:bg-black text-xs">
            <button
              type="button"
              onClick={() => setPlannerMode('live')}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                plannerMode === 'live'
                  ? 'bg-neutral-950 dark:bg-orange-600 text-white'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              Live Now
            </button>
            <button
              type="button"
              onClick={() => setPlannerMode('custom')}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                plannerMode === 'custom'
                  ? 'bg-neutral-950 dark:bg-orange-600 text-white'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              Plan Time
            </button>
          </div>
        </div>
      </div>

      {/* Primary Two-Clock Comparison Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-orange-500" />
              <span>Your Device Time ({localZone})</span>
            </div>
            <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white tabular-nums">
              {getZoneSnapshot(referenceDate, localZone, use24h).timeStr}
            </div>
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              {getZoneSnapshot(referenceDate, localZone, use24h).dateStr} ·{' '}
              {localSnap.utcLabel}
            </div>
          </div>
          <div className="text-right text-xs">
            <span className="inline-flex items-center gap-1 font-medium text-neutral-700 dark:text-neutral-300">
              {localSnap.isDaytime ? (
                <Sun className="w-4 h-4 text-orange-500" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-400" />
              )}
              <span>{localSnap.isDaytime ? 'Daytime' : 'Night'}</span>
            </span>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-orange-300 dark:border-orange-500/35 bg-orange-50/50 dark:bg-orange-950/25 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-medium text-orange-700 dark:text-orange-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                Active Destination: {activeDest.city}, {activeDest.country}
              </span>
            </div>
            <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white tabular-nums">
              {activeDestSnap.timeStr}
            </div>
            <div className="text-xs text-neutral-600 dark:text-neutral-300">
              {activeDestSnap.dateStr} · {activeDestSnap.utcLabel} ·{' '}
              <strong className="text-orange-700 dark:text-orange-300">
                {formatDiffLabel(activeDiff)}
              </strong>
            </div>
          </div>
          <div className="text-right text-xs">
            <span className="inline-flex items-center gap-1 font-medium text-neutral-800 dark:text-neutral-200">
              {activeDestSnap.isDaytime ? (
                <Sun className="w-4 h-4 text-orange-500" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-400" />
              )}
              <span>{activeDestSnap.isDaytime ? 'Daytime' : 'Night'}</span>
            </span>
            <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 mt-1">
              {activeDest.code}
            </div>
          </div>
        </div>
      </div>

      {/* Custom Time Zone Converter Row */}
      {plannerMode === 'custom' && (
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-neutral-800 dark:text-neutral-200">
            <ArrowRightLeft className="w-4 h-4 text-orange-500" />
            <span>Convert Time From:</span>
          </div>
          <select
            value={plannerBaseZoneId}
            onChange={(e) => setPlannerBaseZoneId(e.target.value)}
            aria-label="Reference city timezone"
            className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 cursor-pointer"
          >
            {WORLD_TIME_ZONES.map((z) => (
              <option key={z.id} value={z.id}>
                {z.city}, {z.country} ({z.code})
              </option>
            ))}
          </select>
          <input
            type="time"
            value={plannerTimeInput}
            onChange={(e) => setPlannerTimeInput(e.target.value)}
            aria-label="Reference time"
            className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100 font-mono"
          />
          <span className="text-neutral-500 dark:text-neutral-400">
            All clocks below automatically convert to show the exact local time at that moment.
          </span>
        </div>
      )}

      {/* Search & Global Grid */}
      {!compact && (
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search city, country, or timezone (e.g. Tokyo, EAT, Europe)..."
                className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
              />
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {pinnedIds.length} pinned hubs · Click pin to keep at top
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {filteredZones.map((zone) => {
              const snap = getZoneSnapshot(referenceDate, zone.timeZone, use24h);
              const diff = snap.offsetMinutes - localSnap.offsetMinutes;
              const isPinned = pinnedIds.includes(zone.id);
              const isSelected = zone.id === selectedCityId;

              return (
                <div
                  key={zone.id}
                  className={`p-3.5 rounded-xl border transition-colors flex flex-col justify-between gap-2.5 ${
                    isSelected
                      ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-950/25'
                      : 'border-neutral-200 dark:border-orange-500/20 bg-neutral-50/60 dark:bg-black/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-neutral-950 dark:text-white truncate">
                        {zone.city}
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                        {zone.country} · {zone.code}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => togglePin(zone.id)}
                      title={isPinned ? 'Unpin city' : 'Pin city'}
                      className={`p-1 rounded cursor-pointer ${
                        isPinned
                          ? 'text-orange-600 dark:text-orange-400'
                          : 'text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div>
                    <div className="font-mono text-xl font-bold text-neutral-950 dark:text-white tabular-nums">
                      {snap.timeStr}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                      <span>{snap.dateStr}</span>
                      <span className="font-mono">{snap.utcLabel}</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-neutral-200/70 dark:border-orange-500/15 flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1 text-neutral-600 dark:text-neutral-300">
                      {snap.isDaytime ? (
                        <Sun className="w-3 h-3 text-orange-500" />
                      ) : (
                        <Moon className="w-3 h-3 text-indigo-400" />
                      )}
                      <span>{formatDiffLabel(diff)}</span>
                    </span>
                    {onSelectCity && isHubCity(zone.id) && !isSelected && (
                      <button
                        type="button"
                        onClick={() => onSelectCity(zone.id)}
                        className="text-orange-600 dark:text-orange-400 font-semibold hover:underline cursor-pointer"
                      >
                        Focus Hub
                      </button>
                    )}
                    {isSelected && (
                      <span className="font-semibold text-orange-600 dark:text-orange-400">
                        Active
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

interface WorldClockModalProps {
  open: boolean;
  onClose: () => void;
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
}

export function WorldClockModal({
  open,
  onClose,
  selectedCityId,
  onSelectCity,
}: WorldClockModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="NaviaGlobal World Time System"
    >
      <div className="w-full max-w-5xl max-h-[90vh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl">
        <div className="sticky top-0 z-10 px-5 py-3.5 border-b border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-neutral-950 dark:text-white">
            <Clock className="w-4 h-4 text-orange-600 dark:text-orange-400" />
            <span>Global Time Zones &amp; Flight Scheduler</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close World Time modal"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-950 dark:hover:text-white hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 sm:p-5">
          <WorldClockPanel
            selectedCityId={selectedCityId}
            onSelectCity={(id) => {
              onSelectCity(id);
            }}
          />
        </div>
      </div>
    </div>
  );
}
