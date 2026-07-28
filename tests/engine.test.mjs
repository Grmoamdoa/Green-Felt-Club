import assert from "node:assert/strict";
import test from "node:test";
import { createHand, derivePots, transition } from "../engine/index.ts";

const players = (count, stack = 100) => Array.from({ length: count }, (_, i) => ({ id: `p${i + 1}`, seat: i + 1, stack }));
const start = (count, dealer = 1, stack = 100) => transition(createHand(players(count, stack), { smallBlind: 5, bigBlind: 10 }, dealer), { playerId: "host", role: "host" }, { type: "start_hand" });
const actor = (result) => result.state.players.find((p) => p.seat === result.state.actionSeat);
const assertAcceptedState = (previous, result, commandTypes = []) => {
  assert.equal(result.ok, true);
  assert.equal(result.state.version, previous.version + 1);
  assert.equal(result.state.eventSequence, previous.eventSequence + result.events.length);
  assert.ok(result.events.length > 0);
  result.events.forEach((event, index) => {
    assert.equal(event.sequence, previous.eventSequence + index + 1);
    assert.equal(event.stateVersion, result.state.version);
    assert.equal(typeof event.type, "string");
    assert.ok(event.actorPlayerId === null || typeof event.actorPlayerId === "string");
    assert.equal(typeof event.payload, "object");
  });
  const numbers = [];
  const collect = (value) => { if (typeof value === "number") numbers.push(value); else if (Array.isArray(value)) value.forEach(collect); else if (value && typeof value === "object") Object.values(value).forEach(collect); };
  collect(result.state);
  assert.ok(numbers.every((value) => Number.isSafeInteger(value) && value >= 0));
  assert.ok(result.state.actionSeat === null || result.state.players.some((p) => p.seat === result.state.actionSeat && !p.folded && !p.allIn));
  assert.equal(result.state.players.reduce((sum, p) => sum + p.stack + p.handCommitment, 0), result.state.totalIssued);
  const derived = derivePots(result.state);
  assert.equal(derived.pots.reduce((sum, pot) => sum + pot.amount, 0) + derived.unmatchedReturns.reduce((sum, item) => sum + item.amount, 0), result.state.players.reduce((sum, p) => sum + p.handCommitment, 0));
  result.events.map((event) => event.type).forEach((type) => commandTypes instanceof Set ? commandTypes.add(type) : commandTypes.push(type));
};

test("supports every table size with physical dealer/blind/action order", () => {
  for (let count = 2; count <= 8; count += 1) {
    const result = start(count);
    assert.equal(result.ok, true);
    const s = result.state;
    const dealer = s.players.find((p) => p.seat === s.dealerSeat);
    const smallSeat = count === 2 ? s.dealerSeat : (s.dealerSeat % count) + 1;
    const bigSeat = (smallSeat % count) + 1;
    assert.equal(s.players.find((p) => p.seat === smallSeat).handCommitment, 5);
    assert.equal(s.players.find((p) => p.seat === bigSeat).handCommitment, 10);
    const expectedFirst = count === 2 ? dealer.seat : ((bigSeat % count) + 1);
    assert.equal(actor(result).seat, expectedFirst);
  }
});

test("blind posts are capped while nominal bring-in remains fixed", () => {
  const result = start(3, 1, 6);
  assert.equal(result.ok, true);
  assert.equal(result.state.nominalBringIn, 10);
  assert.deepEqual(result.state.players.map((p) => p.handCommitment), [0, 5, 6]);
});

test("sparse heads-up forced blind all-ins advance to a physical confirmation", () => {
  const state = createHand([{ id: "p2", seat: 2, stack: 5 }, { id: "p7", seat: 7, stack: 5 }], { smallBlind: 5, bigBlind: 10 }, 2);
  const result = transition(state, { playerId: "host", role: "host" }, { type: "start_hand" });
  assert.equal(result.ok, true);
  assert.equal(result.state.actionSeat, null);
  assert.equal(result.state.awaitingStreetConfirmation, "flop");
});

test("check-around waits for each physical street confirmation", () => {
  let result = start(3);
  for (let i = 0; i < 3; i += 1) {
    const p = actor(result);
    result = transition(result.state, { playerId: p.id }, { type: i === 2 ? "check" : "call" });
  }
  assert.equal(result.ok, true);
  assert.equal(result.state.awaitingStreetConfirmation, "flop");
  const next = transition(result.state, { playerId: "host", role: "host" }, { type: "confirm_flop" });
  assert.equal(next.ok, true);
  assert.equal(next.state.street, "flop");
  assert.equal(next.state.awaitingStreetConfirmation, null);
});

