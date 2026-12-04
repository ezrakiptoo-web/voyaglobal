import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  Scale,
  Sparkles,
  Tag,
  Upload,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import { SUPPORTED_CURRENCIES } from '../config/countryConfig';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import type { PriceLensAnalysisResult, PriceVerdict, SupportedCurrencyCode } from '../types';
import { formatCurrencyAmount } from '../utils/localization';
import { safeParseResponseJson } from '../utils/safeFetch';

interface PriceLensPanelProps {
  selectedCityId: string;
  language?: string;
  defaultCurrency?: string;
  onLogPriceToCommunity?: (payload: {
    cityId: string;
    category: 'taxi' | 'food' | 'tour' | 'souvenir' | 'sim';
    itemName: string;
    paidUsd: number;
    localPriceLabel: string;
    verdict: 'fair' | 'overcharged' | 'bargain';
    notes: string;
  }) => Promise<void>;
}

const VERDICT_META: Record<
  PriceVerdict,
  { label: string; toneClass: string; desc: string }
> = {
  bargain: {
    label: 'Bargain',
    toneClass:
      'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300',
    desc: 'Below typical local street or neighborhood pricing.',
  },
  fair: {
    label: 'Fair',
    toneClass: 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300',
    desc: 'Matches normal local pricing with minimal tourist markup.',
  },
  pricey: {
    label: 'Slightly High',
    toneClass: 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300',
    desc: 'Higher than average; consider comparing or bargaining politely.',
  },
  overcharged: {
    label: 'Expensive',
    toneClass: 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300',
    desc: 'Noticeably above typical local rates — negotiate or check another vendor.',
  },
};

