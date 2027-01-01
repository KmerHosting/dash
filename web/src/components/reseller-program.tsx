import { createSignal, createEffect, on, onMount, onCleanup, type JSX } from "solid-js";
import "./reseller-program.scss";

import {
  Button,
  InlineNotification,
  Layer,
  Modal,
  NumberInput,
  PasswordInput,
  ProgressBar,
  RadioTile,
  Select,
  SelectItem,
  SkeletonText,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Tag,
  TextInput,
  Tile,
  TileGroup,
  Toggle,
} from "@/carbon";
import type { KmerLocale } from "@/lib/locales";
import { OrderConsent } from "@/components/order-consent";
import { tr } from "@/lib/ui-i18n";
import { partnerProgramAccount, PartnerRequestError } from "@/lib/dash-auth-api";
import { createPaidActions, payLabel, type PaidAction } from "@/lib/paid-action";
import { resellerCopy, resellerPoolDomainsCopy, resellerPoolsCopy, type ResellerCopy, type ResellerPoolDomainsCopy, type ResellerPoolsCopy } from "@/lib/dash-i18n";

// Reseller partner program (?view=reseller), edge function `partner-program`, account_* actions.

export type ResellerTier = { code: string; name: string; percent: number; minMrrUsd: number };
export type PartnerStatus = {
  partner: null | {
    status: "approved" | "active" | "suspended" | "ended";
    activatedAt: string | null;
    tier: { code: string; name: string; percent: number } | null;
    mrrUsd: number;
    nextTier: ResellerTier | null;
    missingUsdToNextTier: number;
  };
  availableBalanceUsd: number;
  minActivationBalanceUsd: number;
  tiers: ResellerTier[];
  pendingAgreement: boolean;
};

type Product = "da" | "vps";
type DaPlan = { code: string; name: string; accountLimit: number | null; storageGb: number; bandwidthGb: number | null; monthlyUsd: number; features: string[] };
type VpsPlan = { code: string; name: string; vcpu: number; ramMb: number; diskGb: number; maxVps: number; trafficTb: number; monthlyUsd: number };
type Catalog = { da: DaPlan[]; vps: VpsPlan[]; billingMonths: number[]; termDiscounts: Record<string, number>; partnerPercent: number };
type Quote = { listUsd: number; termDiscountPercent: number; partnerPercent: number; netUsd: number };
type ResellerOrder = {
  id: string; product: Product; planCode: string; planName: string; billingMonths: number; listUsd: number; discountPercent: number; netUsd: number;
  status: "pending" | "active" | "suspended" | "ended" | "cancelled"; subdomain: string | null; createdAt: string; activatedAt: string | null; cancelledAt: string | null;
  renewsAt: string | null; autoRenew: boolean; graceEndsAt: string | null; suspendedAt: string | null; suspensionSource: "billing" | "partner" | "admin" | null; endedAt: string | null;
};
type OrdersResult = { orders: ResellerOrder[]; services: { daActive: number; vpsActive: number } };

/** True when the Reseller menu entry should be shown. */
export function resellerMenuVisible(status: PartnerStatus | null) {
  return status?.partner?.status === "approved" || status?.partner?.status === "active";
}

export async function loadPartnerStatus() {
  return partnerProgramAccount<PartnerStatus>({ action: "account_partner_status" });
}

const usd = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
const fill = (text: string, values: Record<string, string | number>) => Object.entries(values).reduce((out, [key, value]) => out.replaceAll(`{{${key}}}`, String(value)), text);
const errorText = (failure: unknown, fallback: string) => failure instanceof PartnerRequestError ? failure.message : fallback;
const monthsLabel = (copy: ResellerCopy, months: number) => months === 1 ? copy.oneMonth : fill(copy.months, { count: months });

export function ResellerProgram(props: {
  locale: KmerLocale;
  status: PartnerStatus | null | undefined;
  onStatus: (status: PartnerStatus | null) => void;
  onAddFunds: () => void;
}) {
  const copy = () => resellerCopy(props.locale);
  const [error, setError] = createSignal("");

  onMount(() => {
    let active = true;
    loadPartnerStatus()
      .then((result) => { if (active) props.onStatus(result); })
      .catch((failure) => { if (active) setError(errorText(failure, copy().loadError)); });
    onCleanup(() => { active = false; });
    // Refresh once when the page opens; later changes come from the actions below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  
  
  const partner = () => props.status?.partner;
  
  
  
  
  return <>{(error() && !props.status) ? (<InlineNotification kind="error" lowContrast hideCloseButton title={copy().loadError} subtitle={error()} />) : (props.status === undefined) ? (<Layer withBackground class="dash-section reseller-program"><SkeletonText heading width="30%" /><SkeletonText paragraph lineCount={3} /></Layer>) : (!props.status || !partner()) ? (<p class="reseller-program__line">{copy().notPartner}</p>) : (partner()!.status === "suspended") ? (<p class="reseller-program__line">{copy().suspended}</p>) : (partner()!.status === "ended") ? (<p class="reseller-program__line">{copy().ended}</p>) : (partner()!.status === "approved") ? (<ActivationPanel copy={copy()} status={props.status} onStatus={props.onStatus} onAddFunds={props.onAddFunds} />) : (<ResellerPortal copy={copy()} locale={props.locale} status={props.status} onStatus={props.onStatus} onAddFunds={props.onAddFunds} />)}</>;
}

function TierTable(props: { copy: ResellerCopy; tiers: ResellerTier[]; current?: string }) {
  return <TableContainer title={props.copy.tier}>
    <Table size="md">
      <TableHead><TableRow><TableHeader>{props.copy.tier}</TableHeader><TableHeader>{props.copy.mrrThreshold}</TableHeader><TableHeader>{props.copy.discount}</TableHeader></TableRow></TableHead>
      <TableBody>
        {props.tiers.map((tier) => <TableRow class={tier.code === props.current ? "reseller-program__tier--current" : undefined}>
          <TableCell>{tier.name}</TableCell>
          <TableCell>{tier.minMrrUsd > 0 ? fill(props.copy.fromAmount, { amount: usd(tier.minMrrUsd) }) : props.copy.fromActivation}</TableCell>
          <TableCell>{`${tier.percent}%`}</TableCell>
        </TableRow>)}
      </TableBody>
    </Table>
  </TableContainer>;
}

function ActivationPanel(props: { copy: ResellerCopy; status: PartnerStatus; onStatus: (status: PartnerStatus) => void; onAddFunds: () => void }) {
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const missing = () => Math.max(0, Math.round((props.status.minActivationBalanceUsd - props.status.availableBalanceUsd) * 100) / 100);
  const activate = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await partnerProgramAccount<PartnerStatus>({ action: "account_partner_activate" });
      if (result) props.onStatus(result);
    } catch (failure) {
      setError(errorText(failure, props.copy.loadError));
    } finally {
      setBusy(false);
    }
  };
  return <div class="reseller-program">
    <Layer withBackground class="dash-section reseller-program__intro">
      <h3>{props.copy.activateTitle}</h3>
      <ul class="reseller-program__facts">
        <li>{props.copy.products}</li>
        <li>{props.copy.tierRule}</li>
        <li>{props.copy.domains}</li>
        <li>{fill(props.copy.balanceRule, { amount: usd(props.status.minActivationBalanceUsd) })}</li>
      </ul>
      <TierTable copy={props.copy} tiers={props.status.tiers} />
      <div class="reseller-program__kpis">
        <Tile class="affiliate-kpi"><span>{props.copy.availableBalance}</span><strong>{usd(props.status.availableBalanceUsd)}</strong></Tile>
      </div>
      {error() && <InlineNotification kind="error" lowContrast title={props.copy.activateTitle} subtitle={error()} onCloseButtonClick={() => setError("")} />}
      <div class="reseller-program__actions">
        <Button data-kh-track="activation_panel.activate" disabled={busy() || missing() > 0} onClick={() => void activate()}>{props.copy.activate}</Button>
        {missing() > 0 && <>
          <span class="reseller-program__note">{fill(props.copy.missing, { amount: usd(missing()) })}</span>
          <Button data-kh-track="activation_panel.add_funds" kind="ghost" onClick={props.onAddFunds}>{props.copy.addFunds}</Button>
        </>}
      </div>
    </Layer>
  </div>;
}

