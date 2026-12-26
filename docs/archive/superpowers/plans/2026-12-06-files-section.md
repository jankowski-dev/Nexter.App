> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Files Section Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Native execution only.

**Goal:** Add a simple server-side Files section with a 10 MiB limit and one-click saves from notes, tasks and sandbox reports.

**Architecture:** Add a `files` table and `/api/v1/files` CRUD/content API, a 15 MB route body limit, typed contracts, a generic `FilesPage` with an upload drawer, and save-to-files actions in the shared attachment panel and sandbox report card. No encryption by explicit owner decision.

**Tech Stack:** NestJS/Fastify, Drizzle/Postgres, Zod contracts, React 19/TanStack Query, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-06-files-section-design.md`

## Global Constraints

- 10 MiB per file; decoded server check plus browser check.
- No encryption/password; owner explicitly chose server-side storage.
- Owner-scoped API and audit for create/delete.
- UI copy Russian; code identifiers/comments English.
- Additive migration only; no data changes.
- Native execution only.

## Review Focus

- Server body limit vs base64 expansion and decoded size.
- Download headers preventing inline rendering.
- Owner scoping on list/content/delete.
- Attachment save feedback and duplicate prevention.
- Classic/Studio/Financial Workspace styling of the new cards.

---

### Task 1: Contracts, schema and migration

**Files:** `packages/contracts/src/files.ts`, `packages/contracts/src/index.ts`, `packages/db/src/schema/index.ts`, `packages/db/drizzle/0065_files.sql`, `packages/db/drizzle/meta/_journal.json`, `packages/db/drizzle/meta/0065_snapshot.json`.

- [ ] Add `FILE_MAX_BYTES`, `FILE_MAX_REQUEST_BYTES`, source kinds, file/list/create schemas and types.
- [ ] Add the `files` table with size/source checks and indexes; export `FileRecord`.
- [ ] Generate a migration, then replace its SQL with files-only DDL because the snapshot was behind 0063/0064; keep the journal tag `0065_files`.
- [ ] Add `GRANT SELECT, INSERT, UPDATE, DELETE ON files` for `nexter_app`.
- [ ] Build contracts/db and run the migration against the disposable test DB.

### Task 2: Files API

**Files:** `apps/api/src/modules/files/*`, `apps/api/src/app.module.ts`, `apps/api/src/main.ts`, `apps/api/src/modules/files/files.service.spec.ts`, `apps/api/test/files.e2e.spec.ts`.

- [ ] Implement `decodeFileDataUrl` with malformed/empty/10 MiB guards; unit-test all three.
- [ ] Implement list/create/content/delete with owner scoping and audit.
- [ ] Add the controller with binary download headers and the route-specific 15 MB body limit.
- [ ] Register `FilesModule` and the body-limit hook.
- [ ] API e2e: upload/list/search/content/delete; verify binary content and metadata.
- [ ] Run typecheck and the unit/e2e tests.

### Task 3: Files UI and API helpers

**Files:** `apps/web/src/lib/api.ts`, `apps/web/src/features/files/files-page.tsx`, `apps/web/src/styles.css`.

- [ ] Add `fetchFiles`, `createFile`, `deleteFile`, `downloadFile`, `saveBlobToFiles`, `saveDataUrlToFiles`.
- [ ] Build the Files page: query, sort/direction, list/grid, search, upload drawer, 10 MB client check, download, confirm delete, source badges, empty/error states.
- [ ] Add `files-collection` financial pastel styling.
- [ ] Run web typecheck/tests.

### Task 4: Save from notes, tasks and reports

**Files:** `apps/web/src/components/ui/attachments-panel.tsx`, `apps/web/src/features/tasks/task-dialog.tsx`, `apps/web/src/features/notes/note-drawer.tsx`, `apps/web/src/features/sandbox/sandbox-api.ts`, `apps/web/src/features/sandbox/sandbox-replay-detail.tsx`, `apps/web/src/components/ui/icons.tsx`.

- [ ] Add save-to-files props/buttons to the shared attachment panel for images, files and audio.
- [ ] Wire task and note drawers with source kind/id, saving/saved/error state.
- [ ] Refactor sandbox report fetching into a blob helper; add PDF/JSON `В Файлы` actions.
- [ ] Extend `phase11` to save a task image and a note PDF, then verify both in Files.
- [ ] Add a direct Files upload/search/download/delete E2E test.

### Task 5: Verification and docs

- [ ] Run `format:check`, `lint`, `typecheck`, `test`, `build`.
- [ ] Create a pre-migration encrypted production backup, apply migration `0065`, verify `/health`, `/ready`, bundle and deployment.
- [ ] Update `AGENTS.md`, `docs/decisions.md`, `docs/project/api.md`, `docs/project/data-model.md` with the deployed Files behavior and rollback evidence.
