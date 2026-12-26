---
type: reference
status: current
owner: docs-curator
lastVerified: 2026-12-26
verifyWith:
  - apps/api/src/modules
  - apps/web/src/features
  - packages/contracts/src
---

# Reference — действующие справочники Nexter

Новые переработанные справочники (вместо прежнего `docs/reference/`). Каждый файл — единый источник
по своей теме, с метаданными и ссылками на код для проверки. Прежние версии — `docs/archive/legacy/project/`.

| Документ                                   | О чём                                                                            | Владелец          | Проверять по                                                      |
| ------------------------------------------ | -------------------------------------------------------------------------------- | ----------------- | ----------------------------------------------------------------- |
| [`ARCHITECTURE.md`](ARCHITECTURE.md)       | Топология, слои API, ledger/FIFO, свопы, котировки, боты, песочница, фон и аудит | analyst-architect | `apps/api/src`, `packages/{contracts,db,strategies,sandbox-core}` |
| [`DATA_MODEL.md`](DATA_MODEL.md)           | Группы таблиц, связи, инварианты, спящие объекты                                 | backend-engineer  | `packages/db/src/schema/`, `drizzle/`                             |
| [`API.md`](API.md)                         | Правила API и карта эндпоинтов по модулям                                        | backend-engineer  | контроллеры `apps/api/src/modules`, `packages/contracts`          |
| [`SECURITY.md`](SECURITY.md)               | Модель угроз, меры, swap-гейты, vault/файлы, SSRF, ограничения                   | platform-security | `apps/api/src/shared/security`, `modules/{auth,swap,vault,files}` |
| [`OPERATIONS.md`](OPERATIONS.md)           | Окружения, env, миграции, бэкапы, мониторинг, флаги, rollback, residual-риски    | platform-security | `.env.example`, `.github/workflows`, `packages/db/scripts`        |
| [`TRADING_BOTS.md`](TRADING_BOTS.md)       | Бумажные роботы: стратегии, runner, paper-execution, API/UI, ограничения         | backend-engineer  | `apps/api/src/modules/trading-bots`, `packages/strategies`        |
| [`TROUBLESHOOTING.md`](TROUBLESHOOTING.md) | Диагностика типовых проблем (API, auth, свопы, котировки, импорт, боты, тесты)   | platform-security | логи/эндпоинты/`docs/runbooks`                                    |

## Как обновлять

1. Изменение поведения/архитектуры → правь соответствующий файл в этом каталоге (или добавляй новый
   с тем же frontmatter), обнови `docs/state/CURRENT.md` при изменении текущего среза и сделай запись в `docs/journal/YYYY-MM.md`.
2. Крупное решение (схема, контракты, безопасность, границы) → сначала ADR в `docs/adr/` и ревью, затем код и справочник.
3. Старая версия не удаляется без следа: заменённый документ переносится в `docs/archive/` с баннером.
4. Перед завершением задачи: `pnpm docs:check` (ссылки/индексы/бюджет) и `pnpm team:check`.

Правила ведения документации целиком — [`../DOCS_SYSTEM.md`](../DOCS_SYSTEM.md). Процедуры — [`../runbooks/`](../runbooks/).
Текущее состояние — [`../state/CURRENT.md`](../state/CURRENT.md). История — `docs/journal/`.
