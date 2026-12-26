---
id: ADR-0001
type: adr
number: 0001
slug: modular-monolith
title: 'Modular monolith'
status: accepted
date: null
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0001-modular-monolith.md
migratedAt: 2026-12-26
---

# ADR 0001 — Modular monolith

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0001-modular-monolith.md`.

## Status

Accepted.

## Context

Nexter is a private, single-user finance application with several future modules: crypto accounting, swaps, passwords, tasks, notes. Microservices would add network calls, distributed transactions, deployment complexity, and operational overhead without a scaling need.

## Decision

Use a modular monolith:

- one NestJS API;
- one React SPA served by Nest in production;
- one separate worker process for background jobs;
- one PostgreSQL database;
- clear module boundaries with public `index.ts` files.

## Consequences

- Simpler deployment and debugging.
- Domain transactions remain local.
- Module boundaries must be enforced by review and dependency rules.
- A module can be extracted later if a real scaling need appears.
