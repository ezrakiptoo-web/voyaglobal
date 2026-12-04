import { useState } from 'react';
import {
  BedDouble,
  CalendarDays,
  CheckCircle2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { GLOBAL_CITIES, HOTEL_LISTINGS, STAY_LISTINGS } from '../../data/globalData';
import type {
  BookingCategory,
  CommissionCategoryKey,
  PaymentMethodType,
} from '../../types';
import { safeParseResponseJson } from '../../utils/safeFetch';
import { calculateBookingSplit } from '../../config/commissionConfig';

interface TripInSentencePlannerProps {
  selectedCityId: string;
  languageName: string;
  walletBalanceUsd: number;
  onSelectCity: (cityId: string) => void;
  onSaveToTripPlans?: (payload: {
    cityId: string;
    destinationName: string;
    primaryIntent: string;
    intendedActions: string;
    travelDate: string;
  }) => Promise<void>;
  onConfirmBooking?: (payload: {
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
    partnerId?: string;
    partnerShareUsd?: number;
    commissionRatePct?: number;
    commissionCategory?: CommissionCategoryKey;
  }) => Promise<void>;
}

interface GeneratedSentencePlan {
  headline: string;
  destinationCityId: string;
  summary: string;
  budgetBreakdownUsd: number;
  days: Array<{
    day: number;
    title: string;
    morning: string;
    afternoon: string;
    evening: string;
    estimatedUsd: number;
  }>;
  matchedListingIds?: string[];
}

export function TripInSentencePlanner({
  selectedCityId,
  languageName,
  walletBalanceUsd,
  onSelectCity,
  onSaveToTripPlans,
  onConfirmBooking,
}: TripInSentencePlannerProps) {
  const [sentence, setSentence] = useState(
    '3 days in Nairobi focused on wildlife photography, authentic local dinners, mid-range budget under $500'
  );
  const [displayCurrency, setDisplayCurrency] = useState<'USD' | 'KES' | 'EUR' | 'GBP'>('USD');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<GeneratedSentencePlan | null>(null);
  const [bookingFeedback, setBookingFeedback] = useState<string | null>(null);
  const [bookingBusyId, setBookingBusyId] = useState<string | null>(null);

  const fxRate =
    displayCurrency === 'KES'
      ? 129
      : displayCurrency === 'EUR'
        ? 0.92
        : displayCurrency === 'GBP'
          ? 0.79
          : 1;

  const formatMoney = (usd: number) =>
    `${displayCurrency} ${(usd * fxRate).toLocaleString(undefined, {
      maximumFractionDigits: displayCurrency === 'KES' ? 0 : 2,
    })}`;

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === (plan?.destinationCityId || selectedCityId)) ||
    GLOBAL_CITIES[0];

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sentence.trim()) return;
    setLoading(true);
    setError(null);
    setBookingFeedback(null);

    const cityStays = STAY_LISTINGS.filter((s) => s.cityId === selectedCityId);
    const cityHotels = HOTEL_LISTINGS.filter((h) => h.cityId === selectedCityId);
    const catalogSummary = [
      ...cityHotels.map((h) => `${h.name} ($${h.baseNightlyUsd}/night)`),
      ...cityStays.map((s) => `${s.title} ($${s.nightlyUsd}/night)`),
    ];

    try {
      const res = await fetch('/api/ai/trip-sentence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: sentence.trim(),
          cityId: selectedCityId,
          city: activeCity.city,
          country: activeCity.country,
          currencyCode: displayCurrency,
          language: languageName,
          catalogSummary,
        }),
      });
      const parsed = await safeParseResponseJson<
        GeneratedSentencePlan & { error?: string }
      >(res);
      if (!parsed.ok || !parsed.data?.headline) {
        throw new Error(parsed.error || parsed.data?.error || 'Could not generate sentence trip plan.');
      }
      setPlan(parsed.data);
      if (
        parsed.data.destinationCityId &&
        GLOBAL_CITIES.some((c) => c.id === parsed.data!.destinationCityId)
      ) {
        onSelectCity(parsed.data.destinationCityId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate itinerary.');
    } finally {
      setLoading(false);
    }
  };

  const matchedHotelsAndStays = [
    ...HOTEL_LISTINGS.filter((h) => h.cityId === activeCity.id)
      .slice(0, 2)
      .map((h) => ({
        id: h.id,
        title: h.name,
        subtitle: `${h.neighborhood} · Hotel (${h.reviewScore}★)`,
        priceUsd: h.baseNightlyUsd,
        phone: h.phone,
      })),
    ...STAY_LISTINGS.filter((s) => s.cityId === activeCity.id)
      .slice(0, 1)
      .map((s) => ({
        id: s.id,
        title: s.title,
        subtitle: `${s.neighborhood} · ${s.subtype} (${s.rating}★)`,
        priceUsd: s.nightlyUsd,
        phone: s.phone,
      })),
  ];

  const handleOneTapBook = async (listing: (typeof matchedHotelsAndStays)[number]) => {
    if (!onConfirmBooking) return;
    setBookingBusyId(listing.id);
    setBookingFeedback(null);
    try {
      const split = calculateBookingSplit({
        grossAmountUsd: listing.priceUsd,
        bookingCategory: 'stay',
        partnerId: listing.id,
      });
      const payMethod: PaymentMethodType =
        walletBalanceUsd >= listing.priceUsd ? 'wallet' : 'card_mpesa';
      await onConfirmBooking({
        category: 'stay',
        itemTitle: listing.title,
        placeName: listing.title,
        city: activeCity.city,
        country: activeCity.country,
        placePhone: listing.phone,
        amountUsd: listing.priceUsd,
        commissionUsd: split.appCommissionUsd,
        partnerShareUsd: split.partnerShareUsd,
        commissionRatePct: split.commissionRatePct,
        commissionCategory: split.commissionCategory,
        partnerId: listing.id,
        checkInDate: new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10),
        paymentMethod: payMethod,
      });
      setBookingFeedback(
        `One-tap booked "${listing.title}" (${formatMoney(listing.priceUsd)}) under Navia Escrow Protection!`
      );
    } catch (err) {
      setBookingFeedback(
        err instanceof Error ? err.message : 'Unable to complete booking right now.'
      );
    } finally {
      setBookingBusyId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Wand2 className="w-5 h-5 text-[#EA580C]" />
          <div>
            <h2 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
              Trip-in-a-Sentence Concierge Builder
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Describe your dream trip in one sentence — get a day-by-day route matched to Navia Verified stays &amp; instant 1-tap booking.
            </p>
          </div>
        </div>

        <select
          value={displayCurrency}
          onChange={(e) =>
            setDisplayCurrency(e.target.value as 'USD' | 'KES' | 'EUR' | 'GBP')
          }
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs font-semibold"
        >
          <option value="USD">USD ($)</option>
          <option value="KES">KES (KSh)</option>
          <option value="EUR">EUR (€)</option>
          <option value="GBP">GBP (£)</option>
        </select>
      </div>

      <form onSubmit={(e) => void handleGenerate(e)} className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={sentence}
          onChange={(e) => setSentence(e.target.value)}
          placeholder="e.g. 4 days in Tokyo with family, shrines, bullet train & vegetarian ramen..."
          className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-sm"
        />
        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
        >
          <Sparkles className="w-4 h-4" />
          <span>{loading ? 'Building Plan...' : 'Plan From Sentence'}</span>
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-400/50 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-2 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {bookingFeedback && (
        <div className="rounded-xl border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/35 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{bookingFeedback}</span>
        </div>
      )}

      {plan && (
        <div className="space-y-4 pt-1">
          <div className="rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-[#0B1D3A] dark:text-white">
                {plan.headline}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {plan.summary}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right font-mono tabular-nums">
                <div className="text-[11px] text-slate-500">Est. Total</div>
                <div className="text-sm font-bold text-[#0D9488]">
                  {formatMoney(plan.budgetBreakdownUsd || 320)}
                </div>
              </div>
              {onSaveToTripPlans && (
                <button
                  type="button"
                  onClick={() =>
                    void onSaveToTripPlans({
                      cityId: activeCity.id,
                      destinationName: plan.headline,
                      primaryIntent: 'AI Sentence Plan',
                      intendedActions: plan.days.map((d) => d.title).join(' · '),
                      travelDate: new Date(Date.now() + 86400000 * 3)
                        .toISOString()
                        .slice(0, 10),
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1D3A] dark:bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>Save to Trips</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {plan.days.map((day) => (
              <div
                key={day.day}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3.5 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#0D9488]">Day {day.day}</span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {formatMoney(day.estimatedUsd || 95)}
                  </span>
                </div>
                <div className="font-bold text-[#0B1D3A] dark:text-white">{day.title}</div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  <strong>Morning:</strong> {day.morning}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  <strong>Afternoon:</strong> {day.afternoon}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  <strong>Evening:</strong> {day.evening}
                </p>
              </div>
            ))}
          </div>

          {/* 1-Tap Bookable Verified Matches */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
              <BedDouble className="w-4 h-4 text-[#0D9488]" />
              <span>Matched Navia Verified Stays in {activeCity.city} (1-Tap Booking)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {matchedHotelsAndStays.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#061021] p-3 flex flex-col justify-between gap-2.5 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#0B1D3A] dark:text-white">{item.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.subtitle}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="font-mono font-bold text-[#0D9488] tabular-nums">
                      {formatMoney(item.priceUsd)}/nt
                    </span>
                    <button
                      type="button"
                      disabled={bookingBusyId === item.id}
                      onClick={() => void handleOneTapBook(item)}
                      className="px-3 py-1.5 rounded-lg bg-[#EA580C] hover:bg-orange-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                    >
                      {bookingBusyId === item.id ? 'Booking...' : '1-Tap Book'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
