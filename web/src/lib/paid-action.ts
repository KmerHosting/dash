import { hasDashImpersonationSession, isInsufficientCreditError } from "@/lib/dash-auth-api";
import { memberAccount } from "@/lib/member-account";
import { DRAFT_PARAM, mayFinish, removeDraft, saveDraft, takeDraft } from "@/lib/purchase-draft";
import { shortageOf, signedInAccountId, usePurchase } from "@/lib/purchase";
import { tr } from "@/lib/ui-i18n";

// A paid action on a service the customer already has: renewal, upgrade, storage. The customer confirms
// the amount, the action runs from the balance, and when the balance is too low the shared pop-up opens.
// Back from the top-up the action finishes by itself, once: for the same account, the same service in the
// same state and a price that is not higher. Anything else charges nothing.

type Notice = { kind: "error" | "info" | "success" | "warning"; title: string; subtitle?: string };
type Params = Record<string, string | number>;

export type PaidAction = {
  /** "hosting-renew", "domain-renew"… */
  kind: string;
  /** Service the action is for, and the choices the customer made. */
  target: string;
  params?: Params;
  /** What the action changes (renewal date, plan, storage). Once it is different, the action is not needed any more. */
  state: () => string | Promise<string>;
  /** Price on screen, in millionths of a dollar; 0 when it is not known. */
  amountMicros: number;
  /** Asks the price again before finishing, when the page did not just load it. */
  price?: () => Promise<number>;
  /** Address of this dashboard that opens the same service. */
  returnPath: string;
  send: (idempotencyKey: string) => Promise<unknown>;
  busy: string;
  success: { title: string; subtitle?: string };
  failure: string;
  /** Told how the action ended; not when the balance is too low, because it can still be finished. */
  ended?: (outcome: "ok" | "error") => void;
};

type Kept = { target: string; params: Params; state: string; person: string };
type Finders = Record<string, (target: string, params: Params) => PaidAction | null | undefined>;

const message = (error: unknown) => (error instanceof Error ? error.message : tr("Try again in a moment."));
/** Amounts are shown and confirmed in cents, so they are compared in cents. */
const cents = (micros: number) => Math.round(micros / 10_000);
const mark = (action: PaidAction) => `${action.kind}:${action.target}:`;

/** The person signed in, and the account they work on (its owner's id on somebody else's account). */
async function who() {
  const person = await signedInAccountId().catch(() => null);
  return { person, account: person && (memberAccount()?.id ?? person) };
}

/** A new confirmation replaces the ones kept before for the same service. */
function forget(action: PaidAction) {
  try {
    for (const key of Object.keys(window.localStorage)) {
      const at = key.indexOf(mark(action));
      if (at >= 0) removeDraft(key.slice(at));
    }
  } catch {
    // Storage unavailable: nothing was kept.
  }
}

async function keep(action: PaidAction, requiredMicros: number) {
  // An administrator who opened the account of a customer never leaves an order behind.
  if (hasDashImpersonationSession() || !(action.amountMicros > 0)) return null;
  // The server asks for more than the amount confirmed: the customer confirms again on the way back.
  if (cents(requiredMicros) > cents(action.amountMicros)) return null;
  const { person, account } = await who();
  const state = await Promise.resolve().then(action.state).catch(() => null);
  if (!person || !account || state === null) return null;
  return saveDraft<Kept>({
    id: mark(action) + crypto.randomUUID(),
    kind: action.kind,
    data: { target: action.target, params: action.params ?? {}, state, person },
    amountMicros: action.amountMicros,
    idempotencyKey: crypto.randomUUID(),
    resume: "topup",
    accountId: account,
  });
}

export function createPaidActions(page: { setBusy: (key: string) => void; setNotice: (notice: Notice | null) => void; reload: () => Promise<unknown> }) {
  const purchase = usePurchase();

  const run = async (action: PaidAction, idempotencyKey: string) => {
    page.setBusy(action.busy);
    page.setNotice(null);
    try {
      await action.send(idempotencyKey);
      action.ended?.("ok");
      page.setNotice({ kind: "success", ...action.success });
      await page.reload();
      return true;
    } catch (error) {
      const shortage = shortageOf(error, action.amountMicros);
      if (shortage) {
        const id = await keep(action, shortage.amountMicros);
        purchase.askTopUp(shortage, id ? `${action.returnPath}${action.returnPath.includes("?") ? "&" : "?"}${DRAFT_PARAM}=${encodeURIComponent(id)}` : action.returnPath);
      } else if (isInsufficientCreditError(error)) {
        page.setNotice({ kind: "warning", title: tr("Not enough balance"), subtitle: message(error) });
      } else {
        action.ended?.("error");
        page.setNotice({ kind: "error", title: action.failure, subtitle: message(error) });
      }
      return false;
    } finally {
      page.setBusy("");
    }
  };

  return {
    /** Runs an action the customer just confirmed. */
    pay: (action: PaidAction) => {
      forget(action);
      return run(action, crypto.randomUUID());
    },

    /**
     * Finishes the action named in the address, once the page has loaded its services. `finders` build the
     * action again from fresh data, or return null when the service is gone.
     */
    resume: async (finders: Finders) => {
      if (!new URLSearchParams(window.location.search).has(DRAFT_PARAM) || hasDashImpersonationSession()) return;
      for (const [kind, find] of Object.entries(finders)) {
        const draft = takeDraft<Kept>(kind);
        if (!draft) continue;
        const { person, account } = await who();
        if (!account || draft.accountId !== account || draft.data.person !== person) return;
        const action = find(draft.data.target, draft.data.params);
        if (!action) return;
        try {
          page.setBusy(action.busy);
          if (await action.state() !== draft.data.state) return;
          const amountMicros = cents(action.price ? await action.price() : action.amountMicros);
          if (!mayFinish({ ...draft, amountMicros: cents(draft.amountMicros) }, { accountId: account, amountMicros })) {
            page.setNotice({ kind: "warning", title: tr("The price has changed. Check the new amount before paying.") });
            return;
          }
        } catch (error) {
          page.setNotice({ kind: "error", title: action.failure, subtitle: message(error) });
          return;
        } finally {
          page.setBusy("");
        }
        await run(action, draft.idempotencyKey);
        return;
      }
    },
  };
}

/** Pay button of a confirmation: the amount and where it comes from. */
export const payLabel = (amount: string) => tr("Pay {v0} from balance", { v0: amount });
