CREATE TABLE "user_achievements" (
	"user_id" uuid NOT NULL,
	"achievement_key" varchar(40) NOT NULL,
	"unlocked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"room_id" uuid,
	CONSTRAINT "user_achievements_user_id_achievement_key_pk" PRIMARY KEY("user_id","achievement_key")
);
--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "equipped_title" varchar(40);--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "equipped_name_effect" varchar(40);--> statement-breakpoint
ALTER TABLE "user_achievements" ADD CONSTRAINT "user_achievements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;