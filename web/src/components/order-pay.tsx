import { SectionSkeleton } from "@/components/loading-skeletons";
import { createRenderEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { Button, InlineLoading, InlineNotification, Layer, RadioTile } from "@/carbon";
import { Login, Purchase, Wallet } from "@/carbon/icons";
import { DashAuthError, orderPublic } from "@/lib/dash-auth-api";
import { currentDashCopy } from "@/lib/dash-i18n";
import { rechargeMethods, type RechargeGateway } from "@/lib/payment-methods";
import { setUiLocale, tr } from "@/lib/ui-i18n";

// /order/pay/?t=<token>: pays a pending order. Public on purpose, so anyone with the link can pay
// for the account owner by card, PayPal or Mobile Money. Paying with account credit needs the
// owner signed in. The token is random and only shown to the owner; the page reads everything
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
type Method = "credit" | RechargeGateway;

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
  const [method, setMethod] = createSignal<Method>("camerpay");
  const [busy, setBusy] = createSignal(false);
  const [checking, setChecking] = createSignal(Boolean(returnedInvoice));
  const [paymentFailed, setPaymentFailed] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);

  const load = () => orderPublic<OrderView>("dashboard-orders", "/public/view", { token }).then(
    (next) => {
      setView(next);
      if (next.viewer.isOwner && method() === "camerpay" && (next.viewer.creditUsdMicros ?? 0) >= next.order.amountUsdMicros) setMethod("credit");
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
  const creditShort = () => (viewer()?.isOwner ? Math.max(0, order()!.amountUsdMicros - (viewer()!.creditUsdMicros ?? 0)) : 0);
  const here = () => `${window.location.pathname}?t=${encodeURIComponent(token)}`;

  const payExternal = async () => {
    if (busy() || method() === "credit") return;
    setBusy(true);
    setError(null);
    try {
      const gateway = method() as RechargeGateway;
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

  const payWithCredit = async () => {
    if (busy()) return;
    setBusy(true);
    setError(null);
    try {
      const result = await orderPublic<{ order: PublicOrder }>("dashboard-orders", "/pay-with-credit", { token });
      setView((current) => (current ? { ...current, order: result.order } : current));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
    await load();
    setBusy(false);
  };

  const addCredit = () => {
    const amount = Math.max(5, Math.ceil(creditShort() / 10_000) / 100).toFixed(2);
    const back = window.location.hostname.endsWith(".kmerhosting.com")
      ? `&continue_url=${encodeURIComponent(`${window.location.origin}${here()}`)}`
      : "";
    window.location.assign(`/?view=credit&checkout_amount=${amount}${back}`);
  };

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
          <div class="charge-actions"><Button kind="secondary" href="/">{tr("Back to the dashboard")}</Button></div>
        </Show>

        <Show when={!view() && !missing() && !error()}><SectionSkeleton lines={4} /></Show>
        <Show when={error()}>
          <InlineNotification kind="error" lowContrast hideCloseButton title={tr("The payment did not go through")} subtitle={error()!} />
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
            <div class="charge-actions"><Button kind="secondary" href="/">{tr("Back to the dashboard")}</Button></div>
          </Show>

          <Show when={payable() && !checking()}>
            <fieldset class="order-pay__methods recharge-methods" role="radiogroup">
              <legend>{ui().rechargeMethodsGeneric}</legend>
              <RadioTile id="order-method-credit" name="order-method" value="credit" checked={method() === "credit"} onChange={() => setMethod("credit")} class="recharge-method">
                <span class="recharge-method__body"><span class="recharge-method__text"><strong>{tr("KmerHosting credit")}</strong><span>{tr("Sign-in required")}</span></span></span>
              </RadioTile>
              <For each={methods()}>
                {(item) => (
                  <RadioTile id={`order-method-${item.id}`} name="order-method" value={item.id} checked={method() === item.id} onChange={() => setMethod(item.id)} class="recharge-method">
                    <span class="recharge-method__body">
                      <span class="recharge-method__text"><strong>{item.title}</strong>{item.detail ? <span>{item.detail}</span> : null}</span>
                      <span class="recharge-method__logos" aria-hidden="true"><For each={item.logos}>{(file) => <img src={`/payment-methods/${file}.svg`} alt="" loading="lazy" />}</For></span>
                    </span>
                  </RadioTile>
                )}
              </For>
            </fieldset>

            <Show when={method() === "credit"} fallback={
              <>
                <Show when={externalChargeMicros(order()!.amountUsdMicros) > order()!.amountUsdMicros}>
                  <p class="charge-note">{tr("{v0} will be charged. The rest stays as credit on the account.", { v0: usd(externalChargeMicros(order()!.amountUsdMicros)) })}</p>
                </Show>
                <div class="charge-actions">
                  <Button renderIcon={Purchase} disabled={busy()} onClick={() => void payExternal()}>
                    {busy() ? ui().generatingPaymentLink : tr("Pay {v0}", { v0: usd(externalChargeMicros(order()!.amountUsdMicros)) })}
                  </Button>
                </div>
              </>
            }>
              <Show when={viewer()?.signedIn} fallback={
                <div class="order-pay__credit">
                  <span>{tr("Sign in to pay with your credit.")}</span>
                  <Button size="sm" renderIcon={Login} href={`/login/?return_to=${encodeURIComponent(here())}`}>{tr("Sign in")}</Button>
                </div>
              }>
                <Show when={viewer()?.isOwner} fallback={
                  <InlineNotification kind="info" lowContrast hideCloseButton title={tr("This order belongs to another account")} subtitle={tr("Pay it by card, PayPal or Mobile Money.")} />
                }>
                  <div class="order-pay__credit">
                    <div><span>{tr("Your credit")}</span><strong>{usd(viewer()!.creditUsdMicros ?? 0)}</strong></div>
                    <Show when={creditShort()} fallback={
                      <Button size="sm" renderIcon={Wallet} disabled={busy()} onClick={() => void payWithCredit()}>{busy() ? tr("Paying…") : tr("Pay {v0}", { v0: usd(order()!.amountUsdMicros) })}</Button>
                    }>
                      <Button size="sm" kind="tertiary" renderIcon={Wallet} onClick={addCredit}>{tr("Add {v0}", { v0: usd(Math.max(MIN_EXTERNAL_MICROS, creditShort())) })}</Button>
                    </Show>
                  </div>
                </Show>
              </Show>
            </Show>
            <p class="charge-note">{tr("Anyone with this link can pay this order.")}</p>
          </Show>
        </Show>
      </Layer>
    </main>
  );
}
