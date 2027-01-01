import { createEffect, createMemo, createSignal, on, onMount, Show } from "solid-js";
import {
  Button, ComposedModal, DataTableSkeleton, Dropdown, InlineNotification, Layer, ModalBody, ModalFooter, ModalHeader,
  Search, Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow, Tag, TextInput, type TagType,
} from "@/carbon";
import { Copy, Purchase, Renew, TrashCan } from "@/carbon/icons";
import { dashOrders, dashTopups, hasDashImpersonationSession } from "@/lib/dash-auth-api";
import { currentDashCopy } from "@/lib/dash-i18n";
import { useNotifications } from "@/lib/notifications";
import { tr } from "@/lib/ui-i18n";

// Billing documents view, Orders and Recharges tabs, and the reminder of failed recharges shown
// after sign-in. Pending orders are paid on the public /order/pay/ page; failed recharges are
// retried from the recharge window, which settles them once the new recharge is credited.

export type ListedOrder = {
  id: string;
  source: "order" | "hosting" | "domain" | "emails" | "vps";
  number: string;
  product: "hosting" | "domain" | "emails" | "vps";
  title: string;
  amountUsdMicros: number;
  status: "pending" | "processing" | "completed" | "failed" | "refunded" | "cancelled";
  failureReason: string | null;
  createdAt: string;
  paidAt: string | null;
  expiresAt: string | null;
  payPath: string | null;
};

export type ListedTopup = {
  id: string;
  invoiceId: string;
  status: "pending" | "processing" | "completed" | "failed" | "cancelled" | "refunded";
  method: "camerpay" | "paypal" | "notchpay" | "camerpay_momo";
  amountUsdMicros: number;
  failure: "under_review" | "cancelled" | "failed" | null;
  retryable: boolean;
  abandonedAt: string | null;
  settledAt: string | null;
  orderNumber: string | null;
  createdAt: string;
};

export type TopupList = { topups: ListedTopup[]; failed: { count: number; amountUsdMicros: number } };

/** Amount to retry, in USD with cents, capped to what one recharge accepts. */
export function retryAmountUsd(micros: number) {
  return (Math.min(5000, Math.max(5, Math.ceil(micros / 10_000) / 100))).toFixed(2);
}

