import { useMemo, useRef, useState } from 'react';
import {
  Award,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  HelpCircle,
  MapPin,
  Sparkles,
  Stamp,
  TicketPercent,
  Trophy,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import {
  PASSPORT_STAMPS_CATALOG,
  SCAVENGER_HUNT_CHALLENGES,
} from '../data/discoveryPassportData';
import {
  UNESCO_WORLD_HERITAGE_CATALOG,
  WORLD_SCRATCH_REGIONS,
} from '../data/phaseUpgradesData';
import type {
  PassportCatalogItem,
  PassportStampRecord,
  PassportStampType,
  QuestProgressRecord,
  ScavengerQuestItem,
  ScavengerQuestType,
} from '../types';
import { haversineDistanceKm } from '../utils/offlineMapPacks';
import { OfflineBadge } from './OfflineBadge';

export const PASSPORT_STAMPS_CACHE_PREFIX = 'vg_passport_stamps_v1_';
export const QUEST_PROGRESS_CACHE_PREFIX = 'vg_quest_progress_v1_';
export const QUEST_PHOTOS_CACHE_PREFIX = 'vg_quest_photos_v1_';

export function readOfflinePassportStamps(userId: string): PassportStampRecord[] {
  if (typeof window === 'undefined' || !userId) return [];
  try {
    const raw = localStorage.getItem(`${PASSPORT_STAMPS_CACHE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PassportStampRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeOfflinePassportStamps(
  userId: string,
  stamps: PassportStampRecord[]
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(
      `${PASSPORT_STAMPS_CACHE_PREFIX}${userId}`,
      JSON.stringify(stamps)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function readOfflineQuestProgress(userId: string): QuestProgressRecord[] {
  if (typeof window === 'undefined' || !userId) return [];
  try {
    const raw = localStorage.getItem(`${QUEST_PROGRESS_CACHE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as QuestProgressRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeOfflineQuestProgress(
  userId: string,
  progress: QuestProgressRecord[]
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(
      `${QUEST_PROGRESS_CACHE_PREFIX}${userId}`,
      JSON.stringify(progress)
    );
  } catch {
    // Ignore storage quota errors
  }
}

function readLocalQuestPhotos(userId: string): Record<string, string> {
  if (typeof window === 'undefined' || !userId) return {};
  try {
    const raw = localStorage.getItem(`${QUEST_PHOTOS_CACHE_PREFIX}${userId}`);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalQuestPhoto(userId: string, questId: string, dataUrl: string) {
  if (typeof window === 'undefined' || !userId) return;
  try {
    const curr = readLocalQuestPhotos(userId);
    curr[questId] = dataUrl;
    localStorage.setItem(`${QUEST_PHOTOS_CACHE_PREFIX}${userId}`, JSON.stringify(curr));
  } catch {
    // Ignore storage quota errors
  }
}

interface PassportQuestsPanelProps {
  currentUserUid: string;
  selectedCityId: string;
  passportStamps: PassportStampRecord[];
  questProgress: QuestProgressRecord[];
  onEarnStamp: (payload: {
    cityId: string;
    catalogId: string;
    stampType: PassportStampType;
    title: string;
    badgeName: string;
    discountCode?: string;
  }) => Promise<void>;
  onSaveQuestProgress: (payload: {
    cityId: string;
    questId: string;
    questType: ScavengerQuestType;
    title: string;
    completed: boolean;
    answerGiven?: string;
    photoNote?: string;
    pointsEarned: number;
  }) => Promise<void>;
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
}

const STAMP_TYPE_LABEL: Record<PassportCatalogItem['stampType'], string> = {
  landmark: 'Landmark',
  dish: 'Local Dish',
  trail: 'Walking Trail',
};

export function PassportQuestsPanel({
  currentUserUid,
  selectedCityId,
  passportStamps,
  questProgress,
  onEarnStamp,
  onSaveQuestProgress,
  onDirectionsTo,
}: PassportQuestsPanelProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [scope, setScope] = useState<'city' | 'all'>('city');
  const [riddleInputs, setRiddleInputs] = useState<Record<string, string>>({});
  const [riddleFeedback, setRiddleFeedback] = useState<Record<string, string>>({});
  const [triviaSelected, setTriviaSelected] = useState<Record<string, number>>({});
  const [triviaFeedback, setTriviaFeedback] = useState<Record<string, string>>({});
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [photoCaptions, setPhotoCaptions] = useState<Record<string, string>>({});
  const [localPhotos, setLocalPhotos] = useState<Record<string, string>>(() =>
    readLocalQuestPhotos(currentUserUid)
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const [scratchedRegionIds, setScratchedRegionIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`vg_scratch_regions_v1_${currentUserUid}`);
      const parsed = raw ? (JSON.parse(raw) as string[]) : null;
      return Array.isArray(parsed) ? parsed : ['reg-ke'];
    } catch {
      return ['reg-ke'];
    }
  });
  const [checkedUnescoIds, setCheckedUnescoIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`vg_unesco_checked_v1_${currentUserUid}`);
      const parsed = raw ? (JSON.parse(raw) as string[]) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [copiedPassportSummary, setCopiedPassportSummary] = useState(false);
  const photoInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const toggleScratchRegion = (regionId: string) => {
    setScratchedRegionIds((prev) => {
      const next = prev.includes(regionId)
        ? prev.filter((id) => id !== regionId)
        : [...prev, regionId];
      try {
        localStorage.setItem(`vg_scratch_regions_v1_${currentUserUid}`, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const toggleUnescoSite = (siteId: string) => {
    setCheckedUnescoIds((prev) => {
      const next = prev.includes(siteId)
        ? prev.filter((id) => id !== siteId)
        : [...prev, siteId];
      try {
        localStorage.setItem(`vg_unesco_checked_v1_${currentUserUid}`, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const copyShareableStats = () => {
    const pct = Math.round((scratchedRegionIds.length / WORLD_SCRATCH_REGIONS.length) * 100);
    const summary = `NaviaGlobal Digital Passport: ${scratchedRegionIds.length}/${WORLD_SCRATCH_REGIONS.length} regions unlocked (${pct}% world progress) · ${passportStamps.length} stamps · ${checkedUnescoIds.length}/${UNESCO_WORLD_HERITAGE_CATALOG.length} UNESCO sites · ${totalXp} Quest XP`;
    navigator.clipboard?.writeText(summary).catch(() => {});
    setCopiedPassportSummary(true);
    setTimeout(() => setCopiedPassportSummary(false), 2000);
  };

  const earnedByCatalogId = useMemo(() => {
    const map: Record<string, PassportStampRecord> = {};
    for (const st of passportStamps) {
      map[st.catalogId] = st;
    }
    return map;
  }, [passportStamps]);

  const progressByQuestId = useMemo(() => {
    const map: Record<string, QuestProgressRecord> = {};
    for (const q of questProgress) {
      map[q.questId] = q;
    }
    return map;
  }, [questProgress]);

  const visibleStamps = useMemo(
    () =>
      scope === 'city'
        ? PASSPORT_STAMPS_CATALOG.filter((s) => s.cityId === selectedCityId)
        : PASSPORT_STAMPS_CATALOG,
    [scope, selectedCityId]
  );

  const visibleQuests = useMemo(
    () =>
      scope === 'city'
        ? SCAVENGER_HUNT_CHALLENGES.filter((q) => q.cityId === selectedCityId)
        : SCAVENGER_HUNT_CHALLENGES,
    [scope, selectedCityId]
  );

  const totalXp = useMemo(
    () =>
      questProgress
        .filter((q) => q.completed)
        .reduce((sum, q) => sum + (q.pointsEarned || 0), 0),
    [questProgress]
  );

  const cityEarnedCount = useMemo(
    () =>
      PASSPORT_STAMPS_CATALOG.filter(
        (c) => c.cityId === selectedCityId && Boolean(earnedByCatalogId[c.id])
      ).length,
    [selectedCityId, earnedByCatalogId]
  );

  const cityTotalCount = useMemo(
    () => PASSPORT_STAMPS_CATALOG.filter((c) => c.cityId === selectedCityId).length,
    [selectedCityId]
  );

  const unlockedDiscounts = useMemo(
    () =>
      passportStamps.filter(
        (s) => typeof s.discountCode === 'string' && s.discountCode.trim().length > 0
      ),
    [passportStamps]
  );

  const handleCheckInStamp = async (item: PassportCatalogItem) => {
    if (earnedByCatalogId[item.id] || busyId) return;
    setBusyId(item.id);
    setGpsNotice(null);

    const completeCheckIn = async (distanceNote?: string) => {
      try {
        await onEarnStamp({
          cityId: item.cityId,
          catalogId: item.id,
          stampType: item.stampType,
          title: item.title,
          badgeName: item.badgeName,
          discountCode: item.discountCode,
        });
        setGpsNotice(
          distanceNote
            ? `Stamped "${item.badgeName}" (${distanceNote}).`
            : `Stamped "${item.badgeName}" into your Digital Passport!`
        );
      } finally {
        setBusyId(null);
      }
    };

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const km = haversineDistanceKm(
            { lat: pos.coords.latitude, lng: pos.coords.longitude },
            item.coordinates
          );
          void completeCheckIn(
            km < 2 ? `${(km * 1000).toFixed(0)}m verified` : 'Remote explorer pass'
          );
        },
        () => {
          void completeCheckIn();
        },
        { timeout: 2500 }
      );
    } else {
      await completeCheckIn();
    }
  };

  const maybeAwardCityQuestStamp = async (cityId: string) => {
    const stampCatalogId = `stp_qst_${cityId}`;
    if (earnedByCatalogId[stampCatalogId]) return;
    const cityObj = GLOBAL_CITIES.find((c) => c.id === cityId) || activeCity;
    await onEarnStamp({
      cityId,
      catalogId: stampCatalogId,
      stampType: 'quest',
      title: `${cityObj.city} Quest Solver Stamp`,
      badgeName: `${cityObj.city} Lore Master`,
    });
  };

  const handleSubmitRiddle = async (quest: ScavengerQuestItem) => {
    const raw = (riddleInputs[quest.id] || '').trim();
    if (!raw) {
      setRiddleFeedback((prev) => ({
        ...prev,
        [quest.id]: 'Enter your answer above to verify.',
      }));
      return;
    }
    const lower = raw.toLowerCase();
    const keywords = quest.acceptedKeywords || [];
    const matched = keywords.some((kw) => lower.includes(kw.toLowerCase()));
    if (!matched) {
      setRiddleFeedback((prev) => ({
        ...prev,
        [quest.id]: 'Not quite right — try revealing the hint below!',
      }));
      return;
    }

    setBusyId(quest.id);
    try {
      await onSaveQuestProgress({
        cityId: quest.cityId,
        questId: quest.id,
        questType: 'riddle',
        title: quest.title,
        completed: true,
        answerGiven: raw.slice(0, 140),
        pointsEarned: quest.points,
      });
      await maybeAwardCityQuestStamp(quest.cityId);
      setRiddleFeedback((prev) => ({
        ...prev,
        [quest.id]: `Correct! +${quest.points} XP earned.`,
      }));
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitTrivia = async (quest: ScavengerQuestItem, optionIdx: number) => {
    setTriviaSelected((prev) => ({ ...prev, [quest.id]: optionIdx }));
    if (optionIdx !== quest.correctOptionIndex) {
      setTriviaFeedback((prev) => ({
        ...prev,
        [quest.id]: 'Close! Try another historical option.',
      }));
      return;
    }
    setBusyId(quest.id);
    try {
      const optionText = quest.options?.[optionIdx] || 'Correct answer';
      await onSaveQuestProgress({
        cityId: quest.cityId,
        questId: quest.id,
        questType: 'trivia',
        title: quest.title,
        completed: true,
        answerGiven: optionText.slice(0, 140),
        pointsEarned: quest.points,
      });
      await maybeAwardCityQuestStamp(quest.cityId);
      setTriviaFeedback((prev) => ({
        ...prev,
        [quest.id]: `Spot on! +${quest.points} XP unlocked.`,
      }));
    } finally {
      setBusyId(null);
    }
  };

  const handlePhotoChallengeUpload = async (
    quest: ScavengerQuestItem,
    file: File | null
  ) => {
    if (!file) return;
    setBusyId(quest.id);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const maxW = 480;
        const scale = Math.min(1, maxW / Math.max(1, img.width));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
          writeLocalQuestPhoto(currentUserUid, quest.id, dataUrl);
          setLocalPhotos(readLocalQuestPhotos(currentUserUid));
        }
        try {
          await onSaveQuestProgress({
            cityId: quest.cityId,
            questId: quest.id,
            questType: 'photo',
            title: quest.title,
            completed: true,
            photoNote: (photoCaptions[quest.id] || `Captured at ${quest.title}`).slice(0, 220),
            pointsEarned: quest.points,
          });
          await maybeAwardCityQuestStamp(quest.cityId);
        } finally {
          setBusyId(null);
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      } else {
        setBusyId(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1600);
    } catch {
      // Clipboard fallback
    }
  };

  return (
    <div className="space-y-6">
      {/* Passport Summary Header */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-xl font-bold text-neutral-950 dark:text-white flex items-center gap-2">
              <Stamp className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <span>Digital Travel Passport, Badges &amp; Quests</span>
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-2xl">
              Check into landmarks, try regional dishes, and complete themed walking trails to collect passport stamps &amp; partner discounts—plus solve riddles, trivia, and photo quests.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 self-start lg:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setScope('city')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                scope === 'city'
                  ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {activeCity.city} Only
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                scope === 'all'
                  ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              World Passport ({GLOBAL_CITIES.length} Cities)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-neutral-100 dark:border-orange-500/15">
          <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              {activeCity.city} Stamps
            </div>
            <div className="font-mono text-xl font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
              {cityEarnedCount}/{cityTotalCount}
            </div>
          </div>
          <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              Total World Stamps
            </div>
            <div className="font-mono text-xl font-bold text-orange-600 dark:text-orange-400 tabular-nums mt-0.5">
              {passportStamps.length}
            </div>
          </div>
          <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              Scavenger Quest XP
            </div>
            <div className="font-mono text-xl font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
              {totalXp} XP
            </div>
          </div>
          <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">
              Unlocked Perks
            </div>
            <div className="font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {unlockedDiscounts.length}
            </div>
          </div>
        </div>

        {gpsNotice && (
          <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{gpsNotice}</span>
          </div>
        )}
      </section>

      {/* Global Scratch Map & UNESCO Heritage Tracker */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-orange-600 dark:text-orange-400">
                Global Scratch Map &amp; UNESCO Heritage Tracker
              </span>
              <OfflineBadge label="Available Offline" compact />
            </div>
            <h4 className="font-display text-base font-bold text-neutral-950 dark:text-white mt-0.5">
              Tap Any Country Pin to Scratch &amp; Log World Progress
            </h4>
          </div>
          <button
            type="button"
            onClick={copyShareableStats}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedPassportSummary ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedPassportSummary ? 'Stats Copied!' : 'Share Passport Stats'}</span>
          </button>
        </div>

        {/* Interactive Equirectangular World Scratch Projection */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-950 p-3 relative overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-neutral-300 mb-2">
            <span>
              SCRATCHED REGIONS: <strong className="text-orange-400">{scratchedRegionIds.length}/{WORLD_SCRATCH_REGIONS.length}</strong> ({Math.round((scratchedRegionIds.length / WORLD_SCRATCH_REGIONS.length) * 100)}%)
            </span>
            <span>
              UNESCO SITES LOGGED: <strong className="text-emerald-400">{checkedUnescoIds.length}/{UNESCO_WORLD_HERITAGE_CATALOG.length}</strong>
            </span>
          </div>

          <svg viewBox="0 0 720 320" className="w-full h-auto rounded-lg bg-neutral-900 border border-white/10">
            {/* Subtle Latitude/Longitude Graticule */}
            {[64, 128, 160, 192, 256].map((y) => (
              <line key={`lat-${y}`} x1="0" y1={y} x2="720" y2={y} stroke="#ffffff" strokeOpacity="0.06" strokeDasharray="3 4" />
            ))}
            {[120, 240, 360, 480, 600].map((x) => (
              <line key={`lng-${x}`} x1={x} y1="0" x2={x} y2="320" stroke="#ffffff" strokeOpacity="0.06" strokeDasharray="3 4" />
            ))}
            {/* Stylized Continental Landmass Silhouettes */}
            <path d="M55,55 L205,48 L225,115 L175,155 L110,145 L75,105 Z" fill="#1f2937" />
            <path d="M165,165 L235,175 L255,245 L205,300 L170,260 Z" fill="#1f2937" />
            <path d="M310,48 L430,45 L425,112 L320,115 Z" fill="#1f2937" />
            <path d="M325,125 L435,130 L450,215 L395,280 L340,245 L315,175 Z" fill="#1f2937" />
            <path d="M435,55 L645,55 L665,155 L575,190 L470,155 L438,110 Z" fill="#1f2937" />
            <path d="M565,205 L660,210 L670,275 L575,275 Z" fill="#1f2937" />

            {WORLD_SCRATCH_REGIONS.map((reg) => {
              const x = ((reg.lng + 180) / 360) * 720;
              const y = ((90 - reg.lat) / 180) * 320;
              const scratched = scratchedRegionIds.includes(reg.id);
              return (
                <g
                  key={reg.id}
                  onClick={() => toggleScratchRegion(reg.id)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={scratched ? 12 : 9}
                    fill={scratched ? '#ea580c' : '#3f3f46'}
                    fillOpacity={scratched ? 0.3 : 0.4}
                  />
                  <circle
                    cx={x}
                    cy={y}
                    r={5.5}
                    fill={scratched ? '#f97316' : '#71717a'}
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                  <text
                    x={x}
                    y={y - 10}
                    textAnchor="middle"
                    fill={scratched ? '#fdba74' : '#a1a1aa'}
                    fontSize="9"
                    fontWeight="bold"
                  >
                    {reg.isoCode}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {WORLD_SCRATCH_REGIONS.map((reg) => {
              const scratched = scratchedRegionIds.includes(reg.id);
              return (
                <button
                  key={reg.id}
                  type="button"
                  onClick={() => toggleScratchRegion(reg.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
                    scratched
                      ? 'border-orange-500 bg-orange-600 text-white'
                      : 'border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-orange-400'
                  }`}
                >
                  {scratched ? '✓ ' : ''}{reg.country}
                </button>
              );
            })}
          </div>
        </div>

        {/* UNESCO World Heritage Check-Ins */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
            UNESCO World Heritage &amp; Landmark Check-Ins
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {UNESCO_WORLD_HERITAGE_CATALOG.map((site) => {
              const visited = checkedUnescoIds.includes(site.id);
              return (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => toggleUnescoSite(site.id)}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    visited
                      ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                      : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black/60 hover:border-orange-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span className="text-orange-600 dark:text-orange-400 font-bold">
                      UNESCO {site.inscribedYear}
                    </span>
                    <span className={visited ? 'text-emerald-600 font-bold' : 'text-neutral-400'}>
                      {visited ? 'VISITED' : 'TAP TO LOG'}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-neutral-950 dark:text-white mt-1">
                    {site.name}
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {site.country} · {site.region}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Digital Passport Stamp Book */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-orange-600 dark:text-orange-400" />
            <h4 className="font-display text-base font-bold text-neutral-950 dark:text-white">
              Collectible Passport Stamps &amp; Partner Rewards
            </h4>
          </div>
          <span className="text-xs text-neutral-500 dark:text-neutral-400">
            Landmarks · Local Dishes · Walking Trails
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleStamps.map((item) => {
            const earned = earnedByCatalogId[item.id];
            const cityLabel =
              GLOBAL_CITIES.find((c) => c.id === item.cityId)?.city || item.cityId;
            return (
              <article
                key={item.id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                  earned
                    ? 'border-emerald-400/70 dark:border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-medium text-orange-600 dark:text-orange-400">
                        {STAMP_TYPE_LABEL[item.stampType]} · {cityLabel}
                      </div>
                      <h5 className="font-display text-sm font-bold text-neutral-950 dark:text-white mt-0.5">
                        {item.title}
                      </h5>
                    </div>
                    <div
                      className={`w-10 h-10 rounded-full border-2 border-dashed flex items-center justify-center shrink-0 font-mono text-[10px] font-bold ${
                        earned
                          ? 'border-emerald-600 text-emerald-700 dark:text-emerald-300 rotate-[-6deg]'
                          : 'border-neutral-300 dark:border-neutral-700 text-neutral-400'
                      }`}
                    >
                      {earned ? 'INKED' : 'OPEN'}
                    </div>
                  </div>

                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {item.description}
                  </p>

                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-orange-500 shrink-0" />
                    <span>{item.neighborhood}</span>
                  </div>

                  {item.discountCode && (
                    <div className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="text-[10px] text-neutral-500 dark:text-neutral-400 flex items-center gap-1">
                          <TicketPercent className="w-3 h-3 text-orange-500" />
                          <span>{item.discountReward}</span>
                        </div>
                        <div className="font-mono font-bold text-neutral-950 dark:text-orange-300 mt-0.5">
                          {earned ? item.discountCode : 'Stamp to reveal code'}
                        </div>
                      </div>
                      {earned && (
                        <button
                          type="button"
                          onClick={() => void handleCopyCode(item.discountCode!)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-neutral-200 dark:border-orange-500/25 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 cursor-pointer shrink-0"
                        >
                          {copiedCode === item.discountCode ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedCode === item.discountCode ? 'Copied' : 'Copy'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-200/70 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => onDirectionsTo(item.title, item.coordinates)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                  >
                    <Compass className="w-3.5 h-3.5 text-orange-500" />
                    <span>Navigate</span>
                  </button>

                  {earned ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{earned.badgeName}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleCheckInStamp(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <Stamp className="w-3.5 h-3.5" />
                      <span>{busyId === item.id ? 'Checking In...' : 'Check In & Stamp'}</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Interactive Scavenger Hunts, Photo Challenges & Trivia */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-orange-600 dark:text-orange-400" />
            <h4 className="font-display text-base font-bold text-neutral-950 dark:text-white">
              Scavenger Hunts, Photo Challenges &amp; Historical Trivia
            </h4>
          </div>
          <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
            Solve city quests to earn the Lore Master stamp
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {visibleQuests.map((quest) => {
            const record = progressByQuestId[quest.id];
            const isCompleted = Boolean(record?.completed);
            const attachedPhoto = localPhotos[quest.id];
            const cityLabel =
              GLOBAL_CITIES.find((c) => c.id === quest.cityId)?.city || quest.cityId;

            return (
              <article
                key={quest.id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  isCompleted
                    ? 'border-emerald-400/70 dark:border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-medium text-orange-600 dark:text-orange-400">
                        {quest.questType === 'riddle'
                          ? 'Location Riddle'
                          : quest.questType === 'photo'
                            ? 'Photo Challenge'
                            : 'Historical Trivia'}{' '}
                        · {cityLabel}
                      </div>
                      <h5 className="font-display text-sm font-bold text-neutral-950 dark:text-white mt-0.5">
                        {quest.title}
                      </h5>
                    </div>
                    <span className="font-mono text-xs font-bold text-orange-600 dark:text-orange-400 tabular-nums shrink-0">
                      +{quest.points} XP
                    </span>
                  </div>

                  <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                    {quest.prompt}
                  </p>

                  {/* Riddle Interaction */}
                  {quest.questType === 'riddle' && !isCompleted && (
                    <div className="space-y-2">
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={riddleInputs[quest.id] || ''}
                          onChange={(e) =>
                            setRiddleInputs((prev) => ({
                              ...prev,
                              [quest.id]: e.target.value,
                            }))
                          }
                          placeholder="Type landmark name..."
                          className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={busyId === quest.id}
                          onClick={() => void handleSubmitRiddle(quest)}
                          className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Verify
                        </button>
                      </div>
                      {riddleFeedback[quest.id] && (
                        <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          {riddleFeedback[quest.id]}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Trivia MCQ Interaction */}
                  {quest.questType === 'trivia' && quest.options && !isCompleted && (
                    <div className="space-y-1.5">
                      {quest.options.map((opt, idx) => {
                        const isPicked = triviaSelected[quest.id] === idx;
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={busyId === quest.id}
                            onClick={() => void handleSubmitTrivia(quest, idx)}
                            className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                              isPicked
                                ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/35 text-neutral-950 dark:text-white'
                                : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-neutral-800 dark:text-neutral-200 hover:border-orange-400'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                      {triviaFeedback[quest.id] && (
                        <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          {triviaFeedback[quest.id]}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Photo Challenge Interaction */}
                  {quest.questType === 'photo' && (
                    <div className="space-y-2">
                      {attachedPhoto && (
                        <img
                          src={attachedPhoto}
                          alt={quest.title}
                          className="w-full h-32 object-cover rounded-lg border border-neutral-200 dark:border-neutral-800"
                        />
                      )}
                      {!isCompleted && (
                        <>
                          <input
                            type="text"
                            maxLength={180}
                            value={photoCaptions[quest.id] || ''}
                            onChange={(e) =>
                              setPhotoCaptions((prev) => ({
                                ...prev,
                                [quest.id]: e.target.value,
                              }))
                            }
                            placeholder="Optional photo note (location or memory)..."
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                          />
                          <input
                            ref={(el) => {
                              photoInputRefs.current[quest.id] = el;
                            }}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              void handlePhotoChallengeUpload(
                                quest,
                                e.target.files?.[0] || null
                              )
                            }
                          />
                          <button
                            type="button"
                            disabled={busyId === quest.id}
                            onClick={() => photoInputRefs.current[quest.id]?.click()}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>
                              {busyId === quest.id
                                ? 'Saving Challenge...'
                                : 'Upload Challenge Photo'}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {/* Completed Reward Fact */}
                  {isCompleted && (
                    <div className="p-2.5 rounded-lg bg-emerald-100/70 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-500/35 text-xs space-y-1">
                      <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Quest Solved (+{record?.pointsEarned ?? quest.points} XP)</span>
                      </div>
                      <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed">
                        {quest.funFact}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-200/70 dark:border-neutral-800 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setRevealedHints((prev) => ({
                        ...prev,
                        [quest.id]: !prev[quest.id],
                      }))
                    }
                    className="inline-flex items-center gap-1 text-neutral-600 dark:text-neutral-400 hover:text-orange-600 cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>{revealedHints[quest.id] ? quest.hint : 'Show Hint'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDirectionsTo(quest.title, quest.coordinates)}
                    className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400 font-medium hover:underline cursor-pointer shrink-0"
                  >
                    <MapPin className="w-3 h-3" />
                    <span>Map Pin</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
