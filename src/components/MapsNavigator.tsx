/// <reference types="google.maps" />
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Accessibility,
  Banknote,
  BookmarkCheck,
  BookmarkPlus,
  Check,
  Download,
  Droplets,
  Footprints,
  GraduationCap,
  Landmark,
  Layers,
  Leaf,
  LocateFixed,
  Lock,
  Navigation,
  Phone,
  Route as RouteIcon,
  Search,
  Share2,
  TrainFront,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import {
  ECO_CO2_GRAMS_PER_KM,
  ESSENTIAL_FACILITIES,
  computeEcoRouteMetrics,
} from '../data/discoveryPassportData';
import {
  INCLUSIVE_FILTER_LABELS,
  TRANSIT_MOBILITY_GUIDES,
  inferInclusiveTagsForListing,
} from '../data/phaseUpgradesData';
import type {
  BookingRecord,
  EssentialFacilityItem,
  InclusiveFilterKey,
  OfflineCityMapPack,
  OfflineMapPin,
  OfflinePinKind,
  OfflineSavedRoute,
  OfflineSavedRouteStep,
  TripPlanRecord,
  VisitedPlaceRecord,
} from '../types';
import {
  bearingDegrees,
  buildCityPinsFromCuratedData,
  calculateOfflinePackDirections,
  compassDirection,
  deleteOfflineCityMapPack,
  deleteOfflineRoute,
  enrichPinWithListingMeta,
  estimateOfflineMinutes,
  formatBytesCompact,
  getOfflineMapsBytes,
  haversineDistanceKm,
  isPackTransitHubPin,
  readOfflineMapPacks,
  readOfflineSavedRoutes,
  saveAllCityMapPacks,
  saveOfflineCityMapPack,
  saveOfflineRoute,
} from '../utils/offlineMapPacks';
import {
  buildShareableTripLink,
  copyDeepLinkToClipboard,
} from '../utils/shareLink';
import { OfflineMapCanvas } from './OfflineMapCanvas';

export const ECO_CARBON_STATS_KEY = 'vg_eco_co2_saved_kg_v1';
export const OFFLINE_ONLY_ROUTING_KEY = 'vg_offline_only_routing_v1';

export interface EcoCarbonStats {
  totalKgSaved: number;
  ecoTripsCount: number;
}

export function readEcoCarbonStats(): EcoCarbonStats {
  if (typeof window === 'undefined') return { totalKgSaved: 0, ecoTripsCount: 0 };
  try {
    const raw = localStorage.getItem(ECO_CARBON_STATS_KEY);
    if (!raw) return { totalKgSaved: 0, ecoTripsCount: 0 };
    const parsed = JSON.parse(raw) as Partial<EcoCarbonStats>;
    return {
      totalKgSaved: Math.max(0, Number(parsed.totalKgSaved ?? 0) || 0),
      ecoTripsCount: Math.max(0, Math.round(Number(parsed.ecoTripsCount ?? 0) || 0)),
    };
  } catch {
    return { totalKgSaved: 0, ecoTripsCount: 0 };
  }
}

