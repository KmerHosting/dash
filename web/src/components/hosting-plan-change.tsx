import { createSignal, createEffect, on } from "solid-js";
import { Button, Column, Grid, InlineNotification, Select, SelectItem, Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow, Tile } from "@/carbon";
import { dashProduct, DashAuthError } from "@/lib/dash-auth-api";
import { useConfirm } from "@/lib/confirm";
import { createPaidActions, payLabel, type PaidAction } from "@/lib/paid-action";
import { countUpgrade, type Need } from "@/lib/hosting-advice";
import { tr } from "@/lib/ui-i18n";
import { SectionSkeleton } from "@/components/loading-skeletons";

export type PlanChangeNotice = { kind: "error" | "info" | "success" | "warning"; title: string; subtitle?: string };

export type PlanChangeOption = { code: string; name: string; monthly_price_micros: number; sort_order?: number };

type Usage = { diskUsedMb: number | null; diskLimitMb: number | null; inodesUsed: number | null; inodesLimit: number | null };
type Blocker = { resource: "disk" | "inodes"; used: number; limit: number };
type DowngradeQuote = {
  mode: "immediate";
  refundMicros: number;
  chargeMicros: number;
  effectiveAt: string;
  nextPeriodAmountMicros: number;
  billingMonths?: number;
  usage: Usage;
  fits: boolean;
};
type UpgradeQuote = { estimatedChargeMicros: number; remainingPaidMonthsEquivalent?: number; nextPeriodAmountMicros: number; billingMonths: number };

function usd(micros: unknown) {
  const amount = Number(micros || 0) / 1_000_000;
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number.isFinite(amount) ? amount : 0);
}

function gb(mb: number | null | undefined) {
  return mb == null ? "—" : `${(mb / 1024).toFixed(mb >= 1024 ? 1 : 2)} GB`;
}

function blockerText(blocker: Blocker) {
  return blocker.resource === "disk"
    ? tr("Disk usage is {v0}, above the {v1} of the target plan.", { v0: gb(blocker.used), v1: gb(blocker.limit) })
    : tr("File count is {v0}, above the {v1} file limit of the target plan.", { v0: blocker.used.toLocaleString("en-US"), v1: blocker.limit.toLocaleString("en-US") });
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : tr("Try again in a moment.");
}

/** Upgrade of a hosting service. The Shared and Reseller pages build it again after a top-up. */
export function hostingUpgrade(input: {
  view: "shared-hosting" | "reseller-hosting";
  service: { id: string; current_plan_code: string; support_level?: string };
  planCode: string;
  /** Shared Hosting only. */
  support?: string;
  amountMicros?: number;
  /** What the customer was missing, for the statistics. */
  need?: string;
}): PaidAction {
  const body = { serviceId: input.service.id, targetPlanCode: input.planCode, ...(input.support ? { targetSupportLevel: input.support } : {}) };
  return {
    kind: "hosting-upgrade",
    target: input.service.id,
    params: { planCode: input.planCode, support: input.support ?? "", need: input.need ?? "" },
    state: () => `${input.service.current_plan_code}:${input.service.support_level ?? ""}`,
    amountMicros: input.amountMicros ?? 0,
    price: async () => (await dashProduct<UpgradeQuote>("hosting", "management", "/upgrade/quote", body)).estimatedChargeMicros,
    returnPath: `/?view=${input.view}&service=${input.service.id}`,
    send: (idempotencyKey) => dashProduct("hosting", "management", "/upgrade", { ...body, idempotencyKey }),
    busy: "upgrade",
    success: { title: tr("Hosting plan upgraded") },
    failure: tr("Unable to upgrade"),
    ended: (outcome) => countUpgrade((input.need || undefined) as Need | undefined, "plan", outcome, input.planCode),
  };
}

