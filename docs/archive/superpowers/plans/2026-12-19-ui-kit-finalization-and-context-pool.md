> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# UI Kit 2.0 finalization, Trading shell and Context Pool — 2026-12-19

Owner batch after the Trading Overview command center and ZEC approval fix.

## Scope

1. **Unified Trading section template**: one frame for all Trading tabs (`TradingSectionLayout`): same `PageHeader` row (min-height 36px), same underline tabs row (16px gap), consistent optional filter row and content gap. Apply to Overview, Tokens, Orders, Journal, Statistics, Robots, Sandbox.
2. **Overview cleanup (screenshots)**: remove abstract quick Buy/Close actions from command strip and let `В работе` fill that space; remove bot rows from «Автоматическая торговля» card; remove `Журнал` link from «Позиции и ордера» header; Market Today top 6 (`Топ-6 из Избранного`).
3. **Tokens**: replace pill `Купить` in token rows with compact plus icon button matching Market Today (UI 2.0).
4. **Notes/Tasks borders**: remove hover/focus frames from borderless title/body fields everywhere (Workspace + Dashboard) by zeroing border width and overriding hover/focus.
5. **Journal modal**: redesign `ManualOperationDialog` into a clean, usable UI: 4 equal mode tabs (including adjustment), clear wallet row, stacked amount cards with receive highlight, labeled USD/reason fields, clean date/note row, consistent footer and error notice; preserve inputs/labels/e2e test selectors where practical.
6. **Finish UI 2.0 rollout**: extend `trading-finance` scope to `/dashboard`, `/trading/robots`, `/trading/sandbox`, `/trading/trades/*`, `/import`; style dashboard cards/feed/aquarium, robots cards/detail/edit drawer, sandbox tabs/cards/replay detail, trade detail; keep Auth scene separate.
7. **Context Pool**: create `docs/context/` structured persistent memory: project brief, architecture/frontend rules, current state/release log, development log, prompt log, plans index, known issues, runbook/commands, machine-readable `index.json`; reference from `AGENTS.md`; audit/update supporting docs.

## Verification

- Unit tests for Overview model/cards, commands, notes/tasks; web typecheck/build.
- Playwright: new/updated `ui-v2-trading-overview.spec.ts` (tab geometry parity across all Trading tabs, no quick actions, top 6, plus buy, no bot rows/journal link), `ui-v2-stage1.spec.ts` (borderless fields), `ui-v2-stage2b.spec.ts` (Journal modal + tokens buy), new UI 2.0 rolled-out pages spec (`dashboard`, `robots`, `sandbox`, `trade detail`, mobile).
- Format/lint changed paths; deploy API/web after backup if production rollout requested.
