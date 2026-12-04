import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Camera,
  Car,
  Compass,
  Flag,
  HelpCircle,
  Lock,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  Send,
  ShieldCheck,
  ThumbsUp,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { GLOBAL_CITIES, IMG_HAPPY_TRAVELERS } from '../data/globalData';
import { TRAVEL_BUDDY_DIRECTORY } from '../data/ultimateTourismData';
import type {
  CommunityLikeRecord,
  CommunityPostRecord,
  CommunityReplyRecord,
  CommunityStoryRecord,
  CommunityTopic,
  LocalEventRecord,
  LocalEventRsvpRecord,
  LocalEventType,
  LoungeMessageRecord,
} from '../types';
import { EventsMeetupsBoard } from './EventsMeetupsBoard';

interface CommunityHubProps {
  currentUserUid: string;
  currentUserName: string;
  currentUserPhoto?: string;
  isAdmin: boolean;
  selectedCityId: string;
  posts: CommunityPostRecord[];
  replies: CommunityReplyRecord[];
  likes: CommunityLikeRecord[];
  loungeMessages: LoungeMessageRecord[];
  localEvents: LocalEventRecord[];
  localEventRsvps: LocalEventRsvpRecord[];
  stories?: CommunityStoryRecord[];
  storiesEnabled?: boolean;
  onCreatePost: (payload: {
    cityId: string;
    topic: CommunityTopic;
    title: string;
    body: string;
    meetupSpot?: string;
    hideExactLocation?: boolean;
  }) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onCreateReply: (postId: string, body: string) => Promise<void>;
  onDeleteReply: (postId: string, replyId: string) => Promise<void>;
  onToggleLike: (postId: string, currentlyLiked: boolean) => Promise<void>;
  onSendLoungeMessage: (cityId: string, city: string, body: string) => Promise<void>;
  onDeleteLoungeMessage: (msgId: string) => Promise<void>;
  onCreateStory?: (payload: {
    cityId: string;
    caption: string;
    badgeText?: string;
    gradientKey: CommunityStoryRecord['gradientKey'];
  }) => Promise<void>;
  onDeleteStory?: (storyId: string) => Promise<void>;
  onReportPost?: (payload: {
    post: CommunityPostRecord;
    reason: string;
  }) => Promise<void>;
  onCreateLocalEvent: (payload: {
    cityId: string;
    eventType: LocalEventType;
    title: string;
    description: string;
    meetingSpot: string;
    dateLabel: string;
    timeLabel: string;
    maxAttendees: number;
    isFree: boolean;
    soloSafeVerified: boolean;
  }) => Promise<void>;
  onDeleteLocalEvent: (eventId: string) => Promise<void>;
  onToggleLocalEventRsvp: (
    event: LocalEventRecord,
    currentlyGoing: boolean
  ) => Promise<void>;
  onDirectionsTo?: (label: string, coords: { lat: number; lng: number }) => void;
}

const TOPIC_OPTIONS: Array<{ id: CommunityTopic; label: string }> = [
  { id: 'meetup', label: 'Meetup' },
  { id: 'ride_share', label: 'Ride Share' },
  { id: 'tip', label: 'Local Tip' },
  { id: 'question', label: 'Question' },
  { id: 'trip_log', label: 'Trip Update' },
];

function topicLabel(topic: CommunityTopic): string {
  return TOPIC_OPTIONS.find((t) => t.id === topic)?.label || 'Community';
}

function formatRelativeTime(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ms).toLocaleDateString();
}

