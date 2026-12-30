import { PayloadTooLargeException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { FILE_MAX_BYTES } from '@nexter/contracts';
import { assertFilesQuota, decodeFileDataUrl } from './files.service';

describe('decodeFileDataUrl', () => {
  it('decodes a base64 data URL and returns its MIME type', () => {
    const result = decodeFileDataUrl('data:text/plain;base64,aGVsbG8=');

    expect(result.mimeType).toBe('text/plain');
    expect(result.buffer.toString('utf8')).toBe('hello');
  });

  it('rejects a malformed data URL', () => {
    expect(() => decodeFileDataUrl('not-a-data-url')).toThrow('Файл повреждён');
  });

  it('rejects an empty payload', () => {
    expect(() => decodeFileDataUrl('data:text/plain;base64,')).toThrow('Файл пустой');
  });

  it('rejects a payload above the 10 MiB limit', () => {
    const oversize = Buffer.alloc(FILE_MAX_BYTES + 1, 0).toString('base64');
    expect(() => decodeFileDataUrl(`data:application/octet-stream;base64,${oversize}`)).toThrow(
      'больше 10 МБ',
    );
  });
});

describe('assertFilesQuota', () => {
  it('allows uploads that stay within the quota, including the exact boundary', () => {
    expect(() =>
      assertFilesQuota({ usedBytes: 100, fileBytes: 50, quotaBytes: 200 }),
    ).not.toThrow();
    expect(() =>
      assertFilesQuota({ usedBytes: 150, fileBytes: 50, quotaBytes: 200 }),
    ).not.toThrow();
  });

  it('rejects uploads over the quota with 413 details', () => {
    try {
      assertFilesQuota({ usedBytes: 150, fileBytes: 51, quotaBytes: 200 });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(PayloadTooLargeException);
      const exception = error as PayloadTooLargeException;
      expect(exception.getStatus()).toBe(413);
      const response = exception.getResponse() as {
        code: string;
        message: string;
        details: { usedBytes: number; quotaBytes: number; fileBytes: number };
      };
      expect(response.code).toBe('FILES_QUOTA_EXCEEDED');
      expect(response.message).toContain('Недостаточно места');
      expect(response.details).toEqual({ usedBytes: 150, quotaBytes: 200, fileBytes: 51 });
    }
  });
});
