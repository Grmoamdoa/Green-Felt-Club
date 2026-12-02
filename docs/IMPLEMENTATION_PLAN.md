# Green Felt Club Implementation Plan

Last updated: 2026-08-04

> The decision-complete execution contract for the compatibility gate and Milestones 2–4 is now maintained in `docs/MILESTONES_2_4_MASTER_PLAN.md`. It supersedes unresolved choices and illustrative contracts in older planning notes.

## 2026-08-04 player gameplay framing and decision dock — local, unreleased

- Removed the nested authenticated gameplay shell from the branded join-page shell. `JoinClient` now owns either the unauthenticated join shell or the authenticated gameplay shell, never both, so the outer and title-header corner systems cannot overlap and authenticated players no longer retain the join-page brand above the live table.
- Replaced the four equal Fold/Check/Call/All In buttons and disconnected amount field with the preferred Concept 10 decision dock. Fold, Check, and amount-aware Call share the everyday-action row. The wager amount is a real numeric input that opens the mobile numeric keyboard and accepts direct entry, while bounded ± controls remain available for fine adjustment. Exact `Bet to`/`Raise to` copy and a visually separated All In control complete the dock.
- Generated documentation-only explorations `concepts/exploration/10-player-decision-dock.png` and `concepts/exploration/11-player-raise-composer.png`, then revised the selected direction as `concepts/exploration/12-player-decision-dock-revised.png`. Concept 12 removes the redundant second `YOUR TURN`/`X TO CALL` strip and visibly demonstrates editable number entry. Updated the concept index, UX contract, visual-system action guidance, and source invariants.
- Converted Concept 12 into the measured contract in `reference/player-decision-dock-contract.json` and documented the selection/evolution method in `docs/PLAYER_DECISION_DOCK_IMPLEMENTATION.md`. The exact production dock component was verified at 390×844 with a maximum 1.1px non-exempt geometry error, zero horizontal overflow, dominant surface colors matching the concept palette, and working direct/stepped amount entry. Branding remains excluded from gameplay.
- Local evidence: production build, lint, TypeScript, and focused UI tests pass. The exported production dock was independently measured at 390×844 (10px/370px/213px dock, 1.1px maximum non-exempt error, zero overflow), at 360×844 and 320×844 (single-column wager reflow, 44px All In minimum, zero overflow), and through server-legal enabled/disabled states and blank-to-retyped numeric entry. A lifecycle follow-up covers preserving temporary input during stable bounds and clamping stale values when bounds or wager legality changes, without an effect loop. The temporary verification route was removed after testing. An authenticated real-hand visual pass still requires a configured D1/secret runtime or the physical-phone environment; no deployment or access change was made.
- Added `app/browser-uuid.ts` for secure browser UUID v4 compatibility: callable native `globalThis.crypto.randomUUID` is preferred, and older runtimes use `crypto.getRandomValues` with explicit RFC 4122 version/variant bits. The create-flow injection seam remains intact; production browser idempotency callers use the helper, while `app/api/_lib/gfc.ts` remains on its separate Worker Web Crypto boundary. Focused tests cover missing-native fallback, UUID format/version/variant, native preference, and source-level caller routing.

## 2026-08-01 Create Table correction — deployed in Sites versions 12–13

- Reproduced the public Sites version 11 failure with a saved host session: the Start screen rendered first, then delayed `/state` restoration replaced an explicit Create screen. A valid production POST returned 201, while the reported table name `A Bachelor's Last Poker Night` was rejected before D1 with an opaque `BAD_REQUEST` because the client/server table-name contract was 24 characters but the UI had no matching limit.
- Added a current-screen restore guard, visible Create submission progress, duplicate-submit prevention, mobile-focused inline errors, robust network/non-JSON response handling, and same-key idempotent retry behavior for delayed or interrupted cellular requests. The component activity guard resets on every effect setup for React StrictMode, and successful responses fail closed if they omit the recovery capability.
- Raised table-name validation to 48 characters end-to-end while retaining 24-character host/player validation. Server errors now identify the invalid field and limit. Same-key create replays return the encrypted recovery capability needed after a lost first response.
- Added deterministic UI-flow regressions and fresh-D1 API coverage for the exact long name, over-limit field errors, delayed restoration, delayed response/duplicate taps, network failure, and recovery replay. Full build, lint, TypeScript, 57-test suite, and fresh-D1 M2/M4/M5/M6 gates pass.
- Published commit `96cc609f840654f207914775b857d79260d2e624` as Sites version 12 without changing public access, then published release-record commit `093a3641045f1cb1d9de102e0c4af4087e5d9516` as version 13. Production API and browser smokes created the exact reported table, observed the busy state, reached the correct 3-seat host lobby, found no console errors, and confirmed delayed restoration no longer replaces explicit Create navigation. The remaining release check is a physical-phone interrupted-request/retry pass over cellular data.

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

