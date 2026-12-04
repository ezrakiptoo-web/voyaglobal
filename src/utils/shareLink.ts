import { GLOBAL_CITIES } from '../data/globalData';
import type {
  BookingRecord,
  TripIntentType,
  TripPlanRecord,
  VisitedPlaceRecord,
} from '../types';
import {
  parseValidatedQueryParams,
  SharedTripBundleSchema,
} from './securityValidation';

export interface SharedItineraryItem {
  destinationName: string;
  primaryIntent: TripIntentType;
  intendedActions: string;
  travelDate: string;
}

export interface SharedSavedPlaceItem {
  placeName: string;
  category: string;
  city: string;
  country: string;
  rating?: number;
}

export interface SharedRouteTarget {
  label: string;
  lat: number;
  lng: number;
}

export interface SharedTripBundle {
  v: 1;
  tab: 'explore' | 'maps';
  cityId: string;
  itinerary: SharedItineraryItem[];
  aiHeadline?: string;
  itineraryStops?: string[];
  savedPlaces: SharedSavedPlaceItem[];
  route?: SharedRouteTarget;
  sharedAtIso: string;
}

const VALID_INTENTS: ReadonlyArray<TripIntentType> = [
  'stays',
  'mobility',
  'flights',
  'sightseeing',
  'education',
  'community',
  'business',
];

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): string {
  const padded =
    encoded.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((encoded.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function readCachedCityItinerary(cityId: string): {
  aiHeadline?: string;
  stops: string[];
} {
  if (typeof window === 'undefined') return { stops: [] };
  const stops: string[] = [];
  let aiHeadline: string | undefined;

  try {
    const aiRaw = localStorage.getItem(`vg_active_ai_itinerary_v1_${cityId}`);
    if (aiRaw) {
      const parsed = JSON.parse(aiRaw) as {
        planHeadline?: string;
        days?: Array<{ stops?: Array<{ title?: string }> }>;
      };
      if (typeof parsed.planHeadline === 'string' && parsed.planHeadline.trim()) {
        aiHeadline = parsed.planHeadline.trim().slice(0, 120);
      }
      if (Array.isArray(parsed.days)) {
        for (const day of parsed.days) {
          for (const st of day.stops || []) {
            if (typeof st.title === 'string' && st.title.trim() && stops.length < 6) {
              stops.push(st.title.trim().slice(0, 80));
            }
          }
        }
      }
    }
  } catch {
    // Ignore malformed localStorage cache
  }

  if (stops.length === 0) {
    try {
      const smartRaw = localStorage.getItem('vg_smart_itineraries_v1');
      if (smartRaw) {
        const smartMap = JSON.parse(smartRaw) as Record<
          string,
          { stops?: Array<{ title?: string }> }
        >;
        const citySmart = smartMap?.[cityId];
        if (citySmart && Array.isArray(citySmart.stops)) {
          for (const st of citySmart.stops) {
            if (typeof st.title === 'string' && st.title.trim() && stops.length < 6) {
              stops.push(st.title.trim().slice(0, 80));
            }
          }
        }
      }
    } catch {
      // Ignore malformed localStorage cache
    }
  }

  return { aiHeadline, stops };
}

export function buildShareableTripLink(params: {
  tab: 'explore' | 'maps';
  cityId: string;
  tripPlans?: TripPlanRecord[];
  visitedPlaces?: VisitedPlaceRecord[];
  bookings?: BookingRecord[];
  extraPlaceNames?: string[];
  route?: { label: string; coords: { lat: number; lng: number } } | null;
}): {
  url: string;
  bundle: SharedTripBundle;
  itineraryCount: number;
  savedPlacesCount: number;
} {
  const {
    tab,
    cityId,
    tripPlans = [],
    visitedPlaces = [],
    bookings = [],
    extraPlaceNames = [],
    route,
  } = params;

  const prioritizedPlans = [...tripPlans]
    .sort((a, b) => {
      if (a.cityId === cityId && b.cityId !== cityId) return -1;
      if (b.cityId === cityId && a.cityId !== cityId) return 1;
      return b.createdAtMs - a.createdAtMs;
    })
    .slice(0, 6)
    .map<SharedItineraryItem>((p) => ({
      destinationName: p.destinationName.slice(0, 100),
      primaryIntent: p.primaryIntent,
      intendedActions: p.intendedActions.slice(0, 160),
      travelDate: p.travelDate.slice(0, 24),
    }));

  const cachedItin = readCachedCityItinerary(cityId);

  const cityHub = GLOBAL_CITIES.find((c) => c.id === cityId) || GLOBAL_CITIES[0];
  const seenNames = new Set<string>();
  const savedPlaces: SharedSavedPlaceItem[] = [];

  const prioritizedVisited = [...visitedPlaces].sort((a, b) => {
    if (a.cityId === cityId && b.cityId !== cityId) return -1;
    if (b.cityId === cityId && a.cityId !== cityId) return 1;
    return b.createdAtMs - a.createdAtMs;
  });

  for (const vp of prioritizedVisited) {
    if (savedPlaces.length >= 8) break;
    const key = vp.placeName.trim().toLowerCase();
    if (!key || seenNames.has(key)) continue;
    seenNames.add(key);
    savedPlaces.push({
      placeName: vp.placeName.slice(0, 100),
      category: vp.category,
      city: vp.city.slice(0, 60),
      country: vp.country.slice(0, 60),
      rating: vp.rating,
    });
  }

  for (const bk of bookings) {
    if (savedPlaces.length >= 8) break;
    if (bk.status === 'cancelled') continue;
    const key = bk.placeName.trim().toLowerCase();
    if (!key || seenNames.has(key)) continue;
    seenNames.add(key);
    savedPlaces.push({
      placeName: bk.placeName.slice(0, 100),
      category: bk.category,
      city: bk.city.slice(0, 60),
      country: bk.country.slice(0, 60),
    });
  }

  for (const rawName of extraPlaceNames) {
    if (savedPlaces.length >= 8) break;
    const trimmed = rawName.trim();
    const key = trimmed.toLowerCase();
    if (!key || seenNames.has(key)) continue;
    seenNames.add(key);
    savedPlaces.push({
      placeName: trimmed.slice(0, 100),
      category: 'landmark',
      city: cityHub.city,
      country: cityHub.country,
    });
  }

  const bundle: SharedTripBundle = {
    v: 1,
    tab,
    cityId,
    itinerary: prioritizedPlans,
    ...(cachedItin.aiHeadline ? { aiHeadline: cachedItin.aiHeadline } : {}),
    ...(cachedItin.stops.length > 0 ? { itineraryStops: cachedItin.stops } : {}),
    savedPlaces,
    ...(route &&
    Number.isFinite(route.coords.lat) &&
    Number.isFinite(route.coords.lng)
      ? {
          route: {
            label: route.label.slice(0, 100),
            lat: Number(route.coords.lat.toFixed(5)),
            lng: Number(route.coords.lng.toFixed(5)),
          },
        }
      : {}),
    sharedAtIso: new Date().toISOString().slice(0, 10),
  };

  const baseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://naviaglobal.app/';
  const search = new URLSearchParams();
  search.set('tab', tab);
  search.set('city', cityId);
  search.set('trip', toBase64Url(JSON.stringify(bundle)));

  return {
    url: `${baseUrl}?${search.toString()}`,
    bundle,
    itineraryCount: prioritizedPlans.length + cachedItin.stops.length,
    savedPlacesCount: savedPlaces.length,
  };
}

export async function copyDeepLinkToClipboard(
  url: string
): Promise<'clipboard' | 'fallback'> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(url);
      return 'clipboard';
    } catch {
      // Fallback below when iframe clipboard permission restricts direct API
    }
  }

  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea');
    textarea.value = url;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    if (ok) {
      return 'fallback';
    }
  }

  throw new Error('Clipboard access is blocked in this browser.');
}

