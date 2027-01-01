import { createEffect, createMemo, createSignal, For, Match, onCleanup, onMount, Show, Switch, untrack, type Accessor, type JSX } from "solid-js";
import { Button, Tag } from "@/carbon";
import { Application, Earth, Email, Launch, VirtualMachine } from "@/carbon/icons";
import { bytes, createVpsUsage, Meter, ServerBox, serverState, VpsMeters, vpsPortalPath, VpsRefresh, type LxcService, type TagState, type VpsUsage } from "@/components/lxc-services";
import { StorageAdvice } from "@/components/hosting-advice";
import { MetaLine } from "@/components/meta-line";
import { dashHosting, dashProduct } from "@/lib/dash-auth-api";
import { currentManagedHostingCopy } from "@/lib/managed-hosting-i18n";
import { askUpgrade, type Reading } from "@/lib/hosting-advice";
import { may } from "@/lib/member-account";
import { tr, uiLocale } from "@/lib/ui-i18n";

// "My services": every service with a few of its specs, in the box of the VPS list, then one page
// per service. The account summary draws the page at once; one more request (createServiceRows)
// completes all the boxes, and a value the server does not send is left out, never shown as zero.

export type ServiceItem = LxcService & {
  features: string[];
  autoRenew?: boolean;
  managementMode?: string;
  sourceSystem?: string;
};

type Amount = number | string | null | undefined;
/** A row of dashboard-hosting /summary. */
type ServiceRow = {
  id: string;
  source_system?: string | null;
  plan_name?: string | null;
  renewal_price?: Amount;
  renewal_currency?: string | null;
  billing_months?: Amount;
  activated_at?: string | null;
  auto_renew?: boolean | null;
  details?: {
    storage_mb?: Amount; storage_gb?: Amount; email_accounts?: Amount; databases?: Amount; bandwidth_gb?: Amount; control_panel?: string | null;
    vcpu?: Amount; ram_gb?: Amount; ipv4_address?: string | null; data_center?: string | null; operating_system?: string | null;
  } | null;
};
export type ServiceRows = { row: (id: string) => ServiceRow | undefined; loading: Accessor<boolean> };

type Kind = "vps" | "kvm" | "reseller" | "hosting" | "domain" | "email" | "other";
type Fact = { label: string; value: JSX.Element; loading?: boolean };

/** Where a service is managed: a view of the dashboard, or a page of the VPS portal. */
export type ServiceTarget = { view: "shared-hosting" | "reseller-hosting" | "domains" | "email-hosting" | "custom-services"; select: string } | { portal: string };

const ENDED = ["cancelled", "canceled", "deleted", "terminated"];
const UNLIMITED = 1_000_000;

export function serviceKind(item: Pick<ServiceItem, "id" | "category">): Kind {
  const category = item.category.toLowerCase();
  if (item.id.startsWith("lxc:") || category.includes("lxc")) return "vps";
  if (category.includes("kvm") || category.includes("vps")) return "kvm";
  if (category.includes("reseller")) return "reseller";
  if (category.includes("hosting") && !category.includes("mail")) return "hosting";
  if (category.includes("domain")) return "domain";
  return category.includes("mail") ? "email" : "other";
}

/** The part of a name that identifies the service: its domain, host name or server. */
export const serviceTitle = (item: Pick<ServiceItem, "name">) => item.name.split(/\s+·\s+/).filter(Boolean).pop() || item.name;

export const hasEnded = (item: Pick<ServiceItem, "id" | "category" | "status">) => {
  const status = item.status.toLowerCase();
  return ENDED.includes(status) || (status === "expired" && serviceKind(item) === "vps");
};
/** What a service is called where one is chosen. Its category tells two of the same name apart, such as a domain and its email. */
export function serviceNames(items: Pick<ServiceItem, "id" | "name" | "category">[]) {
  const titles = items.map(serviceTitle);
  return new Map(items.map((item, index) => [rowId(item), titles.filter((title) => title === titles[index]).length > 1 ? `${titles[index]} (${item.category})` : titles[index]]));
}
const isFree = (item: ServiceItem) => /\bfree\b/i.test(item.plan || "");
const rowId = (item: Pick<ServiceItem, "id">) => item.id.replace(/^service:/, "");