## Milestone 2 complete; Milestone 3 complete / GREEN

- Added the pure typed engine in `engine/` with one immutable `transition` entry point, integer-only counters, 2-8 physical seat/blind/action order, capped blinds with nominal bring-in, fold/check/call/bet/raise/all-in legality, full-raise and cumulative short-all-in reopening, street confirmation including all-in runouts, uncontested awards, derived pots/unmatched returns, complete showdown winner selection, clockwise odd-counter rotation, dealer rotation, and `INVARIANT_FAILED` rejection without repair.
- Added 18 focused Node fixtures in `tests/engine.test.mjs`; Node deliberately runs the TypeScript engine with `--experimental-strip-types`. The fixtures cover all supported seat counts, forced-blind all-in advancement, exact capped forced posts, capped calls, full and cumulative short raises, physical confirmation/all-in runouts, one-live-player progression, check/fold legality, folded contributions, main and multiple side pots, unmatched returns, uncontested awards, complete showdown selection, sparse-seat split/odd chips, dealer rotation, invariant failure, event schema/continuity, canonical numeric/seat corruption, malformed pending selections, and seeded generated deterministic legal paths with bet/raise diversity.
- Local evidence: `npm test` (build plus 33 tests, 32 passing and 1 intentionally skipped M2 integration test), `npm run lint`, `npx tsc --noEmit`, and `git diff --check` pass. Container-shape, nested-array, unknown-return, deterministic-return, settled-return, canonical numeric/seat, pending-winner, event/version, betting, pot, runout, and odd-chip regressions are included. Terra issued GREEN.

- Added explicit migration `drizzle/0001_milestone_2.sql` for tables, players, sessions, idempotency, events, and rate limits; the compatibility probe remains solely in `drizzle/0000_eminent_frank_castle.sql`.
- Added server-authoritative create, metadata lookup, join/lowest-seat claim, state polling/ETag, and dynamic join URL routes.
- Added opaque table-scoped cookies, hashed tokens and CSRF material, same-origin mutation checks, expiry-on-access, fixed-window lookup/join limiting, role checks, CAS version checks, lobby commands, event records, and idempotent command replay.
- The compact API matrix uses eight isolated jars and proves create/replay/mismatch, deterministic joins, refresh restoration, ETag `304`, role enforcement, lock/unlock, rename/leave, stale and duplicate commands, final-seat race artifact exclusion, host recovery, expiry-on-access, real join URLs, and limiter threshold/`Retry-After`.
- Added `npm run verify:m2`, which creates a fresh local D1 path, injects a temporary ignored runtime binding, starts the local runtime, runs the matrix with `GFC_BASE_URL`, and cleans the binding/runtime state. The real `/join/:code` receiver now performs lookup, join, cookie receipt, and authenticated lowest-seat confirmation.
- Sites version 3 from commit `0b71f27dab6f581dd64cf16c9a17af2eefbf12ed` passed Safari retest: player `/join/7GHY` restored `AUTHENTICATED PLAYER` after reload, and host table UWBJ restored canonical `FRIDAY NIGHT`, code, Alex at seat 1 with stack 1000, and `1 of 8 joined`. Production create/join/state requests reached D1; real join URL and QR were observed. Local fresh-D1 evidence covers backdated expiry, FKs, rate-limit threshold, and concurrency races; compatibility deployment covers D1 CAS/ETag/logging. Worker logs were secret-safe with no error-level events.
- Final local hardening also gives `sessions.token_hash` unique coverage, same-key concurrent command replay, and verifier cleanup that preserves pre-existing `.dev.vars` bytes/mode and waits for runtime termination. Three fresh-D1 matrix runs pass; the deployed mutation matrix remains pending owner authentication.

## Milestone 4 complete / GREEN

