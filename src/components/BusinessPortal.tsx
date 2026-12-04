import { useMemo, useState } from 'react';
import { isValidSafeWebsiteUrl, sanitizeHttpUrl } from '../utils/securityValidation';
import {
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  DollarSign,
  Edit3,
  Globe,
  HeartHandshake,
  Mail,
  Megaphone,
  MessageCircle,
  Pause,
  Phone,
  Play,
  Plus,
  QrCode,
  Send,
  ShieldCheck,
  Star,
  Store,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  calculateBookingSplit,
  loadCommissionSettings,
} from '../config/commissionConfig';
import {
  GLOBAL_CITIES,
  IMG_EXECUTIVE_FLEET,
  IMG_HAPPY_TRAVELERS,
  IMG_HERO_PENTHOUSE,
  IMG_HOTEL_LOBBY,
  IMG_HOTEL_RESORT,
  IMG_PRIVATE_HELI,
  IMG_SAFARI_VILLA,
} from '../data/globalData';
import type {
  BookingRecord,
  BusinessAdStatus,
  BusinessCategory,
  BusinessCommentRecord,
  BusinessImageKey,
  BusinessPostKind,
  BusinessPostRecord,
  BusinessProfileRecord,
  BusinessSponsoredTier,
  PaymentMethodType,
} from '../types';
import {
  PaymentMethodSelector,
  createDefaultPaymentState,
  validateAndAuthorizePayment,
  type PaymentInputState,
} from './PaymentMethodSelector';
import { getCountryConfig } from '../config/countryConfig';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import { PartnerGrowthPanel } from '../modules/trustEscrow/PartnerGrowthPanel';
import { TravelerTrustPill } from './TravelerTrustBadgeModal';

const BUSINESS_CATEGORIES: Array<{ id: BusinessCategory; label: string }> = [
  { id: 'hotel_resort', label: 'Hotels & Resorts' },
  { id: 'airline_charter', label: 'Airlines & Charters' },
  { id: 'tour_operator', label: 'Tours & Safaris' },
  { id: 'car_mobility', label: 'Car Hire & Mobility' },
  { id: 'dining_lounge', label: 'Dining & Lounges' },
  { id: 'travel_tech', label: 'Travel Services' },
];

const VISUAL_ASSETS: Array<{
  key: BusinessImageKey;
  label: string;
  src: string;
}> = [
  { key: 'penthouse', label: 'Skyline Penthouse', src: IMG_HERO_PENTHOUSE },
  { key: 'hotel_lobby', label: 'Luxury Hotel Lobby', src: IMG_HOTEL_LOBBY },
  { key: 'hotel_pool', label: 'Resort Poolside', src: IMG_HOTEL_RESORT },
  { key: 'safari_villa', label: 'Safari Villa', src: IMG_SAFARI_VILLA },
  { key: 'executive_fleet', label: 'Executive Fleet', src: IMG_EXECUTIVE_FLEET },
  { key: 'aviation_heli', label: 'Private Aviation', src: IMG_PRIVATE_HELI },
  { key: 'happy_travelers', label: 'Happy Travelers', src: IMG_HAPPY_TRAVELERS },
];

function resolveVisual(key: BusinessImageKey): string {
  return VISUAL_ASSETS.find((v) => v.key === key)?.src || IMG_HOTEL_LOBBY;
}

function getCategoryLabel(cat: BusinessCategory): string {
  return BUSINESS_CATEGORIES.find((c) => c.id === cat)?.label || 'Travel Partner';
}

function formatTimeAgo(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(ms).toLocaleDateString();
}

const FEATURED_AD_BOOST_USD = 29;

function PartnerInboxTranslatorButton({ text, targetLangName }: { text: string; targetLangName: string }) {
  const [translated, setTranslated] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleTranslate = async () => {
    if (translated) {
      setTranslated(null);
      return;
    }
    setBusy(true);
    try {
      const resp = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          targetLanguage: targetLangName || 'English',
        }),
      });
      const json = (await resp.json()) as { translatedText?: string };
      setTranslated(json.translatedText || text);
    } catch {
      setTranslated(text);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={() => void handleTranslate()}
        disabled={busy}
        className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
      >
        {busy ? 'Translating...' : translated ? 'Hide Translation' : `Auto-Translate to ${targetLangName}`}
      </button>
      {translated && (
        <p className="mt-1 text-xs italic text-sky-900 dark:text-sky-200 bg-sky-50 dark:bg-sky-950/30 rounded-lg px-2.5 py-1.5 border border-sky-200 dark:border-sky-800/50">
          {translated}
        </p>
      )}
    </div>
  );
}

interface BusinessPortalProps {
  currentUserUid: string;
  currentUserName: string;
  currentUserEmail: string;
  selectedCityId: string;
  walletBalanceUsd: number;
  defaultMpesaPhone?: string;
  isAdmin: boolean;
  businesses: BusinessProfileRecord[];
  businessPosts: BusinessPostRecord[];
  businessComments: BusinessCommentRecord[];
  bookings?: BookingRecord[];
  onVerifyCheckInBooking?: (bookingId: string) => Promise<void>;
  onRateTravelerBehavior?: (
    bookingId: string,
    rating: number,
    note: string
  ) => Promise<void>;
  onUpdatePartnerListing?: (
    businessId: string,
    patch: { listingPriceUsd?: number; availabilityOpen?: boolean }
  ) => Promise<void>;
  onCreateBusiness: (payload: {
    companyName: string;
    category: BusinessCategory;
    cityId: string;
    tagline: string;
    description: string;
    contactEmail: string;
    contactPhone: string;
    websiteUrl?: string;
    coverImageKey: BusinessImageKey;
    termsAccepted?: boolean;
    listingPriceUsd?: number;
    availabilityOpen?: boolean;
    communityTourismBadge?: boolean;
    communityGivebackNote?: string;
  }) => Promise<string | null>;
  onUpdateBusiness: (
    businessId: string,
    payload: {
      companyName: string;
      category: BusinessCategory;
      cityId: string;
      tagline: string;
      description: string;
      contactEmail: string;
      contactPhone: string;
      websiteUrl?: string;
      coverImageKey: BusinessImageKey;
      communityTourismBadge?: boolean;
      communityGivebackNote?: string;
    }
  ) => Promise<void>;
  onDeleteBusiness: (businessId: string) => Promise<void>;
  onCreateBusinessPost: (payload: {
    business: BusinessProfileRecord;
    postKind: BusinessPostKind;
    title: string;
    body: string;
    promoCode?: string;
    offerPriceUsd?: number;
    ctaLabel: string;
    imageKey: BusinessImageKey;
    sponsoredTier: BusinessSponsoredTier;
    paymentMethod?: PaymentMethodType;
    paymentSummary?: string;
    receiptCode?: string;
  }) => Promise<void>;
  onTogglePostStatus: (postId: string, nextStatus: BusinessAdStatus) => Promise<void>;
  onDeleteBusinessPost: (postId: string) => Promise<void>;
  onCreateComment: (payload: {
    post: BusinessPostRecord;
    body: string;
    rating?: number;
    verifiedBookingId?: string;
    reviewPhotoDataUrl?: string;
  }) => Promise<void>;
  onDeleteComment: (postId: string, commentId: string) => Promise<void>;
  onSelectCity: (cityId: string) => void;
  onMessageBusiness?: (biz: BusinessProfileRecord) => void;
}

