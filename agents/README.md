# Nexter Team OS — переносимая система работы AI-команды

Этот каталог — **единственный источник правил команды агентов** для проекта Nexter.
Он путешествует вместе с репозиторием: скопируйте проект на другую машину или откройте
новую сессию — и любой агент, прочитав корневой `AGENTS.md`, восстановит ту же команду.

## Как воспроизвести команду в новой сессии

В новой сессии напишите агенту:

> **«создай новую команду»**

(или в OpenCode выполните команду `/team-bootstrap`).

Агент обязан прочитать `agents/BOOTSTRAP.md`, выполнить его шаги, синхронизировать
адаптеры OpenCode (`node scripts/team/sync-agents.mjs`) и стать **Team Lead**.
После этого он объявляет состав команды и ждёт первую задачу владельца.

## Что внутри

| Путь                         | Назначение                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------- |
| `BOOTSTRAP.md`               | Пошаговый сценарий создания/восстановления команды                                          |
| `PROTOCOL.md`                | Протокол взаимодействия: роли, статусы, сигналы завершения, SLA, эскалация, RACI            |
| `roles/*.md`                 | Канонические инструкции ролей. Они же — определения субагентов OpenCode после синхронизации |
| `templates/`                 | Шаблоны task-карточки, handoff-отчёта, записи журнала, spec/ADR                             |
| `commands/team-bootstrap.md` | Шаблон команды `/team-bootstrap`                                                            |
| `commands/team-status.md`    | Шаблон команды `/team-status`                                                               |
| `commands/team-design.md`    | Шаблон команды `/team-design` (новый дизайн по runbook `design-new.md`)                     |

Сгенерированные адаптеры (не редактировать вручную — правьте `agents/roles/*.md` и запускайте `pnpm team:sync`):

- `.opencode/agents/<role>.md`
- `.opencode/commands/team-bootstrap.md`
- `.opencode/commands/team-status.md`
- `.opencode/commands/team-design.md`

## Состав команды (Вариант B — стандартная продуктовая команда)

| Агент (OpenCode ID) | Роль                          | Файл                         |
| ------------------- | ----------------------------- | ---------------------------- |
| `team-lead`         | Team Lead / Оркестратор       | `roles/team-lead.md`         |
| `analyst-architect` | Analyst / Architect           | `roles/analyst-architect.md` |
| `backend-engineer`  | Backend Engineer (API/DB)     | `roles/backend-engineer.md`  |
| `frontend-engineer` | Frontend Engineer             | `roles/frontend-engineer.md` |
| `qa-reviewer`       | QA / Review Engineer          | `roles/qa-reviewer.md`       |
| `docs-curator`      | Docs / Knowledge Curator      | `roles/docs-curator.md`      |
| `platform-security` | Platform / Security (on-call) | `roles/platform-security.md` |

Владелец (человек) — вне команды: приоритеты, продуктовые решения, доступ к production,
секреты и финальные согласования.

## Базовые команды

```bash
pnpm team:sync     # перегенерировать .opencode/agents и .opencode/commands из agents/
pnpm team:check    # проверить, что адаптеры синхронизированы с agents/
pnpm docs:index    # перегенерировать docs/INDEX.generated.md и docs/adr/INDEX.md
pnpm docs:check    # проверить документацию: ссылки, бюджет AGENTS.md, обязательные файлы, team sync
```

Если pnpm не установлен глобально: `npx pnpm@10.20.0 team:sync` и т.д.

## Правила для владельца (кратко)

- Новая задача: опишите её Team Lead словами; он заведёт task-карточку в `docs/state/tasks/`.
- Статус: `/team-status` или «покажи статус команды».
- Завершение задачи всегда фиксируется в `docs/state/BOARD.md`, handoff-файле и `docs/journal/YYYY-MM.md`.
- Production-доступ, секреты, destructive-миграции и изменения продукта — только с вашего явного согласия.
- Смена команды: новая сессия → «создай новую команду». Вся память о правилах — в этом каталоге и `docs/`.
