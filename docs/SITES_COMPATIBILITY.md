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

## Deployed-only assumptions still unproven

- Secure host-capability storage and server-side validation for the full product (the compatibility secret proof is complete).
- Practical multi-phone request volume, retention, expiry, and full-product command behavior.
- Public sharing and anonymous join behavior; a public smoke deployment remains explicitly prohibited until immediately before Milestone 4.
- Availability and operational fit of push/streaming; polling remains the baseline.

## Deployment status

Every Sites deployment URL is a production deployment. Private Sites version 1 was saved from `f25866a` and deployed owner-only. The project remains custom access with one allowed user and no groups; read-only inspection shows `public` is available, but access was not changed and no public smoke test ran. The project has its logical `DB` binding and a secret `COMPATIBILITY_PROBE_SECRET` (stored as a secret and never returned in plaintext). A temporary per-command `http.curloptResolve` override restored only the source push; it was not persisted. The private deployment exposes the expected runtime origin.

## Exact private deployment gate

1. Compatibility proof completed privately: migration-backed session start returned 201; the cookie was Secure/HttpOnly/SameSite=Lax and path-scoped; a refresh returned 200; CAS returned 200 then stale 409; `If-None-Match: "v1"` returned 304 with private/no-store; secret presence was `true` without value disclosure; and Worker logs contained session, poll, CAS success, and stale-CAS events.
2. The probe URL matched the deployed runtime origin, and the exact deployed client source derives its QR join URL from that origin after hydration.
3. Keep access unchanged. Begin Milestone 2; do not run a public smoke test before the explicit Milestone 4 approval boundary.
