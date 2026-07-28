# Poker Rules Engine and Testing

## Initial rules target

MVP targets no-limit Texas Hold'em with physical cards and application-managed betting. The rules engine does not know card identities or evaluate hands. It only manages participation, order, legal betting, commitments, pots, and awards selected at showdown.

If another poker variant is later added, it should be a new rules configuration/engine, not conditionals scattered through the UI.

## Engine boundary

Implement the rules engine as deterministic, side-effect-free domain code.

Input:

- Canonical table/hand state
- Authenticated actor and command

Output:

- Accepted/rejected result
- New canonical hand state
- Ordered domain events
- Legal actions for the next actor
- Invariant results

The engine does not access the database, clock, network, DOM, or Sites APIs. This makes rule fixtures reproducible.

## Hand initialization

At hand start:

1. Include eligible seated players who are not sitting out and have a positive stack.
2. Require the minimum player count.
3. Advance dealer to the next eligible seat unless the host has deliberately overridden it between hands.
4. Determine blinds using heads-up or multi-player rules.
5. Commit forced blinds up to each player's remaining stack.
6. Set current bet and minimum full-raise increment.
7. Choose the correct first actor.
8. Record hand start and blind events.

### Action order

- Multi-player preflop: first eligible seat left of the big blind.
- Multi-player postflop: first eligible seat left of the dealer.
- Heads-up: dealer posts small blind and acts first preflop; big blind acts first postflop.
- Skip folded, all-in, sitting-out, removed, and otherwise ineligible players.

## Legal actions

For the acting player, calculate exact legal choices:

- `check` only when the player owes zero.
- `call` up to the amount owed or remaining stack.
- `bet_to` when no live bet exists and amount meets minimum unless all-in for less.
- `raise_to` when a live bet exists, betting is reopened, and target meets minimum unless all-in for less.
- `fold` when the player is eligible to act; optionally allow folding when check is available only if explicitly desired.
- `all_in` as a convenience command mapped to call/bet/raise semantics based on amount.

The UI asks the server for legal actions; it does not derive authority from its own button state.

## Raise rules

- Store “raise to” amounts, not ambiguous “raise by” amounts, in commands and history.
- A full raise must increase the live bet by at least the previous full raise increment.
- An all-in below the full minimum may increase the current bet but does not necessarily reopen raising for players who have already acted.
- Track whether each player has acted since the last full bet/raise.
- A subsequent full raise reopens action according to the chosen standard rule set.
- Blind all-ins below the nominal blind must not corrupt the nominal minimum bring-in behavior.

Document the exact adopted house/rules authority before finalizing fixtures; short all-in reopening behavior is especially important.

## Street completion

A betting street completes when every non-folded, non-all-in eligible player has:

- Had an opportunity to act after the most recent full bet/raise, and
- Either matched the live amount or no longer has chips available.

When only one non-folded player remains, award all pots immediately without winner selection.

When multiple players remain but all are all-in, no further betting actions are possible. The application proceeds through physical-card street acknowledgments to showdown or a simplified runout state.

## Pot construction

Use total hand commitments to derive pots. Recommended algorithm:

1. Gather positive commitment levels and sort unique levels ascending.
2. For each level, subtract the previous level.
3. Multiply that tranche by the number of players who committed at least that level, including folded contributors.
4. Eligible winners are only non-folded players who committed at least that level.
5. Create ordered main/side pots for positive tranches.

Folded chips stay in pots but folded players never remain eligible.

### Example

Commitments:

- A: 100, active
- B: 250, active
- C: 250, folded
- D: 500, active

Derived:

- Main pot: `100 × 4 = 400`; eligible A, B, D
- Side pot 1: `(250 - 100) × 3 = 450`; eligible B, D
- Side pot 2: `(500 - 250) × 1 = 250`; eligible D, automatically return/award as rules dictate

The implementation must distinguish a true contested pot from unmatched excess that should be returned to the bettor.

## Settlement

- Build pots from committed amounts before requesting winners.
- Host selects winner set per contested pot.
- Validate every selected player is eligible for that pot.
- Split using integer arithmetic only.
- Apply the documented odd-chip rule; recommended: first eligible winner clockwise from the dealer receives the first remainder, continuing clockwise.
- Preview awards and final stacks.
- Confirm as one atomic transaction.
- Record an award event for every pot and any returned unmatched amount.

## Corrections and undo

Preferred MVP policy:

- Undo only the latest reversible action.
- Do not undo a settled hand through ordinary undo.
- If later commands depend on an action, require a deliberate rewind/cancel workflow or reject simple undo.
- Cancel Hand restores the reviewed hand-start stack snapshot and records a cancellation event.
- Stack correction is an explicit signed delta with host identity/reason, never a silent overwrite.
- Rebuys/top-ups, if supported, are separate ledger events and should occur between hands.

## Invariants

Validate after every accepted command:

- All stacks and commitments are non-negative integers.
- A player's starting stack equals remaining stack plus total committed, adjusted only by documented awards/corrections.
- Sum of table stacks plus live commitments/pots equals total issued counters after documented additions/removals.
- Every committed chip appears in exactly one derived pot tranche or unmatched return.
- Folded players are ineligible for every pot.
- No player acts twice consecutively unless all other eligible players are skipped by rule.
- Current actor is eligible and has at least one legal action.
- At most one active hand exists per table.
- State version and event sequence strictly increase.
- Settlement awards exactly the sum of settled pots.

If an invariant fails, reject/roll back the mutation and pause the table for recovery.

## Automated test layers

### Unit fixtures

- Heads-up and 3-8-player blind/order cases
- Check-around streets
- Bet/call/fold sequences
- Minimum raises and repeated raises
- Player calls all-in for less
- Short all-in that does not reopen action
- Short all-in followed by a full raise
- Multiple simultaneous all-ins
- Fold after committing chips
- Player eliminated or sitting out
- Uncontested award
- Main pot plus one, two, and several side pots
- Split pots with and without remainders
- Unmatched excess return
- Dealer rotation over empty/sitting-out seats

### Property/invariant tests

Generate many legal command sequences and assert chip conservation, non-negative balances, version monotonicity, and valid actor selection. Add regression seeds for every discovered failure.

### API integration tests

- Duplicate idempotency keys
- Concurrent seat claims
- Concurrent betting actions against one version
- Stale host command
- Transaction rollback on engine failure
- Session revocation
- Host-only authorization
- Settlement atomicity

### Multi-client end-to-end tests

- Create and join from several isolated browser contexts
- Refresh each role during lobby, own turn, another turn, settlement, and pause
- Hide/wake phone tab
- Simulate slow and dropped requests
- Confirm all clients converge on the same version
- Verify buttons update from server legal-action response
- Verify host menu and player menu permissions

### Visual/device tests

- Narrow and short portrait phones
- iOS and Android browser chrome/safe areas
- Increased text size and zoom
- Reduced motion
- High-contrast/focus states
- Long player names and four-digit/five-digit stacks
- Eight occupied seats
- No raster UI assets requested by the page

## Game-night acceptance session

Before public use, complete at least one six-player, 50-hand session that intentionally includes:

- Multiple all-ins and side pots
- Split pot with odd chip
- Folded contributors
- Host correction
- Undo
- Player refresh and reconnect
- Host disconnect/recovery
- Sitting out and returning
- Lobby lock/unlock
- End and summary

Record every confusion, slow interaction, disputed amount, stale screen, and recovery action. Treat a disputed balance as a release-blocking defect.

