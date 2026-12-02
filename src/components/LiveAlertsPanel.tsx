import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CloudRain,
  Clock,
  Plus,
  RefreshCw,
  Sun,
  Ticket,
  Trash2,
  Umbrella,
  Users,
  Wind,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GLOBAL_CITIES } from '../data/globalData';
import { CURATED_ROAD_CLOSURE_ALERTS } from '../data/coveredHubData';
import type {
  CrowdAlertCategory,
  CrowdAlertRecord,
  CrowdAlertSeverity,
  LiveWeatherAlertsResponse,
} from '../types';

interface LiveAlertsPanelProps {
  selectedCityId: string;
  currentUserUid: string;
  isAdmin: boolean;
  crowdAlerts: CrowdAlertRecord[];
  onCreateAlert: (payload: {
    cityId: string;
    category: CrowdAlertCategory;
    severity: CrowdAlertSeverity;
    placeName: string;
    headline: string;
    details: string;
  }) => Promise<void>;
  onDeleteAlert: (alertId: string) => Promise<void>;
  onOpenSmartItinerary?: (weatherMode?: 'clear' | 'rain' | 'heat') => void;
}

const CATEGORY_LABELS: Record<CrowdAlertCategory, string> = {
  queue: 'Long Queue',
  closure: 'Road / Site Closure',
  weather: 'Sudden Weather',
  holiday: 'Local Holiday',
  transit: 'Transit Delay',
};

