import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  BellRing,
  Building2,
  Camera,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  History,
  Hotel,
  MapPin,
  Navigation,
  Pause,
  Phone,
  Plane,
  Play,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Ticket,
  Trash2,
  TrendingDown,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  calculateBookingSplit,
  generateBookingVerificationCode,
} from '../config/commissionConfig';
import { GEO_AUDIO_TOUR_STOPS } from '../data/geoAudioToursData';
import {
  AIRPORT_HUBS,
  AVIATION_LISTINGS,
  FLIGHT_ROUTES,
  GLOBAL_CITIES,
  HOTEL_LISTINGS,
  IMG_HOTEL_LOBBY,
  IMG_SAFARI_VILLA,
  MOBILITY_LISTINGS,
  POINTS_OF_INTEREST,
  STAY_LISTINGS,
} from '../data/globalData';
import {
  INCLUSIVE_FILTER_LABELS,
  inferInclusiveTagsForListing,
  inferPaymentAcceptanceForCity,
} from '../data/phaseUpgradesData';
import { VERIFIED_NETWORK_ROSTER } from '../data/verifiedNetworkData';
import type {
  AirportHub,
  AviationListing,
  BookingCategory,
  BookingRecord,
  CommissionCategoryKey,
  FlightRoute,
  HotelListing,
  HotelTier,
  InclusiveFilterKey,
  LivePriceReportRecord,
  MobilityListing,
  PaymentMethodType,
  PriceAlertListingType,
  PriceAlertRecord,
  StayListing,
  StaySubtype,
  SubscriptionTier,
  TripIntentType,
  TripPlanRecord,
  VisitedPlaceRecord,
} from '../types';
import { getT } from '../i18n/translations';
import {
  buildShareableTripLink,
  copyDeepLinkToClipboard,
} from '../utils/shareLink';
import { safeParseResponseJson } from '../utils/safeFetch';
import {
  calculateDistanceKm,
  formatPhysicalDistanceKm,
  useLiveGeolocation,
} from '../utils/useLiveGeolocation';
import { TripIntentPlanner } from './TripIntentPlanner';
import {
  PaymentMethodSelector,
  createDefaultPaymentState,
  validateAndAuthorizePayment,
  type PaymentInputState,
} from './PaymentMethodSelector';
import {
  PriceDropHistoryChart,
  PriceDropHistoryModal,
  type PriceDropHistoryTarget,
} from './PriceDropHistoryChart';
import { VoyaVerifiedBadge } from './VoyaVerifiedBadge';
import GlobalExplorerPanel from './GlobalExplorerPanel';
import { PHOTOGRAPHERS_CATALOG } from '../data/photographersData';
import { PhotographerBookingPanel } from './PhotographerBookingPanel';

interface ExploreMarketplaceProps {
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  walletBalanceUsd: number;
  language: string;
  tripPlans: TripPlanRecord[];
  visitedPlaces?: VisitedPlaceRecord[];
  bookings?: BookingRecord[];
  onSaveTripPlan: (payload: {
    cityId: string;
    destinationName: string;
    primaryIntent: TripIntentType;
    intendedActions: string;
    travelDate: string;
  }) => Promise<void>;
  onDeleteTripPlan: (planId: string) => Promise<void>;
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
  onOpenHotelPlatform?: () => void;
  onOpenFlightPlatform?: () => void;
  onOpenDestinationGuide?: () => void;
  onOpenCommunity?: () => void;
  subscriptionTier?: SubscriptionTier;
  defaultEmail?: string;
  defaultMpesaPhone?: string;
  priceAlerts?: PriceAlertRecord[];
  livePriceReports?: LivePriceReportRecord[];
  focusAlertSignal?: {
    listingId: string;
    listingType: PriceAlertListingType;
    nonce: number;
  } | null;
  mapBookTarget?: {
    title: string;
    section?: 'stays' | 'hotels' | 'mobility' | 'aviation' | 'photographers';
    nonce: number;
  } | null;
  onSavePriceAlert?: (payload: {
    listingId: string;
    listingType: PriceAlertListingType;
    listingTitle: string;
    cityId: string;
    city: string;
    currentPriceUsd: number;
    targetPriceUsd: number;
  }) => Promise<void>;
  onUpdatePriceAlert?: (
    alertId: string,
    patch: {
      targetPriceUsd?: number;
      active?: boolean;
      currentPriceUsd?: number;
      triggered?: boolean;
      dismissedAlert?: boolean;
    }
  ) => Promise<void>;
  onDeletePriceAlert?: (alertId: string) => Promise<void>;
  onSyncPriceAlertRates?: (
    ratesById: Record<
      string,
      { priceUsd: number; originalPriceUsd?: number; flashDropActive?: boolean }
    >
  ) => Promise<void>;
  initialSection?: MarketplaceSection;
  onConfirmBooking: (payload: {
    category: BookingCategory;
    itemTitle: string;
    placeName: string;
    city: string;
    country: string;
    placePhone: string;
    amountUsd: number;
    commissionUsd: number;
    checkInDate: string;
    paymentMethod: PaymentMethodType;
    paymentReference?: string;
    bookingCode?: string;
    partnerId?: string;
    partnerShareUsd?: number;
    commissionRatePct?: number;
    commissionCategory?: CommissionCategoryKey;
    cancellationPolicy?: string;
    flightNumber?: string;
  }) => Promise<void>;
}

export type MarketplaceSection =
  | 'stays'
  | 'hotels'
  | 'flights'
  | 'tours'
  | 'photographers'
  | 'mobility'
  | 'aviation';

type RoomCategoryId = 'standard' | 'deluxe' | 'executive' | 'presidential';
type HotelAmenityFilter =
  | 'All'
  | 'Pool'
  | 'Spa & Gym'
  | 'Airport Shuttle'
  | 'Breakfast Included';
type CabinClass = 'economy' | 'business' | 'first' | 'private_jet';
type TourCategory =
  | 'Guided Walking'
  | 'Wildlife & Safari'
  | 'Cultural & Heritage'
  | 'Local Guides & Rangers';

interface MarketplaceTourItem {
  id: string;
  cityId: string;
  city: string;
  country: string;
  category: TourCategory;
  title: string;
  operatorName: string;
  neighborhood: string;
  durationLabel: string;
  priceUsd: number;
  rating: number;
  languages: string[];
  womenSafeVerified: boolean;
  description: string;
  highlights: string[];
  phone: string;
  image: string;
  coordinates: { lat: number; lng: number };
}

type CheckoutItem = {
  category: BookingCategory;
  commissionCategoryOverride?: CommissionCategoryKey;
  title: string;
  placeName: string;
  city: string;
  country: string;
  phone: string;
  unitPrice: number;
  unitLabel: string;
  commissionRate: number;
  defaultUnits?: number;
  flightNumber?: string;
  historyTarget?: PriceDropHistoryTarget;
};

const ROOM_TIERS: Array<{
  id: RoomCategoryId;
  label: string;
  multiplier: number;
}> = [
  { id: 'standard', label: 'Standard King', multiplier: 1 },
  { id: 'deluxe', label: 'Deluxe View', multiplier: 1.25 },
  { id: 'executive', label: 'Executive Club', multiplier: 1.65 },
  { id: 'presidential', label: 'Presidential Suite', multiplier: 2.35 },
];

const CABIN_OPTIONS: Array<{
  id: CabinClass;
  label: string;
  multiplier: number;
}> = [
  { id: 'economy', label: 'Economy', multiplier: 1 },
  { id: 'business', label: 'Business', multiplier: 2.35 },
  { id: 'first', label: 'First Class', multiplier: 4.1 },
  { id: 'private_jet', label: 'Private Jet', multiplier: 7.5 },
];

function computeHaversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function synthesizeAllianceRoute(origin: AirportHub, dest: AirportHub): FlightRoute {
  const km = Math.max(450, Math.round(computeHaversineKm(origin.coordinates, dest.coordinates)));
  const durationMinutes = Math.max(85, Math.round((km / 830) * 60 + 35));
  const hrs = Math.floor(durationMinutes / 60);
  const mins = durationMinutes % 60;
  const stops: 0 | 1 = km > 7500 ? 1 : 0;
  const baseEconomyUsd = Math.max(185, Math.round(km * 0.115 + 95));

  return {
    id: `fl-exp-${origin.iata.toLowerCase()}-${dest.iata.toLowerCase()}`,
    flightNumber: `VG-${120 + ((origin.iata.charCodeAt(0) + dest.iata.charCodeAt(1)) % 780)}`,
    airline: 'NaviaGlobal Sky Alliance',
    aircraft: km > 4500 ? 'Boeing 787-9 Dreamliner' : 'Airbus A321neo XLR',
    originCityId: origin.cityId,
    originIata: origin.iata,
    originCity: origin.city,
    originCountry: origin.country,
    originTerminal: origin.terminal,
    originCoords: origin.coordinates,
    destCityId: dest.cityId,
    destIata: dest.iata,
    destCity: dest.city,
    destCountry: dest.country,
    destTerminal: dest.terminal,
    departureTime: '10:30',
    arrivalTime: hrs >= 12 ? '06:15+1' : '18:45',
    durationLabel: `${hrs}h ${mins}m`,
    durationMinutes,
    stops,
    stopNote: stops === 1 ? '1 protected partner connection' : undefined,
    baseEconomyUsd,
    commissionRate: 0.08,
    baggage: '2 × 23kg Checked + Cabin',
    perks: ['Direct Price Protection', 'In-Flight Wi-Fi', 'Hot Dining'],
    airportPhone: origin.phone,
  };
}

function buildMarketplaceTours(): MarketplaceTourItem[] {
  const cityMap = new Map(GLOBAL_CITIES.map((c) => [c.id, c]));
  const items: MarketplaceTourItem[] = [];

  for (const v of VERIFIED_NETWORK_ROSTER) {
    if (v.role !== 'guide' && v.role !== 'ranger') continue;
    const city = cityMap.get(v.cityId);
    const category: TourCategory =
      v.role === 'ranger' ? 'Wildlife & Safari' : 'Local Guides & Rangers';
    items.push({
      id: `tour-net-${v.id}`,
      cityId: v.cityId,
      city: v.city,
      country: v.country,
      category,
      title: v.name,
      operatorName: `${v.badgeCode} · ${v.plateOrAccreditation}`,
      neighborhood: v.city,
      durationLabel: '3 hrs private / small group',
      priceUsd: Math.round(v.hourlyRateUsd * 3),
      rating: v.rating,
      languages: v.languages,
      womenSafeVerified: v.womenSafeVerified,
      description: `${v.vehicleOrSpecialty}. Licensed (${v.licenseNumber}) with ${v.completedTrips} verified traveler trips.`,
      highlights: [
        v.womenSafeVerified ? 'Women-Safe Verified' : 'Licensed Guide',
        `Languages: ${v.languages.join(', ')}`,
        'Zero Hidden Fees',
      ],
      phone: v.phone,
      image: v.role === 'ranger' ? IMG_SAFARI_VILLA : IMG_HOTEL_LOBBY,
      coordinates: city?.center || GLOBAL_CITIES[0].center,
    });
  }

  for (const stop of GEO_AUDIO_TOUR_STOPS) {
    const city = cityMap.get(stop.cityId) || GLOBAL_CITIES[0];
    const isWildlife = /park|safari|savanna|monkey/i.test(stop.title);
    const cityPhone =
      POINTS_OF_INTEREST.find((p) => p.cityId === stop.cityId)?.phone ||
      city.emergency.touristPolice;
    items.push({
      id: `tour-aud-${stop.id}`,
      cityId: stop.cityId,
      city: city.city,
      country: city.country,
      category: isWildlife ? 'Wildlife & Safari' : 'Guided Walking',
      title: `${stop.title} Guided Pass`,
      operatorName: `NaviaGlobal Heritage Walks · ${stop.eraTag}`,
      neighborhood: stop.neighborhood,
      durationLabel: '2.5 hrs · Small Group + Audio',
      priceUsd: isWildlife ? 65 : 34,
      rating: 4.88,
      languages: ['English', 'French', 'Spanish'],
      womenSafeVerified: true,
      description: stop.storyScript,
      highlights: ['Skip-the-Line Coordination', 'GPS Audio Commentary', stop.neighborhood],
      phone: cityPhone,
      image: isWildlife ? IMG_SAFARI_VILLA : IMG_HOTEL_LOBBY,
      coordinates: stop.coordinates,
    });
  }

  for (const poi of POINTS_OF_INTEREST) {
    if (poi.kind !== 'tourist_site') continue;
    const isWildlife = /park|wildlife|cableway|reserve/i.test(
      `${poi.name} ${poi.categoryLabel}`
    );
    items.push({
      id: `tour-poi-${poi.id}`,
      cityId: poi.cityId,
      city: poi.city,
      country: poi.country,
      category: isWildlife ? 'Wildlife & Safari' : 'Cultural & Heritage',
      title: `${poi.name} Priority Tour & Entry`,
      operatorName: poi.categoryLabel,
      neighborhood: `${poi.city} Landmark`,
      durationLabel: `Hours: ${poi.hours}`,
      priceUsd: isWildlife ? 58 : 39,
      rating: 4.86,
      languages: ['English', 'Swahili', 'Japanese', 'French', 'Arabic'],
      womenSafeVerified: true,
      description: poi.description,
      highlights: [poi.categoryLabel, 'Instant QR Voucher', 'Free 24h Cancel'],
      phone: poi.phone,
      image: isWildlife ? IMG_SAFARI_VILLA : IMG_HOTEL_LOBBY,
      coordinates: poi.coordinates,
    });
  }

  return items;
}

