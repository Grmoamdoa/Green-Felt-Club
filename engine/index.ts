import type { ActionName, Actor, Command, EnginePlayer, HandState, InvariantResults, Pot, PublicEvent, TransitionResult, UnmatchedReturn } from "./types.ts";
export * from "./types.ts";

type RejectionCode = "INVALID_TRANSITION" | "ILLEGAL_ACTION" | "INVALID_AMOUNT" | "NOT_YOUR_TURN" | "INVARIANT_FAILED";
const fail = (code: RejectionCode, message: string): TransitionResult => ({ ok: false, code, message });
const isInt = (n: number) => Number.isSafeInteger(n) && n >= 0;

function clone(s: HandState): HandState {
  return { ...s, players: s.players.map((p) => ({ ...p })), pots: s.pots.map((p) => ({ ...p, eligiblePlayerIds: [...p.eligiblePlayerIds] })), unmatchedReturns: s.unmatchedReturns.map((r) => ({ ...r })), pendingWinners: Object.fromEntries(Object.entries(s.pendingWinners).map(([k, v]) => [k, [...v]])), settledAwards: { ...s.settledAwards }, settledReturns: { ...s.settledReturns } };
}
const nextSeat = (players: EnginePlayer[], seat: number, predicate: (p: EnginePlayer) => boolean) => {
  for (let i = 1; i <= 8; i++) { const p = players.find((x) => x.seat === ((seat - 1 + i) % 8) + 1); if (p && predicate(p)) return p.seat; }
  return null;
};
const live = (p: EnginePlayer) => !p.folded && !p.allIn;
const participating = (p: EnginePlayer) => !p.folded;
const rotateDealer = (s: HandState) => { const next = nextSeat(s.players, s.dealerSeat, (p) => p.stack > 0); if (next !== null) s.dealerSeat = next; };

export function createHand(players: Array<{ id: string; seat: number; stack: number }>, settings: { smallBlind: number; bigBlind: number; totalIssued?: number }, dealerSeat?: number): HandState {
  if (players.length < 2 || players.length > 8 || settings.smallBlind < 1 || settings.bigBlind < settings.smallBlind) throw new RangeError("Invalid hand configuration");
  if (players.some((p) => !isInt(p.stack))) throw new RangeError("Stacks must be non-negative integers");
  if (players.some((p) => !Number.isInteger(p.seat) || p.seat < 1 || p.seat > 8) || new Set(players.map((p) => p.seat)).size !== players.length || new Set(players.map((p) => p.id)).size !== players.length) throw new RangeError("Seats and player IDs must be unique and physical");
  if (!Number.isSafeInteger(settings.smallBlind) || !Number.isSafeInteger(settings.bigBlind)) throw new RangeError("Blind settings must be integers");
  const totalIssued = settings.totalIssued ?? players.reduce((a, p) => a + p.stack, 0);
  if (totalIssued !== players.reduce((a, p) => a + p.stack, 0)) throw new RangeError("Issued counters must equal starting stacks");
  return { version: 0, eventSequence: 0, totalIssued, dealerSeat: dealerSeat ?? players[0].seat, smallBlind: settings.smallBlind, bigBlind: settings.bigBlind, street: "settled", currentBet: 0, lastFullRaiseIncrement: settings.bigBlind, nominalBringIn: settings.bigBlind, actionSeat: null, awaitingStreetConfirmation: null, players: players.map((p) => ({ ...p, folded: false, allIn: false, handCommitment: 0, streetCommitment: 0, actedSinceFullRaise: false, amountFacedAtLastAction: 0 })), pots: [], unmatchedReturns: [], pendingWinners: {}, settledAwards: {}, settledReturns: {} };
}

