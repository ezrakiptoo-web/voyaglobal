import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { DisputeCaseRecord } from '../../types';
import { auth } from '../../firebase';
import { safeParseResponseJson } from '../../utils/safeFetch';
import { loadPlatformConfig } from '../platformSettings/dynamicRatesConfig';

interface DisputesCenterPanelProps {
  isAdmin: boolean;
  onAdminResolveBookingEffect?: (dispute: DisputeCaseRecord, action: 'refunded' | 'rebooked') => Promise<void>;
}

export function DisputesCenterPanel({
  isAdmin,
  onAdminResolveBookingEffect,
}: DisputesCenterPanelProps) {
  const [disputes, setDisputes] = useState<DisputeCaseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyTextById, setReplyTextById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const cfg = loadPlatformConfig();

  const loadDisputes = async () => {
    setLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => undefined);
      const res = await fetch('/api/disputes', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        cache: 'no-store',
      });
      const parsed = await safeParseResponseJson<{ disputes?: DisputeCaseRecord[] }>(res);
      if (parsed.ok && Array.isArray(parsed.data?.disputes)) {
        setDisputes(parsed.data.disputes);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDisputes();
  }, []);

  const handleResolve = async (
    dispute: DisputeCaseRecord,
    action: 'refunded' | 'rebooked' | 'rejected' | 'message'
  ) => {
    setBusyId(dispute.id);
    setFeedback(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setFeedback('Verified admin sign-in required.');
        return;
      }
      const note =
        replyTextById[dispute.id]?.trim() ||
        (action === 'refunded'
          ? 'Verified no-show claim — full escrow refund approved.'
          : action === 'rebooked'
            ? 'Partner auto-rebooked with Navia Verified backup.'
            : action === 'rejected'
              ? 'Provider check-in logs verified; dispute closed.'
              : '');

      const res = await fetch(`/api/disputes/${encodeURIComponent(dispute.id)}/resolve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action, note }),
      });
      const parsed = await safeParseResponseJson<{ ok?: boolean; dispute?: DisputeCaseRecord; error?: string }>(res);
      if (parsed.ok && parsed.data?.dispute) {
        setDisputes((prev) =>
          prev.map((d) => (d.id === dispute.id ? parsed.data!.dispute! : d))
        );
        setReplyTextById((prev) => ({ ...prev, [dispute.id]: '' }));
        if ((action === 'refunded' || action === 'rebooked') && onAdminResolveBookingEffect) {
          await onAdminResolveBookingEffect(dispute, action).catch(() => {});
        }
        setFeedback(`Case ${dispute.id} updated (${action}).`);
      } else {
        setFeedback(parsed.error || 'Could not resolve case.');
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 dark:border-teal-500/25 bg-slate-50 dark:bg-[#061021] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#0D9488]" />
          <span>
            <strong>Escrow Rules Active:</strong> Funds hold until traveler check-in confirmation or auto-release after{' '}
            <strong className="font-mono">{cfg.escrowAutoReleaseHours}h</strong>. Claim window:{' '}
            <strong className="font-mono">{cfg.protectionClaimWindowHours}h</strong> (Cap:{' '}
            <strong className="font-mono">${cfg.protectionMaxClaimUsd.toLocaleString()}</strong>).
          </span>
        </div>
        <button
          type="button"
          onClick={() => void loadDisputes()}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] font-semibold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Cases</span>
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/35 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {loading ? (
        <div className="text-xs text-slate-500 py-6 text-center">Loading dispute queue...</div>
      ) : disputes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
          No open no-show or service disputes in the queue.
        </div>
      ) : (
        <div className="space-y-3">
          {disputes.map((d) => (
            <div
              key={d.id}
              className="rounded-xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-4 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#0D9488]">{d.id}</span>
                    <span
                      className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                        d.status === 'open'
                          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          : d.status === 'rejected'
                            ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {d.status}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-[#0B1D3A] dark:text-white mt-1">
                    {d.bookingTitle} — {d.partnerName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Traveler: {d.travelerName} · {d.city} · Claim Amount:{' '}
                    <strong className="font-mono text-[#0B1D3A] dark:text-white">
                      ${d.amountUsd.toFixed(2)}
                    </strong>
                  </div>
                </div>
                <div className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{new Date(d.createdAtMs).toLocaleDateString()}</span>
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 dark:bg-[#061021] p-3 space-y-1.5">
                <div className="font-semibold text-[#0B1D3A] dark:text-white">
                  Reason: {d.reason}
                </div>
                {d.messages.map((m) => (
                  <div key={m.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                    <strong className="uppercase text-[#0D9488]">{m.senderRole}</strong> ({m.senderName}): {m.text}
                  </div>
                ))}
              </div>

              {isAdmin && d.status === 'open' && (
                <div className="space-y-2 pt-1">
                  <input
                    type="text"
                    value={replyTextById[d.id] || ''}
                    onChange={(e) =>
                      setReplyTextById((prev) => ({ ...prev, [d.id]: e.target.value }))
                    }
                    placeholder="Add owner resolution message or audit note..."
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => void handleResolve(d, 'refunded')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Approve Full Refund</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => void handleResolve(d, 'rebooked')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white font-bold cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Rebook Verified Backup</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => void handleResolve(d, 'rejected')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-400/50 text-rose-600 dark:text-rose-400 font-semibold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject Case</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === d.id || !replyTextById[d.id]?.trim()}
                      onClick={() => void handleResolve(d, 'message')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Send Message</span>
                    </button>
                  </div>
                </div>
              )}

              {!isAdmin && d.resolutionNote && (
                <div className="text-[11px] font-medium text-[#0D9488] flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Resolution: {d.resolutionNote}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
