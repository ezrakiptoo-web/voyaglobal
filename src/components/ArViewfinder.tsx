import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Compass,
  Eye,
  EyeOff,
  History,
  Layers,
  LocateFixed,
  MapPin,
  Navigation,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import {
  AVIATION_LISTINGS,
  GLOBAL_CITIES,
  HOTEL_LISTINGS,
  POINTS_OF_INTEREST,
} from '../data/globalData';
import {
  AR_DINING_SPOTS,
  AR_HISTORICAL_RECONSTRUCTIONS,
  AR_VIRTUAL_SIGNAGE,
  type ArLandmarkCategory,
  type HistoricalArOverlay,
} from '../data/geoAudioToursData';
import { CURATED_WIFI_HOTSPOTS } from '../data/fieldToolkitData';
import {
  bearingDegrees,
  compassDirection,
  haversineDistanceKm,
} from '../utils/offlineMapPacks';

interface ArViewfinderProps {
  selectedCityId: string;
  onSelectCity?: (cityId: string) => void;
  onDirectionsTo: (label: string, coords: { lat: number; lng: number }) => void;
}

type ArLayerKind =
  | 'all'
  | 'history'
  | 'signage'
  | 'dining'
  | 'landmark'
  | 'transit'
  | 'hotel'
  | 'wifi';

type ComparisonMode = 'split' | 'blend';
type ArCategoryFilter = 'All' | ArLandmarkCategory;

const AR_CATEGORY_FILTERS: ArCategoryFilter[] = [
  'All',
  'Historical',
  'Cultural',
  'Architectural',
  'Natural',
];

function classifyPoiCategories(
  categoryLabel: string,
  description: string
): ArLandmarkCategory[] {
  const hay = `${categoryLabel} ${description}`.toLowerCase();
  const cats = new Set<ArLandmarkCategory>();
  if (/wildlife|park|nature|wonder|mountain|forest|garden|beach|waterfall|savanna|table/.test(hay)) {
    cats.add('Natural');
  }
  if (/historic|heritage|unesco|temple|castle|fortress|railway|imperial|1899|colonial|palace|medieval/.test(hay)) {
    cats.add('Historical');
  }
  if (/cultural|museum|art|temple|unesco|cuisine|market|library/.test(hay)) {
    cats.add('Cultural');
  }
  if (/architect|tower|bridge|cathedral|palace|station|terminal|university|castle|dome/.test(hay)) {
    cats.add('Architectural');
  }
  if (cats.size === 0) {
    cats.add('Historical');
    cats.add('Cultural');
  }
  return Array.from(cats);
}

function formatPhysicalDistance(distanceKm: number): string {
  if (!Number.isFinite(distanceKm)) return '—';
  if (distanceKm < 1) {
    return `${Math.max(10, Math.round(distanceKm * 1000))} m away`;
  }
  if (distanceKm < 100) {
    return `${distanceKm.toFixed(1)} km away`;
  }
  return `${Math.round(distanceKm).toLocaleString()} km away`;
}

interface SearchableHistoricalLandmark {
  id: string;
  cityId: string;
  cityName: string;
  country: string;
  title: string;
  eraLabel: string;
  establishedYear: string;
  categories: ArLandmarkCategory[];
  beforeSummary: string;
  nowSummary: string;
  historicalImageSrc: string;
  coordinates: { lat: number; lng: number };
  rating: number;
  searchText: string;
  sourceKind: 'archive' | 'poi';
}

interface SearchableLandmarkResult extends SearchableHistoricalLandmark {
  distanceKm: number;
  bearing: number;
}

interface ArTargetMarker {
  id: string;
  kind: Exclude<ArLayerKind, 'all'>;
  title: string;
  subtitle: string;
  rating: number;
  coords: { lat: number; lng: number };
  bearing: number;
  distanceKm: number;
  categories?: ArLandmarkCategory[];
  eraLabel?: string;
  establishedYear?: string;
  historicalImageSrc?: string;
  beforeSummary?: string;
  nowSummary?: string;
  cuisine?: string;
  waitMins?: number;
  signatureDish?: string;
  transitLine?: string;
}

