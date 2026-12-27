> **ARCHIVED (2026-12-26): HISTORICAL, NOT CURRENT.** Этот документ сохранён для истории и может описывать удалённые модули/старую IA. Актуальное состояние — `docs/state/CURRENT.md`, правила — `AGENTS.md`, архив — `docs/archive/README.md`.

# First-time ERC-20 swap approval fix (ZEC → USDC) — 2026-12-19

**Goal:** unblock selling an ERC-20 token (observed on ZEC) when the wallet has balance but no router allowance, so the flow reaches `APPROVAL_REQUIRED` instead of failing at Kyber's build-time gas simulation.

## Root cause

- Production logs for attempts 21:35–21:39 UTC and 21:59 UTC: `Swap <id> build failed: SWAP_PROVIDER_ERROR`, provider message `estimate gas failed: execution reverted: TransferHelper: TRANSFER_FROM_FAILED`.
- On-chain check: wallet `0x3092…72e` held 0.929048748078 ZEC (order needed 0.0706–0.0757 ZEC), allowance of ZEC `0x1ba4…8eeb` to router `0x6131…37b5` was 0; POP allowance was max, which explains why POP sells had worked.
- `KyberSwapClient.buildRoute` sent `enableGasEstimation: true`; Kyber simulates `transferFrom` during gas estimation and fails on zero allowance before `SwapService.build` can evaluate allowance and enter the exact-approval flow.
- Read-only production-container probe: same ZEC→USDC route/build with `enableGasEstimation: false` returned HTTP 200/code 0/calldata 10,250 chars/gas 424248/gasUsd 0.00939686; with `true` returned HTTP 422/code 4227 `TRANSFER_FROM_FAILED`.

## Changes

- `apps/api/src/modules/swap/kyber-swap.client.ts`: send `enableGasEstimation: false` in route/build with comment explaining API-side simulation owns gas estimation.
- `apps/api/src/modules/swap/swap.service.ts`: ignore zero/invalid provider `gasUsd` at build and fall back to quoted order `gasUsd`, preserving the gas cap; missing gas estimates fall back to quote cost, while `ready` re-simulates and computes the buffered limit.
- `apps/api/src/modules/swap/kyber-swap.client.spec.ts`: assert `enableGasEstimation` is false in the build request body.
- `apps/api/test/swap.e2e.spec.ts`: cover provider omitting gas estimate for a first-time approval (`APPROVAL_REQUIRED`, null `gasLimit`, then `ready` yields 150000), zero provider `gasUsd` fallback for gas cap, and existing approval flow.

## Verification

- [x] Failing tests observed before implementation: Kyber client expected `false`, received `true`; zero provider gasUsd test expected >0, received 0.
- [x] `kyber-swap.client.spec.ts` 12/12; swap unit set 31/31.
- [x] Targeted `swap.e2e.spec.ts` 4/4 (first-time approval with missing provider gas, gas cap/zero fallback, full approval flow).
- [x] Full `swap.e2e.spec.ts`: 54/55; remaining failure `links a swap to selected close groups` is a pre-existing relation-row ordering mismatch in `closeGroupIds` (quote path untouched).
- [x] API typecheck/build green; Prettier/ESLint changed files clean.
- [x] Read-only external Kyber probe from production container confirms `enableGasEstimation:false` returns calldata.

## Rollout

- Pre-deploy encrypted backup: `nexter-2026-12-18T22-37-26-266Z.dump.enc` (119,488,030 bytes; dump SHA-256 `bca5dc53a7d27039f79912cc8ad88d8f95c8438563e6e23aeae3ae0f405a03b9`, encrypted SHA-256 `27f567ec2b06d28daff436d067b3f680576fc21c6a5273b0797ffc2ddb904cfb`; xz SHA-256 `80bdbdafcadebe905db41a6e7c76a64840c8c3e42063382325746c65027e1877`; `pg_restore --list` 646 entries / 94 TABLE DATA; round-trip matched).
- Code commit `d2ef8d8`; Railway deployment `36bfbed6-0b63-45e6-9ec8-aa43f06cbf9f` `SUCCESS`; production container contains `enableGasEstimation: false`; `/health`/`/ready` 200, `/ui-config.js` 200 `no-store` `true`, 66 migrations, web bundle unchanged `assets/index-DrIJ4lNU.js` / `assets/index-BXulWo4_.css`.
- Rollback image: `4d5c8bc2-965c-4a46-9359-7c6f26bb3352` (`fcee0e9`); no schema/data/ledger changes.
