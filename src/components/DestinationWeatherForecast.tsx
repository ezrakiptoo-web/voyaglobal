import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  RefreshCw,
  Shirt,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Umbrella,
  Wind,
} from 'lucide-react';
import type { DestinationWeatherForecastData } from '../types';
import { safeParseResponseJson } from '../utils/safeFetch';

interface DestinationWeatherForecastProps {
  cityId: string;
  cityName: string;
  countryName: string;
}

function WeatherConditionIcon({
  code,
  className = 'w-5 h-5',
}: {
  code: number;
  className?: string;
}) {
  if (code === 0) {
    return <Sun className={`${className} text-amber-500`} />;
  }
  if (code === 1 || code === 2) {
    return <CloudSun className={`${className} text-amber-500`} />;
  }
  if (code === 3) {
    return <Cloud className={`${className} text-neutral-500 dark:text-neutral-400`} />;
  }
  if (code === 45 || code === 48) {
    return <CloudFog className={`${className} text-slate-400`} />;
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return <CloudRain className={`${className} text-sky-500`} />;
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    return <CloudSnow className={`${className} text-cyan-400`} />;
  }
  if (code >= 95) {
    return <CloudLightning className={`${className} text-violet-500`} />;
  }
  return <CloudSun className={`${className} text-amber-500`} />;
}

