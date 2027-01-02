import { createEffect, createMemo, createSignal, For, on, Show } from "solid-js";
import { Button } from "@/carbon";
import { adviceHidden, countOffer, hideAdvice, knownQuota, roomFor, storageAlert, type Need, type Reading } from "@/lib/hosting-advice";
import { tr } from "@/lib/ui-i18n";

export const hostingSize = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB` : `${Math.round(mb * 10) / 10} MB`);
const readAt = (date: Date) => `${new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(date)} UTC`;

/** Storage that is almost full: the real figures, how to free space, and the larger plans. */
export function StorageAdvice(props: { serviceId: string; reading: Reading | null; onCompare?: () => void }) {
  const [closed, setClosed] = createSignal(false);
  const [help, setHelp] = createSignal(false);
  const alert = createMemo(() => {
    const figures = storageAlert(props.reading);
    return figures && !closed() && !adviceHidden(props.serviceId, figures.percent) ? figures : null;
  });
  createEffect(on(() => Boolean(alert()), (shown, before) => { if (shown && !before) countOffer("upgrade_offer_seen", "disk"); }));
  return (
    <Show when={alert()}>{(figures) => (
      <section class="hosting-advice" aria-label={tr("Storage")}>
        <p>
          <strong>{tr("You use {v0} of {v1}.", { v0: hostingSize(figures().used), v1: hostingSize(figures().limit) })}</strong>{" "}
          {tr("See which files to remove, or compare the plans with more space.")}{" "}
          <span class="table-secondary">{tr("As read at {v0}.", { v0: readAt(figures().at) })}</span>
        </p>
        <Show when={help()}>
          <ul class="hosting-advice__help">
            <li>{tr("Delete old backups and archives (.zip, .tar.gz) that stayed in the account after you downloaded them.")}</li>
            <li>{tr("Empty the trash of the file manager and of your mailboxes.")}</li>
            <li>{tr("Remove error logs and cache folders, plugins and themes you do not use, and large images you no longer show.")}</li>
            <li>{tr("The panel can take up to a day to count the space again.")}</li>
          </ul>
        </Show>
        <div class="button-row">
          <Show when={props.onCompare}><Button data-kh-notrack size="sm" kind="tertiary" onClick={() => { countOffer("upgrade_offer_open", "disk"); props.onCompare!(); }}>{tr("Compare plans")}</Button></Show>
          <Button data-kh-track="hosting_advice.free_space" size="sm" kind="ghost" aria-expanded={help()} onClick={() => setHelp(!help())}>{tr("How to free space")}</Button>
          <Button data-kh-track="hosting_advice.not_now" size="sm" kind="ghost" onClick={() => { hideAdvice(props.serviceId, figures().percent); setClosed(true); }}>{tr("Not now")}</Button>
        </div>
      </section>
    )}</Show>
  );
}

const NEEDS = ["sites", "databases", "mailboxes", "app"] as const;
const LABELS: Record<(typeof NEEDS)[number], () => string> = {
  sites: () => tr("Another site"),
  databases: () => tr("Another database"),
  mailboxes: () => tr("Another mailbox"),
  app: () => tr("An application that needs more"),
};

/** The customer says what is missing: the answer is what is left, or the plans that have more. */
export function HostingNeeds(props: { reading: Reading | null; panel: string; canCompare: boolean; onCompare: (need: Need) => void }) {
  const [need, setNeed] = createSignal<(typeof NEEDS)[number] | null>(null);
  const shown = createMemo(() => NEEDS.filter((name) => name === "app" ? props.canCompare && Boolean(knownQuota(props.reading, "disk")) : Boolean(roomFor(props.reading, name))));
  const room = () => { const name = need(); return name && name !== "app" ? roomFor(props.reading, name) : null; };
  const offered = () => need() === "app" || room()?.state === "full";
  const choose = (name: (typeof NEEDS)[number]) => {
    if (need() === name) return setNeed(null);
    setNeed(name);
    if (offered() && props.canCompare) countOffer("upgrade_offer_seen", name);
  };
  return (
    <Show when={shown().length}>
      <section class="hosting-advice hosting-advice--needs" aria-label={tr("What do you want to add?")}>
        <p><strong>{tr("What do you want to add?")}</strong></p>
        <div class="button-row">
          <For each={shown()}>{(name) => <Button data-kh-track={`hosting_advice.${name}`} size="sm" kind="ghost" aria-pressed={need() === name} onClick={() => choose(name)}>{LABELS[name]()}</Button>}</For>
        </div>
        <div aria-live="polite">
          <Show when={room()}>{(quota) => (
            <p>{tr("You use {v0} of {v1}.", { v0: quota().used, v1: quota().limit })} {quota().state === "room"
              ? tr("There is room left: add it in {v0}.", { v0: props.panel })
              : tr("Your plan is at its limit.")}</p>
          )}</Show>
          <Show when={need() === "app"}><p>{tr("Check the storage, sites and databases your application asks for, then compare them with the plans.")}</p></Show>
          <Show when={need() && offered() && props.canCompare}>
            <Button data-kh-notrack size="sm" kind="tertiary" onClick={() => { countOffer("upgrade_offer_open", need()!); props.onCompare(need()!); }}>{tr("Compare plans")}</Button>
          </Show>
        </div>
      </section>
    </Show>
  );
}

export type PlanLimits = { name: string; monthly_price_micros: number; storage_gb?: number | null; storage_mb?: number | null; email_accounts?: number | null; databases?: number | null; site_limit?: number | null };

const UNLIMITED = 1_000_000;
type Storage = { storage_gb?: number | null; storage_mb?: number | null };
/** The storage of a plan or a service, which is recorded in MB or in GB. */
export const storageOf = (plan: Storage) => (plan.storage_mb ? hostingSize(plan.storage_mb) : plan.storage_gb ? `${plan.storage_gb} GB` : null);
/** The same as a sentence, such as "1 GB storage". */
export const storageLine = (plan: Storage) => {
  const mb = plan.storage_mb;
  if (mb) return mb >= 1024 ? tr("{v0} GB storage", { v0: mb / 1024 }) : tr("{v0} MB storage", { v0: mb });
  return plan.storage_gb ? tr("{v0} GB storage", { v0: plan.storage_gb }) : null;
};
const countOf = (value: number | null | undefined) => (value === null || value === undefined || !(value >= 0) ? null : value >= UNLIMITED ? tr("Unlimited") : String(value));

/** The limits of two plans next to each other. A limit that is not known on both sides is left out. */
export function PlanComparison(props: { current: PlanLimits; target: PlanLimits; price: (micros: number) => string }) {
  const rows = () => [
    [tr("Plan price"), props.price(props.current.monthly_price_micros), props.price(props.target.monthly_price_micros)],
    [tr("Storage"), storageOf(props.current), storageOf(props.target)],
    [tr("Sites"), countOf(props.current.site_limit), countOf(props.target.site_limit)],
    [tr("Databases"), countOf(props.current.databases), countOf(props.target.databases)],
    [tr("Email accounts"), countOf(props.current.email_accounts), countOf(props.target.email_accounts)],
  ].filter((row) => row[1] !== null && row[2] !== null);
  return (
    <div class="plan-comparison">
      <table>
        <thead><tr><td /><th scope="col"><small>{tr("Current plan")}</small>{props.current.name}</th><th scope="col">{props.target.name}</th></tr></thead>
        <tbody><For each={rows()}>{(row) => <tr><th scope="row">{row[0]}</th><td>{row[1]}</td><td><strong>{row[2]}</strong></td></tr>}</For></tbody>
      </table>
    </div>
  );
}
