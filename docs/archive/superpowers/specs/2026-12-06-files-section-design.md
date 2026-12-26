> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Files Section

**Date:** 2026-12-06

**Status:** approved and deployed as `099a325` / `98e03a96-e373-41c0-ba34-388d487fda06`; the additive `0065_files` table can stay dormant on rollback.

## Intent

Turn the Workspace `Файлы` tab from a shell into a working file area. The owner explicitly chose a simple server-side store: no master password, no client-side encryption, a 10 MB per-file limit, and one-click saving of note attachments, task attachments, and sandbox reports.

## Goals

- Upload, list, search, sort, download and delete files in Workspace → Файлы.
- List/grid views, source badges and Russian empty/error states.
- 10 MB per-file limit enforced in the browser and on the server.
- Save a note attachment, task attachment, note audio, or sandbox PDF/JSON report to Files with one click.
- Owner-scoped API, audit rows for create/delete, no cross-owner access.
- Additive migration; no changes to existing data.

## Non-goals

- Client-side or server-side file encryption, master passwords, or the vault data key.
- Folders, sharing links, versioning, previews, drag-and-drop, or background uploads.
- Aggregating every historical attachment automatically.
- Changing the note/task attachment limits (1.5 MB) or storage format.

## Data model

New `files` table:

- `id` uuid primary key
- `user_id` uuid → users (cascade)
- `name` text
- `mime_type` text
- `size_bytes` integer, check `> 0 and <= 10 MiB`
- `data_url` text (full base64 data URL)
- `source_kind` text, check in `upload | note | task | sandbox_report | export`
- `source_id` text nullable
- `created_at`, `updated_at`

Indexes: `(user_id, updated_at)`, `(user_id, created_at)`. App role gets SELECT/INSERT/UPDATE/DELETE because files are user-deletable.

## API

- `GET /api/v1/files?search=&sort=updated|created&direction=asc|desc&limit=200` — metadata only.
- `POST /api/v1/files` — `{ name, mimeType, dataUrl, sourceKind, sourceId? }`; validates the data URL, decodes, enforces 10 MiB, sanitizes the name, audits `file.created`.
- `GET /api/v1/files/:id/content` — authenticated binary download with `Content-Disposition: attachment`, `Content-Type: application/octet-stream`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`.
- `DELETE /api/v1/files/:id` — owner-scoped delete with `file.deleted` audit.
- The JSON body limit is raised only for `POST /api/v1/files` to 15 MB.

## UI

- `FilesPage` uses the existing Workspace toolbar: search, sort, list/grid, `Новый файл`.
- Upload drawer: click-to-select, file name/size, client-side 10 MB guard, progress/disabled state, Russian errors.
- File cards: icon, name, size, updated date, source badge, download and delete actions. Delete uses the shared confirm dialog.
- Note/task attachment panel gains a save-to-files button for images, files and audio; it becomes a check after success and shows an inline error on failure.
- Sandbox report card gains `В Файлы PDF` / `В Файлы JSON` actions; the source is recorded as `sandbox_report`.
- The Studio/Financial/Classic Workspace skins style the new cards automatically.

## Security and limits

- All reads/writes are owner-scoped by `user_id`.
- Files are stored unencrypted by explicit owner decision; the download endpoint forces an attachment and never renders content inline.
- The server re-checks the decoded size; the client check is only UX.
- No path is derived from the filename; names are used only in metadata and response headers.
- Mutation rate limits and CSRF apply as for other POST/DELETE routes.

## Rollback

The migration only adds `files`; code rollback is the previous image, and the table can remain dormant. Dropping the table is a separate destructive operation and is not part of this release.

## Acceptance criteria

- Upload/list/search/sort/download/delete works through the UI.
- Note, task and sandbox report save actions create visible files with the correct source badge.
- A >10 MB file is rejected in the browser and by the server.
- Owner scoping and audit rows are covered by API tests.
- Existing Workspace, task, note, sandbox and classic E2E flows remain green.
- Full format/lint/typecheck/test/build pass.
