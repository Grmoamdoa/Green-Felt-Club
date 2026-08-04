# Sites Compatibility Record

Last updated: 2026-08-03

## 2026-08-03 hosted Create Table evidence (read-only)

- The public Site is active and public at access revision 4. Sites reports latest/live version 13 from source commit `093a3641045f1cb1d9de102e0c4af4087e5d9516`; the diagnostic branch HEAD at comparison time was `552f1c9`, whose newer commits add only the temporary local instrumentation and status record beyond the release record.
- Public `GET /` and `GET /?gfc-debug=1` returned 200. The versioned client assets expose the normal Create Table form but no temporary diagnostic panel; `/sw.js` returned 404. The HTML response is not marked cacheable, and hashed assets advertise `public, max-age=0, must-revalidate`, so there is no direct evidence of a service-worker cache serving the diagnostic or stale app shell.
- A wrong-origin `POST /api/tables` returned `403 CSRF_FAILED`. A correct-origin POST with an intentionally overlong table name returned `400 BAD_REQUEST` before any D1 write. No valid create POST was sent, so no table record was created and D1 schema/runtime compatibility was intentionally not exercised.
- Recent Worker logs showed successful handling of the two probes, with 403/400 responses and no runtime exception or 5xx. The 24-hour error view also contained only expected unauthenticated state/icon requests. Production environment metadata lists the expected secret keys `COMPATIBILITY_PROBE_SECRET` and `GFC_RATE_LIMIT_SALT`; their values remain hidden by design.
- Conclusion: the successful local phone runs are strong evidence against a generic mobile UI/browser defect. The public deployment differs from this worktree by the expected absence of local diagnostics, not by an identified functional release drift. First retry the public version in a fresh/private session; add a temporary hosted diagnostic only if the failure remains reproducible there.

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

- Practical physical-phone request volume and full game-night interaction remain owner-tested gates. Fresh local D1 has completed the six-client/50-hand workload.
- Public sharing is enabled at access revision 4 for ongoing testing. After propagation, signed-out access reached the app directly without ChatGPT sign-in.
- Polling remains the baseline; conditional `304`, bounded jitter/backoff, focus/wake recovery, and six-client convergence are proven locally.

## Deployment status

Every Sites deployment URL is a production deployment. Sites version 7 was saved from `e570dc12be930703dc54189f8881809ac4707ca6` and deployed after build, 35 focused tests, lint, and TypeScript passed. Safari confirmed restored join-link/QR availability and non-blocking auto-dismiss clipboard feedback. The project is public at access revision 4; signed-out `GET /` returned 200 and an unknown table lookup returned the expected 404 without a ChatGPT sign-in gate. The project has its logical `DB` binding and secret runtime binding; secret values are never returned or logged.

## Milestone 2 local evidence

- `drizzle/0001_milestone_2.sql` is the explicit production schema path for tables, players, sessions, idempotency records, events, and rate limits; the compatibility probe remains in `drizzle/0000_eminent_frank_castle.sql`.
- Local D1 migration execution succeeded against the generated `DB` binding.
- The compact API matrix uses eight isolated cookie jars and proves create/replay/mismatch, seven joins on an eight-seat table, refresh restoration, ETag `304`, role enforcement, lock/unlock, rename/leave, stale and duplicate commands, final-seat race artifact exclusion, host recovery, expiry-on-access, real join URLs, and limiter threshold/`Retry-After`.
- `npm run build`, `npm run lint`, `npx tsc --noEmit`, and all existing invariants pass.
- Sites version 3 from commit `0b71f27dab6f581dd64cf16c9a17af2eefbf12ed` passed Safari player and host refresh retest at https://green-felt-club-compatibility.jetbooster91.chatgpt.site. Production create/join/state requests reached D1, the real join URL/QR were observed, and Worker logs contained only secret-redacted informational events with no error-level events. Access remains custom one-owner/no-group.
- `npm run verify:m2` is the reproducible local verification command; it owns the temporary runtime binding and fresh local D1 state, then cleans both.
- The verifier preserves/restores any pre-existing `.dev.vars` byte-for-byte and by mode, waits for bounded runtime shutdown before D1 cleanup, and the local matrix passed three consecutive fresh-D1 runs. Production Worker logs show successful GET handling with no Worker-level errors; the blocked POST attempts did not reach the Worker.

## Milestones 4–6 status

- Milestones 4 and 5 and the Milestone 6 automated gate are deployed in the current Sites release. The six-client fixture completed 50 consecutive convergent hands without counter drift and proved conditional `304` polling. Public testing is enabled; physical phone/game-night testing remains the owner’s final gate.

## Exact private deployment gate

1. Compatibility proof completed privately: migration-backed session start returned 201; the cookie was Secure/HttpOnly/SameSite=Lax and path-scoped; a refresh returned 200; CAS returned 200 then stale 409; `If-None-Match: "v1"` returned 304 with private/no-store; secret presence was `true` without value disclosure; and Worker logs contained session, poll, CAS success, and stale-CAS events.
2. The probe URL matched the deployed runtime origin, and the exact deployed client source derives its QR join URL from that origin after hydration.
3. Keep access unchanged. Begin Milestone 2; do not run a public smoke test before the explicit Milestone 4 approval boundary.
