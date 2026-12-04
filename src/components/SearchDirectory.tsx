import { useMemo, useState } from 'react';
import {
  BedDouble,
  Building2,
  Calendar,
  CheckCircle2,
  Compass,
  GraduationCap,
  Hotel,
  Landmark,
  Leaf,
  MapPin,
  Navigation,
  Phone,
  Plane,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  X,
} from 'lucide-react';
import {
  calculateBookingSplit,
  generateBookingVerificationCode,
} from '../config/commissionConfig';
import {
  INCLUSIVE_FILTER_LABELS,
  inferInclusiveTagsForListing,
  inferPaymentAcceptanceForCity,
} from '../data/phaseUpgradesData';
import { LOCAL_BUSINESS_SPOTLIGHTS } from '../data/discoveryPassportData';
import {
  AIRPORT_HUBS,
  GLOBAL_CITIES,
  HOTEL_LISTINGS,
  IMG_EXECUTIVE_FLEET,
  IMG_HAPPY_TRAVELERS,
  IMG_HERO_PENTHOUSE,
  IMG_HOTEL_LOBBY,
  IMG_HOTEL_RESORT,
  IMG_HOTEL_SUITE,
  IMG_PRIVATE_HELI,
  IMG_SAFARI_VILLA,
  POINTS_OF_INTEREST,
  STAY_LISTINGS,
} from '../data/globalData';
import type {
  BookingCategory,
  BusinessImageKey,
  BusinessProfileRecord,
  CommissionCategoryKey,
  InclusiveFilterKey,
  PaymentAcceptanceMethod,
  PaymentMethodType,
  SubscriptionTier,
  VisitedPlaceCategory,
  VisitedPlaceRecord,
} from '../types';
import {
  PaymentMethodSelector,
  createDefaultPaymentState,
  validateAndAuthorizePayment,
  type PaymentInputState,
} from './PaymentMethodSelector';

export type SearchCategoryFilter =
  | 'all'
  | 'local_spotlights'
  | 'hotels'
  | 'stays'
  | 'landmarks'
  | 'universities'
  | 'airports'
  | 'partners';

type SortOption = 'relevance' | 'rating' | 'price_low' | 'price_high';

interface SearchResultItem {
  id: string;
  category: Exclude<SearchCategoryFilter, 'all'>;
  categoryLabel: string;
  visitedCategory: VisitedPlaceCategory;
  title: string;
  subtitle: string;
  description: string;
  cityId: string;
  city: string;
  country: string;
  neighborhood?: string;
  rating?: number;
  reviewCount?: number;
  priceUsd?: number;
  commissionRate?: number;
  freeCancellation?: boolean;
  isLocalEco?: boolean;
  sustainabilityBadge?: string;
  hoursOrTerminal?: string;
  phone: string;
  image?: string;
  coordinates: { lat: number; lng: number };
  highlights: string[];
  inclusiveTags: InclusiveFilterKey[];
  paymentMethods: PaymentAcceptanceMethod[];
  partnerId?: string;
  verificationStatus?: 'verified' | 'pending';
  customCommissionRatePct?: number;
  availabilityOpen?: boolean;
  searchBlob: string;
}

interface SearchDirectoryProps {
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  walletBalanceUsd: number;
  subscriptionTier?: SubscriptionTier;
  defaultEmail?: string;
  defaultMpesaPhone?: string;
  businesses: BusinessProfileRecord[];
  visitedPlaces: VisitedPlaceRecord[];
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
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
  }) => Promise<void>;
  onCreateVisitedPlace: (payload: {
    placeName: string;
    category: VisitedPlaceCategory;
    cityId: string;
    visitedDate: string;
    rating: 1 | 2 | 3 | 4 | 5;
    reviewNote: string;
    wouldRecommend: boolean;
  }) => Promise<void>;
  onOpenHotelsTab: () => void;
  onOpenDestinationTab: () => void;
}

const BUSINESS_IMAGE_MAP: Record<BusinessImageKey, string> = {
  penthouse: IMG_HERO_PENTHOUSE,
  hotel_lobby: IMG_HOTEL_LOBBY,
  hotel_pool: IMG_HOTEL_RESORT,
  safari_villa: IMG_SAFARI_VILLA,
  executive_fleet: IMG_EXECUTIVE_FLEET,
  aviation_heli: IMG_PRIVATE_HELI,
  happy_travelers: IMG_HAPPY_TRAVELERS,
};

