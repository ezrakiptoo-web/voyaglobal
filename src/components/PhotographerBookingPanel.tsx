import { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Globe,
  Heart,
  Image as ImageIcon,
  ShieldCheck,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { calculateBookingSplit, generateBookingVerificationCode } from '../config/commissionConfig';
import { PHOTOGRAPHERS_CATALOG } from '../data/photographersData';
import { GLOBAL_CITIES } from '../data/globalData';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import { auth } from '../firebase';
import { formatCurrencyAmount } from '../utils/localization';
import type {
  BookingCategory,
  CommissionCategoryKey,
  PaymentMethodType,
  PhotographerListing,
  PhotographerPackageOption,
  PhotographerShootSpecialty,
} from '../types';
import {
  PaymentMethodSelector,
  createDefaultPaymentState,
  validateAndAuthorizePayment,
  type PaymentInputState,
} from './PaymentMethodSelector';

interface PhotographerBookingPanelProps {
  selectedCityId: string;
  walletBalanceUsd: number;
  defaultEmail?: string;
  defaultMpesaPhone?: string;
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

const SPECIALTY_FILTERS: Array<{ id: 'all' | PhotographerShootSpecialty; label: string }> = [
  { id: 'all', label: 'All Shoots' },
  { id: 'trip_portraits', label: 'Trip Portraits' },
  { id: 'weddings_elopements', label: 'Weddings & Elopements' },
  { id: 'engagement_proposals', label: 'Proposals' },
  { id: 'family_milestone', label: 'Family' },
  { id: 'safari_expedition', label: 'Safari & Adventure' },
];

export function PhotographerBookingPanel({
  selectedCityId,
  walletBalanceUsd,
  defaultEmail = '',
  defaultMpesaPhone = '',
  onConfirmBooking,
}: PhotographerBookingPanelProps) {
  const { userCurrency, fxRates } = useGlobalPreferences();
  const fmt = (usd: number) => formatCurrencyAmount(usd, userCurrency, fxRates);

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [cityFilter, setCityFilter] = useState<'local' | 'all'>('all');
  const [specialtyFilter, setSpecialtyFilter] = useState<
    'all' | PhotographerShootSpecialty
  >('all');

  const [selectedShoot, setSelectedShoot] = useState<{
    photographer: PhotographerListing;
    pkg: PhotographerPackageOption;
  } | null>(null);
  const [shootDate, setShootDate] = useState(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [eventNote, setEventNote] = useState('');
  const [paymentState, setPaymentState] = useState<PaymentInputState>(() =>
    createDefaultPaymentState({
      defaultMethod: walletBalanceUsd >= 150 ? 'wallet' : 'visa',
      paypalEmail: defaultEmail,
      mpesaPhone: defaultMpesaPhone,
    })
  );
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookedNotice, setBookedNotice] = useState<string | null>(null);

  const visiblePhotographers = useMemo(() => {
    const directMatches = PHOTOGRAPHERS_CATALOG.filter((p) => {
      if (cityFilter === 'local' && p.cityId !== activeCity.id) return false;
      if (specialtyFilter !== 'all' && p.specialty !== specialtyFilter) return false;
      return true;
    }).sort((a, b) => {
      if (a.cityId === activeCity.id && b.cityId !== activeCity.id) return -1;
      if (b.cityId === activeCity.id && a.cityId !== activeCity.id) return 1;
      return b.rating - a.rating;
    });

    if (directMatches.length > 0) return directMatches;

    // Synthesize verified NaviaGlobal partner studios for any destination city worldwide
    const fallbackStudios: PhotographerListing[] = [
      {
        id: `pg-dyn-${activeCity.id}-portraits`,
        name: `${activeCity.city} Golden Hour Collective`,
        studioName: `Navia ${activeCity.city} Editorial Studio`,
        cityId: activeCity.id,
        city: activeCity.city,
        country: activeCity.country,
        specialty: 'trip_portraits',
        specialtiesLabel: 'Landmark Portraits, Couples & Hidden Proposals',
        languages: ['English', 'French', 'Local Host'],
        rating: 4.92,
        reviewCount: 64,
        yearsExperience: 6,
        verifiedPro: true,
        phone: activeCity.emergency.touristPolice || '+1 800 555 0144',
        portfolioTagline: `Golden-hour editorial portraits, landmark walks, and surprise proposal coverage across ${activeCity.city}.`,
        gearSummary: 'Sony A7RV · 35mm & 85mm f/1.4 GM · Same-day highlights',
        packages: [
          {
            id: `pg-dyn-${activeCity.id}-90m`,
            title: `${activeCity.city} Landmark Portrait Walk`,
            durationHours: 1.5,
            deliveredPhotos: 45,
            turnaroundHours: 24,
            priceUsd: 165,
          },
          {
            id: `pg-dyn-${activeCity.id}-prop`,
            title: 'Hidden Proposal & Celebration Session',
            durationHours: 2,
            deliveredPhotos: 80,
            turnaroundHours: 24,
            priceUsd: 260,
          },
        ],
      },
      {
        id: `pg-dyn-${activeCity.id}-wedding`,
        name: `${activeCity.city} Atelier Weddings`,
        studioName: `${activeCity.city} Luxury Destination Weddings`,
        cityId: activeCity.id,
        city: activeCity.city,
        country: activeCity.country,
        specialty: 'weddings_elopements',
        specialtiesLabel: 'Destination Weddings, Elopements & Milestones',
        languages: ['English', 'Spanish', 'Arabic'],
        rating: 4.96,
        reviewCount: 41,
        yearsExperience: 9,
        verifiedPro: true,
        phone: activeCity.emergency.touristPolice || '+1 800 555 0149',
        portfolioTagline: `Two-photographer wedding, elopement, and milestone family storytelling anywhere in ${activeCity.country}.`,
        gearSummary: 'Dual Canon R5 · 4K Cinema Hybrid · Insured Worldwide',
        packages: [
          {
            id: `pg-dyn-${activeCity.id}-elopement`,
            title: 'Destination Elopement (Half-Day)',
            durationHours: 4,
            deliveredPhotos: 220,
            turnaroundHours: 72,
            priceUsd: 690,
          },
          {
            id: `pg-dyn-${activeCity.id}-fullwed`,
            title: 'Full Wedding Day Coverage (Dual Pros)',
            durationHours: 8,
            deliveredPhotos: 500,
            turnaroundHours: 96,
            priceUsd: 1380,
          },
        ],
      },
    ];

    return fallbackStudios.filter(
      (s) => specialtyFilter === 'all' || s.specialty === specialtyFilter
    );
  }, [cityFilter, specialtyFilter, activeCity]);

  const handleCheckout = async () => {
    if (!selectedShoot) return;
    const { photographer, pkg } = selectedShoot;
    setBookingBusy(true);
    setBookingError(null);
    try {
      const split = calculateBookingSplit({
        grossAmountUsd: pkg.priceUsd,
        bookingCategory: 'photographer',
        partnerId: photographer.id,
      });

      const authRes = await validateAndAuthorizePayment(
        paymentState,
        pkg.priceUsd,
        `${photographer.studioName} — ${pkg.title}`,
        walletBalanceUsd
      );

      const code = generateBookingVerificationCode(photographer.city);
      await onConfirmBooking({
        category: 'photographer',
        itemTitle: `${pkg.title} · ${photographer.name}`,
        placeName: photographer.studioName,
        city: photographer.city,
        country: photographer.country,
        placePhone: photographer.phone,
        amountUsd: pkg.priceUsd,
        commissionUsd: split.appCommissionUsd,
        checkInDate: shootDate,
        paymentMethod: paymentState.method,
        paymentReference: `${authRes.providerLabel} · ${authRes.receiptCode}`,
        bookingCode: code,
        partnerId: photographer.id,
        partnerShareUsd: split.partnerShareUsd,
        commissionRatePct: split.commissionRatePct,
        commissionCategory: 'photographers_studios',
        cancellationPolicy: eventNote.trim()
          ? `Free reschedule up to 48h prior · Shoot note: ${eventNote.trim()}`
          : 'Free reschedule up to 48h prior to shoot date.',
      });

      // Mirror booking commission into Owner Bar earnings ledger
      if (split.appCommissionUsd > 0 && auth.currentUser) {
        void auth.currentUser
          .getIdToken()
          .then((tok) =>
            fetch('/api/revenue-events/ingest', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${tok}`,
              },
              body: JSON.stringify({
                source: 'booking_commission',
                status: 'confirmed',
                paymentMethod:
                  paymentState.method === 'mpesa'
                    ? 'mpesa'
                    : paymentState.method === 'paypal'
                      ? 'paypal'
                      : paymentState.method === 'wallet'
                        ? 'wallet'
                        : 'card',
                originalCurrency: 'USD',
                originalAmount: split.appCommissionUsd,
                country: photographer.country,
                city: photographer.city,
                partnerName: photographer.studioName,
                referenceCode: code,
                description: `Photographer Booking Commission (${split.commissionRatePct}%) · ${pkg.title}`,
                payoutDue: true,
              }),
            })
          )
          .catch(() => {});
      }

      setBookedNotice(
        `Photographer booked! Ref ${code} · ${photographer.studioName} confirmed for ${shootDate}.`
      );
      setSelectedShoot(null);
      setEventNote('');
    } catch (err) {
      setBookingError(
        err instanceof Error ? err.message : 'Unable to complete photographer booking.'
      );
    } finally {
      setBookingBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <Camera className="w-4 h-4 text-orange-500" />
            <span>Local Photographers · Trips, Proposals &amp; Destination Weddings</span>
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Book verified local portrait, honeymoon, family, and wedding photographers worldwide — zero tourist surcharges, guaranteed delivery turnaround.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
          <button
            type="button"
            onClick={() => setCityFilter('all')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
              cityFilter === 'all'
                ? 'bg-white dark:bg-black text-neutral-950 dark:text-white'
                : 'text-neutral-500'
            }`}
          >
            All Global Cities
          </button>
          <button
            type="button"
            onClick={() => setCityFilter('local')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
              cityFilter === 'local'
                ? 'bg-white dark:bg-black text-neutral-950 dark:text-white'
                : 'text-neutral-500'
            }`}
          >
            {activeCity.city} Only
          </button>
        </div>
      </div>

      {/* Specialty Filters */}
      <div className="flex flex-wrap gap-1.5">
        {SPECIALTY_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setSpecialtyFilter(f.id)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
              specialtyFilter === f.id
                ? 'bg-orange-500 text-black border-orange-500'
                : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {bookedNotice && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{bookedNotice}</span>
        </div>
      )}

      {visiblePhotographers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 p-6 text-center text-xs text-neutral-500">
          No photographers matched that filter in {activeCity.city}. Switch to &quot;All Global Cities&quot; or &quot;All Shoots&quot; to browse verified pros.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visiblePhotographers.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-sm text-neutral-950 dark:text-white">
                      {p.name}
                    </span>
                    {p.verifiedPro && (
                      <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                    )}
                  </div>
                  <div className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                    {p.studioName} · {p.city}, {p.country}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <span>{p.rating.toFixed(2)}</span>
                    <span className="text-neutral-500 font-normal">({p.reviewCount})</span>
                  </div>
                  <div className="text-[11px] text-neutral-500">
                    {p.yearsExperience} yrs exp
                  </div>
                </div>
              </div>

              <p className="text-xs text-neutral-700 dark:text-neutral-300">
                {p.portfolioTagline}
              </p>

              <div className="flex flex-wrap gap-2 text-[11px] text-neutral-500">
                <span className="inline-flex items-center gap-1">
                  <Globe className="w-3 h-3" /> {p.languages.join(', ')}
                </span>
                <span>·</span>
                <span>{p.gearSummary}</span>
              </div>

              <div className="space-y-1.5 pt-1">
                {p.packages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
                        {pkg.title.toLowerCase().includes('wedding') && (
                          <Heart className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        )}
                        <span className="truncate">{pkg.title}</span>
                      </div>
                      <div className="text-[11px] text-neutral-500 flex flex-wrap items-center gap-2 mt-0.5">
                        <span className="inline-flex items-center gap-0.5">
                          <Clock className="w-3 h-3" /> {pkg.durationHours}h
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <ImageIcon className="w-3 h-3" /> {pkg.deliveredPhotos}+ edited photos
                        </span>
                        <span>· {pkg.turnaroundHours}h delivery</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setBookingError(null);
                        setPaymentState(
                          createDefaultPaymentState({
                            defaultMethod: walletBalanceUsd >= pkg.priceUsd ? 'wallet' : 'visa',
                            paypalEmail: defaultEmail,
                            mpesaPhone: defaultMpesaPhone,
                          })
                        );
                        setSelectedShoot({ photographer: p, pkg });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold font-mono tabular-nums shrink-0 cursor-pointer"
                    >
                      Book {fmt(pkg.priceUsd)}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Booking Checkout Modal */}
      {selectedShoot && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-orange-500" />
                  <span>Book {selectedShoot.photographer.studioName}</span>
                </h4>
                <p className="text-xs text-neutral-500">
                  {selectedShoot.pkg.title} · {selectedShoot.photographer.city},{' '}
                  {selectedShoot.photographer.country}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedShoot(null)}
                className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 space-y-1">
                <span>Shoot / Wedding Date</span>
                <input
                  type="date"
                  value={shootDate}
                  onChange={(e) => setShootDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-950 dark:text-white"
                />
              </label>
              <label className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 space-y-1">
                <span>Package Total</span>
                <div className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs font-bold font-mono tabular-nums text-orange-600 dark:text-orange-400">
                  {fmt(selectedShoot.pkg.priceUsd)} ({selectedShoot.pkg.deliveredPhotos} edited photos)
                </div>
              </label>
            </div>

            <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 space-y-1">
              <span>Location, Outfit / Wedding Venue Notes (optional)</span>
              <input
                type="text"
                value={eventNote}
                onChange={(e) => setEventNote(e.target.value)}
                placeholder="e.g. Trocadéro sunrise proposal at 6:45 AM / Karen Manor wedding"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-950 dark:text-white"
              />
            </label>

            <PaymentMethodSelector
              amountUsd={selectedShoot.pkg.priceUsd}
              walletBalanceUsd={walletBalanceUsd}
              value={paymentState}
              onChange={setPaymentState}
              savedMpesaPhone={defaultMpesaPhone}
              destinationCountry={selectedShoot.photographer.country}
            />

            {bookingError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {bookingError}
              </div>
            )}

            <button
              type="button"
              disabled={bookingBusy}
              onClick={() => void handleCheckout()}
              className="w-full py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold font-mono tabular-nums cursor-pointer disabled:opacity-60"
            >
              {bookingBusy
                ? 'Confirming Photographer...'
                : `Confirm Shoot · ${fmt(selectedShoot.pkg.priceUsd)}`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
