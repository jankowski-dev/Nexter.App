import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';

/**
 * Serve the unhashed pre-paint theme script without long-lived immutable
 * caching, matching `/ui-config.js` and taking precedence over static assets.
 */
export function registerThemeScriptRoute(fastify: FastifyInstance, webDistPath: string): void {
  fastify.get('/theme.js', async (_request, reply) => {
    try {
      const content = await readFile(join(webDistPath, 'theme.js'));
      return reply
        .header('Cache-Control', 'no-store')
        .type('application/javascript; charset=utf-8')
        .send(content);
    } catch {
      return reply.code(404).header('Cache-Control', 'no-store').send();
    }
  });
}
