import { signupEmailErrorFromServer } from "@/lib/signup-email-guard";
import { appUrl } from "@/lib/app-urls";
import { currentSupabaseAccessToken, supabaseBrowser } from "@/lib/supabase-browser";
import { syncDashAuthHint } from "@/lib/dash-auth-hint";
import { tr } from "@/lib/ui-i18n";
import { retryOnce, type Failure } from "@/lib/retry-once";
import { actionName, repeatOf } from "@/lib/request-safety";
import { forgetMemberAccount, may, memberAccessEnded, memberHeaders } from "@/lib/member-account";

export type DashAuthResponse = {
  user: { id: string; email: string; fullName: string; role: string; emailVerifiedAt: string | null; createdAt: string };
};

const apiUrl = import.meta.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const authFunction = "dashboard-auth-v2";
const legacyAuthFunction = "dashboard-auth";
const camerpayFunction = "dashboard-camerpay";
const stripeFunction = "dashboard-stripe";
const serviceInventoryFunction = "dashboard-service-inventory-v2";
const hostingFunction = "dashboard-hosting";
const renewalsFunction = "dashboard-renewals";
const kvmProviderFunction = "dashboard-kvm-provider";
const mcpOAuthFunction = "dashboard-mcp-oauth";
const domainProviderFunction = "dashboard-spaceship-provider";
const productGatewayFunction = "dashboard-product-gateway";
const pricingFunction = "dashboard-pricing";
const ordersFunction = "dashboard-orders";
const teamFunction = "dashboard-team";
const productReturnPathKey = "kmerhosting_dash_sso_return_to";
const impersonationSessionKey = "kmerhosting_dash_impersonation";

// Added only when the server could not be reached or failed without a specific reason.
export const dashSupportGuidance = "Try again. If it keeps happening, contact support@kmerhosting.com.";
export const dashCreditPath = "/?view=credit";

const insufficientCreditCodes = new Set(["insufficient_credit", "insufficient_central_credit"]);

// Promo code and free offer errors get one short message whatever product API sent them,
// without the support tail.
export const promoErrorMessages: Record<string, string> = {
  promo_code_invalid: "This promo code is invalid.",
  promo_code_expired: "This promo code has expired.",
  promo_code_not_started: "This promo code is not active yet.",
  promo_code_already_used: "You have already used this promo code.",
  promo_code_not_with_free_grant: "A promo code cannot be combined with a free offer.",
  invalid_promo_request: "Enter a promo code.",
  promo_quote_failed: "Unable to check this promo code.",
  free_grant_not_found: "This free offer is not available.",
  free_grant_already_claimed: "This free offer has already been claimed.",
  free_grant_expired: "This free offer has expired.",
};

// Refusals on somebody else's account, and answers of the Team page.
const teamErrorMessages: Record<string, string> = {
  member_route_not_allowed: "Only the owner of this account can do this.",
  member_permission_required: "You do not have permission to do this on this account. Ask its owner.",
  member_access_ended: "You no longer have access to this account.",
  team_not_allowed: "You cannot give or change these permissions. Ask the owner of the account.",
  team_own_email: "This is the email of the account's owner.",
  team_already_member: "This person already works on the account.",
  team_limit_reached: "The account has no place left. Remove a person or an invitation first.",
  team_not_found: "This person or invitation is no longer there.",
  team_email_invalid: "Enter a valid email address.",
  team_too_many_invitations: "Too many invitations today. Try again tomorrow.",
  invitation_not_found: "This invitation is no longer valid. Ask for a new one.",
};

export function promoErrorMessage(code: unknown) {
  return promoErrorMessages[String(code || "")] || null;
}

export function isInsufficientCreditMessage(message: unknown) {
  const value = String(message || "").toLowerCase();
  return value.includes("insufficient_credit")
    || value.includes("insufficient central credit")
    || (value.includes("insufficient") && value.includes("credit"))
    || value.includes("not enough credit")
    || (value.includes("credit") && value.includes("negative"))
    || (value.includes("credit") && (value.includes("add enough") || value.includes("keep enough") || value.includes("top up") || value.includes("top-up") || value.includes("review account credit")));
}

