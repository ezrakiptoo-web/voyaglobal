import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Receipt,
  Search,
  Smartphone,
  XCircle,
} from 'lucide-react';
import type { PlaceTransactionRecord } from '../types';
import type { MpesaToolkitPayReceipt } from './MpesaToolkitPay';

const KES_RATE = 129.5;

interface MpesaRecentPaymentsListProps {
  transactions: PlaceTransactionRecord[];
  latestReceipt?: MpesaToolkitPayReceipt | null;
}

type DerivedPaymentStatus = 'completed' | 'processing' | 'failed';

interface NormalizedToolkitPayment {
  id: string;
  recipientLabel: string;
  channelLabel: string;
  status: DerivedPaymentStatus;
  amountUsd: number;
  amountKes: number;
  reference: string;
  fundingLabel: string;
  createdAtMs: number;
}

function parsePaymentRecord(
  tx: PlaceTransactionRecord,
  latestReceipt?: MpesaToolkitPayReceipt | null
): NormalizedToolkitPayment {
  const rawTitle = String(tx.merchantOrPlace || '').trim();
  const separatorIdx = rawTitle.indexOf(' · ');
  const channelLabel =
    separatorIdx > 0 ? rawTitle.slice(0, separatorIdx).trim() : 'Safaricom M-Pesa';
  const recipientLabel =
    separatorIdx > 0 ? rawTitle.slice(separatorIdx + 3).trim() : rawTitle || 'M-Pesa Recipient';

  const notesText = String(tx.notes || '');
  let status: DerivedPaymentStatus = 'completed';
  if (
    latestReceipt &&
    latestReceipt.receiptCode === tx.reference &&
    latestReceipt.status === 'processing'
  ) {
    status = 'processing';
  } else if (/\b(failed|declined|cancelled|error)\b/i.test(notesText)) {
    status = 'failed';
  } else if (/\b(processing|pending|queued)\b/i.test(notesText)) {
    status = 'processing';
  }

  const kesMatch = notesText.match(/KES\s+([\d,]+)/i);
  const parsedKes = kesMatch ? Number(kesMatch[1].replace(/,/g, '')) : NaN;
  const amountKes =
    Number.isFinite(parsedKes) && parsedKes > 0
      ? Math.round(parsedKes)
      : Math.round(tx.amountUsd * KES_RATE);

  const fundingLabel = /money saved/i.test(notesText)
    ? 'Money Saved'
    : /spending wallet/i.test(notesText)
    ? 'Spending Wallet'
    : 'M-Pesa Toolkit';

  return {
    id: tx.id,
    recipientLabel,
    channelLabel,
    status,
    amountUsd: tx.amountUsd,
    amountKes,
    reference: tx.reference,
    fundingLabel,
    createdAtMs: tx.createdAtMs,
  };
}

export function MpesaRecentPaymentsList({
  transactions,
  latestReceipt,
}: MpesaRecentPaymentsListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DerivedPaymentStatus>('all');

  const recentTenPayments = useMemo(() => {
    return [...transactions]
      .filter(
        (tx) =>
          tx.city === 'Safaricom M-Pesa' ||
          /m-pesa|paybill|till|pochi|airtime|sim toolkit/i.test(
            `${tx.merchantOrPlace} ${tx.notes}`
          )
      )
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, 10)
      .map((tx) => parsePaymentRecord(tx, latestReceipt));
  }, [transactions, latestReceipt]);

  const visiblePayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recentTenPayments.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.recipientLabel.toLowerCase().includes(q) ||
        item.channelLabel.toLowerCase().includes(q) ||
        item.reference.toLowerCase().includes(q)
      );
    });
  }, [recentTenPayments, searchQuery, statusFilter]);

  return (
    <section
      aria-label="Recent M-Pesa Toolkit Payments"
      className="p-5 rounded-2xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Receipt className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <h2 className="font-display text-sm font-bold text-neutral-950 dark:text-white truncate">
            Recent M-Pesa Toolkit Payments
          </h2>
        </div>
        <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400 shrink-0">
          {recentTenPayments.length} / 10 latest
        </span>
      </div>

      {/* Filter & Search Bar */}
      {recentTenPayments.length > 0 && (
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter recipient, PayBill, Till, or Ref..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-xs text-neutral-950 dark:text-white placeholder:text-neutral-400"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-black border border-neutral-200 dark:border-neutral-800">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'completed', label: 'Completed' },
                { id: 'processing', label: 'Processing' },
                { id: 'failed', label: 'Failed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`flex-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white dark:bg-neutral-900 text-neutral-950 dark:text-white shadow-2xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Scrollable 10 Most Recent M-Pesa Toolkit Payments */}
      {recentTenPayments.length === 0 ? (
        <div className="py-8 text-center space-y-2 border-t border-neutral-100 dark:border-neutral-800">
          <Smartphone className="w-7 h-7 text-neutral-400 mx-auto" />
          <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-xs mx-auto">
            Your 10 most recent Send Money, PayBill, Buy Goods Till, Pochi, and Airtime toolkit payments will appear here.
          </p>
        </div>
      ) : visiblePayments.length === 0 ? (
        <div className="py-6 text-center space-y-2 border-t border-neutral-100 dark:border-neutral-800">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            No M-Pesa toolkit payments match your current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
            }}
            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
          >
            Reset filter
          </button>
        </div>
      ) : (
        <div
          className="max-h-[420px] overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800 border-t border-neutral-200 dark:border-neutral-800 pr-1"
          role="list"
          aria-label="10 most recent M-Pesa toolkit payments"
        >
          {visiblePayments.map((payment) => (
            <div
              key={payment.id}
              role="listitem"
              className="py-3 first:pt-2.5 last:pb-1 flex items-start justify-between gap-3 hover:bg-neutral-50/80 dark:hover:bg-neutral-900/40 px-1.5 rounded-lg transition-colors"
            >
              <div className="min-w-0 space-y-1">
                <div className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                  {payment.recipientLabel}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                  {payment.status === 'completed' && (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      <span>Completed</span>
                    </span>
                  )}
                  {payment.status === 'processing' && (
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                      <Clock className="w-3 h-3 shrink-0" />
                      <span>Processing</span>
                    </span>
                  )}
                  {payment.status === 'failed' && (
                    <span className="inline-flex items-center gap-1 font-semibold text-red-700 dark:text-red-400">
                      <XCircle className="w-3 h-3 shrink-0" />
                      <span>Failed</span>
                    </span>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{payment.channelLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{payment.fundingLabel}</span>
                </div>

                <div className="flex items-center gap-2 text-[10px] font-mono text-neutral-500 dark:text-neutral-400">
                  <span>Ref: {payment.reference}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {new Date(payment.createdAtMs).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>

              <div className="text-right shrink-0 font-mono tabular-nums">
                <div className="text-xs font-bold text-neutral-950 dark:text-white">
                  -KES {payment.amountKes.toLocaleString()}
                </div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  -${payment.amountUsd.toFixed(2)} USD
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
