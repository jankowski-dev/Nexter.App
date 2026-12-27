-- ADR 0113: owner UI preferences. Additive only.
ALTER TABLE "finance_accounts" ADD COLUMN "include_in_capital" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "trade_groups" ADD COLUMN "hidden_at" timestamp with time zone;