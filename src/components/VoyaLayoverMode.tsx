import { useEffect, useMemo, useState } from 'react';
import { sanitizeHttpUrl } from '../utils/securityValidation';
import {
  AlertTriangle,
  Bell,
  BellRing,
  Clock,
  ExternalLink,
  Luggage,
  Plane,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wifi,
} from 'lucide-react';
import {
  getCountryConfig,
  PASSPORT_OPTIONS,
  resolvePassportGroup,
} from '../config/countryConfig';
import { AIRPORT_HUBS } from '../data/globalData';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import type { LayoverTimelineStep, SubscriptionTier } from '../types';
import { formatTimeInZone } from '../utils/localization';

interface VoyaLayoverModeProps {
  selectedCityId: string;
  subscriptionTier: SubscriptionTier;
  onBookAddon: (addon: {
    title: string;
    category: 'taxi' | 'stay' | 'travel_pass';
    city: string;
    priceUsd: number;
    providerName: string;
  }) => Promise<void>;
  onOpenPlans: () => void;
}

export default function VoyaLayoverMode({
  selectedCityId,
  subscriptionTier,
  onBookAddon,
  onOpenPlans,
}: VoyaLayoverModeProps) {
  const {
    destinations,
    passportCountry,
    setPassportCountry,
    timeFormat,
    formatPrice,
  } = useGlobalPreferences();

  const [airportCityId, setAirportCityId] = useState(
    AIRPORT_HUBS.some((a) => a.cityId === selectedCityId) ? selectedCityId : AIRPORT_HUBS[0]?.cityId || 'nairobi'
  );
  const [layoverHours, setLayoverHours] = useState(8);
  const [delayMinutes, setDelayMinutes] = useState(0);
  const [gateLabel, setGateLabel] = useState('Terminal 1 · Gate B14');
  const [alarmArmed, setAlarmArmed] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [bookedMsg, setBookedMsg] = useState<string | null>(null);
  const [bookingKey, setBookingKey] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const hub = useMemo(
    () => AIRPORT_HUBS.find((a) => a.cityId === airportCityId) || AIRPORT_HUBS[0],
    [airportCityId]
  );

  const dest = useMemo(
    () => destinations.find((d) => d.id === hub?.cityId),
    [destinations, hub]
  );

  const countryCfg = useMemo(
    () => getCountryConfig(dest?.countryCode || hub?.country || 'KE'),
    [dest, hub]
  );

  const passportGroup = resolvePassportGroup(passportCountry);
  const visaStatus = countryCfg.visaByPassportGroup[passportGroup] || {
    tier: 'visa_required' as const,
    stayDays: 30,
    note: 'Transit / entry visa required unless staying airside.',
  };

  // Effective usable layover time after flight delay
  const effectiveHours = Math.max(1.5, layoverHours - delayMinutes / 60);
  const isAirsideOnly = effectiveHours < 4.5 || visaStatus.tier === 'visa_required';
  const transitOneWayMins = dest?.typicalPricesUsd.airportTransfer
    ? Math.min(55, Math.max(20, Math.round(dest.typicalPricesUsd.airportTransfer * 0.9)))
    : 35;

  // Compute leave-city deadline relative to current clock + effective layover
  const departureTimeMs = nowMs + effectiveHours * 3600 * 1000;
  const latestLeaveCityMs = departureTimeMs - (120 + transitOneWayMins) * 60 * 1000;
  const minsUntilLeaveCity = Math.max(0, Math.round((latestLeaveCityMs - nowMs) / 60000));

  const timelineSteps: LayoverTimelineStep[] = useMemo(() => {
    if (isAirsideOnly) {
      return [
        {
          id: 'air-1',
          timeLabel: formatTimeInZone(nowMs + 15 * 60000, countryCfg.timezone, timeFormat),
          minuteOffset: 15,
          title: `Stay Airside · Disembark & Bag Lock (${hub?.iata})`,
          location: gateLabel,
          kind: 'luggage',
          notes:
            visaStatus.tier === 'visa_required'
              ? 'Passport requires visa to clear immigration; enjoy airside zone without border formalities.'
              : 'Short window (<4.5h effective) — staying airside protects your connection.',
        },
        {
          id: 'air-2',
          timeLabel: formatTimeInZone(nowMs + 45 * 60000, countryCfg.timezone, timeFormat),
          minuteOffset: 45,
          title: 'Airport Lounge Shower, Wi-Fi & Hot Meal',
          location: `${hub?.airportName} International Concourse`,
          kind: 'dining',
          notes: `High-speed Wi-Fi, power (${countryCfg.plugTypes[0]}), and quiet rest pods.`,
          bookablePartnerTitle: `${hub?.iata} Express Lounge & Shower Pass`,
          estimatedCostUsd: 38,
        },
        {
          id: 'air-3',
          timeLabel: formatTimeInZone(departureTimeMs - 55 * 60000, countryCfg.timezone, timeFormat),
          minuteOffset: Math.round(effectiveHours * 60 - 55),
          title: `Boarding Gate Check (${gateLabel})`,
          location: gateLabel,
          kind: 'security_return',
          notes: 'Gates typically close 20–25 minutes prior to departure.',
        },
      ];
    }

    const firstTopPlace = dest?.topPlaces[0]?.name || `${hub?.city} Old Quarter`;
    const localDish = dest?.localFood[0]?.dish || `${hub?.city} Local Kitchen`;

    return [
      {
        id: 'city-1',
        timeLabel: formatTimeInZone(nowMs + 35 * 60000, countryCfg.timezone, timeFormat),
        minuteOffset: 35,
        title: `Clear Immigration & Drop Carry-On at ${hub?.iata} Left Luggage`,
        location: `${hub?.airportName} Arrivals Hall`,
        kind: 'luggage',
        notes: 'Keep boarding pass & passport accessible for re-entry.',
        bookablePartnerTitle: `${hub?.iata} Smart Bag Locker (6h)`,
        estimatedCostUsd: 14,
      },
      {
        id: 'city-2',
        timeLabel: formatTimeInZone(nowMs + (45 + transitOneWayMins) * 60000, countryCfg.timezone, timeFormat),
        minuteOffset: 45 + transitOneWayMins,
        title: `Express Transfer into ${hub?.city} (~${transitOneWayMins}m)`,
        location: `${hub?.city} Center`,
        kind: 'transit',
        notes: 'Use Navia Verified fixed-fare airport taxi or express rail link.',
        bookablePartnerTitle: `${hub?.iata} Fixed-Rate Roundtrip Express Transfer`,
        estimatedCostUsd: dest?.typicalPricesUsd.airportTransfer || 38,
      },
      {
        id: 'city-3',
        timeLabel: formatTimeInZone(nowMs + (95 + transitOneWayMins) * 60000, countryCfg.timezone, timeFormat),
        minuteOffset: 95 + transitOneWayMins,
        title: `Explore ${firstTopPlace} & Taste ${localDish}`,
        location: firstTopPlace,
        kind: 'explore',
        notes: `Local currency: ${countryCfg.currencyCode}. Tap water note: ${countryCfg.tapWaterNote}`,
      },
      {
        id: 'city-4',
        timeLabel: formatTimeInZone(latestLeaveCityMs, countryCfg.timezone, timeFormat),
        minuteOffset: Math.max(60, Math.round((latestLeaveCityMs - nowMs) / 60000)),
        title: 'HARD DEADLINE: Leave City for Airport',
        location: `${hub?.city} Pickup Point → ${hub?.iata}`,
        kind: 'security_return',
        notes: `Built-in ${transitOneWayMins}m transfer + 120m international security/gate buffer.`,
      },
    ];
  }, [
    countryCfg,
    departureTimeMs,
    dest,
    effectiveHours,
    gateLabel,
    hub,
    isAirsideOnly,
    latestLeaveCityMs,
    nowMs,
    timeFormat,
    transitOneWayMins,
    visaStatus.tier,
  ]);

  const handleToggleAlarm = () => {
    const next = !alarmArmed;
    setAlarmArmed(next);
    if (next && typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      void Notification.requestPermission();
    }
  };

  const guaranteeLabel =
    subscriptionTier === 'vip'
      ? 'VIP Layover Guarantee Active ($1,200 Rebook Protection)'
      : subscriptionTier === 'plus'
        ? 'Explorer Plus Layover Guarantee ($350 Protection)'
        : 'Free Tier Basic Plan (Upgrade for Live Flight Rebooking Guarantee)';

  const handleQuickBook = async (
    key: string,
    title: string,
    category: 'taxi' | 'stay' | 'travel_pass',
    priceUsd: number
  ) => {
    setBookingKey(key);
    setBookedMsg(null);
    try {
      await onBookAddon({
        title,
        category,
        city: hub?.city || 'Global',
        priceUsd,
        providerName: `${hub?.iata || 'VOY'} Verified Airport Partner`,
      });
      setBookedMsg(`Booked & escrowed: ${title}`);
    } finally {
      setBookingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-sky-950 text-white p-6 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-sky-300">
              <Clock className="w-4 h-4" /> Navia Layover Mode · Worldwide Airport Planner (2–24h)
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
              {hub?.iata} · {hub?.city} Transit Command
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Local airport time:{' '}
              <strong className="font-mono tabular-nums text-white">
                {formatTimeInZone(nowMs, countryCfg.timezone, timeFormat)}
              </strong>{' '}
              ({countryCfg.timezone}) · Smart connection buffer & passport exit rules
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${
                subscriptionTier === 'free'
                  ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                  : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 inline mr-1.5" />
              {guaranteeLabel}
            </div>
            {subscriptionTier === 'free' && (
              <button
                type="button"
                onClick={onOpenPlans}
                className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold"
              >
                Unlock Guarantee
              </button>
            )}
          </div>
        </div>

        {/* Interactive Controls */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white/10 border border-white/15 rounded-2xl p-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-300 mb-1">
              Layover Airport
            </label>
            <select
              value={airportCityId}
              onChange={(e) => setAirportCityId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/20 text-xs font-bold text-white"
            >
              {AIRPORT_HUBS.map((a) => (
                <option key={`${a.cityId}-${a.iata}`} value={a.cityId}>
                  {a.iata} — {a.city}, {a.country}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-300 mb-1">
              Layover Duration ({layoverHours}h total)
            </label>
            <input
              type="range"
              min={2}
              max={24}
              step={0.5}
              value={layoverHours}
              onChange={(e) => setLayoverHours(Number(e.target.value))}
              className="w-full accent-emerald-400 mt-1.5"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-300 mb-1">
              Passport Country
            </label>
            <select
              value={passportCountry}
              onChange={(e) => setPassportCountry(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/20 text-xs font-bold text-white"
            >
              {PASSPORT_OPTIONS.map((p) => (
                <option key={p.code} value={p.code}>{p.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wide text-slate-300 mb-1">
              Incoming Delay / Gate Replan
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDelayMinutes((d) => (d === 0 ? 150 : 0))}
                className={`flex-1 px-2.5 py-2 rounded-xl text-xs font-bold transition ${
                  delayMinutes > 0
                    ? 'bg-rose-500 text-white'
                    : 'bg-white/15 text-slate-100 hover:bg-white/25'
                }`}
              >
                <RefreshCw className="w-3 h-3 inline mr-1" />
                {delayMinutes > 0 ? `+${delayMinutes}m Delay Active` : 'Simulate Delay'}
              </button>
              <button
                type="button"
                onClick={() => setGateLabel((g) => (g.includes('B14') ? 'Terminal 2 · Gate E08' : 'Terminal 1 · Gate B14'))}
                className="px-2.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold text-slate-100"
              >
                Gate
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Countdown + Mode Status Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div
          className={`lg:col-span-2 rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isAirsideOnly
              ? 'bg-amber-50 border-amber-200 text-amber-950'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <div>
            <div className="text-xs font-bold uppercase tracking-wider">
              {isAirsideOnly
                ? 'Airside Stay-In-Airport Plan Recommended'
                : 'City Excursion Cleared · Leave-City Countdown Active'}
            </div>
            <div className="text-2xl font-extrabold font-mono tabular-nums mt-1">
              {Math.floor(minsUntilLeaveCity / 60)}h {String(minsUntilLeaveCity % 60).padStart(2, '0')}m
              <span className="text-sm font-sans font-semibold ml-2">
                until latest airport return cutoff ({formatTimeInZone(latestLeaveCityMs, countryCfg.timezone, timeFormat)})
              </span>
            </div>
            <p className="text-xs mt-1 opacity-85">
              Effective window: <strong>{effectiveHours.toFixed(1)}h</strong> · {gateLabel} · Transit time: {transitOneWayMins}m each way
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleAlarm}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 shrink-0 transition ${
              alarmArmed
                ? 'bg-slate-900 text-emerald-300'
                : 'bg-white border border-slate-300 text-slate-900 hover:bg-slate-100'
            }`}
          >
            {alarmArmed ? <BellRing className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
            {alarmArmed ? 'Back-at-Airport Alarm Armed' : 'Set Back-at-Airport Alarm'}
          </button>
        </div>

        {/* Passport Transit Check Card */}
        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-xs space-y-1.5">
          <div className="font-bold text-sky-950 flex items-center justify-between gap-2">
            <span>Transit Visa Status ({passportCountry})</span>
            <a
              href={sanitizeHttpUrl(countryCfg.officialVisaSourceUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-700 font-bold hover:underline inline-flex items-center gap-1"
            >
              Official Check <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="font-extrabold text-sm text-sky-900 uppercase">
            {visaStatus.tier.replace(/_/g, ' ')}
          </div>
          <p className="text-sky-900">{visaStatus.note}</p>
          <p className="text-[11px] text-slate-600 flex items-start gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            Guidance only — confirm transit exit rules with your airline before leaving airside.
          </p>
        </div>
      </div>

      {/* Main Layover Grid: Timeline + Airport Services & Add-ons */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Plane className="w-4 h-4 text-emerald-600" /> Timed Step-by-Step Layover Schedule
          </h2>

          <div className="space-y-3">
            {timelineSteps.map((step, idx) => (
              <div key={step.id} className="rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="px-2.5 py-1.5 rounded-xl bg-slate-900 text-white font-mono tabular-nums text-xs font-bold shrink-0">
                    {step.timeLabel}
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {idx + 1}. {step.title}
                    </div>
                    <div className="text-xs text-slate-500 font-semibold">{step.location}</div>
                    <p className="text-xs text-slate-600 mt-1">{step.notes}</p>
                  </div>
                </div>

                {step.bookablePartnerTitle && step.estimatedCostUsd && (
                  <button
                    type="button"
                    disabled={bookingKey === step.id}
                    onClick={() =>
                      handleQuickBook(
                        step.id,
                        step.bookablePartnerTitle!,
                        step.kind === 'transit' ? 'taxi' : 'travel_pass',
                        step.estimatedCostUsd!
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap"
                  >
                    {bookingKey === step.id
                      ? 'Booking...'
                      : `Book · ${formatPrice(step.estimatedCostUsd, countryCfg.countryCode).primary}`}
                  </button>
                )}
              </div>
            ))}
          </div>

          {bookedMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-bold text-emerald-900">
              {bookedMsg}
            </div>
          )}
        </div>

        {/* Right Column: Luggage, Lounges, Day Rooms, eSIM & ATM Tips */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Luggage className="w-4 h-4 text-sky-600" /> {hub?.iata} Layover Essentials & Bookable Passes
            </h3>

            <div className="space-y-2.5 text-xs">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">24h Luggage Lockers & Porters</div>
                  <div className="text-slate-600">Arrivals Hall Concierge · Passport scan required</div>
                </div>
                <button
                  type="button"
                  disabled={bookingKey === 'addon-luggage'}
                  onClick={() =>
                    handleQuickBook('addon-luggage', `${hub?.iata} Left-Luggage Locker`, 'travel_pass', 14)
                  }
                  className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold"
                >
                  {formatPrice(14, countryCfg.countryCode).primary}
                </button>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">Transit Micro-Hotel Day Room (6h)</div>
                  <div className="text-slate-600">Quiet sleep pod & private shower near gates</div>
                </div>
                <button
                  type="button"
                  disabled={bookingKey === 'addon-dayroom'}
                  onClick={() =>
                    handleQuickBook('addon-dayroom', `${hub?.iata} Transit Day Room (6h)`, 'stay', 85)
                  }
                  className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold"
                >
                  {formatPrice(85, countryCfg.countryCode).primary}
                </button>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-slate-900">Express Airport Shuttle Roundtrip</div>
                  <div className="text-slate-600">Guaranteed return pickup synced to your gate cutoff</div>
                </div>
                <button
                  type="button"
                  disabled={bookingKey === 'addon-taxi'}
                  onClick={() =>
                    handleQuickBook(
                      'addon-taxi',
                      `${hub?.iata} Express Layover Transfer`,
                      'taxi',
                      dest?.typicalPricesUsd.airportTransfer || 38
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold"
                >
                  {formatPrice(dest?.typicalPricesUsd.airportTransfer || 38, countryCfg.countryCode).primary}
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm text-xs space-y-2.5">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Wifi className="w-4 h-4 text-emerald-600" /> Local Money, eSIM & Safety Tips
            </h3>
            <p className="text-slate-600">
              <strong className="text-slate-900">ATM & Currency:</strong> Local currency is{' '}
              <strong>{countryCfg.currencyCode}</strong>. Use major bank-branded ATMs inside arrivals to avoid dynamic currency conversion markups.
            </p>
            <p className="text-slate-600">
              <strong className="text-slate-900">eSIM & Power:</strong> Activate a 24h Field Kit eSIM before landing; pack a <strong>{countryCfg.plugTypes[0]}</strong> adapter.
            </p>
            <p className="text-slate-600">
              <strong className="text-slate-900">Return Buffer Alert:</strong> {countryCfg.emergency.safetyNote}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