export function LiveAlertsPanel({
  selectedCityId,
  currentUserUid,
  isAdmin,
  crowdAlerts,
  onCreateAlert,
  onDeleteAlert,
  onOpenSmartItinerary,
}: LiveAlertsPanelProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [liveData, setLiveData] = useState<LiveWeatherAlertsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [weatherSimMode, setWeatherSimMode] = useState<'live' | 'rain' | 'heat'>('live');

  const [category, setCategory] = useState<CrowdAlertCategory>('queue');
  const [severity, setSeverity] = useState<CrowdAlertSeverity>('moderate');
  const [placeName, setPlaceName] = useState('');
  const [headline, setHeadline] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchLiveAlerts = async (forceRefresh = false) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/alerts/live?cityId=${encodeURIComponent(selectedCityId)}${
          forceRefresh ? '&refresh=1' : ''
        }`
      );
      if (res.ok) {
        const json = (await res.json()) as LiveWeatherAlertsResponse;
        setLiveData(json);
      }
    } catch {
      // Keep last known snapshot
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchLiveAlerts(false);
  }, [selectedCityId]);

  const cityCommunityAlerts = [
    ...crowdAlerts.filter((a) => a.cityId === selectedCityId),
    ...CURATED_ROAD_CLOSURE_ALERTS.filter((a) => a.cityId === selectedCityId),
  ];

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!placeName.trim() || !headline.trim() || !details.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onCreateAlert({
        cityId: selectedCityId,
        category,
        severity,
        placeName: placeName.trim(),
        headline: headline.trim(),
        details: details.trim(),
      });
      setPlaceName('');
      setHeadline('');
      setDetails('');
      setComposerOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Real-time Weather & Sudden Shift Advisory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
                {liveData?.source === 'live'
                  ? 'Live Atmospheric Feed · Open-Meteo'
                  : 'Regional Weather Advisory'}
              </p>
              <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white mt-0.5">
                {activeCity.city} Conditions &amp; Crowd Pulse
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void fetchLiveAlerts(true)}
              disabled={loading}
              className="p-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-neutral-600 dark:text-neutral-300 hover:border-orange-500 cursor-pointer"
              aria-label="Refresh live weather and queue telemetry"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {liveData ? (
            <>
              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-neutral-100 dark:border-orange-500/15">
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                    {liveData.weather.alertLevel === 'clear' ? (
                      <Sun className="w-3.5 h-3.5 text-amber-500" />
                    ) : (
                      <CloudRain className="w-3.5 h-3.5 text-sky-500" />
                    )}
                    <span>Temperature</span>
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
                    {liveData.weather.tempC}°C
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {liveData.weather.conditionLabel}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                    <Wind className="w-3.5 h-3.5 text-neutral-400" />
                    <span>Wind</span>
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
                    {liveData.weather.windKmh} <span className="text-xs font-normal">km/h</span>
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Rain: {liveData.weather.precipMm} mm
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-orange-500" />
                    <span>City Crowds</span>
                  </div>
                  <div className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
                    {liveData.crowdIndexPct}%
                  </div>
                  <div className="text-[11px] font-medium text-orange-600 dark:text-orange-400">
                    {liveData.crowdLabel}
                  </div>
                </div>
              </div>

              <div
                className={`p-3 rounded-lg border text-xs leading-relaxed ${
                  liveData.weather.alertLevel === 'warning'
                    ? 'border-red-300 dark:border-red-500/35 bg-red-50/70 dark:bg-red-500/10 text-red-800 dark:text-red-200'
                    : liveData.weather.alertLevel === 'advisory'
                      ? 'border-amber-300 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-500/10 text-amber-900 dark:text-amber-200'
                      : 'border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                }`}
              >
                {liveData.weather.advisoryText}
              </div>
            </>
          ) : (
            <div className="py-8 text-xs text-neutral-500">Loading live telemetry...</div>
          )}
        </div>

        {/* 12h Precipitation & Shift Probability Chart */}
        <div className="lg:col-span-7 p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                12-Hour Precipitation &amp; Sudden Weather Window
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Hourly rain chance (%) to schedule outdoor landmarks vs. museum visits
              </p>
            </div>
            <button
              type="button"
              onClick={() => setComposerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Report Queue / Closure</span>
            </button>
          </div>

          <div className="h-44 w-full">
            {liveData?.weather.hourlyRainChance && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={liveData.weather.hourlyRainChance}
                  margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis
                    dataKey="hourLabel"
                    tick={{ fontSize: 10, fill: '#94a3b8' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 10, fill: '#94a3b8' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    formatter={(value) => [`${value}% Rain Chance`, 'Forecast']}
                    contentStyle={{
                      backgroundColor: '#09090b',
                      border: '1px solid rgba(249,115,22,0.3)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: '#fff',
                    }}
                  />
                  <Bar dataKey="precipProbPct" fill="#ea580c" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Report Live Incident Form */}
      {composerOpen && (
        <form
          onSubmit={handleReportSubmit}
          className="p-5 rounded-xl border border-orange-300 dark:border-orange-500/30 bg-white/95 dark:bg-neutral-950 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
              Post Live Crowd, Closure, Holiday or Weather Alert · {activeCity.city}
            </h4>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-neutral-500 mb-1">Alert Type</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CrowdAlertCategory)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as CrowdAlertSeverity)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              >
                <option value="info">Info / Advisory</option>
                <option value="moderate">Moderate Wait / Shift</option>
                <option value="high">High Disruption / Closed</option>
              </select>
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">Attraction / Area Name</label>
              <input
                type="text"
                required
                value={placeName}
                onChange={(e) => setPlaceName(e.target.value)}
                placeholder="e.g. Louvre Pyramid Entry"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              />
            </div>
          </div>
          <input
            type="text"
            required
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Short alert headline (e.g. 55 min ticket queue at Carrousel entrance)"
            className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
          />
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Practical advice: alternate entrance, expected reopen time, or shelter tip"
              className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold whitespace-nowrap cursor-pointer"
            >
              {submitting ? 'Posting...' : 'Broadcast Alert'}
            </button>
          </div>
        </form>
      )}

      {/* Attraction Queue Wait Table + Holidays + Traveler Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-orange-600 dark:text-orange-400" />
            <span>Major Attraction Queue Estimates</span>
          </h3>
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {liveData?.queueEstimates.map((q) => (
              <div key={q.placeName} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-neutral-950 dark:text-white">
                    {q.placeName}
                  </div>
                  <div className="text-neutral-500 dark:text-neutral-400 mt-0.5">
                    Best low-crowd window: {q.bestWindow}
                  </div>
                  {(q.skipTheLineAvailable || q.lastMinuteSlots !== undefined) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px]">
                      {q.skipTheLineAvailable && q.fastTrackLabel && (
                        <span className="inline-flex items-center gap-1 font-medium text-orange-600 dark:text-orange-400">
                          <Ticket className="w-3 h-3" />
                          {q.fastTrackLabel}
                          {q.fastTrackPriceUsd !== undefined ? ` ($${q.fastTrackPriceUsd})` : ''}
                        </span>
                      )}
                      {q.lastMinuteSlots !== undefined && (
                        <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                          {q.lastMinuteSlots > 0
                            ? `${q.lastMinuteSlots} last-minute slots today`
                            : 'Last-minute slots sold out'}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="sm:text-right shrink-0">
                  <div className="font-mono font-bold tabular-nums text-neutral-950 dark:text-white">
                    ~{q.waitMinutes} min wait
                  </div>
                  <div
                    className={`text-[11px] font-semibold ${
                      q.status === 'Peak Queue'
                        ? 'text-red-600 dark:text-red-400'
                        : q.status === 'Limited Entry'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {q.status}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Weather-Aware Rescheduling Advisor */}
          {liveData?.weatherAlternatives && liveData.weatherAlternatives.length > 0 && (
            <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                  <Umbrella className="w-3.5 h-3.5 text-orange-500" />
                  <span>Weather-Aware Indoor &amp; Shaded Rescheduling</span>
                </div>
                <div className="inline-flex items-center gap-1 p-0.5 rounded-md bg-neutral-100 dark:bg-neutral-900 text-[11px]">
                  {(['live', 'rain', 'heat'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setWeatherSimMode(mode)}
                      className={`px-2 py-0.5 rounded font-medium cursor-pointer capitalize ${
                        weatherSimMode === mode
                          ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-2xs'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {mode === 'live' ? 'Live Match' : mode === 'rain' ? 'Rain Swap' : 'Heat Swap'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                {liveData.weatherAlternatives
                  .filter((alt) => {
                    if (weatherSimMode === 'rain') return alt.triggerCondition === 'rain';
                    if (weatherSimMode === 'heat') return alt.triggerCondition === 'heat';
                    return true;
                  })
                  .map((alt) => (
                    <div
                      key={`${alt.outdoorSpot}_${alt.indoorAlternative}`}
                      className="p-2.5 rounded-lg bg-sky-50/60 dark:bg-sky-950/20 border border-sky-200 dark:border-sky-500/25 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5 flex-wrap">
                          <span className="line-through text-neutral-500 dark:text-neutral-400 font-normal">
                            {alt.outdoorSpot}
                          </span>
                          <ArrowRight className="w-3 h-3 text-orange-500 shrink-0" />
                          <span>{alt.indoorAlternative}</span>
                        </span>
                        <span className="text-[11px] font-mono text-sky-700 dark:text-sky-300 shrink-0">
                          {alt.transitMinutes}m away
                        </span>
                      </div>
                      <div className="text-[11px] text-neutral-600 dark:text-neutral-300">
                        {alt.category} ({alt.triggerCondition} trigger) · {alt.tip}
                      </div>
                    </div>
                  ))}
              </div>

              {onOpenSmartItinerary && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenSmartItinerary(
                      weatherSimMode === 'live'
                        ? liveData.weather.tempC >= 33
                          ? 'heat'
                          : liveData.weather.alertLevel !== 'clear'
                            ? 'rain'
                            : 'clear'
                        : weatherSimMode
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                >
                  <span>Auto-Apply Swaps in Smart Itinerary Builder</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
            <div className="text-xs font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-orange-500" />
              <span>Upcoming Public Holidays (Next 45 Days)</span>
            </div>
            {liveData?.holidays && liveData.holidays.length > 0 ? (
              <div className="space-y-1.5">
                {liveData.holidays.map((h) => (
                  <div
                    key={`${h.date}_${h.name}`}
                    className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-xs"
                  >
                    <div className="font-semibold text-neutral-950 dark:text-white">
                      {h.date} · {h.name}
                    </div>
                    <div className="text-neutral-600 dark:text-neutral-300 mt-0.5">
                      {h.impactNote}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                No major national holiday closures flagged in {activeCity.country} over the next 45 days.
              </p>
            )}
          </div>
        </section>

        <section className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-orange-600 dark:text-orange-400" />
            <span>Crowdsourced Live Field Reports · {activeCity.city}</span>
          </h3>
          {cityCommunityAlerts.length === 0 ? (
            <div className="p-6 rounded-xl border border-dashed border-neutral-200 dark:border-neutral-800 text-center space-y-2">
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                No sudden closures or queue surges reported yet in {activeCity.city}.
              </p>
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
              >
                Post First Field Update
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {cityCommunityAlerts.map((alert) => {
                const canDelete =
                  alert.authorUid === currentUserUid || isAdmin;
                return (
                  <div
                    key={alert.id}
                    className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60 space-y-1.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`font-semibold ${
                            alert.severity === 'high'
                              ? 'text-red-600 dark:text-red-400'
                              : alert.severity === 'moderate'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-sky-600 dark:text-sky-400'
                          }`}
                        >
                          {CATEGORY_LABELS[alert.category]}
                        </span>
                        <span className="text-neutral-400 mx-1.5">·</span>
                        <span className="font-semibold text-neutral-950 dark:text-white">
                          {alert.placeName}
                        </span>
                      </div>
                      {canDelete && !alert.isCurated && (
                        <button
                          type="button"
                          onClick={() => void onDeleteAlert(alert.id)}
                          className="text-neutral-400 hover:text-red-500 cursor-pointer"
                          aria-label="Delete alert"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="font-bold text-neutral-950 dark:text-white">
                      {alert.headline}
                    </div>
                    <p className="text-neutral-600 dark:text-neutral-300 leading-relaxed">
                      {alert.details}
                    </p>
                    <div className="text-[11px] text-neutral-400">
                      Reported by {alert.authorName} ·{' '}
                      {new Date(alert.createdAtMs).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
