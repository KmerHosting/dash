//! The server answers like the former nginx site.

use axum::body::Body;
use axum::http::{Method, Request, StatusCode, header};
use http_body_util::BodyExt;
use kmerhosting_dash::assets::AssetStore;
use kmerhosting_dash::http::{AppState, router};
use kmerhosting_dash::pages;
use tower::ServiceExt;

const INDEX: &str = "<!doctype html><html><head><title>KmerHosting Dashboard | One account for every service</title>\
<meta name=\"description\" content=\"Manage your KmerHosting services.\"></head><body><div id=\"root\"></div></body></html>";

fn app() -> axum::Router {
    let mut store = AssetStore::default();
    store.insert("/index.html", INDEX.as_bytes().to_vec());
    store.insert("/assets/index-abc123.js", b"console.log(1)".to_vec());
    store.insert("/brand/logo_transparent_white.png", vec![0x89, b'P', b'N', b'G']);
    store.insert("/health.json", br#"{"status":"ok"}"#.to_vec());
    store.insert("/manifest.webmanifest", br#"{"name":"KmerHosting Dashboard"}"#.to_vec());
    router(AppState::new(store))
}

async fn get(uri: &str) -> (StatusCode, axum::http::HeaderMap, String) {
    request(Method::GET, uri, None).await
}

async fn request(method: Method, uri: &str, encoding: Option<&str>) -> (StatusCode, axum::http::HeaderMap, String) {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(encoding) = encoding {
        builder = builder.header(header::ACCEPT_ENCODING, encoding);
    }
    let response = app().oneshot(builder.body(Body::empty()).unwrap()).await.unwrap();
    let status = response.status();
    let headers = response.headers().clone();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    (status, headers, String::from_utf8_lossy(&bytes).into_owned())
}

#[tokio::test]
async fn smoke_checks_pass() {
    // .github/smoke-checks.txt of the dashboard.
    for path in ["/", "/login/", "/register/", "/shared-hosting/"] {
        let (status, _, body) = get(path).await;
        assert_eq!(status, StatusCode::OK, "{path}");
        assert!(body.contains("KmerHosting Dashboard"), "{path}");
    }
    let (status, headers, _) = get("/brand/logo_transparent_white.png").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CONTENT_TYPE], "image/png");
}