const QUICK_PRESETS: Array<{ label: string; query: string }> = [
  { label: 'Eco & Local Only', query: 'eco' },
  { label: 'Luxury Hotels', query: 'luxury' },
  { label: 'Safari & Wildlife', query: 'safari' },
  { label: 'Pool & Spa', query: 'pool' },
  { label: 'Museums & History', query: 'museum' },
  { label: 'Free Cancellation', query: 'free cancellation' },
  { label: 'Universities', query: 'university' },
  { label: 'International Airports', query: 'airport' },
];

const CATEGORY_TABS: Array<{
  id: SearchCategoryFilter;
  label: string;
}> = [
  { id: 'all', label: 'All Results' },
  { id: 'local_spotlights', label: 'Local & Eco Spotlights' },
  { id: 'hotels', label: 'Hotels & Resorts' },
  { id: 'stays', label: 'Stays & Villas' },
  { id: 'landmarks', label: 'Places to Visit' },
  { id: 'universities', label: 'Universities' },
  { id: 'airports', label: 'Airports' },
  { id: 'partners', label: 'Partners' },
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getCategoryIcon(category: Exclude<SearchCategoryFilter, 'all'>) {
  switch (category) {
    case 'local_spotlights':
      return Leaf;
    case 'hotels':
      return Hotel;
    case 'stays':
      return BedDouble;
    case 'landmarks':
      return Landmark;
    case 'universities':
      return GraduationCap;
    case 'airports':
      return Plane;
    case 'partners':
      return Store;
  }
}

export function SearchDirectory({
  selectedCityId,
  onSelectCity,
  walletBalanceUsd,
  defaultEmail = '',
  defaultMpesaPhone = '',
  businesses,
  visitedPlaces,
  onDirectionsTo,
  onConfirmBooking,
  onCreateVisitedPlace,
  onOpenHotelsTab,
  onOpenDestinationTab,
}: SearchDirectoryProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<SearchCategoryFilter>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [ecoOnly, setEcoOnly] = useState(false);
  const [inclusiveFilter, setInclusiveFilter] = useState<'all' | InclusiveFilterKey>('all');
  const [maxPriceUsd, setMaxPriceUsd] = useState<number>(0);
  const [sortBy, setSortBy] = useState<SortOption>('relevance');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [markingVisitedId, setMarkingVisitedId] = useState<string | null>(null);
  const [justMarkedIds, setJustMarkedIds] = useState<Record<string, boolean>>({});
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Quick booking modal state for hotels & stays
  const [bookingTarget, setBookingTarget] = useState<SearchResultItem | null>(null);
  const [checkInDate, setCheckInDate] = useState(todayIso());
  const [nights, setNights] = useState(2);
  const [paymentInput, setPaymentInput] = useState<PaymentInputState>(() =>
    createDefaultPaymentState({
      paypalEmail: defaultEmail,
      mpesaPhone: defaultMpesaPhone,
    })
  );
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingProgress, setBookingProgress] = useState<string | null>(null);

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const allItems = useMemo<SearchResultItem[]>(() => {
    const items: SearchResultItem[] = [];

    for (const h of HOTEL_LISTINGS) {
      const highlights = [...h.highlights.slice(0, 2), ...h.amenities.slice(0, 3)];
      const extraTokens = [
        h.name,
        h.brand,
        h.tier,
        h.neighborhood,
        h.city,
        h.country,
        h.freeCancellation ? 'free cancellation' : '',
        'hotel resort stay accommodation',
        ...h.highlights,
        ...h.amenities,
      ];
      items.push({
        id: `hotel_${h.id}`,
        category: 'hotels',
        categoryLabel: h.tier,
        visitedCategory: 'hotel',
        title: h.name,
        subtitle: `${h.brand} · ${h.neighborhood}`,
        description: h.highlights.join(' · '),
        cityId: h.cityId,
        city: h.city,
        country: h.country,
        neighborhood: h.neighborhood,
        rating: h.reviewScore,
        reviewCount: h.reviewCount,
        priceUsd: h.baseNightlyUsd,
        commissionRate: h.commissionRate,
        freeCancellation: h.freeCancellation,
        hoursOrTerminal: `Check-in ${h.checkInTime} · Out ${h.checkOutTime}`,
        phone: h.phone,
        image: h.image || IMG_HOTEL_SUITE,
        coordinates: h.coordinates,
        highlights,
        inclusiveTags: inferInclusiveTagsForListing(
          `${h.name} ${h.tier} ${h.highlights.join(' ')} ${h.amenities.join(' ')} ${h.city}`
        ),
        paymentMethods: inferPaymentAcceptanceForCity(h.cityId),
        verificationStatus: 'verified',
        availabilityOpen: true,
        searchBlob: extraTokens.join(' ').toLowerCase(),
      });
    }

    for (const s of STAY_LISTINGS) {
      const extraTokens = [
        s.title,
        s.subtype,
        s.neighborhood,
        s.city,
        s.country,
        'stay airbnb villa penthouse house lodging accommodation',
        ...s.amenities,
      ];
      items.push({
        id: `stay_${s.id}`,
        category: 'stays',
        categoryLabel: s.subtype,
        visitedCategory: 'stay',
        title: s.title,
        subtitle: `${s.subtype} · ${s.neighborhood} · ${s.guests} guests · ${s.bedrooms} bd`,
        description: s.amenities.join(' · '),
        cityId: s.cityId,
        city: s.city,
        country: s.country,
        neighborhood: s.neighborhood,
        rating: s.rating,
        priceUsd: s.nightlyUsd,
        commissionRate: s.commissionRate,
        hoursOrTerminal: `${s.guests} guests max · ${s.bedrooms} bedroom${s.bedrooms > 1 ? 's' : ''}`,
        phone: s.phone,
        image: s.image || IMG_HERO_PENTHOUSE,
        coordinates: s.coordinates,
        highlights: s.amenities.slice(0, 4),
        inclusiveTags: inferInclusiveTagsForListing(
          `${s.title} ${s.subtype} ${s.amenities.join(' ')} ${s.city}`
        ),
        paymentMethods: inferPaymentAcceptanceForCity(s.cityId),
        verificationStatus: 'verified',
        availabilityOpen: true,
        searchBlob: extraTokens.join(' ').toLowerCase(),
      });
    }

    for (const p of POINTS_OF_INTEREST) {
      const isEdu = p.kind === 'education';
      const extraTokens = [
        p.name,
        p.categoryLabel,
        p.description,
        p.city,
        p.country,
        isEdu ? 'university campus college school education' : 'landmark tourist visit sightseeing attraction museum park',
      ];
      items.push({
        id: `poi_${p.id}`,
        category: isEdu ? 'universities' : 'landmarks',
        categoryLabel: p.categoryLabel,
        visitedCategory: isEdu ? 'university' : 'landmark',
        title: p.name,
        subtitle: p.categoryLabel,
        description: p.description,
        cityId: p.cityId,
        city: p.city,
        country: p.country,
        hoursOrTerminal: p.hours,
        phone: p.phone,
        coordinates: p.coordinates,
        highlights: [p.hours],
        inclusiveTags: inferInclusiveTagsForListing(
          `${p.name} ${p.categoryLabel} ${p.description} ${p.city}`
        ),
        paymentMethods: inferPaymentAcceptanceForCity(p.cityId),
        searchBlob: extraTokens.join(' ').toLowerCase(),
      });
    }

    for (const a of AIRPORT_HUBS) {
      const extraTokens = [
        a.airportName,
        a.iata,
        a.terminal,
        a.city,
        a.country,
        'airport terminal flight aviation hub international transit',
      ];
      items.push({
        id: `airport_${a.cityId}_${a.iata}`,
        category: 'airports',
        categoryLabel: `Airport · ${a.iata}`,
        visitedCategory: 'transit',
        title: `${a.airportName} (${a.iata})`,
        subtitle: `${a.terminal} · International Gateway`,
        description: `Direct international gateway serving ${a.city}, ${a.country}. Tap Directions for terminal navigation.`,
        cityId: a.cityId,
        city: a.city,
        country: a.country,
        hoursOrTerminal: `${a.terminal} · 24h Operations`,
        phone: a.phone,
        coordinates: a.coordinates,
        highlights: [`IATA ${a.iata}`, a.terminal],
        inclusiveTags: ['wheelchair', 'family', 'senior'],
        paymentMethods: inferPaymentAcceptanceForCity(a.cityId),
        searchBlob: extraTokens.join(' ').toLowerCase(),
      });
    }

    for (const loc of LOCAL_BUSINESS_SPOTLIGHTS) {
      const catLabel =
        loc.category === 'local_restaurant'
          ? 'Local Dining'
          : loc.category === 'artisan'
            ? 'Artisan Maker'
            : 'Eco-Certified Stay';
      const extraTokens = [
        loc.name,
        loc.tagline,
        loc.description,
        loc.sustainabilityBadge,
        loc.neighborhood,
        loc.city,
        loc.country,
        'local locally owned eco sustainable independent artisan',
      ];
      items.push({
        id: `spot_${loc.id}`,
        category: 'local_spotlights',
        categoryLabel: catLabel,
        visitedCategory:
          loc.category === 'local_restaurant'
            ? 'restaurant'
            : loc.category === 'eco_stay'
              ? 'stay'
              : 'other',
        title: loc.name,
        subtitle: `${catLabel} · ${loc.neighborhood} · ${loc.priceLabel}`,
        description: loc.description,
        cityId: loc.cityId,
        city: loc.city,
        country: loc.country,
        neighborhood: loc.neighborhood,
        rating: loc.rating,
        isLocalEco: true,
        sustainabilityBadge: loc.sustainabilityBadge,
        hoursOrTerminal: `${loc.hours} · ${loc.priceLabel}`,
        phone: loc.phone,
        coordinates: loc.coordinates,
        highlights: [loc.sustainabilityBadge, loc.neighborhood],
        inclusiveTags: inferInclusiveTagsForListing(
          `${loc.name} ${loc.tagline} ${loc.description} ${loc.sustainabilityBadge} ${loc.city}`
        ),
        paymentMethods: inferPaymentAcceptanceForCity(loc.cityId),
        searchBlob: extraTokens.join(' ').toLowerCase(),
      });
    }

    for (const b of businesses) {
      const cityHub =
        GLOBAL_CITIES.find((c) => c.id === b.cityId) || GLOBAL_CITIES[0];
      const status = b.verificationStatus || 'pending';
      const extraTokens = [
        b.companyName,
        b.category.replace(/_/g, ' '),
        b.tagline,
        b.description,
        b.city,
        b.country,
        status,
        'partner local business',
      ];
      items.push({
        id: `biz_${b.id}`,
        category: 'partners',
        categoryLabel: b.category.replace(/_/g, ' '),
        visitedCategory: 'other',
        title: b.companyName,
        subtitle: b.tagline || (status === 'verified' ? 'Verified Partner' : 'Pending Verification'),
        description: b.description,
        cityId: b.cityId,
        city: b.city,
        country: b.country,
        rating: b.rating,
        reviewCount: b.reviewCount,
        priceUsd: typeof b.listingPriceUsd === 'number' && b.listingPriceUsd > 0 ? b.listingPriceUsd : undefined,
        partnerId: b.id,
        verificationStatus: status,
        customCommissionRatePct: b.customCommissionRate,
        availabilityOpen: b.availabilityOpen !== false,
        freeCancellation: true,
        phone: b.contactPhone || '+1 800 555 0199',
        image: BUSINESS_IMAGE_MAP[b.coverImageKey] || IMG_HOTEL_LOBBY,
        coordinates: cityHub.center,
        highlights: [b.category.replace(/_/g, ' '), b.city],
        inclusiveTags: inferInclusiveTagsForListing(
          `${b.companyName} ${b.tagline} ${b.description} ${b.city}`
        ),
        paymentMethods: inferPaymentAcceptanceForCity(b.cityId),
        searchBlob: extraTokens.join(' ').toLowerCase(),
      });
    }

    return items;
  }, [businesses]);

  const visitedNameSet = useMemo(() => {
    const set = new Set<string>();
    for (const v of visitedPlaces) {
      set.add(v.placeName.trim().toLowerCase());
    }
    return set;
  }, [visitedPlaces]);

  // Filter by city, budget, eco flag, and text query first so category counts remain informative
  const baseMatched = useMemo(() => {
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    return allItems.filter((item) => {
      if (cityFilter !== 'all' && item.cityId !== cityFilter) return false;
      if (ecoOnly && !item.isLocalEco) return false;
      if (inclusiveFilter !== 'all' && !item.inclusiveTags.includes(inclusiveFilter)) {
        return false;
      }
      if (maxPriceUsd > 0) {
        if (item.priceUsd === undefined || item.priceUsd > maxPriceUsd) {
          return false;
        }
      }
      if (tokens.length > 0) {
        for (const tok of tokens) {
          if (!item.searchBlob.includes(tok)) return false;
        }
      }
      return true;
    });
  }, [allItems, cityFilter, ecoOnly, inclusiveFilter, maxPriceUsd, query]);

  const categoryCounts = useMemo(() => {
    const counts: Record<SearchCategoryFilter, number> = {
      all: baseMatched.length,
      local_spotlights: 0,
      hotels: 0,
      stays: 0,
      landmarks: 0,
      universities: 0,
      airports: 0,
      partners: 0,
    };
    for (const item of baseMatched) {
      counts[item.category] += 1;
    }
    return counts;
  }, [baseMatched]);

  const filteredResults = useMemo(() => {
    const list =
      categoryFilter === 'all'
        ? baseMatched
        : baseMatched.filter((item) => item.category === categoryFilter);

    const qLower = query.trim().toLowerCase();

    return [...list].sort((a, b) => {
      if (sortBy === 'rating') {
        return (b.rating ?? 0) - (a.rating ?? 0);
      }
      if (sortBy === 'price_low') {
        return (a.priceUsd ?? Number.MAX_SAFE_INTEGER) - (b.priceUsd ?? Number.MAX_SAFE_INTEGER);
      }
      if (sortBy === 'price_high') {
        return (b.priceUsd ?? -1) - (a.priceUsd ?? -1);
      }

      // Relevance sort: exact/prefix title match > active city > higher rating
      const aTitleMatch = qLower && a.title.toLowerCase().includes(qLower) ? 1 : 0;
      const bTitleMatch = qLower && b.title.toLowerCase().includes(qLower) ? 1 : 0;
      if (aTitleMatch !== bTitleMatch) return bTitleMatch - aTitleMatch;

      const aActiveCity = a.cityId === selectedCityId ? 1 : 0;
      const bActiveCity = b.cityId === selectedCityId ? 1 : 0;
      if (aActiveCity !== bActiveCity) return bActiveCity - aActiveCity;

      return (b.rating ?? 0) - (a.rating ?? 0);
    });
  }, [baseMatched, categoryFilter, query, selectedCityId, sortBy]);

  const handleResetFilters = () => {
    setQuery('');
    setCategoryFilter('all');
    setCityFilter('all');
    setEcoOnly(false);
    setInclusiveFilter('all');
    setMaxPriceUsd(0);
    setSortBy('relevance');
  };

  const handleMarkVisited = async (item: SearchResultItem) => {
    setMarkingVisitedId(item.id);
    try {
      await onCreateVisitedPlace({
        placeName: item.title,
        category: item.visitedCategory,
        cityId: item.cityId,
        visitedDate: todayIso(),
        rating: 5,
        reviewNote: `Saved from Search Directory (${item.city}, ${item.country}).`,
        wouldRecommend: true,
      });
      setJustMarkedIds((prev) => ({ ...prev, [item.id]: true }));
      setStatusNotice(`Added "${item.title}" to your Visits & Ratings history.`);
    } finally {
      setMarkingVisitedId(null);
    }
  };

  const handleOpenBookingModal = (item: SearchResultItem) => {
    setBookingTarget(item);
    setCheckInDate(todayIso());
    setNights(2);
    setBookingError(null);
    setBookingProgress(null);
  };

  const handleConfirmQuickBook = async () => {
    if (!bookingTarget || bookingTarget.priceUsd === undefined) return;
    if (bookingTarget.category === 'partners' && bookingTarget.verificationStatus !== 'verified') {
      setBookingError('This partner is pending admin verification and cannot accept bookings yet.');
      return;
    }

    const totalUsd = Number((bookingTarget.priceUsd * Math.max(1, nights)).toFixed(2));
    const bookingCategory: BookingCategory = bookingTarget.category === 'partners' ? 'travel_pass' : 'stay';
    const split = calculateBookingSplit({
      grossAmountUsd: totalUsd,
      bookingCategory,
      partnerId: bookingTarget.partnerId,
      customPartnerRatePct: bookingTarget.customCommissionRatePct,
    });
    const bookingCode = generateBookingVerificationCode(bookingTarget.city.slice(0, 3));
    const cancellationPolicy = bookingTarget.freeCancellation
      ? 'Free cancellation up to 24h before check-in; automatic wallet refund.'
      : 'Flexible refund up to 24h prior under NaviaGlobal Price Protection.';

    setBookingBusy(true);
    setBookingError(null);
    setBookingProgress(null);
    try {
      const authResult = await validateAndAuthorizePayment(
        paymentInput,
        totalUsd,
        `${bookingTarget.title} (${nights} nights) — ${bookingTarget.city}`,
        walletBalanceUsd,
        (statusText) => setBookingProgress(statusText)
      );

      await onConfirmBooking({
        category: bookingCategory,
        itemTitle: `${bookingTarget.title} (${nights} night${nights > 1 ? 's' : ''})`,
        placeName: bookingTarget.title,
        city: bookingTarget.city,
        country: bookingTarget.country,
        placePhone: bookingTarget.phone,
        amountUsd: split.grossAmountUsd,
        commissionUsd: split.appCommissionUsd,
        checkInDate,
        paymentMethod: paymentInput.method,
        paymentReference: `${authResult.providerLabel} (${authResult.maskedAccount}) · ${authResult.receiptCode}`,
        bookingCode,
        partnerId: bookingTarget.partnerId,
        partnerShareUsd: split.partnerShareUsd,
        commissionRatePct: split.commissionRatePct,
        commissionCategory: split.commissionCategory,
        cancellationPolicy,
      });

      setStatusNotice(
        `Reservation confirmed for ${bookingTarget.title} ($${totalUsd.toFixed(2)} USD · 0% Tourist Fee). QR Code: ${bookingCode}`
      );
      setBookingTarget(null);
    } catch (err) {
      setBookingError(
        err instanceof Error ? err.message : 'Unable to complete booking right now.'
      );
    } finally {
      setBookingBusy(false);
      setBookingProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Search Hero & Controls */}
      <section className="p-6 rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-neutral-950 dark:text-white">
              Search Hotels &amp; Places to Visit
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Find hotels, Airbnbs, villas, tourist attractions, universities, airports, and verified partner venues across all global destinations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setEcoOnly((prev) => !prev)}
              className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                ecoOnly
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-neutral-700 dark:text-neutral-200 hover:border-emerald-500'
              }`}
            >
              <Leaf className="w-3.5 h-3.5" />
              <span>Locally Owned &amp; Eco-Certified Only</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setCityFilter((prev) =>
                  prev === selectedCityId ? 'all' : selectedCityId
                )
              }
              className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                cityFilter === selectedCityId
                  ? 'border-orange-500 bg-orange-600 text-white'
                  : 'border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-neutral-700 dark:text-neutral-200 hover:border-orange-400'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>
                {cityFilter === selectedCityId
                  ? `Showing ${activeCity.city} Only`
                  : `Filter to ${activeCity.city}`}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenHotelsTab}
              className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:border-orange-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Full Hotels Platform
            </button>
          </div>
        </div>

        {/* Main Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by hotel, landmark, museum, university, airport IATA, city, or amenity (e.g. Serengeti, Shibuya, pool, Oxford)..."
            aria-label="Search hotels and places to visit"
            className="w-full pl-10 pr-24 py-3 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-sm text-neutral-950 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:border-orange-500"
          />
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-2">
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search query"
                className="p-1.5 rounded-md text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/70 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400 pr-1">
              {filteredResults.length} found
            </span>
          </div>
        </div>

        {/* Quick-Search Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-neutral-500 dark:text-neutral-400 mr-1">
              Quick look:
            </span>
            {QUICK_PRESETS.map((preset) => {
              const active = query.trim().toLowerCase() === preset.query;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setQuery(active ? '' : preset.query)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-orange-500 bg-orange-600 text-white'
                      : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Inclusive Travel Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-neutral-500 dark:text-neutral-400 mr-1">
              Inclusive access:
            </span>
            <button
              type="button"
              onClick={() => setInclusiveFilter('all')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                inclusiveFilter === 'all'
                  ? 'border-neutral-900 dark:border-orange-500 bg-neutral-900 dark:bg-orange-600 text-white'
                  : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-300'
              }`}
            >
              All Access
            </button>
            {(Object.keys(INCLUSIVE_FILTER_LABELS) as InclusiveFilterKey[]).map((key) => {
              const active = inclusiveFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setInclusiveFilter(active ? 'all' : key)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-300 hover:border-emerald-500'
                  }`}
                >
                  {INCLUSIVE_FILTER_LABELS[key]}
                </button>
              );
            })}
          </div>

        {/* Category Filter Tabs + City / Budget / Sort Controls */}
        <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800/80 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 xl:pb-0">
            {CATEGORY_TABS.map((tab) => {
              const isActive = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-neutral-950 dark:bg-orange-600 text-white'
                      : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono text-[11px] opacity-75 tabular-nums">
                    {categoryCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              aria-label="Filter by city"
              className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-xs text-neutral-800 dark:text-neutral-200 cursor-pointer"
            >
              <option value="all">All Cities ({GLOBAL_CITIES.length})</option>
              {GLOBAL_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.city}, {c.country}
                </option>
              ))}
            </select>

            <select
              value={maxPriceUsd}
              onChange={(e) => setMaxPriceUsd(Number(e.target.value))}
              aria-label="Filter by maximum nightly price"
              className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-xs text-neutral-800 dark:text-neutral-200 cursor-pointer"
            >
              <option value={0}>Any Nightly Budget</option>
              <option value={150}>Up to $150 / night</option>
              <option value={300}>Up to $300 / night</option>
              <option value={500}>Up to $500 / night</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort search results"
              className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-xs text-neutral-800 dark:text-neutral-200 cursor-pointer"
            >
              <option value="relevance">Sort: Best Match</option>
              <option value="rating">Sort: Highest Rated</option>
              <option value="price_low">Sort: Price Low to High</option>
              <option value="price_high">Sort: Price High to Low</option>
            </select>
          </div>
        </div>
      </section>

      {statusNotice && (
        <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 flex items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Results Grid or Empty State */}
      {filteredResults.length === 0 ? (
        <section className="p-10 rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 text-center space-y-3">
          <Search className="w-8 h-8 text-neutral-400 mx-auto" />
          <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
            No matching hotels or places found
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-md mx-auto">
            Try clearing your price ceiling, switching to All Cities, or searching broader terms like &ldquo;luxury&rdquo;, &ldquo;museum&rdquo;, or a city name.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
          >
            Reset All Filters
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredResults.map((item) => {
            const Icon = getCategoryIcon(item.category);
            const showImage = Boolean(item.image) && !brokenImages[item.id];
            const isVerifiedPartner =
              item.category !== 'partners' || item.verificationStatus === 'verified';
            const isBookable =
              (item.category === 'hotels' ||
                item.category === 'stays' ||
                (item.category === 'partners' && isVerifiedPartner && item.availabilityOpen !== false)) &&
              item.priceUsd !== undefined;
            const isVisited =
              Boolean(justMarkedIds[item.id]) ||
              visitedNameSet.has(item.title.toLowerCase());
            const isDifferentCity = item.cityId !== selectedCityId;

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 overflow-hidden flex flex-col justify-between transition-colors hover:border-orange-400 dark:hover:border-orange-500/40"
              >
                <div>
                  {/* Visual Media or Styled Domain Header */}
                  {showImage ? (
                    <div className="relative h-44 w-full bg-neutral-100 dark:bg-neutral-900 overflow-hidden">
                      <img
                        src={item.image}
                        alt={`${item.title} in ${item.city}, ${item.country}`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                      <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2 text-white">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-neutral-200 truncate">
                            {item.city}, {item.country}
                          </div>
                          <h3 className="font-display text-base font-bold leading-snug truncate">
                            {item.title}
                          </h3>
                        </div>
                        {item.priceUsd !== undefined && (
                          <div className="text-right shrink-0">
                            <div className="font-mono text-base font-bold tabular-nums">
                              ${item.priceUsd}
                            </div>
                            <div className="text-[10px] text-neutral-200">
                              per night
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 pb-3 border-b border-neutral-100 dark:border-neutral-800/80 bg-neutral-50/70 dark:bg-black/40 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                          <Icon className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />
                          <span className="truncate">
                            {item.categoryLabel} · {item.city}, {item.country}
                          </span>
                        </div>
                        <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white leading-snug">
                          {item.title}
                        </h3>
                      </div>
                      {item.priceUsd !== undefined && (
                        <div className="text-right shrink-0">
                          <div className="font-mono text-sm font-bold text-neutral-950 dark:text-white tabular-nums">
                            ${item.priceUsd}
                          </div>
                          <div className="text-[10px] text-neutral-500">
                            / night
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Body Copy & Unboxed Metadata */}
                  <div className="p-4 space-y-2.5">
                    {showImage && (
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
                        <span className="font-medium text-neutral-700 dark:text-neutral-300">
                          {item.categoryLabel}
                        </span>
                        {item.neighborhood && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.neighborhood}</span>
                          </>
                        )}
                        {item.rating !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-neutral-800 dark:text-neutral-200">
                              <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                              {item.rating.toFixed(1)}
                              {item.reviewCount ? ` (${item.reviewCount})` : ''}
                            </span>
                          </>
                        )}
                        {item.freeCancellation && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-700 dark:text-emerald-400">
                              Free cancellation
                            </span>
                          </>
                        )}
                      </div>
                    )}

                    {!showImage && (
                      <div className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                        {item.subtitle}
                      </div>
                    )}

                    <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed line-clamp-2">
                      {item.description}
                    </p>

                    {item.sustainabilityBadge && (
                      <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                        <Leaf className="w-3 h-3 shrink-0" />
                        <span>{item.sustainabilityBadge}</span>
                      </div>
                    )}

                    {item.hoursOrTerminal && (
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
                        {item.hoursOrTerminal}
                      </div>
                    )}

                    {/* Accepted Payment Methods & Verification Status */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {item.category === 'partners' && (
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                            item.verificationStatus === 'verified'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          {item.verificationStatus === 'verified' ? 'Verified Partner' : 'Pending Verification'}
                        </span>
                      )}
                      {item.paymentMethods.map((pm) => (
                        <span
                          key={pm}
                          className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-[10px] font-medium text-neutral-600 dark:text-neutral-300 whitespace-nowrap shrink-0"
                        >
                          {pm === 'mpesa' ? 'M-Pesa' : pm === 'card' ? 'Card' : 'Cash'}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="px-4 pb-4 pt-2 border-t border-neutral-100 dark:border-neutral-800/70 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCity(item.cityId);
                        onDirectionsTo(item.title, item.coordinates);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black hover:border-orange-400 text-xs font-medium text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Navigation className="w-3 h-3 text-orange-600 dark:text-orange-400" />
                      <span>Directions</span>
                    </button>

                    <a
                      href={`tel:${item.phone.replace(/[^\d+]/g, '')}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black hover:border-orange-400 text-xs font-medium text-neutral-700 dark:text-neutral-300 whitespace-nowrap shrink-0"
                    >
                      <Phone className="w-3 h-3 text-neutral-500" />
                      <span>Call</span>
                    </a>

                    <button
                      type="button"
                      disabled={isVisited || markingVisitedId === item.id}
                      onClick={() => handleMarkVisited(item)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 ${
                        isVisited
                          ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 cursor-default'
                          : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black hover:border-orange-400 text-neutral-700 dark:text-neutral-300 cursor-pointer'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>
                        {markingVisitedId === item.id
                          ? 'Saving...'
                          : isVisited
                            ? 'Visited'
                            : 'Mark Visited'}
                      </span>
                    </button>
                  </div>

                  {isBookable ? (
                    <button
                      type="button"
                      onClick={() => handleOpenBookingModal(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Book Now</span>
                    </button>
                  ) : item.category === 'partners' && !isVerifiedPartner ? (
                    <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      Bookings Locked (Pending)
                    </span>
                  ) : isDifferentCity ? (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCity(item.cityId);
                        onOpenDestinationTab();
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Compass className="w-3 h-3" />
                      <span>Explore {item.city}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenDestinationTab}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Compass className="w-3 h-3" />
                      <span>City Guide</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Quick Book Modal for Hotels & Stays */}
      {bookingTarget && bookingTarget.priceUsd !== undefined && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="search-booking-title"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-orange-600 dark:text-orange-400">
                  {bookingTarget.categoryLabel} · {bookingTarget.city}, {bookingTarget.country}
                </div>
                <h2
                  id="search-booking-title"
                  className="font-display text-lg font-bold text-neutral-950 dark:text-white"
                >
                  {bookingTarget.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBookingTarget(null)}
                aria-label="Close booking dialog"
                className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1 block">
                <span className="font-semibold text-neutral-700 dark:text-neutral-300 inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-orange-500" />
                  <span>Check-in Date</span>
                </span>
                <input
                  type="date"
                  value={checkInDate}
                  min={todayIso()}
                  onChange={(e) => setCheckInDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
                />
              </label>

              <label className="space-y-1 block">
                <span className="font-semibold text-neutral-700 dark:text-neutral-300 inline-flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-orange-500" />
                  <span>Nights</span>
                </span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={nights}
                  onChange={(e) =>
                    setNights(Math.min(30, Math.max(1, Number(e.target.value) || 1)))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono tabular-nums"
                />
              </label>
            </div>

            <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">
                  ${bookingTarget.priceUsd} / night × {nights} night{nights > 1 ? 's' : ''}
                </span>
                <span className="font-mono text-neutral-950 dark:text-white tabular-nums">
                  ${(bookingTarget.priceUsd * Math.max(1, nights)).toFixed(2)} USD
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-neutral-600 dark:text-neutral-400">
                  Tourist Service Surcharge
                </span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  $0.00 (Price shown = price paid)
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-neutral-200 dark:border-neutral-800">
                <span className="font-semibold text-neutral-900 dark:text-neutral-200">
                  Total Paid Today
                </span>
                <span className="font-mono text-base font-bold text-neutral-950 dark:text-white tabular-nums">
                  ${(bookingTarget.priceUsd * Math.max(1, nights)).toFixed(2)} USD
                </span>
              </div>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 pt-0.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Book through the app for price protection and verified service. 24h free cancellation included.</span>
              </p>
            </div>

            <PaymentMethodSelector
              value={paymentInput}
              onChange={setPaymentInput}
              includeWallet
              walletBalanceUsd={walletBalanceUsd}
              amountUsd={Number((bookingTarget.priceUsd * Math.max(1, nights)).toFixed(2))}
              savedMpesaPhone={defaultMpesaPhone}
            />

            {bookingProgress && (
              <div className="p-3 rounded-lg border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-950/30 text-xs text-orange-900 dark:text-orange-200 flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{bookingProgress}</span>
              </div>
            )}

            {bookingError && (
              <div className="p-3 rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                {bookingError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={bookingBusy}
                onClick={() => setBookingTarget(null)}
                className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bookingBusy}
                onClick={handleConfirmQuickBook}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                {bookingBusy
                  ? 'Confirming Reservation...'
                  : `Confirm & Pay $${(bookingTarget.priceUsd * Math.max(1, nights)).toFixed(2)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
