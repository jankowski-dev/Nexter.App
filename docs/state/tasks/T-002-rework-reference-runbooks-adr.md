# T-002 — Полная переработка действующих справочников, runbook'ов и ADR

- **State:** done
- **Priority:** P1
- **Type:** docs
- **Requester:** Owner
- **Owner (роль / agent id):** docs-curator (координация), platform-security + analyst-architect + backend-engineer
- **Session ID:** 2026-12-26 (текущая сессия)
- **Depends on:** T-001
- **SLA / deadline:** выполнено 2026-12-26
- **Branch / worktree:** `main` (рабочее дерево)

## Цель

Переработать всю старую документацию в новые документы по новой методике (справочники, runbook'и, ADR),
оригиналы отправить в архив; ввести методику ведения/обновления `docs/DOCS_SYSTEM.md`.

## Контекст-пак

- `docs/DOCS_SYSTEM.md`, `docs/state/CURRENT.md`, `docs/START_HERE.md`
- `docs/archive/legacy/**` (оригиналы), `docs/archive/README.md`

## Scope

- `docs/**` (кроме продуктового кода), `agents/roles/*`, `agents/templates/*`, `scripts/docs/*`, `apps/api/src/modules/sandbox/sandbox-isolation.spec.ts`

## Non-goals

- Не менять поведение продукта, схемы БД, API-контракты и production.
- Не переписывать смысл исторических ADR — только нормализовать формат/метаданные с сохранением evidence.

## Acceptance criteria

- [x] `docs/DOCS_SYSTEM.md` описывает новую методику ведения/обновления документации.
- [x] Вся прежняя документация (project, runbooks, ADR, history) — в `docs/archive/`; активные пути старых документов отсутствуют (guard в `docs:check`).
- [x] Новые `docs/reference/*` (8 файлов) и `docs/runbooks/*` (11 процедур + README) созданы и переработаны.
- [x] ADR 0001–0111 нормализованы с frontmatter; `docs/adr/README.md` и шаблон обновлены.
- [x] Ссылки, роли, локальные гайды, скрипты проверки и тест обновлены; `docs:check`, `team:check`, `docs:index --check` зелёные.

## Проверки

```bash
node scripts/team/sync-agents.mjs --check
node scripts/docs/index.mjs --check
node scripts/docs/check.mjs
cd apps/api && node_modules/.bin/vitest run src/modules/sandbox/sandbox-isolation.spec.ts
```

## История статусов

| Дата       | Статус      | Кто       | Комментарий        |
| ---------- | ----------- | --------- | ------------------ |
| 2026-12-26 | in_progress | team-lead | старт              |
| 2026-12-26 | done        | team-lead | проверки и приёмка |