function derive(s: HandState): { pots: Pot[]; unmatchedReturns: UnmatchedReturn[] } {
  const levels = [...new Set(s.players.map((p) => p.handCommitment).filter((n) => n > 0))].sort((a, b) => a - b);
  const pots: Pot[] = []; const returns: UnmatchedReturn[] = []; let previous = 0;
  for (const level of levels) {
    const contributors = s.players.filter((p) => p.handCommitment >= level);
    const amount = (level - previous) * contributors.length;
    const eligible = contributors.filter(participating).map((p) => p.id);
    if (eligible.length > 1) pots.push({ id: `pot-${pots.length + 1}`, amount, eligiblePlayerIds: eligible, commitmentLevel: level });
    else if (eligible.length === 1) returns.push({ playerId: eligible[0], amount, commitmentLevel: level });
    previous = level;
  }
  return { pots, unmatchedReturns: returns };
}

function pendingSelectionFailure(s: HandState, requireComplete: boolean): string | null {
  if (!s.pendingWinners || typeof s.pendingWinners !== "object" || Array.isArray(s.pendingWinners)) return "pending_winners";
  const potIds = new Set(s.pots.map((pot) => pot.id));
  for (const [potId, winners] of Object.entries(s.pendingWinners)) {
    const pot = s.pots.find((candidate) => candidate.id === potId);
    if (!pot || !Array.isArray(winners) || winners.length === 0 || new Set(winners).size !== winners.length || winners.some((id) => typeof id !== "string" || !pot.eligiblePlayerIds.includes(id))) return "pending_winners";
  }
  if (requireComplete && s.pots.some((pot) => !Object.prototype.hasOwnProperty.call(s.pendingWinners, pot.id))) return "pending_winners";
  if ([...Object.keys(s.pendingWinners)].some((potId) => !potIds.has(potId))) return "pending_winners";
  return null;
}

function containerFailure(s: HandState): string | null {
  if (!s || typeof s !== "object" || !Array.isArray(s.players) || !Array.isArray(s.pots) || !Array.isArray(s.unmatchedReturns) || !s.pendingWinners || typeof s.pendingWinners !== "object" || Array.isArray(s.pendingWinners) || !s.settledAwards || typeof s.settledAwards !== "object" || Array.isArray(s.settledAwards) || !s.settledReturns || typeof s.settledReturns !== "object" || Array.isArray(s.settledReturns)) return "containers";
  if (s.players.some((p) => !p || typeof p !== "object" || typeof p.id !== "string")) return "containers";
  if (s.pots.some((p) => !p || typeof p !== "object" || typeof p.id !== "string" || !Array.isArray(p.eligiblePlayerIds) || p.eligiblePlayerIds.some((id) => typeof id !== "string"))) return "containers";
  if (s.unmatchedReturns.some((r) => !r || typeof r !== "object" || typeof r.playerId !== "string")) return "containers";
  if (Object.values(s.pendingWinners).some((ids) => !Array.isArray(ids) || ids.some((id) => typeof id !== "string"))) return "containers";
  if (Object.values(s.settledAwards).some((amount) => typeof amount !== "number") || Object.values(s.settledReturns).some((amount) => typeof amount !== "number")) return "containers";
  return null;
}

function sameReturns(actual: UnmatchedReturn[], expected: UnmatchedReturn[]): boolean {
  return actual.length === expected.length && actual.every((item, index) => item.playerId === expected[index].playerId && item.amount === expected[index].amount && item.commitmentLevel === expected[index].commitmentLevel);
}

function legal(s: HandState): ActionName[] {
  const p = s.actionSeat === null ? undefined : s.players.find((x) => x.seat === s.actionSeat);
  if (!p || !live(p) || s.awaitingStreetConfirmation || s.street === "showdown" || s.street === "settled") return [];
  const owed = Math.max(0, s.currentBet - p.streetCommitment); const actions: ActionName[] = [];
  if (!owed) actions.push("check"); else { actions.push("fold", "call"); }
  const canRaise = !p.actedSinceFullRaise || s.currentBet - p.amountFacedAtLastAction >= s.lastFullRaiseIncrement;
  if (p.stack > owed) {
    if (s.currentBet === 0) actions.push("bet_to");
    else if (canRaise) actions.push("raise_to");
  }
  if (p.stack <= owed || s.currentBet === 0 || canRaise) actions.push("all_in"); return actions;
}

