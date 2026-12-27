import { Decimal } from '../../shared/money/decimal';

export const DUST_WRITE_OFF_MAX_USD = new Decimal('0.10');
export const DUST_WRITE_OFF_MAX_RATIO = new Decimal('0.001');

export interface DustStatusInput {
  remainingAmount: Decimal;
  totalAmount: Decimal;
  remainingCostUsd: Decimal;
  marketValueUsd?: Decimal | null;
}

export interface DustStatus {
  marketValueUsd: Decimal;
  ratio: Decimal;
  isDust: boolean;
}

export function dustStatus(input: DustStatusInput): DustStatus {
  const marketValueUsd = input.marketValueUsd ?? input.remainingCostUsd;
  const ratio = input.totalAmount.gt(0)
    ? input.remainingAmount.div(input.totalAmount)
    : new Decimal(0);
  const isDust =
    input.remainingAmount.gt(0) &&
    input.totalAmount.gt(0) &&
    marketValueUsd.lte(DUST_WRITE_OFF_MAX_USD) &&
    input.remainingCostUsd.lte(DUST_WRITE_OFF_MAX_USD) &&
    ratio.lte(DUST_WRITE_OFF_MAX_RATIO);
  return { marketValueUsd, ratio, isDust };
}
