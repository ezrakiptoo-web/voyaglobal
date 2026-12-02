import { useEffect, useState } from 'react';
import { Bell, Check, Pause, Play, Plus, Timer, Trash2 } from 'lucide-react';
import type { TourActivityRecord } from '../types';
import { getT } from '../i18n/translations';

interface TourTimerPanelProps {
  activities: TourActivityRecord[];
  language: string;
  onAddActivity: (title: string, locationName: string, durationMinutes: number) => Promise<void>;
  onUpdateActivity: (
    id: string,
    patch: { status: TourActivityRecord['status']; targetTimestampMs: number }
  ) => Promise<void>;
  onDeleteActivity: (id: string) => Promise<void>;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.52);
  } catch {
    // Ignore audio context block if user has not interacted
  }
}

export function TourTimerPanel({
  activities,
  language,
  onAddActivity,
  onUpdateActivity,
  onDeleteActivity,
}: TourTimerPanelProps) {
  const t = getT(language);
  const [title, setTitle] = useState('');
  const [locationName, setLocationName] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [nowMs, setNowMs] = useState(Date.now());
  const [alertActivity, setAlertActivity] = useState<string | null>(null);
  const [notifiedIds, setNotifiedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    for (const act of activities) {
      if (
        act.status === 'active' &&
        act.targetTimestampMs <= nowMs &&
        !notifiedIds[act.id]
      ) {
        setNotifiedIds((prev) => ({ ...prev, [act.id]: true }));
        setAlertActivity(`${act.title} (${act.locationName}) reminder time reached!`);
        playGentleChime();
      }
    }
  }, [activities, nowMs, notifiedIds]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onAddActivity(
      title.trim(),
      locationName.trim() || 'Current Destination',
      Math.max(1, durationMinutes)
    );
    setTitle('');
    setLocationName('');
  };

  const formatRemaining = (targetMs: number, status: TourActivityRecord['status']) => {
    if (status === 'completed') return 'Completed';
    const diff = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
    if (diff === 0) return 'Due Now';
    const hrs = Math.floor(diff / 3600);
    const mins = Math.floor((diff % 3600) / 60);
    const secs = diff % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Timer className="w-5 h-5 text-orange-600 dark:text-orange-400" />
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
            {t.tourTimerTitle}
          </h3>
        </div>
        <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400 tabular-nums">
          {activities.filter((a) => a.status === 'active').length} active
        </span>
      </div>

      {alertActivity && (
        <div
          role="status"
          className="p-3 rounded-lg bg-orange-50 dark:bg-orange-950/50 border border-orange-300 dark:border-orange-500/40 flex items-center justify-between gap-3 text-xs text-orange-950 dark:text-orange-200"
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <Bell className="w-4 h-4 shrink-0" />
            {alertActivity}
          </span>
          <button
            type="button"
            onClick={() => setAlertActivity(null)}
            className="underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tour activity (e.g. Helicopter Boarding)"
          required
          className="sm:col-span-5 px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
        />
        <input
          type="text"
          value={locationName}
          onChange={(e) => setLocationName(e.target.value)}
          placeholder="Place / Terminal"
          className="sm:col-span-3 px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100"
        />
        <select
          value={durationMinutes}
          onChange={(e) => setDurationMinutes(Number(e.target.value))}
          aria-label="Duration minutes"
          className="sm:col-span-2 px-2.5 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 font-mono"
        >
          <option value={1} className="bg-white dark:bg-neutral-950">1 min</option>
          <option value={15} className="bg-white dark:bg-neutral-950">15 min</option>
          <option value={30} className="bg-white dark:bg-neutral-950">30 min</option>
          <option value={45} className="bg-white dark:bg-neutral-950">45 min</option>
          <option value={60} className="bg-white dark:bg-neutral-950">1 hour</option>
          <option value={120} className="bg-white dark:bg-neutral-950">2 hours</option>
        </select>
        <button
          type="submit"
          className="sm:col-span-2 py-2 px-3 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Start</span>
        </button>
      </form>

      {activities.length === 0 ? (
        <p className="text-xs text-neutral-500 dark:text-neutral-400">
          Add a countdown reminder for museum entries, flight boarding, taxi pickups, or dinner tours.
        </p>
      ) : (
        <div className="divide-y divide-neutral-100 dark:divide-orange-500/15">
          {activities.map((act) => (
            <div
              key={act.id}
              className="py-2.5 flex items-center justify-between gap-3 text-xs"
            >
              <div className="min-w-0">
                <div
                  className={`font-semibold truncate ${
                    act.status === 'completed'
                      ? 'line-through text-neutral-400'
                      : 'text-neutral-950 dark:text-neutral-100'
                  }`}
                >
                  {act.title}
                </div>
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                  {act.locationName} · {act.durationMinutes} min timer
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono font-semibold text-orange-600 dark:text-orange-400 tabular-nums">
                  {formatRemaining(act.targetTimestampMs, act.status)}
                </span>

                {act.status !== 'completed' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateActivity(act.id, {
                          status: act.status === 'active' ? 'paused' : 'active',
                          targetTimestampMs:
                            act.status === 'paused'
                              ? Date.now() + act.durationMinutes * 60000
                              : act.targetTimestampMs,
                        })
                      }
                      aria-label={act.status === 'active' ? 'Pause timer' : 'Resume timer'}
                      className="p-1.5 rounded border border-neutral-200 dark:border-orange-500/25 hover:bg-orange-50 dark:hover:bg-neutral-900 cursor-pointer"
                    >
                      {act.status === 'active' ? (
                        <Pause className="w-3 h-3" />
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateActivity(act.id, {
                          status: 'completed',
                          targetTimestampMs: act.targetTimestampMs,
                        })
                      }
                      aria-label="Mark completed"
                      className="p-1.5 rounded border border-neutral-200 dark:border-orange-500/25 hover:bg-orange-50 dark:hover:bg-orange-950 text-orange-600 dark:text-orange-400 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => onDeleteActivity(act.id)}
                  aria-label="Delete reminder"
                  className="p-1.5 rounded border border-neutral-200 dark:border-orange-500/25 hover:bg-red-50 dark:hover:bg-red-950 text-red-600 dark:text-red-400 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