// Plan change card for a hosting service. Shared Hosting keeps its own Upgrade card; this one adds
// Downgrade for Shared and Reseller services and Upgrade for Reseller services.
export function HostingPlanChangeCard(props: {
  mode: "upgrade" | "downgrade";
  serviceId: string;
  currentPlanCode: string;
  /** Plans of the same panel and family; the card keeps only the ones above or below the current plan. */
  options: PlanChangeOption[];
  /** Shared Hosting only: whether Managed support can be chosen. Omitted for Reseller (always Unmanaged). */
  supportLevels?: { managedMarkupPercent: number };
  currentSupport?: string;
  blocked?: boolean;
  onNotice: (notice: PlanChangeNotice) => void;
  onChanged: () => Promise<void> | void;
}) {
  
  const confirm = useConfirm();
  const current = () => props.options.find((plan) => plan.code === props.currentPlanCode);
  const currentOrder = () => Number(current()?.sort_order || 0);
  const candidates = () => props.options
    .filter((plan) => plan.code !== props.currentPlanCode || (props.mode === "downgrade" && props.currentSupport === "managed"))
    .filter((plan) => props.mode === "upgrade"
      ? Number(plan.sort_order || 0) > currentOrder()
      : Number(plan.sort_order || 0) <= currentOrder() && Number(plan.monthly_price_micros) > 0)
    .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  const [target, setTarget] = createSignal("");
  const [support, setSupport] = createSignal(props.currentSupport === "managed" && props.mode === "upgrade" ? "managed" : "unmanaged");
  const [busy, setBusy] = createSignal("");
  const [downQuote, setDownQuote] = createSignal<DowngradeQuote | null>(null);
  const [upQuote, setUpQuote] = createSignal<UpgradeQuote | null>(null);
  const paid = createPaidActions({ setBusy: (key) => setBusy(key && "apply"), setNotice: (notice) => { if (notice) props.onNotice(notice); }, reload: async () => { reset(); await props.onChanged(); } });
  const [blockers, setBlockers] = createSignal<Blocker[]>([]);
  const [blockedUsage, setBlockedUsage] = createSignal<Usage | null>(null);

  const targetCode = () => candidates().some((plan) => plan.code === target()) ? target() : (props.mode === "downgrade" ? candidates()[candidates().length - 1] : candidates()[0])?.code || "";
  const reset = () => { setDownQuote(null); setUpQuote(null); setBlockers([]); setBlockedUsage(null); };
  const body = () => ({
    serviceId: props.serviceId,
    targetPlanCode: targetCode(),
    ...(props.supportLevels ? { targetSupportLevel: support() } : {}),
  });

  const quote = async () => {
    setBusy("quote");
    reset();
    try {
      if (props.mode === "downgrade") setDownQuote(await dashProduct<DowngradeQuote>("hosting", "management", "/downgrade/quote", body()));
      else setUpQuote(await dashProduct<UpgradeQuote>("hosting", "management", "/upgrade/quote", body()));
    } catch (error) {
      if (error instanceof DashAuthError && error.code === "downgrade_usage_exceeds_target") {
        setBlockers(Array.isArray(error.details?.blockers) ? error.details.blockers as Blocker[] : []);
        setBlockedUsage((error.details?.usage as Usage) || null);
      } else {
        props.onNotice({ kind: "error", title: props.mode === "downgrade" ? tr("Unable to quote this downgrade") : tr("Unable to quote this upgrade"), subtitle: errorText(error) });
      }
    } finally {
      setBusy("");
    }
  };

  const apply = async () => {
    const target = candidates().find((plan) => plan.code === targetCode());
    const confirmed = await confirm(props.mode === "downgrade"
      ? {
          title: tr("Downgrade to {v0}?", { v0: target?.name || targetCode() }),
          body: <p>{tr("The change applies immediately and nothing is refunded. From the next renewal you pay {v0}.", { v0: usd(downQuote()?.nextPeriodAmountMicros) })}</p>,
          acknowledge: tr("I understand that the downgrade applies now and that no refund is given."),
          confirmLabel: tr("Downgrade now"),
          danger: true,
        }
      : {
          title: tr("Upgrade to {v0}?", { v0: target?.name || targetCode() }),
          amount: usd(upQuote()?.estimatedChargeMicros),
          acknowledge: tr("I understand that this charge is taken from my balance now and cannot be undone."),
          confirmLabel: payLabel(usd(upQuote()?.estimatedChargeMicros)),
        });
    if (!confirmed) return;
    if (props.mode === "upgrade") {
      await paid.pay(hostingUpgrade({
        view: props.supportLevels ? "shared-hosting" : "reseller-hosting",
        service: { id: props.serviceId, current_plan_code: props.currentPlanCode, support_level: props.currentSupport },
        planCode: targetCode(),
        support: props.supportLevels ? support() : undefined,
        amountMicros: upQuote()?.estimatedChargeMicros,
      }));
      return;
    }
    setBusy("apply");
    try {
      await dashProduct("hosting", "management", "/downgrade", { ...body(), idempotencyKey: crypto.randomUUID() });
      reset();
      props.onNotice({ kind: "success", title: tr("Hosting plan downgraded") });
      await props.onChanged();
    } catch (error) {
      props.onNotice({ kind: "error", title: tr("Unable to downgrade"), subtitle: errorText(error) });
    } finally {
      setBusy("");
    }
  };

  

  return <>{(!candidates().length) ? (null) : ((
    <Tile>
      <h3>{props.mode === "downgrade" ? tr("Downgrade") : tr("Upgrade")}</h3>
      <p class="table-secondary">
        {props.mode === "downgrade"
          ? tr("A downgrade applies immediately and nothing is refunded. You pay the lower price from the next renewal. Your current usage must fit the new plan.")
          : tr("Upgrades stay within the same panel and workload family. The charge is prorated for paid time remaining.")}
      </p>
      <Grid>
        <Column sm={4} md={3} lg={6}>
          <Select data-kh-track="hosting_plan_change.target_plan" id={`hosting-${props.mode}-plan-${props.serviceId}`} labelText={tr("Target plan")} value={targetCode()} onChange={(event) => { setTarget(event.target.value); reset(); }}>
            {candidates().map((plan) => <SelectItem value={plan.code} text={`${plan.name} (${usd(plan.monthly_price_micros)}/mo)`} />)}
          </Select>
        </Column>
        {props.supportLevels ? (
          <Column sm={4} md={3} lg={5}>
            <Select data-kh-track="hosting_plan_change.support" id={`hosting-${props.mode}-support-${props.serviceId}`} labelText={tr("Support")} value={support()} onChange={(event) => { setSupport(event.target.value); reset(); }}>
              <SelectItem value="unmanaged" text={tr("Unmanaged")} disabled={props.mode === "upgrade" && props.currentSupport === "managed"} />
              <SelectItem value="managed" text={`Managed (+${props.supportLevels.managedMarkupPercent}%)`} disabled={props.mode === "downgrade"} />
            </Select>
          </Column>
        ) : null}
        <Column sm={4} md={2} lg={5}>
          <Button data-kh-track="hosting_plan_change.check_downgrade" kind="secondary" size="sm" disabled={!targetCode() || busy() === "quote" || Boolean(props.blocked)} onClick={() => void quote()}>
            {busy() === "quote" ? tr("Calculating…") : props.mode === "downgrade" ? tr("Check downgrade") : tr("Calculate upgrade")}
          </Button>
        </Column>
      </Grid>

      {blockers().length ? (
        <InlineNotification
          kind="warning"
          lowContrast
          hideCloseButton
          title={tr("Your usage does not fit this plan yet")}
          subtitle={[...blockers().map(blockerText), tr("Free up space and check again.")].join(" ")}
        />
      ) : null}
      {blockers().length && blockedUsage() ? (
        <p class="table-secondary">{tr("Current usage: {v0} of {v1}.", { v0: gb(blockedUsage()!.diskUsedMb), v1: gb(blockedUsage()!.diskLimitMb) })}</p>
      ) : null}

      {downQuote() ? (
        <>
          <div class="body-copy">
            <p><strong>{tr("Charge now:")}</strong> {usd(downQuote()!.chargeMicros)}</p>
            <p><strong>{tr("Refund:")}</strong> {usd(downQuote()!.refundMicros)}</p>
            <p><strong>{tr("Applies:")}</strong> {tr("Immediately")}</p>
            <p><strong>{tr("Next renewal:")}</strong> {usd(downQuote()!.nextPeriodAmountMicros)}{downQuote()!.billingMonths ? ` / ${downQuote()!.billingMonths} ${downQuote()!.billingMonths === 1 ? tr("month") : tr("months")}` : ""}</p>
            <p><strong>{tr("Current usage:")}</strong> {gb(downQuote()!.usage.diskUsedMb)} / {gb(downQuote()!.usage.diskLimitMb)}</p>
          </div>
          <Button data-kh-track="hosting_plan_change.downgrade_now" size="sm" kind="danger" disabled={busy() === "apply"} onClick={() => void apply()}>
            {busy() === "apply" ? tr("Downgrading…") : tr("Downgrade now")}
          </Button>
        </>
      ) : null}
      {upQuote() ? (
        <>
          <div class="body-copy">
            <p><strong>{tr("Charge now:")}</strong> {usd(upQuote()!.estimatedChargeMicros)}</p>
            <p><strong>{tr("Next renewal:")}</strong> {usd(upQuote()!.nextPeriodAmountMicros)} / {upQuote()!.billingMonths} {upQuote()!.billingMonths === 1 ? tr("month") : tr("months")}</p>
          </div>
          <Button data-kh-track="hosting_plan_change.upgrade_now" size="sm" disabled={busy() === "apply"} onClick={() => void apply()}>
            {busy() === "apply" ? tr("Upgrading…") : tr("Upgrade now")}
          </Button>
        </>
      ) : null}
    </Tile>
  ))}</>;
}