test("fold is rejected when checking is free and actor validity is stable", () => {
  let result = start(3);
  for (const command of [{ type: "call" }, { type: "call" }, { type: "check" }]) {
    const p = actor(result);
    result = transition(result.state, { playerId: p.id }, command);
  }
  result = transition(result.state, { playerId: "host", role: "host" }, { type: "confirm_flop" });
  const p = actor(result);
  const rejected = transition(result.state, { playerId: p.id }, { type: "fold" });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.code, "ILLEGAL_ACTION");
});

test("derived pots include folded contributions and return one-eligible tranches", () => {
  const state = createHand(players(3, 0), { smallBlind: 5, bigBlind: 10 }, 1);
  state.totalIssued = 750;
  state.players = [
    { ...state.players[0], stack: 0, handCommitment: 100, folded: false },
    { ...state.players[1], stack: 0, handCommitment: 500, folded: false },
    { ...state.players[2], stack: 0, handCommitment: 250, folded: true },
  ];
  const derived = derivePots(state);
  assert.deepEqual(derived.pots.map((p) => [p.amount, p.eligiblePlayerIds]), [[300, ["p1", "p2"]]]);
  assert.deepEqual(derived.unmatchedReturns, [{ playerId: "p2", amount: 300, commitmentLevel: 250 }, { playerId: "p2", amount: 250, commitmentLevel: 500 }]);
});

test("seeded legal replay is deterministic and versions increase", () => {
  const commands = [
    ["p1", { type: "call" }], ["p2", { type: "call" }], ["p3", { type: "check" }],
    ["host", { type: "confirm_flop" }],
  ];
  const run = () => {
    let result = start(3);
    const versions = [result.state.version];
    for (const [playerId, command] of commands) {
      const current = command.type.startsWith("confirm") ? result.state : result.state;
      result = transition(current, { playerId, ...(command.type.startsWith("confirm") ? { role: "host" } : {}) }, command);
      assert.equal(result.ok, true);
      versions.push(result.state.version);
    }
    assert.deepEqual(versions, [1, 2, 3, 4, 5]);
    return result.state;
  };
  assert.deepEqual(run(), run());
});

test("calls cap at a short remaining stack and full raises update the increment", () => {
  let result = start(3, 1, 6);
  const p = actor(result);
  result = transition(result.state, { playerId: p.id }, { type: "call" });
  assert.equal(result.ok, true);
  assert.equal(result.state.players.find((x) => x.id === p.id).allIn, true);

  result = start(3);
  const first = actor(result);
  result = transition(result.state, { playerId: first.id }, { type: "raise_to", amount: 20 });
  assert.equal(result.ok, true);
  const second = actor(result);
  result = transition(result.state, { playerId: second.id }, { type: "raise_to", amount: 40 });
  assert.equal(result.ok, true);
  assert.equal(result.state.currentBet, 40);
  assert.equal(result.state.lastFullRaiseIncrement, 20);
});

test("all-in runouts require flop, turn, and river host confirmations", () => {
  let result = start(3, 1, 10);
  while (result.state.actionSeat !== null) {
    const p = actor(result);
    result = transition(result.state, { playerId: p.id }, { type: "all_in" });
    assert.equal(result.ok, true);
  }
  assert.equal(result.state.awaitingStreetConfirmation, "flop");
  for (const [command, expected] of [["confirm_flop", "turn"], ["confirm_turn", "river"], ["confirm_river", null]]) {
    result = transition(result.state, { playerId: "host", role: "host" }, { type: command });
    assert.equal(result.ok, true);
    if (expected) assert.equal(result.state.awaitingStreetConfirmation, expected);
  }
  assert.equal(result.state.street, "showdown");
  assert.ok(result.state.pots.length > 0);
});

