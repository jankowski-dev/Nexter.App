> **ARCHIVED (2026-12-27): HISTORICAL, NOT CURRENT.** Документ перенесён из `docs/context/` (upstream-срез 2026-12-26) для истории; актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Project brief

**Nexter** is a private, single-owner personal finance web app. No public signup, no multi-tenancy. One `@nexter/api` Railway service serves the React SPA and API backed by PostgreSQL. Primary navigation and section headings are English; operational UI copy is Russian; light theme is default; USD is the base accounting currency; personal finance uses BYN with USD/EUR/CNY accounts and NBRB rates.

## Current product areas

- **Dashboard** — capital, finance snapshot, task aquarium, notifications, today tasks, notes, habits (five-row cards at desktop).
- **Trading** — `Обзор`, `Токены`, `Ордера`, `Журнал`, `Статистика`, `Роботы`, `Песочница`:
  - ledger, FIFO lots, trade groups, partial exits, automatic dust write-off;
  - token base / watchlist groups / market quotes and charts;
  - DEX swaps (BSC first, Ethereum second) through WalletConnect/Tangem (non-custodial);
  - trading statistics cockpit and paper robots (`Крипта → Роботы`);
  - independent paper `Песочница`: strategy presets, one-strategy historical replays, PDF/JSON reports, action chart and decision journal;
  - Notion import (`/import`).
- **Finance** — `Обзор`, `Журнал`, `Счета` (internal `Счета / Категории`), `Статистика`; BYN accounts, rates, categories, credit/repayment rules.
- **Workspace** — `Задачи`, `Заметки`, `Секреты` (encrypted vault), `Файлы` (server-side store, 10 MB/file, unencrypted by explicit owner choice).
- **Здоровье** (`health`, flag-gated) — `Питание`, `Тренировки`, `Привычки`, `Статистика`; owner-scoped real data, additive migration `0067`, static recipe/workout catalog, soft-archive habits, strict audit (ADR 0114).
- **Settings** — general/security/interface/Trading/Finance/DeepSeek/Strategies/ViberBot etc. Appearance (`Signal` light, `Signal Dark`, `Студия`) and accent colors live in `Настройки → Интерфейс` (ADR 0115).
- **Auth** — single-owner setup/login, TOTP 2FA, recovery codes, password reset, app lock. Auth scene is a separate full-viewport visual layer.

## Removed / dormant

- `ИИ-торговля` module, AI trading UI/contracts/API and bot backtest module were removed (ADR 0090). `ai_*` tables and `bot_backtest_runs` stay dormant; do not reintroduce or drop without an approved destructive migration + backup.
- Sandbox live/legacy runner and Stage 3 live data were removed by ADR 0098 / destructive migration `0060`. Historical replay is the only sandbox product path.
- Stage 4 (real money) is not started and must not be implied.

## Non-negotiable rules (summary; full list in `AGENTS.md`)

1. No private keys, seed phrases, signing keys or exchange execution on the server.
2. No public signup.
3. Wallet connection/execution only through allowlisted non-custodial flow behind simulation, step-up TOTP, per-chain flags and kill switch.
4. Money is decimal strings / Postgres `numeric`; never JS floats for money.
5. Every mutation is audited; ledger is append-only (corrections are new transactions).
6. No secrets in code, prompts, logs or screenshots.
7. Production access only with explicit owner approval for a specific operation: encrypted backup first, document rollback.
8. Schema/data changes need an ADR and review; destructive migrations need backup + explicit approval.
9. Tests, typecheck and lint pass before merge; do not weaken acceptance tests.
10. Do not invent financial/tax logic; UI copy Russian, identifiers/comments English.
11. Legacy UI must stay untouched when UI 2.0 is off (new features gate on `data-ui-scope` / `useUi2Scope`).
12. No third-party analytics; no schema changes without separate approval.
13. All UI/design changes follow the shared UI Kit 2.0 (`docs/context/ui-kit-rules.md`): reuse shared primitives and tokens, no one-off controls or arbitrary colours/sizes.

## Environments

- Production: `https://nexter.up.railway.app` (Railway project `Nexter System`, service `@nexter/api`, region US West).
- Repository: `jankowski-dev/Nexter.App`; primary branch `main`; local worktree branch in this workspace is `feature/sandbox-live-cleanup` tracking `origin/main`.
- Local test database for Playwright: `postgres://postgres:postgres@127.0.0.1:5432/nexter_test` with `NEXTER_TEST_DB=1` (see `runbook.md`).
- Untracked local mockups live in `design-preview/` and must never be committed or scanned as project code.

## Glossary

- **Trade group / order** — FIFO position opened by a buy and closed (fully or partially) by sells/swaps; UI calls it `ордер` or `сделка`.
- **PL** — the only spelling in UI/API copy (not `P&L`); monetary values are formatted with Russian locale and `$`.
- **UI 2.0 / legacy** — Signal (`signal` default, `signal-dark`) always runs UI 2.0; Studio keeps the optional UI 2.0 toggle and server kill switch `UI_V2_ENABLED` (default `true`), with legacy Studio as rollback. Classic Light/Dark/Financial themes were removed (ADR 0115). `HEALTH_ENABLED` (default `false`, prod `true`) gates `/api/v1/health/*` and the `Здоровье` nav.ilway).
- **Scope** — `data-ui-scope` attribute on `<html>` (`settings-workspace` or `trading-finance`) that gates all UI 2.0 CSS/behavior.
- **Paper** — simulated bots/sandbox isolated from the real ledger (`bot_*`, sandbox tables).
- **Context Pool** — this folder (`docs/context/`), the persistent memory for agents.
