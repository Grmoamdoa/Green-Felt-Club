# UX State and Flow Specification

## Governing rule

The concept images depict moments, not permanent screens. Rendering is determined by server state, session role, seat status, connection status, and pending commands. When this document conflicts with an illustrative name, value, count, or message in a concept image, this document governs behavior.

## Roles and concepts

| Concept | Meaning |
| --- | --- |
| Visitor | Has opened the Site but has not joined a table |
| Host | Holds table-administration authority; may also occupy a seat |
| Player | Has a valid table session and may be seated or observing the lobby |
| Seated player | Has a seat and stack; eligible to participate when not sitting out |
| Sitting-out player | Retains identity/seat but is excluded from new hands |
| Dealer button | Poker position that rotates; it does not grant host permissions |
| Acting player | The only player currently allowed to submit a betting action |

## Top-level table states

```text
draft
  -> lobby_open
  -> lobby_locked
  -> starting
  -> active
  -> paused
  -> ended
  -> expired
```

The active table contains a separate hand state:

```text
between_hands
  -> posting_blinds
  -> betting_preflop
  -> awaiting_flop
  -> betting_flop
  -> awaiting_turn
  -> betting_turn
  -> awaiting_river
  -> betting_river
  -> showdown
  -> settlement_preview
  -> settled
  -> between_hands
```

An uncontested hand may transition from any betting street directly to `settled` after automatic award.

## Route and screen inventory

| Route/view | Primary role | Purpose |
| --- | --- | --- |
| Start | Visitor | Create a table or enter a table code |
| Create Table | Prospective host | Configure table defaults |
| Host Lobby | Host | Share, manage seats, lock, edit, and start |
| Player Lobby | Player | Confirm name/seat and wait for host |
| Gameplay | Seated participant | Observe shared state and act when eligible |
| Settlement | Host, visible to all | Select winners, preview, and confirm awards |
| Between Hands | All | Review result and prepare next hand |
| Game Summary | All | Final stacks, history access, leave/restart |

Overlays are stateful components, not routes unless implementation constraints require otherwise:

- Action-history pull-down
- Player menu
- Host controls
- Raise amount panel
- Winner selection
- Pot-award preview
- Stack correction
- Player management
- Confirmation dialog
- Reconnecting/offline status

## Screen behavior

### Start

**Static elements:** Green Felt Club identity, product description, Create Table, join-code controls, How It Works.

**Dynamic states:**

- Join code empty: Join action disabled or code entry collapsed until requested.
- Join code partial: accept normalized uppercase characters; keep Join disabled.
- Join code valid format: enable Join.
- Looking up: disable repeated submission and show progress.
- Not found/expired/locked: show an inline error without losing the typed code.
- Existing session: offer Rejoin Table before create/join actions.

### Create Table

Fields: table name, starting stack, small blind, big blind, seat count, host name.

Validation:

- Table name and host name are required after trimming.
- Starting stack and blinds must be positive integers.
- Big blind must be at least the small blind.
- Starting stack must be large enough for the chosen blinds; initial recommendation: at least 20 big blinds.
- Seat count must be within the supported 2-8 range or a chosen preset.

Submitting creates a draft exactly once. Duplicate taps must not create duplicate tables.

### Host Lobby

Visible when the current session is host and table state is `lobby_open` or `lobby_locked`.

Dynamic elements:

- Table code and generated QR represent the live join URL.
- Seat plaques update as players join, leave, reconnect, or move.
- Count is computed from active joined sessions.
- Lock Table toggles to Unlock Table when locked.
- Start Game is enabled only when minimum-player and seat-readiness rules pass.
- Starting disables lobby mutation and changes the primary action to Starting Game.
- If start fails, return to the previous lobby state and show the error.

Host actions must not silently move or remove a player. Confirmation and action-history entries are required where the change affects an established seat.

### Player Lobby

Visible after a non-host joins and before `table.status = active`.

The “Waiting for Host” panel is conditional:

| State | Primary message | Controls |
| --- | --- | --- |
| `lobby_open` | Waiting for Host | Name edit, change seat, leave |
| `lobby_locked` | Table Locked — Waiting for Host | Leave; seat changes disabled unless host permits |
| `starting` | Starting Game | All mutation disabled |
| `active` | Lobby unmounts; Gameplay renders | Gameplay controls |
| disconnected | Reconnecting | Local controls disabled until resynchronized |
| removed | Removed from Table | Return to Start |
| expired/ended | Table Closed | Return to Start or view permitted summary |

The selected seat is visually distinct and also labeled “You”; color alone is insufficient.

### Gameplay

