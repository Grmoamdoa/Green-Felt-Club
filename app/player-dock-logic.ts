export type WagerContext = {
  minTarget: number;
  maxTarget: number;
  hasWagerAction: boolean;
  wagerAction: "bet_to" | "raise_to" | null;
};

export type WagerInputState = WagerContext & { amount: string };

export function parseWagerAmount(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function clampWagerAmount(value: number, context: WagerContext): number {
  const lowerBound = Math.min(context.minTarget, context.maxTarget);
  const upperBound = Math.max(context.minTarget, context.maxTarget);
  return Math.min(upperBound, Math.max(lowerBound, value));
}

export function wagerContextChanged(previous: WagerContext, current: WagerContext): boolean {
  return previous.minTarget !== current.minTarget || previous.maxTarget !== current.maxTarget || previous.hasWagerAction !== current.hasWagerAction || previous.wagerAction !== current.wagerAction;
}

export function reconcileWagerInput(previous: WagerInputState, current: WagerContext): WagerInputState {
  if (!wagerContextChanged(previous, current)) return previous;
  const parsed = parseWagerAmount(previous.amount);
  const target = clampWagerAmount(parsed ?? current.minTarget, current);
  return { ...current, amount: String(target) };
}
