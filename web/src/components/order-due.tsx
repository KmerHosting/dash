import { onCleanup, onMount, Show } from "solid-js";
import { MIN_TOPUP_MICROS, topUpFor } from "@/lib/purchase-draft";
import { tr } from "@/lib/ui-i18n";

const usd = (micros: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(micros / 1_000_000);

/**
 * Under the amount due: the next renewal, the balance and what a top-up would leave. The balance is null
 * when it is unknown (signed out, or not visible to this member): then only the minimum is said.
 */
export function OrderDue(props: { dueMicros: number | null; renewalMicros?: number | null; months?: number; balanceMicros: number | null }) {
  const due = () => props.dueMicros ?? 0;
  const short = () => props.balanceMicros !== null && props.balanceMicros < due();
  const sums = () => topUpFor(due(), props.balanceMicros ?? 0);
  return (
    <Show when={due() > 0}>
      <dl class="hosting-order-card__summary-list order-due">
        <Show when={(props.renewalMicros ?? 0) > 0 && props.months}>
          <div><dt>{tr("Renewal")}</dt><dd>{usd(props.renewalMicros!)} / {props.months === 1 ? tr("month") : tr("{v0} months", { v0: props.months! })}</dd></div>
        </Show>
        <Show when={props.balanceMicros !== null}>
          <div><dt>{tr("Your balance")}</dt><dd>{usd(props.balanceMicros!)}</dd></div>
          <Show when={short()}><div><dt>{tr("Top-up needed")}</dt><dd>{usd(sums().topUp)}</dd></div></Show>
          <div><dt>{tr("Balance after this order")}</dt><dd>{usd(short() ? sums().left : props.balanceMicros! - due())}</dd></div>
        </Show>
      </dl>
      <Show when={props.balanceMicros === null && due() < MIN_TOPUP_MICROS}>
        <p class="table-secondary">{tr("The minimum top-up is {v0}. The {v1} left over stays on your balance.", { v0: usd(MIN_TOPUP_MICROS), v1: usd(MIN_TOPUP_MICROS - due()) })}</p>
      </Show>
    </Show>
  );
}

/** Tells once when the order form is really on screen, not only ready in a hidden tab. */
export function OrderOpened(props: { onOpen: () => void }) {
  let mark: HTMLSpanElement | undefined;
  onMount(() => {
    if (!mark || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      props.onOpen();
    });
    observer.observe(mark);
    onCleanup(() => observer.disconnect());
  });
  return <span ref={mark} class="order-opened" aria-hidden="true" />;
}
