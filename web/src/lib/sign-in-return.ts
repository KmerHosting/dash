// Where to go after a sign-in: the return_to path and the product (service=lxc…) asked for on /login/ or
// /register/. Kept for the tab, and for 24 hours in the browser because the email confirmation and the
// password reset links open in a new tab. Used once, then removed.

import { withoutReferral } from "@/lib/referral";

const pathKey = "kmerhosting_dash_sso_return_to";
const productKey = "kmerhosting_dash_sso_product";
const browserKey = "kmerhosting_dash_sign_in_return";
const continuedKey = "kmerhosting_dash_sign_in_continued";
const LIFETIME_MS = 24 * 60 * 60 * 1000;

export type SignInProduct = "domain" | "emails" | "hosting" | "lxc";
export type SignInReturn = { path: string; product: SignInProduct | null };
const NONE: SignInReturn = { path: "", product: null };

/** A path of the same site only: never another address, whatever the browser makes of it. */
export function validReturnPath(value: string) {
  // eslint-disable-next-line no-control-regex
  if (!value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value) || value.length > 500) return false;
  try {
    return new URL(value, "https://dash.kmerhosting.com").origin === "https://dash.kmerhosting.com";
  } catch {
    return false;
  }
}

const asPath = (value: unknown) => (typeof value === "string" && validReturnPath(value) ? value : "");
const asProduct = (value: unknown): SignInProduct | null => (value === "domain" || value === "emails" || value === "hosting" || value === "lxc" ? value : null);

/** What the address of the page asks for. */
function requested(): SignInReturn {
  const params = new URLSearchParams(window.location.search);
  return { path: asPath(params.get("return_to")), product: asProduct(params.get("service")) };
}

/** Keeps what the address asks for, in place of anything asked for before. False when it asks for nothing. */
export function rememberSignInReturn() {
  if (typeof window === "undefined" || !/^\/(?:login|register)(?:\/|$)/.test(window.location.pathname)) return false;
  const { product, ...asked } = requested();
  // A partner code follows its own choice (lib/referral.ts), never this address.
  const path = withoutReferral(asked.path);
  if (!path && !product) return false;
  clearSignInReturn();
  if (path) window.sessionStorage.setItem(pathKey, path);
  if (product) window.sessionStorage.setItem(productKey, product);
  try {
    window.localStorage.setItem(browserKey, JSON.stringify({ path, product, at: Date.now() }));
  } catch {
    // Storage unavailable: the tab still has it.
  }
  return true;
}

/**
 * The sign-in page was opened. A plain visit forgets an older request, so a later sign-in never lands on
 * an old page; the steps of a sign-in that is under way keep it.
 */
export function openSignInPage() {
  if (rememberSignInReturn()) return true;
  const params = new URLSearchParams(window.location.search);
  if (!["email_confirmed", "mfa_resume", "oauth_recovery"].some((name) => params.has(name))) clearSignInReturn();
  return false;
}

/** What was asked for in this tab, otherwise in this browser less than 24 hours ago. */
export function pendingSignInReturn(): SignInReturn {
  if (typeof window === "undefined") return NONE;
  const own = { path: asPath(window.sessionStorage.getItem(pathKey)), product: asProduct(window.sessionStorage.getItem(productKey)) };
  if (own.path || own.product) return own;
  try {
    const kept = JSON.parse(window.localStorage.getItem(browserKey) || "null") as { path?: unknown; product?: unknown; at?: unknown } | null;
    const age = Date.now() - Number(kept?.at);
    if (kept && age >= 0 && age < LIFETIME_MS) return { path: asPath(kept.path), product: asProduct(kept.product) };
    window.localStorage.removeItem(browserKey);
  } catch {
    // Storage unavailable or unreadable: nothing was kept.
  }
  return NONE;
}

export function clearSignInReturn() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(pathKey);
  window.sessionStorage.removeItem(productKey);
  try {
    window.localStorage.removeItem(browserKey);
  } catch {
    // Nothing was kept.
  }
}

/** The sign-in page, still asking for the same thing. */
export function signInHref() {
  const { path, product } = pendingSignInReturn();
  const params = new URLSearchParams();
  if (path) params.set("return_to", path);
  if (product) params.set("service", product);
  return params.size ? `/login/?${params}` : "/login/";
}

/**
 * Whether somebody already signed in goes on without a question. Not twice in a minute for the same
 * address: a page that sends back to the sign-in would otherwise turn in circles.
 */
export function mayContinueAtOnce() {
  const { path, product } = requested();
  const target = `${product ?? ""}:${path}`;
  const [at, last] = (window.sessionStorage.getItem(continuedKey) || "").split("|", 2);
  if (last === encodeURIComponent(target) && Date.now() - Number(at) < 60_000) return false;
  window.sessionStorage.setItem(continuedKey, `${Date.now()}|${encodeURIComponent(target)}`);
  return true;
}
