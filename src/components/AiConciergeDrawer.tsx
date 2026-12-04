import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { sanitizeHttpUrl } from '../utils/securityValidation';
import {
  ArrowRight,
  BedDouble,
  Bot,
  Building2,
  Check,
  Compass,
  Copy,
  History,
  MapPin,
  Maximize2,
  Megaphone,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Plane,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Square,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  AIRPORT_HUBS,
  AVIATION_LISTINGS,
  GLOBAL_CITIES,
  HOTEL_LISTINGS,
  MOBILITY_LISTINGS,
  POINTS_OF_INTEREST,
  STAY_LISTINGS,
} from '../data/globalData';
import { readOfflineTravelCache } from '../utils/offlineCache';
import type { AppTab, SavedSmartItinerary, TripBudgetRecord } from '../types';

import { loadPlatformConfig, getDailyAiQuestionLimit } from '../modules/platformSettings/dynamicRatesConfig';

interface ChatCitation {
  title: string;
  url: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
  citations?: ChatCitation[];
  hasPhoto?: boolean;
  error?: boolean;
}

interface AiConciergeDrawerProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  selectedCityId: string;
  languageName: string;
  isOnline?: boolean;
  offlineMapsCount?: number;
  queuedWithdrawalsUsd?: number;
  subscriptionTier?: string;
  walletBalanceUsd?: number;
  savingsBalanceUsd?: number;
  bookingsCount?: number;
  activeTimersCount?: number;
  currentTab?: AppTab;
  budgets?: TripBudgetRecord[];
  onNavigateTab?: (tab: AppTab) => void;
  onOpenRescue?: () => void;
}

const STORAGE_KEY = 'vg_chatbot_history_v1';

function buildWelcomeMessage(cityName: string, countryName: string): ChatMessage {
  return {
    id: `welcome_${Date.now()}`,
    role: 'model',
    text: `**Welcome to Navia AI for ${cityName}, ${countryName}.**\nAsk Navia AI for local sightseeing tours, hidden gems, stays, flights, or M-Pesa payouts or anything one may nedd or ask buring a trip or touring somewhere.`,
    timestamp: Date.now(),
  };
}

function renderInlineFormatted(text: string): ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\+\d[\d\s\-()]{6,}\d)/g;
  const parts: ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(<Fragment key={`t-${keyIdx++}`}>{text.slice(lastIdx, match.index)}</Fragment>);
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-neutral-950 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`c-${keyIdx++}`}
          className="px-1 py-0.5 rounded bg-neutral-200/80 dark:bg-black/70 font-mono text-[11px] text-orange-700 dark:text-orange-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('+')) {
      const tel = token.replace(/[^\d+]/g, '');
      parts.push(
        <a
          key={`p-${keyIdx++}`}
          href={`tel:${tel}`}
          className="font-mono text-[11px] text-orange-600 dark:text-orange-400 underline decoration-orange-500/50 hover:text-orange-500"
        >
          {token}
        </a>
      );
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    parts.push(<Fragment key={`t-${keyIdx++}`}>{text.slice(lastIdx)}</Fragment>);
  }
  return parts.length > 0 ? parts : [text];
}

