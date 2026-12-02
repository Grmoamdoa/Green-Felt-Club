# Green Felt Club Milestones 2–4 Master Plan

Last updated: 2026-07-29

## Purpose and execution rule

This is the decision-complete implementation plan for the Sites compatibility gate and Milestones 2–4. Work proceeds in order. A stage may continue automatically only after its local and deployed acceptance gate is green. Any failure involving D1 transaction semantics, opaque cookie restoration, or the intended access model stops later implementation until the architecture is revised.

The product remains a counter tracker for in-person no-limit Texas Hold'em with physical cards. Counters have no monetary value. Milestone 5 controls, payments, cash-out, debt, settlement, card entry, hand evaluation, tournaments, antes, straddles, bomb pots, multiple boards, and run-it-twice are out of scope.

## Locked product contract

- Tables accept every integer seat count from 2 through 8; the UI highlights 4, 6, and 8 as shortcuts without restricting other sizes.
- At creation, the host explicitly chooses `seated` or `observer`. A seated host receives the first deterministic open-seat claim; an observer has administrative authority but is not a player.
- Joining automatically claims the lowest-numbered open seat in the same transaction. While the lobby is open, a seated player may move to a specified open seat.
- Start requires an open or locked lobby and at least two seated, non-left players. Observer sessions never count toward the minimum.
- `starting_stack` is an integer at least `20 * big_blind`; blinds are positive integers and `small_blind <= big_blind`.
- Public table codes are normalized discovery identifiers only. Authorization comes only from private, opaque capabilities.
- A browser receives a random 256-bit session token in a `Secure`, `HttpOnly`, `SameSite=Lax`, path-scoped cookie. D1 stores only its SHA-256 hash. Player recovery on another device requires a new host-approved join; tokens are never transferable recovery codes.
- A host also receives a separate 256-bit recovery capability. Its hash is stored server-side and its clear value is shown only once. It never transfers authority automatically.
- Inactive unfinished tables expire after 24 hours. Ended tables remain readable for seven days. Every lookup, poll, and command enforces expiry before returning state; expired session capabilities lose mutation authority.
- Sit-out requests take effect at the next hand boundary. They never alter a live player's canonical participation mid-hand.
- There is no action timer. The host may resolve only the current actor, with explicit confirmation, as `check` when nothing is owed or `fold` when chips are owed. The resulting event identifies the host and affected player.
- Players cannot fold when check is free.
- The host confirms each physical flop, turn, and river, including an all-in runout.
- No-limit reopening follows Poker TDA 2024 Rule 47: one or cumulative short all-ins reopen action for a player who has already acted only when that player now faces at least the last full bet or raise increment. Short increments do not change the minimum full-raise increment.
- Split-pot remainders are awarded one counter at a time clockwise from the dealer among the selected eligible winners.

## Canonical state contract

The canonical JSON snapshot is the only client-visible source of truth. It has this stable envelope:

```ts
type TableSnapshot = {
  schemaVersion: 1;
  tableId: string;
  code: string;
  name: string;
  status: "lobby_open" | "lobby_locked" | "playing" | "paused_invariant" | "ended" | "expired";
  version: number;
  seatCount: 2 | 3 | 4 | 5 | 6 | 7 | 8;
  settings: { startingStack: number; smallBlind: number; bigBlind: number };
  viewer: { sessionId: string; role: "host" | "player"; playerId: string | null; csrfToken: string };
  players: PlayerSnapshot[];
  hand: HandState | null;
  legalActions: LegalAction[];
  recentEvents: PublicEvent[];
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
};
```

Private hashes, raw tokens, the host recovery capability, internal lookup counters, and server diagnostics never appear in this snapshot or event payloads.

## Command and response contract

All mutations use explicit command routes and the same envelope:

