import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Globe,
  Headphones,
  Heart,
  Inbox,
  Lock,
  Palette,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GLOBAL_CITIES } from '../../data/globalData';
import type {
  BookingRecord,
  CommunityFundProject,
  CreatorPayoutRecord,
  HazardReportRecord,
  OwnerInboxRequest,
  ReportedChatRecord,
  SupportTicketRecord,
} from '../../types';
import {
  loadCountryModuleFlags,
  loadPlatformConfig,
  saveCountryModuleFlags,
  savePlatformConfig,
  type CountryModuleFlags,
  type PlatformDynamicConfig,
} from '../platformSettings/dynamicRatesConfig';
import {
  loadWhiteLabelConfig,
  saveWhiteLabelConfig,
  type WhiteLabelConfig,
} from '../platformSettings/whiteLabelConfig';
import { auth } from '../../firebase';
import { safeParseResponseJson } from '../../utils/safeFetch';
import { DisputesCenterPanel } from './DisputesCenterPanel';

interface OwnerExtensionsPanelProps {
  bookings: BookingRecord[];
}

type OwnerExtTab =
  | 'rules_whitelabel'
  | 'mc_support'
  | 'mc_reports'
  | 'mc_analytics'
  | 'disputes'
  | 'hazards'
  | 'inbox'
  | 'creators_fund'
  | 'usage_charts';