function ResellerPortal(props: { copy: ResellerCopy; locale: KmerLocale; status: PartnerStatus; onStatus: (status: PartnerStatus) => void; onAddFunds: () => void }) {
  const partner = () => props.status.partner!;
  const [catalog, setCatalog] = createSignal<Catalog | null>(null);
  const [orders, setOrders] = createSignal<OrdersResult | null>(null);
  const [error, setError] = createSignal("");
  const [message, setMessage] = createSignal("");

  const refresh = async () => {
    const [nextOrders, nextStatus] = await Promise.all([
      partnerProgramAccount<OrdersResult>({ action: "account_reseller_orders" }),
      partnerProgramAccount<PartnerStatus>({ action: "account_partner_status" }),
    ]);
    if (nextOrders) setOrders(nextOrders);
    if (nextStatus) props.onStatus(nextStatus);
  };

  const [paying, setPaying] = createSignal("");
  const paid = createPaidActions({
    setBusy: setPaying,
    setNotice: (notice) => {
      setMessage(notice?.kind === "success" ? notice.title : "");
      setError(notice && notice.kind !== "success" ? notice.subtitle || notice.title : "");
    },
    reload: refresh,
  });
  // partnerProgramAccount answers null when the session has ended.
  const send = async (request: Record<string, unknown>) => {
    if (!await partnerProgramAccount(request)) throw new Error(props.copy.loadError);
  };
  const orderAction = (product: Product, planCode: string, months: number, netUsd: number): PaidAction => ({
    kind: "reseller-order",
    target: `${product}:${planCode}:${months}`,
    params: { product, planCode, months },
    // An order placed in the meantime: this one may be the same.
    state: () => orders()?.orders[0]?.id ?? "",
    amountMicros: Math.round(netUsd * 1_000_000),
    price: () => resellerPrice(product, planCode, months),
    returnPath: "/?view=reseller",
    // A fresh key per confirmed order; the backend returns the same order if this request is replayed.
    send: (idempotencyKey) => send({ action: "account_reseller_order", product, planCode, billingMonths: months, idempotencyKey }),
    busy: "order",
    success: { title: props.copy.orderPlaced },
    failure: props.copy.loadError,
  });
  const renewAction = (order: ResellerOrder, netUsd: number): PaidAction => ({
    kind: "reseller-order-renew",
    target: order.id,
    state: () => order.renewsAt ?? "",
    amountMicros: Math.round(netUsd * 1_000_000),
    price: () => resellerPrice(order.product, order.planCode, order.billingMonths),
    returnPath: "/?view=reseller",
    // A fresh key per confirmed renewal; the backend charges a replayed request only once.
    send: (idempotencyKey) => send({ action: "account_reseller_order_renew", orderId: order.id, idempotencyKey }),
    busy: order.id,
    success: { title: props.copy.renewed },
    failure: props.copy.loadError,
  });

  createEffect(on([() => props.copy.loadError], () => {
    let active = true;
    Promise.all([
      partnerProgramAccount<Catalog>({ action: "account_reseller_catalog" }),
      partnerProgramAccount<OrdersResult>({ action: "account_reseller_orders" }),
    ])
      .then(([nextCatalog, nextOrders]) => {
        if (!active) return;
        setCatalog(nextCatalog);
        setOrders(nextOrders);
        if (nextOrders) void paid.resume({
          "reseller-order": (_target, { product, planCode, months }) => orderAction(product as Product, String(planCode), Number(months), 0),
          "reseller-order-renew": (id) => {
            const order = nextOrders.orders.find((item) => item.id === id && (item.status === "active" || item.status === "suspended"));
            return order && renewAction(order, 0);
          },
        });
      })
      .catch((failure) => { if (active) setError(errorText(failure, props.copy.loadError)); });
    onCleanup(() => { active = false; });
  }));

  const pending = () => orders()?.orders.filter((order) => order.status === "pending").length ?? 0;
  const next = () => partner().nextTier;
  const kpis = () => [
    { label: props.copy.currentTier, value: partner().tier ? `${partner().tier!.name} ${partner().tier!.percent}%` : "" },
    { label: props.copy.currentMrr, value: usd(partner().mrrUsd), note: next() ? fill(props.copy.toNextTier, { amount: usd(partner().missingUsdToNextTier), tier: next()!.name }) : props.copy.topTier },
    { label: props.copy.daActive, value: orders() ? String(orders()!.services.daActive) : "" },
    { label: props.copy.vpsActive, value: orders() ? String(orders()!.services.vpsActive) : "" },
    { label: props.copy.pendingOrders, value: orders() ? String(pending()) : "" },
  ];

  const run = async (request: Record<string, unknown>, success: string) => {
    setError("");
    setMessage("");
    try {
      await partnerProgramAccount(request);
      setMessage(success);
      await refresh();
    } catch (failure) {
      setError(errorText(failure, props.copy.loadError));
    }
  };

  const cancel = async (orderId: string) => {
    setError("");
    setMessage("");
    try {
      await partnerProgramAccount({ action: "account_reseller_order_cancel", orderId });
      setMessage(props.copy.cancelled);
      await refresh();
    } catch (failure) {
      setError(errorText(failure, props.copy.loadError));
    }
  };

  return <div class="reseller-program">
    <div class="affiliate-kpis">
      {kpis().map((kpi) => <Tile class="affiliate-kpi">
        <span>{kpi.label}</span>
        {kpi.value ? <strong>{kpi.value}</strong> : <SkeletonText heading width="40%" />}
        {kpi.note && <small class="reseller-program__note">{kpi.note}</small>}
      </Tile>)}
    </div>
    {error() && <InlineNotification kind="error" lowContrast title={props.copy.title} subtitle={error()} onCloseButtonClick={() => setError("")} />}
    {message() && <InlineNotification kind="success" lowContrast title={message()} onCloseButtonClick={() => setMessage("")} />}
    {catalog()
      ? <OrderSection copy={props.copy} catalog={catalog()!} busy={paying() === "order"} onOrder={(product, planCode, months, netUsd) => paid.pay(orderAction(product, planCode, months, netUsd))} />
      : !error() && <Layer withBackground class="dash-section"><SkeletonText heading width="30%" /><SkeletonText paragraph lineCount={3} /></Layer>}
    <OrdersTable copy={props.copy} locale={props.locale} orders={orders()?.orders ?? null} onCancel={(id) => void cancel(id)}
      onAutoRenew={(id, autoRenew) => run({ action: "account_reseller_order_auto_renew", orderId: id, autoRenew }, props.copy.autoRenewUpdated)}
      onRenew={async (order, netUsd) => { await paid.pay(renewAction(order, netUsd)); }} />
    {(orders()?.orders.some((order) => order.product === "vps" && (order.status === "active" || order.status === "suspended")) ?? false) && <VpsPools locale={props.locale} />}
    <TierTable copy={props.copy} tiers={props.status.tiers} current={partner().tier?.code} />
    <p class="reseller-program__note">{`${props.copy.tierRule} ${props.copy.domains}`}</p>
  </div>;
}

