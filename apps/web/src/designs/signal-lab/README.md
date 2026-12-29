# Signal Lab (`signal-lab`)

Рабочая копия Signal для постепенных правок дизайна. **Signal не меняется** и остаётся
встроенным default/fallback (`html[data-design='signal']`).

- `manifest.json` — `id: signal-lab`, имя «Signal Lab»; отображается в `Настройки → Интерфейс → Дизайн`
  (второй вариант рядом с Signal).
- `index.tsx` — `Shell` и `AuthLayout` — копии Signal-оболочки; применяет Signal-предпочтения
  (accent/density/ticker/motion), т.к. ядро делает это только для `signal`.
- `shell.tsx`, `auth-layout.tsx` — копии `designs/signal/*`; здесь и в `styles.css` вносим правки
  нового дизайна. В Signal Lab сайдбар — узкий тёмный icon-rail из прототипа Cobalt Ledger
  (логотип Nexter, иконки разделов и выход); панель выбранного актива не переносилась.
  Экраны без override рендерятся Signal-страницами как fallback.
- `styles.css` — сгенерированная 2026-12-29 копия активных Signal CSS-слоёв, пере-скоупленная под
  `html[data-design='signal-lab']` (старт 1:1 с Signal). Все новые стили — в секции
  `signal-lab local overrides / experiments` внизу файла или в других файлах пакета; селекторы
  обязаны начинаться с `html[data-design='signal-lab']`. Signal-файлы не редактировать.

Откат/сравнение: переключение на Signal в `Настройки → Интерфейс → Дизайн` или `?nexter-design=signal`.
Удаление пакета (папки `signal-lab`) возвращает состояние «только Signal».

Проверка: `pnpm design:check` (входит в `pnpm lint`).
