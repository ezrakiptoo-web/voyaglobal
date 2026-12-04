import { useEffect, useState } from 'react';
import { Brain, Edit3, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import type { ConciergeMemoryItem } from '../../types';

const MEM_KEY_PREFIX = 'vg_concierge_memory_v1_';
const CONSENT_KEY_PREFIX = 'vg_concierge_consent_v1_';

export function loadConciergeMemory(uid: string): {
  consentGranted: boolean;
  items: ConciergeMemoryItem[];
} {
  if (typeof window === 'undefined') {
    return { consentGranted: false, items: [] };
  }
  try {
    const consent = localStorage.getItem(`${CONSENT_KEY_PREFIX}${uid}`) === 'true';
    const raw = localStorage.getItem(`${MEM_KEY_PREFIX}${uid}`);
    const items = raw ? (JSON.parse(raw) as ConciergeMemoryItem[]) : [];
    return { consentGranted: consent, items: Array.isArray(items) ? items : [] };
  } catch {
    return { consentGranted: false, items: [] };
  }
}

export function saveConciergeMemory(
  uid: string,
  consentGranted: boolean,
  items: ConciergeMemoryItem[]
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${CONSENT_KEY_PREFIX}${uid}`, consentGranted ? 'true' : 'false');
    localStorage.setItem(`${MEM_KEY_PREFIX}${uid}`, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

interface ConciergeMemoryPanelProps {
  uid: string;
}

export function ConciergeMemoryPanel({ uid }: ConciergeMemoryPanelProps) {
  const initial = loadConciergeMemory(uid);
  const [consentGranted, setConsentGranted] = useState(initial.consentGranted);
  const [items, setItems] = useState<ConciergeMemoryItem[]>(
    initial.items.length > 0
      ? initial.items
      : [
          {
            id: 'mem-default-1',
            category: 'pace',
            label: 'Travel Pace',
            value: 'Balanced mornings with cultural stops and relaxed dinners',
            updatedAtMs: Date.now(),
          },
          {
            id: 'mem-default-2',
            category: 'budget',
            label: 'Comfort Tier',
            value: 'Mid-range to boutique eco-lodges with verified pickup',
            updatedAtMs: Date.now(),
          },
        ]
  );
  const [category, setCategory] = useState<ConciergeMemoryItem['category']>('diet');
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    saveConciergeMemory(uid, consentGranted, items);
  }, [uid, consentGranted, items]);

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !value.trim()) return;
    if (editingId) {
      setItems((prev) =>
        prev.map((m) =>
          m.id === editingId
            ? { ...m, category, label: label.trim(), value: value.trim(), updatedAtMs: Date.now() }
            : m
        )
      );
      setEditingId(null);
    } else {
      setItems((prev) => [
        {
          id: `mem-${Date.now().toString(36)}`,
          category,
          label: label.trim(),
          value: value.trim(),
          updatedAtMs: Date.now(),
        },
        ...prev,
      ]);
    }
    setLabel('');
    setValue('');
  };

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#0B1D3A] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Brain className="w-5 h-5 text-[#0D9488] shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-base font-bold text-[#0B1D3A] dark:text-white">
              What Navia Knows About My Taste (Concierge Memory)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your AI Concierge uses these saved preferences only when explicit consent is turned ON. Edit or erase anytime.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setConsentGranted((c) => !c)}
          className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
            consentGranted
              ? 'bg-emerald-600 text-white'
              : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          {consentGranted ? 'Memory Personalization: ON' : 'Memory Personalization: OFF (Opt-In)'}
        </button>
      </div>

      <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-500/25 px-3.5 py-2.5 text-[11px] text-teal-900 dark:text-teal-200 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 shrink-0 text-[#0D9488]" />
        <span>
          Stored locally in your private profile and sent to Gemini only when you opt in to context-aware answers.
        </span>
      </div>

      <form onSubmit={handleSaveItem} className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as ConciergeMemoryItem['category'])}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
        >
          <option value="pace">Travel Pace</option>
          <option value="diet">Dietary / Allergy</option>
          <option value="budget">Budget Comfort</option>
          <option value="accessibility">Accessibility</option>
          <option value="style">Stay &amp; Activity Style</option>
        </select>
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Preference title (e.g. Vegetarian)"
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
        />
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Details (e.g. No shellfish, prefers window seats)"
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
        />
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#0D9488] text-white font-bold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{editingId ? 'Update' : 'Save Preference'}</span>
        </button>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {items.map((item) => (
          <div
            key={item.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3 flex items-start justify-between gap-2 text-xs"
          >
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#0D9488]">
                {item.category}
              </span>
              <div className="font-bold text-[#0B1D3A] dark:text-white">{item.label}</div>
              <div className="text-slate-600 dark:text-slate-300 mt-0.5">{item.value}</div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditingId(item.id);
                  setCategory(item.category);
                  setLabel(item.label);
                  setValue(item.value);
                }}
                aria-label="Edit preference"
                className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                aria-label="Delete preference"
                className="p-1.5 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-950/40 text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
