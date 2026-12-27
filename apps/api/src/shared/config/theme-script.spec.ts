import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerThemeScriptRoute } from './theme-script';

describe('theme.js route', () => {
  let root: string;
  let app: ReturnType<typeof Fastify>;

  beforeAll(async () => {
    root = mkdtempSync(join(tmpdir(), 'nexter-theme-'));
    writeFileSync(join(root, 'theme.js'), 'window.__THEME__ = true;\n');
    writeFileSync(join(root, 'app.js'), 'console.log("asset");\n');

    app = Fastify();
    // Same order as main.ts: explicit route first, then static SPA hosting.
    registerThemeScriptRoute(app, root);
    await app.register(fastifyStatic as never, {
      root,
      prefix: '/',
      cacheControl: true,
      maxAge: '1y',
      immutable: true,
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    rmSync(root, { recursive: true, force: true });
  });

  it('serves theme.js with no-store cache headers and ignores immutable static cache', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/theme.js',
      headers: { accept: '*/*' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('application/javascript');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toContain('__THEME__');
  });

  it('keeps other static assets immutable', async () => {
    const response = await app.inject({ method: 'GET', url: '/app.js' });

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toContain('immutable');
    expect(response.headers['cache-control']).not.toBe('no-store');
  });

  it('returns 404 when theme.js is absent', async () => {
    const emptyRoot = mkdtempSync(join(tmpdir(), 'nexter-theme-empty-'));
    const emptyApp = Fastify();
    try {
      registerThemeScriptRoute(emptyApp, emptyRoot);
      await emptyApp.ready();
      const response = await emptyApp.inject({ method: 'GET', url: '/theme.js' });
      expect(response.statusCode).toBe(404);
    } finally {
      await emptyApp.close();
      rmSync(emptyRoot, { recursive: true, force: true });
    }
  });
});
