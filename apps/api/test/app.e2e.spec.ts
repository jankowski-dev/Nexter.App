import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/shared/errors/all-exceptions.filter';

describe('App (e2e)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix('api/v1', { exclude: ['health', 'ready'] });
    app.useGlobalFilters(new AllExceptionsFilter());

    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns liveness', async () => {
    const response = await request(app.getHttpServer()).get('/health').expect(200);

    expect(response.body).toMatchObject({
      status: 'ok',
      version: '0.1.0',
    });
  });

  it('keeps JSON liveness for non-HTML Accept clients', async () => {
    const response = await request(app.getHttpServer())
      .get('/health')
      .set('Accept', '*/*')
      .expect(200);

    expect(response.body).toMatchObject({
      status: 'ok',
      version: '0.1.0',
    });
    expect(response.headers.location).toBeUndefined();
  });

  it('redirects browser navigation of /health to the Health section route', async () => {
    const response = await request(app.getHttpServer())
      .get('/health')
      .set('Accept', 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8')
      .expect(302);

    expect(response.headers.location).toBe('/health/nutrition');
  });

  it('returns a structured 404 envelope for unknown API routes', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/unknown').expect(404);

    expect(response.body).toMatchObject({
      error: {
        code: 'NOT_FOUND',
        message: 'Not found',
      },
    });
    expect(response.body.error.requestId).toBeTruthy();
  });

  it.runIf(Boolean(process.env.DATABASE_URL))('returns readiness with a database', async () => {
    const response = await request(app.getHttpServer()).get('/ready').expect(200);

    expect(response.body).toMatchObject({
      status: 'ready',
      database: 'ok',
    });
  });
});
