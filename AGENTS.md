# Nexter — Agent Guide

This file is the working contract for AI agents in this repository. Read it before starting a task. Product/architecture history lives in `docs/decisions.md` and `docs/adr/`; operational details live in `docs/runbooks/`.

## What this is

Private single-owner personal finance app. No public signup, no multi-tenant features. One `@nexter/api` Railway service + PostgreSQL serves the React SPA. UI is Russian, light theme, USD base currency.

Current product areas:

- crypto ledger, FIFO lots, DEX swaps (BSC first, Ethereum second, non-custodial WalletConnect/Tangem);
- portfolio, watchlist/token base, reports and statistics;
- personal finance in BYN with USD/EUR/CNY accounts and NBRB FX rates, tasks, notes, habits, encrypted vault;
- paper trading robots (`Крипта → Роботы`);
- independent paper `Песочница`: strategy presets, one-strategy historical replays, PDF/JSON reports, action chart and full decision journal;
- DeepSeek settings used by notes/audio; Viber integration lives in the separate `Nexter.Bot` repo.

Removed (ADR 0090): `ИИ-торговля` module/UI/contracts/API/tab and the bot backtest module/UI/API/contracts/`backtestDefault*` settings. Do not reintroduce them. `ai_*` and `bot_backtest_runs` tables and AI-origin bot columns remain dormant; do not drop them without a separate approved destructive migration and backup.

## Current state (2026-12-04)

- APR write-off, per-order selection, stale recovery filtering and daily capital steps (2026-12-05) are deployed as `576cdb4` / `137994b5-b6bf-4e78-a9bc-3efe0244f503`: APR group `61829e98…` was written off with audited adjustment `fab1514b-69fe-4e0e-8185-05b6dc9cb73e` (`41 APR / 4.77855478 USD` to Equity); all APR lots are zero and the group is closed. In Crypto → Overview the check icon selects an order for bulk close while the rest of the row opens that single order. `SwapRecoveryPanel` hides terminal `CANCELLED`/`FAILED` swap orders that still have `PENDING` reconciliation state. `CapitalAlertService` now measures the **daily** move from the start-of-day anchor in the owner timezone and alerts on new signed 5% steps (±5%, ±10%, …), sampling every 5 minutes; the day anchor is kept while the toggle is off. Production has 65 migrations, `/health`/`/ready` 200, bundle `assets/index-BmXyzTRO.js`; `viber_capital_change_enabled` is now `true` and `capital_alert_state` is version 2 with a 2026-12-05 baseline. Fresh backup `nexter-2026-12-05T00-29-10-572Z.dump.enc` (dump SHA-256 `31e4c3b0b7a8c72c3ab1267e8c0485798cea193625af25d02fa8c80d2d7971b7`, encrypted `6a75c2a19cab792a9a8afe9bce29bc12a299a48a6041fbf7243c01e902a8d745`). Rollback image `9caed099-c178-4545-80b7-4f99c35297a8` (`4d4a9e5`); no migration in this batch. Tests: full `pnpm test` 327 passed / 202 skipped, format/lint/typecheck/build green, Playwright phase5 1/1, capital-alerts e2e, `isProcessingOrder` and dashboard tests. See ADR 0107 and ADR 0103.

- Dashboard tasks, Orders filters, capital toggle and POP price impact (2026-12-05) are deployed as `4d4a9e5` / `9caed099-c178-4545-80b7-4f99c35297a8`: the Crypto → Overview capital toggle is removed (Settings → ViberBot only); the dashboard list now uses the same `dashboardTasksForToday` set as the aquarium, so completed-today rows are visible and the label reads `Выполнено X из Y за сегодня`; the Orders page search/asset/date filters and "Нажмите на блок..." description are removed; Kyber quotes without `priceImpact` now fall back to the app's market quote instead of the provider's inconsistent USD values, unblocking the 10 USDC → POP buy while keeping the real impact gate. Production has 65 migrations, `/health`/`/ready` 200, bundle `assets/index-Bwft2Kw-.js`; capital toggle remains `false`. Pre-deploy encrypted backup `nexter-2026-12-04T21-59-17-690Z.dump.enc` (dump SHA-256 `fc70c9c6b6ab138c1ee7b1b9fccc0f74bd2167ad733348fb43aeae0db2f1fe3a`, encrypted `4ccd9093416a983c3ad02ac3442fc60541dbdf47642862b6ff9069a95eccd646`). Rollback image `0dc3c2a0-3272-489f-958f-e004036a366a` (`5669830`); no migration in this batch. Tests: full `pnpm test` 325 passed / 202 skipped, format/lint/typecheck/build green, Playwright dashboard-aquarium and phase5 1/1, swap price-impact e2e. See ADR 0106.