```ts
type CommandEnvelope<C> = {
  expectedVersion: number;
  idempotencyKey: string; // UUID, unique per session and logical command
  command: C;
};

type CommandResponse =
  | { ok: true; replayed: boolean; snapshot: TableSnapshot; events: PublicEvent[] }
  | { ok: false; code: ErrorCode; message: string; currentVersion?: number; snapshot?: TableSnapshot };
```

The server authenticates, validates same-origin CSRF, checks idempotency, checks the expected version, applies the command, validates invariants, writes events and the snapshot, increments the version once, and stores the response as one D1 transaction. A duplicate `(session_id, idempotency_key)` returns the stored result without applying again. A new key with an old version returns `STALE_STATE` plus the current version and snapshot.

Stable errors are: `BAD_REQUEST`, `CSRF_FAILED`, `RATE_LIMITED`, `TABLE_NOT_FOUND`, `TABLE_LOCKED`, `TABLE_FULL`, `TABLE_EXPIRED`, `SESSION_REQUIRED`, `SESSION_REVOKED`, `NAME_TAKEN`, `SEAT_TAKEN`, `NOT_SEATED`, `HOST_ONLY`, `NOT_YOUR_TURN`, `ILLEGAL_ACTION`, `INVALID_AMOUNT`, `STALE_STATE`, `DUPLICATE_KEY_MISMATCH`, `INVALID_TRANSITION`, `INVARIANT_FAILED`, and `TABLE_ENDED`.

## HTTP surface

- `POST /api/tables` — create a table and host session; returns the one-time recovery capability separately from the snapshot.
- `GET /api/tables/lookup?code=K7M4` — rate-limited metadata only: normalized code, joinability, table name, seats open, and expiry.
- `POST /api/tables/:tableId/join` — create a player session and atomically auto-seat into the lowest open seat.
- `GET /api/tables/:tableId/state` — authenticated canonical retrieval. `If-None-Match: "v42"` returns `304`; otherwise responds with `ETag: "v43"` and `Cache-Control: private, no-store`.
- `POST /api/tables/:tableId/commands` — all lobby and gameplay commands through the common envelope.
- `POST /api/tables/:tableId/host/recover` — rotate host authority after validating the private recovery capability; never transfers authority automatically.
- `POST /api/tables/:tableId/rejoin-requests` and host `approve_rejoin` command — reserved contract for cross-device recovery; implementation is not required before Milestone 5 unless needed by compatibility testing.

Lobby commands: `change_seat`, `rename_player`, `leave_table`, `lock_lobby`, `unlock_lobby`, and `start_game`.

Gameplay commands: `start_hand`, `check`, `call`, `bet_to`, `raise_to`, `all_in`, `fold`, `request_sit_out`, `request_return`, `confirm_flop`, `confirm_turn`, `confirm_river`, `select_pot_winners`, `confirm_settlement`, and `host_resolve_actor`.

## Session, CSRF, and abuse contract

- Session tokens use `crypto.getRandomValues`, base64url encoding, and SHA-256 hashing with constant-time comparisons where comparison occurs in application code.
- The session cookie is table-scoped by name using an internal table-id suffix and is never accepted from request JSON or a query string.
- CSRF uses a random per-session token stored server-side as a hash and returned only inside authenticated snapshots. Mutations require `Origin` to match the request origin and `X-GFC-CSRF` to match the session token.
- Names are Unicode-normalized, trimmed, 1–24 grapheme-like code points, and rendered as text. Control characters are rejected. Name uniqueness is case-folded per table while active.
- Code lookup and join use a D1-backed fixed-window limiter keyed by a salted hash of client network identity where the platform supplies it. The fallback key is a privacy-preserving request fingerprint. Limits are 30 lookups and 10 joins per five minutes; `Retry-After` is returned on rejection.
- Internal IDs are random UUIDs. Four-character table codes use an unambiguous uppercase alphabet and are retried on uniqueness collision. Codes expire with the table and are not credentials.

## D1 and migration contract

Explicit numbered SQL migrations are the sole production schema path. Runtime requests do not auto-create or auto-alter production tables.

