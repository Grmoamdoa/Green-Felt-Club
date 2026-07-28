# Technical Architecture

## Architecture principle

Clients request actions; the server decides outcomes. No browser directly edits a stack, pot, committed bet, current actor, or winner award. The server validates a command against the current state version, commits the resulting events transactionally, and returns the next canonical snapshot.

## Proposed ChatGPT Sites shape

Use a Sites-compatible full-stack web application with:

- Responsive client application for all phone views
- Server endpoints for table/session/action commands
- D1 relational storage for tables, sessions, players, hands, events, and snapshots
- Platform environment secrets for token signing or other server-only values
- Public Site access for low-friction joining, with application-level table codes and sessions
- Optional Sign in with ChatGPT only as a later enhancement, not an MVP dependency

R2 file storage is not needed for MVP because the app does not require user uploads or binary assets. The production UI is code-native and does not load raster design assets.

## Compatibility spike before implementation

Before settling on framework or synchronization technique, deploy a small test Site that verifies:

1. Server routes can create and read D1 records transactionally.
2. Browser sessions can persist a private opaque token across refresh.
3. Host credentials can be stored and validated server-side.
4. Multiple phones can poll one table without unacceptable latency or quota usage.
5. Conditional requests/version checks behave as expected.
6. A deployed version can be reviewed before production deployment.
7. Runtime limits, request duration, database limits, and logging are suitable for a game-night session.
8. The chosen code-native QR and icon packages build in the Sites runtime.
9. Public sharing and desired workspace settings are available to the owner.

Do not assume persistent WebSockets are available until this spike proves them. The baseline design must work with polling.

## Synchronization model

### Baseline

- Poll canonical table state every 1-2 seconds while visible.
- Poll less frequently in lobby or when the document is hidden.
- Immediately fetch after any accepted, rejected, or timed-out command.
- Optionally use server-sent or socket updates only if Sites support is verified and operationally simpler.

Polling is acceptable for one table of 2-8 phones. Correctness matters more than sub-second animation.

### Versioned state

Every table has a monotonically increasing `state_version`.

A mutation request includes:

```json
{
  "tableId": "...",
  "playerSession": "opaque-cookie-or-token",
  "expectedVersion": 42,
  "idempotencyKey": "client-generated-unique-value",
  "command": {
    "type": "raise_to",
    "amount": 120
  }
}
```

The server:

1. Authenticates the session and resolves role/player.
2. Begins a transaction.
3. Loads and locks or conditionally checks table version.
4. Returns a stale-state response if `expectedVersion` is not current.
5. Returns the original result if the idempotency key has already committed.
6. Runs the pure rules engine.
7. Appends event(s), updates snapshot, and increments version atomically.
8. Commits and returns the canonical next state.

Clients may optimistically animate a pressed button, but they must not optimistically alter official balances or pots.

## Data model

Names are illustrative; migrations should be explicit and reviewed.

### `tables`

- `id`
- `public_code_hash` or indexed normalized lookup representation
- `name`
- `status`
- `seat_count`
- `starting_stack`
- `small_blind`
- `big_blind`
- `state_version`
- `host_session_id`
- `dealer_seat`
- `current_hand_id`
- `created_at`, `updated_at`, `expires_at`

### `sessions`

- `id`
- `table_id`
- `player_id` nullable until joined
- `token_hash`
- `role_capabilities`
- `created_at`, `last_seen_at`, `revoked_at`

Store only a token hash server-side. Use an opaque high-entropy token in a secure, same-site, HTTP-only cookie when the runtime supports it. A short table code is never an authentication secret.

### `players`

- `id`
- `table_id`
- `display_name`
- `seat_number`
- `stack`
- `status` (`lobby`, `active`, `folded`, `all_in`, `sitting_out`, `left`)
- `joined_at`, `left_at`

### `hands`

- `id`
- `table_id`
- `hand_number`
- `dealer_seat`
- `street`
- `status`
- `current_actor_player_id`
- `current_bet`
- `minimum_raise_increment`
- `started_at`, `settled_at`
- optional serialized canonical hand snapshot where appropriate

### `hand_players`

