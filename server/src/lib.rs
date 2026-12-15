//! KmerHosting Dashboard server.
//!
//! The dashboard is a single-page application: every customer action goes from the browser to
//! Supabase (Auth, PostgREST and the Edge Functions of KmerHosting/kmerhosting-supabase). This program
//! replaces the nginx static-file rules of the former Next.js export: it serves the interface
//! embedded at build time (or a `web/dist` folder on disk), answers every dashboard route with
//! the application shell (with that page's title), keeps the 404 screen for unknown addresses,
//! sets the security headers, and reports the deployed commit at `/deployment.json`.

pub mod assets;
pub mod config;
pub mod http;
pub mod pages;
pub mod time;

/// The version of this build, from Cargo.toml (kept equal to web/package.json).
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

/// The Git commit this binary was built from (`DASH_COMMIT`, `GITHUB_SHA` or `git rev-parse HEAD`).
pub const COMMIT: &str = env!("DASH_COMMIT");
