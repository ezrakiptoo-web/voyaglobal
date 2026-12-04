import { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Lock,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  BookingCategory,
  ChatQuotePayload,
  FriendPaymentRequestPayload,
  PaymentMethodType,
  PartnerRoleTag,
} from '../../types';

interface QuoteCardBubbleProps {
  quote: ChatQuotePayload;
  isUserPartnerView: boolean;
  walletBalanceUsd: number;
  onAcceptAndPay: (quote: ChatQuotePayload, method: PaymentMethodType) => Promise<void>;
  onRequestChange: (quoteId: string, note: string) => void;
  onReplaceQuote: (oldQuoteId: string, updated: Partial<ChatQuotePayload>) => void;
  onReportProblem: (quote: ChatQuotePayload) => void;
}

export function QuoteCardBubble({
  quote,
  isUserPartnerView,
  walletBalanceUsd,
  onAcceptAndPay,
  onRequestChange,
  onReplaceQuote,
  onReportProblem,
}: QuoteCardBubbleProps) {
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodType>('wallet');
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [changeOpen, setChangeOpen] = useState(false);
  const [changeText, setChangeText] = useState('');
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [newTotalUsd, setNewTotalUsd] = useState(String(quote.totalUsd));
  const [newDateIso, setNewDateIso] = useState(quote.serviceDateIso);

  const isExpired = quote.status === 'pending' && Date.now() > quote.expiresAtMs;
  const effectiveStatus = isExpired ? 'expired' : quote.status;
  const isSettled =
    effectiveStatus === 'accepted_paid' || effectiveStatus === 'completed';

  const statusLabel: Record<string, string> = {
    pending: 'Quote Pending',
    accepted_paid: 'Paid · Confirmed',
    change_requested: 'Changes Requested',
    replaced: 'Replaced by New Quote',
    expired: 'Expired',
    completed: 'Completed',
    refunded: 'Refunded',
  };

  const handlePayClick = async () => {
    setPayError(null);
    setPaying(true);
    try {
      await onAcceptAndPay(quote, selectedMethod);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Unable to process payment.');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="rounded-2xl border border-teal-500/40 bg-white dark:bg-[#061021] text-xs p-4 space-y-3 shadow-sm max-w-md">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#0D9488]">
            Navia Pay-in-Chat Official Quote · {quote.partnerRole}
          </div>
          <div className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white mt-0.5">
            {quote.serviceTitle}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {quote.partnerName} · {quote.city}, {quote.country}
          </div>
        </div>
        <span
          className={`px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap ${
            isSettled
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
              : effectiveStatus === 'replaced' || effectiveStatus === 'expired'
                ? 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                : effectiveStatus === 'change_requested'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
                  : 'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200'
          }`}
        >
          {statusLabel[effectiveStatus] || effectiveStatus}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 dark:bg-[#0B1D3A] p-2.5 text-[11px]">
        <div>
          <span className="text-slate-500 flex items-center gap-1">
            <Calendar className="w-3 h-3" /> Date
          </span>
          <span className="font-semibold">{quote.serviceDateIso}</span>
        </div>
        <div>
          <span className="text-slate-500 flex items-center gap-1">
            <Users className="w-3 h-3" /> Party
          </span>
          <span className="font-semibold">{quote.partySize} Guest(s)</span>
        </div>
        <div>
          <span className="text-slate-500">Total (No Markup)</span>
          <span className="font-mono font-bold text-sm text-[#0D9488] block">
            ${quote.totalUsd.toFixed(2)}
          </span>
        </div>
      </div>

      <div className="space-y-1">
        <div className="font-semibold text-[11px] text-[#0B1D3A] dark:text-slate-200">
          Included in Quote:
        </div>
        <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
          {quote.inclusions.map((inc, idx) => (
            <li key={idx}>{inc}</li>
          ))}
        </ul>
        <div className="text-[11px] text-slate-500 pt-1">
          <strong>Cancellation:</strong> {quote.cancellationPolicy}
        </div>
        {effectiveStatus === 'pending' && (
          <div className="text-[10px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>Valid until {new Date(quote.expiresAtMs).toLocaleString()}</span>
          </div>
        )}
      </div>

      {quote.changeNote && (
        <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300/50 px-2.5 py-1.5 text-[11px] text-amber-900 dark:text-amber-200">
          <strong>Edit Request:</strong> {quote.changeNote}
        </div>
      )}

      {payError && (
        <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-300 px-2.5 py-1.5 text-[11px] text-rose-700 dark:text-rose-200">
          {payError}
        </div>
      )}

      {/* Action Area */}
      {(effectiveStatus === 'pending' || effectiveStatus === 'change_requested') && !isUserPartnerView && (
        <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-[11px]">
              <CreditCard className="w-3.5 h-3.5 text-[#0D9488]" />
              <select
                value={selectedMethod}
                onChange={(e) => setSelectedMethod(e.target.value as PaymentMethodType)}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1D3A] text-[11px]"
              >
                <option value="wallet">Wallet (${walletBalanceUsd.toFixed(2)})</option>
                <option value="mpesa">M-Pesa Express</option>
                <option value="visa">Visa Card</option>
                <option value="mastercard">Mastercard</option>
                <option value="paypal">PayPal</option>
              </select>
            </label>
            <span className="text-[10px] text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Escrow Protected
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={paying}
              onClick={() => void handlePayClick()}
              className="flex-1 py-2 px-3 rounded-xl bg-[#0D9488] hover:bg-[#0f766e] text-white font-bold cursor-pointer disabled:opacity-50"
            >
              {paying ? 'Processing...' : `Accept & Pay $${quote.totalUsd.toFixed(2)}`}
            </button>
            <button
              type="button"
              onClick={() => setChangeOpen((v) => !v)}
              className="py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
            >
              Request Changes
            </button>
          </div>
        </div>
      )}

      {isUserPartnerView &&
        (effectiveStatus === 'pending' || effectiveStatus === 'change_requested') && (
          <div className="pt-1 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setReplaceOpen((v) => !v)}
              className="px-3 py-1.5 rounded-lg bg-[#EA580C] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Send Updated Quote (Replaces This)</span>
            </button>
          </div>
        )}

      {replaceOpen && (
        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B1D3A] space-y-2 border border-slate-200 dark:border-slate-700">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={newTotalUsd}
              onChange={(e) => setNewTotalUsd(e.target.value)}
              placeholder="Updated USD"
              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#061021]"
            />
            <input
              type="date"
              value={newDateIso}
              onChange={(e) => setNewDateIso(e.target.value)}
              className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#061021]"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              onReplaceQuote(quote.id, {
                totalUsd: Math.max(5, Number(newTotalUsd) || quote.totalUsd),
                serviceDateIso: newDateIso || quote.serviceDateIso,
              });
              setReplaceOpen(false);
            }}
            className="w-full py-1.5 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
          >
            Issue Replacement Quote
          </button>
        </div>
      )}

      {changeOpen && (
        <div className="space-y-2 pt-1">
          <input
            type="text"
            value={changeText}
            onChange={(e) => setChangeText(e.target.value)}
            placeholder="e.g. Shift pickup to 7:30 AM or 3 guests..."
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1D3A]"
          />
          <button
            type="button"
            onClick={() => {
              if (!changeText.trim()) return;
              onRequestChange(quote.id, changeText.trim());
              setChangeText('');
              setChangeOpen(false);
            }}
            className="px-3 py-1.5 rounded-lg bg-[#0B1D3A] dark:bg-teal-700 text-white font-bold cursor-pointer"
          >
            Send Change Request
          </button>
        </div>
      )}

      {isSettled && (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
              Code: {quote.bookingCode || quote.transactionCode}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setReceiptOpen((v) => !v)}
                className="inline-flex items-center gap-1 font-semibold text-[#0D9488] cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>{receiptOpen ? 'Hide Receipt' : 'View Receipt'}</span>
              </button>
              <button
                type="button"
                onClick={() => onReportProblem(quote)}
                className="inline-flex items-center gap-1 font-semibold text-rose-600 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Report Problem</span>
              </button>
            </div>
          </div>

          {receiptOpen && (
            <div className="rounded-xl bg-slate-50 dark:bg-[#0B1D3A] p-3 text-[11px] space-y-1 font-mono">
              <div className="font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-[#0D9488]" />
                <span>Official Pay-in-Chat Receipt</span>
              </div>
              <div>Booking Ref: {quote.bookingCode}</div>
              <div>Txn ID: {quote.transactionCode}</div>
              <div>Total Paid: ${quote.totalUsd.toFixed(2)} USD (Escrow Held)</div>
              <div>Provider: {quote.partnerName}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface PaymentRequestBubbleProps {
  request: FriendPaymentRequestPayload;
  onApproveWithPin: (req: FriendPaymentRequestPayload) => Promise<void>;
  onDecline: (reqId: string) => void;
}

export function PaymentRequestBubble({
  request,
  onApproveWithPin,
  onDecline,
}: PaymentRequestBubbleProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="rounded-2xl border border-orange-400/40 bg-white dark:bg-[#061021] p-3.5 text-xs space-y-2.5 max-w-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#EA580C]">
          Friend / Family Split Request
        </span>
        <span className="font-mono font-bold text-sm text-[#0B1D3A] dark:text-white">
          ${request.amountUsd.toFixed(2)}
        </span>
      </div>
      <div className="text-slate-600 dark:text-slate-300">
        <strong>{request.requesterName}</strong> requested{' '}
        <strong>${request.amountUsd.toFixed(2)}</strong> for: {request.reason}
      </div>
      {error && <div className="text-[11px] text-rose-600">{error}</div>}
      {request.status === 'pending' ? (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setError(null);
              setBusy(true);
              try {
                await onApproveWithPin(request);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'PIN approval cancelled.');
              } finally {
                setBusy(false);
              }
            }}
            className="flex-1 py-1.5 rounded-xl bg-[#0D9488] text-white font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <Lock className="w-3 h-3" />
            <span>{busy ? 'Verifying...' : 'Approve w/ PIN'}</span>
          </button>
          <button
            type="button"
            onClick={() => onDecline(request.id)}
            className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
          >
            Decline
          </button>
        </div>
      ) : (
        <div className="text-[11px] font-semibold flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>
            {request.status === 'paid'
              ? `Approved & Paid · ${request.transactionCode || 'NAVIA-P2P'}`
              : 'Declined'}
          </span>
        </div>
      )}
    </div>
  );
}

