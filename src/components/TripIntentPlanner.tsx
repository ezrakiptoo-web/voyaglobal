import { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  Calendar,
  Car,
  Compass,
  GraduationCap,
  MapPin,
  Plane,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import type { TripIntentType, TripPlanRecord } from '../types';

interface TripIntentPlannerProps {
  selectedCityId: string;
  tripPlans: TripPlanRecord[];
  onSelectCity: (cityId: string) => void;
  onSaveTripPlan: (payload: {
    cityId: string;
    destinationName: string;
    primaryIntent: TripIntentType;
    intendedActions: string;
    travelDate: string;
  }) => Promise<void>;
  onDeleteTripPlan: (planId: string) => Promise<void>;
  onApplyIntentRoute: (intent: TripIntentType, cityId: string) => void;
}

const INTENT_OPTIONS: Array<{
  id: TripIntentType;
  label: string;
  description: string;
}> = [
  { id: 'stays', label: 'Book a Stay', description: 'Airbnbs, penthouses, villas & hotels' },
  { id: 'mobility', label: 'Taxi & Car Hire', description: 'Airport transfers & rental cars' },
  { id: 'flights', label: 'Flights & Chopper', description: 'Commercial airlines & private aviation' },
  { id: 'sightseeing', label: 'Sightseeing & Tours', description: 'Landmarks, excursions & GPS routes' },
  { id: 'education', label: 'Campus & Education', description: 'Universities & academic hubs' },
  { id: 'community', label: 'Meet Travelers', description: 'Group meetups & ride shares' },
  { id: 'business', label: 'Business & Dining', description: 'Workspaces, meetings & local cuisine' },
];

function IntentIcon({ intent }: { intent: TripIntentType }) {
  if (intent === 'stays') return <Building2 className="w-3.5 h-3.5" />;
  if (intent === 'mobility') return <Car className="w-3.5 h-3.5" />;
  if (intent === 'flights') return <Plane className="w-3.5 h-3.5" />;
  if (intent === 'education') return <GraduationCap className="w-3.5 h-3.5" />;
  if (intent === 'community') return <Users className="w-3.5 h-3.5" />;
  if (intent === 'business') return <Briefcase className="w-3.5 h-3.5" />;
  return <Compass className="w-3.5 h-3.5" />;
}

export function TripIntentPlanner({
  selectedCityId,
  tripPlans,
  onSelectCity,
  onSaveTripPlan,
  onDeleteTripPlan,
  onApplyIntentRoute,
}: TripIntentPlannerProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [cityId, setCityId] = useState(selectedCityId);
  const [specificPlace, setSpecificPlace] = useState('');
  const [selectedIntents, setSelectedIntents] = useState<TripIntentType[]>(['stays']);
  const [customIntentText, setCustomIntentText] = useState('');
  const [travelDate, setTravelDate] = useState(
    new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10)
  );
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  useEffect(() => {
    setCityId(selectedCityId);
  }, [selectedCityId]);

  const toggleIntent = (id: TripIntentType) => {
    setSelectedIntents((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const chosenCity =
      GLOBAL_CITIES.find((c) => c.id === cityId) || activeCity;
    const baseDest = `${chosenCity.city}, ${chosenCity.country}`;
    const destinationName = specificPlace.trim()
      ? `${baseDest} — ${specificPlace.trim()}`.slice(0, 140)
      : baseDest.slice(0, 140);

    const primaryIntent = selectedIntents[0] || 'stays';
    const labels = selectedIntents
      .map((id) => INTENT_OPTIONS.find((opt) => opt.id === id)?.label)
      .filter(Boolean)
      .join(', ');
    const intendedActions = customIntentText.trim()
      ? `${labels}${labels ? ' · ' : ''}${customIntentText.trim()}`.slice(0, 400)
      : (labels || 'Explore destination').slice(0, 400);

    setSaving(true);
    setSavedBanner(null);
    try {
      await onSaveTripPlan({
        cityId: chosenCity.id,
        destinationName,
        primaryIntent,
        intendedActions,
        travelDate,
      });
      onSelectCity(chosenCity.id);
      onApplyIntentRoute(primaryIntent, chosenCity.id);
      setSpecificPlace('');
      setCustomIntentText('');
      setSavedBanner(`Trip plan saved for ${destinationName}: ${intendedActions}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="Trip Destination and Intent Planner"
      className="rounded-xl border border-orange-300/80 dark:border-orange-500/30 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
            Where are you going &amp; what are you intending to do?
          </h2>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Tell NaviaGlobal your destination and plans to save your itinerary and tailor bookings, maps, and community recommendations.
          </p>
        </div>
        {tripPlans.length > 0 && (
          <span className="text-xs font-mono text-orange-600 dark:text-orange-400 tabular-nums shrink-0">
            {tripPlans.length} saved {tripPlans.length === 1 ? 'plan' : 'plans'}
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Step 1: Where are you going? */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 space-y-1">
            <label
              htmlFor="planner-city"
              className="block text-xs font-semibold text-neutral-800 dark:text-neutral-200"
            >
              1. Where are you going?
            </label>
            <select
              id="planner-city"
              value={cityId}
              onChange={(e) => {
                setCityId(e.target.value);
                onSelectCity(e.target.value);
              }}
              className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-medium cursor-pointer focus:outline-none focus:border-orange-500"
            >
              {GLOBAL_CITIES.map((c) => (
                <option key={c.id} value={c.id} className="bg-white dark:bg-neutral-950">
                  {c.city}, {c.country}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5 space-y-1">
            <label
              htmlFor="planner-spot"
              className="block text-xs font-semibold text-neutral-800 dark:text-neutral-200"
            >
              Specific area, landmark, or address (optional)
            </label>
            <div className="relative">
              <MapPin className="w-3.5 h-3.5 text-orange-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="planner-spot"
                type="text"
                maxLength={80}
                value={specificPlace}
                onChange={(e) => setSpecificPlace(e.target.value)}
                placeholder={`e.g., Downtown ${activeCity.city}, Airport, or University`}
                className="w-full pl-8 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>

          <div className="md:col-span-3 space-y-1">
            <label
              htmlFor="planner-date"
              className="block text-xs font-semibold text-neutral-800 dark:text-neutral-200"
            >
              Target travel date
            </label>
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-orange-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="planner-date"
                type="date"
                required
                value={travelDate}
                onChange={(e) => setTravelDate(e.target.value)}
                className="w-full pl-8 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>
        </div>

        {/* Step 2: What are you intending to do? */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
            2. What are you intending to do there?
          </div>

          <div className="flex flex-wrap gap-2">
            {INTENT_OPTIONS.map((opt) => {
              const active = selectedIntents.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => toggleIntent(opt.id)}
                  title={opt.description}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-orange-600 border-orange-600 text-white'
                      : 'border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
                  }`}
                >
                  <IntentIcon intent={opt.id} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <input
              type="text"
              maxLength={280}
              value={customIntentText}
              onChange={(e) => setCustomIntentText(e.target.value)}
              placeholder="Write what you plan to do (e.g., 3-night penthouse stay, campus tour, airport pickup, dinner meetup)..."
              aria-label="Describe what you intend to do"
              className="flex-1 px-3.5 py-2 text-xs sm:text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{saving ? 'Saving Plan...' : 'Save Trip Plan & Tailor'}</span>
            </button>
          </div>
        </div>
      </form>

      {savedBanner && (
        <div className="p-3 rounded-lg border border-orange-300 dark:border-orange-500/35 bg-orange-50 dark:bg-orange-950/35 text-xs text-orange-950 dark:text-orange-200">
          {savedBanner}
        </div>
      )}

      {/* Saved Trip Plans List */}
      {tripPlans.length > 0 && (
        <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15 space-y-2">
          <div className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
            Your Planned Trips &amp; Intentions
          </div>
          <div className="divide-y divide-neutral-100 dark:divide-orange-500/10">
            {tripPlans.slice(0, 5).map((plan) => (
              <div
                key={plan.id}
                className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold text-neutral-950 dark:text-white truncate">
                    {plan.destinationName}
                    <span className="mx-1.5 text-neutral-400">·</span>
                    <span className="font-mono text-orange-600 dark:text-orange-400 tabular-nums">
                      {plan.travelDate}
                    </span>
                  </div>
                  <div className="text-neutral-600 dark:text-neutral-400 truncate">
                    Intending to: {plan.intendedActions}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCity(plan.cityId);
                      onApplyIntentRoute(plan.primaryIntent, plan.cityId);
                    }}
                    className="px-3 py-1 rounded-md border border-orange-500/35 bg-orange-50/70 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300 text-[11px] font-semibold hover:bg-orange-100 dark:hover:bg-orange-950/50 cursor-pointer whitespace-nowrap"
                  >
                    Open Destination &amp; Match
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteTripPlan(plan.id)}
                    aria-label="Delete trip plan"
                    title="Delete trip plan"
                    className="p-1.5 rounded-md text-neutral-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
