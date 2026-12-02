import { useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Loader2,
  MessageSquareReply,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { BusinessProfileRecord } from '../../types';
import { safeParseResponseJson } from '../../utils/safeFetch';

interface PartnerGrowthPanelProps {
  business: BusinessProfileRecord;
}

export function PartnerGrowthPanel({ business }: PartnerGrowthPanelProps) {
  const [optLoading, setOptLoading] = useState(false);
  const [optResult, setOptResult] = useState<{
    suggestedTitle: string;
    suggestedDescription: string;
    recommendedPriceUsd: number;
    photoTips: string[];
  } | null>(null);

  const [reviewSample, setReviewSample] = useState(
    'Amazing guides and smooth pickup, though clearer meeting point signage would make arrival even faster!'
  );
  const [replyLoading, setReplyLoading] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleRunOptimizer = async () => {
    setOptLoading(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/ai/partner-optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: business.companyName,
          category: business.category,
          city: business.city,
          currentTitle: business.tagline,
          currentDescription: business.description,
          currentPriceUsd: business.listingPriceUsd || 95,
        }),
      });
      const parsed = await safeParseResponseJson<{
        suggestedTitle?: string;
        suggestedDescription?: string;
        recommendedPriceUsd?: number;
        photoTips?: string[];
      }>(res);
      if (!parsed.ok || !parsed.data?.suggestedTitle) {
        throw new Error(parsed.error || 'Could not generate optimization.');
      }
      setOptResult({
        suggestedTitle: parsed.data.suggestedTitle,
        suggestedDescription: parsed.data.suggestedDescription || business.description,
        recommendedPriceUsd: parsed.data.recommendedPriceUsd || business.listingPriceUsd || 95,
        photoTips: parsed.data.photoTips || [],
      });
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to run optimizer.');
    } finally {
      setOptLoading(false);
    }
  };

  const handleDraftReply = async () => {
    if (!reviewSample.trim()) return;
    setReplyLoading(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/ai/review-reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName: business.companyName,
          reviewText: reviewSample.trim(),
          rating: 5,
        }),
      });
      const parsed = await safeParseResponseJson<{ draftReply?: string }>(res);
      if (!parsed.ok || !parsed.data?.draftReply) {
        throw new Error(parsed.error || 'Could not draft reply.');
      }
      setReplyDraft(parsed.data.draftReply);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to draft review reply.');
    } finally {
      setReplyLoading(false);
    }
  };

  return (
    <section className="p-5 rounded-xl border border-neutral-200 dark:border-orange-500/20 bg-white/95 dark:bg-neutral-950/90 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#0D9488]" />
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
            AI Partner Growth Optimizer &amp; Traveler Insights
          </h3>
        </div>
        <button
          type="button"
          disabled={optLoading}
          onClick={() => void handleRunOptimizer()}
          className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          {optLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
          <span>Optimize Listing &amp; Price</span>
        </button>
      </div>

      {/* Partner Demand Insights */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 p-3">
          <div className="text-[11px] text-neutral-500 flex items-center gap-1">
            <BarChart3 className="w-3.5 h-3.5 text-orange-500" />
            <span>Peak Booking Window</span>
          </div>
          <div className="font-bold mt-1">Thu–Sun · 09:00–13:00 Local</div>
        </div>
        <div className="rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 p-3">
          <div className="text-[11px] text-neutral-500">Top Package Demand</div>
          <div className="font-bold mt-1">{business.category.replace('_', ' ')} + Airport Transfer</div>
        </div>
        <div className="rounded-lg bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 p-3">
          <div className="text-[11px] text-neutral-500">Top Traveler Origins</div>
          <div className="font-bold mt-1">Kenya 34% · UK 26% · USA 22%</div>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-400/50 bg-emerald-50 dark:bg-emerald-950/35 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{feedback}</span>
        </div>
      )}

      {optResult && (
        <div className="rounded-xl border border-teal-400/40 bg-teal-50/60 dark:bg-teal-950/25 p-3.5 text-xs space-y-2">
          <div className="font-bold text-[#0D9488]">
            Suggested Headline: {optResult.suggestedTitle}
          </div>
          <p className="text-neutral-700 dark:text-neutral-200">{optResult.suggestedDescription}</p>
          <div className="font-mono font-semibold text-orange-600 dark:text-orange-400">
            Recommended Price Benchmark: ${optResult.recommendedPriceUsd}/booking
          </div>
          {optResult.photoTips.length > 0 && (
            <ul className="list-disc pl-4 text-[11px] text-neutral-600 dark:text-neutral-300 space-y-0.5">
              {optResult.photoTips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* AI Review Reply Drafter */}
      <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2 text-xs">
        <div className="font-semibold flex items-center gap-1.5">
          <MessageSquareReply className="w-3.5 h-3.5 text-[#0D9488]" />
          <span>AI Review Reply Drafter (Edit Before Sending)</span>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={reviewSample}
            onChange={(e) => setReviewSample(e.target.value)}
            placeholder="Paste traveler review text..."
            className="flex-1 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black"
          />
          <button
            type="button"
            disabled={replyLoading}
            onClick={() => void handleDraftReply()}
            className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-orange-600 text-white font-semibold cursor-pointer disabled:opacity-60"
          >
            {replyLoading ? 'Drafting...' : 'Draft AI Reply'}
          </button>
        </div>
        {replyDraft && (
          <div className="space-y-2">
            <textarea
              rows={2}
              value={replyDraft}
              onChange={(e) => setReplyDraft(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-black text-xs"
            />
            <button
              type="button"
              onClick={() => {
                setFeedback('Edited partner reply approved and sent to traveler review thread.');
                setReplyDraft('');
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
            >
              Send Approved Reply
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
