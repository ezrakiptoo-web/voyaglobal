import { ArrowRight, Bell, TrendingDown, X } from 'lucide-react';
import type { PriceAlertRecord } from '../types';

interface PriceDropNotificationsProps {
  alerts: PriceAlertRecord[];
  onDismissAlert: (alertId: string) => Promise<void> | void;
  onOpenDeal: (alert: PriceAlertRecord) => void;
}

export function PriceDropNotifications({
  alerts,
  onDismissAlert,
  onOpenDeal,
}: PriceDropNotificationsProps) {
  const triggeredAlerts = alerts.filter(
    (a) =>
      a.active &&
      !a.dismissedAlert &&
      (a.triggered || a.currentPriceUsd < a.targetPriceUsd)
  );

  if (triggeredAlerts.length === 0) return null;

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
      aria-label="Hotel and Stay Price Drop Alerts"
      aria-live="polite"
      className="space-y-2.5"
    >
      {triggeredAlerts.map((alert) => {
        const baseline = Math.max(alert.baselinePriceUsd, alert.currentPriceUsd);
        const dropPct =
          baseline > 0
            ? Math.max(0, Math.round(((baseline - alert.currentPriceUsd) / baseline) * 100))
            : 0;
        return (
          <div
            key={`${alert.id}-${alert.currentPriceUsd}-${alert.targetPriceUsd}`}
            role="status"
            className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/95 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <TrendingDown className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
              <div className="min-w-0 space-y-0.5">
                <div className="font-semibold">
                  Price Drop Alert: {alert.listingTitle} ({alert.city})
                </div>
                <div className="font-mono tabular-nums opacity-95">
                  Now ${alert.currentPriceUsd}/night — dropped below your ${alert.targetPriceUsd}{' '}
                  target{dropPct > 0 ? ` (${dropPct}% below $${alert.baselinePriceUsd} baseline)` : ''}.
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

              <button
                type="button"
                onClick={() => onOpenDeal(alert)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                <span>View &amp; Book Deal</span>
                <ArrowRight className="w-3 h-3" />
              </button>

              <button
                type="button"
                onClick={() => void onDismissAlert(alert.id)}
                aria-label={`Dismiss price drop alert for ${alert.listingTitle}`}
                className="p-1.5 rounded-md hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
