import type { Response } from 'express';
import { RealtimeEventType, Role } from '../enums';

export interface RealtimeEnvelope<T = Record<string, unknown>> {
  type: RealtimeEventType;
  eventId: string;
  at: string;
  data: T;
}

export interface SseSubscriber {
  id: string;
  eventId: string;
  userId: string;
  roles: Role[];
  zoneIds: string[];
  res: Response;
}

export interface PublishMeta {
  zoneId?: string | null;
  assigneeId?: string | null;
  reporterId?: string | null;
  serviceType?: string;
  audience?: string; // ALL | ROLE:<Role> | ZONE:<zoneId>
}

class RealtimeBus {
  private subscribers = new Map<string, SseSubscriber>();

  subscribe(sub: SseSubscriber): () => void {
    this.subscribers.set(sub.id, sub);
    return () => {
      this.subscribers.delete(sub.id);
    };
  }

  subscriberCount(eventId?: string): number {
    if (!eventId) return this.subscribers.size;
    let count = 0;
    for (const sub of this.subscribers.values()) {
      if (sub.eventId === eventId) count++;
    }
    return count;
  }

  publish<T extends Record<string, unknown>>(
    eventId: string,
    type: RealtimeEventType,
    data: T,
    meta: PublishMeta = {}
  ): void {
    const envelope: RealtimeEnvelope<T> = {
      type,
      eventId,
      at: new Date().toISOString(),
      data,
    };
    const serialized = `event: ${type}\ndata: ${JSON.stringify(envelope)}\n\n`;

    for (const sub of this.subscribers.values()) {
      if (sub.eventId !== eventId) continue;
      if (!this.shouldDeliver(sub, type, meta)) continue;
      try {
        sub.res.write(serialized);
      } catch {
        this.subscribers.delete(sub.id);
      }
    }
  }

  private shouldDeliver(
    sub: SseSubscriber,
    type: RealtimeEventType,
    meta: PublishMeta
  ): boolean {
    const isCommand =
      sub.roles.includes('EVENT_DIRECTOR') ||
      sub.roles.includes('COMMAND_OPERATOR');
    const isZoneLead = sub.roles.includes('ZONE_LEAD');
    const inZone = Boolean(meta.zoneId && sub.zoneIds.includes(meta.zoneId));
    const isAssignee = Boolean(meta.assigneeId && meta.assigneeId === sub.userId);

    switch (type) {
      case 'crowd.updated':
        return true;

      case 'incident.created':
      case 'incident.updated':
      case 'incident_created':
      case 'incident_updated':
        return true;

      case 'alert.created':
      case 'alert.acked':
        return true;

      case 'task.updated':
      case 'task_created':
      case 'task_updated':
      case 'task_proof_submitted':
      case 'task_verified':
      case 'task_rejected':
        return true;

      case 'broadcast.created': {
        if (isCommand) return true;
        const audience = meta.audience ?? 'ALL';
        if (audience === 'ALL') return true;
        if (audience.startsWith('ROLE:')) {
          const targetRole = audience.slice(5) as Role;
          return sub.roles.includes(targetRole);
        }
        if (audience.startsWith('ZONE:')) {
          const targetZone = audience.slice(5);
          return sub.zoneIds.includes(targetZone);
        }
        return false;
      }

      case 'qrs.created':
      case 'qrs.updated':
      case 'quick_alert_created':
      case 'quick_alert_updated':
      case 'quick_alert_escalated':
        return true;

      default:
        return isCommand;
    }
  }
}

export const realtimeBus = new RealtimeBus();
