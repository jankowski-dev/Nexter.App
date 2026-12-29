# T-038 — Signal Lab: узкий тёмный сайдбар (icon-rail)

- **State:** in_review
- **Priority:** P1
- **Type:** feature (design pack)
- **Requester:** Owner
- **Owner (роль / agent id):** team-lead (inline)
- **Session ID:** главная сессия
- **Depends on:** T-037 (Signal Lab)
- **SLA / deadline:** 2026-12-29
- **Branch / worktree:** `main` (локально; production deploy — только после одобрения владельца)
- **Created / Updated:** 2026-12-29

## Цель

Перенести в `Signal Lab` только сайдбар из прототипа Cobalt Ledger: узкий тёмный icon-rail с текущим логотипом
Nexter, иконками разделов и кнопкой выхода. Панель «Выбранный актив» с крипто-котировками, ордерами и сделками
не переносится. `Signal` остаётся нетронутым default/fallback.

## Контекст-пак

- `AGENTS.md`, `agents/PROTOCOL.md`
- Spec: `docs/work/specs/2026-12-29-signal-lab-rail-sidebar.md`
- Пакет: `apps/web/src/designs/signal-lab/` (`shell.tsx`, `styles.css`, `README.md`)
- Прототип (исторический): `docs/archive/design/cobalt-v4/ledger/modern.css` (`.m-nav-*`)
- QA-ревью: `docs/state/handoffs/2026-12-29-T-038-review.md`

## Scope

- `apps/web/src/designs/signal-lab/{shell.tsx,styles.css,README.md}`
- docs: spec/карточка/handoff/BOARD/journal.
- **Не трогать:** `apps/web/src/designs/signal/**`, общие `signal*.css`, API/БД/контракты; production без одобрения.

## Acceptance criteria

- [x] AC1: Тёмный icon-rail 64px: текущий анимированный логотип Nexter, `Menu`, иконки разделов, tooltip, индикатор
      активного раздела, кнопка выхода.
- [x] AC2: Нет панели «Выбранный актив», котировок, ордеров, кнопок Купить/Продать и лишних запросов контекста.
- [x] AC3: `Signal` не изменён; откат — выбор Signal / `?nexter-design=signal` / удаление правок пакета.
- [x] AC4: Проверки и локальный Playwright-смоук PASS (см. handoff).
- [ ] AC5: Production deploy — ожидает явного одобрения владельца.

## История статусов

| Дата       | Статус    | Кто               | Комментарий / ссылка                                                                                                                                           |
| ---------- | --------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-29 | in_review | team-lead         | rail-only реализован в `signal-lab`; проверки/смоук PASS; ждём одобрение на деплой                                                                             |
| 2026-12-29 | in_review | frontend-engineer | 2 правки `styles.css`: контраст `Menu` 50%, red-hover кнопки выхода                                                                                            |
| 2026-12-29 | in_review | qa-reviewer       | PASS по AC1–AC4 (независимое ревью, `docs/state/handoffs/2026-12-29-T-038-review.md`); AC5 (production deploy) — unchecked, ожидает явного одобрения владельца |
