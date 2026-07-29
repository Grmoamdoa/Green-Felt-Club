import assert from "node:assert/strict";
import test from "node:test";

import { etag, ifNoneMatchMatches } from "../app/http-cache.ts";
import { getCanonicalMinTarget, getTableJoinUrl, projectSeat, projectTableSeats, seatSlotsByCount } from "../app/table-state.mjs";
import { pollDelay, remainingPollDelay, shouldDeduplicateWake, shouldWakePoll } from "../app/polling.ts";

test("poll schedule backs off with bounded jitter and wake listeners deduplicate", () => {
  assert.equal(pollDelay({ phase: "gameplay", hidden: false, failures: 0 }), 1000);
  assert.equal(remainingPollDelay({ phase: "gameplay", hidden: false, failures: 0 }, 275), 725);
  assert.equal(remainingPollDelay({ phase: "gameplay", hidden: false, failures: 0 }, 1200), 0);
  assert.equal(pollDelay({ phase: "lobby", hidden: true, failures: 0 }), 15000);
  assert.ok(pollDelay({ phase: "gameplay", hidden: false, failures: 8, jitter: 1 }) <= 15000);
  assert.equal(shouldWakePoll("visibilitychange", "hidden"), false);
  assert.equal(shouldWakePoll("visibilitychange", "visible"), true);
  assert.equal(shouldWakePoll("online", "hidden"), true);
  assert.equal(shouldDeduplicateWake(1000, 1050), false);
  assert.equal(shouldDeduplicateWake(1000, 1101), true);
});

test("conditional state validators use weak comparison", () => {
  const current = etag(17);
  assert.equal(ifNoneMatchMatches('W/"v17"', current), true);
  assert.equal(ifNoneMatchMatches('"v12", W/"v17"', current), true);
  assert.equal(ifNoneMatchMatches("*", current), true);
  assert.equal(ifNoneMatchMatches('W/"v18"', current), false);
  assert.equal(ifNoneMatchMatches(null, current), false);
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

test("restored canonical tables without an active hand keep safe betting bounds", () => {
  assert.equal(getCanonicalMinTarget(null, ["start_hand", "pause_game"], 20), 20);
  assert.equal(getCanonicalMinTarget({ currentBet: 0, lastFullRaiseIncrement: 20 }, ["bet_to"], 20), 20);
  assert.equal(getCanonicalMinTarget({ currentBet: 40, lastFullRaiseIncrement: 20 }, ["raise_to"], 20), 60);
});

test("restored tables rebuild the canonical shareable join URL", () => {
  assert.equal(getTableJoinUrl("https://green.example", "A7B9"), "https://green.example/join/A7B9");
  assert.equal(getTableJoinUrl("https://green.example", ""), "");
});
