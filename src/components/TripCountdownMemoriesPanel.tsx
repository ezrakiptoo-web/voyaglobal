import { useMemo, useState } from 'react';
import {
  BellRing,
  CalendarClock,
  Camera,
  CheckCircle2,
  Heart,
  PlaneTakeoff,
  RotateCcw,
  Share2,
  Sparkles,
} from 'lucide-react';
import { auth } from '../firebase';
import { GLOBAL_CITIES } from '../data/globalData';
import { readLocalJournalPhotos } from './TravelJournalPanel';
import type {
  AppTab,
  BookingRecord,
  TravelJournalEntryRecord,
  TripPlanRecord,
  VisitedPlaceRecord,
} from '../types';

interface TripCountdownMemoriesPanelProps {
  tripPlans: TripPlanRecord[];
  bookings: BookingRecord[];
  visitedPlaces: VisitedPlaceRecord[];
  journalEntries?: TravelJournalEntryRecord[];
  onSelectCity: (cityId: string) => void;
  onNavigateTab: (tab: AppTab) => void;
  onOpenBagTag?: () => void;
}

interface FlashbackMemory {
  id: string;
  title: string;
  cityId: string;
  city: string;
  country: string;
  dateIso: string;
  headlineBadge: string;
  note: string;
  photoUrl?: string;
}

const CITY_CARD_GRADIENTS: Record<string, string> = {
  nairobi: 'from-amber-700 via-orange-600 to-emerald-800',
  paris: 'from-rose-700 via-pink-600 to-indigo-900',
  tokyo: 'from-fuchsia-700 via-indigo-700 to-slate-900',
  dubai: 'from-amber-600 via-orange-500 to-sky-900',
  london: 'from-slate-700 via-indigo-800 to-rose-900',
  new_york: 'from-sky-700 via-blue-800 to-slate-950',
  zanzibar: 'from-teal-600 via-cyan-600 to-emerald-800',
};

