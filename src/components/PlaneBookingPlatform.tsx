import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Compass,
  History,
  Luggage,
  Phone,
  Plane,
  PlaneLanding,
  PlaneTakeoff,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  calculateBookingSplit,
  generateBookingVerificationCode,
} from '../config/commissionConfig';
import {
  AIRPORT_HUBS,
  AVIATION_LISTINGS,
  FLIGHT_ROUTES,
} from '../data/globalData';
import type {
  AirportHub,
  BookingCategory,
  CommissionCategoryKey,
  FlightRoute,
  LivePriceReportRecord,
  PaymentMethodType,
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
import { safeParseResponseJson } from '../utils/safeFetch';

type CabinClass = 'economy' | 'business' | 'first' | 'private_jet';
type TripType = 'one_way' | 'round_trip';

interface PlaneBookingPlatformProps {
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  walletBalanceUsd: number;
  subscriptionTier?: SubscriptionTier;
  defaultEmail?: string;
  defaultMpesaPhone?: string;
  livePriceReports?: LivePriceReportRecord[];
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
    flightNumber?: string;
  }) => Promise<void>;
}

const CABIN_OPTIONS: Array<{
  id: CabinClass;
  label: string;
  multiplier: number;
  perkSummary: string;
}> = [
  { id: 'economy', label: 'Economy', multiplier: 1, perkSummary: 'Standard seat + 23kg bag' },
  { id: 'business', label: 'Business', multiplier: 2.35, perkSummary: 'Lie-flat seat + Lounge access' },
  { id: 'first', label: 'First Class', multiplier: 4.1, perkSummary: 'Private suite + Chauffeur' },
  { id: 'private_jet', label: 'Private Jet', multiplier: 7.5, perkSummary: 'Dedicated FBO + Custom schedule' },
];

function computeHaversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function synthesizeRoute(origin: AirportHub, dest: AirportHub): FlightRoute {
  const km = Math.max(450, Math.round(computeHaversineKm(origin.coordinates, dest.coordinates)));
  const durationMinutes = Math.max(85, Math.round((km / 830) * 60 + 35));
  const hrs = Math.floor(durationMinutes / 60);
  const mins = durationMinutes % 60;
  const stops: 0 | 1 = km > 7500 ? 1 : 0;
  const baseEconomyUsd = Math.max(185, Math.round(km * 0.115 + 95));

  return {
    id: `fl-dyn-${origin.iata.toLowerCase()}-${dest.iata.toLowerCase()}`,
    flightNumber: `EZ-${100 + ((origin.iata.charCodeAt(0) + dest.iata.charCodeAt(1)) % 850)}`,
    airline: 'NaviaGlobal Alliance',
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
    departureTime: '09:40',
    arrivalTime: hrs >= 14 ? '14:20+1' : `${String((9 + hrs) % 24).padStart(2, '0')}:${String(mins).padStart(2, '0')}`,
    durationLabel: `${hrs}h ${String(mins).padStart(2, '0')}m`,
    durationMinutes,
    stops,
    stopNote: stops === 1 ? '1 protected hub connection' : undefined,
    baseEconomyUsd,
    commissionRate: 0.08,
    baggage: '2 × 23kg Checked + Cabin',
    perks: ['High-Speed Wi-Fi', 'Hot Dining', 'Priority Support'],
    airportPhone: origin.phone,
  };
}

