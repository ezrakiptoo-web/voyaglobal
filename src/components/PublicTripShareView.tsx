import { useCallback, useEffect, useState } from 'react';
import { sanitizeHttpUrl, sanitizeTelHref } from '../utils/securityValidation';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { safeParseResponseJson } from '../utils/safeFetch';

export interface PublicTripSharePayload {
  token: string;
  active: boolean;
  precision?: 'exact' | 'approximate';
  travelerName: string;
  cityId: string;
  city: string;
  country: string;
  coords: { lat: number; lng: number };
  routeDestination: string;
  activeBookingSummary?: string;
  safetyCheckInStatus: 'active' | 'pending_reply' | 'escalated' | 'ok';
  checkInDeadlineMs?: number;
  escalatedAtMs?: number;
  escalationReason?: string;
  trustedContactName?: string;
  emergency: {
    police: string;
    ambulance: string;
    touristPolice: string;
    embassySupport: string;
  };
  createdAtMs: number;
  updatedAtMs: number;
  expiresAtMs: number;
}

interface PublicTripShareViewProps {
  token: string;
  onExitToMainApp: () => void;
}

export function PublicTripShareView({
  token,
  onExitToMainApp,
}: PublicTripShareViewProps) {
  const [trip, setTrip] = useState<PublicTripSharePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number>(Date.now());

  const fetchShare = useCallback(async () => {
    try {
      const res = await fetch(`/api/trip-share/${encodeURIComponent(token)}`, {
        cache: 'no-store',
      });
      const parsed = await safeParseResponseJson<
        PublicTripSharePayload & { error?: string }
      >(res);
      if (!parsed.ok || !parsed.data) {
        throw new Error(
          parsed.error || parsed.data?.error || 'This live trip share link has expired or been revoked.'
        );
      }
      setTrip(parsed.data);
      setError(null);
      setLastSyncedAt(Date.now());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load this live trip share link.'
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void fetchShare();
    const id = window.setInterval(() => {
      void fetchShare();
    }, 6000);
    return () => window.clearInterval(id);
  }, [fetchShare]);

  const mapsLink = trip
    ? `https://www.google.com/maps/search/?api=1&query=${trip.coords.lat},${trip.coords.lng}`
    : '#';

  return (
    <div className="min-h-screen bg-neutral-50 dark:bg-[#05080f] text-neutral-950 dark:text-neutral-100 flex flex-col">
      <header className="border-b border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-black/90 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <div className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                NaviaGlobal Live Trip Feed
              </div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                Browser View · No App Install or Sign-In Required
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchShare()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onExitToMainApp}
              className="px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 text-white text-xs font-semibold cursor-pointer"
            >
              Open Full App
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6 space-y-5">
        {loading ? (
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-8 text-center text-sm text-neutral-500">
            Connecting to encrypted live trip beacon...
          </div>
        ) : error || !trip ? (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-6 space-y-3 text-center">
            <ShieldAlert className="w-8 h-8 text-rose-600 mx-auto" />
            <h1 className="font-display text-lg font-bold text-rose-950 dark:text-rose-200">
              Live Trip Link Unavailable
            </h1>
            <p className="text-xs text-rose-800 dark:text-rose-300">
              {error || 'This link may have expired or been turned off by the traveler.'}
            </p>
            <button
              type="button"
              onClick={onExitToMainApp}
              className="px-4 py-2 rounded-lg bg-neutral-950 dark:bg-orange-600 text-white text-xs font-semibold cursor-pointer"
            >
              Return to NaviaGlobal
            </button>
          </div>
        ) : (
          <>
            {trip.safetyCheckInStatus === 'escalated' && (
              <div className="rounded-2xl border-2 border-red-600 bg-red-600 text-white p-5 space-y-2 shadow-lg">
                <div className="flex items-center gap-2 font-display text-base font-bold">
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                  <span>SAFETY CHECK-IN ALERT — NO REPLY FROM {trip.travelerName.toUpperCase()}</span>
                </div>
                <p className="text-xs text-red-50 leading-relaxed">
                  {trip.travelerName} did not respond to a scheduled late-ride / route Safety Check-In prompt.
                  {trip.escalatedAtMs
                    ? ` Triggered at ${new Date(trip.escalatedAtMs).toLocaleTimeString()}.`
                    : ''}{' '}
                  Please call them directly or contact the local authorities listed below with their last GPS fix.
                </p>
              </div>
            )}

            {trip.safetyCheckInStatus === 'pending_reply' && (
              <div className="rounded-2xl border border-amber-500/50 bg-amber-50 dark:bg-amber-950/35 p-4 flex items-start gap-3">
                <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950 dark:text-amber-200">
                  <strong>Awaiting Traveler Check-In Reply:</strong> {trip.travelerName} has an active &ldquo;Are you okay?&rdquo; check-in prompt on screen.
                </div>
              </div>
            )}

            {(trip.safetyCheckInStatus === 'ok' || trip.safetyCheckInStatus === 'active') && (
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div>
                    <div className="font-bold">
                      {trip.safetyCheckInStatus === 'ok'
                        ? `${trip.travelerName} Confirmed Safe`
                        : `Live Route Beacon Active for ${trip.travelerName}`}
                    </div>
                    <div className="text-[11px] opacity-85">
                      Last GPS heartbeat: {new Date(trip.updatedAtMs).toLocaleTimeString()} · Synced{' '}
                      {new Date(lastSyncedAt).toLocaleTimeString()}
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300 shrink-0">
                  Live Read-Only
                </span>
              </div>
            )}

            <section className="rounded-2xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-orange-600 dark:text-orange-400">
                    Current Hub · {trip.city}, {trip.country}
                  </div>
                  <h1 className="font-display text-xl font-bold text-neutral-950 dark:text-white mt-0.5">
                    {trip.travelerName}&rsquo;s Live Trip Status
                  </h1>
                  {trip.trustedContactName && (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                      Shared securely for: {trip.trustedContactName}
                    </p>
                  )}
                </div>
                <a
                  href={sanitizeHttpUrl(mapsLink)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold shrink-0"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Open Pin on Google Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-1">
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-orange-500" />
                    <span>
                      {trip.precision === 'approximate'
                        ? 'Approximate Area (~1 km radius)'
                        : 'Exact Live GPS Coordinates'}
                    </span>
                  </div>
                  <div className="font-mono text-sm font-bold text-neutral-950 dark:text-white tabular-nums">
                    {trip.coords.lat.toFixed(trip.precision === 'approximate' ? 2 : 6)},{' '}
                    {trip.coords.lng.toFixed(trip.precision === 'approximate' ? 2 : 6)}
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Expires {new Date(trip.expiresAtMs).toLocaleString()}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-1">
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Planned Route / Destination
                  </div>
                  <div className="text-sm font-bold text-neutral-950 dark:text-white">
                    {trip.routeDestination || `${trip.city} Safe Route`}
                  </div>
                  {trip.activeBookingSummary && (
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                      Verified Trip Booking: {trip.activeBookingSummary}
                    </div>
                  )}
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-3">
              <div className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                Local Emergency Directory ({trip.city}, {trip.country})
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Direct emergency numbers for the traveler&rsquo;s current region if immediate local assistance is needed.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <a
                  href={sanitizeTelHref(trip.emergency.police)}
                  className="p-3 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 hover:border-red-500"
                >
                  <div className="text-[11px] text-red-700 dark:text-red-300">Police</div>
                  <div className="font-mono font-bold text-red-900 dark:text-white flex items-center gap-1 mt-0.5">
                    <Phone className="w-3 h-3" />
                    <span>{trip.emergency.police}</span>
                  </div>
                </a>
                <a
                  href={sanitizeTelHref(trip.emergency.ambulance)}
                  className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black hover:border-orange-500"
                >
                  <div className="text-[11px] text-neutral-500">Ambulance</div>
                  <div className="font-mono font-bold text-neutral-950 dark:text-white flex items-center gap-1 mt-0.5">
                    <Phone className="w-3 h-3 text-orange-500" />
                    <span>{trip.emergency.ambulance}</span>
                  </div>
                </a>
                <a
                  href={sanitizeTelHref(trip.emergency.touristPolice)}
                  className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black hover:border-orange-500"
                >
                  <div className="text-[11px] text-neutral-500">Tourist Police</div>
                  <div className="font-mono font-bold text-neutral-950 dark:text-white flex items-center gap-1 mt-0.5">
                    <Phone className="w-3 h-3 text-orange-500" />
                    <span>{trip.emergency.touristPolice}</span>
                  </div>
                </a>
                <a
                  href={sanitizeTelHref(trip.emergency.embassySupport)}
                  className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black hover:border-orange-500"
                >
                  <div className="text-[11px] text-neutral-500">Embassy Desk</div>
                  <div className="font-mono font-bold text-neutral-950 dark:text-white flex items-center gap-1 mt-0.5">
                    <Phone className="w-3 h-3 text-orange-500" />
                    <span>{trip.emergency.embassySupport}</span>
                  </div>
                </a>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