function serviceState(item: ServiceItem): TagState {
  if (serviceKind(item) === "vps") return serverState(item);
  const status = item.status.toLowerCase();
  if (["active", "running", "paid", "registered", "provisioned"].includes(status)) return { type: "green", label: tr("Active") };
  if (["pending", "provisioning", "processing"].includes(status)) return { type: "warm-gray", label: tr("pending") };
  if (status === "past_due") return { type: "warm-gray", label: tr("Payment due") };
  if (status === "suspended") return { type: "red", label: tr("Suspended") };
  if (status === "expired") return { type: "red", label: tr("Expired") };
  if (status === "terminated" || status === "deleted") return { type: "red", label: tr("Terminated") };
  if (status === "cancelled" || status === "canceled") return { type: "red", label: tr("Cancelled") };
  return { type: "gray", label: item.status };
}

function number(value: Amount) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function day(value?: string | null) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? new Intl.DateTimeFormat(uiLocale(), { dateStyle: "medium" }).format(date) : null;
}

const count = (value: Amount) => {
  const amount = number(value);
  return amount === null ? null : amount >= UNLIMITED ? tr("Unlimited") : new Intl.NumberFormat(uiLocale()).format(amount);
};
const gigabytes = (value: Amount, step: 1000 | 1024) => {
  const amount = number(value);
  return amount === null ? null : amount >= UNLIMITED ? tr("Unlimited") : bytes(amount * step ** 3, step);
};

/** A number the account summary already carries in a sentence, such as "50 MB storage". */
function said(item: ServiceItem, pattern: RegExp) {
  for (const feature of item.features) {
    const match = feature.match(pattern);
    if (match) return match;
  }
  return null;
}

function storage(item: ServiceItem, row?: ServiceRow) {
  const megabytes = number(row?.details?.storage_mb);
  if (megabytes !== null) return bytes(megabytes * 1024 ** 2, 1024);
  const known = gigabytes(row?.details?.storage_gb, 1024);
  if (known) return known;
  const match = said(item, /^([\d.]+) (MB|GB) storage$/);
  return match ? bytes(Number(match[1]) * 1024 ** (match[2] === "MB" ? 2 : 3), 1024) : null;
}

function panelName(item: ServiceItem, row?: ServiceRow) {
  const text = `${row?.details?.control_panel || ""} ${item.category} ${item.plan || ""}`.toLowerCase();
  return text.includes("cpanel") ? "cPanel" : text.includes("directadmin") ? "DirectAdmin" : null;
}

/** What the plan includes. While the details load, a value that may still come holds its place. */
function specs(item: ServiceItem, rows: ServiceRows, withPanel = true): Fact[] {
  const row = rows.row(rowId(item));
  const kind = serviceKind(item);
  const list: Array<{ label: string; value: string | null; late?: boolean }> = [];
  if (kind === "hosting" || kind === "reseller") {
    list.push(
      { label: tr("Storage"), value: storage(item, row) },
      { label: tr("Email accounts"), value: count(row?.details?.email_accounts ?? said(item, /^(\d+) email accounts$/)?.[1]) },
      { label: tr("Databases"), value: count(row?.details?.databases), late: kind === "hosting" },
      { label: tr("Panel"), value: withPanel ? panelName(item, row) : null },
    );
  } else if (kind === "kvm") {
    list.push(
      { label: tr("CPU"), value: (number(row?.details?.vcpu) && tr("{v0} vCPU", { v0: number(row?.details?.vcpu)! })) || said(item, /^\d+ vCPU$/)?.[0] || null },
      { label: tr("RAM"), value: gigabytes(row?.details?.ram_gb ?? said(item, /^([\d.]+) GB RAM$/)?.[1], 1024) },
      { label: tr("Storage"), value: storage(item, row) },
      { label: tr("Monthly traffic"), value: gigabytes(row?.details?.bandwidth_gb, 1000), late: true },
    );
  }
  return list.filter((entry) => entry.value || (entry.late && rows.loading())).map((entry) => ({ label: entry.label, value: entry.value, loading: !entry.value }));
}

