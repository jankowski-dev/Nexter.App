import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import type {
  BotStrategiesResponse,
  SandboxReplayChartResponse,
  SandboxReplayDecisionsResponse,
  SandboxReplayDetail,
  SandboxReplayReportResponse,
  SandboxReplayUpdateRequest,
} from '@nexter/contracts';
import { ConfirmProvider } from '@/lib/confirm';

vi.mock('./sandbox-hooks', () => ({
  useSandboxReplay: vi.fn(),
  useSandboxReplayReport: vi.fn(),
  useUpdateSandboxReplay: vi.fn(),
  useCancelSandboxReplay: vi.fn(),
  useArchiveSandboxReplay: vi.fn(),
  useSandboxStrategies: vi.fn(),
  useSandboxReplayChart: vi.fn(),
  useSandboxReplayDecisions: vi.fn(),
}));

import { SandboxV2Report } from './sandbox-v2-report';
import {
  useArchiveSandboxReplay,
  useCancelSandboxReplay,
  useSandboxReplay,
  useSandboxReplayChart,
  useSandboxReplayDecisions,
  useSandboxReplayReport,
  useSandboxStrategies,
  useUpdateSandboxReplay,
} from './sandbox-hooks';
import {
  sandboxReplayDetailFixture,
  sandboxReplayId,
  sandboxReplayReportResponseFixture,
  sandboxTokenId,
} from './sandbox-test-fixtures';
import type { SandboxV2ReportSection } from './sandbox-v2-helpers';

const mockedReplay = vi.mocked(useSandboxReplay);
const mockedReport = vi.mocked(useSandboxReplayReport);
const mockedStrategies = vi.mocked(useSandboxStrategies);
const mockedUpdate = vi.mocked(useUpdateSandboxReplay);
const mockedCancel = vi.mocked(useCancelSandboxReplay);
const mockedArchive = vi.mocked(useArchiveSandboxReplay);
const mockedChart = vi.mocked(useSandboxReplayChart);
const mockedDecisions = vi.mocked(useSandboxReplayDecisions);

function mutation<TVariables, TResult>(): UseMutationResult<TResult, Error, TVariables, unknown> {
  return {
    isPending: false,
    variables: undefined,
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
  } as unknown as UseMutationResult<TResult, Error, TVariables, unknown>;
}

function renderReport(section: SandboxV2ReportSection = 'overview'): string {
  return renderToStaticMarkup(
    <ConfirmProvider>
      <SandboxV2Report
        replayId={sandboxReplayId}
        symbolByKey={new Map([[sandboxTokenId, 'AAA']])}
        onBack={vi.fn()}
        onRepeat={vi.fn()}
        initialSection={section}
      />
    </ConfirmProvider>,
  );
}

beforeEach(() => {
  mockedReplay.mockReturnValue({
    isPending: false,
    isError: false,
    data: sandboxReplayDetailFixture({
      strategyKey: 'trend_pullback',
      strategyVersion: 1,
      strategyParams: { fastPeriod: 24 },
      notes: null,
      verdict: 'promising',
      favorite: true,
    }),
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<SandboxReplayDetail, Error>);
  mockedReport.mockReturnValue({
    isPending: false,
    isError: false,
    data: sandboxReplayReportResponseFixture(),
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<SandboxReplayReportResponse, Error>);
  mockedStrategies.mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      data: [
        {
          key: 'trend_pullback',
          name: 'Откат в тренде',
          description: 'Вход на откате',
          guide: 'Гайд',
          bestFor: 'Тренды',
          risks: 'Разворот',
          icon: 'trend',
          kind: 'system',
          defaultParams: { fastPeriod: 24 },
          paramFields: [
            { key: 'fastPeriod', label: 'Быстрый период', unit: 'бар', min: 1, max: 100 },
          ],
        },
      ],
    },
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<BotStrategiesResponse, Error>);
  mockedUpdate.mockReturnValue(
    mutation<{ id: string; body: SandboxReplayUpdateRequest }, SandboxReplayDetail>(),
  );
  mockedCancel.mockReturnValue(mutation<string, SandboxReplayDetail>());
  mockedArchive.mockReturnValue(mutation<string, SandboxReplayDetail>());
  mockedChart.mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      replayId: sandboxReplayId,
      tokens: [
        {
          tokenId: sandboxTokenId,
          candles: [
            {
              time: Date.parse('2026-11-24T00:00:00.000Z'),
              openUsd: '4.00',
              highUsd: '4.30',
              lowUsd: '3.90',
              closeUsd: '4.20',
            },
            {
              time: Date.parse('2026-11-24T01:00:00.000Z'),
              openUsd: '4.20',
              highUsd: '4.40',
              lowUsd: '4.10',
              closeUsd: '4.30',
            },
          ],
        },
      ],
      actions: [
        {
          id: 'buy-1',
          tokenId: sandboxTokenId,
          time: Date.parse('2026-11-24T00:00:00.000Z'),
          kind: 'buy',
          priceUsd: '4.20',
          amountUsd: '100.00',
          pnlUsd: null,
          reasonCode: 'TREND_PULLBACK_ENTRY',
          reasonText: 'Вход на откате',
          intentId: 'intent-1',
          tradeId: 'trade-1',
        },
      ],
      note: 'Показаны только свечи окна оценки.',
    },
    error: null,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<SandboxReplayChartResponse, Error>);
  mockedDecisions.mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      pages: [
        {
          items: [
            {
              time: Date.parse('2026-11-24T00:00:00.000Z'),
              tokenId: sandboxTokenId,
              strategyKey: 'trend_pullback',
              action: 'hold',
              sizeUsd: null,
              reasonCode: 'WAIT',
              reasonText: 'Ждём сигнал',
            },
          ],
          total: 1,
          limit: 100,
          offset: 0,
        },
      ],
      pageParams: [0],
    },
    hasNextPage: false,
    isFetchingNextPage: false,
    refetch: vi.fn(),
  } as unknown as UseQueryResult<SandboxReplayDecisionsResponse, Error> as never);
});

