import { describe, expect, it } from 'vitest';
import type { BotStrategyTemplate, SandboxPreset, SandboxReplaySummary } from '@nexter/contracts';
import {
  sandboxV2ExitReasonLabel,
  sandboxV2FilterReplays,
  sandboxV2HashForScreen,
  sandboxV2JournalCounts,
  sandboxV2JournalKpis,
  sandboxV2PresetParamEntries,
  sandboxV2PresetValues,
  sandboxV2RepeatPreset,
  sandboxV2RepeatValues,
  sandboxV2ReportSections,
  sandboxV2RouteFromHash,
  sandboxV2StrategyParamEntries,
  sandboxV2ValidationStep,
} from './sandbox-v2-helpers';
import { sandboxReplayFormDefaults, validateSandboxReplayForm } from './sandbox-replay-form';
import {
  sandboxReplayDetailFixture,
  sandboxReplaySummaryFixture,
  sandboxTokenId,
} from './sandbox-test-fixtures';

const template: BotStrategyTemplate = {
  key: 'momentum_breakout',
  name: 'Импульсный пробой',
  description: 'Покупка импульса',
  guide: 'Покупает импульс.',
  bestFor: 'Тренды',
  risks: 'Ложные пробои',
  icon: 'bolt',
  kind: 'system',
  defaultParams: { fastPeriod: 5, slowPeriod: 20, takeProfitPct: 5, useTrailing: false },
  paramFields: [
    { key: 'fastPeriod', label: 'Быстрая SMA', unit: 'бар', min: 1, max: 100, integer: true },
    { key: 'takeProfitPct', label: 'Тейк-профит', unit: '%', min: 0, max: 100 },
    { key: 'useTrailing', label: 'Трейлинг', type: 'boolean' },
  ],
};

function replay(overrides: Partial<SandboxReplaySummary>): SandboxReplaySummary {
  return sandboxReplaySummaryFixture(overrides);
}

