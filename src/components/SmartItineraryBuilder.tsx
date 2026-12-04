import { useEffect, useMemo, useRef, useState } from 'react';
import { sanitizeHttpUrl } from '../utils/securityValidation';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookmarkCheck,
  CalendarPlus,
  Check,
  Clock,
  CloudRain,
  Download,
  Edit3,
  ExternalLink,
  Navigation,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Umbrella,
  Users,
} from 'lucide-react';
import { SMART_ITINERARY_CATALOG } from '../data/geoAudioToursData';
import { GLOBAL_CITIES } from '../data/globalData';
import { INCLUSIVE_FILTER_LABELS } from '../data/phaseUpgradesData';
import type {
  InclusiveFilterKey,
  SavedSmartItinerary,
  ScheduledItineraryStop,
  SmartItineraryInterest,
  SmartItinerarySpotCatalogItem,
  TripIntentType,
} from '../types';
import { parseSseDataPayload, safeParseResponseJson } from '../utils/safeFetch';
import { OfflineBadge } from './OfflineBadge';

export const SMART_ITINERARY_STORAGE_KEY = 'vg_smart_itineraries_v1';
export const AI_ITINERARY_CONTEXT_KEY = 'vg_active_ai_itinerary_v1';

export interface AiGeneratedDayStop {
  timeWindow: string;
  title: string;
  category: string;
  estimatedCostUsd: number;
  transitNote: string;
  inclusiveNote: string;
  rainAlternative: string;
}

export interface AiGeneratedDay {
  dayNumber: number;
  theme: string;
  neighborhoodCluster: string;
  stops: AiGeneratedDayStop[];
}

export interface AiGeneratedItineraryResponse {
  planHeadline: string;
  moodSummary: string;
  estimatedTotalCostUsd?: number;
  days: AiGeneratedDay[];
}

const INTEREST_OPTIONS: Array<{ id: SmartItineraryInterest; label: string }> = [
  { id: 'history', label: 'History & Landmarks' },
  { id: 'art', label: 'Museums & Art' },
  { id: 'food', label: 'Culinary & Dining' },
  { id: 'markets', label: 'Covered Markets' },
  { id: 'nature', label: 'Nature & Parks' },
];

const MOOD_PRESETS = [
  'Rainy afternoon, low budget, traveling with kids',
  'Energetic morning architecture & hidden cafes',
  'Calm senior-friendly museums & step-free transit',
  'Local street food, halal gems & artisan crafts',
];

const ACCOMMODATION_OPTIONS = [
  'Boutique Hotel',
  'Luxury Penthouse / Villa',
  'Eco-Lodge & Nature Stay',
  'Budget Hostel / Social Stay',
] as const;

