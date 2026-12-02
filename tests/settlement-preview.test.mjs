import assert from "node:assert/strict";
import test from "node:test";

import { previewResultingStacks, previewSettlementAwards, settlementPotLabel } from "../app/settlement.ts";

const players = [
  { id: "p1", seat: 1, stack: 100 },
  { id: "p4", seat: 4, stack: 200 },
  { id: "p7", seat: 7, stack: 300 },
];

test("settlement preview gives an odd counter clockwise from the dealer", () => {
  const awards = previewSettlementAwards({
    pots: [{ id: "main", amount: 21, eligiblePlayerIds: ["p1", "p7"] }],
    players,
    dealerSeat: 4,
    winnerSelections: { main: ["p1", "p7"] },
  });

  assert.deepEqual(awards, { p7: 11, p1: 10 });
});

test("resulting-stack preview aggregates recorded pots and unmatched returns", () => {
  const awards = previewSettlementAwards({
    pots: [
      { id: "main", amount: 60, eligiblePlayerIds: ["p1", "p4", "p7"] },
      { id: "side", amount: 40, eligiblePlayerIds: ["p4", "p7"] },
    ],
    players,
    dealerSeat: 1,
    winnerSelections: { main: ["p4", "p7"], side: ["p7"] },
    unmatchedReturns: [{ playerId: "p1", amount: 5 }],
  });

  assert.deepEqual(awards, { p4: 30, p7: 70, p1: 5 });
  assert.deepEqual(previewResultingStacks(players, awards), { p1: 105, p4: 230, p7: 370 });
});

test("unrecorded pots do not appear in the resulting-stack preview", () => {
  const awards = previewSettlementAwards({
    pots: [
      { id: "main", amount: 80, eligiblePlayerIds: ["p1"] },
      { id: "side", amount: 20, eligiblePlayerIds: ["p7"] },
    ],
    players,
    dealerSeat: 4,
    winnerSelections: { side: ["p7"] },
  });

  assert.deepEqual(awards, { p7: 20 });
});

test("multi-pot settlement fixture keeps main and side pots mechanically distinct", () => {
  const fixture = [460, 180, 60].map((amount, index) => ({ label: settlementPotLabel(index), amount }));
  assert.deepEqual(fixture, [
    { label: "Main pot", amount: 460 },
    { label: "Side pot 1", amount: 180 },
    { label: "Side pot 2", amount: 60 },
  ]);
});
