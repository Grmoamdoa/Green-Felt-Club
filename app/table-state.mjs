/**
 * Maps physical seats to visual plaque positions. The first position is always
 * the local viewer at six o'clock; the rest continue clockwise around the rail.
 */
export const seatSlotsByCount = {
  2: [5, 1],
  3: [5, 8, 3],
  4: [5, 7, 1, 3],
  5: [5, 7, 8, 2, 3],
  6: [5, 6, 8, 1, 2, 4],
  7: [5, 6, 7, 1, 2, 3, 4],
  8: [5, 6, 7, 8, 1, 2, 3, 4],
};

export function isSeatCount(value) {
  return Number.isInteger(value) && value >= 2 && value <= 8;
}

export function projectSeat(actualSeat, seatCount, localSeat) {
  if (!isSeatCount(seatCount) || !Number.isInteger(actualSeat) || actualSeat < 1 || actualSeat > seatCount) {
    throw new RangeError("Seat numbers must be within a supported two-to-eight seat table.");
  }

  if (!Number.isInteger(localSeat) || localSeat < 1 || localSeat > seatCount) {
    return seatSlotsByCount[seatCount][actualSeat - 1];
  }

  const offsetFromLocal = (actualSeat - localSeat + seatCount) % seatCount;
  return seatSlotsByCount[seatCount][offsetFromLocal];
}

export function projectTableSeats(players, seatCount) {
  if (!isSeatCount(seatCount)) {
    throw new RangeError("Seat count must be an integer from two through eight.");
  }

  const localSeat = players.find((player) => player.local)?.seat;
  const playerBySeat = new Map(players.map((player) => [player.seat, player]));

  return Array.from({ length: seatCount }, (_, index) => {
    const seat = index + 1;
    return {
      seat,
      position: projectSeat(seat, seatCount, localSeat),
      player: playerBySeat.get(seat),
    };
  });
}

/**
 * Returns the minimum legal bet/raise target without assuming that a restored
 * canonical table already has an active hand.
 */
export function getCanonicalMinTarget(hand, legalActions, bigBlind) {
  if (!hand) return bigBlind;
  if (legalActions.includes("raise_to")) return hand.currentBet + hand.lastFullRaiseIncrement;
  return hand.currentBet === 0 ? bigBlind : hand.currentBet + hand.lastFullRaiseIncrement;
}

export function getTableJoinUrl(origin, code) {
  if (!origin || !code) return "";
  return new URL(`/join/${encodeURIComponent(code)}`, origin).toString();
}
