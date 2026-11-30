CREATE TABLE "photo_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"mime_type" varchar(32) NOT NULL,
	"size_bytes" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"delete_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "photo_composition_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" uuid NOT NULL,
	"cosmetic_key" varchar(32) NOT NULL,
	"position_x" real NOT NULL,
	"position_y" real NOT NULL,
	"scale" real NOT NULL,
	"rotation" real NOT NULL,
	"layer_order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "song_selections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"owner_player_id" uuid NOT NULL,
	"apple_catalog_song_id" varchar(64) NOT NULL,
	"title" text NOT NULL,
	"artist_name" text NOT NULL,
	"album_name" text NOT NULL,
	"artwork_url" text,
	"preview_duration_ms" integer,
	"selection_order" integer NOT NULL,
	"status" text DEFAULT 'selected' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "photo_asset_id" uuid;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "required_song_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "is_malicious_bonus_selected" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "photo_assets" ADD CONSTRAINT "photo_assets_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_assets" ADD CONSTRAINT "photo_assets_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_composition_items" ADD CONSTRAINT "photo_composition_items_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_selections" ADD CONSTRAINT "song_selections_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_selections" ADD CONSTRAINT "song_selections_owner_player_id_players_id_fk" FOREIGN KEY ("owner_player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "photo_assets_room_idx" ON "photo_assets" USING btree ("room_id");--> statement-breakpoint
CREATE INDEX "photo_composition_items_player_idx" ON "photo_composition_items" USING btree ("player_id");--> statement-breakpoint
CREATE INDEX "song_selections_room_idx" ON "song_selections" USING btree ("room_id");--> statement-breakpoint
CREATE UNIQUE INDEX "song_selections_owner_song_uq" ON "song_selections" USING btree ("owner_player_id","apple_catalog_song_id");