import { createEffect, createMemo, createSignal, onCleanup, Show, For, type Accessor, type JSX } from "solid-js";
import { Button, IconButton, SkeletonPlaceholder, SkeletonText, Tag } from "@/carbon";
import { Add, Launch, Renew } from "@/carbon/icons";
import { MetaLine } from "@/components/meta-line";
import { dashAuth } from "@/lib/dash-auth-api";
import { currentDashCopy } from "@/lib/dash-i18n";
import { useNotifications } from "@/lib/notifications";
import { tr, uiLocale } from "@/lib/ui-i18n";

// The VPS list. The bars show the last saved measure: one request when the page opens, then one per
// click on a refresh button. Nothing else loads it (no timer, no reload when the tab comes back).

export type LxcService = {
  id: string;
  name: string;
  plan: string | null;
  status: string;
  category: string;
  renewsAt: string | null;
  instanceId?: string;
  // Why it is suspended: "inactivity" for a Free VPS nobody used.
  suspensionSource?: string | null;
};

type Usage = {
  serviceId: string;
  sampledAt: string | null;
  status: string | null;
  cpuPercent: number | null;
  vcpu: number | null;
  memoryUsedBytes: number | null;
  memoryLimitBytes: number | null;
  diskUsedBytes: number | null;
  diskLimitBytes: number | null;
  trafficUsedBytes: number | null;
  trafficLimitBytes: number | null;
  periodEnd: string | null;
};

const REFRESH_PAUSE_MS = 30_000;
const ENDED = ["cancelled", "canceled", "deleted", "expired", "terminated"];

/** Address of a server in the LXC portal; the server list when its id is not known. */
export function vpsPortalPath(item: { id: string; instanceId?: string }) {
  const instance = item.instanceId || (item.id.startsWith("lxc:") ? item.id.slice(4) : "");
  return instance ? `/dashboard/instances/${encodeURIComponent(instance)}` : "/dashboard/instances";
}

const isLxc = (item: LxcService) => item.id.toLowerCase().startsWith("lxc:") || item.category.toLowerCase().includes("lxc");
const hasEnded = (item: LxcService) => ENDED.includes(item.status.toLowerCase());
const serverName = (item: LxcService) => item.name.split(/\s+·\s+/).filter(Boolean).pop() || item.name;

export type TagState = { type: "green" | "red" | "warm-gray" | "gray"; label: string };

// Billing decides first (suspended, payment due, ended); otherwise the server's own state when known.
export function serverState(item: LxcService, live?: string | null): TagState {
  const billing = item.status.toLowerCase();
  if (billing === "expired") return { type: "red", label: tr("Expired") };
  if (hasEnded(item)) return { type: "red", label: tr("Cancelled") };
  // A Free VPS not used for 7 days is stopped; its owner can start it again.
  if (billing === "suspended" && item.suspensionSource === "inactivity") return { type: "gray", label: tr("Stopped") };
  if (billing === "suspended" || live === "suspended") return { type: "red", label: tr("Suspended") };
  if (billing === "past_due") return { type: "warm-gray", label: tr("Payment due") };
  if (live === "running") return { type: "green", label: tr("Running") };
  if (live === "stopped") return { type: "gray", label: tr("Stopped") };
  if (live === "frozen") return { type: "gray", label: tr("Paused") };
  if (live === "deploying" || ["pending", "provisioning"].includes(billing)) return { type: "warm-gray", label: tr("Deploying") };
  if (live === "failed") return { type: "red", label: tr("Failed") };
  return billing === "active" || billing === "running" ? { type: "green", label: tr("Active") } : { type: "gray", label: item.status };
}

// Memory and storage are counted in steps of 1024, traffic in steps of 1000, as they are sold.
export function bytes(value: number, step: 1000 | 1024) {
  const units = ["megabyte", "gigabyte", "terabyte"];
  let amount = value / step ** 2;
  let unit = 0;
  while (amount >= step && unit < units.length - 1) { amount /= step; unit += 1; }
  return new Intl.NumberFormat(uiLocale(), { style: "unit", unit: units[unit], maximumFractionDigits: amount >= 100 ? 0 : 1 }).format(amount);
}

