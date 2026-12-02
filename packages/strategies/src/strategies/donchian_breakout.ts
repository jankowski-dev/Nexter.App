import { z } from 'zod';
import { defineStrategy } from '../define-strategy';
import { buy, dec, hold, sell } from '../types';
import { rollingHighBefore, rollingLow } from '../indicators';

const donchianParamsSchema = z.object({
  channelPeriod: z.number().int().min(5).max(200).default(20),
  exitPeriod: z.number().int().min(3).max(100).default(10),
  breakoutBufferPct: z.number().min(0).max(5).default(0.2),
  takeProfitPct: z.number().min(0.1).max(100).default(10),
  stopLossPct: z.number().min(0.1).max(50).default(5),
});

export const donchianBreakout = defineStrategy({
  key: 'donchian_breakout',
  version: 1,
  icon: 'channel',
  kind: 'system',
  name: 'Пробой канала Дончиана',
  description:
    'Покупает пробой максимума за выбранное окно и выходит при пробое нижнего канала или по TP/SL.',
  guide:
    'Стратегия строит канал по закрытиям: вход — когда цена закрывается выше максимума предыдущих N свечей с небольшим буфером. В позиции она держит её до противоположного канала, тейк-профита или стоп-лосса. Это чистый trend-following без SMA и 24-часового импульса, поэтому он ловит начало движения иначе, чем momentum_breakout.',
  bestFor:
    'Сильные направленные движения, выход из длинной консолидации, тренды с последовательными максимумами.',
  risks:
    'В боковике даёт ложные пробои и быстро накапливает убытки. Вход происходит после движения, а разворот канала иногда запаздывает.',
  paramFields: [
    { key: 'channelPeriod', label: 'Окно канала', min: 5, max: 200, step: 1, integer: true },
    { key: 'exitPeriod', label: 'Окно выхода', min: 3, max: 100, step: 1, integer: true },
    {
      key: 'breakoutBufferPct',
      label: 'Буфер пробоя',
      min: 0,
      max: 5,
      step: 0.1,
      unit: '%',
    },
    { key: 'takeProfitPct', label: 'Тейк-профит', min: 0.1, max: 100, step: 0.1, unit: '%' },
    { key: 'stopLossPct', label: 'Стоп-лосс', min: 0.1, max: 50, step: 0.1, unit: '%' },
  ],
  defaultParams: donchianParamsSchema.parse({}),
  parseParams: (value) => donchianParamsSchema.parse(value),
  evaluate: (ctx) => {
    const params = donchianParamsSchema.parse(ctx.params);
    const price = dec(ctx.priceUsd);

    if (ctx.position) {
      const avg = dec(ctx.position.avgCostUsd);
      if (ctx.takeProfitEnabled !== false && price.gte(avg.mul(1 + params.takeProfitPct / 100))) {
        return sell('тейк-профит');
      }
      if (ctx.stopLossEnabled !== false && price.lte(avg.mul(1 - params.stopLossPct / 100))) {
        return sell('стоп-лосс');
      }

      const low = rollingLow(ctx.history, params.exitPeriod);
      if (low && price.lte(low)) return sell('пробой нижнего канала');
      return hold('позиция внутри канала');
    }

    const high = rollingHighBefore(ctx.history, params.channelPeriod);
    if (!high) return hold('недостаточно истории');
    if (price.gt(high.mul(1 + params.breakoutBufferPct / 100))) {
      return buy('пробой верхнего канала');
    }
    return hold('цена внутри канала');
  },
});
