import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BatteryCharging,
  CalendarPlus,
  CheckCircle2,
  Copy,
  Crown,
  HeartHandshake,
  ImagePlus,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  PhoneCall,
  PiggyBank,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../../data/globalData';
import type {
  BookingCategory,
  CommissionCategoryKey,
  FamilyMemberRecord,
  FamilyMemberRole,
  PaymentMethodType,
  SubscriptionTier,
} from '../../types';
import { loadPlatformConfig } from '../platformSettings/dynamicRatesConfig';
import { calculateBookingSplit } from '../../config/commissionConfig';
import {
  FAMILY_CONTRIBUTION_RULES_PLAIN,
  loadFamilyGroupState,
  saveFamilyGroupState,
  type FamilyGroupState,
} from './familyTypesAndData';

interface FamilyHubViewProps {
  userId: string;
  userName: string;
  selectedCityId: string;
  personalWalletUsd: number;
  subscriptionTier: SubscriptionTier;
  onStartFamilyCall?: () => void;
  onOpenSos?: () => void;
  onDebitPersonalWallet?: (amountUsd: number, note: string) => Promise<boolean>;
  onCreditPersonalWallet?: (amountUsd: number, note: string) => Promise<void>;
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

type FamilySectionTab = 'wallet' | 'members' | 'map' | 'planner' | 'album';

export function FamilyHubView({
  userId,
  userName,
  selectedCityId,
  personalWalletUsd,
  subscriptionTier,
  onStartFamilyCall,
  onOpenSos,
  onDebitPersonalWallet,
  onCreditPersonalWallet,
  onConfirmBooking,
}: FamilyHubViewProps) {
  const [family, setFamily] = useState<FamilyGroupState>(() =>
    loadFamilyGroupState(userId, userName, selectedCityId)
  );
  const [subTab, setSubTab] = useState<FamilySectionTab>('wallet');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);

  // Forms
  const [depositUsd, setDepositUsd] = useState('50');
  const [withdrawUsd, setWithdrawUsd] = useState('100');
  const [goalTitleInput, setGoalTitleInput] = useState(family.goalTitle);
  const [goalTargetInput, setGoalTargetInput] = useState(String(family.goalTargetUsd));

  // Add Member / Child
  const [inviteName, setInviteName] = useState('');
  const [inviteHandle, setInviteHandle] = useState('');
  const [inviteRole, setInviteRole] = useState<FamilyMemberRole>('adult');
  const [childParentalConsent, setChildParentalConsent] = useState(false);

  // Head Approval PIN challenge
  const [pinChallengeTxId, setPinChallengeTxId] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');

  // Chat & Plan & Album
  const [chatText, setChatText] = useState('');
  const [newPlanTitle, setNewPlanTitle] = useState('');
  const [newPlanCost, setNewPlanCost] = useState('120');
  const [newPhotoCaption, setNewPhotoCaption] = useState('');

  const platformConfig = loadPlatformConfig();
  const maxMembersForPlan =
    subscriptionTier === 'vip' ? 10 : subscriptionTier === 'plus' ? 6 : 3;

  useEffect(() => {
    saveFamilyGroupState(userId, family);
  }, [userId, family]);

  const currentMember = useMemo(
    () => family.members.find((m) => m.id === userId) || family.members[0],
    [family.members, userId]
  );
  const isHead = currentMember?.role === 'head';
  const currentCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const goalPct = Math.min(
    100,
    Math.round(
      (family.sharedWalletBalanceUsd / Math.max(1, family.goalTargetUsd)) * 100
    )
  );

