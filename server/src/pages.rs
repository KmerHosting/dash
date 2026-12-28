//! The dashboard's addresses: the same paths the Next.js export produced (`trailingSlash: true`).
//!
//! Every page is the same application shell (web/index.html); the browser's router picks the
//! screen. The server only needs to know which addresses exist, so that unknown ones get a real
//! 404 status, and which pages carry their own title and description.

/// Dashboard products under `/services/<id>/` (src/lib/portal-data.ts `services`).
pub const SERVICE_IDS: &[&str] = &[
    "domains",
    "email",
    "lxc",
    "shared-directadmin",
    "shared-cpanel",
    "free-hosting",
    "kvm",
    "reseller-hosting",
    "bare-metal",
    "database-hosting",
    "ssl-certificates",
];

/// Developer tools under `/developer/<id>/` (src/lib/portal-data.ts `developerTools`).
pub const DEVELOPER_TOOL_IDS: &[&str] = &["mcp", "sdk", "cli", "developer-api"];

/// Historical deep links kept under `/custom-services/<id>/`.
pub const CUSTOM_SERVICE_IDS: &[&str] = &["shared-hosting", "domains", "kvm-vps"];

/// Pages with a fixed path.
pub const STATIC_PAGES: &[&str] = &[
    "/",
    "/auth-state",
    "/auth/callback",
    "/directadmin-login",
    "/domains",
    "/email-hosting",
    "/forgot-password",
    "/forum/sign-in",
    "/impersonate",
    "/login",
    "/mfa",
    "/newsletter",
    "/newsletter/unsubscribe",
    "/notifications",
    "/oauth/authorize",
    "/order/pay",
    "/partner-agreement",
    "/pay",
    "/pricing",
    "/pricing/domains",
    "/pricing/email-hosting",
    "/pricing/lxc",
    "/pricing/shared-hosting",
    "/register",
    "/reseller-hosting",
    "/reset-password",
    "/shared-hosting",
    "/team-invitation",
];

/// Retired registration steps: the export sent them to `/register/`.
pub const REDIRECTS: &[(&str, &str)] = &[
    ("/complete-registration", "/register/"),
    ("/verify-email", "/register/"),
];

/// Title and description of a page (`<title>` and `<meta name="description">`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Meta {
    pub title: &'static str,
    pub description: &'static str,
}

/// Root metadata (src/app/layout.tsx).
pub const DEFAULT_META: Meta = Meta {
    title: "KmerHosting Dashboard | One account for every service",
    description: "Manage your KmerHosting services, renewals, billing, account credit, API access and profile from one dashboard.",
};

/// The 404 page (src/app/not-found.tsx: "404 Not Found" in the "%s | KmerHosting Dashboard" template).
pub const NOT_FOUND_META: Meta = Meta {
    title: "404 Not Found | KmerHosting Dashboard",
    description: DEFAULT_META.description,
};

/// Pages that set their own metadata in the Next.js app.
const PAGE_META: &[(&str, Meta)] = &[
    (
        "/forum/sign-in",
        Meta {
            title: "Sign in to the community | KmerHosting Dashboard",
            description: "Continue to KmerHosting Community with your KmerHosting account.",
        },
    ),
    (
        "/newsletter",
        Meta {
            title: "Newsletter verification | KmerHosting Dashboard",
            description: "Verify your email before subscribing to the KmerHosting newsletter.",
        },
    ),
    (
        "/newsletter/unsubscribe",
        Meta {
            title: "Newsletter preferences | KmerHosting Dashboard",
            description: "Manage your KmerHosting newsletter subscription.",
        },
    ),
    (
        "/order/pay",
        Meta {
            title: "Pay an order | KmerHosting Dashboard",
            description: "Pay a pending KmerHosting order by card, PayPal, Mobile Money or account credit.",
        },
    ),
    (
        "/partner-agreement",
        Meta {
            title: "Sign your partner agreement | KmerHosting Dashboard",
            description: "Review and sign your KmerHosting Partner Program agreement.",
        },
    ),
];

/// What an address is.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Page {
    /// A dashboard page, answered with the application shell.
    App(Meta),
    /// The 404 screen asked for by name (`/404.html`, `/404/`): shell with a 200 status, as nginx did.
    NotFoundScreen,
    /// A retired address that now lives elsewhere.
    Redirect(&'static str),
}

