CREATE INDEX "egg_production_batch_date_idx" ON "egg_production_records" USING btree ("batch_id","collection_date");--> statement-breakpoint
CREATE INDEX "egg_production_house_date_idx" ON "egg_production_records" USING btree ("house_id","collection_date");--> statement-breakpoint
CREATE INDEX "egg_sales_batch_date_idx" ON "egg_sales" USING btree ("batch_id","sale_date");--> statement-breakpoint
CREATE INDEX "egg_sales_house_date_idx" ON "egg_sales" USING btree ("house_id","sale_date");--> statement-breakpoint
CREATE INDEX "feed_consumption_batch_date_sex_idx" ON "feed_consumption_records" USING btree ("batch_id","feed_date","bird_sex");--> statement-breakpoint
CREATE INDEX "feed_consumption_house_date_idx" ON "feed_consumption_records" USING btree ("house_id","feed_date");--> statement-breakpoint
CREATE INDEX "feed_stock_house_date_idx" ON "feed_stock_entries" USING btree ("house_id","entry_date");--> statement-breakpoint
CREATE INDEX "mortality_batch_date_idx" ON "mortality_records" USING btree ("batch_id","mortality_date");--> statement-breakpoint
CREATE INDEX "mortality_house_date_idx" ON "mortality_records" USING btree ("house_id","mortality_date");