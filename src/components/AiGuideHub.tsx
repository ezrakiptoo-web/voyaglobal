import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Camera,
  Compass,
  Headphones,
  Hotel,
  Loader2,
  MapPin,
  MessageSquare,
  Plane,
  RefreshCw,
  Route,
  Send,
  Sparkles,
  Utensils,
  Volume2,
  Wallet,
  BookOpen,
} from 'lucide-react';
import {
  FLIGHT_ROUTES,
  GLOBAL_CITIES,
  HOTEL_LISTINGS,
  POINTS_OF_INTEREST,
  STAY_LISTINGS,
} from '../data/globalData';
import { AR_DINING_SPOTS } from '../data/geoAudioToursData';
import {
  CITY_SHOWCASE_VISUALS,
  TRADITIONAL_DISHES_CATALOG,
} from '../data/ultimateTourismData';
import type { TripIntentType } from '../types';
import { safeParseResponseJson } from '../utils/safeFetch';
import { SmartItineraryBuilder } from './SmartItineraryBuilder';
import { CameraIdentifierPanel } from './CameraIdentifierModal';
import { VisaEntryTippingGuide } from './VisaEntryTippingGuide';

interface AiGuideHubProps {
  selectedCityId: string;
  languageName: string;
  onSelectCity: (cityId: string) => void;
  onOpenConciergeDrawer: () => void;
  onOpenHumanConcierge?: () => void;
  onSaveToTripPlans: (payload: {
    cityId: string;
    destinationName: string;
    primaryIntent: TripIntentType;
    intendedActions: string;
    travelDate: string;
  }) => Promise<void>;
  onLogScannedReceipt?: (payload: {
    merchantName: string;
    estimatedUsd: number;
    categoryKey: 'lodging' | 'transport' | 'dining' | 'activities';
    summaryNote: string;
  }) => Promise<void>;
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
}

interface MoodRecommendationItem {
  cityId: string;
  cityName: string;
  matchScore: number;
  whyItFits: string;
  topActivity: string;
  estimatedDailyUsd: number;
}

const SPECIALIZED_AI_PROMPTS = [
  {
    id: 'budget',
    label: 'AI Budget Planner',
    icon: Wallet,
    prompt:
      'Create a realistic daily travel budget breakdown (lodging, local food, transport, and attraction passes) in this city for a 4-day trip with money-saving local tips.',
  },
  {
    id: 'hotels',
    label: 'Hotel Picks',
    icon: Hotel,
    prompt:
      'Recommend the best hotels and neighborhood stays from our verified listings here, comparing value, safety, and transit convenience.',
  },
  {
    id: 'flights',
    label: 'Flight Options',
    icon: Plane,
    prompt:
      'Recommend the smartest flight routes, terminal arrival tips, and airport-to-city transfer advice for visiting this destination.',
  },
  {
    id: 'restaurants',
    label: 'Restaurant Guide',
    icon: Utensils,
    prompt:
      'Recommend authentic local restaurants and traditional street food spots with fair prices, dietary tips, and busiest hours to avoid.',
  },
  {
    id: 'packing',
    label: 'Packing Assistant',
    icon: Briefcase,
    prompt:
      'Build a smart packing checklist tailored to this city’s current season weather, local dress etiquette, power plug adapters, and day-excursion essentials.',
  },
  {
    id: 'visatipping',
    label: 'Visa, Plugs & Tipping',
    icon: BookOpen,
    prompt:
      'Check official visa entry rules, electric plug shapes/voltage, tap water safety, and local tipping etiquette for this destination.',
  },
  {
    id: 'hidden',
    label: 'Hidden Gems & Q&A',
    icon: Compass,
    prompt:
      'Top 5 quiet cultural spots and step-free accessible routes in this city without tourist traps.',
  },
] as const;

const MOOD_CHOICES = [
  { id: 'Relaxing', label: 'Relaxing & Scenic' },
  { id: 'Adventure', label: 'Wildlife & Adventure' },
  { id: 'Foodie & Markets', label: 'Foodie & Markets' },
  { id: 'Culture & History', label: 'Culture & Heritage' },
  { id: 'Romantic Sunset', label: 'Romantic & Art' },
  { id: 'Family Fun', label: 'Family & Kid-Friendly' },
];

