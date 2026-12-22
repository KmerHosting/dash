//! HTTP: the rules of the former nginx site (deploy/dash.kmerhosting.com.conf) in one handler.
//!
//! - an existing file is served as is (`try_files $uri`), gzipped when the browser accepts it;
//! - a dashboard address (`/login`, `/login/`, `/services/lxc/`, …) gets the application shell
//!   with that page's title (`try_files $uri/ $uri.html`, `location = /oauth/authorize`);
//! - anything else gets the 404 screen with a 404 status (`error_page 404 /404.html`);
//! - `/deployment.json` reports the commit, as scripts/deploy-vps.sh used to write it;
//! - every answer carries the security headers nginx added.

use std::sync::Arc;

use axum::Router;
use axum::body::Body;
use axum::extract::State;
use axum::http::header::{self, HeaderMap, HeaderValue};
use axum::http::{Method, Response, StatusCode, Uri};
use axum::middleware::map_response;

use crate::assets::{Asset, AssetStore};
use crate::pages::{self, Meta, Page};

/// What the handler needs: the files and the start time reported in `/deployment.json`.
#[derive(Clone)]
pub struct AppState {
    store: Arc<AssetStore>,
    deployment: Arc<str>,
}

impl AppState {
    pub fn new(store: AssetStore) -> Self {
        let deployment = serde_json::json!({
            "service": "kmerhosting-dash",
            "commit": crate::COMMIT,
            "version": crate::VERSION,
            "deployed_at": crate::time::now_rfc3339(),
        })
        .to_string();
        AppState {
            store: Arc::new(store),
            deployment: deployment.into(),
        }
    }
}

pub fn router(state: AppState) -> Router {
    Router::new()
        .fallback(serve)
        .with_state(state)
        .layer(map_response(security_headers))
}

async fn security_headers(mut response: Response<Body>) -> Response<Body> {
    let headers = response.headers_mut();
    headers.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
    headers.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("SAMEORIGIN"));
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("strict-origin-when-cross-origin"),
    );
    response
}

/// A page opened before an update still asks for the files of the version it was loaded with.
/// Answering 404 would leave it on an error screen, so a missing script reloads the page instead,
/// which then loads the current version. It does so once per 20 seconds, to never loop.
const STALE_SCRIPT: &str = r#"const key = "kh-stale-reload";
let last = 0;
try { last = Number(sessionStorage.getItem(key)) || 0; } catch {}
if (Date.now() - last < 20000) throw new Error("This file is not part of the current version.");
let saved = false;
try { sessionStorage.setItem(key, String(Date.now())); saved = true; } catch {}
if (!saved) throw new Error("This file is not part of the current version.");
location.reload();
await new Promise(() => {});
export {};
"#;

/// Content type and body for a built script or style sheet this version does not have.
fn stale_asset(path: &str) -> Option<(&'static str, &'static str)> {
    let name = path.strip_prefix("/assets/")?;
    if name.ends_with(".js") {
        Some(("text/javascript; charset=utf-8", STALE_SCRIPT))
    } else if name.ends_with(".css") {
        Some(("text/css; charset=utf-8", ""))
    } else {
        None
    }
}

async fn serve(State(state): State<AppState>, method: Method, uri: Uri, headers: HeaderMap) -> Response<Body> {
    if method != Method::GET && method != Method::HEAD {
        return Response::builder()
            .status(StatusCode::METHOD_NOT_ALLOWED)
            .header(header::ALLOW, "GET, HEAD")
            .header(header::CONTENT_TYPE, "text/plain; charset=utf-8")
            .body(Body::from("Method Not Allowed"))
            .unwrap_or_default();
    }
    let head = method == Method::HEAD;
    let path = uri.path();

    let response = if path == "/deployment.json" {
        Response::builder()
            .header(header::CONTENT_TYPE, "application/json")
            .header(header::CACHE_CONTROL, "no-store")
            .body(Body::from(state.deployment.to_string()))
            .unwrap_or_default()
    } else if path == "/geo.json" {
        // Visitor country from Cloudflare, for the language suggestion card. Never cached.
        Response::builder()
            .header(header::CONTENT_TYPE, "application/json")
            .header(header::CACHE_CONTROL, "no-store")
            .body(Body::from(geo_json(&headers)))
            .unwrap_or_default()
    } else if let Some(asset) = (!path.ends_with('/') && path != "/index.html")
        .then(|| state.store.get(path))
        .flatten()
    {
        asset_response(path, asset, accepts_gzip(&headers))
    } else if let Some((mime, body)) = stale_asset(path) {
        Response::builder()
            .header(header::CONTENT_TYPE, mime)
            .header(header::CACHE_CONTROL, "no-store")
            .body(Body::from(body))
            .unwrap_or_default()
    } else {
        match pages::resolve(path) {
            Some(Page::App(meta)) => shell(&state.store, meta, StatusCode::OK),
            Some(Page::NotFoundScreen) => shell(&state.store, pages::NOT_FOUND_META, StatusCode::OK),
            Some(Page::Redirect(target)) => Response::builder()
                .status(StatusCode::TEMPORARY_REDIRECT)
                .header(header::LOCATION, target)
                .header(header::CACHE_CONTROL, "no-store")
                .body(Body::empty())
                .unwrap_or_default(),
            None => shell(&state.store, pages::NOT_FOUND_META, StatusCode::NOT_FOUND),
        }
    };

    if head {
        // Same headers as GET, Content-Length included, without the body.
        let length = axum::body::HttpBody::size_hint(response.body()).exact();
        let (mut parts, _) = response.into_parts();
        if let Some(length) = length {
            parts
                .headers
                .entry(header::CONTENT_LENGTH)
                .or_insert(HeaderValue::from(length));
        }
        return Response::from_parts(parts, Body::empty());
    }
    response
}

