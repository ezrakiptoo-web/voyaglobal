import { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  KeyRound,
  Lock,
  Phone,
  Plane,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Ticket,
  Train,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  BookingRecord,
  ChecklistCategory,
  TravelDocumentRecord,
  TravelDocumentType,
  TripChecklistItem,
  TripChecklistRecord,
} from '../types';
import { TripChecklistsPanel } from './TripChecklistsPanel';

import {
  decryptOfflineVaultSnapshot,
  encryptOfflineVaultSnapshot,
} from '../modules/travelVault/vaultCryptoService';
import { sanitizeTelHref } from '../utils/securityValidation';

export const DOC_VAULT_CACHE_PREFIX = 'vg_doc_vault_v1_';

export function readOfflineDocVault(userId: string): TravelDocumentRecord[] {
  if (typeof window === 'undefined' || !userId) return [];
  try {
    // Purge legacy plain-text document vault cache if present
    localStorage.removeItem(`${DOC_VAULT_CACHE_PREFIX}${userId}`);
  } catch {
    // Ignore storage errors
  }
  return [];
}

export async function readEncryptedOfflineDocVault(
  userId: string
): Promise<TravelDocumentRecord[]> {
  readOfflineDocVault(userId);
  const decrypted = await decryptOfflineVaultSnapshot(userId);
  return decrypted || [];
}

export function writeOfflineDocVault(
  userId: string,
  docs: TravelDocumentRecord[]
): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    localStorage.removeItem(`${DOC_VAULT_CACHE_PREFIX}${userId}`);
  } catch {
    // Ignore storage errors
  }
  void encryptOfflineVaultSnapshot(userId, docs);
}

const DOC_TYPE_META: Record<
  TravelDocumentType,
  {
    label: string;
    shortLabel: string;
    refLabel: string;
    seatOrRoomLabel: string;
  }
> = {
  boarding_pass: {
    label: 'Boarding Pass',
    shortLabel: 'Boarding Passes',
    refLabel: 'PNR / E-Ticket #',
    seatOrRoomLabel: 'Seat / Gate / Terminal',
  },
  hotel_confirmation: {
    label: 'Hotel Confirmation',
    shortLabel: 'Hotel Confirmations',
    refLabel: 'Reservation Code',
    seatOrRoomLabel: 'Room / Check-In Window',
  },
  hotel_key: {
    label: 'Hotel Digital Key',
    shortLabel: 'Hotel Keys',
    refLabel: 'Key Token / Door PIN',
    seatOrRoomLabel: 'Floor / Room & Wing',
  },
  attraction_ticket: {
    label: 'Attraction Barcode',
    shortLabel: 'Attraction Tickets',
    refLabel: 'Barcode / Entry Pass #',
    seatOrRoomLabel: 'Timed Entry Slot / Gate',
  },
  transit_ticket: {
    label: 'Local Transit Pass',
    shortLabel: 'Transit Tickets',
    refLabel: 'Pass / SmartCard #',
    seatOrRoomLabel: 'Zone / Route & Validity',
  },
  travel_insurance: {
    label: 'Travel Insurance',
    shortLabel: 'Insurance Policies',
    refLabel: 'Policy Number',
    seatOrRoomLabel: 'Coverage Limit & Tier',
  },
  passport_id: {
    label: 'Passport / ID',
    shortLabel: 'Passports & IDs',
    refLabel: 'Document Number',
    seatOrRoomLabel: 'Issuing Country / Holder',
  },
  visa_entry: {
    label: 'Visa / eTA Entry',
    shortLabel: 'Visas & Entry',
    refLabel: 'Visa / eTA Reference',
    seatOrRoomLabel: 'Entry Type / Validity',
  },
};

function renderDocIcon(docType: TravelDocumentType) {
  switch (docType) {
    case 'boarding_pass':
      return <Plane className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
    case 'hotel_confirmation':
      return <Building2 className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
    case 'hotel_key':
      return <KeyRound className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
    case 'attraction_ticket':
      return <Ticket className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
    case 'transit_ticket':
      return <Train className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
    case 'travel_insurance':
      return <ShieldCheck className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
    case 'passport_id':
    case 'visa_entry':
    default:
      return <FileCheck2 className="w-4 h-4 text-orange-600 dark:text-orange-400" />;
  }
}

