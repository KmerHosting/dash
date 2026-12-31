import { createContext, useContext } from "solid-js";
import { dashProduct, DashAuthError } from "@/lib/dash-auth-api";
import type { PromoRequest, PromoResult } from "@/lib/order-promo";
import { tr } from "@/lib/ui-i18n";

// The order forms of the dashboard work without an account up to the pay button. Signed out, the
// calls they make to read plans, prices and availability are answered here from the public catalog
// and the public domain search. Nothing else is available: any other call is refused without
// reaching the network, and no request carries a session.

const catalogUrl = `${import.meta.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/dashboard-public-catalog`;
const domainSearchUrl = "https://api.kmerhosting.com/domain-search";

type HostingPlan = { code: string; service_kind: string; monthly_price_micros: number; open: boolean };
type Catalog = { sharedHosting: HostingPlan[]; emailHosting: { plans: unknown[]; terms: unknown[] } };
type HostingQuote = { amountMicros: number; monthlyRateMicros: number; billingMonths: number; supportLevel: string };

async function publicGet<T>(address: string, params: Record<string, string> = {}): Promise<T> {
  const query = new URLSearchParams(params).toString();
  // No header: a plain GET needs no CORS preflight, and there is no session to send.
  const response = await fetch(query ? `${address}?${query}` : address).catch(() => null);
  if (!response) throw new DashAuthError(tr("KmerHosting could not be reached."), "network_error");
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new DashAuthError(payload?.error?.message || "Unable to complete this request.", payload?.error?.code, null, response.status);
  return payload as T;
}

let catalogRequest: Promise<Catalog> | null = null;
/** The public catalog, read once per page. */
function catalog() {
  catalogRequest ??= publicGet<Catalog>(catalogUrl).catch((error) => { catalogRequest = null; throw error; });
  return catalogRequest;
}

/** Tests only: the next read asks the network again. */
export function forgetCatalog() {
  catalogRequest = null;
}

// Published plans of one kind, shaped like the signed-in bootstrap. A closed plan is out of stock.
async function hostingPlans(kind: "shared" | "reseller") {
  const { sharedHosting } = await catalog();
  return sharedHosting.filter((plan) => plan.service_kind === kind).map((plan) => ({ ...plan, published: true, active: plan.open }));
}

const hostingQuote = (payload: Record<string, unknown>, support: string) => publicGet<HostingQuote>(catalogUrl, {
  quote: "hosting", plan: String(payload.planCode), months: String(payload.billingMonths), support,
});

/** The price of an order with a promo code. It is an estimate: the order needs an account and checks the code. */
export const guestPromo = ({ code, product, months, amountMicros }: PromoRequest) => publicGet<PromoResult>(catalogUrl, {
  quote: "promo", code, product, amount: String(amountMicros), ...(months ? { months: String(months) } : {}),
});

type Answer = (payload: Record<string, unknown>) => unknown;

// Constants: bootstrap() of hosting-service-management in kmerhosting-supabase.
const ANSWERS: Record<string, Answer> = {
  "hosting/management/bootstrap": async () => ({
    freeGrants: [], billingPeriods: [1, 3, 6, 12], managedMarkupPercent: 20,
    includedDomainPolicy: { billingMonths: 12, paidPlansOnly: true, allowedTlds: ["com", "org", "pro", "net"], firstYearOnly: true },
    plans: await hostingPlans("shared"), services: [], renewalQuotesByService: {},
  }),
  "hosting/cancellation/bootstrap": () => ({ services: [] }),
  "hosting/management/quote": (payload) => hostingQuote(payload, String(payload.supportLevel || "unmanaged")),
  // The addresses of the servers are not public: the form says that they come after signing in.
  "hosting/management/dns": () => ({ dns: null, check: null }),
  "hosting/management/reseller/bootstrap": async () => ({
    billingPeriods: [1, 3, 6, 12], discounts: { 3: 5, 6: 10, 12: 15 }, storage: { priceMicrosPerGbMonth: 5000 },
    plans: await hostingPlans("reseller"), services: [], renewalQuotesByService: {}, domainEntitlements: [],
  }),
  "hosting/management/reseller/quote": async (payload) => {
    const months = Number(payload.billingMonths);
    const quote = await hostingQuote(payload, "unmanaged");
    return {
      ...quote, planCode: payload.planCode, discountPercent: months === 3 ? 5 : months === 6 ? 10 : months === 12 ? 15 : 0,
      extraStorageGb: 0, storageMonthlyRateMicros: 5000, storageAmountMicros: 0,
    };
  },
  "domain/api/dash": () => ({ domains: [], orders: [], balanceUsd: 0, balanceSource: "", registrarEnvironment: "production", testMode: false }),
  "domain/api/contacts": () => ({ contacts: [] }),
  // Only used for the renewal price of domains the customer already has.
  "domain/search/prices": () => ({ prices: [] }),
  "domain/order/included-domains": () => ({ entitlements: [] }),
  "domain/search": (payload) => publicGet(domainSearchUrl, {
    domain: (Array.isArray(payload.domains) ? payload.domains : [payload.domainName]).map(String).join(","),
  }),
  "domain/pricing": (payload) => publicGet(catalogUrl, {
    quote: "domain", tld: String(payload.tld), operation: String(payload.operation), years: String(payload.years),
  }),
  "emails/catalog": async () => (await catalog()).emailHosting,
  "emails/api:dashboard": () => ({ ok: true, wallet: null, services: [], mailboxes: [], invoices: [], notifications: [] }),
  "emails/api:wallet_transactions": () => ({ transactions: [] }),
};

/** dashProduct() for somebody who is not signed in. */
export const guestProduct: typeof dashProduct = async <T>(
  product: "domain" | "emails" | "hosting", service: string, path = "/", payload: Record<string, unknown> = {}, options: { method?: string } = {},
): Promise<T> => {
  const action = typeof payload.action === "string" ? `:${payload.action}` : "";
  const name = `${product}/${service}${path === "/" ? "" : path}${action}`;
  // Saving a contact has the address of the list.
  const answer = name === "domain/api/contacts" && options.method !== "GET" ? undefined : ANSWERS[name];
  if (!answer) throw new DashAuthError("Sign in to your KmerHosting account first.", "session_required", null, 401);
  return await answer(payload) as T;
};

/** True inside the order pages shown to somebody who is not signed in. */
export const GuestContext = createContext(false);
export const useGuest = () => useContext(GuestContext);
/** The product calls of an order form: the real ones, or the public answers when signed out. */
export const useProductApi = (): typeof dashProduct => (useGuest() ? guestProduct : dashProduct);
