import { env } from "cloudflare:workers";

const PROBE_ID = "private-sites-compatibility";
const COOKIE_NAME = "__Secure-gfc-compatibility";
const COOKIE_PATH = "/api/compatibility-probe";
const SESSION_MAX_AGE_SECONDS = 15 * 60;

type ProbeRow = {
  state_version: number;
  session_token_hash: string | null;
};

function json(body: unknown, init: ResponseInit = {}) {
  return Response.json(body, {
    ...init,
    headers: {
      "Cache-Control": "private, no-store",
      ...(init.headers ?? {}),
    },
  });
}

function parseCookie(request: Request, name: string) {
  const prefix = `${name}=`;
  return request.headers
    .get("Cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length) ?? null;
}

function encodeBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left: string, right: string) {
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (left.charCodeAt(index) || 0) ^ (right.charCodeAt(index) || 0);
  }
  return difference === 0;
}

function sessionCookie(token: string) {
  return `${COOKIE_NAME}=${token}; Path=${COOKIE_PATH}; Max-Age=${SESSION_MAX_AGE_SECONDS}; Secure; HttpOnly; SameSite=Lax`;
}

function etag(version: number) {
  return `"v${version}"`;
}

async function currentProbe() {
  return env.DB.prepare(
    "SELECT state_version, session_token_hash FROM compatibility_probe WHERE id = ?",
  ).bind(PROBE_ID).first<ProbeRow>();
}

async function requireSession(request: Request) {
  const token = parseCookie(request, COOKIE_NAME);
  const probe = await currentProbe();
  if (!token || !probe || !probe.session_token_hash || !constantTimeEqual(await sha256(token), probe.session_token_hash)) return null;
  return probe;
}

function log(event: string, fields: Record<string, unknown> = {}) {
  // Do not include cookies, raw token hashes, or runtime secret values.
  console.log(JSON.stringify({ component: "compatibility-probe", event, ...fields }));
}

/** Begin a private probe session, then refresh with GET to prove cookie restoration. */
export async function POST(request: Request) {
  let payload: { action?: string; expectedVersion?: number } = {};
  try {
    payload = await request.json();
  } catch {
    // An empty request intentionally starts a fresh probe session.
  }

  if (payload.action === "cas") {
    if (!Number.isInteger(payload.expectedVersion) || (payload.expectedVersion ?? -1) < 0) {
      return json({ ok: false, code: "BAD_REQUEST" }, { status: 400 });
    }

    const probe = await requireSession(request);
    if (!probe) return json({ ok: false, code: "SESSION_REQUIRED" }, { status: 401 });

    const now = new Date().toISOString();
    // The conditional write and resulting-state read are one ordered D1 batch.
    // `changes === 1` is the authoritative CAS success condition; the batch is
    // deliberately not treated as a read/modify/write lock.
    const [write, read] = await env.DB.batch([
      env.DB.prepare(
        "UPDATE compatibility_probe SET state_version = state_version + 1, updated_at = ? WHERE id = ? AND state_version = ?",
      ).bind(now, PROBE_ID, payload.expectedVersion),
      env.DB.prepare(
        "SELECT state_version, session_token_hash FROM compatibility_probe WHERE id = ?",
      ).bind(PROBE_ID),
    ]);
    const updated = read.results[0] as ProbeRow | undefined;

    if (write.meta.changes !== 1) {
      log("cas_stale", { expectedVersion: payload.expectedVersion, currentVersion: updated?.state_version ?? null });
      return json({ ok: false, code: "STALE_STATE", currentVersion: updated?.state_version ?? null }, { status: 409 });
    }

    log("cas_applied", { expectedVersion: payload.expectedVersion, resultingVersion: updated?.state_version ?? null });
    return json({ ok: true, version: updated?.state_version }, { headers: { ETag: etag(updated?.state_version ?? 0) } });
  }

  const token = encodeBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const now = new Date().toISOString();
  const tokenHash = await sha256(token);
  await env.DB.batch([
    env.DB.prepare(
      "INSERT OR IGNORE INTO compatibility_probe (id, state_version, session_token_hash, created_at, updated_at) VALUES (?, 0, ?, ?, ?)",
    ).bind(PROBE_ID, tokenHash, now, now),
    env.DB.prepare(
      "UPDATE compatibility_probe SET session_token_hash = ?, updated_at = ? WHERE id = ?",
    ).bind(tokenHash, now, PROBE_ID),
  ]);

  const probe = await currentProbe();
  log("session_started", { secretAvailable: Boolean(env.COMPATIBILITY_PROBE_SECRET), version: probe?.state_version ?? null });
  return json(
    {
      ok: true,
      version: probe?.state_version ?? 0,
      secretAvailable: Boolean(env.COMPATIBILITY_PROBE_SECRET),
      probeUrl: new URL(COOKIE_PATH, request.url).toString(),
    },
    { status: 201, headers: { "Set-Cookie": sessionCookie(token), ETag: etag(probe?.state_version ?? 0) } },
  );
}

/** Authenticated state/poll route. A matching version returns no body (304). */
export async function GET(request: Request) {
  const probe = await requireSession(request);
  if (!probe) return json({ ok: false, code: "SESSION_REQUIRED" }, { status: 401 });

  const versionTag = etag(probe.state_version);
  if (request.headers.get("If-None-Match") === versionTag) {
    log("poll_not_modified", { version: probe.state_version });
    return new Response(null, { status: 304, headers: { ETag: versionTag, "Cache-Control": "private, no-store" } });
  }

  log("poll_state", { version: probe.state_version, secretAvailable: Boolean(env.COMPATIBILITY_PROBE_SECRET) });
  return json(
    { ok: true, version: probe.state_version, secretAvailable: Boolean(env.COMPATIBILITY_PROBE_SECRET) },
    { headers: { ETag: versionTag } },
  );
}