export function recordEcoTripSavings(savedKg: number): EcoCarbonStats {
  const current = readEcoCarbonStats();
  const next: EcoCarbonStats = {
    totalKgSaved: Number((current.totalKgSaved + Math.max(0, savedKg)).toFixed(2)),
    ecoTripsCount: current.ecoTripsCount + (savedKg > 0 ? 1 : 0),
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(ECO_CARBON_STATS_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }
  return next;
}

const FACILITY_KINDS: ReadonlyArray<EssentialFacilityItem['category']> = [
  'restroom',
  'water_refill',
  'luggage_locker',
  'accessible_entry',
  'wifi',
  'atm',
  'charging',
];

const FACILITY_CATEGORY_META: Record<
  EssentialFacilityItem['category'],
  { label: string; shortLabel: string }
> = {
  restroom: { label: 'Public Restroom', shortLabel: 'Restroom' },
  water_refill: { label: 'Water Refill Station', shortLabel: 'Water Refill' },
  luggage_locker: { label: 'Luggage Locker', shortLabel: 'Lockers' },
  accessible_entry: { label: 'Step-Free Access', shortLabel: 'Accessible' },
  wifi: { label: 'Free Wi-Fi Zone', shortLabel: 'Free Wi-Fi' },
  atm: { label: 'Verified ATM / Cash', shortLabel: 'ATM' },
  charging: { label: 'USB-C & AC Charging', shortLabel: 'Charging' },
};

interface MapsNavigatorProps {
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  routeTarget: { label: string; coords: { lat: number; lng: number } } | null;
  onQuotaExceeded: () => void;
  mapsApiKey: string;
  language: string;
  isOnline: boolean;
  offlineModeEnabled: boolean;
  bookings?: BookingRecord[];
  tripPlans?: TripPlanRecord[];
  visitedPlaces?: VisitedPlaceRecord[];
  onMapsCacheChange?: () => void;
  onOpenFieldKit?: (view: 'wifi' | 'alerts' | 'ar' | 'passport') => void;
  onBookFromMap?: (pin: OfflineMapPin) => void;
}

interface ComputedRoutePayload {
  originLabel: string;
  originCoords: { lat: number; lng: number };
  destLabel: string;
  destCoords: { lat: number; lng: number };
  travelMode: 'DRIVING' | 'WALKING' | 'TRANSIT' | 'TWO_WHEELER';
  distanceKm: string;
  durationMins: number;
  path: Array<{ lat: number; lng: number }>;
  steps: OfflineSavedRouteStep[];
}

interface LiveGoogleMapPaneProps {
  activeCityCenter: { lat: number; lng: number };
  pins: OfflineMapPin[];
  selectedPin: OfflineMapPin | null;
  onSelectPin: (pin: OfflineMapPin | null) => void;
  onSelectPinForRoute: (pin: OfflineMapPin) => void;
  searchInput: string;
  onSuggestionsChange: (
    suggestions: google.maps.places.AutocompleteSuggestion[]
  ) => void;
  selectSuggestionRef: React.MutableRefObject<
    ((s: google.maps.places.AutocompleteSuggestion) => Promise<void>) | null
  >;
  computeRouteRef: React.MutableRefObject<(() => Promise<void>) | null>;
  originInput: string;
  originCoords: { lat: number; lng: number };
  destInput: string;
  destCoords: { lat: number; lng: number } | null;
  travelMode: 'DRIVING' | 'WALKING' | 'TRANSIT' | 'TWO_WHEELER';
  routeTarget: { label: string; coords: { lat: number; lng: number } } | null;
  offlineOnlyRouting: boolean;
  onCustomPinFound: (pin: OfflineMapPin) => void;
  onRouteComputed: (payload: ComputedRoutePayload) => void;
  onRouteError: (msg: string | null) => void;
  onRouteLoadingChange: (loading: boolean) => void;
  onQuotaExceeded: () => void;
  onBookFromMap?: (pin: OfflineMapPin) => void;
}

const PIN_PALETTE: Record<
  OfflinePinKind,
  { bg: string; border: string; label: string }
> = {
  stay: { bg: '#ea580c', border: '#7c2d12', label: 'Stay' },
  mobility: { bg: '#0284c7', border: '#0c4a6e', label: 'Taxi/Car' },
  aviation: { bg: '#d97706', border: '#78350f', label: 'Airport/Heli' },
  tourist: { bg: '#7c3aed', border: '#4c1d95', label: 'Tourist Site' },
  education: { bg: '#dc2626', border: '#7f1d1d', label: 'Education' },
  booked: { bg: '#059669', border: '#064e3b', label: 'Your Booking' },
  restroom: { bg: '#0d9488', border: '#115e59', label: 'Public Restroom' },
  water_refill: { bg: '#0891b2', border: '#155e75', label: 'Water Refill' },
  luggage_locker: { bg: '#6366f1', border: '#3730a3', label: 'Luggage Locker' },
  accessible_entry: { bg: '#2563eb', border: '#1e40af', label: 'Accessible Entry' },
  wifi: { bg: '#16a34a', border: '#166534', label: 'Free Wi-Fi' },
  atm: { bg: '#7c2d12', border: '#431407', label: 'Verified ATM' },
  charging: { bg: '#d97706', border: '#92400e', label: 'Charging Spot' },
};

function LiveGoogleMapPane({
  activeCityCenter,
  pins,
  selectedPin,
  onSelectPin,
  onSelectPinForRoute,
  searchInput,
  onSuggestionsChange,
  selectSuggestionRef,
  computeRouteRef,
  originInput,
  originCoords,
  destInput,
  destCoords,
  travelMode,
  routeTarget,
  offlineOnlyRouting,
  onCustomPinFound,
  onRouteComputed,
  onRouteError,
  onRouteLoadingChange,
  onQuotaExceeded,
  onBookFromMap,
}: LiveGoogleMapPaneProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  const [hoveredPin, setHoveredPin] = useState<OfflineMapPin | null>(null);

  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (map) {
      map.panTo(activeCityCenter);
      map.setZoom(12);
    }
  }, [map, activeCityCenter]);

  useEffect(() => {
    if (map && routeTarget) {
      map.panTo(routeTarget.coords);
      map.setZoom(14);
    }
  }, [map, routeTarget]);

  // AutocompleteSuggestion.fetchAutocompleteSuggestions (Places API New)
  useEffect(() => {
    if (!placesLib || offlineOnlyRouting || !searchInput.trim()) {
      onSuggestionsChange([]);
      return;
    }

    const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
    if (!sessionTokenRef.current) {
      sessionTokenRef.current = new AutocompleteSessionToken();
    }

    const timer = setTimeout(() => {
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: searchInput,
        sessionToken: sessionTokenRef.current ?? undefined,
      })
        .then(
          (res: { suggestions?: google.maps.places.AutocompleteSuggestion[] }) => {
            onSuggestionsChange(res.suggestions || []);
          }
        )
        .catch((err: unknown) => {
          const msg = String(err);
          if (
            msg.includes('RESOURCE_EXHAUSTED') ||
            msg.includes('OVER_QUERY_LIMIT')
          ) {
            onQuotaExceeded();
          }
          onSuggestionsChange([]);
        });
    }, 260);

    return () => clearTimeout(timer);
  }, [placesLib, offlineOnlyRouting, searchInput, onSuggestionsChange, onQuotaExceeded]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const prediction = suggestion.placePrediction;
      if (!prediction) return;
      try {
        const place = prediction.toPlace();
        await place.fetchFields({
          fields: [
            'displayName',
            'formattedAddress',
            'location',
            'nationalPhoneNumber',
          ],
        });
        sessionTokenRef.current = null;
        onSuggestionsChange([]);

        if (place.location) {
          const coords = {
            lat: place.location.lat(),
            lng: place.location.lng(),
          };
          const label =
            place.displayName || place.formattedAddress || searchInput;
          const pin: OfflineMapPin = {
            id: `custom-${Date.now()}`,
            kind: 'tourist',
            title: label,
            subtitle: place.formattedAddress || 'Global Place Search',
            phone: place.nationalPhoneNumber || '',
            position: coords,
          };
          onCustomPinFound(pin);
          if (map) {
            map.panTo(coords);
            map.setZoom(14);
          }
        }
      } catch (err) {
        const msg = String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT')
        ) {
          onQuotaExceeded();
        }
      }
    },
    [map, onCustomPinFound, onQuotaExceeded, onSuggestionsChange, searchInput]
  );

  useEffect(() => {
    selectSuggestionRef.current = handleSelectSuggestion;
  }, [selectSuggestionRef, handleSelectSuggestion]);

  const clearPolylines = useCallback(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearPolylines();
  }, [clearPolylines]);

  useEffect(() => {
    if (offlineOnlyRouting) {
      clearPolylines();
      onSuggestionsChange([]);
    }
  }, [offlineOnlyRouting, clearPolylines, onSuggestionsChange]);

  const computeRoute = useCallback(async () => {
    if (!routesLib || !map) {
      onRouteError('Maps routing library is still loading.');
      return;
    }
    const target = destCoords || destInput.trim();
    const origin = originInput.trim() || activeCityCenter;
    if (!target) {
      onRouteError('Select a marker or enter a destination.');
      return;
    }

    clearPolylines();
    onRouteLoadingChange(true);
    onRouteError(null);

    try {
      const request = {
        origin,
        destination: target,
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      };

      const routeResponse = await (
        routesLib.Route as unknown as {
          computeRoutes: (req: unknown) => Promise<{
            routes: Array<{
              createPolylines: () => google.maps.Polyline[];
              viewport?: google.maps.LatLngBounds;
              distanceMeters?: number;
              durationMillis?: number;
              legs?: Array<{
                steps?: Array<{
                  instructions?: string;
                  navigationInstruction?: { instructions?: string };
                  distanceMeters?: number;
                  localizedValues?: { distance?: { text?: string } };
                }>;
              }>;
            }>;
          }>;
        }
      ).computeRoutes(request);

      const routes = routeResponse?.routes;
      if (!routes || routes.length === 0) {
        onRouteError(
          'No drivable or transit route found between these points.'
        );
        return;
      }

      const primary = routes[0];
      const newLines = primary.createPolylines();
      const extractedPath: Array<{ lat: number; lng: number }> = [];
      newLines.forEach((line) => {
        line.setOptions({
          strokeColor: '#f97316',
          strokeWeight: 6,
          strokeOpacity: 0.9,
        });
        line.setMap(map);
        try {
          const pts = line.getPath().getArray();
          pts.forEach((pt) => {
            extractedPath.push({ lat: pt.lat(), lng: pt.lng() });
          });
        } catch {
          // Ignore path extraction error if SDK structure differs
        }
      });
      polylinesRef.current = newLines;

      if (primary.viewport) {
        map.fitBounds(primary.viewport);
      }

      const steps: OfflineSavedRouteStep[] = [];
      const firstLegSteps = primary.legs?.[0]?.steps || [];
      firstLegSteps.forEach((st) => {
        const instruction =
          st.navigationInstruction?.instructions || st.instructions || '';
        if (!instruction) return;
        const distText =
          st.localizedValues?.distance?.text ||
          (st.distanceMeters
            ? st.distanceMeters >= 1000
              ? `${(st.distanceMeters / 1000).toFixed(1)} km`
              : `${Math.round(st.distanceMeters)} m`
            : '');
        steps.push({ instruction, distanceText: distText });
      });

      const resolvedDestCoords =
        destCoords ||
        extractedPath[extractedPath.length - 1] ||
        activeCityCenter;
      const resolvedOriginCoords =
        extractedPath[0] || originCoords || activeCityCenter;

      onRouteComputed({
        originLabel: originInput.trim() || 'City Center',
        originCoords: resolvedOriginCoords,
        destLabel: destInput.trim() || 'Destination',
        destCoords: resolvedDestCoords,
        travelMode,
        distanceKm: ((primary.distanceMeters ?? 0) / 1000).toFixed(1),
        durationMins: Math.max(
          1,
          Math.round((primary.durationMillis ?? 0) / 60000)
        ),
        path:
          extractedPath.length >= 2
            ? extractedPath
            : [resolvedOriginCoords, resolvedDestCoords],
        steps,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('OVER_QUERY_LIMIT')
      ) {
        onQuotaExceeded();
      }
      onRouteError(msg || 'Unable to calculate route.');
    } finally {
      onRouteLoadingChange(false);
    }
  }, [
    routesLib,
    map,
    destCoords,
    destInput,
    originInput,
    originCoords,
    activeCityCenter,
    travelMode,
    clearPolylines,
    onRouteLoadingChange,
    onRouteError,
    onRouteComputed,
    onQuotaExceeded,
  ]);

  useEffect(() => {
    computeRouteRef.current = computeRoute;
  }, [computeRouteRef, computeRoute]);

  return (
    <GoogleMap
      mapId="DEMO_MAP_ID"
      defaultCenter={activeCityCenter}
      defaultZoom={12}
      gestureHandling="greedy"
      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
      style={{ width: '100%', height: '100%' }}
    >
      {pins.map((pin) => {
        const palette = PIN_PALETTE[pin.kind];
        return (
          <AdvancedMarker
            key={pin.id}
            position={pin.position}
            title={pin.title}
            onClick={() => {
              onSelectPin(pin);
              onSelectPinForRoute(pin);
            }}
          >
            <div
              onMouseEnter={() => setHoveredPin(pin)}
              onMouseLeave={() =>
                setHoveredPin((curr) => (curr?.id === pin.id ? null : curr))
              }
              className="cursor-pointer transition-transform hover:scale-110"
            >
              <Pin
                background={palette.bg}
                borderColor={palette.border}
                glyphColor="#ffffff"
              />
            </div>
          </AdvancedMarker>
        );
      })}

      {hoveredPin && hoveredPin.id !== selectedPin?.id && (
        <AdvancedMarker position={hoveredPin.position} zIndex={60}>
          <div className="pointer-events-none -translate-y-12 px-2.5 py-1.5 rounded-lg bg-neutral-950/95 text-white border border-orange-500/45 shadow-xl min-w-[170px] max-w-[240px]">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-orange-400">
              {PIN_PALETTE[hoveredPin.kind].label}
              {hoveredPin.ratingLabel ? ` · ${hoveredPin.ratingLabel}` : ''}
            </div>
            <div className="text-xs font-bold leading-snug truncate">
              {hoveredPin.title}
            </div>
            <div className="text-[10px] text-neutral-300 truncate mt-0.5">
              {hoveredPin.nightlyRateUsd
                ? `$${hoveredPin.nightlyRateUsd}/night`
                : hoveredPin.priceUsd
                  ? `$${hoveredPin.priceUsd}`
                  : hoveredPin.subtitle}
              {(hoveredPin.bookable ||
                hoveredPin.kind === 'stay' ||
                hoveredPin.kind === 'mobility' ||
                hoveredPin.kind === 'aviation') &&
                ' · Click to Book'}
            </div>
          </div>
        </AdvancedMarker>
      )}

      {selectedPin && (() => {
        const isBookable = Boolean(
          selectedPin.bookable ||
            selectedPin.kind === 'stay' ||
            selectedPin.kind === 'mobility' ||
            selectedPin.kind === 'aviation'
        );
        const distFromRefKm = haversineDistanceKm(originCoords, selectedPin.position);
        return (
          <InfoWindow
            position={selectedPin.position}
            onCloseClick={() => onSelectPin(null)}
          >
            <div className="p-1 max-w-xs text-neutral-950 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-orange-600">
                <span>
                  {PIN_PALETTE[selectedPin.kind].label}
                  {selectedPin.ratingLabel ? ` · ${selectedPin.ratingLabel}` : ''}
                </span>
                <span className="font-mono text-neutral-500 tabular-nums">
                  {distFromRefKm.toFixed(1)} km away
                </span>
              </div>
              <div className="text-sm font-bold leading-snug">
                {selectedPin.title}
              </div>
              <div className="text-xs text-neutral-600 leading-relaxed">
                {selectedPin.subtitle}
              </div>
              {(selectedPin.nightlyRateUsd || selectedPin.priceUsd) && (
                <div className="text-xs font-mono font-bold text-emerald-700 tabular-nums">
                  {selectedPin.nightlyRateUsd
                    ? `From $${selectedPin.nightlyRateUsd}/night`
                    : `From $${selectedPin.priceUsd}`}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {isBookable && onBookFromMap && (
                  <button
                    type="button"
                    onClick={() => onBookFromMap(selectedPin)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded cursor-pointer"
                  >
                    <span>Book Now</span>
                  </button>
                )}
                {selectedPin.phone && (
                  <a
                    href={`tel:${selectedPin.phone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-neutral-100 rounded text-neutral-800"
                  >
                    <Phone className="w-3 h-3" />
                    Call
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onSelectPinForRoute(selectedPin);
                    if (!offlineOnlyRouting) {
                      void computeRoute();
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-orange-600 text-white rounded cursor-pointer"
                >
                  <Navigation className="w-3 h-3" />
                  <span>{offlineOnlyRouting ? 'Route (Pack Only)' : 'Route Here'}</span>
                </button>
              </div>
            </div>
          </InfoWindow>
        );
      })()}
    </GoogleMap>
  );
}

export function MapsNavigator({
  selectedCityId,
  onSelectCity,
  routeTarget,
  onQuotaExceeded,
  mapsApiKey,
  language,
  isOnline,
  offlineModeEnabled,
  bookings = [],
  tripPlans = [],
  visitedPlaces = [],
  onMapsCacheChange,
  onOpenFieldKit,
  onBookFromMap,
}: MapsNavigatorProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [savedPacks, setSavedPacks] = useState<
    Record<string, OfflineCityMapPack>
  >(() => readOfflineMapPacks());
  const [savedRoutes, setSavedRoutes] = useState<OfflineSavedRoute[]>(() =>
    readOfflineSavedRoutes()
  );
  const [useOfflineMap, setUseOfflineMap] = useState<boolean>(
    () => !isOnline || !mapsApiKey
  );
  const [offlineOnlyRouting, setOfflineOnlyRouting] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(OFFLINE_ONLY_ROUTING_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);

  const [layerFilter, setLayerFilter] = useState<
    | 'all'
    | 'stay'
    | 'mobility'
    | 'aviation'
    | 'tourist'
    | 'education'
    | 'booked'
    | 'facilities'
    | EssentialFacilityItem['category']
  >('all');
  const [inclusiveFilter, setInclusiveFilter] = useState<'all' | InclusiveFilterKey>('all');
  const [selectedPin, setSelectedPin] = useState<OfflineMapPin | null>(null);
  const [ecoStats, setEcoStats] = useState<EcoCarbonStats>(() => readEcoCarbonStats());

  // Search state (online Google Places New + offline pin filter)
  const [searchInput, setSearchInput] = useState('');
  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [customPinsByCity, setCustomPinsByCity] = useState<
    Record<string, OfflineMapPin[]>
  >({});

  // Route calculator state
  const [originInput, setOriginInput] = useState(`${activeCity.city} Central`);
  const [originCoords, setOriginCoords] = useState<{
    lat: number;
    lng: number;
  }>(activeCity.center);
  const [destInput, setDestInput] = useState('');
  const [destCoords, setDestCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [travelMode, setTravelMode] = useState<
    'DRIVING' | 'WALKING' | 'TRANSIT' | 'TWO_WHEELER'
  >('DRIVING');
  const [routeSummary, setRouteSummary] = useState<{
    distanceKm: string;
    durationMins: number;
    bearingText?: string;
    offlineCalculated?: boolean;
    offlinePackOnly?: boolean;
    estimatedFareLabel?: string;
    transitSummary?: string;
  } | null>(null);
  const [lastComputedPayload, setLastComputedPayload] =
    useState<ComputedRoutePayload | null>(null);
  const [activeSavedRoute, setActiveSavedRoute] =
    useState<OfflineSavedRoute | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Offline Pack-Only Directions (Walking & Public Transport)
  const [packDirectionMode, setPackDirectionMode] = useState<'WALKING' | 'TRANSIT'>(
    'WALKING'
  );
  const [packOriginPinId, setPackOriginPinId] = useState<string>('__center__');
  const [packDestPinId, setPackDestPinId] = useState<string>('');

  // Live satellite GPS tracking (works both online & offline)
  const [gpsCoords, setGpsCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [gpsTracking, setGpsTracking] = useState(false);
  const watchIdRef = useRef<number | null>(null);

  const selectSuggestionRef = useRef<
    ((s: google.maps.places.AutocompleteSuggestion) => Promise<void>) | null
  >(null);
  const computeRouteRef = useRef<(() => Promise<void>) | null>(null);

  // Switch automatically into offline map view when internet drops
  useEffect(() => {
    if (!isOnline || !mapsApiKey) {
      setUseOfflineMap(true);
    }
  }, [isOnline, mapsApiKey]);

  // Reset default origin whenever active city changes
  useEffect(() => {
    setOriginInput(`${activeCity.city} Central`);
    setOriginCoords(activeCity.center);
    setSelectedPin(null);
    setActiveSavedRoute(null);
    setRouteSummary(null);
    setRouteError(null);
    setPackOriginPinId('__center__');
    const cityPack = savedPacks[selectedCityId];
    setPackDestPinId(cityPack?.pins[0]?.id || '');
  }, [activeCity, selectedCityId, savedPacks]);

  // Pre-fill route target when launched from Explore / Hotels / Flights / Offline Vault
  useEffect(() => {
    if (routeTarget) {
      setDestInput(routeTarget.label);
      setDestCoords(routeTarget.coords);
    }
  }, [routeTarget]);

  // Cleanup geolocation watch on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(
        OFFLINE_ONLY_ROUTING_KEY,
        offlineOnlyRouting ? 'true' : 'false'
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [offlineOnlyRouting]);

  const currentSavedPack = savedPacks[selectedCityId] || null;
  const isOfflineRender = !isOnline || !mapsApiKey || useOfflineMap;
  const isRoutingRestrictedToPack = offlineOnlyRouting || isOfflineRender;

  // Source pins strictly from Saved Offline Pack when Offline-Only Routing is enabled,
  // or fall back to live curated data when online and unrestricted.
  const pins = useMemo(() => {
    const basePins = offlineOnlyRouting
      ? currentSavedPack?.pins || []
      : currentSavedPack
        ? currentSavedPack.pins
        : buildCityPinsFromCuratedData(selectedCityId, bookings);
    const sessionCustom = offlineOnlyRouting ? [] : customPinsByCity[selectedCityId] || [];

    const mergedById: Record<string, OfflineMapPin> = {};
    [...basePins, ...sessionCustom].forEach((p) => {
      mergedById[p.id] = enrichPinWithListingMeta(p);
    });

    const queryLower = searchInput.trim().toLowerCase();
    return Object.values(mergedById).filter((p) => {
      if (layerFilter === 'facilities') {
        if (!FACILITY_KINDS.includes(p.kind as EssentialFacilityItem['category'])) {
          return false;
        }
      } else if (layerFilter !== 'all' && p.kind !== layerFilter) {
        return false;
      }
      if (inclusiveFilter !== 'all') {
        const pinText = `${p.title} ${p.subtitle} ${p.kind}`;
        const inferred = inferInclusiveTagsForListing(pinText);
        if (p.kind === 'accessible_entry' && !inferred.includes('wheelchair')) {
          inferred.push('wheelchair');
        }
        if (!inferred.includes(inclusiveFilter)) {
          return false;
        }
      }
      if ((isOfflineRender || offlineOnlyRouting) && queryLower) {
        return (
          p.title.toLowerCase().includes(queryLower) ||
          p.subtitle.toLowerCase().includes(queryLower)
        );
      }
      return true;
    });
  }, [
    offlineOnlyRouting,
    currentSavedPack,
    selectedCityId,
    bookings,
    customPinsByCity,
    layerFilter,
    inclusiveFilter,
    isOfflineRender,
    searchInput,
  ]);

  const cityFacilities = useMemo(
    () => ESSENTIAL_FACILITIES.filter((f) => f.cityId === selectedCityId),
    [selectedCityId]
  );

  const cityTransitGuide = useMemo(
    () =>
      TRANSIT_MOBILITY_GUIDES.find((g) => g.cityId === selectedCityId) ||
      TRANSIT_MOBILITY_GUIDES[0],
    [selectedCityId]
  );

  const activeRouteEco = useMemo(() => {
    if (!routeSummary) return null;
    const dist = parseFloat(routeSummary.distanceKm) || 0;
    return computeEcoRouteMetrics(dist, travelMode);
  }, [routeSummary, travelMode]);

  const citySavedRoutes = useMemo(
    () => savedRoutes.filter((r) => r.cityId === selectedCityId),
    [savedRoutes, selectedCityId]
  );

  const handleSaveCurrentCityMap = () => {
    const customPins = customPinsByCity[selectedCityId] || [];
    const pack = saveOfflineCityMapPack({
      cityId: selectedCityId,
      bookings,
      extraCustomPins: customPins,
    });
    if (pack) {
      setSavedPacks(readOfflineMapPacks());
      onMapsCacheChange?.();
      setOfflineNotice(
        `Saved ${pack.city} offline map (${pack.pins.length} pins, ${formatBytesCompact(
          getOfflineMapsBytes()
        )} total). Ready for no-internet navigation.`
      );
    }
  };

  const handleSaveAllCities = () => {
    const all = saveAllCityMapPacks(bookings);
    setSavedPacks(all);
    onMapsCacheChange?.();
    setOfflineNotice(
      `Saved offline maps for all ${Object.keys(all).length} global cities (${formatBytesCompact(
        getOfflineMapsBytes()
      )} total).`
    );
  };

  const handleDeleteCurrentCityMap = () => {
    deleteOfflineCityMapPack(selectedCityId);
    setSavedPacks(readOfflineMapPacks());
    onMapsCacheChange?.();
    setOfflineNotice(`Removed saved offline map pack for ${activeCity.city}.`);
  };

  const handleSaveLastRouteOffline = (overridePayload?: ComputedRoutePayload) => {
    const payload = overridePayload || lastComputedPayload;
    if (!payload) return;
    const saved = saveOfflineRoute({
      cityId: selectedCityId,
      ...payload,
    });
    setSavedRoutes(readOfflineSavedRoutes());
    setActiveSavedRoute(saved);
    onMapsCacheChange?.();
    setOfflineNotice(
      `Saved route to "${saved.destLabel}" (${saved.distanceKm} km) for offline navigation.`
    );
  };

  const cityPackTransitHubs = useMemo(
    () => (currentSavedPack ? currentSavedPack.pins.filter(isPackTransitHubPin) : []),
    [currentSavedPack]
  );

  const handleCalculatePackDirections = useCallback(
    (
      requestedMode: 'WALKING' | 'TRANSIT' | 'TWO_WHEELER' | 'DRIVING',
      override?: {
        destPinId?: string;
        destQuery?: string;
        destCoords?: { lat: number; lng: number };
        originPinId?: string;
      }
    ) => {
      if (!currentSavedPack) {
        setRouteError(
          `Offline pack for ${activeCity.city} is not downloaded yet. Tap "Save Map Offline" first to compute directions from downloaded pack data.`
        );
        return;
      }

      const resolvedOriginId = override?.originPinId ?? packOriginPinId;
      const useGpsOrigin = resolvedOriginId === '__gps__' && gpsCoords !== null;
      const result = calculateOfflinePackDirections({
        pack: currentSavedPack,
        mode: requestedMode,
        originPinId:
          resolvedOriginId !== '__center__' && resolvedOriginId !== '__gps__'
            ? resolvedOriginId
            : undefined,
        originCoords: useGpsOrigin
          ? gpsCoords!
          : resolvedOriginId === '__center__'
            ? currentSavedPack.center
            : undefined,
        originLabel: useGpsOrigin ? 'Live Device GPS' : `${currentSavedPack.city} Pack Center`,
        destPinId: override?.destPinId ?? (packDestPinId || undefined),
        destQuery: override?.destQuery ?? (destInput.trim() || undefined),
        destCoords: override?.destCoords ?? (destCoords || undefined),
        transitGuide: {
          localTransitCardName: cityTransitGuide.localTransitCardName,
          tapToPaySupported: cityTransitGuide.tapToPaySupported,
          routeExamples: cityTransitGuide.routeExamples,
        },
      });

      if (!result.ok) {
        setRouteError(result.error);
        return;
      }

      const { route, bearingDeg, cardinal } = result;
      if (requestedMode === 'WALKING' || requestedMode === 'TRANSIT') {
        setPackDirectionMode(requestedMode);
      }
      setTravelMode(requestedMode);
      setUseOfflineMap(true);
      setOriginInput(route.originLabel);
      setOriginCoords(route.originCoords);
      setDestInput(route.destLabel);
      setDestCoords(route.destCoords);
      setActiveSavedRoute(route);
      setLastComputedPayload({
        originLabel: route.originLabel,
        originCoords: route.originCoords,
        destLabel: route.destLabel,
        destCoords: route.destCoords,
        travelMode: requestedMode,
        distanceKm: route.distanceKm,
        durationMins: route.durationMins,
        path: route.path,
        steps: route.steps,
      });
      setRouteError(null);
      setRouteSummary({
        distanceKm: route.distanceKm,
        durationMins: route.durationMins,
        bearingText: `Head ${cardinal} (${bearingDeg}°)` ,
        offlineCalculated: true,
        offlinePackOnly: true,
        estimatedFareLabel: route.estimatedFareLabel,
        transitSummary: route.transitSummary,
      });

      const eco = computeEcoRouteMetrics(parseFloat(route.distanceKm) || 0, requestedMode);
      if (eco.savedVsCarKg > 0) {
        setEcoStats(recordEcoTripSavings(eco.savedVsCarKg));
      }
    },
    [
      currentSavedPack,
      activeCity.city,
      packOriginPinId,
      packDestPinId,
      gpsCoords,
      destInput,
      destCoords,
      cityTransitGuide,
    ]
  );

  const handleComputeOfflineDirectRoute = useCallback(
    (overrideDest?: { label: string; coords: { lat: number; lng: number } }) => {
      if (!currentSavedPack) {
        setRouteError(
          `Offline pack for ${activeCity.city} is not downloaded. Save the city pack offline first to compute directions without internet.`
        );
        return;
      }

      const targetCoords = overrideDest?.coords || destCoords;
      const targetLabel = overrideDest?.label || destInput.trim();

      // Strictly use downloaded offline pack graph when Offline-Only Routing is enabled
      // or for Walking / Public Transit directions
      if (
        offlineOnlyRouting ||
        travelMode === 'WALKING' ||
        travelMode === 'TRANSIT'
      ) {
        handleCalculatePackDirections(travelMode, {
          destCoords: targetCoords || undefined,
          destQuery: targetLabel || undefined,
        });
        return;
      }

      // Check cached exact routes first
      if (targetCoords) {
        const matchingSaved = citySavedRoutes.find(
          (r) =>
            r.travelMode === travelMode &&
            (r.destLabel.toLowerCase() === targetLabel.toLowerCase() ||
              haversineDistanceKm(r.destCoords, targetCoords) < 0.15)
        );
        if (matchingSaved) {
          setActiveSavedRoute(matchingSaved);
          setRouteError(null);
          setRouteSummary({
            distanceKm: matchingSaved.distanceKm,
            durationMins: matchingSaved.durationMins,
            offlineCalculated: true,
            offlinePackOnly: matchingSaved.sourceType === 'offline_pack',
          });
          return;
        }
      }

      // Match destination strictly inside downloaded offline map pack pins
      const packPin =
        (targetCoords
          ? currentSavedPack.pins.find((p) => haversineDistanceKm(p.position, targetCoords) < 0.08)
          : undefined) ||
        (targetLabel
          ? currentSavedPack.pins.find((p) =>
              p.title.toLowerCase().includes(targetLabel.toLowerCase())
            )
          : undefined);

      if (!packPin) {
        setRouteError(
          `No matching pin in downloaded ${currentSavedPack.city} offline pack. Pick a destination pin from the pack.`
        );
        return;
      }

      setDestCoords(packPin.position);
      setDestInput(packPin.title);
      setActiveSavedRoute(null);
      const start = gpsCoords || originCoords;
      const km = haversineDistanceKm(start, packPin.position);
      const brg = Math.round(bearingDegrees(start, packPin.position));
      const dir = compassDirection(brg);
      const mins = estimateOfflineMinutes(km, travelMode);
      setRouteError(null);
      setRouteSummary({
        distanceKm: km.toFixed(2),
        durationMins: mins,
        bearingText: `Head ${dir} (${brg}°)` ,
        offlineCalculated: true,
      });
      const eco = computeEcoRouteMetrics(km, travelMode);
      if (eco.savedVsCarKg > 0) {
        setEcoStats(recordEcoTripSavings(eco.savedVsCarKg));
      }
    },
    [
      currentSavedPack,
      activeCity.city,
      destCoords,
      destInput,
      offlineOnlyRouting,
      travelMode,
      handleCalculatePackDirections,
      citySavedRoutes,
      gpsCoords,
      originCoords,
    ]
  );

  const handleToggleGpsTracking = () => {
    if (!navigator.geolocation) {
      setRouteError('Device GPS / geolocation is unavailable.');
      return;
    }
    if (gpsTracking && watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
      setGpsTracking(false);
      return;
    }

    setRouteError(null);
    setGpsTracking(true);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        setGpsCoords(coords);
        setOriginCoords(coords);
        setOriginInput(`GPS: ${coords.lat}, ${coords.lng}`);
      },
      () => {
        setGpsTracking(false);
        setRouteError(
          'Location permission denied. Tap any city pin to set a starting point.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  };

  const handleUseMyLocationOnce = () => {
    if (!navigator.geolocation) {
      setRouteError('Browser geolocation is unavailable.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        setGpsCoords(coords);
        setOriginCoords(coords);
        setOriginInput(`${coords.lat}, ${coords.lng}`);
      },
      () => {
        setRouteError('Location permission denied. Enter a starting point manually.');
      }
    );
  };

  const handleToggleOfflineOnlyRouting = useCallback(() => {
    setOfflineOnlyRouting((prev) => {
      const next = !prev;
      setSuggestions([]);
      setRouteError(null);
      if (next) {
        // Clear any live/non-pack cached route when locking strictly to downloaded city packs
        if (activeSavedRoute && activeSavedRoute.sourceType !== 'offline_pack') {
          setActiveSavedRoute(null);
          setRouteSummary(null);
        } else if (routeSummary && !routeSummary.offlinePackOnly) {
          setRouteSummary(null);
        }
        setLastComputedPayload(null);
        if (!currentSavedPack) {
          setSelectedPin(null);
          setOfflineNotice(
            `Offline-Only Routing enabled — download the ${activeCity.city} map pack to compute routes.`
          );
        } else {
          setOfflineNotice(
            `Offline-Only Routing enabled — pathfinding locked to ${currentSavedPack.city} pack (${currentSavedPack.pins.length} pins).`
          );
        }
      } else {
        setOfflineNotice(
          isOnline && mapsApiKey
            ? 'Offline-Only Routing turned off — live Google routing available alongside offline packs.'
            : 'Offline-Only Routing turned off — offline device map view remains active.'
        );
      }
      return next;
    });
  }, [activeSavedRoute, routeSummary, currentSavedPack, activeCity.city, isOnline, mapsApiKey]);

  const handleRouteSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isRoutingRestrictedToPack || !computeRouteRef.current) {
      handleComputeOfflineDirectRoute();
      return;
    }
    await computeRouteRef.current();
  };

  const handleRouteComputed = useCallback(
    (payload: ComputedRoutePayload) => {
      setLastComputedPayload(payload);
      setRouteSummary({
        distanceKm: payload.distanceKm,
        durationMins: payload.durationMins,
        offlineCalculated: false,
      });
      const eco = computeEcoRouteMetrics(
        parseFloat(payload.distanceKm) || 0,
        payload.travelMode
      );
      if (eco.savedVsCarKg > 0) {
        setEcoStats(recordEcoTripSavings(eco.savedVsCarKg));
      }
      if (offlineModeEnabled) {
        const saved = saveOfflineRoute({
          cityId: selectedCityId,
          ...payload,
        });
        setSavedRoutes(readOfflineSavedRoutes());
        setActiveSavedRoute(saved);
        onMapsCacheChange?.();
      }
    },
    [offlineModeEnabled, selectedCityId, onMapsCacheChange]
  );

  const handleCustomPinFound = useCallback(
    (pin: OfflineMapPin) => {
      if (offlineOnlyRouting) {
        setRouteError(
          `Offline-Only Routing is active. Select a destination inside the downloaded ${activeCity.city} map pack.`
        );
        return;
      }
      setCustomPinsByCity((prev) => ({
        ...prev,
        [selectedCityId]: [pin, ...(prev[selectedCityId] || [])].slice(0, 10),
      }));
      setSelectedPin(pin);
      setDestInput(pin.title);
      setDestCoords(pin.position);
      setSearchInput(pin.title);
    },
    [offlineOnlyRouting, activeCity.city, selectedCityId]
  );

  const handleSelectPinForRoute = useCallback(
    (pin: OfflineMapPin) => {
      if (offlineOnlyRouting && !currentSavedPack) {
        setRouteError(
          `Offline-Only Routing requires the downloaded ${activeCity.city} map pack. Tap "Save Map Offline" first.`
        );
        return;
      }
      if (
        offlineOnlyRouting &&
        currentSavedPack &&
        !currentSavedPack.pins.some((p) => p.id === pin.id)
      ) {
        setRouteError(
          `"${pin.title}" is not inside the downloaded ${currentSavedPack.city} offline pack.`
        );
        return;
      }
      setSelectedPin(pin);
      setDestInput(pin.title);
      setDestCoords(pin.position);
      if (currentSavedPack?.pins.some((p) => p.id === pin.id)) {
        setPackDestPinId(pin.id);
      }
      if (isRoutingRestrictedToPack) {
        handleComputeOfflineDirectRoute({
          label: pin.title,
          coords: pin.position,
        });
      }
    },
    [
      offlineOnlyRouting,
      currentSavedPack,
      activeCity.city,
      isRoutingRestrictedToPack,
      handleComputeOfflineDirectRoute,
    ]
  );

  const [shareCopied, setShareCopied] = useState(false);
  const [shareNotice, setShareNotice] = useState<string | null>(null);

  const handleShareMap = async () => {
    const activeRoutePin = selectedPin
      ? { label: selectedPin.title, coords: selectedPin.position }
      : destCoords && destInput.trim()
        ? { label: destInput.trim(), coords: destCoords }
        : routeTarget;

    const { url, itineraryCount, savedPlacesCount } = buildShareableTripLink({
      tab: 'maps',
      cityId: selectedCityId,
      tripPlans,
      visitedPlaces,
      bookings,
      extraPlaceNames: [
        ...(selectedPin ? [selectedPin.title] : []),
        ...citySavedRoutes.slice(0, 3).map((r) => r.destLabel),
      ],
      route: activeRoutePin,
    });

    try {
      await copyDeepLinkToClipboard(url);
      setShareCopied(true);
      setShareNotice(
        `Map deep link copied (${itineraryCount} itinerary ${
          itineraryCount === 1 ? 'item' : 'items'
        }, ${savedPlacesCount} saved ${savedPlacesCount === 1 ? 'place' : 'places'}).`
      );
      window.setTimeout(() => setShareCopied(false), 2600);
    } catch (err) {
      setShareCopied(false);
      setShareNotice(
        err instanceof Error ? err.message : 'Unable to copy share link.'
      );
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Navigation, Offline Packs & Search Controls */}
      <aside className="lg:col-span-4 space-y-4">
        {/* Offline Map Pack Controls */}
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-neutral-950 dark:text-white">
              {isOfflineRender ? (
                <WifiOff className="w-4 h-4 text-orange-500 shrink-0" />
              ) : (
                <Wifi className="w-4 h-4 text-emerald-500 shrink-0" />
              )}
              <span>Offline Navigation Maps</span>
            </div>

            <button
              type="button"
              disabled={!isOnline || !mapsApiKey}
              onClick={() => setUseOfflineMap((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer disabled:opacity-60 ${
                isOfflineRender
                  ? 'bg-orange-600 text-white'
                  : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-800'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>{isOfflineRender ? 'Offline Map On' : 'Use Offline Map'}</span>
            </button>
          </div>

          {/* Dedicated Offline-Only Routing Toggle */}
          <div
            className={`p-2.5 rounded-lg border transition-colors flex items-center justify-between gap-3 ${
              offlineOnlyRouting
                ? 'border-orange-500/45 bg-orange-50/80 dark:bg-orange-950/35'
                : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-black/60'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-950 dark:text-neutral-100">
                <Lock
                  className={`w-3.5 h-3.5 shrink-0 ${
                    offlineOnlyRouting
                      ? 'text-orange-600 dark:text-orange-400'
                      : 'text-neutral-400'
                  }`}
                />
                <span>Offline-Only Routing</span>
                {offlineOnlyRouting && (
                  <span className="px-1.5 py-0.5 rounded bg-orange-600 text-white text-[10px] font-mono">
                    ON
                  </span>
                )}
              </div>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-snug mt-0.5">
                {offlineOnlyRouting
                  ? currentSavedPack
                    ? `Pathfinding restricted to ${currentSavedPack.city} downloaded pack (${currentSavedPack.pins.length} pins).`
                    : `${activeCity.city} pack not downloaded — pathfinding locked until saved.`
                  : `Restrict all pathfinding strictly to downloaded ${activeCity.city} map packs.`}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={offlineOnlyRouting}
              aria-label="Offline-Only Routing"
              onClick={handleToggleOfflineOnlyRouting}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 ${
                offlineOnlyRouting
                  ? 'bg-orange-600 border-orange-600'
                  : 'bg-neutral-300 dark:bg-neutral-700 border-neutral-300 dark:border-neutral-600'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  offlineOnlyRouting ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="text-[11px] text-neutral-600 dark:text-neutral-400 flex items-center justify-between gap-2">
            <span>
              {currentSavedPack ? (
                <span className="text-emerald-700 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  {activeCity.city} saved ({currentSavedPack.pins.length} pins)
                </span>
              ) : (
                <span>
                  {activeCity.city} map not saved yet
                </span>
              )}
            </span>
            <span className="font-mono text-neutral-500 tabular-nums">
              {Object.keys(savedPacks).length} cities ·{' '}
              {formatBytesCompact(getOfflineMapsBytes())}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveCurrentCityMap}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {currentSavedPack ? 'Update City Map' : 'Save Map Offline'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleSaveAllCities}
              className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
            >
              Save All ({GLOBAL_CITIES.length})
            </button>

            {currentSavedPack && (
              <button
                type="button"
                onClick={handleDeleteCurrentCityMap}
                aria-label={`Delete saved offline map for ${activeCity.city}`}
                className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:text-red-500 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {offlineNotice && (
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 leading-snug">
              {offlineNotice}
            </p>
          )}

          {onOpenFieldKit && (
            <div className="pt-2 border-t border-neutral-100 dark:border-orange-500/15 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onOpenFieldKit('ar')}
                className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:border-orange-500 cursor-pointer"
              >
                AR Viewfinder
              </button>
              <button
                type="button"
                onClick={() => onOpenFieldKit('wifi')}
                className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:border-orange-500 cursor-pointer"
              >
                Wi-Fi Hotspots
              </button>
              <button
                type="button"
                onClick={() => onOpenFieldKit('alerts')}
                className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:border-orange-500 cursor-pointer"
              >
                Live Alerts
              </button>
              <button
                type="button"
                onClick={() => onOpenFieldKit('passport')}
                className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:border-orange-500 cursor-pointer"
              >
                Passport &amp; Quests
              </button>
            </div>
          )}
        </div>

        {/* City Hub, Search, Filters & Directions */}
        <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
              Worldwide Navigator
            </h2>
            <div className="flex items-center gap-2">
              <select
                value={selectedCityId}
                onChange={(e) => onSelectCity(e.target.value)}
                aria-label="City hub"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
              >
                {GLOBAL_CITIES.map((c) => (
                  <option
                    key={c.id}
                    value={c.id}
                    className="bg-white dark:bg-neutral-950"
                  >
                    {c.city}
                    {savedPacks[c.id] ? ' (Offline Ready)' : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  void handleShareMap();
                }}
                aria-label="Share map itinerary and saved places link"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  shareCopied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white'
                }`}
              >
                {shareCopied ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{shareCopied ? 'Copied!' : 'Share'}</span>
              </button>
            </div>
          </div>

          {shareNotice && (
            <div className="px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-950/30 text-[11px] text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
              <span>{shareNotice}</span>
              <button
                type="button"
                onClick={() => setShareNotice(null)}
                className="underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Search Bar (Live Places New when online & unrestricted; Saved Pin Search when offline/pack-locked) */}
          <div className="relative">
            <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
              {isRoutingRestrictedToPack
                ? 'Search Downloaded Offline Pack Pins'
                : 'Search Any Place Anywhere on Earth'}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  isRoutingRestrictedToPack
                    ? 'Filter downloaded city pack pins...'
                    : 'Search airports, landmarks, universities...'
                }
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
              />
            </div>

            {!isRoutingRestrictedToPack && suggestions.length > 0 && (
              <ul className="absolute z-30 mt-1 w-full rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 shadow-lg max-h-56 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
                {suggestions.map((s, idx) => (
                  <li key={s.placePrediction?.placeId || idx}>
                    <button
                      type="button"
                      onClick={() => {
                        void selectSuggestionRef.current?.(s);
                      }}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-orange-50 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-200 cursor-pointer"
                    >
                      {s.placePrediction?.text?.text}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Layer Filter Buttons */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Pins' },
                  { id: 'booked', label: 'Booked' },
                  { id: 'stay', label: 'Stays' },
                  { id: 'mobility', label: 'Taxis & Cars' },
                  { id: 'aviation', label: 'Airports' },
                  { id: 'tourist', label: 'Tourist Sites' },
                  { id: 'education', label: 'Education' },
                  { id: 'facilities', label: 'Essential Facilities' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLayerFilter(f.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    layerFilter === f.id
                      ? 'bg-orange-600 text-white'
                      : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'restroom', label: 'Restrooms' },
                  { id: 'water_refill', label: 'Water Refills' },
                  { id: 'luggage_locker', label: 'Lockers' },
                  { id: 'accessible_entry', label: 'Accessible' },
                  { id: 'wifi', label: 'Wi-Fi' },
                  { id: 'atm', label: 'ATMs' },
                  { id: 'charging', label: 'Charging' },
                ] as const
              ).map((fac) => (
                <button
                  key={fac.id}
                  type="button"
                  onClick={() =>
                    setLayerFilter((prev) => (prev === fac.id ? 'facilities' : fac.id))
                  }
                  className={`px-2 py-0.5 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    layerFilter === fac.id
                      ? 'border-teal-600 bg-teal-600 text-white'
                      : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-600 dark:text-neutral-400 hover:border-teal-500'
                  }`}
                >
                  {fac.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 pt-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mr-1">
                Inclusive:
              </span>
              {(Object.keys(INCLUSIVE_FILTER_LABELS) as InclusiveFilterKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    setInclusiveFilter((prev) => (prev === key ? 'all' : key))
                  }
                  className={`px-2 py-0.5 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    inclusiveFilter === key
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-600 dark:text-neutral-400 hover:border-indigo-400'
                  }`}
                >
                  {INCLUSIVE_FILTER_LABELS[key]}
                </button>
              ))}
            </div>
          </div>

          {/* Offline-Pack-Only Walking & Public Transport Directions */}
          <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-950/20 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                <RouteIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Offline Pack Walk &amp; Transit Router</span>
              </div>
              {currentSavedPack ? (
                <span className="px-2 py-0.5 rounded bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 text-[10px] font-mono tabular-nums">
                  {currentSavedPack.pins.length} pins · {cityPackTransitHubs.length} hubs
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-mono">
                  Pack Required
                </span>
              )}
            </div>

            {!currentSavedPack ? (
              <div className="space-y-2">
                <p className="text-[11px] text-amber-900 dark:text-amber-200 leading-snug">
                  Download the <strong>{activeCity.city}</strong> offline map pack first to calculate walking and public transport directions strictly from downloaded pack data.
                </p>
                <button
                  type="button"
                  onClick={handleSaveCurrentCityMap}
                  className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download {activeCity.city} Pack for Offline Routing</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPackDirectionMode('WALKING');
                      setTravelMode('WALKING');
                    }}
                    className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 border cursor-pointer transition-colors ${
                      packDirectionMode === 'WALKING'
                        ? 'bg-orange-600 border-orange-600 text-white'
                        : 'bg-white dark:bg-black border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200'
                    }`}
                  >
                    <Footprints className="w-3.5 h-3.5" />
                    <span>Walk (Pack)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPackDirectionMode('TRANSIT');
                      setTravelMode('TRANSIT');
                    }}
                    className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 border cursor-pointer transition-colors ${
                      packDirectionMode === 'TRANSIT'
                        ? 'bg-sky-600 border-sky-600 text-white'
                        : 'bg-white dark:bg-black border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-200'
                    }`}
                  >
                    <TrainFront className="w-3.5 h-3.5" />
                    <span>Public Transit</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-1.5">
                  <select
                    aria-label="Offline pack starting point"
                    value={packOriginPinId}
                    onChange={(e) => setPackOriginPinId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-emerald-500/25 bg-white dark:bg-black text-neutral-900 dark:text-neutral-100"
                  >
                    <option value="__center__">From: {currentSavedPack.city} Pack Center</option>
                    {gpsCoords && (
                      <option value="__gps__">From: Live Device GPS ({gpsCoords.lat.toFixed(3)}, {gpsCoords.lng.toFixed(3)})</option>
                    )}
                    {currentSavedPack.pins.map((pin) => (
                      <option key={`orig-${pin.id}`} value={pin.id}>
                        From: {pin.title}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Offline pack destination"
                    value={packDestPinId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setPackDestPinId(nextId);
                      const chosen = currentSavedPack.pins.find((p) => p.id === nextId);
                      if (chosen) {
                        setSelectedPin(chosen);
                        setDestInput(chosen.title);
                        setDestCoords(chosen.position);
                      }
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-emerald-500/25 bg-white dark:bg-black text-neutral-900 dark:text-neutral-100"
                  >
                    {currentSavedPack.pins.map((pin) => (
                      <option key={`dest-${pin.id}`} value={pin.id}>
                        To: {pin.title} ({pin.kind.replace('_', ' ')})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => handleCalculatePackDirections(packDirectionMode)}
                  className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>
                    Calculate {packDirectionMode === 'TRANSIT' ? 'Public Transit' : 'Walking'} Route (Pack Only)
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Route Calculator Form */}
          <form
            onSubmit={(e) => void handleRouteSubmit(e)}
            className="space-y-3 pt-3 border-t border-neutral-100 dark:border-orange-500/15"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                {offlineOnlyRouting
                  ? 'Offline-Only Pack Route'
                  : isOfflineRender
                    ? 'Offline GPS & Compass Route'
                    : 'Turn-by-Turn Directions'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleGpsTracking}
                  className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                    gpsTracking
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-neutral-500 hover:text-orange-600'
                  }`}
                >
                  <LocateFixed className="w-3 h-3" />
                  <span>{gpsTracking ? 'Live GPS On' : 'Live GPS'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleUseMyLocationOnce}
                  className="text-[11px] text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                >
                  Use GPS
                </button>
              </div>
            </div>

            <input
              type="text"
              value={originInput}
              onChange={(e) => setOriginInput(e.target.value)}
              placeholder="Starting point or address"
              className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
            />
            <input
              type="text"
              value={destInput}
              onChange={(e) => {
                setDestInput(e.target.value);
                setDestCoords(null);
              }}
              placeholder="Destination address or click a map pin"
              className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
            />

            {/* Eco-Friendly Mode Selector with CO2 Emissions Benchmark */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                  <Leaf className="w-3 h-3" />
                  <span>Low-Carbon Mode Picker</span>
                </span>
                <span className="font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                  Saved: {ecoStats.totalKgSaved.toFixed(2)} kg CO₂
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(['WALKING', 'TWO_WHEELER', 'TRANSIT', 'DRIVING'] as const).map(
                  (m) => {
                    const isEco = m !== 'DRIVING';
                    const gPerKm = ECO_CO2_GRAMS_PER_KM[m];
                    const active = travelMode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setTravelMode(m);
                          if (m === 'WALKING' || m === 'TRANSIT') {
                            setPackDirectionMode(m);
                          }
                        }}
                        className={`py-1.5 px-1 text-center rounded-md cursor-pointer border transition-colors ${
                          active
                            ? isEco
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-neutral-950 dark:bg-orange-600 border-neutral-950 dark:border-orange-600 text-white'
                            : isEco
                              ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-500/25 text-emerald-900 dark:text-emerald-200'
                              : 'bg-neutral-100 dark:bg-neutral-900 border-transparent text-neutral-600 dark:text-neutral-300'
                        }`}
                      >
                        <div className="text-[11px] font-semibold leading-tight">
                          {m === 'TWO_WHEELER'
                            ? 'Cycle/Eco'
                            : m === 'WALKING'
                              ? 'Walk'
                              : m === 'TRANSIT'
                                ? 'Transit'
                                : 'Car'}
                        </div>
                        <div className="text-[10px] font-mono tabular-nums opacity-85">
                          {gPerKm}g/km
                        </div>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={routeLoading}
              className="w-full py-2.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>
                {routeLoading
                  ? 'Calculating Route...'
                  : offlineOnlyRouting
                    ? 'Calculate Offline-Only Pack Route'
                    : isOfflineRender
                      ? 'Navigate Offline (Pack / Compass)'
                      : 'Get Live Directions'}
              </span>
            </button>

            {routeSummary && (
              <div className="p-3 rounded-lg bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-500/30 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-orange-950 dark:text-orange-200">
                    {routeSummary.offlinePackOnly
                      ? `Pack ${
                          travelMode === 'TRANSIT'
                            ? 'Public Transit'
                            : travelMode === 'WALKING'
                              ? 'Walking'
                              : travelMode === 'TWO_WHEELER'
                                ? 'Cycle / Eco'
                                : 'Drive'
                        } Route`
                      : routeSummary.offlineCalculated
                        ? `Offline Route (${travelMode.toLowerCase()})`
                        : `Route Ready (${travelMode.toLowerCase()})`}
                  </div>
                  {lastComputedPayload && (
                    <button
                      type="button"
                      onClick={() => handleSaveLastRouteOffline()}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <BookmarkPlus className="w-3 h-3" />
                      <span>Save Route Offline</span>
                    </button>
                  )}
                </div>
                <div className="font-mono text-orange-800 dark:text-orange-300 tabular-nums">
                  {routeSummary.bearingText ? `${routeSummary.bearingText} · ` : ''}
                  {routeSummary.distanceKm} km · ~{routeSummary.durationMins} mins
                </div>
                <div className="text-[11px] text-neutral-700 dark:text-neutral-300">
                  Est. local cost:{' '}
                  <strong className="font-mono">
                    {routeSummary.estimatedFareLabel
                      ? routeSummary.estimatedFareLabel
                      : travelMode === 'WALKING'
                        ? 'Free ($0)'
                        : travelMode === 'TWO_WHEELER'
                          ? '$1 – $4'
                          : travelMode === 'TRANSIT'
                            ? '$1 – $5'
                            : `$${Math.max(3, Math.round((parseFloat(routeSummary.distanceKm) || 2) * 1.4))} – $${Math.max(6, Math.round((parseFloat(routeSummary.distanceKm) || 2) * 2.4))}`}
                  </strong>{' '}
                  · {cityTransitGuide.localTransitCardName}
                </div>

                {routeSummary.transitSummary && (
                  <p className="text-[11px] text-sky-900 dark:text-sky-200 bg-sky-100/70 dark:bg-sky-950/40 rounded px-2 py-1.5 leading-snug">
                    {routeSummary.transitSummary}
                  </p>
                )}

                {activeRouteEco && (
                  <div className="pt-1.5 border-t border-orange-200/70 dark:border-orange-500/20 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
                      Trip CO₂: <strong>{activeRouteEco.gramsForMode}g</strong>
                    </span>
                    {activeRouteEco.isLowEmission ? (
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Eco Choice · Saves {activeRouteEco.savedVsCarGrams}g CO₂ vs driving
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setTravelMode('TRANSIT')}
                        className="text-emerald-700 dark:text-emerald-400 font-semibold underline cursor-pointer"
                      >
                        Switch to Transit to cut 76% CO₂
                      </button>
                    )}
                  </div>
                )}

                {activeSavedRoute?.legs && activeSavedRoute.legs.length > 0 && (
                  <div className="pt-1.5 border-t border-orange-200/70 dark:border-orange-500/20 space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                      Pack Route Legs ({activeSavedRoute.legs.length})
                    </div>
                    {activeSavedRoute.legs.map((leg, i) => (
                      <div
                        key={`leg-${i}`}
                        className="flex items-center justify-between gap-2 text-[11px] text-neutral-800 dark:text-neutral-200"
                      >
                        <span className="inline-flex items-center gap-1 min-w-0">
                          {leg.mode === 'TRANSIT' ? (
                            <TrainFront className="w-3 h-3 text-sky-600 dark:text-sky-400 shrink-0" />
                          ) : (
                            <Footprints className="w-3 h-3 text-orange-600 dark:text-orange-400 shrink-0" />
                          )}
                          <span className="truncate">{leg.label}</span>
                        </span>
                        <span className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400 shrink-0 tabular-nums">
                          {leg.distanceKm} km · {leg.durationMins}m
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {activeSavedRoute && activeSavedRoute.steps.length > 0 && (
                  <div className="pt-1.5 border-t border-orange-200/70 dark:border-orange-500/20 space-y-1 max-h-40 overflow-y-auto">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                      Step-by-Step Directions ({activeSavedRoute.steps.length})
                    </div>
                    {activeSavedRoute.steps.map((st, idx) => (
                      <div
                        key={`side-step-${idx}`}
                        className="flex items-start justify-between gap-2 text-[11px] text-neutral-700 dark:text-neutral-300"
                      >
                        <span>
                          <span className="font-mono text-orange-600 dark:text-orange-400 mr-1">
                            {idx + 1}.
                          </span>
                          {st.instruction}
                        </span>
                        {st.distanceText && (
                          <span className="font-mono text-[10px] text-neutral-500 shrink-0 tabular-nums">
                            {st.distanceText}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {routeError && (
              <div className="space-y-1.5">
                <p className="text-xs text-red-600 dark:text-red-400">
                  {routeError}
                </p>
                {offlineOnlyRouting && !currentSavedPack && (
                  <button
                    type="button"
                    onClick={handleSaveCurrentCityMap}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download {activeCity.city} Map Pack</span>
                  </button>
                )}
              </div>
            )}
          </form>
        </div>

        {/* Essential Facility Finder Directory */}
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-neutral-900 dark:text-white">
              Essential Facilities · {activeCity.city}
            </span>
            <button
              type="button"
              onClick={() =>
                setLayerFilter((prev) =>
                  prev === 'facilities' ? 'all' : 'facilities'
                )
              }
              className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              {layerFilter === 'facilities' ? 'Show All Pins' : 'Pin Facilities Only'}
            </button>
          </div>
          <div className="space-y-1.5">
            {cityFacilities.map((fac) => {
              const meta = FACILITY_CATEGORY_META[fac.category];
              return (
                <button
                  key={fac.id}
                  type="button"
                  onClick={() => {
                    setLayerFilter(fac.category);
                    handleSelectPinForRoute({
                      id: fac.id,
                      kind: fac.category,
                      title: fac.name,
                      subtitle: `${fac.addressHint} · ${fac.hours} · ${fac.feeLabel}`,
                      phone: '',
                      position: fac.coordinates,
                    });
                  }}
                  className="w-full text-left p-2 rounded-lg border border-neutral-200/80 dark:border-neutral-800 hover:border-teal-500/60 bg-neutral-50/70 dark:bg-black/60 flex items-start justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-neutral-950 dark:text-neutral-100 truncate flex items-center gap-1.5">
                      {fac.category === 'water_refill' ? (
                        <Droplets className="w-3 h-3 text-cyan-600 dark:text-cyan-400 shrink-0" />
                      ) : fac.category === 'luggage_locker' ? (
                        <Lock className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      ) : fac.category === 'accessible_entry' ? (
                        <Accessibility className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
                      ) : fac.category === 'wifi' ? (
                        <Wifi className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : fac.category === 'atm' ? (
                        <Banknote className="w-3 h-3 text-amber-700 dark:text-amber-400 shrink-0" />
                      ) : (
                        <Layers className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
                      )}
                      <span className="truncate">{fac.name}</span>
                    </div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                      {meta.shortLabel} · {fac.addressHint} · {fac.feeLabel}
                    </div>
                  </div>
                  <span className="text-[10px] font-medium text-orange-600 dark:text-orange-400 shrink-0">
                    Route
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Saved Offline Routes for Active City */}
        {citySavedRoutes.length > 0 && (
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
              <BookmarkCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>Saved Offline Routes ({citySavedRoutes.length})</span>
            </div>
            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {citySavedRoutes.map((rt) => (
                <div
                  key={rt.id}
                  className={`p-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                    activeSavedRoute?.id === rt.id
                      ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/30'
                      : 'border-neutral-200 dark:border-neutral-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSavedRoute(rt);
                      setOriginInput(rt.originLabel);
                      setOriginCoords(rt.originCoords);
                      setDestInput(rt.destLabel);
                      setDestCoords(rt.destCoords);
                      setTravelMode(rt.travelMode);
                      setUseOfflineMap(true);
                      setRouteSummary({
                        distanceKm: rt.distanceKm,
                        durationMins: rt.durationMins,
                        offlineCalculated: true,
                      });
                    }}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="font-semibold text-neutral-950 dark:text-neutral-100 truncate flex items-center gap-1">
                      <RouteIcon className="w-3 h-3 text-orange-500 shrink-0" />
                      <span className="truncate">{rt.destLabel}</span>
                    </div>
                    <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                      {rt.distanceKm} km · ~{rt.durationMins}m · {rt.travelMode.toLowerCase()}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteOfflineRoute(rt.id);
                      setSavedRoutes(readOfflineSavedRoutes());
                      if (activeSavedRoute?.id === rt.id) {
                        setActiveSavedRoute(null);
                      }
                      onMapsCacheChange?.();
                    }}
                    aria-label="Delete saved offline route"
                    className="p-1 text-neutral-400 hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick Pin Directory for Active City */}
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 max-h-64 overflow-y-auto space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
            <span>City Pins, Hotels &amp; Education ({pins.length})</span>
            {offlineOnlyRouting && (
              <span className="text-[10px] font-mono text-orange-600 dark:text-orange-400">
                Pack-Only
              </span>
            )}
          </div>
          {pins.length === 0 && offlineOnlyRouting && !currentSavedPack && (
            <div className="p-2.5 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/25 text-[11px] text-amber-900 dark:text-amber-200 space-y-2">
              <p className="leading-snug">
                Offline-Only Routing is enabled and {activeCity.city} has no downloaded map pack yet.
              </p>
              <button
                type="button"
                onClick={handleSaveCurrentCityMap}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>Download {activeCity.city} Pack</span>
              </button>
            </div>
          )}
          {pins.map((pin) => (
            <button
              key={pin.id}
              type="button"
              onClick={() => handleSelectPinForRoute(pin)}
              className="w-full text-left p-2.5 rounded-lg hover:bg-orange-50 dark:hover:bg-neutral-900 border border-transparent hover:border-orange-200 dark:hover:border-orange-500/25 transition-colors cursor-pointer flex items-start justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-neutral-950 dark:text-neutral-100 truncate">
                  {pin.title}
                </div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  {pin.subtitle}
                </div>
              </div>
              <span className="text-[11px] text-neutral-400 shrink-0">
                {pin.kind === 'education' ? (
                  <GraduationCap className="w-3.5 h-3.5 text-red-500" />
                ) : pin.kind === 'tourist' ? (
                  <Landmark className="w-3.5 h-3.5 text-violet-500" />
                ) : null}
              </span>
            </button>
          ))}
        </div>
      </aside>

      {/* Right Interactive Map (Live Google Maps when online, Offline Vector Map when offline) */}
      <section className="lg:col-span-8 rounded-xl overflow-hidden border border-neutral-200 dark:border-orange-500/25 bg-neutral-200 dark:bg-black h-[560px] lg:h-[680px]">
        {!isOfflineRender && mapsApiKey ? (
          <APIProvider
            apiKey={mapsApiKey}
            language={language}
            libraries={['places', 'routes', 'marker']}
          >
            <LiveGoogleMapPane
              activeCityCenter={activeCity.center}
              pins={pins}
              selectedPin={selectedPin}
              onSelectPin={setSelectedPin}
              onSelectPinForRoute={handleSelectPinForRoute}
              searchInput={searchInput}
              onSuggestionsChange={setSuggestions}
              selectSuggestionRef={selectSuggestionRef}
              computeRouteRef={computeRouteRef}
              originInput={originInput}
              originCoords={originCoords}
              destInput={destInput}
              destCoords={destCoords}
              travelMode={travelMode}
              routeTarget={routeTarget}
              offlineOnlyRouting={offlineOnlyRouting}
              onCustomPinFound={handleCustomPinFound}
              onRouteComputed={handleRouteComputed}
              onRouteError={setRouteError}
              onRouteLoadingChange={setRouteLoading}
              onQuotaExceeded={onQuotaExceeded}
              onBookFromMap={onBookFromMap}
            />
          </APIProvider>
        ) : (
          <OfflineMapCanvas
            cityName={activeCity.city}
            countryName={activeCity.country}
            cityCenter={activeCity.center}
            pins={pins}
            selectedPin={selectedPin}
            onSelectPin={setSelectedPin}
            originCoords={originCoords}
            originLabel={originInput || `${activeCity.city} Central`}
            destCoords={destCoords}
            destLabel={destInput}
            travelMode={travelMode}
            gpsCoords={gpsCoords}
            gpsTracking={gpsTracking}
            onToggleGpsTracking={handleToggleGpsTracking}
            activeSavedRoute={activeSavedRoute}
            savedPack={currentSavedPack}
            isOnline={isOnline}
            onNavigateToPin={handleSelectPinForRoute}
            onBookPin={onBookFromMap}
          />
        )}
      </section>
    </div>
  );
}
