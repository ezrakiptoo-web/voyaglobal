import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  CreditCard,
  Film,
  Heart,
  MapPin,
  Megaphone,
  MessageCircle,
  Pause,
  Play,
  Send,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import { SUPPORTED_CURRENCIES } from '../config/countryConfig';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import { GLOBAL_CITIES } from '../data/globalData';
import type {
  AppTab,
  OwnerPaymentChannel,
  SupportedCurrencyCode,
  VideoPanelAdCampaign,
} from '../types';

interface VideoFeedClip {
  id: string;
  isSponsoredAd: boolean;
  adId?: string;
  creatorName: string;
  creatorHandle: string;
  city: string;
  country: string;
  category:
    | 'food'
    | 'wildlife'
    | 'culture'
    | 'adventure'
    | 'beaches'
    | 'nightlife'
    | 'budget_travel'
    | 'safety_tips';
  title: string;
  caption: string;
  posterPreset: 'safari' | 'coast' | 'city' | 'culinary' | 'mountain';
  durationSec: number;
  videoUrl?: string;
  videoMimeType?: string;
  autoPlayMuted?: boolean;
  likes: number;
  comments: Array<{ id: string; author: string; text: string; timeLabel: string }>;
  ctaLabel?: string;
  offerPriceUsd?: number;
  followingCreator?: boolean;
}

interface VideoPanelHubProps {
  selectedCityId: string;
  userName: string;
  userCurrency: SupportedCurrencyCode;
  walletBalanceUsd: number;
  onNavigateTab: (tab: AppTab) => void;
  onSelectCityByName?: (cityName: string) => void;
  onNotify?: (msg: string) => void;
}

const POSTER_GRADIENTS: Record<VideoFeedClip['posterPreset'], string> = {
  safari: 'from-amber-900 via-stone-900 to-emerald-950',
  coast: 'from-cyan-900 via-teal-900 to-slate-950',
  city: 'from-slate-900 via-indigo-950 to-zinc-950',
  culinary: 'from-orange-950 via-rose-950 to-neutral-950',
  mountain: 'from-emerald-950 via-slate-900 to-stone-950',
};

const SEED_REEL_CLIPS: VideoFeedClip[] = [
  {
    id: 'reel-nairobi-sunrise',
    isSponsoredAd: false,
    creatorName: 'Amina Wanjiku',
    creatorHandle: '@amina.explores',
    city: 'Nairobi',
    country: 'Kenya',
    category: 'wildlife',
    title: 'Rhinos with a City Skyline · Nairobi National Park',
    caption: '6:15 AM gate entry gives you golden light behind the giraffes with Nairobi towers behind them.',
    posterPreset: 'safari',
    durationSec: 19,
    likes: 1284,
    followingCreator: true,
    comments: [
      { id: 'c1', author: 'Marcus K.', text: 'Which gate is fastest from Westlands?', timeLabel: '12m' },
      { id: 'c2', author: 'Amina Wanjiku', text: 'Main Langata Gate right before 6:30 AM!', timeLabel: '8m' },
    ],
  },
  {
    id: 'reel-kyoto-street',
    isSponsoredAd: false,
    creatorName: 'Kenji Takahashi',
    creatorHandle: '@kenji.frames',
    city: 'Kyoto',
    country: 'Japan',
    category: 'food',
    title: 'Nishiki Market Late-Afternoon Matcha & Skewers',
    caption: 'Skip the midday crowd and grab roasted sesame dango + fresh yuba sashimi after 4 PM.',
    posterPreset: 'culinary',
    durationSec: 24,
    likes: 2190,
    followingCreator: true,
    comments: [
      { id: 'c3', author: 'Elena M.', text: 'Saved for our October Japan itinerary!', timeLabel: '1h' },
    ],
  },
  {
    id: 'reel-diani-reef',
    isSponsoredAd: false,
    creatorName: 'Tariq Hassan',
    creatorHandle: '@swahili.coast',
    city: 'Diani',
    country: 'Kenya',
    category: 'beaches',
    title: 'Low-Tide Sandbar Walk · Chale & Diani Reef',
    caption: 'Best tide window between 11:00 and 13:30 — bring reef shoes and waterproof pouch.',
    posterPreset: 'coast',
    durationSec: 16,
    likes: 940,
    followingCreator: false,
    comments: [],
  },
];

