# T-013 — `notion-import.service.ts` → подмодули

- **State:** done
- **Priority:** P1
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** backend-engineer
- **Reviewer (обязательно):** platform-security
- **Session ID:** ses_d4cbd2887ffeJO1o5gEjGjlzse
- **Depends on:** — (рекомендуемый порядок Phase 3: после T-012; T-012 заблокирован T-011, поэтому запущен T-013)
- **SLA / deadline:** оценка 2–3 ч; дедлайн — 2026-12-29 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-013-split-notion-import`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-013.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Разбить `apps/api/src/modules/imports/notion-import.service.ts` (~1778 строк) на подмодули `preview`, `commit`, `rollback`, `control` (+ существующий `parser`), сохранив публичный API, поведение, идемпотентность, контрольные суммы и аудит.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/backend-engineer.md`, `agents/roles/platform-security.md` (ревью)
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §4, §5 (T-013)
- `apps/api/AGENTS.md`, `docs/agent/PITFALLS.md`
- `docs/reference/ARCHITECTURE.md`, `docs/reference/SECURITY.md`, `docs/runbooks/notion-import.md`
- `apps/api/src/modules/imports/**` (`notion-import.service.ts`, `notion-import.parser.ts`, `notion-import.parser.spec.ts`, контроллер/хук)

## Scope (разрешённые пути)

- `apps/api/src/modules/imports/notion-import.service.ts` → новые файлы в `apps/api/src/modules/imports/` (import-зона)
- связанные spec-файлы модуля `imports/**` — только сохранение/актуализация существующих тестов
- `docs/state/tasks/T-013-split-notion-import.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-013.md`
- **Docs impact:** `docs/reference/ARCHITECTURE.md` (если меняется карта модулей), `docs/journal/2026-12.md`; `pnpm docs:index` при изменении docs.

## Non-goals

- Не менять логику preview/commit/rollback, формат, контракты, контрольные суммы и аудит.
- Не переписывать `notion-import.parser.ts` по смыслу (только использование/реэкспорт при необходимости).
- Не трогать схему БД, миграции и production.

## Acceptance criteria

- [x] Публичные методы/DI/контроллерные контракты `NotionImportService` сохранены; поведение не изменено. (Фасад сохраняет `preview`/`commit`/`rollback`/`reconciliation`/`list`/`get`; контроллер/module/parser/хук/body-parser/контракты не менялись.)
- [x] Подмодули preview / commit / rollback / control (+ parser) выделены; циклов импортов нет. (`notion-import.{control,preview,commit,rollback}.ts` + внутренний `notion-import.commit-ledger.ts` для лимита 600 строк; граф импортов однонаправленный.)
- [x] Unit/e2e/typecheck зелёные; при риске — характеризующие тесты добавлены до переноса. (До переноса существовали `notion-import.parser.spec.ts`, `import-body-parser.spec.ts`, `imports.e2e.spec.ts` — сохранены без изменений; дополнительно добавлен `notion-import.control.spec.ts` на инварианты control; targeted 15/15, API 348 passed/205 skipped, typecheck PASS; DB e2e skipped без `NEXTER_TEST_DB=1`.)
- [x] Security review `platform-security` (imports) подтверждает неизменность гейтов/идемпотентности/аудита; замечания закрыты. — PASS (`docs/state/handoffs/2026-12-26-T-013-security-review.md`); замечаний нет, аудит `strict: true` 3/3.
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-013-review.md`) + security PASS; журнал/BOARD обновлены Team Lead.

## Проверки (verification commands)

```bash
pnpm build:packages
pnpm --filter @nexter/api typecheck
pnpm --filter @nexter/api test
pnpm typecheck
pnpm test
pnpm lint
pnpm build
```

Ожидается: все команды зелёные; security review зафиксирован в handoff.

## Риски / заметки

- Импорт — чувствительная зона (аудит, идемпотентность): ревью `platform-security` обязательно.
- Запускать в рекомендуемом порядке Phase 3 (после T-012); формально файлы не пересекаются.
- Только структурный перенос; поведение не менять.

## История статусов

| Дата       | Статус      | Кто              | Комментарий / ссылка                                                                                                                                                                                                                                                               |
| ---------- | ----------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead        | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                                                                                                                                   |
| 2026-12-26 | ready       | team-lead        | декомпозиция утверждена владельцем; Phase 3 (T-012 заблокирован T-011 → запущен T-013); волна 4                                                                                                                                                                                    |
| 2026-12-26 | in_progress | team-lead        | исполнитель backend-engineer запущен (session `ses_d4cbd2887ffeJO1o5gEjGjlzse`)                                                                                                                                                                                                    |
| 2026-12-26 | in_review   | backend-engineer | handoff `docs/state/handoffs/2026-12-26-T-013.md`; сервис разбит на фасад + control/preview/commit/commit-ledger/rollback; API typecheck PASS, targeted 15/15, API 348 passed/205 skipped, root typecheck/lint/build PASS; journal/BOARD — за Lead; ожидает platform-security + QA |
| 2026-12-26 | done        | team-lead        | QA PASS (`docs/state/handoffs/2026-12-26-T-013-review.md`) + security PASS (`docs/state/handoffs/2026-12-26-T-013-security-review.md`); 13/13 функций и 3/3 транзакций эквивалентны; журнал/BOARD обновлены                                                                        |
