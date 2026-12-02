import { z } from 'zod';
import { defineStrategy } from '../define-strategy';
import { buy, dec, hold, sell } from '../types';
import { bollingerBands } from '../indicators';

const bollingerParamsSchema = z.object({
  period: z.number().int().min(10).max(100).default(20),
  stdDev: z.number().min(0.5).max(5).default(2),
  exitAboveMeanPct: z.number().min(0).max(10).default(0.5),
  takeProfitPct: z.number().min(0.1).max(100).default(8),
  stopLossPct: z.number().min(0.1).max(50).default(5),
});

export const bollingerReversion = defineStrategy({
  key: 'bollinger_reversion',
  version: 1,
  icon: 'bands',
  kind: 'system',
  name: 'Возврат к Bollinger',
  description: 'Покупает закрытие ниже нижней полосы Bollinger и продаёт при возврате к средней.',
  guide:
    'Стратегия считает среднюю и стандартное отклонение цены за период. Вход — когда цена закрывается ниже нижней полосы, то есть отклонение стало необычно большим. Выход — при возврате к средней (с небольшим буфером), по тейк-профиту или стоп-лоссу. В отличие от mean_reversion, порог входа адаптируется к волатильности.',
  bestFor:
    'Боковик, здоровые откаты в тренде, ликвидные активы с выраженными возвратами к средней.',
  risks:
    'В сильном падающем тренде цена может долго оставаться ниже нижней полосы; вход против тренда требует дисциплины по стопу.',
  paramFields: [
    { key: 'period', label: 'Период средней', min: 10, max: 100, step: 1, integer: true },
    { key: 'stdDev', label: 'Отклонение', min: 0.5, max: 5, step: 0.1 },
    {
      key: 'exitAboveMeanPct',
      label: 'Выход выше средней',
      min: 0,
      max: 10,
      step: 0.1,
      unit: '%',
    },
    { key: 'takeProfitPct', label: 'Тейк-профит', min: 0.1, max: 100, step: 0.1, unit: '%' },
    { key: 'stopLossPct', label: 'Стоп-лосс', min: 0.1, max: 50, step: 0.1, unit: '%' },
  ],
  defaultParams: bollingerParamsSchema.parse({}),
  parseParams: (value) => bollingerParamsSchema.parse(value),
  evaluate: (ctx) => {
    const params = bollingerParamsSchema.parse(ctx.params);
    const price = dec(ctx.priceUsd);
    const bands = bollingerBands(ctx.history, params.period, params.stdDev);

    if (ctx.position) {
      const avg = dec(ctx.position.avgCostUsd);
      if (ctx.takeProfitEnabled !== false && price.gte(avg.mul(1 + params.takeProfitPct / 100))) {
        return sell('тейк-профит');
      }
      if (ctx.stopLossEnabled !== false && price.lte(avg.mul(1 - params.stopLossPct / 100))) {
        return sell('стоп-лосс');
      }
      if (bands && price.gte(bands.mean.mul(1 + params.exitAboveMeanPct / 100))) {
        return sell('возврат к средней');
      }
      return hold('позиция ниже средней');
    }

    if (!bands) return hold('недостаточно истории');
    if (price.lt(bands.lower)) return buy('ниже нижней полосы');
    return hold('цена внутри полос');
  },
});
