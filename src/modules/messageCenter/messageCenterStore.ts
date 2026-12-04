import type {
  BookingRecord,
  CenterMessageRecord,
  CenterNotificationRecord,
  ChatConversationRecord,
  MessageNotificationCategory,
  NotificationCategoryPreference,
  QuietHoursConfig,
} from '../../types';
import { GLOBAL_CITIES } from '../../data/globalData';

const CONVERSATIONS_KEY_PREFIX = 'vg_mc_convs_v1_';
const MESSAGES_KEY_PREFIX = 'vg_mc_msgs_v1_';
const NOTIFS_KEY_PREFIX = 'vg_mc_notifs_v1_';
const PREFS_KEY_PREFIX = 'vg_mc_prefs_v1_';
const TRANSLATION_USAGE_PREFIX = 'vg_mc_trans_usage_v1_';

export interface MessagingPrivacyPrefs {
  readReceipts: boolean;
  typingIndicators: boolean;
  showOnlineStatus: boolean;
  aiHelpersOptIn: boolean;
  autoTranslateOutgoing: boolean;
  phoneOrEmailVerified: boolean;
  childSupervisionMode: boolean;
  quietHours: QuietHoursConfig;
  notificationCategories: NotificationCategoryPreference[];
}

export const DEFAULT_MESSAGING_PREFS: MessagingPrivacyPrefs = {
  readReceipts: true,
  typingIndicators: true,
  showOnlineStatus: true,
  aiHelpersOptIn: true,
  autoTranslateOutgoing: false,
  phoneOrEmailVerified: true,
  childSupervisionMode: false,
  quietHours: {
    enabled: false,
    startHour: 22,
    endHour: 7,
    allowSafetyOverride: true,
  },
  notificationCategories: [
    { category: 'safety_sos', label: 'Safety Alerts, SOS & Payment Security', mode: 'push', lockedMandatory: true },
    { category: 'payments', label: 'Payments Received / Sent & Quotes', mode: 'push', lockedMandatory: true },
    { category: 'bookings', label: 'Booking Confirmations & Changes', mode: 'push' },
    { category: 'family_approvals', label: 'Family Wallet Approvals', mode: 'push' },
    { category: 'calls', label: 'In-App Voice & Video Calls', mode: 'push' },
    { category: 'market', label: 'Market Orders & Inquiries', mode: 'in_app' },
    { category: 'social_videos', label: 'Followers, Video Likes & Comments', mode: 'in_app' },
  ],
};

export function loadMessagingPrefs(userId: string): MessagingPrivacyPrefs {
  if (typeof window === 'undefined' || !userId) return DEFAULT_MESSAGING_PREFS;
  try {
    const raw = localStorage.getItem(`${PREFS_KEY_PREFIX}${userId}`);
    if (!raw) return DEFAULT_MESSAGING_PREFS;
    const parsed = JSON.parse(raw) as Partial<MessagingPrivacyPrefs>;
    return {
      ...DEFAULT_MESSAGING_PREFS,
      ...parsed,
      quietHours: {
        ...DEFAULT_MESSAGING_PREFS.quietHours,
        ...(parsed.quietHours || {}),
        allowSafetyOverride: true,
      },
      notificationCategories:
        Array.isArray(parsed.notificationCategories) && parsed.notificationCategories.length > 0
          ? parsed.notificationCategories.map((c) =>
              c.category === 'safety_sos' || c.category === 'payments'
                ? { ...c, mode: c.mode === 'off' ? 'in_app' : c.mode, lockedMandatory: true }
                : c
            )
          : DEFAULT_MESSAGING_PREFS.notificationCategories,
    };
  } catch {
    return DEFAULT_MESSAGING_PREFS;
  }
}

export function saveMessagingPrefs(userId: string, prefs: MessagingPrivacyPrefs): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(`${PREFS_KEY_PREFIX}${userId}`, JSON.stringify(prefs));
  } catch {
    // Ignore quota issues
  }
}

