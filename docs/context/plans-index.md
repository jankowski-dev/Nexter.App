# Plans & specs index

Status values: `deployed` (in production and verified), `in-flight` (current batch), `historical`.

## Active / recent plans

| Date | Plan | Status | Result / notes |
| --- | --- | --- | --- |
| 2026-12-19 | [`docs/superpowers/plans/2026-12-19-trading-overview-top7.md`](../superpowers/plans/2026-12-19-trading-overview-top7.md) | deployed | Removed market tile scales entirely; top 7 tokens (`Топ-7 из Избранного`, 7-column desktop grid); code `c19a299`, deployment `48cae2d7-c6ab-4751-bad0-b00d51ae113a`, bundle `assets/index-kC2xx0S8.js` / `assets/index-BHPsVjP1.css` |
| 2026-12-19 | [`docs/superpowers/plans/2026-12-19-overview-feedback-and-list-perf.md`](../superpowers/plans/2026-12-19-overview-feedback-and-list-perf.md) | deployed | Overview feedback polish (24h change scale, footer cleanup, aligned compact order columns + per-order scale) and further Orders/Tokens speedups (idle prefetch, batched history, cached Intl, shared clock, memoized rows); code `2cbf78a`, deployment `0a32b0e5-84da-4012-a564-d7e077e766bb`, bundle `assets/index-PNZIbhyy.js` / `assets/index-DooSwnWA.css` |
| 2026-12-19 | [`docs/superpowers/plans/2026-12-19-trading-navigation-performance.md`](../superpowers/plans/2026-12-19-trading-navigation-performance.md) | deployed | Trading navigation performance: overlay delay fix, `/auth/me` cache, intent prefetch, Tokens single fetch, Statistics animations off; median transition 1243 -> ~298 ms; code `9f40979`, deployment `5cc71ca3-9858-410e-8eaa-d45c2867f04b`, bundle `assets/index-PrTWxvTz.js` / `assets/index-CXnYzcjM.css` |
| 2026-12-19 | [`docs/superpowers/plans/2026-12-19-trading-overview-hybrid-d.md`](../superpowers/plans/2026-12-19-trading-overview-hybrid-d.md) | deployed | Owner-approved hybrid D Overview: full-width market tape, refactored manual/bots cards, kit-token CSS, responsive breakpoints, review fixes; code `9a10470`, deployment `6e7f9504-041e-4484-9853-5e10d00c96e6`, bundle `assets/index-m8Dlwg6r.js` / `assets/index-CXnYzcjM.css`; spec [`2026-12-17-ui-v2-rollout-design.md`](../superpowers/specs/2026-12-17-ui-v2-rollout-design.md) Hybrid D section |
| 2026-12-19 | [`docs/superpowers/plans/2026-12-19-owner-ui-finance-batch.md`](../superpowers/plans/2026-12-19-owner-ui-finance-batch.md) | deployed | Overview cleanup + забыть positions, Finance cleanup + capital accounts, approved Variant A Finance modals, Journal entry drawer/asset picker; spec [`2026-12-19-owner-ui-finance-batch-design.md`](../superpowers/specs/2026-12-19-owner-ui-finance-batch-design.md); migration `0066`; code `873f868`, deployment `e889f6f9-da3f-4ca7-ba4f-68a2a9ca319c`, bundle `assets/index-qrbbG4Ql.js` / `assets/index-NgMzIoA3.css` |
| 2026-12-19 | [`docs/superpowers/plans/2026-12-19-ui-kit-finalization-and-context-pool.md`](../superpowers/plans/2026-12-19-ui-kit-finalization-and-context-pool.md) | deployed | UI 2.0 finalization, Journal modal, remaining pages, Context Pool; code `1f9c208` + `8f239ca`, deployment `e9dcb655-8ab7-4286-a158-2a592d8ae507`, bundle `assets/index-XJA4H3D6.js` / `assets/index-gGHBS8EL.css` |
| 2026-12-19 | [`docs/superpowers/plans/2026-12-19-swap-first-time-approval-fix.md`](../superpowers/plans/2026-12-19-swap-first-time-approval-fix.md) | deployed | API fix `d2ef8d8` / `36bfbed6…`, ADR 0112 |
| 2026-12-18 | [`docs/superpowers/plans/2026-12-18-ui-v2-trading-overview-command-center.md`](../superpowers/plans/2026-12-18-ui-v2-trading-overview-command-center.md) | deployed + follow-up | `fb6cfc8` / `671ebd84…`; indent follow-up `fcee0e9` / `4d5c8bc2…`; cleanup in 2026-12-19 batch |
| 2026-12-17 | [`docs/superpowers/plans/2026-12-17-ui-v2-stage-1-settings-workspace.md`](../superpowers/plans/2026-12-17-ui-v2-stage-1-settings-workspace.md) | deployed | `ab27217` / `d9ef8e48…` |
| 2026-12-17 | [`docs/superpowers/plans/2026-12-17-ui-v2-stage-2-trading-finance.md`](../superpowers/plans/2026-12-17-ui-v2-stage-2-trading-finance.md) | deployed | `8a3cebb` / `0aca6243…` + tabs follow-up `caf8c84` |
| 2026-12-17 | [`docs/superpowers/plans/2026-12-17-ui-v2-stage-2b-trade-drawers.md`](../superpowers/plans/2026-12-17-ui-v2-stage-2b-trade-drawers.md) | deployed | `fe75d0c` / `d06dac23…` |
| 2026-12-17 | [`docs/superpowers/plans/2026-12-17-finance-redesign.md`](../superpowers/plans/2026-12-17-finance-redesign.md) | deployed | `6c43925` / `e14e1d46…` + typography fix `6cb38c6` |
| 2026-12-15 | [`docs/superpowers/plans/2026-12-15-unified-trade-drawer.md`](../superpowers/plans/2026-12-15-unified-trade-drawer.md) | deployed | `4d360d1` / `9beff210…` |
| 2026-12-15 | [`docs/superpowers/plans/2026-12-15-auth-scene.md`](../superpowers/plans/2026-12-15-auth-scene.md) | deployed | `9a68813` / `300cd43c…` |
| 2026-12-14 | [`docs/superpowers/plans/2026-12-14-trade-drawer-redesign.md`](../superpowers/plans/2026-12-14-trade-drawer-redesign.md) | deployed | `d88dcff` / `3c4976f6…` |
| 2026-12-12 | [`docs/superpowers/plans/2026-12-12-trading-orders-journal-tokens.md`](../superpowers/plans/2026-12-12-trading-orders-journal-tokens.md) | deployed | Orders/Journal/token analytics split |
| 2026-12-06 | `2026-12-06-files-section.md`, `studio-design-experiment.md`, `financial-design-experiment.md` | deployed | Files store migration `0065`; theme experiments |
| 2026-12-05 | `2026-12-05-ui-sections-restructure.md` | deployed | Six-section shell (later Workspace merged Secure) |