/** Dates and renewal. Prices follow the permission of the billing pages. */
function billing(item: ServiceItem, rows: ServiceRows): Fact[] {
  const row = rows.row(rowId(item));
  const domain = serviceKind(item) === "domain";
  const waiting = () => !row && rows.loading();
  const created: Fact = { label: domain ? tr("Registration date") : tr("Created"), value: day(row?.activated_at), loading: waiting() };
  if (hasEnded(item)) return [created].filter((fact) => fact.value || fact.loading);
  if (isFree(item)) return [{ label: tr("Renewal"), value: tr("Free indefinitely") }, created].filter((fact) => fact.value || fact.loading);
  const auto = row?.auto_renew ?? item.autoRenew;
  const price = number(row?.renewal_price);
  const months = number(row?.billing_months);
  const facts: Fact[] = [
    { label: domain ? tr("Expiration date") : tr("Renews on"), value: day(item.renewsAt) },
    { label: tr("Auto-renew"), value: typeof auto === "boolean" ? (auto ? tr("On") : tr("Off")) : null },
  ];
  if (may("billing.view")) facts.push({
    label: tr("Renewal price"),
    value: price === null ? null : [new Intl.NumberFormat("en-US", { style: "currency", currency: row?.renewal_currency || "USD" }).format(price), months === null ? "" : months === 1 ? tr("/ month") : `/ ${tr("{v0} months", { v0: months })}`].filter(Boolean).join(" "),
    loading: waiting(),
  });
  facts.push(created);
  return facts.filter((fact) => fact.value || fact.loading);
}

/** The specs and dates of every service, asked once more each time the page opens. */
export function createServiceRows(wanted: Accessor<boolean>): ServiceRows {
  const [rows, setRows] = createSignal<Record<string, ServiceRow>>({});
  const [loading, setLoading] = createSignal(true);
  let closed = false;
  onCleanup(() => { closed = true; });
  const open = createMemo(wanted);
  createEffect(() => {
    if (!open()) return;
    dashHosting<{ services?: ServiceRow[] }>("/summary")
      .then((result) => { if (!closed && Array.isArray(result?.services)) setRows(Object.fromEntries(result.services.map((row) => [row.id, row]))); })
      // The boxes keep what the account summary says.
      .catch(() => undefined)
      .finally(() => { if (!closed) setLoading(false); });
  });
  return { row: (id) => rows()[id], loading };
}

function ServiceLogo(props: { item: ServiceItem; size: number }) {
  const kind = () => serviceKind(props.item);
  const logo = () => kind() === "hosting" || kind() === "reseller" ? ({ cPanel: "cpanel", DirectAdmin: "directadmin" } as Record<string, string>)[panelName(props.item) || ""] : undefined;
  const Icon = () => {
    const Picture = { vps: VirtualMachine, kvm: VirtualMachine, domain: Earth, email: Email, hosting: Application, reseller: Application, other: Application }[kind()];
    return <Picture size={props.size} aria-hidden="true" />;
  };
  return (
    <span class="svc-logo" aria-hidden="true">
      <Show when={logo()} fallback={<Icon />}><img src={`/service-logos/${logo()}.svg`} alt="" width={props.size} height={props.size} /></Show>
    </span>
  );
}

function Facts(props: { items: Fact[]; class?: string }) {
  return (
    <dl class={`svc-facts ${props.class || ""}`}>
      <For each={props.items}>{(fact) => (
        <div class="vps-meter__text">
          <dt class="vps-meter__label">{fact.label}</dt>
          <dd class="vps-meter__value">{fact.loading ? <span class="svc-facts__wait" /> : fact.value}</dd>
        </div>
      )}</For>
    </dl>
  );
}

