# T-040 — Settings V3 «Слои» + Concept B header в Signal Lab

- **State:** done
- **Priority:** P1
- **Type:** feature (frontend / design-platform / UI kit)
- **Requester:** Owner (утвердил V3 «Слои» + Concept B header 2026-12-30)
- **Owner (роль / agent id):** frontend-engineer (реализация); QA: qa-reviewer — PASS AC1–AC10 (3 Low fixed `7cc3a10`; AC11 закрыт релизом); docs: docs-curator; deploy: platform-security/Lead — SUCCESS `3ad5c286…` (`532dcad`)
- **Session ID:** —
- **Depends on:** T-039 (`done`; предыдущий production `663b7f2f`/`b164ed2` — rollback-цель T-040, `REMOVED`), T-037/T-038 (Signal Lab, `done`)
- **SLA / deadline:** 2026-12-31 (heartbeat каждые 10–15 мин)
- **Branch / worktree:** `feat/T-040-settings-v3` — 10 коммитов: `a47fd27`, `6084104`, `e2a1a22`, `3138a42`, `0ed9c2f`, `84b49f8`, `a5ca745`, `53633a2`, `1c5bcb9`, `7cc3a10` + docs `532dcad`; fast-forward `main` `5c24f32 → 532dcad`, push `5c24f32..532dcad main -> main`; HEAD=`origin/main`=`532dcadf6cd64413e3de00d17b7b500c04ebf518`
- **Created / Updated:** 2026-12-30
- **Spec:** `docs/work/specs/2026-12-30-settings-v3-integration-design.md` (`status: deployed`)
- **Plan:** `docs/work/plans/2026-12-30-settings-v3-integration.md` (`status: done`, `deployed`)
- **Review / Handoff:** `docs/state/handoffs/2026-12-30-T-040.md` (DONE — production deployment `3ad5c286-9a74-4ef5-83f2-796a958525c5` SUCCESS), `docs/state/handoffs/2026-12-30-T-040-review.md` (исторический снапшот QA: PASS AC1–AC10; 3 Low fixed in `7cc3a10`)

## Цель

Интегрировать в продакшн утверждённый Settings V3 «Слои» + тёмную командную шапку Concept B **только в
Signal Lab** (`html[data-design='signal-lab']`): 10 разделов (Общие, Интерфейс, Задачи, Заметки, Трейдинг,
Финансы, Оповещения, ИИ-функции, Данные, Доступ), только редактируемые настройки и действия, аккордеоны
(по умолчанию свёрнуты), единые UI-kit контролы, кастомные `SelectMenu` и `TimePicker` (без нативных
`<select>`/`input[type=time]`), сохранение по матрице spec, черновики между разделами. **Signal остаётся
нетронутым default/fallback**; API/БД/контракты не меняются. После QA PASS → docs-curator →
platform-security deploy в production (свежий encrypted backup, rollback, smoke).

## Контекст-пак (читать только это + роль/протокол)

- `AGENTS.md`, `agents/PROTOCOL.md`, роль `agents/roles/frontend-engineer.md` / `qa-reviewer.md` / `docs-curator.md`
- Spec: `docs/work/specs/2026-12-30-settings-v3-integration-design.md`
- План (выполнять по шагам, Tasks 1–8): `docs/work/plans/2026-12-30-settings-v3-integration.md`
- Утверждённый референс (песочница, gitignored, не коммитить):
  `Backups/design-preview/settings-v2/content-lab/{README.md,variant-3.css,variant-3.js,lab-data.js,lab-core.js,lab-shell.css,lab-select.*,lab-time.*,shots/}`
- Платформа дизайнов: `docs/adr/0117-pluggable-design-packs.md`, `apps/web/src/designs/{contract.ts,provider.tsx,screens.ts,registry.ts}`, `apps/web/src/designs/signal-lab/*`, `apps/web/src/designs/signal/*`
- Код настроек: `apps/web/src/features/settings/*`, `apps/web/src/app/router.tsx`, `apps/web/src/components/ui/*`,
  `apps/web/src/lib/ui-preferences.ts`, `apps/web/public/theme.js`, `apps/web/src/lib/{app-lock.tsx,confirm.tsx,wallet-context.tsx,error-messages.ts}`
