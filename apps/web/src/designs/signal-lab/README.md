# Signal Lab (`signal-lab`)

Рабочая копия Signal для постепенных правок дизайна. **Signal не меняется** и остаётся
встроенным default/fallback (`html[data-design='signal']`).

- `manifest.json` — `id: signal-lab`, имя «Signal Lab»; отображается в `Настройки → Интерфейс → Дизайн`
  (второй вариант рядом с Signal).
- `index.tsx` — `Shell` и `AuthLayout` — копии Signal-оболочки; применяет Signal-предпочтения
  (accent/density/ticker/motion), т.к. ядро делает это только для `signal`. С T-040 экспортирует
  `screens`: 10 канонических `settings.*` → `SignalLabSettingsScreen` (одна функция компонента, чтобы
  черновики переживали смену раздела) и 5 legacy-редактируемых id (`settings.market/tokens/bots/viber/export`)
  → `SignalLabSettingsLegacyRedirect` (канонический путь + `?group=`).
- `shell.tsx`, `auth-layout.tsx` — копии `designs/signal/*`; здесь и в `styles.css` вносим правки
  нового дизайна. В Signal Lab сайдбар — узкий тёмный icon-rail из прототипа Cobalt Ledger
  (логотип Nexter, иконки разделов и выход); панель выбранного актива не переносилась.
  Экраны без override рендерятся Signal-страницами как fallback.
- `styles.css` — сгенерированная 2026-12-29 копия активных Signal CSS-слоёв, пере-скоупленная под
  `html[data-design='signal-lab']` (старт 1:1 с Signal). Все новые стили — в секции
  `signal-lab local overrides / experiments` внизу файла или в других файлах пакета; селекторы
  обязаны начинаться с `html[data-design='signal-lab']`. Signal-файлы не редактировать.

## Settings V3 (T-040, production `532dcad`/`3ad5c286`)

- `settings/*` — Settings V3 «Слои» + Concept B header: `settings-model.ts` + `settings-model-fields.ts`
  (10 разделов/25 групп, поля, legacy-редиректы), `settings-payloads.ts`, `settings-drafts.ts`
  (нормализация черновиков), `settings-context.tsx` (черновики/аккордеоны/save-action), `settings-ui.tsx`,
  `settings-icons.tsx`, `settings-screen.tsx`, `sections/*` (general, interface, tasks, notes, trading,
  finance, notifications, ai, data, access).
- Стили V3 scoped в конце `styles.css` (секция `T-040 Settings V3`, все селекторы начинаются с
  `html[data-design='signal-lab']`, классы `.sl-v3-*`).
- Данные — через core-адаптер `features/settings/settings-v3-data.ts` и `features/settings/use-settings.ts`
  (пакет не импортирует `@/lib/api`/`fetch`).
- UI-kit примитивы (общие, вне пакета): `components/ui/select-menu.tsx` (`SelectMenu`) и
  `components/ui/time-picker.tsx` (`TimePicker`, 48 слотов 00:00–23:30, порталы, ARIA, клавиатура).
  В V3 нет нативных `<select>`/`input[type=time]`.
- Маршруты: `/settings` → `/settings/interface`; `/settings/{general,interface,tasks,trading,finance,notifications,ai,data,security}`
  и новый `/settings/notes`; в Signal Lab legacy `market/tokens/bots/viber/export` редиректят на канонический
  раздел с `?group=`; read-only `accounts/accounting/strategies/audit/system/data-quality/diagnostics`
  остаются доступными по старым URL (Signal-fallback), но не входят в V3-навигацию; `/system`-хаба нет.
- Signal-версия настроек (`features/settings/*-page.tsx`, `signal-settings-frame.tsx`), `designs/signal/**`,
  `signal*.css` и `public/theme.js` не изменены; Signal-маршруты без редиректов, `/settings/notes` в Signal
  редиректит на `/settings/tasks`.
- Тесты: `apps/e2e/tests/settings-v3.spec.ts` + `settings-v3-fallback.spec.ts` (+ helper) и unit/SSR-тесты
  в `designs/signal-lab/settings/**`, `components/ui/{select-menu,time-picker}.test.tsx`; production smoke
  T-040 подтвердил lazy CSS/JS V3 и 23 deep links (детали — `docs/state/CURRENT.md` §2).

## Откат / сравнение

- Полный откат Settings V3 без удаления пакета: убрать `screens` из `export const design` в `index.tsx`
  (и при желании удалить `settings/` + импорт `./styles.css` V3-секции) — Signal Lab вернётся к
  Signal-страницам настроек; либо переключиться на Signal в `Настройки → Интерфейс → Дизайн` /
  `?nexter-design=signal`.
- Удаление пакета (папки `signal-lab`) возвращает состояние «только Signal».
- Правки только фронтенд: миграций/схемы нет (68 миграций / 87 таблиц); откат production T-040 — Railway
  rollback/redeploy образа `sha256:3fd90892…` (deployment `663b7f2f…`, помечен `REMOVED`) или
  `git revert 5c24f32..532dcad`; немедленный fallback — Signal / `?nexter-design=signal`.

Проверка: `pnpm design:check` (входит в `pnpm lint`).