export function isInsufficientCreditError(error: unknown) {
  if (error instanceof DashAuthError && insufficientCreditCodes.has(error.code)) return true;
  return isInsufficientCreditMessage(error instanceof Error ? error.message : error);
}

/** Payment page of the pending order a checkout kept when credit was short, if any. */
export function pendingOrderPayPath(error: unknown) {
  if (!(error instanceof DashAuthError)) return null;
  const order = error.details?.order as { payPath?: unknown } | undefined;
  const path = typeof order?.payPath === "string" ? order.payPath : "";
  return /^\/order\/pay\/\?t=[A-Za-z0-9_-]{43,100}$/.test(path) ? path : null;
}

export function withDashSupportGuidance(message: string) {
  const value = String(message || "Something went wrong.").trim();
  if (value.toLowerCase().includes("support@kmerhosting.com")) return value;
  return `${value} ${tr(dashSupportGuidance)}`;
}

// Specific server errors already say what to do; only unexplained failures get the support line.
const genericServerErrorCodes = new Set(["request_failed", "internal_error", "upstream_invalid_response", "product_request_failed"]);
function needsSupportGuidance(code: string, status?: number) {
  return code === "network_error" || (typeof status === "number" && status >= 500 && genericServerErrorCodes.has(code));
}

export class DashAuthError extends Error {
  constructor(
    message: string,
    public code = "request_failed",
    public details: Record<string, unknown> | null = null,
    /** HTTP status of the failed request; undefined when the request never reached the server. */
    public status?: number,
  ) {
    const promoMessage = promoErrorMessage(code) || teamErrorMessages[code];
    super(promoMessage ? tr(promoMessage) : needsSupportGuidance(code, status) ? withDashSupportGuidance(message) : message);
  }
}

function validProductReturnPath(value: string) {
  return value.startsWith("/") && !value.startsWith("//") && !value.includes("\\") && value.length <= 500;
}

export function captureRequestedReturnPath() {
  if (typeof window === "undefined") return;
  const value = new URLSearchParams(window.location.search).get("return_to") || "";
  if (validProductReturnPath(value)) window.sessionStorage.setItem(productReturnPathKey, value);
}

function pendingProductReturnPath() {
  if (typeof window === "undefined") return "";
  const value = window.sessionStorage.getItem(productReturnPathKey) || "";
  return validProductReturnPath(value) ? value : "";
}

function clearProductReturnPath() {
  if (typeof window !== "undefined") window.sessionStorage.removeItem(productReturnPathKey);
}

export function hasDashImpersonationSession() {
  return typeof window !== "undefined" && Boolean(window.sessionStorage.getItem(impersonationSessionKey));
}

export async function hasDashSession() {
  if (hasDashImpersonationSession()) return true;
  const { data, error } = await supabaseBrowser.auth.getClaims();
  return !error && Boolean(data?.claims?.sub);
}

/** The Supabase project answers, whatever it says. */
async function backendReachable() {
  const response = await fetch(`${apiUrl}/auth/v1/health`, { headers: { apikey: publishableKey! }, cache: "no-store" });
  return response.status < 500;
}

/** An action that failed again after its retry, for the Admin Console. Its content is never sent. */
export async function reportFailure(failure: Failure) {
  const accessToken = await currentSupabaseAccessToken().catch(() => null);
  await fetch(`${apiUrl}/functions/v1/${legacyAuthFunction}/ops/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: publishableKey!, ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    body: JSON.stringify(failure),
  });
}

/** POST to an Edge Function, sent once more when nobody answered and a repeat is harmless. */
function callFunction(functionName: string, path: string, body: Record<string, unknown>, headers: () => Promise<Record<string, string>>) {
  // One text for both attempts: a repeated payment carries the same key.
  const payload = JSON.stringify(body);
  return retryOnce(async () => fetch(`${apiUrl}/functions/v1/${functionName}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: publishableKey!, ...(await headers()) },
    body: payload,
  }), { action: actionName(functionName, path, body), repeat: repeatOf(functionName, path, body), reachable: backendReachable, report: reportFailure });
}

