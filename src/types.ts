export type ThemeMode = 'light' | 'dark';

export type SubscriptionTier = 'free' | 'plus' | 'vip';
export type BillingCycle = 'monthly' | 'annual';

export type PaymentMethodType =
  | 'wallet'
  | 'paypal'
  | 'visa'
  | 'mastercard'
  | 'apple_pay'
  | 'google_pay'
  | 'mpesa'
  | 'mtn_airtel_money'
  | 'upi'
  | 'alipay'
  | 'wechat_pay'
  | 'bank'
  | 'card_mpesa';

export type BookingCategory =
  | 'stay'
  | 'taxi'
  | 'car_hire'
  | 'flight'
  | 'helicopter'
  | 'travel_pass'
  | 'photographer';

export type StaySubtype = 'Airbnb' | 'Penthouse' | 'House' | 'Hotel';

export type AppLockTimeout = 'off' | 'immediately' | '1m' | '5m';

export interface BiometricCredentialRecord {
  id: string;
  publicKeySpkiB64: string;
  deviceLabel: string;
  createdAtMs: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  preferredLanguage: string;
  preferredTheme: ThemeMode;
  currentCityId: string;
  walletBalanceUsd: number;
  savingsBalanceUsd: number;
  lastYieldClaimMs?: number;
  subscriptionTier?: SubscriptionTier;
  subscriptionBillingCycle?: BillingCycle;
  subscriptionExpiresAtMs?: number;
  hotelInsiderExpiresAtMs?: number;
  subscriptionAutoRenew?: boolean;
  offlineModeEnabled?: boolean;
  rewardsPoints?: number;
  referralCode?: string;
  referredByCode?: string;
  referralCreditsUsd?: number;
  hideBalances?: boolean;
  dailySpendLimitUsd?: number;
  lowBalanceAlertUsd?: number;
  appLockTimeout?: AppLockTimeout;
  lastKnownDeviceLabel?: string;
  accessibilityPrefs?: {
    largeText?: boolean;
    highContrast?: boolean;
    audioBlindMode?: boolean;
  };
}

export interface UserPrivateSecurity {
  uid: string;
  email: string;
  twoFactorEnabled: boolean;
  totpSecret: string;
  mpesaPhone?: string;
  paypalEmail?: string;
  upgradePayoutChannel?: 'paypal' | 'mpesa';
  paymentPinEnabled?: boolean;
  paymentPinHash?: string;
  pinUpdatedAtMs?: number;
  accountPasswordHash?: string;
  passwordUpdatedAtMs?: number;
  biometricEnabled?: boolean;
  biometricCredentials?: BiometricCredentialRecord[];
}

export type UserRoleMode = 'tourist' | 'partner' | 'admin';

export type InclusiveFilterKey =
  | 'wheelchair'
  | 'family'
  | 'halal'
  | 'vegan'
  | 'senior';

export type PaymentAcceptanceMethod = 'card' | 'mpesa' | 'cash';

export type CommissionCategoryKey =
  | 'tours_activities'
  | 'accommodation'
  | 'transport_drivers'
  | 'restaurants_experiences'
  | 'park_attraction_tickets'
  | 'photographers_studios';

export interface BookingRecord {
  id: string;
  userId: string;
  category: BookingCategory;
  itemTitle: string;
  placeName: string;
  city: string;
  country: string;
  placePhone: string;
  amountUsd: number;
  commissionUsd: number;
  status: 'confirmed' | 'completed' | 'cancelled';
  checkInDate: string;
  createdAtMs: number;
  bookingCode?: string;
  partnerId?: string;
  partnerShareUsd?: number;
  commissionRatePct?: number;
  cancellationPolicy?: string;
  checkedInAtMs?: number;
  refundedAtMs?: number;
  payoutStatus?: 'pending' | 'paid';
  flightNumber?: string;
  flightDelayMins?: number;
  installmentPlan?: 'full' | '3-pay';
  partnerBehaviorRating?: number;
  partnerBehaviorNote?: string;
  escrowStatus?: 'held' | 'released' | 'refunded' | 'rebooked';
  escrowReleasedAtMs?: number;
  voyaVerified?: boolean;
  guaranteeClaimStatus?: 'none' | 'refunded' | 'rebooked';
  guaranteeNote?: string;
  rebookedFromBookingId?: string;
  isLateOrRiskyRoute?: boolean;
  startTimestampMs?: number;
  endTimestampMs?: number;
}

export interface PlaceTransactionRecord {
  id: string;
  userId: string;
  type:
    | 'place_payment'
    | 'wallet_deposit'
    | 'savings_transfer'
    | 'yield_payout'
    | 'subscription_payment'
    | 'addon_purchase'
    | 'cashback_reward'
    | 'booking_refund'
    | 'referral_reward'
    | 'conservation_donation'
    | 'gift_voucher'
    | 'guide_tip'
    | 'points_conversion';
  merchantOrPlace: string;
  city: string;
  amountUsd: number;
  direction: 'debit' | 'credit';
  reference: string;
  notes: string;
  createdAtMs: number;
}

export interface TourActivityRecord {
  id: string;
  userId: string;
  title: string;
  locationName: string;
  durationMinutes: number;
  targetTimestampMs: number;
  status: 'active' | 'paused' | 'completed';
}

export type BudgetCategoryKey =
  | 'lodging'
  | 'transport'
  | 'aviation'
  | 'dining'
  | 'activities';