/** What an order or a renewal costs now, in millionths of a dollar: both use the same partner price. */
async function resellerPrice(product: Product, planCode: string, billingMonths: number) {
  const quote = await partnerProgramAccount<Quote>({ action: "account_reseller_quote", product, planCode, billingMonths });
  return Math.round(Number(quote?.netUsd || 0) * 1_000_000);
}

function OrderSection(props: { copy: ResellerCopy; catalog: Catalog; busy: boolean; onOrder: (product: Product, planCode: string, months: number, netUsd: number) => Promise<boolean> }) {
  const [product, setProduct] = createSignal<Product>("da");
  const [planCode, setPlanCode] = createSignal("");
  const [months, setMonths] = createSignal(props.catalog.billingMonths[0] ?? 1);
  // The quote is kept with the selection it was made for; a stale one is never shown.
  const [quoted, setQuoted] = createSignal<{ key: string; quote: Quote } | null>(null);
  const quoteKey = () => `${product()}:${planCode()}:${months()}`;
  const quote = () => planCode() && quoted()?.key === quoteKey() ? quoted()!.quote : null;
  const [error, setError] = createSignal("");

  createEffect(on([product, planCode, months, () => props.copy.loadError], () => {
    if (!planCode()) return;
    let active = true;
    const key = `${product()}:${planCode()}:${months()}`;
    partnerProgramAccount<Quote>({ action: "account_reseller_quote", product: product(), planCode: planCode(), billingMonths: months() })
      .then((result) => { if (active && result) setQuoted({ key, quote: result }); })
      .catch((failure) => { if (active) setError(errorText(failure, props.copy.loadError)); });
    onCleanup(() => { active = false; });
  }));

  const [consent, setConsent] = createSignal(false);
  const order = async () => {
    if (!consent() || !quote()) return;
    if (!await props.onOrder(product(), planCode(), months(), quote()!.netUsd)) return;
    setPlanCode("");
    setConsent(false);
  };

  const partnerMonthly = (monthlyUsd: number) => monthlyUsd * (1 - props.catalog.partnerPercent / 100);
  const planTile = (code: string, name: string, monthlyUsd: number, specs: string[]) => <RadioTile data-kh-track="order.per_month" id={`reseller-plan-${code}`} value={code} class="reseller-plan">
    <span class="reseller-plan__name">{name}</span>
    <span class="reseller-plan__price">
      <s>{usd(monthlyUsd)}</s> <strong>{usd(partnerMonthly(monthlyUsd))}</strong> <span>{props.copy.perMonth}</span>
    </span>
    <ul class="reseller-plan__specs">{specs.map((spec) => <li>{spec}</li>)}</ul>
  </RadioTile>;

  const daTiles = () => props.catalog.da.map((plan) => planTile(plan.code, plan.name, plan.monthlyUsd, [
    plan.accountLimit == null ? props.copy.unlimitedAccounts : fill(props.copy.accounts, { count: plan.accountLimit }),
    fill(props.copy.storage, { count: plan.storageGb }),
    plan.bandwidthGb == null ? props.copy.unmetered : fill(props.copy.bandwidth, { count: plan.bandwidthGb }),
  ]));
  const vpsTiles = () => props.catalog.vps.map((plan) => planTile(plan.code, plan.name, plan.monthlyUsd, [
    fill(props.copy.vcpu, { count: plan.vcpu }),
    fill(props.copy.ram, { count: Math.round(plan.ramMb / 1024) }),
    fill(props.copy.storage, { count: plan.diskGb }),
    fill(props.copy.maxVps, { count: plan.maxVps }),
    fill(props.copy.traffic, { count: plan.trafficTb }),
  ]));
  const group = (name: string, tiles: JSX.Element[]) => <TileGroup name={name} legend={props.copy.selectPlan} valueSelected={planCode()} onChange={(value) => setPlanCode(String(value))} class="reseller-plans">
    {tiles}
  </TileGroup>;

  return <Layer withBackground class="dash-section reseller-program__order">
    <h3>{props.copy.orderTitle}</h3>
    <Tabs selectedIndex={product() === "da" ? 0 : 1} onChange={({ selectedIndex }) => { setProduct(selectedIndex === 0 ? "da" : "vps"); setPlanCode(""); }}>
      <TabList aria-label={props.copy.orderTitle}>
        <Tab data-kh-track="order.tab_da">{props.copy.tabDa}</Tab>
        <Tab data-kh-track="order.tab_vps">{props.copy.tabVps}</Tab>
      </TabList>
      <TabPanels>
        <TabPanel>{group("reseller-plan-da", daTiles())}</TabPanel>
        <TabPanel>{group("reseller-plan-vps", vpsTiles())}</TabPanel>
      </TabPanels>
    </Tabs>
    <div class="reseller-program__checkout">
      <Select data-kh-track="order.billing_period" id="reseller-billing-months" labelText={props.copy.billingPeriod} value={String(months())} onChange={(event) => setMonths(Number(event.target.value))}>
        {props.catalog.billingMonths.map((value) => <SelectItem value={String(value)} text={monthsLabel(props.copy, value)} />)}
      </Select>
      {quote() && <dl class="reseller-program__quote">
        <dt>{props.copy.listPrice}</dt><dd>{usd(quote()!.listUsd)}</dd>
        {quote()!.termDiscountPercent > 0 && <><dt>{props.copy.termDiscount}</dt><dd>{`${quote()!.termDiscountPercent}%`}</dd></>}
        <dt>{props.copy.partnerDiscount}</dt><dd>{`${quote()!.partnerPercent}%`}</dd>
        <dt>{props.copy.total}</dt><dd><strong>{usd(quote()!.netUsd)}</strong></dd>
      </dl>}
    </div>
    {error() && <InlineNotification kind="error" lowContrast title={props.copy.orderTitle} subtitle={error()} onCloseButtonClick={() => setError("")} />}
    <OrderConsent id="partner-order-consent" checked={consent()} onChange={setConsent} />
    <div class="reseller-program__actions">
      <Button data-kh-track="order.select_plan" disabled={props.busy || !consent() || !quote()} onClick={() => void order()}>{quote() ? payLabel(usd(quote()!.netUsd)) : props.copy.selectPlan}</Button>
    </div>
    <p class="reseller-program__note">{props.copy.holdNote}</p>
  </Layer>;
}

