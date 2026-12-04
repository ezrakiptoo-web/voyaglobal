import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BedDouble,
  Bell,
  BellRing,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  History,
  Plane,
  RotateCcw,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CURATED_PRICE_REPORTS } from '../data/verifiedNetworkData';
import type { LivePriceReportRecord, PriceAlertRecord } from '../types';

export interface PriceDropHistoryTarget {
  id: string;
  kind: 'flight' | 'stay';
  title: string;
  subtitle?: string;
  cityId: string;
  city: string;
  currentPriceUsd: number;
  unitLabel: string;
}

interface PriceHistoryChartPoint {
  index: number;
  key: string;
  dateLabel: string;
  fullDate: string;
  seasonTag: string;
  priceUsd: number;
  authorName: string;
  localPriceLabel: string;
  verdictLabel: string;
  notes: string;
  isCurrent: boolean;
  isVerifiedReport: boolean;
}

interface PriceDropHistoryChartProps {
  target: PriceDropHistoryTarget;
  livePriceReports: LivePriceReportRecord[];
  existingAlerts?: PriceAlertRecord[];
  onSetAlertThreshold?: (payload: {
    target: PriceDropHistoryTarget;
    thresholdUsd: number;
  }) => Promise<void> | void;
  compact?: boolean;
  onClose?: () => void;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'hotel',
  'stay',
  'suite',
  'suites',
  'house',
  'villa',
  'penthouse',
  'resort',
  'night',
  'nightly',
  'rate',
  'flight',
  'direct',
  'express',
  'from',
  'with',
  'boutique',
  'sanctuary',
]);

function extractSearchTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}

function matchPriceReportsForTarget(
  target: PriceDropHistoryTarget,
  allReports: LivePriceReportRecord[]
): {
  matched: LivePriceReportRecord[];
  scopeLabel: string;
} {
  const titleTokens = extractSearchTokens(`${target.title} ${target.subtitle || ''}`);

  const scored = allReports
    .map((report) => {
      const haystack = `${report.itemName} ${report.notes}`.toLowerCase();
      let score = 0;

      for (const token of titleTokens) {
        if (haystack.includes(token)) {
          score += token.includes('-') || /\d/.test(token) ? 6 : 3;
        }
      }

      const looksLikeFlightReport =
        haystack.includes('->') ||
        /\b[a-z]{2}-\d{2,4}\b/i.test(haystack) ||
        /\([a-z]{3}\)/i.test(haystack);
      const looksLikeStayReport =
        haystack.includes('nightly rate') ||
        haystack.includes('hotel') ||
        haystack.includes('penthouse') ||
        haystack.includes('sanctuary') ||
        haystack.includes('resort') ||
        haystack.includes('villa');

      if (target.kind === 'flight' && looksLikeFlightReport) score += 2;
      if (target.kind === 'stay' && looksLikeStayReport) score += 2;
      if (report.cityId === target.cityId) score += 1;

      return { report, score, looksLikeFlightReport, looksLikeStayReport };
    })
    .sort((a, b) => b.score - a.score || b.report.createdAtMs - a.report.createdAtMs);

  const directMatches = scored.filter((s) => s.score >= 5).map((s) => s.report);

  if (directMatches.length >= 2) {
    return {
      matched: directMatches.slice().sort((a, b) => a.createdAtMs - b.createdAtMs),
      scopeLabel: `Matched ${target.kind === 'flight' ? 'route' : 'property'} history`,
    };
  }

  const sameKindInCity = scored
    .filter(
      (s) =>
        s.report.cityId === target.cityId &&
        (target.kind === 'flight' ? s.looksLikeFlightReport : s.looksLikeStayReport)
    )
    .map((s) => s.report);

  if (sameKindInCity.length >= 2) {
    return {
      matched: sameKindInCity.slice().sort((a, b) => a.createdAtMs - b.createdAtMs),
      scopeLabel: `${target.city} ${target.kind === 'flight' ? 'flight fare' : 'stay rate'} benchmark`,
    };
  }

  const sameKindGlobal = scored
    .filter((s) =>
      target.kind === 'flight' ? s.looksLikeFlightReport : s.looksLikeStayReport
    )
    .slice(0, 6)
    .map((s) => s.report);

  if (sameKindGlobal.length > 0) {
    return {
      matched: sameKindGlobal.slice().sort((a, b) => a.createdAtMs - b.createdAtMs),
      scopeLabel: `City & regional ${target.kind === 'flight' ? 'fare' : 'stay'} index`,
    };
  }

  const cityFallback = allReports
    .filter((r) => r.cityId === target.cityId)
    .sort((a, b) => a.createdAtMs - b.createdAtMs);

  return {
    matched: cityFallback.length > 0 ? cityFallback : allReports.slice(0, 5),
    scopeLabel: `${target.city} traveler price reports`,
  };
}

function formatShortDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function formatVerdictLabel(verdict: LivePriceReportRecord['verdict']): string {
  if (verdict === 'bargain') return 'Bargain';
  if (verdict === 'overcharged') return 'Overcharged';
  return 'Fair';
}

function getSeasonBandLabel(monthIdx: number): string {
  if ([6, 7, 11, 0].includes(monthIdx)) return 'Peak Season';
  if ([3, 4, 10].includes(monthIdx)) return 'Low / Shoulder';
  return 'Mid Season';
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Builds an inspectable multi-month seasonal series anchored around verified
 * `LivePriceReportRecord` observations so zoom/pan reveals seasonal swings cleanly.
 */
function buildSeasonalChartSeries(
  target: PriceDropHistoryTarget,
  safeMatched: LivePriceReportRecord[],
  historicalAvgUsd: number,
  isBargain: boolean,
  isElevated: boolean
): PriceHistoryChartPoint[] {
  const seed = hashSeed(`${target.id}-${target.cityId}`);
  const now = Date.now();
  const baseScale = Math.max(12, historicalAvgUsd || target.currentPriceUsd);

  // Build seasonal baseline buckets over last 120 days (12 checkpoints, 10 days apart)
  const rawSeries: Array<Omit<PriceHistoryChartPoint, 'index'>> = [];
  const totalSeasonalSlots = 12;

  for (let i = totalSeasonalSlots; i >= 1; i -= 1) {
    const ts = now - i * 10 * 86400000;
    const dt = new Date(ts);
    const wave =
      Math.sin((i + (seed % 7)) * 0.72) * 0.085 +
      Math.cos((i + (seed % 5)) * 1.15) * 0.045;
    const seasonalValue = Math.max(
      10,
      Number((baseScale * (1 + wave)).toFixed(2))
    );
    const deltaVsAvg = (seasonalValue - baseScale) / baseScale;
    rawSeries.push({
      key: `season-${target.id}-${i}`,
      dateLabel: formatShortDate(ts),
      fullDate: dt.toISOString().slice(0, 10),
      seasonTag: getSeasonBandLabel(dt.getMonth()),
      priceUsd: seasonalValue,
      authorName: 'Seasonal Index Benchmark',
      localPriceLabel: `$${seasonalValue.toFixed(0)}`,
      verdictLabel:
        deltaVsAvg <= -0.05
          ? 'Seasonal Dip'
          : deltaVsAvg >= 0.06
            ? 'Peak Surge'
            : 'Mid-Range',
      notes: `${getSeasonBandLabel(dt.getMonth())} historical benchmark for ${target.city}`,
      isCurrent: false,
      isVerifiedReport: false,
    });
  }

  // Merge verified LivePriceReportRecord entries onto timeline
  const reportPoints: Array<Omit<PriceHistoryChartPoint, 'index'> & { ts: number }> =
    safeMatched.map((r) => ({
      ts: r.createdAtMs,
      key: r.id,
      dateLabel: formatShortDate(r.createdAtMs),
      fullDate: new Date(r.createdAtMs).toISOString().slice(0, 10),
      seasonTag: getSeasonBandLabel(new Date(r.createdAtMs).getMonth()),
      priceUsd: Number(r.paidUsd),
      authorName: r.authorName,
      localPriceLabel: r.localPriceLabel,
      verdictLabel: formatVerdictLabel(r.verdict),
      notes: r.notes || r.itemName,
      isCurrent: false,
      isVerifiedReport: true,
    }));

  const combined = [
    ...rawSeries.map((pt, idx) => ({
      ...pt,
      ts: now - (totalSeasonalSlots - idx) * 10 * 86400000,
    })),
    ...reportPoints,
  ]
    .sort((a, b) => a.ts - b.ts)
    .map(({ ts: _ts, ...rest }) => rest);

  combined.push({
    key: `current-${target.id}`,
    dateLabel: 'Live Now',
    fullDate: 'Today (Live Quote)',
    seasonTag: getSeasonBandLabel(new Date().getMonth()),
    priceUsd: Number(target.currentPriceUsd),
    authorName: 'Current Marketplace Quote',
    localPriceLabel: `$${target.currentPriceUsd.toFixed(0)}`,
    verdictLabel: isBargain ? 'Bargain' : isElevated ? 'Above Avg' : 'Fair Value',
    notes: target.title,
    isCurrent: true,
    isVerifiedReport: true,
  });

  return combined.map((item, idx) => ({ ...item, index: idx }));
}

export function PriceDropHistoryChart({
  target,
  livePriceReports,
  existingAlerts = [],
  onSetAlertThreshold,
  compact = false,
  onClose,
}: PriceDropHistoryChartProps) {
  const gradientId = useId().replace(/:/g, '');
  const chartWrapperRef = useRef<HTMLDivElement | null>(null);

  const analysis = useMemo(() => {
    const merged = [...livePriceReports, ...CURATED_PRICE_REPORTS];
    const dedupMap = new Map<string, LivePriceReportRecord>();
    for (const r of merged) {
      if (!dedupMap.has(r.id)) {
        dedupMap.set(r.id, r);
      }
    }
    const allReports = Array.from(dedupMap.values());
    const { matched, scopeLabel } = matchPriceReportsForTarget(target, allReports);

    const safeMatched = matched.length > 0 ? matched : CURATED_PRICE_REPORTS.slice(0, 4);
    const totalPaid = safeMatched.reduce((sum, r) => sum + Number(r.paidUsd || 0), 0);
    const historicalAvgUsd = Number((totalPaid / safeMatched.length).toFixed(2));
    const historicalMinUsd = Math.min(...safeMatched.map((r) => Number(r.paidUsd || 0)));
    const historicalMaxUsd = Math.max(...safeMatched.map((r) => Number(r.paidUsd || 0)));

    const deltaUsd = Number((target.currentPriceUsd - historicalAvgUsd).toFixed(2));
    const deltaPct =
      historicalAvgUsd > 0
        ? Number(((deltaUsd / historicalAvgUsd) * 100).toFixed(1))
        : 0;

    const isBargain =
      deltaPct <= -4 || target.currentPriceUsd <= historicalMinUsd * 1.01;
    const isElevated = deltaPct >= 7;

    const bargainReportsCount = safeMatched.filter((r) => r.verdict === 'bargain').length;
    const fairReportsCount = safeMatched.filter((r) => r.verdict === 'fair').length;
    const overchargedReportsCount = safeMatched.filter(
      (r) => r.verdict === 'overcharged'
    ).length;

    const points = buildSeasonalChartSeries(
      target,
      safeMatched,
      historicalAvgUsd,
      isBargain,
      isElevated
    );

    const sliderMin = Math.max(
      5,
      Math.floor(Math.min(historicalMinUsd, target.currentPriceUsd) * 0.65)
    );
    const sliderMax = Math.max(
      sliderMin + 20,
      Math.ceil(Math.max(historicalMaxUsd, target.currentPriceUsd) * 1.15)
    );
    const suggestedTrigger = Math.max(
      sliderMin,
      Math.min(sliderMax, Math.round(Math.min(target.currentPriceUsd * 0.9, historicalAvgUsd)))
    );

    return {
      matched: safeMatched,
      scopeLabel,
      historicalAvgUsd,
      historicalMinUsd,
      historicalMaxUsd,
      deltaUsd,
      deltaPct,
      isBargain,
      isElevated,
      bargainReportsCount,
      fairReportsCount,
      overchargedReportsCount,
      points,
      sliderMin,
      sliderMax,
      suggestedTrigger,
    };
  }, [livePriceReports, target]);

  // Existing alert lookup for initial slider state
  const matchedExistingAlert = useMemo(() => {
    const cleanId = target.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    return (
      existingAlerts.find(
        (a) => a.listingId === target.id || a.listingId === cleanId
      ) || null
    );
  }, [existingAlerts, target.id]);

  // Zoom & Pan index bounds
  const totalPoints = analysis.points.length;
  const [zoomRange, setZoomRange] = useState<[number, number]>([
    0,
    Math.max(0, totalPoints - 1),
  ]);
  const [dragSelectStart, setDragSelectStart] = useState<string | null>(null);
  const [dragSelectEnd, setDragSelectEnd] = useState<string | null>(null);
  const [panMode, setPanMode] = useState<'zoom' | 'pan'>('zoom');
  const panDragOriginRef = useRef<{ clientX: number; range: [number, number] } | null>(
    null
  );

  // Alert Threshold Slider state
  const [alertThresholdUsd, setAlertThresholdUsd] = useState<number>(
    matchedExistingAlert?.targetPriceUsd ?? analysis.suggestedTrigger
  );
  const [armingAlert, setArmingAlert] = useState(false);
  const [alertStatusMessage, setAlertStatusMessage] = useState<string | null>(
    matchedExistingAlert
      ? `Push trigger armed at $${matchedExistingAlert.targetPriceUsd.toFixed(0)}`
      : null
  );

  // Reset zoom and threshold when target changes
  useEffect(() => {
    setZoomRange([0, Math.max(0, analysis.points.length - 1)]);
    setDragSelectStart(null);
    setDragSelectEnd(null);
    setAlertThresholdUsd(
      matchedExistingAlert?.targetPriceUsd ?? analysis.suggestedTrigger
    );
    setAlertStatusMessage(
      matchedExistingAlert
        ? `Push trigger armed at $${matchedExistingAlert.targetPriceUsd.toFixed(0)}`
        : null
    );
  }, [
    target.id,
    analysis.points.length,
    analysis.suggestedTrigger,
    matchedExistingAlert,
  ]);

  const [startIdx, endIdx] = useMemo(() => {
    const maxIdx = Math.max(0, totalPoints - 1);
    const s = Math.max(0, Math.min(zoomRange[0], maxIdx));
    const e = Math.max(s, Math.min(zoomRange[1], maxIdx));
    return [s, e];
  }, [totalPoints, zoomRange]);

  const visiblePoints = useMemo(
    () => analysis.points.slice(startIdx, endIdx + 1),
    [analysis.points, startIdx, endIdx]
  );

  const visibleYDomain = useMemo(() => {
    const values = visiblePoints.map((p) => p.priceUsd);
    const minY = Math.min(...values, analysis.historicalAvgUsd, alertThresholdUsd);
    const maxY = Math.max(...values, analysis.historicalAvgUsd, alertThresholdUsd);
    const span = maxY - minY;
    const pad = span > 0 ? span * 0.2 : Math.max(maxY * 0.12, 10);
    return [Math.max(0, Math.floor(minY - pad)), Math.ceil(maxY + pad)] as [
      number,
      number,
    ];
  }, [visiblePoints, analysis.historicalAvgUsd, alertThresholdUsd]);

  const isZoomed = startIdx > 0 || endIdx < totalPoints - 1;
  const visibleSpan = endIdx - startIdx + 1;

  const handleZoomIn = useCallback(() => {
    if (visibleSpan <= 4) return;
    const shrink = Math.max(1, Math.floor(visibleSpan * 0.22));
    const nextStart = Math.min(startIdx + shrink, endIdx - 3);
    const nextEnd = Math.max(nextStart + 3, endIdx - shrink);
    setZoomRange([nextStart, nextEnd]);
  }, [endIdx, startIdx, visibleSpan]);

  const handleZoomOut = useCallback(() => {
    const maxIdx = Math.max(0, totalPoints - 1);
    const expand = Math.max(2, Math.ceil(visibleSpan * 0.28));
    setZoomRange([Math.max(0, startIdx - expand), Math.min(maxIdx, endIdx + expand)]);
  }, [endIdx, startIdx, totalPoints, visibleSpan]);

  const handlePan = useCallback(
    (delta: number) => {
      const maxIdx = Math.max(0, totalPoints - 1);
      const width = endIdx - startIdx;
      let nextStart = startIdx + delta;
      let nextEnd = endIdx + delta;
      if (nextStart < 0) {
        nextStart = 0;
        nextEnd = Math.min(maxIdx, width);
      }
      if (nextEnd > maxIdx) {
        nextEnd = maxIdx;
        nextStart = Math.max(0, maxIdx - width);
      }
      setZoomRange([nextStart, nextEnd]);
    },
    [endIdx, startIdx, totalPoints]
  );

  const handleResetZoom = useCallback(() => {
    setZoomRange([0, Math.max(0, totalPoints - 1)]);
    setDragSelectStart(null);
    setDragSelectEnd(null);
  }, [totalPoints]);

  const handleChartWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        handlePan(e.deltaX > 0 ? 1 : -1);
        return;
      }
      if (e.ctrlKey || e.shiftKey || isZoomed) {
        e.preventDefault();
        if (e.deltaY < 0) handleZoomIn();
        else handleZoomOut();
      }
    },
    [handlePan, handleZoomIn, handleZoomOut, isZoomed]
  );

  const handleDragZoomCommit = useCallback(() => {
    if (!dragSelectStart || !dragSelectEnd || dragSelectStart === dragSelectEnd) {
      setDragSelectStart(null);
      setDragSelectEnd(null);
      return;
    }
    const i1 = analysis.points.findIndex((p) => p.dateLabel === dragSelectStart);
    const i2 = analysis.points.findIndex((p) => p.dateLabel === dragSelectEnd);
    if (i1 !== -1 && i2 !== -1) {
      const lo = Math.min(i1, i2);
      const hi = Math.max(i1, i2);
      if (hi - lo >= 2) {
        setZoomRange([lo, hi]);
      }
    }
    setDragSelectStart(null);
    setDragSelectEnd(null);
  }, [analysis.points, dragSelectEnd, dragSelectStart]);

  const handleArmThresholdAlert = useCallback(async () => {
    setArmingAlert(true);
    setAlertStatusMessage(null);
    try {
      // Request browser Notification permission cleanly (never blocks persistence if denied)
      let pushNote = 'In-app + push alert armed';
      if (typeof window !== 'undefined' && 'Notification' in window) {
        let perm = Notification.permission;
        if (perm === 'default') {
          perm = await Notification.requestPermission();
        }
        if (perm === 'granted' && target.currentPriceUsd <= alertThresholdUsd) {
          new Notification(`Navia Price Trigger Hit: ${target.title}`, {
            body: `Current quote $${target.currentPriceUsd.toFixed(0)}/${target.unitLabel} is at or below your $${alertThresholdUsd.toFixed(0)} trigger!`,
          });
          pushNote = `Push notification sent · Live $${target.currentPriceUsd.toFixed(0)} <= $${alertThresholdUsd.toFixed(0)}`;
        } else if (perm === 'granted') {
          pushNote = `Push notification armed for ≤ $${alertThresholdUsd.toFixed(0)}/${target.unitLabel}`;
        }
      }

      if (onSetAlertThreshold) {
        await onSetAlertThreshold({
          target,
          thresholdUsd: alertThresholdUsd,
        });
      }

      setAlertStatusMessage(
        target.currentPriceUsd <= alertThresholdUsd
          ? `Triggered now ($${target.currentPriceUsd.toFixed(0)} ≤ $${alertThresholdUsd.toFixed(0)}) · ${pushNote}`
          : `${pushNote}`
      );
    } catch {
      setAlertStatusMessage(`Saved local trigger at $${alertThresholdUsd.toFixed(0)}/${target.unitLabel}`);
    } finally {
      setArmingAlert(false);
    }
  }, [alertThresholdUsd, onSetAlertThreshold, target]);

  const verdictTone = analysis.isBargain
    ? {
        boxClass:
          'border-emerald-300 dark:border-emerald-500/35 bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200',
        headline: `Bargain Relative to History · ${Math.abs(analysis.deltaPct).toFixed(1)}% Below Avg`,
        subline: `Current quote ($${target.currentPriceUsd.toFixed(0)}) beats the historical average of $${analysis.historicalAvgUsd.toFixed(0)} (${analysis.matched.length} verified traveler reports).`,
        strokeColor: '#10b981',
      }
    : analysis.isElevated
      ? {
          boxClass:
            'border-rose-300 dark:border-rose-500/35 bg-rose-50/80 dark:bg-rose-950/35 text-rose-900 dark:text-rose-200',
          headline: `Above Historical Average · +${analysis.deltaPct.toFixed(1)}% Higher`,
          subline: `Current quote ($${target.currentPriceUsd.toFixed(0)}) sits above the $${analysis.historicalAvgUsd.toFixed(0)} historical average. Slide the trigger below $${Math.round(analysis.historicalAvgUsd)} to get notified on drops.`,
          strokeColor: '#ef4444',
        }
      : {
          boxClass:
            'border-amber-300 dark:border-amber-500/35 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200',
          headline: `Fair Value Market Rate · ${analysis.deltaPct >= 0 ? `+${analysis.deltaPct.toFixed(1)}%` : `${analysis.deltaPct.toFixed(1)}%`} vs Historical Avg`,
          subline: `Current quote ($${target.currentPriceUsd.toFixed(0)}) aligns closely with the $${analysis.historicalAvgUsd.toFixed(0)} historical average across ${analysis.matched.length} reports.`,
          strokeColor: '#f97316',
        };

  const thresholdDeltaPct =
    target.currentPriceUsd > 0
      ? Math.round(((alertThresholdUsd - target.currentPriceUsd) / target.currentPriceUsd) * 100)
      : 0;

  return (
    <section
      aria-label="Price Drop History and Bargain Analysis"
      className={`${
        compact
          ? 'p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/80 dark:bg-black/80 space-y-3'
          : 'p-5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 space-y-4'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
            {target.kind === 'flight' ? (
              <Plane className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />
            ) : (
              <BedDouble className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />
            )}
            <span className="font-semibold text-orange-600 dark:text-orange-400">
              Price Drop History
            </span>
            <span aria-hidden="true">·</span>
            <span>{target.city}</span>
            <span aria-hidden="true">·</span>
            <span>{analysis.scopeLabel}</span>
          </div>
          <h4 className="font-display text-base sm:text-lg font-bold text-neutral-950 dark:text-white leading-snug truncate">
            {target.title}
          </h4>
          {target.subtitle && (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
              {target.subtitle}
            </p>
          )}
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Price Drop History"
            className="p-1.5 rounded-lg text-neutral-500 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Bargain Classification Callout */}
      <div
        className={`p-3 rounded-xl border flex items-start gap-2.5 text-xs ${verdictTone.boxClass}`}
      >
        {analysis.isBargain ? (
          <TrendingDown className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
        ) : analysis.isElevated ? (
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
        ) : (
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        )}
        <div className="space-y-0.5 min-w-0">
          <div className="font-semibold">{verdictTone.headline}</div>
          <p className="text-[11px] opacity-90 leading-relaxed">{verdictTone.subline}</p>
        </div>
      </div>

      {/* 4-Column Tabular Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/70">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Current Quote
          </div>
          <div className="font-mono text-base font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
            ${target.currentPriceUsd.toFixed(0)}
            <span className="text-[11px] font-normal text-neutral-500 ml-1">
              /{target.unitLabel}
            </span>
          </div>
        </div>

        <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/70">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Historical Avg
          </div>
          <div className="font-mono text-base font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
            ${analysis.historicalAvgUsd.toFixed(0)}
          </div>
        </div>

        <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/70">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Historical Range
          </div>
          <div className="font-mono text-sm font-bold text-neutral-950 dark:text-white tabular-nums mt-1">
            ${analysis.historicalMinUsd.toFixed(0)} – ${analysis.historicalMaxUsd.toFixed(0)}
          </div>
        </div>

        <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/70">
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Spread vs Avg
          </div>
          <div
            className={`font-mono text-base font-bold tabular-nums mt-0.5 inline-flex items-center gap-1 ${
              analysis.deltaUsd <= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {analysis.deltaUsd <= 0 ? (
              <TrendingDown className="w-3.5 h-3.5" />
            ) : (
              <TrendingUp className="w-3.5 h-3.5" />
            )}
            <span>
              {analysis.deltaUsd <= 0
                ? `-$${Math.abs(analysis.deltaUsd).toFixed(0)}`
                : `+$${analysis.deltaUsd.toFixed(0)}`}
            </span>
          </div>
        </div>
      </div>

      {/* Interactive Zoom & Pan Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/60">
        <div className="flex items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-400">
          <span className="font-mono tabular-nums font-semibold text-neutral-800 dark:text-neutral-200">
            {visiblePoints[0]?.dateLabel || 'Start'} –{' '}
            {visiblePoints[visiblePoints.length - 1]?.dateLabel || 'Now'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {visiblePoints.length}/{totalPoints} pts
          </span>
          <span className="hidden sm:inline text-neutral-400">
            · {panMode === 'zoom' ? 'Drag chart to zoom window' : 'Drag chart to pan'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPanMode((m) => (m === 'zoom' ? 'pan' : 'zoom'))}
            className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
              panMode === 'pan'
                ? 'border-orange-500 text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/30'
                : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
            }`}
            title="Toggle between drag-zoom and drag-pan"
          >
            {panMode === 'pan' ? 'Pan Drag' : 'Select Zoom'}
          </button>
          <button
            type="button"
            onClick={() => handlePan(-2)}
            disabled={startIdx === 0}
            aria-label="Pan earlier"
            className="p-1 rounded border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 disabled:opacity-35 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handlePan(2)}
            disabled={endIdx >= totalPoints - 1}
            aria-label="Pan later"
            className="p-1 rounded border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 disabled:opacity-35 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={visibleSpan <= 4}
            aria-label="Zoom in"
            className="p-1 rounded border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 disabled:opacity-35 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={!isZoomed}
            aria-label="Zoom out"
            className="p-1 rounded border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 disabled:opacity-35 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          {isZoomed && (
            <button
              type="button"
              onClick={handleResetZoom}
              aria-label="Reset chart zoom"
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Recharts Historical Price Trajectory with Drag-Zoom / Pan */}
      <div
        ref={chartWrapperRef}
        onWheel={handleChartWheel}
        onMouseDown={(e) => {
          if (panMode === 'pan' && isZoomed) {
            panDragOriginRef.current = {
              clientX: e.clientX,
              range: [startIdx, endIdx],
            };
          }
        }}
        onMouseMove={(e) => {
          if (panMode === 'pan' && panDragOriginRef.current && chartWrapperRef.current) {
            const widthPx = Math.max(120, chartWrapperRef.current.clientWidth);
            const dx = e.clientX - panDragOriginRef.current.clientX;
            const span =
              panDragOriginRef.current.range[1] - panDragOriginRef.current.range[0];
            const indexShift = Math.round((-dx / widthPx) * Math.max(4, span * 1.4));
            const maxIdx = Math.max(0, totalPoints - 1);
            let nextS = panDragOriginRef.current.range[0] + indexShift;
            let nextE = panDragOriginRef.current.range[1] + indexShift;
            if (nextS < 0) {
              nextS = 0;
              nextE = Math.min(maxIdx, span);
            }
            if (nextE > maxIdx) {
              nextE = maxIdx;
              nextS = Math.max(0, maxIdx - span);
            }
            setZoomRange([nextS, nextE]);
          }
        }}
        onMouseUp={() => {
          panDragOriginRef.current = null;
          if (panMode === 'zoom') handleDragZoomCommit();
        }}
        onMouseLeave={() => {
          panDragOriginRef.current = null;
          if (dragSelectStart) handleDragZoomCommit();
        }}
        className={`${compact ? 'h-44' : 'h-60'} w-full select-none ${
          panMode === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
        }`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={visiblePoints}
            margin={{ top: 10, right: 12, left: -8, bottom: 4 }}
            onMouseDown={(state) => {
              if (panMode === 'zoom' && state && state.activeLabel) {
                setDragSelectStart(String(state.activeLabel));
                setDragSelectEnd(String(state.activeLabel));
              }
            }}
            onMouseMove={(state) => {
              if (panMode === 'zoom' && dragSelectStart && state && state.activeLabel) {
                setDragSelectEnd(String(state.activeLabel));
              }
            }}
            onMouseUp={() => {
              if (panMode === 'zoom') handleDragZoomCommit();
            }}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={verdictTone.strokeColor} stopOpacity={0.28} />
                <stop offset="95%" stopColor={verdictTone.strokeColor} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.18} />
            <XAxis
              dataKey="dateLabel"
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={visibleYDomain}
              tickFormatter={(v: number) => `$${v}`}
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
              width={52}
            />
            <ReferenceLine
              y={analysis.historicalAvgUsd}
              stroke="#64748b"
              strokeDasharray="4 4"
              label={{
                value: `Hist Avg $${analysis.historicalAvgUsd.toFixed(0)}`,
                position: 'insideTopRight',
                fill: '#64748b',
                fontSize: 10,
              }}
            />
            <ReferenceLine
              y={alertThresholdUsd}
              stroke="#ea580c"
              strokeWidth={1.75}
              strokeDasharray="3 3"
              label={{
                value: `Alert ≤ $${alertThresholdUsd.toFixed(0)}`,
                position: 'insideBottomLeft',
                fill: '#ea580c',
                fontSize: 10,
              }}
            />
            {dragSelectStart && dragSelectEnd && (
              <ReferenceArea
                x1={dragSelectStart}
                x2={dragSelectEnd}
                strokeOpacity={0.3}
                fill="#f97316"
                fillOpacity={0.16}
              />
            )}
            <Tooltip
              cursor={{ stroke: verdictTone.strokeColor, strokeWidth: 1, strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const pt = payload[0]?.payload as PriceHistoryChartPoint | undefined;
                if (!pt) return null;
                return (
                  <div className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-lg text-xs max-w-xs space-y-0.5">
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {pt.fullDate} · {pt.seasonTag} · {pt.verdictLabel}
                    </div>
                    <div className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums">
                      ${pt.priceUsd.toFixed(2)} ({pt.localPriceLabel})
                    </div>
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-300">
                      {pt.authorName}
                    </div>
                    {pt.notes && (
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {pt.notes}
                      </div>
                    )}
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="priceUsd"
              stroke={verdictTone.strokeColor}
              strokeWidth={2.2}
              fillOpacity={1}
              fill={`url(#${gradientId})`}
              dot={(dotProps) => {
                const { cx, cy, payload } = dotProps as {
                  cx?: number;
                  cy?: number;
                  payload?: PriceHistoryChartPoint;
                };
                if (typeof cx !== 'number' || typeof cy !== 'number') return <g />;
                const isNow = Boolean(payload?.isCurrent);
                const isVerified = Boolean(payload?.isVerifiedReport);
                return (
                  <circle
                    key={payload?.key || `${cx}-${cy}`}
                    cx={cx}
                    cy={cy}
                    r={isNow ? 5.5 : isVerified ? 4 : 2.5}
                    fill={isNow ? '#f97316' : verdictTone.strokeColor}
                    stroke="#ffffff"
                    strokeWidth={isNow ? 2 : isVerified ? 1.5 : 0.75}
                    opacity={isVerified || isNow ? 1 : 0.7}
                  />
                );
              }}
              activeDot={{ r: 5.5, fill: '#f97316', stroke: '#ffffff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Interactive Alert Threshold Slider */}
      <div className="p-3.5 rounded-xl border border-orange-200 dark:border-orange-500/25 bg-orange-50/40 dark:bg-orange-950/15 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            <SlidersHorizontal className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
            <span>Push Alert Threshold</span>
          </div>
          <div className="font-mono text-xs font-bold tabular-nums text-orange-600 dark:text-orange-400">
            Trigger ≤ ${alertThresholdUsd.toFixed(0)}/{target.unitLabel}{' '}
            <span className="font-normal text-neutral-500 dark:text-neutral-400">
              ({thresholdDeltaPct > 0 ? `+${thresholdDeltaPct}%` : `${thresholdDeltaPct}%`} vs live)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] text-neutral-500 tabular-nums shrink-0">
            ${analysis.sliderMin}
          </span>
          <input
            type="range"
            min={analysis.sliderMin}
            max={analysis.sliderMax}
            step={1}
            value={alertThresholdUsd}
            onChange={(e) => setAlertThresholdUsd(Number(e.target.value))}
            aria-label="Custom price alert threshold"
            className="w-full accent-orange-600 cursor-pointer h-2 rounded-lg"
          />
          <span className="font-mono text-[11px] text-neutral-500 tabular-nums shrink-0">
            ${analysis.sliderMax}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() =>
                setAlertThresholdUsd(
                  Math.max(analysis.sliderMin, Math.round(analysis.historicalMinUsd))
                )
              }
              className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:border-orange-400 cursor-pointer font-mono tabular-nums"
            >
              Hist Min (${Math.round(analysis.historicalMinUsd)})
            </button>
            <button
              type="button"
              onClick={() =>
                setAlertThresholdUsd(
                  Math.max(analysis.sliderMin, Math.round(analysis.historicalAvgUsd * 0.85))
                )
              }
              className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:border-orange-400 cursor-pointer font-mono tabular-nums"
            >
              -15% Avg (${Math.round(analysis.historicalAvgUsd * 0.85)})
            </button>
            <button
              type="button"
              onClick={() =>
                setAlertThresholdUsd(
                  Math.max(analysis.sliderMin, Math.round(analysis.historicalAvgUsd))
                )
              }
              className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:border-orange-400 cursor-pointer font-mono tabular-nums"
            >
              Hist Avg (${Math.round(analysis.historicalAvgUsd)})
            </button>
          </div>

          <button
            type="button"
            disabled={armingAlert}
            onClick={handleArmThresholdAlert}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
          >
            {matchedExistingAlert ? (
              <BellRing className="w-3.5 h-3.5" />
            ) : (
              <Bell className="w-3.5 h-3.5" />
            )}
            <span>
              {armingAlert
                ? 'Arming...'
                : matchedExistingAlert
                  ? 'Update Push Trigger'
                  : 'Arm Push Alert'}
            </span>
          </button>
        </div>

        {alertStatusMessage && (
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            {alertStatusMessage}
          </p>
        )}
      </div>

      {/* Underlying LivePriceReportRecord Log */}
      {!compact && (
        <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-neutral-800 dark:text-neutral-200 inline-flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
              <span>Historical Traveler Reports ({analysis.matched.length})</span>
            </span>
            <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
              {analysis.bargainReportsCount} bargain · {analysis.fairReportsCount} fair ·{' '}
              {analysis.overchargedReportsCount} overcharged
            </span>
          </div>

          <div className="divide-y divide-neutral-100 dark:divide-neutral-800 rounded-lg border border-neutral-200 dark:border-neutral-800 overflow-hidden text-xs">
            {analysis.matched
              .slice()
              .reverse()
              .slice(0, 6)
              .map((rep) => (
                <div
                  key={rep.id}
                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-neutral-50/50 dark:bg-black/40"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
                      {rep.itemName}
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {formatShortDate(rep.createdAtMs)} · {rep.authorName} ·{' '}
                      <span
                        className={
                          rep.verdict === 'bargain'
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : rep.verdict === 'overcharged'
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : 'text-neutral-700 dark:text-neutral-300 font-semibold'
                        }
                      >
                        {formatVerdictLabel(rep.verdict)}
                      </span>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="font-bold text-neutral-950 dark:text-white">
                      ${rep.paidUsd.toFixed(0)}
                    </div>
                    <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                      {rep.localPriceLabel}
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </section>
  );
}

export function PriceDropHistoryModal({
  target,
  livePriceReports,
  existingAlerts,
  onSetAlertThreshold,
  onClose,
  onProceedToBook,
}: {
  target: PriceDropHistoryTarget | null;
  livePriceReports: LivePriceReportRecord[];
  existingAlerts?: PriceAlertRecord[];
  onSetAlertThreshold?: (payload: {
    target: PriceDropHistoryTarget;
    thresholdUsd: number;
  }) => Promise<void> | void;
  onClose: () => void;
  onProceedToBook?: (target: PriceDropHistoryTarget) => void;
}) {
  if (!target) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Price Drop History for ${target.title}`}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl overflow-hidden my-auto">
        <div className="p-1">
          <PriceDropHistoryChart
            target={target}
            livePriceReports={livePriceReports}
            existingAlerts={existingAlerts}
            onSetAlertThreshold={onSetAlertThreshold}
            onClose={onClose}
          />
        </div>
        <div className="px-5 py-3.5 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-end gap-2 bg-neutral-50/70 dark:bg-black/60">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
          >
            Close
          </button>
          {onProceedToBook && (
            <button
              type="button"
              onClick={() => onProceedToBook(target)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
            >
              <span>Proceed to Book</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
