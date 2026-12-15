import { Show, createSignal, createEffect, on, onMount, onCleanup } from "solid-js";
import { Portal } from "solid-js/web";
import { dashAuth } from "@/lib/dash-auth-api";
import { currentDashCopy } from "@/lib/dash-i18n";

type Debt = {
  balanceMicros: number;
  currency: "USD";
  dueDate: string | null;
  status: string;
};

function formatDebt(valueMicros: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(valueMicros / 1_000_000);
}

export function CreditDebtSummary() {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const [target, setTarget] = createSignal<HTMLElement | null>(null);
  const [debt, setDebt] = createSignal<Debt | null>(null);

  onMount(() => {
    const syncTarget = () => {
      const nextTarget = document.querySelector<HTMLElement>(".credit-panel");
      setTarget((current) => current === nextTarget ? current : nextTarget);
    };

    syncTarget();
    const observer = new MutationObserver(syncTarget);
    observer.observe(document.body, { childList: true, subtree: true });
    onCleanup(() => observer.disconnect());
  });

  createEffect(on([target], () => {
    if (!target()) return;
    let active = true;

    dashAuth<{ debt?: Debt }>("/account/summary", {})
      .then((summary) => {
        if (active) setDebt(summary.debt ?? { balanceMicros: 0, currency: "USD", dueDate: null, status: "clear" });
      })
      .catch(() => {
        if (active) setDebt(null);
      });

    onCleanup(() => {
      active = false;
    });
  }));

  

  return (
    <Show when={debt() && target()} keyed>
      {(mount) => <Portal mount={mount}>{<div class="credit-debt-summary" aria-label={ui().outstandingDebt}>
      <span class="credit-debt-summary__label">{ui().outstandingDebt}</span>
      <div class="credit-debt-summary__value">
        <strong>{formatDebt(debt()!.balanceMicros, debt()!.currency)}</strong>
        {debt()!.balanceMicros > 0 && debt()!.dueDate ? (
          <span>{ui().due} {new Date(debt()!.dueDate!).toLocaleDateString()}</span>
        ) : null}
      </div>
    </div>}</Portal>}
    </Show>
  );
}
