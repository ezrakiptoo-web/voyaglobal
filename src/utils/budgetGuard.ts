import type { BookingRecord, PlaceTransactionRecord, TripBudgetRecord } from '../types';

export interface BudgetGuardSnapshot {
  dailyLimitUsd: number;
  todaySpendUsd: number;
  dailyPct: number;
  dailyStatus: 'unset' | 'safe' | 'approaching' | 'exceeded';
  tripBudgetTotalUsd: number;
  tripSpendUsd: number;
  tripPct: number;
  tripStatus: 'unset' | 'safe' | 'approaching' | 'exceeded';
  highestSeverity: 'none' | 'approaching' | 'exceeded';
  headline: string;
  detail: string;
}

/**
 * Computes real-time Daily and Total Trip spending vs configured caps
 * from the traveler's Wallet debits and confirmed/completed Bookings.
 */
export function computeBudgetGuardSnapshot(params: {
  dailySpendLimitUsd?: number;
  budgets: TripBudgetRecord[];
  bookings: BookingRecord[];
  transactions: PlaceTransactionRecord[];
  formatUsd?: (usd: number) => string;
}): BudgetGuardSnapshot {
  const fmt =
    params.formatUsd ||
    ((usd: number) => `$${Number(usd || 0).toFixed(2)}`);
  const dailyLimitUsd =
    typeof params.dailySpendLimitUsd === 'number' && params.dailySpendLimitUsd > 0
      ? Number(params.dailySpendLimitUsd.toFixed(2))
      : 0;

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const startOfDayMs = startOfDay.getTime();

  const activeBookings = params.bookings.filter((b) => b.status !== 'cancelled');
  const todayTxDebits = params.transactions.filter(
    (t) =>
      t.direction === 'debit' &&
      t.createdAtMs >= startOfDayMs &&
      t.type !== 'savings_transfer' &&
      t.type !== 'wallet_deposit'
  );

  // Sum today's wallet debits + any today booking not already backed by a matching debit tx
  let todaySpendUsd = todayTxDebits.reduce((s, t) => s + Number(t.amountUsd || 0), 0);
  for (const b of activeBookings) {
    if (b.createdAtMs < startOfDayMs) continue;
    const hasMatchingTx = todayTxDebits.some(
      (t) =>
        t.merchantOrPlace === b.itemTitle &&
        Math.abs(t.amountUsd - b.amountUsd) < 0.05 &&
        Math.abs(t.createdAtMs - b.createdAtMs) < 30000
    );
    if (!hasMatchingTx) {
      todaySpendUsd += Number(b.amountUsd || 0);
    }
  }
  todaySpendUsd = Number(todaySpendUsd.toFixed(2));

  const tripBudgetTotalUsd = Number(
    params.budgets.reduce((s, b) => s + Math.max(0, Number(b.limitUsd || 0)), 0).toFixed(2)
  );

  const bookingsSpendUsd = activeBookings.reduce((s, b) => s + Number(b.amountUsd || 0), 0);
  const manualBudgetSpendUsd = params.budgets.reduce(
    (s, b) => s + Math.max(0, Number(b.manualSpentUsd || 0)),
    0
  );
  const extraDebitTxUsd = params.transactions
    .filter((t) => {
      if (t.direction !== 'debit') return false;
      if (t.type === 'savings_transfer' || t.type === 'wallet_deposit') return false;
      if (t.type === 'place_payment') {
        const matched = activeBookings.some(
          (b) =>
            b.itemTitle === t.merchantOrPlace &&
            Math.abs(b.amountUsd - t.amountUsd) < 0.05 &&
            Math.abs(b.createdAtMs - t.createdAtMs) < 30000
        );
        if (matched) return false;
      }
      return true;
    })
    .reduce((s, t) => s + Number(t.amountUsd || 0), 0);

  const tripSpendUsd = Number(
    (bookingsSpendUsd + manualBudgetSpendUsd + extraDebitTxUsd).toFixed(2)
  );

  const dailyPct = dailyLimitUsd > 0 ? Math.round((todaySpendUsd / dailyLimitUsd) * 100) : 0;
  const dailyStatus: BudgetGuardSnapshot['dailyStatus'] =
    dailyLimitUsd <= 0
      ? 'unset'
      : todaySpendUsd > dailyLimitUsd
        ? 'exceeded'
        : dailyPct >= 85
          ? 'approaching'
          : 'safe';

  const tripPct = tripBudgetTotalUsd > 0 ? Math.round((tripSpendUsd / tripBudgetTotalUsd) * 100) : 0;
  const tripStatus: BudgetGuardSnapshot['tripStatus'] =
    tripBudgetTotalUsd <= 0
      ? 'unset'
      : tripSpendUsd > tripBudgetTotalUsd
        ? 'exceeded'
        : tripPct >= 85
          ? 'approaching'
          : 'safe';

  let highestSeverity: BudgetGuardSnapshot['highestSeverity'] = 'none';
  let headline = 'Budget Guard Active';
  let detail = 'All daily and total trip spend is within your limits.';

  if (dailyStatus === 'exceeded' || tripStatus === 'exceeded') {
    highestSeverity = 'exceeded';
    if (dailyStatus === 'exceeded' && tripStatus === 'exceeded') {
      headline = 'Budget Guard: Daily & Total Trip Budgets Exceeded';
      detail = `Today's spend (${fmt(todaySpendUsd)} / ${fmt(dailyLimitUsd)}) and total trip spend (${fmt(tripSpendUsd)} / ${fmt(tripBudgetTotalUsd)}) are over cap.`;
    } else if (dailyStatus === 'exceeded') {
      headline = `Budget Guard: Daily Limit Passed (${fmt(todaySpendUsd)} / ${fmt(dailyLimitUsd)})`;
      detail = `You're ${fmt(todaySpendUsd - dailyLimitUsd)} above your daily limit. Card or wallet checkouts require reviewing or raising your limit.`;
    } else {
      headline = `Budget Guard: Total Trip Budget Passed (${fmt(tripSpendUsd)} / ${fmt(tripBudgetTotalUsd)})`;
      detail = `Bookings and wallet payments are ${fmt(tripSpendUsd - tripBudgetTotalUsd)} over your total trip cap.`;
    }
  } else if (dailyStatus === 'approaching' || tripStatus === 'approaching') {
    highestSeverity = 'approaching';
    if (dailyStatus === 'approaching') {
      headline = `Budget Guard Warning: ${dailyPct}% of Daily Budget Used`;
      detail = `Today's spend is ${fmt(todaySpendUsd)} of your ${fmt(dailyLimitUsd)}/day guard.`;
    } else {
      headline = `Budget Guard Warning: ${tripPct}% of Trip Budget Used`;
      detail = `Total trip spend reached ${fmt(tripSpendUsd)} out of ${fmt(tripBudgetTotalUsd)} budgeted.`;
    }
  }

  return {
    dailyLimitUsd,
    todaySpendUsd,
    dailyPct,
    dailyStatus,
    tripBudgetTotalUsd,
    tripSpendUsd,
    tripPct,
    tripStatus,
    highestSeverity,
    headline,
    detail,
  };
}
