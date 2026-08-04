"use client";

import { FormEvent, useEffect, useState } from "react";
import { createBrowserUuid } from "../../browser-uuid";
import { clampWagerAmount, parseWagerAmount, reconcileWagerInput, wagerContextChanged, type WagerContext } from "../../player-dock-logic";
import { remainingPollDelay, shouldDeduplicateWake, shouldWakePoll } from "../../polling";
import { projectTableSeats } from "../../table-state.mjs";

type Snapshot = { tableId: string; name: string; code: string; status: string; version: number; seatCount: number; settings: { smallBlind: number; bigBlind: number }; viewer: { sessionId?: string; playerId: string | null; role?: string; csrfToken?: string }; management?: { topUpRequests?: Record<string, { amount: number; reason: string }> }; legalActions?: string[]; hand?: { dealerSeat: number; street: string; actionSeat: number | null; currentBet: number; lastFullRaiseIncrement: number; awaitingStreetConfirmation: string | null; players: Array<{ id: string; seat: number; stack: number; streetCommitment: number; handCommitment: number; folded?: boolean; allIn?: boolean }> } | null; players: Array<{ playerId: string; seat: number | null; name: string; role: string; status: string; stack?: number }> };
type Lookup = { tableId: string; joinable: boolean; message?: string };
type JoinResult = { snapshot: Snapshot; message?: string };

function PlayerTableMap({ snapshot }: { snapshot: Snapshot }) {
  const hand = snapshot.hand;
  const players = snapshot.players
    .filter((player) => player.status === "active" && player.seat !== null)
    .map((player) => {
      const handPlayer = hand?.players.find((item) => item.id === player.playerId);
      return {
        name: player.name,
        seat: player.seat as number,
        stack: handPlayer?.stack ?? player.stack,
        local: player.playerId === snapshot.viewer.playerId,
        host: player.role === "host",
        dealer: hand?.dealerSeat === player.seat,
        state: handPlayer?.folded ? "folded" : handPlayer?.allIn ? "all-in" : hand?.actionSeat === player.seat ? "acting" : undefined,
      };
    });
  const seats = projectTableSeats(players, snapshot.seatCount);
  // Derived pots exist only at showdown. While betting, committed counters are
  // the live pot visible to the table.
  const pot = hand ? hand.players.reduce((total, player) => total + player.handCommitment, 0) : 0;

  return <div className={`table-map table-map--${snapshot.seatCount}`} aria-label="Live table seat map, you are at six o'clock">
    <div className="oval-rail" aria-hidden="true" />
    {seats.map(({ seat, position, player }) => (
      <div key={seat} className={`seat-plaque seat-position-${position} ${player?.local ? "is-local" : ""} ${player?.state ? `is-${player.state}` : ""} is-static`} aria-label={player ? `Physical seat ${seat}: ${player.name}${player.local ? ", you, anchored at six o'clock" : ""}${player.stack !== undefined ? `, stack ${player.stack}` : ""}` : `Physical seat ${seat}, open`}>
        <span className="seat-number">{seat}</span><strong>{player?.name ?? "Open"}</strong><span className="seat-stack">{player?.stack === undefined ? "Open" : player.stack.toLocaleString("en-CA")}</span>
        {player?.host && <span className="seat-tag">Host</span>}{player?.local && <span className="seat-tag">You</span>}{player?.dealer && <span className="dealer" aria-label="Dealer">D</span>}{player?.state && <span className="seat-state">{player.state.replace("-", " ")}</span>}
      </div>
    ))}
    <div className="pot-display" aria-label={`Current pot ${pot}`}><span>Pot</span><strong>{pot.toLocaleString("en-CA")}</strong><small>Blinds {snapshot.settings.smallBlind} / {snapshot.settings.bigBlind}</small></div>
  </div>;
}

