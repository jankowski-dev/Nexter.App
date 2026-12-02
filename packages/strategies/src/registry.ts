export { adaptiveRegime } from './strategies/adaptive_regime';
export { bollingerReversion } from './strategies/bollinger_reversion';
export { crashProtectedGrid } from './strategies/crash_protected_grid';
export { dailyAverage } from './strategies/daily_average';
export { dcaDip } from './strategies/dca_dip';
export { donchianBreakout } from './strategies/donchian_breakout';
export { failedBreakout } from './strategies/failed_breakout';
export { gridRange } from './strategies/grid_range';
export { meanReversion } from './strategies/mean_reversion';
export { momentumBreakout } from './strategies/momentum_breakout';
export { squeezeBreakout } from './strategies/squeeze_breakout';
export { staticLimit } from './strategies/static_limit';
export { trailingStop } from './strategies/trailing_stop';
export { trendPullback } from './strategies/trend_pullback';

import { adaptiveRegime } from './strategies/adaptive_regime';
import { bollingerReversion } from './strategies/bollinger_reversion';
import { crashProtectedGrid } from './strategies/crash_protected_grid';
import { dailyAverage } from './strategies/daily_average';
import { dcaDip } from './strategies/dca_dip';
import { donchianBreakout } from './strategies/donchian_breakout';
import { failedBreakout } from './strategies/failed_breakout';
import { gridRange } from './strategies/grid_range';
import { meanReversion } from './strategies/mean_reversion';
import { momentumBreakout } from './strategies/momentum_breakout';
import { squeezeBreakout } from './strategies/squeeze_breakout';
import { staticLimit } from './strategies/static_limit';
import { trailingStop } from './strategies/trailing_stop';
import { trendPullback } from './strategies/trend_pullback';
import type { StrategyDefinition } from './types';

export const strategyDefinitions: readonly StrategyDefinition[] = [
  momentumBreakout,
  meanReversion,
  gridRange,
  trendPullback,
  dcaDip,
  trailingStop,
  crashProtectedGrid,
  donchianBreakout,
  bollingerReversion,
  squeezeBreakout,
  failedBreakout,
  dailyAverage,
  adaptiveRegime,
  staticLimit,
];

const seen = new Set<string>();
for (const definition of strategyDefinitions) {
  if (seen.has(definition.key)) throw new Error(`Duplicate strategy key "${definition.key}"`);
  seen.add(definition.key);
}

export const strategyByKey = new Map(
  strategyDefinitions.map((definition) => [definition.key, definition]),
);

export function strategyTemplates() {
  return strategyDefinitions.map((definition) => ({
    key: definition.key,
    name: definition.name,
    description: definition.description,
    guide: definition.guide,
    bestFor: definition.bestFor,
    risks: definition.risks,
    icon: definition.icon,
    kind: definition.kind,
    defaultParams: definition.defaultParams,
    paramFields: definition.paramFields,
  }));
}
