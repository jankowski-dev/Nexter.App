import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ImportResponse, ImportSummary, ImportTotals } from '@nexter/contracts';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@tanstack/react-router', async () => ({
  Link: ({ to, children, ...props }: { to: string; children?: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/lib/confirm', () => ({
  useConfirm: () => vi.fn(async () => true),
}));

import { ImportPage } from './import-page';
import { ImportFilesCard } from './import-page/import-files-card';
import { ImportSummarySections } from './import-page/import-summary';

const totals: ImportTotals = {
  orders: 3,
  closedOrders: 2,
  activeOrders: 1,
  depositsUsd: '500.00',
  withdrawalsUsd: '50.00',
  buyUsd: '300.00',
  sellUsd: '250.00',
  realizedPnlUsd: '20.00',
  cashUsd: '400.00',
  activeCostUsd: '120.00',
};

const zeroDeltas: ImportTotals = {
  orders: 0,
  closedOrders: 0,
  activeOrders: 0,
  depositsUsd: '0.00',
  withdrawalsUsd: '0.00',
  buyUsd: '0.00',
  sellUsd: '0.00',
  realizedPnlUsd: '0.00',
  cashUsd: '0.00',
  activeCostUsd: '0.00',
};

function makeSummary(overrides: Partial<ImportSummary> = {}): ImportSummary {
  return {
    counts: {
      sourceAssets: 3,
      orders: 3,
      closedOrders: 2,
      activeOrders: 1,
      transactions: 2,
      newOrders: 2,
      updatedOrders: 1,
      skippedOrders: 0,
      newTransactions: 2,
      skippedTransactions: 0,
      newAssets: 2,
      reusedAssets: 1,
    },
    totals,
    control: {
      applicable: true,
      matches: true,
      toleranceUsd: '0.01',
      expected: totals,
      baseline: { ...totals, orders: 429, closedOrders: 420, activeOrders: 9 },
      deltas: zeroDeltas,
      adjustments: { addedOrderIds: [], closedAfterSnapshotOrderIds: [] },
    },
    currentDeltas: totals,
    valuation: {
      priceSource: 'notion:Курс [1]',
      activeCostUsd: '120.00',
      activeValueUsd: '150.00',
      unrealizedPnlUsd: '30.00',
      realizedPnlUsd: '20.00',
      cashUsd: '400.00',
      equityUsd: '550.00',
      totalPnlUsd: '50.00',
      missingPrices: ['UNKNOWN'],
      controlSnapshot: {
        activeCostUsd: '120.00',
        activeValueUsd: '140.00',
        unrealizedPnlUsd: '20.00',
        equityUsd: '540.00',
        totalPnlUsd: '40.00',
        note: 'snapshot',
      },
    },
    warnings: ['Предупреждение импорта'],
    errors: [],
    ...overrides,
  };
}

const importRecord: ImportResponse['import'] = {
  id: '11111111-1111-4111-8111-111111111111',
  status: 'preview',
  source: 'notion',
  fileName: 'notion-export.json',
  createdAt: '2026-12-26T10:00:00.000Z',
  committedAt: null,
  rolledBackAt: null,
  summary: makeSummary(),
};

const committedPreview: ImportResponse = {
  import: {
    ...importRecord,
    status: 'committed',
    committedAt: '2026-12-26T11:00:00.000Z',
  },
  rows: [
    {
      id: '22222222-2222-4222-8222-222222222221',
      entityType: 'order',
      sourceId: '101',
      status: 'imported',
      error: null,
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      entityType: 'order',
      sourceId: '102',
      status: 'imported',
      error: null,
    },
    {
      id: '22222222-2222-4222-8222-222222222223',
      entityType: 'transaction',
      sourceId: 'd1',
      status: 'imported',
      error: null,
    },
  ],
};

function renderPage(imports: ImportResponse['import'][]): string {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  queryClient.setQueryData(['imports'], { imports });

  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <ImportPage />
    </QueryClientProvider>,
  );
}