export const VideoPanelHub: React.FC<VideoPanelHubProps> = ({
  selectedCityId,
  userName,
  userCurrency,
  walletBalanceUsd,
  onNavigateTab,
  onSelectCityByName,
  onNotify,
}) => {
  const activeCity = useMemo(
    () => GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0],
    [selectedCityId]
  );

  const [feedMode, setFeedMode] = useState<'for_you' | 'following' | 'destination'>('for_you');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sponsoredAds, setSponsoredAds] = useState<VideoPanelAdCampaign[]>([]);
  const [clips, setClips] = useState<VideoFeedClip[]>(SEED_REEL_CLIPS);
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [commentText, setCommentText] = useState('');

  // Promote Video Ad modal state
  const [adModalOpen, setAdModalOpen] = useState(false);
  const [adTitle, setAdTitle] = useState('');
  const [adCaption, setAdCaption] = useState('');
  const [adCity, setAdCity] = useState(activeCity.city);
  const [adCountry, setAdCountry] = useState(activeCity.country);
  const [adCategory, setAdCategory] = useState<VideoPanelAdCampaign['category']>('adventure');
  const [adCtaLabel, setAdCtaLabel] = useState('Book Experience');
  const [adOfferUsd, setAdOfferUsd] = useState('120');
  const { userCurrency: globalCurrency } = useGlobalPreferences();
  const [adBudget, setAdBudget] = useState('45');
  const [adCurrency, setAdCurrency] = useState<SupportedCurrencyCode>(globalCurrency || userCurrency || 'USD');
  const [adDurationDays, setAdDurationDays] = useState(7);
  const [adPaymentMethod, setAdPaymentMethod] = useState<OwnerPaymentChannel>('mpesa');
  const [adVideoUrl, setAdVideoUrl] = useState<string | undefined>(undefined);
  const [adVideoMime, setAdVideoMime] = useState<string | undefined>(undefined);
  const [adVideoSize, setAdVideoSize] = useState<number | undefined>(undefined);
  const [adVideoName, setAdVideoName] = useState<string>('');
  const [adVideoDurationSec, setAdVideoDurationSec] = useState<number>(20);
  const [adVideoUploading, setAdVideoUploading] = useState(false);
  const [adBusy, setAdBusy] = useState(false);
  const [adError, setAdError] = useState<string | null>(null);
  const [adSuccess, setAdSuccess] = useState<string | null>(null);

  const loadVideoAds = async () => {
    try {
      const res = await fetch('/api/video-ads', { cache: 'no-store' });
      const json = (await res.json()) as { ads?: VideoPanelAdCampaign[] };
      if (Array.isArray(json.ads)) {
        setSponsoredAds(json.ads);
      }
    } catch {
      // Non-blocking
    }
  };

  useEffect(() => {
    void loadVideoAds();
  }, []);

  const combinedFeed = useMemo<VideoFeedClip[]>(() => {
    const nowMs = Date.now();
    const adClips: VideoFeedClip[] = sponsoredAds
      .filter((ad) => {
        if (ad.status !== 'active') return false;
        const startMs = typeof ad.scheduledStartAtMs === 'number' ? ad.scheduledStartAtMs : ad.createdAtMs;
        const endMs = typeof ad.scheduledEndAtMs === 'number' ? ad.scheduledEndAtMs : ad.expiresAtMs;
        if (typeof startMs === 'number' && nowMs < startMs) return false;
        if (typeof endMs === 'number' && nowMs > endMs) return false;
        return true;
      })
      .map((ad) => ({
        id: `ad-clip-${ad.id}`,
        isSponsoredAd: true,
        adId: ad.id,
        creatorName: ad.partnerName,
        creatorHandle: 'Sponsored · Video Panel Ad',
        city: ad.city,
        country: ad.country,
        category: ad.category,
        title: ad.title,
        caption: ad.caption,
        posterPreset: ad.videoPosterPreset || 'safari',
        durationSec: ad.videoClipDurationSec || 20,
        videoUrl: ad.videoUrl,
        videoMimeType: ad.videoMimeType,
        autoPlayMuted: ad.autoPlayMuted !== false,
        likes: ad.impressions,
        comments: [],
        ctaLabel: ad.ctaLabel,
        offerPriceUsd: ad.offerPriceUsd,
      }));

    // Interleave organic travel videos + sponsored ads cleanly
    const merged: VideoFeedClip[] = [];
    const maxLen = Math.max(clips.length, adClips.length);
    for (let i = 0; i < maxLen; i += 1) {
      if (clips[i]) merged.push(clips[i]);
      if (adClips[i]) merged.push(adClips[i]);
    }

    return merged.filter((item) => {
      if (feedMode === 'following' && !item.followingCreator && !item.isSponsoredAd) {
        return false;
      }
      if (feedMode === 'destination') {
        const matchCity = item.city.toLowerCase() === activeCity.city.toLowerCase();
        const matchCountry = item.country.toLowerCase() === activeCity.country.toLowerCase();
        if (!matchCity && !matchCountry) return false;
      }
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      return true;
    });
  }, [clips, sponsoredAds, feedMode, categoryFilter, activeCity]);

  const currentClip = combinedFeed[activeIndex] || combinedFeed[0] || null;

  useEffect(() => {
    setActiveIndex(0);
  }, [feedMode, categoryFilter]);

  useEffect(() => {
    if (currentClip?.isSponsoredAd && currentClip.adId) {
      if (currentClip.autoPlayMuted !== false) {
        setMuted(true);
        setPlaying(true);
      } else {
        setPlaying(false);
      }
      void fetch(`/api/video-ads/${encodeURIComponent(currentClip.adId)}/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'impression' }),
      }).catch(() => undefined);
    }
  }, [currentClip?.id]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !currentClip?.videoUrl) return;
    if (playing) {
      void el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  }, [playing, currentClip?.id, currentClip?.videoUrl]);

  const handleToggleLike = (clipId: string) => {
    setLikedIds((prev) => ({ ...prev, [clipId]: !prev[clipId] }));
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentClip || !commentText.trim()) return;
    const clean = commentText.trim();
    setClips((prev) =>
      prev.map((c) =>
        c.id === currentClip.id
          ? {
              ...c,
              comments: [
                ...c.comments,
                {
                  id: `cmt-${Date.now()}`,
                  author: userName || 'Traveler',
                  text: clean,
                  timeLabel: 'just now',
                },
              ],
            }
          : c
      )
    );
    setCommentText('');
  };

  const handleSponsoredCtaClick = async (clip: VideoFeedClip) => {
    if (clip.adId) {
      await fetch(`/api/video-ads/${encodeURIComponent(clip.adId)}/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'click' }),
      })
        .then(() => loadVideoAds())
        .catch(() => undefined);
    }
    if (onSelectCityByName) onSelectCityByName(clip.city);
    onNavigateTab('explore');
  };

  const handleUploadAdVideo = async (file: File | undefined) => {
    if (!file) return;
    setAdError(null);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const cleanType = file.type.split(';')[0].trim().toLowerCase();
    const resolvedMime =
      cleanType === 'video/mp4' || cleanType === 'video/webm' || cleanType === 'video/quicktime'
        ? cleanType
        : ext === 'webm'
          ? 'video/webm'
          : ext === 'mov'
            ? 'video/quicktime'
            : ext === 'mp4'
              ? 'video/mp4'
              : null;
    if (!resolvedMime) {
      setAdError('Unsupported video format. Please upload MP4, WebM, or MOV video files.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setAdError('Video file exceeds 25 MB limit.');
      return;
    }
    setAdVideoUploading(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Sign in required to upload video content.');
      const res = await fetch('/api/video-ads/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': resolvedMime,
          'X-Video-Mime': resolvedMime,
          'X-Video-Filename': file.name,
        },
        body: file,
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        videoUrl?: string;
        videoMimeType?: string;
        videoFileSizeBytes?: number;
      };
      if (!res.ok || !json.videoUrl) throw new Error(json.error || 'Video upload failed.');
      setAdVideoUrl(json.videoUrl);
      setAdVideoMime(json.videoMimeType);
      setAdVideoSize(json.videoFileSizeBytes);
      setAdVideoName(file.name);
    } catch (err) {
      setAdError(err instanceof Error ? err.message : 'Unable to upload video.');
    } finally {
      setAdVideoUploading(false);
    }
  };

  const handleSubmitPaidAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdError(null);
    setAdSuccess(null);
    const budgetNum = Number(adBudget);
    if (!Number.isFinite(budgetNum) || budgetNum <= 0) {
      setAdError('Enter a valid campaign budget.');
      return;
    }
    if (adPaymentMethod === 'wallet' && adCurrency === 'USD' && budgetNum > walletBalanceUsd) {
      setAdError(`Insufficient Spending Wallet balance ($${walletBalanceUsd.toFixed(2)}).`);
      return;
    }

    setAdBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new Error('Sign in required to purchase a Video Panel ad campaign.');
      }
      const res = await fetch('/api/video-ads/purchase', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          partnerName: userName || 'Navia Partner',
          title: adTitle,
          caption: adCaption,
          city: adCity,
          country: adCountry,
          category: adCategory,
          ctaLabel: adCtaLabel,
          offerPriceUsd: Number(adOfferUsd) > 0 ? Number(adOfferUsd) : undefined,
          originalAmount: budgetNum,
          originalCurrency: adCurrency,
          durationDays: adDurationDays,
          paymentMethod: adPaymentMethod,
          videoUrl: adVideoUrl,
          videoMimeType: adVideoMime,
          videoFileSizeBytes: adVideoSize,
          videoClipDurationSec: adVideoDurationSec,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        adCampaign?: VideoPanelAdCampaign;
      };
      if (!res.ok || !json.adCampaign) {
        throw new Error(json.error || 'Failed to launch Video Panel ad.');
      }
      await loadVideoAds();
      setAdSuccess(
        `Campaign "${json.adCampaign.title}" is live (${json.adCampaign.originalAmount.toLocaleString()} ${json.adCampaign.originalCurrency}). Ref: ${json.adCampaign.receiptCode}`
      );
      onNotify?.(`Video Panel Paid Ad activated (${json.adCampaign.receiptCode}).`);
      setAdTitle('');
      setAdCaption('');
      setAdVideoUrl(undefined);
      setAdVideoMime(undefined);
      setAdVideoSize(undefined);
      setAdVideoName('');
    } catch (err) {
      setAdError(err instanceof Error ? err.message : 'Unable to complete ad payment.');
    } finally {
      setAdBusy(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Clean Header Bar */}
      <div className="p-5 rounded-xl border border-slate-200 dark:border-teal-500/20 bg-white dark:bg-[#0B1D3A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#0D9488] dark:text-teal-300">
            Traveler Reels &amp; Sponsored Destination Showcase
          </div>
          <h2 className="font-display text-2xl font-bold text-[#0B1D3A] dark:text-white mt-0.5 flex items-center gap-2">
            <Film className="w-6 h-6 text-[#0D9488]" />
            <span>Navia Video Panel</span>
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-teal-500/25 p-0.5 bg-slate-50 dark:bg-[#061021] text-xs">
            {(
              [
                { id: 'for_you', label: 'For You' },
                { id: 'following', label: 'Following' },
                { id: 'destination', label: activeCity.city },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFeedMode(opt.id)}
                className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                  feedMode === opt.id
                    ? 'bg-[#0D9488] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setAdCity(activeCity.city);
              setAdCountry(activeCity.country);
              setAdModalOpen(true);
              setAdError(null);
              setAdSuccess(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EA580C] hover:bg-orange-700 text-white text-xs font-bold cursor-pointer"
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Promote Video Ad</span>
          </button>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
        {[
          { id: 'all', label: 'All Videos' },
          { id: 'wildlife', label: 'Wildlife' },
          { id: 'beaches', label: 'Beaches' },
          { id: 'food', label: 'Food' },
          { id: 'culture', label: 'Culture' },
          { id: 'adventure', label: 'Adventure' },
          { id: 'nightlife', label: 'Nightlife' },
          { id: 'budget_travel', label: 'Budget' },
          { id: 'safety_tips', label: 'Safety Tips' },
        ].map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategoryFilter(cat.id)}
            className={`px-3 py-1.5 rounded-lg border whitespace-nowrap font-medium cursor-pointer ${
              categoryFilter === cat.id
                ? 'border-[#0D9488] bg-teal-50 dark:bg-teal-950/50 text-[#0D9488] dark:text-teal-300 font-semibold'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-slate-600 dark:text-slate-300'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Main Reel Stage + Comments Sidebar */}
      {currentClip ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 flex flex-col items-center">
            <div
              onClick={() => setPlaying((p) => !p)}
              onDoubleClick={() => handleToggleLike(currentClip.id)}
              className={`relative w-full max-w-[420px] aspect-[9/14] rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-gradient-to-br ${
                POSTER_GRADIENTS[currentClip.posterPreset]
              } text-white overflow-hidden select-none cursor-pointer flex flex-col justify-between p-5`}
            >
              {currentClip.videoUrl && (
                <video
                  ref={videoRef}
                  key={currentClip.videoUrl}
                  src={currentClip.videoUrl}
                  autoPlay={currentClip.isSponsoredAd ? currentClip.autoPlayMuted !== false : playing}
                  muted={muted}
                  loop
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover z-0"
                />
              )}
              {currentClip.videoUrl && (
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/45 pointer-events-none z-0" />
              )}

              {/* Top Overlay */}
              <div className="flex items-center justify-between gap-2 z-10">
                <div className="text-xs font-medium bg-black/45 backdrop-blur-sm px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-teal-300" />
                  <span>
                    {currentClip.city}, {currentClip.country}
                  </span>
                </div>
                <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  {currentClip.isSponsoredAd && (
                    <span className="px-2.5 py-1 rounded-lg bg-[#EA580C] text-[11px] font-bold">
                      Sponsored Ad
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label={muted ? 'Unmute clip' : 'Mute clip'}
                    className="p-2 rounded-lg bg-black/45 hover:bg-black/65 cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Center Play Indicator */}
              <div className="flex flex-col items-center justify-center text-center px-4 my-auto space-y-3 z-10">
                <div className="w-14 h-14 rounded-full bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/25">
                  {playing ? (
                    <Pause className="w-6 h-6 text-white" />
                  ) : (
                    <Play className="w-6 h-6 text-white ml-0.5" />
                  )}
                </div>
                {!currentClip.videoUrl && (
                  <h3 className="font-display text-xl font-bold leading-snug max-w-xs">
                    {currentClip.title}
                  </h3>
                )}
                <div className="text-[11px] font-mono text-white/75 tabular-nums">
                  {playing ? 'Playing' : 'Paused'} · 0:{String(currentClip.durationSec).padStart(2, '0')} ·{' '}
                  {currentClip.category}
                </div>
              </div>

              {/* Bottom Caption + Right Rail Controls */}
              <div className="flex items-end justify-between gap-4 z-10">
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="text-xs font-bold">{currentClip.creatorName}</div>
                  <div className="text-[11px] text-white/75">{currentClip.creatorHandle}</div>
                  <p className="text-xs text-white/90 line-clamp-3">{currentClip.caption}</p>

                  {currentClip.isSponsoredAd ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleSponsoredCtaClick(currentClip);
                      }}
                      className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>{currentClip.ctaLabel || 'Explore & Book'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectCityByName?.(currentClip.city);
                        onNavigateTab('explore');
                      }}
                      className="mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>Explore {currentClip.city}</span>
                    </button>
                  )}
                </div>

                {/* Vertical Right Action Bar */}
                <div
                  className="flex flex-col items-center gap-3 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleLike(currentClip.id)}
                    className="flex flex-col items-center gap-0.5 text-[11px] font-mono tabular-nums cursor-pointer"
                  >
                    <span
                      className={`p-2.5 rounded-full bg-black/45 ${
                        likedIds[currentClip.id] ? 'text-rose-400' : 'text-white'
                      }`}
                    >
                      <Heart className="w-4 h-4" />
                    </span>
                    <span>
                      {(currentClip.likes + (likedIds[currentClip.id] ? 1 : 0)).toLocaleString()}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSavedIds((prev) => ({ ...prev, [currentClip.id]: !prev[currentClip.id] }))
                    }
                    className="flex flex-col items-center gap-0.5 text-[11px] cursor-pointer"
                  >
                    <span
                      className={`p-2.5 rounded-full bg-black/45 ${
                        savedIds[currentClip.id] ? 'text-amber-400' : 'text-white'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" />
                    </span>
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(
                        `${currentClip.title} (${currentClip.city}, ${currentClip.country})`
                      );
                      onNotify?.('Copied clip link to clipboard.');
                    }}
                    className="flex flex-col items-center gap-0.5 text-[11px] cursor-pointer"
                  >
                    <span className="p-2.5 rounded-full bg-black/45 text-white">
                      <Share2 className="w-4 h-4" />
                    </span>
                    <span>Share</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Reel Swipe Controls */}
            <div className="flex items-center justify-center gap-3 mt-4">
              <button
                type="button"
                disabled={activeIndex <= 0}
                onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
                <span>Previous</span>
              </button>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {activeIndex + 1} / {combinedFeed.length}
              </span>
              <button
                type="button"
                disabled={activeIndex >= combinedFeed.length - 1}
                onClick={() => setActiveIndex((i) => Math.min(combinedFeed.length - 1, i + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                <span>Next</span>
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Right Panel: Comments + Active Paid Video Campaigns */}
          <div className="lg:col-span-5 space-y-4">
            <div className="p-5 rounded-xl border border-slate-200 dark:border-teal-500/20 bg-white dark:bg-[#0B1D3A] space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-[#0D9488]" />
                  <span>Traveler Comments ({currentClip.comments.length})</span>
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  {currentClip.city}
                </span>
              </div>

              {currentClip.comments.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No comments yet. Ask about timing, transport, or costs.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-56 overflow-y-auto">
                  {currentClip.comments.map((c) => (
                    <div
                      key={c.id}
                      className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] text-xs"
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mb-0.5">
                        <span className="font-semibold text-[#0B1D3A] dark:text-white">
                          {c.author}
                        </span>
                        <span className="font-mono">{c.timeLabel}</span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">{c.text}</p>
                    </div>
                  ))}
                </div>
              )}

              {!currentClip.isSponsoredAd && (
                <form onSubmit={handleAddComment} className="flex gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Add a comment or question..."
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!commentText.trim()}
                    className="px-3 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Post</span>
                  </button>
                </form>
              )}
            </div>

            {/* Active Video Panel Paid Advertising Campaigns Summary */}
            <div className="p-5 rounded-xl border border-slate-200 dark:border-teal-500/20 bg-white dark:bg-[#0B1D3A] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#EA580C]" />
                  <span>Video Panel Paid Campaigns ({sponsoredAds.length})</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setAdModalOpen(true)}
                  className="text-xs font-semibold text-[#0D9488] hover:underline cursor-pointer"
                >
                  + Launch Ad
                </button>
              </div>
              <div className="space-y-2">
                {sponsoredAds.slice(0, 4).map((ad) => (
                  <div
                    key={ad.id}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0B1D3A] dark:text-white truncate">
                        {ad.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {ad.partnerName} · {ad.city}, {ad.country}
                      </div>
                    </div>
                    <div className="text-right font-mono text-[11px] text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                      <div>{ad.impressions.toLocaleString()} views</div>
                      <div className="text-[#0D9488]">{ad.clicks} clicks</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] text-center text-xs text-slate-500">
          No clips match the selected feed filter. Switch back to For You or All Videos.
        </div>
      )}

      {/* Paid Advertising Checkout Modal */}
      {adModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold text-[#EA580C]">
                  Navia Video Panel Paid Advertising
                </div>
                <h3 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white">
                  Sponsor a Destination Video Slot
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAdModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {adError && (
              <div className="p-3 rounded-lg border border-rose-300 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200">
                {adError}
              </div>
            )}
            {adSuccess && (
              <div className="p-3 rounded-lg border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{adSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSubmitPaidAd} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Campaign Headline</label>
                <input
                  type="text"
                  required
                  value={adTitle}
                  onChange={(e) => setAdTitle(e.target.value)}
                  placeholder="e.g. Sunset Dhow Cruise & Reef Snorkel"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Video Caption &amp; Hook</label>
                <textarea
                  required
                  rows={2}
                  value={adCaption}
                  onChange={(e) => setAdCaption(e.target.value)}
                  placeholder="Highlight special offer, departure times & verified perks..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Upload Video File (MP4 / WebM / MOV, Optional)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      void handleUploadAdVideo(f);
                    }}
                    className="flex-1 text-[11px] file:mr-2 file:px-2.5 file:py-1 file:rounded file:border-0 file:bg-[#0D9488] file:text-white file:font-semibold"
                  />
                  {adVideoUploading && <span className="text-[11px] text-[#0D9488]">Uploading...</span>}
                </div>
                {adVideoUrl && (
                  <div className="mt-2 space-y-1">
                    <video
                      src={adVideoUrl}
                      controls
                      playsInline
                      onLoadedMetadata={(e) => {
                        const dur = Math.round(e.currentTarget.duration || 20);
                        if (dur > 0) setAdVideoDurationSec(dur);
                      }}
                      className="w-full max-h-36 rounded-lg bg-black"
                    />
                    <div className="text-[10px] font-mono text-slate-500">
                      Attached: {adVideoName} ({adVideoDurationSec}s)
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={adCity}
                    onChange={(e) => setAdCity(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Country</label>
                  <input
                    type="text"
                    required
                    value={adCountry}
                    onChange={(e) => setAdCountry(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Category</label>
                  <select
                    value={adCategory}
                    onChange={(e) =>
                      setAdCategory(e.target.value as VideoPanelAdCampaign['category'])
                    }
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                  >
                    <option value="adventure">Adventure</option>
                    <option value="wildlife">Wildlife</option>
                    <option value="beaches">Beaches</option>
                    <option value="food">Food</option>
                    <option value="culture">Culture</option>
                    <option value="nightlife">Nightlife</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">CTA Button</label>
                  <input
                    type="text"
                    value={adCtaLabel}
                    onChange={(e) => setAdCtaLabel(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Duration (Days)</label>
                  <input
                    type="number"
                    min={3}
                    max={90}
                    value={adDurationDays}
                    onChange={(e) => setAdDurationDays(Number(e.target.value))}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Ad Budget</label>
                  <input
                    type="number"
                    min={5}
                    required
                    value={adBudget}
                    onChange={(e) => setAdBudget(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Currency</label>
                  <select
                    value={adCurrency}
                    onChange={(e) => setAdCurrency(e.target.value as SupportedCurrencyCode)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] font-mono"
                  >
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Offer Price (USD)</label>
                  <input
                    type="number"
                    min={0}
                    value={adOfferUsd}
                    onChange={(e) => setAdOfferUsd(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1.5">Payment Gateway</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'mpesa', label: 'M-Pesa' },
                      { id: 'card', label: 'Credit/Debit Card' },
                      { id: 'paypal', label: 'PayPal' },
                      { id: 'wallet', label: 'Navia Wallet' },
                    ] as const
                  ).map((gw) => (
                    <button
                      key={gw.id}
                      type="button"
                      onClick={() => setAdPaymentMethod(gw.id)}
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        adPaymentMethod === gw.id
                          ? 'border-[#0D9488] bg-teal-50 dark:bg-teal-950/50 text-[#0D9488] dark:text-teal-300'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>{gw.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={adBusy}
                  className="px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {adBusy ? 'Processing Payment...' : 'Pay & Launch Video Ad'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