test("uncontested award is complete and repeated hands reset participation state", () => {
  let result = start(2);
  const initialDealer = result.state.dealerSeat;
  const first = actor(result);
  result = transition(result.state, { playerId: first.id }, { type: "raise_to", amount: 20 });
  const second = actor(result);
  result = transition(result.state, { playerId: second.id }, { type: "fold" });
  assert.equal(result.ok, true);
  assert.equal(result.state.street, "settled");
  assert.ok(result.events.some((event) => event.type === "uncontested_award"));
  assert.equal(Object.values(result.state.settledAwards).reduce((sum, amount) => sum + amount, 0), 30);
  result = transition(result.state, { playerId: "host", role: "host" }, { type: "start_hand" });
  assert.equal(result.ok, true);
  assert.notEqual(result.state.dealerSeat, initialDealer);
  assert.ok(result.state.players.every((p) => !p.folded && p.handCommitment >= 0));
});

test("showdown selection is gated and a real odd chip follows sparse clockwise order", () => {
  const state = createHand([
    { id: "p1", seat: 1, stack: 0 }, { id: "p4", seat: 4, stack: 0 }, { id: "p7", seat: 7, stack: 0 },
  ], { smallBlind: 5, bigBlind: 10 }, 4);
  state.totalIssued = 21;
  state.street = "showdown";
  state.players = state.players.map((p) => ({ ...p, stack: 0, handCommitment: 7, streetCommitment: 7 }));
  state.pots = derivePots(state).pots;
  const pot = state.pots[0];
  let result = transition(state, { playerId: "p1", role: "host" }, { type: "select_pot_winners", potId: pot.id, winnerIds: ["p1", "missing"] });
  assert.equal(result.ok, false);
  result = transition({ ...state, street: "settled" }, { playerId: "p4", role: "host" }, { type: "select_pot_winners", potId: pot.id, winnerIds: ["p1", "p7"] });
  assert.equal(result.ok, false);
  result = transition(state, { playerId: "p4", role: "host" }, { type: "select_pot_winners", potId: pot.id, winnerIds: ["p1", "p7"] });
  assert.equal(result.ok, true);
  assert.ok(result.events.some((event) => event.type === "pot_winners_selected"));
  result = transition(result.state, { playerId: "p1", role: "host" }, { type: "confirm_settlement" });
  assert.equal(result.ok, true);
  assert.equal(result.state.players.find((p) => p.id === "p7").stack, 11);
  assert.equal(result.state.players.find((p) => p.id === "p1").stack, 10);
  assert.equal(Object.values(result.state.settledAwards).reduce((sum, amount) => sum + amount, 0), 21);
});

test("host authority and invariant failures are stable", () => {
  const state = createHand(players(2), { smallBlind: 5, bigBlind: 10 }, 1);
  assert.equal(transition(state, { playerId: "p1", role: "player" }, { type: "start_hand" }).code, "ILLEGAL_ACTION");
  const corrupt = { ...state, totalIssued: 1 };
  const result = transition(corrupt, { playerId: "host", role: "host" }, { type: "start_hand" });
  assert.equal(result.ok, false);
  assert.equal(result.code, "INVARIANT_FAILED");
});

test("cumulative short all-ins reopen a prior actor without changing the increment", () => {
  const state = createHand([
    { id: "p1", seat: 1, stack: 100 }, { id: "p2", seat: 2, stack: 28 },
    { id: "p3", seat: 3, stack: 36 }, { id: "p4", seat: 4, stack: 100 },
  ], { smallBlind: 5, bigBlind: 10 }, 1);
  let result = transition(state, { playerId: "host", role: "host" }, { type: "start_hand" });
  const p4 = actor(result); result = transition(result.state, { playerId: p4.id }, { type: "raise_to", amount: 20 });
  const p1 = actor(result); result = transition(result.state, { playerId: p1.id }, { type: "call" });
  result = transition(result.state, { playerId: "p2" }, { type: "all_in" });
  const p3 = actor(result); result = transition(result.state, { playerId: p3.id }, { type: "all_in" });
  assert.equal(result.ok, true);
  assert.equal(result.state.lastFullRaiseIncrement, 10);
  assert.ok(result.legalActions.includes("raise_to"));
});

test("multiple side pots and returns are derived from commitment levels", () => {
  const state = createHand([
    { id: "p1", seat: 1, stack: 0 }, { id: "p2", seat: 2, stack: 0 },
    { id: "p3", seat: 3, stack: 0 }, { id: "p4", seat: 4, stack: 0 },
  ], { smallBlind: 5, bigBlind: 10 }, 1);
  state.totalIssued = 1850;
  state.players = state.players.map((p, i) => ({ ...p, handCommitment: [100, 250, 500, 1000][i] }));
  const derived = derivePots(state);
  assert.deepEqual(derived.pots.map((p) => p.amount), [400, 450, 500]);
  assert.deepEqual(derived.unmatchedReturns.map((r) => r.amount), [500]);
});