export function PriceLensPanel({
  selectedCityId,
  language = 'English',
  defaultCurrency,
  onLogPriceToCommunity,
}: PriceLensPanelProps) {
  const { userCurrency, fxRates } = useGlobalPreferences();
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [targetCurrency, setTargetCurrency] = useState<string>(
    defaultCurrency || userCurrency || 'USD'
  );
  useEffect(() => {
    if (!defaultCurrency && userCurrency) {
      setTargetCurrency(userCurrency);
    }
  }, [defaultCurrency, userCurrency]);
  const [cameraOn, setCameraOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [result, setResult] = useState<PriceLensAnalysisResult | null>(null);
  const [communitySaved, setCommunitySaved] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  };

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Live camera unavailable in this browser. Upload a tag/menu photo instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraOn(true);
    } catch {
      setError('Camera access blocked. Upload a photo of the price tag or menu below.');
    }
  };

  const scanDataUrl = async (dataUrl: string) => {
    setBusy(true);
    setError(null);
    setResult(null);
    setCommunitySaved(false);
    setPreviewUrl(dataUrl);

    try {
      const resp = await fetch('/api/ai/price-lens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: 'image/jpeg',
          targetCurrency,
          city: activeCity.city,
          country: activeCity.country,
          language,
        }),
      });
      const parsed = await safeParseResponseJson<
        PriceLensAnalysisResult & { error?: string }
      >(resp);
      if (!resp.ok || !parsed.data || parsed.data.error) {
        throw new Error(
          parsed.data?.error || parsed.error || 'Could not analyze price tag.'
        );
      }
      setResult(parsed.data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to analyze price tag image.'
      );
    } finally {
      setBusy(false);
    }
  };

  const captureFrame = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const maxW = 900;
    const scale = Math.min(1, maxW / Math.max(1, video.videoWidth || 640));
    canvas.width = Math.round((video.videoWidth || 640) * scale);
    canvas.height = Math.round((video.videoHeight || 480) * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    stopCamera();
    void scanDataUrl(dataUrl);
  };

  const handleFileChange = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 900;
        const scale = Math.min(1, maxW / Math.max(1, img.width));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        void scanDataUrl(canvas.toDataURL('image/jpeg', 0.85));
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleShareCommunityReport = async () => {
    if (!result || !onLogPriceToCommunity) return;
    const mappedVerdict: 'fair' | 'overcharged' | 'bargain' =
      result.verdict === 'bargain'
        ? 'bargain'
        : result.verdict === 'pricey' || result.verdict === 'overcharged'
          ? 'overcharged'
          : 'fair';
    await onLogPriceToCommunity({
      cityId: activeCity.id,
      category: 'food',
      itemName: result.itemTitle || 'Price Lens Scan',
      paidUsd: Math.max(0.5, Number(result.usdAmount || 1)),
      localPriceLabel: `${result.detectedCurrency} ${result.detectedAmount}`,
      verdict: mappedVerdict,
      notes: `Price Lens scan: ${result.explanationHint || result.typicalLocalRange}`.slice(
        0,
        240
      ),
    });
    setCommunitySaved(true);
  };

  const verdictStyle = result
    ? VERDICT_META[result.verdict] || VERDICT_META.fair
    : VERDICT_META.fair;

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <Tag className="w-4 h-4 text-orange-500" />
            <span>Price Lens · Live Tag &amp; Menu Fairness Scanner</span>
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Point at any street stall sign, menu, or boutique tag in {activeCity.city} to convert instantly and check whether it is fair or overpriced.
          </p>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
          <span>Show prices in:</span>
          <select
            value={targetCurrency}
            onChange={(e) => setTargetCurrency(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs font-semibold text-neutral-900 dark:text-white"
          >
            {SUPPORTED_CURRENCIES.map((cur) => (
              <option key={cur.code} value={cur.code}>
                {cur.code} ({cur.symbol})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!cameraOn ? (
          <button
            type="button"
            onClick={() => void startCamera()}
            disabled={busy}
            className="px-3.5 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Open Price Camera</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={captureFrame}
              className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Scan Price Now</span>
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5 cursor-pointer"
            >
              <CameraOff className="w-4 h-4" />
              <span>Stop Camera</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy}
          className="px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-900 text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5 cursor-pointer"
        >
          <Upload className="w-4 h-4 text-orange-500" />
          <span>Upload Tag / Menu Photo</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            handleFileChange(e.target.files?.[0] || null);
            e.target.value = '';
          }}
        />
      </div>

      {cameraOn && (
        <div className="rounded-xl overflow-hidden border border-orange-500/40 bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full max-h-64 object-cover"
          />
        </div>
      )}

      {busy && (
        <div className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-3.5 py-2.5 text-xs text-orange-800 dark:text-orange-200 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>Reading prices, converting currency to {targetCurrency}, and checking local fairness in {activeCity.city}...</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {(previewUrl || result) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
          {previewUrl && (
            <div className="rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900">
              <img
                src={previewUrl}
                alt="Scanned tag or menu"
                className="w-full h-44 object-cover"
              />
            </div>
          )}

          {result && (
            <div className="md:col-span-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/70 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                    {result.itemTitle || 'Detected Price Item'}
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-2 font-mono tabular-nums">
                    <span className="font-display text-2xl font-bold text-neutral-950 dark:text-white">
                      {formatCurrencyAmount(
                        Number(result.usdAmount || 0) > 0
                          ? Number(result.usdAmount)
                          : Number(result.convertedAmount || 0) / (fxRates[result.targetCurrency] || 1),
                        (result.targetCurrency || targetCurrency) as SupportedCurrencyCode,
                        fxRates
                      )}
                    </span>
                    <span className="text-xs text-neutral-500">
                      (Tag: {result.detectedCurrency}{' '}
                      {Number(result.detectedAmount || 0).toLocaleString()} ·{' '}
                      {formatCurrencyAmount(Number(result.usdAmount || 0), userCurrency, fxRates)} home)
                    </span>
                  </div>
                </div>

                <span
                  className={`px-3 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 ${verdictStyle.toneClass}`}
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>{verdictStyle.label}</span>
                </span>
              </div>

              <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-3 py-2 text-xs space-y-1">
                <div className="font-semibold text-neutral-800 dark:text-neutral-200">
                  Typical Local Fair Range: {result.typicalLocalRange}
                </div>
                <p className="text-neutral-600 dark:text-neutral-400">
                  {result.explanationHint || verdictStyle.desc}
                </p>
              </div>

              {Array.isArray(result.lineItems) && result.lineItems.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-neutral-500 uppercase">
                    Menu / Tag Line Breakdown
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {result.lineItems.map((li, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs"
                      >
                        <span className="truncate text-neutral-800 dark:text-neutral-200">
                          {li.name}
                        </span>
                        <span className="shrink-0 font-semibold text-orange-600 dark:text-orange-400">
                          {li.detectedPrice} ({li.convertedEstimate})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {onLogPriceToCommunity && (
                <div className="pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={communitySaved}
                    onClick={() => void handleShareCommunityReport()}
                    className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {communitySaved
                        ? 'Logged to Live Price Benchmarks'
                        : 'Log to Live Price Checker'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
