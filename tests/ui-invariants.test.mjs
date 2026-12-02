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

test("the real host dialog exposes accessible controls", async () => {
  const page = await source("app/home-client.tsx");
  assert.match(page, /aria-controls="canonical-host-controls-dialog"/);
  assert.match(page, /aria-haspopup="dialog"/);
  assert.match(page, /Physical seat \$\{seat\}/);
});

test("seat count is carried from creation into real host gameplay", async () => {
  const page = await source("app/home-client.tsx");
  assert.match(page, /onCreate=\{\(created\)/);
  assert.match(page, /seatCount=\{tableSeatCount\}/);
  assert.match(page, /seatCount=\{snapshot\.seatCount\}/);
  assert.doesNotMatch(page, /mockHostLobbyPlayers|mockGameplayPlayers|Prototype state|Static review variants/);
});

test("release UI excludes prototype controls and developer state copy", async () => {
  const [page, join, css] = await Promise.all([source("app/home-client.tsx"), source("app/join/[code]/JoinClient.tsx"), source("app/globals.css")]);
  assert.doesNotMatch(page, /DemoControls|LobbyPreviewControls|commitMockAction|Canonical state v|no speculative balances|Edit settings/);
  assert.doesNotMatch(join, /Live table · v/);
  assert.doesNotMatch(css, /\.prototype-toggle|\.demo-controls|\.lobby-preview/);
});

test("refresh restoration uses the canonical session snapshot without persisting secrets", async () => {
  const [page, join] = await Promise.all([source("app/home-client.tsx"), source("app/join/[code]/JoinClient.tsx")]);
  assert.match(page, /localStorage\.setItem\("gfc_host_lobby", JSON\.stringify\(\{ tableId: created\.tableId, code: created\.code \}\)\)/);
  assert.match(page, /fetch\(`\/api\/tables\/\$\{encodeURIComponent\(metadata\.tableId\)\}\/state`/);
  assert.match(page, /setCanonicalHostSnapshot\(restored\)/);
  assert.doesNotMatch(page, /localStorage\.setItem\([^\n]*(token|csrf|recovery)/i);
  assert.match(join, /useEffect\(\(\) =>/);
  assert.match(join, /fetch\(`\/api\/tables\/\$\{metadata\.tableId\}\/state`/);
  assert.match(join, /setSnapshot\(result\.snapshot\)/);
  assert.match(join, /SESSION_REQUIRED|TABLE_EXPIRED/);
});

test("create protects explicit navigation and mobile retry feedback", async () => {
  const [page, flow] = await Promise.all([source("app/home-client.tsx"), source("app/create-flow.ts")]);
  assert.match(page, /maxLength=\{48\}/);
  assert.match(page, /maxLength=\{24\}/);
  assert.match(page, /disabled=\{submitting\}/);
  assert.match(page, /Creating lobby… Keep this page open/);
  assert.match(page, /errorRef\.current\?\.focus\(\)/);
  assert.match(page, /activeRef\.current = true/);
  assert.match(page, /return \(\) => \{ activeRef\.current = false; \}/);
  assert.match(page, /canApplyHostRestore\(screenRef\.current\)/);
  assert.match(flow, /Table name must be 48 characters or fewer/);
  assert.match(flow, /CreateSubmissionCoordinator/);
});

test("copy actions tolerate browsers without the async Clipboard API", async () => {
  const [page, clipboard] = await Promise.all([source("app/home-client.tsx"), source("app/clipboard.ts")]);
  assert.match(page, /copyText\(joinUrl\)/);
  assert.match(page, /copyText\(recoveryCapability\)/);
  assert.doesNotMatch(page, /navigator\.clipboard\.writeText/);
  assert.match(clipboard, /navigator\.clipboard\?\.writeText/);
  assert.match(clipboard, /document\.execCommand\("copy"\)/);
  assert.match(clipboard, /finally \{/);
});

test("canonical gameplay shows every player the live table and committed live pot", async () => {
  const [wrapper, page, joinPage, join, css] = await Promise.all([source("app/page.tsx"), source("app/home-client.tsx"), source("app/join/[code]/page.tsx"), source("app/join/[code]/JoinClient.tsx"), source("app/globals.css")]);
  assert.match(wrapper, /export const dynamic = "force-static"/);
  assert.match(wrapper, /import Home from "\.\/home-client"/);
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
  assert.doesNotMatch(joinPage, /app-shell start-screen/);
  assert.match(join, /className="player-decision-dock"/);
  assert.doesNotMatch(join, /className="wager-presets"/);
  assert.match(join, /Call \{owed\}/);
  assert.match(join, /inputMode="numeric" type="number"/);
  assert.match(join, /All in\{handStack/);
  assert.match(css, /\.gameplay-screen--player \.game-meta--player \{ margin:4px 8px 0;/);
  assert.match(css, /\.player-action-row \{ display:grid; grid-template-columns:var\(--dock-action-left\) var\(--dock-action-check\) var\(--dock-action-call\);/);
  assert.match(css, /\.amount-stepper \{ display:grid; grid-template-columns:44px minmax\(0, 1fr\) 44px;/);
  assert.match(css, /\.gameplay-screen--player \.seat-plaque \{ inline-size:clamp\(36px, 11\.5vw, 51px\); min-height:30px;/);
  assert.match(css, /inline-size:clamp\(68px, 23vw, 102px\)/);
});

test("the two-to-eight seat picker keeps four safe-width targets per narrow row", async () => {
  const css = await source("app/globals.css");
  assert.match(css, /\.seat-picker--range \{ grid-template-columns:repeat\(4, minmax\(44px, 1fr\)\); \}/);
  assert.match(css, /\.seat-picker--range button \{ min-width:44px;/);
  assert.doesNotMatch(css, /\.seat-picker--range \{ grid-template-columns:repeat\(7,/);
});

test("showdown uses the concept-aligned pot-by-pot settlement sheet", async () => {
  const [page, css] = await Promise.all([source("app/home-client.tsx"), source("app/globals.css")]);
  assert.match(page, /function SettlementSheet/);
  assert.match(page, /role="tablist" aria-label="Main and side pots"/);
  assert.match(page, /className="settlement-tab settlement-tab--empty"/);
  assert.match(page, /<small>Current stack<\/small>/);
  assert.match(page, /<span>After settlement<\/span>/);
  assert.match(page, /<small>Resulting stack<\/small>/);
  assert.match(page, /Confirm \{activePotLabel\}/);
  assert.match(page, />Settle hand</);
  assert.match(page, /run\("select_pot_winners", \{ potId, winnerIds \}\)/);
  assert.match(page, /run\("confirm_settlement"\)/);
  assert.doesNotMatch(page, /type="checkbox"/);
  assert.match(css, /\.gameplay-screen--showdown/);
  assert.match(css, /\.settlement-tab:only-child/);
  assert.match(css, /\.winner-row/);
  assert.match(css, /Faithful concept-09 control treatment/);
  assert.match(css, /Measured concept layout contract/);
  assert.match(css, /--concept-ledger-width:74%/);
  assert.match(css, /--concept-control-width:100%/);
  assert.match(css, /@media \(max-width:360px\)/);
});
