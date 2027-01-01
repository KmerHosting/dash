import { createEffect, createRoot, createSignal, onCleanup } from "solid-js";
import { dashAuth, DashAuthError, dashOrders, hasDashImpersonationSession, pendingOrderPayPath } from "@/lib/dash-auth-api";
import { useGuest } from "@/lib/guest-catalog";
import { may, memberAccount } from "@/lib/member-account";
import { DRAFT_PARAM, mayFinish, removeDraft, saveDraft, takeDraft, type PurchaseDraft } from "@/lib/purchase-draft";
import { shortageOf, signedInAccountId, usePurchase, type Shortage } from "@/lib/purchase";
import { storedSession } from "@/lib/supabase-browser";
import { tr } from "@/lib/ui-i18n";
import { checkoutError, checkoutStep } from "@/lib/usage";

// The last step of the four order forms (hosting, domain, email, reseller): sign in or top up, come
// back to the same form filled in, and send the order once.
//
// A hosting or domain order refused for a low balance is also kept by the server as a pending order,
// with a payment link. It is then the pending order that is paid, never a second purchase: the server
// claims it once, so neither this page nor somebody with the link can pay it twice.

type Kept<T> = {
  form: T;
  /** Request of the refused attempt: the key and the pending order only serve the same request. */
  request: string | null;
  /** Token of the pending order kept by the server. */
  payToken: string | null;
  /** Account of somebody else the person was working on. */
  member: string | null;
  /** Price before the promo code. */
  fullMicros: number;
};

/** How a pay click ended. "asked": a pop-up took over and nothing was charged. */
export type Outcome<R> = { status: "sent"; result: R } | { status: "paid" | "processing"; order: PaidOrder } | { status: "asked" };

/** The pending order once paid. includedDomain: "submitted", or "to_claim" in Domains. */
type PaidOrder = { status: string; includedDomain?: string };

export type OrderForm<T extends object> = {
  /** Fields of the purchase request, without secrets and expected price: they tell whether two attempts are the same order. */
  request: () => Record<string, unknown>;
  /** Every choice on screen. */
  capture: () => T;
  /** Fills the form in again; false when something needs the customer's eyes before paying. */
  restore: (form: T) => Promise<boolean>;
  /** Amount on screen in millionths of a dollar, null while unknown. */
  amountMicros: () => number | null;
  /** The same before the promo code. */
  fullMicros: () => number | null;
  /** Whether everything the pay button asks for is there. */
  ready: () => boolean;
  /** What the pay button does. */
  pay: () => Promise<void>;
  notify: (notice: { kind: "warning"; title: string }) => void;
};

/** Waits for the page to be ready (price loaded…), false when it takes too long. */
export function until(ready: () => boolean, timeout = 30_000) {
  return new Promise<boolean>((resolve) => {
    createRoot((dispose) => {
      const end = (value: boolean) => { clearTimeout(timer); queueMicrotask(() => { dispose(); resolve(value); }); };
      const timer = setTimeout(() => end(false), timeout);
      createEffect(() => { if (ready()) end(true); });
    });
  });
}

/** This page with the draft; a customer who already has services comes back to the order tab. */
function returnPath(id: string | null) {
  const query = new URLSearchParams();
  const view = new URLSearchParams(window.location.search).get("view");
  if (view) query.set("view", view);
  query.set("order", "1");
  if (id) query.set(DRAFT_PARAM, id);
  return `${window.location.pathname}?${query}`;
}

/** Plan of an order for the statistics: the code of the public price list. */
const planOf = (request: Record<string, unknown>) => (typeof request.planCode === "string" ? request.planCode : undefined);

const payerId = async () => (hasDashImpersonationSession() ? null : signedInAccountId());

