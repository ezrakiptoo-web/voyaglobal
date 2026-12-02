import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  Receipt,
  Sparkles,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';

interface CameraIdentifierPanelProps {
  selectedCityId: string;
  language?: string;
  initialMode?: 'nature' | 'receipt' | 'food' | 'landmark';
  onLogScannedReceipt?: (payload: {
    merchantName: string;
    estimatedUsd: number;
    categoryKey: 'lodging' | 'transport' | 'dining' | 'activities';
    summaryNote: string;
  }) => Promise<void>;
  onClose?: () => void;
}

interface NatureIdResponse {
  mode: 'nature' | 'food' | 'landmark';
  title?: string;
  category?: string;
  scientificOrLocalName?: string;
  habitatOrHistoryNote?: string;
  safetyOrEtiquetteTip?: string;
  confidenceLabel?: string;
}

interface ReceiptIdResponse {
  mode: 'receipt';
  merchantName?: string;
  currencyCode?: string;
  originalTotal?: number;
  estimatedUsd?: number;
  budgetCategory?: string;
  dateLabel?: string;
  summaryNote?: string;
}

export function CameraIdentifierPanel({
  selectedCityId,
  language = 'English',
  initialMode = 'nature',
  onLogScannedReceipt,
  onClose,
}: CameraIdentifierPanelProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [mode, setMode] = useState<'nature' | 'receipt' | 'food' | 'landmark'>(initialMode);
  const [cameraOn, setCameraOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [natureRes, setNatureRes] = useState<NatureIdResponse | null>(null);
  const [receiptRes, setReceiptRes] = useState<ReceiptIdResponse | null>(null);
  const [loggedSaved, setLoggedSaved] = useState(false);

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
      setError('Camera stream unavailable in this browser. Upload a photo instead.');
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
      setError('Camera permission denied. Use "Upload Photo" below.');
    }
  };

  const analyzeDataUrl = async (dataUrl: string) => {
    setBusy(true);
    setError(null);
    setLoggedSaved(false);
    setNatureRes(null);
    setReceiptRes(null);
    setPreviewDataUrl(dataUrl);

    try {
      const res = await fetch('/api/ai/camera-identify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: 'image/jpeg',
          mode,
          city: activeCity.city,
          country: activeCity.country,
          language,
        }),
      });
      const rawText = await res.text();
      let json: Record<string, unknown> = {};
      try {
        json = rawText.trim() ? (JSON.parse(rawText) as Record<string, unknown>) : {};
      } catch {
        throw new Error(`Camera AI returned malformed JSON (HTTP ${res.status}).`);
      }
      if (!res.ok) {
        throw new Error(
          typeof json.error === 'string' && json.error ? json.error : 'Unable to analyze photo.'
        );
      }
      if (mode === 'receipt') {
        setReceiptRes(json as unknown as ReceiptIdResponse);
      } else {
        setNatureRes(json as unknown as NatureIdResponse);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Camera AI analysis failed.');
    } finally {
      setBusy(false);
    }
  };

  const captureFromVideo = () => {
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
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    stopCamera();
    void analyzeDataUrl(dataUrl);
  };

  const handleFileUpload = (file: File | null) => {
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
        void analyzeDataUrl(canvas.toDataURL('image/jpeg', 0.82));
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const speakSummary = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    window.speechSynthesis.speak(utter);
  };

  const handleSaveReceiptToBudget = async () => {
    if (!receiptRes || !onLogScannedReceipt) return;
    const rawCat = (receiptRes.budgetCategory || 'dining').toLowerCase();
    const cat: 'lodging' | 'transport' | 'dining' | 'activities' =
      rawCat === 'lodging' || rawCat === 'transport' || rawCat === 'activities'
        ? rawCat
        : 'dining';
    await onLogScannedReceipt({
      merchantName: receiptRes.merchantName || 'Scanned Merchant',
      estimatedUsd: Math.max(1, Number(receiptRes.estimatedUsd || 10)),
      categoryKey: cat,
      summaryNote: `${receiptRes.currencyCode || 'USD'} ${receiptRes.originalTotal || ''} · ${receiptRes.summaryNote || ''}`,
    });
    setLoggedSaved(true);
  };

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <Camera className="w-4 h-4 text-orange-500" />
            <span>Scan-to-Discover · Photo Finder, Cuisine, Wildlife &amp; Receipts</span>
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Point or upload a photo to identify landmarks, birds/wildlife, traditional dishes, or scan receipts into your budget.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
            <button
              type="button"
              onClick={() => {
                setMode('landmark');
                setReceiptRes(null);
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                mode === 'landmark'
                  ? 'bg-white dark:bg-black text-neutral-950 dark:text-white'
                  : 'text-neutral-500'
              }`}
            >
              Landmark / Photo Search
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('nature');
                setReceiptRes(null);
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                mode === 'nature'
                  ? 'bg-white dark:bg-black text-neutral-950 dark:text-white'
                  : 'text-neutral-500'
              }`}
            >
              Wildlife &amp; Plants
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('food');
                setReceiptRes(null);
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                mode === 'food'
                  ? 'bg-white dark:bg-black text-neutral-950 dark:text-white'
                  : 'text-neutral-500'
              }`}
            >
              Traditional Food ID
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('receipt');
                setNatureRes(null);
              }}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                mode === 'receipt'
                  ? 'bg-white dark:bg-black text-neutral-950 dark:text-white'
                  : 'text-neutral-500'
              }`}
            >
              Receipt Scanner
            </button>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Camera Identifier"
              className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!cameraOn ? (
          <button
            type="button"
            onClick={startCamera}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Open Live Camera</span>
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={captureFromVideo}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{mode === 'receipt' ? 'Scan Receipt Frame' : 'Identify Subject'}</span>
            </button>
            <button
              type="button"
              onClick={stopCamera}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium cursor-pointer"
            >
              <CameraOff className="w-3.5 h-3.5" />
              <span>Stop Camera</span>
            </button>
          </>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => handleFileUpload(e.target.files?.[0] || null)}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:border-orange-500 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5 text-orange-500" />
          <span>Upload Photo</span>
        </button>
      </div>

      {cameraOn && (
        <div className="rounded-xl overflow-hidden border border-neutral-200 dark:border-neutral-800 bg-black aspect-video max-h-72 flex items-center justify-center">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
        </div>
      )}

      {busy && (
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300">
          <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
          <span>Analyzing image via Gemini Vision...</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {natureRes && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 p-4 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black items-start">
          {previewDataUrl && (
            <img
              src={previewDataUrl}
              alt={natureRes.title || 'Captured subject'}
              referrerPolicy="no-referrer"
              className="md:col-span-4 w-full h-40 object-cover rounded-lg border border-neutral-200 dark:border-neutral-800"
            />
          )}
          <div className="md:col-span-8 space-y-2 text-xs">
            <div className="text-[11px] font-medium text-orange-600 dark:text-orange-400">
              {natureRes.category || 'Identification'} · {natureRes.scientificOrLocalName || activeCity.city} · {natureRes.confidenceLabel || 'High confidence'}
            </div>
            <h4 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
              {natureRes.title}
            </h4>
            <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed">
              {natureRes.habitatOrHistoryNote}
            </p>
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
              Safety &amp; Etiquette: {natureRes.safetyOrEtiquetteTip}
            </p>
            <button
              type="button"
              onClick={() =>
                speakSummary(`${natureRes.title}. ${natureRes.habitatOrHistoryNote}. ${natureRes.safetyOrEtiquetteTip}`)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-orange-500" />
              <span>Read Aloud</span>
            </button>
          </div>
        </div>
      )}

      {receiptRes && (
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] text-orange-600 dark:text-orange-400 font-medium">
                Receipt Scan · {receiptRes.budgetCategory || 'dining'} · {receiptRes.dateLabel || 'Today'}
              </div>
              <h4 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                {receiptRes.merchantName || 'Scanned Receipt'}
              </h4>
            </div>
            <div className="text-right tabular-nums">
              <div className="font-mono text-base font-bold text-neutral-950 dark:text-white">
                ${Number(receiptRes.estimatedUsd || 0).toFixed(2)} USD
              </div>
              <div className="font-mono text-[11px] text-neutral-500">
                {receiptRes.currencyCode || 'USD'} {receiptRes.originalTotal ?? ''}
              </div>
            </div>
          </div>
          <p className="text-neutral-600 dark:text-neutral-300">{receiptRes.summaryNote}</p>
          {onLogScannedReceipt && (
            <button
              type="button"
              disabled={loggedSaved}
              onClick={() => void handleSaveReceiptToBudget()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
            >
              {loggedSaved ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Logged to Trip Budget</span>
                </>
              ) : (
                <>
                  <Receipt className="w-3.5 h-3.5" />
                  <span>Log Expense to Trip Budget</span>
                </>
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
