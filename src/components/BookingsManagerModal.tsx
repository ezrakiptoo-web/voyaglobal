import React, { useState } from 'react';
import {
  X,
  ShieldCheck,
  TicketCheck,
  RotateCcw,
  Star,
  CheckCircle2,
  AlertCircle,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { BookingRecord } from '../types';
import { BookingQrPass } from './BookingQrPass';
import { OfflineBadge } from './OfflineBadge';
import { VoyaVerifiedBadge } from './VoyaVerifiedBadge';
import { TravelerTrustPill } from './TravelerTrustBadgeModal';
import {
  calculateCommunityFundAllocationUsd,
  loadPlatformConfig,
} from '../modules/platformSettings/dynamicRatesConfig';
import { auth } from '../firebase';
import { safeParseResponseJson } from '../utils/safeFetch';

interface BookingsManagerModalProps {
  open: boolean;
  onClose: () => void;
  bookings: BookingRecord[];
  onCancelBooking: (booking: BookingRecord) => Promise<void>;
  onMarkCheckInVerified?: (booking: BookingRecord) => Promise<void>;
  onGuaranteeClaim?: (
    booking: BookingRecord,
    resolution: 'refund' | 'rebook'
  ) => Promise<void>;
  onOpenVerifiedReview: (booking: BookingRecord) => void;
}

export const BookingsManagerModal: React.FC<BookingsManagerModalProps> = ({
  open,
  onClose,
  bookings,
  onCancelBooking,
  onMarkCheckInVerified,
  onGuaranteeClaim,
  onOpenVerifiedReview,
}) => {
  const [filter, setFilter] = useState<'all' | 'confirmed' | 'completed' | 'cancelled'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noShowMenuId, setNoShowMenuId] = useState<string | null>(null);
  const [disputeBookingId, setDisputeBookingId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!open) return null;

  const platformConfig = loadPlatformConfig();

  const filtered = bookings.filter((b) => (filter === 'all' ? true : b.status === filter));

  const handleOpenDispute = async (booking: BookingRecord) => {
    if (!disputeReason.trim()) return;
    setBusyId(booking.id);
    setFeedback(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new Error('Please sign in to submit an escrow dispute case.');
      }
      const res = await fetch('/api/disputes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bookingId: booking.id,
          bookingTitle: booking.itemTitle,
          partnerName: booking.placeName,
          city: booking.city,
          amountUsd: booking.amountUsd,
          reason: disputeReason.trim(),
        }),
      });
      const parsed = await safeParseResponseJson<{ ok?: boolean; dispute?: { id: string } }>(res);
      if (!parsed.ok) throw new Error(parsed.error || 'Could not file dispute case.');
      setDisputeBookingId(null);
      setDisputeReason('');
      setFeedback(
        `Dispute case opened for "${booking.itemTitle}". Escrow payout is frozen for Owner Disputes Center review.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to open dispute.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (booking: BookingRecord) => {
    setBusyId(booking.id);
    setFeedback(null);
    try {
      await onCancelBooking(booking);
      setFeedback(
        `Cancelled ${booking.itemTitle}. $${booking.amountUsd.toFixed(2)} refunded to your wallet & escrow closed.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to cancel booking right now.');
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyCheckIn = async (booking: BookingRecord) => {
    if (!onMarkCheckInVerified) return;
    setBusyId(booking.id);
    setFeedback(null);
    try {
      await onMarkCheckInVerified(booking);
      const netPartner =
        typeof booking.partnerShareUsd === 'number'
          ? booking.partnerShareUsd
          : Math.max(0, Number((booking.amountUsd - booking.commissionUsd).toFixed(2)));
      setFeedback(
        `Service confirmed for ${booking.itemTitle}. Escrow released ($${netPartner.toFixed(2)} to partner) and verified review unlocked.`
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleClaimGuarantee = async (
    booking: BookingRecord,
    resolution: 'refund' | 'rebook'
  ) => {
    if (!onGuaranteeClaim) return;
    setBusyId(booking.id);
    setFeedback(null);
    try {
      await onGuaranteeClaim(booking, resolution);
      setNoShowMenuId(null);
      setFeedback(
        resolution === 'refund'
          ? `Money-Back Guarantee approved: $${booking.amountUsd.toFixed(2)} automatically refunded from escrow to your App Wallet.`
          : `Auto-Rebook Guarantee triggered: replacement Navia Verified partner confirmed in ${booking.city} at $0 extra cost.`
      );
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Unable to process guarantee claim right now.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-hidden rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TicketCheck className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <h2 className="text-lg font-bold text-neutral-950 dark:text-white">
                Bookings, Escrow Passes &amp; Guarantee Claims
              </h2>
              <OfflineBadge compact label="Passes Saved Offline" />
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
              Funds stay in escrow until confirmed or auto-released after {platformConfig.escrowAutoReleaseHours}h without complaint. Navia Verified no-shows qualify for refund or backup rebooking.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-lg border border-neutral-200 dark:border-neutral-800 flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
            aria-label="Close bookings modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2 bg-neutral-50 dark:bg-neutral-900/50">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'confirmed', 'completed', 'cancelled'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1 rounded-md text-xs font-semibold capitalize transition whitespace-nowrap cursor-pointer ${
                  filter === tab
                    ? 'bg-orange-600 text-white'
                    : 'bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="w-3.5 h-3.5" />
            Escrow ({platformConfig.escrowAutoReleaseHours}h Auto-Release) · Money-Back Guarantee
          </span>
        </div>

        {feedback && (
          <div className="mx-5 mt-3 rounded-lg border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 p-8 text-center">
              <AlertCircle className="w-8 h-8 text-neutral-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
                No {filter === 'all' ? '' : filter} bookings yet
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                Book Navia Verified stays, hotels, tours, or airport transfers to receive escrow protection and instant QR check-in passes.
              </p>
            </div>
          ) : (
            filtered.map((booking) => {
              const code =
                booking.bookingCode ||
                `VG-${booking.city.slice(0, 3).toUpperCase()}-${booking.id.slice(-5).toUpperCase()}`;
              const netPartner =
                typeof booking.partnerShareUsd === 'number'
                  ? booking.partnerShareUsd
                  : Math.max(0, Number((booking.amountUsd - booking.commissionUsd).toFixed(2)));
              const policy =
                booking.cancellationPolicy ||
                `Funds held in escrow (${platformConfig.escrowAutoReleaseHours}h auto-release if no issue) · Navia Money-Back & Auto-Rebook Guarantee active.`;
              const escrowState =
                booking.escrowStatus ||
                (booking.status === 'completed'
                  ? 'released'
                  : booking.status === 'cancelled'
                    ? 'refunded'
                    : 'held');
              const communitySplit = calculateCommunityFundAllocationUsd(
                booking.amountUsd,
                platformConfig
              );

              return (
                <div
                  key={booking.id}
                  className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900/50 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono uppercase tracking-wide px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                          {booking.category.replace('_', ' ')}
                        </span>
                        <span
                          className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded ${
                            booking.status === 'confirmed'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : booking.status === 'completed'
                                ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {booking.status}
                        </span>
                        {(booking.voyaVerified !== false) && (
                          <VoyaVerifiedBadge compact partnerName={booking.placeName} />
                        )}
                        {booking.userId && <TravelerTrustPill uid={booking.userId} compact />}
                      </div>
                      <h3 className="text-sm font-bold text-neutral-950 dark:text-white mt-1.5">
                        {booking.itemTitle}
                      </h3>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400">
                        {booking.placeName} · {booking.city}, {booking.country}
                      </p>
                      {booking.guaranteeNote && (
                        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mt-1">
                          {booking.guaranteeNote}
                        </p>
                      )}
                    </div>

                    <div className="text-right font-mono tabular-nums">
                      <p className="text-base font-bold text-neutral-950 dark:text-white">
                        ${booking.amountUsd.toFixed(2)}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                        Total Paid (0% Tourist Fee)
                      </p>
                      <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                        Partner Escrow ${netPartner.toFixed(2)} · App ${booking.commissionUsd.toFixed(2)}
                      </p>
                      <p className="text-[10px] text-emerald-600 dark:text-emerald-400">
                        Community Fund ({communitySplit.ratePct}%): ${communitySplit.amountUsd.toFixed(2)}
                      </p>
                    </div>
                  </div>

                  {/* Escrow & Money-Back Status Bar */}
                  <div
                    className={`rounded-lg border px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                      escrowState === 'held'
                        ? 'border-amber-500/35 bg-amber-50/70 dark:bg-amber-950/25 text-amber-900 dark:text-amber-200'
                        : escrowState === 'released'
                          ? 'border-sky-500/35 bg-sky-50/70 dark:bg-sky-950/25 text-sky-900 dark:text-sky-200'
                          : 'border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-900 dark:text-emerald-200'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {escrowState === 'held'
                          ? `Escrow Held ($${netPartner.toFixed(2)} partner share locked · auto-releases ${platformConfig.escrowAutoReleaseHours}h after check-in unless disputed)`
                          : escrowState === 'released'
                            ? `Escrow Released ($${netPartner.toFixed(2)} paid to partner${
                                booking.escrowReleasedAtMs
                                  ? ` on ${new Date(booking.escrowReleasedAtMs).toLocaleDateString()}`
                                  : ''
                              })`
                            : escrowState === 'rebooked'
                              ? 'Money-Back Guarantee: Replaced via Instant Auto-Rebook'
                              : 'Money-Back Guarantee: 100% Refunded from Escrow'}
                      </span>
                    </span>
                  </div>

                  <BookingQrPass
                    bookingCode={code}
                    itemTitle={booking.itemTitle}
                    placeName={booking.placeName}
                    checkInDate={booking.checkInDate}
                    status={booking.status}
                    cancellationPolicy={policy}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400 font-mono">
                      Receipt ID: {booking.id.slice(0, 14)}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {booking.status === 'confirmed' && onMarkCheckInVerified && (
                        <button
                          type="button"
                          disabled={busyId === booking.id}
                          onClick={() => void handleVerifyCheckIn(booking)}
                          className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-sky-100 dark:hover:bg-sky-900/50 transition cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Confirm Service &amp; Release Escrow</span>
                        </button>
                      )}

                      {booking.status === 'confirmed' && onGuaranteeClaim && (
                        <button
                          type="button"
                          disabled={busyId === booking.id}
                          onClick={() =>
                            setNoShowMenuId((prev) => (prev === booking.id ? null : booking.id))
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-50 dark:bg-amber-950/35 text-amber-800 dark:text-amber-300 px-2.5 py-1.5 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/40 transition cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Partner No-Show?</span>
                        </button>
                      )}

                      {booking.status !== 'cancelled' && (
                        <button
                          type="button"
                          disabled={busyId === booking.id}
                          onClick={() =>
                            setDisputeBookingId((prev) =>
                              prev === booking.id ? null : booking.id
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                        >
                          <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                          <span>Open Dispute</span>
                        </button>
                      )}

                      {booking.status === 'completed' ? (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenVerifiedReview(booking);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-orange-600 hover:bg-orange-500 text-white px-3 py-1.5 text-xs font-bold transition cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5" />
                          <span>Leave Verified Review</span>
                        </button>
                      ) : (
                        booking.status === 'confirmed' && (
                          <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                            Confirm delivery to release escrow &amp; unlock review
                          </span>
                        )
                      )}

                      {booking.status === 'confirmed' && (
                        <button
                          type="button"
                          disabled={busyId === booking.id}
                          onClick={() => void handleCancel(booking)}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{busyId === booking.id ? 'Processing...' : 'Cancel & Refund'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {disputeBookingId === booking.id && (
                    <div className="rounded-lg border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3 space-y-2 text-xs">
                      <div className="font-bold text-rose-900 dark:text-rose-200">
                        File Escrow Dispute Case (Owner Disputes Center)
                      </div>
                      <input
                        type="text"
                        value={disputeReason}
                        onChange={(e) => setDisputeReason(e.target.value)}
                        placeholder="Describe issue (service quality, billing mismatch, safety concern)..."
                        className="w-full px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-700 bg-white dark:bg-neutral-950 text-xs"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busyId === booking.id || !disputeReason.trim()}
                          onClick={() => void handleOpenDispute(booking)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer disabled:opacity-50"
                        >
                          Submit Dispute &amp; Hold Escrow
                        </button>
                        <button
                          type="button"
                          onClick={() => setDisputeBookingId(null)}
                          className="px-2.5 py-1.5 text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {booking.status === 'confirmed' &&
                    noShowMenuId === booking.id &&
                    onGuaranteeClaim && (
                      <div className="rounded-lg border border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-2 text-xs">
                        <div className="font-bold text-amber-950 dark:text-amber-200">
                          Navia Money-Back Guarantee — Partner Didn&rsquo;t Show Up
                        </div>
                        <p className="text-[11px] text-amber-900 dark:text-amber-300 leading-snug">
                          Choose instant automatic wallet refund or automatic rebooking to an available Navia Verified backup in {booking.city}, backed by our funded Protection Reserve (max ${platformConfig.protectionMaxClaimUsd}).
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyId === booking.id}
                            onClick={() => void handleClaimGuarantee(booking, 'refund')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Auto-Refund ${booking.amountUsd.toFixed(2)} Now</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === booking.id}
                            onClick={() => void handleClaimGuarantee(booking, 'rebook')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Auto-Rebook Verified Backup ($0 Extra)</span>
                          </button>
                        </div>
                      </div>
                    )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
