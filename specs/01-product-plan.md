# Product Plan

## Product statement

Green Felt Club replaces physical poker chips with synchronized phone controls while leaving the social, tactile parts of poker intact. People sit together, deal a physical deck, conceal their own cards, speak normally, and use their phones only for chip-related actions and shared table state.

## Primary user problem

A group wants to play poker but has a deck and no chips. Generic counters and calculators do not understand turn order, legal raises, committed bets, folds, main pots, side pots, split pots, or recovery after mistakes. Green Felt Club supplies that missing table infrastructure without turning the game into remote online poker.

## Product priorities

1. **Correctness and trust.** Every virtual chip must be attributable to a stack, committed bet, pot, award, rebuy, or correction.
2. **Fast table interaction.** Routine actions should take one or two taps and never slow down physical play.
3. **Shared clarity.** Every phone should show the same hand number, pot, stacks, turn, and latest action.
4. **Recovery.** Refreshes, sleeping phones, weak Wi-Fi, accidental taps, and host corrections must not destroy the game.
5. **Accessibility.** Important information must not depend on color, animation, or tiny text.
6. **Visual personality.** Green Felt Club should feel like a classic poker room after the first five priorities are satisfied.

## Target occasion

- One physical table
- 2-8 seated players, with 4/6/8 quick presets
- Each participant has a modern phone browser
- Casual no-limit Texas Hold'em cash-game structure using valueless counters
- One participant creates the table and acts as host
- Sessions last approximately one game night rather than indefinitely

## MVP capabilities

### Table creation and joining

- Create a table with name, starting stack, blinds, and seat count.
- Generate a short table code, shareable URL, and QR code.
- Join without a permanent account by entering a display name.
- Select or receive an open seat.
- Restore the player and seat through a private browser session token.
- Lock/unlock the lobby and start the game.

### Table and hand management

- Rotate dealer button between hands.
- Handle heads-up and multi-player blind placement correctly.
- Post blinds automatically.
- Track betting round, acting player, current bet, minimum legal raise, committed amounts, and stacks.
- Offer only legal check, call, bet, raise, fold, and all-in actions.
- Automatically advance action and detect the end of a betting round.
- Allow the host to advance physical-card streets when required by the chosen interaction model.
- Construct main and side pots and preserve eligibility.
- Automatically award uncontested pots.
- Let the host select winner(s) for each pot at showdown.
- Preview and confirm distribution before committing it.
- Begin the next hand with updated stacks and dealer position.

### Transparency and recovery

- Show the latest table action in the gameplay header.
- Open a complete hand-action history from that header.
- Record blinds, bets, folds, awards, corrections, pauses, and undos.
- Prevent duplicate submissions.
- Reject actions based on stale state and refresh the client.
- Restore a disconnected player to their current seat and state.
- Provide host controls for pause, undo, stack correction, player management, blinds, dealer position, cancel hand, and end game.
- Log every host correction visibly.

## Explicitly out of scope for MVP

- Digital card dealing, hole-card entry, board-card entry, or card graphics
- Hand evaluation, odds, advice, or strategy assistance
- Remote poker between people who are not together
- Video, voice, or text chat
- Public matchmaking, friends, profiles, leaderboards, or social feeds
- Payments, cash values, debt calculation, buy-in collection, deposits, withdrawals, or settlement
- Multiple poker variants
- Tournament structures, scheduled blind levels, or tournament payouts
- Native iOS or Android applications
- Spectator broadcast or dedicated tablet display
- Elaborate chip animations or image-based UI assets
- Detailed long-term statistics

## Non-negotiable front-end constraint

The approved concept PNGs are documentation only. The production interface must not depend on raster image assets for its visual design.

- Do not use the concept images as backgrounds, flattened screens, sprites, texture crops, buttons, plaques, rails, or decorative overlays.
- Build the felt field, oval rail, borders, corner treatments, shadows, panels, and buttons with HTML and CSS.
- Render all names, amounts, statuses, and history as live accessible text.
- Generate QR codes from the active join URL in code; never use the placeholder QR shown in a concept.
- Use Unicode/CSS shapes or a small code-native SVG/icon component for suits, arrows, close controls, settings, locks, and dealer markers.
- Prefer system or properly licensed web typography. Do not rasterize headings.
- The application must remain usable when decorative styling is removed or fails to load.

## Core experience

### Before play

1. Host creates a table.
2. Site returns a link, code, and QR code.
3. Players join, name themselves, and choose seats.
4. Host verifies players and settings, locks the lobby if desired, and starts.

### During each hand

1. Server advances the dealer and posts blinds.
2. Physical cards are dealt at the table.
3. The acting player receives large legal-action controls.
4. Server validates and records the action.
5. All phones update to the same new state.
6. Betting continues until the hand ends or showdown is reached.

### At showdown

1. The application displays each pot and its eligible players.
2. The host selects winner(s) for each pot.
3. The application previews exact awards, including remainder chips.
4. Host confirms.
5. Awards enter the immutable action ledger and stacks update.
6. Table enters the between-hands state.

## Success criteria

- Six players can join without permanent accounts.
- A table can complete at least 50 consecutive hands without being recreated.
- Every accepted action produces the same table state on every client.
- Refreshing a phone restores the correct player and seat.
- Illegal, duplicated, and stale actions cannot alter official state.
- Multiple simultaneous all-ins create and distribute correct side pots.
- The host can recover from a mistaken action without editing the database manually.
- Every host correction is visible in history.
- Routine actions require no more than two or three taps.
- A normal gameplay view requires no scrolling on supported portrait phones.
- No UI element is obscured by browser chrome or device safe areas.

## Product risks

| Risk | Consequence | Mitigation |
| --- | --- | --- |
| Incorrect raise or side-pot rules | Loss of trust | Pure rules engine, exhaustive fixtures, ledger invariants |
| Clients diverge | Players see different stacks | Server authority, monotonically versioned state, stale-command rejection |
| Weak connectivity | Table stalls | Fast polling fallback, optimistic feedback without optimistic balance mutation, reconnect flow |
| Host makes a mistake | Game cannot continue | Logged undo/correction workflows and preview-before-commit |
| Phone UI is too decorative | Slow or error-prone actions | Large controls, stable plaques, accessibility review, game-night testing |
| Join codes are guessed | Unwanted player enters | Expiring codes, lobby lock, host removal, private session credentials |
| Product drifts toward gambling settlement | Policy and safety risk | Valueless counters only; no money, debt, payment, or financial transaction features |
