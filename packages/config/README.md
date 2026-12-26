# @nexter/config

Общий загрузчик корневого `.env` для API, миграций и скриптов (независимо от cwd пакета).

- Нормализует пустые плейсхолдеры (`DATABASE_URL=`, `SETUP_TOKEN=`, `APP_URL=`) как незаданные; в production/staging требует обязательные переменные, локально даёт dev-дефолты.
- Используется сборкой `pnpm build:packages` перед typecheck/test; не содержит секретов.
- Переменные и их значения — в `.env.example`, `docs/reference/OPERATIONS.md`.