export function BusinessPortal({
  currentUserUid,
  currentUserName,
  currentUserEmail,
  selectedCityId,
  walletBalanceUsd,
  defaultMpesaPhone = '',
  isAdmin,
  businesses,
  businessPosts,
  businessComments,
  bookings = [],
  onVerifyCheckInBooking,
  onRateTravelerBehavior,
  onUpdatePartnerListing,
  onCreateBusiness,
  onUpdateBusiness,
  onDeleteBusiness,
  onCreateBusinessPost,
  onTogglePostStatus,
  onDeleteBusinessPost,
  onCreateComment,
  onDeleteComment,
  onSelectCity,
  onMessageBusiness,
}: BusinessPortalProps) {
  const myBusinesses = useMemo(
    () =>
      businesses
        .filter((b) => b.ownerUid === currentUserUid)
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [businesses, currentUserUid]
  );

  const [portalView, setPortalView] = useState<'owner' | 'feed' | 'inbox'>('owner');

  // Partner Safety Verification Checklist & WhatsApp/SMS Alert Preference
  const [partnerChecklist, setPartnerChecklist] = useState<{
    licenseUploaded: boolean;
    safetyBriefCompleted: boolean;
    fairPricePledge: boolean;
    whatsappAlertsEnabled: boolean;
  }>(() => {
    try {
      const raw = window.localStorage.getItem(`vg_partner_checklist_${currentUserUid}`);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch {
      // Ignore storage error
    }
    return {
      licenseUploaded: true,
      safetyBriefCompleted: false,
      fairPricePledge: true,
      whatsappAlertsEnabled: true,
    };
  });
  const toggleChecklistFlag = (
    key: 'licenseUploaded' | 'safetyBriefCompleted' | 'fairPricePledge' | 'whatsappAlertsEnabled'
  ) => {
    setPartnerChecklist((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        window.localStorage.setItem(
          `vg_partner_checklist_${currentUserUid}`,
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };
  const [behaviorRatings, setBehaviorRatings] = useState<Record<string, number>>({});
  const [behaviorNotes, setBehaviorNotes] = useState<Record<string, string>>({});
  const [behaviorSavingId, setBehaviorSavingId] = useState<string | null>(null);

  // Business Profile Form State
  const [showBusinessForm, setShowBusinessForm] = useState(false);
  const [editingBusinessId, setEditingBusinessId] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState('');
  const [category, setCategory] = useState<BusinessCategory>('hotel_resort');
  const [bizCityId, setBizCityId] = useState(selectedCityId);
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [contactEmail, setContactEmail] = useState(currentUserEmail);
  const [contactPhone, setContactPhone] = useState('+254 712 345 678');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [coverImageKey, setCoverImageKey] = useState<BusinessImageKey>('hotel_lobby');
  const [listingPriceInput, setListingPriceInput] = useState('85');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [communityTourismBadge, setCommunityTourismBadge] = useState(false);
  const [communityGivebackNote, setCommunityGivebackNote] = useState('');

  // Partner Check-In Verifier & Walk-In Referral Tracker
  const [checkInCodeInput, setCheckInCodeInput] = useState('');
  const [walkInGuestName, setWalkInGuestName] = useState('');
  const [walkInLog, setWalkInLog] = useState<Array<{ id: string; guest: string; time: string; discountPct: number }>>([]);
  const [listingPriceDrafts, setListingPriceDrafts] = useState<Record<string, string>>({});

  // Ad / Post Composer State
  const [selectedBusinessId, setSelectedBusinessId] = useState<string>('');
  const [postKind, setPostKind] = useState<BusinessPostKind>('ad');
  const [adTitle, setAdTitle] = useState('');
  const [adBody, setAdBody] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [offerPriceInput, setOfferPriceInput] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Book Direct & Save');
  const [adImageKey, setAdImageKey] = useState<BusinessImageKey>('penthouse');
  const [sponsoredTier, setSponsoredTier] = useState<BusinessSponsoredTier>('standard');
  const [boostCheckoutOpen, setBoostCheckoutOpen] = useState(false);
  const [paymentState, setPaymentState] = useState<PaymentInputState>(() =>
    createDefaultPaymentState({
      defaultMethod: walletBalanceUsd >= FEATURED_AD_BOOST_USD ? 'wallet' : 'paypal',
      paypalEmail: currentUserEmail,
      mpesaPhone: defaultMpesaPhone,
      cardHolder: currentUserName,
    })
  );

  // Public Feed Filters & Comment Drafts
  const [feedSearch, setFeedSearch] = useState('');
  const [feedCategory, setFeedCategory] = useState<'all' | BusinessCategory>('all');
  const [feedCityFilter, setFeedCityFilter] = useState<'all' | 'current'>('all');
  const [feedCommunityOnly, setFeedCommunityOnly] = useState(false);
  const [inboxFilter, setInboxFilter] = useState<'all' | 'traveler' | 'unanswered'>('all');
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentRatings, setCommentRatings] = useState<Record<string, number>>({});
  const [commentPhotos, setCommentPhotos] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const commissionSettings = useMemo(() => loadCommissionSettings(), []);

  const activeOwnerBusiness = useMemo(() => {
    if (selectedBusinessId) {
      const match = myBusinesses.find((b) => b.id === selectedBusinessId);
      if (match) return match;
    }
    return myBusinesses[0] || null;
  }, [myBusinesses, selectedBusinessId]);

  const myPosts = useMemo(
    () =>
      businessPosts
        .filter((p) => p.ownerUid === currentUserUid)
        .sort((a, b) => b.createdAtMs - a.createdAtMs),
    [businessPosts, currentUserUid]
  );

  const commentsByPost = useMemo(() => {
    const map: Record<string, BusinessCommentRecord[]> = {};
    for (const c of businessComments) {
      if (!map[c.postId]) map[c.postId] = [];
      map[c.postId].push(c);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => a.createdAtMs - b.createdAtMs);
    }
    return map;
  }, [businessComments]);

  const myIncomingComments = useMemo(() => {
    const allForOwner = businessComments
      .filter((c) => c.ownerUid === currentUserUid)
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    if (inboxFilter === 'traveler') {
      return allForOwner.filter((c) => c.authorRole === 'traveler');
    }
    if (inboxFilter === 'unanswered') {
      return allForOwner.filter((c) => {
        if (c.authorRole !== 'traveler') return false;
        const postThread = commentsByPost[c.postId] || [];
        return !postThread.some(
          (reply) => reply.authorRole === 'owner' && reply.createdAtMs > c.createdAtMs
        );
      });
    }
    return allForOwner;
  }, [businessComments, currentUserUid, inboxFilter, commentsByPost]);

  const publicFeedPosts = useMemo(() => {
    const q = feedSearch.trim().toLowerCase();
    return businessPosts
      .filter((p) => p.adStatus === 'active')
      .filter((p) => (feedCategory === 'all' ? true : p.category === feedCategory))
      .filter((p) => (feedCityFilter === 'current' ? p.cityId === selectedCityId : true))
      .filter((p) => {
        if (!feedCommunityOnly) return true;
        const bizMatch = businesses.find((b) => b.id === p.businessId);
        return Boolean(bizMatch?.communityTourismBadge);
      })
      .filter((p) =>
        q
          ? p.title.toLowerCase().includes(q) ||
            p.body.toLowerCase().includes(q) ||
            p.companyName.toLowerCase().includes(q) ||
            p.city.toLowerCase().includes(q)
          : true
      )
      .sort((a, b) => {
        if (a.sponsoredTier !== b.sponsoredTier) {
          return a.sponsoredTier === 'featured' ? -1 : 1;
        }
        return b.createdAtMs - a.createdAtMs;
      });
  }, [businessPosts, businesses, feedCategory, feedCityFilter, feedCommunityOnly, feedSearch, selectedCityId]);

  const ownerStats = useMemo(() => {
    const activeAds = myPosts.filter((p) => p.adStatus === 'active').length;
    const featuredAds = myPosts.filter(
      (p) => p.adStatus === 'active' && p.sponsoredTier === 'featured'
    ).length;
    const customerComments = businessComments.filter(
      (c) => c.ownerUid === currentUserUid && c.authorRole === 'traveler'
    ).length;
    const myCompanyNames = new Set(myBusinesses.map((b) => b.companyName.toLowerCase()));
    const myPartnerIds = new Set(myBusinesses.map((b) => b.id));
    const partnerBookings = bookings.filter(
      (bk) =>
        (bk.partnerId && myPartnerIds.has(bk.partnerId)) ||
        myCompanyNames.has(bk.placeName.toLowerCase()) ||
        myCompanyNames.has(bk.itemTitle.toLowerCase())
    );
    const totalPartnerNetUsd = partnerBookings
      .filter((b) => b.status !== 'cancelled')
      .reduce(
        (acc, b) =>
          acc +
          (typeof b.partnerShareUsd === 'number'
            ? b.partnerShareUsd
            : Math.max(0, b.amountUsd - b.commissionUsd)),
        0
      );

    return {
      businessesCount: myBusinesses.length,
      activeAds,
      customerComments,
      featuredAds,
      partnerBookings,
      totalPartnerNetUsd,
    };
  }, [myBusinesses, myPosts, businessComments, currentUserUid, bookings]);

  const startEditingBusiness = (biz: BusinessProfileRecord) => {
    setEditingBusinessId(biz.id);
    setCompanyName(biz.companyName);
    setCategory(biz.category);
    setBizCityId(biz.cityId);
    setTagline(biz.tagline);
    setDescription(biz.description);
    setContactEmail(biz.contactEmail);
    setContactPhone(biz.contactPhone);
    setWebsiteUrl(biz.websiteUrl || '');
    setCoverImageKey(biz.coverImageKey);
    setListingPriceInput(biz.listingPriceUsd !== undefined ? String(biz.listingPriceUsd) : '85');
    setTermsAccepted(Boolean(biz.termsAccepted));
    setCommunityTourismBadge(Boolean(biz.communityTourismBadge));
    setCommunityGivebackNote(biz.communityGivebackNote || '');
    setShowBusinessForm(true);
    setFeedback(null);
    setErrorMsg(null);
  };

  const resetBusinessForm = () => {
    setEditingBusinessId(null);
    setCompanyName('');
    setCategory('hotel_resort');
    setBizCityId(selectedCityId);
    setTagline('');
    setDescription('');
    setContactEmail(currentUserEmail);
    setContactPhone('+254 712 345 678');
    setWebsiteUrl('');
    setCoverImageKey('hotel_lobby');
    setListingPriceInput('85');
    setTermsAccepted(false);
    setCommunityTourismBadge(false);
    setCommunityGivebackNote('');
    setShowBusinessForm(false);
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || !tagline.trim() || !description.trim()) {
      setErrorMsg('Please fill in company name, tagline, and business description.');
      return;
    }
    if (!editingBusinessId && !termsAccepted) {
      setErrorMsg('Please review and accept the NaviaGlobal Partner Commission Terms & Conditions.');
      return;
    }
    if (websiteUrl.trim() && !isValidSafeWebsiteUrl(websiteUrl)) {
      setErrorMsg('Please enter a valid website URL starting with http:// or https://.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);

    const parsedListingPrice = listingPriceInput.trim() ? Number(listingPriceInput) : undefined;
    const normalizedWebsiteUrl = websiteUrl.trim() ? sanitizeHttpUrl(websiteUrl, '') : undefined;
    const payload = {
      companyName: companyName.trim(),
      category,
      cityId: bizCityId,
      tagline: tagline.trim(),
      description: description.trim(),
      contactEmail: contactEmail.trim() || currentUserEmail,
      contactPhone: contactPhone.trim() || '+254712345678',
      websiteUrl: normalizedWebsiteUrl || undefined,
      coverImageKey,
      termsAccepted: true,
      listingPriceUsd:
        parsedListingPrice !== undefined && Number.isFinite(parsedListingPrice) && parsedListingPrice > 0
          ? Number(parsedListingPrice.toFixed(2))
          : undefined,
      availabilityOpen: true,
      communityTourismBadge,
      communityGivebackNote: communityGivebackNote.trim() || undefined,
    };

    try {
      if (editingBusinessId) {
        await onUpdateBusiness(editingBusinessId, payload);
        setFeedback(`Updated company profile for "${payload.companyName}".`);
      } else {
        const newId = await onCreateBusiness(payload);
        if (newId) setSelectedBusinessId(newId);
        setFeedback(
          `"${payload.companyName}" submitted with Pending Verification status. Verified badges unlock public checkout.`
        );
      }
      resetBusinessForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save business profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyBookingCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = checkInCodeInput.trim().toUpperCase();
    if (!code) return;
    const match = bookings.find(
      (b) =>
        (b.bookingCode || '').toUpperCase() === code ||
        b.id.toUpperCase() === code
    );
    if (!match) {
      setErrorMsg(`No booking matched code "${code}". Check the tourist QR pass code.`);
      return;
    }
    if (match.status === 'cancelled') {
      setErrorMsg(`Booking "${code}" was cancelled and refunded.`);
      return;
    }
    if (match.status === 'completed') {
      setFeedback(`Booking ${code} (${match.itemTitle}) was already verified for check-in.`);
      setCheckInCodeInput('');
      return;
    }
    if (!onVerifyCheckInBooking) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await onVerifyCheckInBooking(match.id);
      setFeedback(
        `Check-in verified for ${code} (${match.itemTitle}). Partner share ($${(
          match.partnerShareUsd ?? Math.max(0, match.amountUsd - match.commissionUsd)
        ).toFixed(2)}) queued for payout within ${commissionSettings.partnerPayoutDelayDays} days.`
      );
      setCheckInCodeInput('');
    } finally {
      setBusy(false);
    }
  };

  const handleLogWalkInReferral = (e: React.FormEvent) => {
    e.preventDefault();
    const guest = walkInGuestName.trim();
    if (!guest) return;
    setWalkInLog((prev) => [
      {
        id: `walkin_${Date.now()}`,
        guest,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        discountPct: commissionSettings.walkInReferralDiscountPct,
      },
      ...prev.slice(0, 9),
    ]);
    setFeedback(
      `Walk-in "Visited via NaviaGlobal App" logged for ${guest} (${commissionSettings.walkInReferralDiscountPct}% referral discount applied).`
    );
    setWalkInGuestName('');
  };

  const publishAdOrPost = async (paidAuth?: {
    method: PaymentMethodType;
    paymentSummary: string;
    receiptCode: string;
  }) => {
    if (!activeOwnerBusiness) return;
    setBusy(true);
    setErrorMsg(null);
    setFeedback(null);

    const parsedOffer = offerPriceInput.trim() ? Number(offerPriceInput) : undefined;
    try {
      await onCreateBusinessPost({
        business: activeOwnerBusiness,
        postKind,
        title: adTitle.trim(),
        body: adBody.trim(),
        promoCode: promoCode.trim() || undefined,
        offerPriceUsd:
          parsedOffer !== undefined && Number.isFinite(parsedOffer) && parsedOffer >= 0
            ? parsedOffer
            : undefined,
        ctaLabel: ctaLabel.trim() || 'Inquire Now',
        imageKey: adImageKey,
        sponsoredTier,
        paymentMethod: paidAuth?.method,
        paymentSummary: paidAuth?.paymentSummary,
        receiptCode: paidAuth?.receiptCode,
      });

      setAdTitle('');
      setAdBody('');
      setPromoCode('');
      setOfferPriceInput('');
      setSponsoredTier('standard');
      setBoostCheckoutOpen(false);
      setFeedback(
        paidAuth
          ? `Featured advertisement published for ${activeOwnerBusiness.companyName} (${paidAuth.receiptCode}).`
          : `Published post for ${activeOwnerBusiness.companyName} to the public traveler showcase.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to publish post.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOwnerBusiness) {
      setErrorMsg('Register a business profile first before publishing an ad or post.');
      return;
    }
    if (!adTitle.trim() || !adBody.trim()) {
      setErrorMsg('Please enter an advertisement headline and message.');
      return;
    }

    if (sponsoredTier === 'featured') {
      setBoostCheckoutOpen(true);
      return;
    }
    await publishAdOrPost();
  };

  const handleConfirmFeaturedPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOwnerBusiness) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const authRes = await validateAndAuthorizePayment(
        paymentState,
        FEATURED_AD_BOOST_USD,
        `Featured Ad Boost · ${activeOwnerBusiness.companyName}`,
        walletBalanceUsd
      );
      await publishAdOrPost({
        method: paymentState.method,
        paymentSummary: `${authRes.providerLabel} (${authRes.maskedAccount})`,
        receiptCode: authRes.receiptCode,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Featured ad payment failed.');
      setBusy(false);
    }
  };

  const handleReviewPhotoSelect = (postId: string, file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', 0.65);
        if (compressed.length <= 135000) {
          setCommentPhotos((prev) => ({ ...prev, [postId]: compressed }));
        } else {
          setErrorMsg('Photo was too large after compression. Please pick a smaller image.');
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePostComment = async (
    post: BusinessPostRecord,
    verifiedBookingId?: string
  ) => {
    const body = (commentDrafts[post.id] || '').trim();
    if (!body) return;
    setBusy(true);
    try {
      const isOwner = post.ownerUid === currentUserUid;
      const ratingVal = isOwner ? undefined : commentRatings[post.id] || 5;
      const photoVal = isOwner ? undefined : commentPhotos[post.id];
      await onCreateComment({
        post,
        body,
        rating: ratingVal,
        verifiedBookingId,
        reviewPhotoDataUrl: photoVal,
      });
      setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
      setCommentPhotos((prev) => {
        const next = { ...prev };
        delete next[post.id];
        return next;
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Portal Header & Mode Switcher */}
      <div className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
            Company Owner Console &amp; Traveler Marketplace Showcase
          </p>
          <h2 className="font-display text-2xl font-bold text-neutral-950 dark:text-white mt-0.5 [text-wrap:balance]">
            Business Advertising &amp; Customer Comments Hub
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
            Signed in as <strong className="text-neutral-950 dark:text-neutral-100">{currentUserName}</strong> ({currentUserEmail}) · Register your company, launch ads, post updates, and respond directly to traveler comments.
          </p>
        </div>

        {/* Segmented Controls */}
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-orange-500/20 self-start lg:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setPortalView('owner')}
            className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              portalView === 'owner'
                ? 'bg-orange-600 text-white'
                : 'text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Owner Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setPortalView('inbox')}
            className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              portalView === 'inbox'
                ? 'bg-orange-600 text-white'
                : 'text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Comments ({ownerStats.customerComments})</span>
          </button>
          <button
            type="button"
            onClick={() => setPortalView('feed')}
            className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              portalView === 'feed'
                ? 'bg-orange-600 text-white'
                : 'text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            <span>Public Ad Feed ({publicFeedPosts.length})</span>
          </button>
        </div>
      </div>

      {/* Feedback & Errors */}
      {feedback && (
        <div className="p-3.5 rounded-lg border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-medium text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs font-medium text-red-800 dark:text-red-200"
        >
          {errorMsg}
        </div>
      )}

      {/* Owner Studio View */}
      {portalView === 'owner' && (
        <div className="space-y-6">
          {/* 4-Column KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90">
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                Registered Companies
              </div>
              <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
                {ownerStats.businessesCount}
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                Verified under your owner login
              </div>
            </div>
            <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90">
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                Active Ads &amp; Posts
              </div>
              <div className="font-mono text-2xl font-bold text-orange-600 dark:text-orange-400 mt-1 tabular-nums">
                {ownerStats.activeAds}
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                Visible to global travelers
              </div>
            </div>
            <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90">
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                Customer Comments
              </div>
              <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
                {ownerStats.customerComments}
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                Reviews &amp; questions on your ads
              </div>
            </div>
            <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90">
              <div className="text-xs text-neutral-500 dark:text-neutral-400">
                Featured Campaigns
              </div>
              <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
                {ownerStats.featuredAds}
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                Priority placement active
              </div>
            </div>
          </div>

          {/* Company Registration or Active Business Switcher */}
          {(myBusinesses.length === 0 || showBusinessForm) && (
            <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white/95 dark:bg-neutral-950/90 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                    {editingBusinessId
                      ? 'Edit Company Profile'
                      : 'Register Your Company on NaviaGlobal'}
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    Create your official company page to advertise deals, post updates, and respond to traveler comments.
                  </p>
                </div>
                {myBusinesses.length > 0 && (
                  <button
                    type="button"
                    onClick={resetBusinessForm}
                    className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveBusiness} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                    Company / Brand Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g., Serengeti Sky Lodges & Tours"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                    Industry Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as BusinessCategory)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
                  >
                    {BUSINESS_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                    Primary City Hub
                  </label>
                  <select
                    value={bizCityId}
                    onChange={(e) => setBizCityId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
                  >
                    {GLOBAL_CITIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.city}, {c.country}
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const chosenCity = GLOBAL_CITIES.find((c) => c.id === bizCityId);
                    const cCfg = getCountryConfig(chosenCity?.country || 'Kenya');
                    return (
                      <div className="mt-2 p-2.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-700/40 text-[11px] space-y-1">
                        <div className="font-bold text-emerald-900 dark:text-emerald-200">
                          {cCfg.countryName} Partner Verification ({cCfg.currencyCode} · {cCfg.timezone})
                        </div>
                        <ul className="text-emerald-800 dark:text-emerald-300 space-y-0.5">
                          {cCfg.partnerVerificationChecklist.map((item) => (
                            <li key={item}>✓ {item}</li>
                          ))}
                        </ul>
                      </div>
                    );
                  })()}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                    Short Tagline
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={180}
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="e.g., Boutique eco-suites & private helicopter safaris"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                    About Your Business &amp; Traveler Services
                  </label>
                  <textarea
                    rows={3}
                    required
                    maxLength={1000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe your company's hospitality, mobility, tours, or travel services..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                    Business Email
                  </label>
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                    Customer Desk Phone
                  </label>
                  <input
                    type="tel"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                    Website URL (Optional)
                  </label>
                  <input
                    type="url"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://yourcompany.com"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                    Brand Cover Visual
                  </label>
                  <select
                    value={coverImageKey}
                    onChange={(e) => setCoverImageKey(e.target.value as BusinessImageKey)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
                  >
                    {VISUAL_ASSETS.map((v) => (
                      <option key={v.key} value={v.key}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                    Starting Service Price (USD, optional)
                  </label>
                  <input
                    type="number"
                    min={5}
                    step="1"
                    value={listingPriceInput}
                    onChange={(e) => setListingPriceInput(e.target.value)}
                    placeholder="85"
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                  />
                </div>

                <div className="md:col-span-2 p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/40 dark:bg-emerald-950/15 space-y-2.5">
                  <label className="inline-flex items-start gap-2 text-xs font-semibold text-neutral-900 dark:text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={communityTourismBadge}
                      onChange={(e) => setCommunityTourismBadge(e.target.checked)}
                      className="mt-0.5 accent-emerald-600 cursor-pointer"
                    />
                    <span className="inline-flex items-center gap-1.5">
                      <HeartHandshake className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>Community Tourism Pledge — We reinvest locally or employ community artisans/guides</span>
                    </span>
                  </label>
                  {communityTourismBadge && (
                    <input
                      type="text"
                      maxLength={220}
                      value={communityGivebackNote}
                      onChange={(e) => setCommunityGivebackNote(e.target.value)}
                      placeholder="Describe community giveback (e.g. 15% funds local school lunches & women weavers cooperative)"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-emerald-300/70 dark:border-emerald-500/30 bg-white dark:bg-black text-neutral-950 dark:text-neutral-100"
                    />
                  )}
                </div>

                <div className="md:col-span-2 p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black space-y-2">
                  <div className="text-xs font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Transparent Partner Commission Terms (Zero Tourist Surcharge)</span>
                  </div>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    Tourists pay the exact listed price ($0 extra app fee). NaviaGlobal deducts the transparent category commission before settlement ({commissionSettings.categoryRatesPct.accommodation}% accommodation, {commissionSettings.categoryRatesPct.tours_activities}% tours, {commissionSettings.categoryRatesPct.transport_drivers}% drivers, {commissionSettings.categoryRatesPct.restaurants_experiences}% dining) and releases net partner payouts within {commissionSettings.partnerPayoutDelayDays} day(s) of QR check-in verification. New profiles start as Pending until admin verification.
                  </p>
                  {!editingBusinessId && (
                    <label className="inline-flex items-start gap-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={termsAccepted}
                        onChange={(e) => setTermsAccepted(e.target.checked)}
                        className="mt-0.5 accent-orange-600 cursor-pointer"
                      />
                      <span>I accept the Partner Commission Terms, 24h cancellation refund policy &amp; verification guidelines.</span>
                    </label>
                  )}
                </div>

                <div className="md:col-span-2 flex justify-end gap-2 pt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                  >
                    {busy
                      ? 'Saving Company...'
                      : editingBusinessId
                        ? 'Save Profile Changes'
                        : 'Submit Partner Profile'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Active Company Profile + Ad & Post Publisher */}
          {myBusinesses.length > 0 && !showBusinessForm && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Owner's Companies + Ad Composer */}
              <div className="lg:col-span-5 space-y-6">
                {/* My Registered Company Card */}
                <section className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                      <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                        My Business Accounts
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        resetBusinessForm();
                        setShowBusinessForm(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:border-orange-500 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3 text-orange-500" />
                      <span>Add Company</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {myBusinesses.map((biz) => {
                      const isActive = activeOwnerBusiness?.id === biz.id;
                      const isVerified = biz.verificationStatus === 'verified';
                      const priceVal =
                        listingPriceDrafts[biz.id] ??
                        (biz.listingPriceUsd !== undefined ? String(biz.listingPriceUsd) : '85');
                      const availOpen = biz.availabilityOpen !== false;
                      return (
                        <div
                          key={biz.id}
                          className={`p-3.5 rounded-xl border transition-colors space-y-2.5 ${
                            isActive
                              ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/30'
                              : 'border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => setSelectedBusinessId(biz.id)}
                              className="text-left flex-1 min-w-0 cursor-pointer"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-display text-sm font-bold text-neutral-950 dark:text-white truncate">
                                  {biz.companyName}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    isVerified
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  }`}
                                >
                                  {isVerified ? 'Navia Verified (4/4)' : 'Audit Pending'}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    biz.payoutStatus === 'paid'
                                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                      : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300'
                                  }`}
                                >
                                  {biz.payoutStatus === 'paid' ? 'Payout Settled' : 'Payout Pending'}
                                </span>
                              </div>
                              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                                {getCategoryLabel(biz.category)} · {biz.city}, {biz.country}
                                {typeof biz.customCommissionRate === 'number' && (
                                  <span className="ml-1.5 font-mono text-orange-600 dark:text-orange-400">
                                    · Custom rate {biz.customCommissionRate}%
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-neutral-700 dark:text-neutral-300 mt-1 line-clamp-2">
                                {biz.tagline}
                              </p>
                            </button>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditingBusiness(biz)}
                                aria-label={`Edit ${biz.companyName}`}
                                className="p-1.5 rounded-md border border-neutral-200 dark:border-orange-500/20 text-neutral-600 dark:text-neutral-300 hover:text-orange-600 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void onDeleteBusiness(biz.id)}
                                aria-label={`Delete ${biz.companyName}`}
                                className="p-1.5 rounded-md border border-neutral-200 dark:border-red-500/20 text-neutral-500 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Partner Price & Availability Quick Controls */}
                          {onUpdatePartnerListing && (
                            <div className="pt-2 border-t border-neutral-200/70 dark:border-orange-500/15 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="flex items-center gap-1.5">
                                <DollarSign className="w-3.5 h-3.5 text-orange-500" />
                                <span className="text-neutral-500 dark:text-neutral-400">Price:</span>
                                <input
                                  type="number"
                                  min={5}
                                  value={priceVal}
                                  onChange={(e) =>
                                    setListingPriceDrafts((prev) => ({
                                      ...prev,
                                      [biz.id]: e.target.value,
                                    }))
                                  }
                                  className="w-16 px-2 py-1 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 font-mono text-xs text-neutral-950 dark:text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const num = Number(priceVal);
                                    if (Number.isFinite(num) && num > 0) {
                                      void onUpdatePartnerListing(biz.id, { listingPriceUsd: num });
                                      setFeedback(`Updated base price for ${biz.companyName} to $${num.toFixed(2)}.`);
                                    }
                                  }}
                                  className="px-2 py-1 rounded bg-neutral-900 dark:bg-orange-600 text-white font-semibold cursor-pointer"
                                >
                                  Save
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void onUpdatePartnerListing(biz.id, {
                                    availabilityOpen: !availOpen,
                                  })
                                }
                                className={`px-2 py-1 rounded font-semibold cursor-pointer ${
                                  availOpen
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                                }`}
                              >
                                {availOpen ? 'Accepting Bookings' : 'Paused Availability'}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Publish Ad / Offer / Post Form */}
                {activeOwnerBusiness && (
                  <section className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
                    <div>
                      <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                        Create Advertisement or Company Post
                      </h3>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                        Publishing as <strong className="text-neutral-900 dark:text-orange-300">{activeOwnerBusiness.companyName}</strong>
                      </p>
                    </div>

                    <form onSubmit={handleSubmitPost} className="space-y-3.5">
                      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-orange-500/20">
                        {(
                          [
                            { id: 'ad', label: 'Promoted Ad' },
                            { id: 'offer', label: 'Special Deal' },
                            { id: 'update', label: 'News Post' },
                          ] as const
                        ).map((k) => (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() => setPostKind(k.id)}
                            className={`py-1.5 text-[11px] font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                              postKind === k.id
                                ? 'bg-orange-600 text-white'
                                : 'text-neutral-600 dark:text-neutral-300'
                            }`}
                          >
                            {k.label}
                          </button>
                        ))}
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                          Headline
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={140}
                          value={adTitle}
                          onChange={(e) => setAdTitle(e.target.value)}
                          placeholder="e.g., 25% Off Rooftop Suites & Airport Transfers"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                          Promotion Copy &amp; Details
                        </label>
                        <textarea
                          rows={3}
                          required
                          maxLength={1200}
                          value={adBody}
                          onChange={(e) => setAdBody(e.target.value)}
                          placeholder="Share your offer details, availability dates, or company update for travelers..."
                          className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                            Offer Price (USD, optional)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={offerPriceInput}
                            onChange={(e) => setOfferPriceInput(e.target.value)}
                            placeholder="149"
                            className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                            Promo Code (optional)
                          </label>
                          <input
                            type="text"
                            maxLength={40}
                            value={promoCode}
                            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                            placeholder="NAVIA25"
                            className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                            Button CTA Label
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={60}
                            value={ctaLabel}
                            onChange={(e) => setCtaLabel(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                            Showcase Image
                          </label>
                          <select
                            value={adImageKey}
                            onChange={(e) => setAdImageKey(e.target.value as BusinessImageKey)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
                          >
                            {VISUAL_ASSETS.map((v) => (
                              <option key={v.key} value={v.key}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Placement Tier */}
                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setSponsoredTier('standard')}
                          className={`p-3 rounded-xl border text-left cursor-pointer ${
                            sponsoredTier === 'standard'
                              ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/30'
                              : 'border-neutral-200 dark:border-orange-500/20'
                          }`}
                        >
                          <div className="text-xs font-bold text-neutral-950 dark:text-white">
                            Standard Listing
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 font-mono">
                            $0 · Free Post
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSponsoredTier('featured')}
                          className={`p-3 rounded-xl border text-left cursor-pointer ${
                            sponsoredTier === 'featured'
                              ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/30'
                              : 'border-neutral-200 dark:border-orange-500/20'
                          }`}
                        >
                          <div className="text-xs font-bold text-neutral-950 dark:text-white">
                            Featured Ad Boost
                          </div>
                          <div className="text-[11px] text-orange-600 dark:text-orange-400 mt-0.5 font-mono font-semibold">
                            ${FEATURED_AD_BOOST_USD}.00 · Top Feed
                          </div>
                        </button>
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full py-2.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                      >
                        {busy
                          ? 'Publishing...'
                          : sponsoredTier === 'featured'
                            ? `Continue to Pay $${FEATURED_AD_BOOST_USD}.00 & Feature Ad`
                            : 'Publish Ad / Post Now'}
                      </button>
                    </form>
                  </section>
                )}
              </div>

              {/* Right Column: Owner's Published Ads & Live Customer Comments */}
              <div className="lg:col-span-7 space-y-4">
                {/* QR Check-In Verifier, Walk-In Referrals & Partner Payout Breakdown */}
                <section className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <QrCode className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                      <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                        QR Check-In Verifier &amp; Walk-In Tracking
                      </h3>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      Net Partner Earnings: ${ownerStats.totalPartnerNetUsd.toFixed(2)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <form onSubmit={handleVerifyBookingCode} className="space-y-2 p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black">
                      <label className="block text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                        Verify Tourist Booking Code / QR Pass
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={checkInCodeInput}
                          onChange={(e) => setCheckInCodeInput(e.target.value.toUpperCase())}
                          placeholder="e.g. NBO-1234-ABCD"
                          className="flex-1 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                        />
                        <button
                          type="submit"
                          disabled={busy || !checkInCodeInput.trim()}
                          className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Verify Check-In
                        </button>
                      </div>
                    </form>

                    <form onSubmit={handleLogWalkInReferral} className="space-y-2 p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black">
                      <label className="block text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                        Log Walk-In &ldquo;Visited via App&rdquo; ({commissionSettings.walkInReferralDiscountPct}% Referral)
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={walkInGuestName}
                          onChange={(e) => setWalkInGuestName(e.target.value)}
                          placeholder="Guest name or phone"
                          className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                        />
                        <button
                          type="submit"
                          disabled={!walkInGuestName.trim()}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Apply Discount
                        </button>
                      </div>
                    </form>
                  </div>

                  {walkInLog.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      {walkInLog.map((w) => (
                        <span
                          key={w.id}
                          className="px-2 py-1 rounded-md border border-emerald-300 dark:border-emerald-700/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300"
                        >
                          {w.guest} (-{w.discountPct}% · {w.time})
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Per-Booking Partner Payout Breakdown */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-orange-500" />
                      <span>Partner Booking Split Ledger ({ownerStats.partnerBookings.length})</span>
                    </div>
                    {ownerStats.partnerBookings.length === 0 ? (
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Verified bookings routed to your company appear here with transparent Gross | App Commission | Net Share split.
                      </p>
                    ) : (
                      <div className="overflow-x-auto max-h-48 overflow-y-auto">
                        <table className="w-full text-left text-[11px]">
                          <thead>
                            <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                              <th className="py-1.5 pr-2">Code &amp; Service</th>
                              <th className="py-1.5 pr-2 text-right">Gross</th>
                              <th className="py-1.5 pr-2 text-right">App Comm.</th>
                              <th className="py-1.5 pr-2 text-right">Net Share</th>
                              <th className="py-1.5 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 font-mono tabular-nums">
                            {ownerStats.partnerBookings.map((bk) => {
                              const split = calculateBookingSplit({
                                grossAmountUsd: bk.amountUsd,
                                bookingCategory: bk.category,
                              });
                              const netShare =
                                typeof bk.partnerShareUsd === 'number'
                                  ? bk.partnerShareUsd
                                  : split.partnerShareUsd;
                              return (
                                <tr key={bk.id}>
                                  <td className="py-1.5 pr-2 font-sans">
                                    <div className="font-semibold text-neutral-900 dark:text-white truncate max-w-[180px]">
                                      {bk.bookingCode || bk.id.slice(0, 10)}
                                    </div>
                                    <div className="text-[10px] text-neutral-500 truncate max-w-[180px]">
                                      {bk.itemTitle}
                                    </div>
                                    <div className="mt-1">
                                      <TravelerTrustPill uid={bk.userId} />
                                    </div>
                                  </td>
                                  <td className="py-1.5 pr-2 text-right">${bk.amountUsd.toFixed(2)}</td>
                                  <td className="py-1.5 pr-2 text-right text-orange-600 dark:text-orange-400">
                                    -${bk.commissionUsd.toFixed(2)}
                                  </td>
                                  <td className="py-1.5 pr-2 text-right font-bold text-emerald-600 dark:text-emerald-400">
                                    <div>${netShare.toFixed(2)}</div>
                                    <div className="text-[10px] font-normal text-neutral-500">
                                      {(() => {
                                        const cCfg = getCountryConfig(bk.country || activeOwnerBusiness?.city || 'Kenya');
                                        return `${cCfg.currencyCode} · ${cCfg.timezone}`;
                                      })()}
                                    </div>
                                  </td>
                                  <td className="py-1.5 text-right font-sans uppercase text-[10px] font-semibold">
                                    {bk.status}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Traveler Behavior & No-Show Rating (For Completed / Checked-In Bookings) */}
                  {onRateTravelerBehavior && ownerStats.partnerBookings.length > 0 && (
                    <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2.5">
                      <div className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                        <Star className="w-3.5 h-3.5 text-amber-500" />
                        <span>Rate Traveler Punctuality &amp; Behavior</span>
                      </div>
                      <div className="space-y-2">
                        {ownerStats.partnerBookings
                          .filter((bk) => bk.status !== 'cancelled')
                          .slice(0, 4)
                          .map((bk) => {
                            const draftScore =
                              behaviorRatings[bk.id] ?? bk.partnerBehaviorRating ?? 5;
                            const draftNote =
                              behaviorNotes[bk.id] ?? bk.partnerBehaviorNote ?? '';
                            return (
                              <div
                                key={`beh-${bk.id}`}
                                className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black flex flex-col sm:flex-row sm:items-center gap-2 text-[11px]"
                              >
                                <div className="flex-1 min-w-0">
                                  <div className="font-semibold text-neutral-900 dark:text-white truncate">
                                    {bk.bookingCode || bk.id.slice(0, 10)} · {bk.itemTitle}
                                  </div>
                                  {bk.partnerBehaviorRating && (
                                    <div className="text-[10px] text-emerald-700 dark:text-emerald-300">
                                      Saved: {bk.partnerBehaviorRating}/5
                                      {bk.partnerBehaviorNote ? ` — ${bk.partnerBehaviorNote}` : ''}
                                    </div>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  <select
                                    value={draftScore}
                                    aria-label={`Behavior rating for ${bk.itemTitle}`}
                                    onChange={(e) =>
                                      setBehaviorRatings((prev) => ({
                                        ...prev,
                                        [bk.id]: Number(e.target.value),
                                      }))
                                    }
                                    className="px-2 py-1 rounded border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-xs font-mono cursor-pointer"
                                  >
                                    {[5, 4, 3, 2, 1].map((n) => (
                                      <option key={n} value={n}>
                                        {n} ★
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    maxLength={160}
                                    value={draftNote}
                                    onChange={(e) =>
                                      setBehaviorNotes((prev) => ({
                                        ...prev,
                                        [bk.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="On-time / courteous / no-show note"
                                    className="w-40 sm:w-44 px-2 py-1 rounded border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-xs"
                                  />
                                  <button
                                    type="button"
                                    disabled={behaviorSavingId === bk.id}
                                    onClick={async () => {
                                      setBehaviorSavingId(bk.id);
                                      try {
                                        await onRateTravelerBehavior(
                                          bk.id,
                                          draftScore,
                                          draftNote.trim() || 'Punctual & respectful guest'
                                        );
                                        setFeedback(
                                          `Saved traveler behavior feedback (${draftScore}/5) for ${bk.bookingCode || bk.itemTitle}.`
                                        );
                                      } finally {
                                        setBehaviorSavingId(null);
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded bg-neutral-900 dark:bg-orange-600 text-white font-semibold cursor-pointer whitespace-nowrap"
                                  >
                                    {behaviorSavingId === bk.id ? 'Saving...' : 'Save'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </section>

                {/* Partner Verification, Safety Training Checklist & WhatsApp/SMS Booking Alerts */}
                <section className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                        Partner Verification, Safety Training &amp; Instant Alerts
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-300 font-semibold">
                      {[
                        partnerChecklist.licenseUploaded,
                        partnerChecklist.safetyBriefCompleted,
                        partnerChecklist.fairPricePledge,
                      ].filter(Boolean).length}
                      /3 Verified
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <label className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={partnerChecklist.licenseUploaded}
                        onChange={() => toggleChecklistFlag('licenseUploaded')}
                        className="accent-emerald-600 cursor-pointer"
                      />
                      <span>Tour Operator / PSV License &amp; ID On File</span>
                    </label>
                    <label className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={partnerChecklist.safetyBriefCompleted}
                        onChange={() => toggleChecklistFlag('safetyBriefCompleted')}
                        className="accent-emerald-600 cursor-pointer"
                      />
                      <span>Solo &amp; Women-Safe Code of Conduct Completed</span>
                    </label>
                    <label className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={partnerChecklist.fairPricePledge}
                        onChange={() => toggleChecklistFlag('fairPricePledge')}
                        className="accent-emerald-600 cursor-pointer"
                      />
                      <span>Transparent Fair-Price &amp; Zero-Surcharge Pledge</span>
                    </label>
                    <label className="p-2.5 rounded-lg border border-orange-200 dark:border-orange-500/25 bg-orange-50/70 dark:bg-orange-950/25 flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={partnerChecklist.whatsappAlertsEnabled}
                        onChange={() => toggleChecklistFlag('whatsappAlertsEnabled')}
                        className="accent-orange-600 cursor-pointer"
                      />
                      <span>Instant WhatsApp &amp; SMS New-Booking Alerts</span>
                    </label>
                  </div>
                </section>

                {activeOwnerBusiness && (
                  <PartnerGrowthPanel business={activeOwnerBusiness} />
                )}

                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                    My Published Ads, Posts &amp; Customer Comments
                  </h3>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
                    {myPosts.length} campaigns
                  </span>
                </div>

                {myPosts.length === 0 ? (
                  <div className="p-8 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 text-center space-y-2">
                    <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                      No advertisements or posts published yet
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Use the publisher form on the left to promote offers, announce seasonal rates, and start receiving traveler comments.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {myPosts.map((post) => {
                      const postComments = commentsByPost[post.id] || [];
                      return (
                        <article
                          key={post.id}
                          className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white/95 dark:bg-neutral-950/90 overflow-hidden"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-12">
                            <div className="sm:col-span-4 relative min-h-[160px] bg-neutral-900">
                              <img
                                src={resolveVisual(post.imageKey)}
                                alt={post.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="sm:col-span-8 p-5 space-y-3">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex flex-wrap items-center gap-1.5">
                                    <span className="font-semibold text-orange-600 dark:text-orange-400">
                                      {post.postKind === 'ad'
                                        ? 'Promoted Ad'
                                        : post.postKind === 'offer'
                                          ? 'Special Offer'
                                          : 'Company Update'}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{post.sponsoredTier === 'featured' ? 'Featured' : 'Standard'}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className={post.adStatus === 'active' ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 font-semibold'}>
                                      {post.adStatus === 'active' ? 'Active' : 'Paused'}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{formatTimeAgo(post.createdAtMs)}</span>
                                  </div>
                                  <h4 className="font-display text-base font-bold text-neutral-950 dark:text-white mt-1">
                                    {post.title}
                                  </h4>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void onTogglePostStatus(
                                        post.id,
                                        post.adStatus === 'active' ? 'paused' : 'active'
                                      )
                                    }
                                    title={post.adStatus === 'active' ? 'Pause ad' : 'Resume ad'}
                                    className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    {post.adStatus === 'active' ? (
                                      <>
                                        <Pause className="w-3 h-3" />
                                        <span>Pause</span>
                                      </>
                                    ) : (
                                      <>
                                        <Play className="w-3 h-3 text-emerald-500" />
                                        <span>Resume</span>
                                      </>
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void onDeleteBusinessPost(post.id)}
                                    aria-label={`Delete ${post.title}`}
                                    className="p-1.5 rounded-md border border-neutral-200 dark:border-red-500/25 text-neutral-500 hover:text-red-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                                {post.body}
                              </p>

                              {(post.offerPriceUsd !== undefined || post.promoCode) && (
                                <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-neutral-800 dark:text-orange-300 pt-1">
                                  {post.offerPriceUsd !== undefined && (
                                    <span className="font-bold tabular-nums">
                                      Offer: ${post.offerPriceUsd.toFixed(2)} USD
                                    </span>
                                  )}
                                  {post.promoCode && (
                                    <span className="inline-flex items-center gap-1">
                                      <Tag className="w-3 h-3 text-orange-500" />
                                      <span>Code: {post.promoCode}</span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Comments on this Ad / Post */}
                          <div className="border-t border-neutral-200 dark:border-orange-500/15 bg-neutral-50/70 dark:bg-black/60 p-4 space-y-3">
                            <div className="flex items-center justify-between text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                              <span>Customer Comments &amp; Owner Replies ({postComments.length})</span>
                            </div>

                            {postComments.length === 0 ? (
                              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                                No comments on this post yet. Travelers browsing the showcase can ask questions and leave star ratings here.
                              </p>
                            ) : (
                              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                {postComments.map((c) => (
                                  <div
                                    key={c.id}
                                    className={`p-3 rounded-lg border text-xs ${
                                      c.authorRole === 'owner'
                                        ? 'border-orange-300 dark:border-orange-500/35 bg-orange-50/80 dark:bg-orange-950/30'
                                        : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-2 text-[11px]">
                                        <span className="font-bold text-neutral-950 dark:text-white">
                                          {c.authorName}
                                        </span>
                                        <span aria-hidden="true">·</span>
                                        <span className={c.authorRole === 'owner' ? 'text-orange-600 dark:text-orange-400 font-semibold' : 'text-neutral-500 dark:text-neutral-400'}>
                                          {c.authorRole === 'owner' ? 'Business Owner' : 'Traveler'}
                                        </span>
                                        {c.rating !== undefined && (
                                          <>
                                            <span aria-hidden="true">·</span>
                                            <span className="inline-flex items-center gap-0.5 text-amber-500 font-mono">
                                              <Star className="w-3 h-3 fill-amber-500" />
                                              <span>{c.rating}/5</span>
                                            </span>
                                          </>
                                        )}
                                        <span aria-hidden="true">·</span>
                                        <span className="text-neutral-500 dark:text-neutral-400">
                                          {formatTimeAgo(c.createdAtMs)}
                                        </span>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => void onDeleteComment(post.id, c.id)}
                                        aria-label="Remove comment"
                                        className="text-neutral-400 hover:text-red-500 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                    <p className="text-neutral-800 dark:text-neutral-200 mt-1">
                                      {c.body}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Reply as Owner Input */}
                            <div className="flex items-center gap-2 pt-1">
                              <input
                                type="text"
                                maxLength={800}
                                value={commentDrafts[post.id] || ''}
                                onChange={(e) =>
                                  setCommentDrafts((prev) => ({
                                    ...prev,
                                    [post.id]: e.target.value,
                                  }))
                                }
                                placeholder={`Reply as ${post.companyName} owner...`}
                                className="flex-1 px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
                              />
                              <button
                                type="button"
                                disabled={busy || !(commentDrafts[post.id] || '').trim()}
                                onClick={() => void handlePostComment(post)}
                                className="px-3.5 py-2 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                              >
                                <Send className="w-3 h-3" />
                                <span>Reply</span>
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Owner Comments Inbox View */}
      {portalView === 'inbox' && (
        <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                Customer Comments to Your Business
              </h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Inspect every traveler comment, review score, and question across all your ads and company posts.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Activity' },
                  { id: 'traveler', label: 'Traveler Comments' },
                  { id: 'unanswered', label: 'Needs Reply' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setInboxFilter(f.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                    inboxFilter === f.id
                      ? 'bg-orange-600 text-white'
                      : 'bg-neutral-100 dark:bg-black text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {myIncomingComments.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                No matching comments right now
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Publish active ads in Owner Studio or switch to Public Ad Feed to see how travelers engage with partner businesses.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {myIncomingComments.map((c) => {
                const parentPost = businessPosts.find((p) => p.id === c.postId);
                return (
                  <div
                    key={c.id}
                    className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong className="text-neutral-950 dark:text-white">
                          {c.authorName}
                        </strong>
                        <span aria-hidden="true">·</span>
                        <span className={c.authorRole === 'owner' ? 'text-orange-600 dark:text-orange-400 font-semibold' : 'text-neutral-500 dark:text-neutral-400'}>
                          {c.authorRole === 'owner' ? 'Owner Reply' : 'Traveler Review'}
                        </span>
                        {c.rating !== undefined && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 text-amber-500 font-mono">
                              <Star className="w-3 h-3 fill-amber-500" />
                              <span>{c.rating}/5</span>
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="text-neutral-500 dark:text-neutral-400">
                          {formatTimeAgo(c.createdAtMs)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {parentPost && (
                          <span className="text-[11px] text-orange-600 dark:text-orange-400 font-medium">
                            On: {parentPost.title}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void onDeleteComment(c.postId, c.id)}
                          aria-label="Delete comment"
                          className="text-neutral-400 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-neutral-800 dark:text-neutral-200">
                      {c.body}
                    </p>
                    <PartnerInboxTranslatorButton text={c.body} targetLangName="English" />

                    {parentPost && c.authorRole === 'traveler' && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          maxLength={800}
                          value={commentDrafts[parentPost.id] || ''}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [parentPost.id]: e.target.value,
                            }))
                          }
                          placeholder={`Reply publicly as ${parentPost.companyName}...`}
                          className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
                        />
                        <button
                          type="button"
                          disabled={busy || !(commentDrafts[parentPost.id] || '').trim()}
                          onClick={() => void handlePostComment(parentPost)}
                          className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Post Reply
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Public Business Directory & Ad Feed View */}
      {portalView === 'feed' && (
        <div className="space-y-5">
          {/* Search & Filters */}
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 flex flex-col md:flex-row items-stretch md:items-center gap-3">
            <input
              type="text"
              value={feedSearch}
              onChange={(e) => setFeedSearch(e.target.value)}
              placeholder="Search partner companies, travel deals, cities, or offers..."
              className="flex-1 px-3.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
            />
            <select
              value={feedCategory}
              onChange={(e) =>
                setFeedCategory(e.target.value as 'all' | BusinessCategory)
              }
              aria-label="Filter businesses by category"
              className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
            >
              <option value="all">All Categories</option>
              {BUSINESS_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <div className="inline-flex rounded-lg bg-neutral-100 dark:bg-black p-1 border border-neutral-200 dark:border-orange-500/20 text-xs">
              <button
                type="button"
                onClick={() => setFeedCityFilter('all')}
                className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                  feedCityFilter === 'all'
                    ? 'bg-orange-600 text-white'
                    : 'text-neutral-600 dark:text-neutral-300'
                }`}
              >
                All Cities
              </button>
              <button
                type="button"
                onClick={() => setFeedCityFilter('current')}
                className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                  feedCityFilter === 'current'
                    ? 'bg-orange-600 text-white'
                    : 'text-neutral-600 dark:text-neutral-300'
                }`}
              >
                Current City
              </button>
            </div>
            <button
              type="button"
              onClick={() => setFeedCommunityOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer whitespace-nowrap ${
                feedCommunityOnly
                  ? 'border-emerald-500 bg-emerald-600 text-white'
                  : 'border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-200 hover:border-emerald-500'
              }`}
            >
              <HeartHandshake className="w-3.5 h-3.5" />
              <span>Community Tourism</span>
            </button>
          </div>

          {publicFeedPosts.length === 0 ? (
            <div className="p-10 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 text-center space-y-3">
              <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                No active business advertisements match your filters yet
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Own a travel, hospitality, mobility, or dining company? Switch to Owner Studio to publish your first ad.
              </p>
              <button
                type="button"
                onClick={() => setPortalView('owner')}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
              >
                Open Owner Studio
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {publicFeedPosts.map((post) => {
                const biz = businesses.find((b) => b.id === post.businessId);
                const isPartnerVerified = !biz || biz.verificationStatus === 'verified';
                const completedBookingMatch = bookings.find(
                  (bk) =>
                    bk.status === 'completed' &&
                    (bk.partnerId === post.businessId ||
                      bk.placeName.toLowerCase().includes(post.companyName.toLowerCase()) ||
                      bk.city.toLowerCase() === post.city.toLowerCase())
                );
                const hasCompletedBooking = Boolean(completedBookingMatch);
                const thread = commentsByPost[post.id] || [];
                const travelerRatings = thread.filter(
                  (c) => typeof c.rating === 'number'
                );
                const avgRating =
                  travelerRatings.length > 0
                    ? (
                        travelerRatings.reduce((acc, c) => acc + (c.rating || 0), 0) /
                        travelerRatings.length
                      ).toFixed(1)
                    : null;
                const isOwnerViewing = post.ownerUid === currentUserUid;

                return (
                  <article
                    key={post.id}
                    className={`rounded-xl border bg-white/95 dark:bg-neutral-950/90 overflow-hidden flex flex-col ${
                      post.sponsoredTier === 'featured'
                        ? 'border-orange-500/70'
                        : 'border-neutral-200 dark:border-orange-500/20'
                    }`}
                  >
                    <div className="relative h-48 bg-neutral-900">
                      <img
                        src={resolveVisual(post.imageKey)}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                      <div className="absolute bottom-0 inset-x-0 p-4 text-white">
                        <div className="text-[11px] text-orange-300 font-medium flex flex-wrap items-center gap-1.5">
                          <span>
                            {post.sponsoredTier === 'featured'
                              ? 'Sponsored Featured Ad'
                              : post.postKind === 'offer'
                                ? 'Special Offer'
                                : 'Partner Post'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{post.companyName}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {post.city}, {post.country}
                          </span>
                        </div>
                        <h4 className="font-display text-lg font-bold mt-0.5">
                          {post.title}
                        </h4>
                      </div>
                    </div>

                    <div className="p-5 space-y-3 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{getCategoryLabel(post.category)}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              isPartnerVerified
                                ? 'text-emerald-700 dark:text-emerald-300'
                                : 'text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {isPartnerVerified ? 'Verified Partner' : 'Pending Verification'}
                          </span>
                          {biz?.communityTourismBadge && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                                <HeartHandshake className="w-3.5 h-3.5" />
                                <span>Community Giveback</span>
                              </span>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-2 font-mono tabular-nums">
                          {avgRating && (
                            <span className="inline-flex items-center gap-1 text-amber-500 font-semibold">
                              <Star className="w-3.5 h-3.5 fill-amber-500" />
                              <span>{avgRating}</span>
                            </span>
                          )}
                          <span>{thread.length} comments</span>
                        </div>
                      </div>

                      {biz?.communityTourismBadge && biz.communityGivebackNote && (
                        <div className="text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-500/20 rounded-lg px-3 py-2">
                          Community Impact: {biz.communityGivebackNote}
                        </div>
                      )}

                      <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                        {post.body}
                      </p>

                      {(post.offerPriceUsd !== undefined || post.promoCode) && (
                        <div className="flex flex-wrap items-center gap-4 text-xs font-mono text-orange-600 dark:text-orange-400">
                          {post.offerPriceUsd !== undefined && (
                            <span className="font-bold tabular-nums">
                              From ${post.offerPriceUsd.toFixed(2)} USD (0% App Fee)
                            </span>
                          )}
                          {post.promoCode && (
                            <span className="inline-flex items-center gap-1 font-semibold">
                              <Tag className="w-3.5 h-3.5" />
                              <span>Promo: {post.promoCode}</span>
                            </span>
                          )}
                        </div>
                      )}

                      {biz && (
                        <div className="pt-2 border-t border-neutral-100 dark:border-orange-500/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3 h-3 text-orange-500" />
                              <span>{biz.contactPhone}</span>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Mail className="w-3 h-3 text-orange-500" />
                              <span>{biz.contactEmail}</span>
                            </span>
                            {biz.websiteUrl && sanitizeHttpUrl(biz.websiteUrl, '') && (
                              <a
                                href={sanitizeHttpUrl(biz.websiteUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400 hover:underline"
                              >
                                <Globe className="w-3 h-3" />
                                <span>Website</span>
                              </a>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectCity(post.cityId)}
                              className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 hover:border-orange-500 text-neutral-800 dark:text-neutral-200 font-medium cursor-pointer"
                            >
                              Focus {post.city}
                            </button>
                            {onMessageBusiness && (
                              <button
                                type="button"
                                disabled={!isPartnerVerified}
                                onClick={() => onMessageBusiness(biz)}
                                className={`px-3 py-1 rounded-md font-semibold ${
                                  isPartnerVerified
                                    ? 'bg-orange-600 hover:bg-orange-500 text-white cursor-pointer'
                                    : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-500 cursor-not-allowed'
                                }`}
                              >
                                {isPartnerVerified ? post.ctaLabel : 'Bookings Pending Verification'}
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Traveler & Owner Comment Thread (Star reviews gated on completed booking) */}
                      <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-neutral-700 dark:text-neutral-300">
                          <span>Verified Reviews &amp; Q&amp;A</span>
                          {!isOwnerViewing && !hasCompletedBooking && (
                            <span className="text-[10px] font-normal text-amber-700 dark:text-amber-300">
                              Star reviews require a completed booking
                            </span>
                          )}
                        </div>

                        {thread.length > 0 && (
                          <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                            {thread.map((c) => (
                              <div
                                key={c.id}
                                className={`p-2.5 rounded-lg border text-xs ${
                                  c.authorRole === 'owner'
                                    ? 'border-orange-300 dark:border-orange-500/35 bg-orange-50/70 dark:bg-orange-950/30'
                                    : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-semibold text-neutral-950 dark:text-white">
                                      {c.authorName}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className={c.authorRole === 'owner' ? 'text-orange-600 dark:text-orange-400 font-semibold' : 'text-neutral-500'}>
                                      {c.authorRole === 'owner'
                                        ? 'Business Owner'
                                        : c.verifiedBookingId
                                          ? `Photo-Verified Traveler · Visited ${new Date(c.createdAtMs).toLocaleDateString()}`
                                          : 'Verified Traveler'}
                                    </span>
                                    {c.rating !== undefined && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="inline-flex items-center gap-0.5 text-amber-500 font-mono">
                                          <Star className="w-3 h-3 fill-amber-500" />
                                          <span>{c.rating}/5</span>
                                        </span>
                                      </>
                                    )}
                                  </div>
                                  {(c.authorUid === currentUserUid ||
                                    c.ownerUid === currentUserUid ||
                                    isAdmin) && (
                                    <button
                                      type="button"
                                      onClick={() => void onDeleteComment(post.id, c.id)}
                                      aria-label="Delete comment"
                                      className="text-neutral-400 hover:text-red-500 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                <p className="text-neutral-800 dark:text-neutral-200 mt-1">
                                  {c.body}
                                </p>
                                {c.reviewPhotoDataUrl && (
                                  <div className="mt-2">
                                    <img
                                      src={c.reviewPhotoDataUrl}
                                      alt={`Verified visit photo by ${c.authorName}`}
                                      className="h-28 w-auto max-w-full object-cover rounded-md border border-neutral-200 dark:border-neutral-700"
                                    />
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {!isOwnerViewing && hasCompletedBooking && commentPhotos[post.id] && (
                          <div className="flex items-center gap-2.5 p-2 rounded-lg border border-emerald-300 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/20 text-[11px]">
                            <img
                              src={commentPhotos[post.id]}
                              alt="Attached verified visit preview"
                              className="h-12 w-16 object-cover rounded border border-neutral-300 dark:border-neutral-700"
                            />
                            <span className="text-emerald-700 dark:text-emerald-300 font-medium flex-1">
                              Verified visit photo attached (check-in verified)
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCommentPhotos((prev) => {
                                  const next = { ...prev };
                                  delete next[post.id];
                                  return next;
                                })
                              }
                              className="text-neutral-500 hover:text-red-500 font-semibold cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          {!isOwnerViewing && hasCompletedBooking && (
                            <>
                              <select
                                value={commentRatings[post.id] || 5}
                                onChange={(e) =>
                                  setCommentRatings((prev) => ({
                                    ...prev,
                                    [post.id]: Number(e.target.value),
                                  }))
                                }
                                aria-label="Verified review star rating"
                                className="px-2 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-900 dark:text-neutral-100 cursor-pointer"
                              >
                                <option value={5}>5 Stars</option>
                                <option value={4}>4 Stars</option>
                                <option value={3}>3 Stars</option>
                                <option value={2}>2 Stars</option>
                                <option value={1}>1 Star</option>
                              </select>
                              <label
                                title="Attach verified visit photo"
                                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-200 hover:border-orange-500 text-xs font-medium cursor-pointer"
                              >
                                <Camera className="w-3.5 h-3.5 text-orange-500" />
                                <span>{commentPhotos[post.id] ? 'Photo Ready' : 'Add Photo'}</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => handleReviewPhotoSelect(post.id, e.target.files?.[0])}
                                  className="sr-only"
                                />
                              </label>
                            </>
                          )}
                          <input
                            type="text"
                            maxLength={800}
                            value={commentDrafts[post.id] || ''}
                            onChange={(e) =>
                              setCommentDrafts((prev) => ({
                                ...prev,
                                [post.id]: e.target.value,
                              }))
                            }
                            placeholder={
                              isOwnerViewing
                                ? `Reply as ${post.companyName} owner...`
                                : hasCompletedBooking
                                  ? `Share verified photo review for ${post.companyName}...`
                                  : `Ask ${post.companyName} a pre-booking question...`
                            }
                            className="flex-1 min-w-[160px] px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                          />
                          <button
                            type="button"
                            disabled={busy || !(commentDrafts[post.id] || '').trim()}
                            onClick={() => {
                              if (!isOwnerViewing && !hasCompletedBooking) {
                                const body = (commentDrafts[post.id] || '').trim();
                                if (!body) return;
                                setBusy(true);
                                void onCreateComment({ post, body }).finally(() => {
                                  setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
                                  setBusy(false);
                                });
                                return;
                              }
                              void handlePostComment(post, completedBookingMatch?.id);
                            }}
                            className="px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            {isOwnerViewing
                              ? 'Reply'
                              : hasCompletedBooking
                                ? 'Post Verified Review'
                                : 'Ask Question'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Featured Ad Boost Checkout Modal */}
      {boostCheckoutOpen && activeOwnerBusiness && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Sponsor Featured Advertisement"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl">
            <div className="sticky top-0 z-10 px-5 py-4 border-b border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  Sponsor Featured Ad · ${FEATURED_AD_BOOST_USD}.00
                </h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {activeOwnerBusiness.companyName} · Priority placement across NaviaGlobal
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBoostCheckoutOpen(false)}
                aria-label="Close ad checkout"
                className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmFeaturedPayment} className="p-5 space-y-4">
              <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-1 text-xs">
                <div className="font-semibold text-neutral-950 dark:text-white">
                  {adTitle}
                </div>
                <div className="text-neutral-500 dark:text-neutral-400">
                  Ad Sponsorship Fee: <strong className="font-mono text-orange-600 dark:text-orange-400">${FEATURED_AD_BOOST_USD}.00 USD</strong>
                </div>
              </div>

              <PaymentMethodSelector
                value={paymentState}
                onChange={setPaymentState}
                walletBalanceUsd={walletBalanceUsd}
                amountUsd={FEATURED_AD_BOOST_USD}
                includeWallet={true}
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100 dark:border-orange-500/15">
                <button
                  type="button"
                  onClick={() => setBoostCheckoutOpen(false)}
                  className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {busy
                    ? 'Authorizing & Publishing...'
                    : `Pay $${FEATURED_AD_BOOST_USD}.00 & Publish Ad`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
