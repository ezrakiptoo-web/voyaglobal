import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  Coins,
  Footprints,
  HeartHandshake,
  Leaf,
  Plane,
  RefreshCw,
  Sparkles,
  TrainFront,
  Trees,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GLOBAL_CITIES } from '../data/globalData';
import { auth } from '../firebase';
import type {
  BookingRecord,
  CommunityFundProject,
  SavedSmartItinerary,
  TripIntentType,
  TripPlanRecord,
} from '../types';
import { safeParseResponseJson } from '../utils/safeFetch';
import { readEcoCarbonStats } from './MapsNavigator';
import {
  AI_ITINERARY_CONTEXT_KEY,
  SMART_ITINERARY_STORAGE_KEY,
  type AiGeneratedItineraryResponse,
} from './SmartItineraryBuilder';

interface LocalOffsetActivity {
  id: string;
  cityId: string;
  title: string;
  partnerName: string;
  district: string;
  activityType: 'Blue Carbon' | 'Reforestation' | 'Clean Transit' | 'Watershed Care';
  durationLabel: string;
  suggestedDonationUsd: number;
  offsetKgCo2: number;
  description: string;
}

const CITY_OFFSET_ACTIVITIES: Record<string, LocalOffsetActivity[]> = {
  nairobi: [
    {
      id: 'off-nbo-karura',
      cityId: 'nairobi',
      title: 'Karura Forest Indigenous Canopy Planting',
      partnerName: 'Friends of Karura Community Trust',
      district: 'Karura Forest Gate A',
      activityType: 'Reforestation',
      durationLabel: '2 hrs · Morning sapling walk',
      suggestedDonationUsd: 5,
      offsetKgCo2: 45,
      description:
        'Sponsor and plant 3 endemic African olive saplings monitored with GPS tagging along Karura watershed trails.',
    },
    {
      id: 'off-nbo-sgr',
      cityId: 'nairobi',
      title: 'Nairobi National Park Wildlife Corridor Stewardship',
      partnerName: 'Kitengela Conservation Plains Co-op',
      district: 'Southern Savannah Boundary',
      activityType: 'Watershed Care',
      durationLabel: '3 hrs · Ranger-guided briefing',
      suggestedDonationUsd: 10,
      offsetKgCo2: 80,
      description:
        'Funds solar wildlife water troughs and open migration corridor easements directly with local pastoralist families.',
    },
  ],
  tokyo: [
    {
      id: 'off-tyo-tama',
      cityId: 'tokyo',
      title: 'Okutama Cedar & Maple Watershed Care',
      partnerName: 'Tama Forestry Guild',
      district: 'Okutama Valley (JR Ome Line)',
      activityType: 'Watershed Care',
      durationLabel: '2.5 hrs · Rail-accessible trail',
      suggestedDonationUsd: 8,
      offsetKgCo2: 65,
      description:
        'Supports selective thinning and native broadleaf replanting protecting Tokyo municipal drinking reservoirs.',
    },
    {
      id: 'off-tyo-rail',
      cityId: 'tokyo',
      title: 'Suica Transit-Only Urban Discovery Pledge',
      partnerName: 'Kanto Low-Carbon Mobility Alliance',
      district: 'Tokyo Metro / Yamanote Loop',
      activityType: 'Clean Transit',
      durationLabel: 'All-day transit pass mode',
      suggestedDonationUsd: 4,
      offsetKgCo2: 32,
      description:
        'Replaces airport taxi transfers with electric Yamanote and monorail corridors across neighborhoods.',
    },
  ],
  london: [
    {
      id: 'off-lon-thames',
      cityId: 'london',
      title: 'Thames Estuary Reedbed & Meadow Restoration',
      partnerName: 'London Wildlife Trust Partnership',
      district: 'Walthamstow Wetlands',
      activityType: 'Watershed Care',
      durationLabel: '2 hrs · Guided wetland tour',
      suggestedDonationUsd: 6,
      offsetKgCo2: 50,
      description:
        'Rehabilitates carbon-rich urban marshes that filter stormwater runoff and shelter migratory birds.',
    },
    {
      id: 'off-lon-santander',
      cityId: 'london',
      title: 'Royal Parks Cycle & Step-Free Green Corridor',
      partnerName: 'Thames Low-Emission Alliance',
      district: 'Hyde Park to Regent’s Canal',
      activityType: 'Clean Transit',
      durationLabel: '1.5 hrs · Zero-tailpipe route',
      suggestedDonationUsd: 3,
      offsetKgCo2: 24,
      description:
        'Funds dockless e-bike maintenance and community cycling workshops in outer boroughs.',
    },
  ],
  paris: [
    {
      id: 'off-par-seine',
      cityId: 'paris',
      title: 'Seine Riparian Biodiversity & Urban Micro-Forest',
      partnerName: 'Paris Climat Associatif',
      district: 'Coulée Verte / Vincennes',
      activityType: 'Reforestation',
      durationLabel: '2 hrs · Neighborhood walk',
      suggestedDonationUsd: 6,
      offsetKgCo2: 52,
      description:
        'Grows dense Miyawaki native cooling groves reducing summer heat island spikes across central districts.',
    },
  ],
  newyork: [
    {
      id: 'off-nyc-jamaica',
      cityId: 'newyork',
      title: 'Jamaica Bay Blue-Carbon Salt Marsh Restoration',
      partnerName: 'Harbor Oyster & Marsh Coalition',
      district: 'Jamaica Bay Wildlife Refuge',
      activityType: 'Blue Carbon',
      durationLabel: '2.5 hrs · A-Train subway access',
      suggestedDonationUsd: 7,
      offsetKgCo2: 58,
      description:
        'Rebuilds tidal spartina grasses and ribbed mussel reefs protecting coastal neighborhoods and trapping carbon.',
    },
  ],
  marrakech: [
    {
      id: 'off-rak-ourika',
      cityId: 'marrakech',
      title: 'High Atlas Oasis Palm & Solar Irrigation Grant',
      partnerName: 'Al Haouz Oasis Cooperatives',
      district: 'Ourika Foothills',
      activityType: 'Watershed Care',
      durationLabel: 'Half-day regenerative visit',
      suggestedDonationUsd: 5,
      offsetKgCo2: 48,
      description:
        'Replaces diesel water pumps in traditional date-palm terraces with clean community solar arrays.',
    },
  ],
  capetown: [
    {
      id: 'off-cpt-fynbos',
      cityId: 'capetown',
      title: 'Table Mountain Native Fynbos Alien-Clearing',
      partnerName: 'Peninsula Botanical Guardians',
      district: 'Kirstenbosch & Silvermine Slopes',
      activityType: 'Reforestation',
      durationLabel: '2.5 hrs · Botanical volunteer trail',
      suggestedDonationUsd: 5,
      offsetKgCo2: 55,
      description:
        'Removes water-hungry invasive pines so endemic Cape fynbos thrives and aquifer yields rebound.',
    },
  ],
  rio: [
    {
      id: 'off-rio-tijuca',
      cityId: 'rio',
      title: 'Tijuca Urban Rainforest Atlantic Sapling Seedbank',
      partnerName: 'Mutirão Tijuca Verde',
      district: 'Parque Nacional da Tijuca',
      activityType: 'Reforestation',
      durationLabel: '2.5 hrs · Trail restoration',
      suggestedDonationUsd: 6,
      offsetKgCo2: 64,
      description:
        'Replants Atlantic Mata species along eroded trails overlooking Guanabara Bay.',
    },
  ],
  dubai: [
    {
      id: 'off-dxb-mangrove',
      cityId: 'dubai',
      title: 'Khor Mangrove Blue-Carbon Coastal Nursery',
      partnerName: 'Emirates Marine Lagoon Initiative',
      district: 'Ras Al Khor / Eastern Lagoons',
      activityType: 'Blue Carbon',
      durationLabel: '2 hrs · Eco-kayak & seeding',
      suggestedDonationUsd: 9,
      offsetKgCo2: 72,
      description:
        'Cultivates salt-tolerant mangroves that store up to 4x more coastal carbon than land forests.',
    },
  ],
};

