# T-024 — Актуализировать оставшиеся `FILE_SIZE_BASELINE` после разбиений Phase 1/3

- **State:** done
- **Priority:** P3
- **Type:** infra
- **Requester:** Team Lead (T-008/T-014 handoff / Low QA T-019/T-023)
- **Owner (роль / agent id):** platform-security
- **Session ID:** ses_d4c1289bdffepsdCaHoB4Mhe3q
- **Depends on:** T-008, T-012, T-013, T-014, T-015, T-016, T-017, T-018, T-023 (все `done`)
- **SLA / deadline:** оценка 0.5 ч; дедлайн — 2026-12-27 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `chore/T-024-refresh-lint-baseline-pages`; на время исполнения — текущее рабочее дерево, scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-024.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

После разбиений T-008 и T-012…T-018 убрать устаревшие записи `FILE_SIZE_BASELINE` в `eslint.config.mjs` для файлов, которые стали ≤600 строк (`testing-page.tsx` 592, `import-page.tsx` 219, `notion-import.service.ts` 115, `ledger.service.ts` 268, а также `swap-tracking.service.ts`, `finance.service.ts`, `trading-bots.service.ts`, `watchlist.service.ts`, `auth.service.ts` — по фактическим размерам после их `done`), либо уменьшить лимит до фактического размера, если файл остался >600. Синхронно обновить ожидания/счётчики в `scripts/lint/boundaries-selftest.mjs`, не ослабляя правила.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/platform-security.md`
- `docs/state/handoffs/2026-12-26-T-008.md`, `2026-12-26-T-012.md` (фактические размеры после задачи), `2026-12-26-T-013.md`, `2026-12-26-T-014.md`, `2026-12-26-T-015.md`, `2026-12-26-T-016.md`, `2026-12-26-T-017.md`, `2026-12-26-T-018.md` (если есть)
- `docs/state/handoffs/2026-12-26-T-019-review.md`, `2026-12-26-T-023.md` (соседний baseline-апдейт)
- `eslint.config.mjs` (`FILE_SIZE_BASELINE`), `scripts/lint/boundaries-selftest.mjs`

## Scope (разрешённые пути)

- `eslint.config.mjs` — удаление/уменьшение записей `FILE_SIZE_BASELINE` только для: `apps/web/src/features/testing/testing-page.tsx`, `apps/web/src/features/import/import-page.tsx`, `apps/api/src/modules/imports/notion-import.service.ts`, `apps/api/src/modules/accounting/ledger.service.ts`, `apps/api/src/modules/swap/swap-tracking.service.ts`, `apps/api/src/modules/finance/finance.service.ts`, `apps/api/src/modules/trading-bots/trading-bots.service.ts`, `apps/api/src/modules/watchlist/watchlist.service.ts`, `apps/api/src/modules/auth/auth.service.ts`
- `scripts/lint/boundaries-selftest.mjs` — синхронные ожидания/счётчики/фикстуры baseline
- `docs/state/tasks/T-024-refresh-lint-baseline-pages.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-024.md`
- **Docs impact:** `docs/journal/2026-12.md` (вносит Lead), `docs/reference/ARCHITECTURE.md` §14 — только если меняются числа/формулировки.

## Non-goals

- Не ослаблять правила границ; не менять baseline других файлов; не менять код фич/сервисов, поведение, API-контракты, схему БД и production.
- Не трогать `docs/state/BOARD.md`, `docs/journal/2026-12.md`, `docs/INDEX.generated.md` — обновляет Lead; без git commit/add всего дерева.

## Acceptance criteria

- [x] Фактические размеры подтверждены `wc -l` для каждого из перечисленных файлов (≤600 → запись удаляется; >600 → лимит уменьшается до фактического). Подтверждено: testing-page 592, import-page 219, notion-import 115, ledger 268, swap-tracking 91, finance 175, trading-bots 156, watchlist 130, auth 220 — все ≤600.
- [x] Устаревшие записи удалены/уменьшены; другие записи (включая результат T-023) не изменены; правила не ослаблены. Удалены ровно 9 записей `FILE_SIZE_BASELINE` (51 → 42); остальные 41×T-019 + 1×T-023 без изменений.
- [x] Счётчики/ожидания `boundaries-selftest.mjs` синхронно обновлены; `npx pnpm@10.20.0 lint` PASS (0 errors, 1 pre-existing warning), self-test PASS; `npx pnpm@10.20.0 typecheck` PASS; prettier PASS. Self-test: counts 51/11/1/42, 20 checks PASS (добавлены проверки, что удалённые testing-page и auth.service следуют общему лимиту 600); `lint` PASS; `typecheck` PASS; prettier PASS.
- [x] Handoff + журнал/BOARD по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-024-review.md`); журнал/BOARD обновлены Team Lead; `docs:index`/`docs:check` — OK.

## Проверки (verification commands)

```bash
wc -l apps/web/src/features/testing/testing-page.tsx apps/web/src/features/import/import-page.tsx \
  apps/api/src/modules/imports/notion-import.service.ts apps/api/src/modules/accounting/ledger.service.ts \
  apps/api/src/modules/swap/swap-tracking.service.ts apps/api/src/modules/finance/finance.service.ts \
  apps/api/src/modules/trading-bots/trading-bots.service.ts apps/api/src/modules/watchlist/watchlist.service.ts \
  apps/api/src/modules/auth/auth.service.ts
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 typecheck
npx prettier --check eslint.config.mjs scripts/lint/boundaries-selftest.mjs
```

Ожидается: lint 0 errors + selftest PASS; typecheck PASS.

## Риски / заметки

- Выполнять строго после `done` T-008, T-012…T-018, T-023 (все правят/подтверждают baseline и счётчики).
- Счётчик крупных файлов в baseline будет снижаться по мере снятия записей; синхронизировать с `boundaries-selftest.mjs`.
- После удаления записей файлы >600 при будущем росте будут ловиться обычным `max-lines`.

## История статусов

| Дата       | Статус      | Кто               | Комментарий / ссылка                                                                                                                                                                                                                                                            |
| ---------- | ----------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead         | создана по T-008 handoff; расширена на notion-import/ledger/swap-tracking/finance/trading-bots/watchlist/auth (ждёт T-008/T-012…T-018/T-023)                                                                                                                                    |
| 2026-12-26 | ready       | team-lead         | все зависимости (`T-008`, `T-012`…`T-018`, `T-023`) — `done`; волна 10                                                                                                                                                                                                          |
| 2026-12-26 | in_progress | team-lead         | исполнитель platform-security запущен (session `ses_d4c1289bdffepsdCaHoB4Mhe3q`)                                                                                                                                                                                                |
| 2026-12-26 | in_review   | platform-security | подтверждены фактические размеры 9 файлов (все ≤600); удалены 9 устаревших записей `FILE_SIZE_BASELINE` (51 → 42); self-test 20 checks (counts 51/11/1/42), §14 обновлён; lint/typecheck/prettier/docs:check/team:check PASS; handoff `docs/state/handoffs/2026-12-26-T-024.md` |
| 2026-12-26 | done        | team-lead         | QA PASS (`docs/state/handoffs/2026-12-26-T-024-review.md`); baseline 42, selftest 20 PASS, lint/typecheck PASS; журнал/BOARD обновлены                                                                                                                                          |