describe('sandbox v2 report', () => {
  it('renders the completed overview with metrics, breakdowns, note and section navigation', () => {
    const html = renderReport('overview');
    expect(html).toContain('Перспективный');
    expect(html).toContain('Откат в тренде');
    expect(html).toContain('Сверка пройдена');
    expect(html).toContain('historical-paper');
    expect(html).toContain('Доходность к начальному капиталу');
    expect(html).toContain('+4,20%');
    expect(html).toContain('Итоговый капитал');
    expect(html).toContain('Profit factor');
    expect(html).toContain('2,10');
    expect(html).toContain('Win rate');
    expect(html).toContain('50,00%');
    expect(html).toContain('Время в рынке');
    expect(html).toContain('По токенам');
    expect(html).toContain('AAA');
    expect(html).toContain('По стратегии');
    expect(html).toContain('Заметка и вердикт');
    expect(html).toContain('Редактировать');
    for (const label of [
      'Сводка',
      'Карта действий',
      'Позиции',
      'Сделки',
      'Журнал интентов',
      'Контрфакты',
      'Конфиг',
    ]) {
      expect(html).toContain(label);
    }
    // Compact icon-only toolbar: every action keeps an accessible label + title.
    expect(html).toContain('aria-label="Заметка"');
    expect(html).toContain('aria-label="Повторить"');
    expect(html).toContain('aria-label="В архив"');
    expect(html).toContain('aria-label="Скачать PDF"');
    expect(html).toContain('aria-label="Скачать JSON"');
    expect(html).toContain('aria-label="В Файлы PDF"');
    expect(html).toContain('aria-label="В Файлы JSON"');
    expect(html).toContain('sandbox-v2-tool-divider');
    expect(html).not.toContain('sandbox-v2-report-foot');
    expect(html).not.toContain('Готово');
    expect(html).not.toContain('Купить');
    expect(html).not.toContain('Отменить');
    // Report sections are the shared underline Tabs in the top bar, not a sidebar or breadcrumb title.
    expect(html).toContain('sandbox-v2-report-tabs');
    expect(html).toContain('aria-label="Разделы отчёта"');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('ui-tabs');
    expect(html).toContain('ui-tab--active');
    expect(html).not.toContain('sandbox-v2-report-nav');
    expect(html).not.toContain('sandbox-v2-report-layout');
    expect(html).not.toContain('sandbox-v2-report-title');
    // Completed report keeps a visible return control to the runs journal.
    expect(html).toContain('sandbox-v2-report-back');
    expect(html).toContain('К журналу');
    expect(html).toContain('Вернуться к списку прогонов');
    // Overview: compact hero facts + one wide metrics panel (4 headline + 4 secondary metrics).
    expect(html).toContain('sandbox-v2-hero-summary');
    expect(html).toContain('sandbox-v2-hero-facts');
    expect(html).toContain('sandbox-v2-metrics-panel');
    expect(html.match(/sandbox-v2-metric-main/g)).toHaveLength(4);
    expect(html.match(/sandbox-v2-metric-mini(?!-line)/g)).toHaveLength(4);
    expect(html).not.toContain('sandbox-v2-stats-board');
    expect(html).not.toContain('sandbox-v2-metric-card');
    expect(html).toContain('sandbox-v2-panel-glyph');
  });

  it('renders the action chart section with token legend and selected action hint', () => {
    const html = renderReport('chart');
    expect(html).toContain('Карта действий');
    expect(html).toContain('Все решения');
    expect(html).toContain('Покупка');
    expect(html).toContain('Продажа');
    expect(html).toContain('Нажмите на точку на графике');
    expect(html).toContain('Показаны только свечи окна оценки.');
  });

  it('renders positions, trades, intents and counterfactual sections', () => {
    const positions = renderReport('positions');
    expect(positions).toContain('Открытые позиции');
    expect(positions).toContain('Позиции на конец окна оценки');
    expect(positions).toContain('AAA');

    const trades = renderReport('trades');
    expect(trades).toContain('Сделки прогона');
    expect(trades).toContain('TREND_PULLBACK_TRAIL');
    expect(trades).toContain('Трейлинг-стоп');
    // Trades UI: summary strip, filters/search/sort and readable trade row cards.
    expect(trades).toContain('sandbox-v2-trades-summary');
    expect(trades).toContain('sandbox-v2-trade-list');
    expect(trades).toContain('sandbox-v2-trade ');
    expect(trades).toContain('aria-label="Фильтр сделок"');
    expect(trades).toContain('sandbox-v2-trades-filter-wins');
    expect(trades).toContain('aria-label="Поиск сделок"');
    expect(trades).toContain('aria-label="Сортировка сделок"');
    expect(trades).toContain('Итог PL');
    expect(trades).toContain('Показано 1 из 1');
    expect(trades).not.toContain('sandbox-v2-table--wide');

    const intents = renderReport('intents');
    expect(intents).toContain('Журнал интентов');
    expect(intents).toContain('RISK_PASSED');
    expect(intents).toContain('Вход по откату.');

    const counterfactuals = renderReport('counterfactuals');
    expect(counterfactuals).toContain('Контрфактические наблюдения');
    expect(counterfactuals).toContain('Упущенная возможность');
    expect(counterfactuals).toContain('не использовалась в решениях');
  });

  it('renders the config section with parameters, limits and identity hashes', () => {
    const html = renderReport('config');
    expect(html).toContain('Параметры стратегии');
    expect(html).toContain('Быстрый период');
    expect(html).toContain('Лимиты и издержки');
    expect(html).toContain('Конфигурация и идентичность');
    expect(html).toContain('dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd');
    expect(html).toContain('historical-paper');
  });

  it('shows queued state with cancel available and no report sections', () => {
    mockedReplay.mockReturnValue({
      isPending: false,
      isError: false,
      data: sandboxReplayDetailFixture({
        status: 'queued',
        startedAt: null,
        finishedAt: null,
        finalEquityUsd: null,
        returnPct: null,
        maxDrawdownPct: null,
        strategyKey: 'trend_pullback',
      }),
      error: null,
      refetch: vi.fn(),
    } as unknown as UseQueryResult<SandboxReplayDetail, Error>);
    const html = renderReport('overview');
    expect(html).toContain('Прогон ждёт свободный worker');
    expect(html).toContain('В очереди');
    expect(html).toContain('Отменить');
    expect(html).not.toContain('В Файлы PDF');
    expect(html).not.toContain('Сводка');
  });

  it('shows failed state with persisted error and archive action', () => {
    mockedReplay.mockReturnValue({
      isPending: false,
      isError: false,
      data: sandboxReplayDetailFixture({
        status: 'failed',
        error: 'Не удалось прочитать сохранённые свечи',
        startedAt: null,
        finishedAt: '2026-11-24T00:02:00.000Z',
        finalEquityUsd: null,
        returnPct: null,
        maxDrawdownPct: null,
      }),
      error: null,
      refetch: vi.fn(),
    } as unknown as UseQueryResult<SandboxReplayDetail, Error>);
    const html = renderReport('overview');
    expect(html).toContain('Прогон завершился ошибкой');
    expect(html).toContain('Не удалось прочитать сохранённые свечи');
    expect(html).toContain('В архив');
    expect(html).not.toContain('Отменить');
  });

  it('shows cancelled state without report sections', () => {
    mockedReplay.mockReturnValue({
      isPending: false,
      isError: false,
      data: sandboxReplayDetailFixture({
        status: 'cancelled',
        startedAt: null,
        finishedAt: '2026-11-24T00:02:00.000Z',
        finalEquityUsd: null,
        returnPct: null,
        maxDrawdownPct: null,
      }),
      error: null,
      refetch: vi.fn(),
    } as unknown as UseQueryResult<SandboxReplayDetail, Error>);
    const html = renderReport('overview');
    expect(html).toContain('Прогон отменён');
    expect(html).toContain('В архив');
    expect(html).not.toContain('В Файлы PDF');
  });
});
