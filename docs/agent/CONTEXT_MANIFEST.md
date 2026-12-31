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
  в production T-041 `8ad2230`/`feb5231c` (2026-12-31; до T-041 — 68/87),
  16 доменных файлов схемы, 24 доменные подпапки контрактов; сохранены API-фасады ledger/finance/swap/trading-bots/watchlist/auth/imports,
  `lib/api/*`, разбиение `import-page`; `token-trade-drawer`/`testing-page` временно монолиты (split отложен).
  Отсутствуют `apps/worker/` и `packages/ui/`; правила границ `90/14/1/69` (T-041 baseline не менял,
  `app/router.tsx` max-lines 702→719 в T-040) — в `docs/reference/ARCHITECTURE.md` §2.1/§14 и `CURRENT.md` §5.
- Web-дизайны: `apps/web/src/designs/screens.ts` — 50 screen id (T-040 добавил `settings.notes`, production);
  `designs/signal-lab/` — пакет Signal Lab (T-037/T-038, rail 64px; T-040 — Settings V3; T-041 — Files V2; production
  `8ad2230`/`feb5231c`): `screens.files = SignalLabFilesScreen`, код `designs/signal-lab/files/*`, scoped CSS-секция
  `T-041 Files V2`, core-адаптер `features/files/files-v2-data.ts`; Signal-файлы `files-page.tsx`/`file-groups.ts`/`designs/signal/**`/
  `signal*.css`/`theme.js`/`screens.ts`/`router.tsx` не изменены), `screens` override Settings V3 (10 канонических `settings.*` →
  `SignalLabSettingsScreen`, 5 legacy → редирект на канон + `?group=`; код в `designs/signal-lab/settings/*`), UI-kit
  `components/ui/{select-menu,time-picker}.tsx`, core-адаптеры `features/settings/settings-v3-data.ts` и `features/files/files-v2-data.ts`;
  Signal-версия настроек и `designs/signal/**` не изменены. Тесты (production T-041 `8ad2230`): web 110 файлов/546 тестов, e2e 35 спеков/58 тестов
  (`settings-v3*.spec.ts`, `files-v2*.spec.ts`), signal-only guard 955, `design:check` 2 дизайна. Предыдущий T-040: web 100/476, e2e 32/54, guard 899.
  **T-042 Auth V2 · Feather (`in_review` в ветке `feat/T-042-auth-feather` от `main` `c192475`, НЕ production; QA PASS):** только Signal Lab —
  6 auth-экранов (`auth.login`, `auth.2fa`, `auth.setup`, `auth.setup-2fa`, `auth.recovery`, `auth.reset-password`) в Feather-стиле
  (`.sl-auth*`, пакет `designs/signal-lab/auth/*`, core-адаптер `features/auth/auth-v2-data.ts` с `authV2ErrorReason`/`authV2ErrorMatches`)
  - Feather app-lock (unlock/setup PIN) через новый опциональный слот `DesignModule.AppLock` (ADR 0119; рендер оверлея вынесен из
    `LockProvider` в `RootLayout`/`AppLockHost`, legacy Signal UI — `LegacyAppLock` без изменений, `resetPinAndLogout` очищает lock-флаг).
    Коммиты `dc623a8..139cc88` (8 шт.); QA PASS (круг 2 на `139cc88`, 0 Critical/High; 1 Low-флейк существующего ассерта — отдельный
    тест-коммит; `docs/state/handoffs/2026-12-31-T-042-review.md`). Signal (default/fallback), API/БД/контракты и `screens.ts` не изменены;
    production остаётся на T-041 (`8ad2230`/`feb5231c`). В ветке: web unit 113/564, e2e 38/68, guard 981, baseline 90/14/1/69.
    Документы: `docs/work/specs/2026-12-31-auth-v2-feather-design.md` (`in_review`, `deployed: null`),
    `docs/work/plans/2026-12-31-auth-v2-feather.md` (`in_review`), `docs/state/tasks/T-042-auth-v2-feather.md`,
    `docs/state/handoffs/2026-12-31-T-042.md` (IN_REVIEW). Впереди deploy (fresh backup → rollback target T-041 → merge/deploy → smoke → `done`).
