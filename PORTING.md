# Porting notes: KmerHosting/dash to Rust + SolidJS

Source: `KmerHosting/dash` 2.85.1 (Next.js 16 static export, React 19, `@carbon/react` 1.114).
Target: this repository, `server/` (Rust, axum) and `web/` (SolidJS, Vite).

The Next.js app had no server code: `output: "export"` with `trailingSlash`, no route handlers,
no server actions, no middleware. Every page was a client component that talks to Supabase
(supabase-js for Auth, `fetch` for the Edge Functions). So the port is:

- the static hosting (nginx `try_files`, `error_page 404`, headers, `/deployment.json`) became the
  Rust server;
- the React pages and components became Solid ones, with the same Supabase calls (same functions,
  paths, bodies, headers, storage keys and cookies).

**Supabase schema and Edge Functions remain outside this repository (now in the private KmerHosting/kmerhosting-supabase)**: `supabase/migrations`,
`supabase/functions` and `supabase/config.toml` were not copied and nothing was changed there.

## Pages

Every route of `src/app` keeps its address, with and without the trailing slash.

| Next.js route (`src/app/...`) | Address | Port | Status |
| --- | --- | --- | --- |
| `page.tsx` | `/` | `web/src/app/routes.tsx` → `DashApp` in `ProtectedDash` | ported |
| `domains/`, `email-hosting/`, `notifications/`, `reseller-hosting/`, `shared-hosting/` | same | `DashApp initialView=...` | ported |
| `pricing/`, `pricing/domains/`, `pricing/email-hosting/`, `pricing/lxc/`, `pricing/shared-hosting/` | same | `DashApp initialView="pricing*"` | ported |
| `services/[service]/` (11 services) | `/services/<id>/` | `DashApp initialView="service:<id>"` | ported |
| `developer/[tool]/` (mcp, sdk, cli, developer-api) | `/developer/<id>/` | `DashApp initialView="tool:<id>"` | ported |
| `custom-services/[service]/` (shared-hosting, domains, kvm-vps) | same | `DashApp initialView="services"` | ported |
| `login/`, `register/`, `forgot-password/`, `reset-password/` | same | `AuthScreen mode=...` | ported |
| `mfa/` | `/mfa/` | `MfaChallenge` | ported |
| `auth/callback/` | `/auth/callback/` | `OAuthCallback` | ported |
| `oauth/authorize/` | `/oauth/authorize/` | `McpOAuthAuthorize` | ported |
| `pay/` | `/pay/` | `ChargeApproval` in `ProtectedDash` | ported |
| `newsletter/`, `newsletter/unsubscribe/` | same | `NewsletterVerification`, `NewsletterUnsubscribe` (own titles) | ported |
| `partner-agreement/` | same | `PartnerAgreement` (own title) | ported |
| `impersonate/` | same | `web/src/app/pages.tsx` `Impersonation` | ported |
| `directadmin-login/` | same | `pages.tsx` `DirectAdminLogin` | ported |
| `auth-state/` (iframe bridge for kmerhosting.com) | same | `pages.tsx` `AuthStateBridge` | ported |
| `complete-registration/`, `verify-email/` | same | server: 307 to `/register/`; client: same redirect | ported |
| `not-found.tsx` | any unknown address | server: 404 status + app; client: `DashStatusScreen kind="notFound"` | ported |
| `error.tsx` | (render error) | `ErrorBoundary` → `DashStatusScreen kind="error"` with retry | ported |
| `global-error.tsx` | (layout error) | outer `ErrorBoundary`, same inline-styled 500 page | ported |
| `loading.tsx` | (while a page loads) | `web/src/app/loading.tsx`, `Suspense` fallback for lazy pages | ported |
| `layout.tsx` (metadata, providers, stylesheets, gtag) | | `web/index.html`, `web/src/app/app.tsx`, `web/src/styles/index.ts` | ported |
| `manifest.ts` | `/manifest.webmanifest` | `web/public/manifest.webmanifest` (same content) | ported |

Page titles follow the Next.js metadata (`%s | KmerHosting Dashboard`): the server writes them into
the HTML it sends, and the client updates `document.title` on navigation.

Navigation keeps Next's behaviour: `router.push`/`router.replace` (now `web/src/lib/router.ts` on
`@solidjs/router`) navigate in the app and mount the new page, while the dashboard's own
`history.pushState` view changes keep the dashboard mounted. Plain links load the next document,
as the links of the static export did.

## Components and modules

All 65 components of `src/components` and all modules of `src/lib` (including `lib/i18n/`) exist
under the same names in `web/src/components` and `web/src/lib`, with the same texts, the same
Supabase/Edge Function calls and the same browser storage.

- React state, memos, effects and refs became signals, memos, effects and plain variables; hooks
  that were not context readers were renamed `create*` (for example `createOrderIntent`,
  `createCardPayments`, `createTopupBonusCampaign`); context hooks keep `use*`.
