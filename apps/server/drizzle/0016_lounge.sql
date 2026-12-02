CREATE TABLE "lounge_likes" (
	"owner_id" uuid NOT NULL,
	"liker_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lounge_likes_owner_id_liker_id_pk" PRIMARY KEY("owner_id","liker_id")
);
--> statement-breakpoint
CREATE TABLE "user_lounges" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"decor" varchar(40) DEFAULT 'club' NOT NULL,
	"cards" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ambient_track_id" varchar(40),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lounge_likes" ADD CONSTRAINT "lounge_likes_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lounge_likes" ADD CONSTRAINT "lounge_likes_liker_id_users_id_fk" FOREIGN KEY ("liker_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_lounges" ADD CONSTRAINT "user_lounges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lounge_likes_liker_idx" ON "lounge_likes" USING btree ("liker_id");