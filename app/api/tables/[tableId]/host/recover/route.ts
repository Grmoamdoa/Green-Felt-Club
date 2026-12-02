/* eslint-disable @typescript-eslint/no-explicit-any */
import { constantTimeEqual, db, expire, hash, id, json, now, randomToken, sameOrigin, seal, setCookie, snapshot } from "../../../../_lib/gfc";

const recoverableStatuses = ["lobby_open", "lobby_locked", "playing", "paused", "paused_invariant"];

export async function POST(request: Request, { params }: { params: Promise<{ tableId: string }> }) {
  if (!sameOrigin(request)) return json({ ok: false, code: "CSRF_FAILED", message: "Origin must match the request origin" }, { status: 403 });
  try {
    const { tableId } = await params;
    const body = await request.json() as { recoveryCapability?: string };
    const capability = String(body.recoveryCapability ?? "");
    if (!capability) return json({ ok: false, code: "BAD_REQUEST", message: "Recovery capability required" }, { status: 400 });

    const d1 = db();
    await expire(tableId);
    const table = await d1.prepare("SELECT * FROM tables WHERE table_id=?").bind(tableId).first<any>();
    if (!table) return json({ ok: false, code: "TABLE_NOT_FOUND", message: "Table not found" }, { status: 404 });
    if (table.status === "expired" || new Date(table.expires_at).getTime() <= Date.now()) return json({ ok: false, code: "TABLE_EXPIRED", message: "Table expired" }, { status: 410 });
    if (!recoverableStatuses.includes(table.status)) return json({ ok: false, code: "INVALID_TRANSITION", message: "This table cannot be recovered" }, { status: 409 });

    const supplied = await hash(capability);
    if (!constantTimeEqual(supplied, String(table.host_recovery_hash))) return json({ ok: false, code: "SESSION_REVOKED", message: "Invalid recovery capability" }, { status: 403 });

    const player = await d1.prepare("SELECT player_id FROM players WHERE table_id=? AND role='host' AND status IN ('active','sitting_out') LIMIT 1").bind(tableId).first<any>();
    const sessionId = id(); const token = randomToken(); const csrf = randomToken(); const recovery = randomToken();
    const timestamp = now(); const expires = new Date(Date.now() + 86400000).toISOString(); const mutationNonce = randomToken(); const nextRecoveryHash = await hash(recovery);
    const nextVersion = Number(table.state_version) + 1;
    const sequence = Number((await d1.prepare("SELECT COALESCE(MAX(sequence),0) AS sequence FROM events WHERE table_id=?").bind(tableId).first<any>())?.sequence ?? 0) + 1;
    const base = JSON.parse(String(table.snapshot_json ?? "{}"));
    if (base.hand) { base.hand.version = nextVersion; base.hand.eventSequence = sequence; }
    if (base.admin && typeof base.admin === "object") base.admin.undo = null;
    const nextSnapshot = JSON.stringify(base);
    const eventPayload = JSON.stringify({ rotatedCapability: true, status: table.status });

    const results = await d1.batch([
      d1.prepare("UPDATE tables SET host_recovery_hash=?, state_version=?, mutation_nonce=?, snapshot_json=?, updated_at=?, expires_at=? WHERE table_id=? AND host_recovery_hash=? AND state_version=? AND status IN ('lobby_open','lobby_locked','playing','paused','paused_invariant') AND expires_at > ?").bind(nextRecoveryHash, nextVersion, mutationNonce, nextSnapshot, timestamp, expires, tableId, supplied, table.state_version, timestamp),
      d1.prepare("INSERT INTO sessions(session_id,table_id,player_id,role,token_hash,csrf_hash,csrf_ciphertext,created_at,last_seen_at) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM tables WHERE table_id=? AND host_recovery_hash=? AND state_version=? AND mutation_nonce=?)").bind(sessionId, tableId, player?.player_id ?? null, "host", await hash(token), await hash(csrf), await seal(csrf), timestamp, timestamp, tableId, nextRecoveryHash, nextVersion, mutationNonce),
      d1.prepare("UPDATE sessions SET revoked_at=? WHERE table_id=? AND role='host' AND session_id<>? AND revoked_at IS NULL AND EXISTS (SELECT 1 FROM tables WHERE table_id=? AND host_recovery_hash=? AND state_version=? AND mutation_nonce=?)").bind(timestamp, tableId, sessionId, tableId, nextRecoveryHash, nextVersion, mutationNonce),
      d1.prepare("INSERT INTO events(event_id,table_id,sequence,state_version,type,actor_player_id,affected_player_id,payload_json,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM tables WHERE table_id=? AND host_recovery_hash=? AND state_version=? AND mutation_nonce=?)").bind(id(), tableId, sequence, nextVersion, "host_recovered", player?.player_id ?? null, player?.player_id ?? null, eventPayload, timestamp, tableId, nextRecoveryHash, nextVersion, mutationNonce),
    ]);
    const tableWrite = results[0] as D1Result<unknown> | undefined;
    if (!tableWrite || Number(tableWrite.meta?.changes ?? 0) !== 1) return json({ ok: false, code: "SESSION_REVOKED", message: "Recovery capability was already used" }, { status: 409 });

    const current = await d1.prepare("SELECT * FROM tables WHERE table_id=?").bind(tableId).first<any>();
    const session = { session_id: sessionId, table_id: tableId, player_id: player?.player_id ?? null, role: "host" as const, csrf_hash: await hash(csrf), csrf_ciphertext: "", csrf_token: csrf };
    console.log(JSON.stringify({ component: "gfc-command", event: "host_recovered", tableId, resultingVersion: nextVersion }));
    return json({ ok: true, recoveryCapability: recovery, snapshot: await snapshot(current, session) }, { status: 200, headers: { "Set-Cookie": setCookie(request, tableId, token) } });
  } catch (error) {
    return json({ ok: false, code: "INVALID_TRANSITION", message: error instanceof Error ? error.message : "Recovery failed" }, { status: 400 });
  }
}