- `tables`: identity, normalized code, lifecycle status, settings, version, canonical snapshot JSON, host session, dealer, timestamps, inactive expiry, ended retention.
- `sessions`: token and CSRF hashes, table/player association, role, timestamps, revocation.
- `players`: table identity, unique active seat, normalized display name, stack, lobby/participation state, sit-out request, timestamps.
- `idempotency_records`: session/key unique pair, request hash, response JSON, resulting version, expiry.
- `events`: per-table ordered sequence and version, actor and affected player, public type/payload, timestamp.
- `rate_limits`: hashed bucket key, window, count, expiry.
- `compatibility_probe`: private-spike-only versioned row used to prove conditional transactions and polling.

Foreign keys and indexes cover table code, table/version events, token hashes, active seats, idempotency expiry, and retention scans. D1 is authoritative; R2 remains unused.

## Transaction and concurrency contract

D1 batch execution is atomic but is not treated as an application-level read/modify/write lock. Mutations use a compare-and-swap update:

```sql
UPDATE tables
SET state_version = state_version + 1, snapshot_json = ?, updated_at = ?
WHERE id = ? AND state_version = ?;
```

The write succeeds only when `meta.changes === 1`. Seat claims additionally rely on a partial unique index for active `(table_id, seat_number)` and deterministic lowest-seat selection. A collision causes one bounded reload/retry; if no seat remains, return `TABLE_FULL`. Events and idempotency rows are included in the same D1 batch as the successful table/player mutation. Compatibility deployment must prove that the chosen D1 API and transaction/batch behavior satisfy this contract before Milestone 2 is marked complete.

## Polling and lifecycle contract

- Visible gameplay polls immediately after commands and then every 1 second.
- Visible lobby polls every 2 seconds.
- Hidden documents poll every 15 seconds and poll immediately on visibility regain, focus, `pageshow`, or network `online`.
- Polls send the last ETag and treat `304` as no change. Failures use capped exponential backoff with jitter up to 15 seconds; official client balances never change during failure.
- `updated_at` and unfinished `expires_at` advance on authenticated mutations, not read-only polling. Access after expiry atomically marks unfinished tables `expired`. Ended snapshots remain readable until `ended_at + 7 days`; after that access returns `TABLE_EXPIRED`.

## Event and snapshot contract

Every accepted mutation emits ordered public events with `sequence`, `stateVersion`, `type`, `actorPlayerId`, optional `affectedPlayerId`, and a validated payload. Tokens and secrets are forbidden in payloads. The current snapshot is stored on `tables`; the append-only event ledger supports history and debugging without being required to rebuild state on every poll. Milestones 2–4 do not implement arbitrary event replay or ordinary undo.

## Pure rules engine design

The engine lives under `engine/` and imports no application, database, network, clock, DOM, or Sites module. Its single transition entry point accepts immutable canonical hand state, an authenticated actor descriptor, and a typed command, and returns either a stable rejection or `{ state, events, legalActions, invariants }`.

Key state includes physical seat order, dealer, street, live current bet, last full-raise increment, each player's stack and street/hand commitments, folded/all-in flags, the amount each player faced after their most recent voluntary action, acted flags, physical-street confirmation status, derived pots, and pending showdown selections.

- Heads-up dealer posts the small blind and acts first preflop; the big blind acts first postflop.
- Three or more players act left of the big blind preflop and left of the dealer postflop.
- Forced blinds are capped by stack while the nominal big blind remains the preflop minimum bring-in.
- A player's raising is reopened when they have not acted since the last full raise, or when `currentBet - amountFacedAtLastAction >= lastFullRaiseIncrement`. Cumulative short all-ins therefore reopen correctly without changing the increment.
- `fold` is legal only when amount owed is positive. Calls cap at the player's stack. A below-minimum bet/raise is accepted only when it is exactly all-in.
- Street completion requires every live, non-all-in player to have responded to the current bet and acted since the latest full raise. When betting ends, the engine waits for the host's physical street confirmation. All-in runouts still require flop, turn, and river confirmations.
- When one live player remains, commitments are derived into pots/unmatched returns and awarded immediately.
- Pot tranches come from sorted unique commitment levels. Folded contributions count toward amounts but never eligibility. A tranche with one eligible contributor is an unmatched return, not a contested pot.
- At showdown the host selects one or more eligible winners for each contested pot. Settlement validates the complete selection and applies all awards and returns atomically. Remainders rotate clockwise from the dealer among selected winners.
- Every accepted transition runs integer/non-negative, conservation, pot coverage, eligibility, actor, sequence, and settlement-total invariants. A failure returns `INVARIANT_FAILED`; the server persists a logged `paused_invariant` table state without guessing a repair.

