import { useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  History,
  Hotel,
  Lock,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  calculateBookingSplit,
  generateBookingVerificationCode,
} from '../config/commissionConfig';
import { GLOBAL_CITIES, HOTEL_LISTINGS } from '../data/globalData';
import {
  INCLUSIVE_FILTER_LABELS,
  inferInclusiveTagsForListing,
  inferPaymentAcceptanceForCity,
} from '../data/phaseUpgradesData';
import type {
  BookingCategory,
  CommissionCategoryKey,
  HotelListing,
  HotelTier,
  InclusiveFilterKey,
  LivePriceReportRecord,
  PaymentMethodType,
  PriceAlertListingType,
  PriceAlertRecord,
  SubscriptionTier,
} from '../types';
import {
  PaymentMethodSelector,
  createDefaultPaymentState,
  validateAndAuthorizePayment,
  type PaymentInputState,
} from './PaymentMethodSelector';
import {
  PriceDropHistoryChart,
  PriceDropHistoryModal,
} from './PriceDropHistoryChart';
import { normalizeMpesaPhoneInput } from '../utils/mpesa';
import { OWNER_PAYPAL_EMAIL, isValidPayPalEmail } from '../utils/paypal';
import { safeParseResponseJson } from '../utils/safeFetch';
import {
  calculateDistanceKm,
  formatPhysicalDistanceKm,
  useLiveGeolocation,
} from '../utils/useLiveGeolocation';
import { VoyaVerifiedBadge } from './VoyaVerifiedBadge';

type RoomCategoryId = 'standard' | 'deluxe' | 'executive' | 'presidential';
type AmenityFilter = 'All' | 'Pool' | 'Spa & Gym' | 'Airport Shuttle' | 'Breakfast Included';
type SortMode = 'recommended' | 'price_asc' | 'rating_desc' | 'distance_asc';

const HOTELS_INSIDER_MONTHLY_USD = 5;

interface HotelsBookingPlatformProps {
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  walletBalanceUsd: number;
  subscriptionTier?: SubscriptionTier;
  hotelInsiderActive?: boolean;
  hotelInsiderExpiresAtMs?: number;
  onSubscribeHotelInsider?: (payload: {
    paymentMethod: PaymentMethodType;
    paymentSummary: string;
    receiptCode: string;
  }) => Promise<void>;
  defaultEmail?: string;
  defaultMpesaPhone?: string;
  ownerMpesaPhone?: string;
  ownerPaypalEmail?: string;
  upgradePayoutChannel?: 'paypal' | 'mpesa';
  mapBookTarget?: { title: string; nonce: number } | null;
  livePriceReports?: LivePriceReportRecord[];
  priceAlerts?: PriceAlertRecord[];
  onSavePriceAlert?: (payload: {
    listingId: string;
    listingType: PriceAlertListingType;
    listingTitle: string;
    cityId: string;
    city: string;
    currentPriceUsd: number;
    targetPriceUsd: number;
  }) => Promise<void>;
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
}

const ROOM_TIERS: Array<{
  id: RoomCategoryId;
  label: string;
  multiplier: number;
  summary: string;
}> = [
  {
    id: 'standard',
    label: 'Standard King Room',
    multiplier: 1,
    summary: 'King bed · Rain shower · Dedicated desk & Wi-Fi',
  },
  {
    id: 'deluxe',
    label: 'Deluxe Panoramic View',
    multiplier: 1.25,
    summary: 'Upper floor views · Espresso bar · 13:00 late checkout',
  },
  {
    id: 'executive',
    label: 'Executive Club Suite',
    multiplier: 1.65,
    summary: 'Club lounge access · Breakfast & evening drinks · Dining lounge',
  },
  {
    id: 'presidential',
    label: 'Presidential Sky Suite',
    multiplier: 2.35,
    summary: 'Corner skyline suite · Private butler · Airport chauffeur credit',
  },
];

function addDaysIso(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso}T00:00:00`);
  if (Number.isNaN(dt.getTime())) {
    return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  }
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
}

function diffNights(checkIn: string, checkOut: string): number {
  const a = new Date(`${checkIn}T00:00:00`).getTime();
  const b = new Date(`${checkOut}T00:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 2;
  return Math.max(1, Math.min(30, Math.round((b - a) / 86400000)));
}

