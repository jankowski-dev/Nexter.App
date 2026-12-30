import { errorEnvelopeSchema } from '@nexter/contracts';
import { notifyUnauthorized } from '../auth-events';

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly requestId?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function readCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;

  return document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  schema?: { parse: (value: unknown) => T },
): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const csrfToken = readCookie('nexter_csrf');
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };

  if (csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    headers['x-csrf-token'] = csrfToken;
  }

  const response = await fetch(path, {
    credentials: 'include',
    ...init,
    method,
    headers,
  });

  const text = await response.text();
  let payload: unknown;

  if (text.length > 0) {
    try {
      payload = JSON.parse(text);
    } catch {
      throw new ApiError('INVALID_RESPONSE', 'Сервер вернул некорректный ответ');
    }
  }

  if (!response.ok) {
    const parsed = errorEnvelopeSchema.safeParse(payload);

    if (parsed.success) {
      if (response.status === 401 && parsed.data.error.code === 'AUTH_REQUIRED') {
        notifyUnauthorized();
      }

      throw new ApiError(
        parsed.data.error.code,
        parsed.data.error.message,
        parsed.data.error.requestId,
        parsed.data.error.details,
      );
    }

    if (response.status === 401) {
      notifyUnauthorized();
    }

    throw new ApiError('HTTP_ERROR', `Ошибка запроса (${response.status})`);
  }

  if (schema) {
    return schema.parse(payload);
  }

  return payload as T;
}

export async function apiPost<T>(
  path: string,
  body: unknown,
  schema?: { parse: (value: unknown) => T },
  signal?: AbortSignal,
): Promise<T> {
  return apiFetch<T>(
    path,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    },
    schema,
  );
}

export async function apiPut<T>(
  path: string,
  body: unknown,
  schema?: { parse: (value: unknown) => T },
): Promise<T> {
  return apiFetch<T>(
    path,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
    schema,
  );
}

export async function apiPatch<T>(
  path: string,
  body: unknown,
  schema?: { parse: (value: unknown) => T },
): Promise<T> {
  return apiFetch<T>(
    path,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
    schema,
  );
}

export async function apiDelete<T>(
  path: string,
  schema?: { parse: (value: unknown) => T },
): Promise<T> {
  return apiFetch<T>(path, { method: 'DELETE' }, schema);
}

export interface ApiUploadOptions<T> {
  schema?: { parse: (value: unknown) => T };
  onProgress?: (loaded: number, total: number) => void;
  signal?: AbortSignal;
}

/**
 * JSON POST over XMLHttpRequest so uploads report real progress events.
 * Mirrors apiFetch semantics: CSRF cookie header, Zod response schema,
 * ApiError envelope parsing, 401 unauthorized notification.
 */
export function apiUploadJson<T>(
  path: string,
  body: unknown,
  options: ApiUploadOptions<T> = {},
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (typeof XMLHttpRequest === 'undefined') {
      reject(new ApiError('NETWORK_ERROR', 'Нет соединения с сервером'));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open('POST', path, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('Content-Type', 'application/json');
    const csrfToken = readCookie('nexter_csrf');
    if (csrfToken) xhr.setRequestHeader('x-csrf-token', csrfToken);

    const parseError = (status: number, text: string): ApiError => {
      let payload: unknown;
      if (text.length > 0) {
        try {
          payload = JSON.parse(text);
        } catch {
          payload = undefined;
        }
      }
      const parsed = errorEnvelopeSchema.safeParse(payload);
      if (parsed.success) {
        if (status === 401 && parsed.data.error.code === 'AUTH_REQUIRED') {
          notifyUnauthorized();
        }
        return new ApiError(
          parsed.data.error.code,
          parsed.data.error.message,
          parsed.data.error.requestId,
          parsed.data.error.details,
        );
      }
      if (status === 401) notifyUnauthorized();
      return new ApiError('HTTP_ERROR', `Ошибка запроса (${status})`);
    };

    if (xhr.upload) {
      xhr.upload.onprogress = (event) => {
        if (!options.onProgress) return;
        const total = event.lengthComputable && event.total > 0 ? event.total : 0;
        options.onProgress(event.loaded, total);
      };
    }

    xhr.onload = () => {
      const text = xhr.responseText ?? '';
      if (xhr.status >= 200 && xhr.status < 300) {
        let payload: unknown;
        if (text.length > 0) {
          try {
            payload = JSON.parse(text);
          } catch {
            reject(new ApiError('INVALID_RESPONSE', 'Сервер вернул некорректный ответ'));
            return;
          }
        }
        try {
          resolve(options.schema ? options.schema.parse(payload) : (payload as T));
        } catch (error) {
          reject(error);
        }
        return;
      }
      reject(parseError(xhr.status, text));
    };
    xhr.onerror = () => reject(new ApiError('NETWORK_ERROR', 'Нет соединения с сервером'));
    xhr.onabort = () => reject(new ApiError('ABORTED', 'Загрузка отменена'));
    xhr.ontimeout = () => reject(new ApiError('NETWORK_ERROR', 'Нет соединения с сервером'));

    if (options.signal) {
      if (options.signal.aborted) {
        reject(new ApiError('ABORTED', 'Загрузка отменена'));
        return;
      }
      options.signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }

    try {
      xhr.send(JSON.stringify(body));
    } catch {
      reject(new ApiError('NETWORK_ERROR', 'Нет соединения с сервером'));
    }
  });
}

export function queryString(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }

  const query = search.toString();
  return query ? `?${query}` : '';
}