- Bulk close, coherent robot stats and capital alerts (2026-12-04, migration `0064`) are deployed as `5669830` / `0dc3c2a0-3272-489f-958f-e004036a366a`: Crypto → Overview can select several orders for one token and close them with one swap (amount locked, sell drawer beside the consolidated modal); robot cards/rows now share the selected period with `PF = Прибыль / Убыток` and per-bot `periodStats`; `CapitalAlertService` sends Viber messages when the **daily** capital move reaches a new signed 5% step (±5%, ±10%, …), samples every 5 minutes, and keeps the start-of-day baseline in `settings.capital_alert_state`. Production has 65 migrations, `/health`/`/ready` 200, bundle `assets/index-CcbszMlG.js`; `viber_capital_change_enabled` is `false`, so no capital alerts are sent until the owner enables the toggle in Settings → ViberBot (the Crypto → Overview shortcut was removed on 2026-12-05). Pre-deploy encrypted backup `nexter-2026-12-04T20-26-06-671Z.dump.enc` (dump SHA-256 `5fc6c84a80a6c458c3dae3120d07d3a0ac71ecd772e0bd5ff01ddc325978a82c`, encrypted `ac3d586a41c857a6ea6fd5eea28c5c1910f29df30d29a8c9e4bb571241175b3f`); restore check passed on the pre-migration dump (64 migrations, 1 user, 8 accounts, 917 transactions, 112 orders, dump SHA equal). Rollback image `ee64b273-f590-4f2f-b06e-4ec44149e7d6` (`dd7c49f`); `0064` is additive and inert for the old image. Tests: full `pnpm test` 325 passed / 202 skipped, format/lint/typecheck/build green, Playwright phase5 and swap 1/1 each, API e2e for multi-group accounting, robot stats roll-up and capital alerts. See ADR 0103/0104/0105.

- Swap intent reconciler (2026-12-04, migration `0063`; deployed as `2edcfad` / `d8260276-875f-4c73-a426-65e7e8c6115d`): the chain indexer now adapts `eth_getLogs` ranges and falls back to block scanning, indexes `indexed_transactions`, tracks coverage/reorgs and backfills from the oldest open order. `SwapReconcilerService` matches token flow (including native output via router `Swapped`), confirms/accounts without a manual hash, and `SwapAccountingRepairService` retries accounting with backoff and cash-equivalent inflow repair. The UI no longer accepts manual hashes; `ACTION_REQUIRED` has a minimal review panel, and `LEGACY` orders stay untouched (including `fa105e26…`). Production has 64 migrations; all 112 existing orders are `LEGACY`; `SWAP_RECONCILER_ENABLED` and `SWAP_REPAIR_ENABLED` are off and `SWAP_RECONCILER_DRY_RUN` is on, so no automatic confirmation/accounting is active. `/health`/`/ready` 200. Post-deploy encrypted backup `nexter-2026-12-04T18-23-07-502Z.dump.enc` (dump SHA-256 `53e40e46d8a6d21762d9bf7a637f70b2f93496169334cd27b89a21269b6452f4`, encrypted `16358ea94e46cd0d3bd046a332e58e8b760f6429eaad0798ad0c210578c6c043`) was taken after the additive migration; there is no pre-migration backup because the push auto-deployed before the rollout gate. Rollback is flags-off plus the additive `0063` drop script or a restore. Tests: swap matcher 6/6, reconciliation 3/3, reconciler 20/20, swap e2e 54/54, web 316/316, Playwright swap 1/1. See ADR 0101 and the reconciler spec/runbook.

- Failed-swap reconciliation (2026-12-04, migration `0062`) is deployed as `5d4a142` / `b84db9b1-920f-4715-8314-dd2aede72301` (migration applied at 12:29 UTC): the 10:56 XNY → USDC order `c0a45b56…` (tx `0x39b51fae…`, block `137366899`) had landed `63.979386…` USDC but was marked `FAILED` on `calldata_mismatch`; the missing inflow blocked the 11:58 USDC → POP buy. `0062` restored the order to `CONFIRMED` with the real block/executed amounts and wrote a `swap.order_reconciled` audit entry; the tracker accounted it and closed group `d5c06a92…` (`proceeds 63.97938602`, realized `-36.02061398`), then accounted the 1,272,644.355627 POP buy. Production has 63 migrations; POP lots are `20,715,374.865316450256060743`; wallet USDC `0.130388921062249036`; wallet XNY `0`. Pre-repair encrypted backup `nexter-2026-12-04T12-27-23-438Z.dump.enc` (dump SHA-256 `84c8ee383e91bb617d7742efb998d3bec518b60c1f8e86f12ae49dd9bc60b066`, encrypted `d00a165db279c3e98eb8a41f623637a1ce2bfa4fa8232e88473676cc1f3a347f`). See ADR 0100.

- Fast wallet hash recovery (2026-12-04, no migration) is deployed as `c973a8f` / `e35d4356-822d-402b-b8bc-699d6370911d`: swap signing now probes the chain after 2 s and every 4 s, polls the order during signing/approval, settles the pending WalletConnect wait with the recovered hash and skips a duplicate submit; the stall timeout is 45 s. No API, schema, ledger or security-gate change. See `docs/decisions.md`.

