CREATE TABLE "challenge_wins" (
	"profile_id" integer NOT NULL,
	"week" integer NOT NULL,
	"challenge_id" varchar(32) NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "challenge_wins_profile_id_week_challenge_id_pk" PRIMARY KEY("profile_id","week","challenge_id")
);
--> statement-breakpoint
CREATE TABLE "likes" (
	"profile_id" integer NOT NULL,
	"save_id" integer NOT NULL,
	CONSTRAINT "likes_profile_id_save_id_pk" PRIMARY KEY("profile_id","save_id")
);
--> statement-breakpoint
ALTER TABLE "saves" ADD COLUMN "shared" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "saves" ADD COLUMN "likes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "saves" ADD COLUMN "unranked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "challenge_wins" ADD CONSTRAINT "challenge_wins_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "likes" ADD CONSTRAINT "likes_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "likes" ADD CONSTRAINT "likes_save_id_saves_id_fk" FOREIGN KEY ("save_id") REFERENCES "public"."saves"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "challenge_week_idx" ON "challenge_wins" USING btree ("week");--> statement-breakpoint
CREATE INDEX "saves_shared_idx" ON "saves" USING btree ("shared","updated_at");