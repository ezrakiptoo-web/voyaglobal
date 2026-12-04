import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Film,
  MapPin,
  Pause,
  Play,
  Share2,
  Sparkles,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../../data/globalData';
import type { SubscriptionTier, TravelJournalEntryRecord } from '../../types';
import { safeParseResponseJson } from '../../utils/safeFetch';

interface AiPhotoRecapStudioProps {
  selectedCityId: string;
  subscriptionTier: SubscriptionTier;
  journalEntries: TravelJournalEntryRecord[];
  onSelectCity: (cityId: string) => void;
  onShareRecapToCommunity?: (summary: string) => Promise<void>;
}

const TRACKS = [
  { id: 'savanna-dawn', label: 'Savanna Dawn (Acoustic Chill)' },
  { id: 'city-skyline', label: 'City Skyline (Warm Lo-Fi)' },
  { id: 'coastal-breeze', label: 'Coastal Breeze (Acoustic)' },
];

export function AiPhotoRecapStudio({
  selectedCityId,
  subscriptionTier,
  journalEntries,
  onSelectCity,
  onShareRecapToCommunity,
}: AiPhotoRecapStudioProps) {
  // Photo-to-Destination Search
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoMatch, setPhotoMatch] = useState<{
    detectedPlace: string;
    closestCityId: string;
    confidencePct: number;
    whyItMatches: string;
    suggestedVibe: string;
    topActivities: string[];
  } | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // AI Trip Recap Video Studio
  const [trackId, setTrackId] = useState(TRACKS[0].id);
  const [isPlaying, setIsPlaying] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [recapNotice, setRecapNotice] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const slides =
    journalEntries.length > 0
      ? journalEntries.slice(0, 5).map((j) => ({
          title: j.title,
          subtitle: `${j.city} · ${j.entryDate}`,
          caption: (j.caption || j.highlights || '').slice(0, 90),
          photoUrl: undefined,
        }))
      : [
          {
            title: `Arrival in ${activeCity.city}`,
            subtitle: `${activeCity.country} · Morning Light`,
            caption: activeCity.knownFor.slice(0, 90),
            photoUrl: undefined,
          },
          {
            title: activeCity.highlights[0] || `${activeCity.city} Landmarks`,
            subtitle: 'Golden Hour Explorer Highlight',
            caption: 'Captured during our Navia Verified curated route.',
            photoUrl: undefined,
          },
          {
            title: 'Local Gastronomy & Hidden Gem',
            subtitle: 'Evening Reflections',
            caption: 'Warm hospitality, local flavors, and unforgettable skies.',
            photoUrl: undefined,
          },
        ];

  const showWatermark = subscriptionTier === 'free';

  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, 3200);
    return () => window.clearInterval(id);
  }, [isPlaying, slides.length]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const current = slides[slideIdx % slides.length];
    const w = canvas.width;
    const h = canvas.height;

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0B1D3A');
    grad.addColorStop(1, '#0D9488');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(w * 0.82, h * 0.25, 70, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#5EEAD4';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(current.subtitle.toUpperCase(), 28, 48);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(current.title.slice(0, 38), 28, 86);

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '14px sans-serif';
    ctx.fillText(current.caption.slice(0, 68), 28, 120);

    const trackLabel = TRACKS.find((t) => t.id === trackId)?.label || 'Soundtrack';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '12px monospace';
    ctx.fillText(`♪ ${trackLabel} · Slide ${slideIdx + 1}/${slides.length}`, 28, h - 22);

    if (showWatermark) {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText('Made with NaviaGlobal Free', w - 175, h - 22);
    }
  }, [slideIdx, slides, trackId, showWatermark]);

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError(null);
    setPhotoLoading(true);
    try {
      const reader = new FileReader();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(file);
      });
      setPhotoPreview(dataUrl);

      const res = await fetch('/api/ai/photo-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: file.type || 'image/jpeg',
        }),
      });
      const parsed = await safeParseResponseJson<{
        detectedPlace?: string;
        closestCityId?: string;
        confidencePct?: number;
        whyItMatches?: string;
        suggestedVibe?: string;
        topActivities?: string[];
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.detectedPlace) {
        throw new Error(parsed.error || parsed.data?.error || 'Could not identify photo destination.');
      }
      setPhotoMatch({
        detectedPlace: parsed.data.detectedPlace,
        closestCityId: parsed.data.closestCityId || 'nairobi',
        confidencePct: Number(parsed.data.confidencePct || 86),
        whyItMatches: parsed.data.whyItMatches || 'Visual match with architecture & scenery.',
        suggestedVibe: parsed.data.suggestedVibe || 'Cultural Explorer',
        topActivities: Array.isArray(parsed.data.topActivities) ? parsed.data.topActivities : [],
      });
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to run visual search.');
    } finally {
      setPhotoLoading(false);
    }
  };

  const handleExportRecapCard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `navia-trip-recap-${activeCity.id}.png`;
    a.click();
    setRecapNotice(
      showWatermark
        ? 'Recap frame saved locally (Explorer & Premium remove the Navia watermark).'
        : 'Clean watermark-free recap highlight exported!'
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Photo-to-Destination Visual Search */}
      <section className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Camera className="w-5 h-5 text-[#0D9488]" />
          <div>
            <h3 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
              Photo-to-Destination Search
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Upload any travel screenshot or street photo — Navia matches the closest hub &amp; bookable experiences.
            </p>
          </div>
        </div>

        <label className="block border-2 border-dashed border-slate-300 dark:border-teal-500/30 rounded-xl p-4 text-center cursor-pointer hover:border-[#0D9488]">
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
          />
          <div className="text-xs font-semibold text-[#0B1D3A] dark:text-white">
            {photoLoading ? 'Analyzing visual landmarks...' : 'Click to upload destination photo'}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            JPG, PNG or WebP screenshot
          </div>
        </label>

        {photoPreview && (
          <img
            src={photoPreview}
            alt="Uploaded destination preview"
            className="w-full h-36 object-cover rounded-xl border border-slate-200 dark:border-slate-700"
          />
        )}

        {photoError && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/35 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
            {photoError}
          </div>
        )}

        {photoMatch && (
          <div className="rounded-xl border border-teal-300 dark:border-teal-500/30 bg-teal-50/70 dark:bg-teal-950/35 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#0B1D3A] dark:text-white">
                Match: {photoMatch.detectedPlace}
              </span>
              <span className="font-mono font-bold text-[#0D9488] tabular-nums">
                {photoMatch.confidencePct}% Match
              </span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">{photoMatch.whyItMatches}</p>
            <div className="flex flex-wrap gap-1.5">
              {photoMatch.topActivities.slice(0, 3).map((act) => (
                <span
                  key={act}
                  className="px-2 py-0.5 rounded bg-white dark:bg-[#061021] border border-slate-200 dark:border-slate-700 text-[11px]"
                >
                  {act}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onSelectCity(photoMatch.closestCityId)}
              className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Open Matched Hub ({photoMatch.closestCityId})</span>
            </button>
          </div>
        )}
      </section>

      {/* AI Trip Recap Reel Studio */}
      <section className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Film className="w-5 h-5 text-[#EA580C]" />
            <div>
              <h3 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
                AI Trip Recap Highlight Reel
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Combines your journal captions, stops &amp; royalty-free soundtrack.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-[#061021] text-slate-700 dark:text-slate-300">
            {showWatermark ? 'Free Plan Watermark' : 'Clean Pro Export'}
          </span>
        </div>

        <canvas
          ref={canvasRef}
          width={640}
          height={240}
          className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-[#0B1D3A]"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <select
            value={trackId}
            onChange={(e) => setTrackId(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
          >
            {TRACKS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1D3A] dark:bg-[#0D9488] text-white font-semibold cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play Reel'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportRecapCard}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save Frame</span>
            </button>
            {onShareRecapToCommunity && (
              <button
                type="button"
                onClick={() =>
                  void onShareRecapToCommunity(
                    `Shared my ${activeCity.city} AI Trip Recap (${slides.map((s) => s.title).join(' -> ')})`
                  ).then(() => setRecapNotice('Recap story posted to Community Feed!'))
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EA580C] text-white font-bold cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Post Recap</span>
              </button>
            )}
          </div>
        </div>

        {recapNotice && (
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/35 px-3 py-1.5 text-[11px] text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{recapNotice}</span>
          </div>
        )}
      </section>
    </div>
  );
}
