import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileScan,
  Fingerprint,
  HeartPulse,
  KeyRound,
  Lock,
  ScanLine,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  BookingRecord,
  ChecklistCategory,
  PlaceTransactionRecord,
  SubscriptionTier,
  TravelDocumentRecord,
  TravelDocumentType,
  TravelVaultSecuritySettings,
  TripChecklistItem,
  TripChecklistRecord,
  UserPrivateSecurity,
  VaultShareCardPayload,
} from '../../types';
import { DocumentVault } from '../../components/DocumentVault';
import { TravelerTrustBadgeCard } from '../../components/TravelerTrustBadgeModal';
import { VoyaBagTagManager } from '../../components/VoyaBagTagManager';
import { InsuranceClaimHelper } from '../../components/InsuranceClaimHelper';
import { OfflineEmergencyCard } from '../../components/OfflineEmergencyCard';
import { verifySecuritySecret } from '../../components/PaymentPinPasswordModal';
import { authenticatePlatformBiometric } from '../../utils/webauthn';
import {
  getVaultDocLimit,
  loadPlatformConfig,
} from '../platformSettings/dynamicRatesConfig';
import {
  computeVaultSmartReminders,
  encryptOfflineVaultSnapshot,
  loadVaultSecuritySettings,
  loadVaultShares,
  saveVaultSecuritySettings,
  saveVaultShares,
  sha256VaultPin,
  wipeUserLocalVaultData,
} from './vaultCryptoService';
import { safeParseResponseJson } from '../../utils/safeFetch';

