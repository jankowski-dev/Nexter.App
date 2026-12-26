# T-023 — Актуализировать `FILE_SIZE_BASELINE` в eslint после T-007/T-011

- **State:** done
- **Priority:** P3
- **Type:** infra
- **Requester:** Team Lead (QA T-019, Low-наблюдение)
- **Owner (роль / agent id):** platform-security
- **Session ID:** ses_d4c87b3aaffeOCR52lmRk13ePf
- **Depends on:** T-007, T-011
- **SLA / deadline:** оценка 0.25–0.5 ч; дедлайн — 2026-12-27 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `chore/T-023-refresh-lint-baseline`; на время исполнения — текущее рабочее дерево, scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-023.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

После завершения T-007 и T-011 актуализировать baseline размеров файлов в `eslint.config.mjs`: для `apps/web/src/features/trade/token-trade-drawer.tsx` лимит 2249 → фактический 1192; удалить (или уменьшить) запись `apps/api/src/modules/swap/swap.service.ts` (лимит 2933; после T-011 файл 174 строки ≤ 600 — запись удалить); синхронно обновить ожидания/счётчики в `scripts/lint/boundaries-selftest.mjs`. Правила для остальных файлов не ослаблять.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/platform-security.md`
- `docs/state/handoffs/2026-12-26-T-019-review.md` (Low про устаревшие лимиты)
- `eslint.config.mjs` (`FILE_SIZE_BASELINE`), `scripts/lint/boundaries-selftest.mjs`
- `docs/state/tasks/T-007-split-trade-drawer.md`, `docs/state/tasks/T-011-split-swap-service.md`

## Scope (разрешённые пути)

- `eslint.config.mjs` — только записи baseline для двух файлов (и комментарий при необходимости)
- `scripts/lint/boundaries-selftest.mjs` — ожидания/счётчики baseline
- `docs/state/tasks/T-023-refresh-lint-baseline.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-023.md`
- **Docs impact:** `docs/journal/2026-12.md` (вносит Lead), `docs/reference/ARCHITECTURE.md` §14 — только если меняются числа/формулировки.

## Non-goals

- Не ослаблять правила границ; не менять baseline других файлов; не менять код сервисов/фич, поведение, API-контракты, схему БД и production.
- Не трогать `docs/state/BOARD.md`, `docs/journal/2026-12.md`, `docs/INDEX.generated.md` — обновляет Lead; без git commit/add всего дерева.

## Acceptance criteria

- [x] Запись `token-trade-drawer.tsx` отражает фактический размер (1192 строки; рост до прежних 2249 не разрешён).
- [x] Запись `swap.service.ts` удалена (файл 174 ≤ 600 на момент проверки) либо отражает фактический размер, если файл не ≤600; размеры подтверждены `wc -l`.
- [x] Счётчики/ожидания `boundaries-selftest.mjs` синхронно обновлены; `npx pnpm@10.20.0 lint` PASS (0 errors, 1 pre-existing warning), self-test PASS; `npx pnpm@10.20.0 typecheck` PASS; prettier PASS.
- [x] Другие baseline-записи не изменены; handoff + журнал/BOARD по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-023-review.md`); журнал/BOARD обновлены Team Lead; остальные устаревшие записи — follow-up T-024.

## Проверки (verification commands)

```bash
wc -l apps/web/src/features/trade/token-trade-drawer.tsx apps/api/src/modules/swap/swap.service.ts
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 typecheck
npx prettier --check eslint.config.mjs scripts/lint/boundaries-selftest.mjs
```

Ожидается: lint 0 errors + selftest PASS; typecheck PASS.

## Риски / заметки

- Выявлено QA T-019 (Low): после T-007/T-011 лимиты `2249`/`2933` устарели; baseline нужно менять синхронно со счётчиками self-test (простое удаление без синхронизации ломает self-test).
- Запускать после перевода T-007 и T-011 в `done`.

## История статусов

| Дата       | Статус      | Кто               | Комментарий / ссылка                                                                                                                                                                                    |
| ---------- | ----------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead         | создана по Low QA T-019; ждёт завершения T-007/T-011                                                                                                                                                    |
| 2026-12-26 | ready       | team-lead         | T-007 и T-011 (`done`) сняли зависимость; волна 7                                                                                                                                                       |
| 2026-12-26 | in_progress | team-lead         | исполнитель platform-security запущен (session `ses_d4c87b3aaffeOCR52lmRk13ePf`)                                                                                                                        |
| 2026-12-26 | in_review   | platform-security | baseline обновлён (token-trade-drawer 2249→1192, swap.service удалён, 52→51), selftest 18 checks; handoff `docs/state/handoffs/2026-12-26-T-023.md`                                                     |
| 2026-12-26 | done        | team-lead         | QA PASS (`docs/state/handoffs/2026-12-26-T-023-review.md`); baseline 51 запись (50×T-019 + 1×T-023), selftest 18 PASS, lint/typecheck PASS; журнал/BOARD обновлены; остальные устаревшие записи — T-024 |
