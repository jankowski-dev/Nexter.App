import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import type {
  BotStrategiesResponse,
  SandboxPresetListResponse,
  SandboxReplayDetail,
  SandboxReplayListResponse,
  SandboxTokensResponse,
  SandboxReplayUpdateRequest,
} from '@nexter/contracts';

vi.mock('./sandbox-hooks', () => ({
  useSandboxReplays: vi.fn(),
  useSandboxTokens: vi.fn(),
  useSandboxPresets: vi.fn(),
  useUpdateSandboxReplay: vi.fn(),
  useSandboxStrategies: vi.fn(),
}));

import { SandboxV2Journal } from './sandbox-v2-journal';
import {
  useSandboxPresets,
  useSandboxReplays,
  useSandboxStrategies,
  useSandboxTokens,
  useUpdateSandboxReplay,
} from './sandbox-hooks';
import { sandboxReplaySummaryFixture, sandboxTokenId } from './sandbox-test-fixtures';

const mockedReplays = vi.mocked(useSandboxReplays);
const mockedTokens = vi.mocked(useSandboxTokens);
const mockedPresets = vi.mocked(useSandboxPresets);
const mockedUpdate = vi.mocked(useUpdateSandboxReplay);
const mockedStrategies = vi.mocked(useSandboxStrategies);

function replaysResult(
  state: Partial<UseQueryResult<SandboxReplayListResponse, Error>> = {},
): UseQueryResult<SandboxReplayListResponse, Error> {
  return {
    isPending: false,
    isError: false,
    data: { replays: [], total: 0, limit: 100, offset: 0 },
    error: null,
    refetch: vi.fn(),
    ...state,
  } as unknown as UseQueryResult<SandboxReplayListResponse, Error>;
}
function tokensResult(): UseQueryResult<SandboxTokensResponse, Error> {
  return {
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
  } as unknown as UseQueryResult<SandboxTokensResponse, Error>;
}
function presetsResult(): UseQueryResult<SandboxPresetListResponse, Error> {
  return {
    isPending: false,
    isError: false,
    data: { presets: [] },
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<SandboxPresetListResponse, Error>;
}
function strategiesResult(): UseQueryResult<BotStrategiesResponse, Error> {
  return {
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
          defaultParams: {},
          paramFields: [],
        },
      ],
    },
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<BotStrategiesResponse, Error>;
}

function renderJournal(): string {
  return renderToStaticMarkup(
    <SandboxV2Journal
      onNewReplay={vi.fn()}
      onOpenReplay={vi.fn()}
      onOpenTokens={vi.fn()}
      onOpenLibrary={vi.fn()}
    />,
  );
}

beforeEach(() => {
  mockedReplays.mockReturnValue(replaysResult());
  mockedTokens.mockReturnValue(tokensResult());
  mockedPresets.mockReturnValue(presetsResult());
  mockedStrategies.mockReturnValue(strategiesResult());
  mockedUpdate.mockReturnValue({
    isPending: false,
    variables: undefined,
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
  } as unknown as UseMutationResult<
    SandboxReplayDetail,
    Error,
    { id: string; body: SandboxReplayUpdateRequest },
    unknown
  >);
});

describe('sandbox v2 journal', () => {
  it('renders the journal header, KPIs, filters and empty state', () => {
    const html = renderJournal();
    expect(html).toContain('Журнал экспериментов');
    expect(html).toContain('Библиотека стратегий');
    expect(html).toContain('Новый прогон');
    expect(html).toContain('Всего прогонов');
    expect(html).toContain('Средняя доходность');
    expect(html).toContain('Лучший результат');
    expect(html).toContain('Завершённые');
    expect(html).toContain('В работе');
    expect(html).toContain('Ошибки');
    expect(html).toContain('Избранные');
    expect(html).toContain('Прогонов пока нет');
    expect(html).toContain('ui-card');
    expect(html).toContain('sandbox-v2');
    // Journal workspace polish: header glyph, unified KPI panel and board with toolbar.
    expect(html).toContain('sandbox-v2-head-glyph');
    expect(html).toContain('sandbox-v2-journal-stats');
    expect(html).toContain('sandbox-v2-journal-board');
    expect(html).toContain('История экспериментов');
    expect(html).toContain('Показано 0 из 0');
  });

  it('shows loading KPIs without crashing while replay history is pending', () => {
    mockedReplays.mockReturnValue(replaysResult({ isPending: true, data: undefined }));
    const html = renderJournal();
    expect(html).toContain('Журнал экспериментов');
    expect(html).toContain('Загрузка');
    expect(html).toContain('ui-card');
  });

  it('shows a Russian error with retry', () => {
    mockedReplays.mockReturnValue(
      replaysResult({ isError: true, error: new Error('boom'), data: undefined }),
    );
    const html = renderJournal();
    expect(html).toContain('Не удалось загрузить прогоны песочницы');
    expect(html).toContain('Повторить');
  });

  it('renders completed, active, failed rows with metrics and hides archived by default', () => {
    mockedReplays.mockReturnValue(
      replaysResult({
        data: {
          replays: [
            sandboxReplaySummaryFixture({
              id: '11111111-1111-4111-8111-111111111111',
              name: 'Импульс BTC · 90д',
              strategyKey: 'momentum_breakout',
              strategyVersion: 1,
              favorite: true,
              verdict: 'promising',
            }),
            sandboxReplaySummaryFixture({
              id: '22222222-2222-4222-8222-222222222222',
              name: 'Очередь LINK',
              status: 'queued',
              startedAt: null,
              finishedAt: null,
              finalEquityUsd: null,
              returnPct: null,
              maxDrawdownPct: null,
            }),
            sandboxReplaySummaryFixture({
              id: '33333333-3333-4333-8333-333333333333',
              name: 'Ошибка POP',
              status: 'failed',
              error: 'Недостаточно свечей 1h',
              finalEquityUsd: null,
              returnPct: null,
              maxDrawdownPct: null,
            }),
            sandboxReplaySummaryFixture({
              id: '44444444-4444-4444-8444-444444444444',
              name: 'Старый архив',
              archivedAt: '2026-11-25T00:00:00.000Z',
            }),
          ],
          total: 4,
          limit: 100,
          offset: 0,
        },
      }),
    );
    const html = renderJournal();
    expect(html).toContain('Импульс BTC · 90д');
    expect(html).toContain('Импульсный пробой');
    expect(html).toContain('AAA');
    expect(html).toContain('Завершён');
    expect(html).toContain('В очереди');
    expect(html).toContain('Ошибка');
    expect(html).toContain('Недостаточно свечей 1h');
    expect(html).toContain('В избранное');
    expect(html).toContain('Перспективный');
    expect(html).toContain('+4,20%');
    expect(html).not.toContain('Старый архив');
    expect(html).toContain('sandbox-v2-run');
  });
});
