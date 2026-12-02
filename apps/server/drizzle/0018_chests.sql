CREATE TABLE "user_chests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"source" varchar(20) NOT NULL,
	"ref" varchar(120) NOT NULL,
	"earned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"opened_at" timestamp with time zone,
	"loot" jsonb
);
--> statement-breakpoint
ALTER TABLE "user_chests" ADD CONSTRAINT "user_chests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "user_chests_user_ref_idx" ON "user_chests" USING btree ("user_id","ref");--> statement-breakpoint
CREATE INDEX "user_chests_user_opened_idx" ON "user_chests" USING btree ("user_id","opened_at");