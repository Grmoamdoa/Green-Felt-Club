import assert from "node:assert/strict";
import test from "node:test";
import { previewResultingStacks, previewSettlementAwards, reconcileWinnerSelections } from "../app/settlement.ts";

test("settlement preview follows the engine's sparse clockwise odd-counter rule", () => {
  const players = [{ id: "p1", seat: 1, stack: 780 }, { id: "p4", seat: 4, stack: 400 }, { id: "p7", seat: 7, stack: 920 }];
  const awards = previewSettlementAwards({ pots: [{ id: "pot-1", amount: 21, eligiblePlayerIds: ["p1", "p7"] }], players, dealerSeat: 4, winnerSelections: { "pot-1": ["p1", "p7"] } });
  assert.deepEqual(awards, { p7: 11, p1: 10 });
  assert.deepEqual(previewResultingStacks(players, awards), { p1: 790, p4: 400, p7: 931 });
});

test("settlement preview aggregates selected pots and unmatched returns into resulting stacks", () => {
  const players = [{ id: "maya", seat: 5, stack: 780 }, { id: "alex", seat: 1, stack: 920 }];
  const awards = previewSettlementAwards({ pots: [{ id: "main", amount: 460, eligiblePlayerIds: ["maya"] }, { id: "side", amount: 30, eligiblePlayerIds: ["maya", "alex"] }], players, dealerSeat: 1, winnerSelections: { main: ["maya"], side: ["maya", "alex"] }, unmatchedReturns: [{ playerId: "maya", amount: 5 }] });
  assert.deepEqual(awards, { maya: 480, alex: 15 });
  assert.deepEqual(previewResultingStacks(players, awards), { maya: 1260, alex: 935 });
});

test("reselecting a pot replaces its pending preview instead of double-counting it", () => {
  const players = [{ id: "maya", seat: 5, stack: 780 }, { id: "alex", seat: 1, stack: 920 }];
  const shared = { pots: [{ id: "main", amount: 460, eligiblePlayerIds: ["maya", "alex"] }], players, dealerSeat: 1 };
  const saved = previewSettlementAwards({ ...shared, winnerSelections: { main: ["maya"] } });
  const replacement = previewSettlementAwards({ ...shared, winnerSelections: { main: ["alex"] } });
  assert.deepEqual(saved, { maya: 460 });
  assert.deepEqual(replacement, { alex: 460 });
  assert.deepEqual(previewResultingStacks(players, replacement), { maya: 780, alex: 1380 });
});

test("recorded selections reconcile without discarding unsaved drafts for other pots", () => {
  const localDraft = { "pot-a": ["maya"], "pot-b": ["alex", "jo"] };
  const recordedByServer = { "pot-a": ["alex"] };
  assert.deepEqual(reconcileWinnerSelections(localDraft, recordedByServer), { "pot-a": ["alex"], "pot-b": ["alex", "jo"] });
});