export function getTranslationUsageToday(userId: string): number {
  if (typeof window === 'undefined' || !userId) return 0;
  try {
    const today = new Date().toISOString().slice(0, 10);
    const raw = localStorage.getItem(`${TRANSLATION_USAGE_PREFIX}${userId}`);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { date: string; count: number };
    return parsed.date === today ? parsed.count : 0;
  } catch {
    return 0;
  }
}

export function incrementTranslationUsageToday(userId: string, delta = 1): number {
  if (typeof window === 'undefined' || !userId) return delta;
  const today = new Date().toISOString().slice(0, 10);
  const next = getTranslationUsageToday(userId) + delta;
  try {
    localStorage.setItem(
      `${TRANSLATION_USAGE_PREFIX}${userId}`,
      JSON.stringify({ date: today, count: next })
    );
  } catch {
    // Ignore
  }
  return next;
}

export function buildSeedConversations(
  selectedCityId: string,
  bookings: BookingRecord[]
): ChatConversationRecord[] {
  const city =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const now = Date.now();
  const confirmedBooking = bookings.find((b) => b.status === 'confirmed');

  const baseConvs: ChatConversationRecord[] = [
    {
      id: 'chat-partner-amina',
      chatType: 'partner',
      title: `Amina Hassan · ${city.city} Local Host & Guide`,
      subtitle: 'Verified Host & Safari Coordinator',
      cityId: city.id,
      city: city.city,
      country: city.country,
      timezoneOffsetHours: 3,
      counterpartRole: 'guide',
      counterpartPhone: '+254 712 440 198',
      verifiedPartner: true,
      online: true,
      unreadCount: 1,
      linkedBookingId: confirmedBooking?.id || 'bk-inquiry-host',
      linkedListingTitle:
        confirmedBooking?.itemTitle || `${city.city} Cultural Old Town & Sunset Food Walk`,
      partnerInquiryInitiated: true,
      lastMessagePreview: 'Karibu! Ready to share pickup options and our quote card.',
      lastMessageAtMs: now - 1000 * 60 * 14,
    },
    {
      id: 'chat-friend-kenji',
      chatType: 'friend',
      title: 'Kenji Takahashi',
      subtitle: 'Mutual Follower · Kyoto & Global Backpacker',
      cityId: 'kyoto',
      city: 'Kyoto',
      country: 'Japan',
      timezoneOffsetHours: 9,
      counterpartRole: 'friend',
      online: false,
      lastSeenMs: now - 1000 * 60 * 48,
      unreadCount: 1,
      followStatus: 'mutual',
      lastMessagePreview: 'Have you tried the street market stall near Nishiki yet?',
      lastMessageAtMs: now - 1000 * 60 * 52,
    },
    {
      id: 'chat-family-circle',
      chatType: 'family_group',
      title: 'Sembele Family Trip Circle',
      subtitle: 'Family Hub Sync · 4 Members (1 Child Supervised)',
      cityId: city.id,
      city: city.city,
      country: city.country,
      timezoneOffsetHours: 3,
      counterpartRole: 'family',
      online: true,
      unreadCount: 0,
      memberNames: ['You (Family Head)', 'Sarah (Co-Parent)', 'Leo (Teen)', 'Maya (Child · Supervised)'],
      memberRoles: [
        { name: 'You', role: 'head' },
        { name: 'Sarah', role: 'adult' },
        { name: 'Leo', role: 'teen' },
        { name: 'Maya', role: 'child' },
      ],
      lastMessagePreview: 'Sarah approved hotel shuttle split ($35.00).',
      lastMessageAtMs: now - 1000 * 60 * 140,
    },
    {
      id: 'chat-trip-serengeti',
      chatType: 'trip_group',
      title: `${city.city} Weekend Explorers Group`,
      subtitle: 'Private Group Trip · 5 Verified Travelers',
      cityId: city.id,
      city: city.city,
      country: city.country,
      timezoneOffsetHours: 3,
      counterpartRole: 'group',
      online: true,
      unreadCount: 2,
      memberNames: ['You', 'Daniel', 'Priya', 'Lucas', 'Hana'],
      lastMessagePreview: 'Meeting at Gate B lounge at 08:30 local time!',
      lastMessageAtMs: now - 1000 * 60 * 35,
    },
    {
      id: 'chat-partner-artisan',
      chatType: 'partner',
      title: 'Kazuri Artisan Collective (Market)',
      subtitle: 'Verified Market Seller · Ceramic & Woven Crafts',
      cityId: city.id,
      city: city.city,
      country: city.country,
      timezoneOffsetHours: 3,
      counterpartRole: 'seller',
      verifiedPartner: true,
      online: false,
      lastSeenMs: now - 1000 * 60 * 190,
      unreadCount: 0,
      linkedListingTitle: 'Hand-Painted Ceramic Safari Vase Set',
      partnerInquiryInitiated: false, // Demonstrates booking/inquiry gate until user clicks "Send Inquiry"
      lastMessagePreview: 'Send an inquiry from this Market listing to start chatting.',
      lastMessageAtMs: now - 1000 * 60 * 360,
    },
  ];

  return baseConvs;
}

