import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Lock,
  PiggyBank,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  Smartphone,
  Store,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  MpesaFundingSource,
  MpesaToolkitServiceType,
  PlaceTransactionRecord,
  UserProfile,
} from '../types';
import { normalizeMpesaPhoneInput } from '../utils/mpesa';
import type { ParsedMpesaMerchantQr } from '../utils/mpesaQrParser';
import { MpesaQrScannerModal } from './MpesaQrScannerModal';
import { MpesaRecentPaymentsList } from './MpesaRecentPaymentsList';

const KES_RATE = 129.5;

export interface MpesaToolkitPayPayload {
  serviceType: MpesaToolkitServiceType;
  fundingSource: MpesaFundingSource;
  amountUsd: number;
  recipientPhone?: string;
  recipientName?: string;
  businessNumber?: string;
  accountNumber?: string;
  tillNumber?: string;
  agentNumber?: string;
  storeNumber?: string;
  bundleLabel?: string;
}

export interface MpesaToolkitPayReceipt {
  receiptCode: string;
  amountUsd: number;
  amountKes: number;
  recipientLabel: string;
  fundingSource: MpesaFundingSource;
  serviceType: MpesaToolkitServiceType;
  smsMessage: string;
  mode: string;
  status: string;
  processedAt: string;
}

interface MpesaToolkitPayProps {
  profile: UserProfile;
  transactions: PlaceTransactionRecord[];
  savedMpesaPhone: string;
  isOnline: boolean;
  twoFactorEnabled: boolean;
  paymentPinEnabled?: boolean;
  hasPaymentPin?: boolean;
  onRequire2fa: (actionLabel: string, callback: () => Promise<void>) => void;
  onOpenPinPasswordModal?: (tab?: 'pin' | 'password') => void;
  liveBalancePulse?: {
    deltaWalletUsd: number;
    deltaSavingsUsd: number;
    label: string;
    timestampMs: number;
  } | null;
  onExecuteToolkitPay: (
    payload: MpesaToolkitPayPayload
  ) => Promise<MpesaToolkitPayReceipt>;
  onOpenAddMoneyModal: () => void;
  onOpenWalletTab: () => void;
}

const POPULAR_PAYBILLS: Array<{
  name: string;
  paybill: string;
  accountHint: string;
  category: string;
}> = [
  { name: 'KPLC Prepaid', paybill: '888880', accountHint: 'Meter No (e.g. 142908812)', category: 'Utilities' },
  { name: 'KPLC Postpaid', paybill: '888888', accountHint: 'Account No', category: 'Utilities' },
  { name: 'Nairobi Water', paybill: '444400', accountHint: 'Water Account No', category: 'Utilities' },
  { name: 'Safaricom Fibre', paybill: '150501', accountHint: 'Fibre Account No', category: 'Internet' },
  { name: 'Equity Bank', paybill: '247247', accountHint: 'Bank Account / Phone', category: 'Banking' },
  { name: 'KCB Bank', paybill: '522522', accountHint: 'KCB Account No', category: 'Banking' },
  { name: 'Co-op Bank', paybill: '400200', accountHint: 'Account Number', category: 'Banking' },
  { name: 'DStv Kenya', paybill: '444900', accountHint: 'Smartcard / IUC No', category: 'TV' },
  { name: 'SHA / NHIF', paybill: '200222', accountHint: 'ID Number', category: 'Health' },
  { name: 'Zuku Fiber', paybill: '320320', accountHint: 'Account ID', category: 'Internet' },
];

const QUICK_AIRTIME_BUNDLES: Array<{ label: string; kes: number }> = [
  { label: 'KES 50 Airtime', kes: 50 },
  { label: 'KES 100 Airtime', kes: 100 },
  { label: 'KES 250 Airtime', kes: 250 },
  { label: 'KES 500 Airtime', kes: 500 },
  { label: '1.5GB 24Hr Bundle', kes: 99 },
  { label: '5GB 7-Day Bundle', kes: 500 },
  { label: '10GB Monthly Bundle', kes: 1000 },
];

const SERVICE_OPTIONS: Array<{
  id: MpesaToolkitServiceType;
  label: string;
  subtitle: string;
  icon: typeof Send;
}> = [
  {
    id: 'send_money',
    label: 'Send Money',
    subtitle: 'Transfer to mobile number',
    icon: Send,
  },
  {
    id: 'pay_bill',
    label: 'Pay Bill',
    subtitle: 'Business PayBill & Account',
    icon: Building2,
  },
  {
    id: 'buy_goods',
    label: 'Buy Goods (Till)',
    subtitle: 'Merchant Till Number',
    icon: Store,
  },
  {
    id: 'pochi',
    label: 'Pochi la Biashara',
    subtitle: 'Pay business mobile wallet',
    icon: CreditCard,
  },
  {
    id: 'airtime',
    label: 'Airtime & Bundles',
    subtitle: 'Top up own or other line',
    icon: Wifi,
  },
  {
    id: 'agent_withdraw',
    label: 'Withdraw Cash',
    subtitle: 'M-Pesa Agent & Store',
    icon: Banknote,
  },
];

type StkScreen =
  | 'root'
  | 'lipa_menu'
  | 'form'
  | 'confirm'
  | 'loans_savings'
  | 'mini_statement';

