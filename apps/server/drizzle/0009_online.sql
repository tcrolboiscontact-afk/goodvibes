CREATE TABLE "online_participations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"correct" integer DEFAULT 0 NOT NULL,
	"rank" integer,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "online_tracks" (
	"id" varchar(40) PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"artist" text NOT NULL,
	"artist_id" varchar(40),
	"album" text,
	"album_id" varchar(40),
	"artwork_url" text,
	"preview_url" text,
	"apple_music_url" text,
	"genre" varchar(80),
	"release_year" integer,
	"deezer_rank" integer,
	"rarity" varchar(12) DEFAULT 'faceb' NOT NULL,
	"themes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_cards" (
	"user_id" uuid NOT NULL,
	"track_id" varchar(40) NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	"first_found_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_found_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_cards_user_id_track_id_pk" PRIMARY KEY("user_id","track_id")
);
--> statement-breakpoint
ALTER TABLE "online_participations" ADD CONSTRAINT "online_participations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_cards" ADD CONSTRAINT "user_cards_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_cards" ADD CONSTRAINT "user_cards_track_id_online_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "public"."online_tracks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "online_participations_user_idx" ON "online_participations" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "online_participations_game_user_uq" ON "online_participations" USING btree ("game_id","user_id");--> statement-breakpoint
CREATE INDEX "online_tracks_rarity_idx" ON "online_tracks" USING btree ("rarity");--> statement-breakpoint
CREATE INDEX "online_tracks_artist_idx" ON "online_tracks" USING btree ("artist_id");