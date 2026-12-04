import { useEffect, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Gift,
  Luggage,
  Plane,
  Smartphone,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import { formatCurrencyAmount } from '../utils/localization';

interface NaviaRewardsReferralWidgetProps {
  currentUserUid: string;
  currentUserName: string;
  rewardsPoints: number;
  walletBalanceUsd: number;
  referralCode?: string;
  referredByCode?: string;
  referralCreditsUsd?: number;
  subscriptionTier?: 'free' | 'plus' | 'vip';
  bookingsCount?: number;
  initialInviteCode?: string | null;
  onRedeemPointsToWallet?: (points: number, usdValue: number) => Promise<void>;
  onRedeemVipConcierge?: (pointsCost: number, days: number) => Promise<void>;
  onClaimReferralCode?: (friendCode: string) => Promise<void>;
  onAwardBonusPoints?: (points: number, reason: string) => Promise<void>;
  compact?: boolean;
}

const VIP_CONCIERGE_POINTS_COST = 500;
const VIP_CONCIERGE_DAYS = 7;

export function NaviaRewardsReferralWidget({
  currentUserUid,
  currentUserName,
  rewardsPoints,
  walletBalanceUsd,
  referralCode,
  referredByCode,
  referralCreditsUsd = 0,
  subscriptionTier = 'free',
  bookingsCount = 0,
  initialInviteCode = null,
  onRedeemPointsToWallet,
  onRedeemVipConcierge,
  onClaimReferralCode,
  onAwardBonusPoints,
  compact = false,
}: NaviaRewardsReferralWidgetProps) {
  const { userCurrency, fxRates } = useGlobalPreferences();

  const effectiveReferralCode =
    referralCode?.trim() || `NAVIA-${(currentUserUid || 'guest').slice(0, 6).toUpperCase()}`;
  const referralLink = `${
    typeof window !== 'undefined' ? window.location.origin : 'https://naviaglobal.app'
  }/?invite=${encodeURIComponent(effectiveReferralCode)}`;

  const [copied, setCopied] = useState(false);
  const [redeemingWallet, setRedeemingWallet] = useState(false);
  const [redeemingVip, setRedeemingVip] = useState(false);
  const [claimingCode, setClaimingCode] = useState(false);
  const [simulatingRef, setSimulatingRef] = useState(false);
  const [friendCodeInput, setFriendCodeInput] = useState(initialInviteCode || '');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialInviteCode && !referredByCode && !friendCodeInput) {
      setFriendCodeInput(initialInviteCode);
    }
  }, [initialInviteCode, referredByCode, friendCodeInput]);

  const usdValue = Number((rewardsPoints / 100).toFixed(2));

  const tierName =
    rewardsPoints >= 5000
      ? 'Platinum Nomad'
      : rewardsPoints >= 2500
        ? 'Gold Explorer'
        : rewardsPoints >= 500
          ? 'Silver Navigator'
          : 'Bronze Traveller';

  const nextTierThreshold =
    rewardsPoints >= 5000
      ? 10000
      : rewardsPoints >= 2500
        ? 5000
        : rewardsPoints >= 500
          ? 2500
          : 500;
  const progressPct = Math.min(100, Math.round((rewardsPoints / nextTierThreshold) * 100));

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleRedeemWallet = async () => {
    if (rewardsPoints < 100 || redeemingWallet) return;
    setRedeemingWallet(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      if (onRedeemPointsToWallet) {
        await onRedeemPointsToWallet(rewardsPoints, usdValue);
      }
      setFeedback(
        `Redeemed ${rewardsPoints.toLocaleString()} pts into +$${usdValue.toFixed(
          2
        )} (${formatCurrencyAmount(usdValue, userCurrency, fxRates)}) wallet credit!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to redeem points.');
    } finally {
      setRedeemingWallet(false);
    }
  };

  const handleRedeemVip = async () => {
    if (rewardsPoints < VIP_CONCIERGE_POINTS_COST || redeemingVip) return;
    setRedeemingVip(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      if (onRedeemVipConcierge) {
        await onRedeemVipConcierge(VIP_CONCIERGE_POINTS_COST, VIP_CONCIERGE_DAYS);
      }
      setFeedback(
        `VIP Concierge upgraded for ${VIP_CONCIERGE_DAYS} days (${VIP_CONCIERGE_POINTS_COST} pts redeemed) — 2% booking cashback & priority desk unlocked!`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to redeem VIP Concierge upgrade.');
    } finally {
      setRedeemingVip(false);
    }
  };

  const handleClaimFriendCode = async () => {
    const clean = friendCodeInput.trim().toUpperCase();
    if (!clean || claimingCode || !onClaimReferralCode) return;
    setClaimingCode(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await onClaimReferralCode(clean);
      setFriendCodeInput('');
      setFeedback(
        `Invite code ${clean} applied! +$5.00 credit & +150 pts unlocked now, plus +$5.00 bonus after your first booking.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to apply invite code.');
    } finally {
      setClaimingCode(false);
    }
  };

  const handleSimulateInvite = async () => {
    if (simulatingRef) return;
    setSimulatingRef(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      if (onAwardBonusPoints) {
        await onAwardBonusPoints(
          250,
          'Referral Milestone (Friend Completed First Booking)'
        );
      }
      setFeedback(
        'Friend completed their first booking with your invite link! +250 pts ($2.50 value) credited.'
      );
      window.setTimeout(() => setFeedback(null), 5000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to credit referral milestone.');
    } finally {
      setSimulatingRef(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A]/95 ${
        compact ? 'p-4 sm:p-5 space-y-4' : 'p-5 sm:p-6 space-y-5'
      }`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
            <Award className="w-4 h-4 shrink-0" />
            <span>Navia Rewards &amp; Referral Program</span>
            <span className="text-slate-400">·</span>
            <span className="font-mono">{tierName}</span>
            {subscriptionTier === 'vip' && (
              <>
                <span className="text-slate-400">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                  <Crown className="w-3.5 h-3.5" />
                  VIP Concierge Active
                </span>
              </>
            )}
          </div>
          <h3 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white">
            Earn Navia Points on Bookings, eSIMs &amp; Bag Tags
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Welcome, {currentUserName.split(' ')[0] || 'Traveler'}. Redeem points for spending wallet credit or VIP Concierge upgrades, and invite friends for dual first-booking bonuses.
          </p>
        </div>

        <div className="flex items-center gap-3 p-3 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/20 shrink-0">
          <Gift className="w-6 h-6 text-amber-500 shrink-0" />
          <div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold uppercase">
              Available Points
            </div>
            <div className="font-mono text-base font-bold text-[#0B1D3A] dark:text-white tabular-nums">
              {rewardsPoints.toLocaleString()} pts
            </div>
            <div className="text-[10px] text-amber-700 dark:text-amber-300 font-mono tabular-nums">
              ≈ {formatCurrencyAmount(usdValue, userCurrency, fxRates)} · Wallet{' '}
              {formatCurrencyAmount(walletBalanceUsd, userCurrency, fxRates)}
            </div>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/25 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl border border-red-300 dark:border-red-500/35 bg-red-50 dark:bg-red-950/25 text-xs text-red-700 dark:text-red-200 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Ways to Earn Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 flex items-center gap-2.5">
          <Plane className="w-4 h-4 text-[#0D9488] shrink-0" />
          <div>
            <div className="font-semibold text-[#0B1D3A] dark:text-white">Every Booking</div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              +25 to +500 pts per trip
            </div>
          </div>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 flex items-center gap-2.5">
          <Smartphone className="w-4 h-4 text-orange-500 shrink-0" />
          <div>
            <div className="font-semibold text-[#0B1D3A] dark:text-white">Global eSIM Packs</div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              5 pts / $1 (min +25 pts)
            </div>
          </div>
        </div>
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 flex items-center gap-2.5">
          <Luggage className="w-4 h-4 text-indigo-500 shrink-0" />
          <div>
            <div className="font-semibold text-[#0B1D3A] dark:text-white">Navia Bag Tag</div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              +100 pts per QR tag pass
            </div>
          </div>
        </div>
      </div>

      {/* Tier Progress Bar */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 space-y-2 text-xs">
        <div className="flex items-center justify-between font-semibold text-[#0B1D3A] dark:text-white">
          <span>Loyalty Tier Progress: {tierName}</span>
          <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {rewardsPoints.toLocaleString()} / {nextTierThreshold.toLocaleString()} pts
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span>Points accrue automatically across stays, eSIMs &amp; luggage tags</span>
          <span className="font-mono tabular-nums">
            Next milestone: {nextTierThreshold.toLocaleString()} pts
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Redeem Options Card (Wallet Credit + VIP Concierge Upgrade) */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 font-bold text-sm text-[#0B1D3A] dark:text-white">
              <Sparkles className="w-4 h-4 text-[#0D9488]" />
              <span>Redeem Navia Points</span>
            </div>

            {/* Option 1: Wallet Credit */}
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <div className="text-xs font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-[#0D9488]" />
                  <span>Instant Wallet Credit</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  100 pts = $1.00 USD · Min. 100 pts
                </div>
              </div>
              <button
                type="button"
                disabled={rewardsPoints < 100 || redeemingWallet}
                onClick={() => void handleRedeemWallet()}
                className="px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 font-mono tabular-nums"
              >
                {redeemingWallet
                  ? 'Redeeming...'
                  : `Redeem ${formatCurrencyAmount(usdValue, userCurrency, fxRates)}`}
              </button>
            </div>

            {/* Option 2: VIP Concierge Upgrade */}
            <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <div className="text-xs font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-amber-500" />
                  <span>
                    {subscriptionTier === 'vip'
                      ? `Extend VIP Concierge (+${VIP_CONCIERGE_DAYS}d)`
                      : `Upgrade to VIP Concierge (${VIP_CONCIERGE_DAYS}d)`}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                  {VIP_CONCIERGE_POINTS_COST} pts · 2% booking cashback &amp; 24/7 desk
                </div>
              </div>
              <button
                type="button"
                disabled={rewardsPoints < VIP_CONCIERGE_POINTS_COST || redeemingVip}
                onClick={() => void handleRedeemVip()}
                className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 font-mono tabular-nums"
              >
                {redeemingVip
                  ? 'Upgrading...'
                  : subscriptionTier === 'vip'
                    ? `Extend (${VIP_CONCIERGE_POINTS_COST} pts)`
                    : `Unlock VIP (${VIP_CONCIERGE_POINTS_COST} pts)`}
              </button>
            </div>
          </div>
        </div>

        {/* Referral Program Card */}
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-bold text-sm text-[#0B1D3A] dark:text-white">
                <Users className="w-4 h-4 text-orange-500" />
                <span>Invite Friends &amp; Earn Dual Bonus</span>
              </div>
              {referralCreditsUsd > 0 && (
                <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  +{formatCurrencyAmount(referralCreditsUsd, userCurrency, fxRates)} earned
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Share your unique link. Your friend gets <strong className="font-mono">$5.00 + 150 pts</strong> on signup, and <strong className="font-mono">both of you earn bonus credit</strong> after their first booking.
            </p>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={referralLink}
                aria-label="Your unique referral invite link"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-xs font-mono text-[#0B1D3A] dark:text-white truncate"
              />
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy Link'}</span>
              </button>
            </div>

            {referredByCode ? (
              <div className="p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-500/30 flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-200 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Referred by <strong className="font-mono">{referredByCode}</strong>
                  </span>
                </span>
                <span className="text-emerald-700 dark:text-emerald-300 font-mono">
                  {bookingsCount > 0
                    ? 'First-booking dual bonus unlocked'
                    : 'Book 1st trip for +$5.00 bonus'}
                </span>
              </div>
            ) : onClaimReferralCode ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={friendCodeInput}
                  onChange={(e) => setFriendCodeInput(e.target.value.toUpperCase())}
                  placeholder="Have a friend's code? (e.g. NAVIA-7K2M9A)"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-xs font-mono text-[#0B1D3A] dark:text-white uppercase"
                />
                <button
                  type="button"
                  disabled={!friendCodeInput.trim() || claimingCode}
                  onClick={() => void handleClaimFriendCode()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1D3A] dark:bg-[#0D9488] hover:opacity-90 disabled:opacity-50 text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{claimingCode ? 'Applying...' : 'Apply'}</span>
                </button>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">
                Your Code:{' '}
                <strong className="font-mono text-[#0B1D3A] dark:text-white">
                  {effectiveReferralCode}
                </strong>
              </span>
              {onAwardBonusPoints && (
                <button
                  type="button"
                  disabled={simulatingRef}
                  onClick={() => void handleSimulateInvite()}
                  className="text-[#0D9488] dark:text-teal-300 font-semibold hover:underline cursor-pointer"
                >
                  {simulatingRef
                    ? 'Crediting...'
                    : 'Simulate Friend 1st Booking (+250 pts)'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
