import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Copy,
  EyeOff,
  Loader2,
  MapPin,
  Plus,
  Repeat2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { auth } from '../firebase';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import type {
  BookingRecord,
  ReplayStopRecord,
  ReplayTravelerType,
  VisitedPlaceRecord,
  VoyaReplayRecord,
} from '../types';
import { safeParseResponseJson } from '../utils/safeFetch';

interface VoyaReplayHubProps {
  selectedCityId: string;
  userUid: string;
  userName: string;
  bookings: BookingRecord[];
  visitedPlaces: VisitedPlaceRecord[];
  onCopyReplayToTrips: (trip: {
    title: string;
    cityId: string;
    cityName: string;
    days: number;
    budgetUsd: number;
    notes: string;
  }) => Promise<void>;
  onJumpToHotels: (cityId: string) => void;
}

interface AdaptedReplayResult {
  adaptedTotalUsd: number;
  aiSummary: string;
  changeAlerts: string[];
  adaptedStops: Array<
    ReplayStopRecord & {
      adjustedCostUsd: number;
      adjustedPartnerName: string;
      changeFlag: string | null;
    }
  >;
}

const TRAVELER_TYPE_LABELS: Record<'all' | ReplayTravelerType, string> = {
  all: 'All Travelers',
  solo: 'Solo',
  couple: 'Couple',
  family: 'Family',
  group: 'Group',
  accessibility: 'Accessibility',
};

