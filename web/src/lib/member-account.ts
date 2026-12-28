import { createSignal } from "solid-js";

// Working on somebody else's account (Team page). The account chosen in this tab is kept for the tab
// only; every request then carries it (memberHeaders) and the server checks the membership and the
// permission each time. What is hidden here is only for clarity.

export const PERMISSIONS = [
  "services.view", "services.manage", "services.access", "services.delete", "billing.view", "billing.spend", "support", "team.manage",
] as const;
export type Permission = typeof PERMISSIONS[number];
export type Role = "admin" | "technical" | "billing" | "viewer" | "custom";

/** Same presets as _shared/member-access.ts in kmerhosting-supabase. */
export const ROLES: Record<Exclude<Role, "custom">, readonly Permission[]> = {
  admin: PERMISSIONS,
  technical: ["services.view", "services.manage", "services.access", "support"],
  billing: ["services.view", "billing.view", "support"],
  viewer: ["services.view"],
};

export function roleOf(permissions: readonly string[]): Role {
  return (Object.keys(ROLES) as Array<keyof typeof ROLES>)
    .find((role) => ROLES[role].length === permissions.length && ROLES[role].every((entry) => permissions.includes(entry))) ?? "custom";
}

export type MemberAccount = { id: string; name: string; email: string; permissions: string[] };

const storageKey = "kmerhosting_dash_member_account";
const endedKey = "kmerhosting_dash_member_ended";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function stored(): MemberAccount | null {
  if (typeof window === "undefined") return null;
  try {
    const value = JSON.parse(window.sessionStorage.getItem(storageKey) || "null") as Partial<MemberAccount> | null;
    if (!value || !uuid.test(String(value.id)) || !Array.isArray(value.permissions)) return null;
    return { id: String(value.id), name: String(value.name || ""), email: String(value.email || ""), permissions: value.permissions.map(String) };
  } catch {
    return null;
  }
}

const [account, setAccount] = createSignal<MemberAccount | null>(stored());

/** The account of somebody else open in this tab, or null on one's own. */
export const memberAccount = account;

/** Whether the person may do something here: always on their own account. */
export function may(permission: Permission) {
  return account()?.permissions.includes(permission) ?? true;
}

function save(value: MemberAccount | null) {
  if (value) window.sessionStorage.setItem(storageKey, JSON.stringify(value));
  else window.sessionStorage.removeItem(storageKey);
  setAccount(value);
}

/** Reads the choice of the tab again (tests, and a page restored by the browser). */
export function reloadMemberAccount() {
  setAccount(stored());
}

/** The permissions the server just gave: they may have changed since the account was opened. */
export function updateMemberPermissions(permissions: readonly string[]) {
  const current = account();
  if (!current || current.permissions.join() === permissions.join()) return;
  save({ ...current, permissions: [...permissions] });
}

// A full load each way: nothing of one account stays on screen in the other.
const reload = () => window.location.assign("/");

export function openMemberAccount(value: MemberAccount) {
  save({ id: value.id, name: value.name, email: value.email, permissions: [...value.permissions] });
  reload();
}

export function closeMemberAccount() {
  save(null);
  reload();
}

/** Forgets the account without leaving the page (sign-out, customer view of an administrator). */
export function forgetMemberAccount() {
  if (typeof window !== "undefined") save(null);
}

/** The owner removed this person: back to their own account, which says so once. */
export function memberAccessEnded() {
  const name = account()?.name || account()?.email;
  if (!name) return;
  window.sessionStorage.setItem(endedKey, name);
  closeMemberAccount();
}

export function takeEndedAccount() {
  const name = typeof window === "undefined" ? null : window.sessionStorage.getItem(endedKey);
  if (name) window.sessionStorage.removeItem(endedKey);
  return name;
}

// Functions that accept the header. The others belong to the person or to the owner of the account.
const MEMBER_FUNCTIONS = new Set([
  "dashboard-auth", "dashboard-auth-v2", "dashboard-service-inventory-v2", "dashboard-pricing", "dashboard-lxc-offers", "dashboard-renewals",
  "dashboard-orders", "dashboard-camerpay", "dashboard-hosting", "dashboard-spaceship-provider", "dashboard-kvm-provider",
  "dashboard-product-gateway", "dashboard-team",
]);
// Calls about the signed-in person, whatever account is open.
const PERSONAL = /^(?:dashboard-mcp-oauth\/|dashboard-auth(?:-v2)?\/(?:auth|ops)\/|dashboard-team\/(?:overview|invitations\/(?:view|accept|decline)|leave)$)/;

/**
 * The header of a call made on the open account; null when only its owner can make it. A call is
 * never sent without the header there: it would answer about the person's own account.
 */
export function memberHeaders(functionName: string, path: string): Record<string, string> | null {
  const current = account();
  if (!current || PERSONAL.test(`${functionName}${path}`)) return {};
  return MEMBER_FUNCTIONS.has(functionName) ? { "x-kmerhosting-account": current.id } : null;
}

// What each view needs. A view that is not listed is only for the owner.
const VIEW_PERMISSIONS: Record<string, Permission> = {
  overview: "services.view", services: "services.view", renewals: "services.view", "lxc-services": "services.view", "custom-plan": "services.view",
  "shared-hosting": "services.view", "shared-cpanel": "services.view", "shared-directadmin": "services.view", "wordpress-hosting": "services.view",
  "php-hosting": "services.view", "nodejs-hosting": "services.view", "python-hosting": "services.view", "laravel-hosting": "services.view",
  "reseller-hosting": "services.view", "database-hosting": "services.view", domains: "services.view", "email-hosting": "services.view",
  "ip-addresses": "services.view", "ssl-certificates": "services.view", "custom-services": "services.view", pricing: "services.view",
  "getting-started": "billing.spend", credit: "billing.view", "billing-documents": "billing.view", analytics: "billing.view",
  "support-requests": "support", team: "team.manage",
};

/** Whether a view opens on the current account. */
export function mayView(view: string) {
  if (!account()) return true;
  if (/^(?:pricing-(?!free)|account-service:|custom:|service:)/.test(view)) return true;
  const permission = Object.hasOwn(VIEW_PERMISSIONS, view) ? VIEW_PERMISSIONS[view] : null;
  return permission !== null && may(permission);
}
