---
id: ADR-0103
type: adr
number: 0103
slug: viber-capital-alerts
title: 'Viber capital-change alerts'
status: accepted
date: 2026-12-04
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0103-viber-capital-alerts.md
migratedAt: 2026-12-26
---

# ADR 0103 — Viber capital-change alerts

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0103-viber-capital-alerts.md`.

- Status: accepted, 2026-12-04.
- Owner request: notify Viber when total capital moves by at least 5% in a 5-minute
  window, show the absolute values and the asset that led the move, and make the
  feature switchable from Settings or Crypto → Overview.

## Context

The app already has a Viber outbox and owner settings, but no capital-movement
alert. A naive every-minute comparison would be noisy, and a baseline kept only
in memory would be lost on deploy. The percentage is the **daily** change, not
the change since the previous 5-minute sample; 5% is a step, so the owner gets
one message per +5%/+10%/-5%… level, with a 5-minute sampling cadence to avoid
noise.

## Decision

- Use the live portfolio valuation from `ReportingService.positions()`
  (`cashUsd + positionsValueUsd`), the same source as Crypto → Overview.
- Store the **start-of-day baseline** in `settings.capital_alert_state` JSONB:
  local day, day-start equity/cash, day-start per-asset amount/price snapshot,
  last sampled time and the last notified signed step. Do not add a table.
- The day is the owner timezone from `settings.timezone`; the first sample of a
  new local day re-seeds the baseline and sends nothing.
- Add `settings.viber_capital_change_enabled` (default `false`). The effective
  condition is `viberNotificationsEnabled && viberCapitalChangeEnabled`.
- Run `CapitalAlertService` from `AccountingModule` with the
  `nexter:capital-alerts` advisory lock. Tick every 60 seconds; sample only when
  the last sample is at least 300 seconds old.
- Compute `dailyPct = (currentEquity - dayStartEquity) / dayStartEquity × 100`.
  The signed step is `floor(abs(dailyPct) / 5)` with the sign of the change.
  Enqueue `capital_change` only when the absolute step grows or the sign flips;
  a repeat inside the same 5% band sends nothing. Falling below 5% resets the
  step so a later re-crossing can alert again.
- Leading asset: the largest same-direction price contribution since the day
  start, `min(dayStartAmount, currentAmount) × (currentPrice - dayStartPrice)`.
  Its own daily price change is shown in the message. Cash-equivalent assets are
  excluded.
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

- First run of a local day seeds a baseline and sends nothing.
- Daily +5% sends one message; +7% in the same band sends nothing; +10% sends a
  new message with the current actual equity and absolute change.
- A negative daily move below -5% sends `Уменьшение капитала`; a sign flip
  alerts even when the absolute step is unchanged.
- Turning the toggle off keeps the day-start anchor; turning it back on in the
  middle of the day still measures the move from the day start, not from the
  moment of enabling.
- Missing prices or a malformed state re-anchor instead of producing a false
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
- Unit tests: `capitalAlertCopy`, daily 5% step mapping, local-day rollover,
  leading asset.
- DB-backed e2e: seeds a 1000 USD day-start baseline, sends
  `1070 USD (+70 USD) LINK (+7%)` at the +5% step, does not repeat on a flat
  window, sends `1145 USD (+145 USD) LINK (+14%)` at the +10% step, and keeps
  the day anchor when the toggle is off.