const COMPASS_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function ArViewfinder({
  selectedCityId,
  onSelectCity,
  onDirectionsTo,
}: ArViewfinderProps) {
  const [localCityId, setLocalCityId] = useState(selectedCityId);

  useEffect(() => {
    setLocalCityId(selectedCityId);
  }, [selectedCityId]);

  const effectiveCityId = onSelectCity ? selectedCityId : localCityId;
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === effectiveCityId) || GLOBAL_CITIES[0];

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [headingDeg, setHeadingDeg] = useState(35);
  const [autoSensorLock, setAutoSensorLock] = useState(false);
  const [liveGpsCoords, setLiveGpsCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const userCoords = useMemo(
    () => liveGpsCoords ?? activeCity.center,
    [liveGpsCoords, activeCity.center]
  );
  const [gpsStatus, setGpsStatus] = useState<
    'city-center' | 'locating' | 'live-gps' | 'denied'
  >('city-center');
  const [gpsErrorMsg, setGpsErrorMsg] = useState<string | null>(null);
  const [layer, setLayer] = useState<ArLayerKind>('all');
  const [selectedMarker, setSelectedMarker] = useState<ArTargetMarker | null>(null);

  // Historical Photo Overlay Comparison State
  const [searchQuery, setSearchQuery] = useState('');
  const [landmarkCategory, setLandmarkCategory] = useState<ArCategoryFilter>('All');
  const [searchAllCities, setSearchAllCities] = useState(true);
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(true);
  const [activeHistoricalOverlay, setActiveHistoricalOverlay] =
    useState<HistoricalArOverlay | null>(() => {
      return (
        AR_HISTORICAL_RECONSTRUCTIONS.find((h) => h.cityId === effectiveCityId) ||
        AR_HISTORICAL_RECONSTRUCTIONS[0]
      );
    });
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('split');
  const [splitRevealPct, setSplitRevealPct] = useState(52);
  const [blendOpacityPct, setBlendOpacityPct] = useState(58);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);

  // Unified Searchable Landmark Database (Archival Reconstructions + Heritage POIs)
  const searchableLandmarks = useMemo<SearchableHistoricalLandmark[]>(() => {
    const cityLookup = new Map(GLOBAL_CITIES.map((c) => [c.id, c]));
    const archiveByCity = new Map(
      AR_HISTORICAL_RECONSTRUCTIONS.map((item) => [item.cityId, item])
    );

    const archiveItems: SearchableHistoricalLandmark[] =
      AR_HISTORICAL_RECONSTRUCTIONS.map((h) => ({
        id: h.id,
        cityId: h.cityId,
        cityName: h.cityName,
        country: h.country,
        title: h.title,
        eraLabel: h.eraLabel,
        establishedYear: h.establishedYear,
        categories: h.categories,
        beforeSummary: h.beforeSummary,
        nowSummary: h.nowSummary,
        historicalImageSrc: h.historicalImageSrc,
        coordinates: h.coordinates,
        rating: h.rating,
        searchText: [
          h.title,
          h.cityName,
          h.country,
          h.eraLabel,
          h.establishedYear,
          ...h.categories,
          ...h.eraTags,
        ]
          .join(' ')
          .toLowerCase(),
        sourceKind: 'archive',
      }));

    const poiItems: SearchableHistoricalLandmark[] = POINTS_OF_INTEREST.filter(
      (p) => p.kind === 'tourist_site'
    ).map((p) => {
      const city = cityLookup.get(p.cityId);
      const cityArchive = archiveByCity.get(p.cityId) || AR_HISTORICAL_RECONSTRUCTIONS[0];
      const categories = classifyPoiCategories(p.categoryLabel, p.description);
      return {
        id: `poi_hist_${p.id}`,
        cityId: p.cityId,
        cityName: city?.city || p.city,
        country: city?.country || p.country,
        title: p.name,
        eraLabel: `${p.categoryLabel} · ${cityArchive.eraLabel}`,
        establishedYear: cityArchive.establishedYear,
        categories,
        beforeSummary: `Archival context (${cityArchive.establishedYear}): ${cityArchive.beforeSummary}`,
        nowSummary: `${p.description} Hours: ${p.hours}.`,
        historicalImageSrc: cityArchive.historicalImageSrc,
        coordinates: p.coordinates,
        rating: 4.8,
        searchText: [
          p.name,
          p.categoryLabel,
          p.city,
          p.country,
          p.description,
          cityArchive.eraLabel,
          ...categories,
        ]
          .join(' ')
          .toLowerCase(),
        sourceKind: 'poi',
      };
    });

    return [...archiveItems, ...poiItems];
  }, []);

  const filteredSearchLandmarks = useMemo<SearchableLandmarkResult[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    return searchableLandmarks
      .filter((item) => {
        if (!searchAllCities && item.cityId !== effectiveCityId) return false;
        if (
          landmarkCategory !== 'All' &&
          !item.categories.includes(landmarkCategory)
        ) {
          return false;
        }
        if (!q) {
          if (landmarkCategory !== 'All') return true;
          return item.sourceKind === 'archive' || item.cityId === effectiveCityId;
        }
        return item.searchText.includes(q);
      })
      .map((item) => ({
        ...item,
        distanceKm: haversineDistanceKm(userCoords, item.coordinates),
        bearing: bearingDegrees(userCoords, item.coordinates),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 25);
  }, [
    searchableLandmarks,
    searchQuery,
    landmarkCategory,
    searchAllCities,
    effectiveCityId,
    userCoords,
  ]);

  useEffect(() => {
    // Keep user-picked historical landmark if it belongs to this city, else load city flagship archive
    setActiveHistoricalOverlay((prev) => {
      if (prev && prev.cityId === effectiveCityId) return prev;
      return (
        AR_HISTORICAL_RECONSTRUCTIONS.find((h) => h.cityId === effectiveCityId) ||
        AR_HISTORICAL_RECONSTRUCTIONS[0]
      );
    });
    setSelectedMarker(null);
  }, [effectiveCityId]);

  // Acquire and watch user's current GPS position automatically when supported
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    let active = true;
    const onSuccess = (pos: GeolocationPosition) => {
      if (!active) return;
      setLiveGpsCoords({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      });
      setGpsStatus('live-gps');
      setGpsErrorMsg(null);
    };
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      () => {
        // Keep active city center fallback silently when geolocation is unavailable or declined
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
    );
    const watchId = navigator.geolocation.watchPosition(
      onSuccess,
      () => {
        // Ignore watch errors if fallback city center is already active
      },
      { enableHighAccuracy: false, maximumAge: 30000, timeout: 10000 }
    );
    return () => {
      active = false;
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  const requestLiveGpsDistance = () => {
    setGpsErrorMsg(null);
    if (!navigator.geolocation) {
      setGpsStatus('denied');
      setLiveGpsCoords(null);
      setGpsErrorMsg(
        `Geolocation unavailable in this browser. Measuring distances from ${activeCity.city} center.`
      );
      return;
    }
    setGpsStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLiveGpsCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setGpsStatus('live-gps');
        setSearchDropdownOpen(true);
      },
      () => {
        setGpsStatus('denied');
        setLiveGpsCoords(null);
        setGpsErrorMsg(
          `GPS permission declined. Measuring distances from ${activeCity.city} center.`
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Clean up camera stream on unmount
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  // Optional DeviceOrientation heading listener when enabled
  useEffect(() => {
    if (!autoSensorLock) return;
    const handleOrientation = (ev: DeviceOrientationEvent) => {
      const webkitHeading = (
        ev as DeviceOrientationEvent & { webkitCompassHeading?: number }
      ).webkitCompassHeading;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        setHeadingDeg(Math.round(webkitHeading));
      } else if (typeof ev.alpha === 'number' && Number.isFinite(ev.alpha)) {
        setHeadingDeg(Math.round((360 - ev.alpha) % 360));
      }
    };
    window.addEventListener('deviceorientation', handleOrientation);
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, [autoSensorLock]);

  const startLiveCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera API unavailable in this browser context. Interactive 360° Horizon Comparison remains active.'
      );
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
      setCameraActive(true);
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            setLiveGpsCoords({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            });
            setGpsStatus('live-gps');
          },
          () => {}
        );
      }
    } catch {
      setCameraError(
        'Camera permission declined or no rear camera detected. Comparing past photos over the 360° Horizon Backdrop.'
      );
      setCameraActive(false);
    }
  };

  const stopLiveCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const allTargets = useMemo<ArTargetMarker[]>(() => {
    const out: ArTargetMarker[] = [];

    POINTS_OF_INTEREST.filter((p) => p.cityId === effectiveCityId).forEach((p) => {
      out.push({
        id: `poi_${p.id}`,
        kind: 'landmark',
        title: p.name,
        subtitle: p.categoryLabel,
        rating: 4.8,
        coords: p.coordinates,
        bearing: bearingDegrees(userCoords, p.coordinates),
        distanceKm: haversineDistanceKm(userCoords, p.coordinates),
        categories: classifyPoiCategories(p.categoryLabel, p.description),
      });
    });

    AR_HISTORICAL_RECONSTRUCTIONS.filter(
      (h) => h.cityId === effectiveCityId
    ).forEach((h) => {
      out.push({
        id: h.id,
        kind: 'history',
        title: h.title,
        subtitle: `${h.establishedYear} · ${h.eraLabel}`,
        rating: h.rating,
        coords: h.coordinates,
        bearing: bearingDegrees(userCoords, h.coordinates),
        distanceKm: haversineDistanceKm(userCoords, h.coordinates),
        categories: h.categories,
        eraLabel: h.eraLabel,
        establishedYear: h.establishedYear,
        historicalImageSrc: h.historicalImageSrc,
        beforeSummary: h.beforeSummary,
        nowSummary: h.nowSummary,
      });
    });

    AR_DINING_SPOTS.filter((d) => d.cityId === effectiveCityId).forEach((d) => {
      out.push({
        id: d.id,
        kind: 'dining',
        title: d.name,
        subtitle: `${d.cuisine} · ${d.priceTier} · ~${d.waitMins}m wait`,
        rating: d.rating,
        coords: d.coordinates,
        bearing: bearingDegrees(userCoords, d.coordinates),
        distanceKm: haversineDistanceKm(userCoords, d.coordinates),
        categories: ['Cultural'],
        cuisine: d.cuisine,
        waitMins: d.waitMins,
        signatureDish: d.signatureDish,
      });
    });

    AR_VIRTUAL_SIGNAGE.filter((s) => s.cityId === effectiveCityId).forEach((s) => {
      out.push({
        id: s.id,
        kind: 'signage',
        title: s.signTitle,
        subtitle: `${s.districtTag} · ${s.transitLine}`,
        rating: 4.9,
        coords: s.coordinates,
        bearing: bearingDegrees(userCoords, s.coordinates),
        distanceKm: haversineDistanceKm(userCoords, s.coordinates),
        categories: ['Architectural'],
        transitLine: s.transitLine,
      });
    });

    AVIATION_LISTINGS.filter(
      (a) => a.cityId === effectiveCityId && a.kind === 'airport'
    ).forEach((a) => {
      out.push({
        id: `air_${a.id}`,
        kind: 'transit',
        title: a.title,
        subtitle: a.routeOrTerminal,
        rating: 4.6,
        coords: a.coordinates,
        bearing: bearingDegrees(userCoords, a.coordinates),
        distanceKm: haversineDistanceKm(userCoords, a.coordinates),
      });
    });

    HOTEL_LISTINGS.filter((h) => h.cityId === effectiveCityId)
      .slice(0, 4)
      .forEach((h) => {
        out.push({
          id: `htl_${h.id}`,
          kind: 'hotel',
          title: h.name,
          subtitle: `${h.neighborhood} · $${h.baseNightlyUsd}/nt`,
          rating: h.reviewScore,
          coords: h.coordinates,
          bearing: bearingDegrees(userCoords, h.coordinates),
          distanceKm: haversineDistanceKm(userCoords, h.coordinates),
        });
      });

    CURATED_WIFI_HOTSPOTS.filter((w) => w.cityId === effectiveCityId).forEach(
      (w) => {
        out.push({
          id: `wifi_${w.id}`,
          kind: 'wifi',
          title: w.venueName,
          subtitle: `${w.ssid} · ${w.downloadMbps} Mbps`,
          rating: 4.7,
          coords: { lat: w.lat, lng: w.lng },
          bearing: bearingDegrees(userCoords, { lat: w.lat, lng: w.lng }),
          distanceKm: haversineDistanceKm(userCoords, { lat: w.lat, lng: w.lng }),
        });
      }
    );

    return out;
  }, [effectiveCityId, userCoords]);

  const visibleInFov = useMemo(() => {
    const fovHalf = 52;
    return allTargets
      .filter((t) => {
        if (layer !== 'all' && t.kind !== layer) return false;
        if (landmarkCategory !== 'All') {
          return Boolean(t.categories?.includes(landmarkCategory));
        }
        return true;
      })
      .map((t, idx) => {
        const rawDiff = ((t.bearing - headingDeg + 540) % 360) - 180;
        return {
          target: t,
          relDeg: rawDiff,
          xPct: 50 + (rawDiff / fovHalf) * 44,
          rowBand: idx % 3,
        };
      })
      .filter((item) => Math.abs(item.relDeg) <= fovHalf);
  }, [allTargets, headingDeg, layer, landmarkCategory]);

  const handleSelectSearchLandmark = (item: SearchableHistoricalLandmark) => {
    const targetCity =
      GLOBAL_CITIES.find((c) => c.id === item.cityId) || activeCity;
    if (item.cityId !== effectiveCityId) {
      if (onSelectCity) {
        onSelectCity(item.cityId);
      } else {
        setLocalCityId(item.cityId);
      }
    }

    const refCoords =
      gpsStatus === 'live-gps' || item.cityId === effectiveCityId
        ? userCoords
        : targetCity.center;
    const bearing = bearingDegrees(refCoords, item.coordinates);
    const distKm = haversineDistanceKm(refCoords, item.coordinates);

    setAutoSensorLock(false);
    setHeadingDeg(Math.round(bearing));
    setLayer('history');

    const overlayPayload: HistoricalArOverlay = {
      id: item.id,
      cityId: item.cityId,
      cityName: item.cityName,
      country: item.country,
      title: item.title,
      eraLabel: item.eraLabel,
      establishedYear: item.establishedYear,
      categories: item.categories,
      eraTags: [],
      historicalImageSrc: item.historicalImageSrc,
      coordinates: item.coordinates,
      beforeSummary: item.beforeSummary,
      nowSummary: item.nowSummary,
      rating: item.rating,
    };

    setActiveHistoricalOverlay(overlayPayload);
    setOverlayVisible(true);
    setSelectedMarker({
      id: item.id,
      kind: 'history',
      title: item.title,
      subtitle: `${item.establishedYear} · ${item.eraLabel}`,
      rating: item.rating,
      coords: item.coordinates,
      bearing,
      distanceKm: distKm,
      categories: item.categories,
      eraLabel: item.eraLabel,
      establishedYear: item.establishedYear,
      historicalImageSrc: item.historicalImageSrc,
      beforeSummary: item.beforeSummary,
      nowSummary: item.nowSummary,
    });
    setSearchQuery(item.title);
    setSearchDropdownOpen(false);
  };

  const handleViewportPointerMove = (clientX: number) => {
    if (!isDraggingSplit || !viewportRef.current) return;
    const rect = viewportRef.current.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitRevealPct(Math.max(4, Math.min(96, Math.round(pct))));
  };

  const cycleHistoricalArchive = (dir: -1 | 1) => {
    const idx = AR_HISTORICAL_RECONSTRUCTIONS.findIndex(
      (h) => h.id === activeHistoricalOverlay?.id
    );
    const nextIdx =
      idx === -1
        ? 0
        : (idx + dir + AR_HISTORICAL_RECONSTRUCTIONS.length) %
          AR_HISTORICAL_RECONSTRUCTIONS.length;
    const next = AR_HISTORICAL_RECONSTRUCTIONS[nextIdx];
    handleSelectSearchLandmark({
      ...next,
      searchText: '',
      sourceKind: 'archive',
    });
  };

  return (
    <div className="space-y-5">
      {/* Control Header & Historical Landmark Search */}
      <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/90 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
              <Compass className="w-5 h-5 text-[#0D9488]" />
              <span>AR Historical Lens &amp; Spatial Viewfinder · {activeCity.city}</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Enable your rear camera to overlay archival past photographs onto the live view, drag the Then vs. Now comparison slider, or search any global landmark below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!cameraActive ? (
              <button
                type="button"
                onClick={() => void startLiveCamera()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Enable Live Camera</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopLiveCamera}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <CameraOff className="w-4 h-4" />
                <span>Stop Camera</span>
              </button>
            )}
            <button
              type="button"
              onClick={requestLiveGpsDistance}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                gpsStatus === 'live-gps'
                  ? 'border-[#0D9488] bg-teal-50 dark:bg-teal-950/40 text-[#0D9488] dark:text-teal-200'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#0D9488]'
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>
                {gpsStatus === 'locating'
                  ? 'Locating GPS...'
                  : gpsStatus === 'live-gps'
                    ? 'Live GPS Active'
                    : 'Use Live GPS'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setAutoSensorLock((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                autoSensorLock
                  ? 'border-[#0D9488] bg-teal-50 dark:bg-teal-950/40 text-[#0D9488] dark:text-teal-200'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              {autoSensorLock ? 'Compass Gyro: On' : 'Compass Gyro: Manual'}
            </button>
          </div>
        </div>

        {/* Historical Landmark Search Bar + Category Dropdown */}
        <div className="relative space-y-2.5">
          <div className="flex flex-col lg:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchDropdownOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchDropdownOpen(true);
                }}
                placeholder="Search landmarks globally (e.g. Tower of London, Notre-Dame, 1899 Railway, Edo Castle, Grand Central)..."
                aria-label="Search historical landmarks for AR overlay"
                className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-sm text-[#0B1D3A] dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchDropdownOpen(true);
                  }}
                  aria-label="Clear landmark search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <select
                value={landmarkCategory}
                onChange={(e) => {
                  setLandmarkCategory(e.target.value as ArCategoryFilter);
                  setSearchDropdownOpen(true);
                }}
                aria-label="Filter AR landmarks by category"
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs font-semibold text-[#0B1D3A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0D9488] cursor-pointer"
              >
                {AR_CATEGORY_FILTERS.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'Category: All' : `Category: ${cat}`}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setSearchAllCities((v) => !v)}
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  searchAllCities
                    ? 'border-[#0D9488] bg-teal-50 dark:bg-teal-950/35 text-[#0D9488] dark:text-teal-200'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {searchAllCities ? 'Scope: Global Archive' : `Scope: ${activeCity.city}`}
              </button>

              <button
                type="button"
                onClick={() => setOverlayVisible((v) => !v)}
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  overlayVisible
                    ? 'bg-[#EA580C] hover:bg-[#C2410C] text-white'
                    : 'bg-[#0B1D3A] text-white'
                }`}
              >
                {overlayVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{overlayVisible ? 'Hide Past Photo' : 'Show Past Photo'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick category filter">
              {AR_CATEGORY_FILTERS.map((cat) => {
                const active = landmarkCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setLandmarkCategory(cat);
                      setSearchDropdownOpen(true);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#0B1D3A] dark:bg-[#0D9488] text-white'
                        : 'bg-slate-100 dark:bg-[#061021] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-[#0D9488]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {!searchDropdownOpen && (
                <button
                  type="button"
                  onClick={() => setSearchDropdownOpen(true)}
                  className="font-semibold text-[#0D9488] hover:underline cursor-pointer"
                >
                  Show Landmarks ({filteredSearchLandmarks.length})
                </button>
              )}
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#0D9488]" />
                {gpsStatus === 'live-gps'
                  ? 'Distances computed from your live GPS location (nearest first)'
                  : `Distances computed from ${activeCity.city} center (nearest first)`}
              </span>
            </div>
          </div>

          {searchDropdownOpen && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#061021] shadow-xl max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 z-30 relative">
              <div className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0B1D3A]/80">
                <span>
                  {filteredSearchLandmarks.length}{' '}
                  {landmarkCategory === 'All' ? '' : `${landmarkCategory.toLowerCase()} `}
                  landmark{filteredSearchLandmarks.length === 1 ? '' : 's'} · sorted by physical distance
                </span>
                <button
                  type="button"
                  onClick={() => setSearchDropdownOpen(false)}
                  className="text-[#0D9488] hover:underline cursor-pointer"
                >
                  Hide List
                </button>
              </div>
              {filteredSearchLandmarks.length === 0 ? (
                <div className="p-4 text-xs text-slate-500 dark:text-slate-400">
                  No matching {landmarkCategory === 'All' ? '' : `${landmarkCategory} `}landmarks found. Try switching categories or clearing your search query.
                </div>
              ) : (
                filteredSearchLandmarks.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSearchLandmark(item)}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-teal-50/70 dark:hover:bg-teal-950/35 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={item.historicalImageSrc}
                        alt={item.title}
                        className="w-14 h-10 rounded-lg object-cover border border-amber-300/60 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0B1D3A] dark:text-white truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.cityName}, {item.country} · {item.establishedYear} · {item.eraLabel}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px]">
                          <span className="font-mono tabular-nums font-semibold text-[#0D9488] dark:text-teal-300">
                            {formatPhysicalDistance(item.distanceKm)} · {Math.round(item.bearing)}° {compassDirection(item.bearing)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {item.categories.join(' / ')}
                          </span>
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 px-2.5 py-1 rounded-md bg-[#0B1D3A] text-white text-[11px] font-semibold">
                      Compare AR
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {(cameraError || gpsErrorMsg) && (
        <div className="px-4 py-2.5 rounded-xl border border-amber-300 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200 space-y-1">
          {cameraError && <div>{cameraError}</div>}
          {gpsErrorMsg && <div>{gpsErrorMsg}</div>}
        </div>
      )}

      {/* Quick Global Historical Archive Presets & Layer Switcher */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1 inline-flex items-center gap-1">
            <History className="w-3.5 h-3.5 text-[#EA580C]" />
            Archival Plates:
          </span>
          {AR_HISTORICAL_RECONSTRUCTIONS.map((hist) => {
            const isActive =
              overlayVisible && activeHistoricalOverlay?.id === hist.id;
            return (
              <button
                key={hist.id}
                type="button"
                onClick={() =>
                  handleSelectSearchLandmark({
                    ...hist,
                    searchText: '',
                    sourceKind: 'archive',
                  })
                }
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
                  isActive
                    ? 'bg-[#EA580C] text-white'
                    : 'bg-white dark:bg-[#0B1D3A] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#0D9488]'
                }`}
              >
                {hist.cityName} · {hist.establishedYear}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#061021]">
            {(
              [
                { id: 'all', label: 'All AR Layers' },
                { id: 'history', label: 'Historical Photo AR' },
                { id: 'signage', label: 'Virtual Signage' },
                { id: 'dining', label: 'Dining Ratings' },
                { id: 'landmark', label: 'Landmarks' },
                { id: 'transit', label: 'Transit' },
                { id: 'hotel', label: 'Hotels' },
                { id: 'wifi', label: 'Free Wi-Fi' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLayer(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  layer === item.id
                    ? 'bg-white dark:bg-[#0D9488] text-[#0B1D3A] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            Heading: {headingDeg}° ({compassDirection(headingDeg)}) · FOV 104°
          </div>
        </div>
      </div>

      {/* AR HUD Canvas Viewport with Historical Camera Photo Overlay */}
      <div
        ref={viewportRef}
        onPointerMove={(e) => handleViewportPointerMove(e.clientX)}
        onPointerUp={() => setIsDraggingSplit(false)}
        onPointerLeave={() => setIsDraggingSplit(false)}
        className="relative w-full h-[440px] rounded-2xl border border-slate-300 dark:border-[#14B8A6]/35 overflow-hidden bg-gradient-to-b from-[#071428] via-[#0B1D3A] to-[#040B17] select-none"
      >
        {/* Live Camera Video Element */}
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover ${
            cameraActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />

        {/* Panoramic Horizon Silhouette Backdrop (active when camera is off) */}
        {!cameraActive && (
          <svg
            viewBox="0 0 1200 440"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full opacity-75"
          >
            <defs>
              <linearGradient id="arHorizonSky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#071428" />
                <stop offset="62%" stopColor="#0F294A" />
                <stop offset="100%" stopColor="#040B17" />
              </linearGradient>
            </defs>
            <rect width="1200" height="440" fill="url(#arHorizonSky)" />
            <path
              d="M0 320 L130 230 L270 285 L430 190 L590 280 L760 175 L920 265 L1070 205 L1200 260 L1200 440 L0 440 Z"
              fill="#0B1D3A"
              stroke="rgba(20,184,166,0.4)"
              strokeWidth="1.5"
            />
            <path
              d="M0 365 H1200"
              stroke="rgba(255,255,255,0.14)"
              strokeDasharray="6 6"
            />
          </svg>
        )}

        {/* Archival Historical Photo Overlay Layer over Camera Feed */}
        {overlayVisible && activeHistoricalOverlay && (
          <>
            {comparisonMode === 'split' ? (
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  clipPath: `inset(0 ${100 - splitRevealPct}% 0 0)`,
                }}
              >
                <img
                  src={activeHistoricalOverlay.historicalImageSrc}
                  alt={`${activeHistoricalOverlay.title} (${activeHistoricalOverlay.establishedYear})`}
                  className="w-full h-full object-cover opacity-90 sepia-[.22]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/35" />
              </div>
            ) : (
              <div
                className="absolute inset-0 pointer-events-none flex items-center justify-center p-6"
                style={{ opacity: blendOpacityPct / 100 }}
              >
                <img
                  src={activeHistoricalOverlay.historicalImageSrc}
                  alt={`${activeHistoricalOverlay.title} (${activeHistoricalOverlay.establishedYear})`}
                  className="w-full h-full object-cover rounded-xl border-2 border-amber-300/70 shadow-2xl sepia-[.25]"
                />
              </div>
            )}

            {/* Split Divider Handle */}
            {comparisonMode === 'split' && (
              <div
                role="slider"
                tabIndex={0}
                aria-label="Drag to compare historical photo and live camera"
                aria-valuemin={4}
                aria-valuemax={96}
                aria-valuenow={splitRevealPct}
                onPointerDown={() => setIsDraggingSplit(true)}
                style={{ left: `${splitRevealPct}%` }}
                className="absolute top-10 bottom-14 z-25 -translate-x-1/2 w-8 flex items-center justify-center cursor-ew-resize"
              >
                <div className="w-0.5 h-full bg-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.9)]" />
                <div className="absolute px-1.5 py-2 rounded-full bg-amber-400 text-[#0B1D3A] shadow-lg border border-white flex items-center justify-center">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </div>
              </div>
            )}

            {/* Past vs Live Corner Tags */}
            <div className="absolute top-12 left-3 z-25 flex items-center gap-2 pointer-events-none">
              <span className="px-2.5 py-1 rounded-md bg-amber-950/90 border border-amber-400/60 text-amber-200 text-[11px] font-bold">
                PAST PHOTO · {activeHistoricalOverlay.establishedYear}
              </span>
            </div>
            <div className="absolute top-12 right-3 z-25 flex items-center gap-2 pointer-events-none">
              <span className="px-2.5 py-1 rounded-md bg-[#0B1D3A]/90 border border-[#14B8A6]/60 text-teal-200 text-[11px] font-bold">
                {cameraActive ? 'LIVE CAMERA · TODAY' : 'HORIZON VIEW · TODAY'}
              </span>
            </div>
          </>
        )}

        {/* Top Compass Bearing Tape */}
        <div className="relative z-30 flex items-center justify-center gap-4 sm:gap-6 py-2.5 bg-black/65 border-b border-white/10 text-[11px] font-mono text-white/85">
          {COMPASS_LABELS.map((c, idx) => {
            const cDeg = idx * 45;
            const diff = Math.abs(((cDeg - headingDeg + 540) % 360) - 180);
            return (
              <span
                key={c}
                className={
                  diff < 25 ? 'text-[#14B8A6] font-bold text-xs' : 'text-white/55'
                }
              >
                {c} ({cDeg}°)
              </span>
            );
          })}
        </div>

        {/* Center Crosshair Reticle */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-15">
          <div className="w-12 h-12 rounded-full border border-[#14B8A6]/55 flex items-center justify-center">
            <div className="w-1.5 h-1.5 rounded-full bg-[#14B8A6]" />
          </div>
        </div>

        {/* Floating AR Target Cards (rendered cleanly around horizon when not hidden) */}
        {visibleInFov.map(({ target, relDeg, xPct, rowBand }) => {
          const topPct = rowBand === 0 ? 28 : rowBand === 1 ? 47 : 64;
          const isSelected = selectedMarker?.id === target.id;
          const signArrow = relDeg < -12 ? '←' : relDeg > 12 ? '→' : '↑';
          return (
            <button
              key={target.id}
              type="button"
              onClick={() => {
                setSelectedMarker(target);
                if (target.kind === 'history' && target.historicalImageSrc) {
                  const found = AR_HISTORICAL_RECONSTRUCTIONS.find(
                    (h) => h.id === target.id
                  );
                  if (found) {
                    setActiveHistoricalOverlay(found);
                    setOverlayVisible(true);
                  }
                }
              }}
              style={{
                left: `${Math.min(84, Math.max(16, xPct))}%`,
                top: `${topPct}%`,
                transform: 'translate(-50%, -50%)',
              }}
              className={`absolute z-20 px-3 py-2 rounded-xl border text-left transition-transform cursor-pointer max-w-[215px] ${
                isSelected
                  ? 'bg-[#EA580C]/95 border-white text-white scale-105 shadow-xl'
                  : target.kind === 'history'
                    ? 'bg-amber-950/85 border-amber-400/70 text-white hover:border-amber-300'
                    : target.kind === 'signage'
                      ? 'bg-sky-950/85 border-sky-400/60 text-white hover:border-sky-300'
                      : 'bg-[#0B1D3A]/85 border-[#14B8A6]/60 text-white hover:border-[#14B8A6]'
              }`}
            >
              <div className="text-[10px] font-mono text-teal-200 flex items-center justify-between gap-2">
                <span>
                  {target.kind === 'signage' ? `${signArrow} SIGN · ` : ''}
                  {target.kind.toUpperCase()} · {target.distanceKm.toFixed(1)} km
                </span>
                <span className="inline-flex items-center gap-0.5 text-amber-300">
                  <Star className="w-2.5 h-2.5 fill-amber-300" />
                  {target.rating}
                </span>
              </div>
              <div className="text-xs font-bold truncate mt-0.5">{target.title}</div>
              <div className="text-[10px] text-white/80 truncate">
                {Math.round(target.bearing)}° {compassDirection(target.bearing)} ·{' '}
                {target.subtitle}
              </div>
            </button>
          );
        })}

        {/* Bottom HUD Overlay Comparison + Pan Bar */}
        <div className="absolute inset-x-0 bottom-0 z-30 px-4 py-2.5 bg-black/80 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {overlayVisible && activeHistoricalOverlay ? (
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="inline-flex rounded-lg bg-white/10 p-0.5">
                <button
                  type="button"
                  onClick={() => setComparisonMode('split')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    comparisonMode === 'split'
                      ? 'bg-amber-400 text-[#0B1D3A]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  Split Curtain
                </button>
                <button
                  type="button"
                  onClick={() => setComparisonMode('blend')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                    comparisonMode === 'blend'
                      ? 'bg-amber-400 text-[#0B1D3A]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  Ghost Blend
                </button>
              </div>

              <div className="flex items-center gap-2 flex-1 min-w-[160px]">
                <Layers className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <input
                  type="range"
                  min={comparisonMode === 'split' ? 5 : 15}
                  max={comparisonMode === 'split' ? 95 : 100}
                  value={comparisonMode === 'split' ? splitRevealPct : blendOpacityPct}
                  onChange={(e) =>
                    comparisonMode === 'split'
                      ? setSplitRevealPct(Number(e.target.value))
                      : setBlendOpacityPct(Number(e.target.value))
                  }
                  aria-label={
                    comparisonMode === 'split'
                      ? 'Past vs live camera split position'
                      : 'Historical photo overlay opacity'
                  }
                  className="flex-1 accent-amber-400 cursor-pointer"
                />
                <span className="text-[11px] font-mono tabular-nums text-amber-200 w-10 text-right">
                  {comparisonMode === 'split' ? `${splitRevealPct}%` : `${blendOpacityPct}%`}
                </span>
              </div>
            </div>
          ) : (
            <div className="text-[11px] text-slate-300">
              Historical overlay hidden — viewing live AR horizon targets
            </div>
          )}

          {/* Heading Pan Control */}
          <div className="flex items-center gap-2 sm:w-56">
            <span className="text-[11px] font-mono text-teal-300 whitespace-nowrap">
              Heading
            </span>
            <input
              type="range"
              min={0}
              max={359}
              value={headingDeg}
              onChange={(e) => {
                setAutoSensorLock(false);
                setHeadingDeg(Number(e.target.value));
              }}
              aria-label="Pan 360 degree AR compass heading"
              className="flex-1 accent-[#14B8A6] cursor-pointer"
            />
            <span className="text-xs font-mono tabular-nums text-white w-14 text-right">
              {headingDeg}° {compassDirection(headingDeg)}
            </span>
          </div>
        </div>
      </div>

      {/* Active Historical Landmark Then vs. Now Comparison Card */}
      {activeHistoricalOverlay && (
        <div className="p-5 rounded-2xl border border-amber-300/80 dark:border-amber-500/30 bg-white dark:bg-[#0B1D3A]/90 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-mono font-semibold text-[#EA580C]">
                HISTORICAL AR COMPARISON · {activeHistoricalOverlay.cityName.toUpperCase()} ·{' '}
                {activeHistoricalOverlay.establishedYear} ·{' '}
                {formatPhysicalDistance(
                  haversineDistanceKm(userCoords, activeHistoricalOverlay.coordinates)
                )}
              </div>
              <h4 className="font-display text-base sm:text-lg font-bold text-[#0B1D3A] dark:text-white">
                {activeHistoricalOverlay.title}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {activeHistoricalOverlay.eraLabel} · NaviaGlobal Archive Score{' '}
                {activeHistoricalOverlay.rating}/5
                {activeHistoricalOverlay.categories?.length
                  ? ` · ${activeHistoricalOverlay.categories.join(' / ')}`
                  : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => cycleHistoricalArchive(-1)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0D9488] cursor-pointer"
              >
                Prev Era
              </button>
              <button
                type="button"
                onClick={() => cycleHistoricalArchive(1)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0D9488] cursor-pointer"
              >
                Next Era
              </button>
              <button
                type="button"
                onClick={() =>
                  onDirectionsTo(
                    activeHistoricalOverlay.title,
                    activeHistoricalOverlay.coordinates
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Navigate Here</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-500/25">
              <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                Past Archive · {activeHistoricalOverlay.establishedYear}
              </div>
              <p className="text-slate-700 dark:text-slate-200 mt-1 leading-relaxed">
                {activeHistoricalOverlay.beforeSummary}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-teal-50/60 dark:bg-teal-950/25 border border-teal-200 dark:border-teal-500/25">
              <div className="text-[11px] font-bold text-[#0D9488] dark:text-teal-300">
                Present Day · Live Camera Comparison
              </div>
              <p className="text-slate-700 dark:text-slate-200 mt-1 leading-relaxed">
                {activeHistoricalOverlay.nowSummary}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Selected Non-History AR Marker Inspector Strip */}
      {selectedMarker && selectedMarker.kind !== 'history' && (
        <div className="p-4 rounded-xl border border-teal-300 dark:border-[#14B8A6]/30 bg-white dark:bg-[#0B1D3A]/95 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-mono text-[#0D9488] dark:text-teal-300">
                {selectedMarker.kind.toUpperCase()} · {selectedMarker.distanceKm.toFixed(2)} km away ·{' '}
                {Math.round(selectedMarker.bearing)}° {compassDirection(selectedMarker.bearing)}
              </div>
              <h4 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
                {selectedMarker.title}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {selectedMarker.subtitle} · Score {selectedMarker.rating}/5
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onDirectionsTo(selectedMarker.title, selectedMarker.coords)
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Open Turn-by-Turn GPS</span>
            </button>
          </div>

          {selectedMarker.kind === 'dining' && selectedMarker.signatureDish && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <strong className="text-[#0B1D3A] dark:text-white">Signature Dish:</strong>{' '}
                {selectedMarker.signatureDish}
              </span>
              {selectedMarker.waitMins !== undefined && (
                <span>Estimated Table Wait: ~{selectedMarker.waitMins} mins</span>
              )}
            </div>
          )}

          {selectedMarker.kind === 'signage' && selectedMarker.transitLine && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-sky-700 dark:text-sky-300">
              Corridor Link: {selectedMarker.transitLine}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
