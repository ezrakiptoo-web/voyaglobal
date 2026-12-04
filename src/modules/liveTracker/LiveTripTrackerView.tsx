import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  Clock,
  CloudRain,
  Compass,
  Copy,
  Eye,
  EyeOff,
  MapPin,
  Navigation,
  Radio,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { GLOBAL_CITIES, POINTS_OF_INTEREST } from '../../data/globalData';
import type {
  BookingRecord,
  DangerZoneRecord,
  HazardReportRecord,
  TripPlanRecord,
} from '../../types';
import { auth } from '../../firebase';
import { safeParseResponseJson } from '../../utils/safeFetch';
import { DANGER_ZONES_CATALOG } from '../safetyAlerts/dangerZonesData';
import { CompassWayfinder, computeHaversineKm } from './CompassWayfinder';
import { WorldTimeTopBar } from './WorldTimeTopBar';
import { CITY_TIMEZONES, convertBookingReminderToLocalLabel } from './worldTimeUtils';

interface LiveTripTrackerViewProps {
  selectedCityId: string;
  travelerName: string;
  bookings: BookingRecord[];
  tripPlans: TripPlanRecord[];
  isOnline: boolean;
  offlineMapsCount: number;
  activeTripShare: { token: string; url: string } | null;
  compassEnabled?: boolean;
  worldTimeEnabled?: boolean;
  onShareLinkCreated: (token: string, url: string) => void;
  onShareLinkRevoked: () => void;
  onSelectCity: (cityId: string) => void;
  onOpenMapsTab: () => void;
  onOpenSafetyAlerts: () => void;
  onTriggerRescueSos?: (reason?: string) => void;
}

const STATIONARY_THRESHOLD_MS = 30 * 60 * 1000;
const STATIONARY_RADIUS_KM = 0.035; // 35 meters

function resolveBookingWindow(b: BookingRecord): {
  startMs: number;
  endMs: number;
  pct: number;
  statusLabel: string;
} {
  const now = Date.now();
  let startMs = typeof b.startTimestampMs === 'number' ? b.startTimestampMs : NaN;
  if (!Number.isFinite(startMs)) {
    const parsedCheckIn = Date.parse(`${b.checkInDate}T09:00:00`);
    startMs = Number.isFinite(parsedCheckIn) ? parsedCheckIn : b.createdAtMs || now - 3600000;
  }
  let endMs = typeof b.endTimestampMs === 'number' ? b.endTimestampMs : NaN;
  if (!Number.isFinite(endMs) || endMs <= startMs) {
    const nightsMatch = /(\d+)\s*(?:n|night|nights)\b/i.exec(b.itemTitle || '');
    const hoursMatch = /(\d+)\s*(?:h|hr|hrs|hour|hours)\b/i.exec(b.itemTitle || '');
    if (nightsMatch) {
      endMs = startMs + Math.max(1, Number(nightsMatch[1])) * 86400000;
    } else if (hoursMatch) {
      endMs = startMs + Math.max(1, Number(hoursMatch[1])) * 3600000;
    } else if (b.category === 'flight' || b.category === 'helicopter') {
      endMs = startMs + 4 * 3600000;
    } else if (b.category === 'taxi') {
      endMs = startMs + 45 * 60000;
    } else {
      endMs = startMs + 24 * 3600000;
    }
  }
  const span = Math.max(60000, endMs - startMs);
  const rawPct = b.status === 'completed' ? 100 : ((now - startMs) / span) * 100;
  const pct = Math.max(0, Math.min(100, Math.round(rawPct)));
  const statusLabel =
    b.status === 'completed' || pct >= 100
      ? 'Completed'
      : now < startMs
        ? 'Upcoming'
        : 'In Progress';
  return { startMs, endMs, pct, statusLabel };
}

