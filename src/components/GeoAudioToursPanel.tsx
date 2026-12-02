import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  HardDriveDownload,
  Headphones,
  MapPin,
  Navigation,
  Pause,
  Play,
  Radio,
  Square,
  Volume2,
} from 'lucide-react';
import { GEO_AUDIO_TOUR_STOPS } from '../data/geoAudioToursData';
import { GLOBAL_CITIES } from '../data/globalData';
import { HISTORIAN_CREDITS_BY_STOP } from '../data/phaseUpgradesData';
import type { GeoAudioTourStop } from '../types';
import { OfflineBadge } from './OfflineBadge';

export const OFFLINE_AUDIO_SCRIPTS_KEY = 'vg_offline_audio_scripts_v1';

function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) *
      Math.cos(toRad(b.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x)));
}

interface GeoAudioToursPanelProps {
  selectedCityId: string;
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
}

export function GeoAudioToursPanel({
  selectedCityId,
  onDirectionsTo,
}: GeoAudioToursPanelProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const cityStops = useMemo<GeoAudioTourStop[]>(() => {
    return GEO_AUDIO_TOUR_STOPS.filter((s) => s.cityId === selectedCityId);
  }, [selectedCityId]);

  const [geofenceEnabled, setGeofenceEnabled] = useState(true);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'watching' | 'denied'>('idle');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>(
    activeCity.center
  );
  const [activeStopId, setActiveStopId] = useState<string | null>(
    cityStops[0]?.id ?? null
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [lastTriggeredNotice, setLastTriggeredNotice] = useState<string | null>(null);
  const [cachedStopIds, setCachedStopIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(OFFLINE_AUDIO_SCRIPTS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as { stopIds?: string[] };
      return Array.isArray(parsed.stopIds) ? parsed.stopIds : [];
    } catch {
      return [];
    }
  });

  const triggeredZonesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setUserCoords(activeCity.center);
    setActiveStopId(cityStops[0]?.id ?? null);
    setLastTriggeredNotice(null);
  }, [selectedCityId, activeCity.center, cityStops]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const playStopNarration = (stop: GeoAudioTourStop, autoTriggered = false) => {
    setActiveStopId(stop.id);
    if (autoTriggered) {
      setLastTriggeredNotice(
        `Entered ${stop.neighborhood} (${stop.triggerRadiusMeters}m geofence) — playing audio guide.`
      );
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setIsPlaying(false);
      return;
    }

    window.speechSynthesis.cancel();
    const narration = `${stop.title}. ${stop.storyScript} Local tip: ${stop.insiderTip}`;
    const utterance = new SpeechSynthesisUtterance(narration);
    utterance.lang = stop.speechLocale;
    utterance.rate = speechRate;
    utterance.onend = () => setIsPlaying(false);
    utterance.onerror = () => setIsPlaying(false);
    setIsPlaying(true);
    window.speechSynthesis.speak(utterance);
  };

  const stopNarration = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
  };

  // Watch live GPS coordinates when geofence auto-trigger is enabled
  useEffect(() => {
    if (!geofenceEnabled || typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('idle');
      return;
    }

    setGpsStatus('watching');
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const current = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserCoords(current);
        for (const stop of cityStops) {
          const distM = haversineMeters(current, stop.coordinates);
          if (
            distM <= stop.triggerRadiusMeters &&
            !triggeredZonesRef.current.has(stop.id)
          ) {
            triggeredZonesRef.current.add(stop.id);
            playStopNarration(stop, true);
            break;
          }
        }
      },
      () => {
        setGpsStatus('denied');
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 10000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [geofenceEnabled, cityStops, speechRate]); // eslint-disable-line react-hooks/exhaustive-deps

  const simulateEnterZone = (stop: GeoAudioTourStop) => {
    setUserCoords(stop.coordinates);
    triggeredZonesRef.current.add(stop.id);
    playStopNarration(stop, true);
  };

  const toggleCacheCityOffline = () => {
    const cityIds = cityStops.map((s) => s.id);
    const allSaved = cityIds.every((id) => cachedStopIds.includes(id));
    const nextIds = allSaved
      ? cachedStopIds.filter((id) => !cityIds.includes(id))
      : Array.from(new Set([...cachedStopIds, ...cityIds]));

    setCachedStopIds(nextIds);
    try {
      const scriptsMap: Record<string, GeoAudioTourStop> = {};
      GEO_AUDIO_TOUR_STOPS.filter((s) => nextIds.includes(s.id)).forEach((s) => {
        scriptsMap[s.id] = s;
      });
      localStorage.setItem(
        OFFLINE_AUDIO_SCRIPTS_KEY,
        JSON.stringify({
          updatedAtMs: Date.now(),
          stopIds: nextIds,
          scripts: scriptsMap,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  };

  const allCityStopsCached =
    cityStops.length > 0 && cityStops.every((s) => cachedStopIds.includes(s.id));

  const selectedStop =
    cityStops.find((s) => s.id === activeStopId) || cityStops[0] || null;

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
            Location-Aware Narration · {activeCity.city}
          </p>
          <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2 mt-0.5">
            <Headphones className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            <span>Geo-Triggered Audio Walking Tours</span>
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Automatically plays neighborhood history, architecture stories, and insider tips as you step inside each landmark zone.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setGeofenceEnabled((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
              geofenceEnabled
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>
              {geofenceEnabled
                ? gpsStatus === 'denied'
                  ? 'Geofence Ready (GPS Manual)'
                  : 'Geofence Auto-Play: On'
                : 'Geofence Auto-Play: Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleCacheCityOffline}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
              allCityStopsCached
                ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300'
                : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-200 hover:border-orange-400'
            }`}
          >
            {allCityStopsCached ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <HardDriveDownload className="w-3.5 h-3.5" />
            )}
            <span>
              {allCityStopsCached ? 'Saved for Offline' : 'Save Audio Scripts Offline'}
            </span>
          </button>
        </div>
      </div>

      {lastTriggeredNotice && (
        <div className="p-3.5 rounded-xl border border-emerald-400/50 bg-emerald-50/90 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold">
            <Volume2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{lastTriggeredNotice}</span>
          </div>
          {isPlaying && (
            <button
              type="button"
              onClick={stopNarration}
              className="px-2.5 py-1 rounded-md bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              Stop Voice
            </button>
          )}
        </div>
      )}

      {/* Split Workspace: Zone List + Synchronized Audio Script Player */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-3">
          {cityStops.map((stop) => {
            const distM = haversineMeters(userCoords, stop.coordinates);
            const inZone = distM <= stop.triggerRadiusMeters;
            const active = selectedStop?.id === stop.id;
            return (
              <div
                key={stop.id}
                className={`p-4 rounded-xl border transition-colors space-y-2.5 ${
                  active
                    ? 'border-orange-500 bg-orange-50/60 dark:bg-orange-950/20'
                    : 'border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex flex-wrap items-center gap-1.5">
                      <span>{stop.neighborhood} · {stop.eraTag} · 60s Snippet</span>
                      {cachedStopIds.includes(stop.id) && <OfflineBadge label="Available Offline" compact />}
                    </div>
                    <h4 className="font-display text-sm font-bold text-neutral-950 dark:text-white mt-0.5">
                      {stop.title}
                    </h4>
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                      Narrated by{' '}
                      <strong>
                        {stop.historianName ||
                          HISTORIAN_CREDITS_BY_STOP[stop.id]?.historianName ||
                          'Verified Local Historian'}
                      </strong>{' '}
                      ·{' '}
                      {stop.historianCredentials ||
                        HISTORIAN_CREDITS_BY_STOP[stop.id]?.historianCredentials ||
                        'Accredited Destination Guide'}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                      inZone
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                  >
                    {distM < 1000 ? `${distM}m` : `${(distM / 1000).toFixed(1)} km`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => simulateEnterZone(stop)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {active && isPlaying ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{inZone ? 'Play Zone Story' : 'Enter Zone & Play'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDirectionsTo(stop.title, stop.coordinates)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:border-orange-400 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Navigation className="w-3 h-3" />
                    <span>Walk Here</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Audio Transcript & Voice Speed Deck */}
        {selectedStop && (
          <section className="lg:col-span-7 p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-3">
              <div>
                <div className="text-xs text-orange-600 dark:text-orange-400 font-semibold flex flex-wrap items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>
                    Geofence {selectedStop.triggerRadiusMeters}m · {selectedStop.eraTag} · 60s Audio Snippet
                  </span>
                  {cachedStopIds.includes(selectedStop.id) && <OfflineBadge label="Available Offline" compact />}
                </div>
                <h4 className="font-display text-lg font-bold text-neutral-950 dark:text-white mt-0.5">
                  {selectedStop.title}
                </h4>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                  Verified Source:{' '}
                  <strong>
                    {selectedStop.historianName ||
                      HISTORIAN_CREDITS_BY_STOP[selectedStop.id]?.historianName ||
                      'Local Heritage Archive'}
                  </strong>{' '}
                  —{' '}
                  {selectedStop.historianCredentials ||
                    HISTORIAN_CREDITS_BY_STOP[selectedStop.id]?.historianCredentials ||
                    'Accredited Guide'}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {[0.9, 1.0, 1.15].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setSpeechRate(rate)}
                    className={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer ${
                      speechRate === rate
                        ? 'bg-neutral-950 dark:bg-orange-600 text-white font-bold'
                        : 'border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-black/60 border border-neutral-200/70 dark:border-neutral-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                  Audio Story Transcript
                </span>
                <div className="flex items-center gap-2">
                  {isPlaying ? (
                    <button
                      type="button"
                      onClick={stopNarration}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop Audio</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => playStopNarration(selectedStop, false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Listen Now</span>
                    </button>
                  )}
                </div>
              </div>
              <p className="text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
                {selectedStop.storyScript}
              </p>
            </div>

            <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/25 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2">
              <Compass className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <span className="font-bold">Local Field Tip: </span>
                <span>{selectedStop.insiderTip}</span>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