- The explicitly approved data-free public anonymous smoke passed at temporary access revision 2 (`GET /` 200; anonymous lookup of `ZZZZ` 404 `TABLE_NOT_FOUND`; no table/user data created); access was restored immediately at revision 3 to custom owner-only, one allowed user, no groups.
- Terra marked M4 GREEN. Seven fresh-D1 authenticated fixtures cover four-client repeated-hand convergence/refresh, duplicate/stale and different-key CAS, physical all-in runout, winner validation/atomic side-pot settlement, invariant replay, observer resolution, and the canonical `host_resolve_actor` Check/Fold boundary.
- Pure engine gameplay commands are now server-authoritative through the authenticated D1 adapter. Accepted gameplay writes CAS the table snapshot, projected stacks, contiguous events, and idempotency response in one batch; duplicate/stale handling is preserved, hand-local counters reconcile to global version/sequence, and invariant failures atomically pause the table.
- The authenticated join experience now polls canonical state with ETags, lifecycle-aware cadence, visibility/focus/pageshow/online wake, and real player Fold/Check/Call actions. `npm run verify:m4` proves four isolated clients complete two repeated hands with convergence and host-only physical-street confirmation.

## Milestone 5 complete; Milestone 6 automated gate complete

- Added canonical host controls for pause/resume, latest-safe-action undo, reviewed stack correction, requested/host-approved top-ups, sit-out/remove/return, dealer/blind changes, cancel-to-hand-start, final summary, host transfer, private recovery-key rotation, and paused-session recovery.
- Every accepted management mutation uses the existing host/session boundary, expected-version CAS, idempotency record, canonical snapshot/player batch, and append-only event log. Irreversible authority rotations clear the undo boundary and invalidate former recovery keys.
- Added seven-day ended-table deletion on access, secret-safe structured operational logging, error-level invariant events, and one six-client/50-hand fresh-D1 beta fixture with convergence, conservation, and conditional-polling evidence.
- The exact remaining acceptance work is maintained in `docs/BETA_ACCEPTANCE.md`; physical phone/game-night testing and owner approval cannot be automated.

## Next work

- 2026-08-04: Run the revised Concept 10 player dock through an authenticated physical-phone hand at 390×844-class dimensions. Exercise free Check, owed Call, direct numeric wager entry, ± fine adjustment, minimum/maximum target validation, All In, stale-command feedback, and bottom browser-chrome clearance. Incorporate owner visual feedback, then publish only with explicit approval.

- 2026-08-01: The Create Table correction is deployed in the current Sites version 13 and verified in production for delayed saved-session restoration, the exact long table name, visible submitting state, successful 3-seat lobby creation, and error-free browser execution. A physical-phone cellular interruption/retry check remains; continue the pre-existing latency/convergence correction afterward.

- 2026-07-29: Completed a production latency audit of the multiplayer action pipeline. The latest 100 deployed conditional state requests all returned `200` instead of `304`; their median Worker wall time was 651 ms, p90 was 686 ms, and median CPU time was only 4 ms. The deployed clients send weak validators such as `W/"v17"`, while the state route exact-compares them with a strong `"v17"` tag, so unchanged polls unnecessarily rebuild and return the full snapshot. The visible-gameplay timer also starts its 1,000 ms delay only after each request finishes, making the effective median refresh cycle about 1.65 seconds before a changed response is processed. A normal accepted gameplay command currently crosses D1 about eleven times in sequence (expiry/retention, session and player validation, last-seen write, idempotency, table, players, event sequence/history, then the atomic write batch). Next: implement a narrow polling fast path—standards-compliant weak ETag matching, D1 batching for the existing independent reads without changing CAS/security semantics, and start-to-start poll scheduling—then measure the same production percentiles before considering a shorter gameplay interval or a higher-risk realtime transport. Run the full multiplayer/regression gate and publish only with explicit owner approval.

- 2026-07-29: Completed the pre-release cleanup pass. The temporary Showdown harness was used successfully and then removed from the package; the shipped client no longer contains the unreachable prototype player-lobby/gameplay branch, mock actions, state switcher, preview controls, fake Edit Settings action, or developer-facing version/canonical-balance copy. The production start, create, host lobby, player join, gameplay, recovery, host administration, and Showdown paths remain. The table-code input is now exactly four characters. Focused TypeScript, lint, and UI/state tests pass. The harness run itself reached a real unequal-stack three-pot Showdown at 390×844 and exposed one remaining workflow inefficiency: after confirming a side-pot winner, the panel returns to Main Pot instead of advancing to the next unresolved pot. Next: complete the full build/regression gate, owner phone smoke, then publish only with explicit approval.

