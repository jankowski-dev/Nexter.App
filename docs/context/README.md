# Nexter Context Pool

Structured, durable working memory for AI agents and the owner. Read this folder before starting a task; it complements `AGENTS.md` (working contract), `docs/decisions.md` (chronological decisions) and `docs/superpowers/{plans,specs}` (per-task design records).

## Start here

1. [`project-brief.md`](project-brief.md) — what the product is, hard rules, routes and domains.
2. [`current-state.md`](current-state.md) — what is deployed now, workspace state, active flags and verified numbers.
3. [`architecture.md`](architecture.md) — system shape and frontend/UI 2.0 rules an agent must not break.
4. [`ui-kit-rules.md`](ui-kit-rules.md) — mandatory UI Kit rules for every design change (shared primitives/tokens only).
5. [`known-issues.md`](known-issues.md) — pre-existing failures, flakes and constraints.
6. [`runbook.md`](runbook.md) — commands, test DB, backup, deploy, verification and rollback.
7. [`plans-index.md`](plans-index.md) — where the detailed plan/spec for each batch lives.

Machine-readable manifest: [`index.json`](index.json).

## Files

| File | Kind | What goes here |
| --- | --- | --- |
| [`project-brief.md`](project-brief.md) | memory | Product scope, constraints, domains, routes. Changes rarely. |
| [`architecture.md`](architecture.md) | memory | System/API/ledger rules and UI 2.0 architecture (scopes, layout, tokens, modals). |
| [`ui-kit-rules.md`](ui-kit-rules.md) | memory | **Hard design rules:** all UI changes must use shared UI Kit 2.0 primitives/tokens; no one-off controls, sizes or colours. Read before any UI edit. |
| [`current-state.md`](current-state.md) | memory | Live deployment IDs, bundle names, migration count, flags, latest backup, workspace/test state. |
| [`known-issues.md`](known-issues.md) | memory | Known failures/flakes/limitations with workarounds and owners. |
| [`runbook.md`](runbook.md) | memory | Exact local/dev/test/backup/deploy/verify commands. |
| [`changelog.md`](changelog.md) | log | Reverse-chronological release log with commits, deployments, backups, verification. |
| [`development-log.md`](development-log.md) | log | Engineering journal: what was investigated/changed/tested, bugs found, follow-ups. |
| [`prompt-log.md`](prompt-log.md) | log | Owner requests/batches, the interpretation and where the outcome is recorded. |
| [`plans-index.md`](plans-index.md) | index | Plans/specs by date with status. |
| [`index.json`](index.json) | machine | Manifest of all context files and quick links for tooling. |

## Update protocol

Every task must leave the pool truthful:

- **During work:** append an entry to `development-log.md` (date, scope, changes, verification, lessons).
- **New owner request/batch:** append to `prompt-log.md`, add/link its plan in `plans-index.md`.
- **After deploy:** add a release entry to `changelog.md` with commit, deployment ID, bundle names, backup evidence, production checks and rollback image; refresh `current-state.md`.
- **New limitation/flake:** add to `known-issues.md`; remove or mark resolved when fixed.
- **Any UI change:** follow `ui-kit-rules.md` (shared UI Kit 2.0 primitives and tokens only).
- **Changed architecture/contract:** update `architecture.md` (and the relevant `docs/project/*` page + `docs/decisions.md`).
- **Keep `index.json` in sync** when files/entries change (`updatedAt`, entry list).
- Logs are append-only by convention; memory files are kept current. Never record secrets, tokens, keys, private wallet data or backup passphrases — hashes and file names only.
