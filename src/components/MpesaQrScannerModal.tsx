import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import jsQR from 'jsqr';
import {
  AlertCircle,
  Camera,
  ImageUp,
  QrCode,
  RefreshCw,
  SwitchCamera,
  X,
} from 'lucide-react';
import { parseMpesaMerchantQr, type ParsedMpesaMerchantQr } from '../utils/mpesaQrParser';

interface MpesaQrScannerModalProps {
  open: boolean;
  preferredServiceType?: 'pay_bill' | 'buy_goods';
  onClose: () => void;
  onScanSuccess: (merchant: ParsedMpesaMerchantQr) => void;
}

interface NativeBarcodeDetector {
  detect: (source: HTMLVideoElement | HTMLCanvasElement | ImageBitmap) => Promise<Array<{ rawValue?: string }>>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats?: string[] }) => NativeBarcodeDetector;
  }
}

export function MpesaQrScannerModal({
  open,
  preferredServiceType,
  onClose,
  onScanSuccess,
}: MpesaQrScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const handledScanRef = useRef(false);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'error'>('starting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [manualQrText, setManualQrText] = useState('');
  const [showManualPanel, setShowManualPanel] = useState(false);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleDecodedPayload = useCallback(
    (rawText: string): boolean => {
      if (handledScanRef.current) return true;
      const parsed = parseMpesaMerchantQr(rawText, preferredServiceType);
      if (!parsed) {
        setErrorMsg(
          `QR detected ("${rawText.slice(0, 48)}${rawText.length > 48 ? '...' : ''}"), but it does not contain a valid M-Pesa PayBill or Buy Goods Till code.`
        );
        return false;
      }
      handledScanRef.current = true;
      stopCamera();
      onScanSuccess(parsed);
      return true;
    },
    [onScanSuccess, preferredServiceType, stopCamera]
  );

  const startScannerLoop = useCallback(() => {
    const nativeDetector =
      typeof window !== 'undefined' && typeof window.BarcodeDetector === 'function'
        ? new window.BarcodeDetector({ formats: ['qr_code'] })
        : null;

    let lastNativeAttempt = 0;

    const tick = async () => {
      if (handledScanRef.current) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (vw > 0 && vh > 0) {
          if (canvas.width !== vw || canvas.height !== vh) {
            canvas.width = vw;
            canvas.height = vh;
          }
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(video, 0, 0, vw, vh);
            const imgData = ctx.getImageData(0, 0, vw, vh);
            const decoded = jsQR(imgData.data, vw, vh, {
              inversionAttempts: 'dontInvert',
            });
            if (decoded?.data) {
              const ok = handleDecodedPayload(decoded.data);
              if (ok) return;
            } else if (nativeDetector && performance.now() - lastNativeAttempt > 250) {
              lastNativeAttempt = performance.now();
              try {
                const hits = await nativeDetector.detect(canvas);
                const firstRaw = hits.find((h) => h.rawValue)?.rawValue;
                if (firstRaw) {
                  const ok = handleDecodedPayload(firstRaw);
                  if (ok) return;
                }
              } catch {
                // Fallback safely to jsQR on next animation frame
              }
            }
          }
        }
      }

      rafRef.current = requestAnimationFrame(() => {
        void tick();
      });
    };

    rafRef.current = requestAnimationFrame(() => {
      void tick();
    });
  }, [handleDecodedPayload]);

  const startCamera = useCallback(async () => {
    stopCamera();
    handledScanRef.current = false;
    setCameraState('starting');
    setErrorMsg(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setErrorMsg(
        'Camera API is unavailable in this browser or context. You can upload a merchant QR image or paste a QR code below.'
      );
      setShowManualPanel(true);
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        // Retry with permissive constraints in case facingMode exact/ideal fails on desktop webcams
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraState('active');
      startScannerLoop();
    } catch (err) {
      setCameraState('error');
      const reason =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access or upload a QR photo below.'
          : 'No active camera found on this device. Upload a merchant QR photo or paste QR details below.';
      setErrorMsg(reason);
      setShowManualPanel(true);
    }
  }, [facingMode, startScannerLoop, stopCamera]);

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    void startCamera();
    return () => {
      stopCamera();
    };
  }, [open, startCamera, stopCamera]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, stopCamera]);

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 1400;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, canvas.width, canvas.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (!decoded?.data) {
          setErrorMsg('No QR code found in the selected image. Try a clearer crop of the merchant QR stand.');
          return;
        }
        handleDecodedPayload(decoded.data);
      };
      img.onerror = () => setErrorMsg('Unable to read the selected image file.');
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleManualSubmit = () => {
    setErrorMsg(null);
    const trimmed = manualQrText.trim();
    if (!trimmed) {
      setErrorMsg('Paste an M-Pesa PayBill or Buy Goods QR payload to parse.');
      return;
    }
    handleDecodedPayload(trimmed);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mpesa-qr-scanner-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-emerald-500/30 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white overflow-hidden shadow-2xl">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h2
                id="mpesa-qr-scanner-title"
                className="font-display text-base font-bold leading-tight truncate"
              >
                Scan M-Pesa Merchant QR
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                Point camera at a Lipa na M-Pesa PayBill or Buy Goods Till QR stand
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close QR scanner"
            className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Camera Viewfinder */}
        <div className="p-5 space-y-4">
          <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-neutral-950 border border-neutral-800">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Viewfinder Target Reticle */}
            {cameraState === 'active' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative w-52 h-52 sm:w-56 sm:h-56">
                  <div className="absolute top-0 left-0 w-7 h-7 border-t-2 border-l-2 border-emerald-400 rounded-tl-lg" />
                  <div className="absolute top-0 right-0 w-7 h-7 border-t-2 border-r-2 border-emerald-400 rounded-tr-lg" />
                  <div className="absolute bottom-0 left-0 w-7 h-7 border-b-2 border-l-2 border-emerald-400 rounded-bl-lg" />
                  <div className="absolute bottom-0 right-0 w-7 h-7 border-b-2 border-r-2 border-emerald-400 rounded-br-lg" />
                  <div className="absolute inset-x-2 top-1/2 h-0.5 bg-emerald-400/80 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                </div>
              </div>
            )}

            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-neutral-950/90 text-neutral-200 text-xs">
                <RefreshCw className="w-6 h-6 text-emerald-400 animate-spin" />
                <span>Starting device camera...</span>
              </div>
            )}

            {cameraState === 'error' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-5 text-center bg-neutral-950/95 text-neutral-200">
                <Camera className="w-8 h-8 text-neutral-500" />
                <p className="text-xs text-neutral-300 max-w-xs">
                  Camera feed inactive. Retry camera permission or upload a QR image below.
                </p>
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Camera</span>
                </button>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Scanner Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black hover:border-emerald-400 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                <SwitchCamera className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{facingMode === 'environment' ? 'Use Front Camera' : 'Use Rear Camera'}</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black hover:border-emerald-400 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ImageUp className="w-3.5 h-3.5 text-orange-500" />
                <span>Upload QR Photo</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowManualPanel((prev) => !prev)}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              {showManualPanel ? 'Hide QR Input' : 'Enter QR Code Manually'}
            </button>
          </div>

          {showManualPanel && (
            <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-2.5">
              <label className="block space-y-1 text-xs">
                <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                  Paste M-Pesa Merchant QR String or Code
                </span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualQrText}
                    onChange={(e) => setManualQrText(e.target.value)}
                    placeholder="e.g. PB|888880|142908812|KPLC Prepaid|1000 or BG|554433|Java House|450"
                    className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs font-mono text-neutral-950 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleManualSubmit}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Decode QR
                  </button>
                </div>
              </label>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
