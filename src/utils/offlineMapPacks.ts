import { generateSecureId } from './securityValidation';
import {
  AIRPORT_HUBS,
  AVIATION_LISTINGS,
  GLOBAL_CITIES,
  HOTEL_LISTINGS,
  MOBILITY_LISTINGS,
  POINTS_OF_INTEREST,
  STAY_LISTINGS,
} from '../data/globalData';
import { ESSENTIAL_FACILITIES } from '../data/discoveryPassportData';
import type {
  BookingRecord,
  OfflineCityMapPack,
  OfflineMapPin,
  OfflineSavedRoute,
} from '../types';
export { formatBytesCompact } from './offlineCache';

export const OFFLINE_MAP_PACKS_KEY = 'vg_offline_map_packs_v1';
export const OFFLINE_SAVED_ROUTES_KEY = 'vg_offline_saved_routes_v1';

// Maximum caching duration aligned with standard geospatial cache limits (30 days)
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function readOfflineMapPacks(): Record<string, OfflineCityMapPack> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(OFFLINE_MAP_PACKS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OfflineCityMapPack>;
    if (!parsed || typeof parsed !== 'object') return {};

    const now = Date.now();
    const cleaned: Record<string, OfflineCityMapPack> = {};
    let mutated = false;
    for (const [cityId, pack] of Object.entries(parsed)) {
      if (!pack || pack.version !== 1 || !Array.isArray(pack.pins)) continue;
      const validPins = pack.pins.filter(
        (p) => !p.expiresAtMs || p.expiresAtMs > now
      );
      if (validPins.length !== pack.pins.length) mutated = true;
      cleaned[cityId] = { ...pack, pins: validPins };
    }
    if (mutated) {
      localStorage.setItem(OFFLINE_MAP_PACKS_KEY, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return {};
  }
}

export function enrichPinWithListingMeta(pin: OfflineMapPin): OfflineMapPin {
  if (pin.listingCategory && (pin.nightlyRateUsd || pin.priceUsd)) {
    return pin;
  }

  const normalizedId = pin.id.replace(/^hotel-/, '');
  const titleLower = pin.title.trim().toLowerCase();

  const hotel =
    HOTEL_LISTINGS.find((h) => h.id === normalizedId) ||
    HOTEL_LISTINGS.find((h) => h.name.toLowerCase() === titleLower);
  if (hotel) {
    return {
      ...pin,
      listingId: hotel.id,
      listingCategory: 'hotel',
      nightlyRateUsd: hotel.baseNightlyUsd,
      ratingLabel: `${hotel.starRating}★ (${hotel.reviewScore.toFixed(1)})`,
      neighborhood: hotel.neighborhood,
      bookable: true,
    };
  }

  const stay =
    STAY_LISTINGS.find((s) => s.id === pin.id) ||
    STAY_LISTINGS.find((s) => s.title.toLowerCase() === titleLower);
  if (stay) {
    return {
      ...pin,
      listingId: stay.id,
      listingCategory: 'stay',
      nightlyRateUsd: stay.nightlyUsd,
      ratingLabel: `${stay.subtype} · ${stay.rating.toFixed(1)}★`,
      neighborhood: stay.neighborhood,
      bookable: true,
    };
  }

  const mob =
    MOBILITY_LISTINGS.find((m) => m.id === pin.id) ||
    MOBILITY_LISTINGS.find((m) => m.title.toLowerCase() === titleLower);
  if (mob) {
    return {
      ...pin,
      listingId: mob.id,
      listingCategory: 'mobility',
      priceUsd: mob.priceUsd,
      ratingLabel: mob.operator,
      bookable: true,
    };
  }

  const av =
    AVIATION_LISTINGS.find((a) => a.id === pin.id) ||
    AVIATION_LISTINGS.find((a) => a.title.toLowerCase() === titleLower);
  if (av) {
    return {
      ...pin,
      listingId: av.id,
      listingCategory: 'aviation',
      priceUsd: av.priceUsd,
      ratingLabel: av.operatorOrCode,
      bookable: true,
    };
  }

  return pin;
}

export function buildCityPinsFromCuratedData(
  cityId: string,
  bookings: BookingRecord[] = []
): OfflineMapPin[] {
  const list: OfflineMapPin[] = [];
  const seenIds = new Set<string>();

  const pushUnique = (pin: OfflineMapPin) => {
    if (seenIds.has(pin.id)) return;
    seenIds.add(pin.id);
    list.push(pin);
  };

  STAY_LISTINGS.filter((s) => s.cityId === cityId).forEach((s) => {
    pushUnique({
      id: s.id,
      kind: 'stay',
      title: s.title,
      subtitle: `${s.subtype} · ${s.neighborhood} · $${s.nightlyUsd}/night`,
      phone: s.phone,
      position: s.coordinates,
      listingId: s.id,
      listingCategory: 'stay',
      nightlyRateUsd: s.nightlyUsd,
      ratingLabel: `${s.subtype} · ${s.rating.toFixed(1)}★`,
      neighborhood: s.neighborhood,
      bookable: true,
    });
  });

  HOTEL_LISTINGS.filter((h) => h.cityId === cityId).forEach((h) => {
    pushUnique({
      id: `hotel-${h.id}`,
      kind: 'stay',
      title: h.name,
      subtitle: `${h.starRating}★ Hotel · ${h.neighborhood} · $${h.baseNightlyUsd}/night`,
      phone: h.phone,
      position: h.coordinates,
      listingId: h.id,
      listingCategory: 'hotel',
      nightlyRateUsd: h.baseNightlyUsd,
      ratingLabel: `${h.starRating}★ (${h.reviewScore.toFixed(1)})`,
      neighborhood: h.neighborhood,
      bookable: true,
    });
  });

  MOBILITY_LISTINGS.filter((m) => m.cityId === cityId).forEach((m) => {
    pushUnique({
      id: m.id,
      kind: 'mobility',
      title: m.title,
      subtitle: `${m.operator} · $${m.priceUsd}`,
      phone: m.phone,
      position: m.coordinates,
      listingId: m.id,
      listingCategory: 'mobility',
      priceUsd: m.priceUsd,
      ratingLabel: m.operator,
      bookable: true,
    });
  });

  AVIATION_LISTINGS.filter((a) => a.cityId === cityId).forEach((a) => {
    pushUnique({
      id: a.id,
      kind: 'aviation',
      title: a.title,
      subtitle: a.operatorOrCode,
      phone: a.phone,
      position: a.coordinates,
      listingId: a.id,
      listingCategory: 'aviation',
      priceUsd: a.priceUsd,
      ratingLabel: a.operatorOrCode,
      bookable: true,
    });
  });

  AIRPORT_HUBS.filter((hub) => hub.cityId === cityId).forEach((hub) => {
    pushUnique({
      id: `hub-${hub.iata}`,
      kind: 'aviation',
      title: `${hub.airportName} (${hub.iata})`,
      subtitle: `${hub.terminal} · Airport Hub`,
      phone: hub.phone,
      position: hub.coordinates,
      listingCategory: 'aviation',
      ratingLabel: `${hub.iata} Terminal`,
      bookable: true,
    });
  });

  POINTS_OF_INTEREST.filter((p) => p.cityId === cityId).forEach((p) => {
    pushUnique({
      id: p.id,
      kind: p.kind === 'education' ? 'education' : 'tourist',
      title: p.name,
      subtitle: `${p.categoryLabel} · ${p.hours}`,
      phone: p.phone,
      position: p.coordinates,
    });
  });

  ESSENTIAL_FACILITIES.filter((f) => f.cityId === cityId).forEach((f) => {
    pushUnique({
      id: f.id,
      kind: f.category,
      title: f.name,
      subtitle: `${f.addressHint} · ${f.hours} · ${f.feeLabel}`,
      phone: '',
      position: f.coordinates,
    });
  });

  // Match traveler's active bookings in this city for offline quick-navigation
  const cityMeta = GLOBAL_CITIES.find((c) => c.id === cityId);
  if (cityMeta) {
    bookings
      .filter(
        (b) =>
          b.status !== 'cancelled' &&
          b.city.toLowerCase() === cityMeta.city.toLowerCase()
      )
      .forEach((b) => {
        const matchedStay = STAY_LISTINGS.find(
          (s) => s.title.toLowerCase() === b.itemTitle.toLowerCase()
        );
        const matchedHotel = HOTEL_LISTINGS.find(
          (h) =>
            h.name.toLowerCase() === b.placeName.toLowerCase() ||
            b.itemTitle.toLowerCase().includes(h.name.toLowerCase())
        );
        const coords =
          matchedHotel?.coordinates ||
          matchedStay?.coordinates ||
          cityMeta.center;
        pushUnique({
          id: `booked-${b.id}`,
          kind: 'booked',
          title: `Booked: ${b.placeName}`,
          subtitle: `${b.itemTitle} · ${b.checkInDate}`,
          phone: b.placePhone || '',
          position: coords,
          bookable: Boolean(matchedHotel || matchedStay),
          listingCategory: matchedHotel ? 'hotel' : matchedStay ? 'stay' : undefined,
          nightlyRateUsd: matchedHotel?.baseNightlyUsd || matchedStay?.nightlyUsd,
        });
      });
  }

  return list;
}

export function saveOfflineCityMapPack(params: {
  cityId: string;
  bookings?: BookingRecord[];
  extraCustomPins?: OfflineMapPin[];
}): OfflineCityMapPack | null {
  const cityMeta = GLOBAL_CITIES.find((c) => c.id === params.cityId);
  if (!cityMeta) return null;

  const existingPacks = readOfflineMapPacks();
  const basePins = buildCityPinsFromCuratedData(
    params.cityId,
    params.bookings || []
  );
  const existingCustomPins = (existingPacks[params.cityId]?.pins || []).filter(
    (p) => p.id.startsWith('custom-')
  );
  const mergedCustom = [...existingCustomPins, ...(params.extraCustomPins || [])].map(
    (p) => ({
      ...p,
      expiresAtMs: p.expiresAtMs || Date.now() + THIRTY_DAYS_MS,
    })
  );

  const byId: Record<string, OfflineMapPin> = {};
  [...basePins, ...mergedCustom].forEach((p) => {
    byId[p.id] = p;
  });

  const pack: OfflineCityMapPack = {
    version: 1,
    cityId: cityMeta.id,
    city: cityMeta.city,
    country: cityMeta.country,
    currency: cityMeta.currency,
    center: cityMeta.center,
    savedAtMs: Date.now(),
    pins: Object.values(byId),
    emergency: cityMeta.emergency,
  };

  const nextPacks = {
    ...existingPacks,
    [cityMeta.id]: pack,
  };

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(OFFLINE_MAP_PACKS_KEY, JSON.stringify(nextPacks));
    } catch {
      // Ignore quota errors
    }
  }
  return pack;
}

