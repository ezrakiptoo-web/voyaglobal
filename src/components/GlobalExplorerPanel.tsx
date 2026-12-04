import { useMemo, useState } from 'react';
import { sanitizeHttpUrl } from '../utils/securityValidation';
import * as d3 from 'd3';
import {
  AlertTriangle,
  Compass,
  ExternalLink,
  Gem,
  Globe2,
  MapPin,
  Phone,
  PlugZap,
  Search,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import {
  getCountryConfig,
  PASSPORT_OPTIONS,
  resolvePassportGroup,
} from '../config/countryConfig';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import type { ContinentName, DestinationTaxonomyJson } from '../types';

interface GlobalExplorerPanelProps {
  selectedCityId: string;
  onSelectCity: (cityId: string) => void;
  onJumpToMarketplace?: (target: 'stays' | 'hotels' | 'flights' | 'global_discover') => void;
}

const CONTINENTS: Array<'All' | ContinentName> = [
  'All',
  'Africa',
  'Europe',
  'Asia',
  'Middle East',
  'North America',
  'South America',
  'Oceania',
];

const PHOTO_FALLBACK_MAP: Record<DestinationTaxonomyJson['photoKey'], string> = {
  hero_penthouse:
    'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=900&q=80',
  safari_villa:
    'https://images.unsplash.com/photo-1516426122078-c23e76319801?auto=format&fit=crop&w=900&q=80',
  tokyo_loft:
    'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=900&q=80',
  executive_fleet:
    'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=900&q=80',
  private_heli:
    'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=900&q=80',
  hotel_lobby:
    'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=900&q=80',
  hotel_resort:
    'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=900&q=80',
  hotel_suite:
    'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=900&q=80',
};

// Simplified clean continental land polygons [lng, lat] for fast, zero-dependency Equirectangular vector rendering
const CONTINENT_SILHOUETTES: Array<{ name: ContinentName; coords: Array<[number, number]> }> = [
  {
    name: 'North America',
    coords: [
      [-168, 66], [-140, 70], [-95, 72], [-78, 62], [-55, 52], [-66, 44],
      [-76, 35], [-81, 25], [-90, 29], [-97, 26], [-96, 19], [-87, 21],
      [-83, 10], [-78, 8], [-85, 11], [-94, 15], [-105, 20], [-112, 30],
      [-122, 37], [-125, 49], [-138, 58], [-162, 60], [-168, 66],
    ],
  },
  {
    name: 'South America',
    coords: [
      [-78, 10], [-70, 12], [-60, 8], [-50, 2], [-35, -6], [-38, -15],
      [-41, -23], [-52, -33], [-62, -41], [-68, -54], [-74, -52], [-74, -38],
      [-71, -18], [-81, -5], [-78, 10],
    ],
  },
  {
    name: 'Europe',
    coords: [
      [-9, 37], [-9, 43], [-2, 44], [-5, 49], [2, 51], [8, 55], [6, 61],
      [18, 69], [30, 70], [42, 66], [42, 52], [32, 46], [28, 41], [22, 38],
      [16, 38], [12, 44], [5, 43], [-1, 38], [-9, 37],
    ],
  },
  {
    name: 'Africa',
    coords: [
      [-17, 15], [-13, 28], [-6, 36], [10, 37], [25, 32], [33, 31],
      [43, 12], [51, 11], [45, 2], [40, -10], [35, -24], [27, -34],
      [18, -34], [12, -17], [9, 4], [2, 6], [-8, 5], [-17, 15],
    ],
  },
  {
    name: 'Middle East',
    coords: [
      [33, 31], [36, 37], [46, 38], [52, 30], [60, 25], [56, 16],
      [44, 13], [35, 27], [33, 31],
    ],
  },
  {
    name: 'Asia',
    coords: [
      [42, 42], [52, 46], [68, 55], [95, 72], [140, 70], [170, 65],
      [155, 52], [138, 42], [130, 34], [122, 30], [114, 22], [108, 12],
      [103, 2], [98, 10], [90, 22], [80, 10], [77, 8], [68, 23],
      [58, 26], [48, 30], [42, 42],
    ],
  },
  {
    name: 'Oceania',
    coords: [
      [114, -22], [128, -14], [142, -11], [153, -27], [149, -37],
      [138, -35], [125, -34], [115, -34], [114, -22],
    ],
  },
  {
    name: 'Oceania',
    coords: [
      [172, -35], [178, -38], [173, -44], [167, -46], [170, -41], [172, -35],
    ],
  },
];

export default function GlobalExplorerPanel({
  selectedCityId,
  onSelectCity,
  onJumpToMarketplace,
}: GlobalExplorerPanelProps) {
  const {
    destinations,
    passportCountry,
    setPassportCountry,
    formatPrice,
    formatDistance,
  } = useGlobalPreferences();

  const [continentFilter, setContinentFilter] = useState<'All' | ContinentName>('All');
  const [countryFilter, setCountryFilter] = useState<string>('All');
  const [discoveryFeed, setDiscoveryFeed] = useState<'all' | 'trending' | 'best_this_month' | 'hidden_gem'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [showDossierDetails, setShowDossierDetails] = useState(true);

  const currentMonthNum = new Date().getMonth() + 1;

  const countriesInContinent = useMemo(() => {
    const filtered = continentFilter === 'All'
      ? destinations
      : destinations.filter((d) => d.continent === continentFilter);
    return Array.from(new Set(filtered.map((d) => d.country))).sort();
  }, [continentFilter, destinations]);

  const filteredDestinations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return destinations.filter((d) => {
      if (continentFilter !== 'All' && d.continent !== continentFilter) return false;
      if (countryFilter !== 'All' && d.country !== countryFilter) return false;
      if (discoveryFeed === 'trending' && !d.discoveryTags.includes('trending')) return false;
      if (
        discoveryFeed === 'best_this_month' &&
        !d.bestMonths.includes(currentMonthNum) &&
        !d.discoveryTags.includes('best_this_month')
      ) {
        return false;
      }
      if (discoveryFeed === 'hidden_gem' && !d.discoveryTags.includes('hidden_gem')) return false;
      if (q) {
        const blob = `${d.city} ${d.country} ${d.region} ${d.continent} ${d.knownFor} ${d.highlights.join(' ')}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [continentFilter, countryFilter, currentMonthNum, destinations, discoveryFeed, searchQuery]);

  const activeDest = useMemo(() => {
    return (
      destinations.find((d) => d.id === selectedCityId) ||
      filteredDestinations[0] ||
      destinations[0]
    );
  }, [destinations, filteredDestinations, selectedCityId]);

  const countryCfg = useMemo(
    () => getCountryConfig(activeDest?.countryCode || activeDest?.country || 'KE'),
    [activeDest]
  );

  const passportGroup = resolvePassportGroup(passportCountry);
  const passportVisa = countryCfg.visaByPassportGroup[passportGroup] || {
    tier: 'visa_required' as const,
    stayDays: 30,
    note: 'Check destination embassy rules before travel.',
  };

  // D3 Equirectangular SVG world map projection (860 x 360 coordinate space)
  const mapGeometry = useMemo(() => {
    const width = 860;
    const height = 350;
    const projection = d3
      .geoEquirectangular()
      .scale(136)
      .translate([width / 2, height / 2 + 18]);

    const paths = CONTINENT_SILHOUETTES.map((poly, idx) => {
      const pts = poly.coords
        .map((c) => projection(c))
        .filter((p): p is [number, number] => Boolean(p));
      const dStr = pts.length > 0 ? `M${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('L')}Z` : '';
      return {
        key: `${poly.name}-${idx}`,
        continent: poly.name,
        d: dStr,
      };
    });

    const markers = destinations.map((dest) => {
      const projected = projection([dest.coordinates.lng, dest.coordinates.lat]) || [430, 175];
      return {
        dest,
        x: projected[0],
        y: projected[1],
      };
    });

    return { width, height, paths, markers };
  }, [destinations]);

  const hoveredDest = useMemo(
    () => destinations.find((d) => d.id === hoveredId) || null,
    [destinations, hoveredId]
  );

  const visibleIdSet = useMemo(
    () => new Set(filteredDestinations.map((d) => d.id)),
    [filteredDestinations]
  );

  const visaLabelMap = {
    visa_free: { label: 'Visa-Free Entry', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    visa_on_arrival: { label: 'Visa on Arrival', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
    e_visa: { label: 'e-Visa / eTA Required', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    visa_required: { label: 'Embassy Visa Required', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
  };
  const visaBadge = visaLabelMap[passportVisa.tier];

  return (
    <section className="rounded-3xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* Header & Global Search */}
      <div className="p-5 sm:p-6 border-b border-slate-100 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-emerald-300">
              <Globe2 className="w-4 h-4" />
              <span>Worldwide Destination Atlas · {destinations.length} Live Cities</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight mt-1">
              Explore Any Continent, Country & City
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Continent › Country › Region › City › Place hierarchy with dual-currency pricing & live passport rules.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search country, city, landmark..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white/10 border border-white/20 text-sm text-white placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>

            <select
              value={passportCountry}
              onChange={(e) => setPassportCountry(e.target.value)}
              aria-label="Your passport country"
              className="px-3 py-2.5 rounded-xl bg-white/10 border border-white/20 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
            >
              {PASSPORT_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} className="text-slate-900">
                  🛂 {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Continent Filter + Curated Discovery Feeds */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {CONTINENTS.map((cont) => (
              <button
                key={cont}
                type="button"
                onClick={() => {
                  setContinentFilter(cont);
                  setCountryFilter('All');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  continentFilter === cont
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {cont}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDiscoveryFeed('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                discoveryFeed === 'all' ? 'bg-white text-slate-900' : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              All ({destinations.length})
            </button>
            <button
              type="button"
              onClick={() => setDiscoveryFeed('trending')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                discoveryFeed === 'trending' ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Trending Now
            </button>
            <button
              type="button"
              onClick={() => setDiscoveryFeed('best_this_month')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                discoveryFeed === 'best_this_month' ? 'bg-sky-400 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Best This Month
            </button>
            <button
              type="button"
              onClick={() => setDiscoveryFeed('hidden_gem')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                discoveryFeed === 'hidden_gem' ? 'bg-emerald-300 text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              <Gem className="w-3.5 h-3.5" />
              Hidden Gems
            </button>
          </div>
        </div>
      </div>

      {/* Interactive World Map Canvas */}
      <div className="relative bg-slate-950 border-b border-slate-200 px-3 py-3 sm:px-5 sm:py-4">
        <svg
          viewBox={`0 0 ${mapGeometry.width} ${mapGeometry.height}`}
          className="w-full h-52 sm:h-64 md:h-72 select-none"
          role="img"
          aria-label="Interactive Navia Global World Destination Map"
        >
          <defs>
            <radialGradient id="oceanGlow" cx="50%" cy="45%" r="65%">
              <stop offset="0%" stopColor="#0f2942" />
              <stop offset="100%" stopColor="#020617" />
            </radialGradient>
          </defs>
          <rect width={mapGeometry.width} height={mapGeometry.height} fill="url(#oceanGlow)" rx={16} />

          {/* Equator & Latitude gridlines */}
          {[-60, -30, 0, 30, 60].map((lat) => {
            const y = ((90 - lat) / 180) * mapGeometry.height;
            return (
              <line
                key={lat}
                x1={0}
                y1={y}
                x2={mapGeometry.width}
                y2={y}
                stroke={lat === 0 ? '#1e3a5f' : '#0f233a'}
                strokeDasharray={lat === 0 ? undefined : '4 4'}
                strokeWidth={0.8}
              />
            );
          })}

          {/* Continental landmasses */}
          {mapGeometry.paths.map((land) => {
            const activeContinent = continentFilter === 'All' || continentFilter === land.continent;
            return (
              <path
                key={land.key}
                d={land.d}
                onClick={() => {
                  setContinentFilter(land.continent === continentFilter ? 'All' : land.continent);
                  setCountryFilter('All');
                }}
                className="cursor-pointer transition-colors duration-200"
                fill={activeContinent ? '#1e3a5f' : '#0f172a'}
                stroke={activeContinent ? '#38bdf8' : '#1e293b'}
                strokeOpacity={activeContinent ? 0.35 : 0.2}
                strokeWidth={1}
              />
            );
          })}

          {/* Destination Markers */}
          {mapGeometry.markers.map(({ dest, x, y }) => {
            const isSelected = activeDest?.id === dest.id;
            const inFilter = visibleIdSet.has(dest.id);
            const isKenya = dest.countryCode === 'KE';
            return (
              <g
                key={dest.id}
                transform={`translate(${x}, ${y})`}
                onMouseEnter={() => setHoveredId(dest.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onSelectCity(dest.id)}
                className="cursor-pointer"
                opacity={inFilter ? 1 : 0.25}
              >
                {isSelected && (
                  <circle r={12} fill="#10b981" fillOpacity={0.25} stroke="#34d399" strokeWidth={1.5} />
                )}
                <circle
                  r={isSelected ? 6 : isKenya ? 5 : 4.2}
                  fill={isSelected ? '#34d399' : isKenya ? '#fbbf24' : '#38bdf8'}
                  stroke="#020617"
                  strokeWidth={1.4}
                />
                {(isSelected || dest.id === 'nairobi' || dest.id === 'tokyo' || dest.id === 'london' || dest.id === 'newyork' || dest.id === 'rio') && (
                  <text
                    x={8}
                    y={3}
                    fill="#f8fafc"
                    fontSize={9}
                    fontWeight={isSelected ? '800' : '600'}
                    className="pointer-events-none"
                  >
                    {dest.city}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Map Overlay Readout */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 px-1">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> Kenya Home Hubs
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" /> Global Hubs
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 inline-block" /> Active City
            </span>
          </div>
          {hoveredDest ? (
            <div className="font-semibold text-emerald-300">
              {hoveredDest.city}, {hoveredDest.country} ({hoveredDest.airportIata}) · Mid-stay{' '}
              <span className="font-mono tabular-nums">
                {formatPrice(hoveredDest.typicalPricesUsd.midHotelNight, hoveredDest.countryCode).combined}
              </span>
            </div>
          ) : (
            <div className="text-slate-400">
              Click any pin or continent to jump worldwide
            </div>
          )}
        </div>
      </div>

      {/* Country Picker + City Cards Grid */}
      <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">Country:</span>
            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
            >
              <option value="All">All Countries ({countriesInContinent.length})</option>
              {countriesInContinent.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500">
              Showing <strong className="text-slate-800 tabular-nums">{filteredDestinations.length}</strong> destinations
            </span>
          </div>

          {onJumpToMarketplace && (
            <button
              type="button"
              onClick={() => onJumpToMarketplace('global_discover')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
            >
              <Compass className="w-3.5 h-3.5 text-emerald-400" />
              Open &ldquo;Where Should I Go?&rdquo; AI & Multi-Country Planner
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 max-h-56 overflow-y-auto pr-1">
          {filteredDestinations.map((dest) => {
            const isSelected = activeDest?.id === dest.id;
            const dual = formatPrice(dest.typicalPricesUsd.midHotelNight, dest.countryCode);
            return (
              <button
                key={dest.id}
                type="button"
                onClick={() => onSelectCity(dest.id)}
                className={`text-left p-2.5 rounded-2xl border transition ${
                  isSelected
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                    : 'bg-white text-slate-800 border-slate-200 hover:border-emerald-400'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wide opacity-80">
                  <span>{dest.countryCode} · {dest.airportIata}</span>
                  {dest.discoveryTags.includes('hidden_gem') && <span>💎</span>}
                </div>
                <div className="font-bold text-sm truncate mt-0.5">{dest.city}</div>
                <div className={`text-[11px] truncate ${isSelected ? 'text-emerald-100' : 'text-slate-500'}`}>
                  {dest.country}
                </div>
                <div className={`mt-1.5 text-[11px] font-mono tabular-nums font-bold ${isSelected ? 'text-white' : 'text-emerald-700'}`}>
                  ~{dual.primary}/nt
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Destination Global Intelligence Dossier */}
      {activeDest && (
        <div className="p-5 sm:p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <div className="text-xs font-semibold text-slate-500 flex flex-wrap items-center gap-1.5">
                <span>{activeDest.continent}</span>
                <span>›</span>
                <span className="text-slate-800 font-bold">{activeDest.country}</span>
                <span>›</span>
                <span>{activeDest.region}</span>
                <span>›</span>
                <span className="text-emerald-700 font-bold">{activeDest.city}</span>
              </div>
              <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1">
                {activeDest.city}, {activeDest.country}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-3xl">{activeDest.overview}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${visaBadge.cls}`}>
                🛂 {visaBadge.label} ({passportVisa.stayDays}d)
              </span>
              <button
                type="button"
                onClick={() => setShowDossierDetails((v) => !v)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {showDossierDetails ? 'Compact View' : 'Show Full Country Guide'}
              </button>
            </div>
          </div>

          {showDossierDetails && (
            <div className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Column 1: Photo, Highlights, Top Places & Hidden Gems */}
              <div className="space-y-4">
                <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 relative h-44">
                  <img
                    src={PHOTO_FALLBACK_MAP[activeDest.photoKey] || PHOTO_FALLBACK_MAP.hotel_lobby}
                    alt={activeDest.photoCaption}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 to-transparent p-3 text-white">
                    <div className="text-xs font-semibold">{activeDest.photoCaption}</div>
                    <div className="text-[11px] text-emerald-300 font-semibold mt-0.5">
                      Best Season: {activeDest.bestSeason}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50/70">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600" /> Top Places & Hidden Gems
                  </h4>
                  <ul className="mt-2.5 space-y-2.5">
                    {activeDest.topPlaces.slice(0, 3).map((p) => (
                      <li key={p.id} className="text-xs">
                        <div className="font-bold text-slate-900">
                          {p.name} · <span className="text-emerald-700 font-mono tabular-nums">{formatPrice(p.avgCostUsd, activeDest.countryCode).primary}</span>
                        </div>
                        <div className="text-slate-600">{p.description}</div>
                      </li>
                    ))}
                    {activeDest.hiddenGems.slice(0, 2).map((g) => (
                      <li key={g.name} className="text-xs bg-emerald-50/80 border border-emerald-200 rounded-xl p-2.5">
                        <div className="font-bold text-emerald-900 flex items-center gap-1">
                          <Gem className="w-3 h-3" /> Hidden Gem: {g.name} ({g.area})
                        </div>
                        <div className="text-emerald-800 mt-0.5">{g.whyGo}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Column 2: Local Food, Typical Prices & Seasonal Festivals */}
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 p-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Utensils className="w-3.5 h-3.5 text-amber-600" /> Local Food & Typical Prices
                  </h4>
                  <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-slate-500">Budget Stay / nt</div>
                      <div className="font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                        {formatPrice(activeDest.typicalPricesUsd.budgetStayNight, activeDest.countryCode).combined}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-slate-500">Airport Transfer</div>
                      <div className="font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                        {formatPrice(activeDest.typicalPricesUsd.airportTransfer, activeDest.countryCode).combined}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 space-y-2">
                    {activeDest.localFood.slice(0, 3).map((dish) => (
                      <div key={dish.dish} className="flex items-start justify-between gap-2 text-xs border-b border-slate-100 pb-1.5 last:border-b-0">
                        <div>
                          <div className="font-bold text-slate-900">{dish.dish}</div>
                          <div className="text-slate-600">{dish.description}</div>
                        </div>
                        <span className="font-mono tabular-nums font-bold text-slate-800 whitespace-nowrap">
                          {formatPrice(dish.avgPriceUsd, activeDest.countryCode).primary}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {activeDest.festivals && activeDest.festivals.length > 0 && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                      Seasonal Event & Crowd Impact
                    </h4>
                    {activeDest.festivals.map((fest) => (
                      <div key={fest.id} className="mt-2 text-xs">
                        <div className="font-bold text-slate-900">
                          {fest.title} · {fest.datesLabel}
                        </div>
                        <div className="text-amber-900 mt-0.5">
                          Crowds: <strong>{fest.crowdLevel}</strong> · Est. price surge{' '}
                          <span className="font-mono tabular-nums font-bold">+{fest.priceImpactPct}%</span>
                        </div>
                        <div className="text-slate-700 mt-1">{fest.summary}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Column 3: Country Practicalities, Visa Guidance, Safety & Phrasebook */}
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <PlugZap className="w-3.5 h-3.5 text-sky-600" /> {activeDest.country} Traveler Essentials
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2 rounded-xl bg-slate-50">
                      <span className="text-slate-500 block">Plugs & Voltage</span>
                      <strong className="text-slate-900">{countryCfg.plugTypes.join(', ')} · {countryCfg.voltage}</strong>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50">
                      <span className="text-slate-500 block">Driving & Units</span>
                      <strong className="text-slate-900 capitalize">{countryCfg.drivingSide}-hand · {formatDistance(100)} scale</strong>
                    </div>
                  </div>
                  <div>
                    <span className="font-bold text-slate-800">Tap Water:</span>{' '}
                    <span className={countryCfg.tapWaterSafe ? 'text-emerald-700 font-semibold' : 'text-amber-800 font-semibold'}>
                      {countryCfg.tapWaterNote}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-800">Tipping & Etiquette:</span>{' '}
                    <span className="text-slate-600">{countryCfg.tippingNorm} {activeDest.localEtiquette}</span>
                  </div>
                  <div className="pt-1 border-t border-slate-100">
                    <div className="font-bold text-rose-800 flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" /> Emergency: Police {countryCfg.emergency.police} · Ambulance {countryCfg.emergency.ambulance}
                    </div>
                    {countryCfg.emergency.hospitals?.[0] && (
                      <div className="text-slate-600 mt-0.5">
                        Hospital: {countryCfg.emergency.hospitals[0].name} ({countryCfg.emergency.hospitals[0].phone})
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 text-xs space-y-2">
                  <div className="font-bold text-sky-950 flex items-center justify-between gap-2">
                    <span>Entry & Visa Guidance ({passportCountry} Passport)</span>
                    <a
                      href={sanitizeHttpUrl(countryCfg.officialVisaSourceUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sky-700 hover:underline font-bold"
                    >
                      Official Portal <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <p className="text-sky-900">{passportVisa.note} · {countryCfg.visaSummaryNote}</p>
                  <p className="text-[11px] text-slate-600 flex items-start gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    Guidance only — entry rules change rapidly. Always verify with the destination embassy before departure.
                  </p>
                </div>

                {activeDest.dangerZoneNote && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                      Safety Advisory: {activeDest.dangerZoneNote.areaName}
                    </div>
                    <p className="text-slate-600 mt-1">{activeDest.dangerZoneNote.description}</p>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Source: {activeDest.dangerZoneNote.sourceName} · Updated {activeDest.dangerZoneNote.updatedDate}
                    </div>
                  </div>
                )}

                {countryCfg.phrasebook.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 p-3.5 text-xs">
                    <div className="font-bold text-slate-800 mb-1.5">Quick Local Phrasebook</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {countryCfg.phrasebook.slice(0, 4).map((p) => (
                        <div key={p.phrase} className="bg-slate-50 rounded-lg px-2.5 py-1.5">
                          <div className="font-bold text-slate-900">{p.phrase}</div>
                          <div className="text-[11px] text-slate-600">
                            {p.meaning} ({p.pronunciation})
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
