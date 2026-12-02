import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Maximize2,
  ShieldAlert,
  Sparkles,
  UtensilsCrossed,
  Volume2,
  X,
} from 'lucide-react';
import {
  DIETARY_ALLERGY_CARDS,
  DIETARY_LANGUAGE_OPTIONS,
  resolveDietaryLangForCity,
} from '../data/discoveryPassportData';
import { MEDICAL_EMERGENCY_CARDS } from '../data/phaseUpgradesData';
import type { DietaryProfileId } from '../types';
import { OfflineBadge } from './OfflineBadge';

interface DietaryAllergyCardsProps {
  selectedCityId: string;
}

const ALL_SAFETY_CARDS = [...DIETARY_ALLERGY_CARDS, ...MEDICAL_EMERGENCY_CARDS];

export function DietaryAllergyCards({ selectedCityId }: DietaryAllergyCardsProps) {
  const [cardScope, setCardScope] = useState<'all' | 'dietary' | 'medical'>('all');
  const [selectedIds, setSelectedIds] = useState<DietaryProfileId[]>(['peanut_nut']);
  const [langCode, setLangCode] = useState<string>(() =>
    resolveDietaryLangForCity(selectedCityId)
  );
  const [customNoteEn, setCustomNoteEn] = useState('');
  const [customTranslated, setCustomTranslated] = useState<string | null>(null);
  const [translatingCustom, setTranslatingCustom] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fullScreenOpen, setFullScreenOpen] = useState(false);

  // Auto-sync destination restaurant kitchen language when city changes
  useEffect(() => {
    setLangCode(resolveDietaryLangForCity(selectedCityId));
    setCustomTranslated(null);
  }, [selectedCityId]);

  const activeLangObj = useMemo(
    () =>
      DIETARY_LANGUAGE_OPTIONS.find((l) => l.code === langCode) ||
      DIETARY_LANGUAGE_OPTIONS[0],
    [langCode]
  );

  const visibleCardsCatalog = useMemo(() => {
    if (cardScope === 'dietary') return DIETARY_ALLERGY_CARDS;
    if (cardScope === 'medical') return MEDICAL_EMERGENCY_CARDS;
    return ALL_SAFETY_CARDS;
  }, [cardScope]);

  const selectedCards = useMemo(
    () => ALL_SAFETY_CARDS.filter((c) => selectedIds.includes(c.id)),
    [selectedIds]
  );

  const toggleProfile = (id: DietaryProfileId) => {
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((x) => x !== id)
          : prev
        : [...prev, id]
    );
  };

  const handleTranslateCustom = async () => {
    const text = customNoteEn.trim();
    if (!text || translatingCustom) return;
    setTranslatingCustom(true);
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          targetLang: activeLangObj.label,
        }),
      });
      const rawText = await res.text();
      let data: { translatedText?: string } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as { translatedText?: string }) : {};
      } catch {
        data = {};
      }
      if (res.ok && data.translatedText) {
        setCustomTranslated(data.translatedText);
      } else {
        setCustomTranslated(text);
      }
    } catch {
      setCustomTranslated(text);
    } finally {
      setTranslatingCustom(false);
    }
  };

  const speakLocalCard = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const lines = selectedCards.map((c) => {
      const tr = c.translations[langCode] || c.translations.en;
      return `${tr.headline}. ${tr.statement}`;
    });
    if (customTranslated) lines.push(customTranslated);
    const utter = new SpeechSynthesisUtterance(lines.join(' '));
    utter.lang = activeLangObj.speechLocale;
    utter.rate = 0.9;
    window.speechSynthesis.speak(utter);
  };

  const copyCardText = async () => {
    const lines = selectedCards.map((c) => {
      const tr = c.translations[langCode] || c.translations.en;
      return `[${tr.headline}]\n${tr.statement}\nAvoid: ${tr.avoidList}`;
    });
    if (customTranslated) {
      lines.push(`\nCustom Note:\n${customTranslated}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard disabled
    }
  };

  return (
    <section className="p-6 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-orange-600 dark:text-orange-400">
            <ShieldAlert className="w-4 h-4" />
            <span>Restaurant Kitchen &amp; Medical Emergency Translator Card</span>
            <OfflineBadge label="Available Offline" compact />
          </div>
          <h3 className="font-display text-lg font-bold text-neutral-950 dark:text-white">
            Dietary, Allergy &amp; Medical Emergency Cards
          </h3>
          <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-2xl">
            Show full-screen translated cards for food allergies, dietary laws (Halal, Kosher, Vegan), or medical emergencies (EpiPen, Asthma, Diabetes, Hospital).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={langCode}
            onChange={(e) => {
              setLangCode(e.target.value);
              setCustomTranslated(null);
            }}
            aria-label="Dietary card restaurant language"
            className="px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white font-medium cursor-pointer"
          >
            {DIETARY_LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setFullScreenOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Show Full-Screen Card</span>
          </button>
        </div>
      </div>

      {/* Category Switcher + Multi-Select Profiles */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: 'All Cards' },
            { id: 'dietary', label: 'Dietary & Allergies' },
            { id: 'medical', label: 'Medical Emergencies' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setCardScope(tab.id);
              if (tab.id === 'medical' && !selectedIds.some((id) => id.startsWith('medical_'))) {
                setSelectedIds(['medical_anaphylaxis']);
              }
            }}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
              cardScope === tab.id
                ? 'bg-neutral-950 dark:bg-white text-white dark:text-black'
                : 'border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {visibleCardsCatalog.map((card) => {
          const active = selectedIds.includes(card.id);
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => toggleProfile(card.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? card.severity === 'allergy' || card.severity === 'medical'
                    ? 'border-red-500 bg-red-600 text-white'
                    : 'border-orange-500 bg-orange-600 text-white'
                  : 'border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-700 dark:text-neutral-300 hover:border-orange-400'
              }`}
            >
              {card.label}
            </button>
          );
        })}
      </div>

      {/* Bilingual Waiter Card Preview */}
      <div className="rounded-xl border-2 border-red-500/50 dark:border-orange-500/40 bg-neutral-950 text-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-xs font-semibold text-orange-400">
            <UtensilsCrossed className="w-4 h-4" />
            <span>PLEASE READ BEFORE PREPARING MY FOOD · {activeLangObj.label}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={speakLocalCard}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/20 hover:border-orange-400 text-xs font-medium cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-orange-400" />
              <span>Speak Aloud</span>
            </button>
            <button
              type="button"
              onClick={() => void copyCardText()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-white/20 hover:border-orange-400 text-xs font-medium cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Card</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {selectedCards.map((card) => {
            const tr = card.translations[langCode] || card.translations.en;
            return (
              <div
                key={card.id}
                className="p-4 rounded-lg bg-white/5 border border-white/10 space-y-2"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-red-400">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{tr.headline}</span>
                </div>
                <p className="text-sm sm:text-base font-medium leading-relaxed text-white">
                  {tr.statement}
                </p>
                <div className="text-xs text-neutral-300">
                  <strong className="text-orange-300">Avoid:</strong> {tr.avoidList}
                </div>
                {langCode !== 'en' && (
                  <div className="text-[11px] text-neutral-400 pt-1 border-t border-white/10">
                    English Check: {card.englishStatement}
                  </div>
                )}
              </div>
            );
          })}

          {customTranslated && (
            <div className="p-4 rounded-lg bg-orange-950/50 border border-orange-500/40 space-y-1">
              <div className="text-xs font-semibold text-orange-300">
                CUSTOM RESTRICTION NOTE ({activeLangObj.label})
              </div>
              <p className="text-sm font-medium text-white">{customTranslated}</p>
            </div>
          )}
        </div>
      </div>

      {/* Optional Custom Allergy / Restriction Translator */}
      <div className="flex flex-col sm:flex-row gap-2 pt-1">
        <input
          type="text"
          maxLength={220}
          value={customNoteEn}
          onChange={(e) => setCustomNoteEn(e.target.value)}
          placeholder="Optional extra instruction (e.g. No sesame seeds, sesame oil, or raw egg yolk)..."
          className="flex-1 px-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-white"
        />
        <button
          type="button"
          disabled={!customNoteEn.trim() || translatingCustom}
          onClick={() => void handleTranslateCustom()}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-neutral-950 dark:bg-orange-600 hover:bg-neutral-800 dark:hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{translatingCustom ? 'Translating...' : 'Add & Translate Note'}</span>
        </button>
      </div>

      {/* Full-Screen Waiter Show Mode */}
      {fullScreenOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full Screen Dietary Waiter Card"
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-2xl rounded-2xl border-2 border-red-500 bg-neutral-950 text-white p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-3">
              <div>
                <div className="text-xs font-semibold text-red-400">
                  FOR THE CHEF &amp; SERVER · {activeLangObj.label.toUpperCase()}
                </div>
                <h4 className="font-display text-xl font-bold text-white mt-0.5">
                  Urgent Food Safety &amp; Dietary Card
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setFullScreenOpen(false)}
                aria-label="Close full-screen dietary card"
                className="p-2 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {selectedCards.map((card) => {
                const tr = card.translations[langCode] || card.translations.en;
                return (
                  <div
                    key={card.id}
                    className="p-4 rounded-xl bg-white/5 border border-white/15 space-y-2"
                  >
                    <div className="text-base font-bold text-red-400">{tr.headline}</div>
                    <p className="text-lg font-medium leading-relaxed text-white">
                      {tr.statement}
                    </p>
                    <div className="text-sm text-orange-300">Avoid: {tr.avoidList}</div>
                  </div>
                );
              })}

              {customTranslated && (
                <div className="p-4 rounded-xl bg-orange-950/60 border border-orange-500/40">
                  <div className="text-xs font-semibold text-orange-300">
                    CUSTOM DIETARY NOTE
                  </div>
                  <p className="text-base font-medium text-white mt-1">{customTranslated}</p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={speakLocalCard}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-white/25 hover:border-orange-400 text-xs font-semibold cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-orange-400" />
                <span>Play Audio Translation</span>
              </button>
              <button
                type="button"
                onClick={() => setFullScreenOpen(false)}
                className="px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