export function buildSeedMessages(selectedCityId: string): CenterMessageRecord[] {
  const city =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const now = Date.now();
  return [
    {
      id: 'mc-msg-1',
      threadId: 'chat-partner-amina',
      senderUid: 'partner-amina',
      senderName: 'Amina Hassan',
      isOwn: false,
      contentType: 'text',
      body: `Karibu sana to ${city.city}! Ninaweza kukutumia ratiba kamili ya ziara na gari la kukuchukua hotelini kesho asubuhi.`,
      originalLang: 'Swahili',
      reactions: [{ emoji: '🙏', users: ['You'] }],
      delivered: true,
      readByRecipient: true,
      createdAtMs: now - 1000 * 60 * 28,
    },
    {
      id: 'mc-msg-2',
      threadId: 'chat-partner-amina',
      senderUid: 'partner-amina',
      senderName: 'Amina Hassan',
      isOwn: false,
      contentType: 'quote_card',
      body: `Private ${city.city} Heritage & Culinary Guided Day (with Hotel Transfer)`,
      quote: {
        id: 'q-amina-1',
        threadId: 'chat-partner-amina',
        partnerId: 'partner-amina',
        partnerName: 'Amina Hassan',
        partnerRole: 'guide',
        serviceTitle: `Private ${city.city} Heritage & Culinary Guided Day`,
        category: 'travel_pass',
        cityId: city.id,
        city: city.city,
        country: city.country,
        serviceDateIso: new Date(now + 2 * 86400000).toISOString().slice(0, 10),
        partySize: 2,
        totalUsd: 118,
        inclusions: [
          'Certified local host & private A/C vehicle',
          'Market tastings & museum fast-track passes',
          '24/7 Navia Booking Escrow & 48h free cancellation',
        ],
        cancellationPolicy: 'Free cancellation up to 24 hours before pickup.',
        expiresAtMs: now + 48 * 3600 * 1000,
        status: 'pending',
        createdAtMs: now - 1000 * 60 * 15,
        updatedAtMs: now - 1000 * 60 * 15,
      },
      reactions: [],
      delivered: true,
      readByRecipient: false,
      createdAtMs: now - 1000 * 60 * 14,
    },
    {
      id: 'mc-msg-3',
      threadId: 'chat-friend-kenji',
      senderUid: 'friend-kenji',
      senderName: 'Kenji Takahashi',
      isOwn: false,
      contentType: 'place_card',
      body: 'Sharing this hidden ramen alley spot & asking if you want to split the bullet train transfer!',
      richCard: {
        title: 'Nishiki Evening Food Walk',
        subtitle: 'Recommended Place · Kyoto Historic Core',
        city: 'Kyoto',
        country: 'Japan',
        priceLabel: '~$18 avg dish',
        badge: 'Saved from Video Feed',
        targetTab: 'explore',
      },
      reactions: [{ emoji: '🔥', users: ['You'] }],
      delivered: true,
      readByRecipient: false,
      createdAtMs: now - 1000 * 60 * 52,
    },
    {
      id: 'mc-msg-4',
      threadId: 'chat-family-circle',
      senderUid: 'family-sarah',
      senderName: 'Sarah',
      isOwn: false,
      contentType: 'payment_request',
      body: 'Split request for Airport Express Shuttle',
      paymentRequest: {
        id: 'pr-fam-1',
        requesterName: 'Sarah',
        recipientName: 'You',
        amountUsd: 35,
        reason: 'Shared Airport Shuttle + Kid Booster Seat',
        status: 'pending',
        createdAtMs: now - 1000 * 60 * 140,
      },
      reactions: [],
      delivered: true,
      readByRecipient: true,
      createdAtMs: now - 1000 * 60 * 140,
    },
    {
      id: 'mc-msg-5',
      threadId: 'chat-trip-serengeti',
      senderUid: 'group-priya',
      senderName: 'Priya',
      isOwn: false,
      contentType: 'text',
      body: 'Reminder everyone: bring light windbreakers and passport copies in your Travel Vault! Meeting at Gate B lounge at 08:30 local time.',
      reactions: [{ emoji: '👍', users: ['Daniel', 'Lucas'] }],
      delivered: true,
      readByRecipient: false,
      createdAtMs: now - 1000 * 60 * 35,
    },
  ];
}