- `hand_id`, `player_id`
- `starting_stack`
- `committed_total`
- `committed_street`
- `has_folded`
- `is_all_in`
- `has_acted_since_full_raise`
- `eligible_for_action`

### `pots`

- `id`
- `hand_id`
- `sequence`
- `amount`
- `eligible_player_ids` in normalized join table or reviewed serialization
- `settlement_status`

Pots may be derived from commitments during play and persisted at settlement. Avoid maintaining two conflicting calculations.

### `events`

- `id`
- `table_id`, `hand_id`
- `sequence`
- `state_version`
- `actor_player_id` nullable for automatic events
- `event_type`
- `payload`
- `idempotency_key` nullable for server events
- `created_at`

This append-only ledger is the source for visible history, auditing, recovery analysis, and deterministic test fixtures. Do not expose private tokens or server secrets in payloads.

### `snapshots`

Either keep the current canonical snapshot on related tables or persist periodic snapshots keyed by version. Events plus snapshots should support debugging without requiring replay from the beginning of a long game.

## Server command surface

Possible commands:

- `create_table`
- `join_table`
- `claim_seat`
- `change_display_name`
- `leave_table`
- `lock_lobby` / `unlock_lobby`
- `start_game`
- `start_next_hand`
- `advance_street`
- `check`, `call`, `bet_to`, `raise_to`, `fold`, `all_in`
- `select_pot_winners`
- `confirm_settlement`
- `pause_table` / `resume_table`
- `undo_last_action`
- `correct_stack`
- `sit_out` / `return_next_hand`
- `move_dealer`
- `change_blinds`
- `transfer_host`
- `cancel_hand`
- `end_game`

Do not expose a generic “update table” endpoint for privileged mutation. Specific commands are easier to authorize, validate, log, and test.

## Session and permission model

- Visitor may look up a joinable table by code.
- Player session may read its table and submit only permitted player commands.
- Acting permission is derived from canonical hand state, not client UI.
- Host session may submit documented administration commands.
- Dealer position never grants host permissions.
- Transfer host rotates the host capability through a deliberate server command.
- Removed/revoked sessions immediately lose mutation authority.

For a casual MVP, lobby privacy is based on unlisted links, expiring codes, locking, and host removal—not strong identity proof. Document this clearly.

## Security and abuse controls

- Normalize and rate-limit code lookup and join attempts.
- Use high-entropy internal IDs; do not expose sequential database IDs as credentials.
- Hash private tokens at rest.
- Validate every amount as an integer within the acting player's legal range.
- Escape display names and enforce length/character limits.
- Enforce CSRF protections appropriate to the session design.
- Keep secrets in Sites environment settings, never prompts, repositories, or `.openai/hosting.json`.
- Do not collect card information, payment information, or sensitive personal information.
- Expire abandoned tables and revoke sessions according to documented retention.

## Error contract

Return machine-readable error codes plus concise user messages:

- `TABLE_NOT_FOUND`
- `TABLE_LOCKED`
- `SEAT_TAKEN`
- `SESSION_REVOKED`
- `NOT_YOUR_TURN`
- `ILLEGAL_ACTION`
- `INVALID_AMOUNT`
- `STALE_STATE`
- `DUPLICATE_COMMAND`
- `HOST_ONLY`
- `INVALID_TRANSITION`
- `TABLE_ENDED`

On stale state, include or trigger retrieval of the current version. Do not expose stack traces or internal identifiers to clients.

## Observability

Track operational events without sensitive content:

- Table creation/start/end
- Join success/failure rate
- Command latency and failure codes
- Poll volume and errors
- Reconnect frequency
- Stale-command and duplicate-command counts
- Rule invariant failures
- Settlement corrections and undo frequency

Any invariant failure should stop further mutations for that table, preserve evidence, and present a recoverable paused state rather than guessing.

## Code-native UI enforcement

- Keep concept PNGs outside the application source/public asset path.
- Add a CI or build check rejecting references to files under concept folders.
- Allow only explicitly approved non-UI brand artifacts later, such as favicon/manifest icons.
- Render QR codes at runtime from data.
- Implement textures and geometry through CSS; provide a solid-color fallback.
- Use accessible inline icon components; do not export icons from concept images.

