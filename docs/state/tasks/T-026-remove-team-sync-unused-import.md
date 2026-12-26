# T-026 — Убрать неиспользуемый импорт `unlink` в `scripts/team/sync-agents.mjs`

- **State:** done
- **Priority:** P3
- **Type:** infra
- **Requester:** Owner (решение «1+2+3»)
- **Owner (роль / agent id):** platform-security (сессия фиксируется ниже)
- **Session ID:** `ses_d4bac5f4cffebj0w7BKgFYuPnu`
- **Depends on:** —
- **SLA / deadline:** оценка 10–15 мин; дедлайн — 2026-12-27 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/file-structure-rework` (текущее рабочее дерево)
- **Created / Updated:** 2026-12-27
- **Handoff path:** `docs/state/handoffs/2026-12-27-T-026.md`
- **Journal entry:** `docs/journal/2026-12.md` (вносит Lead)

## Цель

Убрать pre-existing ESLint warning `'unlink' is defined but never used` в `scripts/team/sync-agents.mjs`, чтобы `pnpm lint` проходил с 0 errors / 0 warnings без изменения поведения синхронизации адаптеров.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/platform-security.md`
- `scripts/team/sync-agents.mjs` (импорт на строке 10; фактическое использование `unlink` отсутствует)
- `scripts/docs/check.mjs` (не менять)
- `docs/state/CURRENT.md` §5 (известный residual warning)

## Scope (разрешённые пути)

- `scripts/team/sync-agents.mjs` — только удалить неиспользуемый импорт `unlink` из `node:fs/promises`
- `docs/state/tasks/T-026-remove-team-sync-unused-import.md` (свой прогресс/статус)
- `docs/state/handoffs/2026-12-27-T-026.md` (handoff)
- **Docs impact:** `docs/journal/2026-12.md` и `docs/state/CURRENT.md` §5 (если упоминается warning) — обновляет Lead; `docs/reference/*` не меняются.

## Non-goals

- Не менять логику синхронизации/генерации адаптеров, содержимое `.opencode/**` и `agents/**`.
- Не менять ESLint/Prettier-конфиги, baseline, продуктовый код, API, схему БД, миграции и production.
- Не трогать `docs/state/BOARD.md` и `docs/journal/2026-12.md` (зона Lead); без `git add`/commit.

## Acceptance criteria

- [x] В `scripts/team/sync-agents.mjs` удалён только неиспользуемый импорт `unlink`; поведение sync не меняется (diff — одна строка импорта).
- [x] `npx pnpm@10.20.0 lint` — PASS, 0 errors / **0 warnings**, boundaries self-test 20/20 PASS.
- [x] `npx pnpm@10.20.0 team:check` — PASS (адаптеры в синхроне); `node scripts/team/sync-agents.mjs` не требуется запускать для изменения поведения (только проверка `--check`).
- [x] `npx pnpm@10.20.0 format:check` — по scope PASS (`scripts/team/sync-agents.mjs`, карточка, handoff — Prettier чистые); repo-wide на момент прогона падал только на чужих параллельно редактируемых `docs/state/BOARD.md` и `docs/state/tasks/T-025-sync-finance-e2e-spec.md` (вне scope, не трогались). `npx pnpm@10.20.0 typecheck` — NOT RUN по указанию Lead (параллельно идёт Playwright T-025; запустит Lead после; изменение — удаление импорта в .mjs).
- [x] Handoff и карточка обновлены; `docs:check` после индексации Lead — PASS. QA PASS (`docs/state/handoffs/2026-12-27-T-026-review.md`).

## Проверки (verification commands)

```bash
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 team:check
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 typecheck
```

Ожидается: `lint` 0 errors/0 warnings + selftest PASS; `team:check`, `format:check`, `typecheck` PASS.

## Риски / заметки

- Warning pre-existing (не от T-001…T-024), фиксировался в T-020-review и `CURRENT.md`; удаление импорта безопасно, т.к. `unlink` в файле больше не используется.
- Security-ревью не требуется: изменение не затрагивает swap/auth/vault/import/bots/sandbox, секреты или production.

## История статусов

| Дата       | Статус    | Кто                                                  | Комментарий / ссылка                                                                                                                                                                                                                 |
| ---------- | --------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-27 | backlog   | team-lead                                            | создана по решению владельца «1+2+3»                                                                                                                                                                                                 |
| 2026-12-27 | ready     | team-lead                                            | scope/AC/проверки зафиксированы; передаётся platform-security                                                                                                                                                                        |
| 2026-12-27 | in_review | platform-security (`ses_d4bac5f4cffebj0w7BKgFYuPnu`) | импорт `unlink` удалён (1 строка); lint 0/0 + selftest 20/20, team:check PASS; handoff `docs/state/handoffs/2026-12-27-T-026.md`; typecheck NOT RUN (Lead после Playwright T-025)                                                    |
| 2026-12-27 | done      | team-lead                                            | QA PASS (`docs/state/handoffs/2026-12-27-T-026-review.md`): `unlink` 0 совпадений, импорты используются, логика sync не изменена; lint 0 errors/0 warnings + selftest 20/20 (QA), typecheck/format/team PASS; журнал/BOARD обновлены |
