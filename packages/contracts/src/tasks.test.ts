import { describe, expect, it } from 'vitest';
import { taskListQuerySchema, taskSchema } from './tasks';

const baseTask = {
  id: '00000000-0000-4000-8000-000000000001',
  title: 'Old task',
  description: null,
  status: 'open',
  tags: [],
  images: [],
  dueAt: '2024-01-15T12:00:00.000Z',
  dueHasTime: true,
  completedAt: null,
  relatedAssetId: null,
  seriesId: null,
  recurrence: null,
  recurrenceEndsAt: null,
  occurrenceIndex: 0,
  archivedAt: null,
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
};

describe('task list contracts', () => {
  it('defaults to all statuses and dates with a 200 limit', () => {
    expect(taskListQuerySchema.parse({})).toEqual({
      includeArchived: false,
      archivedOnly: false,
      limit: 200,
    });
    expect(taskListQuerySchema.safeParse({ status: 'open' }).success).toBe(true);
    expect(taskListQuerySchema.safeParse({ from: '2024-01-01T00:00:00.000Z' }).success).toBe(true);
    expect(taskListQuerySchema.safeParse({ to: '2027-12-31T23:59:59.999Z' }).success).toBe(true);
  });

  it('accepts every task status and nullable dates', () => {
    for (const status of ['open', 'done', 'cancelled'] as const) {
      expect(taskSchema.parse({ ...baseTask, status }).status).toBe(status);
      expect(taskListQuerySchema.safeParse({ status }).success).toBe(true);
    }
    expect(
      taskSchema.parse({ ...baseTask, status: 'done', completedAt: baseTask.updatedAt })
        .completedAt,
    ).toBe(baseTask.updatedAt);
    expect(taskSchema.parse({ ...baseTask, dueAt: null, completedAt: null }).dueAt).toBeNull();
    expect(taskSchema.safeParse({ ...baseTask, status: 'archived' }).success).toBe(false);
    expect(taskListQuerySchema.safeParse({ status: 'archived' }).success).toBe(false);
  });

  it('accepts limit up to 500 and validates the due-date range order', () => {
    expect(taskListQuerySchema.parse({ limit: '500' }).limit).toBe(500);
    expect(taskListQuerySchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(taskListQuerySchema.safeParse({ limit: 501 }).success).toBe(false);
    expect(
      taskListQuerySchema.safeParse({
        from: '2026-12-02T00:00:00.000Z',
        to: '2026-12-01T23:59:59.999Z',
      }).success,
    ).toBe(false);
    expect(
      taskListQuerySchema.safeParse({
        from: '2026-12-01T00:00:00.000Z',
        to: '2026-12-01T00:00:00.000Z',
      }).success,
    ).toBe(true);
  });
});
