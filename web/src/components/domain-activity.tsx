import { createSignal, onMount, onCleanup } from "solid-js";
import {
  Button, InlineNotification, Tab, TabList, TabPanel, TabPanels, Table, TableBody, TableCell,
  TableContainer, TableHead, TableHeader, TableRow, Tabs, Tag, Tile,
} from "@/carbon";
import { Renew } from "@/carbon/icons";
import { dashProduct } from "@/lib/dash-auth-api";
import { tr } from "@/lib/ui-i18n";
import { SectionSkeleton } from "@/components/loading-skeletons";

// "Orders and invoices" and "Notifications" of the Domain account, read from the Domain API
// through the product gateway. Loaded when the workspace shows, notifications on first open.

type Order = { id: string; order_number: string; type: string; domain_name: string; status: string; price_usd: number; created_at: string | null; failure_message?: string | null };
type Invoice = { id: string; invoice_number: string; issued_at: string | null; amount_usd: number; status: string; domain_orders: { domain_name: string; type: string; order_number: string } | null };
type DomainNotice = { id: string; title: string; message: string; read_at: string | null; created_at: string | null };
type Payment = { status: string; paid_at: string | null };

const usd = (value: unknown) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(value) || 0);
const day = (value: string | null) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(undefined, { dateStyle: "medium" }) : "—";
};
const words = (value: unknown) => {
  const text = String(value || "").replaceAll("_", " ").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "—";
};
const tagType = (status: string) => {
  const value = status.toLowerCase();
  return ["completed", "paid", "active", "issued"].includes(value) ? "green" : ["failed", "cancelled", "expired"].includes(value) ? "red" : ["pending", "processing", "queued"].includes(value) ? "purple" : "gray";
};
const message = (error: unknown) => (error instanceof Error ? error.message : tr("Try again in a moment."));

