import { z } from 'zod';
import { defineStrategy } from '../define-strategy';
import { buy, dec, hold, sell } from '../types';
import { bollingerBands } from '../indicators';

const squeezeParamsSchema = z.object({
  period: z.number().int().min(10).max(100).default(20),
  stdDev: z.number().min(1).max(4).default(2),
  squeezeThresholdPct: z.number().min(0.5).max(10).default(2),
  breakoutBufferPct: z.number().min(0).max(5).default(0.2),
  takeProfitPct: z.number().min(5).max(50).default(12),
  stopLossPct: z.number().min(1).max(20).default(5),
});

export const squeezeBreakout = defineStrategy({
  key: 'squeeze_breakout',
  version: 1,
  icon: 'squeeze',
  kind: 'system',
  name: 'Выход из сжатия',
  description: 'Ждёт сжатия полос Bollinger и покупает пробой верхней полосы после него.',
  guide:
    'Стратегия измеряет ширину полос Bollinger относительно средней. Когда ширина падает ниже порога, рынок находится в сжатии — обычно перед движением. Вход происходит только при пробое верхней полосы с буфером; выход — при возврате под среднюю, по тейк-профиту или стоп-лоссу. Это попытка поймать начало движения, а не уже состоявшийся тренд.',
  bestFor:
    'Переход от боковика к тренду, периоды низкой волатильности с последующим расширением диапазона.',
  risks:
    'Ложные пробои после сжатия; на тонких рынках ширина полос может искажаться одной сделкой. Требует дисциплины по стопу.',
  paramFields: [
    { key: 'period', label: 'Период полос', min: 10, max: 100, step: 1, integer: true },
    { key: 'stdDev', label: 'Отклонение', min: 1, max: 4, step: 0.1 },
    {
      key: 'squeezeThresholdPct',
      label: 'Порог сжатия',
      min: 0.5,
      max: 10,
      step: 0.1,
      unit: '%',
    },
    {
      key: 'breakoutBufferPct',
      label: 'Буфер пробоя',
      min: 0,
      max: 5,
      step: 0.1,
      unit: '%',
    },
    { key: 'takeProfitPct', label: 'Тейк-профит', min: 5, max: 50, step: 0.1, unit: '%' },
    { key: 'stopLossPct', label: 'Стоп-лосс', min: 1, max: 20, step: 0.1, unit: '%' },
  ],
  defaultParams: squeezeParamsSchema.parse({}),
  parseParams: (value) => squeezeParamsSchema.parse(value),
  evaluate: (ctx) => {
    const params = squeezeParamsSchema.parse(ctx.params);
    const price = dec(ctx.priceUsd);
    const bands = bollingerBands(ctx.history.slice(0, -1), params.period, params.stdDev);

    if (ctx.position) {
      const avg = dec(ctx.position.avgCostUsd);
      if (ctx.takeProfitEnabled !== false && price.gte(avg.mul(1 + params.takeProfitPct / 100))) {
        return sell('тейк-профит');
      }
      if (ctx.stopLossEnabled !== false && price.lte(avg.mul(1 - params.stopLossPct / 100))) {
        return sell('стоп-лосс');
      }
      if (bands && price.lt(bands.mean)) return sell('возврат под среднюю');
      return hold('позиция выше средней');
    }

    if (!bands) return hold('недостаточно истории');
    if (bands.bandwidthPct.gt(params.squeezeThresholdPct)) return hold('нет сжатия');
    if (price.gt(bands.upper.mul(1 + params.breakoutBufferPct / 100))) {
      return buy('выход из сжатия');
    }
    return hold('сжатие без пробоя');
  },
});
