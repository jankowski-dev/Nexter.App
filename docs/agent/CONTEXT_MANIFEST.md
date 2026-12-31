---
type: agent-guide
status: current
owner: docs-curator
lastVerified: 2026-12-31
---

# CONTEXT MANIFEST — исчерпывающий ли контекст у нового агента

Документ отвечает на вопрос: **что именно получает новый агент/команда при входе в проект,
откуда добирает контекст и где границы полноты.**

## 1. Обязательный контекст при bootstrap (читается всегда)

| Что                                                                  | Зачем                                                             |
| -------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `AGENTS.md`                                                          | Инварианты, правила, команды, DoD, триггер «создай новую команду» |
| `docs/START_HERE.md`                                                 | Карта входа и маршруты по типам задач/инцидентов                  |
| `docs/DOCS_SYSTEM.md`                                                | Как ведётся, обновляется, проверяется и архивируется документация |
| `docs/state/CURRENT.md`                                              | Единственный актуальный срез продукта/топологии/рисков            |
| `docs/reference/README.md` + `ARCHITECTURE.md`                       | Карта переработанных справочников и устройство системы            |
| `docs/runbooks/README.md`                                            | Карта действий в нештатных и эксплуатационных ситуациях           |
| `agents/README.md`, `BOOTSTRAP.md`, `PROTOCOL.md`, `roles/<role>.md` | Правила команды, роль, контракт завершения                        |
| `docs/INDEX.md`                                                      | Курируемый каталог всей активной документации                     |

Для Team Lead дополнительно: `docs/state/BOARD.md`, `docs/state/tasks/`, `docs/state/handoffs/`, `docs/journal/YYYY-MM.md`.

## 2. Контекст под задачу (context pack)

Перед стартом задачи Lead кладёт в task-карточку ссылки только на нужное:

- spec/plan из `docs/work/` и связанные ADR (`docs/adr/INDEX.md`);
- релевантные `docs/reference/*` и `docs/runbooks/*`;
- `apps/*/AGENTS.md` / README пакета, конкретные файлы/контракты/схему;
- `docs/agent/PITFALLS.md`;
- ожидаемые проверки из карточки.

**Не загружать без нужды:** `docs/archive/**` (история только для расследования/сравнения), простыни старых журналов,
весь код — читать точечно через поиск.

## 3. Алгоритм добора контекста

1. Открой `docs/INDEX.md` → нужный раздел; для истории/старых решений — `docs/archive/README.md`.
2. Проверь `docs/state/CURRENT.md` и `docs/journal/` на свежие изменения.
3. Сверься с кодом и командами (`verifyWith` в каждом справочнике); код — финальная истина при расхождении.
4. Если знаний не хватает — зафиксируй пробел в handoff/журнале и создай/обнови документ по `docs/DOCS_SYSTEM.md`.
5. При инциденте — иди по `docs/runbooks/README.md`, не импровизируй с production.

## 4. Границы полноты (честно)

- Это **структурированная полная карта проекта**, а не дословный дамп всех 200+ документов и 100% кода.
- `docs/reference/API.md` — карта модулей/ключевых правил; полный перечень эндпоинтов — контроллеры и Swagger `/api/docs` (dev/test).
- `docs/reference/*` переработаны из прежних справочников + кода 2026-12-26 и актуализированы 2026-12-27 после merge
  `origin/main` (Signal-темы, Health, Sandbox V2, finance/trading redesign) и чистки Signal-only (ADR 0116, UI 2.0/Studio удалены);
  не каждый таблица/эндпоинт перепроверены вручную.
- Структура: 24 API-модуля (включая `health`/`health-data`), 23 web-фичи (orphan `reports` удалён), **69 миграций/88 таблиц**
  в production T-042 `c43381c`/`b2d57cbf` (2026-12-31; T-042 frontend-only, миграций не добавляет; до T-041 — 68/87),
  16 доменных файлов схемы, 24 доменные подпапки контрактов; сохранены API-фасады ledger/finance/swap/trading-bots/watchlist/auth/imports,
  `lib/api/*`, разбиение `import-page`; `token-trade-drawer`/`testing-page` временно монолиты (split отложен).
  Отсутствуют `apps/worker/` и `packages/ui/`; правила границ `90/14/1/69` (T-041/T-042 baseline не меняли,
  `app/router.tsx` max-lines 702→719 в T-040) — в `docs/reference/ARCHITECTURE.md` §2.1/§14 и `CURRENT.md` §5.
- Web-дизайны: `apps/web/src/designs/screens.ts` — 50 screen id (T-040 добавил `settings.notes`, production);
  `designs/signal-lab/` — пакет Signal Lab (T-037/T-038, rail 64px; T-040 — Settings V3; T-041 — Files V2; T-042 — Auth V2 · Feather; production
  `c43381c`/`b2d57cbf`): `screens.files = SignalLabFilesScreen`, код `designs/signal-lab/files/*`, scoped CSS-секция
  `T-041 Files V2`, core-адаптер `features/files/files-v2-data.ts`; Signal-файлы `files-page.tsx`/`file-groups.ts`/`designs/signal/**`/
  `signal*.css`/`theme.js`/`screens.ts`/`router.tsx` не изменены; `screens` override Settings V3 (10 канонических `settings.*` →
  `SignalLabSettingsScreen`, 5 legacy → редирект на канон + `?group=`; код в `designs/signal-lab/settings/*`), UI-kit
  `components/ui/{select-menu,time-picker}.tsx`, core-адаптеры `features/settings/settings-v3-data.ts` и `features/files/files-v2-data.ts`;
  **T-042 Auth V2 · Feather** (`designs/signal-lab/auth/*`, `screens` для 6 `auth.*` + `AppLock: SignalLabAppLock`, ADR 0119 `accepted`/implemented,
  `lib/app-lock-state.tsx` + `LegacyAppLock` в `lib/app-lock.tsx` + `AppLockHost` в `app/root-layout.tsx`, core-адаптер
  `features/auth/auth-v2-data.ts` с `authV2ErrorReason`/`authV2ErrorMatches`, scoped CSS-секция `T-042 Auth V2 · Feather`; Signal не изменён).
  Signal-версия настроек и `designs/signal/**` не изменены. Тесты (production T-042 `c43381c`): web 113 файлов/564 теста, e2e 38 спеков/68 тестов
  (`settings-v3*.spec.ts`, `files-v2*.spec.ts`, `auth-v2*.spec.ts`), signal-only guard 981, `design:check` 2 дизайна.
  Предыдущий T-041: web 110/546, e2e 35/58, guard 955; T-040: web 100/476, e2e 32/54, guard 899.
