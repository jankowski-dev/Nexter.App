---
type: runbook
status: current
owner: qa-reviewer
lastVerified: 2026-12-26
verifyWith:
  - agents/PROTOCOL.md
  - docs/DOCS_SYSTEM.md
  - docs/agent/CONTEXT_MANIFEST.md
  - docs/state/CURRENT.md
---

# Audit runbook — как провести аудит проекта

Аудит — управляемый процесс с чётким scope, доказательствами и независимой проверкой. **Сначала аудит — потом исправления**:
в ходе аудита продуктовый код не меняется. Исполнители не проверяют и не одобряют собственную работу.

## 0. Когда запускать и кто участвует

- Когда: по запросу владельца, перед релизом/продажей, ежеквартально, после крупного инцидента.
- **Owner** — задаёт scope/глубину, даёт доступ к production только для read-only проверок и явно одобряет любые действия.
- **Team Lead** — ведёт процесс, создаёт задачу/план, распределяет треки, принимает итог, не смешивает аудит с исправлениями.
- **qa-reviewer** — независимый координатор проверок и верификации находок (не правит код).
- **platform-security** — security, надёжность/эксплуатация, CI/CD, бэкапы, зависимости.
- **analyst-architect** — архитектура, доменные инварианты, финансовая/учётная логика.
- **backend-engineer / frontend-engineer** — дают факты, воспроизводят сценарии, объясняют код; **не** утверждают находки по своим зонам.
- **docs-curator** — соответствие документации коду и методике, docs drift, метаданные/архив.

## 1. Выбрать scope и глубину

Типы:

- **Full audit** — все треки: финансы/ledger, архитектура/код, безопасность, надёжность/эксплуатация, тесты/CI, документация/знания, UX/доступность, зависимости/лицензии.
- **Targeted audit** — например, только свопы/безопасность, только ledger, только backup/DR, только docs/agent-readiness.

Глубина и сроки (ориентир): quick (0.5–1 день, risk scan), standard (2–5 дней, evidence + verification), deep due diligence (1–2 недели, code/tests/ops/docs + интервью с владельцем).
Зафиксируй: цели, не-цели, список вопросов, формат отчёта, сроки, роли.

## 2. Инициировать (Owner → Team Lead)

Владелец пишет Team Lead задачу словами, например:

> «Проведи полный аудит проекта Nexter: архитектура, финансовая корректность, безопасность, надёжность/бэкапы,
> тесты/CI, документация. Код не меняй. Нужен отчёт с доказательствами, severity и планом исправлений».

Team Lead:

1. Создаёт задачу `docs/state/tasks/T-###-audit-<scope>.md` (шаблон `agents/templates/task.md`, тип `research/security`) и строку в `docs/state/BOARD.md`.
2. Фиксирует Acceptance Criteria: отчёт с evidence (file:line/команда/результат), разделением verified/not verified, severity, P0–P2 планом; ни одного изменения кода в ходе аудита.
3. Собирает context pack: `AGENTS.md`, `docs/START_HERE.md`, `docs/DOCS_SYSTEM.md`, `docs/state/CURRENT.md`,
   `docs/agent/CONTEXT_MANIFEST.md`, `docs/INDEX.md`, `docs/reference/README.md`, `docs/runbooks/README.md`, релевантные ADR; фиксирует baseline (commit, время).
4. Останавливает параллельные фичевые изменения в зоне аудита (или явно фиксирует, какие изменения допустимы).

## 3. Сбор доказательств (параллельные треки)

Каждый трек получает свой handoff-файл/раздел отчёта. Формат находки: `ID | Severity | Зона | Заголовок | Evidence (file:line, команда/вывод, БД-запрос) | Влияние | Рекомендация | Статус (verified/assumed/not verified) | Оценка работ`.

