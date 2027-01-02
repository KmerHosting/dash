import { For } from "solid-js";
import { Checkbox, Link } from "@/carbon";
import { tr } from "@/lib/ui-i18n";

const POLICIES: Record<string, { href: string; label: () => string }> = {
  "{terms}": { href: "https://kmerhosting.com/terms", label: () => tr("Terms of Service") },
  "{refund}": { href: "https://kmerhosting.com/refund", label: () => tr("Refund Policy") },
  "{aup}": { href: "https://kmerhosting.com/acceptable-use", label: () => tr("Acceptable Use Policy") },
};

/**
 * Required checkbox above the button of every order. A paid order accepts the Terms of Service and the
 * Refund Policy; free hosting accepts the Acceptable Use Policy. The order button stays off until it is ticked.
 */
export function OrderConsent(props: { id: string; free?: boolean; checked: boolean; onChange: (checked: boolean) => void }) {
  // The policy names are links placed where each language needs them.
  const sentence = () => (props.free
    ? tr("I will not use this hosting for phishing, spam, malware, crypto mining, attacks on other systems, piracy or any illegal activity. I understand that my account will be terminated without notice if I do. See the {aup} to learn more.")
    : tr("I agree to the {terms} and the {refund}.")).split(/(\{terms\}|\{refund\}|\{aup\})/);
  return (
    <Checkbox data-kh-track="order_consent.i_will_not_use"
      id={props.id}
      class="order-consent"
      checked={props.checked}
      onChange={(_event, { checked }) => props.onChange(checked)}
      labelText={
        <For each={sentence()}>
          {(part) => POLICIES[part]
            ? <Link data-kh-track="order_consent.link" href={POLICIES[part].href} target="_blank" rel="noreferrer" inline>{POLICIES[part].label()}</Link>
            : part}
        </For>
      }
    />
  );
}
