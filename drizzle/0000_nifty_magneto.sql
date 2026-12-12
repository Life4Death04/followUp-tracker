CREATE TABLE `follow_ups` (
	`id` text PRIMARY KEY NOT NULL,
	`opportunity_id` text NOT NULL,
	`channel` text NOT NULL,
	`direction` text NOT NULL,
	`outcome` text NOT NULL,
	`contacted_at` integer NOT NULL,
	`notes` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`opportunity_id`) REFERENCES `opportunities`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `follow_ups_opportunity_id_idx` ON `follow_ups` (`opportunity_id`);--> statement-breakpoint
CREATE TABLE `opportunities` (
	`id` text PRIMARY KEY NOT NULL,
	`phone_number` text NOT NULL,
	`customer_name` text,
	`comparison_image_key` text,
	`initial_notes` text,
	`captured_at` integer NOT NULL,
	`status` text NOT NULL,
	`next_follow_up_at` integer,
	`crm_registered_at` integer,
	`do_not_contact_at` integer,
	`deleted_at` integer,
	`status_before_discard` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `opportunities_status_idx` ON `opportunities` (`status`);--> statement-breakpoint
CREATE INDEX `opportunities_next_follow_up_at_idx` ON `opportunities` (`next_follow_up_at`);--> statement-breakpoint
CREATE INDEX `opportunities_deleted_at_idx` ON `opportunities` (`deleted_at`);