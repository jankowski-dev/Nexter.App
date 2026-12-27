> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Robot Modals — Variant A «Диспетчерская» + Manual Card Footer

**Goal:** Implement the owner-approved Variant A robot detail/edit sheets under UI 2.0 and ship the manual-trading footer cleanup.

**Architecture:** Both robot sheets stay in the shared `Drawer` primitive (wide right sheet, `robot-sheet` feature class) and reuse UI Kit 2.0 primitives (`Button`, `Input`, `Select`, `Switch`, `Tabs`, `SegmentedControl`, `TokenGroupTabs`, `Badge`, `Card`, `TokenIcon`). Shared tab/filter/segmented rules are extended to `.drawer-panel` so kit controls render consistently inside drawers. No API, schema, ledger or bot-engine changes.

**Tech Stack:** React 19, TanStack Query, Tailwind v4 + scoped `ui-v2.css`, Vitest, Playwright.

**Spec:** Owner-approved local mockup `design-preview/robot-modals/index.html` (Variant A), plus `docs/context/ui-kit-rules.md`.

## Global Constraints

- UI copy Russian; identifiers/comments English.
- Only `--nx-*` tokens; no hard-coded colours or one-off control clones.
- Preserve all existing robot actions and data: start/stop, close positions, telemetry JSON, duplicate, edit, delete/archive guard, strategy guide, token selection, parameters, validation.
- No changes to trading-bot API/accounting/schema.
- `design-preview/` stays untracked and is never committed.

## Review Focus

- Running robot edit: confirm modal still stops the bot before opening settings; cancel keeps the detail sheet visible.
- Duplicate/create flow: name, preset (create only), strategy params, token selection and save validation remain correct after extraction.
- Delete/close positions guards: delete disabled while open positions exist; close positions visible only when positions exist.
- Detail tabs: open/closed order pagination, journal pagination, strategy guide drawer and telemetry download still work with the detail sheet open.
- Mobile 390px: no horizontal overflow in header, hero cards, forms, token grid, or footer.

## Tasks

### Task 1: Manual-trading footer (`CommandTradingCard`)

- [x] Replace the inline `Капитал / % к пополнению / Пополнено` line with a segmented capital strip: icon tiles, stacked label/value, delta pill, separator.
- [x] Tokenise `.toc-capital-*` in `ui-v2.css`; update unit assertions and verify overview Playwright.

### Task 2: Robot detail sheet

- Modify `apps/web/src/features/testing/bot-detail-drawer.tsx`, `bot-equity-chart.tsx`, `bot-stats-panel.tsx`, `collapsible-card.tsx`.
- Add header switch, meta line, `Обзор / Ордера / Журнал` tabs; overview hero KPI cards, chart, strategy/tokens cards, settings collapsible, stats panel, recent events; orders tab with open/closed tables + pagination; journal tab with event list + pagination; footer with delete, close positions, telemetry, duplicate, edit.
- Preserve existing accessible names (`Настройки`, `Параметры стратегии`, `Статистика`, `Телеметрия`, `Дублировать`, `Изменить`, `Удалить`, `Закрыть`).
- Add `onShowStrategy` callback so «Что это?» opens the existing strategy guide drawer.

### Task 3: Robot create/edit sheet

- Extract `apps/web/src/features/testing/bot-form-drawer.tsx` (`BotFormDrawer`, `BotFormState`) from `testing-page.tsx`.
- Sections: `Основное` (name, strategy, create-only preset), `Токены` (search, shared group tabs, 2-column selectable token cards, selected summary), `Стратегия` (description, «Что это?», parameter inputs, static-limit projection), `Риск и исполнение` (budget locked on edit, limits/fees/slippage, summary strip).
- Extend `StrategyParamInputs` with `variant="sheet"` for robot form fields.
- Keep submit validation, pending/disabled behaviour, error display, `Отмена` / `Создать` / `Сохранить изменения`.

### Task 4: UI 2.0 tokens & responsive styles