export function buildSeedNotifications(cityName: string): CenterNotificationRecord[] {
  const now = Date.now();
  return [
    {
      id: 'notif-1',
      category: 'bookings',
      title: `Official Quote Card Waiting · ${cityName}`,
      body: 'Amina Hassan sent a $118.00 Pay-in-Chat quote with 24h free cancellation.',
      targetTab: 'messages',
      threadId: 'chat-partner-amina',
      amountLabel: '$118.00',
      read: false,
      createdAtMs: now - 1000 * 60 * 14,
    },
    {
      id: 'notif-2',
      category: 'family_approvals',
      title: 'Family Split Request ($35.00)',
      body: 'Sarah requested $35.00 for the Airport Express Shuttle inside Family Circle chat.',
      targetTab: 'messages',
      threadId: 'chat-family-circle',
      amountLabel: '$35.00',
      read: false,
      createdAtMs: now - 1000 * 60 * 138,
    },
    {
      id: 'notif-3',
      category: 'safety_sos',
      title: `Safety Zone Advisory Updated · ${cityName}`,
      body: 'Evening traffic advisory refreshed around Central Transit Plaza. View safer routes.',
      targetTab: 'safety_alerts',
      read: false,
      createdAtMs: now - 1000 * 60 * 210,
    },
    {
      id: 'notif-4',
      category: 'calls',
      title: 'Missed In-App Voice Call · Kenji Takahashi',
      body: 'Tap to return zero-airtime VoIP call or message in Kyoto thread.',
      targetTab: 'calls',
      read: true,
      createdAtMs: now - 1000 * 60 * 310,
    },
    {
      id: 'notif-5',
      category: 'market',
      title: 'Artisan Marketplace · Fair Price Confirmed',
      body: 'Kazuri Artisan Collective ships worldwide via Verified Market escrow.',
      targetTab: 'covered',
      read: true,
      createdAtMs: now - 1000 * 60 * 440,
    },
    {
      id: 'notif-6',
      category: 'social_videos',
      title: 'New Mutual Follower & Video Comment',
      body: 'Kenji Takahashi liked your sunset clip and tagged Nishiki Food Walk.',
      targetTab: 'community',
      read: true,
      createdAtMs: now - 1000 * 60 * 520,
    },
  ];
}