/// `/login`, `/login/` and `/login/index.html` are the same page.
pub fn normalize(path: &str) -> &str {
    let path = path.strip_suffix("index.html").unwrap_or(path);
    if path.len() > 1 {
        path.trim_end_matches('/')
    } else {
        "/"
    }
}

/// The page at `path`, or `None` when it is not a dashboard address.
pub fn resolve(path: &str) -> Option<Page> {
    if path == "/404.html" {
        return Some(Page::NotFoundScreen);
    }
    let path = normalize(path);
    if path.is_empty() || path == "/" {
        return Some(Page::App(DEFAULT_META));
    }
    if path == "/404" {
        return Some(Page::NotFoundScreen);
    }
    if let Some((_, target)) = REDIRECTS.iter().find(|(from, _)| *from == path) {
        return Some(Page::Redirect(target));
    }
    if STATIC_PAGES.contains(&path) || dynamic(path) {
        let meta = PAGE_META
            .iter()
            .find(|(page, _)| *page == path)
            .map(|(_, meta)| *meta)
            .unwrap_or(DEFAULT_META);
        return Some(Page::App(meta));
    }
    None
}

fn dynamic(path: &str) -> bool {
    let segment = |prefix: &str| path.strip_prefix(prefix).filter(|rest| !rest.contains('/'));
    if let Some(id) = segment("/services/") {
        return SERVICE_IDS.contains(&id);
    }
    if let Some(id) = segment("/developer/") {
        return DEVELOPER_TOOL_IDS.contains(&id);
    }
    if let Some(id) = segment("/custom-services/") {
        return CUSTOM_SERVICE_IDS.contains(&id);
    }
    false
}

/// Every dashboard path (without the trailing slash), for tests and the dev server.
pub fn all_paths() -> Vec<String> {
    let mut paths: Vec<String> = STATIC_PAGES.iter().map(|path| path.to_string()).collect();
    paths.extend(SERVICE_IDS.iter().map(|id| format!("/services/{id}")));
    paths.extend(DEVELOPER_TOOL_IDS.iter().map(|id| format!("/developer/{id}")));
    paths.extend(CUSTOM_SERVICE_IDS.iter().map(|id| format!("/custom-services/{id}")));
    paths
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slash_variants_are_the_same_page() {
        for path in ["/login", "/login/", "/login/index.html"] {
            assert_eq!(resolve(path), Some(Page::App(DEFAULT_META)), "{path}");
        }
        assert_eq!(resolve("/"), Some(Page::App(DEFAULT_META)));
        assert_eq!(resolve("/index.html"), Some(Page::App(DEFAULT_META)));
    }

    #[test]
    fn dynamic_pages_accept_only_known_ids() {
        assert!(resolve("/services/lxc/").is_some());
        assert!(resolve("/developer/mcp").is_some());
        assert!(resolve("/custom-services/kvm-vps/").is_some());
        assert_eq!(resolve("/services/unknown/"), None);
        assert_eq!(resolve("/services/lxc/extra/"), None);
        assert_eq!(resolve("/developer/"), None);
    }

    #[test]
    fn retired_steps_redirect_to_registration() {
        assert_eq!(resolve("/verify-email/"), Some(Page::Redirect("/register/")));
        assert_eq!(resolve("/complete-registration"), Some(Page::Redirect("/register/")));
    }

    #[test]
    fn pages_keep_their_metadata() {
        let Some(Page::App(meta)) = resolve("/partner-agreement/") else {
            panic!("missing page")
        };
        assert_eq!(meta.title, "Sign your partner agreement | KmerHosting Dashboard");
        let Some(Page::App(meta)) = resolve("/newsletter/unsubscribe/") else {
            panic!("missing page")
        };
        assert_eq!(meta.description, "Manage your KmerHosting newsletter subscription.");
        let Some(Page::App(meta)) = resolve("/order/pay/") else {
            panic!("missing page")
        };
        assert_eq!(meta.title, "Pay an order | KmerHosting Dashboard");
    }

    #[test]
    fn unknown_addresses_are_not_pages() {
        for path in ["/admin", "/wp-login.php", "/login/extra", "/pricing/vps/"] {
            assert_eq!(resolve(path), None, "{path}");
        }
        assert_eq!(resolve("/404.html"), Some(Page::NotFoundScreen));
    }

    #[test]
    fn every_listed_path_resolves() {
        for path in all_paths() {
            assert!(matches!(resolve(&path), Some(Page::App(_))), "{path}");
            assert!(matches!(resolve(&format!("{path}/")), Some(Page::App(_))), "{path}/");
        }
    }
}