interface QuoteComposerModalProps {
  open: boolean;
  defaultCityId: string;
  defaultCity: string;
  defaultCountry: string;
  defaultPartnerName: string;
  defaultPartnerRole: PartnerRoleTag;
  defaultExpiryHours: number;
  onClose: () => void;
  onSubmitQuote: (draft: {
    serviceTitle: string;
    category: BookingCategory;
    serviceDateIso: string;
    partySize: number;
    totalUsd: number;
    inclusions: string[];
    cancellationPolicy: string;
    expiryHours: number;
  }) => void;
}

export function QuoteComposerModal({
  open,
  defaultCity,
  defaultCountry,
  defaultPartnerName,
  defaultPartnerRole,
  defaultExpiryHours,
  onClose,
  onSubmitQuote,
}: QuoteComposerModalProps) {
  const [serviceTitle, setServiceTitle] = useState(`Private ${defaultCity} Guided Tour & Transfer`);
  const [category, setCategory] = useState<BookingCategory>('travel_pass');
  const [serviceDateIso, setServiceDateIso] = useState(
    new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  );
  const [partySize, setPartySize] = useState(2);
  const [totalUsd, setTotalUsd] = useState(145);
  const [inclusionsRaw, setInclusionsRaw] = useState(
    'Verified guide & pickup\nEntry permits included\nBottled water & Wi-Fi'
  );
  const [cancellationPolicy, setCancellationPolicy] = useState(
    'Free cancellation up to 24h before pickup; full Navia escrow protection.'
  );
  const [expiryHours, setExpiryHours] = useState(defaultExpiryHours || 48);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="max-w-lg w-full rounded-2xl bg-white dark:bg-[#0B1D3A] border border-teal-500/30 p-5 space-y-4 text-xs shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0D9488]">
              Pay-in-Chat Quote Builder · {defaultPartnerName} ({defaultPartnerRole})
            </div>
            <h3 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
              Send Bookable Quote Card ({defaultCity}, {defaultCountry})
            </h3>
          </div>
          <button type="button" onClick={onClose} className="p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="col-span-2 space-y-1">
            <span className="text-[11px] text-slate-500">Service / Stay / Market Item Title</span>
            <input
              type="text"
              value={serviceTitle}
              onChange={(e) => setServiceTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as BookingCategory)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            >
              <option value="travel_pass">Guided Tour / Safari Pass</option>
              <option value="stay">Hotel / Boutique Stay</option>
              <option value="taxi">Private Driver / Transfer</option>
              <option value="car_hire">Car Hire</option>
              <option value="flight">Flight / Aviation</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Total Price (USD, No Hidden Fee)</span>
            <input
              type="number"
              min={1}
              value={totalUsd}
              onChange={(e) => setTotalUsd(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Service Date</span>
            <input
              type="date"
              value={serviceDateIso}
              onChange={(e) => setServiceDateIso(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-500">Party Size &amp; Expiry (hrs)</span>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                value={partySize}
                onChange={(e) => setPartySize(Number(e.target.value) || 1)}
                className="w-1/2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
              />
              <input
                type="number"
                min={1}
                value={expiryHours}
                onChange={(e) => setExpiryHours(Number(e.target.value) || 24)}
                className="w-1/2 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
              />
            </div>
          </label>
          <label className="col-span-2 space-y-1">
            <span className="text-[11px] text-slate-500">Included Items (one per line)</span>
            <textarea
              rows={3}
              value={inclusionsRaw}
              onChange={(e) => setInclusionsRaw(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            />
          </label>
          <label className="col-span-2 space-y-1">
            <span className="text-[11px] text-slate-500">Cancellation Policy</span>
            <input
              type="text"
              value={cancellationPolicy}
              onChange={(e) => setCancellationPolicy(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSubmitQuote({
                serviceTitle: serviceTitle.trim() || 'Travel Service Quote',
                category,
                serviceDateIso,
                partySize: Math.max(1, partySize),
                totalUsd: Math.max(1, totalUsd),
                inclusions: inclusionsRaw
                  .split('\n')
                  .map((s) => s.trim())
                  .filter(Boolean),
                cancellationPolicy: cancellationPolicy.trim() || 'Standard 24h free cancellation.',
                expiryHours: Math.max(1, expiryHours),
              });
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-[#0D9488] text-white font-bold cursor-pointer"
          >
            Send Quote Card in Chat
          </button>
        </div>
      </div>
    </div>
  );
}
