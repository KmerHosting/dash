import { createSignal, createEffect, on, onCleanup, type Accessor } from "solid-js";
import { Button, Modal, SkeletonText, Tag, TextInput, Tile, Toggle } from "@/carbon";
import { Add, Purchase } from "@/carbon/icons";
import { dashAuth } from "@/lib/dash-auth-api";
import { cardCopy } from "@/lib/card-i18n";
import { createToastWhen } from "@/lib/notifications";
import { tr } from "@/lib/ui-i18n";

type SavedCard = { id: string; brand: string | null; last4: string | null; expMonth: number | null; expYear: number | null; isDefault: boolean };

// True once the card gateway has its keys. Until then nothing about cards is shown anywhere.
// `failed` is set when the check itself could not be made, so callers can offer a retry
// instead of treating a network error as "cards are off".
export function createCardPaymentsState() {
  const [enabled, setEnabled] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const [attempt, setAttempt] = createSignal(0);
  createEffect(on([attempt], () => {
    let active = true;
    dashAuth<{ enabled: boolean }>("/account/stripe/config", {})
      .then((result) => { if (active) { setEnabled(Boolean(result.enabled)); setFailed(false); } })
      .catch(() => { if (active) setFailed(true); });
    onCleanup(() => { active = false; });
  }));
  const retry = () => { setFailed(false); setAttempt((value) => value + 1); };
  return {
    get enabled() {
      return enabled();
    },
    get failed() {
      return failed();
    },
    retry,
  };
}

export function createCardPayments(): Accessor<boolean> {
  const state = createCardPaymentsState();
  return () => state.enabled;
}

function brandName(brand: string | null) {
  if (!brand) return "Card";
  return brand === "amex" ? "American Express" : brand.charAt(0).toUpperCase() + brand.slice(1);
}

// Cards saved for automatic renewals. The card form itself is Stripe's hosted page.
export function SavedCards(props: { locale: string }) {
  const copy = () => cardCopy(props.locale);
  
  const __cardPaymentsState = createCardPaymentsState();
  const [cards, setCards] = createSignal<SavedCard[] | null>(null);
  const [autoPay, setAutoPay] = createSignal(true);
  const [removing, setRemoving] = createSignal<SavedCard | null>(null);
  const [confirmText, setConfirmText] = createSignal("");
  const [busy, setBusy] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  const [success, setSuccess] = createSignal<string | null>(null);
  createToastWhen(error, (value) => ({ kind: "error", title: copy().failed, subtitle: value }), () => setError(null));
  createToastWhen(success, (value) => ({ kind: "success", title: value }), () => setSuccess(null));

  const run = async (key: string, body: Record<string, unknown>) => {
    setBusy(key);
    try {
      const result = await dashAuth<{ methods: SavedCard[]; autoPay?: boolean }>("/account/stripe/methods", body);
      setCards(result.methods);
      if (typeof result.autoPay === "boolean") setAutoPay(result.autoPay);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy().failed);
    } finally {
      setBusy(null);
    }
  };

  createEffect(on([() => __cardPaymentsState.enabled, () => run, () => copy().saved], () => {
    if (!__cardPaymentsState.enabled) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("card") === "saved") queueMicrotask(() => setSuccess(copy().saved));
    if (url.searchParams.has("card")) {
      url.searchParams.delete("card");
      window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    }
    queueMicrotask(() => void run("list", { action: "list" }));
  }));

  const addCard = async () => {
    setBusy("add");
    try {
      const result = await dashAuth<{ url: string }>("/account/stripe/setup", {});
      window.location.assign(result.url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy().failed);
      setBusy(null);
    }
  };

  

  

  return <>{(__cardPaymentsState.failed && !__cardPaymentsState.enabled) ? ((
      <section class="saved-cards" aria-labelledby="saved-cards-title">
        <h2 id="saved-cards-title" class="credit-page__heading">{copy().title}</h2>
        <Tile class="saved-cards__card saved-cards__card--empty" role="alert">
          <span>{tr("Unable to load your saved cards.")}</span>
          <Button data-kh-notrack size="sm" kind="ghost" onClick={__cardPaymentsState.retry}>{tr("Try again")}</Button>
        </Tile>
      </section>
    )) : (!__cardPaymentsState.enabled) ? (null) : ((
    <section class="saved-cards" aria-labelledby="saved-cards-title">
      <div class="saved-cards__head">
        <div>
          <h2 id="saved-cards-title" class="credit-page__heading">{copy().title}</h2>
          <p class="saved-cards__intro">{copy().intro}</p>
        </div>
        <Button data-kh-notrack size="sm" kind="tertiary" renderIcon={Add} disabled={busy() === "add"} onClick={() => void addCard()}>{copy().add}</Button>
      </div>
      {cards() === null ? (
        <Tile class="saved-cards__card" role="status" aria-busy="true"><SkeletonText width="40%" /></Tile>
      ) : cards()!.length === 0 ? (
        <Tile class="saved-cards__card saved-cards__card--empty">{copy().empty}</Tile>
      ) : (
        <ul class="saved-cards__list">
          {cards()!.map((card) => (
            <li>
              <Tile class="saved-cards__card">
                <Purchase size={24} aria-hidden="true" />
                <div class="saved-cards__details">
                  <strong>{brandName(card.brand)} •••• {card.last4}</strong>
                  {card.expMonth && card.expYear ? <span>{copy().expires.replace("{{date}}", `${String(card.expMonth).padStart(2, "0")}/${card.expYear}`)}</span> : null}
                </div>
                {card.isDefault ? <Tag type="blue" size="sm">{copy().isDefault}</Tag> : (
                  <Button data-kh-notrack size="sm" kind="ghost" disabled={busy() !== null} onClick={() => void run(card.id, { action: "default", id: card.id })}>{copy().makeDefault}</Button>
                )}
                <Button data-kh-notrack size="sm" kind="ghost" disabled={busy() !== null} onClick={() => { setConfirmText(""); setRemoving(card); }}>{copy().remove}</Button>
              </Tile>
            </li>
          ))}
        </ul>
      )}
      {cards() && cards()!.length > 0 ? (
        <Toggle data-kh-notrack
          id="saved-cards-auto-pay"
          size="sm"
          labelText={copy().autoPay}
          labelA={copy().autoPayOff}
          labelB={copy().autoPayOn}
          toggled={autoPay()}
          disabled={busy() !== null}
          onToggle={(checked) => void run("autopay", { action: "autopay", enabled: checked })}
        />
      ) : null}
      <Modal data-kh-notrack
        open={removing() !== null}
        danger
        size="xs"
        modalHeading={copy().confirmTitle}
        primaryButtonText={copy().remove}
        secondaryButtonText={copy().cancel}
        primaryButtonDisabled={confirmText().trim() !== "REMOVE" || busy() !== null}
        onRequestClose={() => setRemoving(null)}
        onSecondarySubmit={() => setRemoving(null)}
        onRequestSubmit={() => {
          if (!removing() || confirmText().trim() !== "REMOVE") return;
          const card = removing();
          setRemoving(null);
          void run(card!.id, { action: "remove", id: card!.id });
        }}
      >
        <p class="saved-cards__confirm">{copy().confirmBody.replace("{{card}}", removing() ? `${brandName(removing()!.brand)} •••• ${removing()!.last4}` : "")}</p>
        <TextInput id="saved-card-remove-confirm" labelText={copy().confirmLabel} value={confirmText()} autocomplete="off" onChange={(event) => setConfirmText(event.target.value)} />
      </Modal>
    </section>
  ))}</>;
}