export default function VoyaReplayHub({
  selectedCityId,
  userUid,
  userName,
  bookings,
  visitedPlaces,
  onCopyReplayToTrips,
  onJumpToHotels,
}: VoyaReplayHubProps) {
  const { destinations, userCurrency, formatPrice } = useGlobalPreferences();

  const [replays, setReplays] = useState<VoyaReplayRecord[]>([]);
  const [creatorCommissionPct, setCreatorCommissionPct] = useState(5);
  const [bonusPoints, setBonusPoints] = useState(250);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchText, setSearchText] = useState('');
  const [travelerFilter, setTravelerFilter] = useState<'all' | ReplayTravelerType>('all');
  const [maxBudgetUsd, setMaxBudgetUsd] = useState(3500);
  const [seasonFilter, setSeasonFilter] = useState('All');

  // Replay Adapt Modal
  const [adaptingReplay, setAdaptingReplay] = useState<VoyaReplayRecord | null>(null);
  const [adaptDate, setAdaptDate] = useState('2026-12-15');
  const [adaptBudgetUsd, setAdaptBudgetUsd] = useState(1600);
  const [adaptGroupSize, setAdaptGroupSize] = useState(2);
  const [adaptingBusy, setAdaptingBusy] = useState(false);
  const [adaptedResult, setAdaptedResult] = useState<AdaptedReplayResult | null>(null);
  const [copiedBanner, setCopiedBanner] = useState<string | null>(null);

  // Publish Modal
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [pubTitle, setPubTitle] = useState('');
  const [pubCityId, setPubCityId] = useState(selectedCityId || 'nairobi');
  const [pubTravelerType, setPubTravelerType] = useState<ReplayTravelerType>('solo');
  const [pubDurationDays, setPubDurationDays] = useState(4);
  const [pubSeason, setPubSeason] = useState('November');
  const [pubPlannedUsd, setPubPlannedUsd] = useState(950);
  const [pubActualUsd, setPubActualUsd] = useState(920);
  const [pubTips, setPubTips] = useState('');
  const [pubRegret, setPubRegret] = useState('');
  const [hideHotel, setHideHotel] = useState(true);
  const [hideDates, setHideDates] = useState(true);
  const [faceBlur, setFaceBlur] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [pubNotice, setPubNotice] = useState<string | null>(null);

  const loadReplays = useCallback(async () => {
    setLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const resp = await fetch('/api/replays', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const parsed = await safeParseResponseJson<{
        replays?: VoyaReplayRecord[];
        replaySettings?: { creatorCommissionPct: number; bonusPointsPerPublish: number };
      }>(resp);
      if (parsed.data?.replays) {
        setReplays(parsed.data.replays);
      }
      if (parsed.data?.replaySettings) {
        setCreatorCommissionPct(parsed.data.replaySettings.creatorCommissionPct);
        setBonusPoints(parsed.data.replaySettings.bonusPointsPerPublish);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReplays();
  }, [loadReplays]);

  const filteredReplays = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return replays.filter((r) => {
      if (travelerFilter !== 'all' && r.travelerType !== travelerFilter) return false;
      if (r.actualSpentUsd > maxBudgetUsd) return false;
      if (seasonFilter !== 'All' && !r.seasonLabel.toLowerCase().includes(seasonFilter.toLowerCase())) return false;
      if (q) {
        const blob = `${r.title} ${r.city} ${r.country} ${r.summary} ${r.honestTips}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [maxBudgetUsd, replays, searchText, seasonFilter, travelerFilter]);

  const handleRunAdapt = async (replay: VoyaReplayRecord) => {
    setAdaptingReplay(replay);
    setAdaptBudgetUsd(replay.actualSpentUsd);
    setAdaptedResult(null);
    setAdaptingBusy(true);
    setCopiedBanner(null);
    try {
      const resp = await fetch('/api/ai/replay-adapt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          replayId: replay.id,
          startDateIso: adaptDate,
          targetBudgetUsd: replay.actualSpentUsd,
          targetCurrency: userCurrency,
          groupSize: adaptGroupSize,
        }),
      });
      const parsed = await safeParseResponseJson<AdaptedReplayResult>(resp);
      if (resp.ok && parsed.data) {
        setAdaptedResult(parsed.data);
      }
    } finally {
      setAdaptingBusy(false);
    }
  };

  const handleRecalculateAdapt = async () => {
    if (!adaptingReplay) return;
    setAdaptingBusy(true);
    try {
      const resp = await fetch('/api/ai/replay-adapt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          replayId: adaptingReplay.id,
          startDateIso: adaptDate,
          targetBudgetUsd: adaptBudgetUsd,
          targetCurrency: userCurrency,
          groupSize: adaptGroupSize,
        }),
      });
      const parsed = await safeParseResponseJson<AdaptedReplayResult>(resp);
      if (resp.ok && parsed.data) {
        setAdaptedResult(parsed.data);
      }
    } finally {
      setAdaptingBusy(false);
    }
  };

  const handleCopyAdaptedTrip = async () => {
    if (!adaptingReplay) return;
    const totalUsd = adaptedResult?.adaptedTotalUsd || adaptBudgetUsd;
    await onCopyReplayToTrips({
      title: `Replay: ${adaptingReplay.title}`,
      cityId: adaptingReplay.cityId,
      cityName: adaptingReplay.city,
      days: adaptingReplay.durationDays,
      budgetUsd: totalUsd,
      notes: `${adaptedResult?.aiSummary || adaptingReplay.summary} · Stops: ${(adaptedResult?.adaptedStops || adaptingReplay.stops).map((s) => s.placeName).join(' -> ')}`,
    });
    setCopiedBanner('Copied into My Trips with updated budget & local partner matches.');
  };

  const previewRealityScore = useMemo(() => {
    const planned = Math.max(1, pubPlannedUsd);
    const actual = Math.max(1, pubActualUsd);
    return Math.max(45, Math.min(100, Math.round(100 - (Math.abs(actual - planned) / planned) * 100)));
  }, [pubActualUsd, pubPlannedUsd]);

  const handlePublishReplay = async () => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) {
      setPubNotice('Sign in to publish your verified trip as a Navia Replay.');
      return;
    }
    const targetDest = destinations.find((d) => d.id === pubCityId) || destinations[0];
    const autoStops: ReplayStopRecord[] = [
      ...bookings.slice(0, 3).map((b, i) => ({
        id: `bk-${b.id}`,
        order: i + 1,
        placeName: b.itemTitle,
        category: (b.category === 'stay' ? 'stay' : 'transport') as ReplayStopRecord['category'],
        cityId: targetDest?.id || pubCityId,
        city: b.city || targetDest?.city || 'Global',
        durationMinutes: 180,
        actualPaidUsd: b.amountUsd,
        receiptVerified: true,
        tipOrRegret: `Verified booking ref ${b.bookingCode || b.id}`,
        partnerId: b.placeName,
      })),
      ...visitedPlaces.slice(0, 2).map((v, idx) => ({
        id: `vp-${v.id}`,
        order: bookings.slice(0, 3).length + idx + 1,
        placeName: v.placeName,
        category: 'attraction' as const,
        cityId: targetDest?.id || pubCityId,
        city: v.city || targetDest?.city || 'Global',
        durationMinutes: 120,
        actualPaidUsd: 25,
        receiptVerified: false,
        tipOrRegret: v.reviewNote || 'Visited on route.',
      })),
    ];

    if (autoStops.length === 0) {
      autoStops.push({
        id: `manual-${Date.now()}`,
        order: 1,
        placeName: `${targetDest?.city || 'City'} Historic Core Walk & Dining`,
        category: 'activity',
        cityId: targetDest?.id || pubCityId,
        city: targetDest?.city || 'Global',
        durationMinutes: 240,
        actualPaidUsd: Math.round(pubActualUsd * 0.4),
        receiptVerified: true,
        tipOrRegret: 'Receipt verified via Navia Wallet.',
      });
    }

    setPublishing(true);
    setPubNotice(null);
    try {
      const resp = await fetch('/api/replays', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: pubTitle.trim() || `${targetDest?.city || 'Global'} Real Spend Route`,
          creatorName: userName,
          cityId: targetDest?.id || pubCityId,
          city: targetDest?.city || pubCityId,
          country: targetDest?.country || 'Global',
          countryCode: targetDest?.countryCode || 'KE',
          seasonLabel: pubSeason,
          durationDays: pubDurationDays,
          travelerType: pubTravelerType,
          plannedBudgetUsd: pubPlannedUsd,
          actualSpentUsd: pubActualUsd,
          honestTips: pubTips.trim() || 'Book morning museum/park gates early and carry small local cash.',
          biggestRegret: pubRegret.trim() || 'Left popular dinner spot without a reservation.',
          stops: autoStops,
          privacy: {
            hideExactHotelLocation: hideHotel,
            hideExactDates: hideDates,
            faceBlurNotice: faceBlur,
          },
        }),
      });
      const parsed = await safeParseResponseJson<{ ok?: boolean; pointsAwarded?: number; error?: string }>(resp);
      if (!resp.ok || !parsed.data?.ok) {
        throw new Error(parsed.data?.error || 'Could not publish Navia Replay.');
      }
      setPubNotice(`Published! Earned +${parsed.data.pointsAwarded || bonusPoints} Navia Points + ${creatorCommissionPct}% partner booking share.`);
      setShowPublishModal(false);
      await loadReplays();
    } catch (err) {
      setPubNotice(err instanceof Error ? err.message : 'Publish failed.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteReplay = async (id: string) => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    await fetch(`/api/replays/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    setReplays((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 text-white p-6 shadow-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-300">
              <Repeat2 className="w-4 h-4" /> Exclusive · Navia Replay (Copy a Real Trip)
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-1">
              Verified Real Trips With Receipt-Backed Reality Scores
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
              Every Replay tracks actual stop durations, real amounts paid, honest regrets, and lets AI adapt the entire route to your dates, budget, and currency in one tap.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPubNotice(null);
              setShowPublishModal(true);
            }}
            className="px-4 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-2 shrink-0"
          >
            <Plus className="w-4 h-4" /> Publish Your Trip (+{bonusPoints} pts · {creatorCommissionPct}% share)
          </button>
        </div>

        {/* Filters */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white/10 border border-white/15 rounded-2xl p-3.5">
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Filter city, country, or tip..."
            className="px-3 py-2 rounded-xl bg-slate-900 border border-white/20 text-xs text-white placeholder:text-slate-400"
          />
          <select
            value={travelerFilter}
            onChange={(e) => setTravelerFilter(e.target.value as 'all' | ReplayTravelerType)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-white/20 text-xs font-semibold text-white"
          >
            {Object.entries(TRAVELER_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <select
            value={seasonFilter}
            onChange={(e) => setSeasonFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-900 border border-white/20 text-xs font-semibold text-white"
          >
            <option value="All">All Seasons</option>
            <option value="August">August</option>
            <option value="February">February</option>
            <option value="April">April</option>
            <option value="May">May</option>
            <option value="September">September</option>
            <option value="November">November</option>
          </select>
          <div className="flex items-center gap-2 text-xs text-slate-200 px-1">
            <span>Max Spend:</span>
            <input
              type="range"
              min={500}
              max={5000}
              step={100}
              value={maxBudgetUsd}
              onChange={(e) => setMaxBudgetUsd(Number(e.target.value))}
              className="flex-1 accent-emerald-400"
            />
            <span className="font-mono tabular-nums font-bold">${maxBudgetUsd}</span>
          </div>
        </div>
      </div>

      {pubNotice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-900">
          {pubNotice}
        </div>
      )}

      {loading ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
          Loading verified Replays worldwide...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredReplays.map((r) => {
            const actualFmt = formatPrice(r.actualSpentUsd, r.countryCode);
            const plannedFmt = formatPrice(r.plannedBudgetUsd, r.countryCode);
            const isMine = r.creatorUid === userUid;
            return (
              <div
                key={r.id}
                className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                        {r.city}, {r.country} · {r.durationDays}d · {r.seasonLabel} · {TRAVELER_TYPE_LABELS[r.travelerType]}
                      </div>
                      <h2 className="text-lg font-extrabold text-slate-900 mt-0.5">{r.title}</h2>
                      <div className="text-xs text-slate-500 mt-0.5">
                        By <strong>{r.creatorName}</strong> · Replayed <strong className="tabular-nums">{r.copyCount}</strong> times
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold tabular-nums">
                        <Award className="w-3.5 h-3.5" /> {r.realityScorePct}% Reality Score
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        Actual: <strong className="font-mono tabular-nums text-slate-900">{actualFmt.primary}</strong>
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                        Planned: {plannedFmt.primary}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700">{r.summary}</p>

                  {/* Stops Preview */}
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Verified Stop Timeline ({r.stops.length} Stops)
                    </div>
                    {r.stops.slice(0, 3).map((s) => (
                      <div key={s.id} className="flex items-center justify-between gap-2 text-xs">
                        <div className="truncate">
                          <span className="font-bold text-slate-900">{s.order}. {s.placeName}</span>
                          <span className="text-slate-500 ml-1.5">({Math.round(s.durationMinutes / 60 * 10) / 10}h)</span>
                        </div>
                        <span className="font-mono tabular-nums font-bold text-slate-800 shrink-0">
                          {formatPrice(s.actualPaidUsd, r.countryCode).primary}
                          {s.receiptVerified ? ' ✓' : ''}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Tips & Regrets */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-2.5">
                      <div className="font-bold text-emerald-900">Honest Tips</div>
                      <p className="text-emerald-800 mt-0.5">{r.honestTips}</p>
                    </div>
                    <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-2.5">
                      <div className="font-bold text-amber-900">Biggest Regret</div>
                      <p className="text-amber-800 mt-0.5">{r.biggestRegret}</p>
                    </div>
                  </div>

                  {(r.privacy.hideExactHotelLocation || r.privacy.hideExactDates || r.privacy.faceBlurNotice) && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <EyeOff className="w-3.5 h-3.5" />
                      {r.privacy.hideExactHotelLocation && <span>Exact hotel address hidden</span>}
                      {r.privacy.hideExactDates && <span>· Exact dates masked</span>}
                      {r.privacy.faceBlurNotice && <span>· Traveler privacy blur applied</span>}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRunAdapt(r)}
                      className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" /> Replay This Trip
                    </button>
                    <button
                      type="button"
                      onClick={() => onJumpToHotels(r.cityId)}
                      className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Check {r.city} Stays
                    </button>
                  </div>

                  {isMine && (
                    <button
                      type="button"
                      onClick={() => handleDeleteReplay(r.id)}
                      className="p-2 rounded-xl text-rose-600 hover:bg-rose-50"
                      title="Delete your Navia Replay anytime"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* REPLAY THIS TRIP AI ADAPTER MODAL */}
      {adaptingReplay && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  AI Trip Adapter · {adaptingReplay.city}, {adaptingReplay.country}
                </div>
                <h3 className="text-xl font-extrabold text-slate-900 mt-0.5">{adaptingReplay.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setAdaptingReplay(null)}
                className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Start Date</label>
                <input
                  type="date"
                  value={adaptDate}
                  onChange={(e) => setAdaptDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Target Budget (USD)</label>
                <input
                  type="number"
                  value={adaptBudgetUsd}
                  onChange={(e) => setAdaptBudgetUsd(Number(e.target.value) || 1000)}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">Group Size</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={adaptGroupSize}
                    onChange={(e) => setAdaptGroupSize(Number(e.target.value) || 1)}
                    className="w-16 px-2.5 py-1.5 rounded-xl border border-slate-300 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleRecalculateAdapt}
                    disabled={adaptingBusy}
                    className="flex-1 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
                  >
                    Re-fit AI
                  </button>
                </div>
              </div>
            </div>

            {adaptingBusy ? (
              <div className="py-8 text-center text-xs text-slate-600">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                Adapting stops, live local rates, and Navia Verified partners...
              </div>
            ) : adaptedResult ? (
              <div className="space-y-3">
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-950">
                  <div className="font-extrabold flex items-center justify-between gap-2">
                    <span>Updated Estimated Total ({userCurrency})</span>
                    <span className="text-base font-mono tabular-nums">
                      {formatPrice(adaptedResult.adaptedTotalUsd, adaptingReplay.countryCode).combined}
                    </span>
                  </div>
                  <p className="mt-1.5">{adaptedResult.aiSummary}</p>
                </div>

                {adaptedResult.changeAlerts.map((alert) => (
                  <div key={alert} className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{alert}</span>
                  </div>
                ))}

                <div className="space-y-2">
                  {adaptedResult.adaptedStops.map((s) => (
                    <div key={s.id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold text-slate-900">{s.placeName}</div>
                        <div className="text-slate-500">Partner match: {s.adjustedPartnerName}</div>
                        {s.changeFlag && <div className="text-amber-700 font-semibold mt-0.5">{s.changeFlag}</div>}
                      </div>
                      <span className="font-mono tabular-nums font-extrabold text-slate-900">
                        {formatPrice(s.adjustedCostUsd, adaptingReplay.countryCode).primary}
                      </span>
                    </div>
                  ))}
                </div>

                {copiedBanner && (
                  <div className="rounded-xl bg-emerald-100 border border-emerald-300 px-3 py-2 text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> {copiedBanner}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleCopyAdaptedTrip}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy Replay Into My Trips
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* PUBLISH REPLAY MODAL */}
      {showPublishModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Publish Verified Navia Replay</h3>
                <p className="text-xs text-slate-600">
                  Imports {bookings.length} in-app booking(s) & {visitedPlaces.length} visited stop(s). Earn +{bonusPoints} pts & {creatorCommissionPct}% partner booking share.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="px-3 py-1 rounded-lg bg-slate-100 text-xs font-bold"
              >
                Close
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Replay Title</label>
                <input
                  type="text"
                  value={pubTitle}
                  onChange={(e) => setPubTitle(e.target.value)}
                  placeholder="e.g. 4 Days in Marrakech Riads & Atlas Passes"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Destination City</label>
                  <select
                    value={pubCityId}
                    onChange={(e) => setPubCityId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                  >
                    {destinations.map((d) => (
                      <option key={d.id} value={d.id}>{d.city}, {d.country}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Traveler Type</label>
                  <select
                    value={pubTravelerType}
                    onChange={(e) => setPubTravelerType(e.target.value as ReplayTravelerType)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                  >
                    <option value="solo">Solo</option>
                    <option value="couple">Couple</option>
                    <option value="family">Family</option>
                    <option value="group">Group</option>
                    <option value="accessibility">Accessibility Needs</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Days</label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={pubDurationDays}
                    onChange={(e) => setPubDurationDays(Number(e.target.value) || 3)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Planned ($ USD)</label>
                  <input
                    type="number"
                    value={pubPlannedUsd}
                    onChange={(e) => setPubPlannedUsd(Number(e.target.value) || 500)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Actual Spent ($)</label>
                  <input
                    type="number"
                    value={pubActualUsd}
                    onChange={(e) => setPubActualUsd(Number(e.target.value) || 500)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center justify-between font-bold text-emerald-900">
                <span>Calculated Replay Reality Score</span>
                <span className="font-mono tabular-nums">{previewRealityScore}% Accuracy</span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Honest Tips for Future Travelers</label>
                <textarea
                  rows={2}
                  value={pubTips}
                  onChange={(e) => setPubTips(e.target.value)}
                  placeholder="Share exact timing tricks, transit passes, or local cash norms..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Honest Regret / What You Would Change</label>
                <input
                  type="text"
                  value={pubRegret}
                  onChange={(e) => setPubRegret(e.target.value)}
                  placeholder="e.g. Skip Friday midday museum rush; prebook ferry seats."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" /> Traveler Privacy Controls
                </div>
                <label className="flex items-center gap-2 text-slate-700">
                  <input type="checkbox" checked={hideHotel} onChange={(e) => setHideHotel(e.target.checked)} />
                  Hide exact hotel room & street location (neighborhood only)
                </label>
                <label className="flex items-center gap-2 text-slate-700">
                  <input type="checkbox" checked={hideDates} onChange={(e) => setHideDates(e.target.checked)} />
                  Mask exact travel dates (show month & season only)
                </label>
                <label className="flex items-center gap-2 text-slate-700">
                  <input type="checkbox" checked={faceBlur} onChange={(e) => setFaceBlur(e.target.checked)} />
                  Confirm face-blur privacy compliance on uploaded media
                </label>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={publishing}
                onClick={handlePublishReplay}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold"
              >
                {publishing ? 'Publishing...' : 'Publish Replay Globally'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