function FormattedBotContent({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i].trim();
    if (!raw) {
      i += 1;
      continue;
    }

    if (/^#{1,3}\s+/.test(raw)) {
      const heading = raw.replace(/^#{1,3}\s+/, '').replace(/\*\*/g, '');
      blocks.push(
        <div
          key={`h-${i}`}
          className="font-display text-xs font-bold text-neutral-950 dark:text-white pt-1 first:pt-0"
        >
          {heading}
        </div>
      );
      i += 1;
      continue;
    }

    if (/^[-*•]\s+/.test(raw)) {
      const listItems: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="space-y-1.5 pl-0.5">
          {listItems.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-orange-500 mt-1.5 shrink-0"
              />
              <span className="flex-1 min-w-0">{renderInlineFormatted(item)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+\.\s+/.test(raw)) {
      const orderedItems: Array<{ num: string; body: string }> = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const line = lines[i].trim();
        const m = line.match(/^(\d+)\.\s+(.*)$/);
        if (m) orderedItems.push({ num: m[1], body: m[2] });
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="space-y-1.5 pl-0.5">
          {orderedItems.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="font-mono text-[11px] font-bold text-orange-600 dark:text-orange-400 tabular-nums shrink-0 mt-0.5">
                {item.num}.
              </span>
              <span className="flex-1 min-w-0">{renderInlineFormatted(item.body)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    blocks.push(
      <p key={`p-${i}`} className="leading-relaxed">
        {renderInlineFormatted(raw)}
      </p>
    );
    i += 1;
  }

  return <div className="space-y-2">{blocks}</div>;
}

function deriveContextualActions(
  text: string,
  onNavigateTab?: (tab: AppTab) => void,
  onOpenRescue?: () => void
): Array<{ label: string; onClick: () => void; danger?: boolean }> {
  const lower = text.toLowerCase();
  const actions: Array<{ label: string; onClick: () => void; danger?: boolean }> = [];

  if (onNavigateTab) {
    actions.push({ label: 'Show me a route', onClick: () => onNavigateTab('maps') });
    if (/\b(hotel|suite|resort|airbnb|penthouse|villa|stay|taxi|car hire|chauffeur|flight)\b/.test(lower)) {
      actions.push({
        label: 'Book this',
        onClick: () => onNavigateTab(/\b(hotel|suite|resort)\b/.test(lower) ? 'hotels' : 'explore'),
      });
    }
    actions.push({ label: 'Translate this', onClick: () => onNavigateTab('destination') });
    if (/\b(offline map|map pack|maps gps|directions|compass)\b/.test(lower)) {
      actions.push({ label: 'Live Trip Tracker', onClick: () => onNavigateTab('live_trip') });
    }
    if (/\b(wallet|savings|withdraw|m-pesa|mpesa|paypal)\b/.test(lower)) {
      actions.push({ label: 'Open Wallet', onClick: () => onNavigateTab('wallet') });
    }
    if (/\b(wi-fi|wifi|esim|speed test|crowd|weather|ar)\b/.test(lower)) {
      actions.push({ label: 'Open Field Kit', onClick: () => onNavigateTab('fieldkit') });
    }
  }
  if (onOpenRescue && /\b(emergency|police|ambulance|rescue|sos|medical|doctor|lawyer|legal|hospital)\b/.test(lower)) {
    actions.push({ label: 'Rescue SOS', onClick: onOpenRescue, danger: true });
  }

  return actions.slice(0, 4);
}

export function AiConciergeDrawer({
  open,
  onOpen,
  onClose,
  selectedCityId,
  languageName,
  isOnline = true,
  offlineMapsCount = 0,
  queuedWithdrawalsUsd = 0,
  subscriptionTier = 'free',
  walletBalanceUsd,
  savingsBalanceUsd,
  bookingsCount,
  activeTimersCount,
  currentTab,
  budgets = [],
  onNavigateTab,
  onOpenRescue,
}: AiConciergeDrawerProps) {
  const city =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const cityCatalog = useMemo(() => {
    const stays = STAY_LISTINGS.filter((s) => s.cityId === city.id)
      .slice(0, 3)
      .map(
        (s) =>
          `${s.title} (${s.subtype}, ${s.neighborhood}, $${s.nightlyUsd}/night, ${s.phone})`
      );
    const hotels = HOTEL_LISTINGS.filter((h) => h.cityId === city.id)
      .slice(0, 3)
      .map(
        (h) =>
          `${h.name} (${h.starRating}★ ${h.tier}, ${h.neighborhood}, $${h.baseNightlyUsd}/night, ${h.phone})`
      );
    const mobility = MOBILITY_LISTINGS.filter((m) => m.cityId === city.id)
      .slice(0, 3)
      .map(
        (m) =>
          `${m.title} (${m.vehicleClass}, $${m.priceUsd} ${m.unitLabel}, ${m.phone})`
      );
    const airportHubs = AIRPORT_HUBS.filter((a) => a.cityId === city.id).map(
      (a) => `${a.airportName} (${a.iata}, ${a.terminal}, ${a.phone})`
    );
    const aviation = AVIATION_LISTINGS.filter((a) => a.cityId === city.id)
      .slice(0, 3)
      .map(
        (a) => `${a.title} (${a.operatorOrCode}, $${a.priceUsd}, ${a.phone})`
      );
    const landmarksAndEdu = POINTS_OF_INTEREST.filter(
      (p) => p.cityId === city.id
    )
      .slice(0, 5)
      .map((p) => `${p.name} (${p.categoryLabel}, ${p.hours}, ${p.phone})`);

    return {
      staysAndHotels: [...hotels, ...stays],
      mobility,
      aviation: [...airportHubs, ...aviation],
      landmarksAndEdu,
    };
  }, [city.id]);

  const [expanded, setExpanded] = useState(false);
  const [voiceSpeakEnabled, setVoiceSpeakEnabled] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);
  const lastSpokenIdRef = useRef<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as ChatMessage[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed.slice(-30);
          }
        }
      } catch {
        // Ignore storage read errors
      }
    }
    return [buildWelcomeMessage(city.city, city.country)];
  });

  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [chatLanguage, setChatLanguage] = useState(languageName || 'English');
  const [optInContext, setOptInContext] = useState(true);
  const [attachedImageB64, setAttachedImageB64] = useState<string | null>(null);
  const [dailyUsedCount, setDailyUsedCount] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    const todayKey = `vg_ai_quota_${new Date().toISOString().slice(0, 10)}`;
    return Number(localStorage.getItem(todayKey) || '0');
  });
  const dailyQuotaLimit = getDailyAiQuestionLimit(
    (subscriptionTier as 'free' | 'plus' | 'vip') || 'free',
    loadPlatformConfig()
  );
  const [deviceCoords, setDeviceCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );

  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.geolocation ||
      !navigator.permissions
    ) {
      return;
    }
    let active = true;
    navigator.permissions
      .query({ name: 'geolocation' as PermissionName })
      .then((status) => {
        if (!active || status.state !== 'granted') return;
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (active) {
              setDeviceCoords({
                lat: Number(pos.coords.latitude.toFixed(4)),
                lng: Number(pos.coords.longitude.toFixed(4)),
              });
            }
          },
          () => {
            // Silent fallback to active city center
          },
          { timeout: 3000 }
        );
      })
      .catch(() => {
        // Ignore browser permission query edge cases
      });
    return () => {
      active = false;
    };
  }, []);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Sync welcome greeting when city changes if the user hasn't started chatting yet
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].role === 'model') {
        return [buildWelcomeMessage(city.city, city.country)];
      }
      return prev;
    });
  }, [city.city, city.country]);

  // Persist messages cleanly in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  // Auto-scroll to newest token/message
  useEffect(() => {
    if (!open) return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, streaming, open]);

  // Focus input & support Escape to close
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const stopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const resetChat = () => {
    stopGeneration();
    const fresh = [buildWelcomeMessage(city.city, city.country)];
    setMessages(fresh);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore storage errors
    }
  };

  const copyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const speakBotReply = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const cleaned = text.replace(/[*_`#>-]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    const utterance = new SpeechSynthesisUtterance(cleaned.slice(0, 900));
    utterance.rate = 1.02;
    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    if (!voiceSpeakEnabled || streaming) return;
    const last = messages[messages.length - 1];
    if (last && last.role === 'model' && !last.error && last.text && last.id !== lastSpokenIdRef.current) {
      lastSpokenIdRef.current = last.id;
      speakBotReply(last.text);
    }
  }, [voiceSpeakEnabled, streaming, messages]);

  useEffect(() => {
    return () => {
      if (speechRecRef.current) speechRecRef.current.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const toggleHandsFreeMic = () => {
    setVoiceError(null);
    if (listening) {
      speechRecRef.current?.stop();
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setVoiceError('Hands-free speech recognition is unavailable in this browser.');
      return;
    }
    const rec = new Rec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      setListening(false);
      if (transcript) {
        setVoiceSpeakEnabled(true);
        void sendMessage(transcript);
      }
    };
    rec.onerror = () => {
      setListening(false);
      setVoiceError('Microphone permission denied or speech timed out.');
    };
    rec.onend = () => {
      setListening(false);
    };
    speechRecRef.current = rec;
    setListening(true);
    rec.start();
  };

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if ((!clean && !attachedImageB64) || streaming) return;

    if (dailyUsedCount >= dailyQuotaLimit) {
      setMessages((prev) => [
        ...prev,
        {
          id: `limit_${Date.now()}`,
          role: 'model',
          text: `Daily AI question limit reached (${dailyUsedCount}/${dailyQuotaLimit} on ${(subscriptionTier || 'free').toUpperCase()} plan). Upgrade to Explorer or Premium in Plans for higher daily capacity, or use offline city packs.`,
          timestamp: Date.now(),
        },
      ]);
      return;
    }

    const effectivePrompt = clean || 'What place, menu, sign, or item is shown in this photo?';
    const currentImageB64 = attachedImageB64;

    const historyForApi = messages
      .filter((m) => !m.error && m.text.trim().length > 0)
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMsg: ChatMessage = {
      id: `user_${Date.now()}`,
      role: 'user',
      text: currentImageB64 ? `[Photo Attached] ${effectivePrompt}` : effectivePrompt,
      hasPhoto: Boolean(currentImageB64),
      timestamp: Date.now(),
    };

    const botMsgId = `bot_${Date.now() + 1}`;
    const placeholderBotMsg: ChatMessage = {
      id: botMsgId,
      role: 'model',
      text: '',
      timestamp: Date.now(),
    };

    const offlineNow =
      !isOnline || (typeof navigator !== 'undefined' && !navigator.onLine);

    if (offlineNow) {
      const localCache = readOfflineTravelCache();
      const qLower = effectivePrompt.toLowerCase();
      const customNote =
        qLower.includes('price') || qLower.includes('taxi') || qLower.includes('cost')
          ? `- **Fair-Price Check:** Check the Fair-Price & Verified Drivers tab in NaviaGlobal Covered Hub. Always confirm flat airport fares before boarding.`
          : qLower.includes('hospital') || qLower.includes('doctor') || qLower.includes('sick') || qLower.includes('sos')
            ? `- **Urgent Medical & Rescue:** Police ${city.emergency.police} · Ambulance ${city.emergency.ambulance} · Embassy ${city.emergency.embassySupport}. Open Rescue SOS for 24h Pharmacy & Tele-MD numbers.`
            : `- **Local Etiquette:** ${city.localCustoms}`;

      const offlineLines = [
        `**Offline AI Assistant — ${city.city} On-Device Knowledge Pack** (live Gemini resumes automatically online)`,
        `- **Currency & Best Season:** ${city.currency} · ${city.bestSeason}`,
        customNote,
        cityCatalog.staysAndHotels.length > 0
          ? `- **Cached Stays & Hotels:** ${cityCatalog.staysAndHotels.slice(0, 2).join(' | ')}`
          : '',
        `- **Emergency (${city.country}):** Police ${city.emergency.police} · Ambulance ${city.emergency.ambulance} · Tourist Police ${city.emergency.touristPolice}`,
        localCache
          ? `- **Cached Bookings & Vault:** ${localCache.flights.length} flight(s), ${localCache.lodging.length} hotel/stay(s), ${localCache.transportAndPasses.length} pass(es).`
          : `- **Tip:** Enable Offline Mode in Settings once online to keep QR tickets cached.`,
      ].filter(Boolean);

      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: botMsgId,
          role: 'model',
          text: offlineLines.join('\n'),
          timestamp: Date.now(),
        },
      ]);
      setInput('');
      setAttachedImageB64(null);
      return;
    }

    setMessages((prev) => [...prev, userMsg, placeholderBotMsg]);
    setInput('');
    setAttachedImageB64(null);
    setStreaming(true);

    const nextCount = dailyUsedCount + 1;
    setDailyUsedCount(nextCount);
    if (typeof window !== 'undefined') {
      localStorage.setItem(`vg_ai_quota_${new Date().toISOString().slice(0, 10)}`, String(nextCount));
    }

    const controller = new AbortController();
    abortRef.current = controller;

    let savedItinerarySummary = '';
    if (typeof window !== 'undefined' && optInContext) {
      try {
        const rawAll = localStorage.getItem('vg_smart_itineraries_v1');
        if (rawAll) {
          const parsedAll = JSON.parse(rawAll) as
            | Record<string, SavedSmartItinerary>
            | SavedSmartItinerary[];
          const cityMatch = Array.isArray(parsedAll)
            ? parsedAll.find((it) => it?.cityId === city.id)
            : parsedAll && typeof parsedAll === 'object'
              ? parsedAll[city.id]
              : undefined;
          if (cityMatch && cityMatch.stops?.length) {
            savedItinerarySummary = `${cityMatch.dateIso}: ${cityMatch.stops
              .slice(0, 4)
              .map((s) => s.title)
              .join(' -> ')}`;
          }
        }
      } catch {
        // ignore storage errors
      }
    }

    const budgetSummary =
      optInContext && budgets.length > 0
        ? budgets
            .map((b) => `${b.label}: $${b.manualSpentUsd.toFixed(0)}/$${b.limitUsd.toFixed(0)}`)
            .join(', ')
        : undefined;

    const payload = {
      message: effectivePrompt,
      history: historyForApi,
      city: city.city,
      country: city.country,
      language: chatLanguage,
      optInContext,
      imageBase64: currentImageB64 || undefined,
      userContext: optInContext
        ? {
            walletBalanceUsd,
            savingsBalanceUsd,
            bookingsCount,
            activeTimersCount,
            currentTab,
            offlineMapsCount,
            queuedWithdrawalsUsd,
            subscriptionTier,
            cityCurrency: city.currency,
            cityBestSeason: city.bestSeason,
            cityCustoms: city.localCustoms,
            cityEmergency: `Police ${city.emergency.police}, Ambulance ${city.emergency.ambulance}`,
            cityHighlights: city.highlights,
            cityCatalog,
            activeItinerarySummary: savedItinerarySummary || undefined,
            budgetSummary,
            gpsCoords: deviceCoords
              ? `${deviceCoords.lat}, ${deviceCoords.lng}`
              : undefined,
          }
        : {},
    };

    try {
      const assistantRes = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const parsedAssistant = (await assistantRes.json().catch(() => ({}))) as {
        reply?: string;
        citations?: ChatCitation[];
        error?: string;
      };

      if (!assistantRes.ok || !parsedAssistant.reply) {
        throw new Error(parsedAssistant.error || `AI assistant returned HTTP ${assistantRes.status}.`);
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                text: parsedAssistant.reply || 'No response received.',
                citations: Array.isArray(parsedAssistant.citations)
                  ? parsedAssistant.citations
                  : [],
              }
            : m
        )
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId && !m.text
              ? { ...m, text: 'Response stopped.' }
              : m
          )
        );
      } else {
        const messageText =
          err instanceof Error
            ? err.message
            : 'Unable to reach Navia AI right now.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === botMsgId ? { ...m, text: messageText, error: true } : m
          )
        );
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const quickPrompts = useMemo(() => {
    const lastBot = [...messages].reverse().find((m) => m.role === 'model' && !m.error);
    const hasConversation = messages.some((m) => m.role === 'user');
    if (hasConversation && lastBot) {
      const lower = lastBot.text.toLowerCase();
      if (/\b(hotel|penthouse|airbnb|stay|suite)\b/.test(lower)) {
        return [
          `Best airport taxi & 4x4 car hire in ${city.city}`,
          `How do offline maps & zero-internet GPS work?`,
          `Safety tips, currency & customs in ${city.city}`,
        ];
      }
      if (/\b(taxi|car hire|airport|flight|helicopter)\b/.test(lower)) {
        return [
          `Compare top hotels & penthouses in ${city.city}`,
          `Top landmarks & universities in ${city.city}`,
          `How do I withdraw wallet funds offline?`,
        ];
      }
      if (/\b(wallet|savings|withdraw|voucher|m-pesa)\b/.test(lower)) {
        return [
          `Recommend stays & hotels in ${city.city}`,
          `How do I download offline maps for ${city.city}?`,
          `Best season & customs in ${city.country}`,
        ];
      }
    }
    return [
      `Recommend top stays, hotels & prices in ${city.city}`,
      `Airport to downtown ${city.city} taxi & helicopter options`,
      `Top landmarks & universities in ${city.city}`,
      `How do offline maps & offline withdrawals work?`,
    ];
  }, [messages, city.city, city.country]);

  // Compact floating launcher when closed
  if (!open) {
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label="Open Navia AI Chatbot"
        className="fixed bottom-20 md:bottom-5 right-4 md:right-5 z-40 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-neutral-950 dark:bg-black text-white border border-orange-500/50 shadow-[0_8px_28px_rgba(249,115,22,0.32)] hover:border-orange-400 hover:bg-neutral-900 transition-all cursor-pointer group"
      >
        <span className="w-7 h-7 rounded-full bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center text-white shadow-xs">
          {isOnline ? <Bot className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
        </span>
        <span className="text-xs font-semibold tracking-tight whitespace-nowrap pr-0.5">
          {isOnline ? 'Navia AI' : 'Navia AI · Offline'}
        </span>
      </button>
    );
  }

  const containerPositionClasses = expanded
    ? 'fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex justify-end'
    : 'fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[420px] h-[min(630px,calc(100dvh-2rem))] flex flex-col';

  const panelClasses = expanded
    ? 'w-full max-w-lg bg-white dark:bg-neutral-950 border-l border-neutral-200 dark:border-orange-500/30 h-full flex flex-col shadow-2xl'
    : 'w-full h-full bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md border border-orange-200 dark:border-orange-500/30 rounded-2xl flex flex-col shadow-[0_20px_60px_rgba(0,0,0,0.45)] overflow-hidden';

  return (
    <div
      className={containerPositionClasses}
      role="dialog"
      aria-modal={expanded}
      aria-label="Navia AI Chatbot"
    >
      <div className={panelClasses}>
        {/* Header */}
        <div className="px-4 py-3 border-b border-neutral-200 dark:border-orange-500/20 bg-gradient-to-r from-orange-50/80 via-white to-white dark:from-orange-950/35 dark:via-neutral-950 dark:to-neutral-950 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center text-white shrink-0 shadow-xs">
              <Bot className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white truncate">
                Navia AI Chatbot
              </h3>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                {city.city}, {city.country} · {chatLanguage} · {dailyUsedCount}/{dailyQuotaLimit} today
                {!isOnline ? ' · Offline Pack' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <select
              value={chatLanguage}
              onChange={(e) => setChatLanguage(e.target.value)}
              aria-label="Switch AI reply language"
              className="text-[11px] px-1.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900"
            >
              {['English', 'Swahili', 'French', 'Spanish', 'Japanese', 'Arabic'].map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setOptInContext((c) => !c)}
              title="Toggle personalized trip context"
              className={`px-1.5 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                optInContext
                  ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                  : 'border border-neutral-300 text-neutral-500'
              }`}
            >
              {optInContext ? 'Context ON' : 'Context OFF'}
            </button>
            <button
              type="button"
              onClick={() => {
                setVoiceSpeakEnabled((v) => {
                  const next = !v;
                  if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                  }
                  return next;
                });
              }}
              title={voiceSpeakEnabled ? 'Mute voice readback' : 'Read replies aloud (Hands-Free)'}
              aria-label={voiceSpeakEnabled ? 'Mute voice readback' : 'Read replies aloud'}
              className={`p-1.5 rounded-lg cursor-pointer ${
                voiceSpeakEnabled
                  ? 'bg-orange-600 text-white'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-neutral-900'
              }`}
            >
              {voiceSpeakEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={resetChat}
              title="New conversation"
              aria-label="New conversation"
              className="p-1.5 rounded-lg text-neutral-500 dark:text-neutral-400 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              title={expanded ? 'Compact widget view' : 'Expand side drawer'}
              aria-label={expanded ? 'Compact widget view' : 'Expand side drawer'}
              className="p-1.5 rounded-lg text-neutral-500 dark:text-neutral-400 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
            >
              {expanded ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close Navia AI"
              aria-label="Close Navia AI"
              className="p-1.5 rounded-lg text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick In-App Navigation Shortcuts */}
        {(onNavigateTab || onOpenRescue) && (
          <div className="px-3 py-2 border-b border-neutral-100 dark:border-orange-500/15 bg-neutral-50/80 dark:bg-black/60 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {onNavigateTab && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateTab('explore')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <Building2 className="w-3 h-3 text-orange-500" />
                  Stays &amp; Rides
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('search')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <Search className="w-3 h-3 text-orange-500" />
                  Search Places
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('hotels')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <BedDouble className="w-3 h-3 text-orange-500" />
                  Hotels
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('flights')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <Plane className="w-3 h-3 text-orange-500" />
                  Flights
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('maps')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <MapPin className="w-3 h-3 text-orange-500" />
                  Maps GPS
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('destination')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <Compass className="w-3 h-3 text-orange-500" />
                  Guide &amp; Tax-Free
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('fieldkit')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <Wifi className="w-3 h-3 text-orange-500" />
                  Field Kit / AR
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('history')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <History className="w-3 h-3 text-orange-500" />
                  Visits &amp; Ratings
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('messages')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <MessageSquare className="w-3 h-3 text-orange-500" />
                  Messages
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('community')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <Users className="w-3 h-3 text-orange-500" />
                  Community
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('business')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <Megaphone className="w-3 h-3 text-orange-500" />
                  Business Ads
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('wallet')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <Wallet className="w-3 h-3 text-orange-500" />
                  Wallet
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('mpesa_pay')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <Smartphone className="w-3 h-3 text-emerald-500" />
                  M-Pesa &amp; STK
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('covered')}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 text-orange-500" />
                  Covered Hub
                </button>
              </>
            )}
            {onOpenRescue && (
              <button
                type="button"
                onClick={onOpenRescue}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap bg-red-600/10 dark:bg-red-950/60 border border-red-500/30 text-red-700 dark:text-red-300 hover:bg-red-600/20 cursor-pointer"
              >
                <ShieldAlert className="w-3 h-3" />
                Rescue SOS
              </button>
            )}
          </div>
        )}

        {/* Messages Feed */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {messages.map((m, idx) => {
            const isUser = m.role === 'user';
            const isWaitingFirstToken = !isUser && streaming && !m.text;
            const prevUserMsg =
              !isUser && m.error
                ? [...messages.slice(0, idx)].reverse().find((p) => p.role === 'user')
                : undefined;
            const contextualActions =
              !isUser && !m.error && m.text && !(streaming && idx === messages.length - 1)
                ? deriveContextualActions(m.text, onNavigateTab, onOpenRescue)
                : [];

            return (
              <div
                key={m.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`group relative max-w-[90%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                    isUser
                      ? 'bg-orange-600 text-white rounded-br-sm whitespace-pre-wrap'
                      : m.error
                        ? 'bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-500/35 text-red-800 dark:text-red-200 rounded-bl-sm'
                        : 'bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/70 dark:border-orange-500/20 text-neutral-900 dark:text-neutral-100 rounded-bl-sm'
                  }`}
                >
                  {isWaitingFirstToken ? (
                    <span className="inline-flex items-center gap-1.5 text-neutral-500 dark:text-neutral-400">
                      <MessageSquare className="w-3.5 h-3.5 text-orange-500 animate-pulse" />
                      Drafting reply in {languageName}...
                    </span>
                  ) : isUser || m.error ? (
                    m.text
                  ) : (
                    <FormattedBotContent text={m.text} />
                  )}

                  {!isUser && m.error && prevUserMsg && !streaming && (
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() => void sendMessage(prevUserMsg.text)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-500 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    </div>
                  )}

                  {!isUser && m.citations && m.citations.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-neutral-200/70 dark:border-orange-500/15 space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        Verified Web Sources
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {m.citations.map((cit, cIdx) => {
                          const safeCitationUrl = sanitizeHttpUrl(cit.url, '');
                          if (!safeCitationUrl) return null;
                          return (
                            <a
                              key={`${cit.url}-${cIdx}`}
                              href={safeCitationUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-black border border-neutral-200 dark:border-neutral-700 text-[10px] text-sky-700 dark:text-sky-300 underline"
                            >
                              {cit.title.slice(0, 36)}
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {!isUser && /\b(medical|doctor|symptom|legal|lawyer|embassy|arrest|injured|emergency|sos)\b/i.test(m.text) && (
                    <div className="mt-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/30 px-2.5 py-1.5 text-[10px] text-amber-900 dark:text-amber-200">
                      For urgent medical, legal, or safety help, consult qualified professionals or open <strong>Rescue SOS</strong>.
                    </div>
                  )}

                  {contextualActions.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-neutral-200/70 dark:border-orange-500/15 flex flex-wrap items-center gap-1.5">
                      {contextualActions.map((act) => (
                        <button
                          key={act.label}
                          type="button"
                          onClick={act.onClick}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                            act.danger
                              ? 'bg-red-600/10 text-red-700 dark:text-red-300 border border-red-500/30 hover:bg-red-600/20'
                              : 'bg-white dark:bg-black text-orange-600 dark:text-orange-400 border border-orange-300/70 dark:border-orange-500/30 hover:border-orange-500'
                          }`}
                        >
                          <span>{act.label}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  )}

                  {!isUser && m.text && !m.error && !streaming && (
                    <button
                      type="button"
                      onClick={() => void copyMessage(m.id, m.text)}
                      aria-label="Copy reply"
                      title="Copy reply"
                      className="mt-2 inline-flex items-center gap-1 text-[10px] text-neutral-500 dark:text-neutral-400 hover:text-orange-600 dark:hover:text-orange-400 cursor-pointer"
                    >
                      {copiedId === m.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Suggested Prompts */}
        <div className="px-3.5 py-2 border-t border-neutral-100 dark:border-orange-500/15 flex flex-wrap gap-1.5 bg-neutral-50/50 dark:bg-black/40">
          {quickPrompts.map((qp) => (
            <button
              key={qp}
              type="button"
              disabled={streaming}
              onClick={() => void sendMessage(qp)}
              className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-900 text-[11px] text-neutral-700 dark:text-neutral-300 hover:border-orange-400 hover:text-orange-600 dark:hover:text-orange-300 disabled:opacity-50 cursor-pointer text-left"
            >
              {qp}
            </button>
          ))}
        </div>

        {voiceError && (
          <div className="px-3.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border-t border-amber-200 dark:border-amber-500/20">
            {voiceError}
          </div>
        )}

        {/* Input Form (with Hands-Free Voice Mic + Photo Upload Q&A) */}
        {attachedImageB64 && (
          <div className="px-3 py-1.5 bg-orange-50 dark:bg-orange-950/30 border-t border-orange-200 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-orange-800 dark:text-orange-200">
              Photo attached for visual Q&amp;A
            </span>
            <button
              type="button"
              onClick={() => setAttachedImageB64(null)}
              className="underline text-rose-600 cursor-pointer"
            >
              Remove
            </button>
          </div>
        )}
        {onNavigateTab && (
          <div className="px-3 py-1.5 border-t border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black flex items-center justify-between text-[11px]">
            <span className="text-neutral-500 dark:text-neutral-400">
              Need custom visas, private charter, or human help?
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab('messages')}
              className="font-bold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
            >
              Human Concierge (VIP) →
            </button>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-3 border-t border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-neutral-950 flex items-center gap-2"
        >
          <label
            title="Upload photo for AI Q&A"
            className="p-2.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-200 hover:border-orange-500 cursor-pointer shrink-0 text-[11px] font-bold"
          >
            IMG
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => setAttachedImageB64(String(reader.result || ''));
                reader.readAsDataURL(file);
              }}
            />
          </label>
          <button
            type="button"
            disabled={streaming}
            onClick={toggleHandsFreeMic}
            aria-label={listening ? 'Stop voice input' : 'Speak question hands-free'}
            title={listening ? 'Listening... Tap to stop' : 'Speak hands-free while walking'}
            className={`p-2.5 rounded-xl border transition-colors cursor-pointer shrink-0 ${
              listening
                ? 'border-red-500 bg-red-600 text-white animate-pulse'
                : 'border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-200 hover:border-orange-500'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              listening
                ? 'Listening hands-free...'
                : `Ask or upload photo in ${chatLanguage}...`
            }
            className="flex-1 px-3 py-2 text-xs rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
          />
          {streaming ? (
            <button
              type="button"
              onClick={stopGeneration}
              aria-label="Stop response"
              title="Stop response"
              className="p-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim() && !attachedImageB64}
              aria-label="Send message"
              className="p-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
