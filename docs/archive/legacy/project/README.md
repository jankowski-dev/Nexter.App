> **ARCHIVED ORIGINAL (2026-12-26): HISTORICAL SOURCE.** Оригинал прежней документации; заменён новым документом по новой методике. Актуальная версия — в docs/reference/, docs/runbooks/ или docs/adr/; актуальное состояние — `docs/state/CURRENT.md`.

# docs/project — указатель справочников

> Быстрый вход — `docs/START_HERE.md`; актуальное состояние — `docs/state/CURRENT.md`.
> Этот каталог — справочники по архитектуре и эксплуатации; при расхождении верь `state/CURRENT.md` и коду.

| Документ                                   | О чём                                                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| [`architecture.md`](architecture.md)       | Слои API, auth, ledger/FIFO, рыночные данные, свопы, импорт, финансы, задачи/заметки, vault, боты, песочница |
| [`data-model.md`](data-model.md)           | Таблицы и связи (актуальную схему смотри также в `packages/db/src/schema/index.ts`)                          |
| [`api.md`](api.md)                         | Справочник эндпоинтов `/api/v1` (контракты — в `packages/contracts`)                                         |
| [`security.md`](security.md)               | Модель угроз, ключевые меры, security-гейты свопов, ограничения                                              |
| [`operations.md`](operations.md)           | Окружения, env, миграции, бэкапы, мониторинг, флаги, rollback, известные ограничения                         |
| [`trading-bots.md`](trading-bots.md)       | Бумажные роботы: стратегии, runner, статистика                                                               |
| [`troubleshooting.md`](troubleshooting.md) | Типовые проблемы и диагностика                                                                               |

См. также: `docs/runbooks/*` (эксплуатация), `docs/adr/` (решения), `docs/work/{specs,plans}/` (активная работа),
`docs/archive/` (вся история, включая прежний `agent-guide`), `docs/INDEX.md` (полный каталог).
