import {
  AIRPORT_HUBS,
  FLIGHT_ROUTES,
  GLOBAL_CITIES,
  HOTEL_LISTINGS,
  STAY_LISTINGS,
} from '../data/globalData';
import type {
  BookingRecord,
  OfflineCachedCityGuide,
  OfflineCachedFlight,
  OfflineCachedLodging,
  OfflineCachedTransport,
  OfflineTravelCache,
  TripPlanRecord,
} from '../types';
import { maskEmailValue } from './securityValidation';

export const OFFLINE_MODE_FLAG_KEY = 'vg_offline_mode_v1';
export const OFFLINE_CACHE_DATA_KEY = 'vg_offline_travel_cache_v1';

export function readOfflineModeFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(OFFLINE_MODE_FLAG_KEY) === 'true';
  } catch {
    return false;
  }
}

export function writeOfflineModeFlag(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(OFFLINE_MODE_FLAG_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function readOfflineTravelCache(): OfflineTravelCache | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_DATA_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineTravelCache>;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.flights)) {
      return parsed as OfflineTravelCache;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearOfflineTravelCache(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(OFFLINE_CACHE_DATA_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getOfflineCacheBytes(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(OFFLINE_CACHE_DATA_KEY);
    return raw ? new Blob([raw]).size : 0;
  } catch {
    return 0;
  }
}

export function formatBytesCompact(bytes: number): string {
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function buildAndSaveOfflineCache(params: {
  travelerName: string;
  travelerEmail: string;
  activeCityId: string;
  bookings: BookingRecord[];
  tripPlans: TripPlanRecord[];
}): OfflineTravelCache {
  const activeBookings = params.bookings.filter((b) => b.status !== 'cancelled');

  const flights: OfflineCachedFlight[] = activeBookings
    .filter((b) => b.category === 'flight' || b.category === 'helicopter')
    .map((b) => {
      const titleLower = b.itemTitle.toLowerCase();
      const matchedRoute = FLIGHT_ROUTES.find(
        (r) =>
          titleLower.includes(r.flightNumber.toLowerCase()) ||
          titleLower.includes(r.airline.toLowerCase()) ||
          (r.destCity.toLowerCase() === b.city.toLowerCase() &&
            b.placeName.toLowerCase().includes(r.airline.toLowerCase()))
      );
      const matchedHub = AIRPORT_HUBS.find(
        (h) =>
          h.city.toLowerCase() === b.city.toLowerCase() ||
          b.placeName.toLowerCase().includes(h.iata.toLowerCase())
      );

      return {
        id: b.id,
        category: b.category as 'flight' | 'helicopter',
        itemTitle: b.itemTitle,
        placeName: b.placeName,
        city: b.city,
        country: b.country,
        airportName: matchedHub?.airportName,
        iata: matchedRoute?.destIata || matchedHub?.iata,
        terminal: matchedRoute?.destTerminal || matchedHub?.terminal,
        departureTime: matchedRoute?.departureTime,
        arrivalTime: matchedRoute?.arrivalTime,
        baggage: matchedRoute?.baggage,
        placePhone: b.placePhone || matchedHub?.phone || '',
        checkInDate: b.checkInDate,
        amountUsd: b.amountUsd,
        status: b.status,
      };
    });

  const lodging: OfflineCachedLodging[] = activeBookings
    .filter((b) => b.category === 'stay')
    .map((b) => {
      const placeLower = b.placeName.toLowerCase();
      const titleLower = b.itemTitle.toLowerCase();

      const matchedHotel = HOTEL_LISTINGS.find(
        (h) =>
          h.name.toLowerCase() === placeLower ||
          titleLower.includes(h.name.toLowerCase()) ||
          placeLower.includes(h.name.toLowerCase())
      );

      const matchedStay = !matchedHotel
        ? STAY_LISTINGS.find(
            (s) =>
              s.title.toLowerCase() === titleLower ||
              s.neighborhood.toLowerCase() === placeLower ||
              titleLower.includes(s.title.toLowerCase())
          )
        : undefined;

      const neighborhood =
        matchedHotel?.neighborhood || matchedStay?.neighborhood;
      const addressLine = neighborhood
        ? `${neighborhood}, ${b.city}, ${b.country}`
        : `${b.placeName}, ${b.city}, ${b.country}`;

      return {
        id: b.id,
        itemTitle: b.itemTitle,
        placeName: b.placeName,
        addressLine,
        neighborhood,
        city: b.city,
        country: b.country,
        coordinates: matchedHotel?.coordinates || matchedStay?.coordinates,
        checkInTime: matchedHotel?.checkInTime || '15:00',
        checkOutTime: matchedHotel?.checkOutTime || '11:00',
        checkInDate: b.checkInDate,
        placePhone: b.placePhone || matchedHotel?.phone || matchedStay?.phone || '',
        amountUsd: b.amountUsd,
        status: b.status,
      };
    });

  const transportAndPasses: OfflineCachedTransport[] = activeBookings
    .filter(
      (b) =>
        b.category === 'taxi' ||
        b.category === 'car_hire' ||
        b.category === 'travel_pass'
    )
    .map((b) => ({
      id: b.id,
      category: b.category as 'taxi' | 'car_hire' | 'travel_pass',
      itemTitle: b.itemTitle,
      placeName: b.placeName,
      city: b.city,
      country: b.country,
      placePhone: b.placePhone,
      checkInDate: b.checkInDate,
      amountUsd: b.amountUsd,
      status: b.status,
    }));

  // Collect active city + all cities present in bookings or trip plans
  const cityNamesSet = new Set<string>(
    activeBookings.map((b) => b.city.toLowerCase())
  );
  const cityIdSet = new Set<string>([
    params.activeCityId,
    ...params.tripPlans.map((p) => p.cityId),
  ]);

  const cityGuides: OfflineCachedCityGuide[] = GLOBAL_CITIES.filter(
    (c) =>
      cityIdSet.has(c.id) || cityNamesSet.has(c.city.toLowerCase())
  ).map((c) => ({
    id: c.id,
    city: c.city,
    country: c.country,
    currency: c.currency,
    localCustoms: c.localCustoms,
    emergency: c.emergency,
  }));

  const cache: OfflineTravelCache = {
    version: 1,
    cachedAtMs: Date.now(),
    travelerName: params.travelerName,
    travelerEmail: params.travelerEmail ? maskEmailValue(params.travelerEmail) : '',
    activeCityId: params.activeCityId,
    flights,
    lodging,
    transportAndPasses,
    tripPlans: params.tripPlans.slice(0, 20),
    cityGuides,
  };

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(OFFLINE_CACHE_DATA_KEY, JSON.stringify(cache));
    } catch {
      // Ignore quota errors
    }
  }

  return cache;
}
