# Project Status

Last updated: 2026-07-28

## Intended state

A deployed ChatGPT Site that lets 2-8 people at the same physical poker table replace physical chips with synchronized phone interfaces. It must complete a normal evening of no-limit Texas Hold'em without chip-accounting disputes, state divergence, or loss of a seat after reconnecting.

## Completed planning work

- Defined the product boundary: physical cards, virtual valueless chips.
- Established product priorities and MVP exclusions.
- Selected Green Felt Club as the visual direction.
- Established a phone-only portrait composition with an oval table.
- Replaced gameplay branding with a dynamic recent-action header and history affordance.
- Defined host/player lobby and table-join concepts.
- Defined a role-aware host-control overlay.
- Generated six approved concept snapshots.
- Preserved six exploratory concepts for design provenance.
- Documented screen states, transitions, technical architecture, poker logic, testing, and delivery phases.

## Current status

Milestones 2 and 3 are complete; Terra marked M3 GREEN. Sites version 3 remains deployed owner-only from commit `0b71f27dab6f581dd64cf16c9a17af2eefbf12ed` at https://green-felt-club-compatibility.jetbooster91.chatgpt.site. Safari verified player refresh restoration at `/join/7GHY` and canonical host refresh restoration for production table UWBJ. Access remains custom with one allowed user and no groups; no public smoke test was run.

## Next actions

1. Obtain explicit user approval immediately before the minimal data-free public anonymous-access smoke test required to begin Milestone 4.
2. Run the approved smoke test; proceed only if the intended anonymous access model is compatible.
3. Keep real portrait-phone review outstanding until it is performed on physical devices.

## Resolved product decisions

- Support every integer table size from 2–8, with 4/6/8 UI shortcuts.
- Permit requested/host-approved top-ups only between hands, implemented in Milestone 5 rather than Milestones 2–4.
- Award odd split-pot counters clockwise from the dealer among eligible selected winners.
- Limit ordinary undo to the latest safe reversible action and defer it to Milestone 5.
- Recover host authority only through a private capability; never transfer it automatically.
- Expire inactive unfinished tables after about 24 hours and retain ended history seven days, enforced on access.
- Exclude an action timer; allow a confirmed/logged host Check when free or Fold when owed for a stalled actor.
- Target only no-limit Texas Hold'em with physical cards for the first release.
- Enforce a starting stack of at least 20 big blinds; creation defaults remain 1,000 counters with 10/20 blinds.
- Preserve the current code-native type treatment pending later physical-device/licensing review.

## Change log

