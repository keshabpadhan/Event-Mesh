import { useEffect, useRef, useState } from 'react';
import { getSessionToken } from '../lib/api';
import { RealtimeEventType } from '../lib/enums';

export interface RealtimeMessage<T = any> {
  type: RealtimeEventType;
  eventId: string;
  at: string;
  data: T;
}

const STREAM_EVENTS: RealtimeEventType[] = [
  'incident.created',
  'incident.updated',
  'incident_created',
  'incident_updated',
  'alert.created',
  'alert.acked',
  'crowd.updated',
  'task.updated',
  'task_created',
  'task_updated',
  'task_proof_submitted',
  'task_verified',
  'task_rejected',
  'broadcast.created',
  'qrs.created',
  'qrs.updated',
  'quick_alert_created',
  'quick_alert_updated',
  'quick_alert_escalated',
];

export function useEventStream(
  eventId: string | undefined,
  handlers: {
    onEvent: (msg: RealtimeMessage) => void;
    onReconnect: () => void;
  }
) {
  const [connected, setConnected] = useState(false);
  const onEventRef = useRef(handlers.onEvent);
  const onReconnectRef = useRef(handlers.onReconnect);
  onEventRef.current = handlers.onEvent;
  onReconnectRef.current = handlers.onReconnect;

  useEffect(() => {
    if (!eventId) return;
    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;
    let hadConnectedOnce = false;

    const connect = () => {
      if (closed) return;
      const base = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '');
      const token = getSessionToken();
      const tokenQuery = token ? `?token=${encodeURIComponent(token)}` : '';
      source = new EventSource(`${base}/api/events/${eventId}/stream${tokenQuery}`, {
        withCredentials: true,
      });

      source.onopen = () => {
        setConnected(true);
        if (hadConnectedOnce) {
          onReconnectRef.current();
        }
        hadConnectedOnce = true;
      };

      for (const evtName of STREAM_EVENTS) {
        source.addEventListener(evtName, (e: MessageEvent) => {
          try {
            const parsed = JSON.parse(e.data) as RealtimeMessage;
            onEventRef.current(parsed);
          } catch {
            // ignore malformed frame
          }
        });
      }

      source.onerror = () => {
        setConnected(false);
        source?.close();
        if (!closed) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };
    };

    const handleVisibleOrOnline = () => {
      if (document.visibilityState === 'visible') {
        onReconnectRef.current();
        if (!source || source.readyState === EventSource.CLOSED) {
          connect();
        }
      }
    };

    connect();
    document.addEventListener('visibilitychange', handleVisibleOrOnline);
    window.addEventListener('online', handleVisibleOrOnline);

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      document.removeEventListener('visibilitychange', handleVisibleOrOnline);
      window.removeEventListener('online', handleVisibleOrOnline);
      source?.close();
    };
  }, [eventId]);

  // Lightweight 15-second fallback poll ONLY while SSE stream is disconnected
  useEffect(() => {
    if (!eventId || connected) return;
    const poll = setInterval(() => {
      onReconnectRef.current();
    }, 15_000);
    return () => clearInterval(poll);
  }, [eventId, connected]);

  return { connected };
}
