---
type: runbook
status: current
owner: platform-security
lastVerified: 2026-12-27
sources:
  - docs/archive/legacy/runbooks/sandbox.md
verifyWith:
  - apps/api/src/modules/sandbox
  - apps/web/src/features/sandbox
  - packages/sandbox-core
  - packages/strategies
---

# Sandbox runbook

`Песочница` — фабрика бумажных стратегий: сохранённый пресет и один исторический прогон стратегии на сохранённых
1h-свечах. Только виртуальные деньги; кошельки, ключи, подпись, биржевые ордера и реальный ledger не затрагиваются.
Старый live-runner и live-контролы удалены ADR 0098.

## Product shape

- `Стратегии` — CRUD/архив пресетов и promotion завершённого совпадающего прогона в создание робота.
- `Прогон` — форма одного стратегического replay, журнал фабрики, отчёт/график/PDF/JSON, favorite/verdict/notes.
- UI: под UI 2.0 (Signal всегда; Studio — при включённом UI 2.0) `/trading/sandbox` рендерит `SandboxV2Page`
  (журнал, 4-шаговый визард, отчёт с вкладками, график действий/решения, библиотека стратегий/пресеты, токены);
  legacy UI (UI 2.0 off) сохраняет `SandboxPage` (`Стратегии` + `Прогон`). API/схема/ledger прежние.
- Маршрутов `Обзор`/`Запуски`/live-журналов/live-отчётов и старых `/sandbox/overview`/`/sandbox/runs` нет — не воссоздавать.
- Worker: advisory lock `nexter:sandbox-replay-worker`, worker thread; сохраняет gzip-снимок свечей и замораживает
  стратегию/версию/параметры/seed; жёсткий лимит 15 минут; ошибка/таймаут → `failed` с безопасным сообщением.

## Tables

- `sandbox_tokens` — вселенная токенов (новые только из default-группы `Избранное` по chain+contract);
- `sandbox_candles` — сохранённые 1h-свечи для исторических прогонов;
- `sandbox_replays` — журнал прогонов, замороженная стратегия и отчёт;
- `strategy_presets` — переиспользуемые пресеты параметров.

Старые live-таблицы удалены миграцией `0060` (ADR 0098); не воссоздавать.

## Enable / disable

- `SANDBOX_ENABLED=true` — включает API/UI/worker; `false` — скрывает/останавливает.
- Реестр стратегий — `packages/strategies` (14 стратегий, Zod-параметры); справочник — `Настройки → Стратегии`.

## Historical replay (`Прогон`)

- `POST /sandbox/replays/preflight` — проверка покрытия окна; неполное окно требует явного `allowPartial`.
- `POST /sandbox/replays` — обязательный `strategyKey`; сервер валидирует параметры и замораживает
  `strategyKey/strategyVersion/strategyParams`.
- `GET /sandbox/replays/:id/chart` — свечи окна оценки + маркеры действий из снимка; read-only.
- `GET /sandbox/replays/:id/decisions` — повторный прогон замороженной стратегии on-demand, кэш в памяти; read-only.
- `PATCH` — только name/favorite/verdict/notes. Архив — soft `archived_at`; отмена — только queued прогоны.

## Presets and promotion

- Пресет — снимок strategy/version/params; статусы `draft`, `testing`, `promising`, `promoted`, `archived`.
- Promotion требует завершённого owner-прогона со ссылкой `presetId` или совпадающими strategy/version/params;
  источник фиксируется. Promotion не запускает робота — только префиллит форму создания.

## Verify after deploy

1. `Trading → Песочница → Стратегии` (legacy `SandboxPage`) или библиотека в `SandboxV2Page` (UI 2.0): создать пресет → `Черновик`.
2. `Прогон → Новый прогон` (или визард Sandbox V2): 1–3 токена с полным покрытием 1h, период 30/90/180 дней, стратегия из пресета.
3. После `completed`: проверить метрики, `reportHash`, PDF/JSON, график действий, журнал решений.
4. Сохранить favorite/verdict/notes; архив → запись остаётся читаемой.
5. Promotion завершённого пресета → форма робота префиллится стратегией и параметрами.
6. Убедиться, что старые live-маршруты отсутствуют; legacy-ветка UI 2.0 off (`Стратегии` + `Прогон`) не сломана.

## Rollback / safety

- Отключить `SANDBOX_ENABLED=false`; worker остановится. Схема `0060` destructive уже применена (ADR 0098);
  возврат старого live-кода невозможен. Данные фабрики (`Q_#1`, пресеты) сохранять; отчётные хеши не менять.
- Не менять правила решений/риска фабрики и хеши отчётов в UX/документации.