function invariant(s: HandState, previous?: HandState, events: PublicEvent[] = []): InvariantResults {
  const checks = ["integers", "configuration", "conservation", "pot_coverage", "eligibility", "actor_validity", "event_sequence", "settlement_total", "version_monotonicity"];
  const containers = containerFailure(s); if (containers) return { ok: false, failed: containers };
  const canonicalNumbers = [s.version, s.eventSequence, s.totalIssued, s.dealerSeat, s.smallBlind, s.bigBlind, s.currentBet, s.lastFullRaiseIncrement, s.nominalBringIn];
  const nestedNumbers = [
    ...s.players.flatMap((p) => [p.seat, p.stack, p.handCommitment, p.streetCommitment, p.amountFacedAtLastAction]),
    ...s.pots.flatMap((p) => [p.amount, p.commitmentLevel]),
    ...s.unmatchedReturns.flatMap((r) => [r.amount, r.commitmentLevel]),
    ...Object.values(s.settledAwards),
    ...Object.values(s.settledReturns),
  ];
  if ([...canonicalNumbers, ...nestedNumbers].some((n) => !isInt(n))) return { ok: false, failed: "integers" };
  if (new Set(s.players.map((p) => p.seat)).size !== s.players.length || new Set(s.players.map((p) => p.id)).size !== s.players.length || s.players.some((p) => p.seat < 1 || p.seat > 8) || !Number.isSafeInteger(s.smallBlind) || !Number.isSafeInteger(s.bigBlind) || s.smallBlind < 1 || s.smallBlind > s.bigBlind || s.bigBlind < 1 || s.nominalBringIn !== s.bigBlind || s.lastFullRaiseIncrement < 1 || !s.players.some((p) => p.seat === s.dealerSeat)) return { ok: false, failed: "configuration" };
  if (s.street !== "settled" && (s.currentBet < 0 || (s.street === "preflop" && s.currentBet < s.nominalBringIn))) return { ok: false, failed: "configuration" };
  if (s.players.some((p) => p.streetCommitment > p.handCommitment)) return { ok: false, failed: "conservation" };
  if (s.unmatchedReturns.some((r) => !s.players.some((p) => p.id === r.playerId && !p.folded))) return { ok: false, failed: "eligibility" };
  if ((s.street === "showdown" && !sameReturns(s.unmatchedReturns, derive(s).unmatchedReturns)) || (s.street === "settled" && s.unmatchedReturns.length > 0)) return { ok: false, failed: "pot_coverage" };
  const pendingFailure = pendingSelectionFailure(s, false); if (pendingFailure) return { ok: false, failed: pendingFailure };
  const total = s.players.reduce((a, p) => a + p.stack + p.handCommitment, 0);
  if (total !== s.totalIssued) return { ok: false, failed: "conservation" };
  const d = derive(s); if (d.pots.reduce((a, p) => a + p.amount, 0) + d.unmatchedReturns.reduce((a, r) => a + r.amount, 0) !== s.players.reduce((a, p) => a + p.handCommitment, 0)) return { ok: false, failed: "pot_coverage" };
  if (s.pots.some((p) => p.eligiblePlayerIds.some((id) => !s.players.some((player) => player.id === id && !player.folded)))) return { ok: false, failed: "eligibility" };
  if (s.actionSeat !== null && legal(s).length === 0 && !s.awaitingStreetConfirmation && s.street !== "showdown" && s.street !== "settled") return { ok: false, failed: "actor_validity" };
  if (s.actionSeat !== null && !s.players.some((p) => p.seat === s.actionSeat && live(p))) return { ok: false, failed: "actor_validity" };
  if (previous && (s.version !== previous.version + 1 || s.eventSequence !== previous.eventSequence + events.length || events.length < 1 || events.some((e, i) => e.sequence !== previous.eventSequence + i + 1 || e.stateVersion !== s.version))) return { ok: false, failed: "event_sequence" };
  if (!s.settledAwards || typeof s.settledAwards !== "object" || Object.keys(s.settledAwards).some((id) => !s.players.some((p) => p.id === id)) || Object.values(s.settledAwards).some((n) => !isInt(n))) return { ok: false, failed: "settlement_total" };
  if (!s.settledReturns || typeof s.settledReturns !== "object" || Object.keys(s.settledReturns).some((id) => !s.players.some((p) => p.id === id)) || Object.values(s.settledReturns).some((n) => !isInt(n))) return { ok: false, failed: "settlement_total" };
  if (s.street === "settled" && s.players.some((p) => p.handCommitment !== 0 || p.streetCommitment !== 0)) return { ok: false, failed: "settlement_total" };
  if (previous && s.street === "settled" && previous.street !== "settled") {
    const committed = previous.players.reduce((sum, p) => sum + p.handCommitment, 0);
    const awarded = Object.entries(s.settledAwards).reduce((sum, [, n]) => sum + n, 0) - Object.entries(previous.settledAwards).reduce((sum, [, n]) => sum + n, 0);
    if (awarded !== committed) return { ok: false, failed: "settlement_total" };
  }
  return { ok: true, checks };
}