- Swap-close partial P&L fix (2026-12-04, migration `0061`) is deployed as `0266408` / `d8b6df65-2152-4ef4-8449-813d767654e2`: swap consumption now uses the received `outUsd` as proceeds instead of the pre-swap `inUsd` (code `fb27d40`). The repair migration corrected 19 historical swap disposals (`proceeds 1390.89319278 -> 1400.70747497`) and wrote `accounting.swap_proceeds_repaired`; partial POP now shows proceeds `0.11166995` and realized `-0.02776633`. Pre-repair encrypted backup `nexter-2026-12-04T11-14-00-031Z.dump.enc` (dump SHA-256 `a606a7d8e7e9df7f1df4175d617a27c24b53d9aeb25948a76fa366d3b4f70f89`, encrypted `c202a5194c2dc7a6af0be54c92f9d9c41a0888a604e16234062192e371108b80`); restore check passed. Production has 62 migrations; `/health`/`ready` 200. See ADR 0099.

- Dashboard note rows show the notebook icon and a bookmark pin/unpin action (same `updateNote` path as `Заметки`); toggling invalidates both `notes` and `dashboard-notes`. Deployed as `2e4851a` / `0f25d576-acf7-4d07-99b2-c5a3f3e7b671`, bundle `assets/index-BJzTRX7j.js`. No migration or backend change.

- **Sandbox live/legacy cleanup (2026-12-04, destructive migration `0060`) is deployed as `fc1ad8f` / `1d99f6f0-d4b8-4cc2-986b-b92f46ab7839`.** The sandbox UI is now only `Стратегии` + `Прогон`; `/overview`, `/runs` and all live controls/read routes are removed. New replays require a frozen `strategyKey`; `sandbox-core` is provider-only and the legacy `DecisionEngine`, regime classifier, ranker, allocator, token state, indicators and live runner/tick/broker are deleted. `0060` deleted the six legacy `strategy_key is null` replay rows and dropped `sandbox_reports`, `sandbox_intents`, `sandbox_equity_points`, `sandbox_ledger_entries`, `sandbox_trades`, `sandbox_positions`, `sandbox_events`, `sandbox_run_tokens` and `sandbox_runs`; `sandbox_tokens`, `sandbox_candles`, `sandbox_replays` and `strategy_presets` remain. Production has 61 migrations, 1 factory run (`Q_#1`), 1 preset, `/health`/`/ready` 200, bundle `assets/index-DZQcTemp.js`, and an owner-scoped `sandbox.legacy_cleanup` audit entry. Pre-drop encrypted backup `nexter-2026-12-03T23-29-01-219Z.dump.enc` (dump SHA-256 `3deddf3c93d9c2108a52afa6a7160905ad7ca0d19a696fd89d671d80ec7f4b90`, encrypted `960fba4283ca1f9e00d6cac3bafa8fee2342d7bfb2f224a2dd6faddbbf9f7c9d`); restore check passed (87 tables, 60 pre-drop migrations, 1 user, 8 accounts, 908 transactions, 6 live runs, 7 replays, ledger sums equal, zero orphan invariants; only live bot snapshot/quote rows moved). Rollback image `56170dbb-d12b-488f-b338-02820f3b4d06` (`f9bfeb5`). Follow-up `cf7a9c7` / `d18f23f1-ccd4-4ed7-8957-a0ef9867dee7` removed the broken diagnostics CLI and updated stale project/workflow docs; follow-up `177702c` / `e40888a9-46cf-449c-8dbf-8b85baf7de41` removed the remaining legacy decision types, added missing-strategy guard tests, refreshed stale comments and dropped the unused `tsx` dependency. Stage 3 evidence is intentionally gone; there is no read-only archive.

- Strategy factory foundation (2026-12-03, migration `0059`) is deployed as `b12d8ea` / `252988f8-d697-494c-922c-00df9b266a6a`: the 14 bot strategies now live in `@nexter/strategies` with `defineStrategy`, an explicit registry, `strategy:new` scaffold and contract tests; additive `0059` adds `strategy_presets` plus `sandbox_replays.strategy_key/strategy_version/strategy_params/preset_id/verdict/favorite/notes` with app-role SELECT/INSERT/UPDATE and no DELETE on presets. Owner-scoped preset CRUD/promote/archive validates params through the registry and audits every mutation; `sandbox-core` has a generic `StrategyDecisionProvider`; `PaperRunner` runs one strategy per replay with exposure/cash-buffer/min-order sizing and one position per token while the legacy DecisionEngine/regime path remains for old replays and Stage 3. The UI adds the `Стратегии` tab, strategy/params in `Прогон`, journal favorite/verdict, and promoted-preset prefill in robot creation. 60 migrations applied, bundle `assets/index-BVgeiH0u.js`; `/health`/`/ready` 200. Pre-deploy encrypted backup `nexter-2026-12-03T18-11-06-898Z.dump.enc` (dump SHA-256 `1cbbcd09cd6bdd750becdf4b8f80480f2bdd4bf249396c700c46ee9499db631b`, encrypted `ee2471bf363ce355a52159609a1d522e581f46a9884cb3ffe36e287597db55f2`); restore check passed (86 source tables / 87 after `0059`, 1 user, 8 accounts, 905 transactions, 6 paused runs, ledger sums equal, zero orphan postings/lots/consumptions; only live tables moved after the dump). Rollback image `114c615d-2196-49c1-9f24-1178c4c95e68` (`afb47a1`); the first factory build `e7846bc2` failed because the Docker deps stage omitted `packages/strategies/package.json`, fixed in `b12d8ea`. Stage 3 paused=6, untouched.

