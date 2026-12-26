# T-015 — `finance.service.ts` → подмодули

- **State:** done
- **Priority:** P2
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** backend-engineer
- **Session ID:** ses_d4c83d0f4ffefpI4369B1EltWU
- **Depends on:** — (рекомендуемый порядок Phase 3: после T-014)
- **SLA / deadline:** оценка 2–3 ч; дедлайн — 2026-12-29 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-015-split-finance-service`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-015.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Разбить `apps/api/src/modules/finance/finance.service.ts` (~1440 строк) на подмодули `accounts`, `categories`, `transactions`, `transfers`, `rates`, `summary` в пределах `apps/api/src/modules/finance/`, сохранив публичные методы, DI, контракты и поведение (BYN, decimal-строки, аудит).

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/backend-engineer.md`
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §4, §5 (T-015)
- `apps/api/AGENTS.md`, `docs/agent/PITFALLS.md`
- `docs/reference/ARCHITECTURE.md` §8, `docs/reference/DATA_MODEL.md`
- `apps/api/src/modules/finance/**`

## Scope (разрешённые пути)

- `apps/api/src/modules/finance/finance.service.ts` → новые файлы в `apps/api/src/modules/finance/` (finance-зона)
- связанные spec-файлы модуля `finance/**` — только сохранение/актуализация существующих тестов
- `docs/state/tasks/T-015-split-finance-service.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-015.md`
- **Docs impact:** `docs/reference/ARCHITECTURE.md` (если меняется карта модулей), `docs/journal/2026-12.md`; `pnpm docs:index` при изменении docs.

## Non-goals

- Не менять денежную логику, курсы, Decimal-строки, контракты, аудит и поведение.
- Не менять схему БД, миграции и production.
- Не трогать другие сервисы finance, кроме необходимых импортов.

## Acceptance criteria

- [x] Публичные методы/DI/контракты `FinanceService` сохранены; поведение не изменено.
- [x] Подмодули accounts / categories / transactions / transfers / rates / summary выделены; циклов импортов нет.
- [x] Unit/e2e/typecheck зелёные; при риске — характеризующие тесты добавлены до переноса.
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-015-review.md`); журнал/BOARD обновлены Team Lead; Low по baseline `finance.service.ts` — follow-up T-024.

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

Ожидается: все команды зелёные; `git diff` не меняет денежные расчёты/формат.

## Риски / заметки

- Деньги — только decimal-строки/Postgres `numeric`; не менять формулы и округление.
- Запускать в рекомендуемом порядке Phase 3 (после T-014); формально файлы не пересекаются.
- Факт: `rates` уже был выделен ранее в `finance-fx-rates.service.ts` (+ spec, 331 строка) — методов rates в `finance.service.ts` не было; сервис не менялся.
- Характеризующие тесты добавлены до переноса: `finance.service.spec.ts` (6 тестов: балансы/округление, fxRate-валидация+аудит, transaction baseAmount+несовпадение категории, transfer fxRate/baseAmount, summary/кредит/категории, ранние фильтры journal).

## История статусов

| Дата       | Статус      | Кто              | Комментарий / ссылка                                                                                                                                              |
| ---------- | ----------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead        | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                  |
| 2026-12-26 | ready       | team-lead        | декомпозиция утверждена; Phase 3; волна 8                                                                                                                         |
| 2026-12-26 | in_progress | team-lead        | исполнитель backend-engineer запущен (session `ses_d4c83d0f4ffefpI4369B1EltWU`)                                                                                   |
| 2026-12-26 | in_review   | backend-engineer | разбит на подмодули; см. `docs/state/handoffs/2026-12-26-T-015.md`                                                                                                |
| 2026-12-26 | done        | team-lead        | QA PASS (`docs/state/handoffs/2026-12-26-T-015-review.md`); 18/18 методов, 45/45 error-литералов, 11/11 audit-действий; targeted 2/9 PASS; журнал/BOARD обновлены |
