> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Filter tabs, closed-only Orders and sorting — design and rollout

Date: 2026-12-16
Status: deployed (`c4d3abd` / `1dee1a14-136a-4aec-bc2e-c181fa2286c1`)

## Owner feedback addressed

1. **Filter tabs use the Tokens/Files design.** Added shared `FilterTabs` (`apps/web/src/components/ui/filter-tabs.tsx`): rounded-full bordered chips with optional leading icon and count, active lavender in Studio, active emerald-soft in classic, inactive white chips. Tokens group tabs and Files type tabs are the reference; future data-filter tabs must use this component instead of `SegmentedControl` or dropdowns.
2. **Statistics tax note removed** from the footer of the Cockpit page.
3. **Filter dropdowns removed across the edited pages.** Only the sort dropdown stays next to search. Sorting was moved next to search in `WorkspaceHeader` for all themes (including classic and financial) and removed from `WorkspaceToolbar`.
4. **Per-page filters and sorting:**
   - Tasks: `Открытые / Выполненные / Все задачи` with counts (calendar continues showing all tasks in the month, completed tasks stay visible there; list rows follow the selected tab).
   - Notes: `Все заметки / С аудио / С файлами` (server `hasAudio` / `hasFiles` filters remain).
   - Orders: `Закрытые / Убыточные / Прибыльные` with counts and sort dropdown `По дате / По прибыли / По инвестициям / По доходности`. Only closed groups are loaded (all pages of `view=closed`, limit 100); losing/profitable and all sorting are computed locally with `Decimal`.
   - Journal: `Обмен / Пополнение / Ввод / Вывод` and sort dropdown `По дате / По сумме`. `Ввод` maps to `type=trade, subtype=buy`; `Вывод` remains `type=withdrawal`; amount sorting uses the largest absolute posting USD value of an operation.
   - Robots: `Все роботы / Работают / Остановлены / Черновики` with counts; strategy tabs and `bot-strategy-tabs` component/test were removed. Sort dropdown (`По PL / По капиталу / По профит-фактору`) stays next to search.
5. **Active orders removed from Orders.** Orders loads only closed trade groups; active orders stay on `Trading → Обзор`. PageHeader/section tabs/action layout follows Tokens: filter chips row below section tabs, card with only closed rows.

## Verification

- Web tests: `434 passed` (added `FilterTabs` render test, Orders filter/sort tests, Journal tab/amount/sort tests).
- Playwright: `statistics.spec.ts` (period chips static + shared classes, tax note absent), `phase5.spec.ts` (closed-only Orders, tabs, sort, Journal tabs, Tasks/Notes tabs), `phase11.spec.ts` (Tasks/Notes tabs), `bots.spec.ts` (status tabs), `manual-flows.spec.ts` (Journal tabs, amount sort, `Ввод` buy rows), `files.spec.ts`, `studio-design.spec.ts` — green.
- `format:check`, `lint` (0 errors; warnings only in untracked local `design-preview/`), `typecheck`, `build` green.
- Note: `token-settings.spec.ts` has a pre-existing stale expectation for a removed bot-dialog text (`Токены из группы «Роботы»`) unrelated to these changes.

## Production rollout

- Backup before deploy: encrypted dump `C:\Users\user\nexter-backups\nexter-2026-12-16T20-18-21-387Z.dump.enc` (40,230,986 bytes); plaintext dump SHA-256 `7d704a95b989f84ab1c68a7aa76ec303e738054c346c1b3d51b69e21160b2d01`; encrypted SHA-256 `50e410c9d5662fa0f68be824e83a4646e85961d4de9f854313e6172776b04883`.
- Baseline before deploy: production commit `3c83e35`, deployment `cfb4daa7-0292-4a0f-91f9-0ab25080bfe9`, `/health`/`/ready` 200, bundle `assets/index-BI4YnC3Q.js`, CSS `assets/index-_NY2dJP1.css`.
- Deployed commit `c4d3abd`; Railway deployment `1dee1a14-136a-4aec-bc2e-c181fa2286c1` reached `SUCCESS`.
- Post-deploy: `/health` 200, `/ready` 200 (`database: "ok"`), `/trading/orders` 200 serving `assets/index-BUqln7Cq.js` and `assets/index-_NY2dJP1.css`; lazy chunk `assets/crypto-statistics-page-CUjBeE7g.js` 200 (503,630 bytes); routes `/trading/statistics`, `/trading/journal`, `/trading/robots`, `/workspace/tasks`, `/workspace/notes`, `/login` all 200; unauthenticated statistics API 401; no 5xx in deployment logs.
- Migrations: unchanged at 66; no schema or data migration.
- Rollback: redeploy previous image `cfb4daa7-0292-4a0f-91f9-0ab25080bfe9` (commit `3c83e35`) in Railway, verify `/health`, `/ready` and previous bundle. No database restore or migration reversal is required for this code-only change; the encrypted backup above is the fallback for unexpected data issues.