export function loadConversations(
  userId: string,
  selectedCityId: string,
  bookings: BookingRecord[]
): ChatConversationRecord[] {
  if (typeof window === 'undefined' || !userId) {
    return buildSeedConversations(selectedCityId, bookings);
  }
  try {
    const raw = localStorage.getItem(`${CONVERSATIONS_KEY_PREFIX}${userId}`);
    if (!raw) {
      const seeded = buildSeedConversations(selectedCityId, bookings);
      localStorage.setItem(`${CONVERSATIONS_KEY_PREFIX}${userId}`, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as ChatConversationRecord[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : buildSeedConversations(selectedCityId, bookings);
  } catch {
    return buildSeedConversations(selectedCityId, bookings);
  }
}

export function saveConversations(userId: string, convs: ChatConversationRecord[]): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(`${CONVERSATIONS_KEY_PREFIX}${userId}`, JSON.stringify(convs));
  } catch {
    // Ignore
  }
}

export function loadCenterMessages(
  userId: string,
  selectedCityId: string
): CenterMessageRecord[] {
  if (typeof window === 'undefined' || !userId) {
    return buildSeedMessages(selectedCityId);
  }
  try {
    const raw = localStorage.getItem(`${MESSAGES_KEY_PREFIX}${userId}`);
    if (!raw) {
      const seeded = buildSeedMessages(selectedCityId);
      localStorage.setItem(`${MESSAGES_KEY_PREFIX}${userId}`, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as CenterMessageRecord[];
    return Array.isArray(parsed) ? parsed : buildSeedMessages(selectedCityId);
  } catch {
    return buildSeedMessages(selectedCityId);
  }
}

export function saveCenterMessages(userId: string, msgs: CenterMessageRecord[]): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(`${MESSAGES_KEY_PREFIX}${userId}`, JSON.stringify(msgs));
  } catch {
    // Ignore
  }
}

export function loadCenterNotifications(
  userId: string,
  cityName: string
): CenterNotificationRecord[] {
  if (typeof window === 'undefined' || !userId) {
    return buildSeedNotifications(cityName);
  }
  try {
    const raw = localStorage.getItem(`${NOTIFS_KEY_PREFIX}${userId}`);
    if (!raw) {
      const seeded = buildSeedNotifications(cityName);
      localStorage.setItem(`${NOTIFS_KEY_PREFIX}${userId}`, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as CenterNotificationRecord[];
    return Array.isArray(parsed) ? parsed : buildSeedNotifications(cityName);
  } catch {
    return buildSeedNotifications(cityName);
  }
}

export function saveCenterNotifications(
  userId: string,
  items: CenterNotificationRecord[]
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(`${NOTIFS_KEY_PREFIX}${userId}`, JSON.stringify(items));
  } catch {
    // Ignore
  }
}

export function computeRecipientLocalTimeInfo(timezoneOffsetHours: number): {
  timeLabel: string;
  hour24: number;
  isNightQuietWindow: boolean;
} {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const target = new Date(utcMs + timezoneOffsetHours * 3600000);
  const hour24 = target.getHours();
  const isNightQuietWindow = hour24 >= 22 || hour24 < 7;
  const timeLabel = target.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  return { timeLabel, hour24, isNightQuietWindow };
}

export function isWithinUserQuietHours(
  cfg: QuietHoursConfig,
  category: MessageNotificationCategory
): boolean {
  if (category === 'safety_sos' && cfg.allowSafetyOverride) return false;
  if (!cfg.enabled) return false;
  const hr = new Date().getHours();
  if (cfg.startHour > cfg.endHour) {
    return hr >= cfg.startHour || hr < cfg.endHour;
  }
  return hr >= cfg.startHour && hr < cfg.endHour;
}
