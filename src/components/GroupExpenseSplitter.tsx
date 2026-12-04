import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Plus,
  Receipt,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { SUPPORTED_CURRENCIES } from '../config/countryConfig';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import { GLOBAL_CITIES } from '../data/globalData';
import type { SplitExpenseRecord, SplitGroupRecord, SupportedCurrencyCode } from '../types';
import { formatCurrencyAmount as formatUsdCurrency } from '../utils/localization';
import { getCityCurrencyCode } from './CurrencyConverter';

export const SPLIT_GROUPS_CACHE_PREFIX = 'vg_split_groups_v1_';
export const SPLIT_EXPENSES_CACHE_PREFIX = 'vg_split_expenses_v1_';

export function readOfflineSplitGroups(uid: string): SplitGroupRecord[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = localStorage.getItem(`${SPLIT_GROUPS_CACHE_PREFIX}${uid}`);
    const parsed = raw ? (JSON.parse(raw) as SplitGroupRecord[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeOfflineSplitGroups(uid: string, groups: SplitGroupRecord[]) {
  if (typeof window === 'undefined' || !uid) return;
  try {
    localStorage.setItem(`${SPLIT_GROUPS_CACHE_PREFIX}${uid}`, JSON.stringify(groups));
  } catch {
    // Ignore storage quota errors
  }
}

export function readOfflineSplitExpenses(uid: string): SplitExpenseRecord[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = localStorage.getItem(`${SPLIT_EXPENSES_CACHE_PREFIX}${uid}`);
    const parsed = raw ? (JSON.parse(raw) as SplitExpenseRecord[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeOfflineSplitExpenses(uid: string, expenses: SplitExpenseRecord[]) {
  if (typeof window === 'undefined' || !uid) return;
  try {
    localStorage.setItem(`${SPLIT_EXPENSES_CACHE_PREFIX}${uid}`, JSON.stringify(expenses));
  } catch {
    // Ignore storage quota errors
  }
}

const DEFAULT_FX_RATES: Record<string, number> = {
  USD: 1,
  KES: 129,
  GBP: 0.79,
  JPY: 154,
  EUR: 0.92,
  AED: 3.67,
  ZAR: 18.1,
  IDR: 15850,
};

interface GroupExpenseSplitterProps {
  selectedCityId: string;
  currentUserName: string;
  groups: SplitGroupRecord[];
  expenses: SplitExpenseRecord[];
  onCreateGroup: (payload: {
    title: string;
    cityId: string;
    baseCurrency: string;
    memberNames: string[];
  }) => Promise<string | null>;
  onUpdateGroupMembers: (groupId: string, memberNames: string[]) => Promise<void>;
  onDeleteGroup: (groupId: string) => Promise<void>;
  onCreateExpense: (payload: {
    groupId: string;
    title: string;
    category: SplitExpenseRecord['category'];
    payerName: string;
    amount: number;
    currency: string;
    usdEquivalent: number;
    participantNames: string[];
  }) => Promise<void>;
  onToggleExpenseSettled: (expenseId: string, nextSettled: boolean) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
}

interface SettlementTransfer {
  from: string;
  to: string;
  usdAmount: number;
}

export function GroupExpenseSplitter({
  selectedCityId,
  currentUserName,
  groups,
  expenses,
  onCreateGroup,
  onUpdateGroupMembers,
  onDeleteGroup,
  onCreateExpense,
  onToggleExpenseSettled,
  onDeleteExpense,
}: GroupExpenseSplitterProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const { userCurrency, fxRates: globalFxRates } = useGlobalPreferences();
  const formatCurrencyAmount = (usd: number) =>
    formatUsdCurrency(usd, userCurrency, globalFxRates);

  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [creatingGroup, setCreatingGroup] = useState(groups.length === 0);
  const [newGroupTitle, setNewGroupTitle] = useState(`${activeCity.city} Trip Crew`);
  const [newGroupMembers, setNewGroupMembers] = useState(
    `${currentUserName.split(' ')[0] || 'You'}, Maya, Liam`
  );
  const [newMemberInput, setNewMemberInput] = useState('');

  // Expense input state
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] =
    useState<SplitExpenseRecord['category']>('meal');
  const [expPayer, setExpPayer] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCurrency, setExpCurrency] = useState<SupportedCurrencyCode>(() =>
    (getCityCurrencyCode(selectedCityId) as SupportedCurrencyCode) || userCurrency
  );
  const [expParticipants, setExpParticipants] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [settlingKey, setSettlingKey] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [settleNotice, setSettleNotice] = useState<string | null>(null);

  useEffect(() => {
    const cityCur = getCityCurrencyCode(selectedCityId) as SupportedCurrencyCode;
    if (SUPPORTED_CURRENCIES.some((c) => c.code === cityCur)) {
      setExpCurrency(cityCur);
    }
  }, [selectedCityId]);

  const mergedFxRates = useMemo(() => {
    const next: Record<string, number> = { ...DEFAULT_FX_RATES };
    SUPPORTED_CURRENCIES.forEach((c) => {
      next[c.code] = globalFxRates[c.code] || c.defaultRatePerUsd;
    });
    next.USD = 1;
    return next;
  }, [globalFxRates]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) || groups[0] || null,
    [groups, selectedGroupId]
  );

  useEffect(() => {
    if (activeGroup) {
      setExpPayer((prev) =>
        activeGroup.memberNames.includes(prev) ? prev : activeGroup.memberNames[0] || 'You'
      );
      setExpParticipants(activeGroup.memberNames);
    }
  }, [activeGroup?.id, activeGroup?.memberNames.length]);

  const groupExpenses = useMemo(() => {
    if (!activeGroup) return [];
    return expenses.filter((e) => e.groupId === activeGroup.id);
  }, [expenses, activeGroup]);

  // Net balances & greedy minimum-transaction settlement calculator
  const { netBalances, settlements, totalGroupUsd } = useMemo(() => {
    if (!activeGroup) {
      return {
        netBalances: new Map<string, number>(),
        settlements: [] as SettlementTransfer[],
        totalGroupUsd: 0,
      };
    }

    const balances = new Map<string, number>();
    activeGroup.memberNames.forEach((m) => balances.set(m, 0));

    let total = 0;
    groupExpenses.forEach((exp) => {
      if (exp.settled) return;
      total += exp.usdEquivalent;
      const splitList =
        exp.participantNames.length > 0
          ? exp.participantNames
          : activeGroup.memberNames;
      const share = exp.usdEquivalent / Math.max(1, splitList.length);
      balances.set(exp.payerName, (balances.get(exp.payerName) || 0) + exp.usdEquivalent);
      splitList.forEach((person) => {
        balances.set(person, (balances.get(person) || 0) - share);
      });
    });

    const debtors: Array<{ name: string; amt: number }> = [];
    const creditors: Array<{ name: string; amt: number }> = [];
    balances.forEach((val, name) => {
      if (val < -0.01) debtors.push({ name, amt: Math.abs(val) });
      else if (val > 0.01) creditors.push({ name, amt: val });
    });

    debtors.sort((a, b) => b.amt - a.amt);
    creditors.sort((a, b) => b.amt - a.amt);

    const transfers: SettlementTransfer[] = [];
    let i = 0;
    let j = 0;
    while (i < debtors.length && j < creditors.length) {
      const pay = Math.min(debtors[i].amt, creditors[j].amt);
      if (pay >= 0.01) {
        transfers.push({
          from: debtors[i].name,
          to: creditors[j].name,
          usdAmount: Number(pay.toFixed(2)),
        });
      }
      debtors[i].amt -= pay;
      creditors[j].amt -= pay;
      if (debtors[i].amt < 0.01) i += 1;
      if (creditors[j].amt < 0.01) j += 1;
    }

    return {
      netBalances: balances,
      settlements: transfers,
      totalGroupUsd: Number(total.toFixed(2)),
    };
  }, [activeGroup, groupExpenses]);

  const handleCreateGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const members = newGroupMembers
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
    if (!newGroupTitle.trim() || members.length === 0 || busy) return;
    setBusy(true);
    try {
      const createdId = await onCreateGroup({
        title: newGroupTitle.trim(),
        cityId: selectedCityId,
        baseCurrency: 'USD',
        memberNames: members,
      });
      if (createdId) {
        setSelectedGroupId(createdId);
      }
      setCreatingGroup(false);
    } finally {
      setBusy(false);
    }
  };

  const handleAddMember = async () => {
    if (!activeGroup || !newMemberInput.trim()) return;
    const clean = newMemberInput.trim().slice(0, 60);
    if (activeGroup.memberNames.includes(clean) || activeGroup.memberNames.length >= 12) return;
    await onUpdateGroupMembers(activeGroup.id, [...activeGroup.memberNames, clean]);
    setNewMemberInput('');
  };

  const handleAddExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !expTitle.trim() || busy) return;
    const amt = Number(expAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;

    const rate = mergedFxRates[expCurrency] || 1;
    const usdEquivalent = Number(Math.max(0.01, amt / rate).toFixed(2));
    const participants =
      expParticipants.length > 0 ? expParticipants : activeGroup.memberNames;

    setBusy(true);
    try {
      await onCreateExpense({
        groupId: activeGroup.id,
        title: expTitle.trim(),
        category: expCategory,
        payerName: expPayer || activeGroup.memberNames[0],
        amount: Number(amt.toFixed(2)),
        currency: expCurrency,
        usdEquivalent,
        participantNames: participants,
      });
      setExpTitle('');
      setExpAmount('');
    } finally {
      setBusy(false);
    }
  };

  const handleOneTapSettleTransfer = async (transfer: SettlementTransfer) => {
    if (!activeGroup || settlingKey) return;
    const key = `${transfer.from}->${transfer.to}`;
    setSettlingKey(key);
    setSettleNotice(null);
    try {
      const rate = mergedFxRates[userCurrency] || 1;
      const convertedAmount = Number(Math.max(0.01, transfer.usdAmount * rate).toFixed(2));
      await onCreateExpense({
        groupId: activeGroup.id,
        title: `One-Tap Settlement: ${transfer.from} → ${transfer.to}`,
        category: 'other',
        payerName: transfer.from,
        amount: convertedAmount,
        currency: userCurrency,
        usdEquivalent: Number(Math.max(0.01, transfer.usdAmount).toFixed(2)),
        participantNames: [transfer.to],
      });
      setSettleNotice(
        `Settled ${transfer.from} → ${transfer.to} (${formatCurrencyAmount(transfer.usdAmount)}).`
      );
    } finally {
      setSettlingKey(null);
    }
  };

  const handleSettleEntireGroupOneTap = async () => {
    if (!activeGroup || settlingKey) return;
    const unsettled = groupExpenses.filter((e) => !e.settled);
    if (unsettled.length === 0) return;
    setSettlingKey('all');
    setSettleNotice(null);
    try {
      for (const exp of unsettled) {
        await onToggleExpenseSettled(exp.id, true);
      }
      setSettleNotice(`All balances in ${activeGroup.title} marked settled.`);
    } finally {
      setSettlingKey(null);
    }
  };

  const copySettlementText = async () => {
    if (!activeGroup) return;
    const lines = [
      `NaviaGlobal Group Split · ${activeGroup.title} (${userCurrency})`,
      `Open Shared Total: ${formatCurrencyAmount(totalGroupUsd)} ($${totalGroupUsd.toFixed(2)} USD)`,
      settlements.length === 0
        ? 'All members are settled up.'
        : 'Recommended Transfers:',
      ...settlements.map(
        (s) =>
          `- ${s.from} pays ${s.to}: ${formatCurrencyAmount(s.usdAmount)} ($${s.usdAmount.toFixed(2)} USD)`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-6">
      {/* Group Selector + Create Strip */}
      <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            <span>Multi-Currency Group Expense Splitter</span>
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            Log meals, museum tickets &amp; shared rides in any currency and simplify who owes whom.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {groups.length > 0 && (
            <select
              value={activeGroup?.id || ''}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              aria-label="Select expense split group"
              className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-medium cursor-pointer"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title} ({g.memberNames.length} people)
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setCreatingGroup((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Trip Group</span>
          </button>
        </div>
      </div>

      {creatingGroup && (
        <form
          onSubmit={handleCreateGroupSubmit}
          className="p-5 rounded-xl border border-orange-300 dark:border-orange-500/30 bg-white/95 dark:bg-neutral-950 grid grid-cols-1 md:grid-cols-12 gap-3 text-xs items-end"
        >
          <div className="md:col-span-4">
            <label className="block text-neutral-500 mb-1">Group / Trip Name</label>
            <input
              type="text"
              required
              value={newGroupTitle}
              onChange={(e) => setNewGroupTitle(e.target.value)}
              placeholder="e.g. Bali Surf & Villas"
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
            />
          </div>
          <div className="md:col-span-6">
            <label className="block text-neutral-500 mb-1">
              Participants (comma-separated, up to 12)
            </label>
            <input
              type="text"
              required
              value={newGroupMembers}
              onChange={(e) => setNewGroupMembers(e.target.value)}
              placeholder="You, Maya, Liam"
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
            >
              Create Group
            </button>
          </div>
        </form>
      )}

      {activeGroup && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Add Shared Expense + Group Roster */}
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleAddExpenseSubmit}
              className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                  Add Shared Expense
                </span>
                {groups.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void onDeleteGroup(activeGroup.id)}
                    className="text-neutral-400 hover:text-red-500 text-[11px] cursor-pointer"
                  >
                    Delete Group
                  </button>
                )}
              </div>

              <input
                type="text"
                required
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="e.g. Uber from airport, Izakaya dinner, Museum passes"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              />

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-neutral-500 mb-1">Amount</label>
                  <input
                    type="number"
                    required
                    step="0.01"
                    min="0.01"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="45.00"
                    className="w-full px-3 py-2 font-mono tabular-nums rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Currency</label>
                  <select
                    value={expCurrency}
                    onChange={(e) => setExpCurrency(e.target.value as SupportedCurrencyCode)}
                    className="w-full px-2 py-2 font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
                  >
                    {SUPPORTED_CURRENCIES.map((cur) => (
                      <option key={cur.code} value={cur.code}>
                        {cur.code} ({cur.symbol})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Category</label>
                  <select
                    value={expCategory}
                    onChange={(e) =>
                      setExpCategory(e.target.value as SplitExpenseRecord['category'])
                    }
                    className="w-full px-2 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
                  >
                    <option value="meal">Meal</option>
                    <option value="tickets">Tickets</option>
                    <option value="ride">Ride</option>
                    <option value="lodging">Stay</option>
                    <option value="shopping">Shopping</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-neutral-500 mb-1">Paid By</label>
                <select
                  value={expPayer}
                  onChange={(e) => setExpPayer(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
                >
                  {activeGroup.memberNames.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="text-neutral-500 mb-1.5">Split Equally Between</div>
                <div className="flex flex-wrap gap-1.5">
                  {activeGroup.memberNames.map((m) => {
                    const checked = expParticipants.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          setExpParticipants((prev) =>
                            prev.includes(m)
                              ? prev.length > 1
                                ? prev.filter((x) => x !== m)
                                : prev
                              : [...prev, m]
                          )
                        }
                        className={`px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                          checked
                            ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300'
                            : 'border-neutral-200 dark:border-neutral-800 text-neutral-500'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
              >
                {busy ? 'Adding...' : 'Add Split Expense'}
              </button>
            </form>

            {/* Quick Add Member */}
            <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 flex items-center gap-2 text-xs">
              <input
                type="text"
                value={newMemberInput}
                onChange={(e) => setNewMemberInput(e.target.value)}
                placeholder="Add traveler name to group..."
                className="flex-1 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
              />
              <button
                type="button"
                onClick={() => void handleAddMember()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-300 dark:border-orange-500/30 font-semibold text-neutral-800 dark:text-neutral-200 hover:border-orange-500 cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>

          {/* Right: Simplified Settlement Plan & Ledger */}
          <div className="lg:col-span-7 space-y-4">
            <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                    Who Owes Whom · {activeGroup.title}
                  </h4>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Open Shared Total:{' '}
                    <span className="font-mono font-semibold tabular-nums text-neutral-950 dark:text-white">
                      {formatCurrencyAmount(totalGroupUsd)}
                    </span>
                    {userCurrency !== 'USD' && (
                      <span className="ml-1.5 font-mono text-[11px] text-neutral-400 tabular-nums">
                        (${totalGroupUsd.toFixed(2)} USD)
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {settlements.length > 0 && (
                    <button
                      type="button"
                      disabled={settlingKey !== null}
                      onClick={() => void handleSettleEntireGroupOneTap()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {settlingKey === 'all' ? 'Settling...' : 'Settle All (1-Tap)'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void copySettlementText()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:border-orange-500 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copiedSummary ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied Plan</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Summary</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {settleNotice && (
                <div className="p-2.5 rounded-lg border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/30 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                  {settleNotice}
                </div>
              )}

              {/* Net Member Balances */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                {activeGroup.memberNames.map((member) => {
                  const net = netBalances.get(member) || 0;
                  return (
                    <div
                      key={member}
                      className="p-2.5 rounded-lg bg-neutral-50 dark:bg-black/60 border border-neutral-200/70 dark:border-neutral-800 text-xs"
                    >
                      <div className="font-semibold text-neutral-950 dark:text-white truncate">
                        {member}
                      </div>
                      <div
                        className={`font-mono font-bold tabular-nums mt-0.5 ${
                          net > 0.01
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : net < -0.01
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-neutral-500'
                        }`}
                      >
                        {net > 0.01
                          ? `+${formatCurrencyAmount(net)} owed`
                          : net < -0.01
                            ? `-${formatCurrencyAmount(Math.abs(net))} owes`
                            : `${formatCurrencyAmount(0)} Even`}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Optimal Minimum Transfers */}
              <div className="space-y-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                <div className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  Simplified Settlement Transfers ({userCurrency})
                </div>
                {settlements.length === 0 ? (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                    All balances are settled up cleanly!
                  </p>
                ) : (
                  <div className="space-y-2">
                    {settlements.map((s, idx) => {
                      const tKey = `${s.from}->${s.to}`;
                      return (
                        <div
                          key={idx}
                          className="p-3 rounded-lg bg-orange-50/70 dark:bg-orange-500/10 border border-orange-200 dark:border-orange-500/25 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 font-semibold text-neutral-950 dark:text-white">
                            <span>{s.from}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-orange-600" />
                            <span>{s.to}</span>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono font-bold tabular-nums text-orange-700 dark:text-orange-300">
                              {formatCurrencyAmount(s.usdAmount)}
                            </span>
                            <button
                              type="button"
                              disabled={settlingKey !== null}
                              onClick={() => void handleOneTapSettleTransfer(s)}
                              className="px-2.5 py-1 rounded-md bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {settlingKey === tKey ? 'Settling...' : 'Settle Up'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Expense Items Ledger */}
            <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-display text-sm font-bold text-neutral-950 dark:text-white flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-orange-500" />
                  <span>Shared Expenses ({groupExpenses.length})</span>
                </h4>
              </div>

              {groupExpenses.length === 0 ? (
                <p className="text-xs text-neutral-500 py-4 text-center">
                  No expenses logged yet in {activeGroup.title}. Add a meal, ticket, or ride on the left.
                </p>
              ) : (
                <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {groupExpenses.map((exp) => (
                    <div
                      key={exp.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className={exp.settled ? 'opacity-55 line-through' : ''}>
                        <div className="font-semibold text-neutral-950 dark:text-white">
                          {exp.title}
                        </div>
                        <div className="text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
                          Paid by {exp.payerName} · Split {exp.participantNames.length} ways ·{' '}
                          {exp.currency} {exp.amount.toLocaleString()} ({formatCurrencyAmount(exp.usdEquivalent)})
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void onToggleExpenseSettled(exp.id, !exp.settled)
                          }
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer ${
                            exp.settled
                              ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-500'
                          }`}
                        >
                          {exp.settled ? 'Settled' : 'Mark Settled'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteExpense(exp.id)}
                          className="text-neutral-400 hover:text-red-500 cursor-pointer"
                          aria-label="Delete shared expense"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