const usd = (micros: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(micros / 1_000_000);
const day = (value: string | null) => (value ? new Date(value).toLocaleDateString() : "");
const year = (value: string) => String(new Date(value).getFullYear());

const orderTag: Record<ListedOrder["status"], TagType> = {
  pending: "blue", processing: "cyan", completed: "green", failed: "red", refunded: "purple", cancelled: "gray",
};

function orderStatusLabel(order: Pick<ListedOrder, "status" | "failureReason">) {
  if (order.status === "failed" && order.failureReason === "expired") return tr("Expired");
  return ({
    pending: tr("Awaiting payment"), processing: tr("Processing"), completed: tr("Completed"),
    failed: tr("Failed"), refunded: tr("Refunded"), cancelled: tr("Cancelled"),
  } as const)[order.status];
}

function productLabel(product: ListedOrder["product"]) {
  return ({ hosting: tr("Hosting"), domain: tr("Domains"), emails: tr("Email"), vps: tr("VPS (LXC)") } as const)[product];
}

function topupState(topup: ListedTopup): { label: string; tag: TagType } {
  if (topup.status === "completed") return { label: tr("Completed"), tag: "green" };
  if (topup.status === "refunded") return { label: tr("Refunded"), tag: "purple" };
  if (topup.status === "pending" || topup.status === "processing") return { label: tr("Processing"), tag: "cyan" };
  if (topup.settledAt) return { label: tr("Settled"), tag: "green" };
  if (topup.abandonedAt) return { label: tr("Abandoned"), tag: "gray" };
  if (topup.failure === "under_review") return { label: tr("Under review"), tag: "warm-gray" };
  return { label: topup.status === "cancelled" ? tr("Cancelled") : tr("Failed"), tag: "red" };
}

const methodLabel: Record<ListedTopup["method"], string> = {
  camerpay: "Card", paypal: "PayPal", notchpay: "Mobile Money", camerpay_momo: "Mobile Money 2",
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function OrdersPanel() {
  const ui = () => currentDashCopy().copy.strings;
  const notifications = useNotifications();
  const [orders, setOrders] = createSignal<ListedOrder[] | null>(null);
  const [failed, setFailed] = createSignal(false);
  const [query, setQuery] = createSignal("");
  const [status, setStatus] = createSignal("");
  const [product, setProduct] = createSignal("");
  const [yearFilter, setYearFilter] = createSignal("");
  const [dateFrom, setDateFrom] = createSignal("");
  const [dateTo, setDateTo] = createSignal("");

  onMount(() => {
    dashOrders<{ orders: ListedOrder[] }>("/list")
      .then((result) => setOrders(result.orders))
      .catch(() => { setOrders([]); setFailed(true); });
  });

  const all = () => orders() || [];
  const years = createMemo(() => Array.from(new Set(all().map((order) => year(order.createdAt)))).sort().reverse());
  const products = createMemo(() => Array.from(new Set(all().map((order) => order.product))));
  const shown = createMemo(() => {
    const needle = query().trim().toLowerCase();
    return all().filter((order) => {
      if (status() && order.status !== status()) return false;
      if (product() && order.product !== product()) return false;
      if (yearFilter() && year(order.createdAt) !== yearFilter()) return false;
      const created = order.createdAt.slice(0, 10);
      if (dateFrom() && created < dateFrom()) return false;
      if (dateTo() && created > dateTo()) return false;
      return !needle || `${order.number} ${order.title}`.toLowerCase().includes(needle);
    });
  });
  const total = () => shown().reduce((sum, order) => sum + order.amountUsdMicros, 0);

  const statusItems = () => [
    { id: "", label: ui().billingAllStatuses },
    ...(["pending", "processing", "completed", "failed", "refunded", "cancelled"] as const)
      .filter((id) => all().some((order) => order.status === id))
      .map((id) => ({ id, label: orderStatusLabel({ status: id, failureReason: null }) })),
  ];
  const productItems = () => [{ id: "", label: ui().billingAllProducts }, ...products().map((id) => ({ id, label: productLabel(id) }))];
  const yearItems = () => [{ id: "", label: ui().billingAllYears }, ...years().map((id) => ({ id, label: id }))];

  const copyLink = async (order: ListedOrder) => {
    if (!order.payPath) return;
    try {
      await navigator.clipboard.writeText(new URL(order.payPath, window.location.origin).toString());
      notifications.notify({ kind: "success", title: tr("Link copied") });
    } catch {
      notifications.notify({ kind: "error", title: tr("Unable to copy the link") });
    }
  };

  return (
    <Show when={orders()} fallback={<Layer withBackground class="dash-section" aria-busy="true"><DataTableSkeleton columnCount={5} rowCount={4} showHeader showToolbar={false} /></Layer>}>
      <Layer withBackground class="dash-section">
        <div class="section-heading"><div><h2>{tr("Orders")}</h2><p>{tr("An unpaid order stays open for 14 days.")}</p></div></div>
        <Show when={!failed()} fallback={<InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load your orders")} />}>
          <Show when={all().length} fallback={<InlineNotification kind="info" lowContrast hideCloseButton title={tr("No orders yet")} />}>
            <div class="list-filters list-filters--labelled">
              <Dropdown data-kh-track="orders_panel.billing_all_statuses" id="orders-status" size="sm" titleText={ui().status} hideLabel label={ui().billingAllStatuses} items={statusItems()} itemToString={(item) => item?.label || ""} selectedItem={statusItems().find((item) => item.id === status()) || statusItems()[0]} onChange={({ selectedItem }) => setStatus(selectedItem?.id || "")} />
              <Dropdown data-kh-track="orders_panel.billing_all_products" id="orders-product" size="sm" titleText={ui().product} hideLabel label={ui().billingAllProducts} items={productItems()} itemToString={(item) => item?.label || ""} selectedItem={productItems().find((item) => item.id === product()) || productItems()[0]} onChange={({ selectedItem }) => setProduct(selectedItem?.id || "")} />
              <Dropdown data-kh-track="orders_panel.billing_all_years" id="orders-year" size="sm" titleText={ui().date} hideLabel label={ui().billingAllYears} items={yearItems()} itemToString={(item) => item?.label || ""} selectedItem={yearItems().find((item) => item.id === yearFilter()) || yearItems()[0]} onChange={({ selectedItem }) => setYearFilter(selectedItem?.id || "")} />
              <TextInput id="orders-date-from" size="sm" type="date" labelText={ui().billingDateFrom} value={dateFrom()} max={dateTo() || undefined} onChange={(event) => setDateFrom(event.target.value)} />
              <TextInput id="orders-date-to" size="sm" type="date" labelText={ui().billingDateTo} value={dateTo()} min={dateFrom() || undefined} onChange={(event) => setDateTo(event.target.value)} />
              <Search size="sm" labelText={ui().search} placeholder={ui().search} value={query()} onChange={(event) => setQuery(event.target.value)} />
            </div>
            <Show when={shown().length} fallback={<InlineNotification kind="info" lowContrast hideCloseButton title={ui().billingNoMatch} />}>
              <TableContainer>
                <Table aria-label={tr("Orders")}>
                  <TableHead><TableRow><TableHeader>{tr("Order")}</TableHeader><TableHeader>{ui().product}</TableHeader><TableHeader>{ui().amount}</TableHeader><TableHeader>{ui().status}</TableHeader><TableHeader>{ui().date}</TableHeader><TableHeader><span class="cds--visually-hidden">{ui().actions}</span></TableHeader></TableRow></TableHead>
                  <TableBody>
                    {shown().map((order) => (
                      <TableRow>
                        <TableCell><strong>{order.number}</strong><span class="table-secondary">{order.title}</span></TableCell>
                        <TableCell>{productLabel(order.product)}</TableCell>
                        <TableCell>{usd(order.amountUsdMicros)}</TableCell>
                        <TableCell>
                          <Tag size="sm" type={orderTag[order.status]}>{orderStatusLabel(order)}</Tag>
                          {order.expiresAt ? <span class="table-secondary">{ui().expires} {day(order.expiresAt)}</span> : null}
                        </TableCell>
                        <TableCell>{day(order.createdAt)}</TableCell>
                        <TableCell>
                          {order.payPath ? (
                            <div class="table-actions">
                              <Button data-kh-track="orders_panel.pay" size="sm" renderIcon={Purchase} onClick={() => window.location.assign(order.payPath!)}>{tr("Pay")}</Button>
                              <Button data-kh-track="orders_panel.copy_payment_link" size="sm" kind="ghost" hasIconOnly renderIcon={Copy} iconDescription={tr("Copy payment link")} tooltipPosition="left" onClick={() => void copyLink(order)} />
                            </div>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <p class="list-total">{tr("{v0} orders, {v1} in total", { v0: String(shown().length), v1: usd(total()) })}</p>
            </Show>
          </Show>
        </Show>
      </Layer>
    </Show>
  );
}

export function TopupsPanel(props: { onRetry: (amountUsd: string, topupIds: string[]) => void; refresh?: number }) {
  const ui = () => currentDashCopy().copy.strings;
  const notifications = useNotifications();
  const readOnly = hasDashImpersonationSession();
  const [list, setList] = createSignal<TopupList | null>(null);
  const [failed, setFailed] = createSignal(false);
  const [filter, setFilter] = createSignal<"" | "retry" | "completed" | "abandoned">("");
  const [busy, setBusy] = createSignal<string | null>(null);

  const load = () => dashTopups<TopupList>("/list")
    .then((result) => { setList(result); setFailed(false); })
    .catch(() => { setList({ topups: [], failed: { count: 0, amountUsdMicros: 0 } }); setFailed(true); });
  createEffect(on(() => props.refresh ?? 0, () => void load()));

  const topups = () => list()?.topups || [];
  const shown = createMemo(() => topups().filter((topup) => {
    if (filter() === "retry") return topup.retryable;
    if (filter() === "completed") return topup.status === "completed";
    if (filter() === "abandoned") return Boolean(topup.abandonedAt);
    return true;
  }));
  const filterItems = () => [
    { id: "", label: ui().billingAllStatuses },
    { id: "retry", label: tr("To retry") },
    { id: "completed", label: tr("Completed") },
    { id: "abandoned", label: tr("Abandoned") },
  ];

  const abandon = async (topup: ListedTopup) => {
    setBusy(topup.id);
    try {
      await dashTopups("/abandon", { topupIds: [topup.id] });
      await load();
    } catch (error) {
      notifications.notify({ kind: "error", title: errorText(error) });
    } finally {
      setBusy(null);
    }
  };

  const retryAll = () => {
    const retryable = topups().filter((topup) => topup.retryable);
    props.onRetry(retryAmountUsd(retryable.reduce((sum, topup) => sum + topup.amountUsdMicros, 0)), retryable.map((topup) => topup.id));
  };

  return (
    <Show when={list()} fallback={<Layer withBackground class="dash-section" aria-busy="true"><DataTableSkeleton columnCount={5} rowCount={4} showHeader showToolbar={false} /></Layer>}>
      <Layer withBackground class="dash-section">
        <div class="section-heading">
          <div><h2>{tr("Recharges")}</h2><p>{tr("A failed recharge can be retried at any time.")}</p></div>
          {list()!.failed.count > 1 && !readOnly ? (
            <div><Button data-kh-track="topups_panel.retry_all" size="sm" kind="tertiary" renderIcon={Renew} onClick={retryAll}>{tr("Retry all ({v0})", { v0: usd(list()!.failed.amountUsdMicros) })}</Button></div>
          ) : null}
        </div>
        <Show when={!failed()} fallback={<InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load your recharges")} />}>
          <Show when={topups().length} fallback={<InlineNotification kind="info" lowContrast hideCloseButton title={tr("No recharges yet")} />}>
            <div class="list-filters list-filters--labelled">
              <Dropdown data-kh-track="topups_panel.billing_all_statuses" id="topups-status" size="sm" titleText={ui().status} hideLabel label={ui().billingAllStatuses} items={filterItems()} itemToString={(item) => item?.label || ""} selectedItem={filterItems().find((item) => item.id === filter()) || filterItems()[0]} onChange={({ selectedItem }) => setFilter((selectedItem?.id || "") as ReturnType<typeof filter>)} />
            </div>
            <Show when={shown().length} fallback={<InlineNotification kind="info" lowContrast hideCloseButton title={ui().billingNoMatch} />}>
              <TableContainer>
                <Table aria-label={tr("Recharges")}>
                  <TableHead><TableRow><TableHeader>{tr("Reference")}</TableHeader><TableHeader>{ui().amount}</TableHeader><TableHeader>{ui().status}</TableHeader><TableHeader>{ui().date}</TableHeader><TableHeader><span class="cds--visually-hidden">{ui().actions}</span></TableHeader></TableRow></TableHead>
                  <TableBody>
                    {shown().map((topup) => (
                      <TableRow>
                        <TableCell><strong>{topup.invoiceId}</strong><span class="table-secondary">{topup.orderNumber ? `${methodLabel[topup.method]} · ${topup.orderNumber}` : methodLabel[topup.method]}</span></TableCell>
                        <TableCell>{usd(topup.amountUsdMicros)}</TableCell>
                        <TableCell><Tag size="sm" type={topupState(topup).tag}>{topupState(topup).label}</Tag></TableCell>
                        <TableCell>{day(topup.createdAt)}</TableCell>
                        <TableCell>
                          {topup.retryable && !readOnly ? (
                            <div class="table-actions">
                              <Button data-kh-track="topups_panel.retry" size="sm" kind="tertiary" renderIcon={Renew} onClick={() => props.onRetry(retryAmountUsd(topup.amountUsdMicros), [topup.id])}>{tr("Retry")}</Button>
                              <Button data-kh-track="topups_panel.abandon" size="sm" kind="ghost" hasIconOnly renderIcon={TrashCan} iconDescription={tr("Abandon")} tooltipPosition="left" disabled={busy() === topup.id} onClick={() => void abandon(topup)} />
                            </div>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Show>
          </Show>
        </Show>
      </Layer>
    </Show>
  );
}

const reminderKey = "kh-failed-topups-reminder";
const reminderPauseMs = 24 * 3600_000;

/**
 * Small window after sign-in when failed recharges are waiting: amount, the latest attempts, pay now,
 * later, details.
 * Any choice pauses it for 24 hours. It waits for the account (`ready`) and gives way to another
 * window (`otherWindow`), to open on a later visit instead of on top of it.
 */
export function FailedTopupsReminder(props: {
  ready: boolean;
  otherWindow: () => boolean;
  onPayNow: (amountUsd: string, topupIds: string[]) => void;
  onDetails: () => void;
}) {
  const [summary, setSummary] = createSignal<{ count: number; amountUsdMicros: number; ids: string[]; latest: ListedTopup[] } | null>(null);
  const [open, setOpen] = createSignal(false);

  onMount(() => {
    if (hasDashImpersonationSession()) return;
    // Not on top of a checkout recharge or a recharge that just came back from the payment page.
    const params = new URLSearchParams(window.location.search);
    if (["checkout_amount", "topup", "invoice_id", "invoice", "reference", "transaction_uuid"].some((key) => params.has(key))) return;
    const pausedUntil = Number(window.localStorage.getItem(reminderKey) || 0);
    if (pausedUntil > Date.now()) return;
    dashTopups<TopupList>("/list").then((result) => {
      if (!result.failed.count) return;
      const retryable = result.topups.filter((topup) => topup.retryable);
      // Newest first, as the server returns them; a row without its date or amount is left out.
      const latest = retryable.filter((topup) => Number.isFinite(topup.amountUsdMicros) && !Number.isNaN(Date.parse(topup.createdAt))).slice(0, 3);
      setSummary({ ...result.failed, ids: retryable.map((topup) => topup.id), latest });
    }).catch(() => undefined);
  });

  let decided = false;
  createEffect(on([() => props.ready, summary], () => {
    if (decided || !props.ready || !summary()) return;
    decided = true;
    if (!props.otherWindow()) setOpen(true);
  }));

  const pause = () => {
    window.localStorage.setItem(reminderKey, String(Date.now() + reminderPauseMs));
    setOpen(false);
  };

  return (
    <Show when={summary()}>
      <ComposedModal data-kh-track="failed_topups_reminder.credit_top_up_failed" open={open()} onClose={pause} size="xs" class="topup-reminder">
        <ModalHeader title={summary()!.count === 1 ? tr("Your credit top-up failed") : tr("Your credit top-ups failed")} closeModal={pause} />
        <ModalBody>
          <p>{tr("{v0} was not added to your balance.", { v0: usd(summary()!.amountUsdMicros) })}</p>
          <Show when={summary()!.latest.length}>
            <ul class="topup-reminder__list">
              {summary()!.latest.map((topup) => (
                <li>
                  <span class="topup-reminder__date">{day(topup.createdAt)}</span>
                  <span class="topup-reminder__method">{methodLabel[topup.method]}</span>
                  <span class="topup-reminder__amount">{usd(topup.amountUsdMicros)}</span>
                </li>
              ))}
            </ul>
          </Show>
          <div class="topup-reminder__end">
            <Show when={summary()!.latest.length && summary()!.count > summary()!.latest.length}>
              <span class="topup-reminder__more">{tr("and {v0} more", { v0: String(summary()!.count - summary()!.latest.length) })}</span>
            </Show>
            <Button data-kh-track="failed_topups_reminder.view_details" kind="ghost" size="sm" class="topup-reminder__details" onClick={() => { pause(); props.onDetails(); }}>{tr("View details")}</Button>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button data-kh-track="failed_topups_reminder.later" kind="secondary" onClick={pause}>{tr("Later")}</Button>
          <Button data-kh-track="failed_topups_reminder.pay_now" data-modal-primary-focus onClick={() => { pause(); props.onPayNow(retryAmountUsd(summary()!.amountUsdMicros), summary()!.ids); }}>{tr("Pay now")}</Button>
        </ModalFooter>
      </ComposedModal>
    </Show>
  );
}
