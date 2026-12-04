import { useEffect, useMemo, useState } from 'react';
import {
  Accessibility,
  Bell,
  BookmarkCheck,
  Check,
  Download,
  Eye,
  Heart,
  KeyRound,
  Lock,
  MapPin,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  UserCircle2,
  Users,
  Wallet,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../data/globalData';
import type {
  AppTab,
  CrowdAlertRecord,
  PriceAlertRecord,
  TripBudgetRecord,
  UserProfile,
} from '../types';
import { TravelerTrustBadgeCard } from './TravelerTrustBadgeModal';
import { NaviaRewardsReferralWidget } from './NaviaRewardsReferralWidget';

export interface BucketListItem {
  id: string;
  cityId: string;
  title: string;
  visited: boolean;
  addedAtMs: number;
}

interface TravelerProfileHubProps {
  uid: string;
  email: string;
  profile: UserProfile | null;
  twoFactorEnabled: boolean;
  paymentPinEnabled: boolean;
  offlineModeEnabled: boolean;
  familyModeEnabled: boolean;
  budgets: TripBudgetRecord[];
  crowdAlerts: CrowdAlertRecord[];
  priceAlerts?: PriceAlertRecord[];
  completedTripsCount?: number;
  selectedCityId: string;
  onToggleFamilyMode: () => void;
  onUpdateAccessibilityPrefs: (next: {
    largeText?: boolean;
    highContrast?: boolean;
    audioBlindMode?: boolean;
  }) => Promise<void>;
  onSelectCity: (cityId: string) => void;
  onNavigateTab: (tab: AppTab) => void;
  onOpenSecurity2fa: () => void;
  onOpenPinModal: () => void;
  onOpenSettingsModal: () => void;
  onExportData: () => void;
  trustBadgeDefaultOpen?: boolean;
  initialInviteCode?: string | null;
  onRedeemPointsToWallet?: (points: number, usdValue: number) => Promise<void>;
  onRedeemVipConcierge?: (pointsCost: number, days: number) => Promise<void>;
  onClaimReferralCode?: (friendCode: string) => Promise<void>;
  onAwardBonusPoints?: (points: number, reason: string) => Promise<void>;
}

export function TravelerProfileHub({
  uid,
  email,
  profile,
  twoFactorEnabled,
  paymentPinEnabled,
  offlineModeEnabled,
  familyModeEnabled,
  budgets,
  crowdAlerts,
  priceAlerts = [],
  completedTripsCount = 0,
  selectedCityId,
  onToggleFamilyMode,
  onUpdateAccessibilityPrefs,
  onSelectCity,
  onNavigateTab,
  onOpenSecurity2fa,
  onOpenPinModal,
  onOpenSettingsModal,
  onExportData,
  trustBadgeDefaultOpen = false,
  initialInviteCode = null,
  onRedeemPointsToWallet,
  onRedeemVipConcierge,
  onClaimReferralCode,
  onAwardBonusPoints,
}: TravelerProfileHubProps) {
  const bucketStorageKey = `vg_bucket_list_v1_${uid || 'anon'}`;
  const dismissedNotifKey = `vg_dismissed_notifs_v1_${uid || 'anon'}`;

  const [bucketList, setBucketList] = useState<BucketListItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(bucketStorageKey);
      const parsed = raw ? (JSON.parse(raw) as BucketListItem[]) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [newBucketCityId, setNewBucketCityId] = useState(selectedCityId);
  const [newBucketTitle, setNewBucketTitle] = useState('');
  const [dismissedNotifs, setDismissedNotifs] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(dismissedNotifKey);
      const parsed = raw ? (JSON.parse(raw) as string[]) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(bucketStorageKey, JSON.stringify(bucketList));
    } catch {
      // Ignore storage limits
    }
  }, [bucketStorageKey, bucketList]);

  useEffect(() => {
    try {
      localStorage.setItem(dismissedNotifKey, JSON.stringify(dismissedNotifs));
    } catch {
      // Ignore storage limits
    }
  }, [dismissedNotifKey, dismissedNotifs]);

  const prefs = profile?.accessibilityPrefs || {
    largeText: false,
    highContrast: false,
    audioBlindMode: false,
  };

  const notifications = useMemo(() => {
    const list: Array<{
      id: string;
      severity: 'info' | 'warning' | 'alert';
      title: string;
      body: string;
      actionLabel?: string;
      actionTab?: AppTab;
    }> = [];

    if (!twoFactorEnabled) {
      list.push({
        id: 'sec_2fa',
        severity: 'warning',
        title: 'Two-Factor Authentication Recommended',
        body: 'Protect wallet transfers and saved passport files with 2FA.',
      });
    }
    if (!paymentPinEnabled) {
      list.push({
        id: 'sec_pin',
        severity: 'info',
        title: 'Set Your 4-Digit Payment PIN',
        body: 'Enable PIN & biometric confirmation before sending money or paying partners.',
      });
    }
    if ((profile?.walletBalanceUsd ?? 0) < (profile?.lowBalanceAlertUsd ?? 25)) {
      list.push({
        id: 'low_bal',
        severity: 'warning',
        title: 'Wallet Balance Low',
        body: `Available balance is $${(profile?.walletBalanceUsd ?? 0).toFixed(2)}. Top up via Card or M-Pesa before excursions.`,
        actionLabel: 'Open Wallet',
        actionTab: 'wallet',
      });
    }
    for (const b of budgets) {
      if (b.limitUsd > 0 && b.manualSpentUsd >= b.limitUsd * 0.8) {
        list.push({
          id: `budget_${b.id}`,
          severity: 'warning',
          title: `Budget Alert: ${b.label}`,
          body: `You have reached ${Math.round((b.manualSpentUsd / b.limitUsd) * 100)}% of your $${b.limitUsd.toFixed(0)} budget.`,
          actionLabel: 'Review Budget',
          actionTab: 'wallet',
        });
      }
    }
    for (const alert of crowdAlerts.filter((a) => a.cityId === selectedCityId).slice(0, 3)) {
      list.push({
        id: `crowd_${alert.id}`,
        severity: alert.severity === 'high' ? 'alert' : 'info',
        title: `${alert.placeName}: ${alert.headline}`,
        body: alert.details,
        actionLabel: 'Live Alerts',
        actionTab: 'fieldkit',
      });
    }

    for (const pa of priceAlerts.filter(
      (p) => p.active && (p.triggered || p.currentPriceUsd < p.targetPriceUsd)
    )) {
      list.push({
        id: `price_${pa.id}_${pa.currentPriceUsd}`,
        severity: 'alert',
        title: `Price Drop: ${pa.listingTitle}`,
        body: `Nightly rate dropped to $${pa.currentPriceUsd} in ${pa.city} (below your $${pa.targetPriceUsd} target).`,
        actionLabel: 'View Hotel / Stay Deal',
        actionTab: 'explore',
      });
    }

    return list.filter((item) => !dismissedNotifs.includes(item.id));
  }, [
    budgets,
    crowdAlerts,
    dismissedNotifs,
    paymentPinEnabled,
    priceAlerts,
    profile?.lowBalanceAlertUsd,
    profile?.walletBalanceUsd,
    selectedCityId,
    twoFactorEnabled,
  ]);

  const handleAddBucket = () => {
    const clean = newBucketTitle.trim();
    if (!clean) return;
    const item: BucketListItem = {
      id: `bkt_${Date.now()}`,
      cityId: newBucketCityId,
      title: clean,
      visited: false,
      addedAtMs: Date.now(),
    };
    setBucketList((prev) => [item, ...prev]);
    setNewBucketTitle('');
  };

  return (
    <div className="space-y-6">
      {/* Profile Identity Header */}
      <div className="rounded-2xl bg-[#0B1D3A] text-white p-6 border border-[#14B8A6]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#0D9488] flex items-center justify-center shrink-0">
            <UserCircle2 className="w-8 h-8 text-white" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold">
              {profile?.displayName || 'Traveler Profile'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              {email} · Membership: {(profile?.subscriptionTier || 'free').toUpperCase()}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('wallet')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
          >
            <Wallet className="w-4 h-4" />
            <span>Wallet (${(profile?.walletBalanceUsd ?? 0).toFixed(2)})</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettingsModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            <span>App & Offline Settings</span>
          </button>
        </div>
      </div>

      {/* Navia Rewards & Referral Program */}
      <NaviaRewardsReferralWidget
        currentUserUid={uid}
        currentUserName={profile?.displayName || 'Traveler'}
        rewardsPoints={profile?.rewardsPoints ?? 250}
        walletBalanceUsd={profile?.walletBalanceUsd ?? 0}
        referralCode={profile?.referralCode}
        referredByCode={profile?.referredByCode}
        referralCreditsUsd={profile?.referralCreditsUsd ?? 0}
        subscriptionTier={profile?.subscriptionTier || 'free'}
        bookingsCount={completedTripsCount}
        initialInviteCode={initialInviteCode}
        onRedeemPointsToWallet={onRedeemPointsToWallet}
        onRedeemVipConcierge={onRedeemVipConcierge}
        onClaimReferralCode={onClaimReferralCode}
        onAwardBonusPoints={onAwardBonusPoints}
      />

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Saved Bucket List */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
              <Heart className="w-5 h-5 text-[#EA580C]" />
              <span>Travel Bucket List</span>
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {bucketList.filter((i) => i.visited).length}/{bucketList.length} visited
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={newBucketCityId}
              onChange={(e) => setNewBucketCityId(e.target.value)}
              aria-label="Bucket list city"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#061021] text-xs font-medium text-[#0B1D3A] dark:text-white"
            >
              {GLOBAL_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.city}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newBucketTitle}
              onChange={(e) => setNewBucketTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddBucket();
              }}
              placeholder="Add dream spot or experience..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#061021] text-xs text-[#0B1D3A] dark:text-white"
            />
            <button
              type="button"
              onClick={handleAddBucket}
              className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {bucketList.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                Your bucket list is empty. Save your next dream landmark or hike above.
              </p>
            ) : (
              bucketList.map((item) => {
                const city = GLOBAL_CITIES.find((c) => c.id === item.cityId);
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-[#061021]/75 p-3 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setBucketList((prev) =>
                          prev.map((x) =>
                            x.id === item.id ? { ...x, visited: !x.visited } : x
                          )
                        )
                      }
                      className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          item.visited
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {item.visited && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-semibold truncate ${
                            item.visited
                              ? 'line-through text-slate-400'
                              : 'text-[#0B1D3A] dark:text-white'
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {city?.city || item.cityId}
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectCity(item.cityId);
                          onNavigateTab('maps');
                        }}
                        className="p-1.5 rounded-lg text-[#0D9488] hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
                        title="View on Interactive Map"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setBucketList((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 cursor-pointer"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Notification Center */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
              <Bell className="w-5 h-5 text-[#0D9488]" />
              <span>Unified Travel Alerts & Reminders</span>
            </h2>
            {dismissedNotifs.length > 0 && (
              <button
                type="button"
                onClick={() => setDismissedNotifs([])}
                className="text-xs font-semibold text-[#0D9488] hover:underline cursor-pointer"
              >
                Restore Dismissed
              </button>
            )}
          </div>

          <div className="space-y-2.5 max-h-72 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30 p-4 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                <BookmarkCheck className="w-4 h-4 shrink-0" />
                <span>All clear — no pending security, budget, or weather warnings.</span>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3.5 space-y-1.5 ${
                    n.severity === 'alert'
                      ? 'border-red-300 dark:border-red-500/40 bg-red-50/70 dark:bg-red-950/30'
                      : n.severity === 'warning'
                        ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021]/75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-bold text-[#0B1D3A] dark:text-white">
                      {n.title}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDismissedNotifs((prev) => [...prev, n.id])}
                      className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer shrink-0"
                    >
                      Dismiss
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{n.body}</p>
                  {n.actionLabel && n.actionTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab(n.actionTab!)}
                      className="text-xs font-semibold text-[#0D9488] dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      {n.actionLabel}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Accessibility, Family Mode, Security & Data Controls */}
      <div className="grid md:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
            <Accessibility className="w-5 h-5 text-[#0D9488]" />
            <span>Accessibility & Family Travel Mode</span>
          </h2>
          <div className="space-y-2.5 text-xs">
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#061021]/75 cursor-pointer">
              <span className="font-semibold text-[#0B1D3A] dark:text-white flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#0D9488]" />
                Large Readable Text (18px scale)
              </span>
              <input
                type="checkbox"
                checked={Boolean(prefs.largeText)}
                onChange={(e) =>
                  void onUpdateAccessibilityPrefs({
                    ...prefs,
                    largeText: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#0D9488]"
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#061021]/75 cursor-pointer">
              <span className="font-semibold text-[#0B1D3A] dark:text-white flex items-center gap-2">
                <Accessibility className="w-4 h-4 text-[#0D9488]" />
                High-Contrast Display Filter
              </span>
              <input
                type="checkbox"
                checked={Boolean(prefs.highContrast)}
                onChange={(e) =>
                  void onUpdateAccessibilityPrefs({
                    ...prefs,
                    highContrast: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#0D9488]"
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#061021]/75 cursor-pointer">
              <span className="font-semibold text-[#0B1D3A] dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-[#EA580C]" />
                Family & Kid-Friendly Discovery Mode
              </span>
              <input
                type="checkbox"
                checked={familyModeEnabled}
                onChange={onToggleFamilyMode}
                className="w-4 h-4 accent-[#0D9488]"
              />
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A]/85 p-5 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#0B1D3A] dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#0D9488]" />
            <span>Traveler Trust Badge &amp; Security Vault</span>
          </h2>
          <TravelerTrustBadgeCard
            displayName={profile?.displayName || 'Traveler'}
            completedTripsCount={completedTripsCount}
            defaultOpenModal={trustBadgeDefaultOpen}
          />
          <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
            <button
              type="button"
              onClick={onOpenPinModal}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-left flex items-center gap-2.5 cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-[#0D9488] shrink-0" />
              <div>
                <div className="font-semibold text-[#0B1D3A] dark:text-white">
                  PIN & Biometrics
                </div>
                <div className="text-[11px] text-slate-500">
                  {paymentPinEnabled ? 'Active' : 'Setup 4-digit PIN'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenSecurity2fa}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-left flex items-center gap-2.5 cursor-pointer"
            >
              <Lock className="w-4 h-4 text-[#0D9488] shrink-0" />
              <div>
                <div className="font-semibold text-[#0B1D3A] dark:text-white">
                  Two-Step Login
                </div>
                <div className="text-[11px] text-slate-500">
                  {twoFactorEnabled ? '2FA Enabled' : 'Configure 2FA'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('vault')}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-left flex items-center gap-2.5 cursor-pointer"
            >
              <BookmarkCheck className="w-4 h-4 text-[#EA580C] shrink-0" />
              <div>
                <div className="font-semibold text-[#0B1D3A] dark:text-white">
                  Document Vault
                </div>
                <div className="text-[11px] text-slate-500">
                  Offline Mode: {offlineModeEnabled ? 'ON' : 'OFF'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onExportData}
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-left flex items-center gap-2.5 cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#0D9488] shrink-0" />
              <div>
                <div className="font-semibold text-[#0B1D3A] dark:text-white">
                  Export Travel Data
                </div>
                <div className="text-[11px] text-slate-500">Download JSON archive</div>
              </div>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
