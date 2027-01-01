import { createEffect, createMemo, createSignal, on, onCleanup } from "solid-js";
import { dashAuth, DashAuthError } from "@/lib/dash-auth-api";
import { guestPromo, useGuest } from "@/lib/guest-catalog";
import { until } from "@/lib/order-flow";
import { tr } from "@/lib/ui-i18n";

// The promo code of an order form, from the link (?promo=CODE) or typed. The discount shown always
// belongs to the plan, period and price on screen; the order checks the code again on the server.

export type PromoPreview = { code: string; discountMicros: number; fullAmountMicros: number; totalMicros: number };
export type PromoProduct = "shared" | "reseller" | "domain" | "email";
/** What is on screen. `choice`: anything besides the period and price that makes it another order. */
export type PromoOrder = { product: PromoProduct; choice: string; months?: number; amountMicros: number };
export type PromoAnswer = {
  quote?: PromoPreview;
  /** Signed out: the code could not be checked, it is once signed in. */
  later?: boolean;
  /** Why there is no discount, in the language of the page. */
  error?: string;
};
export type PromoRequest = { code: string; product: PromoProduct; months?: number; amountMicros: number };
export type PromoResult = { code: string; discountMicros: number; amountMicros: number; totalMicros: number };

/** Why a code gives no discount; null when the failure is not about the code. */
export function promoRefusal(reason: string | undefined, code: string): string | null {
  if (reason === "promo_code_yearly_only" || reason === "promo_code_period_too_short") {
    return tr("Code {code} does not apply to this period. Choose a longer one to get the discount.", { code });
  }
  if (reason === "promo_code_invalid") return tr("Code {code} does not exist, or it is not for this product.", { code });
  if (reason === "promo_code_wrong_product") return tr("Code {code} is not for this product.", { code });
  if (reason === "promo_code_expired") return tr("Code {code} has ended.", { code });
  if (reason === "promo_code_not_started") return tr("Code {code} is not active yet.", { code });
  return reason === "promo_code_already_used" ? tr("You have already used this promo code.") : null;
}

/** ?promo=CODE of the page address, or null. */
export function promoOfLink(search = window.location.search) {
  const code = (new URLSearchParams(search).get("promo") || "").trim().toUpperCase();
  return /^[A-Z0-9-]{1,40}$/.test(code) ? code : null;
}

/** The billing period of a link (months=, or term= for email), when the form has it. */
export function periodOfLink(allowed: number[], search = window.location.search) {
  const params = new URLSearchParams(search);
  const months = Number(params.get("months") || params.get("term"));
  return allowed.includes(months) ? months : null;
}

async function ask(code: string, { product, months, amountMicros }: PromoOrder, guest: boolean): Promise<PromoAnswer> {
  const request: PromoRequest = { code, product, months, amountMicros };
  try {
    const result = guest ? await guestPromo(request) : await dashAuth<PromoResult>("/account/promo/quote", request);
    // An answer about another price says nothing of this one.
    if (Number(result.amountMicros) !== amountMicros || !(Number(result.totalMicros) <= amountMicros)) return guest ? { later: true } : { error: tr("Unable to check this promo code.") };
    return { quote: { code: result.code, discountMicros: result.discountMicros, fullAmountMicros: result.amountMicros, totalMicros: result.totalMicros } };
  } catch (cause) {
    const refusal = promoRefusal(cause instanceof DashAuthError ? cause.code : undefined, code);
    if (refusal) return { error: refusal };
    return guest ? { later: true } : { error: cause instanceof Error ? cause.message : tr("Unable to check this promo code.") };
  }
}

/** `order`: what is on screen, null while there is no price or when it takes no code. */
export function createOrderPromo(order: () => PromoOrder | null) {
  const guest = useGuest();
  const [code, setCode] = createSignal<string | null>(promoOfLink());
  const [answer, setAnswer] = createSignal<PromoAnswer & { key: string }>({ key: "" });
  // Going back to a choice already seen does not ask again.
  const known = new Map<string, PromoAnswer>();
  const keyOf = (value: string, item: PromoOrder) => JSON.stringify([value, item.product, item.choice, item.months ?? null, item.amountMicros]);
  const key = createMemo(() => { const item = order(); return code() && item ? keyOf(code()!, item) : ""; });
  const keep = (id: string, next: PromoAnswer) => { if (next.quote) known.set(id, next); setAnswer({ ...next, key: id }); };

  createEffect(on(key, (id) => {
    if (!id || answer().key === id) return;
    const seen = known.get(id);
    if (seen) return void setAnswer({ ...seen, key: id });
    let active = true;
    onCleanup(() => { active = false; });
    const [value, item] = [code()!, order()!];
    // After the other effects: a new plan or period makes its price load again first.
    queueMicrotask(() => { if (active) void ask(value, item, guest).then((next) => { if (active) keep(id, next); }); });
  }));

  const current = (): PromoAnswer | null => (key() && answer().key === key() ? answer() : null);
  const pending = () => Boolean(key()) && !current();
  const quote = () => current()?.quote ?? null;
  const refused = () => current()?.error ?? null;

  return {
    code,
    quote,
    /** The price with the code is on its way: nothing can be paid yet. */
    pending,
    refused,
    /** Text under the code when it is not applied; null when it is, empty while there is no price. */
    note: () => (quote() ? null : pending() ? tr("Checking…") : current()?.later ? tr("Your code is checked after you sign in.") : refused() ?? ""),
    /** A typed code: a refused one is not kept, the field says why. */
    apply: async (typed: string) => {
      const item = order();
      if (!item) return;
      const next = await ask(typed, item, guest);
      if (next.error) throw new Error(next.error);
      keep(keyOf(typed, item), next);
      setCode(typed);
    },
    remove: () => setCode(null),
    /** For the order kept during the sign-in or the top-up. */
    capture: () => ({ promoCode: code(), promoRefused: Boolean(refused()) }),
    /** Puts the kept code back once the price is there; a message when it gives no discount any more. */
    restore: async (kept: { promoCode: string | null; promoRefused?: boolean }): Promise<string | null> => {
      setCode(kept.promoCode);
      if (!kept.promoCode) return null;
      await until(() => !pending());
      if (pending()) return tr("Unable to check this promo code.");
      return kept.promoRefused ? null : refused();
    },
  };
}
