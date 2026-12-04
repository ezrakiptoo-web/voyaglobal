import { useEffect, useMemo, useRef, useState } from 'react';
import { generateSecureId } from '../utils/securityValidation';
import {
  AlertTriangle,
  Briefcase,
  CheckSquare,
  CloudSun,
  Compass,
  CopyPlus,
  FileCheck2,
  HeartPulse,
  Laptop,
  ListChecks,
  Loader2,
  Luggage,
  Mountain,
  Palmtree,
  PlaneTakeoff,
  PlugZap,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import { CITY_POWER_PROFILES } from '../data/discoveryPassportData';
import type {
  ChecklistCategory,
  DestinationWeatherForecastData,
  TripChecklistItem,
  TripChecklistRecord,
} from '../types';

export const TRIP_CHECKLISTS_CACHE_PREFIX = 'vg_trip_checklists_v1_';

export function readOfflineTripChecklists(userId: string): TripChecklistRecord[] {
  if (typeof window === 'undefined' || !userId) return [];
  try {
    const raw = localStorage.getItem(`${TRIP_CHECKLISTS_CACHE_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TripChecklistRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeOfflineTripChecklists(
  userId: string,
  lists: TripChecklistRecord[]
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.setItem(
      `${TRIP_CHECKLISTS_CACHE_PREFIX}${userId}`,
      JSON.stringify(lists)
    );
  } catch {
    // Ignore storage quota errors
  }
}

const CATEGORY_META: Record<
  ChecklistCategory,
  { label: string; shortLabel: string }
> = {
  packing: { label: 'Packing & Gear', shortLabel: 'Packing' },
  pre_flight: { label: 'Pre-Flight & Transit', shortLabel: 'Pre-Flight' },
  documents: { label: 'Docs & Border Prep', shortLabel: 'Documents' },
  health_safety: { label: 'Health & Safety', shortLabel: 'Health & Safety' },
  custom: { label: 'Custom Checklist', shortLabel: 'Custom' },
};

const STARTER_CHECKLIST_TEMPLATES: Array<{
  key: string;
  title: string;
  category: ChecklistCategory;
  notes: string;
  items: string[];
}> = [
  {
    key: 'border_prep',
    title: 'Airport & Border Control Readiness',
    category: 'documents',
    notes: 'Reusable checklist before every international departure.',
    items: [
      'Passport valid 6+ months beyond return date',
      'Boarding pass & hotel address saved in Doc Vault',
      'Travel insurance policy & 24/7 assistance number saved',
      'Visa / eTA entry approval downloaded offline',
      'Local SIM / eSIM plan activated & offline city map downloaded',
    ],
  },
  {
    key: 'carryon_essentials',
    title: 'Carry-On Tech & Flight Comfort',
    category: 'packing',
    notes: 'Core cabin bag kit for long-haul and regional flights.',
    items: [
      'Universal power adapter & 20,000mAh power bank',
      'Noise-cancelling headphones & charging cables',
      'Refillable water bottle (empty before security)',
      'Prescription medication in original labeled bottles',
      ' Pen for paper customs & arrival cards',
    ],
  },
  {
    key: 'health_safety',
    title: 'Health, Pharmacy & Urban Safety Kit',
    category: 'health_safety',
    notes: 'Compact wellness and backup kit for city or safari transit.',
    items: [
      'Electrolyte packets & digestive relief tablets',
      'Adhesive bandages, antiseptic wipes & blister plasters',
      'Digital photo of passport ID kept separate from bag',
      'Small backup cash stash in local currency',
      'Emergency local contacts pinned in Offline Vault',
    ],
  },
];

function renderCategoryIcon(category: ChecklistCategory) {
  switch (category) {
    case 'packing':
      return <Luggage className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
    case 'pre_flight':
      return <PlaneTakeoff className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
    case 'documents':
      return <FileCheck2 className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
    case 'health_safety':
      return <HeartPulse className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
    case 'custom':
    default:
      return <ListChecks className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
  }
}

function makeItemId(): string {
  return generateSecureId('ci');
}

const TRIP_PURPOSES = [
  { id: 'beach', label: 'Beach & Coastal', icon: Palmtree },
  { id: 'mountain', label: 'Mountain & Alpine', icon: Mountain },
  { id: 'business', label: 'Business & Dining', icon: Briefcase },
  { id: 'city_cultural', label: 'City & Cultural', icon: Compass },
  { id: 'safari_outdoor', label: 'Safari & Outdoor', icon: CloudSun },
  { id: 'remote_work', label: 'Remote Work', icon: Laptop },
] as const;

type TripPurposeId = (typeof TRIP_PURPOSES)[number]['id'];

type ChecklistPriority = 'must_have' | 'optional';

function parseChecklistPriority(label: string): {
  priority: ChecklistPriority | null;
  cleanLabel: string;
} {
  if (/^\[Must-Have\]\s*/i.test(label)) {
    return {
      priority: 'must_have',
      cleanLabel: label.replace(/^\[Must-Have\]\s*/i, '').trim(),
    };
  }
  if (/^\[Optional\]\s*/i.test(label)) {
    return {
      priority: 'optional',
      cleanLabel: label.replace(/^\[Optional\]\s*/i, '').trim(),
    };
  }
  return { priority: null, cleanLabel: label };
}

function formatPriorityLabel(priority: ChecklistPriority, rawLabel: string): string {
  const { cleanLabel } = parseChecklistPriority(rawLabel);
  const tag = priority === 'must_have' ? '[Must-Have]' : '[Optional]';
  return `${tag} ${cleanLabel}`.slice(0, 160);
}

interface LiveClimateSnapshot {
  cityId: string;
  tempC: number | null;
  precipMm: number;
  maxRainProb: number;
  conditionLabel: string;
  dailyForecast: DestinationWeatherForecastData['daily'];
}

interface AiChecklistSuggestion {
  title: string;
  climateOverview: string;
  notes: string;
  mustHaveItems: string[];
  optionalItems: string[];
  items: string[];
  durationDays: number;
  purpose: TripPurposeId;
  city: string;
}

interface TripChecklistsPanelProps {
  checklists: TripChecklistRecord[];
  activeCityName: string;
  selectedCityId?: string;
  isOnline: boolean;
  onSaveChecklist: (payload: {
    id?: string;
    title: string;
    category: ChecklistCategory;
    city: string;
    isReusable: boolean;
    items: TripChecklistItem[];
    timesReused?: number;
    notes?: string;
  }) => Promise<void>;
  onDeleteChecklist: (checklistId: string) => Promise<void>;
}

export function TripChecklistsPanel({
  checklists,
  activeCityName,
  selectedCityId,
  isOnline,
  onSaveChecklist,
  onDeleteChecklist,
}: TripChecklistsPanelProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'reusable' | ChecklistCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ChecklistCategory>('packing');
  const [city, setCity] = useState(activeCityName);
  const [isReusable, setIsReusable] = useState(true);
  const [notes, setNotes] = useState('');
  const [draftItems, setDraftItems] = useState<TripChecklistItem[]>([]);
  const [newItemText, setNewItemText] = useState('');
  const [quickAddByList, setQuickAddByList] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [tripPurpose, setTripPurpose] = useState<TripPurposeId>('beach');
  const [tripDays, setTripDays] = useState<number>(5);
  const [generatingSmart, setGeneratingSmart] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<
    'auto_forecast' | 'dry_summer' | 'rainy_monsoon' | 'cool_winter'
  >('auto_forecast');
  const [liveClimate, setLiveClimate] = useState<LiveClimateSnapshot | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<AiChecklistSuggestion | null>(null);
  const [aiSelectedItems, setAiSelectedItems] = useState<string[]>([]);
  const [aiError, setAiError] = useState<string | null>(null);
  const [savingAiChecklist, setSavingAiChecklist] = useState(false);
  const aiCacheRef = useRef<Map<string, AiChecklistSuggestion>>(new Map());
  const [refreshTick, setRefreshTick] = useState(0);

  const resolvedCity = useMemo(() => {
    if (selectedCityId) {
      const byId = GLOBAL_CITIES.find((c) => c.id === selectedCityId);
      if (byId) return byId;
    }
    const byName = GLOBAL_CITIES.find(
      (c) => c.city.toLowerCase() === activeCityName.trim().toLowerCase()
    );
    return byName || GLOBAL_CITIES[0];
  }, [selectedCityId, activeCityName]);

  const powerProfile =
    CITY_POWER_PROFILES[resolvedCity.id] || CITY_POWER_PROFILES['nairobi'];

  const reusableCount = useMemo(
    () => checklists.filter((c) => c.isReusable).length,
    [checklists]
  );

  const filteredChecklists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return checklists.filter((list) => {
      if (filterMode === 'reusable' && !list.isReusable) return false;
      if (
        filterMode !== 'all' &&
        filterMode !== 'reusable' &&
        list.category !== filterMode
      ) {
        return false;
      }
      if (!q) return true;
      return (
        list.title.toLowerCase().includes(q) ||
        list.city.toLowerCase().includes(q) ||
        (list.notes || '').toLowerCase().includes(q) ||
        list.items.some((it) => it.label.toLowerCase().includes(q))
      );
    });
  }, [checklists, filterMode, searchQuery]);

  const resetForm = (nextCategory: ChecklistCategory = 'packing', prefillFromAi = false) => {
    setEditingId(undefined);
    setCategory(nextCategory);
    setCity(resolvedCity.city);
    setIsReusable(true);
    setNewItemText('');
    if (prefillFromAi && aiSuggestion && aiSelectedItems.length > 0) {
      setTitle(aiSuggestion.title.slice(0, 140));
      setNotes(aiSuggestion.notes.slice(0, 400));
      setDraftItems(
        aiSelectedItems.slice(0, 50).map((label) => ({
          id: makeItemId(),
          label: label.slice(0, 160),
          checked: false,
        }))
      );
    } else {
      setTitle('');
      setNotes('');
      setDraftItems([]);
    }
  };

  const openEdit = (list: TripChecklistRecord) => {
    setEditingId(list.id);
    setTitle(list.title);
    setCategory(list.category);
    setCity(list.city);
    setIsReusable(list.isReusable);
    setNotes(list.notes || '');
    setDraftItems(list.items.map((it) => ({ ...it })));
    setNewItemText('');
    setShowForm(true);
    setNotice(null);
  };

  const handleAddDraftItems = () => {
    const rawLines = newItemText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawLines.length === 0) return;

    setDraftItems((prev) => {
      const remainingSlots = Math.max(0, 50 - prev.length);
      const additions = rawLines.slice(0, remainingSlots).map((label) => ({
        id: makeItemId(),
        label: label.slice(0, 160),
        checked: false,
      }));
      return [...prev, ...additions];
    });
    setNewItemText('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pendingExtras = newItemText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((label) => ({
        id: makeItemId(),
        label: label.slice(0, 160),
        checked: false,
      }));
    const finalItems = [...draftItems, ...pendingExtras]
      .filter((it) => it.label.trim().length > 0)
      .slice(0, 50);

    if (!title.trim()) {
      setNotice('Enter a checklist title before saving.');
      return;
    }
    if (finalItems.length === 0) {
      setNotice('Add at least one checklist item.');
      return;
    }

    setSubmitting(true);
    setNotice(null);
    try {
      const existing = editingId ? checklists.find((c) => c.id === editingId) : undefined;
      await onSaveChecklist({
        id: editingId,
        title: title.trim(),
        category,
        city: city.trim() || activeCityName,
        isReusable,
        items: finalItems,
        timesReused: existing?.timesReused ?? 0,
        notes: notes.trim() || undefined,
      });
      setShowForm(false);
      resetForm(category);
      setNotice(
        isOnline
          ? 'Trip checklist saved to your account & offline vault.'
          : 'Checklist saved offline — will sync automatically when reconnected.'
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save checklist.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleItem = async (list: TripChecklistRecord, itemId: string) => {
    const updatedItems = list.items.map((it) =>
      it.id === itemId ? { ...it, checked: !it.checked } : it
    );
    await onSaveChecklist({
      id: list.id,
      title: list.title,
      category: list.category,
      city: list.city,
      isReusable: list.isReusable,
      items: updatedItems,
      timesReused: list.timesReused,
      notes: list.notes,
    });
  };

  const handleResetChecklist = async (list: TripChecklistRecord) => {
    const resetItems = list.items.map((it) => ({ ...it, checked: false }));
    await onSaveChecklist({
      id: list.id,
      title: list.title,
      category: list.category,
      city: list.city,
      isReusable: list.isReusable,
      items: resetItems,
      timesReused: list.timesReused + 1,
      notes: list.notes,
    });
    setNotice(`"${list.title}" reset and ready for your next trip.`);
  };

  const handleDuplicateForTrip = async (list: TripChecklistRecord) => {
    const freshItems = list.items.map((it) => ({
      id: makeItemId(),
      label: it.label,
      checked: false,
    }));
    await onSaveChecklist({
      title: `${list.title} (${activeCityName})`.slice(0, 140),
      category: list.category,
      city: activeCityName,
      isReusable: false,
      items: freshItems,
      timesReused: 0,
      notes: list.notes,
    });
    setNotice(`Created an active "${activeCityName}" copy from "${list.title}".`);
  };

  const handleApplyStarter = async (
    tpl: (typeof STARTER_CHECKLIST_TEMPLATES)[number]
  ) => {
    await onSaveChecklist({
      title: tpl.title,
      category: tpl.category,
      city: activeCityName,
      isReusable: true,
      items: tpl.items.map((label) => ({
        id: makeItemId(),
        label: label.trim().slice(0, 160),
        checked: false,
      })),
      timesReused: 0,
      notes: tpl.notes,
    });
    setNotice(`Added reusable checklist "${tpl.title}".`);
  };

  const handleQuickAddItem = async (
    e: React.FormEvent,
    list: TripChecklistRecord
  ) => {
    e.preventDefault();
    const label = (quickAddByList[list.id] || '').trim();
    if (!label || list.items.length >= 50) return;

    await onSaveChecklist({
      id: list.id,
      title: list.title,
      category: list.category,
      city: list.city,
      isReusable: list.isReusable,
      items: [
        ...list.items,
        { id: makeItemId(), label: label.slice(0, 160), checked: false },
      ],
      timesReused: list.timesReused,
      notes: list.notes,
    });
    setQuickAddByList((prev) => ({ ...prev, [list.id]: '' }));
  };

  const handleRemoveSingleItem = async (
    list: TripChecklistRecord,
    itemId: string
  ) => {
    if (list.items.length <= 1) {
      setNotice('A checklist needs at least 1 item (or delete the checklist itself).');
      return;
    }
    await onSaveChecklist({
      id: list.id,
      title: list.title,
      category: list.category,
      city: list.city,
      isReusable: list.isReusable,
      items: list.items.filter((it) => it.id !== itemId),
      timesReused: list.timesReused,
      notes: list.notes,
    });
  };

  // Fetch live destination weather forecast & alerts when destination changes
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function fetchClimate() {
      if (!isOnline) {
        if (active) {
          setLiveClimate({
            cityId: resolvedCity.id,
            tempC: null,
            precipMm: 0,
            maxRainProb: 0,
            conditionLabel: resolvedCity.bestSeason,
            dailyForecast: [],
          });
        }
        return;
      }
      try {
        const [forecastRes, liveRes] = await Promise.all([
          fetch(`/api/weather/forecast?cityId=${encodeURIComponent(resolvedCity.id)}`, {
            signal: controller.signal,
          }).catch(() => null),
          fetch(`/api/alerts/live?cityId=${encodeURIComponent(resolvedCity.id)}`, {
            signal: controller.signal,
          }).catch(() => null),
        ]);

        const forecastData =
          forecastRes && forecastRes.ok
            ? ((await forecastRes.json()) as DestinationWeatherForecastData)
            : null;
        const liveData =
          liveRes && liveRes.ok
            ? ((await liveRes.json()) as {
                weather?: {
                  tempC?: number;
                  precipMm?: number;
                  conditionLabel?: string;
                  hourlyRainChance?: Array<{ precipProbPct?: number }>;
                };
              })
            : null;

        if (!active) return;

        const dailyForecast = Array.isArray(forecastData?.daily)
          ? forecastData.daily
          : [];
        const tempC =
          typeof forecastData?.current?.tempC === 'number'
            ? forecastData.current.tempC
            : typeof liveData?.weather?.tempC === 'number'
              ? liveData.weather.tempC
              : null;
        const maxRainProbFromDaily = dailyForecast.reduce(
          (mx, d) => Math.max(mx, Number(d.precipProbMaxPct ?? 0)),
          0
        );
        const maxRainProbFromHourly = Array.isArray(liveData?.weather?.hourlyRainChance)
          ? Math.max(
              0,
              ...liveData.weather.hourlyRainChance.map((h) => Number(h.precipProbPct ?? 0))
            )
          : 0;
        const maxRainProb = Math.max(maxRainProbFromDaily, maxRainProbFromHourly);
        const totalPrecipMm = dailyForecast.reduce(
          (sum, d) => sum + Number(d.precipSumMm ?? 0),
          0
        );

        setLiveClimate({
          cityId: resolvedCity.id,
          tempC,
          precipMm:
            dailyForecast.length > 0
              ? Number(totalPrecipMm.toFixed(1))
              : typeof liveData?.weather?.precipMm === 'number'
                ? liveData.weather.precipMm
                : 0,
          maxRainProb,
          conditionLabel:
            forecastData?.current?.conditionLabel ||
            liveData?.weather?.conditionLabel ||
            `Best season: ${resolvedCity.bestSeason}`,
          dailyForecast,
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (active) {
          setLiveClimate({
            cityId: resolvedCity.id,
            tempC: null,
            precipMm: 0,
            maxRainProb: 0,
            conditionLabel: resolvedCity.bestSeason,
            dailyForecast: [],
          });
        }
      }
    }

    void fetchClimate();
    return () => {
      active = false;
      controller.abort();
    };
  }, [resolvedCity.id, resolvedCity.bestSeason, isOnline]);

  // Compute exact forecast metrics for the user's selected trip duration
  const durationForecastMetrics = useMemo(() => {
    const windowDays =
      liveClimate?.cityId === resolvedCity.id && liveClimate.dailyForecast.length > 0
        ? liveClimate.dailyForecast.slice(0, Math.max(1, Math.min(7, tripDays)))
        : [];
    if (windowDays.length === 0) {
      return {
        tempMinC: null as number | null,
        tempMaxC: null as number | null,
        rainyDaysCount: null as number | null,
        maxWindKmh: null as number | null,
        maxUvIndex: null as number | null,
        forecastSummary:
          liveClimate?.cityId === resolvedCity.id && liveClimate.tempC !== null
            ? `${tripDays}-day trip · ~${Math.round(liveClimate.tempC)}°C (${liveClimate.conditionLabel})`
            : `${tripDays}-day trip · ${resolvedCity.bestSeason}`,
      };
    }

    const tempMinC = Math.min(...windowDays.map((d) => d.tempMinC));
    const tempMaxC = Math.max(...windowDays.map((d) => d.tempMaxC));
    const rainyDaysCount = windowDays.filter(
      (d) => d.precipProbMaxPct >= 45 || d.precipSumMm >= 2.5
    ).length;
    const maxWindKmh = Math.max(...windowDays.map((d) => d.windMaxKmh));
    const maxUvIndex = Math.max(...windowDays.map((d) => d.uvIndexMax));

    return {
      tempMinC,
      tempMaxC,
      rainyDaysCount,
      maxWindKmh,
      maxUvIndex,
      forecastSummary: `${tripDays}d window: ${Math.round(tempMinC)}°–${Math.round(
        tempMaxC
      )}°C · ${rainyDaysCount} rainy ${rainyDaysCount === 1 ? 'day' : 'days'} · Peak UV ${maxUvIndex.toFixed(1)}`,
    };
  }, [liveClimate, resolvedCity.id, resolvedCity.bestSeason, tripDays]);

  const seasonSummaryLabel = useMemo(() => {
    if (selectedSeason === 'dry_summer') return 'Peak Dry / Hot season';
    if (selectedSeason === 'rainy_monsoon') return 'Rainy / Monsoon season';
    if (selectedSeason === 'cool_winter') return 'Cool / Winter season';
    if (durationForecastMetrics.tempMinC !== null && durationForecastMetrics.tempMaxC !== null) {
      return durationForecastMetrics.forecastSummary;
    }
    if (liveClimate?.cityId === resolvedCity.id && liveClimate.tempC !== null) {
      return `${liveClimate.tempC}°C · ${liveClimate.conditionLabel}`;
    }
    return resolvedCity.bestSeason;
  }, [
    selectedSeason,
    durationForecastMetrics,
    liveClimate,
    resolvedCity.id,
    resolvedCity.bestSeason,
  ]);

  // Automatically populate AI checklist suggestions whenever destination climate, forecast, duration, or trip purpose changes
  useEffect(() => {
    if (!isOnline) {
      setAiError(
        'Offline mode active — reconnect to automatically populate fresh AI climate & purpose checklist suggestions.'
      );
      return;
    }

    const climateKey =
      durationForecastMetrics.tempMaxC !== null
        ? `${Math.round(durationForecastMetrics.tempMinC ?? 0)}-${Math.round(
            durationForecastMetrics.tempMaxC
          )}-r${durationForecastMetrics.rainyDaysCount ?? 0}`
        : liveClimate?.cityId === resolvedCity.id && liveClimate.tempC !== null
          ? `${liveClimate.tempC}`
          : 'base';
    const cacheKey = `${resolvedCity.id}|${tripPurpose}|${selectedSeason}|${tripDays}|${climateKey}`;

    const cached = aiCacheRef.current.get(cacheKey);
    if (cached && refreshTick === 0) {
      setAiSuggestion(cached);
      setAiSelectedItems(cached.items);
      setAiError(null);
      if (showForm && !editingId) {
        setTitle(cached.title.slice(0, 140));
        setNotes(cached.notes.slice(0, 400));
        setCity(resolvedCity.city);
        setDraftItems(
          cached.items.slice(0, 50).map((label) => ({
            id: makeItemId(),
            label: label.slice(0, 160),
            checked: false,
          }))
        );
      }
      return;
    }

    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      if (!active) return;
      setGeneratingSmart(true);
      setAiError(null);
      try {
        const res = await fetch('/api/checklists/ai-suggest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            cityId: resolvedCity.id,
            city: resolvedCity.city,
            country: resolvedCity.country,
            bestSeason: resolvedCity.bestSeason,
            climateSummary: seasonSummaryLabel,
            tempC:
              liveClimate?.cityId === resolvedCity.id ? liveClimate.tempC : null,
            tempMinC: durationForecastMetrics.tempMinC,
            tempMaxC: durationForecastMetrics.tempMaxC,
            rainyDaysCount: durationForecastMetrics.rainyDaysCount,
            maxWindKmh: durationForecastMetrics.maxWindKmh,
            maxUvIndex: durationForecastMetrics.maxUvIndex,
            precipMm:
              liveClimate?.cityId === resolvedCity.id ? liveClimate.precipMm : 0,
            conditionLabel:
              liveClimate?.cityId === resolvedCity.id
                ? liveClimate.conditionLabel
                : undefined,
            forecastSummary: durationForecastMetrics.forecastSummary,
            season: selectedSeason,
            purpose: tripPurpose,
            plugTypes: powerProfile.plugTypes,
            voltage: powerProfile.voltage,
            waterDrinkable: powerProfile.waterDrinkable,
            tripDays,
          }),
        });
        const data = (await res.json()) as Partial<AiChecklistSuggestion> & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            data.error || 'Unable to generate AI checklist suggestions right now.'
          );
        }

        const rawMust = Array.isArray(data.mustHaveItems) ? data.mustHaveItems : [];
        const rawOpt = Array.isArray(data.optionalItems) ? data.optionalItems : [];
        const fallbackRaw = Array.isArray(data.items) ? data.items : [];

        const mustHaveTagged =
          rawMust.length > 0
            ? rawMust.map((x) => formatPriorityLabel('must_have', String(x)))
            : fallbackRaw
                .filter((x) => parseChecklistPriority(String(x)).priority !== 'optional')
                .map((x) => formatPriorityLabel('must_have', String(x)));
        const optionalTagged =
          rawOpt.length > 0
            ? rawOpt.map((x) => formatPriorityLabel('optional', String(x)))
            : fallbackRaw
                .filter((x) => parseChecklistPriority(String(x)).priority === 'optional')
                .map((x) => formatPriorityLabel('optional', String(x)));

        const mergedItems = [...mustHaveTagged, ...optionalTagged];
        if (mergedItems.length === 0) {
          throw new Error('Unable to generate AI checklist suggestions right now.');
        }

        if (!active) return;
        const nextSuggestion: AiChecklistSuggestion = {
          title:
            data.title ||
            `${tripDays}d Pack: ${resolvedCity.city} (${tripPurpose.replace('_', ' ')})`,
          climateOverview: data.climateOverview || seasonSummaryLabel,
          notes:
            data.notes ||
            `${powerProfile.adapterTip} ${powerProfile.waterNote}`.slice(0, 380),
          mustHaveItems: mustHaveTagged,
          optionalItems: optionalTagged,
          items: mergedItems,
          durationDays: tripDays,
          purpose: tripPurpose,
          city: resolvedCity.city,
        };
        aiCacheRef.current.set(cacheKey, nextSuggestion);
        setAiSuggestion(nextSuggestion);
        setAiSelectedItems(nextSuggestion.items);
        setAiError(null);

        // If the user currently has the new checklist builder open, auto-populate draft items
        if (showForm && !editingId) {
          setTitle(nextSuggestion.title.slice(0, 140));
          setNotes(nextSuggestion.notes.slice(0, 400));
          setCity(resolvedCity.city);
          setDraftItems(
            nextSuggestion.items.slice(0, 50).map((label) => ({
              id: makeItemId(),
              label: label.slice(0, 160),
              checked: false,
            }))
          );
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!active) return;
        setAiError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch AI packing suggestions.'
        );
      } finally {
        if (active) setGeneratingSmart(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    resolvedCity.id,
    resolvedCity.city,
    resolvedCity.country,
    resolvedCity.bestSeason,
    tripPurpose,
    selectedSeason,
    tripDays,
    liveClimate?.cityId,
    liveClimate?.tempC,
    liveClimate?.precipMm,
    liveClimate?.conditionLabel,
    durationForecastMetrics.tempMinC,
    durationForecastMetrics.tempMaxC,
    durationForecastMetrics.rainyDaysCount,
    durationForecastMetrics.maxWindKmh,
    durationForecastMetrics.maxUvIndex,
    durationForecastMetrics.forecastSummary,
    seasonSummaryLabel,
    powerProfile.plugTypes,
    powerProfile.voltage,
    powerProfile.waterDrinkable,
    powerProfile.adapterTip,
    powerProfile.waterNote,
    isOnline,
    refreshTick,
    showForm,
    editingId,
  ]);

  const handleToggleAiPreviewItem = (label: string) => {
    setAiSelectedItems((prev) =>
      prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label]
    );
  };

  const handleSaveAiChecklistToVault = async () => {
    if (!aiSuggestion || aiSelectedItems.length === 0) return;
    setSavingAiChecklist(true);
    setNotice(null);
    try {
      await onSaveChecklist({
        title: aiSuggestion.title.slice(0, 140),
        category: 'packing',
        city: resolvedCity.city,
        isReusable: true,
        items: aiSelectedItems.slice(0, 50).map((label) => ({
          id: makeItemId(),
          label: label.slice(0, 160),
          checked: false,
        })),
        timesReused: 0,
        notes: aiSuggestion.notes.slice(0, 380),
      });
      setNotice(
        `Saved ${tripDays}-day ${tripPurpose.replace('_', ' ')} checklist for ${resolvedCity.city} (${aiSelectedItems.length} prioritized items).`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to save AI checklist.');
    } finally {
      setSavingAiChecklist(false);
    }
  };

  const handleLoadAiIntoBuilder = () => {
    resetForm('packing', true);
    setShowForm(true);
    setNotice(
      `Loaded ${aiSelectedItems.length} prioritized AI items for ${resolvedCity.city} (${tripDays}d) into the checklist builder.`
    );
  };

  return (
    <div className="space-y-6">
      {/* Checklists Controls & Create Form */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
              Custom &amp; Reusable Trip Checklists
            </h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-2xl">
              Build packing, border-readiness, and transit checklists you can uncheck and reuse across every journey—or duplicate cleanly for {activeCityName}.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (showForm) {
                setShowForm(false);
              } else {
                resetForm('packing', true);
                setShowForm(true);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 self-start lg:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showForm ? 'Close Builder' : 'New Checklist'}</span>
          </button>
        </div>

        {notice && (
          <div className="p-3 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-xs text-neutral-800 dark:text-neutral-200 flex items-center justify-between gap-2">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-neutral-400 hover:text-neutral-800 dark:hover:text-white cursor-pointer"
              aria-label="Dismiss checklist notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="pt-4 border-t border-neutral-100 dark:border-orange-500/15 space-y-4"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(CATEGORY_META) as ChecklistCategory[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCategory(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    category === key
                      ? 'bg-neutral-950 dark:bg-orange-600 text-white border-neutral-950 dark:border-orange-600'
                      : 'border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
                  }`}
                >
                  {CATEGORY_META[key].label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Checklist Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Carry-On Tech & Border Essentials"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Destination / Scope
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Tokyo or All Trips"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Checklist Reuse Mode
                </label>
                <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isReusable}
                    onChange={(e) => setIsReusable(e.target.checked)}
                    className="accent-orange-600"
                  />
                  <span>Save as reusable template</span>
                </label>
              </div>
            </div>

            {/* Draft Items Builder */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label className="font-medium text-neutral-700 dark:text-neutral-300">
                  Checklist Items ({draftItems.length}/50)
                </label>
                <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Tip: paste multiple lines to add items in bulk
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <textarea
                  rows={2}
                  maxLength={1200}
                  value={newItemText}
                  onChange={(e) => setNewItemText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleAddDraftItems();
                    }
                  }}
                  placeholder="Add an item (e.g. Universal adapter) and press Enter..."
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 resize-none"
                />
                <button
                  type="button"
                  onClick={handleAddDraftItems}
                  disabled={!newItemText.trim() || draftItems.length >= 50}
                  className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/30 bg-neutral-100 dark:bg-neutral-900 text-xs font-semibold text-neutral-900 dark:text-white hover:border-orange-400 disabled:opacity-40 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Add Item(s)
                </button>
              </div>

              {draftItems.length > 0 && (
                <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-orange-500/20 rounded-lg bg-neutral-50/70 dark:bg-black/60 max-h-52 overflow-y-auto">
                  {draftItems.map((it, idx) => (
                    <div
                      key={it.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-neutral-800 dark:text-neutral-200 truncate">
                        <span className="font-mono text-neutral-400 mr-2 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {it.label}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftItems((prev) => prev.filter((x) => x.id !== it.id))
                        }
                        aria-label={`Remove ${it.label}`}
                        className="p-1 text-neutral-400 hover:text-red-500 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Notes (Optional bag weight limit or reminder)
              </label>
              <input
                type="text"
                maxLength={400}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Keep under 7kg cabin weight limit"
                className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {submitting ? 'Saving...' : editingId ? 'Update Checklist' : 'Save Checklist'}
              </button>
            </div>
          </form>
        )}

        {/* Filter Bar + Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-neutral-100 dark:border-orange-500/15">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
            {(
              [
                { id: 'all', label: `All (${checklists.length})` },
                { id: 'reusable', label: `Reusable (${reusableCount})` },
                { id: 'packing', label: 'Packing' },
                { id: 'pre_flight', label: 'Pre-Flight' },
                { id: 'documents', label: 'Docs Prep' },
                { id: 'health_safety', label: 'Health' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterMode === tab.id
                    ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search checklists or items..."
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
            />
          </div>
        </div>
      </section>

      {/* AI Auto-Populated Climate & Trip Purpose Checklist Generator */}
      <section className="p-5 rounded-xl border border-orange-300/80 dark:border-orange-500/30 bg-orange-50/40 dark:bg-orange-950/15 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-orange-700 dark:text-orange-400 inline-flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              <span>AI Climate &amp; Purpose Checklist · {resolvedCity.city}, {resolvedCity.country}</span>
            </div>
            <p className="text-xs text-neutral-700 dark:text-neutral-300">
              Automatically populates tailored checklist items using live destination climate ({seasonSummaryLabel}), local plugs ({powerProfile.plugTypes}), and your trip purpose.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={generatingSmart || !isOnline}
              onClick={() => {
                aiCacheRef.current.clear();
                setRefreshTick((t) => t + 1);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-orange-300 dark:border-orange-500/35 bg-white dark:bg-black text-neutral-900 dark:text-white text-xs font-semibold hover:border-orange-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${generatingSmart ? 'animate-spin' : ''}`} />
              <span>{generatingSmart ? 'Generating...' : 'Regenerate AI List'}</span>
            </button>
            <button
              type="button"
              disabled={savingAiChecklist || generatingSmart || aiSelectedItems.length === 0}
              onClick={() => void handleSaveAiChecklistToVault()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{savingAiChecklist ? 'Saving...' : `Save AI List (${aiSelectedItems.length})`}</span>
            </button>
          </div>
        </div>

        {/* Trip Purpose + Climate Selectors */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mr-1">
              Trip Purpose:
            </span>
            {TRIP_PURPOSES.map((purpose) => {
              const Icon = purpose.icon;
              const active = tripPurpose === purpose.id;
              return (
                <button
                  key={purpose.id}
                  type="button"
                  onClick={() => {
                    setRefreshTick(0);
                    setTripPurpose(purpose.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'border-orange-500 bg-orange-600 text-white'
                      : 'border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-black text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{purpose.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400 mr-1">
                Destination Climate / Season:
              </span>
              {(
                [
                  { id: 'auto_forecast', label: 'Live Forecast Auto' },
                  { id: 'dry_summer', label: 'Peak Dry / Hot' },
                  { id: 'rainy_monsoon', label: 'Rainy / Monsoon' },
                  { id: 'cool_winter', label: 'Cool / Winter' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setRefreshTick(0);
                    setSelectedSeason(s.id);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                    selectedSeason === s.id
                      ? 'border-orange-500 bg-neutral-950 dark:bg-orange-600 text-white'
                      : 'border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-black text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-medium text-neutral-600 dark:text-neutral-400">Trip Length:</span>
              {[3, 5, 7, 14].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => {
                    setRefreshTick(0);
                    setTripDays(days);
                  }}
                  className={`px-2 py-1 rounded-md font-mono font-semibold border cursor-pointer ${
                    tripDays === days
                      ? 'border-orange-500 bg-neutral-950 dark:bg-orange-600 text-white'
                      : 'border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-black text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {days}d
                </button>
              ))}
              <label className="inline-flex items-center gap-1 ml-1 text-neutral-600 dark:text-neutral-400">
                <span>Custom:</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={tripDays}
                  onChange={(e) => {
                    const v = Math.max(1, Math.min(30, Math.round(Number(e.target.value) || 1)));
                    setRefreshTick(0);
                    setTripDays(v);
                  }}
                  aria-label="Custom trip length in days"
                  className="w-12 px-1.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-black text-neutral-950 dark:text-white font-mono text-center"
                />
                <span>days</span>
              </label>
            </div>
          </div>
        </div>

        {/* Live Climate, Plugs & Water Context */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-black space-y-1">
            <div className="font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
              <PlugZap className="w-3.5 h-3.5 text-orange-500" />
              <span>Plugs &amp; {tripDays}-Day Forecast: {powerProfile.plugTypes} · {seasonSummaryLabel}</span>
            </div>
            <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
              {powerProfile.voltage} · {powerProfile.frequencyHz} — {powerProfile.adapterTip}
            </div>
          </div>

          <div className="p-3 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-black space-y-1">
            <div className="font-semibold text-neutral-900 dark:text-white">
              Hydration &amp; Local Water Advisory
            </div>
            <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
              {powerProfile.waterNote}
            </div>
          </div>
        </div>

        {/* AI Populated Suggestion List (Must-Have vs. Optional) */}
        {generatingSmart && (
          <div className="p-4 rounded-xl border border-orange-200 dark:border-orange-500/25 bg-white/90 dark:bg-black/80 flex items-center gap-2.5 text-xs text-neutral-700 dark:text-neutral-200">
            <Loader2 className="w-4 h-4 text-orange-600 animate-spin shrink-0" />
            <span>
              Prioritizing Must-Have vs. Optional gear for {resolvedCity.city} ({tripDays}d · {seasonSummaryLabel} · {tripPurpose.replace('_', ' ')})...
            </span>
          </div>
        )}

        {aiError && !generatingSmart && (
          <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-500/35 bg-amber-50/80 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{aiError}</span>
            </div>
            {isOnline && (
              <button
                type="button"
                onClick={() => setRefreshTick((t) => t + 1)}
                className="px-3 py-1 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
              >
                Retry AI
              </button>
            )}
          </div>
        )}

        {aiSuggestion && !generatingSmart && (
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black/90 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-neutral-950 dark:text-white">
                  {aiSuggestion.title}
                </div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {aiSuggestion.climateOverview} · {aiSuggestion.mustHaveItems.length} Must-Have + {aiSuggestion.optionalItems.length} Optional ({aiSelectedItems.length} selected)
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setAiSelectedItems([...aiSuggestion.mustHaveItems])}
                  className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 hover:border-orange-500 cursor-pointer"
                >
                  Must-Have Only
                </button>
                <button
                  type="button"
                  onClick={() => setAiSelectedItems([...aiSuggestion.items])}
                  className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 hover:border-orange-500 cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={handleLoadAiIntoBuilder}
                  className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                >
                  Customize in Builder →
                </button>
              </div>
            </div>

            {/* Must-Have Essentials Section */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-orange-700 dark:text-orange-400">
                <span>Must-Have · Priority Essentials &amp; Weather-Critical ({aiSuggestion.mustHaveItems.length})</span>
                <span className="font-mono normal-case text-neutral-500 dark:text-neutral-400">
                  Pack first for {tripDays}d
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {aiSuggestion.mustHaveItems.map((itemLabel) => {
                  const included = aiSelectedItems.includes(itemLabel);
                  const { cleanLabel } = parseChecklistPriority(itemLabel);
                  return (
                    <button
                      key={itemLabel}
                      type="button"
                      onClick={() => handleToggleAiPreviewItem(itemLabel)}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left text-xs cursor-pointer transition-colors ${
                        included
                          ? 'border-orange-400/80 dark:border-orange-500/45 bg-orange-50/75 dark:bg-orange-950/30 text-neutral-950 dark:text-neutral-100'
                          : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-400 line-through'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {included ? (
                          <CheckSquare className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                        )}
                        <span className="truncate font-medium">{cleanLabel}</span>
                      </span>
                      <span className="text-[10px] font-semibold text-orange-700 dark:text-orange-400 shrink-0">
                        Must-Have
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Comfort & Upgrades Section */}
            {aiSuggestion.optionalItems.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                  <span>Optional · Comfort &amp; Nice-to-Have ({aiSuggestion.optionalItems.length})</span>
                  <span className="font-normal normal-case">Skip if traveling ultralight</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {aiSuggestion.optionalItems.map((itemLabel) => {
                    const included = aiSelectedItems.includes(itemLabel);
                    const { cleanLabel } = parseChecklistPriority(itemLabel);
                    return (
                      <button
                        key={itemLabel}
                        type="button"
                        onClick={() => handleToggleAiPreviewItem(itemLabel)}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left text-xs cursor-pointer transition-colors ${
                          included
                            ? 'border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100'
                            : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950 text-neutral-400 line-through'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          {included ? (
                            <CheckSquare className="w-3.5 h-3.5 text-neutral-700 dark:text-neutral-300 shrink-0" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                          )}
                          <span className="truncate">{cleanLabel}</span>
                        </span>
                        <span className="text-[10px] font-medium text-neutral-500 dark:text-neutral-400 shrink-0">
                          Optional
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Starter Reusable Templates Strip (Quick Add) */}
      <section className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/80 dark:bg-neutral-950/75 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
            Quick-Add Reusable Starter Templates
          </div>
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
            One click adds a customizable template to your vault
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {STARTER_CHECKLIST_TEMPLATES.map((tpl) => (
            <button
              key={tpl.key}
              type="button"
              onClick={() => void handleApplyStarter(tpl)}
              className="text-left p-3.5 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60 hover:border-orange-500 transition-colors cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                  {tpl.title}
                </span>
                <Plus className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" />
              </div>
              <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
                {CATEGORY_META[tpl.category].shortLabel} · {tpl.items.length} items
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Checklists Grid */}
      {filteredChecklists.length === 0 ? (
        <section className="p-8 rounded-xl border border-dashed border-neutral-300 dark:border-orange-500/30 bg-white/80 dark:bg-neutral-950/80 text-center space-y-3">
          <p className="text-sm font-semibold text-neutral-950 dark:text-white">
            {checklists.length === 0
              ? 'No custom trip checklists saved yet'
              : 'No matching checklists found'}
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
            {checklists.length === 0
              ? 'Create a custom packing or border-control checklist, or load a reusable starter template above—synced across devices and offline.'
              : 'Try clearing your search query or switching category filters.'}
          </p>
          {checklists.length === 0 && (
            <button
              type="button"
              onClick={() => {
                resetForm('packing');
                setShowForm(true);
              }}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
            >
              Create First Checklist
            </button>
          )}
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredChecklists.map((list) => {
            const doneCount = list.items.filter((it) => it.checked).length;
            const totalCount = list.items.length;
            const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

            return (
              <article
                key={list.id}
                className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-orange-50 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-500/25 flex items-center justify-center shrink-0 mt-0.5">
                        {renderCategoryIcon(list.category)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                          {CATEGORY_META[list.category].shortLabel} · {list.city}
                          {list.isReusable ? ' · Reusable template' : ' · Single-trip list'}
                          {list.timesReused > 0 ? ` · Reused ${list.timesReused}x` : ''}
                        </div>
                        <h4 className="font-semibold text-sm text-neutral-950 dark:text-white truncate">
                          {list.title}
                        </h4>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(list)}
                        className="px-2 py-1 rounded-md text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteChecklist(list.id)}
                        aria-label={`Delete ${list.title}`}
                        className="p-1.5 rounded-md text-neutral-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Completion Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
                      <span>
                        {doneCount} of {totalCount} completed
                      </span>
                      <span
                        className={
                          pct === 100
                            ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                            : 'text-orange-600 dark:text-orange-400 font-semibold'
                        }
                      >
                        {pct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-neutral-100 dark:bg-neutral-900 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-200 ${
                          pct === 100 ? 'bg-emerald-500' : 'bg-orange-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {list.notes && (
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      {list.notes}
                    </p>
                  )}

                  {/* Interactive Checklist Items (Prioritized Must-Have First) */}
                  <div className="divide-y divide-neutral-100 dark:divide-neutral-800 border border-neutral-200 dark:border-orange-500/15 rounded-lg bg-neutral-50/70 dark:bg-black/50 max-h-60 overflow-y-auto">
                    {[...list.items]
                      .sort((a, b) => {
                        const pa = parseChecklistPriority(a.label).priority;
                        const pb = parseChecklistPriority(b.label).priority;
                        const rank = (p: ChecklistPriority | null) =>
                          p === 'must_have' ? 0 : p === null ? 1 : 2;
                        return rank(pa) - rank(pb);
                      })
                      .map((item) => {
                        const { priority, cleanLabel } = parseChecklistPriority(item.label);
                        return (
                          <div
                            key={item.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-xs group"
                          >
                            <button
                              type="button"
                              onClick={() => void handleToggleItem(list, item.id)}
                              className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                            >
                              {item.checked ? (
                                <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              ) : (
                                <Square className="w-4 h-4 text-neutral-400 shrink-0" />
                              )}
                              <span
                                className={`truncate ${
                                  item.checked
                                    ? 'line-through text-neutral-400 dark:text-neutral-500'
                                    : priority === 'must_have'
                                      ? 'font-medium text-neutral-950 dark:text-white'
                                      : 'text-neutral-800 dark:text-neutral-200'
                                }`}
                              >
                                {cleanLabel}
                              </span>
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {priority === 'must_have' && (
                                <span className="text-[10px] font-semibold text-orange-600 dark:text-orange-400">
                                  Must-Have
                                </span>
                              )}
                              {priority === 'optional' && (
                                <span className="text-[10px] text-neutral-400 dark:text-neutral-500">
                                  Optional
                                </span>
                              )}
                              {list.items.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => void handleRemoveSingleItem(list, item.id)}
                                  aria-label={`Remove ${cleanLabel}`}
                                  className="p-1 text-neutral-400 hover:text-red-500 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>

                  {/* Inline Quick-Add Item */}
                  {list.items.length < 50 && (
                    <form
                      onSubmit={(e) => void handleQuickAddItem(e, list)}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        maxLength={160}
                        value={quickAddByList[list.id] || ''}
                        onChange={(e) =>
                          setQuickAddByList((prev) => ({
                            ...prev,
                            [list.id]: e.target.value,
                          }))
                        }
                        placeholder="Quick-add checklist item..."
                        className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-black text-neutral-950 dark:text-neutral-100"
                      />
                      <button
                        type="submit"
                        disabled={!(quickAddByList[list.id] || '').trim()}
                        className="px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-neutral-100 dark:bg-neutral-900 text-[11px] font-semibold text-neutral-800 dark:text-neutral-200 hover:border-orange-400 disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        Add
                      </button>
                    </form>
                  )}
                </div>

                {/* Reuse & Reset Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={() => void handleResetChecklist(list)}
                    disabled={doneCount === 0}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 hover:border-orange-400 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3 text-orange-600 dark:text-orange-400" />
                    <span>Uncheck All &amp; Reuse</span>
                  </button>

                  {list.isReusable ? (
                    <button
                      type="button"
                      onClick={() => void handleDuplicateForTrip(list)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <CopyPlus className="w-3.5 h-3.5" />
                      <span>Use Copy for {activeCityName}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void onSaveChecklist({
                          id: list.id,
                          title: list.title,
                          category: list.category,
                          city: list.city,
                          isReusable: true,
                          items: list.items,
                          timesReused: list.timesReused,
                          notes: list.notes,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                    >
                      <Repeat className="w-3 h-3 text-orange-600 dark:text-orange-400" />
                      <span>Make Reusable Template</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
