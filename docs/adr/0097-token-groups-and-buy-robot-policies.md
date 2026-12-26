---
id: ADR-0097
type: adr
number: 0097
slug: token-groups-and-buy-robot-policies
title: 'Token groups and buy/robot group policies'
status: accepted
date: 2026-12-01
owner: analyst-architect
supersedes: []
supersededBy: []
tags: []
source: docs/archive/legacy/adr/0097-token-groups-and-buy-robot-policies.md
migratedAt: 2026-12-26
---

# ADR 0097 — Token groups and buy/robot group policies

> Migrated 2026-12-26 from the legacy archive into the normalized ADR register; the decision text below is preserved as evidence (status normalized in frontmatter).
> Original: `docs/archive/legacy/adr/0097-token-groups-and-buy-robot-policies.md`.

Status: accepted. Phase 1A implemented and deployed 2026-12-01 (PR `adea012`,
deployment `4a97e3d1-77b9-4c3c-b0a3-cac7b8fe5c8e`, migration `0057`, bundle
`assets/index-B69ozdJB.js`). Phase 1B implemented 2026-12-01; deployment
pending explicit owner approval.

## Context

A token currently belongs to at most one watchlist group through
`watchlist.group_id`. The owner wants a token to appear in several groups (for
example, both `Избранное` and `Роботы`) without duplicating the token, and wants
to configure which group drives the `Купить` action and which group a paper
trading robot watches.

The existing column is also used by legacy features: the sandbox token selector
requires a token in the default `Избранное` group, and the swap checks use the
stored group. Removing or replacing the column in one step would change those
code paths and require a destructive migration.

## Decision

1. Add `watchlist_group_items` as a many-to-many membership table:
   `id`, `user_id`, `watchlist_id`, `group_id`, `created_at`, a unique index on
   `(watchlist_id, group_id)`, an index on `(user_id, group_id)` and an index on
   `watchlist_id`. All foreign keys cascade on delete. `user_id` is denormalized
   for owner-scoped membership queries and group counts; the service derives it
   from the watchlist row.
2. Keep `watchlist.group_id` as the **primary** group. Every API membership
   write mirrors the primary in `watchlist_group_items`; there is no database
   trigger, so reads (and the legacy update union) fall back to
   `[watchlist.group_id]` for unmirrored legacy/direct-DB rows. When
   `Избранное` is among the selected groups it is always the primary; otherwise
   the first selected group (or the still-selected current primary) is used.
   Legacy sandbox and swap checks keep reading the column, so they remain
   correct.
3. Add `token_settings` with `user_id` as the primary key, nullable
   `buy_group_id` and `robot_group_id` referencing `watchlist_groups`, and
   `created_at`/`updated_at`. A `null` value means "use the default `Избранное`
   group"; `on delete set null` gives the same fallback automatically when a
   configured group is deleted. Phase 1A only provisions the table — the
   settings service and UI are Phase 1B.
4. The buy policy remains a server-side authorization rule. The robot group is
   only a paper-trading allowlist. Neither setting can enable real-money
   execution.

## Migration

Migration `0057` is generated with Drizzle and then extended with the following
statements. This list follows the generated SQL order (which creates
`token_settings` before `watchlist_group_items`):

1. Create `token_settings`. Phase 1A only provisions the table; the buy/robot
   settings service and UI are Phase 1B.
2. Create `watchlist_group_items`.
3. Add the foreign keys for both tables; the generated SQL emits all FK
   `ALTER TABLE` statements after both `CREATE TABLE` statements.
4. Add the unique `(watchlist_id, group_id)` index, the `(user_id, group_id)`
   index and the `watchlist_id` index.
5. Backfill memberships from `watchlist.group_id IS NOT NULL` with
   `ON CONFLICT DO NOTHING`.
6. Attach rows with `watchlist.group_id IS NULL` to the user's default group
   when one exists, again with `ON CONFLICT DO NOTHING`.
7. Set `watchlist.group_id` to that default for the same rows, preserving the
   old default-group filter behavior for formerly unassigned tokens.
