-- ADR 0101: server-side swap intent reconciler. Additive only.
ALTER TABLE swap_orders ADD COLUMN built_block_number integer;
ALTER TABLE swap_orders ADD COLUMN reconciliation_state text NOT NULL DEFAULT 'LEGACY';
ALTER TABLE swap_orders ADD COLUMN reconciliation_checked_at timestamptz;
ALTER TABLE swap_orders ADD COLUMN reconciliation_error text;
ALTER TABLE swap_orders ADD COLUMN matched_by text;
ALTER TABLE swap_orders ADD COLUMN reconciliation_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE swap_orders ADD COLUMN manually_settled_at timestamptz;
ALTER TABLE swap_orders ADD COLUMN manual_transaction_id uuid REFERENCES transactions(id) ON DELETE SET NULL;
ALTER TABLE swap_orders ALTER COLUMN reconciliation_state SET DEFAULT 'PENDING';

CREATE TABLE swap_order_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES swap_orders(id) ON DELETE CASCADE,
  tx_hash text NOT NULL,
  transfer_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  match_type text NOT NULL,
  confidence numeric(5, 2),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT swap_order_evidence_order_tx_unique UNIQUE (order_id, tx_hash)
);
CREATE INDEX swap_order_evidence_order_idx ON swap_order_evidence (order_id);

CREATE TABLE swap_accounting_repairs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES swap_orders(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'PENDING',
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  last_attempt_at timestamptz,
  blocked_by_order_id uuid REFERENCES swap_orders(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX swap_accounting_repairs_due_idx ON swap_accounting_repairs (status, next_attempt_at);

CREATE TABLE indexed_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chain text NOT NULL,
  tx_hash text NOT NULL,
  block_number integer NOT NULL,
  block_hash text,
  from_address text NOT NULL,
  to_address text,
  value numeric(78, 0) NOT NULL DEFAULT 0,
  input text,
  status boolean,
  gas_used numeric(78, 0),
  effective_gas_price numeric(78, 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT indexed_transactions_chain_tx_unique UNIQUE (chain, tx_hash)
);
CREATE INDEX indexed_transactions_chain_block_idx ON indexed_transactions (chain, block_number);
CREATE INDEX indexed_transactions_from_idx ON indexed_transactions (chain, from_address);

ALTER TABLE watched_addresses ADD COLUMN last_indexed_at timestamptz;
ALTER TABLE watched_addresses ADD COLUMN last_indexed_block_hash text;
ALTER TABLE watched_addresses ADD COLUMN last_index_error text;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexter_app') THEN
    GRANT SELECT, INSERT, UPDATE ON swap_order_evidence, swap_accounting_repairs, indexed_transactions TO nexter_app;
    REVOKE DELETE ON swap_order_evidence, swap_accounting_repairs, indexed_transactions FROM nexter_app;
  END IF;
END
$$;
