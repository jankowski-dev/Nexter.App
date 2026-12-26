import type { Database } from '@nexter/db';
import type {
  FinanceJournalResponse,
  FinanceListQuery,
  FinanceTransaction as FinanceTransactionContract,
  FinanceTransfer as FinanceTransferContract,
} from '@nexter/contracts';
import { listTransactions } from './finance.transactions';
import { listTransfers } from './finance.transfers';

export async function journal(
  db: Database,
  userId: string,
  query: FinanceListQuery,
): Promise<FinanceJournalResponse> {
  const transactionKind = query.kind === 'income' || query.kind === 'expense';
  const transferKind =
    query.kind === 'exchange' ||
    query.kind === 'card_topup' ||
    query.kind === 'credit' ||
    query.kind === 'other';

  const [transactions, transfers] = await Promise.all([
    transferKind
      ? Promise.resolve({ transactions: [] as FinanceTransactionContract[] })
      : listTransactions(db, userId, query),
    transactionKind
      ? Promise.resolve({ transfers: [] as FinanceTransferContract[] })
      : listTransfers(db, userId, query),
  ]);

  return {
    transactions: transactions.transactions,
    transfers: transfers.transfers,
  };
}