export function PlaneBookingPlatform({
  selectedCityId,
  onSelectCity,
  walletBalanceUsd,
  subscriptionTier = 'free',
  defaultEmail = '',
  defaultMpesaPhone = '',
  livePriceReports = [],
  onDirectionsTo,
  onConfirmBooking,
}: PlaneBookingPlatformProps) {
  const [originCityId, setOriginCityId] = useState<string>(selectedCityId);
  const [destCityId, setDestCityId] = useState<string>('all');
  const [tripType, setTripType] = useState<TripType>('round_trip');
  const [cabinClass, setCabinClass] = useState<CabinClass>('economy');
  const [passengers, setPassengers] = useState(1);
  const [departureDate, setDepartureDate] = useState(
    new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10)
  );
  const [returnDate, setReturnDate] = useState(
    new Date(Date.now() + 86400000 * 10).toISOString().slice(0, 10)
  );
  const [stopFilter, setStopFilter] = useState<'all' | 'nonstop' | 'private'>('all');
  const [sortBy, setSortBy] = useState<'price' | 'duration'>('price');
  const [apiFlights, setApiFlights] = useState<FlightRoute[]>(FLIGHT_ROUTES);
  const [flightsLoading, setFlightsLoading] = useState(false);
  const [flightProviderLabel, setFlightProviderLabel] = useState<string>(
    'NaviaGlobal Real-Time Availability Engine'
  );
  const [flightSearchError, setFlightSearchError] = useState<string | null>(null);
  const [flightLastSyncedAt, setFlightLastSyncedAt] = useState<string | null>(null);
  const [searchNonce, setSearchNonce] = useState(0);

  // Booking Modal State
  const [selectedFlight, setSelectedFlight] = useState<FlightRoute | null>(null);
  const [priceHistoryFlight, setPriceHistoryFlight] = useState<FlightRoute | null>(null);
  const [seatPreference, setSeatPreference] = useState<'Window' | 'Aisle' | 'Front Cabin'>('Window');
  const [leadPassenger, setLeadPassenger] = useState('');
  const [paymentState, setPaymentState] = useState<PaymentInputState>(() =>
    createDefaultPaymentState({
      defaultMethod: 'visa',
      paypalEmail: defaultEmail,
      mpesaPhone: defaultMpesaPhone,
    })
  );
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedTicket, setConfirmedTicket] = useState<{
    flight: FlightRoute;
    totalUsd: number;
    commissionUsd: number;
    seat: string;
    date: string;
    bookingCode: string;
    passenger: string;
  } | null>(null);

  useEffect(() => {
    setOriginCityId(selectedCityId);
    if (destCityId === selectedCityId) {
      setDestCityId('all');
    }
  }, [selectedCityId, destCityId]);

  useEffect(() => {
    const controller = new AbortController();
    const loadFlights = async () => {
      setFlightsLoading(true);
      setFlightSearchError(null);
      try {
        const res = await fetch('/api/flights/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            originCityId,
            destCityId,
            departureDate,
            returnDate: tripType === 'round_trip' ? returnDate : undefined,
            tripType,
            passengers,
            cabinClass,
            stops: stopFilter,
            sort: sortBy,
          }),
          signal: controller.signal,
        });
        const parsed = await safeParseResponseJson<{
          flights?: FlightRoute[];
          providerLabel?: string;
          fetchedAt?: string;
          error?: string;
        }>(res);
        if (!res.ok || !parsed.ok || !Array.isArray(parsed.data?.flights)) {
          throw new Error(parsed.error || parsed.data?.error || 'Live flight feed temporarily unavailable.');
        }
        setApiFlights(parsed.data.flights);
        if (parsed.data.providerLabel) {
          setFlightProviderLabel(parsed.data.providerLabel);
        }
        setFlightLastSyncedAt(parsed.data.fetchedAt || new Date().toISOString());
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setApiFlights(FLIGHT_ROUTES);
        setFlightSearchError(
          err instanceof Error
            ? err.message
            : 'Unable to reach live flight API; showing cached routes.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setFlightsLoading(false);
        }
      }
    };
    void loadFlights();
    return () => controller.abort();
  }, [
    originCityId,
    destCityId,
    departureDate,
    returnDate,
    tripType,
    passengers,
    cabinClass,
    stopFilter,
    sortBy,
    searchNonce,
  ]);

  const activeHub =
    AIRPORT_HUBS.find((h) => h.cityId === originCityId) || AIRPORT_HUBS[0];

  const cabinMeta =
    CABIN_OPTIONS.find((c) => c.id === cabinClass) || CABIN_OPTIONS[0];

  // Zero tourist fee surcharge: price shown = price paid; split comes from transport_drivers commission
  const calculateFareUsd = (route: FlightRoute) => {
    const tripFactor = tripType === 'round_trip' ? 1.85 : 1;
    const base = route.isPrivateJet
      ? route.baseEconomyUsd * (cabinClass === 'private_jet' ? 1.25 : 1)
      : route.baseEconomyUsd * cabinMeta.multiplier;
    const perPassenger = Math.round(base * tripFactor);
    const baseTotal = route.isPrivateJet ? perPassenger : perPassenger * passengers;
    const split = calculateBookingSplit({
      grossAmountUsd: baseTotal,
      bookingCategory: 'flight',
    });
    return {
      perPassenger,
      baseTotal: split.grossAmountUsd,
      serviceFeeUsd: 0,
      total: split.grossAmountUsd,
      commission: split.appCommissionUsd,
      partnerShareUsd: split.partnerShareUsd,
      commissionRatePct: split.commissionRatePct,
      commissionCategory: split.commissionCategory,
    };
  };

  const matchingFlights = useMemo(() => {
    const baseRoutes = apiFlights.length > 0 ? apiFlights : FLIGHT_ROUTES;
    let list = baseRoutes.filter((f) => {
      if (originCityId !== 'all' && f.originCityId !== originCityId && f.destCityId !== originCityId) {
        return false;
      }
      if (destCityId !== 'all' && f.destCityId !== destCityId && f.originCityId !== destCityId) {
        return false;
      }
      if (originCityId !== 'all' && destCityId !== 'all') {
        const directMatch =
          f.originCityId === originCityId && f.destCityId === destCityId;
        const reverseMatch =
          f.originCityId === destCityId && f.destCityId === originCityId;
        return directMatch || reverseMatch;
      }
      return true;
    }).map((f) => {
      // Flip orientation cleanly if user selected destination-as-origin from a bidirectional route
      if (
        originCityId !== 'all' &&
        f.originCityId !== originCityId &&
        f.destCityId === originCityId
      ) {
        return {
          ...f,
          id: `${f.id}-rev`,
          originCityId: f.destCityId,
          originIata: f.destIata,
          originCity: f.destCity,
          originCountry: f.destCountry,
          originTerminal: f.destTerminal,
          destCityId: f.originCityId,
          destIata: f.originIata,
          destCity: f.originCity,
          destCountry: f.originCountry,
          destTerminal: f.originTerminal,
        };
      }
      return f;
    });

    // Ensure any specific Origin -> Destination pair has at least 2 flights (commercial + executive)
    if (
      originCityId !== 'all' &&
      destCityId !== 'all' &&
      originCityId !== destCityId &&
      list.length === 0
    ) {
      const originHub = AIRPORT_HUBS.find((h) => h.cityId === originCityId);
      const destHub = AIRPORT_HUBS.find((h) => h.cityId === destCityId);
      if (originHub && destHub) {
        const primary = synthesizeRoute(originHub, destHub);
        const execJet: FlightRoute = {
          ...primary,
          id: `${primary.id}-jet`,
          flightNumber: `EZ-JET-${(originHub.iata.charCodeAt(0) + destHub.iata.charCodeAt(0)) % 99}`,
          airline: 'NaviaGlobal Private Jets',
          aircraft: 'Bombardier Global 6500 (Charter)',
          departureTime: '11:30',
          stops: 0,
          stopNote: undefined,
          baseEconomyUsd: Math.round(primary.baseEconomyUsd * 2.8),
          commissionRate: 0.1,
          perks: ['Private Terminal FBO', 'Flexible Departure', 'VIP Tarmac Car'],
          isPrivateJet: true,
        };
        list = [primary, execJet];
      }
    }

    if (stopFilter === 'nonstop') {
      list = list.filter((f) => f.stops === 0);
    } else if (stopFilter === 'private' || cabinClass === 'private_jet') {
      const jets = list.filter((f) => f.isPrivateJet);
      if (jets.length > 0 || stopFilter === 'private') {
        list = jets;
      }
    }

    return [...list].sort((a, b) =>
      sortBy === 'price'
        ? a.baseEconomyUsd - b.baseEconomyUsd
        : a.durationMinutes - b.durationMinutes
    );
  }, [apiFlights, originCityId, destCityId, stopFilter, cabinClass, sortBy]);

  const localHelicopters = useMemo(() => {
    return AVIATION_LISTINGS.filter(
      (a) => a.cityId === originCityId && a.kind === 'helicopter'
    );
  }, [originCityId]);

  const swapAirports = () => {
    if (destCityId === 'all') return;
    const prevOrigin = originCityId;
    setOriginCityId(destCityId);
    setDestCityId(prevOrigin);
    onSelectCity(destCityId);
  };

  const openBookingModal = (flight: FlightRoute) => {
    const fare = calculateFareUsd(flight);
    setBookingError(null);
    setPaymentState(
      createDefaultPaymentState({
        defaultMethod: walletBalanceUsd >= fare.total ? 'wallet' : 'visa',
        paypalEmail: defaultEmail,
        mpesaPhone: defaultMpesaPhone,
        cardHolder: leadPassenger,
      })
    );
    setSelectedFlight(flight);
  };

  const handleConfirmFlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFlight) return;

    const cleanPassenger = leadPassenger.trim();
    if (!cleanPassenger) {
      setBookingError('Please enter the lead passenger name as printed on their passport/ID.');
      return;
    }

    const fare = calculateFareUsd(selectedFlight);
    const bookingCode = generateBookingVerificationCode(selectedFlight.originIata);
    const cancellationPolicy =
      '24-hour free cancellation & full wallet refund with protected hub transfers.';

    setSubmitting(true);
    setBookingError(null);
    try {
      const authRes = await validateAndAuthorizePayment(
        paymentState,
        fare.total,
        `${selectedFlight.originIata} to ${selectedFlight.destIata} (${selectedFlight.flightNumber})`,
        walletBalanceUsd
      );

      // Lock seat availability cleanly with live inventory server
      try {
        await fetch('/api/flights/reserve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            flightNumber: selectedFlight.flightNumber,
            departureDate,
            passengers,
          }),
        });
      } catch {
        // Non-fatal if offline; booking record still persists cleanly
      }

      const tripLabel = tripType === 'round_trip' ? 'Round-Trip' : 'One-Way';
      const title = `${selectedFlight.originIata} → ${selectedFlight.destIata} · ${selectedFlight.flightNumber} (${cabinMeta.label})`;
      const place = `${selectedFlight.airline} · ${cleanPassenger} · ${seatPreference} Seat · ${tripLabel}`;

      await onConfirmBooking({
        category: 'flight',
        itemTitle: title.slice(0, 160),
        placeName: place.slice(0, 160),
        city: selectedFlight.originCity,
        country: selectedFlight.originCountry,
        placePhone: selectedFlight.airportPhone,
        amountUsd: fare.total,
        commissionUsd: fare.commission,
        checkInDate: departureDate,
        paymentMethod: paymentState.method,
        paymentReference: `${authRes.providerLabel} (${authRes.maskedAccount})`,
        bookingCode,
        partnerShareUsd: fare.partnerShareUsd,
        commissionRatePct: fare.commissionRatePct,
        commissionCategory: fare.commissionCategory,
        cancellationPolicy,
        flightNumber: selectedFlight.flightNumber,
      });

      setConfirmedTicket({
        flight: selectedFlight,
        totalUsd: fare.total,
        commissionUsd: fare.commission,
        seat: `${cabinMeta.label} (${seatPreference})`,
        date: departureDate,
        bookingCode,
        passenger: cleanPassenger,
      });
      setSelectedFlight(null);
      setSearchNonce((n) => n + 1);
    } catch (err) {
      setBookingError(
        err instanceof Error ? err.message : 'Unable to confirm flight reservation.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Search & Route Engine Hero */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSearchNonce((n) => n + 1);
        }}
        className="p-6 rounded-2xl border border-neutral-200 dark:border-orange-500/25 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Plane className="w-5.5 h-5.5" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-neutral-950 dark:text-white">
                NaviaGlobal SkyDesk — Plane Booking Platform
              </h2>
              <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">
                Search live commercial flights &amp; private jet availability, check real-time fares &amp; seat counts, and confirm e-tickets instantly.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start">
            <div className="inline-flex rounded-lg border border-neutral-200 dark:border-orange-500/25 p-1 bg-neutral-50 dark:bg-black">
              {(
                [
                  { id: 'round_trip', label: 'Round-Trip' },
                  { id: 'one_way', label: 'One-Way' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTripType(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                    tripType === opt.id
                      ? 'bg-orange-600 text-white'
                      : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={flightsLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              {flightsLoading ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5" />
              )}
              <span>{flightsLoading ? 'Searching Fares...' : 'Search Live Flights'}</span>
            </button>
          </div>
        </div>

        {/* Route Inputs Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400 mb-1">
              From Airport
            </label>
            <div className="relative">
              <PlaneTakeoff className="w-4 h-4 text-orange-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={originCityId}
                onChange={(e) => {
                  setOriginCityId(e.target.value);
                  if (e.target.value !== 'all') {
                    onSelectCity(e.target.value);
                  }
                }}
                aria-label="Departure airport"
                className="w-full pl-9 pr-3 py-2.5 text-xs font-medium rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
              >
                {AIRPORT_HUBS.map((hub) => (
                  <option key={hub.cityId} value={hub.cityId} className="bg-white dark:bg-neutral-950">
                    {hub.city} ({hub.iata})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={swapAirports}
              disabled={destCityId === 'all'}
              title="Swap origin and destination"
              aria-label="Swap origin and destination"
              className="p-2.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-orange-300 hover:border-orange-500 disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400 mb-1">
              To Airport
            </label>
            <div className="relative">
              <PlaneLanding className="w-4 h-4 text-orange-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={destCityId}
                onChange={(e) => setDestCityId(e.target.value)}
                aria-label="Destination airport"
                className="w-full pl-9 pr-3 py-2.5 text-xs font-medium rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
              >
                <option value="all" className="bg-white dark:bg-neutral-950">
                  All Global Destinations
                </option>
                {AIRPORT_HUBS.filter((h) => h.cityId !== originCityId).map((hub) => (
                  <option key={hub.cityId} value={hub.cityId} className="bg-white dark:bg-neutral-950">
                    {hub.city} ({hub.iata})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400 mb-1">
              Departure
            </label>
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
                className="w-full pl-8 pr-2 py-2.5 text-xs rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
              />
            </div>
          </div>

          {tripType === 'round_trip' && (
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400 mb-1">
                Return
              </label>
              <input
                type="date"
                value={returnDate}
                min={departureDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="w-full px-3 py-2.5 text-xs rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
              />
            </div>
          )}

          <div className={tripType === 'round_trip' ? 'md:col-span-1' : 'md:col-span-3'}>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400 mb-1">
              Pax
            </label>
            <div className="relative">
              <Users className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={passengers}
                onChange={(e) => setPassengers(Number(e.target.value))}
                aria-label="Passenger count"
                className="w-full pl-8 pr-2 py-2.5 text-xs font-mono rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n} className="bg-white dark:bg-neutral-950">
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Cabin Class & Filters */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-neutral-100 dark:border-orange-500/15">
          <div className="flex flex-wrap items-center gap-1.5">
            {CABIN_OPTIONS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCabinClass(c.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                  cabinClass === c.id
                    ? 'bg-orange-600 border-orange-600 text-white font-semibold'
                    : 'border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-black text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(
              [
                { id: 'all', label: 'All Flights' },
                { id: 'nonstop', label: 'Nonstop Only' },
                { id: 'private', label: 'Private Jets' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStopFilter(f.id)}
                className={`px-2.5 py-1.5 rounded-md font-medium cursor-pointer ${
                  stopFilter === f.id
                    ? 'bg-neutral-900 dark:bg-orange-950/70 text-white dark:text-orange-300 border border-orange-500/40'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'price' | 'duration')}
              aria-label="Sort flights"
              className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-800 dark:text-neutral-200 cursor-pointer"
            >
              <option value="price">Sort: Lowest Fare</option>
              <option value="duration">Sort: Fastest Route</option>
            </select>
          </div>
        </div>
      </form>

      {flightSearchError && (
        <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/35 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{flightSearchError}</span>
          </span>
          <button
            type="button"
            onClick={() => setSearchNonce((n) => n + 1)}
            className="px-2.5 py-1 rounded bg-amber-600 text-white font-semibold cursor-pointer shrink-0"
          >
            Retry Search
          </button>
        </div>
      )}

      {/* Confirmed Boarding Pass Banner */}
      {confirmedTicket && (
        <div className="p-5 rounded-2xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/90 dark:bg-emerald-950/35 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  E-Ticket Confirmed · {confirmedTicket.flight.originIata} → {confirmedTicket.flight.destIata}
                </span>
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-emerald-600 text-white">
                  PNR {confirmedTicket.bookingCode}
                </span>
              </div>
              <p className="text-xs text-neutral-700 dark:text-neutral-300">
                Passenger: <strong>{confirmedTicket.passenger}</strong> · {confirmedTicket.flight.airline} ({confirmedTicket.flight.flightNumber}) · {confirmedTicket.seat} · Departure {confirmedTicket.date} at {confirmedTicket.flight.departureTime} · Paid{' '}
                <strong className="font-mono">${confirmedTicket.totalUsd.toFixed(2)}</strong> (+${confirmedTicket.commissionUsd.toFixed(2)} admin commission).
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={`tel:${confirmedTicket.flight.airportPhone.replace(/\s+/g, '')}`}
              className="px-3 py-1.5 rounded-lg bg-white dark:bg-black border border-neutral-200 dark:border-orange-500/30 text-xs font-medium text-neutral-800 dark:text-neutral-200 inline-flex items-center gap-1.5"
            >
              <Phone className="w-3.5 h-3.5 text-orange-500" />
              <span>Call Airport</span>
            </a>
            <button
              type="button"
              onClick={() => setConfirmedTicket(null)}
              className="px-3 py-1.5 rounded-lg text-xs text-neutral-600 dark:text-neutral-400 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Available Flights List */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
              Available Aeroplanes &amp; Routes ({matchingFlights.length})
            </h3>
            <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
              {flightProviderLabel}
              {flightLastSyncedAt
                ? ` · Synced ${new Date(flightLastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                : ''}
            </p>
          </div>
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            {flightsLoading ? 'Fetching live flight availability...' : `Cabin: ${cabinMeta.label} · ${cabinMeta.perkSummary}`}
          </span>
        </div>

        <div className="space-y-3">
          {matchingFlights.length === 0 ? (
            <div className="p-8 rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 text-center space-y-3">
              <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                No flights matched your current filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setDestCityId('all');
                  setStopFilter('all');
                  setCabinClass('economy');
                  setSearchNonce((n) => n + 1);
                }}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
              >
                Show All Worldwide Flights
              </button>
            </div>
          ) : (
            matchingFlights.map((flight) => {
              const fare = calculateFareUsd(flight);
              const seatsLeft =
                typeof flight.seatsRemaining === 'number' ? flight.seatsRemaining : null;
              const soldOut = seatsLeft !== null && seatsLeft <= 0;
              return (
                <article
                  key={flight.id}
                  className="p-5 rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 hover:border-orange-400/60 transition-colors"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                    {/* Airline & Aircraft */}
                    <div className="lg:col-span-3 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-500/25">
                          {flight.flightNumber}
                        </span>
                        {flight.isPrivateJet && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                            <Sparkles className="w-3 h-3" />
                            Charter
                          </span>
                        )}
                        {seatsLeft !== null && (
                          <span
                            className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded ${
                              soldOut
                                ? 'bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300'
                                : seatsLeft <= 3
                                  ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {soldOut
                              ? 'Sold Out'
                              : flight.isPrivateJet
                                ? 'Aircraft Ready'
                                : `${seatsLeft} seat${seatsLeft === 1 ? '' : 's'} left`}
                          </span>
                        )}
                      </div>
                      <div className="font-display text-base font-semibold text-neutral-950 dark:text-white">
                        {flight.airline}
                      </div>
                      <div className="text-xs text-neutral-500 dark:text-neutral-400">
                        {flight.aircraft}
                      </div>
                    </div>

                    {/* Flight Timeline */}
                    <div className="lg:col-span-5 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-mono text-xl font-bold text-neutral-950 dark:text-white tabular-nums">
                          {flight.departureTime}
                        </div>
                        <div className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                          {flight.originIata} · {flight.originCity}
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {flight.originTerminal}
                        </div>
                      </div>

                      <div className="flex-1 flex flex-col items-center px-2 text-center">
                        <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                          {flight.durationLabel}
                        </span>
                        <div className="w-full h-px bg-neutral-300 dark:bg-orange-500/35 my-1.5 relative flex items-center justify-center">
                          <Plane className="w-3.5 h-3.5 text-orange-500 bg-white dark:bg-neutral-950 px-0.5" />
                        </div>
                        <span className="text-[11px] text-neutral-600 dark:text-neutral-300">
                          {flight.stops === 0 ? 'Nonstop' : flight.stopNote || '1 Stop'}
                        </span>
                      </div>

                      <div className="text-right">
                        <div className="font-mono text-xl font-bold text-neutral-950 dark:text-white tabular-nums">
                          {flight.arrivalTime}
                        </div>
                        <div className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                          {flight.destIata} · {flight.destCity}
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {flight.destTerminal}
                        </div>
                      </div>
                    </div>

                    {/* Perks + Actions */}
                    <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center lg:items-end xl:items-center justify-between gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-neutral-100 dark:border-orange-500/15">
                      <div>
                        <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white tabular-nums">
                          ${fare.total}
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {flight.isPrivateJet
                            ? 'Full aircraft charter'
                            : `$${fare.perPassenger}/pax · ${passengers} pax · ${tripType === 'round_trip' ? 'Round-trip' : 'One-way'}`}
                        </div>
                        <div className="text-[11px] font-mono text-orange-600 dark:text-orange-400 tabular-nums">
                          +${fare.commission.toFixed(2)} commission ({Math.round(flight.commissionRate * 100)}%)
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPriceHistoryFlight(flight)}
                          title="View Historical Fare Drops"
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5 text-orange-500" />
                          <span>Price History</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onDirectionsTo(`${flight.originCity} Airport (${flight.originIata})`, flight.originCoords)
                          }
                          title="Directions to Departure Airport"
                          className="p-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                        >
                          <Compass className="w-4 h-4" />
                        </button>
                        <a
                          href={`tel:${flight.airportPhone.replace(/\s+/g, '')}`}
                          title="Call Airport Desk"
                          className="p-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900"
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          disabled={soldOut}
                          onClick={() => openBookingModal(flight)}
                          className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          {soldOut ? 'Sold Out' : 'Select Flight'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-neutral-100 dark:border-orange-500/15 flex flex-wrap items-center gap-3 text-[11px] text-neutral-500 dark:text-neutral-400">
                    <span className="inline-flex items-center gap-1">
                      <Luggage className="w-3.5 h-3.5 text-orange-500" />
                      {flight.baggage}
                    </span>
                    {flight.perks.map((p) => (
                      <span key={p}>· {p}</span>
                    ))}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* Departure Airport Hub Desk & Local Helicopters */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                {activeHub.airportName} ({activeHub.iata})
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {activeHub.city}, {activeHub.country} · {activeHub.terminal}
              </p>
            </div>
            <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 border border-orange-500/25">
              IATA: {activeHub.iata}
            </span>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <a
              href={`tel:${activeHub.phone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-semibold"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Call Airport ({activeHub.phone})</span>
            </a>
            <button
              type="button"
              onClick={() =>
                onDirectionsTo(`${activeHub.airportName} (${activeHub.iata})`, activeHub.coordinates)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-orange-500" />
              <span>Navigate to Terminal</span>
            </button>
          </div>
        </div>

        <div className="p-5 rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
            Local Helicopter Transfers from {activeHub.city}
          </h3>
          {localHelicopters.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Airport VIP fast-track &amp; private jet tarmac transfers available directly from {activeHub.airportName}.
            </p>
          ) : (
            <div className="space-y-2">
              {localHelicopters.map((heli) => (
                <div
                  key={heli.id}
                  className="p-3 rounded-xl border border-neutral-200 dark:border-orange-500/20 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-neutral-950 dark:text-white truncate">
                      {heli.title}
                    </div>
                    <div className="text-neutral-500 dark:text-neutral-400 truncate">
                      {heli.operatorOrCode} · {heli.routeOrTerminal}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-bold text-neutral-950 dark:text-orange-300">
                      ${heli.priceUsd}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const split = calculateBookingSplit({
                          grossAmountUsd: heli.priceUsd,
                          bookingCategory: 'helicopter',
                        });
                        setBookingError(null);
                        try {
                          await onConfirmBooking({
                            category: 'helicopter',
                            itemTitle: heli.title,
                            placeName: heli.operatorOrCode,
                            city: heli.city,
                            country: heli.country,
                            placePhone: heli.phone,
                            amountUsd: split.grossAmountUsd,
                            commissionUsd: split.appCommissionUsd,
                            checkInDate: departureDate,
                            paymentMethod:
                              walletBalanceUsd >= heli.priceUsd ? 'wallet' : 'card_mpesa',
                            bookingCode: generateBookingVerificationCode(heli.city.slice(0, 3)),
                            partnerShareUsd: split.partnerShareUsd,
                            commissionRatePct: split.commissionRatePct,
                            commissionCategory: split.commissionCategory,
                            cancellationPolicy:
                              'Free rescheduling or 24h cancellation refund before heliport departure.',
                          });
                        } catch (err) {
                          setBookingError(
                            err instanceof Error
                              ? err.message
                              : 'Unable to complete helicopter charter booking.'
                          );
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
                    >
                      Book Heli
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Flight Booking & Seat Checkout Modal */}
      {selectedFlight && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Flight Booking Checkout"
        >
          <div className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 p-6 space-y-4 shadow-2xl my-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                  Book Flight {selectedFlight.flightNumber}: {selectedFlight.originIata} → {selectedFlight.destIata}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {selectedFlight.airline} · {selectedFlight.aircraft} · {departureDate} at {selectedFlight.departureTime}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFlight(null)}
                aria-label="Close flight checkout"
                className="p-1.5 rounded-lg text-neutral-500 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmFlight} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Lead Passenger Name
                  </label>
                  <input
                    type="text"
                    value={leadPassenger}
                    onChange={(e) => setLeadPassenger(e.target.value)}
                    placeholder="Full name as on passport"
                    maxLength={80}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Seat Preference
                  </label>
                  <select
                    value={seatPreference}
                    onChange={(e) =>
                      setSeatPreference(e.target.value as 'Window' | 'Aisle' | 'Front Cabin')
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
                  >
                    <option value="Window">Window Seat</option>
                    <option value="Aisle">Aisle Seat</option>
                    <option value="Front Cabin">Front Cabin / Extra Legroom</option>
                  </select>
                </div>
              </div>

              <PriceDropHistoryChart
                target={{
                  id: selectedFlight.id,
                  kind: 'flight',
                  title: `${selectedFlight.flightNumber} ${selectedFlight.originCity} (${selectedFlight.originIata}) -> ${selectedFlight.destCity} (${selectedFlight.destIata})`,
                  subtitle: `${selectedFlight.airline} · Base Economy 1-Way Benchmark`,
                  cityId: selectedFlight.originCityId,
                  city: selectedFlight.originCity,
                  currentPriceUsd: selectedFlight.baseEconomyUsd,
                  unitLabel: 'seat',
                }}
                livePriceReports={livePriceReports}
                onSetAlertThreshold={async ({ target, thresholdUsd }) => {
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
                }}
                compact
              />

              <PaymentMethodSelector
                value={paymentState}
                onChange={setPaymentState}
                includeWallet={true}
                walletBalanceUsd={walletBalanceUsd}
                amountUsd={calculateFareUsd(selectedFlight).total}
              />

              {(() => {
                const fare = calculateFareUsd(selectedFlight);
                return (
                  <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-orange-500/20 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-neutral-600 dark:text-neutral-400">
                        Flight Fare ({cabinMeta.label} · {subscriptionTier ? '0% App Surcharge' : '0% Fee'})
                      </span>
                      <span className="font-mono text-neutral-950 dark:text-white tabular-nums">
                        ${fare.baseTotal.toFixed(2)}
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
                        Total Flight Charge
                      </span>
                      <span className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums">
                        ${fare.total.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300 pt-1 inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Book through the app for price protection and verified service · 24h free cancellation.</span>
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
                className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {submitting ? 'Issuing Ticket...' : 'Confirm & Issue Plane Ticket'}
              </button>
            </form>
          </div>
        </div>
      )}
      <PriceDropHistoryModal
        target={
          priceHistoryFlight
            ? {
                id: priceHistoryFlight.id,
                kind: 'flight',
                title: `${priceHistoryFlight.flightNumber} ${priceHistoryFlight.originCity} (${priceHistoryFlight.originIata}) -> ${priceHistoryFlight.destCity} (${priceHistoryFlight.destIata})`,
                subtitle: `${priceHistoryFlight.airline} · Base Economy 1-Way Benchmark`,
                cityId: priceHistoryFlight.originCityId,
                city: priceHistoryFlight.originCity,
                currentPriceUsd: priceHistoryFlight.baseEconomyUsd,
                unitLabel: 'seat',
              }
            : null
        }
        livePriceReports={livePriceReports}
        onSetAlertThreshold={async ({ target, thresholdUsd }) => {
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
        }}
        onClose={() => setPriceHistoryFlight(null)}
        onProceedToBook={() => {
          const targetFlight = priceHistoryFlight;
          setPriceHistoryFlight(null);
          if (targetFlight) {
            openBookingModal(targetFlight);
          }
        }}
      />
    </div>
  );
}
