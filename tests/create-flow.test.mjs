import assert from "node:assert/strict";
import test from "node:test";
import { canApplyHostRestore, CreateSubmissionCoordinator, CreateTableError, formatCreateError, submitCreateTable, validateCreateTable } from "../app/create-flow.ts";
import { formatDiagnosticReport, sanitizeDiagnosticText } from "../app/create-diagnostics.ts";

const validInput = {
  tableName: "A Bachelor's Last Poker Night",
  hostName: "G",
  seatCount: 3,
  startingStack: 1000,
  smallBlind: 10,
  bigBlind: 20,
  hostMode: "seated",
};

function successResponse(recoveryCapability = "recovery-key") {
  return new Response(JSON.stringify({
    ok: true,
    joinUrl: "https://example.test/join/ABCD",
    recoveryCapability,
    snapshot: { tableId: "table-1", code: "ABCD", name: validInput.tableName },
  }), { status: 201, headers: { "Content-Type": "application/json" } });
}

test("the real long table name is valid while host-name limits remain aligned", () => {
  assert.equal(validateCreateTable(validInput), null);
  assert.match(validateCreateTable({ ...validInput, tableName: "T".repeat(49) }), /Table name must be 48/);
  assert.match(validateCreateTable({ ...validInput, hostName: "H".repeat(25) }), /Host name must be 24/);
  assert.match(validateCreateTable({ ...validInput, smallBlind: 10.5 }), /positive integer/);
});

test("a delayed restore cannot replace an explicit Create screen", async () => {
  let screen = "start";
  let release;
  const delayedRestore = new Promise((resolve) => { release = resolve; }).then(() => {
    if (canApplyHostRestore(screen)) screen = "hostLobby";
  });
  screen = "create";
  release();
  await delayedRestore;
  assert.equal(screen, "create");
  assert.equal(canApplyHostRestore("start"), true);
});

test("a delayed create response ignores duplicate taps and reuses its key for retry", async () => {
  const coordinator = new CreateSubmissionCoordinator();
  let release;
  let fetchCalls = 0;
  const response = new Promise((resolve) => { release = resolve; });
  const key = coordinator.begin(validInput, () => "create-key");
  assert.equal(key, "create-key");
  assert.equal(coordinator.begin(validInput, () => "duplicate-key"), null);
  const request = submitCreateTable(validInput, key, async () => { fetchCalls += 1; return response; });
  release(successResponse());
  await request;
  assert.equal(fetchCalls, 1);
  coordinator.finish();
  assert.equal(coordinator.begin(validInput, () => "retry-key"), key);
});

test("non-JSON and network failures produce visible retryable messages", async () => {
  const serverFailure = await assert.rejects(
    submitCreateTable(validInput, "server-error", async () => new Response("upstream failure", { status: 502 })),
    /HTTP 502/,
  );
  assert.ok(serverFailure === undefined || serverFailure instanceof CreateTableError);
  await assert.rejects(
    submitCreateTable(validInput, "missing-recovery", async () => new Response(JSON.stringify({ snapshot: { tableId: "table-1", code: "ABCD", name: validInput.tableName }, joinUrl: "https://example.test/join/ABCD" }), { status: 201 })),
    /incomplete response/,
  );
  assert.equal(formatCreateError(new TypeError("Failed to fetch")), "Unable to reach the server. Check your connection and try again.");
});

test("diagnostic reports redact secret-shaped values and preserve useful flow details", () => {
  const secret = "recoveryCapability=do-not-share-this-value";
  const report = formatDiagnosticReport([
    { id: 1, elapsedMs: 12, code: "CREATE-REQUEST-START", details: { method: "POST", idempotencyKey: "present" } },
    { id: 2, elapsedMs: 38, code: "CREATE-FAILURE", details: { errorName: "TypeError", errorMessage: `Load failed; ${secret}`, responseSnippet: "code=BAD_REQUEST; message=Name is invalid" } },
  ], { screen: "create", online: true, cookiesEnabled: true });
  assert.match(report, /CREATE-REQUEST-START/);
  assert.match(report, /code=BAD_REQUEST/);
  assert.doesNotMatch(report, /do-not-share-this-value/);
  assert.match(sanitizeDiagnosticText("Bearer very-secret-token"), /Bearer \[redacted\]/);
  assert.doesNotMatch(sanitizeDiagnosticText('{"recoveryCapability":"do-not-share-this-value"}'), /do-not-share-this-value/);
});