function ago(value: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - new Date(value).getTime()) / 60_000));
  const format = new Intl.RelativeTimeFormat(uiLocale(), { numeric: "auto", style: "short" });
  if (minutes < 1) return format.format(0, "second");
  if (minutes < 60) return format.format(-minutes, "minute");
  if (minutes < 1440) return format.format(-Math.floor(minutes / 60), "hour");
  return format.format(-Math.floor(minutes / 1440), "day");
}

/** One thin bar: blue, orange from 75 %, red from 90 %. */
export function Meter(props: { label: string; percent: number | null; text: string | null; loading: boolean }) {
  const percent = () => Math.min(100, Math.max(0, props.percent ?? 0));
  const level = () => (percent() >= 90 ? "high" : percent() >= 75 ? "warn" : "ok");
  return (
    <div class="vps-meter">
      <div class="vps-meter__text">
        <span class="vps-meter__label">{props.label}</span>
        <Show when={!props.loading} fallback={<SkeletonText width="5rem" />}>
          <span class="vps-meter__value" classList={{ "vps-meter__value--none": props.text === null }}>{props.text ?? tr("Not available")}</span>
        </Show>
      </div>
      <Show when={!props.loading && props.text !== null && props.percent !== null} fallback={<span class="vps-meter__track" classList={{ "vps-meter__track--none": !props.loading && props.text !== null }} />}>
        <span class="vps-meter__track" role="meter" aria-label={props.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent())} aria-valuetext={props.text!}>
          <span class={`vps-meter__fill vps-meter__fill--${level()}`} style={{ "inline-size": `${percent() > 0 ? Math.max(percent(), 1) : 0}%` }} />
        </span>
      </Show>
    </div>
  );
}

export type VpsUsage = {
  of: (id: string) => Usage | undefined;
  loading: Accessor<boolean>;
  refreshing: (id: string) => boolean;
  /** Loading, or refreshed less than 30 seconds ago. */
  busy: (id: string) => boolean;
  updated: (id: string) => string;
  refresh: (id: string) => Promise<void>;
};

/** The saved measures: one request for all servers (or for `only`), then one per click on refresh. */
export function createVpsUsage(servers: Accessor<LxcService[]>, accountLoading: Accessor<boolean>, only?: string): VpsUsage {
  const { notify } = useNotifications();
  // Kept here, by service id: the boxes are drawn again each time the account reloads.
  const [usage, setUsage] = createSignal<Record<string, Usage>>({});
  const [loading, setLoading] = createSignal(true);
  const [refreshing, setRefreshing] = createSignal<Record<string, boolean>>({});
  const [paused, setPaused] = createSignal<Record<string, boolean>>({});
  const [now, setNow] = createSignal(Date.now());
  const pauses = new Set<number>();
  let closed = false;

  // Only the words "5 min ago" follow this clock; it sends nothing.
  const clock = window.setInterval(() => setNow(Date.now()), 30_000);
  onCleanup(() => {
    closed = true;
    window.clearInterval(clock);
    pauses.forEach((timer) => window.clearTimeout(timer));
  });

  const read = async (body: { serviceId?: string }) => {
    const result = await dashAuth<{ servers?: Usage[] }>("/account/lxc-usage", body);
    if (closed) return;
    const rows = Array.isArray(result?.servers) ? result.servers : [];
    setNow(Date.now());
    setUsage((current) => ({ ...current, ...Object.fromEntries(rows.map((row) => [row.serviceId, row])) }));
  };

  // Once, as soon as the account says there are some.
  let asked = false;
  createEffect(() => {
    if (asked || accountLoading() || !servers().some((item) => !hasEnded(item))) return;
    asked = true;
    read(only ? { serviceId: only } : {}).catch(() => undefined).finally(() => setLoading(false));
  });

  const refresh = async (id: string) => {
    if (refreshing()[id] || paused()[id]) return;
    setRefreshing((current) => ({ ...current, [id]: true }));
    setPaused((current) => ({ ...current, [id]: true }));
    const timer = window.setTimeout(() => {
      pauses.delete(timer);
      setPaused((current) => ({ ...current, [id]: false }));
    }, REFRESH_PAUSE_MS);
    pauses.add(timer);
    try {
      await read({ serviceId: id });
    } catch {
      if (!closed) notify({ kind: "error", title: tr("Unable to refresh this server"), subtitle: tr("Try again in a moment.") });
    } finally {
      setRefreshing((current) => ({ ...current, [id]: false }));
    }
  };

  return {
    of: (id) => usage()[id],
    loading,
    refreshing: (id) => Boolean(refreshing()[id]),
    busy: (id) => loading() || Boolean(refreshing()[id] || paused()[id]),
    updated: (id) => { const at = usage()[id]?.sampledAt; return at ? tr("Updated {v0}", { v0: ago(at, now()) }) : ""; },
    refresh,
  };
}

