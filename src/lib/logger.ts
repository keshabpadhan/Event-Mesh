export function logStructured(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: Record<string, unknown> = {}
): void {
  const sanitized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (k.toLowerCase().includes('pin') || k.toLowerCase().includes('secret')) {
      continue;
    }
    sanitized[k] = v;
  }

  const entry = {
    ts: new Date().toISOString(),
    level,
    service: 'kinetix-ieoir',
    event,
    ...sanitized,
  };

  if (level === 'error') {
    console.error(JSON.stringify(entry));
  } else if (level === 'warn') {
    console.warn(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(entry));
  }
}
