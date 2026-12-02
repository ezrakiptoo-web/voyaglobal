import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  BookOpen,
  Camera,
  CameraOff,
  Check,
  Copy,
  Eye,
  GraduationCap,
  HardDriveDownload,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  RotateCcw,
  Search,
  Send,
  Square,
  Upload,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import {
  OFFLINE_PHRASEBOOK,
  PHRASE_CATEGORY_LABELS,
  resolveOfflineTranslation,
  type PhraseCategory,
} from '../utils/offlinePhrasebook';
import { safeParseResponseJson } from '../utils/safeFetch';

export interface TranslatorLanguageOption {
  code: string;
  name: string;
  nativeName: string;
  speechLocale: string;
}

export const TRANSLATOR_LANGUAGES: TranslatorLanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English', speechLocale: 'en-US' },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', speechLocale: 'sw-KE' },
  { code: 'fr', name: 'French', nativeName: 'Français', speechLocale: 'fr-FR' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', speechLocale: 'es-ES' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', speechLocale: 'ar-SA' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', speechLocale: 'ja-JP' },
  { code: 'zh', name: 'Chinese (Mandarin)', nativeName: '中文', speechLocale: 'zh-CN' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', speechLocale: 'de-DE' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', speechLocale: 'pt-PT' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', speechLocale: 'hi-IN' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', speechLocale: 'it-IT' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', speechLocale: 'ko-KR' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', speechLocale: 'tr-TR' },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', speechLocale: 'nl-NL' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', speechLocale: 'ru-RU' },
  { code: 'th', name: 'Thai', nativeName: 'ไทย', speechLocale: 'th-TH' },
  { code: 'el', name: 'Greek', nativeName: 'Ελληνικά', speechLocale: 'el-GR' },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', speechLocale: 'id-ID' },
  { code: 'am', name: 'Amharic', nativeName: 'አማርኛ', speechLocale: 'am-ET' },
  { code: 'zu', name: 'Zulu', nativeName: 'isiZulu', speechLocale: 'zu-ZA' },
];

export function getCitySuggestedLanguage(cityId: string): string {
  switch (cityId) {
    case 'nairobi':
      return 'Swahili';
    case 'tokyo':
      return 'Japanese';
    case 'paris':
      return 'French';
    case 'dubai':
      return 'Arabic';
    case 'bali':
      return 'Indonesian';
    case 'capetown':
      return 'Zulu';
    case 'london':
    case 'newyork':
    default:
      return 'Spanish';
  }
}

interface TranslationResult {
  translatedText: string;
  detectedSourceLanguage: string;
  phoneticPronunciation: string;
  usageNote: string;
  mode?: 'online' | 'offline';
}