- Add `.robot-*` feature styles to `apps/web/src/ui-v2.css` on `.drawer-panel.robot-sheet` with `--nx-*` tokens and a legacy `:not([data-ui='v2'])` token fallback block so UI 2.0 rollback stays styled.
- Use `--nx-*` tokens only; desktop 880px sheet, 4-col hero, 2-col cards, responsive 2-col/1-col at ≤720px.
- Extend shared `.ui-tabs`, `.ui-filter-tab`, `.ui-segmented` rules to `.drawer-panel`; add shared `.ui2-unit-input` / `.ui2-icon-select` / `.ui2-danger-ghost` helpers.
- Use the configured `token_settings.robotGroupId` (via `useTokenSettings`) as the default token group for new robots.

### Task 5: Tests, visual verification, docs, deploy

- [x] Update `apps/e2e/tests/bots.spec.ts` for new detail tabs, header start/stop switch, edit sections, token search, locked budget, duplicate and mobile overflow; add optional `ROBOT_SHOTS_DIR` screenshots (legacy + UI 2.0).
- [x] Web Vitest **468 passed / 99 files**; web/e2e typecheck; root workspace typecheck; changed-path ESLint/Prettier clean; web build green.
- [x] Playwright: `bots.spec.ts` 1, `ui-v2-remaining.spec.ts` 1, `trading-navigation-performance.spec.ts` 1, `token-settings.spec.ts` 1, `ui-v2-trading-overview.spec.ts` 1 (all green after rebuild).
- [x] Screenshots reviewed: create/edit/duplicate, detail overview/orders tabs, UI 2.0 overview/bottom/risk, mobile 390 detail/edit, manual-card footer strip.
- [x] Pre-deploy encrypted backup: `C:\Users\user\nexter-backups\nexter-2026-12-19T21-51-21-000Z.dump.enc` (119,563,250 bytes; plaintext 119,563,215 bytes; xz 29,420,832 bytes SHA-256 `a860943cb7aa0d00faa4d283e5839db1dece2a8a37d3dad7afe6159d3744e1d0`; dump SHA-256 `e803fd4ab8049a39029513dd2bfafb4fc6bb94715cf2e58aa887f2b84182008a`; encrypted SHA-256 `224e31ac2b5e5b2c4fdc6bff791e3889abcd0e605c6beea8fed08764f6e19f5b`; createdAt `2026-12-19T21:52:55.640Z`; `pg_restore --list` 646 lines / 94 TABLE DATA; round-trip verified).
- [x] Code commit `73f5e8a` pushed to `origin/main`; production verification and docs follow-up recorded below after Railway rollout.

## Deployment and production verification

- Railway deployment `bc446939-a61a-4fec-800f-e35901dff9a6` reached `SUCCESS` (created `2026-12-19T21:57:25.009Z`, commit `73f5e8a`).
- Production bundle `assets/index-CYB9ygTS.js` (1,888,950 bytes) / `assets/index-C9iz_4J4.css` (474,045 bytes), both 200 `Cache-Control: public, max-age=31536000, immutable`.
- `/health` 200, `/ready` 200 (`database: ok`), `/ui-config.js` 200 `no-store` with `window.__NEXTER_UI_V2_ENABLED__ = true;`; 17 checked routes 200; unauthenticated `/api/v1/settings`, `/api/v1/dashboard/summary`, `/api/v1/portfolio/token-summaries`, `/api/v1/finance/summary` 401; production migration count 67.
- JS markers present: `robot-sheet`, `robot-detail-sheet`, `robot-edit-sheet`, `robot-hero-grid`, `robot-token-option`, `robot-sheet-tabs`, `toc-capital-line`, `toc-capital-fact`, `toc-capital-delta`, `к пополнению`, `Что это?`, `ui2-icon-select`, `ui2-unit-input`. CSS markers present: `robot-sheet`, `robot-detail-sheet`, `robot-hero-grid`, `robot-token-option`, `robot-sheet-tabs`, `toc-capital-line`, `toc-capital-fact`, `toc-capital-delta`, `ui2-unit-input`, `ui2-icon-select`, `ui2-danger-ghost`, `drawer-panel.robot-sheet`; `toc-alloc-inline` and `toc-command-actions` absent from both.
- Rollback target: `48cae2d7-c6ab-4751-bad0-b00d51ae113a` (`c19a299`), or disable UI 2.0 / `UI_V2_ENABLED=false`. No schema/data rollback required.
