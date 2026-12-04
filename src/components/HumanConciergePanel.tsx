import { useEffect, useState } from 'react';
import {
  Clock,
  Crown,
  Headphones,
  Lock,
  MessageSquare,
  Send,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { auth } from '../firebase';
import type {
  HumanConciergeAgent,
  HumanConciergeRequestRecord,
  SubscriptionTier,
} from '../types';
import { safeParseResponseJson } from '../utils/safeFetch';

interface HumanConciergePanelProps {
  selectedCityId: string;
  userName: string;
  subscriptionTier: SubscriptionTier;
  isAdmin?: boolean;
  onUpgradeToVip?: () => void;
}

export function HumanConciergePanel({
  selectedCityId,
  userName,
  subscriptionTier,
  isAdmin = false,
  onUpgradeToVip,
}: HumanConciergePanelProps) {
  const isVipOrOwner = isAdmin || subscriptionTier === 'vip';

  const [agents, setAgents] = useState<HumanConciergeAgent[]>([]);
  const [requests, setRequests] = useState<HumanConciergeRequestRecord[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string>('');
  const [subject, setSubject] = useState('');
  const [urgency, setUrgency] = useState<'standard' | 'same_day' | 'complex_multi_stop'>(
    'complex_multi_stop'
  );
  const [initialMessage, setInitialMessage] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/concierge/human/agents?cityId=${encodeURIComponent(selectedCityId)}`)
      .then((r) => r.json())
      .then((json: { agents?: HumanConciergeAgent[] }) => {
        if (Array.isArray(json?.agents)) {
          setAgents(json.agents);
          if (json.agents.length > 0) {
            const localMatch = json.agents.find((a) => a.cityId === selectedCityId);
            if (localMatch) {
              setSelectedAgentId(localMatch.id);
            } else if (!selectedAgentId) {
              setSelectedAgentId(json.agents[0].id);
            }
          }
        }
      })
      .catch(() => {});
  }, [selectedCityId, selectedAgentId]);

  useEffect(() => {
    if (!isVipOrOwner) return;
    const loadRequests = async () => {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) return;
      const resp = await fetch('/api/concierge/human/requests', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const parsed = await safeParseResponseJson<{
        requests?: HumanConciergeRequestRecord[];
      }>(resp);
      if (resp.ok && Array.isArray(parsed.data?.requests)) {
        setRequests(parsed.data.requests);
      }
    };
    void loadRequests();
  }, [isVipOrOwner]);

  const activeAgent =
    agents.find((a) => a.id === selectedAgentId) ||
    agents.find((a) => a.cityId === selectedCityId) ||
    agents[0];

  const handleSubmitRequest = async () => {
    setError(null);
    if (!subject.trim() || !initialMessage.trim()) {
      setError('Enter a subject and explain what complex plan or local arrangement you need.');
      return;
    }
    setBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) throw new Error('Sign in required.');
      const resp = await fetch('/api/concierge/human/requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          userName,
          cityId: activeAgent?.cityId || selectedCityId,
          agentId: activeAgent?.id,
          subject,
          urgency,
          initialMessage,
          subscriptionTier,
        }),
      });
      const parsed = await safeParseResponseJson<{
        request?: HumanConciergeRequestRecord;
        error?: string;
      }>(resp);
      if (!resp.ok || !parsed.data?.request) {
        throw new Error(parsed.data?.error || 'Could not reach Human Concierge.');
      }
      setRequests((prev) => [parsed.data!.request!, ...prev]);
      setSubject('');
      setInitialMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send concierge request.');
    } finally {
      setBusy(false);
    }
  };

  const handleReply = async (requestId: string) => {
    const body = (replyDrafts[requestId] || '').trim();
    if (!body) return;
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    const resp = await fetch(
      `/api/concierge/human/requests/${encodeURIComponent(requestId)}/reply`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ userName, body }),
      }
    );
    const parsed = await safeParseResponseJson<{
      request?: HumanConciergeRequestRecord;
    }>(resp);
    if (resp.ok && parsed.data?.request) {
      setRequests((prev) =>
        prev.map((r) => (r.id === requestId ? parsed.data!.request! : r))
      );
      setReplyDrafts((prev) => ({ ...prev, [requestId]: '' }));
    }
  };

  return (
    <div className="rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-950 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white flex items-center gap-2">
            <Headphones className="w-4 h-4 text-orange-500" />
            <span>Human Concierge (Premium) · Dedicated Local Specialists</span>
          </h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400">
            Real city specialists answer complex multi-stop permits, hard-to-book tables, private group weddings &amp; VIP airport handoffs during live local desk hours (08:00–22:00 local).
          </p>
        </div>

        <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/35 text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
          <Crown className="w-3.5 h-3.5" />
          <span>{isVipOrOwner ? 'VIP Concierge Unlocked' : 'Premium VIP Desk'}</span>
        </span>
      </div>

      {/* Live Local Agents Directory */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {agents.slice(0, 6).map((agent) => (
          <button
            key={agent.id}
            type="button"
            onClick={() => setSelectedAgentId(agent.id)}
            className={`text-left rounded-xl border p-3 transition-colors cursor-pointer ${
              activeAgent?.id === agent.id
                ? 'border-orange-500 bg-orange-500/10'
                : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 hover:border-orange-500/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-xs text-neutral-950 dark:text-white flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                {agent.name}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                  agent.isOnDutyNow
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {agent.isOnDutyNow ? 'On Duty' : 'After Hours'}
              </span>
            </div>
            <div className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 mt-0.5">
              {agent.city}, {agent.country} · {agent.localTimeLabel} local
            </div>
            <div className="text-[11px] text-neutral-500 mt-1 line-clamp-1">
              {agent.specialties.join(' · ')}
            </div>
            <div className="text-[10px] text-neutral-500 flex items-center gap-1 mt-1">
              <Clock className="w-3 h-3" />
              <span>{agent.statusNote}</span>
            </div>
          </button>
        ))}
      </div>

      {!isVipOrOwner ? (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Lock className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold text-neutral-950 dark:text-white">
                Direct Human Agent Escalation Requires Premium Concierge (VIP)
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-300">
                Upgrade to VIP to message {activeAgent?.name || 'our local agents'} directly for bespoke reservations, multi-city charters &amp; white-glove problem solving.
              </p>
            </div>
          </div>
          {onUpgradeToVip && (
            <button
              type="button"
              onClick={onUpgradeToVip}
              className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Upgrade to VIP Concierge</span>
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span>
                Message {activeAgent?.name || 'Local Concierge'} ({activeAgent?.city})
              </span>
              <span className="text-[11px] font-normal text-neutral-500">
                {activeAgent?.statusNote}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Request title (e.g. Helicopter transfer + surprise proposal dinner)"
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
              />
              <select
                value={urgency}
                onChange={(e) =>
                  setUrgency(
                    e.target.value as 'standard' | 'same_day' | 'complex_multi_stop'
                  )
                }
                className="px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
              >
                <option value="complex_multi_stop">Complex Multi-Stop Plan</option>
                <option value="same_day">Same-Day VIP Assistance</option>
                <option value="standard">Advance Local Arrangement</option>
              </select>
            </div>

            <textarea
              rows={2}
              value={initialMessage}
              onChange={(e) => setInitialMessage(e.target.value)}
              placeholder="Explain dates, group size, dietary/accessibility needs, or requests the AI planner couldn't book directly..."
              className="w-full px-3 py-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
            />

            {error && <div className="text-xs text-rose-500">{error}</div>}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSubmitRequest()}
              className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{busy ? 'Dispatching to Local Desk...' : 'Send to Human Concierge'}</span>
            </button>
          </div>

          {requests.length > 0 && (
            <div className="space-y-3">
              <div className="text-xs font-bold text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-orange-500" />
                <span>Your Live Concierge Requests ({requests.length})</span>
              </div>
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/50 p-3.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-neutral-950 dark:text-white">
                      {req.subject} — {req.agentName} ({req.city})
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        req.status === 'active_agent'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {req.status === 'active_agent'
                        ? 'Agent Active'
                        : 'Queued for Opening Hours'}
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {req.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-2 rounded-lg text-xs ${
                          m.sender === 'agent'
                            ? 'bg-emerald-500/10 border border-emerald-500/25'
                            : 'bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800'
                        }`}
                      >
                        <div className="font-bold text-[10px] opacity-75">{m.senderName}</div>
                        <div className="mt-0.5">{m.body}</div>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={replyDrafts[req.id] || ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({
                          ...prev,
                          [req.id]: e.target.value,
                        }))
                      }
                      placeholder="Reply to your concierge specialist..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void handleReply(req.id)}
                      className="px-3 py-1.5 rounded-lg bg-orange-500 text-black text-xs font-bold cursor-pointer"
                    >
                      Reply
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