export default function JoinClient({ code }: { code: string }) {
  const [name, setName] = useState(""); const [snapshot, setSnapshot] = useState<Snapshot | null>(null); const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const [topUpAmount, setTopUpAmount] = useState(""); const [topUpReason, setTopUpReason] = useState("");
  useEffect(() => {
    let mounted = true;
    const restore = async () => {
      try {
        const lookup = await fetch(`/api/tables/lookup?code=${encodeURIComponent(code)}`, { credentials: "include" });
        const metadata = await lookup.json() as Lookup & { code?: string };
        if (!lookup.ok) { if (mounted) setError(lookup.status === 404 ? "This table no longer exists." : metadata.message ?? "This table is unavailable."); return; }
        const state = await fetch(`/api/tables/${metadata.tableId}/state`, { credentials: "include", headers: { Origin: window.location.origin } });
        const result = await state.json() as { snapshot?: Snapshot; code?: string; message?: string };
        if (state.ok && result.snapshot && result.snapshot.viewer.playerId) { if (mounted) { setSnapshot(result.snapshot); setName(result.snapshot.players.find((player) => player.playerId === result.snapshot?.viewer.playerId)?.name ?? ""); } return; }
        if (mounted && (result.code === "TABLE_EXPIRED" || result.snapshot?.status === "expired")) setError("This table has expired.");
        else if (mounted && state.status === 404) setError("This table no longer exists.");
      } catch { if (mounted) setError("Unable to restore this table right now."); }
    };
    void restore();
    return () => { mounted = false; };
  }, [code]);
  useEffect(() => {
    if (!snapshot) return;
    let stopped = false; let inFlight = false; let etag = ""; let timer: ReturnType<typeof setTimeout>; let failures = 0; let lastWakeAt = 0; let generation = 0;
    const poll = async () => {
      if (stopped || inFlight) return;
      inFlight = true; const requestGeneration = ++generation; const startedAt = Date.now();
      try {
        const response = await fetch(`/api/tables/${snapshot.tableId}/state`, { credentials: "include", headers: { Origin: window.location.origin, ...(etag ? { "If-None-Match": etag } : {}) } });
        etag = response.headers.get("etag") ?? etag;
        if (response.status === 200) { const result = await response.json() as { snapshot?: Snapshot }; if (!stopped && requestGeneration === generation && result.snapshot) setSnapshot(result.snapshot); }
        failures = response.ok || response.status === 304 ? 0 : failures + 1;
      } catch { failures += 1; /* retry below; canonical balances remain unchanged */ }
      finally { inFlight = false; if (!stopped) { const hidden = document.visibilityState === "hidden"; const delay = remainingPollDelay({ phase: snapshot.status === "playing" ? "gameplay" : "lobby", hidden, failures }, Date.now() - startedAt); timer = setTimeout(() => void poll(), delay); } }
    };
    const wake = (event: "visibilitychange" | "focus" | "pageshow" | "online") => { if (!shouldWakePoll(event, document.visibilityState as "visible" | "hidden") || !shouldDeduplicateWake(lastWakeAt, Date.now())) return; lastWakeAt = Date.now(); clearTimeout(timer); void poll(); };
    const onVisibility = () => wake("visibilitychange"); const onFocus = () => wake("focus"); const onPageshow = () => wake("pageshow"); const onOnline = () => wake("online");
    document.addEventListener("visibilitychange", onVisibility); window.addEventListener("focus", onFocus); window.addEventListener("pageshow", onPageshow); window.addEventListener("online", onOnline); void poll();
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener("visibilitychange", onVisibility); window.removeEventListener("focus", onFocus); window.removeEventListener("pageshow", onPageshow); window.removeEventListener("online", onOnline); };
  // The polling loop intentionally captures the table identity and lifecycle cadence.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot?.tableId, snapshot?.status]);
  useEffect(() => {
    if (snapshot?.viewer.role !== "host") return;
    window.localStorage.setItem("gfc_host_lobby", JSON.stringify({ tableId: snapshot.tableId, code: snapshot.code }));
    window.location.replace("/");
  }, [snapshot?.code, snapshot?.tableId, snapshot?.viewer.role]);
  const sendCommand = async (type: string, args: Record<string, unknown> = {}) => {
    if (!snapshot) return;
    const response = await fetch(`/api/tables/${snapshot.tableId}/commands`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Origin: window.location.origin, "X-GFC-CSRF": snapshot.viewer.csrfToken ?? "" }, body: JSON.stringify({ expectedVersion: snapshot.version, idempotencyKey: createBrowserUuid(), command: { type, ...args } }) });
    const result = await response.json() as { snapshot?: Snapshot; message?: string }; if (!response.ok) throw new Error(result.message ?? "That action is no longer current."); if (result.snapshot) setSnapshot(result.snapshot);
  };
  const join = async (event: FormEvent) => { event.preventDefault(); setBusy(true); setError(""); try { const lookup = await fetch(`/api/tables/lookup?code=${encodeURIComponent(code)}`, { credentials: "include" }); const metadata = await lookup.json() as Lookup; if (!lookup.ok || !metadata.joinable) throw new Error(metadata.message ?? "This table is not accepting players."); const response = await fetch(`/api/tables/${metadata.tableId}/join`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Origin: window.location.origin }, body: JSON.stringify({ name }) }); const result = await response.json() as JoinResult; if (!response.ok) throw new Error(result.message ?? "Unable to join table."); setSnapshot(result.snapshot); } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to join table."); } finally { setBusy(false); } };
  if (snapshot) {
    const player = snapshot.players.find((item) => item.playerId === snapshot.viewer.playerId);
    const can = new Set(snapshot.legalActions ?? []); const activeHand = Boolean(snapshot.status === "playing" && snapshot.hand && snapshot.hand.street !== "settled"); const betweenHands = !activeHand && ["playing", "paused"].includes(snapshot.status);
    const handPlayer = snapshot.hand?.players.find((item) => item.id === snapshot.viewer.playerId); const minTarget = snapshot.hand?.currentBet ? snapshot.hand.currentBet + snapshot.hand.lastFullRaiseIncrement : snapshot.settings.bigBlind; const maxTarget = handPlayer ? handPlayer.streetCommitment + handPlayer.stack : 0;
    const currentBet = snapshot.hand?.currentBet ?? 0; const owed = handPlayer ? Math.max(0, currentBet - handPlayer.streetCommitment) : 0;
    const wagerStep = Math.max(1, snapshot.hand?.lastFullRaiseIncrement ?? snapshot.settings.bigBlind);
    const pendingTopUp = snapshot.viewer.playerId ? snapshot.management?.topUpRequests?.[snapshot.viewer.playerId] : undefined;
    return <main className="app-shell gameplay-screen gameplay-screen--player">
      <div className="game-meta game-meta--player"><strong>{snapshot.name}</strong><small>Live table</small></div>
      <PlayerTableMap snapshot={snapshot} />
      <section className="status-zone is-active" aria-live="polite" aria-atomic="true"><span>{activeHand ? snapshot.hand?.actionSeat === player?.seat ? "Your turn" : "Waiting for the table" : snapshot.status === "playing" ? "Waiting for the host to start a hand" : snapshot.status}</span><p>{player?.name ?? name} · seat {player?.seat ?? "—"}{activeHand ? ` · ${owed ? `${owed} to call` : "check is free"}` : ""}</p></section>
      {activeHand && <PlayerDecisionDock legalActions={[...can]} owed={owed} minTarget={minTarget} maxTarget={maxTarget} wagerStep={wagerStep} handStack={handPlayer?.stack} onCommand={sendCommand} onError={setError} />}
      {betweenHands && can.has("request_top_up") && <div className="top-up-request"><span className="eyebrow">Between-hand top-up request</span>{pendingTopUp ? <p>Pending host review: +{pendingTopUp.amount} · {pendingTopUp.reason}</p> : <><div className="split-fields"><label><span>Amount</span><input type="number" min="1" value={topUpAmount} onChange={(event) => setTopUpAmount(event.target.value)} /></label><label><span>Reason</span><input maxLength={120} value={topUpReason} onChange={(event) => setTopUpReason(event.target.value)} /></label></div><button className="button button--secondary button--full" disabled={!Number.isSafeInteger(Number(topUpAmount)) || Number(topUpAmount) < 1 || !topUpReason.trim()} onClick={() => void sendCommand("request_top_up", { amount: Number(topUpAmount), reason: topUpReason }).catch((error) => setError(error.message))}>Request top-up</button></>}</div>}
      {error && <p className="inline-error" role="alert">{error}</p>}
    </main>;
  }
  return <main className="app-shell start-screen"><div className="safe-wrap"><div className="brand" aria-label="Green Felt Club"><span className="brand-suits" aria-hidden="true">♠ ♦ ♣ ♥</span><h1>Green Felt Club</h1><p>Join table {code}</p></div><form className="join-form" onSubmit={join}><label className="field-label" htmlFor="join-name">Your name</label><input id="join-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={24} required autoFocus /><p className="helper">You will claim the lowest available seat.</p>{error && <p className="inline-error" role="alert">{error}</p>}<button className="button button--primary button--full" disabled={busy}>{busy ? "Joining…" : `Join ${code}`}</button></form></div></main>;
}

