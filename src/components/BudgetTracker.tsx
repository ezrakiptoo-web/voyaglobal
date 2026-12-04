import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BedDouble,
  Car,
  CheckCircle2,
  Compass,
  Pencil,
  Plane,
  Plus,
  RotateCcw,
  Trash2,
  Utensils,
} from 'lucide-react';
import type {
  BookingRecord,
  BudgetCategoryKey,
  PlaceTransactionRecord,
  TripBudgetRecord,
} from '../types';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import { convertUsdToCurrency, formatCurrencyAmount } from '../utils/localization';

export interface BudgetCategoryMeta {
  key: BudgetCategoryKey;
  defaultLabel: string;
  description: string;
  starterLimitUsd: number;
}

export const TRIP_BUDGET_CATEGORIES: BudgetCategoryMeta[] = [
  {
    key: 'lodging',
    defaultLabel: 'Lodging & Stays',
    description: 'Hotels, Airbnbs, penthouses, and villas booked on NaviaGlobal',
    starterLimitUsd: 1000,
  },
  {
    key: 'transport',
    defaultLabel: 'Transport & Mobility',
    description: 'City taxis, airport transfers, and online car hire',
    starterLimitUsd: 350,
  },
  {
    key: 'aviation',
    defaultLabel: 'Flights & Aviation',
    description: 'Commercial flights, helicopters, and private charters',
    starterLimitUsd: 750,
  },
  {
    key: 'dining',
    defaultLabel: 'Dining & Food',
    description: 'Restaurants, cafes, and local street food logged on trip',
    starterLimitUsd: 250,
  },
  {
    key: 'activities',
    defaultLabel: 'Activities & Passes',
    description: 'Travel passes, tours, add-ons, and memberships',
    starterLimitUsd: 150,
  },
];

function CategoryIcon({ categoryKey }: { categoryKey: BudgetCategoryKey }) {
  switch (categoryKey) {
    case 'lodging':
      return <BedDouble className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />;
    case 'transport':
      return <Car className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />;
    case 'aviation':
      return <Plane className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />;
    case 'dining':
      return <Utensils className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />;
    case 'activities':
      return <Compass className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />;
  }
}

interface BudgetTrackerProps {
  budgets: TripBudgetRecord[];
  bookings: BookingRecord[];
  transactions: PlaceTransactionRecord[];
  onUpsertBudget: (payload: {
    categoryKey: BudgetCategoryKey;
    label: string;
    limitUsd: number;
  }) => Promise<void>;
  onLogManualExpense: (categoryKey: BudgetCategoryKey, amountUsd: number) => Promise<void>;
  onResetManualSpend: (categoryKey: BudgetCategoryKey) => Promise<void>;
  onDeleteBudget: (categoryKey: BudgetCategoryKey) => Promise<void>;
  onApplyStarterBudgets: () => Promise<void>;
}

interface ComputedBudgetRow {
  budget: TripBudgetRecord;
  meta: BudgetCategoryMeta;
  trackedSpendUsd: number;
  manualSpendUsd: number;
  totalSpentUsd: number;
  remainingUsd: number;
  usedPct: number;
  remainingPct: number;
  status: 'on_track' | 'warning' | 'over';
}