export function LiveTripTrackerView({
  selectedCityId,
  travelerName,
  bookings,
  tripPlans,
  isOnline,
  offlineMapsCount,
  activeTripShare,
  compassEnabled = true,
  worldTimeEnabled = true,
  onShareLinkCreated,
  onShareLinkRevoked,
  onSelectCity,
  onOpenMapsTab,
  onOpenSafetyAlerts,
  onTriggerRescueSos,
}: LiveTripTrackerViewProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const cityPois = useMemo(
    () => POINTS_OF_INTEREST.filter((p) => p.cityId === activeCity.id),
    [activeCity.id]
  );

  const [travelMode, setTravelMode] = useState<'walk' | 'drive' | 'transit'>('drive');
  const [batterySaverOn, setBatterySaverOn] = useState(true);
  const [customSearch, setCustomSearch] = useState('');
  const [currentCoords, setCurrentCoords] = useState(activeCity.center);
  const [gpsStatus, setGpsStatus] = useState<'simulated' | 'live'>('simulated');
  const [selectedStopId, setSelectedStopId] = useState<string>(
    cityPois[0]?.id || 'center'
  );
  const [checkedStopIds, setCheckedStopIds] = useState<Record<string, boolean>>({});
  const [sharePrecision, setSharePrecision] = useState<'exact' | 'approximate'>('exact');
  const [shareDurationHours, setShareDurationHours] = useState(6);
  const [shareAudience, setShareAudience] = useState('Immediate Family');
  const [shareBusy, setShareBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Disruption Re-Planning state
  const [disruptionType, setDisruptionType] = useState<
    'flight_delay' | 'heavy_rain' | 'road_closure'
  >('heavy_rain');
  const [replanLoading, setReplanLoading] = useState(false);
  const [replanResult, setReplanResult] = useState<{
    headline: string;
    recoverySummary: string;
    revisedStops: Array<{
      time: string;
      title: string;
      reason: string;
      category: string;
    }>;
  } | null>(null);

  const [communityHazardZones, setCommunityHazardZones] = useState<DangerZoneRecord[]>([]);
  const [stationaryAnchor, setStationaryAnchor] = useState<{
    coords: { lat: number; lng: number };
    sinceMs: number;
  }>(() => ({ coords: activeCity.center, sinceMs: Date.now() }));
  const [stationaryElapsedMs, setStationaryElapsedMs] = useState(0);
  const autoSosTriggeredRef = useRef<string | null>(null);
  const [selectedProgressBookingId, setSelectedProgressBookingId] = useState<string>('');

  const activeBookingsList = useMemo(
    () => bookings.filter((b) => b.status !== 'cancelled'),
    [bookings]
  );

  const trackedBooking = useMemo(() => {
    if (activeBookingsList.length === 0) return null;
    return (
      activeBookingsList.find((b) => b.id === selectedProgressBookingId) ||
      activeBookingsList.find((b) => b.status === 'confirmed') ||
      activeBookingsList[0]
    );
  }, [activeBookingsList, selectedProgressBookingId]);

  const bookingProgress = useMemo(
    () => (trackedBooking ? resolveBookingWindow(trackedBooking) : null),
    [trackedBooking]
  );

  useEffect(() => {
    fetch('/api/danger-zones/reports', { cache: 'no-store' })
      .then((r) => safeParseResponseJson<{ reports?: HazardReportRecord[] }>(r))
      .then((parsed) => {
        if (parsed.ok && Array.isArray(parsed.data?.reports)) {
          const mapped: DangerZoneRecord[] = parsed.data.reports
            .filter((rep) => rep.status !== 'dismissed' && (rep.severity === 'warning' || rep.severity === 'avoid'))
            .map((rep) => {
              const cityObj = GLOBAL_CITIES.find((c) => c.id === rep.cityId) || activeCity;
              return {
                id: `rep-${rep.id}`,
                cityId: rep.cityId,
                title: rep.title,
                areaName: rep.areaName,
                severity: rep.severity,
                sourceName: `Community Safety (${rep.reporterName})`,
                sourceType: 'verified_traveler',
                updatedDate: new Date(rep.createdAtMs || Date.now()).toISOString().slice(0, 10),
                description: rep.description,
                saferAlternative: 'Move to a well-lit main road or request Navia Verified driver.',
                timeRule: 'all_hours',
                coords: cityObj.center,
                radiusMeters: 650,
                active: true,
              };
            });
          setCommunityHazardZones(mapped);
        }
      })
      .catch(() => {
        // Offline fallback uses DANGER_ZONES_CATALOG
      });
  }, [activeCity]);

  const highRiskZonesForCity = useMemo(() => {
    return [...DANGER_ZONES_CATALOG, ...communityHazardZones].filter(
      (z) =>
        z.active &&
        z.cityId === activeCity.id &&
        (z.severity === 'warning' || z.severity === 'avoid')
    );
  }, [activeCity.id, communityHazardZones]);

  const activeHighRiskZone = useMemo(() => {
    for (const z of highRiskZonesForCity) {
      const distMeters = computeHaversineKm(currentCoords, z.coords) * 1000;
      if (distMeters <= (z.radiusMeters || 650)) {
        return z;
      }
    }
    return null;
  }, [currentCoords, highRiskZonesForCity]);

  useEffect(() => {
    setCurrentCoords(activeCity.center);
    setStationaryAnchor({ coords: activeCity.center, sinceMs: Date.now() });
    setStationaryElapsedMs(0);
    autoSosTriggeredRef.current = null;
    if (cityPois[0]) {
      setSelectedStopId(cityPois[0].id);
    }
  }, [activeCity.id, cityPois]);

  // Real GPS watchPosition respecting battery-saver polling frequency
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextCoords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setCurrentCoords(nextCoords);
        setGpsStatus('live');
        setStationaryAnchor((prev) => {
          const movedKm = computeHaversineKm(prev.coords, nextCoords);
          if (movedKm > STATIONARY_RADIUS_KM) {
            autoSosTriggeredRef.current = null;
            return { coords: nextCoords, sinceMs: Date.now() };
          }
          return prev;
        });
      },
      () => {
        setGpsStatus('simulated');
      },
      {
        enableHighAccuracy: !batterySaverOn,
        maximumAge: batterySaverOn ? 30000 : 2000,
        timeout: 8000,
      }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [batterySaverOn]);

  // Monitor stationary dwell time inside high-risk area -> Auto-open Rescue SOS after 30 minutes
  useEffect(() => {
    const tick = () => {
      const elapsed = Math.max(0, Date.now() - stationaryAnchor.sinceMs);
      setStationaryElapsedMs(elapsed);
      if (
        activeHighRiskZone &&
        elapsed >= STATIONARY_THRESHOLD_MS &&
        autoSosTriggeredRef.current !== activeHighRiskZone.id
      ) {
        autoSosTriggeredRef.current = activeHighRiskZone.id;
        const mins = Math.round(elapsed / 60000);
        setNotice(
          `Safety Guard Auto-SOS: Stationary for ${mins}m inside high-risk zone "${activeHighRiskZone.areaName}". Rescue SOS opened automatically.`
        );
        onTriggerRescueSos?.(
          `Auto-triggered after ${mins} minutes stationary in high-risk zone: ${activeHighRiskZone.title} (${activeHighRiskZone.areaName})`
        );
      }
    };
    tick();
    const id = window.setInterval(tick, 15000);
    return () => window.clearInterval(id);
  }, [activeHighRiskZone, onTriggerRescueSos, stationaryAnchor.sinceMs]);

  const routeCandidates = useMemo(() => {
    const q = customSearch.trim().toLowerCase();
    const items = [
      ...bookings
        .filter((b) => b.status === 'confirmed')
        .map((b, idx) => ({
          id: `bk-${b.id}`,
          label: `${b.itemTitle} (${b.placeName})`,
          source: 'Confirmed Booking',
          coords: cityPois[idx % Math.max(1, cityPois.length)]?.coordinates || activeCity.center,
        })),
      ...tripPlans
        .filter((tp) => tp.cityId === activeCity.id)
        .map((tp, idx) => ({
          id: `tp-${tp.id}`,
          label: tp.destinationName,
          source: 'Itinerary Plan',
          coords: cityPois[(idx + 1) % Math.max(1, cityPois.length)]?.coordinates || activeCity.center,
        })),
      ...cityPois.map((p) => ({
        id: p.id,
        label: p.name,
        source: p.categoryLabel,
        coords: p.coordinates,
      })),
    ];
    if (!q) return items;
    return items.filter(
      (i) =>
        i.label.toLowerCase().includes(q) || i.source.toLowerCase().includes(q)
    );
  }, [activeCity.center, activeCity.id, bookings, cityPois, customSearch, tripPlans]);

  const activeTarget =
    routeCandidates.find((c) => c.id === selectedStopId) ||
    routeCandidates[0] || {
      id: 'center',
      label: `${activeCity.city} Central Hub`,
      source: 'City Center',
      coords: activeCity.center,
    };

  const distanceKm = computeHaversineKm(currentCoords, activeTarget.coords);
  const speedKmh = travelMode === 'walk' ? 4.8 : travelMode === 'transit' ? 24 : 38;
  const etaMins = Math.max(2, Math.round((distanceKm / speedKmh) * 60));

  // Auto check-off when within 120 meters of a route stop
  useEffect(() => {
    for (const poi of cityPois) {
      if (!checkedStopIds[poi.id]) {
        const dKm = computeHaversineKm(currentCoords, poi.coordinates);
        if (dKm <= 0.12) {
          setCheckedStopIds((prev) => ({ ...prev, [poi.id]: true }));
          setNotice(`Arrived at ${poi.name} — automatically ticked off your live route!`);
        }
      }
    }
  }, [cityPois, currentCoords, checkedStopIds]);

  const handleToggleShare = async () => {
    setShareBusy(true);
    setNotice(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setNotice('Sign in required to create or stop a live family trip link.');
        return;
      }

      if (activeTripShare) {
        await fetch(`/api/trip-share/${encodeURIComponent(activeTripShare.token)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ active: false }),
        });
        onShareLinkRevoked();
        setNotice('Live trip location sharing turned OFF.');
      } else {
        const resp = await fetch('/api/trip-share', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            travelerName,
            cityId: activeCity.id,
            city: activeCity.city,
            country: activeCity.country,
            precision: sharePrecision,
            coords: currentCoords,
            routeDestination: activeTarget.label,
            trustedContactName: shareAudience,
            durationHours: shareDurationHours,
            emergency: {
              police: activeCity.emergency.police,
              ambulance: activeCity.emergency.ambulance,
              touristPolice: activeCity.emergency.touristPolice,
              embassySupport: activeCity.emergency.embassySupport,
            },
          }),
        });
        const parsed = await safeParseResponseJson<{
          token?: string;
          shareUrl?: string;
          error?: string;
        }>(resp);
        if (parsed.ok && parsed.data?.token && parsed.data?.shareUrl) {
          onShareLinkCreated(parsed.data.token, parsed.data.shareUrl);
          setNotice(
            `Live trip link active (${sharePrecision === 'approximate' ? '~1km neighborhood blur' : 'exact GPS'}, expires in ${shareDurationHours}h).`
          );
        } else {
          setNotice(parsed.error || 'Could not start live sharing right now.');
        }
      }
    } finally {
      setShareBusy(false);
    }
  };

  const handleRunLiveReplan = async () => {
    setReplanLoading(true);
    try {
      const res = await fetch('/api/ai/live-replan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: `${activeCity.city}, ${activeCity.country}`,
          disruptionType,
          currentStops: cityPois.slice(0, 4).map((p) => p.name),
          language: 'English',
        }),
      });
      const parsed = await safeParseResponseJson<{
        headline?: string;
        recoverySummary?: string;
        revisedStops?: Array<{
          time: string;
          title: string;
          reason: string;
          category: string;
        }>;
      }>(res);
      if (parsed.ok && parsed.data?.headline) {
        setReplanResult({
          headline: parsed.data.headline,
          recoverySummary: parsed.data.recoverySummary || 'Switched to indoor & weather-resilient route.',
          revisedStops: Array.isArray(parsed.data.revisedStops)
            ? parsed.data.revisedStops
            : [],
        });
      }
    } finally {
      setReplanLoading(false);
    }
  };

  const destTz = (CITY_TIMEZONES[activeCity.id] || CITY_TIMEZONES.nairobi).tz;

  return (
    <div className="space-y-5">
      {worldTimeEnabled && (
        <WorldTimeTopBar
          selectedCityId={selectedCityId}
          onSelectCity={onSelectCity}
        />
      )}

      {/* Active Sharing Banner (Always visible when location sharing is enabled) */}
      {activeTripShare && (
        <div className="rounded-xl border-2 border-[#0D9488] bg-teal-50 dark:bg-teal-950/50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Radio className="w-5 h-5 text-[#0D9488] shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold text-[#0B1D3A] dark:text-white">
                Sharing Your Live Trip with {shareAudience} ({sharePrecision === 'approximate' ? 'Approximate ~1km' : 'Exact GPS'})
              </div>
              <div className="text-[11px] font-mono text-slate-600 dark:text-teal-200 break-all mt-0.5">
                {activeTripShare.url}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(activeTripShare.url);
                setNotice('Live browser link copied — viewable without installing the app.');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Link</span>
            </button>
            <button
              type="button"
              disabled={shareBusy}
              onClick={() => void handleToggleShare()}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Stop Sharing</span>
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-teal-400/50 bg-teal-50 dark:bg-teal-950/35 px-4 py-2.5 text-xs text-teal-900 dark:text-teal-100 flex items-center justify-between">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="underline font-semibold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Hero Live Tracker Card */}
      <section className="rounded-2xl bg-[#0B1D3A] text-white p-6 border border-[#14B8A6]/30 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
              Live Trip Wayfinder · {activeCity.city}, {activeCity.country}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold mt-1">
              Heading to {activeTarget.label}
            </h1>
            <p className="text-xs text-slate-300 mt-1">
              {gpsStatus === 'live' ? 'Live GPS Fix Active' : 'Smart Hub Fix'} ({currentCoords.lat.toFixed(4)}, {currentCoords.lng.toFixed(4)}) · Next local reminder synced to {destTz}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setBatterySaverOn((b) => !b)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                batterySaverOn
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white/10 text-slate-200'
              }`}
            >
              <BatteryCharging className="w-3.5 h-3.5" />
              <span>{batterySaverOn ? 'Battery Saver ON (30s idle)' : 'High-Freq GPS'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenSafetyAlerts}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-orange-600 text-white text-xs font-bold cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Zone Alerts</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-white/10 p-3.5">
            <div className="text-[11px] text-slate-300">Distance Left</div>
            <div className="font-mono text-xl font-bold tabular-nums mt-0.5">
              {distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m` : `${distanceKm.toFixed(2)} km`}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3.5">
            <div className="text-[11px] text-slate-300">Estimated ETA</div>
            <div className="font-mono text-xl font-bold tabular-nums mt-0.5">
              {etaMins} min
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3.5">
            <div className="text-[11px] text-slate-300">Next Instruction</div>
            <div className="text-sm font-bold mt-0.5 truncate">
              {distanceKm < 0.25 ? 'Arriving right ahead' : `Continue toward ${activeTarget.label}`}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 p-3.5">
            <div className="text-[11px] text-slate-300">Offline Map Pack</div>
            <div className="text-sm font-bold text-teal-300 mt-0.5 flex items-center gap-1">
              {!isOnline && <WifiOff className="w-3.5 h-3.5" />}
              <span>{offlineMapsCount > 0 ? `${offlineMapsCount} Pack(s) Cached` : 'Ready to Cache'}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1.5">
            {(['walk', 'drive', 'transit'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setTravelMode(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                  travelMode === m
                    ? 'bg-[#0D9488] text-white'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {highRiskZonesForCity[0] && (
              <button
                type="button"
                onClick={() => {
                  const zone = highRiskZonesForCity[0];
                  autoSosTriggeredRef.current = null;
                  setCurrentCoords(zone.coords);
                  setStationaryAnchor({
                    coords: zone.coords,
                    sinceMs: Date.now() - 31 * 60 * 1000,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-semibold cursor-pointer hover:bg-amber-500/30"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Test 30m Stationary Auto-SOS Guard</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenMapsTab}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-[#0B1D3A] text-xs font-bold cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Open Full Interactive Map</span>
            </button>
          </div>
        </div>

        {/* Stationary Dwell Safety Guard + Booking Completion Progress Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
          <div
            className={`rounded-xl p-3.5 border text-xs space-y-1.5 ${
              activeHighRiskZone
                ? 'bg-red-950/60 border-red-400/50 text-red-100'
                : 'bg-white/10 border-white/15 text-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold flex items-center gap-1.5">
                {activeHighRiskZone ? (
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-teal-300 shrink-0" />
                )}
                <span>
                  {activeHighRiskZone
                    ? `High-Risk Zone Detected: ${activeHighRiskZone.areaName}`
                    : 'Auto-SOS Stationary Guard Active'}
                </span>
              </span>
              <span className="font-mono tabular-nums text-[11px] font-bold">
                {Math.floor(stationaryElapsedMs / 60000)}m / 30m
              </span>
            </div>
            <p className="text-[11px] opacity-85">
              {activeHighRiskZone
                ? `Auto-triggers Rescue SOS if stationary longer than 30 min inside ${activeHighRiskZone.severity.toUpperCase()} area (${activeHighRiskZone.sourceName}).`
                : `Monitoring movement in ${activeCity.city} (${highRiskZonesForCity.length} high-risk area(s) tracked).`}
            </p>
          </div>

          <div className="rounded-xl p-3.5 border border-white/15 bg-white/10 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold flex items-center gap-1.5 text-white">
                <Clock className="w-4 h-4 text-teal-300 shrink-0" />
                <span>Trip Completion Progress</span>
              </span>
              {activeBookingsList.length > 1 ? (
                <select
                  value={trackedBooking?.id || ''}
                  onChange={(e) => setSelectedProgressBookingId(e.target.value)}
                  aria-label="Select booking for trip progress"
                  className="px-2 py-0.5 rounded bg-slate-900 border border-white/20 text-[11px] text-white max-w-[170px]"
                >
                  {activeBookingsList.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.itemTitle}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="font-mono tabular-nums font-bold text-teal-300">
                  {bookingProgress ? `${bookingProgress.pct}%` : 'No booking'}
                </span>
              )}
            </div>

            {trackedBooking && bookingProgress ? (
              <>
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span className="truncate font-semibold">{trackedBooking.itemTitle}</span>
                  <span className="font-mono tabular-nums font-bold text-teal-300 shrink-0 ml-2">
                    {bookingProgress.pct}% ({bookingProgress.statusLabel})
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={bookingProgress.pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Booking trip completion percentage"
                  className="h-2.5 w-full rounded-full bg-slate-900/80 overflow-hidden border border-white/10"
                >
                  <div
                    className="h-full bg-gradient-to-r from-[#0D9488] to-emerald-400 transition-all duration-300"
                    style={{ width: `${bookingProgress.pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-300">
                  <span>Start: {new Date(bookingProgress.startMs).toLocaleDateString()}</span>
                  <span>End: {new Date(bookingProgress.endMs).toLocaleDateString()}</span>
                </div>
              </>
            ) : (
              <p className="text-[11px] text-slate-300">
                Confirm any stay, flight, or tour booking to track live start-to-end completion progress.
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Destination Selector & Itinerary Stop Auto-Tick */}
        <section className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#0D9488]" />
              <span>Pick Destination &amp; Track Itinerary Stops</span>
            </h2>
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={customSearch}
                onChange={(e) => setCustomSearch(e.target.value)}
                placeholder="Filter bookings or landmarks..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
              />
            </div>
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {routeCandidates.map((stop) => {
              const isSelected = stop.id === activeTarget.id;
              const isDone = Boolean(checkedStopIds[stop.id]);
              const d = computeHaversineKm(currentCoords, stop.coords);
              return (
                <div
                  key={stop.id}
                  className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                    isSelected
                      ? 'border-[#0D9488] bg-teal-50/70 dark:bg-teal-950/35'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedStopId(stop.id)}
                    className="text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <div
                      className={`text-xs font-bold truncate ${
                        isDone
                          ? 'line-through text-slate-400'
                          : 'text-[#0B1D3A] dark:text-white'
                      }`}
                    >
                      {stop.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {stop.source} · {d.toFixed(1)} km from you
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setCheckedStopIds((prev) => ({
                          ...prev,
                          [stop.id]: !prev[stop.id],
                        }))
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        isDone
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isDone ? 'Visited' : 'Tick Stop'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {bookings.some((b) => b.status === 'confirmed') && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3 text-xs space-y-1">
              <div className="font-bold text-[#0B1D3A] dark:text-white">
                Confirmed Check-Ins Adjusted to {activeCity.city} Local Time
              </div>
              {bookings
                .filter((b) => b.status === 'confirmed')
                .slice(0, 3)
                .map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300"
                  >
                    <span className="truncate">{b.itemTitle}</span>
                    <span className="font-mono font-semibold text-[#0D9488] shrink-0">
                      {convertBookingReminderToLocalLabel(b.checkInDate, destTz)}
                    </span>
                  </div>
                ))}
            </div>
          )}
        </section>

        {/* Opt-in Live Location Sharing + Embedded Compass */}
        <div className="space-y-5">
          {compassEnabled && (
            <CompassWayfinder
              compact
              currentCoords={currentCoords}
              targetCoords={activeTarget.coords}
              targetLabel={activeTarget.label}
              onSaveReturnPin={(_coords, label) =>
                setNotice(`Saved "${label}" — follow the compass needle back anytime, even offline.`)
              }
            />
          )}

          <section className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[#0D9488]" />
              <h3 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white">
                Opt-In &ldquo;Share My Live Trip&rdquo;
              </h3>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Location sharing is always OFF by default. Recipients open a live view link in any browser without installing the app.
            </p>

            <div className="space-y-2 text-xs">
              <label className="block">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Share With
                </span>
                <input
                  type="text"
                  value={shareAudience}
                  onChange={(e) => setShareAudience(e.target.value)}
                  className="mt-1 w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Precision
                  </span>
                  <select
                    value={sharePrecision}
                    onChange={(e) =>
                      setSharePrecision(
                        e.target.value === 'approximate' ? 'approximate' : 'exact'
                      )
                    }
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                  >
                    <option value="exact">Exact GPS Pin</option>
                    <option value="approximate">Approximate (~1km)</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Duration
                  </span>
                  <select
                    value={shareDurationHours}
                    onChange={(e) => setShareDurationHours(Number(e.target.value))}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                  >
                    <option value={2}>2 hours</option>
                    <option value={6}>6 hours</option>
                    <option value={12}>12 hours</option>
                    <option value={24}>24 hours</option>
                  </select>
                </label>
              </div>
            </div>

            <button
              type="button"
              disabled={shareBusy}
              onClick={() => void handleToggleShare()}
              className={`w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                activeTripShare
                  ? 'bg-red-600 hover:bg-red-700 text-white'
                  : 'bg-[#0D9488] hover:bg-teal-700 text-white'
              }`}
            >
              {activeTripShare ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span>
                {activeTripShare ? 'Turn Off Live Sharing' : 'Start Sharing Live Trip'}
              </span>
            </button>
          </section>
        </div>
      </div>

      {compassEnabled && (
        <CompassWayfinder
          currentCoords={currentCoords}
          targetCoords={activeTarget.coords}
          targetLabel={activeTarget.label}
        />
      )}

      {/* Live Re-Planning Disruption Engine */}
      <section className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CloudRain className="w-5 h-5 text-[#EA580C]" />
            <div>
              <h3 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
                Live Disruption Re-Planner
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Flight delayed, closed landmark, or storm? Rebuild today&rsquo;s schedule around indoor safe alternatives.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={disruptionType}
              onChange={(e) =>
                setDisruptionType(
                  e.target.value as 'flight_delay' | 'heavy_rain' | 'road_closure'
                )
              }
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs font-medium"
            >
              <option value="heavy_rain">Sudden Heavy Rain</option>
              <option value="flight_delay">Flight Delayed 3+ hrs</option>
              <option value="road_closure">Road Closure / Traffic Detour</option>
            </select>
            <button
              type="button"
              disabled={replanLoading}
              onClick={() => void handleRunLiveReplan()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{replanLoading ? 'Rebuilding...' : 'Rebuild My Day'}</span>
            </button>
          </div>
        </div>

        {replanResult && (
          <div className="rounded-xl border border-teal-300 dark:border-teal-500/30 bg-teal-50/70 dark:bg-teal-950/35 p-4 space-y-2.5">
            <div className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white">
              {replanResult.headline}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {replanResult.recoverySummary}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {replanResult.revisedStops.map((s, i) => (
                <div
                  key={`${s.title}-${i}`}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#061021] p-3 text-xs space-y-1"
                >
                  <div className="font-mono text-[11px] font-bold text-[#0D9488]">{s.time}</div>
                  <div className="font-bold text-[#0B1D3A] dark:text-white">{s.title}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{s.reason}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
