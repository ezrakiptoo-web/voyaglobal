import { useEffect, useState } from 'react';
import { sanitizeSmsHref, sanitizeTelHref } from '../utils/securityValidation';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';

export interface ActiveSafetyCheckInSession {
  id: string;
  reasonLabel: string;
  cityId: string;
  checkInAtMs: number;
  replyWindowSec: number;
  state: 'armed' | 'awaiting_reply' | 'escalated' | 'ok';
  escalatedReceipt?: string;
  escalatedSmsUrl?: string;
  escalatedAtMs?: number;
}

interface SafetyCheckInPromptModalProps {
  session: ActiveSafetyCheckInSession | null;
  trustedContactName: string;
  trustedContactPhone: string;
  activeShareUrl?: string | null;
  onConfirmOkay: () => Promise<void>;
  onSnoozeTenMins: () => void;
  onEscalateNow: (trigger: 'no_reply_timeout' | 'manual_help') => Promise<void>;
  onDismissResolved: () => void;
  onOpenSosModal: () => void;
}

export function SafetyCheckInPromptModal({
  session,
  trustedContactName,
  trustedContactPhone,
  activeShareUrl,
  onConfirmOkay,
  onSnoozeTenMins,
  onEscalateNow,
  onDismissResolved,
  onOpenSosModal,
}: SafetyCheckInPromptModalProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!session) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [session]);

  useEffect(() => {
    if (!session || session.state !== 'awaiting_reply') return;
    const deadlineMs = session.checkInAtMs + session.replyWindowSec * 1000;
    if (nowMs >= deadlineMs) {
      void onEscalateNow('no_reply_timeout');
    }
  }, [session, nowMs, onEscalateNow]);

  if (!session) return null;

  const activeHub =
    GLOBAL_CITIES.find((c) => c.id === session.cityId) || GLOBAL_CITIES[0];

  if (session.state === 'armed') {
    const secsUntilPrompt = Math.max(0, Math.ceil((session.checkInAtMs - nowMs) / 1000));
    const minsLeft = Math.floor(secsUntilPrompt / 60);
    const remSecs = secsUntilPrompt % 60;

    return (
      <div className="fixed bottom-20 md:bottom-5 left-4 z-40 max-w-xs rounded-xl border border-orange-500/40 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md shadow-xl p-3.5 text-xs space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-neutral-950 dark:text-white inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Safety Check-In Armed</span>
          </span>
          <span className="font-mono font-bold text-orange-600 dark:text-orange-400 tabular-nums">
            {minsLeft}:{String(remSecs).padStart(2, '0')}
          </span>
        </div>
        <p className="text-[11px] text-neutral-600 dark:text-neutral-300 leading-snug">
          {session.reasonLabel}. We will ask &ldquo;Are you okay?&rdquo; when timer ends and alert{' '}
          <strong>{trustedContactName || 'your contact'}</strong> if unanswered.
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void onConfirmOkay()}
            className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer"
          >
            Arrived Safely
          </button>
          <button
            type="button"
            onClick={onOpenSosModal}
            className="py-1.5 px-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 font-medium cursor-pointer"
          >
            SOS / Share
          </button>
        </div>
      </div>
    );
  }

  if (session.state === 'ok') {
    return null;
  }

  const replyDeadlineMs = session.checkInAtMs + session.replyWindowSec * 1000;
  const replyRemainingSec = Math.max(0, Math.ceil((replyDeadlineMs - nowMs) / 1000));

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Safety Check-In Alert"
    >
      <div
        className={`w-full max-w-md rounded-2xl border-2 p-6 space-y-4 shadow-2xl ${
          session.state === 'escalated'
            ? 'border-red-600 bg-white dark:bg-neutral-950'
            : 'border-orange-500 bg-white dark:bg-neutral-950'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-white ${
                session.state === 'escalated' ? 'bg-red-600' : 'bg-orange-600'
              }`}
            >
              {session.state === 'escalated' ? (
                <ShieldAlert className="w-6 h-6" />
              ) : (
                <BellRing className="w-6 h-6" />
              )}
            </div>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-orange-600 dark:text-orange-400">
                {session.state === 'escalated'
                  ? 'Trusted Contact Escalated'
                  : 'Late Ride / Route Safety Check-In'}
              </div>
              <h2 className="font-display text-xl font-bold text-neutral-950 dark:text-white">
                {session.state === 'escalated' ? 'Contact Alert Dispatched' : 'Are you okay?'}
              </h2>
            </div>
          </div>
          {session.state === 'escalated' && (
            <button
              type="button"
              onClick={onDismissResolved}
              aria-label="Dismiss escalated check-in notice"
              className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
          {session.state === 'escalated' ? (
            <>
              No response was received within the safety window for{' '}
              <strong>{session.reasonLabel}</strong> ({activeHub.city}). Your escalation status has been broadcast to{' '}
              <strong>{trustedContactName || 'Emergency Contact'}</strong>
              {trustedContactPhone ? ` (${trustedContactPhone})` : ''} and marked urgent on your Live Trip Share feed.
            </>
          ) : (
            <>
              Checking in on <strong>{session.reasonLabel}</strong> in {activeHub.city}. Confirm you are safe before the timer hits zero, or we will automatically alert{' '}
              <strong>{trustedContactName || 'your emergency contact'}</strong>
              {trustedContactPhone ? ` (${trustedContactPhone})` : ''}.
            </>
          )}
        </p>

        {session.state === 'awaiting_reply' && (
          <div className="p-4 rounded-xl bg-orange-50 dark:bg-orange-950/35 border border-orange-500/35 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-orange-900 dark:text-orange-200 font-semibold">
              <Clock className="w-4 h-4 text-orange-600 dark:text-orange-400" />
              <span>Auto-alert countdown</span>
            </div>
            <span className="font-mono text-2xl font-bold text-orange-700 dark:text-orange-300 tabular-nums">
              {replyRemainingSec}s
            </span>
          </div>
        )}

        {session.state === 'escalated' && (
          <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/35 border border-red-500/40 space-y-2 text-xs text-red-900 dark:text-red-200">
            <div className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Dispatch Reference: {session.escalatedReceipt || 'ESC-LOGGED'}</span>
            </div>
            {activeShareUrl && (
              <div className="text-[11px] font-mono break-all opacity-90">
                Live Family Beacon Flagged: {activeShareUrl}
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {session.escalatedSmsUrl && (
                <a
                  href={sanitizeSmsHref(session.escalatedSmsUrl)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Send Pre-Filled SMS Now</span>
                </a>
              )}
              <a
                href={sanitizeTelHref(activeHub.emergency.police)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-neutral-950 text-white font-semibold"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Call Police ({activeHub.emergency.police})</span>
              </a>
            </div>
          </div>
        )}

        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirmOkay();
              } finally {
                setBusy(false);
              }
            }}
            className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{session.state === 'escalated' ? "I'm Safe Now — Clear Alert" : "Yes, I'm Okay"}</span>
          </button>

          {session.state === 'awaiting_reply' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onSnoozeTenMins}
                className="py-2 px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
              >
                Extend 10 Mins
              </button>
              <button
                type="button"
                onClick={() => void onEscalateNow('manual_help')}
                className="py-2 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
              >
                Need Help — Alert Contact
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
