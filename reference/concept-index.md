# Concept Image Index

## Authority levels

- **Approved direction:** Use for composition, hierarchy, palette, and component character. Dynamic behavior comes from the specs.
- **Exploration:** Retained for provenance and isolated ideas only. Do not blend into the approved design without a deliberate decision.
- **Not production assets:** Every image is documentation. None may be embedded, sliced, or shipped as UI.

## Approved Green Felt Club flow

### `concepts/approved/01-start-screen.png`

- **Snapshot:** Visitor with no active session.
- **Defines:** Product identity, Create Table, Join Table, table-code entry, classic felt framing.
- **Dynamic details:** Rejoin prompt, code validation, lookup progress, not-found/expired/locked errors.
- **Production note:** The GFC medallion and suit marks must be HTML/CSS/code-native symbols.

### `concepts/approved/02-host-table-setup.png`

- **Snapshot:** Prospective host entering valid default settings.
- **Defines:** Single-column setup form, numeric steppers, seat presets, primary Create Lobby action.
- **Dynamic details:** Input focus, validation, disabled/submitting states, server error, supported seat rules.
- **Production note:** All fields are real form controls with accessible labels and live text.

### `concepts/approved/03-host-lobby.png`

- **Snapshot:** Open lobby with four of eight seats occupied.
- **Defines:** Share area, table code/QR, oval seat map, host utilities, Start Game hierarchy.
- **Dynamic details:** Occupancy, names, seat status, code, QR, lobby lock, Start Game enablement, starting/error states.
- **Production note:** Concept QR is not functional; generate a real QR from the join URL.

### `concepts/approved/04-player-lobby.png`

- **Snapshot:** Maya has selected seat 5 and is waiting in an open lobby.
- **Defines:** Editable identity, numbered seats, selected-local plaque, waiting panel, change/leave actions.
- **Dynamic details:** Name validation, seat collisions, lock state, join count, reconnect, removed/closed states, transition to Gameplay.
- **Production note:** “Waiting for Host” is conditional and disappears when the lobby route is replaced by Gameplay.

### `concepts/approved/05-gameplay.png`

- **Snapshot:** The local player is acting in hand 018 with a 460 pot and 780 stack.
- **Defines:** Recent-action button, hand/dealer header, oval seat map, central pot, stable local plaque, action dock.
- **Dynamic details:** Names/stacks, player count, seat rotation, dealer, hand, pot, turn, legal actions, amounts, connection/paused/folded/all-in states.
- **Production note:** Some lower concept borders are near the image edge. Production must use safe-area padding and fully visible code-native borders/shadows.

### `concepts/approved/06-host-controls.png`

- **Snapshot:** Host-control pull-down open over an active game.
- **Defines:** Role badge, grouped controls, separated danger actions, contextual overlay treatment.
- **Dynamic details:** Availability by hand/table state, Pause/Resume label, undo eligibility, confirmations, progress and errors.
- **Production note:** Icons are illustrative; implement with accessible code-native icon components or clear text.

## Exploration archive

### `concepts/exploration/01-pixel-poker.png`

Initial 8/16-bit direction. Retain possible ideas: crisp hierarchy, hard shadows, highly readable action dock.

### `concepts/exploration/02-poker-ledger.png`

Ledger direction. Retain possible ideas: transparent history, tabular numbers, calm accounting presentation.

### `concepts/exploration/03-pocket-table.png`

Modern dark table direction. Retain possible ideas: clear current-player highlight and simple spatial table.

### `concepts/exploration/04-green-felt-original.png`

Original selected Green Felt Club gameplay concept before the branding header became a recent-action control.

### `concepts/exploration/05-five-card-social.png`

Vintage handbill direction. Its recent-action/history idea influenced the approved gameplay header.

### `concepts/exploration/06-midnight-river.png`

Modern high-stakes direction. Retain possible ideas: raise presets and strong numeric hierarchy, only if they fit Green Felt Club.

### `concepts/exploration/10-player-decision-dock.png`

Annotated-device follow-up exploring a compact fixed decision dock. Retain the amount-aware Call label, three everyday actions, bounded amount stepper, dominant exact-target raise control, and visually separated All In action. The generated screen includes legacy brand space for comparison; it is not a production layout requirement.

### `concepts/exploration/11-player-raise-composer.png`

Alternate annotated-device follow-up with a calm two-stage action tray and Min/½ Pot/Pot raise presets. Review preferred the simpler Concept 10 direction, so these presets are not part of the current implementation.

### `concepts/exploration/12-player-decision-dock-revised.png`

Selected Concept 10 revision. Removes the redundant second `YOUR TURN` and `X TO CALL` strip immediately above the action buttons, preserves the single larger turn-status panel, and shows a caret in the wager amount to make direct numeric editing explicit. The ± buttons remain optional fine adjustments rather than the only input method. Only the lower player decision dock is implementation authority; the generated branding block is explicitly excluded. Exact measurements, tolerances, responsive evidence, and verification evidence are documented in `reference/player-decision-dock-contract.json` and `docs/PLAYER_DECISION_DOCK_IMPLEMENTATION.md`; the temporary browser fixture is removed after verification.

## Review rule

When a new concept is approved:

1. Save it with a descriptive sequential filename.
2. Mark whether it replaces or supplements an existing snapshot.
3. Document role, table state, data assumptions, dynamic behavior, and known artifacts here.
4. Update the UX state specification if behavior changes.
5. Update `PROJECT_STATUS.md`.
