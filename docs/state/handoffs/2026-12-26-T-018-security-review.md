# Security review — T-018 `auth.service.ts` → подмодули

- **Task:** T-018
- **From (role):** platform-security
- **To:** team-lead
- **Date:** 2026-12-26
- **Reviewer verdict:** PASS
- **Scope:** `apps/api/src/modules/auth/auth.service.ts` (1037 → 220), `auth.shared.ts` (128), `auth.setup.ts` (135), `auth.login.ts` (427), `auth.sessions.ts` (100), `auth.recovery.ts` (361), `auth.service.spec.ts` (564), `auth.service.recovery.spec.ts` (513); сверка с `HEAD:apps/api/src/modules/auth/auth.service.ts`; границы diff в `apps/api/src/modules/auth/`.

## Вердикт

**PASS** — перенос механический, security-инварианты auth-модуля сохранены 1:1, ослаблений/обходов/новых зависимостей и секретов нет. Блокирующих замечаний нет.

## Что проверено

### 1. Механическая эквивалентность (AST-сверка с `HEAD`)

- Прогон Node/TypeScript-AST скрипта (парсинг `git show HEAD:.../auth.service.ts` и новых файлов; нормализация `this.X` ↔ параметры функций, пробелы/висячие запятые):
  - тела **15/15** публичных методов `AuthService` совпадают с оригиналами 1:1 после подстановки зависимостей как аргументов;
  - **9/9** вынесенных хелперов (`publicUser`, `requestMeta`/`meta`, `loginKeys`, `assertLoginNotBlocked`, `hitLoginThrottles`, `resetLoginThrottles`, `isUniqueViolation`, `consumeTotpStep`, `rejectTotpReplay`) эквивалентны оригинальным приватным методам (единственное отличие `consumeTotpStep` — перенос строки/форматирование Prettier в `.where(...)`); `loginKeys`/`assertLoginNotBlocked`/`hitLoginThrottles`/`resetLoginThrottles`/`rejectTotpReplay` теперь принимают `crypto`/`throttle`/`audit` явным аргументом — семантика вызовов сохранена;
  - DI-конструктор `AuthService` (порядок, типы, `@Inject(DB)`) идентичен `HEAD`;
  - публичная поверхность — 15 методов с прежними сигнатурами/возвращаемыми типами; `AuthResult<T>` реэкспортирован из `auth.shared.ts` (`export type { AuthResult }`); внешних потребителей `AuthResult` и импортов новых внутренних файлов извне модуля `auth` нет;
  - новые файлы: строгое соответствие лимиту `<600` строк (220/128/135/427/100/361/564/513).

### 2. Security-инварианты (неизменность)

- **Argon2id/пароли:** `crypto.service.ts` не изменялся; `hashPassword`/`verifyPassword`/`safeEqual`/`hashRecoveryCode` вызываются в тех же местах и порядке.
- **TOTP/replay:** `consumeTotpStep` — тот же атомарный `UPDATE users SET last_totp_step = step WHERE id = ? AND (last_totp_step IS NULL OR last_totp_step < step) RETURNING id`; используется в `enableTotp`, `verifyTotp`, `stepUp`; при `false` — `rejectTotpReplay` (`auth.totp_replay_rejected`, `after: { flow }`, `TOTP_REPLAY`, 401) без ротации сессии/изменений.
- **Rate limits:** окна `LOGIN_WINDOW` 10/900/900, `TWO_FACTOR_WINDOW` 5/300/900, `PASSWORD_WINDOW` 5/900/900 и setup 5/900/900; ключи `setup:<ip>`, `login:<ip>:<sha256(email)>`, `login-ip:<ip>`, `2fa:<userId>`, `password:<userId>`, `reset:<ip>:<sha256(email)>`, `reset-ip:<ip>`, `recovery-codes:<userId>`; `assertNotBlocked` до проверок, `hit` при неудаче, `reset` после успеха — как в `HEAD`. Проброс первого лимит-эррора в `hitLoginThrottles`/`resetPassword` сохранён.
- **Сессии/cookie/CSRF/guard'ы:** `auth.controller.ts`, `auth.module.ts`, `auth.cookies.ts`, `auth.guard.ts`, `csrf.guard.ts`, `two-factor.guard.ts`, `session.service.ts`, `auth-throttle.service.ts`, `totp.service.ts`, `crypto.service.ts`, `auth.constants.ts`, `auth.types.ts`, декораторы — не изменялись (diff пуст). Pending-сессия (`twoFactorVerified: false`) при setup/login; `rotate` + `revokePendingOthers` после TOTP/recovery; `revokeActive` + `revokeOthers` + новая сессия при смене пароля; `revokeAll` при reset; `revoke` при logout; `revokeSession` owner-scoped (`id + userId + revoked_at IS NULL`) — сохранено 1:1.
- **Recovery/пароль:** одноразовый recovery-код (`SELECT ... FOR UPDATE`, поиск `safeEqual`, удаление использованного хеша), новые коды при `resetPassword`, троттлинг и сброс ключей — 1:1; `regenerateRecoveryCodes` требует подтверждения пароля.
- **Setup:** `SETUP_TOKEN` только из env, `SETUP_DISABLED` (503), `crypto.safeEqual`, `pg_advisory_xact_lock(hashtext('nexter:setup')::bigint)`, singleton-проверка `count(*)`, маппинг `23505` → `ALREADY_INITIALIZED` — 1:1.
- **Step-up:** preconditions `session.twoFactorVerified && user.totpEnabled` + `totpSecretEncrypted`; окно `Date.now() + 5 * 60 * 1000`; расход TOTP-шага; strict-аудит `auth.step_up_succeeded` — 1:1.
- **Аудит `strict: true`:** все strict-вызовы `audit.log` с `executor: tx` сохранены в тех же транзакциях (setup_completed, login_password_ok, totp_setup_started, totp_enabled, totp_verified, recovery_code_used, logout, session_revoked, step_up_succeeded, password_changed, password_reset, recovery_codes_regenerated); failure-аудиты остались не-strict, как в оригинале.
- **Секреты/логи/`any`:** в новых файлах нет `console.*`, `any`, `@ts-ignore`/`eslint-disable`, сетевых вызовов или логирования секретов/OTP/паролей/хешей; secret-pattern скан нашёл только dummy-фикстуры тестов (`expected-setup-token`, `correct-password`, `new-password-123`, `old-code` и т.п.).
- **Импорты/циклы:** граф относительных импортов по 26 `.ts` файлам модуля `auth` — `cycles: 0`; новые подмодули зависят от `auth.shared` (и type-only сервисов), фасад — от 4 подмодулей и `auth.shared`; cross-module imports новых внутренних файлов отсутствуют.
- **Существующие тесты:** `auth.cookies.spec.ts`, `crypto.service.spec.ts`, `session.service.spec.ts`, `totp.service.spec.ts` не изменялись; добавлены только характеризующие `auth.service.spec.ts` / `auth.service.recovery.spec.ts` (16 тестов), фиксирующие публичную поверхность, TOTP/replay, троттлинг, сессии, step-up, recovery/password и strict-аудит.
- **Границы diff:** в `apps/api/src/modules/auth/` изменён только `auth.service.ts` (`103 insertions / 920 deletions`) + 7 новых untracked-файлов T-018; защищённые файлы модуля не тронуты. Устаревшая запись `FILE_SIZE_BASELINE` (`auth.service.ts`, 1038) в `eslint.config.mjs` — зона T-024/T-019, не дефект T-018 (файл теперь 220 строк, правило `max-lines` не срабатывает).