- 2026-07-29: Completed the coordinated three-player mobile UX exercise and documented it in `docs/THREE_HAND_MOBILE_UX_TEST_2026-07-29.md`. Goal mode preserved tester intent but not retained browser tabs or player sessions, so three remote Terra testers could not finish live play. A four-origin fallback completed three real host-UI hands with all 2,400 counters conserved, and the six-client/50-hand Milestone 6 verifier passed. Highest-priority findings are non-converging player views, no player recovery after refresh/tab loss in a locked game, an unnecessary final action after all opponents fold, stale `current bet` text after settlement, and mobile bottom-seat clipping. Next: fix convergence and player recovery first, then repeat the physical/mobile test with persistent isolated browser profiles and a genuine side-pot Showdown before publishing.

- 2026-07-29: Rebuilt the Showdown panel around a measured concept-layout contract after the decorative match still failed to preserve the design's information zones. The pot ledger now always reserves adjacent Main Pot and Side Pot positions (showing `None` when no side pot exists and horizontally accommodating additional side pots); current stacks are labeled within player rows; resulting stacks are labeled in a separate outcome zone; and confirm/progress remain isolated below. Normalized concept widths are encoded and regression-asserted (`74%` ledger, full inner-width player/action controls), with a three-pot fixture proving distinct Main/Side Pot labels. The real 390×844 panel measures 362px wide with a 235px ledger and 318px row/action zones, with body width fixed at 390px. Next: owner visual approval, then publish and physical-phone verification.

- 2026-07-29: Corrected the Showdown implementation after visual review showed that the first pass changed the concept's structure and control language. The production panel now follows concept 09 directly: dark gold-outlined player rows, gold radio selection, unchanged current stacks in each row, centered resulting-total plaques, ivory `Confirm [Pot]` control, and bottom pot progress. The sole server-required follow-on state reuses the same control position as `Settle hand` after every pot is recorded. Next: repeat the real-hand 390×844 visual comparison, then obtain owner approval before publishing.

- 2026-07-29: Implemented the preferred Showdown settlement sheet directly from concept 09. The host now records winners pot by pot with full-width eligible-player rows, sees resulting total stacks (including recorded pots, unmatched returns, split pots, and odd counters), and receives a distinct final settlement action only after every pot is recorded. The normal action dock is removed during Showdown so the table flows directly into the framed settlement surface. A real two-session all-in hand was exercised at a 390×844 viewport with zero horizontal overflow; focused settlement, build, lint, TypeScript, and engine regression checks are the release gate. Next: obtain owner approval to publish, then repeat the Showdown path on a physical host phone.

- 2026-07-29: Revised the preferred Showdown settlement-sheet concept so the selected-winner preview communicates the resulting stack (`MAYA 1240`) rather than only the incoming award (`MAYA +460`). Saved the non-destructive revision as `concepts/exploration/09-showdown-settlement-sheet-total-stack.png`. Next: use this resulting-stack convention when implementing settlement previews.

- 2026-07-29: Generated two high-fidelity Showdown explorations from the approved gameplay language and the current compressed winner-selection screenshot: `concepts/exploration/07-showdown-settlement-sheet.png` uses a pot-by-pot settlement sheet with full-width eligible-player rows, while `concepts/exploration/08-showdown-felt-selection.png` selects winners directly on the table and anchors a split-award preview below. Next: choose one direction or combine their strongest elements before implementing the canonical Showdown surface.

- 2026-07-29: Reworked and published the non-host gameplay surface as Sites version 10 after annotated device screenshots exposed overflow and disconnected controls. Active-hand controls and between-hand top-up controls are mutually exclusive; the player screen scrolls instead of clipping; its table header is simplified; the four actions share one row; plaques are half-size on phone; and the table map is width-driven with a square aspect ratio, preventing vertical stretch when controls change. Build, lint, TypeScript, and focused UI checks pass. Next: repeat the annotated mobile path on a physical player phone.

