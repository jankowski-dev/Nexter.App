# T-017 — `watchlist.service.ts` → подмодули

- **State:** done
- **Priority:** P3
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** backend-engineer
- **Session ID:** ses_d4c7584a3ffeZZX3SLtSw2cYHf
- **Depends on:** — (рекомендуемый порядок Phase 3: после T-016)
- **SLA / deadline:** оценка 1–2 ч; дедлайн — 2026-12-29 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-017-split-watchlist-service`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-017.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Разбить `apps/api/src/modules/watchlist/watchlist.service.ts` (~1176 строк) на подмодули `entries`, `groups`, `discovery`, `chart`, `icon` в пределах `apps/api/src/modules/watchlist/`, сохранив публичные методы, контракты и поведение.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/backend-engineer.md`
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §4, §5 (T-017)
- `apps/api/AGENTS.md`, `docs/agent/PITFALLS.md`
- `docs/reference/ARCHITECTURE.md` §5
- `apps/api/src/modules/watchlist/**`

## Scope (разрешённые пути)

- `apps/api/src/modules/watchlist/watchlist.service.ts` → новые файлы в `apps/api/src/modules/watchlist/` (watchlist-зона)
- связанные spec-файлы модуля `watchlist/**` — только сохранение/актуализация существующих тестов
- `docs/state/tasks/T-017-split-watchlist-service.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-017.md`
- **Docs impact:** `docs/reference/ARCHITECTURE.md` (если меняется карта модулей), `docs/journal/2026-12.md`; `pnpm docs:index` при изменении docs.

## Non-goals

- Не менять логику, провайдеров котировок, контракты и поведение.
- Не менять схему БД, миграции и production.
- Не трогать другие сервисы watchlist, кроме необходимых импортов.

## Acceptance criteria

- [x] Публичные методы/DI/контракты `WatchlistService` сохранены; поведение не изменено.
- [x] Подмодули entries / groups / discovery / chart / icon выделены; циклов импортов нет.
- [x] Unit/e2e/typecheck зелёные; при риске — характеризующие тесты добавлены до переноса.
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-017-review.md`); журнал/BOARD обновлены Team Lead; Low по baseline `watchlist.service.ts` — follow-up T-024.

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

Ожидается: все команды зелёные.

## Риски / заметки

- Только структурный перенос; логику котировок/иконок не менять.
- Запускать в рекомендуемом порядке Phase 3 (после T-016); формально файлы не пересекаются.
- Факт: `watchlist.service.ts` (1176 строк) разбит на фасад (130) + подмодули `watchlist.shared.ts` (91), `watchlist.chart.ts` (104), `watchlist.groups.ts` (464), `watchlist.entries.ts` (551), `watchlist.discovery.ts` (57), `watchlist.icon.ts` (8); все файлы <600 строк.
- Характеризующие тесты добавлены до переноса: `watchlist.service.spec.ts` (6 тестов до/после переноса: публичная поверхность, `fetchIcon`/`searchToken` делегирование, `chart` NOT_FOUND/интрадей BSC/дневной fallback Ethereum), после переноса добавлены 2 теста маппинга `toContract`/`iconForAudit` (итого 8 в файле).
- Проверки: targeted watchlist 14 passed; API typecheck PASS; root typecheck/lint/build PASS; полный `--filter @nexter/api test` — PASS во втором прогоне (71 passed / 26 skipped файлов; 372 passed / 205 skipped тестов; первый прогон имел 1 transient fail `audio-body-limit.spec.ts` из-за параллельной пересборки `@nexter/contracts`, повторно зелёный); подробности — в handoff.

## История статусов

| Дата       | Статус      | Кто              | Комментарий / ссылка                                                                                                                                           |
| ---------- | ----------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead        | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                               |
| 2026-12-26 | ready       | team-lead        | декомпозиция утверждена; Phase 3; волна 9                                                                                                                      |
| 2026-12-26 | in_progress | team-lead        | исполнитель backend-engineer запущен (session `ses_d4c7584a3ffeZZX3SLtSw2cYHf`)                                                                                |
| 2026-12-26 | in_review   | backend-engineer | разбит на подмодули; см. `docs/state/handoffs/2026-12-26-T-017.md`                                                                                             |
| 2026-12-26 | done        | team-lead        | QA PASS (`docs/state/handoffs/2026-12-26-T-017-review.md`); 24/24 тел методов token-equal, 12/12 публичных методов, targeted 3/14 PASS; журнал/BOARD обновлены |
