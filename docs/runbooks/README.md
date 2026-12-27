---
type: runbook-index
status: current
owner: docs-curator
lastVerified: 2026-12-27
---

# Runbooks — эксплуатационные процедуры Nexter

Переработанные действующие процедуры (прежние версии — `docs/archive/legacy/runbooks/`).
Каждый runbook — пошаговая процедура для владельца/Platform/Security; правила — `AGENTS.md`, `agents/PROTOCOL.md`.

| Runbook                                        | Когда использовать                                                                                        |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| [`operations.md`](operations.md)               | Ежедневные/еженедельные проверки, деплой-чеклист, rollback, мониторинг, rate limits, performance, hygiene |
| [`railway.md`](railway.md)                     | Настройка Railway-сервисов, переменные, роли БД, миграции, troubleshooting деплоя                         |
| [`restore.md`](restore.md)                     | Бэкапы (PITR + шифрованный дамп), восстановление, verification queries, restore drill                     |
| [`auth-recovery.md`](auth-recovery.md)         | Break-glass: потерян TOTP или пароль и recovery-коды (только владелец, офлайн)                            |
| [`security-incident.md`](security-incident.md) | Обнаружение/локализация/восстановление инцидента, ротация ключей, postmortem                              |
| [`swap.md`](swap.md)                           | Настройка/проверка свопов, kill switch, allowlist, провайдер, Ethereum                                    |
| [`swap-reconciler.md`](swap-reconciler.md)     | Включение reconciler/repair, health-checks, бэкфилл, review API, штатные состояния                        |
| [`reconciliation.md`](reconciliation.md)       | Watch-only сверка с сетью, адреса, интерпретация расхождений, cutover-сверка                              |
| [`notion-import.md`](notion-import.md)         | Preview/commit/rollback импорта Notion, проверка контрольных сумм                                         |
| [`sandbox.md`](sandbox.md)                     | Управление песочницей: пресеты, исторические прогоны, проверка после деплоя                               |
| [`clean-cutover.md`](clean-cutover.md)         | Чистый cutover ledger по ADR 0014 (специальная процедура, требует одобрения владельца)                    |
| [`audit.md`](audit.md)                         | Методика и алгоритм аудита проекта: scope, треки, доказательства, верификация, отчёт, исправления         |
| [`design-new.md`](design-new.md)               | Новый дизайн-пакет: референсы → бриф/концепт → `design:new`/scoped CSS → экраны → QA/релиз (ADR 0117)     |

## Правила

- Production-изменения — только с явного одобрения владельца, после шифрованного бэкапа и с зафиксированным rollback.
- Секреты/пароли/TOTP/ключи не вставлять в чат, логи, скриншоты и коммиты.
- После выполнения процедуры — запись в `docs/journal/YYYY-MM.md` и обновление `docs/state/CURRENT.md` при изменении состояния.
- Старые/одноразовые процедуры (`cleanup-0050`, `sandbox-stage-3`) — только в `docs/archive/legacy/runbooks/`, не выполнять.
