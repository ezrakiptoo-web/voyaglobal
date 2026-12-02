import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Minus,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GLOBAL_CITIES } from '../data/globalData';
import { safeParseResponseJson } from '../utils/safeFetch';

export interface CurrencyMeta {
  code: string;
  name: string;
  symbol: string;
  fallbackPerUsd: number;
}

export const WORLD_CURRENCIES: CurrencyMeta[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', fallbackPerUsd: 1 },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', fallbackPerUsd: 129.5 },
  { code: 'EUR', name: 'Euro', symbol: '€', fallbackPerUsd: 0.92 },
  { code: 'GBP', name: 'British Pound', symbol: '£', fallbackPerUsd: 0.79 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', fallbackPerUsd: 153.4 },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', fallbackPerUsd: 3.6725 },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', fallbackPerUsd: 17.85 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', fallbackPerUsd: 1.39 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', fallbackPerUsd: 1.53 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF', fallbackPerUsd: 0.88 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', fallbackPerUsd: 7.18 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', fallbackPerUsd: 84.4 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', fallbackPerUsd: 1.34 },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', fallbackPerUsd: 1650 },
  { code: 'EGP', name: 'Egyptian Pound', symbol: 'E£', fallbackPerUsd: 49.2 },
  { code: 'MAD', name: 'Moroccan Dirham', symbol: 'MAD', fallbackPerUsd: 9.85 },
  { code: 'TZS', name: 'Tanzanian Shilling', symbol: 'TSh', fallbackPerUsd: 2680 },
  { code: 'UGX', name: 'Ugandan Shilling', symbol: 'USh', fallbackPerUsd: 3680 },
  { code: 'RWF', name: 'Rwandan Franc', symbol: 'RF', fallbackPerUsd: 1365 },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR', fallbackPerUsd: 3.75 },
  { code: 'QAR', name: 'Qatari Riyal', symbol: 'QAR', fallbackPerUsd: 3.64 },
  { code: 'TRY', name: 'Turkish Lira', symbol: '₺', fallbackPerUsd: 34.3 },
  { code: 'BRL', name: 'Brazilian Real', symbol: 'R$', fallbackPerUsd: 5.75 },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$', fallbackPerUsd: 20.1 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', fallbackPerUsd: 1390 },
  { code: 'SEK', name: 'Swedish Krona', symbol: 'kr', fallbackPerUsd: 10.75 },
  { code: 'NOK', name: 'Norwegian Krone', symbol: 'kr', fallbackPerUsd: 10.95 },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', fallbackPerUsd: 1.67 },
  { code: 'IDR', name: 'Indonesian Rupiah', symbol: 'Rp', fallbackPerUsd: 15850 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', fallbackPerUsd: 34.4 },
  { code: 'PEN', name: 'Peruvian Sol', symbol: 'S/', fallbackPerUsd: 3.76 },
  { code: 'ISK', name: 'Icelandic Króna', symbol: 'kr', fallbackPerUsd: 138.2 },
];

const DEFAULT_RATES: Record<string, number> = Object.fromEntries(
  WORLD_CURRENCIES.map((c) => [c.code, c.fallbackPerUsd])
);

const QUICK_PAIRS: Array<{ from: string; to: string }> = [
  { from: 'USD', to: 'KES' },
  { from: 'KES', to: 'USD' },
  { from: 'USD', to: 'EUR' },
  { from: 'USD', to: 'GBP' },
  { from: 'USD', to: 'JPY' },
  { from: 'USD', to: 'AED' },
  { from: 'EUR', to: 'GBP' },
];

const MATRIX_CODES = ['USD', 'KES', 'EUR', 'GBP', 'JPY', 'AED', 'ZAR', 'CAD'];

export function getCityCurrencyCode(cityId: string): string {
  const city = GLOBAL_CITIES.find((c) => c.id === cityId);
  if (!city) return 'USD';
  const match = city.currency.match(/^[A-Z]{3}/);
  const code = match ? match[0] : 'USD';
  return DEFAULT_RATES[code] ? code : 'USD';
}

