import { useEffect, useMemo, useRef, useState } from 'react';
import { sanitizeHttpUrl } from '../../utils/securityValidation';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  BookOpen,
  Calendar,
  Check,
  CheckCheck,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  FileCheck2,
  FileText,
  Forward,
  Headphones,
  Image as ImageIcon,
  Inbox,
  Languages,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  Mic,
  Paperclip,
  Phone,
  Pin,
  Plus,
  Reply,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Square,
  Trash2,
  UserCheck,
  UserX,
  Users,
  Video,
  X,
} from 'lucide-react';
import { TypingIndicator } from './TypingIndicator';
import { useThreadRealtimeTyping } from './useThreadRealtimeTyping';
import { TravelerTrustPill } from '../../components/TravelerTrustBadgeModal';
import { HumanConciergePanel } from '../../components/HumanConciergePanel';
import { GLOBAL_CITIES } from '../../data/globalData';
import type {
  AppTab,
  BookingCategory,
  BookingRecord,
  CenterMessageRecord,
  CenterNotificationRecord,
  ChatConversationRecord,
  ChatQuotePayload,
  FriendPaymentRequestPayload,
  MessageNotificationCategory,
  MessageRole,
  NotificationDeliveryMode,
  PartnerRoleTag,
  PaymentMethodType,
  RichCardReference,
  SubscriptionTier,
  SupportTicketRecord,
  TravelDocumentRecord,
  TravelMessageRecord,
  UserRoleMode,
  VaultShareCardPayload,
} from '../../types';
import { auth } from '../../firebase';
import { safeParseResponseJson } from '../../utils/safeFetch';
import {
  QuoteCardBubble,
  PaymentRequestBubble,
  QuoteComposerModal,
} from '../payInChat/PayInChatCards';
import {
  isCountryModuleEnabled,
  loadPlatformConfig,
} from '../platformSettings/dynamicRatesConfig';
import {
  computeRecipientLocalTimeInfo,
  getTranslationUsageToday,
  incrementTranslationUsageToday,
  isWithinUserQuietHours,
  loadCenterMessages,
  loadCenterNotifications,
  loadConversations,
  loadMessagingPrefs,
  saveCenterMessages,
  saveCenterNotifications,
  saveConversations,
  saveMessagingPrefs,
  type MessagingPrivacyPrefs,
} from './messageCenterStore';

interface MessageCenterHubProps {
  userId: string;
  userName: string;
  userEmail: string;
  userRoleMode: UserRoleMode;
  subscriptionTier: SubscriptionTier;
  walletBalanceUsd: number;
  selectedCityId: string;
  languageName: string;
  bookings: BookingRecord[];
  legacyMessages: TravelMessageRecord[];
  travelDocuments: TravelDocumentRecord[];
  featureEnabled?: boolean;
  payInChatEnabled?: boolean;
  vaultEnabled?: boolean;
  initialThreadId?: string | null;
  initialInboxTab?: 'chats' | 'bookings' | 'support' | 'notifications';
  pendingVaultShareCard?: VaultShareCardPayload | null;
  onConsumePendingVaultShare?: () => void;
  onSendLegacyDeskMessage: (payload: {
    threadId: string;
    counterpartName: string;
    counterpartRole: MessageRole;
    city: string;
    phone: string;
    body: string;
    history: Array<{ sender: 'user' | 'counterpart'; body: string }>;
  }) => Promise<void>;
  onMarkLegacyRead: (messageIds: string[]) => Promise<void>;
  onConfirmBookingFromQuote: (payload: {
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
    cancellationPolicy?: string;
  }) => Promise<void>;
  onApproveFriendPaymentPin: (req: FriendPaymentRequestPayload) => Promise<string>;
  onOpenVault: (initialView?: 'locker' | 'scan' | 'shares' | 'emergency') => void;
  onNavigateTab: (tab: AppTab) => void;
  onStartInAppCall: (payload: {
    counterpartName: string;
    counterpartRole: MessageRole;
    city: string;
    mode: 'audio' | 'video';
  }) => void;
}

const REACTION_EMOJIS = ['👍', '❤️', '🙏', '🔥', '😂'];

