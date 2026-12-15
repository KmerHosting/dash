# KmerHosting Dashboard (Rust + SolidJS)

The customer dashboard at [dash.kmerhosting.com](https://dash.kmerhosting.com), ported from the
Next.js application of `KmerHosting/dash`: same pages and addresses, same texts and translations,
same Carbon look, same calls to the same Supabase project.

**Supabase schema and Edge Functions remain in KmerHosting/dash.** This repository holds no
migration, Edge Function or Supabase configuration: the browser talks to the Supabase project
(Auth, Edge Functions) exactly as before, and every privileged rule stays in the Edge Functions
owned by `KmerHosting/dash` and the Supabase project.

See [PORTING.md](PORTING.md) for the page-by-page parity table and what was left out.

## Architecture

```
Browser --> nginx (TLS, HSTS) --> kmerhosting-dash (Rust, 127.0.0.1:8095)
                                   serves the interface embedded in the binary
   |
   +-- supabase-js / fetch --> Supabase project (Auth, Edge Functions: dashboard-*, ...)
```

- `server/`: one Rust binary (axum 0.8, tokio). It replaces the nginx static site of the Next.js
  export: it serves the built interface (embedded at compile time, text files pre-gzipped), answers
  every dashboard address with the application and its page title, gives unknown addresses the 404
  screen with a 404 status, redirects the retired `/complete-registration` and `/verify-email` to
  `/register/`, reports the deployed commit at `/deployment.json`, and sets the security headers
  the nginx site set (nginx keeps TLS and HSTS).
- `web/`: the interface, SolidJS + TypeScript + Vite + `@solidjs/router`. The former Next.js pages
  are routes of one client application (`web/src/app/`); the 65 components and the `lib/` modules
  keep their names and their logic. Carbon's look comes from `@carbon/styles` (the same Sass as
  `@carbon/react`) and local Solid components in `web/src/carbon/` that render Carbon's markup and
  class names.
- Translations: `@kmerhosting/i18n` v0.4.0 (unchanged) and the message files of the dashboard, as
  they were.

## Requirements