function formatMoney(value: number, code: string): string {
  if (!Number.isFinite(value)) return '0.00';
  const zeroDecimal =
    code === 'JPY' ||
    code === 'KRW' ||
    code === 'UGX' ||
    code === 'TZS' ||
    code === 'RWF' ||
    code === 'IDR';
  try {
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: zeroDecimal ? 0 : 2,
      maximumFractionDigits: zeroDecimal ? 0 : 2,
    }).format(value);
  } catch {
    return value.toFixed(zeroDecimal ? 0 : 2);
  }
}

function formatTrendRate(value: number, code: string): string {
  if (!Number.isFinite(value)) return '0.00';
  if (value >= 1000) {
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  }
  if (value >= 50) {
    return value.toFixed(2);
  }
  if (code === 'USD') {
    return value.toFixed(4);
  }
  return value.toFixed(4);
}

interface FxHistoryPoint {
  date: string;
  label: string;
  rate: number;
}

interface FxHistoryResponse {
  currency: string;
  source: 'live' | 'reference';
  points: FxHistoryPoint[];
  changePct: number;
  minRate: number;
  maxRate: number;
}

function CityUsdTrendChart({
  cityName,
  cityCurrency,
  currentUsdRate,
  refreshKey,
}: {
  cityName: string;
  cityCurrency: string;
  currentUsdRate: number;
  refreshKey: number;
}) {
  const gradientId = useId().replace(/:/g, '');
  const [history, setHistory] = useState<FxHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const loadHistory = async () => {
      try {
        const refreshParam = refreshKey > 0 ? '&refresh=1' : '';
        const res = await fetch(
          `/api/fx/history?currency=${encodeURIComponent(cityCurrency)}&days=30${refreshParam}`
        );
        if (!res.ok) throw new Error('Unable to load FX history');
        const parsed = await safeParseResponseJson<FxHistoryResponse>(res);
        if (!parsed.ok || !parsed.data) {
          throw new Error(parsed.error || 'Invalid FX history payload');
        }
        const data = parsed.data;
        if (!cancelled && Array.isArray(data.points) && data.points.length > 0) {
          setHistory(data);
        }
      } catch {
        if (!cancelled) {
          const today = new Date();
          const fallbackPoints: FxHistoryPoint[] = Array.from({ length: 30 }, (_, i) => {
            const d = new Date(
              Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (29 - i))
            );
            return {
              date: d.toISOString().slice(0, 10),
              label: d.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                timeZone: 'UTC',
              }),
              rate: currentUsdRate,
            };
          });
          setHistory({
            currency: cityCurrency,
            source: 'reference',
            points: fallbackPoints,
            changePct: 0,
            minRate: currentUsdRate,
            maxRate: currentUsdRate,
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [cityCurrency, currentUsdRate, refreshKey]);

  const points = history?.points || [];
  const minRate = history?.minRate ?? currentUsdRate;
  const maxRate = history?.maxRate ?? currentUsdRate;
  const changePct = history?.changePct ?? 0;

  const [yMin, yMax] = useMemo(() => {
    if (points.length === 0) return [0, 2];
    const span = maxRate - minRate;
    const pad = span > 0 ? span * 0.22 : Math.max(maxRate * 0.005, 0.005);
    return [Math.max(0, minRate - pad), maxRate + pad];
  }, [points.length, minRate, maxRate]);

  const isUp = changePct > 0.01;
  const isDown = changePct < -0.01;
  const firstLabel = points[0]?.label || '';
  const lastLabel = points[points.length - 1]?.label || '';

  return (
    <div className="p-3.5 sm:p-4 rounded-xl bg-neutral-50/90 dark:bg-black/80 border border-neutral-200 dark:border-orange-500/20">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-semibold text-neutral-900 dark:text-neutral-100">
              30-Day Sparkline · 1 USD → {cityCurrency}
            </span>
            <span className="text-neutral-400" aria-hidden="true">
              ·
            </span>
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {cityName}
            </span>
          </div>
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums mt-0.5">
            30d Low {formatTrendRate(minRate, cityCurrency)} / High {formatTrendRate(maxRate, cityCurrency)} {cityCurrency}
          </div>
        </div>

        <div
          className={`inline-flex items-center gap-1 text-[11px] font-mono font-semibold tabular-nums ${
            isUp
              ? 'text-emerald-700 dark:text-emerald-400'
              : isDown
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-neutral-600 dark:text-neutral-300'
          }`}
        >
          {isUp ? (
            <TrendingUp className="w-3.5 h-3.5" />
          ) : isDown ? (
            <TrendingDown className="w-3.5 h-3.5" />
          ) : (
            <Minus className="w-3.5 h-3.5" />
          )}
          <span>
            {isUp ? 'Up' : isDown ? 'Down' : 'Flat'}{' '}
            {changePct > 0 ? `+${changePct.toFixed(2)}%` : `${changePct.toFixed(2)}%`} (30d)
          </span>
        </div>
      </div>

      <div className="h-[68px] w-full">
        {loading && points.length === 0 ? (
          <div className="h-full w-full rounded-lg bg-neutral-200/50 dark:bg-neutral-900/70 animate-pulse flex items-center justify-center text-[11px] text-neutral-500 dark:text-neutral-400">
            Loading 30-day USD/{cityCurrency} trend...
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 4, right: 4, left: 4, bottom: 2 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f97316" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#f97316" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <XAxis dataKey="label" hide />
              <YAxis hide domain={[yMin, yMax]} />
              <Tooltip
                cursor={{ stroke: '#f97316', strokeWidth: 1, strokeDasharray: '3 3' }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const point = payload[0]?.payload as FxHistoryPoint | undefined;
                  if (!point) return null;
                  return (
                    <div className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-md text-[11px]">
                      <div className="text-neutral-500 dark:text-neutral-400">{point.date}</div>
                      <div className="font-mono font-semibold text-neutral-950 dark:text-white tabular-nums">
                        1 USD = {formatTrendRate(point.rate, cityCurrency)} {cityCurrency}
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="rate"
                stroke="#f97316"
                strokeWidth={2}
                fillOpacity={1}
                fill={`url(#${gradientId})`}
                dot={false}
                activeDot={{ r: 3.5, fill: '#f97316', stroke: '#ffffff', strokeWidth: 1.5 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {points.length > 1 && (
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-neutral-400 dark:text-neutral-500 mt-1">
          <span>{firstLabel}</span>
          <span>
            {history?.source === 'live' ? 'Live 30d market feed' : '30d reference trend'}
          </span>
          <span>{lastLabel}</span>
        </div>
      )}
    </div>
  );
}

interface CurrencyConverterCoreProps {
  selectedCityId: string;
  walletBalanceUsd?: number;
  compact?: boolean;
}

function CurrencyConverterCore({
  selectedCityId,
  walletBalanceUsd = 0,
  compact = false,
}: CurrencyConverterCoreProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const cityCurrency = getCityCurrencyCode(selectedCityId);

  const [amountInput, setAmountInput] = useState('100');
  const [fromCurrency, setFromCurrency] = useState('USD');
  const [toCurrency, setToCurrency] = useState(() =>
    cityCurrency === 'USD' ? 'EUR' : cityCurrency
  );
  const [rates, setRates] = useState<Record<string, number>>(DEFAULT_RATES);
  const [rateSource, setRateSource] = useState<'live' | 'reference'>('reference');
  const [updatedAt, setUpdatedAt] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const fetchRates = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    if (forceRefresh) {
      setHistoryRefreshKey((k) => k + 1);
    }
    try {
      const url = forceRefresh ? '/api/fx/rates?refresh=1' : '/api/fx/rates';
      const res = await fetch(url);
      if (!res.ok) throw new Error('Unable to load exchange rates.');
      const parsed = await safeParseResponseJson<{
        rates?: Record<string, number>;
        source?: 'live' | 'reference';
        updatedAt?: string;
      }>(res);
      if (!parsed.ok || !parsed.data) {
        throw new Error(parsed.error || 'Invalid FX rates payload');
      }
      const data = parsed.data;
      if (data.rates && typeof data.rates === 'object') {
        setRates({ ...DEFAULT_RATES, ...data.rates });
      }
      setRateSource(data.source === 'live' ? 'live' : 'reference');
      setUpdatedAt(data.updatedAt || new Date().toISOString());
    } catch {
      setRates(DEFAULT_RATES);
      setRateSource('reference');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRates(false);
  }, [fetchRates]);

  // Sync destination local currency smoothly when city changes
  useEffect(() => {
    const target = cityCurrency === fromCurrency ? (fromCurrency === 'USD' ? 'EUR' : 'USD') : cityCurrency;
    setToCurrency(target);
  }, [cityCurrency]); // eslint-disable-line react-hooks/exhaustive-deps

  const numericAmount = useMemo(() => {
    const val = Number(amountInput);
    return Number.isFinite(val) && val >= 0 ? val : 0;
  }, [amountInput]);

  const conversion = useMemo(() => {
    const fromRate = rates[fromCurrency] || 1;
    const toRate = rates[toCurrency] || 1;
    const unitRate = toRate / fromRate;
    const inverseRate = fromRate / toRate;
    const result = numericAmount * unitRate;
    return {
      unitRate,
      inverseRate,
      result,
    };
  }, [rates, fromCurrency, toCurrency, numericAmount]);

  const toMeta = useMemo(
    () => WORLD_CURRENCIES.find((c) => c.code === toCurrency) || WORLD_CURRENCIES[1],
    [toCurrency]
  );

  const fromMeta = useMemo(
    () => WORLD_CURRENCIES.find((c) => c.code === fromCurrency) || WORLD_CURRENCIES[0],
    [fromCurrency]
  );

  const matrixRows = useMemo(() => {
    const fromRate = rates[fromCurrency] || 1;
    return MATRIX_CODES.map((code) => {
      const meta = WORLD_CURRENCIES.find((c) => c.code === code)!;
      const targetRate = rates[code] || meta.fallbackPerUsd;
      const converted = numericAmount * (targetRate / fromRate);
      return {
        ...meta,
        converted,
      };
    });
  }, [rates, fromCurrency, numericAmount]);

  const handleSwap = () => {
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
  };

  const handleCopy = async () => {
    const summary = `${formatMoney(numericAmount, fromCurrency)} ${fromCurrency} = ${formatMoney(conversion.result, toCurrency)} ${toCurrency}`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const updatedLabel = updatedAt
    ? new Date(updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : 'Now';

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
            Travel Currency Converter
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            {rateSource === 'live' ? 'Live market rates' : 'Reference market rates'}
            <span aria-hidden="true"> · </span>
            Destination currency: {activeCity.city} ({cityCurrency})
            <span aria-hidden="true"> · </span>
            Updated {updatedLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchRates(true)}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:border-orange-400 disabled:opacity-50 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-orange-600 dark:text-orange-400 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Refreshing...' : 'Refresh Rates'}</span>
        </button>
      </div>

      {/* Main Converter Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-4 space-y-1.5">
          <label
            htmlFor={`fx-amount-${compact ? 'modal' : 'page'}`}
            className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
          >
            Amount ({fromMeta.symbol})
          </label>
          <input
            id={`fx-amount-${compact ? 'modal' : 'page'}`}
            type="number"
            min={0}
            step="any"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="0.00"
            className="w-full px-3.5 py-2.5 text-base rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono font-semibold tabular-nums focus:outline-none focus:border-orange-500"
          />
        </div>

        <div className="md:col-span-3 space-y-1.5">
          <label
            htmlFor={`fx-from-${compact ? 'modal' : 'page'}`}
            className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
          >
            From
          </label>
          <select
            id={`fx-from-${compact ? 'modal' : 'page'}`}
            value={fromCurrency}
            onChange={(e) => setFromCurrency(e.target.value)}
            className="w-full px-3 py-2.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer focus:outline-none focus:border-orange-500"
          >
            {WORLD_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2 flex justify-center">
          <button
            type="button"
            onClick={handleSwap}
            title="Swap currencies"
            aria-label="Swap currencies"
            className="w-full md:w-11 h-[42px] rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black hover:border-orange-500 text-orange-600 dark:text-orange-400 flex items-center justify-center transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
        </div>

        <div className="md:col-span-3 space-y-1.5">
          <label
            htmlFor={`fx-to-${compact ? 'modal' : 'page'}`}
            className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
          >
            To
          </label>
          <select
            id={`fx-to-${compact ? 'modal' : 'page'}`}
            value={toCurrency}
            onChange={(e) => setToCurrency(e.target.value)}
            className="w-full px-3 py-2.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer focus:outline-none focus:border-orange-500"
          >
            {WORLD_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Conversion Result Display */}
      <div className="p-4 sm:p-5 rounded-xl bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-orange-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="text-xs text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
            {formatMoney(numericAmount, fromCurrency)} {fromMeta.name} ({fromCurrency}) equals
          </div>
          <div className="font-mono text-2xl sm:text-3xl font-bold text-orange-600 dark:text-orange-400 tabular-nums truncate">
            {toMeta.symbol} {formatMoney(conversion.result, toCurrency)}{' '}
            <span className="text-base font-semibold text-neutral-700 dark:text-neutral-300">
              {toCurrency}
            </span>
          </div>
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
            1 {fromCurrency} = {conversion.unitRate.toFixed(4)} {toCurrency}
            <span aria-hidden="true"> · </span>
            1 {toCurrency} = {conversion.inverseRate.toFixed(6)} {fromCurrency}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-semibold shrink-0 cursor-pointer self-start sm:self-center"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy Rate'}</span>
        </button>
      </div>

      {/* 7-Day Selected City Currency Trend (shown in CurrencyConverterModal) */}
      {compact && (
        <CityUsdTrendChart
          cityName={activeCity.city}
          cityCurrency={cityCurrency}
          currentUsdRate={rates[cityCurrency] || 1}
          refreshKey={historyRefreshKey}
        />
      )}

      {/* Quick Presets & Popular Travel Pairs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 mr-1">
            Amounts:
          </span>
          {['10', '50', '100', '500', '1000'].map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => setAmountInput(val)}
              className={`px-2.5 py-1 rounded-md text-xs font-mono tabular-nums border cursor-pointer transition-colors ${
                amountInput === val
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
              }`}
            >
              {val}
            </button>
          ))}
          {walletBalanceUsd > 0 && (
            <button
              type="button"
              onClick={() => {
                setFromCurrency('USD');
                setAmountInput(walletBalanceUsd.toFixed(2));
              }}
              className="px-2.5 py-1 rounded-md text-xs font-mono tabular-nums border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-950/70 cursor-pointer"
            >
              Wallet (${walletBalanceUsd.toFixed(2)})
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-neutral-500 dark:text-neutral-400 mr-1">
            Pairs:
          </span>
          {QUICK_PAIRS.map((pair) => {
            const active = fromCurrency === pair.from && toCurrency === pair.to;
            return (
              <button
                key={`${pair.from}-${pair.to}`}
                type="button"
                onClick={() => {
                  setFromCurrency(pair.from);
                  setToCurrency(pair.to);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-mono border cursor-pointer transition-colors ${
                  active
                    ? 'bg-neutral-950 dark:bg-orange-600 text-white border-neutral-950 dark:border-orange-600'
                    : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
                }`}
              >
                {pair.from}/{pair.to}
              </button>
            );
          })}
        </div>
      </div>

      {/* Multi-Currency Travel Matrix */}
      <div className="pt-3 border-t border-neutral-100 dark:border-orange-500/15">
        <div className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-2.5">
          {formatMoney(numericAmount, fromCurrency)} {fromCurrency} Across Key Travel Currencies
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {matrixRows.map((row) => (
            <button
              key={row.code}
              type="button"
              onClick={() => setToCurrency(row.code)}
              className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                row.code === toCurrency
                  ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/35'
                  : 'border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black hover:border-orange-400'
              }`}
            >
              <div className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 truncate">
                {row.code} · {row.name}
              </div>
              <div className="font-mono text-sm font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5 truncate">
                {row.symbol} {formatMoney(row.converted, row.code)}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

interface CurrencyConverterPanelProps {
  selectedCityId: string;
  walletBalanceUsd?: number;
}

export function CurrencyConverterPanel({
  selectedCityId,
  walletBalanceUsd = 0,
}: CurrencyConverterPanelProps) {
  return (
    <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm">
      <CurrencyConverterCore
        selectedCityId={selectedCityId}
        walletBalanceUsd={walletBalanceUsd}
      />
    </section>
  );
}

interface CurrencyConverterModalProps {
  open: boolean;
  onClose: () => void;
  selectedCityId: string;
  walletBalanceUsd?: number;
}

export function CurrencyConverterModal({
  open,
  onClose,
  selectedCityId,
  walletBalanceUsd = 0,
}: CurrencyConverterModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Travel Currency Converter"
    >
      <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl p-6 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Currency Converter"
          className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer absolute top-4 right-4"
        >
          <X className="w-4 h-4" />
        </button>

        <CurrencyConverterCore
          selectedCityId={selectedCityId}
          walletBalanceUsd={walletBalanceUsd}
          compact
        />
      </div>
    </div>
  );
}
