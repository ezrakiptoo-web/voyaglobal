/**
 * WebRTC, MediaDevices, Audio Analyser, and Web Audio Ringtone Engine
 * for Navia Global In-App Calling Center.
 */

export interface AcquiredMediaResult {
  stream: MediaStream | null;
  audioAvailable: boolean;
  videoAvailable: boolean;
  errorReason: string | null;
}

export async function acquireCallMedia(options: {
  audio: boolean;
  video: boolean;
  lowDataMode: boolean;
  facingMode: 'user' | 'environment';
}): Promise<AcquiredMediaResult> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return {
      stream: null,
      audioAvailable: false,
      videoAvailable: false,
      errorReason: 'Browser media devices are unavailable in this environment.',
    };
  }

  const videoConstraints: MediaTrackConstraints | false = options.video
    ? {
        facingMode: { ideal: options.facingMode },
        width: { ideal: options.lowDataMode ? 320 : 1280 },
        height: { ideal: options.lowDataMode ? 240 : 720 },
        frameRate: { ideal: options.lowDataMode ? 15 : 30 },
      }
    : false;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: options.audio
        ? {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          }
        : false,
      video: videoConstraints,
    });
    return {
      stream,
      audioAvailable: stream.getAudioTracks().length > 0,
      videoAvailable: stream.getVideoTracks().length > 0,
      errorReason: null,
    };
  } catch (err) {
    // If video failed (e.g. no webcam or cam blocked), fall back to audio-only
    if (options.video && options.audio) {
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        return {
          stream: audioOnly,
          audioAvailable: audioOnly.getAudioTracks().length > 0,
          videoAvailable: false,
          errorReason: 'Camera unavailable — connected with microphone audio.',
        };
      } catch (audioErr) {
        const msg =
          audioErr instanceof Error ? audioErr.message : 'Microphone permission denied.';
        return {
          stream: null,
          audioAvailable: false,
          videoAvailable: false,
          errorReason: `${msg} (Using Live Caption & Voice Bridge)`,
        };
      }
    }
    const msg = err instanceof Error ? err.message : 'Microphone permission denied.';
    return {
      stream: null,
      audioAvailable: false,
      videoAvailable: false,
      errorReason: `${msg} (Using Live Caption & Voice Bridge)`,
    };
  }
}

export class CallTonePlayer {
  private ctx: AudioContext | null = null;
  private intervalId: number | null = null;
  private activeNodes: AudioNode[] = [];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playDualTone(freqA: number, freqB: number, durationMs: number, volume = 0.05) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.03);
    gain.gain.setValueAtTime(volume, now + durationMs / 1000 - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
    gain.connect(ctx.destination);

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(freqA, now);
    oscA.connect(gain);

    const oscB = ctx.createOscillator();
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(freqB, now);
    oscB.connect(gain);

    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + durationMs / 1000);
    oscB.stop(now + durationMs / 1000);
    this.activeNodes.push(oscA, oscB, gain);
  }

  startRingback() {
    this.stopAll();
    this.playDualTone(440, 480, 750, 0.04);
    this.intervalId = window.setInterval(() => {
      this.playDualTone(440, 480, 750, 0.04);
    }, 2200);
  }

  startIncomingRing() {
    this.stopAll();
    const chime = () => {
      this.playDualTone(523.25, 659.25, 320, 0.06);
      window.setTimeout(() => {
        if (this.intervalId !== null) {
          this.playDualTone(659.25, 783.99, 420, 0.06);
        }
      }, 360);
    };
    chime();
    this.intervalId = window.setInterval(chime, 2100);
  }

  playConnect() {
    this.stopAll();
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    gain.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(783.99, now + 0.11);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  playHangup() {
    this.stopAll();
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    gain.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.setValueAtTime(340, now + 0.14);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  stopAll() {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }
    this.activeNodes = [];
  }
}

