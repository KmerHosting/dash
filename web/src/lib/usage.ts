import { installConsent } from "@/lib/consent";
import { hasDashImpersonationSession } from "@/lib/dash-auth-api";
import type { GuestOrderView } from "@/lib/guest-views";
import { installUsage, track, trackPage } from "@/lib/usage-events";
import type { View } from "@/components/dash-app";

// Usage statistics of the dashboard: one fixed key per screen and per control, listed in
// docs/tracking-registry.md. Without the audience choice nothing is counted, and a screen that has
// no key here is never measured. No identifier, domain, name or typed text is ever a key.

export const WEBSITE = "https://kmerhosting.com";

type DetailView = `service:${string}` | `account-service:${string}` | `custom:${string}` | `tool:${string}`;

/** Key of each view. Null: excluded on purpose. A view missing here does not compile. */
export const VIEW_ROUTES: Record<Exclude<View, DetailView>, string | null> = {
  overview: "home",
  "getting-started": "getting_started",
  services: "services",
  "lxc-services": "services.vps",
  domains: "services.domains",
  "email-hosting": "services.email",
  "shared-hosting": "services.hosting",
  "reseller-hosting": "services.reseller",
  "free-hosting": "services.free_hosting",
  "shared-cpanel": "services.hosting_cpanel",
  "shared-directadmin": "services.hosting_directadmin",
  "php-hosting": "services.hosting_php",
  "wordpress-hosting": "services.hosting_wordpress",
  "nodejs-hosting": "services.hosting_nodejs",
  "python-hosting": "services.hosting_python",
  "laravel-hosting": "services.hosting_laravel",
  "free-vps": "services.free_vps",
  "instant-deploy": "services.instant_deploy",
  "database-hosting": "services.databases",
  "custom-plan": "services.custom_plan",
  "custom-services": "services.custom",
  "ip-addresses": "services.ip_addresses",
  "ssl-certificates": "services.ssl",
  pricing: "pricing",
  "pricing-free-hosting": "plans.free_hosting",
  "pricing-domains": "plans.domains",
  "pricing-email": "plans.email",
  "pricing-shared": "plans.hosting",
  "pricing-reseller": "plans.reseller",
  "pricing-lxc": "plans.vps",
  renewals: "billing.renewals",
  "billing-documents": "billing.documents",
  credit: "billing.credit",
  offers: "billing.offers",
  analytics: "billing.usage",
  affiliate: "partners.affiliate",
  referral: "partners.referral",
  reseller: "partners.reseller",
  "developer-tools": "developer.tools",
  notifications: "notifications",
  "support-requests": "support.requests",
  account: "account.profile",
  "account-billing": "account.billing",
  "account-connected": "account.connected",
  // API keys, sign-in security and other people's access.
  keys: null,
  "account-security": null,
  team: null,
};

/** Pages outside the dashboard. Every address that is not here is excluded. */
export const PATH_ROUTES: Record<string, string> = {
  "/login": "account.sign_in",
  "/register": "account.sign_up",
  "/forgot-password": "account.forgot_password",
  "/newsletter/unsubscribe": "newsletter.unsubscribe",
};

export function routeOfView(view: View): string | null {
  if (view.startsWith("account-service:")) return "service.detail";
  if (view.startsWith("service:")) return "service.info";
  if (view.startsWith("tool:")) return "developer.tool";
  if (view.startsWith("custom:")) return "services.custom";
  return VIEW_ROUTES[view as Exclude<View, DetailView>] ?? null;
}

let shown: string | null = null;
/** Called by the dashboard and the guest order page, whose screens do not follow the address. */
export function showScreen(route: string | null) {
  shown = route;
  trackPage();
}
export const showView = (view: View) => showScreen(routeOfView(view));
export const showGuestOrder = (view: GuestOrderView) => showScreen(routeOfView(view));

/** The key of the current screen, or null. Team members opening a customer's account are never counted. */
export function currentRoute(): string | null {
  if (hasDashImpersonationSession()) return null;
  return shown ?? PATH_ROUTES[window.location.pathname.replace(/\/+$/, "") || "/"] ?? null;
}

/** Control key of an item of a fixed list in the code ("menu.shared_hosting"). Never for customer data. */
export function menuKey(id: string, area = "menu") {
  return `${area}.${id.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")}`;
}

export function installUsageStatistics() {
  installUsage({ surface: "dashboard", apiOrigin: WEBSITE, locale: () => document.documentElement.lang || "en", route: currentRoute });
  void installConsent(WEBSITE);
}

// --- Orders ---

export type CheckoutStep = "open" | "plan" | "period" | "domain" | "options" | "storage" | "account" | "review" | "payment" | "confirm" | "done";
export type CheckoutCode =
  | "out_of_stock" | "duplicate_domain" | "domain_unavailable" | "invalid_domain" | "dns_unverified" | "balance_short"
  | "promo_invalid" | "payment_failed" | "plan_unavailable" | "session_expired" | "network" | "other";

const CODES: Array<[RegExp, CheckoutCode]> = [
  [/insufficient|balance|credit_required/, "balance_short"],
  [/out_of_stock|stock|capacity/, "out_of_stock"],
  [/domain.*(in_use|exists|duplicate|taken_here|already)|duplicate|already_(used|hosted|ordered)/, "duplicate_domain"],
  [/domain.*(unavailable|not_available|taken)/, "domain_unavailable"],
  [/dns|nameserver/, "dns_unverified"],
  [/invalid_domain|domain.*(invalid|required)/, "invalid_domain"],
  [/promo/, "promo_invalid"],
  [/plan|availability|closed/, "plan_unavailable"],
  [/session|unauthorized|not_signed|jwt/, "session_expired"],
  [/network|timeout|fetch|unreachable/, "network"],
  [/payment|charge/, "payment_failed"],
];

/** The short word counted for a refusal. The error itself is never sent. */
export function checkoutCode(error: unknown): CheckoutCode {
  const code = String((error as { code?: unknown } | null)?.code ?? "").toLowerCase();
  if (!code) return error instanceof TypeError ? "network" : "other";
  return CODES.find(([pattern]) => pattern.test(code))?.[1] ?? "other";
}

export const checkoutStep = (step: CheckoutStep, outcome: "started" | "ok" | "pending" | "cancelled", plan?: string) =>
  track("checkout_step", { step, outcome, plan_code: plan });
export const checkoutError = (step: CheckoutStep, error: unknown, plan?: string) =>
  track("checkout_error", { step, outcome: "error", code: checkoutCode(error), plan_code: plan });
