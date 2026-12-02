export type SettlementPot = { id: string; amount: number; eligiblePlayerIds: string[] };
export type SettlementPlayer = { id: string; seat: number; stack: number };
export type SettlementReturn = { playerId: string; amount: number };

/** Mirrors the engine's clockwise-from-dealer allocation for a local-only preview. */
export function previewSettlementAwards({
  pots,
  players,
  dealerSeat,
  winnerSelections,
  unmatchedReturns = [],
}: {
  pots: SettlementPot[];
  players: SettlementPlayer[];
  dealerSeat: number;
  winnerSelections: Record<string, string[]>;
  unmatchedReturns?: SettlementReturn[];
}) {
  const awards: Record<string, number> = {};
  for (const pot of pots) {
    const winners = winnerSelections[pot.id] ?? [];
    if (!winners.length) continue;
    const clockwise = [...winners].sort((left, right) => {
      const leftSeat = players.find((player) => player.id === left)?.seat;
      const rightSeat = players.find((player) => player.id === right)?.seat;
      if (leftSeat === undefined || rightSeat === undefined) return 0;
      const leftDistance = ((leftSeat - dealerSeat + 8) % 8) || 8;
      const rightDistance = ((rightSeat - dealerSeat + 8) % 8) || 8;
      return leftDistance - rightDistance;
    });
    const base = Math.floor(pot.amount / clockwise.length);
    let odd = pot.amount % clockwise.length;
    for (const playerId of clockwise) awards[playerId] = (awards[playerId] ?? 0) + base + (odd-- > 0 ? 1 : 0);
  }
  for (const returned of unmatchedReturns) awards[returned.playerId] = (awards[returned.playerId] ?? 0) + returned.amount;
  return awards;
}

export function previewResultingStacks(players: SettlementPlayer[], awards: Record<string, number>) {
  return Object.fromEntries(players.map((player) => [player.id, player.stack + (awards[player.id] ?? 0)]));
}

/** Server-recorded pots win, while unsaved selections for other pots remain local drafts. */
export function reconcileWinnerSelections(local: Record<string, string[]>, recorded: Record<string, string[]>) {
  return { ...local, ...recorded };
}