type OrdersTableProps = {
  copy: ResellerCopy; locale: KmerLocale; orders: ResellerOrder[] | null; onCancel: (id: string) => void;
  onAutoRenew: (id: string, autoRenew: boolean) => Promise<void>; onRenew: (order: ResellerOrder, netUsd: number) => Promise<void>;
};

const DAY_MS = 86_400_000;

function OrdersTable(props: OrdersTableProps) {
  const [busy, setBusy] = createSignal("");
  const [renewing, setRenewing] = createSignal<ResellerOrder | null>(null);
  // Renewal price at today's partner discount; 0 until it is known.
  const [renewalUsd, setRenewalUsd] = createSignal(0);
  createEffect(on([renewing], () => {
    setRenewalUsd(0);
    const order = renewing();
    if (!order) return;
    let active = true;
    resellerPrice(order.product, order.planCode, order.billingMonths).then((micros) => { if (active) setRenewalUsd(micros / 1_000_000); }).catch(() => undefined);
    onCleanup(() => { active = false; });
  }));
  const statusLabel = (value: ResellerOrder["status"]) => ({
    pending: props.copy.statusPending, active: props.copy.statusActive, suspended: props.copy.statusSuspended, ended: props.copy.statusEnded, cancelled: props.copy.statusCancelled,
  })[value];
  const statusType = (value: ResellerOrder["status"]) => value === "active" ? "green" as const : value === "pending" ? "blue" as const : value === "suspended" ? "red" as const : "gray" as const;
  const day = (value: string | number) => new Date(value).toLocaleDateString(props.locale);
  // Unpaid in grace: suspended on graceEndsAt. Suspended for non-payment: ends 14 days later.
  const statusNote = (order: ResellerOrder) => order.status === "active" && order.graceEndsAt
    ? fill(props.copy.paymentDue, { date: day(order.graceEndsAt) })
    : order.status === "suspended" && order.suspensionSource === "billing" && order.suspendedAt
      ? fill(props.copy.endsOn, { date: day(new Date(order.suspendedAt).getTime() + 14 * DAY_MS) })
      : "";
  const act = async (id: string, work: () => Promise<void>) => {
    setBusy(id);
    try { await work(); } finally { setBusy(""); }
  };
  return <Layer withBackground class="dash-section">
    <TableContainer title={props.copy.orders}>
      <Table size="lg">
        <TableHead><TableRow>
          <TableHeader>{props.copy.date}</TableHeader><TableHeader>{props.copy.product}</TableHeader><TableHeader>{props.copy.plan}</TableHeader><TableHeader>{props.copy.period}</TableHeader>
          <TableHeader>{props.copy.amount}</TableHeader><TableHeader>{props.copy.status}</TableHeader><TableHeader>{props.copy.renews}</TableHeader><TableHeader>{props.copy.autoRenew}</TableHeader>
          <TableHeader>{props.copy.subdomain}</TableHeader><TableHeader><span class="cds--visually-hidden">{props.copy.renewNow}</span></TableHeader>
        </TableRow></TableHead>
        <TableBody>
          {props.orders === null
            ? <TableRow><TableCell colSpan={10}><SkeletonText width="60%" /></TableCell></TableRow>
            : props.orders.length === 0
              ? <TableRow><TableCell colSpan={10}>{props.copy.noOrders}</TableCell></TableRow>
              : props.orders.map((order) => {
                const live = order.status === "active" || order.status === "suspended";
                const note = statusNote(order);
                return <TableRow>
                  <TableCell>{day(order.createdAt)}</TableCell>
                  <TableCell>{order.product === "da" ? props.copy.tabDa : props.copy.tabVps}</TableCell>
                  <TableCell>{order.planName}</TableCell>
                  <TableCell>{monthsLabel(props.copy, order.billingMonths)}</TableCell>
                  <TableCell>{usd(order.netUsd)}</TableCell>
                  <TableCell>
                    <Tag class="kh-dot" size="sm" type={statusType(order.status)}>{statusLabel(order.status)}</Tag>
                    {note && <small class="reseller-program__note reseller-program__status-note">{note}</small>}
                  </TableCell>
                  <TableCell>{live && order.renewsAt ? day(order.renewsAt) : ""}</TableCell>
                  <TableCell>{live && <Toggle data-kh-track="orders_table.auto_renew" id={`reseller-auto-renew-${order.id}`} size="sm" hideLabel labelText={props.copy.autoRenew}
                    toggled={order.autoRenew} disabled={busy() === order.id}
                    onToggle={(checked) => void act(order.id, () => props.onAutoRenew(order.id, checked))} />}</TableCell>
                  <TableCell>{order.subdomain || ""}</TableCell>
                  <TableCell>
                    {order.status === "pending" && <Button data-kh-track="orders_table.cancel" kind="ghost" size="sm" onClick={() => props.onCancel(order.id)}>{props.copy.cancel}</Button>}
                    {live && <Button data-kh-track="orders_table.renew_now" kind="ghost" size="sm" disabled={busy() === order.id} onClick={() => setRenewing(order)}>{props.copy.renewNow}</Button>}
                  </TableCell>
                </TableRow>;
              })}
        </TableBody>
      </Table>
    </TableContainer>
    <Modal data-kh-track="orders_table.renew_title" open={renewing() !== null} modalHeading={props.copy.renewTitle} primaryButtonText={renewalUsd() > 0 ? payLabel(usd(renewalUsd())) : props.copy.renewConfirm} secondaryButtonText={props.copy.cancel}
      primaryButtonDisabled={renewing() !== null && busy() === renewing()!.id} size="sm"
      onRequestClose={() => setRenewing(null)}
      onRequestSubmit={() => {
        const order = renewing();
        if (!order) return;
        const price = renewalUsd();
        setRenewing(null);
        void act(order.id, () => props.onRenew(order, price));
      }}>
      {renewing() && <p>{`${renewing()!.product === "da" ? props.copy.tabDa : props.copy.tabVps}: ${renewing()!.planName}. ${fill(props.copy.renewBody, { period: monthsLabel(props.copy, renewing()!.billingMonths) })}`}</p>}
    </Modal>
  </Layer>;
}

// ---- Reseller VPS pools (partner-program account_reseller_pool* actions) -----------------------

type PoolVps = {
  id: string | null; orderId: string | null; hostname: string; status: string; distro: string; ip: string | null; sshPort: number | null;
  ipv6: string | null; ramMb: number; vcpu: number; diskGb: number; subdomain: string | null; createdAt: string | null;
};
type PoolUsage = { vcpu: number; ramMb: number; diskGb: number; vps: number };
type VpsPool = {
  id: string; orderId: string; planCode: string; planName: string; status: string;
  quotas: { vcpu: number; ramMb: number; diskGb: number; maxVps: number; trafficTb: number }; used: PoolUsage; free: PoolUsage; vps: PoolVps[];
};
type PoolsResult = { pools: VpsPool[]; distros: string[]; minRamMb: number; minDiskGb: number };
type PoolVpsAction = "start" | "stop" | "restart";

const POOL_HOSTNAME = /^[a-z0-9][a-z0-9-]{1,47}$/;
const poolPasswordValid = (value: string) => value.length >= 10 && value.length <= 128 && !/[\r\n]/.test(value);

