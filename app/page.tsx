"use client";

import { QRCodeSVG } from "qrcode.react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { pollDelay, shouldDeduplicateWake, shouldWakePoll } from "./polling";
import { previewResultingStacks, previewSettlementAwards, reconcileWinnerSelections } from "./settlement";
import { connectionStates, gameplayStates, getCanonicalMinTarget, getGameplayStateDetails, getLobbyStateDetails, getTableJoinUrl, lobbyStates, projectTableSeats } from "./table-state.mjs";

type Screen = "start" | "create" | "hostLobby" | "playerLobby" | "gameplay";
type Role = "host" | "player";
type HandState = "turn" | "waiting" | "folded" | "allIn" | "sittingOut" | "pending" | "stale" | "paused" | "ended";
type Connection = "connected" | "reconnecting" | "offline";
type LobbyState = "open" | "locked" | "starting" | "reconnecting" | "removed" | "closed";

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

const initialHistory = [
  "Alex raised to 120",
  "Maya called 40",
  "Ben called 40",
  "Jo posted big blind 20",
  "Alex posted small blind 10",
  "Hand 018 started",
];

function mockLobbyPlayers(seatCount: number, selectedSeat: number): Player[] {
  const names = ["Alex", "Ben", "Jo"];
  const occupiedSeats = Array.from({ length: seatCount }, (_, index) => index + 1)
    .filter((seat) => seat !== selectedSeat)
    .slice(0, Math.min(names.length, seatCount - 1));

  return [
    ...occupiedSeats.map((seat, index) => ({ name: names[index], seat, host: index === 0 })),
    { name: "Maya", seat: selectedSeat, local: true },
  ];
}

function mockHostLobbyPlayers(seatCount: number): Player[] {
  const guests = ["Ben", "Jo", "Rae", "Sam", "Tess", "Nico", "Maya"];
  const joinedGuests = Math.min(3, seatCount - 1);
  return [
    { name: "Alex", seat: 1, host: true, local: true },
    ...Array.from({ length: joinedGuests }, (_, index) => ({ name: guests[index], seat: index + 2 })),
  ];
}