- 2026-07-28: Corrected and published the player table layout as Sites version 9 after device testing found that the inherited host gameplay grid collapsed the player table row. The player now uses a table-first grid with a guaranteed responsive table height; its plaques are stable-width, non-disabled display elements so names and stacks stay aligned and fully visible. Next: confirm the corrected player table on a physical phone as part of the existing game-night acceptance run.

- 2026-07-28: Device testing identified two player-facing gameplay presentation gaps. The authenticated player receiver currently renders only the compact action card rather than the canonical seat map/names, and the host table's live pot reads derived showdown pots (which are intentionally empty while betting) instead of current hand commitments. Next implementation work is to add the canonical table projection to the player receiver and derive the live displayed pot from active hand commitments; retain derived pots for showdown/side-pot settlement. Confirm the player sees a waiting-table state immediately after Start game, player action controls only during an active hand and on that player's turn, and the between-hand top-up request after Start game but before Start hand.
- 2026-07-28: Completed and published the gameplay presentation correction as Sites version 8. Every authenticated player now sees the canonical projected seat map with names, stacks, local/dealer/action state, and the live pot. During betting the pot sums hand commitments; at showdown it uses derived pots. The player receives a waiting-table state as soon as the host starts the game, while wagering controls remain turn-scoped and top-up requests remain between hands. Build, lint, TypeScript, and focused UI regression evidence pass. Next: verify this flow with multiple physical player devices in the existing game-night acceptance run.

1. Use the public deployment for multi-device testing; signed-out access is verified and testers do not need ChatGPT accounts.
2. The owner performs the real-device/game-night checklist in `docs/BETA_ACCEPTANCE.md` and gives final acceptance.

## Share-link and notice fix

- Restored and recovered host sessions now rebuild the absolute `/join/CODE` URL, restoring both the QR code and clipboard action.
- The button is labeled `Copy join link`, is disabled until a URL exists, and reports clipboard failure instead of claiming success.
- Copy confirmations dismiss automatically after three seconds, include an accessible manual dismiss button, and appear at the top of the viewport so they do not cover Start Game.
- The fix is deployed in Sites version 7 from commit `e570dc12be930703dc54189f8881809ac4707ca6`. Safari confirmed the restored QR and Copy Join Link control, successful clipboard feedback, manual dismissal, automatic dismissal after three seconds, and an unobstructed Start Game button.
- Ongoing testing access is public at revision 4. After policy propagation, signed-out `GET /` returned 200 and an unknown table lookup returned 404 `TABLE_NOT_FOUND` without a ChatGPT sign-in gate.

## Safari restoration hotfix

- Production Safari diagnostics found a deterministic client render crash after delayed host-session restoration: a `playing` table with no active hand dereferenced `hand.currentBet` while calculating betting bounds.
- The betting-bound calculation now explicitly supports the valid between-hand `hand: null` state and defaults its disabled amount control to the configured big blind.
- A focused regression covers restored canonical tables without an active hand. Build, 34 focused tests, lint, TypeScript, the seven-fixture Milestone 4 matrix, and the three-fixture Milestone 5 matrix pass locally.
- The fix is deployed privately in Sites version 6 from commit `c4daa09f23c6c206258754171ef14e0936da6fe0`. The same Safari session was reloaded after clearing its console; the restored between-hand table remained rendered with Start Hand available and no new console errors.

## Milestone 5–6 release complete

- The complete regression gate passed on 2026-07-28: production build, lint, TypeScript, 33 focused tests, the Milestone 2 API matrix, seven Milestone 4 fixtures, three Milestone 5 fixtures, and the six-client/50-hand Milestone 6 fixture.
- Commit `41e0078fe692300da1754a962f34d5fade91cf17` was already present on the configured source branch and saved as Sites version 5. Version 5 is now deployed successfully at the owner-only production URL.
- Post-deployment inspection confirms custom access revision 3, one allowed owner, no groups, and no recent error-level Worker events. Access was not changed.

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
- Top-ups require a player request and explicit host approval between hands; undo is limited to the latest safe reversible mutation.

## Local validation

- Compatibility-probe local gate passed on 2026-07-28: `npm test` (including production build; 11 passing tests), `npm run lint`, `npx tsc --noEmit`, and `git diff --check`.
- The test suite confirms deployable source/configuration does not reference documentation concept images and that `public/` has no raster design assets.
- These local checks do not validate real-phone keyboard/safe-area behavior or a deployed Sites runtime; both remain required before the relevant milestones can be closed.
