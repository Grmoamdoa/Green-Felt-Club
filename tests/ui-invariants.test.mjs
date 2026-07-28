import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

async function source(path) {
  return readFile(new URL(path, root), "utf8");
}

test("the mobile shell declares edge-to-edge and safe-area-aware behavior", async () => {
  const [layout, css] = await Promise.all([source("app/layout.tsx"), source("app/globals.css")]);
  assert.match(layout, /viewportFit:\s*["']cover["']/);
  assert.match(css, /safe-area-inset-top/);
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /@media \(max-height:600px\)/);
  assert.match(css, /\.gameplay-screen[^}]*overflow-y:auto/);
  assert.match(css, /\.start-screen:has\(input:focus\)/);
});

test("dialogs isolate the gameplay surface and expose their controls", async () => {
  const page = await source("app/page.tsx");
  assert.match(page, /aria-controls="action-history-dialog"/);
  assert.match(page, /aria-controls="host-controls-dialog"/);
  assert.match(page, /aria-haspopup="dialog"/);
  assert.match(page, /aria-hidden=\{modalOpen \|\| undefined\}/);
  assert.match(page, /inert=\{modalOpen \|\| undefined\}/);
  assert.match(page, /Physical seat \$\{seat\}/);
});

test("seat count is carried from creation into host and gameplay review surfaces", async () => {
  const page = await source("app/page.tsx");
  assert.match(page, /onCreate=\{\(seatCount\)/);
  assert.match(page, /seatCount=\{tableSeatCount\}/);
  assert.match(page, /mockHostLobbyPlayers/);
  assert.match(page, /mockGameplayPlayers/);
});

test("the two-to-eight seat picker keeps four safe-width targets per narrow row", async () => {
  const css = await source("app/globals.css");
  assert.match(css, /\.seat-picker--range \{ grid-template-columns:repeat\(4, minmax\(44px, 1fr\)\); \}/);
  assert.match(css, /\.seat-picker--range button \{ min-width:44px;/);
  assert.doesNotMatch(css, /\.seat-picker--range \{ grid-template-columns:repeat\(7,/);
});
