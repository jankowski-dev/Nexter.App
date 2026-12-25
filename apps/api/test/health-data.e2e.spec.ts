import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import cookie from '@fastify/cookie';
import { sql } from 'drizzle-orm';
import { generateSync } from 'otplib';
import request from 'supertest';
import { createDb, type Database } from '@nexter/db';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AllExceptionsFilter } from '../src/shared/errors/all-exceptions.filter';
import { assertDisposableTestDatabase } from './helpers/test-database';

/**
 * DB-gated Health section e2e (HEALTH_ENABLED=true). `env` is parsed at module
 * load, so the flag is set before importing AppModule dynamically.
 */
const canRun = Boolean(
  process.env.NEXTER_TEST_DB === '1' &&
  process.env.DATABASE_URL &&
  process.env.SETUP_TOKEN &&
  process.env.AUTH_ENCRYPTION_KEY,
);

if (canRun) {
  assertDisposableTestDatabase(process.env.DATABASE_URL);
}

const previousHealthFlag = process.env.HEALTH_ENABLED;
process.env.HEALTH_ENABLED = 'true';

const password = 'correct horse battery staple';
const OWNER_TZ = 'Europe/Minsk';

function isoInMinsk(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: OWNER_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function addDaysIso(iso: string, delta: number): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function nextNonRestFutureDate(): string {
  const today = isoInMinsk(new Date());
  let next = addDaysIso(today, 1);
  if (new Date(`${next}T00:00:00.000Z`).getUTCDay() === 0) {
    next = addDaysIso(next, 1);
  }
  return next;
}

function csrfFrom(response: request.Response): string {
  const setCookie = response.headers['set-cookie'];
  const cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const raw = cookies.find((value) => value.startsWith('nexter_csrf='));

  return raw?.split(';')[0]?.split('=')[1] ?? '';
}

type Agent = ReturnType<typeof request.agent>;

describe.runIf(canRun)('Health data API (e2e)', () => {
  let app: NestFastifyApplication;
  let db: Database;
  let pool: ReturnType<typeof createDb>['pool'];

  async function setupOwner(agent: Agent): Promise<string> {
    const setup = await agent
      .post('/api/v1/auth/setup')
      .send({
        setupToken: process.env.SETUP_TOKEN,
        email: `health-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        password,
      })
      .expect(201);
    const setupCsrf = csrfFrom(setup);

    const totpSetup = await agent
      .post('/api/v1/auth/2fa/setup')
      .set('x-csrf-token', setupCsrf)
      .expect(200);
    const secret = totpSetup.body.secret as string;
    const enabled = await agent
      .post('/api/v1/auth/2fa/enable')
      .set('x-csrf-token', setupCsrf)
      .send({ code: generateSync({ secret }) })
      .expect(200);

    return csrfFrom(enabled);
  }

  async function auditActions(entityId?: string): Promise<string[]> {
    const result = entityId
      ? await db.execute(
          sql`select action from audit_log where entity_id = ${entityId} order by id`,
        )
      : await db.execute(
          sql`select action from audit_log where action like 'health.%' order by id`,
        );
    return (result.rows as Array<{ action: string }>).map((row) => row.action);
  }

  beforeAll(async () => {
    const { AppModule } = await import('../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.register(cookie as any);
    app.setGlobalPrefix('api/v1', { exclude: ['health', 'ready'] });
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();

    const created = createDb(process.env.DATABASE_URL ?? '');
    db = created.db;
    pool = created.pool;
  }, 30_000);

  beforeEach(async () => {
    await db.execute(sql`truncate table users restart identity cascade`);
  });

  afterAll(async () => {
    try {
      await app.close();
      await pool.end();
    } finally {
      if (previousHealthFlag === undefined) {
        delete process.env.HEALTH_ENABLED;
      } else {
        process.env.HEALTH_ENABLED = previousHealthFlag;
      }
    }
  });

  it('requires auth for status/data and exposes static catalog', async () => {
    const anonymous = request(app.getHttpServer());
    await anonymous.get('/api/v1/health/status').expect(401);
    await anonymous.get('/api/v1/health/catalog').expect(401);

    const agent = request.agent(app.getHttpServer());
    await setupOwner(agent);

    const status = await agent.get('/api/v1/health/status').expect(200);
    expect(status.body).toEqual({ enabled: true, version: 'health-v1' });
    expect(status.headers['cache-control']).toBe('no-store');

    const catalog = await agent.get('/api/v1/health/catalog').expect(200);
    expect(catalog.body.mealSlots).toHaveLength(4);
    expect(catalog.body.recipes).toHaveLength(50);
    expect(catalog.body.workoutPresets).toHaveLength(14);
    expect(catalog.body.weeklyPattern).toContainEqual({ weekday: 0, focus: 'rest' });
    expect(catalog.body.habitIcons).toHaveLength(9);
    expect(catalog.body.habitColors).toHaveLength(6);
    expect(catalog.body.weekdayKeys).toEqual(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
  });

  it('gets defaults and patches Health profile targets with strict audit', async () => {
    const agent = request.agent(app.getHttpServer());
    const csrf = await setupOwner(agent);

    const initial = await agent.get('/api/v1/health/profile').expect(200);
    expect(initial.body).toMatchObject({
      kcal: 2300,
      proteinG: 160,
      fatG: 75,
      carbsG: 240,
      sleepHours: 7.5,
      weightGoalKg: 82,
      startWeightKg: null,
      waterMl: 2000,
    });

    await agent.patch('/api/v1/health/profile').set('x-csrf-token', csrf).send({}).expect(400);

    const updated = await agent
      .patch('/api/v1/health/profile')
      .set('x-csrf-token', csrf)
      .send({ kcal: 2100, startWeightKg: 88.4, sleepHours: 8 })
      .expect(200);
    expect(updated.body).toMatchObject({ kcal: 2100, startWeightKg: 88.4, sleepHours: 8 });

    const clear = await agent
      .patch('/api/v1/health/profile')
      .set('x-csrf-token', csrf)
      .send({ startWeightKg: null })
      .expect(200);
    expect(clear.body.startWeightKg).toBeNull();

    const actions = await auditActions();
    expect(actions).toContain('health.profile_created');
    expect(actions.filter((action) => action === 'health.profile_updated')).toHaveLength(2);
  });

  it('reuses existing habits with defaults and supports schedule, logs and soft archive', async () => {
    const agent = request.agent(app.getHttpServer());
    const csrf = await setupOwner(agent);

    const legacy = await agent
      .post('/api/v1/habits')
      .set('x-csrf-token', csrf)
      .send({ name: 'Старая привычка', startedOn: '2026-01-05' })
      .expect(201);
    expect(legacy.body).toMatchObject({ name: 'Старая привычка', startedOn: '2026-01-05' });

    const initialList = await agent.get('/api/v1/health/habits').expect(200);
    expect(initialList.body.data).toHaveLength(1);
    expect(initialList.body.data[0]).toMatchObject({
      id: legacy.body.id,
      name: 'Старая привычка',
      icon: 'walk',
      color: 'mint',
      schedule: 'daily',
      startDate: '2026-01-05',
      note: '',
      archivedAt: null,
      logs: [],
    });
    // Legacy endpoint remains untouched and readable.
    await agent.get('/api/v1/habits').expect(200);

    const created = await agent
      .post('/api/v1/health/habits')
      .set('x-csrf-token', csrf)
      .send({
        name: 'Спорт по дням',
        icon: 'run',
        color: 'cobalt',
        schedule: ['mon', 'wed'],
        startDate: '2026-01-05',
        note: '  утро  ',
      })
      .expect(201);
    expect(created.body).toMatchObject({
      name: 'Спорт по дням',
      icon: 'run',
      color: 'cobalt',
      schedule: ['mon', 'wed'],
      startDate: '2026-01-05',
      note: 'утро',
      logs: [],
    });
    const habitId = created.body.id as string;

    await agent
      .post('/api/v1/health/habits')
      .set('x-csrf-token', csrf)
      .send({ name: 'Спорт по дням', startDate: '2026-01-05' })
      .expect(409);
    await agent
      .post('/api/v1/health/habits')
      .set('x-csrf-token', csrf)
      .send({ name: 'Пустые дни', schedule: [], startDate: '2026-01-05' })
      .expect(400);

    // Mon 2026-01-05 is scheduled; Tue 2026-01-06 is not.
    const logged = await agent
      .put(`/api/v1/health/habits/${habitId}/logs/2026-01-05`)
      .set('x-csrf-token', csrf)
      .send({ done: true })
      .expect(200);
    expect(logged.body.logs).toEqual(['2026-01-05']);
    const idempotent = await agent
      .put(`/api/v1/health/habits/${habitId}/logs/2026-01-05`)
      .set('x-csrf-token', csrf)
      .send({ done: true })
      .expect(200);
    expect(idempotent.body.logs).toEqual(['2026-01-05']);

    const unscheduled = await agent
      .put(`/api/v1/health/habits/${habitId}/logs/2026-01-06`)
      .set('x-csrf-token', csrf)
      .send({ done: true })
      .expect(400);
    expect(unscheduled.body).toMatchObject({ error: { code: 'HEALTH_HABIT_NOT_SCHEDULED' } });

    const future = await agent
      .put(`/api/v1/health/habits/${habitId}/logs/2999-01-01`)
      .set('x-csrf-token', csrf)
      .send({ done: true })
      .expect(400);
    expect(future.body).toMatchObject({ error: { code: 'HEALTH_HABIT_FUTURE_DATE' } });

    const unlogged = await agent
      .put(`/api/v1/health/habits/${habitId}/logs/2026-01-05`)
      .set('x-csrf-token', csrf)
      .send({ done: false })
      .expect(200);
    expect(unlogged.body.logs).toEqual([]);

    const updated = await agent
      .patch(`/api/v1/health/habits/${habitId}`)
      .set('x-csrf-token', csrf)
      .send({ schedule: 'daily', name: 'Спорт каждый день' })
      .expect(200);
    expect(updated.body).toMatchObject({ schedule: 'daily', name: 'Спорт каждый день' });

    const archived = await agent
      .patch(`/api/v1/health/habits/${habitId}`)
      .set('x-csrf-token', csrf)
      .send({ archived: true })
      .expect(200);
    expect(archived.body.archivedAt).toEqual(expect.any(String));
    const active = await agent.get('/api/v1/health/habits').expect(200);
    expect(active.body.data.map((habit: { id: string }) => habit.id)).toEqual([legacy.body.id]);
    const all = await agent.get('/api/v1/health/habits?includeArchived=true').expect(200);
    expect(all.body.data).toHaveLength(2);

    const archivedLog = await agent
      .put(`/api/v1/health/habits/${habitId}/logs/2026-01-07`)
      .set('x-csrf-token', csrf)
      .send({ done: true })
      .expect(400);
    expect(archivedLog.body).toMatchObject({ error: { code: 'HEALTH_HABIT_ARCHIVED' } });

    const restored = await agent
      .patch(`/api/v1/health/habits/${habitId}`)
      .set('x-csrf-token', csrf)
      .send({ archived: false })
      .expect(200);
    expect(restored.body.archivedAt).toBeNull();

    // Archived names are free while the active duplicate conflict is preserved.
    await agent
      .patch(`/api/v1/health/habits/${habitId}`)
      .set('x-csrf-token', csrf)
      .send({ archived: true })
      .expect(200);
    const duplicateWhileArchived = await agent
      .post('/api/v1/health/habits')
      .set('x-csrf-token', csrf)
      .send({ name: 'Спорт каждый день', startDate: '2026-01-05' })
      .expect(201);
    const restoreConflict = await agent
      .patch(`/api/v1/health/habits/${habitId}`)
      .set('x-csrf-token', csrf)
      .send({ archived: false })
      .expect(409);
    expect(restoreConflict.body).toMatchObject({ error: { code: 'CONFLICT' } });
    await agent
      .patch(`/api/v1/health/habits/${duplicateWhileArchived.body.id}`)
      .set('x-csrf-token', csrf)
      .send({ archived: true })
      .expect(200);

    const actions = await auditActions(habitId);
    expect(actions).toEqual(
      expect.arrayContaining([
        'health.habit_created',
        'health.habit_logged',
        'health.habit_unlogged',
        'health.habit_updated',
        'health.habit_archived',
        'health.habit_restored',
      ]),
    );
    expect(await auditActions(legacy.body.id)).toContain('habit.created');
  });

  it('upserts, merges and moves body measurements, rejecting future dates', async () => {
    const agent = request.agent(app.getHttpServer());
    const csrf = await setupOwner(agent);

    const first = await agent
      .put('/api/v1/health/measurements/2026-01-10')
      .set('x-csrf-token', csrf)
      .send({ weightKg: 83.4, sleepHours: 7.1, waistCm: 91, note: 'Утро' })
      .expect(200);
    expect(first.body).toMatchObject({
      date: '2026-01-10',
      weightKg: 83.4,
      sleepHours: 7.1,
      waistCm: 91,
      chestCm: null,
      hipsCm: null,
      armCm: null,
      note: 'Утро',
    });

    const merged = await agent
      .put('/api/v1/health/measurements/2026-01-10')
      .set('x-csrf-token', csrf)
      .send({ weightKg: 83.1 })
      .expect(200);
    expect(merged.body).toMatchObject({
      weightKg: 83.1,
      sleepHours: 7.1,
      waistCm: 91,
      note: 'Утро',
    });

    const cleared = await agent
      .put('/api/v1/health/measurements/2026-01-11')
      .set('x-csrf-token', csrf)
      .send({ weightKg: 82.9, sleepHours: null, waistCm: 90.5 })
      .expect(200);
    expect(cleared.body).toMatchObject({ sleepHours: null, waistCm: 90.5 });

    // Move 2026-01-10 onto existing 2026-01-11; target keeps fields omitted in payload.
    const moved = await agent
      .patch('/api/v1/health/measurements/2026-01-10')
      .set('x-csrf-token', csrf)
      .send({ date: '2026-01-11', weightKg: 83, sleepHours: 7.4 })
      .expect(200);
    expect(moved.body).toMatchObject({
      date: '2026-01-11',
      weightKg: 83,
      sleepHours: 7.4,
      waistCm: 90.5,
    });

    const list = await agent
      .get('/api/v1/health/measurements?from=2026-01-01&to=2026-01-31')
      .expect(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].date).toBe('2026-01-11');

    const future = await agent
      .put('/api/v1/health/measurements/2999-01-01')
      .set('x-csrf-token', csrf)
      .send({ weightKg: 80 })
      .expect(400);
    expect(future.body).toMatchObject({ error: { code: 'HEALTH_MEASUREMENT_FUTURE_DATE' } });

    await agent
      .put('/api/v1/health/measurements/2026-01-12')
      .set('x-csrf-token', csrf)
      .send({ weightKg: 10 })
      .expect(400);
    await agent
      .put('/api/v1/health/measurements/not-a-date')
      .set('x-csrf-token', csrf)
      .send({ weightKg: 80 })
      .expect(400);

    const actions = await auditActions();
    expect(actions).toEqual(
      expect.arrayContaining([
        'health.measurement_created',
        'health.measurement_updated',
        'health.measurement_moved',
      ]),
    );
  });

  it('generates nutrition days deterministically, rerolls and patches slots with audit', async () => {
    const agent = request.agent(app.getHttpServer());
    const csrf = await setupOwner(agent);

    const catalog = await agent.get('/api/v1/health/catalog').expect(200);
    const recipes = catalog.body.recipes as Array<{ id: string; slot: string }>;
    const lunchRecipes = recipes.filter((recipe) => recipe.slot === 'lunch');

    const first = await agent.get('/api/v1/health/nutrition/days/2026-12-20').expect(200);
    expect(first.body.date).toBe('2026-12-20');
    expect(first.body.entries.map((entry: { slot: string }) => entry.slot)).toEqual([
      'breakfast',
      'lunch',
      'dinner',
      'snack',
    ]);
    expect(
      first.body.entries.every(
        (entry: { recipeId: string; status: string }) =>
          entry.status === 'planned' &&
          recipes.find((recipe: { id: string }) => recipe.id === entry.recipeId),
      ),
    ).toBe(true);

    // GET is side-effect-free and deterministic.
    const second = await agent.get('/api/v1/health/nutrition/days/2026-12-20').expect(200);
    expect(second.body).toEqual(first.body);
    const storedAfterGet = await db.execute(
      sql`select count(*)::int as count from health_meal_plan_entries`,
    );
    expect((storedAfterGet.rows[0] as { count: number }).count).toBe(0);

    const rerolled = await agent
      .post('/api/v1/health/nutrition/days/2026-12-20/reroll')
      .set('x-csrf-token', csrf)
      .expect(200);
    for (const slot of ['breakfast', 'lunch', 'dinner', 'snack']) {
      const before = first.body.entries.find((entry: { slot: string }) => entry.slot === slot);
      const after = rerolled.body.entries.find((entry: { slot: string }) => entry.slot === slot);
      expect(after.recipeId, `${slot} changed on day reroll`).not.toBe(before.recipeId);
      expect(after.status).toBe('planned');
    }

    const slotOnly = await agent
      .post('/api/v1/health/nutrition/days/2026-12-20/slots/snack/reroll')
      .set('x-csrf-token', csrf)
      .expect(200);
    expect(
      slotOnly.body.entries.find((e: { slot: string }) => e.slot === 'snack').recipeId,
    ).not.toBe(rerolled.body.entries.find((e: { slot: string }) => e.slot === 'snack').recipeId);
    for (const slot of ['breakfast', 'lunch', 'dinner']) {
      expect(slotOnly.body.entries.find((e: { slot: string }) => e.slot === slot).recipeId).toBe(
        rerolled.body.entries.find((e: { slot: string }) => e.slot === slot).recipeId,
      );
    }

    const mismatch = await agent
      .patch('/api/v1/health/nutrition/days/2026-12-20/slots/breakfast')
      .set('x-csrf-token', csrf)
      .send({ recipeId: lunchRecipes[0]!.id })
      .expect(400);
    expect(mismatch.body).toMatchObject({ error: { code: 'HEALTH_RECIPE_SLOT_MISMATCH' } });

    const replaceLunch = lunchRecipes.find(
      (recipe) =>
        recipe.id !==
        slotOnly.body.entries.find((e: { slot: string }) => e.slot === 'lunch').recipeId,
    )!;
    const done = await agent
      .patch('/api/v1/health/nutrition/days/2026-12-20/slots/lunch')
      .set('x-csrf-token', csrf)
      .send({ recipeId: replaceLunch.id, status: 'done' })
      .expect(200);
    expect(done.body.entries.find((e: { slot: string }) => e.slot === 'lunch')).toMatchObject({
      recipeId: replaceLunch.id,
      status: 'done',
    });

    const skipped = await agent
      .patch('/api/v1/health/nutrition/days/2026-12-20/slots/dinner')
      .set('x-csrf-token', csrf)
      .send({ status: 'skipped' })
      .expect(200);
    expect(skipped.body.entries.find((e: { slot: string }) => e.slot === 'dinner').status).toBe(
      'skipped',
    );

    const badSlot = await agent.get('/api/v1/health/nutrition/days/2026-12-20').expect(200);
    await agent
      .patch('/api/v1/health/nutrition/days/2026-12-20/slots/brunch')
      .set('x-csrf-token', csrf)
      .send({ status: 'done' })
      .expect(400);
    expect(badSlot.body.entries.find((e: { slot: string }) => e.slot === 'lunch').status).toBe(
      'done',
    );

    // Future planning is allowed, but done/skipped status cannot be set ahead of owner today.
    const future = addDaysIso(isoInMinsk(new Date()), 1);
    const futurePlan = await agent.get(`/api/v1/health/nutrition/days/${future}`).expect(200);
    expect(futurePlan.body.entries).toHaveLength(4);
    const futureBreakfast = futurePlan.body.entries.find(
      (entry: { slot: string }) => entry.slot === 'breakfast',
    );
    const futureDone = await agent
      .patch(`/api/v1/health/nutrition/days/${future}/slots/breakfast`)
      .set('x-csrf-token', csrf)
      .send({ status: 'done' })
      .expect(400);
    expect(futureDone.body).toMatchObject({ error: { code: 'HEALTH_MEAL_FUTURE_DATE' } });
    const futureSkipped = await agent
      .patch(`/api/v1/health/nutrition/days/${future}/slots/lunch`)
      .set('x-csrf-token', csrf)
      .send({ status: 'skipped' })
      .expect(400);
    expect(futureSkipped.body).toMatchObject({ error: { code: 'HEALTH_MEAL_FUTURE_DATE' } });
    const futurePlanned = await agent
      .patch(`/api/v1/health/nutrition/days/${future}/slots/breakfast`)
      .set('x-csrf-token', csrf)
      .send({ recipeId: futureBreakfast.recipeId, status: 'planned' })
      .expect(200);
    expect(
      futurePlanned.body.entries.find((entry: { slot: string }) => entry.slot === 'breakfast'),
    ).toMatchObject({ recipeId: futureBreakfast.recipeId, status: 'planned' });

    const actions = await auditActions();
    expect(actions).toEqual(
      expect.arrayContaining([
        'health.meal_plan_rerolled',
        'health.meal_slot_rerolled',
        'health.meal_slot_updated',
      ]),
    );
  });

  it('resolves workout days, rerolls, locks completed checklists and persists status', async () => {
    const agent = request.agent(app.getHttpServer());
    const csrf = await setupOwner(agent);

    const rest = await agent.get('/api/v1/health/workouts/days/2026-12-20').expect(200);
    expect(rest.body).toEqual({
      date: '2026-12-20',
      presetId: null,
      isRest: true,
      isLight: false,
      status: 'planned',
      itemsDone: {},
    });

    const monday = await agent.get('/api/v1/health/workouts/days/2026-12-21').expect(200);
    expect(monday.body.isRest).toBe(false);
    expect(monday.body.presetId).toEqual(expect.any(String));
    const mondayPreset = (
      await agent.get('/api/v1/health/catalog').expect(200)
    ).body.workoutPresets.find((preset: { id: string }) => preset.id === monday.body.presetId);
    expect(mondayPreset.focus).toBe('fullbody');

    const storedAfterGet = await db.execute(
      sql`select count(*)::int as count from health_workout_days`,
    );
    expect((storedAfterGet.rows[0] as { count: number }).count).toBe(0);

    const week = await agent
      .get('/api/v1/health/workouts/days?from=2026-12-14&to=2026-12-20')
      .expect(200);
    expect(week.body.data).toHaveLength(7);
    expect(week.body.data[6]).toMatchObject({ date: '2026-12-20', isRest: true });

    const rerolled = await agent
      .post('/api/v1/health/workouts/days/2026-12-21/reroll')
      .set('x-csrf-token', csrf)
      .expect(200);
    expect(rerolled.body.presetId).not.toBe(monday.body.presetId);
    expect(rerolled.body.status).toBe('planned');

    const unknownPreset = await agent
      .put('/api/v1/health/workouts/days/2026-12-21/preset')
      .set('x-csrf-token', csrf)
      .send({ presetId: 'workout-unknown' })
      .expect(400);
    expect(unknownPreset.body).toMatchObject({
      error: { code: 'HEALTH_WORKOUT_PRESET_NOT_FOUND' },
    });

    const light = await agent
      .put('/api/v1/health/workouts/days/2026-12-20/preset')
      .set('x-csrf-token', csrf)
      .send({ presetId: 'workout-13', light: true })
      .expect(200);
    expect(light.body).toMatchObject({ date: '2026-12-20', presetId: 'workout-13', isLight: true });

    const chosen = await agent
      .put('/api/v1/health/workouts/days/2026-12-21/preset')
      .set('x-csrf-token', csrf)
      .send({ presetId: 'workout-03' })
      .expect(200);
    expect(chosen.body).toMatchObject({
      date: '2026-12-21',
      presetId: 'workout-03',
      status: 'planned',
      itemsDone: {},
    });

    const workout03 = (
      await agent.get('/api/v1/health/catalog').expect(200)
    ).body.workoutPresets.find((preset: { id: string }) => preset.id === 'workout-03');
    const itemId = workout03.items[0].id as string;
    const badItem = await agent
      .patch('/api/v1/health/workouts/days/2026-12-21/items/nope')
      .set('x-csrf-token', csrf)
      .send({ done: true })
      .expect(400);
    expect(badItem.body).toMatchObject({ error: { code: 'HEALTH_WORKOUT_ITEM_NOT_FOUND' } });

    const toggled = await agent
      .patch(`/api/v1/health/workouts/days/2026-12-21/items/${itemId}`)
      .set('x-csrf-token', csrf)
      .send({ done: true })
      .expect(200);
    expect(toggled.body.itemsDone).toEqual({ [itemId]: true });

    const done = await agent
      .patch('/api/v1/health/workouts/days/2026-12-21/status')
      .set('x-csrf-token', csrf)
      .send({ status: 'done' })
      .expect(200);
    expect(done.body.status).toBe('done');
    expect(done.body.presetId).toBe('workout-03');
    expect(done.body.itemsDone).toEqual(
      Object.fromEntries(workout03.items.map((item: { id: string }) => [item.id, true])),
    );

    // Completed checklist is locked until returned to plan.
    const locked = await agent
      .patch(`/api/v1/health/workouts/days/2026-12-21/items/${itemId}`)
      .set('x-csrf-token', csrf)
      .send({ done: false })
      .expect(409);
    expect(locked.body).toMatchObject({ error: { code: 'HEALTH_WORKOUT_LOCKED' } });

    const planned = await agent
      .patch('/api/v1/health/workouts/days/2026-12-21/status')
      .set('x-csrf-token', csrf)
      .send({ status: 'planned' })
      .expect(200);
    expect(planned.body).toMatchObject({ status: 'planned', itemsDone: {} });

    const restPlanned = await agent
      .patch('/api/v1/health/workouts/days/2026-12-13/status')
      .set('x-csrf-token', csrf)
      .send({ status: 'planned' })
      .expect(200);
    expect(restPlanned.body).toMatchObject({
      date: '2026-12-13',
      presetId: null,
      isRest: true,
      status: 'planned',
    });
    const restDone = await agent
      .patch('/api/v1/health/workouts/days/2026-12-13/status')
      .set('x-csrf-token', csrf)
      .send({ status: 'done' })
      .expect(400);
    expect(restDone.body).toMatchObject({ error: { code: 'HEALTH_WORKOUT_REST_DAY' } });

    const weekAfter = await agent
      .get('/api/v1/health/workouts/days?from=2026-12-21&to=2026-12-21')
      .expect(200);
    expect(weekAfter.body.data[0]).toMatchObject({ presetId: 'workout-03', status: 'planned' });

    // Future planning/planned is allowed; completing or skipping a future day is not.
    const future = nextNonRestFutureDate();
    const futureBefore = await agent.get(`/api/v1/health/workouts/days/${future}`).expect(200);
    expect(futureBefore.body.isRest).toBe(false);
    const futurePlanned = await agent
      .patch(`/api/v1/health/workouts/days/${future}/status`)
      .set('x-csrf-token', csrf)
      .send({ status: 'planned' })
      .expect(200);
    expect(futurePlanned.body.status).toBe('planned');
    const futureDone = await agent
      .patch(`/api/v1/health/workouts/days/${future}/status`)
      .set('x-csrf-token', csrf)
      .send({ status: 'done' })
      .expect(400);
    expect(futureDone.body).toMatchObject({ error: { code: 'HEALTH_WORKOUT_FUTURE_DATE' } });
    const futureSkipped = await agent
      .patch(`/api/v1/health/workouts/days/${future}/status`)
      .set('x-csrf-token', csrf)
      .send({ status: 'skipped' })
      .expect(400);
    expect(futureSkipped.body).toMatchObject({ error: { code: 'HEALTH_WORKOUT_FUTURE_DATE' } });
    const futureAfter = await agent.get(`/api/v1/health/workouts/days/${future}`).expect(200);
    expect(futureAfter.body).toMatchObject({
      presetId: futureBefore.body.presetId,
      status: 'planned',
      itemsDone: {},
    });

    const actions = await auditActions();
    expect(actions).toEqual(
      expect.arrayContaining([
        'health.workout_rerolled',
        'health.workout_preset_set',
        'health.workout_item_toggled',
        'health.workout_completed',
        'health.workout_status_updated',
      ]),
    );
  });

  it('computes real-data statistics over the owner period', async () => {
    const agent = request.agent(app.getHttpServer());
    const csrf = await setupOwner(agent);

    const today = isoInMinsk(new Date());
    const daysAgo2 = addDaysIso(today, -2);
    const todayWeekday = new Date(`${today}T00:00:00.000Z`).getUTCDay();
    // Pick the most recent non-Sunday date in the last 7 days for a workout.
    const workoutDate = todayWeekday !== 0 ? today : addDaysIso(today, -1);

    const catalog = await agent.get('/api/v1/health/catalog').expect(200);
    const breakfast = catalog.body.recipes.find(
      (recipe: { slot: string }) => recipe.slot === 'breakfast',
    );

    await agent
      .put(`/api/v1/health/measurements/${daysAgo2}`)
      .set('x-csrf-token', csrf)
      .send({ weightKg: 83, sleepHours: 7.1, waistCm: 91 })
      .expect(200);
    await agent
      .put(`/api/v1/health/measurements/${today}`)
      .set('x-csrf-token', csrf)
      .send({ weightKg: 82.6, sleepHours: 7.4, waistCm: 90 })
      .expect(200);

    const habit = await agent
      .post('/api/v1/health/habits')
      .set('x-csrf-token', csrf)
      .send({ name: 'Статистика', schedule: 'daily', startDate: today })
      .expect(201);
    await agent
      .put(`/api/v1/health/habits/${habit.body.id}/logs/${today}`)
      .set('x-csrf-token', csrf)
      .send({ done: true })
      .expect(200);

    const mealDay = await agent.get(`/api/v1/health/nutrition/days/${today}`).expect(200);
    await agent
      .patch(`/api/v1/health/nutrition/days/${today}/slots/breakfast`)
      .set('x-csrf-token', csrf)
      .send({ recipeId: breakfast.id, status: 'done' })
      .expect(200);

    const workoutDay = await agent.get(`/api/v1/health/workouts/days/${workoutDate}`).expect(200);
    const workoutPreset = catalog.body.workoutPresets.find(
      (preset: { id: string }) => preset.id === workoutDay.body.presetId,
    );
    await agent
      .patch(`/api/v1/health/workouts/days/${workoutDate}/status`)
      .set('x-csrf-token', csrf)
      .send({ status: 'done' })
      .expect(200);

    const stats = await agent.get('/api/v1/health/statistics?period=7d').expect(200);
    expect(stats.body.period).toBe('7d');
    expect(stats.body.range.end).toBe(today);
    expect(stats.body.weight).toMatchObject({
      current: 82.6,
      start: 83,
      delta: -0.4,
      goal: 82,
      toGoal: 0.6,
    });
    expect(stats.body.weight.series).toHaveLength(2);
    expect(stats.body.sleep.avg).toBeCloseTo(7.25, 2);
    expect(
      stats.body.circumferences.find((c: { key: string }) => c.key === 'waistCm'),
    ).toMatchObject({
      current: 90,
      delta: -1,
    });
    expect(stats.body.workouts).toMatchObject({
      done: 1,
      minutes: workoutPreset.durationMin,
      kcal: workoutPreset.kcal,
    });
    expect(stats.body.workouts.planned).toBeGreaterThanOrEqual(1);
    expect(stats.body.habits).toMatchObject({ adherence: 100, bestStreak: 1, count: 1 });
    expect(stats.body.nutrition).toMatchObject({
      avgKcal: breakfast.kcal,
      avgProtein: breakfast.proteinG,
      targetKcal: 2300,
      targetProtein: 160,
      planDays: 1,
      consumedDays: 1,
    });
    expect(mealDay.body.entries).toHaveLength(4);

    const all = await agent.get('/api/v1/health/statistics?period=all').expect(200);
    expect(all.body.range.start).toBe(daysAgo2);
    expect(all.body.range.end).toBe(today);

    const defaulted = await agent.get('/api/v1/health/statistics').expect(200);
    expect(defaulted.body.period).toBe('30d');
    await agent.get('/api/v1/health/statistics?period=century').expect(400);
  });

  it('keeps nexter_app grants minimal for Health tables', async () => {
    const role = await db.execute(sql`select 1 from pg_roles where rolname = 'nexter_app'`);
    expect(role.rows.length).toBe(1);

    const grants = await db.execute(sql`
      select table_name, privilege_type
      from information_schema.role_table_grants
      where grantee = 'nexter_app'
        and table_name in ('habits', 'health_profiles', 'health_measurements',
          'health_habit_logs', 'health_meal_plan_entries', 'health_workout_days')
    `);
    const byTable = new Map<string, Set<string>>();
    for (const row of grants.rows as Array<{ table_name: string; privilege_type: string }>) {
      const set = byTable.get(row.table_name) ?? new Set<string>();
      set.add(row.privilege_type);
      byTable.set(row.table_name, set);
    }

    expect(byTable.get('habits')?.has('DELETE')).toBe(false);
    expect(byTable.get('health_profiles')?.has('DELETE')).toBe(false);
    expect(byTable.get('health_meal_plan_entries')?.has('DELETE')).toBe(false);
    expect(byTable.get('health_workout_days')?.has('DELETE')).toBe(false);
    expect(byTable.get('health_habit_logs')?.has('UPDATE')).toBe(false);
    expect(byTable.get('health_measurements')?.has('DELETE')).toBe(true);
    expect(byTable.get('health_habit_logs')?.has('DELETE')).toBe(true);
  });
});