export function createAudioLevelMonitor(
  stream: MediaStream | null,
  onLevel: (level: number) => void
): () => void {
  if (!stream || stream.getAudioTracks().length === 0 || typeof window === 'undefined') {
    onLevel(0);
    return () => {};
  }
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return () => {};

  let ctx: AudioContext | null = null;
  let rafId = 0;
  let stopped = false;

  try {
    ctx = new Ctx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    let lastTick = 0;
    const tick = (ts: number) => {
      if (stopped) return;
      if (ts - lastTick >= 70) {
        lastTick = ts;
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i += 1) {
          const centered = (data[i] - 128) / 128;
          sumSq += centered * centered;
        }
        const rms = Math.sqrt(sumSq / data.length);
        onLevel(Math.min(100, Math.round(rms * 280)));
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
  } catch {
    onLevel(0);
  }

  return () => {
    stopped = true;
    if (rafId) window.cancelAnimationFrame(rafId);
    if (ctx && ctx.state !== 'closed') {
      void ctx.close().catch(() => {});
    }
  };
}

export interface RemotePeerState {
  peerId: string;
  name: string;
  stream: MediaStream | null;
  muted: boolean;
  cameraOn: boolean;
  lowDataMode: boolean;
  connectionState: string;
}

export class CallRoomClient {
  readonly roomCode: string;
  readonly peerId: string;
  readonly localName: string;
  private localStream: MediaStream | null;
  private eventSource: EventSource | null = null;
  private bc: BroadcastChannel | null = null;
  private pcs = new Map<string, RTCPeerConnection>();
  private peersMeta = new Map<string, RemotePeerState>();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();
  private onPeersChange: (peers: RemotePeerState[]) => void;
  private onCaption?: (fromName: string, text: string) => void;
  private onStatus?: (msg: string) => void;
  private closed = false;

  constructor(params: {
    roomCode: string;
    peerId: string;
    localName: string;
    localStream: MediaStream | null;
    onPeersChange: (peers: RemotePeerState[]) => void;
    onCaption?: (fromName: string, text: string) => void;
    onStatus?: (msg: string) => void;
  }) {
    this.roomCode = params.roomCode;
    this.peerId = params.peerId;
    this.localName = params.localName;
    this.localStream = params.localStream;
    this.onPeersChange = params.onPeersChange;
    this.onCaption = params.onCaption;
    this.onStatus = params.onStatus;
  }

  connect() {
    const url = `/api/calls/rooms/${encodeURIComponent(this.roomCode)}/events?peerId=${encodeURIComponent(this.peerId)}&name=${encodeURIComponent(this.localName)}`;
    const es = new EventSource(url);
    this.eventSource = es;

    es.addEventListener('room:state', (ev) => {
      if (this.closed) return;
      try {
        const data = JSON.parse((ev as MessageEvent).data) as {
          participants: Array<{
            peerId: string;
            name: string;
            mediaState?: { muted?: boolean; cameraOn?: boolean; lowDataMode?: boolean };
          }>;
        };
        for (const p of data.participants || []) {
          this.ensurePeerEntry(p.peerId, p.name, p.mediaState);
          void this.initiateConnectionIfPolite(p.peerId);
        }
        this.emitPeers();
      } catch {
        // Ignore parse error
      }
    });

    es.addEventListener('peer:joined', (ev) => {
      if (this.closed) return;
      try {
        const p = JSON.parse((ev as MessageEvent).data) as {
          peerId: string;
          name: string;
          mediaState?: { muted?: boolean; cameraOn?: boolean; lowDataMode?: boolean };
        };
        this.ensurePeerEntry(p.peerId, p.name, p.mediaState);
        this.onStatus?.(`${p.name} joined room ${this.roomCode}`);
        void this.initiateConnectionIfPolite(p.peerId);
        this.emitPeers();
      } catch {
        // Ignore
      }
    });

    es.addEventListener('peer:left', (ev) => {
      if (this.closed) return;
      try {
        const p = JSON.parse((ev as MessageEvent).data) as { peerId: string; name: string };
        this.removePeer(p.peerId);
        this.onStatus?.(`${p.name || 'Participant'} left the call.`);
      } catch {
        // Ignore
      }
    });

    es.addEventListener('signal', (ev) => {
      if (this.closed) return;
      try {
        const msg = JSON.parse((ev as MessageEvent).data) as {
          fromPeerId: string;
          fromName: string;
          type: string;
          payload: unknown;
        };
        void this.handleSignal(msg);
      } catch {
        // Ignore
      }
    });

    es.onerror = () => {
      if (!this.closed) {
        this.onStatus?.('Reconnecting live room signaling...');
      }
    };

    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`navia_calls_${this.roomCode}`);
      this.bc.onmessage = (ev) => {
        const msg = ev.data as {
          fromPeerId?: string;
          fromName?: string;
          toPeerId?: string;
          type?: string;
          payload?: unknown;
        };
        if (!msg || msg.fromPeerId === this.peerId) return;
        if (msg.toPeerId && msg.toPeerId !== this.peerId) return;
        if (msg.type === 'caption' && typeof msg.payload === 'string') {
          this.onCaption?.(msg.fromName || 'Peer', msg.payload);
        }
      };
    }
  }

  private ensurePeerEntry(
    peerId: string,
    name: string,
    mediaState?: { muted?: boolean; cameraOn?: boolean; lowDataMode?: boolean }
  ) {
    if (!this.peersMeta.has(peerId)) {
      this.peersMeta.set(peerId, {
        peerId,
        name,
        stream: null,
        muted: Boolean(mediaState?.muted),
        cameraOn: mediaState?.cameraOn !== false,
        lowDataMode: Boolean(mediaState?.lowDataMode),
        connectionState: 'connecting',
      });
    }
  }

  private getOrCreatePc(remotePeerId: string, remoteName: string): RTCPeerConnection {
    const existing = this.pcs.get(remotePeerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });
    this.pcs.set(remotePeerId, pc);
    this.ensurePeerEntry(remotePeerId, remoteName);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void this.sendSignal(remotePeerId, 'ice-candidate', event.candidate.toJSON());
      }
    };

    pc.ontrack = (event) => {
      const remoteStream = event.streams[0] || new MediaStream([event.track]);
      const meta = this.peersMeta.get(remotePeerId);
      if (meta) {
        meta.stream = remoteStream;
        meta.connectionState = 'connected';
        this.emitPeers();
      }
    };

    pc.onconnectionstatechange = () => {
      const meta = this.peersMeta.get(remotePeerId);
      if (meta) {
        meta.connectionState = pc.connectionState;
        this.emitPeers();
      }
      if (pc.connectionState === 'failed') {
        pc.restartIce?.();
      }
    };

    return pc;
  }

  private async initiateConnectionIfPolite(remotePeerId: string) {
    // Lexicographically smaller peerId initiates the offer to prevent offer glare
    if (this.peerId < remotePeerId) {
      const meta = this.peersMeta.get(remotePeerId);
      const pc = this.getOrCreatePc(remotePeerId, meta?.name || 'Peer');
      if (pc.signalingState !== 'stable') return;
      const offer = await pc.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      await pc.setLocalDescription(offer);
      await this.sendSignal(remotePeerId, 'offer', pc.localDescription);
    }
  }

  private async handleSignal(msg: {
    fromPeerId: string;
    fromName: string;
    type: string;
    payload: unknown;
  }) {
    if (msg.type === 'media-state' && msg.payload && typeof msg.payload === 'object') {
      const p = msg.payload as Record<string, unknown>;
      const meta = this.peersMeta.get(msg.fromPeerId);
      if (meta) {
        meta.muted = Boolean(p.muted);
        meta.cameraOn = p.cameraOn !== false;
        meta.lowDataMode = Boolean(p.lowDataMode);
        this.emitPeers();
      }
      return;
    }

    if (msg.type === 'chat-caption' && typeof msg.payload === 'string') {
      this.onCaption?.(msg.fromName, msg.payload);
      return;
    }

    const pc = this.getOrCreatePc(msg.fromPeerId, msg.fromName);

    if (msg.type === 'offer' && msg.payload) {
      await pc.setRemoteDescription(new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit));
      const queued = this.pendingIce.get(msg.fromPeerId) || [];
      for (const ice of queued) {
        await pc.addIceCandidate(new RTCIceCandidate(ice)).catch(() => {});
      }
      this.pendingIce.delete(msg.fromPeerId);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await this.sendSignal(msg.fromPeerId, 'answer', pc.localDescription);
    } else if (msg.type === 'answer' && msg.payload) {
      if (pc.signalingState === 'have-local-offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit));
        const queued = this.pendingIce.get(msg.fromPeerId) || [];
        for (const ice of queued) {
          await pc.addIceCandidate(new RTCIceCandidate(ice)).catch(() => {});
        }
        this.pendingIce.delete(msg.fromPeerId);
      }
    } else if (msg.type === 'ice-candidate' && msg.payload) {
      const ice = msg.payload as RTCIceCandidateInit;
      if (pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(ice)).catch(() => {});
      } else {
        const list = this.pendingIce.get(msg.fromPeerId) || [];
        list.push(ice);
        this.pendingIce.set(msg.fromPeerId, list);
      }
    }
  }

  private async sendSignal(toPeerId: string | undefined, type: string, payload: unknown) {
    if (this.closed) return;
    try {
      await fetch(`/api/calls/rooms/${encodeURIComponent(this.roomCode)}/signal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fromPeerId: this.peerId,
          fromName: this.localName,
          toPeerId,
          type,
          payload,
        }),
      });
    } catch {
      // Ignore network hiccup
    }
  }

  async replaceTrack(kind: 'audio' | 'video', newTrack: MediaStreamTrack | null, nextStream: MediaStream | null) {
    this.localStream = nextStream;
    for (const pc of this.pcs.values()) {
      const sender = pc.getSenders().find((s) => s.track?.kind === kind);
      if (sender) {
        await sender.replaceTrack(newTrack).catch(() => {});
      } else if (newTrack && nextStream) {
        pc.addTrack(newTrack, nextStream);
      }
    }
  }

  broadcastMediaState(state: { muted: boolean; cameraOn: boolean; lowDataMode: boolean }) {
    void this.sendSignal(undefined, 'media-state', state);
  }

  sendCaption(text: string) {
    void this.sendSignal(undefined, 'chat-caption', text);
    this.bc?.postMessage({
      fromPeerId: this.peerId,
      fromName: this.localName,
      type: 'caption',
      payload: text,
    });
  }

  private removePeer(peerId: string) {
    const pc = this.pcs.get(peerId);
    if (pc) {
      pc.close();
      this.pcs.delete(peerId);
    }
    this.peersMeta.delete(peerId);
    this.pendingIce.delete(peerId);
    this.emitPeers();
  }

  private emitPeers() {
    this.onPeersChange(Array.from(this.peersMeta.values()));
  }

  disconnect() {
    if (this.closed) return;
    this.closed = true;
    this.eventSource?.close();
    this.eventSource = null;
    this.bc?.close();
    this.bc = null;
    for (const pc of this.pcs.values()) {
      pc.close();
    }
    this.pcs.clear();
    this.peersMeta.clear();
    void fetch(`/api/calls/rooms/${encodeURIComponent(this.roomCode)}/leave`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ peerId: this.peerId }),
      keepalive: true,
    }).catch(() => {});
  }
}
