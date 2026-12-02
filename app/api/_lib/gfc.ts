import { env } from "cloudflare:workers";
import { secureCookieAttribute } from "./cookie-policy";

export type Role = "host" | "player";
export type TableRow = Record<string, unknown> & { table_id: string; state_version: number; status: string };
export type Session = { session_id: string; table_id: string; player_id: string | null; role: Role; csrf_hash: string; csrf_ciphertext: string; csrf_token?: string };

export class BadRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadRequestError";
  }
}

const encoder = new TextEncoder();
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function db() { return env.DB; }
export function id() { return crypto.randomUUID(); }
export function now() { return new Date().toISOString(); }
export function addHours(hours: number) { return new Date(Date.now() + hours * 3600000).toISOString(); }
export function json<T>(value: T, init?: ResponseInit) { return Response.json(value, init); }
export function base64url(bytes: Uint8Array) { return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, ""); }
export function fromBase64url(value: string) { const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4); return new Uint8Array(atob(padded).split("").map((char) => char.charCodeAt(0))); }
export function randomToken() { const bytes = new Uint8Array(32); crypto.getRandomValues(bytes); return base64url(bytes); }
export async function hash(value: string) { return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)))); }
export function constantTimeEqual(left: string, right: string) { let difference = left.length ^ right.length; const length = Math.max(left.length, right.length); for (let i = 0; i < length; i++) difference |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0); return difference === 0; }
function runtimeSecret() { const configured = (env as unknown as Record<string, unknown>).GFC_RATE_LIMIT_SALT ?? (env as unknown as Record<string, unknown>).COMPATIBILITY_PROBE_SECRET; return typeof configured === "string" && configured.length >= 16 ? configured : null; }
async function encryptionKey() { const secret = runtimeSecret(); if (!secret) throw new Error("RUNTIME_SECRET_UNAVAILABLE"); return crypto.subtle.importKey("raw", new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(secret))), "AES-GCM", false, ["encrypt", "decrypt"]); }
export async function seal(value: string) { const iv = new Uint8Array(12); crypto.getRandomValues(iv); const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await encryptionKey(), encoder.encode(value))); const output = new Uint8Array(iv.length + encrypted.length); output.set(iv); output.set(encrypted, iv.length); return base64url(output); }
export async function unseal(value: string) { const bytes = fromBase64url(value); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, await encryptionKey(), bytes.slice(12))); }
export function normalizeName(value: unknown, label = "Name", maxLength = 24) {
  const name = String(value ?? "").normalize("NFC").trim();
  if (!name) throw new BadRequestError(`${label} is required.`);
  if (name.length > maxLength) throw new BadRequestError(`${label} must be ${maxLength} characters or fewer.`);
  if (/[\p{C}]/u.test(name)) throw new BadRequestError(`${label} contains an unsupported control character.`);
  return { name, normalized: name.toLocaleLowerCase("en-US") };
}
export function normalizeCode(value: unknown) { return String(value ?? "").trim().toUpperCase().replace(/[^A-Z2-9]/g, ""); }
export function tableCookie(tableId: string) { return `gfc_session_${tableId}`; }
export function cookie(request: Request, name: string) {
  return (request.headers.get("cookie") ?? "").split(";").map((v) => v.trim()).find((v) => v.startsWith(`${name}=`))?.slice(name.length + 1) ?? null;
}
export function setCookie(request: Request, tableId: string, token: string) { return `${tableCookie(tableId)}=${token}; Path=/api/tables/${tableId}; Max-Age=604800${secureCookieAttribute(request.url)}; HttpOnly; SameSite=Lax`; }
export function clearCookie(request: Request, tableId: string) { return `${tableCookie(tableId)}=; Path=/api/tables/${tableId}; Max-Age=0${secureCookieAttribute(request.url)}; HttpOnly; SameSite=Lax`; }
export function createCode() { const bytes = new Uint8Array(4); crypto.getRandomValues(bytes); return Array.from(bytes, (value) => alphabet[value % alphabet.length]).join(""); }
export function sameOrigin(request: Request) { const origin = request.headers.get("origin"); return Boolean(origin) && origin === new URL(request.url).origin; }
export async function authenticate(request: Request, tableId: string) {
  const d1 = db(); const timestamp = now(); const retentionCutoff = new Date(Date.now() - 7 * 86400000).toISOString();
  const token = cookie(request, tableCookie(tableId));
  if (!token) {
    await d1.batch([
      d1.prepare("UPDATE tables SET status = 'expired', updated_at = ? WHERE table_id = ? AND status IN ('lobby_open','lobby_locked','playing','paused','paused_invariant') AND expires_at <= ?").bind(timestamp, tableId, timestamp),
      d1.prepare("DELETE FROM tables WHERE table_id = ? AND status = 'ended' AND ended_at IS NOT NULL AND ended_at <= ?").bind(tableId, retentionCutoff),
    ]);
    return null;
  }
  const tokenHash = await hash(token);
  const results = await d1.batch([
    d1.prepare("UPDATE tables SET status = 'expired', updated_at = ? WHERE table_id = ? AND status IN ('lobby_open','lobby_locked','playing','paused','paused_invariant') AND expires_at <= ?").bind(timestamp, tableId, timestamp),
    d1.prepare("DELETE FROM tables WHERE table_id = ? AND status = 'ended' AND ended_at IS NOT NULL AND ended_at <= ?").bind(tableId, retentionCutoff),
    d1.prepare("SELECT s.session_id, s.table_id, s.player_id, s.role, s.csrf_hash, s.csrf_ciphertext FROM sessions s LEFT JOIN players p ON p.player_id=s.player_id AND p.table_id=s.table_id WHERE s.table_id=? AND s.token_hash=? AND s.revoked_at IS NULL AND (s.player_id IS NULL OR p.status IN ('active','sitting_out')) LIMIT 1").bind(tableId, tokenHash),
    d1.prepare("UPDATE sessions SET last_seen_at=? WHERE table_id=? AND token_hash=? AND revoked_at IS NULL AND (player_id IS NULL OR EXISTS (SELECT 1 FROM players WHERE players.player_id=sessions.player_id AND players.table_id=sessions.table_id AND players.status IN ('active','sitting_out')))").bind(timestamp, tableId, tokenHash),
  ]);
  const row = ((results[2] as D1Result<Session>).results?.[0] ?? null) as Session | null;
  if (row) {
    try { row.csrf_token = await unseal(row.csrf_ciphertext); } catch { return null; }
  }
  return row ?? null;
}
export async function requireMutation(request: Request, tableId: string) {
  if (!sameOrigin(request)) return { error: json({ ok: false, code: "CSRF_FAILED", message: "Same-origin request required" }, { status: 403 }) };
  const session = await authenticate(request, tableId);
  if (!session) return { error: json({ ok: false, code: "SESSION_REQUIRED", message: "Session required" }, { status: 401 }) };
  const csrf = request.headers.get("x-gfc-csrf") ?? "";
  if (!constantTimeEqual(await hash(csrf), session.csrf_hash)) return { error: json({ ok: false, code: "CSRF_FAILED", message: "CSRF validation failed" }, { status: 403 }) };
  return { session };
}
export async function expire(tableId: string) {
  const d1 = db(); const timestamp = now(); const retentionCutoff = new Date(Date.now() - 7 * 86400000).toISOString();
  await d1.batch([
    d1.prepare("UPDATE tables SET status = 'expired', updated_at = ? WHERE table_id = ? AND status IN ('lobby_open','lobby_locked','playing','paused','paused_invariant') AND expires_at <= ?").bind(timestamp, tableId, timestamp),
    d1.prepare("DELETE FROM tables WHERE table_id = ? AND status = 'ended' AND ended_at IS NOT NULL AND ended_at <= ?").bind(tableId, retentionCutoff),
  ]);
}
export async function getTable(tableId: string) { return db().prepare("SELECT * FROM tables WHERE table_id = ?").bind(tableId).first<TableRow>(); }
export async function players(tableId: string) { return db().prepare("SELECT player_id, seat_number, display_name, role, status, stack FROM players WHERE table_id = ? ORDER BY seat_number NULLS LAST, player_id").bind(tableId).all<Record<string, unknown>>(); }
export async function snapshot(table: TableRow, session: Session | null, playerRows?: Record<string, unknown>[], eventRowsOverride?: Record<string, unknown>[]) {
  let resolvedPlayers = playerRows; let resolvedEvents = eventRowsOverride;
  if (!resolvedPlayers || !resolvedEvents) {
    const d1 = db(); const statements: D1PreparedStatement[] = [];
    if (!resolvedPlayers) statements.push(d1.prepare("SELECT player_id, seat_number, display_name, role, status, stack FROM players WHERE table_id = ? ORDER BY seat_number NULLS LAST, player_id").bind(table.table_id));
    if (!resolvedEvents) statements.push(d1.prepare("SELECT sequence, state_version, type, actor_player_id, affected_player_id, payload_json, created_at FROM events WHERE table_id = ? ORDER BY sequence DESC LIMIT 20").bind(table.table_id));
    const results = await d1.batch(statements); let resultIndex = 0;
    if (!resolvedPlayers) resolvedPlayers = ((results[resultIndex++] as D1Result<Record<string, unknown>>).results ?? []) as Record<string, unknown>[];
    if (!resolvedEvents) resolvedEvents = [...(((results[resultIndex] as D1Result<Record<string, unknown>>).results ?? []) as Record<string, unknown>[])].reverse();
  }
  const list = (resolvedPlayers ?? []).map((p) => ({ playerId: p.player_id, seat: p.seat_number, name: p.display_name, role: p.role, status: p.status, stack: p.stack }));
  const base = JSON.parse(String(table.snapshot_json ?? "{}"));
  const hand = base.hand ?? null;
  const viewerPlayer = session?.player_id ? list.find((player) => player.playerId === session.player_id) : null;
  const isCurrentViewer = Boolean(hand && viewerPlayer && viewerPlayer.seat !== null && viewerPlayer.seat === hand.actionSeat && viewerPlayer.status === "active");
  const playerActions = isCurrentViewer ? (Array.isArray(base.legalActions) ? [...base.legalActions] : []) : [];
  const betweenHands = !hand || hand.street === "settled";
  if (session?.player_id && betweenHands && ["playing", "paused"].includes(String(table.status))) playerActions.push("request_top_up");
  const hostActions: string[] = [];
  if (session?.role === "host") {
    if (["lobby_open", "lobby_locked"].includes(table.status)) hostActions.push(table.status === "lobby_open" ? "lock_lobby" : "unlock_lobby");
    if (table.status === "lobby_open" || table.status === "lobby_locked") hostActions.push("start_game");
    if (table.status === "playing") {
      if (!hand || hand.street === "settled") hostActions.push("start_hand");
      if (hand?.awaitingStreetConfirmation) hostActions.push(`confirm_${hand.awaitingStreetConfirmation}`);
      if (hand?.street === "showdown") { hostActions.push("select_pot_winners"); if (hand.pots?.every((pot: { id: string }) => Object.prototype.hasOwnProperty.call(hand.pendingWinners ?? {}, pot.id))) hostActions.push("confirm_settlement"); }
      if (hand?.actionSeat !== null && hand?.actionSeat !== undefined) hostActions.push("host_resolve_actor");
    }
    if (["playing", "paused", "paused_invariant"].includes(String(table.status))) {
      if (table.status === "playing") hostActions.push("pause_game");
      if (table.status === "paused") hostActions.push("resume_game");
      if (base.admin?.undo) hostActions.push("undo_latest");
      if (!betweenHands) hostActions.push("cancel_hand");
      if (betweenHands) hostActions.push("correct_stack", "sit_out_player", "return_player", "remove_player", "set_dealer", "set_blinds", "transfer_host", "end_game");
      if (betweenHands && Object.keys(base.admin?.topUpRequests ?? {}).length) hostActions.push("approve_top_up", "reject_top_up");
      hostActions.push("rotate_host_recovery");
    }
  }
  const eventRows = resolvedEvents ?? [];
  const topUpRequests = base.admin?.topUpRequests ?? {};
  const visibleTopUps = session?.role === "host" ? topUpRequests : session?.player_id && topUpRequests[session.player_id] ? { [session.player_id]: topUpRequests[session.player_id] } : {};
  return { schemaVersion: 1, tableId: table.table_id, code: table.code, name: table.name, status: table.status, version: table.state_version, seatCount: table.seat_count, settings: { startingStack: table.starting_stack, smallBlind: table.small_blind, bigBlind: table.big_blind }, viewer: { sessionId: session?.session_id ?? "", role: session?.role ?? "player", playerId: session?.player_id ?? null, csrfToken: session?.csrf_token ?? "" }, players: list, hand, summary: base.summary ?? null, management: { topUpRequests: visibleTopUps }, legalActions: [...playerActions, ...hostActions], recentEvents: eventRows.map((e) => ({ sequence: e.sequence, stateVersion: e.state_version, type: e.type, actorPlayerId: e.actor_player_id, affectedPlayerId: e.affected_player_id, payload: JSON.parse(String(e.payload_json)), createdAt: e.created_at })), createdAt: table.created_at, updatedAt: table.updated_at, expiresAt: table.expires_at };
}
export function commandHash(value: unknown) { return JSON.stringify(value); }
export async function limiter(request: Request, kind: "lookup" | "join") {
  const identity = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "anonymous";
  const secret = runtimeSecret(); if (!secret) return { allowed: false, retryAfter: 300, unavailable: true };
  const key = await hash(`${secret}:${kind}:${identity}`);
  const timestamp = Date.now(); const timestampIso = new Date(timestamp).toISOString(); const window = Math.floor(timestamp / 300000) * 300000; const expires = new Date(window + 300000).toISOString();
  const limit = kind === "lookup" ? 30 : 10;
  const result = await db().prepare("INSERT INTO rate_limits(bucket_key, window_started_at, request_count, expires_at) VALUES(?,?,1,?) ON CONFLICT(bucket_key) DO UPDATE SET window_started_at=CASE WHEN rate_limits.expires_at <= ? THEN excluded.window_started_at ELSE rate_limits.window_started_at END, request_count=CASE WHEN rate_limits.expires_at <= ? THEN 1 ELSE rate_limits.request_count + 1 END, expires_at=CASE WHEN rate_limits.expires_at <= ? THEN excluded.expires_at ELSE rate_limits.expires_at END WHERE rate_limits.expires_at <= ? OR rate_limits.request_count < ? RETURNING request_count, expires_at").bind(key, new Date(window).toISOString(), expires, timestampIso, timestampIso, timestampIso, timestampIso, limit).first<{ request_count: number; expires_at: string }>();
  if (!result) return { allowed: false, retryAfter: Math.max(1, Math.ceil((window + 300000 - timestamp) / 1000)) };
  return { allowed: true, retryAfter: 0 };
}