- Production: `afb47a1`, deployment `114c615d-2196-49c1-9f24-1178c4c95e68`, migration `0058` applied (59 migrations), bundle `assets/index-re4fzjIE.js`; `/health`/`/ready` 200.
- Robot aggregate stats cards (2026-12-02, no migration) are deployed as `afb47a1` / `114c615d-2196-49c1-9f24-1178c4c95e68`: read-only `GET /trading-bots/stats?period=today|7d|month` and six compact cards (`PL`, `Прибыль`, `Убыток`, `PF (средний)`, `Бюджет`, `PL %`) above the Robots list, with realized sell-only aggregates, archived exclusion, stopped/draft inclusion, owner-timezone periods, PF average over bots with non-zero loss and PL % of the current budget. Pre-deploy encrypted backup `nexter-2026-12-02T21-05-13-735Z.dump.enc` (dump SHA-256 `814023ac3f0d5f3af906ad89c8f00afbb78945b6442b75f4cb3a4d864069e3b9`, encrypted `490b2600fe330b3188b1be1e654e0e4ad08b8e5c10ac958f7db0a0bda960f31d`); restore check passed (59 migrations, 1 user, 2 dashboard accounts, 903 transactions, 6 paused runs). Rollback image `f0c113a0-bb5d-4052-a2ec-33cf30be3fcd`; Stage 3 paused=6, untouched.
- Dashboard five-row unification (#413) is deployed as `26432bd` / `f0c113a0-bb5d-4052-a2ec-33cf30be3fcd`: notifications, notes, tasks and habits use the same row typography (14px semibold title, 11px meta/body, `px-2.5 py-1.5`, centered content), show five rows each, and fill their parent cards with equal 5-track grids (`grid-rows-5 gap-1`); tasks/habits keep `Развернуть` + hidden count and switch to a normal stack when expanded, and the unread badge is back in the notifications header from 1700px while `Очистить` stays hidden below 1700. Pre-deploy encrypted backup `nexter-2026-12-02T18-37-50-985Z.dump.enc` (dump SHA-256 `9ac0d673022b779f9790b6cd23bcd9e8a36a1496f34b231e8e015ac96d51927c`, encrypted `478b4a29c33788e2976a901c0670986c34c16b4046ace4f570a5b9161c86d1ac`); restore check passed (59 migrations, 1 user, 4 dashboard accounts, 903 transactions, 6 paused runs). Rollback image `2b8529eb-d040-4eeb-bfaa-6274b6d5ac96`; Stage 3 paused=6, untouched.
- Dashboard row-fit hardening (#412) is deployed as `83ebcdf` / `2b8529eb-d040-4eeb-bfaa-6274b6d5ac96`: compact notification rows are fixed at 68px and note/task/habit rows at 64px with overflow hidden, and the dashboard notifications header no longer renders the aggregate unread badge (per-row `новое` badges and the sidebar count remain). This keeps four rows inside their cards under CI Linux font metrics. Pre-deploy encrypted backup `nexter-2026-12-02T17-33-39-593Z.dump.enc` (dump SHA-256 `345ff816fc0eeaa5a23be6d00a1db831555495523eff2275da966f176a47930b`, encrypted `66c5a64e84263008e88747fe56de6bfd4288f3c1edb6487611b131d398f53ad2`); restore check passed (59 migrations, 1 user, 4 dashboard accounts, 903 transactions, 6 paused runs). Rollback image `0d2fb8f4-01d1-45db-96d4-7538c8b562a2`; Stage 3 paused=6, untouched.
- Dashboard v3 layout follow-up (#411) is deployed as `1231461` / `0d2fb8f4-01d1-45db-96d4-7538c8b562a2`: the `Дашборд` page heading is removed, the `xl` grid fills `calc(100dvh-6.5rem)`, dashboard rows are compact/bounded (one-line notification title/body, one-line last-edited note meta, compact task/habit rows), and the notifications `Очистить` action hides below 1700px so the header stays one line. Four notification/note/task/habit rows fit inside their cards at 1440×900 and the grid reaches the main content bottom (covered by E2E). Pre-deploy encrypted backup `nexter-2026-12-02T17-00-21-492Z.dump.enc` (dump SHA-256 `758eea4df3b80a6b3eaf08c569f38fb512ff055657d88801a9b929a6659ce9c3`, encrypted `fe1f4253ff0d83e52fd2982b76c9c4df134e992494a36ea18b0484798cefa8a2`); restore check passed (59 migrations, 1 user, 4 dashboard accounts, 903 transactions, 6 paused runs, zero orphan invariants). Rollback image `2caeeb4a-2b6b-474b-a696-06d95f074f32`; Stage 3 paused=6, untouched.
- Dashboard v3 (#410) is deployed as `07ddcb1` / `2caeeb4a-2b6b-474b-a696-06d95f074f32`: owner-selected finance accounts via additive `0058` (+ backfill of active card/cash), `GET/PATCH /finance/dashboard-accounts` with before/after audit, `Настройки → Финансы и курсы → Дашборд` checkboxes, empty selection `0,00 BYN` + hint, one-shot NBRB rate refresh for BYN equivalents, and an `xl` viewport-fitting layout with four-row notifications/tasks/habits/notes, `Развернуть`/`Свернуть` + hidden count and no per-row `Открыть` on the dashboard. Pre-deploy encrypted backup `nexter-2026-12-02T15-48-44-869Z.dump.enc` (dump SHA-256 `c26bd7104ac9ba77e1d9f620ac3088004959f7b5bae00a3beb129fc42d61c618`, encrypted `6a432727dde6aed33e92662cce4e03c0e41b0ff49b99dd08c9250b0f999ecd68`); restore drill passed (85 tables, 58 pre-deploy migrations, 1 user, 903 transactions, 451 trade groups, 456 lots, 2,382 sandbox events, zero orphan invariants). Rollback image `1e07f39c-f502-4106-99fc-d3913f46283d`; Stage 3 paused=6, untouched.
- Dust write-off (#398) is deployed as `8116110` / `c4a017b6-b285-484c-9e70-85900f56c90e`: the close-order drawer offers `Списать остаток` for remaining value up to $0.10 and 0.1% of the original lot, creates an audited zero-proceeds adjustment, realizes the residual cost as a loss and closes the group; reconciliation treats a <= $0.10 difference as dust when a price is available. Pre-deploy encrypted backup `nexter-2026-11-29T22-05-37-201Z.dump.enc` (dump SHA-256 `af32f35d81d686eae7ec80a6e4b31e40df6b0bd2e938f694ee51bc0ed8ba0d0b`, encrypted `00f8109715ad2fb78f75346511323fbdcaf8cfa9eec4f2338115070461f01ef3`); rollback is the previous image `6935cdea-da9d-4371-aba7-224e76b423f6`; no schema change.
- Wallet recovery and partial-trade display (#397) is deployed as `652ccec` / `6935cdea-da9d-4371-aba7-224e76b423f6`: the trade drawer polls a stalled order, `POST /swap/orders/:id/recover` adopts an exact on-chain match, sell amounts use token decimals, and partial trades show remaining cost basis plus realized/unrealized P&L. Pre-deploy encrypted backup `nexter-2026-11-29T20-58-08-078Z.dump.enc` (dump SHA-256 `2376ea185f744229a82d37cfd0b2e6a5f0a2efd951d7729c2174a8ed43a39ec7`, encrypted `f6d90b06113e741ddebf2350e0137dd938e9ac00ab9b63fcf554330c11b22beb`); rollback is the previous image `ea82ba21-b898-41d7-abd5-e0d6a92452fe`; no schema change.
- Operations/chart/protection cleanup (#393) is deployed as `ae72d6f` / `a34201da-9e8e-48ba-b8a8-ea7996a52c20`: operations filters left/search right with no journal subtitle, new trades start with empty TP/SL, Kyber preview uses 10s only in gateway mode and 30s on fallback/after 429, and the finance chart uses thin paired bars with a cursor tooltip.
- Kyber preview race guard (#391) is deployed as `687f4a1` / `c0b140e2-6b76-454c-b346-eae005410220`: while the 500ms amount debounce is pending, the 10s preview interval is paused and the old preview query is cancelled, so a timer tick cannot race the new amount.
- Kyber quote refresh (#389) is deployed as `9e1da76` / `6206b42e-535d-4c5b-97ae-4a7f60c66a8a`: the trade modal refreshes the preview every 10s while visible and idle, matching KyberSwap; preview/route caches are 10s so quote never reuses an older route. Polling stays off in background, manual/delayed/success states.
- Kyber call reduction (#387) is deployed as `cb2683e` / `4310937d-9a37-4a55-9f3e-ae657e319bd7`: preview polls are gone, quote reuses a fresh preview route, identical previews are single-flight, preview requests are abortable, and the unused exchange drawer is deleted.
- Token drawer polish (#385) is deployed as `b7f5205` / `77c3e9aa-07ee-44f9-903b-469a25f1748b`: stats order is price/cap/volume/liquidity then 24h/7d/30d/1y, swap+group share a two-column row with red/green swap state, and contract blocks have copy buttons.
- Segmented submenus (#383) are deployed as `f63b21d` / `44da0ed2-2c03-4db8-9721-4fcce3840197`: a shared `SegmentedControl` (bordered light container, green selected pill) is used for Crypto tabs, Statistics/Finance periods, equity range, trades views, on-chain/manual mode and all `TabGroup` filters/sorts.
- Crypto overview/sandbox layout (#381) is deployed as `aff1a3a` / `230cc929-b463-4766-a4e4-cc8607d668b7`: `Обзор` shows `Профит-фактор` instead of free cash, and `Песочница` is the Crypto tab after `Роботы` with no standalone main-menu entry; `/sandbox` embeds the sandbox page under the shared Crypto header.
- Statistics/Finance chart tooltips (#379) is deployed as `68e4e5e` / `d946043f-96ef-46ad-942e-c1703e50e14f`: the monthly P&L points show near-point value tooltips on hover/focus, Finance `Последние 12 месяцев` uses income/expense lines with points and a per-month tooltip, the Overview equity chart is 150px tall with dense KPI cards, and preset dates use the account timezone. Statistics still opens on `Всё время`.
- Crypto token base cleanup and statistics chart (#377) is deployed as `de50fc8` / `236f478c-8123-4d91-8f9c-74e425693e7f`: the Overview favorites block is gone, `Купить` is on default-group token rows, each token shows all-time realized P&L, the list opens on `Избранное`, `Добавить актив` is a contract-search drawer, tags/links/investors/priority are removed from the UI (columns dormant), operation rows are uniform, and the statistics chart is a static no-hover line/area chart.
- Crypto `Статистика` now opens on `Всё время` (the default-period setting is removed), drops the `Разбивка по активам` card, shows the last 6 months in the monthly detail table while the P&L chart keeps 12, and uses a flat period pill row. Deployed as `7ff1d09` / `0a939643-a3a3-4ee1-b2e1-e4444682f23d`.
- Crypto `Обзор → Портфель по токенам` now shows `Количество` — the sum of remaining amounts across active trade groups — between the market price and the open-order count. Deployed as `0ea405a` / `72a1af4c-aa88-43a4-a98a-bde1225792b3`.
- Crypto `Статистика → Итоги за период` now shows six cards in one row: realized P&L, gross profit, gross loss, profit factor, net deposits and transactions; the win-rate, fees, gas, income, adjustments and net-P&L cards are removed while the monthly detail table remains. Deployed as `65e7b3a` / `a9e499d0-34ee-41b9-bb52-938ddb4c9459`.
- The portfolio equity chart now overlays the live positions/cash point, so `Текущий капитал` matches the live cards instead of the last hourly snapshot. Trade cards use compact token quantities and tight USD formatting; token prices keep their full 8–12 decimal precision, and the close-order amount prefills at 8 decimals. PR #368 / `2ce83ac0-38bb-4da4-9f1a-79d44fa1c1e3` and #369 / `7312b6c0-1899-4d5d-9ccf-d9ba0777de7f`; all six sandbox runs were `running` at deployment time.
- Finance account selectors now show each account with a colour-coded balance badge (green positive, gray zero, red negative) in the operation/transfer drawer; the manual form and the on-chain buy drawer treat `0`/empty TP/SL as disabled, and validation errors are field-specific. The swap fix is deployed as `9ca7341` / `c22f2229-0f26-440c-83c3-8ad4e531365e`; the badges are deployed as `64ca010` / `31997265-0d62-45bb-9976-6ce522d90cf5`.
- The Finance batch (#359/#360/#361/#362) is deployed: account rate validation, top-10 expense categories, equal-height account/category cards, six KPI cards in one row (average expense/day, average income/day, expenses, income, net flow, net capital), a 6-month chart beside 12-month income/expense table, NBRB USD/EUR/CNY rates in `Настройки → Финансы и курсы` with manual overrides/reset/audit, CNY accounts, account-dialog rate prefill, and the Tasks-style `DatePicker` across the dashboard, manual operations, reports, manual orders and trade filters. The Finance `Импорт` tab is removed; legacy crypto `/import` remains. See ADR 0094 and `docs/decisions.md`.
- Pre-deploy encrypted backup for the Finance rollout `nexter-2026-11-28T09-19-12-783Z.dump.enc`: dump SHA-256 `29e9102054187ccfcc2b69d6bbcd4c1ddf661e8e4c344e04eb2e04f5029b9614`, encrypted SHA-256 `18635bf127b0c13b43ba4e5908fc9165e258b36aed92d46d5a068d9d513a4863`. Restore drill passed (82 tables, 1 user, 8 accounts, 877 transactions, 444 lots, 6 sandbox runs, 2,123 sandbox events, zero orphan invariants); migration `0056` applied with `nexter_app` INSERT/SELECT/UPDATE and no DELETE.
- The UI cleanup batch (#340/#341, follow-ups #343/#345/#347/#349/#350/#352/#353/#354/#356/#357) remains deployed: header split into theme/user/wallet/chain groups with an icon-only user and chain switch, server-cached top-10 `GET /market/ticker`, dashboard KPIs in two sections with a 2×2 grid each and no section headings/Stats button, colored closed-trade notification P&L, and calendar-first tasks with files, segmented priority, a custom date picker, tags/recurrence removed from the UI, a compact due/time row with an inline time-reset icon, restored footer actions and a shared attachments panel pinned above the footer. The date calendar floats over the form without shifting content; schedule/description headings are gone; Notes and Tasks use the same attachment component; Notes pin sits on the right with a bookmark icon. The task view switcher is in the toolbar (`Месяц`/`Список`, default Month), month prev/Сегодня/next sit after it before search, the month title is inside the calendar, the calendar legend is right-aligned with view/search, select options have compact padding and a wider popup, the description is full-width and grows to fill the drawer (`min-h-[45vh] flex-1`), and the Notes files panel is pinned to the bottom. The header ticker keeps the last successful top-10 through CoinGecko 429s; `COINGECKO_API_KEY` is still missing in production and a free demo key is recommended for a permanent provider fix. Notes tags are removed from the UI too; task/note tag data stays dormant. Task lists return `attachmentCount`; `GET /tasks/:id` returns full attachments. No destructive migration; existing recurring series/tags remain dormant. See `docs/superpowers/specs/2026-11-27-ui-dashboard-tasks-design.md`.
- Pre-deploy encrypted backup for the UI batch `nexter-2026-11-26T22-31-02-748Z.dump.enc`: dump SHA-256 `265f80bd0f033f1986b2a093177f47078ce194374c211ea590681fc310b50050`, encrypted SHA-256 `a6bf3ed2035446b1c87fc92469591b557ea1fad7d45e698a7d94f9b2937b2deb`. Restore drill restored 82 tables / 206,658 rows with zero orphan invariants; one `bot_equity_snapshots` count/checksum difference was a live bot write during the drill, so the two code-only deploys proceeded.
- The swap gas-limit fix is deployed (ADR 0092): build/ready/approval return a buffered `gasLimit`, and the wallet sends it as hex `gas`. The failed XNY→USDC order remains `FAILED` with `gas_estimate 531977`; no tokens moved and no ledger rows were created. Verify with a fresh order; never retry the old failed order.
- Wallet-response recovery is deployed (ADR 0093, #336/#337): a 90-second stall opens manual-hash recovery, late rejections do not auto-cancel, and `Крипта → Ордера` lists recent `AWAITING_SIGNATURE` and built `CANCELLED` orders. The POP order `fa105e26…` remains `CANCELLED` with a signed build; attach tx `0xfc69a3…9eb1` from that panel to account it. Do not re-sign.
- Pre-deploy encrypted backup for the recovery rollout `nexter-2026-11-26T16-50-27-789Z.dump.enc`: dump SHA-256 `826cf7f6a161596b3796c5a6651a4f2dcdbebd614787e7469248070a03fc70d6`, encrypted SHA-256 `4f59b19294839c4140e8283c53163b07b9db9e6425dfcc9288e02c9b65a6d0d5`. Restore drill restored 82 tables / 205,064 rows with zero orphan invariants; six count/checksum differences were limited to live `audit_log`/`bot_equity_snapshots`/`bot_quote_samples` writes during the drill, so the code-only deploy proceeded.
- Pre-deploy encrypted backup for the gas rollout `nexter-2026-11-26T15-14-45-752Z.dump.enc`: dump SHA-256 `46413c164c6e566a4fec111796bc37464ea14af2bb4319ae2d7ae0ca86f15e91`, encrypted SHA-256 `0c5ebe3570db9fc3bb26aa9dd8d74741e9cde121d4f9c2adfa4198c89408aad0`. Restore drill restored 82 tables / 204,870 rows with zero orphan invariants; four count/checksum differences were limited to live `bot_equity_snapshots`/`bot_quote_samples` writes during the drill, so the code-only deploy proceeded.
- The sandbox visual-cleanup batch (2026-11-25) remains deployed: replay timeline/PDF/favorites/strategies Settings/legacy AI+backtest removal. Its backup evidence: dump SHA-256 `858c4d761c4f8a5a68e189b7811b7b4f46e1e03f40bc4d1889eb2c1c764e568a`, encrypted `ef9f288e80e015420c48c4a93aabe897821a28ec3ae02d4331c59287bbdfbaad`; restore drill passed (82 tables, 194,651 rows, zero orphan invariants).
- Stage 3 live data was intentionally removed by ADR 0098 on 2026-12-04; do not recreate or resume it.
- Stage 4 (real money) remains a separate decision. No real-money code path exists in the sandbox.

## Sandbox rules

- Paper only: no real money, wallets, private keys, signing, swaps or exchange execution.
- Do not change factory decision/risk rules or existing report hashes in UX/doc work.
- `@nexter/sandbox-core` is independent: no imports from `apps/*`, `@nexter/ai-trading`, `trading-bots` or old AI search code.
- Replay worker uses advisory lock `nexter:sandbox-replay-worker`, runs in a worker thread and persists a gzip candle snapshot. The live runner and its `nexter:sandbox-runner` lock were removed by ADR 0098.
- Historical replay artifacts are PDF + JSON. `report.md` is removed for replays, and live-run Markdown was removed with the live sandbox (ADR 0098).
- `GET /sandbox/replays/:id/chart` returns evaluation-window candles plus action markers; `GET …/decisions` re-runs the persisted snapshot on demand and caches in memory. Both are read-only and must not mutate the replay/report.
- New sandbox tokens come only from the default `Избранное` watchlist group via chain+contract. The server re-resolves candidates and rejects arbitrary/ineligible keys (`SANDBOX_TOKEN_NOT_IN_FAVORITES`, `SANDBOX_TOKEN_NOT_ELIGIBLE`). Stage 3 data is removed by the destructive cleanup (ADR 0098); it is not a product path.
- `Прогон` page order: header/subtitle → action chart → PDF/JSON + summary → metrics → strategy/token blocks (full-width, horizontal scroll) → journals (20 rows + `Ещё`). Hashes/seed/technical notes belong in PDF/JSON, not the page.

## Trading robots / strategies

- Robots are paper-only; `bot_*` tables are isolated from the real ledger.
- Strategies are a read-only code registry in `packages/strategies`; params are Zod-validated and stored per bot.
- The strategy reference is `Настройки → Стратегии` (read-only, no test buttons). The Crypto `Стратегии` tab is removed.
- Bot runner ticks every 60 seconds under `nexter:bot-runner`; quotes come only from `market_quotes`.
- Bot creation no longer accepts `aiCandidateId` and never writes `ai_*` tables. Historical `origin='ai'` bots remain readable.

## Non-negotiable rules

1. No private keys, seed phrases, signing keys or exchange execution in the server.
2. No public signup.
3. Wallet connection is non-custodial (WalletConnect/Tangem) and allowlisted; execution only behind simulation, step-up TOTP, per-chain flags and the kill switch. Do not weaken these gates.
4. Money is always decimal strings / Postgres `numeric`; never JS number/float for money.
5. Every mutation must be audited.
6. The ledger is append-only; corrections are new transactions.
7. No secrets in code, prompts, logs or screenshots.
8. Production access only with explicit owner approval for a specific operation; take an encrypted backup and document rollback first.
9. Schema/data changes require an ADR and review.
10. No destructive migrations without backup and explicit approval.
11. Tests, typecheck and lint must pass before merge.
12. Do not change acceptance tests to make them pass.
13. Do not invent financial or tax logic.
14. UI copy is Russian; code identifiers/comments are English.
15. BSC first, Ethereum second; swap tokens are allowlisted.
16. Step-up TOTP is required for swaps above $500.
17. RPO 1 hour, RTO 4 hours.
18. No third-party analytics or trackers.
19. If something is unclear, stop and ask.

## Repository layout

```text
apps/api       NestJS/Fastify API + SPA static hosting
apps/web       React 19 + TanStack Router/Query + Tailwind
apps/e2e       Playwright acceptance tests
packages/contracts  shared Zod schemas/types
packages/db         Drizzle schema/migrations/backup scripts
packages/sandbox-core  independent paper engine (no old AI/trading-bot imports)
docs/adr, docs/project, docs/runbooks, docs/sandbox
docs/decisions.md
```

## Commands

Use `npx pnpm@10.20.0` if pnpm is not globally installed.

```bash
npx pnpm@10.20.0 install
npx pnpm@10.20.0 dev
npx pnpm@10.20.0 build
npx pnpm@10.20.0 typecheck
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 test
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 db:generate
npx pnpm@10.20.0 db:migrate
```

After editing `packages/contracts`, build it before API/web typecheck. DB-backed e2e requires `NEXTER_TEST_DB=1`, `DATABASE_URL`, `SETUP_TOKEN`, `AUTH_ENCRYPTION_KEY` and a local/CI Postgres; locally those tests are skipped.

## Conventions

- TypeScript strict mode.
- English identifiers/comments; Russian UI copy.
- Zod for input/output validation.
- Drizzle for database access; no repository abstraction beyond existing services.
- Small, focused changes; one worktree per implementation task.
- Update `docs/decisions.md` and the relevant `docs/project/*` page when behavior/architecture changes.
- Do not use `any` in the frontend API layer.
- Drawers/dialogs use shared components and reference-counted scroll lock.
- Long report journals show 20 rows and `Ещё`.

## Documentation map

- `docs/project/architecture.md` — system shape, sandbox/robots flows.
- `docs/project/api.md` — endpoint reference.
- `docs/project/trading-bots.md` — paper robots.
- `docs/project/data-model.md`, `security.md`, `operations.md`, `troubleshooting.md` — supporting docs.
- `docs/runbooks/sandbox.md` — sandbox enable/disable, migrations, replay verification.
- `docs/runbooks/operations.md`, `railway.md`, `restore.md` — deploy/backup.
- `docs/adr/` — decisions; ADR 0089/0090 cover the current cleanup batch.
- `docs/sandbox/stage-3-*` — forward validation baseline/incidents/weekly log.

## Definition of Done

- Spec/acceptance criteria clear.
- Unit/integration/E2E tests added or updated and passing.
- `format:check`, `lint`, `typecheck`, `test`, `build` pass.
- Migration reviewed (if any), with backup/restore plan.
- Audit written for mutations.
- Errors handled; UI copy Russian.
- Docs/ADR/runbook updated.
- No secrets.
- Security review for swap/vault/import/bot/sandbox changes.
- Feature flag and rollback plan where relevant; factory runs untouched and Stage 3 remains removed (ADR 0098).
