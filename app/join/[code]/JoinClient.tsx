"use client";

import { FormEvent, useState } from "react";

type Snapshot = { tableId: string; name: string; code: string; version: number; viewer: { playerId: string | null }; players: Array<{ playerId: string; seat: number | null; name: string; status: string }> };
type Lookup = { tableId: string; joinable: boolean; message?: string };
type JoinResult = { snapshot: Snapshot; message?: string };

export default function JoinClient({ code }: { code: string }) {
  const [name, setName] = useState(""); const [snapshot, setSnapshot] = useState<Snapshot | null>(null); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const join = async (event: FormEvent) => { event.preventDefault(); setBusy(true); setError(""); try { const lookup = await fetch(`/api/tables/lookup?code=${encodeURIComponent(code)}`); const metadata = await lookup.json() as Lookup; if (!lookup.ok || !metadata.joinable) throw new Error(metadata.message ?? "This table is not accepting players."); const response = await fetch(`/api/tables/${metadata.tableId}/join`, { method: "POST", headers: { "Content-Type": "application/json", Origin: window.location.origin }, body: JSON.stringify({ name }) }); const result = await response.json() as JoinResult; if (!response.ok) throw new Error(result.message ?? "Unable to join table."); setSnapshot(result.snapshot); } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to join table."); } finally { setBusy(false); } };
  if (snapshot) { const player = snapshot.players.find((item) => item.playerId === snapshot.viewer.playerId); return <section className="waiting-card" aria-live="polite"><span className="eyebrow">Authenticated player</span><h2>Welcome, {player?.name ?? name}</h2><p>You claimed physical seat {player?.seat ?? "—"} at {snapshot.name}. State version {snapshot.version} is live.</p></section>; }
  return <form className="join-form" onSubmit={join}><label className="field-label" htmlFor="join-name">Your name</label><input id="join-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={24} required autoFocus /><p className="helper">You will claim the lowest available seat.</p>{error && <p className="inline-error" role="alert">{error}</p>}<button className="button button--primary button--full" disabled={busy}>{busy ? "Joining…" : `Join ${code}`}</button></form>;
}
