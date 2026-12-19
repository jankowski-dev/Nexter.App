import { formatByn, formatDateTime, formatUsd } from '@/lib/format';
import type { FinanceAccountWithBalance, Note, Notification } from '@nexter/contracts';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { NotificationsCard, NotesCard } from './dashboard-feed';
import { CapitalCard, FinanceCard } from './dashboard-metrics';
import { usdToByn } from './dashboard-utils';

vi.mock('@tanstack/react-router', async () => ({
  Link: ({ to, children, ...props }: { to: string; children?: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

function financeAccount(
  overrides: Partial<FinanceAccountWithBalance> &
    Pick<FinanceAccountWithBalance, 'kind' | 'balanceBase'>,
): FinanceAccountWithBalance {
  return {
    id: 'account',
    name: 'Счёт',
    currency: 'BYN',
    openingBalance: '0.00',
    openingDate: '2026-01-01',
    fxRate: '1',
    creditLimit: null,
    includeInCapital: true,
    sortOrder: 0,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    balance: '0.00',
    ...overrides,
  };
}

function notification(overrides: Partial<Notification>): Notification {
  return {
    id: 'notification',
    type: 'test',
    title: 'Заголовок',
    body: 'Тело уведомления',
    href: null,
    payload: {},
    readAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function note(overrides: Partial<Note>): Note {
  return {
    id: 'note',
    title: 'Заметка',
    body: 'Текст заметки',
    tags: [],
    images: [],
    audio: [],
    attachmentCount: 0,
    fileCount: 0,
    audioCount: 0,
    pinned: false,
    relatedAssetId: null,
    relatedTradeGroupId: null,
    archivedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('FinanceCard', () => {
  it('sums the selected accounts and shows BYN with a USD equivalent', () => {
    const html = renderToStaticMarkup(
      <FinanceCard
        accounts={[
          financeAccount({ id: 'card', kind: 'card', balanceBase: '100.00', balance: '100.00' }),
          financeAccount({ id: 'cash', kind: 'cash', balanceBase: '50.00', balance: '50.00' }),
        ]}
        incomeBase="0.00"
        expenseBase="0.00"
        elapsedDays={1}
        usdRate="3.0000"
      />,
    );

    expect(html).toContain('Финансы');
    expect(html).toContain('Выбранные счета');
    expect(html).toContain('data-section-icon="finance"');
    expect(html).toContain('150,00');
    expect(html).toContain('50,00');
  });

  it('includes any selected account kind, including investment and credit', () => {
    const html = renderToStaticMarkup(
      <FinanceCard
        accounts={[
          financeAccount({
            id: 'investment',
            kind: 'investment',
            balanceBase: '900.00',
            balance: '900.00',
          }),
          financeAccount({
            id: 'credit',
            kind: 'credit',
            balanceBase: '-20.00',
            balance: '-20.00',
          }),
        ]}
        incomeBase="0.00"
        expenseBase="0.00"
        elapsedDays={1}
        usdRate="3.0000"
      />,
    );

    expect(html).toContain('880,00');
  });

  it('shows the empty-selection hint when the owner picked no accounts', () => {
    const html = renderToStaticMarkup(
      <FinanceCard
        accounts={[]}
        incomeBase="0.00"
        expenseBase="0.00"
        elapsedDays={1}
        usdRate="3.0000"
        emptySelection
      />,
    );

    expect(html).toContain('0,00');
    expect(html).toContain('Выберите счета в настройках');
  });

  it('shows BYN only with — for USD when the rate is missing', () => {
    const html = renderToStaticMarkup(
      <FinanceCard
        accounts={[
          financeAccount({ id: 'card', kind: 'card', balanceBase: '100.00', balance: '100.00' }),
        ]}
        incomeBase="0.00"
        expenseBase="0.00"
        elapsedDays={1}
        usdRate={null}
      />,
    );

    expect(html).toContain('100,00');
    expect(html).toContain('—');
    expect(html).not.toContain('$');
  });
});

describe('CapitalCard', () => {
  it('shows the USD capital and unrealized rows with BYN equivalents', () => {
    const html = renderToStaticMarkup(
      <CapitalCard
        equityUsd="1000.00"
        positiveUnrealizedUsd="120.00"
        negativeUnrealizedUsd="30.00"
        usdRate="3.0000"
      />,
    );

    expect(html).toContain('Капитал');
    expect(html).toContain('Плюс в нереализованном');
    expect(html).toContain('Минус в нереализованном');
    expect(html).toContain('data-section-icon="portfolio"');
    expect(html).toContain(formatUsd('1000.00'));
    expect(html).toContain(formatByn(usdToByn('1000.00', '3.0000')));
  });

  it('shows — for the BYN equivalent when the rate is missing', () => {
    const html = renderToStaticMarkup(
      <CapitalCard
        equityUsd="1000.00"
        positiveUnrealizedUsd="0.00"
        negativeUnrealizedUsd="0.00"
        usdRate={null}
      />,
    );

    expect(html).toContain('—');
    expect(html).not.toContain('BYN');
  });
});

describe('NotificationsCard', () => {
  it('renders the new badge for unread rows and the header link', () => {
    const html = renderToStaticMarkup(
      <NotificationsCard
        notifications={[
          notification({ id: 'unread', title: 'Непрочитанное', readAt: null }),
          notification({
            id: 'read',
            title: 'Прочитанное',
            readAt: '2026-01-01T01:00:00.000Z',
          }),
        ]}
        unreadCount={1}
        onClear={() => undefined}
        onRetry={() => undefined}
      />,
    );

    expect(html).toContain('новое');
    expect(html).toContain('1 новое');
    expect(html).toContain('Все уведомления');
    expect(html).toContain('Очистить');
    expect(html).toContain('data-section-icon="notifications"');
    expect(html).toContain('data-icon="bell"');
    expect(html).toContain('Непрочитанное');
    expect(html).toContain('Прочитанное');
  });

  it('renders the clear action in red and limits the list to five rows', () => {
    const notifications = Array.from({ length: 6 }, (_, index) =>
      notification({ id: `notification-${index}`, title: `Уведомление ${index}` }),
    );
    const html = renderToStaticMarkup(
      <NotificationsCard
        notifications={notifications}
        onClear={() => undefined}
        onRetry={() => undefined}
      />,
    );

    expect(html).toContain('Очистить');
    expect(html).toContain('text-red-700');
    expect(html.match(/data-icon=/g)).toHaveLength(5);
    expect(html).not.toContain('Уведомление 5');
  });

  it('marks every unread row with the new badge', () => {
    const html = renderToStaticMarkup(
      <NotificationsCard
        notifications={[
          notification({ id: 'unread-1', readAt: null }),
          notification({ id: 'unread-2', readAt: null }),
        ]}
        unreadCount={2}
        onClear={() => undefined}
        onRetry={() => undefined}
      />,
    );

    expect(html).toContain('2 новых');
    expect(html.match(/новое/g)).toHaveLength(2);
  });

  it('does not show the new badge for read notifications', () => {
    const html = renderToStaticMarkup(
      <NotificationsCard
        notifications={[notification({ id: 'read', readAt: '2026-01-01T01:00:00.000Z' })]}
        onClear={() => undefined}
        onRetry={() => undefined}
      />,
    );

    expect(html).not.toContain('новое');
  });

  it('hides the per-row Open link on the dashboard', () => {
    const html = renderToStaticMarkup(
      <NotificationsCard
        notifications={[
          notification({
            id: 'linked',
            href: '/trading/trades/123',
            readAt: '2026-01-01T01:00:00.000Z',
          }),
        ]}
        onClear={() => undefined}
        onRetry={() => undefined}
      />,
    );

    expect(html).not.toContain('href="/trading/trades/123"');
    expect(html).not.toContain('Открыть');
  });

  it('renders no empty-state copy', () => {
    const html = renderToStaticMarkup(
      <NotificationsCard notifications={[]} onClear={() => undefined} onRetry={() => undefined} />,
    );

    expect(html).not.toContain('Уведомлений нет');
  });
});

describe('NotesCard', () => {
  it('shows the title, last-edited label and date, without the body excerpt', () => {
    const updatedAt = '2026-12-02T09:30:00.000Z';
    const html = renderToStaticMarkup(
      <NotesCard
        notes={[
          note({
            title: 'Моя заметка',
            body: 'Содержимое   с   лишними   пробелами',
            updatedAt,
          }),
        ]}
        onOpen={() => undefined}
        onTogglePin={() => undefined}
        onRetry={() => undefined}
      />,
    );

    expect(html).toContain('Моя заметка');
    expect(html).toContain('Последнее редактирование');
    expect(html).toContain(formatDateTime(updatedAt));
    expect(html).not.toContain('Содержимое с лишними пробелами');
    expect(html).toContain('Все заметки');
    expect(html).toContain('data-section-icon="notes"');
  });

  it('renders the note row as a clickable button and keeps the header link', () => {
    const html = renderToStaticMarkup(
      <NotesCard
        notes={[note({ id: 'note-1', title: 'Моя заметка' })]}
        onOpen={() => undefined}
        onTogglePin={() => undefined}
        onRetry={() => undefined}
      />,
    );

    expect(html).toContain('<button');
    expect(html).toContain('data-note-row="note-1"');
    expect(html).toContain('href="/workspace/notes"');
  });

  it('shows a note icon and a pin control with the current state', () => {
    const pinned = renderToStaticMarkup(
      <NotesCard
        notes={[note({ id: 'note-1', pinned: true })]}
        onOpen={() => undefined}
        onTogglePin={() => undefined}
        onRetry={() => undefined}
      />,
    );
    expect(pinned).toContain('data-note-icon="note-1"');
    expect(pinned).toContain('data-note-pin="note-1"');
    expect(pinned).toContain('aria-label="Открепить заметку"');

    const unpinned = renderToStaticMarkup(
      <NotesCard
        notes={[note({ id: 'note-1', pinned: false })]}
        onOpen={() => undefined}
        onTogglePin={() => undefined}
        onRetry={() => undefined}
      />,
    );
    expect(unpinned).toContain('aria-label="Закрепить заметку"');
  });

  it('limits the list to five notes', () => {
    const notes = Array.from({ length: 6 }, (_, index) =>
      note({ id: `note-${index}`, title: `Заметка ${index}` }),
    );
    const html = renderToStaticMarkup(
      <NotesCard
        notes={notes}
        onOpen={() => undefined}
        onTogglePin={() => undefined}
        onRetry={() => undefined}
      />,
    );

    expect(html.match(/data-note-row=/g)).toHaveLength(5);
    expect(html).not.toContain('Заметка 5');
  });

  it('renders no empty-state copy', () => {
    const html = renderToStaticMarkup(
      <NotesCard
        notes={[]}
        onOpen={() => undefined}
        onTogglePin={() => undefined}
        onRetry={() => undefined}
      />,
    );

    expect(html).not.toContain('Заметок нет');
  });
});

describe('card status states', () => {
  it('renders a compact error with a retry button', () => {
    const html = renderToStaticMarkup(
      <CapitalCard
        equityUsd="1000.00"
        positiveUnrealizedUsd="0.00"
        negativeUnrealizedUsd="0.00"
        usdRate={null}
        error="Не удалось загрузить"
        onRetry={() => undefined}
      />,
    );

    expect(html).toContain('Не удалось загрузить');
    expect(html).toContain('Повторить');
  });

  it('renders a loading placeholder without blanking the card', () => {
    const html = renderToStaticMarkup(
      <NotesCard
        notes={[]}
        loading
        onOpen={() => undefined}
        onTogglePin={() => undefined}
        onRetry={() => undefined}
      />,
    );

    expect(html).toContain('Загрузка');
    expect(html).toContain('Заметки');
  });
});
