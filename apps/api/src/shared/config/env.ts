import { loadRootEnv } from '@nexter/config';
import { z } from 'zod';

loadRootEnv();

const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value);

export function isValidAuthEncryptionKey(value: string): boolean {
  if (/^[0-9a-f]{64}$/i.test(value)) {
    return true;
  }

  return Buffer.from(value, 'base64').length === 32;
}

function decodeAuthEncryptionKey(value: string): Buffer {
  return /^[0-9a-f]{64}$/i.test(value) ? Buffer.from(value, 'hex') : Buffer.from(value, 'base64');
}

function isWeakAuthEncryptionKey(value: string): boolean {
  const bytes = decodeAuthEncryptionKey(value);

  if (bytes.length !== 32) return true;

  return bytes.every((byte) => byte === bytes[0]);
}

const authEncryptionKeySchema = z
  .string()
  .min(1)
  .refine(
    isValidAuthEncryptionKey,
    'AUTH_ENCRYPTION_KEY must be 32 bytes as base64 or 64 hex chars',
  );

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  SENTRY_DSN: z.preprocess(emptyToUndefined, z.url().optional()),
  APP_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  BOT_API_TOKEN: z.preprocess(emptyToUndefined, z.string().min(16).optional()),
  DEEPSEEK_BASE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  SETUP_TOKEN: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  AUTH_ENCRYPTION_KEY: z.preprocess(emptyToUndefined, authEncryptionKeySchema.optional()),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  SESSION_PENDING_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
  TOTP_ISSUER: z.string().min(1).default('Nexter'),
  WEB_DIST_PATH: z.preprocess(emptyToUndefined, z.string().optional()),
  TRUST_PROXY: z.preprocess(emptyToUndefined, z.string().default('false')),
  ENABLE_DOCS: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  SWAP_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SWAP_EXECUTION_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SWAP_ETHEREUM_EXECUTION_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SWAP_KILL_SWITCH: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SWAP_QUOTE_TTL_SECONDS: z.coerce.number().int().min(5).max(15).default(15),
  SWAP_DEFAULT_SLIPPAGE_BPS: z.coerce.number().int().min(1).max(200).default(50),
  SWAP_MAX_SLIPPAGE_BPS: z.coerce.number().int().min(1).max(200).default(200),
  SWAP_MAX_PRICE_IMPACT_BPS: z.coerce.number().int().min(1).max(500).default(300),
  SWAP_BUILD_DEADLINE_SECONDS: z.coerce.number().int().min(30).max(300).default(300),
  SWAP_STEP_UP_THRESHOLD_USD: z
    .string()
    .regex(/^\d+(?:\.\d+)?$/)
    .refine((value) => Number(value) <= 1_000_000_000, 'Threshold is too large')
    .default('500'),
  SWAP_MAX_GAS_USD: z
    .string()
    .regex(/^\d+(?:\.\d+)?$/)
    .refine((value) => Number(value) <= 10_000, 'Gas cap is too large')
    .default('5'),
  SWAP_CONFIRMATIONS: z.coerce.number().int().min(1).max(100).default(15),
  SWAP_BSC_CONFIRMATIONS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(100).optional(),
  ),
  SWAP_ETHEREUM_CONFIRMATIONS: z.preprocess(
    emptyToUndefined,
    z.coerce.number().int().min(1).max(100).default(12),
  ),
  SWAP_TRACK_INTERVAL_SECONDS: z.coerce.number().int().min(5).max(300).default(15),
  SWAP_DROP_TIMEOUT_SECONDS: z.coerce.number().int().min(300).max(86_400).default(1800),
  SWAP_REPLACEMENT_LOOKBACK_BLOCKS: z.coerce.number().int().min(3).max(1200).default(240),
  SWAP_WALLET_ALLOWLIST: z.preprocess(emptyToUndefined, z.string().optional()),
  SWAP_ROUTER_ALLOWLIST: z.preprocess(emptyToUndefined, z.string().optional()),
  SWAP_EXECUTOR_ALLOWLIST: z.preprocess(emptyToUndefined, z.string().optional()),
  SWAP_BSC_ROUTER_ALLOWLIST: z.preprocess(emptyToUndefined, z.string().optional()),
  SWAP_ETHEREUM_ROUTER_ALLOWLIST: z.preprocess(emptyToUndefined, z.string().optional()),
  SWAP_BSC_EXECUTOR_ALLOWLIST: z.preprocess(emptyToUndefined, z.string().optional()),
  SWAP_ETHEREUM_EXECUTOR_ALLOWLIST: z.preprocess(emptyToUndefined, z.string().optional()),
  SWAP_SELECTOR_ALLOWLIST: z.preprocess(emptyToUndefined, z.string().optional()),
  SWAP_RECONCILER_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SWAP_RECONCILER_DRY_RUN: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  SWAP_REPAIR_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SWAP_RECONCILER_INTERVAL_SECONDS: z.coerce.number().int().min(5).max(300).default(5),
  SWAP_RECONCILER_STALE_SECONDS_BSC: z.coerce.number().int().min(60).max(86_400).default(300),
  SWAP_RECONCILER_STALE_SECONDS_ETH: z.coerce.number().int().min(60).max(86_400).default(900),
  SWAP_RECONCILER_NOT_FOUND_SECONDS_BSC: z.coerce.number().int().min(60).max(86_400).default(600),
  SWAP_RECONCILER_NOT_FOUND_SECONDS_ETH: z.coerce.number().int().min(60).max(86_400).default(1800),
  BSC_LOGS_RPC_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  ETHEREUM_LOGS_RPC_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  SANDBOX_ENABLED: z
    .enum(['true', 'false', '1', '0'])
    .default('true')
    .transform((value) => value === 'true' || value === '1'),
  HEALTH_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  FILES_QUOTA_BYTES: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number()
      .int()
      .min(1024 * 1024)
      .max(10 * 1024 ** 3)
      .default(512 * 1024 * 1024),
  ),
  RECONCILIATION_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  RECONCILIATION_INDEX_INTERVAL_SECONDS: z.coerce.number().int().min(5).max(3600).default(5),
  RECONCILIATION_LOOKBACK_BLOCKS: z.coerce.number().int().min(1).max(50_000).default(100),
  RECONCILIATION_MAX_BLOCKS_PER_TICK: z.coerce.number().int().min(1).max(500).default(50),
  RECONCILIATION_REORG_REWIND_BLOCKS: z.coerce.number().int().min(1).max(100).default(10),
  RECONCILIATION_STALE_RUN_SECONDS: z.coerce.number().int().min(60).max(86_400).default(3600),
  PORTFOLIO_SNAPSHOTS_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  PORTFOLIO_SNAPSHOT_INTERVAL_SECONDS: z.coerce.number().int().min(60).max(86_400).default(3600),
  VIBER_CAPITAL_ALERTS_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  VIBER_CAPITAL_ALERTS_DRY_RUN: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  VIBER_CAPITAL_ALERTS_INTERVAL_SECONDS: z.coerce.number().int().min(60).max(3600).default(300),
  KYBERSWAP_BASE_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  KYBERSWAP_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  COINGECKO_BASE_URL: z.url().default('https://api.coingecko.com/api/v3'),
  COINGECKO_API_KEY: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  COINGECKO_TIMEOUT_MS: z.coerce.number().int().min(1000).max(15_000).default(5000),
  GECKOTERMINAL_BASE_URL: z.url().default('https://api.geckoterminal.com/api/v2'),
  GECKOTERMINAL_TIMEOUT_MS: z.coerce.number().int().min(1000).max(15_000).default(5000),
  DEXSCREENER_BASE_URL: z.url().default('https://api.dexscreener.com'),
  DEXSCREENER_TIMEOUT_MS: z.coerce.number().int().min(1000).max(15_000).default(5000),
  BOT_RUNNER_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  BOT_RUNNER_INTERVAL_SECONDS: z.coerce.number().int().min(15).max(3600).default(60),
  BOT_SAMPLE_RETENTION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  MARKET_QUOTES_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  MARKET_QUOTE_INTERVAL_SECONDS: z.coerce.number().int().min(30).max(3600).default(60),
  MARKET_QUOTE_COINGECKO_INTERVAL_SECONDS: z.coerce.number().int().min(60).max(86_400).default(600),
  MARKET_QUOTE_MIN_LIQUIDITY_USD: z
    .string()
    .regex(/^\d+(?:\.\d+)?$/)
    .default('25000'),
  KYBERSWAP_CLIENT_ID: z.string().min(1).default('nexter'),
  WALLETCONNECT_PROJECT_ID: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  BSC_RPC_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  ETHEREUM_RPC_URL: z.preprocess(emptyToUndefined, z.url().optional()),
  VERSION: z.string().default('0.1.0'),
});

