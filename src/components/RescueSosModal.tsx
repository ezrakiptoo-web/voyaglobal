import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Baby,
  BellRing,
  Copy,
  Hospital,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  PhoneCall,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import { BEST_MONTH_AND_CITY_INTEL } from '../data/verifiedNetworkData';

import type { ActiveSafetyCheckInSession } from './SafetyCheckInManager';
import { auth } from '../firebase';
import { safeParseResponseJson } from '../utils/safeFetch';
import type { TravelDocumentRecord } from '../types';
import { loadVaultSecuritySettings } from '../modules/travelVault/vaultCryptoService';
import {
  sanitizeHttpUrl,
  sanitizeMailtoHref,
  sanitizeSmsHref,
  sanitizeTelHref,
} from '../utils/securityValidation';

interface RescueSosModalProps {
  open: boolean;
  onClose: () => void;
  selectedCityId: string;
  userId?: string;
  travelDocuments?: TravelDocumentRecord[];
  travelerName?: string;
  activeBookingSummary?: string;
  activeShareUrl?: string | null;
  activeShareToken?: string | null;
  safetySession?: ActiveSafetyCheckInSession | null;
  onShareLinkCreated?: (token: string, url: string) => void;
  onShareLinkRevoked?: () => void;
  onStartSafetyCheckIn?: (opts: {
    reasonLabel: string;
    cityId: string;
    delayMinutes: number;
    replyWindowSec?: number;
    immediatePrompt?: boolean;
  }) => void;
  onConfirmSafeCheckIn?: () => Promise<void>;
}

