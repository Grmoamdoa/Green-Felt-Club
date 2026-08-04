export type PollPhase = "lobby" | "gameplay";
export type PollSchedule = { phase: PollPhase; hidden: boolean; failures: number; jitter?: number };

export function pollDelay({ phase, hidden, failures, jitter = Math.random() }: PollSchedule): number {
  const baseline = hidden ? 15_000 : phase === "gameplay" ? 1_000 : 2_000;
  if (failures <= 0) return baseline;
  const backoff = Math.min(15_000, baseline * (2 ** Math.min(failures, 4)));
  const spread = Math.min(500, Math.max(50, backoff * 0.1));
  const boundedJitter = (Math.max(0, Math.min(1, jitter)) * 2 - 1) * spread;
  return Math.max(baseline, Math.min(15_000, Math.round(backoff + boundedJitter)));
}

export function remainingPollDelay(schedule: PollSchedule, elapsedMs: number): number {
  return Math.max(0, pollDelay(schedule) - Math.max(0, elapsedMs));
}

export function shouldWakePoll(event: "visibilitychange" | "focus" | "pageshow" | "online", visibility: "visible" | "hidden"): boolean {
  return event !== "visibilitychange" ? true : visibility === "visible";
}

export function shouldDeduplicateWake(lastWakeAt: number, now: number, windowMs = 100): boolean {
  return now - lastWakeAt >= windowMs;
}
