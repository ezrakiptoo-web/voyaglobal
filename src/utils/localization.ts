import { CURRENCY_RATE_MAP, SUPPORTED_CURRENCIES } from '../config/countryConfig';
import type {
  DateFormatPref,
  DistanceUnit,
  SupportedCurrencyCode,
  TemperatureUnit,
  TimeFormatPref,
} from '../types';

export function convertUsdToCurrency(
  amountUsd: number,
  currencyCode: SupportedCurrencyCode,
  fxRates: Record<string, number> = CURRENCY_RATE_MAP
): number {
  const rate = fxRates[currencyCode] ?? CURRENCY_RATE_MAP[currencyCode] ?? 1;
  return Number((amountUsd * rate).toFixed(4));
}

export function formatCurrencyAmount(
  amountUsd: number,
  currencyCode: SupportedCurrencyCode,
  fxRates: Record<string, number> = CURRENCY_RATE_MAP
): string {
  const converted = convertUsdToCurrency(amountUsd, currencyCode, fxRates);
  const meta = SUPPORTED_CURRENCIES.find((c) => c.code === currencyCode);
  const digits = meta ? meta.decimals : 2;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(converted);
  } catch {
    return `${currencyCode} ${converted.toFixed(digits)}`;
  }
}

export function formatDualCurrency(
  amountUsd: number,
  userCurrency: SupportedCurrencyCode,
  localCurrency: SupportedCurrencyCode,
  fxRates: Record<string, number> = CURRENCY_RATE_MAP
): {
  primary: string;
  local: string;
  showLocalBeside: boolean;
  combined: string;
} {
  const primary = formatCurrencyAmount(amountUsd, userCurrency, fxRates);
  const local = formatCurrencyAmount(amountUsd, localCurrency, fxRates);
  const showLocalBeside = userCurrency !== localCurrency;
  return {
    primary,
    local,
    showLocalBeside,
    combined: showLocalBeside ? `${primary} (${local})` : primary,
  };
}

export function formatDistanceValue(km: number, unit: DistanceUnit): string {
  if (!Number.isFinite(km)) return `0 ${unit}`;
  if (unit === 'mi') {
    const miles = km * 0.621371;
    return `${miles >= 100 ? Math.round(miles).toLocaleString() : miles.toFixed(1)} mi`;
  }
  return `${km >= 100 ? Math.round(km).toLocaleString() : km.toFixed(1)} km`;
}

export function formatTemperatureValue(celsius: number, unit: TemperatureUnit): string {
  if (!Number.isFinite(celsius)) return `--°${unit}`;
  if (unit === 'F') {
    return `${Math.round((celsius * 9) / 5 + 32)}°F`;
  }
  return `${Math.round(celsius)}°C`;
}

export function formatTimeInZone(
  dateInput: Date | number,
  timezone: string,
  timeFormat: TimeFormatPref = '24h'
): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: timeFormat === '12h',
    }).format(typeof dateInput === 'number' ? new Date(dateInput) : dateInput);
  } catch {
    return new Date(dateInput).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: timeFormat === '12h',
    });
  }
}

export function formatDateInZone(
  dateInput: Date | number,
  timezone: string,
  dateFormat: DateFormatPref = 'YYYY-MM-DD'
): string {
  const d = typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const yyyy = parts.find((p) => p.type === 'year')?.value || '2026';
    const mm = parts.find((p) => p.type === 'month')?.value || '01';
    const dd = parts.find((p) => p.type === 'day')?.value || '01';
    if (dateFormat === 'DD/MM/YYYY') return `${dd}/${mm}/${yyyy}`;
    if (dateFormat === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
    return `${yyyy}-${mm}-${dd}`;
  } catch {
    return d.toISOString().slice(0, 10);
  }
}
