import { z } from 'zod';
import { assetSchema } from '../accounting/accounting';
import { pageMetaSchema } from '../shared/pagination';

const externalUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (value) =>
      !Array.from(value).some((char) => {
        const code = char.codePointAt(0) ?? 0;
        return code <= 31 || code === 127;
      }),
    'URL содержит недопустимые символы',
  )
  .refine((value) => /^https?:\/\//i.test(value), 'URL должен начинаться с http:// или https://')
  .refine((value) => {
    try {
      new URL(value);
      return true;
    } catch {
      return false;
    }
  }, 'Некорректный URL')
  .nullable();

export const watchlistGroupSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  sortOrder: z.number().int(),
  isDefault: z.boolean(),
  entryCount: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const watchlistGroupsResponseSchema = z.object({
  groups: z.array(watchlistGroupSchema),
});

export const watchlistGroupCreateRequestSchema = z.object({
  name: z.string().trim().min(1).max(60),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});

export const watchlistGroupUpdateRequestSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});

export const watchlistChartPointSchema = z.object({
  date: z.string(),
  priceUsd: z.string(),
});

export const watchlistEntrySchema = z.object({
  id: z.uuid(),
  asset: assetSchema,
  groupId: z.uuid().nullable(),
  groupIds: z.array(z.uuid()),
  logoUrl: z.string().nullable(),
  thesis: z.string().nullable(),
  tags: z.array(z.string()),
  twitterUrl: z.string().nullable(),
  websiteUrl: z.string().nullable(),
  telegramUrl: z.string().nullable(),
  discordUrl: z.string().nullable(),
  bscContractAddress: z.string().nullable(),
  ethereumContractAddress: z.string().nullable(),
  investors: z.array(z.string()),
  priority: z.number().int(),
  swapEnabled: z.boolean(),
  archivedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  priceUsd: z.string().nullable(),
  price24hAgoUsd: z.string().nullable(),
  change24hPct: z.string().nullable(),
  change7dPct: z.string().nullable(),
  change30dPct: z.string().nullable(),
  change90dPct: z.string().nullable(),
  change1yPct: z.string().nullable(),
  marketCapUsd: z.string().nullable(),
  sparkline: z.array(watchlistChartPointSchema),
  priceUpdatedAt: z.iso.datetime().nullable(),
  priceFetchedAt: z.iso.datetime().nullable(),
  priceSource: z.string().nullable(),
});

export const watchlistResponseSchema = z.object({
  data: z.array(watchlistEntrySchema),
  page: pageMetaSchema,
});

export const watchlistCreateRequestSchema = z.object({
  assetId: z.uuid(),
  groupId: z.uuid().optional(),
  groupIds: z.array(z.uuid()).min(1).max(20).optional(),
  thesis: z.string().max(2000).nullable().optional(),
  tags: z.array(z.string().min(1).max(40)).max(20).optional(),
  twitterUrl: externalUrlSchema.optional(),
  websiteUrl: externalUrlSchema.optional(),
  telegramUrl: externalUrlSchema.optional(),
  discordUrl: externalUrlSchema.optional(),
  bscContractAddress: z
    .string()
    .regex(/^0x[0-9a-fA-F]{40}$/)
    .nullable()
    .optional(),
  ethereumContractAddress: z
    .string()
    .regex(/^0x[0-9a-fA-F]{40}$/)
    .nullable()
    .optional(),
  investors: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  priority: z.number().int().min(0).max(100).optional(),
  swapEnabled: z.boolean().optional(),
});

const manualIconSchema = z
  .string()
  .trim()
  .max(400_000)
  .refine((value) => {
    if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) {
      const base64 = value.slice(value.indexOf(',') + 1);
      const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
      const sizeBytes = Math.floor((base64.length * 3) / 4) - padding;
      return sizeBytes > 0 && sizeBytes <= 250_000;
    }

    try {
      const url = new URL(value);
      return (
        url.protocol === 'https:' &&
        (url.hostname === 'coin-images.coingecko.com' || url.hostname === 'assets.coingecko.com')
      );
    } catch {
      return false;
    }
  }, 'Иконка должна быть PNG/JPEG/WebP до 250 КБ или ссылкой CoinGecko');

