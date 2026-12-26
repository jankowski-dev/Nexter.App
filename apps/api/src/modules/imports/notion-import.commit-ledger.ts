import { ConflictException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  assets,
  lotConsumptions,
  lots,
  postings,
  tradeDetails,
  tradeGroups,
  transactions,
  type DbExecutor,
} from '@nexter/db';
import { amountString, decimal, usdString } from '../../shared/money/decimal';
import {
  NOTION,
  QUALITY_FLAGS,
  assertBalanced,
  buySourceId,
  cashSourceId,
  markRow,
  sellSourceId,
} from './notion-import.control';
import type { NormalizedOrder, NormalizedTransaction } from './notion-import.parser';

export async function insertCashTransaction(
  userId: string,
  importId: string,
  walletId: string,
  externalId: string,
  usdtId: string,
  transaction: NormalizedTransaction,
  executor: DbExecutor,
): Promise<void> {
  const [created] = await executor
    .insert(transactions)
    .values({
      userId,
      type: transaction.type,
      subtype: transaction.type,
      source: NOTION,
      sourceId: cashSourceId(transaction.sourceId),
      importId,
      occurredAt: new Date(transaction.occurredAt),
      notes: transaction.notes,
      dataQuality: QUALITY_FLAGS,
    })
    .returning({ id: transactions.id });

  if (!created) throw new Error('Failed to create imported cash transaction');

  const sign = transaction.type === 'deposit' ? 1 : -1;
  const postingsToInsert = [
    {
      transactionId: created.id,
      accountId: walletId,
      assetId: usdtId,
      amount: amountString(decimal(transaction.amountUsd).mul(sign)),
      usdValue: usdString(decimal(transaction.amountUsd).mul(sign)),
    },
    {
      transactionId: created.id,
      accountId: externalId,
      assetId: usdtId,
      amount: amountString(decimal(transaction.amountUsd).mul(-sign)),
      usdValue: usdString(decimal(transaction.amountUsd).mul(-sign)),
    },
  ];

  assertBalanced(postingsToInsert);
  await executor.insert(postings).values(postingsToInsert);

  await markRow(
    importId,
    'transaction',
    transaction.sourceId,
    'imported',
    created.id,
    null,
    executor,
  );
}

export async function insertNewOrder(
  userId: string,
  importId: string,
  walletId: string,
  externalId: string,
  usdtId: string,
  asset: typeof assets.$inferSelect,
  order: NormalizedOrder,
  executor: DbExecutor,
): Promise<void> {
  const [group] = await executor
    .insert(tradeGroups)
    .values({
      userId,
      assetId: asset.id,
      status: order.status,
      openedAt: new Date(order.openedAt),
      closedAt: order.status === 'closed' ? new Date(order.closedAt ?? order.openedAt) : null,
    })
    .returning({ id: tradeGroups.id });

  if (!group) throw new Error('Failed to create imported trade group');

  const buyId = buySourceId(order.orderId);
  const buyTransactionId = await insertTradeTransaction(
    userId,
    importId,
    {
      sourceId: buyId,
      subtype: 'buy',
      occurredAt: new Date(order.openedAt),
      tradeGroupId: group.id,
      notes: `Импорт Notion · заказ ${order.orderId}`,
      postings: [
        {
          accountId: walletId,
          assetId: asset.id,
          amount: order.destinationAmount,
          usdValue: order.buyUsd,
        },
        {
          accountId: externalId,
          assetId: asset.id,
          amount: amountString(decimal(order.destinationAmount).negated()),
          usdValue: usdString(decimal(order.buyUsd).negated()),
        },
        {
          accountId: walletId,
          assetId: usdtId,
          amount: amountString(decimal(order.sourceAmount).negated()),
          usdValue: usdString(decimal(order.buyUsd).negated()),
        },
        {
          accountId: externalId,
          assetId: usdtId,
          amount: order.sourceAmount,
          usdValue: order.buyUsd,
        },
      ],
    },
    executor,
  );

  const [lot] = await executor
    .insert(lots)
    .values({
      userId,
      assetId: asset.id,
      tradeGroupId: group.id,
      acquisitionTransactionId: buyTransactionId,
      amount: order.destinationAmount,
      remainingAmount: order.status === 'closed' ? '0.000000000000000000' : order.destinationAmount,
      costBasisUsd: order.buyUsd,
      remainingCostBasisUsd: order.status === 'closed' ? '0.00000000' : order.buyUsd,
      acquiredAt: new Date(order.openedAt),
    })
    .returning({ id: lots.id });

  if (!lot) throw new Error('Failed to create imported lot');

  await executor.insert(tradeDetails).values({
    tradeGroupId: group.id,
    transactionId: buyTransactionId,
    referencePriceUsd: usdString(decimal(order.buyUsd).div(decimal(order.destinationAmount))),
    executionCostUsd: null,
  });

  if (order.status === 'closed') {
    const sellId = sellSourceId(order.orderId);
    const sellTransactionId = await insertTradeTransaction(
      userId,
      importId,
      {
        sourceId: sellId,
        subtype: 'sell',
        occurredAt: new Date(order.closedAt ?? order.openedAt),
        tradeGroupId: group.id,
        notes: `Импорт Notion · заказ ${order.orderId}`,
        postings: [
          {
            accountId: walletId,
            assetId: asset.id,
            amount: amountString(decimal(order.destinationAmount).negated()),
            usdValue: usdString(decimal(order.sellUsd).negated()),
          },
          {
            accountId: externalId,
            assetId: asset.id,
            amount: order.destinationAmount,
            usdValue: order.sellUsd,
          },
          {
            accountId: walletId,
            assetId: usdtId,
            amount: order.sellUsd,
            usdValue: order.sellUsd,
          },
          {
            accountId: externalId,
            assetId: usdtId,
            amount: amountString(decimal(order.sellUsd).negated()),
            usdValue: usdString(decimal(order.sellUsd).negated()),
          },
        ],
      },
      executor,
    );

    await executor.insert(lotConsumptions).values({
      lotId: lot.id,
      disposalTransactionId: sellTransactionId,
      amount: order.destinationAmount,
      costBasisUsd: order.buyUsd,
      proceedsUsd: order.sellUsd,
      realizedPnlUsd: usdString(decimal(order.sellUsd).minus(decimal(order.buyUsd))),
    });

    await executor.insert(tradeDetails).values({
      tradeGroupId: group.id,
      transactionId: sellTransactionId,
      referencePriceUsd: order.saleRate,
      executionCostUsd: null,
    });
  }

  await markRow(importId, 'order', order.sourceId, 'imported', buyTransactionId, null, executor);
}

