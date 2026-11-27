CREATE TABLE `challenge_cohorts` (
	`id` text PRIMARY KEY NOT NULL,
	`challenge_id` text NOT NULL,
	`start_date` text NOT NULL,
	`end_date` text NOT NULL,
	`rules_version` text DEFAULT 'v1' NOT NULL,
	`is_active` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`challenge_id`) REFERENCES `challenges`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cohort_unique` ON `challenge_cohorts` (`challenge_id`,`start_date`);--> statement-breakpoint
CREATE TABLE `challenge_days` (
	`id` text PRIMARY KEY NOT NULL,
	`cohort_id` text NOT NULL,
	`day_index` integer NOT NULL,
	`lesson_id` text,
	`opens_at` integer NOT NULL,
	`due_at` integer NOT NULL,
	FOREIGN KEY (`cohort_id`) REFERENCES `challenge_cohorts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lesson_id`) REFERENCES `lessons`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `challenge_day_unique` ON `challenge_days` (`cohort_id`,`day_index`);--> statement-breakpoint
CREATE TABLE `challenge_enrollments` (
	`id` text PRIMARY KEY NOT NULL,
	`cohort_id` text NOT NULL,
	`user_id` text NOT NULL,
	`order_id` text,
	`deposit_vnd` integer DEFAULT 0 NOT NULL,
	`agreed_rules_at` integer NOT NULL,
	`agreed_rules_version` text NOT NULL,
	`status` text DEFAULT 'ENROLLED' NOT NULL,
	`completed_days` integer DEFAULT 0 NOT NULL,
	`deferrals_used` integer DEFAULT 0 NOT NULL,
	`refund_listed_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`cohort_id`) REFERENCES `challenge_cohorts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `enrollment_unique` ON `challenge_enrollments` (`cohort_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `enrollment_user_idx` ON `challenge_enrollments` (`user_id`);--> statement-breakpoint
CREATE TABLE `challenge_submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`enrollment_id` text NOT NULL,
	`day_index` integer NOT NULL,
	`kind` text NOT NULL,
	`content` text NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`deferred` integer DEFAULT false NOT NULL,
	`defer_reason` text,
	`reviewed_by` text,
	`reviewed_at` integer,
	`review_note` text,
	`submitted_at` integer NOT NULL,
	FOREIGN KEY (`enrollment_id`) REFERENCES `challenge_enrollments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `submission_unique` ON `challenge_submissions` (`enrollment_id`,`day_index`);--> statement-breakpoint
CREATE INDEX `submission_status_idx` ON `challenge_submissions` (`status`);--> statement-breakpoint
CREATE TABLE `challenge_translations` (
	`id` text PRIMARY KEY NOT NULL,
	`challenge_id` text NOT NULL,
	`locale` text NOT NULL,
	`title` text NOT NULL,
	`summary` text NOT NULL,
	`rules` text NOT NULL,
	FOREIGN KEY (`challenge_id`) REFERENCES `challenges`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `challenge_tr_unique` ON `challenge_translations` (`challenge_id`,`locale`);--> statement-breakpoint
CREATE TABLE `challenges` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`deposit_vnd` integer DEFAULT 0 NOT NULL,
	`days` integer DEFAULT 21 NOT NULL,
	`deferrals_allowed` integer DEFAULT 1 NOT NULL,
	`is_active` integer DEFAULT false NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `challenges_slug_unique` ON `challenges` (`slug`);--> statement-breakpoint
CREATE TABLE `gamification_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`xp` integer DEFAULT 0 NOT NULL,
	`xp_spent` integer DEFAULT 0 NOT NULL,
	`level` text DEFAULT 'NEWCOMER' NOT NULL,
	`streak_days` integer DEFAULT 0 NOT NULL,
	`longest_streak` integer DEFAULT 0 NOT NULL,
	`last_active_day` text,
	`public_profile` integer DEFAULT false NOT NULL,
	`public_slug` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `gam_public_slug_unique` ON `gamification_profiles` (`public_slug`);--> statement-breakpoint
CREATE INDEX `gam_xp_idx` ON `gamification_profiles` (`xp`);--> statement-breakpoint
CREATE TABLE `organization_leads` (
	`id` text PRIMARY KEY NOT NULL,
	`company_name` text NOT NULL,
	`contact_name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text,
	`seats` integer,
	`note` text,
	`locale` text DEFAULT 'vi' NOT NULL,
	`status` text DEFAULT 'NEW' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `org_lead_status_idx` ON `organization_leads` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `organization_members` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`user_id` text,
	`email` text NOT NULL,
	`role` text DEFAULT 'MEMBER' NOT NULL,
	`status` text DEFAULT 'INVITED' NOT NULL,
	`invite_token_hash` text,
	`invite_expires_at` integer,
	`invited_by` text,
	`invited_at` integer NOT NULL,
	`accepted_at` integer,
	`revoked_at` integer,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`invited_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `org_member_email_unique` ON `organization_members` (`organization_id`,`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `org_invite_token_unique` ON `organization_members` (`invite_token_hash`);--> statement-breakpoint
CREATE INDEX `org_member_status_idx` ON `organization_members` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `org_member_user_idx` ON `organization_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`tax_code` text,
	`address` text,
	`invoice_email` text,
	`contact_phone` text,
	`owner_user_id` text,
	`seats_total` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'ACTIVE' NOT NULL,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `org_status_idx` ON `organizations` (`status`);--> statement-breakpoint
CREATE TABLE `reconciliation_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'RUNNING' NOT NULL,
	`from_cursor` text,
	`to_cursor` text,
	`fetched` integer DEFAULT 0 NOT NULL,
	`inserted` integer DEFAULT 0 NOT NULL,
	`matched` integer DEFAULT 0 NOT NULL,
	`unmatched` integer DEFAULT 0 NOT NULL,
	`error` text,
	`started_at` integer NOT NULL,
	`finished_at` integer
);
--> statement-breakpoint
CREATE INDEX `recon_started_idx` ON `reconciliation_runs` (`started_at`);--> statement-breakpoint
CREATE TABLE `referral_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`code` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `referral_code_user_unique` ON `referral_codes` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `referral_code_unique` ON `referral_codes` (`code`);--> statement-breakpoint
CREATE TABLE `referral_rewards` (
	`id` text PRIMARY KEY NOT NULL,
	`referral_id` text NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`max_value_vnd` integer,
	`coupon_id` text,
	`skill_id` text,
	`entitlement_id` text,
	`credit_vnd` integer,
	`claimed_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`referral_id`) REFERENCES `referrals`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`coupon_id`) REFERENCES `coupons`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`entitlement_id`) REFERENCES `entitlements`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `referral_reward_unique` ON `referral_rewards` (`referral_id`);--> statement-breakpoint
