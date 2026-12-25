import { z } from 'zod';

export { scrubSentryBreadcrumb, scrubSentryEvent } from './sentry';
export * from './auth';
export * from './accounting';
export * from './audit';
export * from './finance';
export * from './files';
export * from './habits';
export * from './health-data';
export * from './imports';
export * from './market';
export * from './notes';
export * from './notifications';
export * from './pagination';
export * from './pending-orders';
export * from './portfolio';
export * from './reconciliation';
export * from './reports';
export * from './sandbox';
export * from './settings';
export * from './swap';
export * from './system';
export * from './tasks';
export * from './ai';
export * from './audio-notes';
export * from './trading-bots';
export * from './vault';
export * from './watchlist';

export const uuidSchema = z.uuid();

export const moneySchema = z
  .string()
  .regex(/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/, 'Expected a decimal string');

export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  uptime: z.number().nonnegative(),
  timestamp: z.iso.datetime(),
  version: z.string().min(1),
});

export const readinessResponseSchema = z.object({
  status: z.literal('ready'),
  database: z.literal('ok'),
  timestamp: z.iso.datetime(),
});

export const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    details: z.unknown().optional(),
    requestId: z.string().min(1),
  }),
});

export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().min(1).optional(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
export type ReadinessResponse = z.infer<typeof readinessResponseSchema>;
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
