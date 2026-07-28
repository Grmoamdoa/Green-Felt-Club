import assert from "node:assert/strict";
import test from "node:test";

import { connectionStates, gameplayStates, getCanonicalMinTarget, getGameplayStateDetails, getLobbyStateDetails, getTableJoinUrl, projectSeat, projectTableSeats, seatSlotsByCount } from "../app/table-state.mjs";
import { pollDelay, shouldDeduplicateWake, shouldWakePoll } from "../app/polling.ts";

test("poll schedule backs off with bounded jitter and wake listeners deduplicate", () => {
  assert.equal(pollDelay({ phase: "gameplay", hidden: false, failures: 0 }), 1000);
  assert.equal(pollDelay({ phase: "lobby", hidden: true, failures: 0 }), 15000);
  assert.ok(pollDelay({ phase: "gameplay", hidden: false, failures: 8, jitter: 1 }) <= 15000);
  assert.equal(shouldWakePoll("visibilitychange", "hidden"), false);
  assert.equal(shouldWakePoll("visibilitychange", "visible"), true);
  assert.equal(shouldWakePoll("online", "hidden"), true);
  assert.equal(shouldDeduplicateWake(1000, 1050), false);
  assert.equal(shouldDeduplicateWake(1000, 1101), true);
});

test("every supported seat count keeps the local player at six o'clock", () => {
  for (let seatCount = 2; seatCount <= 8; seatCount += 1) {
    for (let localSeat = 1; localSeat <= seatCount; localSeat += 1) {
      assert.equal(projectSeat(localSeat, seatCount, localSeat), 5, `${seatCount}-max, physical seat ${localSeat}`);
    }
  }
});

test("seat projection uses a unique representative plaque for each table size", () => {
  for (let seatCount = 2; seatCount <= 8; seatCount += 1) {
    const projected = projectTableSeats([], seatCount).map((entry) => entry.position);
    assert.deepEqual(projected, seatSlotsByCount[seatCount]);
    assert.equal(new Set(projected).size, seatCount);
  }
});

test("seat projection rotates all players relative to the local viewer", () => {
  const projected = projectTableSeats([
    { name: "Alex", seat: 1 },
    { name: "Maya", seat: 3, local: true },
    { name: "Jo", seat: 5 },
    { name: "Rae", seat: 6 },
  ], 6);

  assert.equal(projected.find((entry) => entry.player?.local)?.position, 5);
  assert.equal(projected.find((entry) => entry.seat === 4)?.position, 6);
  assert.equal(projected.find((entry) => entry.seat === 2)?.position, 4);
});

test("lobby state details disable controls outside the open state", () => {
  const open = getLobbyStateDetails("open", 3, 4, 6);
  assert.equal(open.controlsDisabled, false);
  assert.match(open.copy, /4 of 6/);

  for (const state of ["locked", "starting", "reconnecting", "removed", "closed"]) {
    const details = getLobbyStateDetails(state, 3, 4, 6);
    assert.equal(details.controlsDisabled, true, state);
  }
  assert.match(getLobbyStateDetails("removed", 3, 4, 6).heading, /removed/i);
  assert.match(getLobbyStateDetails("closed", 3, 4, 6).heading, /closed/i);
});

test("gameplay review states keep locally actionable controls explicit", () => {
  assert.equal(getGameplayStateDetails("turn", "connected").controlsDisabled, false);

  for (const state of gameplayStates.filter((state) => state !== "turn")) {
    assert.equal(getGameplayStateDetails(state, "connected").controlsDisabled, true, state);
  }
  for (const connection of connectionStates.filter((connection) => connection !== "connected")) {
    const details = getGameplayStateDetails("turn", connection);
    assert.equal(details.controlsDisabled, true, connection);
    assert.match(details.heading, /offline|reconnecting/i);
  }
  assert.equal(getGameplayStateDetails("sittingOut", "connected").recoveryAction, "Return next hand");
  assert.equal(getGameplayStateDetails("stale", "connected").recoveryAction, "Refresh state");
  assert.equal(getGameplayStateDetails("ended", "connected").recoveryAction, "Return to start");
});

test("restored canonical tables without an active hand keep safe betting bounds", () => {
  assert.equal(getCanonicalMinTarget(null, ["start_hand", "pause_game"], 20), 20);
  assert.equal(getCanonicalMinTarget({ currentBet: 0, lastFullRaiseIncrement: 20 }, ["bet_to"], 20), 20);
  assert.equal(getCanonicalMinTarget({ currentBet: 40, lastFullRaiseIncrement: 20 }, ["raise_to"], 20), 60);
});

test("restored tables rebuild the canonical shareable join URL", () => {
  assert.equal(getTableJoinUrl("https://green.example", "A7B9"), "https://green.example/join/A7B9");
  assert.equal(getTableJoinUrl("https://green.example", ""), "");
});
