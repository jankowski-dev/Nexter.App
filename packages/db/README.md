# @nexter/db

Drizzle ORM схема, миграции и скрипты БД для Nexter (PostgreSQL 17).

- `src/schema/index.ts` — re-export доменных файлов `src/schema/{auth,accounting,market,watchlist,swap,finance,tasks,notes,files,vault,bots,sandbox,settings,audit,notifications}.ts` (82 таблицы; `drizzle.config.ts` смотрит на `index.ts`; при добавлении таблиц/колонок помни про гранты `nexter_app` и additive-миграции).
- `drizzle/` — SQL-миграции (последняя `0065_files.sql`) и метаданные; генерация — `npx pnpm@10.20.0 db:generate`, применение — `db:migrate` (`packages/db/dist/migrate.js` как pre-deploy под owner-ролью `MIGRATION_DATABASE_URL`).
- `scripts/backup.mjs`, `scripts/restore-drill.mjs`, `scripts/provision-app-role.mjs` — шифрованный дамп (AES-256-GCM), учебное восстановление, выдача грантов роли приложения.
- Правила: деньги — `numeric`; ledger append-only; `audit_log` защищён триггером; изменения схемы/данных требуют ADR, бэкапа и плана rollback; destructive-миграции — только с явным одобрением владельца.
- Роли: API работает под `nexter_app` (SELECT/INSERT/UPDATE + ограниченный DELETE); миграции — под owner. Retention есть только у `bot_*`; крупные таблицы (`audit_log`, `market_history`, `external_api_calls`) растут.
- Подробности: `docs/reference/DATA_MODEL.md`, `docs/reference/OPERATIONS.md`, `docs/runbooks/restore.md`.
