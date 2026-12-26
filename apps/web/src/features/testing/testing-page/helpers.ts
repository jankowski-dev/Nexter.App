import type { BotStrategyTemplate, BotSummary } from '@nexter/contracts';
import { Decimal } from 'decimal.js';
import { paramsToForm } from '@/lib/strategy-params';

export type Sort = 'pnl' | 'equity' | 'profitFactor';

export type BotFormState = {
  name: string;
  description: string;
  icon: string | null;
  strategyKey: string;
  strategyParams: Record<string, string>;
  tokenAssetIds: string[];
  budgetUsd: string;
  maxPositions: string;
  positionSizePct: string;
  feeBps: string;
  slippageBps: string;
  maxDailyLossPct: string;
  cooldownMinutes: string;
};

export type BotTokenOption = {
  assetId: string;
  symbol: string;
  name: string;
  chainCode: string;
  logoUrl: string | null;
  outsideGroup: boolean;
};

export type StaticProjection = {
  allocation: number;
  loss: number;
  profit: number;
  lossPct: number;
  profitPct: number;
} | null;

export const sortOptions: Array<{ value: Sort; label: string }> = [
  { value: 'pnl', label: 'По P&L' },
  { value: 'equity', label: 'По капиталу' },
  { value: 'profitFactor', label: 'По профит-фактору' },
];

export const defaultParams: Record<string, unknown> = {};

export function emptyBotForm(
  template?: BotStrategyTemplate,
  defaults?: {
    botDefaultBudgetUsd: string;
    botDefaultMaxPositions: number;
    botDefaultPositionSizePct: number;
    botDefaultFeeBps: number;
    botDefaultSlippageBps: number;
    botDefaultDailyLossPct: number;
    botDefaultCooldownMinutes: number;
  },
): BotFormState {
  return {
    name: '',
    description: '',
    icon: null,
    strategyKey: template?.key ?? 'momentum_breakout',
    strategyParams: paramsToForm(template?.defaultParams ?? defaultParams),
    tokenAssetIds: [],
    budgetUsd: defaults?.botDefaultBudgetUsd ?? '1000',
    maxPositions: String(defaults?.botDefaultMaxPositions ?? 5),
    positionSizePct: String(defaults?.botDefaultPositionSizePct ?? 20),
    feeBps: String(defaults?.botDefaultFeeBps ?? 25),
    slippageBps: String(defaults?.botDefaultSlippageBps ?? 10),
    maxDailyLossPct: String(defaults?.botDefaultDailyLossPct ?? 10),
    cooldownMinutes: String(defaults?.botDefaultCooldownMinutes ?? 15),
  };
}

export function compareBots(a: BotSummary, b: BotSummary, sort: Sort): number {
  if (sort === 'profitFactor') {
    const left = a.stats.profitFactor;
    const right = b.stats.profitFactor;
    if (left === null && right === null) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    return new Decimal(right).comparedTo(left);
  }
  const field = sort === 'pnl' ? 'totalPnlUsd' : 'equityUsd';
  return new Decimal(b.stats[field]).comparedTo(a.stats[field]);
}

export function botPnlTone(bot: BotSummary): string {
  const pnl = Number(bot.periodStats?.realizedPnlUsd ?? bot.stats.totalPnlUsd);
  if (!Number.isFinite(pnl) || pnl === 0) return '';
  return pnl > 0 ? 'border-emerald-200 bg-emerald-50/40' : 'border-red-200 bg-red-50/40';
}
