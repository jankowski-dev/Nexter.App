import type { Timestamp } from '../types';
import type { ReasonCode } from './reason-codes';

export type StrategyKey = string;

export interface PortfolioPosition {
  readonly tokenId: string;
  readonly strategyKey: StrategyKey;
  readonly strategyVersion: number;
  readonly amount: string;
  readonly avgCostUsd: string;
  readonly marketPriceUsd: string;
  readonly marketValueUsd: string;
  readonly openedAt: Timestamp;
  readonly stopLossPct: string | null;
  readonly takeProfitPct: string | null;
}

export interface PortfolioSnapshot {
  readonly equityUsd: string;
  readonly cashUsd: string;
  readonly dayStartEquityUsd: string;
  readonly peakEquityUsd: string;
  readonly positions: readonly PortfolioPosition[];
}

export interface OrderIntent {
  readonly intentId: string;
  readonly tokenId: string;
  readonly side: 'buy' | 'sell';
  readonly strategyKey: StrategyKey;
  readonly strategyVersion: number;
  readonly reasonCode: ReasonCode;
  readonly sizeUsd: string;
  readonly amount: string | null;
  readonly stopLossPct: string | null;
  readonly takeProfitPct: string | null;
  readonly decisionPriceUsd: string;
  readonly clockTime: Timestamp;
}

export interface TrendPullbackParams {
  readonly fastPeriod: number;
  readonly slowPeriod: number;
  readonly pullbackPct: number;
  readonly atrStopMult: number;
  readonly trailActivationPct: number;
  readonly trailPct: number;
}

export interface RangeReversionParams {
  readonly lookback: number;
  readonly bandAtrMult: number;
  readonly stopAtrMult: number;
}

export interface RecoveryParams {
  readonly fastPeriod: number;
  readonly confirmBars: number;
  readonly stopPct: number;
  readonly riskWeight: number;
}

export interface StrategySettings {
  readonly trendPullback: TrendPullbackParams;
  readonly rangeReversion: RangeReversionParams;
  readonly recovery: RecoveryParams;
}

export interface RegimeSettings {
  readonly fastHours: number;
  readonly slowHours: number;
  readonly longHours: number;
  readonly atrPeriod: number;
  readonly rangeWindowHours: number;
  readonly liquidityWindowHours: number;
  readonly trendSpreadPct: number;
  readonly trendMaxAtrPct: number;
  readonly rangeSpreadPct: number;
  readonly rangeMaxAtrPct: number;
  readonly crashDrawdownPct: number;
  readonly crashAtrPct: number;
  readonly recoveryConfirmBars: number;
  readonly regimeDwellBars: number;
  readonly minLiquidityUsd: string;
}

export interface SandboxDecisionSettings {
  readonly timeframe: string;
  readonly maxPositions: number;
  readonly maxTokenExposurePct: number;
  readonly maxStrategyExposurePct: number;
  readonly cashBufferPct: number;
  readonly dailyLossLimitPct: number;
  readonly maxDrawdownPct: number;
  readonly perTradeRiskPct: number;
  readonly minOrderUsd: string;
  readonly liquidityCapPct: number;
  readonly defaultStopPct: number;
  readonly regime: RegimeSettings;
  readonly strategies: StrategySettings;
}