## Milestone gates

### Compatibility gate

Private deployed tests must prove D1 migration application, versioned compare-and-swap/batch behavior, opaque cookie restoration after refresh, runtime secret availability without leakage, server logging, versioned polling with `304`, QR package rendering, and private deployment/version flow. The owner-access configuration is inspected for public-anonymous capability. A separate data-free public smoke deployment is prohibited until the user explicitly approves it immediately before Milestone 4.

### Milestone 2 gate

Automated integration coverage uses eight isolated cookie jars and proves create/lookup/join, automatic deterministic seating, seat change, rename, leave, role enforcement, lobby lock/unlock/start, refresh restoration, real join URLs/QR values, expiry-on-access, duplicate create replay, simultaneous claims, stale versions, and idempotent replays.

### Milestone 3 gate

Unit fixtures cover 2–8-player dealer/blind/order cases, check-around, folds, calls, full raises, below-minimum all-ins, single and cumulative short-all-in reopening, blind all-ins, street transitions, all-in runouts, uncontested awards, unmatched returns, main and multiple side pots, eligibility, splits, odd counters, and dealer rotation. Seeded generated legal sequences prove determinism, actor validity, version monotonicity, non-negative integers, pot coverage, and chip conservation.

### Milestone 4 gate

Four or more isolated clients complete repeated hands through the authenticated API. Duplicate and stale requests never double-apply; every client converges; refresh restores every phase; hide/wake recovery works; physical streets cannot advance without host confirmation; showdown selections validate eligibility; main/side-pot settlement is atomic; and host resolution can only check for free or fold when owed.

Each gate also runs build, lint, TypeScript, no-raster/concept-reference checks, accessibility invariants, and all prior tests. `PROJECT_STATUS.md`, `docs/planning/PROJECT_STATUS.md`, `docs/IMPLEMENTATION_PLAN.md`, migrations, this plan, and `docs/SITES_COMPATIBILITY.md` are updated with completed evidence and the exact next step.

## Stage ledger

