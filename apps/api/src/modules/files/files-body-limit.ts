import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { FILE_MAX_BYTES, FILE_MAX_REQUEST_BYTES } from '@nexter/contracts';

export const FILES_ROUTE = '/api/v1/files';

/**
 * File uploads carry a base64 data URL inside JSON. Raise the body limit only
 * for the Files create route; decoded size is checked again in the service.
 */
export function registerFilesBodyLimit(fastify: FastifyInstance): void {
  fastify.addHook('onRoute', (routeOptions) => {
    if (routeOptions.method !== 'POST') return;
    if (routeOptions.url.replace(/\/+$/, '') !== FILES_ROUTE) return;

    routeOptions.bodyLimit = FILE_MAX_REQUEST_BYTES;

    const onRequest = async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
      const rawLength = request.headers['content-length'];
      if (typeof rawLength !== 'string') return;

      const contentLength = Number(rawLength);
      if (!Number.isFinite(contentLength) || contentLength <= 0) return;
      if (contentLength <= FILE_MAX_REQUEST_BYTES) return;

      await reply.code(413).send({
        error: {
          code: 'FILE_TOO_LARGE',
          message: `Файл больше ${FILE_MAX_BYTES / (1024 * 1024)} МБ`,
          details: { maxBytes: FILE_MAX_BYTES },
          requestId: request.id,
        },
      });
    };

    const existing = routeOptions.onRequest;
    routeOptions.onRequest = [
      ...(Array.isArray(existing) ? existing : existing ? [existing] : []),
      onRequest,
    ];
  });
}