Every player sees the same table version, but the seat map rotates so the viewer is anchored at six o'clock. Host status does not affect seat position.

Persistent areas:

- Recent-action header button
- Dealer marker and hand number
- Oval rail and seat plaques
- Central pot display
- Local-player plaque
- Lower status/action region

Dynamic lower region:

| Player/hand state | Display |
| --- | --- |
| Acting and connected | Legal action controls |
| Not acting | “Waiting for {name}” or concise turn status |
| Folded | Folded; observe hand |
| All-in | All In; observe hand |
| Sitting out | Sitting Out; rejoin-next-hand control when allowed |
| Paused | Table Paused overlay |
| Command pending | Submitted action and progress; prevent duplicate input |
| Stale/rejected | Refresh state, explain rejection, restore legal controls |
| Reconnecting | Disable actions until canonical state arrives |

Player plaques always keep identity and stack visible. Do not replace plaque contents with transient action text. The latest global action belongs in the recent-action header and complete history.

When acting, the lower decision dock follows these interaction rules:

- Fold, Check, and Call occupy one stable everyday-action row; Call includes the exact owed amount and server legality determines which actions are enabled.
- Bet/Raise uses exact target copy and a real numeric input that accepts direct mobile-keyboard entry. Bounded ± controls are optional fine adjustments, not the only input method.
- Direct and stepped values remain bounded by the current legal minimum and player's maximum target; the server remains authoritative for final legality.
- All In is separate from the everyday action row and includes the remaining stack, reducing accidental taps without hiding the legal action.
- The authenticated gameplay view owns one screen shell. Join branding and its outer frame unmount before the live table renders.

### Recent action and history

- Header shows the most recently committed action, not an optimistic local action.
- Tapping anywhere in the header opens the history pull-down.
- Chevron rotates or otherwise reflects open/closed state.
- New action receives a restrained flash; respect reduced-motion settings.
- History is newest-first in the panel and chronologically reconstructable.
- Include automatic events, host corrections, undos, pauses, awards, joins/leaves when relevant, and hand boundaries.
- Opening history never changes game state or blocks server synchronization.

### Host controls

The host menu is available through a small, consistent control separate from the dealer marker.

| Control | Availability | Safety behavior |
| --- | --- | --- |
| Pause table | Active table | Immediate, logged; changes to Resume |
| Undo last action | When safe undo point exists | Preview consequences and confirm |
| Manage players | Lobby/between hands; limited mid-hand | Confirm disruptive actions |
| Correct a stack | Paused or between hands recommended | Require reason; preview; log delta |
| Change blinds | Between hands | Applies next hand unless explicitly overridden |
| Move dealer | Between hands | Preview next blind positions |
| Cancel hand | Active hand | Destructive confirmation; restore from hand-start snapshot |
| End game | Any non-ended table | Destructive confirmation and final summary |

Danger actions are burgundy, separated, and never placed where a routine tap is likely.

### Showdown and settlement

- Display each pot separately with amount and eligible players.
- The host selects one or more winners for each pot.
- Reject selection of an ineligible or folded player.
- Preview exact awards before confirmation.
- Explain any odd remainder chip.
- All players see settlement preview; only host confirms.
- Once confirmed, settlement is a committed ledger event. Further correction uses an explicit correction workflow rather than silently rewriting history.

## Joining, identity, and recovery

1. A table code locates a table; it is not a player credential.
2. A successful join creates a private session token stored by the browser.
3. The host receives a separate host credential or capability.
4. Refresh uses the private session to restore role, player, seat, and current canonical state.
5. A user opening the link on a different device must rejoin or use an explicit recovery mechanism.
6. Display names are not unique security identifiers.

## Concurrency cases

- **Two people select one seat:** first accepted server command wins; loser receives the refreshed seat map and a clear message.
- **Host starts while a player edits:** table transition wins; late lobby mutation is rejected as stale.
- **Two host commands occur:** commands carry expected state version and idempotency key; only valid next command commits.
- **Player double taps:** repeated idempotency key returns the original result.
- **Phone wakes after several actions:** fetch snapshot plus version; never replay local guesses.

## Accessibility and mobile behavior

- Minimum target size: 44 by 44 CSS pixels; prefer 48+ for betting controls.
- Use `100dvh`, top/bottom safe-area insets, and no normal-gameplay scrolling.
- Do not encode active/folded/disconnected states by color alone.
- Use live-region announcements for turn changes and accepted actions without becoming noisy.
- Support reduced motion.
- Preserve action-button placement across state updates to reduce accidental taps.
- Prevent browser zoom suppression; users must be allowed to zoom where needed.
- Test common narrow and short portrait viewports, browser chrome expansion, and keyboard appearance.
