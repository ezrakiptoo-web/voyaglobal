import { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Globe,
  KeyRound,
  Lock,
  Navigation,
  Plus,
  QrCode,
  ShieldCheck,
  Smartphone,
  Trash2,
  Unlock,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import {
  CURATED_ESIM_PLANS,
  CURATED_WIFI_HOTSPOTS,
} from '../data/fieldToolkitData';
import { ESSENTIAL_FACILITIES } from '../data/discoveryPassportData';
import { EXTENDED_GLOBAL_ESIM_PLANS } from '../data/phaseUpgradesData';
import type {
  EsimPlanItem,
  WifiHotspotRecord,
  WifiSpeedReportRecord,
  WifiVenueType,
} from '../types';
import { OfflineBadge } from './OfflineBadge';

interface WifiFinderPanelProps {
  selectedCityId: string;
  currentUserUid: string;
  isAdmin: boolean;
  isOnline: boolean;
  walletBalanceUsd: number;
  customHotspots: WifiHotspotRecord[];
  speedReports: WifiSpeedReportRecord[];
  onCreateHotspot: (payload: {
    cityId: string;
    venueName: string;
    venueType: WifiVenueType;
    ssid: string;
    password: string;
    hasPassword: boolean;
    downloadMbps: number;
    uploadMbps: number;
    pingMs: number;
    notes: string;
  }) => Promise<void>;
  onDeleteHotspot: (spotId: string) => Promise<void>;
  onLogSpeedReport: (payload: {
    hotspotId: string;
    cityId: string;
    downloadMbps: number;
    uploadMbps: number;
    pingMs: number;
  }) => Promise<void>;
  onPurchaseEsim: (plan: EsimPlanItem) => Promise<{ activationCode: string }>;
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
}

const VENUE_LABELS: Record<WifiVenueType, string> = {
  cafe: 'Cafe',
  airport: 'Airport Terminal',
  library: 'Public Library',
  hotel_lobby: 'Hotel Lounge',
  coworking: 'Co-Work Hub',
  public_square: 'City Mesh / Park',
};

export function WifiFinderPanel({
  selectedCityId,
  currentUserUid,
  isAdmin,
  isOnline,
  walletBalanceUsd,
  customHotspots,
  speedReports,
  onCreateHotspot,
  onDeleteHotspot,
  onLogSpeedReport,
  onPurchaseEsim,
  onDirectionsTo,
}: WifiFinderPanelProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [venueFilter, setVenueFilter] = useState<'all' | WifiVenueType>('all');
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Speed test state
  const [testingSpeed, setTestingSpeed] = useState(false);
  const [speedResult, setSpeedResult] = useState<{
    downloadMbps: number;
    uploadMbps: number;
    pingMs: number;
    jitterMs: number;
    effectiveType: string;
    measuredAtMs: number;
  } | null>(null);
  const [speedNotice, setSpeedNotice] = useState<string | null>(null);

  // Contribute hotspot modal/form
  const [addOpen, setAddOpen] = useState(false);
  const [venueName, setVenueName] = useState('');
  const [venueType, setVenueType] = useState<WifiVenueType>('cafe');
  const [ssid, setSsid] = useState('');
  const [hasPassword, setHasPassword] = useState(true);
  const [password, setPassword] = useState('');
  const [dlEst, setDlEst] = useState('45');
  const [ulEst, setUlEst] = useState('18');
  const [pingEst, setPingEst] = useState('20');
  const [notes, setNotes] = useState('');
  const [submittingSpot, setSubmittingSpot] = useState(false);

  // eSIM purchase & activation modal state
  const [activeEsimReceipt, setActiveEsimReceipt] = useState<{
    plan: EsimPlanItem;
    activationCode: string;
  } | null>(null);
  const [esimBusyId, setEsimBusyId] = useState<string | null>(null);
  const [esimError, setEsimError] = useState<string | null>(null);

  const cityHotspots = useMemo(() => {
    const merged = [
      ...customHotspots.filter((s) => s.cityId === selectedCityId),
      ...CURATED_WIFI_HOTSPOTS.filter((s) => s.cityId === selectedCityId),
    ];
    return merged
      .map((spot) => {
        const reports = speedReports.filter((r) => r.hotspotId === spot.id);
        if (reports.length === 0) return { ...spot, reportCount: 0 };
        const avgDl =
          (spot.downloadMbps + reports.reduce((s, r) => s + r.downloadMbps, 0)) /
          (reports.length + 1);
        const avgPing =
          (spot.pingMs + reports.reduce((s, r) => s + r.pingMs, 0)) /
          (reports.length + 1);
        return {
          ...spot,
          downloadMbps: Number(avgDl.toFixed(1)),
          pingMs: Math.round(avgPing),
          reportCount: reports.length,
        };
      })
      .filter((s) => venueFilter === 'all' || s.venueType === venueFilter);
  }, [customHotspots, selectedCityId, speedReports, venueFilter]);

  const activeSpot = useMemo(
    () =>
      cityHotspots.find((s) => s.id === selectedSpotId) ||
      cityHotspots[0] ||
      null,
    [cityHotspots, selectedSpotId]
  );

  const [esimScope, setEsimScope] = useState<'city_and_global' | 'all_global'>('city_and_global');

  const cityEsims = useMemo(() => {
    const allPlans = [...EXTENDED_GLOBAL_ESIM_PLANS, ...CURATED_ESIM_PLANS];
    if (esimScope === 'all_global') return allPlans;
    const matched = allPlans.filter(
      (p) => p.cityId === selectedCityId || p.cityId === 'global'
    );
    return matched.length > 0 ? matched : allPlans.slice(0, 4);
  }, [selectedCityId, esimScope]);

  const copyCredentials = async (spot: WifiHotspotRecord) => {
    const text = spot.hasPassword
      ? `Wi-Fi SSID: ${spot.ssid}\nPassword: ${spot.password}`
      : `Wi-Fi SSID: ${spot.ssid} (Open Network)`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(spot.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const runLiveSpeedTest = async () => {
    if (testingSpeed) return;
    setTestingSpeed(true);
    setSpeedNotice(null);
    try {
      const rtts: number[] = [];
      for (let i = 0; i < 3; i += 1) {
        const t0 = performance.now();
        await fetch(`/api/health?t=${Date.now()}_${i}`, { cache: 'no-store' });
        rtts.push(performance.now() - t0);
      }
      const minPing = Math.max(4, Math.round(Math.min(...rtts)));
      const avgPing = rtts.reduce((a, b) => a + b, 0) / rtts.length;
      const jitterMs = Math.max(
        1,
        Math.round(
          rtts.reduce((acc, v) => acc + Math.abs(v - avgPing), 0) / rtts.length
        )
      );

      // Measure real download transfer rate against /api/speedtest/payload (512 KB)
      const kb = 512;
      const dlStart = performance.now();
      const resp = await fetch(`/api/speedtest/payload?kb=${kb}&r=${Date.now()}`, {
        cache: 'no-store',
      });
      const buf = await resp.arrayBuffer();
      const elapsedSec = Math.max(0.015, (performance.now() - dlStart) / 1000);
      const bitsLoaded = buf.byteLength * 8;
      const rawMbps = bitsLoaded / elapsedSec / 1_000_000;
      const cappedMbps = Number(Math.min(950, Math.max(1.2, rawMbps)).toFixed(1));
      const estUpload = Number(Math.max(0.8, cappedMbps * 0.42).toFixed(1));

      const navConn = (
        navigator as Navigator & {
          connection?: { effectiveType?: string; downlink?: number };
        }
      ).connection;
      const effectiveType = navConn?.effectiveType?.toUpperCase() || (cappedMbps >= 25 ? '4G / FIBER' : '3G / 4G');

      setSpeedResult({
        downloadMbps: cappedMbps,
        uploadMbps: estUpload,
        pingMs: minPing,
        jitterMs,
        effectiveType,
        measuredAtMs: Date.now(),
      });

      if (activeSpot && isOnline) {
        await onLogSpeedReport({
          hotspotId: activeSpot.id,
          cityId: selectedCityId,
          downloadMbps: cappedMbps,
          uploadMbps: estUpload,
          pingMs: minPing,
        });
        setSpeedNotice(`Speed check saved & averaged into ${activeSpot.venueName}.`);
      }
    } catch {
      setSpeedNotice('Live speed probe requires an active connection.');
    } finally {
      setTestingSpeed(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!venueName.trim() || !ssid.trim() || submittingSpot) return;
    setSubmittingSpot(true);
    try {
      await onCreateHotspot({
        cityId: selectedCityId,
        venueName: venueName.trim(),
        venueType,
        ssid: ssid.trim(),
        password: hasPassword ? password.trim() || 'Ask Staff' : 'Open Network',
        hasPassword,
        downloadMbps: Math.max(1, Number(dlEst) || 35),
        uploadMbps: Math.max(1, Number(ulEst) || 12),
        pingMs: Math.max(2, Number(pingEst) || 20),
        notes: notes.trim(),
      });
      setVenueName('');
      setSsid('');
      setPassword('');
      setNotes('');
      setAddOpen(false);
    } finally {
      setSubmittingSpot(false);
    }
  };

  const handleBuyEsim = async (plan: EsimPlanItem) => {
    setEsimError(null);
    if (walletBalanceUsd < plan.priceUsd) {
      setEsimError(
        `Add $${(plan.priceUsd - walletBalanceUsd).toFixed(2)} to your Spending Wallet to activate ${plan.carrier}.`
      );
      return;
    }
    setEsimBusyId(plan.id);
    try {
      const res = await onPurchaseEsim(plan);
      setActiveEsimReceipt({ plan, activationCode: res.activationCode });
    } catch (err) {
      setEsimError(err instanceof Error ? err.message : 'Unable to provision eSIM.');
    } finally {
      setEsimBusyId(null);
    }
  };

  // Spatial pin projections around activeCity.center on clean 320x180 SVG viewport
  const projectedPins = useMemo(() => {
    return cityHotspots.map((spot) => {
      const dLng = (spot.lng - activeCity.center.lng) * 900;
      const dLat = (activeCity.center.lat - spot.lat) * 900;
      const x = Math.min(296, Math.max(24, 160 + dLng));
      const y = Math.min(156, Math.max(24, 90 + dLat));
      return { spot, x, y };
    });
  }, [cityHotspots, activeCity.center.lat, activeCity.center.lng]);

  return (
    <div className="space-y-6">
      {/* Live Browser Speed Test & Telemetry Header */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <span>Live Connection Speed Test</span>
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                Measures real throughput &amp; ping, then crowdsources results to{' '}
                {activeSpot ? activeSpot.venueName : activeCity.city}.
              </p>
            </div>
            <button
              type="button"
              onClick={runLiveSpeedTest}
              disabled={testingSpeed || !isOnline}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {testingSpeed ? 'Probing 512KB...' : 'Run Speed Test'}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-2 border-t border-neutral-100 dark:border-orange-500/15">
            <div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Download</div>
              <div className="text-base font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
                {speedResult ? `${speedResult.downloadMbps}` : activeSpot ? `${activeSpot.downloadMbps}` : '--'}
                <span className="text-[11px] font-normal text-neutral-500 ml-0.5">Mbps</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Upload Est.</div>
              <div className="text-base font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
                {speedResult ? `${speedResult.uploadMbps}` : activeSpot ? `${activeSpot.uploadMbps}` : '--'}
                <span className="text-[11px] font-normal text-neutral-500 ml-0.5">Mbps</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Ping</div>
              <div className="text-base font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                {speedResult ? `${speedResult.pingMs}` : activeSpot ? `${activeSpot.pingMs}` : '--'}
                <span className="text-[11px] font-normal text-neutral-500 ml-0.5">ms</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Jitter</div>
              <div className="text-base font-bold font-mono tabular-nums text-neutral-950 dark:text-white mt-0.5">
                {speedResult ? `${speedResult.jitterMs}` : '--'}
                <span className="text-[11px] font-normal text-neutral-500 ml-0.5">ms</span>
              </div>
            </div>
          </div>

          {speedResult && (
            <div className="text-xs text-neutral-600 dark:text-neutral-300 flex flex-wrap items-center gap-2 pt-1">
              <span>Link: {speedResult.effectiveType}</span>
              <span aria-hidden="true">·</span>
              <span>
                {speedResult.downloadMbps >= 25
                  ? '4K Streaming & HD Calls Ready'
                  : speedResult.downloadMbps >= 8
                    ? 'HD Video & Maps Ready'
                    : 'Messaging & Lite Browsing'}
              </span>
            </div>
          )}
          {speedNotice && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {speedNotice}
            </p>
          )}
        </div>

        {/* Crowdsourced Wi-Fi Pin Map Preview */}
        <div className="lg:col-span-7 p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                {activeCity.city} Hotspot Radar Map ({cityHotspots.length} Verified)
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Select any pin to reveal SSID credentials, average Mbps, and navigation coordinates.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAddOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-orange-500/40 bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-300 text-xs font-semibold hover:bg-orange-100 dark:hover:bg-orange-500/20 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Share Hotspot</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-7 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black overflow-hidden">
              <svg viewBox="0 0 320 180" className="w-full h-44">
                <circle cx="160" cy="90" r="72" fill="none" stroke="currentColor" className="text-neutral-200 dark:text-neutral-800" strokeDasharray="3 3" />
                <circle cx="160" cy="90" r="42" fill="none" stroke="currentColor" className="text-neutral-200 dark:text-neutral-800" strokeDasharray="3 3" />
                <line x1="160" y1="10" x2="160" y2="170" stroke="currentColor" className="text-neutral-200 dark:text-neutral-900" />
                <line x1="20" y1="90" x2="300" y2="90" stroke="currentColor" className="text-neutral-200 dark:text-neutral-900" />
                <text x="160" y="94" textAnchor="middle" className="fill-neutral-400 text-[9px] font-mono">
                  {activeCity.city} Hub
                </text>
                {projectedPins.map(({ spot, x, y }) => {
                  const isSel = activeSpot?.id === spot.id;
                  return (
                    <g
                      key={spot.id}
                      onClick={() => setSelectedSpotId(spot.id)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={x}
                        cy={y}
                        r={isSel ? 9 : 6}
                        className={
                          isSel
                            ? 'fill-orange-600 stroke-white dark:stroke-black'
                            : 'fill-neutral-800 dark:fill-orange-400/80 stroke-white dark:stroke-black'
                        }
                        strokeWidth={2}
                      />
                      <text
                        x={x}
                        y={y - 11}
                        textAnchor="middle"
                        className="fill-neutral-800 dark:fill-neutral-200 text-[8.5px] font-semibold"
                      >
                        {spot.venueName.split(' ').slice(0, 2).join(' ')}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="md:col-span-5 space-y-2.5 text-xs">
              {activeSpot ? (
                <>
                  <div className="font-bold text-sm text-neutral-950 dark:text-white">
                    {activeSpot.venueName}
                  </div>
                  <div className="text-neutral-500 dark:text-neutral-400">
                    {VENUE_LABELS[activeSpot.venueType]} ·{' '}
                    <span className="font-mono tabular-nums">{activeSpot.downloadMbps} Mbps</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 space-y-1 font-mono text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-500">SSID:</span>
                      <span className="font-semibold text-neutral-950 dark:text-white truncate">
                        {activeSpot.ssid}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-500">Pass:</span>
                      <span className="font-semibold text-orange-700 dark:text-orange-300 truncate">
                        {activeSpot.password}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => copyCredentials(activeSpot)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-neutral-900 dark:bg-orange-600 text-white font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === activeSpot.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Login</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onDirectionsTo(activeSpot.venueName, {
                          lat: activeSpot.lat,
                          lng: activeSpot.lng,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-orange-500/30 text-neutral-800 dark:text-neutral-200 font-semibold hover:border-orange-500 cursor-pointer whitespace-nowrap"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>Directions</span>
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-neutral-500">No hotspots match this filter yet.</p>
              )}
            </div>
          </div>

          {/* Verified Charging & Power Spot Finder */}
          {(() => {
            const chargingSpots = ESSENTIAL_FACILITIES.filter(
              (f) => f.cityId === selectedCityId && f.category === 'charging'
            );
            if (chargingSpots.length === 0) return null;
            return (
              <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-neutral-900 dark:text-white inline-flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-500" />
                    <span>Verified USB-C &amp; AC Charging Spots · {activeCity.city}</span>
                  </span>
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Also pinned on Global Maps
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {chargingSpots.map((spot) => (
                    <div
                      key={spot.id}
                      className="p-3 rounded-lg border border-amber-300/60 dark:border-amber-500/25 bg-amber-50/40 dark:bg-amber-950/15 flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-semibold text-neutral-950 dark:text-white truncate">
                          {spot.name}
                        </div>
                        <div className="text-[11px] text-neutral-600 dark:text-neutral-300">
                          {spot.addressHint} · {spot.hours} · {spot.feeLabel}
                        </div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                          {spot.accessNote}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDirectionsTo(spot.name, spot.coordinates)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-300 dark:border-orange-500/30 bg-white dark:bg-black text-neutral-800 dark:text-neutral-200 text-[11px] font-semibold hover:border-orange-500 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Navigation className="w-3 h-3 text-orange-500" />
                        <span>Route</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Add Crowdsourced Hotspot Form */}
      {addOpen && (
        <form
          onSubmit={handleCreateSubmit}
          className="p-5 rounded-xl border border-orange-300 dark:border-orange-500/30 bg-white/95 dark:bg-neutral-950/95 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
              Contribute Free Wi-Fi Hotspot · {activeCity.city}
            </h4>
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="text-neutral-400 hover:text-neutral-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                Venue Name
              </label>
              <input
                type="text"
                required
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="e.g. Connect Cafe Central"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                Venue Type
              </label>
              <select
                value={venueType}
                onChange={(e) => setVenueType(e.target.value as WifiVenueType)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              >
                {Object.entries(VENUE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                Network Name (SSID)
              </label>
              <input
                type="text"
                required
                value={ssid}
                onChange={(e) => setSsid(e.target.value)}
                placeholder="e.g. ConnectCafe_5G"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                Password Policy
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHasPassword(true)}
                  className={`flex-1 py-2 rounded-lg border font-medium cursor-pointer ${
                    hasPassword
                      ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300'
                      : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  Password
                </button>
                <button
                  type="button"
                  onClick={() => setHasPassword(false)}
                  className={`flex-1 py-2 rounded-lg border font-medium cursor-pointer ${
                    !hasPassword
                      ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300'
                      : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  Open Portal
                </button>
              </div>
            </div>
            <div>
              <label className="block text-neutral-500 dark:text-neutral-400 mb-1">
                {hasPassword ? 'Wi-Fi Password' : 'Portal Note'}
              </label>
              <input
                type="text"
                disabled={!hasPassword}
                value={hasPassword ? password : 'Open Network'}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password or hint"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white disabled:opacity-60"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-neutral-500 dark:text-neutral-400 mb-1">DL Mbps</label>
                <input
                  type="number"
                  min={1}
                  value={dlEst}
                  onChange={(e) => setDlEst(e.target.value)}
                  className="w-full px-2 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black font-mono text-neutral-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-neutral-500 dark:text-neutral-400 mb-1">UL Mbps</label>
                <input
                  type="number"
                  min={1}
                  value={ulEst}
                  onChange={(e) => setUlEst(e.target.value)}
                  className="w-full px-2 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black font-mono text-neutral-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-neutral-500 dark:text-neutral-400 mb-1">Ping ms</label>
                <input
                  type="number"
                  min={1}
                  value={pingEst}
                  onChange={(e) => setPingEst(e.target.value)}
                  className="w-full px-2 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black font-mono text-neutral-950 dark:text-white"
                />
              </div>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional tip: power outlets, quiet seating, time limit..."
              className="flex-1 px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={submittingSpot}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {submittingSpot ? 'Saving...' : 'Publish Hotspot'}
            </button>
          </div>
        </form>
      )}

      {/* Hotspot Directory + Filter */}
      <section className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
            Crowdsourced Free Wi-Fi Directory · {activeCity.city}
          </h3>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
            <button
              type="button"
              onClick={() => setVenueFilter('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                venueFilter === 'all'
                  ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              All Spots
            </button>
            {(['cafe', 'coworking', 'airport', 'library', 'public_square'] as const).map((vt) => (
              <button
                key={vt}
                type="button"
                onClick={() => setVenueFilter(vt)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  venueFilter === vt
                    ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {VENUE_LABELS[vt]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {cityHotspots.map((spot) => {
            const canDelete =
              !spot.isCurated && (spot.authorUid === currentUserUid || isAdmin);
            return (
              <div
                key={spot.id}
                onClick={() => setSelectedSpotId(spot.id)}
                className={`p-4 rounded-xl border transition-colors cursor-pointer space-y-2.5 ${
                  activeSpot?.id === spot.id
                    ? 'border-orange-500 bg-orange-50/40 dark:bg-orange-500/10'
                    : 'border-neutral-200 dark:border-orange-500/15 bg-neutral-50/70 dark:bg-black/60 hover:border-orange-400'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-sm text-neutral-950 dark:text-white flex items-center gap-1.5">
                      <Wifi className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />
                      <span>{spot.venueName}</span>
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                      {VENUE_LABELS[spot.venueType]} · Added by {spot.authorName}
                    </div>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void onDeleteHotspot(spot.id);
                      }}
                      className="text-neutral-400 hover:text-red-500 cursor-pointer"
                      aria-label="Delete hotspot"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs pt-1 border-t border-neutral-200/70 dark:border-neutral-800">
                  <span className="font-mono text-neutral-800 dark:text-neutral-200 flex items-center gap-1">
                    {spot.hasPassword ? (
                      <Lock className="w-3 h-3 text-orange-500" />
                    ) : (
                      <Unlock className="w-3 h-3 text-emerald-500" />
                    )}
                    <span className="truncate max-w-[140px]">{spot.ssid}</span>
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    {spot.downloadMbps} Mbps · {spot.pingMs}ms
                  </span>
                </div>

                <div className="text-[11px] text-neutral-600 dark:text-neutral-400 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <KeyRound className="w-3 h-3 text-neutral-400" />
                    <span>{spot.password}</span>
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void copyCredentials(spot);
                    }}
                    className="text-orange-600 dark:text-orange-400 font-semibold hover:underline cursor-pointer"
                  >
                    {copiedId === spot.id ? 'Copied' : 'Copy'}
                  </button>
                </div>

                {spot.notes && (
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400 leading-relaxed">
                    {spot.notes}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Instant eSIM Top-Up Store */}
      <section className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-orange-600 dark:text-orange-400" />
              <span>Instant eSIM Data Top-Up · {activeCity.country}</span>
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              Zero physical SIM swap. Activate directly from your VoyaGlobal Spending Wallet (${walletBalanceUsd.toFixed(2)} available).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 p-0.5 bg-neutral-50 dark:bg-black text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setEsimScope('city_and_global')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                  esimScope === 'city_and_global'
                    ? 'bg-orange-600 text-white'
                    : 'text-neutral-600 dark:text-neutral-300'
                }`}
              >
                {activeCity.country} + Global
              </button>
              <button
                type="button"
                onClick={() => setEsimScope('all_global')}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                  esimScope === 'all_global'
                    ? 'bg-orange-600 text-white'
                    : 'text-neutral-600 dark:text-neutral-300'
                }`}
              >
                All Worldwide Packs
              </button>
            </div>
            <OfflineBadge label="Offline QR Ready" compact />
          </div>
        </div>

        {esimError && (
          <div className="p-3 rounded-lg border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-xs text-red-700 dark:text-red-300">
            {esimError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {cityEsims.map((plan) => (
            <div
              key={plan.id}
              className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-xs font-medium text-orange-600 dark:text-orange-400">
                  {plan.regionLabel} · {plan.networkSpeed}
                </div>
                <div className="font-display text-base font-bold text-neutral-950 dark:text-white mt-0.5">
                  {plan.carrier}
                </div>
                <div className="text-xs text-neutral-600 dark:text-neutral-300 mt-1">
                  {plan.dataLabel} · {plan.validityDays} Days Validity
                  {plan.hotspotAllowed ? ' · Tethering Included' : ''}
                </div>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-neutral-200/70 dark:border-neutral-800">
                <span className="text-lg font-bold font-mono tabular-nums text-neutral-950 dark:text-white">
                  ${plan.priceUsd.toFixed(2)}
                </span>
                <button
                  type="button"
                  disabled={esimBusyId === plan.id}
                  onClick={() => void handleBuyEsim(plan)}
                  className="px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {esimBusyId === plan.id ? 'Provisioning...' : 'Top-Up eSIM'}
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-xs">
          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200/80 dark:border-neutral-800">
            <div className="font-semibold text-neutral-950 dark:text-white">
              1. Keep Primary SIM for OTPs
            </div>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
              Leave your home SIM active for incoming bank &amp; 2FA SMS only, with data switching turned off.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200/80 dark:border-neutral-800">
            <div className="font-semibold text-neutral-950 dark:text-white">
              2. Assign eSIM as Data Line
            </div>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
              Scan the SM-DP+ code in Cellular / SIM Manager and set VoyaGlobal eSIM as your default Mobile Data line.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200/80 dark:border-neutral-800">
            <div className="font-semibold text-neutral-950 dark:text-white">
              3. Enable Data Roaming on eSIM
            </div>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
              Toggle Data Roaming ON exclusively for the travel eSIM profile to attach immediately upon landing in {activeCity.country}.
            </p>
          </div>
        </div>
      </section>

      {/* eSIM QR Activation Modal */}
      {activeEsimReceipt && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-orange-500/30 bg-white dark:bg-neutral-950 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-sm">
                <ShieldCheck className="w-5 h-5" />
                <span>eSIM Provisioned &amp; Ready</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveEsimReceipt(null)}
                className="text-neutral-400 hover:text-neutral-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <h4 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                {activeEsimReceipt.plan.carrier} · {activeEsimReceipt.plan.dataLabel}
              </h4>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                Go to Settings &gt; Cellular / SIM Manager &gt; Add eSIM and enter the SM-DP+ code below.
              </p>
            </div>
            <div className="p-4 rounded-xl bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-neutral-800 space-y-2 text-center">
              <div className="flex justify-center">
                <OfflineBadge label="Saved Offline for Airport Arrival" compact />
              </div>
              <QrCode className="w-16 h-16 mx-auto text-neutral-900 dark:text-orange-400" />
              <div className="text-[11px] text-neutral-500">SM-DP+ Activation Reference</div>
              <div className="font-mono text-xs font-bold text-neutral-950 dark:text-white break-all">
                {activeEsimReceipt.activationCode}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveEsimReceipt(null)}
              className="w-full py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