export type ParsedEnv = z.infer<typeof envSchema>;

export function parseEnv(raw: Record<string, string | undefined>) {
  const parsed = envSchema.parse(raw);

  if (parsed.NODE_ENV === 'production' || parsed.NODE_ENV === 'staging') {
    if (!parsed.DATABASE_URL) {
      throw new Error('DATABASE_URL is required in production and staging');
    }
    if (!parsed.SETUP_TOKEN) {
      throw new Error('SETUP_TOKEN is required in production and staging');
    }
    if (!parsed.AUTH_ENCRYPTION_KEY) {
      throw new Error('AUTH_ENCRYPTION_KEY is required in production and staging');
    }
    if (!parsed.APP_URL) {
      throw new Error('APP_URL is required in production and staging');
    }
    if (
      parsed.SETUP_TOKEN.length < 32 ||
      ['test-setup-token', 'change-me'].includes(parsed.SETUP_TOKEN)
    ) {
      throw new Error('SETUP_TOKEN must be at least 32 characters and not a known test value');
    }
    if (isWeakAuthEncryptionKey(parsed.AUTH_ENCRYPTION_KEY)) {
      throw new Error('AUTH_ENCRYPTION_KEY must not be a single repeated byte');
    }
    if (parsed.TRUST_PROXY === 'true') {
      throw new Error('TRUST_PROXY=true is unsafe; use the exact proxy CIDR or a hop count');
    }
    if (/^\d+$/.test(parsed.TRUST_PROXY) && Number(parsed.TRUST_PROXY) > 10) {
      throw new Error('TRUST_PROXY hop count must be between 0 and 10');
    }
    if (new URL(parsed.APP_URL).protocol !== 'https:') {
      throw new Error('APP_URL must use HTTPS in production and staging');
    }
  }

  return {
    ...parsed,
    DATABASE_URL: parsed.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/nexter',
    APP_URL: parsed.APP_URL ?? 'http://localhost:5173',
  };
}

export const env = parseEnv(process.env);
export type Env = typeof env;

export function confirmationsForChain(chainCode: string): number {
  return chainCode === 'ethereum'
    ? env.SWAP_ETHEREUM_CONFIRMATIONS
    : (env.SWAP_BSC_CONFIRMATIONS ?? env.SWAP_CONFIRMATIONS);
}

export function executionEnabledForChain(chainCode: string): boolean {
  if (!env.SWAP_EXECUTION_ENABLED) return false;
  if (chainCode === 'bsc') return true;
  if (chainCode === 'ethereum') return env.SWAP_ETHEREUM_EXECUTION_ENABLED;
  return false;
}
