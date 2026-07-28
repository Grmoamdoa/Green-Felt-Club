# Sites Compatibility Record

Last updated: 2026-07-28

## Locally validated shape

- The project uses Vinext with Vite and the Sites Vite plugin.
- The logical D1 binding is now declared as `DB`, and explicit migration `drizzle/0000_eminent_frank_castle.sql` creates the private `compatibility_probe` row store. Runtime requests do not create or alter schema.
- The local probe route uses a 256-bit random, opaque `Secure`, `HttpOnly`, `SameSite=Lax`, path-scoped cookie; D1 stores only its SHA-256 hash. It exposes an authenticated refresh-restoration path, version compare-and-swap response, ETag/304 polling path, and safe structured logs.
- The route reports only whether `COMPATIBILITY_PROBE_SECRET` is available; it neither returns nor logs the secret. The QR join value switches to the deployed runtime origin after hydration.
- The local production build produces Worker-compatible ESM output.
- Worker ambient types declare the required `DB` binding. The local hosting manifest declares that logical binding; no concrete Sites-managed D1 resource has been provisioned yet.
- The prototype uses the `qrcode.react` package to render a code-generated QR for its mock join URL.
- The production application surface has no R2 dependency and no public raster design assets.
- The application has an automated check that production source does not reference concept images; the planning images live under `docs/planning/concepts/`, outside `app/` and `public/`.
- The static shell declares `viewport-fit=cover`, safe-area-aware dialog spacing, and compact-phone layout/focus fallbacks. Focused Node checks cover source-level responsive and accessibility invariants; these checks do not replace a real-device review.
- `npm test` (11 passing, including a production build), `npm run lint`, `npx tsc --noEmit`, and `git diff --check` pass; these do not prove deployed behavior.

## Milestone 3 local evidence

- The engine remains pure and isolated under `engine/`; no API, database, network, clock, DOM, or Sites imports were added.
- `npm test` (build plus 33 tests, 32 passing and 1 intentionally skipped M2 integration test), `npm run lint`, `npx tsc --noEmit`, and `git diff --check` pass. Node test execution deliberately uses `--experimental-strip-types` for the typed engine fixtures.
- Milestone 3 is complete/GREEN; container-shape and return-identity corruption regressions are covered locally. No deployment, access change, or public smoke was performed.

## Approved public smoke evidence

- With explicit approval, temporary access revision 2 was public. Unauthenticated `GET /` returned 200 and unauthenticated `GET /api/tables/lookup?code=ZZZZ` returned 404 `TABLE_NOT_FOUND`.
- The smoke created no table or user data. Access was immediately restored at revision 3 to custom owner-only, one allowed user, no groups.
- This was a data-free compatibility smoke only; it does not authorize ongoing public access or deployment changes.

## Deployed-only assumptions still unproven

- Secure host-capability storage and server-side validation for the full product (the compatibility secret proof is complete).
- Practical multi-phone request volume, retention, expiry, and full-product command behavior.
- Public sharing and anonymous join behavior; a public smoke deployment remains explicitly prohibited until immediately before Milestone 4.
- Availability and operational fit of push/streaming; polling remains the baseline.

## Deployment status

Every Sites deployment URL is a production deployment. Private Sites version 1 was saved from `f25866a` and deployed owner-only. The project remains custom access with one allowed user and no groups; read-only inspection shows `public` is available, but access was not changed and no public smoke test ran. The project has its logical `DB` binding and a secret `COMPATIBILITY_PROBE_SECRET` (stored as a secret and never returned in plaintext). The private deployment exposes the expected runtime origin. This Milestone 2 pass made no deployment, saved-version, or access change.

## Milestone 2 local evidence

- `drizzle/0001_milestone_2.sql` is the explicit production schema path for tables, players, sessions, idempotency records, events, and rate limits; the compatibility probe remains in `drizzle/0000_eminent_frank_castle.sql`.
- Local D1 migration execution succeeded against the generated `DB` binding.
- The compact API matrix uses eight isolated cookie jars and proves create/replay/mismatch, seven joins on an eight-seat table, refresh restoration, ETag `304`, role enforcement, lock/unlock, rename/leave, stale and duplicate commands, final-seat race artifact exclusion, host recovery, expiry-on-access, real join URLs, and limiter threshold/`Retry-After`.
- `npm run build`, `npm run lint`, `npx tsc --noEmit`, and all existing invariants pass.
- Sites version 3 from commit `0b71f27dab6f581dd64cf16c9a17af2eefbf12ed` passed Safari player and host refresh retest at https://green-felt-club-compatibility.jetbooster91.chatgpt.site. Production create/join/state requests reached D1, the real join URL/QR were observed, and Worker logs contained only secret-redacted informational events with no error-level events. Access remains custom one-owner/no-group.
- `npm run verify:m2` is the reproducible local verification command; it owns the temporary runtime binding and fresh local D1 state, then cleans both.
- The verifier preserves/restores any pre-existing `.dev.vars` byte-for-byte and by mode, waits for bounded runtime shutdown before D1 cleanup, and the local matrix passed three consecutive fresh-D1 runs. Production Worker logs show successful GET handling with no Worker-level errors; the blocked POST attempts did not reach the Worker.

## Milestone 4 status

- Milestone 4 is locally complete / Terra GREEN. Fresh-D1 `npm run verify:m4` passes seven authenticated fixtures covering four-client repeated-hand convergence/refresh, duplicate/stale and different-key CAS requests, physical all-in runout, winner validation and atomic multi-side-pot settlement, invariant replay, observer-host resolution, security boundaries, ledger coherence, and canonical `host_resolve_actor` Check/Fold enforcement. The approved public smoke already passed and access was restored owner-only. Private release is pending the exact push/save/deploy sequence; do not change access.

## Exact private deployment gate

1. Compatibility proof completed privately: migration-backed session start returned 201; the cookie was Secure/HttpOnly/SameSite=Lax and path-scoped; a refresh returned 200; CAS returned 200 then stale 409; `If-None-Match: "v1"` returned 304 with private/no-store; secret presence was `true` without value disclosure; and Worker logs contained session, poll, CAS success, and stale-CAS events.
2. The probe URL matched the deployed runtime origin, and the exact deployed client source derives its QR join URL from that origin after hydration.
3. Keep access unchanged. Begin Milestone 2; do not run a public smoke test before the explicit Milestone 4 approval boundary.
