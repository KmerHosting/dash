import { createSignal, createMemo, on, onMount, onCleanup } from "solid-js";
import { createNoticeToast } from "@/lib/notifications";
import {
  Button,
  ComposedModal,
  DataTableSkeleton,
  InlineNotification,
  Layer,
  ModalBody,
  ModalFooter,
  ModalHeader,
  SkeletonText,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  Tile,
  Toggle,
} from "@/carbon";
import { Renew } from "@/carbon/icons";
import { dashRenewals, DashAuthError } from "@/lib/dash-auth-api";
import { currentDashCopy } from "@/lib/dash-i18n";
import { tr, trObject } from "@/lib/ui-i18n";

export type RenewalSource = "hosting" | "domain" | "email" | "lxc";

export type RenewalItem = {
  key: string;
  source: RenewalSource;
  serviceId: string;
  serviceType: string;
  name: string;
  plan: string | null;
  status: string;
  renewsAt: string | null;
  autoRenew: boolean;
  canToggle: boolean;
  toggleBlockedReason: string | null;
  renewalPriceUsd: number | null;
  billingPeriod: string | null;
  billingMonths?: number;
};

type RenewalSummary = {
  items: RenewalItem[];
  summary: {
    total: number;
    enabled: number;
    disabled: number;
    next30Days: number;
  };
};

// Labels for this page (the shared copy used before had unrelated KVM wording).
const RENEWALS_COPY = {
  en: {
    total: "Services", totalHint: "With a renewal date",
    on: "Auto-renew on", onHint: "Renew automatically from credit",
    off: "Auto-renew off", offHint: "End at the renewal date",
    soon: "Due in 30 days", soonHint: "Renewing soon",
    title: "Automatic renewal", description: "Choose which services renew automatically from your account credit.",
    service: "Service", type: "Type", status: "Status", renews: "Renews on", price: "Renewal price", period: "Period", auto: "Automatic renewal",
    toggleOn: "On", toggleOff: "Off", enabled: "Automatic renewal turned on", disabled: "Automatic renewal turned off", empty: "No services with a renewal date yet.",
  },
  fr: {
    total: "Services", totalHint: "Avec une date de renouvellement",
    on: "Renouvellement auto activé", onHint: "Renouvelés depuis le crédit",
    off: "Renouvellement auto désactivé", offHint: "Se terminent à l’échéance",
    soon: "Sous 30 jours", soonHint: "Renouvellement proche",
    title: "Renouvellement automatique", description: "Choisissez les services renouvelés automatiquement depuis le crédit de votre compte.",
    service: "Service", type: "Type", status: "Statut", renews: "Renouvellement le", price: "Prix du renouvellement", period: "Période", auto: "Renouvellement automatique",
    toggleOn: "Activé", toggleOff: "Désactivé", enabled: "Renouvellement automatique activé", disabled: "Renouvellement automatique désactivé", empty: "Aucun service avec une date de renouvellement pour le moment.",
  },
};

async function fetchRenewalSummary() {
  return dashRenewals<RenewalSummary>("/summary");
}

