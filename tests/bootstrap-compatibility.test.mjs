import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("the Safari-safe Vinext module bootstrap remains pinned", async () => {
  const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(packageJson.devDependencies.vinext, "1.0.0-beta.4");
});

test("the public landing page is static and temporary boot diagnostics are removed", async () => {
  const [page, layout, client] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/home-client.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(page, /export const dynamic = "force-static"/);
  assert.match(page, /<Home \/>/);
  assert.match(layout, /<noscript>/);
  assert.doesNotMatch(layout, /gfc-boot-diagnostics|data-gfc-temporary|boot-diagnostics/);
  assert.doesNotMatch(client, /gfc-app-ready|gfc-client-module-evaluated|gfc-hydration-committed/);
});
