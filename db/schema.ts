import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Private compatibility-gate state only. This is intentionally separate from
 * the future table/session schema so the deployment probe cannot become a
 * production game-data migration by accident.
 */
export const compatibilityProbe = sqliteTable("compatibility_probe", {
  id: text("id").primaryKey(),
  stateVersion: integer("state_version").notNull().default(0),
  sessionTokenHash: text("session_token_hash"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});