export const watchlistUpdateRequestSchema = z.object({
  groupId: z.uuid().nullable().optional(),
  groupIds: z.array(z.uuid()).min(1).max(20).optional(),
  thesis: z.string().max(2000).nullable().optional(),
  tags: z.array(z.string().min(1).max(40)).max(20).optional(),
  twitterUrl: externalUrlSchema.optional(),
  websiteUrl: externalUrlSchema.optional(),
  telegramUrl: externalUrlSchema.optional(),
  discordUrl: externalUrlSchema.optional(),
  bscContractAddress: z
    .string()
    .regex(/^0x[0-9a-fA-F]{40}$/)
    .nullable()
    .optional(),
  ethereumContractAddress: z
    .string()
    .regex(/^0x[0-9a-fA-F]{40}$/)
    .nullable()
    .optional(),
  investors: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  priority: z.number().int().min(0).max(100).optional(),
  swapEnabled: z.boolean().optional(),
  logoUrl: manualIconSchema.nullable().optional(),
  archived: z.boolean().optional(),
});

export const watchlistTokenSearchQuerySchema = z.object({
  chain: z.enum(['bsc', 'ethereum']),
  address: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
});

export const watchlistTokenSearchResultSchema = z.object({
  chain: z.enum(['bsc', 'ethereum']),
  address: z.string(),
  name: z.string(),
  symbol: z.string(),
  decimals: z.number().int().min(0).max(36),
  coingeckoId: z.string().nullable(),
  logoUrl: z.string().nullable(),
  priceUsd: z.string().nullable(),
  change24hPct: z.string().nullable(),
  marketCapUsd: z.string().nullable(),
  volume24hUsd: z.string().nullable(),
  liquidityUsd: z.string().nullable(),
  assetId: z.uuid().nullable(),
  platforms: z.record(z.string(), z.string()).nullable(),
  alreadyInWatchlist: z.boolean(),
});

export const watchlistFromContractRequestSchema = z.object({
  chain: z.enum(['bsc', 'ethereum']),
  address: z.string().regex(/^0x[0-9a-fA-F]{40}$/),
  groupId: z.uuid().optional(),
  groupIds: z.array(z.uuid()).min(1).max(20).optional(),
  thesis: z.string().max(2000).nullable().optional(),
  tags: z.array(z.string().min(1).max(40)).max(20).optional(),
  twitterUrl: externalUrlSchema.optional(),
  websiteUrl: externalUrlSchema.optional(),
  investors: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  priority: z.number().int().min(0).max(100).optional(),
});

export const watchlistListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().min(1).optional(),
  includeArchived: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((value) => value === true || value === 'true')
    .default(false),
  search: z.string().max(100).optional(),
  groupId: z.uuid().optional(),
});

export const watchlistChartQuerySchema = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((value) => [1, 7, 30, 90, 180, 365].includes(value), {
      message: 'days must be one of 1, 7, 30, 90, 180, 365',
    })
    .default(90),
});

export const watchlistChartResponseSchema = z.object({
  days: z.number().int(),
  source: z.string(),
  granularity: z.enum(['hour', 'day']),
  points: z.array(watchlistChartPointSchema),
});

export type WatchlistGroup = z.infer<typeof watchlistGroupSchema>;
export type WatchlistGroupsResponse = z.infer<typeof watchlistGroupsResponseSchema>;
export type WatchlistGroupCreateRequest = z.infer<typeof watchlistGroupCreateRequestSchema>;
export type WatchlistGroupUpdateRequest = z.infer<typeof watchlistGroupUpdateRequestSchema>;
export type WatchlistEntry = z.infer<typeof watchlistEntrySchema>;
export type WatchlistResponse = z.infer<typeof watchlistResponseSchema>;
export type WatchlistChartQuery = z.infer<typeof watchlistChartQuerySchema>;
export type WatchlistChartPoint = z.infer<typeof watchlistChartPointSchema>;
export type WatchlistChartResponse = z.infer<typeof watchlistChartResponseSchema>;
export type WatchlistCreateRequest = z.infer<typeof watchlistCreateRequestSchema>;
export type WatchlistUpdateRequest = z.infer<typeof watchlistUpdateRequestSchema>;
export type WatchlistListQuery = z.infer<typeof watchlistListQuerySchema>;
export type WatchlistTokenSearchQuery = z.infer<typeof watchlistTokenSearchQuerySchema>;
export type WatchlistTokenSearchResult = z.infer<typeof watchlistTokenSearchResultSchema>;
export type WatchlistFromContractRequest = z.infer<typeof watchlistFromContractRequestSchema>;
