---
type: runbook
status: current
owner: platform-security
lastVerified: 2026-12-26
sources:
  - docs/archive/legacy/runbooks/auth-recovery.md
verifyWith:
  - apps/api/src/modules/auth
  - packages/db/src/schema/index.ts
---

# Auth break-glass recovery

Использовать только когда владелец не может войти, а recovery-коды недоступны. Процедура офлайн,
выполняется владельцем/оператором; агенты и CI не запускают её против production.

## Preconditions

1. Подтвердить запрос владельца вне канала (out-of-band).
2. Остановить API или перевести в maintenance, чтобы попытки входа не гонялись с изменением.
3. Сделать бэкап БД (`pg_dump "$DATABASE_URL" --format=custom --file nexter-before-auth-recovery-<ts>.dump`).
4. Подключиться к production-БД owner-ролью; зафиксировать инцидент и причину break-glass.

## Option A — потерян TOTP, пароль известен

Отключает TOTP и отзывает все сессии; владелец входит по паролю и заново настраивает TOTP.

```sql
BEGIN;
UPDATE users
SET totp_enabled = false, totp_secret_encrypted = NULL, updated_at = now()
WHERE email = '<owner-email>'
RETURNING id, email;
UPDATE sessions SET revoked_at = now()
WHERE user_id = (SELECT id FROM users WHERE email = '<owner-email>') AND revoked_at IS NULL;
DELETE FROM rate_limits;
INSERT INTO audit_log (user_id, action, entity_type, entity_id, after)
SELECT id, 'auth.break_glass_totp_disabled', 'user', id::text,
       jsonb_build_object('reason', 'owner lost TOTP device')
FROM users WHERE email = '<owner-email>';
COMMIT;
```

После входа — заново включить TOTP и сохранить новые recovery-коды.

## Option B — потеряны пароль и recovery-коды

Сгенерировать новый Argon2id-хэш локально и обновить владельца (пароль не вводить в историю shell — читать через `read -s`).
Скрипт ниже повторяет шаги: `UPDATE users.password_hash` (Argon2id, memoryCost 65536, timeCost 3, parallelism 1),
отзыв всех сессий, очистка `rate_limits`, запись `auth.break_glass_password_reset` в `audit_log` в одной транзакции.
Полный оригинал скрипта — `docs/archive/legacy/runbooks/auth-recovery.md` (использовать с осторожностью).

После входа — включить TOTP, сгенерировать новые recovery-коды и сохранить их офлайн.

## Post-recovery checks

1. Запустить API, `/ready` 200.
2. Войти владельцем, завершить TOTP; проверить список сессий и отозвать неожиданные.
3. Убедиться в наличии break-glass записи в `audit_log`.
4. `SETUP_TOKEN`/`AUTH_ENCRYPTION_KEY` ротировать только при подозрении на компрометацию:
   ротация `AUTH_ENCRYPTION_KEY` делает существующие TOTP-секреты нечитаемыми — сначала отключить TOTP/пере enrol.
5. Зафиксировать инцидент и длительность восстановления в `docs/journal/YYYY-MM.md`.

## Quick lock PIN

Quick-lock PIN хранится только в браузере (не в Postgres). Если забыт — на экране блокировки использовать
«Забыли код? Сбросить и выйти» (или очистить `nexter-lock-pin-v1`), затем войти по паролю + TOTP.
Серверная сессия PIN не заменялась, отзыв не требуется. Не добавлять серверный PIN-recovery без ADR и security review.
