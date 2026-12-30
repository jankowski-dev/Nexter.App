import { describe, expect, it } from 'vitest';
import { applyContentHeaders, resolveInlineContent, type HeaderSink } from './files-inline';

function sink(): { headers: Map<string, string>; reply: HeaderSink } {
  const headers = new Map<string, string>();
  return {
    headers,
    reply: {
      header(name, value) {
        headers.set(name.toLowerCase(), value);
        return this;
      },
    },
  };
}

describe('inline content allowlist', () => {
  it.each([
    ['doc.pdf', 'application/pdf', 'application/pdf'],
    ['photo.png', 'image/png', 'image/png'],
    ['photo.JPG', 'image/jpeg', 'image/jpeg'],
    ['photo.jpeg', 'image/jpeg', 'image/jpeg'],
    ['photo.webp', 'image/webp', 'image/webp'],
    ['anim.gif', 'image/gif', 'image/gif'],
    ['photo.avif', 'image/avif', 'image/avif'],
    ['bitmap.bmp', 'image/bmp', 'image/bmp'],
    ['voice.mp3', 'audio/mpeg', 'audio/mpeg'],
    ['voice.m4a', 'audio/mp4', 'audio/mp4'],
    ['voice.ogg', 'audio/ogg', 'audio/ogg'],
    ['voice.oga', 'audio/ogg', 'audio/ogg'],
    ['voice.wav', 'audio/wav', 'audio/wav'],
    ['voice.weba', 'audio/webm', 'audio/webm'],
    ['voice.aac', 'audio/aac', 'audio/aac'],
    ['voice.flac', 'audio/flac', 'audio/flac'],
    ['clip.mp4', 'video/mp4', 'video/mp4'],
    ['clip.webm', 'video/webm', 'video/webm'],
    ['clip.ogv', 'video/ogg', 'video/ogg'],
    ['clip.ogg', 'video/ogg', 'video/ogg'],
    ['notes.txt', 'text/plain', 'text/plain'],
    ['notes.md', 'text/plain', 'text/plain'],
    ['app.log', 'text/plain', 'text/plain'],
    ['data.json', 'application/json', 'application/json'],
    ['table.csv', 'text/csv', 'text/csv'],
  ])('allows %s (%s) as %s', (name, mime, expected) => {
    expect(resolveInlineContent(name, mime)).toEqual({ mimeType: expected });
  });

  it.each([
    ['page.html', 'text/html'],
    ['image.svg', 'image/svg+xml'],
    ['doc.xml', 'application/xml'],
    ['doc.xml', 'text/xml'],
    ['app.js', 'application/javascript'],
    ['app.js', 'text/javascript'],
    ['style.css', 'text/css'],
    ['page.xhtml', 'application/xhtml+xml'],
    ['file.exe', 'application/octet-stream'],
    ['doc.pdf', 'text/plain'],
    ['doc.txt', 'application/pdf'],
    ['doc.pdf', 'text/html'],
    ['photo.png', 'image/jpeg'],
    ['voice.mp3', 'audio/ogg'],
  ])('rejects %s (%s)', (name, mime) => {
    expect(resolveInlineContent(name, mime)).toBeNull();
  });

  it('writes safe inline headers with canonical MIME and RFC 5987 filename', () => {
    const { headers, reply } = sink();
    applyContentHeaders(reply, { name: 'Отчёт 2026.pdf', inlineMime: 'application/pdf' });

    expect(headers.get('content-type')).toBe('application/pdf');
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('cache-control')).toBe('private, no-store');
    expect(headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
    expect(headers.get('cross-origin-resource-policy')).toBe('same-origin');
    const disposition = headers.get('content-disposition') ?? '';
    expect(disposition).toMatch(/^inline; filename="[\x20-\x7E]*"; filename\*=UTF-8''/);
    expect(disposition).toContain(encodeURIComponent('Отчёт 2026.pdf'));
    expect(disposition).not.toMatch(/[\r\n]/);

    const special = sink();
    applyContentHeaders(special.reply, { name: "a (1)'b.pdf", inlineMime: 'application/pdf' });
    expect(special.headers.get('content-disposition')).toContain(
      "filename*=UTF-8''a%20%281%29%27b.pdf",
    );
  });

  it('keeps the legacy attachment headers unchanged when inline is not requested', () => {
    const { headers, reply } = sink();
    applyContentHeaders(reply, { name: 'hello.txt', inlineMime: null });

    expect(headers.get('content-type')).toBe('application/octet-stream');
    expect(headers.get('content-disposition')).toBe(
      `attachment; filename="hello.txt"; filename*=UTF-8''hello.txt`,
    );
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('cache-control')).toBe('private, no-store');
    expect(headers.has('content-security-policy')).toBe(false);
    expect(headers.has('cross-origin-resource-policy')).toBe(false);
  });
});
