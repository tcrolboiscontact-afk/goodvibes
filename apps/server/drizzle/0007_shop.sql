CREATE TABLE "user_cosmetics" (
	"user_id" uuid NOT NULL,
	"kind" varchar(20) NOT NULL,
	"key" varchar(40) NOT NULL,
	"acquired_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_cosmetics_user_id_kind_key_pk" PRIMARY KEY("user_id","kind","key")
);
--> statement-breakpoint
CREATE TABLE "user_wallets" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"gold" integer DEFAULT 0 NOT NULL,
	"diamond" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_wallets_gold_check" CHECK ("user_wallets"."gold" >= 0),
	CONSTRAINT "user_wallets_diamond_check" CHECK ("user_wallets"."diamond" >= 0)
);
--> statement-breakpoint
CREATE TABLE "wallet_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"reason" varchar(20) NOT NULL,
	"ref" varchar(120) NOT NULL,
	"gold" integer DEFAULT 0 NOT NULL,
	"diamond" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "equipped_banner" varchar(40);--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "equipped_frame" varchar(40);--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "equipped_podium" varchar(40);--> statement-breakpoint
ALTER TABLE "user_cosmetics" ADD CONSTRAINT "user_cosmetics_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_wallets" ADD CONSTRAINT "user_wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "wallet_transactions_unique_idx" ON "wallet_transactions" USING btree ("user_id","reason","ref");--> statement-breakpoint
CREATE INDEX "wallet_transactions_user_idx" ON "wallet_transactions" USING btree ("user_id","created_at");