CREATE TABLE `compatibility_probe` (
	`id` text PRIMARY KEY NOT NULL,
	`state_version` integer DEFAULT 0 NOT NULL,
	`session_token_hash` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
