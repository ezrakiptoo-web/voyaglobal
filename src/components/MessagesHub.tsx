import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Car,
  CheckCheck,
  Headphones,
  MessageSquare,
  Phone,
  Plane,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import {
  AIRPORT_HUBS,
  GLOBAL_CITIES,
  MOBILITY_LISTINGS,
  STAY_LISTINGS,
} from '../data/globalData';
import type {
  BookingRecord,
  MessageRole,
  TravelMessageRecord,
} from '../types';

interface ConversationThread {
  threadId: string;
  counterpartName: string;
  counterpartRole: MessageRole;
  city: string;
  phone: string;
  subtitle: string;
  isBooked?: boolean;
}

interface MessagesHubProps {
  selectedCityId: string;
  languageName: string;
  bookings: BookingRecord[];
  messages: TravelMessageRecord[];
  onSendMessage: (payload: {
    threadId: string;
    counterpartName: string;
    counterpartRole: MessageRole;
    city: string;
    phone: string;
    body: string;
    history: Array<{ sender: 'user' | 'counterpart'; body: string }>;
  }) => Promise<void>;
  onMarkThreadRead: (messageIds: string[]) => Promise<void>;
  onDeleteThreadMessages: (messageIds: string[]) => Promise<void>;
  initialThreadId?: string | null;
  onStartInAppCall?: (payload: {
    counterpartName: string;
    counterpartRole: MessageRole;
    city: string;
    phone: string;
  }) => void;
}

function sanitizeThreadId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || 'thread-general';
}

function RoleIcon({ role, className = 'w-4 h-4' }: { role: MessageRole; className?: string }) {
  if (role === 'stay_host') return <Building2 className={className} />;
  if (role === 'mobility_driver') return <Car className={className} />;
  if (role === 'aviation_desk') return <Plane className={className} />;
  return <Headphones className={className} />;
}

function roleLabel(role: MessageRole): string {
  if (role === 'stay_host') return 'Stay Host';
  if (role === 'mobility_driver') return 'Taxi & Car Hire';
  if (role === 'aviation_desk') return 'Airport & Flight Desk';
  return 'NaviaGlobal Support';
}