export function PlayerDecisionDock({ legalActions, owed, minTarget, maxTarget, wagerStep, handStack, onCommand, onError }: { legalActions: string[]; owed: number; minTarget: number; maxTarget: number; wagerStep: number; handStack?: number; onCommand: (type: string, args?: Record<string, unknown>) => Promise<unknown>; onError: (message: string) => void }) {
  const can = new Set(legalActions);
  const wagerAction: WagerContext["wagerAction"] = can.has("raise_to") ? "raise_to" : can.has("bet_to") ? "bet_to" : null;
  const hasWagerAction = wagerAction !== null;
  const wagerContext: WagerContext = { minTarget, maxTarget, hasWagerAction, wagerAction };
  const [amount, setAmount] = useState(() => String(minTarget));
  const [previousWagerContext, setPreviousWagerContext] = useState<WagerContext>(() => wagerContext);
  const wagerInputChanged = wagerContextChanged(previousWagerContext, wagerContext);
  const reconciledAmount = wagerInputChanged ? reconcileWagerInput({ ...previousWagerContext, amount }, wagerContext).amount : amount;
  if (wagerInputChanged) {
    setPreviousWagerContext(wagerContext);
    setAmount(reconciledAmount);
  }
  const enteredAmount = parseWagerAmount(reconciledAmount);
  const selectedAmount = enteredAmount ?? minTarget;
  const validWagerAmount = hasWagerAction && enteredAmount !== null && enteredAmount >= minTarget && enteredAmount <= maxTarget;
  const wagerLabel = wagerAction === "raise_to" ? "Raise" : "Bet";
  const run = (type: string, args: Record<string, unknown> = {}) => void onCommand(type, args).catch((error: unknown) => onError(error instanceof Error ? error.message : "That action is no longer current."));
  const adjustAmount = (delta: number) => {
    if (!hasWagerAction || maxTarget < minTarget) return;
    setAmount(String(clampWagerAmount(selectedAmount + delta, wagerContext)));
  };

  return <section className="player-decision-dock" aria-label="Player actions">
    <div className="player-action-row">
      <button className="button button--burgundy" disabled={!can.has("fold")} onClick={() => run("fold")}>Fold</button>
      <button className="button button--primary" disabled={!can.has("check")} onClick={() => run("check")}>Check</button>
      <button className="button button--gold" disabled={!can.has("call")} onClick={() => run("call")}>Call {owed}</button>
    </div>
    <div className="wager-composer">
      <div className="wager-entry">
        <div className="wager-input-stack">
          <div className="amount-stepper">
            <button type="button" aria-label={`Decrease ${wagerLabel.toLowerCase()} amount`} disabled={!hasWagerAction || selectedAmount <= minTarget} onClick={() => adjustAmount(-wagerStep)}>−</button>
            <label htmlFor="player-amount"><span className="sr-only">{wagerLabel} to</span><input id="player-amount" inputMode="numeric" type="number" min={minTarget} max={maxTarget} step={1} value={reconciledAmount} aria-invalid={hasWagerAction && reconciledAmount.trim() !== "" && !validWagerAmount} onChange={(event) => setAmount(event.target.value)} disabled={!hasWagerAction} /></label>
            <button type="button" aria-label={`Increase ${wagerLabel.toLowerCase()} amount`} disabled={!hasWagerAction || selectedAmount >= maxTarget} onClick={() => adjustAmount(wagerStep)}>+</button>
          </div>
          <button className="all-in-control" disabled={!can.has("all_in")} onClick={() => run("all_in")}>All in{handStack !== undefined ? ` · ${handStack.toLocaleString("en-CA")}` : ""}</button>
        </div>
        <button className="button button--gold wager-submit" disabled={!validWagerAmount} onClick={() => run(wagerAction ?? "bet_to", { amount: selectedAmount })}>{wagerLabel} to {selectedAmount.toLocaleString("en-CA")}</button>
      </div>
    </div>
  </section>;
}
