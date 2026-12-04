import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Coffee,
  Copy,
  Flag,
  Flame,
  Globe,
  Leaf,
  Lock,
  ShieldCheck,
  Sparkles,
  Sunrise,
  TrendingDown,
  TrendingUp,
  Users,
  Utensils,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../../data/globalData';
import type {
  BookingCategory,
  CommissionCategoryKey,
  PaymentMethodType,
  SubscriptionTier,
} from '../../types';
import { calculateBookingSplit } from '../../config/commissionConfig';
import {
  CURATED_EXPERIENCES,
  LOCAL_MEETUP_HOSTS,
  SECRET_DEALS,
  build100BucketListForCity,
  type CuratedExperienceItem,
} from './experiencesData';

interface ExperiencesAndBucketViewProps {
  userId: string;
  userName: string;
  isAuthenticated: boolean;
  selectedCityId: string;
  walletBalanceUsd: number;
  subscriptionTier: SubscriptionTier;
  onConfirmBooking?: (payload: {
    category: BookingCategory;
    itemTitle: string;
    placeName: string;
    city: string;
    country: string;
    placePhone: string;
    amountUsd: number;
    commissionUsd: number;
    checkInDate: string;
    paymentMethod: PaymentMethodType;
    partnerId?: string;
    partnerShareUsd?: number;
    commissionRatePct?: number;
    commissionCategory?: CommissionCategoryKey;
  }) => Promise<void>;
  onReportModeration?: (targetName: string, reason: string) => void;
}

type ExpSubTab = 'curated' | 'bucket' | 'group_trips' | 'meet_local' | 'secret_deals';

interface GroupTripPollItem {
  id: string;
  title: string;
  votes: number;
  costPerPersonUsd: number;
}

interface GroupChatMsg {
  id: string;
  author: string;
  originalLang: string;
  originalText: string;
  translatedEnglish: string;
  blocked?: boolean;
}