| Stage | Status | Evidence | Exact next step |
| --- | --- | --- | --- |
| Decision-complete plan | Complete | This document incorporates every locked product decision and freezes implementation contracts. | Implement Milestone 2 integration coverage against the private deployed architecture. |
| Compatibility gate | Complete | Private Sites version 1 deployed owner-only from `f25866a`. Authenticated probe proved migration-backed session start, 256-bit Secure/HttpOnly/SameSite cookie restoration, secret presence without disclosure, D1 batch CAS (200 then stale 409), ETag `"v1"`/304 polling, and structured Worker logs. The deployed probe URL uses the actual runtime origin; deployed source contains the runtime-origin QR hook. Access remains custom with one user and no groups; `public` is available but unchanged. | Begin Milestone 2 integration implementation and retain private access. Do not request or run the public smoke test before Milestone 4. |
| Milestone 2 | Complete | Sites version 3 from commit `0b71f27dab6f581dd64cf16c9a17af2eefbf12ed` passed Safari player refresh at `/join/7GHY` and canonical host refresh for UWBJ. Production create/join/state reached D1 with real join URL/QR; local fresh-D1 evidence covers destructive expiry, FKs, rate-limit threshold, and concurrency races; compatibility deployment proves D1 CAS/ETag/logging; Worker logs are secret-safe with no error-level events. | Begin Milestone 3 while preserving custom one-owner/no-group access. |
| Milestone 3 | Complete / GREEN | Terra approved the pure engine and narrow handoff. Final gate: 33 tests, 32 passed, 1 intentional M2 API skip; lint, TypeScript, and diff checks passed. Adversarial closure covers canonical numeric/seat/configuration corruption, aggregate/nested-shape corruption, pending-winner identity/completeness, deterministic return coverage, settled award/return identities, actor/event/version invariants, forced-blind all-ins, short-call/raise reopening, physical runouts, side pots, and odd-chip settlement. No API wiring, deployment, public smoke, or Sites access change was performed. | Obtain explicit user approval immediately before the data-free public anonymous smoke test required to begin Milestone 4; do not infer approval. |
| Public anonymous smoke approval | Complete | With explicit user approval, temporary access revision 2 was public; unauthenticated `GET /` returned 200 and unauthenticated `GET /api/tables/lookup?code=ZZZZ` returned 404 `TABLE_NOT_FOUND`; no table/user data was created; access was immediately restored at revision 3. Ongoing public testing was later enabled at revision 4 and signed-out access was reverified. | Use the public deployment for physical-device testing. |
| Milestone 4 | Complete / GREEN / deployed | Homepage Join routes to `/join/CODE`; polling rejects overlap/stale responses with real jitter/backoff; observer resolution derives from the current actor’s owed amount; invariant replay preserves 500; and `host_resolve_actor` permits only canonical Check when free or Fold when owed. Fresh local D1 `verify:m4` passes seven authenticated fixtures. Private Sites version 4 from `51e4c00d90e8040b2c9f948005da2dca1ba03ec5` is live owner-only and passed a host create/reload smoke. | Preserve as the regression baseline. |
| Milestone 5 | Complete / deployed | Fresh-D1 `verify:m5` covers every host-management/recovery exit criterion plus the approved requested/host-approved between-hand top-up decision. Former recovery authority is invalidated on transfer, recovery works while paused, and recovery itself is versioned/logged. The release is live in private Sites version 5 from `41e0078fe692300da1754a962f34d5fade91cf17`. | Include in the owner device review. |
| Milestone 6 | Automated gate complete / deployed | Six isolated clients complete 50 consecutive hands with counter conservation, convergence, and conditional `304` polling. Seven-day ended-history deletion, secret-safe operational logs, and error-level invariant reporting are implemented. The current release is public at access revision 4 and signed-out access is verified. The local Showdown refinement adds a code-native, server-authoritative settlement sheet with exact preview allocation coverage. | Owner runs the physical phone/game-night checklist in `docs/BETA_ACCEPTANCE.md`, including the Showdown tab/scroll/split-preview/final-settlement path; this is the only remaining non-automatable gate. |

## Handoff boundary

The current production release is public Sites version 7 from commit `e570dc12be930703dc54189f8881809ac4707ca6`, with the production crypto/rate-limit secret, compatibility secret, and DB binding preserved. Safari restoration and share-notice behavior passed on this release; Milestones 2–5 and the Milestone 6 automated gate are complete. The un-deployed local Showdown refinement uses `select_pot_winners` only to record each pot and reserves all counter movement for `confirm_settlement`; its preview aggregates selected pots and unmatched returns with the engine's clockwise odd-counter rule, server-recorded pot choices reconcile without losing unsaved local choices for other pots, and Showdown reserves safe-area-aware top clearance below the fixed host control. Build, lint, TypeScript, engine/UI/preview tests, and diff check pass locally; a deterministic 390×844 local split-preview screenshot is retained in `review/artifacts/`. Ongoing public testing is enabled at access revision 4, and fresh signed-out checks reached the homepage and unknown-table API directly without ChatGPT sign-in. The owner physical phone/game-night checklist, including this Showdown path after a future authorized release, is the sole remaining acceptance gate.
