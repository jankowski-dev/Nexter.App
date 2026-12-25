import { fetchTransactions } from '@/lib/api';
import type { Transaction } from '@nexter/contracts';

const PAGE_LIMIT = 50;
const PAGE_SIZE = 100;

export async function fetchAllTransactions(): Promise<Transaction[]> {
  const all: Transaction[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < PAGE_LIMIT; page += 1) {
    const response = await fetchTransactions({ limit: PAGE_SIZE, cursor });
    all.push(...response.transactions);
    if (!response.page.hasMore || !response.page.nextCursor) break;
    cursor = response.page.nextCursor;
  }
  return all;
}
