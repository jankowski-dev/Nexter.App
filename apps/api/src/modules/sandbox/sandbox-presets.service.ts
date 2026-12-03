import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { ZodError } from 'zod';
import {
  sandboxReplays,
  strategyPresets,
  type Database,
  type StrategyPresetRecord,
} from '@nexter/db';
import type {
  SandboxPreset,
  SandboxPresetCreateRequest,
  SandboxPresetListQuery,
  SandboxPresetListResponse,
  SandboxPresetStatus,
  SandboxPresetUpdateRequest,
} from '@nexter/contracts';
import { strategyByKey } from '@nexter/strategies';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';

interface PresetMeta {
  ip?: string;
  userAgent?: string;
}

function toContract(row: StrategyPresetRecord): SandboxPreset {
  return {
    id: row.id,
    strategyKey: row.strategyKey,
    strategyVersion: row.strategyVersion,
    name: row.name,
    params: row.params,
    status: row.status as SandboxPresetStatus,
    sourceRunId: row.sourceRunId,
    promotedAt: row.promotedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function parseStrategyParams(strategyKey: string, params: Record<string, unknown>) {
  const definition = strategyByKey.get(strategyKey);
  if (!definition) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: `Unknown strategy "${strategyKey}"`,
    });
  }

  try {
    return definition.parseParams(params);
  } catch (error) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: 'Invalid strategy parameters',
      details: error instanceof ZodError ? error.issues : undefined,
    });
  }
}

@Injectable()
export class SandboxPresetsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async list(userId: string, query: SandboxPresetListQuery): Promise<SandboxPresetListResponse> {
    const conditions = [eq(strategyPresets.userId, userId)];
    if (!query.includeArchived) {
      conditions.push(
        inArray(strategyPresets.status, ['draft', 'testing', 'promising', 'promoted']),
      );
    }
    if (query.status) conditions.push(eq(strategyPresets.status, query.status));
    if (query.strategyKey) {
      conditions.push(eq(strategyPresets.strategyKey, query.strategyKey));
    }

    const rows = await this.db
      .select()
      .from(strategyPresets)
      .where(and(...conditions))
      .orderBy(desc(strategyPresets.createdAt));

