"use client";

import { QRCodeSVG } from "qrcode.react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { canApplyHostRestore, CreateSubmissionCoordinator, formatCreateError, getCreateFailureDiagnostics, submitCreateTable, validateCreateTable, type CreateTableInput, type Screen } from "./create-flow";
import { isCreateDiagnosticsEnabled, sanitizeDiagnosticText, type CreateDiagnosticEvent, type DiagnosticDetails } from "./create-diagnostics";
import { CreateDiagnosticsErrorBoundary, CreateDiagnosticsOverlay } from "./create-diagnostics-ui";
import { pollDelay, shouldDeduplicateWake, shouldWakePoll } from "./polling";
import { previewResultingStacks, previewSettlementAwards, settlementPotLabel } from "./settlement";
import { getCanonicalMinTarget, getTableJoinUrl, projectTableSeats } from "./table-state.mjs";

if (typeof window !== "undefined") window.dispatchEvent(new Event("gfc-client-module-evaluated"));

type PlayerState = "acting" | "folded" | "all-in" | "disconnected" | "sitting-out" | "pending";

type Player = {
  name: string;
  stack?: number;
  seat: number;
  host?: boolean;
  local?: boolean;
  dealer?: boolean;
  state?: PlayerState;
};

type CanonicalSnapshot = {
  tableId: string;
  code: string;
  name: string;
  status: string;
  version: number;
  seatCount: number;
  settings: { startingStack: number; smallBlind: number; bigBlind: number };
  viewer: { sessionId?: string; playerId: string | null; role: string; csrfToken?: string };
  players: Array<{ playerId: string; seat: number | null; name: string; role: string; status: string; stack?: number }>;
  legalActions?: string[];
  hand?: { dealerSeat: number; street: string; actionSeat: number | null; currentBet: number; lastFullRaiseIncrement: number; awaitingStreetConfirmation: "flop" | "turn" | "river" | null; players: Array<{ id: string; seat: number; stack: number; folded: boolean; allIn: boolean; handCommitment: number; streetCommitment: number }>; pots: Array<{ id: string; amount: number; eligiblePlayerIds: string[]; commitmentLevel: number }>; unmatchedReturns: Array<{ playerId: string; amount: number; commitmentLevel: number }>; pendingWinners: Record<string, string[]> } | null;
  recentEvents?: Array<{ type: string; payload: Record<string, unknown>; actorPlayerId: string | null; affectedPlayerId?: string | null }>;
  summary?: { endedAt: string; players: Array<{ playerId: string; name: string; stack: number; status: string }> } | null;
  management?: { topUpRequests?: Record<string, { amount: number; reason: string; requestedAt?: string }> };
};

function formatStack(value?: number) {
  return value === undefined ? "Open" : value.toLocaleString("en-CA");
}

function Frame({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`frame ${className}`}>{children}</section>;
}

function Brand() {
  return (
    <div className="brand" aria-label="Green Felt Club">
      <span className="brand-suits" aria-hidden="true">♠ ♦ ♣ ♥</span>
      <h1>Green Felt Club</h1>
      <p>Poker without the chips</p>
    </div>
  );
}

function SeatMap({
  players,
  mode,
  seatCount,
  compact = false,
  pot = 460,
  blindText = "Blinds 10 / 20",
}: {
  players: Player[];
  mode: "lobby" | "game";
  seatCount: number;
  compact?: boolean;
  pot?: number;
  blindText?: string;
}) {
  const seats = projectTableSeats(players, seatCount);

  return (
    <div className={`table-map table-map--${seatCount} ${compact ? "table-map--compact" : ""}`} aria-label={mode === "game" ? "Table seat map, you are at six o'clock" : "Lobby seat map"}>
      <div className="oval-rail" aria-hidden="true" />
      {seats.map(({ seat, position, player }) => {
        const isLocal = player?.local;
        const label = player
          ? `Physical seat ${seat}: ${player.name}${player.local ? ", you, anchored at six o'clock" : ""}${player.host ? ", host" : ""}${player.stack !== undefined ? `, stack ${player.stack}` : ""}`
          : `Physical seat ${seat}, open`;
        return (
          <button
            key={seat}
            type="button"
            className={`seat-plaque seat-position-${position} ${isLocal ? "is-local" : ""} ${player?.state ? `is-${player.state}` : ""} is-static`}
            disabled
            aria-label={label}
          >
            <span className="seat-number">{seat}</span>
            <strong>{player ? player.name : "Open"}</strong>
            {mode === "game" && <span className="seat-stack">{formatStack(player?.stack)}</span>}
            {player?.host && <span className="seat-tag">Host</span>}
            {player?.local && <span className="seat-tag">You</span>}
            {player?.dealer && <span className="dealer" aria-label="Dealer">D</span>}
            {player?.state && <span className="seat-state">{player.state.replace("-", " ")}</span>}
          </button>
        );
      })}
      {mode === "game" && (
        <div className="pot-display" aria-label={`Current pot ${pot}`}>
          <span>Pot</span>
          <strong>{pot.toLocaleString("en-CA")}</strong>
          <small>{blindText}</small>
        </div>
      )}
    </div>
  );
}

function Header({ title, back, backDisabled = false }: { title: string; back: () => void; backDisabled?: boolean }) {
  return (
    <header className="screen-header">
      <button className="icon-button" onClick={back} disabled={backDisabled} aria-label="Go back">←</button>
      <h2>{title}</h2>
      <span aria-hidden="true">♣</span>
    </header>
  );
}

