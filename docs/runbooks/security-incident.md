---
type: runbook
status: current
owner: platform-security
lastVerified: 2026-12-26
sources:
  - docs/archive/legacy/runbooks/security-incident.md
verifyWith:
  - apps/api/src/modules/auth
  - apps/api/src/modules/audit
  - docs/reference/SECURITY.md
---

# Security incident runbook

## Scope

Компрометация owner-аккаунта/сессии, утечка секретов (env, R2, DeepSeek, Viber), подозрительные мутации ledger,
изменение данных вне приложения, утечка зависимостей/секретов из CI.

## Detect

- Sentry/5xx всплеск; серия `auth.login_failed`, `auth.rate_limited`, `auth.password_reset_failed`,
  `auth.recovery_verify_failed` в `audit_log`.
- Неожиданные `accounting.transaction_created`, `import.notion_committed`, `settings.updated`, экспорт-события.
- Сообщение владельца о неизвестной сессии/изменённых данных; алерт secret-scan или dependency audit в CI.
- Быстрый запрос сессий: `select id, ip, user_agent, created_at, last_seen_at, revoked_at from sessions order by created_at desc;`

## Contain

1. При подозрении на компрометацию аккаунта — отозвать все сессии (`UPDATE sessions SET revoked_at = now() WHERE revoked_at IS NULL`)
   или сменить пароль (ротирует текущую сессию и отзывает остальные).
2. Сгенерировать новые recovery-коды, сохранить офлайн.
3. При компрометации TOTP — отключить/пере enrol только контролируемой процедурой (`docs/runbooks/auth-recovery.md`),
   фиксируя каждый шаг в `audit_log`.
4. При утечке `AUTH_ENCRYPTION_KEY` — считать TOTP-секреты скомпрометированными: ротировать ключ, перешифровать
   `users.totp_secret_encrypted`, принудительно пере enrol TOTP. Сначала протестировать на восстановленной копии.
5. Утечка `SETUP_TOKEN` — ротировать Railway Variable (setup уже закрыт 409, но ротация обязательна).
6. Утечка кредов БД/бэкапов/R2 — ротировать Railway/R2-токены, отозвать старые, снять свежий проверенный бэкап.
7. При изменении ledger вне приложения — заморозить запись (maintenance), сохранить БД и audit-log до любых исправлений.
   Коррекции — только новые транзакции с аудитом и одобрением владельца.

## Recover

- При сомнении в целостности данных — restore из проверенного бэкапа/PITR (`docs/runbooks/restore.md`).
- При проблеме приложения — задеплоить последний известный хороший образ.
- Проверить `/health`, `/ready`, вход/2FA, значения дашборда, наличие записей аудита; разрешить запись.

## Postmortem

Зафиксировать: время обнаружения/локализации/восстановления, data-loss window, root cause, затронутые данные,
follow-up действия. Обновить `docs/reference/SECURITY.md` и этот runbook при изменении угроз. Запись — в `docs/journal/YYYY-MM.md`.

## Key rotation notes

- `AUTH_ENCRYPTION_KEY`: шифрует TOTP-секреты; ротация — decrypt-old/encrypt-new в транзакции, сначала на копии.
- `SETUP_TOKEN`: нужен только до инициализации; при утечке ротировать.
- Session/CSRF-токены: отзыв сессий; серверного общего секрета нет.
- R2: отдельный write-only токен для бэкапов и отдельный read для restore.
- Sentry DSN: ротировать при злоупотреблении (не авторизационный секрет).

## Guardrails

- Сервер никогда не хранит приватные ключи/seed-фразы и не запрашивает их.
- Не вставлять секреты, cookies, TOTP/recovery-коды и полные экспорты в промпты, скриншоты, issue, логи.
- Не удалять audit-записи; исправления — новой аудированной записью.
