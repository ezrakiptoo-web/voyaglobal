import React, { useState } from 'react';
import { Download, Smartphone, Wifi, WifiOff, CheckCircle2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { canInstall, isInstalled, isOnline, isIosSafari, promptInstall } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  return (
    <div className="inline-flex items-center gap-1.5 relative">
      {/* Live Network Status */}
      <span
        title={isOnline ? 'Online · Live sync enabled' : 'Offline Mode · Cached survival packs & passes active'}
        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
          isOnline
            ? 'border-emerald-300/60 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
            : 'border-amber-400/70 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
        }`}
      >
        {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
        {!compact && <span>{isOnline ? 'Online' : 'Offline Mode'}</span>}
      </span>

      {/* Install Trigger when browser supports or iOS Safari */}
      {canInstall && (
        <button
          type="button"
          onClick={() => {
            void promptInstall();
          }}
          className="inline-flex items-center gap-1.5 rounded-md bg-orange-600 hover:bg-orange-500 text-white px-2.5 py-1 text-[11px] font-bold transition whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install App</span>
        </button>
      )}

      {!canInstall && isIosSafari && (
        <button
          type="button"
          onClick={() => setShowIosGuide((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-md border border-orange-400/50 bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300 px-2.5 py-1 text-[11px] font-bold transition whitespace-nowrap shrink-0"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Add to Home</span>
        </button>
      )}

      {isInstalled && !compact && (
        <span className="inline-flex items-center gap-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3 h-3 text-emerald-500" />
          <span>App Installed</span>
        </span>
      )}

      {showIosGuide && (
        <div className="absolute right-0 top-9 z-50 w-64 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-3 shadow-xl text-xs text-neutral-700 dark:text-neutral-200">
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-bold">Install on iOS Safari</span>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="p-0.5 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="leading-relaxed text-[11px] text-neutral-600 dark:text-neutral-400">
            Tap the Safari <strong>Share</strong> icon, then choose <strong>Add to Home Screen</strong> for full-screen offline packs and QR passes.
          </p>
        </div>
      )}
    </div>
  );
};
