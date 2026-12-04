import { useState } from 'react';
import {
  BadgeCheck,
  CheckCircle2,
  Eye,
  ShieldCheck,
  Star,
  UserCheck,
  X,
} from 'lucide-react';

export type VerificationPillarKey = 'id_checked' | 'insured' | 'rated' | 'site_visited';

export interface VoyaVerifiedBadgeProps {
  partnerName?: string;
  badgeCode?: string;
  rating?: number;
  pillars?: VerificationPillarKey[];
  compact?: boolean;
  showMoneyBackNote?: boolean;
  className?: string;
}

const PILLAR_METADATA: Array<{
  key: VerificationPillarKey;
  label: string;
  detail: string;
  icon: typeof UserCheck;
}> = [
  {
    key: 'id_checked',
    label: 'ID Checked',
    detail: 'Government ID, commercial license, and operator background audited.',
    icon: UserCheck,
  },
  {
    key: 'insured',
    label: 'Insured',
    detail: 'Active passenger & hospitality liability policy on file.',
    icon: ShieldCheck,
  },
  {
    key: 'rated',
    label: 'Rated 4.7+',
    detail: 'Sustained high score from confirmed traveler check-ins.',
    icon: Star,
  },
  {
    key: 'site_visited',
    label: 'Site Visited',
    detail: 'Physically inspected on-site by a NaviaGlobal field auditor.',
    icon: Eye,
  },
];

export function VoyaVerifiedBadge({
  partnerName,
  badgeCode,
  rating,
  pillars = ['id_checked', 'insured', 'rated', 'site_visited'],
  compact = false,
  showMoneyBackNote = false,
  className = '',
}: VoyaVerifiedBadgeProps) {
  const [openAudit, setOpenAudit] = useState(false);

  return (
    <div className={`relative inline-block ${className}`}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpenAudit((prev) => !prev);
        }}
        title="View Navia Verified 4-pillar audit standard & Money-Back Guarantee"
        className={`inline-flex items-center gap-1.5 rounded-md border border-emerald-600/35 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer whitespace-nowrap ${
          compact ? 'px-2 py-0.5 text-[11px] font-semibold' : 'px-2.5 py-1 text-xs font-semibold'
        }`}
      >
        <BadgeCheck className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-emerald-600 dark:text-emerald-400 shrink-0`} />
        <span>Navia Verified</span>
        {!compact && (
          <span className="text-[10px] font-medium text-emerald-700/90 dark:text-emerald-300/90 hidden sm:inline">
            · ID · Insured · Rated · Site Visited
          </span>
        )}
      </button>

      {openAudit && (
        <div
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-label="Navia Verified 4-Pillar Trust Standard"
          className="fixed sm:absolute z-50 left-4 right-4 sm:left-0 sm:right-auto top-1/2 sm:top-full -translate-y-1/2 sm:translate-y-0 sm:mt-2 w-auto sm:w-80 rounded-xl border border-emerald-500/40 bg-white dark:bg-neutral-950 shadow-2xl p-4 text-left space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-bold text-xs uppercase tracking-wide">
                <BadgeCheck className="w-4 h-4 shrink-0" />
                <span>Navia Verified Standard</span>
              </div>
              {partnerName && (
                <div className="text-xs font-semibold text-neutral-950 dark:text-white mt-0.5 truncate max-w-[230px]">
                  {partnerName}
                </div>
              )}
              {(badgeCode || typeof rating === 'number') && (
                <div className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                  {badgeCode ? `${badgeCode}` : ''}
                  {badgeCode && typeof rating === 'number' ? ' · ' : ''}
                  {typeof rating === 'number' ? `Rated ${rating.toFixed(2)}★` : ''}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setOpenAudit(false)}
              aria-label="Close audit standard dialog"
              className="p-1 rounded-md text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {PILLAR_METADATA.map((item) => {
              const Icon = item.icon;
              const passed = pillars.includes(item.key);
              return (
                <div
                  key={item.key}
                  className="flex items-start gap-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black/60 p-2"
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      passed
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-neutral-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-neutral-900 dark:text-white flex items-center gap-1">
                      <span>{item.label}</span>
                      {passed && (
                        <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      )}
                    </div>
                    <p className="text-[10px] text-neutral-600 dark:text-neutral-400 leading-snug">
                      {item.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-500/30 p-2.5 text-[11px] text-emerald-900 dark:text-emerald-200 leading-snug">
            <strong>Escrow + Money-Back Guarantee:</strong> Your payment stays in escrow until you confirm service. Verified partner no-shows trigger automatic refund or instant rebooking from our funded reserve.
          </div>
        </div>
      )}

      {showMoneyBackNote && (
        <div className="mt-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-medium">
          ID Checked · Insured · Rated · Site Visited · Escrow Protected
        </div>
      )}
    </div>
  );
}
