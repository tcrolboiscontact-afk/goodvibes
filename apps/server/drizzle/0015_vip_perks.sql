CREATE TABLE "vip_perk_uses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"perk" varchar(20) NOT NULL,
	"period" varchar(20),
	"ref" varchar(140),
	"used_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "vip_perk_uses" ADD CONSTRAINT "vip_perk_uses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "vip_perk_uses_period_uq" ON "vip_perk_uses" USING btree ("user_id","perk","period");--> statement-breakpoint
CREATE INDEX "vip_perk_uses_user_idx" ON "vip_perk_uses" USING btree ("user_id","perk","used_at");