function getCityOffsetActivities(cityId: string, cityName: string): LocalOffsetActivity[] {
  const curated = CITY_OFFSET_ACTIVITIES[cityId];
  if (curated && curated.length > 0) return curated;
  return [
    {
      id: `off-gen-trees-${cityId}`,
      cityId,
      title: `${cityName} Urban Canopy & Clean Transit Micro-Grant`,
      partnerName: 'NaviaGlobal City Sustainability Partners',
      district: `${cityName} Central Parklands`,
      activityType: 'Reforestation',
      durationLabel: '2 hrs · Low-impact walk',
      suggestedDonationUsd: 5,
      offsetKgCo2: 45,
      description: `Funds native street tree planting and clean pedestrian infrastructure initiatives led by verified community stewards in ${cityName}.`,
    },
    {
      id: `off-gen-water-${cityId}`,
      cityId,
      title: `${cityName} Public Water Refill & Zero-Plastic Trail`,
      partnerName: `${cityName} Eco Hospitality Alliance`,
      district: `${cityName} Historic District`,
      activityType: 'Watershed Care',
      durationLabel: 'Flexible itinerary addition',
      suggestedDonationUsd: 3,
      offsetKgCo2: 28,
      description: `Supports filtered bottle refill stations and plastic-free heritage walking routes throughout ${cityName}.`,
    },
  ];
}

