---
id: ADR-0052
type: adr
number: 0052
slug: read-only-system-status
title: 'Read-only system status'
status: accepted
date: 2026-11-15
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0052-read-only-system-status.md
migratedAt: 2026-12-26
---

# ADR 0052 — Read-only system status

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0052-read-only-system-status.md`.

## Status

Accepted for UI-61/W3 on 2026-11-15. No migration.

## Context

Background services only logged failures to pino. Quote refresh, the transfer indexer, the swap tracker, snapshots and bot ticks had no owner-visible health signal. The worker is an empty pg-boss process, and `GET /health`/`/ready` only prove the API and database are alive.

## Decision

Add an owner-only `GET /api/v1/settings/system-status` and a `Настройки → Система` page.

The response contains:

- database latency;
- feature flags and intervals without secrets;
- quote coverage, stale count, last fetch and source distribution;
- running/stale bots, last tick and 24h error count;
- active, unaccounted, stuck and recently failed swaps;
- external provider calls/errors/p95/last status for 24h;
- last portfolio snapshot;
- latest reconciliation run and issue count;
- indexer address counts, last block/update and transfer counts;
- warnings for missing/stale quotes, stale bots, unaccounted/stuck swaps, failed reconciliation, disabled reconciliation and provider errors.

Implementation: `apps/api/src/modules/system`, owner-authenticated controller at `settings/system-status`, contract `packages/contracts/src/system.ts`, UI `features/settings/system-status-page.tsx`.

No table or background-service changes are required. Missing persisted job telemetry is returned indirectly from the data each job writes; a `job_runs` table remains a future enhancement.

## Consequences

- The owner can distinguish “API is down” from “quotes are stale”, “indexer is behind”, “swap tracker has unaccounted orders” or “Kyber is rate-limited”.
- The endpoint is read-only and never returns RPC URLs, API keys or raw provider bodies.
- The page polls every 30 seconds and has a manual refresh.
- If a job has never produced data, the field is `null` rather than a fabricated success.
- The empty pg-boss worker is not exposed as a fake queue; indexer/swap status comes from their own tables.

## Verification

- API e2e checks owner-only access, response shape and absence of secret strings.
- `format:check`, `typecheck`, `lint`, web tests, API tests and build pass.
- No migration.

## Production release (2026-11-15)

Production release on 2026-11-15: PR #150 merged as `bc713d9d`, deployment `d54fc068-2f6f-4463-9c62-8d69fb809c64`, bundle `assets/index-DYL4XPtC.js`, `/health` and `/ready` 200. No migration.
