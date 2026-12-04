import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { generateSecureId, generateSecureToken } from '../../utils/securityValidation';
import {
  Ban,
  Camera,
  CameraOff,
  Check,
  Clock,
  Copy,
  Flag,
  Link2,
  Mic,
  MicOff,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  Radio,
  Search,
  Send,
  Shield,
  Sparkles,
  Star,
  Trash2,
  UserPlus,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { GLOBAL_CITIES } from '../../data/globalData';
import type { BookingRecord, SubscriptionTier } from '../../types';
import { loadPlatformConfig } from '../platformSettings/dynamicRatesConfig';
import {
  INITIAL_CALL_HISTORY,
  INITIAL_VOIP_CONTACTS,
  buildCityDeskContacts,
  type CallContactGroup,
  type CallHistoryRecord,
  type VoipContactRecord,
} from './inAppCallsData';
import {
  CallRoomClient,
  CallTonePlayer,
  acquireCallMedia,
  createAudioLevelMonitor,
  type RemotePeerState,
} from './webrtcAudioEngine';

export interface CallLaunchIntent {
  participants: string[];
  mode: 'audio' | 'video' | 'group';
  roomCode?: string;
  roleHint?: 'stay_host' | 'mobility_driver' | 'aviation_desk' | 'support' | 'family';
  city?: string;
}

interface InAppCallsHubProps {
  userId: string;
  userName: string;
  selectedCityId?: string;
  languageName?: string;
  bookings: BookingRecord[];
  subscriptionTier: SubscriptionTier;
  initialCallIntent?: CallLaunchIntent | null;
  onConsumeCallIntent?: () => void;
  onReportAbuse?: (targetName: string, reason: string) => void;
}

type CallPrivacyLevel = 'everyone' | 'contacts' | 'family' | 'nobody';
type ContactFilterTab = 'all' | 'favorites' | 'family' | 'friends' | 'guide_partner' | 'concierge';

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface CallTranscriptLine {
  id: string;
  speaker: 'user' | 'counterpart' | 'system';
  speakerName: string;
  text: string;
  timeLabel: string;
}

interface PeerVideoTileProps {
  label: string;
  stream: MediaStream | null;
  isLocal?: boolean;
  muted: boolean;
  cameraOn: boolean;
  rearCamera?: boolean;
  lowDataMode?: boolean;
  audioLevel?: number;
  connectionLabel?: string;
  speakerEnabled?: boolean;
}

function PeerVideoTile({
  label,
  stream,
  isLocal = false,
  muted,
  cameraOn,
  rearCamera = false,
  lowDataMode = false,
  audioLevel = 0,
  connectionLabel,
  speakerEnabled = true,
}: PeerVideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const hasLiveVideoTrack = Boolean(
    stream && stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled)
  );
  const showVideo = cameraOn && hasLiveVideoTrack;

  useEffect(() => {
    const vid = videoRef.current;
    if (vid) {
      vid.srcObject = stream || null;
      if (stream) {
        void vid.play().catch(() => {});
      }
    }
    const aud = audioRef.current;
    if (aud && !isLocal) {
      aud.srcObject = stream || null;
      aud.volume = speakerEnabled ? 1 : 0.25;
      if (stream) {
        void aud.play().catch(() => {});
      }
    }
  }, [stream, isLocal, speakerEnabled, showVideo]);

  const speaking = !muted && audioLevel > 12;

  return (
    <div
      className={`relative h-44 sm:h-48 rounded-xl overflow-hidden bg-slate-900 border transition-colors ${
        speaking ? 'border-teal-400 ring-2 ring-teal-400/40' : 'border-slate-800'
      }`}
    >
      {showVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isLocal || !speakerEnabled}
          className={`w-full h-full object-cover ${isLocal && !rearCamera ? '-scale-x-100' : ''}`}
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-3 text-center">
          <div
            className={`w-12 h-12 rounded-full flex items-center justify-center font-bold text-sm text-white transition-transform ${
              speaking ? 'bg-teal-500 scale-105' : 'bg-[#0D9488]'
            }`}
          >
            {label.slice(0, 2).toUpperCase()}
          </div>
          {!isLocal && stream && <audio ref={audioRef} autoPlay playsInline />}
        </div>
      )}

      {/* Bottom Scrim & Status */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 py-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white truncate">{label}</div>
          <div className="text-[10px] text-slate-300 truncate">
            {muted
              ? 'Mic Muted'
              : showVideo
                ? lowDataMode
                  ? '240p Low-Data Video'
                  : 'Live HD Video'
                : connectionLabel || 'Live Voice'}
          </div>
        </div>
        {!muted && (
          <div className="flex items-end gap-0.5 h-3.5 shrink-0" aria-hidden="true">
            {[0.25, 0.55, 0.85].map((thresh, i) => (
              <span
                key={i}
                className={`w-1 rounded-full transition-all ${
                  audioLevel > thresh * 60 ? 'bg-teal-400' : 'bg-slate-600'
                }`}
                style={{
                  height: `${Math.max(4, Math.min(14, (audioLevel / 100) * (10 + i * 3)))}px`,
                }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function InAppCallsHub({
  userId,
  userName,
  selectedCityId = 'nairobi',
  languageName = 'English',
  bookings,
  subscriptionTier,
  initialCallIntent,
  onConsumeCallIntent,
  onReportAbuse,
}: InAppCallsHubProps) {
  const storageKey = `vg_calls_state_v2_${userId}`;

  const [savedState] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        return JSON.parse(raw) as {
          contacts?: VoipContactRecord[];
          history?: CallHistoryRecord[];
          privacySetting?: CallPrivacyLevel;
          lowDataDefault?: boolean;
        };
      }
    } catch {
      // Ignore storage parse failure
    }
    return null;
  });

  const [contacts, setContacts] = useState<VoipContactRecord[]>(() =>
    Array.isArray(savedState?.contacts) && savedState.contacts.length > 0
      ? savedState.contacts
      : INITIAL_VOIP_CONTACTS
  );
  const [history, setHistory] = useState<CallHistoryRecord[]>(() =>
    Array.isArray(savedState?.history) ? savedState.history : INITIAL_CALL_HISTORY
  );
  const [privacySetting, setPrivacySetting] = useState<CallPrivacyLevel>(
    savedState?.privacySetting || 'contacts'
  );
  const [lowDataDefault, setLowDataDefault] = useState<boolean>(
    Boolean(savedState?.lowDataDefault)
  );

  const [contactFilter, setContactFilter] = useState<ContactFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [lookupInput, setLookupInput] = useState('');
  const [lookupGroup, setLookupGroup] = useState<CallContactGroup>('friends');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [showGroupPicker, setShowGroupPicker] = useState(false);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>(() =>
    INITIAL_VOIP_CONTACTS.filter((c) => c.group === 'family').map((c) => c.id)
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Active call state
  const [activeCall, setActiveCall] = useState<{
    callId: string;
    participants: string[];
    mode: 'audio' | 'video' | 'group';
    kind: 'room' | 'voice_desk';
    roomCode?: string;
    roleHint: 'stay_host' | 'mobility_driver' | 'aviation_desk' | 'support' | 'family';
    city: string;
    status: 'ringing' | 'connected';
    muted: boolean;
    speakerOn: boolean;
    cameraOn: boolean;
    rearCamera: boolean;
    lowDataMode: boolean;
    ttsEnabled: boolean;
    elapsedSec: number;
  } | null>(null);

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [remotePeers, setRemotePeers] = useState<RemotePeerState[]>([]);
  const [transcript, setTranscript] = useState<CallTranscriptLine[]>([]);
  const [callPromptDraft, setCallPromptDraft] = useState('');
  const [voiceReplying, setVoiceReplying] = useState(false);
  const [listeningLive, setListeningLive] = useState(false);

  // Incoming call state
  const [incomingCall, setIncomingCall] = useState<{
    callerName: string;
    mode: 'audio' | 'video';
    roleHint: 'stay_host' | 'mobility_driver' | 'aviation_desk' | 'support' | 'family';
    city: string;
  } | null>(null);

  const localStreamRef = useRef<MediaStream | null>(null);
  const roomClientRef = useRef<CallRoomClient | null>(null);
  const tonePlayerRef = useRef<CallTonePlayer | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const stopAudioMonitorRef = useRef<(() => void) | null>(null);
  const activeCallRef = useRef(activeCall);
  const transcriptRef = useRef(transcript);
  const ttsSpeakingRef = useRef(false);
  const transcriptFeedRef = useRef<HTMLDivElement | null>(null);

  activeCallRef.current = activeCall;
  transcriptRef.current = transcript;

  if (!tonePlayerRef.current && typeof window !== 'undefined') {
    tonePlayerRef.current = new CallTonePlayer();
  }

  const activeCity = useMemo(
    () => GLOBAL_CITIES.find((c) => c.id === selectedCityId) || GLOBAL_CITIES[0],
    [selectedCityId]
  );

  const cfg = loadPlatformConfig();
  const maxGroupSize =
    subscriptionTier === 'vip'
      ? Math.min(8, cfg.maxGroupCallParticipants)
      : subscriptionTier === 'plus'
        ? 4
        : 2;
  const freeMaxSeconds =
    subscriptionTier === 'free' ? Math.max(60, cfg.maxCallDurationMinsFree * 60) : null;

  const activeBookings = useMemo(
    () => bookings.filter((b) => b.status === 'confirmed'),
    [bookings]
  );

  const cityDesks = useMemo(() => buildCityDeskContacts(selectedCityId), [selectedCityId]);

  const allContacts = useMemo(() => {
    const map = new Map<string, VoipContactRecord>();
    for (const c of contacts) map.set(c.id, c);
    for (const d of cityDesks) {
      if (!map.has(d.id)) map.set(d.id, d);
    }
    return Array.from(map.values());
  }, [contacts, cityDesks]);

  // Persist user contacts, call history, privacy & low-data preferences
  useEffect(() => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          contacts,
          history: history.slice(0, 40),
          privacySetting,
          lowDataDefault,
        })
      );
    } catch {
      // Ignore storage quota error
    }
  }, [contacts, history, privacySetting, lowDataDefault, storageKey]);

  const stopHardwareAndSignaling = useCallback(() => {
    tonePlayerRef.current?.stopAll();
    stopAudioMonitorRef.current?.();
    stopAudioMonitorRef.current = null;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    setListeningLive(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    roomClientRef.current?.disconnect();
    roomClientRef.current = null;
    setRemotePeers([]);

    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setMicLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      stopHardwareAndSignaling();
    };
  }, [stopHardwareAndSignaling]);

  const appendTranscript = useCallback(
    (speaker: 'user' | 'counterpart' | 'system', speakerName: string, text: string) => {
      const line: CallTranscriptLine = {
        id: generateSecureId('tr'),
        speaker,
        speakerName,
        text,
        timeLabel: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setTranscript((prev) => [...prev.slice(-24), line]);
    },
    []
  );

  useEffect(() => {
    const el = transcriptFeedRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [transcript.length, voiceReplying]);

  const speakCounterpartLine = useCallback((text: string, enabled: boolean) => {
    if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.02;
      utter.pitch = 1.0;
      ttsSpeakingRef.current = true;
      utter.onend = () => {
        ttsSpeakingRef.current = false;
      };
      utter.onerror = () => {
        ttsSpeakingRef.current = false;
      };
      window.speechSynthesis.speak(utter);
    } catch {
      ttsSpeakingRef.current = false;
    }
  }, []);

  const requestPartnerVoiceReply = useCallback(
    async (spokenText: string) => {
      const current = activeCallRef.current;
      if (!current) return;
      const clean = spokenText.trim();
      if (!clean) return;

      appendTranscript('user', `${userName} (You)`, clean);

      if (current.kind === 'room' && roomClientRef.current) {
        roomClientRef.current.sendCaption(clean);
        return;
      }

      setVoiceReplying(true);
      try {
        const res = await fetch('/api/calls/voice-reply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            counterpartName: current.participants[0] || 'NaviaGlobal Desk',
            counterpartRole: current.roleHint,
            city: current.city,
            language: languageName,
            spokenText: clean,
            history: transcriptRef.current
              .filter((t) => t.speaker !== 'system')
              .slice(-6)
              .map((t) => ({
                speaker: t.speaker === 'user' ? 'user' : 'counterpart',
                text: t.text,
              })),
          }),
        });
        const data = (await res.json()) as { reply?: string };
        const reply =
          data.reply?.trim() ||
          `Confirmed by ${current.participants[0]}. We are tracking your itinerary in ${current.city}.`;
        if (activeCallRef.current?.callId === current.callId) {
          const speakerLabel = current.participants[0] || 'NaviaGlobal Desk';
          appendTranscript('counterpart', speakerLabel, reply);
          speakCounterpartLine(reply, current.ttsEnabled && current.speakerOn);
        }
      } catch {
        if (activeCallRef.current?.callId === current.callId) {
          const fallback = `Received loud and clear in ${current.city}. Our coordinator is standing by.`;
          appendTranscript('counterpart', current.participants[0] || 'Desk', fallback);
          speakCounterpartLine(fallback, current.ttsEnabled && current.speakerOn);
        }
      } finally {
        setVoiceReplying(false);
      }
    },
    [appendTranscript, languageName, speakCounterpartLine, userName]
  );

  const startLiveSpeechRecognition = useCallback(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecCtor) return;

    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }

    const rec = new RecCtor();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = false;

    rec.onresult = (ev) => {
      if (ttsSpeakingRef.current || activeCallRef.current?.muted) return;
      const idx = ev.results.length - 1;
      const result = ev.results[idx];
      const text = result?.[0]?.transcript?.trim();
      if (text && result?.isFinal !== false) {
        void requestPartnerVoiceReply(text);
      }
    };

    rec.onerror = () => {
      setListeningLive(false);
    };

    rec.onend = () => {
      setListeningLive(false);
      const cur = activeCallRef.current;
      if (cur && cur.status === 'connected' && !cur.muted && cur.kind === 'voice_desk') {
        try {
          rec.start();
          setListeningLive(true);
        } catch {
          // Ignore browser auto-restart rejection
        }
      }
    };

    try {
      rec.start();
      recognitionRef.current = rec;
      setListeningLive(true);
    } catch {
      setListeningLive(false);
    }
  }, [requestPartnerVoiceReply]);

  const endCall = useCallback(
    (reasonNotice?: string) => {
      const current = activeCallRef.current;
      if (!current) return;
      tonePlayerRef.current?.playHangup();
      stopHardwareAndSignaling();
      setHistory((prev) => [
        {
          id: `ch-${Date.now()}`,
          contactName: current.roomCode
            ? `Room ${current.roomCode}${current.participants.length ? ` (${current.participants.join(', ')})` : ''}`
            : current.participants.join(', '),
          mode: current.mode,
          direction: 'outgoing',
          durationSec: current.elapsedSec,
          lowDataMode: current.lowDataMode,
          roomCode: current.roomCode,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
      setActiveCall(null);
      setMediaNotice(null);
      if (reasonNotice) setFeedback(reasonNotice);
    },
    [stopHardwareAndSignaling]
  );

  // Fixed timer: depends ONLY on activeCallId + status so interval never resets every second
  const activeCallId = activeCall?.callId || null;
  const activeCallStatus = activeCall?.status || null;
  useEffect(() => {
    if (!activeCallId || activeCallStatus !== 'connected') return;
    const timer = window.setInterval(() => {
      setActiveCall((prev) => {
        if (!prev || prev.callId !== activeCallId) return prev;
        return { ...prev, elapsedSec: prev.elapsedSec + 1 };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCallId, activeCallStatus]);

  // Enforce free-plan call duration limit
  useEffect(() => {
    if (!activeCall || freeMaxSeconds === null) return;
    if (activeCall.elapsedSec >= freeMaxSeconds) {
      endCall(
        `Free-tier call limit (${cfg.maxCallDurationMinsFree} mins) reached. Upgrade to Plus or VIP for unlimited calls.`
      );
    }
  }, [activeCall, cfg.maxCallDurationMinsFree, endCall, freeMaxSeconds]);

  const startCall = useCallback(
    async (
      participants: string[],
      mode: 'audio' | 'video' | 'group',
      opts?: {
        roomCode?: string;
        roleHint?: 'stay_host' | 'mobility_driver' | 'aviation_desk' | 'support' | 'family';
        city?: string;
      }
    ) => {
      const cleanParticipants = participants.filter((p) => p.trim().length > 0);
      if (!opts?.roomCode && cleanParticipants.length === 0) {
        setFeedback('Select at least one contact or partner to start a call.');
        return;
      }
      if (mode === 'group' && cleanParticipants.length > maxGroupSize) {
        setFeedback(
          `Your plan allows group calls up to ${maxGroupSize} participants (up to 8 on VIP).`
        );
        return;
      }

      stopHardwareAndSignaling();
      setFeedback(null);
      setTranscript([]);
      setShowGroupPicker(false);

      const callId = `call-${Date.now()}`;
      const wantVideo = mode !== 'audio' && !lowDataDefault;
      const roleHint = opts?.roleHint || 'support';
      const callCity = opts?.city || activeCity.city;

      let resolvedRoomCode = opts?.roomCode?.trim().toUpperCase();
      const isRoomCall = Boolean(resolvedRoomCode);

      if (isRoomCall && resolvedRoomCode) {
        try {
          const roomRes = await fetch('/api/calls/rooms', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              roomCode: resolvedRoomCode,
              hostName: userName,
              mode,
              city: callCity,
            }),
          });
          const roomJson = (await roomRes.json()) as { roomCode?: string };
          if (roomJson.roomCode) resolvedRoomCode = roomJson.roomCode;
        } catch {
          // Keep requested roomCode if offline
        }
      }

      setActiveCall({
        callId,
        participants:
          cleanParticipants.length > 0
            ? cleanParticipants
            : [`Live Room ${resolvedRoomCode || ''}`],
        mode,
        kind: isRoomCall ? 'room' : 'voice_desk',
        roomCode: resolvedRoomCode,
        roleHint,
        city: callCity,
        status: isRoomCall ? 'connected' : 'ringing',
        muted: false,
        speakerOn: true,
        cameraOn: wantVideo,
        rearCamera: false,
        lowDataMode: lowDataDefault,
        ttsEnabled: true,
        elapsedSec: 0,
      });

      const media = await acquireCallMedia({
        audio: true,
        video: wantVideo,
        lowDataMode: lowDataDefault,
        facingMode: 'user',
      });

      // Bail out if user hung up while permission prompt was open
      if (activeCallRef.current?.callId !== callId) {
        media.stream?.getTracks().forEach((t) => t.stop());
        return;
      }

      localStreamRef.current = media.stream;
      setLocalStream(media.stream);
      setMediaNotice(media.errorReason);

      if (media.stream) {
        stopAudioMonitorRef.current = createAudioLevelMonitor(media.stream, setMicLevel);
        if (!media.videoAvailable && wantVideo) {
          setActiveCall((prev) =>
            prev && prev.callId === callId ? { ...prev, cameraOn: false } : prev
          );
        }
      }

      if (isRoomCall && resolvedRoomCode) {
        const peerId = `${userId.slice(0, 12)}_${generateSecureToken(6)}`;
        const client = new CallRoomClient({
          roomCode: resolvedRoomCode,
          peerId,
          localName: userName,
          localStream: media.stream,
          onPeersChange: (peers) => setRemotePeers(peers),
          onCaption: (fromName, text) => appendTranscript('counterpart', fromName, text),
          onStatus: (msg) => appendTranscript('system', 'Room', msg),
        });
        roomClientRef.current = client;
        client.connect();
        tonePlayerRef.current?.playConnect();
        appendTranscript(
          'system',
          'WebRTC Room',
          `Connected to room ${resolvedRoomCode}. Share the invite link so another traveler or device can join live.`
        );
        return;
      }

      // Voice Desk / Partner / Family direct call
      tonePlayerRef.current?.startRingback();
      appendTranscript(
        'system',
        'Dialing',
        `Ringing ${cleanParticipants.join(', ')} (${callCity}) over encrypted Navia VoIP...`
      );

      window.setTimeout(() => {
        if (activeCallRef.current?.callId !== callId) return;
        tonePlayerRef.current?.playConnect();
        setActiveCall((prev) =>
          prev && prev.callId === callId ? { ...prev, status: 'connected' } : prev
        );

        const targetName = cleanParticipants[0] || 'NaviaGlobal Desk';
        const greeting =
          roleHint === 'mobility_driver'
            ? `Hi ${userName}, this is ${targetName} in ${callCity}. I have your pickup pin ready — where should I meet you?`
            : roleHint === 'stay_host'
              ? `Hello ${userName}, ${targetName} speaking from ${callCity}. Welcome! Do you need check-in codes or arrival help?`
              : roleHint === 'aviation_desk'
                ? `Hello ${userName}, ${targetName} flight desk here in ${callCity}. How can I assist with your terminal or transfer?`
                : roleHint === 'family'
                  ? `Hey ${userName}! Good to hear you from ${callCity}. Everything looks good on our end — how is the trip going?`
                  : `Hello ${userName}, NaviaGlobal Concierge in ${callCity}. You are live on audio — how can I help with your trip right now?`;

        appendTranscript('counterpart', targetName, greeting);
        speakCounterpartLine(greeting, true);
        if (media.audioAvailable) {
          startLiveSpeechRecognition();
        }
      }, 1400);
    },
    [
      activeCity.city,
      appendTranscript,
      lowDataDefault,
      maxGroupSize,
      speakCounterpartLine,
      startLiveSpeechRecognition,
      stopHardwareAndSignaling,
      userId,
      userName,
    ]
  );

  // Create a brand new live WebRTC multi-user call room
  const handleCreateLiveRoom = async (mode: 'audio' | 'video' | 'group') => {
    try {
      const res = await fetch('/api/calls/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostName: userName,
          mode,
          city: activeCity.city,
        }),
      });
      const data = (await res.json()) as { roomCode?: string };
      const code = data.roomCode || `NAVIA-${generateSecureToken(4, '0123456789')}`;
      await startCall([`Live Room ${code}`], mode, {
        roomCode: code,
        city: activeCity.city,
        roleHint: 'family',
      });
    } catch {
      const fallbackCode = `NAVIA-${generateSecureToken(4, '0123456789')}`;
      await startCall([`Live Room ${fallbackCode}`], mode, {
        roomCode: fallbackCode,
        city: activeCity.city,
        roleHint: 'family',
      });
    }
  };

  // Consume deep-linked / cross-tab call intent
  useEffect(() => {
    if (!initialCallIntent) return;
    void startCall(initialCallIntent.participants, initialCallIntent.mode, {
      roomCode: initialCallIntent.roomCode,
      roleHint: initialCallIntent.roleHint,
      city: initialCallIntent.city,
    });
    onConsumeCallIntent?.();
  }, [initialCallIntent, onConsumeCallIntent, startCall]);

  // Hardware Control: Mute / Unmute real audio track
  const toggleMute = () => {
    if (!activeCall) return;
    const nextMuted = !activeCall.muted;
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    if (nextMuted) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setListeningLive(false);
    } else if (activeCall.kind === 'voice_desk' && activeCall.status === 'connected') {
      startLiveSpeechRecognition();
    }
    roomClientRef.current?.broadcastMediaState({
      muted: nextMuted,
      cameraOn: activeCall.cameraOn,
      lowDataMode: activeCall.lowDataMode,
    });
    setActiveCall((p) => (p ? { ...p, muted: nextMuted } : null));
  };

  // Hardware Control: Toggle real video track or acquire camera on demand
  const toggleCamera = async () => {
    if (!activeCall) return;
    const nextCamOn = !activeCall.cameraOn;
    const stream = localStreamRef.current;
    const existingTracks = stream ? stream.getVideoTracks() : [];

    if (nextCamOn && existingTracks.length === 0) {
      const camMedia = await acquireCallMedia({
        audio: false,
        video: true,
        lowDataMode: activeCall.lowDataMode,
        facingMode: activeCall.rearCamera ? 'environment' : 'user',
      });
      const newVideoTrack = camMedia.stream?.getVideoTracks()[0] || null;
      if (!newVideoTrack) {
        setMediaNotice(camMedia.errorReason || 'Camera could not be started.');
        return;
      }
      const nextStream = stream || new MediaStream();
      nextStream.addTrack(newVideoTrack);
      localStreamRef.current = nextStream;
      setLocalStream(new MediaStream(nextStream.getTracks()));
      await roomClientRef.current?.replaceTrack('video', newVideoTrack, nextStream);
    } else {
      existingTracks.forEach((t) => {
        t.enabled = nextCamOn;
      });
    }

    roomClientRef.current?.broadcastMediaState({
      muted: activeCall.muted,
      cameraOn: nextCamOn,
      lowDataMode: activeCall.lowDataMode,
    });
    setActiveCall((p) => (p ? { ...p, cameraOn: nextCamOn } : null));
  };

  // Hardware Control: Flip Front / Rear Camera and hot-swap track
  const flipCamera = async () => {
    if (!activeCall) return;
    const nextRear = !activeCall.rearCamera;
    setActiveCall((p) => (p ? { ...p, rearCamera: nextRear } : null));

    const stream = localStreamRef.current;
    if (!stream || !activeCall.cameraOn) return;

    const camMedia = await acquireCallMedia({
      audio: false,
      video: true,
      lowDataMode: activeCall.lowDataMode,
      facingMode: nextRear ? 'environment' : 'user',
    });
    const newTrack = camMedia.stream?.getVideoTracks()[0];
    if (!newTrack) {
      setMediaNotice('Could not switch camera on this device.');
      return;
    }

    stream.getVideoTracks().forEach((old) => {
      old.stop();
      stream.removeTrack(old);
    });
    stream.addTrack(newTrack);
    setLocalStream(new MediaStream(stream.getTracks()));
    await roomClientRef.current?.replaceTrack('video', newTrack, stream);
  };

  // Hardware Control: Low-Data video constraint toggle
  const toggleLowData = async () => {
    if (!activeCall) return;
    const nextLow = !activeCall.lowDataMode;
    const videoTrack = localStreamRef.current?.getVideoTracks()[0];
    if (videoTrack?.applyConstraints) {
      await videoTrack
        .applyConstraints({
          width: { ideal: nextLow ? 320 : 1280 },
          height: { ideal: nextLow ? 240 : 720 },
          frameRate: { ideal: nextLow ? 15 : 30 },
        })
        .catch(() => {});
    }
    roomClientRef.current?.broadcastMediaState({
      muted: activeCall.muted,
      cameraOn: activeCall.cameraOn,
      lowDataMode: nextLow,
    });
    setActiveCall((p) => (p ? { ...p, lowDataMode: nextLow } : null));
  };

  const toggleSpeaker = () => {
    if (!activeCall) return;
    const nextSpeaker = !activeCall.speakerOn;
    if (!nextSpeaker && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setActiveCall((p) => (p ? { ...p, speakerOn: nextSpeaker } : null));
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const canCallContact = (c: VoipContactRecord): { allowed: boolean; reason?: string } => {
    if (c.blocked) return { allowed: false, reason: 'Contact is blocked.' };
    return { allowed: true };
  };

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allContacts.filter((c) => {
      if (contactFilter === 'favorites' && !c.favorite) return false;
      if (
        contactFilter !== 'all' &&
        contactFilter !== 'favorites' &&
        c.group !== contactFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q)
      );
    });
  }, [allContacts, contactFilter, searchQuery]);

  const triggerIncomingPreview = () => {
    if (privacySetting === 'nobody') {
      setFeedback('Do Not Disturb is active — incoming calls are silenced.');
      return;
    }
    const candidate =
      allContacts.find((c) => !c.blocked && (privacySetting !== 'family' || c.group === 'family')) ||
      allContacts[0];
    if (!candidate) return;
    tonePlayerRef.current?.startIncomingRing();
    setIncomingCall({
      callerName: candidate.name,
      mode: 'video',
      roleHint: candidate.roleHint || 'family',
      city: candidate.city || activeCity.city,
    });
  };

  const copyRoomInviteLink = async (roomCode: string) => {
    const url = `${window.location.origin}${window.location.pathname}?callRoom=${encodeURIComponent(roomCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(true);
      setFeedback(`Copied live call link for room ${roomCode}. Open it in another tab or send it to a traveler.`);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setFeedback(`Share Room Code: ${roomCode}`);
    }
  };

  const quickVoicePrompts = useMemo(() => {
    if (!activeCall) return [];
    if (activeCall.roleHint === 'mobility_driver') {
      return [
        'I am ready at the pickup point — what is your ETA?',
        'Please share your vehicle color and plate number.',
        'Can we stop briefly at a currency exchange on the way?',
      ];
    }
    if (activeCall.roleHint === 'stay_host') {
      return [
        'What is my check-in code and Wi-Fi password?',
        'Can I request early bag drop-off before check-in?',
        'Is late airport transfer available tonight?',
      ];
    }
    if (activeCall.roleHint === 'aviation_desk') {
      return [
        'Which terminal and baggage belt should I head to?',
        'Is fast-track security open right now?',
        'Confirming my airport lounge access pass.',
      ];
    }
    return [
      `Give me a quick safety and transit update for ${activeCall.city}.`,
      'Can you verify my confirmed booking details?',
      'Everything looks good — checking in safely!',
    ];
  }, [activeCall]);

  return (
    <div className="space-y-6">
      {/* Calling Center Header & Live Room Launcher */}
      <div className="rounded-2xl bg-[#0B1D3A] text-white p-6 border border-teal-500/30 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-teal-300">
              <Radio className="w-4 h-4" />
              <span>WebRTC Audio &amp; Video Calling Center · {activeCity.city}</span>
            </div>
            <h1 className="font-display text-2xl font-bold">Navia In-App Calling Center</h1>
            <p className="text-xs text-slate-300 max-w-2xl">
              Place live browser-to-browser WebRTC video calls via room links, or talk directly with confirmed drivers, hosts, airport desks, and NaviaGlobal Concierge with live voice and captions.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleCreateLiveRoom('video')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-teal-600 text-white text-xs font-bold cursor-pointer"
            >
              <Video className="w-4 h-4" />
              <span>Start Live Video Room</span>
            </button>
            <button
              type="button"
              onClick={() => setShowGroupPicker((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
            >
              <Users className="w-4 h-4" />
              <span>Group Call ({maxGroupSize} max)</span>
            </button>
            <button
              type="button"
              onClick={triggerIncomingPreview}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer"
            >
              <PhoneIncoming className="w-3.5 h-3.5" />
              <span>Test Ring</span>
            </button>
          </div>
        </div>

        {/* Join Existing WebRTC Call Room Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const code = roomCodeInput.trim().toUpperCase();
            if (!code) return;
            void startCall([`Live Room ${code}`], 'video', {
              roomCode: code,
              city: activeCity.city,
              roleHint: 'family',
            });
            setRoomCodeInput('');
          }}
          className="rounded-xl bg-white/10 p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2 text-slate-200">
            <Link2 className="w-4 h-4 text-teal-300 shrink-0" />
            <span>
              <strong>Peer-to-Peer Room:</strong> Enter a room code to join a live WebRTC call, or start a room and share its link.
            </span>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              value={roomCodeInput}
              onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
              placeholder="Room code (e.g. NAVIA-4A92)"
              className="flex-1 sm:w-48 px-3 py-1.5 rounded-lg bg-slate-950/70 border border-white/20 text-white placeholder:text-slate-400 text-xs uppercase"
            />
            <button
              type="submit"
              disabled={!roomCodeInput.trim()}
              className="px-3.5 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 disabled:opacity-40 text-slate-950 font-bold text-xs cursor-pointer"
            >
              Join Room
            </button>
          </div>
        </form>
      </div>

      {/* Group Call Multi-Select Picker */}
      {showGroupPicker && (
        <div className="rounded-2xl border border-teal-500/40 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0B1D3A] dark:text-white">
                Select Group Call Participants (up to {maxGroupSize})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose family, friends, or city coordinators to ring together.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowGroupPicker(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={selectedGroupIds.length === 0}
                onClick={() => {
                  const chosen = allContacts
                    .filter((c) => selectedGroupIds.includes(c.id) && !c.blocked)
                    .slice(0, maxGroupSize)
                    .map((c) => c.name);
                  void startCall(chosen, 'group', {
                    city: activeCity.city,
                    roleHint: 'family',
                  });
                }}
                className="px-4 py-1.5 rounded-lg bg-[#0D9488] hover:bg-teal-600 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
              >
                Dial Group ({selectedGroupIds.length})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {allContacts
              .filter((c) => !c.blocked)
              .map((c) => {
                const checked = selectedGroupIds.includes(c.id);
                const disabledAdd = !checked && selectedGroupIds.length >= maxGroupSize;
                return (
                  <label
                    key={c.id}
                    className={`rounded-xl border p-2.5 flex items-center gap-2.5 text-xs cursor-pointer ${
                      checked
                        ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021]'
                    } ${disabledAdd ? 'opacity-50' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabledAdd}
                      onChange={() =>
                        setSelectedGroupIds((prev) =>
                          prev.includes(c.id)
                            ? prev.filter((id) => id !== c.id)
                            : prev.length < maxGroupSize
                              ? [...prev, c.id]
                              : prev
                        )
                      }
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-[#0B1D3A] dark:text-white truncate">
                        {c.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {c.group.replace('_', ' ')} · {c.phone}
                      </div>
                    </div>
                  </label>
                );
              })}
          </div>
        </div>
      )}

      {feedback && (
        <div className="rounded-xl border border-teal-400/40 bg-teal-50 dark:bg-teal-950/35 px-4 py-2.5 text-xs text-teal-900 dark:text-teal-100 flex items-center justify-between gap-3">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Active Call Surface */}
      {activeCall && (
        <div className="rounded-2xl bg-slate-950 text-white border border-teal-500/40 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-teal-300 font-semibold">
                <span>
                  {activeCall.status === 'ringing'
                    ? 'Ringing...'
                    : activeCall.kind === 'room'
                      ? `Live WebRTC Room · ${activeCall.roomCode}`
                      : 'Live Encrypted Voice & Caption Call'}
                </span>
                {listeningLive && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px]">
                    Mic Listening
                  </span>
                )}
              </div>
              <div className="font-display text-lg font-bold">
                {activeCall.participants.join(' · ')}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeCall.roomCode && (
                <button
                  type="button"
                  onClick={() => void copyRoomInviteLink(activeCall.roomCode!)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-500/20 hover:bg-teal-500/30 border border-teal-400/40 text-teal-200 text-xs font-semibold cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Copied Link' : `Invite (${activeCall.roomCode})`}</span>
                </button>
              )}
              {activeCall.lowDataMode && (
                <span className="px-2.5 py-1 rounded-md bg-amber-500/20 text-amber-300 text-[11px] font-semibold">
                  Low-Data Mode
                </span>
              )}
              <span className="font-mono text-base font-bold text-teal-300 tabular-nums">
                {formatTimer(activeCall.elapsedSec)}
                {freeMaxSeconds !== null && (
                  <span className="text-[11px] text-slate-400 font-normal ml-1.5">
                    / {cfg.maxCallDurationMinsFree}m
                  </span>
                )}
              </span>
            </div>
          </div>

          {mediaNotice && (
            <div className="rounded-xl bg-amber-500/15 border border-amber-400/30 px-3.5 py-2 text-xs text-amber-200 flex items-center justify-between gap-2">
              <span>{mediaNotice}</span>
              <button
                type="button"
                onClick={async () => {
                  const retry = await acquireCallMedia({
                    audio: true,
                    video: activeCall.cameraOn,
                    lowDataMode: activeCall.lowDataMode,
                    facingMode: activeCall.rearCamera ? 'environment' : 'user',
                  });
                  if (retry.stream) {
                    localStreamRef.current = retry.stream;
                    setLocalStream(retry.stream);
                    setMediaNotice(retry.errorReason);
                    stopAudioMonitorRef.current?.();
                    stopAudioMonitorRef.current = createAudioLevelMonitor(retry.stream, setMicLevel);
                    if (retry.audioAvailable && activeCall.kind === 'voice_desk') {
                      startLiveSpeechRecognition();
                    }
                  } else {
                    setMediaNotice(retry.errorReason);
                  }
                }}
                className="px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 font-bold text-[11px] cursor-pointer shrink-0"
              >
                Retry Mic/Cam
              </button>
            </div>
          )}

          {/* Video / Audio Participant Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <PeerVideoTile
              label={`${userName} (You)`}
              stream={localStream}
              isLocal
              muted={activeCall.muted}
              cameraOn={activeCall.cameraOn}
              rearCamera={activeCall.rearCamera}
              lowDataMode={activeCall.lowDataMode}
              audioLevel={micLevel}
              connectionLabel={localStream ? 'Mic Active' : 'Caption Bridge'}
            />

            {activeCall.kind === 'room' ? (
              remotePeers.length > 0 ? (
                remotePeers.slice(0, 7).map((peer) => (
                  <PeerVideoTile
                    key={peer.peerId}
                    label={peer.name}
                    stream={peer.stream}
                    muted={peer.muted}
                    cameraOn={peer.cameraOn}
                    lowDataMode={peer.lowDataMode}
                    speakerEnabled={activeCall.speakerOn}
                    connectionLabel={
                      peer.connectionState === 'connected'
                        ? 'WebRTC Connected'
                        : `Peer: ${peer.connectionState}`
                    }
                  />
                ))
              ) : (
                <div className="h-44 sm:h-48 rounded-xl border border-dashed border-slate-700 bg-slate-900/60 flex flex-col items-center justify-center p-4 text-center gap-2">
                  <Users className="w-7 h-7 text-teal-400" />
                  <div className="text-xs font-semibold text-slate-200">
                    Waiting for peer to join {activeCall.roomCode}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Click Invite above to copy the room link and open it in another browser tab or device.
                  </p>
                </div>
              )
            ) : (
              activeCall.participants.slice(0, 7).map((person, idx) => (
                <PeerVideoTile
                  key={`${person}-${idx}`}
                  label={person}
                  stream={null}
                  muted={false}
                  cameraOn={false}
                  audioLevel={
                    activeCall.status === 'connected' ? (voiceReplying ? 68 : 24) : 0
                  }
                  connectionLabel={
                    activeCall.status === 'ringing'
                      ? 'Ringing...'
                      : voiceReplying
                        ? 'Speaking...'
                        : `Connected (${activeCall.city})`
                  }
                />
              ))
            )}
          </div>

          {/* Hardware Call Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                activeCall.muted ? 'bg-amber-600' : 'bg-slate-800 hover:bg-slate-700'
              }`}
            >
              {activeCall.muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              <span>{activeCall.muted ? 'Unmute' : 'Mute'}</span>
            </button>
            <button
              type="button"
              onClick={toggleSpeaker}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {activeCall.speakerOn ? (
                <Volume2 className="w-4 h-4 text-teal-300" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
              <span>{activeCall.speakerOn ? 'Speaker On' : 'Muted Out'}</span>
            </button>
            <button
              type="button"
              onClick={() => void toggleCamera()}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {activeCall.cameraOn ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
              <span>{activeCall.cameraOn ? 'Cam On' : 'Cam Off'}</span>
            </button>
            <button
              type="button"
              onClick={() => void flipCamera()}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold cursor-pointer"
            >
              Flip Cam ({activeCall.rearCamera ? 'Rear' : 'Front'})
            </button>
            <button
              type="button"
              onClick={() => void toggleLowData()}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                activeCall.lowDataMode ? 'bg-amber-600' : 'bg-slate-800 hover:bg-slate-700'
              }`}
            >
              <Wifi className="w-4 h-4" />
              <span>Low-Data</span>
            </button>
            <button
              type="button"
              onClick={() => endCall()}
              className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
              <span>End Call</span>
            </button>
          </div>

          {/* Live Call Transcript & Speak / Ask Bridge */}
          <div className="rounded-xl bg-slate-900 border border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-teal-300">
                Live Call Captions &amp; Voice Bridge ({languageName})
              </span>
              {activeCall.kind === 'voice_desk' && (
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeCall.ttsEnabled}
                    onChange={() =>
                      setActiveCall((p) => (p ? { ...p, ttsEnabled: !p.ttsEnabled } : null))
                    }
                  />
                  <span>Speak Replies Aloud</span>
                </label>
              )}
            </div>

            <div
              ref={transcriptFeedRef}
              className="max-h-40 overflow-y-auto space-y-2 pr-1 text-xs"
            >
              {transcript.map((line) => (
                <div
                  key={line.id}
                  className={`rounded-lg px-3 py-2 ${
                    line.speaker === 'user'
                      ? 'bg-teal-900/40 border border-teal-500/30 text-teal-100 ml-6'
                      : line.speaker === 'system'
                        ? 'bg-slate-800/70 text-slate-300 text-[11px]'
                        : 'bg-slate-800 border border-slate-700 text-slate-100 mr-6'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 mb-0.5">
                    <span className="font-semibold text-teal-300">{line.speakerName}</span>
                    <span>{line.timeLabel}</span>
                  </div>
                  <div>{line.text}</div>
                </div>
              ))}
              {voiceReplying && (
                <div className="text-[11px] text-teal-300 px-1">Partner is speaking...</div>
              )}
            </div>

            {quickVoicePrompts.length > 0 && activeCall.kind === 'voice_desk' && (
              <div className="flex flex-wrap gap-1.5">
                {quickVoicePrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={voiceReplying}
                    onClick={() => void requestPartnerVoiceReply(q)}
                    className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] text-slate-200 disabled:opacity-50 cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!callPromptDraft.trim() || voiceReplying) return;
                const msg = callPromptDraft.trim();
                setCallPromptDraft('');
                void requestPartnerVoiceReply(msg);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={callPromptDraft}
                onChange={(e) => setCallPromptDraft(e.target.value)}
                placeholder={
                  activeCall.kind === 'room'
                    ? 'Send a live caption message to room...'
                    : 'Speak into mic or type what you want to say in this call...'
                }
                className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={!callPromptDraft.trim() || voiceReplying}
                className="px-3.5 py-2 rounded-lg bg-[#0D9488] hover:bg-teal-600 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Main Grid: Active Bookings / Desks + Contacts + Settings / History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-4">
          {/* Active Booking Guides & Drivers + City Desk */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#0D9488]" />
                <span>
                  Active Bookings &amp; {activeCity.city} Desks ({activeBookings.length} booked)
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  void startCall([`NaviaGlobal 24/7 Concierge (${activeCity.city})`], 'audio', {
                    roleHint: 'support',
                    city: activeCity.city,
                  })
                }
                className="px-3 py-1 rounded-lg bg-[#0B1D3A] dark:bg-teal-600 text-white text-[11px] font-bold cursor-pointer"
              >
                Call Concierge
              </button>
            </div>

            {activeBookings.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No active confirmed bookings yet. You can still call any {activeCity.city} concierge, stay host, or airport desk below.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeBookings.slice(0, 4).map((b) => {
                  const roleHint =
                    b.category === 'stay'
                      ? 'stay_host'
                      : b.category === 'taxi' || b.category === 'car_hire'
                        ? 'mobility_driver'
                        : 'aviation_desk';
                  return (
                    <div
                      key={b.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#0B1D3A] dark:text-white truncate">
                          {b.placeName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {b.itemTitle} · {b.placePhone}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void startCall([b.placeName], 'audio', {
                              roleHint,
                              city: b.city,
                            })
                          }
                          title="Voice Call"
                          className="p-2 rounded-lg bg-[#0D9488] text-white cursor-pointer"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void startCall([b.placeName], 'video', {
                              roleHint,
                              city: b.city,
                            })
                          }
                          title="Video Call"
                          className="p-2 rounded-lg bg-[#0B1D3A] dark:bg-slate-800 text-white cursor-pointer"
                        >
                          <Video className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Search, Filter & Add Contact */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search contacts, @username, city, or phone..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
                />
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = lookupInput.trim();
                  if (!clean) return;
                  const nextUsername = clean.startsWith('@')
                    ? clean
                    : `@${clean.toLowerCase().replace(/[^a-z0-9]/g, '') || 'traveler'}`;
                  if (
                    allContacts.some(
                      (c) =>
                        c.username.toLowerCase() === nextUsername.toLowerCase() ||
                        c.name.toLowerCase() === clean.toLowerCase()
                    )
                  ) {
                    setFeedback(`"${clean}" is already in your Calling Center contacts.`);
                    return;
                  }
                  setContacts((prev) => [
                    {
                      id: `vc-${Date.now()}`,
                      name: clean.startsWith('@') ? clean.slice(1) : clean,
                      username: nextUsername,
                      phone: /^\+?\d/.test(clean) ? clean : 'In-App WebRTC Handle',
                      group: lookupGroup,
                      roleHint:
                        lookupGroup === 'guide_partner'
                          ? 'mobility_driver'
                          : lookupGroup === 'concierge'
                            ? 'support'
                            : 'family',
                      city: activeCity.city,
                      online: true,
                      favorite: false,
                      blocked: false,
                      isCustom: true,
                    },
                    ...prev,
                  ]);
                  setLookupInput('');
                  setFeedback(`Added "${clean}" to your VoIP contacts.`);
                }}
                className="flex flex-wrap gap-1.5"
              >
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="Add @user or phone..."
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
                />
                <select
                  value={lookupGroup}
                  onChange={(e) => setLookupGroup(e.target.value as CallContactGroup)}
                  aria-label="Contact group"
                  className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021] text-xs"
                >
                  <option value="friends">Friend</option>
                  <option value="family">Family</option>
                  <option value="guide_partner">Partner</option>
                </select>
                <button
                  type="submit"
                  className="px-3 py-2 rounded-xl bg-[#0B1D3A] dark:bg-[#0D9488] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>
            </div>

            {/* Category Filter Bar */}
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'favorites', label: 'Favorites' },
                  { id: 'family', label: 'Family' },
                  { id: 'friends', label: 'Friends' },
                  { id: 'guide_partner', label: 'Drivers & Hosts' },
                  { id: 'concierge', label: 'Desks' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setContactFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                    contactFilter === tab.id
                      ? 'bg-[#0D9488] text-white'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              {filteredContacts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                  No contacts match this filter.
                </div>
              ) : (
                filteredContacts.map((c) => {
                  const check = canCallContact(c);
                  return (
                    <div
                      key={c.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#0B1D3A] dark:text-white truncate">
                            {c.name}
                          </span>
                          <span
                            className={`text-[10px] font-semibold shrink-0 ${
                              c.blocked
                                ? 'text-rose-500'
                                : c.online
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            {c.blocked ? 'Blocked' : c.online ? 'Available' : 'Offline'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {c.username} · {c.phone}
                          {c.city ? ` · ${c.city}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!c.id.startsWith('desk-') && (
                          <button
                            type="button"
                            onClick={() =>
                              setContacts((prev) =>
                                prev.map((item) =>
                                  item.id === c.id ? { ...item, favorite: !item.favorite } : item
                                )
                              )
                            }
                            title="Favorite"
                            className={`p-1.5 rounded-lg border cursor-pointer ${
                              c.favorite
                                ? 'border-amber-400 text-amber-500 bg-amber-50 dark:bg-amber-950/30'
                                : 'border-slate-200 dark:border-slate-700 text-slate-400'
                            }`}
                          >
                            <Star className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!check.allowed}
                          onClick={() =>
                            void startCall([c.name], 'audio', {
                              roleHint: c.roleHint || 'family',
                              city: c.city || activeCity.city,
                            })
                          }
                          className="p-1.5 rounded-lg bg-[#0D9488] text-white cursor-pointer disabled:opacity-40"
                          title="Voice Call"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!check.allowed}
                          onClick={() =>
                            void startCall([c.name], 'video', {
                              roleHint: c.roleHint || 'family',
                              city: c.city || activeCity.city,
                            })
                          }
                          className="p-1.5 rounded-lg bg-[#0B1D3A] dark:bg-slate-800 text-white cursor-pointer disabled:opacity-40"
                          title="Video Call"
                        >
                          <Video className="w-3.5 h-3.5" />
                        </button>
                        {!c.id.startsWith('desk-') && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setContacts((prev) =>
                                  prev.map((item) =>
                                    item.id === c.id ? { ...item, blocked: !item.blocked } : item
                                  )
                                )
                              }
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 cursor-pointer"
                              title={c.blocked ? 'Unblock' : 'Block'}
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onReportAbuse?.(c.name, 'Reported from In-App Calls contacts');
                                setFeedback(
                                  `Abuse report submitted against ${c.name} for Owner moderation.`
                                );
                              }}
                              className="p-1.5 rounded-lg border border-rose-200 text-rose-500 cursor-pointer"
                              title="Report Abuse"
                            >
                              <Flag className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {c.isCustom && (
                          <button
                            type="button"
                            onClick={() =>
                              setContacts((prev) => prev.filter((item) => item.id !== c.id))
                            }
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 cursor-pointer"
                            title="Remove contact"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right: Privacy & Call History */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3 text-xs">
            <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-[#0D9488]" />
              <span>Call Privacy &amp; Data Controls</span>
            </div>
            <label className="block space-y-1">
              <span className="text-slate-500">Who can call you in-app?</span>
              <select
                value={privacySetting}
                onChange={(e) => setPrivacySetting(e.target.value as CallPrivacyLevel)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#061021]"
              >
                <option value="everyone">Everyone on Navia Global</option>
                <option value="contacts">Saved Contacts &amp; Active Bookings Only</option>
                <option value="family">Family Circle Only</option>
                <option value="nobody">Nobody (Do Not Disturb)</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer">
              <span>Default to Low-Data Mode on Video Calls</span>
              <input
                type="checkbox"
                checked={lowDataDefault}
                onChange={() => setLowDataDefault((v) => !v)}
              />
            </label>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1D3A] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-sm text-[#0B1D3A] dark:text-white flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#EA580C]" />
                <span>Call History ({history.length})</span>
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={() => setHistory([])}
                  className="text-[11px] font-semibold text-slate-500 hover:text-rose-500 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="space-y-2 text-xs max-h-[380px] overflow-y-auto">
              {history.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-5 text-center text-slate-500">
                  No recent calls logged yet.
                </div>
              ) : (
                history.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#061021] p-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {item.direction === 'missed' ? (
                        <PhoneMissed className="w-4 h-4 text-rose-500 shrink-0" />
                      ) : (
                        <PhoneCall className="w-4 h-4 text-[#0D9488] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold truncate">{item.contactName}</div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {item.mode.toUpperCase()} ·{' '}
                          {item.durationSec > 0 ? formatTimer(item.durationSec) : 'Missed'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void startCall([item.contactName], item.mode, {
                          roomCode: item.roomCode,
                          city: activeCity.city,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer shrink-0"
                    >
                      Call Back
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Incoming Call Modal */}
      {incomingCall && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#0B1D3A] border border-teal-400/50 text-white p-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-[#0D9488] mx-auto flex items-center justify-center">
              <PhoneIncoming className="w-8 h-8" />
            </div>
            <div>
              <div className="text-xs text-teal-300 font-semibold">
                Incoming Navia {incomingCall.mode === 'video' ? 'Video' : 'Voice'} Call (Zero Airtime)
              </div>
              <div className="font-display text-xl font-bold mt-1">{incomingCall.callerName}</div>
              <div className="text-xs text-slate-300 mt-0.5">{incomingCall.city}</div>
            </div>
            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  tonePlayerRef.current?.playHangup();
                  setHistory((prev) => [
                    {
                      id: `ch-${Date.now()}`,
                      contactName: incomingCall.callerName,
                      mode: incomingCall.mode,
                      direction: 'missed',
                      durationSec: 0,
                      lowDataMode: false,
                      createdAtMs: Date.now(),
                    },
                    ...prev,
                  ]);
                  setIncomingCall(null);
                  setFeedback(`Declined and sent quick reply: "I'll call you back in 5 minutes."`);
                }}
                className="px-4 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Decline &amp; Msg
              </button>
              <button
                type="button"
                onClick={() => {
                  const name = incomingCall.callerName;
                  const mode = incomingCall.mode;
                  const roleHint = incomingCall.roleHint;
                  const city = incomingCall.city;
                  setIncomingCall(null);
                  void startCall([name], mode, { roleHint, city });
                }}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                Accept Call
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
