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

Milestone 1 static prototype is complete locally. The isolated compatibility probe has an explicit D1 migration, version-checked batch write route, opaque Secure/HttpOnly cookie restoration path, constant-time hash comparison, safe runtime-secret presence proof, structured logs, ETag/304 polling, and a runtime-origin QR. `npm test` (11 passing), `npm run lint`, and `npx tsc --noEmit` pass. The initial source revision and an owner-only Sites project were created, but the supplied source remote still fails DNS resolution: a fresh credential, bounded A/AAAA lookup, and authenticated retry all failed before transfer. No concrete D1 resource, saved version, deployment, or deployed D1/session behavior exists.

## Next actions

1. Restore reachability to the supplied private Sites source remote, then push the existing initial revision and configure its `DB` binding and `COMPATIBILITY_PROBE_SECRET`.
2. Run and record deployed migration, CAS, refresh-cookie, secret-presence, logging, ETag/304, QR/runtime, version, and access checks. Inspect whether public anonymous sharing is available, but do not change access or run a public smoke test.
3. If the gate is green, implement and validate Milestone 2, then Milestone 3.
4. Request explicit approval for a minimal data-free public anonymous-access smoke test immediately before Milestone 4.
5. If approved and green, implement Milestone 4 and its four-client repeated-hand acceptance flow.
6. Keep real portrait-phone review outstanding until it is performed on physical devices.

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