- ADR 0001–0119 (номер 0091 отсутствует; следующий — 0120): 0001–0111 нормализованы автоматически (`status/date/links` выведены из текста,
  возможны неточности/пустые даты — сверяйся с `docs/archive/legacy/adr/` или кодом); 0112–0115 добавлены из upstream, 0116 — Signal-only,
  0117 — дизайн-платформа, 0118 — Files V2 (папки/корзина/избранное/квота/inline, ADR accepted), 0119 — `DesignModule.AppLock` (T-042 Auth V2 ·
  Feather, `accepted` 2026-12-31; `in_review` в ветке, не production, QA PASS)
  (0112 swap build без provider gas-estimation, 0113 видимость/капитал-аккаунты, 0114 Health, 0115 Signal-темы, 0116 удаление Studio/UI 2.0).
- Upstream-контекст `docs/context/` (2026-12-26) и новые upstream-планы/спеки 2026-12-14…26 — в `docs/archive/` (HISTORICAL, not current):
  полезны для расследования истории, но не являются активной правдой.
- Product-deploy факты — в `CURRENT.md`: production на T-041 Files V2 (Railway `feb5231c-36f8-437f-a55c-d0e1b36647b3` @
  `8ad2230`, 2026-12-31, imageDigest `sha256:594cd6a0…`; `HEAD` = `origin/main` =
  `8ad22309831d49b8cc322fea109d29e83a756a0a`; fast-forward `9a732ba → 8ad2230`; preDeploy `Migrations applied`
  `2026-12-31T00:49:42.021Z`; 69 миграций / 88 таблиц, миграция `0068_files_v2` применена и подтверждена read-only SQL;
  ассеты `index-Cp_iI7zZ.js`/`index-CRUF1Z6Y.css`/lazy `index-DExjgb8B.js`/`index-AXuTf1p7.css` byte-equal; smoke PASS).
  QA PASS AC1–AC12 (0 Critical/High/Medium; `2026-12-31-T-041-review.md`), `platform-security` PASS после Low 1–5
  (`c356be0`), T-041 `done`; pre-deploy backup `nexter-2026-12-31T00-41-05-774Z.dump.enc` (round-trip OK, реальный restore
  в disposable БД PASS 87 таблиц/68 миграций, orphans=0, dry-run миграции `0068` PASS (69/88)); rollback target до деплоя —
  deployment `c391cc8d-86a7-4e0f-acf4-7fd1ab30f49e` (`9a732ba`, образ T-040 `sha256:c3aa3157…` = `3ad5c286`), теперь
  Railway `REMOVED`; откат — redeploy образа T-040 / `9a732ba` / `git revert 8ad2230`; немедленный fallback UI —
  Signal / `?nexter-design=signal`; схема `0068` «спящая» (старый код показывает корзину как активные, его DELETE
  жёсткий; destructive drop не делать); не проверялись на production авторизованный UI Files V2 и inline-заголовки
  под авторизацией (QA локально 5/5 Playwright, API e2e 15 + migration 19).
- Секреты и production-доступ агентам не передаются; production-действия — только с явного одобрения владельца.
- Известные residual-риски (бэкапы/PITR, наблюдаемость, retention, single-process, Health-дублирующие индексы, `max-lines` warning'и
  после возврата монолитов, pre-existing swap e2e; T-041: квота включает корзину, рост дампа ~+680 МиБ при 512 МиБ,
  лимит списка 200, rate limit 60 мутаций/мин, MIME-гейт без magic bytes, авторизованный prod-smoke, rollback-оговорка
  `deleted_at`) перечислены в `CURRENT.md` §5.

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
