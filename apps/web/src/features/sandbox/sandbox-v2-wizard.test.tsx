import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import type {
  BotStrategiesResponse,
  SandboxCoverageResponse,
  SandboxPreset,
  SandboxPresetCreateRequest,
  SandboxPresetListResponse,
  SandboxPresetUpdateRequest,
  SandboxReplayDetail,
  SandboxReplayPreflightResponse,
  SandboxTokensResponse,
  SandboxReplayCreateRequest,
} from '@nexter/contracts';
import { ConfirmProvider } from '@/lib/confirm';

vi.mock('./sandbox-hooks', () => ({
  useSandboxStrategies: vi.fn(),
  useSandboxTokens: vi.fn(),
  useSandboxCoverage: vi.fn(),
  useSandboxPresets: vi.fn(),
  useSandboxReplayPreflight: vi.fn(),
  useCreateSandboxReplay: vi.fn(),
  useCreateSandboxPreset: vi.fn(),
  useUpdateSandboxPreset: vi.fn(),
  usePromoteSandboxPreset: vi.fn(),
  useArchiveSandboxPreset: vi.fn(),
}));

import { SandboxV2Wizard } from './sandbox-v2-wizard';
import {
  useCreateSandboxPreset,
  useCreateSandboxReplay,
  useSandboxCoverage,
  useSandboxPresets,
  useSandboxReplayPreflight,
  useSandboxStrategies,
  useSandboxTokens,
  useUpdateSandboxPreset,
} from './sandbox-hooks';
import { sandboxReplayFormDefaults, type SandboxReplayFormValues } from './sandbox-replay-form';
import { sandboxTokenId, sandboxReplayPreflightFixture } from './sandbox-test-fixtures';

const mockedStrategies = vi.mocked(useSandboxStrategies);
const mockedTokens = vi.mocked(useSandboxTokens);
const mockedCoverage = vi.mocked(useSandboxCoverage);
const mockedPresets = vi.mocked(useSandboxPresets);
const mockedPreflight = vi.mocked(useSandboxReplayPreflight);
const mockedCreatePrest = vi.mocked(useCreateSandboxPreset);
const mockedUpdatePreset = vi.mocked(useUpdateSandboxPreset);
const mockedCreateReplay = vi.mocked(useCreateSandboxReplay);

const templates: BotStrategiesResponse['data'] = [
  {
    key: 'momentum_breakout',
    name: 'Импульсный пробой',
    description: 'Покупка импульса',
    guide: 'Покупает импульс после консолидации.',
    bestFor: 'Тренды',
    risks: 'Ложные пробои',
    icon: 'bolt',
    kind: 'system',
    defaultParams: { fastPeriod: 5, slowPeriod: 20 },
    paramFields: [
      { key: 'fastPeriod', label: 'Быстрая SMA', unit: 'бар', min: 1, max: 100, integer: true },
      { key: 'slowPeriod', label: 'Медленная SMA', min: 1, max: 200, integer: true },
    ],
  },
  {
    key: 'dca_dip',
    name: 'Докупка на просадке',
    description: 'Усреднение по шагам',
    guide: 'Покупает на просадке от якоря.',
    bestFor: 'Боковик',
    risks: 'Затяжной тренд вниз',
    icon: 'coins',
    kind: 'system',
    defaultParams: { maxAdds: 3 },
    paramFields: [{ key: 'maxAdds', label: 'Макс. докупок', min: 1, max: 10, integer: true }],
  },
];

const preset: SandboxPreset = {
  id: '11111111-1111-4111-8111-111111111111',
  strategyKey: 'momentum_breakout',
  strategyVersion: 1,
  name: 'Импульс BTC/ETH 5-20',
  params: { fastPeriod: 5, slowPeriod: 20 },
  status: 'testing',
  sourceRunId: null,
  promotedAt: null,
  createdAt: '2026-11-24T00:00:00.000Z',
  updatedAt: '2026-11-24T00:00:00.000Z',
};

function mutation<TVariables, TResult>(): UseMutationResult<TResult, Error, TVariables, unknown> {
  return {
    isPending: false,
    variables: undefined,
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
  } as unknown as UseMutationResult<TResult, Error, TVariables, unknown>;
}

function renderWizard(
  step: number,
  values: Partial<SandboxReplayFormValues> = {},
  extra: { presetId?: string | null; presetName?: string | null } = {},
): string {
  const resolved: SandboxReplayFormValues = {
    ...sandboxReplayFormDefaults(),
    ...values,
  };
  return renderToStaticMarkup(
    <ConfirmProvider>
      <SandboxV2Wizard
        values={resolved}
        onChange={vi.fn()}
        step={step}
        onStepChange={vi.fn()}
        presetId={extra.presetId ?? null}
        presetName={extra.presetName ?? null}
        onPresetChange={vi.fn()}
        onOpenTokens={vi.fn()}
        onCancel={vi.fn()}
        onCreated={vi.fn()}
      />
    </ConfirmProvider>,
  );
}