function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function formatHourDecimal(dec: number): string {
  const hrs = Math.floor(dec) % 24;
  const mins = Math.round((dec - Math.floor(dec)) * 60) % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function sequenceItineraryStops(
  cityId: string,
  interests: SmartItineraryInterest[],
  pace: 'relaxed' | 'balanced' | 'packed',
  startHour: number,
  weatherMode: 'clear' | 'rain' | 'heat'
): ScheduledItineraryStop[] {
  const pool = SMART_ITINERARY_CATALOG.filter((item) => item.cityId === cityId);
  const maxStops = pace === 'relaxed' ? 3 : pace === 'balanced' ? 4 : 5;

  const remaining: SmartItinerarySpotCatalogItem[] = [...pool].sort((a, b) => {
    const aPreferred = interests.includes(a.interest) ? 0 : 1;
    const bPreferred = interests.includes(b.interest) ? 0 : 1;
    if (aPreferred !== bPreferred) return aPreferred - bPreferred;
    return a.openHour - b.openHour;
  });

  const selected = remaining.slice(0, maxStops);
  const sequenced: SmartItinerarySpotCatalogItem[] = [];
  let cursorClock = startHour;
  const unvisited = [...selected];
  const cityCenter =
    GLOBAL_CITIES.find((c) => c.id === cityId)?.center || GLOBAL_CITIES[0].center;
  let lastCoords = cityCenter;

  while (unvisited.length > 0) {
    let bestIdx = 0;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let i = 0; i < unvisited.length; i++) {
      const candidate = unvisited[i];
      const distKm = haversineKm(lastCoords, candidate.coordinates);
      const waitIfEarly = Math.max(0, candidate.openHour - cursorClock);
      const closingPenalty =
        cursorClock + candidate.durationMins / 60 > candidate.closeHour ? 100 : 0;
      const score = distKm * 2.5 + waitIfEarly * 4 + closingPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    const chosen = unvisited.splice(bestIdx, 1)[0];
    sequenced.push(chosen);
    const transitHrs = Math.max(0.15, (haversineKm(lastCoords, chosen.coordinates) * 3.5 + 8) / 60);
    cursorClock = Math.max(cursorClock + transitHrs, chosen.openHour) + chosen.durationMins / 60;
    lastCoords = chosen.coordinates;
  }

  let runningHour = startHour;
  let prevCoords = cityCenter;

  return sequenced.map((spot, idx) => {
    const useIndoorSwap =
      weatherMode !== 'clear' && spot.isOutdoor && Boolean(spot.indoorAlternativeTitle);
    const effectiveTitle = useIndoorSwap
      ? spot.indoorAlternativeTitle!
      : spot.title;
    const effectiveCoords =
      useIndoorSwap && spot.indoorAlternativeCoords
        ? spot.indoorAlternativeCoords
        : spot.coordinates;

    const distKm = idx === 0 ? 0.6 : haversineKm(prevCoords, effectiveCoords);
    const transitMins = idx === 0 ? 10 : Math.min(40, Math.max(8, Math.round(distKm * 3.8 + 6)));

    if (idx > 0) {
      runningHour += transitMins / 60;
    }
    if (runningHour < spot.openHour) {
      runningHour = spot.openHour;
    }

    const startDec = runningHour;
    const endDec = startDec + spot.durationMins / 60;
    runningHour = endDec;
    prevCoords = effectiveCoords;

    return {
      id: spot.id,
      title: effectiveTitle,
      categoryLabel: useIndoorSwap ? 'Weather-Safe Indoor Swap' : spot.categoryLabel,
      interest: spot.interest,
      startHourDecimal: startDec,
      endHourDecimal: endDec,
      durationMins: spot.durationMins,
      transitMinsFromPrev: transitMins,
      distanceKmFromPrev: Number(distKm.toFixed(1)),
      openWindowLabel: `${formatHourDecimal(spot.openHour)}–${formatHourDecimal(spot.closeHour)}`,
      isOutdoor: useIndoorSwap ? false : spot.isOutdoor,
      weatherAdjustedTo: useIndoorSwap
        ? weatherMode === 'rain'
          ? 'Swapped indoors for rain'
          : 'Swapped to cooled/shaded hall for heat'
        : undefined,
      skipTheLineTip: spot.skipTheLineTip,
      coordinates: effectiveCoords,
    };
  });
}

function sanitizeAiResponse(raw: unknown): AiGeneratedItineraryResponse {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<AiGeneratedItineraryResponse>;
  if (!Array.isArray(obj.days) || obj.days.length === 0) {
    throw new Error('AI response is missing structured itinerary days.');
  }
  const cleanDays: AiGeneratedDay[] = obj.days.map((d, dIdx) => {
    const dayObj = (d && typeof d === 'object' ? d : {}) as Partial<AiGeneratedDay>;
    const stopsList = Array.isArray(dayObj.stops) ? dayObj.stops : [];
    return {
      dayNumber: Number(dayObj.dayNumber) || dIdx + 1,
      theme: String(dayObj.theme || `Day ${dIdx + 1} Highlights`),
      neighborhoodCluster: String(dayObj.neighborhoodCluster || 'Central Cluster'),
      stops: stopsList.map((st, sIdx) => {
        const stopObj = (st && typeof st === 'object' ? st : {}) as Partial<AiGeneratedDayStop>;
        return {
          timeWindow: String(stopObj.timeWindow || `Stop ${sIdx + 1}`),
          title: String(stopObj.title || 'Local Highlight'),
          category: String(stopObj.category || 'Attraction'),
          estimatedCostUsd: Number.isFinite(Number(stopObj.estimatedCostUsd))
            ? Number(stopObj.estimatedCostUsd)
            : 0,
          transitNote: String(stopObj.transitNote || 'Walk or local transit'),
          inclusiveNote: String(stopObj.inclusiveNote || 'Standard access'),
          rainAlternative: String(stopObj.rainAlternative || 'Covered nearby venue'),
        };
      }),
    };
  });

  return {
    planHeadline: String(obj.planHeadline || 'Smart Clustered Travel Itinerary'),
    moodSummary: String(obj.moodSummary || 'Balanced route pacing with nearby neighborhood clustering.'),
    estimatedTotalCostUsd: Number.isFinite(Number(obj.estimatedTotalCostUsd))
      ? Number(obj.estimatedTotalCostUsd)
      : undefined,
    days: cleanDays,
  };
}

interface SmartItineraryBuilderProps {
  selectedCityId: string;
  initialWeatherMode?: 'clear' | 'rain' | 'heat';
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
  onSaveToTripPlans?: (plan: {
    cityId: string;
    destinationName: string;
    primaryIntent: TripIntentType;
    intendedActions: string;
    travelDate: string;
  }) => Promise<void>;
}

export function SmartItineraryBuilder({
  selectedCityId,
  initialWeatherMode,
  onDirectionsTo,
  onSaveToTripPlans,
}: SmartItineraryBuilderProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [dateIso, setDateIso] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [startHour, setStartHour] = useState<number>(9);
  const [pace, setPace] = useState<'relaxed' | 'balanced' | 'packed'>('balanced');
  const [interests, setInterests] = useState<SmartItineraryInterest[]>([
    'history',
    'food',
    'art',
  ]);
  const [weatherMode, setWeatherMode] = useState<'clear' | 'rain' | 'heat'>(
    initialWeatherMode || 'clear'
  );
  const [stops, setStops] = useState<ScheduledItineraryStop[]>([]);
  const [calendarNotice, setCalendarNotice] = useState<string | null>(null);

  // Gemini Multi-Day AI + Mood + Inclusive Planner State
  const [daysCount, setDaysCount] = useState<number>(2);
  const [travellersCount, setTravellersCount] = useState<number>(2);
  const [budgetTier, setBudgetTier] = useState<'budget' | 'balanced' | 'luxury'>('balanced');
  const [targetBudgetUsd, setTargetBudgetUsd] = useState<string>('450');
  const [accommodationType, setAccommodationType] = useState<string>(ACCOMMODATION_OPTIONS[0]);
  const [groupType, setGroupType] = useState<'solo' | 'couple' | 'family_kids' | 'senior_group'>('couple');
  const [moodPrompt, setMoodPrompt] = useState<string>('Balanced pacing, nearby neighborhoods');
  const [inclusiveNeeds, setInclusiveNeeds] = useState<InclusiveFilterKey[]>([]);
  const [aiPlan, setAiPlan] = useState<AiGeneratedItineraryResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStreamStage, setAiStreamStage] = useState<string | null>(null);
  const [aiStreamChars, setAiStreamChars] = useState<number>(0);
  const [aiError, setAiError] = useState<{
    message: string;
    isParseError?: boolean;
  } | null>(null);
  const [rebuildingDay, setRebuildingDay] = useState<number | null>(null);
  const [savingToTrips, setSavingToTrips] = useState(false);
  const [savedToTripsOk, setSavedToTripsOk] = useState(false);
  const [saveTripsError, setSaveTripsError] = useState<string | null>(null);

  // Inline stop editor for AI plan
  const [addingStopDay, setAddingStopDay] = useState<number | null>(null);
  const [newStopTitle, setNewStopTitle] = useState('');
  const [newStopWindow, setNewStopWindow] = useState('15:30 - 17:00');
  const [newStopCost, setNewStopCost] = useState('25');

  const streamAbortRef = useRef<AbortController | null>(null);

  const persistAiPlan = (plan: AiGeneratedItineraryResponse) => {
    setAiPlan(plan);
    setSavedToTripsOk(false);
    try {
      localStorage.setItem(
        `${AI_ITINERARY_CONTEXT_KEY}_${selectedCityId}`,
        JSON.stringify(plan)
      );
    } catch {
      // Ignore storage error
    }
  };

  const persistOfflineStops = (
    built: ScheduledItineraryStop[],
    nextWeather: 'clear' | 'rain' | 'heat'
  ) => {
    try {
      const raw = localStorage.getItem(SMART_ITINERARY_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : {};
      const map: Record<string, SavedSmartItinerary> =
        parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Record<string, SavedSmartItinerary>)
          : {};
      map[selectedCityId] = {
        id: `it_${selectedCityId}`,
        cityId: selectedCityId,
        cityName: activeCity.city,
        dateIso,
        startHour,
        pace,
        interests,
        weatherMode: nextWeather,
        stops: built,
        updatedAtMs: Date.now(),
      };
      localStorage.setItem(SMART_ITINERARY_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage error
    }
  };

  const generatePlan = (nextWeather = weatherMode) => {
    const built = sequenceItineraryStops(
      selectedCityId,
      interests,
      pace,
      startHour,
      nextWeather
    );
    setStops(built);
    persistOfflineStops(built, nextWeather);
  };

  useEffect(() => {
    if (initialWeatherMode) {
      setWeatherMode(initialWeatherMode);
      generatePlan(initialWeatherMode);
      return;
    }
    try {
      const raw = localStorage.getItem(SMART_ITINERARY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, SavedSmartItinerary>;
        const existing =
          parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? parsed[selectedCityId]
            : undefined;
        if (existing && existing.stops?.length > 0) {
          setStops(existing.stops);
          setWeatherMode(existing.weatherMode);
          setPace(existing.pace);
          setStartHour(existing.startHour);
          if (existing.dateIso) setDateIso(existing.dateIso);
          return;
        }
      }
    } catch {
      // Fall through to build fresh
    }
    const fresh = sequenceItineraryStops(
      selectedCityId,
      interests,
      pace,
      startHour,
      weatherMode
    );
    setStops(fresh);
  }, [selectedCityId, initialWeatherMode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`${AI_ITINERARY_CONTEXT_KEY}_${selectedCityId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        setAiPlan(sanitizeAiResponse(parsed));
      } else {
        setAiPlan(null);
      }
    } catch {
      setAiPlan(null);
    }
    setAiError(null);
    setAiStreamStage(null);
    setSavedToTripsOk(false);
    return () => {
      streamAbortRef.current?.abort();
    };
  }, [selectedCityId]);

  const toggleInterest = (id: SmartItineraryInterest) => {
    setInterests((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id]
    );
  };

  const toggleInclusiveNeed = (key: InclusiveFilterKey) => {
    setInclusiveNeeds((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const moveStop = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= stops.length) return;
    const copy = [...stops];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);

    let cursor = startHour;
    const recalculated = copy.map((stop, idx) => {
      if (idx > 0) cursor += stop.transitMinsFromPrev / 60;
      const startDec = cursor;
      const endDec = startDec + stop.durationMins / 60;
      cursor = endDec;
      return { ...stop, startHourDecimal: startDec, endHourDecimal: endDec };
    });
    setStops(recalculated);
    persistOfflineStops(recalculated, weatherMode);
  };

  const buildOfflineFallbackAiPlan = (opts?: {
    rainOrClosedMode?: boolean;
    rebuildDayNumber?: number;
  }): AiGeneratedItineraryResponse => {
    const mode = opts?.rainOrClosedMode ? 'rain' : weatherMode;
    const curatedDays: AiGeneratedDay[] = Array.from({ length: daysCount }, (_, i) => {
      const dayNumber = i + 1;
      const dayStops = sequenceItineraryStops(
        selectedCityId,
        interests,
        pace,
        Math.min(11, startHour + (i % 2)),
        mode
      );
      return {
        dayNumber,
        theme:
          dayNumber === 1
            ? `${activeCity.city} Signature Highlights`
            : `${activeCity.city} Cultural & Local Discovery`,
        neighborhoodCluster: activeCity.region,
        stops: dayStops.map((s) => ({
          timeWindow: `${formatHourDecimal(s.startHourDecimal)} – ${formatHourDecimal(s.endHourDecimal)}`,
          title: s.title,
          category: s.categoryLabel,
          estimatedCostUsd: budgetTier === 'budget' ? 12 : budgetTier === 'luxury' ? 65 : 28,
          transitNote: `${s.transitMinsFromPrev} min (${s.distanceKmFromPrev} km)`,
          inclusiveNote:
            inclusiveNeeds.length > 0
              ? `Filtered for ${inclusiveNeeds.map((k) => INCLUSIVE_FILTER_LABELS[k]).join(', ')}`
              : 'Offline curated schedule',
          rainAlternative: s.weatherAdjustedTo || s.skipTheLineTip,
        })),
      };
    });

    return {
      planHeadline: `${daysCount}-Day Curated ${activeCity.city} Plan (${accommodationType})`,
      moodSummary: `Built from verified offline ${activeCity.city} venue catalog for ${travellersCount} traveler(s).`,
      days: curatedDays,
    };
  };

  const applyCompletedAiPlan = (
    validatedPlan: AiGeneratedItineraryResponse,
    opts?: { rainOrClosedMode?: boolean; rebuildDayNumber?: number }
  ) => {
    if (opts?.rebuildDayNumber && aiPlan) {
      const replacement =
        validatedPlan.days.find((d) => d.dayNumber === opts.rebuildDayNumber) ||
        validatedPlan.days[0];
      if (replacement) {
        const merged: AiGeneratedItineraryResponse = {
          ...aiPlan,
          moodSummary: opts.rainOrClosedMode
            ? `Day ${opts.rebuildDayNumber} rebuilt for Rain / Indoor Closure backup.`
            : aiPlan.moodSummary,
          days: aiPlan.days.map((d) =>
            d.dayNumber === opts.rebuildDayNumber
              ? { ...replacement, dayNumber: opts.rebuildDayNumber }
              : d
          ),
        };
        persistAiPlan(merged);
        return;
      }
    }
    persistAiPlan(validatedPlan);
  };

  const handleGenerateGeminiItinerary = async (opts?: {
    rainOrClosedMode?: boolean;
    rebuildDayNumber?: number;
  }) => {
    streamAbortRef.current?.abort();
    const controller = new AbortController();
    streamAbortRef.current = controller;

    setAiError(null);
    setAiStreamChars(0);
    setAiStreamStage('Connecting to Google AI Studio itinerary stream...');
    if (opts?.rebuildDayNumber) {
      setRebuildingDay(opts.rebuildDayNumber);
    } else {
      setAiLoading(true);
    }

    const requestBody = {
      city: activeCity.city,
      country: activeCity.country,
      daysCount,
      travellersCount,
      budgetTier,
      targetBudgetUsd: Number(targetBudgetUsd) > 0 ? Number(targetBudgetUsd) : undefined,
      accommodationType,
      groupType,
      moodPrompt,
      interests,
      accessibilityNeeds: inclusiveNeeds.map((k) => INCLUSIVE_FILTER_LABELS[k]),
      rainOrClosedMode: Boolean(opts?.rainOrClosedMode),
      rebuildDayNumber: opts?.rebuildDayNumber,
    };

    try {
      const resp = await fetch('/api/ai/itinerary/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      const contentType = resp.headers.get('content-type') || '';

      if (!resp.ok) {
        const errParsed = await safeParseResponseJson<{ error?: string; parseError?: boolean }>(resp);
        setAiError({
          message: errParsed.error || `AI itinerary service error (HTTP ${resp.status}).`,
          isParseError: Boolean(errParsed.isJsonParseError || errParsed.data?.parseError),
        });
        return;
      }

      if (contentType.includes('text/event-stream') && resp.body) {
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let receivedPlan: AiGeneratedItineraryResponse | null = null;
        let streamJsonErrorCount = 0;
        let lastJsonParseError = '';

        const consumeFrame = (evt: string) => {
          const lines = evt.split(/\r?\n/);
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const rawData = line.slice(5);
            const parsedEvt = parseSseDataPayload<{
              stage?: string;
              charsReceived?: number;
              done?: boolean;
              itinerary?: unknown;
              error?: string;
              parseError?: boolean;
            }>(rawData);

            if (parsedEvt.doneMarker) continue;

            if (parsedEvt.parseError) {
              streamJsonErrorCount += 1;
              lastJsonParseError = parsedEvt.parseError;
              continue;
            }

            const payload = parsedEvt.payload;
            if (!payload) continue;

            if (payload.error) {
              const err = new Error(payload.error) as Error & { isParseError?: boolean };
              err.isParseError = Boolean(payload.parseError);
              throw err;
            }

            if (payload.stage === 'streaming') {
              setAiStreamStage('Streaming clustered AI stops...');
              if (typeof payload.charsReceived === 'number') {
                setAiStreamChars(payload.charsReceived);
              }
            }

            if (payload.done && payload.itinerary) {
              try {
                receivedPlan = sanitizeAiResponse(payload.itinerary);
              } catch (schemaErr) {
                const err = new Error(
                  schemaErr instanceof Error
                    ? schemaErr.message
                    : 'Streamed itinerary JSON had invalid shape.'
                ) as Error & { isParseError?: boolean };
                err.isParseError = true;
                throw err;
              }
            }
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split(/\r?\n\r?\n/);
          buffer = events.pop() || '';
          for (const evt of events) {
            consumeFrame(evt);
          }
        }

        if (buffer.trim()) {
          consumeFrame(buffer);
        }

        if (receivedPlan) {
          applyCompletedAiPlan(receivedPlan, opts);
          return;
        }

        throw Object.assign(
          new Error(
            lastJsonParseError ||
              (streamJsonErrorCount > 0
                ? 'AI stream produced corrupted JSON frames and could not be assembled.'
                : 'AI stream ended before completing itinerary JSON output.')
          ),
          { isParseError: true }
        );
      }

      // Standard JSON fallback if proxy buffered response as application/json
      const fallbackRes = await safeParseResponseJson<AiGeneratedItineraryResponse & { parseError?: boolean }>(resp);
      if (!fallbackRes.ok || !fallbackRes.data) {
        setAiError({
          message: fallbackRes.error || 'Unable to parse AI itinerary response.',
          isParseError: Boolean(fallbackRes.isJsonParseError || fallbackRes.data?.parseError),
        });
        return;
      }
      const cleanPlan = sanitizeAiResponse(fallbackRes.data);
      applyCompletedAiPlan(cleanPlan, opts);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const typedErr = err as Error & { isParseError?: boolean };
      setAiError({
        message:
          typedErr instanceof Error
            ? typedErr.message
            : 'Unable to reach Gemini AI itinerary planner.',
        isParseError: Boolean(typedErr.isParseError),
      });
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
      setAiLoading(false);
      setAiStreamStage(null);
      setRebuildingDay(null);
    }
  };

  const handleUseCuratedBackup = (opts?: { rainOrClosedMode?: boolean }) => {
    const backup = buildOfflineFallbackAiPlan(opts);
    persistAiPlan(backup);
    setAiError(null);
  };

  const handleRemoveAiStop = (dayNumber: number, stopIdx: number) => {
    if (!aiPlan) return;
    const nextDays = aiPlan.days.map((d) =>
      d.dayNumber === dayNumber
        ? { ...d, stops: d.stops.filter((_, idx) => idx !== stopIdx) }
        : d
    );
    persistAiPlan({ ...aiPlan, days: nextDays });
  };

  const handleMoveAiStop = (dayNumber: number, stopIdx: number, delta: -1 | 1) => {
    if (!aiPlan) return;
    const nextDays = aiPlan.days.map((d) => {
      if (d.dayNumber !== dayNumber) return d;
      const target = stopIdx + delta;
      if (target < 0 || target >= d.stops.length) return d;
      const copy = [...d.stops];
      const [moved] = copy.splice(stopIdx, 1);
      copy.splice(target, 0, moved);
      return { ...d, stops: copy };
    });
    persistAiPlan({ ...aiPlan, days: nextDays });
  };

  const handleAddCustomAiStop = (dayNumber: number) => {
    if (!aiPlan || !newStopTitle.trim()) return;
    const customStop: AiGeneratedDayStop = {
      timeWindow: newStopWindow.trim() || '15:30 - 17:00',
      title: newStopTitle.trim(),
      category: 'Custom Stop',
      estimatedCostUsd: Math.max(0, Number(newStopCost) || 0),
      transitNote: 'Custom added by traveler',
      inclusiveNote: 'Editable schedule item',
      rainAlternative: 'Flexible indoor venue nearby',
    };
    const nextDays = aiPlan.days.map((d) =>
      d.dayNumber === dayNumber ? { ...d, stops: [...d.stops, customStop] } : d
    );
    persistAiPlan({ ...aiPlan, days: nextDays });
    setNewStopTitle('');
    setAddingStopDay(null);
  };

  const handleSaveAiPlanToMyTrips = async () => {
    if (!aiPlan || !onSaveToTripPlans || savingToTrips) return;
    setSavingToTrips(true);
    setSaveTripsError(null);
    try {
      const topStops = aiPlan.days
        .flatMap((d) => d.stops.slice(0, 2).map((s) => `Day ${d.dayNumber}: ${s.title}`))
        .slice(0, 5)
        .join(' · ');
      await onSaveToTripPlans({
        cityId: selectedCityId,
        destinationName: `${aiPlan.planHeadline.slice(0, 120)}`,
        primaryIntent: 'sightseeing',
        intendedActions: `${aiPlan.days.length}d · ${travellersCount} travelers · ${accommodationType} — ${topStops}`.slice(
          0,
          380
        ),
        travelDate: dateIso,
      });
      setSavedToTripsOk(true);
    } catch (err) {
      setSaveTripsError(
        err instanceof Error ? err.message : 'Unable to save plan to My Trips right now.'
      );
    } finally {
      setSavingToTrips(false);
    }
  };

  const aiTotalEstimatedCost = useMemo(() => {
    if (!aiPlan) return 0;
    const sum = aiPlan.days.reduce(
      (acc, d) => acc + (d.stops || []).reduce((sAcc, st) => sAcc + Number(st.estimatedCostUsd || 0), 0),
      0
    );
    return sum > 0 ? sum : Number(aiPlan.estimatedTotalCostUsd || 0);
  }, [aiPlan]);

  const totalHours = useMemo(() => {
    if (stops.length === 0) return '0.0';
    return (
      stops[stops.length - 1].endHourDecimal - stops[0].startHourDecimal
    ).toFixed(1);
  }, [stops]);

  const totalDistanceKm = useMemo(() => {
    return stops.reduce((acc, s) => acc + Number(s.distanceKmFromPrev || 0), 0).toFixed(1);
  }, [stops]);

  const handleDownloadIcs = () => {
    if (stops.length === 0) return;
    const ymd = dateIso.replace(/-/g, '');
    const toIcsTime = (dec: number) => {
      const h = String(Math.floor(dec) % 24).padStart(2, '0');
      const m = String(Math.round((dec - Math.floor(dec)) * 60) % 60).padStart(2, '0');
      return `${ymd}T${h}${m}00`;
    };

    const events = stops
      .map(
        (stop, idx) => [
          'BEGIN:VEVENT',
          `UID:vg-${selectedCityId}-${stop.id}-${idx}@naviaglobal.app`,
          `DTSTART:${toIcsTime(stop.startHourDecimal)}`,
          `DTEND:${toIcsTime(stop.endHourDecimal)}`,
          `SUMMARY:${stop.title} (${activeCity.city})`,
          `LOCATION:${activeCity.city} · ${stop.coordinates.lat.toFixed(4)},${stop.coordinates.lng.toFixed(4)}`,
          `DESCRIPTION:${stop.categoryLabel} | Hours: ${stop.openWindowLabel} | Tip: ${stop.skipTheLineTip}`,
          'END:VEVENT',
        ].join('\r\n')
      )
      .join('\r\n');

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//NaviaGlobal//Smart Itinerary Builder//EN',
      events,
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NaviaGlobal-${activeCity.city}-${dateIso}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setCalendarNotice(
      `Exported ${stops.length} sequenced stops for Apple, Outlook & Google Calendar (.ics).`
    );
  };

  const googleCalFirstStopUrl = useMemo(() => {
    const first = stops[0];
    if (!first) return '#';
    const ymd = dateIso.replace(/-/g, '');
    const fmt = (dec: number) =>
      `${ymd}T${String(Math.floor(dec) % 24).padStart(2, '0')}${String(
        Math.round((dec - Math.floor(dec)) * 60) % 60
      ).padStart(2, '0')}00`;
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: `${activeCity.city} Smart Route: ${stops.map((s) => s.title).join(' -> ')}`,
      dates: `${fmt(first.startHourDecimal)}/${fmt(stops[stops.length - 1].endHourDecimal)}`,
      details: stops
        .map(
          (s) =>
            `${formatHourDecimal(s.startHourDecimal)}: ${s.title} (${s.skipTheLineTip})`
        )
        .join('\n'),
      location: `${activeCity.city}, ${activeCity.country}`,
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }, [stops, dateIso, activeCity]);

  return (
    <div className="space-y-5">
      {/* Gemini Multi-Day AI + Mood & Accessibility Itinerary Engine */}
      <section className="p-5 rounded-xl border border-teal-500/30 dark:border-teal-500/25 bg-gradient-to-br from-slate-50 via-white to-teal-50/40 dark:from-[#0B1D3A]/70 dark:via-slate-950 dark:to-slate-950 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 dark:text-teal-400">
                <Sparkles className="w-4 h-4" />
                <span>AI Smart Trip Generator (Streaming SSE)</span>
              </span>
              {aiPlan && <OfflineBadge label="AI Plan Cached Offline" compact />}
            </div>
            <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white mt-0.5">
              AI-Clustered Route Planner · {activeCity.city}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Streams nearby neighborhood clusters honoring budget, traveller count, stay style, mood, weather, and accessibility needs.
            </p>
          </div>

          <button
            type="button"
            disabled={aiLoading}
            onClick={() => void handleGenerateGeminiItinerary()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>{aiLoading ? 'Streaming AI Plan...' : 'Generate Multi-Day AI Plan'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Trip Length</span>
            <select
              value={daysCount}
              onChange={(e) => setDaysCount(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-950 dark:text-white"
            >
              <option value={1}>1 Day Express</option>
              <option value={2}>2 Days Weekend</option>
              <option value={3}>3 Days City Deep-Dive</option>
              <option value={4}>4 Days Explorer</option>
              <option value={5}>5 Days Full Immersion</option>
              <option value={7}>7 Days Grand Tour</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Travellers</span>
            </span>
            <select
              value={travellersCount}
              onChange={(e) => setTravellersCount(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-950 dark:text-white"
            >
              <option value={1}>1 Traveller (Solo)</option>
              <option value={2}>2 Travellers (Duo)</option>
              <option value={4}>4 Travellers (Small Group)</option>
              <option value={6}>6+ Travellers (Family / Team)</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Accommodation Style</span>
            <select
              value={accommodationType}
              onChange={(e) => setAccommodationType(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-950 dark:text-white"
            >
              {ACCOMMODATION_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Budget Tier &amp; Target ($)</span>
            <div className="flex gap-1.5">
              <select
                value={budgetTier}
                onChange={(e) => setBudgetTier(e.target.value as 'budget' | 'balanced' | 'luxury')}
                className="flex-1 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-950 dark:text-white"
              >
                <option value="budget">Shoestring</option>
                <option value="balanced">Balanced</option>
                <option value="luxury">Luxury VIP</option>
              </select>
              <input
                type="number"
                min={50}
                max={50000}
                value={targetBudgetUsd}
                onChange={(e) => setTargetBudgetUsd(e.target.value)}
                aria-label="Target trip budget USD"
                className="w-24 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-950 dark:text-white font-mono"
              />
            </div>
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Group Profile</span>
            <select
              value={groupType}
              onChange={(e) =>
                setGroupType(e.target.value as 'solo' | 'couple' | 'family_kids' | 'senior_group')
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-950 dark:text-white"
            >
              <option value="solo">Solo Explorer</option>
              <option value="couple">Couple / Duo</option>
              <option value="family_kids">Traveling with Kids</option>
              <option value="senior_group">Senior-Friendly Pace</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Current Mood / Filter</span>
            <input
              type="text"
              value={moodPrompt}
              onChange={(e) => setMoodPrompt(e.target.value)}
              placeholder="e.g. Rainy afternoon, hidden street food..."
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-950 dark:text-white"
            />
          </label>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              Quick Moods:
            </span>
            {MOOD_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setMoodPrompt(preset)}
                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-300 hover:border-teal-500 transition cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
              Inclusive &amp; Dietary Filters:
            </span>
            {(Object.keys(INCLUSIVE_FILTER_LABELS) as InclusiveFilterKey[]).map((key) => {
              const active = inclusiveNeeds.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleInclusiveNeed(key)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? 'border-teal-600 bg-teal-600 text-white'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {INCLUSIVE_FILTER_LABELS[key]}
                </button>
              );
            })}
          </div>
        </div>

        {aiStreamStage && (
          <div className="p-3 rounded-lg border border-teal-300 dark:border-teal-500/40 bg-teal-50/70 dark:bg-teal-950/30 flex items-center justify-between gap-2 text-xs text-teal-900 dark:text-teal-200">
            <div className="flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-teal-600 dark:text-teal-400" />
              <span className="font-medium">{aiStreamStage}</span>
            </div>
            {aiStreamChars > 0 && (
              <span className="font-mono text-[11px] tabular-nums">
                {aiStreamChars} chars streamed
              </span>
            )}
          </div>
        )}

        {aiError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl border border-rose-400/50 bg-rose-50 dark:bg-rose-950/35 text-xs text-rose-800 dark:text-rose-200 space-y-2.5"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold">
                  {aiError.isParseError
                    ? 'AI Itinerary JSON Parsing Fallback Triggered'
                    : 'AI Itinerary Service Unavailable'}
                </div>
                <p>{aiError.message}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleGenerateGeminiItinerary()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry AI Stream</span>
              </button>
              <button
                type="button"
                onClick={() => handleUseCuratedBackup()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold hover:border-teal-500 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Use Verified Offline Curated Route</span>
              </button>
            </div>
          </div>
        )}

        {aiPlan && (
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                  {aiPlan.planHeadline}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {aiPlan.moodSummary} ·{' '}
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-300">
                    Est. Trip Activities: ${aiTotalEstimatedCost.toFixed(0)} USD
                  </span>
                </p>
              </div>

              {onSaveToTripPlans && (
                <button
                  type="button"
                  disabled={savingToTrips || savedToTripsOk}
                  onClick={() => void handleSaveAiPlanToMyTrips()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-65 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  {savedToTripsOk ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Saved to My Trips</span>
                    </>
                  ) : (
                    <>
                      <BookmarkCheck className="w-3.5 h-3.5" />
                      <span>{savingToTrips ? 'Saving...' : 'Save to My Trips'}</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {saveTripsError && (
              <div className="p-2.5 rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
                {saveTripsError}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {aiPlan.days.map((day) => (
                <div
                  key={day.dayNumber}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/75 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <span className="text-[11px] font-mono font-bold text-orange-600 dark:text-orange-400">
                        DAY {day.dayNumber} · {day.neighborhoodCluster}
                      </span>
                      <h5 className="text-xs font-bold text-slate-950 dark:text-white">
                        {day.theme}
                      </h5>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setAddingStopDay((prev) =>
                            prev === day.dayNumber ? null : day.dayNumber
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-500 cursor-pointer"
                      >
                        <Plus className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                        <span>Add Stop</span>
                      </button>
                      <button
                        type="button"
                        disabled={rebuildingDay === day.dayNumber}
                        onClick={() =>
                          void handleGenerateGeminiItinerary({
                            rainOrClosedMode: true,
                            rebuildDayNumber: day.dayNumber,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-sky-500/40 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-[11px] font-semibold hover:bg-sky-100 transition cursor-pointer whitespace-nowrap"
                      >
                        <Umbrella className="w-3 h-3" />
                        <span>
                          {rebuildingDay === day.dayNumber
                            ? 'Rebuilding...'
                            : "Rain / Closed Swap"}
                        </span>
                      </button>
                    </div>
                  </div>

                  {addingStopDay === day.dayNumber && (
                    <div className="p-2.5 rounded-lg border border-teal-400/40 bg-teal-50/40 dark:bg-teal-950/20 space-y-2 text-xs">
                      <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                        <Edit3 className="w-3 h-3 text-teal-600" />
                        <span>Insert Custom Activity (Day {day.dayNumber})</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={newStopTitle}
                          onChange={(e) => setNewStopTitle(e.target.value)}
                          placeholder="Place or activity name"
                          className="sm:col-span-2 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                        <input
                          type="number"
                          min={0}
                          value={newStopCost}
                          onChange={(e) => setNewStopCost(e.target.value)}
                          placeholder="Cost $"
                          className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newStopWindow}
                          onChange={(e) => setNewStopWindow(e.target.value)}
                          placeholder="15:30 - 17:00"
                          className="flex-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddCustomAiStop(day.dayNumber)}
                          className="px-3 py-1.5 rounded bg-teal-600 text-white font-semibold cursor-pointer"
                        >
                          Insert
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    {day.stops?.map((st, sIdx) => (
                      <div
                        key={`${day.dayNumber}-${sIdx}`}
                        className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                          <span className="text-orange-600 dark:text-orange-400 font-bold">
                            {st.timeWindow}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-teal-700 dark:text-teal-300 font-semibold">
                              Est. ${Number(st.estimatedCostUsd || 0).toFixed(0)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleMoveAiStop(day.dayNumber, sIdx, -1)}
                              disabled={sIdx === 0}
                              aria-label="Move AI stop earlier"
                              className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveAiStop(day.dayNumber, sIdx, 1)}
                              disabled={sIdx === (day.stops?.length || 1) - 1}
                              aria-label="Move AI stop later"
                              className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveAiStop(day.dayNumber, sIdx)}
                              aria-label="Remove stop from day"
                              className="p-0.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <div className="font-bold text-slate-950 dark:text-white">
                          {st.title}{' '}
                          <span className="font-normal text-slate-500">· {st.category}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          {st.transitNote} · {st.inclusiveNote}
                        </p>
                        {st.rainAlternative && (
                          <p className="text-[11px] text-sky-700 dark:text-sky-400">
                            Rain Backup: {st.rainAlternative}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Offline Auto-Sequenced Timeline Builder */}
      <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/90 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                Auto-Sequenced Route · Opening Hours &amp; Shortest Distance Synced
              </p>
              <OfflineBadge label="Available Offline" compact />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white flex items-center gap-2 mt-0.5">
              <Clock className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <span>Instant Offline Schedule · {activeCity.city}</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Sequences attractions by venue opening hours, inter-stop travel distance ({totalDistanceKm} km), weather shelter, and your interests — works with zero mobile signal.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => generatePlan(weatherMode)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Optimize Route</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-500 text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Sync Calendar (.ics)</span>
            </button>
            <a
              href={sanitizeHttpUrl(googleCalFirstStopUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:border-orange-400 whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-orange-500" />
              <span>Google Calendar</span>
              <ExternalLink className="w-3 h-3 opacity-60" />
            </a>
          </div>
        </div>

        {/* Builder Parameters */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
          <label className="block space-y-1">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Trip Date
            </span>
            <input
              type="date"
              value={dateIso}
              onChange={(e) => setDateIso(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-950 dark:text-white font-mono"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Start Time
            </span>
            <select
              value={startHour}
              onChange={(e) => setStartHour(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-950 dark:text-white font-mono"
            >
              <option value={8}>08:00 (Early Beat-Queues)</option>
              <option value={9}>09:00 (Standard Morning)</option>
              <option value={10}>10:00 (Relaxed Start)</option>
              <option value={12}>12:00 (Midday Loop)</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Daily Pace
            </span>
            <select
              value={pace}
              onChange={(e) =>
                setPace(e.target.value as 'relaxed' | 'balanced' | 'packed')
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-950 dark:text-white"
            >
              <option value="relaxed">Relaxed (3 stops)</option>
              <option value="balanced">Balanced (4 stops)</option>
              <option value="packed">Packed (5 stops)</option>
            </select>
          </label>

          <div className="space-y-1">
            <span className="block font-semibold text-slate-600 dark:text-slate-300">
              Weather Rescheduling Mode
            </span>
            <div className="flex gap-1">
              {(
                [
                  { id: 'clear', label: 'Clear', icon: Sun },
                  { id: 'rain', label: 'Rain', icon: CloudRain },
                  { id: 'heat', label: 'Heat', icon: Sun },
                ] as const
              ).map((w) => {
                const Icon = w.icon;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      setWeatherMode(w.id);
                      generatePlan(w.id);
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-1 py-2 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                      weatherMode === w.id
                        ? 'border-teal-500 bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{w.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 mr-1">
            Interests:
          </span>
          {INTEREST_OPTIONS.map((opt) => {
            const active = interests.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleInterest(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-orange-500 bg-orange-600 text-white'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {calendarNotice && (
          <div className="p-3 rounded-lg border border-teal-400/40 bg-teal-50 dark:bg-teal-950/30 text-xs text-teal-800 dark:text-teal-200">
            {calendarNotice}
          </div>
        )}
      </section>

      {/* Sequenced Timeline Output */}
      <section className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/90 space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-3">
          <span className="font-semibold text-slate-950 dark:text-white text-sm">
            Sequenced Day Schedule ({stops.length} stops · {totalHours} hrs · {totalDistanceKm} km)
          </span>
          <OfflineBadge label="Available Offline" compact />
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {stops.map((stop, idx) => (
            <div
              key={`${stop.id}_${idx}`}
              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-orange-600 dark:text-orange-400 tabular-nums">
                  <span className="font-bold">
                    {formatHourDecimal(stop.startHourDecimal)} –{' '}
                    {formatHourDecimal(stop.endHourDecimal)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {stop.transitMinsFromPrev} min transit ({stop.distanceKmFromPrev} km)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Hours {stop.openWindowLabel}
                  </span>
                </div>

                <h4 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                  0{idx + 1}. {stop.title}
                </h4>

                <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-2">
                  <span>{stop.categoryLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{stop.skipTheLineTip}</span>
                  {stop.weatherAdjustedTo && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-sky-700 dark:text-sky-400">
                        {stop.weatherAdjustedTo}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveStop(idx, -1)}
                  aria-label="Move stop earlier"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === stops.length - 1}
                  onClick={() => moveStop(idx, 1)}
                  aria-label="Move stop later"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-35 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onDirectionsTo(stop.title, stop.coordinates)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#0B1D3A] dark:bg-orange-600 hover:bg-slate-800 dark:hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Route</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