export function parseSharedTripFromSearch(search: string): SharedTripBundle | null {
  if (!search) return null;
  try {
    const params = new URLSearchParams(search);
    const validatedQuery = parseValidatedQueryParams(search);
    const rawTrip = params.get('trip');
    const rawCity = validatedQuery.cityId;
    const rawTab = params.get('tab');

    if (rawTrip && rawTrip.length <= 16384) {
      const decodedJson = JSON.parse(fromBase64Url(rawTrip)) as Record<string, unknown>;
      const zodChecked = SharedTripBundleSchema.safeParse(decodedJson);
      const decoded = zodChecked.success
        ? zodChecked.data
        : (decodedJson as Partial<SharedTripBundle>);

      const validCity = GLOBAL_CITIES.some((c) => c.id === decoded.cityId)
        ? (decoded.cityId as string)
        : rawCity && GLOBAL_CITIES.some((c) => c.id === rawCity)
          ? rawCity
          : 'nairobi';
      const tab: 'explore' | 'maps' =
        decoded.tab === 'maps' || rawTab === 'maps' ? 'maps' : 'explore';

      const itinerary: SharedItineraryItem[] = Array.isArray(decoded.itinerary)
        ? decoded.itinerary
            .slice(0, 6)
            .filter((item) => item && typeof item.destinationName === 'string')
            .map((item) => ({
              destinationName: String(item.destinationName).slice(0, 100),
              primaryIntent: VALID_INTENTS.includes(item.primaryIntent)
                ? item.primaryIntent
                : 'sightseeing',
              intendedActions: String(item.intendedActions || 'Explore highlights').slice(
                0,
                160
              ),
              travelDate: String(
                item.travelDate || new Date().toISOString().slice(0, 10)
              ).slice(0, 24),
            }))
        : [];

      const savedPlaces: SharedSavedPlaceItem[] = Array.isArray(decoded.savedPlaces)
        ? decoded.savedPlaces
            .slice(0, 8)
            .filter((sp) => sp && typeof sp.placeName === 'string')
            .map((sp) => ({
              placeName: String(sp.placeName).slice(0, 100),
              category: String(sp.category || 'landmark').slice(0, 32),
              city: String(sp.city || '').slice(0, 60),
              country: String(sp.country || '').slice(0, 60),
              ...(typeof sp.rating === 'number' ? { rating: Number(sp.rating) } : {}),
            }))
        : [];

      const route =
        decoded.route &&
        typeof decoded.route.label === 'string' &&
        typeof decoded.route.lat === 'number' &&
        typeof decoded.route.lng === 'number' &&
        Number.isFinite(decoded.route.lat) &&
        Number.isFinite(decoded.route.lng)
          ? {
              label: decoded.route.label.slice(0, 100),
              lat: decoded.route.lat,
              lng: decoded.route.lng,
            }
          : undefined;

      return {
        v: 1,
        tab,
        cityId: validCity,
        itinerary,
        ...(typeof decoded.aiHeadline === 'string'
          ? { aiHeadline: decoded.aiHeadline.slice(0, 120) }
          : {}),
        ...(Array.isArray(decoded.itineraryStops)
          ? {
              itineraryStops: decoded.itineraryStops
                .slice(0, 6)
                .map((s) => String(s).slice(0, 80)),
            }
          : {}),
        savedPlaces,
        ...(route ? { route } : {}),
        sharedAtIso:
          typeof decoded.sharedAtIso === 'string'
            ? decoded.sharedAtIso.slice(0, 20)
            : new Date().toISOString().slice(0, 10),
      };
    }

    if (rawCity && GLOBAL_CITIES.some((c) => c.id === rawCity)) {
      return {
        v: 1,
        tab: rawTab === 'maps' ? 'maps' : 'explore',
        cityId: rawCity,
        itinerary: [],
        savedPlaces: [],
        sharedAtIso: new Date().toISOString().slice(0, 10),
      };
    }
  } catch {
    return null;
  }

  return null;
}