CREATE INDEX `referral_reward_user_idx` ON `referral_rewards` (`user_id`,`status`);--> statement-breakpoint
CREATE TABLE `referrals` (
	`id` text PRIMARY KEY NOT NULL,
	`referrer_user_id` text NOT NULL,
	`invited_user_id` text NOT NULL,
	`code` text NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`first_order_id` text,
	`qualified_at` integer,
	`rewarded_at` integer,
	`void_reason` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`referrer_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`invited_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`first_order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `referral_invited_unique` ON `referrals` (`invited_user_id`);--> statement-breakpoint
CREATE INDEX `referral_referrer_idx` ON `referrals` (`referrer_user_id`,`status`);--> statement-breakpoint
CREATE TABLE `refund_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text DEFAULT 'REQUESTED' NOT NULL,
	`reason` text NOT NULL,
	`reason_detail` text,
	`requested_vnd` integer NOT NULL,
	`approved_vnd` integer,
	`bank_account_enc` text,
	`bank_account_last4` text,
	`bank_name` text,
	`eligibility` text,
	`reviewed_by` text,
	`reviewed_at` integer,
	`review_note` text,
	`refunded_at` integer,
	`refund_txn_ref` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `refund_order_idx` ON `refund_requests` (`order_id`);--> statement-breakpoint
CREATE INDEX `refund_status_idx` ON `refund_requests` (`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `refund_user_idx` ON `refund_requests` (`user_id`);--> statement-breakpoint
CREATE TABLE `user_badges` (
	`user_id` text NOT NULL,
	`badge_code` text NOT NULL,
	`awarded_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `badge_code`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `xp_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`amount` integer NOT NULL,
	`ref_id` text NOT NULL,
	`day` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `xp_once_unique` ON `xp_events` (`user_id`,`kind`,`ref_id`);--> statement-breakpoint
CREATE INDEX `xp_user_day_idx` ON `xp_events` (`user_id`,`day`);--> statement-breakpoint
CREATE INDEX `xp_day_idx` ON `xp_events` (`day`);--> statement-breakpoint
CREATE TABLE `xp_redemptions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`xp_spent` integer NOT NULL,
	`coupon_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`coupon_id`) REFERENCES `coupons`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `xp_redeem_user_idx` ON `xp_redemptions` (`user_id`,`created_at`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_skills` (
	`id` text PRIMARY KEY NOT NULL,
	`category_id` text,
	`level` text DEFAULT 'BEGINNER' NOT NULL,
	`est_minutes` integer DEFAULT 10 NOT NULL,
	`access_mode` text DEFAULT 'PAID' NOT NULL,
	`is_pro_library` integer DEFAULT true NOT NULL,
	`ai_tools` text NOT NULL,
	`professions` text NOT NULL,
	`goals` text DEFAULT '[]' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`status` text DEFAULT 'DRAFT' NOT NULL,
	`video_id` text,
	`teaser_id` text,
	`drive_file_id` text,
	`drive_url` text,
	`drive_file_name` text,
	`copies` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_skills`("id", "category_id", "level", "est_minutes", "access_mode", "is_pro_library", "ai_tools", "professions", "goals", "version", "status", "video_id", "teaser_id", "drive_file_id", "drive_url", "drive_file_name", "copies", "created_at", "updated_at") SELECT "id", "category_id", "level", "est_minutes", "access_mode", "is_pro_library", "ai_tools", "professions", "goals", "version", "status", "video_id", "teaser_id", "drive_file_id", "drive_url", "drive_file_name", "copies", "created_at", "updated_at" FROM `skills`;--> statement-breakpoint
DROP TABLE `skills`;--> statement-breakpoint
ALTER TABLE `__new_skills` RENAME TO `skills`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
ALTER TABLE `coupons` ADD `assigned_user_id` text REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `entitlements` ADD `organization_id` text REFERENCES organizations(id);--> statement-breakpoint
CREATE INDEX `ent_org_idx` ON `entitlements` (`organization_id`,`revoked_at`);--> statement-breakpoint
ALTER TABLE `orders` ADD `organization_id` text REFERENCES organizations(id);