#[tokio::test]
async fn every_page_is_served_with_and_without_slash() {
    for path in pages::all_paths() {
        let (status, headers, _) = get(&path).await;
        assert_eq!(status, StatusCode::OK, "{path}");
        assert_eq!(headers[header::CONTENT_TYPE], "text/html; charset=utf-8");
        let (status, _, _) = get(&format!("{}/", path.trim_end_matches('/'))).await;
        assert_eq!(status, StatusCode::OK, "{path}/");
    }
    // OAuth consent keeps its query string and is never redirected.
    let (status, _, _) = get("/oauth/authorize?client_id=abc&redirect_uri=https%3A%2F%2Fexample.com").await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn unknown_addresses_get_the_404_screen() {
    let (status, headers, body) = get("/no-such-page/").await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(headers[header::CONTENT_TYPE], "text/html; charset=utf-8");
    assert!(body.contains("<title>404 Not Found | KmerHosting Dashboard</title>"));
    let (status, _, _) = get("/brand/missing.png").await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    let (status, _, body) = get("/404.html").await;
    assert_eq!(status, StatusCode::OK);
    assert!(body.contains("404 Not Found"));
}

#[tokio::test]
async fn pages_carry_their_title() {
    let (_, _, body) = get("/partner-agreement/").await;
    assert!(body.contains("<title>Sign your partner agreement | KmerHosting Dashboard</title>"));
    assert!(body.contains("content=\"Review and sign your KmerHosting Partner Program agreement.\""));
    let (status, _, body) = get("/order/pay/?t=abc").await;
    assert_eq!(status, StatusCode::OK);
    assert!(body.contains("<title>Pay an order | KmerHosting Dashboard</title>"));
    let (_, _, body) = get("/login/").await;
    assert!(body.contains("<title>KmerHosting Dashboard | One account for every service</title>"));
}

#[tokio::test]
async fn retired_registration_steps_redirect() {
    for path in ["/verify-email/", "/complete-registration"] {
        let (status, headers, _) = get(path).await;
        assert_eq!(status, StatusCode::TEMPORARY_REDIRECT, "{path}");
        assert_eq!(headers[header::LOCATION], "/register/");
    }
}

#[tokio::test]
async fn security_headers_on_every_answer() {
    for path in ["/", "/assets/index-abc123.js", "/missing", "/deployment.json"] {
        let (_, headers, _) = get(path).await;
        assert_eq!(headers[header::X_CONTENT_TYPE_OPTIONS], "nosniff", "{path}");
        assert_eq!(headers[header::X_FRAME_OPTIONS], "SAMEORIGIN", "{path}");
        assert_eq!(
            headers[header::REFERRER_POLICY],
            "strict-origin-when-cross-origin",
            "{path}"
        );
    }
}

#[tokio::test]
async fn built_files_are_gzipped_and_cached() {
    let (status, headers, _) = request(Method::GET, "/assets/index-abc123.js", Some("gzip, br")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CONTENT_ENCODING], "gzip");
    assert_eq!(headers[header::CACHE_CONTROL], "public, max-age=31536000, immutable");
    assert_eq!(headers[header::VARY], "Accept-Encoding");
    let (_, headers, body) = request(Method::GET, "/assets/index-abc123.js", None).await;
    assert!(headers.get(header::CONTENT_ENCODING).is_none());
    assert_eq!(body, "console.log(1)");
    let (_, headers, _) = get("/manifest.webmanifest").await;
    assert_eq!(headers[header::CONTENT_TYPE], "application/manifest+json");
    let (_, headers, _) = get("/").await;
    assert_eq!(headers[header::CACHE_CONTROL], "no-cache");
}

#[tokio::test]
async fn deployment_reports_the_commit() {
    let (status, headers, body) = get("/deployment.json").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CACHE_CONTROL], "no-store");
    let json: serde_json::Value = serde_json::from_str(&body).unwrap();
    assert_eq!(json["service"], "kmerhosting-dash");
    assert_eq!(json["commit"], kmerhosting_dash::COMMIT);
    assert!(json["deployed_at"].as_str().unwrap().ends_with('Z'));
}

#[tokio::test]
async fn only_get_and_head() {
    let (status, headers, _) = request(Method::POST, "/login/", None).await;
    assert_eq!(status, StatusCode::METHOD_NOT_ALLOWED);
    assert_eq!(headers[header::ALLOW], "GET, HEAD");
    let (status, head_headers, body) = request(Method::HEAD, "/login/", None).await;
    assert_eq!(status, StatusCode::OK);
    assert!(body.is_empty());
    // HEAD announces the length of the page GET would send.
    let (_, _, page) = get("/login/").await;
    assert_eq!(head_headers[header::CONTENT_LENGTH], page.len().to_string().as_str());
}

#[tokio::test]
async fn geo_reports_the_cloudflare_country() {
    async fn geo(country: Option<&str>) -> (StatusCode, axum::http::HeaderMap, String) {
        let mut builder = Request::builder().uri("/geo.json");
        if let Some(country) = country {
            builder = builder.header("cf-ipcountry", country);
        }
        let response = app().oneshot(builder.body(Body::empty()).unwrap()).await.unwrap();
        let status = response.status();
        let headers = response.headers().clone();
        let bytes = response.into_body().collect().await.unwrap().to_bytes();
        (status, headers, String::from_utf8_lossy(&bytes).into_owned())
    }
    let (status, headers, body) = geo(Some("cm")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CACHE_CONTROL], "no-store");
    assert_eq!(body, r#"{"country":"CM"}"#);
    for unknown in [None, Some("XX"), Some("T1"), Some("CMR"), Some("1A")] {
        let (_, _, body) = geo(unknown).await;
        assert_eq!(body, r#"{"country":null}"#, "{unknown:?}");
    }
}
