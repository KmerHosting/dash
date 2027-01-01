import { createSignal, createEffect, on, onCleanup, type JSX } from "solid-js";
import { MetaLine } from "@/components/meta-line";
import { useConfirm } from "@/lib/confirm";
import { createPaidActions, payLabel, type PaidAction } from "@/lib/paid-action";
import { createNoticeToast } from "@/lib/notifications";
import {
  Accordion,
  AccordionItem,
  Button,
  Column,
  ComposedModal,
  Grid,
  InlineNotification,
  Layer,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  StructuredListBody,
  StructuredListCell,
  StructuredListHead,
  StructuredListRow,
  StructuredListWrapper,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Tag,
  TextArea,
  TextInput,
  Tile,
  Toggle,
} from "@/carbon";
import { DashAuthError, dashDomainProvider, dashProduct, dashKvm, isInsufficientCreditError, isInsufficientCreditMessage } from "@/lib/dash-auth-api";
import { CreditRechargeLink } from "@/components/credit-recharge-link";
import { DomainDnsRecords } from "@/components/domain-dns-records";
import { currentDashCopy } from "@/lib/dash-i18n";
import { currentProviderCopy } from "@/lib/provider-service-i18n";
import { tr } from "@/lib/ui-i18n";
import { WorkspaceSkeleton } from "@/components/loading-skeletons";

type Notice = { kind: "error" | "info" | "success" | "warning"; title: string; subtitle?: string; showRecharge?: boolean } | null;

function usd(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

function date(value: string | null | undefined) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleString();
}

function statusType(status: string | null | undefined) {
  const value = String(status || "").toLowerCase();
  if (["active", "running", "registered", "succeeded"].includes(value)) return "green" as const;
  if (["expired", "cancelled", "suspended", "stopped", "failed", "grace2", "redemption"].includes(value)) return "red" as const;
  if (["pending", "queued", "processing", "grace1"].includes(value)) return "warm-gray" as const;
  return "gray" as const;
}

function errorNotice(error: unknown, title: string): Notice {
  const message = error instanceof DashAuthError || error instanceof Error ? error.message : tr("Try again in a moment.");
  return {
    kind: "error",
    title,
    subtitle: message,
    showRecharge: isInsufficientCreditError(error),
  };
}

function PropertyList(props: { rows: Array<[string, JSX.Element]>; label: string }) {
  const copy = currentProviderCopy;
  return (
    <StructuredListWrapper isCondensed aria-label={props.label}>
      <StructuredListHead>
        <StructuredListRow head>
          <StructuredListCell head>{copy().property}</StructuredListCell>
          <StructuredListCell head>{copy().value}</StructuredListCell>
        </StructuredListRow>
      </StructuredListHead>
      <StructuredListBody>
        {props.rows.map(([key, value]) => (
          <StructuredListRow>
            <StructuredListCell>{key}</StructuredListCell>
            <StructuredListCell>{value}</StructuredListCell>
          </StructuredListRow>
        ))}
      </StructuredListBody>
    </StructuredListWrapper>
  );
}

type KvmDetails = {
  service: {
    id: string;
    name: string;
    plan: string | null;
    status: string;
    renewalPriceUsd: number;
    renewalCurrency: string;
    billingMonths: number;
    renewsAt: string | null;
    autoRenew: boolean;
    billingHold: boolean;
    billingHoldReason: string | null;
    cancellationScheduled: boolean;
    cancelAt: string | null;
    suspensionSource: string | null;
  };
  instance: {
    connected: boolean;
    status: string | null;
    hostname: string | null;
    displayName: string | null;
    cpuCores: number | null;
    ramGb: number | null;
    diskGb: number | null;
    osType: string | null;
    dataCenter: string | null;
    region: string | null;
    ipv4: string | null;
    ipv6: string | null;
    createdAt: string | null;
  };
  actions: {
    start: boolean;
    shutdown: boolean;
    restart: boolean;
    stop: boolean;
    cancel: boolean;
    keepService: boolean;
    autoRenew: boolean;
    renew: boolean;
  };
};

