import { BadRequestException, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, ilike, inArray, lt, lte, or } from 'drizzle-orm';
import { postings, transactions, type Database, type Transaction } from '@nexter/db';
import type {
  Posting as PostingContract,
  Transaction as TransactionContract,
  TransactionsListQuery,
  TransactionsPageResponse,
} from '@nexter/contracts';
import { decodeCursor, encodeCursor, isUuid, makePage } from '../../shared/pagination/cursor';

export async function listTransactions(
  db: Database,
  userId: string,
  query: TransactionsListQuery,
): Promise<TransactionsPageResponse> {
  const conditions = [eq(transactions.userId, userId)];

  if (query.type) conditions.push(eq(transactions.type, query.type));
  if (query.subtype) conditions.push(eq(transactions.subtype, query.subtype));
  if (query.source) conditions.push(eq(transactions.source, query.source));
  if (query.tradeGroupId) conditions.push(eq(transactions.tradeGroupId, query.tradeGroupId));
  if (query.from) conditions.push(gte(transactions.occurredAt, new Date(query.from)));
  if (query.to) conditions.push(lte(transactions.occurredAt, new Date(query.to)));
  if (query.assetId) {
    conditions.push(
      inArray(
        transactions.id,
        db
          .select({ id: postings.transactionId })
          .from(postings)
          .where(eq(postings.assetId, query.assetId)),
      ),
    );
  }
  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(or(ilike(transactions.notes, pattern), ilike(transactions.sourceId, pattern))!);
  }
  if (query.cursor) {
    const cursor = decodeCursor<{ occurredAt: string; id: string }>(query.cursor);

    if (
      typeof cursor.occurredAt !== 'string' ||
      !isUuid(cursor.id) ||
      Number.isNaN(new Date(cursor.occurredAt).getTime())
    ) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Invalid pagination cursor',
      });
    }

    const cursorDate = new Date(cursor.occurredAt);
    conditions.push(
      or(
        lt(transactions.occurredAt, cursorDate),
        and(eq(transactions.occurredAt, cursorDate), lt(transactions.id, cursor.id)),
      )!,
    );
  }

  const rows = await db
    .select()
    .from(transactions)
    .where(and(...conditions))
    .orderBy(desc(transactions.occurredAt), desc(transactions.id))
    .limit(query.limit + 1);
  const page = makePage(rows, query.limit, (row) =>
    encodeCursor({ occurredAt: row.occurredAt.toISOString(), id: row.id }),
  );

  if (page.data.length === 0) {
    return {
      transactions: [],
      page: { nextCursor: page.nextCursor, hasMore: page.hasMore },
    };
  }

  const postingRows = await db
    .select()
    .from(postings)
    .where(
      inArray(
        postings.transactionId,
        page.data.map((row) => row.id),
      ),
    );

  const byTransaction = new Map<string, PostingContract[]>();

  for (const posting of postingRows) {
    const list = byTransaction.get(posting.transactionId) ?? [];
    list.push({
      id: posting.id,
      accountId: posting.accountId,
      assetId: posting.assetId,
      amount: posting.amount,
      usdValue: posting.usdValue,
    });
    byTransaction.set(posting.transactionId, list);
  }

  return {
    transactions: page.data.map((row) =>
      toTransactionContract(row, byTransaction.get(row.id) ?? []),
    ),
    page: { nextCursor: page.nextCursor, hasMore: page.hasMore },
  };
}

export async function getTransaction(
  db: Database,
  userId: string,
  transactionId: string,
): Promise<TransactionContract> {
  const [row] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId)))
    .limit(1);

  if (!row) {
    throw new NotFoundException({
      code: 'NOT_FOUND',
      message: 'Transaction not found',
    });
  }

  const postingRows = await db.select().from(postings).where(eq(postings.transactionId, row.id));

  return toTransactionContract(
    row,
    postingRows.map((posting) => ({
      id: posting.id,
      accountId: posting.accountId,
      assetId: posting.assetId,
      amount: posting.amount,
      usdValue: posting.usdValue,
    })),
  );
}

export function toTransactionContract(
  transaction: Transaction,
  postingRows: Array<{
    id: string;
    accountId: string;
    assetId: string;
    amount: string;
    usdValue: string;
  }>,
): TransactionContract {
  return {
    id: transaction.id,
    type: transaction.type,
    subtype: transaction.subtype,
    source: transaction.source,
    sourceId: transaction.sourceId,
    tradeGroupId: transaction.tradeGroupId,
    occurredAt: transaction.occurredAt.toISOString(),
    notes: transaction.notes,
    feesUsd: transaction.feesUsd,
    postings: postingRows.map((posting) => ({
      id: posting.id,
      accountId: posting.accountId,
      assetId: posting.assetId,
      amount: posting.amount,
      usdValue: posting.usdValue,
    })),
  };
}
