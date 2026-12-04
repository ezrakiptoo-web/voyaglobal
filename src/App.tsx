import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeftRight,
  Camera,
  Eye,
  EyeOff,
  Globe,
  Headphones,
  KeyRound,
  Languages,
  LifeBuoy,
  Lock,
  LogOut,
  Luggage,
  MessageSquare,
  Moon,
  Plus,
  Settings,
  Share2,
  ShieldCheck,
  Sun,
  Tag,
  WifiOff,
  Users,
  Smartphone,
  ShieldAlert,
  BookOpen,
  Building2,
} from 'lucide-react';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from './firebase';
import { SUPPORTED_LANGUAGES, getT } from './i18n/translations';
import {
  GLOBAL_CITIES,
  HOTEL_LISTINGS,
  MOBILITY_LISTINGS,
  STAY_LISTINGS,
} from './data/globalData';
import { VERIFIED_NETWORK_ROSTER } from './data/verifiedNetworkData';
import type {
  AdminCommissionRecord,
  AppLockTimeout,
  AppTab,
  BillingCycle,
  BiometricCredentialRecord,
  BookingCategory,
  BookingRecord,
  BudgetCategoryKey,
  BusinessAdStatus,
  BusinessCategory,
  BusinessCommentRecord,
  BusinessImageKey,
  BusinessPostKind,
  BusinessPostRecord,
  BusinessProfileRecord,
  BusinessSponsoredTier,
  ChecklistCategory,
  CommissionCategoryKey,
  CommunityLikeRecord,
  CommunityPostRecord,
  CommunityReplyRecord,
  CommunityStoryRecord,
  CommunityTopic,
  CrowdAlertCategory,
  CrowdAlertRecord,
  CrowdAlertSeverity,
  EsimPlanItem,
  FeatureSwitchKey,
  FeatureSwitchesState,
  LivePriceReportRecord,
  LocalEventRecord,
  LocalEventRsvpRecord,
  LocalEventType,
  LoungeMessageRecord,
  MessageRole,
  ModerationReportRecord,
  MpesaWithdrawalRecord,
  OfflineMapPin,
  OfflineTravelCache,
  OwnerAuditLogRecord,
  PassportStampRecord,
  PassportStampType,
  PayPalPayoutRecord,
  PaymentMethodType,
  PlaceTransactionRecord,
  PriceAlertListingType,
  PriceAlertRecord,
  QuestProgressRecord,
  ScavengerQuestType,
  SplitExpenseRecord,
  SplitGroupRecord,
  SubscriptionTier,
  ThemeMode,
  TourActivityRecord,
  TravelDocumentRecord,
  TravelDocumentType,
  TravelJournalEntryRecord,
  TravelMessageRecord,
  TripBudgetRecord,
  TripChecklistItem,
  TripChecklistRecord,
  TripIntentType,
  TripPlanRecord,
  UserPrivateSecurity,
  UserProfile,
  UserRoleMode,
  VisitedPlaceCategory,
  VisitedPlaceRecord,
  WifiHotspotRecord,
  WifiSpeedReportRecord,
  WifiVenueType,
  WildlifeSightingRecord,
} from './types';
import { generateBase32Secret } from './utils/totp';
import {
  buildAndSaveOfflineCache,
  clearOfflineTravelCache,
  getOfflineCacheBytes,
  readOfflineModeFlag,
  readOfflineTravelCache,
  writeOfflineModeFlag,
} from './utils/offlineCache';
import {
  clearAllOfflineMaps,
  getOfflineMapsBytes,
  readOfflineMapPacks,
  readOfflineSavedRoutes,
  saveAllCityMapPacks,
  saveOfflineCityMapPack,
} from './utils/offlineMapPacks';
import {
  clearCompletedOfflineWithdrawals,
  enqueueOfflineWithdrawal,
  getPendingOfflineTotals,
  readOfflineWithdrawals,
  removeOfflineWithdrawal,
  saveOfflineWalletSnapshot,
  updateOfflineWithdrawal,
} from './utils/offlineWithdrawals';
import {
  normalizeMpesaPhoneInput,
  readAutoSettleAllOwnerRevenue,
  syncMpesaOwnerConfig,
  writeAutoSettleAllOwnerRevenue,
} from './utils/mpesa';
import {
  isValidPayPalEmail,
  syncPayPalOwnerConfig,
} from './utils/paypal';
import { getCurrentDeviceLabel } from './utils/webauthn';
import { AuthGate, type LoginEntryRole } from './components/AuthGate';
import {
  TopNavBar,
  type TravelerFeatureShortcut,
} from './components/TopNavBar';
import {
  ExploreMarketplace,
  type MarketplaceSection,
} from './components/ExploreMarketplace';
import {
  MapsNavigator,
  readEcoCarbonStats,
  recordEcoTripSavings,
} from './components/MapsNavigator';
import { DestinationIntel } from './components/DestinationIntel';
import { WalletSavingsView } from './components/WalletSavingsView';
import { TRIP_BUDGET_CATEGORIES } from './components/BudgetTracker';
import {
  BudgetNotifications,
  getBudgetWarnings,
} from './components/BudgetNotifications';
import { PriceDropNotifications } from './components/PriceDropNotifications';
const AdminSettlements = lazy(() =>
  import('./components/AdminSettlements').then((m) => ({ default: m.AdminSettlements }))
);
import { TourTimerPanel } from './components/TourTimerPanel';
import { AiConciergeDrawer } from './components/AiConciergeDrawer';
import { RescueSosModal } from './components/RescueSosModal';
import { Security2faModal } from './components/Security2faModal';
import { SettingsModal } from './components/SettingsModal';
import { OfflineVaultModal } from './components/OfflineVaultModal';
import { AddMoneyModal } from './components/AddMoneyModal';
import { MpesaConnectModal } from './components/MpesaAccountPanel';
import { PayPalConnectModal } from './components/PayPalAccountPanel';
import { PlaneBookingPlatform } from './components/PlaneBookingPlatform';
import { HotelsBookingPlatform } from './components/HotelsBookingPlatform';
import { VisitedPlacesHistory } from './components/VisitedPlacesHistory';
import { CommunityHub } from './components/CommunityHub';
import { BusinessPortal } from './components/BusinessPortal';
import { GlobalPreferencesProvider } from './context/GlobalPreferencesContext';
import GlobalDiscoveryHub from './components/GlobalDiscoveryHub';
import VoyaReplayHub from './components/VoyaReplayHub';
import VoyaLayoverMode from './components/VoyaLayoverMode';
import {
  CurrencyConverterModal,
  getCityCurrencyCode,
} from './components/CurrencyConverter';
import { LanguageTranslatorModal } from './components/LanguageTranslator';
import {
  WorldClockChip,
  WorldClockModal,
} from './components/WorldClockSystem';
import {
  MonetizationHub,
  type TravelAddOnPass,
} from './components/MonetizationHub';
import {
  readEncryptedOfflineDocVault,
  readOfflineDocVault,
  writeOfflineDocVault,
} from './components/DocumentVault';
import {
  generateSecureId,
  generateSecureToken,
  parseValidatedQueryParams,
} from './utils/securityValidation';
import {
  readOfflineTripChecklists,
  writeOfflineTripChecklists,
} from './components/TripChecklistsPanel';
import {
  FieldToolkitHub,
  type FieldKitSubView,
} from './components/FieldToolkitHub';
import {
  readOfflinePassportStamps,
  readOfflineQuestProgress,
  writeOfflinePassportStamps,
  writeOfflineQuestProgress,
} from './components/PassportQuestsPanel';
import {
  readOfflineSplitExpenses,
  readOfflineSplitGroups,
  writeOfflineSplitExpenses,
  writeOfflineSplitGroups,
} from './components/GroupExpenseSplitter';
import { SearchDirectory } from './components/SearchDirectory';
import {
  MpesaToolkitPay,
  type MpesaToolkitPayPayload,
  type MpesaToolkitPayReceipt,
} from './components/MpesaToolkitPay';
import { BookingsManagerModal } from './components/BookingsManagerModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import {
  CoveredHub,
  type CoveredPillar,
  type CoveredPurchasePayload,
} from './components/CoveredHub';
import type {
  VerifiedRideBookingPayload,
  DirectTipPayload,
} from './components/VerifiedNetworkHub';
import {
  buildShareableTripLink,
  copyDeepLinkToClipboard,
  parseSharedTripFromSearch,
  type SharedTripBundle,
} from './utils/shareLink';
import {
  PaymentPinChallengeModal,
  SecurityPinPasswordModal,
  type PaymentPinChallengeRequest,
} from './components/PaymentPinPasswordModal';
import { AppLockOverlay } from './components/AppLockOverlay';
import { HomeDashboard } from './components/HomeDashboard';
import { AiGuideHub } from './components/AiGuideHub';
import { PassportRewardsHub } from './components/PassportRewardsHub';
import { TravelerProfileHub } from './components/TravelerProfileHub';
import { SmartItineraryBuilder } from './components/SmartItineraryBuilder';
import { SustainabilityDashboard } from './components/SustainabilityDashboard';
import { PublicTripShareView } from './components/PublicTripShareView';
import { PublicInvestorView } from './components/PublicInvestorView';
import { PublicBagTagFoundView } from './components/PublicBagTagFoundView';
import { BudgetGuardBanner } from './components/BudgetGuardBanner';
import { TripCountdownMemoriesPanel } from './components/TripCountdownMemoriesPanel';
import {
  SafetyCheckInPromptModal,
  type ActiveSafetyCheckInSession,
} from './components/SafetyCheckInManager';
import { LiveTripTrackerView } from './modules/liveTracker/LiveTripTrackerView';
import { SafetyAlertsView } from './modules/safetyAlerts/SafetyAlertsView';
import { FamilyHubView } from './modules/familyHub/FamilyHubView';
import {
  InAppCallsHub,
  type CallLaunchIntent,
} from './modules/inAppCalls/InAppCallsHub';
import { ExperiencesAndBucketView } from './modules/experiences/ExperiencesAndBucketView';
import { CreatorAndImpactHub } from './modules/communityImpact/CreatorAndImpactHub';
import { PrivacyDataCenter } from './modules/communityImpact/PrivacyDataCenter';
import { TripInSentencePlanner } from './modules/aiConcierge/TripInSentencePlanner';
import { ConciergeMemoryPanel } from './modules/aiConcierge/ConciergeMemoryPanel';
import { AiPhotoRecapStudio } from './modules/aiConcierge/AiPhotoRecapStudio';
import { calculateCommunityFundAllocationUsd } from './modules/platformSettings/dynamicRatesConfig';
import { MessageCenterHub } from './modules/messageCenter/MessageCenterHub';
import {
  loadCenterNotifications,
  loadConversations,
} from './modules/messageCenter/messageCenterStore';
import { TravelVaultHub } from './modules/travelVault/TravelVaultHub';
import { VideoPanelHub } from './components/VideoPanelHub';
import { GlobalEsimHub } from './components/GlobalEsimHub';
import { OfflineEmergencyCard } from './components/OfflineEmergencyCard';
import { VisaEntryTippingGuide } from './components/VisaEntryTippingGuide';
import { PartnerOnboardingModal } from './components/PartnerOnboardingModal';
import { LegalTrustModals, type LegalDocType } from './components/LegalTrustModals';
import { NaviaRewardsReferralWidget } from './components/NaviaRewardsReferralWidget';
import type {
  OwnerPaymentChannel,
  OwnerRevenueSourceKey,
  SessionRoleResponse,
  VaultShareCardPayload,
} from './types';

function getOrCreateClientDeviceToken(): string {
  if (typeof window === 'undefined') return 'ssr-device';
  const key = 'vg_device_token_v1';
  const existing = window.localStorage.getItem(key);
  if (existing && existing.trim().length >= 12) return existing.trim();
  const generated = generateSecureId('dev');
  window.localStorage.setItem(key, generated);
  return generated;
}

function isRestrictedOwnerUrl(loc: Location): boolean {
  const p = loc.pathname.toLowerCase();
  if (/^\/(owner|admin|earnings|settlements|payouts)(\/|$)/.test(p)) {
    return true;
  }
  const params = new URLSearchParams(loc.search);
  const tabParam = (params.get('tab') || params.get('view') || '').toLowerCase();
  if (['admin', 'owner', 'earnings', 'settlements', 'payouts'].includes(tabParam)) {
    return true;
  }
  const h = loc.hash.replace(/^#\/?/, '').toLowerCase();
  if (['admin', 'owner', 'earnings', 'settlements', 'payouts'].includes(h)) {
    return true;
  }
  return false;
}

class UserActionError extends Error {}

function makeId(prefix: string): string {
  return generateSecureId(prefix);
}

function mapPaymentMethodToOwnerChannel(method?: string): OwnerPaymentChannel {
  if (method === 'mpesa') return 'mpesa';
  if (method === 'paypal') return 'paypal';
  if (method === 'wallet') return 'wallet';
  if (method === 'bank') return 'bank';
  return 'card';
}

function toMs(val: unknown): number {
  if (typeof val === 'number') return val;
  if (val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return Date.now();
}

export default function App() {
  const [publicTripShareToken, setPublicTripShareToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseValidatedQueryParams(window.location.search, window.location.pathname)
      .tripShareToken;
  });
  const [publicInvestorToken, setPublicInvestorToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseValidatedQueryParams(window.location.search, window.location.pathname)
      .investorToken;
  });
  const [publicBagTagToken, setPublicBagTagToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return parseValidatedQueryParams(window.location.search, window.location.pathname)
      .bagTagToken;
  });
  const [pendingInviteCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const clean = parseValidatedQueryParams(
      window.location.search,
      window.location.pathname
    ).inviteCode;
    if (clean) {
      sessionStorage.setItem('vg_pending_invite_code', clean);
      return clean;
    }
    return sessionStorage.getItem('vg_pending_invite_code');
  });
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [theme, setTheme] = useState<ThemeMode>(() =>
    typeof window !== 'undefined' && localStorage.getItem('vg_theme_v2') === 'light'
      ? 'light'
      : 'dark'
  );
  const [initialSharedTrip] = useState<SharedTripBundle | null>(() =>
    typeof window !== 'undefined'
      ? parseSharedTripFromSearch(window.location.search)
      : null
  );
  const [sharedTripBanner, setSharedTripBanner] =
    useState<SharedTripBundle | null>(initialSharedTrip);
  const [sharedImporting, setSharedImporting] = useState(false);
  const skipInitialProfileCityRef = useRef(Boolean(initialSharedTrip));
  const [activeTripShare, setActiveTripShare] = useState<{
    token: string;
    url: string;
  } | null>(null);
  const [safetyCheckIn, setSafetyCheckIn] =
    useState<ActiveSafetyCheckInSession | null>(null);

  const initialCallRoomCode = useMemo(() => {
    if (typeof window === 'undefined') return null;
    return parseValidatedQueryParams(window.location.search, window.location.pathname)
      .callRoomCode;
  }, []);

  const [language, setLanguage] = useState('en');
  const [activeTab, setActiveTab] = useState<AppTab>(() =>
    initialCallRoomCode ? 'calls' : initialSharedTrip?.tab || 'home'
  );
  const [roleMode, setRoleMode] = useState<UserRoleMode>('tourist');
  const [selectedCityId, setSelectedCityId] = useState(
    () => initialSharedTrip?.cityId || 'nairobi'
  );
  const [recentlyViewedCityIds, setRecentlyViewedCityIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return ['nairobi'];
    try {
      const raw = localStorage.getItem('vg_recent_cities_v1');
      const parsed = raw ? (JSON.parse(raw) as string[]) : [];
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : ['nairobi'];
    } catch {
      return ['nairobi'];
    }
  });
  const [familyModeEnabled, setFamilyModeEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('vg_family_mode_v1') === 'true';
  });

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [security, setSecurity] = useState<UserPrivateSecurity | null>(null);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [transactions, setTransactions] = useState<PlaceTransactionRecord[]>([]);
  const [activities, setActivities] = useState<TourActivityRecord[]>([]);
  const [messages, setMessages] = useState<TravelMessageRecord[]>([]);
  const [communityPosts, setCommunityPosts] = useState<CommunityPostRecord[]>([]);
  const [communityReplies, setCommunityReplies] = useState<CommunityReplyRecord[]>([]);
  const [communityLikes, setCommunityLikes] = useState<CommunityLikeRecord[]>([]);
  const [loungeMessages, setLoungeMessages] = useState<LoungeMessageRecord[]>([]);
  const [tripPlans, setTripPlans] = useState<TripPlanRecord[]>([]);
  const [visitedPlaces, setVisitedPlaces] = useState<VisitedPlaceRecord[]>([]);
  const [budgets, setBudgets] = useState<TripBudgetRecord[]>([]);
  const [priceAlerts, setPriceAlerts] = useState<PriceAlertRecord[]>([]);
  const [focusAlertSignal, setFocusAlertSignal] = useState<{
    listingId: string;
    listingType: PriceAlertListingType;
    nonce: number;
  } | null>(null);
  const [myTripsSubView, setMyTripsSubView] = useState<
    'itinerary' | 'sustainability' | 'esim' | 'emergency' | 'visa_tipping' | 'rewards'
  >('itinerary');
  const [walletInitialTab, setWalletInitialTab] = useState<'wallet' | 'splitter'>('wallet');
  const [partnerOnboardingOpen, setPartnerOnboardingOpen] = useState(false);
  const [legalDocModal, setLegalDocModal] = useState<LegalDocType | null>(null);
  const [mapBookTarget, setMapBookTarget] = useState<{
    title: string;
    section?: 'stays' | 'hotels' | 'mobility' | 'aviation';
    nonce: number;
  } | null>(null);
  const priceAlertsRef = useRef<PriceAlertRecord[]>([]);
  const notifiedPriceAlertsRef = useRef<Set<string>>(new Set());
  const [travelDocuments, setTravelDocuments] = useState<TravelDocumentRecord[]>([]);
  const [tripChecklists, setTripChecklists] = useState<TripChecklistRecord[]>([]);
  const [fieldKitInitialView, setFieldKitInitialView] = useState<FieldKitSubView>('wifi');
  const [exploreInitialSection, setExploreInitialSection] = useState<MarketplaceSection | undefined>(undefined);
  const [coveredInitialPillar, setCoveredInitialPillar] = useState<CoveredPillar>('before');
  const [messageCenterInitialTab, setMessageCenterInitialTab] = useState<
    'chats' | 'bookings' | 'support' | 'notifications'
  >('chats');
  const [trustBadgeDefaultOpen, setTrustBadgeDefaultOpen] = useState(false);
  const [wifiHotspots, setWifiHotspots] = useState<WifiHotspotRecord[]>([]);
  const [wifiSpeedReports, setWifiSpeedReports] = useState<WifiSpeedReportRecord[]>([]);
  const [crowdAlerts, setCrowdAlerts] = useState<CrowdAlertRecord[]>([]);
  const [wildlifeSightings, setWildlifeSightings] = useState<WildlifeSightingRecord[]>([]);
  const [livePriceReports, setLivePriceReports] = useState<LivePriceReportRecord[]>([]);
  const [localEvents, setLocalEvents] = useState<LocalEventRecord[]>([]);
  const [localEventRsvps, setLocalEventRsvps] = useState<LocalEventRsvpRecord[]>([]);
  const [splitGroups, setSplitGroups] = useState<SplitGroupRecord[]>([]);
  const [splitExpenses, setSplitExpenses] = useState<SplitExpenseRecord[]>([]);
  const [journalEntries, setJournalEntries] = useState<TravelJournalEntryRecord[]>([]);
  const [passportStamps, setPassportStamps] = useState<PassportStampRecord[]>([]);
  const [questProgress, setQuestProgress] = useState<QuestProgressRecord[]>([]);
  const [businesses, setBusinesses] = useState<BusinessProfileRecord[]>([]);
  const [businessPosts, setBusinessPosts] = useState<BusinessPostRecord[]>([]);
  const [businessComments, setBusinessComments] = useState<BusinessCommentRecord[]>([]);
  const [preferredMessageThreadId, setPreferredMessageThreadId] = useState<string | null>(null);
  const [preferredCallIntent, setPreferredCallIntent] = useState<CallLaunchIntent | null>(() =>
    initialCallRoomCode
      ? {
          participants: [`Live Room ${initialCallRoomCode}`],
          mode: 'video',
          roomCode: initialCallRoomCode,
          roleHint: 'family',
        }
      : null
  );
  const [commissions, setCommissions] = useState<AdminCommissionRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<MpesaWithdrawalRecord[]>([]);
  const [paypalPayouts, setPaypalPayouts] = useState<PayPalPayoutRecord[]>([]);
  const [communityStories, setCommunityStories] = useState<CommunityStoryRecord[]>([]);
  const [moderationReports, setModerationReports] = useState<ModerationReportRecord[]>([]);
  const [ownerAuditLogs, setOwnerAuditLogs] = useState<OwnerAuditLogRecord[]>([]);
  const [appLocked, setAppLocked] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);
  const [newDeviceAlert, setNewDeviceAlert] = useState<string | null>(null);
  const [sessionRole, setSessionRole] = useState<SessionRoleResponse | null>(null);
  const [autoLogoutCountdownSec, setAutoLogoutCountdownSec] = useState<number | null>(null);
  const lastActivityMsRef = useRef<number>(Date.now());
  const [featureSwitches, setFeatureSwitches] = useState<FeatureSwitchesState>(() => {
    const defaults: FeatureSwitchesState = {
      aiConcierge: true,
      aiTripPlanner: true,
      worldTimeBar: true,
      compassWayfinder: true,
      liveTripTracker: true,
      dangerZoneAlerts: true,
      familyWalletHub: true,
      inAppCalls: true,
      localExperiences: true,
      creatorDiaries: true,
      communityFundImpact: true,
      corporateWeddings: true,
      hotelEmbedWidget: true,
      communityStories: true,
      groupSplitter: true,
      offlineWithdrawals: true,
      messageCenter: true,
      payInChat: true,
      travelVault: true,
    };
    if (typeof window === 'undefined') return defaults;
    try {
      const raw = localStorage.getItem('vg_feature_switches_v1');
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<FeatureSwitchesState>;
      return {
        aiConcierge: parsed.aiConcierge !== false,
        aiTripPlanner: parsed.aiTripPlanner !== false,
        worldTimeBar: parsed.worldTimeBar !== false,
        compassWayfinder: parsed.compassWayfinder !== false,
        liveTripTracker: parsed.liveTripTracker !== false,
        dangerZoneAlerts: parsed.dangerZoneAlerts !== false,
        familyWalletHub: parsed.familyWalletHub !== false,
        inAppCalls: parsed.inAppCalls !== false,
        localExperiences: parsed.localExperiences !== false,
        creatorDiaries: parsed.creatorDiaries !== false,
        communityFundImpact: parsed.communityFundImpact !== false,
        corporateWeddings: parsed.corporateWeddings !== false,
        hotelEmbedWidget: parsed.hotelEmbedWidget !== false,
        communityStories: parsed.communityStories !== false,
        groupSplitter: parsed.groupSplitter !== false,
        offlineWithdrawals: parsed.offlineWithdrawals !== false,
        messageCenter: parsed.messageCenter !== false,
        payInChat: parsed.payInChat !== false,
        travelVault: parsed.travelVault !== false,
      };
    } catch {
      return defaults;
    }
  });
  const [vaultInitialView, setVaultInitialView] = useState<'locker' | 'scan' | 'shares' | 'emergency'>('locker');
  const [pendingVaultShareCard, setPendingVaultShareCard] = useState<VaultShareCardPayload | null>(null);

  const [mapsApiKey, setMapsApiKey] = useState<string>(
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
  );
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [routeTarget, setRouteTarget] = useState<{
    label: string;
    coords: { lat: number; lng: number };
  } | null>(() =>
    initialSharedTrip?.route
      ? {
          label: initialSharedTrip.route.label,
          coords: {
            lat: initialSharedTrip.route.lat,
            lng: initialSharedTrip.route.lng,
          },
        }
      : null
  );

  // Modals & Drawers
  const [conciergeOpen, setConciergeOpen] = useState(false);
  const [rescueOpen, setRescueOpen] = useState(false);
  const [addMoneyOpen, setAddMoneyOpen] = useState(false);
  const [addMoneyInitialMethod, setAddMoneyInitialMethod] = useState<
    PaymentMethodType | undefined
  >(undefined);
  const [mpesaConnectOpen, setMpesaConnectOpen] = useState(false);
  const [paypalConnectOpen, setPaypalConnectOpen] = useState(false);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [translatorOpen, setTranslatorOpen] = useState(false);
  const [worldTimeOpen, setWorldTimeOpen] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [pinPasswordModalOpen, setPinPasswordModalOpen] = useState(false);
  const [pinPasswordInitialTab, setPinPasswordInitialTab] = useState<
    'pin' | 'password' | 'biometrics'
  >('pin');
  const [pinChallengeState, setPinChallengeState] = useState<{
    request: PaymentPinChallengeRequest;
    resolve: (confirmed: boolean) => void;
  } | null>(null);
  const [liveBalancePulse, setLiveBalancePulse] = useState<{
    deltaWalletUsd: number;
    deltaSavingsUsd: number;
    label: string;
    timestampMs: number;
  } | null>(null);
  const [txInFlightLabel, setTxInFlightLabel] = useState<string | null>(null);
  const pulseTimeoutRef = useRef<number | null>(null);
  const [bookingsModalOpen, setBookingsModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [offlineVaultOpen, setOfflineVaultOpen] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineModeEnabled, setOfflineModeEnabled] = useState<boolean>(() =>
    readOfflineModeFlag()
  );
  const [offlineCache, setOfflineCache] = useState<OfflineTravelCache | null>(() =>
    readOfflineTravelCache()
  );
  const [offlineCacheBytes, setOfflineCacheBytes] = useState<number>(() =>
    getOfflineCacheBytes()
  );
  const [offlineMapsTick, setOfflineMapsTick] = useState(0);
  const savedRoutesForJournal = useMemo(() => {
    void offlineMapsTick;
    return readOfflineSavedRoutes();
  }, [offlineMapsTick]);
  const offlineMapsStats = useMemo(() => {
    void offlineMapsTick;
    return {
      savedMapsCount: Object.keys(readOfflineMapPacks()).length,
      savedRoutesCount: savedRoutesForJournal.length,
      offlineMapsBytes: getOfflineMapsBytes(),
    };
  }, [offlineMapsTick, savedRoutesForJournal]);
  const ecoCarbonSavedKg = useMemo(() => {
    void activeTab;
    void offlineMapsTick;
    return readEcoCarbonStats().totalKgSaved;
  }, [activeTab, offlineMapsTick]);
  const [offlineWithdrawalsTick, setOfflineWithdrawalsTick] = useState(0);
  const offlineWithdrawals = useMemo(() => {
    void offlineWithdrawalsTick;
    return user ? readOfflineWithdrawals(user.uid) : [];
  }, [user, offlineWithdrawalsTick]);
  const pendingOfflineTotals = useMemo(() => {
    void offlineWithdrawalsTick;
    return user
      ? getPendingOfflineTotals(user.uid)
      : {
          walletExternalUsd: 0,
          savingsToWalletUsd: 0,
          adminSettlementUsd: 0,
          pendingCount: 0,
        };
  }, [user, offlineWithdrawalsTick]);
  const syncingOfflineWithdrawalsRef = useRef(false);
  const [securityMode, setSecurityMode] = useState<'manage' | 'challenge'>('manage');
  const [challengeLabel, setChallengeLabel] = useState<string | undefined>(undefined);
  const [pendingAction, setPendingAction] = useState<(() => Promise<void>) | null>(null);
  const [globalNotice, setGlobalNotice] = useState<string | null>(null);
  const [dismissedBudgetWarnings, setDismissedBudgetWarnings] = useState<
    Record<string, string>
  >({});
  const notifiedBudgetSignaturesRef = useRef<Set<string>>(new Set());
  const [autoSettleAllOwnerRevenue, setAutoSettleAllOwnerRevenue] =
    useState<boolean>(() => readAutoSettleAllOwnerRevenue());
  const autoSettledCommissionsRef = useRef<Set<string>>(new Set());
  const autoRenewedRef = useRef<Set<string>>(new Set());

  const emitLiveBalanceUpdate = useCallback(
    (
      deltaWalletUsd: number,
      deltaSavingsUsd: number,
      label: string,
      nextWalletUsd?: number,
      nextSavingsUsd?: number
    ) => {
      if (
        typeof nextWalletUsd === 'number' ||
        typeof nextSavingsUsd === 'number'
      ) {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                walletBalanceUsd:
                  typeof nextWalletUsd === 'number'
                    ? Number(nextWalletUsd.toFixed(2))
                    : prev.walletBalanceUsd,
                savingsBalanceUsd:
                  typeof nextSavingsUsd === 'number'
                    ? Number(nextSavingsUsd.toFixed(2))
                    : prev.savingsBalanceUsd,
              }
            : prev
        );
      }
      setLiveBalancePulse({
        deltaWalletUsd: Number(deltaWalletUsd.toFixed(2)),
        deltaSavingsUsd: Number(deltaSavingsUsd.toFixed(2)),
        label,
        timestampMs: Date.now(),
      });
      if (pulseTimeoutRef.current) {
        window.clearTimeout(pulseTimeoutRef.current);
      }
      pulseTimeoutRef.current = window.setTimeout(() => {
        setLiveBalancePulse(null);
      }, 18000);
    },
    []
  );

  const openPinPasswordModal = useCallback(
    (tab: 'pin' | 'password' | 'biometrics' = 'pin') => {
      setPinPasswordInitialTab(tab);
      setPinPasswordModalOpen(true);
    },
    []
  );

  const requestPaymentPinConfirmation = useCallback(
    async (request: PaymentPinChallengeRequest): Promise<boolean> => {
      if (!security?.paymentPinEnabled || !security?.paymentPinHash) {
        return true;
      }
      return await new Promise<boolean>((resolve) => {
        setPinChallengeState({ request, resolve });
      });
    },
    [security?.paymentPinEnabled, security?.paymentPinHash]
  );

  const refreshSessionRole = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setSessionRole(null);
      return null;
    }
    try {
      const token = await firebaseUser.getIdToken();
      const deviceToken = getOrCreateClientDeviceToken();
      const res = await fetch('/api/auth/session-role', {
        headers: {
          Authorization: `Bearer ${token}`,
          'x-device-token': deviceToken,
        },
        cache: 'no-store',
      });
      if (!res.ok) {
        setSessionRole(null);
        return null;
      }
      const data = (await res.json()) as SessionRoleResponse;
      setSessionRole(data);
      if (data.isOwner && data.newDeviceAlert) {
        const msg = `New phone/laptop sign-in detected on ${data.newDeviceAlert.deviceLabel} (IP ${data.newDeviceAlert.ipMasked}).`;
        setNewDeviceAlert(msg);
        setGlobalNotice(msg);
      }
      return data;
    } catch {
      setSessionRole(null);
      return null;
    }
  }, []);

  const isAdmin = useMemo(() => {
    return Boolean(user?.emailVerified && sessionRole?.isOwner === true);
  }, [user, sessionRole]);

  useEffect(() => {
    if (!isAdmin && activeTab === 'admin') {
      setActiveTab('explore');
    }
    if (!isAdmin && roleMode === 'admin') {
      setRoleMode('tourist');
    }
  }, [isAdmin, activeTab, roleMode]);

  // Block direct address / query / hash navigation to /owner, /admin, /earnings for non-owners
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const enforceAddressGuard = () => {
      if (isRestrictedOwnerUrl(window.location) && !isAdmin) {
        window.history.replaceState(null, '', '/');
        setActiveTab((prev) => (prev === 'admin' ? 'home' : prev));
      }
    };
    enforceAddressGuard();
    window.addEventListener('popstate', enforceAddressGuard);
    window.addEventListener('hashchange', enforceAddressGuard);
    return () => {
      window.removeEventListener('popstate', enforceAddressGuard);
      window.removeEventListener('hashchange', enforceAddressGuard);
    };
  }, [isAdmin]);

  const handleNavigateTab = useCallback(
    (nextTab: AppTab) => {
      if (nextTab === 'admin') {
        if (!isAdmin) return;
        if (sessionRole?.twoStepRequired && !sessionRole?.twoStepVerified) {
          setSecurityMode('challenge');
          setChallengeLabel('Verify 2-Step Code to Open Private Owner Bar & Earnings');
          setPendingAction(() => async () => {
            await refreshSessionRole(auth.currentUser);
            setActiveTab('admin');
          });
          setSecurityModalOpen(true);
          return;
        }
      }
      if (nextTab !== 'explore') setExploreInitialSection(undefined);
      if (nextTab !== 'profile') setTrustBadgeDefaultOpen(false);
      if (nextTab !== 'messages') setMessageCenterInitialTab('chats');
      if (nextTab !== 'covered') setCoveredInitialPillar('before');
      setActiveTab(nextTab);
    },
    [isAdmin, sessionRole?.twoStepRequired, sessionRole?.twoStepVerified, refreshSessionRole]
  );

  const handleOpenTravelerFeature = useCallback((feature: TravelerFeatureShortcut) => {
    setExploreInitialSection(feature === 'photographers' ? 'photographers' : undefined);
    setTrustBadgeDefaultOpen(feature === 'trust_badge');
    setMessageCenterInitialTab(feature === 'human_concierge' ? 'support' : 'chats');
    setCoveredInitialPillar(feature === 'insurance_claim' ? 'responsible' : 'before');

    switch (feature) {
      case 'price_lens':
        setFieldKitInitialView('price_lens');
        setActiveTab('fieldkit');
        break;
      case 'bag_tag':
        setVaultInitialView('emergency');
        setActiveTab('vault');
        break;
      case 'photographers':
        setActiveTab('explore');
        break;
      case 'trust_badge':
        setActiveTab('profile');
        break;
      case 'budget_guard':
        setActiveTab('wallet');
        break;
      case 'insurance_claim':
        setActiveTab('covered');
        break;
      case 'human_concierge':
        setActiveTab('messages');
        break;
      case 'trip_memories':
        setActiveTab('mytrips');
        break;
      case 'group_splitter':
        setWalletInitialTab('splitter');
        setActiveTab('wallet');
        break;
      case 'emergency_card':
        setVaultInitialView('emergency');
        setActiveTab('vault');
        break;
      case 'esim_hub':
        setFieldKitInitialView('wifi');
        setActiveTab('fieldkit');
        break;
      case 'visa_tipping':
        setActiveTab('destination');
        break;
      case 'partner_onboard':
        setPartnerOnboardingOpen(true);
        break;
    }
  }, []);

  const handleChangeRoleMode = useCallback(
    (nextRole: UserRoleMode) => {
      if (nextRole === 'admin' && !isAdmin) return;
      setRoleMode(nextRole);
      if (nextRole === 'partner') {
        handleNavigateTab('business');
      } else if (nextRole === 'admin') {
        handleNavigateTab('admin');
      } else if (activeTab === 'admin' || activeTab === 'business') {
        handleNavigateTab('explore');
      }
    },
    [isAdmin, activeTab, handleNavigateTab]
  );

  const activeUpgradeChannel: 'paypal' | 'mpesa' =
    security?.upgradePayoutChannel === 'paypal' ? 'paypal' : 'mpesa';
  const activeOwnerPaypalEmail =
    isAdmin && security?.paypalEmail && isValidPayPalEmail(security.paypalEmail)
      ? security.paypalEmail
      : '';
  const activeOwnerMpesaPhone = useMemo(() => {
    if (!isAdmin) return '';
    const raw = security?.mpesaPhone || '';
    const norm = normalizeMpesaPhoneInput(raw);
    if (norm.valid && !norm.isSampleDefault) {
      return norm.displayPhone;
    }
    return '';
  }, [isAdmin, security?.mpesaPhone]);

  const langObj = useMemo(
    () => SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0],
    [language]
  );

  const unreadMessagesCount = useMemo(() => {
    const legacyUnread = messages.filter((m) => m.sender === 'counterpart' && !m.read).length;
    if (!user?.uid) return legacyUnread;
    const hubCityName =
      GLOBAL_CITIES.find((c) => c.id === selectedCityId)?.city || 'Nairobi';
    const convUnread = loadConversations(user.uid, selectedCityId, bookings).reduce(
      (sum, c) => sum + (c.unreadCount || 0),
      0
    );
    const notifUnread = loadCenterNotifications(user.uid, hubCityName).filter(
      (n) => !n.read
    ).length;
    return legacyUnread + Math.max(convUnread, 0) + Math.max(notifUnread, 0);
  }, [messages, user?.uid, selectedCityId, bookings, activeTab]);

  const budgetWarnings = useMemo(() => getBudgetWarnings(budgets), [budgets]);

  const bagTagPassActive = useMemo(() => {
    const inBookings = bookings.some(
      (b) =>
        b.status !== 'cancelled' &&
        (b.category === 'travel_pass' || /bag tag/i.test(b.itemTitle || ''))
    );
    const inTx = transactions.some(
      (t) =>
        t.type === 'addon_purchase' && /bag tag/i.test(t.merchantOrPlace || '')
    );
    return inBookings || inTx;
  }, [bookings, transactions]);

  useEffect(() => {
    for (const w of budgetWarnings) {
      if (!notifiedBudgetSignaturesRef.current.has(w.signature)) {
        notifiedBudgetSignaturesRef.current.add(w.signature);
        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification('Budget Warning', {
              body: `${w.label} manual spend ($${w.manualSpentUsd.toFixed(
                2
              )}) is ${w.pctOfLimit.toFixed(0)}% of your $${w.limitUsd.toFixed(2)} limit.`,
            });
          } catch {
            // Ignore browser Notification constructor limitations in iframes
          }
        }
      }
    }
  }, [budgetWarnings]);

  useEffect(() => {
    priceAlertsRef.current = priceAlerts;
    for (const pa of priceAlerts) {
      if (pa.active && (pa.triggered || pa.currentPriceUsd < pa.targetPriceUsd)) {
        const sig = `${pa.id}:${pa.currentPriceUsd}:${pa.targetPriceUsd}`;
        if (!notifiedPriceAlertsRef.current.has(sig)) {
          notifiedPriceAlertsRef.current.add(sig);
          if (
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted'
          ) {
            try {
              new Notification(`Price Drop: ${pa.listingTitle}`, {
                body: `Now $${pa.currentPriceUsd}/night in ${pa.city} — below your $${pa.targetPriceUsd} threshold.`,
              });
            } catch {
              // Ignore browser Notification constructor limitations in iframes
            }
          }
        }
      }
    }
  }, [priceAlerts]);

  const t = useMemo(() => getT(language), [language]);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Sync RTL direction if Arabic selected
  useEffect(() => {
    document.documentElement.dir = langObj.rtl ? 'rtl' : 'ltr';
    document.documentElement.lang = langObj.code;
  }, [langObj]);

  // Track browser online / offline connectivity
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Capture browser runtime errors & unhandled rejections for Admin Diagnostics Telemetry
  useEffect(() => {
    const win = window as unknown as {
      __vgErrors?: Array<{ time: string; message: string; source?: string }>;
    };
    if (!Array.isArray(win.__vgErrors)) {
      win.__vgErrors = [];
    }
    const pushErr = (message: string, source?: string) => {
      const list = Array.isArray(win.__vgErrors) ? win.__vgErrors : [];
      list.unshift({
        time: new Date().toLocaleTimeString(),
        message: message.slice(0, 260),
        source: source?.slice(0, 80),
      });
      win.__vgErrors = list.slice(0, 25);
    };
    const onError = (ev: ErrorEvent) => {
      pushErr(ev.message || 'Unhandled window error', ev.filename);
    };
    const onRejection = (ev: PromiseRejectionEvent) => {
      const msg =
        ev.reason instanceof Error
          ? ev.reason.message
          : typeof ev.reason === 'string'
            ? ev.reason
            : 'Unhandled promise rejection';
      pushErr(msg, 'unhandledrejection');
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  // Sync accessibility prefs (large text & high contrast) to root element
  useEffect(() => {
    const root = document.documentElement;
    const prefs = profile?.accessibilityPrefs;
    root.style.fontSize = prefs?.largeText ? '18px' : '';
    if (prefs?.highContrast) {
      root.classList.add('contrast-125');
    } else {
      root.classList.remove('contrast-125');
    }
  }, [profile?.accessibilityPrefs]);

  // Keep localStorage cache synchronized automatically whenever Offline Mode is enabled
  useEffect(() => {
    if (!offlineModeEnabled || !user || !profile) return;
    const nextCache = buildAndSaveOfflineCache({
      travelerName: profile.displayName || user.displayName || 'Traveler',
      travelerEmail: security?.email || user.email || '',
      activeCityId: selectedCityId,
      bookings,
      tripPlans,
    });
    setOfflineCache(nextCache);
    setOfflineCacheBytes(getOfflineCacheBytes());
  }, [offlineModeEnabled, user, profile, security?.email, selectedCityId, bookings, tripPlans]);

  // Persist local wallet balance snapshot for zero-internet offline withdrawals
  useEffect(() => {
    if (!user || !profile) return;
    saveOfflineWalletSnapshot({
      uid: user.uid,
      walletBalanceUsd: profile.walletBalanceUsd,
      savingsBalanceUsd: profile.savingsBalanceUsd,
      savedMpesaPhone: security?.mpesaPhone || '',
      paypalEmail: security?.paypalEmail || user.email || '',
      updatedAtMs: Date.now(),
    });
  }, [user, profile, security?.mpesaPhone, security?.paypalEmail]);

  // Listen for Google Maps Demo Key quota errors
  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Load Maps API key from server config if not already bundled
  useEffect(() => {
    if (mapsApiKey) return;
    fetch('/api/maps-config')
      .then((r) => r.json())
      .then((d: { apiKey?: string }) => {
        if (d.apiKey) setMapsApiKey(d.apiKey);
      })
      .catch(() => {
        // Silent fallback
      });
  }, [mapsApiKey]);

  // Auth listener & initial user/security bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser) {
        setProfile(null);
        setSecurity(null);
        setBookings([]);
        setTransactions([]);
        setActivities([]);
        setMessages([]);
        setCommunityPosts([]);
        setCommunityReplies([]);
        setCommunityLikes([]);
        setLoungeMessages([]);
        setTripPlans([]);
        setVisitedPlaces([]);
        setBudgets([]);
        setPriceAlerts([]);
        setTravelDocuments([]);
        setTripChecklists([]);
        setWifiHotspots([]);
        setWifiSpeedReports([]);
        setCrowdAlerts([]);
        setWildlifeSightings([]);
        setLivePriceReports([]);
        setLocalEvents([]);
        setLocalEventRsvps([]);
        setSplitGroups([]);
        setSplitExpenses([]);
        setJournalEntries([]);
        setPassportStamps([]);
        setQuestProgress([]);
        setBusinesses([]);
        setBusinessPosts([]);
        setBusinessComments([]);
        setPreferredMessageThreadId(null);
        setCommissions([]);
        setWithdrawals([]);
        setPaypalPayouts([]);
        setCommunityStories([]);
        setModerationReports([]);
        setOwnerAuditLogs([]);
        setAppLocked(false);
        setNewDeviceAlert(null);
        setSessionRole(null);
        setAutoLogoutCountdownSec(null);
        return;
      }

      const roleResult = await refreshSessionRole(firebaseUser);
      const userIsOwnerAdmin = Boolean(firebaseUser.emailVerified && roleResult?.isOwner === true);

      const userRef = doc(db, 'users', firebaseUser.uid);
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const newProfile = {
            uid: firebaseUser.uid,
            displayName: (firebaseUser.displayName || 'Global Traveler').slice(0, 120),
            photoURL: (firebaseUser.photoURL || '').slice(0, 500),
            preferredLanguage: language,
            preferredTheme: theme,
            currentCityId: 'nairobi',
            walletBalanceUsd: 1200,
            savingsBalanceUsd: 600,
            rewardsPoints: 250,
            referralCode: `NAVIA-${firebaseUser.uid.slice(0, 6).toUpperCase()}`,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, newProfile);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
      }

      const secRef = doc(db, 'users', firebaseUser.uid, 'private', 'security');
      try {
        const secSnap = await getDoc(secRef);
        if (!secSnap.exists()) {
          await setDoc(secRef, {
            uid: firebaseUser.uid,
            email: (firebaseUser.email || 'traveler@naviaglobal.app').slice(0, 200),
            twoFactorEnabled: false,
            totpSecret: generateBase32Secret(),
            mpesaPhone: '',
            updatedAt: serverTimestamp(),
          });
        } else {
          const existingSec = secSnap.data();
          const normExistingPhone = normalizeMpesaPhoneInput(
            typeof existingSec.mpesaPhone === 'string' ? existingSec.mpesaPhone : ''
          );
          const nextPhone =
            normExistingPhone.valid && !normExistingPhone.isSampleDefault
              ? normExistingPhone.displayPhone
              : '';
          const nextPaypal =
            typeof existingSec.paypalEmail === 'string' ? existingSec.paypalEmail : '';
          const nextChannel: 'paypal' | 'mpesa' =
            existingSec.upgradePayoutChannel === 'paypal' ? 'paypal' : 'mpesa';

          if (!existingSec.totpSecret || typeof existingSec.twoFactorEnabled !== 'boolean') {
            await updateDoc(secRef, {
              twoFactorEnabled: Boolean(existingSec.twoFactorEnabled),
              totpSecret: existingSec.totpSecret || generateBase32Secret(),
              updatedAt: serverTimestamp(),
            });
          }
          if (userIsOwnerAdmin && nextPhone) {
            void syncMpesaOwnerConfig({
              mpesaPhone: nextPhone,
              upgradePayoutChannel: nextChannel,
            }).catch(() => {});
          }
          if (userIsOwnerAdmin && nextChannel === 'paypal' && isValidPayPalEmail(nextPaypal)) {
            void syncPayPalOwnerConfig({
              paypalEmail: nextPaypal,
              upgradePayoutChannel: 'paypal',
            }).catch(() => {});
          }
        }
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.WRITE,
          `users/${firebaseUser.uid}/private/security`
        );
      }

      // Check URL ?ref= for app download site commission attribution (Zod-validated)
      const refPartner = parseValidatedQueryParams(
        window.location.search,
        window.location.pathname
      ).refPartner;
      if (refPartner && !sessionStorage.getItem('vg_ref_logged')) {
        sessionStorage.setItem('vg_ref_logged', '1');
        const commId = makeId('comm');
        try {
          await setDoc(doc(db, 'admin_commissions', commId), {
            id: commId,
            sourceType: 'app_download_referral',
            sourceSite: refPartner.slice(0, 120),
            bookingTitle: 'App Install Referral Commission',
            payerUid: firebaseUser.uid,
            grossAmountUsd: 0,
            commissionUsd: 1.5,
            status: 'credited',
            createdAt: serverTimestamp(),
          });
        } catch {
          // Non-blocking attribution log
        }
      }
    });

    return () => unsub();
  }, []);

  // Firestore real-time subscriptions (only when authenticated)
  useEffect(() => {
    if (!authReady || !user) return;

    const unsubProfile = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          const loaded: UserProfile = {
            uid: d.uid,
            displayName: d.displayName,
            photoURL: d.photoURL,
            preferredLanguage: d.preferredLanguage || 'en',
            preferredTheme: d.preferredTheme === 'dark' ? 'dark' : 'light',
            currentCityId: d.currentCityId || 'nairobi',
            walletBalanceUsd: Number(d.walletBalanceUsd ?? 0),
            savingsBalanceUsd: Number(d.savingsBalanceUsd ?? 0),
            lastYieldClaimMs:
              typeof d.lastYieldClaimMs === 'number' ? d.lastYieldClaimMs : undefined,
            subscriptionTier:
              d.subscriptionTier === 'plus' || d.subscriptionTier === 'vip'
                ? d.subscriptionTier
                : 'free',
            subscriptionBillingCycle:
              d.subscriptionBillingCycle === 'annual' ? 'annual' : 'monthly',
            subscriptionExpiresAtMs:
              typeof d.subscriptionExpiresAtMs === 'number'
                ? d.subscriptionExpiresAtMs
                : undefined,
            subscriptionAutoRenew:
              typeof d.subscriptionAutoRenew === 'boolean'
                ? d.subscriptionAutoRenew
                : true,
            hotelInsiderExpiresAtMs:
              typeof d.hotelInsiderExpiresAtMs === 'number'
                ? d.hotelInsiderExpiresAtMs
                : undefined,
            offlineModeEnabled:
              typeof d.offlineModeEnabled === 'boolean'
                ? d.offlineModeEnabled
                : undefined,
            rewardsPoints:
              typeof d.rewardsPoints === 'number' ? d.rewardsPoints : 250,
            referralCode:
              typeof d.referralCode === 'string' && d.referralCode.trim()
                ? d.referralCode
                : `VG-${String(d.uid || user.uid).slice(0, 6).toUpperCase()}`,
            referredByCode:
              typeof d.referredByCode === 'string' ? d.referredByCode : undefined,
            referralCreditsUsd:
              typeof d.referralCreditsUsd === 'number' ? d.referralCreditsUsd : 0,
            hideBalances: Boolean(d.hideBalances),
            dailySpendLimitUsd:
              typeof d.dailySpendLimitUsd === 'number'
                ? d.dailySpendLimitUsd
                : undefined,
            lowBalanceAlertUsd:
              typeof d.lowBalanceAlertUsd === 'number'
                ? d.lowBalanceAlertUsd
                : undefined,
            appLockTimeout:
              d.appLockTimeout === 'immediately' ||
              d.appLockTimeout === '1m' ||
              d.appLockTimeout === '5m'
                ? d.appLockTimeout
                : 'off',
            lastKnownDeviceLabel:
              typeof d.lastKnownDeviceLabel === 'string'
                ? d.lastKnownDeviceLabel
                : undefined,
            accessibilityPrefs:
              d.accessibilityPrefs && typeof d.accessibilityPrefs === 'object'
                ? {
                    largeText: Boolean(d.accessibilityPrefs.largeText),
                    highContrast: Boolean(d.accessibilityPrefs.highContrast),
                    audioBlindMode: Boolean(d.accessibilityPrefs.audioBlindMode),
                  }
                : undefined,
          };
          setProfile(loaded);
          setLanguage(loaded.preferredLanguage);
          if (typeof window !== 'undefined' && localStorage.getItem('vg_theme_v2')) {
            setTheme(loaded.preferredTheme);
          }
          if (skipInitialProfileCityRef.current) {
            skipInitialProfileCityRef.current = false;
          } else {
            setSelectedCityId(loaded.currentCityId);
          }
          if (typeof d.offlineModeEnabled === 'boolean') {
            setOfflineModeEnabled(d.offlineModeEnabled);
            writeOfflineModeFlag(d.offlineModeEnabled);
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}`)
    );

    const unsubSec = onSnapshot(
      doc(db, 'users', user.uid, 'private', 'security'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          const rawBioCreds = Array.isArray(d.biometricCredentials)
            ? (d.biometricCredentials as BiometricCredentialRecord[]).filter(
                (c) =>
                  Boolean(c) &&
                  typeof c === 'object' &&
                  typeof c.id === 'string' &&
                  typeof c.publicKeySpkiB64 === 'string'
              )
            : [];
          setSecurity({
            uid: d.uid,
            email: d.email,
            twoFactorEnabled: Boolean(d.twoFactorEnabled),
            totpSecret: d.totpSecret || '',
            mpesaPhone: d.mpesaPhone || '',
            paypalEmail: typeof d.paypalEmail === 'string' ? d.paypalEmail : '',
            upgradePayoutChannel:
              d.upgradePayoutChannel === 'mpesa'
                ? 'mpesa'
                : d.upgradePayoutChannel === 'paypal'
                  ? 'paypal'
                  : undefined,
            paymentPinEnabled: Boolean(d.paymentPinEnabled),
            paymentPinHash:
              typeof d.paymentPinHash === 'string' ? d.paymentPinHash : '',
            pinUpdatedAtMs:
              typeof d.pinUpdatedAtMs === 'number' ? d.pinUpdatedAtMs : undefined,
            accountPasswordHash:
              typeof d.accountPasswordHash === 'string' ? d.accountPasswordHash : '',
            passwordUpdatedAtMs:
              typeof d.passwordUpdatedAtMs === 'number'
                ? d.passwordUpdatedAtMs
                : undefined,
            biometricEnabled: Boolean(d.biometricEnabled),
            biometricCredentials: rawBioCreds,
          });
        }
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.GET,
          `users/${user.uid}/private/security`
        )
    );

    const unsubBookings = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'bookings'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setBookings(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              userId: d.userId,
              category: d.category,
              itemTitle: d.itemTitle,
              placeName: d.placeName,
              city: d.city,
              country: d.country,
              placePhone: d.placePhone,
              amountUsd: Number(d.amountUsd),
              commissionUsd: Number(d.commissionUsd),
              status: d.status,
              checkInDate: d.checkInDate,
              createdAtMs: toMs(d.createdAt),
              ...(typeof d.bookingCode === 'string' ? { bookingCode: d.bookingCode } : {}),
              ...(typeof d.partnerId === 'string' ? { partnerId: d.partnerId } : {}),
              ...(typeof d.partnerShareUsd === 'number'
                ? { partnerShareUsd: Number(d.partnerShareUsd) }
                : {}),
              ...(typeof d.commissionRatePct === 'number'
                ? { commissionRatePct: Number(d.commissionRatePct) }
                : {}),
              ...(typeof d.cancellationPolicy === 'string'
                ? { cancellationPolicy: d.cancellationPolicy }
                : {}),
              ...(typeof d.checkedInAtMs === 'number'
                ? { checkedInAtMs: Number(d.checkedInAtMs) }
                : {}),
              ...(typeof d.refundedAtMs === 'number'
                ? { refundedAtMs: Number(d.refundedAtMs) }
                : {}),
              ...(d.payoutStatus === 'pending' || d.payoutStatus === 'paid'
                ? { payoutStatus: d.payoutStatus }
                : {}),
              ...(typeof d.flightNumber === 'string' ? { flightNumber: d.flightNumber } : {}),
              ...(typeof d.flightDelayMins === 'number'
                ? { flightDelayMins: Number(d.flightDelayMins) }
                : {}),
              ...(d.installmentPlan === 'full' || d.installmentPlan === '3-pay'
                ? { installmentPlan: d.installmentPlan }
                : {}),
              ...(typeof d.partnerBehaviorRating === 'number'
                ? { partnerBehaviorRating: Number(d.partnerBehaviorRating) }
                : {}),
              ...(typeof d.partnerBehaviorNote === 'string'
                ? { partnerBehaviorNote: d.partnerBehaviorNote }
                : {}),
              ...(d.escrowStatus === 'held' ||
              d.escrowStatus === 'released' ||
              d.escrowStatus === 'refunded' ||
              d.escrowStatus === 'rebooked'
                ? { escrowStatus: d.escrowStatus }
                : {}),
              ...(typeof d.escrowReleasedAtMs === 'number'
                ? { escrowReleasedAtMs: Number(d.escrowReleasedAtMs) }
                : {}),
              ...(typeof d.voyaVerified === 'boolean'
                ? { voyaVerified: d.voyaVerified }
                : {}),
              ...(d.guaranteeClaimStatus === 'none' ||
              d.guaranteeClaimStatus === 'refunded' ||
              d.guaranteeClaimStatus === 'rebooked'
                ? { guaranteeClaimStatus: d.guaranteeClaimStatus }
                : {}),
              ...(typeof d.guaranteeNote === 'string'
                ? { guaranteeNote: d.guaranteeNote }
                : {}),
              ...(typeof d.rebookedFromBookingId === 'string'
                ? { rebookedFromBookingId: d.rebookedFromBookingId }
                : {}),
              ...(typeof d.isLateOrRiskyRoute === 'boolean'
                ? { isLateOrRiskyRoute: d.isLateOrRiskyRoute }
                : {}),
            };
          })
        );
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/bookings`)
    );

    const unsubTx = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'transactions'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setTransactions(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              userId: d.userId,
              type: d.type,
              merchantOrPlace: d.merchantOrPlace,
              city: d.city,
              amountUsd: Number(d.amountUsd),
              direction: d.direction,
              reference: d.reference,
              notes: d.notes,
              createdAtMs: toMs(d.createdAt),
            };
          })
        );
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/transactions`
        )
    );

    const unsubActivities = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'activities'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setActivities(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              userId: d.userId,
              title: d.title,
              locationName: d.locationName,
              durationMinutes: Number(d.durationMinutes),
              targetTimestampMs: Number(d.targetTimestampMs),
              status: d.status,
            };
          })
        );
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/activities`)
    );

    const unsubMessages = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'messages'),
        orderBy('createdAt', 'asc')
      ),
      (snap) => {
        setMessages(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              userId: d.userId,
              threadId: d.threadId,
              counterpartName: d.counterpartName,
              counterpartRole: d.counterpartRole,
              city: d.city,
              phone: d.phone,
              sender: d.sender,
              body: d.body,
              read: Boolean(d.read),
              createdAtMs: toMs(d.createdAt),
            };
          })
        );
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/messages`)
    );

    const unsubCommunityPosts = onSnapshot(
      query(
        collection(db, 'community_posts'),
        where('visibility', '==', 'public')
      ),
      (snap) => {
        setCommunityPosts(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              authorUid: d.authorUid,
              authorName: d.authorName,
              authorPhotoURL: d.authorPhotoURL,
              cityId: d.cityId,
              city: d.city,
              country: d.country,
              topic: d.topic,
              title: d.title,
              body: d.body,
              meetupSpot: d.meetupSpot,
              hideExactLocation: Boolean(d.hideExactLocation),
              visibility: 'public',
              createdAtMs: toMs(d.createdAt),
              updatedAtMs: toMs(d.updatedAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'community_posts')
    );

    const unsubStories = onSnapshot(
      query(
        collection(db, 'community_stories'),
        where('visibility', '==', 'public')
      ),
      (snap) => {
        setCommunityStories(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              authorUid: d.authorUid,
              authorName: d.authorName,
              authorPhotoURL:
                typeof d.authorPhotoURL === 'string' ? d.authorPhotoURL : undefined,
              cityId: d.cityId,
              city: d.city,
              caption: d.caption,
              badgeText: typeof d.badgeText === 'string' ? d.badgeText : undefined,
              gradientKey:
                d.gradientKey === 'emerald' ||
                d.gradientKey === 'midnight' ||
                d.gradientKey === 'amber' ||
                d.gradientKey === 'ocean'
                  ? d.gradientKey
                  : 'sunset',
              expiresAtMs: Number(d.expiresAtMs ?? 0),
              visibility: 'public',
              createdAtMs: toMs(d.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'community_stories')
    );

    const unsubCommunityReplies = onSnapshot(
      query(
        collectionGroup(db, 'replies'),
        where('visibility', '==', 'public')
      ),
      (snap) => {
        setCommunityReplies(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              postId: d.postId,
              authorUid: d.authorUid,
              authorName: d.authorName,
              authorPhotoURL: d.authorPhotoURL,
              body: d.body,
              visibility: 'public',
              createdAtMs: toMs(d.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'community_posts/replies')
    );

    const unsubCommunityLikes = onSnapshot(
      query(
        collectionGroup(db, 'likes'),
        where('visibility', '==', 'public')
      ),
      (snap) => {
        setCommunityLikes(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              uid: d.uid,
              postId: d.postId,
              visibility: 'public',
              createdAtMs: toMs(d.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'community_posts/likes')
    );

    const unsubLounge = onSnapshot(
      query(
        collection(db, 'lounge_messages'),
        where('visibility', '==', 'public')
      ),
      (snap) => {
        setLoungeMessages(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              authorUid: d.authorUid,
              authorName: d.authorName,
              authorPhotoURL: d.authorPhotoURL,
              cityId: d.cityId,
              city: d.city,
              body: d.body,
              visibility: 'public',
              createdAtMs: toMs(d.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'lounge_messages')
    );

    const unsubTripPlans = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'trip_plans'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setTripPlans(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              userId: d.userId,
              cityId: d.cityId,
              destinationName: d.destinationName,
              primaryIntent: d.primaryIntent,
              intendedActions: d.intendedActions,
              travelDate: d.travelDate,
              createdAtMs: toMs(d.createdAt),
            };
          })
        );
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/trip_plans`
        )
    );

    const unsubVisitedPlaces = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'visited_places'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setVisitedPlaces(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            const rawRating = Number(d.rating ?? 5);
            const clampedRating = (
              rawRating >= 1 && rawRating <= 5 ? Math.round(rawRating) : 5
            ) as 1 | 2 | 3 | 4 | 5;
            return {
              id: d.id,
              userId: d.userId,
              placeName: d.placeName,
              category: d.category,
              cityId: d.cityId,
              city: d.city,
              country: d.country,
              visitedDate: d.visitedDate,
              rating: clampedRating,
              reviewNote: typeof d.reviewNote === 'string' ? d.reviewNote : undefined,
              wouldRecommend: Boolean(d.wouldRecommend),
              bookingId: typeof d.bookingId === 'string' ? d.bookingId : undefined,
              createdAtMs: toMs(d.createdAt),
              updatedAtMs: toMs(d.updatedAt),
            };
          })
        );
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/visited_places`
        )
    );

    const unsubBudgets = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'budgets'),
        orderBy('createdAt', 'asc')
      ),
      (snap) => {
        setBudgets(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              userId: d.userId,
              categoryKey: d.categoryKey,
              label: d.label,
              limitUsd: Number(d.limitUsd ?? 0),
              manualSpentUsd: Number(d.manualSpentUsd ?? 0),
              createdAtMs: toMs(d.createdAt),
              updatedAtMs: toMs(d.updatedAt),
            };
          })
        );
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/budgets`
        )
    );

    const unsubPriceAlerts = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'price_alerts'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setPriceAlerts(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              userId: d.userId,
              listingId: d.listingId,
              listingType: d.listingType === 'stay' ? 'stay' : 'hotel',
              listingTitle: d.listingTitle,
              cityId: d.cityId,
              city: d.city,
              baselinePriceUsd: Number(d.baselinePriceUsd ?? 0),
              currentPriceUsd: Number(d.currentPriceUsd ?? 0),
              targetPriceUsd: Number(d.targetPriceUsd ?? 0),
              active: Boolean(d.active),
              triggered: Boolean(d.triggered),
              ...(typeof d.triggeredAtMs === 'number'
                ? { triggeredAtMs: Number(d.triggeredAtMs) }
                : {}),
              ...(typeof d.dismissedAlert === 'boolean'
                ? { dismissedAlert: Boolean(d.dismissedAlert) }
                : {}),
              createdAtMs: toMs(d.createdAt),
              updatedAtMs: toMs(d.updatedAt),
            };
          })
        );
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/price_alerts`
        )
    );

    readOfflineDocVault(user.uid);
    void readEncryptedOfflineDocVault(user.uid).then((cachedDocs) => {
      if (cachedDocs.length > 0) {
        setTravelDocuments((prev) => (prev.length > 0 ? prev : cachedDocs));
      }
    });

    const unsubTravelDocs = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'travel_documents'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        const docsList: TravelDocumentRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            userId: d.userId,
            docType: d.docType,
            title: d.title,
            provider: d.provider,
            referenceCode: d.referenceCode,
            city: d.city,
            validFrom: d.validFrom,
            validUntil: typeof d.validUntil === 'string' && d.validUntil ? d.validUntil : undefined,
            seatOrRoom: typeof d.seatOrRoom === 'string' && d.seatOrRoom ? d.seatOrRoom : undefined,
            emergencyPhone:
              typeof d.emergencyPhone === 'string' && d.emergencyPhone ? d.emergencyPhone : undefined,
            notes: typeof d.notes === 'string' && d.notes ? d.notes : undefined,
            privacyMasked: Boolean(d.privacyMasked),
            createdAtMs: toMs(d.createdAt),
            updatedAtMs: toMs(d.updatedAt),
          };
        });
        setTravelDocuments(docsList);
        writeOfflineDocVault(user.uid, docsList);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/travel_documents`
        )
    );

    const unsubBusinesses = onSnapshot(
      query(
        collection(db, 'business_profiles'),
        where('visibility', '==', 'public')
      ),
      (snap) => {
        setBusinesses(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              ownerUid: d.ownerUid,
              ownerName: d.ownerName,
              companyName: d.companyName,
              category: d.category,
              cityId: d.cityId,
              city: d.city,
              country: d.country,
              tagline: d.tagline,
              description: d.description,
              contactEmail: d.contactEmail,
              contactPhone: d.contactPhone,
              websiteUrl: typeof d.websiteUrl === 'string' ? d.websiteUrl : undefined,
              coverImageKey: d.coverImageKey,
              visibility: 'public',
              createdAtMs: toMs(d.createdAt),
              updatedAtMs: toMs(d.updatedAt),
              ...(d.verificationStatus === 'verified' || d.verificationStatus === 'pending'
                ? { verificationStatus: d.verificationStatus }
                : {}),
              ...(typeof d.termsAccepted === 'boolean' ? { termsAccepted: d.termsAccepted } : {}),
              ...(typeof d.termsAcceptedAtMs === 'number'
                ? { termsAcceptedAtMs: Number(d.termsAcceptedAtMs) }
                : {}),
              ...(typeof d.customCommissionRate === 'number'
                ? { customCommissionRate: Number(d.customCommissionRate) }
                : {}),
              ...(typeof d.rating === 'number' ? { rating: Number(d.rating) } : {}),
              ...(typeof d.reviewCount === 'number' ? { reviewCount: Number(d.reviewCount) } : {}),
              ...(d.payoutStatus === 'pending' || d.payoutStatus === 'paid'
                ? { payoutStatus: d.payoutStatus }
                : {}),
              ...(typeof d.listingPriceUsd === 'number'
                ? { listingPriceUsd: Number(d.listingPriceUsd) }
                : {}),
              ...(typeof d.availabilityOpen === 'boolean'
                ? { availabilityOpen: d.availabilityOpen }
                : {}),
              ...(typeof d.communityTourismBadge === 'boolean'
                ? { communityTourismBadge: d.communityTourismBadge }
                : {}),
              ...(typeof d.communityGivebackNote === 'string'
                ? { communityGivebackNote: d.communityGivebackNote }
                : {}),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'business_profiles')
    );

    const unsubBusinessPosts = onSnapshot(
      query(
        collection(db, 'business_posts'),
        where('visibility', '==', 'public')
      ),
      (snap) => {
        setBusinessPosts(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              businessId: d.businessId,
              ownerUid: d.ownerUid,
              companyName: d.companyName,
              category: d.category,
              cityId: d.cityId,
              city: d.city,
              country: d.country,
              postKind: d.postKind,
              title: d.title,
              body: d.body,
              promoCode: typeof d.promoCode === 'string' ? d.promoCode : undefined,
              offerPriceUsd:
                typeof d.offerPriceUsd === 'number' ? d.offerPriceUsd : undefined,
              ctaLabel: d.ctaLabel,
              imageKey: d.imageKey,
              adStatus: d.adStatus,
              sponsoredTier: d.sponsoredTier,
              visibility: 'public',
              createdAtMs: toMs(d.createdAt),
              updatedAtMs: toMs(d.updatedAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'business_posts')
    );

    const unsubBusinessComments = onSnapshot(
      query(
        collectionGroup(db, 'comments'),
        where('visibility', '==', 'public')
      ),
      (snap) => {
        setBusinessComments(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            const rawRating = Number(d.rating);
            return {
              id: d.id,
              postId: d.postId,
              businessId: d.businessId,
              ownerUid: d.ownerUid,
              authorUid: d.authorUid,
              authorName: d.authorName,
              authorPhotoURL:
                typeof d.authorPhotoURL === 'string' ? d.authorPhotoURL : undefined,
              authorRole: d.authorRole === 'owner' ? 'owner' : 'traveler',
              rating:
                Number.isFinite(rawRating) && rawRating >= 1 && rawRating <= 5
                  ? Math.round(rawRating)
                  : undefined,
              body: d.body,
              ...(typeof d.verifiedBookingId === 'string'
                ? { verifiedBookingId: d.verifiedBookingId }
                : {}),
              ...(typeof d.reviewPhotoDataUrl === 'string'
                ? { reviewPhotoDataUrl: d.reviewPhotoDataUrl }
                : {}),
              visibility: 'public',
              createdAtMs: toMs(d.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'business_posts/comments')
    );

    const cachedChecklists = readOfflineTripChecklists(user.uid);
    if (cachedChecklists.length > 0) {
      setTripChecklists(cachedChecklists);
    }

    const unsubTripChecklists = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'trip_checklists'),
        orderBy('updatedAt', 'desc')
      ),
      (snap) => {
        const list: TripChecklistRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const rawItems = Array.isArray(d.items) ? d.items : [];
          return {
            id: d.id,
            userId: d.userId,
            title: d.title,
            category: d.category,
            city: d.city,
            isReusable: Boolean(d.isReusable),
            items: rawItems
              .filter(
                (it): it is TripChecklistItem =>
                  Boolean(it) &&
                  typeof it === 'object' &&
                  typeof it.id === 'string' &&
                  typeof it.label === 'string'
              )
              .map((it) => ({
                id: it.id,
                label: it.label,
                checked: Boolean(it.checked),
              })),
            timesReused: Number(d.timesReused ?? 0),
            notes: typeof d.notes === 'string' && d.notes ? d.notes : undefined,
            createdAtMs: toMs(d.createdAt),
            updatedAtMs: toMs(d.updatedAt),
          };
        });
        setTripChecklists(list);
        writeOfflineTripChecklists(user.uid, list);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/trip_checklists`
        )
    );

    const cachedSplitGroups = readOfflineSplitGroups(user.uid);
    if (cachedSplitGroups.length > 0) {
      setSplitGroups(cachedSplitGroups);
    }

    const unsubSplitGroups = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'split_groups'),
        orderBy('updatedAt', 'desc')
      ),
      (snap) => {
        const list: SplitGroupRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            userId: d.userId,
            title: d.title,
            cityId: d.cityId,
            baseCurrency: d.baseCurrency,
            memberNames: Array.isArray(d.memberNames)
              ? d.memberNames.filter((m): m is string => typeof m === 'string')
              : [],
            createdAtMs: toMs(d.createdAt),
            updatedAtMs: toMs(d.updatedAt),
          };
        });
        setSplitGroups(list);
        writeOfflineSplitGroups(user.uid, list);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/split_groups`
        )
    );

    const cachedSplitExpenses = readOfflineSplitExpenses(user.uid);
    if (cachedSplitExpenses.length > 0) {
      setSplitExpenses(cachedSplitExpenses);
    }

    const unsubSplitExpenses = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'split_expenses'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        const list: SplitExpenseRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            userId: d.userId,
            groupId: d.groupId,
            title: d.title,
            category: d.category,
            payerName: d.payerName,
            amount: Number(d.amount ?? 0),
            currency: d.currency,
            usdEquivalent: Number(d.usdEquivalent ?? 0),
            participantNames: Array.isArray(d.participantNames)
              ? d.participantNames.filter((m): m is string => typeof m === 'string')
              : [],
            settled: Boolean(d.settled),
            createdAtMs: toMs(d.createdAt),
          };
        });
        setSplitExpenses(list);
        writeOfflineSplitExpenses(user.uid, list);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/split_expenses`
        )
    );

    const unsubJournalEntries = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'journal_entries'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setJournalEntries(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              userId: d.userId,
              cityId: d.cityId,
              city: d.city,
              country: d.country,
              title: d.title,
              entryDate: d.entryDate,
              sourceType: d.sourceType,
              placeName: d.placeName,
              caption: d.caption,
              highlights: typeof d.highlights === 'string' ? d.highlights : '',
              photoPresetKey: d.photoPresetKey,
              rating: Number(d.rating ?? 5),
              createdAtMs: toMs(d.createdAt),
              updatedAtMs: toMs(d.updatedAt),
            };
          })
        );
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/journal_entries`
        )
    );

    const unsubPassportStamps = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'passport_stamps'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        if (snap.empty && !navigator.onLine) {
          const cached = readOfflinePassportStamps(user.uid);
          if (cached.length > 0) {
            setPassportStamps(cached);
            return;
          }
        }
        const list: PassportStampRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            userId: d.userId,
            cityId: d.cityId,
            city: d.city,
            country: d.country,
            catalogId: d.catalogId,
            stampType: d.stampType,
            title: d.title,
            badgeName: d.badgeName,
            discountCode: typeof d.discountCode === 'string' ? d.discountCode : undefined,
            earnedAtIso: d.earnedAtIso,
            createdAtMs: toMs(d.createdAt),
          };
        });
        setPassportStamps(list);
        writeOfflinePassportStamps(user.uid, list);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/passport_stamps`
        )
    );

    const unsubQuestProgress = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'quest_progress'),
        orderBy('updatedAt', 'desc')
      ),
      (snap) => {
        if (snap.empty && !navigator.onLine) {
          const cached = readOfflineQuestProgress(user.uid);
          if (cached.length > 0) {
            setQuestProgress(cached);
            return;
          }
        }
        const list: QuestProgressRecord[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            userId: d.userId,
            cityId: d.cityId,
            questId: d.questId,
            questType: d.questType,
            title: d.title,
            completed: Boolean(d.completed),
            answerGiven: typeof d.answerGiven === 'string' ? d.answerGiven : undefined,
            photoNote: typeof d.photoNote === 'string' ? d.photoNote : undefined,
            pointsEarned: Number(d.pointsEarned ?? 0),
            createdAtMs: toMs(d.createdAt),
            updatedAtMs: toMs(d.updatedAt),
          };
        });
        setQuestProgress(list);
        writeOfflineQuestProgress(user.uid, list);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `users/${user.uid}/quest_progress`
        )
    );

    const unsubWifiHotspots = onSnapshot(
      query(collection(db, 'wifi_hotspots'), where('visibility', '==', 'public')),
      (snap) => {
        setWifiHotspots(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              authorUid: d.authorUid,
              authorName: d.authorName,
              cityId: d.cityId,
              city: d.city,
              venueName: d.venueName,
              venueType: d.venueType,
              ssid: d.ssid,
              password: typeof d.password === 'string' ? d.password : '',
              hasPassword: Boolean(d.hasPassword),
              downloadMbps: Number(d.downloadMbps ?? 0),
              uploadMbps: Number(d.uploadMbps ?? 0),
              pingMs: Number(d.pingMs ?? 20),
              lat: Number(d.lat ?? 0),
              lng: Number(d.lng ?? 0),
              notes: typeof d.notes === 'string' ? d.notes : '',
              createdAtMs: toMs(d.createdAt),
              updatedAtMs: toMs(d.updatedAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'wifi_hotspots')
    );

    const unsubWifiSpeedReports = onSnapshot(
      query(
        collection(db, 'wifi_speed_reports'),
        where('visibility', '==', 'public')
      ),
      (snap) => {
        setWifiSpeedReports(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              hotspotId: d.hotspotId,
              authorUid: d.authorUid,
              cityId: d.cityId,
              downloadMbps: Number(d.downloadMbps ?? 0),
              uploadMbps: Number(d.uploadMbps ?? 0),
              pingMs: Number(d.pingMs ?? 20),
              createdAtMs: toMs(d.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'wifi_speed_reports')
    );

    const unsubCrowdAlerts = onSnapshot(
      query(collection(db, 'crowd_alerts'), where('visibility', '==', 'public')),
      (snap) => {
        setCrowdAlerts(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              authorUid: d.authorUid,
              authorName: d.authorName,
              cityId: d.cityId,
              city: d.city,
              category: d.category,
              severity: d.severity,
              placeName: d.placeName,
              headline: d.headline,
              details: d.details,
              createdAtMs: toMs(d.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'crowd_alerts')
    );

    const unsubLocalEvents = onSnapshot(
      query(collection(db, 'local_events'), where('visibility', '==', 'public')),
      (snap) => {
        setLocalEvents(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            const matchedCity = GLOBAL_CITIES.find((c) => c.id === d.cityId);
            return {
              id: d.id,
              authorUid: d.authorUid,
              authorName: d.authorName,
              cityId: d.cityId,
              city: d.city,
              country: d.country,
              eventType: d.eventType,
              title: d.title,
              description: d.description,
              meetingSpot: d.meetingSpot,
              dateLabel: d.dateLabel,
              timeLabel: d.timeLabel,
              maxAttendees: Number(d.maxAttendees ?? 25),
              isFree: Boolean(d.isFree),
              soloSafeVerified: Boolean(d.soloSafeVerified),
              coordinates: matchedCity?.center,
              createdAtMs: toMs(d.createdAt),
              updatedAtMs: toMs(d.updatedAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'local_events')
    );

    const unsubLocalEventRsvps = onSnapshot(
      query(collectionGroup(db, 'rsvps'), where('visibility', '==', 'public')),
      (snap) => {
        setLocalEventRsvps(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              uid: d.uid,
              eventId: d.eventId,
              displayName: d.displayName,
              createdAtMs: toMs(d.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'local_events/rsvps')
    );

    const unsubWildlifeSightings = onSnapshot(
      query(collection(db, 'wildlife_sightings'), where('visibility', '==', 'public')),
      (snap) => {
        setWildlifeSightings(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              authorUid: d.authorUid,
              authorName: d.authorName,
              authorRole:
                d.authorRole === 'ranger' || d.authorRole === 'guide'
                  ? d.authorRole
                  : 'traveler',
              cityId: d.cityId,
              city: d.city,
              species: d.species,
              locationZone: d.locationZone,
              countObserved: Number(d.countObserved ?? 1),
              notes: d.notes,
              safetyTip: d.safetyTip,
              observedAtLabel:
                typeof d.observedAtLabel === 'string' ? d.observedAtLabel : 'Just now',
              lat: Number(d.lat ?? 0),
              lng: Number(d.lng ?? 0),
              createdAtMs: toMs(d.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'wildlife_sightings')
    );

    const unsubPriceReports = onSnapshot(
      query(collection(db, 'price_reports'), where('visibility', '==', 'public')),
      (snap) => {
        setLivePriceReports(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: d.id,
              authorUid: d.authorUid,
              authorName: d.authorName,
              cityId: d.cityId,
              city: d.city,
              category:
                d.category === 'taxi' ||
                d.category === 'food' ||
                d.category === 'tour' ||
                d.category === 'souvenir' ||
                d.category === 'sim' ||
                d.category === 'ticket'
                  ? d.category
                  : 'food',
              itemName: d.itemName,
              paidUsd: Number(d.paidUsd ?? 0),
              localPriceLabel: d.localPriceLabel,
              verdict:
                d.verdict === 'bargain' || d.verdict === 'overcharged'
                  ? d.verdict
                  : 'fair',
              notes: d.notes || '',
              createdAtMs: toMs(d.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'price_reports')
    );

    return () => {
      unsubProfile();
      unsubSec();
      unsubBookings();
      unsubTx();
      unsubActivities();
      unsubMessages();
      unsubCommunityPosts();
      unsubStories();
      unsubCommunityReplies();
      unsubCommunityLikes();
      unsubLounge();
      unsubTripPlans();
      unsubVisitedPlaces();
      unsubBudgets();
      unsubPriceAlerts();
      unsubTravelDocs();
      unsubTripChecklists();
      unsubSplitGroups();
      unsubSplitExpenses();
      unsubJournalEntries();
      unsubPassportStamps();
      unsubQuestProgress();
      unsubWifiHotspots();
      unsubWifiSpeedReports();
      unsubCrowdAlerts();
      unsubWildlifeSightings();
      unsubPriceReports();
      unsubLocalEvents();
      unsubLocalEventRsvps();
      unsubBusinesses();
      unsubBusinessPosts();
      unsubBusinessComments();
    };
  }, [authReady, user]);

  // Dedicated server-role-gated listeners for Owner commissions, payouts, moderation & audit logs
  useEffect(() => {
    if (!authReady || !user) return;
    const commQuery = isAdmin
      ? query(collection(db, 'admin_commissions'), orderBy('createdAt', 'desc'))
      : query(
          collection(db, 'admin_commissions'),
          where('payerUid', '==', user.uid)
        );

    const unsubComm = onSnapshot(
      commQuery,
      (snap) => {
        const mapped = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: d.id,
            sourceType: d.sourceType,
            sourceSite: d.sourceSite,
            bookingTitle: d.bookingTitle,
            payerUid: d.payerUid,
            grossAmountUsd: Number(d.grossAmountUsd),
            commissionUsd: Number(d.commissionUsd),
            status: d.status,
            createdAtMs: toMs(d.createdAt),
            ...(typeof d.commissionCategory === 'string'
              ? { commissionCategory: d.commissionCategory as CommissionCategoryKey }
              : {}),
            ...(typeof d.partnerId === 'string' ? { partnerId: d.partnerId } : {}),
            ...(typeof d.bookingId === 'string' ? { bookingId: d.bookingId } : {}),
          };
        });
        mapped.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setCommissions(mapped);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admin_commissions')
    );

    let unsubWithdrawals = () => {};
    let unsubPaypalPayouts = () => {};
    let unsubModerationReports = () => {};
    let unsubOwnerAuditLogs = () => {};

    if (isAdmin) {
      unsubWithdrawals = onSnapshot(
        query(collection(db, 'mpesa_withdrawals'), orderBy('createdAt', 'desc')),
        (snap) => {
          setWithdrawals(
            snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: d.id,
                adminUid: d.adminUid,
                mpesaNumber: d.mpesaNumber,
                amountUsd: Number(d.amountUsd),
                amountKes: Number(d.amountKes),
                receiptCode: d.receiptCode,
                status: d.status,
                createdAtMs: toMs(d.createdAt),
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'mpesa_withdrawals')
      );

      unsubPaypalPayouts = onSnapshot(
        query(collection(db, 'paypal_payouts'), orderBy('createdAt', 'desc')),
        (snap) => {
          setPaypalPayouts(
            snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: d.id,
                adminUid: d.adminUid,
                paypalEmail: d.paypalEmail,
                amountUsd: Number(d.amountUsd),
                receiptCode: d.receiptCode,
                sourceTitle: d.sourceTitle,
                mode:
                  d.mode === 'paypal_live' || d.mode === 'paypal_sandbox'
                    ? d.mode
                    : 'local_validation',
                status: d.status,
                createdAtMs: toMs(d.createdAt),
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'paypal_payouts')
      );

      unsubModerationReports = onSnapshot(
        query(collection(db, 'moderation_reports'), orderBy('createdAt', 'desc')),
        (snap) => {
          setModerationReports(
            snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: d.id,
                reporterUid: d.reporterUid,
                reporterName: d.reporterName,
                targetType: d.targetType === 'user_account' ? 'user_account' : 'community_post',
                targetId: d.targetId,
                targetAuthorUid: d.targetAuthorUid,
                targetAuthorName: d.targetAuthorName,
                reason: d.reason,
                status:
                  d.status === 'resolved' || d.status === 'dismissed' ? d.status : 'open',
                createdAtMs: toMs(d.createdAt),
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'moderation_reports')
      );

      unsubOwnerAuditLogs = onSnapshot(
        query(collection(db, 'owner_audit_logs'), orderBy('createdAt', 'desc')),
        (snap) => {
          setOwnerAuditLogs(
            snap.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: d.id,
                adminUid: d.adminUid,
                actionType: d.actionType,
                summary: d.summary,
                targetId: typeof d.targetId === 'string' ? d.targetId : undefined,
                deviceLabel: typeof d.deviceLabel === 'string' ? d.deviceLabel : undefined,
                createdAtMs: toMs(d.createdAt),
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'owner_audit_logs')
      );
    } else {
      setWithdrawals([]);
      setPaypalPayouts([]);
      setModerationReports([]);
      setOwnerAuditLogs([]);
    }

    return () => {
      unsubComm();
      unsubWithdrawals();
      unsubPaypalPayouts();
      unsubModerationReports();
      unsubOwnerAuditLogs();
    };
  }, [authReady, user, isAdmin]);

  // Automatic Inactivity Log-Out (strict server-configured timeout for Owner & privileged helpers)
  useEffect(() => {
    const minutes = Number(sessionRole?.autoLogoutMinutes || 0);
    if (!user || minutes <= 0) {
      setAutoLogoutCountdownSec(null);
      return;
    }

    const totalMs = minutes * 60 * 1000;
    lastActivityMsRef.current = Date.now();

    const bumpActivity = () => {
      lastActivityMsRef.current = Date.now();
      setAutoLogoutCountdownSec((prev) => (prev !== null ? null : prev));
    };

    const events = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const;
    for (const ev of events) {
      window.addEventListener(ev, bumpActivity, { passive: true });
    }

    let loggingOut = false;
    const ticker = window.setInterval(() => {
      if (loggingOut) return;
      const elapsed = Date.now() - lastActivityMsRef.current;
      const remainingSec = Math.ceil((totalMs - elapsed) / 1000);
      if (remainingSec <= 0) {
        loggingOut = true;
        setAutoLogoutCountdownSec(null);
        void (async () => {
          try {
            const tok = await user.getIdToken();
            await fetch('/api/owner/security/auto-logout-event', {
              method: 'POST',
              headers: { Authorization: `Bearer ${tok}` },
            });
          } catch {
            // Non-blocking audit log
          }
          setActiveTab('home');
          setRoleMode('tourist');
          setSessionRole(null);
          await signOut(auth);
        })();
      } else if (remainingSec <= 30) {
        setAutoLogoutCountdownSec(remainingSec);
      } else {
        setAutoLogoutCountdownSec((prev) => (prev !== null ? null : prev));
      }
    }, 1000);

    return () => {
      window.clearInterval(ticker);
      for (const ev of events) {
        window.removeEventListener(ev, bumpActivity);
      }
    };
  }, [user, sessionRole?.autoLogoutMinutes]);

  const logOwnerAudit = useCallback(
    async (
      actionType: OwnerAuditLogRecord['actionType'],
      summary: string,
      targetId?: string
    ) => {
      if (!user || !isAdmin) return;
      const logId = makeId('audit');
      try {
        await setDoc(doc(db, 'owner_audit_logs', logId), {
          id: logId,
          adminUid: user.uid,
          actionType,
          summary: summary.slice(0, 240),
          ...(targetId ? { targetId: targetId.slice(0, 128) } : {}),
          deviceLabel: getCurrentDeviceLabel(),
          createdAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking audit log
      }
    },
    [user, isAdmin]
  );

  // Privacy Blur Shield + App Lock inactivity/background lock lifecycle
  useEffect(() => {
    const hasUnlockCredential = Boolean(
      security?.paymentPinHash ||
        security?.accountPasswordHash ||
        (security?.biometricEnabled && (security?.biometricCredentials?.length ?? 0) > 0)
    );
    const timeoutSetting: AppLockTimeout = profile?.appLockTimeout || 'off';

    const onVisibility = () => {
      const hidden = document.visibilityState === 'hidden';
      setPageHidden(hidden);
      if (hidden && user && timeoutSetting === 'immediately' && hasUnlockCredential) {
        setAppLocked(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    let idleTimer: number | null = null;
    const idleMs =
      timeoutSetting === '1m' ? 60000 : timeoutSetting === '5m' ? 300000 : 0;

    const resetIdleTimer = () => {
      if (idleTimer) window.clearTimeout(idleTimer);
      if (user && !appLocked && hasUnlockCredential && idleMs > 0) {
        idleTimer = window.setTimeout(() => {
          setAppLocked(true);
        }, idleMs);
      }
    };

    const activityEvents = ['pointerdown', 'keydown', 'touchstart'] as const;
    if (user && !appLocked && hasUnlockCredential && idleMs > 0) {
      resetIdleTimer();
      for (const ev of activityEvents) {
        window.addEventListener(ev, resetIdleTimer, { passive: true });
      }
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      if (idleTimer) window.clearTimeout(idleTimer);
      for (const ev of activityEvents) {
        window.removeEventListener(ev, resetIdleTimer);
      }
    };
  }, [
    user,
    appLocked,
    profile?.appLockTimeout,
    security?.paymentPinHash,
    security?.accountPasswordHash,
    security?.biometricEnabled,
    security?.biometricCredentials,
  ]);

  // New-Device Login Detection + Admin Security Alert
  useEffect(() => {
    if (!user || !profile || typeof sessionStorage === 'undefined') return;
    const sessionKey = `vg_device_checked_${user.uid}`;
    if (sessionStorage.getItem(sessionKey)) return;
    sessionStorage.setItem(sessionKey, '1');

    const currentDevice = getCurrentDeviceLabel();
    const prevDevice = profile.lastKnownDeviceLabel;
    if (prevDevice && prevDevice !== currentDevice) {
      const alertText = `New device login detected on ${currentDevice} (previous session: ${prevDevice}).`;
      setNewDeviceAlert(alertText);
      setGlobalNotice(alertText);
      if (isAdmin) {
        void logOwnerAudit('security_alert', alertText);
      }
    }
    if (prevDevice !== currentDevice) {
      void updateDoc(doc(db, 'users', user.uid), {
        lastKnownDeviceLabel: currentDevice,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  }, [user, profile, isAdmin, logOwnerAudit]);

  // Actions
  const handleSignIn = async (entryRole: LoginEntryRole = 'traveler') => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      if (entryRole === 'business') {
        setRoleMode('partner');
        setActiveTab('business');
      } else {
        setRoleMode('tourist');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or blocked.');
    }
  };

  const handleAwardBonusPoints = async (points: number, reason: string) => {
    if (!user || !profile) return;
    const cleanPts = Math.max(1, Math.round(points));
    try {
      const livePts = Number(profile.rewardsPoints ?? 250);
      const nextPts = Math.min(10000000, livePts + cleanPts);
      await updateDoc(doc(db, 'users', user.uid), {
        rewardsPoints: nextPts,
        updatedAt: serverTimestamp(),
      });
      setGlobalNotice(`+${cleanPts.toLocaleString()} Navia Points credited for ${reason}!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const updatePreference = useCallback(
    async (
      patch: Partial<{
        preferredLanguage: string;
        preferredTheme: ThemeMode;
        currentCityId: string;
        offlineModeEnabled: boolean;
      }>
    ) => {
      if (!user) return;
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user]
  );

  const handleToggleOfflineMode = async (next: boolean) => {
    setOfflineModeEnabled(next);
    writeOfflineModeFlag(next);
    if (next && user) {
      const nextCache = buildAndSaveOfflineCache({
        travelerName: profile?.displayName || user.displayName || 'Traveler',
        travelerEmail: security?.email || user.email || '',
        activeCityId: selectedCityId,
        bookings,
        tripPlans,
      });
      saveOfflineCityMapPack({ cityId: selectedCityId, bookings });
      setOfflineMapsTick((n) => n + 1);
      setOfflineCache(nextCache);
      setOfflineCacheBytes(getOfflineCacheBytes());
      setGlobalNotice(
        `Offline Mode enabled. Cached ${nextCache.flights.length} flights, ${nextCache.lodging.length} hotel addresses, and the ${GLOBAL_CITIES.find((c) => c.id === selectedCityId)?.city || 'city'} offline map.`
      );
    } else if (!next) {
      setGlobalNotice('Offline Mode paused. Automatic local storage syncing stopped.');
    }
    if (isOnline && user) {
      await updatePreference({ offlineModeEnabled: next });
    }
  };

  const handleRefreshOfflineCache = () => {
    if (!user) return;
    const nextCache = buildAndSaveOfflineCache({
      travelerName: profile?.displayName || user.displayName || 'Traveler',
      travelerEmail: security?.email || user.email || '',
      activeCityId: selectedCityId,
      bookings,
      tripPlans,
    });
    saveOfflineCityMapPack({ cityId: selectedCityId, bookings });
    setOfflineMapsTick((n) => n + 1);
    setOfflineCache(nextCache);
    setOfflineCacheBytes(getOfflineCacheBytes());
    setGlobalNotice('Refreshed local offline travel & city map cache.');
  };

  const handleClearOfflineCache = () => {
    clearOfflineTravelCache();
    clearAllOfflineMaps();
    setOfflineMapsTick((n) => n + 1);
    setOfflineCache(null);
    setOfflineCacheBytes(0);
    setGlobalNotice('Cleared locally cached offline travel data and saved maps.');
  };

  const handleSaveAllOfflineMaps = () => {
    const all = saveAllCityMapPacks(bookings);
    setOfflineMapsTick((n) => n + 1);
    setGlobalNotice(
      `Saved offline navigation maps for all ${Object.keys(all).length} global cities.`
    );
  };

  const handleOpenOfflineMap = (
    cityId?: string,
    target?: { label: string; coords: { lat: number; lng: number } }
  ) => {
    if (cityId) setSelectedCityId(cityId);
    if (target) setRouteTarget(target);
    setActiveTab('maps');
  };

  const handleToggleTheme = () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('vg_theme_v2', next);
    }
    void updatePreference({ preferredTheme: next });
  };

  const handleChangeLanguage = (lang: string) => {
    setLanguage(lang);
    void updatePreference({ preferredLanguage: lang });
  };

  const handleSelectCity = (cityId: string) => {
    setSelectedCityId(cityId);
    setRecentlyViewedCityIds((prev) => {
      const next = [cityId, ...prev.filter((id) => id !== cityId)].slice(0, 6);
      try {
        localStorage.setItem('vg_recent_cities_v1', JSON.stringify(next));
      } catch {
        // Ignore storage limits
      }
      return next;
    });
    void updatePreference({ currentCityId: cityId });
  };

  const handleToggleFamilyMode = () => {
    setFamilyModeEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('vg_family_mode_v1', next ? 'true' : 'false');
      } catch {
        // Ignore storage limits
      }
      setGlobalNotice(
        next
          ? 'Family & Kid-Friendly Discovery Mode enabled across Home and Explore.'
          : 'Family Mode turned off.'
      );
      return next;
    });
  };

  const handleDirectionsTo = (label: string, coords: { lat: number; lng: number }) => {
    setRouteTarget({ label, coords });
    setActiveTab('maps');
  };

  const handleAddEcoCarbonSaved = (addedKg: number) => {
    if (addedKg <= 0) return;
    recordEcoTripSavings(addedKg);
    setOfflineMapsTick((n) => n + 1);
  };

  const handleBookFromMap = (pin: OfflineMapPin) => {
    if (pin.kind === 'booked') {
      setBookingsModalOpen(true);
      setGlobalNotice(`Opened your reservations to inspect "${pin.title}".`);
      return;
    }
    if (pin.listingCategory === 'hotel') {
      setMapBookTarget({
        title: pin.title,
        section: 'hotels',
        nonce: Date.now(),
      });
      setActiveTab('hotels');
      setGlobalNotice(`Opened Hotels booking filtered for "${pin.title}".`);
      return;
    }
    if (pin.listingCategory === 'aviation') {
      setActiveTab('flights');
      setGlobalNotice(`Opened Aviation & Flights to book "${pin.title}".`);
      return;
    }
    const targetSection: 'stays' | 'mobility' =
      pin.listingCategory === 'mobility' ? 'mobility' : 'stays';
    setMapBookTarget({
      title: pin.title,
      section: targetSection,
      nonce: Date.now(),
    });
    setActiveTab('explore');
    setGlobalNotice(
      `Opened Explore Marketplace (${targetSection === 'mobility' ? 'City Mobility' : 'Stays & Tours'}) for "${pin.title}".`
    );
  };

  const handleRequire2fa = (actionLabel: string, callback: () => Promise<void>) => {
    setSecurityMode('challenge');
    setChallengeLabel(actionLabel);
    setPendingAction(() => callback);
    setSecurityModalOpen(true);
  };

  const handleSaveSecurity = async (patch: {
    twoFactorEnabled: boolean;
    totpSecret: string;
    mpesaPhone: string;
  }) => {
    if (!user) return;
    const path = `users/${user.uid}/private/security`;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'private', 'security'), {
        twoFactorEnabled: patch.twoFactorEnabled,
        totpSecret: patch.totpSecret,
        mpesaPhone: patch.mpesaPhone,
        updatedAt: serverTimestamp(),
      });
      setGlobalNotice(
        patch.twoFactorEnabled
          ? 'Two-Factor Authentication (2FA) enabled across your account.'
          : 'Two-Factor Authentication disabled.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSavePinPasswordCredentials = async (patch: {
    paymentPinEnabled?: boolean;
    paymentPinHash?: string;
    pinUpdatedAtMs?: number;
    accountPasswordHash?: string;
    passwordUpdatedAtMs?: number;
    biometricEnabled?: boolean;
    biometricCredentials?: BiometricCredentialRecord[];
  }) => {
    if (!user) return;
    const path = `users/${user.uid}/private/security`;
    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof patch.paymentPinEnabled === 'boolean') {
      updatePayload.paymentPinEnabled = patch.paymentPinEnabled;
    }
    if (typeof patch.paymentPinHash === 'string') {
      updatePayload.paymentPinHash = patch.paymentPinHash;
    }
    if (typeof patch.pinUpdatedAtMs === 'number') {
      updatePayload.pinUpdatedAtMs = patch.pinUpdatedAtMs;
    }
    if (typeof patch.accountPasswordHash === 'string') {
      updatePayload.accountPasswordHash = patch.accountPasswordHash;
    }
    if (typeof patch.passwordUpdatedAtMs === 'number') {
      updatePayload.passwordUpdatedAtMs = patch.passwordUpdatedAtMs;
    }
    if (typeof patch.biometricEnabled === 'boolean') {
      updatePayload.biometricEnabled = patch.biometricEnabled;
    }
    if (Array.isArray(patch.biometricCredentials)) {
      updatePayload.biometricCredentials = patch.biometricCredentials;
    }
    try {
      await updateDoc(doc(db, 'users', user.uid, 'private', 'security'), updatePayload);
      if (typeof patch.paymentPinHash === 'string') {
        setGlobalNotice(
          patch.paymentPinEnabled
            ? '4-Digit Payment PIN saved and enabled for sending money & payments.'
            : '4-Digit Payment PIN updated.'
        );
      } else if (typeof patch.paymentPinEnabled === 'boolean') {
        setGlobalNotice(
          patch.paymentPinEnabled
            ? '4-Digit Payment PIN confirmation enabled.'
            : '4-Digit Payment PIN confirmation turned off.'
        );
      } else if (typeof patch.accountPasswordHash === 'string') {
        setGlobalNotice('Security password saved and ready to verify.');
      } else if (typeof patch.biometricEnabled === 'boolean') {
        setGlobalNotice(
          patch.biometricEnabled
            ? 'Biometric passkey unlock & payment confirmation enabled.'
            : 'Biometric confirmation paused.'
        );
      } else if (Array.isArray(patch.biometricCredentials)) {
        setGlobalNotice('Registered device passkeys updated.');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleToggleHideBalances = async () => {
    if (!user || !profile) return;
    const next = !profile.hideBalances;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        hideBalances: next,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleSaveWalletGuards = async (patch: {
    dailySpendLimitUsd?: number;
    lowBalanceAlertUsd?: number;
  }) => {
    if (!user) return;
    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (
      typeof patch.dailySpendLimitUsd === 'number' &&
      Number.isFinite(patch.dailySpendLimitUsd) &&
      patch.dailySpendLimitUsd >= 0
    ) {
      updatePayload.dailySpendLimitUsd = Number(patch.dailySpendLimitUsd.toFixed(2));
    }
    if (
      typeof patch.lowBalanceAlertUsd === 'number' &&
      Number.isFinite(patch.lowBalanceAlertUsd) &&
      patch.lowBalanceAlertUsd >= 0
    ) {
      updatePayload.lowBalanceAlertUsd = Number(patch.lowBalanceAlertUsd.toFixed(2));
    }
    try {
      await updateDoc(doc(db, 'users', user.uid), updatePayload);
      setGlobalNotice('Wallet spend limit & low-balance alert preferences saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleSaveAppLockTimeout = async (timeout: AppLockTimeout) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        appLockTimeout: timeout,
        updatedAt: serverTimestamp(),
      });
      setGlobalNotice(
        timeout === 'off'
          ? 'Automatic App Lock disabled.'
          : `Automatic App Lock set to ${
              timeout === 'immediately'
                ? 'Immediately on tab switch'
                : timeout === '1m'
                  ? '1 minute idle'
                  : '5 minutes idle'
            }.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleGoogleReauthVerify = useCallback(async () => {
    if (!auth.currentUser) {
      throw new UserActionError('Sign in required to re-authenticate.');
    }
    await reauthenticateWithPopup(auth.currentUser, googleProvider);
  }, []);

  const checkDailySpendLimit = useCallback(
    (amountUsd: number) => {
      const limit = profile?.dailySpendLimitUsd;
      if (typeof limit !== 'number' || !Number.isFinite(limit) || limit <= 0) {
        return;
      }
      if (!Number.isFinite(amountUsd) || amountUsd <= 0) return;
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const startMs = startOfToday.getTime();
      const spentToday = transactions
        .filter((tx) => tx.direction === 'debit' && tx.createdAtMs >= startMs)
        .reduce((acc, tx) => acc + Number(tx.amountUsd || 0), 0);
      if (spentToday + amountUsd > limit + 0.01) {
        throw new UserActionError(
          `Daily Spend Limit reached: today's spend ($${spentToday.toFixed(
            2
          )}) + $${amountUsd.toFixed(2)} exceeds your $${limit.toFixed(2)}/day Wallet Guard.`
        );
      }
    },
    [profile?.dailySpendLimitUsd, transactions]
  );

  const handleConvertPointsToWallet = async (pointsToConvert: number) => {
    if (!user || !profile) return;
    const pts = Math.floor(Number(pointsToConvert));
    if (!Number.isFinite(pts) || pts < 100) {
      throw new UserActionError('Minimum points conversion is 100 pts ($1.00 USD).');
    }
    const availablePts = Number(profile.rewardsPoints ?? 250);
    if (pts > availablePts) {
      throw new UserActionError(
        `Insufficient Rewards Points (${availablePts.toLocaleString()} pts available).`
      );
    }
    const usdCredit = Number((pts / 100).toFixed(2));
    const txId = makeId('tx');
    setTxInFlightLabel(`Converting ${pts} pts → +$${usdCredit.toFixed(2)}...`);
    try {
      const res = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveData = userSnap.exists() ? userSnap.data() : {};
        const liveWallet = Number(
          liveData?.walletBalanceUsd ?? profile.walletBalanceUsd ?? 0
        );
        const livePts = Number(liveData?.rewardsPoints ?? profile.rewardsPoints ?? 250);
        if (pts > livePts) {
          throw new UserActionError(
            `Insufficient Rewards Points (${livePts.toLocaleString()} pts available).`
          );
        }
        const nextWallet = Number((liveWallet + usdCredit).toFixed(2));
        const nextPts = Math.max(0, livePts - pts);
        tx.update(userRef, {
          walletBalanceUsd: nextWallet,
          rewardsPoints: nextPts,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'points_conversion',
          merchantOrPlace: 'Rewards Points → Wallet Cash',
          city: 'Global',
          amountUsd: usdCredit,
          direction: 'credit',
          reference: `PTS-${Date.now().toString().slice(-6)}`,
          notes: `Converted ${pts.toLocaleString()} Rewards Points (100 pts = $1.00)`.slice(
            0,
            240
          ),
          createdAt: serverTimestamp(),
        });
        return { nextWallet, nextPts };
      });

      emitLiveBalanceUpdate(
        usdCredit,
        0,
        'Rewards Points Cash-In',
        res.nextWallet,
        undefined
      );
      setGlobalNotice(
        `Converted ${pts.toLocaleString()} Rewards Points to +$${usdCredit.toFixed(
          2
        )} Spending Wallet balance · ${res.nextPts.toLocaleString()} pts remaining.`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleRedeemPointsForVipConcierge = async (
    pointsCost = 500,
    days = 7
  ) => {
    if (!user || !profile) return;
    const pts = Math.max(100, Math.floor(Number(pointsCost)));
    const availablePts = Number(profile.rewardsPoints ?? 250);
    if (pts > availablePts) {
      throw new UserActionError(
        `Need ${pts.toLocaleString()} Navia Points for VIP Concierge (${availablePts.toLocaleString()} available).`
      );
    }
    const txId = makeId('tx');
    const usdEquiv = Number((pts / 100).toFixed(2));
    setTxInFlightLabel(`Activating ${days}-Day VIP Concierge Pass...`);
    try {
      const res = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveData = userSnap.exists() ? userSnap.data() : {};
        const livePts = Number(liveData?.rewardsPoints ?? profile.rewardsPoints ?? 250);
        const liveExpiryMs = Number(
          liveData?.subscriptionExpiresAtMs ?? profile.subscriptionExpiresAtMs ?? 0
        );
        if (pts > livePts) {
          throw new UserActionError(
            `Need ${pts.toLocaleString()} Navia Points for VIP Concierge (${livePts.toLocaleString()} available).`
          );
        }
        const nextPts = Math.max(0, livePts - pts);
        const nextExpiryMs =
          Math.max(Date.now(), Number.isFinite(liveExpiryMs) ? liveExpiryMs : 0) +
          days * 86400000;

        tx.update(userRef, {
          rewardsPoints: nextPts,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'points_conversion',
          merchantOrPlace: `VIP Concierge Pass (${days}d Points Upgrade)`,
          city: 'Global',
          amountUsd: usdEquiv,
          direction: 'debit',
          reference: `VIP-${Date.now().toString().slice(-6)}`,
          notes: `Redeemed ${pts.toLocaleString()} Navia Points for ${days}-day VIP Concierge & 2% cashback`.slice(
            0,
            240
          ),
          createdAt: serverTimestamp(),
        });
        return { nextPts, nextExpiryMs };
      });

      await updateDoc(doc(db, 'users', user.uid), {
        subscriptionTier: 'vip',
        subscriptionExpiresAtMs: res.nextExpiryMs,
        updatedAt: serverTimestamp(),
      });

      setGlobalNotice(
        `VIP Concierge activated for ${days} days! ${pts.toLocaleString()} pts redeemed · ${res.nextPts.toLocaleString()} pts remaining.`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleSaveMpesaPhone = async (mpesaPhone: string) => {
    if (!user) return;
    const cleanPhone = mpesaPhone.trim().slice(0, 32);
    if (isAdmin && cleanPhone) {
      await syncMpesaOwnerConfig({ mpesaPhone: cleanPhone });
    }
    const path = `users/${user.uid}/private/security`;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'private', 'security'), {
        mpesaPhone: cleanPhone,
        updatedAt: serverTimestamp(),
      });
      setGlobalNotice(
        cleanPhone
          ? `M-Pesa account (${cleanPhone}) connected to your NaviaGlobal profile.`
          : 'Linked M-Pesa phone number disconnected.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSaveMpesaConfig = async (payload: {
    mpesaPhone: string;
    upgradePayoutChannel: 'paypal' | 'mpesa';
  }) => {
    if (!user) return;
    const cleanPhone = payload.mpesaPhone.trim().slice(0, 32);
    await syncMpesaOwnerConfig({
      mpesaPhone: cleanPhone,
      upgradePayoutChannel: payload.upgradePayoutChannel,
    });
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('vg_daraja_upgrade_default_v1', '1');
    }
    const path = `users/${user.uid}/private/security`;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'private', 'security'), {
        mpesaPhone: cleanPhone,
        upgradePayoutChannel: payload.upgradePayoutChannel,
        updatedAt: serverTimestamp(),
      });
      setGlobalNotice(
        payload.upgradePayoutChannel === 'mpesa'
          ? `M-Pesa Daraja (${cleanPhone}) connected. Upgrade payments will now route to M-Pesa Daraja.`
          : `M-Pesa number (${cleanPhone}) saved. Active upgrade destination remains PayPal${activeOwnerPaypalEmail ? ` (${activeOwnerPaypalEmail})` : ''}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleToggleAutoSettleAll = (next: boolean) => {
    setAutoSettleAllOwnerRevenue(next);
    writeAutoSettleAllOwnerRevenue(next);
    setGlobalNotice(
      next
        ? `Auto-Route All enabled: upgrades, booking commissions, ad boosts & referrals now route automatically to M-Pesa Daraja${activeOwnerMpesaPhone ? ` (${activeOwnerMpesaPhone})` : ''}.`
        : 'Upgrades & travel passes still auto-route; booking and referral commissions will pool in Available for Settlement for manual withdrawal.'
    );
  };

  const handleSavePayPalConfig = async (payload: {
    paypalEmail: string;
    upgradePayoutChannel: 'paypal' | 'mpesa';
  }) => {
    if (!user) return;
    const cleanEmail = payload.paypalEmail.trim().slice(0, 200);
    await syncPayPalOwnerConfig({
      paypalEmail: cleanEmail,
      upgradePayoutChannel: payload.upgradePayoutChannel,
    });
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('vg_daraja_upgrade_default_v1', '1');
    }
    const path = `users/${user.uid}/private/security`;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'private', 'security'), {
        paypalEmail: cleanEmail,
        upgradePayoutChannel: payload.upgradePayoutChannel,
        updatedAt: serverTimestamp(),
      });
      setGlobalNotice(
        payload.upgradePayoutChannel === 'paypal'
          ? `PayPal account (${cleanEmail}) connected. Upgrade payments will now route to PayPal.`
          : `Active upgrade payout channel switched to M-Pesa Daraja${activeOwnerMpesaPhone ? ` (${activeOwnerMpesaPhone})` : ''}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleConfirmBooking = async (payload: {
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
    paymentReference?: string;
    bookingCode?: string;
    partnerId?: string;
    partnerShareUsd?: number;
    commissionRatePct?: number;
    commissionCategory?: CommissionCategoryKey;
    cancellationPolicy?: string;
    flightNumber?: string;
  }) => {
    if (!user || !profile) return;

    if (
      payload.paymentMethod === 'wallet' &&
      payload.amountUsd > profile.walletBalanceUsd + 0.001
    ) {
      throw new UserActionError(
        `Insufficient Spending Wallet balance ($${profile.walletBalanceUsd.toFixed(2)} available).`
      );
    }

    if (payload.amountUsd > 0) {
      checkDailySpendLimit(payload.amountUsd);
      const confirmed = await requestPaymentPinConfirmation({
        title: payload.itemTitle,
        amountUsd: payload.amountUsd,
        subtitle: `${payload.placeName} · ${payload.city}`,
        fundingSourceLabel:
          payload.paymentMethod === 'wallet'
            ? 'Spending Wallet Balance'
            : payload.paymentMethod.toUpperCase(),
      });
      if (!confirmed) {
        throw new UserActionError(
          'Payment cancelled — 4-digit Payment PIN not entered.'
        );
      }
    }

    const bookingId = makeId('bk');
    const txId = makeId('tx');
    const commId = makeId('cm');
    const cbTxId = makeId('cb');
    const refCode =
      payload.bookingCode || `VG-${Date.now().toString().slice(-6)}`;
    const tier: SubscriptionTier = profile.subscriptionTier || 'free';
    const cashbackRate = tier === 'vip' ? 0.02 : tier === 'plus' ? 0.005 : 0;
    const cashbackUsd = Number((payload.amountUsd * cashbackRate).toFixed(2));
    const partnerShareUsd =
      typeof payload.partnerShareUsd === 'number'
        ? payload.partnerShareUsd
        : Number(Math.max(0, payload.amountUsd - payload.commissionUsd).toFixed(2));

    const methodNote =
      payload.paymentReference ||
      (payload.paymentMethod === 'wallet'
        ? 'App Wallet'
        : payload.paymentMethod === 'paypal'
          ? 'PayPal'
          : payload.paymentMethod === 'visa'
            ? 'Visa'
            : payload.paymentMethod === 'mastercard'
              ? 'Mastercard'
              : payload.paymentMethod === 'mpesa'
                ? 'M-Pesa'
                : 'Card/M-Pesa');

    setTxInFlightLabel(`Confirming ${payload.itemTitle.slice(0, 28)}...`);
    try {
      const txResult = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveData = userSnap.exists() ? userSnap.data() : {};
        const liveWallet = Number(
          liveData?.walletBalanceUsd ?? profile.walletBalanceUsd ?? 0
        );
        const livePoints = Number(
          liveData?.rewardsPoints ?? profile.rewardsPoints ?? 250
        );

        if (
          payload.paymentMethod === 'wallet' &&
          payload.amountUsd > liveWallet + 0.001
        ) {
          throw new UserActionError(
            `Insufficient Spending Wallet balance ($${liveWallet.toFixed(2)} available).`
          );
        }

        const isFirstBookingReferralEligible =
          bookings.filter((b) => b.status !== 'cancelled').length === 0 &&
          typeof liveData?.referredByCode === 'string' &&
          liveData.referredByCode.trim().length >= 3 &&
          !transactions.some((t) => t.reference?.startsWith('REF1ST-'));
        const firstBookingBonusUsd = isFirstBookingReferralEligible ? 5 : 0;
        const firstBookingBonusPts = isFirstBookingReferralEligible ? 250 : 0;

        const walletDelta =
          (payload.paymentMethod === 'wallet' ? -payload.amountUsd : 0) +
          cashbackUsd +
          firstBookingBonusUsd;
        const pointsAwarded = Math.max(
          25,
          Math.min(500, Math.round(payload.amountUsd))
        );
        const nextPoints = Math.min(
          10000000,
          livePoints + pointsAwarded + firstBookingBonusPts
        );
        const nextWallet = Number(Math.max(0, liveWallet + walletDelta).toFixed(2));
        const userPatch: Record<string, unknown> = {
          rewardsPoints: nextPoints,
          updatedAt: serverTimestamp(),
        };
        if (walletDelta !== 0) {
          userPatch.walletBalanceUsd = nextWallet;
        }
        tx.update(userRef, userPatch);

        if (isFirstBookingReferralEligible) {
          const refTxId = makeId('tx');
          const inviterCode = String(liveData.referredByCode).trim().toUpperCase();
          tx.set(doc(db, 'users', user.uid, 'transactions', refTxId), {
            id: refTxId,
            userId: user.uid,
            type: 'referral_reward',
            merchantOrPlace: `First-Booking Referral Bonus (${inviterCode})`.slice(0, 160),
            city: payload.city.slice(0, 80),
            amountUsd: 5,
            direction: 'credit',
            reference: `REF1ST-${inviterCode}`.slice(0, 64),
            notes: `Unlocked +$5.00 wallet credit & +250 Navia Points for you and ${inviterCode} on first booking`.slice(
              0,
              240
            ),
            createdAt: serverTimestamp(),
          });
        }

        const localHr = new Date().getHours();
        const isLateMobility =
          (payload.category === 'taxi' || payload.category === 'car_hire') &&
          (localHr >= 21 || localHr < 5);

        const bookingPayload: Record<string, unknown> = {
          id: bookingId,
          userId: user.uid,
          category: payload.category,
          itemTitle: payload.itemTitle.slice(0, 160),
          placeName: payload.placeName.slice(0, 160),
          city: payload.city.slice(0, 80),
          country: payload.country.slice(0, 80),
          placePhone: payload.placePhone.slice(0, 40),
          amountUsd: payload.amountUsd,
          commissionUsd: payload.commissionUsd,
          status: 'confirmed',
          checkInDate: payload.checkInDate,
          bookingCode: refCode.slice(0, 40),
          partnerShareUsd,
          payoutStatus: 'pending',
          escrowStatus: 'held',
          voyaVerified: true,
          guaranteeClaimStatus: 'none',
          ...(isLateMobility ? { isLateOrRiskyRoute: true } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (payload.partnerId) {
          bookingPayload.partnerId = payload.partnerId.slice(0, 128);
        }
        if (typeof payload.commissionRatePct === 'number') {
          bookingPayload.commissionRatePct = payload.commissionRatePct;
        }
        if (payload.cancellationPolicy) {
          bookingPayload.cancellationPolicy = payload.cancellationPolicy.slice(0, 240);
        }
        if (payload.flightNumber) {
          bookingPayload.flightNumber = payload.flightNumber.slice(0, 24);
        }
        tx.set(doc(db, 'users', user.uid, 'bookings', bookingId), bookingPayload);

        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'place_payment',
          merchantOrPlace: payload.itemTitle.slice(0, 160),
          city: payload.city.slice(0, 80),
          amountUsd: payload.amountUsd,
          direction: 'debit',
          reference: refCode.slice(0, 64),
          notes: `${payload.placeName} · ${methodNote}`.slice(0, 240),
          createdAt: serverTimestamp(),
        });

        if (cashbackUsd >= 0.01) {
          tx.set(doc(db, 'users', user.uid, 'transactions', cbTxId), {
            id: cbTxId,
            userId: user.uid,
            type: 'cashback_reward',
            merchantOrPlace: `${tier === 'vip' ? 'VIP' : 'Plus'} Cashback Reward`,
            city: payload.city.slice(0, 80),
            amountUsd: cashbackUsd,
            direction: 'credit',
            reference: `CB-${Date.now().toString().slice(-6)}`,
            notes: `${(cashbackRate * 100).toFixed(1)}% instant reward on ${payload.itemTitle}`.slice(
              0,
              240
            ),
            createdAt: serverTimestamp(),
          });
        }

        const commPayload: Record<string, unknown> = {
          id: commId,
          sourceType: 'booking_commission',
          sourceSite: 'NaviaGlobal Booking Engine',
          bookingTitle: payload.itemTitle.slice(0, 160),
          payerUid: user.uid,
          grossAmountUsd: payload.amountUsd,
          commissionUsd: Math.max(0.5, payload.commissionUsd),
          status: 'credited',
          bookingId,
          createdAt: serverTimestamp(),
        };
        if (payload.commissionCategory) {
          commPayload.commissionCategory = payload.commissionCategory;
        }
        if (payload.partnerId) {
          commPayload.partnerId = payload.partnerId.slice(0, 128);
        }
        tx.set(doc(db, 'admin_commissions', commId), commPayload);

        return {
          nextWallet,
          actualDelta: Number((nextWallet - liveWallet).toFixed(2)),
          isLateMobility,
          pointsAwarded,
          isFirstBookingReferralEligible,
        };
      });

      if (txResult.actualDelta !== 0) {
        emitLiveBalanceUpdate(
          txResult.actualDelta,
          0,
          payload.itemTitle,
          txResult.nextWallet,
          undefined
        );
      }

      // Auto-allocate 2.5% of commission into Money-Back Guarantee Protection Reserve
      void user
        .getIdToken()
        .then((idTok) =>
          fetch('/api/guarantee/contribute', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idTok}`,
            },
            body: JSON.stringify({
              source: 'commission_allocation',
              amountUsd: Math.max(0.1, Number((payload.commissionUsd * 0.025).toFixed(2))),
              note: `2.5% reserve allocation (${refCode})`,
            }),
          })
        )
        .catch(() => {});

      // Non-blocking transparent Community Fund receipt allocation
      const communityAlloc = calculateCommunityFundAllocationUsd(payload.amountUsd);
      if (communityAlloc.amountUsd > 0) {
        const matchedCityId =
          GLOBAL_CITIES.find(
            (c) => c.city.toLowerCase() === payload.city.toLowerCase()
          )?.id || selectedCityId;
        void user
          .getIdToken()
          .then((idTok) =>
            fetch('/api/community-fund/allocate', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idTok}`,
              },
              body: JSON.stringify({
                amountUsd: communityAlloc.amountUsd,
                cityId: matchedCityId,
                bookingCode: refCode,
              }),
            })
          )
          .catch(() => {});
      }

      if (payload.commissionUsd > 0) {
        void user
          .getIdToken()
          .then((idTok) =>
            fetch('/api/revenue-events/ingest', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idTok}`,
              },
              body: JSON.stringify({
                source: 'booking_commission' as OwnerRevenueSourceKey,
                status: 'confirmed',
                paymentMethod: mapPaymentMethodToOwnerChannel(payload.paymentMethod),
                originalCurrency: 'USD',
                originalAmount: payload.commissionUsd,
                country: payload.country,
                city: payload.city,
                partnerName: payload.placeName,
                memberName: profile.displayName || user.displayName || 'Traveler',
                referenceCode: refCode,
                description: `Booking Commission · ${payload.itemTitle}`,
                payoutDue: true,
              }),
            })
          )
          .catch(() => {});
      }

      if (txResult.isLateMobility) {
        startSafetyCheckIn({
          reasonLabel: `Late Ride: ${payload.itemTitle}`,
          cityId:
            GLOBAL_CITIES.find((c) => c.city.toLowerCase() === payload.city.toLowerCase())?.id ||
            selectedCityId,
          delayMinutes: 15,
          replyWindowSec: 90,
        });
      }

      setGlobalNotice(
        `Reservation confirmed (${refCode}) via ${methodNote}. +${txResult.pointsAwarded} Navia Points earned! Funds held in Escrow ($${partnerShareUsd.toFixed(
          2
        )} partner net released after check-in).${
          cashbackUsd >= 0.01
            ? ` +$${cashbackUsd.toFixed(2)} ${tier.toUpperCase()} cashback added to Wallet.`
            : ''
        }${
          txResult.isFirstBookingReferralEligible
            ? ' First-booking referral bonus unlocked: +$5.00 wallet credit & +250 pts!'
            : ''
        }${txResult.isLateMobility ? ' Late-ride Safety Check-In armed.' : ''}`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/bookings`);
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleCancelBooking = async (booking: BookingRecord) => {
    if (!user || !profile) return;
    if (booking.status === 'cancelled') return;

    const refundTxId = makeId('rf');
    const targetUserId = booking.userId || user.uid;

    setTxInFlightLabel('Refunding booking to Wallet...');
    try {
      const nextWalletUsd = await runTransaction(db, async (tx) => {
        const bookingRef = doc(db, 'users', targetUserId, 'bookings', booking.id);
        const userRef = doc(db, 'users', user.uid);
        const bookingSnap = await tx.get(bookingRef);
        const userSnap = await tx.get(userRef);

        if (bookingSnap.exists() && bookingSnap.data()?.status === 'cancelled') {
          throw new UserActionError('This booking has already been cancelled and refunded.');
        }

        const liveWallet = Number(
          (userSnap.exists() ? userSnap.data()?.walletBalanceUsd : undefined) ??
            profile.walletBalanceUsd ??
            0
        );
        const computedWallet = Number((liveWallet + booking.amountUsd).toFixed(2));

        tx.update(bookingRef, {
          status: 'cancelled',
          refundedAtMs: Date.now(),
          updatedAt: serverTimestamp(),
        });

        tx.update(userRef, {
          walletBalanceUsd: computedWallet,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'users', user.uid, 'transactions', refundTxId), {
          id: refundTxId,
          userId: user.uid,
          type: 'booking_refund',
          merchantOrPlace: `Refund: ${booking.itemTitle}`.slice(0, 160),
          city: booking.city.slice(0, 80),
          amountUsd: booking.amountUsd,
          direction: 'credit',
          reference: (booking.bookingCode || booking.id).slice(0, 64),
          notes: `24h free cancellation refund for ${booking.placeName}`.slice(0, 240),
          createdAt: serverTimestamp(),
        });

        return computedWallet;
      });

      emitLiveBalanceUpdate(
        booking.amountUsd,
        0,
        `Refund: ${booking.itemTitle}`,
        nextWalletUsd,
        undefined
      );

      const matchingComms = commissions.filter(
        (c) =>
          (c.bookingId === booking.id ||
            (c.payerUid === targetUserId && c.bookingTitle === booking.itemTitle)) &&
          c.status === 'credited'
      );
      for (const comm of matchingComms) {
        await updateDoc(doc(db, 'admin_commissions', comm.id), {
          status: 'reversed',
        });
      }

      setGlobalNotice(
        `Booking cancelled & $${booking.amountUsd.toFixed(2)} refunded to your App Wallet.`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${targetUserId}/bookings/${booking.id}`
      );
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleVerifyCheckInBooking = async (bookingOrId: BookingRecord | string) => {
    if (!user) return;
    const target =
      typeof bookingOrId === 'string'
        ? bookings.find((b) => b.id === bookingOrId)
        : bookingOrId;
    if (!target || target.status === 'cancelled') return;

    const targetUserId = target.userId || user.uid;
    const nowMs = Date.now();
    try {
      await updateDoc(doc(db, 'users', targetUserId, 'bookings', target.id), {
        status: 'completed',
        checkedInAtMs: nowMs,
        payoutStatus: 'paid',
        escrowStatus: 'released',
        escrowReleasedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      });
      const partnerShare =
        typeof target.partnerShareUsd === 'number'
          ? target.partnerShareUsd
          : Math.max(0, Number((target.amountUsd - target.commissionUsd).toFixed(2)));
      setGlobalNotice(
        `Service confirmed for ${target.itemTitle}. Escrow released ($${partnerShare.toFixed(
          2
        )} to partner). Verified review unlocked.`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${targetUserId}/bookings/${target.id}`
      );
    }
  };

  const handleGuaranteeNoShowClaim = async (
    booking: BookingRecord,
    resolution: 'refund' | 'rebook'
  ) => {
    if (!user || !profile) return;
    if (booking.status !== 'confirmed') {
      throw new UserActionError('Only active confirmed bookings can trigger a no-show guarantee.');
    }

    const token = await user.getIdToken();
    const claimResp = await fetch('/api/guarantee/claim', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        bookingId: booking.id,
        partnerName: booking.placeName,
        resolution,
        claimAmountUsd: booking.amountUsd,
      }),
    });
    const claimData = (await claimResp.json().catch(() => ({}))) as {
      approved?: boolean;
      claimRef?: string;
      error?: string;
    };
    if (!claimResp.ok || !claimData.approved || !claimData.claimRef) {
      throw new UserActionError(
        claimData.error || 'Unable to authorize guarantee claim right now.'
      );
    }

    const claimRef = claimData.claimRef;
    const targetUserId = booking.userId || user.uid;

    setTxInFlightLabel(
      resolution === 'refund'
        ? 'Issuing Money-Back Guarantee refund...'
        : 'Rebooking Navia Verified backup...'
    );
    try {
      if (resolution === 'refund') {
        const refundTxId = makeId('rf');
        const nextWalletUsd = await runTransaction(db, async (tx) => {
          const bookingRef = doc(db, 'users', targetUserId, 'bookings', booking.id);
          const userRef = doc(db, 'users', user.uid);
          const bookingSnap = await tx.get(bookingRef);
          const userSnap = await tx.get(userRef);

          if (bookingSnap.exists() && bookingSnap.data()?.status !== 'confirmed') {
            throw new UserActionError('This booking has already been completed or resolved.');
          }
          const liveWallet = Number(
            (userSnap.exists() ? userSnap.data()?.walletBalanceUsd : undefined) ??
              profile.walletBalanceUsd ??
              0
          );
          const computedWallet = Number((liveWallet + booking.amountUsd).toFixed(2));

          tx.update(bookingRef, {
            status: 'cancelled',
            refundedAtMs: Date.now(),
            escrowStatus: 'refunded',
            guaranteeClaimStatus: 'refunded',
            guaranteeNote: `Money-Back Guarantee Auto-Refund (${claimRef})`.slice(0, 240),
            updatedAt: serverTimestamp(),
          });

          tx.update(userRef, {
            walletBalanceUsd: computedWallet,
            updatedAt: serverTimestamp(),
          });

          tx.set(doc(db, 'users', user.uid, 'transactions', refundTxId), {
            id: refundTxId,
            userId: user.uid,
            type: 'booking_refund',
            merchantOrPlace: `Guarantee Refund: ${booking.itemTitle}`.slice(0, 160),
            city: booking.city.slice(0, 80),
            amountUsd: booking.amountUsd,
            direction: 'credit',
            reference: claimRef.slice(0, 64),
            notes: `Navia Verified no-show Money-Back Guarantee for ${booking.placeName}`.slice(0, 240),
            createdAt: serverTimestamp(),
          });

          return computedWallet;
        });

        emitLiveBalanceUpdate(
          booking.amountUsd,
          0,
          `Guarantee Refund: ${booking.itemTitle}`,
          nextWalletUsd,
          undefined
        );

        const matchingComms = commissions.filter(
          (c) =>
            (c.bookingId === booking.id ||
              (c.payerUid === targetUserId && c.bookingTitle === booking.itemTitle)) &&
            c.status === 'credited'
        );
        for (const comm of matchingComms) {
          await updateDoc(doc(db, 'admin_commissions', comm.id), {
            status: 'reversed',
          });
        }

        setGlobalNotice(
          `Money-Back Guarantee (${claimRef}): $${booking.amountUsd.toFixed(2)} refunded from escrow to your App Wallet.`
        );
      } else {
        // Auto-Rebook with an available Navia Verified backup in the same city
        const cityMatch = booking.city.toLowerCase();
        const backupHotel =
          HOTEL_LISTINGS.find(
            (h) =>
              h.city.toLowerCase() === cityMatch &&
              h.name.toLowerCase() !== booking.placeName.toLowerCase()
          ) || HOTEL_LISTINGS[0];
        const backupStay =
          STAY_LISTINGS.find(
            (s) =>
              s.city.toLowerCase() === cityMatch &&
              s.title.toLowerCase() !== booking.placeName.toLowerCase()
          ) || STAY_LISTINGS[0];
        const backupDriver =
          VERIFIED_NETWORK_ROSTER.find(
            (v) =>
              v.city.toLowerCase() === cityMatch &&
              v.name.toLowerCase() !== booking.placeName.toLowerCase()
          ) ||
          MOBILITY_LISTINGS.find((m) => m.city.toLowerCase() === cityMatch) ||
          VERIFIED_NETWORK_ROSTER[0];

        const backupPlaceName =
          booking.category === 'taxi' || booking.category === 'car_hire'
            ? 'operator' in backupDriver
              ? backupDriver.operator
              : backupDriver.name
            : booking.category === 'stay'
              ? backupHotel.name || backupStay.title
              : backupHotel.name;
        const backupPhone =
          booking.category === 'taxi' || booking.category === 'car_hire'
            ? backupDriver.phone
            : backupHotel.phone;

        const replacementBookingId = makeId('bk');
        const replacementCode = `VG-RBK-${Date.now().toString().slice(-5)}`;

        await runTransaction(db, async (tx) => {
          const oldRef = doc(db, 'users', targetUserId, 'bookings', booking.id);
          const oldSnap = await tx.get(oldRef);
          if (oldSnap.exists() && oldSnap.data()?.status !== 'confirmed') {
            throw new UserActionError('Booking was already resolved.');
          }
          tx.update(oldRef, {
            status: 'cancelled',
            refundedAtMs: Date.now(),
            escrowStatus: 'rebooked',
            guaranteeClaimStatus: 'rebooked',
            guaranteeNote: `Replaced via Auto-Rebook Guarantee (${claimRef})`.slice(0, 240),
            updatedAt: serverTimestamp(),
          });

          const newRef = doc(db, 'users', user.uid, 'bookings', replacementBookingId);
          tx.set(newRef, {
            id: replacementBookingId,
            userId: user.uid,
            category: booking.category,
            itemTitle: `Priority Backup: ${booking.itemTitle}`.slice(0, 160),
            placeName: backupPlaceName.slice(0, 160),
            city: booking.city.slice(0, 80),
            country: booking.country.slice(0, 80),
            placePhone: (backupPhone || '+1 800 555 0199').slice(0, 40),
            amountUsd: booking.amountUsd,
            commissionUsd: booking.commissionUsd,
            status: 'confirmed',
            checkInDate: booking.checkInDate,
            bookingCode: replacementCode,
            partnerShareUsd:
              typeof booking.partnerShareUsd === 'number'
                ? booking.partnerShareUsd
                : Math.max(0, Number((booking.amountUsd - booking.commissionUsd).toFixed(2))),
            payoutStatus: 'pending',
            escrowStatus: 'held',
            voyaVerified: true,
            guaranteeClaimStatus: 'rebooked',
            guaranteeNote: `Priority Navia Verified Rebook (${claimRef} · $0 Extra)`.slice(0, 240),
            rebookedFromBookingId: booking.id,
            cancellationPolicy:
              'Guarantee Replacement Booking · Escrow protected until check-in confirmation.',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        setGlobalNotice(
          `Auto-Rebook Guarantee (${claimRef}): Reassigned at $0 extra cost to ${backupPlaceName} (${replacementCode}).`
        );
      }
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${targetUserId}/bookings/${booking.id}`
      );
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleVerifyPartner = async (
    businessId: string,
    status: 'verified' | 'pending'
  ) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'business_profiles', businessId), {
        verificationStatus: status,
        updatedAt: serverTimestamp(),
      });
      void logOwnerAudit(
        'partner_verify',
        `Set partner ${businessId} verification status to ${status}`,
        businessId
      );
      setGlobalNotice(
        status === 'verified'
          ? 'Partner business approved and verified to receive live bookings.'
          : 'Partner business moved back to Pending Review.'
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `business_profiles/${businessId}`
      );
    }
  };

  const handleTogglePartnerPayout = async (
    businessId: string,
    status: 'pending' | 'paid'
  ) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'business_profiles', businessId), {
        payoutStatus: status,
        updatedAt: serverTimestamp(),
      });
      setGlobalNotice(
        status === 'paid'
          ? 'Partner net share marked Paid & settled.'
          : 'Partner payout status reset to Pending.'
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `business_profiles/${businessId}`
      );
    }
  };

  const handleUpdatePartnerListing = async (
    businessId: string,
    patch: { listingPriceUsd?: number; availabilityOpen?: boolean }
  ) => {
    if (!user) return;
    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof patch.listingPriceUsd === 'number' && patch.listingPriceUsd > 0) {
      updatePayload.listingPriceUsd = Number(patch.listingPriceUsd.toFixed(2));
    }
    if (typeof patch.availabilityOpen === 'boolean') {
      updatePayload.availabilityOpen = patch.availabilityOpen;
    }
    try {
      await updateDoc(doc(db, 'business_profiles', businessId), updatePayload);
      setGlobalNotice('Partner pricing & booking availability updated.');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `business_profiles/${businessId}`
      );
    }
  };

  const routeUpgradePayoutToOwner = useCallback(
    async (amountUsd: number, upgradeTitle: string, referenceCode: string) => {
      try {
        const idToken = user ? await user.getIdToken().catch(() => '') : '';
        const res = await fetch('/api/upgrades/route-payout', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({
            amountUsd,
            upgradeTitle,
            payerUid: user?.uid || 'traveler',
            referenceCode,
            preferredChannel: activeUpgradeChannel,
            ...(isAdmin && activeOwnerPaypalEmail
              ? { targetPaypalEmail: activeOwnerPaypalEmail }
              : {}),
            ...(isAdmin && activeOwnerMpesaPhone
              ? { targetMpesaPhone: activeOwnerMpesaPhone }
              : {}),
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            channel?: 'paypal' | 'mpesa';
            recipient?: string;
            paypalEmail?: string;
            mpesaNumber?: string;
            amountUsd?: number;
            amountKes?: number;
            receiptCode?: string;
            mode?: 'paypal_live' | 'paypal_sandbox' | 'local_validation' | 'daraja_live' | 'daraja_sandbox';
          };
          const channel: 'paypal' | 'mpesa' =
            data.channel === 'paypal' ? 'paypal' : 'mpesa';
          const fallbackLabel =
            channel === 'paypal' ? 'NaviaGlobal Verified Merchant' : 'Owner M-Pesa Daraja';
          const recipient =
            data.recipient ||
            (isAdmin
              ? channel === 'paypal'
                ? data.paypalEmail || activeOwnerPaypalEmail || fallbackLabel
                : data.mpesaNumber || activeOwnerMpesaPhone || fallbackLabel
              : fallbackLabel);
          const paypalMode: 'paypal_live' | 'paypal_sandbox' | 'local_validation' =
            data.mode === 'paypal_live' || data.mode === 'paypal_sandbox'
              ? data.mode
              : 'local_validation';
          return {
            channel,
            recipient,
            paypalEmail: isAdmin ? data.paypalEmail || activeOwnerPaypalEmail : '',
            mpesaNumber: isAdmin ? data.mpesaNumber || activeOwnerMpesaPhone : '',
            amountUsd: Number(data.amountUsd ?? amountUsd),
            amountKes: Number(data.amountKes ?? Math.round(amountUsd * 129.5)),
            receiptCode: data.receiptCode || referenceCode,
            paypalMode,
          };
        }
      } catch {
        // Fallback below preserves upgrade activation & settlement record if network drops
      }
      const fallbackRecipient =
        activeUpgradeChannel === 'paypal'
          ? (isAdmin && activeOwnerPaypalEmail) || 'NaviaGlobal Verified Merchant'
          : (isAdmin && activeOwnerMpesaPhone) || 'Owner M-Pesa Daraja';
      return {
        channel: activeUpgradeChannel,
        recipient: fallbackRecipient,
        paypalEmail: isAdmin ? activeOwnerPaypalEmail : '',
        mpesaNumber: isAdmin ? activeOwnerMpesaPhone : '',
        amountUsd: Number(amountUsd.toFixed(2)),
        amountKes: Math.round(amountUsd * 129.5),
        receiptCode: referenceCode,
        paypalMode: 'local_validation' as const,
      };
    },
    [user, isAdmin, activeUpgradeChannel, activeOwnerPaypalEmail, activeOwnerMpesaPhone]
  );

  const handleToggleAutoRenew = async (next: boolean) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        subscriptionAutoRenew: next,
        updatedAt: serverTimestamp(),
      });
      setGlobalNotice(
        next
          ? 'Automatic upgrade renewal enabled. Paid tiers will renew automatically when your Wallet covers the fee.'
          : 'Automatic upgrade renewal paused.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleUpgradeMembership = useCallback(
    async (payload: {
      tier: SubscriptionTier;
      billingCycle: BillingCycle;
      amountUsd: number;
      paymentMethod: PaymentMethodType;
      paymentSummary: string;
      receiptCode: string;
      autoRenew?: boolean;
      skipPin?: boolean;
    }) => {
      if (!user || !profile) return;

      if (
        payload.paymentMethod === 'wallet' &&
        payload.amountUsd > profile.walletBalanceUsd + 0.001
      ) {
        throw new UserActionError(
          `Insufficient Spending Wallet balance ($${profile.walletBalanceUsd.toFixed(2)} available).`
        );
      }

      if (payload.amountUsd > 0 && !payload.skipPin) {
        checkDailySpendLimit(payload.amountUsd);
        const confirmed = await requestPaymentPinConfirmation({
          title: `Upgrade to NaviaGlobal ${payload.tier.toUpperCase()}`,
          amountUsd: payload.amountUsd,
          subtitle: `${payload.billingCycle} plan · ${payload.paymentSummary}`,
          fundingSourceLabel:
            payload.paymentMethod === 'wallet'
              ? 'Spending Wallet Balance'
              : payload.paymentMethod.toUpperCase(),
        });
        if (!confirmed) {
          throw new UserActionError(
            'Upgrade cancelled — 4-digit Payment PIN not entered.'
          );
        }
      }

      const expiresAtMs =
        payload.tier === 'free'
          ? 0
          : Date.now() + (payload.billingCycle === 'annual' ? 365 : 30) * 86400000;
      const nextAutoRenew =
        typeof payload.autoRenew === 'boolean'
          ? payload.autoRenew
          : profile.subscriptionAutoRenew ?? true;

      const planTitle = `NaviaGlobal ${
        payload.tier === 'vip' ? 'Global VIP Concierge' : 'Plus'
      } (${payload.billingCycle})`;
      let destSummary =
        activeUpgradeChannel === 'paypal'
          ? 'NaviaGlobal Verified Merchant'
          : 'Owner M-Pesa Daraja';
      let payout: Awaited<ReturnType<typeof routeUpgradePayoutToOwner>> | null = null;
      if (payload.amountUsd > 0) {
        payout = await routeUpgradePayoutToOwner(
          payload.amountUsd,
          planTitle,
          payload.receiptCode
        );
        destSummary =
          payout.channel === 'paypal'
            ? `PayPal (${payout.recipient})`
            : `M-Pesa Daraja (${payout.recipient})`;
      }

      const txId = makeId('tx');
      const commId = makeId('cm');

      try {
        const nextWalletUsd = await runTransaction(db, async (tx) => {
          const userRef = doc(db, 'users', user.uid);
          const userSnap = await tx.get(userRef);
          const liveWallet = Number(
            (userSnap.exists() ? userSnap.data()?.walletBalanceUsd : undefined) ??
              profile.walletBalanceUsd ??
              0
          );

          if (
            payload.paymentMethod === 'wallet' &&
            payload.amountUsd > liveWallet + 0.001
          ) {
            throw new UserActionError(
              `Insufficient Spending Wallet balance ($${liveWallet.toFixed(2)} available).`
            );
          }

          const computedWallet =
            payload.paymentMethod === 'wallet' && payload.amountUsd > 0
              ? Number(Math.max(0, liveWallet - payload.amountUsd).toFixed(2))
              : liveWallet;

          const updatePatch: Record<string, unknown> = {
            subscriptionTier: payload.tier,
            subscriptionBillingCycle: payload.billingCycle,
            subscriptionExpiresAtMs: expiresAtMs,
            subscriptionAutoRenew: nextAutoRenew,
            updatedAt: serverTimestamp(),
          };
          if (payload.paymentMethod === 'wallet' && payload.amountUsd > 0) {
            updatePatch.walletBalanceUsd = computedWallet;
          }
          tx.update(userRef, updatePatch);

          if (payload.amountUsd > 0 && payout) {
            tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
              id: txId,
              userId: user.uid,
              type: 'subscription_payment',
              merchantOrPlace: planTitle.slice(0, 160),
              city: 'Global',
              amountUsd: payload.amountUsd,
              direction: 'debit',
              reference: payload.receiptCode.slice(0, 64),
              notes: `${payload.paymentSummary} · Auto-routed to ${destSummary} (${payout.receiptCode})`.slice(
                0,
                240
              ),
              createdAt: serverTimestamp(),
            });

            tx.set(doc(db, 'admin_commissions', commId), {
              id: commId,
              sourceType: 'subscription_revenue',
              sourceSite: `Auto-Routed to ${destSummary}`.slice(0, 120),
              bookingTitle: planTitle.slice(0, 160),
              payerUid: user.uid,
              grossAmountUsd: payload.amountUsd,
              commissionUsd: payload.amountUsd,
              status: 'credited',
              createdAt: serverTimestamp(),
            });
          }

          return { computedWallet, changed: payload.paymentMethod === 'wallet' && payload.amountUsd > 0 };
        });

        if (nextWalletUsd.changed) {
          emitLiveBalanceUpdate(
            -payload.amountUsd,
            0,
            planTitle,
            nextWalletUsd.computedWallet,
            undefined
          );
        }

        if (payload.amountUsd > 0 && payout && isAdmin) {
          autoSettledCommissionsRef.current.add(commId);
          if (payout.channel === 'paypal') {
            const pId = makeId('pp');
            await setDoc(doc(db, 'paypal_payouts', pId), {
              id: pId,
              adminUid: user.uid,
              paypalEmail: payout.paypalEmail,
              amountUsd: payload.amountUsd,
              receiptCode: payout.receiptCode.slice(0, 40),
              sourceTitle: planTitle.slice(0, 160),
              mode: payout.paypalMode,
              status: 'completed',
              createdAt: serverTimestamp(),
            });
          } else {
            const wId = makeId('mp');
            await setDoc(doc(db, 'mpesa_withdrawals', wId), {
              id: wId,
              adminUid: user.uid,
              mpesaNumber: payout.mpesaNumber,
              amountUsd: payload.amountUsd,
              amountKes: payout.amountKes,
              receiptCode: payout.receiptCode.slice(0, 40),
              status: 'completed',
              createdAt: serverTimestamp(),
            });
          }
          await updateDoc(doc(db, 'admin_commissions', commId), {
            status: 'settled',
          });
        }

        if (payload.amountUsd > 0) {
          void user
            .getIdToken()
            .then((idTok) =>
              fetch('/api/revenue-events/ingest', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${idTok}`,
                },
                body: JSON.stringify({
                  source: 'member_subscription' as OwnerRevenueSourceKey,
                  status: 'confirmed',
                  paymentMethod: mapPaymentMethodToOwnerChannel(payload.paymentMethod),
                  originalCurrency: 'USD',
                  originalAmount: payload.amountUsd,
                  country: activeCity.country,
                  city: activeCity.city,
                  memberName: profile?.displayName || user.displayName || 'Member',
                  referenceCode: payload.receiptCode,
                  description: planTitle,
                }),
              })
            )
            .catch(() => {});
        }

        setGlobalNotice(
          payload.tier === 'free'
            ? 'Membership switched to Free Traveler.'
            : `Upgraded automatically to NaviaGlobal ${payload.tier.toUpperCase()} (${payload.billingCycle}). Payment routed to ${destSummary}.`
        );
      } catch (err) {
        if (err instanceof UserActionError) throw err;
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [
      user,
      profile,
      isAdmin,
      routeUpgradePayoutToOwner,
      activeOwnerPaypalEmail,
      activeOwnerMpesaPhone,
      activeUpgradeChannel,
      checkDailySpendLimit,
      requestPaymentPinConfirmation,
      emitLiveBalanceUpdate,
    ]
  );

  const handleSubscribeHotelInsider = useCallback(
    async (payload: {
      paymentMethod: PaymentMethodType;
      paymentSummary: string;
      receiptCode: string;
      skipPin?: boolean;
    }) => {
      if (!user || !profile) return;

      const monthlyFeeUsd = 5;
      if (
        payload.paymentMethod === 'wallet' &&
        profile.walletBalanceUsd < monthlyFeeUsd
      ) {
        throw new UserActionError(
          `Insufficient Spending Wallet balance ($${profile.walletBalanceUsd.toFixed(2)} available).`
        );
      }

      if (!payload.skipPin) {
        checkDailySpendLimit(monthlyFeeUsd);
        const confirmed = await requestPaymentPinConfirmation({
          title: 'NaviaGlobal Hotels Insider ($5/mo)',
          amountUsd: monthlyFeeUsd,
          subtitle: payload.paymentSummary,
          fundingSourceLabel:
            payload.paymentMethod === 'wallet'
              ? 'Spending Wallet Balance'
              : payload.paymentMethod.toUpperCase(),
        });
        if (!confirmed) {
          throw new UserActionError(
            'Subscription cancelled — 4-digit Payment PIN not entered.'
          );
        }
      }

      const expiresAtMs = Date.now() + 30 * 86400000;
      const txId = makeId('tx');
      const commId = makeId('cm');
      const title = 'NaviaGlobal Hotels Insider Monthly Access ($5/mo)';
      const payout = await routeUpgradePayoutToOwner(
        monthlyFeeUsd,
        title,
        payload.receiptCode
      );
      const destSummary =
        payout.channel === 'paypal'
          ? `PayPal ${payout.recipient}`
          : `M-Pesa Daraja ${payout.recipient}`;

      try {
        const txResult = await runTransaction(db, async (tx) => {
          const userRef = doc(db, 'users', user.uid);
          const userSnap = await tx.get(userRef);
          const liveWallet = Number(
            (userSnap.exists() ? userSnap.data()?.walletBalanceUsd : undefined) ??
              profile.walletBalanceUsd ??
              0
          );

          if (payload.paymentMethod === 'wallet' && liveWallet < monthlyFeeUsd) {
            throw new UserActionError(
              `Insufficient Spending Wallet balance ($${liveWallet.toFixed(2)} available).`
            );
          }

          const computedWallet =
            payload.paymentMethod === 'wallet'
              ? Number(Math.max(0, liveWallet - monthlyFeeUsd).toFixed(2))
              : liveWallet;

          const updatePatch: Record<string, unknown> = {
            hotelInsiderExpiresAtMs: expiresAtMs,
            updatedAt: serverTimestamp(),
          };
          if (payload.paymentMethod === 'wallet') {
            updatePatch.walletBalanceUsd = computedWallet;
          }
          tx.update(userRef, updatePatch);

          tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
            id: txId,
            userId: user.uid,
            type: 'subscription_payment',
            merchantOrPlace: title.slice(0, 160),
            city: 'Global',
            amountUsd: monthlyFeeUsd,
            direction: 'debit',
            reference: payload.receiptCode.slice(0, 64),
            notes: `${payload.paymentSummary} · Auto-routed to ${destSummary} (${payout.receiptCode})`.slice(
              0,
              240
            ),
            createdAt: serverTimestamp(),
          });

          tx.set(doc(db, 'admin_commissions', commId), {
            id: commId,
            sourceType: 'subscription_revenue',
            sourceSite: `Hotels Insider · ${destSummary}`.slice(0, 120),
            bookingTitle: title.slice(0, 160),
            payerUid: user.uid,
            grossAmountUsd: monthlyFeeUsd,
            commissionUsd: monthlyFeeUsd,
            status: 'credited',
            createdAt: serverTimestamp(),
          });

          return { computedWallet, changed: payload.paymentMethod === 'wallet' };
        });

        if (txResult.changed) {
          emitLiveBalanceUpdate(
            -monthlyFeeUsd,
            0,
            'Hotels Insider Pass',
            txResult.computedWallet,
            undefined
          );
        }

        if (isAdmin) {
          autoSettledCommissionsRef.current.add(commId);
          if (payout.channel === 'paypal') {
            const pId = makeId('pp');
            await setDoc(doc(db, 'paypal_payouts', pId), {
              id: pId,
              adminUid: user.uid,
              paypalEmail: payout.paypalEmail,
              amountUsd: monthlyFeeUsd,
              receiptCode: payout.receiptCode.slice(0, 40),
              sourceTitle: title.slice(0, 160),
              mode: payout.paypalMode,
              status: 'completed',
              createdAt: serverTimestamp(),
            });
          } else {
            const wId = makeId('mp');
            await setDoc(doc(db, 'mpesa_withdrawals', wId), {
              id: wId,
              adminUid: user.uid,
              mpesaNumber: payout.mpesaNumber,
              amountUsd: monthlyFeeUsd,
              amountKes: payout.amountKes,
              receiptCode: payout.receiptCode.slice(0, 40),
              status: 'completed',
              createdAt: serverTimestamp(),
            });
          }
          await updateDoc(doc(db, 'admin_commissions', commId), {
            status: 'settled',
          });
        }

        void user
          .getIdToken()
          .then((idTok) =>
            fetch('/api/revenue-events/ingest', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idTok}`,
              },
              body: JSON.stringify({
                source: 'member_subscription' as OwnerRevenueSourceKey,
                status: 'confirmed',
                paymentMethod: mapPaymentMethodToOwnerChannel(payload.paymentMethod),
                originalCurrency: 'USD',
                originalAmount: monthlyFeeUsd,
                country: 'Global',
                city: activeCity.city,
                partnerName: `Hotels Insider · ${destSummary}`,
                memberName: profile.displayName || user.displayName || 'Traveler',
                referenceCode: payload.receiptCode,
                description: title,
                payoutDue: false,
              }),
            })
          )
          .catch(() => {});

        setGlobalNotice(
          `Hotels Insider ($5.00/mo) upgraded automatically (${payload.receiptCode}). Payment routed to ${destSummary}.`
        );
      } catch (err) {
        if (err instanceof UserActionError) throw err;
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [
      user,
      profile,
      isAdmin,
      routeUpgradePayoutToOwner,
      checkDailySpendLimit,
      requestPaymentPinConfirmation,
      emitLiveBalanceUpdate,
    ]
  );

  const handlePurchaseAddOn = async (payload: {
    pass: TravelAddOnPass;
    paymentMethod: PaymentMethodType;
    paymentSummary: string;
    receiptCode: string;
  }) => {
    if (!user || !profile) return;

    if (
      payload.paymentMethod === 'wallet' &&
      payload.pass.priceUsd > profile.walletBalanceUsd + 0.001
    ) {
      throw new UserActionError(
        `Insufficient Spending Wallet balance ($${profile.walletBalanceUsd.toFixed(2)} available).`
      );
    }

    if (payload.pass.priceUsd > 0) {
      checkDailySpendLimit(payload.pass.priceUsd);
      const confirmed = await requestPaymentPinConfirmation({
        title: payload.pass.title,
        amountUsd: payload.pass.priceUsd,
        subtitle: payload.pass.subtitle,
        fundingSourceLabel:
          payload.paymentMethod === 'wallet'
            ? 'Spending Wallet Balance'
            : payload.paymentMethod.toUpperCase(),
      });
      if (!confirmed) {
        throw new UserActionError(
          'Purchase cancelled — 4-digit Payment PIN not entered.'
        );
      }
    }

    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
    const bookingId = makeId('bk');
    const txId = makeId('tx');
    const commId = makeId('cm');
    const commissionUsd = Number(
      (payload.pass.priceUsd * payload.pass.commissionRate).toFixed(2)
    );

    const payout = await routeUpgradePayoutToOwner(
      commissionUsd,
      payload.pass.title,
      payload.receiptCode
    );
    const destSummary =
      payout.channel === 'paypal'
        ? `PayPal ${payout.recipient}`
        : `M-Pesa Daraja ${payout.recipient}`;

    try {
      const txResult = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveWallet = Number(
          (userSnap.exists() ? userSnap.data()?.walletBalanceUsd : undefined) ??
            profile.walletBalanceUsd ??
            0
        );

        if (
          payload.paymentMethod === 'wallet' &&
          payload.pass.priceUsd > liveWallet + 0.001
        ) {
          throw new UserActionError(
            `Insufficient Spending Wallet balance ($${liveWallet.toFixed(2)} available).`
          );
        }

        const livePoints = Number(
          (userSnap.exists() ? userSnap.data()?.rewardsPoints : undefined) ??
            profile.rewardsPoints ??
            250
        );
        const addOnPoints = Math.max(25, Math.round(payload.pass.priceUsd * 5));
        const nextPoints = Math.min(10000000, livePoints + addOnPoints);

        const computedWallet = Number(
          Math.max(0, liveWallet - payload.pass.priceUsd).toFixed(2)
        );
        if (payload.paymentMethod === 'wallet') {
          tx.update(userRef, {
            walletBalanceUsd: computedWallet,
            rewardsPoints: nextPoints,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(userRef, {
            rewardsPoints: nextPoints,
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(doc(db, 'users', user.uid, 'bookings', bookingId), {
          id: bookingId,
          userId: user.uid,
          category: 'travel_pass',
          itemTitle: payload.pass.title.slice(0, 160),
          placeName: 'NaviaGlobal Travel Pass Network',
          city: cityObj.city.slice(0, 80),
          country: cityObj.country.slice(0, 80),
          placePhone: '+1 800 555 0199',
          amountUsd: payload.pass.priceUsd,
          commissionUsd,
          status: 'confirmed',
          checkInDate: new Date().toISOString().slice(0, 10),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'addon_purchase',
          merchantOrPlace: payload.pass.title.slice(0, 160),
          city: cityObj.city.slice(0, 80),
          amountUsd: payload.pass.priceUsd,
          direction: 'debit',
          reference: payload.receiptCode.slice(0, 64),
          notes: `${payload.pass.subtitle} · ${payload.paymentSummary} · ${destSummary}`.slice(
            0,
            240
          ),
          createdAt: serverTimestamp(),
        });

        tx.set(doc(db, 'admin_commissions', commId), {
          id: commId,
          sourceType: 'addon_purchase',
          sourceSite: `Travel Passes · ${destSummary}`.slice(0, 120),
          bookingTitle: payload.pass.title.slice(0, 160),
          payerUid: user.uid,
          grossAmountUsd: payload.pass.priceUsd,
          commissionUsd,
          status: 'credited',
          createdAt: serverTimestamp(),
        });

        return { computedWallet, changed: payload.paymentMethod === 'wallet' };
      });

      if (txResult.changed) {
        emitLiveBalanceUpdate(
          -payload.pass.priceUsd,
          0,
          payload.pass.title,
          txResult.computedWallet,
          undefined
        );
      }

      if (isAdmin) {
        autoSettledCommissionsRef.current.add(commId);
        if (payout.channel === 'paypal') {
          const pId = makeId('pp');
          await setDoc(doc(db, 'paypal_payouts', pId), {
            id: pId,
            adminUid: user.uid,
            paypalEmail: payout.paypalEmail,
            amountUsd: commissionUsd,
            receiptCode: payout.receiptCode.slice(0, 40),
            sourceTitle: payload.pass.title.slice(0, 160),
            mode: payout.paypalMode,
            status: 'completed',
            createdAt: serverTimestamp(),
          });
        } else {
          const wId = makeId('mp');
          await setDoc(doc(db, 'mpesa_withdrawals', wId), {
            id: wId,
            adminUid: user.uid,
            mpesaNumber: payout.mpesaNumber,
            amountUsd: commissionUsd,
            amountKes: payout.amountKes,
            receiptCode: payout.receiptCode.slice(0, 40),
            status: 'completed',
            createdAt: serverTimestamp(),
          });
        }
        await updateDoc(doc(db, 'admin_commissions', commId), {
          status: 'settled',
        });
      }

      if (commissionUsd > 0) {
        void user
          .getIdToken()
          .then((idTok) =>
            fetch('/api/revenue-events/ingest', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idTok}`,
              },
              body: JSON.stringify({
                source: 'custom_other' as OwnerRevenueSourceKey,
                status: 'confirmed',
                paymentMethod: mapPaymentMethodToOwnerChannel(payload.paymentMethod),
                originalCurrency: 'USD',
                originalAmount: commissionUsd,
                country: cityObj.country,
                city: cityObj.city,
                partnerName: 'NaviaGlobal Travel Passes',
                memberName: profile.displayName || user.displayName || 'Traveler',
                referenceCode: payload.receiptCode,
                description: `Travel Add-On (${payload.pass.id === 'addon-bag-tag' ? 'Navia Bag Tag Pass' : payload.pass.title})`,
                payoutDue: false,
              }),
            })
          )
          .catch(() => {});
      }

      setGlobalNotice(
        `${payload.pass.title} activated (${payload.receiptCode}). $${commissionUsd.toFixed(2)} routed to ${destSummary}.`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/bookings`);
    }
  };

  // Automatically settle credited upgrades, travel passes, and (when enabled) booking/referral commissions to active Owner payout channel (M-Pesa Daraja or PayPal)
  useEffect(() => {
    if (!isAdmin || !user) return;
    const totalEarned = commissions.reduce((acc, c) => acc + c.commissionUsd, 0);
    const totalWithdrawn =
      withdrawals.reduce((acc, w) => acc + w.amountUsd, 0) +
      paypalPayouts.reduce((acc, p) => acc + p.amountUsd, 0);
    let remainingPool = Math.max(0, Number((totalEarned - totalWithdrawn).toFixed(2)));

    const candidateCommissions = [...commissions]
      .reverse()
      .filter(
        (c) =>
          c.status === 'credited' &&
          (autoSettleAllOwnerRevenue
            ? true
            : c.sourceType === 'subscription_revenue' || c.sourceType === 'addon_purchase') &&
          c.commissionUsd > 0 &&
          !autoSettledCommissionsRef.current.has(c.id)
      );

    const pendingCommissions: typeof candidateCommissions = [];
    for (const c of candidateCommissions) {
      if (c.commissionUsd <= remainingPool + 0.01) {
        pendingCommissions.push(c);
        remainingPool = Math.max(0, Number((remainingPool - c.commissionUsd).toFixed(2)));
      }
    }
    if (pendingCommissions.length === 0) return;

    void Promise.all(
      pendingCommissions.map(async (c) => {
        autoSettledCommissionsRef.current.add(c.id);
        try {
          const payout = await routeUpgradePayoutToOwner(
            c.commissionUsd,
            c.bookingTitle,
            `AUTO-${c.id.slice(-6).toUpperCase()}`
          );
          if (payout.channel === 'paypal') {
            const pId = makeId('pp');
            await setDoc(doc(db, 'paypal_payouts', pId), {
              id: pId,
              adminUid: user.uid,
              paypalEmail: payout.paypalEmail,
              amountUsd: c.commissionUsd,
              receiptCode: payout.receiptCode.slice(0, 40),
              sourceTitle: c.bookingTitle.slice(0, 160),
              mode: payout.paypalMode,
              status: 'completed',
              createdAt: serverTimestamp(),
            });
          } else {
            const wId = makeId('mp');
            await setDoc(doc(db, 'mpesa_withdrawals', wId), {
              id: wId,
              adminUid: user.uid,
              mpesaNumber: payout.mpesaNumber,
              amountUsd: c.commissionUsd,
              amountKes: payout.amountKes,
              receiptCode: payout.receiptCode.slice(0, 40),
              status: 'completed',
              createdAt: serverTimestamp(),
            });
          }
          await updateDoc(doc(db, 'admin_commissions', c.id), {
            status: 'settled',
          });
        } catch {
          autoSettledCommissionsRef.current.delete(c.id);
        }
      })
    );
  }, [isAdmin, user, commissions, withdrawals, paypalPayouts, autoSettleAllOwnerRevenue, routeUpgradePayoutToOwner]);

  // Automatically renew expired paid tiers & Hotels Insider when auto-renew is enabled & Wallet covers the fee
  useEffect(() => {
    if (!user || !profile || !profile.subscriptionAutoRenew) return;
    const now = Date.now();

    if (
      (profile.subscriptionTier === 'plus' || profile.subscriptionTier === 'vip') &&
      profile.subscriptionExpiresAtMs &&
      profile.subscriptionExpiresAtMs > 0 &&
      profile.subscriptionExpiresAtMs <= now
    ) {
      const cycle: BillingCycle = profile.subscriptionBillingCycle || 'monthly';
      const tier = profile.subscriptionTier;
      const renewalUsd =
        tier === 'vip'
          ? cycle === 'annual'
            ? 468
            : 49
          : cycle === 'annual'
            ? 180
            : 19;
      const renewalKey = `tier:${tier}:${profile.subscriptionExpiresAtMs}`;
      if (!autoRenewedRef.current.has(renewalKey) && profile.walletBalanceUsd >= renewalUsd) {
        autoRenewedRef.current.add(renewalKey);
        void handleUpgradeMembership({
          tier,
          billingCycle: cycle,
          amountUsd: renewalUsd,
          paymentMethod: 'wallet',
          paymentSummary: 'Auto-Renew Wallet',
          receiptCode: `ARW-${Date.now().toString().slice(-6)}`,
          autoRenew: true,
          skipPin: true,
        });
        return;
      }
    }

    if (
      profile.hotelInsiderExpiresAtMs &&
      profile.hotelInsiderExpiresAtMs > 0 &&
      profile.hotelInsiderExpiresAtMs <= now
    ) {
      const insiderKey = `insider:${profile.hotelInsiderExpiresAtMs}`;
      if (!autoRenewedRef.current.has(insiderKey) && profile.walletBalanceUsd >= 5) {
        autoRenewedRef.current.add(insiderKey);
        void handleSubscribeHotelInsider({
          paymentMethod: 'wallet',
          paymentSummary: 'Auto-Renew Wallet',
          receiptCode: `ARI-${Date.now().toString().slice(-6)}`,
          skipPin: true,
        });
      }
    }
  }, [user, profile, handleUpgradeMembership, handleSubscribeHotelInsider]);

  const handleDepositWallet = async (
    amountUsd: number,
    methodLabel = 'NaviaGlobal Wallet Top-Up',
    notes = 'In-app USD deposit',
    directToSavings = false
  ) => {
    if (!user || !profile) return;
    const cleanAmt = Number(amountUsd.toFixed(2));
    if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
      throw new UserActionError('Enter a valid deposit amount greater than $0.00.');
    }
    const txId = makeId('tx');
    setTxInFlightLabel(`Adding $${cleanAmt.toFixed(2)}...`);
    try {
      const res = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveData = userSnap.exists() ? userSnap.data() : {};
        const liveWallet = Number(
          liveData?.walletBalanceUsd ?? profile.walletBalanceUsd ?? 0
        );
        const liveSavings = Number(
          liveData?.savingsBalanceUsd ?? profile.savingsBalanceUsd ?? 0
        );

        const nextWallet = directToSavings
          ? liveWallet
          : Number((liveWallet + cleanAmt).toFixed(2));
        const nextSavings = directToSavings
          ? Number((liveSavings + cleanAmt).toFixed(2))
          : liveSavings;

        tx.update(
          userRef,
          directToSavings
            ? { savingsBalanceUsd: nextSavings, updatedAt: serverTimestamp() }
            : { walletBalanceUsd: nextWallet, updatedAt: serverTimestamp() }
        );
        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'wallet_deposit',
          merchantOrPlace: methodLabel.slice(0, 160),
          city: 'Global',
          amountUsd: cleanAmt,
          direction: 'credit',
          reference: `DEP-${Date.now().toString().slice(-6)}`,
          notes: (directToSavings
            ? `${notes} · Direct to Savings Vault`
            : notes
          ).slice(0, 240),
          createdAt: serverTimestamp(),
        });
        return { nextWallet, nextSavings };
      });

      emitLiveBalanceUpdate(
        directToSavings ? 0 : cleanAmt,
        directToSavings ? cleanAmt : 0,
        methodLabel,
        res.nextWallet,
        res.nextSavings
      );
      setGlobalNotice(
        directToSavings
          ? `Added +$${cleanAmt.toFixed(2)} directly to Savings Vault (live balance: $${res.nextSavings.toFixed(2)}).`
          : `Added +$${cleanAmt.toFixed(2)} to Spending Wallet (live balance: $${res.nextWallet.toFixed(2)}).`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleMoveToSavings = async (amountUsd: number) => {
    if (!user || !profile) return;
    const cleanAmt = Number(amountUsd.toFixed(2));
    if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
      throw new UserActionError('Enter a valid amount to save.');
    }
    if (cleanAmt > profile.walletBalanceUsd + 0.001) {
      throw new UserActionError(
        `Insufficient Spending Wallet balance ($${profile.walletBalanceUsd.toFixed(2)} available).`
      );
    }

    const confirmed = await requestPaymentPinConfirmation({
      title: 'Move Money to Savings Vault',
      amountUsd: cleanAmt,
      subtitle: 'Spending Wallet → Passive Yield Savings',
      fundingSourceLabel: 'Spending Wallet Balance',
    });
    if (!confirmed) {
      throw new UserActionError(
        'Transfer cancelled — 4-digit Payment PIN not entered.'
      );
    }

    const txId = makeId('tx');
    setTxInFlightLabel(`Moving $${cleanAmt.toFixed(2)} to Savings...`);
    try {
      const res = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveData = userSnap.exists() ? userSnap.data() : {};
        const liveWallet = Number(
          liveData?.walletBalanceUsd ?? profile.walletBalanceUsd ?? 0
        );
        const liveSavings = Number(
          liveData?.savingsBalanceUsd ?? profile.savingsBalanceUsd ?? 0
        );
        if (cleanAmt > liveWallet + 0.001) {
          throw new UserActionError(
            `Insufficient Spending Wallet balance ($${liveWallet.toFixed(2)} available).`
          );
        }
        const nextWallet = Number(Math.max(0, liveWallet - cleanAmt).toFixed(2));
        const nextSavings = Number((liveSavings + cleanAmt).toFixed(2));

        tx.update(userRef, {
          walletBalanceUsd: nextWallet,
          savingsBalanceUsd: nextSavings,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'savings_transfer',
          merchantOrPlace: 'Passive Yield Savings Vault',
          city: 'Global',
          amountUsd: cleanAmt,
          direction: 'debit',
          reference: `SAV-${Date.now().toString().slice(-6)}`,
          notes: 'Transferred to Savings Vault',
          createdAt: serverTimestamp(),
        });
        return { nextWallet, nextSavings };
      });

      emitLiveBalanceUpdate(
        -cleanAmt,
        cleanAmt,
        'Moved to Savings Vault',
        res.nextWallet,
        res.nextSavings
      );
      setGlobalNotice(
        `Moved $${cleanAmt.toFixed(2)} to Savings Vault · Wallet $${res.nextWallet.toFixed(2)} · Savings $${res.nextSavings.toFixed(2)}.`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleWithdrawFromSavings = async (
    amountUsd: number,
    balanceOverride?: { walletUsd: number; savingsUsd: number },
    skipPinChallenge = false
  ) => {
    if (!user || !profile) return;
    const cleanAmt = Number(amountUsd.toFixed(2));
    if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
      throw new UserActionError('Enter a valid amount to pull from Savings.');
    }

    if (isOnline && !skipPinChallenge) {
      const baseSavings = balanceOverride
        ? balanceOverride.savingsUsd
        : profile.savingsBalanceUsd;
      if (cleanAmt > baseSavings + 0.001) {
        throw new UserActionError(
          `Insufficient Money Saved balance ($${baseSavings.toFixed(2)} available).`
        );
      }
      const confirmed = await requestPaymentPinConfirmation({
        title: 'Withdraw from Savings Vault',
        amountUsd: cleanAmt,
        subtitle: 'Savings Vault → Spending Wallet',
        fundingSourceLabel: 'Money Saved Vault',
      });
      if (!confirmed) {
        throw new UserActionError(
          'Transfer cancelled — 4-digit Payment PIN not entered.'
        );
      }
    }

    if (!isOnline) {
      enqueueOfflineWithdrawal({
        uid: user.uid,
        scope: 'savings_to_wallet',
        channel: 'internal_wallet',
        destination: 'Spending Wallet',
        amountUsd: cleanAmt,
      });
      setOfflineWithdrawalsTick((n) => n + 1);
      return;
    }

    const txId = makeId('tx');
    setTxInFlightLabel(`Moving $${cleanAmt.toFixed(2)} to Wallet...`);
    try {
      const res = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveData = userSnap.exists() ? userSnap.data() : {};
        const liveWallet = balanceOverride
          ? balanceOverride.walletUsd
          : Number(liveData?.walletBalanceUsd ?? profile.walletBalanceUsd ?? 0);
        const liveSavings = balanceOverride
          ? balanceOverride.savingsUsd
          : Number(liveData?.savingsBalanceUsd ?? profile.savingsBalanceUsd ?? 0);

        if (cleanAmt > liveSavings + 0.001) {
          throw new UserActionError(
            `Insufficient Money Saved balance ($${liveSavings.toFixed(2)} available).`
          );
        }

        const nextWallet = Number((liveWallet + cleanAmt).toFixed(2));
        const nextSavings = Number(Math.max(0, liveSavings - cleanAmt).toFixed(2));

        tx.update(userRef, {
          walletBalanceUsd: nextWallet,
          savingsBalanceUsd: nextSavings,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'savings_transfer',
          merchantOrPlace: 'Savings Vault to Wallet',
          city: 'Global',
          amountUsd: cleanAmt,
          direction: 'credit',
          reference: `SAVW-${Date.now().toString().slice(-6)}`,
          notes: 'Moved back to Spending Wallet',
          createdAt: serverTimestamp(),
        });
        return { nextWallet, nextSavings };
      });

      emitLiveBalanceUpdate(
        cleanAmt,
        -cleanAmt,
        'Savings → Spending Wallet',
        res.nextWallet,
        res.nextSavings
      );
      setGlobalNotice(
        `Moved $${cleanAmt.toFixed(2)} from Savings to Wallet · Wallet $${res.nextWallet.toFixed(2)}.`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleWithdrawWallet = async (payload: {
    channel: 'mpesa' | 'paypal' | 'bank';
    destination: string;
    amountUsd: number;
    queueOffline?: boolean;
    walletBalanceOverride?: number;
    skipPinChallenge?: boolean;
  }): Promise<{ mode: 'online' | 'queued'; receiptOrVoucher: string }> => {
    if (!user || !profile) {
      throw new UserActionError('Sign in required to withdraw funds.');
    }
    const cleanAmt = Number(payload.amountUsd.toFixed(2));
    if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
      throw new UserActionError('Enter a valid withdrawal amount.');
    }

    const baseWallet =
      typeof payload.walletBalanceOverride === 'number'
        ? payload.walletBalanceOverride
        : profile.walletBalanceUsd;

    if (isOnline && !payload.queueOffline && cleanAmt > baseWallet + 0.001) {
      throw new UserActionError(
        `Insufficient Spending Wallet balance ($${baseWallet.toFixed(2)} available).`
      );
    }

    if (!payload.skipPinChallenge) {
      checkDailySpendLimit(cleanAmt);
      const confirmed = await requestPaymentPinConfirmation({
        title: `${payload.channel.toUpperCase()} Cash-Out`,
        amountUsd: cleanAmt,
        subtitle: `Recipient: ${payload.destination}`,
        fundingSourceLabel: 'Spending Wallet Balance',
      });
      if (!confirmed) {
        throw new UserActionError(
          'Withdrawal cancelled — 4-digit Payment PIN not entered.'
        );
      }
    }

    if (!isOnline || payload.queueOffline) {
      const queued = enqueueOfflineWithdrawal({
        uid: user.uid,
        scope: 'wallet_external',
        channel: payload.channel,
        destination: payload.destination,
        amountUsd: cleanAmt,
      });
      setOfflineWithdrawalsTick((n) => n + 1);
      return { mode: 'queued', receiptOrVoucher: queued.voucherCode };
    }

    setTxInFlightLabel(`Sending $${cleanAmt.toFixed(2)} via ${payload.channel.toUpperCase()}...`);
    try {
      const res = await fetch('/api/wallet/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: payload.channel,
          destination: payload.destination,
          amountUsd: cleanAmt,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        receiptCode?: string;
        destination?: string;
        amountUsd?: number;
      };
      if (!res.ok) {
        throw new UserActionError(data.error || 'Wallet withdrawal failed.');
      }

      const settledUsd = Number(data.amountUsd ?? cleanAmt);
      const receiptCode = String(
        data.receiptCode || `WDR-${Date.now().toString().slice(-6)}`
      ).slice(0, 64);
      const txId = makeId('tx');

      const nextWallet = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveWallet =
          typeof payload.walletBalanceOverride === 'number'
            ? payload.walletBalanceOverride
            : Number(
                (userSnap.exists() ? userSnap.data()?.walletBalanceUsd : undefined) ??
                  profile.walletBalanceUsd ??
                  0
              );

        if (settledUsd > liveWallet + 0.001) {
          throw new UserActionError(
            `Insufficient Spending Wallet balance ($${liveWallet.toFixed(2)} available).`
          );
        }

        const computedWallet = Number(
          Math.max(0, liveWallet - settledUsd).toFixed(2)
        );
        tx.update(userRef, {
          walletBalanceUsd: computedWallet,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'place_payment',
          merchantOrPlace: `${payload.channel.toUpperCase()} Withdrawal · ${String(
            data.destination || payload.destination
          )}`.slice(0, 160),
          city: 'Global',
          amountUsd: settledUsd,
          direction: 'debit',
          reference: receiptCode,
          notes: `Wallet cash-out via ${payload.channel.toUpperCase()}`.slice(0, 240),
          createdAt: serverTimestamp(),
        });
        return computedWallet;
      });

      emitLiveBalanceUpdate(
        -settledUsd,
        0,
        `${payload.channel.toUpperCase()} Cash-Out`,
        nextWallet,
        undefined
      );
      setGlobalNotice(
        `Sent $${settledUsd.toFixed(2)} via ${payload.channel.toUpperCase()} (${receiptCode}) · Live Wallet: $${nextWallet.toFixed(2)}.`
      );
      return { mode: 'online', receiptOrVoucher: receiptCode };
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleMpesaToolkitPay = async (
    payload: MpesaToolkitPayPayload
  ): Promise<MpesaToolkitPayReceipt> => {
    if (!user || !profile) {
      throw new UserActionError('Sign in required to send Safaricom M-Pesa payments.');
    }

    const availableUsd =
      payload.fundingSource === 'savings'
        ? profile.savingsBalanceUsd
        : profile.walletBalanceUsd;

    if (payload.amountUsd > availableUsd + 0.001) {
      throw new UserActionError(
        `Insufficient ${
          payload.fundingSource === 'savings' ? 'Money Saved' : 'Spending Wallet'
        } balance ($${availableUsd.toFixed(2)} available).`
      );
    }

    const serviceTitleMap: Record<MpesaToolkitPayPayload['serviceType'], string> = {
      send_money: 'M-Pesa Send Money',
      pay_bill: 'M-Pesa PayBill',
      buy_goods: 'M-Pesa Buy Goods Till',
      pochi: 'Pochi la Biashara',
      airtime: 'Safaricom Airtime & Bundles',
      agent_withdraw: 'M-Pesa Agent Cash',
    };

    const recipientPreview =
      payload.recipientName ||
      payload.recipientPhone ||
      (payload.businessNumber ? `PayBill ${payload.businessNumber}` : '') ||
      (payload.tillNumber ? `Till ${payload.tillNumber}` : '') ||
      (payload.agentNumber ? `Agent ${payload.agentNumber}` : '') ||
      'Safaricom M-Pesa';

    checkDailySpendLimit(payload.amountUsd);
    const confirmed = await requestPaymentPinConfirmation({
      title: serviceTitleMap[payload.serviceType],
      amountUsd: payload.amountUsd,
      subtitle: recipientPreview,
      fundingSourceLabel:
        payload.fundingSource === 'savings'
          ? 'Money Saved Vault'
          : 'Spending Wallet Balance',
    });
    if (!confirmed) {
      throw new UserActionError(
        'M-Pesa payment cancelled — 4-digit Payment PIN not entered.'
      );
    }

    setTxInFlightLabel(`Processing ${serviceTitleMap[payload.serviceType]}...`);
    try {
      const res = await fetch('/api/mpesa/toolkit-pay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<MpesaToolkitPayReceipt> & {
        error?: string;
      };
      if (!res.ok || !data.receiptCode) {
        throw new UserActionError(data.error || 'Safaricom M-Pesa payment failed.');
      }

      const settledUsd = Number(data.amountUsd ?? payload.amountUsd);
      const amountKes = Number(data.amountKes ?? Math.round(settledUsd * 129.5));
      const receiptCode = String(data.receiptCode).slice(0, 64);
      const recipientLabel = String(
        data.recipientLabel || recipientPreview || 'Safaricom M-Pesa'
      ).slice(0, 140);
      const smsMessage = String(data.smsMessage || `${receiptCode} Confirmed.`);

      const txId = makeId('tx');
      const sourceText =
        payload.fundingSource === 'savings' ? 'Money Saved Vault' : 'Spending Wallet';

      const balRes = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveData = userSnap.exists() ? userSnap.data() : {};
        const liveWallet = Number(
          liveData?.walletBalanceUsd ?? profile.walletBalanceUsd ?? 0
        );
        const liveSavings = Number(
          liveData?.savingsBalanceUsd ?? profile.savingsBalanceUsd ?? 0
        );
        const liveAvailable =
          payload.fundingSource === 'savings' ? liveSavings : liveWallet;

        if (settledUsd > liveAvailable + 0.001) {
          throw new UserActionError(
            `Insufficient ${sourceText} balance ($${liveAvailable.toFixed(2)} available).`
          );
        }

        const nextWallet =
          payload.fundingSource === 'savings'
            ? liveWallet
            : Number(Math.max(0, liveWallet - settledUsd).toFixed(2));
        const nextSavings =
          payload.fundingSource === 'savings'
            ? Number(Math.max(0, liveSavings - settledUsd).toFixed(2))
            : liveSavings;

        tx.update(
          userRef,
          payload.fundingSource === 'savings'
            ? { savingsBalanceUsd: nextSavings, updatedAt: serverTimestamp() }
            : { walletBalanceUsd: nextWallet, updatedAt: serverTimestamp() }
        );

        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'place_payment',
          merchantOrPlace: `${serviceTitleMap[payload.serviceType]} · ${recipientLabel}`.slice(
            0,
            160
          ),
          city: 'Safaricom M-Pesa',
          amountUsd: settledUsd,
          direction: 'debit',
          reference: receiptCode,
          notes: `Paid from ${sourceText} · KES ${amountKes.toLocaleString()}${
            payload.accountNumber ? ` · Acc ${payload.accountNumber}` : ''
          }`.slice(0, 240),
          createdAt: serverTimestamp(),
        });

        return { nextWallet, nextSavings };
      });

      emitLiveBalanceUpdate(
        payload.fundingSource === 'savings' ? 0 : -settledUsd,
        payload.fundingSource === 'savings' ? -settledUsd : 0,
        `M-Pesa · ${recipientLabel}`,
        balRes.nextWallet,
        balRes.nextSavings
      );

      setGlobalNotice(
        `${receiptCode} Confirmed: KES ${amountKes.toLocaleString()} ($${settledUsd.toFixed(2)}) paid to ${recipientLabel} from ${sourceText}.`
      );

      return {
        receiptCode,
        amountUsd: settledUsd,
        amountKes,
        recipientLabel,
        fundingSource: payload.fundingSource,
        serviceType: payload.serviceType,
        smsMessage,
        mode: String(data.mode || 'local_validation'),
        status: String(data.status || 'completed'),
        processedAt: String(data.processedAt || new Date().toISOString()),
      };
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleClaimSavingsYield = async (yieldUsd: number, cycleLabel: string) => {
    if (!user || !profile) return;
    const cleanYield = Number(yieldUsd.toFixed(2));
    if (!Number.isFinite(cleanYield) || cleanYield <= 0) return;

    const txId = makeId('tx');
    setTxInFlightLabel(`Claiming +$${cleanYield.toFixed(2)} yield...`);
    try {
      const nextWallet = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveWallet = Number(
          (userSnap.exists() ? userSnap.data()?.walletBalanceUsd : undefined) ??
            profile.walletBalanceUsd ??
            0
        );
        const computedWallet = Number((liveWallet + cleanYield).toFixed(2));

        tx.update(userRef, {
          walletBalanceUsd: computedWallet,
          lastYieldClaimMs: Date.now(),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'yield_payout',
          merchantOrPlace: 'NaviaGlobal Savings Passive Yield',
          city: 'Global',
          amountUsd: cleanYield,
          direction: 'credit',
          reference: `YLD-${Date.now().toString().slice(-6)}`,
          notes: cycleLabel,
          createdAt: serverTimestamp(),
        });
        return computedWallet;
      });

      emitLiveBalanceUpdate(
        cleanYield,
        0,
        'Passive Yield Claimed',
        nextWallet,
        undefined
      );
      setGlobalNotice(
        `Claimed +$${cleanYield.toFixed(2)} passive savings yield · Live Wallet: $${nextWallet.toFixed(2)}.`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleAddActivity = async (
    title: string,
    locationName: string,
    durationMinutes: number
  ) => {
    if (!user) return;
    const actId = makeId('act');
    try {
      await setDoc(doc(db, 'users', user.uid, 'activities', actId), {
        id: actId,
        userId: user.uid,
        title: title.slice(0, 140),
        locationName: locationName.slice(0, 140),
        durationMinutes,
        targetTimestampMs: Date.now() + durationMinutes * 60000,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/activities`);
    }
  };

  const handleUpdateActivity = async (
    id: string,
    patch: { status: TourActivityRecord['status']; targetTimestampMs: number }
  ) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'activities', id), {
        status: patch.status,
        targetTimestampMs: patch.targetTimestampMs,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/activities/${id}`);
    }
  };

  const handleDeleteActivity = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'activities', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/activities/${id}`);
    }
  };

  const handleRecordAppDownload = async (partnerSite: string, bonusUsd: number) => {
    if (!user) return;
    const commId = makeId('comm');
    try {
      await setDoc(doc(db, 'admin_commissions', commId), {
        id: commId,
        sourceType: 'app_download_referral',
        sourceSite: partnerSite.slice(0, 120),
        bookingTitle: 'Cross-Site App Download Commission',
        payerUid: user.uid,
        grossAmountUsd: 0,
        commissionUsd: bonusUsd,
        status: 'credited',
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'admin_commissions');
    }
  };

  const markCreditedCommissionsSettled = async (settledAmountUsd: number) => {
    let remaining = Number(settledAmountUsd.toFixed(2));
    const oldestCredited = [...commissions]
      .reverse()
      .filter((c) => c.status === 'credited' && c.commissionUsd > 0);
    for (const c of oldestCredited) {
      if (c.commissionUsd <= remaining + 0.01) {
        remaining = Math.max(0, Number((remaining - c.commissionUsd).toFixed(2)));
        autoSettledCommissionsRef.current.add(c.id);
        try {
          await updateDoc(doc(db, 'admin_commissions', c.id), {
            status: 'settled',
          });
        } catch {
          // Ignore non-fatal sync error; net pool math still prevents duplicate payout
        }
      }
    }
  };

  const handleWithdrawMpesa = async (mpesaNumber: string, amountUsd: number) => {
    if (!user) return;
    const idToken = await user.getIdToken();
    const res = await fetch('/api/mpesa/settle', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ mpesaNumber, amountUsd }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'M-Pesa settlement rejected.');
    }

    const wId = makeId('mp');
    const withdrawnUsd = Number(data.amountUsd ?? amountUsd);
    try {
      await setDoc(doc(db, 'mpesa_withdrawals', wId), {
        id: wId,
        adminUid: user.uid,
        mpesaNumber: String(data.mpesaNumber || mpesaNumber).slice(0, 24),
        amountUsd: withdrawnUsd,
        amountKes: Number(data.amountKes ?? Math.round(withdrawnUsd * 129.5)),
        receiptCode: String(data.receiptCode || `MPE-${Date.now()}`).slice(0, 40),
        status: data.status === 'processing' ? 'processing' : 'completed',
        createdAt: serverTimestamp(),
      });
      await markCreditedCommissionsSettled(withdrawnUsd);
      void logOwnerAudit(
        'payout',
        `Settled $${withdrawnUsd.toFixed(2)} via M-Pesa to ${String(
          data.mpesaNumber || mpesaNumber
        )}`,
        wId
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `mpesa_withdrawals/${wId}`);
    }
  };

  const handleWithdrawPayPal = async (paypalEmail: string, amountUsd: number) => {
    if (!user) return;
    const idToken = await user.getIdToken();
    const res = await fetch('/api/paypal/settle', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ paypalEmail, amountUsd }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'PayPal payout settlement rejected.');
    }

    const pId = makeId('pp');
    const withdrawnUsd = Number(data.amountUsd ?? amountUsd);
    const mode =
      data.mode === 'paypal_live' || data.mode === 'paypal_sandbox'
        ? data.mode
        : 'local_validation';
    try {
      await setDoc(doc(db, 'paypal_payouts', pId), {
        id: pId,
        adminUid: user.uid,
        paypalEmail: String(data.paypalEmail || paypalEmail).slice(0, 200),
        amountUsd: withdrawnUsd,
        receiptCode: String(data.receiptCode || `PPL-${Date.now()}`).slice(0, 40),
        sourceTitle: 'Admin Commission Withdrawal',
        mode,
        status: 'completed',
        createdAt: serverTimestamp(),
      });
      await markCreditedCommissionsSettled(withdrawnUsd);
      void logOwnerAudit(
        'payout',
        `Settled $${withdrawnUsd.toFixed(2)} via PayPal to ${String(
          data.paypalEmail || paypalEmail
        )}`,
        pId
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `paypal_payouts/${pId}`);
    }
  };

  const handleSendTravelMessage = async (payload: {
    threadId: string;
    counterpartName: string;
    counterpartRole: MessageRole;
    city: string;
    phone: string;
    body: string;
    history: Array<{ sender: 'user' | 'counterpart'; body: string }>;
  }) => {
    if (!user) return;
    const cleanThreadId =
      payload.threadId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) ||
      'thread-general';
    const cleanName =
      (payload.counterpartName.trim() || 'Travel Desk').slice(0, 140);
    const cleanCity = (payload.city.trim() || 'Global').slice(0, 80);
    const rawPhone = payload.phone.trim();
    const cleanPhone = (
      rawPhone.length >= 3 ? rawPhone : '+1 800 555 0199'
    ).slice(0, 40);
    const cleanBody = payload.body.trim().slice(0, 1000);
    if (!cleanBody) return;

    const userMsgId = makeId('msg');
    try {
      await setDoc(doc(db, 'users', user.uid, 'messages', userMsgId), {
        id: userMsgId,
        userId: user.uid,
        threadId: cleanThreadId,
        counterpartName: cleanName,
        counterpartRole: payload.counterpartRole,
        city: cleanCity,
        phone: cleanPhone,
        sender: 'user',
        body: cleanBody,
        read: true,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/messages/${userMsgId}`);
      return;
    }

    let replyText = `Thank you for reaching out to ${cleanName} in ${cleanCity}. Our desk has received your note and will assist you shortly.`;
    try {
      const res = await fetch('/api/messages/desk-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          counterpartName: cleanName,
          counterpartRole: payload.counterpartRole,
          city: cleanCity,
          language: langObj.label,
          message: cleanBody,
          history: payload.history.slice(-8),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { reply?: string };
        if (data.reply && data.reply.trim()) {
          replyText = data.reply.trim().slice(0, 1000);
        }
      }
    } catch {
      // Graceful fallback reply above
    }

    const replyMsgId = makeId('msg');
    try {
      await setDoc(doc(db, 'users', user.uid, 'messages', replyMsgId), {
        id: replyMsgId,
        userId: user.uid,
        threadId: cleanThreadId,
        counterpartName: cleanName,
        counterpartRole: payload.counterpartRole,
        city: cleanCity,
        phone: cleanPhone,
        sender: 'counterpart',
        body: replyText,
        read: activeTab === 'messages',
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/messages/${replyMsgId}`);
    }
  };

  const handleMarkMessagesRead = async (messageIds: string[]) => {
    if (!user || messageIds.length === 0) return;
    await Promise.all(
      messageIds.map(async (msgId) => {
        try {
          await updateDoc(doc(db, 'users', user.uid, 'messages', msgId), {
            read: true,
          });
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `users/${user.uid}/messages/${msgId}`
          );
        }
      })
    );
  };

  const handleDeleteThreadMessages = async (messageIds: string[]) => {
    if (!user || messageIds.length === 0) return;
    await Promise.all(
      messageIds.map(async (msgId) => {
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'messages', msgId));
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.DELETE,
            `users/${user.uid}/messages/${msgId}`
          );
        }
      })
    );
  };

  const handleCreateCommunityPost = async (payload: {
    cityId: string;
    topic: CommunityTopic;
    title: string;
    body: string;
    meetupSpot?: string;
    hideExactLocation?: boolean;
  }) => {
    if (!user) return;
    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === payload.cityId) || GLOBAL_CITIES[0];
    const postId = makeId('post');
    const cleanName = (
      profile?.displayName ||
      user.displayName ||
      'Fellow Traveler'
    )
      .trim()
      .slice(0, 120) || 'Fellow Traveler';
    const cleanTitle = payload.title.trim().slice(0, 140);
    const cleanBody = payload.body.trim().slice(0, 1000);
    if (!cleanTitle || !cleanBody) return;

    const record: Record<string, unknown> = {
      id: postId,
      authorUid: user.uid,
      authorName: cleanName,
      cityId: cityObj.id.slice(0, 64),
      city: cityObj.city.slice(0, 80),
      country: cityObj.country.slice(0, 80),
      topic: payload.topic,
      title: cleanTitle,
      body: cleanBody,
      hideExactLocation: Boolean(payload.hideExactLocation),
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const photo = (profile?.photoURL || user.photoURL || '').trim().slice(0, 500);
    if (photo) record.authorPhotoURL = photo;
    const spot = (payload.meetupSpot || '').trim().slice(0, 120);
    if (spot) record.meetupSpot = spot;

    try {
      await setDoc(doc(db, 'community_posts', postId), record);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `community_posts/${postId}`);
    }
  };

  const handleCreateCommunityStory = async (payload: {
    cityId: string;
    caption: string;
    badgeText?: string;
    gradientKey: CommunityStoryRecord['gradientKey'];
  }) => {
    if (!user) return;
    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === payload.cityId) || GLOBAL_CITIES[0];
    const storyId = makeId('story');
    const cleanName =
      (profile?.displayName || user.displayName || 'Fellow Traveler')
        .trim()
        .slice(0, 120) || 'Fellow Traveler';
    const cleanCaption = payload.caption.trim().slice(0, 280);
    if (!cleanCaption) return;
    const record: Record<string, unknown> = {
      id: storyId,
      authorUid: user.uid,
      authorName: cleanName,
      cityId: cityObj.id.slice(0, 64),
      city: cityObj.city.slice(0, 80),
      caption: cleanCaption,
      gradientKey: payload.gradientKey,
      expiresAtMs: Date.now() + 24 * 60 * 60 * 1000,
      visibility: 'public',
      createdAt: serverTimestamp(),
    };
    const photo = (profile?.photoURL || user.photoURL || '').trim().slice(0, 500);
    if (photo) record.authorPhotoURL = photo;
    const badge = (payload.badgeText || '').trim().slice(0, 64);
    if (badge) record.badgeText = badge;
    try {
      await setDoc(doc(db, 'community_stories', storyId), record);
      setGlobalNotice('24h Traveler Story published to Community.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `community_stories/${storyId}`);
    }
  };

  const handleDeleteCommunityStory = async (storyId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'community_stories', storyId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `community_stories/${storyId}`);
    }
  };

  const handleReportCommunityPost = async (payload: {
    post: CommunityPostRecord;
    reason: string;
  }) => {
    if (!user) return;
    const reportId = makeId('rep');
    const cleanName =
      (profile?.displayName || user.displayName || 'Traveler')
        .trim()
        .slice(0, 120) || 'Traveler';
    try {
      await setDoc(doc(db, 'moderation_reports', reportId), {
        id: reportId,
        reporterUid: user.uid,
        reporterName: cleanName,
        targetType: 'community_post',
        targetId: payload.post.id,
        targetAuthorUid: payload.post.authorUid,
        targetAuthorName: payload.post.authorName.slice(0, 120),
        reason: payload.reason.trim().slice(0, 300),
        status: 'open',
        createdAt: serverTimestamp(),
      });
      setGlobalNotice('Report submitted to NaviaGlobal moderation team.');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `moderation_reports/${reportId}`
      );
    }
  };

  const handleResolveModerationReport = async (
    reportId: string,
    action: 'resolved' | 'dismissed' | 'delete_post',
    targetPostId?: string
  ) => {
    if (!isAdmin) return;
    try {
      if (action === 'delete_post' && targetPostId) {
        await deleteDoc(doc(db, 'community_posts', targetPostId));
      }
      const nextStatus: 'resolved' | 'dismissed' =
        action === 'dismissed' ? 'dismissed' : 'resolved';
      await updateDoc(doc(db, 'moderation_reports', reportId), {
        status: nextStatus,
      });
      void logOwnerAudit(
        'moderation',
        action === 'delete_post'
          ? `Deleted reported post ${targetPostId || ''} & resolved report`
          : `Marked moderation report ${reportId} as ${nextStatus}`,
        targetPostId || reportId
      );
      setGlobalNotice(
        action === 'delete_post'
          ? 'Reported community post deleted & moderation report resolved.'
          : `Moderation report marked ${nextStatus}.`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `moderation_reports/${reportId}`
      );
    }
  };

  const handleToggleFeatureSwitch = (key: FeatureSwitchKey) => {
    if (!isAdmin) return;
    setFeatureSwitches((prev) => {
      const next: FeatureSwitchesState = {
        ...prev,
        [key]: !prev[key],
      };
      if (typeof window !== 'undefined') {
        localStorage.setItem('vg_feature_switches_v1', JSON.stringify(next));
      }
      void logOwnerAudit(
        'feature_switch',
        `Toggled feature "${key}" ${next[key] ? 'ON' : 'OFF'}`,
        key
      );
      setGlobalNotice(
        `Feature "${key}" turned ${next[key] ? 'ON' : 'OFF'}.`
      );
      return next;
    });
  };

  const handleDeleteCommunityPost = async (postId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'community_posts', postId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `community_posts/${postId}`);
    }
  };

  const handleCreateCommunityReply = async (postId: string, body: string) => {
    if (!user) return;
    const cleanBody = body.trim().slice(0, 600);
    if (!cleanBody) return;
    const replyId = makeId('rep');
    const cleanName = (
      profile?.displayName ||
      user.displayName ||
      'Fellow Traveler'
    )
      .trim()
      .slice(0, 120) || 'Fellow Traveler';
    const record: Record<string, unknown> = {
      id: replyId,
      postId,
      authorUid: user.uid,
      authorName: cleanName,
      body: cleanBody,
      visibility: 'public',
      createdAt: serverTimestamp(),
    };
    const photo = (profile?.photoURL || user.photoURL || '').trim().slice(0, 500);
    if (photo) record.authorPhotoURL = photo;

    try {
      await setDoc(
        doc(db, 'community_posts', postId, 'replies', replyId),
        record
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `community_posts/${postId}/replies/${replyId}`
      );
    }
  };

  const handleDeleteCommunityReply = async (postId: string, replyId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'community_posts', postId, 'replies', replyId));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `community_posts/${postId}/replies/${replyId}`
      );
    }
  };

  const handleToggleCommunityLike = async (
    postId: string,
    currentlyLiked: boolean
  ) => {
    if (!user) return;
    const likeRef = doc(db, 'community_posts', postId, 'likes', user.uid);
    try {
      if (currentlyLiked) {
        await deleteDoc(likeRef);
      } else {
        await setDoc(likeRef, {
          uid: user.uid,
          postId,
          visibility: 'public',
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        currentlyLiked ? OperationType.DELETE : OperationType.CREATE,
        `community_posts/${postId}/likes/${user.uid}`
      );
    }
  };

  const handleSendLoungeMessage = async (
    cityId: string,
    city: string,
    body: string
  ) => {
    if (!user) return;
    const cleanBody = body.trim().slice(0, 600);
    if (!cleanBody) return;
    const msgId = makeId('lng');
    const cleanName = (
      profile?.displayName ||
      user.displayName ||
      'Fellow Traveler'
    )
      .trim()
      .slice(0, 120) || 'Fellow Traveler';
    const record: Record<string, unknown> = {
      id: msgId,
      authorUid: user.uid,
      authorName: cleanName,
      cityId: (cityId.trim() || 'global').slice(0, 64),
      city: (city.trim() || 'Global Lounge').slice(0, 80),
      body: cleanBody,
      visibility: 'public',
      createdAt: serverTimestamp(),
    };
    const photo = (profile?.photoURL || user.photoURL || '').trim().slice(0, 500);
    if (photo) record.authorPhotoURL = photo;

    try {
      await setDoc(doc(db, 'lounge_messages', msgId), record);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `lounge_messages/${msgId}`);
    }
  };

  const handleDeleteLoungeMessage = async (msgId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'lounge_messages', msgId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `lounge_messages/${msgId}`);
    }
  };

  const handleSaveTripPlan = async (payload: {
    cityId: string;
    destinationName: string;
    primaryIntent: TripIntentType;
    intendedActions: string;
    travelDate: string;
  }) => {
    if (!user) return;
    const planId = makeId('plan');
    try {
      await setDoc(doc(db, 'users', user.uid, 'trip_plans', planId), {
        id: planId,
        userId: user.uid,
        cityId: payload.cityId.slice(0, 64),
        destinationName: payload.destinationName.slice(0, 140),
        primaryIntent: payload.primaryIntent,
        intendedActions: payload.intendedActions.slice(0, 400),
        travelDate: payload.travelDate.slice(0, 32),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `users/${user.uid}/trip_plans/${planId}`
      );
    }
  };

  const handleDeleteTripPlan = async (planId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'trip_plans', planId));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `users/${user.uid}/trip_plans/${planId}`
      );
    }
  };

  const handleSavePriceAlert = useCallback(
    async (payload: {
      listingId: string;
      listingType: PriceAlertListingType;
      listingTitle: string;
      cityId: string;
      city: string;
      currentPriceUsd: number;
      targetPriceUsd: number;
    }) => {
      if (!user) return;
      const cleanListingId = payload.listingId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
      const alertId = `pa_${payload.listingType}_${cleanListingId}`.slice(0, 128);
      const isTriggered = payload.currentPriceUsd < payload.targetPriceUsd;
      const alertRef = doc(db, 'users', user.uid, 'price_alerts', alertId);
      const existing = priceAlertsRef.current.find((a) => a.id === alertId);
      try {
        if (existing) {
          await updateDoc(alertRef, {
            currentPriceUsd: payload.currentPriceUsd,
            targetPriceUsd: payload.targetPriceUsd,
            active: true,
            triggered: isTriggered,
            dismissedAlert: false,
            ...(isTriggered ? { triggeredAtMs: Date.now() } : {}),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(alertRef, {
            id: alertId,
            userId: user.uid,
            listingId: cleanListingId,
            listingType: payload.listingType,
            listingTitle: payload.listingTitle.slice(0, 160),
            cityId: payload.cityId.slice(0, 64),
            city: payload.city.slice(0, 80),
            baselinePriceUsd: payload.currentPriceUsd,
            currentPriceUsd: payload.currentPriceUsd,
            targetPriceUsd: payload.targetPriceUsd,
            active: true,
            triggered: isTriggered,
            dismissedAlert: false,
            ...(isTriggered ? { triggeredAtMs: Date.now() } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          existing ? OperationType.UPDATE : OperationType.CREATE,
          `users/${user.uid}/price_alerts/${alertId}`
        );
      }
    },
    [user]
  );

  const handleUpdatePriceAlert = useCallback(
    async (
      alertId: string,
      patch: {
        targetPriceUsd?: number;
        active?: boolean;
        currentPriceUsd?: number;
        triggered?: boolean;
        dismissedAlert?: boolean;
      }
    ) => {
      if (!user) return;
      const alertRef = doc(db, 'users', user.uid, 'price_alerts', alertId);
      try {
        await updateDoc(alertRef, {
          ...(typeof patch.targetPriceUsd === 'number'
            ? { targetPriceUsd: patch.targetPriceUsd }
            : {}),
          ...(typeof patch.active === 'boolean' ? { active: patch.active } : {}),
          ...(typeof patch.currentPriceUsd === 'number'
            ? { currentPriceUsd: patch.currentPriceUsd }
            : {}),
          ...(typeof patch.triggered === 'boolean' ? { triggered: patch.triggered } : {}),
          ...(typeof patch.dismissedAlert === 'boolean'
            ? { dismissedAlert: patch.dismissedAlert }
            : {}),
          ...(patch.triggered ? { triggeredAtMs: Date.now() } : {}),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `users/${user.uid}/price_alerts/${alertId}`
        );
      }
    },
    [user]
  );

  const handleDeletePriceAlert = useCallback(
    async (alertId: string) => {
      if (!user) return;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'price_alerts', alertId));
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.DELETE,
          `users/${user.uid}/price_alerts/${alertId}`
        );
      }
    },
    [user]
  );

  const handleSyncPriceAlertRates = useCallback(
    async (
      ratesById: Record<
        string,
        { priceUsd: number; originalPriceUsd?: number; flashDropActive?: boolean }
      >
    ) => {
      if (!user) return;
      const currentAlerts = priceAlertsRef.current;
      if (currentAlerts.length === 0) return;
      for (const alert of currentAlerts) {
        if (!alert.active) continue;
        const rateEntry = ratesById[alert.listingId];
        if (!rateEntry || typeof rateEntry.priceUsd !== 'number') continue;
        const livePrice = rateEntry.priceUsd;
        const nowTriggered = livePrice < alert.targetPriceUsd;
        const newlyTriggered = nowTriggered && !alert.triggered;
        if (livePrice !== alert.currentPriceUsd || nowTriggered !== alert.triggered) {
          try {
            await updateDoc(doc(db, 'users', user.uid, 'price_alerts', alert.id), {
              currentPriceUsd: livePrice,
              triggered: nowTriggered,
              ...(newlyTriggered ? { triggeredAtMs: Date.now(), dismissedAlert: false } : {}),
              updatedAt: serverTimestamp(),
            });
            if (newlyTriggered) {
              setGlobalNotice(
                `Price Drop Alert: ${alert.listingTitle} dropped to $${livePrice}/night (below your $${alert.targetPriceUsd} target).`
              );
            }
          } catch (err) {
            handleFirestoreError(
              err,
              OperationType.UPDATE,
              `users/${user.uid}/price_alerts/${alert.id}`
            );
          }
        }
      }
    },
    [user]
  );

  const handleCreateVisitedPlace = async (payload: {
    placeName: string;
    category: VisitedPlaceCategory;
    cityId: string;
    visitedDate: string;
    rating: 1 | 2 | 3 | 4 | 5;
    reviewNote: string;
    wouldRecommend: boolean;
    bookingId?: string;
  }) => {
    if (!user) return;
    const visitId = makeId('vis');
    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === payload.cityId) || GLOBAL_CITIES[0];
    const cleanPlace = payload.placeName.trim().slice(0, 140);
    if (!cleanPlace) return;

    const record: Record<string, unknown> = {
      id: visitId,
      userId: user.uid,
      placeName: cleanPlace,
      category: payload.category,
      cityId: cityObj.id.slice(0, 64),
      city: cityObj.city.slice(0, 80),
      country: cityObj.country.slice(0, 80),
      visitedDate: payload.visitedDate.slice(0, 32),
      rating: payload.rating,
      wouldRecommend: payload.wouldRecommend,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const cleanNote = payload.reviewNote.trim().slice(0, 600);
    if (cleanNote) {
      record.reviewNote = cleanNote;
    }
    const cleanBookingId = (payload.bookingId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    if (cleanBookingId) {
      record.bookingId = cleanBookingId;
    }

    try {
      await setDoc(doc(db, 'users', user.uid, 'visited_places', visitId), record);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `users/${user.uid}/visited_places/${visitId}`
      );
    }
  };

  const handleUpdateVisitedPlace = async (
    visitId: string,
    patch: {
      placeName: string;
      category: VisitedPlaceCategory;
      cityId: string;
      visitedDate: string;
      rating: 1 | 2 | 3 | 4 | 5;
      reviewNote: string;
      wouldRecommend: boolean;
    }
  ) => {
    if (!user) return;
    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === patch.cityId) || GLOBAL_CITIES[0];
    const cleanPlace = patch.placeName.trim().slice(0, 140);
    if (!cleanPlace) return;

    try {
      await updateDoc(doc(db, 'users', user.uid, 'visited_places', visitId), {
        placeName: cleanPlace,
        category: patch.category,
        cityId: cityObj.id.slice(0, 64),
        city: cityObj.city.slice(0, 80),
        country: cityObj.country.slice(0, 80),
        visitedDate: patch.visitedDate.slice(0, 32),
        rating: patch.rating,
        reviewNote: patch.reviewNote.trim().slice(0, 600),
        wouldRecommend: patch.wouldRecommend,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${user.uid}/visited_places/${visitId}`
      );
    }
  };

  const handleDeleteVisitedPlace = async (visitId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'visited_places', visitId));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `users/${user.uid}/visited_places/${visitId}`
      );
    }
  };

  const handleUpsertTripBudget = async (payload: {
    categoryKey: BudgetCategoryKey;
    label: string;
    limitUsd: number;
  }) => {
    if (!user) return;
    const budgetId = payload.categoryKey;
    const cleanLimit = Math.min(1000000, Math.max(1, Number(payload.limitUsd)));
    const cleanLabel = payload.label.trim().slice(0, 80) || payload.categoryKey;
    const ref = doc(db, 'users', user.uid, 'budgets', budgetId);
    const existing = budgets.find((b) => b.id === budgetId || b.categoryKey === payload.categoryKey);
    try {
      if (existing) {
        await updateDoc(ref, {
          label: cleanLabel,
          limitUsd: cleanLimit,
          updatedAt: serverTimestamp(),
        });
        if (existing.manualSpentUsd > cleanLimit * 0.8) {
          const pct = (existing.manualSpentUsd / cleanLimit) * 100;
          setDismissedBudgetWarnings((prev) => {
            const next = { ...prev };
            delete next[existing.id];
            return next;
          });
          setGlobalNotice(
            `Budget Warning: ${cleanLabel} manual spend ($${existing.manualSpentUsd.toFixed(
              2
            )}) exceeds 80% of the updated $${cleanLimit.toFixed(2)} limit (${pct.toFixed(0)}%).`
          );
        }
      } else {
        await setDoc(ref, {
          id: budgetId,
          userId: user.uid,
          categoryKey: payload.categoryKey,
          label: cleanLabel,
          limitUsd: cleanLimit,
          manualSpentUsd: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `users/${user.uid}/budgets/${budgetId}`
      );
    }
  };

  const handleLogBudgetExpense = async (
    categoryKey: BudgetCategoryKey,
    amountUsd: number
  ) => {
    if (!user) return;
    const existing = budgets.find((b) => b.id === categoryKey || b.categoryKey === categoryKey);
    if (!existing) return;
    const nextManual = Math.min(
      1000000,
      Number((existing.manualSpentUsd + Math.max(0.01, amountUsd)).toFixed(2))
    );
    try {
      await updateDoc(doc(db, 'users', user.uid, 'budgets', existing.id), {
        manualSpentUsd: nextManual,
        updatedAt: serverTimestamp(),
      });
      if (existing.limitUsd > 0 && nextManual > existing.limitUsd * 0.8) {
        const pct = (nextManual / existing.limitUsd) * 100;
        setDismissedBudgetWarnings((prev) => {
          const next = { ...prev };
          delete next[existing.id];
          return next;
        });
        setGlobalNotice(
          `Budget Warning: ${existing.label} manual spend ($${nextManual.toFixed(
            2
          )}) has exceeded 80% of your $${existing.limitUsd.toFixed(2)} limit (${pct.toFixed(0)}%).`
        );
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${user.uid}/budgets/${existing.id}`
      );
    }
  };

  const handleResetBudgetManualSpend = async (categoryKey: BudgetCategoryKey) => {
    if (!user) return;
    const existing = budgets.find((b) => b.id === categoryKey || b.categoryKey === categoryKey);
    if (!existing) return;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'budgets', existing.id), {
        manualSpentUsd: 0,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${user.uid}/budgets/${existing.id}`
      );
    }
  };

  const handleDeleteTripBudget = async (categoryKey: BudgetCategoryKey) => {
    if (!user) return;
    const existing = budgets.find((b) => b.id === categoryKey || b.categoryKey === categoryKey);
    const budgetId = existing?.id || categoryKey;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'budgets', budgetId));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `users/${user.uid}/budgets/${budgetId}`
      );
    }
  };

  const handleApplyStarterBudgets = async () => {
    if (!user) return;
    try {
      await Promise.all(
        TRIP_BUDGET_CATEGORIES.map((cat) => {
          const existing = budgets.find((b) => b.categoryKey === cat.key);
          if (existing) {
            return Promise.resolve();
          }
          return setDoc(doc(db, 'users', user.uid, 'budgets', cat.key), {
            id: cat.key,
            userId: user.uid,
            categoryKey: cat.key,
            label: cat.defaultLabel,
            limitUsd: cat.starterLimitUsd,
            manualSpentUsd: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/budgets`);
    }
  };

  const handleSaveTravelDocument = async (payload: {
    id?: string;
    docType: TravelDocumentType;
    title: string;
    provider: string;
    referenceCode: string;
    city: string;
    validFrom: string;
    validUntil?: string;
    seatOrRoom?: string;
    emergencyPhone?: string;
    notes?: string;
    privacyMasked?: boolean;
  }) => {
    if (!user) return;
    const rawId = (payload.id || makeId('doc')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    const docId = rawId || makeId('doc');
    const existing = travelDocuments.find((d) => d.id === docId);
    const nowMs = Date.now();
    const todayIso = new Date().toISOString().slice(0, 10);

    const cleanTitle = payload.title.trim().slice(0, 160) || 'Travel Document';
    const cleanProvider = payload.provider.trim().slice(0, 140) || 'NaviaGlobal Partner';
    const cleanRef = payload.referenceCode.trim().slice(0, 80) || 'VG-PASS';
    const cleanCity = payload.city.trim().slice(0, 80) || activeCity.city;
    const cleanValidFrom = payload.validFrom.trim().slice(0, 32) || todayIso;
    const cleanValidUntil = (payload.validUntil || '').trim().slice(0, 32);
    const cleanSeatOrRoom = (payload.seatOrRoom || '').trim().slice(0, 140);
    const cleanEmergencyPhone = (payload.emergencyPhone || '').trim().slice(0, 40);
    const cleanNotes = (payload.notes || '').trim().slice(0, 800);
    const privacyMasked = Boolean(payload.privacyMasked);

    const nextRecord: TravelDocumentRecord = {
      id: docId,
      userId: user.uid,
      docType: payload.docType,
      title: cleanTitle,
      provider: cleanProvider,
      referenceCode: cleanRef,
      city: cleanCity,
      validFrom: cleanValidFrom,
      validUntil: cleanValidUntil || undefined,
      seatOrRoom: cleanSeatOrRoom || undefined,
      emergencyPhone: cleanEmergencyPhone || undefined,
      notes: cleanNotes || undefined,
      privacyMasked,
      createdAtMs: existing?.createdAtMs ?? nowMs,
      updatedAtMs: nowMs,
    };

    setTravelDocuments((prev) => {
      const next = existing
        ? prev.map((d) => (d.id === docId ? nextRecord : d))
        : [nextRecord, ...prev];
      writeOfflineDocVault(user.uid, next);
      return next;
    });

    if (!isOnline) {
      setGlobalNotice(`${cleanTitle} saved to Offline Document Vault.`);
      return;
    }

    const ref = doc(db, 'users', user.uid, 'travel_documents', docId);
    try {
      if (existing) {
        await updateDoc(ref, {
          docType: payload.docType,
          title: cleanTitle,
          provider: cleanProvider,
          referenceCode: cleanRef,
          city: cleanCity,
          validFrom: cleanValidFrom,
          validUntil: cleanValidUntil,
          seatOrRoom: cleanSeatOrRoom,
          emergencyPhone: cleanEmergencyPhone,
          notes: cleanNotes,
          privacyMasked,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id: docId,
          userId: user.uid,
          docType: payload.docType,
          title: cleanTitle,
          provider: cleanProvider,
          referenceCode: cleanRef,
          city: cleanCity,
          validFrom: cleanValidFrom,
          validUntil: cleanValidUntil,
          seatOrRoom: cleanSeatOrRoom,
          emergencyPhone: cleanEmergencyPhone,
          notes: cleanNotes,
          privacyMasked,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setGlobalNotice(`${cleanTitle} synced to Document Vault.`);
    } catch (err) {
      handleFirestoreError(
        err,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `users/${user.uid}/travel_documents/${docId}`
      );
    }
  };

  const handleDeleteTravelDocument = async (docId: string) => {
    if (!user) return;
    setTravelDocuments((prev) => {
      const next = prev.filter((d) => d.id !== docId);
      writeOfflineDocVault(user.uid, next);
      return next;
    });

    if (!isOnline) {
      setGlobalNotice('Document removed from offline vault.');
      return;
    }

    try {
      await deleteDoc(doc(db, 'users', user.uid, 'travel_documents', docId));
      setGlobalNotice('Document removed from vault.');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `users/${user.uid}/travel_documents/${docId}`
      );
    }
  };

  const handleToggleDocumentMask = async (docRecord: TravelDocumentRecord) => {
    await handleSaveTravelDocument({
      id: docRecord.id,
      docType: docRecord.docType,
      title: docRecord.title,
      provider: docRecord.provider,
      referenceCode: docRecord.referenceCode,
      city: docRecord.city,
      validFrom: docRecord.validFrom,
      validUntil: docRecord.validUntil,
      seatOrRoom: docRecord.seatOrRoom,
      emergencyPhone: docRecord.emergencyPhone,
      notes: docRecord.notes,
      privacyMasked: !docRecord.privacyMasked,
    });
  };

  const handleImportBookingsToVault = async (): Promise<number> => {
    if (!user) return 0;
    const importable = bookings.filter(
      (b) =>
        b.status !== 'cancelled' &&
        (b.category === 'flight' ||
          b.category === 'helicopter' ||
          b.category === 'stay' ||
          b.category === 'travel_pass')
    );

    const existingIds = new Set(travelDocuments.map((d) => d.id));
    const toImport = importable.filter((b) => {
      const safeId = `doc_bk_${b.id}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
      return !existingIds.has(safeId);
    });

    if (toImport.length === 0) return 0;

    const nowMs = Date.now();
    const newRecords: TravelDocumentRecord[] = toImport.map((b) => {
      const safeId = `doc_bk_${b.id}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
      const docType: TravelDocumentType =
        b.category === 'stay'
          ? 'hotel_confirmation'
          : b.category === 'travel_pass'
            ? 'travel_insurance'
            : 'boarding_pass';
      const refCode = `VG-${b.id.slice(-6).toUpperCase()}`;
      return {
        id: safeId,
        userId: user.uid,
        docType,
        title: b.itemTitle.slice(0, 160),
        provider: b.placeName.slice(0, 140),
        referenceCode: refCode,
        city: b.city.slice(0, 80),
        validFrom: (b.checkInDate || new Date().toISOString().slice(0, 10)).slice(0, 32),
        seatOrRoom:
          b.category === 'stay'
            ? `Check-in ${b.checkInDate}`
            : b.category === 'travel_pass'
              ? 'Comprehensive City Pass & Coverage'
              : 'Priority Boarding · Terminal Verified',
        emergencyPhone: b.placePhone.slice(0, 40),
        notes: `Imported from NaviaGlobal booking ($${b.amountUsd.toFixed(2)}) in ${b.city}, ${b.country}`.slice(
          0,
          800
        ),
        privacyMasked: false,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      };
    });

    setTravelDocuments((prev) => {
      const next = [...newRecords, ...prev];
      writeOfflineDocVault(user.uid, next);
      return next;
    });

    if (isOnline) {
      try {
        await Promise.all(
          newRecords.map((rec) =>
            setDoc(doc(db, 'users', user.uid, 'travel_documents', rec.id), {
              id: rec.id,
              userId: rec.userId,
              docType: rec.docType,
              title: rec.title,
              provider: rec.provider,
              referenceCode: rec.referenceCode,
              city: rec.city,
              validFrom: rec.validFrom,
              validUntil: rec.validUntil || '',
              seatOrRoom: rec.seatOrRoom || '',
              emergencyPhone: rec.emergencyPhone || '',
              notes: rec.notes || '',
              privacyMasked: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          )
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/travel_documents`);
      }
    }

    setGlobalNotice(`Imported ${newRecords.length} booking confirmation${newRecords.length > 1 ? 's' : ''} into Document Vault.`);
    return newRecords.length;
  };

  const handleSaveTripChecklist = async (payload: {
    id?: string;
    title: string;
    category: ChecklistCategory;
    city: string;
    isReusable: boolean;
    items: TripChecklistItem[];
    timesReused?: number;
    notes?: string;
  }) => {
    if (!user) return;
    const checklistId = payload.id || makeId('chk');
    const existing = tripChecklists.find((c) => c.id === checklistId);
    const cleanTitle = payload.title.trim().slice(0, 140) || 'Trip Checklist';
    const cleanCity = (payload.city || activeCity.city).trim().slice(0, 80) || activeCity.city;
    const cleanItems: TripChecklistItem[] = payload.items
      .filter((it) => it && it.label.trim().length > 0)
      .slice(0, 50)
      .map((it) => ({
        id: (it.id || makeId('ci')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'ci_item',
        label: it.label.trim().slice(0, 160),
        checked: Boolean(it.checked),
      }));
    if (cleanItems.length === 0) return;

    const cleanTimesReused = Math.min(
      10000,
      Math.max(0, Math.round(payload.timesReused ?? existing?.timesReused ?? 0))
    );
    const cleanNotes = (payload.notes || '').trim().slice(0, 400);
    const nowMs = Date.now();

    const nextRecord: TripChecklistRecord = {
      id: checklistId,
      userId: user.uid,
      title: cleanTitle,
      category: payload.category,
      city: cleanCity,
      isReusable: Boolean(payload.isReusable),
      items: cleanItems,
      timesReused: cleanTimesReused,
      notes: cleanNotes || undefined,
      createdAtMs: existing?.createdAtMs ?? nowMs,
      updatedAtMs: nowMs,
    };

    setTripChecklists((prev) => {
      const next = existing
        ? prev.map((c) => (c.id === checklistId ? nextRecord : c))
        : [nextRecord, ...prev];
      writeOfflineTripChecklists(user.uid, next);
      return next;
    });

    if (!isOnline) {
      return;
    }

    const ref = doc(db, 'users', user.uid, 'trip_checklists', checklistId);
    try {
      if (existing) {
        await updateDoc(ref, {
          title: cleanTitle,
          category: payload.category,
          city: cleanCity,
          isReusable: Boolean(payload.isReusable),
          items: cleanItems,
          timesReused: cleanTimesReused,
          notes: cleanNotes,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id: checklistId,
          userId: user.uid,
          title: cleanTitle,
          category: payload.category,
          city: cleanCity,
          isReusable: Boolean(payload.isReusable),
          items: cleanItems,
          timesReused: cleanTimesReused,
          notes: cleanNotes,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `users/${user.uid}/trip_checklists/${checklistId}`
      );
    }
  };

  const handleDeleteTripChecklist = async (checklistId: string) => {
    if (!user) return;
    setTripChecklists((prev) => {
      const next = prev.filter((c) => c.id !== checklistId);
      writeOfflineTripChecklists(user.uid, next);
      return next;
    });

    if (!isOnline) {
      setGlobalNotice('Checklist removed from offline vault.');
      return;
    }

    try {
      await deleteDoc(doc(db, 'users', user.uid, 'trip_checklists', checklistId));
      setGlobalNotice('Trip checklist deleted.');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `users/${user.uid}/trip_checklists/${checklistId}`
      );
    }
  };

  const handleCreateWifiHotspot = async (payload: {
    cityId: string;
    venueName: string;
    venueType: WifiVenueType;
    ssid: string;
    password: string;
    hasPassword: boolean;
    downloadMbps: number;
    uploadMbps: number;
    pingMs: number;
    notes: string;
  }) => {
    if (!user) return;
    const spotId = makeId('wifi');
    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === payload.cityId) || GLOBAL_CITIES[0];
    const cleanAuthor =
      (profile?.displayName || user.displayName || 'Traveler').trim().slice(0, 120) ||
      'Traveler';
    const record: Record<string, unknown> = {
      id: spotId,
      authorUid: user.uid,
      authorName: cleanAuthor,
      cityId: cityObj.id,
      city: cityObj.city.slice(0, 80),
      venueName: payload.venueName.trim().slice(0, 140) || 'Public Venue',
      venueType: payload.venueType,
      ssid: payload.ssid.trim().slice(0, 100) || 'Guest_WiFi',
      password: payload.password.trim().slice(0, 100),
      hasPassword: Boolean(payload.hasPassword),
      downloadMbps: Math.min(10000, Math.max(0, Number(payload.downloadMbps) || 0)),
      uploadMbps: Math.min(10000, Math.max(0, Number(payload.uploadMbps) || 0)),
      pingMs: Math.min(5000, Math.max(1, Math.round(Number(payload.pingMs) || 20))),
      lat: Number((cityObj.center.lat + ((cityObj.center.lat * 1000) % 7 - 3) * 0.002).toFixed(5)),
      lng: Number((cityObj.center.lng + ((cityObj.center.lng * 1000) % 7 - 3) * 0.002).toFixed(5)),
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const cleanNotes = payload.notes.trim().slice(0, 400);
    if (cleanNotes) {
      record.notes = cleanNotes;
    }
    try {
      await setDoc(doc(db, 'wifi_hotspots', spotId), record);
      setGlobalNotice(`Shared Wi-Fi hotspot "${record.venueName}" in ${cityObj.city}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `wifi_hotspots/${spotId}`);
    }
  };

  const handleDeleteWifiHotspot = async (spotId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'wifi_hotspots', spotId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `wifi_hotspots/${spotId}`);
    }
  };

  const handleLogWifiSpeedReport = async (payload: {
    hotspotId: string;
    cityId: string;
    downloadMbps: number;
    uploadMbps: number;
    pingMs: number;
  }) => {
    if (!user) return;
    const reportId = makeId('wsr');
    const cleanHotspotId =
      payload.hotspotId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || 'direct_test';
    try {
      await setDoc(doc(db, 'wifi_speed_reports', reportId), {
        id: reportId,
        hotspotId: cleanHotspotId,
        authorUid: user.uid,
        cityId: payload.cityId.slice(0, 64),
        downloadMbps: Math.min(10000, Math.max(0, Number(payload.downloadMbps) || 0)),
        uploadMbps: Math.min(10000, Math.max(0, Number(payload.uploadMbps) || 0)),
        pingMs: Math.min(5000, Math.max(1, Math.round(Number(payload.pingMs) || 20))),
        visibility: 'public',
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `wifi_speed_reports/${reportId}`
      );
    }
  };

  const handlePurchaseEsim = async (
    plan: EsimPlanItem
  ): Promise<{ activationCode: string }> => {
    if (!user || !profile) {
      throw new UserActionError('Sign in required to purchase an eSIM data pack.');
    }
    if (profile.walletBalanceUsd < plan.priceUsd) {
      throw new UserActionError(
        `Insufficient wallet balance ($${profile.walletBalanceUsd.toFixed(2)}). Top up in Wallet first.`
      );
    }

    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === plan.cityId) || GLOBAL_CITIES[0];

    checkDailySpendLimit(plan.priceUsd);
    const confirmed = await requestPaymentPinConfirmation({
      title: `eSIM · ${plan.carrier} (${plan.dataLabel})`,
      amountUsd: plan.priceUsd,
      subtitle: `${cityObj.city} · ${plan.validityDays}d ${plan.networkSpeed}`,
      fundingSourceLabel: 'Spending Wallet Balance',
    });
    if (!confirmed) {
      throw new UserActionError(
        'eSIM purchase cancelled — 4-digit Payment PIN not entered.'
      );
    }

    const txId = makeId('tx');
    const commId = makeId('cm');
    const activationCode = `ESIM-${cityObj.id.slice(0, 3).toUpperCase()}-${generateSecureToken(6)}`;
    const commissionUsd = Number(Math.max(0.25, plan.priceUsd * 0.12).toFixed(2));

    setTxInFlightLabel(`Activating eSIM for ${cityObj.city}...`);
    try {
      const esimPoints = Math.max(25, Math.round(plan.priceUsd * 5));
      const nextWallet = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveData = userSnap.exists() ? userSnap.data() : {};
        const liveWallet = Number(
          liveData?.walletBalanceUsd ?? profile.walletBalanceUsd ?? 0
        );
        const livePoints = Number(
          liveData?.rewardsPoints ?? profile.rewardsPoints ?? 250
        );
        if (liveWallet < plan.priceUsd) {
          throw new UserActionError(
            `Insufficient wallet balance ($${liveWallet.toFixed(2)}). Top up in Wallet first.`
          );
        }
        const computedWallet = Number(
          Math.max(0, liveWallet - plan.priceUsd).toFixed(2)
        );
        tx.update(userRef, {
          walletBalanceUsd: computedWallet,
          rewardsPoints: Math.min(10000000, livePoints + esimPoints),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'addon_purchase',
          merchantOrPlace: `${plan.carrier} · ${plan.dataLabel}`.slice(0, 160),
          city: cityObj.city.slice(0, 80),
          amountUsd: plan.priceUsd,
          direction: 'debit',
          reference: activationCode.slice(0, 64),
          notes: `Instant eSIM (${plan.validityDays}d ${plan.networkSpeed}) · ${plan.regionLabel}`.slice(
            0,
            240
          ),
          createdAt: serverTimestamp(),
        });
        tx.set(doc(db, 'admin_commissions', commId), {
          id: commId,
          sourceType: 'addon_purchase',
          sourceSite: `Field Kit eSIM · ${cityObj.city}`.slice(0, 120),
          bookingTitle: `${plan.carrier} ${plan.dataLabel}`.slice(0, 160),
          payerUid: user.uid,
          grossAmountUsd: plan.priceUsd,
          commissionUsd,
          status: 'credited',
          createdAt: serverTimestamp(),
        });
        return computedWallet;
      });

      emitLiveBalanceUpdate(
        -plan.priceUsd,
        0,
        `eSIM · ${cityObj.city}`,
        nextWallet,
        undefined
      );

      if (commissionUsd > 0) {
        void user
          .getIdToken()
          .then((idTok) =>
            fetch('/api/revenue-events/ingest', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idTok}`,
              },
              body: JSON.stringify({
                source: 'booking_commission' as OwnerRevenueSourceKey,
                status: 'confirmed',
                paymentMethod: 'wallet',
                originalCurrency: 'USD',
                originalAmount: commissionUsd,
                country: cityObj.country,
                city: cityObj.city,
                partnerName: 'NaviaGlobal eSIM & Connectivity Hub',
                memberName: profile.displayName || user.displayName || 'Traveler',
                referenceCode: activationCode,
                description: `eSIM Data Pack (${plan.carrier} · ${plan.dataLabel})`,
                payoutDue: false,
              }),
            })
          )
          .catch(() => {});
      }

      setGlobalNotice(
        `eSIM activated (${activationCode}) for ${cityObj.city} · +${esimPoints} Navia Points earned!`
      );
      return { activationCode };
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/transactions/${txId}`);
      throw err;
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleCreateCrowdAlert = async (payload: {
    cityId: string;
    category: CrowdAlertCategory;
    severity: CrowdAlertSeverity;
    placeName: string;
    headline: string;
    details: string;
  }) => {
    if (!user) return;
    const alertId = makeId('alrt');
    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === payload.cityId) || GLOBAL_CITIES[0];
    const cleanAuthor =
      (profile?.displayName || user.displayName || 'Traveler').trim().slice(0, 120) ||
      'Traveler';
    try {
      await setDoc(doc(db, 'crowd_alerts', alertId), {
        id: alertId,
        authorUid: user.uid,
        authorName: cleanAuthor,
        cityId: cityObj.id,
        city: cityObj.city.slice(0, 80),
        category: payload.category,
        severity: payload.severity,
        placeName: payload.placeName.trim().slice(0, 140) || cityObj.city,
        headline: payload.headline.trim().slice(0, 160),
        details: payload.details.trim().slice(0, 600) || payload.headline.trim().slice(0, 600),
        visibility: 'public',
        createdAt: serverTimestamp(),
      });
      setGlobalNotice(`Published live alert for ${cityObj.city}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `crowd_alerts/${alertId}`);
    }
  };

  const handleDeleteCrowdAlert = async (alertId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'crowd_alerts', alertId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `crowd_alerts/${alertId}`);
    }
  };

  const handleCreateSplitGroup = async (payload: {
    title: string;
    cityId: string;
    baseCurrency: string;
    memberNames: string[];
  }): Promise<string | null> => {
    if (!user) return null;
    const groupId = makeId('grp');
    const cleanMembers = Array.from(
      new Set(
        payload.memberNames
          .map((m) => m.trim().slice(0, 60))
          .filter(Boolean)
      )
    ).slice(0, 12);
    if (cleanMembers.length === 0) cleanMembers.push('You');
    const cleanTitle = payload.title.trim().slice(0, 120) || 'Trip Group';
    const cleanCurrency = payload.baseCurrency.trim().toUpperCase().slice(0, 8) || 'USD';
    const nowMs = Date.now();
    const record: SplitGroupRecord = {
      id: groupId,
      userId: user.uid,
      title: cleanTitle,
      cityId: payload.cityId.slice(0, 64),
      baseCurrency: cleanCurrency,
      memberNames: cleanMembers,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
    setSplitGroups((prev) => {
      const next = [record, ...prev];
      writeOfflineSplitGroups(user.uid, next);
      return next;
    });
    if (!isOnline) return groupId;
    try {
      await setDoc(doc(db, 'users', user.uid, 'split_groups', groupId), {
        id: groupId,
        userId: user.uid,
        title: cleanTitle,
        cityId: record.cityId,
        baseCurrency: cleanCurrency,
        memberNames: cleanMembers,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return groupId;
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `users/${user.uid}/split_groups/${groupId}`
      );
      return groupId;
    }
  };

  const handleUpdateSplitGroupMembers = async (
    groupId: string,
    memberNames: string[]
  ) => {
    if (!user) return;
    const cleanMembers = Array.from(
      new Set(memberNames.map((m) => m.trim().slice(0, 60)).filter(Boolean))
    ).slice(0, 12);
    if (cleanMembers.length === 0) return;

    setSplitGroups((prev) => {
      const next = prev.map((g) =>
        g.id === groupId
          ? { ...g, memberNames: cleanMembers, updatedAtMs: Date.now() }
          : g
      );
      writeOfflineSplitGroups(user.uid, next);
      return next;
    });
    if (!isOnline) return;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'split_groups', groupId), {
        memberNames: cleanMembers,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${user.uid}/split_groups/${groupId}`
      );
    }
  };

  const handleDeleteSplitGroup = async (groupId: string) => {
    if (!user) return;
    const linkedExpenses = splitExpenses.filter((e) => e.groupId === groupId);
    setSplitGroups((prev) => {
      const next = prev.filter((g) => g.id !== groupId);
      writeOfflineSplitGroups(user.uid, next);
      return next;
    });
    setSplitExpenses((prev) => {
      const next = prev.filter((e) => e.groupId !== groupId);
      writeOfflineSplitExpenses(user.uid, next);
      return next;
    });
    if (!isOnline) return;
    try {
      await Promise.all(
        linkedExpenses.map((e) =>
          deleteDoc(doc(db, 'users', user.uid, 'split_expenses', e.id))
        )
      );
      await deleteDoc(doc(db, 'users', user.uid, 'split_groups', groupId));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `users/${user.uid}/split_groups/${groupId}`
      );
    }
  };

  const handleCreateSplitExpense = async (payload: {
    groupId: string;
    title: string;
    category: SplitExpenseRecord['category'];
    payerName: string;
    amount: number;
    currency: string;
    usdEquivalent: number;
    participantNames: string[];
  }) => {
    if (!user) return;
    const expenseId = makeId('exp');
    const cleanTitle = payload.title.trim().slice(0, 140) || 'Shared Expense';
    const cleanPayer = payload.payerName.trim().slice(0, 60) || 'Traveler';
    const cleanParticipants = Array.from(
      new Set(payload.participantNames.map((p) => p.trim().slice(0, 60)).filter(Boolean))
    ).slice(0, 12);
    if (cleanParticipants.length === 0) cleanParticipants.push(cleanPayer);
    const cleanAmount = Math.min(10000000, Math.max(0.01, Number(payload.amount) || 0.01));
    const cleanUsd = Math.min(
      1000000,
      Math.max(0.01, Number(payload.usdEquivalent) || 0.01)
    );
    const cleanCurrency = payload.currency.trim().toUpperCase().slice(0, 8) || 'USD';

    const localRec: SplitExpenseRecord = {
      id: expenseId,
      userId: user.uid,
      groupId: payload.groupId,
      title: cleanTitle,
      category: payload.category,
      payerName: cleanPayer,
      amount: cleanAmount,
      currency: cleanCurrency,
      usdEquivalent: cleanUsd,
      participantNames: cleanParticipants,
      settled: false,
      createdAtMs: Date.now(),
    };
    setSplitExpenses((prev) => {
      const next = [localRec, ...prev];
      writeOfflineSplitExpenses(user.uid, next);
      return next;
    });
    if (!isOnline) return;
    try {
      await setDoc(doc(db, 'users', user.uid, 'split_expenses', expenseId), {
        id: expenseId,
        userId: user.uid,
        groupId: payload.groupId,
        title: cleanTitle,
        category: payload.category,
        payerName: cleanPayer,
        amount: cleanAmount,
        currency: cleanCurrency,
        usdEquivalent: cleanUsd,
        participantNames: cleanParticipants,
        settled: false,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `users/${user.uid}/split_expenses/${expenseId}`
      );
    }
  };

  const handleToggleSplitExpenseSettled = async (
    expenseId: string,
    nextSettled: boolean
  ) => {
    if (!user) return;
    setSplitExpenses((prev) => {
      const next = prev.map((e) =>
        e.id === expenseId ? { ...e, settled: nextSettled } : e
      );
      writeOfflineSplitExpenses(user.uid, next);
      return next;
    });
    if (!isOnline) return;
    try {
      await updateDoc(doc(db, 'users', user.uid, 'split_expenses', expenseId), {
        settled: nextSettled,
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${user.uid}/split_expenses/${expenseId}`
      );
    }
  };

  const handleDeleteSplitExpense = async (expenseId: string) => {
    if (!user) return;
    setSplitExpenses((prev) => {
      const next = prev.filter((e) => e.id !== expenseId);
      writeOfflineSplitExpenses(user.uid, next);
      return next;
    });
    if (!isOnline) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'split_expenses', expenseId));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `users/${user.uid}/split_expenses/${expenseId}`
      );
    }
  };

  const handleCreateJournalEntry = async (payload: {
    id?: string;
    cityId: string;
    title: string;
    entryDate: string;
    sourceType: TravelJournalEntryRecord['sourceType'];
    placeName: string;
    caption: string;
    highlights: string;
    photoPresetKey: string;
    rating: number;
  }): Promise<string | null> => {
    if (!user) return null;
    const entryId = (payload.id || makeId('jrn'))
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 120);
    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === payload.cityId) || GLOBAL_CITIES[0];
    try {
      await setDoc(doc(db, 'users', user.uid, 'journal_entries', entryId), {
        id: entryId,
        userId: user.uid,
        cityId: cityObj.id,
        city: cityObj.city.slice(0, 80),
        country: cityObj.country.slice(0, 80),
        title: payload.title.trim().slice(0, 140) || `${cityObj.city} Memory`,
        entryDate: (payload.entryDate || new Date().toISOString().slice(0, 10)).slice(
          0,
          32
        ),
        sourceType: payload.sourceType,
        placeName: payload.placeName.trim().slice(0, 140) || cityObj.city,
        caption: payload.caption.trim().slice(0, 800) || 'Memorable stop on the journey.',
        highlights: payload.highlights.trim().slice(0, 300),
        photoPresetKey: (payload.photoPresetKey || 'horizon').slice(0, 64),
        rating: Math.min(5, Math.max(1, Math.round(Number(payload.rating) || 5))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return entryId;
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `users/${user.uid}/journal_entries/${entryId}`
      );
      return null;
    }
  };

  const handleDeleteJournalEntry = async (entryId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'users', user.uid, 'journal_entries', entryId));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `users/${user.uid}/journal_entries/${entryId}`
      );
    }
  };

  const handleEarnPassportStamp = async (payload: {
    cityId: string;
    catalogId: string;
    stampType: PassportStampType;
    title: string;
    badgeName: string;
    discountCode?: string;
  }) => {
    if (!user) return;
    const stampId = payload.catalogId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    if (!stampId) return;

    const alreadyEarned = passportStamps.some(
      (s) => s.id === stampId || s.catalogId === payload.catalogId
    );
    if (alreadyEarned) return;

    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === payload.cityId) || GLOBAL_CITIES[0];
    const earnedAtIso = new Date().toISOString().slice(0, 10);
    const trimmedDiscount = payload.discountCode?.trim().slice(0, 40);

    const optimistic: PassportStampRecord = {
      id: stampId,
      userId: user.uid,
      cityId: cityObj.id,
      city: cityObj.city.slice(0, 80),
      country: cityObj.country.slice(0, 80),
      catalogId: stampId,
      stampType: payload.stampType,
      title: payload.title.trim().slice(0, 140) || cityObj.city,
      badgeName: payload.badgeName.trim().slice(0, 80) || 'Traveler Stamp',
      ...(trimmedDiscount ? { discountCode: trimmedDiscount } : {}),
      earnedAtIso,
      createdAtMs: Date.now(),
    };

    const nextList = [optimistic, ...passportStamps];
    setPassportStamps(nextList);
    writeOfflinePassportStamps(user.uid, nextList);

    if (!isOnline) {
      setGlobalNotice(`Stamp "${optimistic.title}" saved offline — syncs automatically.`);
      return;
    }

    try {
      await setDoc(doc(db, 'users', user.uid, 'passport_stamps', stampId), {
        id: stampId,
        userId: user.uid,
        cityId: optimistic.cityId,
        city: optimistic.city,
        country: optimistic.country,
        catalogId: optimistic.catalogId,
        stampType: optimistic.stampType,
        title: optimistic.title,
        badgeName: optimistic.badgeName,
        ...(trimmedDiscount ? { discountCode: trimmedDiscount } : {}),
        earnedAtIso: optimistic.earnedAtIso,
        createdAt: serverTimestamp(),
      });
      if (profile) {
        await updateDoc(doc(db, 'users', user.uid), {
          rewardsPoints: Math.min(10000000, (profile.rewardsPoints ?? 250) + 30),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `users/${user.uid}/passport_stamps/${stampId}`
      );
    }
  };

  const handleSaveQuestProgress = async (payload: {
    cityId: string;
    questId: string;
    questType: ScavengerQuestType;
    title: string;
    completed: boolean;
    answerGiven?: string;
    photoNote?: string;
    pointsEarned: number;
  }) => {
    if (!user) return;
    const docId = payload.questId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
    if (!docId) return;

    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === payload.cityId) || GLOBAL_CITIES[0];
    const answerGiven = payload.answerGiven?.trim().slice(0, 160);
    const photoNote = payload.photoNote?.trim().slice(0, 240);
    const pointsEarned = Math.min(
      10000,
      Math.max(0, Math.round(Number(payload.pointsEarned) || 0))
    );
    const existing = questProgress.find((q) => q.id === docId || q.questId === docId);
    const now = Date.now();

    const optimistic: QuestProgressRecord = {
      id: docId,
      userId: user.uid,
      cityId: cityObj.id,
      questId: docId,
      questType: payload.questType,
      title: payload.title.trim().slice(0, 140) || cityObj.city,
      completed: Boolean(payload.completed),
      ...(answerGiven !== undefined ? { answerGiven } : {}),
      ...(photoNote !== undefined ? { photoNote } : {}),
      pointsEarned,
      createdAtMs: existing?.createdAtMs ?? now,
      updatedAtMs: now,
    };

    const nextList = [
      optimistic,
      ...questProgress.filter((q) => q.id !== docId && q.questId !== docId),
    ];
    setQuestProgress(nextList);
    writeOfflineQuestProgress(user.uid, nextList);

    if (!isOnline) {
      setGlobalNotice(`Quest "${optimistic.title}" cached offline.`);
      return;
    }

    const questRef = doc(db, 'users', user.uid, 'quest_progress', docId);
    try {
      const existingSnap = await getDoc(questRef);
      if (existingSnap.exists()) {
        await updateDoc(questRef, {
          completed: optimistic.completed,
          ...(answerGiven !== undefined ? { answerGiven } : {}),
          ...(photoNote !== undefined ? { photoNote } : {}),
          pointsEarned: optimistic.pointsEarned,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(questRef, {
          id: docId,
          userId: user.uid,
          cityId: optimistic.cityId,
          questId: docId,
          questType: optimistic.questType,
          title: optimistic.title,
          completed: optimistic.completed,
          ...(answerGiven !== undefined ? { answerGiven } : {}),
          ...(photoNote !== undefined ? { photoNote } : {}),
          pointsEarned: optimistic.pointsEarned,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        existing ? OperationType.UPDATE : OperationType.CREATE,
        `users/${user.uid}/quest_progress/${docId}`
      );
    }
  };

  const handleCreateLocalEvent = async (payload: {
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
  }) => {
    if (!user) return;
    const eventId = makeId('evt');
    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === payload.cityId) || GLOBAL_CITIES[0];
    const cleanAuthor =
      (profile?.displayName || user.displayName || 'Traveler').trim().slice(0, 120) ||
      'Traveler';
    try {
      await setDoc(doc(db, 'local_events', eventId), {
        id: eventId,
        authorUid: user.uid,
        authorName: cleanAuthor,
        cityId: cityObj.id,
        city: cityObj.city.slice(0, 80),
        country: cityObj.country.slice(0, 80),
        eventType: payload.eventType,
        title: payload.title.trim().slice(0, 140),
        description: payload.description.trim().slice(0, 800),
        meetingSpot: payload.meetingSpot.trim().slice(0, 160),
        dateLabel: (payload.dateLabel || 'Today').trim().slice(0, 40),
        timeLabel: (payload.timeLabel || '18:00').trim().slice(0, 40),
        maxAttendees: Math.min(500, Math.max(2, Math.round(Number(payload.maxAttendees) || 20))),
        isFree: Boolean(payload.isFree),
        soloSafeVerified: Boolean(payload.soloSafeVerified),
        visibility: 'public',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setGlobalNotice(`Posted event "${payload.title.trim()}" in ${cityObj.city}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `local_events/${eventId}`);
    }
  };

  const handleDeleteLocalEvent = async (eventId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'local_events', eventId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `local_events/${eventId}`);
    }
  };

  const handleToggleLocalEventRsvp = async (
    event: LocalEventRecord,
    currentlyGoing: boolean
  ) => {
    if (!user) return;
    const rsvpRef = doc(db, 'local_events', event.id, 'rsvps', user.uid);
    const cleanName =
      (profile?.displayName || user.displayName || 'Traveler').trim().slice(0, 120) ||
      'Traveler';
    try {
      if (currentlyGoing) {
        await deleteDoc(rsvpRef);
      } else {
        await setDoc(rsvpRef, {
          uid: user.uid,
          eventId: event.id,
          displayName: cleanName,
          visibility: 'public',
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        currentlyGoing ? OperationType.DELETE : OperationType.CREATE,
        `local_events/${event.id}/rsvps/${user.uid}`
      );
    }
  };

  const handleCreateBusiness = async (payload: {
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
  }): Promise<string | null> => {
    if (!user) return null;
    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === payload.cityId) || GLOBAL_CITIES[0];
    const bizId = makeId('biz');
    const cleanCompany = payload.companyName.trim().slice(0, 140);
    const cleanTagline = payload.tagline.trim().slice(0, 180);
    const cleanDescription = payload.description.trim().slice(0, 1000);
    const rawEmail = (payload.contactEmail || user.email || 'partner@naviaglobal.app').trim();
    const cleanEmail = (rawEmail.length >= 3 ? rawEmail : 'partner@naviaglobal.app').slice(0, 200);
    const rawPhone = (payload.contactPhone || '+1 800 555 0199').trim();
    const cleanPhone = (rawPhone.length >= 3 ? rawPhone : '+1 800 555 0199').slice(0, 40);
    const cleanOwnerName = (
      profile?.displayName ||
      user.displayName ||
      'Business Owner'
    )
      .trim()
      .slice(0, 120) || 'Business Owner';

    if (!cleanCompany || !cleanTagline || !cleanDescription) return null;

    const record: Record<string, unknown> = {
      id: bizId,
      ownerUid: user.uid,
      ownerName: cleanOwnerName,
      companyName: cleanCompany,
      category: payload.category,
      cityId: cityObj.id.slice(0, 64),
      city: cityObj.city.slice(0, 80),
      country: cityObj.country.slice(0, 80),
      tagline: cleanTagline,
      description: cleanDescription,
      contactEmail: cleanEmail,
      contactPhone: cleanPhone,
      coverImageKey: payload.coverImageKey,
      visibility: 'public',
      verificationStatus: 'pending',
      termsAccepted: Boolean(payload.termsAccepted ?? true),
      termsAcceptedAtMs: Date.now(),
      payoutStatus: 'pending',
      availabilityOpen: payload.availabilityOpen !== false,
      communityTourismBadge: Boolean(payload.communityTourismBadge),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const cleanGiveback = (payload.communityGivebackNote || '').trim().slice(0, 240);
    if (cleanGiveback) {
      record.communityGivebackNote = cleanGiveback;
    }
    if (typeof payload.listingPriceUsd === 'number' && payload.listingPriceUsd > 0) {
      record.listingPriceUsd = Number(payload.listingPriceUsd.toFixed(2));
    }
    const cleanWeb = (payload.websiteUrl || '').trim().slice(0, 300);
    if (cleanWeb) {
      record.websiteUrl = cleanWeb;
    }

    try {
      await setDoc(doc(db, 'business_profiles', bizId), record);
      setGlobalNotice(
        `${cleanCompany} registered (Pending Admin Verification). Once approved, travelers can book directly.`
      );
      return bizId;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `business_profiles/${bizId}`);
      return null;
    }
  };

  const handleUpdateBusiness = async (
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
  ) => {
    if (!user) return;
    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === payload.cityId) || GLOBAL_CITIES[0];
    const cleanCompany = payload.companyName.trim().slice(0, 140);
    const cleanTagline = payload.tagline.trim().slice(0, 180);
    const cleanDescription = payload.description.trim().slice(0, 1000);
    const rawEmail = (payload.contactEmail || user.email || 'partner@naviaglobal.app').trim();
    const cleanEmail = (rawEmail.length >= 3 ? rawEmail : 'partner@naviaglobal.app').slice(0, 200);
    const rawPhone = (payload.contactPhone || '+1 800 555 0199').trim();
    const cleanPhone = (rawPhone.length >= 3 ? rawPhone : '+1 800 555 0199').slice(0, 40);
    const cleanOwnerName = (
      profile?.displayName ||
      user.displayName ||
      'Business Owner'
    )
      .trim()
      .slice(0, 120) || 'Business Owner';

    if (!cleanCompany || !cleanTagline || !cleanDescription) return;

    try {
      await updateDoc(doc(db, 'business_profiles', businessId), {
        companyName: cleanCompany,
        category: payload.category,
        cityId: cityObj.id.slice(0, 64),
        city: cityObj.city.slice(0, 80),
        country: cityObj.country.slice(0, 80),
        tagline: cleanTagline,
        description: cleanDescription,
        contactEmail: cleanEmail,
        contactPhone: cleanPhone,
        websiteUrl: (payload.websiteUrl || '').trim().slice(0, 300),
        coverImageKey: payload.coverImageKey,
        ownerName: cleanOwnerName,
        communityTourismBadge: Boolean(payload.communityTourismBadge),
        communityGivebackNote: (payload.communityGivebackNote || '').trim().slice(0, 240),
        updatedAt: serverTimestamp(),
      });
      setGlobalNotice(`${cleanCompany} profile updated.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `business_profiles/${businessId}`);
    }
  };

  const handleDeleteBusiness = async (businessId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'business_profiles', businessId));
      setGlobalNotice('Business profile removed.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `business_profiles/${businessId}`);
    }
  };

  const handleCreateBusinessPost = async (payload: {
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
  }) => {
    if (!user || !profile) return;
    const postId = makeId('bp');
    const cleanTitle = payload.title.trim().slice(0, 140);
    const cleanBody = payload.body.trim().slice(0, 1200);
    const cleanCta = (payload.ctaLabel.trim() || 'Inquire Now').slice(0, 60);
    if (!cleanTitle || !cleanBody) return;

    const record: Record<string, unknown> = {
      id: postId,
      businessId: payload.business.id,
      ownerUid: user.uid,
      companyName: payload.business.companyName.slice(0, 140),
      category: payload.business.category,
      cityId: payload.business.cityId.slice(0, 64),
      city: payload.business.city.slice(0, 80),
      country: payload.business.country.slice(0, 80),
      postKind: payload.postKind,
      title: cleanTitle,
      body: cleanBody,
      ctaLabel: cleanCta,
      imageKey: payload.imageKey,
      adStatus: 'active',
      sponsoredTier: payload.sponsoredTier,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const cleanPromo = (payload.promoCode || '').trim().slice(0, 40);
    if (cleanPromo) {
      record.promoCode = cleanPromo;
    }
    if (
      typeof payload.offerPriceUsd === 'number' &&
      Number.isFinite(payload.offerPriceUsd) &&
      payload.offerPriceUsd >= 0 &&
      payload.offerPriceUsd <= 500000
    ) {
      record.offerPriceUsd = Number(payload.offerPriceUsd.toFixed(2));
    }

    const boostFeeUsd = 29;
    if (payload.sponsoredTier === 'featured' && payload.paymentMethod) {
      if (
        payload.paymentMethod === 'wallet' &&
        profile.walletBalanceUsd < boostFeeUsd
      ) {
        throw new UserActionError(
          `Insufficient Spending Wallet balance ($${profile.walletBalanceUsd.toFixed(2)} available).`
        );
      }
      const confirmed = await requestPaymentPinConfirmation({
        title: `Featured Ad Boost · ${payload.business.companyName}`,
        amountUsd: boostFeeUsd,
        subtitle: cleanTitle,
        fundingSourceLabel:
          payload.paymentMethod === 'wallet'
            ? 'Spending Wallet Balance'
            : payload.paymentMethod.toUpperCase(),
      });
      if (!confirmed) {
        throw new UserActionError(
          'Ad boost cancelled — 4-digit Payment PIN not entered.'
        );
      }
    }

    try {
      if (payload.sponsoredTier === 'featured' && payload.paymentMethod) {
        const txId = makeId('tx');
        const commId = makeId('cm');
        const receipt = (
          payload.receiptCode || `AD-${Date.now().toString().slice(-6)}`
        ).slice(0, 64);

        const txRes = await runTransaction(db, async (tx) => {
          const userRef = doc(db, 'users', user.uid);
          const userSnap = await tx.get(userRef);
          const liveWallet = Number(
            (userSnap.exists() ? userSnap.data()?.walletBalanceUsd : undefined) ??
              profile.walletBalanceUsd ??
              0
          );

          if (payload.paymentMethod === 'wallet' && liveWallet < boostFeeUsd) {
            throw new UserActionError(
              `Insufficient Spending Wallet balance ($${liveWallet.toFixed(2)} available).`
            );
          }

          const computedWallet = Number(
            Math.max(0, liveWallet - boostFeeUsd).toFixed(2)
          );
          if (payload.paymentMethod === 'wallet') {
            tx.update(userRef, {
              walletBalanceUsd: computedWallet,
              updatedAt: serverTimestamp(),
            });
          }
          tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
            id: txId,
            userId: user.uid,
            type: 'addon_purchase',
            merchantOrPlace: `Featured Ad Boost · ${payload.business.companyName}`.slice(
              0,
              160
            ),
            city: payload.business.city.slice(0, 80),
            amountUsd: boostFeeUsd,
            direction: 'debit',
            reference: receipt,
            notes: `${cleanTitle} · ${payload.paymentSummary || payload.paymentMethod}`.slice(
              0,
              240
            ),
            createdAt: serverTimestamp(),
          });
          tx.set(doc(db, 'admin_commissions', commId), {
            id: commId,
            sourceType: 'addon_purchase',
            sourceSite: 'NaviaGlobal Business Ads',
            bookingTitle: `Featured Ad · ${cleanTitle}`.slice(0, 160),
            payerUid: user.uid,
            grossAmountUsd: boostFeeUsd,
            commissionUsd: boostFeeUsd,
            status: 'credited',
            createdAt: serverTimestamp(),
          });
          tx.set(doc(db, 'business_posts', postId), record);

          return { computedWallet, changed: payload.paymentMethod === 'wallet' };
        });

        if (txRes.changed) {
          emitLiveBalanceUpdate(
            -boostFeeUsd,
            0,
            `Featured Ad · ${payload.business.companyName}`,
            txRes.computedWallet,
            undefined
          );
        }
      } else {
        await setDoc(doc(db, 'business_posts', postId), record);
      }

      if (payload.sponsoredTier === 'featured' && payload.paymentMethod) {
        void user
          .getIdToken()
          .then((idTok) =>
            fetch('/api/revenue-events/ingest', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idTok}`,
              },
              body: JSON.stringify({
                source: 'featured_listing' as OwnerRevenueSourceKey,
                status: 'confirmed',
                paymentMethod: mapPaymentMethodToOwnerChannel(payload.paymentMethod),
                originalCurrency: 'USD',
                originalAmount: boostFeeUsd,
                country: payload.business.country || activeCity.country,
                city: payload.business.city || activeCity.city,
                partnerName: payload.business.companyName,
                memberName: payload.business.companyName,
                referenceCode: payload.receiptCode || `AD-${Date.now().toString().slice(-6)}`,
                description: `Featured Ad Boost · ${cleanTitle}`,
              }),
            })
          )
          .catch(() => {});
      }

      setGlobalNotice(
        payload.sponsoredTier === 'featured'
          ? `Featured Ad "${cleanTitle}" is now live and pinned to travelers!`
          : `"${cleanTitle}" published to the Business Ad Feed.`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.CREATE, `business_posts/${postId}`);
    }
  };

  const handleToggleBusinessPostStatus = async (
    postId: string,
    nextStatus: BusinessAdStatus
  ) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'business_posts', postId), {
        adStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `business_posts/${postId}`);
    }
  };

  const handleDeleteBusinessPost = async (postId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'business_posts', postId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `business_posts/${postId}`);
    }
  };

  const handleCreateBusinessComment = async (payload: {
    post: BusinessPostRecord;
    body: string;
    rating?: number;
    verifiedBookingId?: string;
    reviewPhotoDataUrl?: string;
  }) => {
    if (!user) return;
    const cleanBody = payload.body.trim().slice(0, 800);
    if (!cleanBody) return;
    const commentId = makeId('cmt');
    const isBusinessOwner = payload.post.ownerUid === user.uid;
    const cleanName = (
      profile?.displayName ||
      user.displayName ||
      (isBusinessOwner ? payload.post.companyName : 'Traveler')
    )
      .trim()
      .slice(0, 120) || 'Traveler';

    const record: Record<string, unknown> = {
      id: commentId,
      postId: payload.post.id,
      businessId: payload.post.businessId,
      ownerUid: payload.post.ownerUid,
      authorUid: user.uid,
      authorName: cleanName,
      authorRole: isBusinessOwner ? 'owner' : 'traveler',
      body: cleanBody,
      visibility: 'public',
      createdAt: serverTimestamp(),
    };
    const photo = (profile?.photoURL || user.photoURL || '').trim().slice(0, 500);
    if (photo) record.authorPhotoURL = photo;
    if (
      !isBusinessOwner &&
      typeof payload.rating === 'number' &&
      Number.isFinite(payload.rating)
    ) {
      const clamped = Math.min(5, Math.max(1, Math.round(payload.rating)));
      record.rating = clamped;
    }
    const cleanVerifiedId = (payload.verifiedBookingId || '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 128);
    if (!isBusinessOwner && cleanVerifiedId) {
      record.verifiedBookingId = cleanVerifiedId;
    }
    const cleanPhotoDataUrl = (payload.reviewPhotoDataUrl || '').trim();
    if (
      !isBusinessOwner &&
      cleanPhotoDataUrl.startsWith('data:image/') &&
      cleanPhotoDataUrl.length <= 145000
    ) {
      record.reviewPhotoDataUrl = cleanPhotoDataUrl;
    }

    try {
      await setDoc(
        doc(db, 'business_posts', payload.post.id, 'comments', commentId),
        record
      );
      if (!isBusinessOwner && record.rating !== undefined && profile) {
        await updateDoc(doc(db, 'users', user.uid), {
          rewardsPoints: Math.min(10000000, (profile.rewardsPoints ?? 250) + 50),
          updatedAt: serverTimestamp(),
        });
        setGlobalNotice('Verified review published! +50 Rewards Points added.');
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `business_posts/${payload.post.id}/comments/${commentId}`
      );
    }
  };

  const handleCreateWildlifeSighting = async (payload: {
    cityId: string;
    species: string;
    locationZone: string;
    countObserved: number;
    authorRole: 'ranger' | 'guide' | 'traveler';
    notes: string;
    safetyTip: string;
  }) => {
    if (!user) return;
    const sightingId = makeId('wld');
    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === payload.cityId) || GLOBAL_CITIES[0];
    const cleanAuthor =
      (profile?.displayName || user.displayName || 'Field Reporter')
        .trim()
        .slice(0, 120) || 'Field Reporter';

    try {
      await setDoc(doc(db, 'wildlife_sightings', sightingId), {
        id: sightingId,
        authorUid: user.uid,
        authorName: cleanAuthor,
        authorRole: payload.authorRole,
        cityId: cityObj.id.slice(0, 64),
        city: cityObj.city.slice(0, 80),
        species: payload.species.trim().slice(0, 120),
        locationZone: payload.locationZone.trim().slice(0, 140),
        countObserved: Math.min(500, Math.max(1, Math.round(payload.countObserved || 1))),
        notes: payload.notes.trim().slice(0, 400),
        safetyTip: payload.safetyTip.trim().slice(0, 240),
        observedAtLabel: 'Just now',
        lat: cityObj.center.lat,
        lng: cityObj.center.lng,
        visibility: 'public',
        createdAt: serverTimestamp(),
      });
      setGlobalNotice(`Wildlife sighting "${payload.species}" published for ${cityObj.city}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `wildlife_sightings/${sightingId}`);
    }
  };

  const handleDeleteWildlifeSighting = async (sightingId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'wildlife_sightings', sightingId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `wildlife_sightings/${sightingId}`);
    }
  };

  const handlePurchaseCoveredItem = async (payload: CoveredPurchasePayload) => {
    if (!user || !profile) {
      throw new UserActionError('Sign in required to complete checkout.');
    }
    if (
      payload.finalPaidUsd > 0 &&
      payload.paymentMethod === 'wallet' &&
      profile.walletBalanceUsd < payload.finalPaidUsd
    ) {
      throw new UserActionError(
        `Insufficient wallet balance ($${profile.walletBalanceUsd.toFixed(2)}). Top up or choose another method.`
      );
    }

    if (payload.finalPaidUsd > 0) {
      checkDailySpendLimit(payload.finalPaidUsd);
      const confirmed = await requestPaymentPinConfirmation({
        title: payload.title,
        amountUsd: payload.finalPaidUsd,
        subtitle: `${payload.merchantOrPartner} · ${payload.city}`,
        fundingSourceLabel:
          payload.paymentMethod === 'wallet'
            ? 'Spending Wallet Balance'
            : payload.paymentMethod.toUpperCase(),
      });
      if (!confirmed) {
        throw new UserActionError(
          'Checkout cancelled — 4-digit Payment PIN not entered.'
        );
      }
    }

    const txId = makeId('tx');
    const docId = makeId('tdoc');
    const bookingId = makeId('bk');
    const earnedPoints =
      payload.finalPaidUsd > 0 ? Math.max(15, Math.round(payload.finalPaidUsd)) : 0;

    setTxInFlightLabel(`Completing ${payload.title.slice(0, 26)}...`);
    try {
      const txRes = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveData = userSnap.exists() ? userSnap.data() : {};
        const liveWallet = Number(
          liveData?.walletBalanceUsd ?? profile.walletBalanceUsd ?? 0
        );
        const livePoints = Number(
          liveData?.rewardsPoints ?? profile.rewardsPoints ?? 250
        );

        if (
          payload.finalPaidUsd > 0 &&
          payload.paymentMethod === 'wallet' &&
          liveWallet < payload.finalPaidUsd
        ) {
          throw new UserActionError(
            `Insufficient wallet balance ($${liveWallet.toFixed(2)}). Top up or choose another method.`
          );
        }

        const nextPoints = Math.min(
          10000000,
          Math.max(0, livePoints - payload.pointsToRedeem + earnedPoints)
        );
        const nextWallet =
          payload.finalPaidUsd > 0 && payload.paymentMethod === 'wallet'
            ? Number(Math.max(0, liveWallet - payload.finalPaidUsd).toFixed(2))
            : liveWallet;

        const userPatch: Record<string, unknown> = {
          rewardsPoints: nextPoints,
          updatedAt: serverTimestamp(),
        };
        if (payload.finalPaidUsd > 0 && payload.paymentMethod === 'wallet') {
          userPatch.walletBalanceUsd = nextWallet;
        }
        tx.update(userRef, userPatch);

        if (payload.finalPaidUsd > 0) {
          tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
            id: txId,
            userId: user.uid,
            type:
              payload.kind === 'deal'
                ? 'place_payment'
                : payload.kind === 'gift_voucher'
                  ? 'gift_voucher'
                  : 'addon_purchase',
            merchantOrPlace: payload.title.slice(0, 160),
            city: payload.city.slice(0, 80),
            amountUsd: payload.finalPaidUsd,
            direction: 'debit',
            reference: payload.receiptCode.slice(0, 64),
            notes: `${payload.merchantOrPartner} · ${
              payload.installmentPlan === '3-pay' ? '3-Pay 0% APR · ' : ''
            }${payload.paymentSummary}${
              payload.pointsToRedeem > 0
                ? ` · Redeemed ${payload.pointsToRedeem} pts`
                : ''
            }`.slice(0, 240),
            createdAt: serverTimestamp(),
          });
        }

        if (payload.kind === 'deal' && payload.finalPaidUsd > 0) {
          tx.set(doc(db, 'users', user.uid, 'bookings', bookingId), {
            id: bookingId,
            userId: user.uid,
            category: 'travel_pass',
            itemTitle: payload.title.slice(0, 160),
            placeName: payload.merchantOrPartner.slice(0, 160),
            city: payload.city.slice(0, 80),
            country: payload.country.slice(0, 80),
            placePhone: '+1 800 555 0199',
            amountUsd: payload.finalPaidUsd,
            commissionUsd: Number(Math.max(0.5, payload.finalPaidUsd * 0.1).toFixed(2)),
            status: 'confirmed',
            checkInDate: new Date().toISOString().slice(0, 10),
            bookingCode: payload.receiptCode.slice(0, 40),
            partnerShareUsd: Number(Math.max(0, payload.finalPaidUsd * 0.9).toFixed(2)),
            payoutStatus: 'pending',
            ...(payload.installmentPlan ? { installmentPlan: payload.installmentPlan } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(doc(db, 'users', user.uid, 'travel_documents', docId), {
          id: docId,
          userId: user.uid,
          docType: 'attraction_ticket',
          title: `${
            payload.kind === 'deal'
              ? 'Partner Deal Voucher'
              : payload.kind === 'gift_voucher'
                ? 'Travel Gift Voucher'
                : 'Artisan Craft Receipt'
          } · ${payload.title}`.slice(0, 160),
          provider: payload.merchantOrPartner.slice(0, 140),
          referenceCode: payload.receiptCode.slice(0, 80),
          city: payload.city.slice(0, 80),
          validFrom: new Date().toISOString().slice(0, 10),
          notes: `${
            payload.installmentPlan === '3-pay' ? '3-Pay 0% APR · ' : ''
          }${payload.paymentSummary} · Paid $${payload.finalPaidUsd.toFixed(2)}${
            payload.pointsToRedeem > 0 ? ` (${payload.pointsToRedeem} pts redeemed)` : ''
          }`.slice(0, 800),
          privacyMasked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        return {
          nextWallet,
          changed: payload.finalPaidUsd > 0 && payload.paymentMethod === 'wallet',
        };
      });

      if (txRes.changed) {
        emitLiveBalanceUpdate(
          -payload.finalPaidUsd,
          0,
          payload.title,
          txRes.nextWallet,
          undefined
        );
      }

      setGlobalNotice(
        `Confirmed ${payload.title} (${payload.receiptCode}). Voucher saved to Doc Vault${
          earnedPoints > 0 ? ` · +${earnedPoints} Rewards Points earned.` : '.'
        }`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      throw err;
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleRateTravelerBehavior = async (
    bookingId: string,
    rating: number,
    note: string
  ) => {
    if (!user) return;
    const target = bookings.find((b) => b.id === bookingId);
    if (!target || target.status === 'cancelled') return;
    const cleanRating = Math.min(5, Math.max(1, Math.round(rating))) as 1 | 2 | 3 | 4 | 5;
    const cleanNote = note.trim().slice(0, 240);
    const targetUserId = target.userId || user.uid;
    try {
      await updateDoc(doc(db, 'users', targetUserId, 'bookings', target.id), {
        partnerBehaviorRating: cleanRating,
        partnerBehaviorNote: cleanNote,
        updatedAt: serverTimestamp(),
      });
      setGlobalNotice(`Saved ${cleanRating}/5 traveler rating for ${target.itemTitle}.`);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${targetUserId}/bookings/${target.id}`
      );
    }
  };

  const handleCreatePriceReport = async (payload: {
    cityId: string;
    category: 'taxi' | 'food' | 'tour' | 'souvenir' | 'sim';
    itemName: string;
    paidUsd: number;
    localPriceLabel: string;
    verdict: 'fair' | 'overcharged' | 'bargain';
    notes: string;
  }) => {
    if (!user) return;
    const reportId = makeId('pr');
    const cityObj = GLOBAL_CITIES.find((c) => c.id === payload.cityId) || GLOBAL_CITIES[0];
    const cleanAuthor =
      (profile?.displayName || user.displayName || 'Traveler').trim().slice(0, 120) ||
      'Traveler';
    try {
      await setDoc(doc(db, 'price_reports', reportId), {
        id: reportId,
        authorUid: user.uid,
        authorName: cleanAuthor,
        cityId: cityObj.id.slice(0, 64),
        city: cityObj.city.slice(0, 80),
        category: payload.category,
        itemName: payload.itemName.trim().slice(0, 140),
        paidUsd: Math.max(0.5, Number(payload.paidUsd)),
        localPriceLabel: payload.localPriceLabel.trim().slice(0, 60) || `$${payload.paidUsd}`,
        verdict: payload.verdict,
        notes: payload.notes.trim().slice(0, 400),
        visibility: 'public',
        createdAt: serverTimestamp(),
      });
      setGlobalNotice(`Published live price report for ${payload.itemName} in ${cityObj.city}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `price_reports/${reportId}`);
    }
  };

  const handleDeletePriceReport = async (reportId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'price_reports', reportId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `price_reports/${reportId}`);
    }
  };

  const handleBookVerifiedNetwork = async (payload: VerifiedRideBookingPayload) => {
    if (!user || !profile) {
      throw new UserActionError('Sign in required to book verified providers.');
    }
    if (
      payload.dueNowUsd > 0 &&
      payload.paymentMethod === 'wallet' &&
      profile.walletBalanceUsd < payload.dueNowUsd
    ) {
      throw new UserActionError(
        `Insufficient wallet balance ($${profile.walletBalanceUsd.toFixed(2)}). Top up or pick another method.`
      );
    }

    const cityObj =
      GLOBAL_CITIES.find((c) => c.id === payload.provider.cityId) || GLOBAL_CITIES[0];
    const cleanFlight = payload.flightNumber?.trim().slice(0, 24);
    const bookingTitle = `${payload.provider.name} · ${
      payload.bookingKind === 'airport_pickup'
        ? 'Airport Pickup'
        : payload.bookingKind === 'multi_day_package'
          ? 'Multi-Day Package'
          : 'Guided Hours'
    }`.slice(0, 160);

    if (payload.dueNowUsd > 0) {
      const confirmed = await requestPaymentPinConfirmation({
        title: bookingTitle,
        amountUsd: payload.dueNowUsd,
        subtitle: `${cityObj.city} · ${payload.provider.badgeCode}`,
        fundingSourceLabel:
          payload.paymentMethod === 'wallet'
            ? 'Spending Wallet Balance'
            : payload.paymentMethod.toUpperCase(),
      });
      if (!confirmed) {
        throw new UserActionError(
          'Booking cancelled — 4-digit Payment PIN not entered.'
        );
      }
    }

    const bookingId = makeId('bk');
    const txId = makeId('tx');
    const commId = makeId('cm');
    const commissionUsd = Number(Math.max(0.5, payload.totalUsd * 0.1).toFixed(2));

    setTxInFlightLabel(`Confirming ${payload.provider.name.slice(0, 22)}...`);
    try {
      const txRes = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveData = userSnap.exists() ? userSnap.data() : {};
        const liveWallet = Number(
          liveData?.walletBalanceUsd ?? profile.walletBalanceUsd ?? 0
        );
        const livePoints = Number(
          liveData?.rewardsPoints ?? profile.rewardsPoints ?? 250
        );

        if (
          payload.dueNowUsd > 0 &&
          payload.paymentMethod === 'wallet' &&
          liveWallet < payload.dueNowUsd
        ) {
          throw new UserActionError(
            `Insufficient wallet balance ($${liveWallet.toFixed(2)}). Top up or pick another method.`
          );
        }

        const nextPoints = Math.min(10000000, livePoints + 50);
        const nextWallet =
          payload.paymentMethod === 'wallet' && payload.dueNowUsd > 0
            ? Number(Math.max(0, liveWallet - payload.dueNowUsd).toFixed(2))
            : liveWallet;

        const userPatch: Record<string, unknown> = {
          rewardsPoints: nextPoints,
          updatedAt: serverTimestamp(),
        };
        if (payload.paymentMethod === 'wallet' && payload.dueNowUsd > 0) {
          userPatch.walletBalanceUsd = nextWallet;
        }
        tx.update(userRef, userPatch);

        const localHrV = new Date().getHours();
        const isLateNetRide =
          payload.bookingKind === 'airport_pickup' && (localHrV >= 21 || localHrV < 5);

        tx.set(doc(db, 'users', user.uid, 'bookings', bookingId), {
          id: bookingId,
          userId: user.uid,
          category: payload.bookingKind === 'airport_pickup' ? 'taxi' : 'travel_pass',
          itemTitle: bookingTitle,
          placeName: payload.provider.name.slice(0, 160),
          city: cityObj.city.slice(0, 80),
          country: cityObj.country.slice(0, 80),
          placePhone: (payload.provider.phone || '+1 800 555 0199').slice(0, 40),
          amountUsd: Math.max(1, Number(payload.totalUsd)),
          commissionUsd,
          status: 'confirmed',
          checkInDate: new Date().toISOString().slice(0, 10),
          bookingCode: payload.receiptCode.slice(0, 40),
          partnerShareUsd: Number(Math.max(0, payload.totalUsd - commissionUsd).toFixed(2)),
          commissionRatePct: 10,
          payoutStatus: 'pending',
          escrowStatus: 'held',
          voyaVerified: true,
          guaranteeClaimStatus: 'none',
          ...(isLateNetRide ? { isLateOrRiskyRoute: true } : {}),
          installmentPlan: payload.installmentPlan,
          ...(cleanFlight ? { flightNumber: cleanFlight } : {}),
          ...(typeof payload.flightDelayMins === 'number'
            ? { flightDelayMins: Math.max(0, Math.min(2880, payload.flightDelayMins)) }
            : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'place_payment',
          merchantOrPlace: bookingTitle,
          city: cityObj.city.slice(0, 80),
          amountUsd: Math.max(0.5, Number(payload.dueNowUsd || payload.totalUsd)),
          direction: 'debit',
          reference: payload.receiptCode.slice(0, 64),
          notes: `${payload.provider.badgeCode} · ${
            payload.installmentPlan === '3-pay' ? '3-Pay 0% APR · ' : ''
          }${payload.paymentSummary}${cleanFlight ? ` · Flight ${cleanFlight}` : ''}`.slice(0, 240),
          createdAt: serverTimestamp(),
        });

        tx.set(doc(db, 'admin_commissions', commId), {
          id: commId,
          sourceType: 'booking_commission',
          sourceSite: `Verified Network · ${payload.provider.badgeCode}`.slice(0, 120),
          bookingTitle,
          payerUid: user.uid,
          grossAmountUsd: Math.max(1, Number(payload.totalUsd)),
          commissionUsd,
          status: 'credited',
          commissionCategory:
            payload.bookingKind === 'airport_pickup'
              ? 'transport_drivers'
              : 'tours_activities',
          bookingId,
          createdAt: serverTimestamp(),
        });

        return {
          nextWallet,
          changed: payload.paymentMethod === 'wallet' && payload.dueNowUsd > 0,
        };
      });

      if (txRes.changed) {
        emitLiveBalanceUpdate(
          -payload.dueNowUsd,
          0,
          bookingTitle,
          txRes.nextWallet,
          undefined
        );
      }

      setGlobalNotice(
        `Verified booking confirmed with ${payload.provider.name} (${payload.receiptCode}). +50 Rewards Points earned.`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/bookings/${bookingId}`);
      throw err;
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleSendDirectTip = async (payload: DirectTipPayload) => {
    if (!user || !profile) {
      throw new UserActionError('Sign in required to send tips.');
    }
    if (
      payload.paymentMethod === 'wallet' &&
      profile.walletBalanceUsd < payload.amountUsd
    ) {
      throw new UserActionError(
        `Insufficient wallet balance ($${profile.walletBalanceUsd.toFixed(2)}).`
      );
    }

    checkDailySpendLimit(payload.amountUsd);
    const confirmed = await requestPaymentPinConfirmation({
      title: `Tip ${payload.providerName}`,
      amountUsd: payload.amountUsd,
      subtitle: `${payload.badgeCode} · ${payload.city}`,
      fundingSourceLabel:
        payload.paymentMethod === 'wallet'
          ? 'Spending Wallet Balance'
          : payload.paymentMethod.toUpperCase(),
    });
    if (!confirmed) {
      throw new UserActionError('Tip cancelled — 4-digit Payment PIN not entered.');
    }

    const txId = makeId('tx');
    setTxInFlightLabel(`Sending $${payload.amountUsd.toFixed(2)} tip...`);
    try {
      const txRes = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveData = userSnap.exists() ? userSnap.data() : {};
        const liveWallet = Number(
          liveData?.walletBalanceUsd ?? profile.walletBalanceUsd ?? 0
        );
        const livePoints = Number(
          liveData?.rewardsPoints ?? profile.rewardsPoints ?? 250
        );

        if (payload.paymentMethod === 'wallet' && liveWallet < payload.amountUsd) {
          throw new UserActionError(
            `Insufficient wallet balance ($${liveWallet.toFixed(2)}).`
          );
        }

        const nextWallet =
          payload.paymentMethod === 'wallet'
            ? Number(Math.max(0, liveWallet - payload.amountUsd).toFixed(2))
            : liveWallet;
        const patch: Record<string, unknown> = {
          rewardsPoints: Math.min(10000000, livePoints + 20),
          updatedAt: serverTimestamp(),
        };
        if (payload.paymentMethod === 'wallet') {
          patch.walletBalanceUsd = nextWallet;
        }
        tx.update(userRef, patch);
        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'guide_tip',
          merchantOrPlace: `Tip: ${payload.providerName} (${payload.badgeCode})`.slice(0, 160),
          city: payload.city.slice(0, 80),
          amountUsd: Math.max(1, Number(payload.amountUsd)),
          direction: 'debit',
          reference: payload.receiptCode.slice(0, 64),
          notes: `100% direct guide gratuity · ${payload.paymentSummary}`.slice(0, 240),
          createdAt: serverTimestamp(),
        });
        return { nextWallet, changed: payload.paymentMethod === 'wallet' };
      });

      if (txRes.changed) {
        emitLiveBalanceUpdate(
          -payload.amountUsd,
          0,
          `Tip · ${payload.providerName}`,
          txRes.nextWallet,
          undefined
        );
      }
      setGlobalNotice(
        `Sent $${payload.amountUsd.toFixed(2)} cashless tip to ${payload.providerName} (${payload.receiptCode}). +20 Rewards Points earned.`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/transactions/${txId}`);
      throw err;
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleDonateConservation = async (payload: {
    causeId: string;
    causeTitle: string;
    amountUsd: number;
  }) => {
    if (!user || !profile) {
      throw new UserActionError('Sign in required to donate.');
    }
    if (profile.walletBalanceUsd < payload.amountUsd) {
      throw new UserActionError(
        `Insufficient wallet balance ($${profile.walletBalanceUsd.toFixed(2)}). Top up in Wallet first.`
      );
    }

    checkDailySpendLimit(payload.amountUsd);
    const confirmed = await requestPaymentPinConfirmation({
      title: `Donate to ${payload.causeTitle}`,
      amountUsd: payload.amountUsd,
      subtitle: '100% conservation micro-donation',
      fundingSourceLabel: 'Spending Wallet Balance',
    });
    if (!confirmed) {
      throw new UserActionError(
        'Donation cancelled — 4-digit Payment PIN not entered.'
      );
    }

    const cityObj = GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
    const txId = makeId('tx');
    const bonusPts = Math.max(15, Math.round(payload.amountUsd * 15));

    setTxInFlightLabel('Processing conservation donation...');
    try {
      const nextWallet = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveData = userSnap.exists() ? userSnap.data() : {};
        const liveWallet = Number(
          liveData?.walletBalanceUsd ?? profile.walletBalanceUsd ?? 0
        );
        const livePoints = Number(
          liveData?.rewardsPoints ?? profile.rewardsPoints ?? 250
        );
        if (liveWallet < payload.amountUsd) {
          throw new UserActionError(
            `Insufficient wallet balance ($${liveWallet.toFixed(2)}). Top up in Wallet first.`
          );
        }
        const computedWallet = Number(
          Math.max(0, liveWallet - payload.amountUsd).toFixed(2)
        );
        tx.update(userRef, {
          walletBalanceUsd: computedWallet,
          rewardsPoints: Math.min(10000000, livePoints + bonusPts),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'conservation_donation',
          merchantOrPlace: payload.causeTitle.slice(0, 160),
          city: cityObj.city.slice(0, 80),
          amountUsd: Math.max(1, Number(payload.amountUsd)),
          direction: 'debit',
          reference: `CONS-${Date.now().toString().slice(-6)}`,
          notes: `100% conservation micro-donation (${payload.causeId})`.slice(0, 240),
          createdAt: serverTimestamp(),
        });
        return computedWallet;
      });

      emitLiveBalanceUpdate(
        -payload.amountUsd,
        0,
        payload.causeTitle,
        nextWallet,
        undefined
      );
      setGlobalNotice(
        `Donated $${payload.amountUsd.toFixed(2)} to ${payload.causeTitle}. +${bonusPts} Rewards Points credited.`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/transactions/${txId}`);
      throw err;
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleClaimReferralCode = async (friendCode: string) => {
    if (!user || !profile) return;
    const clean = friendCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 32);
    if (clean.length < 3) {
      throw new Error('Enter a valid referral code (at least 3 characters).');
    }
    if (profile.referredByCode) {
      throw new Error(`Referral code ${profile.referredByCode} already applied to your account.`);
    }
    if (profile.referralCode && clean === profile.referralCode.toUpperCase()) {
      throw new Error('You cannot claim your own referral code.');
    }
    const txId = makeId('tx');
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        referredByCode: clean,
        referralCreditsUsd: Number(((profile.referralCreditsUsd ?? 0) + 5).toFixed(2)),
        rewardsPoints: Math.min(10000000, (profile.rewardsPoints ?? 250) + 150),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'users', user.uid, 'transactions', txId), {
        id: txId,
        userId: user.uid,
        type: 'referral_reward',
        merchantOrPlace: `Referral Credit (${clean})`.slice(0, 160),
        city: 'Global',
        amountUsd: 5,
        direction: 'credit',
        reference: `REF-${clean}`.slice(0, 64),
        notes: 'Unlocked $5.00 travel discount credit & +150 Rewards Points',
        createdAt: serverTimestamp(),
      });
      setGlobalNotice(
        `Applied referral code ${clean}: +$5.00 travel credit and +150 Rewards Points unlocked.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      throw err;
    }
  };

  const handlePurchaseTripPass = async (payload: {
    passId: string;
    title: string;
    days: number;
    amountUsd: number;
    paymentMethod: PaymentMethodType;
    paymentSummary: string;
    receiptCode: string;
  }) => {
    if (!user || !profile) return;
    if (
      payload.paymentMethod === 'wallet' &&
      profile.walletBalanceUsd < payload.amountUsd
    ) {
      throw new UserActionError(
        `Insufficient wallet balance ($${profile.walletBalanceUsd.toFixed(2)}).`
      );
    }

    if (payload.amountUsd > 0) {
      const confirmed = await requestPaymentPinConfirmation({
        title: payload.title,
        amountUsd: payload.amountUsd,
        subtitle: `${payload.days}-Day Trip Pass`,
        fundingSourceLabel:
          payload.paymentMethod === 'wallet'
            ? 'Spending Wallet Balance'
            : payload.paymentMethod.toUpperCase(),
      });
      if (!confirmed) {
        throw new UserActionError(
          'Trip pass purchase cancelled — 4-digit Payment PIN not entered.'
        );
      }
    }

    const cityObj = GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
    const txId = makeId('tx');
    const docId = makeId('tdoc');
    const commId = makeId('cm');
    const commissionUsd = Number(Math.max(0.5, payload.amountUsd * 0.35).toFixed(2));
    const validFrom = new Date().toISOString().slice(0, 10);
    const validUntil = new Date(Date.now() + payload.days * 86400000)
      .toISOString()
      .slice(0, 10);

    setTxInFlightLabel(`Activating ${payload.title}...`);
    try {
      const txRes = await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await tx.get(userRef);
        const liveData = userSnap.exists() ? userSnap.data() : {};
        const liveWallet = Number(
          liveData?.walletBalanceUsd ?? profile.walletBalanceUsd ?? 0
        );
        const livePoints = Number(
          liveData?.rewardsPoints ?? profile.rewardsPoints ?? 250
        );

        if (payload.paymentMethod === 'wallet' && liveWallet < payload.amountUsd) {
          throw new UserActionError(
            `Insufficient wallet balance ($${liveWallet.toFixed(2)}).`
          );
        }

        const nextWallet =
          payload.paymentMethod === 'wallet'
            ? Number(Math.max(0, liveWallet - payload.amountUsd).toFixed(2))
            : liveWallet;
        const patch: Record<string, unknown> = {
          rewardsPoints: Math.min(10000000, livePoints + 100),
          updatedAt: serverTimestamp(),
        };
        if (payload.paymentMethod === 'wallet') {
          patch.walletBalanceUsd = nextWallet;
        }
        tx.update(userRef, patch);

        tx.set(doc(db, 'users', user.uid, 'travel_documents', docId), {
          id: docId,
          userId: user.uid,
          docType: 'transit_ticket',
          title: payload.title.slice(0, 160),
          provider: 'NaviaGlobal Trip Pass',
          referenceCode: payload.receiptCode.slice(0, 80),
          city: cityObj.city.slice(0, 80),
          validFrom,
          validUntil,
          notes: `${payload.days}-day active Trip Pass · ${payload.paymentSummary}`.slice(0, 800),
          privacyMasked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'users', user.uid, 'transactions', txId), {
          id: txId,
          userId: user.uid,
          type: 'addon_purchase',
          merchantOrPlace: payload.title.slice(0, 160),
          city: cityObj.city.slice(0, 80),
          amountUsd: payload.amountUsd,
          direction: 'debit',
          reference: payload.receiptCode.slice(0, 64),
          notes: `${payload.days}-Day Trip Pass · ${payload.paymentSummary}`.slice(0, 240),
          createdAt: serverTimestamp(),
        });

        tx.set(doc(db, 'admin_commissions', commId), {
          id: commId,
          sourceType: 'addon_purchase',
          sourceSite: 'Short-Trip Pass Checkout',
          bookingTitle: payload.title.slice(0, 160),
          payerUid: user.uid,
          grossAmountUsd: payload.amountUsd,
          commissionUsd,
          status: 'credited',
          createdAt: serverTimestamp(),
        });

        return { nextWallet, changed: payload.paymentMethod === 'wallet' };
      });

      if (txRes.changed) {
        emitLiveBalanceUpdate(
          -payload.amountUsd,
          0,
          payload.title,
          txRes.nextWallet,
          undefined
        );
      }

      if (commissionUsd > 0) {
        void user
          .getIdToken()
          .then((idTok) =>
            fetch('/api/revenue-events/ingest', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idTok}`,
              },
              body: JSON.stringify({
                source: 'custom_other' as OwnerRevenueSourceKey,
                status: 'confirmed',
                paymentMethod: mapPaymentMethodToOwnerChannel(payload.paymentMethod),
                originalCurrency: 'USD',
                originalAmount: commissionUsd,
                country: cityObj.country,
                city: cityObj.city,
                partnerName: 'NaviaGlobal Trip Passes',
                memberName: profile.displayName || user.displayName || 'Traveler',
                referenceCode: payload.receiptCode,
                description: `${payload.days}-Day Trip Pass · ${payload.title}`,
                payoutDue: false,
              }),
            })
          )
          .catch(() => {});
      }

      setGlobalNotice(
        `${payload.title} activated until ${validUntil} (${payload.receiptCode}). +100 Rewards Points earned.`
      );
    } catch (err) {
      if (err instanceof UserActionError) throw err;
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      throw err;
    } finally {
      setTxInFlightLabel(null);
    }
  };

  const handleLogScannedReceipt = async (payload: {
    merchantName: string;
    estimatedUsd: number;
    categoryKey: 'lodging' | 'transport' | 'dining' | 'activities';
    summaryNote: string;
  }) => {
    if (!user) return;
    const cleanAmt = Math.max(0.01, Number(payload.estimatedUsd.toFixed(2)));
    const existing = budgets.find(
      (b) => b.id === payload.categoryKey || b.categoryKey === payload.categoryKey
    );
    if (existing) {
      await handleLogBudgetExpense(payload.categoryKey, cleanAmt);
    } else {
      const catMeta =
        TRIP_BUDGET_CATEGORIES.find((c) => c.key === payload.categoryKey) ||
        TRIP_BUDGET_CATEGORIES[3];
      await setDoc(doc(db, 'users', user.uid, 'budgets', payload.categoryKey), {
        id: payload.categoryKey,
        userId: user.uid,
        categoryKey: payload.categoryKey,
        label: catMeta.defaultLabel,
        limitUsd: Math.max(catMeta.starterLimitUsd, Math.ceil(cleanAmt * 2)),
        manualSpentUsd: cleanAmt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    setGlobalNotice(
      `Logged receipt from ${payload.merchantName} ($${cleanAmt.toFixed(2)}) into ${payload.categoryKey} budget.`
    );
  };

  const handleUpdateAccessibilityPrefs = async (next: {
    largeText?: boolean;
    highContrast?: boolean;
    audioBlindMode?: boolean;
  }) => {
    if (!user) return;
    const sanitized = {
      largeText: Boolean(next.largeText),
      highContrast: Boolean(next.highContrast),
      audioBlindMode: Boolean(next.audioBlindMode),
    };
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        accessibilityPrefs: sanitized,
        updatedAt: serverTimestamp(),
      });
      setGlobalNotice('Accessibility display & voice preferences updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleExportUserData = () => {
    if (!user) return;
    const bundle = {
      exportedAtIso: new Date().toISOString(),
      account: {
        uid: user.uid,
        email: security?.email || user.email || '',
        displayName: profile?.displayName || user.displayName || '',
      },
      profile,
      bookings,
      transactions,
      budgets,
      tripPlans,
      visitedPlaces,
      travelDocuments,
      tripChecklists,
      journalEntries,
      passportStamps,
      offlineCache,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `naviaglobal-data-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setGlobalNotice('Downloaded your NaviaGlobal personal data archive (JSON).');
  };

  const handleDeleteUserAccountData = async () => {
    if (!user) return;
    try {
      if (typeof window !== 'undefined') {
        const keys = Object.keys(window.localStorage);
        for (const key of keys) {
          if (key.startsWith('vg_') || key.startsWith('voyaglobal_') || key.startsWith('naviaglobal_')) {
            window.localStorage.removeItem(key);
          }
        }
      }
      clearOfflineTravelCache();
      clearAllOfflineMaps();
      setOfflineCache(null);
      setOfflineModeEnabled(false);
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: 'Traveler',
        offlineModeEnabled: false,
        accessibilityPrefs: {
          largeText: false,
          highContrast: false,
          audioBlindMode: false,
        },
        updatedAt: serverTimestamp(),
      });
      setGlobalNotice(
        'Cleared local offline travel caches, reset profile metadata, and cleared device storage.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleDeleteBusinessComment = async (postId: string, commentId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'business_posts', postId, 'comments', commentId));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `business_posts/${postId}/comments/${commentId}`
      );
    }
  };

  const handleMessageBusiness = async (biz: BusinessProfileRecord) => {
    if (!user) return;
    const threadId = `biz-${biz.id}`.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
    setPreferredMessageThreadId(threadId);
    setActiveTab('messages');

    const alreadyHasMessages = messages.some((m) => m.threadId === threadId);
    if (!alreadyHasMessages) {
      await handleSendTravelMessage({
        threadId,
        counterpartName: biz.companyName.slice(0, 140),
        counterpartRole: 'stay_host',
        city: biz.city,
        phone: biz.contactPhone || '+1 800 555 0199',
        body: `Hello ${biz.companyName}, I viewed your campaign on NaviaGlobal in ${biz.city} and would like more information.`,
        history: [],
      });
    }
  };

  const handleQueueOfflineAdminWithdraw = (payload: {
    channel: 'mpesa' | 'paypal';
    destination: string;
    amountUsd: number;
  }) => {
    if (!user) return { voucherCode: 'OFFW-LOCAL' };
    const queued = enqueueOfflineWithdrawal({
      uid: user.uid,
      scope: payload.channel === 'mpesa' ? 'admin_mpesa' : 'admin_paypal',
      channel: payload.channel,
      destination: payload.destination,
      amountUsd: payload.amountUsd,
    });
    setOfflineWithdrawalsTick((n) => n + 1);
    return { voucherCode: queued.voucherCode };
  };

  const handleCancelOfflineWithdrawal = (id: string) => {
    removeOfflineWithdrawal(id);
    setOfflineWithdrawalsTick((n) => n + 1);
  };

  const handleClearCompletedOfflineWithdrawals = () => {
    if (!user) return;
    clearCompletedOfflineWithdrawals(user.uid);
    setOfflineWithdrawalsTick((n) => n + 1);
  };

  const syncOfflineWithdrawals = async () => {
    if (!user || !profile || !isOnline || syncingOfflineWithdrawalsRef.current) return;
    const pending = readOfflineWithdrawals(user.uid).filter(
      (item) => item.status === 'queued_offline'
    );
    if (pending.length === 0) return;

    syncingOfflineWithdrawalsRef.current = true;
    let syncedCount = 0;
    let runningWalletUsd = profile.walletBalanceUsd;
    let runningSavingsUsd = profile.savingsBalanceUsd;
    try {
      for (const item of pending) {
        updateOfflineWithdrawal(item.id, { status: 'syncing' });
        setOfflineWithdrawalsTick((n) => n + 1);
        try {
          if (item.scope === 'savings_to_wallet') {
            await handleWithdrawFromSavings(
              item.amountUsd,
              {
                walletUsd: runningWalletUsd,
                savingsUsd: runningSavingsUsd,
              },
              true
            );
            runningWalletUsd = Number((runningWalletUsd + item.amountUsd).toFixed(2));
            runningSavingsUsd = Number(Math.max(0, runningSavingsUsd - item.amountUsd).toFixed(2));
            updateOfflineWithdrawal(item.id, {
              status: 'synced',
              receiptCode: item.voucherCode,
              syncedAtMs: Date.now(),
            });
            syncedCount += 1;
          } else if (item.scope === 'admin_mpesa') {
            await handleWithdrawMpesa(item.destination, item.amountUsd);
            updateOfflineWithdrawal(item.id, {
              status: 'synced',
              receiptCode: item.voucherCode,
              syncedAtMs: Date.now(),
            });
            syncedCount += 1;
          } else if (item.scope === 'admin_paypal') {
            await handleWithdrawPayPal(item.destination, item.amountUsd);
            updateOfflineWithdrawal(item.id, {
              status: 'synced',
              receiptCode: item.voucherCode,
              syncedAtMs: Date.now(),
            });
            syncedCount += 1;
          } else if (
            item.channel === 'mpesa' ||
            item.channel === 'paypal' ||
            item.channel === 'bank'
          ) {
            const res = await handleWithdrawWallet({
              channel: item.channel,
              destination: item.destination,
              amountUsd: item.amountUsd,
              queueOffline: false,
              walletBalanceOverride: runningWalletUsd,
              skipPinChallenge: true,
            });
            runningWalletUsd = Number(
              Math.max(0, runningWalletUsd - item.amountUsd).toFixed(2)
            );
            updateOfflineWithdrawal(item.id, {
              status: 'synced',
              receiptCode: res.receiptOrVoucher,
              syncedAtMs: Date.now(),
            });
            syncedCount += 1;
          }
        } catch (err) {
          updateOfflineWithdrawal(item.id, {
            status: 'failed',
            errorMsg:
              err instanceof Error ? err.message : 'Sync failed after reconnect.',
          });
        }
        setOfflineWithdrawalsTick((n) => n + 1);
      }
      if (syncedCount > 0) {
        setGlobalNotice(
          `Synced ${syncedCount} offline withdrawal voucher${syncedCount > 1 ? 's' : ''} automatically.`
        );
      }
    } finally {
      syncingOfflineWithdrawalsRef.current = false;
    }
  };

  useEffect(() => {
    if (!isOnline || !user || !profile) return;
    const hasPending = offlineWithdrawals.some(
      (item) => item.status === 'queued_offline'
    );
    if (!hasPending) return;
    void syncOfflineWithdrawals();
  }, [isOnline, user, profile, offlineWithdrawals]);

  const startSafetyCheckIn = useCallback(
    (opts: {
      reasonLabel: string;
      cityId: string;
      delayMinutes: number;
      replyWindowSec?: number;
      immediatePrompt?: boolean;
    }) => {
      const checkInAtMs = opts.immediatePrompt
        ? Date.now()
        : Date.now() + Math.max(0.25, opts.delayMinutes) * 60 * 1000;
      setSafetyCheckIn({
        id: makeId('chk'),
        reasonLabel: opts.reasonLabel,
        cityId: opts.cityId,
        checkInAtMs,
        replyWindowSec: opts.replyWindowSec || 90,
        state: opts.immediatePrompt ? 'awaiting_reply' : 'armed',
      });
      setGlobalNotice(
        opts.immediatePrompt
          ? `Safety Check-In prompt opened for ${opts.reasonLabel}.`
          : `Safety Check-In armed (${opts.delayMinutes}m): we will ask "Are you okay?" automatically.`
      );
    },
    []
  );

  useEffect(() => {
    if (!safetyCheckIn || safetyCheckIn.state !== 'armed') return;
    const msLeft = Math.max(50, safetyCheckIn.checkInAtMs - Date.now());
    const id = window.setTimeout(() => {
      setSafetyCheckIn((prev) =>
        prev && prev.state === 'armed' ? { ...prev, state: 'awaiting_reply' } : prev
      );
    }, msLeft);
    return () => window.clearTimeout(id);
  }, [safetyCheckIn]);

  // Keep active Live Trip Share beacon synchronized with device GPS coordinates
  useEffect(() => {
    if (!user || !activeTripShare || typeof navigator === 'undefined' || !navigator.geolocation) {
      return;
    }
    const pushPosition = () => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const token = await user.getIdToken();
            await fetch(`/api/trip-share/${encodeURIComponent(activeTripShare.token)}`, {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                coords: {
                  lat: Number(pos.coords.latitude.toFixed(6)),
                  lng: Number(pos.coords.longitude.toFixed(6)),
                },
              }),
            });
          } catch {
            // Non-blocking background sync
          }
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 10000 }
      );
    };
    const interval = window.setInterval(pushPosition, 20000);
    return () => window.clearInterval(interval);
  }, [user, activeTripShare]);

  const handleConfirmSafetyOkay = useCallback(async () => {
    setSafetyCheckIn(null);
    if (user) {
      try {
        const token = await user.getIdToken();
        await fetch('/api/safety-checkin/ack', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Non-blocking ack sync
      }
    }
    setGlobalNotice('Confirmed safe! Safety Check-In cleared cleanly.');
  }, [user]);

  const handleEscalateSafetyCheckIn = useCallback(
    async (_trigger: 'no_reply_timeout' | 'manual_help') => {
      if (!safetyCheckIn || safetyCheckIn.state === 'escalated') return;
      const hub = GLOBAL_CITIES.find((c) => c.id === safetyCheckIn.cityId) || GLOBAL_CITIES[0];
      const contactName =
        typeof window !== 'undefined'
          ? sessionStorage.getItem('vg_sos_contact_name') ||
            localStorage.getItem('vg_sos_contact_name') ||
            'Emergency Contact'
          : 'Emergency Contact';
      const contactPhone =
        typeof window !== 'undefined'
          ? sessionStorage.getItem('vg_sos_contact_phone') ||
            localStorage.getItem('vg_sos_contact_phone') ||
            ''
          : '';
      let receiptCode = `ESC-${Date.now().toString().slice(-5)}`;
      if (user) {
        try {
          const token = await user.getIdToken();
          const res = await fetch('/api/safety-checkin/escalate', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              shareToken: activeTripShare?.token,
              reasonLabel: safetyCheckIn.reasonLabel,
              city: hub.city,
              trustedContactName: contactName,
            }),
          });
          const data = (await res.json().catch(() => ({}))) as { receiptCode?: string };
          if (data.receiptCode) receiptCode = data.receiptCode;
        } catch {
          // Local SMS dispatch still works
        }
      }
      const cleanPhone = contactPhone.replace(/[^\d+]/g, '');
      const alertText = `URGENT SAFETY CHECK-IN ALERT (${hub.city}): No reply for ${safetyCheckIn.reasonLabel}.${
        activeTripShare?.url ? ` Live browser tracker: ${activeTripShare.url}` : ''
      } Local Police: ${hub.emergency.police}`;
      const smsUrl = cleanPhone
        ? `sms:${cleanPhone}?body=${encodeURIComponent(alertText)}`
        : undefined;

      setSafetyCheckIn((prev) =>
        prev
          ? {
              ...prev,
              state: 'escalated',
              escalatedReceipt: receiptCode,
              escalatedSmsUrl: smsUrl,
              escalatedAtMs: Date.now(),
            }
          : null
      );
      setGlobalNotice(
        `Safety Check-In escalated (${receiptCode}): ${contactName} & Live Trip Feed alerted.`
      );
    },
    [safetyCheckIn, user, activeTripShare]
  );

  // Standalone browser Live Trip Share view (zero login / zero app install required)
  if (publicTripShareToken) {
    return (
      <PublicTripShareView
        token={publicTripShareToken}
        onExitToMainApp={() => {
          setPublicTripShareToken(null);
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('tripShare');
            if (url.pathname.startsWith('/share/')) url.pathname = '/';
            window.history.replaceState({}, '', url.toString());
          }
        }}
      />
    );
  }

  // Expiring read-only Investor View (strictly non-PII, non-payout metrics)
  if (publicInvestorToken) {
    return (
      <PublicInvestorView
        token={publicInvestorToken}
        onExitToMainApp={() => {
          setPublicInvestorToken(null);
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('investorView');
            if (url.pathname.startsWith('/investor/')) url.pathname = '/';
            window.history.replaceState({}, '', url.toString());
          }
        }}
      />
    );
  }

  // Zero-PII Navia Bag Tag QR Scan View for finders
  if (publicBagTagToken) {
    return (
      <PublicBagTagFoundView
        token={publicBagTagToken}
        onExitToMainApp={() => {
          setPublicBagTagToken(null);
          if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('bagTag');
            if (url.pathname.startsWith('/bag/')) url.pathname = '/';
            window.history.replaceState({}, '', url.toString());
          }
        }}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-transparent flex items-center justify-center">
        <div className="text-sm font-medium text-neutral-700 dark:text-orange-300">
          Initializing secure NaviaGlobal session...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthGate
          onSignIn={handleSignIn}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          language={language}
          onChangeLanguage={handleChangeLanguage}
          error={authError}
          onOpenChatbot={() => setConciergeOpen(true)}
          isOnline={isOnline}
          hasOfflineCache={Boolean(offlineCache)}
          onOpenOfflineVault={() => setOfflineVaultOpen(true)}
        />
        {featureSwitches.aiConcierge && (
          <AiConciergeDrawer
            open={conciergeOpen}
            onOpen={() => setConciergeOpen(true)}
            onClose={() => setConciergeOpen(false)}
            selectedCityId={selectedCityId}
            languageName={langObj.label}
            isOnline={isOnline}
            offlineMapsCount={offlineMapsStats.savedMapsCount}
          />
        )}
        <OfflineVaultModal
          open={offlineVaultOpen}
          onClose={() => setOfflineVaultOpen(false)}
          isOnline={isOnline}
          cacheOverride={offlineCache}
        />
      </>
    );
  }

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  return (
    <GlobalPreferencesProvider language={language}>
      <div className="min-h-screen bg-transparent text-neutral-950 dark:text-neutral-100 flex flex-col">
      {/* Required Google Maps Demo Key Quota Banner */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Organized 5-Group Top Navigation & Active Section Sub-Tabs */}
      <TopNavBar
        activeTab={activeTab}
        onSelectTab={handleNavigateTab}
        onOpenTravelerFeature={handleOpenTravelerFeature}
        isAdmin={isAdmin}
        unreadMessagesCount={unreadMessagesCount}
        travelDocsCount={travelDocuments.length}
        bookingsCount={bookings.filter((b) => b.status !== 'cancelled').length}
        onOpenBookingsModal={() => setBookingsModalOpen(true)}
        roleMode={roleMode}
        featureSwitches={featureSwitches}
        onChangeRoleMode={handleChangeRoleMode}
        onOpenRescue={() => setRescueOpen(true)}
        labels={{
          explore: t.navExplore,
          search: 'Search',
          hotels: t.navHotels,
          flights: t.navFlights,
          maps: t.navMaps,
          destination: t.navDestination,
          vault: 'Doc Vault',
          fieldkit: 'Field Kit',
          covered: t.navCovered,
          history: t.navHistory,
          messages: t.navMessages,
          community: t.navCommunity,
          business: t.navBusiness,
          wallet: t.navWallet,
          mpesaPay: 'M-Pesa Pay & STK',
          plans: t.navPlans,
          admin: t.navAdmin,
          ctaRescue: t.ctaRescue,
        }}
      />

      {/* Secondary Workspace Controls Bar: Active City, Wallet Quick Actions, Language, Theme, AI & Security */}
      <div className="border-b border-orange-200/70 dark:border-orange-500/20 bg-white/80 dark:bg-neutral-950/80 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-neutral-600 dark:text-neutral-400">
              Visiting:{' '}
              <strong className="text-neutral-950 dark:text-orange-300">
                {activeCity.city}, {activeCity.country}
              </strong>
            </span>
            <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">
              |
            </span>
            <div className="inline-flex flex-wrap items-center gap-2 font-mono text-neutral-700 dark:text-neutral-300 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"
                />
                <span>
                  {profile?.hideBalances
                    ? 'Wallet: ••••• · Savings: •••••'
                    : `Wallet: $${(profile?.walletBalanceUsd ?? 0).toFixed(2)} · Savings: $${(
                        profile?.savingsBalanceUsd ?? 0
                      ).toFixed(2)}`}
                </span>
              </span>
              <button
                type="button"
                onClick={() => void handleToggleHideBalances()}
                aria-label={profile?.hideBalances ? 'Show balances' : 'Hide balances'}
                title={profile?.hideBalances ? 'Show balances' : 'Mask wallet balances'}
                className="p-1 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:text-orange-500 cursor-pointer"
              >
                {profile?.hideBalances ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
              </button>
              {txInFlightLabel ? (
                <span className="text-[11px] font-sans font-semibold text-orange-600 dark:text-orange-400">
                  {txInFlightLabel}
                </span>
              ) : (
                liveBalancePulse &&
                !profile?.hideBalances &&
                (liveBalancePulse.deltaWalletUsd !== 0 ||
                  liveBalancePulse.deltaSavingsUsd !== 0) && (
                  <span
                    className={`text-[11px] font-mono font-bold ${
                      liveBalancePulse.deltaWalletUsd + liveBalancePulse.deltaSavingsUsd >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {liveBalancePulse.deltaWalletUsd !== 0
                      ? `${liveBalancePulse.deltaWalletUsd > 0 ? '+' : '-'}$${Math.abs(
                          liveBalancePulse.deltaWalletUsd
                        ).toFixed(2)} Wallet`
                      : ''}
                    {liveBalancePulse.deltaWalletUsd !== 0 &&
                    liveBalancePulse.deltaSavingsUsd !== 0
                      ? ' · '
                      : ''}
                    {liveBalancePulse.deltaSavingsUsd !== 0
                      ? `${liveBalancePulse.deltaSavingsUsd > 0 ? '+' : '-'}$${Math.abs(
                          liveBalancePulse.deltaSavingsUsd
                        ).toFixed(2)} Savings`
                      : ''}
                  </span>
                )
              )}
            </div>
            <button
              type="button"
              onClick={() => setAddMoneyOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>Add Money</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrencyOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black hover:border-orange-400 text-neutral-800 dark:text-neutral-200 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeftRight className="w-3 h-3 text-orange-600 dark:text-orange-400" />
              <span>Currency · {getCityCurrencyCode(selectedCityId)}</span>
            </button>
            <button
              type="button"
              onClick={() => setTranslatorOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black hover:border-orange-400 text-neutral-800 dark:text-neutral-200 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Languages className="w-3 h-3 text-orange-600 dark:text-orange-400" />
              <span>Translate &amp; Phrases</span>
            </button>
            <WorldClockChip
              selectedCityId={selectedCityId}
              onClick={() => setWorldTimeOpen(true)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Global Language Bar */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black">
              <Globe className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
              <select
                value={language}
                onChange={(e) => handleChangeLanguage(e.target.value)}
                aria-label="Global Language Bar"
                className="bg-transparent text-xs font-medium text-neutral-800 dark:text-neutral-200 focus:outline-none cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} className="bg-white dark:bg-neutral-950">
                    {l.nativeName} ({l.label})
                  </option>
                ))}
              </select>
            </div>

            {/* Dark / Light Mode Toggle */}
            <button
              type="button"
              onClick={handleToggleTheme}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-orange-400" /> : <Moon className="w-3.5 h-3.5 text-orange-600" />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            {/* AI Concierge Trigger */}
            {featureSwitches.aiConcierge && (
              <button
                type="button"
                onClick={() => setConciergeOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 hover:bg-neutral-800 dark:bg-orange-600 dark:hover:bg-orange-500 text-white font-medium cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{t.ctaConcierge}</span>
              </button>
            )}

            {/* 2FA Security Trigger */}
            <button
              type="button"
              onClick={() => {
                setSecurityMode('manage');
                setChallengeLabel(undefined);
                setPendingAction(null);
                setSecurityModalOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                security?.twoFactorEnabled
                  ? 'border-orange-500 text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/40'
                  : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-300 bg-white dark:bg-black'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{security?.twoFactorEnabled ? '2FA Protected' : 'Setup 2FA'}</span>
            </button>

            {/* 4-Digit Payment PIN & Password Check Trigger */}
            <button
              type="button"
              onClick={() => openPinPasswordModal('pin')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer whitespace-nowrap ${
                security?.paymentPinEnabled
                  ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/35'
                  : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-300 bg-white dark:bg-black hover:border-orange-400'
              }`}
            >
              {security?.paymentPinEnabled ? (
                <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <KeyRound className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
              )}
              <span>
                {security?.paymentPinEnabled
                  ? 'PIN On · Password'
                  : '4-Digit PIN & Password'}
              </span>
            </button>

            {/* Budget Warning Alerts Trigger (only when manualSpentUsd > 80% of limitUsd) */}
            {budgetWarnings.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDismissedBudgetWarnings({});
                  setActiveTab('wallet');
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-400 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Budget Warning ({budgetWarnings.length})</span>
              </button>
            )}

            {/* Settings & Offline Mode Trigger */}
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                offlineModeEnabled
                  ? 'border-orange-500 text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/40'
                  : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-300 bg-white dark:bg-black'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>{offlineModeEnabled ? 'Settings · Offline On' : 'Settings'}</span>
            </button>

            {/* User Sign Out */}
            <button
              type="button"
              onClick={handleSignOut}
              title={`Sign out (${user.email})`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-neutral-700 dark:text-neutral-300 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-10 space-y-6">
        {!isOnline && (
          <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                {offlineCache
                  ? 'You are currently offline. Essential flights, hotel addresses, and emergency numbers are available from your local cache.'
                  : 'You are currently offline. Enable Offline Mode in Settings once reconnected to cache travel details locally.'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenOfflineMap(selectedCityId)}
                className="px-3 py-1.5 rounded-md bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white font-semibold cursor-pointer whitespace-nowrap"
              >
                Open Offline Map
              </button>
              {offlineCache ? (
                <button
                  type="button"
                  onClick={() => setOfflineVaultOpen(true)}
                  className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer whitespace-nowrap"
                >
                  Open Offline Travel Vault
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="px-3 py-1.5 rounded-md border border-amber-400 dark:border-amber-500/40 font-semibold cursor-pointer whitespace-nowrap"
                >
                  Open Settings
                </button>
              )}
            </div>
          </div>
        )}

        {typeof profile?.lowBalanceAlertUsd === 'number' &&
          profile.lowBalanceAlertUsd > 0 &&
          (profile.walletBalanceUsd ?? 0) <= profile.lowBalanceAlertUsd && (
            <div className="p-3.5 rounded-lg border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/35 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950 dark:text-amber-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  Low Wallet Balance Alert:{' '}
                  <strong className="font-mono">
                    {profile.hideBalances
                      ? '•••••'
                      : `$${profile.walletBalanceUsd.toFixed(2)}`}
                  </strong>{' '}
                  is at or below your ${profile.lowBalanceAlertUsd.toFixed(2)} threshold.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setAddMoneyOpen(true)}
                className="px-3 py-1 rounded-md bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
              >
                Top Up Wallet
              </button>
            </div>
          )}

        {autoLogoutCountdownSec !== null && autoLogoutCountdownSec > 0 && (
          <div className="p-3.5 rounded-xl border border-rose-400 dark:border-rose-500/45 bg-rose-50 dark:bg-rose-950/50 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-950 dark:text-rose-100">
            <div className="flex items-center gap-2 font-semibold">
              <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>
                Security Auto-Logout: Inactive session will sign out in{' '}
                <strong className="font-mono">{autoLogoutCountdownSec}s</strong>.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                lastActivityMsRef.current = Date.now();
                setAutoLogoutCountdownSec(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
            >
              Stay Signed In
            </button>
          </div>
        )}

        {isAdmin && newDeviceAlert && (
          <div className="p-3.5 rounded-xl border border-amber-400 dark:border-amber-500/45 bg-amber-50 dark:bg-amber-950/40 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950 dark:text-amber-100">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                <strong>New Device Login Alert:</strong> {newDeviceAlert}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleNavigateTab('admin')}
                className="px-3 py-1 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
              >
                Review Security
              </button>
              <button
                type="button"
                onClick={() => setNewDeviceAlert(null)}
                className="underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <BudgetNotifications
          warnings={budgetWarnings}
          dismissedSignatures={dismissedBudgetWarnings}
          onDismiss={(id, signature) =>
            setDismissedBudgetWarnings((prev) => ({ ...prev, [id]: signature }))
          }
          onOpenWalletBudget={() => setActiveTab('wallet')}
          showGoToWallet={activeTab !== 'wallet'}
        />

        <PriceDropNotifications
          alerts={priceAlerts}
          onDismissAlert={(alertId) =>
            handleUpdatePriceAlert(alertId, { dismissedAlert: true })
          }
          onOpenDeal={(alert) => {
            handleSelectCity(alert.cityId);
            setFocusAlertSignal({
              listingId: alert.listingId,
              listingType: alert.listingType,
              nonce: Date.now(),
            });
            setActiveTab('explore');
          }}
        />

        {sharedTripBanner && (
          <div className="p-4 rounded-xl border border-orange-300 dark:border-orange-500/40 bg-orange-50/90 dark:bg-orange-950/35 space-y-2.5 text-xs text-neutral-900 dark:text-neutral-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-orange-900 dark:text-orange-200">
                <Share2 className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                <span>
                  Shared Trip Loaded ·{' '}
                  {(GLOBAL_CITIES.find((c) => c.id === sharedTripBanner.cityId) || GLOBAL_CITIES[0]).city}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {sharedTripBanner.itinerary.length > 0 && (
                  <button
                    type="button"
                    disabled={sharedImporting}
                    onClick={async () => {
                      setSharedImporting(true);
                      try {
                        for (const item of sharedTripBanner.itinerary) {
                          await handleSaveTripPlan({
                            cityId: sharedTripBanner.cityId,
                            destinationName: item.destinationName,
                            primaryIntent: item.primaryIntent,
                            intendedActions: item.intendedActions,
                            travelDate: item.travelDate,
                          });
                        }
                        setSharedTripBanner(null);
                        if (typeof window !== 'undefined') {
                          window.history.replaceState({}, '', window.location.pathname);
                        }
                        setGlobalNotice(
                          `Imported ${sharedTripBanner.itinerary.length} shared itinerary ${
                            sharedTripBanner.itinerary.length === 1 ? 'plan' : 'plans'
                          } into your trip.`
                        );
                      } finally {
                        setSharedImporting(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {sharedImporting
                      ? 'Saving...'
                      : `Save ${sharedTripBanner.itinerary.length} Shared Itinerary ${
                          sharedTripBanner.itinerary.length === 1 ? 'Plan' : 'Plans'
                        }`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSharedTripBanner(null);
                    if (typeof window !== 'undefined') {
                      window.history.replaceState({}, '', window.location.pathname);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-orange-300 dark:border-orange-500/30 text-neutral-700 dark:text-neutral-200 hover:bg-white/60 dark:hover:bg-black/40 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>

            {sharedTripBanner.aiHeadline && (
              <div className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300">
                AI Plan: {sharedTripBanner.aiHeadline}
                {sharedTripBanner.itineraryStops && sharedTripBanner.itineraryStops.length > 0
                  ? ` — ${sharedTripBanner.itineraryStops.join(' · ')}`
                  : ''}
              </div>
            )}

            {sharedTripBanner.itinerary.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {sharedTripBanner.itinerary.map((item, idx) => (
                  <span
                    key={`${item.destinationName}-${idx}`}
                    className="px-2 py-0.5 rounded bg-white dark:bg-black/60 border border-orange-200 dark:border-orange-500/25 text-[11px]"
                  >
                    {item.destinationName} ({item.travelDate}) · {item.intendedActions}
                  </span>
                ))}
              </div>
            )}

            {sharedTripBanner.savedPlaces.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-400">
                  Saved Places:
                </span>
                {sharedTripBanner.savedPlaces.map((sp, idx) => (
                  <span
                    key={`${sp.placeName}-${idx}`}
                    className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/25 text-[11px] text-emerald-800 dark:text-emerald-200"
                  >
                    {sp.placeName}
                    {sp.city ? ` (${sp.city})` : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {globalNotice && (
          <div className="p-3.5 rounded-lg border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-950/40 flex items-center justify-between text-xs text-orange-950 dark:text-orange-200">
            <span>{globalNotice}</span>
            <button
              type="button"
              onClick={() => setGlobalNotice(null)}
              className="underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Tour Activity Timer & Reminders Strip */}
        <TourTimerPanel
          activities={activities}
          language={language}
          onAddActivity={handleAddActivity}
          onUpdateActivity={handleUpdateActivity}
          onDeleteActivity={handleDeleteActivity}
        />

        {/* Real-time Budget Guard Alert Banner (Wallet + Bookings) */}
        <BudgetGuardBanner
          compact
          dailySpendLimitUsd={profile?.dailySpendLimitUsd}
          budgets={budgets}
          bookings={bookings}
          transactions={transactions}
          onUpdateDailyLimit={(limitUsd) =>
            handleSaveWalletGuards({ dailySpendLimitUsd: limitUsd })
          }
          onOpenWalletBudgets={() => setActiveTab('wallet')}
        />

        {/* Active Tab Viewport */}
        {activeTab === 'home' && (
          <HomeDashboard
            displayName={profile?.displayName || user.displayName || 'Traveler'}
            selectedCityId={selectedCityId}
            recentlyViewedCityIds={recentlyViewedCityIds}
            tripPlans={tripPlans}
            bookings={bookings}
            visitedPlaces={visitedPlaces}
            journalEntries={journalEntries}
            localEvents={localEvents}
            passportStamps={passportStamps}
            rewardsPoints={profile?.rewardsPoints ?? 250}
            familyModeEnabled={familyModeEnabled}
            featureSwitches={featureSwitches}
            onToggleFamilyMode={handleToggleFamilyMode}
            onSelectCity={handleSelectCity}
            onNavigateTab={setActiveTab}
            onOpenAiGuide={() => setActiveTab('aiguide')}
            onOpenFieldKit={(view) => {
              setFieldKitInitialView(view);
              setActiveTab('fieldkit');
            }}
            onDirectionsTo={handleDirectionsTo}
          />
        )}

        {activeTab === 'aiguide' && (
          <div className="space-y-6">
            <AiGuideHub
              selectedCityId={selectedCityId}
              languageName={langObj.label}
              onSelectCity={handleSelectCity}
              onOpenConciergeDrawer={() => setConciergeOpen(true)}
              onOpenHumanConcierge={() => handleOpenTravelerFeature('human_concierge')}
              onSaveToTripPlans={handleSaveTripPlan}
              onLogScannedReceipt={handleLogScannedReceipt}
              onDirectionsTo={handleDirectionsTo}
            />
            {featureSwitches.aiTripPlanner && (
              <>
                <TripInSentencePlanner
                  selectedCityId={selectedCityId}
                  languageName={langObj.label}
                  walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
                  onSelectCity={handleSelectCity}
                  onSaveToTripPlans={async (p) => {
                    await handleSaveTripPlan({
                      cityId: p.cityId,
                      destinationName: p.destinationName,
                      primaryIntent: 'sightseeing',
                      intendedActions: p.intendedActions,
                      travelDate: p.travelDate,
                    });
                  }}
                  onConfirmBooking={handleConfirmBooking}
                />
                <ConciergeMemoryPanel uid={user.uid} />
                <AiPhotoRecapStudio
                  selectedCityId={selectedCityId}
                  subscriptionTier={profile?.subscriptionTier || 'free'}
                  journalEntries={journalEntries}
                  onSelectCity={handleSelectCity}
                  onShareRecapToCommunity={async (summary) => {
                    await handleCreateCommunityPost({
                      cityId: selectedCityId,
                      topic: 'trip_log',
                      title: `${activeCity.city} AI Trip Highlight Reel`,
                      body: summary,
                    });
                    setGlobalNotice('Shared your Trip Highlight Reel to the Community Feed!');
                  }}
                />
              </>
            )}
          </div>
        )}

        {activeTab === 'mytrips' && (
          <div className="space-y-6">
            <div className="rounded-2xl bg-[#0B1D3A] text-white p-6 border border-[#14B8A6]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold">
                  My Trips, Smart Route Planner & Packing Vault
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 mt-1">
                  Build & edit streaming AI day plans, optimize stop order, share collaborator links, and sync saved trips with your offline vault.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    if (activeTripShare?.url) {
                      await copyDeepLinkToClipboard(activeTripShare.url);
                      setGlobalNotice('Live browser Trip Share link copied (no app install needed)!');
                      return;
                    }
                    try {
                      const token = await user.getIdToken();
                      const res = await fetch('/api/trip-share', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify({
                          travelerName: profile?.displayName || user.displayName || 'Traveler',
                          cityId: activeCity.id,
                          city: activeCity.city,
                          country: activeCity.country,
                          coords: activeCity.center,
                          routeDestination: `${activeCity.city} Itinerary`,
                          activeBookingSummary: bookings.find((b) => b.status === 'confirmed')?.itemTitle,
                          emergency: {
                            police: activeCity.emergency.police,
                            ambulance: activeCity.emergency.ambulance,
                            touristPolice: activeCity.emergency.touristPolice,
                            embassySupport: activeCity.emergency.embassySupport,
                          },
                        }),
                      });
                      const data = (await res.json()) as { token?: string; shareUrl?: string };
                      if (res.ok && data.token && data.shareUrl) {
                        setActiveTripShare({ token: data.token, url: data.shareUrl });
                        await copyDeepLinkToClipboard(data.shareUrl);
                        setGlobalNotice('Live Trip Share link created & copied! Family can view it without installing the app.');
                      }
                    } catch {
                      const shared = buildShareableTripLink({
                        cityId: selectedCityId,
                        tab: 'explore',
                        tripPlans,
                        visitedPlaces,
                        bookings,
                      });
                      await copyDeepLinkToClipboard(shared.url);
                      setGlobalNotice('Collaborative trip link copied to clipboard!');
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                >
                  {activeTripShare ? 'Copy Live Family Link' : 'Share Live Trip Link'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setMyTripsSubView((prev) =>
                      prev === 'sustainability' ? 'itinerary' : 'sustainability'
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                >
                  {myTripsSubView === 'sustainability' ? 'Route Planner' : 'CO₂ & Offsets'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('vault')}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
                >
                  Packing & Docs ({travelDocuments.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
                >
                  Travel Journal
                </button>
              </div>
            </div>

            <BudgetGuardBanner
              compact={false}
              dailySpendLimitUsd={profile?.dailySpendLimitUsd}
              budgets={budgets}
              bookings={bookings}
              transactions={transactions}
              onUpdateDailyLimit={(limitUsd) =>
                handleSaveWalletGuards({ dailySpendLimitUsd: limitUsd })
              }
              onOpenWalletBudgets={() => setActiveTab('wallet')}
            />

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white">
                  Traveler Protection &amp; Smart Extras
                </h2>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  All global tools connected to your Navia wallet &amp; multi-currency settings
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenTravelerFeature('price_lens')}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] bg-slate-50 dark:bg-[#061021] text-left flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
                >
                  <Tag className="w-4 h-4 text-[#0D9488] shrink-0" />
                  <span className="truncate">Price Lens</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenTravelerFeature('bag_tag')}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] bg-slate-50 dark:bg-[#061021] text-left flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
                >
                  <Luggage className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="truncate">Navia Bag Tag</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenTravelerFeature('photographers')}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] bg-slate-50 dark:bg-[#061021] text-left flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-indigo-500 shrink-0" />
                  <span className="truncate">Photographers</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenTravelerFeature('trust_badge')}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] bg-slate-50 dark:bg-[#061021] text-left flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="truncate">Trust Badge</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenTravelerFeature('insurance_claim')}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] bg-slate-50 dark:bg-[#061021] text-left flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
                >
                  <LifeBuoy className="w-4 h-4 text-red-500 shrink-0" />
                  <span className="truncate">Claim Helper</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenTravelerFeature('human_concierge')}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] bg-slate-50 dark:bg-[#061021] text-left flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
                >
                  <Headphones className="w-4 h-4 text-teal-500 shrink-0" />
                  <span className="truncate">Human VIP</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenTravelerFeature('group_splitter')}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] bg-slate-50 dark:bg-[#061021] text-left flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
                >
                  <Users className="w-4 h-4 text-sky-500 shrink-0" />
                  <span className="truncate">Group Splitter</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMyTripsSubView('esim')}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] bg-slate-50 dark:bg-[#061021] text-left flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 text-[#0D9488] shrink-0" />
                  <span className="truncate">Global eSIM</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMyTripsSubView('emergency')}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] bg-slate-50 dark:bg-[#061021] text-left flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
                >
                  <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />
                  <span className="truncate">Offline Card</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMyTripsSubView('visa_tipping')}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] bg-slate-50 dark:bg-[#061021] text-left flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-indigo-500 shrink-0" />
                  <span className="truncate">Visa &amp; Plugs</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPartnerOnboardingOpen(true)}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] bg-slate-50 dark:bg-[#061021] text-left flex items-center gap-2 text-xs font-semibold text-[#0B1D3A] dark:text-white cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-amber-500 shrink-0" />
                  <span className="truncate">List Service</span>
                </button>
              </div>
            </section>

            <TripCountdownMemoriesPanel
              tripPlans={tripPlans}
              bookings={bookings}
              visitedPlaces={visitedPlaces}
              journalEntries={journalEntries}
              onSelectCity={handleSelectCity}
              onNavigateTab={setActiveTab}
              onOpenBagTag={() => handleOpenTravelerFeature('bag_tag')}
            />

            <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMyTripsSubView('itinerary')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  myTripsSubView === 'itinerary'
                    ? 'bg-[#0B1D3A] dark:bg-orange-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Itinerary &amp; Route Planner
              </button>
              <button
                type="button"
                onClick={() => setMyTripsSubView('sustainability')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  myTripsSubView === 'sustainability'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sustainability &amp; CO₂
              </button>
              <button
                type="button"
                onClick={() => setMyTripsSubView('esim')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  myTripsSubView === 'esim'
                    ? 'bg-[#0D9488] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Global eSIM Hub
              </button>
              <button
                type="button"
                onClick={() => setMyTripsSubView('emergency')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  myTripsSubView === 'emergency'
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Offline Safety Card
              </button>
              <button
                type="button"
                onClick={() => setMyTripsSubView('visa_tipping')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  myTripsSubView === 'visa_tipping'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Visa &amp; Plugs Guide
              </button>
              <button
                type="button"
                onClick={() => setMyTripsSubView('rewards')}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  myTripsSubView === 'rewards'
                    ? 'bg-amber-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Rewards &amp; Referrals
              </button>
            </div>

            {myTripsSubView === 'sustainability' ? (
              <SustainabilityDashboard
                selectedCityId={selectedCityId}
                bookings={bookings}
                tripPlans={tripPlans}
                ecoCarbonSavedKg={ecoCarbonSavedKg}
                onAddEcoCarbonSaved={handleAddEcoCarbonSaved}
                onSaveToTripPlans={handleSaveTripPlan}
              />
            ) : myTripsSubView === 'esim' ? (
              <GlobalEsimHub
                selectedCityId={selectedCityId}
                currentUserUid={user.uid}
                walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
                isOnline={isOnline}
                onPurchaseEsim={handlePurchaseEsim}
                onOpenWalletDeposit={() => setActiveTab('wallet')}
              />
            ) : myTripsSubView === 'emergency' ? (
              <OfflineEmergencyCard
                selectedCityId={selectedCityId}
                userId={user.uid}
                travelerName={profile?.displayName || user.displayName || 'Traveler'}
                isOnline={isOnline}
                onDirectionsTo={handleDirectionsTo}
              />
            ) : myTripsSubView === 'visa_tipping' ? (
              <VisaEntryTippingGuide
                selectedCityId={selectedCityId}
                onSelectCity={handleSelectCity}
                onAskNaviaAi={() => setActiveTab('aiguide')}
              />
            ) : myTripsSubView === 'rewards' ? (
              <NaviaRewardsReferralWidget
                currentUserUid={user.uid}
                currentUserName={profile?.displayName || user.displayName || 'Traveler'}
                rewardsPoints={profile?.rewardsPoints ?? 250}
                walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
                referralCode={profile?.referralCode}
                referredByCode={profile?.referredByCode}
                referralCreditsUsd={profile?.referralCreditsUsd ?? 0}
                subscriptionTier={profile?.subscriptionTier || 'free'}
                bookingsCount={bookings.filter((b) => b.status !== 'cancelled').length}
                initialInviteCode={pendingInviteCode}
                onRedeemPointsToWallet={handleConvertPointsToWallet}
                onRedeemVipConcierge={handleRedeemPointsForVipConcierge}
                onClaimReferralCode={handleClaimReferralCode}
                onAwardBonusPoints={handleAwardBonusPoints}
              />
            ) : (
              <>
                {tripPlans.length > 0 && (
                  <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-3">
                    <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white">
                      Saved Trip Plans ({tripPlans.length})
                    </h2>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {tripPlans.map((plan) => (
                        <div
                          key={plan.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021]/75 p-3.5 flex flex-col justify-between gap-2"
                        >
                          <div>
                            <div className="text-sm font-bold text-[#0B1D3A] dark:text-white">
                              {plan.destinationName}
                            </div>
                            <div className="text-[11px] font-semibold text-[#0D9488] dark:text-teal-300">
                              {plan.travelDate} · {plan.primaryIntent}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                              {plan.intendedActions}
                            </p>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectCity(plan.cityId);
                                setActiveTab('maps');
                              }}
                              className="font-semibold text-[#0D9488] hover:underline cursor-pointer"
                            >
                              Open on Map
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteTripPlan(plan.id)}
                              className="text-red-500 hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <SmartItineraryBuilder
                  selectedCityId={selectedCityId}
                  onSaveToTripPlans={handleSaveTripPlan}
                  onDirectionsTo={handleDirectionsTo}
                />
              </>
            )}
          </div>
        )}

        {activeTab === 'passport' && (
          <PassportRewardsHub
            currentUserUid={user.uid}
            displayName={profile?.displayName || user.displayName || 'Traveler'}
            selectedCityId={selectedCityId}
            initialView="passport"
            passportStamps={passportStamps}
            questProgress={questProgress}
            visitedPlaces={visitedPlaces}
            rewardsPoints={profile?.rewardsPoints ?? 250}
            walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
            referralCode={profile?.referralCode}
            referredByCode={profile?.referredByCode}
            referralCreditsUsd={profile?.referralCreditsUsd ?? 0}
            subscriptionTier={profile?.subscriptionTier || 'free'}
            bookingsCount={bookings.filter((b) => b.status !== 'cancelled').length}
            initialInviteCode={pendingInviteCode}
            ecoCarbonSavedKg={ecoCarbonSavedKg}
            onEarnStamp={handleEarnPassportStamp}
            onSaveQuestProgress={handleSaveQuestProgress}
            onRedeemPointsToWallet={handleConvertPointsToWallet}
            onRedeemVipConcierge={handleRedeemPointsForVipConcierge}
            onClaimReferralCode={handleClaimReferralCode}
            onAwardBonusPoints={handleAwardBonusPoints}
            onSelectCity={handleSelectCity}
            onDirectionsTo={handleDirectionsTo}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'rewards' && (
          <PassportRewardsHub
            currentUserUid={user.uid}
            displayName={profile?.displayName || user.displayName || 'Traveler'}
            selectedCityId={selectedCityId}
            initialView="rewards"
            passportStamps={passportStamps}
            questProgress={questProgress}
            visitedPlaces={visitedPlaces}
            rewardsPoints={profile?.rewardsPoints ?? 250}
            walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
            referralCode={profile?.referralCode}
            referredByCode={profile?.referredByCode}
            referralCreditsUsd={profile?.referralCreditsUsd ?? 0}
            subscriptionTier={profile?.subscriptionTier || 'free'}
            bookingsCount={bookings.filter((b) => b.status !== 'cancelled').length}
            initialInviteCode={pendingInviteCode}
            ecoCarbonSavedKg={ecoCarbonSavedKg}
            onEarnStamp={handleEarnPassportStamp}
            onSaveQuestProgress={handleSaveQuestProgress}
            onRedeemPointsToWallet={handleConvertPointsToWallet}
            onRedeemVipConcierge={handleRedeemPointsForVipConcierge}
            onClaimReferralCode={handleClaimReferralCode}
            onAwardBonusPoints={handleAwardBonusPoints}
            onSelectCity={handleSelectCity}
            onDirectionsTo={handleDirectionsTo}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'profile' && (
          <TravelerProfileHub
            uid={user.uid}
            email={security?.email || user.email || ''}
            profile={profile}
            twoFactorEnabled={Boolean(security?.twoFactorEnabled)}
            paymentPinEnabled={Boolean(security?.paymentPinEnabled)}
            offlineModeEnabled={offlineModeEnabled}
            familyModeEnabled={familyModeEnabled}
            budgets={budgets}
            crowdAlerts={crowdAlerts}
            priceAlerts={priceAlerts}
            completedTripsCount={
              bookings.filter((b) => b.status === 'confirmed').length + visitedPlaces.length
            }
            selectedCityId={selectedCityId}
            onToggleFamilyMode={handleToggleFamilyMode}
            onUpdateAccessibilityPrefs={handleUpdateAccessibilityPrefs}
            onSelectCity={handleSelectCity}
            onNavigateTab={setActiveTab}
            onOpenSecurity2fa={() => {
              setSecurityMode('manage');
              setChallengeLabel(undefined);
              setPendingAction(null);
              setSecurityModalOpen(true);
            }}
            onOpenPinModal={() => openPinPasswordModal('pin')}
            onOpenSettingsModal={() => setSettingsOpen(true)}
            onExportData={handleExportUserData}
            trustBadgeDefaultOpen={trustBadgeDefaultOpen}
            initialInviteCode={pendingInviteCode}
            onRedeemPointsToWallet={handleConvertPointsToWallet}
            onRedeemVipConcierge={handleRedeemPointsForVipConcierge}
            onClaimReferralCode={handleClaimReferralCode}
            onAwardBonusPoints={handleAwardBonusPoints}
          />
        )}

        {activeTab === 'explore' && (
          <ExploreMarketplace
            selectedCityId={selectedCityId}
            onSelectCity={handleSelectCity}
            walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
            language={language}
            tripPlans={tripPlans}
            visitedPlaces={visitedPlaces}
            bookings={bookings}
            onSaveTripPlan={handleSaveTripPlan}
            onDeleteTripPlan={handleDeleteTripPlan}
            onDirectionsTo={handleDirectionsTo}
            onOpenHotelPlatform={() => setActiveTab('hotels')}
            onOpenFlightPlatform={() => setActiveTab('flights')}
            onOpenDestinationGuide={() => setActiveTab('destination')}
            onOpenCommunity={() => setActiveTab('community')}
            subscriptionTier={profile?.subscriptionTier || 'free'}
            defaultEmail={security?.email || user.email || ''}
            defaultMpesaPhone={security?.mpesaPhone || ''}
            priceAlerts={priceAlerts}
            livePriceReports={livePriceReports}
            focusAlertSignal={focusAlertSignal}
            onSavePriceAlert={handleSavePriceAlert}
            onUpdatePriceAlert={handleUpdatePriceAlert}
            onDeletePriceAlert={handleDeletePriceAlert}
            onSyncPriceAlertRates={handleSyncPriceAlertRates}
            mapBookTarget={mapBookTarget}
            initialSection={exploreInitialSection}
            onConfirmBooking={handleConfirmBooking}
          />
        )}

        {activeTab === 'search' && (
          <SearchDirectory
            selectedCityId={selectedCityId}
            onSelectCity={handleSelectCity}
            walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
            subscriptionTier={profile?.subscriptionTier || 'free'}
            defaultEmail={security?.email || user.email || ''}
            defaultMpesaPhone={security?.mpesaPhone || ''}
            businesses={businesses}
            visitedPlaces={visitedPlaces}
            onDirectionsTo={handleDirectionsTo}
            onConfirmBooking={handleConfirmBooking}
            onCreateVisitedPlace={handleCreateVisitedPlace}
            onOpenHotelsTab={() => setActiveTab('hotels')}
            onOpenDestinationTab={() => setActiveTab('destination')}
          />
        )}

        {activeTab === 'hotels' && (
          <HotelsBookingPlatform
            selectedCityId={selectedCityId}
            onSelectCity={handleSelectCity}
            walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
            subscriptionTier={profile?.subscriptionTier || 'free'}
            hotelInsiderActive={Boolean(
              profile?.hotelInsiderExpiresAtMs &&
                profile.hotelInsiderExpiresAtMs > Date.now()
            )}
            hotelInsiderExpiresAtMs={profile?.hotelInsiderExpiresAtMs}
            onSubscribeHotelInsider={handleSubscribeHotelInsider}
            defaultEmail={security?.email || user.email || ''}
            defaultMpesaPhone={security?.mpesaPhone || ''}
            ownerMpesaPhone={activeOwnerMpesaPhone}
            ownerPaypalEmail={activeOwnerPaypalEmail}
            upgradePayoutChannel={activeUpgradeChannel}
            onDirectionsTo={handleDirectionsTo}
            mapBookTarget={mapBookTarget}
            livePriceReports={livePriceReports}
            priceAlerts={priceAlerts}
            onSavePriceAlert={handleSavePriceAlert}
            onConfirmBooking={handleConfirmBooking}
          />
        )}

        {activeTab === 'flights' && (
          <PlaneBookingPlatform
            selectedCityId={selectedCityId}
            onSelectCity={handleSelectCity}
            walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
            subscriptionTier={profile?.subscriptionTier || 'free'}
            defaultEmail={security?.email || user.email || ''}
            defaultMpesaPhone={security?.mpesaPhone || ''}
            livePriceReports={livePriceReports}
            onDirectionsTo={handleDirectionsTo}
            onConfirmBooking={handleConfirmBooking}
          />
        )}

        {activeTab === 'maps' && (
          <MapsNavigator
            selectedCityId={selectedCityId}
            onSelectCity={handleSelectCity}
            routeTarget={routeTarget}
            onQuotaExceeded={() => setMapsQuotaExceeded(true)}
            mapsApiKey={mapsApiKey}
            language={language}
            isOnline={isOnline}
            offlineModeEnabled={offlineModeEnabled}
            bookings={bookings}
            tripPlans={tripPlans}
            visitedPlaces={visitedPlaces}
            onMapsCacheChange={() => setOfflineMapsTick((n) => n + 1)}
            onBookFromMap={handleBookFromMap}
            onOpenFieldKit={(view) => {
              setFieldKitInitialView(view);
              setActiveTab('fieldkit');
            }}
          />
        )}

        {activeTab === 'destination' && (
          <DestinationIntel
            selectedCityId={selectedCityId}
            onSelectCity={handleSelectCity}
            language={language}
            languageName={langObj.label}
            onDirectionsTo={handleDirectionsTo}
            onOpenDocVault={() => setActiveTab('vault')}
            onOpenFieldKit={(view) => {
              setFieldKitInitialView(view);
              setActiveTab('fieldkit');
            }}
          />
        )}

        {activeTab === 'vault' && (
          <TravelVaultHub
            userId={user.uid}
            userEmail={security?.email || user.email || ''}
            subscriptionTier={profile?.subscriptionTier || 'free'}
            security={security}
            documents={travelDocuments}
            bookings={bookings}
            transactions={transactions}
            travelerName={profile?.displayName || user.displayName || 'Traveler'}
            completedTripsCount={
              bookings.filter((b) => b.status === 'confirmed').length + visitedPlaces.length
            }
            activeCityName={activeCity.city}
            selectedCityId={selectedCityId}
            isOnline={isOnline}
            onSaveDocument={handleSaveTravelDocument}
            onDeleteDocument={handleDeleteTravelDocument}
            onToggleMask={handleToggleDocumentMask}
            onImportBookingsToVault={handleImportBookingsToVault}
            checklists={tripChecklists}
            onSaveChecklist={handleSaveTripChecklist}
            onDeleteChecklist={handleDeleteTripChecklist}
            initialView={vaultInitialView}
            bagTagPassActive={bagTagPassActive}
            onOpenBagTagPass={() => setActiveTab('plans')}
            onShareDocInChat={(share) => {
              setPendingVaultShareCard(share);
              setActiveTab('messages');
            }}
            onSimulateFinderScan={(tok) => setPublicBagTagToken(tok)}
            onNavigateTab={(t) => setActiveTab(t)}
          />
        )}

        {activeTab === 'fieldkit' && (
          <FieldToolkitHub
            selectedCityId={selectedCityId}
            onSelectCity={handleSelectCity}
            currentUserUid={user.uid}
            userName={profile?.displayName || user.displayName || 'Traveler'}
            homeCountry={activeCity.country}
            isAdmin={isAdmin}
            isOnline={isOnline}
            walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
            bagTagPassActive={bagTagPassActive}
            onOpenBagTagPass={() => setActiveTab('plans')}
            initialSubView={fieldKitInitialView}
            wifiHotspots={wifiHotspots}
            wifiSpeedReports={wifiSpeedReports}
            crowdAlerts={crowdAlerts}
            documents={travelDocuments}
            passportStamps={passportStamps}
            questProgress={questProgress}
            onEarnPassportStamp={handleEarnPassportStamp}
            onSaveQuestProgress={handleSaveQuestProgress}
            onCreateHotspot={handleCreateWifiHotspot}
            onDeleteHotspot={handleDeleteWifiHotspot}
            onLogSpeedReport={handleLogWifiSpeedReport}
            onPurchaseEsim={handlePurchaseEsim}
            onCreateAlert={handleCreateCrowdAlert}
            onDeleteAlert={handleDeleteCrowdAlert}
            onLogScannedReceipt={handleLogScannedReceipt}
            onSaveToTripPlans={handleSaveTripPlan}
            onLogPriceToCommunity={handleCreatePriceReport}
            onSimulateFinderScan={(tok) => setPublicBagTagToken(tok)}
            onDirectionsTo={handleDirectionsTo}
          />
        )}

        {activeTab === 'covered' && (
          <CoveredHub
            selectedCityId={selectedCityId}
            onSelectCity={handleSelectCity}
            currentUserUid={user.uid}
            isAdmin={isAdmin}
            walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
            rewardsPoints={profile?.rewardsPoints ?? 250}
            referralCode={profile?.referralCode}
            defaultMpesaPhone={security?.mpesaPhone || ''}
            ecoCarbonSavedKg={ecoCarbonSavedKg}
            businesses={businesses}
            businessPosts={businessPosts}
            bookings={bookings}
            transactions={transactions}
            travelerName={profile?.displayName || user.displayName || 'Traveler'}
            wildlifeSightings={wildlifeSightings}
            livePriceReports={livePriceReports}
            onCreateWildlifeSighting={handleCreateWildlifeSighting}
            onDeleteWildlifeSighting={handleDeleteWildlifeSighting}
            onCreatePriceReport={handleCreatePriceReport}
            onDeletePriceReport={handleDeletePriceReport}
            onBookVerifiedNetwork={handleBookVerifiedNetwork}
            onSendDirectTip={handleSendDirectTip}
            onDonateConservation={handleDonateConservation}
            onLogScannedReceipt={handleLogScannedReceipt}
            onPurchaseCoveredItem={handlePurchaseCoveredItem}
            onDirectionsTo={handleDirectionsTo}
            onNavigateTab={setActiveTab}
            onOpenFieldKit={(view) => {
              setFieldKitInitialView(view);
              setActiveTab('fieldkit');
            }}
            bagTagPassActive={bagTagPassActive}
            onOpenBagTagPass={() => setActiveTab('plans')}
            initialPillar={coveredInitialPillar}
            onSimulateFinderScan={(tok) => setPublicBagTagToken(tok)}
            onOpenRescue={() => setRescueOpen(true)}
            onOpenVoiceAssistant={() => setConciergeOpen(true)}
          />
        )}

        {activeTab === 'history' && (
          <VisitedPlacesHistory
            currentUserUid={user.uid}
            selectedCityId={selectedCityId}
            visitedPlaces={visitedPlaces}
            bookings={bookings}
            tripPlans={tripPlans}
            savedRoutes={savedRoutesForJournal}
            journalEntries={journalEntries}
            passportStamps={passportStamps}
            ecoCarbonSavedKg={ecoCarbonSavedKg}
            onSelectCity={handleSelectCity}
            onNavigateTab={setActiveTab}
            onCreateJournalEntry={handleCreateJournalEntry}
            onDeleteJournalEntry={handleDeleteJournalEntry}
            onCreateVisitedPlace={handleCreateVisitedPlace}
            onUpdateVisitedPlace={handleUpdateVisitedPlace}
            onDeleteVisitedPlace={handleDeleteVisitedPlace}
            onDirectionsTo={handleDirectionsTo}
          />
        )}

        {activeTab === 'messages' && (
          <MessageCenterHub
            userId={user.uid}
            userName={profile?.displayName || user.displayName || 'Traveler'}
            userEmail={security?.email || user.email || ''}
            userRoleMode={roleMode}
            subscriptionTier={profile?.subscriptionTier || 'free'}
            walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
            selectedCityId={selectedCityId}
            languageName={langObj.label}
            bookings={bookings}
            legacyMessages={messages}
            travelDocuments={travelDocuments}
            featureEnabled={featureSwitches.messageCenter}
            payInChatEnabled={featureSwitches.payInChat}
            vaultEnabled={featureSwitches.travelVault}
            initialThreadId={preferredMessageThreadId}
            initialInboxTab={messageCenterInitialTab}
            pendingVaultShareCard={pendingVaultShareCard}
            onConsumePendingVaultShare={() => setPendingVaultShareCard(null)}
            onSendLegacyDeskMessage={handleSendTravelMessage}
            onMarkLegacyRead={handleMarkMessagesRead}
            onConfirmBookingFromQuote={async (quotePayload) => {
              await handleConfirmBooking(quotePayload);
              if (quotePayload.commissionUsd > 0) {
                void user
                  .getIdToken()
                  .then((idTok) =>
                    fetch('/api/revenue-events/ingest', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${idTok}`,
                      },
                      body: JSON.stringify({
                        source: 'pay_in_chat_booking' as OwnerRevenueSourceKey,
                        status: 'confirmed',
                        paymentMethod: mapPaymentMethodToOwnerChannel(quotePayload.paymentMethod),
                        originalCurrency: 'USD',
                        originalAmount: quotePayload.commissionUsd,
                        country: quotePayload.country,
                        city: quotePayload.city,
                        partnerName: quotePayload.placeName,
                        memberName: profile?.displayName || user.displayName || 'Traveler',
                        referenceCode: quotePayload.bookingCode || `PIC-${Date.now().toString().slice(-6)}`,
                        description: `Pay-in-Chat Booking Commission · ${quotePayload.itemTitle}`,
                        payoutDue: true,
                      }),
                    })
                  )
                  .catch(() => {});
              }
            }}
            onApproveFriendPaymentPin={async (req) => {
              if (!profile) throw new Error('Account profile loading.');
              if (req.amountUsd > profile.walletBalanceUsd + 0.001) {
                throw new Error('Insufficient Spending Wallet balance for this request.');
              }
              const confirmed = await requestPaymentPinConfirmation({
                title: `Pay Request to ${req.requesterName}`,
                amountUsd: req.amountUsd,
                subtitle: req.reason,
                fundingSourceLabel: 'Spending Wallet Balance',
              });
              if (!confirmed) {
                throw new Error('Payment request cancelled — 4-digit Payment PIN not entered.');
              }
              const txnCode = `P2P-${Date.now().toString().slice(-6)}`;
              const nextWallet = Number(
                Math.max(0, profile.walletBalanceUsd - req.amountUsd).toFixed(2)
              );
              emitLiveBalanceUpdate(
                -req.amountUsd,
                0,
                `Sent $${req.amountUsd.toFixed(2)} to ${req.requesterName}`,
                nextWallet
              );
              await updateDoc(doc(db, 'users', user.uid), {
                walletBalanceUsd: nextWallet,
                updatedAt: serverTimestamp(),
              });
              return txnCode;
            }}
            onOpenVault={(view = 'locker') => {
              setVaultInitialView(view);
              setActiveTab('vault');
            }}
            onNavigateTab={setActiveTab}
            onStartInAppCall={(payload) => {
              setPreferredCallIntent({
                participants: [payload.counterpartName],
                mode: payload.mode,
                roleHint: payload.counterpartRole,
                city: payload.city,
              });
              setActiveTab('calls');
            }}
          />
        )}

        {activeTab === 'community' && (
          <CommunityHub
            currentUserUid={user.uid}
            currentUserName={
              profile?.displayName || user.displayName || 'Fellow Traveler'
            }
            currentUserPhoto={profile?.photoURL || user.photoURL || undefined}
            isAdmin={isAdmin}
            selectedCityId={selectedCityId}
            posts={communityPosts}
            replies={communityReplies}
            likes={communityLikes}
            loungeMessages={loungeMessages}
            localEvents={localEvents}
            localEventRsvps={localEventRsvps}
            stories={communityStories}
            storiesEnabled={featureSwitches.communityStories}
            onCreatePost={handleCreateCommunityPost}
            onDeletePost={handleDeleteCommunityPost}
            onCreateStory={handleCreateCommunityStory}
            onDeleteStory={handleDeleteCommunityStory}
            onReportPost={handleReportCommunityPost}
            onCreateReply={handleCreateCommunityReply}
            onDeleteReply={handleDeleteCommunityReply}
            onToggleLike={handleToggleCommunityLike}
            onSendLoungeMessage={handleSendLoungeMessage}
            onDeleteLoungeMessage={handleDeleteLoungeMessage}
            onCreateLocalEvent={handleCreateLocalEvent}
            onDeleteLocalEvent={handleDeleteLocalEvent}
            onToggleLocalEventRsvp={handleToggleLocalEventRsvp}
            onDirectionsTo={handleDirectionsTo}
          />
        )}

        {activeTab === 'videos' && (
          <VideoPanelHub
            selectedCityId={selectedCityId}
            userName={profile?.displayName || user.displayName || 'Traveler'}
            userCurrency={activeCity.currency as 'USD' | 'KES' | 'EUR' | 'GBP'}
            walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
            onNavigateTab={setActiveTab}
            onSelectCityByName={(cityName) => {
              const found = GLOBAL_CITIES.find(
                (c) => c.city.toLowerCase() === cityName.toLowerCase()
              );
              if (found) handleSelectCity(found.id);
            }}
            onNotify={setGlobalNotice}
          />
        )}

        {activeTab === 'business' && (
          <BusinessPortal
            currentUserUid={user.uid}
            currentUserName={
              profile?.displayName || user.displayName || 'Business Partner'
            }
            currentUserEmail={security?.email || user.email || ''}
            selectedCityId={selectedCityId}
            walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
            defaultMpesaPhone={security?.mpesaPhone || ''}
            isAdmin={isAdmin}
            businesses={businesses}
            businessPosts={businessPosts}
            businessComments={businessComments}
            bookings={bookings}
            onVerifyCheckInBooking={handleVerifyCheckInBooking}
            onRateTravelerBehavior={handleRateTravelerBehavior}
            onUpdatePartnerListing={handleUpdatePartnerListing}
            onCreateBusiness={handleCreateBusiness}
            onUpdateBusiness={handleUpdateBusiness}
            onDeleteBusiness={handleDeleteBusiness}
            onCreateBusinessPost={handleCreateBusinessPost}
            onTogglePostStatus={handleToggleBusinessPostStatus}
            onDeleteBusinessPost={handleDeleteBusinessPost}
            onCreateComment={handleCreateBusinessComment}
            onDeleteComment={handleDeleteBusinessComment}
            onSelectCity={handleSelectCity}
            onMessageBusiness={handleMessageBusiness}
          />
        )}

        {activeTab === 'wallet' && profile && (
          <WalletSavingsView
            profile={profile}
            transactions={transactions}
            bookings={bookings}
            budgets={budgets}
            selectedCityId={selectedCityId}
            language={language}
            userEmail={security?.email || user.email || ''}
            isOnline={isOnline}
            offlineModeEnabled={offlineModeEnabled}
            twoFactorEnabled={Boolean(security?.twoFactorEnabled)}
            paymentPinEnabled={Boolean(security?.paymentPinEnabled)}
            hasPaymentPin={Boolean(security?.paymentPinHash)}
            balancesHidden={Boolean(profile.hideBalances)}
            onToggleHideBalances={handleToggleHideBalances}
            onSaveWalletGuards={handleSaveWalletGuards}
            onConvertPointsToWallet={handleConvertPointsToWallet}
            groupSplitterEnabled={featureSwitches.groupSplitter}
            offlineWithdrawalsEnabled={featureSwitches.offlineWithdrawals}
            onRequire2fa={handleRequire2fa}
            onOpenPinPasswordModal={openPinPasswordModal}
            liveBalancePulse={liveBalancePulse}
            onDepositWallet={handleDepositWallet}
            onOpenAddMoneyModal={(initialMethod) => {
              setAddMoneyInitialMethod(initialMethod);
              setAddMoneyOpen(true);
            }}
            onMoveToSavings={handleMoveToSavings}
            onWithdrawFromSavings={handleWithdrawFromSavings}
            onClaimSavingsYield={handleClaimSavingsYield}
            offlineWithdrawals={offlineWithdrawals}
            pendingOfflineTotals={pendingOfflineTotals}
            onWithdrawWallet={handleWithdrawWallet}
            onCancelOfflineWithdrawal={handleCancelOfflineWithdrawal}
            onSyncOfflineWithdrawals={syncOfflineWithdrawals}
            onClearCompletedOfflineWithdrawals={handleClearCompletedOfflineWithdrawals}
            onUpsertBudget={handleUpsertTripBudget}
            onLogBudgetExpense={handleLogBudgetExpense}
            onResetBudgetManualSpend={handleResetBudgetManualSpend}
            onDeleteBudget={handleDeleteTripBudget}
            onApplyStarterBudgets={handleApplyStarterBudgets}
            savedMpesaPhone={security?.mpesaPhone || ''}
            isAdmin={isAdmin}
            onSaveMpesaPhone={handleSaveMpesaPhone}
            onOpenMpesaTopUp={() => {
              setAddMoneyInitialMethod('mpesa');
              setAddMoneyOpen(true);
            }}
            splitGroups={splitGroups}
            splitExpenses={splitExpenses}
            onCreateSplitGroup={handleCreateSplitGroup}
            onUpdateSplitGroupMembers={handleUpdateSplitGroupMembers}
            onDeleteSplitGroup={handleDeleteSplitGroup}
            onCreateSplitExpense={handleCreateSplitExpense}
            onToggleSplitExpenseSettled={handleToggleSplitExpenseSettled}
            onDeleteSplitExpense={handleDeleteSplitExpense}
            initialWalletTab={walletInitialTab}
          />
        )}

        {activeTab === 'mpesa_pay' && profile && (
          <MpesaToolkitPay
            profile={profile}
            transactions={transactions}
            savedMpesaPhone={security?.mpesaPhone || ''}
            isOnline={isOnline}
            twoFactorEnabled={Boolean(security?.twoFactorEnabled)}
            paymentPinEnabled={Boolean(security?.paymentPinEnabled)}
            hasPaymentPin={Boolean(security?.paymentPinHash)}
            onRequire2fa={handleRequire2fa}
            onOpenPinPasswordModal={openPinPasswordModal}
            liveBalancePulse={liveBalancePulse}
            onExecuteToolkitPay={handleMpesaToolkitPay}
            onOpenAddMoneyModal={() => {
              setAddMoneyInitialMethod('mpesa');
              setAddMoneyOpen(true);
            }}
            onOpenWalletTab={() => setActiveTab('wallet')}
          />
        )}

        {activeTab === 'plans' && (
          <MonetizationHub
            currentTier={profile?.subscriptionTier || 'free'}
            currentBillingCycle={profile?.subscriptionBillingCycle || 'monthly'}
            expiresAtMs={profile?.subscriptionExpiresAtMs}
            autoRenew={profile?.subscriptionAutoRenew ?? true}
            hotelInsiderActive={Boolean(
              profile?.hotelInsiderExpiresAtMs &&
                profile.hotelInsiderExpiresAtMs > Date.now()
            )}
            hotelInsiderExpiresAtMs={profile?.hotelInsiderExpiresAtMs}
            walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
            userEmail={security?.email || user.email || ''}
            userName={profile?.displayName || user.displayName || ''}
            defaultMpesaPhone={security?.mpesaPhone || ''}
            ownerMpesaPhone={activeOwnerMpesaPhone}
            ownerPaypalEmail={activeOwnerPaypalEmail}
            upgradePayoutChannel={activeUpgradeChannel}
            rewardsPoints={profile?.rewardsPoints ?? 250}
            referralCode={profile?.referralCode}
            referredByCode={profile?.referredByCode}
            referralCreditsUsd={profile?.referralCreditsUsd ?? 0}
            onOpenMpesaConnect={isAdmin ? () => setMpesaConnectOpen(true) : undefined}
            onOpenPayPalConnect={isAdmin ? () => setPaypalConnectOpen(true) : undefined}
            onUpgradeMembership={handleUpgradeMembership}
            onPurchaseTripPass={handlePurchaseTripPass}
            onClaimReferralCode={handleClaimReferralCode}
            onToggleAutoRenew={handleToggleAutoRenew}
            onPurchaseAddOn={handlePurchaseAddOn}
            onSubscribeHotelInsider={handleSubscribeHotelInsider}
            onOpenAdminRevenue={isAdmin ? () => handleNavigateTab('admin') : undefined}
            onOpenHotels={() => setActiveTab('hotels')}
          />
        )}

        {activeTab === 'live_trip' && featureSwitches.liveTripTracker && (
          <LiveTripTrackerView
            selectedCityId={selectedCityId}
            travelerName={profile?.displayName || user.displayName || 'Traveler'}
            bookings={bookings}
            tripPlans={tripPlans}
            isOnline={isOnline}
            offlineMapsCount={offlineMapsStats.savedMapsCount}
            activeTripShare={activeTripShare}
            compassEnabled={featureSwitches.compassWayfinder}
            worldTimeEnabled={featureSwitches.worldTimeBar}
            onShareLinkCreated={(token, url) => setActiveTripShare({ token, url })}
            onShareLinkRevoked={() => setActiveTripShare(null)}
            onSelectCity={handleSelectCity}
            onOpenMapsTab={() => setActiveTab('maps')}
            onOpenSafetyAlerts={() => setActiveTab('safety_alerts')}
          />
        )}

        {activeTab === 'safety_alerts' && featureSwitches.dangerZoneAlerts && (
          <SafetyAlertsView
            selectedCityId={selectedCityId}
            onSelectCity={handleSelectCity}
            onDirectionsTo={handleDirectionsTo}
            onCallVerifiedDriver={() => {
              setPreferredCallIntent({
                participants: [`Verified Safe Driver (${activeCity.city})`],
                mode: 'audio',
                roleHint: 'mobility_driver',
                city: activeCity.city,
              });
              setActiveTab('calls');
            }}
            onShareLocationWithFamily={() => setActiveTab('family')}
            onOpenSos={() => setRescueOpen(true)}
          />
        )}

        {activeTab === 'family' && featureSwitches.familyWalletHub && (
          <FamilyHubView
            userId={user.uid}
            userName={profile?.displayName || user.displayName || 'Traveler'}
            selectedCityId={selectedCityId}
            personalWalletUsd={profile?.walletBalanceUsd ?? 0}
            subscriptionTier={profile?.subscriptionTier || 'free'}
            onStartFamilyCall={() => {
              setPreferredCallIntent({
                participants: ['Grace Wanjiku', 'David Kimani'],
                mode: 'group',
                roleHint: 'family',
                city: activeCity.city,
              });
              setActiveTab('calls');
            }}
            onOpenSos={() => setRescueOpen(true)}
            onDebitPersonalWallet={async (amountUsd) => {
              const curr = profile?.walletBalanceUsd ?? 0;
              if (amountUsd > curr + 0.001) return false;
              const nextBal = Number((curr - amountUsd).toFixed(2));
              await updateDoc(doc(db, 'users', user.uid), {
                walletBalanceUsd: nextBal,
                updatedAt: serverTimestamp(),
              });
              return true;
            }}
            onCreditPersonalWallet={async (amountUsd) => {
              const curr = profile?.walletBalanceUsd ?? 0;
              const nextBal = Number((curr + amountUsd).toFixed(2));
              await updateDoc(doc(db, 'users', user.uid), {
                walletBalanceUsd: nextBal,
                updatedAt: serverTimestamp(),
              });
            }}
            onConfirmBooking={handleConfirmBooking}
          />
        )}

        {activeTab === 'calls' && featureSwitches.inAppCalls && (
          <InAppCallsHub
            userId={user.uid}
            userName={profile?.displayName || user.displayName || 'Traveler'}
            selectedCityId={selectedCityId}
            languageName={langObj.label}
            bookings={bookings}
            subscriptionTier={profile?.subscriptionTier || 'free'}
            initialCallIntent={preferredCallIntent}
            onConsumeCallIntent={() => setPreferredCallIntent(null)}
            onReportAbuse={(targetName, reason) => {
              const reportId = makeId('rep');
              void setDoc(doc(db, 'moderation_reports', reportId), {
                id: reportId,
                reporterUid: user.uid,
                reporterName: (profile?.displayName || user.displayName || 'Traveler').slice(0, 120),
                targetType: 'community_post',
                targetId: `call_${Date.now()}`,
                targetAuthorUid: 'voip_contact',
                targetAuthorName: targetName.slice(0, 120),
                reason: reason.slice(0, 300),
                status: 'open',
                createdAt: serverTimestamp(),
              }).catch(() => {});
            }}
          />
        )}

        {activeTab === 'experiences' && featureSwitches.localExperiences && (
          <ExperiencesAndBucketView
            userId={user.uid}
            userName={profile?.displayName || user.displayName || 'Traveler'}
            isAuthenticated={Boolean(user)}
            selectedCityId={selectedCityId}
            walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
            subscriptionTier={profile?.subscriptionTier || 'free'}
            onConfirmBooking={handleConfirmBooking}
            onReportModeration={(targetName, reason) => {
              const reportId = makeId('rep');
              void setDoc(doc(db, 'moderation_reports', reportId), {
                id: reportId,
                reporterUid: user.uid,
                reporterName: (profile?.displayName || user.displayName || 'Traveler').slice(0, 120),
                targetType: 'community_post',
                targetId: `grp_${Date.now()}`,
                targetAuthorUid: 'group_member',
                targetAuthorName: targetName.slice(0, 120),
                reason: reason.slice(0, 300),
                status: 'open',
                createdAt: serverTimestamp(),
              }).catch(() => {});
            }}
          />
        )}

        {activeTab === 'creators' &&
          (featureSwitches.creatorDiaries ||
            featureSwitches.communityFundImpact ||
            featureSwitches.corporateWeddings) && (
            <CreatorAndImpactHub
              userId={user.uid}
              userName={profile?.displayName || user.displayName || 'Traveler'}
              userEmail={security?.email || user.email || ''}
              selectedCityId={selectedCityId}
              walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
              voyaPointsBalance={profile?.rewardsPoints ?? 250}
              onConfirmBooking={handleConfirmBooking}
            />
          )}

        {activeTab === 'global_discover' && (
          <GlobalDiscoveryHub
            selectedCityId={selectedCityId}
            onSelectCity={handleSelectCity}
            onSaveMultiCountryTrip={async (trip) => {
              await handleSaveTripPlan({
                cityId: trip.cityId,
                destinationName: trip.cityName,
                primaryIntent: 'sightseeing',
                intendedActions: `${trip.title} (${trip.days} nights · est. $${trip.budgetUsd}) — ${trip.notes}`,
                travelDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
              });
              setActiveTab('mytrips');
            }}
            onJumpToTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'replays' && (
          <VoyaReplayHub
            selectedCityId={selectedCityId}
            userUid={user.uid}
            userName={profile?.displayName || user.displayName || 'Traveler'}
            bookings={bookings}
            visitedPlaces={visitedPlaces}
            onCopyReplayToTrips={async (trip) => {
              await handleSaveTripPlan({
                cityId: trip.cityId,
                destinationName: trip.cityName,
                primaryIntent: 'sightseeing',
                intendedActions: `${trip.title} (${trip.days}d · ~$${trip.budgetUsd}) — ${trip.notes}`,
                travelDate: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
              });
              setActiveTab('mytrips');
            }}
            onJumpToHotels={(cid) => {
              handleSelectCity(cid);
              setActiveTab('hotels');
            }}
          />
        )}

        {activeTab === 'layover' && (
          <VoyaLayoverMode
            selectedCityId={selectedCityId}
            subscriptionTier={profile?.subscriptionTier || 'free'}
            onOpenPlans={() => setActiveTab('plans')}
            onBookAddon={async (addon) => {
              const commUsd = Number((addon.priceUsd * 0.1).toFixed(2));
              await handleConfirmBooking({
                category: addon.category,
                itemTitle: addon.title,
                placeName: addon.title,
                city: addon.city,
                country: activeCity.country,
                placePhone: activeCity.emergency.police,
                amountUsd: addon.priceUsd,
                commissionUsd: commUsd,
                partnerShareUsd: Number((addon.priceUsd - commUsd).toFixed(2)),
                commissionRatePct: 10,
                checkInDate: new Date().toISOString().slice(0, 10),
                paymentMethod: 'wallet',
                partnerId: addon.providerName,
                cancellationPolicy: 'Free cancellation up to 2h before layover landing',
              });
            }}
          />
        )}

        {activeTab === 'privacy' && (
          <PrivacyDataCenter
            userId={user.uid}
            userEmail={security?.email || user.email || ''}
            onDeleteAllLocalData={() =>
              setGlobalNotice('Cleared local preferences, AI memory, and cached offline vaults.')
            }
          />
        )}

        {isAdmin && activeTab === 'admin' && (
          <Suspense fallback={null}>
            <AdminSettlements
              isAdmin={isAdmin}
              adminEmail={security?.email || user.email || ''}
              commissions={commissions}
              withdrawals={withdrawals}
              paypalPayouts={paypalPayouts}
              businesses={businesses}
              bookings={bookings}
              onVerifyPartner={handleVerifyPartner}
              onTogglePartnerPayout={handleTogglePartnerPayout}
              savedMpesaPhone={security?.mpesaPhone || ''}
              savedPaypalEmail={activeOwnerPaypalEmail}
              upgradePayoutChannel={activeUpgradeChannel}
              autoSettleAllOwnerRevenue={autoSettleAllOwnerRevenue}
              onToggleAutoSettleAll={handleToggleAutoSettleAll}
              language={language}
              twoFactorEnabled={Boolean(security?.twoFactorEnabled)}
              isOnline={isOnline}
              pendingAdminOfflineUsd={pendingOfflineTotals.adminSettlementUsd}
              onRequire2fa={handleRequire2fa}
              onRecordAppDownload={handleRecordAppDownload}
              onWithdrawMpesa={handleWithdrawMpesa}
              onWithdrawPayPal={handleWithdrawPayPal}
              onQueueOfflineAdminWithdraw={handleQueueOfflineAdminWithdraw}
              onSaveMpesaPhone={handleSaveMpesaPhone}
              onSaveMpesaConfig={isAdmin ? handleSaveMpesaConfig : undefined}
              onSavePayPalConfig={handleSavePayPalConfig}
              auditLogs={ownerAuditLogs}
              moderationReports={moderationReports}
              featureSwitches={featureSwitches}
              newDeviceAlert={newDeviceAlert}
              onDismissDeviceAlert={() => setNewDeviceAlert(null)}
              onToggleFeatureSwitch={handleToggleFeatureSwitch}
              onResolveModerationReport={handleResolveModerationReport}
              onSecuritySettingsUpdated={() => void refreshSessionRole(auth.currentUser)}
            />
          </Suspense>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-orange-200/70 dark:border-orange-500/20 bg-white/90 dark:bg-black/85 backdrop-blur-sm py-6 mt-12 pb-24 md:pb-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-neutral-500 dark:text-neutral-400">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-4 text-center sm:text-left">
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">NaviaGlobal</span>
            <span className="hidden sm:inline">·</span>
            <span>Global Hospitality, Navigation, Aviation &amp; Settlement Platform</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs">
            <button
              type="button"
              onClick={() => setLegalDocModal('terms')}
              className="hover:text-orange-600 dark:hover:text-orange-400 transition-colors cursor-pointer"
            >
              Terms of Service
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setLegalDocModal('privacy')}
              className="hover:text-orange-600 dark:hover:text-orange-400 transition-colors cursor-pointer"
            >
              Privacy Policy
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setLegalDocModal('refunds')}
              className="hover:text-orange-600 dark:hover:text-orange-400 transition-colors cursor-pointer"
            >
              Refund &amp; Escrow
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setLegalDocModal('support')}
              className="hover:text-orange-600 dark:hover:text-orange-400 transition-colors cursor-pointer"
            >
              24/7 Global Desk
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => setPartnerOnboardingOpen(true)}
              className="text-[#0D9488] font-semibold hover:underline cursor-pointer"
            >
              List Your Service
            </button>
          </div>

          <div className="text-[11px] text-neutral-400 dark:text-neutral-500">
            Signed in as {user.email}
          </div>
        </div>
      </footer>

      {/* Mobile Primary Bottom Navigation */}
      <MobileBottomNav
        activeTab={activeTab}
        isBookingsModalOpen={bookingsModalOpen}
        isSosModalOpen={rescueOpen}
        bookingsCount={bookings.filter((b) => b.status !== 'cancelled').length}
        unreadMessagesCount={unreadMessagesCount}
        onSelectHome={() => {
          setBookingsModalOpen(false);
          setRescueOpen(false);
          setActiveTab('home');
        }}
        onSelectExplore={() => {
          setBookingsModalOpen(false);
          setRescueOpen(false);
          setActiveTab('explore');
        }}
        onSelectAiGuide={() => {
          setBookingsModalOpen(false);
          setRescueOpen(false);
          setActiveTab('aiguide');
        }}
        onSelectPlan={() => {
          setBookingsModalOpen(false);
          setRescueOpen(false);
          setActiveTab('mytrips');
        }}
        onSelectMap={() => {
          setBookingsModalOpen(false);
          setRescueOpen(false);
          setActiveTab('maps');
        }}
        onSelectMessages={() => {
          setBookingsModalOpen(false);
          setRescueOpen(false);
          setActiveTab('messages');
        }}
        onSelectBookings={() => {
          setRescueOpen(false);
          setBookingsModalOpen(true);
        }}
        onSelectSafety={() => {
          setBookingsModalOpen(false);
          setRescueOpen(true);
        }}
        onSelectProfile={() => {
          setBookingsModalOpen(false);
          setRescueOpen(false);
          setActiveTab('profile');
        }}
      />

      {/* Modals & Drawers */}
      <BookingsManagerModal
        open={bookingsModalOpen}
        onClose={() => setBookingsModalOpen(false)}
        bookings={bookings}
        onCancelBooking={handleCancelBooking}
        onMarkCheckInVerified={handleVerifyCheckInBooking}
        onGuaranteeClaim={handleGuaranteeNoShowClaim}
        onOpenVerifiedReview={(booking) => {
          setBookingsModalOpen(false);
          setActiveTab(booking.partnerId ? 'business' : 'history');
        }}
      />

      {featureSwitches.aiConcierge && (
        <AiConciergeDrawer
          open={conciergeOpen}
          onOpen={() => setConciergeOpen(true)}
          onClose={() => setConciergeOpen(false)}
          selectedCityId={selectedCityId}
          languageName={langObj.label}
          isOnline={isOnline}
          offlineMapsCount={offlineMapsStats.savedMapsCount}
          queuedWithdrawalsUsd={pendingOfflineTotals.walletExternalUsd}
          subscriptionTier={profile?.subscriptionTier || 'free'}
          walletBalanceUsd={profile?.walletBalanceUsd}
          savingsBalanceUsd={profile?.savingsBalanceUsd}
          bookingsCount={bookings.length}
          activeTimersCount={activities.filter((a) => a.status === 'active').length}
          currentTab={activeTab}
          budgets={budgets}
          onNavigateTab={(tab) => {
            setActiveTab(tab);
            setConciergeOpen(false);
          }}
          onOpenRescue={() => {
            setConciergeOpen(false);
            setRescueOpen(true);
          }}
        />
      )}

      <RescueSosModal
        open={rescueOpen}
        onClose={() => setRescueOpen(false)}
        selectedCityId={selectedCityId}
        userId={user.uid}
        travelDocuments={travelDocuments}
        travelerName={profile?.displayName || user.displayName || 'Traveler'}
        activeBookingSummary={bookings.find((b) => b.status === 'confirmed')?.itemTitle || ''}
        activeShareUrl={activeTripShare?.url || null}
        activeShareToken={activeTripShare?.token || null}
        safetySession={safetyCheckIn}
        onShareLinkCreated={(tok, url) => setActiveTripShare({ token: tok, url })}
        onShareLinkRevoked={() => setActiveTripShare(null)}
        onStartSafetyCheckIn={startSafetyCheckIn}
        onConfirmSafeCheckIn={handleConfirmSafetyOkay}
      />

      <SafetyCheckInPromptModal
        session={safetyCheckIn}
        trustedContactName={
          typeof window !== 'undefined'
            ? sessionStorage.getItem('vg_sos_contact_name') || 'Emergency Contact'
            : 'Emergency Contact'
        }
        trustedContactPhone={
          typeof window !== 'undefined'
            ? sessionStorage.getItem('vg_sos_contact_phone') || ''
            : ''
        }
        activeShareUrl={activeTripShare?.url || null}
        onConfirmOkay={handleConfirmSafetyOkay}
        onSnoozeTenMins={() => {
          setSafetyCheckIn((prev) =>
            prev
              ? {
                  ...prev,
                  state: 'armed',
                  checkInAtMs: Date.now() + 10 * 60 * 1000,
                }
              : null
          );
          setGlobalNotice('Safety Check-In snoozed for 10 minutes.');
        }}
        onEscalateNow={handleEscalateSafetyCheckIn}
        onDismissResolved={() => setSafetyCheckIn(null)}
        onOpenSosModal={() => setRescueOpen(true)}
      />

      <AddMoneyModal
        open={addMoneyOpen}
        onClose={() => {
          setAddMoneyOpen(false);
          setAddMoneyInitialMethod(undefined);
        }}
        currentWalletUsd={profile?.walletBalanceUsd ?? 0}
        currentSavingsUsd={profile?.savingsBalanceUsd ?? 0}
        defaultMpesaPhone={security?.mpesaPhone || ''}
        defaultPaypalEmail={user.email || ''}
        initialMethod={addMoneyInitialMethod}
        twoFactorEnabled={Boolean(security?.twoFactorEnabled)}
        onRequire2fa={handleRequire2fa}
        onDepositWallet={handleDepositWallet}
      />

      <CurrencyConverterModal
        open={currencyOpen}
        onClose={() => setCurrencyOpen(false)}
        selectedCityId={selectedCityId}
        walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
      />

      <LanguageTranslatorModal
        open={translatorOpen}
        onClose={() => setTranslatorOpen(false)}
        selectedCityId={selectedCityId}
        appLanguageName={langObj.label}
      />

      <WorldClockModal
        open={worldTimeOpen}
        onClose={() => setWorldTimeOpen(false)}
        selectedCityId={selectedCityId}
        onSelectCity={handleSelectCity}
      />

      <Security2faModal
        open={securityModalOpen}
        mode={securityMode}
        actionLabel={challengeLabel}
        email={security?.email || user.email || ''}
        twoFactorEnabled={Boolean(security?.twoFactorEnabled)}
        totpSecret={security?.totpSecret || ''}
        mpesaPhone={security?.mpesaPhone || ''}
        defaultTwoStepChannel={sessionRole?.twoStepChannel || 'email'}
        onClose={() => setSecurityModalOpen(false)}
        onSaveSecurity={handleSaveSecurity}
        onChallengePassed={pendingAction || undefined}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        offlineModeEnabled={offlineModeEnabled}
        onToggleOfflineMode={handleToggleOfflineMode}
        offlineCache={offlineCache}
        offlineCacheBytes={offlineCacheBytes}
        savedMapsCount={offlineMapsStats.savedMapsCount}
        savedRoutesCount={offlineMapsStats.savedRoutesCount}
        offlineMapsBytes={offlineMapsStats.offlineMapsBytes}
        isOnline={isOnline}
        onRefreshOfflineCache={handleRefreshOfflineCache}
        onClearOfflineCache={handleClearOfflineCache}
        onOpenOfflineVault={() => {
          setSettingsOpen(false);
          setOfflineVaultOpen(true);
        }}
        onSaveAllOfflineMaps={handleSaveAllOfflineMaps}
        onOpenOfflineMaps={() => {
          setSettingsOpen(false);
          handleOpenOfflineMap(selectedCityId);
        }}
        language={language}
        onChangeLanguage={handleChangeLanguage}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        twoFactorEnabled={Boolean(security?.twoFactorEnabled)}
        onOpenSecuritySettings={() => {
          setSecurityMode('manage');
          setChallengeLabel(undefined);
          setPendingAction(null);
          setSecurityModalOpen(true);
        }}
        paymentPinEnabled={Boolean(security?.paymentPinEnabled)}
        onOpenPinPasswordModal={openPinPasswordModal}
        savedMpesaPhone={security?.mpesaPhone || ''}
        onOpenMpesaConnect={() => setMpesaConnectOpen(true)}
        savedPaypalEmail={isAdmin ? security?.paypalEmail || '' : ''}
        upgradePayoutChannel={activeUpgradeChannel}
        onOpenPayPalConnect={() => setPaypalConnectOpen(true)}
        accessibilityPrefs={profile?.accessibilityPrefs}
        onUpdateAccessibilityPrefs={handleUpdateAccessibilityPrefs}
        onExportUserData={handleExportUserData}
        onDeleteUserAccountData={handleDeleteUserAccountData}
      />

      <MpesaConnectModal
        open={mpesaConnectOpen}
        onClose={() => setMpesaConnectOpen(false)}
        savedPhone={security?.mpesaPhone || ''}
        isAdmin={isAdmin}
        upgradePayoutChannel={activeUpgradeChannel}
        autoSettleAllOwnerRevenue={autoSettleAllOwnerRevenue}
        onToggleAutoSettleAll={isAdmin ? handleToggleAutoSettleAll : undefined}
        onSavePhone={handleSaveMpesaPhone}
        onSaveMpesaConfig={isAdmin ? handleSaveMpesaConfig : undefined}
        onTopUpWithMpesa={() => {
          setAddMoneyInitialMethod('mpesa');
          setAddMoneyOpen(true);
        }}
      />

      <PayPalConnectModal
        open={paypalConnectOpen}
        onClose={() => setPaypalConnectOpen(false)}
        savedPaypalEmail={isAdmin ? security?.paypalEmail || '' : ''}
        upgradePayoutChannel={activeUpgradeChannel}
        isAdmin={isAdmin}
        onSavePayPalConfig={handleSavePayPalConfig}
      />

      <OfflineVaultModal
        open={offlineVaultOpen}
        onClose={() => setOfflineVaultOpen(false)}
        isOnline={isOnline}
        cacheOverride={offlineCache}
        onOpenOfflineMap={handleOpenOfflineMap}
        walletBalanceUsd={profile?.walletBalanceUsd}
        savingsBalanceUsd={profile?.savingsBalanceUsd}
        defaultMpesaPhone={security?.mpesaPhone || ''}
        defaultPaypalEmail={security?.email || user.email || ''}
        offlineWithdrawals={offlineWithdrawals}
        pendingWalletExternalUsd={pendingOfflineTotals.walletExternalUsd}
        onQueueOfflineWithdrawal={handleWithdrawWallet}
        onCancelOfflineWithdrawal={handleCancelOfflineWithdrawal}
        travelDocuments={travelDocuments}
        onOpenDocVault={() => setActiveTab('vault')}
      />

      <SecurityPinPasswordModal
        open={pinPasswordModalOpen}
        initialTab={pinPasswordInitialTab}
        uid={user.uid}
        displayName={profile?.displayName || user.displayName || 'Traveler'}
        email={security?.email || user.email || ''}
        emailVerified={Boolean(user.emailVerified)}
        providerLabel={
          user.providerData?.[0]?.providerId === 'google.com'
            ? 'Google Sign-In'
            : user.providerData?.[0]?.providerId || 'Firebase Auth'
        }
        paymentPinEnabled={Boolean(security?.paymentPinEnabled)}
        hasPaymentPin={Boolean(security?.paymentPinHash)}
        storedPinHash={security?.paymentPinHash || ''}
        pinUpdatedAtMs={security?.pinUpdatedAtMs}
        hasAccountPassword={Boolean(security?.accountPasswordHash)}
        storedPasswordHash={security?.accountPasswordHash || ''}
        passwordUpdatedAtMs={security?.passwordUpdatedAtMs}
        biometricEnabled={Boolean(security?.biometricEnabled)}
        biometricCredentials={security?.biometricCredentials || []}
        appLockTimeout={profile?.appLockTimeout || 'off'}
        onClose={() => setPinPasswordModalOpen(false)}
        onSaveCredentials={handleSavePinPasswordCredentials}
        onSaveAppLockTimeout={handleSaveAppLockTimeout}
        onGoogleReauthVerify={handleGoogleReauthVerify}
      />

      <PaymentPinChallengeModal
        open={Boolean(pinChallengeState)}
        request={pinChallengeState?.request || null}
        storedPinHash={security?.paymentPinHash || ''}
        biometricEnabled={Boolean(security?.biometricEnabled)}
        biometricCredentials={security?.biometricCredentials || []}
        onConfirmSuccess={() => {
          const resolveFn = pinChallengeState?.resolve;
          setPinChallengeState(null);
          resolveFn?.(true);
        }}
        onCancel={() => {
          const resolveFn = pinChallengeState?.resolve;
          setPinChallengeState(null);
          resolveFn?.(false);
        }}
        onOpenManagePin={() => {
          openPinPasswordModal('pin');
        }}
      />

      {pageHidden && user && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[85] bg-neutral-950/90 backdrop-blur-2xl flex items-center justify-center p-6"
        >
          <div className="text-center space-y-2 text-white">
            <Lock className="w-8 h-8 text-orange-400 mx-auto" />
            <div className="font-display text-base font-bold">
              NaviaGlobal Privacy Shield Active
            </div>
            <div className="text-xs text-neutral-400">
              Wallet balances &amp; personal credentials hidden while switched away.
            </div>
          </div>
        </div>
      )}

      <PartnerOnboardingModal
        open={partnerOnboardingOpen}
        onClose={() => setPartnerOnboardingOpen(false)}
        currentUserUid={user.uid}
        currentUserName={profile?.displayName || user.displayName || 'Partner'}
        currentUserEmail={user.email || ''}
        defaultMpesaPhone={security?.mpesaPhone || ''}
        selectedCityId={selectedCityId}
        onCompleteListing={async (payload) => {
          await handleCreateBusiness({
            companyName: payload.companyName,
            category: payload.category,
            cityId: payload.cityId,
            tagline: payload.tagline,
            description: payload.description,
            contactEmail: payload.contactEmail,
            contactPhone: payload.contactPhone,
            coverImageKey: 'hotel_lobby',
            listingPriceUsd: payload.listingPriceUsd,
            termsAccepted: true,
            availabilityOpen: true,
          });
          setPartnerOnboardingOpen(false);
        }}
      />

      <LegalTrustModals
        openDoc={legalDocModal}
        onClose={() => setLegalDocModal(null)}
        onOpenLiveConcierge={() => {
          setLegalDocModal(null);
          handleOpenTravelerFeature('human_concierge');
        }}
        onOpenRescue={() => {
          setLegalDocModal(null);
          setRescueOpen(true);
        }}
      />

      <AppLockOverlay
        locked={appLocked}
        userEmail={security?.email || user.email || ''}
        displayName={profile?.displayName || user.displayName || 'Traveler'}
        biometricEnabled={Boolean(security?.biometricEnabled)}
        biometricCredentials={security?.biometricCredentials || []}
        hasPaymentPin={Boolean(security?.paymentPinHash)}
        storedPinHash={security?.paymentPinHash || ''}
        hasAccountPassword={Boolean(security?.accountPasswordHash)}
        storedPasswordHash={security?.accountPasswordHash || ''}
        onUnlock={() => setAppLocked(false)}
        onGoogleReauthUnlock={handleGoogleReauthVerify}
        onOpenSecuritySettings={(tab) => openPinPasswordModal(tab || 'pin')}
        onSignOut={handleSignOut}
      />
      </div>
    </GlobalPreferencesProvider>
  );
}
