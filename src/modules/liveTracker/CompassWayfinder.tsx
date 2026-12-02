import { useEffect, useState } from 'react';
import {
  Compass,
  LocateFixed,
  Navigation,
  RefreshCw,
  RotateCw,
} from 'lucide-react';

interface CompassWayfinderProps {
  currentCoords: { lat: number; lng: number };
  targetCoords?: { lat: number; lng: number } | null;
  targetLabel?: string;
  onSaveReturnPin?: (coords: { lat: number; lng: number }, label: string) => void;
  compact?: boolean;
}

export function getCardinalDirection(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(norm / 45) % 8];
}

export function computeBearingDeg(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const lat1 = (from.lat * Math.PI) / 180;
  const lat2 = (to.lat * Math.PI) / 180;
  const dLng = ((to.lng - from.lng) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return Math.round((((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360);
}

export function computeHaversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function CompassWayfinder({
  currentCoords,
  targetCoords,
  targetLabel = 'Saved Destination',
  onSaveReturnPin,
  compact = false,
}: CompassWayfinderProps) {
  const [headingDeg, setHeadingDeg] = useState<number>(0);
  const [sensorActive, setSensorActive] = useState(false);
  const [needsIosPermission, setNeedsIosPermission] = useState(false);
  const [showCalibrateTip, setShowCalibrateTip] = useState(false);
  const [wayBackPin, setWayBackPin] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem('vg_wayback_pin_v1');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [mode, setMode] = useState<'north' | 'target' | 'wayback'>(
    targetCoords ? 'target' : 'north'
  );

  useEffect(() => {
    const devOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOrient?.requestPermission === 'function') {
      setNeedsIosPermission(true);
      return;
    }

    const onOrient = (e: DeviceOrientationEvent) => {
      const evWithWebkit = e as DeviceOrientationEvent & {
        webkitCompassHeading?: number;
      };
      let nextHeading: number | null = null;
      if (typeof evWithWebkit.webkitCompassHeading === 'number') {
        nextHeading = evWithWebkit.webkitCompassHeading;
      } else if (typeof e.alpha === 'number') {
        nextHeading = (360 - e.alpha) % 360;
      }
      if (nextHeading !== null && Number.isFinite(nextHeading)) {
        setSensorActive(true);
        setHeadingDeg(Math.round(((nextHeading % 360) + 360) % 360));
      }
    };

    window.addEventListener('deviceorientation', onOrient, true);
    return () => window.removeEventListener('deviceorientation', onOrient, true);
  }, []);

  const requestCompassPermission = async () => {
    try {
      const devOrient = window.DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      if (typeof devOrient?.requestPermission === 'function') {
        const res = await devOrient.requestPermission();
        if (res === 'granted') {
          setNeedsIosPermission(false);
          setSensorActive(true);
          window.addEventListener(
            'deviceorientation',
            (e: DeviceOrientationEvent) => {
              const evWithWebkit = e as DeviceOrientationEvent & {
                webkitCompassHeading?: number;
              };
              const val =
                typeof evWithWebkit.webkitCompassHeading === 'number'
                  ? evWithWebkit.webkitCompassHeading
                  : typeof e.alpha === 'number'
                    ? (360 - e.alpha) % 360
                    : null;
              if (val !== null) {
                setHeadingDeg(Math.round(((val % 360) + 360) % 360));
              }
            },
            true
          );
        }
      }
    } catch {
      setNeedsIosPermission(false);
    }
  };

  const activePin =
    mode === 'wayback'
      ? wayBackPin
      : mode === 'target' && targetCoords
        ? { ...targetCoords, label: targetLabel }
        : null;

  const targetBearing = activePin
    ? computeBearingDeg(currentCoords, activePin)
    : 0;
  const relativeArrowDeg = ((targetBearing - headingDeg) % 360 + 360) % 360;
  const distanceKm = activePin ? computeHaversineKm(currentCoords, activePin) : 0;

  const handleDropWayBackPin = () => {
    const label = 'Return Pin (Stay / Vehicle)';
    const nextPin = {
      lat: currentCoords.lat,
      lng: currentCoords.lng,
      label,
    };
    setWayBackPin(nextPin);
    setMode('wayback');
    if (typeof window !== 'undefined') {
      localStorage.setItem('vg_wayback_pin_v1', JSON.stringify(nextPin));
    }
    onSaveReturnPin?.(currentCoords, label);
  };

  if (compact) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="relative w-11 h-11 rounded-full border-2 border-[#0D9488] bg-slate-50 dark:bg-[#061021] flex items-center justify-center shrink-0">
            <span className="absolute top-0.5 text-[8px] font-bold text-[#0D9488]">N</span>
            <Navigation
              className="w-5 h-5 text-[#EA580C] transition-transform duration-150"
              style={{ transform: `rotate(${relativeArrowDeg}deg)` }}
            />
          </div>
          <div>
            <div className="font-mono text-sm font-bold text-[#0B1D3A] dark:text-white tabular-nums">
              {headingDeg}° {getCardinalDirection(headingDeg)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {activePin
                ? `${distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m` : `${distanceKm.toFixed(1)} km`} to ${activePin.label}`
                : sensorActive
                  ? 'Live sensor heading'
                  : 'Manual compass dial'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {needsIosPermission && (
            <button
              type="button"
              onClick={() => void requestCompassPermission()}
              className="px-2.5 py-1.5 rounded-lg bg-[#0D9488] text-white text-[11px] font-semibold cursor-pointer"
            >
              Enable Sensor
            </button>
          )}
          <button
            type="button"
            onClick={handleDropWayBackPin}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-[#0B1D3A] dark:text-slate-200 hover:border-[#0D9488] cursor-pointer"
          >
            Find Way Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="w-5 h-5 text-[#0D9488]" />
          <div>
            <h3 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
              Compass &amp; Find-My-Way-Back Wayfinder
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Works offline with device magnetometer or manual dial calibration.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {needsIosPermission && (
            <button
              type="button"
              onClick={() => void requestCompassPermission()}
              className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
            >
              Allow Compass Sensor
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCalibrateTip((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Calibrate</span>
          </button>
        </div>
      </div>

      {showCalibrateTip && (
        <div className="rounded-xl bg-teal-50 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-500/25 p-3 text-xs text-teal-900 dark:text-teal-200">
          Tilt and wave your phone smoothly in a slow <strong>figure-8 motion</strong> twice away from magnetic phone cases or car dashboard mounts to re-zero the magnetometer.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
        {/* Visual Dial */}
        <div className="flex flex-col items-center justify-center py-3">
          <div className="relative w-44 h-44 rounded-full border-4 border-[#0B1D3A]/15 dark:border-teal-500/30 bg-slate-50 dark:bg-[#061021] flex items-center justify-center shadow-inner">
            <span className="absolute top-2 text-xs font-bold text-[#EA580C]">N</span>
            <span className="absolute right-2.5 text-[11px] font-bold text-slate-400">E</span>
            <span className="absolute bottom-2 text-[11px] font-bold text-slate-400">S</span>
            <span className="absolute left-2.5 text-[11px] font-bold text-slate-400">W</span>

            <div
              className="w-28 h-28 rounded-full border border-dashed border-[#0D9488]/50 flex items-center justify-center transition-transform duration-150"
              style={{ transform: `rotate(${relativeArrowDeg}deg)` }}
            >
              <Navigation className="w-9 h-9 text-[#0D9488]" />
            </div>

            <div className="absolute -bottom-3 px-3 py-0.5 rounded-full bg-[#0B1D3A] dark:bg-[#0D9488] text-white font-mono text-xs font-bold tabular-nums">
              {headingDeg}° {getCardinalDirection(headingDeg)}
            </div>
          </div>
        </div>

        {/* Bearing Controls */}
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'north' as const, label: 'True North' },
                ...(targetCoords ? [{ id: 'target' as const, label: 'Trip Target' }] : []),
                { id: 'wayback' as const, label: 'Way-Back Pin' },
              ]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  mode === opt.id
                    ? 'bg-[#0D9488] text-white'
                    : 'bg-slate-100 dark:bg-[#061021] text-slate-700 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3 text-xs space-y-1">
            <div className="font-semibold text-[#0B1D3A] dark:text-white">
              {activePin ? activePin.label : 'True Magnetic North Reference'}
            </div>
            <div className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
              {activePin
                ? `Bearing ${targetBearing}° ${getCardinalDirection(targetBearing)} · ${
                    distanceKm < 1
                      ? `${Math.round(distanceKm * 1000)} m away`
                      : `${distanceKm.toFixed(2)} km away`
                  }`
                : 'Point top of phone with arrow to face due North.'}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDropWayBackPin}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EA580C] hover:bg-orange-600 text-white text-xs font-bold cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>Save Return Pin Here</span>
            </button>
            <button
              type="button"
              onClick={() => setHeadingDeg((prev) => (prev + 45) % 360)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Step +45°</span>
            </button>
          </div>

          {!sensorActive && (
            <div className="space-y-1">
              <label className="text-[11px] text-slate-500 dark:text-slate-400 block">
                Manual Heading Fallback ({headingDeg}° {getCardinalDirection(headingDeg)}):
              </label>
              <input
                type="range"
                min={0}
                max={359}
                value={headingDeg}
                onChange={(e) => setHeadingDeg(Number(e.target.value))}
                className="w-full accent-[#0D9488]"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
