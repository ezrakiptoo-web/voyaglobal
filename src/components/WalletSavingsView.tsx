import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Coins,
  Eye,
  EyeOff,
  Landmark,
  Lock,
  PiggyBank,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
  Wallet,
  WifiOff,
} from 'lucide-react';
import type {
  BookingRecord,
  BudgetCategoryKey,
  PlaceTransactionRecord,
  SplitExpenseRecord,
  SplitGroupRecord,
  TripBudgetRecord,
  UserProfile,
} from '../types';
import { getT } from '../i18n/translations';
import { CurrencyConverterPanel } from './CurrencyConverter';
import { BudgetTracker } from './BudgetTracker';
import { BudgetGuardBanner } from './BudgetGuardBanner';
import { ExpenseBreakdownChart } from './ExpenseBreakdownChart';
import { GroupExpenseSplitter } from './GroupExpenseSplitter';
import { MpesaAccountCard } from './MpesaAccountPanel';
import {
  createDefaultPaymentState,
  validateAndAuthorizePayment,
} from './PaymentMethodSelector';
import { normalizeMpesaPhoneInput } from '../utils/mpesa';
import type { OfflineWithdrawalItem } from '../utils/offlineWithdrawals';

interface WalletSavingsViewProps {
  profile: UserProfile;
  transactions: PlaceTransactionRecord[];
  bookings: BookingRecord[];
  budgets: TripBudgetRecord[];
  selectedCityId: string;
  language: string;
  userEmail: string;
  isOnline: boolean;
  offlineModeEnabled: boolean;
  twoFactorEnabled: boolean;
  paymentPinEnabled?: boolean;
  hasPaymentPin?: boolean;
  balancesHidden?: boolean;
  onToggleHideBalances?: () => void;
  onSaveWalletGuards?: (patch: {
    dailySpendLimitUsd?: number;
    lowBalanceAlertUsd?: number;
  }) => Promise<void>;
  onConvertPointsToWallet?: (pointsToConvert: number) => Promise<void>;
  groupSplitterEnabled?: boolean;
  offlineWithdrawalsEnabled?: boolean;
  onRequire2fa: (actionLabel: string, callback: () => Promise<void>) => void;
  onOpenPinPasswordModal?: (tab?: 'pin' | 'password' | 'biometrics') => void;
  liveBalancePulse?: {
    deltaWalletUsd: number;
    deltaSavingsUsd: number;
    label: string;
    timestampMs: number;
  } | null;
  onDepositWallet: (
    amountUsd: number,
    methodLabel?: string,
    notes?: string
  ) => Promise<void>;
  onOpenAddMoneyModal: (initialMethod?: 'visa' | 'mastercard' | 'mpesa' | 'paypal') => void;
  onMoveToSavings: (amountUsd: number) => Promise<void>;
  onWithdrawFromSavings: (amountUsd: number) => Promise<void>;
  onClaimSavingsYield: (yieldUsd: number, cycleLabel: string) => Promise<void>;
  offlineWithdrawals: OfflineWithdrawalItem[];
  pendingOfflineTotals: {
    walletExternalUsd: number;
    savingsToWalletUsd: number;
    adminSettlementUsd: number;
    pendingCount: number;
  };
  onWithdrawWallet: (payload: {
    channel: 'mpesa' | 'paypal' | 'bank';
    destination: string;
    amountUsd: number;
    queueOffline?: boolean;
  }) => Promise<{ mode: 'online' | 'queued'; receiptOrVoucher: string }>;
  onCancelOfflineWithdrawal: (id: string) => void;
  onSyncOfflineWithdrawals: () => Promise<void>;
  onClearCompletedOfflineWithdrawals: () => void;
  onUpsertBudget: (payload: {
    categoryKey: BudgetCategoryKey;
    label: string;
    limitUsd: number;
  }) => Promise<void>;
  onLogBudgetExpense: (categoryKey: BudgetCategoryKey, amountUsd: number) => Promise<void>;
  onResetBudgetManualSpend: (categoryKey: BudgetCategoryKey) => Promise<void>;
  onDeleteBudget: (categoryKey: BudgetCategoryKey) => Promise<void>;
  onApplyStarterBudgets: () => Promise<void>;
  savedMpesaPhone: string;
  isAdmin: boolean;
  onSaveMpesaPhone: (phone: string) => Promise<void>;
  onOpenMpesaTopUp: () => void;
  splitGroups: SplitGroupRecord[];
  splitExpenses: SplitExpenseRecord[];
  onCreateSplitGroup: (payload: {
    title: string;
    cityId: string;
    baseCurrency: string;
    memberNames: string[];
  }) => Promise<string | null>;
  onUpdateSplitGroupMembers: (groupId: string, memberNames: string[]) => Promise<void>;
  onDeleteSplitGroup: (groupId: string) => Promise<void>;
  onCreateSplitExpense: (payload: {
    groupId: string;
    title: string;
    category: SplitExpenseRecord['category'];
    payerName: string;
    amount: number;
    currency: string;
    usdEquivalent: number;
    participantNames: string[];
  }) => Promise<void>;
  onToggleSplitExpenseSettled: (expenseId: string, nextSettled: boolean) => Promise<void>;
  onDeleteSplitExpense: (expenseId: string) => Promise<void>;
  initialWalletTab?: 'wallet' | 'splitter';
}

