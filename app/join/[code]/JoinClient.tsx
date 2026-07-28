"use client";

import { FormEvent, useEffect, useState } from "react";

type Snapshot = { tableId: string; name: string; code: string; status: string; version: number; viewer: { playerId: string | null; role?: string }; players: Array<{ playerId: string; seat: number | null; name: string; status: string }> };
type Lookup = { tableId: string; joinable: boolean; message?: string };
type JoinResult = { snapshot: Snapshot; message?: string };

export default function JoinClient({ code }: { code: string }) {
  const [name, setName] = useState(""); const [snapshot, setSnapshot] = useState<Snapshot | null>(null); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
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
  const join = async (event: FormEvent) => { event.preventDefault(); setBusy(true); setError(""); try { const lookup = await fetch(`/api/tables/lookup?code=${encodeURIComponent(code)}`, { credentials: "include" }); const metadata = await lookup.json() as Lookup; if (!lookup.ok || !metadata.joinable) throw new Error(metadata.message ?? "This table is not accepting players."); const response = await fetch(`/api/tables/${metadata.tableId}/join`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Origin: window.location.origin }, body: JSON.stringify({ name }) }); const result = await response.json() as JoinResult; if (!response.ok) throw new Error(result.message ?? "Unable to join table."); setSnapshot(result.snapshot); } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to join table."); } finally { setBusy(false); } };
  if (snapshot) { const player = snapshot.players.find((item) => item.playerId === snapshot.viewer.playerId); return <section className="waiting-card" aria-live="polite"><span className="eyebrow">Authenticated player</span><h2>Welcome, {player?.name ?? name}</h2><p>You claimed physical seat {player?.seat ?? "—"} at {snapshot.name}. State version {snapshot.version} is live.</p></section>; }
  return <form className="join-form" onSubmit={join}><label className="field-label" htmlFor="join-name">Your name</label><input id="join-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={24} required autoFocus /><p className="helper">You will claim the lowest available seat.</p>{error && <p className="inline-error" role="alert">{error}</p>}<button className="button button--primary button--full" disabled={busy}>{busy ? "Joining…" : `Join ${code}`}</button></form>;
}
