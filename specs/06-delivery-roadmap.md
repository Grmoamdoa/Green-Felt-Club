# Delivery Roadmap

## Delivery strategy

Prove platform compatibility and rule correctness before investing heavily in polish. Each milestone ends with a working, reviewable state and explicit exit criteria.

## Milestone 0 — Decisions and Sites spike

### Work

- Resolve the open decisions in `PROJECT_STATUS.md` that affect rules or data.
- Create a minimal Sites project.
- Verify server routes, D1, session persistence, public sharing, environment secrets, logs, and deploy/version workflow.
- Test several phones polling one shared row/version.
- Confirm the code-native QR and icon approach builds.
- Record runtime/usage constraints that affect table expiration and polling.

### Exit criteria

- A deployed test Site lets several browsers update/read shared versioned state.
- Refresh restores an opaque session.
- Deployment and rollback workflow is understood.
- No unresolved Sites limitation blocks the proposed architecture.

## Milestone 1 — Static phone experience

### Work

- Establish design tokens and code-native Green Felt components.
- Implement Start, Create Table, Host Lobby, Player Lobby, Gameplay, recent-action header, action history, and Host Controls using mocked state.
- Implement responsive seat positioning for 2-8 players with viewer at six o'clock.
- Implement safe areas, reduced motion, focus, long names, and large values.
- Add an automated check that concept PNGs are not referenced by production source.

### Exit criteria

- All approved concept states are represented as live HTML/CSS components.
- UI loads with zero raster design assets.
- Gameplay fits supported portrait phones without normal scrolling.
- Keyboard and safe-area behavior are verified on real devices.

## Milestone 2 — Tables, sessions, and lobby

### Work

- Create D1 schema and explicit migrations.
- Implement create, code lookup, join, seat claim, rename, leave, lock, and start transitions.
- Implement player and host credentials.
- Implement polling/version retrieval.
- Generate real QR codes from join URLs.
- Handle concurrent seat claims and expired/locked tables.

### Exit criteria

- Eight isolated clients can join one table.
- Refresh restores every seat.
- Host-only actions cannot be invoked by players.
- Simultaneous seat claims resolve deterministically.
- Lobby transitions correctly replace Waiting for Host with Gameplay.

## Milestone 3 — Pure rules engine

### Work

- Implement table/hand domain types independent of storage/UI.
- Implement dealer/blinds, actor selection, legal actions, betting rounds, all-ins, street completion, pots, and settlement.
- Add unit, property, and regression tests.
- Add invariant checks to every transition.

### Exit criteria

- All fixtures in `05-poker-rules-and-testing.md` pass.
- Random legal sequences preserve all invariants.
- Engine produces deterministic events and next-state output.
- No networking or database code exists inside the engine.

## Milestone 4 — Multiplayer gameplay vertical slice

### Work

- Connect authenticated, versioned, idempotent commands to the rules engine.
- Render server-returned legal actions.
- Implement recent action/history from committed events.
- Implement physical-street advance/acknowledgment model.
- Implement showdown selection and atomic settlement.
- Implement reconnect during all hand states.

### Exit criteria

- Four or more clients complete repeated hands.
- Duplicate/stale requests cannot double-apply an action.
- All clients converge after every command.
- Main and side pots settle correctly.
- Refresh during a turn does not lose action authority or state.

## Milestone 5 — Host recovery and game management

### Work

- Pause/resume
- Reversible latest-action undo
- Stack correction with reason and preview
- Player sit-out/remove/return
- Dealer/blind changes between hands
- Cancel hand
- End game and summary
- Host transfer/recovery behavior

### Exit criteria

- Every administrative mutation is authorized, versioned, and logged.
- Dangerous operations require confirmation.
- Cancel restores the reviewed hand-start state.
- Host disconnect has a documented recoverable outcome.

## Milestone 6 — Hardening and beta

### Work

- Accessibility audit
- Mobile browser/device testing
- Load/usage observation for realistic polling
- Privacy, retention, and error-copy review
- Game-night acceptance tests
- Sites access and public-sharing review
- Production analytics and invariant alerting

### Exit criteria

- Six players complete at least 50 consecutive hands.
- No chip discrepancy or unrecoverable divergence occurs.
- Critical accessibility and security checks pass.
- Runtime use stays within acceptable Sites limits.
- Owner reviews and deploys an approved saved version.

## Priority backlog

### P0 — Required for first playable release

- Sites compatibility spike
- Code-native visual component system
- Create/join/session restore
- Host/player lobby roles
- Seat selection and concurrency
- Server-authoritative versioned state
- No-limit Hold'em rules engine
- Legal betting controls
- Main/side pots
- Manual showdown winner selection
- Recent action and complete hand history
- Polling/reconnect
- Pause, undo latest safe action, stack correction
- End game
- Automated rule and integration tests
- No-image-asset enforcement

### P1 — Strong beta improvements

- Sit out/return next hand
- Host transfer/recovery refinement
- Rebuy/top-up between hands if approved
- Better share sheet and QR experience
- Optional sounds/haptics
- Hand result summary
- Table expiration/reopen flow
- Improved operational analytics
- Saved preferences such as sound and default stack/blinds

### P2 — Later possibilities

- Optional Sign in with ChatGPT and persistent profile
- Blind timer
- Session statistics
- Additional poker variants
- Tournament mode
- Installable PWA refinements
- Custom themes that preserve accessibility

## Release blockers

- Any unexplained chip conservation failure
- Incorrect side-pot eligibility or award
- Ability for a player to invoke host or another player's action
- Duplicate command applying twice
- Refresh losing or duplicating a player/seat
- Clients remaining on divergent official versions
- Critical control hidden by phone safe area/browser chrome
- Production UI depending on concept PNGs or other raster design assets
- App handling real-money settlement or financial transactions

## Definition of done for a feature

- Behavior and permissions documented
- Server validation implemented
- Loading, empty, stale, rejected, offline, and reconnect states handled
- Action logged when it mutates official state
- Unit/integration/E2E coverage proportional to risk
- Accessible labels, focus, contrast, and target sizes reviewed
- Supported phone viewports verified
- No new raster UI dependency
- `PROJECT_STATUS.md` updated with completion and next work

