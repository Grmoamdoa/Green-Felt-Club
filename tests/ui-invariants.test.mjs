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
  assert.match(page, /onCreate=\{\(created\)/);
  assert.match(page, /seatCount=\{tableSeatCount\}/);
  assert.match(page, /mockHostLobbyPlayers/);
  assert.match(page, /mockGameplayPlayers/);
});

test("refresh restoration uses the canonical session snapshot without persisting secrets", async () => {
  const [page, join] = await Promise.all([source("app/page.tsx"), source("app/join/[code]/JoinClient.tsx")]);
  assert.match(page, /localStorage\.setItem\("gfc_host_lobby", JSON\.stringify\(\{ tableId: created\.tableId, code: created\.code \}\)\)/);
  assert.match(page, /fetch\(`\/api\/tables\/\$\{encodeURIComponent\(metadata\.tableId\)\}\/state`/);
  assert.match(page, /setCanonicalHostSnapshot\(restored\)/);
  assert.doesNotMatch(page, /localStorage\.setItem\([^\n]*(token|csrf|recovery)/i);
  assert.match(join, /useEffect\(\(\) =>/);
  assert.match(join, /fetch\(`\/api\/tables\/\$\{metadata\.tableId\}\/state`/);
  assert.match(join, /setSnapshot\(result\.snapshot\)/);
  assert.match(join, /SESSION_REQUIRED|TABLE_EXPIRED/);
});

test("canonical gameplay shows every player the live table and committed live pot", async () => {
  const [page, join, css] = await Promise.all([source("app/page.tsx"), source("app/join/[code]/JoinClient.tsx"), source("app/globals.css")]);
  assert.match(join, /function PlayerTableMap/);
  assert.match(join, /projectTableSeats/);
  assert.match(join, /gameplay-screen gameplay-screen--player/);
  assert.match(join, /const activeHand = Boolean/);
  assert.match(join, /betweenHands && can\.has\("request_top_up"\)/);
  assert.match(join, /game-meta game-meta--player/);
  assert.match(join, /<div key=\{seat\} className=\{`seat-plaque/);
  assert.match(join, /hand\.players\.reduce\(\(total, player\) => total \+ player\.handCommitment, 0\)/);
  assert.match(join, /Waiting for the host to start a hand/);
  assert.match(page, /hand\.street === "showdown" \? hand\.pots\.reduce/);
  assert.match(page, /hand\.players\.reduce\(\(total, player\) => total \+ player\.handCommitment, 0\)/);
  assert.match(css, /\.gameplay-screen--player \{ grid-template-rows:auto auto auto auto auto; height:auto; min-height:100dvh; overflow-y:auto;/);
  assert.match(css, /\.gameplay-screen--player \.table-map \{ width:min\(100%, 390px\); aspect-ratio:1; height:auto; min-height:0; justify-self:center; \}/);
  assert.match(css, /\.gameplay-screen--player \.action-dock \{ grid-template-columns:repeat\(4, minmax\(0, 1fr\)\); \}/);
  assert.match(css, /\.gameplay-screen--player \.seat-plaque \{ inline-size:clamp\(36px, 11\.5vw, 51px\); min-height:30px;/);
  assert.match(css, /inline-size:clamp\(68px, 23vw, 102px\)/);
});

test("the two-to-eight seat picker keeps four safe-width targets per narrow row", async () => {
  const css = await source("app/globals.css");
  assert.match(css, /\.seat-picker--range \{ grid-template-columns:repeat\(4, minmax\(44px, 1fr\)\); \}/);
  assert.match(css, /\.seat-picker--range button \{ min-width:44px;/);
  assert.doesNotMatch(css, /\.seat-picker--range \{ grid-template-columns:repeat\(7,/);
});

test("showdown records each pot before one distinct final settlement action", async () => {
  const [page, css] = await Promise.all([source("app/page.tsx"), source("app/globals.css")]);
  assert.match(page, /function SettlementSheet/);
  assert.match(page, /role="tablist" aria-label="Derived pots"/);
  assert.match(page, /Record \{activePot\.id\.replace\("-", " "\)\} winners/);
  assert.match(page, /Counters do not move until final settlement/);
  assert.match(page, /Settle all recorded pots/);
  assert.match(page, /run\("select_pot_winners", \{ potId, winnerIds \}\)/);
  assert.match(page, /onConfirm=\{\(\) => run\("confirm_settlement"\)\}/);
  assert.match(page, /reconcileWinnerSelections\(current, hand\.pendingWinners\)/);
  assert.doesNotMatch(page, /<SettlementSheet key=\{snapshot\.version\}/);
  assert.doesNotMatch(page, /<input type="checkbox" checked=\{winnerSelections/);
  assert.match(css, /\.gameplay-screen--showdown[^}]*overflow-y:auto/);
  assert.doesNotMatch(css, /\.gameplay-screen--showdown \.canonical-host-control-trigger/);
  assert.match(css, /\.settlement-sheet \{ display:grid; gap:14px; padding:15px; scroll-margin-top:calc\(72px \+ env\(safe-area-inset-top\)\); \}/);
  assert.match(css, /\.winner-row \{ display:grid; grid-template-columns:44px minmax\(0, 1fr\) auto;/);
});