## Design specs

| Date | Spec | Status | Topic |
| --- | --- | --- | --- |
| 2026-12-17 | [`docs/superpowers/specs/2026-12-17-ui-v2-rollout-design.md`](../superpowers/specs/2026-12-17-ui-v2-rollout-design.md) | deployed (finalization + hybrid D 2026-12-19) | UI 2.0 stages 0/1/2/2B, Overview command center, indent follow-up, finalization, hybrid D |
| 2026-12-17 | [`docs/superpowers/specs/2026-12-17-finance-redesign-design.md`](../superpowers/specs/2026-12-17-finance-redesign-design.md) | deployed | Finance four tabs, statistics v1 |
| 2026-12-16 | `2026-12-16-trading-statistics-cockpit-design.md` | deployed | `/trading/statistics` cockpit |
| 2026-12-16 | `2026-12-16-statistics-polish-and-lock-scene-design.md` | deployed | Statistics typography, app-lock scene |
| 2026-12-16 | `2026-12-16-filter-tabs-and-closed-orders-design.md` | deployed | FilterTabs, closed-only Orders, sorting |
| 2026-12-15 | `2026-12-15-order-modal-redesign-design.md` | deployed | `.om-modal` order/journal redesign |
| 2026-12-15 | `2026-12-15-unified-trade-drawer-design.md` | deployed | Unified trade drawer + automatic dust cleanup |
| 2026-12-15 | `2026-12-15-auth-scene-design.md` | deployed | Auth scene |
| 2026-12-14 | `2026-12-14-trade-drawer-redesign-design.md` | deployed | Trade drawer redesign |
| 2026-12-05 | `2026-12-05-ui-sections-restructure-design.md` | deployed | Section navigation restructure |
| 2026-11-27 | `2026-11-27-ui-dashboard-tasks-design.md` | deployed | Dashboard/tasks cleanup |

ADRs: `docs/adr/` (latest ADR 0112 — first-time ERC-20 swap approval fix; ADR 0100–0111 cover swaps/overview/orders/etc.; ADR 0099/0100 swap proceeds repair/failed-swap reconciliation; ADR 0098 sandbox live cleanup; ADR 0090 AI trading removal). Decisions log: `docs/decisions.md`.
