import { useEffect, useState } from 'react';
import {
  Award,
  Briefcase,
  CheckCircle2,
  Code2,
  Copy,
  Flame,
  Heart,
  IdCard,
  Leaf,
  Medal,
  Send,
  ShieldCheck,
  Sparkles,
  Trees,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../../data/globalData';
import type {
  BookingCategory,
  CommissionCategoryKey,
  CommunityFundProject,
  CreatorPayoutRecord,
  PaymentMethodType,
} from '../../types';
import {
  calculateCreatorShareUsd,
  getDiscountPctForTier,
  loadPlatformConfig,
  type TravelerDiscountTier,
} from '../platformSettings/dynamicRatesConfig';
import { loadWhiteLabelConfig } from '../platformSettings/whiteLabelConfig';
import { auth } from '../../firebase';
import { safeParseResponseJson } from '../../utils/safeFetch';
import {
  CREATOR_DIARIES,
  GUIDES_LEADERBOARD,
  type CreatorDiaryItem,
} from './communityImpactData';

interface CreatorAndImpactHubProps {
  userId: string;
  userName: string;
  userEmail: string;
  selectedCityId: string;
  walletBalanceUsd: number;
  voyaPointsBalance: number;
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
}

type ImpactSectionTab =
  | 'creators'
  | 'guides'
  | 'impact'
  | 'discounts_weddings'
  | 'corporate_widget';

export function CreatorAndImpactHub({
  userId,
  userName,
  userEmail,
  selectedCityId,
  walletBalanceUsd,
  voyaPointsBalance,
  onConfirmBooking,
}: CreatorAndImpactHubProps) {
  const [subTab, setSubTab] = useState<ImpactSectionTab>('creators');
  const [creatorPayouts, setCreatorPayouts] = useState<CreatorPayoutRecord[]>([]);
  const [fundState, setFundState] = useState<{
    totalBalanceUsd: number;
    projects: CommunityFundProject[];
  }>({ totalBalanceUsd: 0, projects: [] });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Discount ID application
  const [discountTier, setDiscountTier] = useState<TravelerDiscountTier>('student');
  const [idRefNote, setIdRefNote] = useState('');

  // Wedding / Honeymoon inquiry
  const [weddingEventTitle, setWeddingEventTitle] = useState('Diani & Mara Luxury Honeymoon Group');
  const [weddingGuests, setWeddingGuests] = useState('24 guests');
  const [weddingBudgetUsd, setWeddingBudgetUsd] = useState('6500');
  const [weddingNotes, setWeddingNotes] = useState('');

  // Corporate Accounts
  const [corpName, setCorpName] = useState('East Africa Clean Energy Group');
  const [corpStaff, setCorpStaff] = useState([
    { id: 'st-1', name: 'Sarah Ochieng', role: 'Field Engineer', capUsd: 1200 },
    { id: 'st-2', name: 'David Mwangi', role: 'Regional Lead', capUsd: 1800 },
  ]);
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffCap, setNewStaffCap] = useState('1000');

  const cfg = loadPlatformConfig();
  const wl = loadWhiteLabelConfig();
  const currentCity = GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const loadLedgerData = async () => {
    try {
      const [cpRes, cfRes] = await Promise.all([
        fetch('/api/creator-payouts', { cache: 'no-store' }),
        fetch('/api/community-fund', { cache: 'no-store' }),
      ]);
      const cp = await safeParseResponseJson<{ payouts: CreatorPayoutRecord[] }>(cpRes);
      const cf = await safeParseResponseJson<{
        totalUsd?: number;
        totalBalanceUsd?: number;
        projects: CommunityFundProject[];
      }>(cfRes);
      if (cp.ok && Array.isArray(cp.data?.payouts)) setCreatorPayouts(cp.data.payouts);
      if (cf.ok && cf.data) {
        setFundState({
          totalBalanceUsd: cf.data.totalUsd ?? cf.data.totalBalanceUsd ?? 0,
          projects: cf.data.projects || [],
        });
      }
    } catch {
      // Offline resilient fallback
    }
  };

  useEffect(() => {
    void loadLedgerData();
  }, []);

  const handleBookFromDiary = async (diary: CreatorDiaryItem) => {
    if (!onConfirmBooking) return;
    setBusyId(diary.id);
    try {
      const { sharePct, payoutUsd } = calculateCreatorShareUsd(diary.taggedPriceUsd, cfg);
      const bookingId = `cb-${Date.now()}`;
      await onConfirmBooking({
        category: 'stay',
        itemTitle: `${diary.taggedListingTitle} (Creator Tag: ${diary.handle})`,
        placeName: diary.creatorName,
        city: currentCity.city,
        country: currentCity.country,
        placePhone: currentCity.emergency.touristPolice,
        amountUsd: diary.taggedPriceUsd,
        commissionUsd: Number((diary.taggedPriceUsd * 0.1).toFixed(2)),
        checkInDate: new Date(Date.now() + 86400000 * 4).toISOString().slice(0, 10),
        paymentMethod: walletBalanceUsd >= diary.taggedPriceUsd ? 'wallet' : 'card_mpesa',
        partnerId: diary.taggedListingId,
      });

      const token = await auth.currentUser?.getIdToken();
      if (token) {
        await fetch('/api/creator-payouts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            creatorUid: diary.creatorUid,
            creatorName: diary.creatorName,
            diaryTitle: diary.title,
            bookingId,
            bookingTitle: diary.taggedListingTitle,
            grossBookingUsd: diary.taggedPriceUsd,
            sharePct,
            payoutUsd,
          }),
        });
      }
      await loadLedgerData();
      setFeedback(
        `Booked via ${diary.handle}! Credited $${payoutUsd.toFixed(2)} (${sharePct}%) to creator payouts.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to book diary item.');
    } finally {
      setBusyId(null);
    }
  };

  const submitOwnerInbox = async (payload: {
    kind: 'wedding_group' | 'corporate_account' | 'id_discount_verification';
    organizationOrEvent: string;
    headcountOrTier: string;
    budgetUsd: number;
    notes: string;
  }) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      setFeedback('Please sign in to submit this request to the Owner Inbox.');
      return;
    }
    const res = await fetch('/api/owner-inbox', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        ...payload,
        requesterUid: userId,
        requesterName: userName,
        requesterEmail: userEmail,
        cityId: selectedCityId,
      }),
    });
    const parsed = await safeParseResponseJson<{ ok?: boolean; error?: string }>(res);
    if (!parsed.ok) {
      setFeedback(parsed.error || 'Could not submit request.');
      return;
    }
    setFeedback('Request delivered to the Owner Inbox for verification & quote.');
  };

  const embedSnippet = `<div id="navia-hotel-widget" data-city="${selectedCityId}" data-brand="${wl.appName}" data-color="${wl.accentColorHex}"></div>\n<script async src="${typeof window !== 'undefined' ? window.location.origin : 'https://naviaglobal.app'}/embed/booking-widget.js"></script>`;

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="rounded-2xl bg-[#0B1D3A] text-white p-6 border border-teal-500/30 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-300">
              <Sparkles className="w-4 h-4" />
              <span>Creators, Responsible Impact &amp; Enterprise Network</span>
            </div>
            <h1 className="font-display text-2xl font-bold">
              Creator Diaries, Guides &amp; Community Impact
            </h1>
            <p className="text-xs text-slate-300 max-w-2xl">
              Book from creator diaries ({cfg.creatorCommissionSharePct}% creator share), explore verified guides, inspect where the {cfg.communityFundRatePct}% Community Fund goes, claim Student/Senior/Resident discounts, or embed Navia on partner hotels.
            </p>
          </div>
          <div className="rounded-xl bg-white/10 px-4 py-2.5 text-xs text-right">
            <div className="text-slate-300">Cross-Network Points</div>
            <div className="font-mono text-base font-bold text-amber-300 tabular-nums">
              {voyaPointsBalance.toLocaleString()} pts · 5-Day Streak
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'creators', label: 'Creator Diaries & Earnings', icon: Sparkles },
              { id: 'guides', label: 'Guides Leaderboard & Streaks', icon: Medal },
              { id: 'impact', label: 'Community Fund & Wildlife-Safe', icon: Trees },
              { id: 'discounts_weddings', label: 'ID Discounts & Weddings', icon: IdCard },
              { id: 'corporate_widget', label: 'Corporate & Hotel Embed', icon: Briefcase },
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

      {/* TAB 1: CREATOR DIARIES & EARNINGS */}
      {subTab === 'creators' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {CREATOR_DIARIES.map((d) => (
              <article
                key={d.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <img src={d.imageUrl} alt={d.title} className="w-full h-40 object-cover" />
                  <div className="p-4 space-y-2 text-xs">
                    <div className="text-[11px] font-bold text-[#0D9488]">
                      {d.creatorName} ({d.handle})
                    </div>
                    <h2 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white">
                      {d.title}
                    </h2>
                    <p className="text-slate-600 dark:text-slate-300">{d.storyExcerpt}</p>
                  </div>
                </div>
                <div className="p-4 pt-0 space-y-2">
                  <div className="rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 p-2.5 text-[11px] flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">{d.taggedListingTitle}</span>
                    <span className="font-mono font-bold text-[#0D9488] tabular-nums">
                      ${d.taggedPriceUsd}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => void handleBookFromDiary(d)}
                    className="w-full py-2 rounded-xl bg-[#EA580C] hover:bg-orange-600 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {busyId === d.id
                      ? 'Booking Tagged Stay...'
                      : `Book Tagged Item (Credits ${cfg.creatorCommissionSharePct}% Creator Share)`}
                  </button>
                </div>
              </article>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white">
              Creator Earnings &amp; Referral Payout Dashboard
            </h3>
            <div className="space-y-2 text-xs">
              {creatorPayouts.map((cp) => (
                <div
                  key={cp.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-[#0B1D3A] dark:text-white">
                      {cp.creatorName} · {cp.bookingTitle}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Diary: {cp.diaryTitle} · {cp.sharePct}% of ${cp.grossBookingUsd}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-bold text-[#0D9488] tabular-nums">
                      +${cp.payoutUsd.toFixed(2)}
                    </div>
                    <span className="text-[10px] uppercase font-semibold text-slate-500">
                      {cp.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: GUIDES LEADERBOARD & STREAKS */}
      {subTab === 'guides' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
                <Medal className="w-5 h-5 text-amber-500" />
                <span>Verified Guides Monthly Leaderboard</span>
              </h2>
              <span className="text-xs text-[#0D9488] font-semibold flex items-center gap-1">
                <Flame className="w-4 h-4 text-[#EA580C]" /> Streak Bonus: +50 Navia Points/week
              </span>
            </div>
            <div className="space-y-2.5">
              {GUIDES_LEADERBOARD.map((g, idx) => (
                <div
                  key={g.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-[#0B1D3A] dark:bg-[#0D9488] text-white font-mono font-bold flex items-center justify-center">
                      #{idx + 1}
                    </span>
                    <div>
                      <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-2">
                        <span>{g.name}</span>
                        {g.wildlifeSafe && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold">
                            Wildlife-Safe
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {g.city} · {g.monthlyBadge}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 font-mono tabular-nums text-[11px]">
                    <span>{g.rating}★ ({g.verifiedReviews} verified)</span>
                    <span>{g.responseMinutes}m avg reply</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                      {g.completionRatePct}% completed
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: COMMUNITY FUND & WILDLIFE-SAFE */}
      {subTab === 'impact' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-400/40 bg-emerald-50 dark:bg-emerald-950/35 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-display text-base font-bold text-emerald-950 dark:text-emerald-100 flex items-center gap-2">
                <Heart className="w-4 h-4 text-emerald-600" />
                <span>Navia Community Fund ({cfg.communityFundRatePct}% of every booking)</span>
              </div>
              <p className="text-xs text-emerald-800 dark:text-emerald-200 max-w-xl">
                Every booking automatically earmarks a transparent percentage line on your receipt toward audited conservation, youth guide scholarships, and local water projects.
              </p>
            </div>
            <div className="text-right font-mono tabular-nums">
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                Verified Community Pool
              </div>
              <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                ${fundState.totalBalanceUsd.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {fundState.projects.map((proj) => {
              const pct = Math.min(100, Math.round((proj.allocatedUsd / Math.max(1, proj.goalUsd)) * 100));
              return (
                <div
                  key={proj.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-2.5 text-xs"
                >
                  <div className="font-bold text-sm text-[#0B1D3A] dark:text-white">{proj.title}</div>
                  <div className="text-[11px] text-[#0D9488] font-semibold">
                    {proj.partnerOrg} · {proj.category.replace('_', ' ')}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{proj.summary}</p>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-[#0D9488]" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex justify-between font-mono text-[11px] tabular-nums">
                    <span>${proj.allocatedUsd.toFixed(0)} funded</span>
                    <span>Goal ${proj.goalUsd.toFixed(0)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 text-xs space-y-2">
            <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
              <Leaf className="w-4 h-4 text-[#0D9488]" />
              <span>Navia Wildlife-Safe Partner Checklist</span>
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-600 dark:text-slate-300">
              <li className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Zero captive wildlife petting or riding</li>
              <li className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Minimum 100m buffer &amp; engine-off rule</li>
              <li className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Reef-safe sunblock &amp; plastic-free vessels</li>
              <li className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Owner &amp; conservation board audit logged</li>
            </ul>
          </div>
        </div>
      )}

      {/* TAB 4: ID DISCOUNTS & WEDDING INQUIRIES */}
      {subTab === 'discounts_weddings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3 text-xs">
            <div className="font-display text-base font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
              <IdCard className="w-4 h-4 text-[#0D9488]" />
              <span>Student, Senior &amp; Local Resident Pricing</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Submit your ID reference for Owner verification. Once approved, participating stays and parks automatically discount by {getDiscountPctForTier(discountTier, cfg)}%.
            </p>
            <select
              value={discountTier}
              onChange={(e) => setDiscountTier(e.target.value as TravelerDiscountTier)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            >
              <option value="student">Student ID ({cfg.studentDiscountPct}% off)</option>
              <option value="senior">Senior Citizen 60+ ({cfg.seniorDiscountPct}% off)</option>
              <option value="resident">Domestic / Park Resident ({cfg.residentDiscountPct}% off)</option>
            </select>
            <input
              type="text"
              value={idRefNote}
              onChange={(e) => setIdRefNote(e.target.value)}
              placeholder="University / Senior / National ID number or reference..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            />
            <button
              type="button"
              onClick={() =>
                void submitOwnerInbox({
                  kind: 'id_discount_verification',
                  organizationOrEvent: `${discountTier.toUpperCase()} ID Verification`,
                  headcountOrTier: `${discountTier} (${getDiscountPctForTier(discountTier, cfg)}% off)`,
                  budgetUsd: 0,
                  notes: idRefNote || 'ID verification submitted by traveler',
                })
              }
              className="w-full py-2.5 rounded-xl bg-[#0D9488] text-white font-bold cursor-pointer"
            >
              Submit ID for Owner Approval
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3 text-xs">
            <div className="font-display text-base font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#EA580C]" />
              <span>Weddings, Honeymoons &amp; Custom Group Packages</span>
            </div>
            <input
              type="text"
              value={weddingEventTitle}
              onChange={(e) => setWeddingEventTitle(e.target.value)}
              placeholder="Event or retreat title"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={weddingGuests}
                onChange={(e) => setWeddingGuests(e.target.value)}
                placeholder="Guest count"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
              />
              <input
                type="number"
                value={weddingBudgetUsd}
                onChange={(e) => setWeddingBudgetUsd(e.target.value)}
                placeholder="Budget USD"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] font-mono"
              />
            </div>
            <textarea
              rows={2}
              value={weddingNotes}
              onChange={(e) => setWeddingNotes(e.target.value)}
              placeholder="Preferred dates, safari/beach stops, dietary needs..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            />
            <button
              type="button"
              onClick={() =>
                void submitOwnerInbox({
                  kind: 'wedding_group',
                  organizationOrEvent: weddingEventTitle,
                  headcountOrTier: weddingGuests,
                  budgetUsd: Number(weddingBudgetUsd) || 3500,
                  notes: weddingNotes || 'Custom destination wedding/honeymoon inquiry',
                })
              }
              className="w-full py-2.5 rounded-xl bg-[#EA580C] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send to Owner Concierge Inbox</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 5: CORPORATE ACCOUNTS & HOTEL BOOKING EMBED WIDGET */}
      {subTab === 'corporate_widget' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3 text-xs">
            <div className="font-display text-base font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
              <Briefcase className="w-4 h-4 text-[#0D9488]" />
              <span>Corporate Travel Account &amp; Consolidated Billing</span>
            </div>
            <input
              type="text"
              value={corpName}
              onChange={(e) => setCorpName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] font-semibold"
            />
            <div className="space-y-1.5">
              {corpStaff.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800 px-3 py-2 flex justify-between"
                >
                  <span>{s.name} ({s.role})</span>
                  <span className="font-mono font-bold text-[#0D9488] tabular-nums">
                    Cap ${s.capUsd}/trip
                  </span>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newStaffName}
                onChange={(e) => setNewStaffName(e.target.value)}
                placeholder="Add staff member..."
                className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
              />
              <input
                type="number"
                value={newStaffCap}
                onChange={(e) => setNewStaffCap(e.target.value)}
                className="w-24 px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newStaffName.trim()) return;
                  setCorpStaff((prev) => [
                    ...prev,
                    {
                      id: `st-${Date.now()}`,
                      name: newStaffName.trim(),
                      role: 'Traveler',
                      capUsd: Number(newStaffCap) || 1000,
                    },
                  ]);
                  setNewStaffName('');
                }}
                className="px-3 py-1.5 rounded-xl bg-[#0B1D3A] dark:bg-slate-800 text-white font-bold cursor-pointer"
              >
                Add
              </button>
            </div>
            <button
              type="button"
              onClick={() =>
                void submitOwnerInbox({
                  kind: 'corporate_account',
                  organizationOrEvent: corpName,
                  headcountOrTier: `${corpStaff.length} staff travelers`,
                  budgetUsd: corpStaff.reduce((s, a) => s + a.capUsd, 0),
                  notes: `Single monthly invoice request for ${corpStaff.map((s) => s.name).join(', ')}`,
                })
              }
              className="w-full py-2.5 rounded-xl bg-[#0D9488] text-white font-bold cursor-pointer"
            >
              Request Consolidated Corporate Invoice Account
            </button>
          </div>

          {/* Hotel Booking Embed Widget */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3 text-xs">
            <div className="font-display text-base font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
              <Code2 className="w-4 h-4 text-[#EA580C]" />
              <span>Hotel Booking Website Embed Widget</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              Verified hotel partners paste this snippet onto their website to accept Escrow-Protected bookings powered by {wl.appName}.
            </p>
            <pre className="rounded-xl bg-slate-950 text-teal-300 p-3 text-[11px] overflow-x-auto font-mono">
              {embedSnippet}
            </pre>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(embedSnippet);
                setFeedback('Copied hotel booking embed snippet.');
              }}
              className="px-3.5 py-2 rounded-xl bg-[#0B1D3A] dark:bg-[#0D9488] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Embed Code</span>
            </button>

            {/* Live Widget Preview */}
            <div
              className="rounded-xl border-2 p-3 space-y-2"
              style={{ borderColor: wl.accentColorHex }}
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-[#0B1D3A] dark:text-white">
                  Book Direct with {wl.appName} Escrow
                </span>
                <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
              </div>
              <div className="text-[11px] text-slate-500">
                Includes {cfg.escrowAutoReleaseHours}h Escrow Protection &amp; {cfg.communityFundRatePct}% Community Impact
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
