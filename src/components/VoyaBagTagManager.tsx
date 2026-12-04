import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Luggage,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  Send,
  ShieldCheck,
} from 'lucide-react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { auth } from '../firebase';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import type { VoyaBagTagRecord } from '../types';
import { formatCurrencyAmount } from '../utils/localization';
import { safeParseResponseJson } from '../utils/safeFetch';

interface VoyaBagTagManagerProps {
  userName: string;
  homeCountry?: string;
  bagTagPassActive?: boolean;
  onOpenBagTagPass?: () => void;
  onSimulateFinderScan?: (token: string) => void;
}

export function VoyaBagTagManager({
  userName,
  homeCountry = 'Global',
  bagTagPassActive = false,
  onOpenBagTagPass,
  onSimulateFinderScan,
}: VoyaBagTagManagerProps) {
  const { userCurrency, fxRates } = useGlobalPreferences();
  const bagTagPassPriceLabel = formatCurrencyAmount(6, userCurrency, fxRates);
  const [tags, setTags] = useState<VoyaBagTagRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  const [bagLabel, setBagLabel] = useState('');
  const [bagModel, setBagModel] = useState('');
  const [rewardNote, setRewardNote] = useState(
    'If found, please scan & message me here. Safe coffee/return thank-you awaits!'
  );
  const [creating, setCreating] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTags = async () => {
    setLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) return;
      const resp = await fetch('/api/bag-tags', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const parsed = await safeParseResponseJson<{ bagTags?: VoyaBagTagRecord[] }>(resp);
      if (resp.ok && Array.isArray(parsed.data?.bagTags)) {
        setTags(parsed.data.bagTags);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTags();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || tags.length === 0) return;
    let active = true;
    const buildQrs = async () => {
      const next: Record<string, string> = {};
      for (const tag of tags) {
        const scanUrl = `${window.location.origin}/?bagTag=${encodeURIComponent(tag.token)}`;
        try {
          next[tag.id] = await QRCode.toDataURL(scanUrl, {
            width: 320,
            margin: 2,
            color: { dark: '#0a0a0a', light: '#ffffff' },
          });
        } catch {
          // ignore single QR error
        }
      }
      if (active) setQrMap(next);
    };
    void buildQrs();
    return () => {
      active = false;
    };
  }, [tags]);

  const handleCreateTag = async () => {
    if (!bagLabel.trim()) {
      setError('Enter a name for your bag (e.g. "Navy Hard-Shell Suitcase").');
      return;
    }
    setCreating(true);
    setError(null);
    setFeedback(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) throw new Error('Please sign in first.');
      const resp = await fetch('/api/bag-tags', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ownerAlias: userName || 'Navia Traveler',
          homeCountry,
          bagLabel: bagLabel.trim(),
          bagColorOrModel: bagModel.trim() || 'Checked Luggage',
          rewardNote: rewardNote.trim(),
        }),
      });
      const parsed = await safeParseResponseJson<{ tag?: VoyaBagTagRecord; error?: string }>(
        resp
      );
      if (!resp.ok || !parsed.data?.tag) {
        throw new Error(parsed.data?.error || 'Could not generate Bag Tag.');
      }
      setTags((prev) => [parsed.data!.tag!, ...prev]);
      setBagLabel('');
      setBagModel('');
      setFeedback('Navia Bag Tag QR generated! Print PDF card or slip inside your luggage.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create Bag Tag.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (
    tagId: string,
    status: 'active' | 'lost_reported' | 'reunited'
  ) => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    const resp = await fetch(`/api/bag-tags/${encodeURIComponent(tagId)}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    const parsed = await safeParseResponseJson<{ tag?: VoyaBagTagRecord }>(resp);
    if (resp.ok && parsed.data?.tag) {
      setTags((prev) => prev.map((t) => (t.id === tagId ? parsed.data!.tag! : t)));
    }
  };

  const handleOwnerReply = async (tagId: string) => {
    const body = (replyDrafts[tagId] || '').trim();
    if (!body) return;
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    const resp = await fetch(`/api/bag-tags/${encodeURIComponent(tagId)}/reply`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ body }),
    });
    const parsed = await safeParseResponseJson<{ tag?: VoyaBagTagRecord }>(resp);
    if (resp.ok && parsed.data?.tag) {
      setTags((prev) => prev.map((t) => (t.id === tagId ? parsed.data!.tag! : t)));
      setReplyDrafts((prev) => ({ ...prev, [tagId]: '' }));
    }
  };

  const handleDownloadPrintablePdf = async (tag: VoyaBagTagRecord) => {
    const qrUrl = qrMap[tag.id];
    const docPdf = new jsPDF({ unit: 'mm', format: 'a6' });
    docPdf.setFillColor(17, 24, 39);
    docPdf.rect(0, 0, 105, 22, 'F');
    docPdf.setTextColor(255, 255, 255);
    docPdf.setFontSize(13);
    docPdf.text('NAVIAGLOBAL · NAVIA BAG TAG', 10, 13);

    docPdf.setTextColor(20, 20, 20);
    docPdf.setFontSize(11);
    docPdf.text('FOUND THIS LUGGAGE? SCAN TO MESSAGE OWNER', 10, 31);
    docPdf.setFontSize(9);
    docPdf.text('100% Private Relay · No phone number or email shared', 10, 37);

    if (qrUrl) {
      docPdf.addImage(qrUrl, 'PNG', 27.5, 42, 50, 50);
    }

    docPdf.setFontSize(10);
    docPdf.text(`Bag: ${tag.bagLabel}`, 10, 100);
    docPdf.text(`Description: ${tag.bagColorOrModel}`, 10, 106);
    docPdf.text(`Owner Alias: ${tag.ownerAlias} (${tag.homeCountry})`, 10, 112);
    const wrappedNote = docPdf.splitTextToSize(`Note: ${tag.rewardNote}`, 85);
    docPdf.setFontSize(8.5);
    docPdf.text(wrappedNote, 10, 120);
    docPdf.setFontSize(7.5);
    docPdf.setTextColor(110, 110, 110);
    docPdf.text(`Tag Ref: ${tag.token}`, 10, 140);

    docPdf.save(`NaviaBagTag-${tag.bagLabel.replace(/[^a-z0-9]/gi, '_')}.pdf`);
  };

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <Luggage className="w-4 h-4 text-orange-500" />
            <span>Navia Bag Tag · Anonymous Printable Luggage QR</span>
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Generate &amp; print a real scannable QR card for every suitcase or backpack. Finders message you privately without ever seeing your phone number, email, or home address.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Zero-PII Finder Relay</span>
          </span>
          {bagTagPassActive ? (
            <span className="px-2.5 py-1 rounded-lg bg-orange-500/15 border border-orange-500/40 text-[11px] font-bold text-orange-700 dark:text-orange-300 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Smart Pass Active</span>
            </span>
          ) : null}
        </div>
      </div>

      {/* Create New Bag Tag */}
      <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 p-4 space-y-3">
        <div className="text-xs font-bold text-neutral-900 dark:text-white">
          Create Printable Luggage QR Tag
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={bagLabel}
            onChange={(e) => setBagLabel(e.target.value)}
            placeholder="Bag Name (e.g. Rimowa Olive Carry-On)"
            className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs text-neutral-950 dark:text-white"
          />
          <input
            type="text"
            value={bagModel}
            onChange={(e) => setBagModel(e.target.value)}
            placeholder="Color / Distinct Strap or Sticker"
            className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs text-neutral-950 dark:text-white"
          />
        </div>
        <input
          type="text"
          value={rewardNote}
          onChange={(e) => setRewardNote(e.target.value)}
          placeholder="Message shown to finder (e.g. Lost? Message me via relay for reward!)"
          className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs text-neutral-950 dark:text-white"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500">
            {bagTagPassActive ? (
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                Smart Bag Tag Pass active — priority global lost-and-found relay enabled.
              </span>
            ) : (
              <>
                <span>
                  Paid add-on (<strong className="font-mono tabular-nums">{bagTagPassPriceLabel}</strong>): priority lost-and-found relay &amp; unlimited PDF luggage cards.
                </span>
                {onOpenBagTagPass && (
                  <button
                    type="button"
                    onClick={onOpenBagTagPass}
                    className="px-2.5 py-1 rounded-md border border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20 text-orange-700 dark:text-orange-300 font-bold cursor-pointer whitespace-nowrap"
                  >
                    Unlock Smart Pass ({bagTagPassPriceLabel})
                  </button>
                )}
              </>
            )}
          </div>
          <button
            type="button"
            disabled={creating}
            onClick={() => void handleCreateTag()}
            className="px-3.5 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{creating ? 'Generating QR...' : 'Generate QR Bag Tag'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {feedback && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {loading ? (
        <div className="text-xs text-neutral-500 py-3">Loading your luggage tags...</div>
      ) : tags.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-300 dark:border-neutral-800 p-6 text-center text-xs text-neutral-500">
          No bag tags created yet. Create one above to print a scannable QR card for your luggage.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {tags.map((tag) => {
            const scanUrl =
              typeof window !== 'undefined'
                ? `${window.location.origin}/?bagTag=${encodeURIComponent(tag.token)}`
                : `/?bagTag=${tag.token}`;
            return (
              <div
                key={tag.id}
                className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-4 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="w-24 h-24 rounded-lg bg-white p-1.5 border border-neutral-200 shrink-0 flex items-center justify-center">
                    {qrMap[tag.id] ? (
                      <img
                        src={qrMap[tag.id]}
                        alt={`QR for ${tag.bagLabel}`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <QrCode className="w-10 h-10 text-neutral-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-sm text-neutral-950 dark:text-white truncate">
                        {tag.bagLabel}
                      </div>
                      <select
                        value={tag.status}
                        onChange={(e) =>
                          void handleToggleStatus(
                            tag.id,
                            e.target.value as 'active' | 'lost_reported' | 'reunited'
                          )
                        }
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                          tag.status === 'lost_reported'
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
                            : tag.status === 'reunited'
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                              : 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        <option value="active">Active &amp; Protected</option>
                        <option value="lost_reported">Mark as Lost / Delayed</option>
                        <option value="reunited">Reunited Safely</option>
                      </select>
                    </div>
                    <div className="text-xs text-neutral-600 dark:text-neutral-400">
                      {tag.bagColorOrModel} · Alias: <strong>{tag.ownerAlias}</strong>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleDownloadPrintablePdf(tag)}
                        className="px-2.5 py-1 rounded-md bg-neutral-900 dark:bg-white text-white dark:text-black text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Print Tag PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(scanUrl);
                          setCopiedId(tag.id);
                          setTimeout(() => setCopiedId(null), 2000);
                        }}
                        className="px-2.5 py-1 rounded-md border border-neutral-300 dark:border-neutral-700 text-[11px] font-semibold text-neutral-700 dark:text-neutral-200 flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>{copiedId === tag.id ? 'Copied Link' : 'Copy QR Link'}</span>
                      </button>
                      {onSimulateFinderScan && (
                        <button
                          type="button"
                          onClick={() => onSimulateFinderScan(tag.token)}
                          className="px-2.5 py-1 rounded-md bg-orange-500/15 border border-orange-500/30 text-[11px] font-semibold text-orange-700 dark:text-orange-300 cursor-pointer"
                        >
                          Preview Finder View
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Anonymous Relay Messages */}
                <div className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-3 space-y-2">
                  <div className="text-[11px] font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5 text-orange-500" />
                    <span>Anonymous Finder Messages ({tag.messages.length})</span>
                  </div>
                  {tag.messages.length === 0 ? (
                    <div className="text-[11px] text-neutral-500">
                      No scans yet. When anyone scans this luggage QR, their message appears right here privately.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {tag.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`p-2 rounded-lg text-xs ${
                            m.senderRole === 'owner'
                              ? 'bg-orange-500/10 border border-orange-500/25 text-neutral-900 dark:text-orange-100'
                              : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] opacity-75">
                            <span className="font-bold">
                              {m.senderRole === 'owner' ? 'You (Owner)' : m.senderAlias}
                              {m.locationHint ? ` · ${m.locationHint}` : ''}
                            </span>
                            <span>{new Date(m.createdAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                          <div className="mt-0.5">{m.body}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={replyDrafts[tag.id] || ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [tag.id]: e.target.value }))
                      }
                      placeholder="Reply privately via relay (no phone exposed)..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-xs text-neutral-950 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleOwnerReply(tag.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
