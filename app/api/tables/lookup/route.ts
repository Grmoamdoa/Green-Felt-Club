/* eslint-disable @typescript-eslint/no-explicit-any */
import { db, json, limiter, normalizeCode, now } from "../../_lib/gfc";

export async function GET(request: Request) {
  const limit = await limiter(request, "lookup"); if (!limit.allowed) return json({ ok: false, code: "RATE_LIMITED", message: limit.unavailable ? "Rate limiter unavailable" : "Too many lookups" }, { status: limit.unavailable ? 503 : 429, headers: { "Retry-After": String(limit.retryAfter) } });
  const code = normalizeCode(new URL(request.url).searchParams.get("code")); if (code.length !== 4) return json({ ok: false, code: "BAD_REQUEST", message: "Four-character table code required" }, { status: 400 });
  const row = await db().prepare("SELECT table_id, code, name, status, seat_count, expires_at, ended_at FROM tables WHERE code = ?").bind(code).first<any>(); if (!row) return json({ ok: false, code: "TABLE_NOT_FOUND", message: "Table not found" }, { status: 404 });
  if (row.status === "ended" && row.ended_at && new Date(row.ended_at).getTime() <= Date.now() - 7 * 86400000) { await db().prepare("DELETE FROM tables WHERE table_id=? AND status='ended' AND ended_at=?").bind(row.table_id, row.ended_at).run(); return json({ ok: false, code: "TABLE_EXPIRED", message: "This game history has expired" }, { status: 410 }); }
  if (row.status !== "ended" && new Date(row.expires_at).getTime() <= Date.now()) { await db().prepare("UPDATE tables SET status='expired', updated_at=? WHERE table_id=? AND status IN ('lobby_open','lobby_locked','playing','paused','paused_invariant')").bind(now(), row.table_id).run(); row.status = "expired"; }
  const open = row.status === "lobby_open" ? (await db().prepare("SELECT COUNT(*) AS count FROM players WHERE table_id=? AND status='active' AND seat_number IS NOT NULL").bind(row.table_id).first<any>())?.count : row.seat_count;
  return json({ ok: true, tableId: row.table_id, code: row.code, name: row.name, joinable: row.status === "lobby_open" && Number(open) < row.seat_count, seatsOpen: Math.max(0, row.seat_count - Number(open)), expiresAt: row.expires_at });
}
