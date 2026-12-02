import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  LocateFixed,
  Minus,
  Navigation,
  Phone,
  Plus,
  Route as RouteIcon,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  OfflineCityMapPack,
  OfflineMapPin,
  OfflinePinKind,
  OfflineSavedRoute,
} from '../types';
import {
  bearingDegrees,
  compassDirection,
  estimateOfflineMinutes,
  haversineDistanceKm,
} from '../utils/offlineMapPacks';

interface OfflineMapCanvasProps {
  cityName: string;
  countryName: string;
  cityCenter: { lat: number; lng: number };
  pins: OfflineMapPin[];
  selectedPin: OfflineMapPin | null;
  onSelectPin: (pin: OfflineMapPin | null) => void;
  originCoords: { lat: number; lng: number };
  originLabel: string;
  destCoords: { lat: number; lng: number } | null;
  destLabel: string;
  travelMode: 'DRIVING' | 'WALKING' | 'TRANSIT' | 'TWO_WHEELER';
  gpsCoords: { lat: number; lng: number } | null;
  gpsTracking: boolean;
  onToggleGpsTracking: () => void;
  activeSavedRoute: OfflineSavedRoute | null;
  savedPack: OfflineCityMapPack | null;
  isOnline: boolean;
  onNavigateToPin: (pin: OfflineMapPin) => void;
  onBookPin?: (pin: OfflineMapPin) => void;
}

const PIN_STYLE: Record<
  OfflinePinKind,
  { color: string; ring: string; label: string }
> = {
  stay: { color: '#ea580c', ring: '#fed7aa', label: 'Stay' },
  mobility: { color: '#0284c7', ring: '#bae6fd', label: 'Taxi / Car' },
  aviation: { color: '#d97706', ring: '#fde68a', label: 'Airport / Heli' },
  tourist: { color: '#7c3aed', ring: '#ddd6fe', label: 'Landmark' },
  education: { color: '#dc2626', ring: '#fecaca', label: 'Education' },
  booked: { color: '#059669', ring: '#a7f3d0', label: 'Your Booking' },
  restroom: { color: '#0d9488', ring: '#99f6e4', label: 'Restroom' },
  water_refill: { color: '#0891b2', ring: '#a5f3fc', label: 'Water Refill' },
  luggage_locker: { color: '#6366f1', ring: '#c7d2fe', label: 'Luggage Locker' },
  accessible_entry: { color: '#2563eb', ring: '#bfdbfe', label: 'Accessible Entry' },
  wifi: { color: '#16a34a', ring: '#bbf7d0', label: 'Free Wi-Fi' },
  atm: { color: '#7c2d12', ring: '#fed7aa', label: 'ATM / Cash' },
  charging: { color: '#d97706', ring: '#fef08a', label: 'Charging Spot' },
};

const VIEW_W = 900;
const VIEW_H = 620;

