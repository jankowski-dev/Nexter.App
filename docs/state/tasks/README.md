# Task-карточки команды

Одна задача = один файл `T-###-<slug>.md` (например, `T-002-swap-retry-fix.md`).
Шаблон: `agents/templates/task.md`. Правила статусов и приёмки: `agents/PROTOCOL.md`.

Обязательные поля карточки: цель, контекст-пак, scope (разрешённые пути), non-goals,
acceptance criteria, verification commands, зависимости, owner/роль, session_id,
ветка/worktree, дедлайн, путь к handoff, запись в журнал.

Не создавай задачу без acceptance criteria и команд проверки — она не может перейти в `ready`.
