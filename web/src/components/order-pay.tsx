import { SectionSkeleton } from "@/components/loading-skeletons";
import { createRenderEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { Button, InlineLoading, InlineNotification, Layer, Link, RadioTile } from "@/carbon";
import { Purchase, Wallet } from "@/carbon/icons";
import { DashAuthError, orderPublic } from "@/lib/dash-auth-api";
import { currentDashCopy } from "@/lib/dash-i18n";
import { createPaidActions, payLabel, type PaidAction } from "@/lib/paid-action";
import { rechargeMethods, type RechargeGateway } from "@/lib/payment-methods";
import { setUiLocale, tr } from "@/lib/ui-i18n";

// /order/pay/?t=<token>: pays a pending order. Public on purpose, so anyone with the link can pay
// for the account owner by card, PayPal or Mobile Money. The owner, signed in, pays from the
// KmerHosting balance. The token is random and only shown to the owner; the page reads everything
// else from the server and never shows who owns the order.

type PublicOrder = {
  number: string;
  product: "hosting" | "domain";
  kind: string;
  title: string;
  summary: { plan?: string; billingMonths?: number; domain?: string; years?: number } | null;
  amountUsdMicros: number;
  currency: string;
  status: "pending" | "processing" | "paid" | "failed" | "cancelled";
  failureReason: "expired" | "cancelled" | "not_completed" | null;
  createdAt: string;
  expiresAt: string;
  paidAt: string | null;
};
type OrderView = { order: PublicOrder; viewer: { signedIn: boolean; isOwner: boolean; creditUsdMicros: number | null } };

const MIN_EXTERNAL_MICROS = 5_000_000;
const usd = (micros: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(micros / 1_000_000);
/** What a card, PayPal or Mobile Money payment charges: at least $5, rounded up to the cent. */
export const externalChargeMicros = (micros: number) => Math.max(MIN_EXTERNAL_MICROS, Math.ceil(micros / 10_000) * 10_000);

export function OrderPay() {
  const ui = () => currentDashCopy().copy.strings;
  createRenderEffect(() => setUiLocale(currentDashCopy().locale));
  const params = typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const token = params.get("t") || "";
  const returnedInvoice = params.get("topup") || "";
  const [view, setView] = createSignal<OrderView | null>(null);
  const [missing, setMissing] = createSignal(!/^[A-Za-z0-9_-]{43,100}$/.test(token));
  const [method, setMethod] = createSignal<RechargeGateway>("camerpay");
  const [busy, setBusy] = createSignal(false);
  const [checking, setChecking] = createSignal(Boolean(returnedInvoice));
  const [paymentFailed, setPaymentFailed] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [notice, setNotice] = createSignal<{ kind: "error" | "info" | "success" | "warning"; title: string; subtitle?: string } | null>(null);

  const load = () => orderPublic<OrderView>("dashboard-orders", "/public/view", { token }).then(
    (next) => {
      setView(next);
      // Back from a top-up that this browser started for this order.
      if (next.viewer.isOwner) void paid.resume({ "pending-order": (kept) => (kept === token && payable() ? payment() : null) });
    },
    (reason: unknown) => {
      if (reason instanceof DashAuthError && reason.code === "order_not_found") setMissing(true);
      else setError(reason instanceof Error ? reason.message : String(reason));
    },
  );

  // Back from the payment page: follow the payment until the order is paid or the payment ends.
  const followPayment = () => {
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      tries += 1;
      try {
        const result = await orderPublic<{ order: PublicOrder; payment: { status: string } | null }>("dashboard-camerpay", "/order/status", { token, invoiceId: returnedInvoice });
        setView((current) => (current ? { ...current, order: result.order } : current));
        const paymentStatus = result.payment?.status || "";
        if (result.order.status !== "pending" && result.order.status !== "processing") return setChecking(false);
        if (["failed", "cancelled", "refunded", "under_review"].includes(paymentStatus)) {
          setPaymentFailed(paymentStatus !== "under_review");
          return setChecking(false);
        }
      } catch {
        // Keep trying: the provider can take a moment to confirm.
      }
      if (tries >= 30) return setChecking(false);
      timer = setTimeout(() => void tick(), 4000);
    };
    void tick();
    onCleanup(() => clearTimeout(timer));
  };

  onMount(() => {
    if (missing()) return;
    void load();
    if (returnedInvoice) followPayment();
    // The credit balance or the sign-in may have changed in another tab.
    const refresh = () => { if (document.visibilityState === "visible" && !busy()) void load(); };
    document.addEventListener("visibilitychange", refresh);
    onCleanup(() => document.removeEventListener("visibilitychange", refresh));
  });

  const order = () => view()?.order;
  const viewer = () => view()?.viewer;
  const payable = () => order()?.status === "pending" && Date.parse(order()!.expiresAt) > Date.now();
  const here = () => `${window.location.pathname}?t=${encodeURIComponent(token)}`;

  const payExternal = async () => {
    if (busy()) return;
    setBusy(true);
    setError(null);
    try {
      const gateway = method();
      const result = await orderPublic<{ payUrl: string }>("dashboard-camerpay", "/order/initiate", {
        token,
        gateway,
        requestKey: `${Date.now()}-${crypto.randomUUID().replaceAll("-", "")}`,
        ...(gateway === "notchpay" ? { paymentCountry: "CM", paymentCurrency: "XAF" } : {}),
      });
      if (!/^https:\/\//.test(result.payUrl)) throw new Error(tr("The payment did not go through"));
      window.location.assign(result.payUrl);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setBusy(false);
    }
  };

  const paid = createPaidActions({ setBusy: (key) => setBusy(Boolean(key)), setNotice: (next) => { setError(null); setNotice(next?.kind === "success" ? null : next); }, reload: async () => undefined });
  const payment = (): PaidAction => ({
    kind: "pending-order",
    target: token,
    state: () => order()!.status,
    amountMicros: order()!.amountUsdMicros,
    returnPath: here(),
    // The server answers a repeat with the paid order.
    send: async () => {
      const result = await orderPublic<{ order: PublicOrder }>("dashboard-orders", "/pay-with-credit", { token });
      setView((current) => (current ? { ...current, order: result.order } : current));
    },
    busy: "pay",
    success: { title: tr("Order paid") },
    failure: tr("The payment did not go through"),
  });

  const closedMessage = () => {
    const current = order()!;
    if (current.status === "paid") return { kind: "success" as const, title: tr("Order paid"), subtitle: tr("The service is being set up on the account.") };
    if (current.status === "processing") return { kind: "info" as const, title: tr("Payment received"), subtitle: tr("The order is being completed.") };
    return { kind: "info" as const, title: current.failureReason === "expired" ? tr("Expired") : tr("This order is closed"), subtitle: tr("Place a new order from the dashboard.") };
  };

  const duration = () => {
    const summary = order()?.summary;
    if (summary?.billingMonths) return summary.billingMonths === 1 ? tr("1 month") : tr("{v0} months", { v0: String(summary.billingMonths) });
    if (summary?.years) return summary.years === 1 ? tr("1 year") : tr("{v0} years", { v0: String(summary.years) });
    return "";
  };

  const methods = () => rechargeMethods(ui(), null);

  return (
    <main class="charge-page order-pay">
      <Layer withBackground class="charge-panel">
        <p class="charge-brand">KmerHosting</p>
        <h1>{order()?.title || tr("Pay an order")}</h1>

        <Show when={missing()}>
          <InlineNotification kind="error" lowContrast hideCloseButton title={tr("This payment link is not valid")} />
          <div class="charge-actions"><Button data-kh-track="order_pay.back_dashboard" kind="secondary" href="/">{tr("Back to the dashboard")}</Button></div>
        </Show>

        <Show when={!view() && !missing() && !error()}><SectionSkeleton lines={4} /></Show>
        <Show when={error()}>
          <InlineNotification kind="error" lowContrast hideCloseButton title={tr("The payment did not go through")} subtitle={error()!} />
        </Show>

        <Show when={notice()}>
          <InlineNotification kind={notice()!.kind} lowContrast hideCloseButton title={notice()!.title} subtitle={notice()!.subtitle} />
        </Show>

        <Show when={order()}>
          <p class="charge-amount">{usd(order()!.amountUsdMicros)}</p>
          <dl class="charge-details">
            <div><dt>{tr("Order")}</dt><dd>{order()!.number}</dd></div>
            <Show when={order()!.summary?.domain && order()!.product === "hosting"}><div><dt>{tr("Domain")}</dt><dd>{order()!.summary!.domain}</dd></div></Show>
            <Show when={duration()}><div><dt>{tr("Duration")}</dt><dd>{duration()}</dd></div></Show>
            <Show when={payable()}><div><dt>{ui().expires}</dt><dd>{new Date(order()!.expiresAt).toLocaleDateString()}</dd></div></Show>
          </dl>

          <Show when={checking()}><InlineLoading description={tr("Confirming your payment…")} /></Show>
          <Show when={paymentFailed() && payable()}>
            <InlineNotification kind="warning" lowContrast hideCloseButton title={tr("The payment did not go through")} subtitle={tr("Try again or choose another method.")} />
          </Show>

          <Show when={!payable() && !checking()}>
            <InlineNotification kind={closedMessage().kind} lowContrast hideCloseButton title={closedMessage().title} subtitle={closedMessage().subtitle} />
            <div class="charge-actions"><Button data-kh-track="order_pay.back_dashboard_2" kind="secondary" href="/">{tr("Back to the dashboard")}</Button></div>
          </Show>

          <Show when={payable() && !checking() && viewer()?.isOwner}>
            <div class="charge-actions">
              <Button data-kh-notrack renderIcon={Wallet} disabled={busy()} onClick={() => void paid.pay(payment())}>{busy() ? tr("Paying…") : payLabel(usd(order()!.amountUsdMicros))}</Button>
            </div>
          </Show>

          <Show when={payable() && !checking() && !viewer()?.isOwner}>
            <fieldset class="order-pay__methods recharge-methods" role="radiogroup">
              <legend>{ui().rechargeMethodsGeneric}</legend>
              <For each={methods()}>
                {(item) => (
                  <RadioTile data-kh-track="order_pay.method" id={`order-method-${item.id}`} name="order-method" value={item.id} checked={method() === item.id} onChange={() => setMethod(item.id)} class="recharge-method">
                    <span class="recharge-method__body">
                      <span class="recharge-method__text"><strong>{item.title}</strong>{item.detail ? <span>{item.detail}</span> : null}</span>
                      <span class="recharge-method__logos" aria-hidden="true"><For each={item.logos}>{(file) => <img src={`/payment-methods/${file}.svg`} alt="" loading="lazy" />}</For></span>
                    </span>
                  </RadioTile>
                )}
              </For>
            </fieldset>
            <Show when={externalChargeMicros(order()!.amountUsdMicros) > order()!.amountUsdMicros}>
              <p class="charge-note">{tr("The minimum payment is {v0}. The rest stays on the balance of the account owner.", { v0: usd(MIN_EXTERNAL_MICROS) })}</p>
            </Show>
            <div class="charge-actions">
              <Button data-kh-notrack renderIcon={Purchase} disabled={busy()} onClick={() => void payExternal()}>
                {busy() ? ui().generatingPaymentLink : tr("Pay {v0}", { v0: usd(externalChargeMicros(order()!.amountUsdMicros)) })}
              </Button>
            </div>
            <p class="charge-note">
              {tr("Anyone with this link can pay this order.")}
              <Show when={!viewer()?.signedIn}>{" "}{tr("Is this your order?")} <Link data-kh-track="order_pay.sign" inline href={`/login/?return_to=${encodeURIComponent(here())}`}>{tr("Sign in")}</Link></Show>
            </p>
          </Show>
        </Show>
      </Layer>
    </main>
  );
}