export function DestinationWeatherForecast({
  cityId,
  cityName,
  countryName,
}: DestinationWeatherForecastProps) {
  const [forecast, setForecast] = useState<DestinationWeatherForecastData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [unit, setUnit] = useState<'C' | 'F'>('C');
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(0);

  const loadForecast = useCallback(
    async (forceRefresh = false, signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/weather/forecast?cityId=${encodeURIComponent(cityId)}${
            forceRefresh ? '&refresh=1' : ''
          }`,
          { signal }
        );
        const parsed = await safeParseResponseJson<DestinationWeatherForecastData>(res);
        if (!parsed.ok || !parsed.data) {
          throw new Error(parsed.error || 'Unable to load destination weather forecast.');
        }
        setForecast(parsed.data);
        setSelectedDayIdx(0);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch open weather forecast right now.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [cityId]
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadForecast(false, controller.signal);
    return () => controller.abort();
  }, [loadForecast]);

  const formatTemp = useCallback(
    (tempC: number): string => {
      const value = unit === 'F' ? (tempC * 9) / 5 + 32 : tempC;
      return `${Math.round(value)}°${unit}`;
    },
    [unit]
  );

  const weekTempBounds = useMemo(() => {
    if (!forecast || forecast.daily.length === 0) {
      return { min: 10, max: 32 };
    }
    const mins = forecast.daily.map((d) => d.tempMinC);
    const maxs = forecast.daily.map((d) => d.tempMaxC);
    return {
      min: Math.min(...mins),
      max: Math.max(...maxs),
    };
  }, [forecast]);

  const selectedDay = forecast?.daily[selectedDayIdx] || forecast?.daily[0] || null;

  return (
    <section
      aria-label={`Weather Forecast & Clothing Guide for ${cityName}`}
      className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5"
    >
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-orange-600 dark:text-orange-400">
            <Thermometer className="w-3.5 h-3.5" />
            <span>Open Weather Forecast &amp; Wardrobe Advisor</span>
          </div>
          <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white mt-0.5">
            {cityName}, {countryName} · Current, Hourly &amp; 7-Day Outlook
          </h3>
          {forecast && (
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              Source: {forecast.provider} ({forecast.source === 'live' ? 'Live telemetry' : 'Offline baseline'}) ·{' '}
              {forecast.timezone} ({forecast.timezoneAbbreviation})
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <div
            className="inline-flex rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-100 dark:bg-black p-0.5 text-xs"
            role="group"
            aria-label="Temperature unit"
          >
            <button
              type="button"
              onClick={() => setUnit('C')}
              className={`px-2.5 py-1 rounded-md font-mono font-semibold cursor-pointer ${
                unit === 'C'
                  ? 'bg-white dark:bg-orange-600 text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              °C
            </button>
            <button
              type="button"
              onClick={() => setUnit('F')}
              className={`px-2.5 py-1 rounded-md font-mono font-semibold cursor-pointer ${
                unit === 'F'
                  ? 'bg-white dark:bg-orange-600 text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              °F
            </button>
          </div>

          <button
            type="button"
            onClick={() => void loadForecast(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:border-orange-400 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Updating...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-red-300 dark:border-red-500/35 bg-red-50/70 dark:bg-red-950/30 flex items-center justify-between gap-3 text-xs text-red-800 dark:text-red-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadForecast(true)}
            className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {loading && !forecast && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 animate-pulse">
          <div className="lg:col-span-5 h-44 rounded-xl bg-neutral-100 dark:bg-neutral-900" />
          <div className="lg:col-span-7 h-44 rounded-xl bg-neutral-100 dark:bg-neutral-900" />
        </div>
      )}

      {forecast && (
        <>
          {/* Current Weather + Clothing Advisor Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Current Conditions */}
            <div className="lg:col-span-5 p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/70 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    Current Conditions
                  </span>
                  <div className="flex items-baseline gap-2.5 mt-1">
                    <span className="font-mono text-4xl font-bold text-neutral-950 dark:text-white tabular-nums">
                      {formatTemp(forecast.current.tempC)}
                    </span>
                    <span className="text-xs text-neutral-600 dark:text-neutral-300 font-mono tabular-nums">
                      Feels {formatTemp(forecast.current.feelsLikeC)}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-neutral-800 dark:text-neutral-200 mt-1">
                    {forecast.current.conditionLabel}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
                  <WeatherConditionIcon
                    code={forecast.current.weatherCode}
                    className="w-8 h-8"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-neutral-200/80 dark:border-neutral-800 text-xs">
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                    <Droplets className="w-3 h-3 text-sky-500" />
                    <span>Humidity</span>
                  </div>
                  <div className="font-mono font-semibold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                    {forecast.current.humidityPct}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                    <Wind className="w-3 h-3 text-teal-500" />
                    <span>Wind</span>
                  </div>
                  <div className="font-mono font-semibold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                    {forecast.current.windKmh} km/h
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                    <Sun className="w-3 h-3 text-amber-500" />
                    <span>UV Peak</span>
                  </div>
                  <div className="font-mono font-semibold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                    {forecast.current.uvIndexMax.toFixed(1)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                    <Umbrella className="w-3 h-3 text-indigo-500" />
                    <span>Today H/L</span>
                  </div>
                  <div className="font-mono font-semibold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                    {forecast.daily[0]
                      ? `${formatTemp(forecast.daily[0].tempMaxC)} / ${formatTemp(
                          forecast.daily[0].tempMinC
                        )}`
                      : '—'}
                  </div>
                </div>
              </div>
            </div>

            {/* Clothing & Layering Advisor */}
            <div className="lg:col-span-7 p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/70 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-neutral-950 dark:text-white">
                  <Shirt className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                  <span>What to Wear: {forecast.clothingSuggestions.headline}</span>
                </div>
                <span className="text-[11px] font-mono text-orange-600 dark:text-orange-400">
                  {forecast.clothingSuggestions.tempSwingNote}
                </span>
              </div>

              <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                {forecast.clothingSuggestions.summary}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {forecast.clothingSuggestions.essentials.map((eq, idx) => (
                  <div
                    key={`${eq.category}-${idx}`}
                    className="p-2.5 rounded-lg border border-neutral-200/80 dark:border-neutral-800 bg-white dark:bg-neutral-950/90 space-y-0.5"
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      {eq.category}
                    </div>
                    <div className="text-xs font-semibold text-neutral-950 dark:text-white">
                      {eq.item}
                    </div>
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      {eq.reason}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Hourly Forecast (Next 24 Hours) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <h4 className="font-semibold text-neutral-950 dark:text-white">
                Hourly Forecast (Next 24 Hours)
              </h4>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Scroll for hour-by-hour temperature, rain probability &amp; wind
              </span>
            </div>

            <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1.5">
              {forecast.hourly.map((hr) => (
                <div
                  key={hr.isoTime}
                  className="min-w-[84px] shrink-0 p-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/75 dark:bg-black/75 flex flex-col items-center justify-between gap-1.5 text-center"
                >
                  <span className="text-[11px] font-mono font-semibold text-neutral-600 dark:text-neutral-300">
                    {hr.hourLabel}
                  </span>
                  <WeatherConditionIcon code={hr.weatherCode} className="w-5 h-5" />
                  <span className="font-mono text-sm font-bold text-neutral-950 dark:text-white tabular-nums">
                    {formatTemp(hr.tempC)}
                  </span>
                  <div className="text-[10px] font-mono tabular-nums text-sky-600 dark:text-sky-400">
                    {hr.precipProbPct}% rain
                  </div>
                  <div className="text-[10px] font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                    {hr.windKmh} km/h
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 7-Day Forecast */}
          <div className="space-y-3 pt-1 border-t border-neutral-100 dark:border-orange-500/15">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-neutral-950 dark:text-white">
                7-Day Extended Forecast &amp; Daily Outfit Guidance
              </h4>
              {selectedDay && (
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Sunrise className="w-3.5 h-3.5 text-amber-500" />
                    {selectedDay.sunrise}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Sunset className="w-3.5 h-3.5 text-orange-500" />
                    {selectedDay.sunset}
                  </span>
                  <span>UV Max {selectedDay.uvIndexMax.toFixed(1)}</span>
                </div>
              )}
            </div>

            <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-black/60">
              {forecast.daily.map((day, idx) => {
                const span = Math.max(1, weekTempBounds.max - weekTempBounds.min);
                const leftPct = ((day.tempMinC - weekTempBounds.min) / span) * 100;
                const widthPct = Math.max(8, ((day.tempMaxC - day.tempMinC) / span) * 100);
                const isSelected = idx === selectedDayIdx;
                return (
                  <button
                    key={day.dateIso}
                    type="button"
                    onClick={() => setSelectedDayIdx(idx)}
                    className={`w-full text-left px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-orange-50/80 dark:bg-orange-950/25'
                        : 'hover:bg-neutral-100/70 dark:hover:bg-neutral-900/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-[165px]">
                      <div className="w-20 shrink-0">
                        <div className="text-xs font-semibold text-neutral-950 dark:text-white">
                          {day.dayLabel}
                        </div>
                        <div className="text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                          {day.dateIso.slice(5)}
                        </div>
                      </div>
                      <WeatherConditionIcon code={day.weatherCode} className="w-4 h-4 shrink-0" />
                      <span className="text-xs text-neutral-700 dark:text-neutral-300 truncate">
                        {day.conditionLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                      <span className="w-16 text-[11px] text-sky-600 dark:text-sky-400 shrink-0">
                        {day.precipProbMaxPct}% rain
                      </span>
                      <span className="w-10 text-right text-neutral-500 dark:text-neutral-400 shrink-0">
                        {formatTemp(day.tempMinC)}
                      </span>
                      <div className="w-24 sm:w-28 h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 relative overflow-hidden shrink-0">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-500 via-amber-500 to-orange-500 absolute top-0"
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        />
                      </div>
                      <span className="w-10 text-neutral-950 dark:text-white font-semibold shrink-0">
                        {formatTemp(day.tempMaxC)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedDay && (
              <div className="p-3 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-neutral-950/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-start sm:items-center gap-2 text-neutral-800 dark:text-neutral-200">
                  <Shirt className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5 sm:mt-0" />
                  <span>
                    <strong className="text-neutral-950 dark:text-white">
                      {selectedDay.dayLabel} Outfit Advice:
                    </strong>{' '}
                    {selectedDay.outfitHint}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 shrink-0 tabular-nums">
                  Wind peak {selectedDay.windMaxKmh} km/h · Precip {selectedDay.precipSumMm} mm
                </span>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
