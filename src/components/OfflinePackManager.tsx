import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileCheck2,
  HardDriveDownload,
  Headphones,
  MapPin,
  RefreshCw,
  Route,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { GEO_AUDIO_TOUR_STOPS, SMART_ITINERARY_CATALOG } from '../data/geoAudioToursData';
import {
  CURATED_WIFI_HOTSPOTS,
} from '../data/fieldToolkitData';
import { CITY_POWER_PROFILES } from '../data/discoveryPassportData';
import { FAIR_PRICE_SCAM_GUIDES } from '../data/phaseUpgradesData';
import { GLOBAL_CITIES, HOTEL_LISTINGS, POINTS_OF_INTEREST } from '../data/globalData';
import type { OfflineCityPackMeta, TravelDocumentRecord } from '../types';
import { OFFLINE_AUDIO_SCRIPTS_KEY } from './GeoAudioToursPanel';
import { SMART_ITINERARY_STORAGE_KEY } from './SmartItineraryBuilder';
import { OfflineBadge } from './OfflineBadge';

const OFFLINE_CITY_PACKS_KEY = 'vg_offline_city_packs_v1';

interface OfflinePackManagerProps {
  selectedCityId: string;
  isOnline: boolean;
  documents: TravelDocumentRecord[];
  onSelectCity: (cityId: string) => void;
}

