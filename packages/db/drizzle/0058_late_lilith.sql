CREATE TABLE "finance_dashboard_accounts" (
	"user_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "finance_dashboard_accounts" ADD CONSTRAINT "finance_dashboard_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "finance_dashboard_accounts" ADD CONSTRAINT "finance_dashboard_accounts_account_id_finance_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."finance_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "finance_dashboard_accounts_user_account_unique" ON "finance_dashboard_accounts" USING btree ("user_id","account_id");--> statement-breakpoint
CREATE INDEX "finance_dashboard_accounts_user_idx" ON "finance_dashboard_accounts" USING btree ("user_id");--> statement-breakpoint
INSERT INTO "finance_dashboard_accounts" ("user_id", "account_id")
SELECT "user_id", "id"
FROM "finance_accounts"
WHERE "archived_at" IS NULL AND "kind" IN ('card', 'cash')
ON CONFLICT DO NOTHING;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexter_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "finance_dashboard_accounts" TO nexter_app;
  END IF;
END $$;
