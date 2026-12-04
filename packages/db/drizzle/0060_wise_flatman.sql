-- Verified production counts from the 2026-12-03 pre-drop backup: 6 legacy replays, 6 live runs.
INSERT INTO "audit_log" ("user_id", "action", "entity_type", "entity_id", "before", "after")
SELECT "id", 'sandbox.legacy_cleanup', 'sandbox', NULL,
  '{"legacyReplays":6,"liveRuns":6}'::jsonb,
  '{"legacyReplays":0,"liveRuns":0,"droppedLiveTables":["sandbox_reports","sandbox_intents","sandbox_equity_points","sandbox_ledger_entries","sandbox_trades","sandbox_positions","sandbox_events","sandbox_run_tokens","sandbox_runs"]}'::jsonb
FROM "users"
LIMIT 1;--> statement-breakpoint
DELETE FROM "sandbox_replays" WHERE "strategy_key" IS NULL;--> statement-breakpoint
DROP TABLE "sandbox_reports";--> statement-breakpoint
DROP TABLE "sandbox_intents";--> statement-breakpoint
DROP TABLE "sandbox_equity_points";--> statement-breakpoint
DROP TABLE "sandbox_ledger_entries";--> statement-breakpoint
DROP TABLE "sandbox_trades";--> statement-breakpoint
DROP TABLE "sandbox_positions";--> statement-breakpoint
DROP TABLE "sandbox_events";--> statement-breakpoint
DROP TABLE "sandbox_run_tokens";--> statement-breakpoint
DROP TABLE "sandbox_runs";
