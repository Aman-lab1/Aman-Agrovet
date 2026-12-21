CREATE TYPE "public"."bird_sex" AS ENUM('female', 'male');--> statement-breakpoint
CREATE TABLE "feed_stock_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"entry_date" date NOT NULL,
	"house_id" integer NOT NULL,
	"bird_sex" "bird_sex" NOT NULL,
	"feed_type" varchar(80) NOT NULL,
	"quantity" numeric(10, 2) NOT NULL,
	"unit" "feed_unit" NOT NULL,
	"notes" text,
	"created_by" integer NOT NULL,
	"updated_by" integer NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "employees" ADD COLUMN "user_id" integer;--> statement-breakpoint
ALTER TABLE "feed_consumption_records" ADD COLUMN "bird_sex" "bird_sex" DEFAULT 'female' NOT NULL;--> statement-breakpoint
ALTER TABLE "feed_stock_entries" ADD CONSTRAINT "feed_stock_entries_house_id_houses_id_fk" FOREIGN KEY ("house_id") REFERENCES "public"."houses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_stock_entries" ADD CONSTRAINT "feed_stock_entries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_stock_entries" ADD CONSTRAINT "feed_stock_entries_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;