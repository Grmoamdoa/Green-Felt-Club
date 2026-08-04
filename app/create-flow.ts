import { createBrowserUuid } from "./browser-uuid.ts";

export type Screen = "start" | "create" | "hostLobby" | "gameplay";

export type CreateTableInput = {
  tableName: string;
  hostName: string;
  seatCount: number;
  startingStack: number;
  smallBlind: number;
  bigBlind: number;
  hostMode: "seated" | "observer";
};

type CreateAttempt = { fingerprint: string; key: string };

export type CreateResponseDiagnostics = {
  kind: "network" | "response-read" | "invalid-response" | "api-error" | "incomplete-response" | "success";
  httpStatus?: number;
  statusText?: string;
  contentType?: string;
  responseCode?: string;
  responseSnippet?: string;
  payloadKeys?: string[];
  causeName?: string;
};

export class CreateTableError extends Error {
  readonly diagnostics: CreateResponseDiagnostics;

  constructor(message: string, diagnostics: CreateResponseDiagnostics) {
    super(message);
    this.name = "CreateTableError";
    this.diagnostics = diagnostics;
  }
}

export function canApplyHostRestore(currentScreen: Screen) {
  return currentScreen === "start";
}

export function createRequestFingerprint(input: CreateTableInput) {
  return JSON.stringify(input);
}

export class CreateSubmissionCoordinator {
  private busy = false;
  private attempt: CreateAttempt | null = null;

  get isBusy() {
    return this.busy;
  }

  begin(input: CreateTableInput, makeKey: () => string = createBrowserUuid) {
    if (this.busy) return null;
    const fingerprint = createRequestFingerprint(input);
    if (!this.attempt || this.attempt.fingerprint !== fingerprint) this.attempt = { fingerprint, key: makeKey() };
    this.busy = true;
    return this.attempt.key;
  }

  finish() {
    this.busy = false;
  }

  complete() {
    this.busy = false;
    this.attempt = null;
  }
}

export function validateCreateTable(input: CreateTableInput) {
  if (!input.tableName) return "Table name is required.";
  if (input.tableName.length > 48) return "Table name must be 48 characters or fewer.";
  if (/[\p{C}]/u.test(input.tableName)) return "Table name contains an unsupported control character.";
  if (!input.hostName) return "Host name is required.";
  if (input.hostName.length > 24) return "Host name must be 24 characters or fewer.";
  if (/[\p{C}]/u.test(input.hostName)) return "Host name contains an unsupported control character.";
  if (!Number.isInteger(input.seatCount) || input.seatCount < 2 || input.seatCount > 8) return "Choose between 2 and 8 seats.";
  if (!Number.isSafeInteger(input.startingStack) || !Number.isSafeInteger(input.startingStack * input.seatCount) || !Number.isSafeInteger(input.smallBlind) || !Number.isSafeInteger(input.bigBlind) || input.startingStack < 0 || input.smallBlind < 1 || input.bigBlind < input.smallBlind || !Number.isSafeInteger(input.bigBlind * 20)) {
    return "Use positive integer blinds and a whole-number starting stack.";
  }
  if (input.startingStack < input.bigBlind * 20) return "The starting stack must be at least 20 big blinds.";
  return null;
}

