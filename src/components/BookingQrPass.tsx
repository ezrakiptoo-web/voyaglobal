import React, { useMemo } from 'react';
import { ShieldCheck, QrCode, Copy, Check } from 'lucide-react';

interface BookingQrPassProps {
  bookingCode: string;
  itemTitle: string;
  placeName: string;
  checkInDate: string;
  status: 'confirmed' | 'completed' | 'cancelled';
  cancellationPolicy?: string;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const BookingQrPass: React.FC<BookingQrPassProps> = ({
  bookingCode,
  itemTitle,
  placeName,
  checkInDate,
  status,
  cancellationPolicy,
}) => {
  const [copied, setCopied] = React.useState(false);

  const matrix = useMemo(() => {
    const size = 15;
    const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
    let seed = hashSeed(bookingCode || itemTitle);

    const drawFinder = (r0: number, c0: number) => {
      for (let r = 0; r < 5; r += 1) {
        for (let c = 0; c < 5; c += 1) {
          const border = r === 0 || r === 4 || c === 0 || c === 4;
          const center = r === 2 && c === 2;
          grid[r0 + r][c0 + c] = border || center;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 5);
    drawFinder(size - 5, 0);

    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const inTopLeft = r < 6 && c < 6;
        const inTopRight = r < 6 && c >= size - 6;
        const inBottomLeft = r >= size - 6 && c < 6;
        if (inTopLeft || inTopRight || inBottomLeft) continue;
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        grid[r][c] = (seed & 3) !== 0;
      }
    }
    return grid;
  }, [bookingCode, itemTitle]);

  const handleCopy = () => {
    navigator.clipboard?.writeText(bookingCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50/90 dark:bg-neutral-900/80 p-3 flex flex-col sm:flex-row items-start sm:items-center gap-3">
      <div className="rounded-lg bg-white p-2 border border-neutral-200 shrink-0 shadow-xs">
        <svg
          width="84"
          height="84"
          viewBox="0 0 15 15"
          className={status === 'cancelled' ? 'opacity-35 grayscale' : ''}
          aria-label={`QR verification code ${bookingCode}`}
        >
          {matrix.map((row, rIdx) =>
            row.map((on, cIdx) =>
              on ? (
                <rect
                  key={`${rIdx}-${cIdx}`}
                  x={cIdx}
                  y={rIdx}
                  width="1"
                  height="1"
                  fill="#09090b"
                />
              ) : null
            )
          )}
        </svg>
      </div>

      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-600 dark:text-orange-400">
            <QrCode className="w-3.5 h-3.5" />
            <span>QR Check-In Pass</span>
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2 py-0.5 font-mono text-xs font-bold text-neutral-900 dark:text-neutral-100 hover:border-orange-500 transition"
          >
            <span>{bookingCode}</span>
            {copied ? (
              <Check className="w-3 h-3 text-emerald-500" />
            ) : (
              <Copy className="w-3 h-3 text-neutral-400" />
            )}
          </button>
        </div>

        <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
          {placeName} · {checkInDate}
        </p>

        <p className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Book through the app for price protection and verified service.</span>
        </p>

        {cancellationPolicy && (
          <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
            Policy: {cancellationPolicy}
          </p>
        )}
      </div>
    </div>
  );
};
