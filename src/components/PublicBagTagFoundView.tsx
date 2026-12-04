import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Luggage,
  MapPin,
  MessageCircle,
  Printer,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import type { PublicBagTagPayload } from '../modules/travelerFeatures/serverTravelerFeaturesStore';
import { safeParseResponseJson } from '../utils/safeFetch';
import {
  BagTagFinderMessageSchema,
  parseValidatedQueryParams,
} from '../utils/securityValidation';

interface PublicBagTagFoundViewProps {
  token: string;
  onExitToMainApp: () => void;
}

const QUICK_LOCATIONS = [
  'Airport Lost & Found Desk',
  'Hotel Front Reception',
  'Transit / Taxi Counter',
];

export function PublicBagTagFoundView({
  token,
  onExitToMainApp,
}: PublicBagTagFoundViewProps) {
  const [tag, setTag] = useState<PublicBagTagPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [finderName, setFinderName] = useState('');
  const [locationHint, setLocationHint] = useState(() => {
    if (typeof window === 'undefined') return '';
    return parseValidatedQueryParams(window.location.search).deskLabel || '';
  });
  const [messageBody, setMessageBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sentNotice, setSentNotice] = useState<string | null>(null);

  // Mobile QR Code Generator state
  const [qrDeskTag, setQrDeskTag] = useState('');
  const [qrSize, setQrSize] = useState<'standard' | 'large'>('standard');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrGenerating, setQrGenerating] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const mobileReportUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://naviaglobal.app';
    const url = new URL(origin);
    url.searchParams.set('bagTag', token.trim());
    if (qrDeskTag.trim()) {
      url.searchParams.set('desk', qrDeskTag.trim().slice(0, 80));
    }
    return url.toString();
  }, [token, qrDeskTag]);

  const loadTag = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch(`/api/bag-tag/${encodeURIComponent(token)}`);
      const parsed = await safeParseResponseJson<{
        tag?: PublicBagTagPayload;
        error?: string;
      }>(resp);
      if (!resp.ok || !parsed.data?.tag) {
        throw new Error(parsed.data?.error || 'Bag tag QR not found.');
      }
      setTag(parsed.data.tag);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load luggage tag details.'
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadTag();
  }, [loadTag]);

  const generateQrCode = useCallback(async () => {
    setQrGenerating(true);
    setQrError(null);
    try {
      const pixelWidth = qrSize === 'large' ? 480 : 320;
      const dataUrl = await QRCode.toDataURL(mobileReportUrl, {
        width: pixelWidth,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#071428',
          light: '#ffffff',
        },
      });
      setQrDataUrl(dataUrl);
    } catch {
      setQrError('Could not render mobile QR code. Copy the direct link below instead.');
    } finally {
      setQrGenerating(false);
    }
  }, [mobileReportUrl, qrSize]);

  useEffect(() => {
    void generateQrCode();
  }, [generateQrCode]);

  const handleSend = async () => {
    const validated = BagTagFinderMessageSchema.safeParse({
      finderName: finderName.trim() || 'Good Samaritan / Staff',
      locationHint: locationHint.trim() || 'Hotel / Airport Lost & Found Desk',
      messageBody,
    });
    if (!messageBody.trim()) {
      setError('Please enter a short message (e.g. which terminal or hotel desk holds the bag).');
      return;
    }
    if (!validated.success) {
      setError(validated.error.issues[0]?.message || 'Please check your message details.');
      return;
    }
    setSending(true);
    setError(null);
    setSentNotice(null);
    try {
      const resp = await fetch(`/api/bag-tag/${encodeURIComponent(token)}/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderAlias: validated.data.finderName,
          locationHint: validated.data.locationHint,
          body: validated.data.messageBody,
        }),
      });
      const parsed = await safeParseResponseJson<{
        tag?: PublicBagTagPayload;
        error?: string;
      }>(resp);
      if (!resp.ok || !parsed.data?.tag) {
        throw new Error(parsed.data?.error || 'Could not deliver message.');
      }
      setTag(parsed.data.tag);
      setMessageBody('');
      setSentNotice('Delivered to the luggage owner via NaviaGlobal private relay.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Send failed.');
    } finally {
      setSending(false);
    }
  };

  const handleCopyMobileUrl = async () => {
    try {
      await navigator.clipboard.writeText(mobileReportUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setQrError('Clipboard permission blocked. Copy the URL from the text field.');
    }
  };

  const handleDownloadQrPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `NaviaBagTag-Report-${token.slice(-6)}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadIntakePdf = () => {
    if (!tag || !qrDataUrl) return;
    const docPdf = new jsPDF({ unit: 'mm', format: 'a6' });
    docPdf.setFillColor(7, 20, 40);
    docPdf.rect(0, 0, 105, 22, 'F');
    docPdf.setTextColor(255, 255, 255);
    docPdf.setFontSize(12);
    docPdf.text('NAVIAGLOBAL · FOUND BAG REPORT QR', 8, 13);

    docPdf.setTextColor(15, 23, 42);
    docPdf.setFontSize(10);
    docPdf.text('Scan with any mobile camera to message owner:', 8, 30);

    docPdf.addImage(qrDataUrl, 'PNG', 26, 35, 53, 53);

    docPdf.setFontSize(9.5);
    docPdf.text(`Bag: ${tag.bagLabel}`, 8, 96);
    docPdf.text(`Owner Alias: ${tag.ownerAlias} (${tag.homeCountry})`, 8, 102);
    if (qrDeskTag.trim()) {
      docPdf.text(`Held At: ${qrDeskTag.trim().slice(0, 50)}`, 8, 108);
    }
    docPdf.setFontSize(8);
    docPdf.setTextColor(71, 85, 105);
    docPdf.text('Zero-PII Private Relay · No personal phone or email exposed', 8, 120);
    docPdf.text(`Tag Ref: ${tag.token}`, 8, 127);

    docPdf.save(`NaviaBagTag-Intake-${token.slice(-6)}.pdf`);
  };

  const handleQuickLocation = (preset: string) => {
    setLocationHint(preset);
    if (!messageBody.trim()) {
      setMessageBody(
        `Hello ${tag?.ownerAlias || 'traveler'}, your luggage (${tag?.bagLabel || 'bag'}) is safe at ${preset}. Message here to coordinate pickup.`
      );
    }
  };

  const statusLabel =
    tag?.status === 'lost_reported'
      ? 'URGENT LOST BAG ALERT'
      : tag?.status === 'reunited'
        ? 'REUNITED WITH OWNER'
        : 'ACTIVE RECOVERY TAG';

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-[#060D1A] text-slate-950 dark:text-slate-100">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0B1D3A]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Luggage className="w-5 h-5 text-orange-600 dark:text-orange-400 shrink-0" />
            <span className="font-display font-bold text-sm sm:text-base text-slate-950 dark:text-white whitespace-nowrap truncate">
              NaviaGlobal Bag Tag
            </span>
          </div>

          <button
            type="button"
            onClick={onExitToMainApp}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#061021] hover:border-orange-500 text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-orange-500"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to App</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-10 text-center space-y-3">
            <QrCode className="w-8 h-8 mx-auto text-orange-500" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Verifying luggage tag QR and loading return instructions...
            </p>
          </div>
        ) : !tag ? (
          <div className="rounded-2xl border-2 border-rose-600 dark:border-rose-400 bg-white dark:bg-[#0B1D3A] p-6 sm:p-8 space-y-4">
            <div className="flex items-start gap-3 text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h1 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                  Bag Tag QR Not Found
                </h1>
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  {error || 'This Navia Bag Tag reference is invalid or has not been registered yet.'}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Ref: {token}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => void loadTag()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Retry Verification</span>
              </button>
              <button
                type="button"
                onClick={onExitToMainApp}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Open NaviaGlobal Home
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-6 items-start">
            {/* LEFT COLUMN: High-Contrast Return Instructions + Bag Summary + Finder Relay */}
            <div className="space-y-6">
              {/* High-Contrast Return Contact Instructions Card (Primary Stress-Safe Anchor) */}
              <section
                aria-labelledby="return-instructions-heading"
                className="rounded-2xl border-2 border-slate-950 dark:border-white bg-[#071428] dark:bg-white text-white dark:text-slate-950 p-5 sm:p-6 space-y-5 shadow-lg"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                    <span className="font-bold text-amber-300 dark:text-amber-700 tracking-wide inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{statusLabel}</span>
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">
                      Ref: {tag.token}
                    </span>
                  </div>

                  <h1
                    id="return-instructions-heading"
                    className="font-display text-xl sm:text-2xl font-bold leading-snug text-balance"
                  >
                    Found This Bag? Follow These 3 Return Steps
                  </h1>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-slate-200 dark:text-slate-700">
                    <span className="font-bold text-white dark:text-slate-950">
                      {tag.bagLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{tag.bagColorOrModel}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Owner: {tag.ownerAlias} ({tag.homeCountry})
                    </span>
                  </div>
                </div>

                {/* Numbered High-Contrast Steps */}
                <ol className="space-y-3 border-t border-white/20 dark:border-slate-300 pt-4">
                  <li className="flex items-start gap-3">
                    <span className="font-mono tabular-nums text-sm font-bold text-amber-300 dark:text-amber-700 shrink-0 pt-0.5">
                      01.
                    </span>
                    <div className="text-sm leading-relaxed">
                      <strong className="font-bold block">
                        Keep the bag at a staffed counter or secure location
                      </strong>
                      <span className="text-xs text-slate-200 dark:text-slate-700">
                        Hand it to the nearest airport lost-and-found desk, hotel front reception, or transit security office if possible.
                      </span>
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="font-mono tabular-nums text-sm font-bold text-amber-300 dark:text-amber-700 shrink-0 pt-0.5">
                      02.
                    </span>
                    <div className="text-sm leading-relaxed">
                      <strong className="font-bold block">
                        Send the exact location below — no sign-in required
                      </strong>
                      <span className="text-xs text-slate-200 dark:text-slate-700">
                        Your message goes directly to {tag.ownerAlias}&apos;s NaviaGlobal app. Personal phone numbers and home addresses remain private.
                      </span>
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="font-mono tabular-nums text-sm font-bold text-amber-300 dark:text-amber-700 shrink-0 pt-0.5">
                      03.
                    </span>
                    <div className="text-sm leading-relaxed">
                      <strong className="font-bold block">
                        Coordinate pickup or hand off the mobile QR code
                      </strong>
                      <span className="text-xs text-slate-200 dark:text-slate-700">
                        Stay on this screen to read the owner&apos;s reply, or let desk staff scan the QR code on the right to continue from their phone.
                      </span>
                    </div>
                  </li>
                </ol>

                {/* Owner's Return & Reward Note */}
                <div className="border-t border-white/20 dark:border-slate-300 pt-4 space-y-1.5">
                  <div className="text-xs font-semibold text-amber-300 dark:text-amber-700">
                    Owner Return Note
                  </div>
                  <p className="text-sm font-medium leading-relaxed text-white dark:text-slate-950">
                    {tag.rewardNote}
                  </p>
                  <div className="flex items-center gap-2 text-xs text-emerald-300 dark:text-emerald-700 pt-1">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>
                      Zero-PII Private Relay · Phone numbers &amp; emails stay hidden for both parties
                    </span>
                  </div>
                </div>
              </section>

              {/* Direct Owner Contact / Finder Message Form */}
              <section
                aria-labelledby="finder-message-heading"
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 sm:p-6 space-y-4"
              >
                <div className="space-y-1">
                  <h2
                    id="finder-message-heading"
                    className="font-display text-lg font-bold text-slate-950 dark:text-white flex items-center gap-2"
                  >
                    <MessageCircle className="w-5 h-5 text-orange-600 dark:text-orange-400 shrink-0" />
                    <span>Message Bag Owner Privately</span>
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Tap a quick location button or type where the bag can be claimed.
                  </p>
                </div>

                {/* Quick-Tap Location Presets for High-Stress Scenarios */}
                <div className="flex flex-wrap gap-2">
                  {QUICK_LOCATIONS.map((preset) => {
                    const active = locationHint === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleQuickLocation(preset)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'border-orange-600 bg-orange-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-slate-800 dark:text-slate-200 hover:border-orange-500'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Your Name or Desk
                    </span>
                    <input
                      type="text"
                      value={finderName}
                      onChange={(e) => setFinderName(e.target.value)}
                      placeholder="e.g. Gate B12 Lost & Found"
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#061021] text-sm text-slate-950 dark:text-white focus:outline-none focus:border-orange-500"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Current Bag Location
                    </span>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-orange-600 dark:text-orange-400 absolute left-3 top-3.5" />
                      <input
                        type="text"
                        value={locationHint}
                        onChange={(e) => setLocationHint(e.target.value)}
                        placeholder="Airport terminal, hotel, or station"
                        className="w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#061021] text-sm text-slate-950 dark:text-white focus:outline-none focus:border-orange-500"
                      />
                    </div>
                  </label>
                </div>

                <label className="space-y-1 block">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Return Instructions for the Owner
                  </span>
                  <textarea
                    rows={3}
                    value={messageBody}
                    onChange={(e) => setMessageBody(e.target.value)}
                    placeholder="Write where the owner can pick up the bag, desk hours, or a claim ticket number..."
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#061021] text-sm text-slate-950 dark:text-white focus:outline-none focus:border-orange-500"
                  />
                </label>

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200 flex items-center gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {sentNotice && (
                  <div
                    role="status"
                    className="rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{sentNotice}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSend()}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span>{sending ? 'Sending Privately...' : 'Message Bag Owner Privately'}</span>
                </button>

                {/* Live Relay Thread */}
                {tag.messages.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                      <span>Private Relay Messages</span>
                      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {tag.messages.length} total
                      </span>
                    </div>
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {tag.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`p-3 rounded-xl text-xs space-y-1 ${
                            m.senderRole === 'owner'
                              ? 'bg-orange-50 dark:bg-orange-950/30 border border-orange-300 dark:border-orange-500/40'
                              : 'bg-slate-50 dark:bg-[#061021] border border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            <span>
                              {m.senderAlias}
                              {m.locationHint ? ` · ${m.locationHint}` : ''}
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {new Date(m.createdAtMs).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                          <p className="text-slate-900 dark:text-slate-100 leading-relaxed">
                            {m.body}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* RIGHT COLUMN: Mobile Report Screen QR Code Generator */}
            <aside
              aria-labelledby="mobile-qr-heading"
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 sm:p-6 space-y-4 lg:sticky lg:top-20"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0D9488] dark:text-teal-300">
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>Mobile Handoff QR Generator</span>
                </div>
                <h2
                  id="mobile-qr-heading"
                  className="font-display text-lg font-bold text-slate-950 dark:text-white"
                >
                  Open Report Screen on Any Phone
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Scan this QR code with a mobile camera to launch this exact Navia Bag Tag report screen on a smartphone or print an intake card for lost-and-found staff.
                </p>
              </div>

              {/* QR Display Frame with Zero-Broken-Image Fallback */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-4 flex flex-col items-center justify-center gap-3">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`Mobile QR code for Navia Bag Tag ${tag.token}`}
                    referrerPolicy="no-referrer"
                    className={`object-contain ${
                      qrSize === 'large' ? 'w-56 h-56' : 'w-44 h-44'
                    }`}
                  />
                ) : (
                  <div className="w-44 h-44 rounded-lg bg-slate-100 flex flex-col items-center justify-center gap-2 text-slate-600 text-xs">
                    <QrCode className="w-10 h-10 text-slate-400" />
                    <span>{qrGenerating ? 'Generating QR...' : 'QR ready'}</span>
                  </div>
                )}
                <div className="text-center space-y-0.5">
                  <div className="text-xs font-bold text-slate-900">
                    {tag.bagLabel}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-600">
                    {tag.token}
                    {qrDeskTag.trim() ? ` · ${qrDeskTag.trim()}` : ''}
                  </div>
                </div>
              </div>

              {qrError && (
                <div className="text-xs text-rose-600 dark:text-rose-300 font-medium">
                  {qrError}
                </div>
              )}

              {/* QR Customization Controls */}
              <div className="space-y-3 pt-1">
                <label className="space-y-1 block">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Optional Desk / Location Tag inside QR
                  </span>
                  <input
                    type="text"
                    value={qrDeskTag}
                    onChange={(e) => setQrDeskTag(e.target.value)}
                    placeholder="e.g. Terminal 2 Desk A (pre-fills on mobile)"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs text-slate-950 dark:text-white focus:outline-none focus:border-[#0D9488]"
                  />
                </label>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    QR Resolution
                  </span>
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#061021] border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setQrSize('standard')}
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                        qrSize === 'standard'
                          ? 'bg-slate-950 dark:bg-[#0D9488] text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Standard
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrSize('large')}
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                        qrSize === 'large'
                          ? 'bg-slate-950 dark:bg-[#0D9488] text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Large Print
                    </button>
                  </div>
                </div>

                {/* Direct URL + Copy Action */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={mobileReportUrl}
                    aria-label="Mobile bag tag report URL"
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs font-mono text-slate-800 dark:text-slate-200 truncate"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyMobileUrl()}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-950 dark:bg-[#0D9488] hover:opacity-90 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    {copiedUrl ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    <span>{copiedUrl ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {/* Download PNG / Printable PDF */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={!qrDataUrl}
                    onClick={handleDownloadQrPng}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-slate-900 dark:hover:border-white text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Save QR PNG</span>
                  </button>
                  <button
                    type="button"
                    disabled={!qrDataUrl}
                    onClick={handleDownloadIntakePdf}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-slate-900 dark:hover:border-white text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>Intake PDF</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
