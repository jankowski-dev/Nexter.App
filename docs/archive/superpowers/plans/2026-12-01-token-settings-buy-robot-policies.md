> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# Token settings and buy/robot policies (Phase 1B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the owner choose a buy group and a robot token group in Settings, and enforce both groups server-side with the default `Избранное` group as the backward-compatible fallback.

**Architecture:** The `token_settings` table already exists from migration `0057` (Phase 1A), so this phase is code-only: a token-settings service/API, effective-group resolution with default fallback, membership-based buy/robot policies, the bot duplicate exception, and two Settings UI surfaces that write the same row. No schema migration, no sandbox/swap/strategy change.

**Tech Stack:** TypeScript, NestJS/Fastify, Drizzle/PostgreSQL, Zod, React 19, TanStack Query/Router, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-token-groups-robot-stats-design.md` (Phase 1B sections 3, 7, 13).

**Scope:** Phase 1B only. Tokens-page action buttons and the shared bot dialog are Phase 2; robot stats and the stablecoin card are Phase 3.

## Global Constraints

- No schema migration. `token_settings` and `watchlist_group_items` already exist; `buy_group_id`/`robot_group_id` are nullable FKs with `on delete set null`.
- `null` means the default `Избранное` group. A configured group that is deleted reads back `null` via the FK.
- Buy/robot policies are server-side; a hidden button is never the guard.
- Existing bots keep their tokens when the robot group changes; only new selections must be in the configured group. Duplicating a bot keeps its source tokens.
- Every settings/policy mutation is audited; owner-scoped groups only; no secrets.
- UI copy is Russian; code identifiers/comments are English.
- No sandbox, Stage 3, swap, ledger or strategy behavior changes.
- Use `npx pnpm@10.20.0`; `format:check`, `lint`, `typecheck`, `test`, `build` pass before merge.

## Review Focus

1. With no `token_settings` row (or both IDs null), buy and robot behavior must be identical to Phase 1A: default `Избранное` membership, including existing tests.
2. A deleted configured group must fall back to default, not fail closed unexpectedly for the stable default group; if no default exists, fail closed.
3. The buy check must use membership rows, not `watchlist.group_id`; a token in the buy group only via the join table must pass.
4. Existing bots with out-of-group tokens must still update/work; a duplicate must preserve source tokens without weakening new manual selections.
5. Settings updates must reject foreign/missing group IDs and write `before`/`after` audit rows; both Settings pages must edit the same `token_settings` row.

## File Structure

- `packages/contracts/src/settings.ts` — `tokenSettingsSchema`, `updateTokenSettingsRequestSchema`.
- `packages/contracts/src/trading-bots.ts` — `duplicateOfBotId` on create.
- `apps/api/src/modules/settings/token-settings.service.ts` — get/update/effective group resolution.
- `apps/api/src/modules/settings/token-settings.controller.ts` — `GET/PATCH /settings/tokens`.
- `apps/api/src/modules/settings/settings.module.ts` — provider/controller wiring.
- `apps/api/src/modules/accounting/trade-policy.service.ts` — buy group membership check.
- `apps/api/src/modules/accounting/ledger.service.ts` — call the renamed buy check.
- `apps/api/src/modules/accounting/accounting.module.ts` — import `SettingsModule`.
- `apps/api/src/modules/trading-bots/trading-bots.service.ts` — robot group + duplicate tokens.
- `apps/api/src/modules/trading-bots/trading-bots.module.ts` — import `SettingsModule`.
- `apps/web/src/features/settings/tokens-settings-page.tsx` — both group selectors.
- `apps/web/src/features/settings/bots-settings-page.tsx` — robot group selector + link.
- `apps/web/src/features/settings/use-settings.ts` — token-settings query/mutation hooks.
- `apps/web/src/features/settings/settings-page.tsx` — `Токены` nav card.
- `apps/web/src/app/router.tsx` — `/settings/tokens` route.
- `apps/web/src/features/testing/testing-page.tsx` — robot group token list + duplicate payload.
- `apps/web/src/lib/api.ts` — fetch/update token settings.
- `apps/web/src/lib/error-messages.ts` — generic buy-group error copy.
- `docs/adr/0097-token-groups-and-buy-robot-policies.md`, `docs/decisions.md`,
  `docs/project/api.md`, `docs/project/data-model.md`, `docs/project/trading-bots.md`.
- `apps/api/test/token-settings.e2e.spec.ts` — API/e2e coverage.
- `apps/web/src/features/settings/tokens-settings-page.test.tsx` / `apps/e2e/tests/token-settings.spec.ts`.

---

### Task 1: Token settings service and API

**Files:**

- Modify: `packages/contracts/src/settings.ts`
- Create: `apps/api/src/modules/settings/token-settings.service.ts`
- Create: `apps/api/src/modules/settings/token-settings.controller.ts`
- Modify: `apps/api/src/modules/settings/settings.module.ts`
- Create: `apps/api/test/token-settings.e2e.spec.ts`

**Interfaces:**

- Produces:
  - `tokenSettingsSchema = z.object({ buyGroupId: z.uuid().nullable(), robotGroupId: z.uuid().nullable() })`.
  - `updateTokenSettingsRequestSchema` with optional nullable IDs and at least one field.
  - `TokenSettingsService.get(userId): Promise<TokenSettings>`.
  - `TokenSettingsService.update(userId, input, meta): Promise<TokenSettings>`.
  - `TokenSettingsService.effectiveBuyGroup(userId, executor?): Promise<{ id: string; name: string } | null>`.
  - `TokenSettingsService.effectiveRobotGroup(userId, executor?): Promise<{ id: string; name: string } | null>`.

- [ ] **Step 1: Write the failing API tests**

In `apps/api/test/token-settings.e2e.spec.ts`, use the `app`/`db`/`setupOwner`/`csrfFrom` setup from `apps/api/test/phase5.e2e.spec.ts`. Cover:

```ts
it('returns nulls before the owner configures groups', async () => {
  const agent = request.agent(app.getHttpServer());
  const owner = await setupOwner(agent);
  const settings = await agent.get('/api/v1/settings/tokens').expect(200);
  expect(settings.body).toEqual({ buyGroupId: null, robotGroupId: null });
});