function maskReference(ref: string): string {
  if (ref.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, ref.length - 4))}${ref.slice(-4)}`;
}

// Deterministic crisp SVG visual barcode derived from reference string (zero external requests)
function PassBarcodeSvg({ seed }: { seed: string }) {
  const bars = useMemo(() => {
    const out: Array<{ x: number; w: number }> = [];
    let cursor = 4;
    for (let i = 0; i < 42; i++) {
      const ch = seed.charCodeAt(i % Math.max(seed.length, 1)) || 65;
      const w = ((ch + i * 7) % 3) + 1.5;
      const gap = ((ch + i * 3) % 2) + 1.5;
      if (cursor + w < 196) {
        out.push({ x: cursor, w });
      }
      cursor += w + gap;
    }
    return out;
  }, [seed]);

  return (
    <svg
      viewBox="0 0 200 44"
      className="w-full h-11 bg-white rounded-md p-1.5 border border-neutral-200"
      aria-label={`Verification barcode for ${seed}`}
    >
      {bars.map((b, idx) => (
        <rect
          key={idx}
          x={b.x}
          y={4}
          width={b.w}
          height={36}
          fill="#0a0a0a"
        />
      ))}
    </svg>
  );
}

interface DocumentVaultProps {
  documents: TravelDocumentRecord[];
  bookings: BookingRecord[];
  activeCityName: string;
  selectedCityId?: string;
  isOnline: boolean;
  onSaveDocument: (doc: {
    id?: string;
    docType: TravelDocumentType;
    title: string;
    provider: string;
    referenceCode: string;
    city: string;
    validFrom: string;
    validUntil?: string;
    seatOrRoom?: string;
    emergencyPhone?: string;
    notes?: string;
    privacyMasked?: boolean;
  }) => Promise<void>;
  onDeleteDocument: (docId: string) => Promise<void>;
  onToggleMask: (doc: TravelDocumentRecord) => Promise<void>;
  onImportBookingsToVault: () => Promise<number>;
  checklists: TripChecklistRecord[];
  onSaveChecklist: (payload: {
    id?: string;
    title: string;
    category: ChecklistCategory;
    city: string;
    isReusable: boolean;
    items: TripChecklistItem[];
    timesReused?: number;
    notes?: string;
  }) => Promise<void>;
  onDeleteChecklist: (checklistId: string) => Promise<void>;
}

export function DocumentVault({
  documents,
  bookings,
  activeCityName,
  selectedCityId,
  isOnline,
  onSaveDocument,
  onDeleteDocument,
  onToggleMask,
  onImportBookingsToVault,
  checklists,
  onSaveChecklist,
  onDeleteChecklist,
}: DocumentVaultProps) {
  const [vaultSection, setVaultSection] = useState<'documents' | 'checklists'>('documents');
  const [filterType, setFilterType] = useState<'all' | TravelDocumentType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [inspectDoc, setInspectDoc] = useState<TravelDocumentRecord | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Add / Edit form state
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [docType, setDocType] = useState<TravelDocumentType>('boarding_pass');
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [city, setCity] = useState(activeCityName);
  const [validFrom, setValidFrom] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [validUntil, setValidUntil] = useState('');
  const [seatOrRoom, setSeatOrRoom] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [privacyMasked, setPrivacyMasked] = useState(true);

  const importableBookingsCount = useMemo(
    () =>
      bookings.filter(
        (b) =>
          b.status !== 'cancelled' &&
          (b.category === 'flight' ||
            b.category === 'helicopter' ||
            b.category === 'stay')
      ).length,
    [bookings]
  );

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (filterType !== 'all' && doc.docType !== filterType) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.provider.toLowerCase().includes(q) ||
        doc.referenceCode.toLowerCase().includes(q) ||
        doc.city.toLowerCase().includes(q) ||
        (doc.seatOrRoom || '').toLowerCase().includes(q)
      );
    });
  }, [documents, filterType, searchQuery]);

  const counts = useMemo(() => {
    return {
      all: documents.length,
      boarding_pass: documents.filter((d) => d.docType === 'boarding_pass').length,
      hotel_confirmation: documents.filter((d) => d.docType === 'hotel_confirmation').length,
      hotel_key: documents.filter((d) => d.docType === 'hotel_key').length,
      attraction_ticket: documents.filter((d) => d.docType === 'attraction_ticket').length,
      transit_ticket: documents.filter((d) => d.docType === 'transit_ticket').length,
      travel_insurance: documents.filter((d) => d.docType === 'travel_insurance').length,
      passport_id: documents.filter((d) => d.docType === 'passport_id').length,
      visa_entry: documents.filter((d) => d.docType === 'visa_entry').length,
    };
  }, [documents]);

  const resetForm = (nextType: TravelDocumentType = 'boarding_pass') => {
    setEditingId(undefined);
    setDocType(nextType);
    setTitle('');
    setProvider('');
    setReferenceCode('');
    setCity(activeCityName);
    setValidFrom(new Date().toISOString().slice(0, 10));
    setValidUntil('');
    setSeatOrRoom('');
    setEmergencyPhone('');
    setNotes('');
    setPrivacyMasked(nextType === 'travel_insurance' || nextType === 'passport_id');
  };

  const openEditForm = (doc: TravelDocumentRecord) => {
    setEditingId(doc.id);
    setDocType(doc.docType);
    setTitle(doc.title);
    setProvider(doc.provider);
    setReferenceCode(doc.referenceCode);
    setCity(doc.city);
    setValidFrom(doc.validFrom);
    setValidUntil(doc.validUntil || '');
    setSeatOrRoom(doc.seatOrRoom || '');
    setEmergencyPhone(doc.emergencyPhone || '');
    setNotes(doc.notes || '');
    setPrivacyMasked(Boolean(doc.privacyMasked));
    setShowAddForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !provider.trim() || !referenceCode.trim()) {
      setNotice('Please fill in document title, airline/hotel/insurer, and reference number.');
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      await onSaveDocument({
        id: editingId,
        docType,
        title: title.trim(),
        provider: provider.trim(),
        referenceCode: referenceCode.trim(),
        city: city.trim() || activeCityName,
        validFrom: validFrom.trim() || new Date().toISOString().slice(0, 10),
        validUntil: validUntil.trim() || undefined,
        seatOrRoom: seatOrRoom.trim() || undefined,
        emergencyPhone: emergencyPhone.trim() || undefined,
        notes: notes.trim() || undefined,
        privacyMasked,
      });
      setShowAddForm(false);
      resetForm(docType);
      setNotice(
        isOnline
          ? 'Document saved securely to your account & offline device vault.'
          : 'Saved to local device vault — will sync automatically when internet returns.'
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to store document.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleImport = async () => {
    setImporting(true);
    setNotice(null);
    try {
      const added = await onImportBookingsToVault();
      setNotice(
        added > 0
          ? `Imported ${added} confirmed booking pass${added > 1 ? 'es' : ''} into your Digital Document Vault.`
          : 'All your confirmed flight and hotel bookings are already in the Document Vault.'
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to import bookings.');
    } finally {
      setImporting(false);
    }
  };

  const handleCopyRef = async (id: string, ref: string) => {
    try {
      await navigator.clipboard.writeText(ref);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const activeMeta = DOC_TYPE_META[docType];

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-orange-600 dark:text-orange-400" />
              <span className="text-xs font-medium text-orange-600 dark:text-orange-400">
                Owner-Private Storage · Cloud &amp; Offline Device Sync
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-neutral-950 dark:text-white">
              Digital Document Vault &amp; Checklists
            </h2>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-2xl">
              Store boarding passes, attraction barcodes, hotel keys &amp; confirmations, local transit passes, insurance policies, and reusable checklists in one owner-only wallet—mirrored offline for gates and entry scanners.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Segmented Switcher: Stored Documents vs Trip Checklists */}
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
              <button
                type="button"
                onClick={() => setVaultSection('documents')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  vaultSection === 'documents'
                    ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                Documents ({documents.length})
              </button>
              <button
                type="button"
                onClick={() => setVaultSection('checklists')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  vaultSection === 'checklists'
                    ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                Trip Checklists ({checklists.length})
              </button>
            </div>

            {vaultSection === 'documents' && importableBookingsCount > 0 && (
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleImport()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/30 bg-neutral-50 dark:bg-black text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:border-orange-400 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
                <span>
                  {importing
                    ? 'Importing...'
                    : `Import Bookings (${importableBookingsCount})`}
                </span>
              </button>
            )}
            {vaultSection === 'documents' && (
              <button
                type="button"
                onClick={() => {
                  if (showAddForm) {
                    setShowAddForm(false);
                  } else {
                    resetForm('boarding_pass');
                    setShowAddForm(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{showAddForm ? 'Close Form' : 'Add Document'}</span>
              </button>
            )}
          </div>
        </div>

        {!isOnline && (
          <div className="p-3 rounded-lg border border-orange-300 dark:border-orange-500/30 bg-orange-50 dark:bg-orange-950/30 flex items-center gap-2 text-xs text-orange-950 dark:text-orange-200">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              Offline mode active — viewing locally cached passes, insurance credentials, and trip checklists with zero internet.
            </span>
          </div>
        )}

        {vaultSection === 'documents' && notice && (
          <div className="p-3 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-xs text-neutral-800 dark:text-neutral-200">
            {notice}
          </div>
        )}

        {/* Quick-Add / Edit Form */}
        {vaultSection === 'documents' && showAddForm && (
          <form
            onSubmit={handleSubmit}
            className="pt-4 border-t border-neutral-100 dark:border-orange-500/15 space-y-4"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(DOC_TYPE_META) as TravelDocumentType[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setDocType(key);
                    setPrivacyMasked(key === 'travel_insurance' || key === 'passport_id');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    docType === key
                      ? 'bg-neutral-950 dark:bg-orange-600 text-white border-neutral-950 dark:border-orange-600'
                      : 'border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
                  }`}
                >
                  {DOC_TYPE_META[key].label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Document Title
                </label>
                <input
                  type="text"
                  maxLength={160}
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    docType === 'boarding_pass'
                      ? 'e.g. KQ100 Flight · NBO to LHR'
                      : docType === 'hotel_confirmation'
                        ? 'e.g. Sankara Nairobi Stay'
                        : docType === 'hotel_key'
                          ? 'e.g. Suite 804 Keyless Room Token'
                          : docType === 'attraction_ticket'
                            ? 'e.g. Louvre Timed Entry QR Pass'
                            : docType === 'transit_ticket'
                              ? 'e.g. Suica / Oyster 7-Day Metro Pass'
                              : docType === 'travel_insurance'
                                ? 'e.g. Allianz Global Medical & Evacuation'
                                : 'e.g. Kenyan Passport / Schengen Visa'
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Issuer / Provider
                </label>
                <input
                  type="text"
                  maxLength={140}
                  required
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  placeholder="Airline, Hotel Name, or Insurer"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  {activeMeta.refLabel}
                </label>
                <input
                  type="text"
                  maxLength={80}
                  required
                  value={referenceCode}
                  onChange={(e) => setReferenceCode(e.target.value)}
                  placeholder="e.g. PNR-8K4M2Q or POL-994021"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Destination City
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Nairobi"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Start / Departure Date
                </label>
                <input
                  type="date"
                  value={validFrom}
                  onChange={(e) => setValidFrom(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Check-Out / Expiry Date (Optional)
                </label>
                <input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  {activeMeta.seatOrRoomLabel}
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={seatOrRoom}
                  onChange={(e) => setSeatOrRoom(e.target.value)}
                  placeholder={
                    docType === 'boarding_pass'
                      ? 'Seat 4A · Terminal 1A · Gate 9'
                      : docType === 'hotel_confirmation'
                        ? 'King Suite · 15:00 Check-In'
                        : docType === 'hotel_key'
                          ? 'Floor 8 · Room 804 · North Elevator'
                          : docType === 'attraction_ticket'
                            ? '10:30 AM Timed Slot · Carrousel Entry'
                            : docType === 'transit_ticket'
                              ? 'Zones 1–4 Unlimited · Valid 72h'
                              : '$250,000 Medical + Repatriation'
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  24/7 Desk / Assistance Phone
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={emergencyPhone}
                  onChange={(e) => setEmergencyPhone(e.target.value)}
                  placeholder="+254 20 3274747"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Privacy Protection
                </label>
                <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={privacyMasked}
                    onChange={(e) => setPrivacyMasked(e.target.checked)}
                    className="accent-orange-600"
                  />
                  <span>Mask reference code until tapped</span>
                </label>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                Notes (Baggage allowance, check-in PIN, policy claim instructions)
              </label>
              <textarea
                rows={2}
                maxLength={800}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional key instructions or emergency claim details..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {submitting ? 'Saving...' : editingId ? 'Update Document' : 'Save to Vault'}
              </button>
            </div>
          </form>
        )}

        {/* Filter Bar + Search */}
        {vaultSection === 'documents' && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-neutral-100 dark:border-orange-500/15">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-neutral-100 dark:bg-neutral-900">
              {(
                [
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'boarding_pass', label: `Boarding (${counts.boarding_pass})` },
                  { id: 'attraction_ticket', label: `Attractions (${counts.attraction_ticket})` },
                  { id: 'hotel_key', label: `Hotel Keys (${counts.hotel_key})` },
                  { id: 'transit_ticket', label: `Transit (${counts.transit_ticket})` },
                  { id: 'hotel_confirmation', label: `Stays (${counts.hotel_confirmation})` },
                  { id: 'travel_insurance', label: `Insurance (${counts.travel_insurance})` },
                  { id: 'passport_id', label: `IDs (${counts.passport_id})` },
                  { id: 'visa_entry', label: `Visas (${counts.visa_entry})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterType(tab.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterType === tab.id
                      ? 'bg-white dark:bg-black text-neutral-950 dark:text-white shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-64">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search PNR, hotel, insurer, city..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
              />
            </div>
          </div>
        )}
      </section>

      {vaultSection === 'checklists' ? (
        <TripChecklistsPanel
          checklists={checklists}
          activeCityName={activeCityName}
          selectedCityId={selectedCityId}
          isOnline={isOnline}
          onSaveChecklist={onSaveChecklist}
          onDeleteChecklist={onDeleteChecklist}
        />
      ) : (
        <>
          {/* Vault Documents List */}
          {filteredDocs.length === 0 ? (
        <section className="p-8 rounded-xl border border-dashed border-neutral-300 dark:border-orange-500/30 bg-white/80 dark:bg-neutral-950/80 text-center space-y-3">
          <p className="text-sm font-semibold text-neutral-950 dark:text-white">
            {documents.length === 0
              ? 'Your Digital Document Vault is ready'
              : 'No matching documents found'}
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
            {documents.length === 0
              ? 'Save boarding passes, hotel confirmations, and travel insurance policies here so they stay accessible both across devices and completely offline.'
              : 'Try clearing your search filter or switch document category tabs.'}
          </p>
          {documents.length === 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  resetForm('boarding_pass');
                  setShowAddForm(true);
                }}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
              >
                Add First Document
              </button>
              {importableBookingsCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleImport()}
                  className="px-4 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer"
                >
                  Import Confirmed Bookings
                </button>
              )}
            </div>
          )}
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDocs.map((doc) => {
            const meta = DOC_TYPE_META[doc.docType];
            const isMasked = Boolean(doc.privacyMasked) && !revealedIds[doc.id];
            const displayedRef = isMasked
              ? maskReference(doc.referenceCode)
              : doc.referenceCode;

            return (
              <article
                key={doc.id}
                className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-orange-50 dark:bg-orange-950/50 border border-orange-200 dark:border-orange-500/25 flex items-center justify-center shrink-0 mt-0.5">
                        {renderDocIcon(doc.docType)}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                          {meta.label} · {doc.provider} · {doc.city}
                        </div>
                        <h3 className="font-semibold text-sm text-neutral-950 dark:text-white truncate">
                          {doc.title}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditForm(doc)}
                        className="px-2 py-1 rounded-md text-[11px] font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteDocument(doc.id)}
                        aria-label={`Delete ${doc.title}`}
                        className="p-1.5 rounded-md text-neutral-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Reference Code Box */}
                  <div className="p-3 rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-orange-500/20 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] text-neutral-500 dark:text-neutral-400">
                        {meta.refLabel}
                      </div>
                      <div className="font-mono text-sm font-bold text-neutral-950 dark:text-orange-300 tabular-nums truncate">
                        {displayedRef}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedIds((prev) => ({
                            ...prev,
                            [doc.id]: !prev[doc.id],
                          }))
                        }
                        title={isMasked ? 'Reveal code' : 'Hide code'}
                        className="p-1.5 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-neutral-600 dark:text-neutral-300 hover:border-orange-400 cursor-pointer"
                      >
                        {isMasked ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyRef(doc.id, doc.referenceCode)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 text-[11px] font-medium text-neutral-700 dark:text-neutral-200 hover:border-orange-400 cursor-pointer"
                      >
                        {copiedId === doc.id ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedId === doc.id ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Metadata rows */}
                  <div className="space-y-1 text-xs text-neutral-600 dark:text-neutral-300">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums text-neutral-500 dark:text-neutral-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-orange-500" />
                        {doc.validFrom}
                        {doc.validUntil ? ` → ${doc.validUntil}` : ''}
                      </span>
                      {doc.seatOrRoom && (
                        <span className="text-neutral-800 dark:text-neutral-200 font-sans font-medium">
                          {doc.seatOrRoom}
                        </span>
                      )}
                    </div>
                    {doc.notes && (
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                        {doc.notes}
                      </p>
                    )}
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-100 dark:border-neutral-800">
                  <div className="flex items-center gap-2">
                    {doc.emergencyPhone && (
                      <a
                        href={sanitizeTelHref(doc.emergencyPhone)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-[11px] font-mono text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-neutral-900"
                      >
                        <Phone className="w-3 h-3" />
                        <span>{doc.emergencyPhone}</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void onToggleMask(doc)}
                      className="text-[11px] text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-200 cursor-pointer"
                    >
                      {doc.privacyMasked ? 'Auto-mask: On' : 'Auto-mask: Off'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setInspectDoc(doc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Show Check-In Pass</span>
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
        </>
      )}

      {/* High-Contrast Pass Inspection Modal (Airport Gate / Hotel Front Desk Mode) */}
      {inspectDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Digital Travel Pass"
        >
          <div className="w-full max-w-md rounded-2xl border border-neutral-200 dark:border-orange-500/35 bg-white dark:bg-neutral-950 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-orange-600 text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] opacity-90">
                    {DOC_TYPE_META[inspectDoc.docType].label}
                  </div>
                  <div className="font-display font-bold text-sm truncate">
                    {inspectDoc.provider}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectDoc(null)}
                aria-label="Close Pass View"
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400">
                  {inspectDoc.city}
                </div>
                <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
                  {inspectDoc.title}
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs border-y border-neutral-100 dark:border-neutral-800 py-3">
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {DOC_TYPE_META[inspectDoc.docType].refLabel}
                  </div>
                  <div className="font-mono font-bold text-sm text-neutral-950 dark:text-orange-300 tabular-nums mt-0.5">
                    {inspectDoc.referenceCode}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    Valid Dates
                  </div>
                  <div className="font-mono font-semibold text-neutral-950 dark:text-white tabular-nums mt-0.5">
                    {inspectDoc.validFrom}
                    {inspectDoc.validUntil ? ` – ${inspectDoc.validUntil}` : ''}
                  </div>
                </div>
                {inspectDoc.seatOrRoom && (
                  <div className="col-span-2">
                    <div className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      {DOC_TYPE_META[inspectDoc.docType].seatOrRoomLabel}
                    </div>
                    <div className="font-semibold text-neutral-950 dark:text-white mt-0.5">
                      {inspectDoc.seatOrRoom}
                    </div>
                  </div>
                )}
              </div>

              <PassBarcodeSvg seed={inspectDoc.referenceCode} />

              {inspectDoc.notes && (
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {inspectDoc.notes}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                {inspectDoc.emergencyPhone ? (
                  <a
                    href={sanitizeTelHref(inspectDoc.emergencyPhone)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-xs font-mono text-orange-600 dark:text-orange-400"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{inspectDoc.emergencyPhone}</span>
                  </a>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyRef(inspectDoc.id, inspectDoc.referenceCode)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedId === inspectDoc.id ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
