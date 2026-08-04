import assert from "node:assert/strict";
import test from "node:test";
import { BOOT_DIAGNOSTIC_MARKER, BOOT_DIAGNOSTICS_QUERY, getBootDiagnosticScript } from "../app/boot-diagnostics.ts";

test("inline boot diagnostics are query-gated and bundle-independent", () => {
  const script = getBootDiagnosticScript();
  assert.equal(BOOT_DIAGNOSTICS_QUERY, "gfc-debug");
  assert.equal(BOOT_DIAGNOSTIC_MARKER, "gfc-boot-diagnostics");
  assert.match(script, /URLSearchParams\(window\.location\.search\)/);
  assert.match(script, /BOOT-CSS-LOAD/);
  assert.match(script, /BOOT-CSS-ERROR/);
  assert.match(script, /BOOT-CSS-TIMEOUT/);
  assert.match(script, /BOOT-CSS-NOT-APPLIED/);
  assert.match(script, /BOOTSTRAP-START/);
  assert.match(script, /BOOTSTRAP-SUCCESS/);
  assert.match(script, /BOOTSTRAP-ERROR/);
  assert.match(script, /BOOTSTRAP-TIMEOUT/);
  assert.match(script, /navigator\.onLine/);
  assert.match(script, /document\.visibilityState/);
  assert.match(script, /browserSummary/);
  assert.match(script, /navigator\.clipboard/);
  assert.match(script, /Reload page/);
  assert.match(script, /styles did not load/);
  assert.match(script, /gfc-app-ready/);
  assert.match(script, /BOOT-CAPABILITIES/);
  assert.match(script, /BOOTSTRAP-SCRIPT-OBSERVED/);
  assert.match(script, /BOOTSTRAP-MODULE-RESOLVED/);
  assert.match(script, /BOOTSTRAP-CLIENT-MODULE-EVAL/);
  assert.match(script, /BOOTSTRAP-HYDRATION-COMMIT/);
  assert.doesNotMatch(script, /<\/script/i);
});

test("layout includes an inline no-JavaScript fallback and boot watchdog", async () => {
  const layout = await (await import("node:fs/promises")).readFile(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /gfc-boot-diagnostics/);
  assert.match(layout, /data-gfc-temporary/);
  assert.match(layout, /dangerouslySetInnerHTML/);
  assert.match(layout, /<noscript>/);
  assert.match(layout, /needs JavaScript/);
  assert.doesNotMatch(layout, /gfc-module-bootstrap|getModuleBootstrapScript/);
});

test("the Safari-safe Vinext module bootstrap remains pinned", async () => {
  const packageJson = JSON.parse(await (await import("node:fs/promises")).readFile(new URL("../package.json", import.meta.url), "utf8"));
  const diagnostics = getBootDiagnosticScript();
  assert.equal(packageJson.devDependencies.vinext, "1.0.0-beta.4");
  assert.match(diagnostics, /script\[type="module"\]\[src\]\[id="_R_"\]/);
});

test("the hydrated app sends the boot-ready signal", async () => {
  const client = await (await import("node:fs/promises")).readFile(new URL("../app/home-client.tsx", import.meta.url), "utf8");
  assert.match(client, /gfc-app-ready/);
  assert.match(client, /gfc-client-module-evaluated/);
  assert.match(client, /gfc-hydration-committed/);
});

test("the public landing page is prerendered instead of streamed dynamically", async () => {
  const page = await (await import("node:fs/promises")).readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(page, /export const dynamic = "force-static"/);
  assert.match(page, /<Home \/>/);
});
