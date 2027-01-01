import { allowed, consent, onConsentChange, onWithdraw } from "@/lib/consent";

// A referral or affiliate link may land on any dash address (kmerhosting.com forwards ?ref=CODE).
// With the affiliation choice, the code is kept in this tab until the account exists. Without it,
// the code only serves the page that was opened with it: it stays in the address up to the sign-up
// and nothing is written. Referral codes have 8-20 characters, affiliate codes 4-20.
const CODE = "kmerhosting_dash_referral_code";
// Optional link name of an affiliate link (?sub=cameroon-telegram), kept next to the code.
const SUB = "kmerhosting_dash_referral_sub";
/** Round trip to Google during a sign-up that started from a partner link: read once, then erased. */
const SIGN_UP = "kmerhosting_dash_signup_referral";

export type Referral = { code: string; sub?: string };

/** The code of an address, also when the address only carries it inside return_to. */
export function referralOf(search: string): Referral | null {
  const params = new URLSearchParams(search);
  const code = params.get("ref")?.trim().toUpperCase() ?? "";
  if (/^[A-Z0-9]{4,20}$/.test(code)) {
    const sub = params.get("sub")?.trim().toLowerCase() ?? "";
    return { code, ...(/^[a-z0-9][a-z0-9_-]{0,39}$/.test(sub) ? { sub } : {}) };
  }
  const back = params.get("return_to");
  const query = back?.indexOf("?") ?? -1;
  return back && query >= 0 ? referralOf(back.slice(query).replace(/([?&])return_to=[^&]*/g, "$1")) : null;
}

/** The same address without the code, for the places that keep an address. */
export function withoutReferral(path: string): string {
  const query = path.indexOf("?");
  if (query < 0) return path;
  const hash = path.indexOf("#", query);
  const params = new URLSearchParams(path.slice(query, hash < 0 ? undefined : hash));
  if (!params.has("ref") && !params.has("sub")) return path;
  params.delete("ref");
  params.delete("sub");
  return `${path.slice(0, query)}${params.size ? `?${params}` : ""}${hash < 0 ? "" : path.slice(hash)}`;
}

let opened: Referral | null = null;

const read = (name: string) => { try { return window.sessionStorage.getItem(name); } catch { return null; } };
const write = (name: string, value: string | undefined) => {
  try {
    if (value) window.sessionStorage.setItem(name, value);
    else window.sessionStorage.removeItem(name);
  } catch { /* storage blocked: the address still has the code */ }
};

function erase() {
  write(CODE, undefined);
  write(SUB, undefined);
}

function keep() {
  if (allowed("m")) {
    if (!opened) return;
    write(CODE, opened.code);
    write(SUB, opened.sub);
  } else if (consent().known) erase();
}

/** Call once, before the router starts. */
export function installReferral() {
  opened = referralOf(window.location.search);
  onWithdraw("m", erase);
  onConsentChange(keep);
  keep();
}

/** The code to attach to the account that was just created or signed in, if there is one. */
export function pendingReferral(): Referral | null {
  const now = referralOf(window.location.search) ?? opened;
  if (now) return now;
  const code = allowed("m") || !consent().known ? read(CODE) : null;
  return code ? { code, sub: read(SUB) ?? undefined } : null;
}

/** Somebody signs up with Google from a partner link: the page is left for a moment. */
export function carryReferralToSignUp() {
  const referral = pendingReferral();
  write(SIGN_UP, referral ? JSON.stringify(referral) : undefined);
}

export function returnedReferral(): Referral | null {
  const carried = read(SIGN_UP);
  write(SIGN_UP, undefined);
  try {
    const value = JSON.parse(carried ?? "null") as Referral | null;
    if (value?.code) return value;
  } catch { /* unreadable: as if nothing was carried */ }
  return pendingReferral();
}

export function clearReferral() {
  opened = null;
  erase();
  write(SIGN_UP, undefined);
}