export function KvmServiceDetail(props: { serviceId: string }) {
  
  const confirm = useConfirm();
  const __dashCopy = currentDashCopy;
  const p = currentProviderCopy;
  const [details, setDetails] = createSignal<KvmDetails | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [busy, setBusy] = createSignal<string | null>(null);
  const [notice, setNotice] = createSignal<Notice>(null);
  createNoticeToast(notice, () => setNotice(null));

  const load = async () => {
    try {
      const result = await dashKvm<KvmDetails>("/details", { serviceId: props.serviceId });
      setDetails(result);
    } catch (error) {
      setNotice(errorNotice(error, p().unableVps));
    } finally {
      setLoading(false);
    }
  };

  createEffect(on([() => load], () => { void load(); }));

  const run = async (key: string, path: string, body: Record<string, unknown> = {}) => {
    setBusy(key);
    setNotice(null);
    try {
      await dashKvm(path, { serviceId: props.serviceId, ...body });
      setNotice({ kind: "success", title: key === "renew" ? p().renewalAccepted : p().requestAccepted });
      window.setTimeout(() => void load(), 1_500);
    } catch (error) {
      setNotice(errorNotice(error, p().vpsActionFailed));
    } finally {
      setBusy(null);
    }
  };

  
  
  const service = () => (details())!.service, instance = () => (details())!.instance, actions = () => (details())!.actions;

  return <>{(loading()) ? (<WorkspaceSkeleton kpis={4} tabs={0} />) : (!details()) ? (notice() ? <>{<InlineNotification kind={notice()!.kind} lowContrast title={notice()!.title} subtitle={notice()!.subtitle} />}{notice()!.showRecharge ? <CreditRechargeLink /> : null}</> : null) : ((
    <div class="provider-service-detail">
      {notice()?.showRecharge ? <CreditRechargeLink /> : null}
      <Grid fullWidth class="summary-grid">
        <Column sm={4} md={4} lg={4}><Tile class="summary-tile"><span class="summary-tile__label">{__dashCopy().copy.instance}</span><strong class="summary-tile__value">{instance().hostname || service().name}</strong><Tag class="kh-dot" type={statusType(instance().status || service().status)}>{instance().status || service().status}</Tag></Tile></Column>
        <Column sm={4} md={4} lg={4}><Tile class="summary-tile"><span class="summary-tile__label">{__dashCopy().copy.renewal}</span><strong class="summary-tile__value">{usd(service().renewalPriceUsd)}</strong><MetaLine class="summary-tile__body" items={[date(service().renewsAt), `every ${service().billingMonths} month${service().billingMonths === 1 ? "" : "s"}`]} /></Tile></Column>
        <Column sm={4} md={8} lg={8}><Tile class="summary-tile"><span class="summary-tile__label">{__dashCopy().copy.network}</span><strong class="summary-tile__value">{instance().ipv4 || __dashCopy().copy.noData}</strong><p class="summary-tile__body">{instance().ipv6 || __dashCopy().copy.noData}</p></Tile></Column>
      </Grid>

      <Layer withBackground class="dash-section">
        <div class="section-heading"><div><h2>{__dashCopy().copy.power}</h2><p>{p().controlsIntro}</p></div><Button data-kh-track="kvm_service_detail.refresh_3" kind="ghost" size="sm" onClick={() => void load()} disabled={busy() !== null}>{__dashCopy().copy.refresh}</Button></div>
        {!instance().connected ? <InlineNotification kind="warning" lowContrast hideCloseButton title={p().notConnected} subtitle={p().notConnectedIntro} /> : (
          <div class="table-actions">
            <Button data-kh-track="kvm_service_detail.copy_5" size="sm" disabled={!actions().start || busy() !== null} onClick={() => void run("start", "/action", { action: "start" })}>{busy() === "start" ? `${__dashCopy().copy.loading}…` : __dashCopy().copy.start}</Button>
            <Button data-kh-track="kvm_service_detail.copy_6" size="sm" kind="secondary" disabled={!actions().shutdown || busy() !== null} onClick={() => void run("shutdown", "/action", { action: "shutdown" })}>{busy() === "shutdown" ? `${__dashCopy().copy.loading}…` : __dashCopy().copy.shutdown}</Button>
            <Button data-kh-track="kvm_service_detail.copy_7" size="sm" kind="secondary" disabled={!actions().restart || busy() !== null} onClick={() => void run("restart", "/action", { action: "restart" })}>{busy() === "restart" ? `${__dashCopy().copy.loading}…` : __dashCopy().copy.restart}</Button>
            <Button data-kh-track="kvm_service_detail.copy_8" size="sm" kind="danger--tertiary" disabled={!actions().stop || busy() !== null} onClick={() => void run("stop", "/action", { action: "stop" })}>{busy() === "stop" ? `${__dashCopy().copy.loading}…` : __dashCopy().copy.forceStop}</Button>
          </div>
        )}
        <InlineNotification class="service-action-note" kind="info" lowContrast hideCloseButton title={__dashCopy().copy.forceStop} subtitle={p().forceStopIntro} />
      </Layer>

      <Grid fullWidth class="detail-grid">
        <Column sm={4} md={8} lg={10}>
          <Layer withBackground class="dash-section">
            <div class="section-heading"><div><h2>{p().liveDetails}</h2><p>{p().liveDetailsIntro}</p></div></div>
            <PropertyList label={p().vpsDetails} rows={[
              [p().status, <Tag class="kh-dot" type={statusType(instance().status)}>{instance().status || tr("Unknown")}</Tag>],
              [p().hostname, instance().hostname || "—"],
              ["vCPU", instance().cpuCores ?? "—"],
              [p().memory, instance().ramGb == null ? "—" : `${instance().ramGb} GB`],
              [p().storage, instance().diskGb == null ? "—" : `${instance().diskGb} GB`],
              [p().operatingSystem, instance().osType || "—"],
              [p().location, instance().dataCenter || instance().region || "—"],
              ["IPv4", instance().ipv4 || "—"],
              ["IPv6", instance().ipv6 || "—"],
              [p().created, date(instance().createdAt)],
            ]} />
          </Layer>
        </Column>
        <Column sm={4} md={8} lg={6}>
          <Layer withBackground class="dash-section">
            <div class="section-heading"><div><h2>{__dashCopy().copy.billing}</h2><p>{p().billingIntro}</p></div></div>
            <Toggle data-kh-track="kvm_service_detail.auto_renew_toggle" id={`kvm-auto-renew-${props.serviceId}`} labelText={p().autoRenew} labelA={p().off} labelB={p().on} toggled={service().autoRenew} disabled={!actions().autoRenew || busy() !== null} onToggle={(enabled) => void run("auto-renew", "/auto-renew", { enabled })} />
            <MetaLine items={[<>{p().nextCharge}: <strong>{usd(service().renewalPriceUsd)}</strong></>, date(service().renewsAt)]} />
            <div class="table-actions">
                <Button data-kh-track="kvm_service_detail.renew_now_2" size="sm" disabled={!actions().renew || busy() !== null} onClick={async () => {
                const charge = usd(service().renewalPriceUsd);
                const confirmed = await confirm({
                  title: tr("Renew this KVM VPS?"),
                  amount: charge,
                  warning: `${charge} will be charged from your KmerHosting account credit immediately.`,
                  acknowledge: tr("I understand that this charge is taken from my account credit now and cannot be undone."),
                  confirmLabel: `Renew for ${charge}`,
                });
                if (confirmed) void run("renew", "/renew", { idempotencyKey: `kvm-ui:${props.serviceId}:${Date.now()}` });
              }}>{__dashCopy().copy.renewNow}</Button>
              {service().cancellationScheduled ? (
                <Button data-kh-track="kvm_service_detail.keep_service" size="sm" kind="secondary" disabled={busy() !== null} onClick={() => void run("keep-service", "/keep-service")}>{p().keepService}</Button>
              ) : (
                <Button data-kh-track="kvm_service_detail.request_cancellation" size="sm" kind="danger--tertiary" disabled={!actions().cancel || busy() !== null} onClick={() => void run("cancel", "/cancel")}>{p().requestCancellation}</Button>
              )}
            </div>
            {service().cancellationScheduled ? <InlineNotification kind="warning" lowContrast hideCloseButton title={p().cancellationScheduled} subtitle={`${p().cancellationIntro} ${date(service().cancelAt)}.`} /> : null}
          </Layer>
        </Column>
      </Grid>
    </div>
  ))}</>;
}