function vpsStatus(copy: ResellerPoolsCopy, status: string) {
  if (status === "running") return { label: copy.statusRunning, type: "green" as const };
  if (status === "stopped") return { label: copy.statusStopped, type: "gray" as const };
  if (status === "deploying") return { label: copy.statusDeploying, type: "blue" as const };
  if (status === "frozen") return { label: copy.statusPaused, type: "warm-gray" as const };
  if (status === "failed") return { label: copy.statusFailed, type: "red" as const };
  return { label: status, type: "gray" as const };
}

function VpsPools(props: { locale: KmerLocale }) {
  const copy = () => resellerPoolsCopy(props.locale);
  const domainsCopy = () => resellerPoolDomainsCopy(props.locale);
  const [data, setData] = createSignal<PoolsResult | null>(null);
  const [error, setError] = createSignal("");
  const [message, setMessage] = createSignal("");
  const [busy, setBusy] = createSignal("");
  const [creating, setCreating] = createSignal<VpsPool | null>(null);
  const [passwordFor, setPasswordFor] = createSignal<PoolVps | null>(null);
  const [deleting, setDeleting] = createSignal<{ pool: VpsPool; vps: PoolVps } | null>(null);
  const [domainsFor, setDomainsFor] = createSignal<PoolVps | null>(null);

  const load = async () => {
    const result = await partnerProgramAccount<PoolsResult>({ action: "account_reseller_pools" });
    if (result) setData(result);
  };

  createEffect(on([() => copy().loadError], () => {
    let active = true;
    partnerProgramAccount<PoolsResult>({ action: "account_reseller_pools" })
      .then((result) => { if (active && result) setData(result); })
      .catch((failure) => { if (active) setError(errorText(failure, copy().loadError)); });
    onCleanup(() => { active = false; });
  }));

  // While a VPS deploys, reload every 10 s; the reload that sees it running also gets its subdomain.
  const deploying = () => data()?.pools.some((pool) => pool.vps.some((vps) => vps.status === "deploying")) ?? false;
  createEffect(on([() => deploying(), data, () => load], () => {
    if (!deploying()) return;
    const timer = window.setTimeout(() => { void load().catch(() => undefined); }, 10_000);
    onCleanup(() => window.clearTimeout(timer));
  }));

  const run = async (key: string, task: () => Promise<string>) => {
    setBusy(key);
    setError("");
    setMessage("");
    try {
      setMessage(await task());
      await load();
    } catch (failure) {
      setError(errorText(failure, copy().actionFailed));
    } finally {
      setBusy("");
    }
  };

  const powerAction = (vps: PoolVps, action: PoolVpsAction) => run(`${vps.id}:${action}`, async () => {
    await partnerProgramAccount({ action: "account_reseller_pool_vps_action", instanceId: vps.id, vpsAction: action });
    return fill(copy().actionDone, { hostname: vps.hostname });
  });

  const openTerminal = async (vps: PoolVps) => {
    // Open the tab inside the click so it is not blocked, then send it to the LXC terminal page.
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    setBusy(`${vps.id}:terminal`);
    setError("");
    try {
      const result = await partnerProgramAccount<{ url: string }>({ action: "account_reseller_pool_vps_terminal", instanceId: vps.id });
      if (result?.url && tab) tab.location.href = result.url;
      else if (result?.url) window.open(result.url, "_blank", "noopener");
      else tab?.close();
    } catch (failure) {
      tab?.close();
      setError(errorText(failure, copy().actionFailed));
    } finally {
      setBusy("");
    }
  };

  
  
  

  return <>{(error() && !data()) ? (<InlineNotification kind="error" lowContrast hideCloseButton title={copy().loadError} subtitle={error()} />) : (!data()) ? (<Layer withBackground class="dash-section"><SkeletonText heading width="30%" /><SkeletonText paragraph lineCount={3} /></Layer>) : (!data()!.pools.length) ? (null) : (<Layer withBackground class="dash-section reseller-pools">
    <h3>{copy().title}</h3>
    {error() && <InlineNotification kind="error" lowContrast title={copy().actionFailed} subtitle={error()} onCloseButtonClick={() => setError("")} />}
    {message() && <InlineNotification kind="success" lowContrast title={message()} onCloseButtonClick={() => setMessage("")} />}
    {data()!.pools.map((pool) => {
      const active = pool.status === "active";
      const bars = [
        { label: copy().quotaVcpu, used: pool.used.vcpu, total: pool.quotas.vcpu },
        { label: copy().quotaRam, used: pool.used.ramMb, total: pool.quotas.ramMb, unit: " MB" },
        { label: copy().quotaDisk, used: pool.used.diskGb, total: pool.quotas.diskGb, unit: " GB" },
        { label: copy().quotaVps, used: pool.used.vps, total: pool.quotas.maxVps },
      ];
      return <section class="reseller-pool">
        <div class="reseller-pool__head">
          <strong>{pool.planName}</strong>
          <Tag class="kh-dot" size="sm" type={active ? "green" : "gray"}>{active ? copy().poolActive : copy().poolInactive}</Tag>
          <Button data-kh-track="vps_pools.create_vps" size="sm" disabled={!active || pool.free.vps < 1 || Boolean(busy())} onClick={() => setCreating(pool)}>{copy().createVps}</Button>
        </div>
        <div class="reseller-pool__quotas">
          {bars.map((bar) => <ProgressBar size="small" label={bar.label} value={Math.min(bar.used, bar.total)} max={Math.max(bar.total, 1)}
            helperText={fill(copy().used, { used: `${bar.used}${bar.unit || ""}`, total: `${bar.total}${bar.unit || ""}` })} />)}
        </div>
        <TableContainer>
          <Table size="md">
            <TableHead><TableRow>
              <TableHeader>{copy().hostname}</TableHeader><TableHeader>{copy().subdomain}</TableHeader><TableHeader>{copy().ip}</TableHeader>
              <TableHeader>{copy().size}</TableHeader><TableHeader>{copy().status}</TableHeader><TableHeader>{copy().actions}</TableHeader>
            </TableRow></TableHead>
            <TableBody>
              {pool.vps.length === 0
                ? <TableRow><TableCell colSpan={6}>{copy().noVps}</TableCell></TableRow>
                : pool.vps.map((vps) => {
                  const state = vpsStatus(copy(), vps.status);
                  const canAct = active && Boolean(vps.id) && !busy();
                  return <TableRow>
                    <TableCell>{vps.hostname}<br /><span class="reseller-program__note">{vps.distro}</span></TableCell>
                    <TableCell>{vps.subdomain || ""}</TableCell>
                    <TableCell>{vps.ip ? `${vps.ip}${vps.sshPort ? `:${vps.sshPort}` : ""}` : ""}</TableCell>
                    <TableCell>{fill(copy().sizeValue, { vcpu: vps.vcpu, ram: vps.ramMb, disk: vps.diskGb })}</TableCell>
                    <TableCell><Tag class="kh-dot" size="sm" type={state.type}>{state.label}</Tag></TableCell>
                    <TableCell>
                      {vps.id && vps.status !== "deploying" && <div class="reseller-pool__actions">
                        <Button data-kh-track="vps_pools.domains" kind="ghost" size="sm" disabled={!active || Boolean(busy())} onClick={() => setDomainsFor(vps)}>{domainsCopy().domains}</Button>
                      </div>}
                      {vps.id && <div class="reseller-pool__actions">
                        {vps.status === "stopped" && <Button data-kh-track="vps_pools.start" kind="ghost" size="sm" disabled={!canAct} onClick={() => void powerAction(vps, "start")}>{copy().start}</Button>}
                        {vps.status === "running" && <>
                          <Button data-kh-track="vps_pools.stop" kind="ghost" size="sm" disabled={!canAct} onClick={() => void powerAction(vps, "stop")}>{copy().stop}</Button>
                          <Button data-kh-track="vps_pools.restart" kind="ghost" size="sm" disabled={!canAct} onClick={() => void powerAction(vps, "restart")}>{copy().restart}</Button>
                          <Button data-kh-notrack kind="ghost" size="sm" disabled={!canAct} onClick={() => setPasswordFor(vps)}>{copy().setPassword}</Button>
                          <Button data-kh-track="vps_pools.terminal" kind="ghost" size="sm" disabled={!canAct} onClick={() => void openTerminal(vps)}>{copy().terminal}</Button>
                        </>}
                        {vps.status !== "deploying" && <Button data-kh-track="vps_pools.delete" kind="danger--ghost" size="sm" disabled={!canAct} onClick={() => setDeleting({ pool, vps })}>{copy().delete}</Button>}
                      </div>}
                    </TableCell>
                  </TableRow>;
                })}
            </TableBody>
          </Table>
        </TableContainer>
      </section>;
    })}
    {creating() && <CreateVpsModal copy={copy()} pool={creating()!} distros={data()!.distros} minRamMb={data()!.minRamMb} minDiskGb={data()!.minDiskGb}
      onClose={() => setCreating(null)}
      onCreated={async () => { setCreating(null); setMessage(copy().created); await load().catch(() => undefined); }} />}
    {domainsFor()?.id && <PoolDomainsModal copy={domainsCopy()} instanceId={domainsFor()!.id!} hostname={domainsFor()!.hostname}
      onClose={() => { setDomainsFor(null); void load().catch(() => undefined); }} />}
    {passwordFor() && <PoolPasswordModal copy={copy()} vps={passwordFor()!} onClose={() => setPasswordFor(null)}
      onSaved={() => { setPasswordFor(null); setMessage(copy().passwordSaved); }} />}
    <Modal data-kh-track="vps_pools.delete_title" open={Boolean(deleting())} danger size="sm"
      modalHeading={deleting() ? fill(copy().deleteTitle, { hostname: deleting()!.vps.hostname }) : ""}
      primaryButtonText={copy().delete} secondaryButtonText={copy().cancel} primaryButtonDisabled={Boolean(busy())}
      onRequestClose={() => setDeleting(null)}
      onRequestSubmit={() => {
        const target = deleting();
        if (!target) return;
        setDeleting(null);
        void run(`${target.vps.id}:delete`, async () => {
          await partnerProgramAccount({ action: "account_reseller_pool_vps_delete", poolId: target.pool.id, instanceId: target.vps.id });
          return copy().deleted;
        });
      }}>
      <p>{copy().deleteBody}</p>
    </Modal>
  </Layer>)}</>;
}