const planLine = (item: ServiceItem) => item.plan && item.plan !== serviceTitle(item) ? item.plan : item.category;

/** On its own page, a hosting plan is followed by its panel when its name does not say it. */
function planDetails(item: ServiceItem) {
  const plan = planLine(item);
  const panel = ["hosting", "reseller"].includes(serviceKind(item)) ? panelName(item) : null;
  return [plan, panel && !plan.toLowerCase().includes(panel.toLowerCase()) ? item.category : null];
}

function ServiceBox(props: { item: ServiceItem; rows: ServiceRows; onManage: () => void }) {
  const titleId = () => `svc-${props.item.id.replace(/[^\w-]/g, "-")}`;
  const state = () => serviceState(props.item);
  // A service without specs (domain, email) shows its dates; the others say them on the plan line.
  const own = () => specs(props.item, props.rows);
  const renews = () => own().length && !isFree(props.item) && day(props.item.renewsAt) ? `${tr("Renews")} ${day(props.item.renewsAt)}` : null;
  return (
    <article class="vps-box" aria-labelledby={titleId()}>
      <header class="vps-box__head">
        <ServiceLogo item={props.item} size={20} />
        <h3 id={titleId()} class="vps-box__name" title={serviceTitle(props.item)}>{serviceTitle(props.item)}</h3>
        <Tag class="kh-dot" size="sm" type={state().type}>{state().label}</Tag>
      </header>
      <MetaLine class="vps-box__meta" items={[planLine(props.item), renews()]} />
      <Facts class="vps-box__meters" items={own().length ? own() : billing(props.item, props.rows).slice(0, 4)} />
      <footer class="vps-box__foot vps-box__foot--end">
        <Button data-kh-track="service_box.manage" kind="tertiary" size="sm" aria-label={`${tr("Manage")} ${serviceTitle(props.item)}`} onClick={() => props.onManage()}>{tr("Manage")}</Button>
      </footer>
    </article>
  );
}

/** The list. Services that ended stay below, on one line each. */
export function MyServices(props: { title: string; items: ServiceItem[]; rows: ServiceRows; onManage: (item: ServiceItem) => void }) {
  const current = createMemo(() => props.items.filter((item) => !hasEnded(item)));
  const ended = createMemo(() => props.items.filter(hasEnded));
  const usage = createVpsUsage(() => current().filter((item) => serviceKind(item) === "vps"), () => false);
  return (
    <div class="vps-page">
      <Show when={current().length}>
        <div class="vps-page__head"><h2>{props.title}</h2></div>
        <div class="vps-boxes">
          <For each={current()}>{(item) => (
            <Show when={serviceKind(item) === "vps"} fallback={<ServiceBox item={item} rows={props.rows} onManage={() => props.onManage(item)} />}>
              <ServerBox item={item} logo={<ServiceLogo item={item} size={20} />} usage={usage} onManage={() => props.onManage(item)} />
            </Show>
          )}</For>
        </div>
      </Show>
      <Show when={ended().length}>
        <section class="svc-ended" aria-labelledby="svc-ended">
          <h2 id="svc-ended">{tr("Ended services")}</h2>
          <ul>
            <For each={ended()}>{(item) => (
              <li>
                <ServiceLogo item={item} size={20} />
                <span class="svc-ended__name"><strong title={serviceTitle(item)}>{serviceTitle(item)}</strong><span>{planLine(item)}</span></span>
                <Tag class="kh-dot" size="sm" type={serviceState(item).type}>{serviceState(item).label}</Tag>
                <Button data-kh-track="my_services.view_details" kind="ghost" size="sm" aria-label={`${tr("View details")} ${serviceTitle(item)}`} onClick={() => props.onManage(item)}>{tr("View details")}</Button>
              </li>
            )}</For>
          </ul>
        </section>
      </Show>
    </div>
  );
}