test("seeded generated legal paths remain deterministic across diverse action choices", () => {
  const run = (seed) => {
    let result = start(4);
    let steps = 0;
    const trace = [];
    const commandTypes = new Set();
    while (steps++ < 80 && result.state.street !== "settled") {
      const previous = result.state;
      if (result.state.awaitingStreetConfirmation) {
        const command = { type: `confirm_${result.state.awaitingStreetConfirmation}` };
        trace.push(command.type); result = transition(result.state, { playerId: "host", role: "host" }, command); assertAcceptedState(previous, result, commandTypes);
      } else if (result.state.street === "showdown") {
        for (const pot of result.state.pots) { trace.push("select_pot_winners"); const beforeSelection = result.state; result = transition(result.state, { playerId: "host", role: "host" }, { type: "select_pot_winners", potId: pot.id, winnerIds: pot.eligiblePlayerIds }); assertAcceptedState(beforeSelection, result, commandTypes); }
        trace.push("confirm_settlement");
        const beforeSettlement = result.state; result = transition(result.state, { playerId: "host", role: "host" }, { type: "confirm_settlement" }); assertAcceptedState(beforeSettlement, result, commandTypes);
      } else {
        const p = actor(result); const actions = result.legalActions; seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const choice = result.state.street === "preflop" && actions.includes("call") ? { type: "call" } : result.state.street === "preflop" && actions.includes("check") ? { type: "check" } : actions.includes("bet_to") ? { type: "bet_to", amount: result.state.nominalBringIn } : actions.includes("raise_to") ? { type: "raise_to", amount: Math.min(result.state.currentBet + result.state.lastFullRaiseIncrement, p.streetCommitment + p.stack) } : seed % 5 === 0 && actions.includes("all_in") ? { type: "all_in" } : actions.includes("call") ? { type: "call" } : actions.includes("check") ? { type: "check" } : { type: "fold" };
        trace.push(choice.type); result = transition(result.state, { playerId: p.id }, choice); assertAcceptedState(previous, result, commandTypes);
      }
    }
    assert.equal(result.state.street, "settled");
    assert.ok(commandTypes.has("bet_to"));
    assert.ok(commandTypes.has("raise_to"));
    return { state: result.state, trace, commandTypes: [...commandTypes].sort() };
  };
  assert.deepEqual(run(7), run(7));
  assert.notDeepEqual(run(7).trace, run(19).trace);
});

test("one live player does not get meaningless postflop actions", () => {
  let result = transition(createHand([
    { id: "p1", seat: 1, stack: 100 }, { id: "p2", seat: 2, stack: 5 }, { id: "p3", seat: 3, stack: 5 },
  ], { smallBlind: 5, bigBlind: 10 }, 1), { playerId: "host", role: "host" }, { type: "start_hand" });
  const p = actor(result);
  result = transition(result.state, { playerId: p.id }, { type: "call" });
  assert.equal(result.state.awaitingStreetConfirmation, "flop");
  result = transition(result.state, { playerId: "host", role: "host" }, { type: "confirm_flop" });
  assert.equal(result.state.actionSeat, null);
  assert.equal(result.state.awaitingStreetConfirmation, "turn");
});

