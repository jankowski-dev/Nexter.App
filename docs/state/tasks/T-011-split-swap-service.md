# T-011 — `swap.service.ts` → подмодули

- **State:** done
- **Priority:** P1
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** backend-engineer
- **Reviewer (обязательно):** platform-security
- **Session ID:** ses_d4cd3b8c6ffeTN590NRV8Lxrox
- **Depends on:** — (первый в Phase 3)
- **SLA / deadline:** оценка 3–4 ч; дедлайн — 2026-12-29 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-011-split-swap-service`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-011.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Разбить `apps/api/src/modules/swap/swap.service.ts` (~2932 строки) на подмодули (`quote`, `validate/calldata`, `build`, `approval`, `order-state` и т.п.) в пределах `apps/api/src/modules/swap/`. Фасад сохраняет публичный API сервиса, DI-провайдеры, поведение, allowlist, валидаторы, симуляцию и security-гейты.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/backend-engineer.md`, `agents/roles/platform-security.md` (ревью)
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §4, §5 (T-011), §8
- `apps/api/AGENTS.md`, `docs/agent/PITFALLS.md`
- `docs/reference/ARCHITECTURE.md` §6, `docs/reference/SECURITY.md`
- `docs/runbooks/swap.md`, `docs/runbooks/swap-reconciler.md`
- `apps/api/src/modules/swap/swap.service.ts` и остальные файлы модуля `swap/**`

## Scope (разрешённые пути)

- `apps/api/src/modules/swap/swap.service.ts` → новые файлы в `apps/api/src/modules/swap/` (кроме `swap-tracking.service.ts` — зона T-012)
- связанные spec-файлы модуля `swap/**` — только сохранение/актуализация существующих тестов
- `docs/state/tasks/T-011-split-swap-service.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-011.md`
- **Docs impact:** `docs/reference/ARCHITECTURE.md` / `docs/reference/API.md` (если меняется карта модулей), `docs/journal/2026-12.md`, `docs/state/CURRENT.md` (если меняет срез); `pnpm docs:index` при изменении docs.

## Non-goals

- Не менять allowlist, валидаторы, симуляцию, minOut/price-impact/gas, step-up TOTP, kill switch, статусы и контракты.
- Не трогать `swap-tracking.service.ts`, reconciler/repair, схему БД, миграции и production.
- Не смешивать с фичами/багфиксами — только структурный перенос.

## Acceptance criteria

- [x] Публичные методы/контракты/DI-провайдеры `SwapService` сохранены; поведение и security-гейты не изменены. (`swap.service.ts` 2932 → 174 строки: `@Injectable()`, конструктор 11 зависимостей + `@Inject(DB)`, все 13 публичных методов с прежними сигнатурами; `swap.module.ts`/`swap.controller.ts` не менялись; allowlist/calldata/симуляция/minOut/price-impact/gas/step-up/kill switch/статусы/audit перенесены дословно — AST-сравнение с HEAD без расхождений логики.)
- [x] Подмодули выделены по зонам (quote, validate/calldata, build, approval, order-state); циклов нет, связи через фасад/явные интерфейсы. (`apps/api/src/modules/swap/swap-service/`: 17 файлов 43–550 строк — `shared`, `access`, `provider-guard`, `route-cache`, `market-impact`, `order-access`, `close-groups`, `validate`, `checks`, `build-failures`, `overview`, `preview`, `quote`, `build`, `ready`, `order-state`, `resolve`; `approval.service.ts` (ERC-20 approvals) не трогался, ветка `APPROVAL_REQUIRED` осталась в `build`/`ready` дословно. Циклов нет: подмодули не импортируют фасад; общие stateful-объекты (`SwapRouteCache`, `SwapProviderGuard`, `Logger`) — один экземпляр в фасаде.)
- [x] Все unit/e2e/typecheck зелёные; при риске — характеризующие тесты добавлены до переноса. (targeted `vitest run src/modules/swap`: 9 файлов/53 теста PASS; полный `--filter @nexter/api test`: 66 passed/26 skipped файлов, 344 passed/205 skipped тестов PASS — skipped DB e2e без `NEXTER_TEST_DB=1`; `--filter @nexter/api typecheck`, root `typecheck`, `lint`, `build` PASS. Перенос механический; AST-сравнение тел методов/функций с HEAD подтвердило эквивалентность, новые тесты не требовались — см. handoff.)
- [x] Security review `platform-security` подтверждает неизменность allowlist/валидаторов/симуляции/step-up/kill switch; замечания закрыты. — PASS (`docs/state/handoffs/2026-12-26-T-011-security-review.md`); замечаний 0, инварианты перенесены дословно.
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-011-review.md`) + security PASS; журнал/BOARD обновлены Team Lead.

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

- God-файл со сложными переходами статусов — перенос только механический; логику не менять.
- При любом сомнении в безопасности/контракте — остановиться и эскалировать Lead.
- T-012 (`swap-tracking.service.ts`) запускается только после завершения T-011.

## История статусов

| Дата       | Статус      | Кто              | Комментарий / ссылка                                                                                                                                                                                                                                                                        |
| ---------- | ----------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead        | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                                                                                                                                            |
| 2026-12-26 | ready       | team-lead        | декомпозиция утверждена владельцем; Phase 3; волна 3                                                                                                                                                                                                                                        |
| 2026-12-26 | in_progress | team-lead        | исполнитель backend-engineer запущен (session `ses_d4cd3b8c6ffeTN590NRV8Lxrox`)                                                                                                                                                                                                             |
| 2026-12-26 | in_review   | backend-engineer | `swap.service.ts` 2932 → фасад 174 строки + `swap-service/` (17 файлов 43–550 строк); публичный API/DI/security-гейты 1:1; targeted swap 9/53 PASS, полный API test 66 passed/26 skipped (344/205) PASS, `typecheck`/`lint`/`build` PASS; handoff `docs/state/handoffs/2026-12-26-T-011.md` |
| 2026-12-26 | done        | team-lead        | QA PASS (`docs/state/handoffs/2026-12-26-T-011-review.md`) + security PASS (`docs/state/handoffs/2026-12-26-T-011-security-review.md`); 45/45 функций MATCH, 13/13 методов; журнал/BOARD обновлены                                                                                          |
