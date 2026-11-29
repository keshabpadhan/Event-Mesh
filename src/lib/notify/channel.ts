import { NotificationChannel } from '../enums';

export interface DispatchTarget {
  userId: string;
  phone: string;
  name: string;
}

export interface DispatchPayload {
  channel: NotificationChannel;
  userId: string;
  payload: Record<string, unknown>;
}

export interface NotificationChannelAdapter {
  readonly channel: NotificationChannel;
  buildDispatch(target: DispatchTarget, message: string): DispatchPayload;
}
