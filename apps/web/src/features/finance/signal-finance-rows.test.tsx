import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { FinanceAccountWithBalance, FinanceCategory } from '@nexter/contracts';
import type { FinanceJournalRow } from './finance-view-model';
import { JournalSignalRow } from './signal-finance-journal';
import { SignalOverviewAccountRow } from './signal-finance-overview';

const account: FinanceAccountWithBalance = {
  id: 'acc-card',
  name: 'Основная карта',
  kind: 'card',
  currency: 'BYN',
  openingBalance: '0.00',
  openingDate: '2026-01-01',
  fxRate: '1.0000',
  creditLimit: null,
  includeInCapital: true,
  sortOrder: 0,
  archivedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  balance: '125.50',
  balanceBase: '125.50',
};

const category: FinanceCategory = {
  id: 'cat-food',
  name: 'Продукты',
  kind: 'expense',
  color: 'blue',
  icon: null,
  sortOrder: 0,
  archivedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const accountsById = new Map([[account.id, account]]);
const categoriesById = new Map([[category.id, category]]);

function journalRow(overrides: Partial<FinanceJournalRow> = {}): FinanceJournalRow {
  return {
    id: 't:1',
    type: 'expense',
    date: '2026-12-16',
    title: 'Продукты',
    subtitle: 'Продукты · Основная карта',
    amount: '20.00',
    currency: 'BYN',
    baseAmount: '20.00',
    archived: false,
    transaction: {
      id: 'tx-1',
      kind: 'expense',
      occurredOn: '2026-12-16',
      accountId: account.id,
      categoryId: category.id,
      amount: '20.00',
      currency: 'BYN',
      fxRate: '1.0000',
      baseAmount: '20.00',
      title: 'Продукты',
      description: null,
      source: 'manual',
      sourceId: null,
      archivedAt: null,
      createdAt: '2026-12-16T10:00:00.000Z',
      updatedAt: '2026-12-16T10:00:00.000Z',
    },
    ...overrides,
  };
}

describe('Signal finance journal row markup', () => {
  it('renders the row as a main button with sibling action buttons', () => {
    const html = renderToStaticMarkup(
      <JournalSignalRow
        row={journalRow()}
        accountById={accountsById}
        categoryById={categoriesById}
        onEdit={() => undefined}
        onToggleArchive={() => undefined}
      />,
    );

    expect(html).toContain('class="fa-list-row journal-row"');
    expect(html).not.toContain('role="button"');
    expect(html).not.toContain('tabindex="0"');
    expect(html).toContain('class="journal-row-main"');
    expect(html).toContain('</button><span class="sf-row-actions">');
    expect(html.match(/<button/g)).toHaveLength(3);
    expect(html).toContain('aria-label="Изменить"');
    expect(html).toContain('aria-label="Отменить"');
    expect(html).toContain('Продукты');
    expect(html).toContain('20,00');
  });

  it('keeps the restore action and cancelled state for archived rows', () => {
    const html = renderToStaticMarkup(
      <JournalSignalRow
        row={journalRow({ archived: true })}
        accountById={accountsById}
        categoryById={categoriesById}
        onEdit={() => undefined}
        onToggleArchive={() => undefined}
      />,
    );

    expect(html).toContain('class="fa-list-row journal-row sf-archived"');
    expect(html).toContain('Отменена');
    expect(html).toContain('aria-label="Вернуть"');
    expect(html).not.toContain('aria-label="Отменить"');
  });
});

describe('Signal finance overview account row markup', () => {
  it('exposes its selected state accessibly', () => {
    const html = renderToStaticMarkup(
      <SignalOverviewAccountRow
        account={account}
        selected
        onSelect={() => undefined}
        onOpenAccounts={() => undefined}
      />,
    );

    expect(html).toContain('class="acct-row selected"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('data-account-id="acc-card"');
    expect(html).toContain('Основная карта');
    expect(html).toContain('125,50');
    expect(html).toContain('двойной клик');
  });

  it('does not mark an unselected account row as selected', () => {
    const html = renderToStaticMarkup(
      <SignalOverviewAccountRow
        account={account}
        selected={false}
        onSelect={() => undefined}
        onOpenAccounts={() => undefined}
      />,
    );

    expect(html).toContain('class="acct-row"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).not.toContain('acct-row selected');
  });
});