/** The refresh button of one server. */
export function VpsRefresh(props: { id: string; usage: VpsUsage }) {
  return (
    <IconButton data-kh-track="vps_refresh.refresh"
      kind="ghost" size="sm" align="top-end" label={tr("Refresh")}
      class={props.usage.refreshing(props.id) ? "vps-box__refresh vps-box__refresh--busy" : "vps-box__refresh"}
      disabled={props.usage.busy(props.id)}
      onClick={() => void props.usage.refresh(props.id)}
    >
      <Renew size={16} />
    </IconButton>
  );
}

/** The four bars of one server. */
export function VpsMeters(props: { id: string; usage: VpsUsage; class?: string }) {
  const usage = () => props.usage.of(props.id);
  const loading = () => props.usage.loading();
  const share = (used?: number | null, limit?: number | null) => (used != null && limit ? (used / limit) * 100 : null);
  const usedOf = (used: number | null | undefined, limit: number | null | undefined, step: 1000 | 1024) =>
    used != null && limit ? tr("{v0} of {v1}", { v0: bytes(used, step), v1: bytes(limit, step) }) : null;
  const cpu = () => {
    const value = usage();
    if (value?.cpuPercent == null) return null;
    const percent = new Intl.NumberFormat(uiLocale(), { style: "percent", maximumFractionDigits: value.cpuPercent < 10 ? 1 : 0 }).format(value.cpuPercent / 100);
    return value.vcpu ? tr("{v0} of {v1}", { v0: percent, v1: tr("{v0} vCPU", { v0: value.vcpu }) }) : percent;
  };
  return (
    <div class={props.class ?? "vps-box__meters"} classList={{ "vps-box__meters--busy": props.usage.refreshing(props.id) }}>
      <Meter label={tr("CPU")} loading={loading()} percent={usage()?.cpuPercent ?? null} text={cpu()} />
      <Meter label={tr("RAM")} loading={loading()} percent={share(usage()?.memoryUsedBytes, usage()?.memoryLimitBytes)} text={usedOf(usage()?.memoryUsedBytes, usage()?.memoryLimitBytes, 1024)} />
      <Meter label={tr("Storage")} loading={loading()} percent={share(usage()?.diskUsedBytes, usage()?.diskLimitBytes)} text={usedOf(usage()?.diskUsedBytes, usage()?.diskLimitBytes, 1024)} />
      <Meter label={tr("Monthly traffic")} loading={loading()} percent={share(usage()?.trafficUsedBytes, usage()?.trafficLimitBytes)} text={usedOf(usage()?.trafficUsedBytes, usage()?.trafficLimitBytes, 1000)} />
    </div>
  );
}