- 2026-07-28: Initial consolidated project package created.
- 2026-07-28: Implemented local Milestone 1 static phone prototype with code-native UI, generated QR, mocked state variants, viewer-relative seat anchoring, accessible modal overlays, and concept-image source-reference tests. Public deployment and the deployed Sites compatibility spike remain deferred.
- 2026-07-28: Completed the static-experience coverage pass: generalized seat projection to 2-8 seats, added review-only 2/4/6/8 lobby layouts, made key player-lobby lifecycle states directly previewable, added pure helper tests, and ignored TypeScript build metadata.
- 2026-07-28: Separated the Player Lobby's removed-session and closed/expired-table review states so their recovery copy and return path can be verified independently.
- 2026-07-28: Closed locally actionable static acceptance gaps: wired 2-8 seat count through creation/lobby/gameplay, added mock recovery and connection variants, improved safe-area/compact-phone/dialog behavior, and added focused UI invariant checks. Physical-device and deployed-runtime validation remain required.
- 2026-07-28: Changed the 2-8 seat picker to a four-column compact grid with 44px minimum widths, preserving accessible targets at 320-430px widths and adding a regression invariant.
- 2026-07-28: Completed the documentation-only Milestones 2–4 master plan, resolved all supplied product decisions, froze API/data/session/polling/rules contracts, and handed the private compatibility deployment to the future implementer as the first gate.
- 2026-07-28: Implemented the isolated local compatibility probe and generated `drizzle/0000_eminent_frank_castle.sql`. Local build/test/lint/type/diff checks pass. Deployment and access verification are blocked until the master task authorizes the required commit/push; no public access was enabled or tested.
- 2026-07-28: Corrected the compatibility record's logical-versus-concrete D1 wording and added constant-time session-hash comparison. Created the initial source revision and private Sites project; the supplied source remote could not resolve via DNS, so no push, secret configuration, version, D1 resource, or deployment was attempted. Read-only access inspection found custom owner-only access (one allowed user, no groups) and that public mode is available; access was not changed. One bounded recovery used a fresh source credential, confirmed no A/AAAA response for the remote host, and reproduced the authenticated push DNS failure.
- 2026-07-28: Used a one-command DNS override only for the provided source host, pushed the blocker-record revision, configured a secret in Sites, packaged/saved private version 1, and deployed owner-only. Deployed session, CAS, conditional-poll, secret-presence, runtime-origin, and logging checks passed. Public access remained unchanged and no public smoke test ran.
- 2026-07-28: Addressed Milestone 2 release blockers locally: moved the numbered migration into `drizzle/`, added encrypted create replay, mutation-nonce CAS guards, required Origin/constant-time checks, atomic salted rate limits, host recovery, expiry renewal, real create QR wiring, and the reproducible eight-jar API matrix. Milestone 2 remains unreleased pending supervisor review and deployed evidence.
- 2026-07-28: Terra approved M2; committed `ab78a642e51b28ef4374dc16d8d217f655abb8ba`, saved Sites version 2, and deployed owner-only. Local evidence is green; deployed POST acceptance is blocked before Worker execution by edge code 1000, so M2 remains pending authenticated private evidence.
- 2026-07-28: Safari version 3 retest passed: `/join/7GHY` restored the authenticated player after reload, and production table UWBJ restored canonical host name/code/seat/stack/count after reload. Worker logs were secret-safe and error-free; local fresh-D1 destructive-scope evidence and deployed CAS/ETag evidence were recorded. Milestone 2 is complete; Milestone 3 is ready.
- 2026-07-28: Implemented and hardened the pure Milestone 3 engine under `engine/` with immutable transitions, physical betting order/blinds, exact capped forced posts with nominal bring-in, capped calls, no-limit action legality, full and cumulative short-all-in reopening, physical street confirmations including all-in runouts, derived pots/unmatched returns, complete showdown settlement, dealer rotation/repeated-hand reset, host authority, and invariant rejection. Added 14 focused engine tests including all 2-8 seat sizes, side pots, odd chips, uncontested awards, and seeded generated legal paths. Full local test/build/lint/type/diff checks pass; supervisor/Terra review is pending, with no commit, push, API wiring, deployment, or public smoke.
- 2026-07-28: Addressed Terra blockers: forced-blind all-in advancement, exact event schema/continuity, showdown-only winner selection, one-live-player runout progression, real invariants, settled-award accounting, sparse-seat odd-chip coverage, and strengthened seeded legal-sequence properties with bet/raise diversity. Full local test/build/lint/type/diff checks pass (30 tests, 29 passed, 1 skipped); Terra re-review is pending, with no commit, push, API wiring, deployment, or public smoke.
- 2026-07-28: Addressed Terra's P0 invariant-boundary blockers: all canonical numeric/seat/configuration fields are preflight-validated before mutation, and malformed pending winner selections are rejected atomically with stable `INVARIANT_FAILED` results. Added table-driven corruption and pending-selection regressions. The local gate now covers 32 tests (31 passed, 1 skipped); Terra re-review remains pending.
- 2026-07-28: Closed the remaining container/identity corruption class: aggregate shapes are validated before iteration, `settledAwards`/`settledReturns` keys and values are checked, showdown unmatched returns must match deterministic derivation, and unknown return players fail atomically. Added null-container, malformed-nested-shape, and missing-return regressions. M3 remains in progress pending Terra re-review.
- 2026-07-28: Closed the final settled-return omission: values are included in safe integer validation and keys must identify existing players before dispatch. Added negative, fractional, and unknown-key settled-state regressions with immutability checks. Terra re-review remains pending.
- 2026-07-28: Terra issued GREEN and authorized the narrow M3 Git handoff. Final gate: 33 tests, 32 passed, 1 intentional M2 API skip; lint, TypeScript, and diff checks passed. Adversarial closure covers canonical numeric/seat/configuration corruption, aggregate/nested-shape corruption, pending-winner identity/completeness, deterministic return coverage, settled award/return identities, actor/event/version invariants, forced-blind all-ins, short-call/raise reopening, physical runouts, side pots, and odd-chip settlement. Next step is explicit user approval immediately before the data-free public anonymous smoke required to begin M4. No public approval is implied.
