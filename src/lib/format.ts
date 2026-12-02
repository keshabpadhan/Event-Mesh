import { Role } from './enums';

export const IST_TIMEZONE = 'Asia/Kolkata';

export function formatIST(input: string | Date | null | undefined): string {
  if (!input) return '—';
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatISTTimeOnly(input: string | Date | null | undefined): string {
  if (!input) return '—';
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—';
  const abs = Math.abs(Math.round(seconds));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  }
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function formatCountdown(targetIso: string, nowMs: number): {
  label: string;
  overdue: boolean;
} {
  const diffSec = Math.floor((new Date(targetIso).getTime() - nowMs) / 1000);
  const overdue = diffSec <= 0;
  const abs = Math.abs(diffSec);
  const hrs = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  const core =
    hrs > 0
      ? `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return {
    label: overdue ? `-${core}` : core,
    overdue,
  };
}

export function maskPhoneForRole(phone: string, viewerRole?: Role | null): string {
  if (viewerRole === 'EVENT_DIRECTOR') {
    return phone;
  }
  const trimmed = phone.trim();
  if (trimmed.length <= 4) return '****';
  const last4 = trimmed.slice(-4);
  if (trimmed.startsWith('+91')) {
    return `+91 ******${last4}`;
  }
  return `******${last4}`;
}

export function humanizeEnum(value: string): string {
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatEventName(name?: string | null): string {
  if (!name) return '';
  return name
    .replace(/\s*\(Demo\)/gi, '')
    .replace(/\s+\b2025\b/g, '')
    .trim();
}