export interface TripBudgetRecord {
  id: string;
  userId: string;
  categoryKey: BudgetCategoryKey;
  label: string;
  limitUsd: number;
  manualSpentUsd: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminCommissionRecord {
  id: string;
  sourceType:
    | 'booking_commission'
    | 'app_download_referral'
    | 'subscription_revenue'
    | 'addon_purchase';
  sourceSite: string;
  bookingTitle: string;
  payerUid: string;
  grossAmountUsd: number;
  commissionUsd: number;
  status: 'credited' | 'settled' | 'reversed';
  createdAtMs: number;
  commissionCategory?: CommissionCategoryKey;
  partnerId?: string;
  bookingId?: string;
}

export interface MpesaWithdrawalRecord {
  id: string;
  adminUid: string;
  mpesaNumber: string;
  amountUsd: number;
  amountKes: number;
  receiptCode: string;
  status: 'processing' | 'completed';
  createdAtMs: number;
}

export interface PayPalPayoutRecord {
  id: string;
  adminUid: string;
  paypalEmail: string;
  amountUsd: number;
  receiptCode: string;
  sourceTitle: string;
  mode: 'paypal_live' | 'paypal_sandbox' | 'local_validation';
  status: 'processing' | 'completed';
  createdAtMs: number;
}

export interface EmergencyHospitalItem {
  name: string;
  phone: string;
  district: string;
  open24h: boolean;
}

export interface EmergencyDirectory {
  country: string;
  police: string;
  ambulance: string;
  fire: string;
  touristPolice: string;
  embassySupport: string;
  safetyNote: string;
  hospitals?: EmergencyHospitalItem[];
}

export interface CityHub {
  id: string;
  city: string;
  country: string;
  region: string;
  center: { lat: number; lng: number };
  knownFor: string;
  highlights: string[];
  currency: string;
  bestSeason: string;
  localCustoms: string;
  emergency: EmergencyDirectory;
}

export interface StayListing {
  id: string;
  cityId: string;
  city: string;
  country: string;
  subtype: StaySubtype;
  title: string;
  neighborhood: string;
  nightlyUsd: number;
  commissionRate: number;
  rating: number;
  guests: number;
  bedrooms: number;
  phone: string;
  image: string;
  coordinates: { lat: number; lng: number };
  amenities: string[];
  originalNightlyUsd?: number;
  flashDropActive?: boolean;
}

export type HotelTier = '5-Star Luxury' | 'Boutique' | 'Resort & Spa' | 'Business';

export interface HotelListing {
  id: string;
  cityId: string;
  city: string;
  country: string;
  neighborhood: string;
  name: string;
  brand: string;
  tier: HotelTier;
  starRating: 4 | 5;
  reviewScore: number;
  reviewCount: number;
  baseNightlyUsd: number;
  originalNightlyUsd?: number;
  flashDropActive?: boolean;
  commissionRate: number;
  phone: string;
  image: string;
  coordinates: { lat: number; lng: number };
  checkInTime: string;
  checkOutTime: string;
  highlights: string[];
  amenities: string[];
  freeCancellation: boolean;
  insiderExclusive?: boolean;
  insiderPerk?: string;
  memberDiscountPct?: number;
}

export interface MobilityListing {
  id: string;
  cityId: string;
  city: string;
  country: string;
  mode: 'taxi' | 'car_hire';
  title: string;
  operator: string;
  vehicleClass: string;
  priceUsd: number;
  unitLabel: string;
  commissionRate: number;
  phone: string;
  image: string;
  coordinates: { lat: number; lng: number };
}

export interface AviationListing {
  id: string;
  cityId: string;
  city: string;
  country: string;
  kind: 'airport' | 'flight' | 'helicopter';
  title: string;
  operatorOrCode: string;
  routeOrTerminal: string;
  priceUsd: number;
  commissionRate: number;
  phone: string;
  image: string;
  coordinates: { lat: number; lng: number };
}

export interface PointOfInterest {
  id: string;
  cityId: string;
  city: string;
  country: string;
  kind: 'tourist_site' | 'education';
  name: string;
  categoryLabel: string;
  description: string;
  phone: string;
  hours: string;
  coordinates: { lat: number; lng: number };
}

export interface AirportHub {
  cityId: string;
  iata: string;
  airportName: string;
  city: string;
  country: string;
  terminal: string;
  phone: string;
  coordinates: { lat: number; lng: number };
}

export interface FlightRoute {
  id: string;
  flightNumber: string;
  airline: string;
  aircraft: string;
  originCityId: string;
  originIata: string;
  originCity: string;
  originCountry: string;
  originTerminal: string;
  originCoords: { lat: number; lng: number };
  destCityId: string;
  destIata: string;
  destCity: string;
  destCountry: string;
  destTerminal: string;
  departureTime: string;
  arrivalTime: string;
  durationLabel: string;
  durationMinutes: number;
  stops: 0 | 1;
  stopNote?: string;
  baseEconomyUsd: number;
  commissionRate: number;
  baggage: string;
  perks: string[];
  airportPhone: string;
  isPrivateJet?: boolean;
  seatsRemaining?: number;
  liveProvider?: string;
  fareLastUpdatedIso?: string;
  bookableOfferId?: string;
}

export type MessageRole =
  | 'stay_host'
  | 'mobility_driver'
  | 'aviation_desk'
  | 'support';

export interface TravelMessageRecord {
  id: string;
  userId: string;
  threadId: string;
  counterpartName: string;
  counterpartRole: MessageRole;
  city: string;
  phone: string;
  sender: 'user' | 'counterpart';
  body: string;
  read: boolean;
  createdAtMs: number;
}

export type CommunityTopic =
  | 'meetup'
  | 'tip'
  | 'ride_share'
  | 'question'
  | 'trip_log';

export interface CommunityPostRecord {
  id: string;
  authorUid: string;
  authorName: string;
  authorPhotoURL?: string;
  cityId: string;
  city: string;
  country: string;
  topic: CommunityTopic;
  title: string;
  body: string;
  meetupSpot?: string;
  hideExactLocation?: boolean;
  visibility: 'public';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface CommunityReplyRecord {
  id: string;
  postId: string;
  authorUid: string;
  authorName: string;
  authorPhotoURL?: string;
  body: string;
  visibility: 'public';
  createdAtMs: number;
}

export interface CommunityLikeRecord {
  uid: string;
  postId: string;
  visibility: 'public';
  createdAtMs: number;
}

export interface LoungeMessageRecord {
  id: string;
  authorUid: string;
  authorName: string;
  authorPhotoURL?: string;
  cityId: string;
  city: string;
  body: string;
  visibility: 'public';
  createdAtMs: number;
}

export type TripIntentType =
  | 'stays'
  | 'mobility'
  | 'flights'
  | 'sightseeing'
  | 'education'
  | 'community'
  | 'business';

export interface TripPlanRecord {
  id: string;
  userId: string;
  cityId: string;
  destinationName: string;
  primaryIntent: TripIntentType;
  intendedActions: string;
  travelDate: string;
  createdAtMs: number;
}

export type VisitedPlaceCategory =
  | 'hotel'
  | 'stay'
  | 'landmark'
  | 'restaurant'
  | 'university'
  | 'transit'
  | 'other';

export interface VisitedPlaceRecord {
  id: string;
  userId: string;
  placeName: string;
  category: VisitedPlaceCategory;
  cityId: string;
  city: string;
  country: string;
  visitedDate: string;
  rating: 1 | 2 | 3 | 4 | 5;
  reviewNote?: string;
  wouldRecommend: boolean;
  bookingId?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type BusinessCategory =
  | 'hotel_resort'
  | 'airline_charter'
  | 'tour_operator'
  | 'car_mobility'
  | 'dining_lounge'
  | 'travel_tech';

export type BusinessImageKey =
  | 'penthouse'
  | 'hotel_lobby'
  | 'hotel_pool'
  | 'safari_villa'
  | 'executive_fleet'
  | 'aviation_heli'
  | 'happy_travelers';

export type BusinessPostKind = 'ad' | 'offer' | 'update';
export type BusinessAdStatus = 'active' | 'paused';
export type BusinessSponsoredTier = 'standard' | 'featured';

export interface BusinessProfileRecord {
  id: string;
  ownerUid: string;
  ownerName: string;
  companyName: string;
  category: BusinessCategory;
  cityId: string;
  city: string;
  country: string;
  tagline: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  websiteUrl?: string;
  coverImageKey: BusinessImageKey;
  visibility: 'public';
  createdAtMs: number;
  updatedAtMs: number;
  verificationStatus?: 'verified' | 'pending';
  termsAccepted?: boolean;
  termsAcceptedAtMs?: number;
  customCommissionRate?: number;
  rating?: number;
  reviewCount?: number;
  payoutStatus?: 'pending' | 'paid';
  listingPriceUsd?: number;
  availabilityOpen?: boolean;
  communityTourismBadge?: boolean;
  communityGivebackNote?: string;
}

export interface BusinessPostRecord {
  id: string;
  businessId: string;
  ownerUid: string;
  companyName: string;
  category: BusinessCategory;
  cityId: string;
  city: string;
  country: string;
  postKind: BusinessPostKind;
  title: string;
  body: string;
  promoCode?: string;
  offerPriceUsd?: number;
  ctaLabel: string;
  imageKey: BusinessImageKey;
  adStatus: BusinessAdStatus;
  sponsoredTier: BusinessSponsoredTier;
  visibility: 'public';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface BusinessCommentRecord {
  id: string;
  postId: string;
  businessId: string;
  ownerUid: string;
  authorUid: string;
  authorName: string;
  authorPhotoURL?: string;
  authorRole: 'traveler' | 'owner';
  rating?: number;
  body: string;
  verifiedBookingId?: string;
  reviewPhotoDataUrl?: string;
  visibility: 'public';
  createdAtMs: number;
}

export interface OfflineCachedFlight {
  id: string;
  category: 'flight' | 'helicopter';
  itemTitle: string;
  placeName: string;
  city: string;
  country: string;
  airportName?: string;
  iata?: string;
  terminal?: string;
  departureTime?: string;
  arrivalTime?: string;
  baggage?: string;
  placePhone: string;
  checkInDate: string;
  amountUsd: number;
  status: string;
}

export interface OfflineCachedLodging {
  id: string;
  itemTitle: string;
  placeName: string;
  addressLine: string;
  neighborhood?: string;
  city: string;
  country: string;
  coordinates?: { lat: number; lng: number };
  checkInTime?: string;
  checkOutTime?: string;
  checkInDate: string;
  placePhone: string;
  amountUsd: number;
  status: string;
}

export interface OfflineCachedTransport {
  id: string;
  category: 'taxi' | 'car_hire' | 'travel_pass';
  itemTitle: string;
  placeName: string;
  city: string;
  country: string;
  placePhone: string;
  checkInDate: string;
  amountUsd: number;
  status: string;
}

export interface OfflineCachedCityGuide {
  id: string;
  city: string;
  country: string;
  currency: string;
  localCustoms: string;
  emergency: EmergencyDirectory;
}

export interface OfflineTravelCache {
  version: 1;
  cachedAtMs: number;
  travelerName: string;
  travelerEmail: string;
  activeCityId: string;
  flights: OfflineCachedFlight[];
  lodging: OfflineCachedLodging[];
  transportAndPasses: OfflineCachedTransport[];
  tripPlans: TripPlanRecord[];
  cityGuides: OfflineCachedCityGuide[];
}

export type OfflinePinKind =
  | 'stay'
  | 'mobility'
  | 'aviation'
  | 'tourist'
  | 'education'
  | 'booked'
  | 'restroom'
  | 'water_refill'
  | 'luggage_locker'
  | 'accessible_entry'
  | 'wifi'
  | 'atm'
  | 'charging';

export interface OfflineMapPin {
  id: string;
  kind: OfflinePinKind;
  title: string;
  subtitle: string;
  phone: string;
  position: { lat: number; lng: number };
  expiresAtMs?: number;
  listingId?: string;
  listingCategory?: 'hotel' | 'stay' | 'mobility' | 'aviation';
  nightlyRateUsd?: number;
  priceUsd?: number;
  ratingLabel?: string;
  neighborhood?: string;
  bookable?: boolean;
}

export interface OfflineCityMapPack {
  version: 1;
  cityId: string;
  city: string;
  country: string;
  currency: string;
  center: { lat: number; lng: number };
  savedAtMs: number;
  pins: OfflineMapPin[];
  emergency: EmergencyDirectory;
}

export interface OfflineSavedRouteStep {
  instruction: string;
  distanceText: string;
}

export interface OfflineSavedRouteLeg {
  mode: 'WALKING' | 'TRANSIT' | 'TWO_WHEELER' | 'DRIVING';
  label: string;
  distanceKm: string;
  durationMins: number;
  fromTitle: string;
  toTitle: string;
}

export interface OfflineSavedRoute {
  id: string;
  cityId: string;
  originLabel: string;
  originCoords: { lat: number; lng: number };
  destLabel: string;
  destCoords: { lat: number; lng: number };
  travelMode: 'DRIVING' | 'WALKING' | 'TRANSIT' | 'TWO_WHEELER';
  distanceKm: string;
  durationMins: number;
  path: Array<{ lat: number; lng: number }>;
  steps: OfflineSavedRouteStep[];
  savedAtMs: number;
  expiresAtMs: number;
  sourceType?: 'google_cached' | 'offline_pack';
  estimatedFareLabel?: string;
  transitSummary?: string;
  legs?: OfflineSavedRouteLeg[];
  waypointPinIds?: string[];
}

export type TravelDocumentType =
  | 'boarding_pass'
  | 'hotel_confirmation'
  | 'hotel_key'
  | 'attraction_ticket'
  | 'transit_ticket'
  | 'travel_insurance'
  | 'passport_id'
  | 'visa_entry';

export interface TravelDocumentRecord {
  id: string;
  userId: string;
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
  createdAtMs: number;
  updatedAtMs: number;
}

export type ChecklistCategory =
  | 'packing'
  | 'pre_flight'
  | 'documents'
  | 'health_safety'
  | 'custom';

export interface TripChecklistItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface TripChecklistRecord {
  id: string;
  userId: string;
  title: string;
  category: ChecklistCategory;
  city: string;
  isReusable: boolean;
  items: TripChecklistItem[];
  timesReused: number;
  notes?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type WifiVenueType =
  | 'cafe'
  | 'airport'
  | 'library'
  | 'hotel_lobby'
  | 'coworking'
  | 'public_square';

export interface WifiHotspotRecord {
  id: string;
  authorUid: string;
  authorName: string;
  cityId: string;
  city: string;
  venueName: string;
  venueType: WifiVenueType;
  ssid: string;
  password: string;
  hasPassword: boolean;
  downloadMbps: number;
  uploadMbps: number;
  pingMs: number;
  lat: number;
  lng: number;
  notes: string;
  isCurated?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface WifiSpeedReportRecord {
  id: string;
  hotspotId: string;
  authorUid: string;
  cityId: string;
  downloadMbps: number;
  uploadMbps: number;
  pingMs: number;
  createdAtMs: number;
}

export interface EsimPlanItem {
  id: string;
  cityId: string;
  regionLabel: string;
  carrier: string;
  dataLabel: string;
  validityDays: number;
  priceUsd: number;
  networkSpeed: '5G' | '4G LTE';
  hotspotAllowed: boolean;
}

export interface TaxFreeBargainItem {
  id: string;
  itemName: string;
  marketName: string;
  currency: string;
  openingAskLocal: number;
  fairMinLocal: number;
  fairMaxLocal: number;
  walkAwayMaxLocal: number;
  tip: string;
}

export interface TaxFreeCityGuide {
  cityId: string;
  country: string;
  taxName: string;
  standardVatPct: number;
  effectiveRefundPct: number;
  minSpendLocal: number;
  currency: string;
  eligibleGoods: string;
  nonEligibleGoods: string;
  steps: string[];
  airportClaimLocations: Array<{
    airportCode: string;
    counterName: string;
    terminalLocation: string;
    hours: string;
  }>;
  bargainCultureSummary: string;
  bargainItems: TaxFreeBargainItem[];
}

export interface SplitGroupRecord {
  id: string;
  userId: string;
  title: string;
  cityId: string;
  baseCurrency: string;
  memberNames: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SplitExpenseRecord {
  id: string;
  userId: string;
  groupId: string;
  title: string;
  category: 'meal' | 'tickets' | 'ride' | 'lodging' | 'shopping' | 'other';
  payerName: string;
  amount: number;
  currency: string;
  usdEquivalent: number;
  participantNames: string[];
  settled: boolean;
  createdAtMs: number;
}

export type CrowdAlertCategory =
  | 'queue'
  | 'closure'
  | 'weather'
  | 'holiday'
  | 'transit';

export type CrowdAlertSeverity = 'info' | 'moderate' | 'high';

export interface CrowdAlertRecord {
  id: string;
  authorUid: string;
  authorName: string;
  cityId: string;
  city: string;
  category: CrowdAlertCategory;
  severity: CrowdAlertSeverity;
  placeName: string;
  headline: string;
  details: string;
  isCurated?: boolean;
  createdAtMs: number;
}

export interface LiveWeatherAlertsResponse {
  cityId: string;
  city: string;
  country: string;
  source: 'live' | 'reference';
  updatedAt: string;
  weather: {
    tempC: number;
    feelsLikeC: number;
    windKmh: number;
    precipMm: number;
    cloudCoverPct: number;
    conditionLabel: string;
    alertLevel: 'clear' | 'advisory' | 'warning';
    advisoryText: string;
    hourlyRainChance: Array<{ hourLabel: string; precipProbPct: number; tempC: number }>;
  };
  holidays: Array<{
    date: string;
    name: string;
    impactNote: string;
  }>;
  crowdIndexPct: number;
  crowdLabel: 'Quiet' | 'Moderate' | 'Busy' | 'Peak Queues';
  queueEstimates: Array<{
    placeName: string;
    waitMinutes: number;
    status: 'Open' | 'Peak Queue' | 'Limited Entry';
    bestWindow: string;
    skipTheLineAvailable?: boolean;
    fastTrackLabel?: string;
    fastTrackPriceUsd?: number;
    lastMinuteSlots?: number;
  }>;
  weatherAlternatives?: Array<{
    outdoorSpot: string;
    indoorAlternative: string;
    category: string;
    triggerCondition: 'rain' | 'heat' | 'wind';
    transitMinutes: number;
    tip: string;
  }>;
}

export interface GeoAudioTourStop {
  id: string;
  cityId: string;
  title: string;
  neighborhood: string;
  eraTag: string;
  durationLabel: string;
  triggerRadiusMeters: number;
  coordinates: { lat: number; lng: number };
  storyScript: string;
  insiderTip: string;
  speechLocale: string;
  historianName?: string;
  historianCredentials?: string;
}

export type SmartItineraryInterest =
  | 'history'
  | 'food'
  | 'nature'
  | 'art'
  | 'markets';

export interface SmartItinerarySpotCatalogItem {
  id: string;
  cityId: string;
  title: string;
  interest: SmartItineraryInterest;
  categoryLabel: string;
  openHour: number;
  closeHour: number;
  durationMins: number;
  isOutdoor: boolean;
  indoorAlternativeTitle?: string;
  indoorAlternativeCoords?: { lat: number; lng: number };
  coordinates: { lat: number; lng: number };
  skipTheLineTip: string;
}

export interface ScheduledItineraryStop {
  id: string;
  title: string;
  categoryLabel: string;
  interest: SmartItineraryInterest;
  startHourDecimal: number;
  endHourDecimal: number;
  durationMins: number;
  transitMinsFromPrev: number;
  distanceKmFromPrev: number;
  openWindowLabel: string;
  isOutdoor: boolean;
  weatherAdjustedTo?: string;
  skipTheLineTip: string;
  coordinates: { lat: number; lng: number };
}

export interface SavedSmartItinerary {
  id: string;
  cityId: string;
  cityName: string;
  dateIso: string;
  startHour: number;
  pace: 'relaxed' | 'balanced' | 'packed';
  interests: SmartItineraryInterest[];
  weatherMode: 'clear' | 'rain' | 'heat';
  stops: ScheduledItineraryStop[];
  updatedAtMs: number;
}

export interface OfflineCityPackMeta {
  cityId: string;
  cityName: string;
  country: string;
  cachedAtMs: number;
  mapPointsCount: number;
  ticketsCount: number;
  itineraryStopsCount: number;
  audioStopsCount: number;
  estimatedBytes: number;
}

export interface TravelJournalEntryRecord {
  id: string;
  userId: string;
  cityId: string;
  city: string;
  country: string;
  title: string;
  entryDate: string;
  sourceType: 'auto_visit' | 'auto_booking' | 'auto_route' | 'auto_stamp' | 'manual';
  placeName: string;
  caption: string;
  highlights: string;
  photoPresetKey: string;
  rating: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type LocalEventType =
  | 'walking_tour'
  | 'festival'
  | 'solo_meetup'
  | 'cultural';

export interface LocalEventRecord {
  id: string;
  authorUid: string;
  authorName: string;
  cityId: string;
  city: string;
  country: string;
  eventType: LocalEventType;
  title: string;
  description: string;
  meetingSpot: string;
  dateLabel: string;
  timeLabel: string;
  maxAttendees: number;
  isFree: boolean;
  soloSafeVerified: boolean;
  isCurated?: boolean;
  coordinates?: { lat: number; lng: number };
  createdAtMs: number;
  updatedAtMs: number;
}

export interface LocalEventRsvpRecord {
  uid: string;
  eventId: string;
  displayName: string;
  createdAtMs: number;
}

export type MpesaToolkitServiceType =
  | 'send_money'
  | 'pay_bill'
  | 'buy_goods'
  | 'pochi'
  | 'airtime'
  | 'agent_withdraw';

export type MpesaFundingSource = 'savings' | 'wallet';

export type AppTab =
  | 'home'
  | 'explore'
  | 'videos'
  | 'search'
  | 'hotels'
  | 'flights'
  | 'maps'
  | 'live_trip'
  | 'safety_alerts'
  | 'aiguide'
  | 'mytrips'
  | 'destination'
  | 'vault'
  | 'fieldkit'
  | 'history'
  | 'messages'
  | 'calls'
  | 'family'
  | 'community'
  | 'experiences'
  | 'creators'
  | 'passport'
  | 'rewards'
  | 'profile'
  | 'privacy'
  | 'business'
  | 'wallet'
  | 'mpesa_pay'
  | 'covered'
  | 'plans'
  | 'global_discover'
  | 'replays'
  | 'layover'
  | 'admin';

export type PassportStampType = 'landmark' | 'dish' | 'trail' | 'quest';

export interface PassportCatalogItem {
  id: string;
  cityId: string;
  stampType: Exclude<PassportStampType, 'quest'>;
  title: string;
  neighborhood: string;
  badgeName: string;
  description: string;
  discountCode?: string;
  discountReward?: string;
  coordinates: { lat: number; lng: number };
}

export interface PassportStampRecord {
  id: string;
  userId: string;
  cityId: string;
  city: string;
  country: string;
  catalogId: string;
  stampType: PassportStampType;
  title: string;
  badgeName: string;
  discountCode?: string;
  earnedAtIso: string;
  createdAtMs: number;
}

export type ScavengerQuestType = 'riddle' | 'photo' | 'trivia';

export interface ScavengerQuestItem {
  id: string;
  cityId: string;
  questType: ScavengerQuestType;
  title: string;
  prompt: string;
  hint: string;
  points: number;
  // For riddle: accepted lowercase keywords; for trivia: options + correctIndex; for photo: target description
  acceptedKeywords?: string[];
  options?: string[];
  correctOptionIndex?: number;
  funFact: string;
  coordinates: { lat: number; lng: number };
}

export interface QuestProgressRecord {
  id: string;
  userId: string;
  cityId: string;
  questId: string;
  questType: ScavengerQuestType;
  title: string;
  completed: boolean;
  answerGiven?: string;
  photoNote?: string;
  pointsEarned: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type EssentialFacilityCategory =
  | 'restroom'
  | 'water_refill'
  | 'luggage_locker'
  | 'accessible_entry'
  | 'wifi'
  | 'atm'
  | 'charging';

export interface EssentialFacilityItem {
  id: string;
  cityId: string;
  category: EssentialFacilityCategory;
  name: string;
  addressHint: string;
  hours: string;
  feeLabel: string;
  wheelchairAccessible: boolean;
  accessNote: string;
  coordinates: { lat: number; lng: number };
}

export type LocalSpotlightCategory = 'local_restaurant' | 'artisan' | 'eco_stay';

export interface LocalSpotlightBusiness {
  id: string;
  cityId: string;
  city: string;
  country: string;
  category: LocalSpotlightCategory;
  name: string;
  neighborhood: string;
  tagline: string;
  description: string;
  sustainabilityBadge: string;
  priceLabel: string;
  rating: number;
  phone: string;
  hours: string;
  locallyOwned: true;
  ecoCertified: boolean;
  coordinates: { lat: number; lng: number };
}

export type DietaryProfileId =
  | 'peanut_nut'
  | 'shellfish_fish'
  | 'dairy_lactose'
  | 'gluten_celiac'
  | 'vegan'
  | 'vegetarian'
  | 'halal'
  | 'kosher'
  | 'medical_anaphylaxis'
  | 'medical_asthma'
  | 'medical_diabetes'
  | 'medical_hospital';

export interface DietaryCardTranslation {
  headline: string;
  statement: string;
  avoidList: string;
}

export interface DietaryCardItem {
  id: DietaryProfileId;
  label: string;
  severity: 'allergy' | 'dietary' | 'religious' | 'medical';
  englishStatement: string;
  translations: Record<string, DietaryCardTranslation>;
}

export interface CityPowerProfile {
  cityId: string;
  plugTypes: string;
  voltage: string;
  frequencyHz: string;
  waterDrinkable: boolean;
  waterNote: string;
  adapterTip: string;
  defaultLocalLangCode: string;
  defaultLocalLangLabel: string;
}

export interface FairPriceLineItem {
  id: string;
  category: 'airport_taxi' | 'street_food' | 'guided_tour' | 'souvenir' | 'sim_data';
  itemLabel: string;
  fairMinUsd: number;
  fairMaxUsd: number;
  touristTrapAskUsd: number;
  bargainingScript: string;
}

export interface FairPriceScamGuide {
  cityId: string;
  city: string;
  country: string;
  localCurrency: string;
  tippingSummary: string;
  scamWarnings: Array<{
    title: string;
    riskLevel: 'high' | 'moderate';
    description: string;
    avoidanceTip: string;
  }>;
  items: FairPriceLineItem[];
}

export interface TransitAppOption {
  appName: string;
  category: 'ride_hail' | 'micromobility' | 'metro_card';
  availabilityNote: string;
  paymentMethods: PaymentAcceptanceMethod[];
  typicalFareUsd: string;
}

export interface TransitMobilityGuide {
  cityId: string;
  city: string;
  tapToPaySupported: boolean;
  localTransitCardName: string;
  cardWhereToBuy: string;
  airportToCenterSummary: string;
  paymentAcceptanceSummary: string;
  routeExamples: Array<{
    id: string;
    fromLabel: string;
    toLabel: string;
    mode: string;
    durationMins: number;
    costMinUsd: number;
    costMaxUsd: number;
    paymentNote: string;
  }>;
  apps: TransitAppOption[];
}

export interface UnescoHeritageSiteItem {
  id: string;
  cityId: string;
  name: string;
  country: string;
  region: string;
  inscribedYear: number;
  lat: number;
  lng: number;
  fact: string;
}

export interface WorldScratchRegion {
  id: string;
  name: string;
  country: string;
  cityId?: string;
  isoCode: string;
  lat: number;
  lng: number;
}

export type PassportOriginCode = 'US' | 'UK' | 'EU' | 'KE' | 'JP' | 'ZA';

export interface EntryRequirementGuide {
  cityId: string;
  destinationCountry: string;
  passportValidityRule: string;
  vaccineRules: string[];
  customsAllowances: string[];
  prohibitedItemsNote: string;
  byOrigin: Record<
    PassportOriginCode,
    {
      visaStatus: 'Visa-Free' | 'eTA / Pre-Auth' | 'e-Visa / On Arrival' | 'Citizen / Domestic';
      maxStayLabel: string;
      feeLabel: string;
      processingNote: string;
    }
  >;
}

export interface AirportArrivalGuide {
  cityId: string;
  airportCode: string;
  airportName: string;
  simCounterLocation: string;
  simFairPriceUsd: string;
  fxAtmAdvice: string;
  officialTransportOptions: Array<{
    mode: string;
    pickupPoint: string;
    fairFareRange: string;
    durationMins: string;
    avoidTrapNote: string;
  }>;
}

export interface WildlifeSightingRecord {
  id: string;
  authorUid: string;
  authorName: string;
  authorRole: 'ranger' | 'guide' | 'traveler';
  cityId: string;
  city: string;
  species: string;
  locationZone: string;
  countObserved: number;
  notes: string;
  safetyTip: string;
  observedAtLabel: string;
  lat: number;
  lng: number;
  isCurated?: boolean;
  createdAtMs: number;
}

export interface ExclusiveDealItem {
  id: string;
  cityId: string;
  city: string;
  partnerName: string;
  title: string;
  description: string;
  categoryLabel: string;
  originalPriceUsd: number;
  dealPriceUsd: number;
  expiresWindow: string;
  spotsLeft: number;
  imageSrc: string;
  communityGiveback?: string;
}

export interface SouvenirProductItem {
  id: string;
  cityId: string;
  city: string;
  country: string;
  title: string;
  makerCoop: string;
  artisanStory: string;
  fairPriceUsd: number;
  localRefPrice: string;
  communityImpactNote: string;
  imageSrc: string;
}

export type LostFoundItemKind = 'passport' | 'phone' | 'bag';

export interface LostFoundPlaybook {
  kind: LostFoundItemKind;
  title: string;
  urgencySummary: string;
  steps: Array<{
    stepTitle: string;
    detail: string;
    citySpecificTip?: boolean;
  }>;
}

export interface VerifiedGuideDriverItem {
  id: string;
  cityId: string;
  city: string;
  country: string;
  role: 'driver' | 'guide' | 'ranger' | 'rental_operator';
  name: string;
  badgeCode: string;
  licenseNumber: string;
  languages: string[];
  vehicleOrSpecialty: string;
  plateOrAccreditation: string;
  flatAirportPickupUsd?: number;
  hourlyRateUsd: number;
  rating: number;
  completedTrips: number;
  womenSafeVerified: boolean;
  flightSyncSupported: boolean;
  phone: string;
}

export interface LivePriceReportRecord {
  id: string;
  authorUid: string;
  authorName: string;
  cityId: string;
  city: string;
  category: 'taxi' | 'food' | 'tour' | 'souvenir' | 'sim' | 'ticket';
  itemName: string;
  paidUsd: number;
  localPriceLabel: string;
  verdict: 'fair' | 'bargain' | 'overcharged';
  notes: string;
  createdAtMs: number;
}

export interface ParkPermitFeeGuide {
  id: string;
  cityId: string;
  parkName: string;
  gateHours: string;
  citizenAdultUsd: number;
  residentAdultUsd: number;
  nonResidentAdultUsd: number;
  childDiscountPct: number;
  vehicleFeeUsd: number;
  permitNote: string;
}

export interface BestMonthPlanEntry {
  cityId: string;
  months: Array<{
    month: string;
    weatherScore: number;
    crowdLevel: 'Low' | 'Moderate' | 'Peak';
    priceLevel: 'Value' | 'Balanced' | 'High';
    highlightEvent: string;
    weatherSummary: string;
  }>;
  sunriseLocal: string;
  sunsetLocal: string;
  goldenHourEvening: string;
  jetLagFromUtcHours: number;
  officialAdvisoryLevel: string;
  selfDriveSummary: string;
  fuelPricePerLiterUsd: number;
  borderCheckpointNote: string;
  healthNatureAlerts: Array<{
    topic: string;
    severity: 'Watch' | 'Advisory';
    advice: string;
  }>;
  embassyPhone: string;
  touristPolicePhone: string;
  pharmacy24h: string;
  clinicDoctorOnCall: string;
}

export interface CommunityStoryRecord {
  id: string;
  authorUid: string;
  authorName: string;
  authorPhotoURL?: string;
  cityId: string;
  city: string;
  caption: string;
  badgeText?: string;
  gradientKey: 'sunset' | 'emerald' | 'midnight' | 'amber' | 'ocean';
  expiresAtMs: number;
  visibility: 'public';
  createdAtMs: number;
}

export interface OwnerAuditLogRecord {
  id: string;
  adminUid: string;
  actionType:
    | 'payout'
    | 'partner_verify'
    | 'moderation'
    | 'feature_switch'
    | 'security_alert'
    | 'config_change';
  summary: string;
  targetId?: string;
  deviceLabel?: string;
  createdAtMs: number;
}

export interface ModerationReportRecord {
  id: string;
  reporterUid: string;
  reporterName: string;
  targetType: 'community_post' | 'user_account';
  targetId: string;
  targetAuthorUid: string;
  targetAuthorName: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAtMs: number;
}

export type FeatureSwitchKey =
  | 'aiConcierge'
  | 'communityStories'
  | 'groupSplitter'
  | 'offlineWithdrawals'
  | 'worldTimeBar'
  | 'compassWayfinder'
  | 'liveTripTracker'
  | 'dangerZoneAlerts'
  | 'aiTripPlanner'
  | 'familyWalletHub'
  | 'inAppCalls'
  | 'localExperiences'
  | 'creatorDiaries'
  | 'communityFundImpact'
  | 'corporateWeddings'
  | 'hotelEmbedWidget'
  | 'messageCenter'
  | 'payInChat'
  | 'travelVault';

export type FeatureSwitchesState = Record<FeatureSwitchKey, boolean>;

export interface DestinationWeatherForecastData {
  cityId: string;
  city: string;
  country: string;
  source: 'live' | 'fallback';
  provider: string;
  timezone: string;
  timezoneAbbreviation: string;
  fetchedAt: string;
  current: {
    tempC: number;
    feelsLikeC: number;
    humidityPct: number;
    windKmh: number;
    precipMm: number;
    cloudCoverPct: number;
    weatherCode: number;
    conditionLabel: string;
    isDay: boolean;
    uvIndexMax: number;
  };
  hourly: Array<{
    isoTime: string;
    hourLabel: string;
    tempC: number;
    feelsLikeC: number;
    precipProbPct: number;
    windKmh: number;
    weatherCode: number;
    conditionLabel: string;
    uvIndex: number;
  }>;
  daily: Array<{
    dateIso: string;
    dayLabel: string;
    tempMinC: number;
    tempMaxC: number;
    precipProbMaxPct: number;
    precipSumMm: number;
    windMaxKmh: number;
    uvIndexMax: number;
    weatherCode: number;
    conditionLabel: string;
    sunrise: string;
    sunset: string;
    outfitHint: string;
  }>;
  clothingSuggestions: {
    headline: string;
    summary: string;
    tempSwingNote: string;
    essentials: Array<{
      category: string;
      item: string;
      reason: string;
    }>;
  };
}

export type PriceAlertListingType = 'hotel' | 'stay';

export interface PriceAlertRecord {
  id: string;
  userId: string;
  listingId: string;
  listingType: PriceAlertListingType;
  listingTitle: string;
  cityId: string;
  city: string;
  baselinePriceUsd: number;
  currentPriceUsd: number;
  targetPriceUsd: number;
  active: boolean;
  triggered: boolean;
  triggeredAtMs?: number;
  dismissedAlert?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export type DangerSeverity = 'caution' | 'warning' | 'avoid';

export interface DangerZoneRecord {
  id: string;
  cityId: string;
  title: string;
  areaName: string;
  severity: DangerSeverity;
  sourceName: string;
  sourceType: 'government' | 'police' | 'partner' | 'verified_traveler';
  updatedDate: string;
  description: string;
  saferAlternative: string;
  timeRule: 'all_hours' | 'after_dark' | 'rush_hour';
  coords: { lat: number; lng: number };
  radiusMeters: number;
  active: boolean;
}

export interface HazardReportRecord {
  id: string;
  cityId: string;
  reporterUid: string;
  reporterName: string;
  title: string;
  areaName: string;
  severity: DangerSeverity;
  description: string;
  status: 'pending' | 'verified' | 'dismissed';
  createdAtMs: number;
}

export interface DisputeCaseRecord {
  id: string;
  bookingId: string;
  bookingTitle: string;
  partnerName: string;
  city: string;
  travelerUid: string;
  travelerName: string;
  amountUsd: number;
  reason: string;
  status: 'open' | 'refunded' | 'rebooked' | 'rejected';
  resolutionNote?: string;
  messages: Array<{
    id: string;
    senderRole: 'traveler' | 'partner' | 'admin';
    senderName: string;
    text: string;
    createdAtMs: number;
  }>;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ConciergeMemoryItem {
  id: string;
  category: 'pace' | 'diet' | 'budget' | 'accessibility' | 'style';
  label: string;
  value: string;
  updatedAtMs: number;
}

export type FamilyMemberRole = 'head' | 'adult' | 'child';

export interface FamilyMemberRecord {
  id: string;
  name: string;
  username: string;
  phone: string;
  role: FamilyMemberRole;
  dailySpendLimitUsd: number;
  shareLocation: boolean;
  adultLockedLocation?: boolean;
  lastCoords?: { lat: number; lng: number };
  batteryPct: number;
  lastLocationUpdateMs: number;
  safeCheckInAtMs?: number;
}

export interface FamilyWalletTransaction {
  id: string;
  kind: 'deposit' | 'roundup' | 'booking_spend' | 'split_spend' | 'withdrawal_request';
  actorId: string;
  actorName: string;
  description: string;
  amountUsd: number;
  status: 'completed' | 'pending_approval' | 'cooling_off' | 'rejected';
  createdAtMs: number;
  coolingOffUnlockMs?: number;
}

export interface OwnerInboxRequest {
  id: string;
  kind: 'wedding_group' | 'corporate_account' | 'id_discount_verification';
  requesterUid: string;
  requesterName: string;
  requesterEmail: string;
  organizationOrEvent: string;
  cityId: string;
  headcountOrTier: string;
  budgetUsd: number;
  notes: string;
  status: 'pending' | 'approved' | 'quoted' | 'declined';
  createdAtMs: number;
}

export interface CommunityFundProject {
  id: string;
  title: string;
  cityId: string;
  partnerOrg: string;
  category: 'conservation' | 'youth_guides' | 'clean_water' | 'heritage';
  allocatedUsd: number;
  goalUsd: number;
  summary: string;
}

export interface CreatorPayoutRecord {
  id: string;
  creatorUid: string;
  creatorName: string;
  diaryTitle: string;
  bookingId: string;
  bookingTitle: string;
  grossBookingUsd: number;
  sharePct: number;
  payoutUsd: number;
  status: 'pending' | 'paid';
  createdAtMs: number;
}

export type ContinentName =
  | 'Africa'
  | 'Europe'
  | 'Asia'
  | 'Middle East'
  | 'North America'
  | 'South America'
  | 'Oceania';

export type DistanceUnit = 'km' | 'mi';
export type TemperatureUnit = 'C' | 'F';
export type TimeFormatPref = '12h' | '24h';
export type DateFormatPref = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';

export type SupportedCurrencyCode =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'KES'
  | 'TZS'
  | 'UGX'
  | 'ZAR'
  | 'NGN'
  | 'EGP'
  | 'AED'
  | 'INR'
  | 'THB'
  | 'JPY'
  | 'CNY'
  | 'AUD'
  | 'CAD'
  | 'BRL'
  | 'MXN'
  | 'IDR'
  | 'SGD'
  | 'NZD'
  | 'TRY'
  | 'PEN'
  | 'ISK'
  | 'MAD';

export type PassportVisaTier =
  | 'visa_free'
  | 'visa_on_arrival'
  | 'e_visa'
  | 'visa_required';

export interface CountryPhraseItem {
  phrase: string;
  pronunciation: string;
  meaning: string;
}

export interface CountryLocalizationConfig {
  countryCode: string;
  countryName: string;
  continent: ContinentName;
  currencyCode: SupportedCurrencyCode;
  currencySymbol: string;
  primaryLanguages: string[];
  timezone: string;
  distanceUnit: DistanceUnit;
  temperatureUnit: TemperatureUnit;
  plugTypes: string[];
  voltage: string;
  tapWaterSafe: boolean;
  tapWaterNote: string;
  drivingSide: 'left' | 'right';
  tippingNorm: string;
  emergency: EmergencyDirectory;
  supportedPaymentMethods: PaymentMethodType[];
  partnerVerificationChecklist: string[];
  officialVisaSourceUrl: string;
  visaSummaryNote: string;
  visaByPassportGroup: Record<string, { tier: PassportVisaTier; stayDays: number; note: string }>;
  defaultCommissionRatesPct: Record<CommissionCategoryKey, number>;
  tourismLevyPct: number;
  vatOrGstPct: number;
  cancellationNormHours: number;
  phrasebook: CountryPhraseItem[];
}

export interface CountryCommissionOverride {
  countryCode: string;
  categoryRatesPct?: Partial<Record<CommissionCategoryKey, number>>;
  tourismLevyPct?: number;
  vatOrGstPct?: number;
  cancellationNormHours?: number;
  supportedPaymentMethods?: PaymentMethodType[];
  creatorCommissionSharePct?: number;
  layoverGuaranteeEnabled?: boolean;
  layoverGuaranteeMaxRefundUsd?: number;
}

export interface GlobalSeasonalEvent {
  id: string;
  cityId: string;
  countryCode: string;
  title: string;
  monthLabel: string;
  datesLabel: string;
  crowdLevel: 'Moderate' | 'High' | 'Peak';
  priceImpactPct: number;
  summary: string;
}

export interface DestinationTaxonomyJson {
  id: string;
  status: 'live' | 'draft';
  continent: ContinentName;
  country: string;
  countryCode: string;
  region: string;
  city: string;
  timezone: string;
  currencyCode: SupportedCurrencyCode;
  coordinates: { lat: number; lng: number };
  airportIata: string;
  airportName: string;
  discoveryTags: Array<'trending' | 'best_this_month' | 'hidden_gem' | 'featured_home'>;
  bestMonths: number[];
  bestSeason: string;
  overview: string;
  knownFor: string;
  highlights: string[];
  topPlaces: Array<{
    id: string;
    name: string;
    categoryLabel: string;
    description: string;
    hours: string;
    phone: string;
    coordinates: { lat: number; lng: number };
    avgCostUsd: number;
  }>;
  hiddenGems: Array<{
    name: string;
    area: string;
    whyGo: string;
    bestTime: string;
  }>;
  localFood: Array<{
    dish: string;
    description: string;
    avgPriceUsd: number;
  }>;
  safetyNotes: string;
  localEtiquette: string;
  typicalPricesUsd: {
    budgetStayNight: number;
    midHotelNight: number;
    streetMeal: number;
    airportTransfer: number;
    dayPass: number;
  };
  photoKey:
    | 'hero_penthouse'
    | 'safari_villa'
    | 'tokyo_loft'
    | 'executive_fleet'
    | 'private_heli'
    | 'hotel_lobby'
    | 'hotel_resort'
    | 'hotel_suite';
  photoCaption: string;
  festivals?: GlobalSeasonalEvent[];
  dangerZoneNote?: {
    title: string;
    areaName: string;
    severity: DangerSeverity;
    sourceName: string;
    updatedDate: string;
    description: string;
    saferAlternative: string;
    timeRule: 'all_hours' | 'after_dark' | 'rush_hour';
  };
}

export interface ReplayStopRecord {
  id: string;
  order: number;
  placeName: string;
  category: 'stay' | 'food' | 'attraction' | 'transport' | 'activity';
  cityId: string;
  city: string;
  durationMinutes: number;
  actualPaidUsd: number;
  receiptVerified: boolean;
  tipOrRegret: string;
  partnerId?: string;
  coordinates?: { lat: number; lng: number };
}

export type ReplayTravelerType =
  | 'solo'
  | 'couple'
  | 'family'
  | 'group'
  | 'accessibility';

export interface VoyaReplayRecord {
  id: string;
  creatorUid: string;
  creatorName: string;
  cityId: string;
  city: string;
  country: string;
  countryCode: string;
  title: string;
  summary: string;
  seasonLabel: string;
  durationDays: number;
  travelerType: ReplayTravelerType;
  plannedBudgetUsd: number;
  actualSpentUsd: number;
  realityScorePct: number;
  copyCount: number;
  stops: ReplayStopRecord[];
  photos: string[];
  honestTips: string;
  biggestRegret: string;
  privacy: {
    hideExactHotelLocation: boolean;
    hideExactDates: boolean;
    faceBlurNotice: boolean;
  };
  moderationStatus: 'approved' | 'pending_review' | 'flagged';
  createdAtMs: number;
}

export interface LayoverTimelineStep {
  id: string;
  timeLabel: string;
  minuteOffset: number;
  title: string;
  location: string;
  kind: 'immigration' | 'transit' | 'luggage' | 'explore' | 'dining' | 'security_return';
  notes: string;
  bookablePartnerTitle?: string;
  estimatedCostUsd?: number;
}

export interface MultiCountryLeg {
  id: string;
  cityId: string;
  city: string;
  country: string;
  countryCode: string;
  nights: number;
  transferMode: 'flight' | 'rail' | 'road';
  estimatedTransferUsd: number;
  estimatedDailyUsd: number;
}

// =========================================================================
// Unified Message Center, Pay-in-Chat, Travel Vault & Moderation Types
// =========================================================================

export type ChatCategoryType =
  | 'friend'
  | 'partner'
  | 'family_group'
  | 'trip_group'
  | 'support';

export type PartnerRoleTag =
  | 'partner'
  | 'guide'
  | 'driver'
  | 'host'
  | 'seller'
  | 'owner';

export type RichMessageContentType =
  | 'text'
  | 'photo'
  | 'video'
  | 'voice_note'
  | 'file'
  | 'location'
  | 'place_card'
  | 'booking_card'
  | 'market_card'
  | 'quote_card'
  | 'payment_request'
  | 'vault_share'
  | 'system';

export type ChatQuoteStatus =
  | 'pending'
  | 'accepted_paid'
  | 'change_requested'
  | 'replaced'
  | 'expired'
  | 'completed'
  | 'refunded';

export interface ChatQuotePayload {
  id: string;
  threadId: string;
  partnerId: string;
  partnerName: string;
  partnerRole: PartnerRoleTag;
  serviceTitle: string;
  category: BookingCategory;
  cityId: string;
  city: string;
  country: string;
  serviceDateIso: string;
  partySize: number;
  totalUsd: number;
  inclusions: string[];
  cancellationPolicy: string;
  expiresAtMs: number;
  status: ChatQuoteStatus;
  bookingId?: string;
  bookingCode?: string;
  transactionCode?: string;
  replacedByQuoteId?: string;
  changeNote?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface FriendPaymentRequestPayload {
  id: string;
  requesterName: string;
  recipientName: string;
  amountUsd: number;
  reason: string;
  status: 'pending' | 'paid' | 'declined';
  transactionCode?: string;
  createdAtMs: number;
}

export interface VaultAccessLogEntry {
  viewerName: string;
  openedAtMs: number;
  action: 'viewed' | 'downloaded';
}

export interface VaultShareCardPayload {
  shareId: string;
  docId: string;
  docTitle: string;
  docType: TravelDocumentType;
  recipientName: string;
  expiryPreset: '1h' | '24h' | 'trip_end';
  expiresAtMs: number;
  permission: 'view_only' | 'allow_download';
  revoked: boolean;
  accessLogs: VaultAccessLogEntry[];
}

export interface RichCardReference {
  title: string;
  subtitle: string;
  city: string;
  country?: string;
  priceLabel?: string;
  badge?: string;
  targetTab?: AppTab;
  refId?: string;
}

export interface MessageAttachmentMedia {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl?: string;
  durationSec?: number;
}

export interface LocationSharePayload {
  lat: number;
  lng: number;
  areaLabel: string;
  city: string;
  approximateOnly: boolean;
  expiresAtMs: number;
  stopped?: boolean;
}

export interface CenterMessageRecord {
  id: string;
  threadId: string;
  senderUid: string;
  senderName: string;
  isOwn: boolean;
  contentType: RichMessageContentType;
  body: string;
  translatedBody?: string;
  translatedLang?: string;
  originalLang?: string;
  media?: MessageAttachmentMedia;
  locationShare?: LocationSharePayload;
  richCard?: RichCardReference;
  quote?: ChatQuotePayload;
  paymentRequest?: FriendPaymentRequestPayload;
  vaultShare?: VaultShareCardPayload;
  reactions: Array<{ emoji: string; users: string[] }>;
  replyToId?: string;
  replyToPreview?: string;
  forwardedFrom?: string;
  editedAtMs?: number;
  deletedForMe?: boolean;
  deletedForEveryone?: boolean;
  scheduledForMs?: number;
  delivered?: boolean;
  readByRecipient?: boolean;
  flaggedOffAppPayment?: boolean;
  phishingLinks?: string[];
  createdAtMs: number;
}

export interface ChatConversationRecord {
  id: string;
  chatType: ChatCategoryType;
  title: string;
  subtitle: string;
  avatarUrl?: string;
  cityId: string;
  city: string;
  country: string;
  timezoneOffsetHours: number;
  counterpartRole?: PartnerRoleTag | 'friend' | 'family' | 'group';
  counterpartPhone?: string;
  counterpartEmail?: string;
  verifiedPartner?: boolean;
  online?: boolean;
  lastSeenMs?: number;
  typing?: boolean;
  pinned?: boolean;
  muted?: boolean;
  archived?: boolean;
  blocked?: boolean;
  leftGroup?: boolean;
  unreadCount: number;
  followStatus?: 'mutual' | 'pending_request' | 'none';
  linkedBookingId?: string;
  linkedListingTitle?: string;
  partnerInquiryInitiated?: boolean;
  memberNames?: string[];
  memberRoles?: Array<{ name: string; role: 'head' | 'adult' | 'teen' | 'child' }>;
  lastMessagePreview: string;
  lastMessageAtMs: number;
}

export type MessageNotificationCategory =
  | 'payments'
  | 'bookings'
  | 'safety_sos'
  | 'social_videos'
  | 'calls'
  | 'market'
  | 'family_approvals';

export type NotificationDeliveryMode = 'push' | 'in_app' | 'off';

export interface NotificationCategoryPreference {
  category: MessageNotificationCategory;
  label: string;
  mode: NotificationDeliveryMode;
  lockedMandatory?: boolean;
}

export interface QuietHoursConfig {
  enabled: boolean;
  startHour: number; // 0-23
  endHour: number; // 0-23
  allowSafetyOverride: true;
}

export interface CenterNotificationRecord {
  id: string;
  category: MessageNotificationCategory;
  title: string;
  body: string;
  targetTab: AppTab;
  threadId?: string;
  amountLabel?: string;
  read: boolean;
  createdAtMs: number;
}

export interface SupportTicketRecord {
  id: string;
  requesterUid: string;
  requesterName: string;
  requesterEmail: string;
  subject: string;
  category: 'question' | 'refund' | 'dispute' | 'complaint' | 'safety';
  status: 'new' | 'in_progress' | 'resolved';
  priority: 'normal' | 'urgent';
  expectedReplySla: string;
  attachedBookingRef?: string;
  attachedScreenshotName?: string;
  messages: Array<{
    id: string;
    sender: 'user' | 'owner';
    senderName: string;
    body: string;
    createdAtMs: number;
  }>;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ReportedChatRecord {
  id: string;
  threadId: string;
  messageId: string;
  reportedUserId: string;
  reportedUserName: string;
  reporterUid: string;
  reporterName: string;
  reason: 'scam_off_app' | 'spam' | 'abuse' | 'phishing' | 'safety';
  excerpt: string;
  status: 'open' | 'warned' | 'restricted' | 'banned' | 'dismissed';
  ownerNote?: string;
  createdAtMs: number;
}

export interface TravelVaultSecuritySettings {
  extraVaultPinHash?: string;
  extraVaultPinEnabled: boolean;
  requireReauthOnOpen: boolean;
  offlineDocIds: string[];
  sosEmergencyDocIds: string[];
  hideOnAppSwitch: boolean;
  medicalBloodGroup?: string;
  medicalAllergies?: string;
  emergencyContactSummary?: string;
}

// =========================================================================
// Owner-Only Earnings Dashboard & Video Panel Paid Advertising Types
// =========================================================================

export type OwnerRevenueSourceKey =
  | 'booking_commission'
  | 'member_subscription'
  | 'video_panel_ad'
  | 'market_sales_commission'
  | 'tip'
  | 'featured_listing'
  | 'pay_in_chat_booking'
  | 'custom_other';

export type OwnerLedgerStatus = 'confirmed' | 'pending' | 'failed' | 'refunded';

export type OwnerPaymentChannel = 'mpesa' | 'card' | 'paypal' | 'wallet' | 'bank';

export type OwnerNotificationTriggerType =
  | 'payment_failed'
  | 'refund_processed'
  | 'partner_payout_due'
  | 'withdrawal_completed'
  | 'unusual_transaction'
  | 'ad_payment_received';

export type OwnerDashboardSectionId =
  | 'overview'
  | 'net_profit_tax'
  | 'ai_forecast'
  | 'unusual_alerts'
  | 'owner_comms_investor'
  | 'sources'
  | 'charts'
  | 'breakdowns'
  | 'video_ads'
  | 'notifications'
  | 'ledger'
  | 'activity_log';

export interface OwnerCustomRevenueSource {
  id: string;
  label: string;
  description: string;
  createdAtMs: number;
}

export interface OwnerLedgerEntry {
  id: string;
  source: OwnerRevenueSourceKey;
  customStreamName?: string;
  status: OwnerLedgerStatus;
  paymentMethod: OwnerPaymentChannel;
  paymentMethodDetail?: string;
  originalCurrency: SupportedCurrencyCode;
  originalAmount: number;
  exchangeRateToUsd: number;
  grossUsd: number;
  grossCustomerVolumeUsd?: number;
  gatewayFeeUsd: number;
  netUsd: number;
  refundedUsd: number;
  partnerShareUsd?: number;
  partnerPayoutSettled?: boolean;
  creatorShareUsd?: number;
  communityFundUsd?: number;
  country: string;
  city: string;
  partnerId?: string;
  partnerName?: string;
  memberUid?: string;
  memberName?: string;
  referenceCode: string;
  description: string;
  adCampaignId?: string;
  payoutDue?: boolean;
  isUnusual?: boolean;
  unusualReason?: string;
  createdAtMs: number;
}

export interface OwnerPayoutHistoryRecord {
  id: string;
  channel: 'mpesa' | 'paypal' | 'bank';
  destination: string;
  amountUsd: number;
  originalCurrency: SupportedCurrencyCode;
  originalAmount: number;
  feeUsd: number;
  netSettledUsd: number;
  status: 'completed' | 'processing' | 'failed';
  receiptCode: string;
  createdAtMs: number;
}

export interface OwnerFinancialNotification {
  id: string;
  triggerType: OwnerNotificationTriggerType;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  amountUsd?: number;
  originalCurrency?: SupportedCurrencyCode;
  originalAmount?: number;
  relatedTransactionId?: string;
  read: boolean;
  createdAtMs: number;
}

export interface OwnerDashboardPreferences {
  visibleKpiIds: string[];
  showCharts: boolean;
  sectionOrder: OwnerDashboardSectionId[];
  monthlyGoalUsd: number;
  yearlyGoalUsd: number;
  accentColor: 'teal' | 'orange' | 'indigo' | 'emerald';
  layoutDensity: 'comfortable' | 'compact';
  displayCurrency: SupportedCurrencyCode;
  activeTimeframe: 'daily' | 'weekly' | 'monthly' | 'yearly';
  hideAmounts?: boolean;
}

export type OwnerActivityCategory =
  | 'earnings_opened'
  | 'earnings_changed'
  | 'payout_changed'
  | 'payout_settings_changed'
  | 'preferences_changed'
  | 'video_ad_changed'
  | 'role_changed'
  | 'security_event';

export interface OwnerActivityLogItem {
  id: string;
  category: OwnerActivityCategory;
  action: string;
  detail: string;
  actorEmail: string;
  deviceLabel?: string;
  ipMasked?: string;
  severity: 'info' | 'warning' | 'critical';
  createdAtMs: number;
}

export type HelperRoleKey = 'support_only' | 'moderation_only';

export interface PlatformHelperRecord {
  id: string;
  email: string;
  displayName: string;
  role: HelperRoleKey;
  canAccessEarnings: false;
  canAccessPayouts: false;
  grantedByEmail: string;
  createdAtMs: number;
  active: boolean;
}

export interface OwnerKnownDeviceRecord {
  id: string;
  fingerprint: string;
  deviceLabel: string;
  userAgentSummary: string;
  ipMasked: string;
  firstSeenAtMs: number;
  lastSeenAtMs: number;
  acknowledged: boolean;
}

export interface OwnerSecuritySettings {
  autoLogoutMinutes: 0 | 2 | 5 | 10 | 15;
  requireTwoStepOnOwnerOpen: boolean;
  twoStepChannel: 'email' | 'sms' | 'totp';
  recoveryPhone: string;
  recoveryEmail: string;
  hideAmountsDefault: boolean;
}

export interface OwnerPrivatePayoutSettings {
  paypalEmail: string;
  mpesaPhone: string;
  bankSummary: string;
  upgradePayoutChannel: 'paypal' | 'mpesa';
  updatedAtMs: number;
}

export interface SessionRoleResponse {
  authenticated: boolean;
  role: 'owner' | 'helper' | 'traveler' | 'guest';
  isOwner: boolean;
  helperRole: HelperRoleKey | null;
  permissions: {
    canAccessOwnerBar: boolean;
    canAccessEarnings: boolean;
    canAccessPayouts: boolean;
    canResolveSupport: boolean;
    canModerateReports: boolean;
  };
  autoLogoutMinutes: number;
  twoStepRequired: boolean;
  twoStepVerified: boolean;
  twoStepChannel: 'email' | 'sms' | 'totp';
  newDeviceAlert: OwnerKnownDeviceRecord | null;
}

export interface OwnerTaxReserveConfig {
  enabled: boolean;
  taxRatePct: number;
  reserveLabel: string;
  jurisdictionNote: string;
  updatedAtMs: number;
}

export interface OwnerDailySummaryDeliveryRecord {
  id: string;
  channel: 'email' | 'sms' | 'both';
  targetMasked: string;
  deliveryMode: 'live_email' | 'live_sms' | 'live_both' | 'private_vault_dispatch';
  summaryText: string;
  yesterdayNetUsd: number;
  yesterdayProfitUsd: number;
  sentAtMs: number;
}

export interface OwnerDailySummaryConfig {
  enabled: boolean;
  channel: 'email' | 'sms' | 'both';
  sendHourLocal: number;
  lastSentAtMs?: number;
  history: OwnerDailySummaryDeliveryRecord[];
}

export type OwnerInvestorMetricKey =
  | 'gross_volume'
  | 'bookings_count'
  | 'growth_pct'
  | 'net_margin'
  | 'top_countries'
  | 'source_mix'
  | 'monthly_trend';

export interface OwnerInvestorLinkRecord {
  id: string;
  token: string;
  label: string;
  recipientHint?: string;
  allowedMetrics: OwnerInvestorMetricKey[];
  expiresAtMs: number;
  revoked: boolean;
  revokedAtMs?: number;
  viewsCount: number;
  lastViewedAtMs?: number;
  createdAtMs: number;
}

export interface PublicInvestorViewPayload {
  valid: boolean;
  label: string;
  recipientHint?: string;
  expiresAtMs: number;
  generatedAtMs: number;
  allowedMetrics: OwnerInvestorMetricKey[];
  metrics: {
    grossCustomerVolumeUsd?: number;
    confirmedPlatformRevenueUsd?: number;
    bookingsCount?: number;
    confirmedTransactionsCount?: number;
    growthPct?: number;
    netMarginPct?: number;
    topCountries?: Array<{ country: string; sharePct: number; count: number }>;
    sourceMix?: Array<{ label: string; sharePct: number }>;
    monthlyTrend?: Array<{ month: string; grossVolumeUsd: number; bookingsCount: number }>;
  };
}

export type OwnerUnusualAlertKind =
  | 'revenue_spike'
  | 'multi_refund_account'
  | 'repeated_failed_payments';

export interface OwnerUnusualAlertItem {
  id: string;
  kind: OwnerUnusualAlertKind;
  severity: 'warning' | 'critical';
  title: string;
  detail: string;
  accountLabel: string;
  count: number;
  exposureUsd: number;
  acknowledged: boolean;
  createdAtMs: number;
}

export interface OwnerAiForecastResult {
  nextMonthLabel: string;
  estimatedGrossUsd: number;
  estimatedTrueNetProfitUsd: number;
  estimatedSpendableAfterTaxUsd: number;
  lowRangeUsd: number;
  highRangeUsd: number;
  expectedBookingsCount: number;
  trendDirection: 'up' | 'steady' | 'down';
  trendPct: number;
  keyDrivers: string[];
  risksToWatch: string[];
  summary: string;
  isEstimate: true;
  modelUsed: string;
  generatedAtMs: number;
}

export interface VideoPanelAdCampaign {
  id: string;
  partnerUid: string;
  partnerName: string;
  businessId?: string;
  title: string;
  caption: string;
  city: string;
  country: string;
  category: 'food' | 'wildlife' | 'culture' | 'adventure' | 'beaches' | 'nightlife' | 'budget_travel' | 'safety_tips';
  ctaLabel: string;
  offerPriceUsd?: number;
  budgetUsd: number;
  durationDays: number;
  paymentMethod: OwnerPaymentChannel;
  originalCurrency: SupportedCurrencyCode;
  originalAmount: number;
  status: 'active' | 'paused' | 'pending' | 'completed';
  impressions: number;
  clicks: number;
  videoPosterPreset: 'safari' | 'coast' | 'city' | 'culinary' | 'mountain';
  videoClipDurationSec: number;
  videoUrl?: string;
  videoMimeType?: string;
  videoFileSizeBytes?: number;
  autoPlayMuted?: boolean;
  scheduledStartAtMs?: number;
  scheduledEndAtMs?: number;
  receiptCode: string;
  createdAtMs: number;
  expiresAtMs: number;
}

// =========================================================================
// 8 TRAVELER-FACING PLATFORM FEATURES (Price Lens, Bag Tag, Photographers,
// Trust Badge, Budget Guard, Insurance Helper, Human Concierge, Memories)
// =========================================================================

export type PriceVerdict = 'bargain' | 'fair' | 'pricey' | 'overcharged';

export interface PriceLensAnalysisResult {
  itemTitle: string;
  detectedCurrency: string;
  detectedAmount: number;
  targetCurrency: string;
  convertedAmount: number;
  usdAmount: number;
  exchangeRateUsed: number;
  verdict: PriceVerdict;
  typicalLocalRange: string;
  explanationHint: string;
  lineItems?: Array<{
    name: string;
    detectedPrice: string;
    convertedEstimate: string;
  }>;
  modelUsed?: string;
}

export interface BagTagRelayMessage {
  id: string;
  senderRole: 'finder' | 'owner';
  senderAlias: string;
  body: string;
  locationHint?: string;
  createdAtMs: number;
}

export interface VoyaBagTagRecord {
  id: string;
  token: string;
  ownerUid: string;
  ownerAlias: string;
  homeCountry: string;
  bagLabel: string;
  bagColorOrModel: string;
  rewardNote: string;
  status: 'active' | 'lost_reported' | 'reunited';
  paidPassReceipt?: string;
  messages: BagTagRelayMessage[];
  createdAtMs: number;
  updatedAtMs: number;
}

export type PhotographerShootSpecialty =
  | 'trip_portraits'
  | 'weddings_elopements'
  | 'engagement_proposals'
  | 'family_milestone'
  | 'safari_expedition';

export interface PhotographerPackageOption {
  id: string;
  title: string;
  durationHours: number;
  deliveredPhotos: number;
  turnaroundHours: number;
  priceUsd: number;
  includesRawOrVideo?: boolean;
}

export interface PhotographerListing {
  id: string;
  name: string;
  studioName: string;
  cityId: string;
  city: string;
  country: string;
  specialty: PhotographerShootSpecialty;
  specialtiesLabel: string;
  languages: string[];
  rating: number;
  reviewCount: number;
  verifiedPro: boolean;
  yearsExperience: number;
  gearSummary: string;
  phone: string;
  portfolioTagline: string;
  packages: PhotographerPackageOption[];
}

export type TrustDocumentType = 'passport' | 'national_id' | 'drivers_license';

export interface TravelerTrustBadgeRecord {
  uid: string;
  displayName: string;
  verified: boolean;
  tier: 'unverified' | 'verified_traveler' | 'trusted_gold';
  documentType: TrustDocumentType;
  issuingCountry: string;
  docLast4: string;
  noShowPledgeAccepted: boolean;
  reliabilityScorePct: number;
  completedTrips: number;
  noShowCount: number;
  verifiedAtMs: number;
  updatedAtMs: number;
}

export interface TravelerTrustSummary {
  uid: string;
  verified: boolean;
  tier: 'unverified' | 'verified_traveler' | 'trusted_gold';
  issuingCountry?: string;
  reliabilityScorePct: number;
  completedTrips: number;
  noShowCount: number;
}

export type ClaimIncidentType =
  | 'baggage_lost_delayed'
  | 'flight_delay_cancellation'
  | 'medical_emergency'
  | 'theft_loss'
  | 'trip_interruption'
  | 'rental_damage';

export interface InsuranceClaimRecord {
  id: string;
  userId: string;
  incidentType: ClaimIncidentType;
  incidentDate: string;
  city: string;
  country: string;
  policyNumber: string;
  insurerName: string;
  summary: string;
  claimedAmountUsd: number;
  attachedBookingIds: string[];
  attachedTransactionIds: string[];
  photoNotes: Array<{ title: string; dataUrl?: string }>;
  policeOrPirReference: string;
  policeReportFiles?: Array<{ title: string; mimeType: string; dataUrl?: string }>;
  checklistCompleted: {
    incidentStatement: boolean;
    receiptsAttached: boolean;
    photosUploaded: boolean;
    policeOrAirlineReport: boolean;
  };
  status: 'draft' | 'pack_ready' | 'submitted';
  createdAtMs: number;
  updatedAtMs: number;
}

export interface HumanConciergeAgent {
  id: string;
  name: string;
  cityId: string;
  city: string;
  country: string;
  timezone: string;
  languages: string[];
  specialties: string[];
  openHourLocal: number;
  closeHourLocal: number;
  avgResponseMins: number;
  localTimeLabel?: string;
  isOnDutyNow?: boolean;
  statusNote?: string;
}

export interface HumanConciergeMessage {
  id: string;
  sender: 'traveler' | 'agent';
  senderName: string;
  body: string;
  createdAtMs: number;
}

export interface HumanConciergeRequestRecord {
  id: string;
  userId: string;
  userName: string;
  cityId: string;
  city: string;
  agentId: string;
  agentName: string;
  subject: string;
  urgency: 'standard' | 'same_day' | 'complex_multi_stop';
  status: 'active_agent' | 'queued_after_hours' | 'resolved';
  messages: HumanConciergeMessage[];
  createdAtMs: number;
  updatedAtMs: number;
}


