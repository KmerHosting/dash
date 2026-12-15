<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo-inline-white.png">
  <img src=".github/assets/logo-inline-blue.png" alt="KmerHosting" height="56">
</picture>

# KmerHosting Dashboard

**The customer dashboard of KmerHosting, with a Rust server and a SolidJS interface.**

[![CI](https://github.com/KmerHosting/dash-rust/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/KmerHosting/dash-rust/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Rust 1.85+](https://img.shields.io/badge/rust-1.85%2B-orange.svg?logo=rust)](https://www.rust-lang.org)
[![SolidJS 1.9](https://img.shields.io/badge/SolidJS-1.9-2c4f7c.svg?logo=solid&logoColor=white)](https://www.solidjs.com)
[![Ubuntu 24.04](https://img.shields.io/badge/CI-Ubuntu%2024.04-e95420.svg?logo=ubuntu&logoColor=white)](.github/workflows/ci.yml)

[Live](https://dash.kmerhosting.com) · [Development](docs/DEVELOPMENT.md) · [Porting notes](PORTING.md) · [Test deployment](DEPLOY-TEST.md)

</div>

---

Every page, text, translation and skeleton of the Next.js dashboard, served by one small Rust
binary. The browser talks to the same Supabase project as before; the schema and the Edge
Functions stay in `KmerHosting/dash`.

## Highlights

- **One binary.** axum serves the interface embedded at build time, with the same addresses, page titles, 404 screen and security headers.
- **Same look.** Carbon's own styles and markup, rebuilt as SolidJS components.
- **Same backend.** Supabase Auth and the `dashboard-*` Edge Functions, unchanged.
- **25 languages** through `@kmerhosting/i18n`.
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

## Deploy

`deploy/` holds the nginx site, the systemd unit and the auto-deploy timer of
`dash.kmerhosting.com`. [DEPLOY-TEST.md](DEPLOY-TEST.md) runs a copy on
`dash-test.kmerhosting.com` next to production.
[DEPLOY-PROD.md](DEPLOY-PROD.md) is the step-by-step switch of production to this version, with rollback.

## License

[GNU Affero General Public License v3.0](LICENSE).