export function TripCountdownMemoriesPanel({
  tripPlans,
  bookings,
  visitedPlaces,
  journalEntries = [],
  onSelectCity,
  onNavigateTab,
  onOpenBagTag,
}: TripCountdownMemoriesPanelProps) {
  const [copiedMemoryId, setCopiedMemoryId] = useState<string | null>(null);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const nowMs = Date.now();

  const upcomingCountdowns = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      city: string;
      cityId: string;
      dateIso: string;
      daysLeft: number;
      reminderHint: string;
    }> = [];

    for (const plan of tripPlans) {
      if (!plan.travelDate || plan.travelDate < todayIso) continue;
      const daysLeft = Math.max(
        0,
        Math.ceil((new Date(`${plan.travelDate}T08:00:00`).getTime() - nowMs) / 86400000)
      );
      items.push({
        id: `plan_${plan.id}`,
        title: plan.destinationName,
        city:
          GLOBAL_CITIES.find((c) => c.id === plan.cityId)?.city || plan.destinationName,
        cityId: plan.cityId,
        dateIso: plan.travelDate,
        daysLeft,
        reminderHint:
          daysLeft <= 2
            ? 'Final departure window: print Navia Bag Tag QR, check Travel Vault passes & daily Budget Guard.'
            : daysLeft <= 14
              ? 'Pre-trip prep: verify Traveler Trust Badge ID, download offline map pack & book airport ride.'
              : 'Early countdown: lock local photographer or flexible stay deal before peak week.',
      });
    }

    for (const b of bookings) {
      if (b.status === 'cancelled' || !b.checkInDate || b.checkInDate < todayIso) continue;
      if (items.some((i) => i.city.toLowerCase() === b.city.toLowerCase() && i.dateIso === b.checkInDate)) {
        continue;
      }
      const matchedCity = GLOBAL_CITIES.find(
        (c) => c.city.toLowerCase() === b.city.toLowerCase()
      );
      const daysLeft = Math.max(
        0,
        Math.ceil((new Date(`${b.checkInDate}T08:00:00`).getTime() - nowMs) / 86400000)
      );
      items.push({
        id: `bk_${b.id}`,
        title: b.itemTitle,
        city: b.city,
        cityId: matchedCity?.id || 'nairobi',
        dateIso: b.checkInDate,
        daysLeft,
        reminderHint:
          daysLeft <= 1
            ? `Check-in readiness: open Vault QR Pass (${b.bookingCode || 'confirmed'}) & arrival transfer.`
            : `Confirmed reservation in ${b.city} — ${daysLeft} day(s) to check-in.`,
      });
    }

    return items.sort((a, b) => a.daysLeft - b.daysLeft).slice(0, 3);
  }, [tripPlans, bookings, todayIso, nowMs]);

  const journalPhotosMap = useMemo(() => {
    const uid = auth.currentUser?.uid;
    return uid ? readLocalJournalPhotos(uid) : {};
  }, [journalEntries.length]);

  const memories = useMemo<FlashbackMemory[]>(() => {
    const out: FlashbackMemory[] = [];
    const today = new Date();
    const oneYearAgoTarget = new Date(today);
    oneYearAgoTarget.setFullYear(today.getFullYear() - 1);

    const checkAnniversaryBadge = (dateIso: string): string => {
      const dt = new Date(`${dateIso}T12:00:00`);
      if (Number.isNaN(dt.getTime())) return 'Trip Memory';
      const diffDays = Math.abs(
        Math.round((dt.getTime() - oneYearAgoTarget.getTime()) / 86400000)
      );
      if (diffDays <= 21) return 'One Year Ago Today';
      const daysSince = Math.round((today.getTime() - dt.getTime()) / 86400000);
      if (daysSince >= 330) {
        const yrs = Math.max(1, Math.round(daysSince / 365));
        return `${yrs} Year${yrs > 1 ? 's' : ''} Ago Flashback`;
      }
      if (daysSince >= 25) {
        return `${Math.round(daysSince / 30)} Month${Math.round(daysSince / 30) > 1 ? 's' : ''} Ago`;
      }
      return 'Recent Highlight';
    };

    for (const j of journalEntries) {
      if (!j.entryDate || j.entryDate > todayIso) continue;
      out.push({
        id: `mem_j_${j.id}`,
        title: j.title || j.placeName,
        cityId: j.cityId,
        city: j.city,
        country: j.country,
        dateIso: j.entryDate,
        headlineBadge: checkAnniversaryBadge(j.entryDate),
        note: j.caption,
        photoUrl: journalPhotosMap[j.id],
      });
    }

    for (const v of visitedPlaces) {
      if (!v.visitedDate || v.visitedDate > todayIso) continue;
      if (out.some((m) => m.title === v.placeName && m.dateIso === v.visitedDate)) continue;
      out.push({
        id: `mem_v_${v.id}`,
        title: v.placeName,
        cityId: v.cityId,
        city: v.city,
        country: v.country,
        dateIso: v.visitedDate,
        headlineBadge: checkAnniversaryBadge(v.visitedDate),
        note: v.reviewNote || `Rated ${v.rating}/5 in ${v.city}. Ready for a return visit?`,
      });
    }

    for (const b of bookings) {
      if (b.status === 'cancelled' || !b.checkInDate || b.checkInDate >= todayIso) continue;
      if (out.some((m) => m.city === b.city && m.dateIso === b.checkInDate)) continue;
      const matchedCity = GLOBAL_CITIES.find(
        (c) => c.city.toLowerCase() === b.city.toLowerCase()
      );
      out.push({
        id: `mem_b_${b.id}`,
        title: b.itemTitle,
        cityId: matchedCity?.id || 'nairobi',
        city: b.city,
        country: b.country,
        dateIso: b.checkInDate,
        headlineBadge: checkAnniversaryBadge(b.checkInDate),
        note: `${b.placeName} · Relive your trip or book your next chapter in ${b.city}.`,
      });
    }

    // Prioritize "One Year Ago Today" memories first
    return out
      .sort((a, b) => {
        const aOneYr = a.headlineBadge.includes('One Year Ago') ? 0 : 1;
        const bOneYr = b.headlineBadge.includes('One Year Ago') ? 0 : 1;
        if (aOneYr !== bOneYr) return aOneYr - bOneYr;
        return b.dateIso.localeCompare(a.dateIso);
      })
      .slice(0, 3);
  }, [visitedPlaces, journalEntries, journalPhotosMap, bookings, todayIso]);

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-orange-500" />
            <span>Trip Countdown &amp; &quot;One Year Ago Today&quot; Memories</span>
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Smart departure countdown checklists before takeoff, plus trip anniversary flashbacks that bring your best journeys back to life.
          </p>
        </div>
        {onOpenBagTag && (
          <button
            type="button"
            onClick={onOpenBagTag}
            className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 hover:border-orange-500/40 text-xs font-semibold text-neutral-800 dark:text-neutral-200 cursor-pointer"
          >
            Prep Navia Bag Tag QR
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left: Pre-Trip Countdowns & Reminders */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-4 space-y-2.5">
          <div className="text-xs font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
            <PlaneTakeoff className="w-4 h-4 text-orange-500" />
            <span>Upcoming Trip Countdowns ({upcomingCountdowns.length})</span>
          </div>

          {upcomingCountdowns.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-300 dark:border-neutral-800 p-4 text-xs text-neutral-500 space-y-2">
              <p>No upcoming departures scheduled yet. Save a destination plan or booking to activate departure reminders.</p>
              <button
                type="button"
                onClick={() => onNavigateTab('explore')}
                className="px-3 py-1.5 rounded-lg bg-orange-500 text-black text-xs font-bold cursor-pointer"
              >
                Plan Next Trip
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {upcomingCountdowns.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-neutral-950 dark:text-white">
                      {c.title} ({c.city})
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-orange-500/15 text-orange-700 dark:text-orange-300 text-[11px] font-bold">
                      {c.daysLeft === 0
                        ? 'Today!'
                        : c.daysLeft === 1
                          ? 'Tomorrow!'
                          : `T-${c.daysLeft} days`}
                    </span>
                  </div>
                  <div className="text-[11px] text-neutral-600 dark:text-neutral-400 flex items-start gap-1.5">
                    <BellRing className="w-3.5 h-3.5 text-orange-500 shrink-0 mt-0.5" />
                    <span>{c.reminderHint}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: One Year Ago Today & Past Trip Memories */}
        <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-4 space-y-2.5">
          <div className="text-xs font-bold text-neutral-900 dark:text-white flex items-center gap-1.5">
            <Heart className="w-4 h-4 text-rose-500" />
            <span>Memories &amp; Anniversaries ({memories.length})</span>
          </div>

          {memories.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-300 dark:border-neutral-800 p-4 text-xs text-neutral-500 space-y-2">
              <p>Log your past trips in History &amp; Ratings to unlock automatic &quot;One Year Ago Today&quot; anniversary flashbacks.</p>
              <button
                type="button"
                onClick={() => onNavigateTab('history')}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-bold cursor-pointer"
              >
                Open History &amp; Journal
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {memories.map((m) => {
                const gradient =
                  CITY_CARD_GRADIENTS[m.cityId] || 'from-teal-700 via-cyan-700 to-slate-900';
                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-hidden"
                  >
                    <div className="flex flex-col sm:flex-row">
                      {m.photoUrl ? (
                        <img
                          src={m.photoUrl}
                          alt={`${m.title} in ${m.city}`}
                          className="w-full sm:w-32 h-28 sm:h-auto object-cover shrink-0"
                        />
                      ) : (
                        <div
                          className={`w-full sm:w-32 h-24 sm:h-auto bg-gradient-to-br ${gradient} p-3 flex flex-col justify-between text-white shrink-0`}
                        >
                          <Camera className="w-4 h-4 opacity-85" />
                          <div>
                            <div className="text-[10px] font-mono uppercase opacity-80">
                              {m.dateIso}
                            </div>
                            <div className="text-xs font-bold leading-tight truncate">
                              {m.city}
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="p-3 flex-1 min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-xs text-neutral-950 dark:text-white truncate">
                            {m.title} · {m.city}, {m.country}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[10px] font-bold flex items-center gap-1 shrink-0">
                            <Sparkles className="w-3 h-3" />
                            {m.headlineBadge}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                          <span className="font-mono tabular-nums">{m.dateIso}</span> — {m.note}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectCity(m.cityId);
                              onNavigateTab('explore');
                            }}
                            className="px-2.5 py-1 rounded-md bg-orange-500 text-black text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Rebook {m.city}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const text = `${m.headlineBadge}: Remembering ${m.title} in ${m.city}, ${m.country} (${m.dateIso}) on NaviaGlobal!`;
                              void navigator.clipboard?.writeText(text);
                              setCopiedMemoryId(m.id);
                              setTimeout(() => setCopiedMemoryId(null), 2000);
                            }}
                            className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 flex items-center gap-1 cursor-pointer"
                          >
                            {copiedMemoryId === m.id ? (
                              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Share2 className="w-3 h-3" />
                            )}
                            <span>
                              {copiedMemoryId === m.id ? 'Memory Copied!' : 'Share Memory'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
