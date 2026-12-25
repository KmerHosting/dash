<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo-inline-white.png">
  <img src=".github/assets/logo-inline-blue.png" alt="KmerHosting" height="56">
</picture>

# KmerHosting Dashboard

**The customer dashboard of KmerHosting, with a Rust server and a SolidJS interface.**

[![CI](https://github.com/KmerHosting/dash/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/KmerHosting/dash/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Rust 1.85+](https://img.shields.io/badge/rust-1.85%2B-orange.svg?logo=rust)](https://www.rust-lang.org)
[![SolidJS 1.9](https://img.shields.io/badge/SolidJS-1.9-2c4f7c.svg?logo=solid&logoColor=white)](https://www.solidjs.com)
[![Ubuntu 24.04](https://img.shields.io/badge/CI-Ubuntu%2024.04-e95420.svg?logo=ubuntu&logoColor=white)](.github/workflows/ci.yml)

[Live](https://dash.kmerhosting.com) · [Development](docs/DEVELOPMENT.md) · [Production](DEPLOY-PROD.md)

</div>

---

Services, billing, domains, account and security for KmerHosting customers, served by one
small Rust binary. The browser talks to Supabase; the schema and the Edge Functions live in
the private `KmerHosting/kmerhosting-supabase`.

## Highlights

- **One binary.** axum serves the interface embedded at build time, with security headers and its own 404 screen.
- **Carbon Design System** styles and markup, as SolidJS components.
- **Supabase backend.** Supabase Auth and the `dashboard-*` Edge Functions.
- **26 languages** through `@kmerhosting/i18n` and `web/src/lib/locales.ts`, which adds Traditional Chinese.
- **Checked.** Product, design, auth and i18n audits, page smoke tests, clippy and `cargo audit` on every push.

## Quick start

```sh
cd web
cp .env.example .env.local    # public values only
bun install
bun run dev                   # http://localhost:5173
```

Production build, interface embedded in the binary:

```sh
(cd web && bun run build)
cd server && DASH_REQUIRE_WEB=1 cargo build --release
./target/release/kmerhosting-dash   # http://127.0.0.1:8095
```

## Production

Serves [dash.kmerhosting.com](https://dash.kmerhosting.com). `deploy/` holds the nginx site,
the systemd units and the release deploy script. [DEPLOY-PROD.md](DEPLOY-PROD.md) covers
deployment, health checks, rollback and updates from GitHub releases.

## License

[GNU Affero General Public License v3.0](LICENSE).
