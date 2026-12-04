import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Lock,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

interface PrivacyDataCenterProps {
  userId: string;
  userEmail: string;
  onDeleteAllLocalData?: () => void;
}

export function PrivacyDataCenter({
  userId,
  userEmail,
  onDeleteAllLocalData,
}: PrivacyDataCenterProps) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmedDelete, setConfirmedDelete] = useState(false);

  const handleExportJson = () => {
    const dump: Record<string, unknown> = {
      exportedAtIso: new Date().toISOString(),
      userId,
      userEmail,
      localPreferences: {},
    };
    const localPrefs: Record<string, string> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('vg_')) {
        localPrefs[k] = localStorage.getItem(k) || '';
      }
    }
    dump.localPreferences = localPrefs;

    const blob = new Blob([JSON.stringify(dump, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `navia-privacy-export-${userId.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback('Downloaded a complete JSON archive of your local preferences & module records.');
  };

  const handleClearLocalData = () => {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('vg_')) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    onDeleteAllLocalData?.();
    setConfirmedDelete(false);
    setFeedback(`Cleared ${keysToRemove.length} local preference, memory, and cache records.`);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="rounded-2xl bg-[#0B1D3A] text-white p-6 border border-teal-500/30 space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-300">
          <Lock className="w-4 h-4" />
          <span>Plain-Language Privacy, Retention &amp; Deletion Center</span>
        </div>
        <h1 className="font-display text-2xl font-bold">Your Data &amp; Privacy Controls</h1>
        <p className="text-xs text-slate-300">
          Transparent disclosure for {userEmail || 'your account'}: nothing tracks quietly in the background without your opt-in consent.
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-400/40 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-900 dark:text-emerald-100 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-2">
          <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
            <span>Location &amp; Live Trip Sharing</span>
          </div>
          <p className="text-slate-600 dark:text-slate-300">
            GPS coordinates are requested only while Live Trip, Compass, or Safety Alerts are open. Live share links always use explicit opt-in timers, let you switch between Exact or Approximate (~1 km), and stop in one tap.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-2">
          <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
            <span>Voice/Video Calls &amp; Concierge Memory</span>
          </div>
          <p className="text-slate-600 dark:text-slate-300">
            In-app calls are never recorded. AI Concierge taste memory is opt-in and editable/deletable item-by-item inside the AI Concierge drawer.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-2">
          <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
            <span>Travel Vault &amp; Document Zero-Access</span>
          </div>
          <p className="text-slate-600 dark:text-slate-300">
            Vault documents are encrypted in transit and at rest, with local offline files encrypted via AES-GCM behind your App PIN, Biometrics, or extra Vault PIN. Navia Global owners and staff cannot view or open your Vault files—only anonymous aggregate totals are measured.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-2">
          <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#0D9488]" />
            <span>Message Center Privacy &amp; Moderation</span>
          </div>
          <p className="text-slate-600 dark:text-slate-300">
            Chats are protected by transport and at-rest encryption. Gemini summaries and replies run only when you tap an AI helper. Owners only see messages you explicitly send to Support or excerpts flagged via Report.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-2">
          <div className="font-bold text-sm text-[#0B1D3A] dark:text-white">
            Family Circle &amp; Child Safeguards
          </div>
          <p className="text-slate-600 dark:text-slate-300">
            Personal wallets remain strictly isolated from Shared Family Wallets. Supervised Child accounts can only message approved family contacts, block open public posting, and keep location controls locked to a Family Head.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
          <div className="font-bold text-sm text-[#0B1D3A] dark:text-white">
            Export or Delete Your Data
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="px-3.5 py-2 rounded-xl bg-[#0D9488] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON Archive</span>
            </button>
            {!confirmedDelete ? (
              <button
                type="button"
                onClick={() => setConfirmedDelete(true)}
                className="px-3.5 py-2 rounded-xl border border-rose-300 text-rose-600 font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Local Module Data</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleClearLocalData}
                className="px-3.5 py-2 rounded-xl bg-rose-600 text-white font-bold cursor-pointer"
              >
                Confirm Permanent Local Wipe
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