export function MessageCenterHub({
  userId,
  userName,
  userEmail,
  userRoleMode,
  subscriptionTier,
  walletBalanceUsd,
  selectedCityId,
  languageName,
  bookings,
  legacyMessages,
  travelDocuments,
  featureEnabled = true,
  payInChatEnabled = true,
  vaultEnabled = true,
  initialThreadId,
  initialInboxTab,
  pendingVaultShareCard,
  onConsumePendingVaultShare,
  onSendLegacyDeskMessage,
  onMarkLegacyRead,
  onConfirmBookingFromQuote,
  onApproveFriendPaymentPin,
  onOpenVault,
  onNavigateTab,
  onStartInAppCall,
}: MessageCenterHubProps) {
  const activeCity = useMemo(
    () => GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0],
    [selectedCityId]
  );

  const platformCfg = useMemo(() => loadPlatformConfig(), []);
  const countryMessageCenterOn = isCountryModuleEnabled(activeCity.country, 'messageCenter');
  const countryPayInChatOn = isCountryModuleEnabled(activeCity.country, 'payInChat');
  const countryVaultOn = isCountryModuleEnabled(activeCity.country, 'travelVault');

  const [inboxTab, setInboxTab] = useState<'chats' | 'bookings' | 'support' | 'notifications'>(
    initialInboxTab || 'chats'
  );
  useEffect(() => {
    if (initialInboxTab) {
      setInboxTab(initialInboxTab);
    }
  }, [initialInboxTab]);
  const [conversations, setConversations] = useState<ChatConversationRecord[]>(() =>
    loadConversations(userId, selectedCityId, bookings)
  );
  const [messages, setMessages] = useState<CenterMessageRecord[]>(() =>
    loadCenterMessages(userId, selectedCityId)
  );
  const [notifications, setNotifications] = useState<CenterNotificationRecord[]>(() =>
    loadCenterNotifications(userId, activeCity.city)
  );
  const [prefs, setPrefs] = useState<MessagingPrivacyPrefs>(() => loadMessagingPrefs(userId));

  const [selectedConvId, setSelectedConvId] = useState<string>(
    initialThreadId || 'chat-partner-amina'
  );
  const [convSearch, setConvSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState('');
  const [chatSettingsOpen, setChatSettingsOpen] = useState(false);

  // Composer states
  const [draftText, setDraftText] = useState('');
  const [replyingTo, setReplyingTo] = useState<CenterMessageRecord | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<CenterMessageRecord | null>(null);
  const [schedulePickerOpen, setSchedulePickerOpen] = useState(false);
  const [scheduledDateTime, setScheduledDateTime] = useState('');
  const [nightWarningConfirm, setNightWarningConfirm] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [quoteComposerOpen, setQuoteComposerOpen] = useState(false);
  const [payRequestOpen, setPayRequestOpen] = useState(false);
  const [payRequestAmt, setPayRequestAmt] = useState('25');
  const [payRequestReason, setPayRequestReason] = useState('Split dinner / ride');
  const [vaultSharePickerOpen, setVaultSharePickerOpen] = useState(false);
  const [newTripGroupOpen, setNewTripGroupOpen] = useState(false);
  const [newGroupTitle, setNewGroupTitle] = useState('');
  const [newGroupMembersRaw, setNewGroupMembersRaw] = useState('Elena, Marcus, Tariq');

  // Voice Note Recording
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<number | null>(null);

  // AI Helpers & Translation
  const [aiHelperBusy, setAiHelperBusy] = useState(false);
  const [aiCatchUpSummary, setAiCatchUpSummary] = useState<string | null>(null);
  const [aiSuggestedReplies, setAiSuggestedReplies] = useState<string[]>([]);
  const [translationsToday, setTranslationsToday] = useState(() =>
    getTranslationUsageToday(userId)
  );
  const [safetyBanner, setSafetyBanner] = useState<string | null>(null);
  const [phishingModalUrl, setPhishingModalUrl] = useState<string | null>(null);
  const [locationOptInOpen, setLocationOptInOpen] = useState(false);
  const [locationApproxOnly, setLocationApproxOnly] = useState(true);
  const [reportModalMsg, setReportModalMsg] = useState<CenterMessageRecord | null>(null);
  const [reportReason, setReportReason] = useState<
    'scam_off_app' | 'spam' | 'abuse' | 'phishing' | 'safety'
  >('scam_off_app');
  const [notice, setNotice] = useState<string | null>(null);

  // Support Tickets
  const [supportTickets, setSupportTickets] = useState<SupportTicketRecord[]>([]);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [newTicketSubject, setNewTicketSubject] = useState('');
  const [newTicketCategory, setNewTicketCategory] =
    useState<SupportTicketRecord['category']>('question');
  const [newTicketBookingRef, setNewTicketBookingRef] = useState(
    bookings[0]?.bookingCode || ''
  );
  const [newTicketScreenshotName, setNewTicketScreenshotName] = useState('');
  const [newTicketBody, setNewTicketBody] = useState('');
  const [ticketReplyBody, setTicketReplyBody] = useState('');

  // Notification filters & settings modal
  const [notifFilter, setNotifFilter] = useState<'all' | MessageNotificationCategory>('all');
  const [notifPrefsOpen, setNotifPrefsOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Persist user changes
  useEffect(() => {
    saveConversations(userId, conversations);
  }, [userId, conversations]);

  useEffect(() => {
    saveCenterMessages(userId, messages);
  }, [userId, messages]);

  useEffect(() => {
    saveCenterNotifications(userId, notifications);
  }, [userId, notifications]);

  useEffect(() => {
    saveMessagingPrefs(userId, prefs);
  }, [userId, prefs]);

  // Sync any confirmed Firestore bookings into Bookings conversations if missing
  useEffect(() => {
    if (bookings.length === 0) return;
    setConversations((prev) => {
      let updated = false;
      const next = [...prev];
      for (const bk of bookings.slice(0, 6)) {
        const expectedId = `booking-${bk.id}`;
        if (!next.some((c) => c.id === expectedId)) {
          updated = true;
          next.unshift({
            id: expectedId,
            chatType: 'partner',
            title: `${bk.placeName} · ${bk.city}`,
            subtitle: `Booking ${bk.bookingCode} (${bk.status})`,
            cityId: selectedCityId,
            city: bk.city,
            country: bk.country,
            timezoneOffsetHours: 3,
            counterpartRole:
              bk.category === 'taxi' || bk.category === 'car_hire'
                ? 'driver'
                : bk.category === 'stay'
                  ? 'host'
                  : 'partner',
            counterpartPhone: bk.placePhone,
            verifiedPartner: true,
            online: true,
            unreadCount: 0,
            linkedBookingId: bk.id,
            linkedListingTitle: `${bk.itemTitle} (${bk.bookingCode})`,
            partnerInquiryInitiated: true,
            lastMessagePreview: `Confirmed for ${bk.checkInDate} · Escrow Protected`,
            lastMessageAtMs: bk.createdAtMs || Date.now(),
          });
        }
      }
      return updated ? next : prev;
    });
  }, [bookings, selectedCityId]);

  // Sync incoming Vault timed-share card into active conversation
  useEffect(() => {
    if (!pendingVaultShareCard) return;
    const targetConv = conversations.find((c) => c.id === selectedConvId) || conversations[0];
    if (!targetConv) return;
    const shareMsg: CenterMessageRecord = {
      id: `mc-vshare-${Date.now()}`,
      threadId: targetConv.id,
      senderUid: userId,
      senderName: userName,
      isOwn: true,
      contentType: 'vault_share',
      body: `Shared encrypted Travel Vault document: ${pendingVaultShareCard.docTitle}`,
      vaultShare: pendingVaultShareCard,
      reactions: [],
      delivered: true,
      readByRecipient: false,
      createdAtMs: Date.now(),
    };
    setMessages((prev) => [...prev, shareMsg]);
    setConversations((prev) =>
      prev.map((c) =>
        c.id === targetConv.id
          ? {
              ...c,
              lastMessagePreview: `Vault doc shared: ${pendingVaultShareCard.docTitle}`,
              lastMessageAtMs: Date.now(),
            }
          : c
      )
    );
    setNotice(`Sent "${pendingVaultShareCard.docTitle}" with timed access in ${targetConv.title}.`);
    onConsumePendingVaultShare?.();
  }, [pendingVaultShareCard, conversations, selectedConvId, userId, userName, onConsumePendingVaultShare]);

  // Sync legacy Firestore desk messages unread markers when opened
  useEffect(() => {
    const unreadIds = legacyMessages
      .filter((m) => m.sender === 'counterpart' && !m.read)
      .map((m) => m.id);
    if (unreadIds.length > 0) {
      void onMarkLegacyRead(unreadIds);
    }
  }, [legacyMessages, onMarkLegacyRead]);

  // Load Support Tickets from server
  const loadSupportTickets = async () => {
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch(`/api/message-center/support?uid=${encodeURIComponent(userId)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        cache: 'no-store',
      });
      const parsed = await safeParseResponseJson<{ tickets: SupportTicketRecord[] }>(res);
      if (parsed.ok && Array.isArray(parsed.data?.tickets)) {
        setSupportTickets(parsed.data.tickets);
        if (!activeTicketId && parsed.data.tickets[0]) {
          setActiveTicketId(parsed.data.tickets[0].id);
        }
      }
    } catch {
      // Non-blocking
    }
  };

  useEffect(() => {
    if (inboxTab === 'support') {
      void loadSupportTickets();
    }
  }, [inboxTab]);

  // Filter conversations respecting child supervision mode & archived toggle
  const visibleConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    return conversations
      .filter((c) => (showArchived ? Boolean(c.archived) : !c.archived))
      .filter((c) => {
        if (prefs.childSupervisionMode) {
          return c.chatType === 'family_group' || c.chatType === 'support';
        }
        return true;
      })
      .filter((c) => {
        if (inboxTab === 'bookings') {
          return c.chatType === 'partner' || Boolean(c.linkedBookingId);
        }
        return true;
      })
      .filter((c) => {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q) ||
          c.lastMessagePreview.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        return b.lastMessageAtMs - a.lastMessageAtMs;
      });
  }, [conversations, showArchived, prefs.childSupervisionMode, inboxTab, convSearch]);

  const activeConversation = useMemo(
    () =>
      conversations.find((c) => c.id === selectedConvId) ||
      visibleConversations[0] ||
      conversations[0],
    [conversations, selectedConvId, visibleConversations]
  );

  const { activeTypers, wsConnected, notifyTyping, stopTyping, notifyMessageSent } =
    useThreadRealtimeTyping({
      threadId: activeConversation?.id || null,
      userId,
      userName,
      enabled: prefs.typingIndicators,
    });

  const threadMessages = useMemo(() => {
    if (!activeConversation) return [];
    const q = inChatSearchQuery.trim().toLowerCase();
    return messages
      .filter((m) => m.threadId === activeConversation.id && !m.deletedForMe)
      .filter((m) => {
        if (!q) return true;
        return (
          m.body.toLowerCase().includes(q) ||
          (m.translatedBody || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  }, [messages, activeConversation, inChatSearchQuery]);

  const recipientLocalTime = useMemo(
    () => computeRecipientLocalTimeInfo(activeConversation?.timezoneOffsetHours ?? 3),
    [activeConversation]
  );

  const partnerAntiSpamLocked =
    activeConversation?.chatType === 'partner' &&
    !activeConversation?.linkedBookingId &&
    !activeConversation?.partnerInquiryInitiated;

  const canSendMessage =
    !activeConversation?.blocked &&
    !activeConversation?.leftGroup &&
    !partnerAntiSpamLocked &&
    prefs.phoneOrEmailVerified;

  const handleSelectConversation = (convId: string) => {
    stopTyping();
    setSelectedConvId(convId);
    setAiCatchUpSummary(null);
    setAiSuggestedReplies([]);
    setSafetyBanner(null);
    setNightWarningConfirm(false);
    setConversations((prev) =>
      prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c))
    );
  };

  const appendOutgoingMessage = async (
    partial: Omit<
      CenterMessageRecord,
      'id' | 'threadId' | 'senderUid' | 'senderName' | 'isOwn' | 'reactions' | 'createdAtMs'
    >
  ) => {
    if (!activeConversation) return;
    if (!canSendMessage) {
      setNotice('Messaging is currently gated for this thread (verify email/phone or initiate inquiry first).');
      return;
    }

    // Run safety scan (off-app payment & phishing check)
    let flaggedOffApp = false;
    let phishingLinks: string[] = [];
    if (partial.body.trim()) {
      try {
        const scanRes = await fetch('/api/messages/safety-scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: partial.body }),
        });
        const scanJson = await safeParseResponseJson<{
          offAppPaymentDetected?: boolean;
          phishingLinks?: string[];
          warningReason?: string;
        }>(scanRes);
        if (scanJson.ok && scanJson.data) {
          flaggedOffApp = Boolean(scanJson.data.offAppPaymentDetected);
          phishingLinks = scanJson.data.phishingLinks || [];
          if (scanJson.data.warningReason) {
            setSafetyBanner(scanJson.data.warningReason);
          }
        }
      } catch {
        // Non-blocking
      }
    }

    const nowMs = Date.now();
    const newMsg: CenterMessageRecord = {
      id: `mc-${nowMs}`,
      threadId: activeConversation.id,
      senderUid: userId,
      senderName: userName,
      isOwn: true,
      reactions: [],
      delivered: true,
      readByRecipient: prefs.readReceipts,
      flaggedOffAppPayment: flaggedOffApp,
      phishingLinks,
      createdAtMs: nowMs,
      ...partial,
    };

    setMessages((prev) => [...prev, newMsg]);
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? {
              ...c,
              lastMessagePreview: partial.scheduledForMs
                ? `Scheduled (${new Date(partial.scheduledForMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}): ${partial.body.slice(0, 60)}`
                : partial.body.slice(0, 90),
              lastMessageAtMs: nowMs,
            }
          : c
      )
    );

    void fetch('/api/message-center/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'message_sent' }),
    }).catch(() => undefined);

    if (activeConversation.id.startsWith('booking-') && partial.contentType === 'text') {
      void onSendLegacyDeskMessage({
        threadId: activeConversation.id,
        counterpartName: activeConversation.title,
        counterpartRole:
          activeConversation.counterpartRole === 'driver'
            ? 'mobility_driver'
            : 'stay_host',
        city: activeConversation.city,
        phone: activeConversation.counterpartPhone || '+1 800 555 0199',
        body: partial.body,
        history: threadMessages.slice(-6).map((m) => ({
          sender: m.isOwn ? 'user' : 'counterpart',
          body: m.body,
        })),
      });
    }
  };

  const handleSendTextOrEdit = async () => {
    const clean = draftText.trim();
    if (!clean || !activeConversation) return;

    if (editingMsgId) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === editingMsgId ? { ...m, body: clean, editedAtMs: Date.now() } : m
        )
      );
      setEditingMsgId(null);
      setDraftText('');
      setNotice('Message updated.');
      return;
    }

    if (recipientLocalTime.isNightQuietWindow && !scheduledDateTime && !nightWarningConfirm) {
      setNightWarningConfirm(true);
      return;
    }

    const scheduledMs = scheduledDateTime ? Date.parse(scheduledDateTime) : undefined;
    let bodyToSend = clean;
    if (prefs.autoTranslateOutgoing && activeConversation.city === 'Kyoto') {
      bodyToSend = `${clean} (Auto-translated preview ready for ${activeConversation.title.split(' ')[0]})`;
    }

    await appendOutgoingMessage({
      contentType: 'text',
      body: bodyToSend,
      replyToId: replyingTo?.id,
      replyToPreview: replyingTo?.body.slice(0, 80),
      scheduledForMs: scheduledMs && Number.isFinite(scheduledMs) ? scheduledMs : undefined,
    });

    notifyMessageSent(bodyToSend);
    setDraftText('');
    setReplyingTo(null);
    setScheduledDateTime('');
    setSchedulePickerOpen(false);
    setNightWarningConfirm(false);
    window.setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
  };

  const handleTranslateMessages = async (targetMsgs: CenterMessageRecord[]) => {
    const freeLimit = platformCfg.freeDailyTranslationLimit || 20;
    if (subscriptionTier === 'free' && translationsToday + targetMsgs.length > freeLimit) {
      setNotice(
        `Free tier allows ${freeLimit} message translations per day (${translationsToday} used). Upgrade to Explorer for unlimited auto-translation.`
      );
      return;
    }
    const items = targetMsgs
      .filter((m) => m.body && !m.deletedForEveryone)
      .map((m) => ({ id: m.id, text: m.body }));
    if (items.length === 0) return;

    try {
      const res = await fetch('/api/messages/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, targetLanguage: languageName }),
      });
      const parsed = await safeParseResponseJson<{
        translations?: Array<{ id: string; translatedText: string }>;
      }>(res);
      if (parsed.ok && parsed.data?.translations) {
        const map = new Map(parsed.data.translations.map((t) => [t.id, t.translatedText]));
        setMessages((prev) =>
          prev.map((m) =>
            map.has(m.id)
              ? { ...m, translatedBody: map.get(m.id), translatedLang: languageName }
              : m
          )
        );
        setTranslationsToday(incrementTranslationUsageToday(userId, items.length));
        setNotice(`Translated ${items.length} message(s) into ${languageName}.`);
      }
    } catch {
      setNotice('Unable to reach Gemini translation right now.');
    }
  };

  const handleRunAiHelper = async (mode: 'catch_up' | 'suggest_replies' | 'partner_draft') => {
    if (!prefs.aiHelpersOptIn) {
      setNotice('AI helpers are currently turned off in your Messaging Privacy settings.');
      return;
    }
    if (mode === 'catch_up' && subscriptionTier === 'free') {
      setNotice('Chat Catch-Up summaries require Explorer or Premium tier. Suggested quick replies remain available.');
      return;
    }
    if (!activeConversation) return;
    setAiHelperBusy(true);
    try {
      const res = await fetch('/api/messages/ai-helper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          threadTitle: activeConversation.title,
          city: activeConversation.city,
          language: languageName,
          roleMode: userRoleMode,
          recentMessages: threadMessages.slice(-18).map((m) => ({
            sender: m.senderName,
            body: m.body,
          })),
        }),
      });
      const parsed = await safeParseResponseJson<{
        summary?: string;
        replies?: string[];
      }>(res);
      if (parsed.ok && parsed.data) {
        if (parsed.data.summary) setAiCatchUpSummary(parsed.data.summary);
        if (Array.isArray(parsed.data.replies)) setAiSuggestedReplies(parsed.data.replies);
      }
    } finally {
      setAiHelperBusy(false);
    }
  };

  const handleToggleVoiceRecord = async () => {
    if (isRecordingVoice) {
      mediaRecorderRef.current?.stop();
      setIsRecordingVoice(false);
      if (voiceTimerRef.current) window.clearInterval(voiceTimerRef.current);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      voiceChunksRef.current = [];
      setVoiceSeconds(0);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) voiceChunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(voiceChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          void appendOutgoingMessage({
            contentType: 'voice_note',
            body: `Voice note (${Math.max(1, voiceSeconds)}s)`,
            media: {
              fileName: `voice-${Date.now()}.webm`,
              mimeType: 'audio/webm',
              sizeBytes: blob.size,
              durationSec: Math.max(1, voiceSeconds),
              dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
            },
          });
        };
        reader.readAsDataURL(blob);
      };
      rec.start();
      mediaRecorderRef.current = rec;
      setIsRecordingVoice(true);
      voiceTimerRef.current = window.setInterval(() => setVoiceSeconds((s) => s + 1), 1000);
    } catch {
      // Clean fallback simulated voice note if mic permission denied in preview iframe
      await appendOutgoingMessage({
        contentType: 'voice_note',
        body: 'Voice note preview (mic unavailable in sandbox)',
        media: {
          fileName: 'voice-memo.txt',
          mimeType: 'audio/webm',
          sizeBytes: 12400,
          durationSec: 4,
        },
      });
    }
  };

  const handleMediaFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'photo' | 'video' | 'file'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const maxBytes = subscriptionTier === 'vip' ? 20 * 1024 * 1024 : 5 * 1024 * 1024;
    if (file.size > maxBytes) {
      setNotice(
        `File exceeds ${subscriptionTier === 'vip' ? '20MB' : '5MB'} limit for your current plan.`
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      void appendOutgoingMessage({
        contentType: kind,
        body: kind === 'photo' ? `Photo: ${file.name}` : kind === 'video' ? `Video clip: ${file.name}` : `File: ${file.name}`,
        media: {
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          dataUrl: file.size <= 1_800_000 && typeof reader.result === 'string' ? reader.result : undefined,
        },
      });
    };
    reader.readAsDataURL(file);
    setAttachMenuOpen(false);
  };

  const handleShareLocationOptIn = () => {
    const shareWithCoords = (lat: number, lng: number) => {
      void appendOutgoingMessage({
        contentType: 'location',
        body: `Live location shared (${locationApproxOnly ? 'Approximate neighborhood' : 'Exact GPS'} · 1h)`,
        locationShare: {
          lat,
          lng,
          areaLabel: activeCity.city,
          city: activeCity.city,
          approximateOnly: locationApproxOnly,
          expiresAtMs: Date.now() + 3600 * 1000,
        },
      });
      setLocationOptInOpen(false);
    };

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => shareWithCoords(pos.coords.latitude, pos.coords.longitude),
        () => shareWithCoords(activeCity.center.lat, activeCity.center.lng),
        { timeout: 2500 }
      );
    } else {
      shareWithCoords(activeCity.center.lat, activeCity.center.lng);
    }
  };

  const handleSendQuote = async (draft: {
    serviceTitle: string;
    category: BookingCategory;
    serviceDateIso: string;
    partySize: number;
    totalUsd: number;
    inclusions: string[];
    cancellationPolicy: string;
    expiryHours: number;
  }) => {
    if (!activeConversation) return;
    const now = Date.now();
    const quote: ChatQuotePayload = {
      id: `quote-${now}`,
      threadId: activeConversation.id,
      partnerId: activeConversation.id,
      partnerName: activeConversation.title,
      partnerRole:
        activeConversation.counterpartRole &&
        ['partner', 'guide', 'driver', 'host', 'seller', 'owner'].includes(
          activeConversation.counterpartRole
        )
          ? (activeConversation.counterpartRole as PartnerRoleTag)
          : 'partner',
      serviceTitle: draft.serviceTitle,
      category: draft.category,
      cityId: activeConversation.cityId,
      city: activeConversation.city,
      country: activeConversation.country,
      serviceDateIso: draft.serviceDateIso,
      partySize: draft.partySize,
      totalUsd: draft.totalUsd,
      inclusions: draft.inclusions,
      cancellationPolicy: draft.cancellationPolicy,
      expiresAtMs: now + draft.expiryHours * 3600 * 1000,
      status: 'pending',
      createdAtMs: now,
      updatedAtMs: now,
    };

    await appendOutgoingMessage({
      contentType: 'quote_card',
      body: `Pay-in-Chat Quote: ${quote.serviceTitle} ($${quote.totalUsd.toFixed(2)})`,
      quote,
    });
    void fetch('/api/message-center/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'quote_sent' }),
    }).catch(() => undefined);
  };

  const handleAcceptAndPayQuote = async (
    quote: ChatQuotePayload,
    method: PaymentMethodType
  ) => {
    const commissionUsd = Number((quote.totalUsd * 0.1).toFixed(2));
    const partnerShareUsd = Number((quote.totalUsd - commissionUsd).toFixed(2));
    const bookingCode = `VGC-${Date.now().toString().slice(-6)}`;
    const txnCode = `TXN-${Date.now().toString().slice(-6)}`;

    await onConfirmBookingFromQuote({
      category: quote.category,
      itemTitle: quote.serviceTitle,
      placeName: quote.partnerName,
      city: quote.city,
      country: quote.country,
      placePhone: '+254 700 000 100',
      amountUsd: quote.totalUsd,
      commissionUsd,
      checkInDate: quote.serviceDateIso,
      paymentMethod: method,
      bookingCode,
      partnerId: quote.partnerId,
      partnerShareUsd,
      cancellationPolicy: quote.cancellationPolicy,
    });

    setMessages((prev) =>
      prev.map((m) =>
        m.quote?.id === quote.id
          ? {
              ...m,
              quote: {
                ...m.quote,
                status: 'accepted_paid',
                bookingCode,
                transactionCode: txnCode,
                updatedAtMs: Date.now(),
              },
            }
          : m
      )
    );
    void fetch('/api/message-center/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'quote_paid', amountUsd: quote.totalUsd }),
    }).catch(() => undefined);
    setNotice(`Quote paid & confirmed! Escrow Booking Code: ${bookingCode}.`);
  };

  const handleSubmitReport = async () => {
    if (!reportModalMsg || !activeConversation) return;
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      await fetch('/api/message-center/reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          threadId: activeConversation.id,
          messageId: reportModalMsg.id,
          reportedUserId: reportModalMsg.senderUid,
          reportedUserName: reportModalMsg.senderName,
          reporterName: userName,
          reason: reportReason,
          excerpt: reportModalMsg.body,
        }),
      });
      setNotice('Message reported to Navia Owner Safety Queue. Only this reported excerpt was shared.');
      setReportModalMsg(null);
    } catch {
      setNotice('Report saved for moderation.');
      setReportModalMsg(null);
    }
  };

  const handleExportThreadJson = () => {
    if (!activeConversation) return;
    const blob = new Blob(
      [JSON.stringify({ conversation: activeConversation, messages: threadMessages }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `navia-chat-${activeConversation.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Exported chat archive to JSON.');
  };

  const handleCreateTripGroup = () => {
    if (!newGroupTitle.trim()) return;
    if (subscriptionTier === 'free') {
      setNotice('Group chats require Explorer or Premium tier (up to 20 members on Explorer).');
      return;
    }
    const members = newGroupMembersRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, platformCfg.explorerGroupChatMaxMembers || 20);
    const id = `trip-grp-${Date.now()}`;
    const newConv: ChatConversationRecord = {
      id,
      chatType: 'trip_group',
      title: newGroupTitle.trim(),
      subtitle: `Private Trip Group · ${members.length + 1} Travelers`,
      cityId: activeCity.id,
      city: activeCity.city,
      country: activeCity.country,
      timezoneOffsetHours: 3,
      counterpartRole: 'group',
      online: true,
      unreadCount: 0,
      memberNames: ['You', ...members],
      lastMessagePreview: 'Group trip chat created.',
      lastMessageAtMs: Date.now(),
    };
    setConversations((prev) => [newConv, ...prev]);
    setSelectedConvId(id);
    setNewGroupTitle('');
    setNewTripGroupOpen(false);
  };

  const handleCreateSupportTicket = async () => {
    if (!newTicketBody.trim()) return;
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch('/api/message-center/support', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          requesterName: userName,
          requesterEmail: userEmail,
          subject: newTicketSubject.trim() || 'Booking / Payment Support',
          category: newTicketCategory,
          attachedBookingRef: newTicketBookingRef || undefined,
          attachedScreenshotName: newTicketScreenshotName || undefined,
          message: newTicketBody.trim(),
        }),
      });
      const parsed = await safeParseResponseJson<{ ok?: boolean; ticket?: SupportTicketRecord }>(res);
      if (parsed.ok && parsed.data?.ticket) {
        setSupportTickets((prev) => [parsed.data!.ticket!, ...prev]);
        setActiveTicketId(parsed.data.ticket.id);
        setNewTicketSubject('');
        setNewTicketBody('');
        setNewTicketScreenshotName('');
        setNotice('Support request sent directly to the Navia Owner Desk.');
      }
    } catch {
      setNotice('Unable to send support ticket right now.');
    }
  };

  const handleReplySupportTicket = async (ticketId: string) => {
    if (!ticketReplyBody.trim()) return;
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    const res = await fetch('/api/message-center/support', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        ticketId,
        requesterName: userName,
        message: ticketReplyBody.trim(),
      }),
    });
    const parsed = await safeParseResponseJson<{ ok?: boolean; ticket?: SupportTicketRecord }>(res);
    if (parsed.ok && parsed.data?.ticket) {
      setSupportTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? parsed.data!.ticket! : t))
      );
      setTicketReplyBody('');
    }
  };

  const unreadNotifsCount = notifications.filter((n) => !n.read).length;

  if (!featureEnabled || !countryMessageCenterOn) {
    return (
      <div className="max-w-2xl mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-8 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto" />
        <h2 className="font-display text-lg font-bold">
          Message Center Temporarily Paused for {activeCity.country}
        </h2>
        <p className="text-xs text-slate-500">
          Safety alerts, SOS, and active booking support remain open. Switch country or contact Navia Support.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Message Center Command Header */}
      <section className="rounded-2xl bg-[#0B1D3A] text-white p-4 sm:p-5 border border-teal-500/30 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Navia Unified Message Center</span>
          </div>
          <h1 className="font-display text-xl font-bold mt-0.5">
            Chats, Bookings, Pay-in-Chat, Travel Vault &amp; Notifications
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {vaultEnabled && countryVaultOn && (
            <button
              type="button"
              onClick={() => onOpenVault('locker')}
              className="px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0f766e] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileCheck2 className="w-4 h-4" />
              <span>Travel Vault ({travelDocuments.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setChatSettingsOpen((v) => !v)}
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-teal-300" />
            <span>Privacy &amp; Child Controls</span>
          </button>
        </div>
      </section>

      {/* Inbox Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5 bg-white dark:bg-[#0B1D3A] p-1 rounded-xl border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'chats', label: 'Chats', icon: MessageSquare },
              { id: 'bookings', label: 'Bookings', icon: Calendar },
              { id: 'support', label: 'Support', icon: Headphones },
              {
                id: 'notifications',
                label: `Notifications${unreadNotifsCount > 0 ? ` (${unreadNotifsCount})` : ''}`,
                icon: Bell,
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setInboxTab(t.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer min-h-[40px] ${
                  inboxTab === t.id
                    ? 'bg-[#0D9488] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <TravelerTrustPill uid={userId} compact />
          <span>Protected by transport/at-rest encryption &amp; scam detection</span>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-900 dark:text-emerald-100 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Privacy & Child Account Controls Drawer */}
      {chatSettingsOpen && (
        <section className="rounded-2xl border border-teal-500/30 bg-white dark:bg-[#0B1D3A] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#061021]">
            <span>Read Receipts</span>
            <input
              type="checkbox"
              checked={prefs.readReceipts}
              onChange={(e) => setPrefs({ ...prefs, readReceipts: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#061021]">
            <span>Typing Indicators</span>
            <input
              type="checkbox"
              checked={prefs.typingIndicators}
              onChange={(e) => setPrefs({ ...prefs, typingIndicators: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#061021]">
            <span>Show Online Status</span>
            <input
              type="checkbox"
              checked={prefs.showOnlineStatus}
              onChange={(e) => setPrefs({ ...prefs, showOnlineStatus: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#061021]">
            <span>AI Helpers (Tap-Only)</span>
            <input
              type="checkbox"
              checked={prefs.aiHelpersOptIn}
              onChange={(e) => setPrefs({ ...prefs, aiHelpersOptIn: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#061021]">
            <span>Supervised Child Mode</span>
            <input
              type="checkbox"
              checked={prefs.childSupervisionMode}
              onChange={(e) => setPrefs({ ...prefs, childSupervisionMode: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#061021]">
            <span>Verified Email/Phone Gate</span>
            <input
              type="checkbox"
              checked={prefs.phoneOrEmailVerified}
              onChange={(e) => setPrefs({ ...prefs, phoneOrEmailVerified: e.target.checked })}
            />
          </label>
          <button
            type="button"
            onClick={() => onNavigateTab('privacy')}
            className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold text-left hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Open Privacy &amp; Data Center (View Full Disclosures &amp; Export) →
          </button>
        </section>
      )}

      {/* CHATS & BOOKINGS SPLIT INBOX */}
      {(inboxTab === 'chats' || inboxTab === 'bookings') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Thread List */}
          <aside className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-3.5 space-y-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={convSearch}
                  onChange={(e) => setConvSearch(e.target.value)}
                  placeholder="Search people, partners, cities..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
                />
              </div>
              <button
                type="button"
                onClick={() => setNewTripGroupOpen((v) => !v)}
                title="New Trip Group Chat"
                className="p-2 rounded-xl bg-[#0D9488] text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {newTripGroupOpen && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#061021] border border-teal-500/30 space-y-2 text-xs">
                <div className="font-bold">Create Private Trip Group</div>
                <input
                  type="text"
                  value={newGroupTitle}
                  onChange={(e) => setNewGroupTitle(e.target.value)}
                  placeholder="Group title (e.g. Zanzibar Friends)"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                />
                <input
                  type="text"
                  value={newGroupMembersRaw}
                  onChange={(e) => setNewGroupMembersRaw(e.target.value)}
                  placeholder="Comma-separated travelers"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                />
                <button
                  type="button"
                  onClick={handleCreateTripGroup}
                  className="w-full py-1.5 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
                >
                  Create Group
                </button>
              </div>
            )}

            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>{visibleConversations.length} conversation(s)</span>
              <button
                type="button"
                onClick={() => setShowArchived((v) => !v)}
                className="font-semibold text-[#0D9488] cursor-pointer"
              >
                {showArchived ? 'Back to Active' : 'View Archived'}
              </button>
            </div>

            <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
              {visibleConversations.map((c) => {
                const isActive = activeConversation?.id === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => handleSelectConversation(c.id)}
                    className={`rounded-xl p-3 border cursor-pointer transition ${
                      isActive
                        ? 'border-[#0D9488] bg-teal-50/70 dark:bg-teal-950/30'
                        : 'border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-[#061021]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative w-9 h-9 rounded-full bg-[#0B1D3A] dark:bg-teal-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
                          {c.title.slice(0, 2).toUpperCase()}
                          {c.online && prefs.showOnlineStatus && (
                            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-[#0B1D3A]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <span className="font-bold text-xs text-[#0B1D3A] dark:text-white truncate">
                              {c.title}
                            </span>
                            {c.pinned && <Pin className="w-3 h-3 text-[#EA580C] shrink-0" />}
                            {c.muted && <BellOff className="w-3 h-3 text-slate-400 shrink-0" />}
                          </div>
                          <div className="text-[10px] text-[#0D9488] truncate">
                            {c.chatType.replace('_', ' ')} · {c.city}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-[10px] text-slate-400">
                          {new Date(c.lastMessageAtMs).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                        {c.unreadCount > 0 && (
                          <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#EA580C] text-white text-[10px] font-bold mt-1">
                            {c.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-1.5">
                      {c.lastMessagePreview}
                    </p>

                    <div
                      className="flex items-center gap-2 mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/70 text-[10px] text-slate-500"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setConversations((prev) =>
                            prev.map((x) => (x.id === c.id ? { ...x, pinned: !x.pinned } : x))
                          )
                        }
                        className="hover:text-[#0D9488] cursor-pointer"
                      >
                        {c.pinned ? 'Unpin' : 'Pin'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConversations((prev) =>
                            prev.map((x) => (x.id === c.id ? { ...x, muted: !x.muted } : x))
                          )
                        }
                        className="hover:text-[#0D9488] cursor-pointer"
                      >
                        {c.muted ? 'Unmute' : 'Mute'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConversations((prev) =>
                            prev.map((x) => (x.id === c.id ? { ...x, archived: !x.archived } : x))
                          )
                        }
                        className="hover:text-[#0D9488] cursor-pointer"
                      >
                        {c.archived ? 'Restore' : 'Archive'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConversations((prev) => prev.filter((x) => x.id !== c.id))
                        }
                        className="hover:text-rose-600 cursor-pointer ml-auto"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Right Conversation Thread */}
          <main className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] flex flex-col min-h-[600px]">
            {activeConversation ? (
              <>
                {/* Thread Header */}
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="font-display text-sm sm:text-base font-bold text-[#0B1D3A] dark:text-white">
                          {activeConversation.title}
                        </h2>
                        {activeConversation.verifiedPartner && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200 text-[10px] font-bold">
                            Verified Partner
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {activeTypers.length > 0 ? (
                          <span className="text-[#0D9488] dark:text-teal-300 font-semibold">
                            {activeTypers.map((t) => t.senderName).join(', ')} typing…
                          </span>
                        ) : (
                          <>
                            {activeConversation.subtitle} ·{' '}
                            {prefs.showOnlineStatus
                              ? activeConversation.online
                                ? 'Online now'
                                : 'Recently active'
                              : 'Status hidden'}
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={Boolean(activeConversation.blocked)}
                        onClick={() =>
                          onStartInAppCall({
                            counterpartName: activeConversation.title,
                            counterpartRole:
                              activeConversation.counterpartRole === 'driver'
                                ? 'mobility_driver'
                                : 'stay_host',
                            city: activeConversation.city,
                            mode: 'audio',
                          })
                        }
                        className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-900/40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#0D9488]" />
                        <span>Call</span>
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(activeConversation.blocked)}
                        onClick={() =>
                          onStartInAppCall({
                            counterpartName: activeConversation.title,
                            counterpartRole:
                              activeConversation.counterpartRole === 'driver'
                                ? 'mobility_driver'
                                : 'stay_host',
                            city: activeConversation.city,
                            mode: 'video',
                          })
                        }
                        className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-900/40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Video className="w-3.5 h-3.5 text-[#0D9488]" />
                        <span>Video</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTranslateMessages(threadMessages)}
                        className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        title="Translate whole chat with Gemini"
                      >
                        <Languages className="w-3.5 h-3.5 text-[#EA580C]" />
                        <span>Translate All</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setInChatSearchOpen((v) => !v)}
                        className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 cursor-pointer"
                        title="Search inside chat"
                      >
                        <Search className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleExportThreadJson}
                        className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 cursor-pointer"
                        title="Export chat data"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConversations((prev) =>
                            prev.map((c) =>
                              c.id === activeConversation.id
                                ? { ...c, blocked: !c.blocked }
                                : c
                            )
                          )
                        }
                        className={`p-2 rounded-xl cursor-pointer ${
                          activeConversation.blocked
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-rose-600'
                        }`}
                        title={activeConversation.blocked ? 'Unblock User' : 'Block User'}
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                      {(activeConversation.chatType === 'trip_group' ||
                        activeConversation.chatType === 'family_group') && (
                        <button
                          type="button"
                          onClick={() =>
                            setConversations((prev) =>
                              prev.map((c) =>
                                c.id === activeConversation.id
                                  ? { ...c, leftGroup: true }
                                  : c
                              )
                            )
                          }
                          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 cursor-pointer"
                          title="Leave Group Chat"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Recipient Local Time Ribbon + Night Warning */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-[#061021] px-3 py-2 text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#0D9488]" />
                      <span>
                        Recipient local time in <strong>{activeConversation.city}</strong>:{' '}
                        <strong className="font-mono">{recipientLocalTime.timeLabel}</strong>
                      </span>
                    </div>
                    {recipientLocalTime.isNightQuietWindow && (
                      <span className="text-amber-700 dark:text-amber-300 font-semibold">
                        Quiet night hours there — consider scheduling for morning
                      </span>
                    )}
                  </div>

                  {/* Related Booking or Listing Pinned Context */}
                  {activeConversation.linkedListingTitle && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-500/30 bg-teal-50/60 dark:bg-teal-950/25 px-3 py-2 text-[11px]">
                      <span>
                        <strong>Linked Booking / Listing:</strong>{' '}
                        {activeConversation.linkedListingTitle}
                      </span>
                      {partnerAntiSpamLocked && (
                        <button
                          type="button"
                          onClick={() =>
                            setConversations((prev) =>
                              prev.map((c) =>
                                c.id === activeConversation.id
                                  ? { ...c, partnerInquiryInitiated: true }
                                  : c
                              )
                            )
                          }
                          className="px-3 py-1 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
                        >
                          Start Verified Inquiry
                        </button>
                      )}
                    </div>
                  )}

                  {/* Family Head Child Supervision Notice */}
                  {activeConversation.chatType === 'family_group' && (
                    <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-300/40 px-3 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <strong>Family Safeguard:</strong> Child members (Maya) can message only approved family contacts; Family Head can audit contact list.
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigateTab('family')}
                        className="font-bold text-[#0D9488] cursor-pointer"
                      >
                        Manage Family Circle →
                      </button>
                    </div>
                  )}

                  {inChatSearchOpen && (
                    <input
                      type="text"
                      value={inChatSearchQuery}
                      onChange={(e) => setInChatSearchQuery(e.target.value)}
                      placeholder="Filter messages inside this chat..."
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
                    />
                  )}

                  {/* Opt-In Gemini AI Helper Strip */}
                  {prefs.aiHelpersOptIn && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        disabled={aiHelperBusy}
                        onClick={() => void handleRunAiHelper('catch_up')}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3 text-[#0D9488]" />
                        <span>Catch Me Up</span>
                      </button>
                      <button
                        type="button"
                        disabled={aiHelperBusy}
                        onClick={() =>
                          void handleRunAiHelper(
                            userRoleMode === 'partner' ? 'partner_draft' : 'suggest_replies'
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3 text-[#EA580C]" />
                        <span>
                          {userRoleMode === 'partner'
                            ? 'AI Draft Partner Replies'
                            : 'Suggest Quick Replies'}
                        </span>
                      </button>
                      <span className="text-[10px] text-slate-400 ml-auto">
                        Translations today: {translationsToday}
                        {subscriptionTier === 'free'
                          ? `/${platformCfg.freeDailyTranslationLimit}`
                          : ' (Unlimited)'}
                      </span>
                    </div>
                  )}

                  {aiCatchUpSummary && (
                    <div className="rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-500/30 p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between font-bold text-[#0D9488]">
                        <span>Gemini Chat Summary</span>
                        <button
                          type="button"
                          onClick={() => setAiCatchUpSummary(null)}
                          className="cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-slate-700 dark:text-slate-200 whitespace-pre-line">
                        {aiCatchUpSummary}
                      </p>
                    </div>
                  )}
                </div>

                {/* Partner Anti-Spam Guard Banner */}
                {partnerAntiSpamLocked && (
                  <div className="m-4 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs space-y-2">
                    <div className="font-bold text-amber-900 dark:text-amber-200">
                      Partner Anti-Spam Protection Active
                    </div>
                    <p className="text-amber-800 dark:text-amber-300">
                      Partners and sellers cannot message travelers until an official booking exists or you start an inquiry from their listing. Click <strong>Start Verified Inquiry</strong> above to unlock messaging.
                    </p>
                  </div>
                )}

                {safetyBanner && (
                  <div className="mx-4 mt-3 rounded-xl border border-rose-400 bg-rose-50 dark:bg-rose-950/35 p-3 text-xs text-rose-900 dark:text-rose-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{safetyBanner}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (threadMessages[threadMessages.length - 1]) {
                          setReportModalMsg(threadMessages[threadMessages.length - 1]);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer shrink-0"
                    >
                      Report
                    </button>
                  </div>
                )}

                {/* Messages Feed */}
                <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[420px]">
                  {threadMessages.map((msg) => {
                    const editableWindow = msg.isOwn && Date.now() - msg.createdAtMs < 5 * 60 * 1000;
                    const urlMatches = msg.body.match(/https?:\/\/[^\s<>"']+/gi) || [];

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${msg.isOwn ? 'items-end' : 'items-start'}`}
                      >
                        <div className="text-[10px] text-slate-400 mb-0.5 px-1">
                          {msg.senderName} ·{' '}
                          {new Date(msg.createdAtMs).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                          {msg.editedAtMs ? ' (edited)' : ''}
                          {msg.scheduledForMs ? ' (scheduled)' : ''}
                          {msg.forwardedFrom ? ` · Forwarded from ${msg.forwardedFrom}` : ''}
                        </div>

                        {msg.deletedForEveryone ? (
                          <div className="px-3.5 py-2 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-xs italic text-slate-400">
                            Message deleted for everyone
                          </div>
                        ) : msg.contentType === 'quote_card' && msg.quote && payInChatEnabled && countryPayInChatOn ? (
                          <QuoteCardBubble
                            quote={msg.quote}
                            isUserPartnerView={userRoleMode === 'partner'}
                            walletBalanceUsd={walletBalanceUsd}
                            onAcceptAndPay={handleAcceptAndPayQuote}
                            onRequestChange={(qId, note) => {
                              setMessages((prev) =>
                                prev.map((x) =>
                                  x.quote?.id === qId
                                    ? {
                                        ...x,
                                        quote: {
                                          ...x.quote,
                                          status: 'change_requested',
                                          changeNote: note,
                                          updatedAtMs: Date.now(),
                                        },
                                      }
                                    : x
                                )
                              );
                            }}
                            onReplaceQuote={(oldId, updated) => {
                              setMessages((prev) =>
                                prev.map((x) =>
                                  x.quote?.id === oldId
                                    ? {
                                        ...x,
                                        quote: { ...x.quote, status: 'replaced', updatedAtMs: Date.now() },
                                      }
                                    : x
                                )
                              );
                              void appendOutgoingMessage({
                                contentType: 'quote_card',
                                body: `Updated Pay-in-Chat Quote ($${updated.totalUsd})`,
                                quote: {
                                  ...msg.quote!,
                                  id: `quote-${Date.now()}`,
                                  totalUsd: updated.totalUsd || msg.quote!.totalUsd,
                                  serviceDateIso: updated.serviceDateIso || msg.quote!.serviceDateIso,
                                  status: 'pending',
                                  createdAtMs: Date.now(),
                                  updatedAtMs: Date.now(),
                                },
                              });
                            }}
                            onReportProblem={() => setInboxTab('support')}
                          />
                        ) : msg.contentType === 'payment_request' && msg.paymentRequest ? (
                          <PaymentRequestBubble
                            request={msg.paymentRequest}
                            onApproveWithPin={async (req) => {
                              const txnCode = await onApproveFriendPaymentPin(req);
                              setMessages((prev) =>
                                prev.map((x) =>
                                  x.paymentRequest?.id === req.id
                                    ? {
                                        ...x,
                                        paymentRequest: {
                                          ...x.paymentRequest,
                                          status: 'paid',
                                          transactionCode: txnCode,
                                        },
                                      }
                                    : x
                                )
                              );
                            }}
                            onDecline={(reqId) => {
                              setMessages((prev) =>
                                prev.map((x) =>
                                  x.paymentRequest?.id === reqId
                                    ? {
                                        ...x,
                                        paymentRequest: { ...x.paymentRequest, status: 'declined' },
                                      }
                                    : x
                                )
                              );
                            }}
                          />
                        ) : msg.contentType === 'vault_share' && msg.vaultShare ? (
                          <div className="rounded-2xl border border-indigo-400/40 bg-indigo-50/70 dark:bg-indigo-950/30 p-3.5 text-xs space-y-2 max-w-sm">
                            <div className="font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                              <FileCheck2 className="w-4 h-4 text-[#0D9488]" />
                              <span>Timed Vault Document Share</span>
                            </div>
                            <div>
                              <strong>{msg.vaultShare.docTitle}</strong> ·{' '}
                              {msg.vaultShare.permission === 'view_only' ? 'View Only' : 'Allow Download'}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Expires {new Date(msg.vaultShare.expiresAtMs).toLocaleString()}
                            </div>
                            {msg.vaultShare.revoked ? (
                              <span className="inline-block px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">
                                Access Revoked
                              </span>
                            ) : (
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={() => onOpenVault('shares')}
                                  className="px-2.5 py-1 rounded-lg bg-[#0D9488] text-white font-semibold text-[11px] cursor-pointer"
                                >
                                  Audit Log
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMessages((prev) =>
                                      prev.map((x) =>
                                        x.id === msg.id && x.vaultShare
                                          ? { ...x, vaultShare: { ...x.vaultShare, revoked: true } }
                                          : x
                                      )
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold text-[11px] cursor-pointer"
                                >
                                  Revoke Now
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div
                            className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 text-xs space-y-2 ${
                              msg.isOwn
                                ? 'bg-[#0D9488] text-white'
                                : 'bg-slate-100 dark:bg-[#061021] text-[#0B1D3A] dark:text-slate-100 border border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            {msg.replyToPreview && (
                              <div className="border-l-2 border-white/60 pl-2 text-[10px] opacity-85">
                                Replying to: {msg.replyToPreview}
                              </div>
                            )}

                            {msg.flaggedOffAppPayment && (
                              <div className="rounded-lg bg-rose-600 text-white p-2 text-[11px] font-semibold">
                                Warning: For your protection, pay inside Navia Global. Payments outside the app are not covered by booking protection.
                              </div>
                            )}

                            <p className="leading-relaxed whitespace-pre-wrap">{msg.body}</p>

                            {msg.translatedBody && (
                              <div className="rounded-lg bg-black/10 dark:bg-white/10 p-2 text-[11px]">
                                <span className="font-bold">Translated ({msg.translatedLang}): </span>
                                {msg.translatedBody}
                              </div>
                            )}

                            {msg.media?.dataUrl && msg.contentType === 'photo' && (
                              <img
                                src={msg.media.dataUrl}
                                alt={msg.media.fileName}
                                className="rounded-xl max-h-52 object-cover"
                              />
                            )}
                            {msg.media?.dataUrl && msg.contentType === 'video' && (
                              <video src={msg.media.dataUrl} controls className="rounded-xl max-h-52" />
                            )}
                            {msg.media?.dataUrl && msg.contentType === 'voice_note' && (
                              <audio src={msg.media.dataUrl} controls className="h-8 max-w-full" />
                            )}

                            {msg.locationShare && (
                              <div className="rounded-xl bg-black/15 p-2.5 text-[11px] space-y-1">
                                <div className="font-bold flex items-center gap-1">
                                  <MapPin className="w-3.5 h-3.5" />
                                  <span>
                                    {msg.locationShare.stopped
                                      ? 'Live Location Stopped'
                                      : `Live Location (${msg.locationShare.approximateOnly ? '~1km Approx' : 'Exact'})`}
                                  </span>
                                </div>
                                <div>
                                  {msg.locationShare.city} ({msg.locationShare.lat.toFixed(3)},{' '}
                                  {msg.locationShare.lng.toFixed(3)})
                                </div>
                                {!msg.locationShare.stopped && msg.isOwn && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMessages((prev) =>
                                        prev.map((x) =>
                                          x.id === msg.id && x.locationShare
                                            ? {
                                                ...x,
                                                locationShare: { ...x.locationShare, stopped: true },
                                              }
                                            : x
                                        )
                                      )
                                    }
                                    className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold cursor-pointer"
                                  >
                                    Stop Sharing
                                  </button>
                                )}
                              </div>
                            )}

                            {msg.richCard && (
                              <div className="rounded-xl bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white p-2.5 border border-slate-200 dark:border-slate-700 space-y-1">
                                <div className="text-[10px] font-bold text-[#EA580C]">
                                  {msg.richCard.badge || 'Shared Card'}
                                </div>
                                <div className="font-bold">{msg.richCard.title}</div>
                                <div className="text-[11px] text-slate-500">
                                  {msg.richCard.subtitle} {msg.richCard.priceLabel ? `· ${msg.richCard.priceLabel}` : ''}
                                </div>
                                {msg.richCard.targetTab && (
                                  <button
                                    type="button"
                                    onClick={() => onNavigateTab(msg.richCard!.targetTab!)}
                                    className="text-[11px] font-bold text-[#0D9488] cursor-pointer"
                                  >
                                    Open in Navia →
                                  </button>
                                )}
                              </div>
                            )}

                            {urlMatches.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {urlMatches.map((u) => (
                                  <button
                                    key={u}
                                    type="button"
                                    onClick={() => setPhishingModalUrl(u)}
                                    className="inline-flex items-center gap-1 underline text-[11px] cursor-pointer"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>Check External Link</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Message Footer Actions + Reactions */}
                        {!msg.deletedForEveryone && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-slate-500">
                            {msg.reactions.map((r) => (
                              <span
                                key={r.emoji}
                                className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800"
                              >
                                {r.emoji} {r.users.length}
                              </span>
                            ))}
                            {REACTION_EMOJIS.slice(0, 3).map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() =>
                                  setMessages((prev) =>
                                    prev.map((x) => {
                                      if (x.id !== msg.id) return x;
                                      const existing = x.reactions.find((r) => r.emoji === em);
                                      const nextReactions = existing
                                        ? x.reactions.map((r) =>
                                            r.emoji === em
                                              ? {
                                                  ...r,
                                                  users: r.users.includes('You')
                                                    ? r.users.filter((u) => u !== 'You')
                                                    : [...r.users, 'You'],
                                                }
                                              : r
                                          )
                                        : [...x.reactions, { emoji: em, users: ['You'] }];
                                      return { ...x, reactions: nextReactions.filter((r) => r.users.length > 0) };
                                    })
                                  )
                                }
                                className="hover:scale-110 cursor-pointer"
                              >
                                {em}
                              </button>
                            ))}
                            {!msg.isOwn && (
                              <button
                                type="button"
                                onClick={() => void handleTranslateMessages([msg])}
                                className="hover:text-[#0D9488] cursor-pointer"
                              >
                                Translate
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setReplyingTo(msg)}
                              className="hover:text-[#0D9488] cursor-pointer inline-flex items-center gap-0.5"
                            >
                              <Reply className="w-2.5 h-2.5" /> Reply
                            </button>
                            <button
                              type="button"
                              onClick={() => setForwardingMsg(msg)}
                              className="hover:text-[#0D9488] cursor-pointer inline-flex items-center gap-0.5"
                            >
                              <Forward className="w-2.5 h-2.5" /> Forward
                            </button>
                            {editableWindow && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(msg.id);
                                  setDraftText(msg.body);
                                }}
                                className="hover:text-[#0D9488] cursor-pointer inline-flex items-center gap-0.5"
                              >
                                <Edit3 className="w-2.5 h-2.5" /> Edit
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setMessages((prev) =>
                                  prev.map((x) =>
                                    x.id === msg.id ? { ...x, deletedForMe: true } : x
                                  )
                                )
                              }
                              className="hover:text-rose-600 cursor-pointer"
                            >
                              Delete (Me)
                            </button>
                            {msg.isOwn && (
                              <button
                                type="button"
                                onClick={() =>
                                  setMessages((prev) =>
                                    prev.map((x) =>
                                      x.id === msg.id
                                        ? { ...x, deletedForEveryone: true, body: 'Deleted' }
                                        : x
                                    )
                                  )
                                }
                                className="hover:text-rose-600 cursor-pointer"
                              >
                                Unsend
                              </button>
                            )}
                            {!msg.isOwn && (
                              <button
                                type="button"
                                onClick={() => setReportModalMsg(msg)}
                                className="hover:text-rose-600 cursor-pointer"
                              >
                                Report
                              </button>
                            )}
                            {msg.isOwn && prefs.readReceipts && (
                              <span className="inline-flex items-center text-[#0D9488]">
                                {msg.readByRecipient ? (
                                  <CheckCheck className="w-3 h-3" />
                                ) : (
                                  <Check className="w-3 h-3" />
                                )}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* AI Suggested Replies */}
                {aiSuggestedReplies.length > 0 && (
                  <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5">
                    {aiSuggestedReplies.map((r, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setDraftText(r)}
                        className="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/35 border border-teal-500/30 text-[11px] text-left hover:bg-teal-100 cursor-pointer"
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                )}

                {/* Night-time Schedule Confirmation Banner */}
                {nightWarningConfirm && (
                  <div className="mx-4 mb-2 rounded-xl border border-amber-400 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
                    <span>
                      It&apos;s {recipientLocalTime.timeLabel} for{' '}
                      <strong>{activeConversation.title.split(' ')[0]}</strong>. Send now or schedule for 08:00?
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSendTextOrEdit()}
                        className="px-3 py-1 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
                      >
                        Send Now
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const morning = new Date(Date.now() + 8 * 3600 * 1000)
                            .toISOString()
                            .slice(0, 16);
                          setScheduledDateTime(morning);
                          setSchedulePickerOpen(true);
                          setNightWarningConfirm(false);
                        }}
                        className="px-3 py-1 rounded-lg bg-[#EA580C] text-white font-bold cursor-pointer"
                      >
                        Schedule
                      </button>
                    </div>
                  </div>
                )}

                {/* Composer Toolbar + Input */}
                <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                  <TypingIndicator typers={activeTypers} wsConnected={wsConnected} />
                  {(replyingTo || editingMsgId) && (
                    <div className="flex items-center justify-between bg-slate-50 dark:bg-[#061021] px-3 py-1.5 rounded-lg text-[11px]">
                      <span>
                        {editingMsgId
                          ? 'Editing message (5-min window)'
                          : `Replying to ${replyingTo?.senderName}: ${replyingTo?.body.slice(0, 50)}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingTo(null);
                          setEditingMsgId(null);
                        }}
                        className="cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {schedulePickerOpen && (
                    <div className="flex flex-wrap items-center gap-2 text-xs bg-slate-50 dark:bg-[#061021] p-2 rounded-xl">
                      <Clock className="w-3.5 h-3.5 text-[#EA580C]" />
                      <span>Deliver at:</span>
                      <input
                        type="datetime-local"
                        value={scheduledDateTime}
                        onChange={(e) => setScheduledDateTime(e.target.value)}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setSchedulePickerOpen(false);
                          setScheduledDateTime('');
                        }}
                        className="text-[11px] text-rose-600 font-semibold cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  )}

                  {attachMenuOpen && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-700 text-[11px]">
                      <label className="flex items-center gap-1.5 p-2 rounded-lg hover:bg-white dark:hover:bg-[#0B1D3A] cursor-pointer">
                        <ImageIcon className="w-3.5 h-3.5 text-[#0D9488]" />
                        <span>Photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleMediaFileUpload(e, 'photo')}
                          className="hidden"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 p-2 rounded-lg hover:bg-white dark:hover:bg-[#0B1D3A] cursor-pointer">
                        <Video className="w-3.5 h-3.5 text-[#0D9488]" />
                        <span>Video</span>
                        <input
                          type="file"
                          accept="video/*"
                          onChange={(e) => handleMediaFileUpload(e, 'video')}
                          className="hidden"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 p-2 rounded-lg hover:bg-white dark:hover:bg-[#0B1D3A] cursor-pointer">
                        <FileText className="w-3.5 h-3.5 text-[#0D9488]" />
                        <span>File</span>
                        <input
                          type="file"
                          onChange={(e) => handleMediaFileUpload(e, 'file')}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachMenuOpen(false);
                          setLocationOptInOpen(true);
                        }}
                        className="flex items-center gap-1.5 p-2 rounded-lg hover:bg-white dark:hover:bg-[#0B1D3A] cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5 text-rose-500" />
                        <span>Live Location</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachMenuOpen(false);
                          void appendOutgoingMessage({
                            contentType: 'place_card',
                            body: `Recommended Place: ${activeCity.city} Cultural Quarter`,
                            richCard: {
                              title: `${activeCity.city} Cultural Quarter`,
                              subtitle: `Top Place in ${activeCity.city}, ${activeCity.country}`,
                              city: activeCity.city,
                              country: activeCity.country,
                              badge: 'Navia Place Card',
                              targetTab: 'explore',
                            },
                          });
                        }}
                        className="flex items-center gap-1.5 p-2 rounded-lg hover:bg-white dark:hover:bg-[#0B1D3A] cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-[#EA580C]" />
                        <span>Place Card</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachMenuOpen(false);
                          void appendOutgoingMessage({
                            contentType: 'market_card',
                            body: `Artisan Market Item (${activeCity.city})`,
                            richCard: {
                              title: `Fair-Trade Artisan Craft Set`,
                              subtitle: `Kazuri Collective · Verified Market Cooperative`,
                              city: activeCity.city,
                              country: activeCity.country,
                              priceLabel: '$38 USD',
                              badge: 'Navia Market Item',
                              targetTab: 'covered',
                            },
                          });
                        }}
                        className="flex items-center gap-1.5 p-2 rounded-lg hover:bg-white dark:hover:bg-[#0B1D3A] cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5 text-[#EA580C]" />
                        <span>Market Item</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachMenuOpen(false);
                          setVaultSharePickerOpen(true);
                        }}
                        className="flex items-center gap-1.5 p-2 rounded-lg hover:bg-white dark:hover:bg-[#0B1D3A] cursor-pointer"
                      >
                        <FileCheck2 className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Vault Doc Share</span>
                      </button>
                      {payInChatEnabled && countryPayInChatOn && (
                        <button
                          type="button"
                          onClick={() => {
                            setAttachMenuOpen(false);
                            if (activeConversation.chatType === 'partner') {
                              setQuoteComposerOpen(true);
                            } else {
                              setPayRequestOpen(true);
                            }
                          }}
                          className="flex items-center gap-1.5 p-2 rounded-lg hover:bg-white dark:hover:bg-[#0B1D3A] cursor-pointer font-bold text-[#0D9488]"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>
                            {activeConversation.chatType === 'partner'
                              ? 'Send Quote Card'
                              : 'Request Pay'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!canSendMessage}
                      onClick={() => setAttachMenuOpen((v) => !v)}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
                      title="Attach photo, video, location, Market/Place card, Quote, or Vault doc"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={!canSendMessage}
                      onClick={() => void handleToggleVoiceRecord()}
                      className={`p-2.5 rounded-xl border cursor-pointer disabled:opacity-40 ${
                        isRecordingVoice
                          ? 'bg-rose-600 text-white border-rose-600'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                      title="Record Voice Note"
                    >
                      {isRecordingVoice ? (
                        <Square className="w-4 h-4" />
                      ) : (
                        <Mic className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={!canSendMessage}
                      onClick={() => setSchedulePickerOpen((v) => !v)}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
                      title="Schedule message delivery"
                    >
                      <Clock className="w-4 h-4" />
                    </button>

                    <input
                      type="text"
                      disabled={!canSendMessage}
                      value={draftText}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftText(val);
                        if (val.trim()) {
                          notifyTyping();
                        } else {
                          stopTyping();
                        }
                      }}
                      onBlur={() => stopTyping()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void handleSendTextOrEdit();
                      }}
                      placeholder={
                        isRecordingVoice
                          ? `Recording voice note (${voiceSeconds}s)... tap stop to send`
                          : activeConversation.blocked
                            ? 'Unblock user to send messages'
                            : activeConversation.leftGroup
                              ? 'You left this group chat'
                              : `Message ${activeConversation.title.split(' ')[0]} in ${languageName}...`
                      }
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
                    />

                    <button
                      type="button"
                      disabled={!canSendMessage || !draftText.trim()}
                      onClick={() => void handleSendTextOrEdit()}
                      className="px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0f766e] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{editingMsgId ? 'Save' : 'Send'}</span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-8 text-center text-xs text-slate-500">
                Select a conversation to view messages.
              </div>
            )}
          </main>
        </div>
      )}

      {/* SUPPORT TAB */}
      {inboxTab === 'support' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
            <div className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
              Direct Support Chat with App Owner
            </div>
            <p className="text-[11px] text-slate-500">
              Always free on every plan. Attach a booking code or screenshot for refunds, disputes, or urgent travel questions.
            </p>
            <input
              type="text"
              value={newTicketSubject}
              onChange={(e) => setNewTicketSubject(e.target.value)}
              placeholder="Subject (e.g. Refund check on hotel booking)"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newTicketCategory}
                onChange={(e) =>
                  setNewTicketCategory(e.target.value as SupportTicketRecord['category'])
                }
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
              >
                <option value="question">Question</option>
                <option value="refund">Refund Request</option>
                <option value="dispute">Dispute</option>
                <option value="complaint">Complaint</option>
                <option value="safety">Urgent Safety</option>
              </select>
              <input
                type="text"
                value={newTicketBookingRef}
                onChange={(e) => setNewTicketBookingRef(e.target.value)}
                placeholder="Booking Ref (optional)"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] font-mono"
              />
            </div>
            <label className="flex items-center justify-between px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 cursor-pointer">
              <span>
                {newTicketScreenshotName
                  ? `Screenshot attached: ${newTicketScreenshotName}`
                  : 'Attach screenshot (optional)'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) =>
                  setNewTicketScreenshotName(e.target.files?.[0]?.name || '')
                }
                className="hidden"
              />
            </label>
            <textarea
              rows={3}
              value={newTicketBody}
              onChange={(e) => setNewTicketBody(e.target.value)}
              placeholder="Describe what happened..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            />
            <button
              type="button"
              onClick={() => void handleCreateSupportTicket()}
              className="w-full py-2.5 rounded-xl bg-[#0D9488] text-white font-bold cursor-pointer"
            >
              Start Support Ticket
            </button>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm">Your Support Threads</div>
              <button
                type="button"
                onClick={() => void loadSupportTickets()}
                className="text-[#0D9488] font-semibold cursor-pointer"
              >
                Refresh
              </button>
            </div>
            {supportTickets.length === 0 ? (
              <p className="text-slate-500">No support requests opened yet.</p>
            ) : (
              supportTickets.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#0B1D3A] dark:text-white">{t.subject}</div>
                      <div className="text-[11px] text-slate-500">
                        {t.expectedReplySla}
                        {t.attachedBookingRef ? ` · Booking ${t.attachedBookingRef}` : ''}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        t.status === 'resolved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : t.status === 'in_progress'
                            ? 'bg-teal-100 text-teal-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {t.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {t.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-2 rounded-lg text-[11px] ${
                          m.sender === 'owner'
                            ? 'bg-teal-50 dark:bg-teal-950/40 border border-teal-500/30'
                            : 'bg-white dark:bg-[#0B1D3A]'
                        }`}
                      >
                        <strong>{m.senderName}:</strong> {m.body}
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={activeTicketId === t.id ? ticketReplyBody : ''}
                      onFocus={() => setActiveTicketId(t.id)}
                      onChange={(e) => setTicketReplyBody(e.target.value)}
                      placeholder="Write follow-up message..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleReplySupportTicket(t.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
                    >
                      Send
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="lg:col-span-12">
            <HumanConciergePanel
              selectedCityId={selectedCityId}
              userName={userName}
              subscriptionTier={subscriptionTier}
              isAdmin={userRoleMode === 'admin'}
              onUpgradeToVip={() => onNavigateTab('plans')}
            />
          </div>
        </section>
      )}

      {/* NOTIFICATIONS TAB */}
      {inboxTab === 'notifications' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'All'],
                  ['payments', 'Payments'],
                  ['bookings', 'Bookings'],
                  ['safety_sos', 'Safety / SOS'],
                  ['family_approvals', 'Family'],
                  ['calls', 'Calls'],
                  ['market', 'Market'],
                  ['social_videos', 'Social & Videos'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setNotifFilter(key)}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    notifFilter === key
                      ? 'bg-[#0D9488] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
                }
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                Mark All Read
              </button>
              <button
                type="button"
                onClick={() => setNotifPrefsOpen((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-[#0B1D3A] dark:bg-teal-700 text-white font-bold cursor-pointer"
              >
                Notification Settings &amp; Quiet Hours
              </button>
            </div>
          </div>

          {notifPrefsOpen && (
            <div className="rounded-xl border border-teal-500/30 bg-slate-50 dark:bg-[#061021] p-4 space-y-3">
              <div className="font-bold text-sm">
                Per-Category Alerts &amp; Quiet Hours
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {prefs.notificationCategories.map((cat) => (
                  <div
                    key={cat.category}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-800"
                  >
                    <div>
                      <div className="font-semibold">{cat.label}</div>
                      {cat.lockedMandatory && (
                        <div className="text-[10px] text-emerald-600">
                          Safety &amp; payment security cannot be turned off completely
                        </div>
                      )}
                    </div>
                    <select
                      value={cat.mode}
                      onChange={(e) => {
                        const mode = e.target.value as NotificationDeliveryMode;
                        setPrefs((prev) => ({
                          ...prev,
                          notificationCategories: prev.notificationCategories.map((x) =>
                            x.category === cat.category ? { ...x, mode } : x
                          ),
                        }));
                      }}
                      className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                    >
                      <option value="push">Push + In-App</option>
                      <option value="in_app">In-App Only</option>
                      {!cat.lockedMandatory && <option value="off">Off</option>}
                    </select>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={prefs.quietHours.enabled}
                    onChange={(e) =>
                      setPrefs((prev) => ({
                        ...prev,
                        quietHours: { ...prev.quietHours, enabled: e.target.checked },
                      }))
                    }
                  />
                  <span>
                    Quiet Hours ({prefs.quietHours.startHour}:00 – {prefs.quietHours.endHour}:00) · Safety &amp; SOS still alert
                  </span>
                </label>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {notifications
              .filter((n) => (notifFilter === 'all' ? true : n.category === notifFilter))
              .map((n) => {
                const quietMuted = isWithinUserQuietHours(prefs.quietHours, n.category);
                return (
                  <div
                    key={n.id}
                    onClick={() => {
                      setNotifications((prev) =>
                        prev.map((x) => (x.id === n.id ? { ...x, read: true } : x))
                      );
                      if (n.targetTab === 'messages' && n.threadId) {
                        setSelectedConvId(n.threadId);
                        setInboxTab('chats');
                      } else {
                        onNavigateTab(n.targetTab);
                      }
                    }}
                    className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 cursor-pointer transition ${
                      n.read
                        ? 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]'
                        : 'border-[#0D9488]/60 bg-teal-50/60 dark:bg-teal-950/30'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
                        <span>{n.title}</span>
                        {quietMuted && (
                          <span className="text-[10px] text-slate-400">(Quiet Hours Silenced)</span>
                        )}
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{n.body}</p>
                    </div>
                    <div className="text-right shrink-0">
                      {n.amountLabel && (
                        <div className="font-mono font-bold text-[#0D9488]">{n.amountLabel}</div>
                      )}
                      <div className="text-[10px] text-slate-400">Open →</div>
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* MODALS */}
      {activeConversation && (
        <QuoteComposerModal
          open={quoteComposerOpen}
          defaultCityId={activeConversation.cityId}
          defaultCity={activeConversation.city}
          defaultCountry={activeConversation.country}
          defaultPartnerName={activeConversation.title}
          defaultPartnerRole="partner"
          defaultExpiryHours={platformCfg.quoteExpiryHoursDefault || 48}
          onClose={() => setQuoteComposerOpen(false)}
          onSubmitQuote={(draft) => void handleSendQuote(draft)}
        />
      )}

      {payRequestOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-700 p-5 space-y-3 text-xs">
            <div className="font-bold text-sm">Send Friend / Family Payment Request</div>
            <input
              type="number"
              value={payRequestAmt}
              onChange={(e) => setPayRequestAmt(e.target.value)}
              placeholder="Amount USD"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] font-mono"
            />
            <input
              type="text"
              value={payRequestReason}
              onChange={(e) => setPayRequestReason(e.target.value)}
              placeholder="Reason"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayRequestOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const amt = Math.max(1, Number(payRequestAmt) || 25);
                  void appendOutgoingMessage({
                    contentType: 'payment_request',
                    body: `Payment request for $${amt.toFixed(2)}: ${payRequestReason}`,
                    paymentRequest: {
                      id: `pr-${Date.now()}`,
                      requesterName: userName,
                      recipientName: activeConversation?.title || 'Traveler',
                      amountUsd: amt,
                      reason: payRequestReason,
                      status: 'pending',
                      createdAtMs: Date.now(),
                    },
                  });
                  setPayRequestOpen(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
              >
                Send Request
              </button>
            </div>
          </div>
        </div>
      )}

      {locationOptInOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-700 p-5 space-y-3 text-xs">
            <div className="font-bold text-sm flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-rose-500" />
              <span>Share Live Location in Chat (Opt-In)</span>
            </div>
            <p className="text-slate-500">
              A visible banner remains in chat while active and expires automatically in 1 hour. You can tap Stop Sharing anytime.
            </p>
            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#061021]">
              <input
                type="checkbox"
                checked={locationApproxOnly}
                onChange={(e) => setLocationApproxOnly(e.target.checked)}
              />
              <span>Share Approximate Neighborhood (~1km) instead of Exact GPS</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLocationOptInOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleShareLocationOptIn}
                className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
              >
                Confirm &amp; Share
              </button>
            </div>
          </div>
        </div>
      )}

      {vaultSharePickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-700 p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="font-bold text-sm">Share Single Vault Document</div>
              <button type="button" onClick={() => setVaultSharePickerOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {travelDocuments.length === 0 ? (
              <p className="text-slate-500">No Vault documents found yet.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {travelDocuments.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800"
                  >
                    <span className="truncate font-semibold">{d.title}</span>
                    <button
                      type="button"
                      onClick={() => {
                        void appendOutgoingMessage({
                          contentType: 'vault_share',
                          body: `Shared Vault doc: ${d.title} (24h · View Only)`,
                          vaultShare: {
                            shareId: `vshare-${Date.now()}`,
                            docId: d.id,
                            docTitle: d.title,
                            docType: d.docType,
                            recipientName: activeConversation?.title || 'Recipient',
                            expiryPreset: '24h',
                            expiresAtMs: Date.now() + 24 * 3600 * 1000,
                            permission: 'view_only',
                            revoked: false,
                            accessLogs: [],
                          },
                        });
                        setVaultSharePickerOpen(false);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
                    >
                      Share 24h
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setVaultSharePickerOpen(false);
                onOpenVault('shares');
              }}
              className="w-full py-2 rounded-xl border border-teal-500/40 text-[#0D9488] font-bold cursor-pointer"
            >
              Open Full Travel Vault Share Controls (Expiry &amp; Access Logs)
            </button>
          </div>
        </div>
      )}

      {forwardingMsg && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-700 p-5 space-y-3 text-xs">
            <div className="font-bold text-sm">Forward Message To...</div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {conversations
                .filter((c) => c.id !== activeConversation?.id && !c.blocked)
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      const fwd: CenterMessageRecord = {
                        ...forwardingMsg,
                        id: `mc-fwd-${Date.now()}`,
                        threadId: c.id,
                        senderUid: userId,
                        senderName: userName,
                        isOwn: true,
                        forwardedFrom: forwardingMsg.senderName,
                        createdAtMs: Date.now(),
                      };
                      setMessages((prev) => [...prev, fwd]);
                      setForwardingMsg(null);
                      setNotice(`Forwarded to ${c.title}.`);
                    }}
                    className="w-full text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/30 cursor-pointer"
                  >
                    {c.title}
                  </button>
                ))}
            </div>
            <button
              type="button"
              onClick={() => setForwardingMsg(null)}
              className="w-full py-1.5 rounded-lg border border-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {reportModalMsg && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-[#0B1D3A] border border-rose-400 p-5 space-y-3 text-xs">
            <div className="font-bold text-sm text-rose-600">
              Report Message to Navia Owner Safety Queue
            </div>
            <p className="text-slate-500">
              Only this reported message excerpt is shared for moderation — other private chats remain private.
            </p>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value as typeof reportReason)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            >
              <option value="scam_off_app">Off-app Payment Solicitation / Scam</option>
              <option value="phishing">Suspicious Phishing Link</option>
              <option value="spam">Unsolicited Spam</option>
              <option value="abuse">Harassment / Abusive Language</option>
              <option value="safety">Safety Concern</option>
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportModalMsg(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSubmitReport()}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}

      {phishingModalUrl && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-[#0B1D3A] border border-amber-400 p-5 space-y-3 text-xs">
            <div className="font-bold text-sm text-amber-600 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>External Link Safety Check</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">
              You are leaving Navia Global. Never enter your PIN, password, or pay deposits on external websites.
            </p>
            <div className="p-2 rounded-lg bg-slate-100 dark:bg-[#061021] font-mono break-all text-[11px]">
              {phishingModalUrl}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPhishingModalUrl(null)}
                className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
              >
                Stay Safe Inside Navia
              </button>
              {sanitizeHttpUrl(phishingModalUrl, '') && (
                <a
                  href={sanitizeHttpUrl(phishingModalUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setPhishingModalUrl(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 font-semibold"
                >
                  Continue Anyway
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