function CreateVpsModal(props: {
  copy: ResellerPoolsCopy; pool: VpsPool; distros: string[]; minRamMb: number; minDiskGb: number; onClose: () => void; onCreated: () => Promise<void>;
}) {
  const [hostname, setHostname] = createSignal("");
  const [distro, setDistro] = createSignal(props.distros.find((name) => name.startsWith("Ubuntu 24.04")) || props.distros[0] || "");
  const [ramMb, setRamMb] = createSignal(Math.min(Math.max(props.minRamMb, 1024), props.pool.free.ramMb));
  const [vcpu, setVcpu] = createSignal(Math.min(1, props.pool.free.vcpu));
  const [diskGb, setDiskGb] = createSignal(Math.min(Math.max(props.minDiskGb, 20), props.pool.free.diskGb));
  const [password, setPassword] = createSignal("");
  // One key per opened form: a retried submit returns the same VPS.
  const [idempotencyKey] = createSignal((crypto.randomUUID()));
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const between = (value: number, min: number, max: number) => Number.isInteger(value) && value >= min && value <= max;
  const valid = () => POOL_HOSTNAME.test(hostname()) && props.distros.includes(distro()) && props.pool.free.vps >= 1
    && between(ramMb(), props.minRamMb, props.pool.free.ramMb) && between(vcpu(), 1, props.pool.free.vcpu) && between(diskGb(), props.minDiskGb, props.pool.free.diskGb) && poolPasswordValid(password());
  const submit = async () => {
    if (!valid()) return;
    setBusy(true);
    setError("");
    try {
      await partnerProgramAccount({ action: "account_reseller_pool_vps_create", poolId: props.pool.id, hostname: hostname(), distro: distro(), ramMb: ramMb(), vcpu: vcpu(), diskGb: diskGb(), rootPassword: password(), idempotencyKey: idempotencyKey() });
      await props.onCreated();
    } catch (failure) {
      setError(errorText(failure, props.copy.actionFailed));
    } finally {
      setBusy(false);
    }
  };
  const numberValue = (value: number | string) => Number(value);
  return <Modal data-kh-track="create_vps_modal.create_vps" open size="sm" modalHeading={`${props.copy.createVps}: ${props.pool.planName}`} primaryButtonText={props.copy.create} secondaryButtonText={props.copy.cancel}
    primaryButtonDisabled={!valid() || busy()} onRequestClose={props.onClose} onRequestSubmit={() => void submit()}>
    <div class="reseller-pool__form">
      <p class="reseller-program__note">{props.pool.free.vps >= 1
        ? fill(props.copy.free, { vcpu: props.pool.free.vcpu, ram: props.pool.free.ramMb, disk: props.pool.free.diskGb, vps: props.pool.free.vps })
        : props.copy.noFreeVps}</p>
      <TextInput id="pool-vps-hostname" labelText={props.copy.hostname} helperText={props.copy.hostnameRule} value={hostname()} maxLength={48}
        invalid={hostname().length > 0 && !POOL_HOSTNAME.test(hostname())} invalidText={props.copy.hostnameRule}
        onChange={(event) => setHostname(event.target.value.toLowerCase().trim())} />
      <Select data-kh-track="create_vps_modal.distro" id="pool-vps-distro" labelText={props.copy.distro} value={distro()} onChange={(event) => setDistro(event.target.value)}>
        {props.distros.map((name) => <SelectItem value={name} text={name} />)}
      </Select>
      <NumberInput id="pool-vps-ram" label={props.copy.ramMb} min={props.minRamMb} max={props.pool.free.ramMb} step={256} value={ramMb()}
        invalidText={`${props.minRamMb} - ${props.pool.free.ramMb}`} onChange={(_event, { value }) => setRamMb(numberValue(value))} />
      <NumberInput id="pool-vps-vcpu" label={props.copy.vcpu} min={1} max={props.pool.free.vcpu} step={1} value={vcpu()}
        invalidText={`1 - ${props.pool.free.vcpu}`} onChange={(_event, { value }) => setVcpu(numberValue(value))} />
      <NumberInput id="pool-vps-disk" label={props.copy.diskGb} min={props.minDiskGb} max={props.pool.free.diskGb} step={5} value={diskGb()}
        invalidText={`${props.minDiskGb} - ${props.pool.free.diskGb}`} onChange={(_event, { value }) => setDiskGb(numberValue(value))} />
      <PasswordInput id="pool-vps-password" labelText={props.copy.rootPassword} helperText={props.copy.passwordRule} value={password()} autocomplete="new-password"
        invalid={password().length > 0 && !poolPasswordValid(password())} invalidText={props.copy.passwordRule}
        onChange={(event) => setPassword(event.target.value)} />
      {error() && <InlineNotification kind="error" lowContrast hideCloseButton title={props.copy.actionFailed} subtitle={error()} />}
    </div>
  </Modal>;
}