/** The balance the orders of this account are paid from, or null when it cannot be read. */
export async function accountBalanceMicros() {
  const summary = await dashAuth<{ credit?: { balanceMicros?: number } }>("/account/summary", {}).catch(() => null);
  const balance = summary?.credit?.balanceMicros;
  return typeof balance === "number" && Number.isFinite(balance) ? Math.max(0, balance) : null;
}

export function createOrderFlow<T extends object>(kind: string, form: OrderForm<T>) {
  const guest = useGuest();
  const { askSignIn, askTopUp } = usePurchase();
  const [finishing, setFinishing] = createSignal(false);
  const [pending, setPending] = createSignal<{ token: string; request: string } | null>(null);
  let attempt: { key: string; request: string | null } | null = null;
  let draftId: string | undefined;
  let mounted = true;
  onCleanup(() => { mounted = false; });

  const plan = () => planOf(form.request());
  // Shown next to the amount due. Nobody else's balance: signed out, or a member who may not see it, it stays unknown.
  const [balance, setBalance] = createSignal<number | null>(null);
  const readBalance = async () => {
    if (guest || !may("billing.view")) return;
    const value = await accountBalanceMicros();
    if (mounted) setBalance(value);
  };
  let opened = false;
  /** The form is on screen. */
  const open = () => {
    if (opened) return;
    opened = true;
    checkoutStep("open", "started", plan());
    void readBalance();
  };

  const request = () => JSON.stringify(form.request());
  /** The server already keeps this very order: it only needs to be paid. */
  const keptByServer = () => pending() !== null && pending()!.request === request();

  const keep = (input: Pick<PurchaseDraft, "resume" | "accountId" | "idempotencyKey">, amountMicros: number, asked: string | null) => {
    const id = saveDraft<Kept<T>>({
      ...input,
      id: draftId,
      kind,
      amountMicros,
      data: {
        form: form.capture(),
        request: asked,
        payToken: keptByServer() ? pending()!.token : null,
        member: memberAccount()?.id ?? null,
        fullMicros: form.fullMicros() ?? amountMicros,
      },
    });
    draftId = id ?? undefined;
    return id;
  };

  /** Signed out: keeps the order and asks to sign in. Nothing is charged after signing in. */
  const signIn = () => {
    const id = keep({ resume: "signin", accountId: null, idempotencyKey: crypto.randomUUID() }, form.amountMicros() ?? 0, null);
    checkoutStep("account", "pending", plan());
    const path = returnPath(id);
    // The customer signed in meanwhile, in another tab.
    if (storedSession() !== "none") return window.location.assign(path);
    // The Back button of the sign-in page finds the form filled in too.
    window.history.replaceState(window.history.state, "", path);
    askSignIn(path);
  };

  const topUp = async (shortage: Shortage, asked: string | null) => {
    const key = attempt?.key ?? crypto.randomUUID();
    const id = keep({ resume: "topup", accountId: await payerId(), idempotencyKey: key }, form.amountMicros() ?? shortage.amountMicros, asked);
    checkoutError("payment", { code: "insufficient_balance" }, plan());
    askTopUp(shortage, returnPath(id));
  };

  /** Pays the pending order. Null when the server closed it without charging (expired, price changed…). */
  const payPending = async (token: string): Promise<Outcome<never> | null> => {
    try {
      const { order } = await dashOrders<{ order: PaidOrder }>("/pay-with-credit", { token });
      if (order.status !== "paid" && order.status !== "processing") return null;
      setPending(null);
      return { status: order.status, order };
    } catch (error) {
      const shortage = shortageOf(error, form.amountMicros() ?? 0);
      if (!shortage) throw error;
      // Refused although the balance is enough: the pending order cannot be paid any more.
      if (shortage.balanceMicros >= shortage.amountMicros) return null;
      await topUp(shortage, request());
      return { status: "asked" };
    }
  };

  /** Sends the order, or pays the one the server kept. Refusals other than a low balance are thrown. */
  const order = async <R>(send: (idempotencyKey: string) => Promise<R>): Promise<Outcome<R>> => {
    const chosen = plan();
    try {
      const outcome = await place(send);
      if (outcome.status !== "asked") {
        checkoutStep("done", outcome.status === "processing" ? "pending" : "ok", chosen);
        void readBalance();
      }
      return outcome;
    } catch (error) {
      checkoutError("confirm", error, chosen);
      throw error;
    }
  };

  const place = async <R>(send: (idempotencyKey: string) => Promise<R>): Promise<Outcome<R>> => {
    const asked = request();
    // The draft of an earlier pop-up goes first: another tab must not send this order again.
    if (draftId) removeDraft(draftId);
    draftId = undefined;
    if (keptByServer()) {
      const outcome = await payPending(pending()!.token);
      if (outcome) return outcome;
      setPending(null);
      attempt = null;
    }
    if (!attempt || (attempt.request !== null && attempt.request !== asked)) attempt = { key: crypto.randomUUID(), request: asked };
    attempt.request = asked;
    try {
      const result = await send(attempt.key);
      attempt = null;
      return { status: "sent", result };
    } catch (error) {
      const shortage = shortageOf(error, form.amountMicros() ?? 0);
      if (!shortage) {
        // No answer, or a failure in the middle: the next click repeats the same request, which the
        // server recognises. After a clear refusal it is a new one.
        const status = error instanceof DashAuthError ? error.status : undefined;
        if (status !== undefined && status < 500) attempt = null;
        throw error;
      }
      const token = new URLSearchParams(pendingOrderPayPath(error)?.split("?")[1]).get("t");
      setPending(token ? { token, request: asked } : null);
      await topUp(shortage, asked);
      return { status: "asked" };
    }
  };

  /** Once the page data is there: takes the order named in the address, if any. */
  const resume = async () => {
    const draft = takeDraft<Kept<T>>(kind);
    if (!draft) return;
    const { data } = draft;
    if (guest && draft.resume === "topup") {
      // The session ended during the top-up. Signing in never charges: the customer presses Pay.
      const id = saveDraft({ ...draft, resume: "signin" });
      return window.location.replace(`/login/?return_to=${encodeURIComponent(returnPath(id))}`);
    }
    if (!guest) {
      if (draft.resume === "topup") setFinishing(true);
      const accountId = await payerId();
      // Somebody else's order: neither shown nor sent.
      if ((draft.accountId && draft.accountId !== accountId) || (draft.accountId && data.member !== (memberAccount()?.id ?? null))) return setFinishing(false);
    }
    try {
      const complete = await form.restore(data.form);
      if (guest || !mounted) return;
      attempt = { key: draft.idempotencyKey, request: data.request };
      if (data.payToken && data.request) setPending({ token: data.payToken, request: data.request });
      if (!complete || !await until(() => form.amountMicros() !== null) || !mounted) return;
      const amountMicros = form.amountMicros()!;
      // Before signing in the promo code may not be checked yet: the full prices are compared too. A
      // lower price is fine, the customer confirmed more.
      const changed = Math.round(amountMicros) > Math.round(draft.amountMicros)
        || (draft.resume === "signin" && Math.round(form.fullMicros() ?? amountMicros) !== Math.round(data.fullMicros));
      if (changed) return form.notify({ kind: "warning", title: tr("The price has changed. Check the new amount before paying.") });
      if (!form.ready()) return;
      if (draft.resume === "topup") {
        if (mayFinish(draft, { accountId: await payerId(), amountMicros }) && mounted) await form.pay();
        return;
      }
      const balance = amountMicros > 0 ? await accountBalanceMicros() : null;
      if (balance !== null && balance < amountMicros && mounted) await topUp({ amountMicros, balanceMicros: balance }, data.request);
    } finally {
      setFinishing(false);
    }
  };

  return { guest, finishing, order, signIn, resume, keptByServer, open, balance };
}

export type OrderFlow = ReturnType<typeof createOrderFlow>;
