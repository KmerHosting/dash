import { For } from "solid-js";
import { Column, Grid, TextInput } from "@/carbon";
import { tr } from "@/lib/ui-i18n";

const FIELDS = [
  ["firstName", () => tr("First name")], ["lastName", () => tr("Last name")], ["companyName", () => tr("Company (optional)")], ["email", () => tr("Email")],
  ["phoneCountryCode", () => tr("Phone country code")], ["phone", () => tr("Phone")], ["address", () => tr("Address")], ["city", () => tr("City")],
  ["state", () => tr("State / region")], ["postalCode", () => tr("Postal code")], ["country", () => tr("Country code (2 letters)")],
] as const;
export type ContactField = typeof FIELDS[number][0];

/** What the registrar asks for: everything but the company. */
export function contactComplete(contact: Record<ContactField, string>) {
  return FIELDS.every(([key]) => key === "companyName" || contact[key].trim())
    && /^\S+@\S+\.\S+$/.test(contact.email.trim()) && /^[a-z]{2}$/i.test(contact.country.trim());
}

/** The registrant contact typed in an order form before signing in; it is saved with the order. */
export function RegistrantContactFields(props: { idPrefix: string; value: Record<ContactField, string>; onChange: (key: ContactField, value: string) => void }) {
  return (
    <Grid condensed>
      <For each={FIELDS}>
        {([key, label]) => (
          <Column sm={4} md={4} lg={8}>
            <TextInput id={`${props.idPrefix}-${key}`} labelText={label()} value={props.value[key]} onChange={(event) => props.onChange(key, event.target.value)} />
          </Column>
        )}
      </For>
    </Grid>
  );
}
