export const CITY_TIMEZONES: Record<string, { label: string; tz: string; utcOffsetApprox: number }> = {
  nairobi: { label: 'Nairobi, Kenya', tz: 'Africa/Nairobi', utcOffsetApprox: 3 },
  london: { label: 'London, UK', tz: 'Europe/London', utcOffsetApprox: 0 },
  tokyo: { label: 'Tokyo, Japan', tz: 'Asia/Tokyo', utcOffsetApprox: 9 },
  paris: { label: 'Paris, France', tz: 'Europe/Paris', utcOffsetApprox: 1 },
  dubai: { label: 'Dubai, UAE', tz: 'Asia/Dubai', utcOffsetApprox: 4 },
  newyork: { label: 'New York, USA', tz: 'America/New_York', utcOffsetApprox: -5 },
  capetown: { label: 'Cape Town, SA', tz: 'Africa/Johannesburg', utcOffsetApprox: 2 },
  bali: { label: 'Bali, Indonesia', tz: 'Asia/Makassar', utcOffsetApprox: 8 },
};

export interface TimePrefs {
  homeTz: string;
  homeLabel: string;
  use24Hour: boolean;
  pinnedCityIds: string[];
  lastSeenDestTz?: string;
}

const PREFS_KEY = 'vg_world_time_prefs_v1';

export function detectBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function loadTimePrefs(): TimePrefs {
  const browserTz = detectBrowserTimezone();
  const defaults: TimePrefs = {
    homeTz: browserTz,
    homeLabel: browserTz.split('/').pop()?.replace(/_/g, ' ') || 'Home',
    use24Hour: false,
    pinnedCityIds: ['london', 'newyork', 'tokyo'],
    lastSeenDestTz: '',
  };
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<TimePrefs>;
    return {
      homeTz: parsed.homeTz || defaults.homeTz,
      homeLabel: parsed.homeLabel || defaults.homeLabel,
      use24Hour: Boolean(parsed.use24Hour),
      pinnedCityIds: Array.isArray(parsed.pinnedCityIds) ? parsed.pinnedCityIds : defaults.pinnedCityIds,
      lastSeenDestTz: parsed.lastSeenDestTz || '',
    };
  } catch {
    return defaults;
  }
}

export function saveTimePrefs(next: TimePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function formatClockInTz(date: Date, timeZone: string, use24Hour: boolean): {
  time: string;
  dayDate: string;
  hour24: number;
} {
  try {
    const time = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: !use24Hour,
    }).format(date);

    const dayDate = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(date);

    const hourParts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      hour12: false,
    }).formatToParts(date);
    const hourVal = Number(hourParts.find((p) => p.type === 'hour')?.value || '12') % 24;

    return { time, dayDate, hour24: hourVal };
  } catch {
    return {
      time: date.toLocaleTimeString(),
      dayDate: date.toLocaleDateString(),
      hour24: date.getHours(),
    };
  }
}

export function getUtcOffsetHours(timeZone: string, refDate = new Date()): number {
  try {
    const utcStr = refDate.toLocaleString('en-US', { timeZone: 'UTC' });
    const tzStr = refDate.toLocaleString('en-US', { timeZone });
    const diffMs = new Date(tzStr).getTime() - new Date(utcStr).getTime();
    return Number((diffMs / 3600000).toFixed(1));
  } catch {
    return 0;
  }
}

export function computeBestTimeToCallHome(homeTz: string, localTz: string): {
  overlapHoursLocal: number[];
  summary: string;
  jetLagShiftHours: number;
  jetLagTip: string;
} {
  const now = new Date();
  const homeOffset = getUtcOffsetHours(homeTz, now);
  const localOffset = getUtcOffsetHours(localTz, now);
  const shift = Number((localOffset - homeOffset).toFixed(1));
  const overlapHoursLocal: number[] = [];

  for (let localHr = 7; localHr <= 22; localHr++) {
    const homeHr = ((localHr - shift) % 24 + 24) % 24;
    if (homeHr >= 8 && homeHr <= 21) {
      overlapHoursLocal.push(localHr);
    }
  }

  const fmtHr = (h: number) => `${String(h).padStart(2, '0')}:00`;
  const summary =
    overlapHoursLocal.length > 0
      ? `Best call window: ${fmtHr(overlapHoursLocal[0])}–${fmtHr(overlapHoursLocal[overlapHoursLocal.length - 1])} local time`
      : 'Home is ~11–13h offset — schedule brief check-ins around 08:00 or 20:00.';

  const absShift = Math.abs(shift);
  const jetLagTip =
    absShift <= 2
      ? 'Minimal time-zone shift (< 2h). Keep your normal sleep and meal times.'
      : shift > 2
        ? `Heading ${absShift}h east: seek bright morning sunlight locally, hydrate early, and advance dinner 1h before bedtime.`
        : `Heading ${absShift}h west: get late-afternoon daylight locally and delay sleep until 21:30–22:00 local time.`;

  return { overlapHoursLocal, summary, jetLagShiftHours: shift, jetLagTip };
}

export function convertBookingReminderToLocalLabel(dateStr: string, localTz: string): string {
  const target = new Date(`${dateStr}T09:00:00Z`);
  if (Number.isNaN(target.getTime())) return `${dateStr} · Local`;
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: localTz,
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(target);
  } catch {
    return dateStr;
  }
}
