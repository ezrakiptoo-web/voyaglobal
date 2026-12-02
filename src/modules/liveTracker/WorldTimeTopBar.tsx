import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Globe2,
  PhoneCall,
  Plus,
  Settings2,
  Sun,
  X,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../../data/globalData';
import {
  CITY_TIMEZONES,
  computeBestTimeToCallHome,
  detectBrowserTimezone,
  formatClockInTz,
  loadTimePrefs,
  saveTimePrefs,
  type TimePrefs,
} from './worldTimeUtils';

interface WorldTimeTopBarProps {
  selectedCityId: string;
  onSelectCity?: (cityId: string) => void;
  compact?: boolean;
}

const HOME_TZ_PRESETS = [
  { label: 'Device Auto', tz: detectBrowserTimezone() },
  { label: 'Nairobi (EAT)', tz: 'Africa/Nairobi' },
  { label: 'London (GMT/BST)', tz: 'Europe/London' },
  { label: 'New York (EST/EDT)', tz: 'America/New_York' },
  { label: 'Tokyo (JST)', tz: 'Asia/Tokyo' },
  { label: 'Dubai (GST)', tz: 'Asia/Dubai' },
  { label: 'Paris (CET)', tz: 'Europe/Paris' },
];

export function WorldTimeTopBar({
  selectedCityId,
  onSelectCity,
  compact = false,
}: WorldTimeTopBarProps) {
  const [now, setNow] = useState(() => new Date());
  const [prefs, setPrefs] = useState<TimePrefs>(() => loadTimePrefs());
  const [tzAlertBanner, setTzAlertBanner] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const destMeta = CITY_TIMEZONES[activeCity.id] || CITY_TIMEZONES.nairobi;

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (prefs.lastSeenDestTz && prefs.lastSeenDestTz !== destMeta.tz) {
      setTzAlertBanner(
        `Timezone updated to ${activeCity.city} (${destMeta.tz}). Trip reminders and check-ins now display local ${activeCity.city} time.`
      );
      const next = { ...prefs, lastSeenDestTz: destMeta.tz };
      setPrefs(next);
      saveTimePrefs(next);
    } else if (!prefs.lastSeenDestTz) {
      const next = { ...prefs, lastSeenDestTz: destMeta.tz };
      setPrefs(next);
      saveTimePrefs(next);
    }
  }, [destMeta.tz, activeCity.city]);

  const homeFormatted = formatClockInTz(now, prefs.homeTz, prefs.use24Hour);
  const localFormatted = formatClockInTz(now, destMeta.tz, prefs.use24Hour);
  const advice = useMemo(
    () => computeBestTimeToCallHome(prefs.homeTz, destMeta.tz),
    [prefs.homeTz, destMeta.tz]
  );

  const togglePinnedCity = (cityId: string) => {
    const exists = prefs.pinnedCityIds.includes(cityId);
    const nextPinned = exists
      ? prefs.pinnedCityIds.filter((id) => id !== cityId)
      : [...prefs.pinnedCityIds, cityId].slice(0, 6);
    const next = { ...prefs, pinnedCityIds: nextPinned };
    setPrefs(next);
    saveTimePrefs(next);
  };

  const updateHomeTz = (tz: string, label: string) => {
    const next = { ...prefs, homeTz: tz, homeLabel: label };
    setPrefs(next);
    saveTimePrefs(next);
  };

  return (
    <div className="space-y-2">
      <div className="rounded-xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A]/90 px-3.5 py-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            {/* Local / Destination Clock */}
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#0D9488]/12 text-[#0D9488] dark:text-teal-300 flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#0D9488] dark:text-teal-300">
                  Local · {activeCity.city}
                </div>
                <div className="font-mono text-sm font-bold text-[#0B1D3A] dark:text-white tabular-nums">
                  {localFormatted.time}{' '}
                  <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                    {localFormatted.dayDate}
                  </span>
                </div>
              </div>
            </div>

            <div className="hidden sm:block h-7 w-px bg-slate-200 dark:bg-slate-700" />

            {/* Home Clock */}
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#102A52] text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                <Globe2 className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Home · {prefs.homeLabel}
                </div>
                <div className="font-mono text-sm font-bold text-[#0B1D3A] dark:text-white tabular-nums">
                  {homeFormatted.time}{' '}
                  <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                    {advice.jetLagShiftHours === 0
                      ? 'Same zone'
                      : `${advice.jetLagShiftHours > 0 ? '+' : ''}${advice.jetLagShiftHours}h`}
                  </span>
                </div>
              </div>
            </div>

            {!compact && (
              <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-500/25 text-[11px] font-medium text-teal-800 dark:text-teal-200">
                <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                <span>{advice.summary}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = { ...prefs, use24Hour: !prefs.use24Hour };
                setPrefs(next);
                saveTimePrefs(next);
              }}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0D9488] cursor-pointer"
            >
              {prefs.use24Hour ? '24h' : '12h'}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0B1D3A] dark:bg-[#0D9488] text-white text-[11px] font-semibold cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{drawerOpen ? 'Hide Clocks' : 'World Clocks & Jet Lag'}</span>
            </button>
          </div>
        </div>

        {tzAlertBanner && (
          <div className="mt-2.5 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-500/35 flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <span>{tzAlertBanner}</span>
            <button
              type="button"
              onClick={() => setTzAlertBanner(null)}
              className="p-0.5 rounded hover:bg-amber-200/50 cursor-pointer"
              aria-label="Dismiss timezone notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {drawerOpen && (
        <div className="rounded-xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-4 space-y-4 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 text-[#0D9488]" />
                <span>Home Time &amp; Best Window to Call</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">{advice.summary}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Home Zone:
                </label>
                <select
                  value={prefs.homeTz}
                  onChange={(e) => {
                    const match = HOME_TZ_PRESETS.find((p) => p.tz === e.target.value);
                    updateHomeTz(
                      e.target.value,
                      match ? match.label.split(' ')[0] : e.target.value.split('/').pop() || 'Home'
                    );
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs font-medium"
                >
                  {HOME_TZ_PRESETS.map((p) => (
                    <option key={p.label} value={p.tz}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>Jet-Lag &amp; Circadian Tip</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {advice.jetLagTip}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0B1D3A] dark:text-white">
                Extra World Clocks (Click to switch destination hub)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Pin up to 6 cities
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {GLOBAL_CITIES.map((city) => {
                const tzInfo = CITY_TIMEZONES[city.id] || CITY_TIMEZONES.nairobi;
                const formatted = formatClockInTz(now, tzInfo.tz, prefs.use24Hour);
                const pinned = prefs.pinnedCityIds.includes(city.id);
                const isSelected = city.id === activeCity.id;
                return (
                  <div
                    key={city.id}
                    className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'border-[#0D9488] bg-teal-50/70 dark:bg-teal-950/35'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectCity?.(city.id)}
                      className="text-left min-w-0 cursor-pointer"
                    >
                      <div className="text-xs font-bold text-[#0B1D3A] dark:text-white truncate">
                        {city.city}
                      </div>
                      <div className="font-mono text-xs font-semibold text-[#0D9488] dark:text-teal-300 tabular-nums">
                        {formatted.time}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePinnedCity(city.id)}
                      aria-label={pinned ? `Unpin ${city.city}` : `Pin ${city.city}`}
                      className={`p-1 rounded text-[10px] font-bold cursor-pointer ${
                        pinned
                          ? 'bg-[#0D9488] text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Plus className={`w-3 h-3 ${pinned ? 'rotate-45' : ''}`} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