async function dashFunction<T>(functionName: string, path: string, body: Record<string, unknown>): Promise<T> {
  if (!apiUrl || !publishableKey) throw new DashAuthError("Dashboard authentication is not configured.", "configuration_missing");
  const member = memberHeaders(functionName, path);
  if (!member) throw new DashAuthError("", "member_route_not_allowed", null, 403);
  const response = await callFunction(functionName, path, body, async () => {
    const accessToken = await currentSupabaseAccessToken();
    const impersonation = typeof window === "undefined" ? null : window.sessionStorage.getItem(impersonationSessionKey);
    return { ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...(impersonation ? { "x-kmerhosting-impersonation": impersonation } : member) };
  });
  if (!response) throw new DashAuthError(tr("KmerHosting could not be reached."), "network_error");
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = payload?.error;
    if (response.status === 401 && ["session_expired", "session_required", "impersonation_expired", "impersonation_unavailable"].includes(String(error?.code || ""))) {
      const wasImpersonating = typeof window !== "undefined" && Boolean(window.sessionStorage.getItem(impersonationSessionKey));
      clearImpersonationSession();
      forgetMemberAccount();
      syncDashAuthHint(null);
      if (!wasImpersonating || ["session_expired", "session_required"].includes(String(error?.code || ""))) {
        await supabaseBrowser.auth.signOut({ scope: "local" }).catch(() => undefined);
      }
    }
    if (error?.code === "member_access_ended") memberAccessEnded();
    throw new DashAuthError(
      error?.message || "Unable to complete this request.",
      error?.code,
      error?.details && typeof error.details === "object" ? error.details : null,
      response.status,
    );
  }
  return payload as T;
}

// One card per server: an LXC server listed under its own id ("lxc:<id>") or as an old mirror row
// ("legacy:<id>") is dropped when the central inventory ("service:<id>") already lists LXC servers.
function withoutRepeatedServers<T>(result: T): T {
  const payload = result as { services?: Array<{ id?: string; category?: string; name?: string }> } | null;
  if (!payload || !Array.isArray(payload.services)) return result;
  const central = payload.services.some((item) => String(item.id || "").startsWith("service:") && /lxc/i.test(String(item.category || "")));
  if (!central) return result;
  const services = payload.services.filter((item) => {
    const id = String(item.id || "");
    if (id.startsWith("lxc:")) return false;
    return !(id.startsWith("legacy:") && /^LXC VPS\s·/.test(String(item.name || "")));
  });
  return { ...(payload as object), services } as T;
}

/**
 * Login-attempt journal (KmerHosting/kmerhosting-supabase#44): sign-ins go from the browser to
 * Supabase Auth, so the outcome is reported to dashboard-auth, which adds the IP and country from
 * the request. Never waits and never fails the sign-in.
 */
export function reportLoginAttempt(method: "password" | "google" | "github" | "password_reset", result: "success" | "failure", email: string, reason = "") {
  void dashFunction(legacyAuthFunction, "/auth/attempt", { method, result, email, reason, page: currentPage() }).catch(() => undefined);
}

/** Page the attempt was made on (entry path in the journal), without the query string. */
function currentPage() {
  return typeof window === "undefined" ? "" : window.location.pathname.slice(0, 60);
}

/**
 * Failed sign-up (rate limit, captcha, other Supabase Auth errors), for the Admin Console. The
 * Auth hook records its own refusals (blocked domain, invalid address), so those are skipped here.
 */
export function reportSignupFailure(email: string, error: { code?: string; message?: string; status?: number }) {
  if (signupEmailErrorFromServer(String(error.message || ""))) return;
  // Status 0: the browser got no answer (connection lost, request timed out).
  const reason = String(error.code || (error.status ? `http_${error.status}` : error.status === 0 ? "network_error" : "unknown"));
  void dashFunction(legacyAuthFunction, "/auth/attempt", { method: "signup", result: "failure", email, reason, provider: "email", page: currentPage() }).catch(() => undefined);
}

