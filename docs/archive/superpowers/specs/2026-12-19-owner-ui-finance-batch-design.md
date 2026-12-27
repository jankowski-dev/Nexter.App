> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Owner UI + Finance batch — design

Date: 2026-12-19
Status: deployed and verified in production (2026-12-19; owner approved concepts and delegated confirmations)

## Intent

Second owner batch after UI Kit 2.0 finalization: clean up Trading Overview, make forgotten/delisted token positions hideable from Overview only, redesign the Journal-entry modal and the Journal asset dropdown, remove noisy Finance blocks/buttons, make capital account composition configurable, and replace all Finance modals with the approved UI Kit 2.0 concept.

## Trading

1. **Journal asset dropdown** — replace native `<select>` in `ManualOperationDialog` with a custom searchable token picker (token icon, symbol/name, chain/balance hint, search, keyboard dismiss, selected check) matching UI Kit 2.0 menus.
2. **Forget positions** — add `trade_groups.hidden_at` (nullable timestamptz, additive migration `0066`) and `PATCH /api/v1/trade-groups/visibility` `{ assetId, hidden }` (audited, owner-scoped) that hides/unhides all current non-closed groups of the asset.
   - `PortfolioTokenSummary` response gains `hidden` array: `data` contains only active (non-hidden) open groups; `hidden` contains summaries built from hidden open groups only. `TradeGroupSummary.hiddenAt` is exposed.
   - Trading Overview positions block has segmented filter `Все / Активные / Убыточные / Прибыльные`; default is `Активные`. `Все` shows active rows plus dimmed forgotten rows; `Убыточные`/`Прибыльные` filter active rows only.
   - Each token row has a `Забыть` switch before `Купить`/`Закрыть`. Toggling calls the API; hidden rows are dimmed and switch returns them. New buys of the same token create new visible groups; old hidden groups stay in `Все`.
   - Forgotten rows and their groups disappear from Overview summary cards (`Ручная торговля`, `В работе`) because those use active summaries; `Статистика`, `Ордера`, `Токены`, `Журнал` keep all data.
3. **Overview cleanup** — remove `TradingCommandStrip` (duplicate capital strip) and `CommandOperationsCard` (recent operations) entirely from the UI 2.0 Overview; command-center now renders summary cards + positions. Legacy overview stays intact apart from active-only summaries from API.
4. **Journal entry modal** — redesign `JournalEntryDrawer` from a flat detail table into a readable card: header with operation type/date/tone badge, amount hero (posting totals), posting cards via existing `PostingRail`, grouped detail blocks (main info, linked trade, swap execution with explorer link, notes) with consistent `--nx-*`/`om-*` styling. Existing accessible data and `Открыть ордер` action preserved.

## Finance

1. **Capital accounts** — add `finance_accounts.include_in_capital boolean not null default true` in migration `0066`. `FinanceAccount` includes `includeInCapital`; `updateAccount` accepts `includeInCapital` with audit before/after.
   - Settings → `Финансы и курсы` gets a `Капитал` card listing active accounts with switches (`Switch`), saving immediately via `PATCH /api/v1/finance/accounts/:id`; all existing/new accounts start included; archived accounts are not listed.
   - `GET /api/v1/finance/summary` computes `assetsBase`, `liabilitiesBase`, `netWorthBase` only from included accounts; `FinanceOverview` capital card and `Структура активов` use only included accounts. Cash-flow/journal/statistics are unchanged.
2. **Remove Finance noise** — remove `Новая операция` button from Finance header on every tab (Overview has quick `Доход / Расход / Перевод`); remove the FX rates note under them and vertically center the quick buttons; remove accounts totals strip in Overview; remove Journal summary strip and bottom info note; remove the accounts summary block on `Счета` tab.
3. **Finance modal redesign (approved Variant A “Воздушный лист”)** — apply the local mockup `design-preview/finance-modals/index.html` (Variant A) to:
   - `FinanceOperationDialog` (expense/income/transfer): soft icon header, type tabs, large amount hero with quick chips, quick category chips, borderless soft fields, custom category/account pickers, date/title grid, soft textarea; transfer uses paired amount cards + route row.
   - `FinanceAccountDialog`: borderless large name input, visual account-kind grid, currency tabs, balance hero, date/rate fields.
   - `FinanceCreditDialog`: existing/new credit cards, selected credit banner, amount hero, destination cards, summary banner (`Долг после операции`).
   - `FinanceCategoryDialog`: kind tabs, live category preview, borderless name, color swatches, icon grid, preview row.
     Keep existing validation, API calls, labels/test IDs needed by tests. Style via new `.fin-*` classes scoped in `ui-v2.css` (and base rules in `finance.css`/`styles.css` for legacy legibility). Finance modals open in shared `Drawer size="lg"`.

