import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import type {
  BotStrategiesResponse,
  SandboxPreset,
  SandboxPresetCreateRequest,
  SandboxPresetListResponse,
  SandboxPresetUpdateRequest,
} from '@nexter/contracts';
import { ConfirmProvider } from '@/lib/confirm';

vi.mock('./sandbox-hooks', () => ({
  useSandboxPresets: vi.fn(),
  useSandboxStrategies: vi.fn(),
  useCreateSandboxPreset: vi.fn(),
  useUpdateSandboxPreset: vi.fn(),
  usePromoteSandboxPreset: vi.fn(),
  useArchiveSandboxPreset: vi.fn(),
}));

import { SandboxV2Library } from './sandbox-v2-presets';
import {
  useArchiveSandboxPreset,
  useCreateSandboxPreset,
  usePromoteSandboxPreset,
  useSandboxPresets,
  useSandboxStrategies,
  useUpdateSandboxPreset,
} from './sandbox-hooks';

const mockedPresets = vi.mocked(useSandboxPresets);
const mockedStrategies = vi.mocked(useSandboxStrategies);
const mockedCreate = vi.mocked(useCreateSandboxPreset);
const mockedUpdate = vi.mocked(useUpdateSandboxPreset);
const mockedPromote = vi.mocked(usePromoteSandboxPreset);
const mockedArchive = vi.mocked(useArchiveSandboxPreset);

function mutation<TVariables>(): UseMutationResult<SandboxPreset, Error, TVariables, unknown> {
  return {
    isPending: false,
    variables: undefined,
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
  } as unknown as UseMutationResult<SandboxPreset, Error, TVariables, unknown>;
}

const preset: SandboxPreset = {
  id: '11111111-1111-4111-8111-111111111111',
  strategyKey: 'momentum_breakout',
  strategyVersion: 1,
  name: 'Импульс BTC/ETH 5-20',
  params: { fastPeriod: 7, slowPeriod: 25 },
  status: 'testing',
  sourceRunId: null,
  promotedAt: null,
  createdAt: '2026-11-24T00:00:00.000Z',
  updatedAt: '2026-11-24T00:00:00.000Z',
};

function renderLibrary(): string {
  return renderToStaticMarkup(
    <ConfirmProvider>
      <SandboxV2Library onBack={vi.fn()} onRunPreset={vi.fn()} />
    </ConfirmProvider>,
  );
}

beforeEach(() => {
  mockedPresets.mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      presets: [
        preset,
        {
          ...preset,
          id: '22222222-2222-4222-8222-222222222222',
          name: 'Старый пресет',
          status: 'archived',
        },
      ],
    },
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<SandboxPresetListResponse, Error>);
  mockedStrategies.mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      data: [
        {
          key: 'momentum_breakout',
          name: 'Импульсный пробой',
          description: 'Покупка импульса',
          guide: 'Гайд',
          bestFor: 'Тренды',
          risks: 'Ложные пробои',
          icon: 'bolt',
          kind: 'system',
          defaultParams: { fastPeriod: 5, slowPeriod: 20 },
          paramFields: [
            {
              key: 'fastPeriod',
              label: 'Быстрая SMA',
              unit: 'бар',
              min: 1,
              max: 100,
              integer: true,
            },
          ],
        },
      ],
    },
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<BotStrategiesResponse, Error>);
  mockedCreate.mockReturnValue(mutation<SandboxPresetCreateRequest>());
  mockedUpdate.mockReturnValue(mutation<{ id: string; body: SandboxPresetUpdateRequest }>());
  mockedPromote.mockReturnValue(mutation<{ id: string; sourceRunId?: string }>());
  mockedArchive.mockReturnValue(mutation<string>());
});

describe('sandbox v2 library', () => {
  it('lists active presets with strategy, params and actions, hiding archive by default', () => {
    const html = renderLibrary();
    expect(html).toContain('Библиотека стратегий');
    expect(html).toContain('Журнал');
    expect(html).toContain('Новый пресет');
    expect(html).toContain('Импульс BTC/ETH 5-20');
    expect(html).toContain('Тестируется');
    expect(html).toContain('Импульсный пробой');
    expect(html).toContain('Быстрая SMA');
    expect(html).toContain('7 бар');
    expect(html).toContain('Прогон');
    expect(html).toContain('Изменить');
    expect(html).toContain('В роботы');
    expect(html).toContain('В архив');
    expect(html).not.toContain('Старый пресет');
  });

  it('shows the empty library state', () => {
    mockedPresets.mockReturnValue({
      isPending: false,
      isError: false,
      data: { presets: [] },
      error: null,
      refetch: vi.fn(),
    } as unknown as UseQueryResult<SandboxPresetListResponse, Error>);
    const html = renderLibrary();
    expect(html).toContain('Пресетов пока нет');
  });

  it('shows a retryable error state', () => {
    mockedPresets.mockReturnValue({
      isPending: false,
      isError: true,
      data: undefined,
      error: new Error('boom'),
      refetch: vi.fn(),
    } as unknown as UseQueryResult<SandboxPresetListResponse, Error>);
    const html = renderLibrary();
    expect(html).toContain('Не удалось загрузить пресеты');
    expect(html).toContain('Повторить');
  });
});