/// `{"country":"CM"}` from the Cloudflare `CF-IPCountry` header, `{"country":null}` when it is
/// missing or not a two-letter code (Cloudflare sends `XX` or `T1` for unknown and Tor visitors).
fn geo_json(headers: &HeaderMap) -> String {
    let country = headers
        .get("cf-ipcountry")
        .and_then(|value| value.to_str().ok())
        .map(|value| value.trim().to_ascii_uppercase())
        .filter(|value| value.len() == 2 && value.bytes().all(|byte| byte.is_ascii_uppercase()))
        .filter(|value| value != "XX" && value != "T1");
    match country {
        Some(code) => format!(r#"{{"country":"{code}"}}"#),
        None => r#"{"country":null}"#.to_string(),
    }
}

fn accepts_gzip(headers: &HeaderMap) -> bool {
    headers
        .get_all(header::ACCEPT_ENCODING)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(','))
        .any(|part| {
            let mut pieces = part.split(';').map(str::trim);
            let coding = pieces.next().unwrap_or("");
            let refused = pieces.any(|param| {
                param
                    .strip_prefix("q=")
                    .and_then(|q| q.parse::<f32>().ok())
                    .is_some_and(|q| q <= 0.0)
            });
            (coding.eq_ignore_ascii_case("gzip") || coding == "*") && !refused
        })
}

fn asset_response(path: &str, asset: &Asset, gzip: bool) -> Response<Body> {
    let mut builder = Response::builder().header(header::CONTENT_TYPE, asset.mime);
    // Vite names built files after their content: they never change.
    if path.starts_with("/assets/") {
        builder = builder.header(header::CACHE_CONTROL, "public, max-age=31536000, immutable");
    }
    if asset.gzipped {
        builder = builder.header(header::VARY, "Accept-Encoding");
        if gzip {
            return builder
                .header(header::CONTENT_ENCODING, "gzip")
                .body(Body::from(asset.bytes.clone()))
                .unwrap_or_default();
        }
        return builder.body(Body::from(asset.plain().into_owned())).unwrap_or_default();
    }
    builder.body(Body::from(asset.bytes.clone())).unwrap_or_default()
}

/// The application shell (index.html) with `meta` as title and description.
fn shell(store: &AssetStore, meta: Meta, status: StatusCode) -> Response<Body> {
    let html = match store.get("/index.html") {
        Some(index) => with_meta(&String::from_utf8_lossy(&index.plain()), meta),
        None => NOT_BUILT.replace("{title}", &escape(meta.title)),
    };
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
        .header(header::CACHE_CONTROL, "no-cache")
        .body(Body::from(html))
        .unwrap_or_default()
}

const NOT_BUILT: &str = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>{title}</title></head>\
<body><p>The KmerHosting Dashboard interface is not built. Run <code>cd web &amp;&amp; bun run build</code>, \
then rebuild the server.</p></body></html>";

/// Replaces the `<title>` and the description of the shell.
pub fn with_meta(html: &str, meta: Meta) -> String {
    let mut out = replace_between(html, "<title>", "</title>", &escape(meta.title));
    for marker in [
        "<meta name=\"description\" content=\"",
        "<meta property=\"og:description\" content=\"",
    ] {
        out = replace_between(&out, marker, "\"", &escape(meta.description));
    }
    out
}

fn replace_between(source: &str, start: &str, end: &str, value: &str) -> String {
    let Some(from) = source.find(start).map(|i| i + start.len()) else {
        return source.to_string();
    };
    let Some(to) = source[from..].find(end).map(|i| i + from) else {
        return source.to_string();
    };
    format!("{}{}{}", &source[..from], value, &source[to..])
}

fn escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn missing_build_files_reload_the_page() {
        let (mime, body) = stale_asset("/assets/old-abc123.js").unwrap();
        assert!(mime.starts_with("text/javascript"));
        assert!(body.contains("location.reload()"));
        assert_eq!(stale_asset("/assets/old-abc123.css").unwrap().1, "");
        assert!(stale_asset("/assets/logo.png").is_none());
        assert!(stale_asset("/old.js").is_none());
    }

    #[test]
    fn meta_is_replaced() {
        let html = "<head><title>Old</title><meta name=\"description\" content=\"old\"></head>";
        let meta = Meta {
            title: "A & B",
            description: "Say \"hi\"",
        };
        assert_eq!(
            with_meta(html, meta),
            "<head><title>A &amp; B</title><meta name=\"description\" content=\"Say &quot;hi&quot;\"></head>"
        );
    }

    #[test]
    fn gzip_negotiation() {
        let mut headers = HeaderMap::new();
        assert!(!accepts_gzip(&headers));
        headers.insert(header::ACCEPT_ENCODING, HeaderValue::from_static("br, gzip;q=0.8"));
        assert!(accepts_gzip(&headers));
        headers.insert(header::ACCEPT_ENCODING, HeaderValue::from_static("gzip;q=0, br"));
        assert!(!accepts_gzip(&headers));
    }
}
