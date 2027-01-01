import { createSignal, createEffect, on, onCleanup } from "solid-js";
import { Button, SkeletonText } from "@/carbon";
import { CheckmarkOutline, Close, CloudOffline, Time, Wallet, WarningAltFilled } from "@/carbon/icons";
import { StepHead, StepNotice, StepPage } from "@/components/step-card";
import { useRouter } from "@/lib/router";
import { DashAuthError, clearDashSession, dashAuth } from "@/lib/dash-auth-api";
import { chargeApprovalCopy } from "@/lib/charge-approval-i18n";
import { currentDashCopy } from "@/lib/dash-i18n";

// /pay/?request=<id>: another application asks the signed-in customer to pay from the balance.
// Everything shown comes from the server; the address only names the request.

type Charge = {
  id: string;
  status: "pending" | "paid" | "cancelled" | "expired" | "failed";
  description: string;
  amountMicros: number;
  refundedMicros: number;
  returnUrl: string;
  expiresAt: string;
};
type View = { charge: Charge; merchantName: string; balanceMicros: number };

const usd = (micros: number) => `$${(micros / 1_000_000).toFixed(2)}`;

export function ChargeApproval() {
  const router = useRouter();
  const __dashCopy = currentDashCopy;
  const copy = () => chargeApprovalCopy(__dashCopy().locale);
  const [view, setView] = createSignal<View | null>(null);
  const [missing, setMissing] = createSignal(false);
  const [busy, setBusy] = createSignal<"approve" | "cancel" | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  const load = (id: string) => dashAuth<View>("/account/charge-requests/view", { requestId: id }).then(
    (next) => setView(next),
    (reason: unknown) => {
      if (reason instanceof DashAuthError && reason.code === "charge_request_not_found") setMissing(true);
      else setError(reason instanceof Error ? reason.message : String(reason));
    },
  );

  createEffect(on([() => load], () => {
    const id = new URLSearchParams(window.location.search).get("request") || "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of the page data
    void load(id);
    // The balance may have changed in another tab (a top-up).
    const refresh = () => { if (document.visibilityState === "visible") void load(id); };
    document.addEventListener("visibilitychange", refresh);
    onCleanup(() => document.removeEventListener("visibilitychange", refresh));
  }));

  const act = async (action: "approve" | "cancel") => {
    if (!view() || busy()) return;
    const requestId = view()!.charge.id;
    setBusy(action);
    setError(null);
    try {
      await dashAuth(`/account/charge-requests/${action}`, { requestId, ...(action === "approve" ? { amountMicros: view()!.charge.amountMicros } : {}) });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
    // Show what the server holds, whether the call worked or not.
    await load(requestId);
    setBusy(null);
  };

  const switchAccount = async () => {
    await clearDashSession();
    router.replace(`/login/?return_to=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`);
  };

  const charge = () => view()?.charge;
  const merchant = () => view()?.merchantName || "";
  const withMerchant = (text: string) => text.replace("{merchant}", merchant());
  const shortMicros = () => charge() && view() ? Math.max(0, charge()!.amountMicros - view()!.balanceMicros) : 0;
  const pending = () => charge()?.status === "pending";

  const addCredit = () => {
    const amount = (Math.ceil(shortMicros() / 10_000) / 100).toFixed(2);
    // Brings the customer back here once the top-up is confirmed (only dashboard addresses are accepted).
    const back = window.location.hostname.endsWith(".kmerhosting.com")
      ? `&continue_url=${encodeURIComponent(`${window.location.origin}/pay/?request=${view()?.charge.id}`)}`
      : "";
    // A full load: the dashboard reads these parameters when it starts.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/?view=credit&checkout_amount=${amount}${back}`);
  };

  const details = () => (
    <div class="step-card__panel">
      <dl>
        <div><dt>{copy().application}</dt><dd>{merchant()}</dd></div>
        <div><dt>{copy().item}</dt><dd>{charge()!.description}</dd></div>
        {!pending() && charge()!.status !== "paid" ? <div><dt>{__dashCopy().copy.strings.amount}</dt><dd>{usd(charge()!.amountMicros)}</dd></div> : null}
        {pending() ? <div><dt>{copy().balance}</dt><dd>{usd(view()!.balanceMicros)}</dd></div> : null}
        {pending() && !shortMicros() ? <div><dt>{copy().balanceAfter}</dt><dd>{usd(view()!.balanceMicros - charge()!.amountMicros)}</dd></div> : null}
        {charge()!.refundedMicros ? <div><dt>{copy().refunded}</dt><dd>{usd(charge()!.refundedMicros)}</dd></div> : null}
      </dl>
    </div>
  );

  return (
    <StepPage busy={!view() && !missing() && !error()}>
      {!view() && !missing() && !error() ? (
        <div class="step-card__loading" aria-hidden="true"><SkeletonText heading width="70%" /><SkeletonText width="90%" /><SkeletonText width="60%" /></div>
      ) : null}

      {missing() ? (
        <StepHead mark={<Wallet size={24} />} title={copy().missingTitle} text={copy().missingBody}>
          <div class="step-card__actions">
            <Button data-kh-notrack onClick={() => void switchAccount()}>{copy().switchAccount}</Button>
            <Button data-kh-notrack kind="ghost" href="/">{copy().dashboard}</Button>
          </div>
        </StepHead>
      ) : null}

      {!view() && !missing() && error() ? (
        <StepHead mark={<CloudOffline size={24} />} title={copy().failedTitle} text={error()!}>
          <div class="step-card__actions"><Button data-kh-notrack href="/">{copy().dashboard}</Button></div>
        </StepHead>
      ) : null}

      {view() && charge() && pending() ? (
        <StepHead mark={<Wallet size={24} />} title={withMerchant(copy().title)}>
          <p class="step-card__amount">{usd(charge()!.amountMicros)}</p>
          {details()}
          {error() ? <StepNotice error icon={<WarningAltFilled size={16} />} title={copy().failedTitle} text={error()!} /> : null}
          {shortMicros() ? <StepNotice icon={<WarningAltFilled size={16} />} title={copy().shortTitle} text={copy().shortBody.replace("{amount}", usd(shortMicros()))} /> : null}
          <div class="step-card__actions step-card__actions--pair">
            <Button data-kh-notrack kind="tertiary" onClick={() => void act("cancel")} disabled={Boolean(busy())}>{copy().cancel}</Button>
            {shortMicros() ? (
              <Button data-kh-notrack onClick={addCredit} disabled={Boolean(busy())}>{copy().addCredit}</Button>
            ) : (
              <Button data-kh-notrack onClick={() => void act("approve")} disabled={Boolean(busy())}>
                {busy() === "approve" ? copy().paying : copy().pay.replace("{amount}", usd(charge()!.amountMicros))}
              </Button>
            )}
          </div>
          <p class="step-card__note">{withMerchant(copy().note)}</p>
        </StepHead>
      ) : null}

      {view() && charge() && !pending() ? (
        <StepHead
          mark={charge()!.status === "paid" ? <CheckmarkOutline size={24} /> : charge()!.status === "expired" ? <Time size={24} /> : <Close size={24} />}
          title={copy().status[charge()!.status]}
          text={withMerchant(charge()!.status === "paid" ? copy().paidBody : copy().closedBody)}
        >
          {charge()!.status === "paid" ? <p class="step-card__amount">{usd(charge()!.amountMicros)}</p> : null}
          {details()}
          <div class="step-card__actions">
            <Button data-kh-notrack onClick={() => { if (charge()!.returnUrl.startsWith("https://")) window.location.assign(charge()!.returnUrl); }}>
              {withMerchant(copy().back)}
            </Button>
          </div>
        </StepHead>
      ) : null}
    </StepPage>
  );
}
