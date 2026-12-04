# ADR 0103 — Viber capital-change alerts

- Status: accepted, 2026-12-04.
- Owner request: notify Viber when total capital moves by at least 5% in a 5-minute
  window, show the absolute values and the asset that led the move, and make the
  feature switchable from Settings or Crypto → Overview.

## Context

The app already has a Viber outbox and owner settings, but no capital-movement
alert. A naive every-minute comparison would be noisy, and a baseline kept only
in memory would be lost on deploy. The alert must send fresh actual data if the
next 5-minute window still moves by at least 5% (for example, 7% instead of 5%).

## Decision

- Use the live portfolio valuation from `ReportingService.positions()`
  (`cashUsd + positionsValueUsd`), the same source as Crypto → Overview.
- Store a rolling baseline in `settings.capital_alert_state` JSONB with the
  sampled equity, cash and per-asset amount/price snapshot. Do not add a table.
- Add `settings.viber_capital_change_enabled` (default `false`). The effective
  condition is `viberNotificationsEnabled && viberCapitalChangeEnabled`.
- Run `CapitalAlertService` from `AccountingModule` with the
  `nexter:capital-alerts` advisory lock. Tick every 60 seconds; sample only when
  the persisted baseline is at least 300 seconds old. If the baseline is older
  than 600 seconds (restart/downtime), re-anchor silently.
- If the absolute change is below 5%, roll the baseline. At 5% or more, enqueue
  `capital_change` in the Viber outbox and save the new baseline.
- Leading asset: the largest same-direction price contribution
  `min(previousAmount, currentAmount) × (currentPrice - previousPrice)`. Its own
  price change is shown in the message. Cash-equivalent assets are excluded.
- Message format:
  - title `Увеличение капитала` or `Уменьшение капитала`;
  - body `1650 USD (+76 USD) POP (+7%)`;
  - omit the asset suffix when no same-direction contributor exists.
- Flags: `VIBER_CAPITAL_ALERTS_ENABLED` (default `true`),
  `VIBER_CAPITAL_ALERTS_DRY_RUN` (default `false`), and
  `VIBER_CAPITAL_ALERTS_INTERVAL_SECONDS` (default `300`).
- UI: Settings → ViberBot → События. The Crypto → Overview shortcut was
  removed by owner request on 2026-12-05; Settings is the only toggle.

## Consequences

- First run seeds a baseline and sends nothing.
- A flat window after a jump sends nothing; a later 5-minute window with another
  5% move sends fresh values.
- Missing prices or a stale baseline re-anchor instead of producing a false
  alert.
- The state write is an operational checkpoint, not a financial mutation, so it
  is not audited every 5 minutes. Enqueued notifications keep the existing
  `viber.enqueued` audit; the toggle change keeps `settings.updated`.
- Delivery still depends on `Nexter.Bot` polling the outbox and `BOT_API_TOKEN`.

## Evidence

- Deployed as `5669830` / `0dc3c2a0-3272-489f-958f-e004036a366a`; production has 65
  migrations and `/health`/`/ready` 200. The toggle is `false` until the owner
  enables it.
- Pre-deploy encrypted backup `nexter-2026-12-04T20-26-06-671Z.dump.enc` (dump
  SHA-256 `5fc6c84a80a6c458c3dae3120d07d3a0ac71ecd772e0bd5ff01ddc325978a82c`,
  encrypted `ac3d586a41c857a6ea6fd5eea28c5c1910f29df30d29a8c9e4bb571241175b3f`);
  restore check passed before the migration.
- Additive migration `packages/db/drizzle/0064_capital_alerts.sql`.
- Unit tests: `capitalAlertCopy`, ±5% threshold, leading asset.
- DB-backed e2e: seeds a 1000 USD baseline, sends `1070 USD (+70 USD) LINK (+7%)`
  after a 7% move, does not repeat on a flat window, sends a second fresh alert
  after another 7%, and clears state when the toggle is off.
