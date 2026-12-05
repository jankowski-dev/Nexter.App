import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Notification } from '@nexter/contracts';
import { NotificationsPanelContent } from './notifications-panel';

function notification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    type: 'system',
    title: 'Событие',
    body: 'Тело уведомления',
    href: null,
    payload: {},
    readAt: null,
    createdAt: '2026-12-02T09:00:00.000Z',
    ...overrides,
  };
}

const noop = (): void => undefined;

function render(notifications: Notification[]): string {
  return renderToStaticMarkup(
    <NotificationsPanelContent
      notifications={notifications}
      isPending={false}
      isError={false}
      onRetry={noop}
      onClear={noop}
      onMarkAll={noop}
      onNavigate={noop}
    />,
  );
}

describe('NotificationsPanelContent', () => {
  it('renders an unread notification and the panel actions', () => {
    const html = render([notification()]);

    expect(html).toContain('Уведомления');
    expect(html).toContain('Событие');
    expect(html).toContain('Тело уведомления');
    expect(html).toContain('новое');
    expect(html).toContain('Прочитать все');
    expect(html).toContain('Очистить');
  });

  it('renders the empty state when there are no notifications', () => {
    const html = render([]);

    expect(html).toContain('Уведомлений пока нет');
  });
});