8. Grant `SELECT, INSERT, UPDATE, DELETE` on both new tables to `nexter_app`,
   following the existing migration grant style (guarded by a `pg_roles` check
   so environments without the role still migrate).

The migration does not drop or alter `watchlist.group_id` and does not touch
tokens, trade groups, bots, sandbox runs or ledger data. The journal and
Drizzle snapshots continue the existing chain.

## Rollback

```sql
DROP TABLE IF EXISTS "watchlist_group_items";
DROP TABLE IF EXISTS "token_settings";
```

The backfilled `watchlist.group_id` values remain, including the default
assignment for formerly unassigned rows, so the old code path keeps working and
no token, bot or ledger data is lost. This is the planned rollback; no table or
column holding financial data is affected.

Dropping the tables does **not** remove migration `0057` from
`drizzle.__drizzle_migrations`. A later `db:migrate` therefore treats `0057` as
already applied and will not recreate the tables. Rolling forward after this
rollback requires either deleting/reverting the `0057` journal row (with a
backup and owner approval) or shipping a new compensating migration with the
next number; do not renumber or edit an already-applied migration.

## Security

- The buy group is an authorization policy evaluated on the server. A client
  cannot widen it, and it never bypasses `swapEnabled`, TOTP, wallet
  allowlists, per-chain flags or the kill switch. Phase 1B must fail closed and
  continue to require `archived_at IS NULL`.
- The robot group only restricts paper trading; it never enables real money.
- Phase 1A membership writes reuse the existing watchlist endpoints
  (`POST /watchlist`, `POST /watchlist/from-contract`, `PATCH /watchlist/:id`,
  `DELETE /watchlist/groups/:id`) and write their audit rows in the same
  transaction; no new route is added. Every settings or membership mutation
  added in later phases must also write an audit record.
- No private keys, signing or exchange execution are added. No third-party
  analytics are added.

## Phase 1B implementation

Phase 1B (2026-12-01) is code-only: `token_settings` already exists from
migration `0057`, so there is no new migration.

- **Settings API.** `GET /settings/tokens` returns `{ buyGroupId, robotGroupId }`
  (both nullable); `PATCH /settings/tokens` is partial and requires at least one
  nullable field. A non-null id must reference an owned watchlist group; a
  foreign or missing group returns `404`. The upsert and the
  `settings.token_groups_updated` audit row (with before/after) share one
  transaction.
- **Effective group.** The effective buy/robot group is the configured owned
  group when set, otherwise the user's default `Избранное` group, otherwise
  `null`. Deleting a configured group nulls the FK via `on delete set null`,
  which falls back to the default; with no default group the policy fails
  closed.
- **Buy policy.** `POST /transactions` checks membership through
  `watchlist_group_items` inside the ledger transaction; a token must be an
  active (`archived_at IS NULL`) member of the effective buy group. The existing
  `TRADE_ASSET_NOT_ALLOWED` error is preserved, and its `details` carry
  `groupId`/`groupName`.
- **Robot policy.** Bot create/update resolves the effective robot group and
  checks each token's membership via the join table; existing bot tokens remain
  valid on update. `duplicateOfBotId` is create-only and owner-scoped: the
  source bot must exist, belong to the owner and not be archived, and its tokens
  are accepted even outside the current robot group. Missing tokens fail with
  `VALIDATION_ERROR` and `details` `{ missing, groupId, groupName }`.
- **UI.** Both Settings surfaces (`Настройки → Токены` and the robot-group
  selector on `Настройки → Роботы`) write the same `token_settings` row. There
  is no schema migration.

## Consequences

- Membership and group counts are read from the join table. Existing code that
  filters by `watchlist.group_id` continues to work through the primary group.
- The owner can put one token in several groups without duplicating it, and can
  later choose separate buy and robot groups.
- `watchlist.group_id` remains until a later cleanup; dropping it would be a
  separate destructive migration and ADR.
- Tokens that previously had no group are attached to the default group when the
  user already has one; without one those rows stay unmirrored and remain
  visible through the default-list read fallback. The legacy sandbox/swap
  filters read the column directly and may not see such unmirrored rows.
- Rollback is the two `DROP TABLE` statements above; the previous image reads
  the legacy column only.