export function OwnerExtensionsPanel({ bookings }: OwnerExtensionsPanelProps) {
  const [tab, setTab] = useState<OwnerExtTab>('rules_whitelabel');
  const [dynCfg, setDynCfg] = useState<PlatformDynamicConfig>(() => loadPlatformConfig());
  const [wlCfg, setWlCfg] = useState<WhiteLabelConfig>(() => loadWhiteLabelConfig());
  const [countryFlags, setCountryFlags] = useState<Record<string, CountryModuleFlags>>(() =>
    loadCountryModuleFlags()
  );
  const [selectedCountryFlag, setSelectedCountryFlag] = useState('Kenya');
  const [hazards, setHazards] = useState<HazardReportRecord[]>([]);
  const [inbox, setInbox] = useState<OwnerInboxRequest[]>([]);
  const [creatorPayouts, setCreatorPayouts] = useState<CreatorPayoutRecord[]>([]);
  const [fundPoolUsd, setFundPoolUsd] = useState(0);
  const [fundProjects, setFundProjects] = useState<CommunityFundProject[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicketRecord[]>([]);
  const [supportSearch, setSupportSearch] = useState('');
  const [supportReplyDraft, setSupportReplyDraft] = useState<Record<string, string>>({});
  const [reportedChats, setReportedChats] = useState<ReportedChatRecord[]>([]);
  const [mcAnalytics, setMcAnalytics] = useState<{
    totalMessagesSent: number;
    totalTranslations: number;
    payInChatQuotesSent: number;
    payInChatQuotesPaid: number;
    payInChatRevenueUsd: number;
    offAppPaymentWarningsCount: number;
    vaultTotalDocsAggregate: number;
    vaultTotalEncryptedBytesAggregate: number;
    vaultShareGrantsIssued: number;
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const authHeaders: Record<string, string> | undefined = token
        ? { Authorization: `Bearer ${token}` }
        : undefined;
      const [hz, ib, cp, cf, sup, rep, an] = await Promise.all([
        fetch('/api/danger-zones/reports', { cache: 'no-store' }),
        fetch('/api/owner-inbox', { headers: authHeaders, cache: 'no-store' }),
        fetch('/api/creator-payouts', { cache: 'no-store' }),
        fetch('/api/community-fund', { cache: 'no-store' }),
        fetch('/api/message-center/support', { headers: authHeaders, cache: 'no-store' }),
        fetch('/api/message-center/reports', { headers: authHeaders, cache: 'no-store' }),
        fetch('/api/message-center/analytics', { headers: authHeaders, cache: 'no-store' }),
      ]);
      const hzJson = await safeParseResponseJson<{ reports: HazardReportRecord[] }>(hz);
      const ibJson = await safeParseResponseJson<{ items?: OwnerInboxRequest[]; requests?: OwnerInboxRequest[] }>(ib);
      const cpJson = await safeParseResponseJson<{ payouts: CreatorPayoutRecord[] }>(cp);
      const cfJson = await safeParseResponseJson<{
        totalUsd?: number;
        totalBalanceUsd?: number;
        projects: CommunityFundProject[];
      }>(cf);
      const supJson = await safeParseResponseJson<{ tickets: SupportTicketRecord[] }>(sup);
      const repJson = await safeParseResponseJson<{ reports: ReportedChatRecord[] }>(rep);
      const anJson = await safeParseResponseJson<{ analytics: typeof mcAnalytics }>(an);

      if (hzJson.ok && hzJson.data?.reports) setHazards(hzJson.data.reports);
      if (ibJson.ok && ibJson.data && Array.isArray(ibJson.data.items || ibJson.data.requests)) {
        setInbox(ibJson.data.items || ibJson.data.requests || []);
      }
      if (cpJson.ok && cpJson.data?.payouts) setCreatorPayouts(cpJson.data.payouts);
      if (cfJson.ok && cfJson.data) {
        setFundPoolUsd(cfJson.data.totalUsd ?? cfJson.data.totalBalanceUsd ?? 0);
        setFundProjects(cfJson.data.projects || []);
      }
      if (supJson.ok && Array.isArray(supJson.data?.tickets)) {
        setSupportTickets(supJson.data.tickets);
      }
      if (repJson.ok && Array.isArray(repJson.data?.reports)) {
        setReportedChats(repJson.data.reports);
      }
      if (anJson.ok && anJson.data?.analytics) {
        setMcAnalytics(anJson.data.analytics);
      }
    } catch {
      // Offline fallback
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleOwnerSupportReply = async (ticketId: string, bodyText?: string) => {
    const token = await auth.currentUser?.getIdToken();
    const msg = (bodyText ?? supportReplyDraft[ticketId] ?? '').trim();
    if (!token || !msg) return;
    const res = await fetch('/api/message-center/support', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ticketId, message: msg, asOwnerReply: true }),
    });
    if (res.ok) {
      setSupportReplyDraft((p) => ({ ...p, [ticketId]: '' }));
      await loadAll();
      setFeedback('Sent owner reply to support thread.');
    }
  };

  const handleSupportStatus = async (
    ticketId: string,
    status: 'new' | 'in_progress' | 'resolved'
  ) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const res = await fetch(`/api/message-center/support/${ticketId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await loadAll();
      setFeedback(`Support ticket status updated to ${status}.`);
    }
  };

  const handleModerateReport = async (
    reportId: string,
    action: 'warned' | 'restricted' | 'banned' | 'dismissed'
  ) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    const res = await fetch(`/api/message-center/reports/${reportId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      await loadAll();
      setFeedback(`Reported message action applied: ${action.toUpperCase()}.`);
    }
  };

  const featureUsageChartData = [
    { feature: 'Bookings', count: Math.max(4, bookings.length) },
    { feature: 'Live GPS', count: Math.max(12, bookings.length * 3) },
    { feature: 'AI Search', count: 28 },
    { feature: 'In-App Calls', count: 14 },
    { feature: 'Family Circles', count: 9 },
    { feature: 'Experiences', count: 19 },
  ];

  const handleModerateHazard = async (id: string, status: 'verified' | 'dismissed') => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      setFeedback('Admin sign-in required.');
      return;
    }
    const res = await fetch(`/api/danger-zones/reports/${id}/moderate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    const parsed = await safeParseResponseJson<{ ok?: boolean }>(res);
    if (!parsed.ok) {
      setFeedback(parsed.error || 'Could not update hazard report.');
      return;
    }
    await loadAll();
    setFeedback(`Hazard report marked as ${status}.`);
  };

  const handleInboxStatus = async (
    id: string,
    status: 'approved' | 'quoted' | 'declined'
  ) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      setFeedback('Admin sign-in required.');
      return;
    }
    const res = await fetch(`/api/owner-inbox/${id}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    const parsed = await safeParseResponseJson<{ ok?: boolean }>(res);
    if (!parsed.ok) {
      setFeedback(parsed.error || 'Could not update inbox status.');
      return;
    }
    await loadAll();
    setFeedback(`Inbox request updated to ${status}.`);
  };

  const handlePayCreator = async (id: string) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      setFeedback('Admin sign-in required.');
      return;
    }
    const res = await fetch(`/api/creator-payouts/${id}/pay`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const parsed = await safeParseResponseJson<{ ok?: boolean }>(res);
    if (!parsed.ok) {
      setFeedback(parsed.error || 'Could not mark creator payout as paid.');
      return;
    }
    await loadAll();
    setFeedback('Creator referral payout marked as PAID.');
  };

  const handleAllocateFund = async (projectId: string) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      setFeedback('Sign-in required to allocate community funds.');
      return;
    }
    const res = await fetch('/api/community-fund/allocate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ projectId, amountUsd: 25 }),
    });
    const parsed = await safeParseResponseJson<{ ok?: boolean }>(res);
    if (!parsed.ok) {
      setFeedback(parsed.error || 'Could not allocate community funds.');
      return;
    }
    await loadAll();
    setFeedback('Allocated $25.00 from Community Fund pool.');
  };

  return (
    <section className="lg:col-span-12 rounded-2xl border border-teal-500/30 bg-white dark:bg-[#0B1D3A] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-bold text-[#0D9488] uppercase tracking-wider">
            Owner Command Extensions
          </div>
          <h3 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white">
            Trust Escrow, Disputes, Dynamic Rules, Hazards, Creator &amp; Impact Controls
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
        >
          Refresh Queues
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'rules_whitelabel', label: 'Rules, Messaging & Country Switches', icon: SlidersHorizontal },
            { id: 'mc_support', label: `Support Inbox (${supportTickets.filter((t) => t.status !== 'resolved').length})`, icon: Headphones },
            { id: 'mc_reports', label: `Reported Chats (${reportedChats.filter((r) => r.status === 'open').length})`, icon: ShieldAlert },
            { id: 'mc_analytics', label: 'Pay-in-Chat & Vault Stats', icon: Lock },
            { id: 'disputes', label: 'Disputes Center', icon: AlertTriangle },
            { id: 'hazards', label: `Danger Reports (${hazards.filter((h) => h.status === 'pending').length})`, icon: AlertTriangle },
            { id: 'inbox', label: `Owner Inbox (${inbox.filter((r) => r.status === 'pending').length})`, icon: Inbox },
            { id: 'creators_fund', label: 'Creator Payouts & Community Fund', icon: Heart },
            { id: 'usage_charts', label: 'Feature Usage & Family Stats', icon: BarChart3 },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                active
                  ? 'bg-[#0D9488] text-white border-[#0D9488]'
                  : 'bg-slate-50 dark:bg-[#061021] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-2 text-xs text-emerald-900 dark:text-emerald-100 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {tab === 'rules_whitelabel' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-4 space-y-3">
            <div className="font-bold text-sm flex items-center gap-1.5">
              <SlidersHorizontal className="w-4 h-4 text-[#0D9488]" />
              <span>Dynamic Platform Rates, Protection &amp; Tier Limits</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ['escrowAutoReleaseHours', 'Escrow Auto-Release (hrs)'],
                  ['protectionMaxClaimUsd', 'Max Protection Claim ($)'],
                  ['creatorCommissionSharePct', 'Creator Share (%)'],
                  ['communityFundRatePct', 'Community Fund (%)'],
                  ['studentDiscountPct', 'Student Discount (%)'],
                  ['seniorDiscountPct', 'Senior Discount (%)'],
                  ['residentDiscountPct', 'Resident Discount (%)'],
                  ['dailyAiLimitFree', 'Free Daily AI Qs'],
                  ['dailyAiLimitExplorer', 'Explorer Daily AI Qs'],
                  ['familyWalletDailySpendCapUsd', 'Family Spend Cap ($)'],
                  ['freeDailyTranslationLimit', 'Free Translations / Day'],
                  ['freeVaultDocLimit', 'Free Vault Max Docs'],
                  ['explorerVaultDocLimit', 'Explorer Vault Max Docs'],
                  ['explorerGroupChatMaxMembers', 'Group Chat Max Members'],
                  ['quoteExpiryHoursDefault', 'Default Quote Expiry (hrs)'],
                  ['dailyNewChatsCapNewAccount', 'New Account Daily Chat Cap'],
                ] as Array<[keyof PlatformDynamicConfig, string]>
              ).map(([key, label]) => (
                <label key={key} className="space-y-1">
                  <span className="text-[11px] text-slate-500">{label}</span>
                  <input
                    type="number"
                    step="0.5"
                    value={dynCfg[key]}
                    onChange={(e) =>
                      setDynCfg((prev) => ({
                        ...prev,
                        [key]: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] font-mono tabular-nums"
                  />
                </label>
              ))}
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-bold flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#0D9488]" />
                <span>Per-Country Messaging, Pay-in-Chat &amp; Vault Switches</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedCountryFlag}
                  onChange={(e) => setSelectedCountryFlag(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                >
                  {Array.from(new Set(GLOBAL_CITIES.map((c) => c.country))).map((ct) => (
                    <option key={ct} value={ct}>
                      {ct}
                    </option>
                  ))}
                </select>
                {(
                  [
                    ['messageCenter', 'Message Center'],
                    ['payInChat', 'Pay-in-Chat'],
                    ['travelVault', 'Travel Vault'],
                  ] as const
                ).map(([k, lbl]) => {
                  const cur = countryFlags[selectedCountryFlag]?.[k] ?? true;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        const prevCountry = countryFlags[selectedCountryFlag] || {
                          messageCenter: true,
                          payInChat: true,
                          travelVault: true,
                        };
                        const nextMap = {
                          ...countryFlags,
                          [selectedCountryFlag]: { ...prevCountry, [k]: !cur },
                        };
                        setCountryFlags(nextMap);
                        saveCountryModuleFlags(nextMap);
                        setFeedback(`${selectedCountryFlag}: ${lbl} ${!cur ? 'enabled' : 'paused'}.`);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                        cur ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {lbl}: {cur ? 'ON' : 'OFF'}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                savePlatformConfig(dynCfg);
                setFeedback('Saved dynamic platform rates, escrow rules, and tier limits live.');
              }}
              className="px-4 py-2 rounded-xl bg-[#0D9488] text-white font-bold cursor-pointer"
            >
              Save Dynamic Rules
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-4 space-y-3">
            <div className="font-bold text-sm flex items-center gap-1.5">
              <Palette className="w-4 h-4 text-[#EA580C]" />
              <span>White-Label Tourism Board / Park Branding</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500">Brand / Park Name</span>
                <input
                  type="text"
                  value={wlCfg.appName}
                  onChange={(e) => setWlCfg((p) => ({ ...p, appName: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500">Default Hub City</span>
                <select
                  value={wlCfg.defaultCityId}
                  onChange={(e) => setWlCfg((p) => ({ ...p, defaultCityId: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                >
                  {GLOBAL_CITIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.city}
                    </option>
                  ))}
                </select>
              </label>
              <label className="col-span-2 space-y-1">
                <span className="text-[11px] text-slate-500">Tagline</span>
                <input
                  type="text"
                  value={wlCfg.tagline}
                  onChange={(e) => setWlCfg((p) => ({ ...p, tagline: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500">Primary Navy Hex</span>
                <input
                  type="color"
                  value={wlCfg.primaryColorHex}
                  onChange={(e) => setWlCfg((p) => ({ ...p, primaryColorHex: e.target.value }))}
                  className="w-full h-9 rounded border border-slate-200 dark:border-slate-700"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500">Accent Teal Hex</span>
                <input
                  type="color"
                  value={wlCfg.accentColorHex}
                  onChange={(e) => setWlCfg((p) => ({ ...p, accentColorHex: e.target.value }))}
                  className="w-full h-9 rounded border border-slate-200 dark:border-slate-700"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => {
                saveWhiteLabelConfig(wlCfg);
                setFeedback(`Updated white-label edition branding to "${wlCfg.appName}".`);
              }}
              className="px-4 py-2 rounded-xl bg-[#EA580C] text-white font-bold cursor-pointer"
            >
              Apply White-Label Config
            </button>
          </div>
        </div>
      )}

      {tab === 'mc_support' && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={supportSearch}
              onChange={(e) => setSupportSearch(e.target.value)}
              placeholder="Search support tickets by subject, user, or booking code..."
              className="flex-1 min-w-[240px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            />
          </div>
          {supportTickets
            .filter((t) => {
              const q = supportSearch.trim().toLowerCase();
              if (!q) return true;
              return (
                t.subject.toLowerCase().includes(q) ||
                t.requesterName.toLowerCase().includes(q) ||
                (t.attachedBookingRef || '').toLowerCase().includes(q)
              );
            })
            .map((t) => (
              <div
                key={t.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm">
                      {t.priority === 'urgent' && (
                        <span className="text-rose-600 mr-1">[URGENT]</span>
                      )}
                      {t.subject}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {t.requesterName} ({t.requesterEmail}) · Category: {t.category}
                      {t.attachedBookingRef ? ` · Ref ${t.attachedBookingRef}` : ''}
                    </div>
                  </div>
                  <select
                    value={t.status}
                    onChange={(e) =>
                      void handleSupportStatus(
                        t.id,
                        e.target.value as 'new' | 'in_progress' | 'resolved'
                      )
                    }
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] font-semibold"
                  >
                    <option value="new">New</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
                <div className="space-y-1">
                  {t.messages.slice(-3).map((m) => (
                    <div key={m.id} className="p-2 rounded-lg bg-white dark:bg-[#0B1D3A] text-[11px]">
                      <strong>{m.senderName}:</strong> {m.body}
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleOwnerSupportReply(
                        t.id,
                        'Confirmed — Navia Booking Protection covers your case. Escrow settlement has been reviewed by the Owner Desk.'
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-800 font-semibold cursor-pointer"
                  >
                    Insert Escrow Confirmation Template
                  </button>
                  <input
                    type="text"
                    value={supportReplyDraft[t.id] || ''}
                    onChange={(e) =>
                      setSupportReplyDraft((p) => ({ ...p, [t.id]: e.target.value }))
                    }
                    placeholder="Write custom Owner reply..."
                    className="flex-1 min-w-[180px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleOwnerSupportReply(t.id)}
                    className="px-3 py-1 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
                  >
                    Send Reply
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {tab === 'mc_reports' && (
        <div className="space-y-2.5 text-xs">
          <div className="text-[11px] text-slate-500">
            Privacy Safeguard: Only user-reported message excerpts appear here. Unreported private chats remain inaccessible.
          </div>
          {reportedChats.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="space-y-1 max-w-2xl">
                <div className="font-bold">
                  [{r.reason.toUpperCase()}] Reported Account: {r.reportedUserName} ·{' '}
                  <span className="text-[#0D9488]">Status: {r.status}</span>
                </div>
                <div className="p-2 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800 font-mono text-[11px]">
                  &ldquo;{r.excerpt}&rdquo;
                </div>
                <div className="text-[11px] text-slate-500">
                  Reported by {r.reporterName} · Thread {r.threadId}
                </div>
              </div>
              {r.status === 'open' && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleModerateReport(r.id, 'warned')}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-600 text-white font-bold cursor-pointer"
                  >
                    Warn
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleModerateReport(r.id, 'restricted')}
                    className="px-2.5 py-1.5 rounded-lg bg-orange-600 text-white font-bold cursor-pointer"
                  >
                    Restrict
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleModerateReport(r.id, 'banned')}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                  >
                    Ban
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleModerateReport(r.id, 'dismissed')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'mc_analytics' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-4 space-y-2">
            <div className="font-bold text-sm text-[#0D9488]">Messaging Volume &amp; Translation</div>
            <div className="font-mono text-lg font-bold">
              {mcAnalytics?.totalMessagesSent ?? 318} messages sent
            </div>
            <div className="text-[11px] text-slate-500">
              {mcAnalytics?.totalTranslations ?? 64} Gemini translations ·{' '}
              {mcAnalytics?.offAppPaymentWarningsCount ?? 3} off-app payment warnings blocked
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-4 space-y-2">
            <div className="font-bold text-sm text-[#EA580C]">Pay-in-Chat Conversion &amp; Revenue</div>
            <div className="font-mono text-lg font-bold">
              ${(mcAnalytics?.payInChatRevenueUsd ?? 4865).toLocaleString()} USD
            </div>
            <div className="text-[11px] text-slate-500">
              {mcAnalytics?.payInChatQuotesPaid ?? 21} paid of {mcAnalytics?.payInChatQuotesSent ?? 29} quotes (
              {Math.round(
                ((mcAnalytics?.payInChatQuotesPaid ?? 21) /
                  Math.max(1, mcAnalytics?.payInChatQuotesSent ?? 29)) *
                  100
              )}
              % conversion)
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-4 space-y-2">
            <div className="font-bold text-sm text-indigo-500 flex items-center gap-1">
              <Lock className="w-3.5 h-3.5" />
              <span>Travel Vault Aggregate Totals ONLY</span>
            </div>
            <div className="font-mono text-lg font-bold">
              {mcAnalytics?.vaultTotalDocsAggregate ?? 42} docs ·{' '}
              {(((mcAnalytics?.vaultTotalEncryptedBytesAggregate ?? 14820400) / (1024 * 1024))).toFixed(1)} MB
            </div>
            <div className="text-[11px] text-slate-500">
              {mcAnalytics?.vaultShareGrantsIssued ?? 14} timed chat share grants · Zero owner access to user Vault contents
            </div>
          </div>
        </div>
      )}

      {tab === 'disputes' && <DisputesCenterPanel isAdmin />}

      {tab === 'hazards' && (
        <div className="space-y-2.5 text-xs">
          {hazards.length === 0 ? (
            <p className="text-slate-500">No traveler hazard reports pending moderation.</p>
          ) : (
            hazards.map((h) => (
              <div
                key={h.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="font-bold">
                    {h.title} · <span className="uppercase text-[#EA580C]">{h.severity}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {h.areaName} · Reported by {h.reporterName} · Status: {h.status}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 mt-1">{h.description}</p>
                </div>
                {h.status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleModerateHazard(h.id, 'verified')}
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Verify &amp; Publish
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleModerateHazard(h.id, 'dismissed')}
                      className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'inbox' && (
        <div className="space-y-2.5 text-xs">
          {inbox.length === 0 ? (
            <p className="text-slate-500">No Wedding, Corporate, or ID Discount verification requests yet.</p>
          ) : (
            inbox.map((req) => (
              <div
                key={req.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="font-bold">
                    [{req.kind.replace(/_/g, ' ').toUpperCase()}] {req.organizationOrEvent}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {req.requesterName} ({req.requesterEmail}) · {req.headcountOrTier} · Budget ${req.budgetUsd} · Status: {req.status}
                  </div>
                  <p className="mt-1">{req.notes}</p>
                </div>
                {req.status === 'pending' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleInboxStatus(req.id, 'approved')}
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleInboxStatus(req.id, 'quoted')}
                      className="px-3 py-1 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
                    >
                      Send Quote
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleInboxStatus(req.id, 'declined')}
                      className="px-3 py-1 rounded-lg border border-rose-300 text-rose-600 font-semibold cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'creators_fund' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="space-y-2.5">
            <div className="font-bold text-sm flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#EA580C]" />
              <span>Creator Commissions &amp; Payouts</span>
            </div>
            {creatorPayouts.map((cp) => (
              <div
                key={cp.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="font-bold">{cp.creatorName}</div>
                  <div className="text-[11px] text-slate-500">
                    {cp.bookingTitle} · {cp.sharePct}% = ${cp.payoutUsd.toFixed(2)} ({cp.status})
                  </div>
                </div>
                {cp.status === 'pending' && (
                  <button
                    type="button"
                    onClick={() => void handlePayCreator(cp.id)}
                    className="px-3 py-1 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
                  >
                    Mark Paid
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-2.5">
            <div className="font-bold text-sm flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#0D9488]" />
                Community Fund Pool: ${fundPoolUsd.toFixed(2)}
              </span>
            </div>
            {fundProjects.map((fp) => (
              <div
                key={fp.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3 flex items-center justify-between gap-2"
              >
                <div>
                  <div className="font-bold">{fp.title}</div>
                  <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Allocated ${fp.allocatedUsd.toFixed(2)} / Goal ${fp.goalUsd}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleAllocateFund(fp.id)}
                  className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                >
                  Allocate $25
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'usage_charts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-4 space-y-3">
            <div className="font-bold text-sm flex items-center gap-1.5">
              <Briefcase className="w-4 h-4 text-[#0D9488]" />
              <span>Anonymized Feature Engagement Volume</span>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={featureUsageChartData}>
                  <XAxis dataKey="feature" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0D9488" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-4 space-y-3">
            <div className="font-bold text-sm">Anonymized Family Accounts Overview</div>
            <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
              <div className="p-3 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">Active Family Circles</div>
                <div className="text-lg font-bold text-[#0D9488]">18</div>
              </div>
              <div className="p-3 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">Avg Family Pool</div>
                <div className="text-lg font-bold text-[#0D9488]">$1,420</div>
              </div>
              <div className="p-3 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">Goals Reached</div>
                <div className="text-lg font-bold text-[#EA580C]">11 (61%)</div>
              </div>
              <div className="p-3 rounded-lg bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] text-slate-500">Avg Impact Score</div>
                <div className="text-lg font-bold text-emerald-600">94 / 100</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
