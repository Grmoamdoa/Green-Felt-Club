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

export async function submitCreateTable<T extends object>(input: CreateTableInput, idempotencyKey: string, fetcher: typeof fetch = fetch) {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const response = await fetcher("/api/tables", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey, ...(origin ? { "Origin": origin } : {}) },
    body: JSON.stringify(input),
  });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(response.ok
      ? "Unable to create table: the server returned an invalid response."
      : `Unable to create table (HTTP ${response.status}). Check your connection and try again.`);
  }
  if (!isJsonRecord(payload)) throw new Error("Unable to create table: the server returned an invalid response.");
  if (!response.ok) throw new Error(typeof payload.message === "string" ? payload.message : `Unable to create table (HTTP ${response.status}).`);
  const snapshot = payload.snapshot;
  if (!isJsonRecord(snapshot) || typeof snapshot.tableId !== "string" || typeof snapshot.code !== "string" || typeof snapshot.name !== "string" || typeof payload.joinUrl !== "string" || typeof payload.recoveryCapability !== "string" || !payload.recoveryCapability) {
    throw new Error("Unable to create table: the server returned an incomplete response.");
  }
  return {
    snapshot: snapshot as T,
    joinUrl: payload.joinUrl,
    recoveryCapability: payload.recoveryCapability,
    replayed: payload.replayed === true,
  };
}

export function formatCreateError(reason: unknown) {
  const message = reason instanceof Error ? reason.message : String(reason ?? "");
  if (/failed to fetch|networkerror|network request|load failed|offline/i.test(message)) return "Unable to reach the server. Check your connection and try again.";
  return message || "Unable to create table. Check your connection and try again.";
}