const MARKETPLACE_TOURS: MarketplaceTourItem[] = buildMarketplaceTours();

export function ExploreMarketplace({
  selectedCityId,
  onSelectCity,
  walletBalanceUsd,
  language,
  tripPlans,
  visitedPlaces = [],
  bookings = [],
  onSaveTripPlan,
  onDeleteTripPlan,
  onDirectionsTo,
  onOpenHotelPlatform,
  onOpenFlightPlatform,
  onOpenDestinationGuide,
  onOpenCommunity,
  subscriptionTier = 'free',
  defaultEmail = '',
  defaultMpesaPhone = '',
  priceAlerts = [],
  livePriceReports = [],
  focusAlertSignal = null,
  mapBookTarget = null,
  initialSection,
  onSavePriceAlert,
  onUpdatePriceAlert,
  onDeletePriceAlert,
  onSyncPriceAlertRates,
  onConfirmBooking,
}: ExploreMarketplaceProps) {
  const t = getT(language);
  const [section, setSection] = useState<MarketplaceSection>(initialSection || 'hotels');

  // Global search & cross-marketplace controls
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (initialSection) {
      setSection(initialSection);
    }
  }, [initialSection]);

  useEffect(() => {
    if (mapBookTarget?.title) {
      if (mapBookTarget.section) {
        setSection(mapBookTarget.section);
      }
      setSearchTerm(mapBookTarget.title);
    }
  }, [mapBookTarget]);
  const [showAllCities, setShowAllCities] = useState(false);
  const [inclusiveFilter, setInclusiveFilter] = useState<'all' | InclusiveFilterKey>('all');
  const [sortBy, setSortBy] = useState<'recommended' | 'price_asc' | 'rating_desc' | 'distance_asc'>('recommended');

  // Real-time device geolocation for live physical distance calculation
  const {
    coords: userCoords,
    accuracyMeters: gpsAccuracyMeters,
    status: gpsStatus,
    refreshLocation: refreshGpsLocation,
  } = useLiveGeolocation();

  // Stays filters
  const [stayFilter, setStayFilter] = useState<'All' | StaySubtype>('All');
  const [maxStayPriceUsd, setMaxStayPriceUsd] = useState<number>(1500);

  // Hotels filters
  const [hotelTierFilter, setHotelTierFilter] = useState<'All' | HotelTier>('All');
  const [hotelAmenityFilter, setHotelAmenityFilter] = useState<HotelAmenityFilter>('All');
  const [hotelFreeCancelOnly, setHotelFreeCancelOnly] = useState(false);
  const [hotelRoomClass, setHotelRoomClass] = useState<RoomCategoryId>('standard');
  const [maxHotelPriceUsd, setMaxHotelPriceUsd] = useState<number>(1200);

  // Flights & Direct Aeroplane Booking filters
  const [flightOriginId, setFlightOriginId] = useState<string>('all');
  const [flightDestId, setFlightDestId] = useState<string>('all');
  const [flightCabin, setFlightCabin] = useState<CabinClass>('economy');
  const [flightStopsFilter, setFlightStopsFilter] = useState<'all' | 'nonstop' | 'private'>('all');
  const [flightSort, setFlightSort] = useState<'price' | 'duration'>('price');
  const [flightTripType, setFlightTripType] = useState<'one_way' | 'round_trip'>('round_trip');
  const [directSeatPref, setDirectSeatPref] = useState<'Window' | 'Aisle' | 'Front Cabin'>('Window');
  const [directPaxCount, setDirectPaxCount] = useState<number>(1);
  const [leadPassengerName, setLeadPassengerName] = useState<string>('');

  // Tours filters
  const [tourCategoryFilter, setTourCategoryFilter] = useState<'All' | TourCategory>('All');
  const [tourLanguageFilter, setTourLanguageFilter] = useState<string>('All');
  const [tourWomenSafeOnly, setTourWomenSafeOnly] = useState(false);
  const [maxTourPriceUsd, setMaxTourPriceUsd] = useState<number>(250);

  // Mobility & Aviation filters
  const [mobilityFilter, setMobilityFilter] = useState<'all' | 'taxi' | 'car_hire'>('all');
  const [aviationFilter, setAviationFilter] = useState<'all' | 'airport' | 'flight' | 'helicopter'>('all');

  // Live Marketplace API Catalog State (Hotels, Stays, Flights/Aeroplanes, Tours)
  const [apiHotels, setApiHotels] = useState<HotelListing[]>(HOTEL_LISTINGS);
  const [apiStays, setApiStays] = useState<StayListing[]>(STAY_LISTINGS);
  const [apiFlights, setApiFlights] = useState<FlightRoute[]>(FLIGHT_ROUTES);
  const [apiTours, setApiTours] = useState<MarketplaceTourItem[]>(MARKETPLACE_TOURS);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogSource, setCatalogSource] = useState<'api' | 'offline'>('api');
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogRefreshNonce, setCatalogRefreshNonce] = useState(0);

  // Price Alerts UI state
  const [priceAlertsOpen, setPriceAlertsOpen] = useState(false);
  const [rateCheckBusy, setRateCheckBusy] = useState(false);
  const [priceAlertModal, setPriceAlertModal] = useState<{
    listingId: string;
    listingType: PriceAlertListingType;
    listingTitle: string;
    cityId: string;
    city: string;
    currentPriceUsd: number;
    existingAlert?: PriceAlertRecord;
  } | null>(null);
  const [alertTargetInput, setAlertTargetInput] = useState<string>('');
  const [alertSaving, setAlertSaving] = useState(false);
  const [alertFeedback, setAlertFeedback] = useState<string | null>(null);
  const [priceHistoryModalTarget, setPriceHistoryModalTarget] = useState<
    (PriceDropHistoryTarget & { onBook?: () => void }) | null
  >(null);

  // Checkout state
  const [checkout, setCheckout] = useState<CheckoutItem | null>(null);
  const [units, setUnits] = useState(2);
  const [checkInDate, setCheckInDate] = useState(
    new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10)
  );
  const [paymentState, setPaymentState] = useState<PaymentInputState>(() =>
    createDefaultPaymentState({
      defaultMethod: 'visa',
      paypalEmail: defaultEmail,
      mpesaPhone: defaultMpesaPhone,
    })
  );
  const [submitting, setSubmitting] = useState(false);
  const [bookingMsg, setBookingMsg] = useState<string | null>(null);
  const [bookingConfirmedNotice, setBookingConfirmedNotice] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const selectedRoomTier =
    ROOM_TIERS.find((r) => r.id === hotelRoomClass) || ROOM_TIERS[0];
  const selectedCabinOption =
    CABIN_OPTIONS.find((c) => c.id === flightCabin) || CABIN_OPTIONS[0];

  const handleShareExplore = async () => {
    const { url, itineraryCount, savedPlacesCount } = buildShareableTripLink({
      tab: 'explore',
      cityId: selectedCityId,
      tripPlans,
      visitedPlaces,
      bookings,
    });
    try {
      await copyDeepLinkToClipboard(url);
      setShareCopied(true);
      setShareFeedback(
        `Shareable deep link copied (${itineraryCount} itinerary ${
          itineraryCount === 1 ? 'item' : 'items'
        }, ${savedPlacesCount} saved ${savedPlacesCount === 1 ? 'place' : 'places'}).`
      );
      window.setTimeout(() => setShareCopied(false), 2600);
    } catch (err) {
      setShareCopied(false);
      setShareFeedback(
        err instanceof Error ? err.message : 'Unable to copy share link.'
      );
    }
  };

  const alertsByListingId = useMemo(() => {
    const map = new Map<string, PriceAlertRecord>();
    for (const a of priceAlerts) {
      map.set(a.listingId, a);
    }
    return map;
  }, [priceAlerts]);

  const activeAlertsCount = useMemo(
    () => priceAlerts.filter((a) => a.active).length,
    [priceAlerts]
  );

  const triggeredAlertsCount = useMemo(
    () =>
      priceAlerts.filter(
        (a) => a.active && (a.triggered || a.currentPriceUsd < a.targetPriceUsd)
      ).length,
    [priceAlerts]
  );

  useEffect(() => {
    if (!focusAlertSignal) return;
    setSection(focusAlertSignal.listingType === 'stay' ? 'stays' : 'hotels');
    setPriceAlertsOpen(true);
  }, [focusAlertSignal]);

  const filteredStays = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = apiStays.filter((item) => {
      if (!showAllCities && item.cityId !== selectedCityId) return false;
      if (stayFilter !== 'All' && item.subtype !== stayFilter) return false;
      if (item.nightlyUsd > maxStayPriceUsd) return false;
      if (inclusiveFilter !== 'all') {
        const tags = inferInclusiveTagsForListing(
          `${item.title} ${item.subtype} ${item.neighborhood} ${item.amenities.join(' ')} ${item.city}`
        );
        if (!tags.includes(inclusiveFilter)) return false;
      }
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.city.toLowerCase().includes(q) ||
          item.neighborhood.toLowerCase().includes(q) ||
          item.subtype.toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.nightlyUsd - b.nightlyUsd);
    if (sortBy === 'rating_desc') return [...list].sort((a, b) => b.rating - a.rating);
    return list;
  }, [
    apiStays,
    selectedCityId,
    showAllCities,
    stayFilter,
    maxStayPriceUsd,
    inclusiveFilter,
    searchTerm,
    sortBy,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setCatalogLoading(true);
      setCatalogError(null);
      try {
        const cityParam = showAllCities ? 'all' : selectedCityId;

        const hotelParams = new URLSearchParams();
        hotelParams.set('cityId', cityParam);
        if (hotelTierFilter !== 'All') hotelParams.set('tier', hotelTierFilter);
        if (hotelAmenityFilter !== 'All') hotelParams.set('amenity', hotelAmenityFilter);
        if (hotelFreeCancelOnly) hotelParams.set('freeCancel', '1');
        hotelParams.set('maxPrice', String(maxHotelPriceUsd));
        hotelParams.set('roomMultiplier', String(selectedRoomTier.multiplier));
        if (inclusiveFilter !== 'all') hotelParams.set('inclusive', inclusiveFilter);
        if (searchTerm.trim()) hotelParams.set('q', searchTerm.trim());
        hotelParams.set('sort', sortBy);

        const flightParams = new URLSearchParams();
        flightParams.set('cityId', cityParam);
        flightParams.set('originCityId', flightOriginId);
        flightParams.set('destCityId', flightDestId);
        flightParams.set('stops', flightStopsFilter);
        if (searchTerm.trim()) flightParams.set('q', searchTerm.trim());
        flightParams.set('sort', flightSort);

        const tourParams = new URLSearchParams();
        tourParams.set('cityId', cityParam);
        if (tourCategoryFilter !== 'All') tourParams.set('category', tourCategoryFilter);
        if (tourLanguageFilter !== 'All') tourParams.set('language', tourLanguageFilter);
        if (tourWomenSafeOnly) tourParams.set('womenSafe', '1');
        tourParams.set('maxPrice', String(maxTourPriceUsd));
        if (inclusiveFilter !== 'all') tourParams.set('inclusive', inclusiveFilter);
        if (searchTerm.trim()) tourParams.set('q', searchTerm.trim());
        tourParams.set('sort', sortBy);

        const stayParams = new URLSearchParams();
        stayParams.set('cityId', cityParam);
        if (stayFilter !== 'All') stayParams.set('subtype', stayFilter);
        stayParams.set('maxPrice', String(maxStayPriceUsd));
        if (searchTerm.trim()) stayParams.set('q', searchTerm.trim());
        stayParams.set('sort', sortBy);

        const [hRes, sRes, fRes, tRes, lrRes] = await Promise.all([
          fetch(`/api/marketplace/hotels?${hotelParams.toString()}`, {
            signal: controller.signal,
          }),
          fetch(`/api/marketplace/stays?${stayParams.toString()}`, {
            signal: controller.signal,
          }),
          fetch(`/api/marketplace/flights?${flightParams.toString()}`, {
            signal: controller.signal,
          }),
          fetch(`/api/marketplace/tours?${tourParams.toString()}`, {
            signal: controller.signal,
          }),
          fetch('/api/marketplace/live-rates', {
            signal: controller.signal,
          }),
        ]);

        const [hJson, sJson, fJson, tJson, lrJson] = await Promise.all([
          safeParseResponseJson<{ hotels?: HotelListing[] }>(hRes),
          safeParseResponseJson<{ stays?: StayListing[] }>(sRes),
          safeParseResponseJson<{ flights?: FlightRoute[] }>(fRes),
          safeParseResponseJson<{ tours?: MarketplaceTourItem[] }>(tRes),
          safeParseResponseJson<{
            rates?: Record<
              string,
              { priceUsd: number; originalPriceUsd?: number; flashDropActive?: boolean }
            >;
          }>(lrRes),
        ]);

        if (!hRes.ok || !fRes.ok || !tRes.ok || !hJson.ok || !fJson.ok || !tJson.ok) {
          throw new Error('Unable to sync live marketplace inventory.');
        }

        if (Array.isArray(hJson.data?.hotels)) {
          const bundledHotelImages = new Map(HOTEL_LISTINGS.map((item) => [item.id, item.image]));
          setApiHotels(
            hJson.data.hotels.map((item) => ({
              ...item,
              image: bundledHotelImages.get(item.id) || item.image,
            }))
          );
        }
        if (sJson.ok && Array.isArray(sJson.data?.stays)) {
          const bundledStayImages = new Map(STAY_LISTINGS.map((item) => [item.id, item.image]));
          setApiStays(
            sJson.data.stays.map((item) => ({
              ...item,
              image: bundledStayImages.get(item.id) || item.image,
            }))
          );
        }
        if (Array.isArray(fJson.data?.flights)) setApiFlights(fJson.data.flights);
        if (Array.isArray(tJson.data?.tours)) {
          const bundledTourImages = new Map(MARKETPLACE_TOURS.map((item) => [item.id, item.image]));
          setApiTours(
            tJson.data.tours.map((item) => ({
              ...item,
              image:
                bundledTourImages.get(item.id) ||
                (item.category === 'Wildlife & Safari' ? IMG_SAFARI_VILLA : IMG_HOTEL_LOBBY),
            }))
          );
        }
        if (lrJson.ok && lrJson.data?.rates && onSyncPriceAlertRates) {
          void onSyncPriceAlertRates(lrJson.data.rates);
        }
        setCatalogSource('api');
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setApiHotels(HOTEL_LISTINGS);
        setApiStays(STAY_LISTINGS);
        setApiFlights(FLIGHT_ROUTES);
        setApiTours(MARKETPLACE_TOURS);
        setCatalogSource('offline');
        setCatalogError(
          err instanceof Error ? err.message : 'Using cached offline marketplace directory.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setCatalogLoading(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    selectedCityId,
    showAllCities,
    searchTerm,
    inclusiveFilter,
    sortBy,
    stayFilter,
    maxStayPriceUsd,
    hotelTierFilter,
    hotelAmenityFilter,
    hotelFreeCancelOnly,
    maxHotelPriceUsd,
    selectedRoomTier.multiplier,
    flightOriginId,
    flightDestId,
    flightStopsFilter,
    flightSort,
    tourCategoryFilter,
    tourLanguageFilter,
    tourWomenSafeOnly,
    maxTourPriceUsd,
    catalogRefreshNonce,
    onSyncPriceAlertRates,
  ]);

  const filteredHotels = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = apiHotels.filter((h) => {
      if (!showAllCities && h.cityId !== selectedCityId) return false;
      if (hotelTierFilter !== 'All' && h.tier !== hotelTierFilter) return false;
      if (hotelAmenityFilter !== 'All' && !h.amenities.includes(hotelAmenityFilter)) {
        return false;
      }
      if (hotelFreeCancelOnly && !h.freeCancellation) return false;
      const roomPrice = Math.round(h.baseNightlyUsd * selectedRoomTier.multiplier);
      if (roomPrice > maxHotelPriceUsd) return false;
      if (inclusiveFilter !== 'all') {
        const tags = inferInclusiveTagsForListing(
          `${h.name} ${h.brand} ${h.tier} ${h.neighborhood} ${h.highlights.join(' ')} ${h.amenities.join(' ')} ${h.city}`
        );
        if (!tags.includes(inclusiveFilter)) return false;
      }
      if (q) {
        return (
          h.name.toLowerCase().includes(q) ||
          h.brand.toLowerCase().includes(q) ||
          h.neighborhood.toLowerCase().includes(q) ||
          h.city.toLowerCase().includes(q) ||
          h.highlights.some((hl) => hl.toLowerCase().includes(q))
        );
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => a.baseNightlyUsd - b.baseNightlyUsd);
    }
    if (sortBy === 'rating_desc') {
      return [...list].sort((a, b) => b.reviewScore - a.reviewScore);
    }
    if (sortBy === 'distance_asc' && userCoords) {
      return [...list].sort(
        (a, b) =>
          calculateDistanceKm(userCoords, a.coordinates) -
          calculateDistanceKm(userCoords, b.coordinates)
      );
    }
    return list;
  }, [
    apiHotels,
    selectedCityId,
    showAllCities,
    hotelTierFilter,
    hotelAmenityFilter,
    hotelFreeCancelOnly,
    selectedRoomTier.multiplier,
    maxHotelPriceUsd,
    inclusiveFilter,
    searchTerm,
    sortBy,
    userCoords,
  ]);

  const filteredFlights = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    let pool = [...(apiFlights.length > 0 || catalogSource === 'api' ? apiFlights : FLIGHT_ROUTES)];

    // If both origin & destination are explicitly selected and differ, ensure a direct alliance match exists
    if (
      flightOriginId !== 'all' &&
      flightDestId !== 'all' &&
      flightOriginId !== flightDestId
    ) {
      const hasDirectMatch = pool.some(
        (r) => r.originCityId === flightOriginId && r.destCityId === flightDestId
      );
      if (!hasDirectMatch) {
        const originHub = AIRPORT_HUBS.find((a) => a.cityId === flightOriginId);
        const destHub = AIRPORT_HUBS.find((a) => a.cityId === flightDestId);
        if (originHub && destHub) {
          pool = [synthesizeAllianceRoute(originHub, destHub), ...pool];
        }
      }
    }

    const list = pool.filter((r) => {
      if (
        !showAllCities &&
        flightOriginId === 'all' &&
        flightDestId === 'all' &&
        r.originCityId !== selectedCityId &&
        r.destCityId !== selectedCityId
      ) {
        return false;
      }
      if (flightOriginId !== 'all' && r.originCityId !== flightOriginId) return false;
      if (flightDestId !== 'all' && r.destCityId !== flightDestId) return false;
      if (flightStopsFilter === 'nonstop' && r.stops !== 0) return false;
      if (flightStopsFilter === 'private' && !r.isPrivateJet) return false;
      if (q) {
        return (
          r.airline.toLowerCase().includes(q) ||
          r.flightNumber.toLowerCase().includes(q) ||
          r.originCity.toLowerCase().includes(q) ||
          r.destCity.toLowerCase().includes(q) ||
          r.originIata.toLowerCase().includes(q) ||
          r.destIata.toLowerCase().includes(q) ||
          r.aircraft.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (flightSort === 'duration') return a.durationMinutes - b.durationMinutes;
      return a.baseEconomyUsd - b.baseEconomyUsd;
    });
  }, [
    apiFlights,
    catalogSource,
    selectedCityId,
    showAllCities,
    flightOriginId,
    flightDestId,
    flightStopsFilter,
    flightSort,
    searchTerm,
  ]);

  const filteredTours = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = apiTours.filter((tour) => {
      if (!showAllCities && tour.cityId !== selectedCityId) return false;
      if (tourCategoryFilter !== 'All' && tour.category !== tourCategoryFilter) return false;
      if (tourWomenSafeOnly && !tour.womenSafeVerified) return false;
      if (tourLanguageFilter !== 'All' && !tour.languages.includes(tourLanguageFilter)) {
        return false;
      }
      if (tour.priceUsd > maxTourPriceUsd) return false;
      if (inclusiveFilter !== 'all') {
        const tags = inferInclusiveTagsForListing(
          `${tour.title} ${tour.category} ${tour.description} ${tour.highlights.join(' ')} ${tour.city}`
        );
        if (!tags.includes(inclusiveFilter)) return false;
      }
      if (q) {
        return (
          tour.title.toLowerCase().includes(q) ||
          tour.operatorName.toLowerCase().includes(q) ||
          tour.category.toLowerCase().includes(q) ||
          tour.neighborhood.toLowerCase().includes(q) ||
          tour.city.toLowerCase().includes(q) ||
          tour.description.toLowerCase().includes(q) ||
          tour.languages.some((l) => l.toLowerCase().includes(q))
        );
      }
      return true;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.priceUsd - b.priceUsd);
    if (sortBy === 'rating_desc') return [...list].sort((a, b) => b.rating - a.rating);
    if (sortBy === 'distance_asc' && userCoords) {
      return [...list].sort(
        (a, b) =>
          calculateDistanceKm(userCoords, a.coordinates) -
          calculateDistanceKm(userCoords, b.coordinates)
      );
    }
    return list;
  }, [
    apiTours,
    selectedCityId,
    showAllCities,
    tourCategoryFilter,
    tourWomenSafeOnly,
    tourLanguageFilter,
    maxTourPriceUsd,
    inclusiveFilter,
    searchTerm,
    sortBy,
    userCoords,
  ]);

  const filteredMobility = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return MOBILITY_LISTINGS.filter((item) => {
      if (!showAllCities && item.cityId !== selectedCityId) return false;
      if (mobilityFilter !== 'all' && item.mode !== mobilityFilter) return false;
      if (inclusiveFilter !== 'all') {
        const tags = inferInclusiveTagsForListing(
          `${item.title} ${item.operator} ${item.vehicleClass} ${item.city}`
        );
        if (!tags.includes(inclusiveFilter)) return false;
      }
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.city.toLowerCase().includes(q) ||
          item.operator.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [selectedCityId, showAllCities, mobilityFilter, inclusiveFilter, searchTerm]);

  const filteredAviation = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return AVIATION_LISTINGS.filter((item) => {
      if (!showAllCities && item.cityId !== selectedCityId) return false;
      if (aviationFilter !== 'all' && item.kind !== aviationFilter) return false;
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.city.toLowerCase().includes(q) ||
          item.operatorOrCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [selectedCityId, showAllCities, aviationFilter, searchTerm]);

  const initPaymentForAmount = (amountUsd: number) => {
    setBookingMsg(null);
    setPaymentState(
      createDefaultPaymentState({
        defaultMethod: walletBalanceUsd >= amountUsd ? 'wallet' : 'visa',
        paypalEmail: defaultEmail,
        mpesaPhone: defaultMpesaPhone,
      })
    );
  };

  const openStayCheckout = (stay: StayListing) => {
    setUnits(2);
    initPaymentForAmount(stay.nightlyUsd * 2);
    setCheckout({
      category: 'stay',
      title: stay.title,
      placeName: `${stay.subtype} · ${stay.neighborhood}`,
      city: stay.city,
      country: stay.country,
      phone: stay.phone,
      unitPrice: stay.nightlyUsd,
      unitLabel: 'nights',
      commissionRate: stay.commissionRate,
      historyTarget: {
        id: stay.id,
        kind: 'stay',
        title: stay.title,
        subtitle: `${stay.subtype} · ${stay.neighborhood}`,
        cityId: stay.cityId,
        city: stay.city,
        currentPriceUsd: stay.nightlyUsd,
        unitLabel: 'night',
      },
    });
  };

  const openHotelCheckout = (hotel: HotelListing) => {
    const unitUsd = Math.round(hotel.baseNightlyUsd * selectedRoomTier.multiplier);
    setUnits(2);
    initPaymentForAmount(unitUsd * 2);
    setCheckout({
      category: 'stay',
      commissionCategoryOverride: 'accommodation',
      title: `${hotel.name} (${selectedRoomTier.label})`,
      placeName: `${hotel.brand} · ${hotel.neighborhood}`,
      city: hotel.city,
      country: hotel.country,
      phone: hotel.phone,
      unitPrice: unitUsd,
      unitLabel: 'nights',
      commissionRate: hotel.commissionRate,
      historyTarget: {
        id: hotel.id,
        kind: 'stay',
        title: hotel.name,
        subtitle: `${hotel.brand} · ${hotel.neighborhood}`,
        cityId: hotel.cityId,
        city: hotel.city,
        currentPriceUsd: hotel.baseNightlyUsd,
        unitLabel: 'night',
      },
    });
  };

  const openFlightCheckout = (route: FlightRoute, paxOverride?: number) => {
    const effectiveCabin: CabinClass = route.isPrivateJet ? 'private_jet' : flightCabin;
    const mult = route.isPrivateJet ? 1 : selectedCabinOption.multiplier;
    const tripFactor = flightTripType === 'round_trip' ? 1.85 : 1;
    const unitUsd = Math.round(route.baseEconomyUsd * mult * tripFactor);
    const pax = paxOverride ?? directPaxCount ?? 1;
    setUnits(route.isPrivateJet ? 1 : pax);
    initPaymentForAmount(unitUsd * (route.isPrivateJet ? 1 : pax));
    setCheckout({
      category: route.isPrivateJet ? 'helicopter' : 'flight',
      commissionCategoryOverride: 'transport_drivers',
      title: `${route.airline} ${route.flightNumber} (${route.originIata} → ${route.destIata})`,
      placeName: `${effectiveCabin.replace('_', ' ').toUpperCase()} · ${route.aircraft} · ${
        flightTripType === 'round_trip' ? 'Round-Trip' : 'One-Way'
      }`,
      city: route.originCity,
      country: route.originCountry,
      phone: route.airportPhone,
      unitPrice: unitUsd,
      unitLabel: route.isPrivateJet ? 'charter' : 'passengers',
      commissionRate: route.commissionRate,
      flightNumber: route.flightNumber,
      historyTarget: {
        id: route.id,
        kind: 'flight',
        title: `${route.flightNumber} ${route.originCity} (${route.originIata}) -> ${route.destCity} (${route.destIata})`,
        subtitle: `${route.airline} · Base Economy 1-Way Benchmark`,
        cityId: route.originCityId,
        city: route.originCity,
        currentPriceUsd: route.baseEconomyUsd,
        unitLabel: 'seat',
      },
    });
  };

  const directAeroplaneCandidate = useMemo(() => {
    const originId = flightOriginId !== 'all' ? flightOriginId : selectedCityId;
    const destId =
      flightDestId !== 'all' && flightDestId !== originId
        ? flightDestId
        : AIRPORT_HUBS.find((h) => h.cityId !== originId)?.cityId || 'london';

    const existing = filteredFlights.find(
      (r) =>
        (r.originCityId === originId && r.destCityId === destId) ||
        (flightStopsFilter === 'private' ? r.isPrivateJet : true)
    );
    if (existing && (flightDestId === 'all' || existing.destCityId === destId)) {
      return existing;
    }
    const originHub = AIRPORT_HUBS.find((h) => h.cityId === originId) || AIRPORT_HUBS[0];
    const destHub = AIRPORT_HUBS.find((h) => h.cityId === destId) || AIRPORT_HUBS[1];
    return synthesizeAllianceRoute(originHub, destHub);
  }, [flightOriginId, flightDestId, selectedCityId, filteredFlights, flightStopsFilter]);

  const handleOpenDirectAeroplaneBooking = () => {
    setSection('flights');
    openFlightCheckout(directAeroplaneCandidate, directPaxCount);
  };

  const openTourCheckout = (tour: MarketplaceTourItem) => {
    setUnits(2);
    initPaymentForAmount(tour.priceUsd * 2);
    setCheckout({
      category: 'travel_pass',
      commissionCategoryOverride: 'tours_activities',
      title: tour.title,
      placeName: `${tour.category} · ${tour.operatorName}`,
      city: tour.city,
      country: tour.country,
      phone: tour.phone,
      unitPrice: tour.priceUsd,
      unitLabel: 'guests',
      commissionRate: 0.14,
    });
  };

  const openMobilityCheckout = (mob: MobilityListing) => {
    setUnits(1);
    initPaymentForAmount(mob.priceUsd);
    setCheckout({
      category: mob.mode,
      title: mob.title,
      placeName: mob.operator,
      city: mob.city,
      country: mob.country,
      phone: mob.phone,
      unitPrice: mob.priceUsd,
      unitLabel: mob.mode === 'taxi' ? 'trips' : 'days',
      commissionRate: mob.commissionRate,
    });
  };

  const openAviationCheckout = (av: AviationListing) => {
    setUnits(1);
    initPaymentForAmount(av.priceUsd);
    setCheckout({
      category: av.kind === 'helicopter' ? 'helicopter' : 'flight',
      title: av.title,
      placeName: av.operatorOrCode,
      city: av.city,
      country: av.country,
      phone: av.phone,
      unitPrice: av.priceUsd,
      unitLabel: av.kind === 'airport' ? 'VIP passes' : 'passengers',
      commissionRate: av.commissionRate,
    });
  };

  const openPriceAlertEditor = (params: {
    listingId: string;
    listingType: PriceAlertListingType;
    listingTitle: string;
    cityId: string;
    city: string;
    currentPriceUsd: number;
  }) => {
    const existing = alertsByListingId.get(params.listingId);
    const suggestedTarget = existing
      ? existing.targetPriceUsd
      : Math.max(15, Math.round(params.currentPriceUsd * 0.85));
    setAlertTargetInput(String(suggestedTarget));
    setAlertFeedback(null);
    setPriceAlertModal({
      ...params,
      existingAlert: existing,
    });
  };

  const handleSubmitPriceAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!priceAlertModal) return;
    const numericTarget = Math.round(Number(alertTargetInput));
    if (!Number.isFinite(numericTarget) || numericTarget < 10 || numericTarget > 500000) {
      setAlertFeedback('Enter a target nightly rate between $10 and $500,000.');
      return;
    }
    setAlertSaving(true);
    setAlertFeedback(null);
    try {
      if (priceAlertModal.existingAlert && onUpdatePriceAlert) {
        const isNowTriggered = priceAlertModal.currentPriceUsd < numericTarget;
        await onUpdatePriceAlert(priceAlertModal.existingAlert.id, {
          targetPriceUsd: numericTarget,
          currentPriceUsd: priceAlertModal.currentPriceUsd,
          active: true,
          triggered: isNowTriggered,
          dismissedAlert: false,
        });
      } else if (onSavePriceAlert) {
        await onSavePriceAlert({
          listingId: priceAlertModal.listingId,
          listingType: priceAlertModal.listingType,
          listingTitle: priceAlertModal.listingTitle,
          cityId: priceAlertModal.cityId,
          city: priceAlertModal.city,
          currentPriceUsd: priceAlertModal.currentPriceUsd,
          targetPriceUsd: numericTarget,
        });
      }
      setBookingConfirmedNotice(
        `Price alert armed for ${priceAlertModal.listingTitle}: you will be notified in-app when the rate drops below $${numericTarget}/night.`
      );
      setPriceAlertModal(null);
    } catch (err) {
      setAlertFeedback(
        err instanceof Error ? err.message : 'Unable to save price alert right now.'
      );
    } finally {
      setAlertSaving(false);
    }
  };

  const handleCheckLiveRates = async () => {
    setRateCheckBusy(true);
    setAlertFeedback(null);
    try {
      const res = await fetch('/api/marketplace/live-rates');
      const parsed = await safeParseResponseJson<{
        rates?: Record<
          string,
          { priceUsd: number; originalPriceUsd?: number; flashDropActive?: boolean }
        >;
      }>(res);
      if (parsed.ok && parsed.data?.rates && onSyncPriceAlertRates) {
        await onSyncPriceAlertRates(parsed.data.rates);
      }
      setCatalogRefreshNonce((n) => n + 1);
    } catch {
      // Offline fallback already handled cleanly
    } finally {
      setRateCheckBusy(false);
    }
  };

  const handleSimulatePriceDrop = async (
    alert: PriceAlertRecord,
    mode: 'drop' | 'reset'
  ) => {
    setRateCheckBusy(true);
    setAlertFeedback(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new Error('Sign in to sync live price alerts.');
      }
      const nextPriceUsd =
        mode === 'drop'
          ? Math.max(
              10,
              Math.min(
                Math.round(alert.targetPriceUsd - 15),
                Math.round(alert.baselinePriceUsd * 0.72)
              )
            )
          : alert.baselinePriceUsd;
      const res = await fetch('/api/marketplace/price-drop', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          listingId: alert.listingId,
          ...(mode === 'reset' ? { reset: true } : { newPriceUsd: nextPriceUsd }),
        }),
      });
      const parsed = await safeParseResponseJson<{ ok?: boolean; currentPriceUsd?: number }>(res);
      if (!parsed.ok) {
        throw new Error(parsed.error || 'Unable to update live rate.');
      }
      await handleCheckLiveRates();
    } catch (err) {
      setAlertFeedback(
        err instanceof Error ? err.message : 'Unable to simulate live rate update.'
      );
    } finally {
      setRateCheckBusy(false);
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkout) return;
    const baseUsd = Number((checkout.unitPrice * units).toFixed(2));
    const split = calculateBookingSplit({
      grossAmountUsd: baseUsd,
      bookingCategory: checkout.category,
    });
    const bookingCode = generateBookingVerificationCode(checkout.city.slice(0, 3));
    const cancellationPolicy =
      'Free cancellation up to 24h before check-in; automatic refund & commission reversal.';

    setSubmitting(true);
    setBookingMsg(null);
    try {
      const authRes = await validateAndAuthorizePayment(
        paymentState,
        split.grossAmountUsd,
        checkout.title,
        walletBalanceUsd
      );

      const isFlightCheckout =
        checkout.category === 'flight' || checkout.category === 'helicopter';
      const paxInfo =
        isFlightCheckout && leadPassengerName.trim()
          ? ` · Pax: ${leadPassengerName.trim()}`
          : '';
      const seatInfo = isFlightCheckout ? ` · ${directSeatPref} Seat` : '';

      await onConfirmBooking({
        category: checkout.category,
        itemTitle: checkout.title,
        placeName: `${checkout.placeName}${paxInfo}${seatInfo}`.slice(0, 160),
        city: checkout.city,
        country: checkout.country,
        placePhone: checkout.phone,
        amountUsd: split.grossAmountUsd,
        commissionUsd: split.appCommissionUsd,
        checkInDate,
        paymentMethod: paymentState.method,
        paymentReference: `${authRes.providerLabel} (${authRes.maskedAccount})`,
        bookingCode,
        partnerShareUsd: split.partnerShareUsd,
        commissionRatePct: split.commissionRatePct,
        commissionCategory: checkout.commissionCategoryOverride || split.commissionCategory,
        cancellationPolicy,
        flightNumber: checkout.flightNumber,
      });
      setBookingConfirmedNotice(
        `Confirmed: ${checkout.title} (${units} ${checkout.unitLabel}) · Code ${bookingCode} · $${split.grossAmountUsd.toFixed(2)}`
      );
      setCheckout(null);
    } catch (err) {
      setBookingMsg(err instanceof Error ? err.message : 'Unable to confirm booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplyIntentRoute = (intent: TripIntentType, cityId: string) => {
    onSelectCity(cityId);
    setShowAllCities(false);
    if (intent === 'stays' || intent === 'business') {
      setSection('hotels');
    } else if (intent === 'mobility') {
      setSection('mobility');
    } else if (intent === 'flights') {
      setSection('flights');
    } else if (intent === 'sightseeing') {
      setSection('tours');
    } else if (intent === 'education') {
      onOpenDestinationGuide?.();
    } else if (intent === 'community') {
      onOpenCommunity?.();
    }
  };

  const resetMarketplaceFilters = () => {
    setSearchTerm('');
    setInclusiveFilter('all');
    setShowAllCities(true);
    setSortBy('recommended');
    setStayFilter('All');
    setMaxStayPriceUsd(1500);
    setHotelTierFilter('All');
    setHotelAmenityFilter('All');
    setHotelFreeCancelOnly(false);
    setMaxHotelPriceUsd(1200);
    setFlightOriginId('all');
    setFlightDestId('all');
    setFlightStopsFilter('all');
    setTourCategoryFilter('All');
    setTourLanguageFilter('All');
    setTourWomenSafeOnly(false);
    setMaxTourPriceUsd(250);
    setMobilityFilter('all');
    setAviationFilter('all');
  };

  return (
    <div className="space-y-6">
      {/* Interactive Global World Map & Continent > Country > City > Place Discovery */}
      <GlobalExplorerPanel
        selectedCityId={selectedCityId}
        onSelectCity={(cid) => {
          onSelectCity(cid);
          setShowAllCities(false);
        }}
        onJumpToMarketplace={(target) => {
          if (target === 'hotels') onOpenHotelPlatform?.();
          else if (target === 'flights') onOpenFlightPlatform?.();
        }}
      />

      {/* Page Prompt: Where are you going & what are you intending to do? */}
      <TripIntentPlanner
        selectedCityId={selectedCityId}
        tripPlans={tripPlans}
        onSelectCity={(cid) => {
          onSelectCity(cid);
          setShowAllCities(false);
        }}
        onSaveTripPlan={onSaveTripPlan}
        onDeleteTripPlan={onDeleteTripPlan}
        onApplyIntentRoute={handleApplyIntentRoute}
      />

      {bookingConfirmedNotice && (
        <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{bookingConfirmedNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setBookingConfirmedNotice(null)}
            className="text-[11px] underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Toolbar: City Selector + Search + Category Switch */}
      <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-neutral-950 dark:text-white">
              {activeCity.city}, {activeCity.country}
            </h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              {activeCity.region} · Currency: {activeCity.currency} · Search &amp; filter hotels, flights, tours, stays &amp; transfers
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search hotels, flights, tours, stays..."
                aria-label="Search marketplace listings"
                className="pl-9 pr-7 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-orange-50 w-56 sm:w-64"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={selectedCityId}
              onChange={(e) => {
                onSelectCity(e.target.value);
                setShowAllCities(false);
              }}
              aria-label="Select destination city"
              className="px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-medium cursor-pointer"
            >
              {GLOBAL_CITIES.map((c) => (
                <option key={c.id} value={c.id} className="bg-white dark:bg-neutral-950">
                  {c.city}, {c.country}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowAllCities((prev) => !prev)}
              className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showAllCities
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-300 hover:bg-orange-50 dark:hover:bg-neutral-900'
              }`}
            >
              {showAllCities ? 'Showing Worldwide' : 'Show Worldwide'}
            </button>

            <button
              type="button"
              onClick={refreshGpsLocation}
              title={
                gpsStatus === 'active' && gpsAccuracyMeters
                  ? `Live GPS accuracy ±${gpsAccuracyMeters}m — click to refresh`
                  : 'Refresh live GPS location for real-time hotel & tour distances'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                gpsStatus === 'active'
                  ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                  : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-300 hover:bg-orange-50 dark:hover:bg-neutral-900'
              }`}
            >
              <Navigation className="w-3.5 h-3.5 shrink-0" />
              <span>
                {gpsStatus === 'active'
                  ? `GPS Live${gpsAccuracyMeters ? ` (±${gpsAccuracyMeters}m)` : ''}`
                  : gpsStatus === 'locating'
                    ? 'Locating GPS...'
                    : 'Enable GPS Distance'}
              </span>
              <RefreshCw className="w-3 h-3 opacity-70" />
            </button>

            <button
              type="button"
              onClick={() => setPriceAlertsOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                triggeredAlertsCount > 0
                  ? 'border-emerald-400 dark:border-emerald-500/50 bg-emerald-600 text-white'
                  : priceAlertsOpen || activeAlertsCount > 0
                    ? 'border-orange-400 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300'
                    : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900'
              }`}
            >
              {triggeredAlertsCount > 0 ? (
                <BellRing className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Bell className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                Price Alerts ({activeAlertsCount}
                {triggeredAlertsCount > 0 ? ` · ${triggeredAlertsCount} drop` : ''})
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSection('flights');
                handleOpenDirectAeroplaneBooking();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plane className="w-3.5 h-3.5 shrink-0" />
              <span>Book Aeroplane</span>
            </button>

            <button
              type="button"
              onClick={() => {
                void handleShareExplore();
              }}
              aria-label="Share itinerary and saved places link"
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                shareCopied
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 border-neutral-950 dark:border-orange-600 text-white'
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

        {shareFeedback && (
          <div className="px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/80 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
            <span>{shareFeedback}</span>
            <button
              type="button"
              onClick={() => setShareFeedback(null)}
              className="text-[11px] underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Category Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-neutral-100 dark:border-orange-500/15">
          {(
            [
              { id: 'hotels', label: `Hotels (${filteredHotels.length})`, icon: Hotel },
              { id: 'flights', label: `Aeroplanes & Flights (${filteredFlights.length})`, icon: Plane },
              { id: 'tours', label: `Tours (${filteredTours.length})`, icon: Ticket },
              { id: 'photographers', label: `Photographers (${PHOTOGRAPHERS_CATALOG.length})`, icon: Camera },
              { id: 'stays', label: `${t.staysTab} (${filteredStays.length})`, icon: Building2 },
              { id: 'mobility', label: `${t.mobilityTab} (${filteredMobility.length})`, icon: Car },
              { id: 'aviation', label: `${t.aviationTab} (${filteredAviation.length})`, icon: Sparkles },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-neutral-950 dark:bg-orange-600 text-white'
                    : 'text-neutral-600 dark:text-neutral-300 hover:bg-orange-50 dark:hover:bg-neutral-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Inclusive Access Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-neutral-100 dark:border-orange-500/15">
          <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mr-1">
            Inclusive Filters:
          </span>
          <button
            type="button"
            onClick={() => setInclusiveFilter('all')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              inclusiveFilter === 'all'
                ? 'bg-neutral-950 dark:bg-orange-600 text-white'
                : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300'
            }`}
          >
            All
          </button>
          {(Object.keys(INCLUSIVE_FILTER_LABELS) as InclusiveFilterKey[]).map((key) => {
            const active = inclusiveFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setInclusiveFilter(active ? 'all' : key)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                }`}
              >
                {INCLUSIVE_FILTER_LABELS[key]}
              </button>
            );
          })}
          {subscriptionTier && (
            <span className="ml-auto inline-flex items-center gap-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                {catalogLoading
                  ? 'Syncing live marketplace API...'
                  : `${catalogSource === 'api' ? 'Live API' : 'Offline Cache'} · 0% Tourist Surcharge`}
              </span>
              {catalogError && (
                <button
                  type="button"
                  onClick={() => setCatalogRefreshNonce((n) => n + 1)}
                  className="underline text-orange-600 dark:text-orange-400 cursor-pointer"
                >
                  Retry
                </button>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Price Alerts Manager Drawer */}
      {priceAlertsOpen && (
        <section
          aria-label="Hotel and Stay Price Alert Watchlist"
          className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white/95 dark:bg-neutral-950/95 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                <Bell className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <span>Hotel &amp; Stay Price Alert Watchlist ({priceAlerts.length})</span>
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                Get instant in-app alerts when any monitored hotel or stay drops below your target nightly price.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCheckLiveRates()}
                disabled={rateCheckBusy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-semibold disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${rateCheckBusy ? 'animate-spin' : ''}`} />
                <span>{rateCheckBusy ? 'Checking Rates...' : 'Check Live Rates'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPriceAlertsOpen(false)}
                aria-label="Close Price Alerts Manager"
                className="p-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {alertFeedback && (
            <p className="text-xs text-red-600 dark:text-red-400">{alertFeedback}</p>
          )}

          {priceAlerts.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-neutral-200 dark:border-neutral-800 text-xs text-neutral-600 dark:text-neutral-400">
              No price alerts set yet. Click <strong>Set Price Alert</strong> on any hotel or stay card below to monitor rate drops.
            </div>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-black/60">
              {priceAlerts.map((alert) => {
                const dropped =
                  alert.active && (alert.triggered || alert.currentPriceUsd < alert.targetPriceUsd);
                const matchedHotel =
                  alert.listingType === 'hotel'
                    ? apiHotels.find((h) => h.id === alert.listingId) ||
                      HOTEL_LISTINGS.find((h) => h.id === alert.listingId)
                    : undefined;
                const matchedStay =
                  alert.listingType === 'stay'
                    ? apiStays.find((s) => s.id === alert.listingId) ||
                      STAY_LISTINGS.find((s) => s.id === alert.listingId)
                    : undefined;
                return (
                  <div
                    key={alert.id}
                    className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-neutral-950 dark:text-white">
                          {alert.listingTitle}
                        </span>
                        <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {alert.listingType === 'hotel' ? 'Hotel' : 'Stay'} · {alert.city}
                        </span>
                        {dropped ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px]">
                            <TrendingDown className="w-3 h-3" />
                            Below Target!
                          </span>
                        ) : alert.active ? (
                          <span className="px-2 py-0.5 rounded bg-orange-500/15 text-orange-700 dark:text-orange-300 font-semibold text-[11px]">
                            Monitoring
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 font-semibold text-[11px]">
                            Paused
                          </span>
                        )}
                      </div>
                      <div className="font-mono tabular-nums text-neutral-700 dark:text-neutral-300">
                        Current: <strong>${alert.currentPriceUsd}/night</strong> · Target:{' '}
                        <strong>&lt; ${alert.targetPriceUsd}/night</strong> · Baseline: $
                        {alert.baselinePriceUsd}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          openPriceAlertEditor({
                            listingId: alert.listingId,
                            listingType: alert.listingType,
                            listingTitle: alert.listingTitle,
                            cityId: alert.cityId,
                            city: alert.city,
                            currentPriceUsd: alert.currentPriceUsd,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:border-orange-400 text-neutral-800 dark:text-neutral-200 font-medium cursor-pointer"
                      >
                        Edit Target
                      </button>

                      {onUpdatePriceAlert && (
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdatePriceAlert(alert.id, { active: !alert.active })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 hover:border-orange-400 text-neutral-800 dark:text-neutral-200 font-medium cursor-pointer"
                        >
                          {alert.active ? (
                            <>
                              <Pause className="w-3 h-3" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3" />
                              <span>Resume</span>
                            </>
                          )}
                        </button>
                      )}

                      {alert.currentPriceUsd >= alert.targetPriceUsd ? (
                        <button
                          type="button"
                          disabled={rateCheckBusy}
                          onClick={() => void handleSimulatePriceDrop(alert, 'drop')}
                          className="px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Test Price Drop
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={rateCheckBusy}
                          onClick={() => void handleSimulatePriceDrop(alert, 'reset')}
                          className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 font-medium cursor-pointer disabled:opacity-50"
                        >
                          Reset Rate
                        </button>
                      )}

                      {(matchedHotel || matchedStay) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (matchedHotel) openHotelCheckout(matchedHotel);
                            else if (matchedStay) openStayCheckout(matchedStay);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
                        >
                          Book Now
                        </button>
                      )}

                      {onDeletePriceAlert && (
                        <button
                          type="button"
                          onClick={() => void onDeletePriceAlert(alert.id)}
                          aria-label={`Remove price alert for ${alert.listingTitle}`}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION: HOTELS */}
      {section === 'hotels' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['All', '5-Star Luxury', 'Boutique', 'Resort & Spa', 'Business'] as const).map(
                  (tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setHotelTierFilter(tier)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        hotelTierFilter === tier
                          ? 'bg-orange-600 text-white'
                          : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-orange-50 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {tier}
                    </button>
                  )
                )}
              </div>

              {onOpenHotelPlatform && (
                <button
                  type="button"
                  onClick={onOpenHotelPlatform}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <Hotel className="w-3.5 h-3.5" />
                  <span>Open Full Hotel Booking Platform</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-neutral-100 dark:border-orange-500/15 text-xs">
              <label className="inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                <span>Amenity:</span>
                <select
                  value={hotelAmenityFilter}
                  onChange={(e) => setHotelAmenityFilter(e.target.value as HotelAmenityFilter)}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white cursor-pointer"
                >
                  <option value="All">All Amenities</option>
                  <option value="Pool">Pool</option>
                  <option value="Spa & Gym">Spa &amp; Gym</option>
                  <option value="Airport Shuttle">Airport Shuttle</option>
                  <option value="Breakfast Included">Breakfast Included</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                <span>Room:</span>
                <select
                  value={hotelRoomClass}
                  onChange={(e) => setHotelRoomClass(e.target.value as RoomCategoryId)}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white cursor-pointer"
                >
                  {ROOM_TIERS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                <span>Max/night:</span>
                <select
                  value={maxHotelPriceUsd}
                  onChange={(e) => setMaxHotelPriceUsd(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono cursor-pointer"
                >
                  <option value={1200}>Any Price</option>
                  <option value={300}>Up to $300</option>
                  <option value={500}>Up to $500</option>
                  <option value={800}>Up to $800</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  checked={hotelFreeCancelOnly}
                  onChange={(e) => setHotelFreeCancelOnly(e.target.checked)}
                  className="rounded border-neutral-300 text-orange-600 focus:ring-orange-500"
                />
                <span>Free cancellation</span>
              </label>

              <label className="inline-flex items-center gap-1.5 ml-auto text-neutral-600 dark:text-neutral-300">
                <span>Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as
                        | 'recommended'
                        | 'price_asc'
                        | 'rating_desc'
                        | 'distance_asc'
                    )
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white cursor-pointer"
                >
                  <option value="recommended">Recommended</option>
                  <option value="price_asc">Lowest Price</option>
                  <option value="rating_desc">Top Rated</option>
                  <option value="distance_asc">Nearest to Me (GPS)</option>
                </select>
              </label>
            </div>
          </div>

          {filteredHotels.length === 0 ? (
            <div className="p-8 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 text-center space-y-2">
              <p className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
                No hotels matched your current filters.
              </p>
              <button
                type="button"
                onClick={resetMarketplaceFilters}
                className="px-4 py-2 text-xs font-medium bg-orange-600 hover:bg-orange-500 text-white rounded-lg cursor-pointer"
              >
                Reset Hotel Filters &amp; Show Worldwide
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {filteredHotels.map((hotel) => {
                const nightlyUsd = Math.round(hotel.baseNightlyUsd * selectedRoomTier.multiplier);
                const origNightlyUsd =
                  hotel.flashDropActive && hotel.originalNightlyUsd
                    ? Math.round(hotel.originalNightlyUsd * selectedRoomTier.multiplier)
                    : null;
                const existingAlert = alertsByListingId.get(hotel.id);
                const alertTriggered =
                  Boolean(existingAlert?.active) &&
                  (Boolean(existingAlert?.triggered) ||
                    hotel.baseNightlyUsd < (existingAlert?.targetPriceUsd ?? 0));
                const distanceKm = userCoords
                  ? calculateDistanceKm(userCoords, hotel.coordinates)
                  : null;
                return (
                  <article
                    key={hotel.id}
                    className="rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5"
                  >
                    <div className="aspect-[4/3] bg-neutral-200 dark:bg-neutral-900 overflow-hidden relative">
                      <img
                        src={hotel.image}
                        alt={hotel.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      {hotel.insiderExclusive && (
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-neutral-950/85 text-amber-300 text-[11px] font-semibold">
                          Insider Perks
                        </span>
                      )}
                      {hotel.flashDropActive && (
                        <span className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                          <TrendingDown className="w-3 h-3" />
                          <span>Price Drop</span>
                        </span>
                      )}
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                          <span>
                            {hotel.tier} · {hotel.city}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono font-medium text-neutral-800 dark:text-neutral-200 tabular-nums">
                            <Star className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
                            {hotel.reviewScore.toFixed(2)} ({hotel.reviewCount})
                          </span>
                        </div>
                        <h3 className="font-display text-lg font-semibold text-neutral-950 dark:text-white leading-snug">
                          {hotel.name}
                        </h3>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400">
                          {hotel.neighborhood} · {hotel.amenities.slice(0, 3).join(' · ')}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-mono font-semibold tabular-nums">
                            <Navigation className="w-3 h-3 shrink-0" />
                            {distanceKm !== null
                              ? formatPhysicalDistanceKm(distanceKm)
                              : gpsStatus === 'locating'
                                ? 'Locating GPS...'
                                : 'GPS unavailable'}
                          </span>
                          {hotel.freeCancellation && (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-medium">
                              Free 24h Cancel
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300">
                            {selectedRoomTier.label}
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15 space-y-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-1.5">
                            {origNightlyUsd && origNightlyUsd > nightlyUsd && (
                              <span className="font-mono text-xs text-neutral-400 line-through tabular-nums">
                                ${origNightlyUsd}
                              </span>
                            )}
                            <span className="font-mono text-lg font-bold text-neutral-950 dark:text-white tabular-nums">
                              ${nightlyUsd}
                            </span>
                            <span className="text-xs text-neutral-500 dark:text-neutral-400"> / night</span>
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPriceHistoryModalTarget({
                                  id: hotel.id,
                                  kind: 'stay',
                                  title: hotel.name,
                                  subtitle: `${hotel.brand} · ${hotel.neighborhood}`,
                                  cityId: hotel.cityId,
                                  city: hotel.city,
                                  currentPriceUsd: hotel.baseNightlyUsd,
                                  unitLabel: 'night',
                                  onBook: () => openHotelCheckout(hotel),
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                            >
                              <History className="w-3 h-3 text-orange-500" />
                              <span>History</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openPriceAlertEditor({
                                  listingId: hotel.id,
                                  listingType: 'hotel',
                                  listingTitle: hotel.name,
                                  cityId: hotel.cityId,
                                  city: hotel.city,
                                  currentPriceUsd: hotel.baseNightlyUsd,
                                })
                              }
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
                                alertTriggered
                                  ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                  : existingAlert?.active
                                    ? 'border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300'
                                    : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
                              }`}
                            >
                              {alertTriggered ? (
                                <BellRing className="w-3 h-3" />
                              ) : (
                                <Bell className="w-3 h-3" />
                              )}
                              <span>
                                {alertTriggered
                                  ? `Dropped < $${existingAlert?.targetPriceUsd}`
                                  : existingAlert?.active
                                    ? `Alert < $${existingAlert.targetPriceUsd}`
                                    : 'Set Price Alert'}
                              </span>
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <a
                            href={`tel:${hotel.phone.replace(/\s+/g, '')}`}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => onDirectionsTo(hotel.name, hotel.coordinates)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                          >
                            <Compass className="w-3.5 h-3.5" />
                            <span>Map</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openHotelCheckout(hotel)}
                            className="flex-1 py-2 px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Book Hotel
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION: FLIGHTS & DIRECT AEROPLANE BOOKING */}
      {section === 'flights' && (
        <div className="space-y-4">
          {/* Direct Aeroplane Instant Booking Card */}
          <div className="p-4 sm:p-5 rounded-xl border border-teal-500/35 bg-[#0B1D3A] text-white space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
                  <Plane className="w-3.5 h-3.5" />
                  <span>Direct Aeroplane Booking Engine</span>
                </p>
                <h3 className="font-display text-base sm:text-lg font-bold">
                  {directAeroplaneCandidate.originCity} ({directAeroplaneCandidate.originIata}) →{' '}
                  {directAeroplaneCandidate.destCity} ({directAeroplaneCandidate.destIata}) ·{' '}
                  {directAeroplaneCandidate.aircraft}
                </h3>
              </div>
              <div className="inline-flex rounded-lg bg-white/10 p-1 self-start text-xs">
                {(
                  [
                    { id: 'round_trip', label: 'Round-Trip' },
                    { id: 'one_way', label: 'One-Way' },
                  ] as const
                ).map((tOpt) => (
                  <button
                    key={tOpt.id}
                    type="button"
                    onClick={() => setFlightTripType(tOpt.id)}
                    className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                      flightTripType === tOpt.id
                        ? 'bg-orange-600 text-white'
                        : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    {tOpt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-12 gap-2.5 items-end text-xs">
              <div className="lg:col-span-3">
                <label className="block text-[11px] text-slate-300 mb-1">Travel Date</label>
                <input
                  type="date"
                  value={checkInDate}
                  onChange={(e) => setCheckInDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-white/10 border border-white/20 text-white"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-[11px] text-slate-300 mb-1">Passengers</label>
                <select
                  value={directPaxCount}
                  onChange={(e) => setDirectPaxCount(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-lg bg-white/10 border border-white/20 text-white font-mono cursor-pointer"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n} className="bg-slate-900 text-white">
                      {n} Pax
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className="block text-[11px] text-slate-300 mb-1">Seat</label>
                <select
                  value={directSeatPref}
                  onChange={(e) =>
                    setDirectSeatPref(e.target.value as 'Window' | 'Aisle' | 'Front Cabin')
                  }
                  className="w-full px-2.5 py-2 rounded-lg bg-white/10 border border-white/20 text-white cursor-pointer"
                >
                  <option value="Window" className="bg-slate-900 text-white">
                    Window
                  </option>
                  <option value="Aisle" className="bg-slate-900 text-white">
                    Aisle
                  </option>
                  <option value="Front Cabin" className="bg-slate-900 text-white">
                    Front Cabin
                  </option>
                </select>
              </div>
              <div className="lg:col-span-2">
                <div className="text-[11px] text-slate-300">Direct Fare</div>
                <div className="font-mono text-lg font-bold text-teal-300 tabular-nums">
                  $
                  {Math.round(
                    directAeroplaneCandidate.baseEconomyUsd *
                      (directAeroplaneCandidate.isPrivateJet ? 1 : selectedCabinOption.multiplier) *
                      (flightTripType === 'round_trip' ? 1.85 : 1) *
                      (directAeroplaneCandidate.isPrivateJet ? 1 : directPaxCount)
                  )}
                </div>
              </div>
              <div className="col-span-2 sm:col-span-4 lg:col-span-3">
                <button
                  type="button"
                  onClick={handleOpenDirectAeroplaneBooking}
                  className="w-full py-2.5 px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-bold cursor-pointer whitespace-nowrap"
                >
                  Book Aeroplane Now
                </button>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end text-xs">
              <div className="md:col-span-3 space-y-1">
                <label className="block font-medium text-neutral-600 dark:text-neutral-400">
                  From Airport
                </label>
                <select
                  value={flightOriginId}
                  onChange={(e) => setFlightOriginId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white cursor-pointer"
                >
                  <option value="all">Any Origin</option>
                  {AIRPORT_HUBS.map((hub) => (
                    <option key={hub.cityId} value={hub.cityId}>
                      {hub.city} ({hub.iata})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    const prevOrigin = flightOriginId;
                    setFlightOriginId(flightDestId);
                    setFlightDestId(prevOrigin);
                  }}
                  aria-label="Swap origin and destination airports"
                  className="w-full md:w-10 h-9 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black hover:border-orange-500 text-orange-600 dark:text-orange-400 flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              <div className="md:col-span-3 space-y-1">
                <label className="block font-medium text-neutral-600 dark:text-neutral-400">
                  To Airport
                </label>
                <select
                  value={flightDestId}
                  onChange={(e) => setFlightDestId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white cursor-pointer"
                >
                  <option value="all">Any Destination</option>
                  {AIRPORT_HUBS.map((hub) => (
                    <option key={hub.cityId} value={hub.cityId}>
                      {hub.city} ({hub.iata})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2 space-y-1">
                <label className="block font-medium text-neutral-600 dark:text-neutral-400">
                  Cabin
                </label>
                <select
                  value={flightCabin}
                  onChange={(e) => setFlightCabin(e.target.value as CabinClass)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white cursor-pointer"
                >
                  {CABIN_OPTIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 flex items-center justify-end gap-2">
                {onOpenFlightPlatform && (
                  <button
                    type="button"
                    onClick={onOpenFlightPlatform}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Plane className="w-3.5 h-3.5" />
                    <span>Full Plane Platform</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-orange-500/15 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Flights' },
                    { id: 'nonstop', label: 'Nonstop Only' },
                    { id: 'private', label: 'Private Jet Charters' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFlightStopsFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-md font-medium cursor-pointer ${
                      flightStopsFilter === opt.id
                        ? 'bg-orange-600 text-white'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <label className="inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                <span>Sort:</span>
                <select
                  value={flightSort}
                  onChange={(e) => setFlightSort(e.target.value as 'price' | 'duration')}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white cursor-pointer"
                >
                  <option value="price">Lowest Fare</option>
                  <option value="duration">Shortest Flight</option>
                </select>
              </label>
            </div>
          </div>

          {filteredFlights.length === 0 ? (
            <div className="p-8 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 text-center space-y-2">
              <p className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
                No flights matched your route criteria.
              </p>
              <button
                type="button"
                onClick={resetMarketplaceFilters}
                className="px-4 py-2 text-xs font-medium bg-orange-600 hover:bg-orange-500 text-white rounded-lg cursor-pointer"
              >
                Show All Worldwide Routes
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredFlights.map((route) => {
                const effectiveMult = route.isPrivateJet ? 1 : selectedCabinOption.multiplier;
                const priceUsd = Math.round(route.baseEconomyUsd * effectiveMult);
                return (
                  <article
                    key={route.id}
                    className="rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-orange-600 dark:text-orange-400">
                          {route.airline} · {route.flightNumber}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 font-mono text-[11px] text-neutral-700 dark:text-neutral-300">
                          {route.isPrivateJet
                            ? 'Private Jet Charter'
                            : route.stops === 0
                              ? 'Nonstop'
                              : route.stopNote || '1 Stop'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="font-mono text-xl font-bold text-neutral-950 dark:text-white">
                            {route.originIata}
                          </div>
                          <div className="text-xs text-neutral-600 dark:text-neutral-400">
                            {route.originCity} · {route.departureTime}
                          </div>
                        </div>

                        <div className="flex-1 text-center px-2">
                          <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                            {route.durationLabel}
                          </div>
                          <div className="h-px bg-neutral-200 dark:bg-neutral-800 my-1" />
                          <div className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                            {route.aircraft}
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="font-mono text-xl font-bold text-neutral-950 dark:text-white">
                            {route.destIata}
                          </div>
                          <div className="text-xs text-neutral-600 dark:text-neutral-400">
                            {route.destCity} · {route.arrivalTime}
                          </div>
                        </div>
                      </div>

                      <div className="text-xs text-neutral-600 dark:text-neutral-400">
                        {route.baggage} · {route.perks.slice(0, 3).join(' · ')}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="font-mono text-lg font-bold text-neutral-950 dark:text-white tabular-nums">
                          ${priceUsd}
                        </span>
                        <span className="text-xs text-neutral-500 dark:text-neutral-400">
                          {' '}
                          / {route.isPrivateJet ? 'Private Jet' : selectedCabinOption.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setPriceHistoryModalTarget({
                              id: route.id,
                              kind: 'flight',
                              title: `${route.flightNumber} ${route.originCity} (${route.originIata}) -> ${route.destCity} (${route.destIata})`,
                              subtitle: `${route.airline} · Base Economy 1-Way Benchmark`,
                              cityId: route.originCityId,
                              city: route.originCity,
                              currentPriceUsd: route.baseEconomyUsd,
                              unitLabel: 'seat',
                              onBook: () => openFlightCheckout(route),
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5 text-orange-500" />
                          <span>Price History</span>
                        </button>
                        <a
                          href={`tel:${route.airportPhone.replace(/\s+/g, '')}`}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Desk</span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            onDirectionsTo(`${route.originCity} (${route.originIata})`, route.originCoords)
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5" />
                          <span>Airport</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openFlightCheckout(route)}
                          className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Book Aeroplane
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION: TOURS */}
      {section === 'tours' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  'All',
                  'Guided Walking',
                  'Wildlife & Safari',
                  'Cultural & Heritage',
                  'Local Guides & Rangers',
                ] as const
              ).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTourCategoryFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    tourCategoryFilter === cat
                      ? 'bg-orange-600 text-white'
                      : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-orange-50 dark:hover:bg-neutral-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-neutral-100 dark:border-orange-500/15 text-xs">
              <label className="inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                <span>Guide Language:</span>
                <select
                  value={tourLanguageFilter}
                  onChange={(e) => setTourLanguageFilter(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white cursor-pointer"
                >
                  <option value="All">All Languages</option>
                  <option value="English">English</option>
                  <option value="Swahili">Swahili</option>
                  <option value="French">French</option>
                  <option value="Japanese">Japanese</option>
                  <option value="Arabic">Arabic</option>
                  <option value="Spanish">Spanish</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                <span>Max/guest:</span>
                <select
                  value={maxTourPriceUsd}
                  onChange={(e) => setMaxTourPriceUsd(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono cursor-pointer"
                >
                  <option value={250}>Any Price</option>
                  <option value={45}>Up to $45</option>
                  <option value={75}>Up to $75</option>
                  <option value={120}>Up to $120</option>
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  checked={tourWomenSafeOnly}
                  onChange={(e) => setTourWomenSafeOnly(e.target.checked)}
                  className="rounded border-neutral-300 text-orange-600 focus:ring-orange-500"
                />
                <span>Women-Safe Verified</span>
              </label>

              <label className="inline-flex items-center gap-1.5 ml-auto text-neutral-600 dark:text-neutral-300">
                <span>Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as
                        | 'recommended'
                        | 'price_asc'
                        | 'rating_desc'
                        | 'distance_asc'
                    )
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white cursor-pointer"
                >
                  <option value="recommended">Recommended</option>
                  <option value="price_asc">Lowest Price</option>
                  <option value="rating_desc">Top Rated</option>
                  <option value="distance_asc">Nearest to Me (GPS)</option>
                </select>
              </label>
            </div>
          </div>

          {filteredTours.length === 0 ? (
            <div className="p-8 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 text-center space-y-2">
              <p className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
                No tours matched your current filters.
              </p>
              <button
                type="button"
                onClick={resetMarketplaceFilters}
                className="px-4 py-2 text-xs font-medium bg-orange-600 hover:bg-orange-500 text-white rounded-lg cursor-pointer"
              >
                Reset Tour Filters &amp; Show Worldwide
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {filteredTours.map((tour) => {
                const distanceKm = userCoords
                  ? calculateDistanceKm(userCoords, tour.coordinates)
                  : null;
                return (
                <article
                  key={tour.id}
                  className="rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div className="aspect-[4/3] bg-neutral-200 dark:bg-neutral-900 overflow-hidden relative">
                    <img
                      src={tour.image}
                      alt={tour.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-neutral-950/85 text-white text-[11px] font-semibold">
                      {tour.category}
                    </span>
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-orange-500" />
                          {tour.city}, {tour.country}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono font-medium text-neutral-800 dark:text-neutral-200 tabular-nums">
                          <Star className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
                          {tour.rating.toFixed(2)}
                        </span>
                      </div>

                      <h3 className="font-display text-lg font-semibold text-neutral-950 dark:text-white leading-snug">
                        {tour.title}
                      </h3>

                      <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2">
                        {tour.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-600 dark:text-neutral-300">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-mono font-semibold tabular-nums">
                          <Navigation className="w-3 h-3 shrink-0" />
                          {distanceKm !== null
                            ? formatPhysicalDistanceKm(distanceKm)
                            : gpsStatus === 'locating'
                              ? 'Locating GPS...'
                              : 'GPS unavailable'}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900">
                          <Clock className="w-3 h-3 text-orange-500" />
                          {tour.durationLabel}
                        </span>
                        {tour.womenSafeVerified && (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-medium">
                            Women-Safe
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15 space-y-3">
                      <div className="flex items-baseline justify-between">
                        <div>
                          <span className="font-mono text-lg font-bold text-neutral-950 dark:text-white tabular-nums">
                            ${tour.priceUsd}
                          </span>
                          <span className="text-xs text-neutral-500 dark:text-neutral-400"> / guest</span>
                        </div>
                        <VoyaVerifiedBadge
                          compact
                          partnerName={tour.operatorName}
                          rating={tour.rating}
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <a
                          href={`tel:${tour.phone.replace(/\s+/g, '')}`}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Call</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => onDirectionsTo(tour.title, tour.coordinates)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5" />
                          <span>Map</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openTourCheckout(tour)}
                          className="flex-1 py-2 px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Book Tour
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION: STAYS */}
      {section === 'stays' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {(['All', 'Airbnb', 'Penthouse', 'House', 'Hotel'] as const).map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setStayFilter(sub)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    stayFilter === sub
                      ? 'bg-orange-600 text-white'
                      : 'bg-white/95 dark:bg-neutral-950/90 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-300 hover:bg-orange-50 dark:hover:bg-neutral-900'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={maxStayPriceUsd}
                onChange={(e) => setMaxStayPriceUsd(Number(e.target.value))}
                aria-label="Filter stays by max nightly price"
                className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-neutral-950 dark:text-white font-mono cursor-pointer"
              >
                <option value={1500}>Any Price</option>
                <option value={180}>Up to $180</option>
                <option value={320}>Up to $320</option>
                <option value={500}>Up to $500</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'recommended' | 'price_asc' | 'rating_desc')
                }
                aria-label="Sort stays"
                className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-neutral-950 dark:text-white cursor-pointer"
              >
                <option value="recommended">Recommended</option>
                <option value="price_asc">Lowest Price</option>
                <option value="rating_desc">Top Rated</option>
              </select>
            </div>
          </div>

          {filteredStays.length === 0 ? (
            <div className="p-8 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 text-center space-y-2">
              <p className="text-sm font-medium text-neutral-950 dark:text-neutral-100">
                No {stayFilter === 'All' ? 'stays' : stayFilter} matched in {activeCity.city}.
              </p>
              <button
                type="button"
                onClick={resetMarketplaceFilters}
                className="px-4 py-2 text-xs font-medium bg-orange-600 hover:bg-orange-500 text-white rounded-lg cursor-pointer"
              >
                View All Worldwide Stays
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {filteredStays.map((stay) => {
                const existingAlert = alertsByListingId.get(stay.id);
                const alertTriggered =
                  Boolean(existingAlert?.active) &&
                  (Boolean(existingAlert?.triggered) ||
                    stay.nightlyUsd < (existingAlert?.targetPriceUsd ?? 0));
                return (
                <article
                  key={stay.id}
                  className="rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <div className="aspect-[4/3] bg-neutral-200 dark:bg-neutral-900 overflow-hidden relative">
                    <img
                      src={stay.image}
                      alt={stay.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    {stay.flashDropActive && (
                      <span className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center gap-1">
                        <TrendingDown className="w-3 h-3" />
                        <span>Price Drop</span>
                      </span>
                    )}
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                        <span>
                          {stay.subtype} · {stay.neighborhood}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono font-medium text-neutral-800 dark:text-neutral-200 tabular-nums">
                          <Star className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
                          {stay.rating.toFixed(2)}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-semibold text-neutral-950 dark:text-white leading-snug">
                        {stay.title}
                      </h3>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">
                        {stay.guests} guests · {stay.bedrooms} bedrooms · {stay.amenities.slice(0, 2).join(' · ')}
                      </p>
                      <div className="flex flex-wrap items-center gap-1">
                        {inferPaymentAcceptanceForCity(stay.cityId).map((pm) => (
                          <span
                            key={pm}
                            className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 text-[10px] font-medium text-neutral-600 dark:text-neutral-300"
                          >
                            {pm === 'mpesa' ? 'M-Pesa' : pm === 'card' ? 'Card' : 'Cash'}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15 space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-1.5">
                          {stay.flashDropActive &&
                            stay.originalNightlyUsd &&
                            stay.originalNightlyUsd > stay.nightlyUsd && (
                              <span className="font-mono text-xs text-neutral-400 line-through tabular-nums">
                                ${stay.originalNightlyUsd}
                              </span>
                            )}
                          <span className="font-mono text-lg font-bold text-neutral-950 dark:text-white tabular-nums">
                            ${stay.nightlyUsd}
                          </span>
                          <span className="text-xs text-neutral-500 dark:text-neutral-400"> / night</span>
                        </div>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPriceHistoryModalTarget({
                                id: stay.id,
                                kind: 'stay',
                                title: stay.title,
                                subtitle: `${stay.subtype} · ${stay.neighborhood}`,
                                cityId: stay.cityId,
                                city: stay.city,
                                currentPriceUsd: stay.nightlyUsd,
                                unitLabel: 'night',
                                onBook: () => openStayCheckout(stay),
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                          >
                            <History className="w-3 h-3 text-orange-500" />
                            <span>History</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              openPriceAlertEditor({
                                listingId: stay.id,
                                listingType: 'stay',
                                listingTitle: stay.title,
                                cityId: stay.cityId,
                                city: stay.city,
                                currentPriceUsd: stay.nightlyUsd,
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
                              alertTriggered
                                ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                : existingAlert?.active
                                  ? 'border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300'
                                  : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
                            }`}
                          >
                            {alertTriggered ? (
                              <BellRing className="w-3 h-3" />
                            ) : (
                              <Bell className="w-3 h-3" />
                            )}
                            <span>
                              {alertTriggered
                                ? `Dropped < $${existingAlert?.targetPriceUsd}`
                                : existingAlert?.active
                                  ? `Alert < $${existingAlert.targetPriceUsd}`
                                  : 'Set Price Alert'}
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <a
                          href={`tel:${stay.phone.replace(/\s+/g, '')}`}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 transition-colors"
                          title={`Call ${stay.phone}`}
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>{t.callPlace}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => onDirectionsTo(stay.title, stay.coordinates)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5" />
                          <span>{t.getDirections}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openStayCheckout(stay)}
                          className="flex-1 py-2 px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {t.bookNow}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION: MOBILITY */}
      {section === 'mobility' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: 'All Mobility' },
                { id: 'taxi', label: 'City & Airport Taxis' },
                { id: 'car_hire', label: 'Online Car Hire' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMobilityFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  mobilityFilter === opt.id
                    ? 'bg-orange-600 text-white'
                    : 'bg-white/95 dark:bg-neutral-950/90 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredMobility.map((mob) => (
              <article
                key={mob.id}
                className="rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-neutral-200 dark:bg-neutral-900 overflow-hidden">
                  <img
                    src={mob.image}
                    alt={mob.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">
                      {mob.mode === 'taxi' ? 'Taxi Service' : 'Online Car Hire'} · {mob.city}, {mob.country}
                    </div>
                    <h3 className="font-display text-lg font-semibold text-neutral-950 dark:text-white">
                      {mob.title}
                    </h3>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      {mob.operator} · {mob.vehicleClass}
                    </p>
                    <VoyaVerifiedBadge compact partnerName={mob.operator} />
                  </div>

                  <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15 space-y-3">
                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="font-mono text-lg font-bold text-neutral-950 dark:text-white tabular-nums">
                          ${mob.priceUsd}
                        </span>
                        <span className="text-xs text-neutral-500 dark:text-neutral-400"> {mob.unitLabel}</span>
                      </div>
                      <span className="text-xs text-orange-600 dark:text-orange-400 font-mono tabular-nums">
                        {Math.round(mob.commissionRate * 100)}% commission
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <a
                        href={`tel:${mob.phone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Call</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => onDirectionsTo(mob.title, mob.coordinates)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        <span>Map</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openMobilityCheckout(mob)}
                        className="flex-1 py-2 px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t.bookNow}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* SECTION: AVIATION */}
      {section === 'aviation' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: 'All Aviation' },
                  { id: 'airport', label: 'Airport Contacts & VIP' },
                  { id: 'flight', label: 'Plane Bookings' },
                  { id: 'helicopter', label: 'Helicopter Charters' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAviationFilter(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    aviationFilter === opt.id
                      ? 'bg-orange-600 text-white'
                      : 'bg-white/95 dark:bg-neutral-950/90 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {onOpenFlightPlatform && (
              <button
                type="button"
                onClick={onOpenFlightPlatform}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
              >
                <Plane className="w-3.5 h-3.5" />
                <span>Open Full Plane Booking Platform</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {filteredAviation.map((av) => (
              <article
                key={av.id}
                className="rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] bg-neutral-200 dark:bg-neutral-900 overflow-hidden">
                  <img
                    src={av.image}
                    alt={av.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">
                      {av.kind.toUpperCase()} · {av.city}, {av.country}
                    </div>
                    <h3 className="font-display text-lg font-semibold text-neutral-950 dark:text-white">
                      {av.title}
                    </h3>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      {av.operatorOrCode} · {av.routeOrTerminal}
                    </p>
                    <p className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
                      Desk: {av.phone}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15 space-y-3">
                    <div className="flex items-baseline justify-between">
                      <span className="font-mono text-lg font-bold text-neutral-950 dark:text-white tabular-nums">
                        ${av.priceUsd}
                      </span>
                      <span className="text-xs text-orange-600 dark:text-orange-400 font-mono tabular-nums">
                        {Math.round(av.commissionRate * 100)}% commission
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <a
                        href={`tel:${av.phone.replace(/\s+/g, '')}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Contact Airport</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => onDirectionsTo(av.title, av.coordinates)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                      >
                        <Compass className="w-3.5 h-3.5" />
                        <span>Route</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openAviationCheckout(av)}
                        className="flex-1 py-2 px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        Book
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* SECTION: PHOTOGRAPHERS */}
      {section === 'photographers' && (
        <PhotographerBookingPanel
          selectedCityId={selectedCityId}
          walletBalanceUsd={walletBalanceUsd}
          defaultEmail={defaultEmail}
          defaultMpesaPhone={defaultMpesaPhone}
          onConfirmBooking={onConfirmBooking}
        />
      )}

      {/* Checkout Modal */}
      {checkout && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
                  Instant Reservation &amp; Place Settlement
                </p>
                <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white mt-0.5">
                  {checkout.title}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {checkout.placeName} · {checkout.city}, {checkout.country}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckout(null)}
                aria-label="Close booking dialog"
                className="p-1.5 rounded-lg text-neutral-500 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={checkInDate}
                    onChange={(e) => setCheckInDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Quantity ({checkout.unitLabel})
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={units}
                    onChange={(e) => setUnits(Math.max(1, Number(e.target.value) || 1))}
                    required
                    className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono tabular-nums"
                  />
                </div>
              </div>

              {(checkout.category === 'flight' || checkout.category === 'helicopter') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                      Lead Passenger Name
                    </label>
                    <input
                      type="text"
                      value={leadPassengerName}
                      onChange={(e) => setLeadPassengerName(e.target.value)}
                      placeholder="Full passport name"
                      maxLength={80}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                      Seat Preference
                    </label>
                    <select
                      value={directSeatPref}
                      onChange={(e) =>
                        setDirectSeatPref(e.target.value as 'Window' | 'Aisle' | 'Front Cabin')
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
                    >
                      <option value="Window">Window Seat</option>
                      <option value="Aisle">Aisle Seat</option>
                      <option value="Front Cabin">Front Cabin / Extra Legroom</option>
                    </select>
                  </div>
                </div>
              )}

              {checkout.historyTarget && (
                <PriceDropHistoryChart
                  target={checkout.historyTarget}
                  livePriceReports={livePriceReports}
                  existingAlerts={priceAlerts}
                  onSetAlertThreshold={async ({ target, thresholdUsd }) => {
                    if (target.kind === 'stay' && onSavePriceAlert) {
                      await onSavePriceAlert({
                        listingId: target.id,
                        listingType: target.id.startsWith('hotel') ? 'hotel' : 'stay',
                        listingTitle: target.title,
                        cityId: target.cityId,
                        city: target.city,
                        currentPriceUsd: target.currentPriceUsd,
                        targetPriceUsd: thresholdUsd,
                      });
                    } else if (target.kind === 'flight') {
                      const token = await auth.currentUser?.getIdToken().catch(() => null);
                      await fetch('/api/alerts/flight-price-threshold', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          ...(token ? { Authorization: `Bearer ${token}` } : {}),
                        },
                        body: JSON.stringify({
                          targetId: target.id,
                          title: target.title,
                          cityId: target.cityId,
                          city: target.city,
                          currentPriceUsd: target.currentPriceUsd,
                          thresholdUsd,
                        }),
                      }).catch(() => undefined);
                    }
                  }}
                  compact
                />
              )}

              <PaymentMethodSelector
                value={paymentState}
                onChange={setPaymentState}
                includeWallet={true}
                walletBalanceUsd={walletBalanceUsd}
                amountUsd={Number((checkout.unitPrice * units).toFixed(2))}
              />

              {(() => {
                const baseUsd = Number((checkout.unitPrice * units).toFixed(2));
                const split = calculateBookingSplit({
                  grossAmountUsd: baseUsd,
                  bookingCategory: checkout.category,
                });
                return (
                  <div className="p-3.5 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-orange-500/20 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-neutral-600 dark:text-neutral-400">
                        Fare ({units} {checkout.unitLabel})
                      </span>
                      <span className="font-mono text-neutral-900 dark:text-neutral-100 tabular-nums">
                        ${split.grossAmountUsd.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-neutral-600 dark:text-neutral-400">
                        Tourist Service Surcharge
                      </span>
                      <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        $0.00 (Price shown = price paid)
                      </span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-neutral-200 dark:border-neutral-800">
                      <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                        Total Charge
                      </span>
                      <span className="font-mono font-bold text-neutral-950 dark:text-neutral-100 tabular-nums">
                        ${split.grossAmountUsd.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300 pt-1 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Escrow Protected (released after you confirm service) · Money-Back &amp; Auto-Rebook Guarantee on Navia Verified no-shows.</span>
                    </p>
                  </div>
                );
              })()}

              {bookingMsg && (
                <p className="text-xs text-red-600 dark:text-red-400">{bookingMsg}</p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {submitting
                  ? 'Authorizing & Confirming...'
                  : `Confirm & Pay $${(checkout.unitPrice * units).toFixed(2)}`}
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Set / Edit Price Alert Modal */}
      {priceAlertModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Set Hotel or Stay Price Alert"
        >
          <div className="w-full max-w-md rounded-xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
                  {priceAlertModal.listingType === 'hotel' ? 'Hotel' : 'Stay'} Price Drop Alert
                </p>
                <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white mt-0.5">
                  {priceAlertModal.listingTitle}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {priceAlertModal.city} · Base Nightly Rate:{' '}
                  <span className="font-mono font-semibold text-neutral-900 dark:text-white">
                    ${priceAlertModal.currentPriceUsd}/night
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPriceAlertModal(null)}
                aria-label="Close price alert modal"
                className="p-1.5 rounded-lg text-neutral-500 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPriceAlert} className="space-y-4">
              <div className="space-y-2">
                <span className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Quick Target Discount
                </span>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {[
                    { label: '-10%', factor: 0.9 },
                    { label: '-15%', factor: 0.85 },
                    { label: '-25%', factor: 0.75 },
                  ].map((opt) => {
                    const calc = Math.max(
                      10,
                      Math.round(priceAlertModal.currentPriceUsd * opt.factor)
                    );
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setAlertTargetInput(String(calc))}
                        className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black hover:border-orange-500 font-mono text-neutral-900 dark:text-white cursor-pointer"
                      >
                        {opt.label} (${calc})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="price-alert-threshold"
                  className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1"
                >
                  Notify me when base nightly rate drops below (USD)
                </label>
                <input
                  id="price-alert-threshold"
                  type="number"
                  min={10}
                  max={500000}
                  required
                  value={alertTargetInput}
                  onChange={(e) => setAlertTargetInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono tabular-nums"
                />
                {Number(alertTargetInput) > priceAlertModal.currentPriceUsd && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-1">
                    Current rate (${priceAlertModal.currentPriceUsd}) is already below ${alertTargetInput} — this alert will trigger right away!
                  </p>
                )}
              </div>

              {alertFeedback && (
                <p className="text-xs text-red-600 dark:text-red-400">{alertFeedback}</p>
              )}

              <div className="flex items-center gap-2 pt-1">
                {priceAlertModal.existingAlert && onDeletePriceAlert && (
                  <button
                    type="button"
                    disabled={alertSaving}
                    onClick={async () => {
                      if (!priceAlertModal.existingAlert) return;
                      setAlertSaving(true);
                      try {
                        await onDeletePriceAlert(priceAlertModal.existingAlert.id);
                        setPriceAlertModal(null);
                      } finally {
                        setAlertSaving(false);
                      }
                    }}
                    className="px-3 py-2.5 rounded-lg border border-red-300 dark:border-red-500/35 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
                <button
                  type="submit"
                  disabled={alertSaving}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {alertSaving
                    ? 'Saving Alert...'
                    : priceAlertModal.existingAlert
                      ? 'Update Price Alert'
                      : 'Arm Price Alert'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <PriceDropHistoryModal
        target={priceHistoryModalTarget}
        livePriceReports={livePriceReports}
        existingAlerts={priceAlerts}
        onSetAlertThreshold={async ({ target, thresholdUsd }) => {
          if (target.kind === 'stay' && onSavePriceAlert) {
            await onSavePriceAlert({
              listingId: target.id,
              listingType: target.id.startsWith('hotel') ? 'hotel' : 'stay',
              listingTitle: target.title,
              cityId: target.cityId,
              city: target.city,
              currentPriceUsd: target.currentPriceUsd,
              targetPriceUsd: thresholdUsd,
            });
          } else if (target.kind === 'flight') {
            const token = await auth.currentUser?.getIdToken().catch(() => null);
            await fetch('/api/alerts/flight-price-threshold', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
              },
              body: JSON.stringify({
                targetId: target.id,
                title: target.title,
                cityId: target.cityId,
                city: target.city,
                currentPriceUsd: target.currentPriceUsd,
                thresholdUsd,
              }),
            }).catch(() => undefined);
          }
        }}
        onClose={() => setPriceHistoryModalTarget(null)}
        onProceedToBook={() => {
          const bookFn = priceHistoryModalTarget?.onBook;
          setPriceHistoryModalTarget(null);
          bookFn?.();
        }}
      />
    </div>
  );
}