export function deleteOfflineCityMapPack(cityId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const packs = readOfflineMapPacks();
    delete packs[cityId];
    localStorage.setItem(OFFLINE_MAP_PACKS_KEY, JSON.stringify(packs));
  } catch {
    // Ignore storage errors
  }
}

export function saveAllCityMapPacks(
  bookings: BookingRecord[] = []
): Record<string, OfflineCityMapPack> {
  GLOBAL_CITIES.forEach((c) => {
    saveOfflineCityMapPack({ cityId: c.id, bookings });
  });
  return readOfflineMapPacks();
}

export function readOfflineSavedRoutes(): OfflineSavedRoute[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(OFFLINE_SAVED_ROUTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OfflineSavedRoute[];
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const active = parsed.filter((r) => r && r.expiresAtMs > now);
    if (active.length !== parsed.length) {
      localStorage.setItem(OFFLINE_SAVED_ROUTES_KEY, JSON.stringify(active));
    }
    return active;
  } catch {
    return [];
  }
}

export function saveOfflineRoute(
  route: Omit<OfflineSavedRoute, 'id' | 'savedAtMs' | 'expiresAtMs'>
): OfflineSavedRoute {
  const now = Date.now();
  const sampledPath = downsamplePath(route.path, 220);
  const record: OfflineSavedRoute = {
    ...route,
    path: sampledPath,
    id: generateSecureId('rt'),
    savedAtMs: now,
    expiresAtMs: now + THIRTY_DAYS_MS,
  };

  const existing = readOfflineSavedRoutes().filter(
    (r) =>
      !(
        r.cityId === record.cityId &&
        r.destLabel.toLowerCase() === record.destLabel.toLowerCase() &&
        r.travelMode === record.travelMode
      )
  );
  const next = [record, ...existing].slice(0, 25);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(OFFLINE_SAVED_ROUTES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return record;
}

export function deleteOfflineRoute(routeId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const next = readOfflineSavedRoutes().filter((r) => r.id !== routeId);
    localStorage.setItem(OFFLINE_SAVED_ROUTES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function clearAllOfflineMaps(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(OFFLINE_MAP_PACKS_KEY);
    localStorage.removeItem(OFFLINE_SAVED_ROUTES_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getOfflineMapsBytes(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const packsRaw = localStorage.getItem(OFFLINE_MAP_PACKS_KEY) || '';
    const routesRaw = localStorage.getItem(OFFLINE_SAVED_ROUTES_KEY) || '';
    return new Blob([packsRaw, routesRaw]).size;
  } catch {
    return 0;
  }
}

export function downsamplePath(
  path: Array<{ lat: number; lng: number }>,
  maxPoints: number
): Array<{ lat: number; lng: number }> {
  if (path.length <= maxPoints) return path;
  const step = Math.ceil(path.length / maxPoints);
  const result: Array<{ lat: number; lng: number }> = [];
  for (let i = 0; i < path.length; i += step) {
    result.push(path[i]);
  }
  const last = path[path.length - 1];
  const tail = result[result.length - 1];
  if (!tail || tail.lat !== last.lat || tail.lng !== last.lng) {
    result.push(last);
  }
  return result;
}

export function haversineDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function bearingDegrees(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function compassDirection(degrees: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(degrees / 45) % 8];
}

export function estimateOfflineMinutes(
  distanceKm: number,
  mode: 'DRIVING' | 'WALKING' | 'TRANSIT' | 'TWO_WHEELER'
): number {
  const speedKmh =
    mode === 'WALKING'
      ? 4.8
      : mode === 'TWO_WHEELER'
        ? 32
        : mode === 'TRANSIT'
          ? 22
          : 28;
  // Road factor 1.25x over straight-line Haversine
  return Math.max(1, Math.round(((distanceKm * 1.25) / speedKmh) * 60));
}

export interface OfflinePackDirectionsTransitGuide {
  localTransitCardName: string;
  tapToPaySupported: boolean;
  routeExamples?: Array<{
    mode: string;
    costMinUsd: number;
    costMaxUsd: number;
    paymentNote: string;
  }>;
}

export interface CalculateOfflinePackDirectionsParams {
  pack: OfflineCityMapPack | null | undefined;
  mode: 'WALKING' | 'TRANSIT' | 'TWO_WHEELER' | 'DRIVING';
  originPinId?: string;
  originCoords?: { lat: number; lng: number };
  originLabel?: string;
  destPinId?: string;
  destQuery?: string;
  destCoords?: { lat: number; lng: number };
  transitGuide?: OfflinePackDirectionsTransitGuide;
}

export type OfflinePackDirectionsResult =
  | {
      ok: true;
      route: OfflineSavedRoute;
      usedWaypoints: OfflineMapPin[];
      bearingDeg: number;
      cardinal: string;
    }
  | {
      ok: false;
      error: string;
    };

export function isPackTransitHubPin(pin: OfflineMapPin): boolean {
  if (pin.kind === 'mobility' || pin.kind === 'aviation') return true;
  return /\b(station|metro|subway|rail|train|bus|tram|ferry|terminal|airport|hub|monorail|tube|lirr|rer|jr|port|stop)\b/i.test(
    `${pin.title} ${pin.subtitle}`
  );
}

function formatStepDist(km: number): string {
  if (km < 1) {
    return `${Math.max(15, Math.round(km * 1000))} m`;
  }
  return `${km.toFixed(2)} km`;
}

function turnInstructionBetweenBearings(prevDeg: number, nextDeg: number): string {
  const delta = ((nextDeg - prevDeg + 540) % 360) - 180;
  if (Math.abs(delta) <= 22) return 'Continue straight';
  if (delta > 22 && delta <= 65) return 'Bear right';
  if (delta > 65) return 'Turn right';
  if (delta < -22 && delta >= -65) return 'Bear left';
  return 'Turn left';
}

function selectCorridorWalkWaypoints(
  start: { lat: number; lng: number },
  dest: { lat: number; lng: number },
  packPins: OfflineMapPin[],
  excludeIds: Set<string>
): OfflineMapPin[] {
  const directKm = haversineDistanceKm(start, dest);
  if (directKm < 0.25) return [];

  const cosLat = Math.max(0.2, Math.cos((start.lat * Math.PI) / 180));
  const vx = (dest.lng - start.lng) * cosLat;
  const vy = dest.lat - start.lat;
  const vLenSq = vx * vx + vy * vy;
  if (vLenSq <= 1e-12) return [];

  const maxLateralKm = Math.max(0.55, directKm * 0.35);

  const candidates = packPins
    .filter((pin) => !excludeIds.has(pin.id))
    .map((pin) => {
      const px = (pin.position.lng - start.lng) * cosLat;
      const py = pin.position.lat - start.lat;
      const t = (px * vx + py * vy) / vLenSq;
      if (t <= 0.12 || t >= 0.88) return null;
      const projLat = start.lat + (dest.lat - start.lat) * t;
      const projLng = start.lng + (dest.lng - start.lng) * t;
      const perpKm = haversineDistanceKm(pin.position, { lat: projLat, lng: projLng });
      if (perpKm > maxLateralKm) return null;
      return { pin, t, perpKm };
    })
    .filter((c): c is { pin: OfflineMapPin; t: number; perpKm: number } => c !== null)
    .sort((a, b) => a.t - b.t || a.perpKm - b.perpKm);

  // Pick up to 4 well-spaced walkable pack waypoints that do not meaningfully inflate walk distance
  const chosen: OfflineMapPin[] = [];
  let lastT = 0;
  let lastPos = start;
  for (const cand of candidates) {
    if (cand.t - lastT < 0.16) continue;
    const stepFromLast = haversineDistanceKm(lastPos, cand.pin.position);
    const remain = haversineDistanceKm(cand.pin.position, dest);
    if (stepFromLast < 0.12 || remain < 0.12) continue;
    chosen.push(cand.pin);
    lastT = cand.t;
    lastPos = cand.pin.position;
    if (chosen.length >= 4) break;
  }

  // Verify total polyline stays compact (<= 1.45x direct Haversine)
  const pts = [start, ...chosen.map((p) => p.position), dest];
  let totalStraight = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    totalStraight += haversineDistanceKm(pts[i], pts[i + 1]);
  }
  if (totalStraight > directKm * 1.45) {
    return chosen.slice(0, 1);
  }
  return chosen;
}

/**
 * Calculates walking or public transport directions strictly using ONLY the
 * downloaded offline map pack (`pack.pins` & `pack.center`) for the currently
 * selected city. Never performs live API calls or falls back to un-downloaded data.
 */
export function calculateOfflinePackDirections(
  params: CalculateOfflinePackDirectionsParams
): OfflinePackDirectionsResult {
  const { pack, mode } = params;
  if (!pack || !Array.isArray(pack.pins) || pack.pins.length === 0) {
    return {
      ok: false,
      error:
        'No downloaded offline map pack for this city. Download the city pack first to calculate offline walking or public transport directions.',
    };
  }

  // 1. Resolve Origin strictly from downloaded pack pin, pack center, or supplied device GPS coords
  let originPin: OfflineMapPin | undefined;
  let originCoords = pack.center;
  let originLabel = `${pack.city} Pack Center`;

  if (params.originPinId && params.originPinId !== '__center__' && params.originPinId !== '__gps__') {
    originPin = pack.pins.find((p) => p.id === params.originPinId);
    if (!originPin) {
      return {
        ok: false,
        error: `Selected origin is not in the downloaded ${pack.city} offline pack.`,
      };
    }
    originCoords = originPin.position;
    originLabel = originPin.title;
  } else if (params.originCoords) {
    originCoords = params.originCoords;
    originLabel = params.originLabel?.trim() || `${pack.city} Start`;
  }

  // 2. Resolve Destination strictly inside downloaded `pack.pins`
  let destPin: OfflineMapPin | undefined;
  if (params.destPinId) {
    destPin = pack.pins.find((p) => p.id === params.destPinId);
  }
  if (!destPin && params.destCoords) {
    // Match the exact downloaded pin at or within 80m of coordinates
    let bestDist = Infinity;
    for (const p of pack.pins) {
      const d = haversineDistanceKm(p.position, params.destCoords);
      if (d < 0.08 && d < bestDist) {
        bestDist = d;
        destPin = p;
      }
    }
  }
  if (!destPin && params.destQuery?.trim()) {
    const q = params.destQuery.trim().toLowerCase();
    destPin =
      pack.pins.find((p) => p.title.toLowerCase() === q) ||
      pack.pins.find((p) => p.title.toLowerCase().includes(q)) ||
      pack.pins.find((p) => p.subtitle.toLowerCase().includes(q));
  }

  if (!destPin) {
    return {
      ok: false,
      error: `Destination must be inside the downloaded ${pack.city} offline pack (${pack.pins.length} pins). Select a pack pin to route offline.`,
    };
  }

  const now = Date.now();
  const expiresAtMs = now + THIRTY_DAYS_MS;
  const excludeIds = new Set<string>([destPin.id]);
  if (originPin) excludeIds.add(originPin.id);

  const directKm = haversineDistanceKm(originCoords, destPin.position);
  const overallBearing = Math.round(bearingDegrees(originCoords, destPin.position));
  const overallCardinal = compassDirection(overallBearing);

  if (directKm < 0.03) {
    const stepText = `You are already at ${destPin.title} inside your ${pack.city} offline pack.`;
    return {
      ok: true,
      bearingDeg: overallBearing,
      cardinal: overallCardinal,
      usedWaypoints: [destPin],
      route: {
        id: `offline_pack_${now}`,
        cityId: pack.cityId,
        originLabel,
        originCoords,
        destLabel: destPin.title,
        destCoords: destPin.position,
        travelMode: mode,
        distanceKm: '0.02',
        durationMins: 1,
        path: [originCoords, destPin.position],
        steps: [{ instruction: stepText, distanceText: '20 m' }],
        legs: [
          {
            mode,
            label: mode === 'WALKING' ? 'Offline Pack Arrival Walk' : 'Offline Pack Arrival',
            distanceKm: '0.02',
            durationMins: 1,
            fromTitle: originLabel,
            toTitle: destPin.title,
          },
        ],
        estimatedFareLabel: mode === 'WALKING' ? 'Free ($0)' : '$0 (Already nearby)',
        transitSummary: 'Destination matches starting pin inside offline pack.',
        waypointPinIds: [destPin.id],
        sourceType: 'offline_pack',
        savedAtMs: now,
        expiresAtMs,
      },
    };
  }

  // 3A. POINT-TO-WAYPOINT MODE (WALKING, TWO_WHEELER, DRIVING) — strictly connects origin -> pack waypoints -> destination
  if (mode !== 'TRANSIT') {
    const waypoints = selectCorridorWalkWaypoints(
      originCoords,
      destPin.position,
      pack.pins,
      excludeIds
    );
    const nodes: Array<{ label: string; kindLabel: string; coords: { lat: number; lng: number } }> = [
      { label: originLabel, kindLabel: 'Start', coords: originCoords },
      ...waypoints.map((w) => ({
        label: w.title,
        kindLabel: w.kind.replace('_', ' '),
        coords: w.position,
      })),
      { label: destPin.title, kindLabel: 'Destination', coords: destPin.position },
    ];

    const GRID_FACTOR = mode === 'WALKING' ? 1.28 : 1.25;
    const SPEED_KMH = mode === 'WALKING' ? 4.8 : mode === 'TWO_WHEELER' ? 20 : 28;
    const verb = mode === 'WALKING' ? 'Walk' : mode === 'TWO_WHEELER' ? 'Cycle / Ride' : 'Drive';
    const steps: Array<{ instruction: string; distanceText: string }> = [];
    let totalKm = 0;
    let prevBearing: number | null = null;

    for (let i = 0; i < nodes.length - 1; i++) {
      const from = nodes[i];
      const to = nodes[i + 1];
      const segKm = haversineDistanceKm(from.coords, to.coords) * GRID_FACTOR;
      totalKm += segKm;
      const segBearing = Math.round(bearingDegrees(from.coords, to.coords));
      const segCard = compassDirection(segBearing);
      const isLast = i === nodes.length - 2;

      if (i === 0) {
        steps.push({
          instruction: isLast
            ? `${verb} ${segCard} (${segBearing}°) from ${from.label} directly toward ${to.label}.`
            : `Depart ${from.label} ${verb.toLowerCase()}ing ${segCard} (${segBearing}°) via offline pack waypoint ${to.label} (${to.kindLabel}).`,
          distanceText: formatStepDist(segKm),
        });
      } else {
        const turnPhrase =
          prevBearing !== null
            ? turnInstructionBetweenBearings(prevBearing, segBearing)
            : 'Continue';
        steps.push({
          instruction: isLast
            ? `${turnPhrase} heading ${segCard} (${segBearing}°) from ${from.label} to reach ${to.label}.`
            : `${turnPhrase} heading ${segCard} (${segBearing}°) past ${from.label} toward ${to.label}.`,
          distanceText: formatStepDist(segKm),
        });
      }
      prevBearing = segBearing;
    }

    steps.push({
      instruction: `Arrive at ${destPin.title} (${pack.city} Offline Pack pin). Emergency ${pack.emergency.police}.`,
      distanceText: '0 m',
    });

    const durationMins = Math.max(2, Math.round((totalKm / SPEED_KMH) * 60));
    const legTitle =
      mode === 'WALKING'
        ? 'Offline Pack Walk'
        : mode === 'TWO_WHEELER'
          ? 'Offline Pack Cycle / Eco'
          : 'Offline Pack Drive';
    const fareLabel =
      mode === 'WALKING'
        ? 'Free ($0 · Pedestrian)'
        : mode === 'TWO_WHEELER'
          ? '$1 – $4 (Scooter / Bike)'
          : `$${Math.max(3, Math.round(totalKm * 1.4))} – $${Math.max(6, Math.round(totalKm * 2.4))} (Est. Taxi / Car)`;

    return {
      ok: true,
      bearingDeg: overallBearing,
      cardinal: overallCardinal,
      usedWaypoints: [...waypoints, destPin],
      route: {
        id: `offline_pack_${mode.toLowerCase()}_${now}`,
        cityId: pack.cityId,
        originLabel,
        originCoords,
        destLabel: destPin.title,
        destCoords: destPin.position,
        travelMode: mode,
        distanceKm: totalKm.toFixed(2),
        durationMins,
        path: nodes.map((n) => n.coords),
        steps,
        legs: [
          {
            mode,
            label: `${legTitle} (${waypoints.length} pack ${waypoints.length === 1 ? 'landmark' : 'landmarks'})`,
            distanceKm: totalKm.toFixed(2),
            durationMins,
            fromTitle: originLabel,
            toTitle: destPin.title,
          },
        ],
        estimatedFareLabel: fareLabel,
        transitSummary:
          waypoints.length > 0
            ? `Routed via ${waypoints.length} downloaded pack ${waypoints.length === 1 ? 'pin' : 'pins'} (${waypoints.map((w) => w.title).join(' → ')})`
            : `Direct offline pack path (${pack.pins.length} pins in pack)`,
        waypointPinIds: waypoints.map((w) => w.id),
        sourceType: 'offline_pack',
        savedAtMs: now,
        expiresAtMs,
      },
    };
  }

  // 3B. PUBLIC TRANSPORT MODE — strictly routes Walk -> Pack Transit Hub(s) -> Walk
  const packTransitHubs = pack.pins.filter(
    (p) => !excludeIds.has(p.id) && isPackTransitHubPin(p)
  );
  const cardLabel =
    params.transitGuide?.localTransitCardName || `${pack.city} Public Transit / Metro & Bus`;
  const tapNote = params.transitGuide?.tapToPaySupported
    ? 'Tap-to-pay / contactless supported'
    : 'Local transit card or exact cash fare recommended';

  const WALK_GRID_FACTOR = 1.25;
  const WALK_SPEED_KMH = 4.8;
  const TRANSIT_ROAD_FACTOR = 1.18;
  const TRANSIT_SPEED_KMH = 24;
  const BOARDING_BUFFER_MINS = 4;

  // Evaluate best entry/exit transit hubs within downloaded pack
  let bestPlan: {
    entryHub: OfflineMapPin;
    exitHub: OfflineMapPin;
    walkToKm: number;
    transitKm: number;
    walkFromKm: number;
    totalKm: number;
    totalMins: number;
  } | null = null;

  if (directKm >= 0.65 && packTransitHubs.length > 0) {
    for (const entryHub of packTransitHubs) {
      const walkToKm = haversineDistanceKm(originCoords, entryHub.position) * WALK_GRID_FACTOR;
      if (walkToKm > directKm * 0.85 + 0.4) continue;

      for (const exitHub of packTransitHubs) {
        const walkFromKm = haversineDistanceKm(exitHub.position, destPin.position) * WALK_GRID_FACTOR;
        if (walkFromKm > directKm * 0.85 + 0.4) continue;

        const transitKm =
          entryHub.id === exitHub.id
            ? Math.max(0.3, haversineDistanceKm(entryHub.position, destPin.position) * 0.5)
            : haversineDistanceKm(entryHub.position, exitHub.position) * TRANSIT_ROAD_FACTOR;

        // Avoid redundant two-hub pairing when entryHub === exitHub adds extra distance
        if (entryHub.id === exitHub.id && walkToKm + walkFromKm > directKm * 1.15) continue;

        const walkMins = ((walkToKm + walkFromKm) / WALK_SPEED_KMH) * 60;
        const transitMins =
          (transitKm / TRANSIT_SPEED_KMH) * 60 +
          BOARDING_BUFFER_MINS +
          (entryHub.id !== exitHub.id ? 2 : 0);
        const totalMins = Math.max(4, Math.round(walkMins + transitMins));
        const totalKm = walkToKm + (entryHub.id === exitHub.id ? 0 : transitKm) + walkFromKm;

        if (
          !bestPlan ||
          totalMins < bestPlan.totalMins ||
          (totalMins === bestPlan.totalMins && totalKm < bestPlan.totalKm)
        ) {
          bestPlan = {
            entryHub,
            exitHub,
            walkToKm,
            transitKm: entryHub.id === exitHub.id ? 0 : transitKm,
            walkFromKm,
            totalKm,
            totalMins,
          };
        }
      }
    }
  }

  const directWalkMins = Math.max(2, Math.round(((directKm * 1.28) / WALK_SPEED_KMH) * 60));

  // Fallback to pure pack walk if very short (<0.65km) or no pack transit hub improves over walking
  if (!bestPlan || (bestPlan.totalMins >= directWalkMins && directKm < 2.2)) {
    const fallbackWalk = calculateOfflinePackDirections({
      ...params,
      mode: 'WALKING',
    });
    if (!fallbackWalk.ok) return fallbackWalk;

    const note =
      directKm < 0.65
        ? `Walk directly (~${fallbackWalk.route.durationMins} min) — shorter & faster than boarding transit for ${(directKm * 1000).toFixed(0)} m.`
        : packTransitHubs.length === 0
          ? `No transit hubs pinned in ${pack.city} offline pack — calculated pack pedestrian route instead.`
          : `Walking (~${fallbackWalk.route.durationMins} min) beats nearest pack transit transfer (~${bestPlan?.totalMins ?? directWalkMins} min).`;

    return {
      ...fallbackWalk,
      route: {
        ...fallbackWalk.route,
        travelMode: 'TRANSIT',
        transitSummary: note,
        steps: [
          { instruction: note, distanceText: `${fallbackWalk.route.distanceKm} km` },
          ...fallbackWalk.route.steps,
        ],
      },
    };
  }

  const { entryHub, exitHub, walkToKm, transitKm, walkFromKm, totalKm, totalMins } = bestPlan;
  const walkToMins = Math.max(1, Math.round((walkToKm / WALK_SPEED_KMH) * 60));
  const walkFromMins = Math.max(1, Math.round((walkFromKm / WALK_SPEED_KMH) * 60));
  const rideMins = Math.max(2, totalMins - walkToMins - walkFromMins);

  const fareSample = params.transitGuide?.routeExamples?.[0];
  const fareLabel = fareSample
    ? `$${fareSample.costMinUsd.toFixed(0)}–$${Math.max(fareSample.costMaxUsd, fareSample.costMinUsd + 1).toFixed(0)} (${fareSample.paymentNote})`
    : '$1.50 – $5.00 local transit fare';

  const path: Array<{ lat: number; lng: number }> = [originCoords, entryHub.position];
  if (exitHub.id !== entryHub.id) {
    path.push(exitHub.position);
  }
  path.push(destPin.position);

  const steps: Array<{ instruction: string; distanceText: string }> = [];
  const legs: Array<{
    mode: 'WALKING' | 'TRANSIT';
    label: string;
    distanceKm: string;
    durationMins: number;
    fromTitle: string;
    toTitle: string;
  }> = [];

  const b1 = Math.round(bearingDegrees(originCoords, entryHub.position));
  steps.push({
    instruction: `Walk ${compassDirection(b1)} (${b1}°) from ${originLabel} to pack transit hub "${entryHub.title}".`,
    distanceText: formatStepDist(walkToKm),
  });
  legs.push({
    mode: 'WALKING',
    label: `Walk to ${entryHub.title}`,
    distanceKm: walkToKm.toFixed(2),
    durationMins: walkToMins,
    fromTitle: originLabel,
    toTitle: entryHub.title,
  });

  if (exitHub.id !== entryHub.id) {
    const b2 = Math.round(bearingDegrees(entryHub.position, exitHub.position));
    steps.push({
      instruction: `Board public transit (${cardLabel}) heading ${compassDirection(b2)} (${b2}°) from ${entryHub.title} to ${exitHub.title} (~${rideMins} min incl. ${BOARDING_BUFFER_MINS}m wait).`,
      distanceText: formatStepDist(transitKm),
    });
    legs.push({
      mode: 'TRANSIT',
      label: `Public Transit (${entryHub.title} → ${exitHub.title})`,
      distanceKm: transitKm.toFixed(2),
      durationMins: rideMins,
      fromTitle: entryHub.title,
      toTitle: exitHub.title,
    });

    const b3 = Math.round(bearingDegrees(exitHub.position, destPin.position));
    steps.push({
      instruction: `Exit at ${exitHub.title} and walk ${compassDirection(b3)} (${b3}°) to ${destPin.title}.`,
      distanceText: formatStepDist(walkFromKm),
    });
    legs.push({
      mode: 'WALKING',
      label: `Final Walk to ${destPin.title}`,
      distanceKm: walkFromKm.toFixed(2),
      durationMins: walkFromMins,
      fromTitle: exitHub.title,
      toTitle: destPin.title,
    });
  } else {
    const b3 = Math.round(bearingDegrees(entryHub.position, destPin.position));
    steps.push({
      instruction: `Connect at ${entryHub.title} (${cardLabel}) and continue ${compassDirection(b3)} (${b3}°) to ${destPin.title}.`,
      distanceText: formatStepDist(walkFromKm),
    });
    legs.push({
      mode: 'TRANSIT',
      label: `Transfer at ${entryHub.title}`,
      distanceKm: walkFromKm.toFixed(2),
      durationMins: rideMins + walkFromMins,
      fromTitle: entryHub.title,
      toTitle: destPin.title,
    });
  }

  steps.push({
    instruction: `Arrive at ${destPin.title}. ${tapNote}.`,
    distanceText: '0 m',
  });

  const usedWaypoints =
    exitHub.id !== entryHub.id ? [entryHub, exitHub, destPin] : [entryHub, destPin];

  return {
    ok: true,
    bearingDeg: overallBearing,
    cardinal: overallCardinal,
    usedWaypoints,
    route: {
      id: `offline_pack_transit_${now}`,
      cityId: pack.cityId,
      originLabel,
      originCoords,
      destLabel: destPin.title,
      destCoords: destPin.position,
      travelMode: 'TRANSIT',
      distanceKm: totalKm.toFixed(2),
      durationMins: totalMins,
      path,
      steps,
      legs,
      estimatedFareLabel: fareLabel,
      transitSummary: `${cardLabel} · Via pack hubs: ${entryHub.title}${exitHub.id !== entryHub.id ? ` → ${exitHub.title}` : ''} (${tapNote})`,
      waypointPinIds: usedWaypoints.map((w) => w.id),
      sourceType: 'offline_pack',
      savedAtMs: now,
      expiresAtMs,
    },
  };
}
