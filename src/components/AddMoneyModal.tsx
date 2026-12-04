import { useEffect, useState } from 'react';
import { CheckCircle2, PiggyBank, Wallet, X } from 'lucide-react';
import type { PaymentMethodType } from '../types';
import {
  PaymentMethodSelector,
  createDefaultPaymentState,
  validateAndAuthorizePayment,
  type PaymentInputState,
} from './PaymentMethodSelector';

interface AddMoneyModalProps {
  open: boolean;
  onClose: () => void;
  currentWalletUsd: number;
  currentSavingsUsd: number;
  defaultMpesaPhone?: string;
  defaultPaypalEmail?: string;
  initialMethod?: PaymentMethodType;
  twoFactorEnabled: boolean;
  onRequire2fa: (actionLabel: string, callback: () => Promise<void>) => void;
  onDepositWallet: (
    amountUsd: number,
    methodLabel?: string,
    notes?: string,
    directToSavings?: boolean
  ) => Promise<void>;
}

const PRESET_AMOUNTS = [50, 100, 250, 550, 1000];
const KES_RATE = 129.5;

export function AddMoneyModal({
  open,
  onClose,
  currentWalletUsd,
  currentSavingsUsd,
  defaultMpesaPhone = '',
  defaultPaypalEmail = '',
  initialMethod,
  twoFactorEnabled,
  onRequire2fa,
  onDepositWallet,
}: AddMoneyModalProps) {
  const [amountInput, setAmountInput] = useState('250');
  const [paymentState, setPaymentState] = useState<PaymentInputState>(() =>
    createDefaultPaymentState({
      defaultMethod: initialMethod || 'paypal',
      paypalEmail: defaultPaypalEmail,
      mpesaPhone: defaultMpesaPhone || '+254712345678',
    })
  );
  const [autoSaveToVault, setAutoSaveToVault] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stkProgress, setStkProgress] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setStkProgress(null);
    setPaymentState((prev) => ({
      ...prev,
      method: initialMethod || prev.method,
      mpesaPhone: defaultMpesaPhone || prev.mpesaPhone,
      paypalEmail: defaultPaypalEmail || prev.paypalEmail,
    }));
  }, [open, initialMethod, defaultMpesaPhone, defaultPaypalEmail]);

  if (!open) return null;

  const numericAmount = Number(amountInput);
  const validAmount =
    Number.isFinite(numericAmount) && numericAmount >= 1 && numericAmount <= 50000;

  const projectedWallet = autoSaveToVault
    ? currentWalletUsd
    : currentWalletUsd + (validAmount ? numericAmount : 0);
  const projectedSavings = autoSaveToVault
    ? currentSavingsUsd + (validAmount ? numericAmount : 0)
    : currentSavingsUsd;

  const projectedYieldLabel =
    projectedSavings > 500
      ? '$2.00 / week (Priority > $500)'
      : projectedSavings > 0
        ? '$0.50 / every 2 weeks (Starter <= $500)'
        : 'Inactive ($0 saved)';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!validAmount) {
      setErrorMsg('Please enter an amount between $1.00 and $50,000.00.');
      return;
    }

    const executeDeposit = async () => {
      setBusy(true);
      setStkProgress(null);
      try {
        const authRes = await validateAndAuthorizePayment(
          paymentState,
          numericAmount,
          autoSaveToVault ? 'Savings Vault Deposit' : 'NaviaGlobal Wallet Top-Up',
          0,
          (progressMsg) => setStkProgress(progressMsg)
        );
        setStkProgress(null);

        await onDepositWallet(
          numericAmount,
          `${authRes.providerLabel} Top-Up`,
          `${authRes.maskedAccount} · Ref ${authRes.receiptCode}`,
          autoSaveToVault
        );

        if (autoSaveToVault) {
          setSuccessMsg(
            `Added $${numericAmount.toFixed(2)} via ${authRes.providerLabel} (${authRes.maskedAccount}) directly into your Savings Vault.`
          );
        } else {
          setSuccessMsg(
            `Added $${numericAmount.toFixed(2)} via ${authRes.providerLabel} (${authRes.maskedAccount}) to your Spending Wallet.`
          );
        }
      } catch (err) {
        setStkProgress(null);
        setErrorMsg(
          err instanceof Error ? err.message : 'Unable to complete deposit.'
        );
      } finally {
        setBusy(false);
      }
    };

    if (autoSaveToVault && twoFactorEnabled) {
      onRequire2fa(
        `Deposit & Save $${numericAmount.toFixed(2)} to Vault`,
        executeDeposit
      );
    } else {
      await executeDeposit();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add Money to NaviaGlobal"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-neutral-200 dark:border-orange-500/30 bg-white dark:bg-neutral-950 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 px-5 py-4 border-b border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center shadow-xs">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                Add Money to NaviaGlobal
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Fund via PayPal, Visa, Mastercard, M-Pesa, or Bank Wire
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add Money modal"
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Current Balances Snapshot */}
          <div className="grid grid-cols-2 gap-3 p-3 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black text-xs">
            <div>
              <div className="text-neutral-500 dark:text-neutral-400">
                Spending Wallet
              </div>
              <div className="font-mono text-base font-bold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                ${currentWalletUsd.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-neutral-500 dark:text-neutral-400">
                Savings Vault
              </div>
              <div className="font-mono text-base font-bold text-orange-600 dark:text-orange-400 tabular-nums mt-0.5">
                ${currentSavingsUsd.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Amount Input & Presets */}
          <div className="space-y-2">
            <label
              htmlFor="add-money-amount"
              className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300"
            >
              Amount to Enter (USD)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-base font-bold text-neutral-400">
                $
              </span>
              <input
                id="add-money-amount"
                type="number"
                min={1}
                max={50000}
                step="0.01"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full pl-8 pr-24 py-2.5 text-base font-mono font-semibold rounded-xl border border-neutral-200 dark:border-orange-500/30 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white tabular-nums focus:outline-none focus:border-orange-500"
              />
              {validAmount && paymentState.method === 'mpesa' && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-neutral-500 dark:text-orange-300/80">
                  ~KES {Math.round(numericAmount * KES_RATE).toLocaleString()}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PRESET_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmountInput(String(amt))}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono border cursor-pointer transition-colors ${
                    Number(amountInput) === amt
                      ? 'bg-orange-600 border-orange-600 text-white font-semibold'
                      : 'border-neutral-200 dark:border-orange-500/25 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
                  }`}
                >
                  +${amt}
                </button>
              ))}
            </div>
          </div>

          {/* Unified PayPal, Visa, Mastercard, M-Pesa, Bank Selector */}
          <PaymentMethodSelector
            value={paymentState}
            onChange={setPaymentState}
            includeWallet={false}
            includeBank={true}
            amountUsd={validAmount ? numericAmount : 0}
            savedMpesaPhone={defaultMpesaPhone}
          />

          {/* Optional Direct-to-Savings Toggle */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-orange-50/40 dark:bg-orange-950/20 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSaveToVault}
              onChange={(e) => setAutoSaveToVault(e.target.checked)}
              className="mt-0.5 accent-orange-600 cursor-pointer"
            />
            <div className="text-xs">
              <div className="font-semibold text-neutral-950 dark:text-neutral-100 flex items-center gap-1.5">
                <PiggyBank className="w-3.5 h-3.5 text-orange-500" />
                <span>Move straight to Passive Savings Vault</span>
              </div>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5">
                Projected Savings:{' '}
                <strong className="font-mono text-orange-600 dark:text-orange-400">
                  ${projectedSavings.toFixed(2)}
                </strong>{' '}
                · {projectedYieldLabel}
              </p>
              {!autoSaveToVault && validAmount && (
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                  New Wallet Balance:{' '}
                  <strong className="font-mono">${projectedWallet.toFixed(2)}</strong>
                </p>
              )}
            </div>
          </label>

          {stkProgress && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/35 text-xs text-emerald-800 dark:text-emerald-300">
              {stkProgress}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-500/35 text-xs text-red-700 dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/35 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={busy || !validAmount}
              className="px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {busy
                ? 'Authorizing...'
                : `Enter $${validAmount ? numericAmount.toFixed(2) : '0.00'}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
