export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const BASE = '/api';

interface RequestOptions {
  method?: string;
  body?: unknown;
  token?: string | null;
}

async function parseResponse<T>(res: Response, path: string): Promise<T> {
  if (!res.ok) {
    let message = 'Terjadi kesalahan pada server. Silakan coba lagi.';
    try {
      const data = await res.json();
      if (data && typeof data === 'object') {
        message = data.message || data.title || data.detail || message;
      }
    } catch {
      // ignore non-JSON error bodies
    }
    if (res.status === 401 && !path.endsWith('/login')) {
      message = message || 'Sesi Anda telah berakhir. Silakan masuk kembali.';
    }
    throw new ApiError(message, res.status);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, token } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Tidak dapat terhubung ke server. Pastikan backend berjalan.', 0);
  }

  return parseResponse<T>(res, path);
}

/** Multipart form upload (image uploads). Let the browser set the Content-Type boundary. */
async function requestForm<T>(
  path: string,
  method: string,
  form: FormData,
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: form });
  } catch {
    throw new ApiError('Tidak dapat terhubung ke server. Pastikan backend berjalan.', 0);
  }

  return parseResponse<T>(res, path);
}

export const api = {
  get: <T>(path: string, token?: string | null) => request<T>(path, { token }),
  post: <T>(path: string, body?: unknown, token?: string | null) =>
    request<T>(path, { method: 'POST', body, token }),
  put: <T>(path: string, body?: unknown, token?: string | null) =>
    request<T>(path, { method: 'PUT', body, token }),
  del: <T>(path: string, token?: string | null) => request<T>(path, { method: 'DELETE', token }),
  postForm: <T>(path: string, form: FormData, token?: string | null) =>
    requestForm<T>(path, 'POST', form, token),
  putForm: <T>(path: string, form: FormData, token?: string | null) =>
    requestForm<T>(path, 'PUT', form, token),
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Terjadi kesalahan yang tidak terduga.';
}