export function WalletSavingsView({
  profile,
  transactions,
  bookings,
  budgets,
  selectedCityId,
  language,
  userEmail,
  isOnline,
  offlineModeEnabled,
  twoFactorEnabled,
  paymentPinEnabled = false,
  hasPaymentPin = false,
  balancesHidden = false,
  onToggleHideBalances,
  onSaveWalletGuards,
  onConvertPointsToWallet,
  groupSplitterEnabled = true,
  offlineWithdrawalsEnabled = true,
  onRequire2fa,
  onOpenPinPasswordModal,
  liveBalancePulse,
  onDepositWallet,
  onOpenAddMoneyModal,
  onMoveToSavings,
  onWithdrawFromSavings,
  onClaimSavingsYield,
  offlineWithdrawals,
  pendingOfflineTotals,
  onWithdrawWallet,
  onCancelOfflineWithdrawal,
  onSyncOfflineWithdrawals,
  onClearCompletedOfflineWithdrawals,
  onUpsertBudget,
  onLogBudgetExpense,
  onResetBudgetManualSpend,
  onDeleteBudget,
  onApplyStarterBudgets,
  savedMpesaPhone,
  isAdmin,
  onSaveMpesaPhone,
  onOpenMpesaTopUp,
  splitGroups,
  splitExpenses,
  onCreateSplitGroup,
  onUpdateSplitGroupMembers,
  onDeleteSplitGroup,
  onCreateSplitExpense,
  onToggleSplitExpenseSettled,
  onDeleteSplitExpense,
  initialWalletTab,
}: WalletSavingsViewProps) {
  const t = getT(language);
  const [walletTab, setWalletTab] = useState<'wallet' | 'splitter'>(initialWalletTab || 'wallet');
  useEffect(() => {
    if (initialWalletTab) {
      setWalletTab(initialWalletTab);
    }
  }, [initialWalletTab]);
  const [depositInput, setDepositInput] = useState('250');
  const [depositMethod, setDepositMethod] = useState<
    'PayPal' | 'Visa Card' | 'Mastercard' | 'M-Pesa Express' | 'Bank Transfer'
  >('PayPal');
  const [savingsInput, setSavingsInput] = useState('550');
  const [withdrawChannel, setWithdrawChannel] = useState<'mpesa' | 'paypal' | 'bank'>('mpesa');
  const [withdrawDestination, setWithdrawDestination] = useState(savedMpesaPhone || '');
  const [withdrawAmountInput, setWithdrawAmountInput] = useState('25');
  const [queueOfflineMode, setQueueOfflineMode] = useState(false);
  const [dailyLimitInput, setDailyLimitInput] = useState(
    profile.dailySpendLimitUsd ? String(profile.dailySpendLimitUsd) : '1500'
  );
  const [lowBalanceInput, setLowBalanceInput] = useState(
    profile.lowBalanceAlertUsd ? String(profile.lowBalanceAlertUsd) : '50'
  );
  const [pointsToConvertInput, setPointsToConvertInput] = useState('200');
  const [txFilter, setTxFilter] = useState<
    | 'all'
    | 'place_payment'
    | 'wallet_deposit'
    | 'yield_payout'
    | 'subscription_payment'
    | 'addon_purchase'
    | 'cashback_reward'
    | 'points_conversion'
  >('all');
  const [ledgerUnlocked, setLedgerUnlocked] = useState(!twoFactorEnabled);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof profile.dailySpendLimitUsd === 'number') {
      setDailyLimitInput(String(profile.dailySpendLimitUsd));
    }
    if (typeof profile.lowBalanceAlertUsd === 'number') {
      setLowBalanceInput(String(profile.lowBalanceAlertUsd));
    }
  }, [profile.dailySpendLimitUsd, profile.lowBalanceAlertUsd]);

  const fmtUsd = (val: number) => (balancesHidden ? '•••••' : `$${val.toFixed(2)}`);

  useEffect(() => {
    if (withdrawChannel === 'mpesa') {
      setWithdrawDestination(savedMpesaPhone || '');
    } else if (withdrawChannel === 'paypal') {
      setWithdrawDestination(userEmail || '');
    } else {
      setWithdrawDestination('');
    }
  }, [withdrawChannel, savedMpesaPhone, userEmail]);

  const effectiveWalletUsd = Math.max(
    0,
    Number((profile.walletBalanceUsd - pendingOfflineTotals.walletExternalUsd).toFixed(2))
  );
  const effectiveSavingsUsd = Math.max(
    0,
    Number((profile.savingsBalanceUsd - pendingOfflineTotals.savingsToWalletUsd).toFixed(2))
  );

  useEffect(() => {
    setLedgerUnlocked(!twoFactorEnabled);
  }, [twoFactorEnabled]);

  const tierBonusUsd =
    profile.subscriptionTier === 'vip'
      ? 3.0
      : profile.subscriptionTier === 'plus'
        ? 1.0
        : 0;

  // Passive Yield Formula:
  // > $500 saved => $2.00 every week (+ membership tier bonus)
  // > $0 and <= $500 saved => $0.50 every 2 weeks (+ membership tier bonus)
  const yieldTier = useMemo(() => {
    if (profile.savingsBalanceUsd > 500) {
      const payout = 2.0 + tierBonusUsd;
      return {
        active: true,
        tierName:
          tierBonusUsd > 0
            ? `Priority Tier + ${profile.subscriptionTier?.toUpperCase()} Boost`
            : 'Priority Tier (Above $500)',
        payoutUsd: payout,
        cadenceDays: 7,
        cadenceLabel: `$${payout.toFixed(2)} each week`,
        annualEstimateUsd: payout * 52,
      };
    }
    if (profile.savingsBalanceUsd > 0) {
      const payout = 0.5 + tierBonusUsd;
      return {
        active: true,
        tierName:
          tierBonusUsd > 0
            ? `Starter Tier + ${profile.subscriptionTier?.toUpperCase()} Boost`
            : 'Starter Tier ($500 or below)',
        payoutUsd: payout,
        cadenceDays: 14,
        cadenceLabel: `$${payout.toFixed(2)} every 2 weeks`,
        annualEstimateUsd: payout * 26,
      };
    }
    return {
      active: false,
      tierName: 'Inactive ($0.00 saved)',
      payoutUsd: 0,
      cadenceDays: 14,
      cadenceLabel: 'Deposit to Savings to activate yield',
      annualEstimateUsd: 0,
    };
  }, [profile.savingsBalanceUsd, profile.subscriptionTier, tierBonusUsd]);

  const filteredTx = useMemo(() => {
    return transactions.filter((tx) =>
      txFilter === 'all' ? true : tx.type === txFilter
    );
  }, [transactions, txFilter]);

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(depositInput);
    if (!Number.isFinite(amt) || amt < 1 || amt > 50000) {
      setStatusMsg('Enter a valid deposit amount between $1.00 and $50,000.00.');
      return;
    }

    if (depositMethod === 'Visa Card') {
      onOpenAddMoneyModal('visa');
      return;
    }
    if (depositMethod === 'Mastercard') {
      onOpenAddMoneyModal('mastercard');
      return;
    }

    if (depositMethod === 'M-Pesa Express') {
      const norm = normalizeMpesaPhoneInput(savedMpesaPhone);
      if (!savedMpesaPhone.trim() || !norm.valid) {
        onOpenMpesaTopUp();
        return;
      }
      setBusy(true);
      setStatusMsg(null);
      try {
        const authRes = await validateAndAuthorizePayment(
          createDefaultPaymentState({
            defaultMethod: 'mpesa',
            mpesaPhone: norm.displayPhone,
          }),
          amt,
          'NaviaGlobal Wallet M-Pesa Top-Up',
          0,
          (progressMsg) => setStatusMsg(progressMsg)
        );
        await onDepositWallet(
          amt,
          `${authRes.providerLabel} Top-Up`,
          `${authRes.maskedAccount} · Ref ${authRes.receiptCode}`
        );
        setStatusMsg(
          `Added $${amt.toFixed(2)} via ${authRes.providerLabel} (${authRes.maskedAccount} · Ref ${authRes.receiptCode}) into your NaviaGlobal wallet.`
        );
      } catch (err) {
        setStatusMsg(err instanceof Error ? err.message : 'M-Pesa top-up failed.');
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    setStatusMsg(null);
    try {
      let methodTitle = `${depositMethod} Top-Up`;
      let note = `In-app USD deposit via ${depositMethod}`;
      if (depositMethod === 'PayPal' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail.trim())) {
        const authRes = await validateAndAuthorizePayment(
          createDefaultPaymentState({
            defaultMethod: 'paypal',
            paypalEmail: userEmail.trim(),
          }),
          amt,
          'NaviaGlobal Wallet Top-Up'
        );
        methodTitle = `${authRes.providerLabel} Top-Up`;
        note = `${authRes.maskedAccount} · Ref ${authRes.receiptCode}`;
      }
      await onDepositWallet(amt, methodTitle, note);
      setStatusMsg(`Added $${amt.toFixed(2)} via ${depositMethod} into your NaviaGlobal wallet.`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to complete wallet deposit.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveFunds = async () => {
    const amt = Number(savingsInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setStatusMsg('Enter a valid amount to transfer to your Savings Vault.');
      return;
    }
    if (amt > profile.walletBalanceUsd) {
      setStatusMsg('Deposit more funds to your Spending Wallet before moving to Savings.');
      return;
    }
    const exec = async () => {
      setBusy(true);
      setStatusMsg(null);
      try {
        await onMoveToSavings(amt);
        setStatusMsg(`Moved $${amt.toFixed(2)} to Savings Vault.`);
      } catch (err) {
        setStatusMsg(err instanceof Error ? err.message : 'Unable to move funds to Savings Vault.');
      } finally {
        setBusy(false);
      }
    };
    if (twoFactorEnabled) {
      onRequire2fa(`Move $${amt.toFixed(2)} to Savings Vault`, exec);
    } else {
      await exec();
    }
  };

  const handlePullSavings = async () => {
    const amt = Number(savingsInput);
    if (!Number.isFinite(amt) || amt <= 0 || amt > effectiveSavingsUsd) {
      setStatusMsg(
        `Enter a valid amount within your available Savings Vault balance ($${effectiveSavingsUsd.toFixed(2)}).`
      );
      return;
    }
    const exec = async () => {
      setBusy(true);
      setStatusMsg(null);
      try {
        await onWithdrawFromSavings(amt);
        setStatusMsg(
          isOnline
            ? `Moved $${amt.toFixed(2)} back to Spending Wallet.`
            : `Offline pull voucher queued for $${amt.toFixed(2)} (Savings → Spending Wallet). Auto-syncs on reconnect.`
        );
      } catch (err) {
        setStatusMsg(err instanceof Error ? err.message : 'Unable to pull funds from Savings Vault.');
      } finally {
        setBusy(false);
      }
    };
    if (twoFactorEnabled) {
      onRequire2fa(`Withdraw $${amt.toFixed(2)} from Savings Vault`, exec);
    } else {
      await exec();
    }
  };

  const handleWithdrawFundsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(withdrawAmountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      setStatusMsg('Enter a valid withdrawal amount in USD.');
      return;
    }
    if (amt > effectiveWalletUsd) {
      setStatusMsg(
        `Amount exceeds your available wallet balance ($${effectiveWalletUsd.toFixed(2)} after queued offline withdrawals).`
      );
      return;
    }
    const cleanDest = withdrawDestination.trim();
    if (withdrawChannel === 'mpesa') {
      const parsed = normalizeMpesaPhoneInput(cleanDest);
      if (!parsed.valid) {
        setStatusMsg('Enter a valid M-Pesa phone number (e.g. 0712345678 or +254712345678).');
        return;
      }
    } else if (withdrawChannel === 'paypal') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanDest)) {
        setStatusMsg('Enter a valid PayPal account email address.');
        return;
      }
    } else if (cleanDest.length < 4) {
      setStatusMsg('Enter a valid bank account number / IBAN / SWIFT reference.');
      return;
    }

    const useOfflineQueue = !isOnline || queueOfflineMode;
    const exec = async () => {
      setBusy(true);
      setStatusMsg(null);
      try {
        const res = await onWithdrawWallet({
          channel: withdrawChannel,
          destination: cleanDest,
          amountUsd: amt,
          queueOffline: useOfflineQueue,
        });
        setStatusMsg(
          res.mode === 'queued'
            ? `Offline withdrawal queued (${res.receiptOrVoucher}): $${amt.toFixed(2)} via ${withdrawChannel.toUpperCase()} to ${cleanDest}. Auto-executes when internet reconnects.`
            : `Withdrew $${amt.toFixed(2)} via ${withdrawChannel.toUpperCase()} to ${cleanDest} · Receipt ${res.receiptOrVoucher}.`
        );
      } catch (err) {
        setStatusMsg(err instanceof Error ? err.message : 'Withdrawal failed.');
      } finally {
        setBusy(false);
      }
    };

    if (twoFactorEnabled) {
      onRequire2fa(
        `${useOfflineQueue ? 'Queue offline withdrawal' : 'Withdraw'} $${amt.toFixed(2)} via ${withdrawChannel.toUpperCase()}`,
        exec
      );
    } else {
      await exec();
    }
  };

  const handleClaimYield = async () => {
    if (!yieldTier.active) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      await onClaimSavingsYield(yieldTier.payoutUsd, yieldTier.cadenceLabel);
      setStatusMsg(
        `Credited $${yieldTier.payoutUsd.toFixed(2)} passive savings yield to your Spending Wallet.`
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to claim savings yield.');
    } finally {
      setBusy(false);
    }
  };

  const msSinceClaim = profile.lastYieldClaimMs
    ? Date.now() - profile.lastYieldClaimMs
    : Infinity;
  const cycleMs = yieldTier.cadenceDays * 24 * 60 * 60 * 1000;
  const daysRemaining =
    msSinceClaim < cycleMs
      ? Math.ceil((cycleMs - msSinceClaim) / (24 * 60 * 60 * 1000))
      : 0;

  return (
    <div className="space-y-6">
      {/* Segmented Wallet / Group Expense Splitter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
          <button
            type="button"
            onClick={() => setWalletTab('wallet')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              walletTab === 'wallet'
                ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            <Wallet className="w-3.5 h-3.5 text-orange-500" />
            <span>Wallet, Savings &amp; Budgets</span>
          </button>
          {groupSplitterEnabled && (
            <button
              type="button"
              onClick={() => setWalletTab('splitter')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                walletTab === 'splitter'
                  ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                  : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-orange-500" />
              <span>
                Group Expense Splitter{splitGroups.length > 0 ? ` (${splitGroups.length})` : ''}
              </span>
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
          <span>
            Wallet: {fmtUsd(profile.walletBalanceUsd)} · Savings: {fmtUsd(profile.savingsBalanceUsd)}
          </span>
          {onToggleHideBalances && (
            <button
              type="button"
              onClick={onToggleHideBalances}
              aria-label={balancesHidden ? 'Show balances' : 'Hide balances'}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black text-[11px] font-sans font-semibold text-neutral-700 dark:text-neutral-300 hover:border-orange-400 cursor-pointer"
            >
              {balancesHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              <span>{balancesHidden ? 'Show' : 'Hide'}</span>
            </button>
          )}
          {liveBalancePulse && Date.now() - liveBalancePulse.timestampMs < 20000 && (
            <span className="text-[11px] font-sans font-semibold text-emerald-700 dark:text-emerald-400">
              · Updated live ({liveBalancePulse.label})
            </span>
          )}
          {onOpenPinPasswordModal && (
            <div className="flex items-center gap-1.5 font-sans">
              <button
                type="button"
                onClick={() => onOpenPinPasswordModal('pin')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  paymentPinEnabled
                    ? 'border-emerald-500/45 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black text-neutral-700 dark:text-neutral-300'
                }`}
              >
                <Lock className="w-3 h-3" />
                <span>{paymentPinEnabled ? '4-Digit PIN: On' : hasPaymentPin ? 'PIN: Off' : 'Set 4-Digit PIN'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenPinPasswordModal('password')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-[11px] font-semibold text-neutral-700 dark:text-neutral-300 hover:border-orange-400 cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="w-3 h-3 text-orange-500" />
                <span>Check Password</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {typeof profile.lowBalanceAlertUsd === 'number' &&
        profile.lowBalanceAlertUsd > 0 &&
        profile.walletBalanceUsd <= profile.lowBalanceAlertUsd && (
          <div className="p-3.5 rounded-xl border border-amber-400 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/35 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                Low Wallet Balance Alert: Your balance ({fmtUsd(profile.walletBalanceUsd)}) is at or below your ${profile.lowBalanceAlertUsd.toFixed(2)} alert threshold.
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenAddMoneyModal()}
              className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold cursor-pointer"
            >
              Top Up Now
            </button>
          </div>
        )}

      {walletTab === 'splitter' && groupSplitterEnabled ? (
        <GroupExpenseSplitter
          selectedCityId={selectedCityId}
          currentUserName={profile.displayName}
          groups={splitGroups}
          expenses={splitExpenses}
          onCreateGroup={onCreateSplitGroup}
          onUpdateGroupMembers={onUpdateSplitGroupMembers}
          onDeleteGroup={onDeleteSplitGroup}
          onCreateExpense={onCreateSplitExpense}
          onToggleExpenseSettled={onToggleSplitExpenseSettled}
          onDeleteExpense={onDeleteSplitExpense}
        />
      ) : (
        <>
          {/* Top Wallet & Savings Vault Split */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Spending Wallet Card */}
        <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Available Spending Wallet
              </p>
              <div className="font-mono text-3xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
                {fmtUsd(profile.walletBalanceUsd)}
              </div>
            </div>
            <Wallet className="w-6 h-6 text-orange-600 dark:text-orange-400" />
          </div>

          <form onSubmit={handleDeposit} className="space-y-3 pt-3 border-t border-neutral-100 dark:border-orange-500/15">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                Enter Money to App (USD Top-Up)
              </label>
              <button
                type="button"
                onClick={() => onOpenAddMoneyModal()}
                className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
              >
                Full Top-Up Options
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={depositMethod}
                onChange={(e) =>
                  setDepositMethod(
                    e.target.value as
                      | 'PayPal'
                      | 'Visa Card'
                      | 'Mastercard'
                      | 'M-Pesa Express'
                      | 'Bank Transfer'
                  )
                }
                aria-label="Funding source"
                className="px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-900 dark:text-neutral-100 cursor-pointer"
              >
                <option value="PayPal">PayPal</option>
                <option value="Visa Card">Visa Card</option>
                <option value="Mastercard">Mastercard</option>
                <option value="M-Pesa Express">M-Pesa Express</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
              <input
                type="number"
                min={1}
                max={50000}
                step="0.01"
                value={depositInput}
                onChange={(e) => setDepositInput(e.target.value)}
                className="flex-1 min-w-[110px] px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono tabular-nums"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Add Money
              </button>
            </div>
            <div className="flex gap-2">
              {['100', '550', '1000'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDepositInput(preset)}
                  className="px-2.5 py-1 text-xs font-mono rounded border border-neutral-200 dark:border-orange-500/25 text-neutral-600 dark:text-neutral-300 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                >
                  +${preset}
                </button>
              ))}
            </div>
          </form>
        </section>

        {/* Passive Income Savings Vault */}
        <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
                {t.savingsVaultTitle}
              </p>
              <div className="font-mono text-3xl font-bold text-neutral-950 dark:text-white mt-1 tabular-nums">
                {fmtUsd(profile.savingsBalanceUsd)}
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                {yieldTier.tierName} · <strong className="text-neutral-950 dark:text-neutral-100">{yieldTier.cadenceLabel}</strong>
              </p>
            </div>
            <PiggyBank className="w-6 h-6 text-orange-500 dark:text-orange-400" />
          </div>

          <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-orange-500/20 text-xs">
            <div>
              <div className="text-neutral-500 dark:text-neutral-400">Above $500 Saved</div>
              <div className="font-mono font-semibold text-orange-600 dark:text-orange-400 tabular-nums mt-0.5">
                $2.00 / week
              </div>
            </div>
            <div>
              <div className="text-neutral-500 dark:text-neutral-400">Up to $500 Saved</div>
              <div className="font-mono font-semibold text-neutral-800 dark:text-neutral-200 tabular-nums mt-0.5">
                $0.50 / every 2 wks
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              min={1}
              step="0.01"
              value={savingsInput}
              onChange={(e) => setSavingsInput(e.target.value)}
              aria-label="Savings transfer amount"
              className="w-28 px-3 py-2 text-sm rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono tabular-nums"
            />
            <button
              type="button"
              onClick={handleSaveFunds}
              disabled={busy}
              className="px-3.5 py-2 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
            >
              Move to Vault
            </button>
            <button
              type="button"
              onClick={handlePullSavings}
              disabled={busy}
              className="px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
            >
              Pull to Wallet
            </button>
            <button
              type="button"
              onClick={handleClaimYield}
              disabled={busy || !yieldTier.active || daysRemaining > 0}
              className="ml-auto px-3.5 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {daysRemaining > 0
                ? `Next Payout: ${daysRemaining}d`
                : `Claim $${yieldTier.payoutUsd.toFixed(2)} Yield`}
            </button>
          </div>
        </section>
      </div>

      {/* Wallet Safety Guards & Rewards Points-to-Wallet Conversion */}
      {(onSaveWalletGuards || onConvertPointsToWallet) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {onSaveWalletGuards && (
            <section className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                  Daily Spending Limit &amp; Low-Balance Alert
                </h3>
              </div>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Protect your travel funds against unexpected charges. Transactions above your daily limit are blocked automatically.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                    Daily Spend Limit (USD)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    step="10"
                    value={dailyLimitInput}
                    onChange={(e) => setDailyLimitInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black font-mono tabular-nums text-neutral-950 dark:text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                    Low-Balance Alert (USD)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={50000}
                    step="5"
                    value={lowBalanceInput}
                    onChange={(e) => setLowBalanceInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black font-mono tabular-nums text-neutral-950 dark:text-white"
                  />
                </label>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setStatusMsg(null);
                    try {
                      await onSaveWalletGuards({
                        dailySpendLimitUsd: Math.max(0, Number(dailyLimitInput) || 0),
                        lowBalanceAlertUsd: Math.max(0, Number(lowBalanceInput) || 0),
                      });
                      setStatusMsg('Updated daily spending limit and low-balance alert threshold.');
                    } catch (err) {
                      setStatusMsg(err instanceof Error ? err.message : 'Unable to save limits.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white font-semibold cursor-pointer"
                >
                  Save Wallet Guards
                </button>
              </div>
            </section>
          )}

          {onConvertPointsToWallet && (() => {
            const availPts = profile.rewardsPoints ?? 0;
            const parsedPts = Math.floor(Number(pointsToConvertInput) || 0);
            const cashCredit = Number((parsedPts / 100).toFixed(2));
            return (
              <section className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Coins className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                      Convert Rewards Points to Wallet
                    </h3>
                  </div>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {availPts.toLocaleString()} pts
                  </span>
                </div>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Redeem NaviaGlobal Rewards at <strong className="text-neutral-900 dark:text-white">100 pts = $1.00 USD</strong> directly into your Spending Wallet.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={100}
                    max={Math.max(100, availPts)}
                    step={50}
                    value={pointsToConvertInput}
                    onChange={(e) => setPointsToConvertInput(e.target.value)}
                    aria-label="Rewards points to convert"
                    className="w-32 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black font-mono tabular-nums text-neutral-950 dark:text-white"
                  />
                  {[100, 500, Math.max(100, Math.floor(availPts / 100) * 100)]
                    .filter((v, idx, arr) => v >= 100 && arr.indexOf(v) === idx)
                    .map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPointsToConvertInput(String(preset))}
                        className="px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 font-mono hover:border-emerald-500 cursor-pointer"
                      >
                        {preset}
                      </button>
                    ))}
                  <button
                    type="button"
                    disabled={busy || parsedPts < 100 || parsedPts > availPts}
                    onClick={async () => {
                      setBusy(true);
                      setStatusMsg(null);
                      try {
                        await onConvertPointsToWallet(parsedPts);
                        setStatusMsg(
                          `Converted ${parsedPts.toLocaleString()} pts into +$${cashCredit.toFixed(2)} Wallet credit.`
                        );
                      } catch (err) {
                        setStatusMsg(
                          err instanceof Error ? err.message : 'Unable to convert rewards points.'
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="ml-auto px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Convert (+${cashCredit.toFixed(2)})
                  </button>
                </div>
              </section>
            );
          })()}
        </div>
      )}

      {statusMsg && (
        <div className="p-3 rounded-lg border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-950/40 text-xs font-medium text-orange-950 dark:text-orange-200">
          {statusMsg}
        </div>
      )}

      {/* Withdraw Funds (Online Instant & Offline Queue) */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                Withdraw Funds
              </h3>
              {(!isOnline || offlineModeEnabled) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] font-semibold">
                  <WifiOff className="w-3 h-3" />
                  <span>{!isOnline ? 'Offline Queue Active' : 'Offline Ready'}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Cash out from your Spending Wallet to M-Pesa, PayPal, or Bank Wire — works online immediately or offline via queued vouchers that auto-sync on reconnect.
            </p>
          </div>

          <div className="text-right shrink-0">
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Available After Queue
            </div>
              <div className="font-mono text-lg font-bold text-orange-600 dark:text-orange-400 tabular-nums">
              {fmtUsd(effectiveWalletUsd)}
            </div>
            {pendingOfflineTotals.walletExternalUsd > 0 && (
              <div className="text-[11px] font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                {fmtUsd(pendingOfflineTotals.walletExternalUsd)} queued offline
              </div>
            )}
          </div>
        </div>

        <form onSubmit={handleWithdrawFundsSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                Payout Channel
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-orange-500/20 text-xs">
                {(
                  [
                    { id: 'mpesa', label: 'M-Pesa', Icon: Smartphone },
                    { id: 'paypal', label: 'PayPal', Icon: Wallet },
                    { id: 'bank', label: 'Bank', Icon: Landmark },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setWithdrawChannel(id)}
                    className={`inline-flex items-center justify-center gap-1 py-1.5 rounded-md font-semibold cursor-pointer ${
                      withdrawChannel === id
                        ? 'bg-orange-600 text-white'
                        : 'text-neutral-700 dark:text-neutral-300 hover:bg-white/70 dark:hover:bg-neutral-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1">
                {withdrawChannel === 'mpesa'
                  ? 'M-Pesa Phone Number'
                  : withdrawChannel === 'paypal'
                    ? 'PayPal Email Address'
                    : 'Bank Account / IBAN / SWIFT'}
              </label>
              <input
                type={withdrawChannel === 'paypal' ? 'email' : 'text'}
                value={withdrawDestination}
                onChange={(e) => setWithdrawDestination(e.target.value)}
                placeholder={
                  withdrawChannel === 'mpesa'
                    ? '0712345678 or +254712345678'
                    : withdrawChannel === 'paypal'
                      ? 'name@example.com'
                      : 'IBAN / SWIFT / Account No.'
                }
                required
                className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono"
              />
            </div>

            <div className="md:col-span-2">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Amount (USD)
                </label>
                {effectiveWalletUsd > 0 && (
                  <button
                    type="button"
                    onClick={() => setWithdrawAmountInput(effectiveWalletUsd.toFixed(2))}
                    className="text-[11px] font-mono font-semibold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                  >
                    Max
                  </button>
                )}
              </div>
              <input
                type="number"
                min={0.5}
                max={100000}
                step="0.01"
                value={withdrawAmountInput}
                onChange={(e) => setWithdrawAmountInput(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono tabular-nums"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={busy || effectiveWalletUsd <= 0}
                className="w-full py-2.5 px-4 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {!isOnline || queueOfflineMode
                  ? 'Queue Offline Withdrawal'
                  : 'Withdraw Now'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
            {offlineWithdrawalsEnabled ? (
              <label className="inline-flex items-center gap-2 text-neutral-700 dark:text-neutral-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={!isOnline || queueOfflineMode}
                  disabled={!isOnline}
                  onChange={(e) => setQueueOfflineMode(e.target.checked)}
                  className="accent-orange-600 rounded cursor-pointer"
                />
                <span>
                  {!isOnline
                    ? 'Zero-internet offline mode detected (withdrawals automatically generate local vouchers)'
                    : 'Offline Queue Mode (hold as offline voucher & auto-execute on next sync)'}
                </span>
              </label>
            ) : (
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Offline withdrawal queuing is paused by platform governance.
              </span>
            )}

            {withdrawChannel === 'mpesa' && (
              <span className="font-mono text-[11px] text-neutral-500 dark:text-neutral-400 tabular-nums">
                ≈ KES {Math.round((Number(withdrawAmountInput) || 0) * 129.5).toLocaleString()}
              </span>
            )}
          </div>
        </form>

        {/* Offline Withdrawal Queue & Vouchers */}
        {offlineWithdrawals.length > 0 && (
          <div className="pt-4 border-t border-neutral-100 dark:border-orange-500/15 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                <Clock className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <span>
                  Offline Withdrawal Vouchers ({offlineWithdrawals.length})
                </span>
              </div>
              <div className="flex items-center gap-2">
                {isOnline && pendingOfflineTotals.pendingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void onSyncOfflineWithdrawals()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Sync Pending Now</span>
                  </button>
                )}
                {offlineWithdrawals.some(
                  (w) => w.status === 'synced' || w.status === 'failed'
                ) && (
                  <button
                    type="button"
                    onClick={onClearCompletedOfflineWithdrawals}
                    className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 text-[11px] text-neutral-600 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-900 cursor-pointer"
                  >
                    Clear Completed
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              {offlineWithdrawals.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/80 dark:bg-black/70 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-neutral-950 dark:text-white">
                        {item.voucherCode}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          item.status === 'synced'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : item.status === 'failed'
                              ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {item.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-[11px] text-neutral-600 dark:text-neutral-400 truncate">
                      {item.scope === 'savings_to_wallet'
                        ? 'Savings Vault → Spending Wallet'
                        : `${item.channel.toUpperCase()} → ${item.destination}`}
                      {item.receiptCode ? ` · Receipt ${item.receiptCode}` : ''}
                      {item.errorMsg ? ` · ${item.errorMsg}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right font-mono tabular-nums">
                      <div className="font-bold text-neutral-950 dark:text-white">
                        ${item.amountUsd.toFixed(2)}
                      </div>
                      {item.amountKes && (
                        <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                          KES {item.amountKes.toLocaleString()}
                        </div>
                      )}
                    </div>
                    {(item.status === 'queued_offline' || item.status === 'failed') && (
                      <button
                        type="button"
                        onClick={() => onCancelOfflineWithdrawal(item.id)}
                        title="Cancel queued withdrawal"
                        aria-label="Cancel queued withdrawal"
                        className="p-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Connected M-Pesa Account Card */}
      <MpesaAccountCard
        savedPhone={savedMpesaPhone}
        isAdmin={isAdmin}
        onSavePhone={onSaveMpesaPhone}
        onTopUpWithMpesa={onOpenMpesaTopUp}
      />

      {/* Budget Guard Live Alert Banner */}
      <BudgetGuardBanner
        dailySpendLimitUsd={profile.dailySpendLimitUsd}
        budgets={budgets}
        bookings={bookings}
        transactions={transactions}
        onUpdateDailyLimit={
          onSaveWalletGuards
            ? (limitUsd) => onSaveWalletGuards({ dailySpendLimitUsd: limitUsd })
            : undefined
        }
      />

      {/* Trip Category Budget Tracker */}
      <BudgetTracker
        budgets={budgets}
        bookings={bookings}
        transactions={transactions}
        onUpsertBudget={onUpsertBudget}
        onLogManualExpense={onLogBudgetExpense}
        onResetManualSpend={onResetBudgetManualSpend}
        onDeleteBudget={onDeleteBudget}
        onApplyStarterBudgets={onApplyStarterBudgets}
      />

      {/* D3.js Category Expense Breakdown Chart */}
      <ExpenseBreakdownChart
        bookings={bookings}
        transactions={transactions}
        budgets={budgets}
      />

      {/* Live Travel Currency Converter */}
      <CurrencyConverterPanel
        selectedCityId={selectedCityId}
        walletBalanceUsd={profile.walletBalanceUsd}
      />

      {/* Transactions Made to Places of Visit */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
              {t.walletTitle}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Verified ledger of payments to stays, taxis, car hires, airlines, helicopters, and yield payouts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'place_payment', label: 'Places Visited' },
                { id: 'wallet_deposit', label: 'Deposits' },
                { id: 'yield_payout', label: 'Yield Payouts' },
                { id: 'subscription_payment', label: 'Memberships' },
                { id: 'addon_purchase', label: 'Travel Passes' },
                { id: 'cashback_reward', label: 'Cashback' },
                { id: 'points_conversion', label: 'Points Redemptions' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTxFilter(f.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  txFilter === f.id
                    ? 'bg-orange-600 text-white'
                    : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {twoFactorEnabled && !ledgerUnlocked ? (
          <div className="p-6 rounded-lg border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Lock className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <div>
                <div className="text-sm font-semibold text-neutral-950 dark:text-neutral-100">
                  Transaction Logs Protected by 2FA
                </div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400">
                  Verify your 6-digit authenticator code to view detailed payment references.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onRequire2fa('Unlock Transaction Logs', async () => {
                  setLedgerUnlocked(true);
                })
              }
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Verify 2FA Code</span>
            </button>
          </div>
        ) : filteredTx.length === 0 ? (
          <p className="text-xs text-neutral-500 dark:text-neutral-400 py-6 text-center">
            No transactions recorded in this category yet. Book a stay or deposit funds above to begin.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-orange-500/20 text-neutral-500 dark:text-neutral-400">
                  <th className="py-2.5 pr-4 font-medium">Place / Source</th>
                  <th className="py-2.5 pr-4 font-medium">City</th>
                  <th className="py-2.5 pr-4 font-medium">Reference</th>
                  <th className="py-2.5 pr-4 font-medium">Date</th>
                  <th className="py-2.5 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {filteredTx.map((tx) => (
                  <tr key={tx.id} className="hover:bg-orange-50/40 dark:hover:bg-neutral-900/60">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-neutral-950 dark:text-neutral-100">
                        {tx.merchantOrPlace}
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        {tx.notes}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-neutral-600 dark:text-neutral-300">{tx.city}</td>
                    <td className="py-3 pr-4 font-mono text-neutral-500 dark:text-neutral-400">
                      {tx.reference}
                    </td>
                    <td className="py-3 pr-4 font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
                      {new Date(tx.createdAtMs).toLocaleDateString()}
                    </td>
                    <td className="py-3 text-right font-mono font-semibold tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          tx.direction === 'credit'
                            ? 'text-orange-600 dark:text-orange-400'
                            : 'text-neutral-950 dark:text-neutral-100'
                        }`}
                      >
                        {tx.direction === 'credit' ? (
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        )}
                        {tx.direction === 'credit' ? '+' : '-'}${tx.amountUsd.toFixed(2)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Active Bookings Summary */}
      {bookings.length > 0 && (
        <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-3">
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
            Confirmed Reservations ({bookings.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {bookings.slice(0, 6).map((b) => (
              <div
                key={b.id}
                className="p-3.5 rounded-lg border border-neutral-200 dark:border-orange-500/20 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-neutral-950 dark:text-neutral-100 truncate">
                    {b.itemTitle}
                  </div>
                  <div className="text-neutral-500 dark:text-neutral-400 truncate">
                    {b.city}, {b.country} · Check-in {b.checkInDate}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono font-bold text-neutral-950 dark:text-neutral-100 tabular-nums">
                    ${b.amountUsd.toFixed(2)}
                  </div>
                  <a
                    href={`tel:${b.placePhone.replace(/\s+/g, '')}`}
                    className="text-orange-600 dark:text-orange-400 hover:underline"
                  >
                    Call Place
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
        </>
      )}
    </div>
  );
}