export async function reconcileExistingOrder(
  userId: string,
  importId: string,
  walletId: string,
  externalId: string,
  usdtId: string,
  asset: typeof assets.$inferSelect,
  order: NormalizedOrder,
  existingBuy: typeof transactions.$inferSelect,
  groupById: Map<string, typeof tradeGroups.$inferSelect>,
  lotByBuyTransaction: Map<string, typeof lots.$inferSelect>,
  executor: DbExecutor,
): Promise<void> {
  const groupId = existingBuy.tradeGroupId;

  if (!groupId) {
    throw new ConflictException({
      code: 'IMPORT_CONFLICT',
      message: `Order ${order.orderId}: existing buy has no trade group`,
    });
  }

  const group = groupById.get(groupId);

  if (!group) {
    throw new ConflictException({
      code: 'IMPORT_CONFLICT',
      message: `Order ${order.orderId}: existing trade group not found`,
    });
  }

  if (group.assetId !== asset.id) {
    throw new ConflictException({
      code: 'IMPORT_CONFLICT',
      message: `Order ${order.orderId}: existing trade group asset does not match`,
    });
  }

  const lot = lotByBuyTransaction.get(existingBuy.id);

  if (!lot) {
    throw new ConflictException({
      code: 'IMPORT_CONFLICT',
      message: `Order ${order.orderId}: existing lot not found`,
    });
  }

  if (!decimal(lot.amount).eq(decimal(order.destinationAmount))) {
    throw new ConflictException({
      code: 'IMPORT_CONFLICT',
      message: `Order ${order.orderId}: existing lot amount does not match the export`,
    });
  }

  if (!decimal(lot.costBasisUsd).eq(decimal(order.buyUsd))) {
    throw new ConflictException({
      code: 'IMPORT_CONFLICT',
      message: `Order ${order.orderId}: existing lot cost basis does not match the export`,
    });
  }

  if (order.status !== 'closed') {
    if (!decimal(lot.remainingAmount).eq(decimal(order.destinationAmount))) {
      throw new ConflictException({
        code: 'IMPORT_CONFLICT',
        message: `Order ${order.orderId}: existing lot is partially consumed and cannot be treated as open`,
      });
    }

    if (!decimal(lot.remainingCostBasisUsd).eq(decimal(order.buyUsd))) {
      throw new ConflictException({
        code: 'IMPORT_CONFLICT',
        message: `Order ${order.orderId}: existing lot cost basis is not fully open`,
      });
    }

    await executor
      .update(tradeGroups)
      .set({
        status: order.status,
        closedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(tradeGroups.id, group.id));

    await markRow(importId, 'order', order.sourceId, 'updated', existingBuy.id, null, executor, {
      updateKind: 'status',
      groupId: group.id,
      previousGroupStatus: group.status,
      previousGroupClosedAt: group.closedAt?.toISOString() ?? null,
    });
    return;
  }

  if (group.status === 'closed' || decimal(lot.remainingAmount).isZero()) {
    throw new ConflictException({
      code: 'IMPORT_CONFLICT',
      message: `Order ${order.orderId}: existing order is already closed`,
    });
  }

  if (!decimal(lot.remainingAmount).eq(decimal(order.destinationAmount))) {
    throw new ConflictException({
      code: 'IMPORT_CONFLICT',
      message: `Order ${order.orderId}: existing lot is not fully open and cannot be closed by this import`,
    });
  }

  if (!decimal(lot.remainingCostBasisUsd).eq(decimal(order.buyUsd))) {
    throw new ConflictException({
      code: 'IMPORT_CONFLICT',
      message: `Order ${order.orderId}: existing lot cost basis is not fully open`,
    });
  }

  const sellTransactionId = await insertTradeTransaction(
    userId,
    importId,
    {
      sourceId: sellSourceId(order.orderId),
      subtype: 'sell',
      occurredAt: new Date(order.closedAt ?? order.openedAt),
      tradeGroupId: group.id,
      notes: `Импорт Notion · заказ ${order.orderId}`,
      postings: [
        {
          accountId: walletId,
          assetId: asset.id,
          amount: amountString(decimal(order.destinationAmount).negated()),
          usdValue: usdString(decimal(order.sellUsd).negated()),
        },
        {
          accountId: externalId,
          assetId: asset.id,
          amount: order.destinationAmount,
          usdValue: order.sellUsd,
        },
        {
          accountId: walletId,
          assetId: usdtId,
          amount: order.sellUsd,
          usdValue: order.sellUsd,
        },
        {
          accountId: externalId,
          assetId: usdtId,
          amount: amountString(decimal(order.sellUsd).negated()),
          usdValue: usdString(decimal(order.sellUsd).negated()),
        },
      ],
    },
    executor,
  );

  await executor.insert(lotConsumptions).values({
    lotId: lot.id,
    disposalTransactionId: sellTransactionId,
    amount: order.destinationAmount,
    costBasisUsd: lot.remainingCostBasisUsd,
    proceedsUsd: order.sellUsd,
    realizedPnlUsd: usdString(decimal(order.sellUsd).minus(decimal(lot.remainingCostBasisUsd))),
  });

  await executor
    .update(lots)
    .set({
      remainingAmount: '0.000000000000000000',
      remainingCostBasisUsd: '0.00000000',
    })
    .where(eq(lots.id, lot.id));

  await executor
    .update(tradeGroups)
    .set({
      status: 'closed',
      closedAt: new Date(order.closedAt ?? order.openedAt),
      updatedAt: new Date(),
    })
    .where(eq(tradeGroups.id, group.id));

  await executor.insert(tradeDetails).values({
    tradeGroupId: group.id,
    transactionId: sellTransactionId,
    referencePriceUsd: order.saleRate,
    executionCostUsd: null,
  });

  await markRow(importId, 'order', order.sourceId, 'updated', sellTransactionId, null, executor, {
    updateKind: 'close',
    groupId: group.id,
    previousGroupStatus: group.status,
    previousGroupClosedAt: group.closedAt?.toISOString() ?? null,
  });
}

async function insertTradeTransaction(
  userId: string,
  importId: string,
  data: {
    sourceId: string;
    subtype: 'buy' | 'sell';
    occurredAt: Date;
    tradeGroupId: string;
    notes: string;
    postings: Array<{
      accountId: string;
      assetId: string;
      amount: string;
      usdValue: string;
    }>;
  },
  executor: DbExecutor,
): Promise<string> {
  assertBalanced(
    data.postings.map((posting) => ({
      transactionId: '',
      ...posting,
    })),
  );

  const [created] = await executor
    .insert(transactions)
    .values({
      userId,
      type: 'trade',
      subtype: data.subtype,
      source: NOTION,
      sourceId: data.sourceId,
      importId,
      tradeGroupId: data.tradeGroupId,
      occurredAt: data.occurredAt,
      notes: data.notes,
      dataQuality: QUALITY_FLAGS,
    })
    .returning({ id: transactions.id });

  if (!created) throw new Error('Failed to create imported trade transaction');

  await executor.insert(postings).values(
    data.postings.map((posting) => ({
      transactionId: created.id,
      accountId: posting.accountId,
      assetId: posting.assetId,
      amount: posting.amount,
      usdValue: posting.usdValue,
    })),
  );

  return created.id;
}
