> **ARCHIVED ORIGINAL (2026-12-26): HISTORICAL SOURCE.** Оригинал прежней документации; заменён новым документом по новой методике. Актуальная версия — в docs/reference/, docs/runbooks/ или docs/adr/; актуальное состояние — `docs/state/CURRENT.md`.

# ADR 0105 — Coherent robot statistics

- Status: accepted, 2026-12-04.
- Owner report: the six robot cards, per-bot rows and period totals did not add up.

## Context

The cards were period-scoped and realized-sell-only, while each bot row showed
all-time `equity - budget` including unrealized P&L. `PF (средний)` was an
unweighted average of per-bot ratios, so it did not equal `Прибыль / Убыток`
shown next to it. Per-bot "Сделки" counted buys and sells, while the aggregate
counted sells only. The budget denominator included drafts and never-traded bots
without saying so.

## Decision

Keep the period scope and make it explicit and consistent:

- Aggregate `PL = grossProfit - grossLoss`; all three come from the same
  `side = 'sell'` period query.
- `profitFactor = grossProfit / grossLoss` (`null` when gross loss is zero).
  The card is now labelled `PF`, not `PF (средний)`.
- Add `activeBotsCount` (bots with at least one closed sell in the period) and
  show it next to the total bot count.
- Add `periodStats` to every bot summary and pass `period=today|7d|month` from
  the Robots page. Rows show period realized P&L, PF, gross profit/loss, win
  rate and closed trades, matching the cards.
- Per-bot `tradesCount` now means closed sell trades; add `buysCount`
  separately. The detail drawer labels lifetime values explicitly and shows
  buys separately.
- Budget remains the sum of all non-archived bots (including drafts and stopped
  bots) because it is the allocation denominator; the card description says so.
- Use a half-open `[from, to)` window for aggregate and per-bot period stats.

## Consequences

- The six cards and the rows now reconcile for the selected period:
  `PL = Прибыль - Убыток`, `PL% = PL / Бюджет`, `PF = Прибыль / Убыток`,
  and the closed-trade count is the sum of per-bot closed counts.
- The detail drawer remains the all-time view and is labelled as such; its
  total P&L still differs from the period PL by design.
- No migration. `GET /trading-bots/bots` accepts an optional `period`;
  when omitted, `periodStats` is `null` and rows keep the all-time values.

## Evidence

- Deployed as `5669830` / `0dc3c2a0-3272-489f-958f-e004036a366a`.
- API e2e covers the roll-up, PF `4.67` for `70 / 15`, zero-loss PF `null`,
  budget/PL % denominator, buys vs closed sells, and archived exclusion.
- Web unit test asserts the `PF` label and the null dashes.
