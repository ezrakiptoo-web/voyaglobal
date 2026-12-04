import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Aperture,
  Award,
  BookOpen,
  Camera,
  Check,
  Copy,
  Download,
  Film,
  MapPin,
  Pause,
  Play,
  Printer,
  RotateCw,
  Route as RouteIcon,
  Sliders,
  Sparkles,
  Star,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import type {
  BookingRecord,
  OfflineSavedRoute,
  PassportStampRecord,
  TravelJournalEntryRecord,
  VisitedPlaceRecord,
} from '../types';

export const JOURNAL_PHOTOS_CACHE_PREFIX = 'vg_journal_photos_v1_';

export function readLocalJournalPhotos(uid: string): Record<string, string> {
  if (typeof window === 'undefined' || !uid) return {};
  try {
    const raw = localStorage.getItem(`${JOURNAL_PHOTOS_CACHE_PREFIX}${uid}`);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writeLocalJournalPhoto(uid: string, entryId: string, dataUrl: string) {
  if (typeof window === 'undefined' || !uid) return;
  try {
    const curr = readLocalJournalPhotos(uid);
    curr[entryId] = dataUrl;
    localStorage.setItem(`${JOURNAL_PHOTOS_CACHE_PREFIX}${uid}`, JSON.stringify(curr));
  } catch {
    // Ignore quota errors
  }
}

interface TravelJournalPanelProps {
  currentUserUid: string;
  selectedCityId: string;
  journalEntries: TravelJournalEntryRecord[];
  visitedPlaces: VisitedPlaceRecord[];
  bookings: BookingRecord[];
  savedRoutes: OfflineSavedRoute[];
  passportStamps?: PassportStampRecord[];
  ecoCarbonSavedKg?: number;
  onCreateJournalEntry: (payload: {
    id?: string;
    cityId: string;
    title: string;
    entryDate: string;
    sourceType: TravelJournalEntryRecord['sourceType'];
    placeName: string;
    caption: string;
    highlights: string;
    photoPresetKey: string;
    rating: number;
  }) => Promise<string | null>;
  onDeleteJournalEntry: (entryId: string) => Promise<void>;
}

export function TravelJournalPanel({
  currentUserUid,
  selectedCityId,
  journalEntries,
  visitedPlaces,
  bookings,
  savedRoutes,
  passportStamps = [],
  ecoCarbonSavedKg = 0,
  onCreateJournalEntry,
  onDeleteJournalEntry,
}: TravelJournalPanelProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [localPhotos, setLocalPhotos] = useState<Record<string, string>>(() =>
    readLocalJournalPhotos(currentUserUid)
  );
  const [title, setTitle] = useState('');
  const [placeName, setPlaceName] = useState('');
  const [caption, setCaption] = useState('');
  const [pendingPhotoDataUrl, setPendingPhotoDataUrl] = useState<string | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editorFilter, setEditorFilter] = useState<'none' | 'vivid' | 'golden' | 'bw' | 'cool' | 'warm'>('none');
  const [editorBrightness, setEditorBrightness] = useState(100);
  const [editorContrast, setEditorContrast] = useState(100);
  const [editorRotation, setEditorRotation] = useState(0);
  const [aiCaptionBusy, setAiCaptionBusy] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [reelOpen, setReelOpen] = useState(false);
  const [reelPlaying, setReelPlaying] = useState(true);
  const [reelIndex, setReelIndex] = useState(0);
  const [contestSubmitted, setContestSubmitted] = useState<Record<string, boolean>>({});
  const [copiedPostcard, setCopiedPostcard] = useState(false);
  const greetingEditedRef = useRef(false);
  const [postcardGreeting, setPostcardGreeting] = useState(
    `Greetings from ${activeCity.city}! Unforgettable architecture, local coffee & smooth routes.`
  );

  useEffect(() => {
    setLocalPhotos(readLocalJournalPhotos(currentUserUid));
  }, [currentUserUid]);

  useEffect(() => {
    if (!greetingEditedRef.current) {
      setPostcardGreeting(
        `Greetings from ${activeCity.city}! Unforgettable architecture, local coffee & smooth routes.`
      );
    }
  }, [activeCity.city]);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  const openLiveCamera = async () => {
    setCameraError(null);
    setCameraModalOpen(true);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Live camera API is unavailable in this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `${err.message} You can still upload a photo directly using Attach Photo.`
          : 'Unable to access device camera.'
      );
    }
  };

  const captureCameraFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    const maxW = 720;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      setPendingPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.8));
      stopCameraStream();
      setCameraModalOpen(false);
      setEditorFilter('none');
      setEditorBrightness(100);
      setEditorContrast(100);
      setEditorRotation(0);
      setEditorOpen(true);
    }
  };

  const applyPhotoEdits = () => {
    if (!pendingPhotoDataUrl) return;
    const img = new Image();
    img.onload = () => {
      const rot = ((editorRotation % 360) + 360) % 360;
      const swap = rot === 90 || rot === 270;
      const canvas = document.createElement('canvas');
      canvas.width = swap ? img.height : img.width;
      canvas.height = swap ? img.width : img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const filterParts: string[] = [
        `brightness(${editorBrightness}%)`,
        `contrast(${editorContrast}%)`,
      ];
      if (editorFilter === 'vivid') filterParts.push('saturate(145%)');
      if (editorFilter === 'golden') filterParts.push('sepia(35%) saturate(135%)');
      if (editorFilter === 'bw') filterParts.push('grayscale(100%)');
      if (editorFilter === 'cool') filterParts.push('hue-rotate(15deg) saturate(110%)');
      if (editorFilter === 'warm') filterParts.push('sepia(20%) saturate(120%)');

      ctx.filter = filterParts.join(' ');
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.drawImage(img, -img.width / 2, -img.height / 2);
      setPendingPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.78));
      setEditorOpen(false);
    };
    img.src = pendingPhotoDataUrl;
  };

  const handleAiPhotoAssist = async () => {
    if (!pendingPhotoDataUrl || aiCaptionBusy) return;
    setAiCaptionBusy(true);
    setAiNotice(null);
    try {
      const res = await fetch('/api/ai/photo-assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: pendingPhotoDataUrl,
          city: activeCity.city,
          placeName: placeName.trim(),
        }),
      });
      const rawText = await res.text();
      let data: {
        title?: string;
        suggestedTitle?: string;
        caption?: string;
        placeSuggestion?: string;
        error?: string;
      } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        throw new Error('Malformed JSON response from AI photo analyzer.');
      }
      if (!res.ok) {
        throw new Error(data.error || 'AI photo analyzer returned an error.');
      }
      const nextTitle = data.title || data.suggestedTitle;
      if (nextTitle) setTitle(nextTitle);
      if (data.caption) setCaption(data.caption);
      if (!placeName.trim() && data.placeSuggestion) setPlaceName(data.placeSuggestion);
      setAiNotice('AI scene analysis filled your headline & caption!');
    } catch (err) {
      setAiNotice(
        err instanceof Error
          ? `${err.message} Feel free to write your own note.`
          : 'AI scene helper unavailable — feel free to write your own note.'
      );
    } finally {
      setAiCaptionBusy(false);
    }
  };

  const cityStats = useMemo(() => {
    const placesInCity = visitedPlaces.filter((v) => v.cityId === selectedCityId).length;
    const routesInCity = savedRoutes.filter((r) => r.cityId === selectedCityId).length;
    const totalKm = savedRoutes
      .filter((r) => r.cityId === selectedCityId)
      .reduce((acc, r) => acc + (parseFloat(r.distanceKm) || 0), 0);
    return {
      placesInCity,
      routesInCity,
      totalKm: Number(totalKm.toFixed(1)),
      milestones: journalEntries.length,
    };
  }, [visitedPlaces, savedRoutes, selectedCityId, journalEntries.length]);

  const handlePhotoPick = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 540;
        const scale = Math.min(1, maxW / Math.max(1, img.width));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setPendingPhotoDataUrl(canvas.toDataURL('image/jpeg', 0.72));
        }
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleAutoSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncNotice(null);
    let added = 0;
    try {
      const existingTitles = new Set(journalEntries.map((j) => j.placeName.toLowerCase()));

      for (const v of visitedPlaces.slice(0, 8)) {
        if (existingTitles.has(v.placeName.toLowerCase())) continue;
        await onCreateJournalEntry({
          cityId: v.cityId,
          title: `Visited ${v.placeName}`,
          entryDate: v.visitedDate,
          sourceType: 'auto_visit',
          placeName: v.placeName,
          caption:
            v.reviewNote ||
            `Explored ${v.placeName} in ${v.city}, ${v.country} (${v.rating}/5 experience).`,
          highlights: `${v.category} · ${v.wouldRecommend ? 'Recommended' : 'Logged'}`,
          photoPresetKey: v.cityId,
          rating: v.rating,
        });
        existingTitles.add(v.placeName.toLowerCase());
        added += 1;
      }

      for (const b of bookings.filter((x) => x.status !== 'cancelled').slice(0, 6)) {
        if (existingTitles.has(b.placeName.toLowerCase())) continue;
        const matchedCity =
          GLOBAL_CITIES.find((c) => c.city.toLowerCase() === b.city.toLowerCase()) ||
          activeCity;
        await onCreateJournalEntry({
          cityId: matchedCity.id,
          title: `Check-In · ${b.itemTitle}`,
          entryDate: b.checkInDate,
          sourceType: 'auto_booking',
          placeName: b.placeName,
          caption: `Confirmed NaviaGlobal ${b.category.replace('_', ' ')} reservation in ${b.city}.`,
          highlights: `$${b.amountUsd.toFixed(2)} · Confirmed`,
          photoPresetKey: matchedCity.id,
          rating: 5,
        });
        existingTitles.add(b.placeName.toLowerCase());
        added += 1;
      }

      for (const r of savedRoutes.slice(0, 5)) {
        const routeLabel = `${r.originLabel} → ${r.destLabel}`;
        if (existingTitles.has(routeLabel.toLowerCase())) continue;
        await onCreateJournalEntry({
          cityId: r.cityId,
          title: `Route Completed (${r.distanceKm} km)`,
          entryDate: new Date(r.savedAtMs).toISOString().slice(0, 10),
          sourceType: 'auto_route',
          placeName: routeLabel,
          caption: `Navigated ${r.distanceKm} km (~${r.durationMins} min by ${r.travelMode.toLowerCase()}) offline.`,
          highlights: `${r.steps.length} turn-by-turn waypoints`,
          photoPresetKey: r.cityId,
          rating: 5,
        });
        existingTitles.add(routeLabel.toLowerCase());
        added += 1;
      }

      for (const st of passportStamps.slice(0, 8)) {
        if (existingTitles.has(st.title.toLowerCase())) continue;
        await onCreateJournalEntry({
          cityId: st.cityId,
          title: `Passport Stamp · ${st.badgeName}`,
          entryDate: st.earnedAtIso.slice(0, 10),
          sourceType: 'auto_stamp',
          placeName: st.title,
          caption: `Unlocked ${st.stampType} badge "${st.badgeName}" in ${st.city}, ${st.country}.`,
          highlights: st.discountCode ? `Reward ${st.discountCode}` : `${st.stampType} collectible`,
          photoPresetKey: st.cityId,
          rating: 5,
        });
        existingTitles.add(st.title.toLowerCase());
        added += 1;
      }

      setSyncNotice(
        added > 0
          ? `Auto-stitched ${added} new milestone${added > 1 ? 's' : ''} from your visits, bookings, routes & passport stamps.`
          : 'Your trip capsule is already up to date with all visited places, bookings, routes, and stamps.'
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !caption.trim()) return;
    const entryId = await onCreateJournalEntry({
      cityId: selectedCityId,
      title: title.trim(),
      entryDate: new Date().toISOString().slice(0, 10),
      sourceType: 'manual',
      placeName: placeName.trim() || activeCity.city,
      caption: caption.trim(),
      highlights: `Photo Memory · ${activeCity.city}`,
      photoPresetKey: selectedCityId,
      rating: 5,
    });
    if (entryId && pendingPhotoDataUrl) {
      writeLocalJournalPhoto(currentUserUid, entryId, pendingPhotoDataUrl);
      setLocalPhotos(readLocalJournalPhotos(currentUserUid));
    }
    setTitle('');
    setPlaceName('');
    setCaption('');
    setPendingPhotoDataUrl(null);
  };

  const downloadPostcardPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 560;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Warm dark charcoal & orange editorial postcard canvas
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, 960, 560);
    ctx.strokeStyle = '#ea580c';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, 920, 520);

    // Stamp box
    ctx.strokeStyle = 'rgba(249,115,22,0.7)';
    ctx.lineWidth = 2;
    ctx.strokeRect(790, 48, 118, 128);
    ctx.fillStyle = '#fb923c';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('NAVIAGLOBAL', 804, 88);
    ctx.fillStyle = '#e5e5e5';
    ctx.font = '12px monospace';
    ctx.fillText(activeCity.city.toUpperCase(), 804, 114);
    ctx.fillText(new Date().toISOString().slice(0, 10), 804, 138);

    // Headline
    ctx.fillStyle = '#fb923c';
    ctx.font = '600 18px sans-serif';
    ctx.fillText(`TRIP POSTCARD · ${activeCity.city.toUpperCase()}, ${activeCity.country.toUpperCase()}`, 52, 74);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(`${activeCity.city} Field Journal`, 52, 128);

    ctx.fillStyle = '#d4d4d8';
    ctx.font = '18px sans-serif';
    ctx.fillText(postcardGreeting.slice(0, 68), 52, 174);
    if (postcardGreeting.length > 68) {
      ctx.fillText(postcardGreeting.slice(68, 136), 52, 200);
    }

    // Recent milestones list on postcard
    ctx.fillStyle = '#f97316';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('CAPTURED MILESTONES & ROUTES', 52, 256);

    const previewItems = journalEntries.slice(0, 5);
    ctx.fillStyle = '#f4f4f5';
    ctx.font = '16px sans-serif';
    previewItems.forEach((item, idx) => {
      ctx.fillText(
        `• ${item.entryDate} — ${item.title} (${item.placeName})`.slice(0, 74),
        52,
        292 + idx * 34
      );
    });

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '13px monospace';
    ctx.fillText(
      `Summary: ${cityStats.milestones} Milestones · ${passportStamps.length} Stamps · ${cityStats.totalKm} km Routes · ${ecoCarbonSavedKg.toFixed(2)} kg CO₂ Saved`,
      52,
      504
    );

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `naviaglobal-postcard-${activeCity.id}.png`;
    a.click();
  };

  const copyShareSummary = async () => {
    const lines = [
      `NaviaGlobal Trip Postcard · ${activeCity.city}, ${activeCity.country}`,
      postcardGreeting,
      '',
      ...journalEntries
        .slice(0, 6)
        .map((j) => `• ${j.entryDate} | ${j.title} — ${j.caption}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedPostcard(true);
      setTimeout(() => setCopiedPostcard(false), 1800);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    if (!reelOpen || !reelPlaying || journalEntries.length <= 1) return;
    const timer = window.setInterval(() => {
      setReelIndex((prev) => (prev + 1) % journalEntries.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [reelOpen, reelPlaying, journalEntries.length]);

  return (
    <div className="space-y-6">
      {/* Auto-Sync & Postcard Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-orange-600 dark:text-orange-400" />
                <span>Automated Travel Journal</span>
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                Auto-compiles your rated visits, bookings, GPS routes, and photos into a living timeline.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleAutoSync()}
              disabled={syncing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{syncing ? 'Stitching...' : 'Auto-Generate Trip Capsule'}</span>
            </button>
          </div>

          {syncNotice && (
            <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 text-xs text-emerald-800 dark:text-emerald-300">
              {syncNotice}
            </div>
          )}

          {/* Manual Photo Moment Form */}
          <form onSubmit={handleManualAdd} className="space-y-2.5 pt-2 border-t border-neutral-100 dark:border-neutral-800 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Milestone headline (e.g. Golden Hour at Table Bay)"
                className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              />
              <input
                type="text"
                value={placeName}
                onChange={(e) => setPlaceName(e.target.value)}
                placeholder={`Location in ${activeCity.city}`}
                className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              />
            </div>
            <textarea
              required
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Write your travel note or highlight..."
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
            />
            {pendingPhotoDataUrl && (
              <div className="p-2.5 rounded-lg border border-orange-300 dark:border-orange-500/30 bg-orange-50/50 dark:bg-black/60 flex items-center gap-3">
                <img
                  src={pendingPhotoDataUrl}
                  alt="Pending journal photo"
                  className="w-16 h-12 rounded-md object-cover border border-neutral-200 dark:border-neutral-800 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-neutral-900 dark:text-white truncate">
                    Photo ready to attach
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {aiNotice || 'Run AI Caption Assist or open the Photo Editor before posting.'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 font-semibold hover:border-orange-500 cursor-pointer"
                  >
                    <Sliders className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    disabled={aiCaptionBusy}
                    onClick={() => void handleAiPhotoAssist()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>{aiCaptionBusy ? 'Analyzing...' : 'AI Caption'}</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handlePhotoPick(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-orange-500/30 text-neutral-800 dark:text-neutral-200 font-semibold hover:border-orange-500 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{pendingPhotoDataUrl ? 'Change Photo' : 'Attach Photo'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void openLiveCamera()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-orange-500/30 text-neutral-800 dark:text-neutral-200 font-semibold hover:border-orange-500 cursor-pointer"
                >
                  <Aperture className="w-3.5 h-3.5 text-orange-500" />
                  <span>Live Camera</span>
                </button>
              </div>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-neutral-900 dark:bg-orange-600 text-white font-semibold cursor-pointer"
              >
                Add Journal Entry
              </button>
            </div>
          </form>
        </div>

        {/* Shareable Digital Postcard Preview */}
        <div className="lg:col-span-5 p-6 rounded-xl border border-orange-400/40 bg-neutral-950 text-white flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-mono text-orange-400">
                POSTCARD EDITION · {activeCity.city.toUpperCase()}
              </div>
              <h4 className="font-display text-xl font-bold mt-0.5">
                {activeCity.city}, {activeCity.country}
              </h4>
            </div>
            <div className="px-2.5 py-2 border border-orange-500/50 rounded-md text-center font-mono text-[10px] leading-tight text-orange-300 shrink-0">
              <div>VG STAMP</div>
              <div>{new Date().toISOString().slice(0, 7)}</div>
            </div>
          </div>

          <input
            type="text"
            value={postcardGreeting}
            onChange={(e) => {
              greetingEditedRef.current = true;
              setPostcardGreeting(e.target.value);
            }}
            aria-label="Edit postcard greeting"
            className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/15 text-xs text-neutral-100"
          />

          <div className="grid grid-cols-4 gap-2 text-center py-2 border-y border-white/10 text-xs font-mono tabular-nums">
            <div>
              <div className="text-neutral-400 text-[10px]">Milestones</div>
              <div className="font-bold text-orange-400">{cityStats.milestones}</div>
            </div>
            <div>
              <div className="text-neutral-400 text-[10px]">Stamps</div>
              <div className="font-bold text-white">{passportStamps.length}</div>
            </div>
            <div>
              <div className="text-neutral-400 text-[10px]">Routes Mapped</div>
              <div className="font-bold text-white">{cityStats.totalKm} km</div>
            </div>
            <div>
              <div className="text-neutral-400 text-[10px]">CO₂ Saved</div>
              <div className="font-bold text-emerald-400">{ecoCarbonSavedKg.toFixed(1)} kg</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadPostcardPng}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Postcard PNG</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setReelIndex(0);
                setReelPlaying(true);
                setReelOpen(true);
              }}
              disabled={journalEntries.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-orange-400/50 bg-orange-500/20 hover:bg-orange-500/30 disabled:opacity-40 text-orange-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Film className="w-3.5 h-3.5" />
              <span>Play Highlight Reel</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/20 hover:border-orange-400 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Photo Book</span>
            </button>
            <button
              type="button"
              onClick={() => void copyShareSummary()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/20 hover:border-orange-400 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {copiedPostcard ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Story</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Chronological Trip Timeline */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
        <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
          Chronological Trip Timeline ({journalEntries.length})
        </h3>
        {journalEntries.length === 0 ? (
          <div className="p-8 rounded-xl border border-dashed border-neutral-200 dark:border-neutral-800 text-center space-y-2">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Click "Auto-Sync Trips &amp; Routes" above to compile your visited places, bookings, and offline routes into timeline cards.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {journalEntries.map((entry) => {
              const photo = localPhotos[entry.id];
              return (
                <article
                  key={entry.id}
                  className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    {photo && (
                      <img
                        src={photo}
                        alt={entry.title}
                        className="w-full h-36 object-cover rounded-lg border border-neutral-200 dark:border-neutral-800"
                      />
                    )}
                    <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
                      <span>
                        {entry.entryDate} · {entry.city}
                      </span>
                      <button
                        type="button"
                        onClick={() => void onDeleteJournalEntry(entry.id)}
                        className="text-neutral-400 hover:text-red-500 cursor-pointer"
                        aria-label="Delete journal entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <h4 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                      {entry.title}
                    </h4>
                    <div className="text-xs text-orange-600 dark:text-orange-400 font-medium flex items-center gap-1">
                      {entry.sourceType === 'auto_route' ? (
                        <RouteIcon className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{entry.placeName}</span>
                    </div>
                    <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                      {entry.caption}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-neutral-200/70 dark:border-neutral-800 text-[11px] text-neutral-500">
                    <span>{entry.highlights || 'Trip Memory'}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setContestSubmitted((prev) => ({
                            ...prev,
                            [entry.id]: true,
                          }))
                        }
                        className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                          contestSubmitted[entry.id]
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-orange-600 dark:text-orange-400 hover:underline'
                        }`}
                      >
                        <Award className="w-3 h-3" />
                        <span>{contestSubmitted[entry.id] ? 'In Contest' : 'Enter Contest'}</span>
                      </button>
                      <span className="inline-flex items-center gap-0.5 font-mono text-amber-600 dark:text-amber-400">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        {entry.rating}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Auto Highlight Video Storyboard Modal */}
      {reelOpen && journalEntries.length > 0 && (() => {
        const currentSlide = journalEntries[reelIndex % journalEntries.length];
        const slidePhoto = localPhotos[currentSlide.id];
        return (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Trip Highlight Video Storyboard"
          >
            <div className="w-full max-w-2xl rounded-2xl border border-orange-500/40 bg-neutral-950 text-white overflow-hidden shadow-2xl">
              <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
                <div className="text-xs font-mono text-orange-400">
                  HIGHLIGHT REEL · SLIDE {(reelIndex % journalEntries.length) + 1} / {journalEntries.length}
                </div>
                <button
                  type="button"
                  onClick={() => setReelOpen(false)}
                  aria-label="Close highlight reel"
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative aspect-video bg-black flex flex-col justify-end p-6 overflow-hidden">
                {slidePhoto && (
                  <img
                    src={slidePhoto}
                    alt={currentSlide.title}
                    className="absolute inset-0 w-full h-full object-cover opacity-70 transition-all duration-700"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/45 to-transparent" />
                <div className="relative z-10 space-y-1.5">
                  <div className="text-xs font-mono text-orange-400">
                    {currentSlide.entryDate} · {currentSlide.city} · {currentSlide.placeName}
                  </div>
                  <h4 className="font-display text-2xl font-bold text-white">
                    {currentSlide.title}
                  </h4>
                  <p className="text-sm text-neutral-200 leading-relaxed">
                    {currentSlide.caption}
                  </p>
                </div>
              </div>
              <div className="px-5 py-3.5 flex items-center justify-between gap-2 bg-neutral-900">
                <button
                  type="button"
                  onClick={() =>
                    setReelIndex((prev) => (prev - 1 + journalEntries.length) % journalEntries.length)
                  }
                  className="px-3 py-1.5 rounded-lg border border-white/15 text-xs font-semibold cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setReelPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-xs font-semibold cursor-pointer"
                >
                  {reelPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{reelPlaying ? 'Pause Storyboard' : 'Play Storyboard'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setReelIndex((prev) => (prev + 1) % journalEntries.length)
                  }
                  className="px-3 py-1.5 rounded-lg border border-white/15 text-xs font-semibold cursor-pointer"
                >
                  Next Slide
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Live getUserMedia Camera Modal */}
      {cameraModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Live Travel Camera"
        >
          <div className="w-full max-w-lg rounded-2xl border border-orange-500/40 bg-neutral-950 text-white overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Aperture className="w-4 h-4 text-orange-400" />
                <span>Live Travel Camera · {activeCity.city}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraModalOpen(false);
                }}
                aria-label="Close live camera"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {cameraError ? (
                <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-950/30 text-xs text-amber-200">
                  {cameraError}
                </div>
              ) : (
                <div className="aspect-video rounded-xl overflow-hidden bg-black border border-white/10">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    setCameraModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-lg border border-white/15 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                {!cameraError && (
                  <button
                    type="button"
                    onClick={captureCameraFrame}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-xs font-bold text-white cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Snap Photo</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Canvas Photo Editor Modal */}
      {editorOpen && pendingPhotoDataUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Travel Photo Editor"
        >
          <div className="w-full max-w-xl rounded-2xl border border-orange-500/40 bg-neutral-950 text-white overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Sliders className="w-4 h-4 text-orange-400" />
                <span>Photo Filter &amp; Crop Studio</span>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Close photo editor"
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="aspect-video rounded-xl overflow-hidden bg-black border border-white/10 flex items-center justify-center">
                <img
                  src={pendingPhotoDataUrl}
                  alt="Editing preview"
                  style={{
                    transform: `rotate(${editorRotation}deg)`,
                    filter: [
                      `brightness(${editorBrightness}%)`,
                      `contrast(${editorContrast}%)`,
                      editorFilter === 'vivid' ? 'saturate(145%)' : '',
                      editorFilter === 'golden' ? 'sepia(35%) saturate(135%)' : '',
                      editorFilter === 'bw' ? 'grayscale(100%)' : '',
                      editorFilter === 'cool' ? 'hue-rotate(15deg) saturate(110%)' : '',
                      editorFilter === 'warm' ? 'sepia(20%) saturate(120%)' : '',
                    ]
                      .filter(Boolean)
                      .join(' '),
                  }}
                  className="max-h-64 w-auto object-contain transition-all"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'none', label: 'Original' },
                    { id: 'vivid', label: 'Vivid' },
                    { id: 'golden', label: 'Golden' },
                    { id: 'bw', label: 'B&W' },
                    { id: 'cool', label: 'Cool' },
                    { id: 'warm', label: 'Warm' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setEditorFilter(preset.id)}
                    className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                      editorFilter === preset.id
                        ? 'border-orange-500 bg-orange-600 text-white'
                        : 'border-white/15 bg-white/5 text-neutral-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setEditorRotation((r) => (r + 90) % 360)}
                  className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:border-orange-400 text-neutral-200 font-semibold cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Rotate 90°</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1">
                  <div className="flex justify-between">
                    <span>Brightness</span>
                    <span className="font-mono">{editorBrightness}%</span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={140}
                    value={editorBrightness}
                    onChange={(e) => setEditorBrightness(Number(e.target.value))}
                    className="w-full accent-orange-500"
                  />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between">
                    <span>Contrast</span>
                    <span className="font-mono">{editorContrast}%</span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={140}
                    value={editorContrast}
                    onChange={(e) => setEditorContrast(Number(e.target.value))}
                    className="w-full accent-orange-500"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 rounded-lg border border-white/15 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={applyPhotoEdits}
                  className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 font-bold text-white cursor-pointer"
                >
                  Apply Edits
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
