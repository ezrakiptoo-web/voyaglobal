import { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  FileArchive,
  FileCheck2,
  FileText,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import { auth } from '../firebase';
import { GLOBAL_CITIES } from '../data/globalData';
import { useGlobalPreferences } from '../context/GlobalPreferencesContext';
import { formatCurrencyAmount } from '../utils/localization';
import type {
  BookingRecord,
  ClaimIncidentType,
  InsuranceClaimRecord,
  PlaceTransactionRecord,
} from '../types';
import { safeParseResponseJson } from '../utils/safeFetch';

interface InsuranceClaimHelperProps {
  selectedCityId: string;
  travelerName: string;
  bookings: BookingRecord[];
  transactions: PlaceTransactionRecord[];
}

const INCIDENT_LABELS: Array<{ id: ClaimIncidentType; label: string }> = [
  { id: 'baggage_lost_delayed', label: 'Lost / Delayed Luggage' },
  { id: 'flight_delay_cancellation', label: 'Flight Delay / Cancellation' },
  { id: 'medical_emergency', label: 'Emergency Medical / Clinic' },
  { id: 'theft_loss', label: 'Stolen / Lost Electronics or Valuables' },
  { id: 'trip_interruption', label: 'Tour / Hotel Disruption' },
  { id: 'rental_damage', label: 'Car Rental Excess / Damage' },
];

export function InsuranceClaimHelper({
  selectedCityId,
  travelerName,
  bookings,
  transactions,
}: InsuranceClaimHelperProps) {
  const { userCurrency, fxRates } = useGlobalPreferences();
  const fmt = (usd: number) => formatCurrencyAmount(usd, userCurrency, fxRates);
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [savedClaims, setSavedClaims] = useState<InsuranceClaimRecord[]>([]);
  const [incidentType, setIncidentType] = useState<ClaimIncidentType>('baggage_lost_delayed');
  const [incidentDate, setIncidentDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [insurerName, setInsurerName] = useState('NaviaGlobal Comprehensive Travel Shield');
  const [policyNumber, setPolicyNumber] = useState('VG-POL-2026-01');
  const [summary, setSummary] = useState('');
  const [claimedAmountUsd, setClaimedAmountUsd] = useState('350');
  const [selectedBookingIds, setSelectedBookingIds] = useState<string[]>(() =>
    bookings.slice(0, 3).map((b) => b.id)
  );
  const [selectedTxIds, setSelectedTxIds] = useState<string[]>(() =>
    transactions
      .filter((t) => t.direction === 'debit')
      .slice(0, 4)
      .map((t) => t.id)
  );
  const [photos, setPhotos] = useState<Array<{ title: string; dataUrl?: string }>>([]);
  const [photoTitleInput, setPhotoTitleInput] = useState('');
  const [pirRef, setPirRef] = useState('');
  const [policeReportFiles, setPoliceReportFiles] = useState<
    Array<{ title: string; mimeType: string; dataUrl?: string }>
  >([]);
  const [policeFileLabel, setPoliceFileLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) return;
      const resp = await fetch('/api/claims', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const parsed = await safeParseResponseJson<{ claims?: InsuranceClaimRecord[] }>(resp);
      if (resp.ok && Array.isArray(parsed.data?.claims)) {
        setSavedClaims(parsed.data.claims);
      }
    };
    void load();
  }, []);

  const handlePhotoUpload = (file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 640 / Math.max(1, img.width));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setPhotos((prev) => [
          ...prev.slice(0, 5),
          {
            title: photoTitleInput.trim() || file.name.slice(0, 40),
            dataUrl: canvas.toDataURL('image/jpeg', 0.72),
          },
        ]);
        setPhotoTitleInput('');
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handlePoliceReportUpload = (file: File | null) => {
    if (!file) return;
    setError(null);
    if (file.size > 1_200_000) {
      setError('Police report / PIR attachments must be under 1.2 MB per file.');
      return;
    }
    const mime = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
    if (!mime.startsWith('image/') && mime !== 'application/pdf') {
      setError('Attach a PDF scan or image (JPG/PNG) of your police report, PIR, or clinic invoice.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
      if (!dataUrl) return;
      setPoliceReportFiles((prev) => [
        ...prev.slice(0, 3),
        {
          title: policeFileLabel.trim() || file.name.slice(0, 48),
          mimeType: mime,
          dataUrl,
        },
      ]);
      setPoliceFileLabel('');
    };
    reader.readAsDataURL(file);
  };

  const persistClaimToServer = async () => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    const resp = await fetch('/api/claims', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        incidentType,
        incidentDate,
        city: activeCity.city,
        country: activeCity.country,
        policyNumber,
        insurerName,
        summary,
        claimedAmountUsd: Number(claimedAmountUsd || 0),
        attachedBookingIds: selectedBookingIds,
        attachedTransactionIds: selectedTxIds,
        photoNotes: photos,
        policeOrPirReference: pirRef,
        policeReportFiles: policeReportFiles.map((f) => ({
          title: f.title,
          mimeType: f.mimeType,
          dataUrl: f.dataUrl,
        })),
        checklistCompleted: {
          incidentStatement: Boolean(summary.trim()),
          receiptsAttached: selectedBookingIds.length + selectedTxIds.length > 0,
          photosUploaded: photos.length > 0,
          policeOrAirlineReport: Boolean(pirRef.trim() || policeReportFiles.length > 0),
        },
        status: 'pack_ready',
      }),
    });
    const parsed = await safeParseResponseJson<{ claim?: InsuranceClaimRecord }>(resp);
    if (resp.ok && parsed.data?.claim) {
      setSavedClaims((prev) => [parsed.data!.claim!, ...prev]);
    }
  };

  const buildClaimPdfDoc = () => {
    const pdf = new jsPDF();
    pdf.setFillColor(17, 24, 39);
    pdf.rect(0, 0, 210, 26, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(14);
    pdf.text('NAVIAGLOBAL · TRAVEL INSURANCE CLAIM PACK', 14, 16);

    pdf.setTextColor(25, 25, 25);
    pdf.setFontSize(10);
    let y = 36;
    const estUsd = Number(claimedAmountUsd || 0);
    pdf.text(`Traveler: ${travelerName}`, 14, y);
    pdf.text(`Policy / Insurer: ${insurerName} (${policyNumber})`, 14, (y += 6));
    pdf.text(
      `Incident Type: ${INCIDENT_LABELS.find((i) => i.id === incidentType)?.label || incidentType}`,
      14,
      (y += 6)
    );
    pdf.text(`Date & Location: ${incidentDate} · ${activeCity.city}, ${activeCity.country}`, 14, (y += 6));
    pdf.text(
      `Estimated Claim Amount: $${estUsd.toFixed(2)} USD (${fmt(estUsd)})`,
      14,
      (y += 6)
    );
    pdf.text(`Police Report / Airline PIR Ref: ${pirRef || 'Pending attachment'}`, 14, (y += 6));

    y += 8;
    pdf.setFontSize(11);
    pdf.text('Incident Statement', 14, y);
    y += 5;
    pdf.setFontSize(9.5);
    const wrappedSummary = pdf.splitTextToSize(summary, 180);
    pdf.text(wrappedSummary, 14, y);
    y += wrappedSummary.length * 5 + 6;

    pdf.setFontSize(11);
    pdf.text('Auto-Gathered NaviaGlobal Bookings & Wallet Receipts', 14, y);
    y += 6;
    pdf.setFontSize(9);

    const attachedBookings = bookings.filter((b) => selectedBookingIds.includes(b.id));
    for (const b of attachedBookings) {
      if (y > 268) {
        pdf.addPage();
        y = 20;
      }
      pdf.text(
        `- Booking ${b.bookingCode || b.id}: ${b.itemTitle} (${b.city}) · $${b.amountUsd.toFixed(2)} USD · ${b.checkInDate}`,
        16,
        y
      );
      y += 5;
    }

    const attachedTxs = transactions.filter((t) => selectedTxIds.includes(t.id));
    for (const tx of attachedTxs) {
      if (y > 268) {
        pdf.addPage();
        y = 20;
      }
      pdf.text(
        `- Wallet Receipt ${tx.reference}: ${tx.merchantOrPlace} (${tx.city}) · $${tx.amountUsd.toFixed(2)} USD`,
        16,
        y
      );
      y += 5;
    }

    if (photos.length > 0) {
      y += 6;
      if (y > 240) {
        pdf.addPage();
        y = 20;
      }
      pdf.setFontSize(11);
      pdf.text(`Photo Evidence Attached (${photos.length})`, 14, y);
      y += 6;
      for (const p of photos) {
        if (y > 220) {
          pdf.addPage();
          y = 20;
        }
        pdf.setFontSize(9);
        pdf.text(`• ${p.title}`, 16, y);
        y += 4;
        if (p.dataUrl) {
          try {
            pdf.addImage(p.dataUrl, 'JPEG', 16, y, 52, 36);
            y += 40;
          } catch {
            y += 4;
          }
        }
      }
    }

    if (policeReportFiles.length > 0) {
      y += 6;
      if (y > 240) {
        pdf.addPage();
        y = 20;
      }
      pdf.setFontSize(11);
      pdf.text(`Police / PIR / Clinic Attachments (${policeReportFiles.length})`, 14, y);
      y += 6;
      for (const docItem of policeReportFiles) {
        if (y > 220) {
          pdf.addPage();
          y = 20;
        }
        pdf.setFontSize(9);
        pdf.text(`• ${docItem.title} (${docItem.mimeType})`, 16, y);
        y += 4;
        if (docItem.dataUrl && docItem.mimeType.startsWith('image/')) {
          try {
            const imgFmt = docItem.mimeType.includes('png') ? 'PNG' : 'JPEG';
            pdf.addImage(docItem.dataUrl, imgFmt, 16, y, 52, 36);
            y += 40;
          } catch {
            y += 4;
          }
        }
      }
    }

    return { pdf, attachedBookings, attachedTxs };
  };

  const handleSaveAndExportPdf = async () => {
    if (!summary.trim()) {
      setError('Add a short description of what happened in Step 1 before generating your claim pack.');
      setStep(1);
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await persistClaimToServer();
      const { pdf } = buildClaimPdfDoc();
      pdf.save(`NaviaGlobal-ClaimPack-${incidentDate}.pdf`);
      setNotice('Complete Insurance Claim Pack saved & exported to PDF!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate Claim Pack.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndExportZip = async () => {
    if (!summary.trim()) {
      setError('Add a short description of what happened in Step 1 before exporting your ZIP claim pack.');
      setStep(1);
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await persistClaimToServer();
      const { pdf, attachedBookings, attachedTxs } = buildClaimPdfDoc();
      const zip = new JSZip();
      zip.file(`01-Claim-Summary-${incidentDate}.pdf`, pdf.output('arraybuffer'));

      const csvRows = [
        ['Kind', 'Reference', 'Title/Merchant', 'City', 'Date', 'Amount_USD'].join(','),
        ...attachedBookings.map((b) =>
          [
            'Booking',
            b.bookingCode || b.id,
            JSON.stringify(b.itemTitle),
            JSON.stringify(b.city),
            b.checkInDate,
            b.amountUsd.toFixed(2),
          ].join(',')
        ),
        ...attachedTxs.map((tx) =>
          [
            'Wallet_Receipt',
            tx.reference,
            JSON.stringify(tx.merchantOrPlace),
            JSON.stringify(tx.city),
            new Date(tx.createdAtMs).toISOString().slice(0, 10),
            tx.amountUsd.toFixed(2),
          ].join(',')
        ),
      ];
      zip.file('02-Receipts-And-Bookings.csv', csvRows.join('\n'));

      zip.file(
        '03-Claim-Manifest.json',
        JSON.stringify(
          {
            platform: 'NaviaGlobal',
            generatedAt: new Date().toISOString(),
            travelerName,
            insurerName,
            policyNumber,
            incidentType,
            incidentDate,
            location: `${activeCity.city}, ${activeCity.country}`,
            claimedAmountUsd: Number(claimedAmountUsd || 0),
            claimedAmountDisplay: fmt(Number(claimedAmountUsd || 0)),
            policeOrPirReference: pirRef || null,
            summary,
            bookingsCount: attachedBookings.length,
            transactionsCount: attachedTxs.length,
            photosCount: photos.length,
            policeReportsCount: policeReportFiles.length,
          },
          null,
          2
        )
      );

      photos.forEach((p, idx) => {
        if (!p.dataUrl) return;
        const b64 = p.dataUrl.split(',')[1];
        if (!b64) return;
        const safeName = p.title.replace(/[^a-z0-9._-]/gi, '_').slice(0, 40) || `photo-${idx + 1}`;
        zip.file(`evidence-photos/${idx + 1}-${safeName}.jpg`, b64, { base64: true });
      });

      policeReportFiles.forEach((f, idx) => {
        if (!f.dataUrl) return;
        const b64 = f.dataUrl.split(',')[1];
        if (!b64) return;
        const ext = f.mimeType === 'application/pdf' ? 'pdf' : f.mimeType.includes('png') ? 'png' : 'jpg';
        const safeName = f.title.replace(/[^a-z0-9._-]/gi, '_').slice(0, 40) || `report-${idx + 1}`;
        zip.file(`police-and-clinic-reports/${idx + 1}-${safeName}.${ext}`, b64, { base64: true });
      });

      const blob = await zip.generateAsync({ type: 'blob' });
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = `NaviaGlobal-ClaimPack-${incidentDate}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
      setNotice('Complete Insurance Claim Pack ZIP (PDF + CSV + Photos + Police/PIR Files) downloaded!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build ZIP Claim Pack.');
    } finally {
      setSaving(false);
    }
  };


  return (
    <div className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-orange-500" />
            <span>Insurance Claim Helper · Step-by-Step Pack Builder</span>
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Turn post-incident chaos into one clean insurer-ready PDF pack: gathers your NaviaGlobal bookings, wallet receipts, photos &amp; Police/Airline PIR references.
          </p>
        </div>
        <span className="px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/30 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
          Saved Packs: {savedClaims.length}
        </span>
      </div>

      {/* 5 Step Stepper */}
      <div className="grid grid-cols-5 gap-1.5">
        {[
          { n: 1, title: '1. Incident' },
          { n: 2, title: '2. Receipts' },
          { n: 3, title: '3. Photos' },
          { n: 4, title: '4. Police / PIR' },
          { n: 5, title: '5. Claim Pack' },
        ].map((s) => (
          <button
            key={s.n}
            type="button"
            onClick={() => setStep(s.n as 1 | 2 | 3 | 4 | 5)}
            className={`px-2 py-2 rounded-lg text-[11px] font-bold border text-center cursor-pointer ${
              step === s.n
                ? 'bg-orange-500 text-black border-orange-500'
                : 'bg-neutral-50 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
            }`}
          >
            {s.title}
          </button>
        ))}
      </div>

      {step === 1 && (
        <div className="space-y-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-semibold space-y-1">
              <span>What happened?</span>
              <select
                value={incidentType}
                onChange={(e) => setIncidentType(e.target.value as ClaimIncidentType)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
              >
                {INCIDENT_LABELS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold space-y-1">
              <span>Incident Date</span>
              <input
                type="date"
                value={incidentDate}
                onChange={(e) => setIncidentDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
              />
            </label>
            <label className="text-xs font-semibold space-y-1">
              <span>Insurance Provider</span>
              <input
                type="text"
                value={insurerName}
                onChange={(e) => setInsurerName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs font-semibold space-y-1">
                <span>Policy Number</span>
                <input
                  type="text"
                  value={policyNumber}
                  onChange={(e) => setPolicyNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
                />
              </label>
              <label className="text-xs font-semibold space-y-1">
                <span>
                  Claim Value (USD · ≈ {fmt(Number(claimedAmountUsd || 0))})
                </span>
                <input
                  type="number"
                  value={claimedAmountUsd}
                  onChange={(e) => setClaimedAmountUsd(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs font-mono tabular-nums"
                />
              </label>
            </div>
          </div>
          <label className="block text-xs font-semibold space-y-1">
            <span>Clear Timeline / Description for Insurer</span>
            <textarea
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder={`Describe time, flight/station, or emergency expense in ${activeCity.city}...`}
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
            />
          </label>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-4">
          <div className="text-xs font-bold flex items-center gap-1.5">
            <Receipt className="w-4 h-4 text-orange-500" />
            <span>Auto-Pulled NaviaGlobal Bookings &amp; Wallet Receipts</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-neutral-500">
                Bookings ({selectedBookingIds.length} selected)
              </div>
              {bookings.length === 0 ? (
                <div className="text-xs text-neutral-500">No bookings recorded yet.</div>
              ) : (
                bookings.slice(0, 8).map((b) => (
                  <label
                    key={b.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedBookingIds.includes(b.id)}
                        onChange={(e) =>
                          setSelectedBookingIds((prev) =>
                            e.target.checked
                              ? [...prev, b.id]
                              : prev.filter((id) => id !== b.id)
                          )
                        }
                      />
                      <span className="truncate">{b.itemTitle}</span>
                    </span>
                    <span className="font-bold font-mono tabular-nums shrink-0">
                      {fmt(b.amountUsd)}
                    </span>
                  </label>
                ))
              )}
            </div>
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-neutral-500">
                Wallet Expenses ({selectedTxIds.length} selected)
              </div>
              {transactions.filter((t) => t.direction === 'debit').length === 0 ? (
                <div className="text-xs text-neutral-500">No wallet expense receipts yet.</div>
              ) : (
                transactions
                  .filter((t) => t.direction === 'debit')
                  .slice(0, 8)
                  .map((tx) => (
                    <label
                      key={tx.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedTxIds.includes(tx.id)}
                          onChange={(e) =>
                            setSelectedTxIds((prev) =>
                              e.target.checked
                                ? [...prev, tx.id]
                                : prev.filter((id) => id !== tx.id)
                            )
                          }
                        />
                        <span className="truncate">{tx.merchantOrPlace}</span>
                      </span>
                      <span className="font-bold font-mono tabular-nums shrink-0">
                        {fmt(tx.amountUsd)}
                      </span>
                    </label>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-4">
          <div className="text-xs font-bold flex items-center gap-1.5">
            <Camera className="w-4 h-4 text-orange-500" />
            <span>Upload Damage, Bag Tag, Boarding Pass or Clinic Photos</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={photoTitleInput}
              onChange={(e) => setPhotoTitleInput(e.target.value)}
              placeholder="Photo label (e.g. Torn bag handle)"
              className="flex-1 min-w-45 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
            />
            <label className="px-3.5 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold cursor-pointer">
              <span>Add Photo</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handlePhotoUpload(e.target.files?.[0] || null);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {photos.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {photos.map((p, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-2 space-y-1"
                >
                  {p.dataUrl && (
                    <img
                      src={p.dataUrl}
                      alt={p.title}
                      className="w-full h-20 object-cover rounded"
                    />
                  )}
                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className="truncate">{p.title}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setPhotos((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {step === 4 && (
        <div className="space-y-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-4">
          <div className="text-xs font-bold flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-orange-500" />
            <span>Official Report Checklist &amp; Uploads ({activeCity.country})</span>
          </div>
          <ul className="text-xs text-neutral-700 dark:text-neutral-300 space-y-1.5 list-disc pl-5">
            <li>
              <strong>Baggage Loss/Damage:</strong> Request an official airline{' '}
              <em>Property Irregularity Report (PIR)</em> before leaving baggage claim.
            </li>
            <li>
              <strong>Theft / Police Report:</strong> Report within 24 hours at Tourist Police ({activeCity.emergency.touristPolice}) and record the OB / Case Number.
            </li>
            <li>
              <strong>Medical Claims:</strong> Keep itemized clinic invoices &amp; doctor diagnosis note signed with clinic stamp.
            </li>
          </ul>
          <label className="block text-xs font-semibold space-y-1">
            <span>Police Report / Airline PIR / Clinic Reference Number</span>
            <input
              type="text"
              value={pirRef}
              onChange={(e) => setPirRef(e.target.value)}
              placeholder="e.g. PIR-KQ100-9842 or Tourist Police OB-22/11/2026"
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
            />
          </label>

          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-semibold text-neutral-600 dark:text-neutral-300">
              Upload Police Report, Airline PIR, or Clinic Scan (PDF or Image)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={policeFileLabel}
                onChange={(e) => setPoliceFileLabel(e.target.value)}
                placeholder="Document title (e.g. Tourist Police OB Report)"
                className="flex-1 min-w-45 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
              />
              <label className="px-3.5 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Report PDF / Photo</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    handlePoliceReportUpload(e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            {policeReportFiles.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {policeReportFiles.map((docItem, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate font-medium">
                      {docItem.title} ({docItem.mimeType === 'application/pdf' ? 'PDF' : 'Image'})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPoliceReportFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-rose-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-200">
              <ShieldCheck className="w-5 h-5" />
              <span>Ready to Compile Insurance Claim Pack</span>
            </div>
            <span className="text-xs font-mono font-bold tabular-nums text-emerald-800 dark:text-emerald-200">
              {fmt(Number(claimedAmountUsd || 0))} Claim
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded-lg bg-white dark:bg-neutral-950 p-2.5 border border-neutral-200 dark:border-neutral-800">
              <div className="text-neutral-500 text-[10px]">Incident</div>
              <div className="font-bold truncate">
                {INCIDENT_LABELS.find((i) => i.id === incidentType)?.label}
              </div>
            </div>
            <div className="rounded-lg bg-white dark:bg-neutral-950 p-2.5 border border-neutral-200 dark:border-neutral-800">
              <div className="text-neutral-500 text-[10px]">Receipts Linked</div>
              <div className="font-bold font-mono tabular-nums">
                {selectedBookingIds.length + selectedTxIds.length} items
              </div>
            </div>
            <div className="rounded-lg bg-white dark:bg-neutral-950 p-2.5 border border-neutral-200 dark:border-neutral-800">
              <div className="text-neutral-500 text-[10px]">Evidence Photos</div>
              <div className="font-bold font-mono tabular-nums">{photos.length} attached</div>
            </div>
            <div className="rounded-lg bg-white dark:bg-neutral-950 p-2.5 border border-neutral-200 dark:border-neutral-800">
              <div className="text-neutral-500 text-[10px]">Police / PIR Files</div>
              <div className="font-bold truncate">
                {policeReportFiles.length > 0
                  ? `${policeReportFiles.length} file(s)`
                  : pirRef || 'Pending'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveAndExportPdf()}
              className="w-full py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{saving ? 'Building Pack...' : 'Download Claim Pack PDF'}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveAndExportZip()}
              className="w-full py-2.5 px-3 rounded-xl bg-neutral-950 dark:bg-white hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-black text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <FileArchive className="w-4 h-4" />
              <span>{saving ? 'Bundling ZIP...' : 'Download Complete ZIP Archive'}</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4 | 5)}
          className="px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-semibold disabled:opacity-40 cursor-pointer"
        >
          Previous Step
        </button>
        {step < 5 && (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(5, s + 1) as 1 | 2 | 3 | 4 | 5)}
            className="px-3.5 py-1.5 rounded-lg bg-neutral-900 dark:bg-white text-white dark:text-black text-xs font-bold cursor-pointer"
          >
            Next Step
          </button>
        )}
      </div>
    </div>
  );
}