type HostingUsage = Reading & { account?: { diskUsedMb?: Amount; diskLimitMb?: Amount; bandwidthUsedMb?: Amount; bandwidthLimitMb?: Amount; emailsUsed?: Amount; emailsLimit?: Amount; databasesUsed?: Amount; databasesLimit?: Amount } };

/** Live figures of one hosting account, asked once. The plan's own limits stand in when they fail. */
function HostingMeters(props: { item: ServiceItem; rows: ServiceRows; onCompare?: () => void }) {
  const [usage, setUsage] = createSignal<HostingUsage["account"]>();
  const [reading, setReading] = createSignal<Reading | null>(null);
  const [loading, setLoading] = createSignal(true);
  let closed = false;
  onCleanup(() => { closed = true; });
  onMount(() => {
    dashProduct<HostingUsage>("hosting", "api", "/service/stats", { serviceId: rowId(props.item) })
      .then((result) => { if (!closed) { setUsage(result?.account); setReading(result); } })
      .catch(() => undefined)
      .finally(() => { if (!closed) setLoading(false); });
  });
  const figure = (used: Amount, limit: Amount, show: (value: number) => string) => {
    if (used === null || used === undefined || used === "" || !Number.isFinite(Number(used))) return null;
    const most = String(limit).toLowerCase() === "unlimited" ? null : number(limit);
    return { text: most === null ? show(Number(used)) : tr("{v0} of {v1}", { v0: show(Number(used)), v1: show(most) }), percent: most === null ? null : (Number(used) / most) * 100 };
  };
  const size = (value: number) => bytes(value * 1024 ** 2, 1024);
  const plain = (value: number) => new Intl.NumberFormat(uiLocale()).format(value);
  const meters = () => [
    { label: tr("Storage"), value: figure(usage()?.diskUsedMb, usage()?.diskLimitMb, size) },
    { label: tr("Email accounts"), value: figure(usage()?.emailsUsed, usage()?.emailsLimit, plain) },
    { label: tr("Databases"), value: figure(usage()?.databasesUsed, usage()?.databasesLimit, plain) },
    { label: tr("Monthly traffic"), value: figure(usage()?.bandwidthUsedMb, usage()?.bandwidthLimitMb, size) },
  ].filter((meter) => loading() || meter.value);
  return (
    <Show when={loading() || meters().length} fallback={<Facts items={specs(props.item, props.rows, false)} />}>
      <div class="svc-facts">
        <For each={meters()}>{(meter) => <Meter label={meter.label} loading={loading()} percent={meter.value?.percent ?? null} text={meter.value?.text ?? null} />}</For>
      </div>
      <StorageAdvice serviceId={rowId(props.item)} reading={reading()} onCompare={props.onCompare} />
    </Show>
  );
}

function VpsPanel(props: { item: ServiceItem; usage: VpsUsage }) {
  return (
    <>
      <div class="svc-panel__head">
        <h3 id="svc-usage">{tr("Usage")}</h3>
        <span class="vps-box__updated">{props.usage.updated(props.item.id)}</span>
        <VpsRefresh id={props.item.id} usage={props.usage} />
      </div>
      <VpsMeters class="svc-facts" usage={props.usage} id={props.item.id} />
    </>
  );
}

