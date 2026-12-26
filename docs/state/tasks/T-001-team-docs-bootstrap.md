# T-001 — Перестройка документации и Team OS (agents/, docs/, проверки)

- **State:** done
- **Priority:** P1
- **Type:** docs | infra
- **Requester:** Owner
- **Owner (роль / agent id):** team-lead (координировал), docs-curator + platform-security (исполнение)
- **Session ID:** текущая сессия инициализации (2026-12-26)
- **Depends on:** —
- **SLA / deadline:** выполнено 2026-12-26
- **Branch / worktree:** `main` (рабочее дерево)
- **Created / Updated:** 2026-12-26

## Цель

Перестроить систему документирования и правила работы AI-команды: компактный `AGENTS.md`,
переносимый каталог `agents/` с ролями/протоколом/bootstrap, единый `state/CURRENT.md`, журнал,
архив, автоматические проверки; новая сессия по фразе «создай новую команду» воспроизводит команду.

## Контекст-пак

- `agents/README.md`, `agents/BOOTSTRAP.md`, `agents/PROTOCOL.md`
- `docs/START_HERE.md`, `docs/state/CURRENT.md`, `docs/INDEX.md`
- `scripts/docs/check.mjs`, `scripts/docs/index.mjs`, `scripts/team/sync-agents.mjs`

## Scope

- `agents/**`, `.opencode/**`, `scripts/team/**`, `scripts/docs/**`
- `AGENTS.md`, `README.md`, `docs/**` (кроме продуктового кода и production), `apps/*/AGENTS.md`, `packages/*/README.md`
- `package.json` (скрипты), `.github/workflows/ci.yml` (docs-check)

## Non-goals

- Не менять продуктовый код, схему БД, контракты, production.
- Не переписывать историю ADR и архивы по содержанию (только перемещение/пометки).

## Acceptance criteria

- [x] `agents/` содержит README, BOOTSTRAP, PROTOCOL, 7 ролей, шаблоны, команды.
- [x] `.opencode/agents/*` и `.opencode/commands/team-*` синхронизированы с `agents/` (`pnpm team:check`).
- [x] `AGENTS.md` ≤ 12 КБ, без истории деплоев; полный прежний текст сохранён в `docs/archive/AGENTS-2026-12-12-full.md`.
- [x] Созданы `docs/START_HERE.md`, `docs/state/CURRENT.md`, `docs/state/BOARD.md`, `docs/journal/2026-12.md`, `docs/INDEX.md`, `docs/adr/README.md`, `docs/archive/README.md`, `docs/agent/PITFALLS.md`.
- [x] Вся прежняя документация перенесена в `docs/archive/` с баннерами `HISTORICAL`; активная зона — только новая система (`START_HERE`, `state`, `journal`, `work`, `INDEX`, `agent`) и действующие справочники (`docs/reference/*`, `docs/runbooks/*`, `docs/adr/*`).
- [x] Добавлены скрипты `docs:check`, `docs:index`, `team:sync`, `team:check`; `docs:check` включён в CI.
- [x] Созданы локальные гайды `apps/api/AGENTS.md`, `apps/web/AGENTS.md`, `apps/e2e/AGENTS.md`, README пакетов; обновлены `README.md`, `docs/reference/README.md`.
- [x] `pnpm docs:check` и `pnpm team:check` проходят.

## Проверки

```bash
node scripts/team/sync-agents.mjs --check
node scripts/docs/index.mjs --check
node scripts/docs/check.mjs
# при доступности pnpm:
pnpm docs:check && pnpm team:check
```

## Риски / заметки

- Исторические документы (`docs/archive/*`) могут содержать устаревшие статусы и старые пути; они не считаются актуальной правдой.
- Действующие справочники (`docs/reference/*`, `docs/runbooks/*`, `docs/adr/*`) — не история, а живой reference; при изменении кода их нужно актуализировать.
- Продуктовые факты в `CURRENT.md` — снимок на 2026-12-12; перед релизом сверять с Railway/кодом.

## История статусов

| Дата       | Статус      | Кто       | Комментарий                    |
| ---------- | ----------- | --------- | ------------------------------ |
| 2026-12-26 | in_progress | team-lead | старт работ по плану владельца |
| 2026-12-26 | in_review   | team-lead | проверки docs:check/team:check |
| 2026-12-26 | done        | team-lead | принято; см. handoff и журнал  |
