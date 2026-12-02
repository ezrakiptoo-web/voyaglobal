import { AlertCircle, AlertTriangle, ArrowRight, Bell, X } from 'lucide-react';
import type { BudgetCategoryKey, TripBudgetRecord } from '../types';

export interface BudgetWarningItem {
  id: string;
  categoryKey: BudgetCategoryKey;
  label: string;
  manualSpentUsd: number;
  limitUsd: number;
  pctOfLimit: number;
  overLimit: boolean;
  signature: string;
}

export function getBudgetWarnings(budgets: TripBudgetRecord[]): BudgetWarningItem[] {
  return budgets
    .filter((b) => b.limitUsd > 0 && b.manualSpentUsd > b.limitUsd * 0.8)
    .map((b) => {
      const pctOfLimit = (b.manualSpentUsd / b.limitUsd) * 100;
      return {
        id: b.id,
        categoryKey: b.categoryKey,
        label: b.label,
        manualSpentUsd: Number(b.manualSpentUsd.toFixed(2)),
        limitUsd: Number(b.limitUsd.toFixed(2)),
        pctOfLimit,
        overLimit: b.manualSpentUsd > b.limitUsd,
        signature: `${b.id}:${b.manualSpentUsd.toFixed(2)}:${b.limitUsd.toFixed(2)}`,
      };
    });
}

interface BudgetNotificationsProps {
  warnings: BudgetWarningItem[];
  dismissedSignatures: Record<string, string>;
  onDismiss: (id: string, signature: string) => void;
  onOpenWalletBudget: () => void;
  showGoToWallet?: boolean;
}

export function BudgetNotifications({
  warnings,
  dismissedSignatures,
  onDismiss,
  onOpenWalletBudget,
  showGoToWallet = true,
}: BudgetNotificationsProps) {
  const visibleWarnings = warnings.filter(
    (w) => dismissedSignatures[w.id] !== w.signature
  );

  if (visibleWarnings.length === 0) return null;

  const canAskBrowserPermission =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'default';

  const handleEnableBrowserAlerts = () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    void Notification.requestPermission();
  };

  return (
    <div
      role="region"
      aria-label="Budget Warning Notifications"
      aria-live="polite"
      className="space-y-2.5"
    >
      {visibleWarnings.map((w) => (
        <div
          key={w.signature}
          role="alert"
          className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            w.overLimit
              ? 'border-red-300 dark:border-red-500/40 bg-red-50/95 dark:bg-red-950/40 text-red-950 dark:text-red-100'
              : 'border-amber-300 dark:border-amber-500/40 bg-amber-50/95 dark:bg-amber-950/40 text-amber-950 dark:text-amber-100'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            {w.overLimit ? (
              <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5 sm:mt-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
            )}
            <div className="min-w-0 space-y-0.5">
              <div className="font-semibold">
                Budget Warning: {w.label}
              </div>
              <div className="font-mono tabular-nums opacity-90">
                Manual spend ${w.manualSpentUsd.toFixed(2)} is {w.pctOfLimit.toFixed(0)}% of your $
                {w.limitUsd.toFixed(2)} limit (exceeds 80% threshold).
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {canAskBrowserPermission && (
              <button
                type="button"
                onClick={handleEnableBrowserAlerts}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-current/25 text-[11px] font-medium hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                <Bell className="w-3 h-3" />
                <span>Desktop Alerts</span>
              </button>
            )}

            {showGoToWallet && (
              <button
                type="button"
                onClick={onOpenWalletBudget}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  w.overLimit
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                <span>Review Budget</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onDismiss(w.id, w.signature)}
              aria-label={`Dismiss Budget Warning for ${w.label}`}
              className="p-1.5 rounded-md hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
