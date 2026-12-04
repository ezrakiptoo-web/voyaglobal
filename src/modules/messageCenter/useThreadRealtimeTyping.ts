import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActiveTypingPeer } from './TypingIndicator';
import { generateSecureId } from '../../utils/securityValidation';

interface UseThreadRealtimeTypingParams {
  threadId: string | null;
  userId: string;
  userName: string;
  enabled: boolean;
}

export function useThreadRealtimeTyping({
  threadId,
  userId,
  userName,
  enabled,
}: UseThreadRealtimeTypingParams) {
  const [activeTypers, setActiveTypers] = useState<ActiveTypingPeer[]>([]);
  const [wsConnected, setWsConnected] = useState(false);

  const sessionIdRef = useRef<string>(generateSecureId('sess'));
  const wsRef = useRef<WebSocket | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const lastEmitAtRef = useRef<number>(0);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<number | null>(null);

  const sendFrame = useCallback((payload: Record<string, unknown>) => {
    const sock = wsRef.current;
    if (sock && sock.readyState === WebSocket.OPEN) {
      sock.send(JSON.stringify(payload));
    }
  }, []);

  const stopTyping = useCallback(() => {
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (!threadId) return;
    sendFrame({
      type: 'typing:stop',
      threadId,
      sessionId: sessionIdRef.current,
      senderUid: userId,
      senderName: userName,
    });
  }, [threadId, userId, userName, sendFrame]);

  const notifyTyping = useCallback(() => {
    if (!enabled || !threadId) return;
    const now = Date.now();
    if (now - lastEmitAtRef.current >= 900) {
      lastEmitAtRef.current = now;
      sendFrame({
        type: 'typing:start',
        threadId,
        sessionId: sessionIdRef.current,
        senderUid: userId,
        senderName: userName,
      });
    }
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      stopTyping();
    }, 2200);
  }, [enabled, threadId, userId, userName, sendFrame, stopTyping]);

  const notifyMessageSent = useCallback(
    (preview: string) => {
      stopTyping();
      if (!threadId) return;
      sendFrame({
        type: 'message:notify',
        threadId,
        sessionId: sessionIdRef.current,
        senderUid: userId,
        senderName: userName,
        preview,
      });
    },
    [threadId, userId, userName, sendFrame, stopTyping]
  );

  useEffect(() => {
    if (!enabled) {
      setActiveTypers([]);
      stopTyping();
    }
  }, [enabled, stopTyping]);

  useEffect(() => {
    if (typeof window === 'undefined' || !threadId) {
      setActiveTypers([]);
      return;
    }

    let cancelled = false;
    setActiveTypers([]);

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws/messages`;
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        reconnectAttemptRef.current = 0;
        setWsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'join',
            threadId,
            sessionId: sessionIdRef.current,
            senderUid: userId,
            senderName: userName,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as {
            type?: string;
            threadId?: string;
            typers?: ActiveTypingPeer[];
          };
          if (data.type === 'typing:update' && data.threadId === threadId && Array.isArray(data.typers)) {
            if (!enabled) {
              setActiveTypers([]);
              return;
            }
            const others = data.typers.filter((t) => t.sessionId !== sessionIdRef.current);
            setActiveTypers(others);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (cancelled) return;
        const delay = Math.min(8000, 1000 * Math.pow(2, reconnectAttemptRef.current));
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        setWsConnected(false);
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      const sock = wsRef.current;
      if (sock) {
        if (sock.readyState === WebSocket.OPEN) {
          sock.send(
            JSON.stringify({
              type: 'typing:stop',
              threadId,
              sessionId: sessionIdRef.current,
              senderUid: userId,
              senderName: userName,
            })
          );
        }
        sock.close();
        wsRef.current = null;
      }
    };
  }, [threadId, userId, userName, enabled]);

  return {
    activeTypers,
    wsConnected,
    notifyTyping,
    stopTyping,
    notifyMessageSent,
  };
}
