import { useEffect, useMemo, useState } from 'react';
import {
  BadgePercent,
  CheckCircle2,
  MapPin,
  Plane,
  Receipt,
  Scale,
} from 'lucide-react';
import { CITY_TAX_FREE_GUIDES } from '../data/fieldToolkitData';
import { GLOBAL_CITIES } from '../data/globalData';

interface TaxFreeBargainPanelProps {
  selectedCityId: string;
}

const REFERENCE_USD_PER_UNIT: Record<string, number> = {
  USD: 1,
  KES: 1 / 129,
  GBP: 1 / 0.79,
  JPY: 1 / 154,
  EUR: 1 / 0.92,
  AED: 1 / 3.67,
  ZAR: 1 / 18.1,
  IDR: 1 / 15850,
};

export function TaxFreeBargainPanel({
  selectedCityId,
}: TaxFreeBargainPanelProps) {
  const city =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];
  const guide =
    CITY_TAX_FREE_GUIDES[city.id] || CITY_TAX_FREE_GUIDES['nairobi'];

  // Live VAT Refund Estimator
  const [spendLocalInput, setSpendLocalInput] = useState(() =>
    String(Math.max(100, Math.round(guide.minSpendLocal * 1.5 || 200)))
  );
  const [selectedItemIdx, setSelectedItemIdx] = useState(0);
  const [vendorQuoteInput, setVendorQuoteInput] = useState('');

  // Reset defaults cleanly when city changes
  useEffect(() => {
    setSpendLocalInput(
      String(Math.max(100, Math.round(guide.minSpendLocal * 1.5 || 200)))
    );
    setSelectedItemIdx(0);
    setVendorQuoteInput('');
  }, [city.id, guide.minSpendLocal]);

  const activeItem =
    guide.bargainItems[selectedItemIdx] || guide.bargainItems[0];

  const parsedSpend = Math.max(0, Number(spendLocalInput) || 0);
  const meetsMinThreshold = parsedSpend >= guide.minSpendLocal;
  const estRefundLocal = meetsMinThreshold
    ? Number(((parsedSpend * guide.effectiveRefundPct) / 100).toFixed(2))
    : 0;
  const fxFactor = REFERENCE_USD_PER_UNIT[guide.currency] || 1;
  const estRefundUsd = Number((estRefundLocal * fxFactor).toFixed(2));

  const effectiveQuoteLocal = useMemo(() => {
    const num = Number(vendorQuoteInput);
    if (Number.isFinite(num) && num > 0) return num;
    return activeItem ? activeItem.openingAskLocal : 0;
  }, [vendorQuoteInput, activeItem]);

  const bargainVerdict = useMemo(() => {
    if (!activeItem) return null;
    if (effectiveQuoteLocal <= activeItem.fairMaxLocal) {
      return {
        label: 'Fair Market Price',
        tone: 'text-emerald-700 dark:text-emerald-400',
        advice: `Within fair market range (${activeItem.fairMinLocal.toLocaleString()}–${activeItem.fairMaxLocal.toLocaleString()} ${activeItem.currency}). Safe to purchase.`,
      };
    }
    if (effectiveQuoteLocal <= activeItem.walkAwayMaxLocal) {
      return {
        label: 'Mild Tourist Markup',
        tone: 'text-amber-700 dark:text-amber-400',
        advice: `Counter calmly around ${Math.round(
          (activeItem.fairMinLocal + activeItem.fairMaxLocal) / 2
        ).toLocaleString()} ${activeItem.currency}.`,
      };
    }
    return {
      label: 'High Markup — Counter Strongly',
      tone: 'text-red-600 dark:text-red-400',
      advice: `Above walk-away ceiling (${activeItem.walkAwayMaxLocal.toLocaleString()} ${activeItem.currency}). Offer ${activeItem.fairMinLocal.toLocaleString()} ${activeItem.currency} and walk away if inflexible.`,
    };
  }, [activeItem, effectiveQuoteLocal]);

  return (
    <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <BadgePercent className="w-5 h-5 text-orange-600 dark:text-orange-400" />
            <span>Tax-Free Shopping &amp; Bargain Helper · {city.city}</span>
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
            {guide.taxName} · Airport claim locations &amp; fair local market ranges
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-neutral-700 dark:text-orange-300">
          VAT {guide.standardVatPct}% · Est. Refund {guide.effectiveRefundPct}% · Min{' '}
          {guide.minSpendLocal.toLocaleString()} {guide.currency}
        </div>
      </div>

      {/* VAT Guide + Live Refund Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60 space-y-4">
          <div className="space-y-2 text-xs">
            <div className="font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-orange-500" />
              <span>Step-by-Step VAT Claim Checklist</span>
            </div>
            <ol className="space-y-1.5 text-neutral-700 dark:text-neutral-300">
              {guide.steps.map((step, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-mono font-bold text-orange-600 dark:text-orange-400 shrink-0">
                    0{i + 1}.
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-neutral-200/70 dark:border-neutral-800 text-xs">
            <div>
              <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                Eligible Purchases
              </div>
              <p className="text-neutral-600 dark:text-neutral-400 mt-0.5 leading-relaxed">
                {guide.eligibleGoods}
              </p>
            </div>
            <div>
              <div className="font-semibold text-neutral-800 dark:text-neutral-200">
                Not Eligible
              </div>
              <p className="text-neutral-600 dark:text-neutral-400 mt-0.5 leading-relaxed">
                {guide.nonEligibleGoods}
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-neutral-200/70 dark:border-neutral-800 space-y-2">
            <div className="text-xs font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
              <Plane className="w-3.5 h-3.5 text-orange-500" />
              <span>Airport Customs &amp; Claim Counters</span>
            </div>
            {guide.airportClaimLocations.map((loc) => (
              <div
                key={`${loc.airportCode}_${loc.counterName}`}
                className="p-2.5 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <div className="font-semibold text-neutral-950 dark:text-white">
                    {loc.airportCode} · {loc.counterName}
                  </div>
                  <div className="text-neutral-500 dark:text-neutral-400 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>{loc.terminalLocation}</span>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-neutral-600 dark:text-neutral-300 shrink-0">
                  {loc.hours}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Refund Estimator & Market Bargain Checker */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60 space-y-3">
            <div className="text-xs font-semibold text-neutral-950 dark:text-white">
              VAT Refund Estimator ({guide.currency})
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                value={spendLocalInput}
                onChange={(e) => setSpendLocalInput(e.target.value)}
                aria-label="Purchase amount in local currency"
                className="flex-1 px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
              />
              <span className="text-xs font-mono font-semibold text-neutral-600 dark:text-neutral-300">
                {guide.currency}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-neutral-500 dark:text-neutral-400">
                Estimated Net Refund:
              </span>
              <span className="font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {estRefundLocal.toLocaleString()} {guide.currency} (~${estRefundUsd.toFixed(2)} USD)
              </span>
            </div>
            {!meetsMinThreshold && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                Below {guide.minSpendLocal.toLocaleString()} {guide.currency} single-receipt minimum threshold.
              </p>
            )}
          </div>

          <div className="p-4 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-neutral-50/70 dark:bg-black/60 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-neutral-950 dark:text-white flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-orange-500" />
                <span>Fair Market Bargain Checker</span>
              </div>
              <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                {activeItem?.marketName}
              </span>
            </div>
            <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-relaxed">
              {guide.bargainCultureSummary}
            </p>

            <div className="space-y-2 text-xs">
              <select
                value={selectedItemIdx}
                onChange={(e) => {
                  setSelectedItemIdx(Number(e.target.value));
                  setVendorQuoteInput('');
                }}
                aria-label="Select local market item"
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
              >
                {guide.bargainItems.map((item, idx) => (
                  <option key={item.id} value={idx}>
                    {item.itemName} (Fair: {item.fairMinLocal.toLocaleString()}–
                    {item.fairMaxLocal.toLocaleString()} {item.currency})
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={vendorQuoteInput}
                  onChange={(e) => setVendorQuoteInput(e.target.value)}
                  placeholder={`Vendor asking price (${activeItem?.openingAskLocal.toLocaleString()} ${activeItem?.currency})`}
                  className="flex-1 px-3 py-2 font-mono tabular-nums rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white"
                />
                <span className="text-xs font-mono text-neutral-500">
                  {activeItem?.currency}
                </span>
              </div>
            </div>

            {bargainVerdict && activeItem && (
              <div className="p-3 rounded-lg bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-1 text-xs">
                <div className={`font-semibold flex items-center gap-1.5 ${bargainVerdict.tone}`}>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{bargainVerdict.label}</span>
                </div>
                <p className="text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {bargainVerdict.advice}
                </p>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Local tip: {activeItem.tip}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
