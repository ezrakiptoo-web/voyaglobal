import React from 'react';

export interface ActiveTypingPeer {
  sessionId: string;
  senderUid: string;
  senderName: string;
  startedAtMs: number;
}

interface TypingIndicatorProps {
  typers: ActiveTypingPeer[];
  fallbackTypingName?: string | null;
  wsConnected?: boolean;
}

export const TypingIndicator: React.FC<TypingIndicatorProps> = ({
  typers,
  fallbackTypingName,
}) => {
  const names = React.useMemo(() => {
    const clean = typers
      .map((t) => t.senderName.trim())
      .filter((name, idx, arr) => Boolean(name) && arr.indexOf(name) === idx);
    if (clean.length === 0 && fallbackTypingName) {
      return [fallbackTypingName];
    }
    return clean;
  }, [typers, fallbackTypingName]);

  if (names.length === 0) {
    return null;
  }

  const label =
    names.length === 1
      ? `${names[0]} is typing`
      : names.length === 2
        ? `${names[0]} & ${names[1]} are typing`
        : `${names[0]} and ${names.length - 1} others are typing`;

  return (
    <div
      role="status"
      aria-live="polite"
      className="px-3.5 py-1.5 mb-2 rounded-lg border border-teal-200/80 dark:border-teal-500/25 bg-teal-50/70 dark:bg-teal-950/35 inline-flex items-center gap-2.5 text-[11px] font-medium text-[#0D9488] dark:text-teal-300"
    >
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488] dark:bg-teal-300 animate-bounce motion-reduce:animate-none [animation-delay:-0.3s]" />
        <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488] dark:bg-teal-300 animate-bounce motion-reduce:animate-none [animation-delay:-0.15s]" />
        <span className="w-1.5 h-1.5 rounded-full bg-[#0D9488] dark:bg-teal-300 animate-bounce motion-reduce:animate-none" />
      </span>
      <span>{label}…</span>
    </div>
  );
};
