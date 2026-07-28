CREATE TABLE `create_idempotency_records` (`idempotency_key` text PRIMARY KEY NOT NULL, `request_hash` text NOT NULL, `table_id` text NOT NULL REFERENCES `tables`(`table_id`) ON DELETE CASCADE, `session_id` text NOT NULL REFERENCES `sessions`(`session_id`) ON DELETE CASCADE, `token_ciphertext` text NOT NULL, `recovery_ciphertext` text NOT NULL, `response_json` text NOT NULL, `expires_at` text NOT NULL);
--> statement-breakpoint
CREATE TABLE `events` (`event_id` text PRIMARY KEY NOT NULL, `table_id` text NOT NULL REFERENCES `tables`(`table_id`) ON DELETE CASCADE, `sequence` integer NOT NULL, `state_version` integer NOT NULL, `type` text NOT NULL, `actor_player_id` text REFERENCES `players`(`player_id`) ON DELETE SET NULL, `affected_player_id` text REFERENCES `players`(`player_id`) ON DELETE SET NULL, `payload_json` text NOT NULL, `created_at` text NOT NULL);
--> statement-breakpoint
CREATE TABLE `idempotency_records` (`session_id` text NOT NULL REFERENCES `sessions`(`session_id`) ON DELETE CASCADE, `idempotency_key` text NOT NULL, `request_hash` text NOT NULL, `response_json` text NOT NULL, `resulting_version` integer NOT NULL, `expires_at` text NOT NULL, PRIMARY KEY(`session_id`, `idempotency_key`));
--> statement-breakpoint
CREATE TABLE `players` (`player_id` text PRIMARY KEY NOT NULL, `table_id` text NOT NULL REFERENCES `tables`(`table_id`) ON DELETE CASCADE, `seat_number` integer, `display_name` text NOT NULL, `normalized_name` text NOT NULL, `role` text NOT NULL, `status` text DEFAULT 'active' NOT NULL, `stack` integer DEFAULT 0 NOT NULL, `created_at` text NOT NULL, `updated_at` text NOT NULL);
--> statement-breakpoint
CREATE TABLE `rate_limits` (`bucket_key` text PRIMARY KEY NOT NULL, `window_started_at` text NOT NULL, `request_count` integer NOT NULL, `expires_at` text NOT NULL);
--> statement-breakpoint
CREATE TABLE `sessions` (`session_id` text PRIMARY KEY NOT NULL, `table_id` text NOT NULL REFERENCES `tables`(`table_id`) ON DELETE CASCADE, `player_id` text REFERENCES `players`(`player_id`) ON DELETE SET NULL, `role` text NOT NULL, `token_hash` text NOT NULL, `csrf_hash` text NOT NULL, `csrf_ciphertext` text NOT NULL, `created_at` text NOT NULL, `last_seen_at` text NOT NULL, `revoked_at` text);
--> statement-breakpoint
CREATE TABLE `tables` (`table_id` text PRIMARY KEY NOT NULL, `code` text NOT NULL, `name` text NOT NULL, `status` text NOT NULL, `seat_count` integer NOT NULL, `starting_stack` integer NOT NULL, `small_blind` integer NOT NULL, `big_blind` integer NOT NULL, `state_version` integer DEFAULT 0 NOT NULL, `mutation_nonce` text, `snapshot_json` text NOT NULL, `host_recovery_hash` text NOT NULL, `created_at` text NOT NULL, `updated_at` text NOT NULL, `expires_at` text NOT NULL, `ended_at` text);
--> statement-breakpoint
CREATE UNIQUE INDEX `tables_code_idx` ON `tables` (`code`);
--> statement-breakpoint
CREATE INDEX `tables_expiry_idx` ON `tables` (`status`,`expires_at`);
--> statement-breakpoint
CREATE INDEX `tables_retention_idx` ON `tables` (`status`,`ended_at`);
--> statement-breakpoint
CREATE UNIQUE INDEX `players_active_seat_idx` ON `players` (`table_id`,`seat_number`) WHERE status = 'active' AND seat_number IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX `players_active_name_idx` ON `players` (`table_id`,`normalized_name`) WHERE status = 'active';
--> statement-breakpoint
CREATE INDEX `players_table_idx` ON `players` (`table_id`,`status`,`seat_number`);
--> statement-breakpoint
CREATE INDEX `sessions_table_idx` ON `sessions` (`table_id`,`revoked_at`);
--> statement-breakpoint
CREATE INDEX `sessions_last_seen_idx` ON `sessions` (`last_seen_at`);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_token_hash_idx` ON `sessions` (`token_hash`);
--> statement-breakpoint
CREATE INDEX `idempotency_expiry_idx` ON `idempotency_records` (`expires_at`);
--> statement-breakpoint
CREATE INDEX `create_idempotency_expiry_idx` ON `create_idempotency_records` (`expires_at`);
--> statement-breakpoint
CREATE UNIQUE INDEX `events_table_sequence_idx` ON `events` (`table_id`,`sequence`);
--> statement-breakpoint
CREATE INDEX `events_table_version_idx` ON `events` (`table_id`,`state_version`,`sequence`);
