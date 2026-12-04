import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Compass,
  Edit3,
  History,
  MapPin,
  Plus,
  Search,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import {
  GLOBAL_CITIES,
  HOTEL_LISTINGS,
  POINTS_OF_INTEREST,
  STAY_LISTINGS,
} from '../data/globalData';
import type {
  BookingCategory,
  BookingRecord,
  OfflineSavedRoute,
  PassportStampRecord,
  TravelJournalEntryRecord,
  VisitedPlaceCategory,
  VisitedPlaceRecord,
} from '../types';
import { TravelJournalPanel } from './TravelJournalPanel';
import { TripCountdownMemoriesPanel } from './TripCountdownMemoriesPanel';
import type { AppTab, TripPlanRecord } from '../types';

interface VisitedPlacesHistoryProps {
  currentUserUid: string;
  selectedCityId: string;
  visitedPlaces: VisitedPlaceRecord[];
  bookings: BookingRecord[];
  tripPlans?: TripPlanRecord[];
  savedRoutes: OfflineSavedRoute[];
  journalEntries: TravelJournalEntryRecord[];
  passportStamps?: PassportStampRecord[];
  ecoCarbonSavedKg?: number;
  onSelectCity?: (cityId: string) => void;
  onNavigateTab?: (tab: AppTab) => void;
  onCreateJournalEntry: (payload: {
    id?: string;
    cityId: string;
    title: string;
    entryDate: string;
    sourceType: TravelJournalEntryRecord['sourceType'];
    placeName: string;
    caption: string;
    highlights: string;
    photoPresetKey: string;
    rating: number;
  }) => Promise<string | null>;
  onDeleteJournalEntry: (entryId: string) => Promise<void>;
  onCreateVisitedPlace: (payload: {
    placeName: string;
    category: VisitedPlaceCategory;
    cityId: string;
    visitedDate: string;
    rating: 1 | 2 | 3 | 4 | 5;
    reviewNote: string;
    wouldRecommend: boolean;
    bookingId?: string;
  }) => Promise<void>;
  onUpdateVisitedPlace: (
    visitId: string,
    patch: {
      placeName: string;
      category: VisitedPlaceCategory;
      cityId: string;
      visitedDate: string;
      rating: 1 | 2 | 3 | 4 | 5;
      reviewNote: string;
      wouldRecommend: boolean;
    }
  ) => Promise<void>;
  onDeleteVisitedPlace: (visitId: string) => Promise<void>;
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
}

const CATEGORY_OPTIONS: Array<{ id: VisitedPlaceCategory; label: string }> = [
  { id: 'hotel', label: 'Hotel & Resort' },
  { id: 'stay', label: 'Stay / Penthouse' },
  { id: 'landmark', label: 'Tourist Landmark' },
  { id: 'restaurant', label: 'Dining & Cafe' },
  { id: 'university', label: 'University / Campus' },
  { id: 'transit', label: 'Airport / Transit' },
  { id: 'other', label: 'Other Place' },
];

const RATING_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'Poor experience',
  2: 'Below average',
  3: 'Good visit',
  4: 'Very good',
  5: 'Exceptional place',
};

function mapBookingCategoryToVisited(cat: BookingCategory): VisitedPlaceCategory {
  if (cat === 'stay') return 'hotel';
  if (cat === 'taxi' || cat === 'car_hire' || cat === 'flight' || cat === 'helicopter') {
    return 'transit';
  }
  return 'other';
}

