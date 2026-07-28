/**
 * Starter-safe Cloudflare binding declaration.
 *
 * The compatibility gate declares this logical binding. Sites provisions the
 * concrete resource during the private deployment workflow.
 */
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    COMPATIBILITY_PROBE_SECRET?: string;
  }
}
