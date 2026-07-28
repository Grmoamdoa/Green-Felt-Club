/* eslint-disable @typescript-eslint/no-explicit-any */
import { commandHash, db, id, json, now, randomToken, requireMutation, snapshot } from "../../../_lib/gfc";

type CommandBody = { expectedVersion?: number; idempotencyKey?: string; command?: { type?: string; seat?: number; name?: string } };
const hostCommands = new Set(["lock_lobby", "unlock_lobby", "start_game"]);
const playerCommands = new Set(["change_seat", "rename_player", "leave_table"]);
const allowedCommands = new Set([...hostCommands, ...playerCommands]);

async function replayForKey(d1: D1Database, sessionId: string, key: string, requestHash: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await d1.prepare("SELECT request_hash,response_json FROM idempotency_records WHERE session_id=? AND idempotency_key=? AND expires_at > ?").bind(sessionId, key, now()).first<any>();
    if (existing) {
      if (existing.request_hash !== requestHash) return json({ ok: false, code: "DUPLICATE_KEY_MISMATCH", message: "Idempotency key was reused" }, { status: 409 });
      const replay = JSON.parse(existing.response_json); replay.replayed = true; return json(replay);
    }
    if (attempt < 4) await new Promise((resolve) => setTimeout(resolve, 5));
  }
  return null;
}

