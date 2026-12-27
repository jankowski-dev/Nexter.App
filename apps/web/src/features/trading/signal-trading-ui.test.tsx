import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SignalTradingTabs } from './signal-trading-ui';
import { sandboxQueryKeys } from '../sandbox/sandbox-api';

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    children,
    activeOptions: _activeOptions,
    ...props
  }: {
    to: string;
    children?: ReactNode;
    activeOptions?: unknown;
  }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

function countClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  client.setQueryData(['watchlist', 'total-count'], 125);
  client.setQueryData(['orders', 'active-count'], 3);
  client.setQueryData(['transactions', 'total-count'], 42);
  client.setQueryData(['trading-bots'], {
    data: [
      { id: 'bot-1', name: 'A', status: 'running', todayStats: { plUsd: '1' } },
      { id: 'bot-2', name: 'B', status: 'stopped', todayStats: { plUsd: '0' } },
    ],
  });
  client.setQueryData(sandboxQueryKeys.replays('all', true, 1, 0), {
    replays: [],
    total: 9,
    limit: 1,
    offset: 0,
  });
  return client;
}

function renderTabs(
  client: QueryClient,
  props: { active?: string; counts?: Partial<Record<string, number>> } = {},
) {
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <SignalTradingTabs active={props.active ?? 'orders'} counts={props.counts} />
    </QueryClientProvider>,
  );
}

describe('SignalTradingTabs', () => {
  it('renders cached counts and keeps active link semantics', () => {
    const html = renderTabs(countClient());
    expect(html).toContain('href="/trading/tokens"');
    expect(html).toContain('href="/trading/orders"');
    expect(html).toContain('class="fa-tab active"');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(
      /class="fa-tab active"[^>]*aria-current="page"[^>]*>Ордера<span class="cnt">3<\/span>/,
    );
    expect(html).toContain('Токены<span class="cnt">125</span>');
    expect(html).toContain('Журнал<span class="cnt">42</span>');
    expect(html).toContain('Роботы<span class="cnt">2</span>');
    expect(html).toContain('Песочница<span class="cnt">9</span>');
    expect(html).not.toContain('Статистика<span class="cnt"');
  });

  it('lets a page own a count key and omit it until page data is ready', () => {
    const html = renderTabs(countClient(), {
      active: 'journal',
      counts: { journal: undefined },
    });
    expect(html).toMatch(/class="fa-tab active"[^>]*aria-current="page"[^>]*>Журнал<\/a>/);
    expect(html).not.toContain('Журнал<span class="cnt">');
    expect(html).toContain('Токены<span class="cnt">125</span>');
  });
});
