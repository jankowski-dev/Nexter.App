# T-003 — Удалить мёртвый `apps/worker/` и определить судьбу `packages/ui/`

- **State:** done
- **Priority:** P1
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** platform-security
- **Session ID:** ses_d4d3c5412ffeQRU4sC00VGogbz
- **Depends on:** —
- **SLA / deadline:** оценка 0.5–1 ч; дедлайн — 2026-12-27 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-003-remove-worker-decide-ui`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-003.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Убрать мёртвый остаток удалённого воркера `apps/worker/` и привести `packages/ui/` в соответствие с решением владельца (рекомендация плана — удалить неиспользуемый пакет), не меняя поведение продукта, API-контракты и схему БД.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/platform-security.md`
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §5 (T-003), §9
- Файлы: `package.json` (`build:packages`), `Dockerfile`, `apps/worker/`, `packages/ui/**`, `README.md`, `AGENTS.md`
- Справочники: `docs/reference/OPERATIONS.md`, `docs/reference/ARCHITECTURE.md`, `docs/state/CURRENT.md` (§2, §5)

## Scope (разрешённые пути)

- `apps/worker/**` — удалить каталог (в git не отслеживается)
- `packages/ui/**` — только при варианте A (удалить пакет)
- `package.json` — только строка `build:packages` (исключить `@nexter/ui` при варианте A)
- `Dockerfile` — только строка `COPY packages/ui/package.json ...` (при варианте A)
- `pnpm-lock.yaml` — обновление через `pnpm install` (при варианте A)
- Документация упоминаний по факту: `AGENTS.md`, `README.md`, `docs/state/CURRENT.md`, `docs/reference/ARCHITECTURE.md`, `docs/runbooks/audit.md`, `docs/INDEX.generated.md` (через `pnpm docs:index`)
- `docs/state/tasks/T-003-remove-worker-decide-ui.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-003.md`
- **Docs impact:** `docs/state/CURRENT.md` (убрать упоминания мёртвых артефактов по факту), `docs/journal/2026-12.md` (запись), `docs/reference/*` (если упоминается), `pnpm docs:index`.

## Non-goals

- Не менять поведение продукта, API-контракты, схему БД, `apps/*` и остальные `packages/*`.
- Не менять production, миграции, деплой, CI-логику и секреты.
- При варианте B (`packages/ui` оставить) — не удалять и не менять `packages/ui/**`; развитие shared UI — отдельная задача/ADR.

## Acceptance criteria

- [x] `apps/worker/` отсутствует; ссылок в конфигах/CI/Docker/Railway/скриптах нет (подтверждено grep).
- [x] Решение владельца по `packages/ui` зафиксировано в карточке/handoff; при варианте A: каталог удалён, `@nexter/ui` исключён из `build:packages` и `Dockerfile`, lockfile обновлён, импортов/упоминаний в активном коде и сборке нет.
- [x] При варианте B: пакет не изменён; зафиксирован отдельный follow-up (README-план/задача) без реализации в T-003. — не применимо: решением владельца выбран вариант A.
- [x] `pnpm install --frozen-lockfile`, `pnpm build:packages`, `pnpm typecheck`, `pnpm lint`, `pnpm test` зелёные (skipped-тесты без БД зафиксированы в handoff); `pnpm docs:check` зелёный. — см. handoff: `pnpm test` красный только из-за pre-existing date-sensitive теста `apps/api/src/modules/market-data/market-data.service.spec.ts` (вне scope T-003, отдельная задача); `pnpm docs:check` падает только на устаревшем `docs/INDEX.generated.md` (новая строка handoff; `pnpm docs:index` не запускался по указанию Lead — общий файл перегенерирует Lead).
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. — handoff и карточка обновлены; `docs/journal/2026-12.md` и `docs/state/BOARD.md` — общие файлы, обновляет Team Lead.

## Проверки (verification commands)

```bash
grep -rn "@nexter/ui\|apps/worker" --include="*.json" --include="*.ts" --include="*.tsx" --include="*.mjs" --include="*.yml" --include="*.yaml" --exclude-dir=node_modules --exclude-dir=dist .
pnpm install --frozen-lockfile
pnpm build:packages
pnpm typecheck
pnpm lint
pnpm test
pnpm docs:index && pnpm docs:check
```

Ожидается: grep не находит активных ссылок на удалённое (только `docs/archive/**` — историческое); команды зелёные.

## Риски / заметки

- **Решение владельца (2026-12-26): вариант A — удалить `packages/ui`** (импортов `@nexter/ui` нет; `cn()` дублирует `apps/web/src/lib/utils.ts`; пакет включён в `build:packages`, `Dockerfile`, lockfile).
- `apps/worker/` не отслеживается git (`dist/` в `.gitignore`) — удаление локальное, без диффа; зафиксировать в handoff.
- При удалении `packages/ui` обязательно проверить `Dockerfile` (COPY package.json) и `pnpm-lock.yaml`, иначе сломается `pnpm install --frozen-lockfile`.
- Спящие таблицы/колонки не трогать — это отдельный ADR + destructive-миграция + одобрение владельца.

## История статусов

| Дата       | Статус      | Кто               | Комментарий / ссылка                                                                                                                                                                 |
| ---------- | ----------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-26 | backlog     | team-lead         | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции и решения по `packages/ui`                                                                     |
| 2026-12-26 | ready       | team-lead         | декомпозиция утверждена владельцем; решение по `packages/ui`: вариант A — удалить пакет; первая волна Phase 0                                                                        |
| 2026-12-26 | in_progress | team-lead         | исполнитель platform-security запущен (session `ses_d4d3c5412ffeQRU4sC00VGogbz`)                                                                                                     |
| 2026-12-26 | in_review   | platform-security | вариант A выполнен: `apps/worker/` и `packages/ui/` удалены, `build:packages`/`Dockerfile`/`pnpm-lock.yaml`/docs обновлены; см. `docs/state/handoffs/2026-12-26-T-003.md`            |
| 2026-12-26 | done        | team-lead         | QA PASS (`docs/state/handoffs/2026-12-26-T-003-review.md`); журнал/BOARD обновлены; Low-наблюдение (scripts 'ui' в списке README) — не блокер, отдельный follow-up при необходимости |