type DomainDetails = {
  domain: {
    id: string;
    name: string;
    status: string;
    renewsAt: string | null;
    expiresAt: string | null;
    registeredAt: string | null;
    autoRenew: boolean;
    renewalPriceUsd: number | null;
    renewalCurrency: string;
    billingMonths: number;
    billingHold: boolean;
    billingHoldReason: string | null;
    cancellationScheduled: boolean;
    cancelAt: string | null;
    connected: boolean;
    restorePriceUsd: number | null;
  };
  registration: {
    lifecycleStatus: string | null;
    verificationStatus: string | null;
    isPremium: boolean | null;
    registrationDate: string | null;
    expirationDate: string | null;
    eppStatuses: unknown[];
    suspensions: unknown[];
    privacyProtection: Record<string, unknown>;
    nameservers: Record<string, unknown>;
    contacts: Record<string, unknown>;
  } | null;
  actions: Record<string, boolean>;
  renewalJob: { id: string; status: string; errorMessage: string | null } | null;
};

function pretty(value: unknown) {
  return JSON.stringify(value ?? {}, null, 2);
}

/** What the renewal is charged: several years are often cheaper than the yearly price times the years. */
async function renewalPriceUsd(domainName: string, years: number, yearlyUsd: number) {
  if (years === 1) return yearlyUsd;
  // The longest extension that has a price, as the charge reads it: .co.uk before .uk.
  const labels = domainName.toLowerCase().split(".");
  let failure: unknown;
  for (let from = 1; from < labels.length; from += 1) {
    try {
      const price = await dashProduct<{ customerPriceUsd: number }>("domain", "pricing", "/", { tld: `.${labels.slice(from).join(".")}`, operation: "renewal", years });
      if (Number(price.customerPriceUsd) > 0) return Number(price.customerPriceUsd);
    } catch (error) {
      failure = error;
    }
  }
  throw failure ?? new Error(tr("Exact price unavailable. Please try again in a moment."));
}