export async function dashAuth<T>(path: string, body: Record<string, unknown>): Promise<T> {
  captureRequestedReturnPath();

  if (path.startsWith("/oauth/")) {
    // The dash exposes OAuth below /oauth/*, while the Edge Function
    // routes are mounted directly at /authorize, /token, and /revoke.
    return dashFunction<T>(mcpOAuthFunction, path.replace(/^\/oauth(?=\/|$)/, ""), body);
  }

  if (path === "/auth/impersonate/exchange" || path === "/auth/impersonate/stop") {
    return dashFunction<T>(legacyAuthFunction, path, body);
  }

  if (path === "/sso/launch") {
    const product = String(body.product || "").trim().toLowerCase();
    const requestedReturnPath = typeof body.returnPath === "string" && validProductReturnPath(body.returnPath) ? body.returnPath : "";
    const returnPath = requestedReturnPath || pendingProductReturnPath();
    // Shared Hosting, Domains and Email Hosting live in the dash: no separate portal to open.
    const dashView: Record<string, string> = { hosting: "shared-hosting", domain: "domains", emails: "email-hosting" };
    if (dashView[product]) {
      clearProductReturnPath();
      return { authorizeUrl: `/?view=${dashView[product]}` } as T;
    }

    const result = await dashFunction<T>(authFunction, path, {
      ...body,
      ...(returnPath ? { returnPath } : {}),
    });

    clearProductReturnPath();
    const launch = result as { authorizeUrl?: unknown };
    return (typeof launch?.authorizeUrl === "string" ? { ...launch, authorizeUrl: appUrl(launch.authorizeUrl) } : result) as T;
  }

  if (path === "/account/camerpay/initiate") {
    return dashFunction<T>(camerpayFunction, "/initiate", body);
  }

  if (path === "/account/camerpay/status") {
    // Card recharges carry their own reference prefix and are tracked by the card payment function.
    const reference = String((body as { invoiceId?: unknown } | undefined)?.invoiceId ?? "");
    if (reference.startsWith("KH-CARD-")) return dashFunction<T>(stripeFunction, "/status", body);
    return dashFunction<T>(camerpayFunction, "/status", body);
  }

  if (path.startsWith("/account/stripe/")) {
    return dashFunction<T>(stripeFunction, path.slice("/account/stripe".length), body);
  }

  if (path === "/account/summary" || path === "/account/analysis" || path === "/account/network" || path === "/account/lxc-usage") {
    const result = await dashFunction<T>(serviceInventoryFunction, `?path=${encodeURIComponent(path)}`, body);
    return path === "/account/network" || path === "/account/lxc-usage" ? result : withoutRepeatedServers(result);
  }

  return dashFunction<T>(authFunction, path, body);
}

