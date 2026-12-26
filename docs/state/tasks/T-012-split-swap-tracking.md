# T-012 — `swap-tracking.service.ts` → подмодули

- **State:** done
- **Priority:** P1
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** backend-engineer
- **Reviewer (обязательно):** platform-security
- **Session ID:** ses_d4c87b3d0ffeqnU4GzztB8jBU6
- **Depends on:** T-011
- **SLA / deadline:** оценка 2–3 ч; дедлайн — 2026-12-29 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-012-split-swap-tracking`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-012.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Разбить `apps/api/src/modules/swap/swap-tracking.service.ts` (~1877 строк) на подмодули `tracker`, `replacement`, `reorg`, `confirmations` (и необходимые helper'ы) в пределах `apps/api/src/modules/swap/`. События, статусы и поведение не меняются.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/backend-engineer.md`, `agents/roles/platform-security.md` (ревью)
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §4, §5 (T-012), §8
- `apps/api/AGENTS.md`, `docs/agent/PITFALLS.md`
- `docs/reference/ARCHITECTURE.md` §6, `docs/reference/SECURITY.md`
- `docs/runbooks/swap.md`, `docs/runbooks/swap-reconciler.md`
- `apps/api/src/modules/swap/swap-tracking.service.ts` и модуль `swap/**`

## Scope (разрешённые пути)

- `apps/api/src/modules/swap/swap-tracking.service.ts` → новые файлы в `apps/api/src/modules/swap/` (только tracking-зона)
- связанные spec-файлы модуля `swap/**` — только сохранение/актуализация существующих тестов
- `docs/state/tasks/T-012-split-swap-tracking.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-012.md`
- **Docs impact:** `docs/reference/ARCHITECTURE.md` (если меняется карта модулей), `docs/journal/2026-12.md`; `pnpm docs:index` при изменении docs.

## Non-goals

- Не менять события/статусы/логику реоргов, подтверждений, replacement и контракты.
- Не трогать `swap.service.ts` (зона T-011), reconciler/repair, схему БД, миграции и production.

## Acceptance criteria

- [x] Публичный API/DI/события/статусы `SwapTrackingService` сохранены; поведение не изменено. (`swap-tracking.service.ts` 1877 → 91 строка: `@Injectable()`, `OnApplicationBootstrap`/`OnApplicationShutdown`, конструктор 8 зависимостей + `@Inject(DB)`/`@Inject(DB_POOL)` и 6 публичных методов с прежними сигнатурами; `swap.module.ts`/`swap.controller.ts`/`swap.service.ts` не менялись; AST 28/28 методов + 4/4 хелпера MATCH, строковые литералы 28/28 MATCH; переходы статусов/события/аудит/replacement/reorg/confirmations/учёт — дословно.)
- [x] Подмодули tracker / replacement / reorg / confirmations выделены; циклов импортов нет. (`apps/api/src/modules/swap/swap-tracking/`: `shared.ts` 39, `replacement.ts` 322, `reorg.ts` 511, `confirmations.ts` 537, `tracker.ts` 521 — все <600; граф импортов `NO CYCLES`; один экземпляр `Logger('SwapTrackingService')` и tracker-состояния на сервис; override `accountConfirmedOrder` в `EvidenceTrackingService` сохранён через callback фасада.)
- [x] Unit/e2e/typecheck зелёные; при риске — характеризующие тесты добавлены до переноса. (targeted `vitest run src/modules/swap`: 9 файлов/53 теста PASS; полный `--filter @nexter/api test`: 71 passed/26 skipped файлов, 372 passed/205 skipped тестов PASS — skipped DB e2e без `NEXTER_TEST_DB=1`; `--filter @nexter/api typecheck`, root `typecheck`, `lint` (+boundaries selftest 18), `build` PASS. Перенос механический; AST-сравнение с HEAD подтвердило эквивалентность — новые тесты не требовались, существующие не менялись.)
- [x] Security review `platform-security` подтверждает неизменность логики статусов/реоргов/учёта; замечания закрыты. — PASS (`docs/state/handoffs/2026-12-26-T-012-security-review.md`); 36/36 MATCH, замечаний нет.
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-012-review.md`) + security PASS; журнал/BOARD обновлены Team Lead; Low по baseline — T-024.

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

- Сложные переходы статусов и реорги — перенос только механический; логику не менять.
- Запускать только после T-011 (swap-модуль последовательно).
- При сомнениях в поведении — остановиться и эскалировать Lead.

## История статусов

| Дата       | Статус      | Кто              | Комментарий / ссылка                                                                                                                                                                                                                                                                                                                                          |
| ---------- | ----------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-26 | backlog     | team-lead        | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                                                                                                                                                                                                              |
| 2026-12-26 | ready       | team-lead        | T-011 (`done`, QA + security PASS) сняла зависимость; Phase 3; волна 7                                                                                                                                                                                                                                                                                        |
| 2026-12-26 | in_progress | team-lead        | исполнитель backend-engineer запущен (session `ses_d4c87b3d0ffeqnU4GzztB8jBU6`)                                                                                                                                                                                                                                                                               |
| 2026-12-26 | in_review   | backend-engineer | `swap-tracking.service.ts` 1877 → фасад 91 строка + `swap-tracking/` (5 файлов 39–537 строк: tracker/replacement/reorg/confirmations/shared); AST 28/28 методов + хелперы MATCH, циклов нет; targeted swap 9/53 PASS, полный API test 71 passed/26 skipped (372/205) PASS, `typecheck`/`lint`/`build` PASS; handoff `docs/state/handoffs/2026-12-26-T-012.md` |
| 2026-12-26 | done        | team-lead        | QA PASS (`docs/state/handoffs/2026-12-26-T-012-review.md`) + security PASS (`docs/state/handoffs/2026-12-26-T-012-security-review.md`); 28/28 методов + 4/4 хелпера, 253 литерала MATCH; журнал/BOARD обновлены                                                                                                                                               |
