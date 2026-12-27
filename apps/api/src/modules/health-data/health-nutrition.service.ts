import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, lt } from 'drizzle-orm';
import { healthMealPlanEntries, type Database, type DbExecutor } from '@nexter/db';
import {
  HEALTH_MEAL_SLOTS,
  type HealthMealPlanDay,
  type HealthMealPlanEntry,
  type HealthMealSlot,
  type HealthMealSlotPatchRequest,
  type HealthMealStatus,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';
import { addDays, isIsoDate, resolveOwnerToday } from './health-date';
import { pickRecipe, type MealPlanByDate } from './health-nutrition.logic';
import { HealthCatalogService } from './health-catalog.service';

interface HealthMeta {
  ip?: string;
  userAgent?: string;
}

interface EntryState {
  recipeId: string;
  status: HealthMealStatus;
  daySalt: number;
  slotSalt: number;
}

interface DayState {
  date: string;
  existed: boolean;
  daySalt: number;
  entries: Record<HealthMealSlot, EntryState>;
}

function isMealSlot(value: string): value is HealthMealSlot {
  return (HEALTH_MEAL_SLOTS as readonly string[]).includes(value);
}

function normalizeStatus(value: string): HealthMealStatus {
  return value === 'done' || value === 'skipped' ? value : 'planned';
}

const MEAL_LOCKED_MESSAGE = 'Приём пищи уже отмечен — изменение недоступно';

function assertMealUnlocked(status: HealthMealStatus): void {
  if (status === 'done' || status === 'skipped') {
    throw new ConflictException({
      code: 'HEALTH_MEAL_LOCKED',
      message: MEAL_LOCKED_MESSAGE,
    });
  }
}

function emptyEntries(): Record<HealthMealSlot, EntryState> {
  const entries = {} as Record<HealthMealSlot, EntryState>;
  HEALTH_MEAL_SLOTS.forEach((slot) => {
    entries[slot] = { recipeId: '', status: 'planned', daySalt: 0, slotSalt: 0 };
  });
  return entries;
}

function toDayContract(
  date: string,
  entries: Record<HealthMealSlot, EntryState>,
): HealthMealPlanDay {
  const list: HealthMealPlanEntry[] = [];
  HEALTH_MEAL_SLOTS.forEach((slot) => {
    const entry = entries[slot];
    if (entry?.recipeId) {
      list.push({ slot, recipeId: entry.recipeId, status: entry.status });
    }
  });
  return { date, entries: list };
}

@Injectable()
export class HealthNutritionService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
    private readonly catalog: HealthCatalogService,
  ) {}

  private assertDate(date: string): void {
    if (!isIsoDate(date)) {
      throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Некорректная дата' });
    }
  }

  private assertSlot(slot: string): asserts slot is HealthMealSlot {
    if (!isMealSlot(slot)) {
      throw new BadRequestException({
        code: 'HEALTH_MEAL_SLOT_INVALID',
        message: 'Некорректный приём пищи',
      });
    }
  }

  private async loadHistoryPlan(
    executor: DbExecutor,
    userId: string,
    beforeDate: string,
  ): Promise<MealPlanByDate> {
    const rows = await executor
      .select({
        planDate: healthMealPlanEntries.planDate,
        slot: healthMealPlanEntries.slot,
        recipeId: healthMealPlanEntries.recipeId,
        status: healthMealPlanEntries.status,
      })
      .from(healthMealPlanEntries)
      .where(
        and(
          eq(healthMealPlanEntries.userId, userId),
          gte(healthMealPlanEntries.planDate, addDays(beforeDate, -14)),
          lt(healthMealPlanEntries.planDate, beforeDate),
        ),
      )
      .orderBy(asc(healthMealPlanEntries.planDate));
    const plan: MealPlanByDate = {};
    rows.forEach((row) => {
      if (!isMealSlot(row.slot)) return;
      const day = plan[row.planDate] || {};
      day[row.slot] = { recipeId: row.recipeId, status: normalizeStatus(row.status) };
      plan[row.planDate] = day;
    });
    return plan;
  }

  private async loadState(
    executor: DbExecutor,
    userId: string,
    date: string,
  ): Promise<{ state: DayState; history: MealPlanByDate }> {
    const rows = await executor
      .select()
      .from(healthMealPlanEntries)
      .where(
        and(eq(healthMealPlanEntries.userId, userId), eq(healthMealPlanEntries.planDate, date)),
      );
    const history = await this.loadHistoryPlan(executor, userId, date);
    const entries = emptyEntries();
    let daySalt = rows[0]?.daySalt ?? 0;
    const existingSlots = new Set<HealthMealSlot>();
    rows.forEach((row) => {
      if (!isMealSlot(row.slot)) return;
      existingSlots.add(row.slot);
      daySalt = Math.max(daySalt, row.daySalt);
      entries[row.slot] = {
        recipeId: row.recipeId,
        status: normalizeStatus(row.status),
        daySalt: row.daySalt,
        slotSalt: row.slotSalt,
      };
    });
    const recipes = this.catalog.recipes();
    HEALTH_MEAL_SLOTS.forEach((slot) => {
      if (existingSlots.has(slot)) return;
      const recipe = pickRecipe({
        recipes,
        planByDate: history,
        date,
        slot,
        salt: 0,
      });
      entries[slot] = {
        recipeId: recipe ? recipe.id : '',
        status: 'planned',
        daySalt,
        slotSalt: 0,
      };
    });
    return {
      state: { date, existed: rows.length > 0, daySalt, entries },
      history,
    };
  }

  private async persist(tx: DbExecutor, userId: string, state: DayState): Promise<void> {
    const updatedAt = new Date();
    for (const slot of HEALTH_MEAL_SLOTS) {
      const entry = state.entries[slot];
      if (!entry.recipeId) continue;
      await tx
        .insert(healthMealPlanEntries)
        .values({
          userId,
          planDate: state.date,
          slot,
          recipeId: entry.recipeId,
          status: entry.status,
          daySalt: entry.daySalt,
          slotSalt: entry.slotSalt,
          updatedAt,
        })
        .onConflictDoUpdate({
          target: [
            healthMealPlanEntries.userId,
            healthMealPlanEntries.planDate,
            healthMealPlanEntries.slot,
          ],
          set: {
            recipeId: entry.recipeId,
            status: entry.status,
            daySalt: entry.daySalt,
            slotSalt: entry.slotSalt,
            updatedAt,
          },
        });
    }
  }

  async getDay(userId: string, date: string): Promise<HealthMealPlanDay> {
    this.assertDate(date);
    const { state } = await this.loadState(this.db, userId, date);
    return toDayContract(date, state.entries);
  }

  async rerollDay(userId: string, date: string, meta: HealthMeta): Promise<HealthMealPlanDay> {
    this.assertDate(date);
    const { state, history } = await this.loadState(this.db, userId, date);
    HEALTH_MEAL_SLOTS.forEach((slot) => assertMealUnlocked(state.entries[slot].status));
    const before = toDayContract(date, state.entries);
    const nextDaySalt = state.daySalt + 1;
    const recipes = this.catalog.recipes();
    HEALTH_MEAL_SLOTS.forEach((slot) => {
      const current = state.entries[slot];
      const recipe = pickRecipe({
        recipes,
        planByDate: history,
        date,
        slot,
        salt: nextDaySalt,
        excludeId: current.recipeId || undefined,
      });
      if (recipe) {
        state.entries[slot] = {
          recipeId: recipe.id,
          status: 'planned',
          daySalt: nextDaySalt,
          slotSalt: current.slotSalt,
        };
      }
    });
    state.daySalt = nextDaySalt;
    state.existed = true;

    return this.db.transaction(async (tx) => {
      await this.persist(tx, userId, state);
      const after = toDayContract(date, state.entries);
      await this.audit.log(
        {
          userId,
          action: 'health.meal_plan_rerolled',
          entityType: 'health_meal_plan',
          entityId: date,
          before,
          after,
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
      return after;
    });
  }

  async rerollSlot(
    userId: string,
    date: string,
    slot: string,
    meta: HealthMeta,
  ): Promise<HealthMealPlanDay> {
    this.assertDate(date);
    this.assertSlot(slot);
    const { state, history } = await this.loadState(this.db, userId, date);
    const current = state.entries[slot];
    assertMealUnlocked(current.status);
    const before = toDayContract(date, state.entries);
    const nextSlotSalt = current.slotSalt + 1;
    const recipe = pickRecipe({
      recipes: this.catalog.recipes(),
      planByDate: history,
      date,
      slot,
      salt: nextSlotSalt,
      excludeId: current.recipeId || undefined,
    });
    if (!recipe) {
      throw new BadRequestException({
        code: 'HEALTH_MEAL_NO_ALTERNATIVE',
        message: 'Других блюд для этого приёма пищи пока нет',
      });
    }
    state.entries[slot] = {
      recipeId: recipe.id,
      status: 'planned',
      daySalt: state.daySalt,
      slotSalt: nextSlotSalt,
    };
    state.existed = true;

    return this.db.transaction(async (tx) => {
      await this.persist(tx, userId, state);
      const after = toDayContract(date, state.entries);
      await this.audit.log(
        {
          userId,
          action: 'health.meal_slot_rerolled',
          entityType: 'health_meal_plan',
          entityId: `${date}:${slot}`,
          before: { ...before, slot },
          after: { ...after, slot },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
      return after;
    });
  }

  async patchSlot(
    userId: string,
    date: string,
    slot: string,
    input: HealthMealSlotPatchRequest,
    meta: HealthMeta,
  ): Promise<HealthMealPlanDay> {
    this.assertDate(date);
    this.assertSlot(slot);
    if (input.status === 'done' || input.status === 'skipped') {
      const { today } = await resolveOwnerToday(this.db, userId);
      if (date > today) {
        throw new BadRequestException({
          code: 'HEALTH_MEAL_FUTURE_DATE',
          message: 'Нельзя отметить приём пищи на будущую дату',
        });
      }
    }
    const { state } = await this.loadState(this.db, userId, date);
    const current = state.entries[slot];
    const before = toDayContract(date, state.entries);

    let recipeId = current.recipeId;
    if (input.recipeId) {
      const recipe = this.catalog.recipes().find((item) => item.id === input.recipeId);
      if (!recipe) {
        throw new BadRequestException({
          code: 'HEALTH_RECIPE_NOT_FOUND',
          message: 'Рецепт не найден',
        });
      }
      if (recipe.slot !== slot) {
        throw new BadRequestException({
          code: 'HEALTH_RECIPE_SLOT_MISMATCH',
          message: 'Рецепт не подходит для этого приёма пищи',
        });
      }
      recipeId = recipe.id;
    }
    const status: HealthMealStatus = input.status ?? (input.recipeId ? 'planned' : current.status);
    state.entries[slot] = {
      recipeId,
      status,
      daySalt: state.daySalt,
      slotSalt: current.slotSalt,
    };
    state.existed = true;

    return this.db.transaction(async (tx) => {
      await this.persist(tx, userId, state);
      const after = toDayContract(date, state.entries);
      await this.audit.log(
        {
          userId,
          action: 'health.meal_slot_updated',
          entityType: 'health_meal_plan',
          entityId: `${date}:${slot}`,
          before: { ...before, slot, entry: current },
          after: { ...after, slot, entry: state.entries[slot] },
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );
      return after;
    });
  }
}
