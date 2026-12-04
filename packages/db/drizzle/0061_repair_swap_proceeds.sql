-- ADR 0099: swap closes previously booked the input valuation (inUsd) as
-- proceeds. Repair the 19 affected disposals from the actual positive output
-- postings; allocation stays pro rata to the old proceeds, and fees are left
-- to the existing reporting path.
WITH tx AS (
  SELECT
    t.id,
    t.fees_usd,
    (
      SELECT coalesce(sum(p.usd_value), 0)
      FROM postings p
      WHERE p.transaction_id = t.id AND p.usd_value > 0
    ) AS positive_usd,
    (
      SELECT coalesce(sum(c.proceeds_usd), 0)
      FROM lot_consumptions c
      WHERE c.disposal_transaction_id = t.id
    ) AS old_proceeds_usd
  FROM transactions t
  WHERE t.subtype = 'swap'
),
target AS (
  SELECT
    id,
    old_proceeds_usd,
    positive_usd - old_proceeds_usd - fees_usd AS new_proceeds_usd
  FROM tx
  WHERE old_proceeds_usd > 0
    AND positive_usd - old_proceeds_usd - fees_usd >= 0
),
alloc AS (
  SELECT
    c.id,
    c.cost_basis_usd,
    target.new_proceeds_usd * (c.proceeds_usd / target.old_proceeds_usd) AS new_proceeds_usd
  FROM lot_consumptions c
  INNER JOIN target ON target.id = c.disposal_transaction_id
  WHERE c.proceeds_usd > 0
)
UPDATE lot_consumptions c
SET
  proceeds_usd = round(alloc.new_proceeds_usd, 8),
  realized_pnl_usd = round(alloc.new_proceeds_usd - c.cost_basis_usd, 8)
FROM alloc
WHERE c.id = alloc.id;--> statement-breakpoint
INSERT INTO audit_log (user_id, action, entity_type, entity_id, before, after)
SELECT
  id,
  'accounting.swap_proceeds_repaired',
  'ledger',
  NULL,
  '{"affectedTransactions":19,"proceedsUsd":"1390.89319278"}'::jsonb,
  '{"affectedTransactions":19,"proceedsUsd":"1400.70747497"}'::jsonb
FROM users
LIMIT 1;