export async function POST(request: Request, { params }: { params: Promise<{ tableId: string }> }) {
  const { tableId } = await params; const auth = await requireMutation(request, tableId); if (auth.error) return auth.error; const session = auth.session!;
  let key = ""; let requestHash = "";
  try {
    const body = await request.json() as CommandBody; key = String(body.idempotencyKey ?? ""); const command = body.command ?? {}; const expected = Number(body.expectedVersion);
    if (!key || !Number.isInteger(expected) || !command.type || !allowedCommands.has(command.type)) return json({ ok: false, code: "BAD_REQUEST", message: "Unsupported command envelope" }, { status: 400 });
    const d1 = db(); requestHash = commandHash(body); const existing = await d1.prepare("SELECT request_hash,response_json FROM idempotency_records WHERE session_id=? AND idempotency_key=? AND expires_at > ?").bind(session.session_id, key, now()).first<any>();
    if (existing) { if (existing.request_hash !== requestHash) return json({ ok: false, code: "DUPLICATE_KEY_MISMATCH", message: "Idempotency key was reused" }, { status: 409 }); const replay = JSON.parse(existing.response_json); replay.replayed = true; return json(replay); }
    const table = await d1.prepare("SELECT * FROM tables WHERE table_id=?").bind(tableId).first<any>(); if (!table) return json({ ok: false, code: "TABLE_NOT_FOUND", message: "Table not found" }, { status: 404 });
    if (table.status === "expired") return json({ ok: false, code: "TABLE_EXPIRED", message: "Table expired", currentVersion: table.state_version }, { status: 410 });
    if (hostCommands.has(command.type) && session.role !== "host") return json({ ok: false, code: "HOST_ONLY", message: "Host only" }, { status: 403 });
    if (Number(table.state_version) !== expected) return json({ ok: false, code: "STALE_STATE", message: "State is stale", currentVersion: table.state_version, snapshot: await snapshot(table, session) }, { status: 409 });
    if (["lock_lobby", "unlock_lobby", "start_game"].includes(command.type) && !["lobby_open", "lobby_locked"].includes(table.status)) return json({ ok: false, code: "INVALID_TRANSITION", message: "Lobby command is not valid in this state" }, { status: 409 });
    if (playerCommands.has(command.type) && !["lobby_open", "lobby_locked"].includes(table.status)) return json({ ok: false, code: command.type === "leave_table" ? "TABLE_ENDED" : "INVALID_TRANSITION", message: "Player lobby commands are closed" }, { status: 409 });
    const actor = session.player_id; const player = actor ? await d1.prepare("SELECT * FROM players WHERE player_id=? AND table_id=? AND status='active'").bind(actor, tableId).first<any>() : null; const all = (await d1.prepare("SELECT * FROM players WHERE table_id=? AND status='active' ORDER BY seat_number NULLS LAST, player_id").bind(tableId).all<any>()).results;
    if (playerCommands.has(command.type) && !player) return json({ ok: false, code: "SESSION_REVOKED", message: "Session is no longer active" }, { status: 403 });
    if (command.type === "start_game" && all.filter((p) => p.seat_number !== null).length < 2) return json({ ok: false, code: "INVALID_TRANSITION", message: "At least two seated players are required" }, { status: 422 });
    if (command.type === "change_seat") { const seat = Number(command.seat); if (!Number.isInteger(seat) || seat < 1 || seat > table.seat_count) return json({ ok: false, code: "BAD_REQUEST", message: "Invalid seat" }, { status: 400 }); if (all.some((p) => Number(p.seat_number) === seat && p.player_id !== actor)) return json({ ok: false, code: "SEAT_TAKEN", message: "Seat is taken" }, { status: 409 }); }
    if (command.type === "rename_player") { const renamed = String(command.name ?? "").normalize("NFC").trim(); if (!renamed || renamed.length > 24 || /[\p{C}]/u.test(renamed)) return json({ ok: false, code: "BAD_REQUEST", message: "Invalid name" }, { status: 400 }); if (all.some((p) => p.player_id !== actor && String(p.display_name).toLocaleLowerCase("en-US") === renamed.toLocaleLowerCase("en-US"))) return json({ ok: false, code: "NAME_TAKEN", message: "Name is taken" }, { status: 409 }); }
    const updated = now(); const renewal = new Date(Date.now() + 86400000).toISOString(); const nextVersion = expected + 1; const mutationNonce = randomToken(); const nextStatus = command.type === "lock_lobby" ? "lobby_locked" : command.type === "unlock_lobby" ? "lobby_open" : command.type === "start_game" ? "playing" : table.status; const nextPlayers = all.map((p) => ({ ...p })); const target = nextPlayers.find((p) => p.player_id === actor);
    if (command.type === "change_seat" && target) target.seat_number = Number(command.seat);
    if (command.type === "rename_player" && target) { target.display_name = String(command.name).normalize("NFC").trim(); target.normalized_name = target.display_name.toLocaleLowerCase("en-US"); }
    if (command.type === "leave_table" && target) { target.status = "left"; target.seat_number = null; }
    const base = JSON.parse(String(table.snapshot_json)); const nextSnapshot = JSON.stringify({ hand: base.hand ?? null, legalActions: base.legalActions ?? [] }); const sequence = Number((await d1.prepare("SELECT COALESCE(MAX(sequence),0) AS sequence FROM events WHERE table_id=?").bind(tableId).first<any>())?.sequence ?? 0) + 1; const event = { sequence, state_version: nextVersion, type: command.type, actor_player_id: actor, affected_player_id: target?.player_id ?? null, payload_json: JSON.stringify({ seat: command.seat, name: command.name }), created_at: updated }; const oldEvents = (await d1.prepare("SELECT sequence, state_version, type, actor_player_id, affected_player_id, payload_json, created_at FROM events WHERE table_id=? ORDER BY sequence DESC LIMIT 19").bind(tableId).all<any>()).results.reverse();
    const eventRows = [...oldEvents, event]; const projected = { ...table, status: nextStatus, state_version: nextVersion, snapshot_json: nextSnapshot, updated_at: updated }; const response = { ok: true, replayed: false, snapshot: await snapshot(projected, session, nextPlayers, eventRows), events: [{ sequence, stateVersion: nextVersion, type: command.type, actorPlayerId: actor, affectedPlayerId: target?.player_id ?? null, payload: { seat: command.seat, name: command.name }, createdAt: updated }] };
    const writes = [d1.prepare("UPDATE tables SET status=?, state_version=?, mutation_nonce=?, snapshot_json=?, updated_at=?, expires_at=CASE WHEN status IN ('lobby_open','lobby_locked','playing') THEN ? ELSE expires_at END WHERE table_id=? AND state_version=?").bind(nextStatus, nextVersion, mutationNonce, nextSnapshot, updated, renewal, tableId, expected)];
    if (playerCommands.has(command.type)) writes.push(d1.prepare("UPDATE players SET seat_number=?, display_name=?, normalized_name=?, status=?, updated_at=? WHERE player_id=? AND table_id=? AND status='active' AND EXISTS (SELECT 1 FROM tables WHERE table_id=? AND state_version=? AND mutation_nonce=? AND status IS NOT NULL)").bind(target?.seat_number ?? null, target?.display_name, target?.normalized_name, target?.status, updated, actor, tableId, tableId, nextVersion, mutationNonce));
    writes.push(d1.prepare("INSERT INTO events(event_id,table_id,sequence,state_version,type,actor_player_id,affected_player_id,payload_json,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM tables WHERE table_id=? AND state_version=? AND mutation_nonce=? AND status IS NOT NULL)").bind(id(), tableId, sequence, nextVersion, command.type, actor, target?.player_id ?? null, JSON.stringify({ seat: command.seat, name: command.name }), updated, tableId, nextVersion, mutationNonce));
    writes.push(d1.prepare("INSERT INTO idempotency_records(session_id,idempotency_key,request_hash,response_json,resulting_version,expires_at) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM tables WHERE table_id=? AND state_version=? AND mutation_nonce=? AND status IS NOT NULL)").bind(session.session_id, key, requestHash, JSON.stringify(response), nextVersion, new Date(Date.now() + 86400000).toISOString(), tableId, nextVersion, mutationNonce));
    const results = await d1.batch(writes); const tableWrite = results[0] as D1Result<unknown> | undefined; if (!tableWrite || Number(tableWrite.meta?.changes ?? 0) !== 1) { const replay = await replayForKey(d1, session.session_id, key, requestHash); if (replay) return replay; return json({ ok: false, code: "STALE_STATE", message: "State is stale", currentVersion: (await d1.prepare("SELECT state_version FROM tables WHERE table_id=?").bind(tableId).first<any>())?.state_version }, { status: 409 }); }
    return json(response);
  } catch (error) { if (key && requestHash) { const replay = await replayForKey(db(), session.session_id, key, requestHash); if (replay) return replay; } return json({ ok: false, code: "INVALID_TRANSITION", message: error instanceof Error ? error.message : "Command failed" }, { status: 400 }); }
}