interface StoredAiItineraryEnvelope {
  cityId?: string;
  plan?: AiGeneratedItineraryResponse;
  updatedAtMs?: number;
}

interface SustainabilityDashboardProps {
  selectedCityId: string;
  bookings: BookingRecord[];
  tripPlans: TripPlanRecord[];
  ecoCarbonSavedKg: number;
  walletBalanceUsd?: number;
  onAddEcoCarbonSaved?: (kg: number) => void;
  onSaveToTripPlans?: (plan: {
    cityId: string;
    destinationName: string;
    primaryIntent: TripIntentType;
    intendedActions: string;
    travelDate: string;
  }) => Promise<void>;
}

export function SustainabilityDashboard({
  selectedCityId,
  bookings,
  tripPlans,
  ecoCarbonSavedKg,
  onAddEcoCarbonSaved,
  onSaveToTripPlans,
}: SustainabilityDashboardProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [transportScenario, setTransportScenario] = useState<
    'baseline' | 'rail_walk' | 'eco_full'
  >('baseline');
  const [fundProjects, setFundProjects] = useState<CommunityFundProject[]>([]);
  const [fundTotalUsd, setFundTotalUsd] = useState<number>(0);
  const [fundLoading, setFundLoading] = useState<boolean>(true);
  const [donatingId, setDonatingId] = useState<string | null>(null);
  const [addingPlanId, setAddingPlanId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadCommunityFund = useCallback(async () => {
    setFundLoading(true);
    try {
      const res = await fetch('/api/community-fund', { cache: 'no-store' });
      const parsed = await safeParseResponseJson<{
        totalUsd?: number;
        totalBalanceUsd?: number;
        projects?: CommunityFundProject[];
      }>(res);
      if (parsed.ok && parsed.data) {
        setFundTotalUsd(
          Number(parsed.data.totalUsd ?? parsed.data.totalBalanceUsd ?? 0)
        );
        if (Array.isArray(parsed.data.projects)) {
          setFundProjects(parsed.data.projects);
        }
      }
    } catch {
      // Retain existing state cleanly
    } finally {
      setFundLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCommunityFund();
  }, [loadCommunityFund]);

  // Parse local smart itineraries & current AI itinerary from SmartItineraryBuilder storage
  const itinerarySnapshot = useMemo(() => {
    let savedItineraries: SavedSmartItinerary[] = [];
    let activeAiPlan: AiGeneratedItineraryResponse | null = null;
    let aiCityMatched = false;

    if (typeof window !== 'undefined') {
      try {
        const rawSaved = localStorage.getItem(SMART_ITINERARY_STORAGE_KEY);
        if (rawSaved) {
          const parsedSaved = JSON.parse(rawSaved) as SavedSmartItinerary[];
          if (Array.isArray(parsedSaved)) {
            savedItineraries = parsedSaved;
          }
        }
      } catch {
        // Ignore storage read errors
      }
      try {
        const rawAi = localStorage.getItem(AI_ITINERARY_CONTEXT_KEY);
        if (rawAi) {
          const parsedAi = JSON.parse(rawAi) as
            | StoredAiItineraryEnvelope
            | AiGeneratedItineraryResponse;
          if ('days' in parsedAi && Array.isArray(parsedAi.days)) {
            activeAiPlan = parsedAi;
            aiCityMatched = true;
          } else if (
            'plan' in parsedAi &&
            parsedAi.plan &&
            Array.isArray(parsedAi.plan.days)
          ) {
            if (!parsedAi.cityId || parsedAi.cityId === selectedCityId) {
              activeAiPlan = parsedAi.plan;
              aiCityMatched = true;
            }
          }
        }
      } catch {
        // Ignore AI itinerary storage read errors
      }
    }

    const citySaved = savedItineraries.filter((it) => it.cityId === selectedCityId);
    const cityTripPlans = tripPlans.filter((p) => p.cityId === selectedCityId);
    const cityBookings = bookings.filter(
      (b) =>
        b.status !== 'cancelled' &&
        b.city.toLowerCase() === activeCity.city.toLowerCase()
    );

    const activeStopsCount =
      (activeAiPlan?.days || []).reduce(
        (sum, d) => sum + (Array.isArray(d.stops) ? d.stops.length : 0),
        0
      ) +
      citySaved.reduce((sum, it) => sum + it.stops.length, 0);

    const itineraryDaysCount = activeAiPlan?.days?.length
      ? activeAiPlan.days.length
      : Math.max(1, citySaved.length + (cityTripPlans.length > 0 ? 1 : 0));

    return {
      activeAiPlan: aiCityMatched ? activeAiPlan : null,
      citySaved,
      cityTripPlans,
      cityBookings,
      activeStopsCount,
      itineraryDaysCount,
    };
  }, [selectedCityId, activeCity.city, tripPlans, bookings]);

  // Estimate detailed CO2e footprint across Flights/Aviation, Accommodation, and Local Transit & Activities
  const emissionsBreakdown = useMemo(() => {
    const activeBookings = bookings.filter((b) => b.status !== 'cancelled');
    const targetBookings =
      itinerarySnapshot.cityBookings.length > 0
        ? itinerarySnapshot.cityBookings
        : activeBookings;

    const flightBookings = targetBookings.filter(
      (b) => b.category === 'flight' || b.category === 'helicopter'
    );
    const stayBookings = targetBookings.filter((b) => b.category === 'stay');
    const rideBookings = targetBookings.filter(
      (b) => b.category === 'taxi' || b.category === 'car_hire'
    );

    const isEcoLodge =
      itinerarySnapshot.activeAiPlan?.planHeadline
        ?.toLowerCase()
        .includes('eco') || false;

    const nightsEstimate =
      stayBookings.length > 0
        ? stayBookings.length * 2
        : itinerarySnapshot.itineraryDaysCount;
    const perNightFactor =
      transportScenario === 'eco_full' || isEcoLodge ? 7.8 : 14.5;
    const lodgingKg = Number((nightsEstimate * perNightFactor).toFixed(1));

    // Include estimated flights (bookings or baseline regional arrival leg if no flights booked yet for non-home hub)
    const baseFlightLegsKg =
      flightBookings.length > 0
        ? flightBookings.reduce(
            (sum, f) => sum + (f.category === 'helicopter' ? 145 : 265),
            0
          )
        : 220;
    const flightsKg = Number(
      (transportScenario === 'eco_full'
        ? baseFlightLegsKg * 0.78
        : baseFlightLegsKg
      ).toFixed(1)
    );

    // Local transit + planned stops mileage (estimated 4.2 km per stop)
    const plannedStops = Math.max(3, itinerarySnapshot.activeStopsCount || itinerarySnapshot.itineraryDaysCount * 3);
    const estLocalKm = plannedStops * 4.2 + rideBookings.length * 16;
    const localFactorKgPerKm =
      transportScenario === 'baseline'
        ? 0.165
        : transportScenario === 'rail_walk'
          ? 0.038
          : 0.022;
    const localTransitKg = Number((estLocalKm * localFactorKgPerKm).toFixed(1));

    const mapStats = readEcoCarbonStats();
    const recordedSavingsKg = Number(
      Math.max(ecoCarbonSavedKg, mapStats.totalKgSaved).toFixed(1)
    );
    const grossKg = Number((flightsKg + lodgingKg + localTransitKg).toFixed(1));
    const netKg = Number(Math.max(0, grossKg - recordedSavingsKg).toFixed(1));
    const recommendedOffsetUsd = Math.max(2, Math.round(netKg * 0.024));

    return {
      flightsKg,
      lodgingKg,
      localTransitKg,
      grossKg,
      recordedSavingsKg,
      netKg,
      nightsEstimate,
      plannedStops,
      estLocalKm: Math.round(estLocalKm),
      recommendedOffsetUsd,
      chartRows: [
        {
          category: 'Flights & Air',
          kgCo2: flightsKg,
          color: '#ea580c',
        },
        {
          category: 'Accommodation',
          kgCo2: lodgingKg,
          color: '#0284c7',
        },
        {
          category: 'Local Transit',
          kgCo2: localTransitKg,
          color: '#059669',
        },
      ],
    };
  }, [
    bookings,
    itinerarySnapshot,
    transportScenario,
    ecoCarbonSavedKg,
  ]);

  const cityProjects = useMemo(() => {
    const matching = fundProjects.filter((p) => p.cityId === selectedCityId);
    return matching.length > 0 ? matching : fundProjects.slice(0, 3);
  }, [fundProjects, selectedCityId]);

  const localActivities = useMemo(
    () => getCityOffsetActivities(selectedCityId, activeCity.city),
    [selectedCityId, activeCity.city]
  );

  const handleMicroDonate = async (
    amountUsd: number,
    label: string,
    projectId?: string,
    estimatedOffsetKg?: number
  ) => {
    setDonatingId(projectId || label);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new Error('Sign in required to allocate a verified community micro-donation.');
      }
      const res = await fetch('/api/community-fund/allocate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amountUsd,
          cityId: selectedCityId,
          projectId,
        }),
      });
      const parsed = await safeParseResponseJson<{
        ok?: boolean;
        totalUsd?: number;
        totalBalanceUsd?: number;
        projects?: CommunityFundProject[];
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.ok) {
        throw new Error(
          parsed.error || parsed.data?.error || 'Could not allocate micro-donation.'
        );
      }
      setFundTotalUsd(
        Number(parsed.data.totalUsd ?? parsed.data.totalBalanceUsd ?? fundTotalUsd)
      );
      if (Array.isArray(parsed.data.projects)) {
        setFundProjects(parsed.data.projects);
      }
      if (estimatedOffsetKg && estimatedOffsetKg > 0) {
        onAddEcoCarbonSaved?.(estimatedOffsetKg);
      }
      setFeedback(
        `Allocated $${amountUsd.toFixed(2)} micro-donation toward "${label}" in ${activeCity.city}${
          estimatedOffsetKg ? ` (+${estimatedOffsetKg} kg CO₂ offset logged).` : '.'
        }`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send micro-donation.');
    } finally {
      setDonatingId(null);
    }
  };

  const handleAddActivityToItinerary = async (activity: LocalOffsetActivity) => {
    if (!onSaveToTripPlans) return;
    setAddingPlanId(activity.id);
    setFeedback(null);
    setErrorMsg(null);
    try {
      await onSaveToTripPlans({
        cityId: selectedCityId,
        destinationName: `${activity.title} (${activity.district})`,
        primaryIntent: 'community',
        intendedActions: `${activity.durationLabel} · Offsets ~${activity.offsetKgCo2} kg CO2e with ${activity.partnerName}`,
        travelDate: new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10),
      });
      setFeedback(
        `Added "${activity.title}" to your ${activeCity.city} Saved Trip Plans (+${activity.offsetKgCo2} kg CO₂ potential).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to add activity to trip plans.'
      );
    } finally {
      setAddingPlanId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Low-Carbon Scenario Switcher */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-neutral-950 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Leaf className="w-4 h-4" />
              <span>Sustainability Dashboard · {activeCity.city}, {activeCity.country}</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-neutral-950 dark:text-white">
              Itinerary Carbon Estimator &amp; Local Offset Registry
            </h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-2xl">
              Calculated from your {itinerarySnapshot.itineraryDaysCount}-day itinerary ({emissionsBreakdown.plannedStops} stops, {emissionsBreakdown.nightsEstimate} stay nights, {emissionsBreakdown.estLocalKm} km local travel) and confirmed bookings.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shrink-0 self-start lg:self-auto">
            {(
              [
                { id: 'baseline', label: 'Current Plan' },
                { id: 'rail_walk', label: 'Shift to Rail/Walk' },
                { id: 'eco_full', label: 'Eco-Lodge + Rail' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setTransportScenario(mode.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  transportScenario === mode.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* 4 Telemetry Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-black space-y-1">
            <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              Estimated Trip Emissions
            </div>
            <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white tabular-nums">
              {emissionsBreakdown.grossKg} <span className="text-xs font-normal text-neutral-500">kg CO₂e</span>
            </div>
            <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
              Flights + Stays + {emissionsBreakdown.estLocalKm} km local
            </div>
          </div>

          <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-1">
            <div className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
              Logged Eco &amp; Transit Savings
            </div>
            <div className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              -{emissionsBreakdown.recordedSavingsKg} <span className="text-xs font-normal">kg CO₂e</span>
            </div>
            <div className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
              Earned via rail, walk &amp; verified offsets
            </div>
          </div>

          <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-black space-y-1">
            <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              Remaining Net Footprint
            </div>
            <div className="font-mono text-2xl font-bold text-orange-600 dark:text-orange-400 tabular-nums">
              {emissionsBreakdown.netKg} <span className="text-xs font-normal text-neutral-500">kg CO₂e</span>
            </div>
            <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
              Full balance offset: <strong className="font-mono">${emissionsBreakdown.recommendedOffsetUsd}</strong>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-black space-y-1">
            <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
              Community Conservation Fund
            </div>
            <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white tabular-nums">
              ${fundTotalUsd.toFixed(2)}
            </div>
            <div className="text-[11px] text-neutral-600 dark:text-neutral-400">
              100% transparent city project pool
            </div>
          </div>
        </div>

        {(feedback || errorMsg) && (
          <div
            className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${
              errorMsg
                ? 'border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200'
                : 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
            }`}
          >
            <span className="inline-flex items-center gap-2 font-medium">
              {!errorMsg && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              {errorMsg || feedback}
            </span>
          </div>
        )}
      </section>

      {/* Emissions Chart & City Micro-Donations Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Recharts Breakdown + Mode Benchmark */}
        <section className="lg:col-span-5 p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-neutral-950 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">
                Itinerary CO₂e Breakdown by Sector
              </h3>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Kilograms of CO₂ equivalent across trip components
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                void handleMicroDonate(
                  emissionsBreakdown.recommendedOffsetUsd,
                  `${activeCity.city} Full-Trip Net Neutral Offset`,
                  cityProjects[0]?.id,
                  Math.round(emissionsBreakdown.netKg)
                )
              }
              disabled={donatingId !== null || emissionsBreakdown.netKg <= 0}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Offset Trip (${emissionsBreakdown.recommendedOffsetUsd})</span>
            </button>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={emissionsBreakdown.chartRows}
                margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.18} />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: unknown) => [`${Number(value)} kg CO₂e`, 'Estimate']}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid rgba(249, 115, 22, 0.35)',
                    backgroundColor: '#09090b',
                    color: '#fafafa',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="kgCo2" radius={[6, 6, 0, 0]}>
                  {emissionsBreakdown.chartRows.map((entry) => (
                    <Cell key={entry.category} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-2 text-xs">
            <div className="flex items-center justify-between text-neutral-700 dark:text-neutral-300">
              <span className="inline-flex items-center gap-1.5">
                <Plane className="w-3.5 h-3.5 text-orange-600" />
                <span>Air &amp; Rotor Segments</span>
              </span>
              <span className="font-mono font-semibold tabular-nums">
                {emissionsBreakdown.flightsKg} kg
              </span>
            </div>
            <div className="flex items-center justify-between text-neutral-700 dark:text-neutral-300">
              <span className="inline-flex items-center gap-1.5">
                <Trees className="w-3.5 h-3.5 text-sky-600" />
                <span>Stay Nights ({emissionsBreakdown.nightsEstimate} nights)</span>
              </span>
              <span className="font-mono font-semibold tabular-nums">
                {emissionsBreakdown.lodgingKg} kg
              </span>
            </div>
            <div className="flex items-center justify-between text-neutral-700 dark:text-neutral-300">
              <span className="inline-flex items-center gap-1.5">
                {transportScenario === 'baseline' ? (
                  <TrainFront className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Footprints className="w-3.5 h-3.5 text-emerald-600" />
                )}
                <span>Local Stops &amp; Rides ({emissionsBreakdown.estLocalKm} km)</span>
              </span>
              <span className="font-mono font-semibold tabular-nums">
                {emissionsBreakdown.localTransitKg} kg
              </span>
            </div>
          </div>
        </section>

        {/* Right: Micro-Donations for Selected City */}
        <section className="lg:col-span-7 p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-neutral-950 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-emerald-600" />
                <span>Micro-Donations · {activeCity.city} Conservation Ledger</span>
              </h3>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Support vetted local ecological &amp; cultural guardians with audited micro-contributions
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadCommunityFund()}
              disabled={fundLoading}
              aria-label="Refresh community fund balances"
              className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:text-emerald-600 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${fundLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="space-y-3">
            {cityProjects.map((project) => (
              <div
                key={project.id}
                className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-black space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      {project.category.replace('_', ' ')} · {project.partnerOrg}
                    </div>
                    <h4 className="text-sm font-bold text-neutral-950 dark:text-white">
                      {project.title}
                    </h4>
                  </div>
                  <div className="text-right font-mono text-xs tabular-nums">
                    <div className="font-bold text-emerald-700 dark:text-emerald-400">
                      ${project.allocatedUsd.toFixed(2)} / ${project.goalUsd.toLocaleString()}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  {project.summary}
                </p>

                <div className="w-full h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (project.allocatedUsd / Math.max(1, project.goalUsd)) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                    Quick Micro-Donation:
                  </span>
                  {[2, 5, 10].map((amt) => (
                    <button
                      key={`${project.id}-${amt}`}
                      type="button"
                      disabled={donatingId !== null}
                      onClick={() =>
                        void handleMicroDonate(
                          amt,
                          project.title,
                          project.id,
                          amt * 9
                        )
                      }
                      className="px-2.5 py-1 rounded-md border border-emerald-300 dark:border-emerald-500/35 bg-white dark:bg-neutral-950 hover:bg-emerald-600 hover:text-white dark:hover:bg-emerald-600 text-xs font-mono font-semibold text-emerald-800 dark:text-emerald-300 transition-colors cursor-pointer"
                    >
                      +${amt} (~{amt * 9}kg)
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Local Carbon-Offset Activities in Selected City */}
      <section className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white dark:bg-neutral-950 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-1.5">
              <HeartHandshake className="w-4 h-4 text-orange-600" />
              <span>Local Carbon-Offset Activities in {activeCity.city}</span>
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Hands-on regenerative experiences and clean-mobility pledges verified in {activeCity.city}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {localActivities.map((act) => (
            <article
              key={act.id}
              className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-black flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-orange-600 dark:text-orange-400">
                    {act.activityType} · {act.district}
                  </span>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    -{act.offsetKgCo2} kg CO₂e
                  </span>
                </div>
                <h4 className="text-sm font-bold text-neutral-950 dark:text-white">
                  {act.title}
                </h4>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  {act.partnerName} · {act.durationLabel}
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {act.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-200/80 dark:border-neutral-800">
                <button
                  type="button"
                  disabled={donatingId !== null}
                  onClick={() =>
                    void handleMicroDonate(
                      act.suggestedDonationUsd,
                      act.title,
                      cityProjects[0]?.id,
                      act.offsetKgCo2
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  <span>Sponsor ${act.suggestedDonationUsd}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                {onSaveToTripPlans && (
                  <button
                    type="button"
                    disabled={addingPlanId === act.id}
                    onClick={() => void handleAddActivityToItinerary(act)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 hover:border-orange-500 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-orange-600" />
                    <span>
                      {addingPlanId === act.id ? 'Adding...' : 'Add to Itinerary'}
                    </span>
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