- Rust stable (edition 2024) with `rustfmt` and `clippy`
- [Bun](https://bun.sh) 1.4.0 or newer
- Access to the private `KmerHosting/i18n` repository (the `@kmerhosting/i18n` dependency)

## Getting started

```bash
cd web
cp .env.example .env.local      # public build-time values only
bun install
bun run dev                     # Vite dev server on http://localhost:5173
```

`@kmerhosting/i18n` is pinned in `web/package.json` to the tarball of the private
`KmerHosting/i18n` repository at `v0.4.0`. When `bun install` cannot fetch it, check that tag out
into `web/.local-i18n` (ignored by Git), point the dependency at `file:./.local-i18n` and run
`bun install --no-save`; do not commit the rewritten `package.json`. CI does the same when the
`I18N_TOKEN` secret is set.

Server, with the interface built:

```bash
(cd web && bun run build)
cd server
cargo run                       # http://127.0.0.1:8095
# or serve web/dist without rebuilding the binary:
DASH_WEB_DIR=../web/dist cargo run
```

## Scripts

In `web/`:

| Command | Purpose |
| --- | --- |
| `bun run dev` | Vite dev server |
| `bun run build` | Typecheck and production build (`web/dist`) |
| `bun run typecheck` | `tsc -b` |
| `bun run test` | Page smoke tests (vitest + happy-dom): every page renders, signed out and signed in |
| `bun run audit:rules` | Product rules: sidebar entries, pricing hand-offs, wording, notifications |
| `bun run audit:design` | Design system: density switch, stylesheet order |
| `bun run audit:api-keys` | API-key and OAuth scopes |
| `bun run audit:auth` | Supabase Auth security |
| `bun run audit:i18n` | Translation coverage |
| `bun run audit:solid` | No React leftovers |
| `bun run check` | All audits, typecheck, tests and build |
| `bun run build:help-articles` | Rebuild `src/lib/help-articles.ts` from the docs site |

The audits also check the Edge Functions, migrations and `config.toml` they checked before when
`DASH_SUPABASE_DIR` names the `supabase/` folder of a `KmerHosting/dash` checkout, for example
`DASH_SUPABASE_DIR=../../dash/supabase bun run audit`. Without it those checks are skipped with a
note. CI runs them when the `DASH_SOURCE_TOKEN` secret (read access to `KmerHosting/dash`) is set.

In `server/`: `cargo fmt --check`, `cargo clippy --all-targets --all-features -- -D warnings`,
`cargo test`, `cargo build --release`.

## Configuration

Build time (`web/.env.local`, public values only, no secret belongs here):

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL of the Supabase project |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable (public) key |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Cloudflare Turnstile site key for the sign-in and registration forms |

The names keep their `NEXT_PUBLIC_` prefix so the existing values work unchanged.

Server (runtime):

| Variable | Default | Purpose |
| --- | --- | --- |
| `DASH_ADDR` | `127.0.0.1:8095` | Listen address |
| `DASH_WEB_DIR` | (embedded) | Serve this folder (a `web/dist` build) instead of the embedded interface |
| `RUST_LOG` | `info` | Log filter |

Server (build time): `DASH_REQUIRE_WEB=1` fails the build when `web/dist` is missing (CI and the
deploy script set it); `DASH_COMMIT` sets the commit reported at `/deployment.json` (otherwise
`GITHUB_SHA` or `git rev-parse HEAD`).

## CI

`.github/workflows/ci.yml`, on `ubuntu-24.04`, for pushes to `main` and pull requests:

- web: install, the six audits, typecheck, smoke tests, build;
- server: rustfmt, clippy `-D warnings`, tests, release build with the interface embedded, and a
  check that the binary serves it (page, 404, `/deployment.json`);
- dependency audit: `cargo audit`;
- ShellCheck on the shell scripts.

Optional secrets: `I18N_TOKEN` (read access to `KmerHosting/i18n`), `DASH_SOURCE_TOKEN` (read
access to `KmerHosting/dash`, for the backend audit checks).

## Deployment

Same server, domain and timer as before; nothing is deployed from this repository by CI.

- `deploy/dash.kmerhosting.com.conf`: nginx, TLS and HSTS, proxy to `127.0.0.1:8095`
  (`dash.kmerhosting.com.http.conf` before the certificate exists).
- `deploy/systemd/kmerhosting-dash.service`: runs `/usr/local/bin/kmerhosting-dash` as `www-data`.
- `deploy/systemd/dash.kmerhosting.com-auto-deploy.{service,timer}`: every two minutes, runs
  `scripts/deploy-vps.sh` from `/opt/dash.kmerhosting.com`.
- `scripts/deploy-vps.sh`: fetches `main`, runs `bun run check` in `web/` and the server tests,
  builds the release binary with the interface embedded, swaps it, restarts the service, installs
  the nginx site, checks that `/deployment.json` reports the new commit, and rolls back to the
  previous binary otherwise. The public `NEXT_PUBLIC_*` values are read from the
  `admin.dash.kmerhosting.com.service` unit, as before.

## Project structure

```
server/                 Rust server (axum)
  build.rs              embeds web/dist
  src/pages.rs          dashboard addresses, titles, redirects
  src/http.rs           the handler (files, pages, 404, headers, /deployment.json)
  tests/http.rs         HTTP tests
web/                    SolidJS interface
  src/app/              routes and the pages that were route files (auth-state, impersonate, ...)
  src/components/       the dashboard components
  src/carbon/           Carbon components for Solid (Carbon markup and classes)
  src/lib/              API clients, session, i18n, data
  src/styles/           global stylesheets, in the order of the old root layout
  scripts/              audits and the help-articles generator
  tests/                smoke tests
deploy/                 nginx and systemd
scripts/deploy-vps.sh   VPS deployment
```
