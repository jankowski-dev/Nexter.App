# @nexter/db

Drizzle ORM схема, миграции и скрипты БД для Nexter (PostgreSQL 17).

- `src/schema/index.ts` — re-export 16 доменных файлов `src/schema/{auth,accounting,market,watchlist,swap,finance,tasks,health,notes,files,vault,bots,sandbox,settings,audit,notifications}.ts` (87 таблиц; `drizzle.config.ts` смотрит на `index.ts`; при добавлении таблиц/колонок помни про гранты `nexter_app` и additive-миграции).
- `drizzle/` — SQL-миграции (68 файлов; последняя `0067_health_section`: 5 health-таблиц + 5 колонок `habits`; до неё `0066_owner_ui_finance`: `trade_groups.hidden_at`, `finance_accounts.include_in_capital`) и метаданные; генерация — `npx pnpm@10.20.0 db:generate`, применение — `db:migrate` (`packages/db/dist/migrate.js` как pre-deploy под owner-ролью `MIGRATION_DATABASE_URL`).
- Health-гранты: `health_profiles`/`health_meal_plan_entries`/`health_workout_days` — SELECT/INSERT/UPDATE без DELETE; `health_habit_logs` — SELECT/INSERT/DELETE без UPDATE; `health_measurements` — CRUD; `habits` — без DELETE (soft-archive). Дублирующие Health-индексы оставлены намеренно (кандидат на отдельную cleanup-миграцию).
- `scripts/backup.mjs`, `scripts/restore-drill.mjs`, `scripts/provision-app-role.mjs` — шифрованный дамп (AES-256-GCM), учебное восстановление, выдача грантов роли приложения.
- Правила: деньги — `numeric`; ledger append-only; `audit_log` защищён триггером; изменения схемы/данных требуют ADR, бэкапа и плана rollback; destructive-миграции — только с явным одобрением владельца.
- Роли: API работает под `nexter_app` (SELECT/INSERT/UPDATE + ограниченный DELETE); миграции — под owner. Retention есть только у `bot_*`; крупные таблицы (`audit_log`, `market_history`, `external_api_calls`) растут.
- Подробности: `docs/reference/DATA_MODEL.md`, `docs/reference/OPERATIONS.md`, `docs/runbooks/restore.md`.
