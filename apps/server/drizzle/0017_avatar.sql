ALTER TABLE "players" ADD COLUMN "avatar_code" varchar(200);--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "avatar" jsonb;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "picture" varchar(10) DEFAULT 'photo' NOT NULL;