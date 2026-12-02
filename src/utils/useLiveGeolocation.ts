import { useCallback, useEffect, useState } from 'react';

export interface GeoCoordinates {
  lat: number;
  lng: number;
}

export type GeolocationStatus =
  | 'locating'
  | 'active'
  | 'denied'
  | 'unavailable'
  | 'error';

export function calculateDistanceKm(a: GeoCoordinates, b: GeoCoordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatPhysicalDistanceKm(distanceKm: number): string {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) {
    return 'Distance unavailable';
  }
  if (distanceKm < 1) {
    const meters = Math.max(10, Math.round((distanceKm * 1000) / 10) * 10);
    return `${meters} m away`;
  }
  if (distanceKm < 10) {
    return `${distanceKm.toFixed(1)} km away`;
  }
  return `${Math.round(distanceKm).toLocaleString()} km away`;
}

export function useLiveGeolocation() {
  const [coords, setCoords] = useState<GeoCoordinates | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [status, setStatus] = useState<GeolocationStatus>(() =>
    typeof navigator !== 'undefined' && 'geolocation' in navigator
      ? 'locating'
      : 'unavailable'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastUpdatedMs, setLastUpdatedMs] = useState<number | null>(null);
  const [watchNonce, setWatchNonce] = useState(0);

  const refreshLocation = useCallback(() => {
    setWatchNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setStatus('unavailable');
      setErrorMessage('Device geolocation is not supported in this browser.');
      return;
    }

    let cancelled = false;
    setStatus((prev) => (prev === 'active' && coords ? 'active' : 'locating'));
    setErrorMessage(null);

    const onSuccess = (pos: GeolocationPosition) => {
      if (cancelled) return;
      setCoords({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      });
      setAccuracyMeters(
        typeof pos.coords.accuracy === 'number'
          ? Math.round(pos.coords.accuracy)
          : null
      );
      setStatus('active');
      setErrorMessage(null);
      setLastUpdatedMs(Date.now());
    };

    const onError = (err: GeolocationPositionError) => {
      if (cancelled) return;
      if (err.code === err.PERMISSION_DENIED) {
        setStatus('denied');
        setErrorMessage('Location permission denied. Enable GPS access to see live distances.');
      } else {
        setStatus('error');
        setErrorMessage(err.message || 'Unable to determine current GPS coordinates.');
      }
    };

    const options: PositionOptions = {
      enableHighAccuracy: true,
      maximumAge: 15000,
      timeout: 10000,
    };

    navigator.geolocation.getCurrentPosition(onSuccess, onError, options);
    const watchId = navigator.geolocation.watchPosition(onSuccess, onError, options);

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchNonce]);

  return {
    coords,
    accuracyMeters,
    status,
    errorMessage,
    lastUpdatedMs,
    refreshLocation,
  };
}
