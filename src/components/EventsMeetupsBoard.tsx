import { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Compass,
  MapPin,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import { CURATED_LOCAL_EVENTS } from '../data/fieldToolkitData';
import type {
  LocalEventRecord,
  LocalEventRsvpRecord,
  LocalEventType,
} from '../types';

export const CURATED_RSVP_STORAGE_PREFIX = 'vg_curated_event_rsvps_v1_';

export function readCuratedEventRsvps(uid: string): string[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = localStorage.getItem(`${CURATED_RSVP_STORAGE_PREFIX}${uid}`);
    const parsed = raw ? (JSON.parse(raw) as string[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeCuratedEventRsvps(uid: string, eventIds: string[]) {
  if (typeof window === 'undefined' || !uid) return;
  try {
    localStorage.setItem(`${CURATED_RSVP_STORAGE_PREFIX}${uid}`, JSON.stringify(eventIds));
  } catch {
    // Ignore storage quota issues
  }
}

interface EventsMeetupsBoardProps {
  selectedCityId: string;
  currentUserUid: string;
  isAdmin: boolean;
  customEvents: LocalEventRecord[];
  rsvps: LocalEventRsvpRecord[];
  onCreateEvent: (payload: {
    cityId: string;
    eventType: LocalEventType;
    title: string;
    description: string;
    meetingSpot: string;
    dateLabel: string;
    timeLabel: string;
    maxAttendees: number;
    isFree: boolean;
    soloSafeVerified: boolean;
  }) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onToggleRsvp: (event: LocalEventRecord, currentlyGoing: boolean) => Promise<void>;
  onDirectionsTo?: (label: string, coords: { lat: number; lng: number }) => void;
}

const EVENT_TYPE_LABELS: Record<LocalEventType, string> = {
  walking_tour: 'Free Walking Tour',
  festival: 'Pop-Up Festival',
  solo_meetup: 'Solo Traveler Meetup',
  cultural: 'Cultural Gathering',
};

export function EventsMeetupsBoard({
  selectedCityId,
  currentUserUid,
  isAdmin,
  customEvents,
  rsvps,
  onCreateEvent,
  onDeleteEvent,
  onToggleRsvp,
  onDirectionsTo,
}: EventsMeetupsBoardProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [cityScope, setCityScope] = useState<'active' | 'all'>('active');
  const [typeFilter, setTypeFilter] = useState<'all' | LocalEventType>('all');
  const [scheduleFilter, setScheduleFilter] = useState<'all' | 'morning' | 'afternoon' | 'evening'>('all');
  const [soloSafeOnly, setSoloSafeOnly] = useState(false);
  const [curatedJoinedIds, setCuratedJoinedIds] = useState<string[]>(() =>
    readCuratedEventRsvps(currentUserUid)
  );

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [eventType, setEventType] = useState<LocalEventType>('solo_meetup');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [meetingSpot, setMeetingSpot] = useState('');
  const [dateLabel, setDateLabel] = useState('Tomorrow');
  const [timeLabel, setTimeLabel] = useState('10:00 AM');
  const [maxAttendees, setMaxAttendees] = useState('15');
  const [isFree, setIsFree] = useState(true);
  const [soloSafeVerified, setSoloSafeVerified] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const visibleEvents = useMemo(() => {
    const merged = [...customEvents, ...CURATED_LOCAL_EVENTS];
    return merged.filter((ev) => {
      if (cityScope === 'active' && ev.cityId !== selectedCityId) return false;
      if (typeFilter !== 'all' && ev.eventType !== typeFilter) return false;
      if (soloSafeOnly && !ev.soloSafeVerified) return false;
      if (scheduleFilter !== 'all') {
        const lowerTime = ev.timeLabel.toLowerCase();
        const isEvening = lowerTime.includes('pm') && /^(0?[5-9]|1[0-1])/.test(lowerTime);
        const isAfternoon = lowerTime.includes('pm') && !isEvening;
        const isMorning = lowerTime.includes('am') || (!lowerTime.includes('pm') && Number.parseInt(lowerTime, 10) < 12);
        if (scheduleFilter === 'morning' && !isMorning) return false;
        if (scheduleFilter === 'afternoon' && !isAfternoon) return false;
        if (scheduleFilter === 'evening' && !isEvening) return false;
      }
      return true;
    });
  }, [customEvents, cityScope, selectedCityId, typeFilter, soloSafeOnly, scheduleFilter]);

  const handlePostEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || !meetingSpot.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onCreateEvent({
        cityId: selectedCityId,
        eventType,
        title: title.trim(),
        description: description.trim(),
        meetingSpot: meetingSpot.trim(),
        dateLabel: dateLabel.trim() || 'Upcoming',
        timeLabel: timeLabel.trim() || '10:00 AM',
        maxAttendees: Math.max(2, Math.min(500, Number(maxAttendees) || 15)),
        isFree,
        soloSafeVerified,
      });
      setTitle('');
      setDescription('');
      setMeetingSpot('');
      setComposerOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRsvpClick = async (ev: LocalEventRecord, isGoing: boolean) => {
    if (ev.isCurated) {
      const next = isGoing
        ? curatedJoinedIds.filter((id) => id !== ev.id)
        : [...curatedJoinedIds, ev.id];
      setCuratedJoinedIds(next);
      writeCuratedEventRsvps(currentUserUid, next);
      return;
    }
    await onToggleRsvp(ev, isGoing);
  };

  return (
    <div className="space-y-5">
      {/* Filter & Post Toolbar */}
      <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <Calendar className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            <span>Local Events, Walking Tours &amp; Solo Meetups</span>
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Live pop-up festivals, free guided walks, and public-venue solo traveler meetups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
            <button
              type="button"
              onClick={() => setCityScope('active')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                cityScope === 'active'
                  ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {activeCity.city} Only
            </button>
            <button
              type="button"
              onClick={() => setCityScope('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                cityScope === 'all'
                  ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              All 8 Hubs
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSoloSafeOnly((v) => !v)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap cursor-pointer ${
              soloSafeOnly
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-300'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{soloSafeOnly ? 'Vetted Guides & Solo-Safe' : 'Vetted & Solo-Safe'}</span>
          </button>

          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Host Meetup / Tour</span>
          </button>
        </div>
      </div>

      {/* Category & Schedule Matcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 w-fit">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
              typeFilter === 'all'
                ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400'
            }`}
          >
            All Events
          </button>
          {(Object.entries(EVENT_TYPE_LABELS) as Array<[LocalEventType, string]>).map(
            ([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTypeFilter(k)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  typeFilter === k
                    ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {lbl}
              </button>
            )
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 text-xs">
          {(
            [
              { id: 'all', label: 'Any Time' },
              { id: 'morning', label: 'Morning' },
              { id: 'afternoon', label: 'Afternoon' },
              { id: 'evening', label: 'Evening' },
            ] as const
          ).map((slot) => (
            <button
              key={slot.id}
              type="button"
              onClick={() => setScheduleFilter(slot.id)}
              className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                scheduleFilter === slot.id
                  ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400'
              }`}
            >
              {slot.label}
            </button>
          ))}
        </div>
      </div>

      {/* Host Event Form */}
      {composerOpen && (
        <form
          onSubmit={handlePostEvent}
          className="p-5 rounded-xl border border-orange-300 dark:border-orange-500/30 bg-white/95 dark:bg-neutral-950 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
              Publish Local Event or Solo Traveler Meetup · {activeCity.city}
            </h4>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-neutral-500 mb-1">Event Type</label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as LocalEventType)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              >
                {Object.entries(EVENT_TYPE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">Date</label>
              <input
                type="text"
                required
                value={dateLabel}
                onChange={(e) => setDateLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">Start Time</label>
              <input
                type="text"
                required
                value={timeLabel}
                onChange={(e) => setTimeLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">Group Cap</label>
              <input
                type="number"
                min={2}
                max={200}
                value={maxAttendees}
                onChange={(e) => setMaxAttendees(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Event title (e.g. Saturday Morning Art Walk)"
              className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
            />
            <input
              type="text"
              required
              value={meetingSpot}
              onChange={(e) => setMeetingSpot(e.target.value)}
              placeholder="Well-lit public meeting spot (e.g. Main Station Clock)"
              className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
            />
          </div>
          <textarea
            required
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe itinerary, language, and safety expectations for attendees..."
            className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFree}
                  onChange={(e) => setIsFree(e.target.checked)}
                />
                <span>Free / Tip-Optional Event</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={soloSafeVerified}
                  onChange={(e) => setSoloSafeVerified(e.target.checked)}
                />
                <span>Public-Venue Solo-Safe Meetup</span>
              </label>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
            >
              {submitting ? 'Publishing...' : 'Publish Event'}
            </button>
          </div>
        </form>
      )}

      {/* Event Feed Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visibleEvents.map((ev) => {
          const eventRsvps = rsvps.filter((r) => r.eventId === ev.id);
          const isGoing = ev.isCurated
            ? curatedJoinedIds.includes(ev.id)
            : eventRsvps.some((r) => r.uid === currentUserUid);
          const attendeeCount = ev.isCurated
            ? (isGoing ? 5 : 4)
            : eventRsvps.length;
          const canDelete =
            !ev.isCurated && (ev.authorUid === currentUserUid || isAdmin);

          return (
            <article
              key={ev.id}
              className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                  <span>
                    <strong className="text-orange-600 dark:text-orange-400">
                      {EVENT_TYPE_LABELS[ev.eventType]}
                    </strong>{' '}
                    · {ev.city} · {ev.dateLabel} at {ev.timeLabel}
                  </span>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => void onDeleteEvent(ev.id)}
                      className="text-neutral-400 hover:text-red-500 cursor-pointer"
                      aria-label="Delete event"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <h4 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                  {ev.title}
                </h4>

                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {ev.description}
                </p>

                <div className="text-xs text-neutral-700 dark:text-neutral-200 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                  <span>Meet at {ev.meetingSpot}</span>
                </div>

                <div className="text-[11px] text-neutral-500 dark:text-neutral-400 flex flex-wrap items-center gap-2">
                  <span>Hosted by {ev.authorName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ev.isFree ? 'Free Entry' : 'Ticketed'}</span>
                  {ev.soloSafeVerified && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold inline-flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" />
                        Solo-Safe Venue
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800 text-xs">
                <span className="font-mono tabular-nums text-neutral-600 dark:text-neutral-400 inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-orange-500" />
                  {attendeeCount}/{ev.maxAttendees} going
                </span>

                <div className="flex items-center gap-2">
                  {ev.coordinates && onDirectionsTo && (
                    <button
                      type="button"
                      onClick={() =>
                        onDirectionsTo(ev.meetingSpot, ev.coordinates!)
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-neutral-800 dark:text-neutral-200 font-semibold hover:border-orange-500 cursor-pointer"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>Map</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleRsvpClick(ev, isGoing)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap ${
                      isGoing
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-orange-600 hover:bg-orange-500 text-white'
                    }`}
                  >
                    {isGoing ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Joined</span>
                      </>
                    ) : (
                      <span>Join RSVP</span>
                    )}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