## Non-goals

- No changes to swap/tax/statistics calculations, no real-money code, no AI trading/sandbox live resurrection.
- No legacy theme redesign; Finance/Trading pages remain within existing `data-ui-scope` and legacy fallbacks stay usable.
- No commit of `design-preview/` mockups.

## Verification

- Migration/API/web unit tests updated (contracts, token summaries, finance service, scope, components), web typecheck/build.
- Playwright: `finance.spec.ts` updated for removed button/blocks + capital toggle + modal flows; new/updated trading overview tests for removed strip/ops, active filter, forget/unforget persistence, plus-button, Journal entry drawer; `ui-v2-stage2b` journal asset picker; regressions.
- Production: fresh encrypted backup, deploy via main, verify health/ready/ui-config/bundle markers/routes/unauth 401/67 migrations, docs/context pool updates, rollback image recorded.

## Verification and rollout (documented before push)

- Implementation: migration `0066_owner_ui_finance` (ADR 0113), contracts/API, Trading Overview cleanup + forget positions, Journal asset picker + entry drawer, Finance cleanup + capital settings, Finance modal Variant A (`finance-modal-kit.tsx`, `.fin-*` in `finance.css`).
- Pre-deploy verification: web Vitest **466 passed / 99 files**; contracts **66/66**; web + API typecheck green; API build + web build green; Playwright `finance.spec.ts` 1, `owner-batch.spec.ts` 1 (new: Finance modals Variant A, capital settings, journal cleanup, Journal entry drawer, asset picker, mobile), `ui-v2-trading-overview.spec.ts` 1 (cleanup, default Active filter, forget/unforget persistence), `manual-flows` + `phase5` + `mobile` 3, `ui-v2-stage1.spec.ts` 1 standalone, `ui-v2-stage2.spec.ts` 1, `ui-v2-stage2b.spec.ts` 1, `ui-v2-remaining.spec.ts` 1; API targeted e2e 2/2 (`includeInCapital` capital totals/audit/validation; token summaries visibility split/audit/404/400); `token-summaries.spec.ts` 2/2; changed-path ESLint/Prettier clean.
- Approved concepts: owner reviewed local `design-preview/finance-modals/index.html` (two variants per modal type) and approved; Variant A “Воздушный лист” implemented for all active Finance modals.
- Pre-deploy encrypted backup: `C:\Users\user\nexter-backups\nexter-2026-12-19T13-15-30-000Z.dump.enc` (119,697,494 bytes; plaintext 119,697,459 bytes; dump SHA-256 `29add47aa7511a422c6df5d93c9bc1c6982ffda418d9a6b18d0367b0dd7023c3`, encrypted SHA-256 `7bac7414dc9cf67e6197d204992ecb017ea6b10bf05b43e7066e18a160720234`; xz SHA-256 `9a1420eefd3617cef4972fc55cea77aee72fe183eb26f40f5de36550e521e4b8`; `pg_restore --list` 646 lines / 631 objects / 94 TABLE DATA; round-trip verified).
- Rollback: previous production deployment `e9dcb655-8ab7-4286-a158-2a592d8ae507` (code `8f239ca`, docs `584b4f9`), bundle `assets/index-XJA4H3D6.js` / `assets/index-gGHBS8EL.css`; migration `0066` is additive (columns may remain dormant on rollback). No schema/data restore required.
- Deploy outcome: `873f868` / Railway deployment `e889f6f9-da3f-4ca7-ba4f-68a2a9ca319c` reached `SUCCESS` at `2026-12-19T13:23:55Z`; production bundle `assets/index-qrbbG4Ql.js` / `assets/index-NgMzIoA3.css`; `/health`/`/ready` 200, `/ui-config.js` 200 `no-store` `true`, 17 checked routes 200, unauthenticated settings/finance/portfolio API 401, migration count 67 (columns verified via SQL), markers present and removed blocks absent.

## Follow-up — UI Kit switch and design rules (2026-12-19)

Owner rejected the custom forget toggle (26×15, amber). Replaced with shared UI Kit `Switch` primitive (40×24, primary violet checked) + label `Забыть`; removed custom track/knob/amber CSS; added `docs/context/ui-kit-rules.md` and AGENTS rules. Deployed as `057045b` / `025e27c3-948c-41dc-880c-4a389e656a87`, bundle `assets/index-CBjr54iE.js` / `assets/index-Bg_aIf1a.css`; `ui-v2-trading-overview.spec.ts` passed.