/** One service: what it is, how much it uses, when it renews. Each fact is said once. */
export function ServicePage(props: { item: ServiceItem; rows: ServiceRows; canOpen: (target: ServiceTarget) => boolean; onOpen: (target: ServiceTarget) => Promise<void> | void }) {
  const [opening, setOpening] = createSignal(false);
  const kind = () => serviceKind(props.item);
  const usage = createVpsUsage(() => kind() === "vps" ? [props.item] : [], () => false, untrack(() => props.item.id));
  const state = () => kind() === "vps" ? serverState(props.item, usage.of(props.item.id)?.status) : serviceState(props.item);
  const ended = () => hasEnded(props.item);
  const row = () => props.rows.row(rowId(props.item));
  const more = (): Fact[] => [
    { label: tr("IP address"), value: row()?.details?.ipv4_address?.replace(/\/\d+$/, "") || null },
    { label: tr("Location"), value: row()?.details?.data_center || null },
    { label: tr("Operating system"), value: row()?.details?.operating_system || null },
  ].filter((fact) => fact.value);
  const action = (): { label: string; target: ServiceTarget } | null => {
    if (ended()) return null;
    const copy = currentManagedHostingCopy();
    const byProvider = props.item.managementMode === "provider_managed";
    switch (kind()) {
      case "vps": return { label: tr("Open portal"), target: { portal: vpsPortalPath(props.item) } };
      case "hosting": return { label: tr("Manage hosting"), target: { view: "shared-hosting", select: rowId(props.item) } };
      case "reseller": return { label: tr("Manage hosting"), target: { view: "reseller-hosting", select: rowId(props.item) } };
      case "email": return { label: tr("Manage"), target: { view: "email-hosting", select: serviceTitle(props.item) } };
      case "domain": return (props.item.sourceSystem || row()?.source_system) === "domain-store"
        ? { label: copy.manageDomain, target: { view: "domains", select: serviceTitle(props.item) } }
        : byProvider ? { label: copy.manageDomain, target: { view: "custom-services", select: "" } } : null;
      case "kvm": return byProvider ? { label: copy.manageVps, target: { view: "custom-services", select: "" } } : null;
      default: return null;
    }
  };
  const open = async (target: ServiceTarget) => {
    if (opening()) return;
    setOpening(true);
    try { await props.onOpen(target); } finally { setOpening(false); }
  };
  const compare = () => {
    askUpgrade(rowId(props.item), "disk");
    void open({ view: "shared-hosting", select: rowId(props.item) });
  };
  const facts = () => billing(props.item, props.rows);
  const note = () => ended() && kind() === "hosting" ? tr("This service is cancelled. Its control panel is no longer available.") : null;
  return (
    <div class="svc-page">
      <header class="svc-head">
        <ServiceLogo item={props.item} size={32} />
        <div class="svc-head__text">
          <div class="svc-head__line">
            <h2 class="svc-head__name">{serviceTitle(props.item)}</h2>
            <Tag class="kh-dot" type={state().type}>{state().label}</Tag>
          </div>
          <MetaLine items={planDetails(props.item)} />
        </div>
        <Show when={action() && props.canOpen(action()!.target)}>
          <Button data-kh-track="service_page.opening" size="md" renderIcon={"portal" in action()!.target ? Launch : undefined} disabled={opening()} onClick={() => void open(action()!.target)}>{opening() ? tr("Opening…") : action()!.label}</Button>
        </Show>
      </header>
      <Show when={!ended() && ["vps", "hosting", "kvm", "reseller"].includes(kind())}>
        <section class="svc-panel" aria-labelledby="svc-usage">
          <Switch fallback={<><h3 id="svc-usage">{tr("Plan")}</h3><Facts items={[...specs(props.item, props.rows, false), ...more()]} /></>}>
            <Match when={kind() === "vps"}><VpsPanel item={props.item} usage={usage} /></Match>
            <Match when={kind() === "hosting" && props.item.status.toLowerCase() === "active"}><h3 id="svc-usage">{tr("Usage")}</h3><HostingMeters item={props.item} rows={props.rows} onCompare={props.canOpen({ view: "shared-hosting", select: rowId(props.item) }) ? compare : undefined} /></Match>
          </Switch>
        </section>
      </Show>
      <Show when={facts().length || note()}>
        <section class="svc-panel" aria-label={tr("Billing")}>
          <Show when={!ended() && kind() !== "domain" && kind() !== "email"}><h3>{tr("Billing")}</h3></Show>
          <Show when={note()}><p>{note()}</p></Show>
          <Show when={facts().length}><Facts items={facts()} /></Show>
        </section>
      </Show>
    </div>
  );
}
