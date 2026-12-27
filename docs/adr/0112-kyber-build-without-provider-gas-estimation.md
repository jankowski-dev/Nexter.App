# ADR 0112 — Kyber route build without provider gas estimation

- Status: accepted, 2026-12-19 (deployed as `d2ef8d8` / `36bfbed6-0b63-45e6-9ec8-aa43f06cbf9f`).
- Related: ADR 0010 (exact approvals, `APPROVAL_REQUIRED` for first-time ERC-20 input), ADR 0092
  (buffered gas limit).

## Context

On 2026-12-18 around 21:35–21:39 UTC the owner tried to close part of the ZEC position
(0.075 ZEC, and full remaining 0.075676782983226238 ZEC, plus a 0.070623922810007580 ZEC attempt)
to USDC on BSC. Quotes succeeded, but every `POST /api/v1/swap/build` failed with HTTP 503
`SWAP_PROVIDER_ERROR` and the UI showed «Провайдер не смог собрать транзакцию для этого маршрута».
The cancelled orders were `8af11fc2…`, `b2ce7c97…`, `a015cd6a…`, `e8fe1585…`, `dabed255…`.

Production API logs showed every failure had the same provider cause:

```text
Swap <id> build failed: SWAP_PROVIDER_ERROR
estimate gas failed: execution reverted: TransferHelper: TRANSFER_FROM_FAILED
```

Read-only production diagnostics:

- wallet `0x309229cdd35116f3f7e07b51e7a967d3ecd9872e` held 0.929048748078 ZEC on BSC, so balance
  was sufficient;
- ZEC (`0x1ba42e5193dfa8b03d15dd1b86a3113bbbef8eeb`) allowance to the Kyber router
  (`0x6131b5fae19ea4f9d964eac0408e4408b66337b5`) was `0`;
- for comparison, POP had unlimited allowance, which is why earlier POP sells built normally;
- `token_approvals` had no rows for this wallet/token.

`KyberSwapClient.buildRoute` sent `enableGasEstimation: true`. Kyber's `route/build` then simulates
the route with `eth_estimateGas`; for an ERC-20 without router allowance, `transferFrom` reverts with
`TransferHelper: TRANSFER_FROM_FAILED` (HTTP 422 / code 4227). `SwapService.build` called the
provider before its own balance/allowance checks, so the request failed before it could set
`APPROVAL_REQUIRED` and offer the exact approval flow required by ADR 0010.

A read-only probe from the production container against the Kyber gateway for the same ZEC → USDC
route confirmed the behaviour:

- `enableGasEstimation: false` → HTTP 200, code 0, calldata 10,250 chars, `gas=424248`,
  `gasUsd=0.009396862407355744`, `amountOut=50557700768953310115`;
- `enableGasEstimation: true` → HTTP 422, code 4227,
  `estimate gas failed: execution reverted: TransferHelper: TRANSFER_FROM_FAILED`.

## Decision

1. `KyberSwapClient.buildRoute` sends `enableGasEstimation: false`. The API owns balance/allowance
   checks, transaction simulation and gas estimation through its configured RPC.
2. In `SwapService.build`, a provider `gasUsd` that is zero/invalid is ignored in favor of the
   quoted order `gasUsd`; the configured gas-cost cap is still enforced. Missing estimates fall back
   to the existing quote gas cost, and `ready` always re-simulates and computes the buffered gas
   limit before signing.
3. All existing safety gates remain unchanged: exact ERC-20 approval amount, router/executor/selector
   and wallet allowlists, calldata decode/validation, recipient/minOut/deadline checks, simulation
   before a non-approval build, simulation in `ready` after approval, step-up TOTP, kill switch and
   gas/impact limits.

## Flow after the change

- First-time ERC-20 sell (e.g. ZEC): quote succeeds; build stores validated calldata and returns
  `APPROVAL_REQUIRED` with `allowance=0`; the UI prepares and sends the exact approval transaction
  in the wallet; after the approval receipt it calls `ready`, which re-checks allowance and
  simulates/estimates gas with the API RPC; the wallet then signs the swap.
- Already-approved tokens and native-input buys continue through `BUILT` with API-side simulation
  and the buffered gas limit.

## Evidence

- Code: commit `d2ef8d8` — `apps/api/src/modules/swap/kyber-swap.client.ts`,
  `apps/api/src/modules/swap/swap.service.ts`.
- Tests: `kyber-swap.client.spec.ts` asserts `enableGasEstimation: false` (12/12); targeted
  `swap.e2e.spec.ts` cases for first-time ERC-20 approval with missing provider gas, gas cap with
  zero provider `gasUsd`, and approval flow (4 passed); swap unit set 31/31.
- Full `swap.e2e.spec.ts` ran 54/55 passed with pre-existing unrelated ordering mismatch in
  `links a swap to selected close groups` (`closeGroupIds` relation row order); it is not caused by
  this change and the quote path was untouched.
- Production deployment `36bfbed6-0b63-45e6-9ec8-aa43f06cbf9f` reached `SUCCESS`; container
  `apps/api/dist/modules/swap/kyber-swap.client.js` contains `enableGasEstimation: false`, `/health`
  and `/ready` 200, `/ui-config.js` 200 `no-store` `true`, 66 migrations, web bundle unchanged
  (`assets/index-DrIJ4lNU.js` / `assets/index-BXulWo4_.css`).
- Pre-deploy encrypted backup: `nexter-2026-12-18T22-37-26-266Z.dump.enc` (119,488,030 bytes; dump
  SHA-256 `bca5dc53a7d27039f79912cc8ad88d8f95c8438563e6e23aeae3ae0f405a03b9`, encrypted SHA-256
  `27f567ec2b06d28daff436d067b3f680576fc21c6a5273b0797ffc2ddb904cfb`; xz SHA-256
  `80bdbdafcadebe905db41a6e7c76a64840c8c3e42063382325746c65027e1877`; `pg_restore --list` 646
  entries / 94 TABLE DATA; round-trip decrypt matched). No database or chain state was changed.

## Rollback

Redeploy previous image `4d5c8bc2-965c-4a46-9359-7c6f26bb3352` (`fcee0e9`). There is no migration or
data repair; failed ZEC orders remain `CANCELLED`. Reverting the code alone would re-break
first-time ERC-20 approvals, so rollback is only for unrelated regressions.
