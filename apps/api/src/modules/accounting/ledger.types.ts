import type { Asset, TransactionSource } from '@nexter/db';
import type { Decimal } from '../../shared/money/decimal';

export interface LedgerMeta {
  ip?: string;
  userAgent?: string;
  intentId?: string;
  tradeSource?: string;
}

export interface PostingDraft {
  accountId: string;
  assetId: string;
  amount: Decimal;
  usdValue: Decimal;
}

export type LotWork =
  | {
      kind: 'acquire';
      asset: Asset;
      amount: Decimal;
      costBasisUsd: Decimal;
      groupId: string | null;
    }
  | {
      kind: 'consume';
      asset: Asset;
      amount: Decimal;
      proceedsUsd: Decimal;
      feeUsd: Decimal;
      realize: boolean;
      groupIds?: string[];
    };

export interface TradeDetailDraft {
  groupId: string;
  referencePriceUsd: Decimal | null;
  executionCostUsd: Decimal | null;
}

export interface ManualEntryState {
  drafts: PostingDraft[];
  work: LotWork[];
  feesUsd: Decimal;
  tradeGroupId: string | null;
  tradeDetail: TradeDetailDraft | null;
}

export interface LedgerSourceOverride {
  source: TransactionSource;
  sourceId: string;
}
