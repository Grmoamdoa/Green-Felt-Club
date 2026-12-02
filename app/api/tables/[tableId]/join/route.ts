/* eslint-disable @typescript-eslint/no-explicit-any */
import { BadRequestError, db, hash, id, json, limiter, normalizeName, now, randomToken, sameOrigin, seal, setCookie, snapshot } from "../../../_lib/gfc";

export async function POST(request: Request, { params }: { params: Promise<{ tableId: string }> }) {
  if (!sameOrigin(request)) return json({ ok: false, code: "CSRF_FAILED", message: "Origin must match the request origin" }, { status: 403 });
  const { tableId } = await params; const limit = await limiter(request, "join"); if (!limit.allowed) return json({ ok: false, code: "RATE_LIMITED", message: limit.unavailable ? "Rate limiter unavailable" : "Too many join attempts" }, { status: limit.unavailable ? 503 : 429, headers: { "Retry-After": String(limit.retryAfter) } });
  try {
    const body = await request.json() as { name?: string }; const player = normalizeName(body.name, "Player name"); const d1 = db();
    for (let attempt = 0; attempt < 2; attempt++) {
      const table = await d1.prepare("SELECT * FROM tables WHERE table_id=?").bind(tableId).first<any>(); if (!table) return json({ ok: false, code: "TABLE_NOT_FOUND", message: "Table not found" }, { status: 404 });
      const timestamp = now();
      if (table.status !== "lobby_open" || new Date(table.expires_at).getTime() <= Date.now()) { if (table.status !== "expired" && new Date(table.expires_at).getTime() <= Date.now()) await d1.prepare("UPDATE tables SET status='expired', updated_at=? WHERE table_id=? AND state_version=? AND expires_at <= ?").bind(timestamp, tableId, table.state_version, timestamp).run(); return json({ ok: false, code: new Date(table.expires_at).getTime() <= Date.now() ? "TABLE_EXPIRED" : "TABLE_LOCKED", message: "This table is not open" }, { status: 409 }); }
      const taken = await d1.prepare("SELECT seat_number FROM players WHERE table_id=? AND status IN ('active','sitting_out') AND seat_number IS NOT NULL ORDER BY seat_number").bind(tableId).all<any>(); const occupied = new Set(taken.results.map((r) => Number(r.seat_number))); let seat = 0; for (let i = 1; i <= table.seat_count; i++) if (!occupied.has(i)) { seat = i; break; }
      if (!seat) return json({ ok: false, code: "TABLE_FULL", message: "Table is full" }, { status: 409 });
      const playerId = id(); const sessionId = id(); const token = randomToken(); const csrf = randomToken(); const created = now(); const nextVersion = Number(table.state_version) + 1; const mutationNonce = randomToken(); const updated = new Date(Date.now() + 86400000).toISOString(); const sequence = Number((await d1.prepare("SELECT COALESCE(MAX(sequence),0) AS sequence FROM events WHERE table_id=?").bind(tableId).first<any>())?.sequence ?? 0) + 1;
      const base = JSON.parse(String(table.snapshot_json)); const nextSnapshot = JSON.stringify({ hand: base.hand ?? null, legalActions: base.legalActions ?? [] });
      try {
        const results = await d1.batch([
          d1.prepare("UPDATE tables SET state_version=?, mutation_nonce=?, snapshot_json=?, updated_at=?, expires_at=? WHERE table_id=? AND state_version=? AND status='lobby_open' AND expires_at > ?").bind(nextVersion, mutationNonce, nextSnapshot, created, updated, tableId, table.state_version, created),
          d1.prepare("INSERT INTO players(player_id, table_id, seat_number, display_name, normalized_name, role, status, stack, created_at, updated_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM tables WHERE table_id=? AND state_version=? AND mutation_nonce=? AND status='lobby_open')").bind(playerId, tableId, seat, player.name, player.normalized, "player", "active", table.starting_stack, created, created, tableId, nextVersion, mutationNonce),
          d1.prepare("INSERT INTO sessions(session_id, table_id, player_id, role, token_hash, csrf_hash, csrf_ciphertext, created_at, last_seen_at) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM tables WHERE table_id=? AND state_version=? AND mutation_nonce=? AND status='lobby_open')").bind(sessionId, tableId, playerId, "player", await hash(token), await hash(csrf), await seal(csrf), created, created, tableId, nextVersion, mutationNonce),
          d1.prepare("INSERT INTO events(event_id,table_id,sequence,state_version,type,actor_player_id,affected_player_id,payload_json,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM tables WHERE table_id=? AND state_version=? AND mutation_nonce=? AND status='lobby_open')").bind(id(), tableId, sequence, nextVersion, "player_joined", playerId, playerId, JSON.stringify({ seat, name: player.name }), created, tableId, nextVersion, mutationNonce),
        ]);
        const tableWrite = results[0] as D1Result<unknown> | undefined;
        if (!tableWrite || Number(tableWrite.meta?.changes ?? 0) !== 1) { if (attempt === 0) continue; return json({ ok: false, code: "STALE_STATE", message: "Please retry" }, { status: 409 }); }
      } catch (error) { if (attempt === 0) continue; throw error; }
      const current = await d1.prepare("SELECT * FROM tables WHERE table_id=?").bind(tableId).first<any>(); const session = { session_id: sessionId, table_id: tableId, player_id: playerId, role: "player" as const, csrf_hash: await hash(csrf), csrf_ciphertext: "", csrf_token: csrf }; return json({ ok: true, joinUrl: new URL(`/join/${current.code}`, request.url).toString(), snapshot: await snapshot(current, session) }, { status: 201, headers: { "Set-Cookie": setCookie(request, tableId, token) } });
    }
    return json({ ok: false, code: "STALE_STATE", message: "Please retry" }, { status: 409 });
  } catch (error) { const badRequest = error instanceof BadRequestError || error instanceof Error && error.message === "BAD_REQUEST"; return json({ ok: false, code: badRequest ? "BAD_REQUEST" : "NAME_TAKEN", message: error instanceof Error ? error.message : "Unable to join" }, { status: 400 }); }
}