export function VisitedPlacesHistory({
  currentUserUid,
  selectedCityId,
  visitedPlaces,
  bookings,
  tripPlans = [],
  savedRoutes,
  journalEntries,
  passportStamps = [],
  ecoCarbonSavedKg = 0,
  onSelectCity,
  onNavigateTab,
  onCreateJournalEntry,
  onDeleteJournalEntry,
  onCreateVisitedPlace,
  onUpdateVisitedPlace,
  onDeleteVisitedPlace,
  onDirectionsTo,
}: VisitedPlacesHistoryProps) {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [subView, setSubView] = useState<'visits' | 'journal'>('visits');

  // Create form state
  const [formOpen, setFormOpen] = useState(true);
  const [formCityId, setFormCityId] = useState(selectedCityId);
  const [placeName, setPlaceName] = useState('');
  const [category, setCategory] = useState<VisitedPlaceCategory>('hotel');
  const [visitedDate, setVisitedDate] = useState(todayIso);
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [wouldRecommend, setWouldRecommend] = useState(true);
  const [reviewNote, setReviewNote] = useState('');
  const [linkedBookingId, setLinkedBookingId] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [formNotice, setFormNotice] = useState<string | null>(null);

  // Filter & sort state
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCityId, setFilterCityId] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<'all' | VisitedPlaceCategory>('all');
  const [minStars, setMinStars] = useState<0 | 3 | 4 | 5>(0);
  const [sortBy, setSortBy] = useState<'newest' | 'highest' | 'lowest'>('newest');

  // Inline Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPlaceName, setEditPlaceName] = useState('');
  const [editCategory, setEditCategory] = useState<VisitedPlaceCategory>('hotel');
  const [editCityId, setEditCityId] = useState(selectedCityId);
  const [editVisitedDate, setEditVisitedDate] = useState(todayIso);
  const [editRating, setEditRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [editRecommend, setEditRecommend] = useState(true);
  const [editNote, setEditNote] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    setFormCityId(selectedCityId);
  }, [selectedCityId]);

  // Suggestions for quick-picking known places in the chosen city
  const cityPlaceSuggestions = useMemo(() => {
    const hotels = HOTEL_LISTINGS.filter((h) => h.cityId === formCityId).map((h) => ({
      label: `${h.name} (Hotel)`,
      name: h.name,
      category: 'hotel' as VisitedPlaceCategory,
    }));
    const stays = STAY_LISTINGS.filter((s) => s.cityId === formCityId).map((s) => ({
      label: `${s.title} (${s.subtype})`,
      name: s.title,
      category: (s.subtype === 'Hotel' ? 'hotel' : 'stay') as VisitedPlaceCategory,
    }));
    const pois = POINTS_OF_INTEREST.filter((p) => p.cityId === formCityId).map((p) => ({
      label: `${p.name} (${p.categoryLabel})`,
      name: p.name,
      category: (p.kind === 'education' ? 'university' : 'landmark') as VisitedPlaceCategory,
    }));
    return [...hotels, ...stays, ...pois];
  }, [formCityId]);

  const unreviewedBookings = useMemo(() => {
    const ratedBookingIds = new Set(
      visitedPlaces.map((v) => v.bookingId).filter((id): id is string => Boolean(id))
    );
    return bookings.filter((b) => !ratedBookingIds.has(b.id));
  }, [bookings, visitedPlaces]);

  const stats = useMemo(() => {
    const totalVisits = visitedPlaces.length;
    const uniqueCities = new Set(visitedPlaces.map((v) => v.cityId)).size;
    const avgRating =
      totalVisits > 0
        ? visitedPlaces.reduce((sum, v) => sum + v.rating, 0) / totalVisits
        : 0;
    const recommendedCount = visitedPlaces.filter((v) => v.wouldRecommend).length;
    return {
      totalVisits,
      uniqueCities,
      avgRating,
      recommendedCount,
      pendingFromBookings: unreviewedBookings.length,
    };
  }, [visitedPlaces, unreviewedBookings]);

  const filteredVisits = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = visitedPlaces.filter((v) => {
      if (filterCityId !== 'all' && v.cityId !== filterCityId) return false;
      if (filterCategory !== 'all' && v.category !== filterCategory) return false;
      if (minStars > 0 && v.rating < minStars) return false;
      if (q) {
        return (
          v.placeName.toLowerCase().includes(q) ||
          v.city.toLowerCase().includes(q) ||
          v.country.toLowerCase().includes(q) ||
          (v.reviewNote || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'highest') {
      sorted.sort((a, b) => b.rating - a.rating || b.createdAtMs - a.createdAtMs);
    } else if (sortBy === 'lowest') {
      sorted.sort((a, b) => a.rating - b.rating || b.createdAtMs - a.createdAtMs);
    } else {
      sorted.sort((a, b) => b.visitedDate.localeCompare(a.visitedDate) || b.createdAtMs - a.createdAtMs);
    }
    return sorted;
  }, [visitedPlaces, filterCityId, filterCategory, minStars, searchTerm, sortBy]);

  const prefillFromBooking = (b: BookingRecord) => {
    const matchedCity = GLOBAL_CITIES.find(
      (c) => c.city.toLowerCase() === b.city.toLowerCase()
    );
    setFormCityId(matchedCity?.id || selectedCityId);
    setPlaceName(b.itemTitle);
    setCategory(mapBookingCategoryToVisited(b.category));
    setVisitedDate(b.checkInDate || todayIso);
    setRating(5);
    setWouldRecommend(true);
    setReviewNote('');
    setLinkedBookingId(b.id);
    setFormOpen(true);
    setFormNotice(`Ready to rate your booked visit: ${b.itemTitle}`);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPlace = placeName.trim();
    if (!cleanPlace) return;
    setSubmitting(true);
    setFormNotice(null);
    try {
      await onCreateVisitedPlace({
        placeName: cleanPlace,
        category,
        cityId: formCityId,
        visitedDate,
        rating,
        reviewNote: reviewNote.trim(),
        wouldRecommend,
        bookingId: linkedBookingId,
      });
      setPlaceName('');
      setReviewNote('');
      setLinkedBookingId(undefined);
      setRating(5);
      setWouldRecommend(true);
      setFormNotice(`Saved "${cleanPlace}" (${rating}/5 stars) to your visited history.`);
    } finally {
      setSubmitting(false);
    }
  };

  const startEditing = (v: VisitedPlaceRecord) => {
    setEditingId(v.id);
    setEditPlaceName(v.placeName);
    setEditCategory(v.category);
    setEditCityId(v.cityId);
    setEditVisitedDate(v.visitedDate);
    setEditRating(v.rating);
    setEditRecommend(v.wouldRecommend);
    setEditNote(v.reviewNote || '');
  };

  const handleSaveEdit = async (visitId: string) => {
    const cleanPlace = editPlaceName.trim();
    if (!cleanPlace) return;
    setSavingEdit(true);
    try {
      await onUpdateVisitedPlace(visitId, {
        placeName: cleanPlace,
        category: editCategory,
        cityId: editCityId,
        visitedDate: editVisitedDate,
        rating: editRating,
        reviewNote: editNote.trim(),
        wouldRecommend: editRecommend,
      });
      setEditingId(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const resolvePlaceCoords = (v: VisitedPlaceRecord): { lat: number; lng: number } => {
    const q = v.placeName.toLowerCase();
    const matchedHotel = HOTEL_LISTINGS.find((h) => q.includes(h.name.toLowerCase()));
    if (matchedHotel) return matchedHotel.coordinates;
    const matchedStay = STAY_LISTINGS.find((s) => q.includes(s.title.toLowerCase()));
    if (matchedStay) return matchedStay.coordinates;
    const matchedPoi = POINTS_OF_INTEREST.find((p) => q.includes(p.name.toLowerCase()));
    if (matchedPoi) return matchedPoi.coordinates;
    const cityObj = GLOBAL_CITIES.find((c) => c.id === v.cityId) || GLOBAL_CITIES[0];
    return cityObj.center;
  };

  const getCategoryLabel = (cat: VisitedPlaceCategory) =>
    CATEGORY_OPTIONS.find((c) => c.id === cat)?.label || 'Place';

  return (
    <div className="space-y-6">
      <TripCountdownMemoriesPanel
        tripPlans={tripPlans}
        bookings={bookings}
        visitedPlaces={visitedPlaces}
        journalEntries={journalEntries}
        onSelectCity={onSelectCity || (() => {})}
        onNavigateTab={onNavigateTab || (() => {})}
      />

      {/* Top Segmented Toggle: Visited Places Log | Automated Travel Journal */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
          <button
            type="button"
            onClick={() => setSubView('visits')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subView === 'visits'
                ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5 text-orange-500" />
            <span>Visited Places &amp; Ratings ({visitedPlaces.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('journal')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subView === 'journal'
                ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-orange-500" />
            <span>
              Auto Travel Journal &amp; Postcard
              {journalEntries.length > 0 ? ` (${journalEntries.length})` : ''}
            </span>
          </button>
        </div>
        <span className="text-xs text-neutral-500 dark:text-neutral-400">
          Auto-compiles rated visits, confirmed stays, and saved GPS routes
        </span>
      </div>

      {subView === 'journal' ? (
        <TravelJournalPanel
          currentUserUid={currentUserUid}
          selectedCityId={selectedCityId}
          journalEntries={journalEntries}
          visitedPlaces={visitedPlaces}
          bookings={bookings}
          savedRoutes={savedRoutes}
          passportStamps={passportStamps}
          ecoCarbonSavedKg={ecoCarbonSavedKg}
          onCreateJournalEntry={onCreateJournalEntry}
          onDeleteJournalEntry={onDeleteJournalEntry}
        />
      ) : (
        <>
          {/* Header & Summary KPI Strip */}
          <section className="p-5 sm:p-6 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center text-white shrink-0 shadow-xs">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-2xl font-bold text-neutral-950 dark:text-white">
                    History of Places Visited &amp; Ratings
                  </h2>
                  <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400">
                    Keep a verified personal log of hotels, stays, landmarks, campuses, and trips visited—with your 1–5 star ratings and notes.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setFormOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {formOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                <span>{formOpen ? 'Hide Rating Form' : 'Log & Rate a Place'}</span>
              </button>
            </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-neutral-100 dark:border-orange-500/15">
          <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Places Logged</div>
            <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
              {stats.totalVisits}
            </div>
          </div>
          <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Cities Visited</div>
            <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
              {stats.uniqueCities}
            </div>
          </div>
          <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Average Star Rating</div>
            <div className="font-mono text-2xl font-bold text-orange-600 dark:text-orange-400 tabular-nums mt-0.5 flex items-center gap-1.5">
              <span>{stats.totalVisits > 0 ? stats.avgRating.toFixed(1) : '—'}</span>
              <Star className="w-4 h-4 text-orange-500 fill-orange-500" />
            </div>
          </div>
          <div className="p-3.5 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60">
            <div className="text-xs text-neutral-500 dark:text-neutral-400">Awaiting Your Rating</div>
            <div className="font-mono text-2xl font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
              {stats.pendingFromBookings}
            </div>
          </div>
        </div>
      </section>

      {/* Bookings Ready to Mark Visited & Rate */}
      {unreviewedBookings.length > 0 && (
        <section className="p-5 rounded-xl border border-orange-300/80 dark:border-orange-500/30 bg-orange-50/60 dark:bg-orange-950/20 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                Recent Bookings Ready to Rate ({unreviewedBookings.length})
              </h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                Record your experience for stays, hotels, rides, or flights you booked on NaviaGlobal.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {unreviewedBookings.slice(0, 6).map((b) => (
              <div
                key={b.id}
                className="p-3.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-neutral-950 dark:text-neutral-100 truncate">
                    {b.itemTitle}
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                    {b.city}, {b.country} · {b.checkInDate}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => prefillFromBooking(b)}
                  className="px-3 py-1.5 rounded-md bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Rate Visit
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Log & Rate a Visited Place Form */}
      {formOpen && (
        <section className="p-5 sm:p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
              {linkedBookingId ? 'Rate Your Booked Visit' : 'Log a Place Visited & Leave a Rating'}
            </h3>
            {linkedBookingId && (
              <button
                type="button"
                onClick={() => setLinkedBookingId(undefined)}
                className="text-xs text-neutral-500 hover:underline cursor-pointer"
              >
                Clear booking link
              </button>
            )}
          </div>

          {formNotice && (
            <div className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/35 text-xs text-emerald-900 dark:text-emerald-200">
              {formNotice}
            </div>
          )}

          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                  Destination City
                </label>
                <select
                  value={formCityId}
                  onChange={(e) => setFormCityId(e.target.value)}
                  aria-label="Visited city"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
                >
                  {GLOBAL_CITIES.map((c) => (
                    <option key={c.id} value={c.id} className="bg-white dark:bg-neutral-950">
                      {c.city}, {c.country}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                  Quick-Pick Known Place (Optional)
                </label>
                <select
                  value=""
                  onChange={(e) => {
                    const picked = cityPlaceSuggestions.find((s) => s.name === e.target.value);
                    if (picked) {
                      setPlaceName(picked.name);
                      setCategory(picked.category);
                    }
                  }}
                  aria-label="Quick-pick a known place"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
                >
                  <option value="" className="bg-white dark:bg-neutral-950">
                    Choose curated hotel, site or campus...
                  </option>
                  {cityPlaceSuggestions.map((s) => (
                    <option key={s.name} value={s.name} className="bg-white dark:bg-neutral-950">
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                  Place Name
                </label>
                <input
                  type="text"
                  value={placeName}
                  onChange={(e) => setPlaceName(e.target.value)}
                  maxLength={140}
                  required
                  placeholder="e.g. Nairobi Serena Grand Hotel"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as VisitedPlaceCategory)}
                    aria-label="Place category"
                    className="w-full px-2.5 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
                  >
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id} className="bg-white dark:bg-neutral-950">
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                    Visit Date
                  </label>
                  <input
                    type="date"
                    value={visitedDate}
                    onChange={(e) => setVisitedDate(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                  />
                </div>
              </div>
            </div>

            {/* Star Rating & Recommendation Row */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Your Rating:
                </span>
                <div className="inline-flex items-center gap-1" role="radiogroup" aria-label="Star rating">
                  {([1, 2, 3, 4, 5] as const).map((starVal) => (
                    <button
                      key={starVal}
                      type="button"
                      onClick={() => setRating(starVal)}
                      aria-label={`Rate ${starVal} out of 5 stars`}
                      aria-checked={rating === starVal}
                      className="p-1 rounded hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer transition-transform active:scale-95"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          starVal <= rating
                            ? 'text-orange-500 fill-orange-500'
                            : 'text-neutral-300 dark:text-neutral-700'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <span className="text-xs font-mono font-semibold text-orange-600 dark:text-orange-400 tabular-nums">
                  {rating}/5 · {RATING_LABELS[rating]}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWouldRecommend(true)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    wouldRecommend
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  <ThumbsUp className="w-3.5 h-3.5" />
                  <span>Recommend</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWouldRecommend(false)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    !wouldRecommend
                      ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                      : 'border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400'
                  }`}
                >
                  <ThumbsDown className="w-3.5 h-3.5" />
                  <span>Skip Next Time</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Review &amp; Memory Notes (Optional)
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <textarea
                  rows={2}
                  maxLength={600}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Share highlights, service quality, tips for future visits..."
                  className="flex-1 px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                />
                <button
                  type="submit"
                  disabled={submitting || !placeName.trim()}
                  className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap self-end sm:self-stretch"
                >
                  {submitting ? 'Saving Visit...' : 'Save Visit & Rating'}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Visited History Ledger & Filter Controls */}
      <section className="p-5 sm:p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search visited places, notes..."
                className="pl-9 pr-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 w-56"
              />
            </div>

            <select
              value={filterCityId}
              onChange={(e) => setFilterCityId(e.target.value)}
              aria-label="Filter history by city"
              className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-800 dark:text-neutral-200 cursor-pointer"
            >
              <option value="all" className="bg-white dark:bg-neutral-950">
                All Cities
              </option>
              {GLOBAL_CITIES.map((c) => (
                <option key={c.id} value={c.id} className="bg-white dark:bg-neutral-950">
                  {c.city}
                </option>
              ))}
            </select>

            <select
              value={minStars}
              onChange={(e) => setMinStars(Number(e.target.value) as 0 | 3 | 4 | 5)}
              aria-label="Filter by minimum rating"
              className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-800 dark:text-neutral-200 cursor-pointer"
            >
              <option value={0} className="bg-white dark:bg-neutral-950">
                All Star Ratings
              </option>
              <option value={5} className="bg-white dark:bg-neutral-950">
                5 Stars Only
              </option>
              <option value={4} className="bg-white dark:bg-neutral-950">
                4+ Stars
              </option>
              <option value={3} className="bg-white dark:bg-neutral-950">
                3+ Stars
              </option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'highest' | 'lowest')}
              aria-label="Sort visited places"
              className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-800 dark:text-neutral-200 cursor-pointer"
            >
              <option value="newest" className="bg-white dark:bg-neutral-950">
                Sort: Most Recent Visit
              </option>
              <option value="highest" className="bg-white dark:bg-neutral-950">
                Sort: Highest Rated
              </option>
              <option value="lowest" className="bg-white dark:bg-neutral-950">
                Sort: Lowest Rated
              </option>
            </select>
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setFilterCategory('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
              filterCategory === 'all'
                ? 'bg-orange-600 text-white'
                : 'border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-300'
            }`}
          >
            All Categories
          </button>
          {CATEGORY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilterCategory(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                filterCategory === opt.id
                  ? 'bg-orange-600 text-white'
                  : 'border border-neutral-200 dark:border-orange-500/20 text-neutral-700 dark:text-neutral-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* History Items */}
        {filteredVisits.length === 0 ? (
          <div className="py-10 text-center space-y-3 border-t border-neutral-100 dark:border-orange-500/15">
            <MapPin className="w-7 h-7 text-orange-500 mx-auto" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                {visitedPlaces.length === 0
                  ? 'No visited places logged yet'
                  : 'No places matched your current filters'}
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {visitedPlaces.length === 0
                  ? 'Log a hotel, landmark, university, or booked reservation above to track your travel history and ratings.'
                  : 'Reset filters to inspect all logged visits and ratings.'}
              </p>
            </div>
            {visitedPlaces.length === 0 ? (
              <button
                type="button"
                onClick={() => setFormOpen(true)}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
              >
                Log First Visited Place
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setFilterCityId('all');
                  setFilterCategory('all');
                  setMinStars(0);
                }}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
              >
                Reset History Filters
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-orange-500/15">
            {filteredVisits.map((visit) => {
              const isEditing = editingId === visit.id;

              return (
                <article key={visit.id} className="py-4 first:pt-1 last:pb-0 space-y-3">
                  {isEditing ? (
                    <div className="p-4 rounded-xl border border-orange-300 dark:border-orange-500/35 bg-neutral-50 dark:bg-black space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <input
                          type="text"
                          value={editPlaceName}
                          onChange={(e) => setEditPlaceName(e.target.value)}
                          maxLength={140}
                          aria-label="Edit place name"
                          className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
                        />
                        <select
                          value={editCityId}
                          onChange={(e) => setEditCityId(e.target.value)}
                          aria-label="Edit city"
                          className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
                        >
                          {GLOBAL_CITIES.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.city}, {c.country}
                            </option>
                          ))}
                        </select>
                        <select
                          value={editCategory}
                          onChange={(e) =>
                            setEditCategory(e.target.value as VisitedPlaceCategory)
                          }
                          aria-label="Edit category"
                          className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
                        >
                          {CATEGORY_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="date"
                          value={editVisitedDate}
                          onChange={(e) => setEditVisitedDate(e.target.value)}
                          aria-label="Edit visited date"
                          className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="inline-flex items-center gap-1">
                          {([1, 2, 3, 4, 5] as const).map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setEditRating(s)}
                              aria-label={`Set rating to ${s}`}
                              className="p-1 cursor-pointer"
                            >
                              <Star
                                className={`w-5 h-5 ${
                                  s <= editRating
                                    ? 'text-orange-500 fill-orange-500'
                                    : 'text-neutral-300 dark:text-neutral-700'
                                }`}
                              />
                            </button>
                          ))}
                          <span className="ml-2 text-xs font-mono text-orange-600 dark:text-orange-400">
                            {editRating}/5
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setEditRecommend((prev) => !prev)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md border text-xs font-medium cursor-pointer ${
                            editRecommend
                              ? 'border-emerald-500 text-emerald-700 dark:text-emerald-300'
                              : 'border-red-500 text-red-700 dark:text-red-300'
                          }`}
                        >
                          {editRecommend ? (
                            <>
                              <ThumbsUp className="w-3.5 h-3.5" />
                              <span>Recommend</span>
                            </>
                          ) : (
                            <>
                              <ThumbsDown className="w-3.5 h-3.5" />
                              <span>Skip Next Time</span>
                            </>
                          )}
                        </button>
                      </div>

                      <textarea
                        rows={2}
                        maxLength={600}
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        placeholder="Update review note..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
                      />

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit || !editPlaceName.trim()}
                          onClick={() => void handleSaveEdit(visit.id)}
                          className="px-3.5 py-1.5 text-xs rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
                        >
                          {savingEdit ? 'Saving...' : 'Save Changes'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                          <span>{getCategoryLabel(visit.category)}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {visit.city}, {visit.country}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Calendar className="w-3 h-3 text-orange-500" />
                            Visited {visit.visitedDate}
                          </span>
                          {visit.bookingId && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-orange-600 dark:text-orange-400 font-medium">
                                Verified Booking
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <h4 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                            {visit.placeName}
                          </h4>
                          <div
                            className="inline-flex items-center gap-0.5"
                            aria-label={`${visit.rating} out of 5 stars`}
                          >
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`w-3.5 h-3.5 ${
                                  s <= visit.rating
                                    ? 'text-orange-500 fill-orange-500'
                                    : 'text-neutral-300 dark:text-neutral-700'
                                }`}
                              />
                            ))}
                            <span className="ml-1.5 font-mono text-xs font-semibold text-neutral-800 dark:text-neutral-200 tabular-nums">
                              {visit.rating}.0/5
                            </span>
                          </div>
                          <span
                            className={`text-xs font-medium ${
                              visit.wouldRecommend
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {visit.wouldRecommend ? 'Recommended' : 'Would not revisit'}
                          </span>
                        </div>

                        {visit.reviewNote && (
                          <p className="text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed max-w-3xl">
                            {visit.reviewNote}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onDirectionsTo(visit.placeName, resolvePlaceCoords(visit))
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5" />
                          <span>Map</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditing(visit)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteVisitedPlace(visit.id)}
                          aria-label={`Delete ${visit.placeName}`}
                          className="p-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-neutral-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
}
