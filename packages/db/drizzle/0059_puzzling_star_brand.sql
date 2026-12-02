CREATE TABLE "strategy_presets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"strategy_key" text NOT NULL,
	"strategy_version" integer NOT NULL,
	"name" text NOT NULL,
	"params" jsonb NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"source_run_id" uuid,
	"promoted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "strategy_presets_status_check" CHECK ("strategy_presets"."status" in ('draft', 'testing', 'promising', 'promoted', 'archived')),
	CONSTRAINT "strategy_presets_version_check" CHECK ("strategy_presets"."strategy_version" > 0),
	CONSTRAINT "strategy_presets_name_length" CHECK (char_length("strategy_presets"."name") between 1 and 80),
	CONSTRAINT "strategy_presets_params_object" CHECK (jsonb_typeof("strategy_presets"."params") = 'object')
);
--> statement-breakpoint
ALTER TABLE "sandbox_replays" ADD COLUMN "strategy_key" text;--> statement-breakpoint
ALTER TABLE "sandbox_replays" ADD COLUMN "strategy_version" integer;--> statement-breakpoint
ALTER TABLE "sandbox_replays" ADD COLUMN "strategy_params" jsonb;--> statement-breakpoint
ALTER TABLE "sandbox_replays" ADD COLUMN "preset_id" uuid;--> statement-breakpoint
ALTER TABLE "sandbox_replays" ADD COLUMN "verdict" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "sandbox_replays" ADD COLUMN "favorite" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "sandbox_replays" ADD COLUMN "notes" text;--> statement-breakpoint
ALTER TABLE "strategy_presets" ADD CONSTRAINT "strategy_presets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strategy_presets" ADD CONSTRAINT "strategy_presets_source_run_id_sandbox_replays_id_fk" FOREIGN KEY ("source_run_id") REFERENCES "public"."sandbox_replays"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "strategy_presets_user_created_idx" ON "strategy_presets" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "strategy_presets_user_status_idx" ON "strategy_presets" USING btree ("user_id","status");--> statement-breakpoint
ALTER TABLE "sandbox_replays" ADD CONSTRAINT "sandbox_replays_preset_id_strategy_presets_id_fk" FOREIGN KEY ("preset_id") REFERENCES "public"."strategy_presets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "sandbox_replays_preset_idx" ON "sandbox_replays" USING btree ("preset_id");--> statement-breakpoint
ALTER TABLE "sandbox_replays" ADD CONSTRAINT "sandbox_replays_verdict_check" CHECK ("sandbox_replays"."verdict" in ('none', 'promising', 'rejected', 'promoted'));--> statement-breakpoint
ALTER TABLE "sandbox_replays" ADD CONSTRAINT "sandbox_replays_strategy_version_check" CHECK ("sandbox_replays"."strategy_version" is null or "sandbox_replays"."strategy_version" > 0);--> statement-breakpoint
ALTER TABLE "sandbox_replays" ADD CONSTRAINT "sandbox_replays_strategy_params_object" CHECK ("sandbox_replays"."strategy_params" is null or jsonb_typeof("sandbox_replays"."strategy_params") = 'object');--> statement-breakpoint
ALTER TABLE "sandbox_replays" ADD CONSTRAINT "sandbox_replays_notes_length" CHECK ("sandbox_replays"."notes" is null or char_length("sandbox_replays"."notes") <= 2000);--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexter_app') THEN
    GRANT SELECT, INSERT, UPDATE ON "strategy_presets" TO nexter_app;
    REVOKE DELETE ON "strategy_presets" FROM nexter_app;
  END IF;
END $$;
