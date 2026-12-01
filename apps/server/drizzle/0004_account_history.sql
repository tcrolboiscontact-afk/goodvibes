CREATE TABLE "user_game_songs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_game_id" uuid NOT NULL,
	"apple_catalog_song_id" varchar(64) NOT NULL,
	"title" text NOT NULL,
	"artist_name" text NOT NULL,
	"artwork_url" text,
	"skipped" boolean NOT NULL,
	"found_count" integer NOT NULL,
	"voter_count" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"room_id" uuid NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone NOT NULL,
	"mode" text NOT NULL,
	"malicious" boolean NOT NULL,
	"was_host" boolean NOT NULL,
	"player_count" integer NOT NULL,
	"rounds_played" integer NOT NULL,
	"score" integer NOT NULL,
	"rank" integer NOT NULL,
	"correct_guesses" integer NOT NULL,
	"guess_opportunities" integer NOT NULL,
	"songs_brought" integer NOT NULL,
	"times_found" integer NOT NULL,
	"times_found_possible" integer NOT NULL,
	"awards" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "user_id" uuid;--> statement-breakpoint
ALTER TABLE "user_game_songs" ADD CONSTRAINT "user_game_songs_user_game_id_user_games_id_fk" FOREIGN KEY ("user_game_id") REFERENCES "public"."user_games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_games" ADD CONSTRAINT "user_games_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_game_songs_game_idx" ON "user_game_songs" USING btree ("user_game_id");--> statement-breakpoint
CREATE INDEX "user_games_user_idx" ON "user_games" USING btree ("user_id","finished_at");--> statement-breakpoint
CREATE UNIQUE INDEX "user_games_user_room_game_uq" ON "user_games" USING btree ("user_id","room_id","started_at");--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;