interface TravelVaultHubProps {
  userId: string;
  userEmail: string;
  subscriptionTier: SubscriptionTier;
  security: UserPrivateSecurity | null;
  documents: TravelDocumentRecord[];
  bookings: BookingRecord[];
  transactions?: PlaceTransactionRecord[];
  travelerName?: string;
  completedTripsCount?: number;
  activeCityName: string;
  selectedCityId: string;
  isOnline: boolean;
  onSaveDocument: (payload: {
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
  checklists?: TripChecklistRecord[];
  onSaveChecklist?: (payload: {
    id?: string;
    title: string;
    category: ChecklistCategory;
    city: string;
    isReusable: boolean;
    items: TripChecklistItem[];
    notes?: string;
  }) => Promise<void>;
  onDeleteChecklist?: (checklistId: string) => Promise<void>;
  onShareDocInChat?: (share: VaultShareCardPayload) => void;
  onSimulateFinderScan?: (token: string) => void;
  bagTagPassActive?: boolean;
  onOpenBagTagPass?: () => void;
  onNavigateTab?: (tab: 'plans' | 'messages' | 'privacy') => void;
  initialView?: 'locker' | 'scan' | 'shares' | 'emergency';
}

export function TravelVaultHub({
  userId,
  userEmail,
  subscriptionTier,
  security,
  documents,
  bookings,
  transactions = [],
  travelerName = 'Traveler',
  completedTripsCount = 0,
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
  onShareDocInChat,
  onSimulateFinderScan,
  bagTagPassActive = false,
  onOpenBagTagPass,
  onNavigateTab,
  initialView = 'locker',
}: TravelVaultHubProps) {
  const [vaultSettings, setVaultSettings] = useState<TravelVaultSecuritySettings>(() =>
    loadVaultSecuritySettings(userId)
  );
  const [vaultShares, setVaultShares] = useState<VaultShareCardPayload[]>(() =>
    loadVaultShares(userId)
  );
  const [unlocked, setUnlocked] = useState<boolean>(
    () => !security?.paymentPinEnabled && !vaultSettings.extraVaultPinEnabled
  );
  const [pinEntry, setPinEntry] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [privacyShieldActive, setPrivacyShieldActive] = useState(false);

  const [subPanel, setSubPanel] = useState<'locker' | 'scan' | 'shares' | 'emergency'>(initialView);
  useEffect(() => {
    setSubPanel(initialView);
  }, [initialView]);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Extra Vault PIN setup
  const [newVaultPin, setNewVaultPin] = useState('');
  const [wipeConfirm, setWipeConfirm] = useState(false);

  // Camera Scanner + Gallery Upload + Gemini OCR confirmation state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [scanHintText, setScanHintText] = useState('');
  const [scanImageDataUrl, setScanImageDataUrl] = useState<string | null>(null);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanDraft, setScanDraft] = useState<{
    docType: TravelDocumentType;
    title: string;
    provider: string;
    referenceCode: string;
    city: string;
    validFrom: string;
    validUntil: string;
    seatOrRoom: string;
    emergencyPhone: string;
    notes: string;
  } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Secure Share composer
  const [shareDocId, setShareDocId] = useState<string>(documents[0]?.id || '');
  const [shareRecipient, setShareRecipient] = useState('Safari Guide / Hotel Desk');
  const [shareExpiry, setShareExpiry] = useState<'1h' | '24h' | 'trip_end'>('24h');
  const [sharePermission, setSharePermission] = useState<'view_only' | 'allow_download'>('view_only');

  const platformCfg = useMemo(() => loadPlatformConfig(), []);
  const docLimit = useMemo(
    () => getVaultDocLimit(subscriptionTier, platformCfg),
    [subscriptionTier, platformCfg]
  );

  useEffect(() => {
    setVaultSettings(loadVaultSecuritySettings(userId));
    setVaultShares(loadVaultShares(userId));
  }, [userId]);

  useEffect(() => {
    if (!shareDocId && documents[0]?.id) {
      setShareDocId(documents[0].id);
    }
  }, [documents, shareDocId]);

  // Privacy Shield: hide & blur Vault content automatically when user leaves/switches apps
  useEffect(() => {
    if (!vaultSettings.hideOnAppSwitch) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setPrivacyShieldActive(true);
        if (vaultSettings.requireReauthOnOpen && (security?.paymentPinEnabled || vaultSettings.extraVaultPinEnabled)) {
          setUnlocked(false);
        }
      }
    };
    const handleBlur = () => {
      setPrivacyShieldActive(true);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
    };
  }, [vaultSettings.hideOnAppSwitch, vaultSettings.requireReauthOnOpen, security?.paymentPinEnabled, vaultSettings.extraVaultPinEnabled]);

  // Encrypt offline snapshot whenever offlineDocIds or documents update
  useEffect(() => {
    const offlineDocs = documents.filter((d) => vaultSettings.offlineDocIds.includes(d.id));
    if (offlineDocs.length > 0) {
      void encryptOfflineVaultSnapshot(userId, offlineDocs).then((bytes) => {
        if (bytes > 0) {
          void fetch('/api/message-center/analytics', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event: 'vault_sync_aggregate',
              docCountDelta: 0,
              bytesDelta: 0,
            }),
          }).catch(() => undefined);
        }
      });
    }
  }, [documents, userId, vaultSettings.offlineDocIds]);

  const stopScannerCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => stopScannerCamera, []);

  const updateSettings = (patch: Partial<TravelVaultSecuritySettings>) => {
    setVaultSettings((prev) => {
      const next = { ...prev, ...patch };
      saveVaultSecuritySettings(userId, next);
      return next;
    });
  };

  const handleUnlockWithPin = async () => {
    setUnlockError(null);
    if (!/^\d{4,6}$/.test(pinEntry.trim())) {
      setUnlockError('Enter your 4-digit App PIN or Vault PIN.');
      return;
    }
    let matched = false;
    if (vaultSettings.extraVaultPinEnabled && vaultSettings.extraVaultPinHash) {
      const cand = await sha256VaultPin(pinEntry.trim(), userId);
      if (cand === vaultSettings.extraVaultPinHash) matched = true;
    }
    if (!matched && security?.paymentPinEnabled && security?.paymentPinHash) {
      matched = await verifySecuritySecret('pin', pinEntry.trim(), security.paymentPinHash);
    }
    if (!matched && !security?.paymentPinEnabled && !vaultSettings.extraVaultPinEnabled) {
      matched = true;
    }
    if (!matched) {
      setUnlockError('Incorrect Vault or App PIN. Please try again.');
      return;
    }
    setPinEntry('');
    setUnlocked(true);
    setPrivacyShieldActive(false);
  };

  const handleUnlockBiometric = async () => {
    setUnlockError(null);
    if (!security?.biometricCredentials?.length) {
      setUnlockError('No biometric credential registered yet. Unlock with PIN.');
      return;
    }
    const ok = await authenticatePlatformBiometric(security.biometricCredentials);
    if (!ok) {
      setUnlockError('Biometric check did not complete. Enter PIN instead.');
      return;
    }
    setUnlocked(true);
    setPrivacyShieldActive(false);
  };

  const handleSetExtraVaultPin = async () => {
    if (!/^\d{4,6}$/.test(newVaultPin.trim())) {
      setStatusNotice('Extra Vault PIN must be 4–6 digits.');
      return;
    }
    const hash = await sha256VaultPin(newVaultPin.trim(), userId);
    updateSettings({
      extraVaultPinEnabled: true,
      extraVaultPinHash: hash,
      requireReauthOnOpen: true,
    });
    setNewVaultPin('');
    setStatusNotice('Dedicated Vault PIN saved and enabled.');
  };

  const handleStartCameraScan = async () => {
    setStatusNotice(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      setStatusNotice('Camera access unavailable in this browser — use Gallery Upload or Quick Text Scan below.');
    }
  };

  const handleCaptureCameraFrame = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const w = Math.min(1280, video.videoWidth || 960);
    const h = Math.min(900, video.videoHeight || 640);
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    // Slight contrast/brightness cleanup for crisp document OCR
    ctx.filter = 'contrast(1.12) brightness(1.04)';
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    setScanImageDataUrl(dataUrl);
    stopScannerCamera();
    void runGeminiVaultExtraction(dataUrl, scanHintText);
  };

  const handleGalleryUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      setScanImageDataUrl(result);
      void runGeminiVaultExtraction(result, file.name);
    };
    reader.readAsDataURL(file);
  };

  const runGeminiVaultExtraction = async (imgUrl: string | null, hint: string) => {
    setScanBusy(true);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/vault/scan-extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: imgUrl || undefined,
          hintText: hint,
          city: activeCityName,
        }),
      });
      const parsed = await safeParseResponseJson<{
        source?: string;
        extracted?: {
          docType: TravelDocumentType;
          title: string;
          provider: string;
          referenceCode: string;
          city: string;
          validFrom: string;
          validUntil: string;
          seatOrRoom: string;
          emergencyPhone: string;
          notes: string;
        };
      }>(res);
      if (parsed.ok && parsed.data?.extracted) {
        setScanDraft(parsed.data.extracted);
        setStatusNotice(
          `Extracted via ${parsed.data.source === 'gemini' ? 'Gemini Document Scan' : 'Smart Scan'}. Confirm details below before saving.`
        );
      }
    } finally {
      setScanBusy(false);
    }
  };

  const handleConfirmSaveScanDraft = async () => {
    if (!scanDraft) return;
    if (documents.length >= docLimit) {
      setStatusNotice(
        `Your ${subscriptionTier === 'free' ? 'Free' : 'Explorer'} plan allows up to ${docLimit} Vault documents. Upgrade plan for more.`
      );
      return;
    }
    await onSaveDocument(scanDraft);
    void fetch('/api/message-center/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'vault_sync_aggregate', docCountDelta: 1, bytesDelta: 240000 }),
    }).catch(() => undefined);
    setScanDraft(null);
    setScanImageDataUrl(null);
    setScanHintText('');
    setSubPanel('locker');
    setStatusNotice('Confirmed document encrypted and saved into Travel Vault.');
  };

  const handleCreateVaultShare = () => {
    const doc = documents.find((d) => d.id === shareDocId);
    if (!doc) {
      setStatusNotice('Select a Vault document first.');
      return;
    }
    const durationMs =
      shareExpiry === '1h'
        ? 3600 * 1000
        : shareExpiry === '24h'
          ? 24 * 3600 * 1000
          : 7 * 24 * 3600 * 1000;
    const nextShare: VaultShareCardPayload = {
      shareId: `vshare-${Date.now()}`,
      docId: doc.id,
      docTitle: doc.title,
      docType: doc.docType,
      recipientName: shareRecipient.trim() || 'Trip Partner',
      expiryPreset: shareExpiry,
      expiresAtMs: Date.now() + durationMs,
      permission: sharePermission,
      revoked: false,
      accessLogs: [],
    };
    const nextList = [nextShare, ...vaultShares];
    setVaultShares(nextList);
    saveVaultShares(userId, nextList);
    void fetch('/api/message-center/analytics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'vault_share_issued' }),
    }).catch(() => undefined);
    onShareDocInChat?.(nextShare);
    setStatusNotice(
      `Shared "${doc.title}" (${sharePermission === 'view_only' ? 'View Only' : 'Allow Download'}) with ${nextShare.recipientName}.`
    );
  };

  const handleRevokeShare = (shareId: string) => {
    const nextList = vaultShares.map((s) =>
      s.shareId === shareId ? { ...s, revoked: true } : s
    );
    setVaultShares(nextList);
    saveVaultShares(userId, nextList);
    setStatusNotice('Document share access revoked immediately.');
  };

  const handleSimulateViewerLog = (shareId: string) => {
    const nextList = vaultShares.map((s) =>
      s.shareId === shareId
        ? {
            ...s,
            accessLogs: [
              {
                viewerName: s.recipientName,
                openedAtMs: Date.now(),
                action: s.permission === 'allow_download' ? ('downloaded' as const) : ('viewed' as const),
              },
              ...s.accessLogs,
            ],
          }
        : s
    );
    setVaultShares(nextList);
    saveVaultShares(userId, nextList);
  };

  const handleWipeEntireVault = async () => {
    for (const d of documents) {
      await onDeleteDocument(d.id);
    }
    wipeUserLocalVaultData(userId);
    setVaultShares([]);
    setVaultSettings(loadVaultSecuritySettings(userId));
    setWipeConfirm(false);
    setStatusNotice('All Travel Vault documents, shares, and offline encrypted copies wiped.');
  };

  const smartReminders = useMemo(
    () => computeVaultSmartReminders(documents, bookings, activeCityName),
    [documents, bookings, activeCityName]
  );

  // PIN / Biometric Lock Screen
  if (!unlocked) {
    return (
      <div className="max-w-lg mx-auto my-8 rounded-2xl border border-teal-500/30 bg-white dark:bg-[#0B1D3A] p-6 space-y-5 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#0B1D3A] dark:bg-teal-950 text-teal-400 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white">
              Travel Vault Locked
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-300">
              Zero-owner-access document locker for {userEmail}. Enter App PIN, Vault PIN, or Biometrics.
            </p>
          </div>
        </div>

        {unlockError && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
            {unlockError}
          </div>
        )}

        <div className="space-y-3">
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pinEntry}
            onChange={(e) => setPinEntry(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleUnlockWithPin();
            }}
            placeholder="Enter 4–6 digit PIN"
            className="w-full px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-center font-mono text-lg tracking-[0.35em]"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handleUnlockWithPin()}
              className="flex-1 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0f766e] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Unlock className="w-4 h-4" />
              <span>Unlock Vault</span>
            </button>
            {security?.biometricEnabled && (
              <button
                type="button"
                onClick={() => void handleUnlockBiometric()}
                className="px-4 py-2.5 rounded-xl border border-teal-500/40 text-xs font-bold text-[#0D9488] dark:text-teal-300 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Fingerprint className="w-4 h-4" />
                <span>Biometrics</span>
              </button>
            )}
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Navia Global staff and the app owner cannot view or unlock your Travel Vault files.
        </p>
      </div>
    );
  }

  return (
    <div className="relative space-y-5">
      {/* Privacy Screen Blur Overlay on App Switch */}
      {privacyShieldActive && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-2xl bg-[#0B1D3A] border border-teal-500/40 p-6 text-center text-white space-y-4">
            <EyeOff className="w-8 h-8 text-teal-400 mx-auto" />
            <div className="font-display text-lg font-bold">Vault Privacy Shield Active</div>
            <p className="text-xs text-slate-300">
              Sensitive passports, visas, and tickets were hidden when you switched tabs or apps.
            </p>
            <button
              type="button"
              onClick={() => setPrivacyShieldActive(false)}
              className="w-full py-2.5 rounded-xl bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
            >
              Reveal Travel Vault
            </button>
          </div>
        </div>
      )}

      {/* Security & Plan Status Banner */}
      <section className="rounded-2xl bg-[#0B1D3A] text-white p-5 border border-teal-500/30 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Encrypted Travel Vault · Owner Zero-Access</span>
            </div>
            <h2 className="font-display text-xl font-bold mt-1">
              Passports, Visas, Tickets, Insurance &amp; Emergency Medical Cards
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Stored with transport/at-rest encryption and AES-GCM offline browser encryption. Using{' '}
              <span className="font-mono font-bold text-teal-300">
                {documents.length} / {subscriptionTier === 'vip' ? 'Unlimited' : docLimit}
              </span>{' '}
              docs ({subscriptionTier === 'vip' ? 'Premium' : subscriptionTier === 'plus' ? 'Explorer' : 'Free'} plan).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(security?.paymentPinEnabled || vaultSettings.extraVaultPinEnabled) && (
              <button
                type="button"
                onClick={() => setUnlocked(false)}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-teal-300" />
                <span>Lock Now</span>
              </button>
            )}
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab('plans')}
                className="px-3 py-1.5 rounded-xl bg-[#EA580C] text-white text-xs font-bold cursor-pointer"
              >
                Upgrade Limit
              </button>
            )}
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'locker', label: 'Documents & Checklists', icon: ShieldCheck },
              { id: 'scan', label: 'Camera / Gemini OCR Scan', icon: FileScan },
              { id: 'shares', label: `Secure Chat Shares (${vaultShares.filter((s) => !s.revoked).length})`, icon: Share2 },
              { id: 'emergency', label: 'Security, Offline & SOS Access', icon: HeartPulse },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubPanel(item.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  subPanel === item.id
                    ? 'bg-[#0D9488] text-white'
                    : 'bg-white/10 text-slate-200 hover:bg-white/15'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {statusNotice && (
        <div className="rounded-xl border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-900 dark:text-emerald-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusNotice}</span>
          </div>
          <button type="button" onClick={() => setStatusNotice(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Smart Local-Time Reminders */}
      {smartReminders.length > 0 && (
        <section className="rounded-2xl border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 p-4 space-y-2">
          <div className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
            <BellRing className="w-4 h-4 text-amber-600" />
            <span>Smart Vault Reminders (Local Time)</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {smartReminders.map((rem) => (
              <div
                key={rem.id}
                className="rounded-xl bg-white dark:bg-[#061021] border border-amber-200/80 dark:border-amber-800/40 p-3 text-xs"
              >
                <div className="font-bold text-[#0B1D3A] dark:text-white">{rem.title}</div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{rem.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {subPanel === 'scan' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
                <ScanLine className="w-4 h-4 text-[#0D9488]" />
                <span>Camera Scan, Gallery Upload &amp; Gemini Field Extraction</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scan a passport, visa, insurance card, or ticket. Gemini extracts dates &amp; codes for your confirmation before saving.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleStartCameraScan()}
                className="px-3.5 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Open Camera Scanner</span>
              </button>
              <label className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-4 h-4 text-[#EA580C]" />
                <span>Upload Photo / Gallery</span>
                <input type="file" accept="image/*" onChange={handleGalleryUpload} className="hidden" />
              </label>
            </div>
          </div>

          {cameraOpen && (
            <div className="rounded-xl overflow-hidden border border-teal-500/40 bg-black p-3 space-y-3">
              <video ref={videoRef} autoPlay playsInline className="w-full max-h-72 object-contain rounded-lg" />
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={handleCaptureCameraFrame}
                  className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
                >
                  Capture, Clean Up &amp; Extract
                </button>
                <button
                  type="button"
                  onClick={stopScannerCamera}
                  className="px-4 py-2 rounded-xl bg-white/15 text-white text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={scanHintText}
              onChange={(e) => setScanHintText(e.target.value)}
              placeholder="Or paste ticket/visa/insurance details to parse via Gemini (e.g. 'KE8842 Passport expires 2029-05-12')"
              className="flex-1 min-w-[240px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
            />
            <button
              type="button"
              disabled={scanBusy}
              onClick={() => void runGeminiVaultExtraction(scanImageDataUrl, scanHintText)}
              className="px-4 py-2 rounded-xl bg-[#0B1D3A] dark:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{scanBusy ? 'Extracting...' : 'Extract Fields'}</span>
            </button>
          </div>

          {scanDraft && (
            <div className="rounded-xl border border-teal-500/40 bg-teal-50/50 dark:bg-teal-950/20 p-4 space-y-3">
              <div className="text-xs font-bold text-[#0D9488]">
                Confirm Extracted Document Details Before Locking Into Vault
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Title</span>
                  <input
                    type="text"
                    value={scanDraft.title}
                    onChange={(e) => setScanDraft({ ...scanDraft, title: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Issuer / Provider</span>
                  <input
                    type="text"
                    value={scanDraft.provider}
                    onChange={(e) => setScanDraft({ ...scanDraft, provider: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Document / Ref Code</span>
                  <input
                    type="text"
                    value={scanDraft.referenceCode}
                    onChange={(e) => setScanDraft({ ...scanDraft, referenceCode: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Valid From</span>
                  <input
                    type="date"
                    value={scanDraft.validFrom}
                    onChange={(e) => setScanDraft({ ...scanDraft, validFrom: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Valid Until / Expiry</span>
                  <input
                    type="date"
                    value={scanDraft.validUntil}
                    onChange={(e) => setScanDraft({ ...scanDraft, validUntil: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-500">Custom Label / Notes</span>
                  <input
                    type="text"
                    value={scanDraft.notes}
                    onChange={(e) => setScanDraft({ ...scanDraft, notes: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1D3A]"
                  />
                </label>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleConfirmSaveScanDraft()}
                  className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold cursor-pointer"
                >
                  Confirm &amp; Save to Vault
                </button>
                <button
                  type="button"
                  onClick={() => setScanDraft(null)}
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold cursor-pointer"
                >
                  Discard
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {subPanel === 'shares' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-4">
          <div className="font-display text-base font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#0D9488]" />
            <span>Timed Vault Share in Chat &amp; Access Audit Log</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Document</span>
              <select
                value={shareDocId}
                onChange={(e) => setShareDocId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
              >
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Recipient (Guide / Host / Family)</span>
              <input
                type="text"
                value={shareRecipient}
                onChange={(e) => setShareRecipient(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Auto-Expiry</span>
              <select
                value={shareExpiry}
                onChange={(e) => setShareExpiry(e.target.value as '1h' | '24h' | 'trip_end')}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
              >
                <option value="1h">1 Hour</option>
                <option value="24h">24 Hours</option>
                <option value="trip_end">Trip End (7 days)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-500">Access Mode</span>
              <select
                value={sharePermission}
                onChange={(e) => setSharePermission(e.target.value as 'view_only' | 'allow_download')}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
              >
                <option value="view_only">View Only</option>
                <option value="allow_download">Allow Download</option>
              </select>
            </label>
          </div>
          <button
            type="button"
            disabled={documents.length === 0}
            onClick={handleCreateVaultShare}
            className="px-4 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            Send Secure Timed Share to Message Center
          </button>

          <div className="space-y-2.5">
            {vaultShares.length === 0 ? (
              <p className="text-xs text-slate-500">No active timed shares created yet.</p>
            ) : (
              vaultShares.map((s) => (
                <div
                  key={s.shareId}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3.5 text-xs flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-[#0B1D3A] dark:text-white">
                      {s.docTitle} → {s.recipientName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {s.permission === 'view_only' ? 'View Only' : 'Allow Download'} · Expires{' '}
                      {new Date(s.expiresAtMs).toLocaleString()} ·{' '}
                      {s.revoked ? 'REVOKED' : s.accessLogs.length > 0 ? `Opened ${s.accessLogs.length}x` : 'Not opened yet'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {!s.revoked && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSimulateViewerLog(s.shareId)}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          <Eye className="w-3 h-3 inline mr-1" />
                          Log Open Test
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRevokeShare(s.shareId)}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Revoke Access
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {subPanel === 'emergency' && (
        <div className="space-y-6">
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
            <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-[#0D9488]" />
              <span>Vault PIN, Privacy Shield &amp; Offline Access</span>
            </div>
            <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#061021]">
              <span>Re-ask PIN/biometric when re-opening Vault</span>
              <input
                type="checkbox"
                checked={vaultSettings.requireReauthOnOpen}
                onChange={(e) => updateSettings({ requireReauthOnOpen: e.target.checked })}
              />
            </label>
            <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#061021]">
              <span>Hide &amp; blur screen when switching apps</span>
              <input
                type="checkbox"
                checked={vaultSettings.hideOnAppSwitch}
                onChange={(e) => updateSettings({ hideOnAppSwitch: e.target.checked })}
              />
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newVaultPin}
                onChange={(e) => setNewVaultPin(e.target.value)}
                placeholder="Set extra Vault PIN (4–6 digits)"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] font-mono"
              />
              <button
                type="button"
                onClick={() => void handleSetExtraVaultPin()}
                className="px-3.5 py-2 rounded-xl bg-[#0D9488] text-white font-bold cursor-pointer"
              >
                Save Vault PIN
              </button>
            </div>
            <div className="space-y-1.5 pt-2">
              <div className="font-semibold flex items-center gap-1.5">
                <WifiOff className="w-3.5 h-3.5 text-amber-500" />
                <span>Offline Encrypted Downloads (PIN-Gated)</span>
              </div>
              {documents.map((d) => {
                const pinnedOffline = vaultSettings.offlineDocIds.includes(d.id);
                return (
                  <label
                    key={d.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800"
                  >
                    <span className="truncate">{d.title}</span>
                    <button
                      type="button"
                      onClick={() => {
                        const nextIds = pinnedOffline
                          ? vaultSettings.offlineDocIds.filter((id) => id !== d.id)
                          : [...vaultSettings.offlineDocIds, d.id];
                        updateSettings({ offlineDocIds: nextIds });
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                        pinnedOffline
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Download className="w-3 h-3 inline mr-1" />
                      {pinnedOffline ? 'Saved Offline' : 'Save Offline'}
                    </button>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
            <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              <span>SOS Emergency Medical &amp; Document Access</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              During an active Rescue SOS event, your emergency contacts receive temporary timed access only to the items checked below.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={vaultSettings.medicalBloodGroup || ''}
                onChange={(e) => updateSettings({ medicalBloodGroup: e.target.value })}
                placeholder="Blood Group (e.g. O+)"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
              />
              <input
                type="text"
                value={vaultSettings.medicalAllergies || ''}
                onChange={(e) => updateSettings({ medicalAllergies: e.target.value })}
                placeholder="Allergies / Critical Notes"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
              />
            </div>
            <div className="space-y-1.5">
              {documents.map((d) => {
                const enabledSos = vaultSettings.sosEmergencyDocIds.includes(d.id);
                return (
                  <label
                    key={d.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#061021]"
                  >
                    <span className="truncate">{d.title} ({d.docType})</span>
                    <input
                      type="checkbox"
                      checked={enabledSos}
                      onChange={() => {
                        const nextIds = enabledSos
                          ? vaultSettings.sosEmergencyDocIds.filter((id) => id !== d.id)
                          : [...vaultSettings.sosEmergencyDocIds, d.id];
                        updateSettings({ sosEmergencyDocIds: nextIds });
                      }}
                    />
                  </label>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="text-[11px] text-rose-600 font-semibold flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                Permanent Vault Wipe
              </span>
              {!wipeConfirm ? (
                <button
                  type="button"
                  onClick={() => setWipeConfirm(true)}
                  className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-600 font-bold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 inline mr-1" />
                  Wipe Whole Vault
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleWipeEntireVault()}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                >
                  Confirm Wipe Everything
                </button>
              )}
            </div>
          </div>
        </section>

        <OfflineEmergencyCard
          selectedCityId={selectedCityId}
          userId={userId}
          travelerName={travelerName}
          isOnline={isOnline}
        />

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <VoyaBagTagManager
            userName={travelerName}
            homeCountry={activeCityName}
            bagTagPassActive={bagTagPassActive}
            onOpenBagTagPass={onOpenBagTagPass}
            onSimulateFinderScan={onSimulateFinderScan}
          />
          <InsuranceClaimHelper
            selectedCityId={selectedCityId}
            travelerName={travelerName}
            bookings={bookings}
            transactions={transactions}
          />
        </div>
        </div>
      )}

      {/* Existing Proven DocumentVault Engine + Smart Checklists */}
      {subPanel === 'locker' && (
        <div className="space-y-6">
          <TravelerTrustBadgeCard
            displayName={travelerName}
            completedTripsCount={completedTripsCount}
          />
          <DocumentVault
            documents={documents}
            bookings={bookings}
            activeCityName={activeCityName}
            selectedCityId={selectedCityId}
            isOnline={isOnline}
            onSaveDocument={onSaveDocument}
            onDeleteDocument={onDeleteDocument}
            onToggleMask={onToggleMask}
            onImportBookingsToVault={onImportBookingsToVault}
            checklists={checklists || []}
            onSaveChecklist={onSaveChecklist || (async () => {})}
            onDeleteChecklist={onDeleteChecklist || (async () => {})}
          />
        </div>
      )}
    </div>
  );
}