export function AiGuideHub({
  selectedCityId,
  languageName,
  onSelectCity,
  onOpenConciergeDrawer,
  onOpenHumanConcierge,
  onSaveToTripPlans,
  onLogScannedReceipt,
  onDirectionsTo,
}: AiGuideHubProps) {
  const [section, setSection] = useState<
    'guide' | 'tripbuilder' | 'mood' | 'scanner' | 'visatipping'
  >('guide');

  // Quick Q&A Guide State
  const [question, setQuestion] = useState<string>(SPECIALIZED_AI_PROMPTS[0].prompt);
  const [guideBusy, setGuideBusy] = useState(false);
  const [guideError, setGuideError] = useState<string | null>(null);
  const [guideAnswer, setGuideAnswer] = useState<string | null>(null);

  // Mood Finder State
  const [selectedMood, setSelectedMood] = useState('Adventure');
  const [budgetTier, setBudgetTier] = useState<'budget' | 'balanced' | 'luxury'>('balanced');
  const [moodNote, setMoodNote] = useState('');
  const [moodBusy, setMoodBusy] = useState(false);
  const [moodError, setMoodError] = useState<string | null>(null);
  const [moodHeadline, setMoodHeadline] = useState<string | null>(null);
  const [moodMatches, setMoodMatches] = useState<MoodRecommendationItem[]>([]);
  const [moodUsingCuratedFallback, setMoodUsingCuratedFallback] = useState(false);

  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const activeVisual =
    CITY_SHOWCASE_VISUALS[activeCity.id] || CITY_SHOWCASE_VISUALS.nairobi;

  const cityDishes = useMemo(
    () =>
      TRADITIONAL_DISHES_CATALOG.filter((d) => d.cityId === activeCity.id).length > 0
        ? TRADITIONAL_DISHES_CATALOG.filter((d) => d.cityId === activeCity.id)
        : TRADITIONAL_DISHES_CATALOG.slice(0, 3),
    [activeCity.id]
  );

  const cityCatalogContext = useMemo(() => {
    const staysAndHotels = [
      ...HOTEL_LISTINGS.filter((h) => h.cityId === activeCity.id)
        .slice(0, 4)
        .map((h) => `${h.name} (${h.neighborhood}, $${h.baseNightlyUsd}/nt, ${h.tier})`),
      ...STAY_LISTINGS.filter((s) => s.cityId === activeCity.id)
        .slice(0, 3)
        .map((s) => `${s.title} (${s.neighborhood}, $${s.nightlyUsd}/nt, ${s.subtype})`),
    ];
    const aviation = FLIGHT_ROUTES.filter(
      (f) => f.destCityId === activeCity.id || f.originCityId === activeCity.id
    )
      .slice(0, 4)
      .map(
        (f) =>
          `${f.airline} ${f.flightNumber} (${f.originIata}->${f.destIata}, $${f.baseEconomyUsd}, ${f.durationLabel})`
      );
    const landmarksAndEdu = [
      ...POINTS_OF_INTEREST.filter((p) => p.cityId === activeCity.id)
        .slice(0, 4)
        .map((p) => `${p.name} (${p.categoryLabel})`),
      ...AR_DINING_SPOTS.filter((d) => d.cityId === activeCity.id)
        .slice(0, 3)
        .map((d) => `${d.name} (${d.cuisine}, ${d.priceTier}, ${d.signatureDish})`),
    ];
    return { staysAndHotels, aviation, landmarksAndEdu };
  }, [activeCity.id]);

  const handleAskGuide = async (customPrompt?: string) => {
    const promptToSend = (customPrompt ?? question).trim();
    if (!promptToSend || guideBusy) return;
    setGuideBusy(true);
    setGuideError(null);
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: promptToSend,
          city: activeCity.city,
          country: activeCity.country,
          language: languageName,
          userContext: {
            cityCurrency: activeCity.currency,
            cityBestSeason: activeCity.bestSeason,
            cityCustoms: activeCity.localCustoms,
            cityHighlights: activeCity.highlights,
            budgetSummary: `Typical daily spend ~$${activeVisual.avgDailyUsd}/day · Weather ${activeVisual.tempC}°C ${activeVisual.weatherLabel}`,
            cityCatalog: cityCatalogContext,
          },
        }),
      });
      const parsed = await safeParseResponseJson<{
        reply?: string;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data) {
        throw new Error(parsed.error || 'Malformed JSON returned by AI Tour Guide.');
      }
      if (!res.ok) {
        throw new Error(parsed.data.error || `AI Tour Guide error (HTTP ${res.status}).`);
      }
      const replyText = (parsed.data.reply || '').trim();
      if (!replyText) {
        throw new Error('AI Tour Guide returned an empty reply.');
      }
      setGuideAnswer(replyText);
    } catch (err) {
      setGuideError(
        err instanceof Error ? err.message : 'Unable to reach AI Tour Guide right now.'
      );
    } finally {
      setGuideBusy(false);
    }
  };

  const speakGuideAnswer = () => {
    if (!guideAnswer || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(guideAnswer);
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  };

  const applyCuratedMoodFallback = () => {
    const keyword = selectedMood.toLowerCase();
    const ranked = GLOBAL_CITIES.map((city) => {
      const vis = CITY_SHOWCASE_VISUALS[city.id];
      let score = 78;
      if (vis) {
        if (keyword.includes('relax') && (vis.vibes.includes('calm') || vis.vibes.includes('beach'))) score += 16;
        if (keyword.includes('adventure') && (vis.vibes.includes('wildlife') || vis.vibes.includes('adventure'))) score += 17;
        if (keyword.includes('food') && vis.vibes.includes('food')) score += 16;
        if (keyword.includes('culture') && (vis.vibes.includes('culture') || vis.vibes.includes('history'))) score += 17;
        if (keyword.includes('romantic') && (vis.vibes.includes('romance') || vis.vibes.includes('art'))) score += 16;
        if (keyword.includes('family') && vis.crowdStatus !== 'Vibrant') score += 12;
        if (budgetTier === 'budget' && vis.avgDailyUsd < 130) score += 8;
        if (budgetTier === 'luxury' && vis.avgDailyUsd >= 175) score += 8;
      }
      return {
        cityId: city.id,
        cityName: `${city.city}, ${city.country}`,
        matchScore: Math.min(98, score),
        whyItFits: vis?.tagline || city.knownFor,
        topActivity: city.highlights[0] || city.knownFor,
        estimatedDailyUsd: vis?.avgDailyUsd || 140,
      };
    })
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, 3);

    setMoodHeadline(`Curated Offline Match for "${selectedMood}" (${budgetTier})`);
    setMoodMatches(ranked);
    setMoodUsingCuratedFallback(true);
    setMoodError(null);
  };

  const handleFindByMood = async () => {
    if (moodBusy) return;
    setMoodBusy(true);
    setMoodError(null);
    setMoodUsingCuratedFallback(false);
    try {
      const res = await fetch('/api/ai/mood-recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mood: selectedMood,
          budgetTier,
          customNote: moodNote.trim(),
          preferredLanguage: languageName,
        }),
      });
      const parsed = await safeParseResponseJson<{
        headline?: string;
        recommendations?: MoodRecommendationItem[];
        matches?: Array<{
          cityId?: string;
          cityIdHint?: string;
          cityName?: string;
          destination?: string;
          matchScore?: number;
          whyItFits?: string;
          whyRecommended?: string;
          topActivity?: string;
          signatureExperience?: string;
          estimatedDailyUsd?: number;
        }>;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data) {
        throw new Error(parsed.error || 'Malformed JSON returned by AI Mood Finder.');
      }
      if (!res.ok) {
        throw new Error(parsed.data.error || `Mood Finder failed (HTTP ${res.status}).`);
      }
      const normalizedList: MoodRecommendationItem[] = Array.isArray(parsed.data.recommendations)
        ? parsed.data.recommendations
        : Array.isArray(parsed.data.matches)
          ? parsed.data.matches.map((m) => ({
              cityId: String(m.cityId || m.cityIdHint || 'nairobi').toLowerCase(),
              cityName: String(m.cityName || m.destination || 'Global City'),
              matchScore: Number(m.matchScore ?? 90),
              whyItFits: String(m.whyItFits || m.whyRecommended || ''),
              topActivity: String(m.topActivity || m.signatureExperience || ''),
              estimatedDailyUsd: Number(m.estimatedDailyUsd ?? 140),
            }))
          : [];
      if (normalizedList.length === 0) {
        throw new Error('No destination recommendations were returned.');
      }
      setMoodHeadline(parsed.data.headline || `Matches for "${selectedMood}"`);
      setMoodMatches(normalizedList);
    } catch (err) {
      setMoodError(
        err instanceof Error ? err.message : 'Unable to generate AI mood matches.'
      );
    } finally {
      setMoodBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#0B1D3A] text-white p-6 border border-[#14B8A6]/30 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-300 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" />
            <span>Intelligent Personal Travel Companion · {activeCity.city}</span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">
            AI Tour Guide &amp; Smart Discovery Studio
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Ask voice-ready budget, hotel, flight, packing, and dining questions, generate multi-day itineraries, discover destinations by mood, or scan dishes &amp; landmarks.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenConciergeDrawer}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs sm:text-sm font-semibold cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Open Voice &amp; Live AI Chat</span>
          </button>
          {onOpenHumanConcierge && (
            <button
              type="button"
              onClick={onOpenHumanConcierge}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs sm:text-sm font-bold cursor-pointer"
            >
              <Headphones className="w-4 h-4" />
              <span>Human Concierge (VIP)</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'guide', label: 'AI Concierge & Advisors', icon: MessageSquare },
            { id: 'visatipping', label: 'Visa, Plugs & Tipping', icon: BookOpen },
            { id: 'tripbuilder', label: 'AI Trip Generator', icon: Route },
            { id: 'mood', label: 'Mood Destination Finder', icon: Compass },
            { id: 'scanner', label: 'Photo / Dish Scanner', icon: Camera },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                active
                  ? 'bg-[#0B1D3A] dark:bg-[#0D9488] text-white shadow-sm'
                  : 'bg-white dark:bg-[#0B1D3A]/75 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#0D9488]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Section 1: Personal AI Tour Guide & Specialized Advisors */}
      {section === 'guide' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
              One-Tap AI Planners for {activeCity.city} ({activeVisual.tempC}°C · ~${activeVisual.avgDailyUsd}/day)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-300 mt-0.5">
              Grounded with live {activeCity.city} hotels, flights, dining spots, and seasonal weather data.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {SPECIALIZED_AI_PROMPTS.map((preset) => {
              const PIcon = preset.icon;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setQuestion(preset.prompt);
                    void handleAskGuide(preset.prompt);
                  }}
                  className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#061021] hover:bg-teal-50 dark:hover:bg-teal-950/40 border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-xs font-semibold text-[#0B1D3A] dark:text-slate-200 cursor-pointer text-left transition"
                >
                  <PIcon className="w-4 h-4 text-[#0D9488] shrink-0" />
                  <span className="truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleAskGuide();
              }}
              placeholder={`Ask anything about ${activeCity.city} budgets, stays, flights, packing, or culture...`}
              className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#061021] text-sm text-[#0B1D3A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
            />
            <button
              type="button"
              disabled={guideBusy || !question.trim()}
              onClick={() => void handleAskGuide()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              {guideBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>Ask AI Guide</span>
            </button>
          </div>

          {guideError && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-800 dark:text-red-200"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{guideError}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleAskGuide()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {guideAnswer && (
            <div className="rounded-2xl border border-teal-200 dark:border-teal-500/30 bg-teal-50/50 dark:bg-teal-950/25 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0D9488] dark:text-teal-300">
                  AI Travel Briefing · {activeCity.city}
                </span>
                <button
                  type="button"
                  onClick={speakGuideAnswer}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0B1D3A] text-white text-xs font-semibold cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Listen Aloud</span>
                </button>
              </div>
              <div className="text-sm text-[#0B1D3A] dark:text-slate-100 whitespace-pre-line leading-relaxed">
                {guideAnswer}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Section 2: Streaming AI Trip Builder */}
      {section === 'tripbuilder' && (
        <SmartItineraryBuilder
          selectedCityId={selectedCityId}
          onSaveToTripPlans={onSaveToTripPlans}
          onDirectionsTo={onDirectionsTo}
        />
      )}

      {/* Section 3: Mood-Based Destination Recommender */}
      {section === 'mood' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 sm:p-6 space-y-5">
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white">
              Mood &amp; Travel Vibe Recommender
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Choose how you want to feel on your next journey and rank matching global cities with daily cost estimates.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {MOOD_CHOICES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMood(m.id)}
                className={`p-3 rounded-xl border text-left text-xs font-semibold transition cursor-pointer ${
                  selectedMood === m.id
                    ? 'border-[#0D9488] bg-teal-50 dark:bg-teal-950/40 text-[#0B1D3A] dark:text-teal-200'
                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#0D9488]/60'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="grid sm:grid-cols-[200px_1fr_auto] gap-3 items-center">
            <select
              value={budgetTier}
              onChange={(e) =>
                setBudgetTier(e.target.value as 'budget' | 'balanced' | 'luxury')
              }
              aria-label="Budget preference"
              className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#061021] text-sm text-[#0B1D3A] dark:text-white"
            >
              <option value="budget">Budget Smart</option>
              <option value="balanced">Balanced Comfort</option>
              <option value="luxury">Luxury &amp; Bespoke</option>
            </select>
            <input
              type="text"
              value={moodNote}
              onChange={(e) => setMoodNote(e.target.value)}
              placeholder="Optional note (e.g., love coastal sunsets, museums, coffee)..."
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#061021] text-sm text-[#0B1D3A] dark:text-white"
            />
            <button
              type="button"
              disabled={moodBusy}
              onClick={() => void handleFindByMood()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              {moodBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>Find My Destinations</span>
            </button>
          </div>

          {moodError && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-red-800 dark:text-red-200"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{moodError}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleFindByMood()}
                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                >
                  Retry AI
                </button>
                <button
                  type="button"
                  onClick={applyCuratedMoodFallback}
                  className="px-3 py-1.5 rounded-lg bg-[#0B1D3A] text-white font-semibold cursor-pointer"
                >
                  Use Curated Fallback
                </button>
              </div>
            </div>
          )}

          {moodMatches.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0B1D3A] dark:text-white">
                  {moodHeadline}
                </h3>
                {moodUsingCuratedFallback && (
                  <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                    Curated Offline Match
                  </span>
                )}
              </div>
              <div className="grid md:grid-cols-3 gap-4">
                {moodMatches.map((rec) => {
                  const matchedCity = GLOBAL_CITIES.find(
                    (c) =>
                      c.id === rec.cityId ||
                      c.city.toLowerCase() === rec.cityName.toLowerCase().split(',')[0].trim()
                  );
                  return (
                    <div
                      key={`${rec.cityId}-${rec.cityName}`}
                      className="rounded-xl border border-teal-200 dark:border-teal-500/30 bg-teal-50/40 dark:bg-[#061021] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display font-bold text-base text-[#0B1D3A] dark:text-white">
                            {rec.cityName}
                          </span>
                          <span className="text-xs font-mono font-bold text-[#0D9488] tabular-nums">
                            {rec.matchScore}% match
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {rec.whyItFits}
                        </p>
                        <p className="text-xs font-semibold text-[#EA580C]">
                          Must-do: {rec.topActivity}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                        <span className="font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                          ~${rec.estimatedDailyUsd}/day
                        </span>
                        {matchedCity && (
                          <button
                            type="button"
                            onClick={() => {
                              onSelectCity(matchedCity.id);
                              setSection('tripbuilder');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0D9488] text-white font-semibold cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>Plan Here</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Section 4: Photo Recognition & Traditional Food Explorer */}
      {section === 'scanner' && (
        <div className="space-y-6">
          <CameraIdentifierPanel
            selectedCityId={selectedCityId}
            onLogScannedReceipt={onLogScannedReceipt}
          />
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
              <Utensils className="w-4 h-4 text-[#EA580C]" />
              <span>Traditional Culinary Guide · {activeCity.city}</span>
            </h3>
            <div className="grid md:grid-cols-2 gap-3">
              {cityDishes.map((dish) => (
                <div
                  key={dish.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#061021]/75 p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[#0B1D3A] dark:text-white">
                      {dish.dishName}
                    </span>
                    <span className="text-xs font-mono font-bold text-[#0D9488] tabular-nums">
                      {dish.fairPriceUsd}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {dish.localName} · Spice: {dish.spiceLevel}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {dish.ingredientsSummary}
                  </p>
                  <p className="text-[11px] font-medium text-[#EA580C]">
                    Where to try: {dish.whereToTry}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Section 5: Interactive Visa, Entry, Plugs & Tipping Intelligence */}
      {section === 'visatipping' && (
        <VisaEntryTippingGuide
          selectedCityId={selectedCityId}
          onSelectCity={onSelectCity}
          onAskNaviaAi={(p) => {
            setQuestion(p);
            setSection('guide');
            void handleAskGuide(p);
          }}
        />
      )}
    </div>
  );
}