function PoolPasswordModal(props: { copy: ResellerPoolsCopy; vps: PoolVps; onClose: () => void; onSaved: () => void }) {
  const [password, setPassword] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const submit = async () => {
    if (!poolPasswordValid(password())) return;
    setBusy(true);
    setError("");
    try {
      await partnerProgramAccount({ action: "account_reseller_pool_vps_password", instanceId: props.vps.id, password: password() });
      props.onSaved();
    } catch (failure) {
      setError(errorText(failure, props.copy.actionFailed));
    } finally {
      setBusy(false);
    }
  };
  return <Modal data-kh-notrack open size="sm" modalHeading={fill(props.copy.passwordTitle, { hostname: props.vps.hostname })} primaryButtonText={props.copy.save} secondaryButtonText={props.copy.cancel}
    primaryButtonDisabled={!poolPasswordValid(password()) || busy()} onRequestClose={props.onClose} onRequestSubmit={() => void submit()}>
    <div class="reseller-pool__form">
      <PasswordInput id="pool-vps-new-password" labelText={props.copy.rootPassword} helperText={props.copy.passwordRule} value={password()} autocomplete="new-password"
        invalid={password().length > 0 && !poolPasswordValid(password())} invalidText={props.copy.passwordRule}
        onChange={(event) => setPassword(event.target.value)} />
      {error() && <InlineNotification kind="error" lowContrast hideCloseButton title={props.copy.actionFailed} subtitle={error()} />}
    </div>
  </Modal>;
}

// ---- Domains of a pool VPS (account_reseller_pool_vps_domain* actions) ------------------------

type PoolDomain = {
  id: string; domain: string; free: boolean; auto: boolean; targetPort: number;
  status: "active" | "provisioning" | "failed" | "deleting"; https: boolean; error: string | null; dnsPoints: boolean | null;
};
type PoolDomainsResult = { domains: PoolDomain[]; freeUsed: number; freeLimit: number; dnsRecord: { type: string; value: string } | null; readOnly: boolean };
type DnsCheck = { domain: string; expected: string | null; addresses: string[]; points: boolean };
type DomainsMode = { kind: "list" } | { kind: "own" } | { kind: "port"; domain: PoolDomain } | { kind: "delete"; domain: PoolDomain };