export function BudgetTracker({
  budgets,
  bookings,
  transactions,
  onUpsertBudget,
  onLogManualExpense,
  onResetManualSpend,
  onDeleteBudget,
  onApplyStarterBudgets,
}: BudgetTrackerProps) {
  const { userCurrency, fxRates } = useGlobalPreferences();
  const activeRate = fxRates[userCurrency] || 1;
  const fmt = (usd: number) => formatCurrencyAmount(usd, userCurrency, fxRates);

  const [selectedCategory, setSelectedCategory] = useState<BudgetCategoryKey>('lodging');
  const [limitInput, setLimitInput] = useState(() =>
    String(Math.round(convertUsdToCurrency(800, userCurrency, fxRates)))
  );
  const [filterMode, setFilterMode] = useState<'all' | 'on_track' | 'attention'>('all');

  const [editingKey, setEditingKey] = useState<BudgetCategoryKey | null>(null);
  const [editLimitValue, setEditLimitValue] = useState('');

  const [loggingKey, setLoggingKey] = useState<BudgetCategoryKey | null>(null);
  const [logExpenseValue, setLogExpenseValue] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Derive automatic in-app spending per trip category from confirmed/completed bookings and pass purchases
  const autoSpendByCategory = useMemo(() => {
    const totals: Record<BudgetCategoryKey, number> = {
      lodging: 0,
      transport: 0,
      aviation: 0,
      dining: 0,
      activities: 0,
    };

    for (const b of bookings) {
      if (b.status === 'cancelled') continue;
      if (b.category === 'stay') {
        totals.lodging += b.amountUsd;
      } else if (b.category === 'taxi' || b.category === 'car_hire') {
        totals.transport += b.amountUsd;
      } else if (b.category === 'flight' || b.category === 'helicopter') {
        totals.aviation += b.amountUsd;
      } else if (b.category === 'travel_pass' || b.category === 'photographer') {
        totals.activities += b.amountUsd;
      }
    }

    for (const tx of transactions) {
      if (tx.type === 'addon_purchase' || tx.type === 'subscription_payment') {
        totals.activities += tx.amountUsd;
      }
    }

    return totals;
  }, [bookings, transactions]);

  const computedRows = useMemo<ComputedBudgetRow[]>(() => {
    const orderMap = new Map(TRIP_BUDGET_CATEGORIES.map((c, idx) => [c.key, idx]));
    return [...budgets]
      .sort(
        (a, b) =>
          (orderMap.get(a.categoryKey) ?? 99) - (orderMap.get(b.categoryKey) ?? 99)
      )
      .map((budget) => {
        const meta =
          TRIP_BUDGET_CATEGORIES.find((c) => c.key === budget.categoryKey) ||
          TRIP_BUDGET_CATEGORIES[0];
        const trackedSpendUsd = Number(
          (autoSpendByCategory[budget.categoryKey] || 0).toFixed(2)
        );
        const manualSpendUsd = Number((budget.manualSpentUsd || 0).toFixed(2));
        const totalSpentUsd = Number((trackedSpendUsd + manualSpendUsd).toFixed(2));
        const remainingUsd = Number((budget.limitUsd - totalSpentUsd).toFixed(2));
        const usedPct = budget.limitUsd > 0 ? (totalSpentUsd / budget.limitUsd) * 100 : 0;
        const remainingPct = Math.max(0, 100 - usedPct);
        const status: ComputedBudgetRow['status'] =
          usedPct >= 100 ? 'over' : usedPct >= 75 ? 'warning' : 'on_track';

        return {
          budget,
          meta,
          trackedSpendUsd,
          manualSpendUsd,
          totalSpentUsd,
          remainingUsd,
          usedPct,
          remainingPct,
          status,
        };
      });
  }, [budgets, autoSpendByCategory]);

  const filteredRows = useMemo(() => {
    if (filterMode === 'all') return computedRows;
    if (filterMode === 'on_track') {
      return computedRows.filter((r) => r.status === 'on_track');
    }
    return computedRows.filter((r) => r.status === 'warning' || r.status === 'over');
  }, [computedRows, filterMode]);

  const summary = useMemo(() => {
    const totalLimit = computedRows.reduce((acc, r) => acc + r.budget.limitUsd, 0);
    const totalSpent = computedRows.reduce((acc, r) => acc + r.totalSpentUsd, 0);
    const remaining = Number((totalLimit - totalSpent).toFixed(2));
    const usedPct = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0;
    const remainingPct = Math.max(0, 100 - usedPct);
    const status: ComputedBudgetRow['status'] =
      usedPct >= 100 ? 'over' : usedPct >= 75 ? 'warning' : 'on_track';

    return {
      totalLimit,
      totalSpent,
      remaining,
      usedPct,
      remainingPct,
      status,
    };
  }, [computedRows]);

  const handleSetCategoryBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const localAmt = Number(limitInput);
    const amtUsd = Number((localAmt / activeRate).toFixed(2));
    if (!Number.isFinite(localAmt) || amtUsd < 1 || amtUsd > 1000000) {
      setFeedback(`Enter a valid spending limit (${fmt(1)} – ${fmt(1000000)}).`);
      return;
    }
    const meta =
      TRIP_BUDGET_CATEGORIES.find((c) => c.key === selectedCategory) ||
      TRIP_BUDGET_CATEGORIES[0];

    setBusy(true);
    setFeedback(null);
    try {
      await onUpsertBudget({
        categoryKey: selectedCategory,
        label: meta.defaultLabel,
        limitUsd: amtUsd,
      });
      setFeedback(`Saved ${fmt(amtUsd)} spending limit for ${meta.defaultLabel}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditLimit = async (row: ComputedBudgetRow) => {
    const localAmt = Number(editLimitValue);
    const amtUsd = Number((localAmt / activeRate).toFixed(2));
    if (!Number.isFinite(localAmt) || amtUsd < 1 || amtUsd > 1000000) {
      setFeedback(`Enter a valid limit between ${fmt(1)} and ${fmt(1000000)}.`);
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await onUpsertBudget({
        categoryKey: row.budget.categoryKey,
        label: row.budget.label,
        limitUsd: amtUsd,
      });
      setEditingKey(null);
      if (row.manualSpendUsd > amtUsd * 0.8) {
        const pct = (row.manualSpendUsd / amtUsd) * 100;
        setFeedback(
          `Budget Warning: ${row.budget.label} manual spend (${fmt(row.manualSpendUsd)}) is ${pct.toFixed(0)}% of the new ${fmt(amtUsd)} limit.`
        );
      } else {
        setFeedback(`Updated ${row.budget.label} limit to ${fmt(amtUsd)}.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLoggedExpense = async (row: ComputedBudgetRow) => {
    const localAmt = Number(logExpenseValue);
    const amtUsd = Number((localAmt / activeRate).toFixed(2));
    if (!Number.isFinite(localAmt) || amtUsd <= 0 || amtUsd > 100000) {
      setFeedback(`Enter an expense amount greater than 0 (${userCurrency}).`);
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await onLogManualExpense(row.budget.categoryKey, amtUsd);
      setLoggingKey(null);
      setLogExpenseValue('');
      const nextManual = Number((row.manualSpendUsd + amtUsd).toFixed(2));
      if (row.budget.limitUsd > 0 && nextManual > row.budget.limitUsd * 0.8) {
        const pct = (nextManual / row.budget.limitUsd) * 100;
        setFeedback(
          `Budget Warning: ${row.budget.label} manual spend (${fmt(nextManual)}) exceeded 80% of your ${fmt(row.budget.limitUsd)} limit (${pct.toFixed(0)}%).`
        );
      } else {
        setFeedback(`Logged ${fmt(amtUsd)} to ${row.budget.label}.`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleApplyStarter = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await onApplyStarterBudgets();
      setFeedback('Applied starter spending limits across all 5 trip categories.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="budget-tracker-heading"
      className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5"
    >
      {/* Header & Overall Summary */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-1">
          <h3
            id="budget-tracker-heading"
            className="font-display text-lg font-bold text-neutral-950 dark:text-white"
          >
            Trip Budget Tracker
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Set category spending caps for lodging, transport, flights, dining, and passes. Live bookings update remaining funds automatically.
          </p>
        </div>

        {computedRows.length > 0 && (
          <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900 shrink-0 self-start">
            {(
              [
                { id: 'all', label: `All (${computedRows.length})` },
                { id: 'on_track', label: 'On Track' },
                { id: 'attention', label: 'Near / Over Limit' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterMode === tab.id
                    ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Category Budget Form */}
      <form
        onSubmit={handleSetCategoryBudget}
        className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-4 border-t border-neutral-100 dark:border-neutral-800/80"
      >
        <div className="sm:col-span-5">
          <label
            htmlFor="budget-category-select"
            className="block text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-1"
          >
            Trip Category
          </label>
          <select
            id="budget-category-select"
            value={selectedCategory}
            onChange={(e) => {
              const key = e.target.value as BudgetCategoryKey;
              setSelectedCategory(key);
              const existing = budgets.find((b) => b.categoryKey === key);
              const meta = TRIP_BUDGET_CATEGORIES.find((c) => c.key === key);
              const baseUsd = existing ? existing.limitUsd : meta?.starterLimitUsd ?? 500;
              setLimitInput(
                String(Math.round(convertUsdToCurrency(baseUsd, userCurrency, fxRates)))
              );
            }}
            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 cursor-pointer"
          >
            {TRIP_BUDGET_CATEGORIES.map((cat) => (
              <option key={cat.key} value={cat.key}>
                {cat.defaultLabel}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-4">
          <label
            htmlFor="budget-limit-input"
            className="block text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-1"
          >
            Spending Limit ({userCurrency})
          </label>
          <input
            id="budget-limit-input"
            type="number"
            min={1}
            max={100000000}
            step="0.01"
            value={limitInput}
            onChange={(e) => setLimitInput(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono tabular-nums"
          />
        </div>

        <div className="sm:col-span-3 flex items-end">
          <button
            type="submit"
            disabled={busy}
            className="w-full px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {budgets.some((b) => b.categoryKey === selectedCategory)
                ? 'Update Limit'
                : 'Set Limit'}
            </span>
          </button>
        </div>
      </form>

      {feedback && (
        <div className="px-3.5 py-2.5 rounded-lg border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-950/40 text-xs font-medium text-orange-950 dark:text-orange-200">
          {feedback}
        </div>
      )}

      {/* Overall Progress Bar + Stats when budgets exist */}
      {computedRows.length > 0 ? (
        <>
          <div className="p-4 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-orange-500/20 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Total Trip Budget
                </div>
                <div className="font-mono text-xl font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                  {fmt(summary.totalLimit)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Spent Across Categories
                </div>
                <div className="font-mono text-xl font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                  {fmt(summary.totalSpent)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Remaining Budget
                </div>
                <div
                  className={`font-mono text-xl font-bold tabular-nums mt-0.5 ${
                    summary.remaining < 0
                      ? 'text-red-600 dark:text-red-400'
                      : summary.status === 'warning'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {summary.remaining < 0
                    ? `-${fmt(Math.abs(summary.remaining))}`
                    : fmt(summary.remaining)}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {summary.status === 'over' ? (
                    <>
                      <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                      <span className="text-red-700 dark:text-red-400">
                        Over Overall Budget
                      </span>
                    </>
                  ) : summary.status === 'warning' ? (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span className="text-amber-700 dark:text-amber-400">
                        Approaching Overall Limit
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-700 dark:text-emerald-400">
                        On Track
                      </span>
                    </>
                  )}
                </span>
                <span className="font-mono text-neutral-600 dark:text-neutral-300 tabular-nums">
                  {summary.remaining < 0
                    ? `Over by ${fmt(Math.abs(summary.remaining))}`
                    : `${summary.remainingPct.toFixed(0)}% remaining (${fmt(summary.remaining)})`}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Overall remaining trip budget progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(Math.min(100, summary.usedPct))}
                className="h-2.5 w-full rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden"
              >
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    summary.status === 'over'
                      ? 'bg-red-600 dark:bg-red-500'
                      : summary.status === 'warning'
                        ? 'bg-amber-500'
                        : 'bg-emerald-600 dark:bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, summary.usedPct)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Per-Category Breakdown List */}
          {filteredRows.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 py-4 text-center">
              No categories match this filter.
            </p>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {filteredRows.map((row) => {
                const { budget, meta } = row;
                const isEditing = editingKey === budget.categoryKey;
                const isLogging = loggingKey === budget.categoryKey;
                const progressWidth = Math.min(100, row.usedPct);

                return (
                  <div key={budget.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="mt-0.5">
                          <CategoryIcon categoryKey={budget.categoryKey} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-sm font-semibold text-neutral-950 dark:text-white">
                              {budget.label}
                            </span>
                            <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">
                              ·
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-medium ${
                                row.status === 'over'
                                  ? 'text-red-700 dark:text-red-400'
                                  : row.status === 'warning' ||
                                      row.manualSpendUsd > budget.limitUsd * 0.8
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {row.status === 'over' ? (
                                <>
                                  <AlertCircle className="w-3.5 h-3.5" />
                                  <span>
                                    {row.manualSpendUsd > budget.limitUsd * 0.8
                                      ? 'Budget Warning · Over Limit'
                                      : 'Over Budget'}
                                  </span>
                                </>
                              ) : row.manualSpendUsd > budget.limitUsd * 0.8 ? (
                                <>
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>
                                    Budget Warning ({((row.manualSpendUsd / budget.limitUsd) * 100).toFixed(0)}% manual spend)
                                  </span>
                                </>
                              ) : row.status === 'warning' ? (
                                <>
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>Near Limit</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>On Track</span>
                                </>
                              )}
                            </span>
                          </div>
                          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                            {meta.description}
                          </div>
                        </div>
                      </div>

                      {/* Numeric Spent vs Limit + Remaining */}
                      <div className="sm:text-right shrink-0">
                        <div className="font-mono text-sm font-bold tabular-nums text-neutral-950 dark:text-white">
                          {row.remainingUsd < 0 ? (
                            <span className="text-red-600 dark:text-red-400">
                              Over by {fmt(Math.abs(row.remainingUsd))}
                            </span>
                          ) : (
                            <span>
                              {fmt(row.remainingUsd)}{' '}
                              <span className="text-xs font-normal text-neutral-500 dark:text-neutral-400">
                                left
                              </span>
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                          {fmt(row.totalSpentUsd)} spent of {fmt(budget.limitUsd)} limit
                        </div>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div
                      role="progressbar"
                      aria-label={`${budget.label} remaining budget`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(progressWidth)}
                      className="h-2.5 w-full rounded-full bg-neutral-100 dark:bg-neutral-800 overflow-hidden"
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          row.status === 'over'
                            ? 'bg-red-600 dark:bg-red-500'
                            : row.status === 'warning'
                              ? 'bg-amber-500'
                              : 'bg-emerald-600 dark:bg-emerald-500'
                        }`}
                        style={{ width: `${progressWidth}%` }}
                      />
                    </div>

                    {/* Unboxed Breakdown & Row Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                        Booked {fmt(row.trackedSpendUsd)} · Logged {fmt(row.manualSpendUsd)} ·{' '}
                        {row.remainingUsd < 0
                          ? `${row.usedPct.toFixed(0)}% used`
                          : `${row.remainingPct.toFixed(0)}% remaining`}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setLoggingKey(isLogging ? null : budget.categoryKey);
                            setEditingKey(null);
                            setLogExpenseValue('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3 h-3 text-orange-600 dark:text-orange-400" />
                          <span>Log Expense</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingKey(isEditing ? null : budget.categoryKey);
                            setLoggingKey(null);
                            setEditLimitValue(
                              String(Math.round(convertUsdToCurrency(budget.limitUsd, userCurrency, fxRates)))
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer whitespace-nowrap"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit Limit</span>
                        </button>

                        {row.manualSpendUsd > 0 && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onResetManualSpend(budget.categoryKey)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset Logged</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onDeleteBudget(budget.categoryKey)}
                          aria-label={`Remove ${budget.label} budget`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-neutral-500 hover:text-red-600 dark:text-neutral-400 dark:hover:text-red-400 cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Edit Limit Row */}
                    {isEditing && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="number"
                          min={1}
                          max={1000000}
                          step="0.01"
                          value={editLimitValue}
                          onChange={(e) => setEditLimitValue(e.target.value)}
                          aria-label={`New spending limit for ${budget.label}`}
                          className="w-36 px-2.5 py-1.5 text-xs rounded-md border border-neutral-200 dark:border-orange-500/30 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSaveEditLimit(row)}
                          className="px-3 py-1.5 rounded-md bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingKey(null)}
                          className="px-3 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-600 dark:text-neutral-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    {/* Inline Quick Log Expense Row */}
                    {isLogging && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="number"
                          min={0.01}
                          max={10000000}
                          step="0.01"
                          placeholder={`Amount (${userCurrency})`}
                          value={logExpenseValue}
                          onChange={(e) => setLogExpenseValue(e.target.value)}
                          aria-label={`Expense amount for ${budget.label}`}
                          className="w-40 px-2.5 py-1.5 text-xs rounded-md border border-neutral-200 dark:border-orange-500/30 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSaveLoggedExpense(row)}
                          className="px-3 py-1.5 rounded-md bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                        >
                          Add Spend
                        </button>
                        <button
                          type="button"
                          onClick={() => setLoggingKey(null)}
                          className="px-3 py-1.5 rounded-md border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-600 dark:text-neutral-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Empty State */
        <div className="p-6 rounded-lg border border-dashed border-neutral-300 dark:border-orange-500/30 bg-neutral-50/70 dark:bg-black/60 text-center space-y-3">
          <div className="text-sm font-semibold text-neutral-950 dark:text-white">
            No trip category budgets configured yet
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-lg mx-auto">
            Set a custom spending limit above for Lodging, Transport, Flights, Dining, or Activities—or load recommended starter limits below to track your remaining budget in real time.
          </p>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleApplyStarter}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Apply Starter Trip Budget ({fmt(2500)})
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
