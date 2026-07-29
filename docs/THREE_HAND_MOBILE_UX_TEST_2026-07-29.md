# Three-Hand Mobile UX Test — 2026-07-29

## Outcome

The requested three Terra player tasks were created and run at a 390×844 mobile viewport. Goal mode was also tested. It preserved each tester's objective across automatic continuations, but it did not preserve the in-app browser tab or its player session. Reopening a locked table returned the join form and then rejected the player with `This table is not accepting players.`

Because the three remote player tasks could not remain connected long enough to finish the game, the coordinator completed a next-best three-hand test using one persistent browser turn with four independent origins. This exercised the real host UI and real authenticated player sessions. A separate six-client API fixture then completed 50 convergent hands.

## Setup

- Table: `Fallback Three Hands` (`KD35`)
- Players: Alex (host), Maya, Ben, Jo
- Starting stack: 600 each
- Blinds: 10 / 20
- Total counters: 2,400
- Requested player personas:
  - Maya: first-time casual player
  - Ben: experienced, efficiency-focused player
  - Jo: accessibility and resilience tester

The player tasks were assigned off-screen cards for three scripted hands. The product does not display cards or a board because play is physical/off-screen; the UI currently does not explain that model.

## Goal-mode result

Goal mode does **not** fix the observed testing failure. It keeps the task intent active, but the next continuation can still report `Existing tabs: none`. The app then lacks a player recovery path for a live, locked table. This is a combination of a test-environment limitation and a real product resilience gap:

- Test-environment limitation: separate Codex tasks did not retain their browser tabs across continuations, and same-origin `localhost` tabs shared the host cookie.
- Product gap: a player who loses or reloads the session cannot reclaim the existing seat in a locked live table.

A mechanically reliable future multi-agent test needs isolated persistent browser profiles. The product should independently support a durable player-session recovery link or token.

## Three-hand fallback log

| Hand | Key actions | Resulting stacks | Conservation |
| --- | --- | --- | --- |
| 1 | Jo folded; Alex called; Maya folded; Ben checked; flop confirmed; Alex bet to 80; Ben folded | Alex 630, Maya 590, Ben 580, Jo 600 | 2,400 |
| 2 | Alex moved all-in for 630; Maya, Ben, and Jo were host-resolved as folds | Alex 660, Maya 590, Ben 570, Jo 580 | 2,400 |
| 3 | Maya, Ben, and Jo folded; Alex was then required to make an unnecessary final check | Alex 670, Maya 590, Ben 570, Jo 570 | 2,400 |

The three hands settled correctly and preserved the total counter supply. The intended all-in side-pot/showdown scenario could not be reached through the stale player UIs, so this run does not constitute mobile visual acceptance of the new Showdown panel.

## Findings

### P0 — Player views can stop converging

After the host reached settled state `v23`, Maya eventually reached `v23`, but Ben remained at `v2` and Jo at `v3`, both still showing the lobby and starting stacks. During an earlier table, Maya's successful Call rendered in roughly 275 ms, then her table stopped changing for about 80 seconds while polling.

There is no visible stale-state, reconnecting, or retry indicator. A player cannot tell whether the action is legitimately waiting on someone else or their client is disconnected.

Evidence:

- `review/game-test/host-after-three-hands.jpg`
- `review/game-test/maya-stale-player-view.jpg`
- `review/game-test/ben-stale-player-view.jpg`
- `review/game-test/jo-stale-player-view.jpg`

### P0 — Player reload/re-entry has no live-game recovery path

When a retained tab disappeared or was reloaded, the join route no longer restored the player. Re-entering the same name returned `This table is not accepting players.` The landing page exposes host recovery, but no equivalent player recovery.

### P1 — Same-origin sessions collide during local multi-user testing

Opening every tester on `localhost` restored Alex's host session rather than presenting a player join form. Distinct origins (`localhost`, `127.0.0.1`, `0.0.0.0`, and the machine LAN address) allowed independent cookies, while additional loopback aliases timed out. This is primarily a harness limitation, but it makes repeatable local multiplayer QA difficult.

### P1 — A hand can require a meaningless last action

In Hand 3, every opponent folded, yet Alex still had to press Check before the uncontested hand settled. Once only one live player remains, settlement should occur automatically.

### P1 — Settled state leaks the previous current bet

The settled host screen showed `current bet 80`, then `630`, then `20` after Hands 1–3. The canonical hand was already settled, so this reads as stale betting state and conflicts with the displayed pot of 0.

### P1 — Table-creation validation is late and vague

- Starting stack 300 appeared accepted until submit, when native validation revealed an undocumented minimum of 400.
- An overlong table name returned generic `BAD_REQUEST` rather than identifying the field and limit.

### P2 — Mobile bottom-seat clipping

Maya's six-o'clock plaque was partly below the 390×844 viewport, requiring scrolling to read the complete local name and stack. Ben found the table legible in the initial lobby, so this appears state/content-height sensitive.

### P2 — Between-hand host controls are cluttered

The settled screen keeps disabled Fold, Check, Call, All In, amount, and Bet To controls visible beside Start Hand. Hiding the inactive betting dock would make the next valid action clearer.

### P2 — Disabled betting controls lack explanation

Maya understood Fold/Call/All In, but `Raise to` was disabled without explaining why. Disabled actions should expose a short reason when the rule is not obvious.

## Automated fallback evidence

`npm run verify:m6` passed after the manual run. Its authenticated six-client fixture completed 50 hands at canonical version 357, with convergence and counter conservation. This supports the engine/API path but does not invalidate the player-client stale-session findings.

## Recommended next work

1. Fix player polling/convergence and add an explicit reconnecting/stale-state presentation.
2. Add durable player-seat recovery for refresh, tab loss, and device wake during a locked game.
3. Automatically settle an uncontested hand as soon as only one live player remains.
4. Clear or hide `current bet` and the betting dock in settled/between-hand state.
5. Add inline create-table limits and field-specific validation messages.
6. Recheck the six-o'clock plaque at 390×844 across lobby, active-turn, waiting-turn, Showdown, and settled states.
7. After those fixes, repeat the three-person test with persistent isolated browser profiles and force a genuine side-pot Showdown before publishing.

## Local Showdown follow-up

A temporary local-only harness covered the last recommendation mechanically: isolated authenticated clients drove a real unequal-stack all-in hand, confirmed all physical streets, and left the host at a three-pot Showdown for UI inspection. It did not bypass command authorization. After the scenario passed, the temporary harness and package command were removed during release cleanup; the durable API fixtures retain the automated engine/server coverage.
