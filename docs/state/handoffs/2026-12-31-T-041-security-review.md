# T-041 Files V2 — security review (backend)

[T-041][SECURITY_REVIEW] от platform-security → team-lead
SCOPE: backend-коммиты `b71545b..22c6e27` в ветке `feat/T-041-files-workspace`
(`packages/contracts/src/files/*`, `apps/api/src/modules/files/*`, `apps/api/src/shared/{config/env.ts,errors/all-exceptions.filter.ts}`,
`apps/api/test/files-v2*.e2e.spec.ts`, `packages/db/src/schema/files.ts`, `packages/db/drizzle/0068_files_v2.sql`,
`.env.example`); frontend не проверялся и не менялся.
VERDICT: **PASS_WITH_CONDITIONS** (PASS с условиями; security-блокеров и High/Medium-дефектов нет,
перед деплоем/следующим коммитом закрыть Low-пункты 1–3).

## FINDINGS

- **[Low] Cache-Control в реальном bootstrap отличается от AC8/e2e.** `apps/api/src/main.ts:61-69` + `apps/api/src/shared/http/cache-control.ts:11-12` (и `NoStoreInterceptor`) перезаписывают `Cache-Control: private, no-store` из `apps/api/src/modules/files/files-inline.ts:89` на `no-store`. Live-проверка на собранном API: inline/attachment отдают `cache-control: no-store`. E2E (`apps/api/test/helpers/files-v2.ts:40-47`) не регистрирует helmet/onSend-hooks и проверяет `private, no-store` (`apps/api/test/files-v2-storage.e2e.spec.ts:154`), т.е. тест не соответствует прод-поведению; там же `content-security-policy` у attachment в проде присутствует от helmet (тест ждёт `undefined`, строка 182). Security-эффект не отрицательный (`no-store` строже), но AC8 буквально не выполнен. Рекомендация: в `onSend` не перезаписывать уже установленный `Cache-Control` (или привести AC/тест к `no-store`) и добавить проверку заголовков через реальный bootstrap.
- **[Low] Drizzle-схема/снимок не отражают `NULLS NOT DISTINCT`.** `packages/db/src/schema/files.ts:33-37` и `packages/db/drizzle/meta/0068_snapshot.json` не содержат `nullsNotDistinct` для `file_folders_unique_name` (в drizzle-orm 0.45.4 `uniqueIndex()` это не выражает; `nullsNotDistinct()` есть только у `unique()`), а миграция `packages/db/drizzle/0068_files_v2.sql:19` вручную дописана с `NULLS NOT DISTINCT`. В применённой БД индекс корректен (проверено `pg_indexes`). Риск: будущий `pnpm db:generate`/пересоздание индекса может потерять `NULLS NOT DISTINCT`. Рекомендация: комментарий в схеме + миграционный тест, проверяющий `pg_get_indexdef`/`indnullsnotdistinct` (сейчас `sandbox.migration.spec.ts:152-156` проверяет только длину/тег журнала).
- **[Low] `uniqueFileName` может вернуть имя длиннее 255.** `apps/api/src/modules/files/files-naming.ts:75-79`: при 255-символьном имени с очень длинным расширением `maxStem = Math.max(1, ...)` даёт кандидат ` (2)` длиннее 255 (например, 259+). Пути/заголовки не ломает, но нарушает инвариант имени ≤255. Рекомендация: обрезать stem/расширение с учётом суффикса или отклонять.
- **[Low] `restore` не проверяет дубль активного имени** в целевой папке (`apps/api/src/modules/files/files.service.ts:359-399`), тогда как upload авто-суффиксит, а rename/move возвращают 409 (`FILE_NAME_TAKEN`). Возможны два активных файла с одинаковым именем после restore. Функциональная несогласованность, не утечка.
- **[Low] `FILES_QUOTA_BYTES=` (пустая строка) валит старт** (`apps/api/src/shared/config/env.ts:134-139`: `z.coerce.number()` → 0 → min 1 MiB), в отличие от других опциональных env с `emptyToUndefined`. Ops-замечание: не задавать пустым; можно добавить `preprocess(emptyToUndefined, ...)`.
- **[Info] Пробелы тестов:** нет явного негативного multi-user owner-scope e2e (в БД действует `users_singleton_unique`, второй пользователь невозможен; owner-scope подтверждён код-ревью + 404 на случайные UUID); нет e2e на отсутствие CSRF/401 (проверено live: 401 на content без cookie, 403 `CSRF_MISSING` на PATCH без `x-csrf-token`); заголовки проверяются без helmet/hooks (см. пункт 1).

## RESIDUAL RISKS / NOT CHECKED

- MIME-гейт проверяет сохранённый MIME + расширение (по spec), **без magic bytes**; защита от подмены — канонический `Content-Type`, `nosniff`, `CSP sandbox`, `CORP: same-origin`, owner-only. Браузером проверен валидный PDF; отдельно не проверялся polyglot (HTML-байты под `application/pdf` + `.pdf`) — ожидаемо PDF-viewer/ошибка, скрипты заблокированы CSP; PDF может содержать активное содержимое внутри просмотрщика (ответственность браузера/PDF-движка, single-owner).
- `GET .../content` (inline/attachment) не фильтрует `deleted_at`: файл из корзины доступен владельцу по прямому URL; не утечка, но поведение стоит зафиксировать.
- Rate limit 60 мутаций/мин общий (массовые операции >60 — `RATE_LIMITED`); полный буфер base64/file в памяти (лимит 10 MiB на файл, 15 MiB JSON body) — принятые ограничения MVP.
- `0068` additive, но `CREATE INDEX` (не CONCURRENTLY) и валидация `ADD CONSTRAINT ... FOREIGN KEY` на `files` берут кратковременные блокировки/скан таблицы; планировать окно низкой нагрузки + бэкап.
- Не запускались: полный `pnpm lint`, полный `test` всех пакетов, Playwright-спеки frontend, отдельный прогон миграции на БД со старыми строками (fresh-DB миграция + статический анализ additive-DDL).