export function DomainActivity() {
  
  const [orders, setOrders] = createSignal<Order[] | null>(null);
  const [invoices, setInvoices] = createSignal<Invoice[]>([]);
  const [ordersError, setOrdersError] = createSignal("");
  const [loadingOrders, setLoadingOrders] = createSignal(false);
  const [notices, setNotices] = createSignal<DomainNotice[] | null>(null);
  const [noticesError, setNoticesError] = createSignal("");
  const [loadingNotices, setLoadingNotices] = createSignal(false);
  const [payments, setPayments] = createSignal<Record<string, Payment | "loading">>({});
  const [marking, setMarking] = createSignal(false);

  const loadOrders = async () => {
    setLoadingOrders(true);
    setOrdersError("");
    try {
      const [orderResult, invoiceResult] = await Promise.all([
        dashProduct<{ orders: Order[] }>("domain", "api", "/orders", {}, { method: "GET" }),
        dashProduct<{ invoices: Invoice[] }>("domain", "api", "/invoices", {}, { method: "GET" }),
      ]);
      setOrders(orderResult.orders || []);
      setInvoices(invoiceResult.invoices || []);
    } catch (error) {
      setOrdersError(message(error));
    } finally {
      setLoadingOrders(false);
    }
  };

  const loadNotices = async () => {
    setLoadingNotices(true);
    setNoticesError("");
    try {
      const result = await dashProduct<{ notifications: DomainNotice[] }>("domain", "api", "/notifications", {}, { method: "GET" });
      setNotices(result.notifications || []);
    } catch (error) {
      setNoticesError(message(error));
    } finally {
      setLoadingNotices(false);
    }
  };

  onMount(() => {
    let cancelled = false;
    Promise.all([
      dashProduct<{ orders: Order[] }>("domain", "api", "/orders", {}, { method: "GET" }),
      dashProduct<{ invoices: Invoice[] }>("domain", "api", "/invoices", {}, { method: "GET" }),
    ])
      .then(([orderResult, invoiceResult]) => {
        if (cancelled) return;
        setOrders(orderResult.orders || []);
        setInvoices(invoiceResult.invoices || []);
      })
      .catch((error) => { if (!cancelled) setOrdersError(message(error)); });
    onCleanup(() => { cancelled = true; });
  });

  const checkPayment = async (orderId: string) => {
    setPayments((current) => ({ ...current, [orderId]: "loading" }));
    try {
      const result = await dashProduct<{ payment: Payment }>("domain", "api", `/payments/${orderId}/status`, {}, { method: "GET" });
      setPayments((current) => ({ ...current, [orderId]: result.payment }));
    } catch (error) {
      setPayments((current) => { const next = { ...current }; delete next[orderId]; return next; });
      setOrdersError(message(error));
    }
  };

  // The Domain API marks one notification at a time, so "mark all" sends one request per unread item.
  const markRead = async (ids: string[]) => {
    setMarking(true);
    await Promise.allSettled(ids.map((id) => dashProduct("domain", "api", `/notifications/${id}/read`, {}, { method: "PUT" })));
    await loadNotices();
    setMarking(false);
  };

  const unread = () => (notices() || []).filter((item) => !item.read_at);

  return (
    <Tile class="domain-activity">
      <div class="section-heading"><div><h3>{tr("Orders and invoices")}</h3></div></div>
      <Tabs onChange={({ selectedIndex }) => { if (selectedIndex === 1 && notices() === null && !loadingNotices()) void loadNotices(); }}>
        <TabList aria-label={tr("Orders and invoices")} contained={false}>
          <Tab data-kh-track="domain_activity.orders_invoices">{tr("Orders and invoices")}</Tab>
          <Tab data-kh-track="domain_activity.notifications">{tr("Notifications")}</Tab>
        </TabList>
        <TabPanels>
          <TabPanel>
            <div class="table-actions">
              <Button data-kh-track="domain_activity.refresh" kind="ghost" size="sm" renderIcon={Renew} disabled={loadingOrders()} onClick={() => void loadOrders()}>{tr("Refresh")}</Button>
            </div>
            {orders() === null && !ordersError() ? <SectionSkeleton table={{ columns: 5 }} /> : null}
            {ordersError() ? <InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load orders and invoices")} subtitle={ordersError()} /> : null}
            {orders() && !orders()!.length ? <p class="table-secondary">{tr("No domain orders yet.")}</p> : null}
            {orders()?.length ? (
              <TableContainer title={tr("Orders")}>
                <Table size="sm">
                  <TableHead>
                    <TableRow>
                      <TableHeader>{tr("Order")}</TableHeader>
                      <TableHeader>{tr("Domain")}</TableHeader>
                      <TableHeader>{tr("Operation")}</TableHeader>
                      <TableHeader>{tr("Amount")}</TableHeader>
                      <TableHeader>{tr("Status")}</TableHeader>
                      <TableHeader>{tr("Date")}</TableHeader>
                      <TableHeader>{tr("Payment")}</TableHeader>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {orders()!.map((order) => {
                      const payment = payments()[order.id];
                      return (
                        <TableRow>
                          <TableCell>{order.order_number || "—"}</TableCell>
                          <TableCell>{order.domain_name}</TableCell>
                          <TableCell>{words(order.type)}</TableCell>
                          <TableCell>{usd(order.price_usd)}</TableCell>
                          <TableCell><Tag class="kh-dot" size="sm" type={tagType(order.status)}>{words(order.status)}</Tag></TableCell>
                          <TableCell>{day(order.created_at)}</TableCell>
                          <TableCell>
                            {payment && payment !== "loading"
                              ? <Tag class="kh-dot" size="sm" type={tagType(payment.status)}>{words(payment.status)}</Tag>
                              : <Button data-kh-track="domain_activity.check_payment" kind="ghost" size="sm" disabled={payment === "loading"} onClick={() => void checkPayment(order.id)}>{tr("Check payment")}</Button>}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : null}
            {orders() && invoices().length ? (
              <TableContainer title={tr("Invoices")}>
                <Table size="sm">
                  <TableHead>
                    <TableRow>
                      <TableHeader>{tr("Invoice")}</TableHeader>
                      <TableHeader>{tr("Domain")}</TableHeader>
                      <TableHeader>{tr("Amount")}</TableHeader>
                      <TableHeader>{tr("Status")}</TableHeader>
                      <TableHeader>{tr("Date")}</TableHeader>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {invoices().map((invoice) => (
                      <TableRow>
                        <TableCell>{invoice.invoice_number || "—"}</TableCell>
                        <TableCell>{invoice.domain_orders?.domain_name || "—"}</TableCell>
                        <TableCell>{usd(invoice.amount_usd)}</TableCell>
                        <TableCell><Tag size="sm" type={tagType(invoice.status)}>{words(invoice.status)}</Tag></TableCell>
                        <TableCell>{day(invoice.issued_at)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : orders()?.length ? <p class="table-secondary">{tr("No invoices yet.")}</p> : null}
          </TabPanel>
          <TabPanel>
            <div class="table-actions">
              <Button data-kh-track="domain_activity.refresh_2" kind="ghost" size="sm" renderIcon={Renew} disabled={loadingNotices()} onClick={() => void loadNotices()}>{tr("Refresh")}</Button>
              <Button data-kh-track="domain_activity.mark_all_as_read" kind="tertiary" size="sm" disabled={!unread().length || marking()} onClick={() => void markRead(unread().map((item) => item.id))}>{tr("Mark all as read")}</Button>
            </div>
            {loadingNotices() && notices() === null ? <SectionSkeleton lines={3} /> : null}
            {noticesError() ? <InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load notifications")} subtitle={noticesError()} /> : null}
            {notices() && !notices()!.length ? <p class="table-secondary">{tr("No domain notifications.")}</p> : null}
            {(notices() || []).map((item) => (
              <div class="domain-activity__notice">
                <div>
                  <strong>{item.title}</strong> {item.read_at ? null : <Tag size="sm" type="blue">{tr("Unread")}</Tag>}
                  <p class="table-secondary">{item.message}</p>
                  <p class="table-secondary">{day(item.created_at)}</p>
                </div>
                {item.read_at ? null : <Button data-kh-track="domain_activity.mark_as_read" kind="ghost" size="sm" disabled={marking()} onClick={() => void markRead([item.id])}>{tr("Mark as read")}</Button>}
              </div>
            ))}
          </TabPanel>
        </TabPanels>
      </Tabs>
    </Tile>
  );
}
