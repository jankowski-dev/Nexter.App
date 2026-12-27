import type { HabitRecord } from '@nexter/db';
import { describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../../shared/audit/audit.service';
import type { Database } from '@nexter/db';
import { HealthHabitsService } from './health-habits.service';

function habitRow(overrides: Partial<HabitRecord> = {}): HabitRecord {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    userId: '22222222-2222-4222-8222-222222222222',
    name: 'Без сахара',
    startedOn: '2026-01-05',
    archivedAt: null,
    icon: 'sugar',
    color: 'rose',
    scheduleMode: 'daily',
    scheduleDays: [],
    note: null,
    createdAt: new Date('2026-01-05T08:00:00.000Z'),
    updatedAt: new Date('2026-01-05T08:00:00.000Z'),
    ...overrides,
  };
}

describe('HealthHabitsService transactions', () => {
  it('creates a habit and audit entry inside one transaction', async () => {
    const created = habitRow();
    const audit = { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const tx = {
      insert: vi.fn().mockReturnValue({
        values: vi.fn().mockReturnValue({
          returning: vi.fn().mockResolvedValue([created]),
        }),
      }),
    };
    const db = {
      insert: vi.fn(() => {
        throw new Error('create must not write outside a transaction');
      }),
      transaction: vi.fn(async (callback: (executor: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    } as unknown as Database;

    const service = new HealthHabitsService(db, audit);
    const result = await service.create(
      created.userId,
      {
        name: created.name,
        startDate: created.startedOn,
        icon: 'sugar',
        color: 'rose',
        schedule: 'daily',
      },
      { ip: '127.0.0.1', userAgent: 'test' },
    );

    expect(result.id).toBe(created.id);
    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(tx.insert).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'health.habit_created',
        entityId: created.id,
        userId: created.userId,
      }),
      { executor: tx, strict: true },
    );
  });

  it('reads, updates and audits an existing habit inside one transaction', async () => {
    const existing = habitRow();
    const updated = habitRow({
      name: 'Новое имя',
      updatedAt: new Date('2026-01-06T08:00:00.000Z'),
    });
    const audit = { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService;

    const existingSelect = {
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue([existing]),
        }),
      }),
    };
    const logsSelect = {
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnValue({
          orderBy: vi.fn().mockResolvedValue([]),
        }),
      }),
    };
    const tx = {
      select: vi.fn().mockReturnValueOnce(existingSelect).mockReturnValueOnce(logsSelect),
      update: vi.fn().mockReturnValue({
        set: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            returning: vi.fn().mockResolvedValue([updated]),
          }),
        }),
      }),
    };
    const db = {
      select: vi.fn(() => {
        throw new Error('update must not read outside a transaction');
      }),
      update: vi.fn(() => {
        throw new Error('update must not write outside a transaction');
      }),
      transaction: vi.fn(async (callback: (executor: typeof tx) => Promise<unknown>) =>
        callback(tx),
      ),
    } as unknown as Database;

    const service = new HealthHabitsService(db, audit);
    const result = await service.update(
      existing.userId,
      existing.id,
      { name: updated.name },
      { ip: '127.0.0.1', userAgent: 'test' },
    );

    expect(result.name).toBe('Новое имя');
    expect(db.transaction).toHaveBeenCalledTimes(1);
    expect(tx.update).toHaveBeenCalledTimes(1);
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'health.habit_updated',
        entityId: existing.id,
        before: expect.objectContaining({ name: existing.name }),
        after: expect.objectContaining({ name: updated.name }),
      }),
      { executor: tx, strict: true },
    );
  });
});
