"use client";

import { FormEvent, useEffect, useState } from "react";
import { pollDelay, shouldDeduplicateWake, shouldWakePoll } from "../../polling";

type Snapshot = { tableId: string; name: string; code: string; status: string; version: number; settings: { bigBlind: number }; viewer: { sessionId?: string; playerId: string | null; role?: string; csrfToken?: string }; management?: { topUpRequests?: Record<string, { amount: number; reason: string }> }; legalActions?: string[]; hand?: { street: string; actionSeat: number | null; currentBet: number; lastFullRaiseIncrement: number; awaitingStreetConfirmation: string | null; players: Array<{ id: string; seat: number; stack: number; streetCommitment: number }> } | null; players: Array<{ playerId: string; seat: number | null; name: string; status: string; stack?: number }> };
type Lookup = { tableId: string; joinable: boolean; message?: string };
type JoinResult = { snapshot: Snapshot; message?: string };

export default function JoinClient({ code }: { code: string }) {
  const [name, setName] = useState(""); const [snapshot, setSnapshot] = useState<Snapshot | null>(null); const [error, setError] = useState(""); const [busy, setBusy] = useState(false); const [amount, setAmount] = useState(""); const [topUpAmount, setTopUpAmount] = useState(""); const [topUpReason, setTopUpReason] = useState("");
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
      inFlight = true; const requestGeneration = ++generation;
      try {
        const response = await fetch(`/api/tables/${snapshot.tableId}/state`, { credentials: "include", headers: { Origin: window.location.origin, ...(etag ? { "If-None-Match": etag } : {}) } });
        etag = response.headers.get("etag") ?? etag;
        if (response.status === 200) { const result = await response.json() as { snapshot?: Snapshot }; if (!stopped && requestGeneration === generation && result.snapshot) setSnapshot(result.snapshot); }
        failures = response.ok || response.status === 304 ? 0 : failures + 1;
      } catch { failures += 1; /* retry below; canonical balances remain unchanged */ }
      finally { inFlight = false; if (!stopped) { const hidden = document.visibilityState === "hidden"; const delay = pollDelay({ phase: snapshot.status === "playing" ? "gameplay" : "lobby", hidden, failures }); timer = setTimeout(() => void poll(), delay); } }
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
    const response = await fetch(`/api/tables/${snapshot.tableId}/commands`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Origin: window.location.origin, "X-GFC-CSRF": snapshot.viewer.csrfToken ?? "" }, body: JSON.stringify({ expectedVersion: snapshot.version, idempotencyKey: crypto.randomUUID(), command: { type, ...args } }) });
    const result = await response.json() as { snapshot?: Snapshot; message?: string }; if (!response.ok) throw new Error(result.message ?? "That action is no longer current."); if (result.snapshot) setSnapshot(result.snapshot);
  };
  const join = async (event: FormEvent) => { event.preventDefault(); setBusy(true); setError(""); try { const lookup = await fetch(`/api/tables/lookup?code=${encodeURIComponent(code)}`, { credentials: "include" }); const metadata = await lookup.json() as Lookup; if (!lookup.ok || !metadata.joinable) throw new Error(metadata.message ?? "This table is not accepting players."); const response = await fetch(`/api/tables/${metadata.tableId}/join`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Origin: window.location.origin }, body: JSON.stringify({ name }) }); const result = await response.json() as JoinResult; if (!response.ok) throw new Error(result.message ?? "Unable to join table."); setSnapshot(result.snapshot); } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to join table."); } finally { setBusy(false); } };
  if (snapshot) {
    const player = snapshot.players.find((item) => item.playerId === snapshot.viewer.playerId);
    const can = new Set(snapshot.legalActions ?? []); const playing = snapshot.status === "playing" && snapshot.hand;
    const handPlayer = snapshot.hand?.players.find((item) => item.id === snapshot.viewer.playerId); const minTarget = snapshot.hand?.currentBet ? snapshot.hand.currentBet + snapshot.hand.lastFullRaiseIncrement : snapshot.settings.bigBlind; const maxTarget = handPlayer ? handPlayer.streetCommitment + handPlayer.stack : 0;
    const pendingTopUp = snapshot.viewer.playerId ? snapshot.management?.topUpRequests?.[snapshot.viewer.playerId] : undefined;
    return <section className="waiting-card" aria-live="polite"><span className="eyebrow">Authenticated {snapshot.viewer.role ?? "player"}</span><h2>Welcome, {player?.name ?? name}</h2><p>You claimed physical seat {player?.seat ?? "—"} at {snapshot.name}. State version {snapshot.version} is live.</p>{playing && <><p>{snapshot.hand?.street} · {snapshot.hand?.actionSeat === player?.seat ? "Your turn" : "Waiting for the table"} · Current bet {snapshot.hand?.currentBet}</p><div className="action-dock"><button className="button button--burgundy" disabled={!can.has("fold")} onClick={() => void sendCommand("fold").catch((error) => setError(error.message))}>Fold</button><button className="button button--primary" disabled={!can.has("check")} onClick={() => void sendCommand("check").catch((error) => setError(error.message))}>Check</button><button className="button button--gold" disabled={!can.has("call")} onClick={() => void sendCommand("call").catch((error) => setError(error.message))}>Call</button><button className="button button--gold" disabled={!can.has("all_in")} onClick={() => void sendCommand("all_in").catch((error) => setError(error.message))}>All in</button></div><div className="two-up"><label className="field-label" htmlFor="player-amount">Bet / raise to<input id="player-amount" type="number" min={minTarget} max={maxTarget} value={amount} onChange={(event) => setAmount(event.target.value)} /></label><button className="button button--primary" disabled={(!can.has("bet_to") && !can.has("raise_to")) || !Number.isSafeInteger(Number(amount)) || Number(amount) < minTarget || Number(amount) > maxTarget} onClick={() => void sendCommand(can.has("raise_to") ? "raise_to" : "bet_to", { amount: Number(amount) }).catch((error) => setError(error.message))}>{can.has("raise_to") ? "Raise to" : "Bet to"}</button></div></>}{can.has("request_top_up") && <div className="top-up-request"><span className="eyebrow">Between-hand top-up request</span>{pendingTopUp ? <p>Pending host review: +{pendingTopUp.amount} · {pendingTopUp.reason}</p> : <><div className="split-fields"><label><span>Amount</span><input type="number" min="1" value={topUpAmount} onChange={(event) => setTopUpAmount(event.target.value)} /></label><label><span>Reason</span><input maxLength={120} value={topUpReason} onChange={(event) => setTopUpReason(event.target.value)} /></label></div><button className="button button--secondary button--full" disabled={!Number.isSafeInteger(Number(topUpAmount)) || Number(topUpAmount) < 1 || !topUpReason.trim()} onClick={() => void sendCommand("request_top_up", { amount: Number(topUpAmount), reason: topUpReason }).catch((error) => setError(error.message))}>Request top-up</button></>}</div>}{error && <p className="inline-error" role="alert">{error}</p>}</section>;
  }
  return <form className="join-form" onSubmit={join}><label className="field-label" htmlFor="join-name">Your name</label><input id="join-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={24} required autoFocus /><p className="helper">You will claim the lowest available seat.</p>{error && <p className="inline-error" role="alert">{error}</p>}<button className="button button--primary button--full" disabled={busy}>{busy ? "Joining…" : `Join ${code}`}</button></form>;
}
