# Beta Acceptance and Operations

Last updated: 2026-07-28

## Automated evidence complete

- `npm run verify:m5` uses fresh D1 state to prove host-only, CAS-versioned, idempotent and append-only administrative mutations; explicit confirmation; correction previews/reasons; requested/host-approved top-ups; pause/resume; undo; sit-out/remove/return; dealer/blind changes; cancel-to-hand-start; end summary; and rotated transfer/recovery authority.
- `npm run verify:m6` drives six isolated authenticated clients through 50 consecutive hands, checks every hand for counter conservation and six-client convergence, then proves conditional polling returns `304` for every client.
- Operational logs contain only the random table ID, command/event type, resulting version, event count, and invariant failure label. They never include names, stacks, cookies, CSRF values, session tokens, recovery capabilities, or runtime secrets. `invariant_paused` is emitted at error level for Sites log alerting/review.
- Unfinished tables expire after 24 hours on access. Ended tables and their cascaded sessions, players, events, and idempotency records are deleted after seven days on access. The app does not request monetary values, cards, payments, contact information, or persistent profiles; short correction/top-up reasons are user-entered table history and should contain no private information.
- Existing build, TypeScript, lint, source-reference, safe-area, reduced-motion, focus, dialog, target-size, and role/security checks remain release gates.

## Owner-run final acceptance

Private Sites version 7 is deployed at https://green-felt-club-compatibility.jetbooster91.chatgpt.site with custom owner-only access. It includes the Safari host-session restoration and share/notice fixes; the restored QR/copy control and automatic feedback dismissal passed Safari review. The automated regression and focused hotfix gates are green.

Use six portrait phones across the intended Safari/Chrome mix on the private deployment. Complete one normal game-night session of at least 50 hands, including one side pot, split pot, all-in physical runout, refresh during a turn, background/wake, pause/resume, undo, correction preview, top-up approval, sit-out/return, cancelled hand, host recovery, and final summary.

Record any disputed amount, stale screen, hidden control, safe-area/keyboard obstruction, recovery problem, or client version mismatch. Any unexplained counter discrepancy, authority failure, divergence, or critical accessibility issue blocks approval.

After the session, review Sites request/error logs for the table. Expected evidence is normal `gfc-command` activity with no `invariant_paused` error and runtime volume acceptable for the workspace. Keep access custom owner-only until the owner explicitly approves a separate access change. The owner’s successful device/game-night review is the remaining Milestone 6 gate.
