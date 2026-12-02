import React from 'react';
import { CheckCircle2, CloudOff } from 'lucide-react';

interface OfflineBadgeProps {
  cached?: boolean;
  label?: string;
  compact?: boolean;
}

export const OfflineBadge: React.FC<OfflineBadgeProps> = ({
  cached = true,
  label = 'Available Offline',
  compact = false,
}) => {
  if (!cached) return null;
  return (
    <span
      title="Cached locally — works without mobile data or Wi-Fi"
      className={`inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold whitespace-nowrap shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      }`}
    >
      {compact ? <CloudOff className="w-2.5 h-2.5" /> : <CheckCircle2 className="w-3 h-3" />}
      <span>{label}</span>
    </span>
  );
};
