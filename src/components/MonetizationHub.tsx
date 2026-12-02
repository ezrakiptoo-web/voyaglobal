import { useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Gift,
  Globe,
  Hotel,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import type { BillingCycle, PaymentMethodType, SubscriptionTier } from '../types';
import {
  PaymentMethodSelector,
  createDefaultPaymentState,
  validateAndAuthorizePayment,
  type PaymentInputState,
} from './PaymentMethodSelector';
import { normalizeMpesaPhoneInput } from '../utils/mpesa';
import { OWNER_PAYPAL_EMAIL, isValidPayPalEmail } from '../utils/paypal';

export interface PlanSpec {
  id: SubscriptionTier;
  name: string;
  audience: string;
  monthlyUsd: number;
  annualUsd: number;
  serviceFeePct: number;
  cashbackPct: number;
  vaultYieldBonusLabel: string;
  features: string[];
}

export const MEMBERSHIP_PLANS: PlanSpec[] = [
  {
    id: 'free',
    name: 'Free Traveler',
    audience: 'For occasional & first-time explorers',
    monthlyUsd: 0,
    annualUsd: 0,
    serviceFeePct: 3.5,
    cashbackPct: 0,
    vaultYieldBonusLabel: 'Standard ($2/wk > $500)',
    features: [
      'Live GPS tracker, compass, World Time bar & Danger Zone safety alerts (always free)',
      '3 concierge trip plans/mo, 1 recap video per trip (watermarked), daily AI limit',
      '1:1 in-app VoIP calls & Family Circle up to 3 members',
      '3.5% booking service fee per reservation + live currency converter',
    ],
  },
  {
    id: 'plus',
    name: 'Explorer (Plus)',
    audience: 'For frequent flyers & remote nomads',
    monthlyUsd: 19,
    annualUsd: 180,
    serviceFeePct: 0,
    cashbackPct: 0.5,
    vaultYieldBonusLabel: '+$1.00/wk priority yield boost',
    features: [
      '0% booking service fee + 0.5% instant Wallet cashback on every booking',
      'Unlimited Trip-in-a-Sentence concierge, opt-in Concierge Memory & Secret Deals',
      'Watermark-free AI trip recap videos & unlimited Grounded AI Search answers',
      'Family Circle up to 6 members, group calls up to 4 people & shared family planner',
    ],
  },
  {
    id: 'vip',
    name: 'Premium Concierge (VIP)',
    audience: 'For executive travelers, families & charters',
    monthlyUsd: 49,
    annualUsd: 468,
    serviceFeePct: 0,
    cashbackPct: 2.0,
    vaultYieldBonusLabel: '+$3.00/wk executive yield boost',
    features: [
      '0% booking service fee + 2.0% instant cashback & Double Voya Points',
      'Everything in Explorer + Live Disruption Re-planning & early experience access',
      'Priority Booking Protection claim routing & HD video calls',
      'Family Circle up to 10 members, group calls up to 8 people & family check-in map',
    ],
  },
];

export const SHORT_TRIP_PASSES = [
  {
    id: 'trip-pass-7d',
    days: 7,
    title: '7-Day Trip Pass (Explorer Unlock)',
    priceUsd: 9,
    description: 'Full Explorer features for 7 days: 0% booking fees, unlimited AI concierge, watermark-free recaps, group calls & offline pro maps.',
  },
  {
    id: 'trip-pass-14d',
    days: 14,
    title: '14-Day Trip Pass (Multi-City Explorer)',
    priceUsd: 16,
    description: 'Two weeks of Explorer privileges, 1% Wallet cashback, 6-member family planner & priority scam checker.',
  },
];

export interface TravelAddOnPass {
  id: string;
  title: string;
  subtitle: string;
  priceUsd: number;
  commissionRate: number;
  badge: string;
  icon: 'wifi' | 'crown' | 'shield';
  benefits: string[];
}

export const TRAVEL_ADDON_PASSES: TravelAddOnPass[] = [
  {
    id: 'addon-esim-10gb',
    title: 'Global Roaming eSIM — 10GB / 30 Days',
    subtitle: 'Instant QR activation across 140+ countries including Kenya, UK, Japan, UAE & USA',
    priceUsd: 24,
    commissionRate: 0.35,
    badge: 'Instant Digital Pass',
    icon: 'wifi',
    benefits: ['10GB high-speed 5G/LTE data', 'Zero roaming shock fees', 'Works alongside home SIM'],
  },
  {
    id: 'addon-lounge-fasttrack',
    title: 'Airport Priority Lounge & Fast-Track Pass',
    subtitle: 'Single-visit executive lounge access, shower suites, Wi-Fi & fast-track security lane',
    priceUsd: 39,
    commissionRate: 0.25,
    badge: 'Aviation Upgrade',
    icon: 'crown',
    benefits: ['Complimentary dining & drinks', 'Priority security lane entry', 'Valid 12 months globally'],
  },
  {
    id: 'addon-trip-protection',
    title: 'Comprehensive Trip & Medical Protection',
    subtitle: 'Flight delay compensation, baggage protection & $100k emergency medical travel cover',
    priceUsd: 29,
    commissionRate: 0.3,
    badge: 'Traveler Shield',
    icon: 'shield',
    benefits: ['Up to $100,000 emergency medical', 'Flight delay & cancellation payout', '24/7 Rescue SOS coordination'],
  },
];

interface MonetizationHubProps {
  currentTier: SubscriptionTier;
  currentBillingCycle: BillingCycle;
  expiresAtMs?: number;
  autoRenew?: boolean;
  hotelInsiderActive?: boolean;
  hotelInsiderExpiresAtMs?: number;
  walletBalanceUsd: number;
  userEmail: string;
  userName: string;
  defaultMpesaPhone?: string;
  ownerMpesaPhone?: string;
  ownerPaypalEmail?: string;
  upgradePayoutChannel?: 'paypal' | 'mpesa';
  rewardsPoints?: number;
  referralCode?: string;
  referredByCode?: string;
  referralCreditsUsd?: number;
  onOpenMpesaConnect?: () => void;
  onOpenPayPalConnect?: () => void;
  onUpgradeMembership: (payload: {
    tier: SubscriptionTier;
    billingCycle: BillingCycle;
    amountUsd: number;
    paymentMethod: PaymentMethodType;
    paymentSummary: string;
    receiptCode: string;
    autoRenew?: boolean;
  }) => Promise<void>;
  onPurchaseTripPass?: (payload: {
    passId: string;
    title: string;
    days: number;
    amountUsd: number;
    paymentMethod: PaymentMethodType;
    paymentSummary: string;
    receiptCode: string;
  }) => Promise<void>;
  onClaimReferralCode?: (friendCode: string) => Promise<void>;
  onToggleAutoRenew?: (next: boolean) => Promise<void>;
  onPurchaseAddOn: (payload: {
    pass: TravelAddOnPass;
    paymentMethod: PaymentMethodType;
    paymentSummary: string;
    receiptCode: string;
  }) => Promise<void>;
  onSubscribeHotelInsider?: (payload: {
    paymentMethod: PaymentMethodType;
    paymentSummary: string;
    receiptCode: string;
  }) => Promise<void>;
  onOpenAdminRevenue?: () => void;
  onOpenHotels?: () => void;
}

export function MonetizationHub({
  currentTier,
  currentBillingCycle,
  expiresAtMs,
  autoRenew = true,
  hotelInsiderActive = false,
  hotelInsiderExpiresAtMs,
  walletBalanceUsd,
  userEmail,
  userName,
  defaultMpesaPhone,
  ownerMpesaPhone = '',
  ownerPaypalEmail = OWNER_PAYPAL_EMAIL,
  upgradePayoutChannel = 'mpesa',
  rewardsPoints = 0,
  referralCode = 'VG-EXPLORE',
  referredByCode,
  referralCreditsUsd = 0,
  onOpenMpesaConnect,
  onOpenPayPalConnect,
  onUpgradeMembership,
  onPurchaseTripPass,
  onClaimReferralCode,
  onToggleAutoRenew,
  onPurchaseAddOn,
  onSubscribeHotelInsider,
  onOpenAdminRevenue,
  onOpenHotels,
}: MonetizationHubProps) {
  const activePaypalTarget =
    ownerPaypalEmail && isValidPayPalEmail(ownerPaypalEmail)
      ? ownerPaypalEmail
      : OWNER_PAYPAL_EMAIL;
  const normalizedOwnerMpesa = normalizeMpesaPhoneInput(ownerMpesaPhone);
  const activeMpesaDisplay =
    normalizedOwnerMpesa.valid && !normalizedOwnerMpesa.isSampleDefault
      ? normalizedOwnerMpesa.displayPhone
      : '';
  const activeMpesaLocal = activeMpesaDisplay.startsWith('+254')
    ? `0${activeMpesaDisplay.slice(4)}`
    : activeMpesaDisplay;
  const activeRecipientLabel =
    upgradePayoutChannel === 'paypal'
      ? `PayPal · ${activePaypalTarget}`
      : activeMpesaLocal
        ? `M-Pesa Daraja · ${activeMpesaLocal} (${activeMpesaDisplay})`
        : 'Owner M-Pesa Daraja (Verified)';
  const activeRecipientShort =
    upgradePayoutChannel === 'paypal'
      ? `PayPal ${activePaypalTarget}`
      : activeMpesaLocal
        ? `M-Pesa Daraja ${activeMpesaLocal}`
        : 'Owner M-Pesa Daraja';
  const fallbackExternalMethod: PaymentMethodType =
    upgradePayoutChannel === 'paypal' ? 'paypal' : 'mpesa';

  const [billingCycle, setBillingCycle] = useState<BillingCycle>(currentBillingCycle || 'monthly');
  const [checkoutTarget, setCheckoutTarget] = useState<
    | { kind: 'plan'; plan: PlanSpec; amountUsd: number }
    | { kind: 'addon'; pass: TravelAddOnPass; amountUsd: number }
    | { kind: 'trip_pass'; passId: string; title: string; days: number; amountUsd: number }
    | { kind: 'hotel_insider'; amountUsd: number }
    | null
  >(null);
  const [paymentState, setPaymentState] = useState<PaymentInputState>(() =>
    createDefaultPaymentState({
      defaultMethod: fallbackExternalMethod,
      paypalEmail: userEmail || activePaypalTarget,
      mpesaPhone: defaultMpesaPhone,
      cardHolder: userName,
    })
  );
  const [busy, setBusy] = useState(false);
  const [stkProgress, setStkProgress] = useState<string | null>(null);
  const [autoRenewChoice, setAutoRenewChoice] = useState<boolean>(autoRenew);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [friendRefInput, setFriendRefInput] = useState('');
  const [refCopied, setRefCopied] = useState(false);
  const [affCopied, setAffCopied] = useState(false);

  const linkedMpesa = normalizeMpesaPhoneInput(defaultMpesaPhone || '');
  const hasLinkedMpesa = Boolean(defaultMpesaPhone?.trim()) && linkedMpesa.valid && !linkedMpesa.isSampleDefault;

  const activePlanSpec =
    MEMBERSHIP_PLANS.find((p) => p.id === currentTier) || MEMBERSHIP_PLANS[0];

  const openPlanCheckout = (plan: PlanSpec) => {
    setErrorMsg(null);
    const amountUsd =
      billingCycle === 'annual' ? plan.annualUsd : plan.monthlyUsd;
    if (plan.id === 'free') {
      setBusy(true);
      void onUpgradeMembership({
        tier: 'free',
        billingCycle,
        amountUsd: 0,
        paymentMethod: 'wallet',
        paymentSummary: 'Free Tier',
        receiptCode: `FREE-${Date.now().toString().slice(-6)}`,
      })
        .then(() => setSuccessMsg('Switched membership to Free Traveler.'))
        .catch((err) =>
          setErrorMsg(err instanceof Error ? err.message : 'Could not update plan.')
        )
        .finally(() => setBusy(false));
      return;
    }
    setPaymentState(
      createDefaultPaymentState({
        defaultMethod: walletBalanceUsd >= amountUsd ? 'wallet' : fallbackExternalMethod,
        paypalEmail: userEmail || activePaypalTarget,
        mpesaPhone: defaultMpesaPhone,
        cardHolder: userName,
      })
    );
    setStkProgress(null);
    setCheckoutTarget({ kind: 'plan', plan, amountUsd });
  };

  const openAddonCheckout = (pass: TravelAddOnPass) => {
    setErrorMsg(null);
    setPaymentState(
      createDefaultPaymentState({
        defaultMethod: walletBalanceUsd >= pass.priceUsd ? 'wallet' : fallbackExternalMethod,
        paypalEmail: userEmail || activePaypalTarget,
        mpesaPhone: defaultMpesaPhone,
        cardHolder: userName,
      })
    );
    setStkProgress(null);
    setCheckoutTarget({ kind: 'addon', pass, amountUsd: pass.priceUsd });
  };

  const openHotelInsiderCheckout = () => {
    setErrorMsg(null);
    setPaymentState(
      createDefaultPaymentState({
        defaultMethod: walletBalanceUsd >= 5 ? 'wallet' : fallbackExternalMethod,
        paypalEmail: userEmail || activePaypalTarget,
        mpesaPhone: defaultMpesaPhone,
        cardHolder: userName,
      })
    );
    setStkProgress(null);
    setCheckoutTarget({ kind: 'hotel_insider', amountUsd: 5 });
  };

  const handleInstantAutoUpgrade = async (plan: PlanSpec) => {
    const amountUsd =
      billingCycle === 'annual' ? plan.annualUsd : plan.monthlyUsd;
    const useWallet = walletBalanceUsd >= amountUsd;
    const autoState = createDefaultPaymentState({
      defaultMethod: useWallet ? 'wallet' : fallbackExternalMethod,
      paypalEmail: userEmail || activePaypalTarget,
      mpesaPhone: linkedMpesa.displayPhone || defaultMpesaPhone,
      cardHolder: userName,
    });

    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    setStkProgress(null);
    try {
      const authRes = await validateAndAuthorizePayment(
        autoState,
        amountUsd,
        `${plan.name} (${billingCycle})`,
        walletBalanceUsd,
        (msg) => setStkProgress(msg)
      );
      setStkProgress(null);
      await onUpgradeMembership({
        tier: plan.id,
        billingCycle,
        amountUsd,
        paymentMethod: autoState.method,
        paymentSummary: `${authRes.providerLabel} (${authRes.maskedAccount})`,
        receiptCode: authRes.receiptCode,
        autoRenew: autoRenewChoice,
      });
      setSuccessMsg(
        `Auto-upgraded to ${plan.name} (${billingCycle}) · Payment routed to ${activeRecipientShort} · Ref ${authRes.receiptCode}`
      );
    } catch (err) {
      setStkProgress(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to complete automatic upgrade.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutTarget) return;
    setErrorMsg(null);
    setBusy(true);
    setStkProgress(null);

    try {
      const desc =
        checkoutTarget.kind === 'plan'
          ? `${checkoutTarget.plan.name} (${billingCycle})`
          : checkoutTarget.kind === 'hotel_insider'
            ? 'Hotels Insider Monthly Access ($5/mo)'
            : checkoutTarget.kind === 'trip_pass'
              ? checkoutTarget.title
              : checkoutTarget.pass.title;

      const authRes = await validateAndAuthorizePayment(
        paymentState,
        checkoutTarget.amountUsd,
        desc,
        walletBalanceUsd,
        (msg) => setStkProgress(msg)
      );
      setStkProgress(null);

      if (checkoutTarget.kind === 'plan') {
        await onUpgradeMembership({
          tier: checkoutTarget.plan.id,
          billingCycle,
          amountUsd: checkoutTarget.amountUsd,
          paymentMethod: paymentState.method,
          paymentSummary: `${authRes.providerLabel} (${authRes.maskedAccount})`,
          receiptCode: authRes.receiptCode,
          autoRenew: autoRenewChoice,
        });
        setSuccessMsg(
          `Auto-upgraded to ${checkoutTarget.plan.name} (${billingCycle}) via ${authRes.providerLabel} · Routed to ${activeRecipientShort} · Ref ${authRes.receiptCode}`
        );
      } else if (checkoutTarget.kind === 'trip_pass') {
        if (onPurchaseTripPass) {
          await onPurchaseTripPass({
            passId: checkoutTarget.passId,
            title: checkoutTarget.title,
            days: checkoutTarget.days,
            amountUsd: checkoutTarget.amountUsd,
            paymentMethod: paymentState.method,
            paymentSummary: `${authRes.providerLabel} (${authRes.maskedAccount})`,
            receiptCode: authRes.receiptCode,
          });
        }
        setSuccessMsg(
          `Activated "${checkoutTarget.title}" via ${authRes.providerLabel} · Ref ${authRes.receiptCode}`
        );
      } else if (checkoutTarget.kind === 'hotel_insider') {
        if (onSubscribeHotelInsider) {
          await onSubscribeHotelInsider({
            paymentMethod: paymentState.method,
            paymentSummary: `${authRes.providerLabel} (${authRes.maskedAccount})`,
            receiptCode: authRes.receiptCode,
          });
        }
        setSuccessMsg(
          `Hotels Insider ($5/mo) activated automatically via ${authRes.providerLabel} · Routed to ${activeRecipientShort} · Ref ${authRes.receiptCode}`
        );
      } else {
        await onPurchaseAddOn({
          pass: checkoutTarget.pass,
          paymentMethod: paymentState.method,
          paymentSummary: `${authRes.providerLabel} (${authRes.maskedAccount})`,
          receiptCode: authRes.receiptCode,
        });
        setSuccessMsg(
          `Issued "${checkoutTarget.pass.title}" via ${authRes.providerLabel} · Routed to ${activeRecipientShort} · Ref ${authRes.receiptCode}`
        );
      }
      setCheckoutTarget(null);
    } catch (err) {
      setStkProgress(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to complete payment.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleClaimRef = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onClaimReferralCode || !friendRefInput.trim()) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      await onClaimReferralCode(friendRefInput.trim().toUpperCase());
      setSuccessMsg(`Referral code ${friendRefInput.trim().toUpperCase()} applied! +150 Rewards Points credited.`);
      setFriendRefInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not apply referral code.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Membership Header & Billing Cadence */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-orange-600 dark:text-orange-400">
              VoyaGlobal Membership, Zero-Fee Perks &amp; Travel Passes
            </div>
            <h2 className="font-display text-2xl font-bold text-neutral-950 dark:text-white">
              Plans &amp; Platform Monetization
            </h2>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">
              Active Tier: <strong className="text-neutral-950 dark:text-white">{activePlanSpec.name}</strong>
              {expiresAtMs && currentTier !== 'free'
                ? ` · Renews ${new Date(expiresAtMs).toLocaleDateString()}`
                : ' · Pay with M-Pesa, Wallet, PayPal, Visa, or Mastercard'}
              {onOpenAdminRevenue && (
                <>
                  {' · '}
                  <span
                    className={`font-mono ${
                      upgradePayoutChannel === 'paypal'
                        ? 'text-blue-700 dark:text-blue-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    Upgrades auto-route to {activeRecipientShort}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg border border-neutral-200 dark:border-orange-500/25 p-1 bg-neutral-50 dark:bg-black text-xs">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                  billingCycle === 'monthly'
                    ? 'bg-orange-600 text-white'
                    : 'text-neutral-600 dark:text-neutral-300'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`px-3 py-1.5 rounded-md font-semibold cursor-pointer ${
                  billingCycle === 'annual'
                    ? 'bg-orange-600 text-white'
                    : 'text-neutral-600 dark:text-neutral-300'
                }`}
              >
                Annual (Save 20%)
              </button>
            </div>

            {onOpenMpesaConnect && (
              <button
                type="button"
                onClick={onOpenMpesaConnect}
                className="px-3 py-2 rounded-lg border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 cursor-pointer"
              >
                Manage M-Pesa Daraja
              </button>
            )}

            {onOpenPayPalConnect && (
              <button
                type="button"
                onClick={onOpenPayPalConnect}
                className="px-3 py-2 rounded-lg border border-blue-300 dark:border-blue-500/35 bg-blue-50 dark:bg-blue-950/30 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/50 cursor-pointer"
              >
                Manage PayPal Payout
              </button>
            )}

            {onToggleAutoRenew && currentTier !== 'free' && (
              <button
                type="button"
                onClick={() => void onToggleAutoRenew(!autoRenew)}
                className={`px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                  autoRenew
                    ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                Auto-Upgrade Renew: {autoRenew ? 'ON' : 'OFF'}
              </button>
            )}

            {onOpenAdminRevenue && (
              <button
                type="button"
                onClick={onOpenAdminRevenue}
                className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
              >
                View Revenue Ledger
              </button>
            )}
          </div>
        </div>

        {stkProgress && !checkoutTarget && (
          <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200">
            {stkProgress}
          </div>
        )}

        {errorMsg && !checkoutTarget && (
          <div
            role="alert"
            className="p-3.5 rounded-xl border border-red-200 dark:border-red-500/35 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300"
          >
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Pricing Tier Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {MEMBERSHIP_PLANS.map((plan) => {
            const isCurrent = currentTier === plan.id;
            const price =
              billingCycle === 'annual' ? plan.annualUsd : plan.monthlyUsd;
            const monthlyEquivalent =
              billingCycle === 'annual' && plan.annualUsd > 0
                ? (plan.annualUsd / 12).toFixed(2)
                : plan.monthlyUsd.toFixed(2);

            return (
              <article
                key={plan.id}
                className={`p-5 rounded-xl border flex flex-col justify-between space-y-5 ${
                  plan.id === 'plus'
                    ? 'border-orange-500 bg-orange-50/35 dark:bg-orange-950/20'
                    : 'border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/80'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-neutral-500 dark:text-neutral-400">
                        {plan.audience}
                      </div>
                      <h3 className="font-display text-xl font-bold text-neutral-950 dark:text-white mt-0.5">
                        {plan.name}
                      </h3>
                    </div>
                    {isCurrent && (
                      <span className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                        Current Plan
                      </span>
                    )}
                  </div>

                  <div className="pt-2 border-t border-neutral-200/70 dark:border-orange-500/15">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono text-3xl font-bold text-neutral-950 dark:text-white tabular-nums">
                        ${price}
                      </span>
                      <span className="text-xs text-neutral-500 dark:text-neutral-400">
                        / {billingCycle === 'annual' ? 'year' : 'month'}
                      </span>
                    </div>
                    {billingCycle === 'annual' && price > 0 && (
                      <div className="text-[11px] font-mono text-orange-600 dark:text-orange-400 mt-0.5">
                        ${monthlyEquivalent}/mo billed annually
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs py-2 border-y border-neutral-200/70 dark:border-orange-500/15">
                    <div>
                      <div className="text-neutral-500 dark:text-neutral-400">Booking Fee</div>
                      <div className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums">
                        {plan.serviceFeePct === 0 ? '$0 (Waived)' : `${plan.serviceFeePct}%`}
                      </div>
                    </div>
                    <div>
                      <div className="text-neutral-500 dark:text-neutral-400">Cashback</div>
                      <div className="font-mono font-bold text-orange-600 dark:text-orange-400 tabular-nums">
                        {plan.cashbackPct > 0 ? `${plan.cashbackPct}% Instant` : 'None'}
                      </div>
                    </div>
                  </div>

                  <ul className="space-y-2 text-xs text-neutral-700 dark:text-neutral-300">
                    {plan.features.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-orange-500 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  {!isCurrent &&
                    plan.id !== 'free' &&
                    (walletBalanceUsd >= price ||
                      upgradePayoutChannel === 'paypal' ||
                      hasLinkedMpesa) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleInstantAutoUpgrade(plan)}
                        className={`w-full py-2.5 px-4 rounded-xl disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors ${
                          upgradePayoutChannel === 'paypal' && walletBalanceUsd < price
                            ? 'bg-blue-600 hover:bg-blue-500'
                            : 'bg-emerald-600 hover:bg-emerald-500'
                        }`}
                      >
                        {walletBalanceUsd >= price
                          ? `Auto-Upgrade Now (Wallet $${price} -> ${activeRecipientShort})`
                          : upgradePayoutChannel === 'paypal'
                            ? `Auto-Upgrade via PayPal ($${price} -> ${activePaypalTarget})`
                            : `Auto-Upgrade via M-Pesa ${linkedMpesa.displayPhone} ($${price})`}
                      </button>
                    )}

                  <button
                    type="button"
                    disabled={isCurrent || busy}
                    onClick={() => openPlanCheckout(plan)}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                      isCurrent
                        ? 'border border-neutral-200 dark:border-orange-500/20 text-neutral-400 cursor-default'
                        : plan.id === 'plus' || plan.id === 'vip'
                          ? 'bg-orange-600 hover:bg-orange-500 text-white'
                          : 'border border-neutral-300 dark:border-orange-500/30 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                    }`}
                  >
                    {isCurrent
                      ? 'Active Membership'
                      : plan.id === 'free'
                        ? 'Switch to Free'
                        : `Upgrade via PayPal / M-Pesa / Card — $${price}`}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* $5/Month Hotels Insider Dedicated Add-On */}
      {onSubscribeHotelInsider && (
        <section className="p-6 rounded-xl border border-orange-300 dark:border-orange-500/35 bg-gradient-to-r from-orange-50/80 via-white to-orange-50/40 dark:from-orange-950/30 dark:via-neutral-950 dark:to-black flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-orange-600 dark:text-orange-400">
              <Hotel className="w-4 h-4" />
              <span>Hotels Insider Monthly Pass · Paid to Platform Owner</span>
            </div>
            <h3 className="font-display text-xl font-bold text-neutral-950 dark:text-white">
              Hotels Insider — $5.00 / month
            </h3>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">
              Unlock 8 exclusive 4.97★–4.99★ flagship hotels across all 8 hubs, 14%–18% discounted member rates, complimentary airport transfers &amp; direct hotel concierge contacts.
            </p>
            {hotelInsiderActive && hotelInsiderExpiresAtMs && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Active through {new Date(hotelInsiderExpiresAtMs).toLocaleDateString()}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="text-right mr-1">
              <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white tabular-nums">
                $5.00
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                per month
              </div>
            </div>
            {hotelInsiderActive ? (
              onOpenHotels && (
                <button
                  type="button"
                  onClick={onOpenHotels}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Browse Unlocked Hotels
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={openHotelInsiderCheckout}
                className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Subscribe $5.00 / mo
              </button>
            )}
          </div>
        </section>
      )}

      {/* High-Margin Travel Add-Ons & Digital Passes */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-orange-500" />
              <span>Travel Passes &amp; Instant Add-Ons</span>
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Purchase instant eSIM connectivity, airport lounge fast-track, or medical trip cover with PayPal, Visa, Mastercard, or Wallet.
            </p>
          </div>
          <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
            Instant Voucher Issue
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {TRAVEL_ADDON_PASSES.map((pass) => (
            <article
              key={pass.id}
              className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/80 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-orange-600 dark:text-orange-400 font-medium">
                  <span>{pass.badge}</span>
                  {pass.icon === 'wifi' ? (
                    <Wifi className="w-4 h-4" />
                  ) : pass.icon === 'crown' ? (
                    <Crown className="w-4 h-4" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                </div>
                <h4 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  {pass.title}
                </h4>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {pass.subtitle}
                </p>
                <ul className="space-y-1 pt-1 text-xs text-neutral-700 dark:text-neutral-300">
                  {pass.benefits.map((b, i) => (
                    <li key={i} className="flex items-center gap-1.5">
                      <Globe className="w-3 h-3 text-orange-500 shrink-0" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-neutral-200/70 dark:border-orange-500/15 flex items-center justify-between gap-3">
                <div>
                  <div className="font-mono text-xl font-bold text-neutral-950 dark:text-white tabular-nums">
                    ${pass.priceUsd.toFixed(2)}
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    One-time pass
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openAddonCheckout(pass)}
                  className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Buy Pass
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* One-Time 7-Day & 14-Day Trip Passes */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <Ticket className="w-4 h-4 text-orange-500" />
              <span>Short-Trip Passes (No Monthly Commitment)</span>
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              One-time 7-day or 14-day Explorer unlock for a single vacation — includes 0% booking fees &amp; offline pro kits.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SHORT_TRIP_PASSES.map((tp) => (
            <div
              key={tp.id}
              className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="font-bold text-sm text-neutral-950 dark:text-white">{tp.title}</div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">{tp.description}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-xl font-bold text-neutral-950 dark:text-white tabular-nums">
                  ${tp.priceUsd}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setPaymentState(
                      createDefaultPaymentState({
                        defaultMethod: walletBalanceUsd >= tp.priceUsd ? 'wallet' : fallbackExternalMethod,
                        paypalEmail: userEmail || activePaypalTarget,
                        mpesaPhone: defaultMpesaPhone,
                        cardHolder: userName,
                      })
                    );
                    setCheckoutTarget({
                      kind: 'trip_pass',
                      passId: tp.id,
                      title: tp.title,
                      days: tp.days,
                      amountUsd: tp.priceUsd,
                    });
                  }}
                  className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Buy {tp.days}-Day Pass
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Rewards Loyalty Tier, Referral Code & Affiliate Partner Program */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-orange-500" />
              <span>Rewards Loyalty, Friend Referrals &amp; Blogger Affiliate</span>
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Share your code for +150 pts ($1.50 value) per invite · Affiliate creators earn 6% recurring travel pass commission
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="px-3 py-1.5 rounded-lg border border-orange-300 dark:border-orange-500/30 bg-orange-50 dark:bg-orange-950/25 font-mono font-bold text-orange-700 dark:text-orange-300 tabular-nums">
              {rewardsPoints.toLocaleString()} pts (${(rewardsPoints / 100).toFixed(2)})
            </div>
            {referralCreditsUsd > 0 && (
              <div className="px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/25 font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                ${referralCreditsUsd.toFixed(2)} Ref Credit
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-2">
            <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5 text-orange-500" />
              <span>Your Personal Referral Code</span>
            </div>
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 font-mono font-bold text-sm">
              <span>{referralCode}</span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(referralCode);
                  setRefCopied(true);
                  window.setTimeout(() => setRefCopied(false), 1800);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-orange-600 text-white text-[11px] font-sans font-semibold cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>{refCopied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          <form
            onSubmit={handleClaimRef}
            className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-2"
          >
            <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-orange-500" />
              <span>Redeem a Friend&apos;s Referral Code</span>
            </div>
            {referredByCode ? (
              <p className="text-emerald-700 dark:text-emerald-400 font-medium">
                Redeemed code: <span className="font-mono">{referredByCode}</span> (+150 pts awarded)
              </p>
            ) : (
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={24}
                  value={friendRefInput}
                  onChange={(e) => setFriendRefInput(e.target.value)}
                  placeholder="Enter code (e.g. VG-KENYA25)"
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 font-mono uppercase"
                />
                <button
                  type="submit"
                  disabled={busy || !onClaimReferralCode || !friendRefInput.trim()}
                  className="px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 text-white font-semibold disabled:opacity-50 cursor-pointer"
                >
                  Apply
                </button>
              </div>
            )}
          </form>

          <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-2">
            <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-orange-500" />
              <span>Travel Blogger &amp; Agent Affiliate Link</span>
            </div>
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
              <span className="font-mono text-[11px] truncate">
                https://voyaglobal.app/?aff={referralCode}
              </span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(`https://voyaglobal.app/?aff=${referralCode}`);
                  setAffCopied(true);
                  window.setTimeout(() => setAffCopied(false), 1800);
                }}
                className="px-2.5 py-1 rounded border border-neutral-200 dark:border-orange-500/25 text-[11px] font-semibold cursor-pointer shrink-0"
              >
                {affCopied ? 'Copied' : 'Share Link'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Payment Modal for Membership or Travel Pass */}
      {checkoutTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Complete Membership or Pass Payment"
        >
          <div className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-neutral-200 dark:border-orange-500/20 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  {checkoutTarget.kind === 'plan'
                    ? `Activate ${checkoutTarget.plan.name}`
                    : checkoutTarget.kind === 'hotel_insider'
                      ? 'Activate Hotels Insider ($5/mo)'
                      : checkoutTarget.kind === 'trip_pass'
                        ? checkoutTarget.title
                        : checkoutTarget.pass.title}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {checkoutTarget.kind === 'plan'
                    ? `${billingCycle === 'annual' ? 'Annual' : 'Monthly'} membership · Instant activation`
                    : checkoutTarget.kind === 'hotel_insider'
                      ? '30-day access to top-rated Insider Hotels & member rates'
                      : checkoutTarget.kind === 'trip_pass'
                        ? `${checkoutTarget.days}-day Zero-Fee & Offline Pro unlock`
                        : 'Instant digital travel pass issued to your account'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutTarget(null)}
                aria-label="Close payment modal"
                className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmCheckout} className="p-5 space-y-4">
              <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-orange-500/20 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-600 dark:text-neutral-400">
                    Total Due Today
                  </span>
                  <span className="font-mono text-lg font-bold text-neutral-950 dark:text-white tabular-nums">
                    ${checkoutTarget.amountUsd.toFixed(2)} USD (≈ KES {Math.round(checkoutTarget.amountUsd * 129.5).toLocaleString()})
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-neutral-500 dark:text-neutral-400">
                    Auto-Routed Recipient
                  </span>
                  <span
                    className={`font-mono font-semibold ${
                      upgradePayoutChannel === 'paypal'
                        ? 'text-blue-700 dark:text-blue-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {activeRecipientLabel}
                  </span>
                </div>
              </div>

              <PaymentMethodSelector
                value={paymentState}
                onChange={setPaymentState}
                includeWallet={true}
                walletBalanceUsd={walletBalanceUsd}
                amountUsd={checkoutTarget.amountUsd}
                savedMpesaPhone={defaultMpesaPhone}
              />

              {checkoutTarget.kind === 'plan' && (
                <label className="flex items-center gap-2 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoRenewChoice}
                    onChange={(e) => setAutoRenewChoice(e.target.checked)}
                    className="accent-orange-600 cursor-pointer"
                  />
                  <span>
                    Automatically renew &amp; keep upgraded tier active ({billingCycle})
                  </span>
                </label>
              )}

              {stkProgress && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/35 text-xs text-emerald-800 dark:text-emerald-300">
                  {stkProgress}
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-500/35 text-xs text-red-700 dark:text-red-300"
                >
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCheckoutTarget(null)}
                  className="px-4 py-2 rounded-xl border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {busy
                    ? 'Authorizing Payment...'
                    : `Pay $${checkoutTarget.amountUsd.toFixed(2)}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
