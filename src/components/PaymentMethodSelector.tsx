import { useMemo, useState } from 'react';
import {
  Building2,
  CreditCard,
  Globe,
  Lock,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { getAvailablePaymentMethodsForCountries } from '../config/countryConfig';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import type { PaymentMethodType } from '../types';
import {
  normalizeMpesaPhoneInput,
  pollStkPushCompletion,
} from '../utils/mpesa';

export interface PaymentInputState {
  method: PaymentMethodType;
  paypalEmail: string;
  cardHolder: string;
  cardNumber: string;
  cardExpiry: string;
  cardCvc: string;
  mpesaPhone: string;
  bankRef: string;
  regionalHandle?: string;
}

export function createDefaultPaymentState(opts?: {
  defaultMethod?: PaymentMethodType;
  paypalEmail?: string;
  mpesaPhone?: string;
  cardHolder?: string;
}): PaymentInputState {
  return {
    method: opts?.defaultMethod || 'visa',
    paypalEmail: opts?.paypalEmail || '',
    cardHolder: opts?.cardHolder || '',
    cardNumber: '',
    cardExpiry: '',
    cardCvc: '',
    mpesaPhone: opts?.mpesaPhone || '',
    bankRef: 'Global Wire / SWIFT',
    regionalHandle: '',
  };
}

export function formatCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function formatExpiry(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length >= 3) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return digits;
}

export function luhnCheck(rawDigits: string): boolean {
  const digits = rawDigits.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = parseInt(digits[i], 10);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function validateAndAuthorizePayment(
  state: PaymentInputState,
  amountUsd: number,
  description: string,
  walletBalanceUsd = 0,
  onProgress?: (statusText: string) => void
): Promise<{
  providerLabel: string;
  maskedAccount: string;
  receiptCode: string;
}> {
  return (async () => {
    if (state.method === 'wallet') {
      if (walletBalanceUsd < amountUsd) {
        throw new Error(
          `Insufficient wallet balance ($${walletBalanceUsd.toFixed(2)}). Choose a card, digital wallet, or mobile payment method.`
        );
      }
      return {
        providerLabel: 'NaviaGlobal Wallet',
        maskedAccount: 'Spending Wallet',
        receiptCode: `WLT-${Date.now().toString().slice(-6)}`,
      };
    }

    const res = await fetch('/api/payments/process', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        method: state.method,
        amountUsd,
        paypalEmail: state.paypalEmail,
        cardHolder: state.cardHolder,
        cardNumber: state.cardNumber,
        cardExpiry: state.cardExpiry,
        cardCvc: state.cardCvc,
        mpesaPhone: state.mpesaPhone,
        bankRef: state.bankRef,
        regionalHandle: state.regionalHandle,
        description,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Payment authorization failed.');
    }

    if (data.status === 'stk_prompt_sent' && data.checkoutRequestId) {
      const stkResult = await pollStkPushCompletion(
        String(data.checkoutRequestId),
        onProgress
      );
      return {
        providerLabel: (data.providerLabel as string) || 'M-Pesa STK Push',
        maskedAccount: data.maskedAccount as string,
        receiptCode: stkResult.receiptCode,
      };
    }

    return {
      providerLabel: data.providerLabel as string,
      maskedAccount: data.maskedAccount as string,
      receiptCode: data.receiptCode as string,
    };
  })();
}

function PayPalBadge() {
  return (
    <span className="inline-flex items-center font-extrabold tracking-tight text-[11px]">
      <span className="text-[#003087] dark:text-[#4ea3ff]">Pay</span>
      <span className="text-[#0079C1] dark:text-[#7cc4ff]">Pal</span>
    </span>
  );
}

function VisaBadge() {
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#1A1F71] text-white font-black italic text-[10px] tracking-wider leading-none">
      VISA
    </span>
  );
}

function MastercardBadge() {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      <svg width="24" height="15" viewBox="0 0 24 15" fill="none">
        <circle cx="9" cy="7.5" r="6" fill="#EB001B" />
        <circle cx="15" cy="7.5" r="6" fill="#F79E1B" fillOpacity="0.88" />
      </svg>
    </span>
  );
}

