---
id: signal-lab-rail-sidebar-2026-12-29
type: spec
title: 'Signal Lab — сайдбар: узкий тёмный icon-rail из прототипа Cobalt Ledger'
status: deployed
date: 2026-12-29
owner: team-lead
adr: [0117]
plan: null
deployed: '2026-12-29: commit b11be3b, deployment 417a2d59-c8e7-42cb-ab37-e5e7294a48a6, bundle index-j5k5Q5tP.js + signal-lab index-D4gjlCLB.css, no migration'
supersedes: []
supersededBy: []
tags: [frontend, design, design-platform, signal]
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
- [x] AC5: Production deploy после явного одобрения владельца — выполнен 2026-12-29: deployment
      `417a2d59-c8e7-42cb-ab37-e5e7294a48a6` (`SUCCESS`), commit `b11be3b`; backup/rollback/smoke — см. раздел «Релиз».

## Ревью (QA)

- Вердикт: **PASS** по AC1–AC4 (независимое ревью `qa-reviewer`: `docs/state/handoffs/2026-12-29-T-038-review.md`);
  AC5 закрыт production deploy 2026-12-29 после одобрения владельца (решение Lead: deploy успешен, QA PASS; review-файл
  сохраняет исторический вердикт PASS до деплоя).
- Независимые проверки QA: `design:check`, web/e2e typecheck, web test (89 файлов / 430 тестов), web build,
  api build, lint, prettier/`format:check`, `docs:check`/`team:check`, Playwright `design-platform.spec.ts` 1/1
  и временный rail-смоук 1/1 на одноразовой БД `nexter_test_sidebar` — PASS.
- Правки `frontend-engineer` перед ревью: контраст `Menu` 50% (AA 5.27:1), red-hover кнопки выхода (7.66:1).

## Релиз (production deploy, 2026-12-29)

- **Commit / push:** `b11be3b7a3a4f9db833b88a6bfc05a2a126fa5bc` (`feat(design): port slim dark sidebar rail to Signal Lab (T-038)`);
  push `98db5d9..b11be3b main -> main` 2026-12-29T00:29:54Z.
- **Pre-deploy backup:** `Backups/prod/dumps/nexter-2026-12-29T00-27-11-085Z.dump.enc` (gitignored; encrypted 39 161 081 Б
  SHA-256 `9dc237291ebe86d8c5a9765944c0985b7590b1348bd2485a8bc18d5b54a54d8b`; plaintext 39 161 046 Б SHA-256
  `f2fb53a2ae6c492a2a4cfe582a71332c58f22d0145d79e334732c9bb3ae3463b`; `pg_restore --list` 674 строки / 659 TOC /
  99 TABLE DATA; round-trip verified; plaintext удалён).
- **Rollback target:** deployment `5e73e79a-0fb1-44a6-a46e-5ae6701bdd75` (`SUCCESS`, commit
  `1eeeb095386c9b6eedc55837e51d764d9deccda3`, T-037); схема/миграции не менялись (68 миграций / 87 таблиц).
- **Deployment:** `417a2d59-c8e7-42cb-ab37-e5e7294a48a6` — `SUCCESS` (created `2026-12-29T00:29:54.455Z`, commit
  `b11be3b7a3a4f9db833b88a6bfc05a2a126fa5bc`, build→deploy SUCCESS `00:31:51Z`, imageDigest
  `sha256:30edc1ed942891873e16cd7ed71e47b562aee40c7cc114eae89df31548327d8a`); pre-deploy migrate без новых миграций.
- **Production smoke (read-only):** `/health` 200, `/ready` 200 (`database: ok`), `/health` `Accept: text/html` →
  `302 /health/nutrition`; `/login` 200 → main JS `assets/index-j5k5Q5tP.js` (2 038 646 Б, SHA-256
  `172b0a2d101b5ce362a94dd6bfa557e0c70d552e9442d99f6da7c617d2292deb`) и main CSS `assets/index-uWSWtgDJ.css` (530 754 Б,
  SHA-256 `b15b4c6b1431d073de0a7b3b93dc8058405dfe972732cebb30e23b65d0b36dbd`) — 200 `immutable`, байт-в-байт с локальной
  сборкой (`Signal Lab` ×1, `signal-lab` ×3 в JS); lazy CSS `signal-lab` `assets/index-D4gjlCLB.css` (405 109 Б, SHA-256
  `a629fbe87f8bf41bf90cfceae93cc76f1577c7dbd5b9932d36138f98576e3c47`) 200 `immutable`, байт-в-байт, `sl-rail` 29 вхождений,
  `sl-context` 0; `/ui-config.js` 200 `no-store` (41 Б, SHA-256 `d426beef8dbde409ffdd9f47702c47476c2fe227dc711ca7f1eb04e2edfb4d97`);
  `/theme.js` 200 `no-store` (4 853 Б, SHA-256 `ec429c4d0c3039eb6d135a1463945ef813de8017ea56ee6d4718518072fd214e`);
  Playwright production `/login?nexter-design=signal-lab` → `data-design=signal-lab`, форма входа, localStorage
  `signal-lab`, 0 page errors, failed requests 0; `/login?nexter-design=signal` → `data-design=signal`, 0 errors;
  14 deep links 200; неавторизованные `/api/v1/settings`, `/api/v1/dashboard/summary`, `/api/v1/health/status` → 401.
- **Не проверялось:** авторизованный сценарий внутри приложения на production (smoke read-only без кредов владельца);
  полный Playwright 30 спеков на production; прямые SQL к prod.
- **Ops-замечание:** `Backups/prod/railway-backup.cjs` на Windows оставляет orphan SSH-туннель (порт 55439) — оба туннеля
  завершены вручную, порт свободен; follow-up — исправить скрипт/добавить cleanup. В runtime-логах — предсуществующие
  внешние RPC-ошибки Ethereum/BSC, не связаны с T-038.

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