function SettlementSheet({ hand, players, legal, onSave, onConfirm }: { hand: NonNullable<CanonicalSnapshot["hand"]>; players: CanonicalSnapshot["players"]; legal: Set<string>; onSave: (potId: string, winnerIds: string[]) => void; onConfirm: () => void }) {
  const [activePotId, setActivePotId] = useState(hand.pots[0]?.id ?? "");
  const [draftSelections, setDraftSelections] = useState<Record<string, string[]>>({});
  const activePot = hand.pots.find((pot) => pot.id === activePotId) ?? hand.pots[0];
  if (!activePot) return null;
  const selections = { ...hand.pendingWinners, ...draftSelections };
  const settlementPlayers = hand.players.map((player) => ({ id: player.id, seat: player.seat, stack: player.stack }));
  const awards = previewSettlementAwards({ pots: hand.pots, players: settlementPlayers, dealerSeat: hand.dealerSeat, winnerSelections: selections, unmatchedReturns: hand.unmatchedReturns });
  const resultingStacks = previewResultingStacks(settlementPlayers, awards);
  const selected = selections[activePot.id] ?? [];
  const allRecorded = hand.pots.every((pot) => Object.prototype.hasOwnProperty.call(hand.pendingWinners, pot.id));
  const toggleWinner = (playerId: string) => setDraftSelections((current) => { const potSelection = current[activePot.id] ?? hand.pendingWinners[activePot.id] ?? []; return { ...current, [activePot.id]: potSelection.includes(playerId) ? potSelection.filter((id) => id !== playerId) : [...potSelection, playerId] }; });
  const activePotIndex = hand.pots.findIndex((pot) => pot.id === activePot.id);
  const activePotLabel = settlementPotLabel(activePotIndex);
  return <section className="frame settlement-sheet" aria-labelledby="settlement-title">
    <h3 id="settlement-title" className="sr-only">Showdown settlement</h3>
    <div className="settlement-tabs" role="tablist" aria-label="Main and side pots">
      {hand.pots.map((pot, index) => <button key={pot.id} type="button" role="tab" aria-selected={pot.id === activePot.id} className={`settlement-tab ${pot.id === activePot.id ? "is-active" : ""} ${hand.pendingWinners[pot.id] ? "is-recorded" : ""}`} onClick={() => setActivePotId(pot.id)}><span>{settlementPotLabel(index)}</span><strong>{formatStack(pot.amount)}</strong></button>)}
      {hand.pots.length === 1 && <button type="button" role="tab" aria-selected="false" className="settlement-tab settlement-tab--empty" disabled><span>Side pot</span><strong>—</strong><small>None</small></button>}
    </div>
    <section className="settlement-pot" role="tabpanel" aria-label={`${activePot.id} winner selection`}>
      <div className="settlement-divider"><span>Select winner</span></div>
      <div className="winner-list">{activePot.eligiblePlayerIds.map((id) => { const player = players.find((item) => item.playerId === id); const currentStack = hand.players.find((item) => item.id === id)?.stack ?? player?.stack ?? 0; const isSelected = selected.includes(id); return <button key={id} type="button" className={`winner-row ${isSelected ? "is-selected" : ""}`} aria-pressed={isSelected} onClick={() => toggleWinner(id)}><span className="winner-row__mark" aria-hidden="true">{isSelected ? "●" : ""}</span><strong className="winner-row__name">{player?.name ?? id}</strong><span className="winner-row__balance"><small>Current stack</small><b>{formatStack(currentStack)}</b></span></button>; })}</div>
      {selected.length > 0 && <div className="settlement-result" aria-live="polite"><span>After settlement</span><div>{selected.map((id) => { const player = players.find((item) => item.playerId === id); return <strong key={id}><small>Resulting stack</small>{player?.name ?? id}<b>{formatStack(resultingStacks[id])}</b></strong>; })}</div></div>}
      {allRecorded
        ? <button className="settlement-record" disabled={!legal.has("confirm_settlement")} onClick={onConfirm}>Settle hand</button>
        : <button className="settlement-record" disabled={!selected.length || !legal.has("select_pot_winners")} onClick={() => onSave(activePot.id, selected)}>Confirm {activePotLabel}</button>}
      <div className="settlement-progress">Pot {activePotIndex + 1} of {hand.pots.length}</div>
    </section>
  </section>;
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("start");
  const [notice, setNotice] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [tableSeatCount, setTableSeatCount] = useState(6);
  const [tableCode, setTableCode] = useState("");
  const [tableName, setTableName] = useState("Friday Night");
  const [joinUrl, setJoinUrl] = useState("");
  const [recoveryCapability, setRecoveryCapability] = useState("");
  const [canonicalHostSnapshot, setCanonicalHostSnapshot] = useState<CanonicalSnapshot | null>(null);
  const [diagnosticsEnabled, setDiagnosticsEnabled] = useState(false);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [diagnosticEvents, setDiagnosticEvents] = useState<CreateDiagnosticEvent[]>([]);
  const [hostRestoreMetadata, setHostRestoreMetadata] = useState("unknown");
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const screenRef = useRef<Screen>("start");
  const diagnosticsStartedAt = useRef(0);
  const diagnosticId = useRef(0);
  const diagnosticsFlag = typeof window !== "undefined" && isCreateDiagnosticsEnabled();
  const recordCreateDiagnostic = (code: string, details: DiagnosticDetails = {}) => {
    if (!diagnosticsFlag) return;
    const now = Date.now();
    if (!diagnosticsStartedAt.current) diagnosticsStartedAt.current = now;
    const event: CreateDiagnosticEvent = { id: diagnosticId.current++, elapsedMs: now - diagnosticsStartedAt.current, code, details };
    setDiagnosticEvents((current) => [...current, event].slice(-80));
    setDiagnosticsOpen(true);
  };
  const navigate = (next: Screen) => { screenRef.current = next; setScreen(next); };

  useEffect(() => {
    window.dispatchEvent(new Event("gfc-hydration-committed"));
    window.dispatchEvent(new Event("gfc-app-ready"));
  }, []);

  useEffect(() => {
    if (isCreateDiagnosticsEnabled()) {
      const activation = window.setTimeout(() => {
        setDiagnosticsEnabled(true);
        recordCreateDiagnostic("CREATE-DIAGNOSTICS-ENABLED", { activation: "query-param", query: "gfc-debug" });
      }, 0);
      return () => window.clearTimeout(activation);
    }
  // This is a one-time activation check for the temporary query-gated overlay.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const diagnosticContext: DiagnosticDetails = {
    mode: "query-gated temporary capture",
    screen,
    path: typeof window === "undefined" ? "(server)" : window.location.pathname,
    host: typeof window === "undefined" ? "(server)" : window.location.host,
    viewport: typeof window === "undefined" ? "(server)" : `${window.innerWidth}x${window.innerHeight}`,
    devicePixelRatio: typeof window === "undefined" ? "(server)" : window.devicePixelRatio,
    online: typeof navigator === "undefined" ? "(unknown)" : navigator.onLine,
    visibility: typeof document === "undefined" ? "(unknown)" : document.visibilityState,
    secureContext: typeof window === "undefined" ? "(unknown)" : window.isSecureContext,
    cookiesEnabled: typeof navigator === "undefined" ? "(unknown)" : navigator.cookieEnabled,
    clipboardApi: typeof navigator === "undefined" ? "(unknown)" : Boolean(navigator.clipboard?.writeText),
    cryptoUuid: typeof crypto === "undefined" ? "(unknown)" : typeof crypto.randomUUID === "function",
    hostRestoreMetadata,
    userAgent: typeof navigator === "undefined" ? "(unknown)" : sanitizeDiagnosticText(navigator.userAgent, 140),
  };

  const renderWithDiagnostics = (content: React.ReactNode) => <>
    {diagnosticsEnabled ? <CreateDiagnosticsErrorBoundary onRenderError={(details) => recordCreateDiagnostic("CREATE-RENDER-ERROR", details)}>{content}</CreateDiagnosticsErrorBoundary> : content}
    <CreateDiagnosticsOverlay enabled={diagnosticsEnabled} open={diagnosticsOpen} events={diagnosticEvents} context={diagnosticContext} onOpen={() => setDiagnosticsOpen(true)} onClose={() => setDiagnosticsOpen(false)} onClear={() => setDiagnosticEvents([])} onCopyResult={(copied) => recordCreateDiagnostic(copied ? "CREATE-DIAGNOSTIC-COPY-SUCCESS" : "CREATE-DIAGNOSTIC-COPY-FAILED", { clipboardApi: Boolean(navigator.clipboard?.writeText), manualSelection: copied ? "not-needed" : "available" })} />
  </>;

  const showTransientNotice = (message: string) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = setTimeout(() => { setNotice(""); noticeTimer.current = null; }, 3000);
  };
  const dismissNotice = () => { if (noticeTimer.current) clearTimeout(noticeTimer.current); noticeTimer.current = null; setNotice(""); };

  useEffect(() => () => { if (noticeTimer.current) clearTimeout(noticeTimer.current); }, []);

  useEffect(() => {
    let stopped = false;
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem("gfc_host_lobby");
      if (diagnosticsFlag) window.setTimeout(() => setHostRestoreMetadata(saved ? "present" : "missing"), 0);
      recordCreateDiagnostic("CREATE-RESTORE-METADATA", { state: saved ? "present" : "missing", storageKey: "gfc_host_lobby" });
    } catch (reason) {
      if (diagnosticsFlag) window.setTimeout(() => setHostRestoreMetadata("read-error"), 0);
      recordCreateDiagnostic("CREATE-RESTORE-METADATA-ERROR", { errorName: reason instanceof Error ? reason.name : typeof reason, errorMessage: reason instanceof Error ? reason.message : String(reason ?? "") });
      return;
    }
    if (!saved) return;
    try {
      const metadata = JSON.parse(saved) as { tableId?: string; code?: string };
      if (!metadata.tableId || !metadata.code) throw new Error("invalid host metadata");
      recordCreateDiagnostic("CREATE-RESTORE-REQUEST", { path: "/api/tables/[tableId]/state", credentials: "include", originHeader: "present", metadata: "valid" });
      fetch(`/api/tables/${encodeURIComponent(metadata.tableId)}/state`, { credentials: "include", headers: { Origin: window.location.origin } }).then(async (response) => {
        let result: { snapshot?: CanonicalSnapshot; code?: string } = {};
        try {
          result = await response.json() as { snapshot?: CanonicalSnapshot; code?: string };
        } catch (reason) {
          recordCreateDiagnostic("CREATE-RESTORE-RESPONSE-INVALID", { httpStatus: response.status, contentType: response.headers.get("content-type")?.split(";", 1)[0] ?? "(none)", errorName: reason instanceof Error ? reason.name : typeof reason, errorMessage: reason instanceof Error ? reason.message : String(reason ?? "") });
          throw reason;
        }
        if (stopped || !canApplyHostRestore(screenRef.current)) {
          recordCreateDiagnostic("CREATE-RESTORE-IGNORED", { httpStatus: response.status, reason: stopped ? "component-stopped" : "screen-changed", screen: screenRef.current });
          return;
        }
        recordCreateDiagnostic("CREATE-RESTORE-RESPONSE", { httpStatus: response.status, contentType: response.headers.get("content-type")?.split(";", 1)[0] ?? "(none)", responseCode: result.code ?? (result.snapshot ? "snapshot-present" : "snapshot-missing") });
        if (response.ok && result.snapshot?.viewer.role === "host") {
          const restored = result.snapshot;
          const nextScreen = ["playing", "paused", "paused_invariant", "ended"].includes(restored.status) ? "gameplay" : "hostLobby";
          setCanonicalHostSnapshot(restored); setTableSeatCount(restored.seatCount); setTableCode(restored.code); setTableName(restored.name); setJoinUrl(getTableJoinUrl(window.location.origin, restored.code)); screenRef.current = nextScreen; setScreen(nextScreen);
          if (diagnosticsFlag) setHostRestoreMetadata("applied");
          recordCreateDiagnostic("CREATE-RESTORE-APPLIED", { target: nextScreen, role: "host", tableState: restored.status });
        } else if (response.status === 401 || response.status === 404 || result.snapshot?.status === "expired") {
          try { window.localStorage.removeItem("gfc_host_lobby"); } catch { /* the visible notice remains useful if storage is unavailable */ }
          if (diagnosticsFlag) setHostRestoreMetadata("cleared");
          recordCreateDiagnostic("CREATE-RESTORE-SESSION-UNAVAILABLE", { httpStatus: response.status, tableState: result.snapshot?.status ?? "unknown" });
          setNotice(result.snapshot?.status === "expired" ? "This table has expired." : "Your host session is no longer available.");
        }
      }).catch((reason) => {
        recordCreateDiagnostic("CREATE-RESTORE-ERROR", { errorName: reason instanceof Error ? reason.name : typeof reason, errorMessage: reason instanceof Error ? reason.message : String(reason ?? "") });
        if (!stopped && canApplyHostRestore(screenRef.current)) setNotice("Unable to restore your host lobby right now.");
      });
    } catch (reason) {
      if (diagnosticsFlag) window.setTimeout(() => setHostRestoreMetadata("invalid"), 0);
      recordCreateDiagnostic("CREATE-RESTORE-METADATA-INVALID", { errorName: reason instanceof Error ? reason.name : typeof reason, errorMessage: reason instanceof Error ? reason.message : String(reason ?? "") });
      try { window.localStorage.removeItem("gfc_host_lobby"); } catch { /* leave the diagnostic visible */ }
    }
    return () => { stopped = true; };
  // This effect intentionally observes only the initial host restore attempt; diagnostics do not alter its request cadence.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!canonicalHostSnapshot) return;
    let stopped = false; let inFlight = false; let etag = ""; let timer: ReturnType<typeof setTimeout>; let failures = 0; let lastWakeAt = 0; let generation = 0;
    const poll = async () => {
      if (stopped || inFlight) return;
      inFlight = true; const requestGeneration = ++generation;
      try {
        const response = await fetch(`/api/tables/${canonicalHostSnapshot.tableId}/state`, { credentials: "include", headers: { Origin: window.location.origin, ...(etag ? { "If-None-Match": etag } : {}) } }); etag = response.headers.get("etag") ?? etag;
        if (response.status === 200) { const result = await response.json() as { snapshot?: CanonicalSnapshot }; if (!stopped && requestGeneration === generation && result.snapshot?.viewer.role === "host") setCanonicalHostSnapshot(result.snapshot); }
        failures = response.ok || response.status === 304 ? 0 : failures + 1;
      } catch { failures += 1; /* retry without changing the last canonical balance */ }
      finally { inFlight = false; if (!stopped) { const hidden = document.visibilityState === "hidden"; const delay = pollDelay({ phase: canonicalHostSnapshot.status === "playing" ? "gameplay" : "lobby", hidden, failures }); timer = setTimeout(() => void poll(), delay); } }
    };
    const wake = (event: "visibilitychange" | "focus" | "pageshow" | "online") => { if (!shouldWakePoll(event, document.visibilityState as "visible" | "hidden") || !shouldDeduplicateWake(lastWakeAt, Date.now())) return; lastWakeAt = Date.now(); clearTimeout(timer); void poll(); };
    const onVisibility = () => wake("visibilitychange"); const onFocus = () => wake("focus"); const onPageshow = () => wake("pageshow"); const onOnline = () => wake("online");
    document.addEventListener("visibilitychange", onVisibility); window.addEventListener("focus", onFocus); window.addEventListener("pageshow", onPageshow); window.addEventListener("online", onOnline); void poll();
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener("visibilitychange", onVisibility); window.removeEventListener("focus", onFocus); window.removeEventListener("pageshow", onPageshow); window.removeEventListener("online", onOnline); };
  // The loop restarts only when table identity or lifecycle cadence changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canonicalHostSnapshot?.tableId, canonicalHostSnapshot?.status]);

  const hostLobbyPlayers = useMemo(() => canonicalHostSnapshot
    ? canonicalHostSnapshot.players.filter((player) => player.status === "active" && player.seat !== null).map((player) => ({ name: player.name, seat: player.seat as number, host: player.role === "host", local: player.playerId === canonicalHostSnapshot.viewer.playerId, stack: player.stack }))
    : [], [canonicalHostSnapshot]);
  const hostJoinedCount = canonicalHostSnapshot?.players.filter((player) => player.status === "active").length ?? 0;

  const joinTable = (event: FormEvent) => {
    event.preventDefault();
    const normalized = joinCode.trim().toUpperCase();
    if (normalized.length < 4) return;
    window.location.assign(`/join/${encodeURIComponent(normalized)}`);
  };

  const sendCanonicalCommand = async (type: string, args: Record<string, unknown> = {}) => {
    if (!canonicalHostSnapshot) throw new Error("Canonical table state is unavailable.");
    const response = await fetch(`/api/tables/${canonicalHostSnapshot.tableId}/commands`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Origin: window.location.origin, "X-GFC-CSRF": canonicalHostSnapshot.viewer.csrfToken ?? "" }, body: JSON.stringify({ expectedVersion: canonicalHostSnapshot.version, idempotencyKey: crypto.randomUUID(), command: { type, ...args } }) });
    const result = await response.json() as { snapshot?: CanonicalSnapshot; message?: string; recoveryCapability?: string };
    if (!response.ok) throw new Error(result.message ?? "That action is no longer current.");
    if (result.snapshot) setCanonicalHostSnapshot(result.snapshot);
    if (result.recoveryCapability) { setRecoveryCapability(result.recoveryCapability); setNotice(`New recovery key (shown once): ${result.recoveryCapability}`); }
    return result.snapshot;
  };

  if (screen === "start") {
    return renderWithDiagnostics(
      <main className="app-shell start-screen">
        <div className="safe-wrap">
          <Brand />
          <div className="start-table-mark" aria-hidden="true"><span>GFC</span></div>
          <div className="start-actions">
            <button className="button button--primary" onClick={() => {
              recordCreateDiagnostic("CREATE-START-PRESS", { fromScreen: screenRef.current, target: "create" });
              try {
                recordCreateDiagnostic("CREATE-NAVIGATION-BEGIN", { target: "create" });
                navigate("create");
                recordCreateDiagnostic("CREATE-NAVIGATION-SCHEDULED", { target: "create" });
              } catch (reason) {
                recordCreateDiagnostic("CREATE-NAVIGATION-ERROR", { errorName: reason instanceof Error ? reason.name : typeof reason, errorMessage: reason instanceof Error ? reason.message : String(reason ?? "") });
                setNotice("Unable to open the Create Table screen.");
              }
            }}>Create table</button>
            <form onSubmit={joinTable} className="join-form">
              <label htmlFor="table-code">Join a table</label>
              <div className="join-row">
                <input
                  id="table-code"
                  value={joinCode}
                  onChange={(event) => setJoinCode(event.target.value.replace(/[^a-z0-9]/gi, "").toUpperCase())}
                  placeholder="Table code"
                  maxLength={4}
                  autoCapitalize="characters"
                />
                <button className="button button--burgundy" disabled={joinCode.length !== 4}>Join</button>
              </div>
              <p className="helper">Use the four-character code shared by your host.</p>
            </form>
          </div>
          <button className="text-button" onClick={() => setNotice("Physical cards stay on the table. Green Felt Club tracks valueless game counters only.")}>How it works</button>
          <HostRecovery onRecovered={({ snapshot, recoveryCapability: rotated }) => {
            if (!canApplyHostRestore(screenRef.current)) return;
            window.localStorage.setItem("gfc_host_lobby", JSON.stringify({ tableId: snapshot.tableId, code: snapshot.code }));
            setCanonicalHostSnapshot(snapshot); setTableSeatCount(snapshot.seatCount); setTableCode(snapshot.code); setTableName(snapshot.name); setJoinUrl(getTableJoinUrl(window.location.origin, snapshot.code)); setRecoveryCapability(rotated); navigate(["playing", "paused", "paused_invariant", "ended"].includes(snapshot.status) ? "gameplay" : "hostLobby");
          }} />
          {notice && <NoticeToast notice={notice} dismiss={dismissNotice} />}
        </div>
      </main>
    );
  }

  if (screen === "create") {
    return renderWithDiagnostics(<CreateTable onBack={() => navigate("start")} onDiagnostic={recordCreateDiagnostic} onCreate={(created) => {
      recordCreateDiagnostic("CREATE-NAVIGATION-BEGIN", { target: "hostLobby", snapshotPresent: Boolean(created.snapshot), joinUrlPresent: Boolean(created.joinUrl), recoveryPresent: Boolean(created.recoveryCapability) });
      try {
        window.localStorage.setItem("gfc_host_lobby", JSON.stringify({ tableId: created.tableId, code: created.code }));
        if (diagnosticsFlag) setHostRestoreMetadata("saved-after-create");
        recordCreateDiagnostic("CREATE-SESSION-METADATA-SAVED", { storageKey: "gfc_host_lobby", valueShape: "table-id-and-code-present" });
        setCanonicalHostSnapshot(created.snapshot); setTableSeatCount(created.seatCount); setTableCode(created.code); setTableName(created.tableName); setJoinUrl(created.joinUrl); setRecoveryCapability(created.recoveryCapability); navigate("hostLobby");
        recordCreateDiagnostic("CREATE-NAVIGATION-SUCCESS", { target: "hostLobby", tableState: created.snapshot.status });
      } catch (reason) {
        recordCreateDiagnostic("CREATE-NAVIGATION-ERROR", { errorName: reason instanceof Error ? reason.name : typeof reason, errorMessage: reason instanceof Error ? reason.message : String(reason ?? "") });
        throw reason;
      }
    }} />);
  }

  if (screen === "hostLobby") {
    return renderWithDiagnostics(
      <main className="app-shell lobby-screen">
        <Header title={tableName} back={() => navigate("start")} />
        <div className="screen-content">
          <Frame className="share-card">
            <div><span className="eyebrow">Table code</span><strong className="table-code">{tableCode}</strong><small>Join link expires with this table</small></div>
            {joinUrl && <QRCodeSVG value={joinUrl} size={82} bgColor="#f7ead0" fgColor="#063326" level="M" includeMargin aria-label={`QR code for ${tableName} table`} />}
            <button className="button button--small" disabled={!joinUrl} onClick={() => { void navigator.clipboard.writeText(joinUrl).then(() => showTransientNotice("Join link copied.")).catch(() => setNotice("Unable to copy the join link. Try again from a secure browser tab.")); }}>Copy join link</button>
          </Frame>
          {recoveryCapability && <Frame className="waiting-card"><span className="eyebrow">Private host recovery key · shown once</span><p className="recovery-key">{recoveryCapability}</p><button className="button button--small" onClick={() => { void navigator.clipboard.writeText(recoveryCapability).then(() => showTransientNotice("Recovery key copied. Store it privately.")).catch(() => setNotice("Unable to copy the recovery key.")); }}>Copy recovery key</button></Frame>}
          <SeatMap players={hostLobbyPlayers} mode="lobby" seatCount={tableSeatCount} compact />
          <p className="map-caption"><strong>{hostJoinedCount} of {tableSeatCount} joined</strong> · Host anchored at six o&apos;clock</p>
          <button className="button button--secondary button--full" onClick={() => { const type = canonicalHostSnapshot?.status === "lobby_locked" ? "unlock_lobby" : "lock_lobby"; void sendCanonicalCommand(type).then(() => setNotice(type === "lock_lobby" ? "Lobby locked." : "Lobby unlocked.")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Unable to change lobby state.")); }}>{canonicalHostSnapshot?.status === "lobby_locked" ? "Unlock table" : "Lock table"}</button>
          <button className="button button--primary button--full" onClick={() => { void sendCanonicalCommand("start_game").then(() => navigate("gameplay")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Unable to start game.")); }}>Start game</button>
          {notice && <NoticeToast notice={notice} dismiss={dismissNotice} />}
        </div>
      </main>
    );
  }

  if (canonicalHostSnapshot) return renderWithDiagnostics(<CanonicalGameplay key={canonicalHostSnapshot.version} snapshot={canonicalHostSnapshot} onCommand={sendCanonicalCommand} onBack={() => navigate("hostLobby")} notice={notice} setNotice={setNotice} />);
  return renderWithDiagnostics(<main className="app-shell start-screen"><div className="safe-wrap"><Brand /><Frame className="waiting-card"><h3>Table unavailable</h3><p>The table session could not be restored.</p><button className="button button--primary button--full" onClick={() => navigate("start")}>Return to start</button></Frame></div></main>);
}

function CanonicalGameplay({ snapshot, onCommand, onBack, notice, setNotice }: { snapshot: CanonicalSnapshot; onCommand: (type: string, args?: Record<string, unknown>) => Promise<CanonicalSnapshot | undefined>; onBack: () => void; notice: string; setNotice: (notice: string) => void }) {
  const [amount, setAmount] = useState(""); const [adminOpen, setAdminOpen] = useState(false);
  const manageable = snapshot.players.filter((player) => ["active", "sitting_out"].includes(player.status));
  const [managedPlayerId, setManagedPlayerId] = useState(manageable.find((player) => player.role !== "host")?.playerId ?? manageable[0]?.playerId ?? "");
  const managedPlayer = manageable.find((player) => player.playerId === managedPlayerId);
  const [correctedStack, setCorrectedStack] = useState(String(managedPlayer?.stack ?? 0)); const [correctionReason, setCorrectionReason] = useState("");
  const [smallBlind, setSmallBlind] = useState(String(snapshot.settings.smallBlind)); const [bigBlind, setBigBlind] = useState(String(snapshot.settings.bigBlind));
  const [dealerSeat, setDealerSeat] = useState(String(snapshot.hand?.dealerSeat ?? manageable.find((player) => player.status === "active")?.seat ?? ""));
  const managedTopUp = managedPlayerId ? snapshot.management?.topUpRequests?.[managedPlayerId] : undefined;
  const hand = snapshot.hand; const viewer = hand?.players.find((player) => player.id === snapshot.viewer.playerId); const actingPlayer = hand?.players.find((player) => player.seat === hand.actionSeat); const legalActions = snapshot.legalActions ?? []; const legal = new Set(legalActions); const potTotal = hand ? hand.street === "showdown" ? hand.pots.reduce((total, pot) => total + pot.amount, 0) : hand.players.reduce((total, player) => total + player.handCommitment, 0) : 0; const owed = viewer && hand ? Math.max(0, hand.currentBet - viewer.streetCommitment) : 0; const actingOwed = actingPlayer && hand ? Math.max(0, hand.currentBet - actingPlayer.streetCommitment) : 0; const maxTarget = viewer ? viewer.streetCommitment + viewer.stack : 0; const minTarget = getCanonicalMinTarget(hand, legalActions, snapshot.settings.bigBlind);
  const run = (type: string, args: Record<string, unknown> = {}) => void onCommand(type, args).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "That action is no longer current."));
  const confirmRun = (type: string, label: string, args: Record<string, unknown> = {}) => { if (window.confirm(label)) run(type, { ...args, confirmed: true }); };
  const isShowdown = hand?.street === "showdown";
  const playerView = snapshot.players.filter((player) => player.status === "active" && player.seat !== null).map((player) => ({ name: player.name, seat: player.seat as number, local: player.playerId === snapshot.viewer.playerId, host: player.role === "host", stack: player.stack, dealer: hand?.dealerSeat === player.seat, state: hand?.players.find((item) => item.id === player.playerId)?.folded ? "folded" as const : hand?.actionSeat === player.seat ? "acting" as const : undefined }));
  return <main className={`app-shell gameplay-screen ${isShowdown ? "gameplay-screen--showdown" : ""}`}>
    <Header title={snapshot.name} back={onBack} />
    <div className="game-meta"><span className="dealer-mini">D</span><span>{hand ? hand.street : snapshot.status.replaceAll("_", " ")}</span><span aria-label="Connected to table">●</span></div>
    <SeatMap players={playerView} mode="game" seatCount={snapshot.seatCount} pot={potTotal} blindText={`Blinds ${snapshot.settings.smallBlind} / ${snapshot.settings.bigBlind}`} />
    {!isShowdown && <section className="status-zone is-active" aria-live="polite" aria-atomic="true"><span>{snapshot.status === "paused_invariant" ? "Paused for review" : snapshot.status === "paused" ? "Table paused by host" : snapshot.status === "ended" ? "Game ended" : hand?.awaitingStreetConfirmation ? `Confirm physical ${hand.awaitingStreetConfirmation}` : hand?.actionSeat === viewer?.seat ? "Your turn" : hand?.street ?? snapshot.status}</span><p>{hand ? `Current bet ${hand.currentBet}.` : "Waiting for the host to start a hand."}</p></section>}
    {!isShowdown && <div className="action-dock" aria-label="Gameplay actions">
      {(["fold", "check", "call", "all_in"] as const).map((type) => <button key={type} className={`button ${type === "fold" ? "button--burgundy" : type === "check" ? "button--primary" : "button--gold"}`} disabled={!legal.has(type)} onClick={() => run(type)}>{type === "all_in" ? "All in" : type === "call" ? `Call ${owed}` : type}</button>)}
    </div>}
    {!isShowdown && <div className="two-up"><label className="field-label" htmlFor="canonical-amount">Amount <input id="canonical-amount" type="number" min={minTarget} max={maxTarget} value={amount} onChange={(event) => setAmount(event.target.value)} disabled={!legal.has("bet_to") && !legal.has("raise_to")} /></label><button className="button button--primary" disabled={(!legal.has("bet_to") && !legal.has("raise_to")) || !Number.isSafeInteger(Number(amount)) || Number(amount) < minTarget || Number(amount) > maxTarget} onClick={() => run(legal.has("raise_to") ? "raise_to" : "bet_to", { amount: Number(amount) })}>{legal.has("raise_to") ? "Raise to" : "Bet to"}</button></div>}
    {!isShowdown && <div className="two-up">{legal.has("start_hand") && <button className="button button--primary" onClick={() => run("start_hand")}>Start hand</button>}{legal.has("confirm_flop") && <button className="button button--primary" onClick={() => run("confirm_flop")}>Confirm flop</button>}{legal.has("confirm_turn") && <button className="button button--primary" onClick={() => run("confirm_turn")}>Confirm turn</button>}{legal.has("confirm_river") && <button className="button button--primary" onClick={() => run("confirm_river")}>Confirm river</button>}{legal.has("host_resolve_actor") && <button className="button button--burgundy" onClick={() => run("host_resolve_actor", { resolution: actingOwed ? "fold" : "check" })}>{actingOwed ? "Resolve fold" : "Resolve check"}</button>}</div>}
    {isShowdown && hand && <SettlementSheet hand={hand} players={snapshot.players} legal={legal} onSave={(potId, winnerIds) => run("select_pot_winners", { potId, winnerIds })} onConfirm={() => run("confirm_settlement")} />}
    {snapshot.summary && <Frame className="waiting-card"><span className="eyebrow">Final counter summary</span><h3>Game complete</h3><ul>{snapshot.summary.players.map((player) => <li key={player.playerId}>{player.name}: {player.stack.toLocaleString("en-CA")}</li>)}</ul></Frame>}
    {snapshot.viewer.role === "host" && snapshot.status !== "ended" && <button id="canonical-host-controls-trigger" className="host-control-trigger canonical-host-control-trigger" onClick={() => setAdminOpen(true)} aria-label="Open host controls" aria-controls="canonical-host-controls-dialog" aria-haspopup="dialog">☷</button>}
    {adminOpen && <Modal close={() => setAdminOpen(false)} id="canonical-host-controls-dialog" labelId="canonical-host-controls-title"><Frame className="host-controls"><div className="panel-header"><div><span className="role-badge">Host</span><h2 id="canonical-host-controls-title">Table controls</h2></div><button className="icon-button" onClick={() => setAdminOpen(false)} aria-label="Close host controls">×</button></div>
      <div className="two-up">{legal.has("pause_game") && <button className="button button--secondary" onClick={() => run("pause_game")}>Pause table</button>}{legal.has("resume_game") && <button className="button button--secondary" onClick={() => run("resume_game")}>Resume table</button>}{legal.has("undo_latest") && <button className="button button--burgundy" onClick={() => confirmRun("undo_latest", "Undo the latest safe action?")}>Undo latest</button>}{legal.has("cancel_hand") && <button className="button button--burgundy" onClick={() => confirmRun("cancel_hand", "Cancel this hand and restore its reviewed starting state?")}>Cancel hand</button>}</div>
      <label className="field-label" htmlFor="managed-player">Player<select id="managed-player" value={managedPlayerId} onChange={(event) => { setManagedPlayerId(event.target.value); const player = manageable.find((item) => item.playerId === event.target.value); setCorrectedStack(String(player?.stack ?? 0)); }}>{manageable.map((player) => <option key={player.playerId} value={player.playerId}>{player.name} · {player.status.replace("_", " ")}</option>)}</select></label>
      <div className="two-up">{legal.has("sit_out_player") && <button className="button button--secondary" disabled={managedPlayer?.status !== "active"} onClick={() => run("sit_out_player", { playerId: managedPlayerId })}>Sit out</button>}{legal.has("return_player") && <button className="button button--secondary" disabled={managedPlayer?.status !== "sitting_out"} onClick={() => run("return_player", { playerId: managedPlayerId })}>Return</button>}{legal.has("remove_player") && <button className="button button--burgundy" disabled={managedPlayer?.role === "host"} onClick={() => confirmRun("remove_player", `Remove ${managedPlayer?.name ?? "this player"}?`, { playerId: managedPlayerId })}>Remove</button>}{legal.has("transfer_host") && <button className="button button--burgundy" disabled={!managedPlayerId || managedPlayer?.role === "host"} onClick={() => confirmRun("transfer_host", `Transfer host authority to ${managedPlayer?.name ?? "this player"}? Your recovery key will be invalidated.`, { playerId: managedPlayerId })}>Transfer host</button>}</div>
      {legal.has("correct_stack") && <><div className="split-fields"><label><span>Correct stack</span><input type="number" min="0" value={correctedStack} onChange={(event) => setCorrectedStack(event.target.value)} /></label><label><span>Reason</span><input maxLength={120} value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} /></label></div><button className="button button--secondary button--full" disabled={!managedPlayer || !Number.isSafeInteger(Number(correctedStack)) || Number(correctedStack) < 0 || !correctionReason.trim()} onClick={() => confirmRun("correct_stack", `Preview: change ${managedPlayer?.name}'s stack from ${managedPlayer?.stack} to ${correctedStack}. Reason: ${correctionReason}`, { playerId: managedPlayerId, stack: Number(correctedStack), reason: correctionReason })}>Review and correct stack</button></>}
      {managedTopUp && <Frame className="waiting-card"><span className="eyebrow">Top-up request</span><p>{managedPlayer?.name} requests +{managedTopUp.amount}: {managedTopUp.reason}</p><div className="two-up"><button className="button button--primary" onClick={() => confirmRun("approve_top_up", `Approve +${managedTopUp.amount} for ${managedPlayer?.name}?`, { playerId: managedPlayerId })}>Approve</button><button className="button button--burgundy" onClick={() => run("reject_top_up", { playerId: managedPlayerId })}>Reject</button></div></Frame>}
      {legal.has("set_blinds") && <><div className="split-fields"><label><span>Small blind</span><input type="number" min="1" value={smallBlind} onChange={(event) => setSmallBlind(event.target.value)} /></label><label><span>Big blind</span><input type="number" min="1" value={bigBlind} onChange={(event) => setBigBlind(event.target.value)} /></label></div><button className="button button--secondary button--full" onClick={() => run("set_blinds", { smallBlind: Number(smallBlind), bigBlind: Number(bigBlind) })}>Change blinds</button></>}
      {legal.has("set_dealer") && <div className="two-up"><label className="field-label">Dealer seat<input type="number" min="1" max={snapshot.seatCount} value={dealerSeat} onChange={(event) => setDealerSeat(event.target.value)} /></label><button className="button button--secondary" onClick={() => run("set_dealer", { seat: Number(dealerSeat) })}>Move dealer</button></div>}
      <div className="danger-group">{legal.has("rotate_host_recovery") && <button onClick={() => confirmRun("rotate_host_recovery", "Rotate the private recovery key? The previous key will stop working.")}>Rotate recovery key</button>}{legal.has("end_game") && <button onClick={() => confirmRun("end_game", "End this game and lock the final counter summary?")}>End game</button>}</div>
    </Frame></Modal>}
    {notice && <NoticeToast notice={notice} dismiss={() => setNotice("")} />}
  </main>;
}

function NoticeToast({ notice, dismiss }: { notice: string; dismiss: () => void }) {
  return <div className="toast" role="status"><span>{notice}</span><button type="button" onClick={dismiss} aria-label="Dismiss notification">×</button></div>;
}

function CreateTable({ onBack, onCreate, onDiagnostic }: { onBack: () => void; onCreate: (created: { tableId: string; seatCount: number; code: string; tableName: string; joinUrl: string; recoveryCapability: string; snapshot: CanonicalSnapshot }) => void; onDiagnostic: (code: string, details?: DiagnosticDetails) => void }) {
  const [seats, setSeats] = useState(8);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const coordinatorRef = useRef<CreateSubmissionCoordinator | null>(null);
  const activeRef = useRef(true);
  const errorRef = useRef<HTMLParagraphElement>(null);
  if (coordinatorRef.current === null) coordinatorRef.current = new CreateSubmissionCoordinator();
  useEffect(() => {
    activeRef.current = true;
    return () => { activeRef.current = false; };
  }, []);
  useEffect(() => {
    if (error) {
      errorRef.current?.focus();
      errorRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [error]);
  useEffect(() => {
    onDiagnostic("CREATE-FORM-READY", { screen: "create", form: "create-table", submitButton: "present" });
  // The parent owns the stable diagnostic log; this records only the initial form mount.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeRef.current || coordinatorRef.current?.isBusy) {
      onDiagnostic("CREATE-SUBMIT-IGNORED", { active: activeRef.current, busy: coordinatorRef.current?.isBusy ?? false });
      return;
    }
    let coordinator: CreateSubmissionCoordinator | null = null;
    let failureStage = "client";
    try {
      const data = new FormData(event.currentTarget);
      const name = String(data.get("tableName") ?? "").trim();
      const host = String(data.get("hostName") ?? "").trim();
      const stack = Number(data.get("stack"));
      const small = Number(data.get("smallBlind"));
      const big = Number(data.get("bigBlind"));
      const hostMode = data.get("hostMode") === "observer" ? "observer" : "seated";
      const input: CreateTableInput = { tableName: name, hostName: host, seatCount: seats, startingStack: stack, smallBlind: small, bigBlind: big, hostMode };
      const inputDetails: DiagnosticDetails = { tableNameLength: name.length, hostNameLength: host.length, seatCount: seats, startingStack: stack, smallBlind: small, bigBlind: big, hostMode, online: navigator.onLine, visibility: document.visibilityState };
      onDiagnostic("CREATE-FORM-SUBMIT", inputDetails);
      const validationError = validateCreateTable(input);
      if (validationError) {
        onDiagnostic("CREATE-VALIDATION-FAIL", { ...inputDetails, validationMessage: validationError });
        setError(validationError);
        return;
      }
      onDiagnostic("CREATE-VALIDATION-PASS", { ...inputDetails, validation: "client-pass" });
      failureStage = "coordinator";
      coordinator = coordinatorRef.current;
      if (!coordinator) {
        onDiagnostic("CREATE-COORDINATOR-MISSING", { errorName: "CoordinatorUnavailable", errorMessage: "Create submission coordinator was not available." });
        setError("Unable to create table. Please reload and try again.");
        return;
      }
      const idempotencyKey = coordinator.begin(input);
      if (!idempotencyKey) {
        onDiagnostic("CREATE-SUBMIT-DUPLICATE-IGNORED", { reason: "coordinator-busy" });
        return;
      }
      setError("");
      setSubmitting(true);
      failureStage = "request";
      onDiagnostic("CREATE-REQUEST-START", { method: "POST", path: "/api/tables", credentials: "same-origin", contentType: "application/json", originHeader: "present", idempotencyKey: "present" });
      const result = await submitCreateTable<CanonicalSnapshot>(input, idempotencyKey);
      onDiagnostic("CREATE-RESPONSE-SUCCESS", { httpStatus: result.responseDiagnostics.httpStatus, statusText: result.responseDiagnostics.statusText, contentType: result.responseDiagnostics.contentType, responseCode: result.responseDiagnostics.responseCode, responseSnippet: result.responseDiagnostics.responseSnippet, payloadKeys: result.responseDiagnostics.payloadKeys?.join(","), replayed: result.replayed, viewerRole: result.snapshot.viewer.role, snapshot: "present", joinUrl: "present", recovery: "present" });
      if (!activeRef.current) {
        onDiagnostic("CREATE-RESULT-IGNORED", { reason: "component-stopped" });
        return;
      }
      coordinator.complete();
      setSubmitting(false);
      failureStage = "navigation";
      onDiagnostic("CREATE-NAVIGATION-CALL", { target: "hostLobby", snapshot: "present", sensitiveValues: "not-recorded" });
      try {
        onCreate({ tableId: result.snapshot.tableId, seatCount: seats, code: result.snapshot.code, tableName: result.snapshot.name, joinUrl: result.joinUrl, recoveryCapability: result.recoveryCapability, snapshot: result.snapshot });
      } catch (reason) {
        onDiagnostic("CREATE-NAVIGATION-THREW", { errorName: reason instanceof Error ? reason.name : typeof reason, errorMessage: reason instanceof Error ? reason.message : String(reason ?? "") });
        throw reason;
      }
    } catch (reason: unknown) {
      if (!activeRef.current) {
        onDiagnostic("CREATE-FAILURE-IGNORED", { reason: "component-stopped" });
        return;
      }
      coordinator?.finish();
      setSubmitting(false);
      const failure = getCreateFailureDiagnostics(reason);
      onDiagnostic("CREATE-FAILURE", { stage: failureStage, kind: failure.kind, errorName: failure.errorName, errorMessage: failure.errorMessage, causeName: failure.causeName, httpStatus: failure.httpStatus, statusText: failure.statusText, contentType: failure.contentType, responseCode: failure.responseCode, responseSnippet: failure.responseSnippet, payloadKeys: failure.payloadKeys?.join(",") });
      setError(formatCreateError(reason));
    }
  };
  return (
    <main className="app-shell form-screen">
      <Header title="Create table" back={() => { if (!submitting) onBack(); }} backDisabled={submitting} />
      <form className="screen-content create-form" onSubmit={(event) => { void submit(event); }} aria-busy={submitting}>
        <label className="field-label" htmlFor="table-name">Table name</label><input id="table-name" name="tableName" defaultValue="Friday Night" maxLength={48} className="large-input" />
        <label className="field-label" htmlFor="stack">Starting stack</label><input id="stack" name="stack" type="number" min="400" defaultValue="1000" className="large-input number-input" />
        <div className="split-fields"><label><span>Small blind</span><input name="smallBlind" type="number" min="1" defaultValue="10" /></label><label><span>Big blind</span><input name="bigBlind" type="number" min="1" defaultValue="20" /></label></div>
        <fieldset><legend>Seats (2–8)</legend><div className="seat-picker seat-picker--range">{[2, 3, 4, 5, 6, 7, 8].map((count) => <button type="button" key={count} className={seats === count ? "is-picked" : ""} onClick={() => setSeats(count)} aria-pressed={seats === count}>{count}</button>)}</div></fieldset>
        <label className="field-label" htmlFor="host-name">Host name</label><input id="host-name" name="hostName" defaultValue="Alex" maxLength={24} className="large-input" />
        <fieldset><legend>Host mode</legend><label><input type="radio" name="hostMode" value="seated" defaultChecked /> Seated host</label><label><input type="radio" name="hostMode" value="observer" /> Observer host</label></fieldset>
        <p className="helper">Settings can change before the first hand. Counters are valueless.</p>
        {error && <p ref={errorRef} className="inline-error" role="alert" tabIndex={-1}>{error}</p>}
        {submitting && <p className="helper" role="status" aria-live="polite">Creating lobby… Keep this page open while the request finishes.</p>}
        <button className="button button--primary button--full" type="submit" disabled={submitting}>{submitting ? "Creating lobby…" : "Create lobby"}</button>
      </form>
    </main>
  );
}

function HostRecovery({ onRecovered }: { onRecovered: (result: { snapshot: CanonicalSnapshot; recoveryCapability: string }) => void }) {
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const recover = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const data = new FormData(event.currentTarget); const code = String(data.get("recoveryCode") ?? "").trim().toUpperCase(); const capability = String(data.get("recoveryCapability") ?? "").trim();
      const lookup = await fetch(`/api/tables/lookup?code=${encodeURIComponent(code)}`, { credentials: "include" }); const metadata = await lookup.json() as { tableId?: string; message?: string }; if (!lookup.ok || !metadata.tableId) throw new Error(metadata.message ?? "Table not found.");
      const response = await fetch(`/api/tables/${metadata.tableId}/host/recover`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", Origin: window.location.origin }, body: JSON.stringify({ recoveryCapability: capability }) }); const result = await response.json() as { snapshot?: CanonicalSnapshot; recoveryCapability?: string; message?: string }; if (!response.ok || !result.snapshot || !result.recoveryCapability) throw new Error(result.message ?? "Host recovery failed."); onRecovered({ snapshot: result.snapshot, recoveryCapability: result.recoveryCapability });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Host recovery failed."); } finally { setBusy(false); }
  };
  return <details className="recovery-form"><summary>Recover host session</summary><form onSubmit={recover}><label className="field-label">Table code<input name="recoveryCode" required minLength={4} maxLength={4} autoCapitalize="characters" /></label><label className="field-label">Private recovery key<input name="recoveryCapability" type="password" required autoComplete="off" /></label>{error && <p className="inline-error" role="alert">{error}</p>}<button className="button button--secondary button--full" disabled={busy}>{busy ? "Recovering…" : "Recover host"}</button></form></details>;
}

function Modal({ children, close, id, labelId }: { children: React.ReactNode; close: () => void; id: string; labelId: string }) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    const focusableSelector = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
    const focusFirstControl = () => dialog?.querySelector<HTMLElement>(focusableSelector)?.focus();
    const frame = requestAnimationFrame(focusFirstControl);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector));
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [close]);

  return <div className="overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}><div id={id} ref={dialogRef} className="dialog-surface" role="dialog" aria-modal="true" aria-labelledby={labelId}>{children}</div></div>;
}
