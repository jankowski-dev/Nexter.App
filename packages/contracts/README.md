# @nexter/contracts

Общие **Zod-схемы и TypeScript-типы** API для `apps/api` и `apps/web`. Единый источник правды по формам запросов/ответов.

- Исходники: только доменные подпапки `src/<domain>/*.ts` и barrel `src/index.ts` в корне (плоских compatibility-модулей нет): 24 подпапки, включая `src/accounting/`, `src/auth/`, `src/swap/`, `src/tasks/`, `src/notes/`, `src/finance/`, `src/trading-bots/`, `src/sandbox/`, `src/watchlist/`, `src/settings/`, `src/health/` (Health API, ADR 0114), `src/files/` (`files.ts` — Files V2 схемы с optional/default `folderId/favorite/deletedAt`, `folders.ts`, `groups.ts` — общий классификатор 10 видов/5 групп, ADR 0118/T-041 production `8ad2230`); общие схемы — `src/shared/`; публичный API — реэкспорт из `src/index.ts`.
- Сборка: `npx pnpm@10.20.0 --filter @nexter/contracts build` (или `pnpm build:packages`); пакет dual CJS/ESM. **После правок контрактов собирай пакет перед typecheck API/web.**
- Правила: деньги — строки; никаких `any`; новые поля — аддитивно; ломающие изменения — через ADR и согласование API+web.
- Ответы API валидируются этими же схемами на фронте (`apiFetch`/`apiPost`); не дублируй типы вручную.
- Тесты: рядом с доменом — `src/<domain>/*.test.ts` / `*.spec.ts` (Vitest); Files V2 — `src/files/{files,groups}.test.ts` (QA T-041: contracts 13 файлов/88 тестов PASS; production T-041 `8ad2230`/`feb5231c` с 2026-12-31).
