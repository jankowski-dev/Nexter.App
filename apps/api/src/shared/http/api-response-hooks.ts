import type { FastifyInstance } from 'fastify';
import { apiCacheControl } from './cache-control';

/**
 * Registers the default API response headers. Routes that set their own
 * Cache-Control (e.g. files content `private, no-store`) keep it: the global
 * default must not overwrite a stricter or explicit handler value.
 */
export function registerApiResponseHooks(fastify: FastifyInstance): void {
  fastify.addHook('onSend', (request, reply, payload, done) => {
    void reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    const cacheControl = apiCacheControl(request.url);
    if (cacheControl && reply.getHeader('cache-control') === undefined) {
      void reply.header('Cache-Control', cacheControl);
    }

    done(null, payload);
  });
}
