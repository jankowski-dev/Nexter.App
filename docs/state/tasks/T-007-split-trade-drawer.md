# T-007 — Разбить `apps/web/src/features/trade/token-trade-drawer.tsx`

- **State:** done
- **Priority:** P2
- **Type:** infra
- **Requester:** Owner
- **Owner (роль / agent id):** frontend-engineer
- **Session ID:** ses_d4cc84b70ffeNHO0NjN5sUPOBF
- **Depends on:** T-006
- **SLA / deadline:** оценка 2–3 ч; дедлайн — 2026-12-28 18:00 UTC; heartbeat каждые 10–15 мин
- **Branch / worktree:** `refactor/T-007-split-trade-drawer`; на время исполнения — текущее рабочее дерево (baseline-доки T-001/T-002 не закоммичены), scope изолирован
- **Created / Updated:** 2026-12-26
- **Handoff path:** `docs/state/handoffs/2026-12-26-T-007.md`
- **Journal entry:** `docs/journal/2026-12.md`

## Цель

Разбить `apps/web/src/features/trade/token-trade-drawer.tsx` (~2248 строк) на каталог `features/trade/token-trade-drawer/*` (контейнер + секции: amount / quote / approval / status / …) или файлы рядом, сохранив разметку, классы, тексты, данные и API-вызовы 1:1.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/frontend-engineer.md`
- План: `docs/work/plans/2026-12-26-file-structure-rework.md` §3, §5 (T-007), §8
- `apps/web/AGENTS.md`, `docs/agent/PITFALLS.md`
- `apps/web/src/features/trade/**`, Playwright `apps/e2e/tests/swap.spec.ts`, `apps/e2e/tests/phase5.spec.ts`

## Scope (разрешённые пути)

- `apps/web/src/features/trade/token-trade-drawer.tsx` (удалить/тонкий re-export)
- `apps/web/src/features/trade/token-trade-drawer/**` (или файлы рядом в `features/trade/`)
- связанные тесты в `apps/web/src/features/trade/**`
- `docs/state/tasks/T-007-split-trade-drawer.md` (свой прогресс), `docs/state/handoffs/YYYY-MM-DD-T-007.md`
- **Docs impact:** при изменении структуры — `docs/state/CURRENT.md` / `docs/reference/ARCHITECTURE.md` по факту, `docs/journal/2026-12.md`.

## Non-goals

- Не менять разметку, классы, тексты, aria-атрибуты, поведение, хуки, селекторы, API-вызовы и состояния.
- Не делать редизайн/оптимизацию логики.
- Не трогать backend, contracts, db и production.

## Acceptance criteria

- [x] Компонент рендерит те же состояния и разметку (классы/тексты/aria 1:1); хуки/селекторы/запросы не изменены. (Все JSX-блоки вырезаны из исходника по диапазонам строк и перенесены дословно; строки логики 148–1077 остались в контейнере без изменений. Временный SSR-снимок buy-состояния до/после: `14231` байт, `equal? true`; новый `token-trade-drawer.test.tsx` (2 теста) проверяет разметку buy/sell — PASS.)
- [x] Публичный импорт компонента сохранён; обновлены только внутренние импорты фичи. (`TokenTradeDrawer` экспортируется из `@/features/trade/token-trade-drawer` как прежде — корневой файл оставлен контейнером; импорты в `trading/trading-overview.tsx` и `watchlist/watchlist-page.tsx` не менялись; T-019 baseline `../settings/use-settings` сохранён в корне.)
- [x] `pnpm --filter @nexter/web typecheck`, `pnpm --filter @nexter/web test`, `pnpm --filter @nexter/web build` зелёные. (PASS: typecheck 0 ошибок; test 83 файла / 374 теста, 77.07s; build `tsc --noEmit && vite build`, 58.30s; targeted eslint/prettier 0 замечаний; root `pnpm lint` 0 ошибок + 1 pre-existing warning, boundaries selftest PASS 17.)
- [x] Playwright `swap`, `phase5` прогнаны при доступном окружении (иначе NOT RUN с причиной); визуальная проверка ключевых состояний отражена в handoff. (NOT RUN: `NEXTER_TEST_DB`/`DATABASE_URL`/`SETUP_TOKEN`/`AUTH_ENCRYPTION_KEY` не заданы, выделенная тестовая БД/API не поднимались; визуальных изменений нет — SSR-разметка до/после побайтово равна, markup-тест buy/sell зелёный; подробно в handoff.)
- [x] Handoff + запись в журнал + обновление карточки/доски по протоколу. — QA PASS (`docs/state/handoffs/2026-12-26-T-007-review.md`); журнал/BOARD обновлены Team Lead; Low по baseline 2249 → 1192 — follow-up T-023.

## Проверки (verification commands)

```bash
pnpm --filter @nexter/web typecheck
pnpm --filter @nexter/web test
pnpm --filter @nexter/web build
pnpm --filter @nexter/e2e test:e2e -- tests/swap.spec.ts tests/phase5.spec.ts   # если окружение доступно
```

Ожидается: веб-проверки зелёные; Playwright PASS или зафиксирован NOT RUN с причиной.

## Риски / заметки

- Файл большой и с множеством состояний — переносить секции без изменения логики; при сомнении остановиться и эскалировать Lead.
- Не смешивать с фичами/багфиксами; только структурный перенос.
- Не параллелить с T-005/T-006/T-008: frontend lane — один writer на область.

## История статусов

| Дата       | Статус      | Кто               | Комментарий / ссылка                                                                                                                                               |
| ---------- | ----------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-26 | backlog     | team-lead         | создана по плану `2026-12-26-file-structure-rework.md`; ждёт утверждения декомпозиции владельцем                                                                   |
| 2026-12-26 | ready       | team-lead         | декомпозиция утверждена; T-006 (`done`, QA PASS) сняла зависимость; frontend lane                                                                                  |
| 2026-12-26 | in_progress | team-lead         | исполнитель frontend-engineer запущен (session `ses_d4cc84b70ffeNHO0NjN5sUPOBF`)                                                                                   |
| 2026-12-26 | in_review   | frontend-engineer | `token-trade-drawer.tsx` → контейнер + 13 модулей `token-trade-drawer/*` (2248 → 1192 строки); проверки зелёные; handoff `docs/state/handoffs/2026-12-26-T-007.md` |
| 2026-12-26 | done        | team-lead         | QA PASS (`docs/state/handoffs/2026-12-26-T-007-review.md`); разметка/логика 1:1, web 83/374 PASS, root lint + selftest 17/17 PASS; журнал/BOARD обновлены          |
