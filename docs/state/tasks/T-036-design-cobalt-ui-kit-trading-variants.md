# T-036 — UI kit Cobalt и 2 варианта Trading → Overview (прототипы)

- **State:** blocked (пауза по решению владельца 2026-12-29; прототип зафиксирован)
- **Priority:** P1
- **Type:** research | feature (design exploration)
- **Requester:** Owner
- **Owner (роль / agent id):** team-lead (design lead, inline)
- **Session ID:** главная сессия
- **Depends on:** T-035 (дизайн-платформа ADR 0117), T-027
- **SLA / deadline:** 2026-12-28 (итеративно; heartbeat по сообщениям владельца)
- **Branch / worktree:** `main` (только docs; прототип зафиксирован в `docs/archive/design/cobalt-v4/`)
- **Created / Updated:** 2026-12-28

## Цель

По референсам и описанию вкуса владельца собрать UI kit нового направления **Cobalt** и на его основе
сделать 2 проработанных варианта страницы **Trading → Overview** (desktop-only, светлая тема) для выбора
направления перед внедрением в дизайн-пакет `apps/web/src/designs/<slug>/`.

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`
- Role: `agents/roles/team-lead.md`
- Spec: `docs/archive/work/specs/2026-12-28-design-cobalt-ui-kit-trading-overview-design.md`
- ADR: `docs/adr/0117-pluggable-design-packs.md`, `docs/runbooks/design-new.md`
- Рефференсы владельца (в чате 2026-12-28): направление вкуса, не копировать.
- Снимок данных: `Backups/design-preview/ui-v3/data/nexter-data.js` (20.12.2026).
- Текущая страница: `apps/web/src/features/trading/signal-overview-page.tsx`,
  `signal-trading-overview.tsx`, `trading-overview.tsx`, `trading-overview-command.tsx`.

## Scope (разрешённые пути)

- `docs/archive/design/cobalt-v4/**` (замороженный прототип: UI kit, 2 варианта, скриншоты, shoot.cjs).
- `docs/archive/work/specs/2026-12-28-design-cobalt-ui-kit-trading-overview-design.md`
- `docs/state/tasks/T-036-design-cobalt-ui-kit-trading-variants.md`, `docs/state/BOARD.md`
- `docs/runbooks/design-new.md` (зафиксировать правило owner: mobile — не делаем).
- **Не трогать** `apps/web/**`, `apps/api/**`, `packages/**`, production.

- **Docs impact:** spec (этот), task card, BOARD; по завершении — handoff + запись в
  `docs/journal/2026-12.md`; при выборе варианта — обновить spec и завести задачу на внедрение.

## Non-goals

- Внедрение в продукт (пакет дизайна) — отдельной задачей после выбора варианта.
- Изменение оболочки Signal, других страниц, API/БД/контрактов.
- Мобильная и тёмная темы (мобильная — принципиально никогда).

## Acceptance criteria

- [x] AC1: UI kit (`ui-kit.html`) — токены, типографика, иконки, контролы, данные, состояния.
- [x] AC2: 2 варианта Обзора (`ledger/index.html`, `statement/index.html`) на общем UI kit.
- [x] AC3: присутствует вся функциональность текущего Обзора; данные согласованы со снимком.
- [x] AC4: 1440×900 и 1920×1080 — без overflow/ошибок консоли; скриншоты сняты.
- [x] AC5: продуктовый код не изменён, Signal не тронут.

## Проверки (verification commands)

```bash
node docs/archive/design/cobalt-v4/shoot.cjs   # ожидается: все ok, 0 ошибок консоли/overflow
git status --short                            # ожидается: только docs/state, docs/work, docs/runbooks
```

## Риски / заметки

- Прототипы статические: реальные действия (drawer'ы, мутации) не выполняются — только визуальные
  состояния и простая интерактивность (фильтр, раскрытие строк, выбор).
- При переносе в пакет дизайна потребуется вынести view-model Обзора в публичный хук (отдельная задача).

## История статусов

| Дата       | Статус      | Кто       | Комментарий / ссылка                                                                                                                                                                       |
| ---------- | ----------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-28 | in_progress | team-lead | создана по запросу владельца                                                                                                                                                               |
| 2026-12-28 | in_review   | team-lead | UI kit + варианты A/B готовы; `docs/state/handoffs/2026-12-28-T-036.md`; ждём выбор владельца                                                                                              |
| 2026-12-28 | in_review   | team-lead | Итерация 2: вариант A (Ledger) обновлён в modern Material-стиле (`ledger/modern.css`, скриншоты обновлены); shoot PASS                                                                     |
| 2026-12-28 | in_review   | team-lead | Итерация 3: раскрытые ордера переделаны в seamless-подстроки таблицы (без вложенной коробки); выбор ордера → `Продать · N`; shoot PASS                                                     |
| 2026-12-29 | in_review   | team-lead | Итерация 4: добавлена оболочка в новом стиле (Material rail + topbar с тикером и кнопками кошелька/уведомлений/сети/часов/блокировки); shoot PASS                                          |
| 2026-12-29 | in_review   | team-lead | Итерация 5: сайдбар переделан по референсу (белый icon-rail 64px + тёмная контекстная панель 256px с BTC-карточкой, портфелем и быстрой покупкой); shoot PASS                              |
| 2026-12-29 | in_review   | team-lead | Итерация 6 (вариант 2 владельца): тёмная панель = контекст выбранного актива (карточка, метрики, ордера, действия), клик по строке/рынку переключает; дубли убраны; shoot PASS             |
| 2026-12-29 | blocked     | team-lead | Пауза по решению владельца: направление Cobalt приостановлено; прототип зафиксирован в `docs/archive/design/cobalt-v4/`, spec перенесён в `docs/archive/work/specs/`; возврат — по запросу |