it('saves owner-scoped groups and rejects foreign groups', async () => {
  const agent = request.agent(app.getHttpServer());
  const owner = await setupOwner(agent);
  const groups = await agent.get('/api/v1/watchlist/groups').expect(200);
  const custom = await agent
    .post('/api/v1/watchlist/groups')
    .set('x-csrf-token', owner.csrf)
    .send({ name: 'Роботы' })
    .expect(201);

  const saved = await agent
    .patch('/api/v1/settings/tokens')
    .set('x-csrf-token', owner.csrf)
    .send({ buyGroupId: custom.body.id, robotGroupId: custom.body.id })
    .expect(200);
  expect(saved.body).toEqual({ buyGroupId: custom.body.id, robotGroupId: custom.body.id });

  await agent
    .patch('/api/v1/settings/tokens')
    .set('x-csrf-token', owner.csrf)
    .send({ buyGroupId: '00000000-0000-4000-8000-000000000000' })
    .expect(404);

  await agent.patch('/api/v1/settings/tokens').set('x-csrf-token', owner.csrf).send({}).expect(400);
});

it('falls back to null after the configured group is deleted', async () => {
  const agent = request.agent(app.getHttpServer());
  const owner = await setupOwner(agent);
  const custom = await agent
    .post('/api/v1/watchlist/groups')
    .set('x-csrf-token', owner.csrf)
    .send({ name: 'Роботы' })
    .expect(201);
  await agent
    .patch('/api/v1/settings/tokens')
    .set('x-csrf-token', owner.csrf)
    .send({ robotGroupId: custom.body.id })
    .expect(200);
  await agent
    .delete(`/api/v1/watchlist/groups/${custom.body.id}`)
    .set('x-csrf-token', owner.csrf)
    .expect(204);

  const after = await agent.get('/api/v1/settings/tokens').expect(200);
  expect(after.body.robotGroupId).toBeNull();
});
```

Also assert the audit action `settings.token_groups_updated` contains before/after IDs (query `/audit-log?action=settings.token_groups_updated`).

- [ ] **Step 2: Run the tests to verify they fail**

Run with a temp Postgres (see the test DB block at the end):

```bash
NEXTER_TEST_DB=1 SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= DATABASE_URL="postgres://postgres@127.0.0.1:55533/nexter_test" npx pnpm@10.20.0 --filter @nexter/api exec vitest run test/token-settings.e2e.spec.ts
```

Expected: FAIL with 404/401 because the endpoints do not exist.

- [ ] **Step 3: Add contracts and the service**

Contracts:

```ts
export const tokenSettingsSchema = z.object({
  buyGroupId: z.uuid().nullable(),
  robotGroupId: z.uuid().nullable(),
});
export const updateTokenSettingsRequestSchema = z
  .object({
    buyGroupId: z.uuid().nullable().optional(),
    robotGroupId: z.uuid().nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');
export type TokenSettings = z.infer<typeof tokenSettingsSchema>;
export type UpdateTokenSettingsRequest = z.infer<typeof updateTokenSettingsRequestSchema>;
```

Service:

- `get` selects `token_settings` by `userId`; returns nulls when no row.
- `update` validates each non-null ID with a user-scoped `watchlist_groups` query (404 on missing/foreign), reads `before`, upserts the row in a transaction, writes `settings.token_groups_updated` with before/after and meta, returns `get`.
- `effectiveBuyGroup`/`effectiveRobotGroup` load the row; if a configured ID exists and is still an owned group, return `{ id, name }`; otherwise select the user's `is_default = true` group; return null if none. Both accept an optional `DbExecutor` for use inside the ledger transaction.

Controller:

```ts
@ApiTags('settings')
@Controller('settings/tokens')
export class TokenSettingsController {
  @Get()
  get(@CurrentAuth() auth: AuthContext): Promise<TokenSettings> { ... }
  @Patch()
  update(@CurrentAuth() auth, @Body(new ZodValidationPipe(updateTokenSettingsRequestSchema)) body, @Req() request): Promise<TokenSettings> { ... }
}
```

Register the controller/provider in `settings.module.ts` and export `TokenSettingsService`.

- [ ] **Step 4: Run the tests to verify they pass**

Run the same command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/settings.ts apps/api/src/modules/settings apps/api/test/token-settings.e2e.spec.ts
git commit -m "feat(api): add token settings for buy and robot groups"
```

---

### Task 2: Buy policy uses the configured group

**Files:**

- Modify: `apps/api/src/modules/accounting/trade-policy.service.ts`
- Modify: `apps/api/src/modules/accounting/ledger.service.ts`
- Modify: `apps/api/src/modules/accounting/accounting.module.ts`
- Modify: `apps/web/src/lib/error-messages.ts`
- Modify: `apps/api/test/token-settings.e2e.spec.ts`

**Interfaces:**

- Consumes: `TokenSettingsService.effectiveBuyGroup`.
- Produces: `TradePolicyService.assertBuyAssetAllowed(userId, assetId, executor?)`.

- [ ] **Step 1: Write failing buy-policy tests**

Add to `token-settings.e2e.spec.ts`:

- Create a custom buy group, add an asset to it via `POST /watchlist { groupIds: [buyGroup] }`, set `buyGroupId`, then `POST /transactions` buy succeeds.
- An asset only in another group is rejected with `TRADE_ASSET_NOT_ALLOWED`; details include the buy group.
- With `buyGroupId: null`, an asset in the default group still succeeds (old behavior).
- After deleting the buy group, the setting reads null and the default group policy applies.

Use the transaction body from `apps/api/test/accounting.e2e.spec.ts` buy cases (account, base asset, quote asset, amount, quoteAmount).

- [ ] **Step 2: Run the tests to verify they fail**

Run the same e2e command. Expected: FAIL on the custom buy group (old code requires default).

- [ ] **Step 3: Implement the membership check**

In `TradePolicyService`:

```ts
async assertBuyAssetAllowed(userId: string, assetId: string, executor: DbExecutor = this.db): Promise<void> {
  const group = await this.tokenSettings.effectiveBuyGroup(userId, executor);
  if (!group) {
    throw new ForbiddenException({ code: 'TRADE_ASSET_NOT_ALLOWED', message: 'No buy group is available', details: { assetId } });
  }
  const [entry] = await executor
    .select({ id: watchlist.id })
    .from(watchlist)
    .innerJoin(watchlistGroupItems, eq(watchlistGroupItems.watchlistId, watchlist.id))
    .where(and(
      eq(watchlist.userId, userId),
      eq(watchlist.assetId, assetId),
      isNull(watchlist.archivedAt),
      eq(watchlistGroupItems.groupId, group.id),
    ))
    .limit(1);
  if (!entry) {
    throw new ForbiddenException({
      code: 'TRADE_ASSET_NOT_ALLOWED',
      message: 'Buying is allowed only for assets in the configured buy group',
      details: { assetId, groupId: group.id, groupName: group.name },
    });
  }
}
```

Inject `TokenSettingsService`; import `watchlistGroupItems`; add `SettingsModule` to `AccountingModule`. Replace the `assertBuyAssetInDefaultGroup` call in `ledger.service.ts` with `assertBuyAssetAllowed`.

Update the web copy to `Покупка доступна только для токенов из разрешённой группы.` (the API details may carry the group name; do not hardcode «Избранное»).

- [ ] **Step 4: Run the tests to verify they pass**

Run the same focused spec plus `test/accounting.e2e.spec.ts`. Expected: PASS; old default-group cases unchanged.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/modules/accounting apps/web/src/lib/error-messages.ts apps/api/test/token-settings.e2e.spec.ts
git commit -m "feat(api): enforce the configured buy group"
```

---

### Task 3: Robot group policy and duplicate exception

**Files:**

- Modify: `packages/contracts/src/trading-bots.ts`
- Modify: `apps/api/src/modules/trading-bots/trading-bots.service.ts`
- Modify: `apps/api/src/modules/trading-bots/trading-bots.module.ts`
- Modify: `apps/web/src/features/testing/testing-page.tsx`
- Modify: `apps/api/test/token-settings.e2e.spec.ts`

**Interfaces:**

- Consumes: `TokenSettingsService.effectiveRobotGroup`.
- Produces:
  - `BotCreateRequest.duplicateOfBotId?: string`.
  - `assertTokens(userId, assetIds, existingBotId?, duplicateOfBotId?)`.
  - The bot dialog lists the effective robot group; the duplicate request carries `duplicateOfBotId`.

- [ ] **Step 1: Write failing robot-policy tests**

Add to `token-settings.e2e.spec.ts`:

- Set `robotGroupId` to a custom `Роботы` group; create a bot with an asset in that group succeeds.
- Create with an asset only in default is rejected with `VALIDATION_ERROR` and details containing the robot group.
- Create a bot first (default fallback), then set a narrower robot group; update the existing bot with its old token still succeeds.
- Duplicate: create a source bot with a token outside the new robot group, then create a copy with `duplicateOfBotId` and the same token; it succeeds. Omitting `duplicateOfBotId` with the same token is rejected.
- Delete the robot group; creation falls back to default.

Use the bot create body from `apps/api/test/phase5.e2e.spec.ts` / bot tests.

- [ ] **Step 2: Run the tests to verify they fail**

Run the same e2e command. Expected: FAIL because the robot group and duplicate field do not exist.

- [ ] **Step 3: Implement the robot policy and duplicate**

- Add `duplicateOfBotId: z.uuid().optional()` to `botCreateRequestSchema`.
- Inject `TokenSettingsService` into `TradingBotsService`; add `SettingsModule` to `TradingBotsModule`.
- In `assertTokens`:
  - `const group = await this.tokenSettings.effectiveRobotGroup(userId);`
  - Query `watchlist` joined to `watchlistGroupItems` for `assetIds` and `group.id`; collect found.
  - Existing bot tokens (update) remain found.
  - If `duplicateOfBotId`, validate the source bot belongs to the user and is not archived; load its `bot_tokens` and add those asset IDs to found.
  - Missing → `BadRequestException` with `VALIDATION_ERROR`, details `{ missing, groupId, groupName }`.
- `createBot` passes `undefined, input.duplicateOfBotId` to `assertTokens`.
- The web `testing-page`:
  - Use `useTokenSettings`; `const robotGroupId = tokenSettings.data?.robotGroupId ?? defaultGroup?.id`; `const robotGroup = groups.find(...)`.
  - `fetchWatchlist` query uses `robotGroupId`; heading and empty state use `robotGroup?.name ?? 'Избранное'`.
  - Add `duplicateOfBotId` state; set it in `openDuplicateBot`, clear in `openCreateBot`/`openEditBot`; include it in the create payload (not the update payload).
  - Mark `editingTokens` not in the robot group with a small `Badge` `вне группы` (optional but useful).
- Do not extract the shared `BotDialog`; that is Phase 2.

- [ ] **Step 4: Run the tests to verify they pass**

Run the focused e2e plus `test/phase5.e2e.spec.ts` (bot flow) and `apps/web` typecheck. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/trading-bots.ts apps/api/src/modules/trading-bots apps/web/src/features/testing/testing-page.tsx apps/api/test/token-settings.e2e.spec.ts
git commit -m "feat(api): enforce the configured robot group"
```

---

### Task 4: Settings UI for buy and robot groups

**Files:**

- Create: `apps/web/src/features/settings/tokens-settings-page.tsx`
- Create: `apps/web/src/features/settings/tokens-settings-page.test.tsx`
- Modify: `apps/web/src/features/settings/bots-settings-page.tsx`
- Modify: `apps/web/src/features/settings/use-settings.ts`
- Modify: `apps/web/src/features/settings/settings-page.tsx`
- Modify: `apps/web/src/app/router.tsx`
- Modify: `apps/web/src/lib/api.ts`
- Modify: `apps/e2e/tests/token-settings.spec.ts` (create if absent)

**Interfaces:**

- Consumes: `/settings/tokens`, `fetchWatchlistGroups`.
- Produces: `useTokenSettings`, `useUpdateTokenSettings`; `TokensSettingsPage`; `BotsSettingsPage` robot group selector.

- [ ] **Step 1: Write failing web/e2e tests**

- A pure helper `groupSelectOptions(groups, selectedId)` returns the groups plus a `По умолчанию (Избранное)` option for null; test it with `renderToStaticMarkup`/Vitest.
- Playwright: open `/settings/tokens`, select `Роботы` for buy and `Наблюдение` for robots, save, reload, assert both values persist. Open `/settings/bots`, assert the robot group shows `Наблюдение`; change it, save, reload.
- Playwright: open the bot dialog, assert its token heading uses the configured robot group name.

- [ ] **Step 2: Run the tests to verify they fail**

Run the focused web test/typecheck and the Playwright spec. Expected: FAIL because the page/route/hooks do not exist.

- [ ] **Step 3: Implement the API client and hooks**

- `lib/api.ts`: `fetchTokenSettings()` → `GET /settings/tokens`; `updateTokenSettings(body)` → `PATCH /settings/tokens`; schemas from contracts.
- `use-settings.ts`:
  - `useTokenSettings()` query key `['token-settings']`, 60s stale.
  - `useUpdateTokenSettings()` mutation sets the query cache and invalidates `['token-settings']`; optionally invalidate `['watchlist-groups']`/`['trading-bot-tokens']` when a group changes.

- [ ] **Step 4: Build the Settings pages**

- `TokensSettingsPage`:
  - `SettingsPageShell` title `Токены`, description about buy/robot permissions.
  - `SettingsCard` with two `<Select>` fields: `Группа для покупки` and `Группа для роботов`; option `По умолчанию (Избранное)` for null; hint text.
  - One `SettingsSaveBar`; loading/error states; save maps `''` to null.
- `BotsSettingsPage`:
  - Add a `SettingsCard` `Группа токенов для роботов` with the same select and a local save button/status, writing the same `token_settings.robotGroupId`.
  - Add a link to `/settings/tokens`; keep the existing bot defaults save bar.
- `settings-page.tsx`: add a `Токены` nav card (`to="/settings/tokens"`, icon `watchlist`, tone `sky`).
- `router.tsx`: add `tokensSettingsRoute` path `/settings/tokens`, component `TokensSettingsPage`, add to the route tree.

- [ ] **Step 5: Run web tests/typecheck**

```bash
npx pnpm@10.20.0 --filter @nexter/contracts build
npx pnpm@10.20.0 --filter @nexter/web exec vitest run src/features/settings/tokens-settings-page.test.tsx
npx pnpm@10.20.0 --filter @nexter/web typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/features/settings apps/web/src/app/router.tsx apps/web/src/lib/api.ts apps/e2e/tests/token-settings.spec.ts
git commit -m "feat(web): configure buy and robot token groups"
```

---

### Task 5: Docs and full verification

**Files:**

- Modify: `docs/adr/0097-token-groups-and-buy-robot-policies.md`
- Modify: `docs/decisions.md`
- Modify: `docs/project/api.md`
- Modify: `docs/project/data-model.md`
- Modify: `docs/project/trading-bots.md`
- Modify: `docs/project/README.md` only if the current-state line is being updated; deploy metadata later.

- [ ] **Step 1: Update the docs**

- ADR 0097: Phase 1B implementation; effective buy/robot group with default fallback; membership checks; duplicate exception; settings audit; no migration.
- `docs/decisions.md`: entry `Token settings for buy/robot groups (2026-12-01, no migration; deployment pending)`.
- `docs/project/api.md`: `GET/PATCH /settings/tokens`; buy policy; robot group; duplicate field.
- `docs/project/data-model.md`: `token_settings` active columns/FKs; default fallback.
- `docs/project/trading-bots.md`: robot token group, existing-token and duplicate rules.

- [ ] **Step 2: Run the full checks**

Start a temp Postgres on 55533, `db:migrate`, `db:provision-app` if needed, then:

```bash
NEXTER_TEST_DB=1 SETUP_TOKEN=test-setup-token AUTH_ENCRYPTION_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= DATABASE_URL="postgres://postgres@127.0.0.1:55533/nexter_test" npx pnpm@10.20.0 test
npx pnpm@10.20.0 format:check
npx pnpm@10.20.0 lint
npx pnpm@10.20.0 --filter @nexter/contracts build
npx pnpm@10.20.0 typecheck
npx pnpm@10.20.0 build
```

Also run the default Playwright `token-settings` + `token-groups` specs; note the test DB/mock RPC config. Expected: all pass.

- [ ] **Step 3: Commit**

```bash
git add docs/adr/0097-token-groups-and-buy-robot-policies.md docs/decisions.md docs/project
git commit -m "docs: document token settings and buy/robot policies"
```

- [ ] **Step 4: Push and open the Phase 1B PR (controller after review)**

Do not push/merge/deploy from the implementation tasks. The controller runs the final review, rebases on `main`, opens the PR and asks for owner approval. No schema migration; deploy is code-only but still needs the encrypted backup/rollback gate.

---

## Self-Review

- **Spec coverage:** Phase 1B covers the token settings API/UI, buy policy, robot policy, existing-bot/duplicate compatibility and docs. Phase 2/3 are explicitly out of scope.
- **Step scan:** Each task has failing tests, a failing run, exact signatures/endpoints, passing tests and a commit. Doc changes are in Task 5.
- **Type consistency:** `TokenSettings` has nullable `buyGroupId`/`robotGroupId`; effective helpers return `{ id, name } | null`; `assertBuyAssetAllowed` consumes the effective buy group; `assertTokens` consumes the effective robot group and optional `duplicateOfBotId`; the settings hook writes the same contract.
- **Review Focus:** the five risks each have tests: null/default fallback, deleted-group fallback, membership (not `group_id`) buy check, existing/duplicate bot tokens, owner-scoped settings/audit.
- **Proportion:** the plan pins the API, policy and UI interfaces without transcribing full component/service bodies.
