import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Notification } from '@nexter/contracts';
import { NotificationRow, notificationVisual } from './notification-row';

function notification(type: string, overrides: Partial<Notification> = {}): Notification {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    type,
    title: 'Событие',
    body: '',
    href: null,
    payload: {},
    readAt: null,
    createdAt: '2026-12-02T09:00:00.000Z',
    ...overrides,
  };
}

describe('notificationVisual', () => {
  it('maps bot closures to the robot icon', () => {
    expect(notificationVisual('bot_trade_closed').iconName).toBe('robot');
    expect(notificationVisual('bot_positions_closed').iconName).toBe('robot');
  });

  it('maps manual trade closure to the trade icon', () => {
    expect(notificationVisual('trade_closed').iconName).toBe('trade');
  });

  it('maps bot stop to the robot-off icon', () => {
    expect(notificationVisual('bot_stopped').iconName).toBe('robot-off');
  });

  it('maps technical and informational types', () => {
    expect(notificationVisual('viber_test').iconName).toBe('gear');
    expect(notificationVisual('system').iconName).toBe('gear');
    expect(notificationVisual('technical').iconName).toBe('gear');
    expect(notificationVisual('long_operation').iconName).toBe('gear');
    expect(notificationVisual('unknown_type').iconName).toBe('bell');
  });
});

describe('NotificationRow', () => {
  it('renders the mapped icon, title and unread badge', () => {
    const html = renderToStaticMarkup(
      <NotificationRow notification={notification('bot_trade_closed')} />,
    );

    expect(html).toContain('data-icon="robot"');
    expect(html).toContain('Событие');
    expect(html).toContain('новое');
  });

  it('does not show the new badge for a read notification', () => {
    const html = renderToStaticMarkup(
      <NotificationRow
        notification={notification('trade_closed', { readAt: '2026-12-02T10:00:00.000Z' })}
      />,
    );

    expect(html).toContain('data-icon="trade"');
    expect(html).not.toContain('новое');
  });

  it('renders the body P&L with the positive tone', () => {
    const html = renderToStaticMarkup(
      <NotificationRow
        notification={notification('bot_trade_closed', {
          body: 'P&L: +$5.00 (+5.00%) · автоматическая продажа',
          payload: { realizedPnlUsd: '5.00' },
        })}
      />,
    );

    expect(html).toContain('P&amp;L: +$5.00');
    expect(html).toContain('text-emerald-700');
  });

  it('renders an href link when present', () => {
    const html = renderToStaticMarkup(
      <NotificationRow
        notification={notification('bot_stopped', {
          href: '/portfolio#robots',
          title: 'Бот остановлен',
        })}
      />,
    );

    expect(html).toContain('href="/portfolio#robots"');
    expect(html).toContain('Открыть');
  });

  it('can hide the link for the dashboard variant', () => {
    const html = renderToStaticMarkup(
      <NotificationRow
        notification={notification('bot_stopped', { href: '/portfolio#robots' })}
        showLink={false}
      />,
    );

    expect(html).not.toContain('href="/portfolio#robots"');
    expect(html).not.toContain('Открыть');
  });

  it('accepts compact mode', () => {
    const html = renderToStaticMarkup(
      <NotificationRow notification={notification('system')} compact />,
    );

    expect(html).toContain('px-2.5');
    expect(html).toContain('truncate');
    expect(html).toContain('data-icon="gear"');
  });

  it('keeps absolute time on the main page and relative time in compact mode', () => {
    const createdAt = '2026-12-02T09:00:00.000Z';
    const normal = renderToStaticMarkup(
      <NotificationRow notification={notification('system', { createdAt })} />,
    );
    const compact = renderToStaticMarkup(
      <NotificationRow notification={notification('system', { createdAt })} compact />,
    );

    expect(normal).toContain(`>${formatDateTime(createdAt)}</span>`);
    expect(compact).toContain(`>${formatRelativeTime(createdAt)}</span>`);
  });
});
