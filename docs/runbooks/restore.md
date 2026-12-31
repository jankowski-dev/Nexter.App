---
type: runbook
status: current
owner: platform-security
lastVerified: 2026-12-31
sources:
  - docs/archive/legacy/runbooks/restore.md
verifyWith:
  - packages/db/scripts/backup.mjs
  - packages/db/scripts/restore-drill.mjs
  - .github/workflows/ci.yml
---

# Backup & Restore runbook

## Targets

- RPO 1 час, RTO 4 часа. Учения — ежеквартально и перед любой destructive-миграцией.

## Backup layers

1. **Railway PostgreSQL PITR** — основной путь восстановления последних часов/дней (проверить, что включён).
2. **Ежедневный шифрованный логический дамп** — `pg_dump` custom format, AES-256-GCM (`NEXTER1 | IV(12) | tag(16) | ciphertext`),
   скрипт `packages/db/scripts/backup.mjs`; загрузка в Cloudflare R2 (30 daily / 12 monthly, lifecycle).
3. **Месячные копии** — тот же формат, retention 12 месяцев.

`BACKUP_ENCRYPTION_KEY` — 32 байта base64 или 64 hex, вне репозитория (менеджер паролей + Railway secret).
Потеря ключа = невосстановимые дампы. Пароль БД в URL не логируется (скрипт передаёт через `PGPASSWORD`,
использует локальный `pg_dump` или `postgres:17-alpine` Docker; временный plaintext в `0700` каталоге).

## Create encrypted backup

```bash
DATABASE_URL="$DATABASE_URL" \
BACKUP_ENCRYPTION_KEY="$BACKUP_ENCRYPTION_KEY" \
BACKUP_OUTPUT_DIR=./backups \
node packages/db/scripts/backup.mjs
```

Записать plaintext и encrypted SHA-256. Ежедневный cron (Railway cron service) + `rclone copy ./backups/*.dump.enc r2:nexter-backups/daily/`
(write-only R2 токен; креды только в Railway secrets).

## Restore from dump

1. Объявить инцидент и заморозить запись (maintenance/стоп API; при подозрении на компрометацию — отозвать сессии).
2. Выбрать точку восстановления (PITR timestamp или объект дампа).
3. Создать **новую** БД/инстанс; не перезаписывать production до проверки.
4. Скачать `.dump.enc`, расшифровать: `BACKUP_ENCRYPTION_KEY=... node packages/db/scripts/backup.mjs --decrypt <file>.dump.enc nexter.dump`.
5. Восстановить: `pg_restore --no-owner --no-privileges --exit-on-error --dbname "$RESTORED_DATABASE_URL" nexter.dump`.
   Если дамп старее текущей схемы — `node packages/db/dist/migrate.js` после restore.
6. Выполнить verification queries (ниже); не переключать приложение до PASS.
7. Переключить API на восстановленную БД, задеплоить совпадающий образ; проверить `/health`, `/ready`, вход/2FA.
8. Разрешить запись, сверить итоги с владельцем; записать timeline, data-loss window, причину, follow-up.

### PITR path

Если дампа нет — откатить Railway Postgres к timestamp через панель, затем применить недостающие миграции.
PITR-инстанс считать новым, пока не пройдены проверки.

## Verification queries

Сравнить counts/sums source и restored; orphan-запросы должны вернуть 0.

```sql
select count(*) from users; select count(*) from sessions; select count(*) from accounts;
select count(*) from assets; select count(*) from transactions; select count(*) from postings;
select count(*) from lots; select count(*) from lot_consumptions; select count(*) from trade_groups;
select count(*) from audit_log; select count(*) from settings; select count(*) from imports;
select count(*) from import_rows; select count(*) from watchlist;
select count(*) from files; select count(*) from file_folders;

select coalesce(sum(realized_pnl_usd),0)::text from lot_consumptions;
select coalesce(sum(remaining_amount),0)::text from lots;
select coalesce(sum(fees_usd),0)::text from transactions;

select count(*) from postings p left join transactions t on t.id=p.transaction_id where t.id is null;
select count(*) from lots l left join transactions t on t.id=l.acquisition_transaction_id where t.id is null;
select count(*) from lot_consumptions c
  left join lots l on l.id=c.lot_id
  left join transactions t on t.id=c.disposal_transaction_id
  where l.id is null or t.id is null;
```

Для production также сверить контрольные суммы с владельцем (они меняются с активностью; historical baseline — в архиве).

## Automated drill

```bash
RESTORE_DRILL_SOURCE_URL="$DATABASE_URL" pnpm restore:drill
```

`restore-drill.mjs` создаёт временную БД, восстанавливает через `pg_dump`/`pg_restore` (native или Docker),
сверяет counts/checksums/sums/orphans и повторно применяет миграции. CI запускает drill после тестов и
проверяет encrypted backup round-trip.

## Rules

- Никогда не восстанавливать поверх production без проверенного бэкапа; старую БД не удалять до PASS.
- С T-041 (production `8ad2230`, миграция `0068_files_v2`, 69 миграций/88 таблиц) дамп включает `file_folders` и колонки
  `files.folder_id/favorite/deleted_at`; при полной квоте `FILES_QUOTA_BYTES` (default 512 МиБ) объём дампа растёт
  ~+680 МиБ (base64) — учитывать при проверке размера/восстановления; после restore старого дампа — применить недостающие
  миграции (`node packages/db/dist/migrate.js`).
- Последний pre-deploy restore-check (2026-12-31, перед T-042): `Backups/prod/dumps/nexter-2026-12-31T04-15-08-956Z.dump.enc`
  (encrypted 38 918 327 Б SHA-256 `9e1dfd447c7fe9e9e8394c55e7b4a6119fecd9f6ced0b76fae9d555e14c91bee`; plaintext
  38 918 292 Б SHA-256 `f3e88cbbaf7a6e8955686bc652006928f734a0ac15ed2f2d0f67e1d69b9615f2`; `pg_restore --list`
  684 строки / TOC 669 / TABLE DATA 100 / SCHEMA 2) — decrypt round-trip OK; реальный restore в disposable БД PASS
  (11.7 c; 88 таблиц/69 миграций, users=1, files=3, transactions=987, audit_log=14374, file_folders=0, orphans=0;
  объекты `0068` на месте); идемпотентный migrate на restored copy → 69; plaintext/temp/БД удалены; orphan-туннель
  убит, порт 55439 свободен. Предыдущий restore-check (перед T-041): `nexter-2026-12-31T00-41-05-774Z.dump.enc`
  (674 строки / TOC 663 / TABLE DATA 99; restore PASS 13.9 c: 87 таблиц/68 миграций, users=1, files=3, transactions=987,
  audit_log=14364, orphans=0; dry-run `0068` → 69/88, колонки и `NULLS NOT DISTINCT` индекс, files=3).
- Не хранить plaintext-дампы дольше drill; секреты/ключи — только в защищённых хранилищах.
- Записывать каждое учение и восстановление (дата, SHA-256, длительность, drift, data-loss window).
- После любого destructive-изменения — внеочередной restore drill.
