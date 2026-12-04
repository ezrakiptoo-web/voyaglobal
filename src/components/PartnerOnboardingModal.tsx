import { useState } from 'react';
import {
  Banknote,
  BedDouble,
  Building2,
  Camera,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  CreditCard,
  DollarSign,
  Globe2,
  Info,
  MapPin,
  Plane,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  COUNTRY_CONFIGS,
  SUPPORTED_CURRENCIES,
  getCountryConfig,
} from '../config/countryConfig';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import { formatCurrencyAmount } from '../utils/localization';
import { GLOBAL_CITIES } from '../data/globalData';
import type { BusinessCategory, BusinessImageKey, PaymentMethodType } from '../types';

interface PartnerOnboardingModalProps {
  open: boolean;
  onClose: () => void;
  currentUserUid: string;
  currentUserName: string;
  currentUserEmail: string;
  defaultMpesaPhone?: string;
  selectedCityId: string;
  onCompleteListing?: (payload: {
    companyName: string;
    category: BusinessCategory;
    cityId: string;
    tagline: string;
    description: string;
    contactEmail: string;
    contactPhone: string;
    listingPriceUsd: number;
    payoutChannel: 'mpesa' | 'bank' | 'card';
    payoutDetails: string;
  }) => Promise<void>;
}

const CATEGORY_CHOICES: Array<{
  id: BusinessCategory;
  title: string;
  subtitle: string;
  icon: typeof BedDouble;
  commissionPct: number;
}> = [
  {
    id: 'hotel_resort',
    title: 'Property / Boutique Stay',
    subtitle: 'Villas, penthouses, safari camps, boutique stays',
    icon: BedDouble,
    commissionPct: 12,
  },
  {
    id: 'tour_operator',
    title: 'Tour Guide / Safari Operator',
    subtitle: 'Wildlife safaris, city tours, mountain expeditions',
    icon: Compass,
    commissionPct: 14,
  },
  {
    id: 'car_mobility',
    title: 'Chauffeur / Airport Transfer / Fleet',
    subtitle: 'Airport pick-ups, intercity rides, 4x4 safari vehicles',
    icon: Car,
    commissionPct: 10,
  },
  {
    id: 'travel_tech',
    title: 'Travel & Wedding Photographer',
    subtitle: 'Trip portraits, proposals, weddings, drone sessions',
    icon: Camera,
    commissionPct: 18,
  },
  {
    id: 'airline_charter',
    title: 'Aviation & Scenic Heli Charters',
    subtitle: 'Helicopters, private prop charters, scenic balloon flights',
    icon: Plane,
    commissionPct: 10,
  },
];

