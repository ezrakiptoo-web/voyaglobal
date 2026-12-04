import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Backpack,
  BatteryCharging,
  Binoculars,
  BookOpenCheck,
  Briefcase,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  Coins,
  FileCheck2,
  Gift,
  Headphones,
  HeartHandshake,
  Leaf,
  LifeBuoy,
  MapPin,
  Mic,
  Navigation,
  Phone,
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Sun,
  Tag,
  Trash2,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import {
  AIRPORT_ARRIVAL_GUIDES,
  CURATED_ROAD_CLOSURE_ALERTS,
  CURATED_WILDLIFE_SIGHTINGS,
  ENTRY_REQUIREMENT_GUIDES,
  EXCLUSIVE_PARTNER_DEALS,
  LOST_FOUND_PLAYBOOKS,
  PASSPORT_ORIGIN_OPTIONS,
  SOUVENIR_MARKETPLACE_ITEMS,
} from '../data/coveredHubData';
import {
  CITY_POWER_PROFILES,
  ESSENTIAL_FACILITIES,
  LOCAL_BUSINESS_SPOTLIGHTS,
} from '../data/discoveryPassportData';
import {
  BEST_MONTH_AND_CITY_INTEL,
  CONSERVATION_DONATION_CAUSES,
  CURATED_PRICE_REPORTS,
  WORSHIP_AND_REST_SPOTS,
} from '../data/verifiedNetworkData';
import type {
  AppTab,
  BookingRecord,
  BusinessPostRecord,
  BusinessProfileRecord,
  ExclusiveDealItem,
  LivePriceReportRecord,
  LostFoundItemKind,
  PassportOriginCode,
  PaymentMethodType,
  PlaceTransactionRecord,
  SouvenirProductItem,
  WildlifeSightingRecord,
} from '../types';
import type { FieldKitSubView } from './FieldToolkitHub';
import {
  VerifiedNetworkHub,
  type DirectTipPayload,
  type VerifiedRideBookingPayload,
} from './VerifiedNetworkHub';
import { CameraIdentifierPanel } from './CameraIdentifierModal';
import { PriceLensPanel } from './PriceLensPanel';
import { VoyaBagTagManager } from './VoyaBagTagManager';
import { InsuranceClaimHelper } from './InsuranceClaimHelper';
import {
  PaymentMethodSelector,
  createDefaultPaymentState,
  validateAndAuthorizePayment,
  type PaymentInputState,
} from './PaymentMethodSelector';

export type CoveredPillar = 'before' | 'network' | 'travel' | 'save' | 'responsible';

export interface CoveredPurchasePayload {
  kind: 'deal' | 'souvenir' | 'gift_voucher';
  itemId: string;
  title: string;
  merchantOrPartner: string;
  cityId: string;
  city: string;
  country: string;
  basePriceUsd: number;
  pointsToRedeem: number;
  finalPaidUsd: number;
  installmentPlan?: 'full' | '3-pay';
  paymentMethod: PaymentMethodType;
  paymentSummary: string;
  receiptCode: string;
}

interface CoveredHubProps {
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  currentUserUid: string;
  isAdmin: boolean;
  walletBalanceUsd: number;
  rewardsPoints: number;
  referralCode?: string;
  defaultMpesaPhone?: string;
  ecoCarbonSavedKg: number;
  businesses: BusinessProfileRecord[];
  businessPosts: BusinessPostRecord[];
  bookings: BookingRecord[];
  transactions?: PlaceTransactionRecord[];
  travelerName?: string;
  wildlifeSightings: WildlifeSightingRecord[];
  livePriceReports: LivePriceReportRecord[];
  onCreateWildlifeSighting: (payload: {
    cityId: string;
    species: string;
    locationZone: string;
    countObserved: number;
    authorRole: 'ranger' | 'guide' | 'traveler';
    notes: string;
    safetyTip: string;
  }) => Promise<void>;
  onDeleteWildlifeSighting: (sightingId: string) => Promise<void>;
  onCreatePriceReport: (payload: {
    cityId: string;
    category: 'taxi' | 'food' | 'tour' | 'souvenir' | 'sim';
    itemName: string;
    paidUsd: number;
    localPriceLabel: string;
    verdict: 'fair' | 'overcharged' | 'bargain';
    notes: string;
  }) => Promise<void>;
  onDeletePriceReport: (reportId: string) => Promise<void>;
  onBookVerifiedNetwork: (payload: VerifiedRideBookingPayload) => Promise<void>;
  onSendDirectTip: (payload: DirectTipPayload) => Promise<void>;
  onDonateConservation: (payload: {
    causeId: string;
    causeTitle: string;
    amountUsd: number;
  }) => Promise<void>;
  onLogScannedReceipt?: (payload: {
    merchantName: string;
    estimatedUsd: number;
    categoryKey: 'lodging' | 'transport' | 'dining' | 'activities';
    summaryNote: string;
  }) => Promise<void>;
  onPurchaseCoveredItem: (payload: CoveredPurchasePayload) => Promise<void>;
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
  onNavigateTab: (tab: AppTab) => void;
  onOpenFieldKit: (subView: FieldKitSubView) => void;
  initialPillar?: CoveredPillar;
  bagTagPassActive?: boolean;
  onOpenBagTagPass?: () => void;
  onSimulateFinderScan?: (token: string) => void;
  onOpenRescue: () => void;
  onOpenVoiceAssistant: () => void;
}

const PILLARS: Array<{
  id: CoveredPillar;
  label: string;
  subtitle: string;
}> = [
  { id: 'before', label: 'Before You Go', subtitle: 'Visas, Best Month, Packing & Departure' },
  { id: 'network', label: 'Drivers, Guides & Checker', subtitle: 'Verified Rides, Flight Sync & Scam Check' },
  { id: 'travel', label: 'While You Travel', subtitle: 'Live Prices, Wildlife, Camera ID & Quiet Spots' },
  { id: 'save', label: 'Save, Rewards & Donate', subtitle: 'Loyalty, Deals, Gift Vouchers & Conservation' },
  { id: 'responsible', label: 'Travel Responsibly', subtitle: 'Eco, Volunteer, Lost & Found, Mediation' },
];

