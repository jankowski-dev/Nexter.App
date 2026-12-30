export const FILE_INLINE_CSP = "default-src 'none'; sandbox";

const INLINE_ALLOWLIST: Readonly<Record<string, readonly string[]>> = {
  'application/pdf': ['pdf'],
  'image/png': ['png'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/webp': ['webp'],
  'image/gif': ['gif'],
  'image/avif': ['avif'],
  'image/bmp': ['bmp'],
  'audio/mpeg': ['mp3'],
  'audio/mp4': ['m4a'],
  'audio/ogg': ['ogg', 'oga'],
  'audio/wav': ['wav'],
  'audio/webm': ['weba'],
  'audio/aac': ['aac'],
  'audio/flac': ['flac'],
  'video/mp4': ['mp4'],
  'video/webm': ['webm'],
  'video/ogg': ['ogv', 'ogg'],
  'text/plain': ['txt', 'md', 'log'],
  'application/json': ['json'],
  'text/csv': ['csv'],
};

export interface HeaderSink {
  header(name: string, value: string): unknown;
}

function normalizeMime(mimeType: string): string {
  return mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
}

function extensionOf(name: string): string {
  const index = name.lastIndexOf('.');
  return index > 0 ? name.slice(index + 1).toLowerCase() : '';
}

/**
 * Returns the canonical MIME type when BOTH stored MIME and extension are on
 * the inline allowlist and belong to the same family; otherwise `null` (415).
 */
export function resolveInlineContent(name: string, mimeType: string): { mimeType: string } | null {
  const mime = normalizeMime(mimeType);
  const allowedExtensions = INLINE_ALLOWLIST[mime];
  if (!allowedExtensions) return null;

  const extension = extensionOf(name);
  if (!allowedExtensions.includes(extension)) return null;

  return { mimeType: mime };
}

function asciiFallbackName(name: string): string {
  return name.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_') || 'file';
}

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function contentDisposition(disposition: 'inline' | 'attachment', name: string): string {
  const fallback = asciiFallbackName(name);
  return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encodeRfc5987(name)}`;
}

/**
 * Writes content headers. `inlineMime` switches to the hardened inline mode;
 * `null` keeps the legacy attachment behaviour (octet-stream).
 */
export function applyContentHeaders(
  reply: HeaderSink,
  options: { name: string; inlineMime: string | null },
): void {
  if (!options.inlineMime) {
    reply.header('Content-Type', 'application/octet-stream');
    reply.header('Content-Disposition', contentDisposition('attachment', options.name));
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Cache-Control', 'private, no-store');
    return;
  }

  reply.header('Content-Type', options.inlineMime);
  reply.header('Content-Disposition', contentDisposition('inline', options.name));
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('Cache-Control', 'private, no-store');
  reply.header('Content-Security-Policy', FILE_INLINE_CSP);
  reply.header('Cross-Origin-Resource-Policy', 'same-origin');
}
