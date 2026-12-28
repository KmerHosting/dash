import type { Repeat } from "@/lib/retry-once";

// What the Dashboard may send twice when nobody answered. Everything that is not listed is never
// repeated: the customer sees the error and decides. Before adding a line, check that the server
// gives the same result for the second request.
//
// Left out on purpose: storage add-ons, upgrades and downgrades (the server would apply the change
// again after refunding it), restarts, snapshots, passwords, support messages, record creation.

const READS = new Set([
  "dashboard-auth-v2/account/activity", "dashboard-auth-v2/account/affiliate-program", "dashboard-auth-v2/account/api-key-context",
  "dashboard-auth-v2/account/api-keys/usage", "dashboard-auth-v2/account/billing-documents", "dashboard-auth-v2/account/charge-requests/view",
  "dashboard-auth-v2/account/credit/history", "dashboard-auth-v2/account/deletion/status", "dashboard-auth-v2/account/notifications/list",
  "dashboard-auth-v2/account/offers", "dashboard-auth-v2/account/promo/quote", "dashboard-auth-v2/account/referral",
  "dashboard-auth-v2/account/refunds", "dashboard-auth-v2/account/review-invite", "dashboard-auth-v2/account/sessions",
  "dashboard-auth-v2/account/support/list", "dashboard-auth-v2/account/support/view",
  "dashboard-service-inventory-v2/account/summary", "dashboard-service-inventory-v2/account/analysis",
  "dashboard-service-inventory-v2/account/network", "dashboard-service-inventory-v2/account/lxc-usage", "dashboard-service-inventory-v2/hosting/summary",
  "dashboard-camerpay/status", "dashboard-camerpay/list", "dashboard-camerpay/order/status", "dashboard-stripe/status", "dashboard-stripe/config",
  "dashboard-orders/list", "dashboard-orders/public/view", "dashboard-pricing", "dashboard-renewals/summary",
  "dashboard-lxc-offers:mine", "dashboard-mcp-oauth/me/connections", "dashboard-team/members", "dashboard-team/overview", "dashboard-team/invitations/view",
  "dashboard-kvm-provider/details", "dashboard-kvm-provider/jobs", "dashboard-kvm-provider/snapshots/list",
  "dashboard-spaceship-provider/list", "dashboard-spaceship-provider/details", "dashboard-spaceship-provider/contact/read",
  "dashboard-spaceship-provider/dns/list", "dashboard-spaceship-provider/personal-nameservers/list",
  "partner-program:account_partner_status", "partner-program:account_agreements", "partner-program:account_payouts",
  "partner-program:account_reseller_catalog", "partner-program:account_reseller_orders", "partner-program:account_reseller_pools",
  "partner-program:account_reseller_pool_vps_domains", "partner-program:account_reseller_quote",
  "domain/search", "domain/search/prices", "domain/pricing", "domain/order/included-domains",
  "hosting/management/bootstrap", "hosting/management/quote", "hosting/management/reseller/bootstrap", "hosting/management/reseller/quote",
  "hosting/management/storage/quote", "hosting/management/upgrade/quote", "hosting/management/downgrade/quote",
  "hosting/cancellation/bootstrap", "hosting/api/service/stats", "hosting/api/service/invoices",
  "emails/catalog", "emails/storage/quote", "emails/api:dashboard", "emails/api:list_aliases", "emails/api:list_forwarders",
  "emails/api:service_dns", "emails/api:wallet_transactions",
]);

// They set a state: the second request finds it already set.
const WRITES = new Set([
  "dashboard-auth-v2/auth/profile/ensure", "dashboard-auth-v2/account/profile/update", "dashboard-auth-v2/account/profile/photo",
  "dashboard-auth-v2/account/notifications/mark-read", "dashboard-auth-v2/account/notifications/mark-all-read",
  "dashboard-auth-v2/account/notifications/delete", "dashboard-auth-v2/account/notifications/delete-many",
  "dashboard-auth-v2/account/sessions/revoke", "dashboard-auth-v2/account/sessions/revoke-others", "dashboard-auth-v2/account/api-keys/revoke",
  "dashboard-auth-v2/account/support/close", "dashboard-auth-v2/account/support/rate",
  "dashboard-renewals/set", "dashboard-camerpay/abandon",
  "dashboard-kvm-provider/auto-renew", "dashboard-kvm-provider/cancel", "dashboard-kvm-provider/keep-service",
  "dashboard-spaceship-provider/auto-renew", "dashboard-spaceship-provider/privacy", "dashboard-spaceship-provider/transfer/lock",
  "dashboard-spaceship-provider/nameservers", "dashboard-spaceship-provider/email-protection",
  "dashboard-spaceship-provider/cancel-renewal", "dashboard-spaceship-provider/keep-domain",
  "hosting/management/auto-renew", "hosting/cancellation/request", "hosting/cancellation/revoke",
  "emails/api:set_service_auto_renew", "emails/api:mark_notification_read",
  "partner-program:account_reseller_order_auto_renew",
  // Already paid: the server answers with the paid order.
  "dashboard-orders/pay-with-credit",
]);

// They take money or create something, and the server recognises the key of a repeat: it answers
// with the first result and charges nothing more.
const KEYED = new Map([
  ["dashboard-camerpay/initiate", "requestKey"], ["dashboard-camerpay/order/initiate", "requestKey"], ["dashboard-stripe/topup", "requestKey"],
  ["dashboard-kvm-provider/renew", "idempotencyKey"],
  ["dashboard-spaceship-provider/renew", "idempotencyKey"], ["dashboard-spaceship-provider/restore", "idempotencyKey"],
  ["domain/order/registration", "idempotencyKey"], ["domain/order/transfer", "idempotencyKey"], ["domain/order/renewal", "idempotencyKey"],
  ["hosting/management/purchase", "idempotencyKey"], ["hosting/management/renew", "idempotencyKey"],
  ["hosting/management/reseller/purchase", "idempotencyKey"], ["hosting/management/reseller/renew", "idempotencyKey"],
  ["partner-program:account_reseller_order", "idempotencyKey"], ["partner-program:account_reseller_order_renew", "idempotencyKey"],
]);

type Body = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value : "");
const join = (base: string, path: string) => `${base}${path === "/" ? "" : path}`;

/** Name of a call, as listed above and in the failure log. */
export function actionName(functionName: string, path: string, body: Body) {
  if (functionName === "dashboard-product-gateway") {
    const base = join(`${text(body.product)}/${text(body.service)}`, text(body.path) || "/");
    const action = text((body.payload as Body | undefined)?.action);
    return action ? `${base}:${action}` : base;
  }
  const routed = path.startsWith("?path=") ? decodeURIComponent(path.slice("?path=".length)) : path;
  const base = join(functionName, routed || "/");
  const action = ["partner-program", "dashboard-lxc-offers"].includes(functionName) ? text(body.action) : "";
  return action ? `${base}:${action}` : base;
}

export function repeatOf(functionName: string, path: string, body: Body): Repeat {
  const action = actionName(functionName, path, body);
  if (READS.has(action)) return "read";
  const gateway = functionName === "dashboard-product-gateway";
  if (gateway && body.method === "GET") return "read";
  if (WRITES.has(action)) return "write";
  const key = KEYED.get(action);
  return key && text((gateway ? body.payload as Body : body)?.[key]).length >= 16 ? "write" : "never";
}
