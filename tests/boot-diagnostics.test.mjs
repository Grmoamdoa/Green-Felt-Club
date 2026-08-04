import assert from "node:assert/strict";
import test from "node:test";
import { BOOT_DIAGNOSTIC_MARKER, BOOT_DIAGNOSTICS_QUERY, getBootDiagnosticScript, getModuleBootstrapScript, MODULE_BOOTSTRAP_MARKER } from "../app/boot-diagnostics.ts";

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

test("module bootstrap fallback uses the generated module entry and reports stages", () => {
  const script = getModuleBootstrapScript();
  assert.match(script, /link\[rel=modulepreload\]\[href\]/);
  assert.match(script, /index-\[A-Za-z0-9_-\]\+\\\.js/);
  assert.match(script, /entry-browser/);
  assert.match(script, /import\(entry\.href\)/);
  assert.match(script, /gfc-bootstrap-module-start/);
  assert.match(script, /gfc-bootstrap-module-resolved/);
  assert.match(script, /gfc-bootstrap-module-error/);
  assert.doesNotMatch(script, /<\/script/i);
});

test("layout includes an inline no-JavaScript fallback and boot watchdog", async () => {
  const layout = await (await import("node:fs/promises")).readFile(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.equal(MODULE_BOOTSTRAP_MARKER, "gfc-module-bootstrap");
  assert.match(layout, /gfc-boot-diagnostics/);
  assert.match(layout, /MODULE_BOOTSTRAP_MARKER/);
  assert.match(layout, /type="module"/);
  assert.match(layout, /data-gfc-temporary/);
  assert.match(layout, /dangerouslySetInnerHTML/);
  assert.match(layout, /<noscript>/);
  assert.match(layout, /needs JavaScript/);
});

test("the hydrated app sends the boot-ready signal", async () => {
  const page = await (await import("node:fs/promises")).readFile(new URL("../app/page.tsx", import.meta.url), "utf8");
  assert.match(page, /gfc-app-ready/);
  assert.match(page, /gfc-client-module-evaluated/);
  assert.match(page, /gfc-hydration-committed/);
});
