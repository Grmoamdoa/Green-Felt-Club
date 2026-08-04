import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { clampWagerAmount, reconcileWagerInput, wagerContextChanged } from "../app/player-dock-logic.ts";

const root = new URL("../", import.meta.url);

test("wager input reconciliation preserves transient typing but clamps lifecycle changes", () => {
  const base = { minTarget: 40, maxTarget: 980, hasWagerAction: true, wagerAction: "raise_to" };
  assert.equal(wagerContextChanged(base, base), false);
  assert.equal(reconcileWagerInput({ ...base, amount: "" }, base).amount, "");
  assert.equal(reconcileWagerInput({ ...base, amount: "not-a-number" }, base).amount, "not-a-number");
  assert.equal(reconcileWagerInput({ ...base, amount: "125" }, base).amount, "125");

  const tightened = { minTarget: 80, maxTarget: 200, hasWagerAction: true, wagerAction: "raise_to" };
  assert.equal(wagerContextChanged(base, tightened), true);
  assert.equal(reconcileWagerInput({ ...base, amount: "" }, tightened).amount, "80");
  assert.equal(reconcileWagerInput({ ...base, amount: "20" }, tightened).amount, "80");
  assert.equal(reconcileWagerInput({ ...base, amount: "500" }, tightened).amount, "200");
  assert.equal(reconcileWagerInput({ ...base, amount: "500" }, { ...tightened, hasWagerAction: false, wagerAction: null }).amount, "200");
  assert.equal(reconcileWagerInput({ ...base, amount: "" }, { ...tightened, wagerAction: "bet_to" }).amount, "80");
  assert.equal(clampWagerAmount(500, { ...tightened, hasWagerAction: false, wagerAction: null }), 200);
});

test("the player decision dock remains bound to documented Concept 12 measurements", async () => {
  const [contractText, css, component, png] = await Promise.all([
    readFile(new URL("reference/player-decision-dock-contract.json", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
    readFile(new URL("app/join/[code]/JoinClient.tsx", root), "utf8"),
    readFile(new URL("concepts/exploration/12-player-decision-dock-revised.png", root)),
  ]);
  const contract = JSON.parse(contractText);

  assert.equal(png.toString("ascii", 1, 4), "PNG");
  assert.equal(png.readUInt32BE(16), contract.sourceCanvas.width);
  assert.equal(png.readUInt32BE(20), contract.sourceCanvas.height);
  assert.match(contract.scope, /branding is explicitly excluded/);
  assert.deepEqual(contract.cssContractAt390.actionColumnWeights, [232, 251, 239]);
  assert.deepEqual(contract.cssContractAt390.wagerColumnWeights, [388, 354]);

  assert.match(css, /--dock-action-left:232fr; --dock-action-check:251fr; --dock-action-call:239fr;/);
  assert.match(css, /--dock-row-height:74px; --dock-control-gap:9px; --dock-section-gap:12px;/);
  assert.match(css, /--dock-stepper-height:49px; --dock-all-in-height:44px; --dock-raise-height:69px;/);
  assert.match(css, /grid-template-columns:388fr 354fr;/);
  assert.match(css, /margin-inline:-4px;/);

  assert.match(component, /export function PlayerDecisionDock/);
  assert.match(component, /aria-label="Player actions"/);
  assert.match(component, /disabled=\{!can\.has\("fold"\)\}/);
  assert.match(component, /disabled=\{!can\.has\("check"\)\}/);
  assert.match(component, /disabled=\{!can\.has\("call"\)\}/);
  assert.match(component, /disabled=\{!can\.has\("all_in"\)\}/);
  assert.match(component, /disabled=\{!validWagerAmount\}/);
  assert.match(component, /inputMode="numeric" type="number"/);
  assert.match(component, /step=\{1\}/);
  assert.match(component, /value=\{reconciledAmount\}/);
  assert.match(component, /wagerContextChanged\(previousWagerContext, wagerContext\)/);
  assert.match(component, /reconcileWagerInput\(\{ \.\.\.previousWagerContext, amount \}, wagerContext\)/);
  assert.match(component, /onChange=\{\(event\) => setAmount\(event\.target\.value\)\}/);
  assert.match(component, /const \[amount, setAmount\] = useState\(\(\) => String\(minTarget\)\)/);
  assert.match(component, /run\(wagerAction \?\? "bet_to", \{ amount: selectedAmount \}\)/);
  assert.doesNotMatch(component, /wager-presets/);
});