export function OfflineMapCanvas({
  cityName,
  countryName,
  cityCenter,
  pins,
  selectedPin,
  onSelectPin,
  originCoords,
  originLabel,
  destCoords,
  destLabel,
  travelMode,
  gpsCoords,
  gpsTracking,
  onToggleGpsTracking,
  activeSavedRoute,
  savedPack,
  isOnline,
  onNavigateToPin,
  onBookPin,
}: OfflineMapCanvasProps) {
  const [viewCenter, setViewCenter] = useState(cityCenter);
  // Pixels per degree of latitude; ~4800 gives nice ~10-15 km metro view
  const [pxPerLatDeg, setPxPerLatDeg] = useState<number>(4800);
  const [showSteps, setShowSteps] = useState(false);
  const [hoveredPin, setHoveredPin] = useState<OfflineMapPin | null>(null);

  const draggingRef = useRef<{
    startX: number;
    startY: number;
    startCenter: { lat: number; lng: number };
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Recenter automatically when active city switches
  useEffect(() => {
    setViewCenter(cityCenter);
    setPxPerLatDeg(4800);
  }, [cityCenter]);

  // Center onto destination when route target changes
  useEffect(() => {
    if (destCoords) {
      setViewCenter({
        lat: (originCoords.lat + destCoords.lat) / 2,
        lng: (originCoords.lng + destCoords.lng) / 2,
      });
    }
  }, [destCoords, originCoords.lat, originCoords.lng]);

  const cosLat = useMemo(
    () => Math.max(0.2, Math.cos((viewCenter.lat * Math.PI) / 180)),
    [viewCenter.lat]
  );

  // 1 degree lat ~= 111.32 km
  const pxPerKm = pxPerLatDeg / 111.32;

  const project = (pt: { lat: number; lng: number }) => {
    const x = VIEW_W / 2 + (pt.lng - viewCenter.lng) * cosLat * pxPerLatDeg;
    const y = VIEW_H / 2 - (pt.lat - viewCenter.lat) * pxPerLatDeg;
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-pin-hit="true"]')) return;
    draggingRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startCenter: viewCenter,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = draggingRef.current;
    if (!drag) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = VIEW_W / Math.max(1, rect.width);
    const scaleY = VIEW_H / Math.max(1, rect.height);
    const dx = (e.clientX - drag.startX) * scaleX;
    const dy = (e.clientY - drag.startY) * scaleY;
    setViewCenter({
      lat: drag.startCenter.lat + dy / pxPerLatDeg,
      lng: drag.startCenter.lng - dx / (pxPerLatDeg * cosLat),
    });
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
    setIsDragging(false);
  };

  const handleZoom = (factor: number) => {
    setPxPerLatDeg((prev) =>
      Math.min(48000, Math.max(1100, Math.round(prev * factor)))
    );
  };

  const effectiveOrigin = gpsCoords || originCoords;
  const effectiveOriginLabel = gpsCoords ? 'Live Device GPS' : originLabel;

  const estDisplayMode = activeSavedRoute?.travelMode || travelMode;

  const navStats = useMemo(() => {
    if (!destCoords) return null;
    const distKm = haversineDistanceKm(effectiveOrigin, destCoords);
    const bearing = bearingDegrees(effectiveOrigin, destCoords);
    const cardinal = compassDirection(bearing);
    const estMins =
      activeSavedRoute && (!gpsCoords || activeSavedRoute.sourceType === 'offline_pack')
        ? activeSavedRoute.durationMins
        : estimateOfflineMinutes(distKm, estDisplayMode);
    const displayKm =
      activeSavedRoute && (!gpsCoords || activeSavedRoute.sourceType === 'offline_pack')
        ? activeSavedRoute.distanceKm
        : distKm.toFixed(2);
    return {
      distKm,
      displayKm,
      bearing: Math.round(bearing),
      cardinal,
      estMins,
    };
  }, [effectiveOrigin, destCoords, activeSavedRoute, gpsCoords, estDisplayMode]);

  const savedRouteProjectedPoints = useMemo(() => {
    if (!activeSavedRoute || activeSavedRoute.path.length < 2) return [];
    return activeSavedRoute.path.map((pt) => ({
      x: VIEW_W / 2 + (pt.lng - viewCenter.lng) * cosLat * pxPerLatDeg,
      y: VIEW_H / 2 - (pt.lat - viewCenter.lat) * pxPerLatDeg,
    }));
  }, [activeSavedRoute, viewCenter, pxPerLatDeg, cosLat]);

  const savedRoutePointsAttr = useMemo(() => {
    if (savedRouteProjectedPoints.length < 2) return '';
    return savedRouteProjectedPoints
      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ');
  }, [savedRouteProjectedPoints]);

  const directLine = useMemo(() => {
    if (!destCoords) return null;
    const a = {
      x: VIEW_W / 2 + (effectiveOrigin.lng - viewCenter.lng) * cosLat * pxPerLatDeg,
      y: VIEW_H / 2 - (effectiveOrigin.lat - viewCenter.lat) * pxPerLatDeg,
    };
    const b = {
      x: VIEW_W / 2 + (destCoords.lng - viewCenter.lng) * cosLat * pxPerLatDeg,
      y: VIEW_H / 2 - (destCoords.lat - viewCenter.lat) * pxPerLatDeg,
    };
    return { a, b };
  }, [effectiveOrigin, destCoords, viewCenter, pxPerLatDeg, cosLat]);

  const ringBase = project(gpsCoords || cityCenter);
  const gpsProjected = gpsCoords ? project(gpsCoords) : null;
  const originProjected = project(originCoords);
  const destProjected = destCoords ? project(destCoords) : null;

  // Grid ticks every 0.02 deg (~2.2 km) or 0.05 deg based on zoom
  const gridStepDeg = pxPerLatDeg > 9000 ? 0.01 : pxPerLatDeg > 3000 ? 0.025 : 0.05;
  const latLines: number[] = [];
  const lngLines: number[] = [];
  const halfLatSpan = VIEW_H / 2 / pxPerLatDeg;
  const halfLngSpan = VIEW_W / 2 / (pxPerLatDeg * cosLat);
  const minLat =
    Math.floor((viewCenter.lat - halfLatSpan) / gridStepDeg) * gridStepDeg;
  const maxLat = viewCenter.lat + halfLatSpan;
  for (let lat = minLat; lat <= maxLat; lat += gridStepDeg) {
    latLines.push(Number(lat.toFixed(4)));
  }
  const minLng =
    Math.floor((viewCenter.lng - halfLngSpan) / gridStepDeg) * gridStepDeg;
  const maxLng = viewCenter.lng + halfLngSpan;
  for (let lng = minLng; lng <= maxLng; lng += gridStepDeg) {
    lngLines.push(Number(lng.toFixed(4)));
  }

  // Dynamic scale bar length representing 1 km or 2 km or 5 km
  const scaleTargetKm = pxPerKm > 90 ? 1 : pxPerKm > 40 ? 2 : 5;
  const scaleBarPx = Math.max(36, Math.min(160, Math.round(scaleTargetKm * pxPerKm)));

  return (
    <div className="relative w-full h-[560px] lg:h-[680px] rounded-xl overflow-hidden border border-neutral-200 dark:border-orange-500/25 bg-slate-950 select-none">
      {/* Interactive SVG Vector Offline Map */}
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid slice"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={(e) => {
          e.preventDefault();
          handleZoom(e.deltaY < 0 ? 1.18 : 0.85);
        }}
        className={`w-full h-full touch-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
        role="img"
        aria-label={`Offline navigation map for ${cityName}, ${countryName}`}
      >
        <defs>
          <radialGradient id="offlineRadarBg" cx="50%" cy="50%" r="70%">
            <stop offset="0%" stopColor="#0f172a" />
            <stop offset="100%" stopColor="#020617" />
          </radialGradient>
        </defs>

        <rect width={VIEW_W} height={VIEW_H} fill="url(#offlineRadarBg)" />

        {/* Latitude / Longitude Sector Grid */}
        {latLines.map((lat) => {
          const y = VIEW_H / 2 - (lat - viewCenter.lat) * pxPerLatDeg;
          return (
            <g key={`lat-${lat}`}>
              <line
                x1={0}
                y1={y}
                x2={VIEW_W}
                y2={y}
                stroke="#1e293b"
                strokeWidth="1"
              />
              <text
                x={8}
                y={y - 4}
                fill="#475569"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {lat.toFixed(3)}°
              </text>
            </g>
          );
        })}
        {lngLines.map((lng) => {
          const x = VIEW_W / 2 + (lng - viewCenter.lng) * cosLat * pxPerLatDeg;
          return (
            <g key={`lng-${lng}`}>
              <line
                x1={x}
                y1={0}
                x2={x}
                y2={VIEW_H}
                stroke="#1e293b"
                strokeWidth="1"
              />
              <text
                x={x + 4}
                y={VIEW_H - 8}
                fill="#475569"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {lng.toFixed(3)}°
              </text>
            </g>
          );
        })}

        {/* Concentric Distance Rings around GPS or City Center */}
        {[1, 3, 5, 10].map((km) => {
          const r = km * pxPerKm;
          if (r < 12 || r > 900) return null;
          return (
            <g key={`ring-${km}`}>
              <circle
                cx={ringBase.x}
                cy={ringBase.y}
                r={r}
                fill="none"
                stroke="#f97316"
                strokeOpacity="0.16"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <text
                x={ringBase.x + 6}
                y={ringBase.y - r + 11}
                fill="#fb923c"
                fillOpacity="0.55"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {km} km
              </text>
            </g>
          );
        })}

        {/* Local Landmark Connector Web inside city */}
        {pins.length > 1 &&
          pins.slice(0, 12).map((p) => {
            const pt = project(p.position);
            const c = project(cityCenter);
            return (
              <line
                key={`spoke-${p.id}`}
                x1={c.x}
                y1={c.y}
                x2={pt.x}
                y2={pt.y}
                stroke="#334155"
                strokeOpacity="0.35"
                strokeWidth="1"
              />
            );
          })}

        {/* Saved / Offline-Pack Route Polyline */}
        {savedRoutePointsAttr && (
          <g>
            <polyline
              points={savedRoutePointsAttr}
              fill="none"
              stroke={activeSavedRoute?.travelMode === 'TRANSIT' ? '#38bdf8' : '#f97316'}
              strokeWidth="5"
              strokeDasharray={activeSavedRoute?.travelMode === 'WALKING' ? '8 5' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeOpacity="0.95"
            />
            {savedRouteProjectedPoints.slice(1, -1).map((wp, idx) => (
              <circle
                key={`wp-dot-${idx}`}
                cx={wp.x}
                cy={wp.y}
                r="5"
                fill={activeSavedRoute?.travelMode === 'TRANSIT' ? '#0ea5e9' : '#fb923c'}
                stroke="#020617"
                strokeWidth="2"
              />
            ))}
          </g>
        )}

        {/* Live Offline Direct / Bearing Navigation Vector Line */}
        {directLine && (
          <g>
            <line
              x1={directLine.a.x}
              y1={directLine.a.y}
              x2={directLine.b.x}
              y2={directLine.b.y}
              stroke={savedRoutePointsAttr ? '#38bdf8' : '#f97316'}
              strokeWidth={savedRoutePointsAttr ? '2.5' : '3.5'}
              strokeDasharray="7 5"
            />
            {navStats && (
              <g
                transform={`translate(${(directLine.a.x + directLine.b.x) / 2}, ${
                  (directLine.a.y + directLine.b.y) / 2 - 12
                })`}
              >
                <rect
                  x="-54"
                  y="-12"
                  width="108"
                  height="20"
                  rx="6"
                  fill="#0f172a"
                  stroke="#f97316"
                  strokeWidth="1"
                />
                <text
                  textAnchor="middle"
                  y="2"
                  fill="#fed7aa"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {navStats.displayKm} km · {navStats.cardinal} {navStats.bearing}°
                </text>
              </g>
            )}
          </g>
        )}

        {/* Origin Marker (when GPS isn't replacing it) */}
        {!gpsCoords && (
          <g transform={`translate(${originProjected.x}, ${originProjected.y})`}>
            <circle r="7" fill="#0f172a" stroke="#94a3b8" strokeWidth="2.5" />
            <circle r="3" fill="#e2e8f0" />
          </g>
        )}

        {/* Destination Crosshair */}
        {destProjected && (
          <g transform={`translate(${destProjected.x}, ${destProjected.y})`}>
            <circle
              r="16"
              fill="none"
              stroke="#f97316"
              strokeOpacity="0.55"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            <circle r="5" fill="#f97316" />
          </g>
        )}

        {/* Map Pins */}
        {pins.map((pin) => {
          const pos = project(pin.position);
          const style = PIN_STYLE[pin.kind];
          const isSel = selectedPin?.id === pin.id;
          const isHover = hoveredPin?.id === pin.id;
          return (
            <g
              key={pin.id}
              data-pin-hit="true"
              transform={`translate(${pos.x}, ${pos.y})`}
              onMouseEnter={() => setHoveredPin(pin)}
              onMouseLeave={() => setHoveredPin((curr) => (curr?.id === pin.id ? null : curr))}
              onClick={(e) => {
                e.stopPropagation();
                onSelectPin(pin);
                onNavigateToPin(pin);
              }}
              className="cursor-pointer"
            >
              {(isSel || isHover) && (
                <circle r={isSel ? 15 : 13} fill={style.color} fillOpacity="0.28" />
              )}
              <circle
                r={isSel || isHover ? 9 : 7}
                fill={style.color}
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text
                x="11"
                y="4"
                fill={isSel || isHover ? '#ffffff' : '#cbd5e1'}
                fontSize={isSel || isHover ? '11' : '9.5'}
                fontWeight={isSel || isHover ? '700' : '500'}
                fontFamily="Plus Jakarta Sans, sans-serif"
                style={{
                  paintOrder: 'stroke',
                  stroke: '#020617',
                  strokeWidth: '3px',
                }}
              >
                {pin.title.length > 26 ? `${pin.title.slice(0, 24)}…` : pin.title}
              </text>
            </g>
          );
        })}

        {/* Hover Marker Tooltip Overlay */}
        {hoveredPin && hoveredPin.id !== selectedPin?.id && (() => {
          const pos = project(hoveredPin.position);
          const style = PIN_STYLE[hoveredPin.kind];
          const rateLabel = hoveredPin.nightlyRateUsd
            ? `$${hoveredPin.nightlyRateUsd}/night`
            : hoveredPin.priceUsd
              ? `$${hoveredPin.priceUsd}`
              : hoveredPin.ratingLabel || style.label;
          const boxW = Math.max(175, Math.min(250, hoveredPin.title.length * 6.8 + 32));
          const boxX = Math.max(8 - pos.x, Math.min(VIEW_W - boxW - 8 - pos.x, -boxW / 2));
          const boxY = pos.y < 76 ? 16 : -54;
          return (
            <g
              transform={`translate(${pos.x}, ${pos.y})`}
              style={{ pointerEvents: 'none' }}
            >
              <rect
                x={boxX}
                y={boxY}
                width={boxW}
                height="40"
                rx="8"
                fill="#020617"
                fillOpacity="0.96"
                stroke="#f97316"
                strokeWidth="1.2"
              />
              <text
                x={boxX + 10}
                y={boxY + 15}
                fill="#ffffff"
                fontSize="10.5"
                fontWeight="700"
                fontFamily="Plus Jakarta Sans, sans-serif"
              >
                {hoveredPin.title.length > 30
                  ? `${hoveredPin.title.slice(0, 28)}…`
                  : hoveredPin.title}
              </text>
              <text
                x={boxX + 10}
                y={boxY + 30}
                fill="#fb923c"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {`${style.label} · ${rateLabel}${(hoveredPin.bookable || hoveredPin.kind === 'stay') ? ' · Click to Book' : ''}`}
              </text>
            </g>
          );
        })()}

        {/* Live Satellite GPS Marker */}
        {gpsProjected && (
          <g transform={`translate(${gpsProjected.x}, ${gpsProjected.y})`}>
            <circle r="18" fill="#0ea5e9" fillOpacity="0.2" />
            <circle
              r="8"
              fill="#0284c7"
              stroke="#ffffff"
              strokeWidth="2.5"
            />
            <circle r="3" fill="#e0f2fe" />
            {navStats && (
              <g transform={`rotate(${navStats.bearing})`}>
                <polygon
                  points="0,-24 -5,-13 5,-13"
                  fill="#38bdf8"
                  stroke="#020617"
                  strokeWidth="1"
                />
              </g>
            )}
          </g>
        )}
      </svg>

      {/* Top-Left Offline Map Status Badge */}
      <div className="absolute top-3 left-3 z-10 flex flex-col gap-1.5 max-w-[75%]">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-950/90 border border-orange-500/35 text-xs text-white backdrop-blur-sm">
          <WifiOff className="w-3.5 h-3.5 text-orange-400 shrink-0" />
          <div className="truncate">
            <span className="font-semibold">Offline Vector Map</span>
            <span className="text-slate-400">
              {' '}
              · {cityName} ({pins.length} pins)
            </span>
          </div>
          {savedPack && (
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono shrink-0">
              Saved
            </span>
          )}
        </div>

        {!isOnline && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-950/90 border border-amber-500/40 text-[11px] text-amber-200 w-fit">
            <span>
              No internet · Satellite GPS &amp; saved city pins active
            </span>
          </div>
        )}
      </div>

      {/* Top-Right Compass + Map Controls */}
      <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-2">
        <div className="w-10 h-10 rounded-full bg-slate-950/90 border border-slate-700 flex flex-col items-center justify-center text-[9px] font-mono text-orange-400 shadow-lg">
          <span className="font-bold leading-none">N</span>
          <Compass className="w-4 h-4 text-slate-300 mt-0.5" />
        </div>

        <div className="flex flex-col rounded-lg overflow-hidden border border-slate-700 bg-slate-950/90 text-white shadow-lg">
          <button
            type="button"
            onClick={() => handleZoom(1.3)}
            aria-label="Zoom in offline map"
            className="p-2 hover:bg-slate-800 cursor-pointer border-b border-slate-800"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(0.75)}
            aria-label="Zoom out offline map"
            className="p-2 hover:bg-slate-800 cursor-pointer border-b border-slate-800"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setViewCenter(gpsCoords || cityCenter);
              setPxPerLatDeg(4800);
            }}
            aria-label="Center map"
            title="Center map"
            className="p-2 hover:bg-slate-800 cursor-pointer border-b border-slate-800"
          >
            <Crosshair className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleGpsTracking}
            aria-label={gpsTracking ? 'Stop live GPS' : 'Start live GPS'}
            title={gpsTracking ? 'GPS Live (click to stop)' : 'Track live satellite GPS'}
            className={`p-2 cursor-pointer ${
              gpsTracking
                ? 'bg-sky-600 text-white'
                : 'hover:bg-slate-800 text-slate-300'
            }`}
          >
            <LocateFixed className="w-4 h-4" />
          </button>
        </div>

        {/* Dynamic Scale Bar */}
        <div className="px-2 py-1 rounded bg-slate-950/85 border border-slate-800 text-[10px] font-mono text-slate-300 flex flex-col items-end">
          <span>{scaleTargetKm} km</span>
          <div
            className="h-1 border-x border-b border-slate-300 mt-0.5"
            style={{ width: `${scaleBarPx}px` }}
          />
        </div>
      </div>

      {/* Selected Pin Card */}
      {selectedPin && (
        <div className="absolute top-20 left-3 z-10 w-76 max-w-[calc(100%-5rem)] p-3.5 rounded-xl bg-slate-950/95 border border-orange-500/35 text-white shadow-2xl space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-orange-400">
                {PIN_STYLE[selectedPin.kind].label}
                {selectedPin.ratingLabel ? ` · ${selectedPin.ratingLabel}` : ''}
              </div>
              <div className="text-sm font-bold leading-snug">
                {selectedPin.title}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectPin(null)}
              aria-label="Close pin details"
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs text-slate-300">{selectedPin.subtitle}</p>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
            <span className="text-slate-400">
              {selectedPin.position.lat.toFixed(4)}, {selectedPin.position.lng.toFixed(4)}
            </span>
            {(selectedPin.nightlyRateUsd || selectedPin.priceUsd) && (
              <span className="font-bold text-emerald-400">
                {selectedPin.nightlyRateUsd
                  ? `$${selectedPin.nightlyRateUsd}/night`
                  : `$${selectedPin.priceUsd}`}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(selectedPin.bookable ||
              selectedPin.kind === 'stay' ||
              selectedPin.kind === 'mobility' ||
              selectedPin.kind === 'aviation') &&
              onBookPin && (
                <button
                  type="button"
                  onClick={() => onBookPin(selectedPin)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                >
                  Book Now
                </button>
              )}
            {selectedPin.phone && (
              <a
                href={`tel:${selectedPin.phone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white"
              >
                <Phone className="w-3 h-3" />
                Call
              </a>
            )}
            <button
              type="button"
              onClick={() => onNavigateToPin(selectedPin)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-xs font-semibold text-white cursor-pointer"
            >
              <Navigation className="w-3 h-3" />
              Route
            </button>
          </div>
        </div>
      )}

      {/* Bottom Offline Navigation Guidance HUD */}
      <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-col gap-2">
        {showSteps && activeSavedRoute && activeSavedRoute.steps.length > 0 && (
          <div className="max-h-48 overflow-y-auto p-3 rounded-xl bg-slate-950/95 border border-orange-500/35 text-xs text-slate-200 space-y-2 backdrop-blur-md">
            <div className="flex items-center justify-between gap-2 font-semibold text-orange-300">
              <span>
                {activeSavedRoute.sourceType === 'offline_pack'
                  ? `Offline Pack ${
                      activeSavedRoute.travelMode === 'TRANSIT'
                        ? 'Public Transit'
                        : activeSavedRoute.travelMode === 'TWO_WHEELER'
                          ? 'Cycle / Eco'
                          : activeSavedRoute.travelMode === 'DRIVING'
                            ? 'Drive'
                            : 'Walking'
                    } Steps (${activeSavedRoute.steps.length})`
                  : `Saved Turn-by-Turn Steps (${activeSavedRoute.steps.length})`}
              </span>
              <button
                type="button"
                onClick={() => setShowSteps(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            {activeSavedRoute.transitSummary && (
              <div className="text-[11px] text-sky-300 bg-sky-950/50 border border-sky-500/30 rounded-lg px-2.5 py-1.5">
                {activeSavedRoute.transitSummary}
                {activeSavedRoute.estimatedFareLabel ? ` · Est. Fare: ${activeSavedRoute.estimatedFareLabel}` : ''}
              </div>
            )}
            {activeSavedRoute.steps.map((st, idx) => (
              <div
                key={idx}
                className="flex items-start justify-between gap-3 py-1 border-t border-slate-800/80"
              >
                <span>
                  <span className="font-mono text-orange-400 mr-1.5">{idx + 1}.</span>
                  {st.instruction}
                </span>
                {st.distanceText && (
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    {st.distanceText}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="p-3 rounded-xl bg-slate-950/95 border border-slate-700/80 text-white backdrop-blur-md flex flex-wrap items-center justify-between gap-3 text-xs">
          {navStats && destCoords ? (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-orange-600/20 border border-orange-500/40 text-orange-400 flex items-center justify-center shrink-0">
                  <Navigation className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold truncate flex items-center gap-2">
                    <span className="truncate">
                      {effectiveOriginLabel} → {destLabel || 'Selected Pin'}
                    </span>
                    {activeSavedRoute?.sourceType === 'offline_pack' && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono shrink-0">
                        Pack Only
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-300 font-mono tabular-nums">
                    Head <strong className="text-orange-400">{navStats.cardinal} ({navStats.bearing}°)</strong> ·{' '}
                    {navStats.displayKm} km · ~{navStats.estMins} min ({estDisplayMode.toLowerCase()})
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {activeSavedRoute && activeSavedRoute.steps.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowSteps((s) => !s)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium cursor-pointer"
                  >
                    <RouteIcon className="w-3.5 h-3.5 text-orange-400" />
                    <span>{showSteps ? 'Hide Steps' : `Turn Steps (${activeSavedRoute.steps.length})`}</span>
                  </button>
                )}
                {savedPack?.emergency && (
                  <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-950/70 border border-red-500/30 text-[11px] font-mono text-red-200">
                    <ShieldAlert className="w-3.5 h-3.5 text-red-400" />
                    SOS {savedPack.emergency.police}
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between w-full gap-2 text-slate-300">
              <span>
                Tap any pin or pick a destination to compute offline compass &amp; distance navigation.
              </span>
              {savedPack?.emergency && (
                <span className="font-mono text-[11px] text-red-300 shrink-0">
                  Emergency: {savedPack.emergency.police}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