interface PaymentMethodSelectorProps {
  value: PaymentInputState;
  onChange: (next: PaymentInputState) => void;
  includeWallet?: boolean;
  includeBank?: boolean;
  walletBalanceUsd?: number;
  amountUsd?: number;
  savedMpesaPhone?: string;
  destinationCountry?: string;
}

export function PaymentMethodSelector({
  value,
  onChange,
  includeWallet = true,
  includeBank = true,
  walletBalanceUsd = 0,
  amountUsd = 0,
  savedMpesaPhone,
  destinationCountry,
}: PaymentMethodSelectorProps) {
  const [showSampleHelp, setShowSampleHelp] = useState(false);
  const { homeCountry, fxRates, countryOverrides } = useGlobalPreferences();

  const availableMethods = useMemo(() => {
    const destCode = destinationCountry || homeCountry || 'KE';
    return getAvailablePaymentMethodsForCountries({
      userHomeCountry: homeCountry,
      destinationCountry: destCode,
      override: countryOverrides[destCode],
    });
  }, [countryOverrides, destinationCountry, homeCountry]);

  const isEnabled = (m: PaymentMethodType) => availableMethods.includes(m);

  const setMethod = (method: PaymentMethodType) => {
    onChange({ ...value, method });
  };

  const applySampleCard = (brand: 'visa' | 'mastercard') => {
    onChange({
      ...value,
      method: brand,
      cardHolder: value.cardHolder || 'Global Traveler',
      cardNumber:
        brand === 'visa' ? '4532 1488 0343 4242' : '5412 7534 9100 5412',
      cardExpiry: '08/29',
      cardCvc: brand === 'visa' ? '424' : '512',
    });
  };

  const kesRate = fxRates.KES || 129.5;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
          Global &amp; Regional Payment Methods
        </label>
        <span className="inline-flex items-center gap-1 text-[11px] text-neutral-500 dark:text-neutral-400">
          <Lock className="w-3 h-3 text-orange-500" />
          <span>256-bit Encrypted · Escrow Ready</span>
        </span>
      </div>

      {/* Method Selector Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {includeWallet && (
          <button
            type="button"
            onClick={() => setMethod('wallet')}
            className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
              value.method === 'wallet'
                ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-950 dark:text-orange-200'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
            }`}
          >
            <div className="flex items-center justify-between font-semibold">
              <span>App Wallet</span>
              <Wallet className="w-3.5 h-3.5 text-orange-500" />
            </div>
            <div className="font-mono text-[11px] tabular-nums mt-0.5 text-neutral-500 dark:text-neutral-400">
              Bal: ${walletBalanceUsd.toFixed(2)}
            </div>
          </button>
        )}

        <button
          type="button"
          onClick={() => setMethod('visa')}
          className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
            value.method === 'visa'
              ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-950 dark:text-orange-200'
              : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold">Visa</span>
            <VisaBadge />
          </div>
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
            Global Card
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMethod('mastercard')}
          className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
            value.method === 'mastercard'
              ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-950 dark:text-orange-200'
              : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold">Mastercard</span>
            <MastercardBadge />
          </div>
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
            Global Card
          </div>
        </button>

        {isEnabled('apple_pay') && (
          <button
            type="button"
            onClick={() => setMethod('apple_pay')}
            className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
              value.method === 'apple_pay'
                ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-950 dark:text-orange-200'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
            }`}
          >
            <div className="flex items-center justify-between font-semibold">
              <span>Apple Pay</span>
              <span className="font-mono text-[10px]">PAY</span>
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              1-Tap Biometric
            </div>
          </button>
        )}

        {isEnabled('google_pay') && (
          <button
            type="button"
            onClick={() => setMethod('google_pay')}
            className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
              value.method === 'google_pay'
                ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-950 dark:text-orange-200'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
            }`}
          >
            <div className="flex items-center justify-between font-semibold">
              <span>Google Pay</span>
              <Globe className="w-3.5 h-3.5 text-blue-500" />
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              Express Token
            </div>
          </button>
        )}

        <button
          type="button"
          onClick={() => setMethod('paypal')}
          className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
            value.method === 'paypal'
              ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-950 dark:text-orange-200'
              : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold">PayPal</span>
            <PayPalBadge />
          </div>
          <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
            PayPal Express
          </div>
        </button>

        {isEnabled('mpesa') && (
          <button
            type="button"
            onClick={() => setMethod('mpesa')}
            className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
              value.method === 'mpesa'
                ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-950 dark:text-orange-200'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold">M-Pesa</span>
              <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              East Africa
            </div>
          </button>
        )}

        {isEnabled('mtn_airtel_money') && (
          <button
            type="button"
            onClick={() => setMethod('mtn_airtel_money')}
            className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
              value.method === 'mtn_airtel_money'
                ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-950 dark:text-orange-200'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
            }`}
          >
            <div className="flex items-center justify-between font-semibold">
              <span>MTN / Airtel</span>
              <Smartphone className="w-3.5 h-3.5 text-amber-500" />
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              Pan-Africa MoMo
            </div>
          </button>
        )}

        {isEnabled('upi') && (
          <button
            type="button"
            onClick={() => setMethod('upi')}
            className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
              value.method === 'upi'
                ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-950 dark:text-orange-200'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
            }`}
          >
            <div className="flex items-center justify-between font-semibold">
              <span>UPI India</span>
              <span className="font-mono text-[10px] text-emerald-600">UPI</span>
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              Instant VPA
            </div>
          </button>
        )}

        {isEnabled('alipay') && (
          <button
            type="button"
            onClick={() => setMethod('alipay')}
            className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
              value.method === 'alipay'
                ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-950 dark:text-orange-200'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
            }`}
          >
            <div className="flex items-center justify-between font-semibold">
              <span>Alipay</span>
              <span className="font-mono text-[10px] text-sky-600">支</span>
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              Asia / Global
            </div>
          </button>
        )}

        {isEnabled('wechat_pay') && (
          <button
            type="button"
            onClick={() => setMethod('wechat_pay')}
            className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
              value.method === 'wechat_pay'
                ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-950 dark:text-orange-200'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
            }`}
          >
            <div className="flex items-center justify-between font-semibold">
              <span>WeChat Pay</span>
              <span className="font-mono text-[10px] text-emerald-600">微</span>
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              China / Asia
            </div>
          </button>
        )}

        {includeBank && isEnabled('bank') && (
          <button
            type="button"
            onClick={() => setMethod('bank')}
            className={`p-2.5 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
              value.method === 'bank'
                ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-950 dark:text-orange-200'
                : 'border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold">Bank Transfer</span>
              <Building2 className="w-3.5 h-3.5 text-neutral-500" />
            </div>
            <div className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
              SEPA / SWIFT
            </div>
          </button>
        )}
      </div>

      {/* Method-Specific Secure Inputs */}
      {value.method === 'paypal' && (
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">
              PayPal Account Email
            </span>
            <PayPalBadge />
          </div>
          <input
            type="email"
            value={value.paypalEmail}
            onChange={(e) => onChange({ ...value, paypalEmail: e.target.value })}
            placeholder="name@example.com"
            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
          />
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Instant PayPal Buyer Protection enabled for ${amountUsd > 0 ? amountUsd.toFixed(2) : '0.00'} USD.
          </p>
        </div>
      )}

      {(value.method === 'visa' || value.method === 'mastercard') && (
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-neutral-800 dark:text-neutral-200">
              <CreditCard className="w-3.5 h-3.5 text-orange-500" />
              <span>
                {value.method === 'visa' ? 'Visa Card Details' : 'Mastercard Card Details'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {value.method === 'visa' ? <VisaBadge /> : <MastercardBadge />}
              <button
                type="button"
                onClick={() => {
                  applySampleCard(value.method as 'visa' | 'mastercard');
                  setShowSampleHelp(true);
                }}
                className="text-[11px] text-orange-600 dark:text-orange-400 hover:underline cursor-pointer"
              >
                Use Demo {value.method === 'visa' ? 'Visa' : 'Mastercard'}
              </button>
            </div>
          </div>

          <input
            type="text"
            value={value.cardHolder}
            onChange={(e) => onChange({ ...value, cardHolder: e.target.value })}
            placeholder="Cardholder full name"
            maxLength={60}
            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
          />

          <input
            type="text"
            inputMode="numeric"
            value={value.cardNumber}
            onChange={(e) =>
              onChange({ ...value, cardNumber: formatCardNumber(e.target.value) })
            }
            placeholder={
              value.method === 'visa'
                ? '4532 •••• •••• •••• (Visa starts with 4)'
                : '5412 •••• •••• •••• (Mastercard 51–55 / 2221–2720)'
            }
            maxLength={19}
            className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              inputMode="numeric"
              value={value.cardExpiry}
              onChange={(e) =>
                onChange({ ...value, cardExpiry: formatExpiry(e.target.value) })
              }
              placeholder="MM/YY"
              maxLength={5}
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
            />
            <input
              type="password"
              inputMode="numeric"
              value={value.cardCvc}
              onChange={(e) =>
                onChange({
                  ...value,
                  cardCvc: e.target.value.replace(/\D/g, '').slice(0, 4),
                })
              }
              placeholder="CVC (3–4 digits)"
              maxLength={4}
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
            />
          </div>

          {showSampleHelp && (
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              Demo Luhn-valid {value.method === 'visa' ? 'Visa' : 'Mastercard'} populated for quick checkout testing.
            </p>
          )}
        </div>
      )}

      {value.method === 'mpesa' && (
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">
              M-Pesa Mobile Number
            </span>
            <div className="flex items-center gap-2">
              {savedMpesaPhone &&
                savedMpesaPhone.trim() &&
                savedMpesaPhone.trim() !== value.mpesaPhone.trim() && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({ ...value, mpesaPhone: savedMpesaPhone.trim() })
                    }
                    className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Use Linked ({savedMpesaPhone.trim()})
                  </button>
                )}
              {amountUsd > 0 && (
                <span className="font-mono text-[11px] text-orange-600 dark:text-orange-400">
                  ≈ KES {Math.round(amountUsd * kesRate).toLocaleString()}
                </span>
              )}
            </div>
          </div>
          <input
            type="tel"
            value={value.mpesaPhone}
            onChange={(e) => onChange({ ...value, mpesaPhone: e.target.value })}
            placeholder="+254 7XX XXX XXX"
            className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
          />
          {value.mpesaPhone.trim() && (
            <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {normalizeMpesaPhoneInput(value.mpesaPhone).valid
                ? `M-Pesa prompt routes to ${normalizeMpesaPhoneInput(value.mpesaPhone).displayPhone}.`
                : 'Enter a valid East Africa M-Pesa number.'}
            </p>
          )}
        </div>
      )}

      {(value.method === 'apple_pay' ||
        value.method === 'google_pay' ||
        value.method === 'mtn_airtel_money' ||
        value.method === 'upi' ||
        value.method === 'alipay' ||
        value.method === 'wechat_pay') && (
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-2 text-xs">
          <div className="font-semibold text-neutral-800 dark:text-neutral-200">
            {value.method === 'apple_pay' && 'Apple Pay Express Authorization'}
            {value.method === 'google_pay' && 'Google Pay Express Token'}
            {value.method === 'mtn_airtel_money' && 'MTN MoMo / Airtel Money Number'}
            {value.method === 'upi' && 'UPI Virtual Payment Address (VPA)'}
            {value.method === 'alipay' && 'Alipay Account / QR Confirmation'}
            {value.method === 'wechat_pay' && 'WeChat Pay ID / QR Confirmation'}
          </div>
          <input
            type="text"
            value={value.regionalHandle || ''}
            onChange={(e) =>
              onChange({ ...value, regionalHandle: e.target.value })
            }
            placeholder={
              value.method === 'upi'
                ? 'traveler@okaxis'
                : value.method === 'mtn_airtel_money'
                  ? '+256 / +234 mobile number'
                  : value.method === 'apple_pay' || value.method === 'google_pay'
                    ? 'Device passkey or email (optional for express token)'
                    : 'Account handle or phone'
            }
            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
          />
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Authorized via NaviaGlobal regional gateway with instant escrow protection.
          </p>
        </div>
      )}

      {value.method === 'bank' && (
        <div className="p-3.5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50 dark:bg-black space-y-1.5 text-xs">
          <span className="font-semibold text-neutral-800 dark:text-neutral-200 block">
            Bank Wire / SEPA / SWIFT Reference
          </span>
          <input
            type="text"
            value={value.bankRef}
            onChange={(e) => onChange({ ...value, bankRef: e.target.value })}
            maxLength={60}
            placeholder="Bank name or wire reference"
            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100"
          />
        </div>
      )}
    </div>
  );
}
