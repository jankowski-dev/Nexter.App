import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { healthProfiles, type Database, type HealthProfileRecord } from '@nexter/db';
import {
  HEALTH_PROFILE_DEFAULTS,
  type HealthProfile,
  type HealthProfileUpdateRequest,
} from '@nexter/contracts';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';

interface HealthMeta {
  ip?: string;
  userAgent?: string;
}

function toNumber(value: string | number | null): number | null {
  if (value == null) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.round(numeric * 100) / 100 : null;
}

function toContract(row: HealthProfileRecord): HealthProfile {
  return {
    kcal: row.kcal,
    proteinG: row.proteinG,
    fatG: row.fatG,
    carbsG: row.carbsG,
    sleepHours: toNumber(row.sleepHours) ?? HEALTH_PROFILE_DEFAULTS.sleepHours,
    weightGoalKg: toNumber(row.weightGoalKg) ?? HEALTH_PROFILE_DEFAULTS.weightGoalKg,
    startWeightKg: toNumber(row.startWeightKg),
    waterMl: row.waterMl,
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class HealthProfileService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async get(userId: string): Promise<HealthProfile> {
    const [row] = await this.db
      .select()
      .from(healthProfiles)
      .where(eq(healthProfiles.userId, userId))
      .limit(1);
    if (row) return toContract(row);

    return this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(healthProfiles)
        .values({ userId })
        .onConflictDoNothing()
        .returning();
      if (!created) {
        const [existing] = await tx
          .select()
          .from(healthProfiles)
          .where(eq(healthProfiles.userId, userId))
          .limit(1);
        if (!existing) throw new Error('Failed to create health profile');
        return toContract(existing);
      }
      const contract = toContract(created);
      await this.audit.log(
        {
          userId,
          action: 'health.profile_created',
          entityType: 'health_profile',
          entityId: userId,
          after: contract,
        },
        { executor: tx, strict: true },
      );
      return contract;
    });
  }

  async update(
    userId: string,
    input: HealthProfileUpdateRequest,
    meta: HealthMeta,
  ): Promise<HealthProfile> {
    const before = await this.get(userId);
    const patch: Partial<typeof healthProfiles.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.kcal !== undefined) patch.kcal = input.kcal;
    if (input.proteinG !== undefined) patch.proteinG = input.proteinG;
    if (input.fatG !== undefined) patch.fatG = input.fatG;
    if (input.carbsG !== undefined) patch.carbsG = input.carbsG;
    if (input.sleepHours !== undefined) patch.sleepHours = String(input.sleepHours);
    if (input.weightGoalKg !== undefined) patch.weightGoalKg = String(input.weightGoalKg);
    if (input.startWeightKg !== undefined) {
      patch.startWeightKg = input.startWeightKg === null ? null : String(input.startWeightKg);
    }
    if (input.waterMl !== undefined) patch.waterMl = input.waterMl;

    return this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(healthProfiles)
        .set(patch)
        .where(eq(healthProfiles.userId, userId))
        .returning();
      if (!updated) throw new Error('Failed to update health profile');
      const after = toContract(updated);
      await this.audit.log(
        {
          userId,
          action: 'health.profile_updated',
          entityType: 'health_profile',
          entityId: userId,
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
}