beforeEach(() => {
  mockedStrategies.mockReturnValue({
    isPending: false,
    isError: false,
    data: { data: templates },
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<BotStrategiesResponse, Error>);
  mockedTokens.mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      tokens: [
        {
          id: '33333333-3333-4333-8333-333333333333',
          tokenKey: sandboxTokenId,
          symbol: 'AAA',
          name: 'Alpha',
          chain: 'bsc',
          contractAddress: '0x1111111111111111111111111111111111111111',
          coingeckoId: null,
          enabled: true,
          createdAt: '2026-11-24T00:00:00.000Z',
          updatedAt: '2026-11-24T00:00:00.000Z',
        },
      ],
    },
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<SandboxTokensResponse, Error>);
  mockedCoverage.mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      tokens: [
        {
          tokenKey: sandboxTokenId,
          timeframe: '1h',
          available: 4320,
          required: 4320,
          firstOpenTime: '2026-05-28T00:00:00.000Z',
          lastOpenTime: '2026-11-24T00:00:00.000Z',
          gaps: 0,
          synthetic: false,
          stale: false,
          status: 'ok',
          warning: null,
        },
      ],
    },
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<SandboxCoverageResponse, Error>);
  mockedPresets.mockReturnValue({
    isPending: false,
    isError: false,
    data: { presets: [preset] },
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<SandboxPresetListResponse, Error>);
  mockedPreflight.mockReturnValue({
    isPending: false,
    isError: false,
    data: sandboxReplayPreflightFixture(),
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<SandboxReplayPreflightResponse, Error>);
  mockedCreatePrest.mockReturnValue(mutation<SandboxPresetCreateRequest, SandboxPreset>());
  mockedUpdatePreset.mockReturnValue(
    mutation<{ id: string; body: SandboxPresetUpdateRequest }, SandboxPreset>(),
  );
  mockedCreateReplay.mockReturnValue(mutation<SandboxReplayCreateRequest, SandboxReplayDetail>());
});

describe('sandbox v2 wizard', () => {
  it('renders step 1 strategy tiles, parameters, presets and passport', () => {
    const html = renderWizard(1, {
      name: 'Импульс BTC · 90д',
      tokenKeys: [sandboxTokenId],
      periodDays: 90,
      strategyParams: { fastPeriod: '5', slowPeriod: '20' },
    });
    expect(html).toContain('Новый эксперимент');
    expect(html).toContain('Журнал');
    expect(html).toContain('Стратегия');
    expect(html).toContain('Токены');
    expect(html).toContain('Период и капитал');
    expect(html).toContain('Издержки и запуск');
    expect(html).toContain('Шаг 1 · Стратегия');
    expect(html).toContain('Импульсный пробой');
    expect(html).toContain('Докупка на просадке');
    expect(html).toContain('Быстрая SMA');
    expect(html).toContain('Что это?');
    expect(html).toContain('Готовые пресеты');
    expect(html).toContain('Импульс BTC/ETH 5-20');
    expect(html).toContain('Паспорт эксперимента');
    expect(html).toContain('Импульс BTC · 90д');
    expect(html).toContain('90 дней');
    expect(html).toContain('Запустить прогон');
    expect(html).toContain('Далее');
    expect(html).toContain('sandbox-v2');
  });

  it('renders step 2 token options, coverage and preflight summary', () => {
    const html = renderWizard(2, {
      name: 'Импульс BTC · 90д',
      tokenKeys: [sandboxTokenId],
      periodDays: 90,
    });
    expect(html).toContain('Шаг 2 · Токены');
    expect(html).toContain('Выбрано: 1 из 3');
    expect(html).toContain('AAA');
    expect(html).toContain('Alpha');
    expect(html).toContain('полная');
    expect(html).toContain('Токены песочницы');
    expect(html).toContain('Данные готовы');
    expect(html).toContain('Далее');
  });

  it('renders step 3 period cards and name/capital fields', () => {
    const html = renderWizard(3, {
      name: 'Импульс BTC · 90д',
      tokenKeys: [sandboxTokenId],
      periodDays: 90,
    });
    expect(html).toContain('Шаг 3 · Период, капитал и название');
    expect(html).toContain('30 дней');
    expect(html).toContain('90 дней');
    expect(html).toContain('180 дней');
    expect(html).toContain('Начальный капитал');
    expect(html).toContain('Импульс BTC · 90д');
    expect(html).toContain('Назад');
  });

  it('renders step 4 settings and partial-window confirmation label', () => {
    const partial = sandboxReplayPreflightFixture({
      status: 'partial',
      warnings: ['AAA: доступно 50 дн. вместо 90'],
      fromTime: '2026-10-01T00:00:00.000Z',
    });
    mockedPreflight.mockReturnValue({
      isPending: false,
      isError: false,
      data: partial,
      error: null,
      refetch: vi.fn(),
    } as unknown as UseQueryResult<SandboxReplayPreflightResponse, Error>);
    const html = renderWizard(4, {
      name: 'Импульс AAA',
      tokenKeys: [sandboxTokenId],
      periodDays: 90,
    });
    expect(html).toContain('Шаг 4 · Издержки и запуск');
    expect(html).toContain('Максимум позиций');
    expect(html).toContain('Комиссия');
    expect(html).toContain('Слиппедж');
    expect(html).toContain('Сбросить настройки');
    expect(html).toContain('История неполная — потребуется подтверждение');
    expect(html).toContain('Проверить и запустить');
  });

  it('keeps the launch disabled when tokens are not selected', () => {
    const html = renderWizard(1);
    expect(html).toContain('Выберите токены для прогона');
    expect(html).toMatch(/data-testid="sandbox-v2-launch"[^>]*disabled/);
  });
});
