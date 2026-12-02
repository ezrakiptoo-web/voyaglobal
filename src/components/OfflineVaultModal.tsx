import { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Car,
  Check,
  Compass,
  Copy,
  FileCheck2,
  HardDrive,
  MapPin,
  Navigation,
  Phone,
  Plane,
  ShieldAlert,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { CITY_ETIQUETTE_GUIDES } from '../data/etiquetteGuides';
import { readOfflineTravelCache } from '../utils/offlineCache';
import {
  readOfflineMapPacks,
  readOfflineSavedRoutes,
} from '../utils/offlineMapPacks';
import {
  readOfflineWalletSnapshot,
  type OfflineWithdrawalItem,
} from '../utils/offlineWithdrawals';
import { normalizeMpesaPhoneInput } from '../utils/mpesa';
import type { OfflineTravelCache, TravelDocumentRecord } from '../types';

interface OfflineVaultModalProps {
  open: boolean;
  onClose: () => void;
  isOnline: boolean;
  cacheOverride?: OfflineTravelCache | null;
  onOpenOfflineMap?: (
    cityId?: string,
    target?: { label: string; coords: { lat: number; lng: number } }
  ) => void;
  walletBalanceUsd?: number;
  savingsBalanceUsd?: number;
  defaultMpesaPhone?: string;
  defaultPaypalEmail?: string;
  offlineWithdrawals?: OfflineWithdrawalItem[];
  pendingWalletExternalUsd?: number;
  onQueueOfflineWithdrawal?: (payload: {
    channel: 'mpesa' | 'paypal' | 'bank';
    destination: string;
    amountUsd: number;
    queueOffline?: boolean;
  }) => Promise<{ mode: 'online' | 'queued'; receiptOrVoucher: string }>;
  onCancelOfflineWithdrawal?: (id: string) => void;
  travelDocuments?: TravelDocumentRecord[];
  onOpenDocVault?: () => void;
}

export function OfflineVaultModal({
  open,
  onClose,
  isOnline,
  cacheOverride,
  onOpenOfflineMap,
  walletBalanceUsd,
  savingsBalanceUsd,
  defaultMpesaPhone,
  defaultPaypalEmail,
  offlineWithdrawals = [],
  pendingWalletExternalUsd = 0,
  onQueueOfflineWithdrawal,
  onCancelOfflineWithdrawal,
  travelDocuments = [],
  onOpenDocVault,
}: OfflineVaultModalProps) {
  const [activeSection, setActiveSection] = useState<
    'all' | 'documents' | 'flights' | 'lodging' | 'transport' | 'emergency' | 'withdrawals'
  >('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [withdrawChannel, setWithdrawChannel] = useState<'mpesa' | 'paypal' | 'bank'>('mpesa');
  const [withdrawDest, setWithdrawDest] = useState('');
  const [withdrawAmt, setWithdrawAmt] = useState('25');
  const [withdrawMsg, setWithdrawMsg] = useState<string | null>(null);

  const cache = useMemo(() => {
    if (!open) return null;
    return cacheOverride || readOfflineTravelCache();
  }, [open, cacheOverride]);

  const walletSnap = useMemo(() => {
    if (!open) return null;
    return readOfflineWalletSnapshot();
  }, [open]);

  const resolvedWalletUsd = walletBalanceUsd ?? walletSnap?.walletBalanceUsd ?? 0;
  const resolvedSavingsUsd = savingsBalanceUsd ?? walletSnap?.savingsBalanceUsd ?? 0;
  const effectiveWalletUsd = Math.max(
    0,
    Number((resolvedWalletUsd - pendingWalletExternalUsd).toFixed(2))
  );

  const resolvedDefaultMpesa = defaultMpesaPhone || walletSnap?.savedMpesaPhone || '';
  const resolvedDefaultEmail = defaultPaypalEmail || walletSnap?.paypalEmail || cache?.travelerEmail || '';

  const savedMapPacks = useMemo(() => {
    if (!open) return [];
    return Object.values(readOfflineMapPacks());
  }, [open]);

  const savedRoutesCount = useMemo(() => {
    if (!open) return 0;
    return readOfflineSavedRoutes().length;
  }, [open]);

  if (!open) return null;

  const handleCopy = (key: string, value: string) => {
    void navigator.clipboard.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleVaultWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onQueueOfflineWithdrawal) return;
    const amt = Number(withdrawAmt);
    const dest =
      withdrawDest.trim() ||
      (withdrawChannel === 'mpesa'
        ? resolvedDefaultMpesa
        : withdrawChannel === 'paypal'
          ? resolvedDefaultEmail
          : '');
    if (!Number.isFinite(amt) || amt <= 0 || amt > effectiveWalletUsd) {
      setWithdrawMsg(
        `Enter a valid amount within available wallet balance ($${effectiveWalletUsd.toFixed(2)}).`
      );
      return;
    }
    if (withdrawChannel === 'mpesa' && !normalizeMpesaPhoneInput(dest).valid) {
      setWithdrawMsg('Enter a valid M-Pesa phone number (e.g. 0712345678).');
      return;
    }
    if (withdrawChannel === 'paypal' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dest)) {
      setWithdrawMsg('Enter a valid PayPal email address.');
      return;
    }
    if (withdrawChannel === 'bank' && dest.length < 4) {
      setWithdrawMsg('Enter a valid bank account or IBAN reference.');
      return;
    }
    try {
      const res = await onQueueOfflineWithdrawal({
        channel: withdrawChannel,
        destination: dest,
        amountUsd: amt,
        queueOffline: true,
      });
      setWithdrawMsg(
        `Offline withdrawal voucher ${res.receiptOrVoucher} queued ($${amt.toFixed(2)} via ${withdrawChannel.toUpperCase()} to ${dest}). Auto-executes when internet returns.`
      );
    } catch (err) {
      setWithdrawMsg(err instanceof Error ? err.message : 'Unable to queue offline withdrawal.');
    }
  };

  const showDocuments = activeSection === 'all' || activeSection === 'documents';
  const showFlights = activeSection === 'all' || activeSection === 'flights';
  const showLodging = activeSection === 'all' || activeSection === 'lodging';
  const showTransport = activeSection === 'all' || activeSection === 'transport';
  const showEmergency = activeSection === 'all' || activeSection === 'emergency';
  const showWithdrawals = activeSection === 'all' || activeSection === 'withdrawals';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Offline Travel Vault"
    >
      <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 px-6 py-4 border-b border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
              {isOnline ? <HardDrive className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-neutral-950 dark:text-white truncate">
                Offline Travel Vault
              </h2>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                {isOnline
                  ? 'Reading verified local storage snapshot · Available without internet'
                  : 'Offline connection detected · Loaded from local device storage'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Offline Travel Vault"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-950 dark:hover:text-white hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {!cache ? (
            <div className="p-6 rounded-xl border border-dashed border-neutral-300 dark:border-orange-500/30 text-center space-y-2">
              <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                No offline travel data cached yet
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Enable Offline Mode in Settings while online to store your booked flights, hotel addresses, and emergency numbers locally.
              </p>
            </div>
          ) : (
            <>
              {/* Saved Offline Maps Banner */}
              <div className="p-3.5 rounded-xl border border-orange-200 dark:border-orange-500/25 bg-orange-50/70 dark:bg-orange-950/20 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <Compass className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                  <div>
                    <div className="font-semibold text-neutral-950 dark:text-white">
                      Offline Navigation Maps ({savedMapPacks.length} cities · {savedRoutesCount} saved routes)
                    </div>
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      {savedMapPacks.length > 0
                        ? `Ready: ${savedMapPacks.map((p) => p.city).join(', ')}`
                        : 'Save city maps in Maps tab or Settings for zero-internet GPS navigation.'}
                    </div>
                  </div>
                </div>
                {onOpenOfflineMap && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenOfflineMap(cache.activeCityId);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer shrink-0"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Open Offline Map</span>
                  </button>
                )}
              </div>

              {/* Snapshot Metadata + Section Filter */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-neutral-100 dark:border-neutral-800">
                <div className="text-xs text-neutral-600 dark:text-neutral-400">
                  <span className="font-semibold text-neutral-950 dark:text-white">
                    {cache.travelerName}
                  </span>{' '}
                  <span aria-hidden="true">·</span> Last cached{' '}
                  <span className="font-mono tabular-nums">
                    {new Date(cache.cachedAtMs).toLocaleString()}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'documents', label: `Docs (${travelDocuments.length})` },
                      { id: 'flights', label: `Flights (${cache.flights.length})` },
                      { id: 'lodging', label: `Hotels (${cache.lodging.length})` },
                      { id: 'transport', label: `Mobility (${cache.transportAndPasses.length})` },
                      { id: 'withdrawals', label: `Withdrawals (${offlineWithdrawals.length})` },
                      { id: 'emergency', label: `SOS & Tips (${cache.cityGuides.length})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveSection(tab.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activeSection === tab.id
                          ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                          : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Digital Document Vault Snapshot */}
              {showDocuments && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                      <FileCheck2 className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                      <span>Digital Document Vault ({travelDocuments.length})</span>
                    </div>
                    {onOpenDocVault && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDocVault();
                        }}
                        className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                      >
                        Manage Vault
                      </button>
                    )}
                  </div>
                  {travelDocuments.length === 0 ? (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 py-1">
                      No boarding passes, hotel confirmations, or insurance policies stored yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-orange-500/20 rounded-xl bg-neutral-50/70 dark:bg-black/60 px-4">
                      {travelDocuments.slice(0, 6).map((doc) => (
                        <div key={doc.id} className="py-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-neutral-950 dark:text-white">
                              {doc.title}
                            </span>
                            <span className="font-mono text-orange-600 dark:text-orange-400 font-semibold">
                              {doc.referenceCode}
                            </span>
                          </div>
                          <div className="text-neutral-600 dark:text-neutral-300">
                            {doc.provider} · {doc.city} · {doc.validFrom}
                            {doc.seatOrRoom ? ` · ${doc.seatOrRoom}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Booked Flights */}
              {showFlights && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                    <Plane className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                    <span>Booked Flights &amp; Aviation ({cache.flights.length})</span>
                  </div>

                  {cache.flights.length === 0 ? (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2">
                      No active flight or helicopter bookings cached.
                    </p>
                  ) : (
                    <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-orange-500/20 rounded-xl bg-neutral-50/70 dark:bg-black/60 px-4">
                      {cache.flights.map((fl) => (
                        <div key={fl.id} className="py-3.5 space-y-1.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-sm text-neutral-950 dark:text-white">
                              {fl.itemTitle}
                            </span>
                            <span className="font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                              Ref {fl.id.slice(0, 12)} · ${fl.amountUsd.toFixed(2)}
                            </span>
                          </div>
                          <div className="text-neutral-600 dark:text-neutral-300">
                            {fl.placeName} · {fl.city}, {fl.country}
                            {fl.iata ? ` · ${fl.iata}` : ''}
                            {fl.terminal ? ` · ${fl.terminal}` : ''}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-orange-500" />
                              Date {fl.checkInDate}
                            </span>
                            {fl.departureTime && fl.arrivalTime && (
                              <span>
                                {fl.departureTime} – {fl.arrivalTime}
                              </span>
                            )}
                            {fl.baggage && <span>{fl.baggage}</span>}
                            {fl.placePhone && (
                              <a
                                href={`tel:${fl.placePhone.replace(/\s+/g, '')}`}
                                className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400 hover:underline"
                              >
                                <Phone className="w-3 h-3" />
                                <span>{fl.placePhone}</span>
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Booked Hotels & Stay Addresses */}
              {showLodging && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                    <Building2 className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                    <span>Booked Hotel &amp; Stay Addresses ({cache.lodging.length})</span>
                  </div>

                  {cache.lodging.length === 0 ? (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2">
                      No active hotel or stay reservations cached.
                    </p>
                  ) : (
                    <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-orange-500/20 rounded-xl bg-neutral-50/70 dark:bg-black/60 px-4">
                      {cache.lodging.map((stay) => (
                        <div key={stay.id} className="py-3.5 space-y-1.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-sm text-neutral-950 dark:text-white">
                              {stay.placeName}
                            </span>
                            <span className="font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                              Ref {stay.id.slice(0, 12)} · ${stay.amountUsd.toFixed(2)}
                            </span>
                          </div>
                          <div className="text-neutral-700 dark:text-neutral-300">
                            {stay.itemTitle}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <div className="inline-flex items-start gap-1.5 text-neutral-800 dark:text-neutral-200 font-medium">
                              <MapPin className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                              <span>
                                {stay.addressLine}
                                {stay.coordinates
                                  ? ` (${stay.coordinates.lat.toFixed(4)}, ${stay.coordinates.lng.toFixed(4)})`
                                  : ''}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {onOpenOfflineMap && stay.coordinates && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenOfflineMap(undefined, {
                                      label: stay.placeName,
                                      coords: stay.coordinates!,
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-orange-600 hover:bg-orange-500 text-[11px] font-semibold text-white cursor-pointer"
                                >
                                  <Navigation className="w-3 h-3" />
                                  <span>Navigate</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleCopy(stay.id, stay.addressLine)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 cursor-pointer shrink-0"
                              >
                                {copiedKey === stay.id ? (
                                  <Check className="w-3 h-3 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>{copiedKey === stay.id ? 'Copied' : 'Copy Address'}</span>
                              </button>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-orange-500" />
                              Check-in {stay.checkInDate}
                            </span>
                            {stay.checkInTime && stay.checkOutTime && (
                              <span>
                                {stay.checkInTime} in · {stay.checkOutTime} out
                              </span>
                            )}
                            {stay.placePhone && (
                              <a
                                href={`tel:${stay.placePhone.replace(/\s+/g, '')}`}
                                className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400 hover:underline"
                              >
                                <Phone className="w-3 h-3" />
                                <span>{stay.placePhone}</span>
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Transport, Car Hire & Trip Plans */}
              {showTransport && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                    <Car className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                    <span>
                      Ground Mobility &amp; Planned Trips (
                      {cache.transportAndPasses.length + cache.tripPlans.length})
                    </span>
                  </div>

                  {cache.transportAndPasses.length === 0 && cache.tripPlans.length === 0 ? (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2">
                      No cached taxi, car hire, or planned trip itineraries.
                    </p>
                  ) : (
                    <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-orange-500/20 rounded-xl bg-neutral-50/70 dark:bg-black/60 px-4">
                      {cache.transportAndPasses.map((item) => (
                        <div key={item.id} className="py-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-neutral-950 dark:text-white">
                              {item.itemTitle}
                            </span>
                            <span className="font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                              {item.checkInDate}
                            </span>
                          </div>
                          <div className="text-neutral-600 dark:text-neutral-300">
                            {item.placeName} · {item.city}, {item.country} ·{' '}
                            <a
                              href={`tel:${item.placePhone.replace(/\s+/g, '')}`}
                              className="text-orange-600 dark:text-orange-400 hover:underline font-mono"
                            >
                              {item.placePhone}
                            </a>
                          </div>
                        </div>
                      ))}
                      {cache.tripPlans.map((plan) => (
                        <div key={plan.id} className="py-3 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-neutral-950 dark:text-white">
                              Trip Plan · {plan.destinationName}
                            </span>
                            <span className="font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                              {plan.travelDate}
                            </span>
                          </div>
                          <div className="text-neutral-600 dark:text-neutral-300">
                            {plan.intendedActions}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* City Emergency Directories & Offline Etiquette */}
              {showEmergency && cache.cityGuides.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                    <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                    <span>Offline SOS, Etiquette &amp; Tipping Directories ({cache.cityGuides.length})</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {cache.cityGuides.map((g) => {
                      const guide = CITY_ETIQUETTE_GUIDES[g.id];
                      return (
                        <div
                          key={g.id}
                          className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60 text-xs space-y-1.5"
                        >
                          <div className="font-semibold text-neutral-950 dark:text-white">
                            {g.city}, {g.country} · {g.currency}
                          </div>
                          <div className="font-mono text-[11px] text-neutral-700 dark:text-neutral-300 tabular-nums">
                            Police: {g.emergency.police} · Ambulance: {g.emergency.ambulance} · Tourist Police:{' '}
                            {g.emergency.touristPolice}
                          </div>
                          {guide && (
                            <div className="text-[11px] text-neutral-600 dark:text-neutral-300 space-y-0.5 pt-1 border-t border-neutral-200/70 dark:border-neutral-800">
                              <div>
                                <strong>Tipping:</strong> {guide.tippingNorms.summaryBadge}
                              </div>
                              <div>
                                <strong>Dress:</strong> {guide.dressCodes.religiousAndCultural}
                              </div>
                              <div>
                                <strong>Bargaining:</strong> {guide.bargainingRules.expectedVenues}
                              </div>
                            </div>
                          )}
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                            {g.emergency.safetyNote}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}

          {/* Offline Fund Withdrawal Section (always available offline even if trip cache empty) */}
          {onQueueOfflineWithdrawal && (showWithdrawals || !cache) && (
            <section className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50/70 dark:bg-black/60 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 dark:text-white">
                  <Wallet className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                  <span>Offline Fund Withdrawal Queue</span>
                </div>
                <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-300 tabular-nums">
                  Wallet: ${effectiveWalletUsd.toFixed(2)} · Savings: ${resolvedSavingsUsd.toFixed(2)}
                </div>
              </div>

              <form onSubmit={handleVaultWithdraw} className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                <select
                  value={withdrawChannel}
                  onChange={(e) =>
                    setWithdrawChannel(e.target.value as 'mpesa' | 'paypal' | 'bank')
                  }
                  aria-label="Offline withdrawal channel"
                  className="sm:col-span-3 px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
                >
                  <option value="mpesa">M-Pesa</option>
                  <option value="paypal">PayPal</option>
                  <option value="bank">Bank Wire</option>
                </select>
                <input
                  type="text"
                  value={
                    withdrawDest ||
                    (withdrawChannel === 'mpesa'
                      ? resolvedDefaultMpesa
                      : withdrawChannel === 'paypal'
                        ? resolvedDefaultEmail
                        : '')
                  }
                  onChange={(e) => setWithdrawDest(e.target.value)}
                  placeholder={
                    withdrawChannel === 'mpesa'
                      ? 'M-Pesa e.g. 0712345678'
                      : withdrawChannel === 'paypal'
                        ? 'PayPal email'
                        : 'Bank / IBAN ref'
                  }
                  className="sm:col-span-4 px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 font-mono"
                />
                <input
                  type="number"
                  min={0.5}
                  step="0.01"
                  value={withdrawAmt}
                  onChange={(e) => setWithdrawAmt(e.target.value)}
                  aria-label="Offline withdrawal USD amount"
                  className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100 font-mono tabular-nums"
                />
                <button
                  type="submit"
                  disabled={effectiveWalletUsd <= 0}
                  className="sm:col-span-3 px-3 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
                >
                  Queue Voucher
                </button>
              </form>

              {withdrawMsg && (
                <div className="p-2.5 rounded-lg bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-500/30 text-[11px] text-orange-950 dark:text-orange-200">
                  {withdrawMsg}
                </div>
              )}

              {offlineWithdrawals.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {offlineWithdrawals.slice(0, 4).map((w) => (
                    <div
                      key={w.id}
                      className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-md bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-orange-500/20"
                    >
                      <span className="font-mono text-neutral-800 dark:text-neutral-200 truncate">
                        {w.voucherCode} · {w.channel.toUpperCase()} ({w.status.replace('_', ' ')})
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono font-bold tabular-nums text-neutral-950 dark:text-white">
                          ${w.amountUsd.toFixed(2)}
                        </span>
                        {onCancelOfflineWithdrawal && w.status === 'queued_offline' && (
                          <button
                            type="button"
                            onClick={() => onCancelOfflineWithdrawal(w.id)}
                            className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
