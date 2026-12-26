# T-004 — Инвентаризация фич фронта и легаси-каталогов

- **State:** done
- **Priority:** P1
- **Type:** research
- **Requester:** Owner
- **Owner (роль / agent id):** frontend-engineer
- **Session ID:** ses_d4d3c5410ffeQa8HrHxz10eRnb
- **Depends on:** —
- **SLA / deadline:** оценка 1–2 ч; дедлайн — 2026-12-27 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-004-frontend-features-inventory`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-004.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Построить карту импортов и использования 22 каталогов `apps/web/src/features/*`, классифицировать их (routed / nested-used / legacy-unused / duplicate), приложить отчёт-инвентаризацию с решениями «оставить / объединить / удалить»; убрать только подтверждённо неиспользуемое без изменения UI либо оформить удаление отдельными задачами.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/frontend-engineer.md`
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §5 (T-004), §6
- `apps/web/AGENTS.md`, `apps/web/src/app/router.tsx` (только чтение/импорт-аудит), `apps/web/src/features/**`
- `docs/reference/ARCHITECTURE.md` (веб-слой), `docs/agent/PITFALLS.md`

## Scope (разрешённые пути)

- `apps/web/src/features/**` — только удаление подтверждённо неиспользуемых файлов/каталогов, если это безопасно и не меняет UI/маршруты
- `apps/web/src/app/router.tsx` — только чтение, без изменения маршрутов
- `docs/state/tasks/T-004-frontend-features-inventory.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-004.md`
- **Docs impact:** таблица инвентаризации в handoff; при удалениях — `docs/state/CURRENT.md` / `docs/reference/ARCHITECTURE.md` (если меняются факты), `docs/journal/2026-12.md`; `pnpm docs:index` при изменении docs.

## Non-goals

- Не менять маршруты, UI, тексты интерфейса, поведение и API.
- Не рефакторить рабочие фичи; объединение дубликатов (`trade` / `trades` / `trading`) — отдельные задачи по итогам инвентаризации.
- Не трогать backend, contracts, db и production.

## Acceptance criteria

- [x] Для каждого из 22 каталогов `features/*` приложена таблица: каталог → кто использует (router / imports / подкомпоненты) → классификация (routed / nested-used / legacy-unused / duplicate) → решение (оставить / объединить / удалить / отдельная задача).
- [x] Для каждого удаления — подтверждение отсутствия импортов и маршрутов (grep/сборка приложены).
- [x] Маршруты и UI не изменены; если удаление затрагивает много импортов — оформлены follow-up задачи (не в этом PR).
- [x] `pnpm --filter @nexter/web typecheck`, `pnpm --filter @nexter/web test`, `pnpm --filter @nexter/web build` зелёные.
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. (QA PASS: `docs/state/handoffs/2026-12-26-T-004-review.md`; журнал и BOARD обновлены Team Lead)

## Проверки (verification commands)

```bash
pnpm --filter @nexter/web typecheck
pnpm --filter @nexter/web test
pnpm --filter @nexter/web build
# контроль отсутствия импортов у удалённых каталогов (подставить имена):
grep -rn "features/<removed>" apps/web/src --include="*.ts" --include="*.tsx" || true
pnpm docs:index && pnpm docs:check   # если менялись docs
```

Ожидается: веб-проверки зелёные; grep пуст; diff `router.tsx` отсутствует.

## Риски / заметки

- Не удалять файлы, используемые через динамические импорты / `lazy` / `import.meta.glob` — проверять grep по имени файла и каталога.
- `testing-page.tsx` и `import-page.tsx` — кандидаты T-008; не удалять в T-004 без отдельного решения.
- Спорные дубликаты (`trade` / `trades` / `trading`) — только классификация и рекомендация; решение об объединении принимает владелец/Lead.

## История статусов

| Дата       | Статус      | Кто               | Комментарий / ссылка                                                                                                                       |
| ---------- | ----------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-26 | backlog     | team-lead         | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                           |
| 2026-12-26 | ready       | team-lead         | декомпозиция утверждена владельцем; первая волна Phase 0                                                                                   |
| 2026-12-26 | in_progress | team-lead         | исполнитель frontend-engineer запущен (session `ses_d4d3c5410ffeQa8HrHxz10eRnb`)                                                           |
| 2026-12-26 | in_review   | frontend-engineer | handoff `docs/state/handoffs/2026-12-26-T-004.md`; typecheck/test/build зелёные; AC 1–4 закрыты; journal/BOARD — за Team Lead/docs-curator |
| 2026-12-26 | done        | team-lead         | QA PASS (`docs/state/handoffs/2026-12-26-T-004-review.md`); журнал записан, BOARD обновлён; принято Lead                                   |