## CHECKS (выполнено)

- `packages/contracts` unit: **13 файлов / 88 тестов PASS**.
- `apps/api` unit по модулю files: **6 файлов / 65 тестов PASS**.
- API e2e на `nexter_test_t041_sec` (`FILES_QUOTA_BYTES=1048576`): `files.e2e`, `files-v2.e2e`, `files-v2-storage.e2e`, `sandbox.migration.spec`: **4 файла / 29 тестов PASS** (включая квоту 413, конкурентную загрузку под advisory lock, 10 MiB+1, inline/415, audit strict, trash/restore/purge/empty, цикл/глубина/дубли папок).
- Миграция `0068_files_v2.sql` применена на чистой БД (`node packages/db/dist/migrate.js`): таблица/колонки/FK `ON DELETE SET NULL`/CHECK, индексы, `file_folders_unique_name ... NULLS NOT DISTINCT`, гранты `nexter_app` (SELECT/INSERT/UPDATE/DELETE на `file_folders`; на `files` — существующие) — подтверждено SQL-запросами.
- Live-проверка собранного `apps/api/dist/main.js` (helmet + глобальные hooks, test DB, quota 1 MiB):
  - inline PDF: `Content-Type: application/pdf`, `Content-Disposition: inline; filename="..."; filename*=UTF-8''...`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Cross-Origin-Resource-Policy: same-origin`, `Cache-Control: no-store` (см. Low-1);
  - HTML/SVG/mismatch MIME+ext → **415** `FILE_INLINE_FORBIDDEN`; attachment → `application/octet-stream` + attachment;
  - без cookie → **401**; PATCH без CSRF → **403**;
  - Edge 159 (Playwright, headless и headed): inline PDF с CSP sandbox **реально рендерится** (страница «Nexter inline PDF security test», тулбар, 1 стр.); `sandbox allow-scripts` не требуется, XSS-гейт не ослаблялся;
  - body limit: 5 MiB upload → 201; 11 MiB → 400 `FILE_TOO_LARGE`; JSON >15 MiB → 413 `FILE_TOO_LARGE`.
- `FILES_QUOTA_BYTES` вне диапазона (1024, 99999999999) отклоняется env-схемой; 1 MiB принимается; default 512 MiB; `.env.example` содержит `FILES_QUOTA_BYTES=536870912`.
- `typecheck` contracts + api PASS; `prettier --check` изменённых backend-файлов PASS; Zod-issues не содержат `input` (нет утечки `dataUrl` в 400-ответах); pino-логи содержат только method/url/status; audit метаданные без `data_url` (проверено e2e).
- Временная БД `nexter_test_t041_sec` и временные файлы удалены; код не изменялся.

## DEPLOY REQUIREMENTS

1. Свежий шифрованный бэкап (`pnpm backup` / `packages/db/scripts/backup.mjs`) + restore-check (`pg_restore --list`), до миграции.
2. Миграция `0068_files_v2.sql` под owner/`MIGRATION_DATABASE_URL` (`node packages/db/dist/migrate.js`) **до** деплоя образа; роль `nexter_app` должна существовать (grant-блок); проверить `NULLS NOT DISTINCT` и гранты; окно низкой нагрузки из-за блокировок индексов/FK.
3. Env: `FILES_QUOTA_BYTES` (целое 1 MiB–10 GiB, default 512 MiB; не пустое), `.env.example` обновлён.
4. Smoke: `/ready`, 401 на `/api/v1/files` без cookie, Signal `/files` (старый UI), Signal Lab `/files`, `GET /api/v1/files/stats`, inline PDF (заголовки/открытие в новой вкладке Edge/Chromium), upload/download, 415 на html/svg.
5. Rollback: предыдущий образ; схема остаётся «спящей», destructive drop не делать. Оговорка: старый код не фильтрует `deleted_at` (файлы из корзины видны как активные) и его `DELETE` — жёсткий; UI откатывается `?nexter-design=signal` (backend-функции при этом остаются новыми). При необходимости откат БД — из свежего бэкапа.
6. Условия перед/сразу после деплоя: закрыть Low-1 (Cache-Control/тест через реальный bootstrap) и Low-2 (комментарий/миграционный тест на `NULLS NOT DISTINCT`), желательно Low-3/4.

---

**Post-review update (2026-12-31):** Low 1–5 закрыты коммитом `c356be0` (сохранение явного `Cache-Control` в
api-response-hooks + `files-v2-prod-headers.e2e.spec.ts`; комментарий/DB-тест `NULLS NOT DISTINCT`; `fitName` ≤255;
авто-суффикс при restore; пустой `FILES_QUOTA_BYTES` → default); QA независимо подтвердил PASS
(`docs/state/handoffs/2026-12-31-T-041-review.md`). **Release update (2026-12-31):** T-041 задеплоена
(deployment `feb5231c-36f8-437f-a55c-d0e1b36647b3`, commit `8ad2230`, миграция `0068` — 69/88, backup/restore-check/
smoke PASS) и переведена в `done`; production-факты — `docs/state/CURRENT.md` §2.
