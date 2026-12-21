CREATE TABLE "egg_sales" (
	"id" serial PRIMARY KEY NOT NULL,
	"sale_date" date NOT NULL,
	"house_id" integer,
	"batch_id" integer,
	"quantity" integer NOT NULL,
	"vehicle_number" text,
	"buyer_party" text,
	"notes" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "egg_sales_quantity_positive" CHECK ("egg_sales"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "egg_production_records" ALTER COLUMN "reject_eggs" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "feed_consumption_records" ALTER COLUMN "unit" SET DEFAULT 'kg';--> statement-breakpoint
ALTER TABLE "feed_stock_entries" ALTER COLUMN "unit" SET DEFAULT 'kg';--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "default_house_id" integer;--> statement-breakpoint
ALTER TABLE "egg_production_records" ADD COLUMN "jumbo_eggs" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "egg_production_records" ADD COLUMN "crack_eggs" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "egg_production_records" ADD COLUMN "kacha_eggs" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "feed_consumption_records" ADD COLUMN "quantity_kg" numeric(10, 2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "feed_stock_entries" ADD COLUMN "quantity_kg" numeric(10, 2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "mortality_records" ADD COLUMN "female_culls" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "mortality_records" ADD COLUMN "male_culls" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "egg_sales" ADD CONSTRAINT "egg_sales_house_id_houses_id_fk" FOREIGN KEY ("house_id") REFERENCES "public"."houses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "egg_sales" ADD CONSTRAINT "egg_sales_batch_id_flock_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."flock_batches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "egg_sales" ADD CONSTRAINT "egg_sales_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_default_house_id_houses_id_fk" FOREIGN KEY ("default_house_id") REFERENCES "public"."houses"("id") ON DELETE set null ON UPDATE no action;