export function HotelsBookingPlatform({
  selectedCityId,
  onSelectCity,
  walletBalanceUsd,
  subscriptionTier = 'free',
  hotelInsiderActive = false,
  hotelInsiderExpiresAtMs,
  onSubscribeHotelInsider,
  defaultEmail = '',
  defaultMpesaPhone = '',
  ownerMpesaPhone = '',
  ownerPaypalEmail = OWNER_PAYPAL_EMAIL,
  upgradePayoutChannel = 'mpesa',
  mapBookTarget = null,
  livePriceReports = [],
  priceAlerts = [],
  onSavePriceAlert,
  onDirectionsTo,
  onConfirmBooking,
}: HotelsBookingPlatformProps) {
  const activePaypalTarget =
    ownerPaypalEmail && isValidPayPalEmail(ownerPaypalEmail)
      ? ownerPaypalEmail
      : OWNER_PAYPAL_EMAIL;
  const normalizedOwnerMpesa = normalizeMpesaPhoneInput(ownerMpesaPhone);
  const activeMpesaDisplay =
    normalizedOwnerMpesa.valid && !normalizedOwnerMpesa.isSampleDefault
      ? normalizedOwnerMpesa.displayPhone
      : '';
  const activeMpesaLocal = activeMpesaDisplay.startsWith('+254')
    ? `0${activeMpesaDisplay.slice(4)}`
    : activeMpesaDisplay;
  const activeRecipientLabel =
    upgradePayoutChannel === 'paypal'
      ? `PayPal · ${activePaypalTarget}`
      : activeMpesaLocal
        ? `M-Pesa Daraja · ${activeMpesaLocal} (${activeMpesaDisplay})`
        : 'Owner M-Pesa Daraja (Verified)';
  const activeRecipientShort =
    upgradePayoutChannel === 'paypal'
      ? `PayPal ${activePaypalTarget}`
      : activeMpesaLocal
        ? `M-Pesa Daraja ${activeMpesaLocal}`
        : 'Owner M-Pesa Daraja';
  const fallbackUpgradeMethod: PaymentMethodType =
    upgradePayoutChannel === 'paypal' ? 'paypal' : 'mpesa';

  const [cityFilter, setCityFilter] = useState<string>(selectedCityId);
  const [searchTerm, setSearchTerm] = useState('');
  const [checkInDate, setCheckInDate] = useState(
    new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10)
  );
  const [checkOutDate, setCheckOutDate] = useState(
    new Date(Date.now() + 86400000 * 5).toISOString().slice(0, 10)
  );
  const [roomsCount, setRoomsCount] = useState(1);
  const [guestsCount, setGuestsCount] = useState(2);

  const [tierFilter, setTierFilter] = useState<'All' | HotelTier>('All');
  const [amenityFilter, setAmenityFilter] = useState<AmenityFilter>('All');
  const [freeCancelOnly, setFreeCancelOnly] = useState(false);
  const [insiderOnly, setInsiderOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>('recommended');
  const [inclusiveFilter, setInclusiveFilter] = useState<'all' | InclusiveFilterKey>('all');

  // Live Marketplace API state for Hotels
  const [apiHotels, setApiHotels] = useState<HotelListing[]>(HOTEL_LISTINGS);
  const [hotelsLoading, setHotelsLoading] = useState(false);
  const [hotelsApiSource, setHotelsApiSource] = useState<'api' | 'offline'>('api');
  const [hotelsApiError, setHotelsApiError] = useState<string | null>(null);
  const [hotelsRefreshNonce, setHotelsRefreshNonce] = useState(0);

  useEffect(() => {
    if (mapBookTarget?.title) {
      setCityFilter(selectedCityId);
      setSearchTerm(mapBookTarget.title);
    }
  }, [mapBookTarget, selectedCityId]);

  // Real-time device geolocation for physical distance computation
  const {
    coords: userCoords,
    accuracyMeters: gpsAccuracyMeters,
    status: gpsStatus,
    refreshLocation: refreshGpsLocation,
  } = useLiveGeolocation();

  // $5/month Hotel Insider subscription modal state
  const [insiderModalOpen, setInsiderModalOpen] = useState(false);
  const [insiderPaymentState, setInsiderPaymentState] = useState<PaymentInputState>(() =>
    createDefaultPaymentState({
      defaultMethod:
        walletBalanceUsd >= HOTELS_INSIDER_MONTHLY_USD
          ? 'wallet'
          : fallbackUpgradeMethod,
      paypalEmail: defaultEmail || activePaypalTarget,
      mpesaPhone: defaultMpesaPhone,
    })
  );
  const [insiderSubmitting, setInsiderSubmitting] = useState(false);
  const [insiderStkProgress, setInsiderStkProgress] = useState<string | null>(null);
  const [insiderError, setInsiderError] = useState<string | null>(null);
  const [insiderSuccess, setInsiderSuccess] = useState<string | null>(null);

  // Booking modal state
  const [selectedHotel, setSelectedHotel] = useState<HotelListing | null>(null);
  const [priceHistoryHotel, setPriceHistoryHotel] = useState<HotelListing | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<RoomCategoryId>('deluxe');
  const [leadGuestName, setLeadGuestName] = useState('');
  const [specialRequest, setSpecialRequest] = useState('');
  const [paymentState, setPaymentState] = useState<PaymentInputState>(() =>
    createDefaultPaymentState({
      defaultMethod: 'visa',
      paypalEmail: defaultEmail,
      mpesaPhone: defaultMpesaPhone,
    })
  );
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedReservation, setConfirmedReservation] = useState<{
    voucherCode: string;
    hotel: HotelListing;
    roomLabel: string;
    nights: number;
    rooms: number;
    guests: number;
    checkInDate: string;
    checkOutDate: string;
    totalUsd: number;
    commissionUsd: number;
    leadGuest: string;
  } | null>(null);

  useEffect(() => {
    setCityFilter(selectedCityId);
  }, [selectedCityId]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setHotelsLoading(true);
      setHotelsApiError(null);
      try {
        const params = new URLSearchParams();
        params.set('cityId', cityFilter);
        if (tierFilter !== 'All') params.set('tier', tierFilter);
        if (amenityFilter !== 'All') params.set('amenity', amenityFilter);
        if (freeCancelOnly) params.set('freeCancel', '1');
        if (insiderOnly) params.set('insiderOnly', '1');
        if (hotelInsiderActive) params.set('insiderUnlocked', '1');
        if (inclusiveFilter !== 'all') params.set('inclusive', inclusiveFilter);
        if (searchTerm.trim()) params.set('q', searchTerm.trim());
        params.set('sort', sortBy);

        const res = await fetch(`/api/marketplace/hotels?${params.toString()}`, {
          signal: controller.signal,
        });
        const parsed = await safeParseResponseJson<{
          hotels?: HotelListing[];
          error?: string;
        }>(res);
        if (!res.ok || !parsed.ok || !Array.isArray(parsed.data?.hotels)) {
          throw new Error(parsed.error || 'Unable to sync hotel catalog from API.');
        }
        const bundledImages = new Map(HOTEL_LISTINGS.map((item) => [item.id, item.image]));
        setApiHotels(
          parsed.data.hotels.map((item) => ({
            ...item,
            image: bundledImages.get(item.id) || item.image,
          }))
        );
        setHotelsApiSource('api');
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setApiHotels(HOTEL_LISTINGS);
        setHotelsApiSource('offline');
        setHotelsApiError(
          err instanceof Error ? err.message : 'Using cached hotel directory.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setHotelsLoading(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    cityFilter,
    tierFilter,
    amenityFilter,
    freeCancelOnly,
    insiderOnly,
    hotelInsiderActive,
    inclusiveFilter,
    searchTerm,
    sortBy,
    hotelsRefreshNonce,
  ]);

  const nights = useMemo(
    () => diffNights(checkInDate, checkOutDate),
    [checkInDate, checkOutDate]
  );

  const activeCity = useMemo(
    () =>
      cityFilter === 'all'
        ? null
        : GLOBAL_CITIES.find((c) => c.id === cityFilter) || GLOBAL_CITIES[0],
    [cityFilter]
  );

  const filteredHotels = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = apiHotels.filter((h) => {
      if (cityFilter !== 'all' && h.cityId !== cityFilter) return false;
      if (tierFilter !== 'All' && h.tier !== tierFilter) return false;
      if (freeCancelOnly && !h.freeCancellation) return false;
      if (insiderOnly && !h.insiderExclusive) return false;
      if (amenityFilter !== 'All' && !h.amenities.includes(amenityFilter)) return false;
      if (inclusiveFilter !== 'all') {
        const tags = inferInclusiveTagsForListing(
          `${h.name} ${h.tier} ${h.highlights.join(' ')} ${h.amenities.join(' ')} ${h.city}`
        );
        if (!tags.includes(inclusiveFilter)) return false;
      }
      if (q) {
        if (h.insiderExclusive && !hotelInsiderActive) {
          return (
            h.city.toLowerCase().includes(q) ||
            h.country.toLowerCase().includes(q) ||
            h.neighborhood.toLowerCase().includes(q) ||
            h.tier.toLowerCase().includes(q)
          );
        }
        return (
          h.name.toLowerCase().includes(q) ||
          h.brand.toLowerCase().includes(q) ||
          h.neighborhood.toLowerCase().includes(q) ||
          h.city.toLowerCase().includes(q) ||
          h.country.toLowerCase().includes(q) ||
          h.amenities.some((a) => a.toLowerCase().includes(q))
        );
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => a.baseNightlyUsd - b.baseNightlyUsd);
    } else if (sortBy === 'rating_desc') {
      sorted.sort((a, b) => b.reviewScore - a.reviewScore);
    } else if (sortBy === 'distance_asc' && userCoords) {
      sorted.sort(
        (a, b) =>
          calculateDistanceKm(userCoords, a.coordinates) -
          calculateDistanceKm(userCoords, b.coordinates)
      );
    } else if (hotelInsiderActive) {
      sorted.sort((a, b) => Number(Boolean(b.insiderExclusive)) - Number(Boolean(a.insiderExclusive)));
    }
    return sorted;
  }, [
    apiHotels,
    cityFilter,
    tierFilter,
    freeCancelOnly,
    insiderOnly,
    inclusiveFilter,
    amenityFilter,
    searchTerm,
    sortBy,
    hotelInsiderActive,
    userCoords,
  ]);

  const activeRoomMeta =
    ROOM_TIERS.find((r) => r.id === selectedRoomId) || ROOM_TIERS[0];

  // Zero tourist fee surcharge: price shown = price paid; commission split from partner share
  const computeStayTotal = (hotel: HotelListing, roomMultiplier = 1) => {
    const rawNightly = Math.round(hotel.baseNightlyUsd * roomMultiplier);
    const discountPct =
      hotelInsiderActive && hotel.memberDiscountPct ? hotel.memberDiscountPct : 0;
    const nightlyRate = Math.round(rawNightly * (1 - discountPct / 100));
    const baseUsd = Number((nightlyRate * nights * roomsCount).toFixed(2));
    const split = calculateBookingSplit({
      grossAmountUsd: baseUsd,
      bookingCategory: 'stay',
    });
    return {
      rawNightly,
      discountPct,
      nightlyRate,
      baseUsd,
      serviceFeeUsd: 0,
      totalUsd: split.grossAmountUsd,
      commissionUsd: split.appCommissionUsd,
      partnerShareUsd: split.partnerShareUsd,
      commissionRatePct: split.commissionRatePct,
      commissionCategory: split.commissionCategory,
    };
  };

  const openHotelCheckout = (hotel: HotelListing) => {
    if (hotel.insiderExclusive && !hotelInsiderActive) {
      openInsiderModal();
      return;
    }
    setBookingError(null);
    setSelectedRoomId('standard');
    const preview = computeStayTotal(hotel, 1);
    setPaymentState(
      createDefaultPaymentState({
        defaultMethod: walletBalanceUsd >= preview.totalUsd ? 'wallet' : 'visa',
        paypalEmail: defaultEmail,
        mpesaPhone: defaultMpesaPhone,
        cardHolder: leadGuestName,
      })
    );
    setSelectedHotel(hotel);
  };

  const openInsiderModal = () => {
    setInsiderError(null);
    setInsiderStkProgress(null);
    setInsiderPaymentState(
      createDefaultPaymentState({
        defaultMethod:
          walletBalanceUsd >= HOTELS_INSIDER_MONTHLY_USD
            ? 'wallet'
            : fallbackUpgradeMethod,
        paypalEmail: defaultEmail || activePaypalTarget,
        mpesaPhone: defaultMpesaPhone,
        cardHolder: leadGuestName,
      })
    );
    setInsiderModalOpen(true);
  };

  const handleConfirmInsiderSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubscribeHotelInsider) return;
    setInsiderSubmitting(true);
    setInsiderError(null);
    setInsiderStkProgress(null);
    try {
      const authRes = await validateAndAuthorizePayment(
        insiderPaymentState,
        HOTELS_INSIDER_MONTHLY_USD,
        'VoyaGlobal Hotels Insider Monthly Access ($5/mo)',
        walletBalanceUsd,
        (msg) => setInsiderStkProgress(msg)
      );
      await onSubscribeHotelInsider({
        paymentMethod: insiderPaymentState.method,
        paymentSummary: `${authRes.providerLabel} (${authRes.maskedAccount})`,
        receiptCode: authRes.receiptCode,
      });
      setInsiderModalOpen(false);
      setInsiderStkProgress(null);
      setInsiderSuccess(
        `Hotels Insider ($5/mo) upgraded automatically via ${authRes.providerLabel} · Ref ${authRes.receiptCode}. Settled to ${activeRecipientShort}.`
      );
    } catch (err) {
      setInsiderError(
        err instanceof Error ? err.message : 'Unable to process $5/month subscription.'
      );
    } finally {
      setInsiderSubmitting(false);
    }
  };

  const handleConfirmHotelBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHotel) return;

    const {
      totalUsd,
      commissionUsd,
      partnerShareUsd,
      commissionRatePct,
      commissionCategory,
    } = computeStayTotal(selectedHotel, activeRoomMeta.multiplier);
    const bookingCode = generateBookingVerificationCode(selectedHotel.city.slice(0, 3));
    const cancellationPolicy = selectedHotel.freeCancellation
      ? 'Free cancellation up to 24h before check-in; automatic refund & commission reversal.'
      : 'Flexible refund up to 24h prior under VoyaGlobal Price Protection.';

    setSubmitting(true);
    setBookingError(null);
    try {
      const authRes = await validateAndAuthorizePayment(
        paymentState,
        totalUsd,
        `${selectedHotel.name} (${nights}n)`,
        walletBalanceUsd
      );
      const cleanGuest = leadGuestName.trim() || 'Primary Guest';
      const noteSuffix = specialRequest.trim() ? ` · ${specialRequest.trim()}` : '';
      await onConfirmBooking({
        category: 'stay',
        itemTitle: `${selectedHotel.name} · ${activeRoomMeta.label} (${nights}n, ${roomsCount}rm)`,
        placeName: `${selectedHotel.brand} · Guest: ${cleanGuest}${noteSuffix}`,
        city: selectedHotel.city,
        country: selectedHotel.country,
        placePhone: selectedHotel.phone,
        amountUsd: totalUsd,
        commissionUsd,
        checkInDate,
        paymentMethod: paymentState.method,
        paymentReference: `${authRes.providerLabel} (${authRes.maskedAccount})`,
        bookingCode,
        partnerShareUsd,
        commissionRatePct,
        commissionCategory,
        cancellationPolicy,
      });

      setConfirmedReservation({
        voucherCode: `EZH-${Date.now().toString().slice(-6)}`,
        hotel: selectedHotel,
        roomLabel: activeRoomMeta.label,
        nights,
        rooms: roomsCount,
        guests: guestsCount,
        checkInDate,
        checkOutDate,
        totalUsd,
        commissionUsd,
        leadGuest: cleanGuest,
      });
      setSelectedHotel(null);
      setSpecialRequest('');
    } catch (err) {
      setBookingError(
        err instanceof Error ? err.message : 'Unable to complete hotel reservation.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Confirmed Hotel Reservation Voucher */}
      {confirmedReservation && (
        <section className="p-5 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/90 dark:bg-emerald-950/35 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4" />
              <span>Hotel Reservation Voucher Confirmed · {confirmedReservation.voucherCode}</span>
            </div>
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
              {confirmedReservation.hotel.name} · {confirmedReservation.roomLabel}
            </h3>
            <p className="text-xs text-neutral-700 dark:text-neutral-300">
              {confirmedReservation.hotel.city}, {confirmedReservation.hotel.country} · Check-in:{' '}
              <span className="font-mono">{confirmedReservation.checkInDate}</span> → Check-out:{' '}
              <span className="font-mono">{confirmedReservation.checkOutDate}</span> (
              {confirmedReservation.nights} nights · {confirmedReservation.rooms} room
              {confirmedReservation.rooms > 1 ? 's' : ''} · {confirmedReservation.guests} guests) · Guest:{' '}
              <strong>{confirmedReservation.leadGuest}</strong>
            </p>
            <p className="text-xs font-mono text-emerald-800 dark:text-emerald-300 tabular-nums">
              Total Paid: ${confirmedReservation.totalUsd.toFixed(2)} · Platform Commission: +$
              {confirmedReservation.commissionUsd.toFixed(2)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={`tel:${confirmedReservation.hotel.phone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-500/40 bg-white dark:bg-black text-xs font-medium text-neutral-900 dark:text-neutral-100"
            >
              <Phone className="w-3.5 h-3.5 text-emerald-600" />
              <span>Call Front Desk</span>
            </a>
            <button
              type="button"
              onClick={() =>
                onDirectionsTo(
                  confirmedReservation.hotel.name,
                  confirmedReservation.hotel.coordinates
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-500/40 bg-white dark:bg-black text-xs font-medium text-neutral-900 dark:text-neutral-100 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-orange-500" />
              <span>Directions</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmedReservation(null)}
              className="px-3 py-2 text-xs text-neutral-600 dark:text-neutral-400 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </section>
      )}

      {/* Hotel Search & Stay Desk */}
      <section className="p-5 sm:p-6 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center text-white shrink-0 shadow-xs">
              <Hotel className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-neutral-950 dark:text-white">
                VoyaGlobal Hotels &amp; Resorts Booking Platform
              </h2>
              <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">
                Reserve vetted 5-star hotels, boutique houses, oceanfront resorts, and business suites worldwide with instant vouchers &amp; Wallet/Card/M-Pesa/PayPal checkout.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-neutral-700 dark:text-neutral-300 tabular-nums">
            <button
              type="button"
              onClick={refreshGpsLocation}
              title={
                gpsStatus === 'active' && gpsAccuracyMeters
                  ? `Live GPS accuracy ±${gpsAccuracyMeters}m — click to refresh`
                  : 'Refresh live GPS location for physical hotel distances'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-sans text-xs font-medium cursor-pointer transition-colors ${
                gpsStatus === 'active'
                  ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                  : 'border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-300 hover:border-orange-500'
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
            <span className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black">
              {nights} night{nights > 1 ? 's' : ''} · {roomsCount} room{roomsCount > 1 ? 's' : ''} · {guestsCount} guest{guestsCount > 1 ? 's' : ''}
            </span>
          </div>
        </div>

        {/* Search & Date Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
              Destination City
            </label>
            <select
              value={cityFilter}
              onChange={(e) => {
                const val = e.target.value;
                setCityFilter(val);
                if (val !== 'all') {
                  onSelectCity(val);
                }
              }}
              aria-label="Select hotel destination city"
              className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-medium cursor-pointer"
            >
              <option value="all" className="bg-white dark:bg-neutral-950">
                All Worldwide Cities ({HOTEL_LISTINGS.length} Hotels)
              </option>
              {GLOBAL_CITIES.map((c) => (
                <option key={c.id} value={c.id} className="bg-white dark:bg-neutral-950">
                  {c.city}, {c.country}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
              Search Hotel or District
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Hotel name, district, pool..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
              <Calendar className="w-3 h-3 inline mr-1" />
              Check-In
            </label>
            <input
              type="date"
              value={checkInDate}
              onChange={(e) => {
                const nextIn = e.target.value;
                setCheckInDate(nextIn);
                if (nextIn >= checkOutDate) {
                  setCheckOutDate(addDaysIso(nextIn, 2));
                }
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
              <Calendar className="w-3 h-3 inline mr-1" />
              Check-Out
            </label>
            <input
              type="date"
              min={addDaysIso(checkInDate, 1)}
              value={checkOutDate}
              onChange={(e) => setCheckOutDate(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
            />
          </div>

          <div className="lg:col-span-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
              Rooms
            </label>
            <select
              value={roomsCount}
              onChange={(e) => setRoomsCount(Number(e.target.value))}
              aria-label="Number of rooms"
              className="w-full px-2.5 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono cursor-pointer"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n} className="bg-white dark:bg-neutral-950">
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-1">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mb-1">
              Guests
            </label>
            <select
              value={guestsCount}
              onChange={(e) => setGuestsCount(Number(e.target.value))}
              aria-label="Number of guests"
              className="w-full px-2.5 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono cursor-pointer"
            >
              {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                <option key={n} value={n} className="bg-white dark:bg-neutral-950">
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Tier, Amenity & Sort Strip */}
        <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(['All', '5-Star Luxury', 'Boutique', 'Resort & Spa', 'Business'] as const).map(
              (tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setTierFilter(tier)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    tierFilter === tier
                      ? 'bg-orange-600 text-white'
                      : 'border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-300 hover:bg-orange-50 dark:hover:bg-neutral-900'
                  }`}
                >
                  {tier}
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={amenityFilter}
              onChange={(e) => setAmenityFilter(e.target.value as AmenityFilter)}
              aria-label="Filter by hotel amenity"
              className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-800 dark:text-neutral-200 cursor-pointer"
            >
              <option value="All" className="bg-white dark:bg-neutral-950">
                All Amenities
              </option>
              <option value="Pool" className="bg-white dark:bg-neutral-950">
                Pool
              </option>
              <option value="Spa & Gym" className="bg-white dark:bg-neutral-950">
                Spa &amp; Gym
              </option>
              <option value="Airport Shuttle" className="bg-white dark:bg-neutral-950">
                Airport Shuttle
              </option>
              <option value="Breakfast Included" className="bg-white dark:bg-neutral-950">
                Breakfast Included
              </option>
            </select>

            <button
              type="button"
              onClick={() => setInsiderOnly((prev) => !prev)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                insiderOnly
                  ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300'
                  : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              Insider Collection (8)
            </button>

            <button
              type="button"
              onClick={() => setFreeCancelOnly((prev) => !prev)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                freeCancelOnly
                  ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300'
                  : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              Free Cancellation
            </button>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              aria-label="Sort hotels"
              className="px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-800 dark:text-neutral-200 cursor-pointer"
            >
              <option value="recommended" className="bg-white dark:bg-neutral-950">
                Sort: Recommended
              </option>
              <option value="price_asc" className="bg-white dark:bg-neutral-950">
                Sort: Lowest Nightly Rate
              </option>
              <option value="rating_desc" className="bg-white dark:bg-neutral-950">
                Sort: Highest Guest Score
              </option>
              <option value="distance_asc" className="bg-white dark:bg-neutral-950">
                Sort: Nearest to Me (GPS)
              </option>
            </select>
          </div>
        </div>

        {/* Inclusive Travel Filters */}
        <div className="pt-2 border-t border-neutral-100 dark:border-orange-500/15 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 mr-1">
            Inclusive Stays:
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
            All Hotels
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
                {hotelsLoading
                  ? 'Syncing live hotel inventory...'
                  : `${hotelsApiSource === 'api' ? 'Live Hotel API' : 'Cached Directory'} · ${filteredHotels.length} properties · 0% Tourist Fee`}
              </span>
              {hotelsApiError && (
                <button
                  type="button"
                  onClick={() => setHotelsRefreshNonce((n) => n + 1)}
                  className="underline text-orange-600 dark:text-orange-400 cursor-pointer"
                >
                  Retry API
                </button>
              )}
            </span>
          )}
        </div>
      </section>

      {/* $5/Month Hotels Insider Access Banner */}
      {insiderSuccess && (
        <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{insiderSuccess}</span>
          </span>
          <button
            type="button"
            onClick={() => setInsiderSuccess(null)}
            className="underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {onSubscribeHotelInsider && (
        <section
          className={`p-5 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
            hotelInsiderActive
              ? 'border-emerald-300 dark:border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-950/25'
              : 'border-orange-300 dark:border-orange-500/35 bg-gradient-to-r from-orange-50/90 via-white to-orange-50/50 dark:from-orange-950/35 dark:via-neutral-950 dark:to-black'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                hotelInsiderActive
                  ? 'bg-emerald-600 text-white'
                  : 'bg-orange-600 text-white'
              }`}
            >
              {hotelInsiderActive ? (
                <Unlock className="w-5 h-5" />
              ) : (
                <Lock className="w-5 h-5" />
              )}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-orange-600 dark:text-orange-400">
                <span>
                  {hotelInsiderActive
                    ? 'Hotels Insider Pass Active'
                    : 'Hotels Insider Access · $5.00 / month'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-neutral-600 dark:text-neutral-400 font-normal">
                  {hotelInsiderActive && hotelInsiderExpiresAtMs
                    ? `Renews ${new Date(hotelInsiderExpiresAtMs).toLocaleDateString()}`
                    : 'Direct to Platform Owner'}
                </span>
              </div>
              <h3 className="font-display text-base sm:text-lg font-bold text-neutral-950 dark:text-white">
                {hotelInsiderActive
                  ? 'All 8 top-rated Insider Hotels, direct concierge lines & up to 18% member discounts are unlocked.'
                  : 'Pay $5/month to unlock top-rated curated Insider Hotels, 14%–18% member rates & VIP stay perks.'}
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                {hotelInsiderActive
                  ? 'Enjoy hidden-gem 4.97★–4.99★ luxury properties, complimentary airport pickups, and priority late checkout.'
                  : 'Subscribers unlock exclusive 4.98★ flagship hotels in all 8 cities, direct hotel phone lines, and automatic nightly rate savings via PayPal, Visa, Mastercard, M-Pesa, or Wallet.'}
              </p>
            </div>
          </div>

          <div className="shrink-0 flex flex-wrap items-center gap-2">
            {hotelInsiderActive ? (
              <button
                type="button"
                onClick={() => setInsiderOnly((prev) => !prev)}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {insiderOnly ? 'Show All Hotels' : 'Filter Insider Hotels (8)'}
              </button>
            ) : (
              <button
                type="button"
                onClick={openInsiderModal}
                className="px-4 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Unlock More Hotel Results — $5/mo
              </button>
            )}
          </div>
        </section>
      )}

      {/* Active City Hospitality Context Strip */}
      {activeCity && (
        <div className="px-5 py-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/90 dark:bg-neutral-950/85 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <span className="font-semibold text-neutral-950 dark:text-white">
              {activeCity.city}, {activeCity.country}
            </span>
            <span className="text-neutral-500 dark:text-neutral-400 ml-2">
              Best season: {activeCity.bestSeason} · Local currency: {activeCity.currency}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCityFilter('all')}
            className="text-orange-600 dark:text-orange-400 font-semibold hover:underline cursor-pointer"
          >
            Browse all {HOTEL_LISTINGS.length} global hotels
          </button>
        </div>
      )}

      {/* Hotel Results Grid */}
      {filteredHotels.length === 0 ? (
        <div className="p-10 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 text-center space-y-3">
          <p className="text-sm font-semibold text-neutral-950 dark:text-white">
            No hotels matched your current filters.
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Clear your tier/amenity filters or view curated hotels across all 8 global hubs.
          </p>
          <button
            type="button"
            onClick={() => {
              setCityFilter('all');
              setTierFilter('All');
              setAmenityFilter('All');
              setFreeCancelOnly(false);
              setSearchTerm('');
            }}
            className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
          >
            Show All Global Hotels
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredHotels.map((hotel) => {
            const isLockedInsider = Boolean(hotel.insiderExclusive && !hotelInsiderActive);
            const stayPricing = computeStayTotal(hotel, 1);
            const distanceKm = userCoords
              ? calculateDistanceKm(userCoords, hotel.coordinates)
              : null;

            return (
              <article
                key={hotel.id}
                className={`rounded-xl border bg-white/95 dark:bg-neutral-950/90 overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5 ${
                  hotel.insiderExclusive
                    ? 'border-orange-400/70 dark:border-orange-500/45'
                    : 'border-neutral-200 dark:border-orange-500/20'
                }`}
              >
                <div className="relative aspect-[4/3] bg-gradient-to-br from-neutral-900 via-neutral-800 to-orange-950 overflow-hidden">
                  <img
                    src={hotel.image}
                    alt={
                      isLockedInsider
                        ? `Locked Insider Hotel in ${hotel.city}`
                        : `${hotel.name} in ${hotel.city}`
                    }
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover ${
                      isLockedInsider ? 'blur-xs scale-105 opacity-70' : ''
                    }`}
                  />
                  {isLockedInsider && (
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/30 flex flex-col items-center justify-center p-4 text-center text-white space-y-2">
                      <div className="w-10 h-10 rounded-full bg-orange-600/90 flex items-center justify-center">
                        <Lock className="w-5 h-5" />
                      </div>
                      <p className="font-display text-sm font-bold">
                        Insider Collection · {hotel.city}
                      </p>
                      <p className="text-[11px] text-neutral-200 max-w-[230px]">
                        Unlock exact property, direct concierge &amp;{' '}
                        {hotel.memberDiscountPct || 15}% member discount for $5/mo
                      </p>
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    {/* Unboxed Metadata Strip */}
                    <div className="flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                      <span className="truncate">
                        {hotel.insiderExclusive ? 'Insider Gem · ' : ''}
                        {hotel.tier} · {hotel.city}, {hotel.country}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-neutral-900 dark:text-neutral-100 shrink-0 tabular-nums">
                        <Star className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
                        {hotel.reviewScore.toFixed(2)}
                        <span className="text-neutral-400 font-normal">({hotel.reviewCount})</span>
                      </span>
                    </div>

                    <div>
                      <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white leading-snug">
                        {isLockedInsider
                          ? `Top-Rated ${hotel.city} ${hotel.starRating}-Star Sanctuary`
                          : hotel.name}
                      </h3>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                        {isLockedInsider
                          ? `${hotel.neighborhood} · Member-Only Access`
                          : `${hotel.brand} · ${hotel.neighborhood} · ${hotel.starRating}-Star`}
                      </p>
                    </div>

                    {!isLockedInsider && (
                      <VoyaVerifiedBadge
                        compact
                        partnerName={hotel.name}
                        rating={hotel.reviewScore}
                      />
                    )}

                    <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                      {hotel.highlights.join(' · ')}
                    </p>

                    {hotel.insiderPerk && (
                      <p className="text-[11px] font-medium text-orange-700 dark:text-orange-300">
                        {hotel.insiderPerk}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        <Navigation className="w-3 h-3 shrink-0" />
                        {distanceKm !== null
                          ? formatPhysicalDistanceKm(distanceKm)
                          : gpsStatus === 'locating'
                            ? 'Calculating GPS distance...'
                            : 'GPS unavailable'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-orange-500" />
                        In {hotel.checkInTime} / Out {hotel.checkOutTime}
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                        {hotel.freeCancellation ? 'Free cancellation' : 'Flexible rate'}
                      </span>
                      {inferPaymentAcceptanceForCity(hotel.cityId).map((pm) => (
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
                    {isLockedInsider ? (
                      <>
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="text-neutral-600 dark:text-neutral-400">
                            Save {hotel.memberDiscountPct || 15}% off ${hotel.baseNightlyUsd}/nt rack rate
                          </span>
                          <span className="font-mono font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                            $5.00 / month
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={openInsiderModal}
                          className="w-full py-2.5 px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Unlock Hotel &amp; Member Rate — $5/mo</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="flex items-baseline justify-between gap-2">
                          <div>
                            <div className="flex items-baseline gap-2">
                              <span className="font-mono text-xl font-bold text-neutral-950 dark:text-white tabular-nums">
                                ${stayPricing.nightlyRate}
                              </span>
                              {stayPricing.discountPct > 0 && (
                                <span className="font-mono text-xs line-through text-neutral-400 tabular-nums">
                                  ${stayPricing.rawNightly}
                                </span>
                              )}
                              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                                / night
                              </span>
                            </div>
                            <p className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 tabular-nums mt-0.5">
                              Est. total ({nights}n × {roomsCount}rm): ${stayPricing.totalUsd.toFixed(2)}
                            </p>
                          </div>
                          <span className="text-xs text-orange-600 dark:text-orange-400 font-mono tabular-nums shrink-0">
                            {stayPricing.discountPct > 0
                              ? `-${stayPricing.discountPct}% Insider`
                              : `${Math.round(hotel.commissionRate * 100)}% commission`}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setPriceHistoryHotel(hotel)}
                            title="View Historical Nightly Price Drops"
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5 text-orange-500" />
                            <span>History</span>
                          </button>
                          <a
                            href={`tel:${hotel.phone.replace(/\s+/g, '')}`}
                            title={`Call ${hotel.phone}`}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 transition-colors"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>Call Hotel</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => onDirectionsTo(hotel.name, hotel.coordinates)}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 transition-colors cursor-pointer"
                          >
                            <Compass className="w-3.5 h-3.5" />
                            <span>Map</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openHotelCheckout(hotel)}
                            className="flex-1 py-2 px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Select Room
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Room Selection & Reservation Modal */}
      {selectedHotel && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Hotel Room Booking Checkout"
        >
          <div className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl my-auto">
            <div className="p-5 border-b border-neutral-200 dark:border-orange-500/20 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                  {selectedHotel.brand} · {selectedHotel.tier}
                </p>
                <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white mt-0.5">
                  {selectedHotel.name}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {selectedHotel.neighborhood} · {selectedHotel.city}, {selectedHotel.country} · Check-in {checkInDate} → {checkOutDate} ({nights}n)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHotel(null)}
                aria-label="Close room reservation dialog"
                className="p-1.5 rounded-lg text-neutral-500 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmHotelBooking} className="p-5 space-y-4">
              {/* Room Class Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  <BedDouble className="w-3.5 h-3.5 inline mr-1 text-orange-500" />
                  Select Room or Suite Category
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {ROOM_TIERS.map((room) => {
                    const roomPricing = computeStayTotal(selectedHotel, room.multiplier);
                    const isSelected = selectedRoomId === room.id;
                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => setSelectedRoomId(room.id)}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40'
                            : 'border-neutral-200 dark:border-neutral-800 hover:border-orange-400/60'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-bold text-neutral-950 dark:text-white">
                            {room.label}
                          </span>
                          <span className="font-mono text-xs font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                            ${roomPricing.nightlyRate}/nt
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1 leading-snug">
                          {room.summary}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Guest & Preferences */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    <Users className="w-3 h-3 inline mr-1" />
                    Lead Guest Full Name
                  </label>
                  <input
                    type="text"
                    value={leadGuestName}
                    onChange={(e) => setLeadGuestName(e.target.value)}
                    placeholder="e.g. Amina Wanjiku"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    <Sparkles className="w-3 h-3 inline mr-1" />
                    Special Requests (Optional)
                  </label>
                  <input
                    type="text"
                    value={specialRequest}
                    onChange={(e) => setSpecialRequest(e.target.value)}
                    placeholder="High floor, airport pickup..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                  />
                </div>
              </div>

              {/* Compact Historical Price Drop Chart */}
              <PriceDropHistoryChart
                target={{
                  id: selectedHotel.id,
                  kind: 'stay',
                  title: selectedHotel.name,
                  subtitle: `${selectedHotel.brand} · ${selectedHotel.neighborhood} (Standard Base Rate)`,
                  cityId: selectedHotel.cityId,
                  city: selectedHotel.city,
                  currentPriceUsd: computeStayTotal(selectedHotel, 1).nightlyRate,
                  unitLabel: 'night',
                }}
                livePriceReports={livePriceReports}
                existingAlerts={priceAlerts}
                onSetAlertThreshold={async ({ target, thresholdUsd }) => {
                  if (onSavePriceAlert) {
                    await onSavePriceAlert({
                      listingId: target.id,
                      listingType: 'hotel',
                      listingTitle: target.title,
                      cityId: target.cityId,
                      city: target.city,
                      currentPriceUsd: target.currentPriceUsd,
                      targetPriceUsd: thresholdUsd,
                    });
                  }
                }}
                compact
              />

              {/* Payment Method */}
              <PaymentMethodSelector
                value={paymentState}
                onChange={setPaymentState}
                includeWallet={true}
                walletBalanceUsd={walletBalanceUsd}
                amountUsd={computeStayTotal(selectedHotel, activeRoomMeta.multiplier).totalUsd}
              />

              {/* Transparent Zero-Surcharge Fare Summary */}
              {(() => {
                const { nightlyRate, baseUsd, totalUsd } =
                  computeStayTotal(selectedHotel, activeRoomMeta.multiplier);
                return (
                  <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-orange-500/20 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-neutral-600 dark:text-neutral-400">
                        {activeRoomMeta.label} (${nightlyRate} × {nights} nights × {roomsCount} room{roomsCount > 1 ? 's' : ''})
                      </span>
                      <span className="font-mono text-neutral-950 dark:text-white tabular-nums">
                        ${baseUsd.toFixed(2)}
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
                        Total Due
                      </span>
                      <span className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums">
                        ${totalUsd.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300 pt-1 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Escrow Protected (released only after check-in confirmation) · Money-Back &amp; Auto-Rebook Guarantee.</span>
                    </p>
                  </div>
                );
              })()}

              {bookingError && (
                <p className="text-xs text-red-600 dark:text-red-400">{bookingError}</p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {submitting
                  ? 'Confirming Hotel Reservation...'
                  : `Reserve & Pay $${computeStayTotal(selectedHotel, activeRoomMeta.multiplier).totalUsd.toFixed(2)}`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* $5/Month Hotels Insider Checkout Modal */}
      {insiderModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Unlock Hotels Insider Monthly Access"
        >
          <div className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 overflow-hidden shadow-2xl my-auto">
            <div className="p-5 border-b border-neutral-200 dark:border-orange-500/20 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                  Direct to App Owner · $5.00 / month
                </p>
                <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white mt-0.5">
                  Unlock Hotels Insider Results
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                  Access all 8 curated 4.97★–4.99★ hotels, direct phone numbers, and 14%–18% member rates for 30 days.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInsiderModalOpen(false)}
                aria-label="Close Hotels Insider modal"
                className="p-1.5 rounded-lg text-neutral-500 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmInsiderSubscription} className="p-5 space-y-4">
              <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-orange-500/20 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-neutral-600 dark:text-neutral-400">
                    Monthly Subscription (30-Day Access)
                  </span>
                  <span className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums">
                    $5.00 USD / month
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600 dark:text-neutral-400">
                    Auto-Routed Recipient
                  </span>
                  <span
                    className={`font-mono font-semibold ${
                      upgradePayoutChannel === 'paypal'
                        ? 'text-blue-700 dark:text-blue-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {activeRecipientLabel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600 dark:text-neutral-400">
                    Activation
                  </span>
                  <span className="font-medium text-orange-600 dark:text-orange-400">
                    Automatic on payment
                  </span>
                </div>
              </div>

              <PaymentMethodSelector
                value={insiderPaymentState}
                onChange={setInsiderPaymentState}
                includeWallet={true}
                walletBalanceUsd={walletBalanceUsd}
                amountUsd={HOTELS_INSIDER_MONTHLY_USD}
                savedMpesaPhone={defaultMpesaPhone}
              />

              {insiderStkProgress && (
                <p className="p-2.5 rounded-lg border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/35 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                  {insiderStkProgress}
                </p>
              )}

              {insiderError && (
                <p role="alert" className="text-xs text-red-600 dark:text-red-400">
                  {insiderError}
                </p>
              )}

              <button
                type="submit"
                disabled={insiderSubmitting}
                className="w-full py-2.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {insiderSubmitting
                  ? 'Activating Hotels Insider...'
                  : 'Pay $5.00/mo & Upgrade Automatically'}
              </button>
            </form>
          </div>
        </div>
      )}
      <PriceDropHistoryModal
        target={
          priceHistoryHotel
            ? {
                id: priceHistoryHotel.id,
                kind: 'stay',
                title: priceHistoryHotel.name,
                subtitle: `${priceHistoryHotel.brand} · ${priceHistoryHotel.neighborhood} (Standard Base Rate)`,
                cityId: priceHistoryHotel.cityId,
                city: priceHistoryHotel.city,
                currentPriceUsd: computeStayTotal(priceHistoryHotel, 1).nightlyRate,
                unitLabel: 'night',
              }
            : null
        }
        livePriceReports={livePriceReports}
        existingAlerts={priceAlerts}
        onSetAlertThreshold={async ({ target, thresholdUsd }) => {
          if (onSavePriceAlert) {
            await onSavePriceAlert({
              listingId: target.id,
              listingType: 'hotel',
              listingTitle: target.title,
              cityId: target.cityId,
              city: target.city,
              currentPriceUsd: target.currentPriceUsd,
              targetPriceUsd: thresholdUsd,
            });
          }
        }}
        onClose={() => setPriceHistoryHotel(null)}
        onProceedToBook={() => {
          const targetHotel = priceHistoryHotel;
          setPriceHistoryHotel(null);
          if (targetHotel) {
            openHotelCheckout(targetHotel);
          }
        }}
      />
    </div>
  );
}
