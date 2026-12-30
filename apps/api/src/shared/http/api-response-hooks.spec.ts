import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { registerApiResponseHooks } from './api-response-hooks';

function buildApp() {
  const app = Fastify();
  registerApiResponseHooks(app);
  app.get('/api/v1/default', async () => ({ ok: true }));
  app.get('/api/v1/custom-cache', async (_request, reply) => {
    reply.header('Cache-Control', 'private, no-store');
    return { ok: true };
  });
  app.get('/api/v1/watchlist/icon', async (_request, reply) => {
    reply.header('cache-control', 'public, max-age=86400, immutable');
    return { ok: true };
  });
  app.get('/health', async () => ({ ok: true }));
  return app;
}

describe('registerApiResponseHooks', () => {
  it('defaults API responses to no-store and sets Permissions-Policy', async () => {
    const app = buildApp();
    try {
      const response = await app.inject({ method: 'GET', url: '/api/v1/default' });
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.headers['permissions-policy']).toBe(
        'camera=(), microphone=(), geolocation=()',
      );
    } finally {
      await app.close();
    }
  });

  it('does not overwrite an explicit handler Cache-Control header', async () => {
    const app = buildApp();
    try {
      const response = await app.inject({ method: 'GET', url: '/api/v1/custom-cache' });
      expect(response.headers['cache-control']).toBe('private, no-store');
    } finally {
      await app.close();
    }
  });

  it('leaves the token icon proxy public header and non-API routes untouched', async () => {
    const app = buildApp();
    try {
      const icon = await app.inject({ method: 'GET', url: '/api/v1/watchlist/icon' });
      expect(icon.headers['cache-control']).toBe('public, max-age=86400, immutable');

      const health = await app.inject({ method: 'GET', url: '/health' });
      expect(health.headers['cache-control']).toBeUndefined();
    } finally {
      await app.close();
    }
  });
});
