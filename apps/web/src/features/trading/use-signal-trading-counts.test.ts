import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReportsResponse, TradeGroupSummary, WatchlistEntry } from '@nexter/contracts';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return {
    ...actual,
    fetchReports: vi.fn(),
    fetchTradeGroups: vi.fn(),
    fetchWatchlist: vi.fn(),
  };
});

import { fetchReports, fetchTradeGroups, fetchWatchlist } from '@/lib/api';
import {
  fetchActiveOrdersCount,
  fetchJournalOperationsCount,
  fetchWatchlistTotalCount,
} from './use-signal-trading-counts';

const mockedWatchlist = vi.mocked(fetchWatchlist);
const mockedTradeGroups = vi.mocked(fetchTradeGroups);
const mockedReports = vi.mocked(fetchReports);

function watchlistPage(count: number, nextCursor: string | null) {
  return {
    data: Array.from({ length: count }, (_, index) => ({
      id: `entry-${index}`,
    })) as WatchlistEntry[],
    page: { nextCursor, hasMore: nextCursor !== null },
  };
}

function groupsPage(count: number, nextCursor: string | null) {
  return {
    data: Array.from({ length: count }, (_, index) => ({
      id: `group-${index}`,
    })) as TradeGroupSummary[],
    page: { nextCursor, hasMore: nextCursor !== null },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('signal trading counts helpers', () => {
  it('counts every watchlist page, not just the first 50', async () => {
    mockedWatchlist
      .mockResolvedValueOnce(watchlistPage(100, 'cursor-2'))
      .mockResolvedValueOnce(watchlistPage(25, null));

    await expect(fetchWatchlistTotalCount()).resolves.toBe(125);
    expect(mockedWatchlist).toHaveBeenCalledTimes(2);
    expect(mockedWatchlist).toHaveBeenNthCalledWith(1, false, undefined, undefined, 100);
    expect(mockedWatchlist).toHaveBeenNthCalledWith(2, false, 'cursor-2', undefined, 100);
  });

  it('counts active orders across pages via the active trade-group view', async () => {
    mockedTradeGroups
      .mockResolvedValueOnce(groupsPage(100, 'cursor-orders'))
      .mockResolvedValueOnce(groupsPage(12, null));

    await expect(fetchActiveOrdersCount()).resolves.toBe(112);
    expect(mockedTradeGroups).toHaveBeenNthCalledWith(1, {
      view: 'active',
      limit: 100,
      cursor: undefined,
    });
    expect(mockedTradeGroups).toHaveBeenNthCalledWith(2, {
      view: 'active',
      limit: 100,
      cursor: 'cursor-orders',
    });
  });

  it('reads all journal operations from the reports transaction count', async () => {
    mockedReports.mockResolvedValueOnce({
      summary: { transactionsCount: 987 },
    } as ReportsResponse);

    await expect(fetchJournalOperationsCount()).resolves.toBe(987);
    expect(mockedReports).toHaveBeenCalledWith();
  });
});
