import { DispatchPayload, DispatchTarget, NotificationChannelAdapter } from './channel';

export function buildWhatsappLink(phone: string, message: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${digits}?text=${encoded}`;
}

export const whatsappLinkChannel: NotificationChannelAdapter = {
  channel: 'WHATSAPP_LINK',
  buildDispatch(target: DispatchTarget, message: string): DispatchPayload {
    return {
      channel: 'WHATSAPP_LINK',
      userId: target.userId,
      payload: {
        message,
        recipientName: target.name,
        url: buildWhatsappLink(target.phone, message),
      },
    };
  },
};