export function ServerBox(props: { item: LxcService; usage: VpsUsage; logo?: JSX.Element; onManage: () => Promise<void> | void }) {
  const [opening, setOpening] = createSignal(false);
  const titleId = () => `vps-${props.item.id.replace(/[^\w-]/g, "-")}`;
  const state = () => serverState(props.item, props.usage.of(props.item.id)?.status);
  const ended = () => hasEnded(props.item);
  const free = () => /\bfree\b/i.test(props.item.plan || "");
  const renews = () => {
    const date = props.item.renewsAt && !ended() && !free() ? new Date(props.item.renewsAt) : null;
    return date && !Number.isNaN(date.getTime()) ? `${tr("Renews")} ${new Intl.DateTimeFormat(uiLocale(), { dateStyle: "medium" }).format(date)}` : null;
  };
  const manage = async () => {
    if (opening()) return;
    setOpening(true);
    try { await props.onManage(); } finally { setOpening(false); }
  };

  return (
    <article class="vps-box" aria-labelledby={titleId()} aria-busy={props.usage.loading() || props.usage.refreshing(props.item.id)}>
      <header class="vps-box__head">
        {props.logo}
        <h3 id={titleId()} class="vps-box__name" title={serverName(props.item)}>{serverName(props.item)}</h3>
        <Tag class="kh-dot" size="sm" type={state().type}>{state().label}</Tag>
        <Show when={!ended()}><VpsRefresh id={props.item.id} usage={props.usage} /></Show>
      </header>
      <MetaLine class="vps-box__meta" items={[props.item.plan, renews()]} />
      <Show when={!ended()}>
        <VpsMeters id={props.item.id} usage={props.usage} />
        <footer class="vps-box__foot">
          <span class="vps-box__updated">{props.usage.updated(props.item.id)}</span>
          <Button data-kh-track="server_box.manage" kind="tertiary" size="sm" disabled={opening()} aria-label={`${tr("Manage")} ${serverName(props.item)}`} onClick={() => void manage()}>{opening() ? tr("Opening…") : tr("Manage")}</Button>
        </footer>
      </Show>
    </article>
  );
}

/** The Free VPS someone does not have yet: the same box as a server, with what the plan includes. */
export function FreeVpsBox(props: { available: boolean; children: JSX.Element }) {
  const specs = () => [
    { label: tr("CPU"), value: tr("{v0} vCPU", { v0: 1 }) },
    { label: tr("RAM"), value: bytes(256 * 1024 ** 2, 1024) },
    { label: tr("Storage"), value: bytes(3 * 1024 ** 3, 1024) },
    { label: tr("Monthly traffic"), value: bytes(3 * 1000 ** 3, 1000) },
  ];
  return (
    <article class="vps-box vps-box--free" aria-labelledby="free-vps-box">
      <header class="vps-box__head">
        <h3 id="free-vps-box" class="vps-box__name">Free VPS</h3>
        <Show when={props.available}><Tag class="kh-dot" size="sm" type="green">{tr("Available")}</Tag></Show>
      </header>
      <p class="vps-box__meta">{tr("Free indefinitely.")}</p>
      <dl class="vps-box__meters vps-box__specs">
        <For each={specs()}>
          {(item) => <div class="vps-meter__text"><dt class="vps-meter__label">{item.label}</dt><dd class="vps-meter__value">{item.value}</dd></div>}
        </For>
      </dl>
      <footer class="vps-box__foot">{props.children}</footer>
    </article>
  );
}

export function LxcServicesWorkspace(props: {
  items: LxcService[];
  loading: boolean;
  /** Heading of the list; the name of the product by default. */
  title?: string;
  onOpen: (path: string) => Promise<void> | void;
  onPricing: () => void;
}) {
  const __dashCopy = currentDashCopy;
  const pages = () => __dashCopy().copy.pages;
  const servers = createMemo(() => props.items.filter(isLxc));
  const usage = createVpsUsage(servers, () => props.loading);

  return (
    <Show
      when={!props.loading}
      fallback={<div class="vps-boxes" aria-busy="true"><For each={[1, 2, 3]}>{() => <SkeletonPlaceholder class="vps-box-skeleton" />}</For></div>}
    >
      <Show
        when={servers().length}
        fallback={
          <div class="vps-empty">
            <h2>{pages().lxcServicesEmpty}</h2>
            <Button data-kh-track="lxc_services.on_pricing" renderIcon={Add} onClick={() => props.onPricing()}>{pages().lxcServicesViewPlans}</Button>
          </div>
        }
      >
        <div class="vps-page">
          <div class="vps-page__head">
            <h2>{props.title ?? pages().lxcServicesInstances}</h2>
            <Button data-kh-track="lxc_services.on_open" kind="ghost" size="sm" renderIcon={Launch} onClick={() => void props.onOpen("/dashboard/instances")}>{pages().lxcServicesOpenPortal}</Button>
          </div>
          <div class="vps-boxes">
            <For each={servers()}>
              {(item) => <ServerBox item={item} usage={usage} onManage={() => props.onOpen(vpsPortalPath(item))} />}
            </For>
          </div>
        </div>
      </Show>
    </Show>
  );
}
