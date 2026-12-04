import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type { BookingRecord, PlaceTransactionRecord, TripBudgetRecord } from '../types';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import { convertUsdToCurrency, formatCurrencyAmount } from '../utils/localization';
import { computeBudgetGuardSnapshot } from '../utils/budgetGuard';

interface BudgetGuardBannerProps {
  dailySpendLimitUsd?: number;
  budgets: TripBudgetRecord[];
  bookings: BookingRecord[];
  transactions: PlaceTransactionRecord[];
  compact?: boolean;
  onUpdateDailyLimit?: (limitUsd: number) => Promise<void>;
  onOpenWalletBudgets?: () => void;
}

export function BudgetGuardBanner({
  dailySpendLimitUsd,
  budgets,
  bookings,
  transactions,
  compact = false,
  onUpdateDailyLimit,
  onOpenWalletBudgets,
}: BudgetGuardBannerProps) {
  const { userCurrency, fxRates } = useGlobalPreferences();
  const activeRate = fxRates[userCurrency] || 1;
  const fmt = (usd: number) => formatCurrencyAmount(usd, userCurrency, fxRates);

  const snapshot = useMemo(
    () =>
      computeBudgetGuardSnapshot({
        dailySpendLimitUsd,
        budgets,
        bookings,
        transactions,
        formatUsd: (usd) => formatCurrencyAmount(usd, userCurrency, fxRates),
      }),
    [dailySpendLimitUsd, budgets, bookings, transactions, userCurrency, fxRates]
  );

  const [editingDaily, setEditingDaily] = useState(false);
  const [dailyDraft, setDailyDraft] = useState(() => {
    const baseUsd = snapshot.dailyLimitUsd > 0 ? snapshot.dailyLimitUsd : 250;
    return String(Math.round(convertUsdToCurrency(baseUsd, userCurrency, fxRates)));
  });
  const [saving, setSaving] = useState(false);

  const handleSaveDaily = async () => {
    if (!onUpdateDailyLimit) return;
    const localVal = Math.max(0, Number(dailyDraft || 0));
    const usdVal = Number((localVal / activeRate).toFixed(2));
    setSaving(true);
    try {
      await onUpdateDailyLimit(usdVal);
      setEditingDaily(false);
    } finally {
      setSaving(false);
    }
  };

  if (
    compact &&
    snapshot.highestSeverity === 'none' &&
    snapshot.dailyStatus === 'unset' &&
    snapshot.tripStatus === 'unset'
  ) {
    return null;
  }

  const toneClass =
    snapshot.highestSeverity === 'exceeded'
      ? 'border-rose-500/50 bg-rose-500/10 text-rose-900 dark:text-rose-100'
      : snapshot.highestSeverity === 'approaching'
        ? 'border-amber-500/50 bg-amber-500/10 text-amber-900 dark:text-amber-100'
        : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100';

  return (
    <div className={`rounded-xl border p-4 space-y-3 ${toneClass}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {snapshot.highestSeverity === 'exceeded' ? (
            <ShieldAlert className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
          ) : snapshot.highestSeverity === 'approaching' ? (
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          ) : (
            <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="font-display text-sm font-bold">{snapshot.headline}</div>
            <p className="text-xs opacity-85">{snapshot.detail}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onUpdateDailyLimit && (
            <button
              type="button"
              onClick={() => setEditingDaily((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-black/50 border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-900 dark:text-white cursor-pointer"
            >
              {snapshot.dailyLimitUsd > 0 ? 'Adjust Daily Cap' : 'Set Daily Budget'}
            </button>
          )}
          {onOpenWalletBudgets && (
            <button
              type="button"
              onClick={onOpenWalletBudgets}
              className="px-2.5 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Trip Budgets</span>
            </button>
          )}
        </div>
      </div>

      {editingDaily && onUpdateDailyLimit && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input
            type="number"
            min={0}
            step={10}
            value={dailyDraft}
            onChange={(e) => setDailyDraft(e.target.value)}
            className="w-36 px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-mono tabular-nums text-neutral-950 dark:text-white"
            placeholder={`Daily ${userCurrency}`}
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveDaily()}
            className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : `Save (${userCurrency})`}</span>
          </button>
        </div>
      )}

      {!compact && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="rounded-lg bg-white/75 dark:bg-neutral-950/70 border border-neutral-200 dark:border-neutral-800 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold gap-2">
              <span>Daily Spend Guard</span>
              <span className="font-mono tabular-nums">
                {snapshot.dailyLimitUsd > 0
                  ? `${fmt(snapshot.todaySpendUsd)} / ${fmt(snapshot.dailyLimitUsd)} (${snapshot.dailyPct}%)`
                  : `${fmt(snapshot.todaySpendUsd)} today (No cap set)`}
              </span>
            </div>
            <div className="h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
              <div
                className={`h-full transition-all ${
                  snapshot.dailyStatus === 'exceeded'
                    ? 'bg-rose-500'
                    : snapshot.dailyStatus === 'approaching'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.min(100, snapshot.dailyPct)}%` }}
              />
            </div>
          </div>

          <div className="rounded-lg bg-white/75 dark:bg-neutral-950/70 border border-neutral-200 dark:border-neutral-800 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold gap-2">
              <span>Total Trip Budget Guard</span>
              <span className="font-mono tabular-nums">
                {snapshot.tripBudgetTotalUsd > 0
                  ? `${fmt(snapshot.tripSpendUsd)} / ${fmt(snapshot.tripBudgetTotalUsd)} (${snapshot.tripPct}%)`
                  : `${fmt(snapshot.tripSpendUsd)} total (Set category caps below)`}
              </span>
            </div>
            <div className="h-2 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
              <div
                className={`h-full transition-all ${
                  snapshot.tripStatus === 'exceeded'
                    ? 'bg-rose-500'
                    : snapshot.tripStatus === 'approaching'
                      ? 'bg-amber-500'
                      : 'bg-sky-500'
                }`}
                style={{ width: `${Math.min(100, snapshot.tripPct)}%` }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