- Тесты: `apps/web/src/features/settings/*.test.*`, `apps/web/src/designs/{screens.test.ts,provider.test.tsx}`,
  `apps/e2e/tests/{signal-settings-workspace,themes,design-platform,token-settings,manual-flows,phase5,finance,dashboard-aquarium,owner-batch,auth}.spec.ts`
- `apps/web/AGENTS.md`, `apps/e2e/AGENTS.md`, `docs/agent/PITFALLS.md`, `docs/DOCS_SYSTEM.md`

## Scope (разрешённые пути)

- `apps/web/src/components/ui/{select-menu,time-picker}.{tsx,css,test.tsx}`
- `apps/web/src/designs/signal-lab/**` (settings/*, index.tsx, styles.css, README.md)
- `apps/web/src/features/settings/settings-v3-data.ts`
- `apps/web/src/designs/screens.ts`, `apps/web/src/designs/screens.test.ts`
- `apps/web/src/app/router.tsx` (маршрут `/settings/notes`, `validateSearch` group для trading/notifications/data)
- `eslint.config.mjs` — только при необходимости обновить max-lines для `apps/web/src/app/router.tsx` (ticket T-040; count 69 не менять)
- `apps/e2e/tests/settings-v3.spec.ts`, `apps/e2e/tests/settings-v3-fallback.spec.ts`
- Docs: `docs/state/{CURRENT.md,BOARD.md,tasks/T-040-*.md,handoffs/2026-12-30-T-040*.md}`,
  `docs/journal/2026-12.md`, `apps/web/AGENTS.md`, `docs/reference/ARCHITECTURE.md` (при необходимости),
  `docs/work/{specs,plans}/2026-12-30-settings-v3-integration*.md` (статусы/перенос в архив после `done`).
- **Не трогать:** `apps/api/**`, `packages/**`, `apps/web/src/designs/signal/**`, `apps/web/src/signal*.css`,
  `apps/web/public/theme.js`, старые `features/settings/*-page.tsx`/`signal-settings-frame.tsx`,
  `apps/web/src/app/navigation.ts`, production/секреты. `Backups/**` не коммитить.

- **Docs impact (по `docs/DOCS_SYSTEM.md`):** `docs/state/CURRENT.md` (§3 Signal Lab Settings V3/маршруты/
  legacy, §5 тесты/design-check), `apps/web/AGENTS.md` (карта/IA/дизайн-платформа), `docs/reference/ARCHITECTURE.md`
  (scope/screens/baseline при изменении), `apps/web/src/designs/signal-lab/README.md`, `docs/journal/2026-12.md`,
  статусы spec/plan, handoff/BOARD/карточка; `pnpm docs:index && pnpm docs:check && pnpm team:check`.

## Non-goals

- Изменения API/контрактов/БД/миграций/аудита/security-гейтов; новые env/секреты.
- Изменение Signal (файлы/стили/страницы/навигация/page scope/`theme.js`) — Signal остаётся как есть.
- Новый пункт навигации `System`/хаб `/system`; перенос read-only страниц (`accounts`, `accounting`,
  `strategies`, `audit`, `system`, `data-quality`, `diagnostics`) — они остаются доступны по старым URL
  (в Signal Lab — legacy fallback, не в V3-навигации).
- Мобильный редизайн; поиск/Ctrl+K; статистика секций; read-only блоки/таблицы/бейджи/вложенные карточки/
  промо/кросс-ссылки в V3; удаление старых Signal-страниц/маршрутов.
- Push/deploy в production исполнителем (делает Lead/platform-security после QA PASS).

## Acceptance criteria

- [x] AC1: Signal не изменён (`designs/signal/**`, `signal*.css`, `theme.js`, старые страницы/фрейм/маршруты);
      при `data-design='signal'` V3 не рендерится; Signal-спеки проходят без ослабления ожиданий.
- [x] AC2: Только Signal Lab: `designs/signal-lab/index.tsx` `screens` override (10 канонических id + 5 legacy
      редиректов); live-переключение Signal ↔ Signal Lab работает без перезагрузки; `design:check` PASS.
- [x] AC3: Шапка Concept B: динамический заголовок раздела (22px @1920, 20px @1440/низких окнах), без
      «Настройки»/поиска/Ctrl+K/статистики; 10 вкладок 5×2 (иконка+подпись+short), активная
      `rgba(255,255,255,.05)`/border `.08`/белая (не белая), hover `.03`; справа «Свернуть все / Развернуть все»
      и primary «Сохранить настройки» (только на разделах с save); path-состояние раздела; `/settings` →
      `/settings/interface`.
- [x] AC4: Контент V3: нет page-head; аккордеоны collapsed по умолчанию и сбрасываются при смене раздела;
      шапка секции — только иконка/заголовок/краткое описание/шеврон, без чипов/бейджей/разделителя;
      padding 18/18 и 10/10; точечный фон 18px light/dark, карточки непрозрачные; 2 равные колонки gap 32,
      4 поля 2+2, нечётные ≤1, single-field слева, без span; help без однословных сирот на 1920/1440;
      «Капитал и Dashboard» — 6 строк × 2 switch (без table), «Курсы» — 3 строки без бейджей/кнопок;
      «Заметки» — только автосохранение; «Интерфейс» — дизайн/тема 36/r8/1px в равных колонках,
      плотность/акцент выровнены, «Цвета данных» в левой колонке с icon-only кнопками, «Сеть кошелька» слева;
      в V3 нет таблиц/вложенных карточек/промо/кросс-ссылок.
- [x] AC5: UI kit: `SelectMenu` и `TimePicker` в `components/ui/*` (порталы, ARIA combobox/listbox/option,
      keyboard Enter/Space/стрелки/Home/End/Escape/Tab, click-outside, возврат фокуса, viewport-флип, слоты
      00:00–23:30, light/dark); в V3 0 нативных `<select>`/`input[type=time]`; кнопки 36/0 13/6/13px 600/r8/
      border 1/icon 14, варианты neutral/primary/danger, icon-only 36×36; segmented 36/options 30/padding 0 10/
      12px 600; Save не смещается при hover/focus/active.
- [x] AC6: Только редактируемое и канон полей: маппинг spec §3; `notificationsPollSeconds` только в
      «Оповещения → В приложении»; `robotGroupId` только в «Трейдинг → tokens»; `autosaveIntervalSeconds`
      только в «Заметки → notes-store»; дубли/read-only блоки/ссылки удалены из V3; read-only страницы
      доступны по старым URL (не 404), но не входят в V3.
- [x] AC7: Маршруты/deep links: 10 канонических путей; `/settings/notes` (Signal → `/settings/tasks`, Signal Lab
      → V3 «Заметки»); old `/settings/{market,tokens,bots,viber,export}` в Signal Lab → канонический путь с
      `?group=`; `?group=` открывает аккордеон и переживает reload; Signal-маршруты без редиректов.
- [x] AC8: Сохранение: матрица spec §4; Save в шапке активного раздела, состояния clean/dirty/pending/success/
      error (role=status/alert, aria-busy), disabled при clean/pending, без прыжков; на «Данных»/«Доступе»
      Save нет; черновики переживают переключение разделов; уход из настроек/закрытие вкладки предупреждает;
      локальные префы/цвета/сеть сразу, poll-интервалы по Save; ошибка не теряет черновик.
- [x] AC9: Все 10 разделов по spec §3/§4 реализованы (Общие, Интерфейс, Задачи, Заметки, Трейдинг, Финансы,
      Оповещения, ИИ-функции, Данные, Доступ), формы работают через существующие API.
- [x] AC10: Гейты: `design:check`, `lint` (0 errors/0 warnings; boundaries selftest 20/20; baseline counts
      90/14/1/69 без новых исключений, кроме допустимого max-lines router T-040), signal-only guard,
      `format:check`, `typecheck` web/e2e, `web test`, `web build`, `docs:index && docs:check && team:check`;
      новые Playwright-спеки V3 + затронутые Signal-спеки PASS на одноразовой тестовой БД; визуальный QA
      1920×1080/1440×900 light/dark (V3 + Signal), 0 ошибок консоли/сети.
- [x] AC11: Документация/релиз: обновлены CURRENT/AGENTS/README пакета/журнал/spec-plan/handoff/BOARD/карточка;
      после QA PASS — docs-curator → platform-security deploy в production со свежим encrypted backup,
      rollback target и smoke (выполняет Lead/platform-security; не frontend-исполнитель).
      _Закрыто 2026-12-30: документация обновлена docs-curator; production deploy
      `3ad5c286-9a74-4ef5-83f2-796a958525c5` (`532dcad`) SUCCESS, pre-deploy backup
      `nexter-2026-12-30T07-40-27-719Z.dump.enc`, rollback target `663b7f2f…` (`REMOVED`), smoke PASS
      (см. «QA / реализация / релиз» и handoff)._

## QA / реализация / релиз (2026-12-30)

- **Коммиты:** `a47fd27` (UI-kit `SelectMenu`/`TimePicker`), `6084104` (model/payloads/route `settings.notes`),
  `e2a1a22` (shell/context/styles), `3138a42` (general/interface/tasks/notes), `0ed9c2f` (trading/notifications/AI),
  `84b49f8` (finance/data/access), `a5ca745` (polish header/rates/help), `53633a2` (e2e), `1c5bcb9` (AI placeholder `sk-...`),
  `7cc3a10` (3 Low QA fixes: AI help NBSP, normalized drafts, block legacy exits).
- **Diff:** 43 файла, +11342/−1 (`apps/web/**`, `apps/e2e/**`, `eslint.config.mjs` — max-lines `app/router.tsx` 702→719,
  ticket T-040; baseline count 69 не менялся). API/DB/contracts/Signal-файлы не изменены.
- **Реализация:** Settings V3 только в Signal Lab — `designs/signal-lab/settings/*` (model/fields, payloads, drafts,
  context, ui, icons, screen, sections), `index.tsx` `screens` override (10 канонических `settings.*` → одна функция
  `SignalLabSettingsScreen`, 5 legacy-id → `SignalLabSettingsLegacyRedirect`), scoped CSS в конце `designs/signal-lab/styles.css`;
  UI-kit `components/ui/select-menu.*`/`time-picker.*` (0 нативных `select`/`input[type=time]` в V3, порталы, ARIA, keyboard,
  viewport flip, 48 слотов 00:00–23:30); core-адаптер `features/settings/settings-v3-data.ts`; `settings.notes` в
  `designs/screens.ts` + маршрут `/settings/notes` (Signal fallback → `/settings/tasks`).
- **Маршруты:** `/settings` → `/settings/interface`; `/settings/{general,interface,tasks,trading,finance,notifications,ai,data,security}`
  - новый `/settings/notes`; legacy `market/tokens/bots/viber/export` в Signal Lab → канон + `?group=`; read-only
    `accounts/accounting/strategies/audit/system/data-quality/diagnostics` доступны по старым URL (Signal-fallback),
    но не в V3-навигации; `/system`-хаба нет.
- **Сохранение:** primary в шапке активной секции; на «Данных»/«Доступе» Save скрыт; черновики в провайдере,
  нормализованный diff (`settings-drafts.ts`); `beforeunload`/confirm при уходе (включая legacy/внешние маршруты,
  `shouldBlockSettingsV3Navigation`); локальные префы «Интерфейса» сразу, poll по Save; канон полей
  `notificationsPollSeconds` (Оповещения), `robotGroupId` (Трейдинг/tokens), `autosaveIntervalSeconds` (Заметки).
- **Проверки:** web test **100 файлов / 476 тестов PASS**; web/e2e typecheck PASS; `lint` PASS (eslint 0; boundaries
  selftest 20/20; baseline **90/14/1/69**; signal-only guard 899; `design:check` 2 дизайна); web build PASS;
  `format:check` PASS; Playwright V3 **10/10 PASS** (`settings-v3.spec.ts` + `settings-v3-fallback.spec.ts`);
  Signal-регрессия 10 спеков — 11/11 PASS (QA); визуальный/геометрический аудит 1920×1080/1440×900 light/dark PASS,
  0 ошибок консоли/сети; 390×844 без горизонтального overflow.
- **QA-ревью:** `docs/state/handoffs/2026-12-30-T-040-review.md` — **VERDICT PASS** (0 Critical / 0 High; 3 Low
  non-blocking; review-файл — исторический снапшот 9 коммитов до фикса). Все 3 Low закрыты в `7cc3a10`: (1) NBSP в AI-key help;
  (2) нормализация черновиков, чтобы черновик, совпавший с сервером, не давал ложный `hasDrafts`; (3) блокировка ухода
  с черновиком за пределы 10 канонических V3-путей (включая legacy read-only `/settings/*`). AC11 закрыт релизом.
- **Production deploy (2026-12-30):** fast-forward `main` `5c24f32 → 532dcad`, push `5c24f32..532dcad main -> main`;
  deployment `3ad5c286-9a74-4ef5-83f2-796a958525c5` — `SUCCESS` (created `2026-12-30T07:42:52.201Z`, commit
  `532dcadf6cd64413e3de00d17b7b500c04ebf518`, imageDigest
  `sha256:c3aa3157377f99fb58f633e3e644a732da4fbc71da95db5464c3a00e45e386bf`); pre-deploy backup
  `nexter-2026-12-30T07-40-27-719Z.dump.enc` (round-trip + `pg_restore --list` OK, plaintext удалён); rollback target
  `663b7f2f-4e14-478a-bce5-4f88289b4b3d` (T-039, образ `sha256:3fd90892…`) помечен Railway `REMOVED` — откат образом
  или `git revert 5c24f32..532dcad`; схема/миграции не менялись (68/87); smoke PASS: `/health` 200, `/ready` 200
  (`database: ok`), `/health` HTML → 302 `/health/nutrition`; ассеты `index-K4xstIac.js`/`index-CRUF1Z6Y.css`/lazy
  `index-CqxDPvdj.css`/`index-DCA-gaMa.js` байт-в-байт с локальной сборкой (200 `immutable`); 23 deep links → 200 SPA HTML;
  неавторизованные API → 401; Playwright production `signal-lab`/`signal`/invalid fallback — 0 ошибок (кроме pre-existing
  favicon 404). Подробнее — spec «Релиз» и handoff.
- **Уточнения/отклонения (подтверждены QA):** Notes help — «5–60 секунд. Общий для заметок и задач.» (без сейфа);
  Save на «Данные»/«Доступ» отсутствует (save-model §2/§5); PIN-лейблы production-подписей
  («Установить код»/«Изменить код»/«Заблокировать»/«Удалить код»); курсы форматируются без хвостовых нулей
  (мин. 2/4 знака); AI placeholder `sk-...` (исправлен `1c5bcb9`); clean Save показывает «Нет изменений» (disabled);
  декомпозиция: `settings-model-fields.ts`, `settings-drafts.ts`, `sections/section-helpers.ts`, `sections/index.tsx`.

## Проверки (verification commands)

```bash
# unit/SSR (точечно)
npx pnpm@10.20.0 --filter @nexter/web exec vitest run \
  src/components/ui/select-menu.test.tsx src/components/ui/time-picker.test.tsx \
  src/designs/screens.test.ts src/designs/signal-lab/settings/
# полный web
npx pnpm@10.20.0 --filter @nexter/web test
npx pnpm@10.20.0 --filter @nexter/web typecheck
npx pnpm@10.20.0 --filter @nexter/web build
npx pnpm@10.20.0 --filter @nexter/e2e typecheck
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 design:check
npx pnpm@10.20.0 docs:index && npx pnpm@10.20.0 docs:check && npx pnpm@10.20.0 team:check
# Playwright (после сборки web+api, на одноразовой тестовой БД: NEXTER_TEST_DB=1,
# DATABASE_URL с test в имени, SETUP_TOKEN, AUTH_ENCRYPTION_KEY; msedge/chromium)
npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test \
  tests/settings-v3.spec.ts tests/settings-v3-fallback.spec.ts
npx pnpm@10.20.0 --filter @nexter/e2e exec playwright test \
  tests/signal-settings-workspace.spec.ts tests/themes.spec.ts tests/design-platform.spec.ts \
  tests/token-settings.spec.ts tests/manual-flows.spec.ts tests/phase5.spec.ts \
  tests/finance.spec.ts tests/dashboard-aquarium.spec.ts tests/owner-batch.spec.ts tests/auth.spec.ts
```

## Риски / заметки

- Только Signal Lab: любой новый CSS-селектор в `designs/signal-lab/styles.css` начинается с
  `html[data-design='signal-lab']`; пакет не импортирует `@/lib/api`/`fetch` (данные — через
  `features/settings/settings-v3-data.ts`); Signal-файлы не трогать.
- Все 10 canonical screen id должны маппиться на **одну и ту же** функцию `SignalLabSettingsScreen`, иначе
  черновики потеряются при переходе между разделами.
- `SelectMenu`/`TimePicker` порталятся в `document.body` (не обрезаются `overflow:hidden` аккордеона); внутри
  V3 запрещены нативные `<select>`/`input[type=time]`.
- Финансы/Трейдинг/ИИ сохраняют несколько endpoint'ов: частичная ошибка показывается текстом, успешные части
  и черновики не теряются; повторный Save работает.
- Legacy read-only страницы (`accounts`, `accounting`, `strategies`, `audit`, `system`, `data-quality`,
  `diagnostics`) остаются по старым URL (Signal — старая навигация, Signal Lab — fallback), но не входят в V3;
  новый `/system`-хаб — вне scope (при желании владельца отдельная задача).
- `app/router.tsx` — 719 строк в `FILE_SIZE_BASELINE` (ticket T-040, было 702; счётчик 69 не менялся);
  новые файлы/спеки <600 строк (фактически все <600).
- Production deploy выполнен 2026-12-30: deployment `3ad5c286-9a74-4ef5-83f2-796a958525c5` (`532dcad`) SUCCESS,
  backup/rollback/smoke PASS; задача `done`. Residual: на production не проверялись авторизованный вход 2FA и
  клиентский UI Settings V3 под логином (QA — e2e локально), полный `pg_restore` во временную БД (только round-trip +
  `--list`), полный Playwright 32 спека/54 теста (V3 10/10 + 10 Signal-регрессионных 11/11); pre-existing шум — RPC
  BSC/Ethereum, DexScreener 429, favicon 404, deprecated `railway.json`. Откат — образ `sha256:3fd90892…` /
  `git revert 5c24f32..532dcad` / немедленный fallback Signal (`?nexter-design=signal`).

## История статусов

| Дата       | Статус      | Кто                                                           | Комментарий / ссылка                                                                                                                                                                                                                                                                                                          |
| ---------- | ----------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-30 | ready       | analyst-architect                                             | Создана вместе со spec и планом по утверждённому владельцем V3 «Слои» + Concept B; только Signal Lab; read-only страницы остаются legacy URL; T-039 done                                                                                                                                                                      |
| 2026-12-30 | in_progress | frontend-engineer                                             | Реализация в ветке `feat/T-040-settings-v3` (коммиты `a47fd27`…`1c5bcb9`); scope: UI-kit SelectMenu/TimePicker, V3 package, core-адаптер, routes, e2e; API/DB/contracts/Signal не тронуты                                                                                                                                     |
| 2026-12-30 | in_review   | qa-reviewer (PASS) / docs-curator (docs)                      | QA VERDICT PASS AC1–AC10 (0 Critical / 0 High; 3 Low fixed `7cc3a10`); документация обновлена (`CURRENT`, `AGENTS`, README пакета, journal, spec/plan, handoff); production на тот момент T-039; передано Lead → platform-security deploy (backup/rollback/smoke)                                                             |
| 2026-12-30 | done        | platform-security/Lead (deploy) / docs-curator (release docs) | Production deploy `3ad5c286-9a74-4ef5-83f2-796a958525c5` (`532dcad`) SUCCESS; backup `nexter-2026-12-30T07-40-27-719Z.dump.enc` verified; rollback target `663b7f2f…` (`REMOVED`, откат образом/`git revert`); smoke PASS; AC11 `[x]`; spec `deployed`, plan `done`; handoff DONE (`docs/state/handoffs/2026-12-30-T-040.md`) |
