export type Street = "preflop" | "flop" | "turn" | "river" | "showdown" | "settled";
export type ActionName = "fold" | "check" | "call" | "bet_to" | "raise_to" | "all_in";
export type Command =
  | { type: "start_hand" }
  | { type: "fold" | "check" | "call" | "all_in" }
  | { type: "bet_to" | "raise_to"; amount: number }
  | { type: "confirm_flop" | "confirm_turn" | "confirm_river" }
  | { type: "select_pot_winners"; potId: string; winnerIds: string[] }
  | { type: "confirm_settlement" };

export type EnginePlayer = {
  id: string;
  seat: number;
  stack: number;
  folded: boolean;
  allIn: boolean;
  handCommitment: number;
  streetCommitment: number;
  actedSinceFullRaise: boolean;
  amountFacedAtLastAction: number;
};

export type Pot = { id: string; amount: number; eligiblePlayerIds: string[]; commitmentLevel: number };
export type UnmatchedReturn = { playerId: string; amount: number; commitmentLevel: number };
export type HandState = {
  version: number;
  eventSequence: number;
  totalIssued: number;
  dealerSeat: number;
  smallBlind: number;
  bigBlind: number;
  street: Street;
  currentBet: number;
  lastFullRaiseIncrement: number;
  nominalBringIn: number;
  actionSeat: number | null;
  awaitingStreetConfirmation: "flop" | "turn" | "river" | null;
  players: EnginePlayer[];
  pots: Pot[];
  unmatchedReturns: UnmatchedReturn[];
  pendingWinners: Record<string, string[]>;
  settledAwards: Record<string, number>;
  settledReturns: Record<string, number>;
};

export type Actor = { playerId: string; role?: "host" | "player" };
export type PublicEvent = {
  sequence: number;
  stateVersion: number;
  type: string;
  actorPlayerId: string | null;
  affectedPlayerId?: string;
  payload: Record<string, string | number | boolean | string[]>;
};
export type InvariantResults = { ok: true; checks: string[] } | { ok: false; failed: string };
export type TransitionAccepted = { ok: true; state: HandState; events: PublicEvent[]; legalActions: ActionName[]; invariants: InvariantResults };
export type TransitionRejected = { ok: false; code: "INVALID_TRANSITION" | "ILLEGAL_ACTION" | "INVALID_AMOUNT" | "NOT_YOUR_TURN" | "INVARIANT_FAILED"; message: string; invariants?: InvariantResults };
export type TransitionResult = TransitionAccepted | TransitionRejected;