const DOMAIN_PATTERN = /^(?=.{1,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/;
const validPort = (value: number) => Number.isInteger(value) && value >= 1 && value <= 65535;

function domainState(copy: ResellerPoolDomainsCopy, status: PoolDomain["status"]) {
  if (status === "active") return { label: copy.statusActive, type: "green" as const };
  if (status === "failed") return { label: copy.statusFailed, type: "red" as const };
  if (status === "deleting") return { label: copy.statusDeleting, type: "gray" as const };
  return { label: copy.statusProvisioning, type: "blue" as const };
}

function PoolDomainsModal(props: {
  copy: ResellerPoolDomainsCopy; instanceId: string; hostname: string; onClose: () => void;
}) {
  const [data, setData] = createSignal<PoolDomainsResult | null>(null);
  const [mode, setMode] = createSignal<DomainsMode>({ kind: "list" });
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const [message, setMessage] = createSignal("");
  const [domain, setDomain] = createSignal("");
  const [port, setPort] = createSignal(80);
  const [check, setCheck] = createSignal<DnsCheck | null>(null);

  const load = async () => {
    const result = await partnerProgramAccount<PoolDomainsResult>({ action: "account_reseller_pool_vps_domains", instanceId: props.instanceId });
    if (result) setData(result);
  };

  createEffect(on([() => props.instanceId, () => props.copy.loadError], () => {
    let active = true;
    partnerProgramAccount<PoolDomainsResult>({ action: "account_reseller_pool_vps_domains", instanceId: props.instanceId })
      .then((result) => { if (active && result) setData(result); })
      .catch((failure) => { if (active) setError(errorText(failure, props.copy.loadError)); });
    onCleanup(() => { active = false; });
  }));

  const run = async (task: () => Promise<string>, next: DomainsMode = { kind: "list" }) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const done = await task();
      setMode(next);
      setMessage(done);
      await load().catch(() => undefined);
    } catch (failure) {
      setError(errorText(failure, props.copy.failed));
    } finally {
      setBusy(false);
    }
  };

  const editable = () => !(data()?.readOnly ?? false);
  const cleanDomain = () => domain().trim().toLowerCase().replace(/\.$/, "");
  const domainValid = () => DOMAIN_PATTERN.test(cleanDomain());
  const checked = () => check()?.points === true && check()!.domain === cleanDomain();

  const checkDns = async () => {
    if (!domainValid()) return;
    setBusy(true);
    setError("");
    try {
      setCheck(await partnerProgramAccount<DnsCheck>({ action: "account_reseller_pool_vps_domain_check", instanceId: props.instanceId, domain: cleanDomain() }));
    } catch (failure) {
      setCheck(null);
      setError(errorText(failure, props.copy.failed));
    } finally {
      setBusy(false);
    }
  };
  const addOwn = () => run(async () => {
    await partnerProgramAccount({ action: "account_reseller_pool_vps_domain_add", instanceId: props.instanceId, domain: cleanDomain(), targetPort: port() });
    setDomain("");
    setCheck(null);
    return props.copy.added;
  });
  const savePort = (target: PoolDomain) => run(async () => {
    await partnerProgramAccount({ action: "account_reseller_pool_vps_domain_update", instanceId: props.instanceId, domainId: target.id, targetPort: port() });
    return props.copy.updated;
  });
  const remove = (target: PoolDomain) => run(async () => {
    await partnerProgramAccount({ action: "account_reseller_pool_vps_domain_delete", instanceId: props.instanceId, domainId: target.id });
    return props.copy.removed;
  });

  const back = () => { setMode({ kind: "list" }); setError(""); };
  const notices = () => <>
    {error() && <InlineNotification kind="error" lowContrast title={props.copy.failed} subtitle={error()} onCloseButtonClick={() => setError("")} />}
    {message() && <InlineNotification kind="success" lowContrast title={message()} onCloseButtonClick={() => setMessage("")} />}
  </>;

  

  

  

  return <>{(mode().kind === "own") ? (<Modal data-kh-track="pool_domains_modal.add_own" open size="md" modalHeading={props.copy.addOwn} primaryButtonText={props.copy.add} secondaryButtonText={props.copy.back}
      primaryButtonDisabled={!checked() || !validPort(port()) || busy()} onRequestClose={props.onClose} onSecondarySubmit={back}
      onRequestSubmit={() => void addOwn()}>
      <div class="reseller-pool__form">
        {notices()}
        <TextInput id="pool-domain-name" labelText={props.copy.domain} placeholder="shop.example.com" value={domain()} maxLength={253}
          invalid={domain().length > 0 && !domainValid()} invalidText={props.copy.invalidDomain}
          onChange={(event) => { setDomain(event.target.value); setCheck(null); }} />
        {data()?.dnsRecord && <>
          <p class="reseller-program__note">{props.copy.recordHint}</p>
          <Table size="sm">
            <TableHead><TableRow><TableHeader>{props.copy.recordType}</TableHeader><TableHeader>{props.copy.recordName}</TableHeader><TableHeader>{props.copy.recordValue}</TableHeader></TableRow></TableHead>
            <TableBody><TableRow>
              <TableCell>{data()!.dnsRecord!.type}</TableCell><TableCell>{cleanDomain() || "shop.example.com"}</TableCell><TableCell><code>{data()!.dnsRecord!.value}</code></TableCell>
            </TableRow></TableBody>
          </Table>
        </>}
        <NumberInput id="pool-domain-port" label={props.copy.port} helperText={props.copy.portRule} min={1} max={65535} step={1} value={port()}
          invalidText={props.copy.portRule} onChange={(_event, { value }) => setPort(Number(value))} />
        <div class="reseller-pool__actions">
          <Button data-kh-track="pool_domains_modal.check_dns" kind="tertiary" size="sm" disabled={!domainValid() || busy()} onClick={() => void checkDns()}>{props.copy.checkDns}</Button>
        </div>
        {check() && check()!.domain === cleanDomain() && <Tag class="kh-dot" size="md" type={check()!.points ? "green" : "red"}>
          {check()!.points ? fill(props.copy.dnsReady, { domain: check()!.domain }) : fill(props.copy.dnsNotReady, { domain: check()!.domain, found: check()!.addresses.join(", ") || props.copy.noRecord })}
        </Tag>}
      </div>
    </Modal>) : (mode().kind === "port") ? (<Modal data-kh-track="pool_domains_modal.port_title" open size="sm" modalHeading={fill(props.copy.portTitle, { domain: (mode() as { domain: PoolDomain }).domain.domain })} primaryButtonText={props.copy.save} secondaryButtonText={props.copy.back}
      primaryButtonDisabled={!validPort(port()) || port() === (mode() as { domain: PoolDomain }).domain.targetPort || busy()} onRequestClose={props.onClose} onSecondarySubmit={back}
      onRequestSubmit={() => void savePort((mode() as { domain: PoolDomain }).domain)}>
      <div class="reseller-pool__form">
        {notices()}
        <NumberInput id="pool-domain-new-port" label={props.copy.port} helperText={props.copy.portRule} min={1} max={65535} step={1} value={port()}
          invalidText={props.copy.portRule} onChange={(_event, { value }) => setPort(Number(value))} />
      </div>
    </Modal>) : (mode().kind === "delete") ? (<Modal data-kh-track="pool_domains_modal.delete_title" open danger size="sm" modalHeading={fill(props.copy.deleteTitle, { domain: (mode() as { domain: PoolDomain }).domain.domain })} primaryButtonText={props.copy.delete} secondaryButtonText={props.copy.back}
      primaryButtonDisabled={busy()} onRequestClose={props.onClose} onSecondarySubmit={back} onRequestSubmit={() => void remove((mode() as { domain: PoolDomain }).domain)}>
      {notices()}
      <p>{props.copy.deleteBody}</p>
    </Modal>) : (<Modal data-kh-track="pool_domains_modal.free_kmerhosting_subdomains_no" open passiveModal size="lg" modalHeading={fill(props.copy.title, { hostname: props.hostname })} onRequestClose={props.onClose}>
    <div class="reseller-pool__form">
      {notices()}
      {!data() && !error() && <SkeletonText paragraph lineCount={3} />}
      {data() && <>
        <div class="reseller-pool__head">
          <span class="reseller-program__note">{tr("Free KmerHosting subdomains are no longer available. Use your own domain.")}</span>
          {editable() && <div class="reseller-pool__actions">
            <Button data-kh-track="pool_domains_modal.add_own_2" size="sm" disabled={busy()} onClick={() => { setDomain(""); setPort(80); setCheck(null); setError(""); setMessage(""); setMode({ kind: "own" }); }}>{props.copy.addOwn}</Button>
          </div>}
        </div>
        <TableContainer>
          <Table size="md">
            <TableHead><TableRow>
              <TableHeader>{props.copy.domain}</TableHeader><TableHeader>{props.copy.port}</TableHeader><TableHeader>{props.copy.status}</TableHeader>
              <TableHeader>{props.copy.dns}</TableHeader><TableHeader>{props.copy.https}</TableHeader>{editable() && <TableHeader>{props.copy.actions}</TableHeader>}
            </TableRow></TableHead>
            <TableBody>
              {data()!.domains.length === 0
                ? <TableRow><TableCell colSpan={editable() ? 6 : 5}>{props.copy.none}</TableCell></TableRow>
                : data()!.domains.map((row) => {
                  const state = domainState(props.copy, row.status);
                  const dns = row.dnsPoints === null
                    ? { label: props.copy.dnsUnknown, type: "gray" as const }
                    : row.dnsPoints ? { label: props.copy.dnsOk, type: "green" as const } : { label: props.copy.dnsWrong, type: "red" as const };
                  return <TableRow>
                    <TableCell>
                      {row.status === "active" ? <a data-kh-notrack href={`https://${row.domain}`} target="_blank" rel="noopener noreferrer">{row.domain}</a> : row.domain}
                      <br /><span class="reseller-program__note">{row.free ? (row.auto ? props.copy.typeAuto : props.copy.typeFree) : props.copy.typeCustom}</span>
                      {row.error && <><br /><span class="reseller-program__note">{row.error}</span></>}
                    </TableCell>
                    <TableCell>{row.targetPort}</TableCell>
                    <TableCell><Tag class="kh-dot" size="sm" type={state.type}>{state.label}</Tag></TableCell>
                    <TableCell><Tag class="kh-dot" size="sm" type={dns.type}>{dns.label}</Tag></TableCell>
                    <TableCell><Tag class="kh-dot" size="sm" type={row.https ? "green" : "gray"}>{row.https ? props.copy.httpsOn : props.copy.httpsOff}</Tag></TableCell>
                    {editable() && <TableCell>
                      <div class="reseller-pool__actions">
                        {row.status === "active" && <Button data-kh-track="pool_domains_modal.change_port" kind="ghost" size="sm" disabled={busy()}
                          onClick={() => { setPort(row.targetPort); setError(""); setMessage(""); setMode({ kind: "port", domain: row }); }}>{props.copy.changePort}</Button>}
                        {row.status !== "deleting" && <Button data-kh-track="pool_domains_modal.delete" kind="danger--ghost" size="sm" disabled={busy()}
                          onClick={() => { setError(""); setMessage(""); setMode({ kind: "delete", domain: row }); }}>{props.copy.delete}</Button>}
                      </div>
                    </TableCell>}
                  </TableRow>;
                })}
            </TableBody>
          </Table>
        </TableContainer>
      </>}
    </div>
  </Modal>)}</>;
}