    return { presets: rows.map(toContract) };
  }

  async create(
    userId: string,
    input: SandboxPresetCreateRequest,
    meta: PresetMeta,
  ): Promise<SandboxPreset> {
    const definition = strategyByKey.get(input.strategyKey);
    if (!definition) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: `Unknown strategy "${input.strategyKey}"`,
      });
    }
    const params = parseStrategyParams(input.strategyKey, input.params ?? {});

    if (input.sourceRunId) {
      await this.requireCompletedRun(userId, input.sourceRunId);
    }

    const row = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(strategyPresets)
        .values({
          userId,
          strategyKey: definition.key,
          strategyVersion: definition.version,
          name: input.name,
          params,
          sourceRunId: input.sourceRunId,
        })
        .returning();
      if (!created) throw new Error('Failed to create strategy preset');

      await this.audit.log(
        {
          userId,
          action: 'sandbox.preset_created',
          entityType: 'strategy_preset',
          entityId: created.id,
          after: toContract(created),
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return created;
    });

    return toContract(row);
  }

  async update(
    userId: string,
    id: string,
    input: SandboxPresetUpdateRequest,
    meta: PresetMeta,
  ): Promise<SandboxPreset> {
    const existing = await this.requirePreset(userId, id);
    if (existing.status === 'archived') {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Archived presets cannot be edited',
      });
    }

    const params =
      input.params === undefined
        ? existing.params
        : parseStrategyParams(existing.strategyKey, input.params);

    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(strategyPresets)
        .set({
          name: input.name ?? existing.name,
          params,
          updatedAt: new Date(),
        })
        .where(and(eq(strategyPresets.id, id), eq(strategyPresets.userId, userId)))
        .returning();
      if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Preset not found' });

      await this.audit.log(
        {
          userId,
          action: 'sandbox.preset_updated',
          entityType: 'strategy_preset',
          entityId: id,
          before: toContract(existing),
          after: toContract(row),
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return row;
    });

    return toContract(updated);
  }

  async promote(
    userId: string,
    id: string,
    sourceRunId: string | undefined,
    meta: PresetMeta,
  ): Promise<SandboxPreset> {
    const existing = await this.requirePreset(userId, id);
    if (existing.status === 'archived') {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Archived presets cannot be promoted',
      });
    }

    const run = await this.findCompletedRun(userId, existing, sourceRunId);
    if (!run) {
      throw new BadRequestException({
        code: 'PRESET_NOT_TESTED',
        message: 'Preset needs a completed run before promotion',
      });
    }

    const promotedAt = new Date();
    const updated = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(strategyPresets)
        .set({
          status: 'promoted',
          sourceRunId: run.id,
          promotedAt,
          updatedAt: promotedAt,
        })
        .where(and(eq(strategyPresets.id, id), eq(strategyPresets.userId, userId)))
        .returning();
      if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Preset not found' });

      await this.audit.log(
        {
          userId,
          action: 'sandbox.preset_promoted',
          entityType: 'strategy_preset',
          entityId: id,
          before: toContract(existing),
          after: toContract(row),
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return row;
    });

    return toContract(updated);
  }

  async archive(userId: string, id: string, meta: PresetMeta): Promise<SandboxPreset> {
    const existing = await this.requirePreset(userId, id);
    if (existing.status === 'archived') return toContract(existing);

    const archived = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(strategyPresets)
        .set({ status: 'archived', updatedAt: new Date() })
        .where(and(eq(strategyPresets.id, id), eq(strategyPresets.userId, userId)))
        .returning();
      if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Preset not found' });

      await this.audit.log(
        {
          userId,
          action: 'sandbox.preset_archived',
          entityType: 'strategy_preset',
          entityId: id,
          before: toContract(existing),
          after: toContract(row),
          ip: meta.ip,
          userAgent: meta.userAgent,
        },
        { executor: tx, strict: true },
      );

      return row;
    });

    return toContract(archived);
  }

  private async requirePreset(userId: string, id: string): Promise<StrategyPresetRecord> {
    const [row] = await this.db
      .select()
      .from(strategyPresets)
      .where(and(eq(strategyPresets.id, id), eq(strategyPresets.userId, userId)))
      .limit(1);
    if (!row) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Preset not found' });
    return row;
  }

  private async requireCompletedRun(userId: string, runId: string) {
    const [run] = await this.db
      .select({
        id: sandboxReplays.id,
        strategyKey: sandboxReplays.strategyKey,
        strategyVersion: sandboxReplays.strategyVersion,
        strategyParams: sandboxReplays.strategyParams,
        presetId: sandboxReplays.presetId,
      })
      .from(sandboxReplays)
      .where(
        and(
          eq(sandboxReplays.id, runId),
          eq(sandboxReplays.userId, userId),
          eq(sandboxReplays.status, 'completed'),
          isNull(sandboxReplays.archivedAt),
        ),
      )
      .limit(1);
    if (!run) {
      throw new BadRequestException({
        code: 'PRESET_SOURCE_RUN_INVALID',
        message: 'Source run must be a completed owner replay',
      });
    }
    return run;
  }

  private async findCompletedRun(
    userId: string,
    preset: StrategyPresetRecord,
    sourceRunId: string | undefined,
  ) {
    if (sourceRunId) {
      const run = await this.requireCompletedRun(userId, sourceRunId);
      const matches =
        run.presetId === preset.id ||
        (run.strategyKey === preset.strategyKey &&
          run.strategyVersion === preset.strategyVersion &&
          JSON.stringify(run.strategyParams) === JSON.stringify(preset.params));
      if (!matches) {
        throw new BadRequestException({
          code: 'PRESET_SOURCE_RUN_INVALID',
          message: 'Source run does not match the preset strategy and parameters',
        });
      }
      return { id: sourceRunId };
    }

    const [run] = await this.db
      .select({ id: sandboxReplays.id })
      .from(sandboxReplays)
      .where(
        and(
          eq(sandboxReplays.userId, userId),
          eq(sandboxReplays.status, 'completed'),
          isNull(sandboxReplays.archivedAt),
          or(
            eq(sandboxReplays.presetId, preset.id),
            and(
              eq(sandboxReplays.strategyKey, preset.strategyKey),
              eq(sandboxReplays.strategyVersion, preset.strategyVersion),
              sql`${sandboxReplays.strategyParams} = ${JSON.stringify(preset.params)}::jsonb`,
            ),
          ),
        ),
      )
      .orderBy(desc(sandboxReplays.finishedAt))
      .limit(1);
    return run ?? null;
  }
}