type JsonRecord = Record<string, unknown>;

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeResponseText(value: unknown, maxLength = 240) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "(empty)";
  return text
    .replace(/Bearer\s+[^\s,'"}]+/gi, "Bearer [redacted]")
    .replace(/((?:["']?)(?:authorization|cookie|set-cookie|token|secret|password|recovery(?:capability|key)?|csrf(?:token)?|idempotency[-_ ]?key)(?:["']?\s*[:=]\s*))(?:(?:"[^"]*")|(?:'[^']*')|[^,;}\s]+)/gi, "$1[redacted]")
    .slice(0, maxLength);
}

function responseSnippet(rawBody: string, payload: unknown, likelyJson: boolean) {
  if (!isJsonRecord(payload)) return likelyJson ? `json-type=${Array.isArray(payload) ? "array" : payload === null ? "null-or-invalid" : typeof payload}` : safeResponseText(rawBody);
  const keys = Object.keys(payload).slice(0, 16);
  const visible = ["ok", "code", "message", "error", "status"].flatMap((key) => {
    const value = payload[key];
    return value === undefined ? [] : [`${key}=${safeResponseText(value, 120)}`];
  });
  return visible.length ? visible.join("; ").slice(0, 240) : `keys=${keys.join(",") || "(none)"}`;
}

function responseInfo(response: Response, rawBody: string, payload: unknown, kind: CreateResponseDiagnostics["kind"]): CreateResponseDiagnostics {
  const contentType = response.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  const likelyJson = Boolean(contentType?.includes("json")) || /^[\s]*[\[{]/.test(rawBody);
  return {
    kind,
    httpStatus: response.status,
    statusText: safeResponseText(response.statusText, 80),
    ...(contentType ? { contentType } : {}),
    ...(isJsonRecord(payload) && typeof payload.code === "string" ? { responseCode: safeResponseText(payload.code, 80) } : {}),
    responseSnippet: responseSnippet(rawBody, payload, likelyJson),
    ...(isJsonRecord(payload) ? { payloadKeys: Object.keys(payload).slice(0, 16) } : {}),
  };
}

export function getCreateFailureDiagnostics(reason: unknown): CreateResponseDiagnostics & { errorName: string; errorMessage: string } {
  if (reason instanceof CreateTableError) {
    return {
      ...reason.diagnostics,
      errorName: reason.diagnostics.causeName ?? reason.name,
      errorMessage: reason.message,
    };
  }
  return {
    kind: "network",
    causeName: reason instanceof Error ? reason.name : undefined,
    errorName: reason instanceof Error ? reason.name : typeof reason,
    errorMessage: reason instanceof Error ? reason.message : String(reason ?? ""),
  };
}

export async function submitCreateTable<T extends object>(input: CreateTableInput, idempotencyKey: string, fetcher: typeof fetch = fetch) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  let response: Response;
  try {
    response = await fetcher("/api/tables", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey, ...(origin ? { "Origin": origin } : {}) },
      body: JSON.stringify(input),
    });
  } catch (reason) {
    throw new CreateTableError(reason instanceof Error ? reason.message : String(reason ?? "Unable to reach the server."), {
      kind: "network",
      causeName: reason instanceof Error ? reason.name : typeof reason,
    });
  }

  let payload: unknown;
  let rawBody = "";
  try {
    rawBody = await response.text();
  } catch (reason) {
    throw new CreateTableError(response.ok
      ? "Unable to create table: the server returned an invalid response."
      : `Unable to create table (HTTP ${response.status}). Check your connection and try again.`, {
      ...responseInfo(response, rawBody, null, "response-read"),
      causeName: reason instanceof Error ? reason.name : typeof reason,
    });
  }
  try {
    payload = JSON.parse(rawBody);
  } catch (reason) {
    throw new CreateTableError(response.ok
      ? "Unable to create table: the server returned an invalid response."
      : `Unable to create table (HTTP ${response.status}). Check your connection and try again.`, {
      ...responseInfo(response, rawBody, null, "invalid-response"),
      causeName: reason instanceof Error ? reason.name : typeof reason,
    });
  }
  const diagnostics = responseInfo(response, rawBody, payload, response.ok ? "success" : "api-error");
  if (!isJsonRecord(payload)) throw new CreateTableError("Unable to create table: the server returned an invalid response.", diagnostics);
  if (!response.ok) throw new CreateTableError(typeof payload.message === "string" ? payload.message : `Unable to create table (HTTP ${response.status}).`, diagnostics);
  const snapshot = payload.snapshot;
  if (!isJsonRecord(snapshot) || typeof snapshot.tableId !== "string" || typeof snapshot.code !== "string" || typeof snapshot.name !== "string" || typeof payload.joinUrl !== "string" || typeof payload.recoveryCapability !== "string" || !payload.recoveryCapability) {
    throw new CreateTableError("Unable to create table: the server returned an incomplete response.", diagnostics);
  }
  return {
    snapshot: snapshot as T,
    joinUrl: payload.joinUrl,
    recoveryCapability: payload.recoveryCapability,
    replayed: payload.replayed === true,
    responseDiagnostics: diagnostics,
  };
}

export function formatCreateError(reason: unknown) {
  const message = reason instanceof Error ? reason.message : String(reason ?? "");
  if (/failed to fetch|networkerror|network request|load failed|offline/i.test(message)) return "Unable to reach the server. Check your connection and try again.";
  return message || "Unable to create table. Check your connection and try again.";
}