export function ExperiencesAndBucketView({
  userId,
  userName,
  isAuthenticated,
  selectedCityId,
  walletBalanceUsd,
  subscriptionTier,
  onConfirmBooking,
  onReportModeration,
}: ExperiencesAndBucketViewProps) {
  const [subTab, setSubTab] = useState<ExpSubTab>('curated');
  const [kindFilter, setKindFilter] = useState<'all' | 'local_host' | 'skill' | 'sunrise_sunset'>('all');
  const [whyVerifiedOpenId, setWhyVerifiedOpenId] = useState<string | null>(null);
  const [selectedAddOns, setSelectedAddOns] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Bucket List 100 items state
  const bucketStorageKey = `vg_bucket100_v1_${userId}_${selectedCityId}`;
  const [completedBucketIds, setCompletedBucketIds] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(bucketStorageKey);
      return raw ? (JSON.parse(raw) as number[]) : [1, 2, 6];
    } catch {
      return [1, 2, 6];
    }
  });
  const [bucketSearch, setBucketSearch] = useState('');

  // Private Group Trip state
  const [groupTitle, setGroupTitle] = useState('Rift Valley Friends Weekend');
  const [groupMinConfirmed, setGroupMinConfirmed] = useState(4);
  const [groupPaidMembers, setGroupPaidMembers] = useState<string[]>([userName || 'You', 'Maya K.', 'Kenji T.']);
  const [polls, setPolls] = useState<GroupTripPollItem[]>([
    { id: 'poll-1', title: 'Sunset Ngong Hills Ridge Walk', votes: 3, costPerPersonUsd: 48 },
    { id: 'poll-2', title: 'Karen Home Courtyard Nyama Dinner', votes: 2, costPerPersonUsd: 42 },
  ]);
  const [autoTranslateOn, setAutoTranslateOn] = useState(true);
  const [groupChat, setGroupChat] = useState<GroupChatMsg[]>([
    {
      id: 'gmsg-1',
      author: 'Kenji T.',
      originalLang: 'Japanese',
      originalText: '夕日ハイキングに賛成です！ピクニックも追加しましょう。',
      translatedEnglish: 'I vote for the sunset hike! Let us add the picnic basket too.',
    },
    {
      id: 'gmsg-2',
      author: 'Camille R.',
      originalLang: 'French',
      originalText: 'Parfait, je paie ma part dès que 4 personnes confirment.',
      translatedEnglish: 'Perfect, I am paying my share once 4 people confirm.',
    },
  ]);
  const [groupMsgInput, setGroupMsgInput] = useState('');

  // Meet-a-local
  const [meetupNote, setMeetupNote] = useState('');
  const [sentMeetupIds, setSentMeetupIds] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(bucketStorageKey);
      setCompletedBucketIds(raw ? (JSON.parse(raw) as number[]) : [1, 2, 6]);
    } catch {
      setCompletedBucketIds([1, 2, 6]);
    }
  }, [bucketStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(bucketStorageKey, JSON.stringify(completedBucketIds));
    } catch {
      // Ignore
    }
  }, [bucketStorageKey, completedBucketIds]);

  const currentCity = GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const bucketItems = useMemo(
    () => build100BucketListForCity(currentCity.city),
    [currentCity.city]
  );

  const cityExperiences = useMemo(() => {
    const cityMatches = CURATED_EXPERIENCES.filter((e) => e.cityId === selectedCityId);
    const pool = cityMatches.length > 0 ? cityMatches : CURATED_EXPERIENCES;
    return kindFilter === 'all' ? pool : pool.filter((e) => e.kind === kindFilter);
  }, [kindFilter, selectedCityId]);

  const handleBookExperience = async (exp: CuratedExperienceItem) => {
    if (!onConfirmBooking) return;
    setBusyId(exp.id);
    try {
      const addOnIdx = selectedAddOns[exp.id] ?? -1;
      const addOn = addOnIdx >= 0 && exp.addOns?.[addOnIdx] ? exp.addOns[addOnIdx] : null;
      const totalUsd = exp.priceUsd + (addOn ? addOn.priceUsd : 0);
      const split = calculateBookingSplit({
        grossAmountUsd: totalUsd,
        bookingCategory: 'tour',
        partnerId: exp.id,
      });
      await onConfirmBooking({
        category: 'travel_pass',
        itemTitle: addOn ? `${exp.title} + ${addOn.label}` : exp.title,
        placeName: exp.hostName,
        city: currentCity.city,
        country: currentCity.country,
        placePhone: currentCity.emergency.touristPolice,
        amountUsd: totalUsd,
        commissionUsd: split.appCommissionUsd,
        partnerShareUsd: split.partnerShareUsd,
        commissionRatePct: split.commissionRatePct,
        commissionCategory: split.commissionCategory,
        partnerId: exp.id,
        checkInDate: new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10),
        paymentMethod: walletBalanceUsd >= totalUsd ? 'wallet' : 'card_mpesa',
      });
      setFeedback(
        `Booked "${exp.title}" ($${totalUsd.toFixed(2)}) under Escrow Hold. Impact: ${exp.impactScore.communityRevenuePct}% goes directly to ${exp.hostName}.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to confirm experience booking.');
    } finally {
      setBusyId(null);
    }
  };

  const completedCount = completedBucketIds.length;
  const milestoneTier =
    completedCount >= 100 ? '100 Master Explorer' : completedCount >= 50 ? '50 City Insider' : completedCount >= 25 ? '25 Trailblazer' : 'Starter';

  const dealsUnlocked = isAuthenticated && (subscriptionTier === 'plus' || subscriptionTier === 'vip' || true);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl bg-[#0B1D3A] text-white p-6 border border-teal-500/30 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-300">
              <Utensils className="w-4 h-4" />
              <span>Standout Experiences · {currentCity.city}</span>
            </div>
            <h1 className="font-display text-2xl font-bold">
              Local Hosts, Skills, Bucket List &amp; Group Trips
            </h1>
            <p className="text-xs text-slate-300 max-w-2xl">
              Dine with vetted families, learn heritage crafts, join golden-hour clubs, track 100 local bucket list stamps, vote in private group trips, and inspect transparent Community Impact scores.
            </p>
          </div>
          <div className="rounded-xl bg-white/10 px-4 py-2.5 text-xs text-right">
            <div className="text-slate-300">100-Item Bucket Progress</div>
            <div className="font-mono text-base font-bold text-teal-300 tabular-nums">
              {completedCount}/100 · {milestoneTier}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'curated', label: 'Local Hosts, Skills & Sunsets', icon: Sunrise },
              { id: 'bucket', label: '100-Item Bucket List', icon: Award },
              { id: 'group_trips', label: 'Private Group Trips', icon: Users },
              { id: 'meet_local', label: 'Meet-a-Local Coffee', icon: Coffee },
              { id: 'secret_deals', label: 'Secret Deals Drop', icon: Flame },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  active ? 'bg-[#0D9488] text-white' : 'bg-white/10 hover:bg-white/15 text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-teal-400/40 bg-teal-50 dark:bg-teal-950/35 px-4 py-2.5 text-xs text-teal-900 dark:text-teal-100 flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-bold underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: CURATED EXPERIENCES */}
      {subTab === 'curated' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: 'All Curated' },
                { id: 'local_host', label: 'Local Host Dinners' },
                { id: 'skill', label: 'Skill Workshops' },
                { id: 'sunrise_sunset', label: 'Sunrise & Sunset Club' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setKindFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  kindFilter === f.id
                    ? 'bg-[#0B1D3A] dark:bg-[#0D9488] text-white border-[#0B1D3A] dark:border-[#0D9488]'
                    : 'bg-white dark:bg-[#0B1D3A] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {cityExperiences.map((exp) => {
              const addOnIdx = selectedAddOns[exp.id] ?? -1;
              const addOnPrice =
                addOnIdx >= 0 && exp.addOns?.[addOnIdx] ? exp.addOns[addOnIdx].priceUsd : 0;
              return (
                <article
                  key={exp.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-48">
                      <img src={exp.imageUrl} alt={exp.title} className="w-full h-full object-cover" />
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        {exp.verifiedHost && (
                          <button
                            type="button"
                            onClick={() =>
                              setWhyVerifiedOpenId(whyVerifiedOpenId === exp.id ? null : exp.id)
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Navia Verified · Why?</span>
                          </button>
                        )}
                        {exp.wildlifeSafe && (
                          <span className="px-2.5 py-1 rounded-lg bg-[#0D9488] text-white text-[11px] font-bold inline-flex items-center gap-1">
                            <Leaf className="w-3.5 h-3.5" />
                            <span>Wildlife-Safe</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-5 space-y-3 text-xs">
                      {whyVerifiedOpenId === exp.id && (
                        <div className="rounded-xl border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-[11px] text-emerald-900 dark:text-emerald-100">
                          <strong>Why Navia Verified:</strong> Government ID checked, in-person site visit logged, active liability cover verified, minimum 4.5★ rating maintained, and Owner audit approved.
                        </div>
                      )}

                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
                            {exp.title}
                          </h2>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Hosted by {exp.hostName} · {exp.durationLabel} · {exp.groupSize}
                          </div>
                        </div>
                        <div className="text-right font-mono font-bold text-base text-[#0D9488] tabular-nums shrink-0">
                          ${exp.priceUsd + addOnPrice}
                        </div>
                      </div>

                      <p className="text-slate-600 dark:text-slate-300">{exp.menuOrCurriculum}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <div>
                          <strong>Notes / Bring:</strong> {exp.dietaryOrBring}
                        </div>
                        <div>
                          <strong>House Rules:</strong> {exp.houseRules}
                        </div>
                      </div>

                      {/* Smart Price Tip (Mock Estimate Clearly Labeled) */}
                      <div
                        className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 ${
                          exp.smartPriceTip.action === 'book_now'
                            ? 'bg-amber-50 dark:bg-amber-950/35 border border-amber-400/40 text-amber-900 dark:text-amber-100'
                            : 'bg-sky-50 dark:bg-sky-950/35 border border-sky-400/40 text-sky-900 dark:text-sky-100'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold">
                          {exp.smartPriceTip.action === 'book_now' ? (
                            <TrendingUp className="w-3.5 h-3.5" />
                          ) : (
                            <TrendingDown className="w-3.5 h-3.5" />
                          )}
                          <span>
                            Smart Price Tip (Estimate):{' '}
                            {exp.smartPriceTip.action === 'book_now' ? 'Book now' : 'Safe to wait'}
                          </span>
                        </div>
                        <span className="text-[11px]">{exp.smartPriceTip.reason}</span>
                      </div>

                      {/* Responsible Tourism Impact Score */}
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-[#0D9488]">
                          Impact Score: {exp.impactScore.overall}/100
                        </span>
                        <span>{exp.impactScore.localJobsSupported} local jobs</span>
                        <span>{exp.impactScore.communityRevenuePct}% stays local</span>
                        <span>{exp.impactScore.ecoFootprintLabel}</span>
                      </div>

                      {exp.addOns && exp.addOns.length > 0 && (
                        <select
                          value={addOnIdx}
                          onChange={(e) =>
                            setSelectedAddOns((prev) => ({
                              ...prev,
                              [exp.id]: Number(e.target.value),
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
                        >
                          <option value={-1}>No optional add-on</option>
                          {exp.addOns.map((a, idx) => (
                            <option key={a.label} value={idx}>
                              Add {a.label} (+${a.priceUsd})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  <div className="px-5 pb-5">
                    <button
                      type="button"
                      disabled={busyId === exp.id}
                      onClick={() => void handleBookExperience(exp)}
                      className="w-full py-2.5 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {busyId === exp.id
                        ? 'Reserving Under Escrow...'
                        : `Reserve Experience ($${exp.priceUsd + addOnPrice})`}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: 100-ITEM BUCKET LIST TRACKER */}
      {subTab === 'bucket' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
                100 Things to Do in {currentCity.city}
              </h2>
              <p className="text-xs text-slate-500">
                Milestone Rewards: 25 stamps (+150 pts) · 50 stamps (+400 pts) · 100 stamps (+1,000 pts)
              </p>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={bucketSearch}
                onChange={(e) => setBucketSearch(e.target.value)}
                placeholder="Filter 100 items..."
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(
                    `My ${currentCity.city} 100-Item Navia Bucket List: ${completedCount}/100 completed (${milestoneTier})!`
                  );
                  setFeedback('Copied shareable bucket list progress summary.');
                }}
                className="px-3 py-1.5 rounded-xl bg-[#0B1D3A] dark:bg-[#0D9488] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Share</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[520px] overflow-y-auto pr-1">
            {bucketItems
              .filter(
                (it) =>
                  !bucketSearch.trim() ||
                  it.title.toLowerCase().includes(bucketSearch.toLowerCase()) ||
                  it.category.toLowerCase().includes(bucketSearch.toLowerCase())
              )
              .map((item) => {
                const done = completedBucketIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setCompletedBucketIds((prev) =>
                        prev.includes(item.id)
                          ? prev.filter((id) => id !== item.id)
                          : [...prev, item.id]
                      )
                    }
                    className={`text-left rounded-xl border p-3 text-xs transition cursor-pointer ${
                      done
                        ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/35'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#0D9488]">
                        #{item.id}
                      </span>
                      {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                    </div>
                    <div className="font-semibold text-[#0B1D3A] dark:text-white mt-1">
                      {item.title}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{item.category}</div>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB 3: PRIVATE GROUP TRIPS + AUTO-TRANSLATED CHAT */}
      {subTab === 'group_trips' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
                  {groupTitle}
                </h2>
                <p className="text-xs text-slate-500">
                  {groupPaidMembers.length}/{groupMinConfirmed} individual shares paid · Trip{' '}
                  {groupPaidMembers.length >= groupMinConfirmed ? 'Confirmed!' : 'Pending threshold'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(
                    `${window.location.origin}/?groupTrip=${encodeURIComponent(groupTitle)}`
                  );
                  setFeedback('Copied private group trip invite link.');
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
              >
                Copy Invite Link
              </button>
            </div>

            <div className="space-y-2">
              {polls.map((poll) => (
                <div
                  key={poll.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#0B1D3A] dark:text-white">{poll.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {poll.votes} votes · ${poll.costPerPersonUsd}/person
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPolls((prev) =>
                          prev.map((p) =>
                            p.id === poll.id ? { ...p, votes: p.votes + 1 } : p
                          )
                        )
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      Vote
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGroupPaidMembers((prev) =>
                          prev.includes(`${userName} (Extra Spot)`)
                            ? prev
                            : [...prev, `${userName} (Confirmed Share)`]
                        );
                        setFeedback(`Your individual share ($${poll.costPerPersonUsd}) is locked in.`);
                      }}
                      className="px-3 py-1 rounded-lg bg-[#EA580C] text-white font-bold cursor-pointer"
                    >
                      Pay My Share (${poll.costPerPersonUsd})
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Multilingual Auto-Translated Group Chat */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 flex flex-col justify-between gap-3">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-[#0D9488]" />
                  <span>Auto-Translated Group Chat</span>
                </h2>
                <label className="text-xs flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoTranslateOn}
                    onChange={() => setAutoTranslateOn((v) => !v)}
                  />
                  <span>Auto-Translate</span>
                </label>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {groupChat
                  .filter((m) => !m.blocked)
                  .map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold">
                          {msg.author}{' '}
                          <span className="font-normal text-slate-400">({msg.originalLang})</span>
                        </span>
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() =>
                              setGroupChat((prev) =>
                                prev.map((item) =>
                                  item.id === msg.id ? { ...item, blocked: true } : item
                                )
                              )
                            }
                            className="text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            Block
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onReportModeration?.(msg.author, msg.originalText);
                              setFeedback(`Reported message from ${msg.author} to Owner moderation.`);
                            }}
                            className="text-rose-500 inline-flex items-center gap-0.5 cursor-pointer"
                          >
                            <Flag className="w-3 h-3" />
                            <span>Report</span>
                          </button>
                        </div>
                      </div>
                      <p className="text-slate-700 dark:text-slate-200">
                        {autoTranslateOn ? msg.translatedEnglish : msg.originalText}
                      </p>
                      {autoTranslateOn && msg.originalText !== msg.translatedEnglish && (
                        <p className="text-[10px] text-slate-400">Original: {msg.originalText}</p>
                      )}
                    </div>
                  ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!groupMsgInput.trim()) return;
                setGroupChat((prev) => [
                  ...prev,
                  {
                    id: `gmsg-${Date.now()}`,
                    author: userName || 'You',
                    originalLang: 'English',
                    originalText: groupMsgInput.trim(),
                    translatedEnglish: groupMsgInput.trim(),
                  },
                ]);
                setGroupMsgInput('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={groupMsgInput}
                onChange={(e) => setGroupMsgInput(e.target.value)}
                placeholder="Write to group (translated automatically for friends)..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: MEET-A-LOCAL COFFEE */}
      {subTab === 'meet_local' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-teal-400/40 bg-teal-50 dark:bg-teal-950/35 px-4 py-3 text-xs text-teal-900 dark:text-teal-100">
            <strong>Public Safety Standard:</strong> Meet-a-Local coffee requests are restricted to vetted local residents and always suggest daytime public cafés listed on Navia Verified routes.
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {LOCAL_MEETUP_HOSTS.map((host) => {
              const requested = sentMeetupIds.includes(host.id);
              return (
                <div
                  key={host.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 flex flex-col justify-between gap-3 text-xs"
                >
                  <div className="space-y-2">
                    <div className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white">
                      {host.name}
                    </div>
                    <div className="text-[11px] text-[#0D9488] font-semibold">
                      Verified since {host.verifiedSince} · {host.languages}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{host.interests}</p>
                    <div className="rounded-lg bg-slate-50 dark:bg-[#061021] p-2.5 text-[11px]">
                      <strong>Public Café:</strong> {host.suggestedPublicCafe}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={meetupNote}
                      onChange={(e) => setMeetupNote(e.target.value)}
                      placeholder="Short intro & coffee window..."
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
                    />
                    <button
                      type="button"
                      disabled={requested}
                      onClick={() => {
                        setSentMeetupIds((prev) => [...prev, host.id]);
                        setFeedback(
                          `Moderated coffee request sent to ${host.name} at ${host.suggestedPublicCafe}.`
                        );
                      }}
                      className="w-full py-2 rounded-xl bg-[#0D9488] text-white font-bold cursor-pointer disabled:opacity-60"
                    >
                      {requested ? 'Request Sent (Moderated)' : 'Request Public Coffee Meetup'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: SECRET DEALS DROP */}
      {subTab === 'secret_deals' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {SECRET_DEALS.map((deal) => (
            <div
              key={deal.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 flex flex-col justify-between gap-4 text-xs"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="px-2 py-0.5 rounded-md bg-orange-100 dark:bg-orange-950/50 text-[#EA580C] font-bold inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Ends in {deal.endsInHours}h
                  </span>
                  <span className="font-mono text-slate-500">{deal.spotsLeft} spots left</span>
                </div>
                <h3 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white">
                  {deal.title}
                </h3>
                <div className="text-[11px] text-slate-500">{deal.partnerName}</div>
              </div>

              {dealsUnlocked ? (
                <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-lg font-bold text-[#0D9488] tabular-nums">
                      ${deal.secretUsd}
                    </span>
                    <span className="font-mono text-xs line-through text-slate-400 tabular-nums">
                      ${deal.regularUsd}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onConfirmBooking?.({
                        category: 'travel_pass',
                        itemTitle: `Secret Drop: ${deal.title}`,
                        placeName: deal.partnerName,
                        city: currentCity.city,
                        country: currentCity.country,
                        placePhone: currentCity.emergency.touristPolice,
                        amountUsd: deal.secretUsd,
                        commissionUsd: Number((deal.secretUsd * 0.1).toFixed(2)),
                        checkInDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
                        paymentMethod: walletBalanceUsd >= deal.secretUsd ? 'wallet' : 'card_mpesa',
                      })
                    }
                    className="w-full py-2 rounded-xl bg-[#EA580C] hover:bg-orange-600 text-white font-bold cursor-pointer"
                  >
                    Claim Secret Drop
                  </button>
                </div>
              ) : (
                <div className="rounded-xl bg-slate-100 dark:bg-[#061021] p-3 flex items-center gap-2 text-slate-500">
                  <Lock className="w-4 h-4" />
                  <span>Sign in to unlock members-only drops</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
