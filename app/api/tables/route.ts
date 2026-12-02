/* eslint-disable @typescript-eslint/no-explicit-any */
import { addHours, BadRequestError, commandHash, createCode, db, hash, id, json, normalizeName, now, randomToken, sameOrigin, seal, setCookie, snapshot, unseal } from "../_lib/gfc";

type CreateBody = { tableName?: string; name?: string; hostName?: string; seatCount?: number; startingStack?: number; smallBlind?: number; bigBlind?: number; hostMode?: "seated" | "observer"; idempotencyKey?: string };

export async function POST(request: Request) {
  if (!sameOrigin(request)) return json({ ok: false, code: "CSRF_FAILED", message: "Origin must match the request origin" }, { status: 403 });
  try {
    const body = await request.json() as CreateBody;
    const key = String(request.headers.get("idempotency-key") ?? body.idempotencyKey ?? "");
    if (!key || key.length > 128) return json({ ok: false, code: "BAD_REQUEST", message: "Idempotency-Key is required" }, { status: 400 });
    const tableName = normalizeName(body.tableName ?? body.name ?? "Friday Night", "Table name", 48); const hostName = normalizeName(body.hostName ?? "Alex", "Host name"); const seatCount = Number(body.seatCount ?? 6); const startingStack = Number(body.startingStack ?? 1000); const smallBlind = Number(body.smallBlind ?? 10); const bigBlind = Number(body.bigBlind ?? 20); const hostMode = body.hostMode === "observer" ? "observer" : "seated";
    if (!Number.isInteger(seatCount) || seatCount < 2 || seatCount > 8) throw new BadRequestError("Seat count must be an integer from 2 to 8.");
    if (!Number.isSafeInteger(startingStack) || !Number.isSafeInteger(startingStack * seatCount) || startingStack < 0) throw new BadRequestError("Starting stack must be a whole number within the supported range.");
    if (!Number.isSafeInteger(bigBlind) || !Number.isSafeInteger(bigBlind * 20) || bigBlind < 1) throw new BadRequestError("Big blind must be a positive whole number.");
    if (!Number.isSafeInteger(smallBlind) || smallBlind < 1 || smallBlind > bigBlind) throw new BadRequestError("Small blind must be a positive whole number no greater than the big blind.");
    if (startingStack < 20 * bigBlind) throw new BadRequestError("Starting stack must be at least 20 big blinds.");
    const requestHash = commandHash({ tableName: tableName.name, hostName: hostName.name, seatCount, startingStack, smallBlind, bigBlind, hostMode }); const d1 = db();
    const existing = await d1.prepare("SELECT request_hash, table_id, session_id, token_ciphertext, recovery_ciphertext, response_json FROM create_idempotency_records WHERE idempotency_key=? AND expires_at > ?").bind(key, now()).first<any>();
    if (existing) {
      if (existing.request_hash !== requestHash) return json({ ok: false, code: "DUPLICATE_KEY_MISMATCH", message: "Idempotency key was reused" }, { status: 409 });
      const response = JSON.parse(existing.response_json); response.replayed = true; response.recoveryCapability = await unseal(existing.recovery_ciphertext); return json(response, { status: 201, headers: { "Set-Cookie": setCookie(request, existing.table_id, await unseal(existing.token_ciphertext)) } });
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      const tableId = id(); const playerId = hostMode === "observer" ? null : id(); const sessionId = id(); const token = randomToken(); const csrf = randomToken(); const recovery = randomToken(); const created = now(); const expires = addHours(24); const code = createCode(); const base = { hand: null, legalActions: [] };
      const projectedTable = { table_id: tableId, tableId, code, name: tableName.name, status: "lobby_open", seat_count: seatCount, starting_stack: startingStack, small_blind: smallBlind, big_blind: bigBlind, state_version: 0, snapshot_json: JSON.stringify(base), created_at: created, updated_at: created, expires_at: expires } as any;
      const session = { session_id: sessionId, table_id: tableId, player_id: playerId, role: "host" as const, csrf_hash: await hash(csrf), csrf_ciphertext: "", csrf_token: csrf }; const playerRows = playerId ? [{ player_id: playerId, seat_number: 1, display_name: hostName.name, role: "host", status: "active", stack: startingStack }] : [];
      const response = { ok: true, replayed: false, joinUrl: new URL(`/join/${code}`, request.url).toString(), snapshot: await snapshot(projectedTable, session, playerRows, []) };
      const statements = [d1.prepare("INSERT INTO tables(table_id, code, name, status, seat_count, starting_stack, small_blind, big_blind, state_version, snapshot_json, host_recovery_hash, created_at, updated_at, expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(tableId, code, tableName.name, "lobby_open", seatCount, startingStack, smallBlind, bigBlind, 0, JSON.stringify(base), await hash(recovery), created, created, expires)];
      if (playerId) statements.push(d1.prepare("INSERT INTO players(player_id, table_id, seat_number, display_name, normalized_name, role, status, stack, created_at, updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(playerId, tableId, 1, hostName.name, hostName.normalized, "host", "active", startingStack, created, created));
      statements.push(d1.prepare("INSERT INTO sessions(session_id, table_id, player_id, role, token_hash, csrf_hash, csrf_ciphertext, created_at, last_seen_at) VALUES(?,?,?,?,?,?,?,?,?)").bind(sessionId, tableId, playerId, "host", await hash(token), await hash(csrf), await seal(csrf), created, created));
      statements.push(d1.prepare("INSERT INTO create_idempotency_records(idempotency_key,request_hash,table_id,session_id,token_ciphertext,recovery_ciphertext,response_json,expires_at) VALUES(?,?,?,?,?,?,?,?)").bind(key, requestHash, tableId, sessionId, await seal(token), await seal(recovery), JSON.stringify(response), expires));
      try { await d1.batch(statements); return json({ ...response, recoveryCapability: recovery }, { status: 201, headers: { "Set-Cookie": setCookie(request, tableId, token) } }); } catch (error) {
        if (String(error).includes("UNIQUE constraint failed: tables.code")) continue;
        const raced = await d1.prepare("SELECT request_hash, table_id, token_ciphertext, recovery_ciphertext, response_json FROM create_idempotency_records WHERE idempotency_key=?").bind(key).first<any>();
        if (raced) { if (raced.request_hash !== requestHash) return json({ ok: false, code: "DUPLICATE_KEY_MISMATCH", message: "Idempotency key was reused" }, { status: 409 }); const replay = JSON.parse(raced.response_json); replay.replayed = true; replay.recoveryCapability = await unseal(raced.recovery_ciphertext); return json(replay, { status: 201, headers: { "Set-Cookie": setCookie(request, raced.table_id, await unseal(raced.token_ciphertext)) } }); }
        throw error;
      }
    }
    return json({ ok: false, code: "INVALID_TRANSITION", message: "Unable to allocate a unique table code" }, { status: 503 });
  } catch (error) { const badRequest = error instanceof BadRequestError || error instanceof Error && error.message === "BAD_REQUEST"; return json({ ok: false, code: badRequest ? "BAD_REQUEST" : "INVALID_TRANSITION", message: error instanceof Error ? error.message : "Unable to create table" }, { status: 400 }); }
}

export async function GET() { return json({ ok: false, code: "BAD_REQUEST", message: "Use the POST create route" }, { status: 405 }); }
