---
title: 'Signal Lab — сайдбар: узкий тёмный icon-rail из прототипа Cobalt Ledger'
status: in_review
date: 2026-12-29
owner: team-lead
adr: [0117]
plan: null
deployed: null
---

# Signal Lab — сайдбар: узкий тёмный icon-rail

## Запрос владельца

> «Нужен только сайдбар с иконками разделов и логотипом и кнопкой выхода — этот блок с криптой и сделками не нужен».

Переносим из прототипа Cobalt Ledger только левый icon-rail: логотип Nexter (текущий анимированный), подпись
`Menu`, иконки разделов с tooltip и синим индикатором активного раздела, кнопка выхода. Панель «Выбранный актив»
(цены, график, ордера, кнопки Купить/Продать) не переносится.

## Границы

- Только `apps/web/src/designs/signal-lab/{shell.tsx,styles.css,README.md}` и документация.
- `Signal` (`apps/web/src/designs/signal/**`, общие `signal*.css`) не меняется.
- API/БД/контракты не меняются, новых запросов ради сайдбара нет.
- Desktop-only, без мобильной версии: ниже `md` остаётся существующий fallback (мобильная навигация Signal).

## Acceptance criteria

- [x] AC1: В `Signal Lab` сайдбар — тёмный rail шириной 64px: текущий анимированный логотип Nexter, подпись `Menu`,
      иконки всех разделов из `navigation`, tooltip, индикатор активного раздела, кнопка выхода.
- [x] AC2: Блока «Выбранный актив» / крипто-контекста / сделок в сайдбаре нет; лишние API-запросы контекста удалены.
- [x] AC3: Signal не изменён; переключение на Signal / `?nexter-design=signal` возвращает прежний интерфейс.
- [x] AC4: Проверки: `design:check`, typecheck, lint, format, build, unit-тесты web; локальный Playwright-смоук на
      одноразовой тестовой БД (light/dark, 1440/1920/1024, tooltip, навигация, выход).
- [ ] AC5: Production deploy после явного одобрения владельца (ожидает решения владельца).

## Ревью (QA)

- Вердикт: **PASS** по AC1–AC4 (независимое ревью `qa-reviewer`: `docs/state/handoffs/2026-12-29-T-038-review.md`);
  AC5 unchecked — production deploy ожидает явного одобрения владельца.
- Независимые проверки QA: `design:check`, web/e2e typecheck, web test (89 файлов / 430 тестов), web build,
  api build, lint, prettier/`format:check`, `docs:check`/`team:check`, Playwright `design-platform.spec.ts` 1/1
  и временный rail-смоук 1/1 на одноразовой БД `nexter_test_sidebar` — PASS.
- Правки `frontend-engineer` перед ревью: контраст `Menu` 50% (AA 5.27:1), red-hover кнопки выхода (7.66:1).

## Проверки

```bash
npx pnpm@10.20.0 design:check
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 --filter @nexter/web build
npx pnpm@10.20.0 --filter @nexter/e2e typecheck
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 format:check
node scripts/docs/index.mjs && node scripts/docs/check.mjs && node scripts/team/sync-agents.mjs --check
```
