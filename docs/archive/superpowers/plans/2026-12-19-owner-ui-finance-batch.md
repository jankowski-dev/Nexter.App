> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Owner UI + Finance Batch Implementation Plan

> **For agentic workers:** execute inline (owner delegated confirmations). Steps use checkbox syntax.

**Goal:** Implement the approved Trading/Finance cleanup, forgotten-position mechanism, configurable capital accounts and Variant A Finance modal redesign.

**Architecture:** additive migration `0066` (`trade_groups.hidden_at`, `finance_accounts.include_in_capital`); API splits active/hidden token summaries and accepts visibility toggle; Finance summary filters capital totals; web adds filter/forget controls, removes duplicate Overview/Finance blocks, redesigns Journal-entry drawer, asset picker and Finance modals with approved UI Kit styles.

**Tech Stack:** Postgres/Drizzle, NestJS/Zod contracts, React/TanStack/Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-19-owner-ui-finance-batch-design.md`

## Global Constraints

- No destructive migrations; additive only, ADR required, backup before deploy.
- Money decimal strings; every mutation audited; Russian UI copy; legacy fallback untouched where possible.
- Never commit `design-preview/`; rebuild web before Playwright.

## Tasks

### Task 1: Schema, contracts, migration `0066`, ADR

**Files:** `packages/db/src/schema/index.ts`, `packages/db/drizzle/0066_*.sql` + meta, `packages/contracts/src/portfolio.ts`, `packages/contracts/src/finance.ts`, `docs/adr/0113-*.md`.

- [x] Add `hiddenAt` to `trade_groups` and `includeInCapital` (default true, not null) to `finance_accounts`; generate/write additive migration with grants matching prior migrations.
- [x] Contracts: `tradeGroupSummarySchema.hiddenAt` (optional/nullable for fixtures), `portfolioTokenSummariesResponseSchema.hidden` array, `tradeGroupVisibilityRequestSchema`, `financeAccountSchema.includeInCapital`, update request schema `includeInCapital`.
- [x] Build contracts and `@nexter/db`; typecheck failing tests caught.

### Task 2: API visibility + capital summary + audit; service tests

**Files:** `apps/api/src/modules/accounting/trade-groups.service.ts`, `trade-groups.controller.ts`, `token-summaries.ts`, `portfolio.service.ts`, tests (`token-summaries.spec.ts`, new visibility e2e/service spec), `apps/api/src/modules/finance/finance.service.ts`, `finance.controller.ts` if needed, finance e2e tests.

- [x] `toSummary` includes `hiddenAt`; `aggregateTokenSummaries` splits active vs hidden open groups (ignores closed/zero-remaining, hidden groups never in active totals).
- [x] `PortfolioService.tokenSummaries` returns `{ data: active, hidden }`.
- [x] `TradeGroupsService.setAssetVisibility` hides/unhides all non-closed groups of asset with strict audit; controller static `PATCH /trade-groups/visibility` before `:id`.
- [x] Finance `toAccount` includes `includeInCapital`; `updateAccount` updates/audits; summary sums assets/liabilities from `includeInCapital` accounts only. Create defaults true.
- [x] Tests for split summaries, visibility audit/access, capital filtering/update; run targeted API tests.

### Task 3: Web data layer and Trading Overview changes

**Files:** `apps/web/src/lib/api.ts`, `trading-overview.tsx`, `trading-overview-command.tsx`, `trading-overview-command-cards.tsx`, `trading-overview-command-positions.tsx`, `trading-overview-command-model.ts`, tests, `ui-v2.css`.

- [x] Add `updateTradeGroupVisibility`.
- [x] Remove `TradingCommandStrip` and `CommandOperationsCard` from UI 2.0 Overview; delete unused strip helpers/tests/CSS; update layout spacing.
- [x] Extend filter to `active|all|losing|profitable`, default active; merge hidden summaries only in `all`; hidden rows dimmed with `Забыть` switch before Buy/Sell; mutation invalidates summaries/positions/dashboard; toggle pending disabled.
- [x] Update subtitle/counts (active orders/tokens, hidden count), empty states; unit tests for model/filters/cards including hidden; Playwright update.

### Task 4: Journal asset picker + JournalEntryDrawer redesign

**Files:** `manual-operation-dialog.tsx`, `journal-entry-drawer.tsx`, `styles.css`, `ui-v2.css`, tests.

- [x] Replace native asset `<select>` with custom searchable picker (TokenIcon, symbol/name, search, listbox roles, check, outside/Escape close); preserve accessible label/name and value semantics (`aria-label`/button text so tests work).
- [x] Redesign `JournalEntryDrawer`: summary header, amount hero, posting cards, grouped details, swap block, linked trade action; preserve all fields/actions; add/adjust component/e2e checks.

### Task 5: Finance cleanup + capital settings

**Files:** `finance-page.tsx`, `finance-overview.tsx`, `finance-journal.tsx`, `finance-accounts.tsx`, `finance.css`, `ui-v2.css`, `settings/finance-settings-page.tsx`, tests (`finance.spec.ts`, component tests).

- [x] Remove `Новая операция` header button on all Finance tabs; remove FX note and center quick buttons; remove Overview accounts totals strip and recent operations card; remove Journal summary strip and bottom info note; remove Accounts summary block; clean unused queries/props/tests.
- [x] Add `CapitalAccountsCard` in Finance settings with account switches calling `updateFinanceAccount`; invalidate summary/accounts; UI copy Russian; update tests.
- [x] Finance overview composition uses only `includeInCapital` accounts; ensure assets/liabilities/net worth mirror summary.
- [x] Update `finance.spec.ts` expectations and add capital toggle coverage.

### Task 6: Finance modal redesign (Variant A)

**Files:** `finance-operation-dialog.tsx`, `finance-dialogs.tsx`, `finance-credit-dialog.tsx`, `finance-category-picker.tsx`, `finance-account-option.tsx`, `finance.css`, `ui-v2.css`, tests.

- [x] Add shared `.fin-*` classes + Drawer panel/header/body/footer markers matching approved mockup (header icon/title/sub, soft surfaces, amount hero, kind grid, currency tabs, seg cards, dest cards, swatches/icon grid, preview row, summary banner, footer split).
- [x] Refactor Operation dialog (expense/income/transfer) preserving labels, validation, category picker/search, account options, quick categories, date, description.
- [x] Refactor Account, Credit, Category dialogs similarly, preserving existing labels/roles for tests; style mobile 390.
- [x] Add component/Playwright coverage for finance modals; visual screenshot review.

### Task 7: Verification, docs, backup, deploy

- [x] Prettier/ESLint changed files, web typecheck/build, full web tests, targeted API tests, Playwright finance + overview + UI2 + regressions.
- [x] Update `docs/decisions.md`, spec/plan status, `docs/context/*`, `AGENTS.md`; fresh encrypted backup; commit/push code; verify Railway; docs commit.