function money(value: number | null) {
  if (value === null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

function date(value: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleDateString();
}

function sourceLabel(source: RenewalSource, serviceType: string) {
  if (source === "domain") return "Domains";
  if (source === "email") return tr("Email Hosting");
  if (source === "lxc") return tr("LXC VPS");
  if (serviceType === "shared_hosting") return tr("Shared Hosting");
  if (serviceType === "kvm_vps") return tr("KVM VPS");
  return "Hosting";
}

function statusType(status: string) {
  const normalized = status.toLowerCase();
  if (["active", "running", "paid"].includes(normalized)) return "green" as const;
  if (["suspended", "expired", "cancelled", "terminated", "deleted"].includes(normalized)) return "red" as const;
  if (["pending", "provisioning", "deploying", "cancellation_scheduled", "past_due"].includes(normalized)) return "warm-gray" as const;
  return "gray" as const;
}

function displayStatus(status: string) {
  return status.replaceAll("_", " ").replace(/^./, (character) => character.toUpperCase());
}

function disableCopy(item: RenewalItem) {
  if (item.source === "lxc") {
    const renewalTime = item.renewsAt ? new Date(item.renewsAt).getTime() : Number.NaN;
    if (Number.isFinite(renewalTime) && renewalTime <= Date.now()) {
      return `${item.name} is already at or past its renewal date. Turning off auto-renew follows the LXC cancellation lifecycle and may stop the server on the next billing pass.`;
    }
    return `${item.name} stays online until ${date(item.renewsAt)}. At the end of the paid period, the LXC subscription follows its normal cancellation lifecycle.`;
  }
  return `Automatic billing for ${item.name} will stop. This action does not immediately delete the current paid service; the applicable service lifecycle still applies at expiry.`;
}

export function Renewals() {
  
  const __dashCopy = currentDashCopy;
  const r = () => __dashCopy().locale === "fr" ? RENEWALS_COPY.fr : trObject(RENEWALS_COPY.en);
  const ui = () => __dashCopy().copy.strings;
  const [data, setData] = createSignal<RenewalSummary | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [savingKey, setSavingKey] = createSignal<string | null>(null);
  const [confirmDisable, setConfirmDisable] = createSignal<RenewalItem | null>(null);
  const [notice, setNotice] = createSignal<{ kind: "success" | "error" | "warning"; title: string; subtitle?: string } | null>(null);
  createNoticeToast(notice, () => setNotice(null));

  const load = async () => {
    try {
      setData(await fetchRenewalSummary());
    } catch (error) {
      setNotice({
        kind: "error",
        title: `${__dashCopy().copy.renewal}: ${__dashCopy().copy.noData}`,
        subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment."),
      });
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    let active = true;
    void fetchRenewalSummary()
      .then((result) => {
        if (!active) return;
        setData(result);
        setLoading(false);
      })
      .catch((error) => {
        if (!active) return;
        setNotice({
          kind: "error",
          title: `${__dashCopy().copy.renewal}: ${__dashCopy().copy.noData}`,
          subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment."),
        });
        setLoading(false);
      });
    onCleanup(() => { active = false; });
  });

  const sorted = createMemo(() => [...(data()?.items || [])].sort((left, right) => {
    if (!left.renewsAt && !right.renewsAt) return left.name.localeCompare(right.name);
    if (!left.renewsAt) return 1;
    if (!right.renewsAt) return -1;
    return new Date(left.renewsAt).getTime() - new Date(right.renewsAt).getTime();
  }));

  const setAutoRenew = async (item: RenewalItem, enabled: boolean) => {
    setSavingKey(item.key);
    setNotice(null);
    try {
      await dashRenewals("/set", { source: item.source, serviceId: item.serviceId, enabled });
      await load();
      setNotice({
        kind: "success",
        title: enabled ? r().enabled : r().disabled,
        subtitle: item.source === "lxc" && !enabled ? tr("The LXC cancellation follows its billing lifecycle.") : item.name,
      });
    } catch (error) {
      setNotice({
        kind: "error",
        title: tr("Unable to update automatic renewal"),
        subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment."),
      });
    } finally {
      setSavingKey(null);
      setConfirmDisable(null);
    }
  };

  const requestToggle = (item: RenewalItem, enabled: boolean) => {
    if (!enabled && item.autoRenew) {
      setConfirmDisable(item);
      return;
    }
    if (enabled && !item.autoRenew) void setAutoRenew(item, true);
  };

  

  return <>{(loading()) ? ((
      <div class="renewals-view" aria-busy="true">
        <div class="renewals-kpis">
          {[0, 1, 2, 3].map((item) => (
            <Tile class="summary-tile">
              <SkeletonText width="45%" />
              <SkeletonText heading width="25%" />
              <SkeletonText width="60%" />
            </Tile>
          ))}
        </div>
        <Layer withBackground class="dash-section renewals-section">
          <DataTableSkeleton columnCount={7} rowCount={6} showHeader showToolbar={false} />
        </Layer>
      </div>
    )) : ((
    <div class="renewals-view">
      
      <div class="renewals-kpis" aria-label={r().title}>
        {[
          { label: r().total, value: data()?.summary.total || 0, hint: r().totalHint },
          { label: r().on, value: data()?.summary.enabled || 0, hint: r().onHint },
          { label: r().off, value: data()?.summary.disabled || 0, hint: r().offHint },
          { label: r().soon, value: data()?.summary.next30Days || 0, hint: r().soonHint },
        ].map((kpi) => (
          <Tile class="summary-tile">
            <span class="summary-tile__label">{kpi.label}</span>
            <strong class="summary-tile__value">{kpi.value}</strong>
            <p class="summary-tile__body">{kpi.hint}</p>
          </Tile>
        ))}
      </div>

      <Layer withBackground class="dash-section renewals-section">
        <div class="section-heading">
          <div><h2>{r().title}</h2><p>{r().description}</p></div>
          <Button data-kh-track="renewals.refresh" kind="ghost" size="sm" renderIcon={Renew} onClick={() => void load()} disabled={Boolean(savingKey())}>{__dashCopy().copy.refresh}</Button>
        </div>

        {sorted().length ? (
          <TableContainer>
              <Table aria-label={r().title}>
              <TableHead><TableRow><TableHeader>{r().service}</TableHeader><TableHeader>{r().type}</TableHeader><TableHeader>{r().status}</TableHeader><TableHeader>{r().renews}</TableHeader><TableHeader>{r().price}</TableHeader><TableHeader>{r().period}</TableHeader><TableHeader>{r().auto}</TableHeader></TableRow></TableHead>
              <TableBody>
                {sorted().map((item) => (
                  <TableRow>
                    <TableCell><strong>{item.name}</strong>{item.plan ? <span class="table-secondary">{item.plan}</span> : null}</TableCell>
                    <TableCell>{sourceLabel(item.source, item.serviceType)}</TableCell>
                    <TableCell><Tag class="kh-dot" size="sm" type={statusType(item.status)}>{displayStatus(item.status)}</Tag></TableCell>
                    <TableCell>{date(item.renewsAt)}</TableCell>
                    <TableCell>{money(item.renewalPriceUsd)}</TableCell>
                    <TableCell>{item.billingPeriod || "—"}</TableCell>
                    <TableCell>
                      <div class="renewal-toggle-cell">
                        <Toggle data-kh-track="renewals.request_toggle"
                          id={`renewal-${item.key.replace(/[^a-zA-Z0-9_-]/g, "-")}`}
                          size="sm"
                          labelText={`${r().auto}: ${item.name}`}
                          labelA={r().toggleOff}
                          labelB={r().toggleOn}
                          toggled={item.autoRenew}
                          disabled={!item.canToggle || savingKey() === item.key}
                          onToggle={(enabled) => requestToggle(item, enabled)}
                        />
                        {!item.canToggle && item.toggleBlockedReason ? <span class="table-secondary">{item.toggleBlockedReason}</span> : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : <InlineNotification kind="info" lowContrast hideCloseButton title={__dashCopy().copy.noData} subtitle={r().empty} />}
      </Layer>

      <ComposedModal data-kh-track="renewals.automatic_renewal" open={Boolean(confirmDisable())} onClose={() => setConfirmDisable(null)} size="sm">
        <ModalHeader label={ui().automaticRenewal} title={ui().turnOffAutoRenew} closeModal={() => setConfirmDisable(null)} />
        <ModalBody>{confirmDisable() ? <p>{disableCopy(confirmDisable()!)}</p> : null}</ModalBody>
        <ModalFooter>
          <Button data-kh-track="renewals.keep_auto_renew" kind="secondary" disabled={Boolean(savingKey())} onClick={() => setConfirmDisable(null)}>{ui().keepAutoRenewOn}</Button>
          <Button data-kh-track="renewals.turning_off_auto_renew" kind="danger" disabled={!confirmDisable() || Boolean(savingKey())} onClick={() => { if (confirmDisable()) void setAutoRenew(confirmDisable()!, false); }}>{savingKey() ? ui().updating : ui().turningOffAutoRenew}</Button>
        </ModalFooter>
      </ComposedModal>
    </div>
  ))}</>;
}
