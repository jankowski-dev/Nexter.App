import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError, apiUploadJson } from './core';

interface FakeProgressEvent {
  lengthComputable: boolean;
  loaded: number;
  total: number;
}

class FakeXhr {
  static instances: FakeXhr[] = [];
  upload: { onprogress: ((event: FakeProgressEvent) => void) | null } = { onprogress: null };
  withCredentials = false;
  headers: Record<string, string> = {};
  method = '';
  url = '';
  body: string | undefined;
  status = 0;
  responseText = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  aborted = false;

  open(method: string, url: string): void {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string): void {
    this.headers[name] = value;
  }
  send(body: string): void {
    this.body = body;
    FakeXhr.instances.push(this);
  }
  abort(): void {
    this.aborted = true;
    this.onabort?.();
  }
}

const originalXhr = globalThis.XMLHttpRequest;

afterEach(() => {
  globalThis.XMLHttpRequest = originalXhr;
  FakeXhr.instances = [];
  vi.restoreAllMocks();
});

function installFakeXhr(): void {
  globalThis.XMLHttpRequest = FakeXhr as unknown as typeof XMLHttpRequest;
}

describe('apiUploadJson', () => {
  it('sends a JSON POST with credentials and reports upload progress', async () => {
    installFakeXhr();
    const progress = vi.fn();
    const schema = z.object({ id: z.string() });
    const pending = apiUploadJson(
      '/api/v1/files',
      { name: 'a.txt' },
      { schema, onProgress: progress },
    );

    const xhr = FakeXhr.instances[0];
    expect(xhr).toBeDefined();
    expect(xhr?.method).toBe('POST');
    expect(xhr?.url).toBe('/api/v1/files');
    expect(xhr?.withCredentials).toBe(true);
    expect(xhr?.headers['Content-Type']).toBe('application/json');
    expect(xhr?.headers.Accept).toBe('application/json');
    expect(xhr?.body).toBe(JSON.stringify({ name: 'a.txt' }));

    xhr?.upload.onprogress?.({ lengthComputable: true, loaded: 5, total: 10 });
    expect(progress).toHaveBeenCalledWith(5, 10);

    xhr!.status = 201;
    xhr!.responseText = JSON.stringify({ id: 'f1' });
    xhr!.onload?.();
    await expect(pending).resolves.toEqual({ id: 'f1' });
  });

  it('parses error envelopes into ApiError with details', async () => {
    installFakeXhr();
    const pending = apiUploadJson('/api/v1/files', {});
    const xhr = FakeXhr.instances[0]!;
    xhr.status = 413;
    xhr.responseText = JSON.stringify({
      error: {
        code: 'FILES_QUOTA_EXCEEDED',
        message: 'Недостаточно места',
        requestId: 'req-1',
        details: { usedBytes: 10, quotaBytes: 20, fileBytes: 5 },
      },
    });
    xhr.onload?.();
    await expect(pending).rejects.toMatchObject({
      name: 'ApiError',
      code: 'FILES_QUOTA_EXCEEDED',
      message: 'Недостаточно места',
      requestId: 'req-1',
      details: { usedBytes: 10, quotaBytes: 20, fileBytes: 5 },
    });
  });

  it('maps network failures and aborts', async () => {
    installFakeXhr();
    const network = apiUploadJson('/api/v1/files', {});
    FakeXhr.instances[0]!.onerror?.();
    await expect(network).rejects.toMatchObject({ code: 'NETWORK_ERROR' });

    const aborted = apiUploadJson('/api/v1/files', {});
    FakeXhr.instances[1]!.onabort?.();
    await expect(aborted).rejects.toMatchObject({ code: 'ABORTED' });

    const bad = apiUploadJson('/api/v1/files', {});
    const xhr = FakeXhr.instances[2]!;
    xhr.status = 500;
    xhr.responseText = 'oops';
    xhr.onload?.();
    await expect(bad).rejects.toBeInstanceOf(ApiError);
    await expect(bad).rejects.toMatchObject({ code: 'HTTP_ERROR' });
  });
});