export function MessagesHub({
  selectedCityId,
  languageName,
  bookings,
  messages,
  onSendMessage,
  onMarkThreadRead,
  onDeleteThreadMessages,
  initialThreadId,
  onStartInAppCall,
}: MessagesHubProps) {
  const activeCity =
    GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0];

  const [roleFilter, setRoleFilter] = useState<'all' | MessageRole>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedThreadId, setSelectedThreadId] = useState<string>(
    initialThreadId || 'thread-ezora-support'
  );
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (initialThreadId) {
      setSelectedThreadId(initialThreadId);
    }
  }, [initialThreadId]);

  const feedRef = useRef<HTMLDivElement>(null);

  // Merge confirmed bookings, active-city hosts/rides/airports, support, and historical Firestore threads
  const threads = useMemo(() => {
    const map = new Map<string, ConversationThread>();

    map.set('thread-ezora-support', {
      threadId: 'thread-ezora-support',
      counterpartName: 'NaviaGlobal Concierge Desk',
      counterpartRole: 'support',
      city: activeCity.city,
      phone: activeCity.emergency.touristPolice || '+1 800 555 0199',
      subtitle: '24/7 Booking, Wallet & Traveler Assistance',
    });

    for (const bk of bookings) {
      const tid = sanitizeThreadId(`bk-${bk.id}`);
      const role: MessageRole =
        bk.category === 'stay'
          ? 'stay_host'
          : bk.category === 'taxi' || bk.category === 'car_hire'
            ? 'mobility_driver'
            : 'aviation_desk';

      map.set(tid, {
        threadId: tid,
        counterpartName: bk.itemTitle.slice(0, 140),
        counterpartRole: role,
        city: bk.city,
        phone: bk.placePhone || '+1 800 555 0199',
        subtitle: `Booked · ${bk.placeName}`,
        isBooked: true,
      });
    }

    const cityStay = STAY_LISTINGS.find((s) => s.cityId === selectedCityId);
    if (cityStay) {
      const tid = sanitizeThreadId(`stay-${cityStay.id}`);
      if (!map.has(tid)) {
        map.set(tid, {
          threadId: tid,
          counterpartName: `${cityStay.title} Host`,
          counterpartRole: 'stay_host',
          city: cityStay.city,
          phone: cityStay.phone,
          subtitle: `${cityStay.subtype} · ${cityStay.neighborhood}`,
        });
      }
    }

    const cityRide = MOBILITY_LISTINGS.find((m) => m.cityId === selectedCityId);
    if (cityRide) {
      const tid = sanitizeThreadId(`mob-${cityRide.id}`);
      if (!map.has(tid)) {
        map.set(tid, {
          threadId: tid,
          counterpartName: cityRide.operator,
          counterpartRole: 'mobility_driver',
          city: cityRide.city,
          phone: cityRide.phone,
          subtitle: `${cityRide.title} · ${cityRide.vehicleClass}`,
        });
      }
    }

    const cityAirport = AIRPORT_HUBS.find((a) => a.cityId === selectedCityId);
    if (cityAirport) {
      const tid = sanitizeThreadId(`air-${cityAirport.iata}`);
      if (!map.has(tid)) {
        map.set(tid, {
          threadId: tid,
          counterpartName: `${cityAirport.airportName} (${cityAirport.iata})`,
          counterpartRole: 'aviation_desk',
          city: cityAirport.city,
          phone: cityAirport.phone,
          subtitle: `${cityAirport.terminal} · Flight & VIP Desk`,
        });
      }
    }

    for (const msg of messages) {
      if (!map.has(msg.threadId)) {
        map.set(msg.threadId, {
          threadId: msg.threadId,
          counterpartName: msg.counterpartName,
          counterpartRole: msg.counterpartRole,
          city: msg.city,
          phone: msg.phone,
          subtitle: roleLabel(msg.counterpartRole),
        });
      }
    }

    return Array.from(map.values());
  }, [activeCity, bookings, messages, selectedCityId]);

  const filteredThreads = useMemo(() => {
    return threads.filter((t) => {
      if (roleFilter !== 'all' && t.counterpartRole !== roleFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          t.counterpartName.toLowerCase().includes(q) ||
          t.city.toLowerCase().includes(q) ||
          t.subtitle.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [threads, roleFilter, searchTerm]);

  const activeThread =
    threads.find((t) => t.threadId === selectedThreadId) ||
    filteredThreads[0] ||
    threads[0];

  const activeMessages = useMemo(() => {
    if (!activeThread) return [];
    return messages
      .filter((m) => m.threadId === activeThread.threadId)
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  }, [messages, activeThread]);

  // Mark unread counterpart messages as read when viewing thread
  useEffect(() => {
    if (!activeThread) return;
    const unreadIds = activeMessages
      .filter((m) => m.sender === 'counterpart' && !m.read)
      .map((m) => m.id);
    if (unreadIds.length > 0) {
      void onMarkThreadRead(unreadIds);
    }
  }, [activeThread, activeMessages, onMarkThreadRead]);

  // Auto-scroll to latest message
  useEffect(() => {
    const el = feedRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeMessages.length, sending, activeThread?.threadId]);

  const handleSend = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || !activeThread || sending) return;

    setDraft('');
    setSending(true);
    try {
      await onSendMessage({
        threadId: activeThread.threadId,
        counterpartName: activeThread.counterpartName,
        counterpartRole: activeThread.counterpartRole,
        city: activeThread.city,
        phone: activeThread.phone,
        body: clean,
        history: activeMessages.slice(-6).map((m) => ({
          sender: m.sender,
          body: m.body,
        })),
      });
    } finally {
      setSending(false);
    }
  };

  const quickTemplates = useMemo(() => {
    if (!activeThread) return [];
    if (activeThread.counterpartRole === 'stay_host') {
      return [
        'Hi! What is the check-in code and arrival process?',
        'Can I request early check-in or luggage drop-off?',
        'Is airport pickup available from the property?',
      ];
    }
    if (activeThread.counterpartRole === 'mobility_driver') {
      return [
        'Confirming my pickup location and time.',
        'Please share driver name and vehicle plate.',
        'Can we add an extra stop along the route?',
      ];
    }
    if (activeThread.counterpartRole === 'aviation_desk') {
      return [
        'Confirming terminal gate and baggage check-in time.',
        'Is VIP lounge / fast-track available for my arrival?',
        'Checking tarmac helicopter / transfer options.',
      ];
    }
    return [
      'Help me coordinate my stays and rides for this trip.',
      'How do I earn passive yield in the Savings Vault?',
      'Verify my recent booking confirmation details.',
    ];
  }, [activeThread]);

  return (
    <div className="rounded-2xl border border-neutral-200 dark:border-orange-500/25 bg-white/95 dark:bg-neutral-950/90 backdrop-blur-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[600px]">
      {/* Left Conversations List */}
      <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-neutral-200 dark:border-orange-500/20 flex flex-col">
        <div className="p-4 border-b border-neutral-200 dark:border-orange-500/20 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-orange-600 dark:text-orange-400" />
              <h2 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                Messages &amp; Interactions
              </h2>
            </div>
            <span className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
              {threads.length} chats
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search hosts, drivers, airports..."
              className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'stay_host', label: 'Hosts' },
                { id: 'mobility_driver', label: 'Rides' },
                { id: 'aviation_desk', label: 'Aviation' },
                { id: 'support', label: 'Support' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                  roleFilter === tab.id
                    ? 'bg-orange-600 text-white'
                    : 'bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-neutral-100 dark:divide-orange-500/10 max-h-[300px] lg:max-h-[540px]">
          {filteredThreads.map((thread) => {
            const threadMsgs = messages
              .filter((m) => m.threadId === thread.threadId)
              .sort((a, b) => a.createdAtMs - b.createdAtMs);
            const lastMsg = threadMsgs[threadMsgs.length - 1];
            const unreadCount = threadMsgs.filter(
              (m) => m.sender === 'counterpart' && !m.read
            ).length;
            const isSelected = activeThread?.threadId === thread.threadId;

            return (
              <button
                key={thread.threadId}
                type="button"
                onClick={() => setSelectedThreadId(thread.threadId)}
                className={`w-full p-3.5 text-left transition-colors cursor-pointer flex items-start gap-3 ${
                  isSelected
                    ? 'bg-orange-50/90 dark:bg-orange-950/35'
                    : 'hover:bg-neutral-50 dark:hover:bg-neutral-900/60'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isSelected
                      ? 'bg-orange-600 text-white'
                      : 'bg-neutral-100 dark:bg-neutral-900 text-orange-600 dark:text-orange-400 border border-neutral-200 dark:border-orange-500/20'
                  }`}
                >
                  <RoleIcon role={thread.counterpartRole} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-neutral-950 dark:text-white truncate">
                      {thread.counterpartName}
                    </span>
                    {unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-orange-600 text-white text-[10px] font-mono font-bold">
                        {unreadCount}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-orange-600 dark:text-orange-400 truncate mt-0.5">
                    {thread.city} · {thread.isBooked ? 'Confirmed Booking' : roleLabel(thread.counterpartRole)}
                  </div>
                  <div className="text-[11px] text-neutral-500 dark:text-neutral-400 truncate mt-1">
                    {lastMsg ? lastMsg.body : thread.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Active Thread Chat */}
      <section className="lg:col-span-8 flex flex-col">
        {activeThread ? (
          <>
            {/* Thread Header */}
            <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-orange-500/20 flex flex-wrap items-center justify-between gap-3 bg-neutral-50/70 dark:bg-black/40">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
                  <RoleIcon role={activeThread.counterpartRole} className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-bold text-neutral-950 dark:text-white truncate">
                    {activeThread.counterpartName}
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                    {roleLabel(activeThread.counterpartRole)} · {activeThread.city} · {activeThread.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onStartInAppCall ? (
                  <button
                    type="button"
                    onClick={() =>
                      onStartInAppCall({
                        counterpartName: activeThread.counterpartName,
                        counterpartRole: activeThread.counterpartRole,
                        city: activeThread.city,
                        phone: activeThread.phone,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Call In-App</span>
                  </button>
                ) : (
                  <a
                    href={`tel:${activeThread.phone.replace(/\s+/g, '')}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-black text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:border-orange-400"
                  >
                    <Phone className="w-3.5 h-3.5 text-orange-500" />
                    <span>Call Direct</span>
                  </a>
                )}
                {activeMessages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void onDeleteThreadMessages(activeMessages.map((m) => m.id))}
                    title="Clear conversation history"
                    aria-label="Clear conversation history"
                    className="p-2 rounded-lg border border-neutral-200 dark:border-orange-500/25 text-neutral-500 hover:text-red-500 hover:border-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Message Feed */}
            <div ref={feedRef} className="flex-1 overflow-y-auto p-5 space-y-3 max-h-[380px] lg:max-h-[430px]">
              {activeMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4 space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-orange-50 dark:bg-orange-950/40 border border-orange-500/25 flex items-center justify-center text-orange-600 dark:text-orange-400">
                    <RoleIcon role={activeThread.counterpartRole} className="w-6 h-6" />
                  </div>
                  <div className="font-display text-sm font-bold text-neutral-950 dark:text-white">
                    Start a conversation with {activeThread.counterpartName}
                  </div>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-md">
                    Messages are saved securely to your NaviaGlobal account. Send a custom message or tap a quick template below to coordinate in {languageName}.
                  </p>
                </div>
              ) : (
                activeMessages.map((msg) => {
                  const isUser = msg.sender === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                          isUser
                            ? 'bg-orange-600 text-white rounded-br-sm'
                            : 'bg-neutral-100 dark:bg-neutral-900 border border-neutral-200/70 dark:border-orange-500/20 text-neutral-900 dark:text-neutral-100 rounded-bl-sm'
                        }`}
                      >
                        {msg.body}
                      </div>
                      <div className="flex items-center gap-1 text-[10px] text-neutral-400 mt-1 px-1">
                        <span>{new Date(msg.createdAtMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        {isUser && <CheckCheck className="w-3 h-3 text-orange-500" />}
                      </div>
                    </div>
                  );
                })
              )}

              {sending && (
                <div className="flex items-start">
                  <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-neutral-100 dark:bg-neutral-900 border border-orange-500/20 text-xs text-neutral-500 dark:text-neutral-400">
                    {activeThread.counterpartName} is replying in {languageName}...
                  </div>
                </div>
              )}
            </div>

            {/* Quick Templates */}
            <div className="px-4 py-2 border-t border-neutral-100 dark:border-orange-500/15 bg-neutral-50/50 dark:bg-black/40 flex flex-wrap gap-1.5">
              {quickTemplates.map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSend(tpl)}
                  className="px-2.5 py-1 rounded-md border border-neutral-200 dark:border-orange-500/25 bg-white dark:bg-neutral-900 text-[11px] text-neutral-700 dark:text-neutral-300 hover:border-orange-400 hover:text-orange-600 dark:hover:text-orange-300 disabled:opacity-50 cursor-pointer"
                >
                  {tpl}
                </button>
              ))}
            </div>

            {/* Message Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend(draft);
              }}
              className="p-4 border-t border-neutral-200 dark:border-orange-500/20 flex items-center gap-2"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={950}
                placeholder={`Message ${activeThread.counterpartName}...`}
                className="flex-1 px-3.5 py-2.5 text-xs rounded-xl border border-neutral-200 dark:border-orange-500/25 bg-neutral-50 dark:bg-black text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-orange-500"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="Send message"
                className="px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </>
        ) : null}
      </section>
    </div>
  );
}