describe('ImportPage markup', () => {
  it('renders the header, files card, preview action and import history table', () => {
    const html = renderPage([importRecord]);

    expect(html).toContain('Импорт из Notion');
    expect(html).toContain('href="/dashboard"');
    expect(html).toContain('Дашборд →');
    expect(html).toContain('Файлы экспорта');
    for (const label of ['Source.json', 'Orders.json', 'Transactions.json']) {
      expect(html).toContain(label);
    }
    for (const hint of [
      'Активы, цены и CoinGecko ID',
      'Покупки и продажи',
      'Пополнения и выводы USDT',
    ]) {
      expect(html).toContain(hint);
    }
    expect(html).toContain('Предпросмотр');
    expect(html).not.toContain('Подтвердить импорт');
    expect(html).not.toContain('Откатить импорт');
    expect(html).toContain('История импортов');
    expect(html).toContain('Импорт можно повторить: уже созданные строки будут пропущены.');
    expect(html).toContain('Обновить');
    expect(html).toContain('notion-export.json');
    expect(html).toContain('Предпросмотр');
    expect(html).toContain('Открыть');
  });

  it('renders an empty import history state', () => {
    const html = renderPage([]);

    expect(html).toContain('Импортов пока нет.');
  });
});

describe('ImportSummarySections markup', () => {
  it('renders totals, applicable control, valuation, rows card and dashboard preview', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    queryClient.setQueryData(['dashboard-summary'], {
      cashUsd: '400.00',
      positionsValueUsd: '150.00',
      equityUsd: '550.00',
      netDepositsUsd: '450.00',
      realizedPnlUsd: '20.00',
      unrealizedPnlUsd: '30.00',
      totalPnlUsd: '50.00',
      missingPrices: ['UNKNOWN'],
    });

    const html = renderToStaticMarkup(
      <QueryClientProvider client={queryClient}>
        <ImportSummarySections
          summary={makeSummary()}
          preview={committedPreview}
          rowCounts={{ imported: 3 }}
        />
      </QueryClientProvider>,
    );

    expect(html).toContain('Сверка с контролем 429 ордеров');
    expect(html).toContain('Сходится');
    expect(html).toContain('Снимок 429');
    expect(html).toContain('Эталон');
    expect(html).toContain('Известные изменения после снимка');
    expect(html).toContain('Текущая оценка по ценам Source');
    for (const label of [
      'Активная себестоимость',
      'Стоимость позиций',
      'Нереализованный P&amp;L',
      'Капитал',
      'Кэш',
      'Реализованный P&amp;L',
      'Итого P&amp;L',
      'Без цен',
    ]) {
      expect(html).toContain(label);
    }
    expect(html).toContain('UNKNOWN');
    expect(html).toContain('Предупреждения');
    expect(html).toContain('• Предупреждение импорта');
    expect(html).toContain('Строки импорта');
    expect(html).toContain('3 строк');
    expect(html).toContain('imported: 3');
    expect(html).toContain('Импортирован');
    expect(html).toContain('Source: 3 · Orders: 3 · Transactions: 2');
    expect(html).toContain('Результат в учёте');
    expect(html).toContain('Дашборд →');
  });

  it('renders errors and the non-applicable control branch', () => {
    const summary = makeSummary({
      errors: ['Ошибка импорта'],
      warnings: [],
      control: {
        ...makeSummary().control,
        applicable: false,
        adjustments: {
          addedOrderIds: ['999'],
          closedAfterSnapshotOrderIds: [],
        },
      },
    });

    const html = renderToStaticMarkup(
      <ImportSummarySections
        summary={summary}
        preview={{ ...committedPreview, import: { ...committedPreview.import, status: 'preview' } }}
        rowCounts={{}}
      />,
    );

    expect(html).toContain('Ошибки импорта');
    expect(html).toContain('• Ошибка импорта');
    expect(html).toContain('Импорт нельзя подтвердить, пока ошибки не устранены.');
    expect(html).toContain('Не применимо');
    expect(html).toContain(
      'Сверка с базовым снимком 429 ордеров применима только к исходному экспорту из 431 ордера',
    );
    expect(html).toContain('Предпросмотр');
    expect(html).not.toContain('Результат в учёте');
  });
});

describe('ImportFilesCard markup', () => {
  it('renders commit and rollback actions with pending labels for committed preview', () => {
    const html = renderToStaticMarkup(
      <ImportFilesCard
        files={{ source: null, orders: null, transactions: null }}
        onFileChange={() => () => undefined}
        canPreview={false}
        busy
        onPreview={() => undefined}
        previewPending
        preview={committedPreview}
        onCommit={() => undefined}
        commitPending
        onRollback={() => undefined}
        rollbackPending
      />,
    );

    expect(html).toContain('Читаю файлы…');
    expect(html).toContain('Откатываю…');
    expect(html).toContain('notion-export.json');
    expect(html).not.toContain('Подтвердить импорт');
  });
});
