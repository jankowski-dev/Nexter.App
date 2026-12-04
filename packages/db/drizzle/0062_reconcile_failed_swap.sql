-- ADR 0100: a USDC -> POP buy could not be accounted because the ledger was
-- missing the XNY -> USDC swap that funded it. That swap was broadcast as
-- 0x39b51fae3b411e9fc76c3d00eec88f741d1ea306aa2f4726febcc562c0dd51dc and
-- confirmed at block 137366899, but the in-app order was marked FAILED with
-- calldata_mismatch before the tracker read the receipt. The on-chain transfer
-- logs prove 16236 XNY left the wallet and 63979386024386490174 base units of
-- USDC arrived, so restore the order to CONFIRMED and let the swap tracker
-- account it normally. The gas fee is left unset because the BNB wallet already
-- reflects that spend; adding it here would double-count the missing BNB top-up.
WITH target AS (
  SELECT id, user_id, tx_hash
  FROM swap_orders
  WHERE id = 'c0a45b56-f53d-4ec1-b2a0-52351afce458'
    AND status = 'FAILED'
),
updated AS (
  UPDATE swap_orders o
  SET
    status = 'CONFIRMED',
    block_number = 137366899,
    confirmed_at = timestamptz '2026-12-04 10:56:55+00',
    executed_amount_in = 16236.000000000000000000,
    executed_amount_out = 63.979386024386490174,
    errors = '[]'::jsonb,
    updated_at = now()
  FROM target
  WHERE o.id = target.id
  RETURNING o.id, o.user_id, o.tx_hash
),
reconciled_event AS (
  INSERT INTO swap_events (order_id, type, payload)
  SELECT
    id,
    'confirmed',
    jsonb_build_object(
      'reconciled', true,
      'reason', 'onchain_transfer_after_calldata_mismatch',
      'txHash', tx_hash,
      'blockNumber', 137366899,
      'executedAmountIn', '16236.000000000000000000',
      'executedAmountOut', '63.979386024386490174'
    )
  FROM updated
)
INSERT INTO audit_log (user_id, action, entity_type, entity_id, before, after)
SELECT
  user_id,
  'swap.order_reconciled',
  'swap_order',
  id::text,
  jsonb_build_object(
    'status', 'FAILED',
    'reason', 'calldata_mismatch',
    'txHash', tx_hash
  ),
  jsonb_build_object(
    'status', 'CONFIRMED',
    'txHash', tx_hash,
    'blockNumber', 137366899,
    'executedAmountIn', '16236.000000000000000000',
    'executedAmountOut', '63.979386024386490174',
    'source', 'onchain_transfer_evidence'
  )
FROM updated;
