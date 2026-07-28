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

export const lobbyStates = ["open", "locked", "starting", "reconnecting", "removed", "closed"];
export const gameplayStates = ["turn", "waiting", "folded", "allIn", "sittingOut", "pending", "stale", "paused", "ended"];
export const connectionStates = ["connected", "reconnecting", "offline"];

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

export function getLobbyStateDetails(state, selectedSeat, joinedCount, seatCount) {
  const details = {
    open: {
      heading: "Waiting for host",
      copy: `${joinedCount} of ${seatCount} players joined. Your selected seat is reserved in this mockup.`,
      controlsDisabled: false,
    },
    locked: {
      heading: "Table locked",
      copy: "Your seat is held while the host prepares the game. Seat and name changes are paused.",
      controlsDisabled: true,
    },
    starting: {
      heading: "Game is starting",
      copy: "The host is confirming the table. Your seat is held; lobby controls are temporarily disabled.",
      controlsDisabled: true,
    },
    reconnecting: {
      heading: "Reconnecting",
      copy: "Restoring your seat and the canonical lobby state. Controls are disabled until that is confirmed.",
      controlsDisabled: true,
    },
    removed: {
      heading: "Removed from table",
      copy: "The host removed this session from the table. This seat can no longer be changed.",
      controlsDisabled: true,
    },
    closed: {
      heading: "Table closed",
      copy: "This table has ended or expired. Your seat can no longer be changed; return to Start to join or create another table.",
      controlsDisabled: true,
    },
  };

  const result = details[state];
  if (!result) throw new RangeError("Unknown lobby state.");
  return { ...result, seatLabel: `Seat ${selectedSeat} · You` };
}

/**
 * Static display states only. These messages mirror the UX specification but
 * deliberately do not calculate betting authority or mutate table state.
 */
export function getGameplayStateDetails(state, connection) {
  if (!gameplayStates.includes(state)) throw new RangeError("Unknown gameplay state.");
  if (!connectionStates.includes(connection)) throw new RangeError("Unknown connection state.");

  if (state === "ended") {
    return {
      heading: "Game ended",
      copy: "This mock table is closed. Review the final state or return to Start.",
      controlsDisabled: true,
      localPlayerState: undefined,
      recoveryAction: "Return to start",
    };
  }

  if (connection === "offline") {
    return {
      heading: "Offline",
      copy: "Your phone is offline. Actions stay disabled until a canonical table state is available.",
      controlsDisabled: true,
      localPlayerState: "disconnected",
      recoveryAction: undefined,
    };
  }

  if (connection === "reconnecting") {
    return {
      heading: "Reconnecting",
      copy: "Restoring the canonical table state. Actions are disabled until it arrives.",
      controlsDisabled: true,
      localPlayerState: "disconnected",
      recoveryAction: undefined,
    };
  }

  const details = {
    turn: {
      heading: "Your turn",
      copy: "Call 40 or choose a different mock action.",
      controlsDisabled: false,
      localPlayerState: "acting",
    },
    waiting: {
      heading: "Waiting for Ben",
      copy: "A committed table action is shown in the header; your controls stay in place but are disabled.",
      controlsDisabled: true,
      localPlayerState: undefined,
    },
    folded: {
      heading: "Folded",
      copy: "Observe the hand. Your name and stack remain visible at the table.",
      controlsDisabled: true,
      localPlayerState: "folded",
    },
    allIn: {
      heading: "All in",
      copy: "No further action is needed from you. Continue observing the hand.",
      controlsDisabled: true,
      localPlayerState: "all-in",
    },
    sittingOut: {
      heading: "Sitting out",
      copy: "You remain seated but are excluded from the next mock hand until you return.",
      controlsDisabled: true,
      localPlayerState: "sitting-out",
    },
    pending: {
      heading: "Action submitted",
      copy: "The mock client is waiting for a committed response. Official amounts have not changed locally.",
      controlsDisabled: true,
      localPlayerState: "pending",
    },
    stale: {
      heading: "Table state changed",
      copy: "This mock action was rejected as stale. Refreshing restores the currently legal controls.",
      controlsDisabled: true,
      localPlayerState: undefined,
    },
    paused: {
      heading: "Table paused",
      copy: "Host controls are keeping the table safe while play is paused.",
      controlsDisabled: true,
      localPlayerState: undefined,
    },
  };

  const result = details[state];
  return {
    ...result,
    recoveryAction: state === "sittingOut" ? "Return next hand" : state === "stale" ? "Refresh state" : undefined,
  };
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