  const handleAcceptRulesAndDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family.acceptedWalletRules) {
      setShowRulesModal(true);
      return;
    }
    const amt = Number(depositUsd);
    if (!Number.isFinite(amt) || amt <= 0) return;
    if (amt > personalWalletUsd) {
      setFeedback('Not enough funds in your personal Navia Wallet for this contribution.');
      return;
    }
    if (onDebitPersonalWallet) {
      const ok = await onDebitPersonalWallet(amt, `Contribution to ${family.groupName}`);
      if (!ok) {
        setFeedback('Could not move funds from your personal wallet.');
        return;
      }
    }
    const nextBalance = Number((family.sharedWalletBalanceUsd + amt).toFixed(2));
    const goalReached = nextBalance >= family.goalTargetUsd && family.sharedWalletBalanceUsd < family.goalTargetUsd;

    setFamily((prev) => ({
      ...prev,
      sharedWalletBalanceUsd: nextBalance,
      familyPoints: prev.familyPoints + Math.round(amt),
      transactions: [
        {
          id: `ftx-${Date.now()}`,
          kind: 'deposit',
          actorId: userId,
          actorName: currentMember?.name || userName,
          description: `Voluntary deposit (${amt >= 100 ? 'Goal booster' : 'Savings top-up'})`,
          amountUsd: amt,
          status: 'completed',
          createdAtMs: Date.now(),
        },
        ...prev.transactions,
      ],
    }));
    setFeedback(
      goalReached
        ? `Added $${amt.toFixed(2)} — Family Savings Goal "${family.goalTitle}" reached 100%!`
        : `Added $${amt.toFixed(2)} from your personal wallet into ${family.groupName}.`
    );
  };

  const handleRequestWithdrawal = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(withdrawUsd);
    if (!Number.isFinite(amt) || amt <= 0) return;
    if (amt > family.sharedWalletBalanceUsd) {
      setFeedback('Withdrawal exceeds available Family Wallet balance.');
      return;
    }
    const isLarge = amt >= 250;
    const unlockMs = Date.now() + platformConfig.familyExternalWithdrawalCoolingHours * 3600 * 1000;
    setFamily((prev) => ({
      ...prev,
      transactions: [
        {
          id: `ftx-${Date.now()}`,
          kind: 'withdrawal_request',
          actorId: userId,
          actorName: currentMember?.name || userName,
          description: isLarge
            ? `Large external withdrawal ($${amt}) — ${platformConfig.familyExternalWithdrawalCoolingHours}h adult cooling-off notice active`
            : `Withdrawal to personal wallet ($${amt})`,
          amountUsd: amt,
          status: isLarge ? 'cooling_off' : 'pending_approval',
          createdAtMs: Date.now(),
          coolingOffUnlockMs: isLarge ? unlockMs : undefined,
        },
        ...prev.transactions,
      ],
    }));
    setFeedback(
      isLarge
        ? `Large withdrawal flagged with a ${platformConfig.familyExternalWithdrawalCoolingHours}h cooling-off alert sent to all adult members.`
        : 'Withdrawal queued for Family Head PIN/biometric verification.'
    );
  };

  const handleApproveTransaction = async (txId: string, decision: 'approve' | 'reject') => {
    if (!isHead) {
      setFeedback('Only the Family Head can approve or reject Family Wallet disbursements.');
      return;
    }
    if (decision === 'approve' && pinChallengeTxId !== txId) {
      setPinChallengeTxId(txId);
      setPinInput('');
      return;
    }
    if (decision === 'approve' && pinInput.trim().length < 4) {
      setFeedback('Enter your 4+ digit Family Head PIN (or security code) to confirm.');
      return;
    }

    const targetTx = family.transactions.find((t) => t.id === txId);
    if (!targetTx) return;

    if (decision === 'approve' && targetTx.kind === 'withdrawal_request' && onCreditPersonalWallet) {
      await onCreditPersonalWallet(targetTx.amountUsd, `Family Wallet payout: ${targetTx.description}`);
    }

    setFamily((prev) => ({
      ...prev,
      sharedWalletBalanceUsd:
        decision === 'approve'
          ? Math.max(0, Number((prev.sharedWalletBalanceUsd - targetTx.amountUsd).toFixed(2)))
          : prev.sharedWalletBalanceUsd,
      transactions: prev.transactions.map((t) =>
        t.id === txId
          ? {
              ...t,
              status: decision === 'approve' ? 'completed' : 'rejected',
              description:
                decision === 'approve'
                  ? `${t.description} · Approved by Head`
                  : `${t.description} · Declined by Head`,
            }
          : t
      ),
    }));
    setPinChallengeTxId(null);
    setPinInput('');
    setFeedback(
      decision === 'approve'
        ? `Approved $${targetTx.amountUsd.toFixed(2)} with Head PIN verification.`
        : 'Transaction declined.'
    );
  };

  const handleInviteMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim()) return;
    if (family.members.length >= maxMembersForPlan) {
      setFeedback(
        `Your current plan allows up to ${maxMembersForPlan} Family members. Upgrade to Explorer (6) or Premium (10) in Passes.`
      );
      return;
    }
    if (inviteRole === 'child' && !childParentalConsent) {
      setFeedback('Adult parental consent checkbox is required before creating a Child account.');
      return;
    }

    const newMember: FamilyMemberRecord = {
      id: `fam-${Date.now()}`,
      name: inviteName.trim(),
      username: inviteHandle.trim() || `@${inviteName.trim().toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      phone: inviteRole === 'child' ? 'Supervised Child Account' : '+254 700 000 000',
      role: inviteRole,
      dailySpendLimitUsd: inviteRole === 'child' ? 30 : 200,
      shareLocation: inviteRole === 'child',
      adultLockedLocation: inviteRole === 'child',
      lastCoords: currentCity.center,
      batteryPct: 95,
      lastLocationUpdateMs: Date.now(),
    };
    setFamily((prev) => ({
      ...prev,
      members: [...prev.members, newMember],
    }));
    setInviteName('');
    setInviteHandle('');
    setChildParentalConsent(false);
    setFeedback(`Added ${newMember.name} (${newMember.role}) to ${family.groupName}.`);
  };

  const handleTransferHeadRole = (targetId: string) => {
    if (!isHead || targetId === userId) return;
    const target = family.members.find((m) => m.id === targetId);
    if (!target || target.role === 'child') {
      setFeedback('Family Head role can only be transferred to an Adult member.');
      return;
    }
    setFamily((prev) => ({
      ...prev,
      pendingHeadTransferTargetId: targetId,
    }));
    setFeedback(`Head transfer invitation sent to ${target.name}. They must confirm acceptance below.`);
  };

  const handleConfirmHeadTransfer = () => {
    if (!family.pendingHeadTransferTargetId) return;
    const targetId = family.pendingHeadTransferTargetId;
    setFamily((prev) => ({
      ...prev,
      pendingHeadTransferTargetId: null,
      members: prev.members.map((m) => {
        if (m.id === targetId) return { ...m, role: 'head' };
        if (m.role === 'head') return { ...m, role: 'adult' };
        return m;
      }),
    }));
    setFeedback('Family Head stewardship transferred with mutual confirmation.');
  };

  const handleToggleMemberLocation = (memberId: string) => {
    const target = family.members.find((m) => m.id === memberId);
    if (!target) return;
    if (target.role === 'child' && currentMember?.role === 'child') {
      setFeedback('Child location settings are managed exclusively by an adult.');
      return;
    }
    setFamily((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === memberId
          ? {
              ...m,
              shareLocation: !m.shareLocation,
              lastCoords: currentCity.center,
              lastLocationUpdateMs: Date.now(),
            }
          : m
      ),
    }));
  };

  const handleImSafeCheckIn = () => {
    setFamily((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === userId ? { ...m, safeCheckInAtMs: Date.now() } : m
      ),
      chatMessages: [
        ...prev.chatMessages,
        {
          id: `fchat-${Date.now()}`,
          senderId: userId,
          senderName: currentMember?.name || userName,
          text: `Checked in safely in ${currentCity.city} at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
          createdAtMs: Date.now(),
        },
      ],
    }));
    setFeedback('Safety check-in sent to your Family Circle.');
  };

  const handleFamilySosBroadcast = () => {
    setFamily((prev) => ({
      ...prev,
      chatMessages: [
        ...prev.chatMessages,
        {
          id: `fchat-sos-${Date.now()}`,
          senderId: userId,
          senderName: currentMember?.name || userName,
          text: `EMERGENCY FAMILY SOS in ${currentCity.city}! Please call or check location immediately.`,
          createdAtMs: Date.now(),
          isSos: true,
        },
      ],
    }));
    onOpenSos?.();
  };

  const handleBookFamilyPlan = async (planId: string, splitMode: 'whole' | 'split') => {
    const plan = family.sharedPlans.find((p) => p.id === planId);
    if (!plan || !onConfirmBooking) return;
    const perMemberUsd = Number((plan.estimatedUsd / Math.max(1, family.members.length)).toFixed(2));
    const chargeUsd = splitMode === 'whole' ? plan.estimatedUsd : perMemberUsd;
    if (splitMode === 'whole' && family.sharedWalletBalanceUsd < chargeUsd) {
      setFeedback('Family Wallet balance too low — deposit or use Split by Member.');
      return;
    }

    const split = calculateBookingSplit({
      grossAmountUsd: chargeUsd,
      bookingCategory: 'tour',
      partnerId: `family-${plan.id}`,
    });

    await onConfirmBooking({
      category: 'travel_pass',
      itemTitle: `${plan.title} (${splitMode === 'whole' ? 'Family Whole Pay' : 'Member Share'})`,
      placeName: `${family.groupName} Trip`,
      city: currentCity.city,
      country: currentCity.country,
      placePhone: currentCity.emergency.touristPolice,
      amountUsd: chargeUsd,
      commissionUsd: split.appCommissionUsd,
      partnerShareUsd: split.partnerShareUsd,
      commissionRatePct: split.commissionRatePct,
      commissionCategory: split.commissionCategory,
      partnerId: `family-${plan.id}`,
      checkInDate: plan.dateIso,
      paymentMethod: personalWalletUsd >= chargeUsd ? 'wallet' : 'card_mpesa',
    });

    setFamily((prev) => ({
      ...prev,
      sharedWalletBalanceUsd:
        splitMode === 'whole'
          ? Math.max(0, Number((prev.sharedWalletBalanceUsd - chargeUsd).toFixed(2)))
          : prev.sharedWalletBalanceUsd,
      familyPoints: prev.familyPoints + Math.round(chargeUsd * 2),
      sharedPlans: prev.sharedPlans.map((p) =>
        p.id === planId ? { ...p, booked: true } : p
      ),
      transactions: [
        {
          id: `ftx-${Date.now()}`,
          kind: splitMode === 'whole' ? 'booking_spend' : 'split_spend',
          actorId: userId,
          actorName: currentMember?.name || userName,
          description: `${plan.title} (${splitMode === 'whole' ? 'Paid by Family Pool' : `Split $${perMemberUsd}/member`})`,
          amountUsd: chargeUsd,
          status: 'completed',
          createdAtMs: Date.now(),
        },
        ...prev.transactions,
      ],
    }));
    setFeedback(`Booked "${plan.title}" (${splitMode === 'whole' ? 'Family Wallet' : 'Split Member Share'})!`);
  };

  const sharingOn = family.members.some((m) => m.shareLocation);

  return (
    <div className="space-y-6">
      {/* Family Header */}
      <div className="rounded-2xl bg-[#0B1D3A] text-white p-6 border border-teal-500/30 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-300">
              <HeartHandshake className="w-4 h-4" />
              <span>Navia Family Circle · {family.members.length}/{maxMembersForPlan} members</span>
            </div>
            <h1 className="font-display text-2xl font-bold">{family.groupName}</h1>
            <p className="text-xs text-slate-300 max-w-2xl">
              Bind personal accounts into one shared savings circle &amp; safety map. Personal wallets remain untouched; one Family Head oversees pooled approvals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleImSafeCheckIn}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>I&apos;m Safe Check-in</span>
            </button>
            {onStartFamilyCall && (
              <button
                type="button"
                onClick={onStartFamilyCall}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-teal-600 text-white text-xs font-bold cursor-pointer"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Family Group Call</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleFamilySosBroadcast}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Family SOS</span>
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-xl bg-white/10 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-300">Shared Family Pool</div>
            <div className="font-mono text-lg font-bold text-teal-300 tabular-nums">
              ${family.sharedWalletBalanceUsd.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-300">Your Personal Wallet</div>
            <div className="font-mono text-lg font-bold text-white tabular-nums">
              ${personalWalletUsd.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-300">Goal Progress</div>
            <div className="font-mono text-lg font-bold text-amber-300 tabular-nums">
              {goalPct}% (${family.goalTargetUsd})
            </div>
          </div>
          <div className="rounded-xl bg-white/10 px-3.5 py-2.5">
            <div className="text-[11px] text-slate-300">Combined Navia Points</div>
            <div className="font-mono text-lg font-bold text-white tabular-nums">
              {family.familyPoints.toLocaleString()} pts
            </div>
          </div>
        </div>

        {/* Visible Location Sharing Notice */}
        {sharingOn && (
          <div className="rounded-xl bg-teal-900/50 border border-teal-400/40 px-3.5 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              Family Live Map is visible to circle members for opted-in adults and adult-supervised children.
            </span>
            <button
              type="button"
              onClick={() => setSubTab('map')}
              className="font-bold underline cursor-pointer"
            >
              Manage Location Controls
            </button>
          </div>
        )}
      </div>

      {/* Plain-language rules banner if not yet accepted */}
      {!family.acceptedWalletRules && (
        <div className="rounded-2xl border border-amber-400/60 bg-amber-50 dark:bg-amber-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-amber-900 dark:text-amber-100 space-y-1 max-w-2xl">
            <div className="font-bold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-300" />
              <span>Review &amp; Accept Plain-Language Family Wallet Contribution Rules</span>
            </div>
            <p>
              Before adding money or spending from the pooled wallet, confirm you understand how personal wallets stay separate and how contributions are returned if you leave.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowRulesModal(true)}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"
          >
            Read &amp; Agree Rules
          </button>
        </div>
      )}

      {feedback && (
        <div className="rounded-xl border border-teal-400/40 bg-teal-50 dark:bg-teal-950/35 px-4 py-2.5 text-xs text-teal-900 dark:text-teal-100 flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="font-bold underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'wallet', label: 'Family Wallet & Approvals', icon: PiggyBank },
            { id: 'members', label: 'Members, Roles & Invites', icon: Users },
            { id: 'map', label: 'Family Map & Chat', icon: MapPin },
            { id: 'planner', label: 'Shared Trip Planner', icon: CalendarPlus },
            { id: 'album', label: 'Shared Photo Album', icon: ImagePlus },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                active
                  ? 'bg-[#0B1D3A] dark:bg-[#0D9488] text-white border-[#0B1D3A] dark:border-[#0D9488]'
                  : 'bg-white dark:bg-[#0B1D3A] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: SHARED FAMILY WALLET & APPROVALS */}
      {subTab === 'wallet' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 space-y-4">
            {/* Goal Progress Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#EA580C]" />
                  <span>Family Savings Goal</span>
                </h2>
                <span className="font-mono text-xs font-bold text-[#0D9488] tabular-nums">
                  {goalPct}%
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {family.goalTitle}
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-[#0D9488] transition-all"
                  style={{ width: `${goalPct}%` }}
                />
              </div>
              {isHead && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <input
                    type="text"
                    value={goalTitleInput}
                    onChange={(e) => setGoalTitleInput(e.target.value)}
                    className="col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
                  />
                  <div className="flex gap-1">
                    <input
                      type="number"
                      min={100}
                      value={goalTargetInput}
                      onChange={(e) => setGoalTargetInput(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setFamily((prev) => ({
                          ...prev,
                          goalTitle: goalTitleInput.trim() || prev.goalTitle,
                          goalTargetUsd: Math.max(100, Number(goalTargetInput) || prev.goalTargetUsd),
                        }));
                        setFeedback('Updated Family Savings Goal.');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}
              <label className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs cursor-pointer">
                <span className="text-slate-600 dark:text-slate-300">
                  Auto round-up bookings into Family Savings
                </span>
                <input
                  type="checkbox"
                  checked={family.roundUpBookings}
                  onChange={() =>
                    setFamily((prev) => ({ ...prev, roundUpBookings: !prev.roundUpBookings }))
                  }
                />
              </label>
            </div>

            {/* Deposit Form */}
            <form
              onSubmit={(e) => void handleAcceptRulesAndDeposit(e)}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3"
            >
              <div className="text-sm font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                <Wallet className="w-4 h-4 text-[#0D9488]" />
                <span>Contribute from Personal Wallet</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={depositUsd}
                  onChange={(e) => setDepositUsd(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-sm font-mono tabular-nums"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
                >
                  Deposit USD
                </button>
              </div>
            </form>

            {/* Guarded Withdrawal Form */}
            <form
              onSubmit={handleRequestWithdrawal}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-2.5"
            >
              <div className="text-sm font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-[#EA580C]" />
                <span>Guarded Withdrawal Request</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Requires Family Head PIN confirmation. Withdrawals &ge; $250 trigger a {platformConfig.familyExternalWithdrawalCoolingHours}h cooling-off alert to all adults.
              </p>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  value={withdrawUsd}
                  onChange={(e) => setWithdrawUsd(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-sm font-mono tabular-nums"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  Request Payout
                </button>
              </div>
            </form>
          </div>

          {/* Ledger & Pending Approvals */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white">
                Transparent Family Wallet Ledger ({family.transactions.length})
              </h2>
              <span className="text-[11px] text-slate-500">
                Head Daily Cap: ${platformConfig.familyWalletDailySpendCapUsd}
              </span>
            </div>

            <div className="space-y-2.5">
              {family.transactions.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3.5 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#0B1D3A] dark:text-white">
                        {tx.description}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        By {tx.actorName} · {new Date(tx.createdAtMs).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="text-right">
                      <div
                        className={`font-mono font-bold tabular-nums ${
                          tx.kind === 'deposit' || tx.kind === 'roundup'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#EA580C]'
                        }`}
                      >
                        {tx.kind === 'deposit' || tx.kind === 'roundup' ? '+' : '-'}$
                        {tx.amountUsd.toFixed(2)}
                      </div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        {tx.status.replace('_', ' ')}
                      </span>
                    </div>
                  </div>

                  {(tx.status === 'pending_approval' || tx.status === 'cooling_off') && isHead && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                      {pinChallengeTxId === tx.id ? (
                        <div className="flex flex-wrap items-center gap-2 w-full">
                          <input
                            type="password"
                            value={pinInput}
                            onChange={(e) => setPinInput(e.target.value)}
                            placeholder="Enter 4-digit Head PIN"
                            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-xs font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => void handleApproveTransaction(tx.id, 'approve')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                          >
                            Confirm PIN &amp; Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => setPinChallengeTxId(null)}
                            className="px-2 py-1.5 text-slate-500 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleApproveTransaction(tx.id, 'approve')}
                            className="px-3 py-1 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
                          >
                            Approve (Head PIN)
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleApproveTransaction(tx.id, 'reject')}
                            className="px-3 py-1 rounded-lg border border-rose-300 text-rose-600 font-semibold cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MEMBERS, ROLES & INVITES */}
      {subTab === 'members' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            {family.pendingHeadTransferTargetId && (
              <div className="rounded-xl border border-amber-400/60 bg-amber-50 dark:bg-amber-950/35 p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <span>
                  Pending Family Head transfer to{' '}
                  <strong>
                    {family.members.find((m) => m.id === family.pendingHeadTransferTargetId)?.name}
                  </strong>
                  . Confirm acceptance to switch stewardship.
                </span>
                <button
                  type="button"
                  onClick={handleConfirmHeadTransfer}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold cursor-pointer"
                >
                  Accept Head Role
                </button>
              </div>
            )}

            {family.members.map((m) => (
              <div
                key={m.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-[#0B1D3A] dark:text-white">
                      {m.name}
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                      {m.role === 'head' && <Crown className="w-3 h-3 inline mr-1 text-amber-500" />}
                      {m.role}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {m.username} · {m.phone}
                  </div>
                  {m.role === 'child' && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-300">
                      Parental controls active: no public posting, no open stranger calls, daily cap ${m.dailySpendLimitUsd}.
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {isHead && m.role !== 'head' && (
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] text-slate-500">Daily Limit $</span>
                      <input
                        type="number"
                        min={5}
                        max={platformConfig.familyWalletDailySpendCapUsd}
                        value={m.dailySpendLimitUsd}
                        onChange={(e) => {
                          const val = Math.max(5, Number(e.target.value) || 25);
                          setFamily((prev) => ({
                            ...prev,
                            members: prev.members.map((item) =>
                              item.id === m.id ? { ...item, dailySpendLimitUsd: val } : item
                            ),
                          }));
                        }}
                        className="w-16 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] font-mono tabular-nums"
                      />
                    </div>
                  )}
                  {isHead && m.role === 'adult' && (
                    <button
                      type="button"
                      onClick={() => handleTransferHeadRole(m.id)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      Transfer Head
                    </button>
                  )}
                  {m.id !== userId && isHead && (
                    <button
                      type="button"
                      onClick={() =>
                        setFamily((prev) => ({
                          ...prev,
                          members: prev.members.filter((item) => item.id !== m.id),
                        }))
                      }
                      className="px-2.5 py-1 rounded-lg border border-rose-300 text-rose-600 text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Invite & Create Child Form */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
              <div className="text-sm font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                <UserPlus className="w-4 h-4 text-[#0D9488]" />
                <span>Add Family Member or Child Account</span>
              </div>
              <form onSubmit={handleInviteMember} className="space-y-2.5 text-xs">
                <input
                  type="text"
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                />
                <input
                  type="text"
                  value={inviteHandle}
                  onChange={(e) => setInviteHandle(e.target.value)}
                  placeholder="Username or phone (e.g. @alex or +254...)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as FamilyMemberRole)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                >
                  <option value="adult">Adult Member</option>
                  <option value="child">Child Account (Parental Controls)</option>
                </select>
                {inviteRole === 'child' && (
                  <label className="flex items-start gap-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 p-2.5 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={childParentalConsent}
                      onChange={(e) => setChildParentalConsent(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      I confirm I am the parent/legal guardian consenting to create this supervised child profile with restricted public posting and adult-locked safety settings.
                    </span>
                  </label>
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white font-bold cursor-pointer"
                >
                  Send Invite / Create Profile
                </button>
              </form>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="font-semibold text-slate-600 dark:text-slate-300">
                  Invite Link ({family.inviteCode})
                </div>
                <div className="flex gap-2">
                  <input
                    readOnly
                    value={family.inviteLink}
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-[11px] font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(family.inviteLink);
                      setFeedback('Copied Family invite link.');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0B1D3A] dark:bg-slate-800 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FAMILY MAP & CHAT */}
      {subTab === 'map' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
            <h2 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#0D9488]" />
              <span>Opt-in Family Safety Map &amp; Battery Status</span>
            </h2>
            <div className="space-y-2.5">
              {family.members.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#0B1D3A] dark:text-white">{m.name}</div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <BatteryCharging className="w-3.5 h-3.5 text-emerald-500" />
                        {m.batteryPct}%
                      </span>
                      <span>·</span>
                      <span>
                        {m.shareLocation && m.lastCoords
                          ? `Sharing (${m.lastCoords.lat.toFixed(3)}, ${m.lastCoords.lng.toFixed(3)})`
                          : 'Location hidden (private)'}
                      </span>
                    </div>
                    {m.safeCheckInAtMs && (
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                        Safe check-in {Math.max(1, Math.round((Date.now() - m.safeCheckInAtMs) / 60000))}m ago
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleMemberLocation(m.id)}
                    className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                      m.shareLocation
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {m.shareLocation ? 'Sharing ON' : 'Sharing OFF'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 flex flex-col justify-between gap-3">
            <div className="space-y-3">
              <h2 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                <MessageCircle className="w-4 h-4 text-[#0D9488]" />
                <span>Private Family Chat</span>
              </h2>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {family.chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`rounded-xl p-3 text-xs ${
                      msg.isSos
                        ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-400 text-rose-900 dark:text-rose-100'
                        : 'bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span>{msg.senderName}</span>
                      <span className="text-slate-400 font-normal">
                        {new Date(msg.createdAtMs).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="mt-1">{msg.text}</p>
                  </div>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!chatText.trim()) return;
                setFamily((prev) => ({
                  ...prev,
                  chatMessages: [
                    ...prev.chatMessages,
                    {
                      id: `fchat-${Date.now()}`,
                      senderId: userId,
                      senderName: currentMember?.name || userName,
                      text: chatText.trim(),
                      createdAtMs: Date.now(),
                    },
                  ],
                }));
                setChatText('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Message your Family Circle..."
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: SHARED PLANNER */}
      {subTab === 'planner' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newPlanTitle.trim()) return;
              setFamily((prev) => ({
                ...prev,
                sharedPlans: [
                  {
                    id: `fplan-${Date.now()}`,
                    title: newPlanTitle.trim(),
                    cityId: selectedCityId,
                    dateIso: new Date(Date.now() + 86400000 * 5).toISOString().slice(0, 10),
                    addedBy: currentMember?.name || userName,
                    estimatedUsd: Math.max(20, Number(newPlanCost) || 100),
                    votedBy: [userId],
                    booked: false,
                  },
                  ...prev.sharedPlans,
                ],
              }));
              setNewPlanTitle('');
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={newPlanTitle}
              onChange={(e) => setNewPlanTitle(e.target.value)}
              placeholder={`Add family activity in ${currentCity.city}...`}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
            />
            <input
              type="number"
              min={10}
              value={newPlanCost}
              onChange={(e) => setNewPlanCost(e.target.value)}
              className="w-28 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs font-mono"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Plan</span>
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {family.sharedPlans.map((plan) => (
              <div
                key={plan.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-[#0B1D3A] dark:text-white">
                      {plan.title}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Added by {plan.addedBy} · {plan.dateIso} · {plan.votedBy.length} votes
                    </div>
                  </div>
                  <span className="font-mono font-bold text-[#0D9488] tabular-nums">
                    ${plan.estimatedUsd}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFamily((prev) => ({
                        ...prev,
                        sharedPlans: prev.sharedPlans.map((p) =>
                          p.id === plan.id && !p.votedBy.includes(userId)
                            ? { ...p, votedBy: [...p.votedBy, userId] }
                            : p
                        ),
                      }))
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                  >
                    Vote +1
                  </button>
                  {!plan.booked ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleBookFamilyPlan(plan.id, 'whole')}
                        className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
                      >
                        Pay Whole (${plan.estimatedUsd})
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBookFamilyPlan(plan.id, 'split')}
                        className="px-3 py-1.5 rounded-lg bg-[#EA580C] text-white font-bold cursor-pointer"
                      >
                        Pay My Split (${(plan.estimatedUsd / Math.max(1, family.members.length)).toFixed(0)})
                      </button>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Confirmed in Trips
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: SHARED PHOTO ALBUM */}
      {subTab === 'album' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newPhotoCaption.trim()) return;
              setFamily((prev) => ({
                ...prev,
                photoAlbum: [
                  {
                    id: `fpic-${Date.now()}`,
                    caption: newPhotoCaption.trim(),
                    city: currentCity.city,
                    authorName: currentMember?.name || userName,
                    imageUrl:
                      'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=800&q=75',
                    createdAtMs: Date.now(),
                  },
                  ...prev.photoAlbum,
                ],
              }));
              setNewPhotoCaption('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newPhotoCaption}
              onChange={(e) => setNewPhotoCaption(e.target.value)}
              placeholder={`Add family memory caption in ${currentCity.city}...`}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
            >
              Add Moment
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {family.photoAlbum.map((pic) => (
              <div
                key={pic.id}
                className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021]"
              >
                <img src={pic.imageUrl} alt={pic.caption} className="w-full h-40 object-cover" />
                <div className="p-3 text-xs">
                  <div className="font-bold text-[#0B1D3A] dark:text-white">{pic.caption}</div>
                  <div className="text-[11px] text-slate-500">
                    {pic.authorName} · {pic.city}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Rules Consent Modal */}
      {showRulesModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="w-5 h-5" />
              <h2 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
                Family Wallet Contribution &amp; Exit Rules
              </h2>
            </div>
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              {FAMILY_CONTRIBUTION_RULES_PLAIN.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  setFamily((prev) => ({ ...prev, acceptedWalletRules: true }));
                  setShowRulesModal(false);
                  setFeedback('Family Wallet contribution & exit rules accepted.');
                }}
                className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
              >
                I Agree &amp; Enable Wallet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
