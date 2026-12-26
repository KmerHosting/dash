// Where a notification should take the customer. Producers write `action_url` in several shapes
// ("/?view=credit", "/shared-hosting/", "https://dash.kmerhosting.com/?view=credit", product sites
// like https://lxc.kmerhosting.com/..., and a few legacy email-hosting paths), and some leave it
// empty. This turns all of them into either a dash view or an outside link.

import { appUrl } from "@/lib/app-urls";

export type NotificationTarget =
  | { kind: "view"; view: string; url: string }
  | { kind: "external"; url: string };

const DASH_HOST = "dash.kmerhosting.com";
// A test copy of the dash (DEPLOY-TEST.md) treats its own address like dash.kmerhosting.com.
const currentHost = typeof window === "undefined" ? DASH_HOST : window.location.hostname;

// Dash path routes (src/app/<slug>/page.tsx) and old paths written by other products.
const PATH_VIEWS: Record<string, string> = {
  "services": "services",
  "custom-services": "custom-services",
  "shared-hosting": "shared-hosting",
  "reseller-hosting": "reseller-hosting",
  "email-hosting": "email-hosting",
  "domains": "domains",
  "notifications": "notifications",
  "pricing": "pricing",
  "dashboard/billing": "credit",
  "dash/billing": "credit",
  "dashboard/domains": "domains",
};

// Used when a notification has no link at all.
const PRODUCT_VIEWS: Record<string, string> = {
  hosting: "services",
  billing: "credit",
  emails: "email-hosting",
  domains: "domains",
  domain: "domains",
  lxc: "lxc-services",
  kvm: "services",
  support: "support-requests",
};

function viewTarget(view: string, search = ""): NotificationTarget {
  const params = new URLSearchParams(search);
  params.set("view", view);
  return { kind: "view", view, url: `/?${params.toString()}` };
}

export function notificationTarget(
  event: { actionUrl: string | null; product: string },
  knownViews: ReadonlySet<string>,
): NotificationTarget | null {
  const raw = (event.actionUrl || "").trim();
  if (raw) {
    let url: URL | null = null;
    try { url = new URL(raw, `https://${DASH_HOST}`); } catch { url = null; }
    if (url && url.protocol === "https:") {
      // The portal's Free VPS page is opened from the dash's own page, which signs the customer in there.
      if (url.hostname === "lxc.kmerhosting.com" && url.pathname.replace(/\/+$/, "") === "/dashboard/free-vps" && knownViews.has("free-vps")) {
        return viewTarget("free-vps");
      }
      if (url.hostname !== DASH_HOST && url.hostname !== currentHost) {
        // Only KmerHosting product sites; anything else is ignored.
        return /(^|\.)kmerhosting\.com$/.test(url.hostname) ? { kind: "external", url: appUrl(url.toString()) } : null;
      }
      const requested = url.searchParams.get("view");
      if (requested && knownViews.has(requested)) return viewTarget(requested, url.search);
      const slug = url.pathname.replace(/^\/+|\/+$/g, "");
      const mapped = PATH_VIEWS[slug];
      if (mapped && knownViews.has(mapped)) return viewTarget(mapped);
      if (!slug && !requested) return null; // "/" is just the home page.
    }
  }
  const fallback = PRODUCT_VIEWS[event.product];
  return fallback && knownViews.has(fallback) ? viewTarget(fallback) : null;
}