describe('sandbox v2 helpers', () => {
  it('routes sandbox sub-screens through URL hashes for back/forward navigation', () => {
    expect(sandboxV2RouteFromHash(undefined)).toEqual({ screen: 'journal', replayId: null });
    expect(sandboxV2RouteFromHash('')).toEqual({ screen: 'journal', replayId: null });
    expect(sandboxV2RouteFromHash('#journal')).toEqual({ screen: 'journal', replayId: null });
    expect(sandboxV2RouteFromHash('#strategies')).toEqual({
      screen: 'library',
      replayId: null,
    });
    expect(sandboxV2RouteFromHash('#library')).toEqual({ screen: 'library', replayId: null });
    expect(sandboxV2RouteFromHash('#wizard')).toEqual({ screen: 'wizard', replayId: null });
    expect(sandboxV2RouteFromHash('#tokens')).toEqual({ screen: 'tokens', replayId: null });
    expect(sandboxV2RouteFromHash('#report/replay-1')).toEqual({
      screen: 'report',
      replayId: 'replay-1',
    });
    expect(sandboxV2RouteFromHash('#report')).toEqual({ screen: 'journal', replayId: null });
    expect(sandboxV2RouteFromHash('#unknown')).toEqual({ screen: 'journal', replayId: null });
    expect(sandboxV2HashForScreen('journal')).toBe('#journal');
    expect(sandboxV2HashForScreen('library')).toBe('#strategies');
    expect(sandboxV2HashForScreen('wizard')).toBe('#wizard');
    expect(sandboxV2HashForScreen('tokens')).toBe('#tokens');
    expect(sandboxV2HashForScreen('report', 'replay-1')).toBe('#report/replay-1');
    for (const screen of ['journal', 'library', 'wizard', 'tokens'] as const) {
      expect(sandboxV2RouteFromHash(sandboxV2HashForScreen(screen)).screen).toBe(screen);
    }
  });

  it('filters archived, status groups, favorites and search', () => {
    const replays = [
      replay({
        id: 'a',
        name: 'Импульс BTC',
        status: 'completed',
        tokenKeys: [sandboxTokenId],
        returnPct: '4.20',
        finishedAt: '2026-11-24T00:02:00.000Z',
      }),
      replay({
        id: 'b',
        name: 'Очередь LINK',
        status: 'queued',
        strategyKey: 'dca_dip',
        tokenKeys: ['binance:BTCUSDT'],
        returnPct: null,
        maxDrawdownPct: null,
        finalEquityUsd: null,
        finishedAt: null,
        favorite: true,
      }),
      replay({
        id: 'c',
        name: 'Ошибка POP',
        status: 'failed',
        tokenKeys: ['binance:ETHUSDT'],
        returnPct: null,
        maxDrawdownPct: null,
        finishedAt: null,
        error: 'Нет свечей',
      }),
      replay({
        id: 'd',
        name: 'Архив',
        status: 'completed',
        archivedAt: '2026-11-25T00:00:00.000Z',
      }),
      replay({
        id: 'e',
        name: 'Отменён',
        status: 'cancelled',
        tokenKeys: ['binance:ETHUSDT'],
        returnPct: null,
        maxDrawdownPct: null,
        finishedAt: null,
      }),
    ];
    const common = { search: '', sort: 'new' as const, includeArchived: false };

    expect(sandboxV2FilterReplays(replays, { ...common, filter: 'all' }).map((r) => r.id)).toEqual([
      'a',
      'b',
      'c',
      'e',
    ]);
    expect(
      sandboxV2FilterReplays(replays, { ...common, filter: 'completed' }).map((r) => r.id),
    ).toEqual(['a']);
    expect(
      sandboxV2FilterReplays(replays, { ...common, filter: 'active' }).map((r) => r.id),
    ).toEqual(['b']);
    expect(
      sandboxV2FilterReplays(replays, { ...common, filter: 'failed' }).map((r) => r.id),
    ).toEqual(['c', 'e']);
    expect(
      sandboxV2FilterReplays(replays, { ...common, filter: 'favorites' }).map((r) => r.id),
    ).toEqual(['b']);
    expect(
      sandboxV2FilterReplays(replays, { ...common, filter: 'all', includeArchived: true }).map(
        (r) => r.id,
      ),
    ).toContain('d');
    expect(
      sandboxV2FilterReplays(replays, { ...common, filter: 'all', search: 'btc' }).map((r) => r.id),
    ).toEqual(['a', 'b']);
    expect(
      sandboxV2FilterReplays(replays, {
        ...common,
        filter: 'all',
        search: 'alpha',
        symbolByKey: new Map([[sandboxTokenId, 'ALPHA']]),
      }).map((r) => r.id),
    ).toEqual(['a']);
    expect(
      sandboxV2FilterReplays(replays, { ...common, filter: 'all', search: 'dca_dip' }).map(
        (r) => r.id,
      ),
    ).toEqual(['b']);
  });

  it('sorts completed runs by return and drawdown with active runs last', () => {
    const replays = [
      replay({ id: 'a', status: 'completed', returnPct: '4.20', maxDrawdownPct: '3.52' }),
      replay({
        id: 'b',
        status: 'queued',
        returnPct: null,
        maxDrawdownPct: null,
        finishedAt: '2026-11-24T05:00:00.000Z',
      }),
      replay({
        id: 'c',
        status: 'completed',
        returnPct: '12.50',
        maxDrawdownPct: '9.10',
        finishedAt: '2026-11-23T00:00:00.000Z',
      }),
    ];
    const base = { filter: 'all' as const, search: '', includeArchived: false };
    expect(sandboxV2FilterReplays(replays, { ...base, sort: 'return' }).map((r) => r.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
    expect(sandboxV2FilterReplays(replays, { ...base, sort: 'drawdown' }).map((r) => r.id)).toEqual(
      ['a', 'c', 'b'],
    );
    expect(sandboxV2FilterReplays(replays, { ...base, sort: 'new' }).map((r) => r.id)).toEqual([
      'b',
      'a',
      'c',
    ]);
  });

  it('computes journal counts and KPI values without archived runs', () => {
    const replays = [
      replay({ id: 'a', status: 'completed', returnPct: '4.20' }),
      replay({ id: 'b', status: 'completed', returnPct: '12.50', favorite: true }),
      replay({ id: 'c', status: 'running', returnPct: null, finishedAt: null }),
      replay({ id: 'd', status: 'failed', returnPct: null, finishedAt: null }),
      replay({
        id: 'e',
        status: 'completed',
        returnPct: '-2.00',
        archivedAt: '2026-11-25T00:00:00.000Z',
      }),
    ];
    expect(sandboxV2JournalCounts(replays, false)).toEqual({
      all: 4,
      completed: 2,
      active: 1,
      failed: 1,
      favorites: 1,
    });
    expect(sandboxV2JournalCounts(replays, true)).toEqual({
      all: 5,
      completed: 3,
      active: 1,
      failed: 1,
      favorites: 1,
    });
    const kpis = sandboxV2JournalKpis(replays);
    expect(kpis.total).toBe(4);
    expect(kpis.archived).toBe(1);
    expect(kpis.active).toBe(1);
    expect(kpis.avgReturnPct).toBeCloseTo(8.35, 2);
    expect(kpis.bestReturnPct).toBeCloseTo(12.5, 2);
  });

  it('maps a replay detail to repeat form values', () => {
    const detail = sandboxReplayDetailFixture({
      name: 'Очень длинное имя эксперимента, которое не поместится в лимит',
      strategyKey: 'momentum_breakout',
      strategyParams: { fastPeriod: 8, slowPeriod: 30 },
      periodDays: 90,
      initialCapitalUsd: '2500.00',
      tokenKeys: [sandboxTokenId],
      settings: {
        ...sandboxReplayDetailFixture().settings,
        maxPositions: 3,
        maxTokenExposurePct: 15,
        cashBufferPct: 12,
        minOrderUsd: '25',
      },
      paper: {
        ...sandboxReplayDetailFixture().paper,
        feeBps: 40,
        slippageBps: 20,
        liquidityCapPct: 2,
        cooldownHoursAfterStop: 12,
      },
    });
    const values = sandboxV2RepeatValues(detail, [template]);
    expect(values.name.length).toBeLessThanOrEqual(80);
    expect(values.name).toBe(
      'Очень длинное имя эксперимента, которое не поместится в лимит · повтор',
    );
    expect(values.periodDays).toBe(90);
    expect(values.initialCapitalUsd).toBe('2500.00');
    expect(values.tokenKeys).toEqual([sandboxTokenId]);
    expect(values.strategyParams).toEqual({ fastPeriod: '8', slowPeriod: '30' });
    expect(values.maxPositions).toBe('3');
    expect(values.maxTokenExposurePct).toBe('15');
    expect(values.cashBufferPct).toBe('12');
    expect(values.minOrderUsd).toBe('25');
    expect(values.feeBps).toBe('40');
    expect(values.slippageBps).toBe('20');
    expect(values.liquidityCapPct).toBe('2');
    expect(values.cooldownHoursAfterStop).toBe('12');
  });

  it('falls back to template defaults when repeat params are absent', () => {
    const detail = sandboxReplayDetailFixture({ strategyParams: null, periodDays: 45 });
    const values = sandboxV2RepeatValues(detail, [template]);
    expect(values.strategyParams).toEqual({
      fastPeriod: '5',
      slowPeriod: '20',
      takeProfitPct: '5',
      useTrailing: 'false',
    });
    expect(values.periodDays).toBe(180);
  });

  it('maps a preset to wizard values and formats parameter entries', () => {
    const preset: SandboxPreset = {
      id: '11111111-1111-4111-8111-111111111111',
      strategyKey: 'momentum_breakout',
      strategyVersion: 1,
      name: 'Импульс BTC',
      params: { fastPeriod: 7, slowPeriod: 25, takeProfitPct: 6, useTrailing: true },
      status: 'testing',
      sourceRunId: null,
      promotedAt: null,
      createdAt: '2026-11-24T00:00:00.000Z',
      updatedAt: '2026-11-24T00:00:00.000Z',
    };
    expect(sandboxV2PresetValues(preset, template)).toEqual({
      name: 'Импульс BTC · прогон',
      strategyKey: 'momentum_breakout',
      strategyParams: {
        fastPeriod: '7',
        slowPeriod: '25',
        takeProfitPct: '6',
        useTrailing: 'true',
      },
    });
    expect(sandboxV2PresetParamEntries(preset, template)).toEqual([
      { key: 'fastPeriod', label: 'Быстрая SMA', value: '7 бар' },
      { key: 'takeProfitPct', label: 'Тейк-профит', value: '6 %' },
      { key: 'useTrailing', label: 'Трейлинг', value: 'Да' },
    ]);
    expect(sandboxV2StrategyParamEntries(template, { fastPeriod: 8, slowPeriod: 30 })).toEqual([
      { key: 'fastPeriod', label: 'Быстрая SMA', value: '8 бар' },
      { key: 'takeProfitPct', label: 'Тейк-профит', value: '5 %' },
      { key: 'useTrailing', label: 'Трейлинг', value: 'Нет' },
    ]);
  });

  it('lists the report sections in the approved order', () => {
    expect(sandboxV2ReportSections.map((section) => section.label)).toEqual([
      'Сводка',
      'Карта действий',
      'Позиции',
      'Сделки',
      'Журнал интентов',
      'Контрфакты',
      'Конфиг',
    ]);
  });

  it('routes validation messages to the wizard step that owns the field', () => {
    expect(sandboxV2ValidationStep('Экспозиция на токен: допустимо от 0 до 100.')).toBe(4);
    expect(sandboxV2ValidationStep('Максимум позиций: нужно целое число.')).toBe(4);
    expect(sandboxV2ValidationStep('Минимальный ордер: укажите неотрицательную сумму USD.')).toBe(
      4,
    );
    expect(sandboxV2ValidationStep('Выберите хотя бы один токен.')).toBe(2);
    expect(sandboxV2ValidationStep('Для прогона выберите не больше 3 токенов.')).toBe(2);
    expect(sandboxV2ValidationStep('Название запуска не длиннее 80 символов.')).toBe(3);
    expect(sandboxV2ValidationStep('Начальный капитал должен быть больше нуля.')).toBe(3);
    expect(sandboxV2ValidationStep('Период прогона: 30, 90 или 180 дней.')).toBe(3);
    expect(sandboxV2ValidationStep('Выберите стратегию прогона.')).toBe(1);

    const invalidExposure = validateSandboxReplayForm({
      ...sandboxReplayFormDefaults(),
      name: 'Проверка',
      initialCapitalUsd: '500',
      tokenKeys: [sandboxTokenId],
      maxTokenExposurePct: '999',
    });
    expect(invalidExposure).toHaveLength(1);
    expect(invalidExposure.map(sandboxV2ValidationStep)).toEqual([4]);

    const missingTokens = validateSandboxReplayForm({
      ...sandboxReplayFormDefaults(),
      name: 'Проверка',
      initialCapitalUsd: '500',
      tokenKeys: [],
    });
    expect(missingTokens.map(sandboxV2ValidationStep)).toEqual([2]);
  });

  it('maps trade exit reason codes to readable Russian labels with a raw-code fallback', () => {
    expect(sandboxV2ExitReasonLabel('STRATEGY_SIGNAL_SELL')).toBe('Сигнал стратегии');
    expect(sandboxV2ExitReasonLabel('TREND_PULLBACK_TRAIL')).toBe('Трейлинг-стоп');
    expect(sandboxV2ExitReasonLabel('CUSTOM_EXIT_CODE')).toBe('CUSTOM_EXIT_CODE');
    expect(sandboxV2ExitReasonLabel(null)).toBe('—');
  });

  it('keeps the preset link when repeating a replay created from a preset', () => {
    const preset: SandboxPreset = {
      id: '11111111-1111-4111-8111-111111111111',
      strategyKey: 'momentum_breakout',
      strategyVersion: 1,
      name: 'Импульс BTC',
      params: {},
      status: 'testing',
      sourceRunId: null,
      promotedAt: null,
      createdAt: '2026-11-24T00:00:00.000Z',
      updatedAt: '2026-11-24T00:00:00.000Z',
    };
    const linked = sandboxReplayDetailFixture({ presetId: preset.id });
    expect(sandboxV2RepeatPreset(linked, [preset])).toEqual({
      id: preset.id,
      name: 'Импульс BTC',
    });
    expect(sandboxV2RepeatPreset(linked, [])).toEqual({ id: preset.id, name: null });
    expect(sandboxV2RepeatPreset(sandboxReplayDetailFixture({ presetId: null }), [preset])).toBe(
      null,
    );
  });
});
