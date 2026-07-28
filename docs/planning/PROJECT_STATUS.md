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

Milestones 2–5 and the Milestone 6 automated gate are complete. Sites version 7 from commit `e570dc12be930703dc54189f8881809ac4707ca6` includes the Safari restoration, restored share-link/QR, and non-blocking notice fixes. Safari confirmed clipboard feedback clears automatically while Start Game remains unobstructed. Access remains custom owner-only with one allowed user and no groups. The remaining M6 work is the access decision and owner physical portrait-phone/game-night acceptance.

## Next actions

1. Decide whether other players should be allowed through a public Sites access policy; currently only the owner account can open shared links.
2. The owner runs `docs/BETA_ACCEPTANCE.md` on real portrait phones and performs final game-night acceptance.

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
- 2026-07-28: With explicit user approval, ran the minimal data-free public anonymous smoke: temporary access revision 2 was public; unauthenticated `GET /` returned 200; unauthenticated `GET /api/tables/lookup?code=ZZZZ` returned 404 `TABLE_NOT_FOUND`; no table/user data was created; access was immediately restored at revision 3 to custom owner-only, one allowed user, no groups.
- 2026-07-28: Began Milestone 4 primary implementation in the shared tree. Next step is Terra review; no commit, push, deploy, or Sites access change is authorized.
- 2026-07-28: Integrated the pure engine into the authenticated gameplay command adapter with CAS-guarded D1 snapshot/player/event/idempotency batches, global version/event reconciliation, observer-safe host authority, host actor resolution, atomic invariant pausing, and canonical stack projection. Added authenticated join-page polling with ETag/visibility/focus/pageshow/online recovery and real Fold/Check/Call commands. Fresh-D1 M4 evidence passes with four isolated clients completing two repeated hands, duplicate/stale rejection without double-apply, refresh convergence, and host-only physical-street confirmation. Next step is Terra review; no commit, push, deploy, or Sites access change is authorized.
- 2026-07-28: Closed Terra's five M4 findings locally: observer-host commands retain null public actor identity, the authenticated host uses the canonical snapshot gameplay surface, actions are viewer-scoped, polling has capped failure backoff with deduplicated wake recovery, and the fresh-D1 verifier covered convergence/refresh phases, all-in physical runout, winner validation, multi-side-pot atomic settlement, invariant pausing, observer resolution, security boundaries, and ledger/stack/idempotency coherence. This intermediate local gate was later superseded by the final Green record.
- 2026-07-28: Completed the final M4 boundary correction pass locally: the homepage Join control routes to `/join/CODE`; polling has in-flight/generation guards, random bounded jitter, HTTP-failure backoff, and non-duplicating wake cadence; observer resolution uses the current actor’s owed amount; and invariant-failure idempotency replay preserves 500 without a second mutation. Focused evidence added different-key CAS, no-cookie/non-current/forged request rejection, winner validation, unmatched return, odd settlement, and atomic conservation. This intermediate record was later superseded by the final Green gate.
- 2026-07-28: Closed the final M4 P0 locally: `host_resolve_actor` accepts only canonical Check/Fold based on the current actor's amount owed, rejecting arbitrary actions and wrong polarity before engine/idempotency mutation. Fresh-D1 authenticated coverage proves rejection leaves canonical state unchanged and permits legal resolution. This closure was included in the final Green gate.
- 2026-07-28: Terra issued GREEN for Milestone 4. The final local gate is seven authenticated fresh-D1 fixtures plus `verify:m2`, build, lint, TypeScript, diff, no-raster/concept-reference, and accessibility checks; full tests total 41 with 33 passed and 8 expected API skips. M4 is locally complete. Private release is pending the exact push/save/deploy sequence; M5 host recovery/game management is next, with real-device and game-night final testing user-dependent.
- 2026-07-28: Pushed and deployed private Sites version 4 from `51e4c00d90e8040b2c9f948005da2dca1ba03ec5`; Safari created and reloaded host table `674H` successfully. Access remained custom owner-only with one user and no groups.
- 2026-07-28: Completed Milestone 5 locally: authenticated CAS/idempotent/logged host management, confirmations, correction preview/reason, requested/approved top-ups, pause/resume, latest-safe undo, roster/dealer/blind changes, cancel-to-hand-start, final summary, authority transfer, rotated recovery keys, and paused/invariant recovery. Fresh-D1 `verify:m5` is green.
- 2026-07-28: Completed automatable Milestone 6 hardening: seven-day ended-table deletion on access, secret-safe command analytics, error-level invariant reporting, recovery UI, and a fresh-D1 six-client/50-hand convergence/conservation/conditional-poll fixture. Real-device and game-night acceptance remain owner-dependent per `docs/BETA_ACCEPTANCE.md`.
- 2026-07-28: Re-ran the complete regression gate successfully and deployed commit `41e0078fe692300da1754a962f34d5fade91cf17` as private Sites version 5. Access remained custom owner-only with one allowed user and no groups; no recent error-level Worker events were present. Only the owner physical phone/game-night acceptance remains.
- 2026-07-28: Diagnosed the Safari blank-screen incident as a client render crash when delayed host restoration returned a valid `playing` snapshot with no active hand. Added a null-safe canonical betting-bound calculation and focused regression; build, 34 focused tests, lint, TypeScript, Milestone 4, and Milestone 5 gates pass. Private hotfix deployment and Safari retest are next.
- 2026-07-28: Deployed the restoration fix as private Sites version 6 from `c4daa09f23c6c206258754171ef14e0936da6fe0`. Cleared the Safari console, reloaded the same stored host session, waited through restoration, and confirmed the canonical between-hand screen remained interactive with Start Hand available and no new console errors.
- 2026-07-28: Fixed restored/recovered join-link reconstruction, clipboard error reporting, and blocking notices. Copy confirmations now auto-dismiss after three seconds, can be dismissed manually, and render above gameplay controls. Access remains owner-only pending an explicit owner decision.
- 2026-07-28: Deployed the share/notice fix in private Sites version 7. Safari confirmed the restored QR and Copy Join Link control, correct clipboard success feedback, and automatic removal after three seconds without covering Start Game.