export function MpesaToolkitPay({
  profile,
  transactions,
  savedMpesaPhone,
  isOnline,
  twoFactorEnabled,
  paymentPinEnabled = false,
  hasPaymentPin = false,
  onRequire2fa,
  onOpenPinPasswordModal,
  liveBalancePulse,
  onExecuteToolkitPay,
  onOpenAddMoneyModal,
  onOpenWalletTab,
}: MpesaToolkitPayProps) {
  const [interfaceMode, setInterfaceMode] = useState<'one_app' | 'sim_toolkit'>('one_app');
  const [fundingSource, setFundingSource] = useState<MpesaFundingSource>(
    profile.savingsBalanceUsd > 0 ? 'savings' : 'wallet'
  );
  const [serviceType, setServiceType] = useState<MpesaToolkitServiceType>('pay_bill');
  const [inputCurrency, setInputCurrency] = useState<'KES' | 'USD'>('KES');
  const [amountInput, setAmountInput] = useState('1000');

  // Target inputs
  const [recipientPhone, setRecipientPhone] = useState(savedMpesaPhone || '+254712345678');
  const [recipientName, setRecipientName] = useState('');
  const [businessNumber, setBusinessNumber] = useState('888880');
  const [accountNumber, setAccountNumber] = useState('');
  const [tillNumber, setTillNumber] = useState('');
  const [agentNumber, setAgentNumber] = useState('');
  const [storeNumber, setStoreNumber] = useState('');
  const [bundleLabel, setBundleLabel] = useState('Airtime Top-Up');
  const [airtimeTargetMode, setAirtimeTargetMode] = useState<'my_number' | 'other'>(
    savedMpesaPhone ? 'my_number' : 'other'
  );

  // STK interactive stepper state
  const [stkScreen, setStkScreen] = useState<StkScreen>('root');

  // Execution & receipt state
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestReceipt, setLatestReceipt] = useState<MpesaToolkitPayReceipt | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  // QR Scanner & Auto-Populated Merchant Payment Modal state
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [qrPaymentModalOpen, setQrPaymentModalOpen] = useState(false);
  const [scannedQrMeta, setScannedQrMeta] = useState<ParsedMpesaMerchantQr | null>(null);
  const [qrModalReceipt, setQrModalReceipt] = useState<MpesaToolkitPayReceipt | null>(null);

  const activeBalanceUsd =
    fundingSource === 'savings' ? profile.savingsBalanceUsd : profile.walletBalanceUsd;
  const activeBalanceKes = Math.round(activeBalanceUsd * KES_RATE);

  const numericInput = Number(amountInput) || 0;
  const computedUsd =
    inputCurrency === 'KES'
      ? Number((numericInput / KES_RATE).toFixed(2))
      : Number(numericInput.toFixed(2));
  const computedKes =
    inputCurrency === 'KES'
      ? Math.round(numericInput)
      : Math.round(numericInput * KES_RATE);

  const mpesaTransactions = useMemo(() => {
    return transactions.filter(
      (tx) =>
        tx.city === 'Safaricom M-Pesa' ||
        /m-pesa|paybill|till|pochi|airtime|sim toolkit/i.test(
          `${tx.merchantOrPlace} ${tx.notes}`
        )
    );
  }, [transactions]);

  const selectQuickKes = (kes: number, label?: string) => {
    setInputCurrency('KES');
    setAmountInput(String(kes));
    if (label) {
      setBundleLabel(label);
    }
  };

  const applyPayBillPreset = (preset: (typeof POPULAR_PAYBILLS)[number]) => {
    setServiceType('pay_bill');
    setBusinessNumber(preset.paybill);
    setRecipientName(preset.name);
    setErrorMsg(null);
  };

  const handleQrScanSuccess = (merchant: ParsedMpesaMerchantQr) => {
    setQrScannerOpen(false);
    setScannedQrMeta(merchant);
    setQrModalReceipt(null);
    setErrorMsg(null);

    setServiceType(merchant.serviceType);
    setRecipientName(merchant.merchantName);

    if (merchant.serviceType === 'pay_bill') {
      setBusinessNumber(merchant.businessNumber);
      setAccountNumber(merchant.accountNumber);
    } else {
      setTillNumber(merchant.tillNumber);
    }

    if (merchant.amountKes) {
      setInputCurrency('KES');
      setAmountInput(String(merchant.amountKes));
    }

    if (interfaceMode === 'sim_toolkit') {
      setStkScreen('form');
    }

    setQrPaymentModalOpen(true);
  };

  const validateCurrentForm = (): string | null => {
    if (!isOnline) {
      return 'Internet connection required to send Safaricom M-Pesa payments.';
    }
    if (!Number.isFinite(computedUsd) || computedUsd < 0.08) {
      return 'Enter a valid amount (minimum KES 10 / $0.08 USD).';
    }
    if (computedUsd > activeBalanceUsd + 0.001) {
      return `Insufficient ${fundingSource === 'savings' ? 'Money Saved' : 'Spending Wallet'} balance ($${activeBalanceUsd.toFixed(2)} / KES ${activeBalanceKes.toLocaleString()}).`;
    }
    if (
      serviceType === 'send_money' ||
      serviceType === 'pochi' ||
      serviceType === 'airtime'
    ) {
      const targetPhone =
        serviceType === 'airtime' && airtimeTargetMode === 'my_number' && savedMpesaPhone
          ? savedMpesaPhone
          : recipientPhone;
      const norm = normalizeMpesaPhoneInput(targetPhone);
      if (!norm.valid) {
        return 'Enter a valid Safaricom / mobile number (e.g. 0712345678 or +254712345678).';
      }
    } else if (serviceType === 'pay_bill') {
      const biz = businessNumber.replace(/\D/g, '');
      if (biz.length < 4 || biz.length > 8) {
        return 'Enter a valid 4 to 8 digit PayBill Business Number.';
      }
      if (!accountNumber.trim()) {
        return 'Enter the PayBill Account Number.';
      }
    } else if (serviceType === 'buy_goods') {
      const till = tillNumber.replace(/\D/g, '');
      if (till.length < 4 || till.length > 8) {
        return 'Enter a valid 4 to 8 digit Till Number.';
      }
    } else if (serviceType === 'agent_withdraw') {
      const agent = agentNumber.replace(/\D/g, '');
      const store = storeNumber.replace(/\D/g, '');
      if (agent.length < 4 || agent.length > 8) {
        return 'Enter a valid 4 to 8 digit Agent Number.';
      }
      if (store.length < 4 || store.length > 8) {
        return 'Enter a valid 4 to 8 digit Store Number.';
      }
    }
    return null;
  };

  const buildPayload = (): MpesaToolkitPayPayload => {
    const phoneToUse =
      serviceType === 'airtime' && airtimeTargetMode === 'my_number' && savedMpesaPhone
        ? savedMpesaPhone
        : recipientPhone;

    return {
      serviceType,
      fundingSource,
      amountUsd: computedUsd,
      recipientPhone: phoneToUse,
      recipientName: recipientName.trim() || undefined,
      businessNumber: businessNumber.trim(),
      accountNumber: accountNumber.trim(),
      tillNumber: tillNumber.trim(),
      agentNumber: agentNumber.trim(),
      storeNumber: storeNumber.trim(),
      bundleLabel: serviceType === 'airtime' ? bundleLabel : undefined,
    };
  };

  const performPayment = async () => {
    const validationErr = validateCurrentForm();
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    const payload = buildPayload();
    const run = async () => {
      setBusy(true);
      setErrorMsg(null);
      try {
        const receipt = await onExecuteToolkitPay(payload);
        setLatestReceipt(receipt);
        if (qrPaymentModalOpen) {
          setQrModalReceipt(receipt);
        }
        if (interfaceMode === 'sim_toolkit') {
          setStkScreen('root');
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to process Safaricom M-Pesa payment.'
        );
      } finally {
        setBusy(false);
      }
    };

    if (twoFactorEnabled && computedUsd >= 50) {
      onRequire2fa(
        `Safaricom M-Pesa Payment ($${computedUsd.toFixed(2)} / KES ${computedKes.toLocaleString()})`,
        run
      );
      return;
    }

    await run();
  };

  const handleCopySms = () => {
    if (!latestReceipt) return;
    void navigator.clipboard?.writeText(latestReceipt.smsMessage);
    setCopiedRef(true);
    window.setTimeout(() => setCopiedRef(false), 2000);
  };

  const getSummaryLine = (): string => {
    if (serviceType === 'pay_bill') {
      return `PayBill ${businessNumber || '---'}${recipientName ? ` (${recipientName})` : ''} · Acc ${accountNumber || '---'}`;
    }
    if (serviceType === 'buy_goods') {
      return `Buy Goods Till ${tillNumber || '---'}${recipientName ? ` (${recipientName})` : ''}`;
    }
    if (serviceType === 'pochi') {
      return `Pochi la Biashara · ${recipientPhone || '---'}${recipientName ? ` (${recipientName})` : ''}`;
    }
    if (serviceType === 'airtime') {
      const targetPhone =
        airtimeTargetMode === 'my_number' && savedMpesaPhone
          ? savedMpesaPhone
          : recipientPhone;
      return `${bundleLabel} · ${targetPhone || '---'}`;
    }
    if (serviceType === 'agent_withdraw') {
      return `Withdraw Cash · Agent ${agentNumber || '---'} · Store ${storeNumber || '---'}`;
    }
    return `Send Money · ${recipientPhone || '---'}${recipientName ? ` (${recipientName})` : ''}`;
  };

  return (
    <div className="space-y-6">
      {/* Header & Funding Balance Switcher */}
      <section className="p-6 rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Smartphone className="w-4 h-4" />
              <span>Safaricom M-Pesa · SIM Toolkit &amp; MySafaricom One App</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-neutral-950 dark:text-white">
              Pay Anything Directly From Your Saved Money
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-2xl">
              Send money, pay PayBills, clear Buy Goods Tills, pay Pochi la Biashara, top up airtime &amp; bundles, or withdraw at an agent straight from your Money Saved or Wallet.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex p-1 rounded-xl bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setInterfaceMode('one_app')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  interfaceMode === 'one_app'
                    ? 'bg-emerald-600 text-white'
                    : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                MySafaricom One App
              </button>
              <button
                type="button"
                onClick={() => {
                  setInterfaceMode('sim_toolkit');
                  setStkScreen('root');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  interfaceMode === 'sim_toolkit'
                    ? 'bg-emerald-600 text-white'
                    : 'text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                SIM Toolkit (STK)
              </button>
            </div>
            <button
              type="button"
              onClick={() => setQrScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Scan QR Code</span>
            </button>
            {onOpenPinPasswordModal && (
              <button
                type="button"
                onClick={() => onOpenPinPasswordModal('pin')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  paymentPinEnabled
                    ? 'border-emerald-500/50 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300'
                    : 'border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-neutral-700 dark:text-neutral-200 hover:border-orange-400'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {paymentPinEnabled
                    ? '4-Digit PIN: On'
                    : hasPaymentPin
                      ? '4-Digit PIN: Off'
                      : 'Set 4-Digit PIN'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAddMoneyModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black hover:border-orange-400 text-xs font-semibold text-neutral-800 dark:text-neutral-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-orange-500" />
              <span>Top Up Saved / Wallet</span>
            </button>
          </div>
        </div>

        {/* Funding Source Cards: Money Saved vs Spending Wallet */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => {
              setFundingSource('savings');
              setErrorMsg(null);
            }}
            className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
              fundingSource === 'savings'
                ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/30'
                : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-black/40 hover:border-emerald-400'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                <PiggyBank className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Pay From Money Saved (Savings Vault)</span>
              </div>
              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                {fundingSource === 'savings' ? 'Selected Source' : 'Tap to use'}
              </span>
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-3">
              <span className="font-mono text-2xl font-bold text-neutral-950 dark:text-white tabular-nums">
                KES {Math.round(profile.savingsBalanceUsd * KES_RATE).toLocaleString()}
              </span>
              <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                ${profile.savingsBalanceUsd.toFixed(2)} USD
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
              <span>Spends directly from your saved funds without a separate transfer.</span>
              {liveBalancePulse &&
                liveBalancePulse.deltaSavingsUsd !== 0 &&
                Date.now() - liveBalancePulse.timestampMs < 20000 && (
                  <span
                    className={`font-mono font-semibold tabular-nums shrink-0 ${
                      liveBalancePulse.deltaSavingsUsd > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-orange-600 dark:text-orange-400'
                    }`}
                  >
                    {liveBalancePulse.deltaSavingsUsd > 0 ? '+' : '-'}$
                    {Math.abs(liveBalancePulse.deltaSavingsUsd).toFixed(2)} live
                  </span>
                )}
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setFundingSource('wallet');
              setErrorMsg(null);
            }}
            className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
              fundingSource === 'wallet'
                ? 'border-orange-500 bg-orange-50/80 dark:bg-orange-950/30'
                : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-black/40 hover:border-orange-400'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                <Wallet className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <span>Pay From Spending Wallet</span>
              </div>
              <span className="text-[11px] font-semibold text-orange-700 dark:text-orange-400">
                {fundingSource === 'wallet' ? 'Selected Source' : 'Tap to use'}
              </span>
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-3">
              <span className="font-mono text-2xl font-bold text-neutral-950 dark:text-white tabular-nums">
                KES {Math.round(profile.walletBalanceUsd * KES_RATE).toLocaleString()}
              </span>
              <span className="font-mono text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                ${profile.walletBalanceUsd.toFixed(2)} USD
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
              <span>Instant deduction (1 USD = KES {KES_RATE.toFixed(2)}).</span>
              {liveBalancePulse &&
                liveBalancePulse.deltaWalletUsd !== 0 &&
                Date.now() - liveBalancePulse.timestampMs < 20000 && (
                  <span
                    className={`font-mono font-semibold tabular-nums shrink-0 ${
                      liveBalancePulse.deltaWalletUsd > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-orange-600 dark:text-orange-400'
                    }`}
                  >
                    {liveBalancePulse.deltaWalletUsd > 0 ? '+' : '-'}$
                    {Math.abs(liveBalancePulse.deltaWalletUsd).toFixed(2)} live
                  </span>
                )}
            </div>
          </button>
        </div>

        {!isOnline && (
          <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              You are currently offline. Live Safaricom M-Pesa payments require an internet connection (or use Offline Withdrawal in Wallet &amp; Ledger).
            </span>
          </div>
        )}
      </section>

      {/* Main Split Workspace: Payment Terminal + Recent SMS Receipts & History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left / Primary Terminal */}
        <section className="lg:col-span-7 p-6 rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-5">
          {interfaceMode === 'sim_toolkit' ? (
            /* Classic Safaricom SIM Toolkit (STK) Interactive Menu */
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-neutral-100 dark:border-neutral-800 pb-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                    Safaricom+ &gt; M-PESA SIM Toolkit
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Step-by-step classic STK menu backed by{' '}
                    {fundingSource === 'savings' ? 'Money Saved' : 'Spending Wallet'}
                  </p>
                </div>
                {stkScreen !== 'root' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (stkScreen === 'confirm') setStkScreen('form');
                      else if (
                        stkScreen === 'form' &&
                        (serviceType === 'pay_bill' ||
                          serviceType === 'buy_goods' ||
                          serviceType === 'pochi')
                      ) {
                        setStkScreen('lipa_menu');
                      } else {
                        setStkScreen('root');
                      }
                      setErrorMsg(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-neutral-800 bg-neutral-950 text-emerald-50 p-5 space-y-3 font-mono">
                <div className="flex items-center justify-between text-[11px] text-emerald-400 border-b border-neutral-800 pb-2">
                  <span>SAFARICOM SIM TOOLKIT · M-PESA</span>
                  <span className="tabular-nums">
                    BAL: KES {activeBalanceKes.toLocaleString()}
                  </span>
                </div>

                {stkScreen === 'root' && (
                  <div className="space-y-1.5">
                    {[
                      {
                        num: '1',
                        title: 'Send Money',
                        action: () => {
                          setServiceType('send_money');
                          setStkScreen('form');
                        },
                      },
                      {
                        num: '2',
                        title: 'Withdraw Cash (Agent)',
                        action: () => {
                          setServiceType('agent_withdraw');
                          setStkScreen('form');
                        },
                      },
                      {
                        num: '3',
                        title: 'Buy Airtime',
                        action: () => {
                          setServiceType('airtime');
                          setStkScreen('form');
                        },
                      },
                      {
                        num: '4',
                        title: 'Lipa na M-PESA (PayBill, Buy Goods, Pochi)',
                        action: () => setStkScreen('lipa_menu'),
                      },
                      {
                        num: '5',
                        title: 'Loans and Savings (Money Saved Balance)',
                        action: () => setStkScreen('loans_savings'),
                      },
                      {
                        num: '6',
                        title: 'My Account (Mini Statement)',
                        action: () => setStkScreen('mini_statement'),
                      },
                    ].map((opt) => (
                      <button
                        key={opt.num}
                        type="button"
                        onClick={opt.action}
                        className="w-full px-3 py-2.5 rounded-lg bg-neutral-900 hover:bg-emerald-950/60 border border-neutral-800 hover:border-emerald-500/50 text-left text-xs flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <span>
                          <strong className="text-emerald-400 mr-2">{opt.num}.</strong>
                          {opt.title}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                      </button>
                    ))}
                  </div>
                )}

                {stkScreen === 'lipa_menu' && (
                  <div className="space-y-1.5">
                    <div className="text-xs text-neutral-400 mb-2">
                      Lipa na M-PESA &gt; Select option:
                    </div>
                    {[
                      {
                        num: '1',
                        title: 'Pay Bill',
                        action: () => {
                          setServiceType('pay_bill');
                          setStkScreen('form');
                        },
                      },
                      {
                        num: '2',
                        title: 'Buy Goods and Services (Till)',
                        action: () => {
                          setServiceType('buy_goods');
                          setStkScreen('form');
                        },
                      },
                      {
                        num: '3',
                        title: 'Pochi la Biashara',
                        action: () => {
                          setServiceType('pochi');
                          setStkScreen('form');
                        },
                      },
                    ].map((opt) => (
                      <button
                        key={opt.num}
                        type="button"
                        onClick={opt.action}
                        className="w-full px-3 py-2.5 rounded-lg bg-neutral-900 hover:bg-emerald-950/60 border border-neutral-800 hover:border-emerald-500/50 text-left text-xs flex items-center justify-between transition-colors cursor-pointer"
                      >
                        <span>
                          <strong className="text-emerald-400 mr-2">{opt.num}.</strong>
                          {opt.title}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                      </button>
                    ))}
                  </div>
                )}

                {stkScreen === 'loans_savings' && (
                  <div className="space-y-3 text-xs">
                    <div className="p-3 rounded-lg bg-neutral-900 border border-neutral-800 space-y-1.5">
                      <div className="text-emerald-400 font-bold">M-PESA &amp; M-Shwari / Savings Vault</div>
                      <div>Money Saved: KES {Math.round(profile.savingsBalanceUsd * KES_RATE).toLocaleString()} (${profile.savingsBalanceUsd.toFixed(2)})</div>
                      <div>Spending Wallet: KES {Math.round(profile.walletBalanceUsd * KES_RATE).toLocaleString()} (${profile.walletBalanceUsd.toFixed(2)})</div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setFundingSource('savings');
                          setStkScreen('root');
                        }}
                        className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        Use Money Saved &amp; Continue
                      </button>
                      <button
                        type="button"
                        onClick={onOpenWalletTab}
                        className="px-3 py-2 rounded-lg border border-neutral-700 text-xs text-neutral-200 cursor-pointer"
                      >
                        Open Savings Vault
                      </button>
                    </div>
                  </div>
                )}

                {stkScreen === 'mini_statement' && (
                  <div className="space-y-2 text-xs">
                    <div className="text-emerald-400 font-bold">
                      Last {Math.min(5, mpesaTransactions.length)} M-Pesa Transactions
                    </div>
                    {mpesaTransactions.length === 0 ? (
                      <div className="text-neutral-400 py-2">
                        No M-Pesa transactions yet. Make a payment from Menu 1–4.
                      </div>
                    ) : (
                      mpesaTransactions.slice(0, 5).map((tx) => (
                        <div
                          key={tx.id}
                          className="p-2.5 rounded bg-neutral-900 border border-neutral-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold">{tx.merchantOrPlace}</div>
                            <div className="text-[10px] text-neutral-400">{tx.reference}</div>
                          </div>
                          <div className="text-right shrink-0 tabular-nums text-emerald-300">
                            KES {Math.round(tx.amountUsd * KES_RATE).toLocaleString()}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {stkScreen === 'form' && (
                  <div className="space-y-3 text-xs">
                    <div className="text-emerald-400 font-bold">
                      {SERVICE_OPTIONS.find((s) => s.id === serviceType)?.label}
                    </div>

                    {(serviceType === 'send_money' ||
                      serviceType === 'pochi' ||
                      serviceType === 'airtime') && (
                      <div className="space-y-2">
                        <label className="block space-y-1">
                          <span className="text-neutral-300">Enter Phone No:</span>
                          <input
                            type="tel"
                            value={recipientPhone}
                            onChange={(e) => setRecipientPhone(e.target.value)}
                            placeholder="0712345678 or +254712345678"
                            className="w-full px-3 py-2 rounded bg-neutral-900 border border-neutral-700 text-white"
                          />
                        </label>
                        {serviceType !== 'airtime' && (
                          <label className="block space-y-1">
                            <span className="text-neutral-300">Recipient / Business Name (Optional):</span>
                            <input
                              type="text"
                              value={recipientName}
                              onChange={(e) => setRecipientName(e.target.value)}
                              placeholder="e.g. Jane Doe"
                              className="w-full px-3 py-2 rounded bg-neutral-900 border border-neutral-700 text-white"
                            />
                          </label>
                        )}
                      </div>
                    )}

                    {serviceType === 'pay_bill' && (
                      <div className="space-y-2">
                        <label className="block space-y-1">
                          <span className="text-neutral-300">Enter Business No (PayBill):</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={businessNumber}
                            onChange={(e) => setBusinessNumber(e.target.value)}
                            placeholder="e.g. 888880"
                            className="w-full px-3 py-2 rounded bg-neutral-900 border border-neutral-700 text-white"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-neutral-300">Enter Account No:</span>
                          <input
                            type="text"
                            value={accountNumber}
                            onChange={(e) => setAccountNumber(e.target.value)}
                            placeholder="Account or meter number"
                            className="w-full px-3 py-2 rounded bg-neutral-900 border border-neutral-700 text-white"
                          />
                        </label>
                      </div>
                    )}

                    {serviceType === 'buy_goods' && (
                      <div className="space-y-2">
                        <label className="block space-y-1">
                          <span className="text-neutral-300">Enter Till No:</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={tillNumber}
                            onChange={(e) => setTillNumber(e.target.value)}
                            placeholder="e.g. 567890"
                            className="w-full px-3 py-2 rounded bg-neutral-900 border border-neutral-700 text-white"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-neutral-300">Shop Name (Optional):</span>
                          <input
                            type="text"
                            value={recipientName}
                            onChange={(e) => setRecipientName(e.target.value)}
                            placeholder="Merchant name"
                            className="w-full px-3 py-2 rounded bg-neutral-900 border border-neutral-700 text-white"
                          />
                        </label>
                      </div>
                    )}

                    {serviceType === 'agent_withdraw' && (
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block space-y-1">
                          <span className="text-neutral-300">Agent No:</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={agentNumber}
                            onChange={(e) => setAgentNumber(e.target.value)}
                            placeholder="e.g. 123456"
                            className="w-full px-3 py-2 rounded bg-neutral-900 border border-neutral-700 text-white"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-neutral-300">Store No:</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={storeNumber}
                            onChange={(e) => setStoreNumber(e.target.value)}
                            placeholder="e.g. 654321"
                            className="w-full px-3 py-2 rounded bg-neutral-900 border border-neutral-700 text-white"
                          />
                        </label>
                      </div>
                    )}

                    <label className="block space-y-1">
                      <span className="text-neutral-300">
                        Enter Amount ({inputCurrency}): ≈ {inputCurrency === 'KES' ? `$${computedUsd.toFixed(2)} USD` : `KES ${computedKes.toLocaleString()}`}
                      </span>
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={amountInput}
                        onChange={(e) => setAmountInput(e.target.value)}
                        className="w-full px-3 py-2 rounded bg-neutral-900 border border-neutral-700 text-white"
                      />
                    </label>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const err = validateCurrentForm();
                          if (err) {
                            setErrorMsg(err);
                            return;
                          }
                          setErrorMsg(null);
                          setStkScreen('confirm');
                        }}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                      >
                        OK &gt; Review
                      </button>
                    </div>
                  </div>
                )}

                {stkScreen === 'confirm' && (
                  <div className="space-y-3 text-xs">
                    <div className="p-3 rounded-lg bg-neutral-900 border border-emerald-500/40 space-y-1.5">
                      <div className="text-emerald-400 font-bold">Confirm M-PESA Transaction</div>
                      <div>{getSummaryLine()}</div>
                      <div>
                        Amount: KES {computedKes.toLocaleString()} (${computedUsd.toFixed(2)} USD)
                      </div>
                      <div>
                        Source: {fundingSource === 'savings' ? 'Money Saved Vault' : 'Spending Wallet'}
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setStkScreen('form')}
                        className="px-3 py-2 rounded-lg border border-neutral-700 text-neutral-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={performPayment}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold cursor-pointer"
                      >
                        {busy ? 'Sending...' : 'Accept & Pay'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* MySafaricom One App View */
            <div className="space-y-5">
              {/* 6 Service Tiles */}
              <div>
                <h2 className="font-display text-sm font-bold text-neutral-950 dark:text-white mb-2.5">
                  Choose Safaricom M-Pesa Payment Type
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {SERVICE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = serviceType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setServiceType(opt.id);
                          setErrorMsg(null);
                        }}
                        className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-200'
                            : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-black/40 text-neutral-800 dark:text-neutral-200 hover:border-emerald-400'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 mb-1.5 ${
                            active
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-neutral-500'
                          }`}
                        />
                        <div className="text-xs font-bold leading-tight">{opt.label}</div>
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5 line-clamp-1">
                          {opt.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Popular Kenya PayBills when Pay Bill is selected */}
              {serviceType === 'pay_bill' && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                    Quick Kenya PayBill Shortcuts
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {POPULAR_PAYBILLS.map((preset) => {
                      const active = businessNumber.trim() === preset.paybill;
                      return (
                        <button
                          key={preset.paybill}
                          type="button"
                          onClick={() => applyPayBillPreset(preset)}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'border-emerald-500 bg-emerald-600 text-white'
                              : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-300 hover:border-emerald-400'
                          }`}
                        >
                          {preset.name} ({preset.paybill})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick Airtime / Bundles when Airtime is selected */}
              {serviceType === 'airtime' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                      Quick Airtime &amp; Safaricom Bundles
                    </span>
                    <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setAirtimeTargetMode('my_number')}
                        className={`px-2 py-1 rounded-md cursor-pointer ${
                          airtimeTargetMode === 'my_number'
                            ? 'bg-emerald-600 text-white font-semibold'
                            : 'text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        My Number
                      </button>
                      <button
                        type="button"
                        onClick={() => setAirtimeTargetMode('other')}
                        className={`px-2 py-1 rounded-md cursor-pointer ${
                          airtimeTargetMode === 'other'
                            ? 'bg-emerald-600 text-white font-semibold'
                            : 'text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        Other Number
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_AIRTIME_BUNDLES.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => selectQuickKes(item.kes, item.label)}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                          bundleLabel === item.label && computedKes === item.kes
                            ? 'border-emerald-500 bg-emerald-600 text-white'
                            : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-300 hover:border-emerald-400'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Service-Specific Form Fields */}
              <div className="space-y-3 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                {(serviceType === 'send_money' ||
                  serviceType === 'pochi' ||
                  (serviceType === 'airtime' &&
                    (airtimeTargetMode === 'other' || !savedMpesaPhone))) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="block space-y-1">
                      <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                        {serviceType === 'pochi'
                          ? 'Merchant Mobile Number'
                          : 'Recipient Phone Number'}
                      </span>
                      <input
                        type="tel"
                        value={recipientPhone}
                        onChange={(e) => setRecipientPhone(e.target.value)}
                        placeholder="0712345678 or +254712345678"
                        className="w-full px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono"
                      />
                    </label>
                    {serviceType !== 'airtime' && (
                      <label className="block space-y-1">
                        <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                          Recipient / Shop Name (Optional)
                        </span>
                        <input
                          type="text"
                          value={recipientName}
                          onChange={(e) => setRecipientName(e.target.value)}
                          placeholder={
                            serviceType === 'pochi'
                              ? 'e.g. Mama Mboga / Tailor'
                              : 'e.g. John Kamau'
                          }
                          className="w-full px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
                        />
                      </label>
                    )}
                  </div>
                )}

                {serviceType === 'airtime' &&
                  airtimeTargetMode === 'my_number' &&
                  savedMpesaPhone && (
                    <div className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-xs flex items-center justify-between">
                      <span className="text-neutral-600 dark:text-neutral-400">
                        Buying <strong className="text-neutral-950 dark:text-white">{bundleLabel}</strong> for your linked number:
                      </span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {savedMpesaPhone}
                      </span>
                    </div>
                  )}

                {serviceType === 'pay_bill' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                        PayBill Merchant Details
                      </span>
                      <button
                        type="button"
                        onClick={() => setQrScannerOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 hover:border-emerald-500 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Scan PayBill QR</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <label className="block space-y-1">
                        <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                          PayBill Business No.
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={businessNumber}
                          onChange={(e) => setBusinessNumber(e.target.value)}
                          placeholder="e.g. 888880"
                          className="w-full px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                          Account Number
                        </span>
                        <input
                          type="text"
                          value={accountNumber}
                          onChange={(e) => setAccountNumber(e.target.value)}
                          placeholder="Meter / Invoice / Account No"
                          className="w-full px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                          Biller Name (Optional)
                        </span>
                        <input
                          type="text"
                          value={recipientName}
                          onChange={(e) => setRecipientName(e.target.value)}
                          placeholder="e.g. KPLC Prepaid"
                          className="w-full px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {serviceType === 'buy_goods' && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                        Buy Goods Till Details
                      </span>
                      <button
                        type="button"
                        onClick={() => setQrScannerOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 hover:border-emerald-500 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Scan Buy Goods QR</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <label className="block space-y-1">
                        <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                          Merchant Till Number
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={tillNumber}
                          onChange={(e) => setTillNumber(e.target.value)}
                          placeholder="e.g. 567890"
                          className="w-full px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                          Merchant / Store Name (Optional)
                        </span>
                        <input
                          type="text"
                          value={recipientName}
                          onChange={(e) => setRecipientName(e.target.value)}
                          placeholder="e.g. Naivas Supermarket"
                          className="w-full px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
                        />
                      </label>
                    </div>
                  </div>
                )}

                {serviceType === 'agent_withdraw' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="block space-y-1">
                      <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                        M-Pesa Agent Number
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={agentNumber}
                        onChange={(e) => setAgentNumber(e.target.value)}
                        placeholder="6-digit Agent No"
                        className="w-full px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                        Store Number
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={storeNumber}
                        onChange={(e) => setStoreNumber(e.target.value)}
                        placeholder="Agent Store No"
                        className="w-full px-3 py-2.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-mono"
                      />
                    </label>
                  </div>
                )}

                {/* Amount Input with KES / USD Switcher */}
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                      Amount to Send / Pay
                    </span>
                    <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          if (inputCurrency !== 'KES') {
                            setInputCurrency('KES');
                            setAmountInput(String(Math.max(10, Math.round(numericInput * KES_RATE))));
                          }
                        }}
                        className={`px-2.5 py-1 rounded-md cursor-pointer ${
                          inputCurrency === 'KES'
                            ? 'bg-neutral-950 dark:bg-orange-600 text-white font-semibold'
                            : 'text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        KES
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (inputCurrency !== 'USD') {
                            setInputCurrency('USD');
                            setAmountInput(String((numericInput / KES_RATE).toFixed(2)));
                          }
                        }}
                        className={`px-2.5 py-1 rounded-md cursor-pointer ${
                          inputCurrency === 'USD'
                            ? 'bg-neutral-950 dark:bg-orange-600 text-white font-semibold'
                            : 'text-neutral-600 dark:text-neutral-400'
                        }`}
                      >
                        USD
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-neutral-500">
                      {inputCurrency}
                    </span>
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="w-full pl-14 pr-36 py-3 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-base font-mono font-bold text-neutral-950 dark:text-white tabular-nums"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                      ≈{' '}
                      {inputCurrency === 'KES'
                        ? `$${computedUsd.toFixed(2)} USD`
                        : `KES ${computedKes.toLocaleString()}`}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[100, 250, 500, 1000, 2500, 5000].map((kesVal) => (
                      <button
                        key={kesVal}
                        type="button"
                        onClick={() => selectQuickKes(kesVal)}
                        className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black hover:border-emerald-400 text-[11px] font-mono font-medium text-neutral-700 dark:text-neutral-300 tabular-nums cursor-pointer"
                      >
                        KES {kesVal.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Summary + 4-Digit PIN Option + Submit */}
                <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-black/40 space-y-2.5 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                        {getSummaryLine()}
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Funding source:{' '}
                        <strong>
                          {fundingSource === 'savings'
                            ? 'Money Saved (Savings Vault)'
                            : 'Spending Wallet'}
                        </strong>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                        KES {computedKes.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-neutral-500">
                        ${computedUsd.toFixed(2)} USD deducted
                      </div>
                    </div>
                  </div>
                  {onOpenPinPasswordModal && (
                    <div className="pt-2 border-t border-neutral-200/70 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 text-neutral-600 dark:text-neutral-300">
                        <Lock className={`w-3.5 h-3.5 ${paymentPinEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-neutral-400'}`} />
                        <span>
                          {paymentPinEnabled
                            ? '4-Digit Payment PIN confirmation required before sending money.'
                            : 'Optional: Require a 4-digit PIN before sending money.'}
                        </span>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenPinPasswordModal('pin')}
                          className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          {paymentPinEnabled ? 'Manage PIN' : 'Enable 4-Digit PIN'}
                        </button>
                        <span aria-hidden="true" className="text-neutral-400">·</span>
                        <button
                          type="button"
                          onClick={() => onOpenPinPasswordModal('password')}
                          className="font-semibold text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
                        >
                          Check Password
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="button"
                  disabled={busy || !isOnline}
                  onClick={performPayment}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {busy ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Processing Safaricom M-Pesa Payment...</span>
                    </>
                  ) : (
                    <>
                      {(paymentPinEnabled || (twoFactorEnabled && computedUsd >= 50)) && (
                        <Lock className="w-4 h-4" />
                      )}
                      <span>
                        {paymentPinEnabled ? 'Enter PIN & Pay' : 'Pay'} KES {computedKes.toLocaleString()} (${computedUsd.toFixed(2)} USD) from{' '}
                        {fundingSource === 'savings' ? 'Money Saved' : 'Wallet'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Right Panel: Live M-Pesa Confirmation SMS + Recent M-Pesa Payments */}
        <aside className="lg:col-span-5 space-y-5">
          {latestReceipt && (
            <section className="p-5 rounded-2xl border border-emerald-400 dark:border-emerald-500/40 bg-emerald-50/90 dark:bg-emerald-950/30 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>M-PESA Confirmation SMS</span>
                </div>
                <span className="font-mono text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  {latestReceipt.receiptCode}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-neutral-900 dark:text-neutral-100 font-mono bg-white/80 dark:bg-black/60 p-3 rounded-xl border border-emerald-200 dark:border-emerald-500/20">
                {latestReceipt.smsMessage}
              </p>

              <div className="flex items-center justify-between text-[11px] text-emerald-800 dark:text-emerald-300">
                <span>
                  Paid from:{' '}
                  {latestReceipt.fundingSource === 'savings'
                    ? 'Money Saved Vault'
                    : 'Spending Wallet'}
                </span>
                <button
                  type="button"
                  onClick={handleCopySms}
                  className="inline-flex items-center gap-1 font-semibold underline cursor-pointer"
                >
                  {copiedRef ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Copied SMS</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy SMS Receipt</span>
                    </>
                  )}
                </button>
              </div>
            </section>
          )}

          <MpesaRecentPaymentsList
            transactions={transactions}
            latestReceipt={latestReceipt}
          />
        </aside>
      </div>

      {/* Camera QR Scanner Modal */}
      <MpesaQrScannerModal
        open={qrScannerOpen}
        preferredServiceType={
          serviceType === 'pay_bill' || serviceType === 'buy_goods'
            ? serviceType
            : undefined
        }
        onClose={() => setQrScannerOpen(false)}
        onScanSuccess={handleQrScanSuccess}
      />

      {/* Auto-Populated Scanned Merchant Payment Modal */}
      {qrPaymentModalOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-merchant-pay-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-neutral-200 dark:border-emerald-500/30 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  {scannedQrMeta?.formatLabel || 'Scanned M-Pesa Merchant QR'}
                </div>
                <h2
                  id="qr-merchant-pay-modal-title"
                  className="font-display text-lg font-bold truncate"
                >
                  {serviceType === 'pay_bill'
                    ? 'Confirm PayBill Merchant Payment'
                    : 'Confirm Buy Goods (Till) Payment'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setQrPaymentModalOpen(false)}
                aria-label="Close merchant payment modal"
                className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
              {qrModalReceipt ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl border border-emerald-400 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>M-PESA Payment Confirmed</span>
                      </span>
                      <span className="font-mono">{qrModalReceipt.receiptCode}</span>
                    </div>
                    <p className="text-xs leading-relaxed font-mono bg-white/90 dark:bg-black/60 p-3 rounded-lg border border-emerald-200 dark:border-emerald-500/20 text-neutral-900 dark:text-neutral-100">
                      {qrModalReceipt.smsMessage}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(qrModalReceipt.smsMessage);
                        setCopiedRef(true);
                        window.setTimeout(() => setCopiedRef(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedRef ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedRef ? 'Copied SMS' : 'Copy SMS Receipt'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQrModalReceipt(null);
                        setQrPaymentModalOpen(false);
                        setQrScannerOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-500/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Scan Another QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrPaymentModalOpen(false)}
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Populated Merchant Summary Card */}
                  <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/25 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-neutral-950 dark:text-white text-sm truncate">
                        {recipientName ||
                          (serviceType === 'pay_bill'
                            ? `PayBill ${businessNumber}`
                            : `Till ${tillNumber}`)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setQrPaymentModalOpen(false);
                          setQrScannerOpen(true);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
                      >
                        <QrCode className="w-3 h-3" />
                        <span>Re-scan</span>
                      </button>
                    </div>

                    {serviceType === 'pay_bill' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                            PayBill Business No.
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={businessNumber}
                            onChange={(e) => setBusinessNumber(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black font-mono text-xs text-neutral-950 dark:text-white"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                            Account Number
                          </span>
                          <input
                            type="text"
                            value={accountNumber}
                            onChange={(e) => setAccountNumber(e.target.value)}
                            placeholder="Enter account / meter number"
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black font-mono text-xs text-neutral-950 dark:text-white"
                          />
                        </label>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                            Merchant Till Number
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={tillNumber}
                            onChange={(e) => setTillNumber(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black font-mono text-xs text-neutral-950 dark:text-white"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
                            Merchant Name
                          </span>
                          <input
                            type="text"
                            value={recipientName}
                            onChange={(e) => setRecipientName(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black text-xs text-neutral-950 dark:text-white"
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  {/* Select Funding Source */}
                  <div className="space-y-1.5 text-xs">
                    <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                      Pay From
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setFundingSource('savings')}
                        className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          fundingSource === 'savings'
                            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/35'
                            : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black'
                        }`}
                      >
                        <div className="font-semibold text-neutral-900 dark:text-white">
                          Money Saved
                        </div>
                        <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                          KES {Math.round(profile.savingsBalanceUsd * KES_RATE).toLocaleString()}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFundingSource('wallet')}
                        className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                          fundingSource === 'wallet'
                            ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/35'
                            : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black'
                        }`}
                      >
                        <div className="font-semibold text-neutral-900 dark:text-white">
                          Spending Wallet
                        </div>
                        <div className="font-mono text-[11px] text-orange-700 dark:text-orange-400 tabular-nums">
                          KES {Math.round(profile.walletBalanceUsd * KES_RATE).toLocaleString()}
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Amount Input */}
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-neutral-700 dark:text-neutral-300">
                        Amount ({inputCurrency})
                      </span>
                      <div className="inline-flex rounded-lg border border-neutral-200 dark:border-neutral-800 p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            if (inputCurrency !== 'KES') {
                              setInputCurrency('KES');
                              setAmountInput(String(Math.max(10, Math.round(numericInput * KES_RATE))));
                            }
                          }}
                          className={`px-2 py-0.5 rounded cursor-pointer ${
                            inputCurrency === 'KES'
                              ? 'bg-neutral-950 dark:bg-orange-600 text-white font-semibold'
                              : 'text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          KES
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (inputCurrency !== 'USD') {
                              setInputCurrency('USD');
                              setAmountInput(String((numericInput / KES_RATE).toFixed(2)));
                            }
                          }}
                          className={`px-2 py-0.5 rounded cursor-pointer ${
                            inputCurrency === 'USD'
                              ? 'bg-neutral-950 dark:bg-orange-600 text-white font-semibold'
                              : 'text-neutral-600 dark:text-neutral-400'
                          }`}
                        >
                          USD
                        </button>
                      </div>
                    </div>

                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-neutral-500">
                        {inputCurrency}
                      </span>
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={amountInput}
                        onChange={(e) => setAmountInput(e.target.value)}
                        className="w-full pl-14 pr-32 py-2.5 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-base font-mono font-bold text-neutral-950 dark:text-white tabular-nums"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
                        ≈{' '}
                        {inputCurrency === 'KES'
                          ? `$${computedUsd.toFixed(2)} USD`
                          : `KES ${computedKes.toLocaleString()}`}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {[100, 250, 500, 1000, 2500].map((kesVal) => (
                        <button
                          key={kesVal}
                          type="button"
                          onClick={() => selectQuickKes(kesVal)}
                          className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black hover:border-emerald-400 text-[11px] font-mono font-medium text-neutral-700 dark:text-neutral-300 tabular-nums cursor-pointer"
                        >
                          KES {kesVal.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  </div>

                  {errorMsg && (
                    <div className="p-3 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                      {errorMsg}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setQrPaymentModalOpen(false)}
                      className="px-3.5 py-2.5 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Edit in Full Terminal
                    </button>
                    <button
                      type="button"
                      disabled={busy || !isOnline}
                      onClick={performPayment}
                      className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {busy ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Processing Payment...</span>
                        </>
                      ) : (
                        <>
                          {(paymentPinEnabled || (twoFactorEnabled && computedUsd >= 50)) && (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {paymentPinEnabled ? 'Confirm PIN & Pay' : 'Pay'} KES {computedKes.toLocaleString()} Now
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
