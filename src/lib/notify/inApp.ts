import { DispatchPayload, DispatchTarget, NotificationChannelAdapter } from './channel';

export const inAppChannel: NotificationChannelAdapter = {
  channel: 'IN_APP',
  buildDispatch(target: DispatchTarget, message: string): DispatchPayload {
    return {
      channel: 'IN_APP',
      userId: target.userId,
      payload: {
        message,
        recipientName: target.name,
      },
    };
  },
};
