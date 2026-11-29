import { Decimal, decimal } from '../../shared/money/decimal';

export interface UnrealizedSplit {
  positive: Decimal;
  negative: Decimal;
}

/**
 * Split unrealized P&L by trade group, not by net token position. A token can
 * contain both a winning and a losing lot; netting them at asset level hides
 * the winner from the dashboard's "positive unrealized" card.
 */
export function splitUnrealizedPnl(values: Array<string | null | undefined>): UnrealizedSplit {
  let positive = new Decimal(0);
  let negative = new Decimal(0);

  for (const value of values) {
    if (value === null || value === undefined || value === '') continue;

    let parsed: Decimal;
    try {
      parsed = decimal(value);
    } catch {
      continue;
    }

    if (parsed.gt(0)) positive = positive.plus(parsed);
    else if (parsed.lt(0)) negative = negative.plus(parsed.abs());
  }

  return { positive, negative };
}