| Трек                      | Ведущий                                      | Что проверять                                                                                                                                        | Инструменты/источники                                                                                                                          |
| ------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Финансы и ledger          | analyst-architect + backend-engineer (факты) | Двойная запись, FIFO, append-only, аудит мутаций, rounding/деньги, налоговые/учётные допущения, миграции и гранты `nexter_app`                       | `docs/reference/{ARCHITECTURE,DATA_MODEL}.md`, `packages/db/src/schema`, тесты, read-only SQL на тестовой БД                                   |
| Архитектура и код         | qa-reviewer + analyst-architect              | Границы модулей, god-файлы, циклы/связность, мёртвый код/каталоги, спящие таблицы, sandbox-изоляция, контракты/типизация                             | `rg`/`wc`, `docs/reference`, ADR, `sandbox-isolation.spec.ts`, code review                                                                     |
| Безопасность              | platform-security                            | Auth/TOTP/replay, CSRF/Origin, rate limit, swap-гейты и calldata, vault, файлы, SSRF, секреты, зависимости/CVE, threat model                         | `docs/reference/SECURITY.md`, `apps/api/src/{shared/security,modules/swap,modules/auth}`, `pnpm audit --prod --audit-level=high`, gitleaks/CI  |
| Надёжность и эксплуатация | platform-security                            | Бэкапы/PITR/расписание, restore drill, секреты, флаги/kill switch, наблюдаемость (логи/Sentry/метрики/алерты), single points, rollback               | `docs/reference/OPERATIONS.md`, `docs/runbooks/{operations,railway,restore}.md`, `.github/workflows`, `packages/db/scripts`, Railway read-only |
| Тесты и CI                | qa-reviewer                                  | Полные гейты, skipped/DB-тесты, e2e-нестабильность, coverage (отсутствие), нагрузочные/chaos-тесты, качество ассертов                                | `pnpm format:check`, `lint`, `typecheck`, `test`, `build`, `test:e2e`, `pnpm restore:drill`; без destructive-тестов на реальной БД             |
| Документация и знания     | docs-curator                                 | Актуальность `reference/runbooks/CURRENT`, drift относительно кода, битые ссылки, устаревшие пути, качество ADR/frontmatter, онбординг нового агента | `pnpm docs:check`, `pnpm docs:index --check`, `pnpm team:check`, выборочная сверка утверждений с кодом                                         |
| UX/продукт и доступность  | frontend-engineer + analyst-architect        | Ключевые сценарии, русская копия, ошибки/пустые состояния, адаптив/доступность, расхождения с IA                                                     | Playwright/manual, `apps/web/src`, скриншоты                                                                                                   |
| Зависимости/лицензии      | platform-security                            | Лицензии, неподдерживаемые/уязвимые пакеты, принятые риски (CVE), lockfile                                                                           | `pnpm audit`, `pnpm licenses list`, ADR/риски                                                                                                  |

Правила сбора:

- Не править код и данные в ходе аудита; production-запросы — только read-only и с одобрения владельца; секреты не выводить.
- Каждая находка подтверждается доказательством; «предположение» помечается `assumed`, «не удалось проверить» — `not verified` с причиной.
- Не смешивать факты и мнения: сначала факт/риск, потом рекомендация.
- Известные residual-риски из `docs/state/CURRENT.md` §5 проверяются заново, а не переписываются.

## 4. Независимая верификация

- qa-reviewer перепроверяет все Critical/High и выборочно Medium/Low (повторный запуск/чтение кода), отсеивает ложные срабатывания.
- platform-security перепроверяет security/ops-находки; docs-curator — docs-находки; analyst-architect — финансовую семантику.
- Только после этого находка получает `verified` и попадает в итоговый отчёт.

## 5. Отчёт

Создать `docs/work/audits/YYYY-MM-DD-<scope>.md` по шаблону `agents/templates/audit-report.md` (frontmatter `type: audit-report`, `status: final`, `owner`, `date`, `commit`).
Обязательные разделы: scope/метод/baseline; scorecard по зонам; находки по severity с evidence; verified/not verified;
реестр рисков; дорожная карта P0/P1/P2; предлагаемые задачи; приложения (команды, docs drift, ограничения).
После отчёта: запись в `docs/journal/YYYY-MM.md`; при новых рисках — обновить `docs/state/CURRENT.md` §5;
handoff в `docs/state/handoffs/`; ссылка в task-карточке. Отчёт не меняет продукт.

## 6. Исправления и повторная проверка

1. Владелец решает, что исправлять (P0/P1/P2).
2. Team Lead превращает выбранные находки в задачи `T-###` с acceptance criteria и проверками; аудит и исправления — разные задачи.
3. Исполнители чинят через TDD/ревью; QA подтверждает исправление; для security — ревью platform-security; документация обновляется по `docs/DOCS_SYSTEM.md`.
4. Целевой re-audit: QA перепроверяет закрытые находки и регрессии, фиксирует результат в отчёте/журнале.
5. Критерий выхода: нет открытых Critical/High без явного принятия владельцем; Medium/Low имеют план/сроки.

## 7. Шкала severity и вердикт

- **Critical** — потеря/искажение денег или ledger, утечка секретов/ключей, компрометация аккаунта, необратимая потеря данных.
- **High** — нарушение core-инварианта или security-гейта, недоступность ключевого контура, отсутствие возможности восстановиться.
- **Medium** — существенный риск/долг, деградация без немедленной потери, пробел в тестах/наблюдаемости.
- **Low** — косметика, документация, локальная оптимизация.
- Вердикт: `PASS` / `PASS WITH CHANGES` / `FAIL` (по аналогии с QA: Critical/High без принятия владельцем → не PASS).

## 8. Регулярность и метрики

- Full audit — ежеквартально и перед крупным релизом/продажей; targeted — по событию/инциденту.
- Метрики: число открытых Critical/High и время до закрытия, доля verified-находок, docs drift, skipped-тесты/coverage,
  число инцидентов, актуальность restore drill и residual-рисков.
- Ретро по аудиту — 5–10 пунктов в журнал/`agents/`: что улучшить в процессе/доках/протоколе.
