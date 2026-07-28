# Green Felt Club Implementation Plan

Last updated: 2026-07-28

> The decision-complete execution contract for the compatibility gate and Milestones 2–4 is now maintained in `docs/MILESTONES_2_4_MASTER_PLAN.md`. It supersedes unresolved choices and illustrative contracts in older planning notes.

## Completed in this pass

- Initialized the Sites-compatible Vinext application while preserving the planning package.
- Implemented the Milestone 1 static, phone-first experience as live HTML, CSS, and React components.
- Added Start, Create Table, Host Lobby, Player Lobby, Gameplay, recent-action/history pull-down, and Host Controls.
- Added a clearly labeled local prototype-state switcher for host/player role, turn/status, connection, and lobby variants.
- Generalized SeatMap projection to every 2-8 seat count, keeping the local player at the six-o'clock plaque regardless of actual seat number; exposed review-only 2/4/6/8 lobby layouts without selecting a production preset policy.
- Added direct Player Lobby previews for open, locked, starting, reconnecting, removed, and closed/expired states, including state-specific copy, recovery paths, and disabled lobby controls.
- Wired the selected 2-8 seat count from Create Table through Host Lobby and Gameplay; Host Lobby anchors the host and Gameplay anchors the local viewer at six o'clock.
- Added representative static Gameplay variants for offline/reconnecting, sitting out, pending action, stale/rejected action, paused, and ended states without adding betting logic.
- Added modal dialog semantics, Escape/backdrop dismissal, focus trapping, and focus restoration to action history and Host Controls.
- Added starter-safe Worker ambient types for the optional future D1 binding without configuring a D1 resource.
- Ensured every prototype control, including compact text, state-switcher, QR-share, and host-control actions, has a 44px minimum hit target.
- Added a CSS-level short-viewport/keyboard mitigation that makes Start scrollable and top-aligned below 700px height; real-device keyboard testing remains outstanding.
- Added `viewport-fit=cover`, safe-area-aware dialog padding, compact 320×568 gameplay layout/scroll fallback, physical-seat accessible labels, modal background isolation, and lightweight source-level responsive/accessibility invariant checks.
- Changed the 2-8 seat picker to a four-column compact grid with 44px minimum widths, plus a regression invariant against the prior seven-column narrow layout.
- Built the felt, oval rails, plaques, borders, controls, and dealer marker in CSS; added a code-generated QR for the mock join URL.
- Added automated tests preventing documentation concept PNG references across deployable app, Worker, build, database, public, and root configuration surfaces; the preserved `docs/planning/` archive is intentionally excluded.
- Added focused Node tests for pure seat projection and lobby-state helpers, and ignored `*.tsbuildinfo` metadata.

## Explicitly deferred

- Private Sites compatibility deployment and all public deployment/access testing. The local probe implementation exists, but its deployed behavior remains unproven.
- D1, sessions, polling, real sharing, and concurrent seat claims.
- Server-authoritative commands and the poker rules engine.
- Deployed Sites compatibility validation, including server routes, D1, browser sessions, polling, and deployment workflow.
- Real-device keyboard and safe-area validation.

## Next work

1. Restore DNS reachability to the private Sites source remote (a fresh credential and bounded A/AAAA lookup still found no remote-host address), push the unchanged initial revision, then privately deploy the compatibility probe with `DB` and `COMPATIBILITY_PROBE_SECRET` configured by Sites.
2. Record deployed D1 transaction, cookie restoration, secrets, logs, polling/ETag, QR, deployment/version, and access findings in `docs/SITES_COMPATIBILITY.md`; do not alter access or run a public smoke test.
3. Continue into Milestone 2 only if the compatibility gate is green.
4. Implement and validate the pure rules engine as Milestone 3 after Milestone 2 passes.
5. Request explicit approval for the minimal data-free public anonymous-access smoke test before Milestone 4.
6. Continue into Milestone 4 only after that approved smoke test proves the intended anonymous join architecture.

## Resolved decisions

- Every table size from 2–8 is supported; 4/6/8 remain shortcuts only.
- Hosts choose seated player or administrative observer at creation.
- Joining auto-seats deterministically; players can switch to an open seat only while the lobby is open.
- Start requires at least two seated players; starting stacks require at least 20 big blinds.
- Opaque HTTP-only sessions and a separate private host recovery capability are used; authority never transfers automatically.
- Unfinished inactivity expiry is 24 hours and ended-history retention is seven days, enforced on access.
- No action timer is included. Host stalled-turn resolution is confirmed/logged Check when free or Fold when owed.
- Sit-out begins next hand. Every physical street is host-confirmed.
- Poker TDA 2024 Rule 47 governs cumulative short-all-in reopening; odd counters move clockwise from the dealer among eligible winners.
- Player Fold is unavailable when Check is free.
- Top-ups and ordinary latest-safe-action undo remain deferred to Milestone 5.

## Local validation

- Compatibility-probe local gate passed on 2026-07-28: `npm test` (including production build; 11 passing tests), `npm run lint`, `npx tsc --noEmit`, and `git diff --check`.
- The test suite confirms deployable source/configuration does not reference documentation concept images and that `public/` has no raster design assets.
- These local checks do not validate real-phone keyboard/safe-area behavior or a deployed Sites runtime; both remain required before the relevant milestones can be closed.
