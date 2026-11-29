import { useEffect, useRef, useState } from 'react';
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
  'alert.created',
  'alert.acked',
  'crowd.updated',
  'task.updated',
  'broadcast.created',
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
      source = new EventSource(`/api/events/${eventId}/stream`, {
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

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      source?.close();
    };
  }, [eventId]);

  return { connected };
}
