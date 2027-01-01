import { createSignal, Show } from "solid-js";
import { Button, DismissibleTag, TextInput } from "@/carbon";
import type { PromoPreview } from "@/lib/order-promo";
import { tr } from "@/lib/ui-i18n";

/**
 * Promo code input for order cards. The parent checks the code (onApply resolves when it is
 * valid and rejects with a message otherwise) and shows the discounted total; the product's
 * purchase function applies the code again on the server when the order is placed.
 */
export function PromoCodeField(props: {
  id: string;
  applied: string | null;
  discountLabel?: string | null;
  disabled?: boolean;
  /** Replaces the help under the code: not checked yet, or no discount for this order. */
  note?: string | null;
  onApply: (code: string) => Promise<void>;
  onRemove: () => void;
}) {
  
  const [value, setValue] = createSignal("");
  const [checking, setChecking] = createSignal(false);
  const [error, setError] = createSignal("");

  const apply = async () => {
    const code = value().trim().toUpperCase();
    if (!code || checking()) return;
    setChecking(true);
    setError("");
    try {
      await props.onApply(code);
      setValue("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : tr("This promo code is invalid."));
    } finally {
      setChecking(false);
    }
  };

  

  return <>{(props.applied) ? ((
      <div class="promo-code-field promo-code-field--applied">
        <span class="promo-code-field__label">{tr("Promo code")}</span>
        <div class="promo-code-field__applied">
          <DismissibleTag data-kh-track="promo_code_field.on_remove" type="green" size="md" text={props.applied} dismissTooltipLabel={tr("Remove code")} disabled={props.disabled} onClose={props.onRemove} />
          {props.discountLabel ? <span class="promo-code-field__saving">{props.discountLabel}</span> : null}
        </div>
        <span class="promo-code-field__help" aria-live="polite">{props.note ?? tr("The discount applies to this order. Renewals are at the normal price.")}</span>
      </div>
    )) : ((
    <div class="promo-code-field">
      {/* Visible label outside the row so the button lines up with the input, not with an error below it. */}
      <span class="promo-code-field__label" aria-hidden="true">{tr("Promo code")}</span>
      <div class="promo-code-field__row">
        <TextInput
          id={props.id}
          size="sm"
          hideLabel
          labelText={tr("Promo code")}
          placeholder={tr("Enter a code")}
          autocomplete="off"
          value={value()}
          disabled={props.disabled || checking()}
          invalid={Boolean(error())}
          invalidText={error()}
          onChange={(event) => { setValue(event.target.value.toUpperCase()); setError(""); }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void apply();
            }
          }}
        />
        <Button data-kh-track="promo_code_field.apply" kind="tertiary" size="sm" disabled={props.disabled || checking() || !value().trim()} onClick={() => void apply()}>
          {checking() ? tr("Checking…") : tr("Apply")}
        </Button>
      </div>
    </div>
  ))}</>;
}

const money = (micros: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(micros / 1_000_000);

/** Lines of the order summary: the price before the code, then the discount. */
export function PromoLines(props: { quote: PromoPreview | null }) {
  return <Show when={props.quote}>{(quote) => <>
    <div><dt>{tr("Subtotal")}</dt><dd>{money(quote().fullAmountMicros)}</dd></div>
    <div><dt>{tr("Discount")} ({quote().code})</dt><dd>−{money(quote().discountMicros)}</dd></div>
  </>}</Show>;
}

/** The price to pay, with the full price struck through when a code lowers it. */
export function PromoTotal(props: { quote: PromoPreview | null; micros: number }) {
  return <>{money(props.quote?.totalMicros ?? props.micros)}<Show when={props.quote}>{(quote) => <>{" "}<s class="promo-total-before">{money(quote().fullAmountMicros)}</s></>}</Show></>;
}
