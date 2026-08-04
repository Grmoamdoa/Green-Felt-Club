import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { createBrowserUuid } from "../app/browser-uuid.ts";

const uuidV4Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

test("falls back to secure random bytes when randomUUID is missing", () => {
  let calls = 0;
  const uuid = createBrowserUuid({
    getRandomValues(bytes) {
      calls += 1;
      bytes.fill(0xff);
      return bytes;
    },
  });

  assert.match(uuid, uuidV4Pattern);
  assert.equal(uuid[14], "4");
  assert.ok(["8", "9", "a", "b"].includes(uuid[19].toLowerCase()));
  assert.equal(calls, 1);
});

test("prefers callable native randomUUID over the byte fallback", () => {
  let fallbackCalls = 0;
  const nativeUuid = "00000000-0000-4000-8000-000000000000";
  const uuid = createBrowserUuid({
    randomUUID() {
      return nativeUuid;
    },
    getRandomValues() {
      fallbackCalls += 1;
      throw new Error("fallback should not run");
    },
  });

  assert.equal(uuid, nativeUuid);
  assert.equal(fallbackCalls, 0);
});

test("production browser idempotency callers use the compatibility helper", async () => {
  const files = ["app/create-flow.ts", "app/home-client.tsx", "app/join/[code]/JoinClient.tsx"];
  const sources = await Promise.all(files.map((file) => readFile(new URL(`../${file}`, import.meta.url), "utf8")));

  for (const source of sources) {
    assert.doesNotMatch(source, /crypto\.randomUUID/);
    assert.match(source, /createBrowserUuid/);
  }
});
