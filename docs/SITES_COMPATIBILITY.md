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

- D1 transactional behavior for version-checked mutations.
- Cookie or token session persistence across refresh and deployed browser contexts.
- Secure host-capability storage and server-side validation.
- Versioned polling, conditional requests, stale-command handling, and practical multi-phone request volume.
- Runtime duration, logging, data retention, and table-expiry limits.
- Public sharing, workspace access, and owner account settings needed for the intended join flow.
- Availability, reliability, and operational fit of any push or streaming mechanism; polling remains the baseline until proven.

## Deployment status

Every Sites deployment URL is a production deployment. An owner-only Sites project now exists, with custom access limited to one allowed user and no groups. Read-only inspection reports that `public` is an available access mode; access was not changed and no public smoke test was run. The local source declares the logical `DB` binding only; no concrete D1 resource, runtime secret, saved version, deployment, URL, or Worker log exists. The supplied source remote failed DNS resolution before the initial revision could be pushed. One bounded recovery obtained a fresh write credential, returned no A or AAAA record for the remote hostname from the system/bounded DNS checks, and reproduced the authenticated `Could not resolve host` failure, so the deployment flow remains blocked before packaging.

## Exact private deployment gate

1. Restore DNS reachability to the supplied private Sites source remote and push the unchanged initial revision; do not create another project or change access.
2. Configure its `DB` binding and secret `COMPATIBILITY_PROBE_SECRET`, package the committed source plus migration, save a version, and deploy it owner-only.
3. Privately verify migration application, one successful and one stale CAS, cookie survival through refresh, secret-presence response with no leakage, structured Worker logs, ETag/304, and a QR that resolves to the deployed origin.
4. Read and record the existing access policy's public-anonymous capability without changing it. Stop and revise the architecture if D1 CAS, cookie restoration, or intended access behavior fails.
