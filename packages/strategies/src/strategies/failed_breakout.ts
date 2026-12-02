import { z } from 'zod';
import { Decimal } from 'decimal.js';
import { defineStrategy } from '../define-strategy';
import { buy, dec, hold, sell } from '../types';
import { rollingLowBefore } from '../indicators';

const failedBreakoutParamsSchema = z.object({
  lookback: z.number().int().min(10).max(100).default(20),
  breakdownBufferPct: z.number().min(0).max(5).default(0.5),
  takeProfitPct: z.number().min(5).max(30).default(8),
  stopLossPct: z.number().min(1).max(20).default(4),
});

function readBreakdownLevel(state: Record<string, unknown> | undefined): Decimal | null {
  if (!state || typeof state.breakdownLevel !== 'string') return null;
  try {
    const level = dec(state.breakdownLevel);
    return level.gt(0) ? level : null;
  } catch {
    return null;
  }
}

export const failedBreakout = defineStrategy({
  stateful: true,
  key: 'failed_breakout',
  version: 1,
  icon: 'reversal',
  kind: 'system',
  name: 'Неудавшийся пробой',
  description: 'Ждёт ложного пробоя поддержки и покупает возврат цены выше неё.',
  guide:
    'Стратегия запоминает уровень поддержки и ждёт, когда цена закроется ниже него с буфером. Это ещё не вход: если падение продолжится, покупки нет. Вход появляется только при возврате выше пробитого уровня — то есть когда пробой не подтвердился. Выход — по тейк-профиту или стоп-лоссу; состояние сбрасывается после закрытия позиции.',
  bestFor:
    'Боковик, высокая волатильность с ложными проколами, активы с выраженными уровнями поддержки.',
  risks:
    'Если пробой окажется настоящим, стратегия просто не входит — но может пропустить сильное движение. В пиле возможны повторные ложные сигналы и мелкие убытки.',
  paramFields: [
    { key: 'lookback', label: 'Окно поддержки', min: 10, max: 100, step: 1, integer: true },
    {
      key: 'breakdownBufferPct',
      label: 'Буфер пробоя',
      min: 0,
      max: 5,
      step: 0.1,
      unit: '%',
    },
    { key: 'takeProfitPct', label: 'Тейк-профит', min: 5, max: 30, step: 0.1, unit: '%' },
    { key: 'stopLossPct', label: 'Стоп-лосс', min: 1, max: 20, step: 0.1, unit: '%' },
  ],
  defaultParams: failedBreakoutParamsSchema.parse({}),
  parseParams: (value) => failedBreakoutParamsSchema.parse(value),
  evaluate: (ctx) => {
    const params = failedBreakoutParamsSchema.parse(ctx.params);
    const price = dec(ctx.priceUsd);

    if (ctx.position) {
      const avg = dec(ctx.position.avgCostUsd);
      if (ctx.takeProfitEnabled !== false && price.gte(avg.mul(1 + params.takeProfitPct / 100))) {
        return sell('тейк-профит', { breakdownLevel: null });
      }
      if (ctx.stopLossEnabled !== false && price.lte(avg.mul(1 - params.stopLossPct / 100))) {
        return sell('стоп-лосс', { breakdownLevel: null });
      }
      return hold('позиция открыта');
    }

    const remembered = readBreakdownLevel(ctx.state);
    if (remembered && price.gte(remembered)) {
      return buy('возврат после ложного пробоя', { breakdownLevel: null });
    }

    const support = rollingLowBefore(ctx.history, params.lookback);
    if (!support) return hold('недостаточно истории');
    if (price.lt(support.mul(1 - params.breakdownBufferPct / 100))) {
      return hold('пробой поддержки', { breakdownLevel: support.toString() });
    }
    return hold('цена выше поддержки');
  },
});