type HostingInvoice = {
  id: string;
  kind: string;
  description: string;
  amountMicros: number;
  currency: string;
  balanceAfterMicros: number | null;
  serviceId: string | null;
  serviceName: string | null;
  reference: string | null;
  createdAt: string;
};

function invoiceDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

// Charges and refunds of the customer's hosting services; refunds are negative amounts.
export function HostingInvoicesCard(props: { serviceId?: string; refreshKey?: unknown }) {
  
  const [invoices, setInvoices] = createSignal<HostingInvoice[]>([]);
  const [cursor, setCursor] = createSignal<string | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [more, setMore] = createSignal(false);
  const [error, setError] = createSignal("");

  const load = async (before?: string) => {
    if (before) setMore(true); else setLoading(true);
    setError("");
    try {
      const result = await dashProduct<{ invoices?: HostingInvoice[]; nextCursor?: string | null }>("hosting", "api", "/service/invoices", {
        ...(props.serviceId ? { serviceId: props.serviceId } : {}),
        limit: 25,
        ...(before ? { before } : {}),
      });
      setInvoices((current) => (before ? [...current, ...(result.invoices || [])] : result.invoices || []));
      setCursor(result.nextCursor || null);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setLoading(false);
      setMore(false);
    }
  };

  // eslint-disable-next-line react-hooks/set-state-in-effect
  createEffect(on([() => load, () => props.refreshKey], () => { void load(); }));

  return (
    <Tile>
      <h3>{tr("Invoices")}</h3>
      {loading() ? <SectionSkeleton table={{ columns: 4 }} /> : error() ? <p class="table-secondary" role="alert">{error()}</p> : invoices().length ? (
        <>
          <TableContainer>
            <Table size="sm">
              <TableHead>
                <TableRow>
                  <TableHeader>{tr("Date")}</TableHeader>
                  <TableHeader>{tr("Description")}</TableHeader>
                  <TableHeader>{tr("Amount")}</TableHeader>
                  <TableHeader>{tr("Balance")}</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {invoices().map((invoice) => (
                  <TableRow>
                    <TableCell>{invoiceDate(invoice.createdAt)}</TableCell>
                    <TableCell><strong>{invoice.description}</strong>{invoice.serviceName && !props.serviceId ? <span class="table-secondary">{invoice.serviceName}</span> : null}</TableCell>
                    <TableCell>{invoice.amountMicros < 0 ? `-${usd(Math.abs(invoice.amountMicros))}` : usd(invoice.amountMicros)}</TableCell>
                    <TableCell>{invoice.balanceAfterMicros == null ? "—" : usd(invoice.balanceAfterMicros)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          {cursor() ? <Button data-kh-track="hosting_invoices.show_more" kind="ghost" size="sm" disabled={more()} onClick={() => void load(cursor()!)}>{more() ? tr("Loading…") : tr("Show more")}</Button> : null}
        </>
      ) : <p class="table-secondary">{tr("No hosting invoices yet.")}</p>}
    </Tile>
  );
}
