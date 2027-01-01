import { createContext, createSignal, Show, useContext, type JSX } from "solid-js";
import { Modal } from "@/carbon";
import { DashAuthError, isInsufficientCreditError } from "@/lib/dash-auth-api";
import { may } from "@/lib/member-account";
import { MIN_TOPUP_MICROS, topUpFor } from "@/lib/purchase-draft";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { tr } from "@/lib/ui-i18n";

// The last step of every purchase: one button that pays from the KmerHosting balance. When the balance
// is too low a pop-up shows the three amounts and opens the top-up page; when nobody is signed in a
// pop-up opens the sign-in page. Both come back to `returnPath`, usually with ?draft=<id>.

export type Shortage = { amountMicros: number; balanceMicros: number };
type Pending = { kind: "balance"; shortage: Shortage; returnPath: string } | { kind: "signin"; returnPath: string };

export type PurchaseDialogs = {
  /** Shows the balance, the amount and what is missing. returnPath: a path of this dashboard. */
  askTopUp: (shortage: Shortage, returnPath: string) => void;
  /** Asks to sign in or create an account, then comes back to returnPath. Nothing is charged. */
  askSignIn: (returnPath: string) => void;
};

const usd = (micros: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(micros / 1_000_000);
const micros = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

/**
 * The amounts of a purchase refused for a low balance, whatever service answered, or null for another
 * error. `amountMicros` is the price on screen, used when the server does not repeat it.
 */
export function shortageOf(error: unknown, amountMicros = 0): Shortage | null {
  const code = error instanceof DashAuthError ? error.code : String((error as { code?: unknown } | null)?.code || "");
  if (code !== "insufficient_balance" && !isInsufficientCreditError(error)) return null;
  const details = ((error as { details?: Record<string, unknown> | null } | null)?.details ?? {}) as Record<string, unknown>;
  const required = micros(details.requiredMicros) || amountMicros;
  const balance = micros(details.balanceMicros);
  if (!(required > 0) || balance === null) return null;
  return { amountMicros: required, balanceMicros: Math.max(0, balance) };
}

/** Email orders answer 200 with status "requires_credit" and amounts in dollars. */
export function shortageOfEmailOrder(result: { status?: string; total?: number; balance?: number }): Shortage | null {
  if (result.status !== "requires_credit") return null;
  return { amountMicros: Math.round(Number(result.total || 0) * 1_000_000), balanceMicros: Math.max(0, Math.round(Number(result.balance || 0) * 1_000_000)) };
}

/** Top-up page prefilled with the missing amount. Only kmerhosting.com addresses may be returned to. */
export function topUpPath(shortage: Shortage, returnPath: string) {
  const amount = (topUpFor(shortage.amountMicros, shortage.balanceMicros).topUp / 1_000_000).toFixed(2);
  const back = window.location.hostname.endsWith(".kmerhosting.com")
    ? `&continue_url=${encodeURIComponent(new URL(returnPath, window.location.origin).toString())}`
    : "";
  return `/?view=credit&checkout_amount=${amount}${back}`;
}

/** Account signed in on this browser, or null. */
export async function signedInAccountId() {
  const { data, error } = await supabaseBrowser.auth.getClaims();
  return error ? null : String(data?.claims?.sub || "") || null;
}

export function BalanceSummary(props: { shortage: Shortage }) {
  const sums = () => topUpFor(props.shortage.amountMicros, props.shortage.balanceMicros);
  return (
    <div class="balance-dialog">
      <p>{tr("Your KmerHosting balance is too low for this purchase. Top up first, then your order finishes by itself.")}</p>
      <dl>
        <div><dt>{tr("Your balance")}</dt><dd>{usd(props.shortage.balanceMicros)}</dd></div>
        <div><dt>{tr("Amount to pay")}</dt><dd>{usd(props.shortage.amountMicros)}</dd></div>
        <div class="balance-dialog__missing"><dt>{tr("Missing amount")}</dt><dd>{usd(sums().missing)}</dd></div>
      </dl>
      <Show when={sums().topUp === MIN_TOPUP_MICROS && sums().left > 0}>
        <p class="balance-dialog__note">{tr("The minimum top-up is {v0}. The {v1} left over stays on your balance.", { v0: usd(MIN_TOPUP_MICROS), v1: usd(sums().left) })}</p>
      </Show>
    </div>
  );
}

const PurchaseContext = createContext<PurchaseDialogs | null>(null);

export function PurchaseProvider(props: { children?: JSX.Element }) {
  const [pending, setPending] = createSignal<Pending | null>(null);
  const close = () => setPending(null);
  const balance = () => { const value = pending(); return value?.kind === "balance" ? value : null; };
  const signin = () => { const value = pending(); return value?.kind === "signin" ? value : null; };
  // Somebody working on another person's account cannot always add funds to it.
  const mayTopUp = () => may("billing.view");

  return (
    <PurchaseContext.Provider value={{
      askTopUp: (shortage, returnPath) => setPending({ kind: "balance", shortage, returnPath }),
      askSignIn: (returnPath) => setPending({ kind: "signin", returnPath }),
    }}>
      {props.children}
      <Modal data-kh-track="balance_dialog"
        open={Boolean(balance())}
        size="xs"
        modalHeading={tr("Not enough balance")}
        primaryButtonText={balance() ? tr("Top up {v0}", { v0: usd(topUpFor(balance()!.shortage.amountMicros, balance()!.shortage.balanceMicros).topUp) }) : ""}
        secondaryButtonText={tr("Cancel")}
        primaryButtonDisabled={!mayTopUp()}
        onRequestSubmit={() => { const value = balance(); if (value) window.location.assign(topUpPath(value.shortage, value.returnPath)); }}
        onRequestClose={close}
      >
        <Show when={balance()}>
          {(value) => (
            <>
              <BalanceSummary shortage={value().shortage} />
              <Show when={!mayTopUp()}><p class="balance-dialog__note">{tr("Ask the owner of this account to top up.")}</p></Show>
            </>
          )}
        </Show>
      </Modal>
      <Modal data-kh-track="sign_in_dialog"
        open={Boolean(signin())}
        size="xs"
        modalHeading={tr("Sign in to pay")}
        primaryButtonText={tr("Sign in")}
        secondaryButtonText={tr("Create an account")}
        onRequestSubmit={() => { const value = signin(); if (value) window.location.assign(`/login/?return_to=${encodeURIComponent(value.returnPath)}`); }}
        onSecondarySubmit={() => { const value = signin(); if (value) window.location.assign(`/register/?return_to=${encodeURIComponent(value.returnPath)}`); }}
        onRequestClose={close}
      >
        <p>{tr("Your order is saved. You come back to this step right after.")}</p>
      </Modal>
    </PurchaseContext.Provider>
  );
}

export function usePurchase() {
  const context = useContext(PurchaseContext);
  if (!context) throw new Error("usePurchase must be used within PurchaseProvider");
  return context;
}