export function PartnerOnboardingModal({
  open,
  onClose,
  currentUserUid,
  currentUserName,
  currentUserEmail,
  defaultMpesaPhone = '',
  selectedCityId,
  onCompleteListing,
}: PartnerOnboardingModalProps) {
  const { userCurrency, fxRates } = useGlobalPreferences();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [category, setCategory] = useState<BusinessCategory>('hotel_resort');
  const [title, setTitle] = useState('');
  const [cityId, setCityId] = useState(selectedCityId || 'nairobi');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [priceInput, setPriceInput] = useState('120');
  const [capacityInput, setCapacityInput] = useState('4');
  const [contactEmail, setContactEmail] = useState(currentUserEmail || '');
  const [contactPhone, setContactPhone] = useState(defaultMpesaPhone || '+254 7');

  // Payout config
  const [payoutChannel, setPayoutChannel] = useState<'mpesa' | 'bank' | 'card'>('mpesa');
  const [mpesaNumber, setMpesaNumber] = useState(defaultMpesaPhone || '');
  const [bankName, setBankName] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [bankSwift, setBankSwift] = useState('');
  const [cardHolder, setCardHolder] = useState(currentUserName || '');

  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const activeCategoryMeta =
    CATEGORY_CHOICES.find((c) => c.id === category) || CATEGORY_CHOICES[0];
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === cityId) || GLOBAL_CITIES[0];
  const activeCountry = getCountryConfig(activeCity.country);

  const priceNum = Math.max(1, parseFloat(priceInput) || 50);
  const commissionUsd = Number(((priceNum * activeCategoryMeta.commissionPct) / 100).toFixed(2));
  const partnerNetUsd = Number((priceNum - commissionUsd).toFixed(2));

  const handleFinish = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const payoutDetails =
        payoutChannel === 'mpesa'
          ? `M-Pesa: ${mpesaNumber}`
          : payoutChannel === 'bank'
            ? `Bank: ${bankName} · Acc: ${bankAccount} · SWIFT: ${bankSwift}`
            : `Card Payout: ${cardHolder}`;

      if (onCompleteListing) {
        await onCompleteListing({
          companyName: title.trim() || `${currentUserName}'s ${activeCategoryMeta.title}`,
          category,
          cityId,
          tagline: tagline.trim() || `Verified ${activeCategoryMeta.title} in ${activeCity.city}`,
          description:
            description.trim() ||
            `Certified ${activeCategoryMeta.title} serving global travelers in ${activeCity.city}, ${activeCity.country}.`,
          contactEmail: contactEmail.trim(),
          contactPhone: contactPhone.trim(),
          listingPriceUsd: priceNum,
          payoutChannel,
          payoutDetails,
        });
      }
      setSuccess(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to complete partner listing registration.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="List Your Service - Global Partner Onboarding"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-teal-500/30 bg-white dark:bg-[#0B1D3A] shadow-2xl p-6 space-y-5 my-8">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] dark:text-teal-300">
              <Building2 className="w-4 h-4" />
              <span>NaviaGlobal Host &amp; Partner Network</span>
            </div>
            <h3 className="font-display text-lg sm:text-xl font-bold text-[#0B1D3A] dark:text-white">
              List Your Property, Tour, Fleet, or Photo Service
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Progress Indicators */}
        <div className="flex items-center justify-between gap-1 text-xs font-semibold">
          {[
            { num: 1, label: '1. Category' },
            { num: 2, label: '2. Details & Price' },
            { num: 3, label: '3. Payout Method' },
            { num: 4, label: '4. Agreement' },
          ].map((s) => (
            <div
              key={s.num}
              className={`flex-1 text-center pb-2 border-b-2 transition ${
                step >= s.num
                  ? 'border-[#0D9488] text-[#0D9488] dark:text-teal-300 font-bold'
                  : 'border-slate-200 dark:border-slate-800 text-slate-400'
              }`}
            >
              {s.label}
            </div>
          ))}
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* Success View */}
        {success ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-300 flex items-center justify-center mx-auto">
              <Check className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h4 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white">
                Partner Listing Published &amp; Live!
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                Your service ({title || activeCategoryMeta.title}) is now listed in {activeCity.city}. Travelers can book with guaranteed escrow payouts directly to your {payoutChannel.toUpperCase()} account.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
            >
              Done &amp; View Portal
            </button>
          </div>
        ) : (
          <>
            {/* Step 1: Category Selection */}
            {step === 1 && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Select what you want to offer to travelers across 140+ countries:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {CATEGORY_CHOICES.map((choice) => {
                    const Icon = choice.icon;
                    const isSelected = category === choice.id;
                    return (
                      <div
                        key={choice.id}
                        onClick={() => setCategory(choice.id)}
                        className={`p-4 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                          isSelected
                            ? 'border-[#0D9488] bg-teal-50/50 dark:bg-teal-950/30 shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#061021]/60 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <Icon
                            className={`w-5 h-5 ${
                              isSelected ? 'text-[#0D9488]' : 'text-slate-400'
                            }`}
                          />
                          <span className="text-[11px] font-mono font-bold text-[#0D9488]">
                            {100 - choice.commissionPct}% payout
                          </span>
                        </div>
                        <div className="font-bold text-sm text-[#0B1D3A] dark:text-white">
                          {choice.title}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {choice.subtitle}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 2: Details & Pricing */}
            {step === 2 && (
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">
                    Listing Title / Property Name
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Serengeti Sunset Eco Villa or Mara Safari 4x4 Tour"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#061021] text-[#0B1D3A] dark:text-white text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">
                      Operating Destination City
                    </label>
                    <select
                      value={cityId}
                      onChange={(e) => setCityId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#061021] text-[#0B1D3A] dark:text-white"
                    >
                      {GLOBAL_CITIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.city}, {c.country}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">
                      Guest Capacity
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={capacityInput}
                      onChange={(e) => setCapacityInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#061021] text-[#0B1D3A] dark:text-white font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">
                      Base Price (USD per booking / day / night)
                    </label>
                    <input
                      type="number"
                      min="5"
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#061021] text-[#0B1D3A] dark:text-white font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-500 dark:text-slate-400 mb-1">
                      Partner Net Earnings ({100 - activeCategoryMeta.commissionPct}%)
                    </label>
                    <div className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-600 font-mono font-bold text-emerald-700 dark:text-emerald-300">
                      ≈ ${partnerNetUsd.toFixed(2)} USD ({formatCurrencyAmount(partnerNetUsd, userCurrency, fxRates)})
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">
                    Tagline / One-Line Highlight
                  </label>
                  <input
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="e.g. 5-star private safari with professional photographer included"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#061021] text-[#0B1D3A] dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-500 dark:text-slate-400 mb-1">
                    Full Description &amp; What Is Included
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Explain highlights, pick-up points, cancellation window, and inclusions..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#061021] text-[#0B1D3A] dark:text-white"
                  />
                </div>
              </div>
            )}

            {/* Step 3: Verified Payout Configuration */}
            {step === 3 && (
              <div className="space-y-4 text-xs">
                <p className="text-slate-600 dark:text-slate-300">
                  Select how you want to receive earnings from bookings in {activeCity.country}:
                </p>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPayoutChannel('mpesa')}
                    className={`p-3 rounded-xl border text-center font-semibold cursor-pointer ${
                      payoutChannel === 'mpesa'
                        ? 'border-[#0D9488] bg-teal-50 dark:bg-teal-950/40 text-[#0D9488] dark:text-teal-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Smartphone className="w-4 h-4 mx-auto mb-1" />
                    <span>M-Pesa Express</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayoutChannel('bank')}
                    className={`p-3 rounded-xl border text-center font-semibold cursor-pointer ${
                      payoutChannel === 'bank'
                        ? 'border-[#0D9488] bg-teal-50 dark:bg-teal-950/40 text-[#0D9488] dark:text-teal-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Banknote className="w-4 h-4 mx-auto mb-1" />
                    <span>Bank Wire / IBAN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayoutChannel('card')}
                    className={`p-3 rounded-xl border text-center font-semibold cursor-pointer ${
                      payoutChannel === 'card'
                        ? 'border-[#0D9488] bg-teal-50 dark:bg-teal-950/40 text-[#0D9488] dark:text-teal-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <CreditCard className="w-4 h-4 mx-auto mb-1" />
                    <span>Debit Card / PayPal</span>
                  </button>
                </div>

                {payoutChannel === 'mpesa' && (
                  <div className="p-3.5 rounded-xl border border-teal-200 dark:border-teal-500/25 bg-slate-50 dark:bg-[#061021] space-y-2">
                    <label className="block text-slate-500 dark:text-slate-400">
                      Registered M-Pesa Phone Number
                    </label>
                    <input
                      type="tel"
                      value={mpesaNumber}
                      onChange={(e) => setMpesaNumber(e.target.value)}
                      placeholder="+254 712 345 678"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white font-mono"
                    />
                    <p className="text-[11px] text-slate-500">
                      Instant mobile settlement to Safaricom Kenya or Vodacom Tanzania numbers upon booking completion.
                    </p>
                  </div>
                )}

                {payoutChannel === 'bank' && (
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] space-y-2.5">
                    <div>
                      <label className="block text-slate-500 dark:text-slate-400 mb-1">
                        Bank Name
                      </label>
                      <input
                        type="text"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="e.g. Standard Chartered / Equity Bank"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">
                          Account # / IBAN
                        </label>
                        <input
                          type="text"
                          value={bankAccount}
                          onChange={(e) => setBankAccount(e.target.value)}
                          placeholder="Account or IBAN"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-500 dark:text-slate-400 mb-1">
                          SWIFT / BIC Code
                        </label>
                        <input
                          type="text"
                          value={bankSwift}
                          onChange={(e) => setBankSwift(e.target.value)}
                          placeholder="SWIFT code"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {payoutChannel === 'card' && (
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] space-y-2">
                    <label className="block text-slate-500 dark:text-slate-400">
                      Account Holder / PayPal Email
                    </label>
                    <input
                      type="text"
                      value={cardHolder}
                      onChange={(e) => setCardHolder(e.target.value)}
                      placeholder="Name or paypal@example.com"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] text-[#0B1D3A] dark:text-white"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Step 4: Verification & Agreement */}
            {step === 4 && (
              <div className="space-y-4 text-xs">
                <div className="p-4 rounded-xl border border-teal-200 dark:border-teal-500/25 bg-teal-50/50 dark:bg-teal-950/20 space-y-2">
                  <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
                    <span>Listing Summary &amp; Escrow Guarantee</span>
                  </div>
                  <div className="space-y-1 text-slate-600 dark:text-slate-300">
                    <div>
                      <strong>Listing: </strong>
                      {title || 'Untitled'} ({activeCategoryMeta.title})
                    </div>
                    <div>
                      <strong>Location: </strong>
                      {activeCity.city}, {activeCity.country}
                    </div>
                    <div>
                      <strong>Guest Price: </strong>
                      ${priceNum.toFixed(2)} USD ({formatCurrencyAmount(priceNum, userCurrency, fxRates)})
                    </div>
                    <div>
                      <strong>Your Net Payout: </strong>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                        ${partnerNetUsd.toFixed(2)} USD ({formatCurrencyAmount(partnerNetUsd, userCurrency, fxRates)})
                      </span>{' '}
                      via {payoutChannel.toUpperCase()}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] space-y-1.5 text-slate-600 dark:text-slate-300">
                  <div className="font-bold text-[#0B1D3A] dark:text-white">Partner Terms:</div>
                  <p>• You agree to honor verified traveler reservations and maintain standard safety hygiene.</p>
                  <p>• 100% of guest payments are held in escrow and released to your payout method within 24 hours of guest arrival.</p>
                  <p>• Platform commission ({activeCategoryMeta.commissionPct}%) covers payment processing, 24/7 incident rescue, and multi-currency exchange.</p>
                </div>
              </div>
            )}

            {/* Footer Navigation Buttons */}
            <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => (s - 1) as typeof step)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Back
                </button>
              ) : (
                <div />
              )}

              {step < 4 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => (s + 1) as typeof step)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold cursor-pointer"
                >
                  <span>Continue</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleFinish()}
                  className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{submitting ? 'Publishing...' : 'Publish Listing'}</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
