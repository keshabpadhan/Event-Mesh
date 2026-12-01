export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    signal?: AbortSignal;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'K.O.R.E.-Web',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const baseUrl = import.meta.env.VITE_API_URL ?? '';
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.error?.code ?? 'REQUEST_FAILED',
      data?.error?.message ?? `Request failed (${res.status})`
    );
  }
  return data as T;
}
