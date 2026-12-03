ALTER TABLE "user_lounges" ALTER COLUMN "decor" SET DEFAULT 'bedroom';--> statement-breakpoint
ALTER TABLE "user_lounges" ADD COLUMN "trophies" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
-- La boîte de nuit était offerte à tous jusqu'au 03/12/2026 : les comptes existants la gardent.
INSERT INTO "user_cosmetics" ("user_id", "kind", "key") SELECT "id", 'decor', 'club' FROM "users" ON CONFLICT DO NOTHING;
