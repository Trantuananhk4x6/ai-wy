CREATE TABLE `bundle_configs` (
	`id` text PRIMARY KEY NOT NULL,
	`product_id` text NOT NULL,
	`mode` text DEFAULT 'MANUAL' NOT NULL,
	`category_keys` text NOT NULL,
	`professions` text NOT NULL,
	`goals` text NOT NULL,
	`levels` text NOT NULL,
	`item_types` text NOT NULL,
	`include_free` integer DEFAULT false NOT NULL,
	`exclude_product_ids` text NOT NULL,
	`max_items` integer,
	`sort_by` text DEFAULT 'PRICE_DESC' NOT NULL,
	`strategy` text DEFAULT 'MANUAL' NOT NULL,
	`discount_percent` integer DEFAULT 40 NOT NULL,
	`per_item_vnd` integer DEFAULT 0 NOT NULL,
	`round_to_vnd` integer DEFAULT 10000 NOT NULL,
	`floor_vnd` integer,
	`cap_vnd` integer,
	`last_synced_at` integer,
	`last_synced_count` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bundle_config_product_unique` ON `bundle_configs` (`product_id`);--> statement-breakpoint
CREATE TABLE `price_tier_translations` (
	`id` text PRIMARY KEY NOT NULL,
	`tier_id` text NOT NULL,
	`locale` text NOT NULL,
	`name` text NOT NULL,
	`audience` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`tier_id`) REFERENCES `price_tiers`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `price_tier_tr_unique` ON `price_tier_translations` (`tier_id`,`locale`);--> statement-breakpoint
CREATE TABLE `price_tiers` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`min_vnd` integer DEFAULT 0 NOT NULL,
	`max_vnd` integer,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_active` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `price_tiers_key_unique` ON `price_tiers` (`key`);--> statement-breakpoint
CREATE INDEX `price_tier_order_idx` ON `price_tiers` (`sort_order`);--> statement-breakpoint
ALTER TABLE `products` ADD `price_tier_id` text REFERENCES price_tiers(id);