CREATE TABLE "token_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"buy_group_id" uuid,
	"robot_group_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "watchlist_group_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"watchlist_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "token_settings" ADD CONSTRAINT "token_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_settings" ADD CONSTRAINT "token_settings_buy_group_id_watchlist_groups_id_fk" FOREIGN KEY ("buy_group_id") REFERENCES "public"."watchlist_groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_settings" ADD CONSTRAINT "token_settings_robot_group_id_watchlist_groups_id_fk" FOREIGN KEY ("robot_group_id") REFERENCES "public"."watchlist_groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist_group_items" ADD CONSTRAINT "watchlist_group_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist_group_items" ADD CONSTRAINT "watchlist_group_items_watchlist_id_watchlist_id_fk" FOREIGN KEY ("watchlist_id") REFERENCES "public"."watchlist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watchlist_group_items" ADD CONSTRAINT "watchlist_group_items_group_id_watchlist_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."watchlist_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "watchlist_group_items_watchlist_group_unique" ON "watchlist_group_items" USING btree ("watchlist_id","group_id");--> statement-breakpoint
CREATE INDEX "watchlist_group_items_user_group_idx" ON "watchlist_group_items" USING btree ("user_id","group_id");--> statement-breakpoint
CREATE INDEX "watchlist_group_items_watchlist_idx" ON "watchlist_group_items" USING btree ("watchlist_id");--> statement-breakpoint
INSERT INTO "watchlist_group_items" ("user_id", "watchlist_id", "group_id")
SELECT "user_id", "id", "group_id"
FROM "watchlist"
WHERE "group_id" IS NOT NULL
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "watchlist_group_items" ("user_id", "watchlist_id", "group_id")
SELECT w."user_id", w."id", g."id"
FROM "watchlist" w
JOIN "watchlist_groups" g
  ON g."user_id" = w."user_id" AND g."is_default" = true
WHERE w."group_id" IS NULL
ON CONFLICT DO NOTHING;--> statement-breakpoint
UPDATE "watchlist" w
SET "group_id" = g."id"
FROM "watchlist_groups" g
WHERE g."user_id" = w."user_id"
  AND g."is_default" = true
  AND w."group_id" IS NULL;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexter_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "watchlist_group_items" TO nexter_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON "token_settings" TO nexter_app;
  END IF;
END $$;