---
id: ADR-0059
type: adr
number: 0059
slug: bot-telemetry-report
title: 'Bot telemetry report for AI analysis'
status: accepted
date: 2026-11-16
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0059-bot-telemetry-report.md
migratedAt: 2026-12-26
---

# ADR 0059 — Bot telemetry report for AI analysis

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0059-bot-telemetry-report.md`.

## Status

Accepted for UI-63 on 2026-11-16. No migration.

## Context

The owner wants an AI-agent journal for paper bots: detailed telemetry of trades, stop-losses, take-profits, prices, strategy decisions and equity, downloadable as a file for external analysis. AI integration itself is out of scope for this version.

## Decision

Add a read-only report endpoint and a UI tab.

**API**

`GET /api/v1/trading-bots/bots/:id/telemetry?from=<ISO>&to=<ISO>`

- Owner-only, bot must belong to the owner.
- Default range: last 7 days; maximum 180 days; invalid/reversed ranges return `VALIDATION_ERROR`.
- `schemaVersion: 1` for future evolution.

The JSON report contains:

- `bot`: config, settings, strategy key/params, full strategy description/guide/risks/defaults, lifecycle timestamps;
- `tokens`: bot tokens with the latest signal per token;
- `positions`: current paper positions;
- `summary`: trade/buy/sell/TP/SL/trailing-stop counts, realized P&L, fees, slippage, equity start/end, event/signal/quote-point counts;
- `trades`: every trade in the range with amount, price, USD value, fee, slippage, realized P&L, reason and the signal snapshot stored at execution;
- `signals`: latest signal per token (the DB keeps only the latest row per bot/token);
- `events`: bot lifecycle/trade/error events;
- `equity`: downsampled equity snapshots (max 1000);
- `quotes`: price/24h-change samples per token, downsampled to max 500 points per asset.

**UI**

`Портфель → Журнал ИИ` lets the owner choose a bot and period, build the report, see summary counters and download `nexter-ai-<bot>-<from>-<to>.json`.

## Consequences

- No schema change: the report is assembled from existing bot tables and quote samples.
- `bot_signals` has no history; per-decision context is preserved in `bot_trades.signal`, while quote and event series provide surrounding context.
- Large ranges are capped by downsampling; the report states that it is a sampled series, not every tick.
- No AI API key, prompt or external call is added. The file is the integration boundary.
- No secrets, signing keys or unrelated ledger data are included.

## Verification

- API e2e builds a bot with a buy and a take-profit sell, then asserts schema version, bot/strategy metadata, summary counts, tokens, trades, equity, quotes and event presence, plus a reversed-range 400.
- E2E opens the `Телеметрия` button in the bot drawer and checks the panel.

## UI location and deletion (2026-11-16)

The report is opened from a `Телеметрия` button inside each bot's detail drawer, not from a separate portfolio tab. The endpoint and JSON schema are unchanged.

Deleting a bot keeps the parent `trading_bots` row archived because the production API role intentionally has no DELETE grant on that table. In one transaction (under the bot-runner advisory lock) the API deletes tokens, positions, trades, equity snapshots and events, resets signals to a tombstone, and stamps `archived_at`; `GET /trading-bots/bots/:id/telemetry` and other bot endpoints then return 404. Global `bot_quote_samples` are shared across bots and are not deleted.

Backtest runs are separate from bots: `DELETE /trading-bots/backtests/:id` deletes the stored run and its candles/trades/equity; the PDF is generated on demand from the run, so no report file remains after deletion.
