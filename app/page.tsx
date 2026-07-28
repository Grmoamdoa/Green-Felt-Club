"use client";

import { QRCodeSVG } from "qrcode.react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { connectionStates, gameplayStates, getGameplayStateDetails, getLobbyStateDetails, lobbyStates, projectTableSeats } from "./table-state.mjs";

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
  viewer: { playerId: string | null; role: string };
  players: Array<{ playerId: string; seat: number | null; name: string; role: string; status: string; stack?: number }>;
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
}: {
  players: Player[];
  mode: "lobby" | "game";
  selectedSeat?: number;
  onSelect?: (seat: number) => void;
  seatCount: number;
  interactionDisabled?: boolean;
  compact?: boolean;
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
        <div className="pot-display" aria-label="Current pot 460">
          <span>Pot</span>
          <strong>460</strong>
          <small>Blinds 10 / 20</small>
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

export default function Home() {
  const [screen, setScreen] = useState<Screen>("start");
  const [role, setRole] = useState<Role>("host");
  const [handState, setHandState] = useState<HandState>("turn");
  const [connection, setConnection] = useState<Connection>("connected");
  const [selectedSeat, setSelectedSeat] = useState(5);
  const [locked, setLocked] = useState(false);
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
  const [canonicalHostSnapshot, setCanonicalHostSnapshot] = useState<CanonicalSnapshot | null>(null);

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
          setCanonicalHostSnapshot(restored); setTableSeatCount(restored.seatCount); setTableCode(restored.code); setTableName(restored.name); setRole("host"); setScreen("hostLobby");
        } else if (response.status === 401 || response.status === 404 || result.snapshot?.status === "expired") {
          window.localStorage.removeItem("gfc_host_lobby");
          setNotice(result.snapshot?.status === "expired" ? "This table has expired." : "Your host session is no longer available.");
        }
      }).catch(() => setNotice("Unable to restore your host lobby right now."));
    } catch { window.localStorage.removeItem("gfc_host_lobby"); }
  }, []);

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
    fetch(`/api/tables/lookup?code=${encodeURIComponent(normalized)}`).then(async (response) => {
      if (!response.ok) throw new Error("That table is unavailable.");
      setJoinError(""); setLobbyState("open"); setTableCode(normalized); setSelectedSeat(2); setRole("player"); setScreen("playerLobby");
    }).catch((error: unknown) => setJoinError(error instanceof Error ? error.message : "That table is unavailable."));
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
          {notice && <p className="toast" role="status">{notice}</p>}
        </div>
      </main>
    );
  }

  if (screen === "create") {
    return <CreateTable onBack={() => setScreen("start")} onCreate={(created) => { window.localStorage.setItem("gfc_host_lobby", JSON.stringify({ tableId: created.tableId, code: created.code })); setCanonicalHostSnapshot(null); setTableSeatCount(created.seatCount); setSelectedSeat(Math.min(5, created.seatCount)); setTableCode(created.code); setTableName(created.tableName); setJoinUrl(created.joinUrl); setRole("host"); setScreen("hostLobby"); }} />;
  }

  if (screen === "hostLobby") {
    return (
      <main className="app-shell lobby-screen">
        <Header title={tableName} back={() => setScreen("start")} />
        <div className="screen-content">
          <Frame className="share-card">
            <div><span className="eyebrow">Table code</span><strong className="table-code">{tableCode}</strong><small>Join link expires with this table</small></div>
            {joinUrl && <QRCodeSVG value={joinUrl} size={82} bgColor="#f7ead0" fgColor="#063326" level="M" includeMargin aria-label={`QR code for ${tableName} table`} />}
            <button className="button button--small" onClick={() => { void navigator.clipboard?.writeText(joinUrl); setNotice("Join link copied."); }}>Share link</button>
          </Frame>
          <SeatMap players={hostLobbyPlayers} mode="lobby" seatCount={tableSeatCount} compact />
          <p className="map-caption"><strong>{hostJoinedCount} of {tableSeatCount} joined</strong> · Host anchored at six o&apos;clock</p>
          <div className="two-up">
            <button className="button button--secondary" onClick={() => { setLocked(!locked); setNotice(locked ? "Lobby unlocked." : "Lobby locked. New seats are paused."); }}>{locked ? "Unlock table" : "Lock table"}</button>
            <button className="button button--secondary" onClick={() => setNotice("Settings are editable before the first hand in production.")}>Edit settings</button>
          </div>
          <button className="button button--primary button--full" onClick={() => { setRole("host"); setScreen("gameplay"); setNotice("Mock game started. No rules engine is running."); }}>Start game</button>
          {notice && <p className="toast" role="status">{notice}</p>}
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
      {notice && <p className="toast">{notice}</p>}
    </main>
    {historyOpen && <HistoryPanel history={history} close={() => setHistoryOpen(false)} />}
    {controlsOpen && <HostControls close={() => setControlsOpen(false)} paused={handState === "paused"} onPause={() => { setHandState(handState === "paused" ? "waiting" : "paused"); setRecentAction(handState === "paused" ? "Table resumed by Alex" : "Table paused by Alex"); }} />}
    </>
  );
}

function CreateTable({ onBack, onCreate }: { onBack: () => void; onCreate: (created: { tableId: string; seatCount: number; code: string; tableName: string; joinUrl: string }) => void }) {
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
      const result = await response.json() as { message?: string; snapshot: { tableId: string; code: string; name: string }; joinUrl: string }; if (!response.ok) throw new Error(result.message ?? "Unable to create table");
      onCreate({ tableId: result.snapshot.tableId, seatCount: seats, code: result.snapshot.code, tableName: result.snapshot.name, joinUrl: result.joinUrl });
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