function Avatar({ name, photoURL, size = 'md' }: { name: string; photoURL?: string; size?: 'sm' | 'md' }) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'ET';

  const dim = size === 'sm' ? 'w-7 h-7 text-[11px]' : 'w-9 h-9 text-xs';

  if (photoURL && !failed) {
    return (
      <img
        src={photoURL}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${dim} rounded-full object-cover border border-orange-500/30 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${dim} rounded-full bg-orange-600/15 dark:bg-orange-500/20 border border-orange-500/30 text-orange-700 dark:text-orange-300 font-bold flex items-center justify-center shrink-0`}
    >
      {initials}
    </div>
  );
}

function TopicIcon({ topic }: { topic: CommunityTopic }) {
  if (topic === 'meetup') return <Users className="w-3.5 h-3.5 text-orange-500" />;
  if (topic === 'ride_share') return <Car className="w-3.5 h-3.5 text-orange-500" />;
  if (topic === 'question') return <HelpCircle className="w-3.5 h-3.5 text-orange-500" />;
  return <Compass className="w-3.5 h-3.5 text-orange-500" />;
}

const STORY_GRADIENTS: Record<CommunityStoryRecord['gradientKey'], string> = {
  sunset: 'from-orange-500 via-rose-500 to-amber-600',
  emerald: 'from-emerald-600 via-teal-600 to-cyan-700',
  midnight: 'from-slate-900 via-indigo-950 to-black',
  amber: 'from-amber-500 via-orange-600 to-red-700',
  ocean: 'from-sky-500 via-blue-600 to-indigo-700',
};

const BLOCKED_USERS_STORAGE_KEY = 'vg_blocked_uids_v1';

function loadBlockedUids(): string[] {
  try {
    const raw = localStorage.getItem(BLOCKED_USERS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function CommunityHub({
  currentUserUid,
  currentUserName,
  currentUserPhoto,
  isAdmin,
  selectedCityId,
  posts,
  replies,
  likes,
  loungeMessages,
  localEvents,
  localEventRsvps,
  stories = [],
  storiesEnabled = true,
  onCreatePost,
  onDeletePost,
  onCreateReply,
  onDeleteReply,
  onToggleLike,
  onSendLoungeMessage,
  onDeleteLoungeMessage,
  onCreateStory,
  onDeleteStory,
  onReportPost,
  onCreateLocalEvent,
  onDeleteLocalEvent,
  onToggleLocalEventRsvp,
  onDirectionsTo,
}: CommunityHubProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [subView, setSubView] = useState<'feed' | 'events' | 'buddies' | 'lounge'>('feed');
  const [womenSafeOnly, setWomenSafeOnly] = useState(false);
  const [buddyCityFilter, setBuddyCityFilter] = useState<'active' | 'all'>('all');
  const [cityScope, setCityScope] = useState<'all' | 'active'>('all');
  const [topicFilter, setTopicFilter] = useState<'all' | CommunityTopic>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [postCityId, setPostCityId] = useState(selectedCityId);
  const [postTopic, setPostTopic] = useState<CommunityTopic>('meetup');
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [postSpot, setPostSpot] = useState('');
  const [hideExactLocation, setHideExactLocation] = useState(false);
  const [submittingPost, setSubmittingPost] = useState(false);

  // Stories state
  const [storyComposerOpen, setStoryComposerOpen] = useState(false);
  const [storyCityId, setStoryCityId] = useState(selectedCityId);
  const [storyCaption, setStoryCaption] = useState('');
  const [storyBadge, setStoryBadge] = useState('');
  const [storyGradient, setStoryGradient] = useState<CommunityStoryRecord['gradientKey']>('sunset');
  const [submittingStory, setSubmittingStory] = useState(false);
  const [viewingStory, setViewingStory] = useState<CommunityStoryRecord | null>(null);

  // Moderation & Block state
  const [blockedUids, setBlockedUids] = useState<string[]>(() => loadBlockedUids());
  const [reportingPost, setReportingPost] = useState<CommunityPostRecord | null>(null);
  const [reportReason, setReportReason] = useState('Spam or misleading promotion');
  const [reportBusy, setReportBusy] = useState(false);
  const [moderationToast, setModerationToast] = useState<string | null>(null);

  // Replies & likes state
  const [expandedPostIds, setExpandedPostIds] = useState<Record<string, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [sendingReplyFor, setSendingReplyFor] = useState<string | null>(null);
  const [likingPostId, setLikingPostId] = useState<string | null>(null);

  // Lounge chat state
  const [loungeRoomId, setLoungeRoomId] = useState<string>('global');
  const [loungeDraft, setLoungeDraft] = useState('');
  const [sendingLounge, setSendingLounge] = useState(false);
  const loungeFeedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPostCityId(selectedCityId);
    setStoryCityId(selectedCityId);
  }, [selectedCityId]);

  const repliesByPost = useMemo(() => {
    const map = new Map<string, CommunityReplyRecord[]>();
    for (const r of replies) {
      const list = map.get(r.postId) || [];
      list.push(r);
      map.set(r.postId, list);
    }
    for (const [k, list] of map.entries()) {
      list.sort((a, b) => a.createdAtMs - b.createdAtMs);
      map.set(k, list);
    }
    return map;
  }, [replies]);

  const likesByPost = useMemo(() => {
    const counts = new Map<string, number>();
    const likedByMe = new Set<string>();
    for (const l of likes) {
      counts.set(l.postId, (counts.get(l.postId) || 0) + 1);
      if (l.uid === currentUserUid) {
        likedByMe.add(l.postId);
      }
    }
    return { counts, likedByMe };
  }, [likes, currentUserUid]);

  const activeStories = useMemo(() => {
    const now = Date.now();
    return stories
      .filter((s) => s.expiresAtMs > now && !blockedUids.includes(s.authorUid))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [stories, blockedUids]);

  const filteredPosts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return posts
      .filter((p) => {
        if (blockedUids.includes(p.authorUid)) return false;
        if (cityScope === 'active' && p.cityId !== selectedCityId) return false;
        if (topicFilter !== 'all' && p.topic !== topicFilter) return false;
        if (q) {
          const spotSearchable = p.hideExactLocation ? '' : (p.meetupSpot || '').toLowerCase();
          return (
            p.title.toLowerCase().includes(q) ||
            p.body.toLowerCase().includes(q) ||
            p.authorName.toLowerCase().includes(q) ||
            p.city.toLowerCase().includes(q) ||
            spotSearchable.includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [posts, blockedUids, cityScope, selectedCityId, topicFilter, searchTerm]);

  const loungeRoomInfo = useMemo(() => {
    if (loungeRoomId === 'global') {
      return { id: 'global', name: 'Global Travelers Lounge' };
    }
    const found = GLOBAL_CITIES.find((c) => c.id === loungeRoomId);
    return found
      ? { id: found.id, name: `${found.city} Lounge` }
      : { id: activeCity.id, name: `${activeCity.city} Lounge` };
  }, [loungeRoomId, activeCity]);

  const visibleLoungeMessages = useMemo(() => {
    return loungeMessages
      .filter(
        (m) =>
          !blockedUids.includes(m.authorUid) &&
          (loungeRoomId === 'global' ? true : m.cityId === loungeRoomId)
      )
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  }, [loungeMessages, blockedUids, loungeRoomId]);

  // Unique real travelers who have posted or chatted in the community
  const activeTravelers = useMemo(() => {
    const map = new Map<
      string,
      { uid: string; name: string; photoURL?: string; lastCity: string; lastActiveMs: number }
    >();
    map.set(currentUserUid, {
      uid: currentUserUid,
      name: currentUserName,
      photoURL: currentUserPhoto,
      lastCity: activeCity.city,
      lastActiveMs: Date.now(),
    });
    for (const p of posts) {
      const existing = map.get(p.authorUid);
      if (!existing || p.createdAtMs > existing.lastActiveMs) {
        map.set(p.authorUid, {
          uid: p.authorUid,
          name: p.authorName,
          photoURL: p.authorPhotoURL,
          lastCity: p.city,
          lastActiveMs: p.createdAtMs,
        });
      }
    }
    for (const m of loungeMessages) {
      const existing = map.get(m.authorUid);
      if (!existing || m.createdAtMs > existing.lastActiveMs) {
        map.set(m.authorUid, {
          uid: m.authorUid,
          name: m.authorName,
          photoURL: m.authorPhotoURL,
          lastCity: m.city,
          lastActiveMs: m.createdAtMs,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.lastActiveMs - a.lastActiveMs);
  }, [posts, loungeMessages, currentUserUid, currentUserName, currentUserPhoto, activeCity.city]);

  useEffect(() => {
    if (subView !== 'lounge') return;
    const el = loungeFeedRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [visibleLoungeMessages.length, subView, loungeRoomId]);

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim() || !postBody.trim() || submittingPost) return;
    setSubmittingPost(true);
    try {
      await onCreatePost({
        cityId: postCityId,
        topic: postTopic,
        title: postTitle.trim(),
        body: postBody.trim(),
        meetupSpot: postSpot.trim() || undefined,
        hideExactLocation,
      });
      setPostTitle('');
      setPostBody('');
      setPostSpot('');
      setHideExactLocation(false);
      setComposerOpen(false);
      setModerationToast('Community post published.');
    } catch (err) {
      setModerationToast(
        err instanceof Error ? err.message : 'Unable to publish post. Please check sign-in & connection.'
      );
    } finally {
      setSubmittingPost(false);
    }
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateStory || !storyCaption.trim() || submittingStory) return;
    setSubmittingStory(true);
    try {
      await onCreateStory({
        cityId: storyCityId,
        caption: storyCaption.trim(),
        badgeText: storyBadge.trim() || undefined,
        gradientKey: storyGradient,
      });
      setStoryCaption('');
      setStoryBadge('');
      setStoryComposerOpen(false);
      setModerationToast('24-hour traveler story published.');
    } catch (err) {
      setModerationToast(
        err instanceof Error ? err.message : 'Unable to publish story. Please check sign-in & connection.'
      );
    } finally {
      setSubmittingStory(false);
    }
  };

  const handleBlockUser = (uid: string, name: string) => {
    const next = Array.from(new Set([...blockedUids, uid]));
    setBlockedUids(next);
    try {
      localStorage.setItem(BLOCKED_USERS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    setModerationToast(`Blocked ${name}. Their posts, stories, and messages are hidden locally.`);
  };

  const handleClearBlocked = () => {
    setBlockedUids([]);
    try {
      localStorage.removeItem(BLOCKED_USERS_STORAGE_KEY);
    } catch {
      // ignore
    }
    setModerationToast('Cleared blocked traveler filter.');
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingPost || !onReportPost || reportBusy) return;
    setReportBusy(true);
    try {
      await onReportPost({ post: reportingPost, reason: reportReason });
      setReportingPost(null);
      setModerationToast('Report sent to NaviaGlobal Admin moderation queue.');
    } catch (err) {
      setModerationToast(
        err instanceof Error ? err.message : 'Unable to submit report right now.'
      );
    } finally {
      setReportBusy(false);
    }
  };

  const handleSendReply = async (postId: string) => {
    const text = (replyDrafts[postId] || '').trim();
    if (!text || sendingReplyFor) return;
    setSendingReplyFor(postId);
    try {
      await onCreateReply(postId, text);
      setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
      setExpandedPostIds((prev) => ({ ...prev, [postId]: true }));
    } catch (err) {
      setModerationToast(
        err instanceof Error ? err.message : 'Unable to post reply. Please try again.'
      );
    } finally {
      setSendingReplyFor(null);
    }
  };

  const handleToggleLikePost = async (postId: string, currentlyLiked: boolean) => {
    if (likingPostId === postId) return;
    setLikingPostId(postId);
    try {
      await onToggleLike(postId, currentlyLiked);
    } catch (err) {
      setModerationToast(
        err instanceof Error ? err.message : 'Unable to update like status.'
      );
    } finally {
      setLikingPostId(null);
    }
  };

  const handleSendLounge = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || sendingLounge) return;
    setSendingLounge(true);
    try {
      await onSendLoungeMessage(
        loungeRoomInfo.id,
        loungeRoomId === 'global' ? 'Global Lounge' : loungeRoomInfo.name.replace(' Lounge', ''),
        clean
      );
      setLoungeDraft('');
    } catch (err) {
      setModerationToast(
        err instanceof Error ? err.message : 'Unable to send lounge message.'
      );
    } finally {
      setSendingLounge(false);
    }
  };

  const mentionInLounge = (travelerName: string) => {
    setSubView('lounge');
    setLoungeDraft((prev) =>
      prev.includes(`@${travelerName}`) ? prev : `@${travelerName} ${prev}`.trimStart()
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Section Header & Mode Switch */}
      <div className="rounded-2xl border border-neutral-200 dark:border-orange-500/25 bg-white/95 dark:bg-neutral-950/90 p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            <h1 className="font-display text-xl font-bold text-neutral-950 dark:text-white">
              Travelers Community &amp; Live Lounge
            </h1>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-2xl">
            Connect with fellow NaviaGlobal explorers, share city tips, organize group meetups, split airport rides, and chat live in destination rooms.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-orange-500/20">
            <button
              type="button"
              onClick={() => setSubView('feed')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subView === 'feed'
                  ? 'bg-orange-600 text-white'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              Community Feed ({posts.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('events')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subView === 'events'
                  ? 'bg-orange-600 text-white'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              Events &amp; Meetups
            </button>
            <button
              type="button"
              onClick={() => setSubView('buddies')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subView === 'buddies'
                  ? 'bg-orange-600 text-white'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              Travel Buddies
            </button>
            <button
              type="button"
              onClick={() => setSubView('lounge')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subView === 'lounge'
                  ? 'bg-orange-600 text-white'
                  : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              Live Travelers Lounge ({loungeMessages.length})
            </button>
          </div>

          {subView === 'feed' && (
            <button
              type="button"
              onClick={() => setComposerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-neutral-950 hover:bg-neutral-800 dark:bg-orange-600 dark:hover:bg-orange-500 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {composerOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{composerOpen ? 'Close Post' : 'New Post'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Editorial Happy Travelers Showcase Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-neutral-200 dark:border-orange-500/25 bg-gradient-to-br from-neutral-900 to-black h-48 sm:h-56">
        <img
          src={IMG_HAPPY_TRAVELERS}
          alt="Happy travelers smiling and walking together along a sunlit waterfront with luggage"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent" />
        <div className="absolute inset-y-0 left-0 p-5 sm:p-7 flex flex-col justify-end max-w-xl text-white">
          <p className="text-xs font-medium text-orange-400">
            Travel Together · NaviaGlobal Community
          </p>
          <p className="font-display text-lg sm:text-xl font-bold mt-1 [text-wrap:balance]">
            Meet fellow explorers on the road, plan coastal walks, and share memorable journeys.
          </p>
        </div>
      </div>

      {/* 24h Traveler Stories Strip */}
      {storiesEnabled && (
        <section className="rounded-2xl border border-neutral-200 dark:border-orange-500/25 bg-white/95 dark:bg-neutral-950/90 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-orange-600 dark:text-orange-400" />
              <h2 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                24-Hour Traveler Stories ({activeStories.length})
              </h2>
            </div>
            {onCreateStory && (
              <button
                type="button"
                onClick={() => setStoryComposerOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{storyComposerOpen ? 'Close Story' : 'Add 24h Story'}</span>
              </button>
            )}
          </div>

          {storyComposerOpen && onCreateStory && (
            <form
              onSubmit={handlePublishStory}
              className="p-4 rounded-xl border border-orange-300 dark:border-orange-500/35 bg-neutral-50 dark:bg-black space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <select
                  value={storyCityId}
                  onChange={(e) => setStoryCityId(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                >
                  {GLOBAL_CITIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.city}, {c.country}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  maxLength={32}
                  value={storyBadge}
                  onChange={(e) => setStoryBadge(e.target.value)}
                  placeholder="Optional tag (e.g. Sunset Walk)"
                  className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                />
                <select
                  value={storyGradient}
                  onChange={(e) =>
                    setStoryGradient(e.target.value as CommunityStoryRecord['gradientKey'])
                  }
                  className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                >
                  <option value="sunset">Sunset Glow</option>
                  <option value="emerald">Emerald Trail</option>
                  <option value="ocean">Coastal Ocean</option>
                  <option value="amber">Savannah Amber</option>
                  <option value="midnight">Midnight Sky</option>
                </select>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={storyCaption}
                  onChange={(e) => setStoryCaption(e.target.value)}
                  placeholder="Share a quick 24h update from where you are exploring..."
                  className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={submittingStory || !storyCaption.trim()}
                  className="px-4 py-2 rounded-lg bg-neutral-950 dark:bg-orange-600 text-white font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {submittingStory ? 'Sharing...' : 'Publish Story'}
                </button>
              </div>
            </form>
          )}

          {activeStories.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              No active 24h stories right now — share a live postcard update from {activeCity.city}!
            </p>
          ) : (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {activeStories.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setViewingStory(st)}
                  className={`w-44 shrink-0 text-left rounded-xl p-3 bg-gradient-to-br ${STORY_GRADIENTS[st.gradientKey]} text-white space-y-2 hover:scale-[1.01] transition-transform cursor-pointer`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] opacity-90">
                    <span className="font-semibold truncate">{st.city}</span>
                    <span className="tabular-nums">{formatRelativeTime(st.createdAtMs)}</span>
                  </div>
                  <p className="text-xs font-medium line-clamp-2 leading-snug">
                    {st.caption}
                  </p>
                  <div className="text-[10px] font-semibold truncate opacity-90">
                    {st.authorName}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {moderationToast && (
        <div className="p-3 rounded-xl border border-orange-300 dark:border-orange-500/35 bg-orange-50 dark:bg-orange-950/35 text-xs text-orange-950 dark:text-orange-200 flex items-center justify-between gap-2">
          <span>{moderationToast}</span>
          <button
            type="button"
            onClick={() => setModerationToast(null)}
            className="p-1 rounded hover:bg-orange-200/50 dark:hover:bg-orange-900/40 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {blockedUids.length > 0 && (
        <div className="px-4 py-2 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400">
          <span>{blockedUids.length} blocked traveler{blockedUids.length > 1 ? 's' : ''} hidden from your feed.</span>
          <button
            type="button"
            onClick={handleClearBlocked}
            className="text-orange-600 dark:text-orange-400 font-semibold hover:underline cursor-pointer"
          >
            Reset Blocklist
          </button>
        </div>
      )}

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Main Content (8 cols) */}
        <div className="lg:col-span-8 space-y-5">
          {subView === 'buddies' ? (
            <div className="rounded-2xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                    <span>Find a Verified Travel Buddy</span>
                  </h2>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400">
                    Connect with ID-verified solo travelers heading to shared safaris, museums, and walking routes.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setBuddyCityFilter((prev) => (prev === 'all' ? 'active' : 'all'))
                    }
                    className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                      buddyCityFilter === 'active'
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300'
                        : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {buddyCityFilter === 'active' ? `${activeCity.city} Only` : 'All Cities'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setWomenSafeOnly((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                      womenSafeOnly
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    Women-Safe Groups Only
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                {TRAVEL_BUDDY_DIRECTORY.filter((b) => {
                  if (buddyCityFilter === 'active' && b.cityId !== selectedCityId) return false;
                  if (womenSafeOnly && !b.womenSafePreference) return false;
                  return true;
                }).map((buddy) => {
                  const buddyCity = GLOBAL_CITIES.find((c) => c.id === buddy.cityId);
                  return (
                    <div
                      key={buddy.id}
                      className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-black/60 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-1.5">
                              <span>{buddy.name}</span>
                              {buddy.verifiedId && (
                                <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                              )}
                            </div>
                            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                              From {buddy.homeCountry} · Visiting {buddyCity?.city || buddy.cityId}
                            </div>
                          </div>
                          <span className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                            {buddy.travelDates}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-neutral-800 dark:text-neutral-200">
                          {buddy.sharedRouteGoal}
                        </p>
                        <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
                          Style: {buddy.travelStyle} · Languages: {buddy.languages.join(', ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await onSendLoungeMessage(
                              buddy.cityId,
                              buddyCity?.city || buddy.cityId,
                              `Hi ${buddy.name}! Interested in joining your meetup plan: ${buddy.sharedRouteGoal}`
                            );
                            setSubView('lounge');
                          } catch (err) {
                            setModerationToast(
                              err instanceof Error ? err.message : 'Unable to send meetup ping.'
                            );
                          }
                        }}
                        className="w-full py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Send Meetup Ping in Lounge
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : subView === 'events' ? (
            <EventsMeetupsBoard
              selectedCityId={selectedCityId}
              currentUserUid={currentUserUid}
              isAdmin={isAdmin}
              customEvents={localEvents}
              rsvps={localEventRsvps}
              onCreateEvent={onCreateLocalEvent}
              onDeleteEvent={onDeleteLocalEvent}
              onToggleRsvp={onToggleLocalEventRsvp}
              onDirectionsTo={onDirectionsTo}
            />
          ) : subView === 'feed' ? (
            <>
              {/* Create Post Composer */}
              {composerOpen && (
                <form
                  onSubmit={handlePublishPost}
                  className="rounded-2xl border border-orange-300 dark:border-orange-500/35 bg-white dark:bg-neutral-950 p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                      Share with Fellow Travelers
                    </h2>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Posting as {currentUserName}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                        Topic
                      </label>
                      <select
                        value={postTopic}
                        onChange={(e) => setPostTopic(e.target.value as CommunityTopic)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
                      >
                        {TOPIC_OPTIONS.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                        Destination City
                      </label>
                      <select
                        value={postCityId}
                        onChange={(e) => setPostCityId(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
                      >
                        {GLOBAL_CITIES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.city}, {c.country}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                      Headline
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={140}
                      value={postTitle}
                      onChange={(e) => setPostTitle(e.target.value)}
                      placeholder="e.g., Sunset coffee meetup near Westlands or splitting a JKIA airport taxi"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                      Optional Meetup Spot / Time
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={postSpot}
                      onChange={(e) => setPostSpot(e.target.value)}
                      placeholder="e.g., Terminal 1A Arrivals · Today 17:30 local time"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
                    />
                    <label className="flex items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-400 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={hideExactLocation}
                        onChange={(e) => setHideExactLocation(e.target.checked)}
                        className="rounded border-neutral-300 text-orange-600 focus:ring-orange-500"
                      />
                      <span>
                        Hide exact meetup spot publicly (show neighborhood/city only until direct chat)
                      </span>
                    </label>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                      Details
                    </label>
                    <textarea
                      required
                      rows={3}
                      maxLength={1000}
                      value={postBody}
                      onChange={(e) => setPostBody(e.target.value)}
                      placeholder="Share itinerary tips, ask a question, or invite nearby travelers..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500 resize-y"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setComposerOpen(false)}
                      className="px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingPost || !postTitle.trim() || !postBody.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{submittingPost ? 'Publishing...' : 'Publish Post'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Filters Bar */}
              <div className="rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search traveler posts, cities, meetups..."
                      className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
                    />
                  </div>

                  <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-orange-500/20 shrink-0">
                    <button
                      type="button"
                      onClick={() => setCityScope('all')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                        cityScope === 'all'
                          ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-orange-400 shadow-xs'
                          : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      All Cities
                    </button>
                    <button
                      type="button"
                      onClick={() => setCityScope('active')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                        cityScope === 'active'
                          ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-orange-400 shadow-xs'
                          : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      {activeCity.city} Only
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTopicFilter('all')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                      topicFilter === 'all'
                        ? 'bg-orange-600 text-white'
                        : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                    }`}
                  >
                    All Topics
                  </button>
                  {TOPIC_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTopicFilter(t.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                        topicFilter === t.id
                          ? 'bg-orange-600 text-white'
                          : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Posts List */}
              {filteredPosts.length === 0 ? (
                <div className="rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 p-10 text-center space-y-3">
                  <Users className="w-8 h-8 text-orange-500 mx-auto" />
                  <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                    No traveler posts match this filter yet
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
                    Start the conversation for {activeCity.city} or worldwide — share a local tip, arrange a coffee meetup, or look for a ride share.
                  </p>
                  <button
                    type="button"
                    onClick={() => setComposerOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create First Post</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredPosts.map((post) => {
                    const postReplies = repliesByPost.get(post.id) || [];
                    const likeCount = likesByPost.counts.get(post.id) || 0;
                    const likedByMe = likesByPost.likedByMe.has(post.id);
                    const isRepliesOpen = Boolean(expandedPostIds[post.id]);
                    const canDelete = post.authorUid === currentUserUid || isAdmin;

                    return (
                      <article
                        key={post.id}
                        className="rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 p-5 space-y-3.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar name={post.authorName} photoURL={post.authorPhotoURL} />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="font-semibold text-neutral-950 dark:text-white truncate">
                                  {post.authorName}
                                </span>
                                <span aria-hidden="true" className="text-neutral-400">
                                  ·
                                </span>
                                <span className="text-neutral-500 dark:text-neutral-400 tabular-nums">
                                  {formatRelativeTime(post.createdAtMs)}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                                <TopicIcon topic={post.topic} />
                                <span className="font-medium text-orange-600 dark:text-orange-400">
                                  {topicLabel(post.topic)}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {post.city}, {post.country}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {post.authorUid !== currentUserUid && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => mentionInLounge(post.authorName)}
                                  className="px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:border-orange-400 hover:text-orange-600 dark:hover:text-orange-300 cursor-pointer"
                                >
                                  Say Hello
                                </button>
                                {onReportPost && (
                                  <button
                                    type="button"
                                    onClick={() => setReportingPost(post)}
                                    title="Report post"
                                    aria-label="Report post"
                                    className="p-1.5 rounded-lg text-neutral-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                                  >
                                    <Flag className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleBlockUser(post.authorUid, post.authorName)}
                                  title="Block traveler"
                                  aria-label="Block traveler"
                                  className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await onDeletePost(post.id);
                                    setModerationToast('Post removed.');
                                  } catch (err) {
                                    setModerationToast(
                                      err instanceof Error ? err.message : 'Unable to delete post.'
                                    );
                                  }
                                }}
                                title="Delete post"
                                aria-label="Delete post"
                                className="p-1.5 rounded-lg text-neutral-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                            {post.title}
                          </h3>
                          {post.hideExactLocation ? (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/25 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                              <Lock className="w-3 h-3 shrink-0" />
                              <span>City Area ({post.city}) · Exact Spot Hidden</span>
                            </div>
                          ) : (
                            post.meetupSpot && (
                              <div className="flex items-center gap-1.5 text-xs text-orange-700 dark:text-orange-300">
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                <span>{post.meetupSpot}</span>
                              </div>
                            )
                          )}
                          <p className="text-xs sm:text-sm leading-relaxed text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap">
                            {post.body}
                          </p>
                        </div>

                        {/* Actions Bar */}
                        <div className="pt-2 border-t border-neutral-100 dark:border-orange-500/15 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={likingPostId === post.id}
                              onClick={() => void handleToggleLikePost(post.id, likedByMe)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                                likedByMe
                                  ? 'bg-orange-600 text-white'
                                  : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:text-orange-600 dark:hover:text-orange-300'
                              }`}
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                              <span className="tabular-nums">
                                Helpful {likeCount > 0 ? `(${likeCount})` : ''}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedPostIds((prev) => ({
                                  ...prev,
                                  [post.id]: !prev[post.id],
                                }))
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-100 dark:bg-neutral-900 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-orange-600 dark:hover:text-orange-300 cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span className="tabular-nums">
                                Replies ({postReplies.length})
                              </span>
                            </button>
                          </div>
                        </div>

                        {/* Threaded Replies Section */}
                        {isRepliesOpen && (
                          <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15 space-y-3">
                            {postReplies.length === 0 ? (
                              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                                No replies yet. Be the first traveler to respond.
                              </p>
                            ) : (
                              <div className="space-y-2.5">
                                {postReplies.map((reply) => {
                                  const canDeleteReply =
                                    reply.authorUid === currentUserUid || isAdmin;
                                  return (
                                    <div
                                      key={reply.id}
                                      className="flex items-start gap-2.5 p-3 rounded-xl bg-neutral-50 dark:bg-black/60 border border-neutral-200/70 dark:border-orange-500/15"
                                    >
                                      <Avatar
                                        name={reply.authorName}
                                        photoURL={reply.authorPhotoURL}
                                        size="sm"
                                      />
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-2">
                                          <div className="flex items-center gap-1.5 text-[11px]">
                                            <span className="font-semibold text-neutral-950 dark:text-white">
                                              {reply.authorName}
                                            </span>
                                            <span aria-hidden="true" className="text-neutral-400">
                                              ·
                                            </span>
                                            <span className="text-neutral-500 dark:text-neutral-400 tabular-nums">
                                              {formatRelativeTime(reply.createdAtMs)}
                                            </span>
                                          </div>
                                          {canDeleteReply && (
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                try {
                                                  await onDeleteReply(post.id, reply.id);
                                                } catch (err) {
                                                  setModerationToast(
                                                    err instanceof Error ? err.message : 'Unable to delete reply.'
                                                  );
                                                }
                                              }}
                                              aria-label="Delete reply"
                                              className="text-neutral-400 hover:text-red-500 cursor-pointer"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          )}
                                        </div>
                                        <p className="text-xs text-neutral-700 dark:text-neutral-200 mt-1 whitespace-pre-wrap">
                                          {reply.body}
                                        </p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                void handleSendReply(post.id);
                              }}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="text"
                                maxLength={600}
                                value={replyDrafts[post.id] || ''}
                                onChange={(e) =>
                                  setReplyDrafts((prev) => ({
                                    ...prev,
                                    [post.id]: e.target.value,
                                  }))
                                }
                                placeholder="Write a helpful reply..."
                                className="flex-1 px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
                              />
                              <button
                                type="submit"
                                disabled={
                                  sendingReplyFor === post.id ||
                                  !(replyDrafts[post.id] || '').trim()
                                }
                                className="px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                              >
                                Reply
                              </button>
                            </form>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            /* Live Travelers Lounge Chat View */
            <div className="rounded-2xl border border-neutral-200 dark:border-orange-500/25 bg-white/95 dark:bg-neutral-950/90 overflow-hidden flex flex-col min-h-[540px]">
              <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-orange-500/20 flex flex-wrap items-center justify-between gap-3 bg-neutral-50/70 dark:bg-black/40">
                <div>
                  <h2 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                    {loungeRoomInfo.name}
                  </h2>
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Real-time multi-user chat with travelers across the platform
                  </p>
                </div>

                <select
                  value={loungeRoomId}
                  onChange={(e) => setLoungeRoomId(e.target.value)}
                  aria-label="Select Lounge Room"
                  className="px-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500 cursor-pointer"
                >
                  <option value="global">All Destinations (Global)</option>
                  {GLOBAL_CITIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.city}, {c.country}
                    </option>
                  ))}
                </select>
              </div>

              <div
                ref={loungeFeedRef}
                className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[420px]"
              >
                {visibleLoungeMessages.length === 0 ? (
                  <div className="text-center py-12 space-y-2">
                    <MessageCircle className="w-8 h-8 text-orange-500 mx-auto" />
                    <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                      {loungeRoomInfo.name} is quiet right now
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Say hello below to connect with other travelers exploring {loungeRoomId === 'global' ? 'around the world' : loungeRoomInfo.name.replace(' Lounge', '')}.
                    </p>
                  </div>
                ) : (
                  visibleLoungeMessages.map((msg) => {
                    const isMine = msg.authorUid === currentUserUid;
                    const canDelete = isMine || isAdmin;
                    return (
                      <div
                        key={msg.id}
                        className={`flex items-start gap-2.5 ${isMine ? 'flex-row-reverse' : ''}`}
                      >
                        <Avatar
                          name={msg.authorName}
                          photoURL={msg.authorPhotoURL}
                          size="sm"
                        />
                        <div
                          className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1 ${
                            isMine
                              ? 'bg-orange-600 text-white rounded-tr-sm'
                              : 'bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/70 dark:border-orange-500/20 text-neutral-900 dark:text-neutral-100 rounded-tl-sm'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 text-[10px] opacity-85">
                            <span className="font-semibold">
                              {msg.authorName} · {msg.city}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="tabular-nums">
                                {formatRelativeTime(msg.createdAtMs)}
                              </span>
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => void onDeleteLoungeMessage(msg.id)}
                                  aria-label="Delete message"
                                  className="hover:opacity-100 opacity-75 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                          <p className="leading-relaxed whitespace-pre-wrap">{msg.body}</p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="px-4 py-2 border-t border-neutral-100 dark:border-orange-500/15 bg-neutral-50/60 dark:bg-black/40 flex flex-wrap gap-1.5">
                {[
                  `Anyone in ${activeCity.city} up for coffee or a tour today?`,
                  `Looking to split a ride from ${activeCity.city} airport!`,
                  `What is your favorite restaurant in ${activeCity.city}?`,
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={sendingLounge}
                    onClick={() => void handleSendLounge(prompt)}
                    className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-900 text-[11px] text-neutral-700 dark:text-neutral-300 hover:border-orange-400 hover:text-orange-600 dark:hover:text-orange-300 cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendLounge(loungeDraft);
                }}
                className="p-3.5 border-t border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-neutral-950 flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={600}
                  value={loungeDraft}
                  onChange={(e) => setLoungeDraft(e.target.value)}
                  placeholder={`Message ${loungeRoomInfo.name}...`}
                  className="flex-1 px-3.5 py-2.5 text-xs rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
                />
                <button
                  type="submit"
                  disabled={sendingLounge || !loungeDraft.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Right Sidebar: Active Travelers & Community Guidelines (4 cols) */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                Travelers Active Here
              </h2>
              <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                {activeTravelers.length} members
              </span>
            </div>

            <div className="divide-y divide-neutral-100 dark:divide-orange-500/10">
              {activeTravelers.slice(0, 8).map((tr) => (
                <div
                  key={tr.uid}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar name={tr.name} photoURL={tr.photoURL} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                        {tr.name}
                        {tr.uid === currentUserUid ? ' (You)' : ''}
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                        {tr.lastCity} · {formatRelativeTime(tr.lastActiveMs)}
                      </div>
                    </div>
                  </div>
                  {tr.uid !== currentUserUid && (
                    <button
                      type="button"
                      onClick={() => mentionInLounge(tr.name)}
                      className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:border-orange-400 hover:text-orange-600 dark:hover:text-orange-300 shrink-0 cursor-pointer"
                    >
                      Ping
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 p-5 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
              Community Etiquette &amp; Privacy
            </h3>
            <ul className="text-xs text-neutral-600 dark:text-neutral-400 space-y-1.5 list-disc pl-4">
              <li>Meet in public venues or hotel lobbies when connecting for the first time.</li>
              <li>Use &ldquo;Hide exact meetup spot&rdquo; to keep coordinates private until direct chat.</li>
              <li>Avoid posting private phone numbers, passport IDs, or payment details publicly.</li>
              <li>Use Report or Block if any member violates traveler safety norms.</li>
            </ul>
          </div>
        </aside>
      </div>

      {/* 24h Story Viewer Modal */}
      {viewingStory && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`w-full max-w-md rounded-2xl p-6 bg-gradient-to-br ${STORY_GRADIENTS[viewingStory.gradientKey]} text-white shadow-2xl space-y-5 relative`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar name={viewingStory.authorName} photoURL={viewingStory.authorPhotoURL} size="sm" />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{viewingStory.authorName}</div>
                  <div className="text-[11px] opacity-85 truncate">
                    {viewingStory.city} · {formatRelativeTime(viewingStory.createdAtMs)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {onDeleteStory && (viewingStory.authorUid === currentUserUid || isAdmin) && (
                  <button
                    type="button"
                    onClick={async () => {
                      const id = viewingStory.id;
                      setViewingStory(null);
                      await onDeleteStory(id);
                    }}
                    aria-label="Delete story"
                    className="p-1.5 rounded-lg bg-black/25 hover:bg-black/45 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingStory(null)}
                  aria-label="Close story"
                  className="p-1.5 rounded-lg bg-black/25 hover:bg-black/45 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {viewingStory.badgeText && (
              <div className="inline-block px-2.5 py-1 rounded-md bg-white/20 text-xs font-semibold">
                {viewingStory.badgeText}
              </div>
            )}

            <p className="font-display text-lg font-bold leading-relaxed">
              {viewingStory.caption}
            </p>

            <div className="pt-2 border-t border-white/20 flex items-center justify-between text-[11px] opacity-85">
              <span>Auto-expires 24h after posting</span>
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Verified Traveler
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Report Post Modal */}
      {reportingPost && onReportPost && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flag className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                  Report Community Post
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReportingPost(null)}
                className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Reporting <strong className="text-neutral-950 dark:text-white">{reportingPost.title}</strong> by {reportingPost.authorName}.
            </p>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
            >
              <option value="Spam or misleading promotion">Spam or misleading promotion</option>
              <option value="Unsafe meetup or scam suspicion">Unsafe meetup or scam suspicion</option>
              <option value="Harassment or abusive language">Harassment or abusive language</option>
              <option value="Exposed private phone / address PII">Exposed private phone / address PII</option>
              <option value="Inaccurate local guidance">Inaccurate local guidance</option>
            </select>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingPost(null)}
                className="px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportBusy}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {reportBusy ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
