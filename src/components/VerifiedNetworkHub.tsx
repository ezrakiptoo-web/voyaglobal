import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Calculator,
  CheckCircle2,
  Compass,
  CreditCard,
  Fuel,
  HeartHandshake,
  Phone,
  PlaneLanding,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import {
  BEST_MONTH_AND_CITY_INTEL,
  KNOWN_SCAM_REGISTRY,
  PARK_PERMIT_FEE_GUIDES,
  VERIFIED_NETWORK_ROSTER,
} from '../data/verifiedNetworkData';
import type {
  BookingRecord,
  BusinessProfileRecord,
  PaymentMethodType,
  VerifiedGuideDriverItem,
} from '../types';
import {
  PaymentMethodSelector,
  createDefaultPaymentState,
  validateAndAuthorizePayment,
  type PaymentInputState,
} from './PaymentMethodSelector';
import { VoyaVerifiedBadge } from './VoyaVerifiedBadge';

export interface VerifiedRideBookingPayload {
  provider: VerifiedGuideDriverItem;
  bookingKind: 'airport_pickup' | 'guide_hours' | 'multi_day_package';
  hoursOrDays: number;
  flightNumber?: string;
  flightDelayMins?: number;
  installmentPlan: 'full' | '3-pay';
  totalUsd: number;
  dueNowUsd: number;
  paymentMethod: PaymentMethodType;
  paymentSummary: string;
  receiptCode: string;
}

export interface DirectTipPayload {
  providerName: string;
  badgeCode: string;
  city: string;
  amountUsd: number;
  paymentMethod: PaymentMethodType;
  paymentSummary: string;
  receiptCode: string;
}

interface VerifiedNetworkHubProps {
  selectedCityId: string;
  walletBalanceUsd: number;
  defaultMpesaPhone?: string;
  businesses: BusinessProfileRecord[];
  bookings: BookingRecord[];
  onBookVerifiedNetwork: (payload: VerifiedRideBookingPayload) => Promise<void>;
  onSendDirectTip: (payload: DirectTipPayload) => Promise<void>;
}

