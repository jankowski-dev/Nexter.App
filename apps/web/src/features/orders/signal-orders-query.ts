import { fetchTradeGroups } from '@/lib/api';
import type { TradeGroupSummary, TradeGroupView } from '@nexter/contracts';

const PAGE_LIMIT = 50;
const PAGE_SIZE = 100;

export async function fetchGroupsForView(view: TradeGroupView): Promise<TradeGroupSummary[]> {
  const all: TradeGroupSummary[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < PAGE_LIMIT; page += 1) {
    const response = await fetchTradeGroups({ view, limit: PAGE_SIZE, cursor });
    all.push(...response.data);
    if (!response.page.hasMore || !response.page.nextCursor) break;
    cursor = response.page.nextCursor;
  }
  return all;
}

export async function fetchAllOrders(): Promise<TradeGroupSummary[]> {
  const [active, closed] = await Promise.all([
    fetchGroupsForView('active'),
    fetchGroupsForView('closed'),
  ]);
  const map = new Map<string, TradeGroupSummary>();
  for (const group of [...active, ...closed]) map.set(group.id, group);
  return [...map.values()];
}
