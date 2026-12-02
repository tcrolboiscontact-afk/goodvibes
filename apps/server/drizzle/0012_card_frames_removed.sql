-- Cadres de carte retirés (demande de Tim, 02/12/2026) : achats remboursés, puis suppression.
INSERT INTO "wallet_transactions" ("user_id", "reason", "ref", "gold", "diamond")
SELECT "user_id", 'refund', "ref", -"gold", -"diamond" FROM "wallet_transactions"
WHERE "reason" = 'purchase' AND "ref" LIKE 'cardFrame:%'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
UPDATE "user_wallets" AS w SET "gold" = w."gold" + r."gold", "diamond" = w."diamond" + r."diamond", "updated_at" = now()
FROM (
  SELECT "user_id", SUM(-"gold")::integer AS "gold", SUM(-"diamond")::integer AS "diamond" FROM "wallet_transactions"
  WHERE "reason" = 'purchase' AND "ref" LIKE 'cardFrame:%' GROUP BY "user_id"
) AS r
WHERE w."user_id" = r."user_id";
--> statement-breakpoint
DELETE FROM "user_cosmetics" WHERE "kind" = 'cardFrame';
--> statement-breakpoint
ALTER TABLE "user_profiles" DROP COLUMN "equipped_card_frame";