export function VerifiedNetworkHub({
  selectedCityId,
  walletBalanceUsd,
  defaultMpesaPhone = '',
  businesses,
  bookings,
  onBookVerifiedNetwork,
  onSendDirectTip,
}: VerifiedNetworkHubProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const cityIntel =
    BEST_MONTH_AND_CITY_INTEL[activeCity.id] || BEST_MONTH_AND_CITY_INTEL['nairobi'];

  const [roleFilter, setRoleFilter] = useState<
    'all' | 'driver' | 'guide' | 'ranger' | 'rental_operator'
  >('all');
  const [womenSafeOnly, setWomenSafeOnly] = useState(false);
  const [showAllCities, setShowAllCities] = useState(false);

  // Fake-Booking & Provider Checker state
  const [checkerQuery, setCheckerQuery] = useState('');
  const [checkerResult, setCheckerResult] = useState<{
    verdict: 'verified' | 'scam' | 'unknown';
    headline: string;
    detail: string;
  } | null>(null);

  // Park Fees Calculator state
  const [residencyTier, setResidencyTier] = useState<'non_resident' | 'resident' | 'citizen'>('non_resident');
  const [adultsCount, setAdultsCount] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);
  const [includeVehicle, setIncludeVehicle] = useState(true);

  // Booking modal state
  const [bookTarget, setBookTarget] = useState<VerifiedGuideDriverItem | null>(null);
  const [bookingKind, setBookingKind] = useState<'airport_pickup' | 'guide_hours' | 'multi_day_package'>('airport_pickup');
  const [hoursOrDays, setHoursOrDays] = useState(4);
  const [flightNumber, setFlightNumber] = useState('KQ101');
  const [flightDelayMins, setFlightDelayMins] = useState(0);
  const [installmentPlan, setInstallmentPlan] = useState<'full' | '3-pay'>('full');
  const [paymentState, setPaymentState] = useState<PaymentInputState>(() =>
    createDefaultPaymentState({ defaultMethod: 'wallet', mpesaPhone: defaultMpesaPhone })
  );
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingBusy, setBookingBusy] = useState(false);

  // Direct Tip modal state
  const [tipTarget, setTipTarget] = useState<VerifiedGuideDriverItem | null>(null);
  const [tipUsd, setTipUsd] = useState(5);
  const [tipPaymentState, setTipPaymentState] = useState<PaymentInputState>(() =>
    createDefaultPaymentState({ defaultMethod: 'wallet', mpesaPhone: defaultMpesaPhone })
  );
  const [tipBusy, setTipBusy] = useState(false);
  const [tipError, setTipError] = useState<string | null>(null);

  const filteredRoster = useMemo(() => {
    return VERIFIED_NETWORK_ROSTER.filter((item) => {
      if (!showAllCities && item.cityId !== activeCity.id) return false;
      if (roleFilter !== 'all' && item.role !== roleFilter) return false;
      if (womenSafeOnly && !item.womenSafeVerified) return false;
      return true;
    });
  }, [activeCity.id, roleFilter, showAllCities, womenSafeOnly]);

  const activePark = useMemo(
    () =>
      PARK_PERMIT_FEE_GUIDES.find((p) => p.cityId === activeCity.id) ||
      PARK_PERMIT_FEE_GUIDES[0],
    [activeCity.id]
  );

  const parkCalcTotal = useMemo(() => {
    const unitAdult =
      residencyTier === 'citizen'
        ? activePark.citizenAdultUsd
        : residencyTier === 'resident'
          ? activePark.residentAdultUsd
          : activePark.nonResidentAdultUsd;
    const unitChild = Number((unitAdult * (1 - activePark.childDiscountPct / 100)).toFixed(2));
    const total =
      adultsCount * unitAdult +
      childrenCount * unitChild +
      (includeVehicle ? activePark.vehicleFeeUsd : 0);
    return {
      unitAdult,
      unitChild,
      totalUsd: Number(total.toFixed(2)),
    };
  }, [activePark, adultsCount, childrenCount, includeVehicle, residencyTier]);

  const runProviderCheck = (e: React.FormEvent) => {
    e.preventDefault();
    const q = checkerQuery.trim().toLowerCase();
    if (!q) return;

    const scamHit = KNOWN_SCAM_REGISTRY.find(
      (s) =>
        s.queryToken.toLowerCase() === q ||
        q.includes(s.queryToken.toLowerCase())
    );
    if (scamHit) {
      setCheckerResult({
        verdict: 'scam',
        headline: 'Warning: Reported Scam or Fake Voucher',
        detail: scamHit.reason,
      });
      return;
    }

    const rosterHit = VERIFIED_NETWORK_ROSTER.find(
      (r) =>
        r.badgeCode.toLowerCase() === q ||
        r.licenseNumber.toLowerCase() === q ||
        r.plateOrAccreditation.toLowerCase() === q ||
        r.name.toLowerCase().includes(q) ||
        r.phone.replace(/\s+/g, '').includes(q.replace(/\s+/g, ''))
    );
    if (rosterHit) {
      setCheckerResult({
        verdict: 'verified',
        headline: `Official Verified Network Member · ${rosterHit.badgeCode}`,
        detail: `${rosterHit.name} (${rosterHit.city}) · License ${rosterHit.licenseNumber} · ${rosterHit.rating} ★ (${rosterHit.completedTrips} completed trips).`,
      });
      return;
    }

    const bookingHit = bookings.find(
      (b) =>
        (b.bookingCode || '').toLowerCase() === q ||
        b.id.toLowerCase() === q
    );
    if (bookingHit) {
      setCheckerResult({
        verdict: 'verified',
        headline: `Authentic Traveler Booking · ${bookingHit.bookingCode || bookingHit.id}`,
        detail: `${bookingHit.itemTitle} at ${bookingHit.placeName} (${bookingHit.city}) · Status: ${bookingHit.status} · Amount: $${bookingHit.amountUsd.toFixed(2)}.`,
      });
      return;
    }

    const bizHit = businesses.find(
      (b) =>
        b.companyName.toLowerCase().includes(q) ||
        b.contactPhone.replace(/\s+/g, '').includes(q.replace(/\s+/g, ''))
    );
    if (bizHit) {
      setCheckerResult({
        verdict: bizHit.verificationStatus === 'verified' ? 'verified' : 'unknown',
        headline:
          bizHit.verificationStatus === 'verified'
            ? `Verified Business Partner · ${bizHit.companyName}`
            : `Pending Partner Check · ${bizHit.companyName}`,
        detail: `${bizHit.city}, ${bizHit.country} · Phone ${bizHit.contactPhone}. ${
          bizHit.verificationStatus === 'verified'
            ? 'Vetted under NaviaGlobal partner compliance.'
            : 'Documents submitted and currently in moderation review.'
        }`,
      });
      return;
    }

    setCheckerResult({
      verdict: 'unknown',
      headline: 'Not Found in Official Registry',
      detail:
        'No verified booking code, driver badge, or licensed operator matched that query. Never pay cash upfront to unverified street intermediaries.',
    });
  };

  const openBookModal = (provider: VerifiedGuideDriverItem) => {
    setBookTarget(provider);
    setBookingKind(provider.flatAirportPickupUsd ? 'airport_pickup' : 'guide_hours');
    setHoursOrDays(4);
    setFlightDelayMins(0);
    setInstallmentPlan('full');
    setBookingError(null);
    setPaymentState(
      createDefaultPaymentState({ defaultMethod: 'wallet', mpesaPhone: defaultMpesaPhone })
    );
  };

  const bookSubtotalUsd = useMemo(() => {
    if (!bookTarget) return 0;
    if (bookingKind === 'airport_pickup') {
      return bookTarget.flatAirportPickupUsd ?? bookTarget.hourlyRateUsd * 2;
    }
    if (bookingKind === 'multi_day_package') {
      // Tour + Driver + City Pass bundle (daily bundle discounted)
      return Number((bookTarget.hourlyRateUsd * 4.5 * Math.max(2, hoursOrDays)).toFixed(2));
    }
    return Number((bookTarget.hourlyRateUsd * Math.max(1, hoursOrDays)).toFixed(2));
  }, [bookTarget, bookingKind, hoursOrDays]);

  const dueNowUsd =
    installmentPlan === '3-pay' && bookSubtotalUsd >= 40
      ? Number((bookSubtotalUsd / 3).toFixed(2))
      : bookSubtotalUsd;

  const handleConfirmBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookTarget) return;
    setBookingError(null);
    setBookingBusy(true);
    try {
      const auth = await validateAndAuthorizePayment(
        paymentState,
        dueNowUsd,
        `${bookTarget.name} (${bookingKind})`,
        walletBalanceUsd
      );
      await onBookVerifiedNetwork({
        provider: bookTarget,
        bookingKind,
        hoursOrDays,
        flightNumber: bookTarget.flightSyncSupported ? flightNumber.trim() : undefined,
        flightDelayMins: bookTarget.flightSyncSupported ? flightDelayMins : undefined,
        installmentPlan: bookSubtotalUsd >= 40 ? installmentPlan : 'full',
        totalUsd: bookSubtotalUsd,
        dueNowUsd,
        paymentMethod: paymentState.method,
        paymentSummary: `${auth.providerLabel} · ${auth.maskedAccount}`,
        receiptCode: auth.receiptCode,
      });
      setBookTarget(null);
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Unable to confirm booking.');
    } finally {
      setBookingBusy(false);
    }
  };

  const handleConfirmTip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tipTarget) return;
    setTipError(null);
    setTipBusy(true);
    try {
      const auth = await validateAndAuthorizePayment(
        tipPaymentState,
        tipUsd,
        `Direct Tip · ${tipTarget.name}`,
        walletBalanceUsd
      );
      await onSendDirectTip({
        providerName: tipTarget.name,
        badgeCode: tipTarget.badgeCode,
        city: tipTarget.city,
        amountUsd: tipUsd,
        paymentMethod: tipPaymentState.method,
        paymentSummary: `${auth.providerLabel} · ${auth.maskedAccount}`,
        receiptCode: auth.receiptCode,
      });
      setTipTarget(null);
    } catch (err) {
      setTipError(err instanceof Error ? err.message : 'Tip payment failed.');
    } finally {
      setTipBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Split: Verified Network + Fake Booking & Provider Checker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Provider & Fake-Booking Checker */}
        <section className="lg:col-span-5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                Provider &amp; Fake-Booking Checker
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Verify a driver badge (`VG-DRV-KE-409`), booking code, license number, or phone before you pay.
              </p>
            </div>
          </div>

          <form onSubmit={runProviderCheck} className="space-y-2.5">
            <div className="flex gap-2">
              <input
                type="text"
                value={checkerQuery}
                onChange={(e) => setCheckerQuery(e.target.value)}
                placeholder="Enter badge ID, booking code, phone, or FAKE-999..."
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Verify</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setCheckerQuery('VG-DRV-KE-409')}
                className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:border-orange-400 cursor-pointer"
              >
                Sample Driver: VG-DRV-KE-409
              </button>
              <button
                type="button"
                onClick={() => setCheckerQuery('FAKE-999')}
                className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:border-red-400 cursor-pointer"
              >
                Test Scam Code: FAKE-999
              </button>
            </div>
          </form>

          {checkerResult && (
            <div
              className={`p-3.5 rounded-lg border text-xs space-y-1 ${
                checkerResult.verdict === 'verified'
                  ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                  : checkerResult.verdict === 'scam'
                    ? 'border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-red-900 dark:text-red-200'
                    : 'border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
              }`}
            >
              <div className="font-bold flex items-center gap-1.5">
                {checkerResult.verdict === 'verified' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : checkerResult.verdict === 'scam' ? (
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{checkerResult.headline}</span>
              </div>
              <p className="opacity-90">{checkerResult.detail}</p>
            </div>
          )}
        </section>

        {/* Park Fees & Permits Calculator + Self-Drive Rules */}
        <section className="lg:col-span-7 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calculator className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <div>
                <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  Park Fees, Permits &amp; Self-Drive Calculator · {activePark.parkName}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Gate hours: {activePark.gateHours} · {activePark.permitNote}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                Residency Status
              </span>
              <select
                value={residencyTier}
                onChange={(e) => setResidencyTier(e.target.value as typeof residencyTier)}
                className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              >
                <option value="non_resident">International Tourist</option>
                <option value="resident">Resident Permit</option>
                <option value="citizen">Local Citizen</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                Adults
              </span>
              <input
                type="number"
                min={1}
                max={20}
                value={adultsCount}
                onChange={(e) => setAdultsCount(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white tabular-nums"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                Children
              </span>
              <input
                type="number"
                min={0}
                max={20}
                value={childrenCount}
                onChange={(e) => setChildrenCount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white tabular-nums"
              />
            </label>

            <div className="p-2.5 rounded-lg bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-500/30 flex flex-col justify-center">
              <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                Total Permit Due
              </div>
              <div className="font-mono text-lg font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                ${parkCalcTotal.totalUsd.toFixed(2)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-600 dark:text-neutral-400 pt-2 border-t border-neutral-100 dark:border-neutral-800">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeVehicle}
                onChange={(e) => setIncludeVehicle(e.target.checked)}
                className="accent-orange-600"
              />
              <span>Include vehicle gate fee (${activePark.vehicleFeeUsd})</span>
            </label>
            <span className="inline-flex items-center gap-1.5">
              <Fuel className="w-3.5 h-3.5 text-orange-500" />
              <span className="tabular-nums">
                Fuel ~${cityIntel.fuelPricePerLiterUsd.toFixed(2)}/L · {cityIntel.selfDriveSummary}
              </span>
            </span>
          </div>
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Border &amp; Checkpoint Rule: {cityIntel.borderCheckpointNote}
          </p>
        </section>
      </div>

      {/* Verified Driver, Guide, Ranger & Self-Drive Fleet Roster */}
      <section className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <BadgeCheck className="w-5 h-5 text-orange-500" />
              <span>Verified Guides, Airport Pickups &amp; Flight-Synced Drivers</span>
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              ID-verified operators with flat-rate airport pickups, flight delay auto-adjustment, 3-pay installments &amp; direct tipping.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={womenSafeOnly}
                onChange={(e) => setWomenSafeOnly(e.target.checked)}
                className="accent-orange-600"
              />
              <span>Solo &amp; Women-Safe Verified</span>
            </label>
            <button
              type="button"
              onClick={() => setShowAllCities((p) => !p)}
              className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:border-orange-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showAllCities ? `Filter: ${activeCity.city} Only` : 'View All Global Cities'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
          {(
            [
              { id: 'all', label: 'All Operators' },
              { id: 'driver', label: 'Airport & Ride Drivers' },
              { id: 'guide', label: 'Licensed Local Guides' },
              { id: 'ranger', label: 'Wildlife Rangers' },
              { id: 'rental_operator', label: 'Cars, 4x4s & Scooters' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                roleFilter === tab.id
                  ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-2xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredRoster.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 flex flex-col justify-between gap-3 bg-neutral-50/70 dark:bg-black/40"
            >
              <div className="space-y-2">
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center justify-between gap-2">
                  <span className="font-mono text-orange-600 dark:text-orange-400 font-semibold">
                    {item.badgeCode} · {item.city}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-neutral-900 dark:text-white tabular-nums">
                    <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                    {item.rating.toFixed(2)} ({item.completedTrips})
                  </span>
                </div>

                <h4 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                  {item.name}
                </h4>

                <VoyaVerifiedBadge
                  compact
                  partnerName={item.name}
                  badgeCode={item.badgeCode}
                  rating={item.rating}
                />

                <p className="text-xs text-neutral-600 dark:text-neutral-300">
                  {item.vehicleOrSpecialty}
                </p>

                <div className="text-[11px] text-neutral-500 dark:text-neutral-400 space-y-0.5">
                  <div>
                    License: <span className="font-mono">{item.licenseNumber}</span> · Reg: {item.plateOrAccreditation}
                  </div>
                  <div>
                    Languages: {item.languages.join(', ')}
                    {item.womenSafeVerified ? ' · Women-Safe Vetted' : ''}
                    {item.flightSyncSupported ? ' · Auto Flight-Delay Sync' : ''}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  {item.flatAirportPickupUsd ? (
                    <span>
                      Airport Flat Rate:{' '}
                      <strong className="font-mono text-orange-600 dark:text-orange-400">
                        ${item.flatAirportPickupUsd}
                      </strong>
                    </span>
                  ) : (
                    <span>
                      Guide Rate:{' '}
                      <strong className="font-mono text-orange-600 dark:text-orange-400">
                        ${item.hourlyRateUsd}/hr
                      </strong>
                    </span>
                  )}
                  <a
                    href={`tel:${item.phone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1 text-neutral-600 dark:text-neutral-300 hover:text-orange-600"
                  >
                    <Phone className="w-3 h-3" />
                    <span className="font-mono text-[11px]">{item.phone}</span>
                  </a>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openBookModal(item)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    {item.flightSyncSupported ? (
                      <PlaneLanding className="w-3.5 h-3.5" />
                    ) : (
                      <Compass className="w-3.5 h-3.5" />
                    )}
                    <span>{item.flatAirportPickupUsd ? 'Book Pickup / Package' : 'Book Guide'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTipTarget(item);
                      setTipUsd(5);
                      setTipError(null);
                      setTipPaymentState(
                        createDefaultPaymentState({
                          defaultMethod: 'wallet',
                          mpesaPhone: defaultMpesaPhone,
                        })
                      );
                    }}
                    className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 hover:border-orange-500 text-xs font-semibold text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1"
                  >
                    <HeartHandshake className="w-3.5 h-3.5 text-orange-500" />
                    <span>Tip</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Booking & Flight-Delay Sync Modal */}
      {bookTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  Book {bookTarget.name}
                </h4>
                <div className="mt-1">
                  <VoyaVerifiedBadge
                    compact
                    partnerName={bookTarget.name}
                    badgeCode={bookTarget.badgeCode}
                    rating={bookTarget.rating}
                  />
                </div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                  Escrow held until service confirmation · No-show auto-refund or backup rebook guaranteed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookTarget(null)}
                aria-label="Close booking modal"
                className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmBook} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
                <button
                  type="button"
                  onClick={() => setBookingKind('airport_pickup')}
                  className={`py-1.5 px-2 rounded-md font-semibold cursor-pointer ${
                    bookingKind === 'airport_pickup'
                      ? 'bg-white dark:bg-black text-neutral-950 dark:text-white'
                      : 'text-neutral-500'
                  }`}
                >
                  Airport Pickup
                </button>
                <button
                  type="button"
                  onClick={() => setBookingKind('guide_hours')}
                  className={`py-1.5 px-2 rounded-md font-semibold cursor-pointer ${
                    bookingKind === 'guide_hours'
                      ? 'bg-white dark:bg-black text-neutral-950 dark:text-white'
                      : 'text-neutral-500'
                  }`}
                >
                  Hourly Ride/Guide
                </button>
                <button
                  type="button"
                  onClick={() => setBookingKind('multi_day_package')}
                  className={`py-1.5 px-2 rounded-md font-semibold cursor-pointer ${
                    bookingKind === 'multi_day_package'
                      ? 'bg-white dark:bg-black text-neutral-950 dark:text-white'
                      : 'text-neutral-500'
                  }`}
                >
                  Multi-Day Package
                </button>
              </div>

              {bookingKind !== 'airport_pickup' && (
                <label className="block space-y-1">
                  <span className="font-medium text-neutral-700 dark:text-neutral-300">
                    {bookingKind === 'multi_day_package' ? 'Package Days' : 'Hours Needed'}
                  </span>
                  <input
                    type="number"
                    min={bookingKind === 'multi_day_package' ? 2 : 1}
                    max={14}
                    value={hoursOrDays}
                    onChange={(e) => setHoursOrDays(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white tabular-nums"
                  />
                </label>
              )}

              {bookTarget.flightSyncSupported && (
                <div className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-2">
                  <div className="font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
                    <PlaneLanding className="w-3.5 h-3.5 text-orange-500" />
                    <span>Flight Tracker Auto-Pickup Adjust</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={flightNumber}
                      onChange={(e) => setFlightNumber(e.target.value.toUpperCase())}
                      placeholder="Flight # e.g. KQ101"
                      className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 font-mono"
                    />
                    <select
                      value={flightDelayMins}
                      onChange={(e) => setFlightDelayMins(Number(e.target.value))}
                      className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-950"
                    >
                      <option value={0}>Flight Status: On Time</option>
                      <option value={45}>Delayed +45 min (Auto-Hold)</option>
                      <option value={90}>Delayed +90 min (Auto-Hold)</option>
                      <option value={180}>Delayed +3 hrs (Auto-Reschedule)</option>
                    </select>
                  </div>
                </div>
              )}

              {bookSubtotalUsd >= 40 && (
                <label className="flex items-center justify-between p-3 rounded-xl border border-orange-300/70 dark:border-orange-500/30 bg-orange-50/60 dark:bg-orange-950/20 cursor-pointer">
                  <div>
                    <div className="font-semibold text-neutral-950 dark:text-white">
                      Pay in 3 Installments (0% Interest)
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Pay ${(bookSubtotalUsd / 3).toFixed(2)} today; 2 scheduled installments of ${(bookSubtotalUsd / 3).toFixed(2)}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={installmentPlan === '3-pay'}
                    onChange={(e) => setInstallmentPlan(e.target.checked ? '3-pay' : 'full')}
                    className="accent-orange-600"
                  />
                </label>
              )}

              <div className="flex items-center justify-between p-3 rounded-lg bg-neutral-100 dark:bg-neutral-900 font-semibold tabular-nums">
                <span>Due Now ({installmentPlan === '3-pay' && bookSubtotalUsd >= 40 ? '1 of 3' : 'Full'})</span>
                <span className="font-mono text-base text-orange-600 dark:text-orange-400">
                  ${dueNowUsd.toFixed(2)} USD
                </span>
              </div>

              <PaymentMethodSelector
                value={paymentState}
                onChange={setPaymentState}
                walletBalanceUsd={walletBalanceUsd}
                amountUsd={dueNowUsd}
                savedMpesaPhone={defaultMpesaPhone}
              />

              {bookingError && (
                <p className="text-red-600 dark:text-red-400 font-medium">{bookingError}</p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBookTarget(null)}
                  className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bookingBusy}
                  className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {bookingBusy ? 'Confirming...' : `Confirm $${dueNowUsd.toFixed(2)}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Direct Guide / Driver Tip Modal */}
      {tipTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  Tip {tipTarget.name} Directly
                </h4>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  100% goes to your verified guide/driver ({tipTarget.badgeCode})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTipTarget(null)}
                aria-label="Close tip modal"
                className="p-1.5 rounded-lg text-neutral-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmTip} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-4 gap-2">
                {[3, 5, 10, 20].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTipUsd(amt)}
                    className={`py-2 rounded-lg border font-mono font-bold tabular-nums cursor-pointer ${
                      tipUsd === amt
                        ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300'
                        : 'border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    ${amt}
                  </button>
                ))}
              </div>

              <PaymentMethodSelector
                value={tipPaymentState}
                onChange={setTipPaymentState}
                walletBalanceUsd={walletBalanceUsd}
                amountUsd={tipUsd}
                savedMpesaPhone={defaultMpesaPhone}
              />

              {tipError && <p className="text-red-600 dark:text-red-400">{tipError}</p>}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTipTarget(null)}
                  className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={tipBusy}
                  className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold disabled:opacity-60 cursor-pointer inline-flex items-center gap-1.5"
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>{tipBusy ? 'Sending...' : `Send $${tipUsd} Tip`}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