- `key` used to remount one element became `<Keyed by={...}>` (`components/keyed.tsx`).
- `next/dynamic` became `lazy` + `Suspense`; `next/image` became `<img>`; `next/navigation` became
  `lib/router.ts`.
- `@carbon/react` and `@carbon/icons-react` became `web/src/carbon/`: Solid components that render
  the DOM and classes of `@carbon/react` 1.114 (styled by `@carbon/styles` 1.113, the Sass that
  `@carbon/react` ships), and the Carbon icons as generated SVG data per size (16/20/24/32).
  `@carbon/charts-react` became `@carbon/charts` (same charts, framework-free).
- New helpers: `lib/router.ts`, `lib/solid-ref.ts`, `lib/language.ts`, `components/keyed.tsx`.
- Translations: `@kmerhosting/i18n` v0.4.0 as before; message files copied as they were.
- Stylesheets: copied unchanged, imported in the order of the old root layout.

## Tooling

| Source | Port | Status |
| --- | --- | --- |
| `scripts/audit-dash-rules.mjs` | `web/scripts/audit-dash-rules.ts` | ported (JSX `class`, signals); backend checks need `DASH_SUPABASE_DIR` |
| `scripts/audit-design.mjs` | `web/scripts/audit-design.ts` | ported |
| `scripts/audit-api-key-security.mjs` | `web/scripts/audit-api-key-security.ts` | ported; without the backend it compares the API-key and OAuth lists of the dashboard and tests the dashboard's IPv4 check |
| `scripts/audit-auth-security.mjs` | `web/scripts/audit-auth-security.ts` | ported; backend checks need `DASH_SUPABASE_DIR` |
| `scripts/audit-dash-i18n.mjs` | `web/scripts/audit-dash-i18n.ts` | ported |
| `scripts/build-help-articles.mjs` | `web/scripts/build-help-articles.ts` | ported |
| (new) | `web/scripts/audit-solid.ts` | no React leftovers |
| (new) | `web/tests/*.test.tsx` | page smoke tests (happy-dom), server/web route parity |
| `eslint` + `next typegen` | `tsc -b` (strict) and `audit:solid` | replaced |
| `.github/workflows/ci.yml` | `.github/workflows/ci.yml` | ported to `ubuntu-24.04` (GitHub-hosted label), with the Rust checks added |
| `.github/smoke-checks.txt` (dashboard lines) | `server/tests/http.rs` `smoke_checks_pass` | ported as a test |
| `deploy/dash.kmerhosting.com*.conf` | `deploy/` | ported: nginx proxies to the Rust server |
| `deploy/systemd/dash.kmerhosting.com-auto-deploy.*` | `deploy/systemd/` | ported (+ `kmerhosting-dash.service`) |
| `scripts/deploy-vps.sh` | `scripts/deploy-vps.sh` | ported: builds web + server, swaps the binary, verifies, rolls back |

## Not ported (on purpose)

They belong to the Supabase backend or to its operations, which are in `KmerHosting/kmerhosting-supabase`:

- `supabase/` (migrations, Edge Functions and their tests, `config.toml`, email templates);
- `scripts/check-backend.sh` (Deno type-check of the functions, migration checks);
- `scripts/build-email-templates.mjs` (writes `supabase/templates/`);
- `scripts/migrate-storage-bucket.mjs`, `scripts/sync-lxc-events.mjs` (one-off operations scripts
  that need Supabase service credentials or files on the VPS);
- `.github/workflows/deploy-supabase.yml`, `cleanup-obsolete-supabase-functions.yml`,
  `smoke.yml` with `.github/scripts/smoke.sh` (live checks of the Edge Functions);
- the CI jobs `backend` (Deno), `conventional-title`, `release-please`, actionlint and gitleaks
  (owner's choice whether to add them here);
- `docs/` (DESIGN_SYSTEM.md, ACCOUNT_CREDIT.md, CHARGE_REQUESTS.md, reseller-hosting.md),
  `CHANGELOG.md`, `SECURITY.md` (GitHub template), release-please config;
- `public/next.svg`, `vercel.svg`, `file.svg`, `window.svg` (Next.js template files, unused).

## Differences to know

- The HTML shell is the same for every page (one client application) instead of one prerendered
  HTML file per page; the content appears after the scripts load, behind the same loading skeleton.
- Unknown addresses answer with a real 404 status (the nginx site did the same with `error_page`).
- `/deployment.json` is answered by the server (commit, version, start time) instead of a file
  written by the deploy script.
- `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN` and `Referrer-Policy` come from the
  server; nginx keeps HSTS.
- `HEAD` answers carry the `Content-Length` of the `GET` answer; methods other than GET and HEAD
  get 405.