test("corrupted canonical numeric and physical fields reject before command mutation", () => {
  const base = start(2).state;
  const corruptions = [
    ["version", (state) => { state.version = -1; }],
    ["eventSequence", (state) => { state.eventSequence = -1; }],
    ["totalIssued", (state) => { state.totalIssued = -1; }],
    ["dealerSeat", (state) => { state.dealerSeat = -1; }],
    ["player.seat-out-of-range", (state) => { state.players[0].seat = 9; }],
    ["smallBlind", (state) => { state.smallBlind = 0; }],
    ["bigBlind", (state) => { state.bigBlind = -1; }],
    ["nominalBringIn", (state) => { state.nominalBringIn = -1; }],
    ["lastFullRaiseIncrement", (state) => { state.lastFullRaiseIncrement = -1; }],
    ["currentBet", (state) => { state.currentBet = -1; }],
    ["player.stack", (state) => { state.players[0].stack = -1; }],
    ["player.seat", (state) => { state.players[0].seat = -1; }],
    ["pot.amount", (state) => { state.pots = [{ id: "pot-1", amount: -1, eligiblePlayerIds: [], commitmentLevel: 1 }]; }],
    ["return.amount", (state) => { state.unmatchedReturns = [{ playerId: "p1", amount: -1, commitmentLevel: 1 }]; }],
    ["settledAwards.amount", (state) => { state.settledAwards = { p1: -1 }; }],
    ["settledAwards.null", (state) => { state.settledAwards = null; }],
    ["settledReturns.null", (state) => { state.settledReturns = null; }],
    ["players.null", (state) => { state.players = null; }],
    ["pots.null", (state) => { state.pots = null; }],
    ["returns.null", (state) => { state.unmatchedReturns = null; }],
    ["pendingWinners.null", (state) => { state.pendingWinners = null; }],
    ["pot.eligible-array", (state) => { state.pots = [{ id: "pot-1", amount: 1, eligiblePlayerIds: null, commitmentLevel: 1 }]; }],
    ["pendingWinners.nested-array", (state) => { state.pendingWinners = { "pot-1": "p1" }; }],
  ];
  for (const [label, corrupt] of corruptions) {
    const state = structuredClone(base); corrupt(state);
    const before = structuredClone(state);
    const result = transition(state, { playerId: "p1" }, { type: "call" });
    assert.equal(result.ok, false, label);
    assert.equal(result.code, "INVARIANT_FAILED", label);
    assert.deepEqual(state, before, label);
  }
});

test("malformed pending winners reject atomically before settlement payout", () => {
  const showdownState = (foldThird = false) => {
    const state = createHand([
      { id: "p1", seat: 1, stack: 0 }, { id: "p2", seat: 4, stack: 0 }, { id: "p3", seat: 7, stack: 0 },
    ], { smallBlind: 5, bigBlind: 10 }, 4);
    state.totalIssued = 21;
    state.street = "showdown";
    state.players = state.players.map((p) => ({ ...p, stack: 0, handCommitment: 7, streetCommitment: 7, folded: foldThird && p.id === "p3" }));
    state.pots = derivePots(state).pots;
    return state;
  };
  const cases = [
    ["unknown", () => ({ "pot-1": ["missing"] }), false],
    ["duplicate", () => ({ "pot-1": ["p1", "p1"] }), false],
    ["ineligible-folded", () => ({ "pot-1": ["p1", "p3"] }), true],
    ["empty", () => ({ "pot-1": [] }), false],
    ["missing", () => ({}), false],
    ["extra-pot", () => ({ "pot-1": ["p1"], "pot-9": ["p1"] }), false],
  ];
  for (const [label, pendingFactory, folded] of cases) {
    const state = showdownState(folded); state.pendingWinners = pendingFactory(); const before = structuredClone(state);
    const result = transition(state, { playerId: "host", role: "host" }, { type: "confirm_settlement" });
    assert.equal(result.ok, false, label);
    assert.equal(result.code, label === "missing" ? "INVALID_TRANSITION" : "INVARIANT_FAILED", label);
    assert.deepEqual(state, before, label);
  }
  const missingReturn = showdownState();
  missingReturn.unmatchedReturns = [{ playerId: "missing", amount: 1, commitmentLevel: 1 }];
  const beforeMissingReturn = structuredClone(missingReturn);
  const missingReturnResult = transition(missingReturn, { playerId: "host", role: "host" }, { type: "confirm_settlement" });
  assert.equal(missingReturnResult.ok, false);
  assert.equal(missingReturnResult.code, "INVARIANT_FAILED");
  assert.deepEqual(missingReturn, beforeMissingReturn);
});

test("settled return corruption rejects before starting a new hand", () => {
  const corruptions = [
    ["negative", -1],
    ["fractional", 0.5],
    ["unknown-player", ["missing", 1]],
  ];
  for (const [label, value] of corruptions) {
    const state = createHand(players(2), { smallBlind: 5, bigBlind: 10 }, 1);
    state.settledReturns = Array.isArray(value) ? { [value[0]]: value[1] } : { p1: value };
    const before = structuredClone(state);
    const result = transition(state, { playerId: "host", role: "host" }, { type: "start_hand" });
    assert.equal(result.ok, false, label);
    assert.equal(result.code, "INVARIANT_FAILED", label);
    assert.deepEqual(state, before, label);
  }
});