export function RescueSosModal({
  open,
  onClose,
  selectedCityId,
  userId = '',
  travelDocuments = [],
  travelerName = 'NaviaGlobal Traveler',
  activeBookingSummary = '',
  activeShareUrl = null,
  activeShareToken = null,
  safetySession = null,
  onShareLinkCreated,
  onShareLinkRevoked,
  onStartSafetyCheckIn,
  onConfirmSafeCheckIn,
}: RescueSosModalProps) {
  const [countryCityId, setCountryCityId] = useState(selectedCityId);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locError, setLocError] = useState<string | null>(null);
  const [liveSharing, setLiveSharing] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareRecipient, setShareRecipient] = useState(() => {
    if (typeof window === 'undefined') return 'Family / Emergency Contact';
    const legacy = localStorage.getItem('vg_sos_contact_name');
    if (legacy) {
      sessionStorage.setItem('vg_sos_contact_name', legacy);
      localStorage.removeItem('vg_sos_contact_name');
    }
    return sessionStorage.getItem('vg_sos_contact_name') || 'Family / Emergency Contact';
  });
  const [trustedPhone, setTrustedPhone] = useState(() => {
    if (typeof window === 'undefined') return '';
    const legacy = localStorage.getItem('vg_sos_contact_phone');
    if (legacy) {
      sessionStorage.setItem('vg_sos_contact_phone', legacy);
      localStorage.removeItem('vg_sos_contact_phone');
    }
    return sessionStorage.getItem('vg_sos_contact_phone') || '';
  });
  const [trustedEmail, setTrustedEmail] = useState(() => {
    if (typeof window === 'undefined') return '';
    const legacy = localStorage.getItem('vg_sos_contact_email');
    if (legacy) {
      sessionStorage.setItem('vg_sos_contact_email', legacy);
      localStorage.removeItem('vg_sos_contact_email');
    }
    return sessionStorage.getItem('vg_sos_contact_email') || '';
  });
  const [quickSosChannel, setQuickSosChannel] = useState<'auto' | 'sms' | 'email'>('auto');
  const [quickSosBusy, setQuickSosBusy] = useState(false);
  const [quickSosResult, setQuickSosResult] = useState<{
    timestampLabel: string;
    coordsLabel: string;
    smsHref: string;
    emailHref: string;
    summary: string;
  } | null>(null);
  const [routeDestination, setRouteDestination] = useState('');
  const [copied, setCopied] = useState(false);
  const [sharedStatus, setSharedStatus] = useState<string | null>(null);
  const [sosTab, setSosTab] = useState<'emergency' | 'safety'>('emergency');

  // Group Tracker & Separation Alert state
  const [groupCompanions, setGroupCompanions] = useState<
    Array<{ id: string; name: string; distanceMeters: number }>
  >([
    { id: 'comp-1', name: 'Travel Companion 1', distanceMeters: 18 },
    { id: 'comp-2', name: 'Child / Teen Wristband', distanceMeters: 12 },
  ]);
  const [newCompanionName, setNewCompanionName] = useState('');
  const [separationLimitMeters, setSeparationLimitMeters] = useState(120);

  // Kids Mode & Lost-Child Alert
  const [childProfileNote, setChildProfileNote] = useState(
    'Age 8, bright orange cap, blue backpack'
  );
  const [lostChildBroadcast, setLostChildBroadcast] = useState<string | null>(null);

  // Solo & Women Safe Walk Timer & Deterrent Call
  const [safeWalkMinutes, setSafeWalkMinutes] = useState<number | null>(null);
  const [deterrentCallActive, setDeterrentCallActive] = useState(false);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('vg_sos_contact_name');
      localStorage.removeItem('vg_sos_contact_phone');
      localStorage.removeItem('vg_sos_contact_email');
      sessionStorage.setItem('vg_sos_contact_name', shareRecipient);
      sessionStorage.setItem('vg_sos_contact_phone', trustedPhone);
      sessionStorage.setItem('vg_sos_contact_email', trustedEmail);
    }
  }, [shareRecipient, trustedPhone, trustedEmail]);

  useEffect(() => {
    setCountryCityId(selectedCityId);
  }, [selectedCityId]);

  useEffect(() => {
    if (!open || !liveSharing) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }
    if (!navigator.geolocation) {
      setLocError('Live GPS unavailable in this browser.');
      setLiveSharing(false);
      return;
    }
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setLocError(null);
      },
      () => {
        setLocError('Location permission denied. Using selected city hub coordinates as fallback.');
      },
      { enableHighAccuracy: true, maximumAge: 10000 }
    );
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [open, liveSharing]);

  if (!open) return null;

  const activeHub =
    GLOBAL_CITIES.find((c) => c.id === countryCityId) ||
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) ||
    GLOBAL_CITIES[0];

  const em = activeHub.emergency;
  const cityIntel =
    BEST_MONTH_AND_CITY_INTEL[activeHub.id] || BEST_MONTH_AND_CITY_INTEL['nairobi'];
  const effectiveCoords = coords || activeHub.center;
  const coordsString = `${effectiveCoords.lat.toFixed(6)}, ${effectiveCoords.lng.toFixed(6)}`;
  const mapsUrl = `https://maps.google.com/?q=${effectiveCoords.lat},${effectiveCoords.lng}`;
  const routeNote = routeDestination.trim() || `${activeHub.city} Stay / Safe Route`;

  const liveRouteMessage = `SOS / Live Location Ping (${activeHub.city}, ${em.country}) for ${shareRecipient}${
    trustedPhone.trim() ? ` (${trustedPhone.trim()})` : ''
  }:\nCurrent GPS: ${coordsString}\nMap Link: ${mapsUrl}${
    activeShareUrl ? `\nLive Browser Trip Feed (No App Required): ${activeShareUrl}` : ''
  }\nPlanned Destination: ${routeNote}\nLocal Police: ${em.police} | Ambulance: ${em.ambulance}`;
  const separatedMembers = groupCompanions.filter(
    (c) => c.distanceMeters > separationLimitMeters
  );
  const whatsappDeskUrl = `https://wa.me/254745184148?text=${encodeURIComponent(
    `24/7 NaviaGlobal Emergency Support (${activeHub.city}): ${liveRouteMessage}`
  )}`;

  const handleCreateOrCopyLiveShareLink = async () => {
    setShareBusy(true);
    setSharedStatus(null);
    try {
      let urlToShare = activeShareUrl;
      if (!urlToShare) {
        const token = await auth.currentUser?.getIdToken();
        if (!token) {
          throw new Error('Sign in required to create an encrypted live trip link.');
        }
        const res = await fetch('/api/trip-share', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            travelerName,
            cityId: activeHub.id,
            city: activeHub.city,
            country: em.country,
            coords: effectiveCoords,
            routeDestination: routeNote,
            activeBookingSummary,
            trustedContactName: shareRecipient,
            safetyCheckInStatus: safetySession?.state === 'escalated' ? 'escalated' : 'active',
            emergency: {
              police: em.police,
              ambulance: em.ambulance,
              touristPolice: em.touristPolice,
              embassySupport: em.embassySupport,
            },
          }),
        });
        const parsed = await safeParseResponseJson<{
          token?: string;
          shareUrl?: string;
          error?: string;
        }>(res);
        if (!parsed.ok || !parsed.data?.token || !parsed.data?.shareUrl) {
          throw new Error(
            parsed.error || parsed.data?.error || 'Could not generate live trip share link.'
          );
        }
        urlToShare = parsed.data.shareUrl;
        setLiveSharing(true);
        onShareLinkCreated?.(parsed.data.token, parsed.data.shareUrl);
      }

      if (urlToShare && typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(urlToShare);
      }
      setSharedStatus(
        'Secure Live Trip Share Link created & copied — family can open it in any browser without installing the app.'
      );
    } catch (err) {
      setSharedStatus(
        err instanceof Error ? err.message : 'Unable to create live trip share link.'
      );
    } finally {
      setShareBusy(false);
    }
  };

  const handleRevokeShareLink = async () => {
    if (!activeShareToken) return;
    setShareBusy(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (idToken) {
        await fetch(`/api/trip-share/${encodeURIComponent(activeShareToken)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ active: false }),
        });
      }
      setLiveSharing(false);
      onShareLinkRevoked?.();
      setSharedStatus('Live Trip Share Link turned off and expired.');
    } finally {
      setShareBusy(false);
    }
  };

  const handleGetGps = () => {
    setLocError(null);
    if (!navigator.geolocation) {
      setLocError('GPS unavailable in this browser. Using hub reference point.');
      setCoords(activeHub.center);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
      },
      () => {
        setLocError('Location access denied — using city center reference coordinates.');
        setCoords(activeHub.center);
      }
    );
  };

  const handleCopyPing = async () => {
    try {
      await navigator.clipboard.writeText(liveRouteMessage);
      setCopied(true);
      setSharedStatus('Live route & GPS beacon copied — paste into WhatsApp, SMS, or email.');
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setSharedStatus('Unable to access clipboard.');
    }
  };

  const handleSharePing = async () => {
    setSharedStatus(null);
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `Live Location Ping · ${activeHub.city}`,
          text: liveRouteMessage,
          url: mapsUrl,
        });
        setSharedStatus('Live route shared cleanly.');
        return;
      } catch {
        // Fall through to clipboard copy if user dismissed native share
      }
    }
    await handleCopyPing();
  };

  const triggerSchemeAnchor = (href: string) => {
    if (typeof document === 'undefined' || !href) return;
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  };

  const handleQuickSos = async (requestedChannel?: 'auto' | 'sms' | 'email') => {
    setQuickSosBusy(true);
    setLocError(null);
    setSharedStatus(null);
    const channel = requestedChannel || quickSosChannel;

    const resolveLatestCoords = (): Promise<{ lat: number; lng: number }> =>
      new Promise((resolve) => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
          resolve(effectiveCoords);
          return;
        }
        let settled = false;
        const timer = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve(effectiveCoords);
          }
        }, 2800);
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            const live = {
              lat: Number(pos.coords.latitude.toFixed(6)),
              lng: Number(pos.coords.longitude.toFixed(6)),
            };
            setCoords(live);
            resolve(live);
          },
          () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            resolve(effectiveCoords);
          },
          { enableHighAccuracy: true, maximumAge: 10000, timeout: 2500 }
        );
      });

    try {
      const latestCoords = await resolveLatestCoords();
      const coordText = `${latestCoords.lat.toFixed(6)}, ${latestCoords.lng.toFixed(6)}`;
      const mapHref = `https://maps.google.com/?q=${latestCoords.lat},${latestCoords.lng}`;
      const smsRecipient = trustedPhone.replace(/[^\d+]/g, '');
      const emailRecipient = trustedEmail.trim();

      const sosSubject = `URGENT QUICK SOS: ${travelerName} (${activeHub.city}, ${em.country})`;
      const sosBody = [
        `URGENT QUICK SOS ALERT from ${travelerName}`,
        `Recipient: ${shareRecipient || 'Emergency Contact'}`,
        `City / Country: ${activeHub.city}, ${em.country}`,
        `Last Known GPS Coordinates: ${coordText}`,
        `Google Maps Pin: ${mapHref}`,
        activeShareUrl ? `Live Trip Feed: ${activeShareUrl}` : '',
        activeBookingSummary ? `Active Booking: ${activeBookingSummary}` : '',
        `Destination / Note: ${routeNote}`,
        `Local Police: ${em.police} | Ambulance: ${em.ambulance} | Embassy: ${em.embassySupport}`,
      ]
        .filter(Boolean)
        .join('\n');

      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(sosBody);
        }
      } catch {
        // Non-blocking clipboard backup
      }

      onStartSafetyCheckIn?.({
        reasonLabel: `Quick SOS Triggered (${activeHub.city})`,
        cityId: activeHub.id,
        delayMinutes: 0,
        replyWindowSec: 60,
      });

      const smsHref = smsRecipient
        ? `sms:${smsRecipient}?body=${encodeURIComponent(sosBody)}`
        : `sms:?body=${encodeURIComponent(sosBody)}`;
      const emailHref = `mailto:${encodeURIComponent(emailRecipient)}?subject=${encodeURIComponent(
        sosSubject
      )}&body=${encodeURIComponent(sosBody)}`;

      const chosenChannel =
        channel === 'auto'
          ? smsRecipient
            ? 'sms'
            : 'email'
          : channel;

      if (chosenChannel === 'sms') {
        triggerSchemeAnchor(smsHref);
      } else {
        triggerSchemeAnchor(emailHref);
      }

      const timeStr = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const targetDesc =
        chosenChannel === 'sms'
          ? smsRecipient
            ? `SMS to ${smsRecipient}`
            : 'SMS app draft'
          : emailRecipient
            ? `Email to ${emailRecipient}`
            : 'Email client draft';

      setQuickSosResult({
        timestampLabel: timeStr,
        coordsLabel: coordText,
        smsHref,
        emailHref,
        summary: `Quick SOS armed at ${timeStr} (${targetDesc}) with GPS ${coordText}. Full alert copied to clipboard.`,
      });
      setSharedStatus(
        `Quick SOS dispatched via ${targetDesc} with GPS ${coordText}.`
      );
    } finally {
      setQuickSosBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-xl border-2 border-red-600 bg-white dark:bg-neutral-950 p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-red-600 text-white">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-neutral-950 dark:text-white">
                Emergency SOS, Hospitals &amp; Live Location
              </h2>
              <p className="text-xs text-red-700 dark:text-red-400 font-medium">
                Direct Telecom Directory · Country Visited: {em.country}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close SOS modal"
            className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label className="block text-xs font-medium text-neutral-600 dark:text-neutral-400 mb-1">
            Switch Country Visited
          </label>
          <select
            value={activeHub.id}
            onChange={(e) => {
              setCountryCityId(e.target.value);
              setCoords(null);
            }}
            aria-label="Emergency country selector"
            className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
          >
            {GLOBAL_CITIES.map((c) => (
              <option key={c.id} value={c.id} className="bg-white dark:bg-neutral-950">
                {c.country} ({c.city})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
            <button
              type="button"
              onClick={() => setSosTab('emergency')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                sosTab === 'emergency'
                  ? 'bg-red-600 text-white'
                  : 'text-neutral-700 dark:text-neutral-300'
              }`}
            >
              Emergency, Embassy &amp; Medical
            </button>
            <button
              type="button"
              onClick={() => setSosTab('safety')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                sosTab === 'safety'
                  ? 'bg-red-600 text-white'
                  : 'text-neutral-700 dark:text-neutral-300'
              }`}
            >
              Group, Kids &amp; Women Safety
            </button>
          </div>

          <a
            href={sanitizeHttpUrl(whatsappDeskUrl)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>24/7 WhatsApp Support</span>
          </a>
        </div>

        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-900 dark:text-red-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{em.safetyNote}</span>
        </div>

        {/* One-Tap Quick SOS Dispatcher (SMS / Email + Last Known GPS Coordinates) */}
        <section className="p-4 rounded-xl border-2 border-red-500/50 bg-red-50/70 dark:bg-red-950/25 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-red-950 dark:text-red-100 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                <span>Quick SOS Emergency Alert</span>
              </div>
              <p className="text-[11px] text-red-800 dark:text-red-300 mt-0.5">
                Sends pre-configured SMS or email notification with your last known GPS ({coordsString}) &amp; Google Maps pin.
              </p>
            </div>
            <div className="flex items-center gap-1 bg-white dark:bg-black p-1 rounded-lg border border-red-200 dark:border-red-900 text-[11px] shrink-0">
              {(['auto', 'sms', 'email'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setQuickSosChannel(ch)}
                  className={`px-2 py-1 rounded font-semibold uppercase cursor-pointer ${
                    quickSosChannel === ch
                      ? 'bg-red-600 text-white'
                      : 'text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <input
              type="text"
              value={shareRecipient}
              onChange={(e) => setShareRecipient(e.target.value)}
              placeholder="Emergency contact name"
              aria-label="Emergency contact name"
              className="px-2.5 py-2 rounded-lg border border-red-200 dark:border-red-900 bg-white dark:bg-black text-neutral-950 dark:text-white"
            />
            <input
              type="tel"
              value={trustedPhone}
              onChange={(e) => setTrustedPhone(e.target.value)}
              placeholder="Emergency SMS (+1 / +254...)"
              aria-label="Emergency contact phone"
              className="px-2.5 py-2 font-mono rounded-lg border border-red-200 dark:border-red-900 bg-white dark:bg-black text-neutral-950 dark:text-white"
            />
            <input
              type="email"
              value={trustedEmail}
              onChange={(e) => setTrustedEmail(e.target.value)}
              placeholder="Emergency email address"
              aria-label="Emergency contact email"
              className="px-2.5 py-2 rounded-lg border border-red-200 dark:border-red-900 bg-white dark:bg-black text-neutral-950 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={quickSosBusy}
              onClick={() => void handleQuickSos()}
              className="flex-1 min-w-[180px] py-2.5 px-4 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {quickSosBusy ? 'Acquiring GPS & Sending...' : 'Quick SOS'}
              </span>
            </button>
            <button
              type="button"
              disabled={quickSosBusy}
              onClick={() => void handleQuickSos('sms')}
              className="py-2.5 px-3 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-black hover:bg-red-100 dark:hover:bg-red-950/60 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Quick SMS</span>
            </button>
            <button
              type="button"
              disabled={quickSosBusy}
              onClick={() => void handleQuickSos('email')}
              className="py-2.5 px-3 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-black hover:bg-red-100 dark:hover:bg-red-950/60 text-red-700 dark:text-red-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Quick Email</span>
            </button>
          </div>

          {quickSosResult && (
            <div className="p-2.5 rounded-lg bg-white dark:bg-black border border-emerald-400/50 text-[11px] space-y-1.5">
              <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                {quickSosResult.summary}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <a
                  href={sanitizeSmsHref(quickSosResult.smsHref)}
                  className="font-semibold text-red-600 dark:text-red-400 underline inline-flex items-center gap-1"
                >
                  <Phone className="w-3 h-3" />
                  <span>Open SMS Notification</span>
                </a>
                <a
                  href={sanitizeMailtoHref(quickSosResult.emailHref)}
                  className="font-semibold text-orange-600 dark:text-orange-400 underline inline-flex items-center gap-1"
                >
                  <Mail className="w-3 h-3" />
                  <span>Open Email Notification</span>
                </a>
              </div>
            </div>
          )}
        </section>

        {sosTab === 'safety' && (
          <div className="space-y-4">
            {/* Deterrent Incoming Call Screen */}
            {deterrentCallActive && (
              <div className="p-5 rounded-xl bg-neutral-950 text-white border border-emerald-500/50 space-y-4 text-center">
                <div className="text-[11px] uppercase tracking-widest text-emerald-400">
                  Incoming Deterrent Call · Audio Ready
                </div>
                <div className="font-display text-xl font-bold">
                  {shareRecipient || 'Dad / Hotel Concierge'}
                </div>
                <div className="text-xs text-neutral-400">
                  Mobile · Calling now so you can step away safely
                </div>
                <div className="flex items-center justify-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeterrentCallActive(false)}
                    className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold cursor-pointer"
                  >
                    End Screen
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeterrentCallActive(false)}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>Answer &amp; Dismiss</span>
                  </button>
                </div>
              </div>
            )}

            {/* Solo & Women Safety Mode */}
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-orange-500" />
                  <span>Solo &amp; Women Safety Mode · Safe Walk Timer</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDeterrentCallActive((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-neutral-950 dark:bg-orange-600 text-white font-semibold cursor-pointer"
                >
                  <PhoneCall className="w-3 h-3" />
                  <span>Fake Incoming Call</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {[10, 20, 30].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      setSafeWalkMinutes(mins);
                      onStartSafetyCheckIn?.({
                        reasonLabel: `${mins}-min Safe Walk / Late Route (${routeNote})`,
                        cityId: activeHub.id,
                        delayMinutes: mins,
                        replyWindowSec: 90,
                      });
                    }}
                    className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                      safeWalkMinutes === mins
                        ? 'border-orange-500 bg-orange-600 text-white'
                        : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950'
                    }`}
                  >
                    {mins} min Safe Walk
                  </button>
                ))}
                {onStartSafetyCheckIn && (
                  <button
                    type="button"
                    onClick={() => {
                      onStartSafetyCheckIn({
                        reasonLabel: `Late Ride / Route Check-In (${routeNote})`,
                        cityId: activeHub.id,
                        delayMinutes: 0,
                        replyWindowSec: 30,
                        immediatePrompt: true,
                      });
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                  >
                    Trigger &ldquo;Are you okay?&rdquo; Check-In Now
                  </button>
                )}
                {safetySession && safetySession.state !== 'ok' && onConfirmSafeCheckIn && (
                  <button
                    type="button"
                    onClick={() => void onConfirmSafeCheckIn()}
                    className="text-emerald-700 dark:text-emerald-400 font-semibold underline cursor-pointer"
                  >
                    Mark Arrived Safely
                  </button>
                )}
              </div>
              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-neutral-600 dark:text-neutral-300 truncate max-w-xs font-mono">
                  {activeShareUrl
                    ? `Live Family Link: ${activeShareUrl}`
                    : 'No-Install Family Share Link (opens in any browser)'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={shareBusy}
                    onClick={() => void handleCreateOrCopyLiveShareLink()}
                    className="px-2.5 py-1 rounded-md border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 font-semibold cursor-pointer"
                  >
                    {shareBusy
                      ? 'Generating...'
                      : activeShareUrl
                        ? 'Copy Live Link'
                        : 'Create Family Live Link'}
                  </button>
                  {activeShareUrl && (
                    <button
                      type="button"
                      disabled={shareBusy}
                      onClick={() => void handleRevokeShareLink()}
                      className="px-2 py-1 rounded-md border border-rose-400/40 text-rose-600 dark:text-rose-400 font-semibold cursor-pointer"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Group Tracker & Separation Alerts */}
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-orange-500" />
                  <span>Group Tracker &amp; Separation Alert</span>
                </div>
                <label className="flex items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                  <span>Alert Threshold:</span>
                  <select
                    value={separationLimitMeters}
                    onChange={(e) => setSeparationLimitMeters(Number(e.target.value))}
                    className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 font-mono"
                  >
                    <option value={50}>50 m</option>
                    <option value={120}>120 m</option>
                    <option value={300}>300 m</option>
                  </select>
                </label>
              </div>

              {separatedMembers.length > 0 && (
                <div className="p-2.5 rounded-lg bg-red-600 text-white font-semibold flex items-center gap-2">
                  <BellRing className="w-4 h-4 shrink-0" />
                  <span>
                    Separation Alert: {separatedMembers.map((m) => `${m.name} (${m.distanceMeters}m away)`).join(', ')} exceeded {separationLimitMeters}m!
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                {groupCompanions.map((comp) => (
                  <div
                    key={comp.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800"
                  >
                    <span className="font-medium text-neutral-900 dark:text-white">
                      {comp.name} · <span className="font-mono tabular-nums">{comp.distanceMeters}m</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setGroupCompanions((prev) =>
                            prev.map((p) =>
                              p.id === comp.id
                                ? { ...p, distanceMeters: p.distanceMeters > separationLimitMeters ? 15 : separationLimitMeters + 65 }
                                : p
                            )
                          )
                        }
                        className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800 text-[11px] cursor-pointer"
                      >
                        {comp.distanceMeters > separationLimitMeters ? 'Rejoined' : 'Test Drift Alert'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCompanionName}
                  onChange={(e) => setNewCompanionName(e.target.value)}
                  placeholder="Add companion or child tag..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCompanionName.trim()) return;
                    setGroupCompanions((prev) => [
                      ...prev,
                      { id: `comp-${Date.now()}`, name: newCompanionName.trim(), distanceMeters: 10 },
                    ]);
                    setNewCompanionName('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 text-white font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            {/* Kids Mode & Lost-Child Alert */}
            <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/20 space-y-2.5 text-xs">
              <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                <Baby className="w-4 h-4 text-orange-500" />
                <span>Kids Mode &amp; Lost-Child Rapid Alert</span>
              </div>
              <input
                type="text"
                value={childProfileNote}
                onChange={(e) => setChildProfileNote(e.target.value)}
                placeholder="Child age, outfit color, identifying details..."
                className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const msg = `URGENT LOST CHILD ALERT (${activeHub.city}): ${childProfileNote}. Last seen near GPS ${coordsString} (${mapsUrl}). Call ${trustedPhone || em.police}.`;
                    setLostChildBroadcast(msg);
                    try {
                      await navigator.clipboard.writeText(msg);
                      setSharedStatus('Lost-child alert copied to clipboard.');
                    } catch {
                      setSharedStatus('Alert generated below (clipboard unavailable in this frame).');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer"
                >
                  Generate &amp; Copy Lost-Child Broadcast
                </button>
              </div>
              {lostChildBroadcast && (
                <p className="text-[11px] text-red-700 dark:text-red-300 font-medium">
                  Copied to clipboard: {lostChildBroadcast}
                </p>
              )}
            </div>
          </div>
        )}

        {sosTab === 'emergency' && (
          <>

        {/* One-Tap Direct Call Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <a
            href={sanitizeTelHref(em.police)}
            className="p-3.5 rounded-lg bg-red-600 hover:bg-red-700 text-white flex items-center justify-between transition-colors"
          >
            <div>
              <div className="text-[11px] opacity-90">National Police</div>
              <div className="font-mono text-lg font-bold">{em.police}</div>
            </div>
            <Phone className="w-5 h-5" />
          </a>

          <a
            href={sanitizeTelHref(em.ambulance)}
            className="p-3.5 rounded-lg bg-neutral-900 dark:bg-neutral-800 hover:bg-neutral-800 dark:hover:bg-neutral-700 text-white flex items-center justify-between transition-colors"
          >
            <div>
              <div className="text-[11px] opacity-80">Ambulance &amp; Rescue</div>
              <div className="font-mono text-lg font-bold">{em.ambulance}</div>
            </div>
            <Phone className="w-5 h-5" />
          </a>

          <a
            href={sanitizeTelHref(em.fire)}
            className="p-3 rounded-lg border border-neutral-200 dark:border-orange-500/25 hover:bg-orange-50 dark:hover:bg-neutral-900 flex items-center justify-between text-xs"
          >
            <div>
              <div className="text-neutral-500 dark:text-neutral-400">Fire &amp; Hazard Rescue</div>
              <div className="font-mono font-bold text-neutral-950 dark:text-neutral-100">
                {em.fire}
              </div>
            </div>
            <Phone className="w-4 h-4 text-red-600" />
          </a>

          <a
            href={sanitizeTelHref(em.touristPolice)}
            className="p-3 rounded-lg border border-neutral-200 dark:border-orange-500/25 hover:bg-orange-50 dark:hover:bg-neutral-900 flex items-center justify-between text-xs"
          >
            <div>
              <div className="text-neutral-500 dark:text-neutral-400">Tourist Police Desk</div>
              <div className="font-mono font-bold text-neutral-950 dark:text-neutral-100">
                {em.touristPolice}
              </div>
            </div>
            <Phone className="w-4 h-4 text-orange-500" />
          </a>
        </div>

        {/* Nearby Hospitals, 24h Pharmacy, Doctor-on-Call & Health Alerts */}
        {em.hospitals && em.hospitals.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
              <Hospital className="w-3.5 h-3.5 text-red-600" />
              <span>Nearby 24/7 Hospitals &amp; Urgent Care · {activeHub.city}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {em.hospitals.map((hosp) => (
                <a
                  key={hosp.name}
                  href={sanitizeTelHref(hosp.phone)}
                  className="p-3 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black hover:border-red-400 flex items-center justify-between gap-2 text-xs transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-neutral-950 dark:text-white truncate">
                      {hosp.name}
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                      {hosp.district} · {hosp.open24h ? '24/7 Emergency' : 'Clinic Hours'}
                    </div>
                    <div className="font-mono text-[11px] font-semibold text-red-600 dark:text-red-400 mt-0.5">
                      {hosp.phone}
                    </div>
                  </div>
                  <Phone className="w-4 h-4 text-red-600 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="p-3 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-1">
            <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
              <Stethoscope className="w-3.5 h-3.5 text-orange-500" />
              <span>24h Pharmacy &amp; Doctor-on-Call</span>
            </div>
            <div className="text-neutral-600 dark:text-neutral-300">{cityIntel.pharmacy24h}</div>
            <div className="text-[11px] font-mono text-orange-700 dark:text-orange-300">
              {cityIntel.clinicDoctorOnCall}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-1">
            <div className="font-semibold text-neutral-950 dark:text-white">
              Embassy &amp; Health/Nature Risk Alerts
            </div>
            <div className="text-[11px] font-mono text-neutral-700 dark:text-neutral-200">
              Embassy: {cityIntel.embassyPhone} · Tourist Police: {cityIntel.touristPolicePhone}
            </div>
            {cityIntel.healthNatureAlerts.map((al) => (
              <div key={al.topic} className="text-[11px] text-amber-800 dark:text-amber-300">
                {al.topic}: {al.advice}
              </div>
            ))}
          </div>
        </div>
          </>
        )}

        {/* SOS Emergency Travel Vault Timed Access */}
        {(() => {
          const vaultSec = userId ? loadVaultSecuritySettings(userId) : null;
          const sosDocs = travelDocuments.filter((d) =>
            vaultSec?.sosEmergencyDocIds?.includes(d.id)
          );
          const hasMedicalOrDocs =
            Boolean(vaultSec?.medicalBloodGroup) ||
            Boolean(vaultSec?.medicalAllergies) ||
            sosDocs.length > 0;
          if (!hasMedicalOrDocs) return null;
          return (
            <div className="p-4 rounded-xl border border-rose-300/60 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/25 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-rose-800 dark:text-rose-200 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-rose-600" />
                  <span>SOS Emergency Travel Vault Pass (Timed Contact Access)</span>
                </span>
                <span className="text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                  Shared only during active SOS
                </span>
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-neutral-700 dark:text-neutral-200">
                {vaultSec?.medicalBloodGroup && (
                  <span>
                    <strong>Blood Group:</strong> {vaultSec.medicalBloodGroup}
                  </span>
                )}
                {vaultSec?.medicalAllergies && (
                  <span>
                    <strong>Medical Notes:</strong> {vaultSec.medicalAllergies}
                  </span>
                )}
              </div>
              {sosDocs.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {sosDocs.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-lg bg-white dark:bg-black/60 border border-rose-200 dark:border-rose-800/40 p-2.5 text-[11px]"
                    >
                      <div className="font-bold text-neutral-950 dark:text-white">{d.title}</div>
                      <div className="font-mono text-rose-700 dark:text-rose-300">
                        Ref: {d.referenceCode}
                        {d.emergencyPhone ? ` · Help: ${d.emergencyPhone}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* Live Location & Route Sharing for Family / Guides */}
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-neutral-900 dark:text-neutral-100 inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-red-600" />
              Live Location &amp; Route Sharing (Family / Guide)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGetGps}
                className="text-orange-600 dark:text-orange-400 font-semibold hover:underline cursor-pointer"
              >
                Lock GPS
              </button>
              <button
                type="button"
                onClick={() => setLiveSharing((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                  liveSharing
                    ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                <Navigation className="w-3 h-3" />
                <span>{liveSharing ? 'Live Beacon: On' : 'Start Live Beacon'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={shareRecipient}
              onChange={(e) => setShareRecipient(e.target.value)}
              placeholder="Trusted contact name"
              className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
            />
            <input
              type="tel"
              value={trustedPhone}
              onChange={(e) => setTrustedPhone(e.target.value)}
              placeholder="Contact phone (+1 / +254...)"
              className="px-3 py-1.5 font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
            />
            <input
              type="text"
              value={routeDestination}
              onChange={(e) => setRouteDestination(e.target.value)}
              placeholder={`Destination (e.g. ${activeHub.city} Hotel)`}
              className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div>
              <div className="font-mono font-bold text-neutral-950 dark:text-neutral-100 tabular-nums">
                {coordsString} {coords ? '(Device GPS)' : `(${activeHub.city} Hub Ref)`}
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Consular / Embassy Hotline: <span className="font-mono">{em.embassySupport}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyPing()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 font-medium cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>{copied ? 'Copied' : 'Copy Ping'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSharePing()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
              >
                <Share2 className="w-3 h-3" />
                <span>Share Live Route</span>
              </button>
              {trustedPhone.trim() && (
                <a
                  href={sanitizeSmsHref(`sms:${trustedPhone.replace(/[^\d+]/g, '')}?body=${encodeURIComponent(liveRouteMessage)}`)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-neutral-900 dark:bg-neutral-800 hover:bg-neutral-800 text-white font-semibold"
                >
                  <Phone className="w-3 h-3" />
                  <span>SMS SOS</span>
                </a>
              )}
            </div>
          </div>

          {locError && <p className="text-red-600 dark:text-red-400">{locError}</p>}
          {sharedStatus && (
            <p className="text-emerald-700 dark:text-emerald-400 font-medium">{sharedStatus}</p>
          )}
        </div>
      </div>
    </div>
  );
}
