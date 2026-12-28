---
id: signal-lab-editable-copy-2026-12-29
type: spec
status: deployed
date: 2026-12-29
owner: team-lead
adr: [0117]
plan: null
deployed: '2026-12-29: commit 1eeeb09, deployment 5e73e79a-0fb1-44a6-a46e-5ae6701bdd75, bundle index-4l9yvNOv.js, no migration'
supersedes: []
supersededBy: []
tags: [frontend, design, design-platform, signal]
---

# Signal Lab — редактируемая копия Signal в отдельном пакете дизайна

## Intent

Владелец хочет вносить множество постепенных правок дизайна, не трогая production-Signal и сохраняя
возможность мгновенного отката. Прототип Cobalt приостановлен и зафиксирован
(`docs/archive/design/cobalt-v4/`). Решение владельца 2026-12-29: **отдельный пакет дизайна с копией
текущего Signal**, который появляется вторым выбором в `Настройки → Интерфейс → Дизайн`; Signal
остаётся встроенным default/fallback (ADR 0117).

## Goals

- [x] Пакет `apps/web/src/designs/signal-lab/` (`id: signal-lab`, имя `Signal Lab`) — редактируемая копия Signal.
- [x] `Shell` и `AuthLayout` — копии `designs/signal/*` с собственными именами и scope `html[data-design='signal-lab']`.
- [x] `styles.css` — собственная копия активных Signal CSS-слоёв, пере-скоупленная под `signal-lab`
      (старт визуально 1:1 с Signal); новые правки — только в пакете/в его `styles.css`.
- [x] Signal-предпочтения (accent/density/ticker/motion) применяются и для `signal-lab` (ядро применяет
      их только для `signal`): `applySignalPreferences()` в `index.tsx` + подписка в Shell/AuthLayout.
- [x] Signal и общие Signal CSS не изменяются; удаление папки пакета возвращает «только Signal».
- [x] Тесты/доки: `registry.test.ts` (обнаружение `signal-lab`), `design-platform.spec.ts` (в пикере 2 дизайна),
      README пакета, spec/task/handoff, BOARD, CURRENT при необходимости.

## Non-goals

- Не менять внешний вид Signal, `designs/signal/*`, `apps/web/src/signal*.css`, `styles.css`.
- Не вносить сами дизайн-правки в этом шаге (только каркас-копия).
- Не менять API/БД/контракты/миграции; не деплоить production без явного одобрения.
- Мобильная версия для новых дизайнов не проектируется (owner directive 2026-12-28); копия сохраняет
  существующие Signal-стили как есть.

## Реализация

- `manifest.json` — `id: signal-lab`, `name: Signal Lab`, `themes: [light, dark]`, `themePreview` как у Signal.
- `index.tsx` — `design: DesignModule`; вызывает `applySignalPreferences()` при загрузке модуля; импортирует `./styles.css`.
- `shell.tsx` / `auth-layout.tsx` — копии Signal с переименованием экспортов; `AUTH_CSS` пере-скоуплен на `signal-lab`;
  добавлен `useEffect` с `applySignalPreferences(preferences)`.
- `styles.css` — сгенерирован 2026-12-29 из Signal CSS-файлов, только правила с `html[data-design='signal']`
  пере-скоуплены на `html[data-design='signal-lab']` (плюс `FRAME_CSS` из `signal-settings-frame.tsx`);
  глобальные правила/анимации не дублируются. Внизу — секция для будущих override'ов.
- README пакета фиксирует правила правок и отката.

## Acceptance Criteria

- [x] `design:check` проходит с двумя дизайнами (`signal`, `signal-lab`).
- [x] `signal-lab` обнаруживается реестром и доступен в `DesignPicker` (`Настройки → Интерфейс → Дизайн`).
- [x] Продуктовые файлы Signal/ядра не изменены; изменения только в новом пакете + тесты/доки.
- [x] Проверки web (`typecheck`, `test`, `lint`, `build`) — PASS; фактические результаты в handoff.

## Rollback

Переключение на Signal в настройках или `?nexter-design=signal`; удаление `apps/web/src/designs/signal-lab/`
возвращает исходное состояние (один Signal). Signal-файлы не менялись.

## Проверки (2026-12-29)

- `node scripts/design/check.mjs` — PASS, 2 дизайна (`signal`, `signal-lab`).
- `npx pnpm@10.20.0 --filter @nexter/web typecheck` — PASS.
- `npx pnpm@10.20.0 --filter @nexter/web test` — PASS, 89 файлов / 430 тестов (добавлен тест обнаружения `signal-lab`).
- `npx pnpm@10.20.0 lint` — PASS (eslint 0 errors, boundaries 20/20, signal-only guard 862, design:check 2).
- `npx pnpm@10.20.0 --filter @nexter/web build` — PASS.
- `npx pnpm@10.20.0 --filter @nexter/e2e typecheck` — PASS; `format:check` — PASS; `docs:check`/`team:check` — PASS.
- Static login parity smoke (built dist, Playwright): Signal vs Signal Lab на `/login` — оба рендерятся, `data-design=signal-lab`,
  CSS-переменные совпадают, 0 page errors, скриншоты визуально идентичны.
- Полный Playwright e2e не запускался (нужна тестовая БД/секреты окружения).
