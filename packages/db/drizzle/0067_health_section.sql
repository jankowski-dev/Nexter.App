CREATE TABLE "health_habit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"habit_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"log_date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "health_meal_plan_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"plan_date" date NOT NULL,
	"slot" text NOT NULL,
	"recipe_id" text NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"day_salt" integer DEFAULT 0 NOT NULL,
	"slot_salt" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "health_meal_plan_entries_slot_check" CHECK ("health_meal_plan_entries"."slot" in ('breakfast', 'lunch', 'dinner', 'snack')),
	CONSTRAINT "health_meal_plan_entries_status_check" CHECK ("health_meal_plan_entries"."status" in ('planned', 'done', 'skipped')),
	CONSTRAINT "health_meal_plan_entries_salt_check" CHECK ("health_meal_plan_entries"."day_salt" >= 0 and "health_meal_plan_entries"."slot_salt" >= 0)
);
--> statement-breakpoint
CREATE TABLE "health_measurements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"measured_on" date NOT NULL,
	"weight_kg" numeric(5, 2) NOT NULL,
	"sleep_hours" numeric(4, 2),
	"waist_cm" numeric(5, 2),
	"chest_cm" numeric(5, 2),
	"hips_cm" numeric(5, 2),
	"arm_cm" numeric(5, 2),
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "health_measurements_weight_range" CHECK ("health_measurements"."weight_kg" between 20 and 400),
	CONSTRAINT "health_measurements_sleep_range" CHECK ("health_measurements"."sleep_hours" is null or ("health_measurements"."sleep_hours" between 0 and 24)),
	CONSTRAINT "health_measurements_waist_range" CHECK ("health_measurements"."waist_cm" is null or ("health_measurements"."waist_cm" > 0 and "health_measurements"."waist_cm" <= 300)),
	CONSTRAINT "health_measurements_chest_range" CHECK ("health_measurements"."chest_cm" is null or ("health_measurements"."chest_cm" > 0 and "health_measurements"."chest_cm" <= 300)),
	CONSTRAINT "health_measurements_hips_range" CHECK ("health_measurements"."hips_cm" is null or ("health_measurements"."hips_cm" > 0 and "health_measurements"."hips_cm" <= 300)),
	CONSTRAINT "health_measurements_arm_range" CHECK ("health_measurements"."arm_cm" is null or ("health_measurements"."arm_cm" > 0 and "health_measurements"."arm_cm" <= 300))
);
--> statement-breakpoint
CREATE TABLE "health_profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"kcal" integer DEFAULT 2300 NOT NULL,
	"protein_g" integer DEFAULT 160 NOT NULL,
	"fat_g" integer DEFAULT 75 NOT NULL,
	"carbs_g" integer DEFAULT 240 NOT NULL,
	"sleep_hours" numeric(3, 1) DEFAULT '7.5' NOT NULL,
	"weight_goal_kg" numeric(5, 2) DEFAULT '82' NOT NULL,
	"start_weight_kg" numeric(5, 2),
	"water_ml" integer DEFAULT 2000 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "health_profiles_kcal_range" CHECK ("health_profiles"."kcal" between 500 and 20000),
	CONSTRAINT "health_profiles_protein_range" CHECK ("health_profiles"."protein_g" between 0 and 1000),
	CONSTRAINT "health_profiles_fat_range" CHECK ("health_profiles"."fat_g" between 0 and 1000),
	CONSTRAINT "health_profiles_carbs_range" CHECK ("health_profiles"."carbs_g" between 0 and 1000),
	CONSTRAINT "health_profiles_sleep_range" CHECK ("health_profiles"."sleep_hours" between 0 and 24),
	CONSTRAINT "health_profiles_weight_goal_range" CHECK ("health_profiles"."weight_goal_kg" between 20 and 400),
	CONSTRAINT "health_profiles_start_weight_range" CHECK ("health_profiles"."start_weight_kg" is null or ("health_profiles"."start_weight_kg" between 20 and 400)),
	CONSTRAINT "health_profiles_water_range" CHECK ("health_profiles"."water_ml" between 0 and 20000)
);
--> statement-breakpoint
CREATE TABLE "health_workout_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"workout_date" date NOT NULL,
	"preset_id" text NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"is_light" boolean DEFAULT false NOT NULL,
	"items_done" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"salt" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "health_workout_days_status_check" CHECK ("health_workout_days"."status" in ('planned', 'done', 'skipped')),
	CONSTRAINT "health_workout_days_salt_check" CHECK ("health_workout_days"."salt" >= 0),
	CONSTRAINT "health_workout_days_items_check" CHECK (jsonb_typeof("health_workout_days"."items_done") = 'object')
);
--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "icon" text DEFAULT 'walk' NOT NULL;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "color" text DEFAULT 'mint' NOT NULL;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "schedule_mode" text DEFAULT 'daily' NOT NULL;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "schedule_days" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "habits" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "health_habit_logs" ADD CONSTRAINT "health_habit_logs_habit_id_habits_id_fk" FOREIGN KEY ("habit_id") REFERENCES "public"."habits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_habit_logs" ADD CONSTRAINT "health_habit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_meal_plan_entries" ADD CONSTRAINT "health_meal_plan_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_measurements" ADD CONSTRAINT "health_measurements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_profiles" ADD CONSTRAINT "health_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_workout_days" ADD CONSTRAINT "health_workout_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "health_habit_logs_habit_date_unique" ON "health_habit_logs" USING btree ("habit_id","log_date");--> statement-breakpoint
CREATE INDEX "health_habit_logs_user_date_idx" ON "health_habit_logs" USING btree ("user_id","log_date");--> statement-breakpoint
CREATE UNIQUE INDEX "health_meal_plan_entries_user_date_slot_unique" ON "health_meal_plan_entries" USING btree ("user_id","plan_date","slot");--> statement-breakpoint
CREATE INDEX "health_meal_plan_entries_user_date_idx" ON "health_meal_plan_entries" USING btree ("user_id","plan_date");--> statement-breakpoint
CREATE UNIQUE INDEX "health_measurements_user_date_unique" ON "health_measurements" USING btree ("user_id","measured_on");--> statement-breakpoint
CREATE INDEX "health_measurements_user_date_idx" ON "health_measurements" USING btree ("user_id","measured_on");--> statement-breakpoint
CREATE UNIQUE INDEX "health_workout_days_user_date_unique" ON "health_workout_days" USING btree ("user_id","workout_date");--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_icon_length" CHECK (char_length("habits"."icon") between 1 and 40);--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_color" CHECK ("habits"."color" in ('mint', 'ice', 'lavender', 'rose', 'amber', 'cobalt'));--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_schedule_mode" CHECK ("habits"."schedule_mode" in ('daily', 'weekdays'));--> statement-breakpoint
ALTER TABLE "habits" ADD CONSTRAINT "habits_schedule_days" CHECK ("habits"."schedule_mode" = 'daily' or (cardinality("habits"."schedule_days") > 0 and "habits"."schedule_days" <@ ARRAY['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']::text[]));
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexter_app') THEN
    GRANT SELECT, INSERT, UPDATE ON "health_profiles" TO nexter_app;
    REVOKE DELETE ON "health_profiles" FROM nexter_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON "health_measurements" TO nexter_app;
    GRANT SELECT, INSERT, DELETE ON "health_habit_logs" TO nexter_app;
    REVOKE UPDATE ON "health_habit_logs" FROM nexter_app;
    GRANT SELECT, INSERT, UPDATE ON "health_meal_plan_entries" TO nexter_app;
    REVOKE DELETE ON "health_meal_plan_entries" FROM nexter_app;
    GRANT SELECT, INSERT, UPDATE ON "health_workout_days" TO nexter_app;
    REVOKE DELETE ON "health_workout_days" FROM nexter_app;
  END IF;
END $$;