- ADR 0001–0119 (номер 0091 отсутствует; следующий — 0120): 0001–0111 нормализованы автоматически (`status/date/links` выведены из текста,
  возможны неточности/пустые даты — сверяйся с `docs/archive/legacy/adr/` или кодом); 0112–0115 добавлены из upstream, 0116 — Signal-only,
  0117 — дизайн-платформа, 0118 — Files V2 (папки/корзина/избранное/квота/inline, ADR accepted), 0119 — `DesignModule.AppLock` (T-042 Auth V2 ·
  Feather, `accepted` 2026-12-31, реализован в production `c43381c`/`b2d57cbf`, smoke PASS)
  (0112 swap build без provider gas-estimation, 0113 видимость/капитал-аккаунты, 0114 Health, 0115 Signal-темы, 0116 удаление Studio/UI 2.0).
- Upstream-контекст `docs/context/` (2026-12-26) и новые upstream-планы/спеки 2026-12-14…26 — в `docs/archive/` (HISTORICAL, not current):
  полезны для расследования истории, но не являются активной правдой.
- Product-deploy факты — в `CURRENT.md`: production на T-042 Auth V2 · Feather (Railway `b2d57cbf-035e-4734-97a6-c74e0217236c` @
  `c43381c`, 2026-12-31, imageDigest `sha256:f40795fe…`; `HEAD` = `origin/main` = `c43381c4ca62bc1e128a09b375d19aa6fe814a1f`;
  fast-forward `c192475 → c43381c`; preDeploy `Migrations applied` без новых миграций; 69 миграций / 88 таблиц без изменений;
  ассеты `index-DSnyO0ay.js`/`index-CRUF1Z6Y.css`/lazy `index-BOm69giY.js`/`index-CI5HK2Z9.css` byte-equal; smoke PASS: `/health` 200,
  `/ready` 200, маркеры Auth V2 в lazy-бандле, Playwright 3/3 signal-lab/signal/invalid, deep links 200, 401 API).
  QA PASS AC1–AC10 (0 Critical/High; `2026-12-31-T-042-review.md`), T-042 `done`; pre-deploy backup
  `nexter-2026-12-31T04-15-08-956Z.dump.enc` (round-trip OK, реальный restore в disposable БД PASS: 88 таблиц/69 миграций,
  users=1, files=3, transactions=987, audit_log=14374, file_folders=0, orphans=0, идемпотентный migrate → 69); rollback-цель —
  T-041 `9548afe3-7f97-49ab-abc9-a59d6617991c` @ `c192475` (`sha256:3bdf…`, `REMOVED`) и `feb5231c-36f8-437f-a55c-d0e1b36647b3` @
  `8ad2230` (`sha256:594c…`, `REMOVED`); откат — redeploy `9548afe3` или `feb5231c` / `git revert` коммитов T-042; немедленный
  fallback UI — Signal / `?nexter-design=signal`; T-042 frontend-only, схема 69/88 без изменений; **не проверялись на production**
  авторизованный auth-flow (вход/2FA/recovery/app-lock) и production mutations (покрыто локальным QA/e2e).
- Секреты и production-доступ агентам не передаются; production-действия — только с явного одобрения владельца.
- Известные residual-риски (бэкапы/PITR, наблюдаемость, retention, single-process, Health-дублирующие индексы, `max-lines` warning'и
  после возврата монолитов, pre-existing swap e2e; T-041: квота включает корзину, рост дампа ~+680 МиБ при 512 МиБ,
  лимит списка 200, rate limit 60 мутаций/мин, MIME-гейт без magic bytes, авторизованный prod-smoke, rollback-оговорка
  `deleted_at`; T-042: авторизованный prod auth-flow, recovery-ссылки, legacy-паритет app-lock, Low-флейк стабилизирован `d8cdf7d`)
  перечислены в `CURRENT.md` §5.

## 5. Самопроверка нового агента (10 вопросов)

1. Что это за продукт, кто пользователь, какая валюта учёта и язык UI?
2. Где единственный актуальный срез состояния и чем он отличается от журнала/архива?
3. Где инварианты по деньгам, ledger, аудиту и безопасности; как устроены Health-флаг и Signal-темы (ADR 0116)?
4. Как устроены ledger/FIFO, свопы и reconciler?
5. Где правила ведения документации и что обновить после задачи/релиза?
6. Что делать при инциденте безопасности, потере доступа, сбое свопа, расхождении с сетью?
7. Как создать новую команду и какие у ролей права/контракт завершения?
8. Что нельзя делать без владельца (production, секреты, destructive-миграции)?
9. Где искать полный список эндпоинтов/таблиц/ADR и как проверить факт?
10. Какие известные пробелы/риски ещё требуют проверки?

Если ответы найдены в активной документации и подтверждены кодом — контекст достаточен для полноценной работы.