export function OfflinePackManager({
  selectedCityId,
  isOnline,
  documents,
  onSelectCity,
}: OfflinePackManagerProps) {
  const [packs, setPacks] = useState<Record<string, OfflineCityPackMeta>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = localStorage.getItem(OFFLINE_CITY_PACKS_KEY);
      if (!raw) return {};
      return JSON.parse(raw) as Record<string, OfflineCityPackMeta>;
    } catch {
      return {};
    }
  });
  const [notice, setNotice] = useState<string | null>(null);

  const savePacksMap = (next: Record<string, OfflineCityPackMeta>) => {
    setPacks(next);
    try {
      localStorage.setItem(OFFLINE_CITY_PACKS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota error
    }
  };

  const handleDownloadCityBundle = (cityId: string) => {
    const cityObj = GLOBAL_CITIES.find((c) => c.id === cityId) || GLOBAL_CITIES[0];
    const cityPois = POINTS_OF_INTEREST.filter((p) => p.cityId === cityId);
    const cityHotels = HOTEL_LISTINGS.filter((h) => h.cityId === cityId);
    const cityWifis = CURATED_WIFI_HOTSPOTS.filter((w) => w.cityId === cityId);
    const cityAudio = GEO_AUDIO_TOUR_STOPS.filter((a) => a.cityId === cityId);
    const cityTickets = documents.filter(
      (d) =>
        d.city.toLowerCase().includes(cityObj.city.toLowerCase()) ||
        d.docType === 'passport_id' ||
        d.docType === 'travel_insurance'
    );
    const citySpots = SMART_ITINERARY_CATALOG.filter((s) => s.cityId === cityId);

    const cityPower = CITY_POWER_PROFILES[cityId];
    const cityFairPrices = FAIR_PRICE_SCAM_GUIDES.find((g) => g.cityId === cityId);

    const bundlePayload = {
      city: cityObj,
      powerProfile: cityPower,
      fairPriceGuide: cityFairPrices,
      emergencyDirectory: cityObj.emergency,
      localCustoms: cityObj.localCustoms,
      pois: cityPois,
      hotels: cityHotels,
      wifiHotspots: cityWifis,
      ticketsAndPasses: cityTickets,
      audioStops: cityAudio,
      itineraryCatalog: citySpots,
      savedAtMs: Date.now(),
    };

    try {
      localStorage.setItem(`vg_offline_bundle_${cityId}`, JSON.stringify(bundlePayload));
      // Ensure audio scripts cache is also updated for offline playback
      const existingAudioRaw = localStorage.getItem(OFFLINE_AUDIO_SCRIPTS_KEY);
      const existingAudio = existingAudioRaw
        ? (JSON.parse(existingAudioRaw) as { stopIds?: string[] })
        : {};
      const mergedAudioIds = Array.from(
        new Set([...(existingAudio.stopIds || []), ...cityAudio.map((a) => a.id)])
      );
      localStorage.setItem(
        OFFLINE_AUDIO_SCRIPTS_KEY,
        JSON.stringify({
          updatedAtMs: Date.now(),
          stopIds: mergedAudioIds,
        })
      );

      // Ensure smart itinerary snapshot exists for this city if not already cached
      const itinRaw = localStorage.getItem(SMART_ITINERARY_STORAGE_KEY);
      const itinMap = itinRaw ? (JSON.parse(itinRaw) as Record<string, unknown>) : {};
      if (!itinMap[cityId] && citySpots.length > 0) {
        itinMap[cityId] = {
          id: `it_${cityId}`,
          cityId,
          cityName: cityObj.city,
          dateIso: new Date().toISOString().slice(0, 10),
          startHour: 9,
          pace: 'balanced',
          interests: ['history', 'food', 'art'],
          weatherMode: 'clear',
          stops: citySpots.slice(0, 4).map((s, idx) => ({
            id: s.id,
            title: s.title,
            categoryLabel: s.categoryLabel,
            interest: s.interest,
            startHourDecimal: 9 + idx * 2,
            endHourDecimal: 10.5 + idx * 2,
            durationMins: s.durationMins,
            transitMinsFromPrev: 12,
            distanceKmFromPrev: 1.4,
            openWindowLabel: `${String(Math.floor(s.openHour)).padStart(2, '0')}:00–${String(Math.floor(s.closeHour)).padStart(2, '0')}:00`,
            isOutdoor: s.isOutdoor,
            skipTheLineTip: s.skipTheLineTip,
            coordinates: s.coordinates,
          })),
          updatedAtMs: Date.now(),
        };
        localStorage.setItem(SMART_ITINERARY_STORAGE_KEY, JSON.stringify(itinMap));
      }
    } catch {
      // Ignore quota errors
    }

    const bytes = new Blob([JSON.stringify(bundlePayload)]).size;
    const nextMeta: OfflineCityPackMeta = {
      cityId,
      cityName: cityObj.city,
      country: cityObj.country,
      cachedAtMs: Date.now(),
      mapPointsCount: cityPois.length + cityHotels.length + cityWifis.length,
      ticketsCount: cityTickets.length,
      itineraryStopsCount: citySpots.length,
      audioStopsCount: cityAudio.length,
      estimatedBytes: bytes,
    };

    savePacksMap({ ...packs, [cityId]: nextMeta });
    setNotice(
      `Cached ${cityObj.city} offline pack (${Math.max(1, Math.round(bytes / 1024))} KB): maps, ${cityTickets.length} passes, itinerary, and ${cityAudio.length} audio guides.`
    );
  };

  const handleRemoveCityBundle = (cityId: string) => {
    const next = { ...packs };
    delete next[cityId];
    savePacksMap(next);
    try {
      localStorage.removeItem(`vg_offline_bundle_${cityId}`);
    } catch {
      // Ignore
    }
    setNotice('Removed offline bundle from device storage.');
  };

  const totalBytes = useMemo(
    () =>
      Object.values(packs).reduce((acc, item) => acc + (item.estimatedBytes || 0), 0),
    [packs]
  );

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <section className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5" />
            <span>
              Offline-First Storage · {isOnline ? 'Connected (Ready to Sync)' : 'Offline Mode Active'}
            </span>
          </p>
          <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white mt-0.5">
            Offline City Bundles (Maps, Passes, Itineraries &amp; Audio)
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Save complete city data on-device for weak-signal parks, subways, or zero-roaming travel.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums text-xs">
          <div className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black">
            <span className="text-neutral-500">Cached: </span>
            <strong className="text-neutral-950 dark:text-white">
              {Object.keys(packs).length} cities · {Math.round(totalBytes / 1024)} KB
            </strong>
          </div>
          <button
            type="button"
            onClick={() => handleDownloadCityBundle(selectedCityId)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-sans font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <HardDriveDownload className="w-3.5 h-3.5" />
            <span>Cache Active City</span>
          </button>
        </div>
      </section>

      {notice && (
        <div className="p-3 rounded-xl border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* City Bundle Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {GLOBAL_CITIES.map((city) => {
          const cached = packs[city.id];
          const isSelected = city.id === selectedCityId;
          return (
            <div
              key={city.id}
              className={`p-4 rounded-xl border space-y-3 transition-colors ${
                isSelected
                  ? 'border-orange-500 bg-orange-50/50 dark:bg-orange-950/20'
                  : 'border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectCity(city.id)}
                    className="font-display text-base font-bold text-neutral-950 dark:text-white hover:text-orange-600 dark:hover:text-orange-400 cursor-pointer text-left"
                  >
                    {city.city}, {city.country}
                  </button>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {cached
                      ? `Synced ${new Date(cached.cachedAtMs).toLocaleDateString()} · ${Math.max(1, Math.round(cached.estimatedBytes / 1024))} KB offline`
                      : 'Not downloaded yet · Online connection needed for fresh tiles'}
                  </div>
                </div>
                {cached && <OfflineBadge label="Available Offline" />}
              </div>

              <div className="text-[11px] rounded-lg bg-neutral-50 dark:bg-black/60 border border-neutral-200/70 dark:border-neutral-800 px-2.5 py-2 text-neutral-700 dark:text-neutral-300 space-y-0.5">
                <div>
                  <strong>SOS:</strong> Police {city.emergency.police} · Amb {city.emergency.ambulance} · Plug{' '}
                  {CITY_POWER_PROFILES[city.id]?.plugTypes.split(' ')[1] || 'Universal'} ({CITY_POWER_PROFILES[city.id]?.voltage || '230V'})
                </div>
                <div className="truncate text-neutral-500 dark:text-neutral-400">
                  Etiquette: {city.localCustoms}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] text-neutral-600 dark:text-neutral-300 pt-1">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-orange-500" />
                  <span>
                    {cached
                      ? `${cached.mapPointsCount} Map Waypoints`
                      : 'Maps, Hotels & Wi-Fi'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-orange-500" />
                  <span>
                    {cached
                      ? `${cached.ticketsCount} Vault Passes`
                      : 'Tickets & Passes'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Route className="w-3.5 h-3.5 text-orange-500" />
                  <span>
                    {cached
                      ? `${cached.itineraryStopsCount} Itinerary Stops`
                      : 'Auto Itinerary'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Headphones className="w-3.5 h-3.5 text-orange-500" />
                  <span>
                    {cached
                      ? `${cached.audioStopsCount} Audio Guides`
                      : 'Audio Tour Scripts'}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <button
                  type="button"
                  onClick={() => handleDownloadCityBundle(city.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  {cached ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Refresh Offline Pack</span>
                    </>
                  ) : (
                    <>
                      <HardDriveDownload className="w-3.5 h-3.5" />
                      <span>Download Offline Pack</span>
                    </>
                  )}
                </button>

                {cached && (
                  <button
                    type="button"
                    onClick={() => handleRemoveCityBundle(city.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