export async function dashDownload(path: string, body: Record<string, unknown>) {
  if (!apiUrl || !publishableKey) throw new DashAuthError("Dashboard authentication is not configured.", "configuration_missing");

  const impersonationToken = typeof window !== "undefined"
    ? window.sessionStorage.getItem(impersonationSessionKey)
    : null;
  const accessToken = await currentSupabaseAccessToken();

  // Customer sessions authenticate with Supabase. Admin customer-view sessions
  // authenticate with the short-lived impersonation capability and do not
  // necessarily have a customer Supabase session in the browser.
  if (!accessToken && !impersonationToken) {
    throw new DashAuthError("Sign in to download this document.", "session_required");
  }
  const member = memberHeaders(authFunction, path);
  if (!member) throw new DashAuthError("", "member_route_not_allowed", null, 403);

  const response = await fetch(`${apiUrl}/functions/v1/${authFunction}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: publishableKey,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(impersonationToken ? { "x-kmerhosting-impersonation": impersonationToken } : member),
    },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!response) throw new DashAuthError(tr("KmerHosting could not be reached."), "network_error");

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const error = payload?.error;
    if (response.status === 401 && ["session_expired", "session_required", "impersonation_expired", "impersonation_unavailable"].includes(String(error?.code || ""))) {
      const wasImpersonating = Boolean(impersonationToken);
      clearImpersonationSession();
      forgetMemberAccount();
      syncDashAuthHint(null);
      if (!wasImpersonating || ["session_expired", "session_required"].includes(String(error?.code || ""))) {
        await supabaseBrowser.auth.signOut({ scope: "local" }).catch(() => undefined);
      }
    }
    throw new DashAuthError(
      error?.message || "Unable to download this document.",
      error?.code,
      error?.details && typeof error.details === "object" ? error.details : null,
      response.status,
    );
  }

  return {
    blob: await response.blob(),
    filename: response.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] || "kmerhosting-document.pdf",
  };
}

export async function dashHosting<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  if (path === "/summary") {
    return dashFunction<T>(serviceInventoryFunction, `?path=${encodeURIComponent("/hosting/summary")}`, body);
  }
  return dashFunction<T>(hostingFunction, path, body);
}

export type CustomOffer = {
  id: string; code: string; name: string; price: number; vcpu: number; ramMb: number; diskGb: number;
  trafficTb: number; snapshots: number; features: string[]; expiresAt: string | null;
  ordered: boolean; instanceId: string | null;
};

/** LXC plans built for this customer by KmerHosting (dashboard-lxc-offers). */
export async function dashCustomOffers() {
  return dashFunction<{ offers: CustomOffer[] }>("dashboard-lxc-offers", "", { action: "mine" });
}

export async function dashRenewals<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  return dashFunction<T>(renewalsFunction, path, body);
}

export async function dashKvm<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  return dashFunction<T>(kvmProviderFunction, `?path=${encodeURIComponent(path)}`, body);
}

export async function dashDomainProvider<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  return dashFunction<T>(domainProviderFunction, `?path=${encodeURIComponent(path)}`, body);
}

// The gateway signs the user in to the product on each call, and the product
// creates its local account on the first sign-in. Parallel first calls would
// all try to create that account at once, so they wait for the first call to
// a product to finish. Later calls run in parallel as before.
const productWarmup = new Map<string, Promise<unknown>>();

export async function dashProduct<T>(product: "domain" | "emails" | "hosting", service: string, path = "/", payload: Record<string, unknown> = {}, options: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; query?: Record<string, unknown> } = {}): Promise<T> {
  const call = () => dashFunction<T>(productGatewayFunction, "", {
    product,
    service,
    path,
    method: options.method || "POST",
    payload,
    query: options.query || {},
  });
  const pending = productWarmup.get(product);
  if (pending) {
    await pending.catch(() => undefined);
    return call();
  }
  const first = call();
  productWarmup.set(product, first);
  // A failed first call should not block or poison the next attempt.
  first.catch(() => productWarmup.delete(product));
  return first;
}

/** People on an account and their invitations (dashboard-team). */
export async function dashTeam<T>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  return dashFunction<T>(teamFunction, path, body);
}

/** Orders of the signed-in customer (dashboard-orders). */
export async function dashOrders<T>(path: "/list" | "/pay-with-credit", body: Record<string, unknown> = {}): Promise<T> {
  return dashFunction<T>(ordersFunction, path, body);
}

/** Recharges of the signed-in customer: list and abandon (dashboard-camerpay). */
export async function dashTopups<T>(path: "/list" | "/abandon", body: Record<string, unknown> = {}): Promise<T> {
  return dashFunction<T>(camerpayFunction, path, body);
}

/**
 * Public order payment page calls. The session, when there is one, is sent so the server can tell
 * the owner apart; a missing or expired session never signs the visitor out here.
 */
export async function orderPublic<T>(functionName: "dashboard-orders" | "dashboard-camerpay", path: string, body: Record<string, unknown>): Promise<T> {
  if (!apiUrl || !publishableKey) throw new DashAuthError("Dashboard authentication is not configured.", "configuration_missing");
  const response = await callFunction(functionName, path, body, async (): Promise<Record<string, string>> => {
    const accessToken = hasDashImpersonationSession() ? null : await currentSupabaseAccessToken().catch(() => null);
    if (!accessToken) return {};
    // On somebody else's account, the order page can offer that account's credit.
    const member = functionName === "dashboard-orders" && may("billing.view") && may("billing.spend") ? memberHeaders(functionName, path) : null;
    return { Authorization: `Bearer ${accessToken}`, ...member };
  });
  if (!response) throw new DashAuthError(tr("KmerHosting could not be reached."), "network_error");
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = payload?.error;
    // No longer a member of the open account: the page stays public.
    if (error?.code === "member_access_ended" && path === "/public/view") {
      forgetMemberAccount();
      return orderPublic<T>(functionName, path, body);
    }
    throw new DashAuthError(error?.message || "Unable to complete this request.", error?.code, null, response.status);
  }
  return payload as T;
}

export async function dashPricing<T>(): Promise<T> {
  return dashFunction<T>(pricingFunction, "", {});
}


export function pendingReturnPath() {
  if (typeof window === "undefined") return "";
  const value = window.sessionStorage.getItem(productReturnPathKey) || "";
  return validProductReturnPath(value) ? value : "";
}

export function clearPendingReturnPath() {
  if (typeof window !== "undefined") window.sessionStorage.removeItem(productReturnPathKey);
}

/** Supabase Auth owns persistence and refresh tokens; custom session storage is retired. */
export async function clearDashSession() {
  forgetMemberAccount();
  clearImpersonationSession();
  syncDashAuthHint(null);
  await supabaseBrowser.auth.signOut({ scope: "local" });
}

export function saveImpersonationSession(token: string) {
  forgetMemberAccount();
  if (typeof window !== "undefined") window.sessionStorage.setItem(impersonationSessionKey, token);
}

export function clearImpersonationSession() {
  if (typeof window !== "undefined") window.sessionStorage.removeItem(impersonationSessionKey);
}

export function savePendingAuth(email: string, flow: "registration" | "password_reset") {
  window.sessionStorage.setItem("kmerhosting_dash_pending_email", email);
  window.sessionStorage.setItem("kmerhosting_dash_pending_flow", flow);
}

export function saveRegistrationTicket(token: string) {
  window.sessionStorage.setItem("kmerhosting_dash_registration_ticket", token);
}

export function registrationTicket() {
  return typeof window === "undefined" ? "" : window.sessionStorage.getItem("kmerhosting_dash_registration_ticket") || "";
}

export function pendingEmail() {
  return typeof window === "undefined" ? "" : window.sessionStorage.getItem("kmerhosting_dash_pending_email") || "";
}

/** Error of a public partner-program call: the backend message as is (it already says what to do). */
export class PartnerRequestError extends Error {
  constructor(message: string, public code: string, public status?: number) {
    super(message);
  }
}

/** Public partner-program calls (signing page): no session, so a signed-in account never interferes. */
export async function partnerProgramPublic<T>(body: Record<string, unknown>): Promise<T> {
  if (!apiUrl || !publishableKey) throw new PartnerRequestError("The signing service is not configured.", "configuration_missing");
  const response = await fetch(`${apiUrl}/functions/v1/partner-program`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: publishableKey },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!response) throw new PartnerRequestError("You appear to be offline. Check your connection and try again.", "network_error");
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new PartnerRequestError(payload?.error?.message || "Unable to complete this request.", payload?.error?.code || "request_failed", response.status);
  return payload as T;
}

/**
 * Partner-program calls as the signed-in customer (pending agreement on their account).
 * Returns null when nobody is signed in; never signs the visitor out.
 */
export async function partnerProgramAccount<T>(body: Record<string, unknown>): Promise<T | null> {
  if (!apiUrl || !publishableKey) throw new PartnerRequestError("The signing service is not configured.", "configuration_missing");
  if (!(await hasDashSession())) return null;
  if (!memberHeaders("partner-program", "")) return null;
  const response = await callFunction("partner-program", "", body, async () => {
    const accessToken = await currentSupabaseAccessToken();
    const impersonation = typeof window !== "undefined" ? window.sessionStorage.getItem(impersonationSessionKey) : null;
    return { ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...(impersonation ? { "x-kmerhosting-impersonation": impersonation } : {}) };
  });
  if (!response) throw new PartnerRequestError("You appear to be offline. Check your connection and try again.", "network_error");
  if (response.status === 401) return null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new PartnerRequestError(payload?.error?.message || "Unable to complete this request.", payload?.error?.code || "request_failed", response.status);
  return payload as T;
}

// Review invitation (dashboard-auth-v2, logic in _shared/review-invite.ts). Off until a link is set.
export async function dashReviewInvite() {
  return dashAuth<{ show: boolean; url: string | null }>("/account/review-invite", {});
}
export async function dashReviewInviteAnswer(answer: "opened" | "declined") {
  return dashAuth<{ ok: boolean }>("/account/review-invite/answer", { answer });
}

// Refund requests: 30 days for Shared Hosting, 72 hours for the first paid VPS (dashboard-auth-v2, logic in _shared/refund-requests.ts).
export async function dashRefunds<T>(path: "/account/refunds" | "/account/refunds/create", body: Record<string, unknown> = {}): Promise<T> {
  return dashAuth<T>(path, body);
}