function event(s: HandState, type: string, actorPlayerId: string | null, payload: Record<string, string | number | boolean | string[]> = {}, affectedPlayerId?: string): PublicEvent { return { sequence: 0, stateVersion: 0, type, actorPlayerId, ...(affectedPlayerId ? { affectedPlayerId } : {}), payload: { ...payload } }; }
function finishStreet(s: HandState): void {
  const eligible = s.players.filter(participating); const canAct = eligible.filter(live);
  const done = canAct.length === 0 || (canAct.every((p) => p.streetCommitment === s.currentBet || p.stack === 0) && canAct.every((p) => p.actedSinceFullRaise));
  if (!done) return;
  if (eligible.length <= 1) { s.street = "showdown"; s.actionSeat = null; return; }
  if (s.street === "river") { s.street = "showdown"; s.actionSeat = null; return; }
  s.awaitingStreetConfirmation = s.street === "preflop" ? "flop" : s.street === "flop" ? "turn" : "river"; s.actionSeat = null;
}

export function transition(input: HandState, actor: Actor, command: Command): TransitionResult {
  const inputInvariant = invariant(input); if (!inputInvariant.ok) return { ok: false, code: "INVARIANT_FAILED", message: inputInvariant.failed, invariants: inputInvariant };
  const s = clone(input); const events: PublicEvent[] = [];
  if (command.type === "start_hand") {
    if (actor.role !== "host") return fail("ILLEGAL_ACTION", "Only the host may start a hand.");
    if (s.street !== "settled") return fail("INVALID_TRANSITION", "A hand is already active.");
    const inHand = s.players.filter((p) => p.stack > 0); if (inHand.length < 2) return fail("INVALID_TRANSITION", "At least two players are required.");
    s.players.forEach((p) => { p.folded = false; p.allIn = false; p.handCommitment = 0; p.streetCommitment = 0; p.actedSinceFullRaise = false; p.amountFacedAtLastAction = 0; }); s.pots = []; s.unmatchedReturns = []; s.pendingWinners = {}; s.settledAwards = {}; s.settledReturns = {};
    const dealer = s.players.find((p) => p.seat === s.dealerSeat && p.stack > 0) ? s.dealerSeat : inHand[0].seat; s.dealerSeat = dealer; s.street = "preflop";
    const ordered = inHand.slice().sort((a, b) => a.seat - b.seat); const sb = ordered.length === 2 ? dealer : nextSeat(s.players, dealer, (p) => p.stack > 0)!; const bb = nextSeat(s.players, sb, (p) => p.stack > 0)!;
    const post = (seat: number, nominal: number) => { const p = s.players.find((x) => x.seat === seat)!; const amount = Math.min(p.stack, nominal); p.stack -= amount; p.handCommitment = amount; p.streetCommitment = amount; if (!p.stack) p.allIn = true; return amount; };
    const small = post(sb, s.smallBlind); const big = post(bb, s.bigBlind); s.currentBet = s.nominalBringIn; s.actionSeat = nextSeat(s.players, bb, live); events.push(event(s, "hand_started", actor.playerId, { street: s.street }), event(s, "small_blind", actor.playerId, { amount: small, street: s.street }, s.players.find((p) => p.seat === sb)!.id), event(s, "big_blind", actor.playerId, { amount: big, street: s.street }, s.players.find((p) => p.seat === bb)!.id)); finishStreet(s);
  } else if (command.type === "confirm_flop" || command.type === "confirm_turn" || command.type === "confirm_river") {
    if (actor.role !== "host") return fail("ILLEGAL_ACTION", "Only the host may confirm a physical street.");
    if (s.awaitingStreetConfirmation !== command.type.slice(8).toLowerCase()) return fail("INVALID_TRANSITION", "Physical street confirmation is not pending.");
    const next = command.type === "confirm_flop" ? "flop" : command.type === "confirm_turn" ? "turn" : "river"; s.street = next; s.awaitingStreetConfirmation = null; s.players.forEach((p) => { p.streetCommitment = 0; p.actedSinceFullRaise = false; p.amountFacedAtLastAction = 0; }); s.currentBet = 0; s.lastFullRaiseIncrement = s.nominalBringIn; s.actionSeat = nextSeat(s.players, s.dealerSeat, live); events.push(event(s, command.type, actor.playerId, { street: next }));
    if (s.players.filter(live).length <= 1) { if (next === "river") { s.street = "showdown"; s.actionSeat = null; const d = derive(s); s.pots = d.pots; s.unmatchedReturns = d.unmatchedReturns; } else { s.actionSeat = null; s.awaitingStreetConfirmation = next === "flop" ? "turn" : "river"; } }
  } else if (command.type === "select_pot_winners") {
    if (actor.role !== "host") return fail("ILLEGAL_ACTION", "Only the host may select showdown winners.");
    if (s.street !== "showdown") return fail("INVALID_TRANSITION", "Winner selection is only available at showdown.");
    const pot = s.pots.find((p) => p.id === command.potId); if (!pot || !command.winnerIds.length || new Set(command.winnerIds).size !== command.winnerIds.length || command.winnerIds.some((id) => !pot.eligiblePlayerIds.includes(id))) return fail("ILLEGAL_ACTION", "Winner selection is not eligible for this pot."); s.pendingWinners[pot.id] = [...command.winnerIds]; events.push(event(s, "pot_winners_selected", actor.playerId, { potId: pot.id, winnerIds: [...command.winnerIds] }));
  } else if (command.type === "confirm_settlement") {
    if (actor.role !== "host") return fail("ILLEGAL_ACTION", "Only the host may settle a showdown.");
    if (s.street !== "showdown") return fail("INVALID_TRANSITION", "Complete winner selection is required.");
    const pendingFailure = pendingSelectionFailure(s, false); if (pendingFailure) return { ok: false, code: "INVARIANT_FAILED", message: pendingFailure, invariants: { ok: false, failed: pendingFailure } };
    if (s.pots.some((p) => !s.pendingWinners[p.id])) return fail("INVALID_TRANSITION", "Complete winner selection is required.");
    for (const p of s.pots) { const winners = s.pendingWinners[p.id]; const base = Math.floor(p.amount / winners.length); let odd = p.amount % winners.length; const rotated = winners.slice().sort((a, b) => { const pa = s.players.find((x) => x.id === a)!; const pb = s.players.find((x) => x.id === b)!; const da = ((pa.seat - s.dealerSeat + 8) % 8) || 8; const db = ((pb.seat - s.dealerSeat + 8) % 8) || 8; return da - db; }); for (const id of rotated) { const amount = base + (odd-- > 0 ? 1 : 0); s.players.find((x) => x.id === id)!.stack += amount; s.settledAwards[id] = (s.settledAwards[id] ?? 0) + amount; } events.push(event(s, "pot_awarded", actor.playerId, { amount: p.amount, potId: p.id })); }
    for (const r of s.unmatchedReturns) { s.players.find((p) => p.id === r.playerId)!.stack += r.amount; s.settledAwards[r.playerId] = (s.settledAwards[r.playerId] ?? 0) + r.amount; s.settledReturns[r.playerId] = (s.settledReturns[r.playerId] ?? 0) + r.amount; events.push(event(s, "unmatched_return", actor.playerId, { amount: r.amount, commitmentLevel: r.commitmentLevel }, r.playerId)); } s.players.forEach((p) => { p.handCommitment = 0; p.streetCommitment = 0; }); s.unmatchedReturns = []; rotateDealer(s); s.street = "settled"; s.actionSeat = null; events.push(event(s, "settled", actor.playerId, { street: s.street }));
  } else {
    const p = s.players.find((x) => x.id === actor.playerId); if (!p || s.actionSeat !== p.seat) return fail("NOT_YOUR_TURN", "The actor is not the current player.");
    const actions = legal(s); if (!actions.includes(command.type as ActionName)) return fail("ILLEGAL_ACTION", "That action is not legal."); let amount = 0;
    if (command.type === "fold") p.folded = true;
    else if (command.type === "check") { /* no commitment */ }
    else { const maxTarget = p.streetCommitment + p.stack; const target = command.type === "call" ? Math.min(s.currentBet, maxTarget) : command.type === "all_in" ? maxTarget : (command.type === "bet_to" || command.type === "raise_to" ? command.amount : -1); if (!Number.isSafeInteger(target) || target < p.streetCommitment || target > maxTarget) return fail("INVALID_AMOUNT", "Amount must be a safe integer within the remaining stack."); const isAllIn = target === maxTarget; if (command.type === "bet_to" && target < s.nominalBringIn && !isAllIn) return fail("INVALID_AMOUNT", "A bet must meet the nominal bring-in unless all-in."); if (command.type === "raise_to" && target < s.currentBet + s.lastFullRaiseIncrement && !isAllIn) return fail("INVALID_AMOUNT", "A raise must meet the full-raise increment unless all-in."); amount = target - p.streetCommitment; p.stack -= amount; p.streetCommitment = target; p.handCommitment += amount; if (!p.stack) p.allIn = true; if (target > s.currentBet) { const increment = target - s.currentBet; const fullRaise = increment >= s.lastFullRaiseIncrement; s.currentBet = target; if (fullRaise) s.lastFullRaiseIncrement = increment; } }
    p.actedSinceFullRaise = true; p.amountFacedAtLastAction = s.currentBet; events.push(event(s, command.type, p.id, { amount, street: s.street }));
    const next = nextSeat(s.players, p.seat, live); s.actionSeat = next; finishStreet(s);
    if (s.street === "showdown") { const d = derive(s); s.pots = d.pots; s.unmatchedReturns = d.unmatchedReturns; if (s.players.filter(participating).length <= 1) { const winner = s.players.find(participating); const total = s.players.reduce((sum, committed) => sum + committed.handCommitment, 0); if (winner) { winner.stack += total; s.settledAwards[winner.id] = (s.settledAwards[winner.id] ?? 0) + total; events.push(event(s, "uncontested_award", p.id, { amount: total }, winner.id)); } for (const r of s.unmatchedReturns) { s.settledReturns[r.playerId] = (s.settledReturns[r.playerId] ?? 0) + r.amount; events.push(event(s, "unmatched_return", p.id, { amount: r.amount, commitmentLevel: r.commitmentLevel }, r.playerId)); } s.players.forEach((x) => { x.handCommitment = 0; x.streetCommitment = 0; }); s.unmatchedReturns = []; rotateDealer(s); s.street = "settled"; } }
  }
  s.version += 1; const outputEvents = events.map((e, i) => ({ ...e, sequence: input.eventSequence + i + 1, stateVersion: s.version })); s.eventSequence += outputEvents.length; const inv = invariant(s, input, outputEvents); if (!inv.ok) return { ok: false, code: "INVARIANT_FAILED", message: inv.failed, invariants: inv }; return { ok: true, state: s, events: outputEvents, legalActions: legal(s), invariants: inv };
}

export const derivePots = derive;
export const legalActions = legal;
