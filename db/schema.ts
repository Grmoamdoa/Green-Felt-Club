import { sql } from "drizzle-orm";
import { integer, index, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const compatibilityProbe = sqliteTable("compatibility_probe", {
  id: text("id").primaryKey(),
  stateVersion: integer("state_version").notNull().default(0),
  sessionTokenHash: text("session_token_hash"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const tables = sqliteTable("tables", {
  tableId: text("table_id").primaryKey(), code: text("code").notNull(), name: text("name").notNull(), status: text("status").notNull(), seatCount: integer("seat_count").notNull(), startingStack: integer("starting_stack").notNull(), smallBlind: integer("small_blind").notNull(), bigBlind: integer("big_blind").notNull(), stateVersion: integer("state_version").notNull().default(0), mutationNonce: text("mutation_nonce"), snapshotJson: text("snapshot_json").notNull(), hostRecoveryHash: text("host_recovery_hash").notNull(), createdAt: text("created_at").notNull(), updatedAt: text("updated_at").notNull(), expiresAt: text("expires_at").notNull(), endedAt: text("ended_at"),
}, (table) => ({ codeIdx: uniqueIndex("tables_code_idx").on(table.code), expiryIdx: index("tables_expiry_idx").on(table.status, table.expiresAt), retentionIdx: index("tables_retention_idx").on(table.status, table.endedAt) }));
export const players = sqliteTable("players", {
  playerId: text("player_id").primaryKey(), tableId: text("table_id").notNull().references(() => tables.tableId, { onDelete: "cascade" }), seatNumber: integer("seat_number"), displayName: text("display_name").notNull(), normalizedName: text("normalized_name").notNull(), role: text("role").notNull(), status: text("status").notNull().default("active"), stack: integer("stack").notNull().default(0), createdAt: text("created_at").notNull(), updatedAt: text("updated_at").notNull(),
}, (table) => ({ seatIdx: uniqueIndex("players_active_seat_idx").on(table.tableId, table.seatNumber).where(sql`status = 'active' AND seat_number IS NOT NULL`), nameIdx: uniqueIndex("players_active_name_idx").on(table.tableId, table.normalizedName).where(sql`status = 'active'`), tableIdx: index("players_table_idx").on(table.tableId, table.status, table.seatNumber) }));
export const sessions = sqliteTable("sessions", {
  sessionId: text("session_id").primaryKey(), tableId: text("table_id").notNull().references(() => tables.tableId, { onDelete: "cascade" }), playerId: text("player_id").references(() => players.playerId, { onDelete: "set null" }), role: text("role").notNull(), tokenHash: text("token_hash").notNull(), csrfHash: text("csrf_hash").notNull(), csrfCiphertext: text("csrf_ciphertext").notNull(), createdAt: text("created_at").notNull(), lastSeenAt: text("last_seen_at").notNull(), revokedAt: text("revoked_at"),
}, (table) => ({ tableIdx: index("sessions_table_idx").on(table.tableId, table.revokedAt), lastSeenIdx: index("sessions_last_seen_idx").on(table.lastSeenAt), tokenHashIdx: uniqueIndex("sessions_token_hash_idx").on(table.tokenHash) }));
export const idempotencyRecords = sqliteTable("idempotency_records", {
  sessionId: text("session_id").notNull().references(() => sessions.sessionId, { onDelete: "cascade" }), idempotencyKey: text("idempotency_key").notNull(), requestHash: text("request_hash").notNull(), responseJson: text("response_json").notNull(), resultingVersion: integer("resulting_version").notNull(), expiresAt: text("expires_at").notNull(),
}, (table) => ({ primaryKey: primaryKey({ columns: [table.sessionId, table.idempotencyKey] }), expiryIdx: index("idempotency_expiry_idx").on(table.expiresAt) }));
export const createIdempotencyRecords = sqliteTable("create_idempotency_records", {
  idempotencyKey: text("idempotency_key").primaryKey(), requestHash: text("request_hash").notNull(), tableId: text("table_id").notNull().references(() => tables.tableId, { onDelete: "cascade" }), sessionId: text("session_id").notNull().references(() => sessions.sessionId, { onDelete: "cascade" }), tokenCiphertext: text("token_ciphertext").notNull(), recoveryCiphertext: text("recovery_ciphertext").notNull(), responseJson: text("response_json").notNull(), expiresAt: text("expires_at").notNull(),
}, (table) => ({ expiryIdx: index("create_idempotency_expiry_idx").on(table.expiresAt) }));
export const events = sqliteTable("events", {
  eventId: text("event_id").primaryKey(), tableId: text("table_id").notNull().references(() => tables.tableId, { onDelete: "cascade" }), sequence: integer("sequence").notNull(), stateVersion: integer("state_version").notNull(), type: text("type").notNull(), actorPlayerId: text("actor_player_id").references(() => players.playerId, { onDelete: "set null" }), affectedPlayerId: text("affected_player_id").references(() => players.playerId, { onDelete: "set null" }), payloadJson: text("payload_json").notNull(), createdAt: text("created_at").notNull(),
}, (table) => ({ sequenceIdx: uniqueIndex("events_table_sequence_idx").on(table.tableId, table.sequence), versionIdx: index("events_table_version_idx").on(table.tableId, table.stateVersion, table.sequence) }));
export const rateLimits = sqliteTable("rate_limits", {
  bucketKey: text("bucket_key").primaryKey(), windowStartedAt: text("window_started_at").notNull(), requestCount: integer("request_count").notNull(), expiresAt: text("expires_at").notNull(),
});
