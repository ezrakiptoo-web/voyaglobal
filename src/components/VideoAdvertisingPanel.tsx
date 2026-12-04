import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Eye,
  Film,
  Lock,
  MousePointerClick,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TrendingUp,
  Upload,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { auth } from '../firebase';
import { SUPPORTED_CURRENCIES } from '../config/countryConfig';
import type {
  OwnerPaymentChannel,
  SupportedCurrencyCode,
  VideoPanelAdCampaign,
} from '../types';
import {
  formatMoneyInCurrency,
  formatUsdConverted,
  type OwnerEarningsOverviewPayload,
  type VideoAdCampaignEarningsRow,
} from '../modules/ownerEarnings/ownerEarningsTypes';

export interface VideoAdvertisingPanelProps {
  isAdmin: boolean;
  adminEmail: string;
  onOpenEarningsDashboard?: () => void;
}

function toDateInputValue(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function addDaysToDateInput(baseIso: string, days: number): string {
  const baseMs = Date.parse(`${baseIso}T00:00:00.000Z`);
  if (!Number.isFinite(baseMs)) return toDateInputValue(Date.now() + days * 24 * 3600 * 1000);
  return toDateInputValue(baseMs + Math.max(0, days - 1) * 24 * 3600 * 1000);
}

function computeScheduleDays(startIso: string, endIso: string): number {
  const s = Date.parse(`${startIso}T00:00:00.000Z`);
  const e = Date.parse(`${endIso}T23:59:59.999Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 1;
  return Math.max(1, Math.ceil((e - s) / (24 * 3600 * 1000)));
}

function getCampaignScheduleState(ad: VideoPanelAdCampaign, nowMs: number): 'live' | 'scheduled' | 'ended' | 'paused' | 'completed' {
  if (ad.status === 'completed') return 'completed';
  if (ad.status === 'paused' || ad.status === 'pending') return 'paused';
  const startMs = typeof ad.scheduledStartAtMs === 'number' ? ad.scheduledStartAtMs : ad.createdAtMs;
  const endMs = typeof ad.scheduledEndAtMs === 'number' ? ad.scheduledEndAtMs : ad.expiresAtMs;
  if (typeof startMs === 'number' && nowMs < startMs) return 'scheduled';
  if (typeof endMs === 'number' && nowMs > endMs) return 'ended';
  return 'live';
}

export const VideoAdvertisingPanel: React.FC<VideoAdvertisingPanelProps> = ({
  isAdmin,
  adminEmail,
  onOpenEarningsDashboard,
}) => {
  const [overview, setOverview] = useState<OwnerEarningsOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [displayCurrency, setDisplayCurrency] = useState<SupportedCurrencyCode>('USD');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewAdId, setPreviewAdId] = useState<string | null>(null);

  // Video upload & new campaign studio state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceVideoInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceTargetAdId, setReplaceTargetAdId] = useState<string | null>(null);
  const [replacingAdId, setReplacingAdId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string | undefined>(undefined);
  const [uploadedVideoMime, setUploadedVideoMime] = useState<string | undefined>(undefined);
  const [uploadedVideoSize, setUploadedVideoSize] = useState<number | undefined>(undefined);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [detectedDurationSec, setDetectedDurationSec] = useState<number>(20);

  const [partnerName, setPartnerName] = useState('');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [city, setCity] = useState('Nairobi');
  const [country, setCountry] = useState('Kenya');
  const [category, setCategory] = useState<VideoPanelAdCampaign['category']>('adventure');
  const [ctaLabel, setCtaLabel] = useState('Book Experience');
  const [offerPriceUsd, setOfferPriceUsd] = useState('145');
  const [budgetAmount, setBudgetAmount] = useState('250');
  const [budgetCurrency, setBudgetCurrency] = useState<SupportedCurrencyCode>('USD');
  const [startDate, setStartDate] = useState(() => toDateInputValue(Date.now()));
  const [endDate, setEndDate] = useState(() => addDaysToDateInput(toDateInputValue(Date.now()), 14));
  const [durationDays, setDurationDays] = useState(14);
  const [autoPlayMuted, setAutoPlayMuted] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<OwnerPaymentChannel>('mpesa');
  const [posterPreset, setPosterPreset] =
    useState<VideoPanelAdCampaign['videoPosterPreset']>('safari');
  const [initialStatus, setInitialStatus] = useState<'active' | 'paused'>('active');
  const [creating, setCreating] = useState(false);

  // Inline schedule editor for existing campaigns
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [savingSchedule, setSavingSchedule] = useState(false);

  const getAdminToken = useCallback(async (): Promise<string> => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      throw new Error('Verified Owner Firebase session required.');
    }
    return token;
  }, []);

  const loadData = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      setError('Owner authorization required.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const token = await getAdminToken();
      const res = await fetch('/api/owner/earnings/overview', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const json = (await res.json()) as OwnerEarningsOverviewPayload & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || `Failed to load video advertising (${res.status}).`);
      }
      setOverview(json);
      if (json.preferences?.displayCurrency) {
        setDisplayCurrency(json.preferences.displayCurrency);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Video Advertising Panel.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, getAdminToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resolveVideoMimeType = (file: File): string | null => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const cleanType = file.type.split(';')[0].trim().toLowerCase();
    if (cleanType === 'video/mp4' || cleanType === 'video/webm' || cleanType === 'video/quicktime') {
      return cleanType;
    }
    if (ext === 'mp4') return 'video/mp4';
    if (ext === 'webm') return 'video/webm';
    if (ext === 'mov') return 'video/quicktime';
    return null;
  };

  const uploadVideoFileToServer = async (file: File) => {
    const resolvedMime = resolveVideoMimeType(file);
    if (!resolvedMime) {
      throw new Error('Unsupported video format. Please upload MP4, WebM, or MOV video files.');
    }
    if (file.size > 25 * 1024 * 1024) {
      throw new Error('Video file exceeds 25 MB maximum upload limit.');
    }
    const token = await getAdminToken();
    const res = await fetch('/api/owner/video-ads/upload', {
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
      fileName?: string;
    };
    if (!res.ok || !json.videoUrl) {
      throw new Error(json.error || 'Video upload failed.');
    }
    return {
      videoUrl: json.videoUrl,
      videoMimeType: json.videoMimeType || resolvedMime,
      videoFileSizeBytes: json.videoFileSizeBytes || file.size,
    };
  };

  const handleVideoFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setNotice(null);
    setUploadingVideo(true);
    try {
      const uploaded = await uploadVideoFileToServer(file);
      setUploadedVideoUrl(uploaded.videoUrl);
      setUploadedVideoMime(uploaded.videoMimeType);
      setUploadedVideoSize(uploaded.videoFileSizeBytes);
      setUploadedFileName(file.name);
      setNotice(`Uploaded "${file.name}" (${(file.size / (1024 * 1024)).toFixed(2)} MB) for ad campaign.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload video file.');
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleReplaceExistingAdVideo = async (adId: string, file: File | undefined) => {
    if (!file) return;
    setError(null);
    setNotice(null);
    setReplacingAdId(adId);
    try {
      const uploaded = await uploadVideoFileToServer(file);
      const token = await getAdminToken();
      const res = await fetch(`/api/owner/earnings/video-ads/${encodeURIComponent(adId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          videoUrl: uploaded.videoUrl,
          videoMimeType: uploaded.videoMimeType,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        overview?: OwnerEarningsOverviewPayload;
      };
      if (!res.ok) throw new Error(json.error || 'Failed to attach video to campaign.');
      if (json.overview) setOverview(json.overview);
      else await loadData();
      setPreviewAdId(adId);
      setNotice(`Attached uploaded video "${file.name}" to campaign.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to attach video to campaign.');
    } finally {
      setReplacingAdId(null);
      setReplaceTargetAdId(null);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const amount = Number(budgetAmount);
    if (!Number.isFinite(amount) || amount < 5) {
      setError('Enter a valid campaign budget of at least 5.');
      return;
    }
    if (!startDate || !endDate) {
      setError('Please select both a campaign start date and end date.');
      return;
    }
    if (Date.parse(`${endDate}T23:59:59.999Z`) < Date.parse(`${startDate}T00:00:00.000Z`)) {
      setError('Campaign end date must be on or after the start date.');
      return;
    }

    setCreating(true);
    try {
      const token = await getAdminToken();
      const res = await fetch('/api/owner/video-ads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          partnerName: partnerName.trim() || 'Navia Featured Partner',
          title: title.trim(),
          caption: caption.trim(),
          city: city.trim() || 'Nairobi',
          country: country.trim() || 'Kenya',
          category,
          ctaLabel: ctaLabel.trim() || 'Book Experience',
          offerPriceUsd: Number(offerPriceUsd) > 0 ? Number(offerPriceUsd) : undefined,
          originalAmount: amount,
          originalCurrency: budgetCurrency,
          durationDays,
          startDate,
          endDate,
          autoPlayMuted,
          paymentMethod,
          status: initialStatus,
          videoPosterPreset: posterPreset,
          videoClipDurationSec: detectedDurationSec,
          videoUrl: uploadedVideoUrl,
          videoMimeType: uploadedVideoMime,
          videoFileSizeBytes: uploadedVideoSize,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        adCampaign?: VideoPanelAdCampaign;
        overview?: OwnerEarningsOverviewPayload;
      };
      if (!res.ok || !json.adCampaign) {
        throw new Error(json.error || 'Failed to create video ad campaign.');
      }
      if (json.overview) {
        setOverview(json.overview);
      } else {
        await loadData();
      }
      setNotice(
        `Published video ad "${json.adCampaign.title}" (${json.adCampaign.receiptCode}) scheduled ${startDate} to ${endDate}.`
      );
      setTitle('');
      setCaption('');
      setPartnerName('');
      setUploadedVideoUrl(undefined);
      setUploadedVideoMime(undefined);
      setUploadedVideoSize(undefined);
      setUploadedFileName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create campaign.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleAutoPlayMuted = async (adId: string, nextValue: boolean) => {
    setError(null);
    try {
      const token = await getAdminToken();
      const res = await fetch(`/api/owner/earnings/video-ads/${encodeURIComponent(adId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ autoPlayMuted: nextValue }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        overview?: OwnerEarningsOverviewPayload;
      };
      if (!res.ok) throw new Error(json.error || 'Failed to update auto-play muted setting.');
      if (json.overview) setOverview(json.overview);
      else await loadData();
      setNotice(`Auto-play muted ${nextValue ? 'enabled' : 'disabled'} for campaign.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update auto-play setting.');
    }
  };

  const handleSaveSchedule = async (adId: string) => {
    setError(null);
    if (!editStartDate || !editEndDate) {
      setError('Both start date and end date are required.');
      return;
    }
    if (Date.parse(`${editEndDate}T23:59:59.999Z`) < Date.parse(`${editStartDate}T00:00:00.000Z`)) {
      setError('End date must be on or after the start date.');
      return;
    }
    setSavingSchedule(true);
    try {
      const token = await getAdminToken();
      const res = await fetch(`/api/owner/earnings/video-ads/${encodeURIComponent(adId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ startDate: editStartDate, endDate: editEndDate }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        overview?: OwnerEarningsOverviewPayload;
      };
      if (!res.ok) throw new Error(json.error || 'Failed to update campaign schedule.');
      if (json.overview) setOverview(json.overview);
      else await loadData();
      setEditingScheduleId(null);
      setNotice(`Updated campaign schedule (${editStartDate} → ${editEndDate}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save schedule.');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleStatusChange = async (
    adId: string,
    status: 'active' | 'paused' | 'completed'
  ) => {
    setError(null);
    try {
      const token = await getAdminToken();
      const res = await fetch(`/api/owner/earnings/video-ads/${encodeURIComponent(adId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        overview?: OwnerEarningsOverviewPayload;
      };
      if (!res.ok) throw new Error(json.error || 'Failed to update campaign status.');
      if (json.overview) setOverview(json.overview);
      else await loadData();
      setNotice(`Campaign status updated to ${status.toUpperCase()}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update campaign.');
    }
  };

  const handleDeleteCampaign = async (adId: string, adTitle: string) => {
    setError(null);
    try {
      const token = await getAdminToken();
      const res = await fetch(`/api/owner/video-ads/${encodeURIComponent(adId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        overview?: OwnerEarningsOverviewPayload;
      };
      if (!res.ok) throw new Error(json.error || 'Failed to remove campaign.');
      if (json.overview) setOverview(json.overview);
      else await loadData();
      setNotice(`Removed campaign "${adTitle}". Historical accounting entries remain preserved.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete campaign.');
    }
  };

  const handleRecordInteraction = async (adId: string, type: 'impression' | 'click') => {
    setError(null);
    try {
      const res = await fetch(`/api/video-ads/${encodeURIComponent(adId)}/interact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type }),
      });
      const json = (await res.json()) as { ok?: boolean; impressions?: number; clicks?: number; error?: string };
      if (!res.ok) {
        throw new Error(json.error || `Failed to record ${type}.`);
      }
      if (typeof json.impressions === 'number' && typeof json.clicks === 'number') {
        setOverview((prev) =>
          prev
            ? {
                ...prev,
                videoAds: prev.videoAds.map((v) =>
                  v.id === adId
                    ? { ...v, impressions: json.impressions!, clicks: json.clicks! }
                    : v
                ),
                adCampaignEarnings: prev.adCampaignEarnings.map((r) =>
                  r.adId === adId
                    ? {
                        ...r,
                        impressions: json.impressions!,
                        clicks: json.clicks!,
                        ctrPct:
                          json.impressions! > 0
                            ? Number(((json.clicks! / json.impressions!) * 100).toFixed(2))
                            : 0,
                      }
                    : r
                ),
              }
            : prev
        );
      } else {
        await loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to record ${type}.`);
    }
  };

  const earningsByAdId = useMemo(() => {
    const map = new Map<string, VideoAdCampaignEarningsRow>();
    for (const row of overview?.adCampaignEarnings || []) {
      map.set(row.adId, row);
    }
    return map;
  }, [overview]);

  const filteredAds = useMemo(() => {
    const list = overview?.videoAds || [];
    const q = searchQuery.trim().toLowerCase();
    const nowMs = Date.now();
    return list.filter((ad) => {
      const schedState = getCampaignScheduleState(ad, nowMs);
      if (statusFilter === 'live' && schedState !== 'live') return false;
      if (statusFilter === 'scheduled' && schedState !== 'scheduled') return false;
      if (statusFilter === 'ended' && schedState !== 'ended' && schedState !== 'completed') return false;
      if (['active', 'paused', 'completed'].includes(statusFilter) && ad.status !== statusFilter) {
        return false;
      }
      if (q) {
        return (
          ad.title.toLowerCase().includes(q) ||
          ad.partnerName.toLowerCase().includes(q) ||
          ad.city.toLowerCase().includes(q) ||
          ad.country.toLowerCase().includes(q) ||
          ad.receiptCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [overview, statusFilter, searchQuery]);

  if (!isAdmin) {
    return (
      <div className="p-6 rounded-xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-900 dark:text-rose-200 flex items-center gap-3">
        <Lock className="w-5 h-5 shrink-0" />
        <div>
          <div className="font-bold">Owner-Only Video Advertising Panel</div>
          <p>Only the verified platform owner ({adminEmail}) can upload, manage, and audit paid video ad campaigns.</p>
        </div>
      </div>
    );
  }

  const ads = overview?.videoAds || [];
  const activeCount = ads.filter((a) => a.status === 'active').length;
  const totalImpressions = ads.reduce((acc, a) => acc + a.impressions, 0);
  const totalClicks = ads.reduce((acc, a) => acc + a.clicks, 0);
  const avgCtr = totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(2) : '0.00';
  const totalVideoAdNetUsd = (overview?.adCampaignEarnings || []).reduce(
    (acc, r) => acc + r.confirmedNetUsd,
    0
  );

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#EA580C] flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5" />
            <span>Owner Bar · Paid Video Advertising Studio</span>
          </div>
          <h2 className="font-display text-xl font-bold text-neutral-950 dark:text-white mt-0.5">
            Upload Video Ads, Track Impressions &amp; Monitor Campaign Revenue
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={displayCurrency}
            onChange={(e) => setDisplayCurrency(e.target.value as SupportedCurrencyCode)}
            aria-label="Ad Revenue Display Currency"
            className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black font-mono font-bold"
          >
            {SUPPORTED_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} ({c.symbol})
              </option>
            ))}
          </select>
          {onOpenEarningsDashboard && (
            <button
              type="button"
              onClick={onOpenEarningsDashboard}
              className="px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white font-semibold cursor-pointer"
            >
              View in Earnings Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 cursor-pointer"
            title="Refresh Campaigns"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Performance Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-medium text-neutral-500">Active / Total Campaigns</div>
          <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
            {activeCount} / {ads.length}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">Live on Traveler Video Panel</div>
        </div>
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-medium text-neutral-500 flex items-center gap-1">
            <Eye className="w-3.5 h-3.5 text-[#0D9488]" />
            <span>Total Ad Impressions</span>
          </div>
          <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
            {totalImpressions.toLocaleString()}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">Verified reel views</div>
        </div>
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-medium text-neutral-500 flex items-center gap-1">
            <MousePointerClick className="w-3.5 h-3.5 text-[#EA580C]" />
            <span>Total Clicks &amp; Avg CTR</span>
          </div>
          <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
            {totalClicks.toLocaleString()} <span className="text-sm text-neutral-500">({avgCtr}%)</span>
          </div>
          <div className="text-[11px] text-neutral-500 mt-1">CTA taps across campaigns</div>
        </div>
        <div className="p-4 rounded-xl border border-teal-500/35 bg-white dark:bg-neutral-950">
          <div className="text-[11px] font-medium text-neutral-500 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-[#0D9488]" />
            <span>Confirmed Campaign Earnings</span>
          </div>
          <div className="font-mono text-2xl font-bold text-[#0D9488] dark:text-teal-300 mt-1 tabular-nums">
            {formatUsdConverted(totalVideoAdNetUsd, displayCurrency, overview?.exchangeRates)}
          </div>
          <div className="text-[11px] text-neutral-500 mt-1 font-mono tabular-nums">
            Synced with Owner Earnings Ledger
          </div>
        </div>
      </div>

      {/* Upload Video Ad Content + Create Campaign Form */}
      <form
        onSubmit={handleCreateCampaign}
        className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#EA580C]" />
            <span>Upload Video Ad &amp; Launch Sponsored Campaign</span>
          </h3>
          <span className="text-[11px] font-mono text-neutral-500">
            MP4 / WebM / MOV up to 25 MB · Auto-logs confirmed revenue
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Video File Uploader & Live Player Preview */}
          <div className="lg:col-span-5 space-y-3">
            <div className="p-4 rounded-xl border border-dashed border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-black space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-[#0D9488]" />
                  <span>Video Creative Asset</span>
                </div>
                {uploadedVideoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setUploadedVideoUrl(undefined);
                      setUploadedVideoMime(undefined);
                      setUploadedVideoSize(undefined);
                      setUploadedFileName('');
                    }}
                    className="text-[11px] text-rose-600 font-semibold cursor-pointer"
                  >
                    Remove Video
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  void handleVideoFileSelected(f);
                }}
                className="hidden"
              />

              {uploadedVideoUrl ? (
                <div className="space-y-2">
                  <video
                    src={uploadedVideoUrl}
                    controls
                    autoPlay={autoPlayMuted}
                    muted={autoPlayMuted}
                    loop
                    playsInline
                    onLoadedMetadata={(e) => {
                      const dur = Math.round(e.currentTarget.duration || 20);
                      if (dur > 0) setDetectedDurationSec(dur);
                    }}
                    className="w-full max-h-56 rounded-lg bg-black border border-neutral-800"
                  />
                  <div className="text-[11px] font-mono text-neutral-500 truncate">
                    {uploadedFileName || uploadedVideoUrl} · {detectedDurationSec}s · {autoPlayMuted ? 'Auto-play muted' : 'Tap-to-play audio'}
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploadingVideo}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-8 px-4 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 hover:border-[#0D9488] flex flex-col items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-6 h-6 text-[#0D9488]" />
                  <span className="font-semibold text-neutral-900 dark:text-white">
                    {uploadingVideo ? 'Uploading Video Creative...' : 'Select Video File (MP4, WebM, MOV)'}
                  </span>
                  <span className="text-[11px] text-neutral-500">
                    Stored securely on media server &amp; streamed directly in Video Panel
                  </span>
                </button>
              )}

              {/* Auto-play Muted Toggle */}
              <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
                    {autoPlayMuted ? (
                      <VolumeX className="w-3.5 h-3.5 text-[#0D9488]" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-neutral-500" />
                    )}
                    <span>Auto-play muted</span>
                  </div>
                  <p className="text-[11px] text-neutral-500">
                    Starts playing silently in traveler reels until tapped to unmute.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoPlayMuted}
                  aria-label="Toggle Auto-play muted"
                  onClick={() => setAutoPlayMuted((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    autoPlayMuted ? 'bg-[#0D9488]' : 'bg-neutral-300 dark:bg-neutral-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      autoPlayMuted ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[11px] text-neutral-600 dark:text-neutral-400">
                  Fallback Poster Backdrop Theme
                </label>
                <select
                  value={posterPreset}
                  onChange={(e) =>
                    setPosterPreset(e.target.value as VideoPanelAdCampaign['videoPosterPreset'])
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
                >
                  <option value="safari">Safari Savanna</option>
                  <option value="coast">Ocean &amp; Reef</option>
                  <option value="city">Metropolitan Skyline</option>
                  <option value="culinary">Culinary &amp; Night Market</option>
                  <option value="mountain">Alpine &amp; Highlands</option>
                </select>
              </div>
            </div>
          </div>

          {/* Right: Campaign Metadata, Targeting, Pricing & Gateway */}
          <div className="lg:col-span-7 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Partner / Advertiser Name</label>
                <input
                  type="text"
                  required
                  value={partnerName}
                  onChange={(e) => setPartnerName(e.target.value)}
                  placeholder="e.g. Serengeti Balloon Safaris"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Campaign Headline</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Sunrise Balloon Flight + Champagne Breakfast"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Video Ad Caption &amp; Offer Hook</label>
              <textarea
                rows={2}
                required
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Describe departure timing, destination perks, and booking offer..."
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-semibold mb-1">City</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Country</label>
                <input
                  type="text"
                  required
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as VideoPanelAdCampaign['category'])}
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                >
                  <option value="adventure">Adventure</option>
                  <option value="wildlife">Wildlife</option>
                  <option value="beaches">Beaches</option>
                  <option value="food">Food</option>
                  <option value="culture">Culture</option>
                  <option value="nightlife">Nightlife</option>
                  <option value="budget_travel">Budget</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">CTA Label</label>
                <input
                  type="text"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-semibold mb-1">Ad Budget Paid</label>
                <input
                  type="number"
                  min={5}
                  step="0.01"
                  required
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Currency</label>
                <select
                  value={budgetCurrency}
                  onChange={(e) => setBudgetCurrency(e.target.value as SupportedCurrencyCode)}
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black font-mono"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Gateway</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as OwnerPaymentChannel)}
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
                >
                  <option value="mpesa">M-Pesa</option>
                  <option value="card">Card</option>
                  <option value="paypal">PayPal</option>
                  <option value="bank">Bank</option>
                  <option value="wallet">Wallet</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Offer Price ($)</label>
                <input
                  type="number"
                  min={0}
                  value={offerPriceUsd}
                  onChange={(e) => setOfferPriceUsd(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black font-mono tabular-nums"
                />
              </div>
            </div>

            {/* Campaign Scheduling System (Start Date & End Date) */}
            <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#EA580C]" />
                  <span>Campaign Schedule Window</span>
                </div>
                <span className="text-[11px] font-mono text-neutral-500 tabular-nums">
                  {computeScheduleDays(startDate, endDate)} days ·{' '}
                  {Date.parse(`${startDate}T00:00:00.000Z`) > Date.now()
                    ? `Scheduled (${startDate} → ${endDate})`
                    : `Live window (${startDate} → ${endDate})`}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1 text-[11px]">Start Date</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => {
                      const nextStart = e.target.value;
                      setStartDate(nextStart);
                      if (nextStart && endDate && nextStart > endDate) {
                        const adjustedEnd = addDaysToDateInput(nextStart, Math.max(1, durationDays));
                        setEndDate(adjustedEnd);
                        setDurationDays(computeScheduleDays(nextStart, adjustedEnd));
                      } else if (nextStart && endDate) {
                        setDurationDays(computeScheduleDays(nextStart, endDate));
                      }
                    }}
                    aria-label="Campaign Start Date"
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[11px]">End Date</label>
                  <input
                    type="date"
                    required
                    min={startDate}
                    value={endDate}
                    onChange={(e) => {
                      const nextEnd = e.target.value;
                      setEndDate(nextEnd);
                      if (startDate && nextEnd) {
                        setDurationDays(computeScheduleDays(startDate, nextEnd));
                      }
                    }}
                    aria-label="Campaign End Date"
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-[11px]">Duration (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={durationDays}
                    onChange={(e) => {
                      const d = Math.max(1, Math.min(365, Number(e.target.value) || 1));
                      setDurationDays(d);
                      if (startDate) {
                        setEndDate(addDaysToDateInput(startDate, d));
                      }
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                  <input
                    type="radio"
                    name="adInitialStatus"
                    checked={initialStatus === 'active'}
                    onChange={() => setInitialStatus('active')}
                  />
                  <span>Publish Active Immediately</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                  <input
                    type="radio"
                    name="adInitialStatus"
                    checked={initialStatus === 'paused'}
                    onChange={() => setInitialStatus('paused')}
                  />
                  <span>Save as Paused</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={creating || uploadingVideo}
                className="px-5 py-2 rounded-lg bg-[#EA580C] hover:bg-orange-700 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {creating ? 'Publishing Campaign...' : 'Publish Paid Video Ad'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Hidden shared input for attaching/replacing video on existing campaigns */}
      <input
        ref={replaceVideoInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
        onChange={(e) => {
          const f = e.target.files?.[0];
          const targetId = replaceTargetAdId;
          e.target.value = '';
          if (targetId && f) {
            void handleReplaceExistingAdVideo(targetId, f);
          }
        }}
        className="hidden"
      />

      {/* Active & Historical Campaigns Table */}
      <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
            Managed Paid Video Ad Campaigns ({filteredAds.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search campaign, partner, city, ref..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black w-60"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter ad campaign status"
              className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
            >
              <option value="all">All Statuses</option>
              <option value="live">Live Now (In Schedule)</option>
              <option value="scheduled">Upcoming (Scheduled)</option>
              <option value="paused">Paused</option>
              <option value="ended">Ended / Completed</option>
            </select>
          </div>
        </div>

        {filteredAds.length === 0 ? (
          <div className="py-8 text-center text-xs text-neutral-500">
            No video ad campaigns match the current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                <tr>
                  <th className="py-2 pr-3">Campaign &amp; Creative</th>
                  <th className="py-2 pr-3">Partner &amp; City</th>
                  <th className="py-2 pr-3">Schedule Window</th>
                  <th className="py-2 pr-3">Playback</th>
                  <th className="py-2 pr-3">Impressions</th>
                  <th className="py-2 pr-3">Clicks / CTR</th>
                  <th className="py-2 pr-3">Confirmed Earnings ({displayCurrency})</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-900">
                {filteredAds.map((ad) => {
                  const rowEarn = earningsByAdId.get(ad.id);
                  const ctr =
                    ad.impressions > 0 ? ((ad.clicks / ad.impressions) * 100).toFixed(2) : '0.00';
                  const startMs = typeof ad.scheduledStartAtMs === 'number' ? ad.scheduledStartAtMs : ad.createdAtMs;
                  const endMs = typeof ad.scheduledEndAtMs === 'number' ? ad.scheduledEndAtMs : ad.expiresAtMs;
                  const startIso = toDateInputValue(startMs);
                  const endIso = toDateInputValue(endMs);
                  const schedState = getCampaignScheduleState(ad, Date.now());
                  const isAutoPlayMuted = ad.autoPlayMuted !== false;
                  return (
                    <React.Fragment key={ad.id}>
                      <tr className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40">
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-neutral-900 dark:text-white">
                            {ad.title}
                          </div>
                          <div className="text-[11px] font-mono text-neutral-500 flex flex-wrap items-center gap-2 mt-0.5">
                            <span>{ad.receiptCode}</span>
                            <span>·</span>
                            <span>{ad.category}</span>
                            {ad.videoUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewAdId(previewAdId === ad.id ? null : ad.id)
                                }
                                className="text-[#0D9488] font-semibold underline cursor-pointer"
                              >
                                {previewAdId === ad.id ? 'Hide Video' : 'Preview Video'}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={replacingAdId === ad.id}
                              onClick={() => {
                                setReplaceTargetAdId(ad.id);
                                replaceVideoInputRef.current?.click();
                              }}
                              className="text-[#EA580C] font-semibold underline cursor-pointer disabled:opacity-50"
                            >
                              {replacingAdId === ad.id
                                ? 'Uploading...'
                                : ad.videoUrl
                                  ? 'Replace Video'
                                  : 'Upload Video'}
                            </button>
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-medium text-neutral-800 dark:text-neutral-200">
                            {ad.partnerName}
                          </div>
                          <div className="text-[11px] text-neutral-500">
                            {ad.city}, {ad.country}
                          </div>
                        </td>
                        <td className="py-3 pr-3 font-mono text-[11px] whitespace-nowrap">
                          <div>{startIso} → {endIso}</div>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingScheduleId === ad.id) {
                                setEditingScheduleId(null);
                              } else {
                                setEditStartDate(startIso);
                                setEditEndDate(endIso);
                                setEditingScheduleId(ad.id);
                              }
                            }}
                            className="text-[10px] text-[#0D9488] hover:underline font-sans font-semibold cursor-pointer"
                          >
                            {editingScheduleId === ad.id ? 'Close Schedule' : 'Edit Schedule'}
                          </button>
                        </td>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isAutoPlayMuted}
                            onClick={() => void handleToggleAutoPlayMuted(ad.id, !isAutoPlayMuted)}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                              isAutoPlayMuted
                                ? 'border-teal-500/40 bg-teal-50 dark:bg-teal-950/30 text-[#0D9488] dark:text-teal-300'
                                : 'border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
                            }`}
                            title="Toggle Auto-play muted"
                          >
                            {isAutoPlayMuted ? (
                              <VolumeX className="w-3 h-3" />
                            ) : (
                              <Volume2 className="w-3 h-3" />
                            )}
                            <span>{isAutoPlayMuted ? 'Auto-play Muted' : 'Tap-to-Play'}</span>
                          </button>
                        </td>
                        <td className="py-3 pr-3 font-mono tabular-nums">
                          <div>{ad.impressions.toLocaleString()}</div>
                          <button
                            type="button"
                            onClick={() => void handleRecordInteraction(ad.id, 'impression')}
                            className="text-[10px] text-[#0D9488] hover:underline cursor-pointer"
                          >
                            + Track View
                          </button>
                        </td>
                        <td className="py-3 pr-3 font-mono tabular-nums">
                          <div>
                            {ad.clicks.toLocaleString()} ({ctr}%)
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleRecordInteraction(ad.id, 'click')}
                            className="text-[10px] text-[#EA580C] hover:underline cursor-pointer"
                          >
                            + Track Click
                          </button>
                        </td>
                        <td className="py-3 pr-3 font-mono font-bold tabular-nums text-[#0D9488] dark:text-teal-300">
                          <div>
                            {formatUsdConverted(
                              rowEarn?.confirmedNetUsd ?? 0,
                              displayCurrency,
                              overview?.exchangeRates
                            )}
                          </div>
                          <div className="text-[10px] font-normal text-neutral-500">
                            {formatMoneyInCurrency(ad.originalAmount, ad.originalCurrency)} {ad.originalCurrency}
                          </div>
                        </td>
                        <td className="py-3 pr-3 font-mono text-[11px] uppercase font-bold whitespace-nowrap">
                          <span
                            className={
                              schedState === 'live'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : schedState === 'scheduled'
                                  ? 'text-indigo-600 dark:text-indigo-400'
                                  : schedState === 'paused'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-neutral-500'
                            }
                          >
                            {schedState === 'live'
                              ? 'Live Now'
                              : schedState === 'scheduled'
                                ? 'Scheduled'
                                : schedState === 'ended'
                                  ? 'Ended'
                                  : schedState}
                          </span>
                        </td>
                        <td className="py-3">
                          <div className="flex items-center gap-1.5">
                            {ad.status !== 'active' ? (
                              <button
                                type="button"
                                onClick={() => void handleStatusChange(ad.id, 'active')}
                                className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title="Activate"
                              >
                                <Play className="w-3 h-3 text-emerald-600" />
                                <span>Live</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleStatusChange(ad.id, 'paused')}
                                className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                title="Pause"
                              >
                                <Pause className="w-3 h-3 text-amber-600" />
                                <span>Pause</span>
                              </button>
                            )}
                            {ad.status !== 'completed' && (
                              <button
                                type="button"
                                onClick={() => void handleStatusChange(ad.id, 'completed')}
                                className="px-2 py-1 rounded border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900 text-[11px] font-semibold cursor-pointer"
                              >
                                End
                              </button>
                            )}
                            {confirmDeleteId === ad.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    void handleDeleteCampaign(ad.id, ad.title);
                                  }}
                                  className="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-1.5 py-1 rounded border border-neutral-200 dark:border-neutral-700 text-[10px] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(ad.id)}
                                className="p-1.5 rounded border border-neutral-200 dark:border-neutral-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                title="Delete Campaign"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {editingScheduleId === ad.id && (
                        <tr>
                          <td colSpan={9} className="p-3.5 bg-neutral-50 dark:bg-black border-b border-neutral-200 dark:border-neutral-800">
                            <div className="flex flex-wrap items-end gap-3 text-xs">
                              <div>
                                <label className="block text-[11px] font-semibold mb-1">Start Date</label>
                                <input
                                  type="date"
                                  value={editStartDate}
                                  onChange={(e) => setEditStartDate(e.target.value)}
                                  aria-label="Edit Start Date"
                                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 font-mono"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold mb-1">End Date</label>
                                <input
                                  type="date"
                                  min={editStartDate}
                                  value={editEndDate}
                                  onChange={(e) => setEditEndDate(e.target.value)}
                                  aria-label="Edit End Date"
                                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 font-mono"
                                />
                              </div>
                              <button
                                type="button"
                                disabled={savingSchedule}
                                onClick={() => void handleSaveSchedule(ad.id)}
                                className="px-3.5 py-1.5 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {savingSchedule ? 'Saving...' : 'Save Schedule'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingScheduleId(null)}
                                className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 font-semibold cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                      {previewAdId === ad.id && ad.videoUrl && (
                        <tr>
                          <td colSpan={9} className="p-4 bg-neutral-50 dark:bg-black">
                            <div className="flex flex-col sm:flex-row items-start gap-4">
                              <video
                                src={ad.videoUrl}
                                controls
                                autoPlay={isAutoPlayMuted}
                                muted={isAutoPlayMuted}
                                loop
                                playsInline
                                className="w-full max-w-sm rounded-lg border border-neutral-200 dark:border-neutral-800 bg-black"
                              />
                              <div className="space-y-1.5 text-xs">
                                <div className="font-bold text-neutral-900 dark:text-white">
                                  {ad.title}
                                </div>
                                <p className="text-neutral-600 dark:text-neutral-300 max-w-md">
                                  {ad.caption}
                                </p>
                                <div className="font-mono text-[11px] text-neutral-500">
                                  Schedule: {startIso} → {endIso} · Playback: {isAutoPlayMuted ? 'Auto-play muted' : 'Tap to play'}
                                </div>
                                <div className="font-mono text-[11px] text-neutral-500">
                                  CTA: {ad.ctaLabel}
                                  {ad.offerPriceUsd ? ` · Offer $${ad.offerPriceUsd}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default VideoAdvertisingPanel;