interface ImageTranslationResponse {
  detectedSourceLanguage?: string;
  extractedText?: string;
  translatedText?: string;
  pronunciationNote?: string;
  items?: Array<{ original?: string; translated?: string; note?: string }>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface TranslationHistoryItem {
  id: string;
  sourceText: string;
  sourceLang: string;
  targetLang: string;
  translatedText: string;
  phoneticPronunciation: string;
  createdAtMs: number;
}

const HISTORY_STORAGE_KEY = 'vg_translator_history_v1';
const OFFLINE_PACK_SAVED_KEY = 'vg_offline_phrasebook_saved_v1';

const QUICK_PHRASES: Array<{ label: string; text: string }> = [
  {
    label: 'Airport & Shuttle',
    text: 'Excuse me, where is the airport shuttle or metro station?',
  },
  {
    label: 'Taxi to Hotel',
    text: 'Please take me to this address. How much is the fare?',
  },
  {
    label: 'Check-In & Wi-Fi',
    text: 'I have a reservation. What time is check-in and what is the Wi-Fi password?',
  },
  {
    label: 'Dining & Card',
    text: 'Could I see the menu and pay by card or mobile money?',
  },
  {
    label: 'Bargaining',
    text: 'That is too expensive. What is your best price?',
  },
  {
    label: 'Emergency Help',
    text: 'Please help! Call the police or medical assistance right away.',
  },
];

interface LanguageTranslatorCoreProps {
  selectedCityId: string;
  appLanguageName?: string;
  compact?: boolean;
}

function LanguageTranslatorCore({
  selectedCityId,
  appLanguageName = 'English',
  compact = false,
}: LanguageTranslatorCoreProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const suggestedTarget = getCitySuggestedLanguage(selectedCityId);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlinePackSaved, setOfflinePackSaved] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem(OFFLINE_PACK_SAVED_KEY) !== 'false';
  });

  const [sourceLang, setSourceLang] = useState<string>('Auto-Detect');
  const [targetLang, setTargetLang] = useState<string>(suggestedTarget);
  const [sourceText, setSourceText] = useState<string>(
    'Excuse me, where is the airport shuttle or metro station?'
  );
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  // Voice speech-to-text dictation
  const [listeningVoice, setListeningVoice] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  // Camera / Photo Menu & Sign translation
  const [cameraPanelOpen, setCameraPanelOpen] = useState(false);
  const [cameraStreamOn, setCameraStreamOn] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [imageTranslation, setImageTranslation] = useState<ImageTranslationResponse | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Phrasebook & mode state
  const [translatorMode, setTranslatorMode] = useState<'standard' | 'conversation' | 'lessons'>('standard');
  const [autoSpeakAudio, setAutoSpeakAudio] = useState<boolean>(false);
  const [phraseCategory, setPhraseCategory] = useState<'all' | PhraseCategory>('all');
  const [phraseSearch, setPhraseSearch] = useState('');

  // Two-Way Live Conversation state
  const [convoSideALang, setConvoSideALang] = useState<string>(appLanguageName || 'English');
  const [convoSideBLang, setConvoSideBLang] = useState<string>(suggestedTarget);
  const [convoInputA, setConvoInputA] = useState('');
  const [convoInputB, setConvoInputB] = useState('');
  const [convoListeningSide, setConvoListeningSide] = useState<'A' | 'B' | null>(null);
  const [convoBusy, setConvoBusy] = useState(false);
  const [convoTurns, setConvoTurns] = useState<
    Array<{
      id: string;
      speaker: 'Traveler' | 'Local';
      sourceLang: string;
      targetLang: string;
      originalText: string;
      translatedText: string;
      phonetic?: string;
      speechLocale: string;
    }>
  >([]);

  // Mini Language Lessons state
  const [lessonIndex, setLessonIndex] = useState(0);
  const [lessonQuizRevealed, setLessonQuizRevealed] = useState(false);
  const [lessonQuizSelected, setLessonQuizSelected] = useState<string | null>(null);
  const [lessonMasteredIds, setLessonMasteredIds] = useState<string[]>([]);

  const [history, setHistory] = useState<TranslationHistoryItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as TranslationHistoryItem[];
        if (Array.isArray(parsed)) return parsed.slice(0, 12);
      }
    } catch {
      // Ignore storage read error
    }
    return [];
  });

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Update suggested destination language when active city switches
  useEffect(() => {
    if (suggestedTarget && suggestedTarget !== sourceLang) {
      setTargetLang(suggestedTarget);
      setConvoSideBLang(suggestedTarget);
    }
  }, [suggestedTarget]); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist recent translations for offline access
  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 12)));
    } catch {
      // Ignore quota errors
    }
  }, [history]);

  // Stop speech, voice recognition, and camera stream when unmounting
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      recognitionRef.current?.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  const sourceMeta = useMemo(
    () =>
      TRANSLATOR_LANGUAGES.find((l) => l.name === sourceLang) ||
      TRANSLATOR_LANGUAGES[0],
    [sourceLang]
  );

  const targetMeta = useMemo(
    () =>
      TRANSLATOR_LANGUAGES.find((l) => l.name === targetLang) ||
      TRANSLATOR_LANGUAGES[1],
    [targetLang]
  );

  const phrasebookEntries = useMemo(() => {
    const q = phraseSearch.trim().toLowerCase();
    return OFFLINE_PHRASEBOOK.filter((entry) => {
      if (phraseCategory !== 'all' && entry.category !== phraseCategory) return false;
      const tr = entry.translations[targetLang];
      if (!q) return Boolean(tr);
      return (
        entry.english.toLowerCase().includes(q) ||
        (tr?.text || '').toLowerCase().includes(q) ||
        (tr?.phonetic || '').toLowerCase().includes(q)
      );
    });
  }, [phraseCategory, phraseSearch, targetLang]);

  const handleSaveOfflinePack = () => {
    try {
      localStorage.setItem(OFFLINE_PACK_SAVED_KEY, 'true');
      localStorage.setItem(
        'vg_offline_phrasebook_snapshot_v1',
        JSON.stringify({
          savedAtMs: Date.now(),
          languageCount: 13,
          phraseCount: OFFLINE_PHRASEBOOK.length,
        })
      );
      setOfflinePackSaved(true);
    } catch {
      // Ignore storage error
    }
  };

  const runTranslation = async (
    textOverride?: string,
    srcOverride?: string,
    tgtOverride?: string
  ) => {
    const cleanText = (textOverride ?? sourceText).trim();
    const src = srcOverride ?? sourceLang;
    const tgt = tgtOverride ?? targetLang;
    if (!cleanText) {
      setError('Enter text or select a travel phrase to translate.');
      return;
    }

    setLoading(true);
    setError(null);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
    }

    // Immediate offline resolution when offline
    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      const offlineMatch = resolveOfflineTranslation(cleanText, tgt, history);
      setResult({
        translatedText: offlineMatch.translatedText,
        detectedSourceLanguage: offlineMatch.detectedSourceLanguage,
        phoneticPronunciation: offlineMatch.phoneticPronunciation,
        usageNote: offlineMatch.usageNote,
        mode: 'offline',
      });
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanText,
          sourceLang: src,
          targetLang: tgt,
        }),
      });
      const parsedRes = await safeParseResponseJson<
        Partial<TranslationResult> & { error?: string }
      >(res);
      if (!parsedRes.ok || !parsedRes.data) {
        throw new Error(parsedRes.error || 'Unable to parse translation response.');
      }
      const data = parsedRes.data;
      if (!res.ok) {
        throw new Error(data.error || 'Unable to translate text right now.');
      }

      const nextResult: TranslationResult = {
        translatedText: data.translatedText || '',
        detectedSourceLanguage: data.detectedSourceLanguage || src,
        phoneticPronunciation: data.phoneticPronunciation || '',
        usageNote: data.usageNote || '',
        mode: 'online',
      };
      setResult(nextResult);
      if (autoSpeakAudio && nextResult.translatedText) {
        const meta =
          TRANSLATOR_LANGUAGES.find((l) => l.name === tgt) || targetMeta;
        speakWithLocale('auto_main', nextResult.translatedText, meta.speechLocale);
      }

      if (nextResult.translatedText) {
        setHistory((prev) => {
          const item: TranslationHistoryItem = {
            id: `${Date.now()}`,
            sourceText: cleanText,
            sourceLang: nextResult.detectedSourceLanguage,
            targetLang: tgt,
            translatedText: nextResult.translatedText,
            phoneticPronunciation: nextResult.phoneticPronunciation,
            createdAtMs: Date.now(),
          };
          const deduped = prev.filter(
            (h) =>
              !(h.sourceText === item.sourceText && h.targetLang === item.targetLang)
          );
          return [item, ...deduped].slice(0, 12);
        });
      }
    } catch (err) {
      // Fall back to local offline phrasebook if network call dropped
      const offlineMatch = resolveOfflineTranslation(cleanText, tgt, history);
      if (offlineMatch.matchedOffline) {
        setResult({
          translatedText: offlineMatch.translatedText,
          detectedSourceLanguage: offlineMatch.detectedSourceLanguage,
          phoneticPronunciation: offlineMatch.phoneticPronunciation,
          usageNote: offlineMatch.usageNote,
          mode: 'offline',
        });
      } else {
        setError(
          err instanceof Error ? err.message : 'Translation service unavailable.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const speakWithLocale = (id: string, textToSpeak: string, locale: string) => {
    if (!textToSpeak || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = locale;
    utterance.rate = 0.94;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  };

  const runConvoTurn = async (side: 'A' | 'B', rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    const fromLang = side === 'A' ? convoSideALang : convoSideBLang;
    const toLang = side === 'A' ? convoSideBLang : convoSideALang;
    const toMeta =
      TRANSLATOR_LANGUAGES.find((l) => l.name === toLang) || TRANSLATOR_LANGUAGES[0];
    setConvoBusy(true);
    setError(null);

    try {
      let translatedText = '';
      let phonetic = '';

      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        const offline = resolveOfflineTranslation(clean, toLang, history);
        translatedText = offline.translatedText;
        phonetic = offline.phoneticPronunciation;
      } else {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: clean, sourceLang: fromLang, targetLang: toLang }),
        });
        const parsedRes = await safeParseResponseJson<
          Partial<TranslationResult> & { error?: string }
        >(res);
        if (!parsedRes.ok || !parsedRes.data) {
          throw new Error(parsedRes.error || 'Unable to parse conversation translation response.');
        }
        const data = parsedRes.data;
        if (!res.ok) throw new Error(data.error || 'Conversation translation failed.');
        translatedText = data.translatedText || '';
        phonetic = data.phoneticPronunciation || '';
      }

      if (translatedText) {
        const turnId = `turn-${Date.now()}`;
        setConvoTurns((prev) => [
          {
            id: turnId,
            speaker: side === 'A' ? 'Traveler' : 'Local',
            sourceLang: fromLang,
            targetLang: toLang,
            originalText: clean,
            translatedText,
            phonetic,
            speechLocale: toMeta.speechLocale,
          },
          ...prev,
        ]);
        if (side === 'A') setConvoInputA('');
        else setConvoInputB('');
        speakWithLocale(turnId, translatedText, toMeta.speechLocale);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to translate conversation turn.');
    } finally {
      setConvoBusy(false);
    }
  };

  const startConvoVoice = (side: 'A' | 'B') => {
    if (convoListeningSide === side) {
      recognitionRef.current?.stop();
      setConvoListeningSide(null);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRecCtor) {
      setError('Microphone voice capture unavailable in this browser — type a message below.');
      return;
    }
    const langName = side === 'A' ? convoSideALang : convoSideBLang;
    const meta =
      TRANSLATOR_LANGUAGES.find((l) => l.name === langName) || TRANSLATOR_LANGUAGES[0];
    const recognition = new SpeechRecCtor();
    recognition.lang = meta.speechLocale;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        if (side === 'A') setConvoInputA(transcript);
        else setConvoInputB(transcript);
        void runConvoTurn(side, transcript);
      }
    };
    recognition.onerror = () => {
      setError('Microphone recognition failed. Check browser permissions.');
      setConvoListeningSide(null);
    };
    recognition.onend = () => setConvoListeningSide(null);
    recognitionRef.current = recognition;
    setConvoListeningSide(side);
    recognition.start();
  };

  const lessonDeck = useMemo(() => {
    const entries = OFFLINE_PHRASEBOOK.filter((e) => Boolean(e.translations[targetLang]));
    return entries.length > 0 ? entries : OFFLINE_PHRASEBOOK.slice(0, 6);
  }, [targetLang]);

  const currentLesson = lessonDeck[lessonIndex % Math.max(1, lessonDeck.length)];
  const lessonQuizChoices = useMemo(() => {
    if (!currentLesson || lessonDeck.length === 0) return [];
    const options = [currentLesson.english];
    for (const candidate of lessonDeck) {
      if (candidate.id !== currentLesson.id && options.length < 3) {
        options.push(candidate.english);
      }
    }
    return options.sort((a, b) => a.localeCompare(b));
  }, [currentLesson, lessonDeck]);

  const handleSwapLanguages = () => {
    const resolvedSource =
      sourceLang === 'Auto-Detect'
        ? result?.detectedSourceLanguage &&
          TRANSLATOR_LANGUAGES.some((l) => l.name === result.detectedSourceLanguage)
          ? result.detectedSourceLanguage
          : appLanguageName || 'English'
        : sourceLang;

    const prevTarget = targetLang;
    const swappedText = result?.translatedText || sourceText;

    setSourceLang(prevTarget);
    setTargetLang(resolvedSource === prevTarget ? 'English' : resolvedSource);
    setSourceText(swappedText);
    setResult(null);
  };

  const handleCopy = async (key: string, textToCopy: string) => {
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSpeak = (id: string, textToSpeak: string) => {
    if (!textToSpeak) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setError('Audio speech playback is not supported by this browser.');
      return;
    }

    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = targetMeta.speechLocale;
    utterance.rate = 0.94;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  };

  const toggleVoiceDictation = () => {
    if (listeningVoice) {
      recognitionRef.current?.stop();
      setListeningVoice(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRecCtor) {
      setError(
        'Voice microphone dictation is not supported in this browser — type or upload a photo instead.'
      );
      return;
    }

    setError(null);
    const recognition = new SpeechRecCtor();
    recognition.lang = sourceLang === 'Auto-Detect' ? 'en-US' : sourceMeta.speechLocale;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        setSourceText(transcript);
        void runTranslation(transcript, sourceLang, targetLang);
      }
    };
    recognition.onerror = () => {
      setError('Could not capture voice audio. Check microphone permissions and try again.');
      setListeningVoice(false);
    };
    recognition.onend = () => {
      setListeningVoice(false);
    };
    recognitionRef.current = recognition;
    setListeningVoice(true);
    recognition.start();
  };

  const stopMenuCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraStreamOn(false);
  };

  const startMenuCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera unavailable — use "Upload Menu / Sign Photo" below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraStreamOn(true);
    } catch {
      setCameraError(
        'Camera permission denied or unavailable. Upload a photo of a menu or street sign instead.'
      );
      setCameraStreamOn(false);
    }
  };

  const translateImagePayload = async (imageBase64: string, mimeType: string) => {
    setCameraBusy(true);
    setCameraError(null);
    setImageTranslation(null);
    try {
      const res = await fetch('/api/translate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          targetLang,
        }),
      });
      const parsedRes = await safeParseResponseJson<
        ImageTranslationResponse & { error?: string }
      >(res);
      if (!parsedRes.ok || !parsedRes.data) {
        throw new Error(parsedRes.error || 'Malformed JSON from photo translation service.');
      }
      const data = parsedRes.data;
      if (!res.ok) {
        throw new Error(data.error || 'Unable to translate photo right now.');
      }
      setImageTranslation(data);
      if (data.extractedText) {
        setSourceText(data.extractedText);
      }
      if (data.translatedText) {
        setResult({
          translatedText: data.translatedText,
          detectedSourceLanguage: data.detectedSourceLanguage || 'Photo OCR',
          phoneticPronunciation: data.pronunciationNote || '',
          usageNote: 'Translated from captured menu or street sign image.',
          mode: 'online',
        });
      }
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? err.message
          : 'Camera translation unavailable offline — check menu phrases below.'
      );
    } finally {
      setCameraBusy(false);
    }
  };

  const captureVideoSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    void translateImagePayload(dataUrl, 'image/jpeg');
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 4_500_000) {
      setCameraError('Please select a photo smaller than 4.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void translateImagePayload(reader.result, file.type || 'image/jpeg');
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
            <Languages className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
              Travel Translator, Voice &amp; Camera Sign/Menu OCR
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {isOnline ? 'Online AI + voice/camera + built-in offline phrasebook' : 'Offline mode active · Built-in phrasebook & cached history'}
              <span aria-hidden="true"> · </span>
              Local language for {activeCity.city}: {suggestedTarget}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setAutoSpeakAudio((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
              autoSpeakAudio
                ? 'border-emerald-500 bg-emerald-600 text-white'
                : 'border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-800 dark:text-neutral-200 hover:border-orange-400'
            }`}
            title="Automatically read translations aloud for blind & low-vision mode"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{autoSpeakAudio ? 'Auto-Speak On' : 'Audio / Low-Vision'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (cameraPanelOpen) stopMenuCamera();
              setCameraPanelOpen((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
              cameraPanelOpen
                ? 'border-orange-500 bg-orange-600 text-white'
                : 'border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-800 dark:text-neutral-200 hover:border-orange-400'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{cameraPanelOpen ? 'Close Camera OCR' : 'Scan Menu / Sign'}</span>
          </button>

          <button
            type="button"
            onClick={handleSaveOfflinePack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
          >
            {offlinePackSaved ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <HardDriveDownload className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
            )}
            <span>{offlinePackSaved ? 'Offline Pack Ready' : 'Save Offline Pack'}</span>
          </button>
        </div>
      </div>

      {/* Mode Switcher: Standard | Live 2-Way Conversation | Mini Language Lessons */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
        <button
          type="button"
          onClick={() => setTranslatorMode('standard')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
            translatorMode === 'standard'
              ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <Languages className="w-3.5 h-3.5 text-orange-500" />
          <span>Text, Voice &amp; Phrasebook</span>
        </button>
        <button
          type="button"
          onClick={() => setTranslatorMode('conversation')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
            translatorMode === 'conversation'
              ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5 text-orange-500" />
          <span>Live 2-Way Conversation</span>
        </button>
        <button
          type="button"
          onClick={() => setTranslatorMode('lessons')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
            translatorMode === 'lessons'
              ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
              : 'text-neutral-600 dark:text-neutral-400'
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5 text-orange-500" />
          <span>Mini Language Lessons ({lessonMasteredIds.length}/{lessonDeck.length})</span>
        </button>
      </div>

      {!isOnline && (
        <div className="p-3 rounded-lg border border-orange-300 dark:border-orange-500/30 bg-orange-50 dark:bg-orange-950/30 flex items-center gap-2 text-xs text-orange-950 dark:text-orange-200">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>
            No internet connection — translating via the built-in {OFFLINE_PHRASEBOOK.length * 13}+ phrase offline pack &amp; local history cache, with device voice playback.
          </span>
        </div>
      )}

      {/* LIVE TWO-WAY CONVERSATION MODE */}
      {translatorMode === 'conversation' && (
        <div className="p-4 rounded-xl border border-orange-300/80 dark:border-orange-500/30 bg-neutral-50 dark:bg-black space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                Split-Screen Two-Way Speech &amp; Text Dialogue
              </h4>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Tap Speak or type for either Traveler or Local — plays instant voice translation for the other person.
              </p>
            </div>
            {convoTurns.length > 0 && (
              <button
                type="button"
                onClick={() => setConvoTurns([])}
                className="text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer"
              >
                Clear conversation
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Traveler Side (A) */}
            <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-orange-600 dark:text-orange-400">
                  Traveler Side
                </span>
                <select
                  value={convoSideALang}
                  onChange={(e) => setConvoSideALang(e.target.value)}
                  className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-xs text-neutral-950 dark:text-white cursor-pointer"
                >
                  {TRANSLATOR_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.name}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={convoInputA}
                  onChange={(e) => setConvoInputA(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void runConvoTurn('A', convoInputA);
                  }}
                  placeholder={`Speak or type in ${convoSideALang}...`}
                  className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-xs text-neutral-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => startConvoVoice('A')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    convoListeningSide === 'A'
                      ? 'bg-red-600 text-white animate-pulse'
                      : 'border border-neutral-200 dark:border-orange-500/30 text-orange-600 dark:text-orange-400'
                  }`}
                  title="Tap to speak"
                >
                  {convoListeningSide === 'A' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  disabled={convoBusy || !convoInputA.trim()}
                  onClick={() => void runConvoTurn('A', convoInputA)}
                  className="px-3 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Local Side (B) */}
            <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  Local / Driver / Merchant Side
                </span>
                <select
                  value={convoSideBLang}
                  onChange={(e) => setConvoSideBLang(e.target.value)}
                  className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-xs text-neutral-950 dark:text-white cursor-pointer"
                >
                  {TRANSLATOR_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.name}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={convoInputB}
                  onChange={(e) => setConvoInputB(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void runConvoTurn('B', convoInputB);
                  }}
                  placeholder={`Local speaks or types in ${convoSideBLang}...`}
                  className="flex-1 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-xs text-neutral-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => startConvoVoice('B')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    convoListeningSide === 'B'
                      ? 'bg-red-600 text-white animate-pulse'
                      : 'border border-neutral-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                  }`}
                  title="Tap for local speaker"
                >
                  {convoListeningSide === 'B' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  disabled={convoBusy || !convoInputB.trim()}
                  onClick={() => void runConvoTurn('B', convoInputB)}
                  className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {convoTurns.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 py-3 text-center">
                Hand the phone or point either mic to start a live two-way conversation between {convoSideALang} and {convoSideBLang}.
              </p>
            ) : (
              convoTurns.map((turn) => (
                <div
                  key={turn.id}
                  className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    turn.speaker === 'Traveler'
                      ? 'border-orange-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950'
                      : 'border-emerald-200 dark:border-emerald-500/25 bg-emerald-50/40 dark:bg-emerald-950/20'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      <span className="font-semibold">{turn.speaker}</span> ({turn.sourceLang} → {turn.targetLang}): &ldquo;{turn.originalText}&rdquo;
                    </div>
                    <div className="text-sm font-bold text-neutral-950 dark:text-white">
                      {turn.translatedText}
                    </div>
                    {turn.phonetic && (
                      <div className="font-mono text-[11px] text-orange-700 dark:text-orange-300">
                        {turn.phonetic}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => speakWithLocale(turn.id, turn.translatedText, turn.speechLocale)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black text-[11px] font-semibold cursor-pointer self-start sm:self-auto shrink-0"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-orange-500" />
                    <span>Play Audio</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MINI LANGUAGE LESSONS MODE */}
      {translatorMode === 'lessons' && currentLesson && (
        <div className="p-4 rounded-xl border border-orange-300/80 dark:border-orange-500/30 bg-neutral-50 dark:bg-black space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-display text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-1.5">
                <Award className="w-4 h-4 text-orange-500" />
                <span>
                  2-Minute {targetLang} Survival Lesson · Card {(lessonIndex % lessonDeck.length) + 1} of {lessonDeck.length}
                </span>
              </h4>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Listen to local pronunciation, practice politeness notes, and test recall for {activeCity.city}.
              </p>
            </div>
            <select
              value={targetLang}
              onChange={(e) => {
                setTargetLang(e.target.value);
                setLessonIndex(0);
                setLessonQuizSelected(null);
                setLessonQuizRevealed(false);
              }}
              className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-xs font-semibold text-neutral-950 dark:text-white cursor-pointer"
            >
              {TRANSLATOR_LANGUAGES.map((l) => (
                <option key={l.code} value={l.name}>
                  Practice {l.name}
                </option>
              ))}
            </select>
          </div>

          {(() => {
            const lessonTr = currentLesson.translations[targetLang];
            if (!lessonTr) return null;
            return (
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                    {PHRASE_CATEGORY_LABELS[currentLesson.category]}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSpeak(`lesson-${currentLesson.id}`, lessonTr.text)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Hear Native Pronunciation</span>
                  </button>
                </div>

                <div>
                  <div className="text-lg font-bold text-neutral-950 dark:text-white">
                    {lessonTr.text}
                  </div>
                  <div className="font-mono text-xs text-orange-600 dark:text-orange-400 mt-0.5">
                    Say it like: {lessonTr.phonetic}
                  </div>
                  {lessonTr.usageNote && (
                    <div className="text-xs text-neutral-600 dark:text-neutral-300 mt-1">
                      Cultural etiquette: {lessonTr.usageNote}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                  <div className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                    Quick Check: What does this phrase mean?
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {lessonQuizChoices.map((choice) => {
                      const isCorrect = choice === currentLesson.english;
                      const picked = lessonQuizSelected === choice;
                      return (
                        <button
                          key={choice}
                          type="button"
                          onClick={() => {
                            setLessonQuizSelected(choice);
                            setLessonQuizRevealed(true);
                            if (isCorrect && !lessonMasteredIds.includes(currentLesson.id)) {
                              setLessonMasteredIds((prev) => [...prev, currentLesson.id]);
                            }
                          }}
                          className={`p-2.5 rounded-lg border text-left text-xs font-medium cursor-pointer transition-colors ${
                            lessonQuizRevealed && isCorrect
                              ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                              : lessonQuizRevealed && picked && !isCorrect
                                ? 'border-red-500 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                                : 'border-neutral-200 dark:border-neutral-800 hover:border-orange-400 text-neutral-800 dark:text-neutral-200'
                          }`}
                        >
                          {choice}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setLessonIndex((prev) => (prev - 1 + lessonDeck.length) % lessonDeck.length);
                      setLessonQuizSelected(null);
                      setLessonQuizRevealed(false);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-semibold cursor-pointer"
                  >
                    Previous Card
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLessonIndex((prev) => (prev + 1) % lessonDeck.length);
                      setLessonQuizSelected(null);
                      setLessonQuizRevealed(false);
                    }}
                    className="px-4 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Next Phrase →
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Language Selector Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-11 gap-2.5 items-end">
        <div className="sm:col-span-5 space-y-1">
          <label
            htmlFor={`tr-src-${compact ? 'modal' : 'page'}`}
            className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
          >
            From Language
          </label>
          <select
            id={`tr-src-${compact ? 'modal' : 'page'}`}
            value={sourceLang}
            onChange={(e) => setSourceLang(e.target.value)}
            className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer focus:outline-none focus:border-orange-500"
          >
            <option value="Auto-Detect">Auto-Detect Language</option>
            {TRANSLATOR_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.name}>
                {lang.name} ({lang.nativeName})
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-1 flex justify-center">
          <button
            type="button"
            onClick={handleSwapLanguages}
            title="Swap languages"
            aria-label="Swap languages"
            className="w-full sm:w-9 h-9 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black hover:border-orange-500 text-orange-600 dark:text-orange-400 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>

        <div className="sm:col-span-5 space-y-1">
          <label
            htmlFor={`tr-tgt-${compact ? 'modal' : 'page'}`}
            className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
          >
            Translate To
          </label>
          <select
            id={`tr-tgt-${compact ? 'modal' : 'page'}`}
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer focus:outline-none focus:border-orange-500"
          >
            {TRANSLATOR_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.name}>
                {lang.name} ({lang.nativeName})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Quick Travel Phrases */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-neutral-500 dark:text-neutral-400 mr-1">
          Quick Phrases:
        </span>
        {QUICK_PHRASES.map((qp) => (
          <button
            key={qp.label}
            type="button"
            disabled={loading}
            onClick={() => {
              setSourceText(qp.text);
              void runTranslation(qp.text, sourceLang, targetLang);
            }}
            className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-[11px] font-medium text-neutral-700 dark:text-neutral-300 hover:border-orange-400 hover:text-orange-600 dark:hover:text-orange-300 disabled:opacity-50 cursor-pointer"
          >
            {qp.label}
          </button>
        ))}
      </div>

      {/* Camera / Photo Menu & Sign Translator Drawer */}
      {cameraPanelOpen && (
        <div className="p-4 rounded-xl border border-orange-300 dark:border-orange-500/30 bg-orange-50/40 dark:bg-black/70 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-neutral-950 dark:text-white">
                Camera Menu &amp; Street Sign Translator → {targetLang}
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Snap a restaurant menu, medicine box, or directional placard for instant structured translation.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!cameraStreamOn ? (
                <button
                  type="button"
                  onClick={() => void startMenuCamera()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Open Rear Camera</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={cameraBusy}
                    onClick={captureVideoSnapshot}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                  >
                    {cameraBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                    <span>{cameraBusy ? 'Reading Photo...' : 'Snap & Translate'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopMenuCamera}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold cursor-pointer"
                  >
                    <CameraOff className="w-3.5 h-3.5" />
                    <span>Stop</span>
                  </button>
                </>
              )}
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoFileChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={cameraBusy}
                onClick={() => photoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 font-semibold text-neutral-800 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-orange-500" />
                <span>Upload Menu / Sign Photo</span>
              </button>
            </div>
          </div>

          {cameraStreamOn && (
            <div className="relative rounded-xl overflow-hidden border border-neutral-300 dark:border-orange-500/30 bg-black max-h-64">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full max-h-64 object-cover"
              />
            </div>
          )}

          {cameraError && (
            <p className="text-red-600 dark:text-red-400">{cameraError}</p>
          )}

          {imageTranslation?.items && imageTranslation.items.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <div className="font-semibold text-neutral-950 dark:text-white">
                Detected Menu / Sign Items ({imageTranslation.detectedSourceLanguage || 'Photo'}):
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {imageTranslation.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-orange-500/20 space-y-1"
                  >
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {item.original}
                    </div>
                    <div className="font-semibold text-neutral-950 dark:text-white flex items-center justify-between gap-2">
                      <span>{item.translated}</span>
                      {item.translated && (
                        <button
                          type="button"
                          onClick={() => handleSpeak(`ocr_${idx}`, item.translated!)}
                          className="text-orange-600 dark:text-orange-400 shrink-0 cursor-pointer"
                          aria-label="Speak translated item"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {item.note && (
                      <div className="text-[11px] text-orange-700 dark:text-orange-300">
                        {item.note}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Input & Output Split */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Source Text Input */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-neutral-700 dark:text-neutral-300">
              Original Text ({sourceLang})
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={toggleVoiceDictation}
                className={`inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer ${
                  listeningVoice
                    ? 'text-red-600 dark:text-red-400 animate-pulse'
                    : 'text-orange-600 dark:text-orange-400 hover:underline'
                }`}
              >
                {listeningVoice ? (
                  <MicOff className="w-3.5 h-3.5" />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
                <span>{listeningVoice ? 'Listening... Tap to Stop' : 'Speak Phrase'}</span>
              </button>
              {sourceText && (
                <button
                  type="button"
                  onClick={() => {
                    setSourceText('');
                    setResult(null);
                    setError(null);
                  }}
                  className="text-[11px] text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>
          <textarea
            rows={4}
            maxLength={1500}
            value={sourceText}
            onChange={(e) => setSourceText(e.target.value)}
            placeholder="Type, dictate via mic, or scan a menu/street sign..."
            className="w-full p-3 text-sm rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500 resize-none"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-neutral-400 tabular-nums">
              {sourceText.length}/1500
            </span>
            <button
              type="button"
              disabled={loading || !sourceText.trim()}
              onClick={() => void runTranslation()}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {loading
                  ? 'Translating...'
                  : isOnline
                    ? `Translate to ${targetLang}`
                    : `Offline Lookup (${targetLang})`}
              </span>
            </button>
          </div>
        </div>

        {/* Translated Result */}
        <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black flex flex-col justify-between gap-3 min-h-[168px]">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-orange-600 dark:text-orange-400">
                {targetLang} ({targetMeta.nativeName})
              </span>
              {result?.detectedSourceLanguage && (
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {result.mode === 'offline' ? 'Offline' : 'Detected'}: {result.detectedSourceLanguage}
                </span>
              )}
            </div>

            {error ? (
              <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
            ) : loading ? (
              <div className="text-xs text-neutral-500 dark:text-neutral-400 py-4">
                Translating phrase into {targetLang}...
              </div>
            ) : result ? (
              <div className="space-y-2">
                <p className="text-base font-semibold text-neutral-950 dark:text-white leading-relaxed whitespace-pre-wrap">
                  {result.translatedText}
                </p>
                {result.phoneticPronunciation && (
                  <p className="text-xs font-mono text-orange-700 dark:text-orange-300">
                    Pronunciation: {result.phoneticPronunciation}
                  </p>
                )}
                {result.usageNote && (
                  <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {result.usageNote}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 py-4">
                Tap &ldquo;Translate to {targetLang}&rdquo; or select any Offline Phrasebook card below for instant translation, phonetic guide, and spoken audio.
              </p>
            )}
          </div>

          {result?.translatedText && (
            <div className="flex items-center gap-2 pt-2 border-t border-neutral-200/80 dark:border-orange-500/15">
              <button
                type="button"
                onClick={() => handleSpeak('main_result', result.translatedText)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-900 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
              >
                {speakingId === 'main_result' ? (
                  <Square className="w-3.5 h-3.5 text-orange-500 fill-current" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-orange-500" />
                )}
                <span>{speakingId === 'main_result' ? 'Stop' : 'Listen'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopy('main_result', result.translatedText)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
              >
                {copiedKey === 'main_result' ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedKey === 'main_result' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Offline Phrasebook Directory */}
      <div className="pt-4 border-t border-neutral-100 dark:border-orange-500/15 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-orange-600 dark:text-orange-400" />
            <div>
              <h4 className="text-xs font-semibold text-neutral-950 dark:text-white">
                Offline Phrasebook · {targetLang} ({phrasebookEntries.length} phrases)
              </h4>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Always stored locally on device — works with zero internet &amp; plays local pronunciation
              </p>
            </div>
          </div>

          <div className="relative w-full md:w-56">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={phraseSearch}
              onChange={(e) => setPhraseSearch(e.target.value)}
              placeholder="Filter offline phrases..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
          <button
            type="button"
            onClick={() => setPhraseCategory('all')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              phraseCategory === 'all'
                ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            All Categories
          </button>
          {(Object.keys(PHRASE_CATEGORY_LABELS) as PhraseCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setPhraseCategory(cat)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                phraseCategory === cat
                  ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              {PHRASE_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        {phrasebookEntries.length === 0 ? (
          <p className="text-xs text-neutral-500 dark:text-neutral-400 py-2">
            Offline phrasebook entries are currently curated for Swahili, French, Japanese, Arabic, Spanish, Indonesian, Zulu, German, Portuguese, Hindi, Italian, Korean, and Chinese. Switch target language or use Online AI Translation above.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {phrasebookEntries.map((entry) => {
              const tr = entry.translations[targetLang];
              if (!tr) return null;
              return (
                <div
                  key={entry.id}
                  className="p-3 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/70 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                    <span>{PHRASE_CATEGORY_LABELS[entry.category]}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSourceText(entry.english);
                        setResult({
                          translatedText: tr.text,
                          detectedSourceLanguage: 'Offline Phrasebook',
                          phoneticPronunciation: tr.phonetic,
                          usageNote: tr.usageNote || '',
                          mode: 'offline',
                        });
                      }}
                      className="text-orange-600 dark:text-orange-400 font-medium hover:underline cursor-pointer"
                    >
                      Focus Card
                    </button>
                  </div>
                  <div className="text-xs text-neutral-600 dark:text-neutral-400">
                    {entry.english}
                  </div>
                  <div className="text-sm font-semibold text-neutral-950 dark:text-white">
                    {tr.text}
                  </div>
                  <div className="text-[11px] font-mono text-orange-700 dark:text-orange-300">
                    {tr.phonetic}
                  </div>
                  {tr.usageNote && (
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {tr.usageNote}
                    </div>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSpeak(entry.id, tr.text)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 cursor-pointer"
                    >
                      {speakingId === entry.id ? (
                        <Square className="w-3 h-3 text-orange-500 fill-current" />
                      ) : (
                        <Volume2 className="w-3 h-3 text-orange-500" />
                      )}
                      <span>{speakingId === entry.id ? 'Stop' : 'Speak'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(entry.id, tr.text)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 cursor-pointer"
                    >
                      {copiedKey === entry.id ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedKey === entry.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Recent Translations */}
      {history.length > 0 && (
        <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-neutral-700 dark:text-neutral-300">
              Cached Offline History ({history.length})
            </span>
            <button
              type="button"
              onClick={() => setHistory([])}
              className="text-[11px] text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer"
            >
              Clear history
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {history.slice(0, 4).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSourceText(item.sourceText);
                  setTargetLang(item.targetLang);
                  setResult({
                    translatedText: item.translatedText,
                    detectedSourceLanguage: item.sourceLang,
                    phoneticPronunciation: item.phoneticPronunciation,
                    usageNote: 'Loaded from local offline cache.',
                    mode: 'offline',
                  });
                }}
                className="p-2.5 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black text-left hover:border-orange-400 transition-colors cursor-pointer"
              >
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  {item.sourceLang} → {item.targetLang}
                </div>
                <div className="text-xs font-medium text-neutral-950 dark:text-neutral-100 truncate mt-0.5">
                  {item.translatedText}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface LanguageTranslatorPanelProps {
  selectedCityId: string;
  appLanguageName?: string;
}

export function LanguageTranslatorPanel({
  selectedCityId,
  appLanguageName,
}: LanguageTranslatorPanelProps) {
  return (
    <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm">
      <LanguageTranslatorCore
        selectedCityId={selectedCityId}
        appLanguageName={appLanguageName}
      />
    </section>
  );
}

interface LanguageTranslatorModalProps {
  open: boolean;
  onClose: () => void;
  selectedCityId: string;
  appLanguageName?: string;
}

export function LanguageTranslatorModal({
  open,
  onClose,
  selectedCityId,
  appLanguageName,
}: LanguageTranslatorModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Travel Translator & Offline Phrasebook"
    >
      <div className="w-full max-w-4xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl p-6 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Language Translator"
          className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer absolute top-4 right-4"
        >
          <X className="w-4 h-4" />
        </button>

        <LanguageTranslatorCore
          selectedCityId={selectedCityId}
          appLanguageName={appLanguageName}
          compact
        />
      </div>
    </div>
  );
}