function mockGameplayPlayers(seatCount: number): Player[] {
  const localSeat = Math.min(5, seatCount);
  const opponents = [
    ["Alex", 920], ["Ben", 640], ["Jo", 390], ["Nico", 730], ["Rae", 870], ["Sam", 1210], ["Tess", 560],
  ] as const;
  let opponentIndex = 0;

  return Array.from({ length: seatCount }, (_, index) => {
    const seat = index + 1;
    if (seat === localSeat) return { name: "Maya", stack: 780, seat, local: true };
    const [name, stack] = opponents[opponentIndex++];
    return { name, stack, seat, dealer: seat === 1 };
  });
}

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
  selectedSeat,
  onSelect,
  seatCount,
  interactionDisabled = false,
  compact = false,
  pot = 460,
  blindText = "Blinds 10 / 20",
}: {
  players: Player[];
  mode: "lobby" | "game";
  selectedSeat?: number;
  onSelect?: (seat: number) => void;
  seatCount: number;
  interactionDisabled?: boolean;
  compact?: boolean;
  pot?: number;
  blindText?: string;
}) {
  const seats = projectTableSeats(players, seatCount);

  return (
    <div className={`table-map table-map--${seatCount} ${compact ? "table-map--compact" : ""}`} aria-label={mode === "game" ? "Table seat map, you are at six o'clock" : "Lobby seat map"}>
      <div className="oval-rail" aria-hidden="true" />
      {seats.map(({ seat, position, player }) => {
        const isSelected = selectedSeat === seat;
        const isLocal = player?.local;
        const label = player
          ? `Physical seat ${seat}: ${player.name}${player.local ? ", you, anchored at six o'clock" : ""}${player.host ? ", host" : ""}${player.stack !== undefined ? `, stack ${player.stack}` : ""}`
          : `Physical seat ${seat}, open`;
        return (
          <button
            key={seat}
            type="button"
            className={`seat-plaque seat-position-${position} ${isLocal ? "is-local" : ""} ${isSelected ? "is-selected" : ""} ${player?.state ? `is-${player.state}` : ""} ${!onSelect ? "is-static" : ""}`}
            onClick={() => onSelect?.(seat)}
            disabled={!onSelect || interactionDisabled || (!!player && !isLocal)}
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

function Header({ title, back }: { title: string; back: () => void }) {
  return (
    <header className="screen-header">
      <button className="icon-button" onClick={back} aria-label="Go back">←</button>
      <h2>{title}</h2>
      <span aria-hidden="true">♣</span>
    </header>
  );
}

function SettlementSheet({ hand, players, legal, onSave, onConfirm }: { hand: NonNullable<CanonicalSnapshot["hand"]>; players: CanonicalSnapshot["players"]; legal: Set<string>; onSave: (potId: string, winnerIds: string[]) => void; onConfirm: () => void }) {
  const [activePotId, setActivePotId] = useState(hand.pots[0]?.id ?? "");
  const [selections, setSelections] = useState<Record<string, string[]>>(hand.pendingWinners);
  const [previousRecordedSelections, setPreviousRecordedSelections] = useState(hand.pendingWinners);
  if (hand.pendingWinners !== previousRecordedSelections) {
    setPreviousRecordedSelections(hand.pendingWinners);
    setSelections((current) => reconcileWinnerSelections(current, hand.pendingWinners));
  }
  const activePot = hand.pots.find((pot) => pot.id === activePotId) ?? hand.pots[0];
  const settlementPlayers = hand.players.map((player) => ({ id: player.id, seat: player.seat, stack: player.stack }));
  const awards = previewSettlementAwards({ pots: hand.pots, players: settlementPlayers, dealerSeat: hand.dealerSeat, winnerSelections: selections, unmatchedReturns: hand.unmatchedReturns });
  const resultingStacks = previewResultingStacks(settlementPlayers, awards);
  if (!activePot) return null;
  const selected = selections[activePot.id] ?? [];
  const toggleWinner = (playerId: string) => setSelections((current) => ({ ...current, [activePot.id]: current[activePot.id]?.includes(playerId) ? current[activePot.id].filter((id) => id !== playerId) : [...(current[activePot.id] ?? []), playerId] }));
  const selectedPlayers = selected.map((id) => players.find((player) => player.playerId === id)).filter(Boolean);
  return <Frame className="settlement-sheet" aria-labelledby="settlement-title">
    <div className="settlement-sheet__header"><span className="eyebrow">Host settlement</span><h3 id="settlement-title">Showdown</h3><p>Record winners for each pot. Counters do not move until final settlement.</p></div>
    <div className="settlement-tabs" role="tablist" aria-label="Derived pots">
      {hand.pots.map((pot, index) => <button key={pot.id} type="button" role="tab" aria-selected={pot.id === activePot.id} aria-controls={`settlement-pot-${pot.id}`} className={`settlement-tab ${pot.id === activePot.id ? "is-active" : ""} ${hand.pendingWinners[pot.id] ? "is-saved" : ""}`} onClick={() => setActivePotId(pot.id)}><span>Pot {index + 1}</span><strong>{formatStack(pot.amount)}</strong></button>)}
    </div>
    <section id={`settlement-pot-${activePot.id}`} className="settlement-pot" role="tabpanel" aria-label={`${activePot.id} winner selection`}>
      <div className="settlement-pot__title"><span className="eyebrow">{activePot.id.replace("-", " ")}</span><strong>{formatStack(activePot.amount)}</strong><small>{activePot.eligiblePlayerIds.length} eligible player{activePot.eligiblePlayerIds.length === 1 ? "" : "s"}</small></div>
      <fieldset className="winner-list"><legend>Select winner{activePot.eligiblePlayerIds.length > 1 ? "s" : ""}</legend>{activePot.eligiblePlayerIds.map((id) => { const player = players.find((item) => item.playerId === id); const isSelected = selected.includes(id); const currentStack = hand.players.find((item) => item.id === id)?.stack ?? player?.stack ?? 0; return <button key={id} type="button" className={`winner-row ${isSelected ? "is-selected" : ""}`} aria-pressed={isSelected} onClick={() => toggleWinner(id)}><span className="winner-row__mark" aria-hidden="true">{isSelected ? "✓" : ""}</span><span className="winner-row__name">{player?.name ?? id}</span><span className="winner-row__stack"><small>{isSelected ? "Resulting stack" : "Current stack"}</small><strong>{formatStack(isSelected ? resultingStacks[id] : currentStack)}</strong></span></button>; })}</fieldset>
      {selectedPlayers.length > 0 && <div className="settlement-preview" aria-live="polite"><span className="eyebrow">Preview after settlement</span><div>{selectedPlayers.map((player) => <strong key={player!.playerId}>{player!.name} <b>{formatStack(resultingStacks[player!.playerId])}</b></strong>)}</div><small>Includes selected pots, unmatched returns, and clockwise odd counters.</small></div>}
      <button className="button button--gold button--full" disabled={!selected.length || !legal.has("select_pot_winners")} onClick={() => onSave(activePot.id, selected)}>Record {activePot.id.replace("-", " ")} winners</button>
    </section>
    <div className="settlement-confirm"><span>{hand.pots.every((pot) => hand.pendingWinners[pot.id]) ? "All winner selections recorded. This next action awards every pot." : "Record a winner selection for every pot before settlement"}</span><button className="button button--primary button--full" disabled={!legal.has("confirm_settlement")} onClick={onConfirm}>Settle all recorded pots</button></div>
  </Frame>;
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("start");
  const [role, setRole] = useState<Role>("host");
  const [handState, setHandState] = useState<HandState>("turn");
  const [connection, setConnection] = useState<Connection>("connected");
  const [selectedSeat, setSelectedSeat] = useState(5);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [history, setHistory] = useState(initialHistory);
  const [recentAction, setRecentAction] = useState(initialHistory[0]);
  const [notice, setNotice] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinError, setJoinError] = useState("");
  const [demoOpen, setDemoOpen] = useState(false);
  const [lobbyState, setLobbyState] = useState<LobbyState>("open");
  const [tableSeatCount, setTableSeatCount] = useState(6);
  const [tableCode, setTableCode] = useState("");
  const [tableName, setTableName] = useState("Friday Night");
  const [joinUrl, setJoinUrl] = useState("");
  const [recoveryCapability, setRecoveryCapability] = useState("");
  const [canonicalHostSnapshot, setCanonicalHostSnapshot] = useState<CanonicalSnapshot | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showTransientNotice = (message: string) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = setTimeout(() => { setNotice(""); noticeTimer.current = null; }, 3000);
  };
  const dismissNotice = () => { if (noticeTimer.current) clearTimeout(noticeTimer.current); noticeTimer.current = null; setNotice(""); };

  useEffect(() => () => { if (noticeTimer.current) clearTimeout(noticeTimer.current); }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem("gfc_host_lobby");
    if (!saved) return;
    try {
      const metadata = JSON.parse(saved) as { tableId?: string; code?: string };
      if (!metadata.tableId || !metadata.code) throw new Error("invalid host metadata");
      fetch(`/api/tables/${encodeURIComponent(metadata.tableId)}/state`, { credentials: "include", headers: { Origin: window.location.origin } }).then(async (response) => {
        const result = await response.json() as { snapshot?: CanonicalSnapshot; code?: string };
        if (response.ok && result.snapshot?.viewer.role === "host") {
          const restored = result.snapshot;
          setCanonicalHostSnapshot(restored); setTableSeatCount(restored.seatCount); setTableCode(restored.code); setTableName(restored.name); setJoinUrl(getTableJoinUrl(window.location.origin, restored.code)); setRole("host"); setScreen(["playing", "paused", "paused_invariant", "ended"].includes(restored.status) ? "gameplay" : "hostLobby");
        } else if (response.status === 401 || response.status === 404 || result.snapshot?.status === "expired") {
          window.localStorage.removeItem("gfc_host_lobby");
          setNotice(result.snapshot?.status === "expired" ? "This table has expired." : "Your host session is no longer available.");
        }
      }).catch(() => setNotice("Unable to restore your host lobby right now."));
    } catch { window.localStorage.removeItem("gfc_host_lobby"); }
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

  const selectedPlayers = useMemo(
    () => mockLobbyPlayers(tableSeatCount, selectedSeat),
    [tableSeatCount, selectedSeat],
  );
  const hostLobbyPlayers = useMemo(() => canonicalHostSnapshot
    ? canonicalHostSnapshot.players.filter((player) => player.status === "active" && player.seat !== null).map((player) => ({ name: player.name, seat: player.seat as number, host: player.role === "host", local: player.playerId === canonicalHostSnapshot.viewer.playerId, stack: player.stack }))
    : mockHostLobbyPlayers(tableSeatCount), [canonicalHostSnapshot, tableSeatCount]);
  const hostJoinedCount = canonicalHostSnapshot ? canonicalHostSnapshot.players.filter((player) => player.status === "active").length : hostLobbyPlayers.length;
  const gameplayPlayers = useMemo(() => mockGameplayPlayers(tableSeatCount), [tableSeatCount]);

  const commitMockAction = (action: string) => {
    setRecentAction(action);
    setHistory((items) => [action, ...items]);
    setHandState("waiting");
    setNotice("Mock action recorded. Production actions will be server-authoritative.");
  };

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
    return (
      <main className="app-shell start-screen">
        <div className="safe-wrap">
          <Brand />
          <div className="start-table-mark" aria-hidden="true"><span>GFC</span></div>
          <div className="start-actions">
            <button className="button button--primary" onClick={() => setScreen("create")}>Create table</button>
            <form onSubmit={joinTable} className="join-form">
              <label htmlFor="table-code">Join a table</label>
              <div className="join-row">
                <input
                  id="table-code"
                  value={joinCode}
                  onChange={(event) => { setJoinCode(event.target.value.replace(/[^a-z0-9]/gi, "").toUpperCase()); setJoinError(""); }}
                  placeholder="Table code"
                  maxLength={6}
                  autoCapitalize="characters"
                />
                <button className="button button--burgundy" disabled={joinCode.length < 4}>Join</button>
              </div>
              {joinError && <p className="inline-error" role="alert">{joinError}</p>}
              <p className="helper">Use the four-character code shared by your host.</p>
            </form>
          </div>
          <button className="text-button" onClick={() => setNotice("Physical cards stay on the table. Green Felt Club tracks valueless game counters only.")}>How it works</button>
          <HostRecovery onRecovered={({ snapshot, recoveryCapability: rotated }) => {
            window.localStorage.setItem("gfc_host_lobby", JSON.stringify({ tableId: snapshot.tableId, code: snapshot.code }));
            setCanonicalHostSnapshot(snapshot); setTableSeatCount(snapshot.seatCount); setTableCode(snapshot.code); setTableName(snapshot.name); setJoinUrl(getTableJoinUrl(window.location.origin, snapshot.code)); setRecoveryCapability(rotated); setRole("host"); setScreen(["playing", "paused", "paused_invariant", "ended"].includes(snapshot.status) ? "gameplay" : "hostLobby");
          }} />
          {notice && <NoticeToast notice={notice} dismiss={dismissNotice} />}
        </div>
      </main>
    );
  }

  if (screen === "create") {
    return <CreateTable onBack={() => setScreen("start")} onCreate={(created) => {
      window.localStorage.setItem("gfc_host_lobby", JSON.stringify({ tableId: created.tableId, code: created.code }));
      setCanonicalHostSnapshot(created.snapshot); setTableSeatCount(created.seatCount); setSelectedSeat(Math.min(5, created.seatCount)); setTableCode(created.code); setTableName(created.tableName); setJoinUrl(created.joinUrl); setRecoveryCapability(created.recoveryCapability); setRole("host"); setScreen("hostLobby");
    }} />;
  }

  if (screen === "hostLobby") {
    return (
      <main className="app-shell lobby-screen">
        <Header title={tableName} back={() => setScreen("start")} />
        <div className="screen-content">
          <Frame className="share-card">
            <div><span className="eyebrow">Table code</span><strong className="table-code">{tableCode}</strong><small>Join link expires with this table</small></div>
            {joinUrl && <QRCodeSVG value={joinUrl} size={82} bgColor="#f7ead0" fgColor="#063326" level="M" includeMargin aria-label={`QR code for ${tableName} table`} />}
            <button className="button button--small" disabled={!joinUrl} onClick={() => { void navigator.clipboard.writeText(joinUrl).then(() => showTransientNotice("Join link copied.")).catch(() => setNotice("Unable to copy the join link. Try again from a secure browser tab.")); }}>Copy join link</button>
          </Frame>
          {recoveryCapability && <Frame className="waiting-card"><span className="eyebrow">Private host recovery key · shown once</span><p className="recovery-key">{recoveryCapability}</p><button className="button button--small" onClick={() => { void navigator.clipboard.writeText(recoveryCapability).then(() => showTransientNotice("Recovery key copied. Store it privately.")).catch(() => setNotice("Unable to copy the recovery key.")); }}>Copy recovery key</button></Frame>}
          <SeatMap players={hostLobbyPlayers} mode="lobby" seatCount={tableSeatCount} compact />
          <p className="map-caption"><strong>{hostJoinedCount} of {tableSeatCount} joined</strong> · Host anchored at six o&apos;clock</p>
          <div className="two-up">
            <button className="button button--secondary" onClick={() => { const type = canonicalHostSnapshot?.status === "lobby_locked" ? "unlock_lobby" : "lock_lobby"; void sendCanonicalCommand(type).then(() => setNotice(type === "lock_lobby" ? "Lobby locked." : "Lobby unlocked.")).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Unable to change lobby state.")); }}>{canonicalHostSnapshot?.status === "lobby_locked" ? "Unlock table" : "Lock table"}</button>
            <button className="button button--secondary" onClick={() => setNotice("Settings are editable before the first hand in production.")}>Edit settings</button>
          </div>
          <button className="button button--primary button--full" onClick={() => { void sendCanonicalCommand("start_game").then(() => { setRole("host"); setScreen("gameplay"); }).catch((error: unknown) => setNotice(error instanceof Error ? error.message : "Unable to start game.")); }}>Start game</button>
          {notice && <NoticeToast notice={notice} dismiss={dismissNotice} />}
        </div>
      </main>
    );
  }

  if (screen === "playerLobby") {
    const lobbyDetails = getLobbyStateDetails(lobbyState, selectedSeat, selectedPlayers.length, tableSeatCount);
    return (
      <main className="app-shell lobby-screen">
        <Header title="Join Friday Night" back={() => setScreen("start")} />
        <div className="screen-content">
          <label className="field-label" htmlFor="player-name">Your name</label>
          <input id="player-name" className="large-input" defaultValue="Maya" disabled={lobbyDetails.controlsDisabled} />
          <SeatMap players={selectedPlayers} mode="lobby" seatCount={tableSeatCount} selectedSeat={selectedSeat} onSelect={setSelectedSeat} interactionDisabled={lobbyDetails.controlsDisabled} />
          <Frame className="waiting-card">
            <span className="eyebrow">{lobbyDetails.seatLabel}</span>
            <h3>{lobbyDetails.heading}</h3>
            <p>{lobbyDetails.copy}</p>
          </Frame>
          <div className="two-up">
            <button className="button button--secondary" disabled={lobbyDetails.controlsDisabled}>Change seat</button>
            <button className="button button--burgundy" disabled={lobbyDetails.controlsDisabled} onClick={() => setScreen("start")}>Leave table</button>
          </div>
          {(lobbyState === "removed" || lobbyState === "closed") && <button className="button button--primary button--full" onClick={() => setScreen("start")}>Return to start</button>}
          <LobbyPreviewControls
            state={lobbyState}
            setState={setLobbyState}
            seatCount={tableSeatCount}
            onSeatCountChange={(count) => { setTableSeatCount(count); setSelectedSeat((seat) => Math.min(seat, count)); }}
          />
        </div>
      </main>
    );
  }

  if (canonicalHostSnapshot) return <CanonicalGameplay key={canonicalHostSnapshot.version} snapshot={canonicalHostSnapshot} onCommand={sendCanonicalCommand} onBack={() => setScreen("hostLobby")} notice={notice} setNotice={setNotice} />;

  const gameDetails = getGameplayStateDetails(handState, connection);
  const localGameState = gameDetails.localPlayerState as PlayerState | undefined;
  const playersWithState: Player[] = gameplayPlayers.map((player) => player.local
    ? { ...player, state: localGameState }
    : player,
  );
  const modalOpen = historyOpen || controlsOpen;
  const restoreMockState = () => {
    if (handState === "ended") {
      setScreen("start");
      return;
    }
    setConnection("connected");
    setHandState(handState === "sittingOut" ? "waiting" : "turn");
    setNotice("Mock canonical state restored. No server action was sent.");
  };

  return (
    <>
    <main className="app-shell gameplay-screen" aria-hidden={modalOpen || undefined} inert={modalOpen || undefined}>
      <button id="recent-action-trigger" className="recent-action" onClick={() => setHistoryOpen(true)} aria-expanded={historyOpen} aria-controls="action-history-dialog" aria-haspopup="dialog">
        <span>Recent action</span><strong>{recentAction}</strong><b aria-hidden="true">⌄</b>
      </button>
      <div className="game-meta"><span className="dealer-mini">D</span><span>Hand 018</span><button id="host-controls-trigger" className="host-control-trigger" onClick={() => setControlsOpen(true)} aria-label="Open host controls" aria-controls="host-controls-dialog" aria-haspopup="dialog" disabled={role !== "host"}>☷</button></div>
      <SeatMap players={playersWithState} mode="game" seatCount={tableSeatCount} />
      <section className={`status-zone ${handState === "turn" && connection === "connected" ? "is-active" : ""}`} aria-live="polite" aria-atomic="true">
        <span>{gameDetails.heading}</span><p>{gameDetails.copy}</p>
        {gameDetails.recoveryAction && <button className="status-action" onClick={restoreMockState}>{gameDetails.recoveryAction}</button>}
      </section>
      <div className="action-dock" aria-label="Mock gameplay controls">
        <button className="button button--burgundy" disabled={gameDetails.controlsDisabled} onClick={() => commitMockAction("Maya folded")}>Fold</button>
        <button className="button button--primary" disabled={gameDetails.controlsDisabled} onClick={() => commitMockAction("Maya called 40")}>Call 40</button>
        <button className="button button--gold" disabled={gameDetails.controlsDisabled} onClick={() => commitMockAction("Maya raised to 120")}>Raise</button>
      </div>
      <button className="prototype-toggle" onClick={() => setDemoOpen(!demoOpen)} aria-expanded={demoOpen}>Prototype state {demoOpen ? "−" : "+"}</button>
      {demoOpen && <DemoControls role={role} setRole={setRole} handState={handState} setHandState={setHandState} connection={connection} setConnection={setConnection} seatCount={tableSeatCount} onSeatCountChange={setTableSeatCount} />}
      {notice && <NoticeToast notice={notice} dismiss={dismissNotice} />}
    </main>
    {historyOpen && <HistoryPanel history={history} close={() => setHistoryOpen(false)} />}
    {controlsOpen && <HostControls close={() => setControlsOpen(false)} paused={handState === "paused"} onPause={() => { setHandState(handState === "paused" ? "waiting" : "paused"); setRecentAction(handState === "paused" ? "Table resumed by Alex" : "Table paused by Alex"); }} />}
    </>
  );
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
  const playerView = snapshot.players.filter((player) => player.status === "active" && player.seat !== null).map((player) => ({ name: player.name, seat: player.seat as number, local: player.playerId === snapshot.viewer.playerId, host: player.role === "host", stack: player.stack, dealer: hand?.dealerSeat === player.seat, state: hand?.players.find((item) => item.id === player.playerId)?.folded ? "folded" as const : hand?.actionSeat === player.seat ? "acting" as const : undefined }));
  return <main className={`app-shell gameplay-screen ${hand?.street === "showdown" ? "gameplay-screen--showdown" : ""}`}>
    <Header title={snapshot.name} back={onBack} />
    <div className="game-meta"><span className="dealer-mini">D</span><span>{hand ? `${hand.street} · v${snapshot.version}` : `Lobby · v${snapshot.version}`}</span><span aria-label="Canonical server state">●</span></div>
    <SeatMap players={playerView} mode="game" seatCount={snapshot.seatCount} pot={potTotal} blindText={`Blinds ${snapshot.settings.smallBlind} / ${snapshot.settings.bigBlind}`} />
    <section className="status-zone is-active" aria-live="polite" aria-atomic="true"><span>{snapshot.status === "paused_invariant" ? "Paused for review" : snapshot.status === "paused" ? "Table paused by host" : snapshot.status === "ended" ? "Game ended" : hand?.awaitingStreetConfirmation ? `Confirm physical ${hand.awaitingStreetConfirmation}` : hand?.actionSeat === viewer?.seat ? "Your turn" : hand?.street ?? snapshot.status}</span><p>{hand ? `Canonical state v${snapshot.version}; current bet ${hand.currentBet}; no speculative balances.` : "Waiting for the host to start a hand."}</p></section>
    <div className="action-dock" aria-label="Canonical gameplay actions">
      {(["fold", "check", "call", "all_in"] as const).map((type) => <button key={type} className={`button ${type === "fold" ? "button--burgundy" : type === "check" ? "button--primary" : "button--gold"}`} disabled={!legal.has(type)} onClick={() => run(type)}>{type === "all_in" ? "All in" : type === "call" ? `Call ${owed}` : type}</button>)}
    </div>
    <div className="two-up"><label className="field-label" htmlFor="canonical-amount">Amount <input id="canonical-amount" type="number" min={minTarget} max={maxTarget} value={amount} onChange={(event) => setAmount(event.target.value)} disabled={!legal.has("bet_to") && !legal.has("raise_to")} /></label><button className="button button--primary" disabled={(!legal.has("bet_to") && !legal.has("raise_to")) || !Number.isSafeInteger(Number(amount)) || Number(amount) < minTarget || Number(amount) > maxTarget} onClick={() => run(legal.has("raise_to") ? "raise_to" : "bet_to", { amount: Number(amount) })}>{legal.has("raise_to") ? "Raise to" : "Bet to"}</button></div>
    <div className="two-up">{legal.has("start_hand") && <button className="button button--primary" onClick={() => run("start_hand")}>Start hand</button>}{legal.has("confirm_flop") && <button className="button button--primary" onClick={() => run("confirm_flop")}>Confirm flop</button>}{legal.has("confirm_turn") && <button className="button button--primary" onClick={() => run("confirm_turn")}>Confirm turn</button>}{legal.has("confirm_river") && <button className="button button--primary" onClick={() => run("confirm_river")}>Confirm river</button>}{legal.has("host_resolve_actor") && <button className="button button--burgundy" onClick={() => run("host_resolve_actor", { resolution: actingOwed ? "fold" : "check" })}>{actingOwed ? "Resolve fold" : "Resolve check"}</button>}</div>
    {hand?.street === "showdown" && <SettlementSheet hand={hand} players={snapshot.players} legal={legal} onSave={(potId, winnerIds) => run("select_pot_winners", { potId, winnerIds })} onConfirm={() => run("confirm_settlement")} />}
    {snapshot.summary && <Frame className="waiting-card"><span className="eyebrow">Final counter summary</span><h3>Game complete</h3><ul>{snapshot.summary.players.map((player) => <li key={player.playerId}>{player.name}: {player.stack.toLocaleString("en-CA")}</li>)}</ul></Frame>}
    {snapshot.viewer.role === "host" && snapshot.status !== "ended" && <button id="canonical-host-controls-trigger" className="host-control-trigger canonical-host-control-trigger" onClick={() => setAdminOpen(true)} aria-label="Open canonical host controls" aria-controls="canonical-host-controls-dialog" aria-haspopup="dialog">☷</button>}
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

function CreateTable({ onBack, onCreate }: { onBack: () => void; onCreate: (created: { tableId: string; seatCount: number; code: string; tableName: string; joinUrl: string; recoveryCapability: string; snapshot: CanonicalSnapshot }) => void }) {
  const [seats, setSeats] = useState(8);
  const [error, setError] = useState("");
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("tableName") ?? "").trim();
    const host = String(data.get("hostName") ?? "").trim();
    const stack = Number(data.get("stack"));
    const small = Number(data.get("smallBlind"));
    const big = Number(data.get("bigBlind"));
    if (!name || !host || !Number.isInteger(stack) || small <= 0 || big < small || stack < big * 20) {
      setError("Use names, positive blinds, and a starting stack of at least 20 big blinds.");
      return;
    }
    const hostMode = String(data.get("hostMode") ?? "seated");
    const idempotencyKey = crypto.randomUUID();
    fetch("/api/tables", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey, "Origin": window.location.origin }, body: JSON.stringify({ tableName: name, hostName: host, seatCount: seats, startingStack: stack, smallBlind: small, bigBlind: big, hostMode }) }).then(async (response) => {
      const result = await response.json() as { message?: string; snapshot: CanonicalSnapshot; joinUrl: string; recoveryCapability: string }; if (!response.ok) throw new Error(result.message ?? "Unable to create table");
      onCreate({ tableId: result.snapshot.tableId, seatCount: seats, code: result.snapshot.code, tableName: result.snapshot.name, joinUrl: result.joinUrl, recoveryCapability: result.recoveryCapability, snapshot: result.snapshot });
    }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Unable to create table"));
  };
  return (
    <main className="app-shell form-screen">
      <Header title="Create table" back={onBack} />
      <form className="screen-content create-form" onSubmit={submit}>
        <label className="field-label" htmlFor="table-name">Table name</label><input id="table-name" name="tableName" defaultValue="Friday Night" className="large-input" />
        <label className="field-label" htmlFor="stack">Starting stack</label><input id="stack" name="stack" type="number" min="400" defaultValue="1000" className="large-input number-input" />
        <div className="split-fields"><label><span>Small blind</span><input name="smallBlind" type="number" min="1" defaultValue="10" /></label><label><span>Big blind</span><input name="bigBlind" type="number" min="1" defaultValue="20" /></label></div>
        <fieldset><legend>Seats (2–8)</legend><div className="seat-picker seat-picker--range">{[2, 3, 4, 5, 6, 7, 8].map((count) => <button type="button" key={count} className={seats === count ? "is-picked" : ""} onClick={() => setSeats(count)} aria-pressed={seats === count}>{count}</button>)}</div></fieldset>
        <label className="field-label" htmlFor="host-name">Host name</label><input id="host-name" name="hostName" defaultValue="Alex" className="large-input" />
        <fieldset><legend>Host mode</legend><label><input type="radio" name="hostMode" value="seated" defaultChecked /> Seated host</label><label><input type="radio" name="hostMode" value="observer" /> Observer host</label></fieldset>
        <p className="helper">Settings can change before the first hand. Counters are valueless.</p>
        {error && <p className="inline-error" role="alert">{error}</p>}
        <button className="button button--primary button--full">Create lobby</button>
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

function HistoryPanel({ history, close }: { history: string[]; close: () => void }) {
  return <Modal close={close} id="action-history-dialog" labelId="action-history-title"><Frame className="pull-down"><div className="panel-header"><div><span className="eyebrow">Hand 018</span><h2 id="action-history-title">Action history</h2></div><button className="icon-button" onClick={close} aria-label="Close history">×</button></div><ol>{history.map((item, index) => <li key={`${item}-${index}`}><span>{index === 0 ? "Now" : `Event ${history.length - index}`}</span>{item}</li>)}</ol></Frame></Modal>;
}

function HostControls({ close, paused, onPause }: { close: () => void; paused: boolean; onPause: () => void }) {
  const groups = [["Game", [paused ? "Resume table" : "Pause table", "Undo last action"]], ["Players", ["Manage players", "Correct a stack"]], ["Settings", ["Change blinds", "Move dealer"]]];
  return <Modal close={close} id="host-controls-dialog" labelId="host-controls-title"><Frame className="host-controls"><div className="panel-header"><div><span className="role-badge">Host</span><h2 id="host-controls-title">Table controls</h2></div><button className="icon-button" onClick={close} aria-label="Close host controls">×</button></div>{groups.map(([label, actions]) => <section key={label as string}><h3>{label as string}</h3>{(actions as string[]).map((action) => <button className="control-row" key={action} onClick={action.includes("Pause") || action.includes("Resume") ? onPause : undefined}>{action}<span aria-hidden="true">›</span></button>)}</section>)}<div className="danger-group"><button>Cancel hand</button><button>End game</button></div></Frame></Modal>;
}

function DemoControls({ role, setRole, handState, setHandState, connection, setConnection, seatCount, onSeatCountChange }: { role: Role; setRole: (role: Role) => void; handState: HandState; setHandState: (state: HandState) => void; connection: Connection; setConnection: (state: Connection) => void; seatCount: number; onSeatCountChange: (count: number) => void }) {
  return <Frame className="demo-controls"><p>This local switcher demonstrates UI variants only; it does not execute poker rules or send table commands.</p><div><span>Role</span>{(["host", "player"] as Role[]).map((item) => <button key={item} className={role === item ? "is-picked" : ""} onClick={() => setRole(item)}>{item}</button>)}</div><div><span>Table state</span>{gameplayStates.map((item) => <button key={item} className={handState === item ? "is-picked" : ""} onClick={() => setHandState(item as HandState)}>{item === "allIn" ? "all in" : item === "sittingOut" ? "sitting out" : item}</button>)}</div><div><span>Connection</span>{connectionStates.map((item) => <button key={item} className={connection === item ? "is-picked" : ""} onClick={() => setConnection(item as Connection)}>{item}</button>)}</div><div><span>Seat layout</span>{[2, 3, 4, 5, 6, 7, 8].map((count) => <button key={count} className={seatCount === count ? "is-picked" : ""} onClick={() => onSeatCountChange(count)}>{count}</button>)}</div></Frame>;
}

function LobbyPreviewControls({ state, setState, seatCount, onSeatCountChange }: { state: LobbyState; setState: (state: LobbyState) => void; seatCount: number; onSeatCountChange: (count: number) => void }) {
  return (
    <Frame className="lobby-preview">
      <p>Static review variants only. These examples do not decide whether production tables allow every size or only selected presets.</p>
      <div><span>Lobby state</span>{lobbyStates.map((item) => <button key={item} className={state === item ? "is-picked" : ""} onClick={() => setState(item as LobbyState)}>{item === "closed" ? "closed / expired" : item}</button>)}</div>
      <div><span>Seat layout</span>{[2, 3, 4, 5, 6, 7, 8].map((count) => <button key={count} className={seatCount === count ? "is-picked" : ""} onClick={() => onSeatCountChange(count)}>{count} seats</button>)}</div>
    </Frame>
  );
}
