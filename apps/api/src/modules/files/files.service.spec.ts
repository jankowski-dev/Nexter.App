import { describe, expect, it } from 'vitest';
import { FILE_MAX_BYTES } from '@nexter/contracts';
import { decodeFileDataUrl } from './files.service';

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