function renewalConfirmationPhrase(domainName: string, years: number) {
  return years > 1 ? `RENEW ${domainName} FOR ${years} YEARS` : `RENEW ${domainName}`;
}

export function DomainServiceDetail(props: { domainId: string }) {
  
  const p = currentProviderCopy;
  const __dashCopy = currentDashCopy;
  const confirm = useConfirm();
  const [details, setDetails] = createSignal<DomainDetails | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [busy, setBusy] = createSignal<string | null>(null);
  const [notice, setNotice] = createSignal<Notice>(null);
  createNoticeToast(notice, () => setNotice(null));
  const [years, setYears] = createSignal("1");
  const [confirmRenewal, setConfirmRenewal] = createSignal(false);
  const [renewalPrice, setRenewalPrice] = createSignal(0);
  const [renewalConfirmation, setRenewalConfirmation] = createSignal("");
  const [renewalPending, setRenewalPending] = createSignal(false);
  const [renewalPendingJobId, setRenewalPendingJobId] = createSignal<string | null>(null);
  const [nsProvider, setNsProvider] = createSignal("custom");
  const [nsHosts, setNsHosts] = createSignal("");
  const [transfer, setTransfer] = createSignal<unknown>(null);
  const [authCode, setAuthCode] = createSignal<string | null>(null);
  const [contactRole, setContactRole] = createSignal("registrant");
  const [contactText, setContactText] = createSignal("{}");
  const [personalNs, setPersonalNs] = createSignal<unknown>(null);
  const [personalHost, setPersonalHost] = createSignal("");
  const [personalIps, setPersonalIps] = createSignal("");

  const load = async () => {
    try {
      const result = await dashDomainProvider<DomainDetails>("/details", { domainId: props.domainId });
      setDetails(result);
      const renewalJob = result.renewalJob;
      if (renewalPendingJobId() && renewalJob?.id === renewalPendingJobId()) {
        const status = renewalJob.status.toLowerCase();
        if (["refunded", "failed"].includes(status)) {
          setRenewalPending(false);
          setRenewalPendingJobId(null);
          setNotice({ kind: "error", title: p().vpsActionFailed, subtitle: renewalJob.errorMessage || tr("No credit was retained. You may try again."), showRecharge: isInsufficientCreditMessage(renewalJob.errorMessage) });
        } else if (["completed", "succeeded"].includes(status)) {
          setRenewalPending(false);
          setRenewalPendingJobId(null);
          setNotice({ kind: "success", title: p().renewalAccepted, subtitle: tr("The registrar has confirmed the renewal.") });
        }
      }
      const nameserverMode = String((result.registration?.nameservers as { provider?: unknown } | undefined)?.provider || "custom").toLowerCase();
      setNsProvider(nameserverMode === "basic" ? "basic" : "custom");
      const hosts = nameserverMode === "custom" && Array.isArray((result.registration?.nameservers as { hosts?: unknown[] } | undefined)?.hosts)
        ? ((result.registration?.nameservers as { hosts?: unknown[] }).hosts || []).map(String).join("\n")
        : "";
      if (hosts) setNsHosts(hosts);
      void paid.resume({
        "provider-domain-renew": (id, { years: kept, phrase }) => id === props.domainId && result.actions.renew ? renewal(Number(kept), String(phrase)) : null,
        "domain-restore": (id) => id === props.domainId && canRestore() ? restoration() : null,
      });
    } catch (error) {
      setNotice(errorNotice(error, p().unableVps));
    } finally {
      setLoading(false);
    }
  };

  createEffect(on([() => load], () => { void load(); }));
  createEffect(on([() => load, renewalPending], () => {
    if (!renewalPending()) return;
    const timer = window.setInterval(() => void load(), 4_000);
    onCleanup(() => window.clearInterval(timer));
  }));

  const call = async <T,>(key: string, path: string, body: Record<string, unknown> = {}, reload = true): Promise<T | null> => {
    setBusy(key);
    setNotice(null);
    try {
      const result = await dashDomainProvider<T>(path, { domainId: props.domainId, ...body });
      setNotice({ kind: "success", title: p().requestAccepted });
      if (reload) window.setTimeout(() => void load(), 900);
      return result;
    } catch (error) {
      setNotice(errorNotice(error, p().vpsActionFailed));
      return null;
    } finally {
      setBusy(null);
    }
  };

  const openRenewal = async () => {
    setBusy("renew-price");
    setNotice(null);
    try {
      setRenewalPrice(await renewalPriceUsd(domain().name, selectedYears(), Number(domain().renewalPriceUsd || 0)));
      setConfirmRenewal(true);
    } catch (error) {
      setNotice({ kind: "error", title: p().vpsActionFailed, subtitle: error instanceof Error ? error.message : undefined });
    } finally {
      setBusy(null);
    }
  };

  const submitRenewal = async () => {
    if (!details()) return;
    const selectedYears = Math.max(1, Number(years()) || 1);
    const requiredPhrase = renewalConfirmationPhrase(details()!.domain.name, selectedYears);
    if (renewalConfirmation().trim().toUpperCase() !== requiredPhrase.toUpperCase()) {
      setNotice({ kind: "error", title: p().confirm, subtitle: `Type "${requiredPhrase}" exactly to renew this domain.` });
      return;
    }
    const action = renewal(selectedYears, renewalConfirmation(), renewalPrice());
    setConfirmRenewal(false);
    setRenewalConfirmation("");
    await paid.pay(action);
  };

  const paid = createPaidActions({ setBusy: (key) => setBusy(key || null), setNotice, reload: async () => { window.setTimeout(() => void load(), 1_500); } });
  const returnPath = () => `/?view=custom-services&service=${encodeURIComponent(props.domainId)}`;
  const renewal = (forYears: number, phrase: string, priceUsd = 0): PaidAction => {
    const current = details()!;
    return {
      kind: "provider-domain-renew",
      target: props.domainId,
      params: { years: forYears, phrase },
      // The registrar moves the date later, so the last renewal request counts too.
      state: () => `${current.domain.expiresAt}|${current.renewalJob?.id ?? ""}`,
      amountMicros: Math.round(priceUsd * 1_000_000),
      price: async () => Math.round(await renewalPriceUsd(current.domain.name, forYears, Number(current.domain.renewalPriceUsd || 0)) * 1_000_000),
      returnPath: returnPath(),
      send: async (idempotencyKey) => {
        const result = await dashDomainProvider<{ jobId?: unknown } | null>("/renew", { domainId: props.domainId, years: forYears, idempotencyKey, confirmationPhrase: phrase });
        setRenewalPending(true);
        setRenewalPendingJobId(String(result?.jobId || ""));
      },
      busy: "renew",
      success: { title: p().renewalPending, subtitle: tr("We are confirming the renewal with the registrar. Do not submit another renewal request for this domain.") },
      failure: p().vpsActionFailed,
    };
  };
  const restoration = (): PaidAction => {
    const status = String(lifecycle() || "");
    return {
      kind: "domain-restore",
      target: props.domainId,
      state: () => status,
      amountMicros: Math.round(Number(domain().restorePriceUsd || 0) * 1_000_000),
      returnPath: returnPath(),
      send: (idempotencyKey) => dashDomainProvider("/restore", { domainId: props.domainId, idempotencyKey }),
      busy: "restore",
      success: { title: p().requestAccepted },
      failure: p().vpsActionFailed,
    };
  };
  const restore = async () => {
    const amount = domain().restorePriceUsd ? usd(domain().restorePriceUsd) : undefined;
    const confirmed = await confirm({
      title: `${p().restore}: ${domain().name}`,
      amount,
      acknowledge: tr("I understand that this charge is taken from my balance now and cannot be undone."),
      confirmLabel: amount ? payLabel(amount) : p().restore,
    });
    if (confirmed) await paid.pay(restoration());
  };

  const saveContact = async () => {
    try {
      const parsed = JSON.parse(contactText());
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(tr("Contact data must be a JSON object."));
      await call("contact-save", "/contact/save-and-assign", { role: contactRole(), contact: parsed });
    } catch (error) {
      setNotice(errorNotice(error, p().vpsActionFailed));
    }
  };

  
  
  const domain = () => (details())!.domain, registration = () => (details())!.registration;
  const lifecycle = () => registration()?.lifecycleStatus || domain().status;
  const canRestore = () => !["registered", "active"].includes(String(lifecycle() || "").toLowerCase());
  const selectedYears = () => Math.max(1, Number(years()) || 1);
  const requiredRenewalPhrase = () => renewalConfirmationPhrase(domain().name, selectedYears());

  return <>{(loading()) ? (<WorkspaceSkeleton tabs={0} />) : (!details()) ? (notice() ? <>{<InlineNotification kind={notice()!.kind} lowContrast title={notice()!.title} subtitle={notice()!.subtitle} />}{notice()!.showRecharge ? <CreditRechargeLink /> : null}</> : null) : ((
    <div class="provider-service-detail">
      {notice()?.showRecharge ? <CreditRechargeLink /> : null}
      <Grid fullWidth class="summary-grid">
        <Column sm={4} md={4} lg={5}><Tile class="summary-tile"><span class="summary-tile__label">{p().domain}</span><strong class="summary-tile__value">{domain().name}</strong><Tag class="kh-dot" type={statusType(lifecycle())}>{lifecycle() || domain().status}</Tag></Tile></Column>
        <Column sm={4} md={4} lg={5}><Tile class="summary-tile"><span class="summary-tile__label">{p().expires}</span><strong class="summary-tile__value">{date(domain().expiresAt)}</strong><p class="summary-tile__body">{p().renew}: {usd(domain().renewalPriceUsd)} / year</p></Tile></Column>
        <Column sm={4} md={8} lg={6}><Tile class="summary-tile"><span class="summary-tile__label">{p().registration}</span><strong class="summary-tile__value">{registration()?.verificationStatus || p().current}</strong><p class="summary-tile__body">{p().registered} {date(domain().registeredAt)}</p></Tile></Column>
      </Grid>

      <Tabs>
        <TabList aria-label={p().domainManagement} contained>
          <Tab data-kh-track="domain_service_detail.overview">{p().overview}</Tab><Tab data-kh-track="domain_service_detail.dns">{p().dns}</Tab><Tab data-kh-track="domain_service_detail.nameservers">{p().nameservers}</Tab><Tab data-kh-track="domain_service_detail.privacy">{p().privacy}</Tab><Tab data-kh-track="domain_service_detail.transfer">{p().transfer}</Tab><Tab data-kh-track="domain_service_detail.contacts">{p().contacts}</Tab><Tab data-kh-track="domain_service_detail.personal_ns_tab">{p().personalNameservers}</Tab>
        </TabList>
        <TabPanels>
          <TabPanel>
            <Grid fullWidth class="detail-grid">
              <Column sm={4} md={8} lg={10}>
                <Layer withBackground class="dash-section">
                  <div class="section-heading"><div><h2>{p().registrationDetails}</h2><p>{p().registrationDetailsIntro}</p></div><Button data-kh-track="domain_service_detail.refresh" kind="ghost" size="sm" onClick={() => void load()} disabled={busy() !== null}>{__dashCopy().copy.refresh}</Button></div>
                  <PropertyList label={p().registrationDetails} rows={[
                    [p().status, <Tag class="kh-dot" type={statusType(lifecycle())}>{lifecycle() || tr("Unknown")}</Tag>],
                    [tr("Verification"), registration()?.verificationStatus || "—"],
                    [tr("Registration date"), date(registration()?.registrationDate || domain().registeredAt)],
                    [tr("Expiration date"), date(registration()?.expirationDate || domain().expiresAt)],
                    [tr("Premium domain"), registration()?.isPremium ? "Yes" : "No"],
                    [tr("Registry statuses"), registration()?.eppStatuses?.length ? registration()!.eppStatuses.join(", ") : "—"],
                  ]} />
                </Layer>
              </Column>
              <Column sm={4} md={8} lg={6}>
                <Layer withBackground class="dash-section">
                  <div class="section-heading"><div><h2>{p().billingRenewal}</h2><p>{p().billingIntro}</p></div></div>
                  <Toggle data-kh-track="domain_service_detail.auto_renew" id={`domain-auto-renew-${props.domainId}`} labelText={p().autoRenew} labelA={p().off} labelB={p().on} toggled={domain().autoRenew} disabled={domain().billingHold || domain().cancellationScheduled || busy() !== null} onToggle={(enabled) => void call("auto-renew", "/auto-renew", { enabled })} />
                  <div class="modal-field"><Select data-kh-track="domain_service_detail.renewal_period" id={`domain-years-${props.domainId}`} labelText={p().renewalPeriod} value={years()} onChange={(event) => setYears(event.target.value)}>{Array.from({ length: 10 }, (_, index) => index + 1).map((value) => <SelectItem value={String(value)} text={`${value} year${value === 1 ? "" : "s"}`} />)}</Select></div>
                  {selectedYears() > 1 ? <InlineNotification kind="warning" lowContrast hideCloseButton title={p().multipleYear} subtitle={`${p().multipleYearIntro} ${selectedYears()} years.`} /> : null}
                  <p>{p().yearPrice}: <strong>{usd(domain().renewalPriceUsd)}</strong></p>
                  <div class="table-actions">
                    <Button data-kh-track="domain_service_detail.renewal_pending" size="sm" disabled={domain().billingHold || domain().cancellationScheduled || renewalPending() || busy() !== null} onClick={() => void openRenewal()}>{renewalPending() ? p().renewalPending : p().renew}</Button>
                    {canRestore() ? <Button data-kh-track="domain_service_detail.restore" size="sm" kind="secondary" disabled={busy() !== null} onClick={() => void restore()}>{p().restore} {domain().restorePriceUsd ? `(${usd(domain().restorePriceUsd)})` : ""}</Button> : null}
                    {domain().cancellationScheduled ? <Button data-kh-track="domain_service_detail.keep_domain" size="sm" kind="secondary" disabled={busy() !== null} onClick={() => void call("keep", "/keep-domain")}>{p().keepDomain}</Button> : <Button data-kh-track="domain_service_detail.cancel_renewal" size="sm" kind="danger--tertiary" disabled={busy() !== null} onClick={() => void call("cancel", "/cancel-renewal")}>{p().cancelRenewal}</Button>}
                  </div>
                  {domain().cancellationScheduled ? <InlineNotification kind="warning" lowContrast hideCloseButton title={tr("Renewal cancelled")} subtitle={`No KmerHosting renewal will be attempted at ${date(domain().cancelAt)} unless you keep the domain.`} /> : null}
                </Layer>
              </Column>
            </Grid>
          </TabPanel>

          <TabPanel>
            <Layer withBackground class="dash-section">
              <DomainDnsRecords domainId={props.domainId} />
            </Layer>
          </TabPanel>

          <TabPanel>
            <Layer withBackground class="dash-section">
              <div class="section-heading"><div><h2>{p().nameservers}</h2><p>{p().nameserverIntro}</p></div></div>
              <Select data-kh-track="domain_service_detail.nameserver_mode" id={`ns-provider-${props.domainId}`} labelText={p().nameserverMode} value={nsProvider()} onChange={(event) => setNsProvider(event.target.value)}><SelectItem value="basic" text={p().managedDns} /><SelectItem value="custom" text={p().customNameservers} /></Select>
              {nsProvider() === "custom" ? <TextArea id={`ns-hosts-${props.domainId}`} labelText={p().nameserversLines} rows={6} value={nsHosts()} onChange={(event) => setNsHosts(event.target.value)} /> : null}
              <div class="table-actions"><Button data-kh-track="domain_service_detail.save_nameservers" size="sm" disabled={busy() !== null} onClick={() => void call("nameservers", "/nameservers", { provider: nsProvider(), hosts: nsHosts().split(/\s+/).filter(Boolean) })}>{p().saveNameservers}</Button></div>
            </Layer>
          </TabPanel>

          <TabPanel>
            <Layer withBackground class="dash-section">
              <div class="section-heading"><div><h2>{p().registrationPrivacy}</h2><p>{p().privacyIntro}</p></div></div>
              <PropertyList label={p().currentSettings} rows={[[p().currentSettings, <pre>{pretty(registration()?.privacyProtection)}</pre>]]} />
              <div class="table-actions">
                <Button data-kh-track="domain_service_detail.high_privacy" size="sm" kind="secondary" disabled={busy() !== null} onClick={() => void call("privacy-high", "/privacy", { privacyLevel: "high" })}>{p().highPrivacy}</Button>
                <Button data-kh-track="domain_service_detail.public_registration" size="sm" kind="secondary" disabled={busy() !== null} onClick={() => void call("privacy-public", "/privacy", { privacyLevel: "public" })}>{p().publicRegistration}</Button>
              </div>
              <Toggle data-kh-track="domain_service_detail.protected_contact_form" id={`domain-contact-form-${props.domainId}`} labelText={p().protectedContactForm} labelA={p().off} labelB={p().on} defaultToggled disabled={busy() !== null} onToggle={(contactForm) => void call("email-protection", "/email-protection", { contactForm })} />
            </Layer>
          </TabPanel>

          <TabPanel>
            <Layer withBackground class="dash-section">
              <div class="section-heading"><div><h2>{p().transferControls}</h2><p>{p().transferIntro}</p></div></div>
              <div class="table-actions">
                <Button data-kh-track="domain_service_detail.refresh_transfer" size="sm" kind="secondary" disabled={busy() !== null} onClick={async () => { const value = await call<{ transfer: unknown }>("transfer-status", "/transfer/status", {}, false); if (value) setTransfer(value.transfer); }}>{p().refreshTransfer}</Button>
                <Button data-kh-track="domain_service_detail.lock_transfer" size="sm" kind="secondary" disabled={busy() !== null} onClick={() => void call("transfer-lock", "/transfer/lock", { isLocked: true })}>{p().lockTransfer}</Button>
                <Button data-kh-track="domain_service_detail.unlock_transfer" size="sm" kind="secondary" disabled={busy() !== null} onClick={() => void call("transfer-unlock", "/transfer/lock", { isLocked: false })}>{p().unlockTransfer}</Button>
                <Button data-kh-notrack size="sm" disabled={busy() !== null} onClick={async () => { const value = await call<{ authCode: string | null }>("auth-code", "/transfer/auth-code", {}, false); if (value) setAuthCode(value.authCode); }}>{p().getAuthCode}</Button>
              </div>
              {authCode() ? <TextInput id={`domain-auth-code-${props.domainId}`} labelText={p().authCode} value={authCode()!} readOnly /> : null}
              {transfer() ? <pre>{pretty(transfer())}</pre> : null}
            </Layer>
          </TabPanel>

          <TabPanel>
            <Layer withBackground class="dash-section">
              <div class="section-heading"><div><h2>{p().contacts}</h2><p>{p().contactsIntro}</p></div></div>
              <pre>{pretty(registration()?.contacts)}</pre>
              <Select data-kh-notrack id={`contact-role-${props.domainId}`} labelText={p().assignContact} value={contactRole()} onChange={(event) => setContactRole(event.target.value)}><SelectItem value="registrant" text={p().registrant} /><SelectItem value="admin" text={p().administrative} /><SelectItem value="technical" text={p().technical} /><SelectItem value="billing" text={p().billingRole} /></Select>
              <TextArea id={`contact-json-${props.domainId}`} labelText={p().newContactJson} rows={12} value={contactText()} onChange={(event) => setContactText(event.target.value)} />
              <div class="table-actions"><Button data-kh-notrack size="sm" disabled={busy() !== null} onClick={() => void saveContact()}>{p().createAssign}</Button></div>
            </Layer>
          </TabPanel>

          <TabPanel>
            <Layer withBackground class="dash-section">
              <div class="section-heading"><div><h2>{p().personalNameservers}</h2><p>{p().personalIntro}</p></div><Button data-kh-track="domain_service_detail.refresh_2" kind="ghost" size="sm" disabled={busy() !== null} onClick={async () => { const value = await call<{ personalNameservers: unknown }>("pns-list", "/personal-nameservers/list", {}, false); if (value) setPersonalNs(value.personalNameservers); }}>{__dashCopy().copy.refresh}</Button></div>
              {personalNs() ? <pre>{pretty(personalNs())}</pre> : null}
              <TextInput id={`pns-host-${props.domainId}`} labelText={p().hostname} placeholder={`ns1.${domain().name}`} value={personalHost()} onChange={(event) => setPersonalHost(event.target.value)} />
              <TextArea id={`pns-ips-${props.domainId}`} labelText={p().ipAddressesLines} rows={4} value={personalIps()} onChange={(event) => setPersonalIps(event.target.value)} />
              <div class="table-actions">
                <Button data-kh-track="domain_service_detail.save_host" size="sm" disabled={!personalHost().trim() || busy() !== null} onClick={() => void call("pns-update", "/personal-nameservers/update", { currentHost: personalHost(), host: personalHost(), ips: personalIps().split(/\s+/).filter(Boolean) })}>{p().saveHost}</Button>
                <Button data-kh-track="domain_service_detail.delete_host" size="sm" kind="danger--tertiary" disabled={!personalHost().trim() || busy() !== null} onClick={() => void call("pns-delete", "/personal-nameservers/delete", { host: personalHost() })}>{p().deleteHost}</Button>
              </div>
            </Layer>
          </TabPanel>
        </TabPanels>
      </Tabs>

      <Accordion align="start" class="provider-raw-details">
        <AccordionItem data-kh-track="domain_service_detail.technical_state" title={p().technicalState}>
          <pre>{pretty(registration())}</pre>
        </AccordionItem>
      </Accordion>
      <ComposedModal data-kh-track="domain_service_detail.renew" open={confirmRenewal()} onClose={() => { if (busy() === null) { setConfirmRenewal(false); setRenewalConfirmation(""); } }} size="sm">
        <ModalHeader label={p().renew} title={p().confirmRenewal} closeModal={() => { if (busy() === null) { setConfirmRenewal(false); setRenewalConfirmation(""); } }} />
        <ModalBody>
          <p>{p().renewalChargeIntro} {selectedYears()} year{selectedYears() === 1 ? "" : "s"}.</p>
          {selectedYears() > 1 ? <InlineNotification kind="warning" lowContrast hideCloseButton title={p().highChargeTitle} subtitle={p().highChargeIntro} /> : null}
          <TextInput id={`domain-renew-confirmation-${props.domainId}`} labelText={`${p().typeToConfirm}: "${requiredRenewalPhrase()}"`} value={renewalConfirmation()} onChange={(event) => setRenewalConfirmation(event.target.value)} disabled={busy() !== null} autocomplete="off" />
        </ModalBody>
        <ModalFooter>
          <Button data-kh-track="domain_service_detail.cancel" kind="secondary" disabled={busy() !== null} onClick={() => { setConfirmRenewal(false); setRenewalConfirmation(""); }}>{p().cancel}</Button>
          <Button data-kh-track="domain_service_detail.confirm" disabled={busy() !== null || renewalConfirmation().trim().toUpperCase() !== requiredRenewalPhrase().toUpperCase()} onClick={() => void submitRenewal()}>{busy() === "renew" ? p().submitting : renewalPrice() ? payLabel(usd(renewalPrice())) : p().confirm}</Button>
        </ModalFooter>
      </ComposedModal>
    </div>
  ))}</>;
}