export function CoveredHub({
  selectedCityId,
  onSelectCity,
  currentUserUid,
  isAdmin,
  walletBalanceUsd,
  rewardsPoints,
  referralCode = 'VG-TRAVEL',
  defaultMpesaPhone = '',
  ecoCarbonSavedKg,
  businesses,
  businessPosts,
  bookings,
  transactions = [],
  travelerName = 'Traveler',
  wildlifeSightings,
  livePriceReports,
  onCreateWildlifeSighting,
  onDeleteWildlifeSighting,
  onCreatePriceReport,
  onDeletePriceReport,
  onBookVerifiedNetwork,
  onSendDirectTip,
  onDonateConservation,
  onLogScannedReceipt,
  onPurchaseCoveredItem,
  onDirectionsTo,
  onNavigateTab,
  onOpenFieldKit,
  initialPillar = 'before',
  bagTagPassActive = false,
  onOpenBagTagPass,
  onSimulateFinderScan,
  onOpenRescue,
  onOpenVoiceAssistant,
}: CoveredHubProps) {
  const [activePillar, setActivePillar] = useState<CoveredPillar>(initialPillar);
  useEffect(() => {
    setActivePillar(initialPillar);
  }, [initialPillar]);
  const [passportOrigin, setPassportOrigin] = useState<PassportOriginCode>('US');
  const [packSeason, setPackSeason] = useState<'dry' | 'rainy' | 'cool'>('dry');
  const [showAllCitiesFeed, setShowAllCitiesFeed] = useState(false);

  // Before You Go: Business mode, Free-Time Matcher & Departure Checklist
  const [businessTravelMode, setBusinessTravelMode] = useState(false);
  const [freeTimeMins, setFreeTimeMins] = useState<30 | 90 | 180>(90);
  const [departureChecks, setDepartureChecks] = useState<Record<string, boolean>>({
    checkout: false,
    vat_refund: false,
    passport_esim: false,
    airport_buffer: false,
  });

  // Live Fair Price Feed form
  const [priceFormOpen, setPriceFormOpen] = useState(false);
  const [prItemName, setPrItemName] = useState('');
  const [prCategory, setPrCategory] = useState<'taxi' | 'food' | 'tour' | 'souvenir' | 'sim'>('taxi');
  const [prPaidUsd, setPrPaidUsd] = useState(15);
  const [prLocalLabel, setPrLocalLabel] = useState('');
  const [prVerdict, setPrVerdict] = useState<'fair' | 'overcharged' | 'bargain'>('fair');
  const [prNotes, setPrNotes] = useState('');
  const [submittingPrice, setSubmittingPrice] = useState(false);

  // Open Now & Worship/Rest filter
  const [openStatusOnly, setOpenStatusOnly] = useState(false);

  // Wildlife form state
  const [sightingFormOpen, setSightingFormOpen] = useState(false);
  const [speciesInput, setSpeciesInput] = useState('');
  const [zoneInput, setZoneInput] = useState('');
  const [countInput, setCountInput] = useState(2);
  const [roleInput, setRoleInput] = useState<'guide' | 'traveler' | 'ranger'>('guide');
  const [notesInput, setNotesInput] = useState('');
  const [safetyTipInput, setSafetyTipInput] = useState('Keep safe distance & avoid flash photography.');
  const [submittingSighting, setSubmittingSighting] = useState(false);

  // Lost & Found tab
  const [lostKind, setLostKind] = useState<LostFoundItemKind>('passport');

  // Conservation donation & Installments
  const [donationBusyId, setDonationBusyId] = useState<string | null>(null);
  const [donationStatus, setDonationStatus] = useState<string | null>(null);
  const [installmentPlan, setInstallmentPlan] = useState<'full' | '3-pay'>('full');

  // Checkout drawer state (Deals, Souvenirs & Gift Vouchers)
  const [checkoutTarget, setCheckoutTarget] = useState<{
    kind: 'deal' | 'souvenir' | 'gift_voucher';
    id: string;
    title: string;
    merchant: string;
    cityId: string;
    city: string;
    country: string;
    priceUsd: number;
    note: string;
  } | null>(null);
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [paymentState, setPaymentState] = useState<PaymentInputState>(() =>
    createDefaultPaymentState({
      defaultMethod: 'wallet',
      mpesaPhone: defaultMpesaPhone,
    })
  );
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  const activeCity = useMemo(
    () => GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0],
    [selectedCityId]
  );

  const entryGuide = useMemo(
    () =>
      ENTRY_REQUIREMENT_GUIDES.find((g) => g.cityId === activeCity.id) ||
      ENTRY_REQUIREMENT_GUIDES[0],
    [activeCity.id]
  );
  const originRule = entryGuide.byOrigin[passportOrigin];

  const airportGuide = useMemo(
    () =>
      AIRPORT_ARRIVAL_GUIDES.find((a) => a.cityId === activeCity.id) ||
      AIRPORT_ARRIVAL_GUIDES[0],
    [activeCity.id]
  );

  const cityPower =
    CITY_POWER_PROFILES[activeCity.id] || CITY_POWER_PROFILES['nairobi'];
  const cityIntel =
    BEST_MONTH_AND_CITY_INTEL[activeCity.id] || BEST_MONTH_AND_CITY_INTEL['nairobi'];

  const loyaltyTier = useMemo(() => {
    if (rewardsPoints >= 2500) return { name: 'Platinum Nomad', nextThreshold: 5000, perk: 'VIP Concierge Priority + 15% Craft Bonus' };
    if (rewardsPoints >= 1000) return { name: 'Gold Explorer', nextThreshold: 2500, perk: 'Lounge Discounts + Early Deal Access' };
    if (rewardsPoints >= 300) return { name: 'Silver Navigator', nextThreshold: 1000, perk: 'Free Audio Packs + Priority Support' };
    return { name: 'Bronze Traveler', nextThreshold: 300, perk: 'Earn points on every booking & photo review' };
  }, [rewardsPoints]);

  const mergedPriceReports = useMemo(() => {
    const combined = [...livePriceReports, ...CURATED_PRICE_REPORTS];
    const filtered = showAllCitiesFeed
      ? combined
      : combined.filter((p) => p.cityId === activeCity.id);
    return filtered.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [activeCity.id, livePriceReports, showAllCitiesFeed]);

  const worshipAndRestSpots = useMemo(() => {
    const list = WORSHIP_AND_REST_SPOTS.filter((s) => s.cityId === activeCity.id);
    return list.length > 0 ? list : WORSHIP_AND_REST_SPOTS.slice(0, 2);
  }, [activeCity.id]);

  const quickPackEssentials = useMemo(() => {
    const base = [
      `Passport (valid per ${entryGuide.destinationCountry} rule)`,
      `Universal adapter for ${cityPower.plugTypes} (${cityPower.voltage})`,
      cityPower.waterDrinkable
        ? 'Refillable stainless water bottle (tap safe)'
        : 'Filtered bottle / Oral rehydration sachets',
      'Offline NaviaGlobal city pack & eSIM QR backup',
    ];
    if (packSeason === 'rainy') {
      return [
        ...base,
        'Packable waterproof shell & quick-dry shoes',
        'Dry pouch for passport & electronics',
      ];
    }
    if (packSeason === 'cool') {
      return [
        ...base,
        'Merino base layer & compact insulated jacket',
        'Moisturizer & windproof scarf',
      ];
    }
    return [
      ...base,
      'Breathable UV linen shirts & polarized sunglasses',
      'Reef-safe SPF 50 sunscreen & walking socks',
    ];
  }, [cityPower, entryGuide.destinationCountry, packSeason]);

  const mergedWildlife = useMemo(() => {
    const combined = [...wildlifeSightings, ...CURATED_WILDLIFE_SIGHTINGS];
    const filtered = showAllCitiesFeed
      ? combined
      : combined.filter((w) => w.cityId === activeCity.id);
    return filtered.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [activeCity.id, showAllCitiesFeed, wildlifeSightings]);

  const utilityFacilities = useMemo(
    () =>
      ESSENTIAL_FACILITIES.filter(
        (f) =>
          f.cityId === activeCity.id &&
          (f.category === 'charging' || f.category === 'wifi' || f.category === 'atm')
      ),
    [activeCity.id]
  );

  const cityRoadAlerts = useMemo(
    () => CURATED_ROAD_CLOSURE_ALERTS.filter((a) => a.cityId === activeCity.id),
    [activeCity.id]
  );

  const partnerOfferDeals = useMemo<ExclusiveDealItem[]>(() => {
    return businessPosts
      .filter((p) => p.adStatus === 'active' && p.postKind === 'offer')
      .map((p) => {
        const biz = businesses.find((b) => b.id === p.businessId);
        const dealUsd =
          typeof p.offerPriceUsd === 'number' && p.offerPriceUsd > 0
            ? p.offerPriceUsd
            : 45;
        return {
          id: `biz-deal-${p.id}`,
          cityId: p.cityId,
          city: p.city,
          partnerName: p.companyName,
          title: p.title,
          description: p.body,
          categoryLabel: p.promoCode ? `Partner Offer · ${p.promoCode}` : 'Partner Offer',
          originalPriceUsd: Number((dealUsd * 1.3).toFixed(0)),
          dealPriceUsd: dealUsd,
          expiresWindow: 'Verified Partner Release',
          spotsLeft: 4,
          imageSrc:
            EXCLUSIVE_PARTNER_DEALS.find((d) => d.cityId === p.cityId)?.imageSrc ||
            EXCLUSIVE_PARTNER_DEALS[0].imageSrc,
          communityGiveback: biz?.communityGivebackNote,
        };
      });
  }, [businessPosts, businesses]);

  const displayedDeals = useMemo(() => {
    const all = [...partnerOfferDeals, ...EXCLUSIVE_PARTNER_DEALS];
    return showAllCitiesFeed
      ? all
      : all.filter((d) => d.cityId === activeCity.id);
  }, [activeCity.id, partnerOfferDeals, showAllCitiesFeed]);

  const displayedSouvenirs = useMemo<SouvenirProductItem[]>(() => {
    return showAllCitiesFeed
      ? SOUVENIR_MARKETPLACE_ITEMS
      : [
          ...SOUVENIR_MARKETPLACE_ITEMS.filter((s) => s.cityId === activeCity.id),
          ...SOUVENIR_MARKETPLACE_ITEMS.filter((s) => s.cityId !== activeCity.id).slice(0, 3),
        ];
  }, [activeCity.id, showAllCitiesFeed]);

  const communityPartners = useMemo(() => {
    const live = businesses.filter((b) => Boolean(b.communityTourismBadge));
    const curated = LOCAL_BUSINESS_SPOTLIGHTS.filter(
      (s) => s.cityId === activeCity.id
    );
    return { live, curated };
  }, [activeCity.id, businesses]);

  const activeLostPlaybook = useMemo(
    () =>
      LOST_FOUND_PLAYBOOKS.find((p) => p.kind === lostKind) ||
      LOST_FOUND_PLAYBOOKS[0],
    [lostKind]
  );

  const openCheckout = (target: typeof checkoutTarget) => {
    setCheckoutTarget(target);
    setRedeemPoints(false);
    setInstallmentPlan('full');
    setCheckoutError(null);
    setPaymentState(
      createDefaultPaymentState({
        defaultMethod: 'wallet',
        mpesaPhone: defaultMpesaPhone,
      })
    );
  };

  const maxRedeemablePoints = useMemo(() => {
    if (!checkoutTarget) return 0;
    const maxForPrice = Math.floor(checkoutTarget.priceUsd * 100);
    return Math.max(0, Math.min(rewardsPoints, maxForPrice));
  }, [checkoutTarget, rewardsPoints]);

  const pointsApplied = redeemPoints ? maxRedeemablePoints : 0;
  const pointsDiscountUsd = Number((pointsApplied / 100).toFixed(2));
  const netAfterPointsUsd = checkoutTarget
    ? Number(Math.max(0, checkoutTarget.priceUsd - pointsDiscountUsd).toFixed(2))
    : 0;
  const finalPayableUsd =
    checkoutTarget && installmentPlan === '3-pay' && netAfterPointsUsd >= 30
      ? Number((netAfterPointsUsd / 3).toFixed(2))
      : netAfterPointsUsd;

  const handleSubmitSighting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!speciesInput.trim() || !zoneInput.trim()) return;
    setSubmittingSighting(true);
    try {
      await onCreateWildlifeSighting({
        cityId: activeCity.id,
        species: speciesInput.trim(),
        locationZone: zoneInput.trim(),
        countObserved: Math.max(1, Math.min(500, Math.round(countInput || 1))),
        authorRole: roleInput,
        notes: notesInput.trim() || `Spotted cleanly near ${zoneInput.trim()}.`,
        safetyTip:
          safetyTipInput.trim() || 'Maintain respectful wildlife viewing distance.',
      });
      setSpeciesInput('');
      setZoneInput('');
      setCountInput(2);
      setNotesInput('');
      setSightingFormOpen(false);
    } finally {
      setSubmittingSighting(false);
    }
  };

  const handleConfirmPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutTarget) return;
    setCheckoutError(null);
    setCheckoutBusy(true);

    try {
      let receiptCode = `RWD-${Date.now().toString().slice(-6)}`;
      let paymentSummary = 'Redeemed 100% with Navia Rewards Points';

      if (finalPayableUsd > 0) {
        const authRes = await validateAndAuthorizePayment(
          paymentState,
          finalPayableUsd,
          checkoutTarget.title,
          walletBalanceUsd
        );
        receiptCode = authRes.receiptCode || receiptCode;
        paymentSummary = `${authRes.providerLabel} · ${authRes.maskedAccount}`;
      }

      await onPurchaseCoveredItem({
        kind: checkoutTarget.kind,
        itemId: checkoutTarget.id,
        title: checkoutTarget.title,
        merchantOrPartner: checkoutTarget.merchant,
        cityId: checkoutTarget.cityId,
        city: checkoutTarget.city,
        country: checkoutTarget.country,
        basePriceUsd: checkoutTarget.priceUsd,
        pointsToRedeem: pointsApplied,
        finalPaidUsd: finalPayableUsd,
        installmentPlan: netAfterPointsUsd >= 30 ? installmentPlan : 'full',
        paymentMethod: paymentState.method,
        paymentSummary,
        receiptCode,
      });
      setCheckoutTarget(null);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleSubmitPriceReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prItemName.trim()) return;
    setSubmittingPrice(true);
    try {
      await onCreatePriceReport({
        cityId: activeCity.id,
        category: prCategory,
        itemName: prItemName.trim(),
        paidUsd: Math.max(0.5, Number(prPaidUsd) || 1),
        localPriceLabel: prLocalLabel.trim() || `$${Number(prPaidUsd || 1).toFixed(2)}`,
        verdict: prVerdict,
        notes: prNotes.trim() || 'Logged live by traveler in NaviaGlobal.',
      });
      setPrItemName('');
      setPrLocalLabel('');
      setPrNotes('');
      setPriceFormOpen(false);
    } finally {
      setSubmittingPrice(false);
    }
  };

  const handleCauseDonate = async (causeId: string, causeTitle: string, amountUsd: number) => {
    setDonationBusyId(causeId);
    setDonationStatus(null);
    try {
      await onDonateConservation({ causeId, causeTitle, amountUsd });
      setDonationStatus(`Donated $${amountUsd.toFixed(2)} to ${causeTitle} (+${amountUsd * 15} Rewards pts credited).`);
    } catch (err) {
      setDonationStatus(err instanceof Error ? err.message : 'Could not complete conservation donation.');
    } finally {
      setDonationBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Unified Header Banner & Metrics Strip */}
      <section className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <span>All-In-One Travel Coverage</span>
              <span aria-hidden="true">·</span>
              <span>{activeCity.city}, {activeCity.country}</span>
              <span aria-hidden="true">·</span>
              <span>$0.00 Hidden Surcharges</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-neutral-950 dark:text-white tracking-tight text-balance">
              More Ways NaviaGlobal Has You Covered
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Border rules and fair airport arrival pricing before takeoff, wildlife and USB-C charging spots on the ground, rewards and fair-trade crafts, and step-by-step recovery if plans go sideways.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={activeCity.id}
              onChange={(e) => onSelectCity(e.target.value)}
              aria-label="Select destination hub"
              className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/30 bg-neutral-50 dark:bg-black text-xs font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer"
            >
              {GLOBAL_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.city} ({c.country})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onOpenVoiceAssistant}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Voice Assistant</span>
            </button>
          </div>
        </div>

        {/* 4-Column Tabular KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-neutral-100 dark:border-orange-500/15">
          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200/80 dark:border-neutral-800">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Rewards Balance
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-neutral-950 dark:text-white tabular-nums">
              {rewardsPoints.toLocaleString()} pts
            </div>
            <div className="text-[11px] text-orange-600 dark:text-orange-400 tabular-nums">
              Worth ${(rewardsPoints / 100).toFixed(2)} USD credit
            </div>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200/80 dark:border-neutral-800">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Arrival Airport ({airportGuide.airportCode})
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-neutral-950 dark:text-white tabular-nums">
              {airportGuide.officialTransportOptions[0]?.fairFareRange.split('(')[0].trim()}
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
              SIM guide: {airportGuide.simFairPriceUsd.split('(')[0].trim()}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200/80 dark:border-neutral-800">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Wildlife &amp; Utilities
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-neutral-950 dark:text-white tabular-nums">
              {mergedWildlife.length} sightings · {utilityFacilities.length} spots
            </div>
            <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
              Charging, Wi-Fi &amp; ATMs mapped
            </div>
          </div>

          <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200/80 dark:border-neutral-800">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Eco Carbon Saved
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-neutral-950 dark:text-white tabular-nums">
              {ecoCarbonSavedKg.toFixed(1)} kg CO2
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {communityPartners.live.length + communityPartners.curated.length} community partners
            </div>
          </div>
        </div>

        {/* Sub-Navigation Pillar Switcher */}
        <div
          role="tablist"
          aria-label="Travel coverage sections"
          className="flex items-center gap-1.5 p-1 rounded-xl bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-orange-500/20 overflow-x-auto"
        >
          {PILLARS.map((pillar) => {
            const active = activePillar === pillar.id;
            return (
              <button
                key={pillar.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActivePillar(pillar.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-neutral-900 text-orange-600 dark:text-orange-400 shadow-2xs border border-orange-200 dark:border-orange-500/35'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white border border-transparent'
                }`}
              >
                {pillar.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* PILLAR 1: BEFORE YOU GO */}
      {activePillar === 'before' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Entry Requirements Checker */}
            <section className="lg:col-span-7 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                    Entry Requirements Checker
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Visa, vaccination, passport validity &amp; customs rules for {entryGuide.destinationCountry}
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 text-xs">
                  <span className="text-neutral-500 dark:text-neutral-400">Your Passport:</span>
                  <select
                    value={passportOrigin}
                    onChange={(e) => setPassportOrigin(e.target.value as PassportOriginCode)}
                    className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/30 bg-neutral-50 dark:bg-black text-xs font-semibold text-neutral-900 dark:text-white cursor-pointer"
                  >
                    {PASSPORT_ORIGIN_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Visa Requirement
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-orange-600 dark:text-orange-400">
                    {originRule.visaStatus}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Maximum Stay
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-neutral-950 dark:text-white tabular-nums">
                    {originRule.maxStayLabel}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Official Government Fee
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-neutral-950 dark:text-white tabular-nums">
                    {originRule.feeLabel}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-1">
                  <div className="font-semibold text-neutral-900 dark:text-white">
                    Processing &amp; Validity Rule
                  </div>
                  <p className="text-neutral-600 dark:text-neutral-300">
                    {originRule.processingNote}
                  </p>
                  <p className="text-neutral-500 dark:text-neutral-400">
                    Passport minimum: {entryGuide.passportValidityRule}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-1.5">
                    <div className="font-semibold text-neutral-900 dark:text-white">
                      Vaccination &amp; Health Notes
                    </div>
                    <ul className="space-y-1 text-neutral-600 dark:text-neutral-300">
                      {entryGuide.vaccineRules.map((v) => (
                        <li key={v}>· {v}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 space-y-1.5">
                    <div className="font-semibold text-neutral-900 dark:text-white">
                      Customs Allowances &amp; Limits
                    </div>
                    <ul className="space-y-1 text-neutral-600 dark:text-neutral-300">
                      {entryGuide.customsAllowances.map((c) => (
                        <li key={c}>· {c}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="p-3 rounded-lg border border-amber-300 dark:border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/25 text-amber-950 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Border Alert:</strong> {entryGuide.prohibitedItemsNote}
                  </span>
                </div>
              </div>
            </section>

            {/* Season-Aware Smart Packing Preview */}
            <section className="lg:col-span-5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                      Smart Packing List
                    </h2>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Built for {activeCity.city} · Plugs {cityPower.plugTypes} · {cityPower.voltage}
                    </p>
                  </div>
                  <Backpack className="w-5 h-5 text-orange-500 shrink-0" />
                </div>

                <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                  {(
                    [
                      { id: 'dry', label: 'Dry / Warm' },
                      { id: 'rainy', label: 'Rainy / Monsoon' },
                      { id: 'cool', label: 'Cool / Winter' },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setPackSeason(s.id)}
                      className={`flex-1 py-1.5 px-2 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        packSeason === s.id
                          ? 'bg-white dark:bg-neutral-900 text-orange-600 dark:text-orange-400 shadow-2xs'
                          : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2 text-xs">
                  {quickPackEssentials.map((item) => (
                    <div
                      key={item}
                      className="flex items-start gap-2 p-2.5 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200/80 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Best season: {activeCity.bestSeason}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab('vault')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>Generate Full Checklist in Vault</span>
                </button>
              </div>
            </section>
          </div>

          {/* Airport Arrival Guide */}
          <section className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <PlaneLanding className="w-4 h-4 text-orange-500" />
                  <span>Airport Arrival Guide · {airportGuide.airportName}</span>
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Verified SIM booths, fair ATM currency withdrawal strategy, and scam-free hotel transfers
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenFieldKit('wifi')}
                className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/30 hover:border-orange-500 text-xs font-semibold text-neutral-900 dark:text-neutral-100 cursor-pointer whitespace-nowrap"
              >
                Buy Instant eSIM Before Landing
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 space-y-1.5">
                <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-orange-500" />
                  <span>Where to Buy Local SIM · {airportGuide.simFairPriceUsd}</span>
                </div>
                <p className="text-neutral-600 dark:text-neutral-300">
                  {airportGuide.simCounterLocation}
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 space-y-1.5">
                <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-orange-500" />
                  <span>Fair FX &amp; Airport ATM Rules</span>
                </div>
                <p className="text-neutral-600 dark:text-neutral-300">
                  {airportGuide.fxAtmAdvice}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                    <th className="py-2 pr-4 font-semibold">Official Airport Transport</th>
                    <th className="py-2 pr-4 font-semibold">Exact Pickup Location</th>
                    <th className="py-2 pr-4 font-semibold">Fair Fare Range</th>
                    <th className="py-2 pr-4 font-semibold">Time</th>
                    <th className="py-2 font-semibold">Scam / Overcharge Defense</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {airportGuide.officialTransportOptions.map((opt) => (
                    <tr key={opt.mode}>
                      <td className="py-2.5 pr-4 font-semibold text-neutral-950 dark:text-white">
                        {opt.mode}
                      </td>
                      <td className="py-2.5 pr-4 text-neutral-600 dark:text-neutral-300">
                        {opt.pickupPoint}
                      </td>
                      <td className="py-2.5 pr-4 font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                        {opt.fairFareRange}
                      </td>
                      <td className="py-2.5 pr-4 text-neutral-600 dark:text-neutral-300 tabular-nums whitespace-nowrap">
                        {opt.durationMins}
                      </td>
                      <td className="py-2.5 text-amber-800 dark:text-amber-300">
                        {opt.avoidTrapNote}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Sunrise/Golden Hour, Jet Lag, Advisory + Business Mode & Free-Time Matcher */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-6 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                    <Sun className="w-4 h-4 text-orange-500" />
                    <span>Golden Hour, Jet Lag &amp; Official Advisory</span>
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {cityIntel.officialAdvisoryLevel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBusinessTravelMode((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    businessTravelMode
                      ? 'border-orange-500 bg-orange-600 text-white'
                      : 'border-neutral-200 dark:border-orange-500/25 text-neutral-800 dark:text-neutral-200'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  <span>Business Mode: {businessTravelMode ? 'ON' : 'OFF'}</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Sunrise / Sunset</div>
                  <div className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                    {cityIntel.sunriseLocal} / {cityIntel.sunsetLocal}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Golden Hour</div>
                  <div className="font-mono font-bold text-orange-600 dark:text-orange-400 tabular-nums mt-0.5">
                    {cityIntel.goldenHourEvening}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">UTC Offset / Fuel</div>
                  <div className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                    UTC{cityIntel.jetLagFromUtcHours >= 0 ? `+${cityIntel.jetLagFromUtcHours}` : cityIntel.jetLagFromUtcHours} · ${cityIntel.fuelPricePerLiterUsd}/L
                  </div>
                </div>
              </div>

              {businessTravelMode && (
                <div className="p-3 rounded-lg border border-orange-300 dark:border-orange-500/35 bg-orange-50/60 dark:bg-orange-950/20 text-xs space-y-1">
                  <div className="font-bold text-neutral-950 dark:text-white">
                    Business Traveler Mode Active
                  </div>
                  <p className="text-neutral-600 dark:text-neutral-300">
                    Prioritizing high-speed coworking Wi-Fi hotspots, airport fast-track lounge vouchers, VAT-compliant invoice exports in Wallet, and quiet transit routes.
                  </p>
                </div>
              )}

              {/* Free-Time Matcher */}
              <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-orange-500" />
                    <span>Free-Time Matcher · Got spare hours between check-in &amp; flight?</span>
                  </span>
                  <div className="flex gap-1">
                    {([30, 90, 180] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setFreeTimeMins(m)}
                        className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                          freeTimeMins === m
                            ? 'bg-orange-600 text-white'
                            : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300'
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 p-2.5 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                  {freeTimeMins === 30
                    ? `30-min micro-slot in ${activeCity.city}: Grab local coffee near ${activeCity.highlights[0] || 'City Center'} or sync offline audio guide.`
                    : freeTimeMins === 90
                      ? `90-min slot: Drop luggage in a verified locker & run a self-guided audio walk around ${activeCity.highlights[1] || activeCity.highlights[0] || 'Old Quarter'}.`
                      : `3-hour layover/gap: Book a verified fixed-rate round-trip driver + quick culinary market tasting before sunset golden hour (${cityIntel.goldenHourEvening}).`}
                </p>
              </div>
            </section>

            {/* Interactive Departure Checklist */}
            <section className="lg:col-span-6 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                    <PlaneTakeoff className="w-4 h-4 text-orange-500" />
                    <span>Departure Day Checklist · {activeCity.city}</span>
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {cityIntel.borderCheckpointNote}
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                {[
                  { id: 'checkout', label: 'Hotel key return, safe check & settle local city tourism tax receipt' },
                  { id: 'vat_refund', label: `Bring receipts + passport to ${airportGuide.airportCode} VAT / Tax-Free stamp counter BEFORE checking bags` },
                  { id: 'passport_esim', label: 'Download offline Vault boarding passes & confirm home eSIM switch-over' },
                  { id: 'airport_buffer', label: `Confirm fixed-price airport pickup buffer (arrive ${airportGuide.airportCode} 2.5h–3h prior)` },
                ].map((item) => (
                  <label
                    key={item.id}
                    className="flex items-start gap-2.5 p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(departureChecks[item.id])}
                      onChange={() =>
                        setDepartureChecks((prev) => ({
                          ...prev,
                          [item.id]: !prev[item.id],
                        }))
                      }
                      className="mt-0.5 accent-orange-600 cursor-pointer"
                    />
                    <span
                      className={
                        departureChecks[item.id]
                          ? 'line-through text-neutral-400'
                          : 'text-neutral-800 dark:text-neutral-200'
                      }
                    >
                      {item.label}
                    </span>
                  </label>
                ))}
              </div>

              <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap justify-between items-center gap-2 text-xs">
                <span className="text-neutral-500 dark:text-neutral-400">
                  Need a flight-tracked airport drop-off?
                </span>
                <button
                  type="button"
                  onClick={() => setActivePillar('network')}
                  className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
                >
                  Open Verified Drivers →
                </button>
              </div>
            </section>
          </div>

          {/* 12-Month Best-Month Planner Strip */}
          <section className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-orange-500" />
                  <span>12-Month Best-Time Planner · {activeCity.city}</span>
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Weather comfort score, crowd density, hotel price tier &amp; cultural festivals year-round
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 text-xs">
              {cityIntel.months.map((m) => (
                <div
                  key={m.month}
                  className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-1"
                >
                  <div className="flex items-center justify-between font-bold text-neutral-950 dark:text-white">
                    <span>{m.month}</span>
                    <span className="font-mono text-orange-600 dark:text-orange-400 tabular-nums">
                      {m.weatherScore}/100
                    </span>
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {m.weatherSummary}
                  </div>
                  <div className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300">
                    {m.crowdLevel} Crowd · {m.priceLevel} Price
                  </div>
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400 truncate" title={m.highlightEvent}>
                    {m.highlightEvent}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* PILLAR 2: VERIFIED DRIVERS, GUIDES, FLIGHT SYNC & SCAM CHECKER */}
      {activePillar === 'network' && (
        <VerifiedNetworkHub
          selectedCityId={activeCity.id}
          walletBalanceUsd={walletBalanceUsd}
          defaultMpesaPhone={defaultMpesaPhone}
          businesses={businesses}
          bookings={bookings}
          onBookVerifiedNetwork={onBookVerifiedNetwork}
          onSendDirectTip={onSendDirectTip}
        />
      )}

      {/* PILLAR 3: WHILE YOU TRAVEL */}
      {activePillar === 'travel' && (
        <div className="space-y-6">
          {/* Quick On-Trip Tools Deck */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <button
              type="button"
              onClick={() => onOpenFieldKit('audio')}
              className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 hover:border-orange-500 text-left space-y-1 cursor-pointer transition-colors"
            >
              <Headphones className="w-4 h-4 text-orange-500" />
              <div className="text-xs font-bold text-neutral-950 dark:text-white">
                Offline Audio Guides
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Geo tours · zero data needed
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenFieldKit('alerts')}
              className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 hover:border-orange-500 text-left space-y-1 cursor-pointer transition-colors"
            >
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <div className="text-xs font-bold text-neutral-950 dark:text-white">
                Live Road &amp; Weather Alerts
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {cityRoadAlerts.length} closures &amp; crowd notices
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('community')}
              className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 hover:border-orange-500 text-left space-y-1 cursor-pointer transition-colors"
            >
              <CalendarDays className="w-4 h-4 text-orange-500" />
              <div className="text-xs font-bold text-neutral-950 dark:text-white">
                Local Events Calendar
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Festivals, walks &amp; markets
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('vault')}
              className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 hover:border-orange-500 text-left space-y-1 cursor-pointer transition-colors"
            >
              <FileCheck2 className="w-4 h-4 text-orange-500" />
              <div className="text-xs font-bold text-neutral-950 dark:text-white">
                Digital Tickets Wallet
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Offline passes &amp; QR codes
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenRescue}
              className="p-3.5 rounded-xl border border-red-300 dark:border-red-500/35 bg-red-50/70 dark:bg-red-950/30 hover:border-red-500 text-left space-y-1 cursor-pointer transition-colors"
            >
              <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
              <div className="text-xs font-bold text-red-900 dark:text-red-200">
                One-Tap Rescue SOS
              </div>
              <div className="text-[11px] text-red-700 dark:text-red-300">
                GPS SMS &amp; {activeCity.emergency.police} local help
              </div>
            </button>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Wildlife Sightings Feed */}
            <section className="lg:col-span-7 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                    <Binoculars className="w-4 h-4 text-orange-500" />
                    <span>Wildlife Sightings Feed</span>
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Recent animal sightings verified by park rangers, field guides, and travelers
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAllCitiesFeed((prev) => !prev)}
                    className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 cursor-pointer whitespace-nowrap"
                  >
                    {showAllCitiesFeed ? `${activeCity.city} Only` : 'Show All Cities'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSightingFormOpen((v) => !v)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Report Sighting</span>
                  </button>
                </div>
              </div>

              {sightingFormOpen && (
                <form
                  onSubmit={handleSubmitSighting}
                  className="p-4 rounded-lg border border-orange-300 dark:border-orange-500/35 bg-neutral-50 dark:bg-black space-y-3 text-xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="block space-y-1 sm:col-span-2">
                      <span className="font-medium text-neutral-700 dark:text-neutral-300">
                        Species Seen *
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={speciesInput}
                        onChange={(e) => setSpeciesInput(e.target.value)}
                        placeholder="e.g. Black Rhino, Humpback Whale, Red Fox"
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-medium text-neutral-700 dark:text-neutral-300">
                        Reporter Role
                      </span>
                      <select
                        value={roleInput}
                        onChange={(e) =>
                          setRoleInput(e.target.value as 'ranger' | 'guide' | 'traveler')
                        }
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white cursor-pointer"
                      >
                        <option value="guide">Verified Guide</option>
                        <option value="ranger">Park Ranger</option>
                        <option value="traveler">Traveler</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <label className="block space-y-1 sm:col-span-2">
                      <span className="font-medium text-neutral-700 dark:text-neutral-300">
                        Park / Reserve / Trail Zone *
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={140}
                        value={zoneInput}
                        onChange={(e) => setZoneInput(e.target.value)}
                        placeholder={`Where in ${activeCity.city}?`}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-medium text-neutral-700 dark:text-neutral-300">
                        Count Observed
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={countInput}
                        onChange={(e) => setCountInput(Number(e.target.value) || 1)}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white tabular-nums"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="font-medium text-neutral-700 dark:text-neutral-300">
                        Observation Notes
                      </span>
                      <input
                        type="text"
                        maxLength={400}
                        value={notesInput}
                        onChange={(e) => setNotesInput(e.target.value)}
                        placeholder="Behavior, movement direction, light..."
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-medium text-neutral-700 dark:text-neutral-300">
                        Etiquette / Distance Tip
                      </span>
                      <input
                        type="text"
                        maxLength={240}
                        value={safetyTipInput}
                        onChange={(e) => setSafetyTipInput(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white"
                      />
                    </label>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSightingFormOpen(false)}
                      className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingSighting}
                      className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white font-semibold cursor-pointer"
                    >
                      {submittingSighting ? 'Posting...' : 'Publish Sighting'}
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {mergedWildlife.map((sighting) => {
                  const canDelete =
                    !sighting.isCurated &&
                    (sighting.authorUid === currentUserUid || isAdmin);
                  return (
                    <article key={sighting.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-xs text-neutral-500 dark:text-neutral-400">
                            <span>{sighting.city}</span>
                            <span aria-hidden="true"> · </span>
                            <span className="capitalize">{sighting.authorRole} Report</span>
                            <span aria-hidden="true"> · </span>
                            <span>{sighting.observedAtLabel}</span>
                          </div>
                          <h3 className="text-sm font-bold text-neutral-950 dark:text-white mt-0.5">
                            {sighting.species} ({sighting.countObserved} seen)
                          </h3>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onDirectionsTo(sighting.species, {
                                lat: sighting.lat,
                                lng: sighting.lng,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/30 hover:border-orange-500 text-[11px] font-semibold text-neutral-800 dark:text-neutral-100 cursor-pointer"
                          >
                            <Navigation className="w-3 h-3 text-orange-500" />
                            <span>Pin Spot</span>
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => void onDeleteWildlifeSighting(sighting.id)}
                              aria-label="Delete sighting"
                              className="p-1.5 rounded-md text-neutral-400 hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-neutral-600 dark:text-neutral-300">
                        <strong className="text-neutral-900 dark:text-neutral-100">
                          {sighting.locationZone}:
                        </strong>{' '}
                        {sighting.notes}
                      </p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                        Guide &amp; Safety Etiquette ({sighting.authorName}): {sighting.safetyTip}
                      </p>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Wi-Fi, ATM & Charging Spot Finder */}
            <section className="lg:col-span-5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                    <BatteryCharging className="w-4 h-4 text-emerald-500" />
                    <span>Wi-Fi, ATM &amp; Charging Spots</span>
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Verified outlets, safe cash ATMs &amp; high-speed Wi-Fi in {activeCity.city}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateTab('maps')}
                  className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/30 hover:border-orange-500 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap"
                >
                  Open Full Map
                </button>
              </div>

              <div className="space-y-2.5">
                {utilityFacilities.map((fac) => (
                  <div
                    key={fac.id}
                    className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200/80 dark:border-neutral-800 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 uppercase tracking-wide font-semibold">
                          {fac.category === 'charging'
                            ? 'USB-C & AC Power'
                            : fac.category === 'atm'
                              ? 'Verified Cash ATM'
                              : 'Public Wi-Fi'}
                          {' · '}
                          {fac.feeLabel}
                        </div>
                        <div className="text-xs font-bold text-neutral-950 dark:text-white mt-0.5">
                          {fac.name}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDirectionsTo(fac.name, fac.coordinates)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>Route</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-300">
                      {fac.addressHint} · {fac.hours}
                    </p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {fac.accessNote}
                    </p>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2 text-xs">
                <span className="text-neutral-500 dark:text-neutral-400">
                  Need Wi-Fi passwords &amp; speed tests?
                </span>
                <button
                  type="button"
                  onClick={() => onOpenFieldKit('wifi')}
                  className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400 font-semibold hover:underline cursor-pointer"
                >
                  <Wifi className="w-3.5 h-3.5" />
                  <span>Open Wi-Fi Finder</span>
                </button>
              </div>
            </section>
          </div>

          {/* Live Crowd-Reported Fair Prices Feed */}
          <section className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <Coins className="w-4 h-4 text-orange-500" />
                  <span>Live Fair Prices &amp; Real Traveler Cost Reports</span>
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  What fellow NaviaGlobal travelers actually paid in the last hours in {activeCity.city}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPriceFormOpen((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Report Real Price Paid</span>
              </button>
            </div>

            {priceFormOpen && (
              <form
                onSubmit={handleSubmitPriceReport}
                className="p-4 rounded-xl border border-orange-300 dark:border-orange-500/35 bg-neutral-50 dark:bg-black space-y-3 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={prItemName}
                    onChange={(e) => setPrItemName(e.target.value)}
                    placeholder="Item or route (e.g. Airport Taxi to Old Town)"
                    className="sm:col-span-2 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                  />
                  <select
                    value={prCategory}
                    onChange={(e) => setPrCategory(e.target.value as typeof prCategory)}
                    className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                  >
                    <option value="taxi">Taxi / Ride</option>
                    <option value="food">Street Food / Meal</option>
                    <option value="tour">Tour / Entry</option>
                    <option value="souvenir">Souvenir / Craft</option>
                    <option value="sim">SIM / eSIM</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={prPaidUsd}
                    onChange={(e) => setPrPaidUsd(Number(e.target.value) || 1)}
                    placeholder="Paid USD"
                    className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-mono"
                  />
                  <input
                    type="text"
                    maxLength={60}
                    value={prLocalLabel}
                    onChange={(e) => setPrLocalLabel(e.target.value)}
                    placeholder="Local receipt amount (e.g. KES 2,600)"
                    className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                  />
                  <select
                    value={prVerdict}
                    onChange={(e) => setPrVerdict(e.target.value as typeof prVerdict)}
                    className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                  >
                    <option value="fair">Fair Standard Rate</option>
                    <option value="bargain">Great Local Bargain</option>
                    <option value="overcharged">Overcharged / Avoid</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    maxLength={240}
                    value={prNotes}
                    onChange={(e) => setPrNotes(e.target.value)}
                    placeholder="Helpful tip for the next traveler..."
                    className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={submittingPrice}
                    className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
                  >
                    {submittingPrice ? 'Publishing...' : 'Publish Live Price'}
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {mergedPriceReports.map((pr) => {
                const canDelete = !pr.id.startsWith('pr-seed-') && (pr.authorUid === currentUserUid || isAdmin);
                return (
                  <div
                    key={pr.id}
                    className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`font-bold uppercase tracking-wide ${
                          pr.verdict === 'overcharged'
                            ? 'text-red-600 dark:text-red-400'
                            : pr.verdict === 'bargain'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-orange-600 dark:text-orange-400'
                        }`}
                      >
                        {pr.verdict} · {pr.category}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums">
                          ${pr.paidUsd.toFixed(2)} ({pr.localPriceLabel})
                        </span>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => void onDeletePriceReport(pr.id)}
                            className="text-neutral-400 hover:text-red-500 cursor-pointer"
                            aria-label="Delete price report"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="font-semibold text-neutral-950 dark:text-white">
                      {pr.itemName}
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                      {pr.notes} — <span className="font-medium">{pr.authorName}</span>
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* What's Open Now, Worship/Quiet/Baby-Changing Spots & Camera AI Identifier */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                    Worship, Quiet &amp; Family Spots
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Prayer halls, ablution suites, nursing pods &amp; quiet rest
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenStatusOnly((v) => !v)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    openStatusOnly
                      ? 'border-emerald-500 bg-emerald-600 text-white'
                      : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {openStatusOnly ? 'Open Now Filter' : 'All Hours'}
                </button>
              </div>
              <div className="space-y-2.5 text-xs">
                {worshipAndRestSpots.map((sp) => (
                  <div
                    key={sp.id}
                    className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-neutral-950 dark:text-white">{sp.name}</span>
                      <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                        {sp.hours}
                      </span>
                    </div>
                    <div className="text-[11px] font-medium text-orange-600 dark:text-orange-400">
                      {sp.kind}
                    </div>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-300">{sp.note}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="lg:col-span-7 space-y-6">
              <CameraIdentifierPanel
                selectedCityId={activeCity.id}
                onLogScannedReceipt={onLogScannedReceipt}
              />
              <PriceLensPanel
                selectedCityId={activeCity.id}
                onLogPriceToCommunity={onCreatePriceReport}
              />
            </section>
          </div>
        </div>
      )}

      {/* PILLAR 3: SAVE MONEY, LOYALTY, REFERRALS & CONSERVATION DONATIONS */}
      {activePillar === 'save' && (
        <div className="space-y-6">
          {/* Loyalty Tier Progress + Referrals + Gift Voucher + Split the Bill Bar */}
          <section className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="font-semibold text-orange-600 dark:text-orange-400">
                    Tier: {loyaltyTier.name}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>100 pts = $1.00 USD Instant Discount</span>
                </div>
                <h2 className="font-display text-xl font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <Award className="w-5 h-5 text-orange-500" />
                  <span className="tabular-nums">{rewardsPoints.toLocaleString()} Points Available</span>
                  <span className="text-sm font-normal text-emerald-700 dark:text-emerald-400 tabular-nums">
                    (${(rewardsPoints / 100).toFixed(2)} value)
                  </span>
                </h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  {loyaltyTier.perk} · Referral Code: <strong className="font-mono text-neutral-950 dark:text-white">{referralCode}</strong> (Earn +150 pts per friend signup).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    openCheckout({
                      kind: 'gift_voucher',
                      id: `gift-${Date.now()}`,
                      title: 'NaviaGlobal Travel Gift Voucher ($25)',
                      merchant: 'NaviaGlobal Gift Registry',
                      cityId: activeCity.id,
                      city: activeCity.city,
                      country: activeCity.country,
                      priceUsd: 25,
                      note: 'Shareable redeemable code for hotels, rides & artisan souvenirs',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>Send $25 Gift Voucher</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('wallet')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/30 hover:border-orange-500 text-xs font-semibold text-neutral-900 dark:text-white cursor-pointer whitespace-nowrap"
                >
                  <Users className="w-3.5 h-3.5 text-orange-500" />
                  <span>Split Group Bills</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllCitiesFeed((p) => !p)}
                  className="px-3 py-2 rounded-lg bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer whitespace-nowrap"
                >
                  {showAllCitiesFeed ? `Focus ${activeCity.city}` : 'Browse All 8 Cities'}
                </button>
              </div>
            </div>

            {/* Loyalty Progress Bar */}
            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-[11px] text-neutral-500 dark:text-neutral-400">
                <span>Progress to next tier milestone ({loyaltyTier.nextThreshold.toLocaleString()} pts)</span>
                <span className="font-mono tabular-nums">
                  {Math.min(100, Math.round((rewardsPoints / loyaltyTier.nextThreshold) * 100))}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-neutral-100 dark:bg-neutral-900 overflow-hidden">
                <div
                  className="h-full bg-orange-600 transition-all"
                  style={{ width: `${Math.min(100, Math.round((rewardsPoints / loyaltyTier.nextThreshold) * 100))}%` }}
                />
              </div>
            </div>

            {/* Partner Direct vs OTA Price Comparison */}
            <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-neutral-900 dark:text-white">
                Transparent Partner Price Comparison ({activeCity.city}):
              </span>
              <span className="text-neutral-600 dark:text-neutral-300">
                OTA Average 18%–24% commission markup vs <strong className="text-emerald-700 dark:text-emerald-400">NaviaGlobal Direct Partner 0% fee</strong> · Cashback + 3-Pay 0% enabled
              </span>
            </div>
          </section>

          {/* Round-Up & Conservation / Community Donation Causes */}
          <section className="rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-white dark:bg-neutral-950 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-500" />
                  <span>Conservation Round-Ups &amp; Direct Donations</span>
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  100% of your micro-contribution goes directly to vetted rangers, reef nurseries &amp; trail stewards (+15 pts per $1)
                </p>
              </div>
            </div>
            {donationStatus && (
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-500/35 text-xs text-emerald-800 dark:text-emerald-300">
                {donationStatus}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {CONSERVATION_DONATION_CAUSES.map((cause) => (
                <div
                  key={cause.id}
                  className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black flex flex-col justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {cause.region}
                    </div>
                    <div className="font-bold text-neutral-950 dark:text-white">{cause.title}</div>
                    <p className="text-[11px] text-neutral-600 dark:text-neutral-400">{cause.impactPerUsd}</p>
                  </div>
                  <div className="flex gap-2">
                    {[2, 5].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        disabled={donationBusyId === cause.id}
                        onClick={() => void handleCauseDonate(cause.id, cause.title, amt)}
                        className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
                      >
                        Donate ${amt}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Exclusive Last-Minute Deals */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                  Exclusive Last-Minute Local Partner Deals
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Verified unfilled seats &amp; twilight releases from local operators — zero markup
                </p>
              </div>
              <span className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                {displayedDeals.length} offers
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {displayedDeals.map((deal) => (
                <article
                  key={deal.id}
                  className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="relative aspect-[4/3] bg-neutral-100 dark:bg-neutral-900 overflow-hidden">
                      <img
                        src={deal.imageSrc}
                        alt={deal.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/35 to-transparent" />
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] text-white">
                        <span className="font-semibold truncate">{deal.city} · {deal.categoryLabel}</span>
                        <span className="tabular-nums shrink-0">{deal.spotsLeft} left</span>
                      </div>
                    </div>

                    <div className="p-4 space-y-2">
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        <span>{deal.partnerName}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="text-amber-700 dark:text-amber-400 font-medium">
                          {deal.expiresWindow}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-neutral-950 dark:text-white leading-snug">
                        {deal.title}
                      </h3>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2">
                        {deal.description}
                      </p>
                      {deal.communityGiveback && (
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                          <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
                          <span>{deal.communityGiveback}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-4 py-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                    <div className="tabular-nums">
                      <span className="text-xs line-through text-neutral-400 mr-1.5">
                        ${deal.originalPriceUsd}
                      </span>
                      <span className="font-mono text-base font-bold text-neutral-950 dark:text-white">
                        ${deal.dealPriceUsd}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        openCheckout({
                          kind: 'deal',
                          id: deal.id,
                          title: deal.title,
                          merchant: deal.partnerName,
                          cityId: deal.cityId,
                          city: deal.city,
                          country:
                            GLOBAL_CITIES.find((c) => c.id === deal.cityId)?.country ||
                            activeCity.country,
                          priceUsd: deal.dealPriceUsd,
                          note: `${deal.expiresWindow} · ${deal.categoryLabel}`,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Tag className="w-3.5 h-3.5" />
                      <span>Claim Deal</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Verified Artisan Souvenir Marketplace */}
          <section className="space-y-3">
            <div>
              <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-orange-500" />
                <span>Verified Artisan Souvenir Marketplace</span>
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Authentic crafts directly from local cooperatives at transparent fair local prices
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
              {displayedSouvenirs.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="aspect-[4/3] bg-neutral-100 dark:bg-neutral-900 overflow-hidden">
                      <img
                        src={item.imageSrc}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 space-y-1.5">
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        <span>{item.city}, {item.country}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{item.localRefPrice}</span>
                      </div>
                      <h3 className="text-sm font-bold text-neutral-950 dark:text-white leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                        {item.makerCoop}
                      </p>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2">
                        {item.artisanStory}
                      </p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400 pt-0.5">
                        {item.communityImpactNote}
                      </p>
                    </div>
                  </div>

                  <div className="px-4 py-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-2">
                    <span className="font-mono text-base font-bold text-neutral-950 dark:text-white tabular-nums">
                      ${item.fairPriceUsd}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        openCheckout({
                          kind: 'souvenir',
                          id: item.id,
                          title: item.title,
                          merchant: item.makerCoop,
                          cityId: item.cityId,
                          city: item.city,
                          country: item.country,
                          priceUsd: item.fairPriceUsd,
                          note: item.localRefPrice,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Order Craft
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* PILLAR 4: TRAVEL RESPONSIBLY */}
      {activePillar === 'responsible' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Step-by-Step Lost & Found Recovery Playbook */}
            <section className="lg:col-span-7 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                    <LifeBuoy className="w-4 h-4 text-orange-500" />
                    <span>Lost &amp; Found Help · {activeCity.city}</span>
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Calm, step-by-step protocol with local police, transit, and consular contacts
                  </p>
                </div>

                <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                  {(
                    [
                      { id: 'passport', label: 'Lost Passport' },
                      { id: 'phone', label: 'Lost Phone' },
                      { id: 'bag', label: 'Lost Bag' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLostKind(item.id)}
                      className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                        lostKind === item.id
                          ? 'bg-white dark:bg-neutral-900 text-orange-600 dark:text-orange-400 shadow-2xs'
                          : 'text-neutral-600 dark:text-neutral-400'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-950 dark:text-amber-200">
                <strong>{activeLostPlaybook.title}:</strong> {activeLostPlaybook.urgencySummary}
              </div>

              <div className="space-y-2.5">
                {activeLostPlaybook.steps.map((step) => (
                  <div
                    key={step.stepTitle}
                    className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 space-y-1 text-xs"
                  >
                    <div className="font-bold text-neutral-950 dark:text-white">
                      {step.stepTitle}
                    </div>
                    <p className="text-neutral-600 dark:text-neutral-300">{step.detail}</p>
                    {step.citySpecificTip && (
                      <div className="text-[11px] text-orange-600 dark:text-orange-400 pt-0.5 font-medium">
                        {activeCity.city} Direct Desk: Police {activeCity.emergency.police} · Tourist Police {activeCity.emergency.touristPolice} · Consular {activeCity.emergency.embassySupport}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => onNavigateTab('vault')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-neutral-950 dark:bg-orange-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>Open Passport &amp; Booking Copies in Vault</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenRescue}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-300 dark:border-red-500/35 text-red-700 dark:text-red-300 text-xs font-semibold cursor-pointer"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Open Rescue &amp; SOS Contacts</span>
                </button>
              </div>
            </section>

            {/* Eco-Travel Tips, Carbon Estimate & Hands-Free Voice Assistant */}
            <section className="lg:col-span-5 space-y-5 flex flex-col justify-between">
              <div className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                    <Leaf className="w-4 h-4 text-emerald-500" />
                    <span>Eco-Travel Impact &amp; Tips</span>
                  </h2>
                  <span className="font-mono text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {ecoCarbonSavedKg.toFixed(1)} kg CO2 saved
                  </span>
                </div>

                <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-300">
                  <li className="p-2.5 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                    <strong className="text-neutral-900 dark:text-white">Eco Routing:</strong> Walk or ride rail routes in Global Maps to automatically credit kg CO2 avoided vs solo rideshare.
                  </li>
                  <li className="p-2.5 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                    <strong className="text-neutral-900 dark:text-white">Water &amp; Single-Use Plastic:</strong> {cityPower.waterNote} Check Global Maps for verified free refill stations.
                  </li>
                  <li className="p-2.5 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800">
                    <strong className="text-neutral-900 dark:text-white">Local Respect:</strong> {activeCity.localCustoms}
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-3">
                <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <Mic className="w-4 h-4 text-orange-500" />
                  <span>Hands-Free Voice Assistant</span>
                </h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  Ask directions, entry rules, local fair fares, or verified reviews by speaking hands-free while walking or riding — with optional spoken read-aloud replies.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onOpenVoiceAssistant}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Launch Voice Assistant</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('business')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/30 hover:border-orange-500 text-xs font-semibold text-neutral-900 dark:text-white cursor-pointer"
                  >
                    <BookOpenCheck className="w-3.5 h-3.5 text-orange-500" />
                    <span>Verified Photo Reviews</span>
                  </button>
                </div>
                <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2 text-xs">
                  <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Booking Dispute Mediation &amp; 24/7 Support</span>
                  </div>
                  <p className="text-neutral-600 dark:text-neutral-400">
                    Overcharged by a driver or tour cancelled late? Open the Rescue Desk or WhatsApp Concierge with your booking receipt code for protected escrow mediation.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenRescue}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-semibold cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Contact 24/7 Support Desk</span>
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Navia Bag Tag QR Relay & Step-by-Step Insurance Claim Helper */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <VoyaBagTagManager
              userName={travelerName}
              homeCountry={activeCity.country}
              bagTagPassActive={bagTagPassActive}
              onOpenBagTagPass={onOpenBagTagPass}
              onSimulateFinderScan={onSimulateFinderScan}
            />
            <InsuranceClaimHelper
              selectedCityId={activeCity.id}
              travelerName={travelerName}
              bookings={bookings}
              transactions={transactions}
            />
          </div>

          {/* Community Tourism Badge Directory */}
          <section className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                  <HeartHandshake className="w-4 h-4 text-emerald-500" />
                  <span>Community Tourism Partners &amp; Verified Giveback</span>
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Locally owned stays, restaurants, and operators that reinvest directly in {activeCity.city} neighborhoods
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('business')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/30 hover:border-orange-500 text-xs font-semibold text-neutral-800 dark:text-neutral-100 cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5 text-orange-500" />
                <span>Filter Community Partners in Business Hub</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {communityPartners.live.map((biz) => (
                <div
                  key={biz.id}
                  className="p-4 rounded-xl bg-neutral-50 dark:bg-black border border-emerald-300/80 dark:border-emerald-500/30 space-y-1.5"
                >
                  <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                    <HeartHandshake className="w-3.5 h-3.5" />
                    <span>Community Tourism Partner · {biz.city}</span>
                  </div>
                  <div className="text-sm font-bold text-neutral-950 dark:text-white">
                    {biz.companyName}
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400">
                    {biz.communityGivebackNote || biz.tagline}
                  </p>
                </div>
              ))}

              {communityPartners.curated.map((spot) => (
                <div
                  key={spot.id}
                  className="p-4 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 space-y-2"
                >
                  <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    {spot.sustainabilityBadge} · {spot.neighborhood}
                  </div>
                  <div className="text-sm font-bold text-neutral-950 dark:text-white">
                    {spot.name}
                  </div>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400">
                    {spot.description}
                  </p>
                  <div className="flex items-center justify-between pt-1 text-[11px]">
                    <span className="font-mono text-neutral-500 dark:text-neutral-400">
                      {spot.priceLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDirectionsTo(spot.name, spot.coordinates)}
                      className="text-orange-600 dark:text-orange-400 font-semibold hover:underline cursor-pointer"
                    >
                      Navigate →
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Checkout Modal for Deals & Artisan Souvenirs */}
      {checkoutTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Checkout deal or souvenir"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl">
            <div className="sticky top-0 z-10 px-5 py-4 border-b border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  {checkoutTarget.kind === 'deal'
                    ? 'Claim Partner Deal'
                    : 'Order Verified Artisan Craft'}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {checkoutTarget.merchant} · {checkoutTarget.city}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutTarget(null)}
                aria-label="Close checkout"
                className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPurchase} className="p-5 space-y-4">
              <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black space-y-1.5 text-xs">
                <div className="font-bold text-neutral-950 dark:text-white">
                  {checkoutTarget.title}
                </div>
                <div className="text-neutral-500 dark:text-neutral-400">
                  {checkoutTarget.note}
                </div>
                <div className="pt-2 border-t border-neutral-200/80 dark:border-neutral-800 space-y-1 tabular-nums">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-mono font-semibold">${checkoutTarget.priceUsd.toFixed(2)}</span>
                  </div>
                  {pointsApplied > 0 && (
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                      <span>Rewards Redeemed ({pointsApplied.toLocaleString()} pts)</span>
                      <span className="font-mono">-${pointsDiscountUsd.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>NaviaGlobal Fee</span>
                    <span className="font-mono text-emerald-700 dark:text-emerald-400">$0.00</span>
                  </div>
                    <div className="flex justify-between font-bold text-sm text-neutral-950 dark:text-white pt-1">
                      <span>Total Due Now {installmentPlan === '3-pay' && netAfterPointsUsd >= 30 ? '(1/3 Installment)' : ''}</span>
                      <span className="font-mono text-orange-600 dark:text-orange-400">
                        ${finalPayableUsd.toFixed(2)} USD
                      </span>
                    </div>
                  </div>
                </div>

                {netAfterPointsUsd >= 30 && (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setInstallmentPlan('full')}
                      className={`flex-1 py-2 px-3 rounded-lg border font-semibold cursor-pointer ${
                        installmentPlan === 'full'
                          ? 'border-orange-500 bg-orange-600 text-white'
                          : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      Pay Full (${netAfterPointsUsd.toFixed(2)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setInstallmentPlan('3-pay')}
                      className={`flex-1 py-2 px-3 rounded-lg border font-semibold cursor-pointer ${
                        installmentPlan === '3-pay'
                          ? 'border-orange-500 bg-orange-600 text-white'
                          : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      3-Pay 0% (${(netAfterPointsUsd / 3).toFixed(2)}/mo)
                    </button>
                  </div>
                )}

                {rewardsPoints >= 100 && (
                  <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-orange-300/80 dark:border-orange-500/30 bg-orange-50/60 dark:bg-orange-950/20 text-xs cursor-pointer">
                    <div>
                      <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                        <Gift className="w-3.5 h-3.5 text-orange-500" />
                        <span>
                          Redeem {maxRedeemablePoints.toLocaleString()} Rewards Points (-$
                          {(maxRedeemablePoints / 100).toFixed(2)})
                        </span>
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        You have {rewardsPoints.toLocaleString()} points available
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={redeemPoints}
                      onChange={(e) => setRedeemPoints(e.target.checked)}
                      className="accent-orange-600"
                    />
                  </label>
                )}

              {finalPayableUsd > 0 && (
                <PaymentMethodSelector
                  value={paymentState}
                  onChange={setPaymentState}
                  walletBalanceUsd={walletBalanceUsd}
                  amountUsd={finalPayableUsd}
                  includeWallet={true}
                  savedMpesaPhone={defaultMpesaPhone}
                />
              )}

              {checkoutError && (
                <div className="p-2.5 rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                  {checkoutError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => setCheckoutTarget(null)}
                  className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={checkoutBusy}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>
                    {checkoutBusy
                      ? 'Confirming...'
                      : finalPayableUsd === 0
                        ? `Confirm Free with Points`
                        : `Pay $${finalPayableUsd.toFixed(2)} USD`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