## Выполненные команды и результаты

| Команда                                                                                          | Результат                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx pnpm@10.20.0 --filter @nexter/api exec vitest run src/modules/auth`                         | PASS — `Test Files 6 passed (6)`, `Tests 28 passed (28)` (25.39s)                                                                                                                                         |
| `npx pnpm@10.20.0 --filter @nexter/api typecheck`                                                | PASS — exit 0 (`tsc -p tsconfig.json --noEmit && tsc -p tsconfig.test.json --noEmit`)                                                                                                                     |
| `npx eslint apps/api/src/modules/auth`                                                           | PASS — exit 0, без замечаний                                                                                                                                                                              |
| `npx prettier --check` по 8 изменённым/новым auth-файлам                                         | PASS — `All matched files use Prettier code style!`                                                                                                                                                       |
| AST-сверка с `HEAD` (Node/TypeScript script)                                                     | PASS — 15/15 методов, 9/9 хелперов эквивалентны; ctor идентичен; 15 публичных методов                                                                                                                     |
| Граф относительных импортов модуля `auth` (Node script)                                          | PASS — `files: 26`, `cycles: []`                                                                                                                                                                          |
| `git diff --name-only -- apps/api/src/modules/auth` / `git ls-files --others --exclude-standard` | PASS — изменён только `auth.service.ts`; новые файлы: `auth.login.ts`, `auth.recovery.ts`, `auth.sessions.ts`, `auth.setup.ts`, `auth.shared.ts`, `auth.service.spec.ts`, `auth.service.recovery.spec.ts` |
| `git diff --stat` по controller/module/guards/cookies/session/totp/crypto/throttle               | PASS — пусто (не изменялись)                                                                                                                                                                              |
| `git diff --check -- apps/api/src/modules/auth`                                                  | PASS — exit 0                                                                                                                                                                                             |
| grep forbidden patterns (`any`/`eslint-disable`/`@ts-ignore`/`console.*`) + secret-pattern скан  | PASS — forbidden: none; secret-like совпадения только dummy-значения в spec-файлах                                                                                                                        |

## FINDINGS

Нет (Critical/High/Medium/Low — отсутствуют).

## RESIDUAL RISKS

- **DB-backed e2e не выполнялись в этом окружении** (`NEXTER_TEST_DB=1` не задан; в полном прогоне исполнителя `apps/api test` — 73 files/388 tests passed, 26 files/205 skipped). Рекомендация: перед merge/деплоем прогнать `NEXTER_TEST_DB=1 pnpm --filter @nexter/api test` (включая `apps/api/test/auth.e2e.spec.ts`) на тестовой БД/в CI. Не блокер для рефакторинга: эквивалентность перенесённого кода подтверждена AST-сверкой + 28 unit-тестами.
- **`FILE_SIZE_BASELINE` в `eslint.config.mjs`** содержит устаревшую запись `auth.service.ts` (1038 при фактических 220) — зона T-024/T-019; на гейты не влияет (файл <600, запись лишь historical baseline). Актуализировать в рамках T-024/Lead.
- В рабочем дереве присутствуют незакоммиченные изменения других задач (T-012/T-014/T-015/T-016/T-017/T-019/T-023 и baseline-доки T-001/T-002) — вне scope T-018 и в ревью не учитывались.
