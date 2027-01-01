import { track } from "@/lib/usage-events";

// When a hosting account needs more room. Only real figures count: a limit that could not be read, a
// failed call or an old reading gives no suggestion at all, and never a zero.

export type Quota = { state: "known" | "no_limit" | "unknown"; used: number | null; limit: number | null; percent: number | null };
export type Quotas = Record<"disk" | "sites" | "databases" | "mailboxes" | "files", Quota>;
export type Reading = { quotas?: Partial<Quotas>; refreshedAt?: string };
/** What the customer runs out of, or asks for. Also the word of the statistics. */
export type Need = "disk" | "sites" | "databases" | "mailboxes" | "app";

export const STORAGE_ALERT_PERCENT = 80;
const MAX_AGE_MS = 3_600_000;

/** A figure that can be shown to the customer, or null. */
export function knownQuota(reading: Reading | null | undefined, name: keyof Quotas, now = Date.now()) {
  const quota = reading?.quotas?.[name];
  const at = Date.parse(reading?.refreshedAt ?? "");
  if (!quota || quota.state !== "known" || !(Math.abs(now - at) <= MAX_AGE_MS)) return null;
  const { used, limit } = quota;
  if (typeof used !== "number" || typeof limit !== "number" || !(used >= 0) || !(limit >= 0)) return null;
  return { used, limit, at: new Date(at), percent: limit > 0 ? (used / limit) * 100 : null };
}

/** Storage at 80% or more: the figures to show, or null. */
export function storageAlert(reading: Reading | null | undefined, now = Date.now()) {
  const disk = knownQuota(reading, "disk", now);
  return disk?.percent != null && disk.percent >= STORAGE_ALERT_PERCENT ? { ...disk, percent: disk.percent } : null;
}

/** One more site, database or mailbox: "full" at the limit, "room" below it, null when the figures are missing. */
export function roomFor(reading: Reading | null | undefined, name: "sites" | "databases" | "mailboxes", now = Date.now()) {
  const quota = knownQuota(reading, name, now);
  return quota && { ...quota, state: quota.used >= quota.limit ? "full" as const : "room" as const };
}

// "Not now" is kept on this browser, per service, for 30 days. It comes back earlier only once, when the
// storage is really full.
const HIDDEN = "kh_storage_advice";
const HIDE_MS = 30 * 86_400_000;
const level = (percent: number) => (percent >= 100 ? 100 : STORAGE_ALERT_PERCENT);
type Hidden = Record<string, { level: number; until: number }>;
function hidden(now: number): Hidden {
  try {
    const all = JSON.parse(window.localStorage.getItem(HIDDEN) || "{}") as Hidden;
    return Object.fromEntries(Object.entries(all).filter(([, item]) => item?.until > now));
  } catch { return {}; }
}
export const adviceHidden = (serviceId: string, percent: number, now = Date.now()) => (hidden(now)[serviceId]?.level ?? 0) >= level(percent);
export function hideAdvice(serviceId: string, percent: number, now = Date.now()) {
  try { window.localStorage.setItem(HIDDEN, JSON.stringify({ ...hidden(now), [serviceId]: { level: level(percent), until: now + HIDE_MS } })); } catch { /* hidden on this page only */ }
}

// --- Statistics: what kind of need, which public plan, how it ended. Never the service or its figures. ---

export const countOffer = (event: "upgrade_offer_seen" | "upgrade_offer_open", need: Need, plan?: string) => track(event, { code: need, plan_code: plan });
export const countUpgrade = (need: Need | undefined, step: "plan" | "storage", outcome: "ok" | "error" | "cancelled", plan?: string) => {
  if (need) track("upgrade_result", { code: need, step, outcome, plan_code: plan });
};

/** Need chosen on the page of a service, for the hosting page that opens next. */
let asked: { serviceId: string; need: Need } | null = null;
export const askUpgrade = (serviceId: string, need: Need) => { asked = { serviceId, need }; };
export function takeUpgrade() {
  const value = asked;
  asked = null;
  return value;
}
