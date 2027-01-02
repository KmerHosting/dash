import { HostingNeeds, PlanComparison, StorageAdvice } from "@/components/hosting-advice";
import { OrderDue, OrderOpened } from "@/components/order-due";
import { countUpgrade, takeUpgrade, type Need, type Reading } from "@/lib/hosting-advice";
import { Keyed } from "@/components/keyed";
import { OrderConsent } from "@/components/order-consent";
import { Show, batch, createSignal, createMemo, createEffect, on, onMount, onCleanup, type Accessor, type JSX } from "solid-js";
import { createClientNav } from "@/lib/client-nav";
import { PasswordGenerateButton } from "@/components/password-generator";
import {
  Button,
  Checkbox,
  Column,
  ContentSwitcher,
  Grid,
  InlineLoading,
  InlineNotification,
  Layer,
  PasswordInput,
  Select,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Switch,
  Tag,
  TextArea,
  TextInput,
  Tile,
  Toggle,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  CodeSnippet,
  Link,
} from "@/carbon";
import { Checkmark, Download, Email as EmailIcon, Launch, Renew, Send, TrashCan } from "@/carbon/icons";
import { HostingPanelLogin } from "@/components/hosting-panel-login";
import { HostingInvoicesCard, HostingPlanChangeCard, hostingUpgrade } from "@/components/hosting-plan-change";
import { EmailAliasesCard, EmailForwardersCard, EmailLifecycleCard, emailRenewal } from "@/components/email-hosting-extras";
import { DomainActivity } from "@/components/domain-activity";
import { loadSpaceshipDomains, SpaceshipDomainDetail, spaceshipRowId, type SpaceshipDomain } from "@/components/spaceship-domain-detail";
import Image from "@/components/next-image";
import { Portal } from "solid-js/web";
import { dashAuth, dashProduct, DashAuthError, isInsufficientCreditError } from "@/lib/dash-auth-api";
import { createNoticeToast } from "@/lib/notifications";
import { useGuest, useProductApi } from "@/lib/guest-catalog";
import { may } from "@/lib/member-account";
import { accountBalanceMicros, createOrderFlow, until, type OrderFlow, type OrderForm } from "@/lib/order-flow";
import { shortageOfEmailOrder } from "@/lib/purchase";
import { contactComplete, RegistrantContactFields } from "@/components/registrant-contact-fields";
import { useConfirm } from "@/lib/confirm";
import { createPaidActions, payLabel, type PaidAction } from "@/lib/paid-action";
import { PromoCodeField, PromoLines, PromoTotal } from "@/components/promo-code-field";
import { createOrderPromo, periodOfLink, promoOfLink } from "@/lib/order-promo";
import { MetaLine } from "@/components/meta-line";
import { useSessionLink } from "@/components/session-link";
import { tr } from "@/lib/ui-i18n";
import { WorkspaceSkeleton, SectionSkeleton } from "@/components/loading-skeletons";

type Notice = { kind: "error" | "info" | "success" | "warning"; title: string; subtitle?: string } | null;

// A paid hosting order whose included domain could not be claimed falls back to its temporary
// subdomain. Try twice, and let the caller tell the customer when even that did not work.
async function fallbackToTemporarySubdomain(serviceId: string | undefined) {
  if (!serviceId) return true;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await dashProduct("hosting", "management", "/included-domain/fallback", { serviceId });
      return true;
    } catch {
      if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 800));
    }
  }
  return false;
}

function fallbackFailureNote(fallbackOk: boolean, serviceId: string | undefined) {
  return fallbackOk ? "" : ` ${tr("We could not switch the hosting to its temporary subdomain either. Contact support with service {v0} and we will finish the setup.", { v0: serviceId || "" })}`;
}

// Why the control panel can't be opened for a service, or null when it can. Opening a
// suspended Free Hosting service reactivates it, so that case stays allowed.
function panelBlockedReason(status: unknown, isFree: boolean) {
  const value = String(status || "").toLowerCase();
  if (value === "active" || (value === "suspended" && isFree)) return null;
  if (value === "terminated" || value === "deleted") return tr("This service was removed, so its control panel no longer exists. Order a new plan below to host your site again.");
  if (value === "cancelled" || value === "canceled" || value === "expired") return value === "canceled" || value === "cancelled" ? tr("This service is cancelled. Its control panel is no longer available.") : tr("This service is {v0}. Its control panel is no longer available.", { v0: value });
  if (value === "pending" || value === "provisioning") return tr("The control panel will be available as soon as setup finishes.");
  if (value === "suspended") return tr("This service is suspended. Renew it to reopen the control panel.");
  return tr("The control panel is not available for this service right now.");
}

// "My services" opens a workspace on one service with ?service=; otherwise the first one is shown.
const requestedService = () => new URLSearchParams(window.location.search).get("service");

function errorMessage(error: unknown) {
  if (error instanceof DashAuthError || error instanceof Error) return error.message;
  return tr("Try again in a moment.");
}

// An order just paid from the pending order the server kept: the service is being set up, or the
// server is still at it.
function paidNotice(status: "paid" | "processing", title: string): Notice {
  return status === "paid" ? { kind: "success", title } : { kind: "info", title: tr("Payment received"), subtitle: tr("The order is being completed.") };
}

/** Shown while the order confirmed before a top-up is sent. */
function FinishingOrder(props: { when: boolean }) {
  return <Show when={props.when}><Tile class="order-finishing"><InlineLoading description={tr("Finishing your order…")} /></Tile></Show>;
}

function missingCreditUsd(error: unknown) {
  if (!(error instanceof DashAuthError)) return 0;
  const value = Number(error.details?.missingAmountUsd || 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

// Dates read as a day ("Aug 29, 2027"); only sync times keep the hour.
function formatDate(value: unknown, withTime = false) {
  if (!value) return "—";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "—";
  return withTime
    ? date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : date.toLocaleDateString(undefined, { dateStyle: "medium" });
}

// Raw backend codes ("active", "cpanel", "live") shown as words.
function readable(value: unknown) {
  const text = String(value || "").replaceAll("_", " ").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "—";
}

function panelName(panel: unknown) {
  const value = String(panel || "").toLowerCase();
  return value === "cpanel" ? "cPanel" : value === "directadmin" ? "DirectAdmin" : readable(panel);
}

// Plan name with its control panel, without repeating the panel when the name already has it
// ("cPanel Pro", "Free Hosting DirectAdmin") and without the old "·" separator.
function planWithPanel(name: unknown, panel: unknown) {
  const plan = String(name || "").replace(/\s*·\s*/g, " ").trim();
  const panelLabel = panel ? panelName(panel) : "";
  if (!plan) return panelLabel;
  if (!panelLabel || plan.toLowerCase().includes(panelLabel.toLowerCase()) || (panelLabel === "DirectAdmin" && /\bDA\b/.test(plan))) return plan;
  return `${plan} ${panelLabel}`;
}

// Page-level actions (Refresh) sit in the page action row next to "Add credit", not in a box
// of their own. The row is rendered by the shell; this fills its slot.
function WorkspaceActions(props: { children: JSX.Element }) {
  const [slot, setSlot] = createSignal<HTMLElement | null>(null);
  onMount(() => setSlot(document.getElementById("portal-page-actions")));
  return <Show when={slot()} keyed>{(mount) => <Portal mount={mount}>{props.children}</Portal>}</Show>;
}

// Key figures of a workspace, as on the account home.
function WorkspaceFigures(props: { items: Array<[label: string, value: JSX.Element]> }) {
  return (
    <dl class="workspace-figures">
      {props.items.map(([label, value]) => (
        <div class="workspace-figure">
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function moneyUsd(value: unknown) {
  const amount = Number(value || 0);
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number.isFinite(amount) ? amount : 0);
}

function moneyMicros(value: unknown) {
  return moneyUsd(Number(value || 0) / 1_000_000);
}

function statusTag(status: unknown, label = readable(status || "unknown")) {
  const value = String(status || "unknown").toLowerCase();
  const type = value === "active" || value === "completed" || value === "paid"
    ? "green"
    : value === "failed" || value === "expired" || value === "suspended"
      ? "red"
      : value === "pending" || value === "processing" || value === "provisioning"
        ? "purple"
        : "gray";
  return <Tag class="kh-dot" type={type}>{label}</Tag>;
}

// The domain header shows several states in a row, so each label names its subject.
function domainStatusLabel(status: unknown) {
  switch (String(status || "").toLowerCase()) {
    case "active": return tr("Domain active");
    case "pending": return tr("Domain pending");
    case "transfer_pending": return tr("Domain transfer pending");
    case "expired": return tr("Domain expired");
    case "grace": return tr("Domain in grace period");
    case "redemption": return tr("Domain in redemption period");
    case "suspended": return tr("Domain suspended");
    case "failed": return tr("Domain setup failed");
    case "cancelled": return tr("Domain cancelled");
    default: return status ? readable(status) : tr("Domain status unknown");
  }
}

// Workspace feedback shows as a floating toast, like the rest of the Dashboard.
// Props are read inside the effect: destructured, they would keep their first value (no message).
function WorkspaceNotice(props: { notice: Notice; onClose: () => void }) {
  createNoticeToast(() => props.notice, () => props.onClose());
  return null;
}

function EmptyState(props: { title: string; description: string }) {
  return (
    <Tile>
      <h3>{props.title}</h3>
      <p class="table-secondary">{props.description}</p>
    </Tile>
  );
}

type DomainRow = {
  id: string;
  contact_id?: string | null;
  domain_name: string;
  tld?: string;
  status: string;
  expires_at: string | null;
  registered_at: string | null;
  auto_renew: boolean;
  privacy_enabled: boolean;
  locked: boolean;
  nameservers: string[];
  registrar_environment: string;
  last_synced_at: string | null;
};

type DomainContact = {
  id: string;
  label: string;
  first_name: string;
  last_name: string;
  company_name: string | null;
  email: string;
  phone_country_code: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  is_default: boolean;
};

type DomainCatalogPrice = {
  tld: string;
  registration_price_usd: number;
  renewal_price_usd: number;
  transfer_price_usd: number;
  registration_periods?: number[];
  renewal_periods?: number[];
  transfer_periods?: number[];
  supports_privacy?: boolean;
  provider_attributes?: Array<{ key: string; type?: string; options?: string[]; isRequired?: boolean; description?: string }>;
};

type DomainSearchResult = {
  domainName: string;
  registrar: { available?: boolean; isAvailable?: boolean; status?: string; isPremium?: boolean; customerPriceUsd?: number | null; error?: string | null };
  price: DomainCatalogPrice | null;
};

type DnsRecord = {
  id: string;
  name: string;
  type: string;
  contents: string[];
  ttl: number;
  status: string;
  source: string;
};

type DomainOrder = {
  id: string;
  order_number: string;
  type: string;
  domain_name: string;
  registrar_environment: string;
  status: string;
  price_usd: number;
  created_at: string | null;
  failure_message?: string | null;
};

type DomainDashResponse = {
  domains: DomainRow[];
  orders: DomainOrder[];
  balanceUsd: number;
  balanceSource: string;
  registrarEnvironment: string;
  testMode: boolean;
};

type IncludedDomainEntitlement = {
  id: string;
  service_id: string;
  plan_code: string;
  allowed_tlds: string[];
  status: "available" | "claimed" | "expired";
  domain_name: string | null;
  claimed_at: string | null;
  claim_expires_at?: string | null;
  benefitType?: "reseller_hosting" | "shared_hosting";
  nameservers?: string[];
  serviceStatus: string;
  serviceName: string;
};

type DnsResponse = {
  domain: DomainRow;
  records: DnsRecord[];
  dns: { currentNameservers?: string[]; managedNameservers?: string[]; dnsManagedActive?: boolean; warning?: string | null };
  synced: boolean;
  syncError?: string | null;
};

const emptyContactForm = {
  label: "Default",
  firstName: "",
  lastName: "",
  companyName: "",
  email: "",
  phoneCountryCode: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  postalCode: "",
  country: "",
};

function parseDomainSearchInput(value: string) {
  return Array.from(new Set(
    value
      .toLowerCase()
      .split(/[\s,;]+/)
      .map((domain) => domain.trim().replace(/^https?:\/\//, "").replace(/\/$/, "").replace(/\.$/, ""))
      .filter(Boolean),
  )).slice(0, 20);
}

function parseNameserverInput(value: string) {
  return value.split(/[\s,;]+/).map((item) => item.trim().replace(/\.$/, "").toLowerCase()).filter(Boolean);
}

function validNameserverHost(value: string) {
  return value.length >= 3 && value.length <= 253 && value.includes(".") && value.split(".").every((label) =>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label),
  );
}

type DomainForwarding = {
  id?: string;
  redirect_address?: string;
  redirect_url?: string;
  forward_type?: string;
  status?: string;
};

type DomainGlueHost = {
  id: string;
  host_name: string;
  ip_addresses: string[];
  status?: string;
};

function isSystemDnsRecord(record: DnsRecord) {
  return ["SOA", "RRSIG", "DNSKEY", "NSEC", "NSEC3"].includes(String(record.type || "").toUpperCase());
}

type DomainToolSections = { forwarding: JSX.Element; contacts: JSX.Element; glue: JSX.Element; transfer: JSX.Element };

function DomainAdvancedTools(props: {
  domain: DomainRow;
  contacts: DomainContact[];
  onChanged: () => Promise<void>;
  /** Places each tool section (e.g. into tabs); `status` carries loading and notices. */
  render: (sections: DomainToolSections, status: JSX.Element) => JSX.Element;
}) {
  const [loading, setLoading] = createSignal(true);
  const [notice, setNotice] = createSignal<Notice>(null);
  const [busy, setBusy] = createSignal("");
  const [forwarding, setForwarding] = createSignal<DomainForwarding | null>(null);
  const [forwardUrl, setForwardUrl] = createSignal("");
  const [forwardType, setForwardType] = createSignal("Standard");
  const [glueHosts, setGlueHosts] = createSignal<DomainGlueHost[]>([]);
  const [glueHostName, setGlueHostName] = createSignal("");
  const [glueIps, setGlueIps] = createSignal("");
  const [editingGlueId, setEditingGlueId] = createSignal("");
  const [registryContactId, setRegistryContactId] = createSignal("");
  const [transferCode, setTransferCode] = createSignal("");
  const [transferAction, setTransferAction] = createSignal("query");
  const [transferConfirmed, setTransferConfirmed] = createSignal(false);

  const loadAdvanced = async () => {
    setLoading(true);
    const [forwardResult, glueResult] = await Promise.allSettled([
      dashProduct<{ forwarding: DomainForwarding | null }>(
        "domain",
        "customer",
        `/domains/${props.domain.id}/forwarding`,
        {},
        { method: "GET" },
      ),
      dashProduct<{ glueHosts: DomainGlueHost[] }>(
        "domain",
        "customer",
        `/domains/${props.domain.id}/glue-hosts`,
        {},
        { method: "GET" },
      ),
    ]);

    if (forwardResult.status === "fulfilled") {
      const value = forwardResult.value.forwarding || null;
      setForwarding(value);
      setForwardUrl(value?.redirect_address || value?.redirect_url || "");
      setForwardType(value?.forward_type || "Standard");
    } else {
      setForwarding(null);
    }

    if (glueResult.status === "fulfilled") setGlueHosts(glueResult.value.glueHosts || []);
    else setGlueHosts([]);

    if (forwardResult.status === "rejected" && glueResult.status === "rejected") {
      setNotice({
        kind: "warning",
        title: tr("Advanced registrar tools are temporarily unavailable"),
        subtitle: errorMessage(forwardResult.reason),
      });
    }
    setLoading(false);
  };

  createEffect(on([() => props.domain.id, () => props.domain.contact_id, () => loadAdvanced], () => {
    setTransferCode("");
    setTransferAction("query");
    setTransferConfirmed(false);
    setRegistryContactId(props.domain.contact_id || "");
    setEditingGlueId("");
    void loadAdvanced();
  }));

  const run = async (key: string, action: () => Promise<unknown>, success: string, refresh = true) => {
    setBusy(key);
    setNotice(null);
    try {
      await action();
      setNotice({ kind: "success", title: success });
      if (refresh) await loadAdvanced();
      await props.onChanged();
    } catch (error) {
      setNotice({ kind: "error", title: tr("Registrar operation failed"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const saveForwarding = async () => {
    if (!/^https?:\/\//i.test(forwardUrl().trim())) {
      setNotice({ kind: "warning", title: tr("Enter a complete redirect URL"), subtitle: tr("Use http:// or https://.") });
      return;
    }
    await run(
      "forward-save",
      () => dashProduct(
        "domain",
        "customer",
        `/domains/${props.domain.id}/forwarding`,
        { redirectAddress: forwardUrl().trim(), forwardType: forwardType() },
        { method: "PUT" },
      ),
      "Domain forwarding updated",
    );
  };

  const removeForwarding = async () => {
    await run(
      "forward-delete",
      () => dashProduct("domain", "customer", `/domains/${props.domain.id}/forwarding`, {}, { method: "DELETE" }),
      "Domain forwarding removed",
    );
  };

  const saveGlueHost = async () => {
    const ips = glueIps().split(/[\s,]+/).map((value) => value.trim()).filter(Boolean);
    if (!glueHostName().trim() || !ips.length) {
      setNotice({ kind: "warning", title: tr("Glue host and IP address are required") });
      return;
    }
    const encoded = editingGlueId() ? encodeURIComponent(editingGlueId()) : "";
    await run(
      editingGlueId() ? "glue-edit" : "glue-create",
      () => dashProduct(
        "domain",
        "customer",
        editingGlueId()
          ? `/domains/${props.domain.id}/glue-hosts/${encoded}`
          : `/domains/${props.domain.id}/glue-hosts`,
        editingGlueId()
          ? { newHostName: glueHostName().trim(), ipAddresses: ips }
          : { hostName: glueHostName().trim(), ipAddresses: ips },
        { method: editingGlueId() ? "PUT" : "POST" },
      ),
      editingGlueId() ? tr("Glue host updated") : tr("Glue host created"),
    );
    setEditingGlueId("");
    setGlueHostName("");
    setGlueIps("");
  };

  const deleteGlueHost = async (host: DomainGlueHost) => {
    await run(
      `glue-delete:${host.id}`,
      () => dashProduct(
        "domain",
        "customer",
        `/domains/${props.domain.id}/glue-hosts/${encodeURIComponent(host.id)}`,
        {},
        { method: "DELETE" },
      ),
      "Glue host deleted",
    );
  };

  const applyRegistryContact = async () => {
    if (!registryContactId()) return;
    await run(
      "registry-contact",
      async () => {
        await dashProduct(
          "domain",
          "customer",
          `/contacts/${registryContactId()}/verification`,
          {},
        );
        return await dashProduct(
          "domain",
          "customer",
          `/domains/${props.domain.id}/contacts`,
          { contactId: registryContactId() },
          { method: "PUT" },
        );
      },
      "Registry contacts updated",
    );
  };

  const revealTransferCode = async () => {
    setBusy("transfer-code");
    setNotice(null);
    try {
      const result = await dashProduct<{ transferCode: string; warning?: string }>(
        "domain",
        "customer",
        `/domains/${props.domain.id}/transfer-code`,
        { confirm: true },
      );
      setTransferCode(result.transferCode || "");
      setNotice({
        kind: "warning",
        title: tr("Transfer code revealed"),
        subtitle: result.warning || tr("Keep this code private."),
      });
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to retrieve transfer code"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const runTransferAction = async () => {
    if (transferAction() !== "query" && !transferConfirmed()) return;
    await run(
      `transfer:${transferAction()}`,
      () => dashProduct(
        "domain",
        "customer",
        `/domains/${props.domain.id}/transfer/${transferAction()}`,
        {},
      ),
      transferAction() === "query" ? tr("Transfer status refreshed") : tr("Transfer action {v0} submitted", { v0: transferAction() }),
      false,
    );
    setTransferConfirmed(false);
  };

  return (
    <>
      {props.render(
        {
          forwarding: (
            <Tile class="domain-panel">
                <h4>{tr("Domain forwarding")}</h4>
                <p class="table-secondary">{tr("Redirect the domain at the registrar without changing your website hosting.")}</p>
                <TextInput
                  id={`domain-forward-${props.domain.id}`}
                  labelText={tr("Destination URL")}
                  placeholder="https://www.example.com"
                  value={forwardUrl()}
                  onChange={(event) => setForwardUrl(event.target.value)}
                />
                <Select data-kh-track="domain_advanced_tools.forwarding_type"
                  id={`domain-forward-type-${props.domain.id}`}
                  labelText={tr("Forwarding type")}
                  value={forwardType()}
                  onChange={(event) => setForwardType(event.target.value)}
                >
                  <SelectItem value="Standard" text={tr("Standard redirect")} />
                  <SelectItem value="Frame" text={tr("Frame forwarding")} />
                </Select>
                <div class="button-row">
                  <Button data-kh-track="domain_advanced_tools.update_forwarding" size="sm" disabled={busy() === "forward-save"} onClick={() => void saveForwarding()}>
                    {busy() === "forward-save" ? tr("Saving…") : forwarding() ? tr("Update forwarding") : tr("Enable forwarding")}
                  </Button>
                  {forwarding() ? (
                    <Button data-kh-track="domain_advanced_tools.remove_forwarding" kind="danger--ghost" size="sm" disabled={busy() === "forward-delete"} onClick={() => void removeForwarding()}>
                      {tr("Remove forwarding")}
                    </Button>
                  ) : null}
                </div>
              </Tile>
          ),
          contacts: (
            <Tile class="domain-panel">
                <h4>{tr("Registry contacts")}</h4>
                <p class="table-secondary">{tr("Apply one saved contact to the registrant, administrative, technical and billing roles.")}</p>
                <Select data-kh-notrack
                  id={`domain-registry-contact-${props.domain.id}`}
                  labelText={tr("Contact")}
                  value={registryContactId()}
                  onChange={(event) => setRegistryContactId(event.target.value)}
                >
                  <SelectItem value="" text={tr("Choose a saved contact")} />
                  {props.contacts.map((contact) => (
                    <SelectItem value={contact.id} text={`${contact.first_name} ${contact.last_name} (${contact.email})`} />
                  ))}
                </Select>
                <Button data-kh-track="domain_advanced_tools.apply_registry" size="sm" disabled={!registryContactId() || busy() === "registry-contact"} onClick={() => void applyRegistryContact()}>
                  {busy() === "registry-contact" ? tr("Updating…") : tr("Apply to registry")}
                </Button>
              </Tile>
          ),
          glue: (
            <Tile class="domain-panel">
              <div class="section-heading">
                <div>
                  <h4>{tr("Glue hosts / child nameservers")}</h4>
                  <p>{tr("Create nameservers such as ns1.{v0} and attach their IP addresses.", { v0: props.domain.domain_name })}</p>
                </div>
              </div>
              <Grid>
                <Column sm={4} md={3} lg={6}>
                  <TextInput
                    id={`domain-glue-host-${props.domain.id}`}
                    labelText={tr("Host name")}
                    placeholder={`ns1.${props.domain.domain_name}`}
                    value={glueHostName()}
                    onChange={(event) => setGlueHostName(event.target.value)}
                  />
                </Column>
                <Column sm={4} md={3} lg={7}>
                  <TextInput
                    id={`domain-glue-ips-${props.domain.id}`}
                    labelText={tr("IP addresses")}
                    placeholder="192.0.2.10, 2001:db8::10"
                    value={glueIps()}
                    onChange={(event) => setGlueIps(event.target.value)}
                  />
                </Column>
                <Column sm={4} md={2} lg={3}>
                  <Button data-kh-track="domain_advanced_tools.save_glue_host" size="sm" disabled={busy() === "glue-create" || busy() === "glue-edit"} onClick={() => void saveGlueHost()}>
                    {editingGlueId() ? tr("Save glue host") : tr("Add glue host")}
                  </Button>
                </Column>
              </Grid>
              {editingGlueId() ? (
                <Button data-kh-track="domain_advanced_tools.cancel_edit" kind="ghost" size="sm" onClick={() => { setEditingGlueId(""); setGlueHostName(""); setGlueIps(""); }}>
                  {tr("Cancel edit")}
                </Button>
              ) : null}
              {glueHosts().length ? (
                <TableContainer>
                  <Table size="sm">
                    <TableHead>
                      <TableRow>
                        <TableHeader>{tr("Host")}</TableHeader>
                        <TableHeader>{tr("IP addresses")}</TableHeader>
                        <TableHeader>{tr("Status")}</TableHeader>
                        <TableHeader />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {glueHosts().map((host) => (
                        <TableRow>
                          <TableCell>{host.host_name}</TableCell>
                          <TableCell>{host.ip_addresses.join(", ")}</TableCell>
                          <TableCell>{statusTag(host.status || "active")}</TableCell>
                          <TableCell>
                            <Button data-kh-track="domain_advanced_tools.edit"
                              kind="ghost"
                              size="sm"
                              onClick={() => {
                                setEditingGlueId(host.id);
                                setGlueHostName(host.host_name);
                                setGlueIps(host.ip_addresses.join(", "));
                              }}
                            >
                              {tr("Edit")}
                            </Button>
                            <Button data-kh-track="domain_advanced_tools.delete"
                              kind="danger--ghost"
                              size="sm"
                              disabled={busy() === `glue-delete:${host.id}`}
                              onClick={() => void deleteGlueHost(host)}
                            >
                              {tr("Delete")}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : <p class="table-secondary">{tr("No glue hosts configured.")}</p>}
            </Tile>
          ),
          transfer: (
            <div class="domain-panel-grid">
              <Tile class="domain-panel">
                  <h4>{tr("EPP / transfer authorization code")}</h4>
                  <p class="table-secondary">{tr("Reveal this only when you intend to transfer the domain away. Anyone with the code may be able to start a transfer.")}</p>
                  {transferCode() ? (
                    <>
                      <TextInput id={`domain-epp-${props.domain.id}`} labelText={tr("Transfer code")} value={transferCode()} readOnly />
                      <div class="button-row">
                        <Button data-kh-notrack
                          kind="secondary"
                          size="sm"
                          onClick={() => void navigator.clipboard.writeText(transferCode())}
                        >
                          {tr("Copy code")}
                        </Button>
                        <Button data-kh-notrack kind="ghost" size="sm" onClick={() => setTransferCode("")}>{tr("Hide code")}</Button>
                      </div>
                    </>
                  ) : (
                    <Button data-kh-notrack kind="secondary" size="sm" disabled={busy() === "transfer-code"} onClick={() => void revealTransferCode()}>
                      {busy() === "transfer-code" ? tr("Retrieving…") : tr("Reveal transfer code")}
                    </Button>
                  )}
                </Tile>
              <Tile class="domain-panel">
                  <h4>{tr("Transfer status and actions")}</h4>
                  <p class="table-secondary">{tr("Refresh transfer state or submit a registrar transfer action. Non-read-only actions require explicit confirmation.")}</p>
                  <Select data-kh-track="domain_advanced_tools.transfer_action"
                    id={`domain-transfer-action-${props.domain.id}`}
                    labelText={tr("Transfer action")}
                    value={transferAction()}
                    onChange={(event) => { setTransferAction(event.target.value); setTransferConfirmed(false); }}
                  >
                    <SelectItem value="query" text={tr("Refresh transfer status")} />
                    <SelectItem value="approve" text={tr("Approve transfer")} />
                    <SelectItem value="reject" text={tr("Reject transfer")} />
                    <SelectItem value="cancel" text={tr("Cancel transfer")} />
                  </Select>
                  {transferAction() !== "query" ? (
                    <Checkbox data-kh-track="domain_advanced_tools.i_confirm_transfer_action"
                      id={`domain-transfer-confirm-${props.domain.id}`}
                      labelText={tr("I confirm the {v0} transfer action for {v1}.", { v0: transferAction(), v1: props.domain.domain_name })}
                      checked={transferConfirmed()}
                      onChange={(_event, value) => setTransferConfirmed(Boolean(value.checked))}
                    />
                  ) : null}
                  <Button data-kh-track="domain_advanced_tools.refresh_status"
                    size="sm"
                    disabled={busy().startsWith("transfer:") || (transferAction() !== "query" && !transferConfirmed())}
                    onClick={() => void runTransferAction()}
                  >
                    {busy().startsWith("transfer:") ? tr("Submitting…") : transferAction() === "query" ? tr("Refresh status") : tr("Submit transfer action")}
                  </Button>
                </Tile>
            </div>
          ),
        },
        <>
          <WorkspaceNotice notice={notice()} onClose={() => setNotice(null)} />
          {loading() ? <SectionSkeleton lines={4} /> : null}
        </>,
      )}
    </>
  );
}

// The authorization code of a transfer is a secret: it stays in this tab and never goes in the draft.
const transferCodeKey = "kmerhosting_dash_transfer_code";
function keepTransferCode(domainName: string, code: string) {
  try {
    if (code) window.sessionStorage.setItem(transferCodeKey, JSON.stringify({ domainName, code }));
    else window.sessionStorage.removeItem(transferCodeKey);
  } catch {
    // Storage unavailable: the form asks for the code again.
  }
}
function takeTransferCode(domainName: string) {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(transferCodeKey) || "null") as { domainName?: string; code?: string } | null;
    window.sessionStorage.removeItem(transferCodeKey);
    return kept?.domainName === domainName ? String(kept.code || "") : "";
  } catch {
    return "";
  }
}

// Extensions covered by the free first-year domain of annual shared hosting plans.
const hostingOfferTlds = ["com", "org", "pro", "net"];

// Domains already refreshed from the registrar in this tab, with the time of the refresh.
const domainBackgroundSyncAt = new Map<string, number>();
const domainBackgroundSyncEveryMs = 10 * 60 * 1000;

// The header "Create" menu opens a service page with ?order=1 and fires this event: the page
// then starts on its order tab, as a link with a promo code does. The value changes on every request so the tabs reset each time.
let orderIntentCount = 0;
function subscribeOrderIntent(onChange: () => void) {
  const handle = () => { orderIntentCount += 1; onChange(); };
  window.addEventListener("kmerhosting:order-intent", handle);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("kmerhosting:order-intent", handle);
    window.removeEventListener("popstate", onChange);
  };
}
function orderIntentSnapshot() {
  return new URLSearchParams(window.location.search).get("order") === "1" || promoOfLink() ? `order-${orderIntentCount}` : "";
}
/** The current order intent ("" or "order-N"), updated when the header asks to order again. */
export function createOrderIntent(): Accessor<string> {
  const [intent, setIntent] = createSignal(orderIntentSnapshot());
  onCleanup(subscribeOrderIntent(() => setIntent(orderIntentSnapshot())));
  return intent;
}

export function DomainsWorkspace(props: { onSupport: () => void }) {
  // Opened from the header "Create" menu: start on the order tab.
  const orderIntent = createOrderIntent();
  const dashProduct = useProductApi();
  const confirm = useConfirm();
  const [data, setData] = createSignal<DomainDashResponse | null>(null);
  // Domains registered at Spaceship (previous registrar): managed here, never bought through it.
  const [spaceshipDomains, setSpaceshipDomains] = createSignal<SpaceshipDomain[]>([]);
  const [contacts, setContacts] = createSignal<DomainContact[]>([]);
  const [catalog, setCatalog] = createSignal<DomainCatalogPrice[]>([]);
  const [includedDomains, setIncludedDomains] = createSignal<IncludedDomainEntitlement[]>([]);
  const [includedDomainId, setIncludedDomainId] = createSignal("");
  const [includedDomainName, setIncludedDomainName] = createSignal("");
  const [loading, setLoading] = createSignal(true);
  const [selectedId, setSelectedId] = createSignal("");
  const [dns, setDns] = createSignal<DnsResponse | null>(null);
  const [dnsLoading, setDnsLoading] = createSignal(false);
  const [busy, setBusy] = createSignal("");
  const [notice, setNotice] = createSignal<Notice>(null);
  const [recordType, setRecordType] = createSignal("A");
  const [recordName, setRecordName] = createSignal("@");
  const [recordValue, setRecordValue] = createSignal("");
  const [recordTtl, setRecordTtl] = createSignal("3600");
  const [editingRecordId, setEditingRecordId] = createSignal("");
  const [nameservers, setNameservers] = createSignal("");
  const [domainQuery, setDomainQuery] = createSignal("");
  const [domainSearchMode, setDomainSearchMode] = createSignal<"single" | "bulk">("single");
  const [bulkDomainQuery, setBulkDomainQuery] = createSignal("");
  const [bulkResults, setBulkResults] = createSignal<DomainSearchResult[]>([]);
  const [searchResult, setSearchResult] = createSignal<DomainSearchResult | null>(null);
  const [orderMode, setOrderMode] = createSignal<"registration" | "transfer">("registration");
  // The contact was typed in the order form before signing in; it is saved when the order is sent.
  const [typedContact, setTypedContact] = createSignal(useGuest());
  const [orderYears, setOrderYears] = createSignal("1");
  const [exactOrderPrice, setExactOrderPrice] = createSignal<number | null>(null);
  const [priceLoading, setPriceLoading] = createSignal(false);
  const [contactId, setContactId] = createSignal("");
  const [authCode, setAuthCode] = createSignal("");
  const [tldAttributes, setTldAttributes] = createSignal<Record<string, string>>({});
  const [contactForm, setContactForm] = createSignal(emptyContactForm);
  const [showContactForm, setShowContactForm] = createSignal(false);
  const [editingContactId, setEditingContactId] = createSignal("");
  const [contactDefault, setContactDefault] = createSignal(false);
  const [initialCheckoutApplied, setInitialCheckoutApplied] = createSignal(false);
  // Name of the domain for which the hosting offer was declined; the offer returns for another name.
  const [hostingOfferDeclinedFor, setHostingOfferDeclinedFor] = createSignal("");

  const load = async () => {
    setLoading(true);
    try {
      const [next, contactData, priceData, entitlementData, shipDomains] = await Promise.all([
        dashProduct<DomainDashResponse>("domain", "api", "/dash", {}, { method: "GET" }),
        dashProduct<{ contacts: DomainContact[] }>("domain", "api", "/contacts", {}, { method: "GET" }),
        dashProduct<{ prices: DomainCatalogPrice[] }>("domain", "search", "/prices", {}, { method: "GET" }),
        dashProduct<{ entitlements: IncludedDomainEntitlement[] }>("domain", "order", "/included-domains", {}, { method: "GET" }).catch(() => ({ entitlements: [] })),
        flow.guest ? [] : loadSpaceshipDomains().catch(() => [] as SpaceshipDomain[]),
      ]);
      setData(next);
      setSpaceshipDomains(shipDomains);
      setContacts(contactData.contacts || []);
      setCatalog(priceData.prices || []);
      setIncludedDomains(entitlementData.entitlements || []);
      setIncludedDomainId((current) => current || entitlementData.entitlements?.find((item) => item.status === "available")?.id || "");
      setSelectedId((current) => current || next.domains.find((domain) => domain.domain_name === requestedService())?.id || next.domains[0]?.id || (shipDomains[0] ? spaceshipRowId(shipDomains[0]) : ""));
      if (!typedContact()) setContactId((current) => current || contactData.contacts?.find((contact) => contact.is_default)?.id || contactData.contacts?.[0]?.id || "");
      void paid.resume({ "domain-renew": (id) => domainRenewal(next.domains.find((domain) => domain.id === id)) });
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to load domains"), subtitle: errorMessage(error) });
    } finally {
      setLoading(false);
    }
  };

  const loadDns = async (domainId: string) => {
    if (!domainId || domainId.startsWith("spaceship:")) {
      setDns(null);
      return;
    }
    setDnsLoading(true);
    try {
      const next = await dashProduct<DnsResponse>("domain", "dns", `/domains/${domainId}/dns`, {}, { method: "GET" });
      setDns(next);
      setNameservers((next.domain.nameservers || next.dns.currentNameservers || []).join("\n"));
    } catch (error) {
      setDns(null);
      setNotice({ kind: "error", title: tr("Unable to load DNS"), subtitle: errorMessage(error) });
    } finally {
      setDnsLoading(false);
    }
  };

  createEffect(on([() => load], () => { void load(); }));
  createEffect(on([selectedId, () => loadDns], () => { void loadDns(selectedId()); }));

  // Keep a domain up to date with the registrar without a button: when the customer opens it,
  // read its status and DNS zone from the registrar in the background (both calls only read
  // from the registrar), at most every 10 minutes per domain, then refresh the page quietly.
  // On failure nothing is shown: the page keeps the stored data.
  createEffect(on([selectedId], () => {
    if (!selectedId() || selectedId().startsWith("spaceship:")) return;
    const last = domainBackgroundSyncAt.get(selectedId()) || 0;
    if (Date.now() - last < domainBackgroundSyncEveryMs) return;
    domainBackgroundSyncAt.set(selectedId(), Date.now());
    let cancelled = false;
    void (async () => {
      try {
        await Promise.allSettled([
          dashProduct("domain", "customer", `/domains/${selectedId()}/sync`, {}),
          dashProduct("domain", "dns", `/domains/${selectedId()}/dns/sync`, {}),
        ]);
        if (cancelled) return;
        const [next, nextDns] = await Promise.all([
          dashProduct<DomainDashResponse>("domain", "api", "/dash", {}, { method: "GET" }),
          dashProduct<DnsResponse>("domain", "dns", `/domains/${selectedId()}/dns`, {}, { method: "GET" }),
        ]);
        if (cancelled) return;
        setData(next);
        setDns(nextDns);
      } catch {
        // Quiet: the stored data stays on screen.
      }
    })();
    onCleanup(() => { cancelled = true; });
  }));

  // `openDomain` decides whether the page of a domain shows. What is on that page reads `selected`, which
  // stays on the last domain: when a Spaceship domain is opened instead, parts of the page that is going
  // away still run once before they are removed, and they need a domain.
  const openDomain = createMemo(() => data()?.domains.find((domain) => domain.id === selectedId()) || null);
  const selected = createMemo<DomainRow | null>((last) => openDomain() || last, null);
  const selectedSpaceship = createMemo(() => spaceshipDomains().find((domain) => spaceshipRowId(domain) === selectedId()) || null);
  const hasDomains = () => Boolean(data()?.domains.length || spaceshipDomains().length);
  const catalogPrice = (domain: DomainRow) => {
    const tld = domain.tld || `.${domain.domain_name.split(".").at(-1)}`;
    return catalog().find((price) => price.tld === tld) || null;
  };
  const selectedCatalog = createMemo(() => selected() ? catalogPrice(selected()!) : null);
  const searchPrice = () => searchResult()?.price || null;
  const domainAvailable = () => Boolean(searchResult()?.registrar?.available || searchResult()?.registrar?.isAvailable);
  const registrationPrice = () => Number(searchResult()?.registrar?.customerPriceUsd ?? searchPrice()?.registration_price_usd ?? 0);
  const renewalPrice = () => Number(searchPrice()?.renewal_price_usd || 0);
  const transferPrice = () => Number(searchPrice()?.transfer_price_usd || 0);
  const displayedOrderPrice = () => Number(exactOrderPrice() || 0);
  const domainFullMicros = () => Math.round(displayedOrderPrice() * 1_000_000);
  const orderUnavailable = () => orderMode() === "registration" && !domainAvailable();
  const domainPromo = createOrderPromo(() => priceLoading() || displayedOrderPrice() <= 0 || orderUnavailable() ? null
    : { product: "domain", choice: `${searchResult()?.domainName}:${orderMode()}:${orderYears()}`, amountMicros: domainFullMicros() });
  const domainDueMicros = () => domainPromo.quote()?.totalMicros ?? domainFullMicros();

  createEffect(on([orderMode, orderYears, () => registrationPrice(), () => searchPrice(), searchResult], () => {
    if (!searchResult() || !searchPrice()) {
      setExactOrderPrice(null);
      return;
    }
    const periods = orderMode() === "registration" ? searchPrice()!.registration_periods : searchPrice()!.transfer_periods;
    const allowedPeriods = periods?.length ? periods : [1];
    const years = Number(orderYears());
    if (!allowedPeriods.includes(years)) {
      setOrderYears(String(allowedPeriods[0]));
      return;
    }
    if (orderMode() === "registration" && searchResult()!.registrar.isPremium) {
      if (years !== 1) {
        setOrderYears("1");
        return;
      }
      setExactOrderPrice(registrationPrice() > 0 ? registrationPrice() : null);
      return;
    }

    let active = true;
    setPriceLoading(true);
    void dashProduct<{ customerPriceUsd: number }>("domain", "pricing", "/", {
      tld: searchPrice()!.tld,
      operation: orderMode(),
      years,
    }).then((result) => {
      if (active) setExactOrderPrice(Number(result.customerPriceUsd || 0) || null);
    }).catch((error) => {
      if (active) {
        setExactOrderPrice(null);
        setNotice({ kind: "warning", title: tr("Exact domain price unavailable"), subtitle: errorMessage(error) });
      }
    }).finally(() => {
      if (active) setPriceLoading(false);
    });
    onCleanup(() => { active = false; });
  }));

  const mutate = async (key: string, action: () => Promise<unknown>, success: string, refreshDns = false) => {
    setBusy(key);
    setNotice(null);
    try {
      await action();
      setNotice({ kind: "success", title: success });
      await load();
      if (refreshDns && selectedId()) await loadDns(selectedId());
    } catch (error) {
      setNotice({ kind: "error", title: tr("Domain operation failed"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const applySearchResult = (result: DomainSearchResult, mode: "registration" | "transfer") => {
    setDomainQuery(result.domainName);
    setSearchResult(result);
    setExactOrderPrice(null);
    setOrderMode(mode);
    setOrderYears(String(
      mode === "transfer"
        ? result.price?.transfer_periods?.[0] || 1
        : result.price?.registration_periods?.[0] || 1
    ));
    setTldAttributes({});
  };

  const searchDomain = async (
    requestedDomain = domainQuery(),
    requestedMode: "registration" | "transfer" = orderMode(),
  ) => {
    const domainName = requestedDomain.trim().toLowerCase();
    if (!domainName) return;
    if (domainName.startsWith(".")) {
      // Only the extension is filled in: the helper text under the field asks for the name.
      const input = document.getElementById("domain-search") as HTMLInputElement | null;
      input?.focus();
      input?.setSelectionRange(0, 0);
      return;
    }
    setBusy("domain-search");
    setSearchResult(null);
    setNotice(null);
    try {
      const result = await dashProduct<{ results: DomainSearchResult[] }>("domain", "search", "/", { domainName });
      const first = result.results?.[0] || null;
      if (first) applySearchResult(first, requestedMode);
      else setNotice({ kind: "warning", title: tr("No domain result returned") });
    } catch (error) {
      setNotice({ kind: "error", title: tr("Domain search failed"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const searchDomainsBulk = async () => {
    const domains = parseDomainSearchInput(bulkDomainQuery());
    if (!domains.length) return;
    setBusy("domain-bulk-search");
    setBulkResults([]);
    setSearchResult(null);
    setNotice(null);
    try {
      const result = await dashProduct<{ results: DomainSearchResult[] }>("domain", "search", "/", { domains });
      setBulkResults(result.results || []);
      if (!result.results?.length) setNotice({ kind: "warning", title: tr("No domain results returned") });
    } catch (error) {
      setNotice({ kind: "error", title: tr("Bulk domain search failed"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  createEffect(on([initialCheckoutApplied, () => searchDomain], () => {
    if (initialCheckoutApplied() || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const requestedDomain = String(params.get("domain") || "").trim().toLowerCase();
    const requestedMode = params.get("mode") === "transfer" ? "transfer" : "registration";
    setOrderMode(requestedMode);
    if (!requestedDomain) {
      setInitialCheckoutApplied(true);
      // From the pricing page: only the extension is known. Prefill it and put the cursor in
      // front of it, so the customer types the name and presses Enter.
      const requestedTld = String(params.get("tld") || "").trim().toLowerCase().replace(/^\.+/, "");
      if (/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(requestedTld)) {
        setDomainSearchMode("single");
        setDomainQuery(`.${requestedTld}`);
        // The search card renders once the domains data has loaded: wait for the field (max 10 s).
        let tries = 0;
        const focusField = () => {
          const input = document.getElementById("domain-search") as HTMLInputElement | null;
          if (!input) {
            if (++tries < 100) window.setTimeout(focusField, 100);
            return;
          }
          input.scrollIntoView({ block: "center" });
          input.focus({ preventScroll: true });
          input.setSelectionRange(0, 0);
        };
        focusField();
      }
      return;
    }
    setInitialCheckoutApplied(true);
    setDomainQuery(requestedDomain);
    void searchDomain(requestedDomain, requestedMode);
  }));

  const openNewContact = () => {
    setEditingContactId("");
    if (!typedContact()) setContactForm(emptyContactForm);
    setTypedContact(false);
    setContactDefault(contacts().length === 0);
    setShowContactForm(true);
  };

  const editContact = (contact: DomainContact) => {
    setEditingContactId(contact.id);
    setContactForm({
      label: contact.label || "Default",
      firstName: contact.first_name || "",
      lastName: contact.last_name || "",
      companyName: contact.company_name || "",
      email: contact.email || "",
      phoneCountryCode: contact.phone_country_code || "",
      phone: contact.phone || "",
      address: contact.address || "",
      city: contact.city || "",
      state: contact.state || "",
      postalCode: contact.postal_code || "",
      country: contact.country || "",
    });
    setContactDefault(Boolean(contact.is_default));
    setShowContactForm(true);
  };

  const saveContact = async () => {
    setBusy("contact-save");
    setNotice(null);
    try {
      const result = editingContactId()
        ? await dashProduct<{ contact: DomainContact }>(
            "domain",
            "api",
            `/contacts/${editingContactId()}`,
            { ...contactForm(), isDefault: contactDefault() },
            { method: "PUT" },
          )
        : await dashProduct<{ contact: DomainContact }>(
            "domain",
            "api",
            "/contacts",
            { ...contactForm(), isDefault: contactDefault() || contacts().length === 0 },
          );
      setContactId(result.contact.id);
      setContactForm(emptyContactForm);
      setEditingContactId("");
      setContactDefault(false);
      setShowContactForm(false);
      setNotice({ kind: "success", title: editingContactId() ? tr("Registrant contact updated") : tr("Registrant contact saved") });
      await load();
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to save registrant contact"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const deleteContact = async (contact: DomainContact) => {
    setBusy(`contact-delete:${contact.id}`);
    setNotice(null);
    try {
      await dashProduct("domain", "api", `/contacts/${contact.id}`, {}, { method: "DELETE" });
      setNotice({ kind: "success", title: tr("Registrant contact deleted") });
      if (contactId() === contact.id) setContactId("");
      await load();
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to delete registrant contact"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const [domainConsent, setDomainConsent] = createSignal(false);
  const contactReady = () => Boolean(contactId()) || (typedContact() && contactComplete(contactForm()));
  // The server already has the code of a transfer it kept as a pending order.
  const transferCodeMissing = (): boolean => orderMode() === "transfer" && authCode().trim().length < 4 && !flow.keptByServer();
  const domainForm = {
    request: () => ({
      domainName: searchResult()?.domainName,
      years: Number(orderYears()),
      contactId: contactId(),
      promoCode: domainPromo.quote()?.code,
      tldAttributes: orderMode() === "registration" ? tldAttributes() : undefined,
      privacyEnabled: true,
      locked: true,
      mode: orderMode(),
    }),
    capture: () => {
      const domainName = searchResult()!.domainName;
      keepTransferCode(domainName, orderMode() === "transfer" ? authCode().trim() : "");
      return {
        domainName,
        mode: orderMode(),
        years: orderYears(),
        attributes: tldAttributes(),
        contactId: contactId(),
        contact: typedContact() ? contactForm() : null,
        ...domainPromo.capture(),
        offerDeclinedFor: hostingOfferDeclinedFor(),
        consent: domainConsent(),
      };
    },
    restore: async (kept: {
      domainName: string; mode: "registration" | "transfer"; years: string; attributes: Record<string, string>; contactId: string;
      contact: typeof emptyContactForm | null; promoCode: string | null; promoRefused?: boolean; offerDeclinedFor: string; consent: boolean;
    }) => {
      batch(() => {
        setDomainSearchMode("single");
        setTypedContact(Boolean(kept.contact));
        setContactForm(kept.contact ?? emptyContactForm);
        if (kept.contact || contacts().some((contact) => contact.id === kept.contactId)) setContactId(kept.contactId);
        setHostingOfferDeclinedFor(kept.offerDeclinedFor);
      });
      await searchDomain(kept.domainName, kept.mode);
      if (searchResult()?.domainName !== kept.domainName) return false;
      batch(() => {
        setOrderYears(kept.years);
        setTldAttributes(kept.attributes);
        setAuthCode(kept.mode === "transfer" ? takeTransferCode(kept.domainName) : "");
        setDomainConsent(kept.consent);
      });
      if (kept.promoCode) await until(() => !priceLoading());
      const refused = await domainPromo.restore(kept);
      if (refused) setNotice({ kind: "warning", title: refused });
      return !refused;
    },
    fullMicros: () => (priceLoading() || displayedOrderPrice() <= 0 ? null : domainFullMicros()),
    amountMicros: () => (priceLoading() || displayedOrderPrice() <= 0 || domainPromo.pending() ? null : domainDueMicros()),
    ready: (): boolean => {
      if (transferCodeMissing()) setNotice({ kind: "warning", title: tr("Transfer authorization code required") });
      return domainConsent() && contactReady() && !orderUnavailable() && !transferCodeMissing();
    },
    pay: (): Promise<void> => submitDomainOrder(),
    notify: setNotice,
  } satisfies OrderForm<any>;
  const flow: OrderFlow = createOrderFlow("domain", domainForm);

  const submitDomainOrder = async () => {
    if (!domainConsent() || !searchResult()?.domainName || !contactReady() || displayedOrderPrice() <= 0) return;
    const requiredAttributes = searchPrice()?.provider_attributes?.filter((attribute) => attribute.isRequired) || [];
    const missing = orderMode() === "registration" && requiredAttributes.find((attribute) => !String(tldAttributes()[attribute.key] || "").trim());
    if (missing) {
      setNotice({ kind: "warning", title: tr("Registry information required"), subtitle: missing.description || missing.key });
      return;
    }
    if (orderMode() === "registration" && searchResult()!.registrar.available !== true && searchResult()!.registrar.isAvailable !== true) {
      setNotice({ kind: "warning", title: tr("This domain is not available for registration") });
      return;
    }
    if (transferCodeMissing()) {
      setNotice({ kind: "warning", title: tr("Transfer authorization code required") });
      return;
    }
    if (flow.guest) return flow.signIn();
    setBusy("domain-order");
    setNotice(null);
    try {
      if (!contactId()) {
        const saved = await dashProduct<{ contact: DomainContact }>("domain", "api", "/contacts", { ...contactForm(), isDefault: contacts().length === 0 });
        batch(() => { setContacts((current) => [...current, saved.contact]); setContactId(saved.contact.id); setTypedContact(false); setContactForm(emptyContactForm); });
      }
      const mode = orderMode();
      const outcome = await flow.order((idempotencyKey) => {
        const { mode: _mode, ...request } = domainForm.request();
        return dashProduct("domain", "order", `/${mode}`, { ...request, expectedPriceUsd: displayedOrderPrice(), authCode: mode === "transfer" ? authCode().trim() : undefined, idempotencyKey });
      });
      if (outcome.status === "asked") return;
      const title = mode === "registration" ? tr("Domain registration submitted") : tr("Domain transfer submitted");
      setNotice(outcome.status === "sent" ? { kind: "success", title } : paidNotice(outcome.status, title));
      setDomainConsent(false);
      setDomainQuery("");
      setSearchResult(null);
      setAuthCode("");
      keepTransferCode("", "");
      setTldAttributes({});
      await load();
    } catch (error) {
      setNotice({ kind: "error", title: tr("Domain order failed"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  // The order kept before signing in or topping up, once the page is loaded.
  onMount(() => void until(() => Boolean(data())).then((loaded) => { if (loaded) void flow.resume(); }));

  const claimIncludedDomain = async () => {
    if (!includedDomainId() || !includedDomainName().trim() || !contactId()) {
      setNotice({ kind: "warning", title: tr("Choose a plan benefit, enter a domain, and select a registrant contact.") });
      return;
    }
    setBusy("included-domain-claim");
    setNotice(null);
    try {
      const selectedBenefit = includedDomains().find((item) => item.id === includedDomainId());
      await dashProduct("domain", "order", "/included-domains/claim", {
        entitlementId: includedDomainId(),
        benefitType: selectedBenefit?.benefitType,
        domainName: includedDomainName().trim(),
        contactId: contactId(),
        idempotencyKey: crypto.randomUUID(),
      });
      const claimedDomain = includedDomainName().trim();
      const resellerSetup = selectedBenefit?.benefitType === "reseller_hosting"
        ? " " + tr("To use {v0} with Reseller Hosting, set its nameservers to {v1}, then open DirectAdmin and add the domain there.", { v0: claimedDomain, v1: selectedBenefit.nameservers?.length ? selectedBenefit.nameservers.join(", ") : tr("the nameservers shown on your Reseller Hosting service") })
        : "";
      setIncludedDomainName("");
      setNotice({ kind: "success", title: tr("Included domain registration submitted"), subtitle: tr("No charge was made. The normal domain renewal price applies after the first year.{v0}", { v0: resellerSetup }) });
      await load();
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to claim included domain"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const paid = createPaidActions({ setBusy, setNotice, reload: load });
  const domainRenewal = (domain: DomainRow | null | undefined): PaidAction | null => {
    const priceUsd = Number((domain && catalogPrice(domain)?.renewal_price_usd) || 0);
    if (!domain || !(priceUsd > 0)) return null;
    return {
      kind: "domain-renew",
      target: domain.id,
      // The registrar moves the date later, so the last renewal order counts too. A refused order is also
      // listed there: read the list again each time.
      state: async () => {
        const now = await dashProduct<DomainDashResponse>("domain", "api", "/dash", {}, { method: "GET" });
        const order = now.orders.find((item) => item.type === "renewal" && item.domain_name === domain.domain_name);
        return [now.domains.find((item) => item.id === domain.id)?.expires_at, order?.id, order?.status].join("|");
      },
      amountMicros: Math.round(priceUsd * 1_000_000),
      returnPath: `/?view=domains&service=${encodeURIComponent(domain.domain_name)}`,
      send: (idempotencyKey) => dashProduct("domain", "order", "/renewal", { domainId: domain.id, years: 1, expectedPriceUsd: priceUsd, idempotencyKey }),
      busy: "domain-renew",
      success: { title: tr("Domain renewal submitted") },
      failure: tr("Domain operation failed"),
    };
  };

  const saveRecord = async () => {
    if (!selectedId() || !recordValue().trim()) return;
    const payload = {
      type: recordType(),
      name: recordName().trim() || "@",
      contents: recordValue().split("\n").map((value) => value.trim()).filter(Boolean),
      ttl: Number(recordTtl() || 3600),
    };
    const editing = Boolean(editingRecordId());
    await mutate(
      editing ? "dns-edit" : "dns-create",
      () => dashProduct(
        "domain",
        "dns",
        editing ? `/domains/${selectedId()}/dns/${editingRecordId()}` : `/domains/${selectedId()}/dns`,
        payload,
        { method: editing ? "PUT" : "POST" },
      ),
      editing ? tr("DNS record updated") : tr("DNS record created"),
      true,
    );
    setEditingRecordId("");
    setRecordType("A");
    setRecordName("@");
    setRecordValue("");
    setRecordTtl("3600");
  };

  const editRecord = (record: DnsRecord) => {
    setEditingRecordId(record.id);
    setRecordType(record.type);
    setRecordName(record.name);
    setRecordValue(record.contents.join("\n"));
    setRecordTtl(String(record.ttl || 3600));
  };

  const retryRecord = async (record: DnsRecord) => {
    await mutate(
      `dns-retry:${record.id}`,
      () => dashProduct(
        "domain",
        "dns",
        `/domains/${selectedId()}/dns/${record.id}/retry`,
        {},
      ),
      "DNS change applied",
      true,
    );
  };

  const saveNameservers = async () => {
    if (!selectedId()) return;
    const values = parseNameserverInput(nameservers());
    if (values.length < 2 || values.length > 13 || values.some((value) => !validNameserverHost(value))) {
      setNotice({ kind: "warning", title: tr("Enter 2 to 13 valid nameservers"), subtitle: tr("Use one fully qualified hostname per line, for example ns1.example.com.") });
      return;
    }
    if (new Set(values).size !== values.length) {
      setNotice({ kind: "warning", title: tr("Nameservers must be unique") });
      return;
    }
    await mutate(
      "nameservers",
      () => dashProduct("domain", "dns", `/domains/${selectedId()}/nameservers`, { nameservers: values }, { method: "PUT" }),
      "Nameservers updated",
      true,
    );
  };

  // Register, transfer and included domains: alone when the customer has no domain yet, a tab otherwise.
  const domainOrderBlock = () => data() ? (
    <>
              {includedDomains().length ? (
                <Tile class="domain-order-card">
                  <div class="section-heading">
                    <div>
                      <h3>{tr("Included hosting domain")}</h3>
                      <p>{tr("Annual paid Shared Hosting and eligible Reseller Hosting plans can include one first-year domain. Renewal after the first year uses the normal domain price.")}</p>
                    </div>
                  </div>
                  {includedDomains().some((item) => item.status === "available") ? (
                    <Grid>
                      <Column sm={4} md={4} lg={5}>
                        <Select data-kh-track="domains.annual_hosting_plan" id="included-domain-entitlement" labelText={tr("Annual hosting plan")} value={includedDomainId()} onChange={(event) => setIncludedDomainId(event.target.value)}>
                          <SelectItem value="" text={tr("Choose a plan benefit")} />
                          {includedDomains().filter((item) => item.status === "available").map((item) => (
                            <SelectItem value={item.id} text={`${item.serviceName} (${item.allowed_tlds.map((tld) => `.${tld}`).join(", ")})`} />
                          ))}
                        </Select>
                      </Column>
                      <Column sm={4} md={4} lg={5}>
                        <TextInput id="included-domain-name" labelText={tr("Domain to claim")} placeholder="example.com" value={includedDomainName()} onChange={(event) => setIncludedDomainName(event.target.value)} />
                      </Column>
                      <Column sm={4} md={4} lg={4}>
                        <Button data-kh-track="domains.claim_free_domain" disabled={!includedDomainId() || !includedDomainName().trim() || !contactId() || busy() === "included-domain-claim"} onClick={() => void claimIncludedDomain()}>
                          {busy() === "included-domain-claim" ? tr("Submitting…") : tr("Claim free domain")}
                        </Button>
                      </Column>
                    </Grid>
                  ) : null}
                  <div class="table-secondary">
                    {includedDomains().map((item) => (
                      <p>
                        <strong>{item.serviceName}:</strong> {item.status === "claimed" ? tr("claimed {v0}", { v0: item.domain_name || "" }) : item.status === "available" ? tr("available for {v0}", { v0: item.allowed_tlds.map((tld) => `.${tld}`).join(", ") }) : tr("expired")}
                        {item.status === "available" && ["pending", "provisioning"].includes(String(item.serviceStatus)) ? tr(", activation in progress") : ""}
                        {item.benefitType === "reseller_hosting" ? tr(". Nameservers: {v0}. After claiming, add the domain in DirectAdmin.", { v0: item.nameservers?.length ? item.nameservers.join(", ") : tr("shown after activation") }) : ""}
                      </p>
                    ))}
                  </div>
                  {!contacts().length ? <p class="table-secondary">{tr("Add a registrant contact below before claiming a domain.")}</p> : null}
                  {includedDomains().some((item) => item.benefitType === "reseller_hosting") ? (
                    <Button data-kh-track="domains.need_help_reseller_hosting" kind="ghost" size="sm" onClick={props.onSupport}>{tr("Need help with Reseller Hosting DNS?")}</Button>
                  ) : null}
                </Tile>
              ) : null}
              {data()!.testMode ? (
                <InlineNotification kind="warning" lowContrast hideCloseButton title={tr("Registrar test mode")} subtitle={tr("Domain operations are currently using the OTE environment.")} />
              ) : null}
              <Tile class="domain-search-workspace domain-order-card">
                <div class="domain-search-workspace__heading">
                  <div class="domain-search-workspace__title">
                    <p class="hosting-order-card__eyebrow">{tr("New domain")}</p>
                    <h3>{tr("Register or transfer a domain")}</h3>
                    <p>{tr("Check one domain or search up to 20 domains at once with live availability and pricing.")}</p>
                  </div>
                  <ContentSwitcher
                    selectedIndex={domainSearchMode() === "bulk" ? 1 : 0}
                    size="sm"
                    aria-label={tr("Domain search mode")}
                    onChange={({ name }) => {
                      const next = name === "bulk" ? "bulk" : "single";
                      setDomainSearchMode(next);
                      setSearchResult(null);
                      if (next === "single") setBulkResults([]);
                    }}
                  >
                    <Switch data-kh-track="domains.single_domain" name="single" text={tr("Single domain")} />
                    <Switch data-kh-track="domains.bulk_search" name="bulk" text={tr("Bulk search")} />
                  </ContentSwitcher>
                </div>

                {domainSearchMode() === "single" ? (
                  <>
                  <div class="domain-search-row">
                    <div class="domain-search-row__field">
                      <TextInput
                        id="domain-search"
                        labelText={tr("Domain name")}
                        placeholder="example.com"
                        value={domainQuery()}
                        onChange={(event) => setDomainQuery(event.target.value)}
                        onKeyDown={(event) => { if (event.key === "Enter") void searchDomain(); }}
                      />
                    </div>
                    <Button data-kh-track="domains.search" size="md" disabled={!domainQuery().trim() || busy() === "domain-search"} onClick={() => void searchDomain()}>
                        {busy() === "domain-search" ? tr("Searching…") : tr("Search")}
                      </Button>
                  </div>
                  {domainQuery().trim().startsWith(".") ? (
                    <p class="domain-search-row__hint">{tr("Type your domain name before")} <strong>{domainQuery().trim()}</strong>, for example mysite{domainQuery().trim()}.</p>
                  ) : null}
                  </>
                ) : (
                  <div class="domain-bulk-search">
                    <TextArea
                      id="domain-bulk-search"
                      labelText={tr("Domains to check")}
                      helperText={tr("Up to 20 unique domains. Separate them with spaces, commas, semicolons, or new lines.")}
                      placeholder={"example.com\nexample.org\nmyproject.cm"}
                      rows={5}
                      value={bulkDomainQuery()}
                      onChange={(event) => setBulkDomainQuery(event.target.value)}
                    />
                    <div class="domain-bulk-search__actions">
                      <span>{parseDomainSearchInput(bulkDomainQuery()).length} / 20 domains</span>
                      <Button data-kh-track="domains.search_domains"
                        size="sm"
                        disabled={!parseDomainSearchInput(bulkDomainQuery()).length || busy() === "domain-bulk-search"}
                        onClick={() => void searchDomainsBulk()}
                      >
                        {busy() === "domain-bulk-search" ? tr("Searching…") : tr("Search domains")}
                      </Button>
                    </div>
                  </div>
                )}

                {domainSearchMode() === "bulk" && bulkResults().length ? (
                  <div class="domain-bulk-results">
                    {bulkResults().map((result) => {
                      const available = Boolean(result.registrar.available || result.registrar.isAvailable);
                      const registration = Number(result.registrar.customerPriceUsd ?? result.price?.registration_price_usd ?? 0);
                      const transfer = Number(result.price?.transfer_price_usd || 0);
                      return (
                        <Tile class="domain-bulk-result">
                          <div class="domain-bulk-result__identity">
                            <strong>{result.domainName}</strong>
                            <div>
                              <Tag class="kh-dot" type={available ? "green" : "red"}>{available ? tr("Available") : tr("Taken")}</Tag>
                              {result.registrar.isPremium ? <Tag type="purple">{tr("Premium")}</Tag> : null}
                            </div>
                          </div>
                          <div class="domain-bulk-result__prices">
                            <span><small>{tr("Registration")}</small><strong>{available && registration > 0 ? moneyUsd(registration) : tr("Unavailable")}</strong></span>
                            <span><small>{tr("Renewal")}</small><strong>{Number(result.price?.renewal_price_usd || 0) > 0 ? moneyUsd(result.price?.renewal_price_usd) : tr("Unavailable")}</strong></span>
                            <span><small>{tr("Transfer")}</small><strong>{transfer > 0 ? moneyUsd(transfer) : tr("Unavailable")}</strong></span>
                          </div>
                          <div class="domain-bulk-result__actions">
                            {available ? (
                              <Button data-kh-track="domains.configure_registration" size="sm" onClick={() => applySearchResult(result, "registration")}>{tr("Configure registration")}</Button>
                            ) : null}
                            {transfer > 0 ? (
                              <Button data-kh-track="domains.configure_transfer" kind={available ? "ghost" : "secondary"} size="sm" onClick={() => applySearchResult(result, "transfer")}>{tr("Configure transfer")}</Button>
                            ) : null}
                          </div>
                        </Tile>
                      );
                    })}
                  </div>
                ) : null}

                {searchResult() ? (
                  <div class="domain-purchase">
                    <Tile class={`domain-purchase__hero ${domainAvailable() ? "" : "domain-purchase__hero--taken"}`}>
                      <div class="domain-purchase__identity">
                        <span class="domain-purchase__logo" aria-hidden="true">
                          <Image src="/globe.svg" alt="" width={28} height={28} />
                        </span>
                        <div>
                          <p class="domain-purchase__eyebrow">{tr("Domain")}</p>
                          {/* Name and status on one line; the tags wrap under a long name. */}
                          <div class="domain-purchase__name-row">
                            <h3>{searchResult()!.domainName}</h3>
                            <div class="domain-purchase__tags">
                              <Tag class="kh-dot" type={domainAvailable() ? "green" : "red"}>{domainAvailable() ? tr("Available") : tr("Taken")}</Tag>
                              {searchResult()!.registrar.isPremium ? <Tag type="purple">{tr("Premium")}</Tag> : null}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div class="domain-purchase__primary-price">
                        <span>{domainAvailable() ? tr("Registration") : tr("Transfer")}</span>
                        <strong>
                          {domainAvailable()
                            ? (registrationPrice() > 0 ? moneyUsd(registrationPrice()) : tr("Price unavailable"))
                            : (transferPrice() > 0 ? moneyUsd(transferPrice()) : "Unavailable")}
                        </strong>
                        <small>{domainAvailable() ? tr("Starting price") : tr("Available only if you own the domain")}</small>
                      </div>
                    </Tile>

                    <div class="domain-purchase__prices" aria-label={tr("Domain pricing")}>
                      <Tile class="domain-purchase__price-card">
                        <span>{tr("Registration")}</span>
                        <strong>{domainAvailable() && registrationPrice() > 0 ? moneyUsd(registrationPrice()) : tr("Unavailable")}</strong>
                        <small>{domainAvailable() ? tr("Current domain") : tr("Domain is already taken")}</small>
                      </Tile>
                      <Tile class="domain-purchase__price-card">
                        <span>{tr("Renewal")}</span>
                        <strong>{renewalPrice() > 0 ? moneyUsd(renewalPrice()) : tr("Unavailable")}</strong>
                        <small>{tr("Catalog renewal price")}</small>
                      </Tile>
                      <Tile class="domain-purchase__price-card">
                        <span>{tr("Transfer")}</span>
                        <strong>{transferPrice() > 0 ? moneyUsd(transferPrice()) : tr("Unavailable")}</strong>
                        <small>{tr("Requires your EPP/auth code")}</small>
                      </Tile>
                    </div>

                    <Grid class="domain-purchase__checkout">
                      <Column sm={4} md={5} lg={10}>
                        <Tile class="domain-purchase__configuration">
                          <div class="domain-purchase__section-head">
                            <div>
                              <p class="domain-purchase__eyebrow">{tr("Purchase")}</p>
                              <h4>{tr("Configure order")}</h4>
                            </div>
                          </div>

                          <Grid condensed>
                            <Column sm={4} md={3} lg={5}>
                              <Select data-kh-track="domains.operation" id="domain-order-mode" labelText={tr("Operation")} value={orderMode()} onChange={(event) => setOrderMode(event.target.value as "registration" | "transfer")}>
                                <SelectItem value="registration" text={domainAvailable() ? tr("Register") : tr("Register (unavailable)")} disabled={!domainAvailable()} />
                                <SelectItem value="transfer" text={tr("Transfer to KmerHosting")} disabled={transferPrice() <= 0} />
                              </Select>
                            </Column>
                            <Column sm={4} md={2} lg={4}>
                              <Select data-kh-track="domains.period" id="domain-order-years" labelText={tr("Period")} value={orderYears()} onChange={(event) => setOrderYears(event.target.value)}>
                                {(orderMode() === "registration" && searchResult()!.registrar.isPremium
                                  ? [1]
                                  : (orderMode() === "registration" ? searchPrice()?.registration_periods : searchPrice()?.transfer_periods)
                                )?.length
                                  ? (orderMode() === "registration" && searchResult()!.registrar.isPremium
                                    ? [1]
                                    : (orderMode() === "registration" ? searchPrice()?.registration_periods : searchPrice()?.transfer_periods)
                                  )?.map((years) => <SelectItem value={String(years)} text={`${years} year${years === 1 ? "" : "s"}`} />)
                                  : <SelectItem value="1" text="1 year" />}
                              </Select>
                            </Column>
                            {flow.guest ? null : <Column sm={4} md={3} lg={7}>
                              <Select data-kh-notrack id="domain-contact" labelText={tr("Registrant contact")} value={contactId()} onChange={(event) => setContactId(event.target.value)}>
                                <SelectItem value="" text={tr("Choose a contact")} />
                                {contacts().map((contact) => <SelectItem value={contact.id} text={`${contact.label}: ${contact.first_name} ${contact.last_name}`} />)}
                              </Select>
                            </Column>}
                          </Grid>

                          {orderMode() === "transfer" ? (
                            <TextInput id="domain-transfer-code" labelText={tr("EPP / transfer authorization code")} value={authCode()} onChange={(event) => setAuthCode(event.target.value)} />
                          ) : null}

                          {orderMode() === "registration" ? searchPrice()?.provider_attributes?.filter((attribute) => attribute.isRequired).map((attribute) => (
                            attribute.options?.length ? (
                              <Select data-kh-notrack
                                id={`domain-attribute-${attribute.key}`}
                                labelText={attribute.description || attribute.key}
                                value={tldAttributes()[attribute.key] || ""}
                                onChange={(event) => setTldAttributes((current) => ({ ...current, [attribute.key]: event.target.value }))}
                              >
                                <SelectItem value="" text={tr("Choose")} />
                                {attribute.options.map((option) => <SelectItem value={option} text={option} />)}
                              </Select>
                            ) : (
                              <TextInput
                                id={`domain-attribute-${attribute.key}`}
                                labelText={attribute.description || attribute.key}
                                value={tldAttributes()[attribute.key] || ""}
                                onChange={(event) => setTldAttributes((current) => ({ ...current, [attribute.key]: event.target.value }))}
                              />
                            )
                          )) : null}

                          {typedContact() && !contactId() ? (
                            <div class="dash-section">
                              <h4>{tr("Registrant contact")}</h4>
                              <RegistrantContactFields idPrefix="domain-registrant" value={contactForm()} onChange={(key, value) => setContactForm((current) => ({ ...current, [key]: value }))} />
                            </div>
                          ) : (
                            <Button data-kh-track="domains.hide_contact_form" kind="ghost" size="sm" onClick={() => showContactForm() ? setShowContactForm(false) : openNewContact()}>
                              {showContactForm() ? tr("Hide contact form") : tr("Manage registrant contacts")}
                            </Button>
                          )}
                        </Tile>
                      </Column>

                      <Column sm={4} md={3} lg={6}>
                        <Tile class="domain-purchase__summary">
                          <div>
                            <p class="domain-purchase__eyebrow">{tr("Order summary")}</p>
                            <h4>{searchResult()!.domainName}</h4>
                          </div>

                          <dl>
                            <div>
                              <dt>{tr("Operation")}</dt>
                              <dd>{orderMode() === "registration" ? tr("Registration") : tr("Transfer")}</dd>
                            </div>
                            <div>
                              <dt>{tr("Period")}</dt>
                              <dd>{orderYears()} year{Number(orderYears()) === 1 ? "" : "s"}</dd>
                            </div>
                            <div>
                              <dt>{tr("WHOIS privacy")}</dt>
                              <dd>{searchPrice()?.supports_privacy === false ? tr("Not supported") : tr("Enabled when supported")}</dd>
                            </div>
                            <div>
                              <dt>{tr("Domain lock")}</dt>
                              <dd>{tr("Enabled")}</dd>
                            </div>
                            {renewalPrice() > 0 ? (
                              <div>
                                <dt>{tr("Renewal")}</dt>
                                <dd>{moneyUsd(renewalPrice())}</dd>
                              </div>
                            ) : null}
                            <PromoLines quote={domainPromo.quote()} />
                          </dl>

                          {/* Last step before paying: the same domain is free for a year with annual shared hosting. */}
                          {orderMode() === "registration" && !orderUnavailable() && !searchResult()!.registrar.isPremium
                            && hostingOfferTlds.includes(String(searchResult()!.domainName.split(".").at(-1) || "").toLowerCase())
                            && hostingOfferDeclinedFor() !== searchResult()!.domainName ? (
                              <div class="domain-purchase__offer" role="note">
                                <strong>{tr("Get this domain free for the first year")}</strong>
                                <p>{tr("It is included with any paid shared hosting plan billed annually. Normal renewal pricing applies after year one.")}</p>
                                <div class="domain-purchase__offer-actions">
                                  <Button data-kh-track="domains.get_hosting_free_domain"
                                    size="sm"
                                    kind="tertiary"
                                    href={`/shared-hosting/?plan=da-starter&months=12&domain=${encodeURIComponent(searchResult()!.domainName)}&domain_mode=included`}
                                  >
                                    {tr("Get hosting + free domain")}
                                  </Button>
                                  <Button data-kh-track="domains.continue_domain_only" size="sm" kind="ghost" onClick={() => setHostingOfferDeclinedFor(searchResult()!.domainName)}>
                                    {tr("Continue with domain only")}
                                  </Button>
                                </div>
                              </div>
                            ) : null}

                          {displayedOrderPrice() > 0 && !orderUnavailable() ? (
                            <PromoCodeField
                              id="domain-order-promo"
                              applied={domainPromo.code()}
                              note={domainPromo.note()}
                              discountLabel={domainPromo.quote() ? `−${moneyMicros(domainPromo.quote()!.discountMicros)}` : null}
                              disabled={priceLoading() || busy() === "domain-order"}
                              onApply={domainPromo.apply}
                              onRemove={domainPromo.remove}
                            />
                          ) : null}

                          <div class="domain-purchase__total">
                            <span>{tr("Due now")}</span>
                            <strong>
                              {orderUnavailable()
                                ? tr("Unavailable")
                                : priceLoading() || domainPromo.pending()
                                  ? tr("Loading…")
                                  : displayedOrderPrice() > 0
                                    ? <PromoTotal quote={domainPromo.quote()} micros={domainFullMicros()} />
                                    : tr("Price unavailable")}
                            </strong>
                          </div>
                          <OrderOpened onOpen={flow.open} />
                          <OrderDue dueMicros={orderUnavailable() || priceLoading() || domainPromo.pending() ? null : domainDueMicros()} balanceMicros={flow.balance()} />

                          <OrderConsent id="domain-order-consent" checked={domainConsent()} onChange={setDomainConsent} />

                          <Button data-kh-notrack
                            size="sm"
                            disabled={
                              !domainConsent() ||
                              !contactReady() ||
                              displayedOrderPrice() <= 0 ||
                              priceLoading() ||
                              domainPromo.pending() ||
                              busy() === "domain-order" ||
                              flow.finishing() ||
                              orderUnavailable() ||
                              transferCodeMissing()
                            }
                            onClick={() => void submitDomainOrder()}
                          >
                            {busy() === "domain-order"
                              ? tr("Submitting…")
                              : priceLoading() || domainPromo.pending()
                                ? tr("Loading exact price…")
                                : orderUnavailable()
                                  ? tr("Registration unavailable")
                                  : tr("Pay {v0} from balance", { v0: moneyMicros(domainDueMicros()) })}
                          </Button>

                          <p class="domain-purchase__fine-print">
                            {tr("Charged to your KmerHosting balance after the final price and registry requirements are validated.")}
                          </p>
                        </Tile>
                      </Column>
                    </Grid>
                  </div>
                ) : null}
              </Tile>
    </>
  ) : null;

  return (
    <Layer withBackground class="dash-section product-workspace">
      <WorkspaceActions>
        <Button data-kh-track="domains.refresh" kind="ghost" size="sm" renderIcon={Renew} onClick={() => void load()} disabled={loading()}>{tr("Refresh")}</Button>
      </WorkspaceActions>
      {data() && !hasDomains() && !flow.guest ? (
        <WorkspaceFigures
          items={[
            [tr("Domains"), data()!.domains.length],
            [tr("Balance"), moneyUsd(data()!.balanceUsd)],
          ]}
        />
      ) : null}

      <WorkspaceNotice notice={notice()} onClose={() => setNotice(null)} />
      <FinishingOrder when={flow.finishing()} />

      {loading() ? <WorkspaceSkeleton /> : data() ? (
        <>
          {hasDomains() ? (
            // Management first: the customer's domains, then registering, contacts and history in tabs.
            <Keyed by={`domains-${orderIntent()}`}><Tabs defaultSelectedIndex={orderIntent() ? 1 : 0}>
              <TabList aria-label={tr("Domains")} contained={false} class="hosting-manage__tabs">
                <Tab data-kh-track="domains.domains">{tr("My domains")}</Tab>
                <Tab data-kh-track="domains.register_transfer">{tr("Register or transfer")}</Tab>
                <Tab data-kh-track="domains.contacts">{tr("Contacts")}</Tab>
                <Tab data-kh-track="domains.orders_activity">{tr("Orders and activity")}</Tab>
              </TabList>
              <TabPanels>
              <TabPanel class="hosting-manage__panel">
                <div class="hosting-manage__stack">
                  {hasDomains() ? (
                    <TableContainer title={tr("Managed domains")}>
                      <Table size="lg">
                        <TableHead>
                          <TableRow>
                            <TableHeader>{tr("Domain")}</TableHeader>
                            <TableHeader>{tr("Status")}</TableHeader>
                            <TableHeader>{tr("Expires")}</TableHeader>
                            <TableHeader>{tr("Auto-renew")}</TableHeader>
                            <TableHeader />
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {data()!.domains.map((domain) => (
                            <TableRow>
                              <TableCell>{domain.domain_name}</TableCell>
                              <TableCell>{statusTag(domain.status)}</TableCell>
                              <TableCell>{formatDate(domain.expires_at)}</TableCell>
                              <TableCell>{domain.auto_renew ? tr("On") : tr("Off")}</TableCell>
                              <TableCell>
                                {selectedId() === domain.id
                                  ? <Tag type="blue" renderIcon={Checkmark}>{tr("Selected")}</Tag>
                                  : <Button data-kh-track="domains.manage" kind="ghost" size="sm" onClick={() => setSelectedId(domain.id)}>{tr("Manage")}</Button>}
                              </TableCell>
                            </TableRow>
                          ))}
                          {spaceshipDomains().map((domain) => (
                            <TableRow>
                              <TableCell>
                                {domain.name}
                                <span class="table-secondary"><Tag class="kh-dot" size="sm" type="gray">Spaceship</Tag></span>
                              </TableCell>
                              <TableCell>{statusTag(domain.status)}</TableCell>
                              <TableCell>{formatDate(domain.expiresAt)}</TableCell>
                              <TableCell>{domain.autoRenew ? tr("On") : tr("Off")}</TableCell>
                              <TableCell>
                                {selectedId() === spaceshipRowId(domain)
                                  ? <Tag type="blue" renderIcon={Checkmark}>{tr("Selected")}</Tag>
                                  : <Button data-kh-track="domains.manage_2" kind="ghost" size="sm" onClick={() => setSelectedId(spaceshipRowId(domain))}>{tr("Manage")}</Button>}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  ) : <EmptyState title={tr("No domains yet")} description={tr("Search above to register a domain or transfer an existing one.")} />}

                  {selectedSpaceship() ? (
                    <Keyed by={selectedSpaceship()?.id}><SpaceshipDomainDetail domain={selectedSpaceship()!} onChanged={() => loadSpaceshipDomains().then((domains) => { setSpaceshipDomains(domains); }).catch(() => undefined)} onSupport={props.onSupport} /></Keyed>
                  ) : null}
                  {openDomain() ? (
                    <DomainAdvancedTools
                      domain={selected()!}
                      contacts={contacts()}
                      onChanged={load}
                      render={(tools, toolsStatus) => (
                        <section class="domain-detail" aria-label={selected()!.domain_name}>
                          <header class="domain-detail__header">
                            <div class="domain-detail__identity">
                              <h3>{selected()!.domain_name}</h3>
                              <div class="domain-detail__tags">
                                {statusTag(selected()!.status, domainStatusLabel(selected()!.status))}
                                <Tag class="kh-dot" size="sm" type={selected()!.auto_renew ? "green" : "gray"}>{selected()!.auto_renew ? tr("Auto-renew on") : tr("Auto-renew off")}</Tag>
                                <Tag class="kh-dot" size="sm" type={selected()!.locked ? "green" : "red"}>{selected()!.locked ? tr("Transfer lock on") : tr("Transfer lock off")}</Tag>
                                <Tag class="kh-dot" size="sm" type={selected()!.privacy_enabled ? "green" : "gray"}>{selected()!.privacy_enabled ? tr("Privacy on") : tr("Privacy off")}</Tag>
                              </div>
                              <MetaLine items={[`Expires ${formatDate(selected()!.expires_at)}`, tr("Last synced {v0}", { v0: formatDate(selected()!.last_synced_at, true) })]} />
                            </div>
                            <div class="domain-detail__actions">
                              <Button data-kh-track="domains.renew_1_year"
                                size="sm"
                                kind="primary"
                                disabled={!selectedCatalog()?.renewal_price_usd || Boolean(busy())}
                                onClick={async () => {
                                  const charge = moneyUsd(selectedCatalog()?.renewal_price_usd);
                                  const confirmed = await confirm({
                                    title: `Renew ${selected()!.domain_name}?`,
                                    amount: charge,
                                    body: <p>{selected()!.domain_name} will be renewed for 1 year.</p>,
                                    acknowledge: tr("I understand that this charge is taken from my balance now and cannot be undone."),
                                    confirmLabel: payLabel(charge),
                                  });
                                  const renewal = confirmed ? domainRenewal(selected()) : null;
                                  if (renewal) void paid.pay(renewal);
                                }}
                              >
                                {selectedCatalog()?.renewal_price_usd ? tr("Renew 1 year for {v0}", { v0: moneyUsd(selectedCatalog()!.renewal_price_usd) }) : tr("Renew")}
                              </Button>
                            </div>
                          </header>
                          {toolsStatus}

                          <Tabs>
                            <TabList aria-label={`${selected()!.domain_name} settings`} contained={false} class="domain-detail__tabs">
                              <Tab data-kh-track="domains.overview">{tr("Overview")}</Tab>
                              <Tab data-kh-track="domains.dns_records">{tr("DNS records")}</Tab>
                              <Tab data-kh-track="domains.nameservers">{tr("Nameservers")}</Tab>
                              <Tab data-kh-track="domains.forwarding">{tr("Forwarding")}</Tab>
                              <Tab data-kh-track="domains.contacts_2">{tr("Contacts")}</Tab>
                              <Tab data-kh-track="domains.glue_hosts">{tr("Glue hosts")}</Tab>
                              <Tab data-kh-track="domains.transfer">{tr("Transfer")}</Tab>
                            </TabList>
                            <TabPanels>
                              <TabPanel class="domain-detail__panel">
                                <div class="domain-settings">
                                  <Tile class="domain-setting">
                                    <span class="domain-setting__label">{tr("Automatic renewal")}</span>
                                    <strong>{selected()!.auto_renew ? tr("On") : tr("Off")}</strong>
                                    <p>{selected()!.auto_renew ? tr("The domain renews from your account credit before it expires.") : tr("The domain expires unless you renew it manually.")}</p>
                                    <Button data-kh-track="domains.disable_auto_renew"
                                      size="sm"
                                      kind="tertiary"
                                      disabled={Boolean(busy())}
                                      onClick={() => void mutate(
                                        "auto-renew",
                                        () => dashProduct("domain", "api", `/domains/${selected()!.id}/auto-renew`, { enabled: !selected()!.auto_renew }, { method: "PUT" }),
                                        `Auto-renew ${selected()!.auto_renew ? "disabled" : "enabled"}`,
                                      )}
                                    >
                                      {selected()!.auto_renew ? tr("Disable auto-renew") : tr("Enable auto-renew")}
                                    </Button>
                                  </Tile>
                                  <Tile class="domain-setting">
                                    <span class="domain-setting__label">{tr("Registrar lock")}</span>
                                    <strong>{selected()!.locked ? tr("Locked") : tr("Unlocked")}</strong>
                                    <p>{selected()!.locked ? tr("Transfers to another registrar are blocked.") : tr("The domain can be transferred away. Lock it unless you are moving it.")}</p>
                                    <Button data-kh-track="domains.unlock_domain"
                                      size="sm"
                                      kind="tertiary"
                                      disabled={Boolean(busy())}
                                      onClick={() => void mutate(
                                        "lock",
                                        () => dashProduct("domain", "customer", `/domains/${selected()!.id}/lock`, { enabled: !selected()!.locked }, { method: "PUT" }),
                                        `Domain ${selected()!.locked ? "unlocked" : "locked"}`,
                                      )}
                                    >
                                      {selected()!.locked ? tr("Unlock domain") : tr("Lock domain")}
                                    </Button>
                                  </Tile>
                                  <Tile class="domain-setting">
                                    <span class="domain-setting__label">{tr("WHOIS privacy")}</span>
                                    <strong>{selected()!.privacy_enabled ? tr("On") : tr("Off")}</strong>
                                    <p>{selected()!.privacy_enabled ? tr("Your contact details are hidden from public WHOIS lookups.") : tr("Your contact details are visible in public WHOIS lookups.")}</p>
                                    <Button data-kh-track="domains.disable_privacy"
                                      size="sm"
                                      kind="tertiary"
                                      disabled={Boolean(busy())}
                                      onClick={() => void mutate(
                                        "privacy",
                                        () => dashProduct("domain", "customer", `/domains/${selected()!.id}/privacy`, { enabled: !selected()!.privacy_enabled }, { method: "PUT" }),
                                        selected()!.privacy_enabled ? tr("WHOIS privacy disabled") : tr("WHOIS privacy enabled"),
                                      )}
                                    >
                                      {selected()!.privacy_enabled ? tr("Disable privacy") : tr("Enable privacy")}
                                    </Button>
                                  </Tile>
                                </div>
                                <Tile class="domain-panel">
                                  <h4>{tr("Registration")}</h4>
                                  <dl class="domain-facts">
                                    <div><dt>{tr("Registered")}</dt><dd>{formatDate(selected()!.registered_at)}</dd></div>
                                    <div><dt>{tr("Expires")}</dt><dd>{formatDate(selected()!.expires_at)}</dd></div>
                                    <div><dt>{tr("Nameservers")}</dt><dd>{selected()!.nameservers?.length ? selected()!.nameservers.join(", ") : "—"}</dd></div>
                                  </dl>
                                </Tile>
                              </TabPanel>

                              <TabPanel class="domain-detail__panel">
                                {dnsLoading() ? <SectionSkeleton table={{ columns: 5, rows: 5 }} /> : dns() ? (
                                  <>
                                    {dns()!.dns.warning ? <InlineNotification kind="warning" lowContrast hideCloseButton title={tr("DNS delegation")} subtitle={dns()!.dns.warning} /> : null}
                                    {dns()!.syncError ? <InlineNotification kind="warning" lowContrast hideCloseButton title={tr("DNS refresh warning")} subtitle={dns()!.syncError} /> : null}

                                    <Tile class="domain-panel">
                                      <h4>{editingRecordId() ? tr("Edit DNS record") : tr("Add DNS record")}</h4>
                                      <Grid>
                                        <Column sm={2} md={2} lg={3}>
                                          <Select data-kh-track="domains.type" id={`dns-type-${selected()!.id}`} labelText={tr("Type")} value={recordType()} onChange={(event) => setRecordType(event.target.value)}>
                                            {["A", "AAAA", "CNAME", "MX", "TXT", "NS", "SRV", "CAA"].map((type) => <SelectItem value={type} text={type} />)}
                                          </Select>
                                        </Column>
                                        <Column sm={2} md={2} lg={4}>
                                          <TextInput id={`dns-name-${selected()!.id}`} labelText={tr("Name")} value={recordName()} onChange={(event) => setRecordName(event.target.value)} />
                                        </Column>
                                        <Column sm={4} md={2} lg={5}>
                                          <TextInput id={`dns-value-${selected()!.id}`} labelText={tr("Value")} value={recordValue()} onChange={(event) => setRecordValue(event.target.value)} />
                                        </Column>
                                        <Column sm={2} md={2} lg={2}>
                                          <TextInput id={`dns-ttl-${selected()!.id}`} labelText="TTL" value={recordTtl()} onChange={(event) => setRecordTtl(event.target.value.replace(/[^0-9]/g, ""))} />
                                        </Column>
                                        <Column sm={2} md={2} lg={2}>
                                          <Button data-kh-track="domains.save_record" size="sm" disabled={!recordValue().trim() || busy() === "dns-create" || busy() === "dns-edit"} onClick={() => void saveRecord()}>
                                            {busy() === "dns-create" || busy() === "dns-edit" ? tr("Saving…") : editingRecordId() ? tr("Save record") : tr("Add record")}
                                          </Button>
                                        </Column>
                                        {editingRecordId() ? (
                                          <Column sm={2} md={2} lg={2}>
                                            <Button data-kh-track="domains.cancel" kind="ghost" size="sm" onClick={() => {
                                              setEditingRecordId("");
                                              setRecordType("A");
                                              setRecordName("@");
                                              setRecordValue("");
                                              setRecordTtl("3600");
                                            }}>
                                              {tr("Cancel")}
                                            </Button>
                                          </Column>
                                        ) : null}
                                      </Grid>
                                    </Tile>

                                    <TableContainer title={tr("DNS records")}>
                                      <Table size="lg">
                                        <TableHead>
                                          <TableRow>
                                            <TableHeader>{tr("Name")}</TableHeader>
                                            <TableHeader>{tr("Type")}</TableHeader>
                                            <TableHeader>{tr("Value")}</TableHeader>
                                            <TableHeader>TTL</TableHeader>
                                            <TableHeader>{tr("Status")}</TableHeader>
                                            <TableHeader />
                                          </TableRow>
                                        </TableHead>
                                        <TableBody>
                                          {dns()!.records.map((record) => (
                                            <TableRow>
                                              <TableCell>{record.name}</TableCell>
                                              <TableCell>{record.type}</TableCell>
                                              <TableCell>{record.contents.join(", ")}</TableCell>
                                              <TableCell>{record.ttl}</TableCell>
                                              <TableCell>{statusTag(record.status)}</TableCell>
                                              <TableCell>
                                                {isSystemDnsRecord(record) ? (
                                                  <Tag type="gray">{tr("Read only")}</Tag>
                                                ) : (
                                                  <>
                                                    {["failed", "pending", "deleting"].includes(String(record.status).toLowerCase()) ? (
                                                      <Button data-kh-track="domains.retry"
                                                        kind="tertiary"
                                                        size="sm"
                                                        disabled={busy() === `dns-retry:${record.id}`}
                                                        onClick={() => void retryRecord(record)}
                                                      >
                                                        {tr("Retry")}
                                                      </Button>
                                                    ) : (
                                                      <Button data-kh-track="domains.edit" kind="ghost" size="sm" onClick={() => editRecord(record)}>{tr("Edit")}</Button>
                                                    )}
                                                    <Button data-kh-track="domains.delete"
                                                      kind="danger--ghost"
                                                      size="sm"
                                                      renderIcon={TrashCan}
                                                      disabled={busy() === `dns-delete:${record.id}`}
                                                      onClick={async () => {
                                                        const confirmed = await confirm({ title: tr("Delete the {v0} record {v1}?", { v0: record.type, v1: record.name }), body: <p>{record.contents.join(", ")}</p>, warning: tr("Services that rely on this record may stop working."), confirmLabel: tr("Delete record"), danger: true });
                                                        if (!confirmed) return;
                                                        void mutate(
                                                        `dns-delete:${record.id}`,
                                                        () => dashProduct("domain", "dns", `/domains/${selected()!.id}/dns/${record.id}`, {}, { method: "DELETE" }),
                                                        "DNS record deleted",
                                                        true,
                                                      );
                                                      }}
                                                    >
                                                      {tr("Delete")}
                                                    </Button>
                                                  </>
                                                )}
                                              </TableCell>
                                            </TableRow>
                                          ))}
                                        </TableBody>
                                      </Table>
                                    </TableContainer>
                                  </>
                                ) : null}
                              </TabPanel>

                              <TabPanel class="domain-detail__panel">
                                <Tile class="domain-panel">
                                  <h4>{tr("Nameservers")}</h4>
                                  <p class="table-secondary">{tr("Point the domain at the DNS servers that should answer for it.")}</p>
                                  <TextArea
                                    id={`domain-nameservers-${selected()!.id}`}
                                    labelText={tr("Nameservers")}
                                    helperText={tr("Enter one fully qualified nameserver per line.")}
                                    rows={4}
                                    value={nameservers()}
                                    onChange={(event) => setNameservers(event.target.value)}
                                  />
                                  <Button data-kh-track="domains.save_nameservers" size="sm" disabled={busy() === "nameservers"} onClick={() => void saveNameservers()}>{tr("Save nameservers")}</Button>
                                </Tile>
                              </TabPanel>

                              <TabPanel class="domain-detail__panel">{tools.forwarding}</TabPanel>
                              <TabPanel class="domain-detail__panel">{tools.contacts}</TabPanel>
                              <TabPanel class="domain-detail__panel">{tools.glue}</TabPanel>
                              <TabPanel class="domain-detail__panel">{tools.transfer}</TabPanel>
                            </TabPanels>
                          </Tabs>
                        </section>
                      )}
                    />
                  ) : null}
                </div>
              </TabPanel>
              <TabPanel class="hosting-manage__panel">
                <div class="hosting-manage__stack">
                  {domainOrderBlock()}
                </div>
              </TabPanel>
              <TabPanel class="hosting-manage__panel">
                <div class="hosting-manage__stack">
                  <Tile>
                    <div class="section-heading">
                      <div>
                        <h3>{tr("Registrant contacts")}</h3>
                        <p>{tr("Contacts are reused for domain registrations and transfers.")}</p>
                      </div>
                      <Button data-kh-notrack kind="ghost" size="sm" onClick={() => showContactForm() ? setShowContactForm(false) : openNewContact()}>
                        {showContactForm() ? tr("Close form") : tr("Add contact")}
                      </Button>
                    </div>

                    {showContactForm() ? (
                      <div class="dash-section">
                        <h4>{editingContactId() ? tr("Edit registrant contact") : tr("New registrant contact")}</h4>
                        <Grid>
                          {([
                            ["label", "Label"], ["firstName", "First name"], ["lastName", "Last name"], ["companyName", "Company (optional)"],
                            ["email", "Email"], ["phoneCountryCode", "Phone country code"], ["phone", "Phone"], ["address", "Address"],
                            ["city", "City"], ["state", "State / region"], ["postalCode", "Postal code"], ["country", "Country code (2 letters)"],
                          ] as Array<[keyof typeof contactForm, string]>).map(([key, label]) => (
                            <Column sm={4} md={4} lg={5}>
                              <TextInput
                                id={`domain-contact-${key}`}
                                labelText={label}
                                value={contactForm()[key]}
                                onChange={(event) => setContactForm((current) => ({ ...current, [key]: event.target.value }))}
                              />
                            </Column>
                          ))}
                        </Grid>
                        <Checkbox data-kh-notrack
                          id="domain-contact-default"
                          labelText={tr("Use as default registrant contact")}
                          checked={contactDefault()}
                          onChange={(_event, value) => setContactDefault(Boolean(value.checked))}
                        />
                        <div class="button-row">
                          <Button data-kh-notrack size="sm" disabled={busy() === "contact-save"} onClick={() => void saveContact()}>
                            {busy() === "contact-save" ? tr("Saving…") : editingContactId() ? tr("Update contact") : tr("Save contact")}
                          </Button>
                          <Button data-kh-track="domains.cancel_2" kind="ghost" size="sm" onClick={() => { setShowContactForm(false); setEditingContactId(""); setContactForm(emptyContactForm); }}>
                            {tr("Cancel")}
                          </Button>
                        </div>
                      </div>
                    ) : null}

                    {contacts().length ? (
                      <TableContainer>
                        <Table size="sm">
                          <TableHead>
                            <TableRow>
                              <TableHeader>{tr("Contact")}</TableHeader>
                              <TableHeader>{tr("Email")}</TableHeader>
                              <TableHeader>{tr("Location")}</TableHeader>
                              <TableHeader />
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {contacts().map((contact) => (
                              <TableRow>
                                <TableCell><strong>{contact.first_name} {contact.last_name}</strong><span class="table-secondary">{contact.label}{contact.is_default ? " (default)" : ""}</span></TableCell>
                                <TableCell>{contact.email}</TableCell>
                                <TableCell>{[contact.city, contact.country].filter(Boolean).join(", ") || "—"}</TableCell>
                                <TableCell>
                                  <Button data-kh-notrack kind="ghost" size="sm" onClick={() => editContact(contact)}>{tr("Edit")}</Button>
                                  <Button data-kh-notrack
                                    kind="danger--ghost"
                                    size="sm"
                                    renderIcon={TrashCan}
                                    disabled={busy() === `contact-delete:${contact.id}`}
                                    onClick={() => void deleteContact(contact)}
                                  >
                                    {tr("Delete")}
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </TableContainer>
                    ) : <p class="table-secondary">{tr("No registrant contacts yet.")}</p>}
                  </Tile>
                </div>
              </TabPanel>
              <TabPanel class="hosting-manage__panel">
                <div class="hosting-manage__stack">
                            {data()!.orders?.length ? (
                              <TableContainer title={tr("Recent domain orders")}>
                                <Table size="sm">
                                  <TableHead>
                                    <TableRow>
                                      <TableHeader>{tr("Order")}</TableHeader>
                                      <TableHeader>{tr("Domain")}</TableHeader>
                                      <TableHeader>{tr("Operation")}</TableHeader>
                                      <TableHeader>{tr("Amount")}</TableHeader>
                                      <TableHeader>{tr("Status")}</TableHeader>
                                      <TableHeader>{tr("Date")}</TableHeader>
                                    </TableRow>
                                  </TableHead>
                                  <TableBody>
                                    {data()!.orders.map((order) => (
                                      <TableRow>
                                        <TableCell>{order.order_number || "—"}</TableCell>
                                        <TableCell>{order.domain_name}</TableCell>
                                        <TableCell>{readable(order.type)}</TableCell>
                                        <TableCell>{moneyUsd(order.price_usd)}</TableCell>
                                        <TableCell>{statusTag(order.status)}</TableCell>
                                        <TableCell>{formatDate(order.created_at)}</TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              </TableContainer>
                            ) : null}
                  <DomainActivity />
                </div>
              </TabPanel>
              </TabPanels>
            </Tabs></Keyed>
          ) : (
            <>
              {domainOrderBlock()}
              {flow.guest ? null : <Tile>
                <div class="section-heading">
                  <div>
                    <h3>{tr("Registrant contacts")}</h3>
                    <p>{tr("Contacts are reused for domain registrations and transfers.")}</p>
                  </div>
                  <Button data-kh-notrack kind="ghost" size="sm" onClick={() => showContactForm() ? setShowContactForm(false) : openNewContact()}>
                    {showContactForm() ? tr("Close form") : tr("Add contact")}
                  </Button>
                </div>

                {showContactForm() ? (
                  <div class="dash-section">
                    <h4>{editingContactId() ? tr("Edit registrant contact") : tr("New registrant contact")}</h4>
                    <Grid>
                      {([
                        ["label", "Label"], ["firstName", "First name"], ["lastName", "Last name"], ["companyName", "Company (optional)"],
                        ["email", "Email"], ["phoneCountryCode", "Phone country code"], ["phone", "Phone"], ["address", "Address"],
                        ["city", "City"], ["state", "State / region"], ["postalCode", "Postal code"], ["country", "Country code (2 letters)"],
                      ] as Array<[keyof typeof contactForm, string]>).map(([key, label]) => (
                        <Column sm={4} md={4} lg={5}>
                          <TextInput
                            id={`domain-contact-${key}`}
                            labelText={label}
                            value={contactForm()[key]}
                            onChange={(event) => setContactForm((current) => ({ ...current, [key]: event.target.value }))}
                          />
                        </Column>
                      ))}
                    </Grid>
                    <Checkbox data-kh-notrack
                      id="domain-contact-default"
                      labelText={tr("Use as default registrant contact")}
                      checked={contactDefault()}
                      onChange={(_event, value) => setContactDefault(Boolean(value.checked))}
                    />
                    <div class="button-row">
                      <Button data-kh-notrack size="sm" disabled={busy() === "contact-save"} onClick={() => void saveContact()}>
                        {busy() === "contact-save" ? tr("Saving…") : editingContactId() ? tr("Update contact") : tr("Save contact")}
                      </Button>
                      <Button data-kh-track="domains.cancel_3" kind="ghost" size="sm" onClick={() => { setShowContactForm(false); setEditingContactId(""); setContactForm(emptyContactForm); }}>
                        {tr("Cancel")}
                      </Button>
                    </div>
                  </div>
                ) : null}

                {contacts().length ? (
                  <TableContainer>
                    <Table size="sm">
                      <TableHead>
                        <TableRow>
                          <TableHeader>{tr("Contact")}</TableHeader>
                          <TableHeader>{tr("Email")}</TableHeader>
                          <TableHeader>{tr("Location")}</TableHeader>
                          <TableHeader />
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {contacts().map((contact) => (
                          <TableRow>
                            <TableCell><strong>{contact.first_name} {contact.last_name}</strong><span class="table-secondary">{contact.label}{contact.is_default ? " (default)" : ""}</span></TableCell>
                            <TableCell>{contact.email}</TableCell>
                            <TableCell>{[contact.city, contact.country].filter(Boolean).join(", ") || "—"}</TableCell>
                            <TableCell>
                              <Button data-kh-notrack kind="ghost" size="sm" onClick={() => editContact(contact)}>{tr("Edit")}</Button>
                              <Button data-kh-notrack
                                kind="danger--ghost"
                                size="sm"
                                renderIcon={TrashCan}
                                disabled={busy() === `contact-delete:${contact.id}`}
                                onClick={() => void deleteContact(contact)}
                              >
                                {tr("Delete")}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                ) : <p class="table-secondary">{tr("No registrant contacts yet.")}</p>}
              </Tile>}
            </>
          )}
        </>
      ) : null}
    </Layer>
  );
}

type EmailPlan = {
  id: string;
  name: string;
  monthly_price: number;
  mailbox_limit: number;
  storage_bytes_per_mailbox: number;
  overage_per_gb_month: number | null;
  description: string;
  features: unknown;
  domain_limit: number;
};
type EmailTerm = { months: number; label: string; discount_percent: number };
type EmailCatalog = { plans: EmailPlan[]; terms: EmailTerm[] };
type EmailService = {
  id: string;
  domain_name: string;
  status: string;
  renews_at: string | null;
  mailbox_limit: number | null;
  storage_bytes_per_mailbox: number | null;
  term_months?: number;
  mailu_domain_created?: boolean;
  auto_renew?: boolean;
  cancellation_requested_at?: string | null;
  cancel_at?: string | null;
  eh_plans?: EmailPlan | null;
};
type Mailbox = {
  id: string;
  service_id: string;
  email: string;
  local_part: string;
  display_name: string | null;
  quota_bytes: number | null;
  storage_addon_blocks?: number | null;
  used_bytes?: number | null;
  imap_enabled?: boolean;
  pop3_enabled?: boolean;
  enabled?: boolean;
  created_at?: string;
};
type EmailStorageQuote = {
  blocks: number;
  gbPerBlock: number;
  monthlyPrice: number;
  currentBlocks: number;
  targetBlocks: number;
  currentQuotaBytes: number;
  targetQuotaBytes: number;
  charge: number;
  remainingFraction: number;
  billingMonths: number;
  nextRenewalStorageAddonAmount: number;
  renewsAt: string;
  email: string;
  serviceId: string;
};
type EmailDnsSummary = { verifiedCount: number; totalCount: number; allVerified: boolean };
type EmailNameserverCheck = { ok: boolean; required?: string[]; nameservers?: string[]; missing?: string[]; zone?: string };
type EmailInvoice = {
  id: string;
  invoice_number?: string;
  description?: string;
  total_amount?: number;
  status?: string;
  issued_at?: string;
};
type EmailNotification = {
  id: string;
  title?: string;
  message?: string;
  created_at?: string;
  read_at?: string | null;
};
type EmailTransaction = {
  id: string;
  reason?: string;
  transaction_type?: string;
  amount?: number;
  balance_after?: number;
  created_at?: string;
};
type EmailDashResponse = {
  ok: boolean;
  wallet: { balance?: number } | null;
  services: EmailService[];
  mailboxes: Mailbox[];
  invoices: EmailInvoice[];
  notifications: EmailNotification[];
};

const EMAIL_WEBMAIL_URL = "https://mail.kmerhosting.com";

function emailBytes(value: unknown) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount) || amount <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(amount) / Math.log(1024)));
  return `${(amount / 1024 ** index).toFixed(index >= 2 ? 1 : 0)} ${units[index]}`;
}

function emailDnsCsv(records: Array<Record<string, unknown>>) {
  const quote = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const rows = [
    ["Type", "Name / Host", "Value / Target", "Priority", "Status"],
    ...records.map((record) => [
      record.record_type || record.type || "",
      record.hostname || record.name || "",
      record.value || record.content || "",
      record.priority ?? "",
      record.status || "",
    ]),
  ];
  return "\uFEFF" + rows.map((row) => row.map(quote).join(",")).join("\r\n") + "\r\n";
}

export function EmailHostingWorkspace() {
  // Opened from the header "Create" menu: start on the order tab.
  const orderIntent = createOrderIntent();
  const dashProduct = useProductApi();
  const [data, setData] = createSignal<EmailDashResponse | null>(null);
  const [catalog, setCatalog] = createSignal<EmailCatalog>({ plans: [], terms: [] });
  const [loading, setLoading] = createSignal(true);
  const [serviceId, setServiceId] = createSignal("");
  const [dnsRecords, setDnsRecords] = createSignal<Array<Record<string, unknown>>>([]);
  const [dnsSummary, setDnsSummary] = createSignal<EmailDnsSummary | null>(null);
  const [nameserverCheck, setNameserverCheck] = createSignal<EmailNameserverCheck | null>(null);
  const [notice, setNotice] = createSignal<Notice>(null);
  const [busy, setBusy] = createSignal("");
  const [localPart, setLocalPart] = createSignal("");
  const [displayName, setDisplayName] = createSignal("");
  const [mailboxPassword, setMailboxPassword] = createSignal("");
  const [passwordMailboxId, setPasswordMailboxId] = createSignal("");
  const [mailboxStorage, setMailboxStorage] = createSignal<{ mailboxId: string; quote: EmailStorageQuote } | null>(null);
  const [orderPlanId, setOrderPlanId] = createSignal("");
  const [orderTerm, setOrderTerm] = createSignal("1");
  const [orderDomain, setOrderDomain] = createSignal("");
  const [transactions, setTransactions] = createSignal<EmailTransaction[]>([]);
  const [initialEmailOrderApplied, setInitialEmailOrderApplied] = createSignal(false);

  const load = async () => {
    setLoading(true);
    try {
      const [next, catalogData, transactionData] = await Promise.all([
        dashProduct<EmailDashResponse>("emails", "api", "/", { action: "dashboard" }),
        dashProduct<EmailCatalog>("emails", "catalog", "/", {}),
        dashProduct<{ transactions?: EmailTransaction[] }>("emails", "api", "/", { action: "wallet_transactions" }).catch(() => ({ transactions: [] })),
      ]);
      setData(next);
      setCatalog(catalogData);
      setServiceId((current) => current || next.services.find((service) => service.domain_name === requestedService())?.id || next.services[0]?.id || "");
      setOrderPlanId((current) => current || catalogData.plans[0]?.id || "");
      setOrderTerm((current) => current || String(catalogData.terms[0]?.months || 1));
      setTransactions(transactionData.transactions || []);
      void paid.resume({
        "email-renew": (id) => {
          const service = next.services.find((item) => item.id === id);
          return service && emailRenewal(service, emailRenewalPriceOf(service));
        },
        "mailbox-storage": (id) => mailboxStorageAction(next.mailboxes.find((mailbox) => mailbox.id === id)),
      });
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to load Email Hosting"), subtitle: errorMessage(error) });
    } finally {
      setLoading(false);
    }
  };

  const loadDns = async (id: string) => {
    if (!id) {
      setDnsRecords([]);
      setDnsSummary(null);
      setNameserverCheck(null);
      return;
    }
    try {
      const result = await dashProduct<{ records?: Array<Record<string, unknown>> }>("emails", "api", "/", { action: "service_dns", serviceId: id });
      setDnsRecords(result.records || []);
    } catch {
      setDnsRecords([]);
    }
  };

  createEffect(on([() => load], () => { void load(); }));
  createEffect(on([serviceId, () => loadDns], () => { void loadDns(serviceId()); }));

  createEffect(on([catalog, initialEmailOrderApplied], () => {
    if (initialEmailOrderApplied() || !catalog().plans.length || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const requestedPlan = String(params.get("plan") || "").trim();
    const requestedTerm = periodOfLink(catalog().terms.map((item) => item.months)) ?? 1;
    const requestedDomain = String(params.get("domain") || "").trim().toLowerCase();
    const plan = catalog().plans.find((item) => item.id === requestedPlan);
    const term = catalog().terms.find((item) => item.months === requestedTerm);
    if (plan) setOrderPlanId(plan.id);
    if (term) setOrderTerm(String(term.months));
    if (requestedDomain) setOrderDomain(requestedDomain);
    setInitialEmailOrderApplied(true);
  }));

  const selected = createMemo(() => data()?.services.find((service) => service.id === serviceId()) || null);
  const mailboxes = createMemo(() => (data()?.mailboxes || []).filter((mailbox) => !serviceId() || mailbox.service_id === serviceId()));
  const orderPlan = createMemo(() => catalog().plans.find((plan) => plan.id === orderPlanId()) || null);
  const orderTermData = createMemo(() => catalog().terms.find((term) => term.months === Number(orderTerm())) || null);
  const orderFullTotal = () => orderPlan() && orderTermData()
    ? Math.round(Number(orderPlan()!.monthly_price) * orderTermData()!.months * (1 - Number(orderTermData()!.discount_percent || 0) / 100) * 100) / 100
    : 0;
  const orderFullMicros = () => Math.round(orderFullTotal() * 1_000_000);
  // Not before the plan and period of the link are chosen.
  const emailPromo = createOrderPromo(() => !initialEmailOrderApplied() || orderFullTotal() <= 0 ? null
    : { product: "email", choice: orderPlanId(), months: Number(orderTerm()), amountMicros: orderFullMicros() });
  const orderDueMicros = () => emailPromo.quote()?.totalMicros ?? orderFullMicros();

  // Same formula as the renewal itself: plan price for the billing period, term discount, storage add-ons.
  const emailRenewalPriceOf = (service: EmailService) => {
    if (!service.eh_plans) return 0;
    const months = Number(service.term_months || 1);
    const discount = Number(catalog().terms.find((term) => term.months === months)?.discount_percent || 0);
    const addonBlocks = (data()?.mailboxes || []).filter((mailbox) => mailbox.service_id === service.id).reduce((sum, mailbox) => sum + Number(mailbox.storage_addon_blocks || 0), 0);
    return Math.round((Number(service.eh_plans.monthly_price) * months * (1 - discount / 100) + addonBlocks * months) * 100) / 100;
  };
  const emailRenewalPrice = createMemo(() => selected() ? emailRenewalPriceOf(selected()!) : 0);

  const mutate = async (key: string, action: () => Promise<unknown>, success: string, refreshDns = false) => {
    setBusy(key);
    setNotice(null);
    try {
      await action();
      setNotice({ kind: "success", title: success });
      await load();
      if (refreshDns && serviceId()) await loadDns(serviceId());
    } catch (error) {
      setNotice({ kind: "error", title: tr("Email Hosting operation failed"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const verifyEmailDns = async () => {
    if (!serviceId()) return;
    setBusy("verify-dns");
    setNotice(null);
    try {
      const result = await dashProduct<{
        records?: Array<Record<string, unknown>>;
        summary?: EmailDnsSummary;
        nameserverCheck?: EmailNameserverCheck;
      }>("emails", "api", "/", { action: "verify_dns", serviceId: serviceId() });
      setDnsRecords(result.records || []);
      setDnsSummary(result.summary || null);
      setNameserverCheck(result.nameserverCheck || null);
      setNotice({
        kind: result.summary?.allVerified && result.nameserverCheck?.ok ? "success" : "info",
        title: result.summary?.allVerified && result.nameserverCheck?.ok ? tr("Email DNS is ready") : tr("DNS verification updated"),
      });
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to verify Email DNS"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const syncEmailDns = async () => {
    if (!serviceId()) return;
    setBusy("sync-dns");
    setNotice(null);
    try {
      await dashProduct("emails", "api", "/", { action: "sync_dns", serviceId: serviceId() });
      await loadDns(serviceId());
      setNotice({ kind: "success", title: tr("Email DNS records synchronized") });
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to synchronize Email DNS"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const sendEmailDnsHelp = async () => {
    if (!serviceId()) return;
    setBusy("dns-help");
    setNotice(null);
    try {
      await dashProduct("emails", "api", "/", { action: "send_dns_help", serviceId: serviceId() });
      setNotice({ kind: "success", title: tr("DNS support request sent"), subtitle: tr("KmerHosting Support received the current DNS records.") });
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to send DNS support request"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const downloadEmailDns = () => {
    if (!dnsRecords().length || !selected()) return;
    const blob = new Blob([emailDnsCsv(dnsRecords())], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${selected()!.domain_name.replace(/[^a-z0-9.-]+/gi, "-")}-dns-records.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const [emailConsent, setEmailConsent] = createSignal(false);
  const emailForm = {
    request: () => ({
      planId: orderPlanId(),
      termMonths: Number(orderTerm()),
      domainName: orderDomain().trim().toLowerCase(),
      promoCode: emailPromo.quote()?.code,
    }),
    capture: () => ({
      planId: orderPlanId(), term: orderTerm(), domain: orderDomain(), ...emailPromo.capture(), consent: emailConsent(),
    }),
    restore: async (kept: { planId: string; term: string; domain: string; promoCode: string | null; promoRefused?: boolean; consent: boolean }) => {
      batch(() => {
        setOrderPlanId(kept.planId);
        setOrderTerm(kept.term);
        setOrderDomain(kept.domain);
        setEmailConsent(kept.consent);
      });
      if (!orderPlan() || !orderTermData()) {
        setNotice({ kind: "warning", title: tr("Price unavailable") });
        return false;
      }
      const refused = await emailPromo.restore(kept);
      if (refused) setNotice({ kind: "warning", title: refused });
      return !refused;
    },
    fullMicros: () => orderFullTotal() > 0 ? orderFullMicros() : null,
    amountMicros: () => orderFullTotal() > 0 && !emailPromo.pending() ? orderDueMicros() : null,
    ready: (): boolean => emailConsent() && Boolean(orderDomain().trim()),
    pay: (): Promise<void> => purchaseEmailHosting(),
    notify: setNotice,
  } satisfies OrderForm<any>;
  const flow: OrderFlow = createOrderFlow("email", emailForm);
  const purchaseEmailHosting = async () => {
    if (!emailConsent() || !orderPlanId() || !orderDomain().trim()) return;
    if (flow.guest) return flow.signIn();
    setBusy("email-purchase");
    setNotice(null);
    try {
      // This request has no idempotency key: the server refuses a second service on the same domain.
      const outcome = await flow.order(async () => {
        const result = await dashProduct<{ status?: string; total?: number; balance?: number }>("emails", "api", "/", { action: "purchase_service", ...emailForm.request() });
        const shortage = shortageOfEmailOrder(result);
        if (shortage) throw new DashAuthError(tr("Not enough credit. Add credit to continue."), "insufficient_balance", { requiredMicros: shortage.amountMicros, balanceMicros: shortage.balanceMicros }, 409);
      });
      if (outcome.status === "asked") return;
      setOrderDomain("");
      setEmailConsent(false);
      setNotice({ kind: "success", title: tr("Email Hosting order paid"), subtitle: tr("Provisioning has started.") });
      await load();
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to order Email Hosting"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };
  // The order kept before signing in or topping up, once the page is loaded.
  onMount(() => void until(() => Boolean(data()) && initialEmailOrderApplied()).then((loaded) => { if (loaded) void flow.resume(); }));

  const markEmailNotificationRead = async (id: string) => {
    setBusy(`notification:${id}`);
    try {
      await dashProduct("emails", "api", "/", { action: "mark_notification_read", id });
      await load();
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to update notification"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const quoteMailboxStorage = async (mailboxId: string) => {
    setBusy(`storage-quote:${mailboxId}`);
    setNotice(null);
    try {
      const result = await dashProduct<EmailStorageQuote>("emails", "storage", "/quote", {
        mailboxId,
        blocks: 1,
      });
      setMailboxStorage({ mailboxId, quote: result });
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to quote mailbox storage"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const paid = createPaidActions({ setBusy, setNotice, reload: async () => { setMailboxStorage(null); await load(); } });
  const mailboxStorageAction = (mailbox: Mailbox | null | undefined, quote?: EmailStorageQuote): PaidAction | null => {
    const service = data()?.services.find((item) => item.id === mailbox?.service_id);
    if (!mailbox || !service) return null;
    return {
      kind: "mailbox-storage",
      target: mailbox.id,
      state: () => String(mailbox.storage_addon_blocks || 0),
      amountMicros: Math.round(Number(quote?.charge || 0) * 1_000_000),
      price: async () => Number((await dashProduct<EmailStorageQuote>("emails", "storage", "/quote", { mailboxId: mailbox.id, blocks: 1 })).charge) * 1_000_000,
      returnPath: `/?view=email-hosting&service=${encodeURIComponent(service.domain_name)}`,
      send: (idempotencyKey) => dashProduct("emails", "storage", "/add", { mailboxId: mailbox.id, blocks: 1, idempotencyKey }),
      busy: `storage-add:${mailbox.id}`,
      success: { title: tr("Storage added"), subtitle: mailbox.email },
      failure: tr("Unable to add mailbox storage"),
    };
  };

  const addMailboxStorage = async () => {
    if (!mailboxStorage()) return;
    const action = mailboxStorageAction(data()?.mailboxes.find((mailbox) => mailbox.id === mailboxStorage()!.mailboxId), mailboxStorage()!.quote);
    if (action) await paid.pay(action);
  };

  const createMailbox = async () => {
    if (!serviceId() || !localPart().trim() || mailboxPassword().length < 10) return;
    await mutate(
      "create-mailbox",
      () => dashProduct("emails", "api", "/", {
        action: "create_mailbox",
        serviceId: serviceId(),
        localPart: localPart().trim(),
        displayName: displayName().trim(),
        password: mailboxPassword(),
      }),
      "Mailbox created",
    );
    setLocalPart("");
    setDisplayName("");
    setMailboxPassword("");
  };

  // The order form: alone when the customer has no service yet, last tab otherwise.
  const emailOrderCard = () => data() ? (
    <Tile class="hosting-order-card email-order-card">
      <OrderOpened onOpen={flow.open} />
      <div class="hosting-order-card__heading">
        <div>
          <p class="hosting-order-card__eyebrow">{tr("New email service")}</p>
          <h3>{tr("Order Email Hosting")}</h3>
          <p>{tr("Choose a plan, billing period and domain. Review the full order before provisioning starts.")}</p>
        </div>
        <div class="hosting-order-card__brands" aria-label={tr("Professional email")}>
          <span><EmailIcon size={28} /></span>
        </div>
      </div>

      <div class="hosting-order-card__layout">
        <div class="hosting-order-card__configuration">
          <div class="hosting-order-card__fields email-order-card__fields">
            <Select data-kh-track="email_hosting.plan" id="email-order-plan" labelText={tr("Plan")} value={orderPlanId()} onChange={(event) => setOrderPlanId(event.target.value)}>
              {catalog().plans.map((plan) => <SelectItem value={plan.id} text={`${plan.name} (${moneyUsd(plan.monthly_price)}/mo)`} />)}
            </Select>
            <Select data-kh-track="email_hosting.billing_period" id="email-order-term" labelText={tr("Billing period")} value={orderTerm()} onChange={(event) => setOrderTerm(event.target.value)}>
              {catalog().terms.map((term) => <SelectItem value={String(term.months)} text={`${term.label}${term.discount_percent ? ` (-${term.discount_percent}%)` : ""}`} />)}
            </Select>
            <TextInput id="email-order-domain" labelText={tr("Domain")} placeholder="example.com" value={orderDomain()} onChange={(event) => setOrderDomain(event.target.value)} />
          </div>

          {orderPlan() ? (
            <div class="email-order-card__plan-note">
              <strong>{orderPlan()!.name}</strong>
              <span>{orderPlan()!.description || tr("Professional email hosting with managed mailbox limits and standard mail protocols.")}</span>
            </div>
          ) : null}
          {orderPlan() ? <PlanIncludedFeatures planName={orderPlan()!.name} features={orderPlan()!.features} /> : null}
        </div>

        <aside class="hosting-order-card__summary">
          <div class="hosting-order-card__summary-head">
            <span>{tr("Order summary")}</span>
            <Tag type="blue">{tr("Email")}</Tag>
          </div>
          <div>
            <h4>{orderPlan()?.name || tr("Choose a plan")}</h4>
            <p>{orderPlan() ? tr("{v0}/month base price", { v0: moneyUsd(orderPlan()!.monthly_price) }) : tr("Select an Email Hosting plan to continue.")}</p>
          </div>

          {orderPlan() ? (
            <div class="hosting-order-card__resources">
              <span><small>{tr("Mailboxes")}</small><strong>{orderPlan()!.mailbox_limit}</strong></span>
              <span><small>{tr("Domains")}</small><strong>{orderPlan()!.domain_limit}</strong></span>
              <span><small>{tr("Per mailbox")}</small><strong>{emailBytes(orderPlan()!.storage_bytes_per_mailbox)}</strong></span>
            </div>
          ) : null}

          <dl class="hosting-order-card__summary-list">
            <div><dt>{tr("Billing")}</dt><dd>{orderTermData()?.label || `${orderTerm()} month${Number(orderTerm()) === 1 ? "" : "s"}`}</dd></div>
            <div><dt>{tr("Discount")}</dt><dd>{orderTermData()?.discount_percent ? `-${orderTermData()!.discount_percent}%` : tr("None")}</dd></div>
            <div><dt>{tr("Domain")}</dt><dd>{orderDomain().trim().toLowerCase() || tr("Domain not entered")}</dd></div>
            <PromoLines quote={emailPromo.quote()} />
          </dl>

          {orderFullTotal() > 0 ? (
            <PromoCodeField
              id="email-order-promo"
              applied={emailPromo.code()}
              note={emailPromo.note()}
              discountLabel={emailPromo.quote() ? `−${moneyMicros(emailPromo.quote()!.discountMicros)}` : null}
              disabled={busy() === "email-purchase"}
              onApply={emailPromo.apply}
              onRemove={emailPromo.remove}
            />
          ) : null}

          <div class="hosting-order-card__total">
            <span>{tr("Due now")}</span>
            <strong aria-live="polite">{emailPromo.pending() ? tr("Calculating…") : <PromoTotal quote={emailPromo.quote()} micros={orderFullMicros()} />}</strong>
          </div>
          <OrderDue dueMicros={emailPromo.pending() ? null : orderDueMicros()} renewalMicros={orderFullMicros()} months={Number(orderTerm())} balanceMicros={flow.balance()} />

          <OrderConsent id="email-order-consent" checked={emailConsent()} onChange={setEmailConsent} />

          <Button data-kh-notrack
            size="sm"
            disabled={!emailConsent() || !orderPlanId() || !orderDomain().trim() || busy() === "email-purchase" || flow.finishing() || emailPromo.pending()}
            onClick={() => void purchaseEmailHosting()}
          >
            {busy() === "email-purchase" ? tr("Ordering…") : tr("Pay {v0} from balance", { v0: moneyMicros(orderDueMicros()) })}
          </Button>
        </aside>
      </div>
    </Tile>
  ) : null;

  return (
    <Layer withBackground class="dash-section product-workspace">
      <WorkspaceActions>
        <Button data-kh-track="email_hosting.refresh" kind="ghost" size="sm" renderIcon={Renew} onClick={() => void load()} disabled={loading()}>{tr("Refresh")}</Button>
      </WorkspaceActions>
      {data() && !data()!.services.length && !flow.guest ? (
        <WorkspaceFigures
          items={[
            [tr("Email services"), data()!.services.length],
            [tr("Mailboxes"), data()!.mailboxes.length],
            [tr("Balance"), moneyUsd(data()!.wallet?.balance || 0)],
          ]}
        />
      ) : null}

      <WorkspaceNotice notice={notice()} onClose={() => setNotice(null)} />
      <FinishingOrder when={flow.finishing()} />

      {loading() ? <WorkspaceSkeleton tabs={5} /> : data() ? (
        <>

          {data()!.services.length ? (
            <>
              {/* Management first: pick the service (when there are several), then manage it in tabs. */}
              {data()!.services.length > 1 ? (
                <Select data-kh-track="email_hosting.email_hosting_service" id="email-hosting-service" labelText={tr("Email Hosting service")} value={serviceId()} onChange={(event) => setServiceId(event.target.value)}>
                  {data()!.services.map((service) => (
                    <SelectItem value={service.id} text={`${service.domain_name} (${service.eh_plans?.name || service.status})`} />
                  ))}
                </Select>
              ) : null}
              {selected() ? (
                <Keyed by={`${selected()?.id}-${orderIntent()}`}><Tabs defaultSelectedIndex={orderIntent() ? 4 : 0}>
                  <TabList aria-label={tr("Manage {v0}", { v0: selected()!.domain_name })} contained={false} class="hosting-manage__tabs">
                    <Tab data-kh-track="email_hosting.mailboxes">{tr("Mailboxes")}</Tab>
                    <Tab data-kh-track="email_hosting.aliases_forwarding">{tr("Aliases and forwarding")}</Tab>
                    <Tab data-kh-track="email_hosting.dns">{tr("DNS")}</Tab>
                    <Tab data-kh-track="email_hosting.billing_renewal">{tr("Billing and renewal")}</Tab>
                    <Tab data-kh-track="email_hosting.order_another_service">{tr("Order another service")}</Tab>
                  </TabList>
                  <TabPanels>
                    <TabPanel class="hosting-manage__panel">
                      <div class="hosting-manage__stack">
                                      <Grid>
                                        <Column sm={4} md={4} lg={8}>
                                          <Tile>
                                            <h3>{selected()!.domain_name}</h3>
                                            <MetaLine items={[selected()!.eh_plans?.name || tr("Email Hosting"), statusTag(selected()!.status)]} />
                                            <MetaLine class="table-secondary" items={[tr("Renews {v0}", { v0: formatDate(selected()!.renews_at) }), tr("Mailbox limit {v0}", { v0: selected()!.mailbox_limit ?? "—" })]} />
                                            <div class="button-row">
                                              <Button data-kh-track="email_hosting.verify_dns" size="sm" kind="secondary" disabled={Boolean(busy())} onClick={() => void verifyEmailDns()}>
                                                {busy() === "verify-dns" ? tr("Checking…") : tr("Verify DNS")}
                                              </Button>
                                              <Button data-kh-track="email_hosting.sync_dns" size="sm" kind="ghost" renderIcon={Renew} disabled={Boolean(busy())} onClick={() => void syncEmailDns()}>
                                                {busy() === "sync-dns" ? tr("Syncing…") : tr("Sync DNS")}
                                              </Button>
                                              <Button data-kh-track="email_hosting.webmail"
                                                size="sm"
                                                kind="ghost"
                                                renderIcon={Launch}
                                                onClick={() => window.open(EMAIL_WEBMAIL_URL, "_blank", "noopener,noreferrer")}
                                              >
                                                {tr("Webmail")}
                                              </Button>
                                            </div>
                                          </Tile>
                                        </Column>
                                        <Column sm={4} md={4} lg={8}>
                                          <Tile>
                                            <h3>{tr("Create mailbox")}</h3>
                                            <Grid>
                                              <Column sm={4} md={2} lg={5}>
                                                <TextInput id="email-local-part" labelText={tr("Address")} value={localPart()} onChange={(event) => setLocalPart(event.target.value)} helperText={selected() ? `@${selected()!.domain_name}` : ""} />
                                              </Column>
                                              <Column sm={4} md={2} lg={5}>
                                                <TextInput id="email-display-name" labelText={tr("Display name")} value={displayName()} onChange={(event) => setDisplayName(event.target.value)} />
                                              </Column>
                                              <Column sm={4} md={4} lg={6}>
                                                <PasswordInput id="email-mailbox-password" labelText={tr("Temporary password")} value={mailboxPassword()} onChange={(event) => setMailboxPassword(event.target.value)} helperText={tr("At least 10 characters. The mailbox user can change it later.")} />
                        <PasswordGenerateButton onGenerate={setMailboxPassword} />
                                              </Column>
                                            </Grid>
                                            <Button data-kh-track="email_hosting.create_mailbox" size="sm" disabled={!localPart().trim() || mailboxPassword().length < 10 || busy() === "create-mailbox"} onClick={() => void createMailbox()}>{tr("Create mailbox")}</Button>
                                          </Tile>
                                        </Column>
                                      </Grid>

                                      <TableContainer title={tr("Mailboxes")}>
                                        <Table size="lg">
                                          <TableHead>
                                            <TableRow>
                                              <TableHeader>{tr("Mailbox")}</TableHeader>
                                              <TableHeader>{tr("Storage")}</TableHeader>
                                              <TableHeader>{tr("Protocols")}</TableHeader>
                                              <TableHeader>{tr("Status")}</TableHeader>
                                              <TableHeader />
                                            </TableRow>
                                          </TableHead>
                                          <TableBody>
                                            {mailboxes().map((mailbox) => (
                                              <TableRow>
                                                <TableCell><strong>{mailbox.email}</strong><span class="table-secondary">{mailbox.display_name || tr("No display name")}</span></TableCell>
                                                <TableCell>{emailBytes(mailbox.used_bytes)} / {emailBytes(mailbox.quota_bytes)}</TableCell>
                                                <TableCell><MetaLine as="span" items={[`IMAP ${mailbox.imap_enabled === false ? "off" : "on"}`, `POP3 ${mailbox.pop3_enabled ? "on" : "off"}`]} /></TableCell>
                                                <TableCell>{statusTag(mailbox.enabled === false ? "suspended" : "active")}</TableCell>
                                                <TableCell>
                                                  <Button data-kh-notrack kind="ghost" size="sm" renderIcon={Launch} onClick={() => window.open(EMAIL_WEBMAIL_URL, "_blank", "noopener,noreferrer")}>{tr("Webmail")}</Button>
                                                  <Button data-kh-notrack kind="ghost" size="sm" onClick={() => { setPasswordMailboxId(mailbox.id); setMailboxPassword(""); }}>{tr("Change password")}</Button>
                                                  <Button data-kh-track="email_hosting.storage_quote"
                                                    kind="ghost"
                                                    size="sm"
                                                    disabled={Boolean(busy()) || selected()!.status !== "active" || !selected()!.auto_renew || Number(mailbox.storage_addon_blocks || 0) >= 10}
                                                    onClick={() => void quoteMailboxStorage(mailbox.id)}
                                                  >
                                                    {busy() === `storage-quote:${mailbox.id}` ? tr("Calculating…") : tr("Add 30 GB")}
                                                  </Button>
                                                  <Button data-kh-track="email_hosting.delete"
                                                    kind="danger--ghost"
                                                    size="sm"
                                                    renderIcon={TrashCan}
                                                    disabled={busy() === `delete-mailbox:${mailbox.id}`}
                                                    onClick={() => void mutate(
                                                      `delete-mailbox:${mailbox.id}`,
                                                      () => dashProduct("emails", "api", "/", { action: "delete_mailbox", mailboxId: mailbox.id }),
                                                      "Mailbox deleted",
                                                    )}
                                                  >
                                                    {tr("Delete")}
                                                  </Button>
                                                </TableCell>
                                              </TableRow>
                                            ))}
                                          </TableBody>
                                        </Table>
                                      </TableContainer>

                                      {mailboxStorage() ? (
                                        <Tile>
                                          <h4>{tr("Extra mailbox storage")}</h4>
                                          <p class="table-secondary">
                                            {mailboxStorage()!.quote.email}. {tr("Add {size} GB for {price}/month. The first charge covers the days left until the next renewal.", { size: mailboxStorage()!.quote.gbPerBlock, price: moneyUsd(mailboxStorage()!.quote.monthlyPrice) })}
                                          </p>
                                          <div class="body-copy">
                                            <p><strong>{tr("Charge now:")}</strong> {moneyUsd(mailboxStorage()!.quote.charge)}</p>
                                            <p><strong>{tr("New mailbox quota:")}</strong> {emailBytes(mailboxStorage()!.quote.targetQuotaBytes)}</p>
                                            <p><strong>{tr("Storage add-on at next renewal:")}</strong> {moneyUsd(mailboxStorage()!.quote.nextRenewalStorageAddonAmount)} / {mailboxStorage()!.quote.billingMonths} month{mailboxStorage()!.quote.billingMonths === 1 ? "" : "s"}</p>
                                          </div>
                                          <div class="button-row">
                                            <Button data-kh-track="email_hosting.storage_add"
                                              size="sm"
                                              disabled={busy() === `storage-add:${mailboxStorage()!.mailboxId}`}
                                              onClick={() => void addMailboxStorage()}
                                            >
                                              {busy() === `storage-add:${mailboxStorage()!.mailboxId}` ? tr("Adding…") : payLabel(moneyUsd(mailboxStorage()!.quote.charge))}
                                            </Button>
                                            <Button data-kh-track="email_hosting.cancel" kind="ghost" size="sm" onClick={() => setMailboxStorage(null)}>{tr("Cancel")}</Button>
                                          </div>
                                        </Tile>
                                      ) : null}

                                      {passwordMailboxId() ? (
                                        <Tile>
                                          <h4>{tr("Change mailbox password")}</h4>
                                          <PasswordInput id="email-new-mailbox-password" labelText={tr("New password")} value={mailboxPassword()} onChange={(event) => setMailboxPassword(event.target.value)} />
                        <PasswordGenerateButton onGenerate={setMailboxPassword} />
                                          <div class="button-row">
                                            <Button data-kh-notrack
                                              size="sm"
                                              disabled={mailboxPassword().length < 10 || busy() === "change-password"}
                                              onClick={() => void mutate(
                                                "change-password",
                                                () => dashProduct("emails", "api", "/", { action: "change_mailbox_password", mailboxId: passwordMailboxId(), password: mailboxPassword() }),
                                                "Mailbox password changed",
                                              ).then(() => { setPasswordMailboxId(""); setMailboxPassword(""); })}
                                            >
                                              {tr("Save password")}
                                            </Button>
                                            <Button data-kh-track="email_hosting.cancel_2" kind="ghost" size="sm" onClick={() => { setPasswordMailboxId(""); setMailboxPassword(""); }}>{tr("Cancel")}</Button>
                                          </div>
                                        </Tile>
                                      ) : null}
                      </div>
                    </TabPanel>
                    <TabPanel class="hosting-manage__panel">
                      <div class="hosting-manage__stack">
                        <Grid>
                                        <Keyed by={`aliases-${selected()?.id}`}><Column sm={4} md={4} lg={8}>
                                          <EmailAliasesCard serviceId={selected()!.id} domain={selected()!.domain_name} onNotice={setNotice} />
                                        </Column></Keyed>
                                        <Keyed by={`forwarders-${selected()?.id}`}><Column sm={4} md={4} lg={8}>
                                          <EmailForwardersCard mailboxes={mailboxes()} onNotice={setNotice} />
                                        </Column></Keyed>
                        </Grid>
                      </div>
                    </TabPanel>
                    <TabPanel class="hosting-manage__panel">
                      <div class="hosting-manage__stack">
                        {dnsSummary() ? (
                          <InlineNotification
                            kind={dnsSummary()!.allVerified && nameserverCheck()?.ok ? "success" : "warning"}
                            lowContrast
                            hideCloseButton
                            title={dnsSummary()!.allVerified ? tr("DNS records resolve correctly") : tr("DNS verification: {v0}/{v1} records verified", { v0: dnsSummary()!.verifiedCount, v1: dnsSummary()!.totalCount })}
                            subtitle={
                              nameserverCheck()?.ok
                                ? tr("Required nameservers are active: {v0}", { v0: (nameserverCheck()!.required || []).join(", ") })
                                : nameserverCheck()?.required?.length
                                  ? tr("Nameservers still need attention: {v0}", { v0: nameserverCheck()!.required!.join(", ") })
                                  : undefined
                            }
                          />
                        ) : null}

                        <div class="button-row">
                          <Button data-kh-track="email_hosting.download_dns_csv" kind="ghost" size="sm" renderIcon={Download} disabled={!dnsRecords().length} onClick={downloadEmailDns}>
                            {tr("Download DNS CSV")}
                          </Button>
                          <Button data-kh-track="email_hosting.ask_kmerhosting_help_dns"
                            kind="ghost"
                            size="sm"
                            renderIcon={Send}
                            disabled={!serviceId() || busy() === "dns-help" || nameserverCheck()?.ok === false}
                            onClick={() => void sendEmailDnsHelp()}
                          >
                            {busy() === "dns-help" ? tr("Sending…") : tr("Ask KmerHosting to help with DNS")}
                          </Button>
                        </div>

                        <TableContainer title={tr("Required DNS records")}>
                          <Table size="lg">
                            <TableHead>
                              <TableRow>
                                <TableHeader>{tr("Type")}</TableHeader>
                                <TableHeader>{tr("Host")}</TableHeader>
                                <TableHeader>{tr("Value")}</TableHeader>
                                <TableHeader>{tr("Status")}</TableHeader>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {dnsRecords().map((record, index) => (
                                <TableRow>
                                  <TableCell>{String(record.record_type || record.type || "—")}</TableCell>
                                  <TableCell>{String(record.hostname || record.name || "—")}</TableCell>
                                  <TableCell>{String(record.value || record.content || "—")}</TableCell>
                                  <TableCell>{statusTag(record.status)}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      </div>
                    </TabPanel>
                    <TabPanel class="hosting-manage__panel">
                      <div class="hosting-manage__stack">
                        <Grid>
                                        <Column sm={4} md={8} lg={16}>
                                          <EmailLifecycleCard
                                            service={selected()!}
                                            renewalPrice={emailRenewalPrice()}
                                            onNotice={setNotice}
                                            onChanged={load}
                                          />
                                        </Column>
                        </Grid>
                                      <Grid>
                                        <Column sm={4} md={4} lg={8}>
                                          <Tile>
                                            <h3>{tr("Invoices")}</h3>
                                            {data()!.invoices.length ? (
                                              <TableContainer>
                                                <Table size="sm">
                                                  <TableHead><TableRow><TableHeader>{tr("Invoice")}</TableHeader><TableHeader>{tr("Description")}</TableHeader><TableHeader>{tr("Amount")}</TableHeader><TableHeader>{tr("Status")}</TableHeader></TableRow></TableHead>
                                                  <TableBody>
                                                    {data()!.invoices.map((invoice) => (
                                                      <TableRow>
                                                        <TableCell>{invoice.invoice_number || invoice.id}</TableCell>
                                                        <TableCell>{invoice.description || tr("Email Hosting")}</TableCell>
                                                        <TableCell>{moneyUsd(invoice.total_amount || 0)}</TableCell>
                                                        <TableCell>{statusTag(invoice.status || "unknown")}</TableCell>
                                                      </TableRow>
                                                    ))}
                                                  </TableBody>
                                                </Table>
                                              </TableContainer>
                                            ) : <p class="table-secondary">{tr("No Email Hosting invoices yet.")}</p>}
                                          </Tile>
                                        </Column>
                                        <Column sm={4} md={4} lg={8}>
                                          <Tile>
                                            <h3>{tr("Wallet activity")}</h3>
                                            {transactions().length ? (
                                              <TableContainer>
                                                <Table size="sm">
                                                  <TableHead><TableRow><TableHeader>{tr("Reason")}</TableHeader><TableHeader>{tr("Amount")}</TableHeader><TableHeader>{tr("Balance")}</TableHeader></TableRow></TableHead>
                                                  <TableBody>
                                                    {transactions().map((transaction) => (
                                                      <TableRow>
                                                        <TableCell>{transaction.reason || tr("Email Hosting")}</TableCell>
                                                        <TableCell>{transaction.transaction_type === "debit" ? "-" : "+"}{moneyUsd(transaction.amount || 0)}</TableCell>
                                                        <TableCell>{moneyUsd(transaction.balance_after || 0)}</TableCell>
                                                      </TableRow>
                                                    ))}
                                                  </TableBody>
                                                </Table>
                                              </TableContainer>
                                            ) : <p class="table-secondary">{tr("No Email Hosting wallet activity yet.")}</p>}
                                          </Tile>
                                        </Column>
                                      </Grid>
                                      <Tile>
                                        <h3>{tr("Email Hosting notifications")}</h3>
                                        {data()!.notifications.length ? (
                                          <TableContainer>
                                            <Table size="sm">
                                              <TableHead><TableRow><TableHeader>{tr("Notification")}</TableHeader><TableHeader>{tr("Date")}</TableHeader><TableHeader>{tr("Status")}</TableHeader><TableHeader /></TableRow></TableHead>
                                              <TableBody>
                                                {data()!.notifications.map((item) => (
                                                  <TableRow>
                                                    <TableCell><strong>{item.title || tr("Email Hosting")}</strong><span class="table-secondary">{item.message || ""}</span></TableCell>
                                                    <TableCell>{formatDate(item.created_at || null)}</TableCell>
                                                    <TableCell>{item.read_at ? tr("Read") : tr("Unread")}</TableCell>
                                                    <TableCell>
                                                      {!item.read_at ? (
                                                        <Button data-kh-track="email_hosting.mark_read" kind="ghost" size="sm" disabled={busy() === `notification:${item.id}`} onClick={() => void markEmailNotificationRead(item.id)}>
                                                          {tr("Mark read")}
                                                        </Button>
                                                      ) : null}
                                                    </TableCell>
                                                  </TableRow>
                                                ))}
                                              </TableBody>
                                            </Table>
                                          </TableContainer>
                                        ) : <p class="table-secondary">{tr("No Email Hosting notifications.")}</p>}
                                      </Tile>
                      </div>
                    </TabPanel>
                    <TabPanel class="hosting-manage__panel">
                      {emailOrderCard()}
                    </TabPanel>
                  </TabPanels>
                </Tabs></Keyed>
              ) : null}
            </>
          ) : emailOrderCard()}
        </>
      ) : null}
    </Layer>
  );
}

// "Included with <plan>" checklist shown under the plan a customer is choosing.
function planFeatureList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item ?? "").trim()).filter(Boolean);
}

const FREE_HOSTING_DOCS_URL = "https://kmerhosting.com/docs/services/free-hosting#inactivity-lifecycle";

function PlanIncludedFeatures(props: { planName: string; features: unknown; free?: boolean }) {
  const items = () => planFeatureList(props.features);
  
  return <>{(!items().length) ? (null) : ((
    <div class="reseller-order-card__included">
      <p class="hosting-order-card__section-title">{tr("Included with")} {props.planName}</p>
      <ul class="hosting-reseller-features">
        {items().map((feature) => <li><Checkmark size={16} aria-hidden="true" />{feature}</li>)}
      </ul>
      {(props.free ?? false) ? (
        <p class="plan-included__free-note">
          {tr("Free indefinitely.")}{" "}
          <Link data-kh-track="plan_included_features.learn_about_inactivity_rules" href={FREE_HOSTING_DOCS_URL} target="_blank" rel="noreferrer">{tr("Learn about the inactivity rules")}</Link>
        </p>
      ) : null}
    </div>
  ))}</>;
}

type HostingPlan = {
  code: string;
  panel: string;
  name: string;
  monthly_price_micros: number;
  storage_gb?: number | null;
  storage_mb?: number | null;
  email_accounts?: number | null;
  databases?: number | null;
  site_limit?: number | null;
  features?: string[] | null;
  published: boolean;
  active?: boolean;
  sort_order?: number;
};
type HostingService = {
  id: string;
  status: string;
  suspension_source?: string | null;
  auto_renew?: boolean;
  plan_name: string;
  billing_months: number;
  renewal_price: number | string | null;
  renews_at: string | null;
  current_plan_code: string;
  support_level: string;
  control_panel: string;
  primary_domain: string;
  storage_gb?: number | null;
  storage_mb?: number | null;
  storage_addon_blocks?: number | null;
  email_accounts?: number | null;
  databases?: number | null;
  dns?: HostingDns | null;
};
type HostingDns = { nameservers: string[]; ipv4: string | null };
type HostingDnsCheck = { domain: string; currentA: string[]; currentNs: string[]; nameserversMatch: boolean; aMatches: boolean; pointsToServer: boolean };

// "Connect your domain": the nameservers or A records a customer sets at their
// registrar, with a live check. Used when ordering and on the service page.
function HostingDnsGuide(props: {
  dns: HostingDns | null | undefined;
  check: HostingDnsCheck | null;
  checking: boolean;
  domain: string;
  /** Signed out: the server addresses are not public. */
  guest?: boolean;
  onCheck: () => void;
}) {
  
  const status = () => props.check && props.check.domain === props.domain
    ? props.check.pointsToServer
      ? <InlineNotification kind="success" lowContrast hideCloseButton title={tr("{v0} points to KmerHosting", { v0: props.domain })} subtitle={props.check.nameserversMatch ? tr("Its nameservers are set correctly.") : tr("Its A record points to your hosting server.")} />
      : <InlineNotification kind="warning" lowContrast hideCloseButton title={tr("{v0} does not point to KmerHosting yet", { v0: props.domain })} subtitle={tr("Current nameservers: {v0}. Current A record: {v1}. After a change, DNS can take up to 24–48 hours to update worldwide.", { v0: props.check.currentNs.join(", ") || tr("none found"), v1: props.check.currentA.join(", ") || tr("none found") })} />
    : null;
  return <>{(!props.dns || (!props.dns.nameservers.length && !props.dns.ipv4)) ? ((
      <div class="hosting-dns-guide">
        <p class="hosting-order-card__section-title">{tr("Connect your domain")}</p>
        <p class="table-secondary">{props.guest ? tr("The DNS values appear here after you sign in.") : tr("The DNS values for this plan are not available right now. They will appear on your service page once hosting is assigned to a server.")}</p>
      </div>
    )) : ((
    <div class="hosting-dns-guide">
      <p class="hosting-order-card__section-title">{tr("Connect your domain")}</p>
      <p class="table-secondary">{tr("At the company where you registered")} {props.domain || "your domain"}, use one of these two options.</p>
      {props.dns.nameservers.length ? (
        <div class="hosting-dns-guide__option">
          <strong>{tr("Option 1: Nameservers (recommended)")}</strong>
          <span class="table-secondary">{tr("Replace the current nameservers with these. KmerHosting then manages the DNS, email and SSL records for you.")}</span>
          {props.dns.nameservers.map((ns) => <CodeSnippet data-kh-notrack type="single" feedback={tr("Copied")}>{ns}</CodeSnippet>)}
        </div>
      ) : null}
      {props.dns.ipv4 ? (
        <div class="hosting-dns-guide__option">
          <strong>{props.dns.nameservers.length ? "Option 2: " : ""}{tr("A records (keep your current DNS provider)")}</strong>
          <span class="table-secondary">{tr("Create or edit two A records, for")} <code>@</code> and <code>www</code>, with this IP address.</span>
          <CodeSnippet data-kh-notrack type="single" feedback={tr("Copied")}>{props.dns.ipv4}</CodeSnippet>
        </div>
      ) : null}
      <div class="button-row">
        <Button data-kh-track="hosting_dns_guide.check_dns" kind="tertiary" size="sm" disabled={props.checking || !props.domain} onClick={props.onCheck}>{props.checking ? tr("Checking…") : tr("Check DNS")}</Button>
      </div>
      {status()}
    </div>
  ))}</>;
}

// A plan given free to this account (free_service_grants, matched on the account email).
type HostingFreeGrant = { planCode: string; freeMonths: number; claimDeadline: string; campaignTitle: string };

type HostingBootstrap = {
  freeGrants?: HostingFreeGrant[];
  billingPeriods: number[];
  managedMarkupPercent: number;
  storageAddon?: { gbPerBlock: number; monthlyPriceMicros: number; maxBlocks: number };
  includedDomainPolicy?: { billingMonths: number; paidPlansOnly: boolean; allowedTlds: string[]; firstYearOnly: boolean };
  plans: HostingPlan[];
  services: HostingService[];
  renewalQuotesByService: Record<string, Record<string, number>>;
};
type ResellerPlan = {
  code: string;
  panel: string;
  name: string;
  description: string;
  monthly_price_micros: number;
  storage_gb: number;
  bandwidth_gb: number | null;
  account_limit: number | null;
  features: string[];
  sort_order: number;
  active: boolean;
  published: boolean;
};
type ResellerService = {
  id: string;
  status: string;
  plan_name: string;
  billing_months: number;
  renewal_price: number | string | null;
  renews_at: string | null;
  auto_renew?: boolean;
  cancellation_requested_at?: string | null;
  cancel_at?: string | null;
  current_plan_code: string;
  support_level: string;
  control_panel: string;
  primary_domain: string | null;
  storage_gb: number | null;
  reseller_extra_storage_gb: number;
  panel_url: string | null;
  panel_username: string | null;
  nameservers?: string[];
};
type ResellerBootstrap = {
  billingPeriods: number[];
  discounts: Record<number, number>;
  storage: { priceMicrosPerGbMonth: number };
  plans: ResellerPlan[];
  services: ResellerService[];
  renewalQuotesByService: Record<string, Record<number, number>>;
  domainEntitlements: Array<{
    id: string;
    service_id: string;
    plan_code: string;
    allowed_tlds: string[];
    status: "available" | "claimed" | "expired";
    domain_name: string | null;
    claimed_at: string | null;
    created_at: string;
  }>;
};
type ResellerQuote = {
  planCode: string;
  monthlyRateMicros: number;
  billingMonths: number;
  discountPercent: number;
  extraStorageGb: number;
  storageMonthlyRateMicros: number;
  amountMicros: number;
  storageAmountMicros: number;
};
type CancellationBootstrap = {
  services: Array<{
    serviceId: string;
    cancellationScheduled: boolean;
    cancellationRequestedAt: string | null;
    cancelAt: string | null;
  }>;
};
type HostingStats = Reading & {
  account?: {
    status?: string;
    package?: string;
    diskUsedMb?: number;
    diskLimitMb?: number | string;
    bandwidthUsedMb?: number;
    bandwidthLimitMb?: number | string;
    emailsUsed?: number;
    emailsLimit?: number | string;
    databasesUsed?: number;
    databasesLimit?: number | string;
    ftpUsed?: number;
    ftpLimit?: number | string;
  };
  server?: {
    name?: string;
    status?: string;
    ip?: string;
    nameservers?: string[];
  };
  domains?: Array<{ domain?: string; suspended?: boolean; sslEnabled?: boolean }>;
};
type UpgradeQuote = {
  estimatedChargeMicros: number;
  currentPlanCode: string;
  targetPlanCode: string;
  targetSupportLevel: string;
  remainingPaidMonthsEquivalent: number;
  nextPeriodAmountMicros: number;
  billingMonths: number;
};

type HostingOrderQuote = {
  amountMicros: number;
  monthlyRateMicros: number;
  billingMonths: number;
  supportLevel: string;
};
type HostingStorageQuote = {
  blocks: number;
  gbPerBlock: number;
  monthlyPriceMicros: number;
  currentBlocks: number;
  targetBlocks: number;
  currentStorageGb: number;
  totalStorageGb: number;
  chargeMicros: number;
  remainingFraction: number;
  billingMonths: number;
  nextRenewalStorageAddonMicros: number;
  renewsAt: string;
};

function hostingPlanFamily(code: string) {
  const value = String(code || "").toLowerCase();
  if (value.startsWith("nodejs-cp-")) return "cpanel-nodejs";
  if (value.startsWith("python-cp-")) return "cpanel-python";
  if (value.startsWith("laravel-cp-")) return "cpanel-laravel";
  if (value.startsWith("laravel-da-")) return "directadmin-laravel";
  if (value.startsWith("wordpress-cp-")) return "cpanel-wordpress";
  if (value.startsWith("wordpress-da-")) return "directadmin-wordpress";
  if (value.startsWith("cp-php-")) return "cpanel-php";
  if (value.startsWith("php-")) return "directadmin-php";
  if (value.startsWith("da-")) return "directadmin-standard";
  if (value.startsWith("cp-")) return "cpanel-standard";
  return value;
}

function hostingMb(value: unknown) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount)) return "—";
  if (amount >= 1024) return `${(amount / 1024).toFixed(amount >= 10240 ? 0 : 1)} GB`;
  return `${amount.toFixed(amount >= 100 ? 0 : 1)} MB`;
}

function hostingLimit(value: unknown) {
  if (value === null || value === undefined || value === "") return "—";
  if (String(value).toLowerCase() === "unlimited" || Number(value) === 0) return "Unlimited";
  return String(value);
}

function UsageMeter(props: { label: string; used?: number; limit?: number | string; unit?: "mb" }) {
  const usedValue = () => Number(props.used ?? 0);
  const unlimited = () => props.limit === null || props.limit === undefined || props.limit === "" || String(props.limit).toLowerCase() === "unlimited" || Number(props.limit) === 0;
  const limitValue = () => unlimited() ? 0 : Number(props.limit);
  const show = (value: number) => (props.unit === "mb" ? hostingMb(value) : String(value));
  const percent = () => !unlimited() && limitValue() > 0 && Number.isFinite(usedValue()) ? Math.min(100, (usedValue() / limitValue()) * 100) : 0;
  const level = () => percent() >= 90 ? "danger" : percent() >= 75 ? "warning" : "ok";
  return (
    <div class="usage-meter">
      <span class="usage-meter__label">{props.label}</span>
      <strong class="usage-meter__value">
        {props.used === undefined || props.used === null ? "—" : show(usedValue())}
        <span class="usage-meter__limit">{unlimited() ? "of unlimited" : `of ${show(limitValue())}`}</span>
      </strong>
      <span class={`usage-meter__bar usage-meter__bar--${level()}`} role="meter" aria-label={props.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent())}>
        <span style={{ "inline-size": `${unlimited() ? 0 : Math.max(percent(), usedValue() > 0 ? 2 : 0)}%` }} />
      </span>
    </div>
  );
}

export type HostingStack = "cpanel" | "directadmin" | "php" | "wordpress" | "nodejs" | "python" | "laravel";

// A stack page (PHP, WordPress, Node.js, Python, Laravel Hosting) is the same workspace with the
// order form limited to that stack's plans.
function planMatchesStack(code: string, stack?: HostingStack) {
  if (!stack) return true;
  const family = hostingPlanFamily(code);
  // cPanel and DirectAdmin entries are the standard plans of that panel.
  if (stack === "cpanel" || stack === "directadmin") return family === `${stack}-standard`;
  return family.endsWith(`-${stack}`);
}

export function SharedHostingWorkspace(props: { stack?: HostingStack }) {
  // Opened from the header "Create" menu: start on the order tab.
  const orderIntent = createOrderIntent();
  const dashProduct = useProductApi();
  const openLink = useSessionLink();
  const confirm = useConfirm();
  const [data, setData] = createSignal<HostingBootstrap | null>(null);
  const [cancellations, setCancellations] = createSignal<CancellationBootstrap | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [notice, setNotice] = createSignal<Notice>(null);
  const [busy, setBusy] = createSignal("");
  const [selectedId, setSelectedId] = createSignal("");
  const [stats, setStats] = createSignal<HostingStats | null>(null);
  // Limits of the open service, for the suggestions. Read once; never a use of the service.
  const [reading, setReading] = createSignal<(Reading & { serviceId: string }) | null>(null);
  const [need, setNeed] = createSignal<Need | undefined>();
  const [manageTab, setManageTab] = createSignal(orderIntent() ? 3 : 0);
  const [renewMonths, setRenewMonths] = createSignal("1");
  const [orderPlan, setOrderPlan] = createSignal("");
  const [orderMonths, setOrderMonths] = createSignal("1");
  const [orderSupport, setOrderSupport] = createSignal("unmanaged");
  const [orderDomain, setOrderDomain] = createSignal("");
  const [domainMode, setDomainMode] = createSignal<"owned" | "included">("owned");
  const [includedHostingDomain, setIncludedHostingDomain] = createSignal("");
  const [includedHostingResult, setIncludedHostingResult] = createSignal<DomainSearchResult | null>(null);
  const [includedHostingChecking, setIncludedHostingChecking] = createSignal(false);
  const [hostingDomainContacts, setHostingDomainContacts] = createSignal<DomainContact[]>([]);
  const [hostingDomainContactId, setHostingDomainContactId] = createSignal("");
  const [hostingContactForm, setHostingContactForm] = createSignal(emptyContactForm);
  const [showHostingContactForm, setShowHostingContactForm] = createSignal(false);
  // The contact was typed in the order form before signing in; it is saved when the order is sent.
  const [typedHostingContact, setTypedHostingContact] = createSignal(useGuest());
  const [dnsAcknowledged, setDnsAcknowledged] = createSignal(false);
  const [orderDns, setOrderDns] = createSignal<HostingDns | null>(null);
  const [dnsCheck, setDnsCheck] = createSignal<HostingDnsCheck | null>(null);
  const [dnsChecking, setDnsChecking] = createSignal(false);
  const [targetPlan, setTargetPlan] = createSignal("");
  const [targetSupport, setTargetSupport] = createSignal("unmanaged");
  const [upgradeQuote, setUpgradeQuote] = createSignal<UpgradeQuote | null>(null);
  const [upgradeBalance, setUpgradeBalance] = createSignal<number | null>(null);
  const [storageQuote, setStorageQuote] = createSignal<HostingStorageQuote | null>(null);
  const [orderQuote, setOrderQuote] = createSignal<HostingOrderQuote | null>(null);
  const [orderQuoteLoading, setOrderQuoteLoading] = createSignal(false);
  const [initialOrderApplied, setInitialOrderApplied] = createSignal(false);
  const [useFreeGrant, setUseFreeGrant] = createSignal(false);

  const load = async () => {
    setLoading(true);
    try {
      const [bootstrap, cancellation] = await Promise.all([
        dashProduct<HostingBootstrap>("hosting", "management", "/bootstrap", {}),
        dashProduct<CancellationBootstrap>("hosting", "cancellation", "/bootstrap", {}),
      ]);
      setData(bootstrap);
      setCancellations(cancellation);
      setSelectedId((current) => current || bootstrap.services.find((service) => service.id === requestedService())?.id || bootstrap.services[0]?.id || "");
      setOrderPlan((current) => current || bootstrap.plans.find((plan) => plan.published && plan.active !== false && planMatchesStack(plan.code, props.stack))?.code || "");
      const service = (id: string) => bootstrap.services.find((item) => item.id === id);
      void paid.resume({
        "hosting-renew": (id, { months }) => hostingRenewal(service(id), Number(months)),
        "hosting-storage": (id) => hostingStorage(service(id)),
        "hosting-upgrade": (id, { planCode, support, need }) => service(id) && hostingUpgrade({ view: "shared-hosting", service: service(id)!, planCode: String(planCode), support: String(support), need: String(need ?? "") }),
      });
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to load Shared Hosting"), subtitle: errorMessage(error) });
    } finally {
      setLoading(false);
    }
  };

  createEffect(on([() => load], () => { void load(); }));

  createEffect(on([data, initialOrderApplied], () => {
    if (initialOrderApplied() || !data() || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const requestedPlan = String(params.get("plan") || "").trim();
    const requestedMonths = periodOfLink(data()!.billingPeriods) ?? 1;
    const requestedSupport = params.get("support") === "managed" ? "managed" : "unmanaged";
    const plan = data()!.plans.find((item) => item.code === requestedPlan && item.published !== false && item.active !== false);
    if (plan) {
      setOrderPlan(plan.code);
      setOrderMonths(String(requestedMonths));
      setOrderSupport(Number(plan.monthly_price_micros || 0) === 0 ? "unmanaged" : requestedSupport);
      // Arriving from a domain checkout: annual billing with that domain as the included one.
      const requestedDomain = String(params.get("domain") || "").trim().toLowerCase();
      if (requestedDomain && Number(plan.monthly_price_micros || 0) > 0) {
        if (params.get("domain_mode") === "included" && requestedMonths === 12) {
          setDomainMode("included");
          setIncludedHostingDomain(requestedDomain);
        } else {
          setOrderDomain(requestedDomain);
        }
      }
    } else {
      // A link without a plan, such as the one of a promo code: its period, on a plan that is paid.
      setOrderMonths(String(requestedMonths));
      const paid = promoOfLink() && (!orderPlan() || orderPlanIsFree()) && data()!.plans.find((item) => item.published && item.active !== false && Number(item.monthly_price_micros || 0) > 0 && planMatchesStack(item.code, props.stack));
      if (paid) setOrderPlan(paid.code);
    }
    // free=1 comes from the free-offer pop-up: open the order with the offer applied.
    if (params.get("free") === "1") {
      const grant = data()!.freeGrants?.find((item) => !requestedPlan || item.planCode === requestedPlan) || data()!.freeGrants?.[0];
      if (grant) {
        setOrderPlan(grant.planCode);
        setOrderMonths(String(grant.freeMonths));
        setOrderSupport("unmanaged");
        setDomainMode("owned");
        setUseFreeGrant(true);
      }
    }
    setInitialOrderApplied(true);
  }));

  const selected = createMemo(() => data()?.services.find((service) => service.id === selectedId()) || null);

  // DNS values of the server the selected plan will use, for "Domain I own".
  createEffect(on([domainMode, orderPlan], () => {
    if (domainMode() !== "owned" || !orderPlan()) return;
    let active = true;
    dashProduct<{ dns: HostingDns | null }>("hosting", "management", "/dns", { planCode: orderPlan() })
      .then((result) => { if (active) setOrderDns(result.dns); })
      .catch(() => { if (active) setOrderDns(null); });
    onCleanup(() => { active = false; });
  }));

  const checkHostingDns = async (domain: string, target: { planCode?: string; serviceId?: string }) => {
    const name = domain.trim().toLowerCase();
    if (!name) return;
    setDnsChecking(true);
    try {
      const result = await dashProduct<{ dns: HostingDns | null; check: HostingDnsCheck | null }>("hosting", "management", "/dns", { ...target, domain: name });
      setDnsCheck(result.check);
      if (result.check?.pointsToServer && target.planCode) setDnsAcknowledged(true);
    } catch (error) {
      setDnsCheck(null);
      setNotice({ kind: "error", title: tr("Unable to check DNS"), subtitle: errorMessage(error) });
    } finally {
      setDnsChecking(false);
    }
  };
  const cancellation = createMemo(() => cancellations()?.services.find((service) => service.serviceId === selectedId()) || null);
  const currentPlan = createMemo(() => data()?.plans.find((plan) => plan.code === selected()?.current_plan_code) || null);
  const orderPlanDetails = createMemo(() => data()?.plans.find((plan) => plan.code === orderPlan()) || null);
  const selectedIsFree = () => Boolean(currentPlan() && Number(currentPlan()!.monthly_price_micros) === 0);
  // Not used for 30 days. A free site suspended for another reason cannot be reactivated here.
  const selectedIsInactive = () => selectedIsFree() && String(selected()?.status).toLowerCase() === "suspended" && selected()?.suspension_source === "inactivity";
  const orderPlanIsFree = () => Boolean(orderPlanDetails() && Number(orderPlanDetails()!.monthly_price_micros) === 0);
  createEffect(on([() => orderPlanIsFree(), orderMonths], () => {
    if (orderPlanIsFree() && orderMonths() !== "1") setOrderMonths("1");
  }));
  const orderGrant = createMemo(() => data()?.freeGrants?.find((grant) => grant.planCode === orderPlan()) || null);
  const freeOrder = () => Boolean(useFreeGrant() && orderGrant());
  const orderSupportLevel = () => orderPlanIsFree() || freeOrder() ? "unmanaged" : orderSupport();
  const orderPeriod = () => freeOrder() && orderGrant() ? String(orderGrant()!.freeMonths) : orderMonths();
  // A free offer on an own domain needs its A record on the server first (checked again on the server).
  const freeOwnedDnsReady = () => Boolean(dnsCheck()?.aMatches && dnsCheck()!.domain === orderDomain().trim().toLowerCase());
  const includedDomainEligible = () => !orderPlanIsFree() && !freeOrder() && Number(orderMonths()) === 12;
  const allowedIncludedTlds = () => data()?.includedDomainPolicy?.allowedTlds || ["com", "org", "pro", "net"];
  const orderDomainLabel = () => domainMode() === "included"
      ? includedHostingDomain().trim() || tr("Included domain not entered")
      : orderDomain().trim() || tr("Domain not entered");
  const upgradePlans = createMemo(() => {
    if (!data() || !selected() || !currentPlan()) return [];
    const fromFree = selectedIsFree();
    // A free plan moves up to the standard paid plans of its own panel.
    const family = fromFree ? `${selected()!.control_panel}-standard` : hostingPlanFamily(currentPlan()!.code);
    return data()!.plans
      .filter((plan) =>
        (!fromFree || Number(plan.monthly_price_micros || 0) > 0) &&
        plan.published !== false &&
        plan.active !== false &&
        plan.panel === selected()!.control_panel &&
        hostingPlanFamily(plan.code) === family &&
        Number(plan.sort_order || 0) >= Number(currentPlan()!.sort_order || 0)
      )
      .sort((a, b) => Number(a.sort_order || 0) - Number(b.sort_order || 0));
  });

  createEffect(on([data, () => orderPeriod(), orderPlan, () => orderSupportLevel()], () => {
    if (!orderPlan() || !data()) {
      setOrderQuote(null);
      setOrderQuoteLoading(false);
      return;
    }
    let cancelled = false;
    setOrderQuoteLoading(true);
    void dashProduct<HostingOrderQuote>("hosting", "management", "/quote", {
      planCode: orderPlan(),
      billingMonths: Number(orderPeriod()),
      supportLevel: orderSupportLevel(),
    }).then((quote) => {
      if (!cancelled) setOrderQuote(quote);
    }).catch(() => {
      if (cancelled) return;
      setOrderQuote(null);
    }).finally(() => {
      if (!cancelled) setOrderQuoteLoading(false);
    });
    onCleanup(() => { cancelled = true; });
  }));

  // Not before the plan and period of the link are chosen, nor for a free order.
  const hostingPromo = createOrderPromo(() => !initialOrderApplied() || freeOrder() || orderPlanIsFree() || orderQuoteLoading() || !orderQuote() ? null
    : { product: "shared", choice: `${orderPlan()}:${orderSupportLevel()}`, months: Number(orderPeriod()), amountMicros: orderQuote()!.amountMicros });
  const orderTotalMicros = () => freeOrder() ? 0 : hostingPromo.quote()?.totalMicros ?? orderQuote()?.amountMicros ?? 0;
  const orderPriceLoading = () => orderQuoteLoading() || hostingPromo.pending();

  createEffect(on([() => freeOrder(), domainMode], () => {
    if (freeOrder() && domainMode() === "included") setDomainMode("owned");
  }));

  createEffect(on([domainMode, () => includedDomainEligible()], () => {
    if (domainMode() === "included" && !includedDomainEligible()) {
      setDomainMode("owned");
      setIncludedHostingResult(null);
    }
  }));

  createEffect(on([domainMode, () => includedDomainEligible()], () => {
    if (domainMode() !== "included" || !includedDomainEligible()) return;
    let cancelled = false;
    void dashProduct<{ contacts: DomainContact[] }>("domain", "api", "/contacts", {}, { method: "GET" })
      .then((result) => {
        if (cancelled) return;
        const contacts = result.contacts || [];
        setHostingDomainContacts(contacts);
        if (typedHostingContact()) return;
        setHostingDomainContactId((current) => current || contacts.find((contact) => contact.is_default)?.id || contacts[0]?.id || "");
        setShowHostingContactForm(contacts.length === 0);
      })
      .catch(() => {
        if (!cancelled) setHostingDomainContacts([]);
      });
    onCleanup(() => { cancelled = true; });
  }));

  createEffect(on([() => allowedIncludedTlds(), domainMode, () => includedDomainEligible(), includedHostingDomain], () => {
    if (domainMode() !== "included" || !includedDomainEligible()) {
      setIncludedHostingResult(null);
      setIncludedHostingChecking(false);
      return;
    }
    const domainName = includedHostingDomain().trim().toLowerCase();
    const tld = String(domainName.split(".").at(-1) || "").toLowerCase();
    const valid = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(domainName)
      && allowedIncludedTlds().includes(tld);
    if (!valid) {
      setIncludedHostingResult(null);
      setIncludedHostingChecking(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIncludedHostingChecking(true);
      void dashProduct<{ results: DomainSearchResult[] }>("domain", "search", "/", { domainName })
        .then((result) => {
          if (!cancelled) setIncludedHostingResult(result.results?.[0] || null);
        })
        .catch(() => {
          if (!cancelled) setIncludedHostingResult(null);
        })
        .finally(() => {
          if (!cancelled) setIncludedHostingChecking(false);
        });
    }, 650);
    onCleanup(() => {
      cancelled = true;
      window.clearTimeout(timer);
    });
  }));

  createEffect(on([selectedId, selected, currentPlan, upgradePlans], () => {
    if (!selected() || !currentPlan()) {
      setTargetPlan("");
      setUpgradeQuote(null);
      return;
    }
    const firstHigher = upgradePlans().find((plan) => Number(plan.sort_order || 0) > Number(currentPlan()!.sort_order || 0));
    setTargetPlan(firstHigher?.code || currentPlan()!.code);
    setTargetSupport(selected()!.support_level === "managed" ? "managed" : firstHigher ? selected()!.support_level || "unmanaged" : "managed");
    setUpgradeQuote(null);
    setStorageQuote(null);
  }));

  const mutate = async (key: string, action: () => Promise<unknown>, success: string) => {
    setBusy(key);
    setNotice(null);
    try {
      await action();
      setNotice({ kind: "success", title: success });
      await load();
    } catch (error) {
      setNotice({ kind: "error", title: tr("Shared Hosting operation failed"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const loadStats = async (serviceId: string) => {
    setBusy("stats");
    try {
      const next = await dashProduct<HostingStats>("hosting", "api", "/service/stats", { serviceId });
      setStats(next);
      setReading({ quotas: next.quotas, refreshedAt: next.refreshedAt, serviceId });
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to load hosting usage"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  // Never for a service that is suspended or about to end.
  const mayUpgrade = () => selected()?.status === "active" && !cancellation()?.cancellationScheduled && may("services.manage");
  const higherPlans = () => upgradePlans().filter((plan) => Number(plan.sort_order || 0) > Number(currentPlan()?.sort_order || 0));
  const currentReading = () => (mayUpgrade() && reading()?.serviceId === selectedId() ? reading() : null);
  createEffect(on(() => (mayUpgrade() ? selectedId() : ""), (serviceId) => {
    if (!serviceId || reading()?.serviceId === serviceId) return;
    let active = true;
    onCleanup(() => { active = false; });
    dashProduct<HostingStats>("hosting", "api", "/service/stats", { serviceId })
      .then((next) => { if (active && next?.quotas) setReading({ quotas: next.quotas, refreshedAt: next.refreshedAt, serviceId }); })
      // Not available: no suggestion, and nothing to tell.
      .catch(() => undefined);
  }));
  /** "Compare plans": the plan change of this service, with its price already asked. Nothing is charged. */
  const comparePlans = (wanted: Need) => {
    setNeed(wanted);
    setManageTab(2);
    if (higherPlans().length) void quoteUpgrade();
  };
  createEffect(on(() => [manageTab(), selected()?.id, upgradePlans().length] as const, () => {
    if (!upgradePlans().length || !selected()) return;
    const wanted = takeUpgrade();
    if (wanted?.serviceId === selected()!.id) comparePlans(wanted.need);
  }));
  createEffect(on(orderIntent, (intent, before) => { if (before !== undefined && intent) setManageTab(3); }));

  const openPanel = async (target: "panel" | "filemanager") => {
    if (!selectedId()) return;
    setBusy(target);
    try {
      const result = await dashProduct<{ url: string; reactivated?: boolean }>("hosting", "api", "/service/login", { serviceId: selectedId(), target });
      if (!/^https?:\/\//i.test(result.url)) throw new Error(tr("The hosting panel did not return a valid login URL."));
      const panel = panelName(selected()?.control_panel);
      openLink({ url: result.url, title: target === "filemanager" ? tr("File manager is ready") : tr("{v0} is ready", { v0: panel }), buttonLabel: target === "filemanager" ? tr("Open file manager") : `Open ${panel}` });
      if (result.reactivated) {
        setNotice({ kind: "success", title: tr("Free Hosting reactivated"), subtitle: tr("A successful control-panel session restored this service.") });
        await load();
      }
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to open the hosting panel"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const saveHostingDomainContact = async () => {
    setBusy("hosting-contact-save");
    setNotice(null);
    try {
      const result = await dashProduct<{ contact: DomainContact }>(
        "domain",
        "api",
        "/contacts",
        { ...hostingContactForm(), isDefault: hostingDomainContacts().length === 0 },
      );
      const contact = result.contact;
      setHostingDomainContacts((current) => {
        const next = current.filter((item) => item.id !== contact.id);
        return [...next, contact];
      });
      setHostingDomainContactId(contact.id);
      setHostingContactForm(emptyContactForm);
      setShowHostingContactForm(false);
      setNotice({ kind: "success", title: tr("Registrant contact saved"), subtitle: tr("You can continue with the included domain without leaving checkout.") });
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to save registrant contact"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  // Free hosting and paid hosting ask for a different agreement: changing from one to the other clears it.
  const consentKind = () => orderPlanIsFree() || freeOrder() ? "free" as const : "paid" as const;
  const [consentGiven, setConsentGiven] = createSignal<"free" | "paid" | null>(null);
  const hostingConsent = () => consentGiven() === consentKind();
  const hostingContactReady = () => Boolean(hostingDomainContactId()) || (typedHostingContact() && contactComplete(hostingContactForm()));
  const includedDomainReady = () => Boolean(includedDomainEligible() && includedHostingDomain().trim() && !includedHostingChecking()
    && (includedHostingResult()?.registrar?.available || includedHostingResult()?.registrar?.isAvailable) && !includedHostingResult()?.registrar?.isPremium);
  const hostingForm = {
    request: () => {
      const usingOwned = domainMode() === "owned";
      const usingIncluded = domainMode() === "included";
      return {
        planCode: orderPlan(),
        billingMonths: orderPlanIsFree() ? 1 : Number(orderPeriod()),
        supportLevel: orderPlanIsFree() || freeOrder() ? "unmanaged" : orderSupport(),
        freeGrant: freeOrder(),
        acceptUse: consentKind() === "free" ? "yes" : undefined,
        promoCode: hostingPromo.quote()?.code,
        primaryDomain: usingOwned ? orderDomain().trim() : "",
        useKmerSubdomain: domainMode() !== "owned",
        domainMode: domainMode(),
        includedDomainName: usingIncluded ? includedHostingDomain().trim().toLowerCase() : undefined,
        // The server registers the domain itself when it is the pending order that gets paid.
        includedDomainContactId: usingIncluded ? hostingDomainContactId() : undefined,
        dnsWarningAcknowledged: usingOwned ? dnsAcknowledged() : false,
      };
    },
    capture: () => ({
      plan: orderPlan(), months: orderMonths(), support: orderSupport(), freeGrant: useFreeGrant(), ...hostingPromo.capture(),
      domainMode: domainMode(), domain: orderDomain(), dnsAcknowledged: dnsAcknowledged(), includedDomain: includedHostingDomain(),
      contactId: hostingDomainContactId(), contact: typedHostingContact() ? hostingContactForm() : null, consent: consentGiven(),
    }),
    restore: async (kept: {
      plan: string; months: string; support: string; freeGrant: boolean; promoCode: string | null; promoRefused?: boolean; domainMode: "owned" | "included"; domain: string;
      dnsAcknowledged: boolean; includedDomain: string; contactId: string; contact: typeof emptyContactForm | null; consent: "free" | "paid" | null;
    }) => {
      batch(() => {
        setOrderPlan(kept.plan);
        setOrderMonths(kept.months);
        setOrderSupport(kept.support);
        setUseFreeGrant(kept.freeGrant);
        setTypedHostingContact(Boolean(kept.contact));
        setHostingContactForm(kept.contact ?? emptyContactForm);
        setHostingDomainContactId(kept.contactId);
        setDomainMode(kept.domainMode);
        setOrderDomain(kept.domain);
        setIncludedHostingDomain(kept.includedDomain);
        setDnsAcknowledged(kept.dnsAcknowledged);
        setConsentGiven(kept.consent);
      });
      await until(() => !orderQuoteLoading());
      if (!orderQuote() || orderPlanDetails()?.active === false) {
        setNotice({ kind: "warning", title: tr("Price unavailable") });
        return false;
      }
      const refused = await hostingPromo.restore(kept);
      if (refused) {
        setNotice({ kind: "warning", title: refused });
        return false;
      }
      if (kept.domainMode === "included") await until(() => Boolean(includedHostingResult()) && !includedHostingChecking(), 15_000);
      return true;
    },
    fullMicros: () => orderQuoteLoading() || !orderQuote() ? null : freeOrder() ? 0 : orderQuote()!.amountMicros,
    amountMicros: () => orderPriceLoading() || !orderQuote() ? null : orderTotalMicros(),
    ready: (): boolean => hostingConsent() && (domainMode() === "owned" ? Boolean(orderDomain().trim()) : includedDomainReady() && hostingContactReady()),
    pay: (): Promise<void> => purchase(),
    notify: setNotice,
  } satisfies OrderForm<any>;
  const flow: OrderFlow = createOrderFlow("hosting", hostingForm);
  const purchase = async () => {
    if (!hostingConsent()) return;
    const usingOwned = domainMode() === "owned";
    const usingIncluded = domainMode() === "included";
    if (!orderPlan() || (usingOwned && !orderDomain().trim()) || (usingIncluded && (!includedDomainReady() || !hostingContactReady()))) return;
    if (flow.guest) return flow.signIn();
    setBusy("purchase");
    setNotice(null);
    try {
      if (usingIncluded && !hostingDomainContactId()) {
        const saved = await dashProduct<{ contact: DomainContact }>("domain", "api", "/contacts", { ...hostingContactForm(), isDefault: hostingDomainContacts().length === 0 });
        batch(() => { setHostingDomainContacts((current) => [...current, saved.contact]); setHostingDomainContactId(saved.contact.id); setTypedHostingContact(false); setHostingContactForm(emptyContactForm); });
      }
      const outcome = await flow.order((idempotencyKey) => dashProduct<{
        order?: { service_id?: string };
        domainEntitlement?: { id: string; benefitType?: string; nameservers?: string[]; allowed_tlds?: string[] };
      }>("hosting", "management", "/purchase", { ...hostingForm.request(), idempotencyKey }));
      if (outcome.status === "asked") return;
      // Paid: another order needs its own agreement, whatever happens to the included domain below.
      setConsentGiven(null);

      if (usingIncluded && outcome.status === "paid" && outcome.order.includedDomain !== "submitted") {
        // Paid, but the server could not register the domain with it.
        setNotice({ kind: "warning", title: tr("Hosting created; included domain still claimable"), subtitle: tr("Could not load your included domain. You can claim it later in Domains.") });
        await load();
        return;
      }

      if (usingIncluded && outcome.status === "sent") {
        const result = outcome.result;
        const entitlement = result.domainEntitlement;
        if (!entitlement?.id) {
          const fallbackOk = await fallbackToTemporarySubdomain(result.order?.service_id);
          setNotice({
            kind: fallbackOk ? "warning" : "error",
            title: tr("Hosting created; included domain still claimable"),
            subtitle: tr("Could not load your included domain. You can claim it later in Domains.") + fallbackFailureNote(fallbackOk, result.order?.service_id),
          });
          await load();
          return;
        }
        try {
          await dashProduct("domain", "order", "/included-domains/claim", {
            entitlementId: entitlement.id,
            benefitType: "shared_hosting",
            domainName: includedHostingDomain().trim().toLowerCase(),
            contactId: hostingDomainContactId(),
            nameServers: entitlement.nameservers || [],
            idempotencyKey: crypto.randomUUID(),
          });
        } catch (domainError) {
          const fallbackOk = await fallbackToTemporarySubdomain(result.order?.service_id);
          setNotice({
            kind: fallbackOk ? "warning" : "error",
            title: tr("Hosting created; included domain still claimable"),
            subtitle: tr("The domain registration was not submitted: {v0} Hosting will continue on its temporary KmerHosting subdomain, and you can claim the included domain later from Domains during the first year.", { v0: errorMessage(domainError) }) + fallbackFailureNote(fallbackOk, result.order?.service_id),
          });
          await load();
          return;
        }
      }

      setNotice(outcome.status === "processing" ? paidNotice("processing", "") : {
        kind: "success",
        title: usingIncluded ? tr("Shared Hosting and included domain submitted") : tr("Shared Hosting order created"),
        subtitle: usingIncluded ? tr("The domain registration is included for the first year. Normal domain renewal pricing applies afterward.") : undefined,
      });
      setOrderDomain("");
      setIncludedHostingDomain("");
      setIncludedHostingResult(null);
      setDnsAcknowledged(false);
      await load();
    } catch (error) {
      setNotice({
        kind: error instanceof DashAuthError && error.code === "dns_warning_required" ? "warning" : "error",
        title: error instanceof DashAuthError && error.code === "dns_warning_required" ? tr("DNS confirmation required") : tr("Unable to order Shared Hosting"),
        subtitle: errorMessage(error),
      });
    } finally {
      setBusy("");
    }
  };

  // The order kept before signing in or topping up, once the page is loaded.
  onMount(() => void until(() => Boolean(data()) && initialOrderApplied()).then((loaded) => { if (loaded) void flow.resume(); }));

  const setHostingAutoRenew = async (enabled: boolean) => {
    if (!selected()) return;
    await mutate(
      "auto-renew",
      () => dashProduct("hosting", "management", "/auto-renew", { serviceId: selected()!.id, enabled }),
      enabled ? tr("Automatic renewal enabled") : tr("Automatic renewal disabled"),
    );
  };

  const quoteStorage = async () => {
    if (!selected()) return;
    setBusy("storage-quote");
    setStorageQuote(null);
    setNotice(null);
    try {
      const quote = await dashProduct<HostingStorageQuote>("hosting", "management", "/storage/quote", {
        serviceId: selected()!.id,
        blocks: 1,
      });
      setStorageQuote(quote);
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to quote extra storage"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const paid = createPaidActions({ setBusy, setNotice, reload: async () => { setStorageQuote(null); setUpgradeQuote(null); await load(); } });
  const hostingRenewal = (service: HostingService | null | undefined, months: number): PaidAction | null => service ? {
    kind: "hosting-renew",
    target: service.id,
    params: { months },
    state: () => service.renews_at ?? "",
    amountMicros: Number(data()?.renewalQuotesByService[service.id]?.[String(months)] || 0),
    returnPath: `/?view=shared-hosting&service=${service.id}`,
    send: (idempotencyKey) => dashProduct("hosting", "management", "/renew", { serviceId: service.id, billingMonths: months, idempotencyKey }),
    busy: "renew",
    success: { title: tr("Hosting renewed") },
    failure: tr("Shared Hosting operation failed"),
  } : null;
  const hostingStorage = (service: HostingService | null | undefined, quote?: HostingStorageQuote): PaidAction | null => service ? {
    kind: "hosting-storage",
    target: service.id,
    state: () => String(service.storage_addon_blocks || 0),
    amountMicros: quote?.chargeMicros ?? 0,
    price: async () => (await dashProduct<HostingStorageQuote>("hosting", "management", "/storage/quote", { serviceId: service.id, blocks: 1 })).chargeMicros,
    returnPath: `/?view=shared-hosting&service=${service.id}`,
    send: (idempotencyKey) => dashProduct("hosting", "management", "/storage", { serviceId: service.id, blocks: 1, idempotencyKey }),
    busy: "storage-add",
    success: { title: tr("Storage added") },
    failure: tr("Unable to add storage"),
    ended: (outcome) => countUpgrade("disk", "storage", outcome),
  } : null;

  const addStorage = async () => {
    const action = storageQuote() ? hostingStorage(selected(), storageQuote()!) : null;
    if (action) await paid.pay(action);
  };

  const quoteUpgrade = async () => {
    if (!selected() || !targetPlan()) return;
    setBusy("upgrade-quote");
    setUpgradeQuote(null);
    try {
      const quote = await dashProduct<UpgradeQuote>("hosting", "management", "/upgrade/quote", {
        serviceId: selected()!.id,
        targetPlanCode: targetPlan(),
        targetSupportLevel: targetSupport(),
      });
      setUpgradeQuote(quote);
      if (may("billing.view")) void accountBalanceMicros().then(setUpgradeBalance);
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to quote this upgrade"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const upgrade = async () => {
    if (!selected() || !targetPlan() || !upgradeQuote()) return;
    const plan = upgradePlans().find((item) => item.code === targetPlan());
    const quote = upgradeQuote()!;
    const charge = moneyMicros(quote.estimatedChargeMicros);
    const confirmed = await confirm({
      title: tr("Upgrade to {v0}?", { v0: plan?.name || targetPlan() }),
      amount: charge,
      body: <p>{selected()!.primary_domain}. {tr("Next renewal:")} {moneyMicros(quote.nextPeriodAmountMicros)} / {quote.billingMonths === 1 ? tr("month") : tr("{v0} months", { v0: quote.billingMonths })}.</p>,
      acknowledge: quote.estimatedChargeMicros > 0 ? tr("I understand that this charge is taken from my balance now and cannot be undone.") : undefined,
      confirmLabel: quote.estimatedChargeMicros > 0 ? payLabel(charge) : tr("Upgrade now"),
    });
    if (!confirmed) return countUpgrade(need(), "plan", "cancelled", targetPlan());
    await paid.pay(hostingUpgrade({
      view: "shared-hosting",
      service: selected()!,
      planCode: targetPlan(),
      support: targetSupport(),
      amountMicros: quote.estimatedChargeMicros,
      need: need(),
    }));
  };

  // The order form: alone when the customer has no service yet, last tab otherwise.
  const orderCard = () => data() ? (
    <Tile class="hosting-order-card">
      <OrderOpened onOpen={flow.open} />
      <div class="hosting-order-card__heading">
        <div>
          <p class="hosting-order-card__eyebrow">{tr("New hosting service")}</p>
          <h3>{tr("Order Shared Hosting")}</h3>
          <p>{tr("Configure the plan, billing period and domain. Your order will be activated after payment.")}</p>
        </div>
        <div class="hosting-order-card__brands" aria-label={tr("Available control panels")}>
          <span><Image src="/service-logos/directadmin.svg" alt="DirectAdmin" width={28} height={28} /></span>
          <span><Image src="/service-logos/cpanel.svg" alt="cPanel" width={28} height={28} /></span>
        </div>
      </div>

      {!orderGrant() && data()!.freeGrants?.[0] ? (
        <div class="free-grant-banner">
          <div>
            <strong>{tr("Free offer:")} {data()!.freeGrants![0].campaignTitle}</strong>
            <span>{tr("You can get {v0} free for {v1} months. Use it before {v2}.", { v0: data()!.plans.find((item) => item.code === data()!.freeGrants?.[0]?.planCode)?.name || data()!.freeGrants![0].planCode, v1: data()!.freeGrants![0].freeMonths, v2: new Date(data()!.freeGrants![0].claimDeadline).toLocaleDateString(undefined, { dateStyle: "long" }) })}</span>
          </div>
          <Button data-kh-track="shared_hosting.use_free_offer" kind="primary" size="sm" onClick={() => { const grant = data()!.freeGrants![0]; setOrderPlan(grant.planCode); setOrderMonths(String(grant.freeMonths)); setOrderSupport("unmanaged"); setDomainMode("owned"); setUseFreeGrant(true); hostingPromo.remove(); }}>
            {tr("Use my free offer")}
          </Button>
        </div>
      ) : null}

      {orderGrant() ? (
        <div class={`free-grant-banner${freeOrder() ? " is-active" : ""}`}>
          <div>
            <strong>{tr("Free offer:")} {orderGrant()!.campaignTitle}</strong>
            <span>
              {freeOrder()
                ? tr("{v0} is free for {v1} months, on a domain you already own. Nothing is charged and auto-renew stays off.", { v0: orderPlanDetails()?.name || tr("This plan"), v1: orderGrant()!.freeMonths })
                : tr("You can get {v0} free for {v1} months. Use it before {v2}.", { v0: orderPlanDetails()?.name || tr("this plan"), v1: orderGrant()!.freeMonths, v2: new Date(orderGrant()!.claimDeadline).toLocaleDateString(undefined, { dateStyle: "long" }) })}
            </span>
          </div>
          <Button data-kh-track="shared_hosting.pay_normally_instead" kind={freeOrder() ? "ghost" : "primary"} size="sm" onClick={() => { setUseFreeGrant(!freeOrder()); if (!freeOrder()) hostingPromo.remove(); }}>
            {freeOrder() ? tr("Pay normally instead") : tr("Use my free offer")}
          </Button>
        </div>
      ) : null}

      <div class="hosting-order-card__layout">
        <div class="hosting-order-card__configuration">
          <div class="hosting-order-card__fields">
            <Select data-kh-track="shared_hosting.plan" id="hosting-order-plan" labelText={tr("Plan")} value={orderPlan()} disabled={freeOrder()} onChange={(event) => setOrderPlan(event.target.value)}>
              {data()!.plans.filter((plan) => plan.published && (planMatchesStack(plan.code, props.stack) || plan.code === orderPlan())).map((plan) => (
                <SelectItem value={plan.code} disabled={plan.active === false} text={tr(plan.active === false ? "{v0} ({v1}/mo), out of stock" : "{v0} ({v1}/mo)", { v0: planWithPanel(plan.name, plan.panel), v1: moneyMicros(plan.monthly_price_micros) })} />
              ))}
            </Select>
            <Select data-kh-track="shared_hosting.billing_period" id="hosting-order-period" labelText={tr("Billing period")} value={orderPlanIsFree() ? "1" : orderPeriod()} disabled={orderPlanIsFree() || freeOrder()} onChange={(event) => setOrderMonths(event.target.value)} helperText={orderPlanIsFree() || freeOrder() ? undefined : tr("Free .com, .org, .pro or .net domain for the first year with a 1-year plan")}>
              {(orderPlanIsFree() ? [1] : data()!.billingPeriods).map((months) => <SelectItem value={String(months)} text={`${months} month${months === 1 ? "" : "s"}`} />)}
            </Select>
            <Select data-kh-track="shared_hosting.support"
              id="hosting-order-support"
              labelText={tr("Support")}
              value={orderSupportLevel()}
              disabled={orderPlanIsFree() || freeOrder()}
              onChange={(event) => setOrderSupport(event.target.value)}
            >
              <SelectItem value="unmanaged" text={tr("Unmanaged")} />
              <SelectItem value="managed" text={`Managed (+${data()!.managedMarkupPercent}%)`} />
            </Select>
          </div>

          {orderPlanDetails() ? <PlanIncludedFeatures planName={orderPlanDetails()!.name} features={orderPlanDetails()!.features} free={Number(orderPlanDetails()!.monthly_price_micros || 0) === 0} /> : null}

          <div class="hosting-order-card__domain">
            <div class="hosting-order-card__section-title">
              <strong>{tr("Domain")}</strong>
              <span>{freeOrder() ? null : <>{tr("Annual paid plans include one first-year .com, .org, .pro or .net domain.")} </>}{tr("Free KmerHosting subdomains are no longer available. Use your own domain.")}</span>
            </div>
            <ContentSwitcher
              selectedIndex={domainMode() === "owned" ? 0 : 1}
              size="sm"
              aria-label={tr("Hosting domain option")}
              onChange={({ name }) => {
                const next = name === "included" ? "included" : "owned";
                setDomainMode(next);
                if (next !== "owned") setDnsAcknowledged(false);
                if (next !== "included") setIncludedHostingResult(null);
              }}
            >
              <Switch data-kh-track="shared_hosting.domain_i_own" name="owned" text={tr("Domain I own")} />
              <Switch data-kh-track="shared_hosting.included_domain" name="included" text={tr("Included domain")} disabled={!includedDomainEligible()} />
            </ContentSwitcher>

            {domainMode() === "owned" ? (
              <div class="hosting-order-card__owned-domain">
                <TextInput
                  id="hosting-order-domain"
                  labelText={tr("External domain")}
                  value={orderDomain()}
                  onChange={(event) => setOrderDomain(event.target.value)}
                  placeholder="example.com"
                />
                <HostingDnsGuide
                  dns={orderDns()}
                  check={dnsCheck()}
                  checking={dnsChecking()}
                  domain={orderDomain().trim().toLowerCase()}
                  guest={flow.guest}
                  onCheck={() => void checkHostingDns(orderDomain(), { planCode: orderPlan() })}
                />
                {freeOrder() ? (
                  <p class={`free-grant-dns${freeOwnedDnsReady() ? " is-ready" : ""}`}>
                    {freeOwnedDnsReady()
                      ? tr("The A record points to the hosting server. You can order.")
                      : tr("For the free offer, the A record of this domain must already point to the server above. Set it at your registrar, then use Check DNS.")}
                  </p>
                ) : (
                  <Checkbox data-kh-track="shared_hosting.i_control_domain_will"
                    id="hosting-dns-ack"
                    labelText={tr("I control this domain and will set the DNS values above at my registrar.")}
                    checked={dnsAcknowledged()}
                    onChange={(_event, checkboxData) => setDnsAcknowledged(Boolean(checkboxData.checked))}
                  />
                )}
                {includedDomainEligible() ? <p class="table-secondary">{tr("Your included first-year domain remains claimable from Domains even if you use this external domain for hosting.")}</p> : null}
              </div>
            ) : domainMode() === "included" ? (
              <div class="hosting-order-card__owned-domain">
                <TextInput
                  id="hosting-included-domain"
                  labelText={tr("Included domain")}
                  value={includedHostingDomain()}
                  onChange={(event) => { setIncludedHostingDomain(event.target.value.toLowerCase()); setIncludedHostingResult(null); }}
                  placeholder="example.com"
                  helperText={tr("Allowed: .com, .org, .pro and .net. Premium domains are not included.")}
                />
                {includedHostingChecking() ? <SectionSkeleton lines={1} /> : includedHostingResult() ? (
                  <Tag class="kh-dot" type={Boolean(includedHostingResult()!.registrar?.available || includedHostingResult()!.registrar?.isAvailable) && !includedHostingResult()!.registrar?.isPremium ? "green" : "red"}>
                    {includedHostingResult()!.registrar?.isPremium ? tr("Premium, not included") : Boolean(includedHostingResult()!.registrar?.available || includedHostingResult()!.registrar?.isAvailable) ? tr("Available, included") : tr("Taken")}
                  </Tag>
                ) : null}
                {typedHostingContact() && !hostingDomainContactId() ? (
                  <RegistrantContactFields idPrefix="hosting-registrant" value={hostingContactForm()} onChange={(key, value) => setHostingContactForm((current) => ({ ...current, [key]: value }))} />
                ) : null}
                {hostingDomainContacts().length ? (
                  <>
                    <Select data-kh-notrack
                      id="hosting-included-domain-contact"
                      labelText={tr("Registrant contact")}
                      value={hostingDomainContactId()}
                      onChange={(event) => setHostingDomainContactId(event.target.value)}
                    >
                      <SelectItem value="" text={tr("Choose a registrant contact")} />
                      {hostingDomainContacts().map((contact) => (
                        <SelectItem value={contact.id} text={`${contact.first_name} ${contact.last_name} (${contact.email})`} />
                      ))}
                    </Select>
                    <Button data-kh-track="shared_hosting.close_contact_form" kind="ghost" size="sm" onClick={() => setShowHostingContactForm((current) => !current)}>
                      {showHostingContactForm() ? tr("Close contact form") : tr("Add another contact")}
                    </Button>
                  </>
                ) : (
                  typedHostingContact() ? null : <p class="table-secondary">{tr("A real registrant contact is required by the registrar. Add it here; no placeholder contact data is generated.")}</p>
                )}

                {showHostingContactForm() ? (
                  <div class="dash-section">
                    <Grid>
                      {([
                        ["label", "Label"], ["firstName", "First name"], ["lastName", "Last name"], ["companyName", "Company (optional)"],
                        ["email", "Email"], ["phoneCountryCode", "Phone country code"], ["phone", "Phone"], ["address", "Address"],
                        ["city", "City"], ["state", "State / region"], ["postalCode", "Postal code"], ["country", "Country code (2 letters)"],
                      ] as Array<[keyof typeof hostingContactForm, string]>).map(([key, label]) => (
                        <Column sm={4} md={4} lg={8}>
                          <TextInput
                            id={`hosting-domain-contact-${key}`}
                            labelText={label}
                            value={hostingContactForm()[key]}
                            onChange={(event) => setHostingContactForm((current) => ({ ...current, [key]: event.target.value }))}
                          />
                        </Column>
                      ))}
                    </Grid>
                    <Button data-kh-notrack size="sm" disabled={busy() === "hosting-contact-save"} onClick={() => void saveHostingDomainContact()}>
                      {busy() === "hosting-contact-save" ? tr("Saving contact…") : tr("Save registrant contact")}
                    </Button>
                  </div>
                ) : null}
                <p class="table-secondary">{tr("Registration is $0 for the first year. From year two, the domain renews at the normal live domain renewal price.")}</p>
              </div>
            ) : null}
          </div>
        </div>

        <aside class="hosting-order-card__summary">
          <div class="hosting-order-card__summary-head">
            <span>{tr("Order summary")}</span>
            {orderPlanDetails() ? <Tag type="blue">{panelName(orderPlanDetails()!.panel)}</Tag> : null}
          </div>
          <div>
            <h4>{orderPlanDetails()?.name || tr("Choose a plan")}</h4>
            <p>{orderPlanDetails() ? tr("{v0}/month base price", { v0: moneyMicros(orderPlanDetails()!.monthly_price_micros) }) : tr("Select a hosting plan to continue.")}</p>
          </div>

          {orderPlanDetails() ? (
            <div class="hosting-order-card__resources">
              <span><small>{tr("Storage")}</small><strong>{orderPlanDetails()!.storage_mb ? hostingMb(orderPlanDetails()!.storage_mb) : orderPlanDetails()!.storage_gb ? `${orderPlanDetails()!.storage_gb} GB` : "—"}</strong></span>
              <span><small>{tr("Email")}</small><strong>{hostingLimit(orderPlanDetails()!.email_accounts)}</strong></span>
              <span><small>{tr("Databases")}</small><strong>{hostingLimit(orderPlanDetails()!.databases)}</strong></span>
            </div>
          ) : null}

          <dl class="hosting-order-card__summary-list">
            <div><dt>{tr("Billing")}</dt><dd>{orderPeriod()} month{Number(orderPeriod()) === 1 ? "" : "s"}</dd></div>
            <div><dt>{tr("Support")}</dt><dd>{orderSupportLevel() === "managed" ? tr("Managed") : tr("Unmanaged")}</dd></div>
            <div><dt>{tr("Domain")}</dt><dd>{orderDomainLabel()}</dd></div>
            {freeOrder() && orderGrant() ? <div><dt>{tr("Free offer")}</dt><dd>−{moneyMicros(orderQuote()?.amountMicros ?? 0)}</dd></div> : null}
            <PromoLines quote={hostingPromo.quote()} />
          </dl>

          {!freeOrder() && !orderPlanIsFree() ? (
            <PromoCodeField
              id="hosting-order-promo"
              applied={hostingPromo.code()}
              note={hostingPromo.note()}
              discountLabel={hostingPromo.quote() ? `−${moneyMicros(hostingPromo.quote()!.discountMicros)}` : null}
              disabled={!orderPlan() || busy() === "purchase"}
              onApply={hostingPromo.apply}
              onRemove={hostingPromo.remove}
            />
          ) : null}

          <div class="hosting-order-card__total">
            <span>{tr("Due now")}</span>
            <strong aria-live="polite">{orderPriceLoading() ? tr("Calculating…") : <PromoTotal quote={hostingPromo.quote()} micros={orderTotalMicros()} />}</strong>
          </div>
          <OrderDue dueMicros={orderPriceLoading() ? null : orderTotalMicros()} renewalMicros={orderQuote()?.amountMicros} months={Number(orderPeriod())} balanceMicros={flow.balance()} />

          <OrderConsent id="hosting-order-consent" free={consentKind() === "free"} checked={hostingConsent()} onChange={(checked) => setConsentGiven(checked ? consentKind() : null)} />

          <Button data-kh-notrack
            size="sm"
            disabled={
              !hostingConsent() ||
              !orderPlan() ||
              (domainMode() === "owned" && !orderDomain().trim()) ||
              (freeOrder() && domainMode() === "owned" && !freeOwnedDnsReady()) ||
              (domainMode() === "included" && (!includedDomainReady() || !hostingContactReady())) ||
              busy() === "purchase" ||
              flow.finishing() ||
              orderPriceLoading()
            }
            onClick={() => void purchase()}
          >
            {busy() === "purchase" ? tr("Ordering…") : orderPriceLoading() ? tr("Calculating…") : freeOrder() || orderPlanIsFree() ? tr("Get it free") : tr("Pay {v0} from balance", { v0: moneyMicros(orderTotalMicros()) })}
          </Button>
        </aside>
      </div>
    </Tile>
  ) : null;

  return (
    <Layer withBackground class="dash-section product-workspace">
      <WorkspaceActions>
        <Button data-kh-track="shared_hosting.refresh" kind="ghost" size="sm" renderIcon={Renew} onClick={() => void load()} disabled={loading()}>{tr("Refresh")}</Button>
      </WorkspaceActions>
      {data() && !data()!.services.length && !flow.guest ? (
        <WorkspaceFigures
          items={[
            [tr("Hosting services"), data()!.services.length],
            [tr("Available plans"), data()!.plans.filter((plan) => plan.published !== false && plan.active !== false).length],
            [tr("Managed support markup"), `${data()!.managedMarkupPercent}%`],
          ]}
        />
      ) : null}

      <WorkspaceNotice notice={notice()} onClose={() => setNotice(null)} />
      <FinishingOrder when={flow.finishing()} />

      {loading() ? <WorkspaceSkeleton /> : data() ? (
        <div class="hosting-workspace-flow hosting-workspace-flow--manage">
          {data()!.services.length ? (
            <>
              {/* Customers who already have hosting land on its management first: pick the service, then
                  manage it in tabs. Ordering another service is the last tab. */}
                {data()!.services.length > 1 ? (
                <TableContainer class="hosting-existing-services" title={tr("Hosting services")}>
                  <Table size="lg">
                    <TableHead>
                      <TableRow>
                        <TableHeader>{tr("Domain")}</TableHeader>
                        <TableHeader>{tr("Plan")}</TableHeader>
                        <TableHeader>{tr("Panel")}</TableHeader>
                        <TableHeader>{tr("Status")}</TableHeader>
                        <TableHeader>{tr("Renews")}</TableHeader>
                        <TableHeader />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {data()!.services.map((service) => (
                        <TableRow>
                          <TableCell>{service.primary_domain}</TableCell>
                          <TableCell>{planWithPanel(service.plan_name, null)}</TableCell>
                          <TableCell>{panelName(service.control_panel)}</TableCell>
                          <TableCell>{statusTag(service.status)}</TableCell>
                          <TableCell>{formatDate(service.renews_at)}</TableCell>
                          <TableCell>
                            {selectedId() === service.id
                              ? <Tag type="blue" renderIcon={Checkmark}>{tr("Selected")}</Tag>
                              : <Button data-kh-track="shared_hosting.manage" kind="ghost" size="sm" onClick={() => { setSelectedId(service.id); setStats(null); setUpgradeQuote(null); setNeed(undefined); setManageTab(0); }}>{tr("Manage")}</Button>}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : null}
              {selected() ? (
                <Keyed by={`${selected()?.id}-${orderIntent()}`}><Tabs selectedIndex={manageTab()} onChange={({ selectedIndex }) => setManageTab(selectedIndex)}>
                  <TabList aria-label={tr("Manage {v0}", { v0: selected()!.primary_domain })} contained={false} class="hosting-manage__tabs">
                    <Tab data-kh-track="shared_hosting.manage_2">{tr("Manage")}</Tab>
                    <Tab data-kh-track="shared_hosting.billing_renewal">{tr("Billing and renewal")}</Tab>
                    <Tab data-kh-track="shared_hosting.upgrade_storage">{tr("Upgrade and storage")}</Tab>
                    <Tab data-kh-track="shared_hosting.order_another_service">{tr("Order another service")}</Tab>
                  </TabList>
                  <TabPanels>
                    <TabPanel class="hosting-manage__panel">
                      <Grid class="hosting-selected-service">
                        <Column sm={4} md={8} lg={16}>
                          <Tile>
                            <h3>{selected()!.primary_domain}</h3>
                            <MetaLine items={[planWithPanel(selected()!.plan_name, selected()!.control_panel), `${readable(selected()!.support_level)} support`]} />
                            <MetaLine
                              class="table-secondary"
                              items={selectedIsFree()
                                ? ["Free ($0)", tr("Free indefinitely")]
                                : [tr("Renews {v0}", { v0: formatDate(selected()!.renews_at) }), selected()!.renewal_price != null ? `Renewal ${moneyUsd(selected()!.renewal_price)}` : tr("Renewal price unavailable")]}
                            />
                            {panelBlockedReason(selected()!.status, selectedIsFree()) ? (
                              <p class="hosting-panel-blocked">{panelBlockedReason(selected()!.status, selectedIsFree())}</p>
                            ) : (
                              <>
                              {/* Opening the panel is what reactivates an inactive free site. */}
                              {selectedIsInactive() ? (
                                <p class="hosting-panel-blocked">{tr("It was not used for 30 days, so it is inactive. Its data is kept.")} {tr("If it stays inactive for 30 more days, it is deleted with its data.")}</p>
                              ) : null}
                              <div class="button-row">
                                <Button data-kh-track="shared_hosting.reactivate" size="sm" renderIcon={Launch} disabled={busy() === "panel"} onClick={() => void openPanel("panel")}>{selectedIsInactive() ? (busy() === "panel" ? tr("Reactivating…") : tr("Reactivate")) : tr("Open panel")}</Button>
                                <Button data-kh-track="shared_hosting.file_manager" kind="secondary" size="sm" renderIcon={Launch} disabled={busy() === "filemanager"} onClick={() => void openPanel("filemanager")}>{tr("File manager")}</Button>
                                <Button data-kh-track="shared_hosting.usage" kind="ghost" size="sm" disabled={busy() === "stats"} onClick={() => void loadStats(selected()!.id)}>{tr("Usage")}</Button>
                              </div>
                              </>
                            )}
                            <Show when={currentReading()}>{(current) => (
                              <Keyed by={selected()?.id}>
                                <StorageAdvice serviceId={selected()!.id} reading={current()} onCompare={higherPlans().length ? () => comparePlans("disk") : undefined} />
                                <HostingNeeds reading={current()} panel={panelName(selected()!.control_panel)} canCompare={higherPlans().length > 0} onCompare={comparePlans} />
                              </Keyed>
                            )}</Show>
                            <Keyed by={selected()?.id}><HostingPanelLogin
                              serviceId={selected()!.id}
                              panelName={panelName(selected()!.control_panel)}
                              active={String(selected()!.status).toLowerCase() === "active"}
                              settingUp={["pending", "provisioning"].includes(String(selected()!.status).toLowerCase())}
                            /></Keyed>
                            {selected()!.primary_domain && !/\.kmerhosting\.com$/i.test(selected()!.primary_domain) ? (
                              <HostingDnsGuide
                                dns={selected()!.dns}
                                check={dnsCheck()}
                                checking={dnsChecking()}
                                domain={selected()!.primary_domain.toLowerCase()}
                                onCheck={() => void checkHostingDns(selected()!.primary_domain, { serviceId: selected()!.id })}
                              />
                            ) : null}
                          </Tile>
                        </Column>
                        {stats() ? (
                          <Column sm={4} md={8} lg={16}>
                            <Tile class="hosting-usage">
                              <div class="hosting-usage__head">
                                <div>
                                  <h3>{tr("Live usage")}</h3>
                                  <p class="table-secondary">{tr("Panel account")} <strong>{stats()!.account?.package || selected()!.plan_name}</strong></p>
                                </div>
                                <div class="hosting-usage__actions">
                                  {statusTag(stats()!.account?.status || selected()!.status)}
                                  <Button data-kh-track="shared_hosting.refresh_2" kind="ghost" size="sm" renderIcon={Renew} disabled={busy() === "stats"} onClick={() => void loadStats(selected()!.id)}>{tr("Refresh")}</Button>
                                </div>
                              </div>
                              <div class="hosting-usage__meters">
                                <UsageMeter label={tr("Disk")} used={stats()!.account?.diskUsedMb} limit={stats()!.account?.diskLimitMb} unit="mb" />
                                <UsageMeter label={tr("Bandwidth")} used={stats()!.account?.bandwidthUsedMb} limit={stats()!.account?.bandwidthLimitMb} unit="mb" />
                                <UsageMeter label={tr("Email accounts")} used={stats()!.account?.emailsUsed} limit={stats()!.account?.emailsLimit} />
                                <UsageMeter label={tr("Databases")} used={stats()!.account?.databasesUsed} limit={stats()!.account?.databasesLimit} />
                                <UsageMeter label={tr("FTP accounts")} used={stats()!.account?.ftpUsed} limit={stats()!.account?.ftpLimit} />
                              </div>
                              <dl class="hosting-usage__facts">
                                <div><dt>{tr("Server")}</dt><dd>{stats()!.server?.name || "—"}</dd></div>
                                <div><dt>{tr("IP address")}</dt><dd>{stats()!.server?.ip || "—"}</dd></div>
                                <div><dt>{tr("Server status")}</dt><dd class="hosting-usage__status">{stats()!.server?.status || "—"}</dd></div>
                                <div><dt>{tr("Nameservers")}</dt><dd>{(stats()!.server?.nameservers || []).length ? (stats()!.server?.nameservers || []).map((ns) => <span>{ns}</span>) : "—"}</dd></div>
                              </dl>
                              {(stats()!.domains || []).length ? (
                                <TableContainer title={tr("Domains and SSL")} class="hosting-usage__domains">
                                  <Table size="sm">
                                    <TableHead><TableRow><TableHeader>{tr("Domain")}</TableHeader><TableHeader>{tr("Status")}</TableHeader><TableHeader>SSL</TableHeader></TableRow></TableHead>
                                    <TableBody>
                                      {(stats()!.domains || []).map((domain, index) => (
                                        <TableRow>
                                          <TableCell>{domain.domain || "—"}</TableCell>
                                          <TableCell><Tag class="kh-dot" size="sm" type={domain.suspended ? "red" : "green"}>{domain.suspended ? tr("Suspended") : tr("Active")}</Tag></TableCell>
                                          <TableCell><Tag class="kh-dot" size="sm" type={domain.sslEnabled ? "green" : "gray"}>{domain.sslEnabled ? tr("On") : tr("Off")}</Tag></TableCell>
                                        </TableRow>
                                      ))}
                                    </TableBody>
                                  </Table>
                                </TableContainer>
                              ) : null}
                            </Tile>
                          </Column>
                        ) : null}
                      </Grid>
                    </TabPanel>
                    <TabPanel class="hosting-manage__panel">
                      <Grid class="hosting-selected-service">
                        <Column sm={4} md={8} lg={16}>
                          <Tile>
                            <h3>{tr("Renewal and cancellation")}</h3>
                            <Toggle data-kh-track="shared_hosting.automatic_renewal"
                              id={`hosting-auto-renew-${selected()!.id}`}
                              labelText={tr("Automatic renewal")}
                              labelA={tr("Off")}
                              labelB={tr("On")}
                              toggled={Boolean(selected()!.auto_renew)}
                              disabled={busy() === "auto-renew" || Boolean(cancellation()?.cancellationScheduled)}
                              onToggle={(enabled) => void setHostingAutoRenew(enabled)}
                            />
                            {!selectedIsFree() ? (
                              <Select data-kh-track="shared_hosting.renewal_period" id={`hosting-renew-period-${selected()!.id}`} labelText={tr("Renewal period")} value={renewMonths()} onChange={(event) => setRenewMonths(event.target.value)}>
                                {data()!.billingPeriods.map((months) => (
                                  <SelectItem
                                    value={String(months)}
                                    text={tr(months === 1 ? "{v0} month for {v1}" : "{v0} months for {v1}", { v0: months, v1: moneyMicros(data()!.renewalQuotesByService[selected()!.id]?.[String(months)] || 0) })}
                                  />
                                ))}
                              </Select>
                            ) : (
                              <p class="table-secondary">{tr("Free Hosting renews automatically one month at a time at $0 when Automatic renewal is enabled. Manual renewal is not available.")}</p>
                            )}
                            <div class="button-row">
                              {!selectedIsFree() ? (
                                <Button data-kh-track="shared_hosting.renew_now"
                                  size="sm"
                                  disabled={busy() === "renew"}
                                  onClick={async () => {
                                    const charge = moneyMicros(data()!.renewalQuotesByService[selected()!.id]?.[String(renewMonths())] || 0);
                                    const period = `${renewMonths()} month${Number(renewMonths()) === 1 ? "" : "s"}`;
                                    const confirmed = await confirm({
                                      title: `Renew ${selected()!.primary_domain}?`,
                                      amount: charge,
                                      body: <p>{selected()!.plan_name} will be renewed for {period}.</p>,
                                      acknowledge: tr("I understand that this charge is taken from my balance now and cannot be undone."),
                                      confirmLabel: payLabel(charge),
                                    });
                                    const renewal = confirmed ? hostingRenewal(selected(), Number(renewMonths())) : null;
                                    if (renewal) void paid.pay(renewal);
                                  }}
                                >
                                  {tr("Renew now")}
                                </Button>
                              ) : null}
                              {cancellation()?.cancellationScheduled ? (
                                <Button data-kh-track="shared_hosting.keep_service"
                                  kind="secondary"
                                  size="sm"
                                  disabled={busy() === "cancel"}
                                  onClick={() => void mutate(
                                    "cancel",
                                    () => dashProduct("hosting", "cancellation", "/revoke", { serviceId: selected()!.id }),
                                    "Cancellation revoked",
                                  )}
                                >
                                  {tr("Keep service")}
                                </Button>
                              ) : (
                                <Button data-kh-track="shared_hosting.cancel_at_period_end"
                                  kind="danger--tertiary"
                                  size="sm"
                                  disabled={busy() === "cancel"}
                                  onClick={() => void mutate(
                                    "cancel",
                                    () => dashProduct("hosting", "cancellation", "/request", { serviceId: selected()!.id }),
                                    "Cancellation scheduled",
                                  )}
                                >
                                  {tr("Cancel at period end")}
                                </Button>
                              )}
                            </div>
                            {cancellation()?.cancellationScheduled ? <p class="table-secondary">{tr("Cancellation scheduled for")} {formatDate(cancellation()!.cancelAt)}.</p> : null}
                          </Tile>
                        </Column>
                        <Column sm={4} md={8} lg={16}>
                          <HostingInvoicesCard serviceId={selected()!.id} refreshKey={selected()!.current_plan_code} />
                        </Column>
                      </Grid>
                    </TabPanel>
                    <TabPanel class="hosting-manage__panel">
                      {currentPlan() ? (
                        <Grid class="hosting-selected-service">
                        {currentPlan() && Number(currentPlan()!.monthly_price_micros || 0) > 0 ? (
                          <Column sm={4} md={8} lg={16}>
                            <Tile class="storage-addon">
                              <h3>{tr("Extra storage")}</h3>
                              <p class="table-secondary">
                                {selected()!.storage_gb ? tr("{v0} GB currently available", { v0: selected()!.storage_gb! }) : tr("Current storage is unavailable")}.
                                {tr("Add {size} GB for {price}/month. The first charge covers the days left until the next renewal.", { size: data()!.storageAddon?.gbPerBlock ?? 30, price: moneyMicros(data()!.storageAddon?.monthlyPriceMicros ?? 1000000) })}
                              </p>
                              <div class="body-copy">
                                <p><strong>{tr("Active extra storage:")}</strong> {Number(selected()!.storage_addon_blocks || 0) * (data()!.storageAddon?.gbPerBlock ?? 30)} GB</p>
                                <p><strong>{tr("Maximum extra storage:")}</strong> {(data()!.storageAddon?.maxBlocks ?? 10) * (data()!.storageAddon?.gbPerBlock ?? 30)} GB</p>
                              </div>
                              {!selected()!.auto_renew ? (
                                <InlineNotification
                                  kind="info"
                                  lowContrast
                                  hideCloseButton
                                  title={tr("Automatic renewal required")}
                                  subtitle={tr("Enable automatic renewal before adding recurring storage.")}
                                />
                              ) : Number(selected()!.storage_addon_blocks || 0) >= (data()!.storageAddon?.maxBlocks ?? 10) ? (
                                <p class="table-secondary">{tr("Maximum extra storage reached.")}</p>
                              ) : storageQuote() ? (
                                <>
                                  <div class="body-copy">
                                    <p><strong>{tr("Charge now:")}</strong> {moneyMicros(storageQuote()!.chargeMicros)}</p>
                                    <p><strong>{tr("New storage total:")}</strong> {storageQuote()!.totalStorageGb} GB</p>
                                    <p><strong>{tr("Storage add-on at next renewal:")}</strong> {moneyMicros(storageQuote()!.nextRenewalStorageAddonMicros)} / {storageQuote()!.billingMonths} month{storageQuote()!.billingMonths === 1 ? "" : "s"}</p>
                                  </div>
                                  <div class="button-row">
                                    <Button data-kh-track="shared_hosting.add_storage" size="sm" disabled={busy() === "storage-add"} onClick={() => void addStorage()}>
                                      {busy() === "storage-add" ? tr("Adding…") : payLabel(moneyMicros(storageQuote()!.chargeMicros))}
                                    </Button>
                                    <Button data-kh-track="shared_hosting.cancel" kind="ghost" size="sm" onClick={() => setStorageQuote(null)}>{tr("Cancel")}</Button>
                                  </div>
                                </>
                              ) : (
                                <Button data-kh-track="shared_hosting.review_gb"
                                  kind="secondary"
                                  size="sm"
                                  disabled={busy() === "storage-quote" || !selected()!.auto_renew}
                                  onClick={() => void quoteStorage()}
                                >
                                  {busy() === "storage-quote" ? tr("Calculating…") : `Review +${data()!.storageAddon?.gbPerBlock ?? 30} GB`}
                                </Button>
                              )}
                            </Tile>
                          </Column>
                        ) : null}
                        {currentPlan() ? (
                          <Column sm={4} md={8} lg={16}>
                            <Tile>
                              <h3>{tr("Upgrade")}</h3>
                              <p class="table-secondary">{selectedIsFree()
                                ? tr("Move up from a free plan to a paid plan of the same panel. Your site stays where it is, you pay the first period now and it starts today. Extra storage is not available on free plans.")
                                : tr("Upgrades stay within the same panel and workload family. The charge is prorated for paid time remaining.")}</p>
                              <Grid>
                                <Column sm={4} md={3} lg={6}>
                                  <Select data-kh-track="shared_hosting.target_plan"
                                    id={`hosting-upgrade-plan-${selected()!.id}`}
                                    labelText={tr("Target plan")}
                                    value={targetPlan()}
                                    onChange={(event) => { setTargetPlan(event.target.value); setUpgradeQuote(null); }}
                                  >
                                    {upgradePlans().map((plan) => (
                                      <SelectItem value={plan.code} text={`${plan.name} (${moneyMicros(plan.monthly_price_micros)}/mo)`} />
                                    ))}
                                  </Select>
                                </Column>
                                <Column sm={4} md={3} lg={5}>
                                  <Select data-kh-track="shared_hosting.support_2"
                                    id={`hosting-upgrade-support-${selected()!.id}`}
                                    labelText={tr("Support")}
                                    value={targetSupport()}
                                    onChange={(event) => { setTargetSupport(event.target.value); setUpgradeQuote(null); }}
                                  >
                                    <SelectItem value="unmanaged" text={tr("Unmanaged")} disabled={selected()!.support_level === "managed"} />
                                    <SelectItem value="managed" text={`Managed (+${data()!.managedMarkupPercent}%)`} />
                                  </Select>
                                </Column>
                                <Column sm={4} md={2} lg={5}>
                                  <Button data-kh-track="shared_hosting.calculate_upgrade"
                                    kind="secondary"
                                    size="sm"
                                    disabled={
                                      busy() === "upgrade-quote" ||
                                      !targetPlan() ||
                                      (targetPlan() === selected()!.current_plan_code && targetSupport() === selected()!.support_level) ||
                                      !mayUpgrade()
                                    }
                                    onClick={() => void quoteUpgrade()}
                                  >
                                    {busy() === "upgrade-quote" ? tr("Calculating…") : tr("Calculate upgrade")}
                                  </Button>
                                </Column>
                              </Grid>
                              {targetPlan() ? (() => {
                                const target = upgradePlans().find((plan) => plan.code === targetPlan());
                                return target ? <>
                                  {target.code !== currentPlan()!.code ? <PlanComparison current={currentPlan()!} target={target} price={moneyMicros} /> : null}
                                  <PlanIncludedFeatures planName={target.name} features={target.features} />
                                </> : null;
                              })() : null}
                              {upgradeQuote() ? (
                                <>
                                  <div class="body-copy">
                                    <p><strong>{tr("Charge now:")}</strong> {moneyMicros(upgradeQuote()!.estimatedChargeMicros)}</p>
                                    {selectedIsFree() ? <p><strong>{tr("Automatic renewal")}</strong> {selected()!.auto_renew ? tr("On") : tr("Off")}</p> : null}
                                    {!selectedIsFree() ? <p><strong>{tr("Paid time remaining:")}</strong> {Number(upgradeQuote()!.remainingPaidMonthsEquivalent || 0).toFixed(1)} months equivalent</p> : null}
                                    <p><strong>{tr("Next renewal:")}</strong> {moneyMicros(upgradeQuote()!.nextPeriodAmountMicros)} / {upgradeQuote()!.billingMonths} month{upgradeQuote()!.billingMonths === 1 ? "" : "s"}</p>
                                  </div>
                                  <OrderDue dueMicros={upgradeQuote()!.estimatedChargeMicros} balanceMicros={upgradeBalance()} />
                                  <Button data-kh-track="shared_hosting.upgrade_now" size="sm" disabled={busy() === "upgrade" || !mayUpgrade()} onClick={() => void upgrade()}>
                                    {busy() === "upgrade" ? tr("Upgrading…") : Number(upgradeQuote()!.estimatedChargeMicros) > 0 ? payLabel(moneyMicros(upgradeQuote()!.estimatedChargeMicros)) : tr("Upgrade now")}
                                  </Button>
                                </>
                              ) : null}
                            </Tile>
                          </Column>
                        ) : null}
                        {currentPlan() && Number(currentPlan()!.monthly_price_micros || 0) > 0 ? (
                          <Keyed by={`downgrade-${selected()?.id}`}><Column sm={4} md={8} lg={16}>
                            <HostingPlanChangeCard
                              mode="downgrade"
                              serviceId={selected()!.id}
                              currentPlanCode={currentPlan()!.code}
                              currentSupport={selected()!.support_level}
                              supportLevels={{ managedMarkupPercent: data()!.managedMarkupPercent }}
                              options={upgradePlans()}
                              blocked={Boolean(cancellation()?.cancellationScheduled) || selected()!.status !== "active"}
                              onNotice={setNotice}
                              onChanged={load}
                            />
                          </Column></Keyed>
                        ) : null}
                        </Grid>
                      ) : null}
                    </TabPanel>
                    <TabPanel class="hosting-manage__panel">
                    {orderCard()}
                    </TabPanel>
                  </TabPanels>
                </Tabs></Keyed>
              ) : null}
            </>
          ) : (
            <>
              {orderCard()}
            </>
          )}
        </div>
      ) : null}
    </Layer>
  );
}


export function ResellerHostingWorkspace(props: { onSupport: () => void }) {
  const clientNav = createClientNav();
  // Opened from the header "Create" menu: start on the order tab.
  const orderIntent = createOrderIntent();
  const dashProduct = useProductApi();
  const openLink = useSessionLink();
  const confirm = useConfirm();
  const [data, setData] = createSignal<ResellerBootstrap | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [notice, setNotice] = createSignal<Notice>(null);
  const [busy, setBusy] = createSignal("");
  const [planCode, setPlanCode] = createSignal("");
  const [billingMonths, setBillingMonths] = createSignal("1");
  const [primaryDomain, setPrimaryDomain] = createSignal("");
  const [quote, setQuote] = createSignal<ResellerQuote | null>(null);
  const [renewalMonths, setRenewalMonths] = createSignal("1");
  // Service shown in the detail cards below the table (null = the first one).
  const [selectedId, setSelectedId] = createSignal<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const next = await dashProduct<ResellerBootstrap>("hosting", "management", "/reseller/bootstrap", {});
      if (!data()) setBillingMonths(String(periodOfLink([1, 3, 6, 12]) ?? 1));
      setData(next);
      setSelectedId((current) => current || requestedService());
      const requestedPlanCode = typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("plan") || "";
      setPlanCode((current) => current || next.plans.find((plan) => plan.published && plan.code === requestedPlanCode)?.code || next.plans.find((plan) => plan.published)?.code || "");
      const service = (id: string) => next.services.find((item) => item.id === id);
      void paid.resume({
        "reseller-renew": (id, { months }) => resellerRenewal(service(id), Number(months)),
        "hosting-upgrade": (id, { planCode }) => service(id) && hostingUpgrade({ view: "reseller-hosting", service: { id, current_plan_code: service(id)!.current_plan_code }, planCode: String(planCode) }),
      });
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to load Reseller Hosting"), subtitle: errorMessage(error) });
    } finally {
      setLoading(false);
    }
  };

  createEffect(on([() => load], () => { void load(); }));

  createEffect(on([data, planCode, billingMonths], () => {
    if (!planCode() || !data()) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    void dashProduct<ResellerQuote>("hosting", "management", "/reseller/quote", {
      planCode: planCode(),
      billingMonths: Number(billingMonths()),
      extraStorageGb: 0,
    }).then((next) => {
      if (!cancelled) setQuote(next);
    }).catch((error) => {
      if (!cancelled) {
        setQuote(null);
        setNotice({ kind: "error", title: tr("Unable to calculate reseller hosting price"), subtitle: errorMessage(error) });
      }
    });
    onCleanup(() => { cancelled = true; });
  }));

  const selectedPlan = () => data()?.plans.find((plan) => plan.code === planCode()) || null;
  const renewalQuoteFor = (service: ResellerService) => data()?.renewalQuotesByService?.[service.id]?.[Number(renewalMonths())] ?? null;

  const [resellerConsent, setResellerConsent] = createSignal(false);
  // The price on screen may still be the one of the previous choice.
  const currentQuote = () => quote()?.planCode === planCode() && Number(quote()?.billingMonths) === Number(billingMonths()) ? quote() : null;
  const resellerPromo = createOrderPromo(() => currentQuote()
    ? { product: "reseller", choice: planCode(), months: Number(billingMonths()), amountMicros: currentQuote()!.amountMicros } : null);
  const resellerDueMicros = () => currentQuote() && !resellerPromo.pending() ? resellerPromo.quote()?.totalMicros ?? currentQuote()!.amountMicros : null;
  const resellerForm = {
    request: () => ({
      planCode: planCode(),
      billingMonths: Number(billingMonths()),
      extraStorageGb: 0,
      primaryDomain: primaryDomain().trim(),
      promoCode: resellerPromo.quote()?.code,
    }),
    capture: () => ({ plan: planCode(), months: billingMonths(), domain: primaryDomain(), ...resellerPromo.capture(), consent: resellerConsent() }),
    restore: async (kept: { plan: string; months: string; domain: string; promoCode: string | null; promoRefused?: boolean; consent: boolean }) => {
      batch(() => {
        setPlanCode(kept.plan);
        setBillingMonths(kept.months);
        setPrimaryDomain(kept.domain);
        setResellerConsent(kept.consent);
      });
      if (selectedPlan()?.active === false || !await until(() => Boolean(currentQuote()), 15_000)) {
        setNotice({ kind: "warning", title: tr("Price unavailable") });
        return false;
      }
      const refused = await resellerPromo.restore(kept);
      if (refused) setNotice({ kind: "warning", title: refused });
      return !refused;
    },
    fullMicros: () => currentQuote()?.amountMicros ?? null,
    amountMicros: () => resellerDueMicros(),
    ready: (): boolean => resellerConsent() && Boolean(primaryDomain().trim()),
    pay: (): Promise<void> => purchase(),
    notify: setNotice,
  } satisfies OrderForm<any>;
  const flow: OrderFlow = createOrderFlow("reseller", resellerForm);
  const purchase = async () => {
    if (!resellerConsent() || !selectedPlan() || !currentQuote() || !primaryDomain().trim()) return;
    if (flow.guest) return flow.signIn();
    setBusy("purchase");
    setNotice(null);
    try {
      const outcome = await flow.order((idempotencyKey) => dashProduct("hosting", "management", "/reseller/purchase", { ...resellerForm.request(), idempotencyKey }));
      if (outcome.status === "asked") return;
      setNotice({ kind: "success", title: tr("Reseller Hosting order confirmed"), subtitle: tr("Activation is in progress. DirectAdmin access will appear here when ready.") });
      setPrimaryDomain("");
      setResellerConsent(false);
      await load();
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to order reseller hosting"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };
  // The order kept before signing in or topping up, once the page is loaded.
  onMount(() => void until(() => Boolean(data())).then((loaded) => { if (loaded) void flow.resume(); }));

  const paid = createPaidActions({ setBusy, setNotice, reload: load });
  const resellerRenewal = (service: ResellerService | null | undefined, months: number): PaidAction | null => service ? {
    kind: "reseller-renew",
    target: service.id,
    params: { months },
    state: () => service.renews_at ?? "",
    amountMicros: Number(data()?.renewalQuotesByService?.[service.id]?.[months] ?? 0),
    returnPath: `/?view=reseller-hosting&service=${service.id}`,
    send: (idempotencyKey) => dashProduct("hosting", "management", "/reseller/renew", { serviceId: service.id, billingMonths: months, idempotencyKey }),
    busy: `renew:${service.id}`,
    success: { title: tr("Reseller Hosting renewed"), subtitle: tr("The selected period has been added. Any previously scheduled cancellation for this service was removed.") },
    failure: tr("Unable to renew reseller hosting"),
  } : null;

  const openPanel = async (service: ResellerService, target: "panel" | "filemanager" = "panel") => {
    setBusy(`${target}:${service.id}`);
    setNotice(null);
    try {
      const result = await dashProduct<{ url: string }>("hosting", "api", "/service/login", { serviceId: service.id, target });
      if (!/^https?:\/\//i.test(result.url)) throw new Error(tr("DirectAdmin did not return a valid login URL."));
      openLink(target === "filemanager"
        ? { url: result.url, title: tr("File manager is ready"), buttonLabel: tr("Open file manager") }
        : { url: result.url, title: tr("DirectAdmin is ready"), buttonLabel: tr("Open DirectAdmin") });
    } catch (error) {
      setNotice({ kind: "error", title: target === "filemanager" ? tr("Unable to open the file manager") : tr("Unable to open DirectAdmin"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const mutate = async (key: string, action: () => Promise<unknown>, success: string) => {
    setBusy(key);
    setNotice(null);
    try {
      await action();
      setNotice({ kind: "success", title: success });
      await load();
    } catch (error) {
      setNotice({ kind: "error", title: tr("Reseller Hosting operation failed"), subtitle: errorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const selected = () => data()?.services.find((service) => service.id === selectedId()) || data()?.services[0] || null;
  const confirmRenew = async (service: ResellerService) => {
    const renewalCharge = renewalQuoteFor(service);
    if (renewalCharge == null) return;
    const period = `${renewalMonths()} month${Number(renewalMonths()) === 1 ? "" : "s"}`;
    const confirmed = await confirm({
      title: `Renew ${service.primary_domain || service.plan_name}?`,
      amount: moneyMicros(renewalCharge),
      body: <><p>{service.plan_name} will be renewed for {period}.</p>{service.cancellation_requested_at ? <p>{tr("This renewal also removes the scheduled cancellation.")}</p> : null}</>,
      acknowledge: tr("I understand that this charge is taken from my balance now and cannot be undone."),
      confirmLabel: payLabel(moneyMicros(renewalCharge)),
    });
    const renewal = confirmed ? resellerRenewal(service, Number(renewalMonths())) : null;
    if (renewal) void paid.pay(renewal);
  };

  // The order form: alone when the customer has no service yet, last tab otherwise.
  const resellerOrderCard = () => data() ? (
    <Tile class="hosting-order-card reseller-order-card">
      <OrderOpened onOpen={flow.open} />
      <div class="hosting-order-card__heading">
        <div>
          <p class="hosting-order-card__eyebrow">{tr("New reseller plan")}</p>
          <h3>{tr("Choose a plan")}</h3>
          <p>{tr("Prices are paid from your KmerHosting balance. DirectAdmin access appears in this Dashboard after activation.")}</p>
        </div>
        {flow.guest ? null : <Button data-kh-track="reseller_hosting.request_demo_account" kind="tertiary" size="sm" onClick={props.onSupport}>{tr("Request a demo account")}</Button>}
      </div>

      <div class="hosting-order-card__layout">
        <div class="hosting-order-card__configuration">
          <div class="hosting-order-card__fields reseller-order-card__fields">
            <Select data-kh-track="reseller_hosting.plan" id="reseller-plan" labelText={tr("Plan")} value={planCode()} onChange={(event) => setPlanCode(event.target.value)}>
              {data()!.plans.map((plan) => <SelectItem value={plan.code} text={`${plan.name} (${moneyMicros(plan.monthly_price_micros)}/month)`} />)}
            </Select>
            <Select data-kh-track="reseller_hosting.billing_period" id="reseller-term" labelText={tr("Billing period")} value={billingMonths()} onChange={(event) => setBillingMonths(event.target.value)} helperText={/-(?:pro|agency)$/.test(planCode()) ? tr("Free .com, .net or .org domain for the first year with a 1-year plan") : tr("Free .com domain for the first year with a 1-year plan")}>
              {[1, 3, 6, 12].map((months) => <SelectItem value={String(months)} text={months === 1 ? tr("Monthly") : tr("{v0} months ({v1}% off)", { v0: months, v1: months === 3 ? 5 : months === 6 ? 10 : 15 })} />)}
            </Select>
          </div>
          <TextInput id="reseller-primary-domain" labelText={tr("Primary domain")} placeholder="example.com" value={primaryDomain()} onChange={(event) => setPrimaryDomain(event.target.value)} helperText={tr("Free KmerHosting subdomains are no longer available. Use your own domain.")} />
          {selectedPlan() ? <PlanIncludedFeatures planName={selectedPlan()!.name} features={selectedPlan()!.features} /> : null}
        </div>

        {selectedPlan() ? (
          <aside class="hosting-order-card__summary">
            <div class="hosting-order-card__summary-head">
              <span>{tr("Order summary")}</span>
              <Tag type="green">{tr("Available to order")}</Tag>
            </div>
            <div>
              <h4>{selectedPlan()!.name}</h4>
              <p>{selectedPlan()!.description}</p>
            </div>
            <div class="hosting-order-card__resources">
              <span><small>{tr("NVMe storage")}</small><strong>{selectedPlan()!.storage_gb} GB</strong></span>
              <span><small>{tr("Accounts")}</small><strong>{selectedPlan()!.account_limit == null ? tr("Unlimited") : selectedPlan()!.account_limit}</strong></span>
              <span><small>{tr("Bandwidth")}</small><strong>{selectedPlan()!.bandwidth_gb == null ? tr("Unlimited") : selectedPlan()!.bandwidth_gb! >= 1024 && selectedPlan()!.bandwidth_gb! % 1024 === 0 ? `${selectedPlan()!.bandwidth_gb! / 1024} TB` : `${selectedPlan()!.bandwidth_gb} GB`}</strong></span>
            </div>
            <dl class="hosting-order-card__summary-list">
              <div><dt>{tr("Plan price")}</dt><dd>{moneyMicros(selectedPlan()!.monthly_price_micros)}/mo</dd></div>
              <div><dt>{tr("Billing")}</dt><dd>{Number(billingMonths()) === 1 ? tr("Monthly") : tr("{months} months", { months: billingMonths() })}{quote()?.discountPercent ? ` (-${quote()!.discountPercent}%)` : ""}</dd></div>
              <div><dt>{tr("Annual domain")}</dt><dd>{selectedPlan()!.code.endsWith("-pro") || selectedPlan()!.code.endsWith("-agency") ? ".com, .net, .org" : ".com"}</dd></div>
              <div><dt>{tr("Primary domain")}</dt><dd>{primaryDomain().trim().toLowerCase() || tr("Domain not entered")}</dd></div>
              <PromoLines quote={resellerPromo.quote()} />
            </dl>
            <PromoCodeField
              id="reseller-order-promo"
              applied={resellerPromo.code()}
              note={resellerPromo.note()}
              discountLabel={resellerPromo.quote() ? `−${moneyMicros(resellerPromo.quote()!.discountMicros)}` : null}
              disabled={!planCode() || busy() === "purchase"}
              onApply={resellerPromo.apply}
              onRemove={resellerPromo.remove}
            />
            <div class="hosting-order-card__total">
              <span>{tr("Due now")}</span>
              <strong aria-live="polite">{resellerDueMicros() !== null ? <PromoTotal quote={resellerPromo.quote()} micros={currentQuote()!.amountMicros} /> : tr("Calculating…")}</strong>
            </div>
            <OrderDue dueMicros={resellerDueMicros()} renewalMicros={currentQuote()?.amountMicros} months={Number(billingMonths())} balanceMicros={flow.balance()} />
            <OrderConsent id="reseller-order-consent" checked={resellerConsent()} onChange={setResellerConsent} />
            <Button data-kh-notrack disabled={!resellerConsent() || resellerDueMicros() === null || !primaryDomain().trim() || busy() === "purchase" || flow.finishing() || selectedPlan()!.active === false} onClick={() => void purchase()}>
              {busy() === "purchase" ? tr("Submitting order…") : resellerDueMicros() !== null ? tr("Pay {v0} from balance", { v0: moneyMicros(resellerDueMicros()) }) : tr("Calculating…")}
            </Button>
            <p class="table-secondary">{tr("Eligible annual plan holders can claim the domain now or later in Domains. After the included first year, the domain renews at the standard domain price.")}</p>
          </aside>
        ) : null}
      </div>
    </Tile>
  ) : null;

  return (
    <Layer withBackground class="dash-section product-workspace">
      <WorkspaceActions>
        <Button data-kh-track="reseller_hosting.refresh" kind="ghost" size="sm" renderIcon={Renew} onClick={() => void load()} disabled={loading()}>{tr("Refresh")}</Button>
      </WorkspaceActions>
      <WorkspaceNotice notice={notice()} onClose={() => setNotice(null)} />
      <FinishingOrder when={flow.finishing()} />

      {loading() ? <WorkspaceSkeleton tabs={5} /> : data() ? (
        <div class="hosting-workspace-flow hosting-workspace-flow--manage reseller-hosting-workspace-flow">
          {data()!.services.length ? (
            <>
              {/* Management first: pick the service (when there are several), then manage it in tabs. */}
              {data()!.services.length > 1 ? (
                <Tile class="hosting-existing-services reseller-services-card">
                  <div class="section-heading">
                    <div><p class="hosting-order-card__eyebrow">{tr("Your services")}</p><h3>{tr("Reseller hosting services")}</h3><p>{tr("Manage DirectAdmin access, renewal dates, storage and domains for each Reseller Hosting service.")}</p></div>
                  </div>
                  {!data()!.services.length ? <EmptyState title={tr("No reseller service yet")} description={tr("Choose a plan below to order your first Reseller Hosting service.")} /> : (
                    <TableContainer class="reseller-services-table">
                      <Table size="sm">
                        <TableHead><TableRow><TableHeader>{tr("Service")}</TableHeader><TableHeader>{tr("Status")}</TableHeader><TableHeader>{tr("Primary domain")}</TableHeader><TableHeader>{tr("Storage")}</TableHeader><TableHeader>{tr("Renews")}</TableHeader><TableHeader /></TableRow></TableHead>
                        <TableBody>
                          {data()!.services.map((service) => (
                            <TableRow>
                              <TableCell><strong>{service.plan_name}</strong><span class="table-secondary">{service.panel_username ? tr("DirectAdmin account: {v0}", { v0: service.panel_username }) : service.id}</span></TableCell>
                              <TableCell>{statusTag(service.status)}{service.status === "pending" ? <span class="table-secondary">{tr("Activation in progress")}</span> : null}</TableCell>
                              <TableCell>{service.primary_domain || tr("Temporary domain will be assigned automatically")}</TableCell>
                              <TableCell>{service.storage_gb ?? "—"} GB{service.reseller_extra_storage_gb ? ` (${service.reseller_extra_storage_gb} GB extra)` : ""}</TableCell>
                              <TableCell>{service.renews_at ? formatDate(service.renews_at) : tr("Starts after activation")}{service.cancellation_requested_at ? <span class="table-secondary">{tr("Cancellation scheduled")}</span> : null}</TableCell>
                              <TableCell>
                                {selected()?.id === service.id
                                  ? <Tag type="blue" renderIcon={Checkmark}>{tr("Selected")}</Tag>
                                  : <Button data-kh-track="reseller_hosting.manage" kind="ghost" size="sm" onClick={() => setSelectedId(service.id)}>{tr("Manage")}</Button>}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}
                </Tile>
              ) : null}
              {selected() ? (
                <Keyed by={`${selected()?.id}-${orderIntent()}`}><Tabs defaultSelectedIndex={orderIntent() ? 4 : 0}>
                  <TabList aria-label={tr("Manage {v0}", { v0: selected()!.primary_domain || selected()!.plan_name })} contained={false} class="hosting-manage__tabs">
                    <Tab data-kh-track="reseller_hosting.manage_2">{tr("Manage")}</Tab>
                    <Tab data-kh-track="reseller_hosting.billing_renewal">{tr("Billing and renewal")}</Tab>
                    <Tab data-kh-track="reseller_hosting.upgrade">{tr("Upgrade")}</Tab>
                    <Tab data-kh-track="reseller_hosting.domains">{tr("Domains")}</Tab>
                    <Tab data-kh-track="reseller_hosting.order_another_service">{tr("Order another service")}</Tab>
                  </TabList>
                  <TabPanels>
                    <TabPanel class="hosting-manage__panel">
                      <Grid class="hosting-selected-service">
                        <Column sm={4} md={8} lg={16}>
                          <Tile>
                            <h3>{selected()!.primary_domain || selected()!.plan_name}</h3>
                            <MetaLine items={[`${selected()!.plan_name} DirectAdmin`, tr("{v0} GB storage{v1}", { v0: selected()!.storage_gb ?? "—", v1: selected()!.reseller_extra_storage_gb ? ` (${selected()!.reseller_extra_storage_gb} GB extra)` : "" })]} />
                            <MetaLine
                              class="table-secondary"
                              items={[
                                selected()!.renews_at ? tr("Renews {v0}", { v0: formatDate(selected()!.renews_at) }) : tr("Starts after activation"),
                                renewalQuoteFor(selected()!) != null ? tr("Renewal {v0}/month", { v0: moneyMicros(data()!.renewalQuotesByService?.[selected()!.id]?.[1] ?? renewalQuoteFor(selected()!)) }) : null,
                              ]}
                            />
                            {panelBlockedReason(selected()!.status, false) ? (
                              <p class="hosting-panel-blocked">{panelBlockedReason(selected()!.status, false)}</p>
                            ) : (
                              <div class="button-row">
                                <Button data-kh-track="reseller_hosting.panel" size="sm" renderIcon={Launch} disabled={busy() === `panel:${selected()!.id}` || !selected()!.panel_username} onClick={() => void openPanel(selected()!, "panel")}>{busy() === `panel:${selected()!.id}` ? tr("Opening…") : tr("Open DirectAdmin")}</Button>
                                <Button data-kh-track="reseller_hosting.filemanager" kind="secondary" size="sm" renderIcon={Launch} disabled={busy() === `filemanager:${selected()!.id}` || !selected()!.panel_username} onClick={() => void openPanel(selected()!, "filemanager")}>{busy() === `filemanager:${selected()!.id}` ? tr("Opening…") : tr("File manager")}</Button>
                              </div>
                            )}
                            {selected()!.panel_username && ["active", "suspended"].includes(selected()!.status) ? (
                              <Keyed by={selected()?.id}><HostingPanelLogin serviceId={selected()!.id} panelName="DirectAdmin" active={selected()!.status === "active"} /></Keyed>
                            ) : null}
                            {selected()!.nameservers?.length ? (
                              <div class="hosting-dns-guide">
                                <p class="hosting-order-card__section-title">{tr("Nameservers for your customers' domains")}</p>
                                <p class="table-secondary">{tr("Set these nameservers at the registrar of each domain you host on this reseller account.")}</p>
                                {selected()!.nameservers!.map((ns) => <CodeSnippet data-kh-notrack type="single" feedback={tr("Copied")}>{ns}</CodeSnippet>)}
                              </div>
                            ) : null}
                          </Tile>
                        </Column>
                      </Grid>
                    </TabPanel>
                    <TabPanel class="hosting-manage__panel">
                      <Grid class="hosting-selected-service">
                        <Column sm={4} md={8} lg={16}>
                          <Tile>
                            <h3>{tr("Renewal and cancellation")}</h3>
                            <Toggle data-kh-track="reseller_hosting.automatic_renewal"
                              id={`reseller-auto-renew-${selected()!.id}`}
                              labelText={tr("Automatic renewal")}
                              labelA={tr("Off")}
                              labelB={tr("On")}
                              toggled={Boolean(selected()!.auto_renew)}
                              disabled={busy() === "auto-renew" || Boolean(selected()!.cancellation_requested_at) || !["active", "suspended"].includes(selected()!.status)}
                              onToggle={(enabled) => void mutate(
                                "auto-renew",
                                () => dashProduct("hosting", "management", "/auto-renew", { serviceId: selected()!.id, enabled }),
                                enabled ? tr("Automatic renewal enabled") : tr("Automatic renewal disabled"),
                              )}
                            />
                            <Select data-kh-track="reseller_hosting.renewal_period" id={`reseller-renew-period-${selected()!.id}`} labelText={tr("Renewal period")} value={renewalMonths()} onChange={(event) => setRenewalMonths(event.target.value)}>
                              {[1, 3, 6, 12].map((months) => {
                                const amount = data()!.renewalQuotesByService?.[selected()!.id]?.[months];
                                return <SelectItem value={String(months)} text={amount != null ? tr(months === 1 ? "{v0} month for {v1}" : "{v0} months for {v1}", { v0: months, v1: moneyMicros(amount) }) : tr(months === 1 ? "{v0} month" : "{v0} months", { v0: months })} />;
                              })}
                            </Select>
                            <div class="button-row">
                              {["active", "suspended"].includes(selected()!.status) ? (
                                <Button data-kh-track="reseller_hosting.renew" size="sm" disabled={busy() === `renew:${selected()!.id}` || renewalQuoteFor(selected()!) == null} onClick={() => void confirmRenew(selected()!)}>
                                  {busy() === `renew:${selected()!.id}` ? tr("Renewing…") : tr("Renew now")}
                                </Button>
                              ) : null}
                              {selected()!.status === "active" ? (selected()!.cancellation_requested_at ? (
                                <Button data-kh-track="reseller_hosting.keep_service"
                                  kind="secondary"
                                  size="sm"
                                  disabled={busy() === "cancel"}
                                  onClick={() => void mutate("cancel", () => dashProduct("hosting", "cancellation", "/revoke", { serviceId: selected()!.id }), "Cancellation revoked")}
                                >
                                  {tr("Keep service")}
                                </Button>
                              ) : (
                                <Button data-kh-track="reseller_hosting.cancel_at_period_end"
                                  kind="danger--tertiary"
                                  size="sm"
                                  disabled={busy() === "cancel"}
                                  onClick={async () => {
                                    const confirmed = await confirm({
                                      title: tr("Cancel {v0} at the end of the period?", { v0: selected()!.primary_domain || selected()!.plan_name }),
                                      body: <p>{tr("The service, its DirectAdmin reseller account and the accounts of your customers on it stay active until")} {formatDate(selected()!.renews_at)}, then they are removed. Automatic renewal is turned off. You can keep the service until that date.</p>,
                                      acknowledge: tr("I understand that my customers' websites and email on this reseller account will stop at the end of the period."),
                                      confirmLabel: tr("Cancel at period end"),
                                      danger: true,
                                    });
                                    if (confirmed) void mutate("cancel", () => dashProduct("hosting", "cancellation", "/request", { serviceId: selected()!.id }), "Cancellation scheduled");
                                  }}
                                >
                                  {tr("Cancel at period end")}
                                </Button>
                              )) : null}
                            </div>
                            {selected()!.cancellation_requested_at ? <p class="table-secondary">{tr("Cancellation scheduled for")} {formatDate(selected()!.cancel_at || selected()!.renews_at)}.</p> : null}
                            <p class="table-secondary">{tr("Need more storage for your customers?")} <Button data-kh-track="reseller_hosting.ask_support" kind="ghost" size="sm" onClick={props.onSupport}>{tr("Ask Support")}</Button></p>
                          </Tile>
                        </Column>
                        <Column sm={4} md={8} lg={16}>
                          <HostingInvoicesCard serviceId={selected()!.id} refreshKey={selected()!.current_plan_code} />
                        </Column>
                      </Grid>
                    </TabPanel>
                    <TabPanel class="hosting-manage__panel">
                      {selected()!.status === "active" ? (
                        <Grid class="hosting-selected-service">
                          {(["upgrade", "downgrade"] as const).map((mode) => (
                            <Keyed by={`${mode}-${selected()?.id}`}><Column sm={4} md={4} lg={8}>
                              <HostingPlanChangeCard
                                mode={mode}
                                serviceId={selected()!.id}
                                currentPlanCode={selected()!.current_plan_code}
                                options={data()!.plans.filter((plan) => plan.published && plan.active !== false && plan.panel === selected()!.control_panel)}
                                blocked={Boolean(selected()!.cancellation_requested_at)}
                                onNotice={setNotice}
                                onChanged={load}
                              />
                            </Column></Keyed>
                          ))}
                        </Grid>
                      ) : <EmptyState title={tr("Not available yet")} description={tr("Plan changes are available once the service is active.")} />}
                    </TabPanel>
                    <TabPanel class="hosting-manage__panel">
                      <Tile class="hosting-order-card reseller-domains-card">
                        <div class="hosting-order-card__heading">
                          <div>
                            <p class="hosting-order-card__eyebrow">{tr("Domains and storage")}</p>
                            <h3>{tr("Use your domain with DirectAdmin")}</h3>
                            <p>{tr("Claim an eligible annual domain from the Dashboard > Domains. Claiming or registering it does not automatically replace the temporary or primary domain on your Reseller Hosting service.")}</p>
                            <p>{tr("To use the domain for hosting, set its nameservers to the nameservers shown for the Reseller service, then open DirectAdmin and add the domain there.")}</p>
                          </div>
                        </div>
                        {(data()!.domainEntitlements || []).map((entitlement) => {
                          const service = data()!.services.find((item) => item.id === entitlement.service_id);
                          return (
                            <div class="body-copy">
                              <p><strong>{entitlement.domain_name || tr("Included annual domain")}</strong>: {entitlement.status === "claimed" ? tr("Claimed") : entitlement.status === "available" ? tr("Available to claim") : tr("Expired")}</p>
                              <p class="table-secondary">{tr("Nameservers")}: {service?.nameservers?.length ? service.nameservers.join(", ") : tr("shown with the service after activation")}</p>
                            </div>
                          );
                        })}
                        <div class="hosting-order-card__actions">
                          <Button data-kh-track="reseller_hosting.open_domains" kind="secondary" size="sm" href="/domains/" onClick={(event: MouseEvent) => clientNav(event, "/domains/")}>{tr("Open Domains")}</Button>
                          <Button data-kh-track="reseller_hosting.contact_support" kind="ghost" size="sm" onClick={props.onSupport}>{tr("Contact support")}</Button>
                        </div>
                        <p class="table-secondary">{tr("Additional storage is priced at $0.033/GB/month and is currently handled by KmerHosting Support.")}</p>
                      </Tile>
                    </TabPanel>
                    <TabPanel class="hosting-manage__panel">
                      {resellerOrderCard()}
                    </TabPanel>
                  </TabPanels>
                </Tabs></Keyed>
              ) : null}
            </>
          ) : resellerOrderCard()}
        </div>
      ) : null}
    </Layer>
  );
}


// The claimed free service: what it is, its state at the end of the row, one message and one action.
function FreeHostingCard(props: {
  service: HostingService;
  onManage: (serviceId: string) => void;
  onPlans?: () => void;
  onSupport?: () => void;
  onNotice: (notice: Notice) => void;
  onChanged: () => Promise<void>;
}) {
  const dashProduct = useProductApi();
  const openLink = useSessionLink();
  const [busy, setBusy] = createSignal(false);
  const status = () => String(props.service.status || "").toLowerCase();
  // Only a service stopped for inactivity can be reactivated by its owner.
  const state = () => status() === "active" ? "active"
    : status() === "terminated" || status() === "deleted" ? "ended"
      : status() === "suspended" ? (props.service.suspension_source === "inactivity" ? "inactive" : "suspended")
        : status() === "pending" || status() === "provisioning" ? "setup"
          : "other";
  const tag = (): { type: "green" | "red" | "warm-gray" | "purple" | "gray"; label: string } => {
    switch (state()) {
      case "active": return { type: "green", label: tr("Active") };
      case "ended": return { type: "red", label: tr("Terminated") };
      case "inactive": return { type: "warm-gray", label: tr("Inactive") };
      case "suspended": return { type: "red", label: tr("Suspended") };
      case "setup": return { type: "purple", label: tr("pending") };
      default: return { type: "gray", label: readable(props.service.status) };
    }
  };
  const limits = () => [
    props.service.storage_mb ? tr("{v0} MB storage", { v0: props.service.storage_mb }) : null,
    props.service.email_accounts ? tr("{v0} email accounts", { v0: props.service.email_accounts }) : null,
    props.service.databases === 1 ? tr("1 database") : null,
  ];
  // Opening the panel is what reactivates an inactive free site.
  const reactivate = async () => {
    setBusy(true);
    try {
      const result = await dashProduct<{ url: string; reactivated?: boolean }>("hosting", "api", "/service/login", { serviceId: props.service.id, target: "panel" });
      if (!/^https?:\/\//i.test(result.url)) throw new Error(tr("The hosting panel did not return a valid login URL."));
      const panel = panelName(props.service.control_panel);
      openLink({ url: result.url, title: tr("{v0} is ready", { v0: panel }), buttonLabel: `Open ${panel}` });
      if (result.reactivated) {
        await props.onChanged();
        props.onNotice({ kind: "success", title: tr("Free Hosting reactivated"), subtitle: tr("A successful control-panel session restored this service.") });
      }
    } catch (error) {
      props.onNotice({ kind: "error", title: tr("Unable to open the hosting panel"), subtitle: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  };
  const message = (first: JSX.Element, second?: JSX.Element) => <div class="fh-claimed__message"><div>{first}</div>{second ? <p>{second}</p> : null}</div>;
  const manage = () => <Button data-kh-track="free_hosting_quick_start.manage_shared_hosting" onClick={() => props.onManage(props.service.id)}>{tr("Manage hosting")}</Button>;
  const body = () => {
    switch (state()) {
      case "active": return <>{message(<MetaLine items={limits()} />, tr("Open the control panel at least once every 30 days to keep it."))}{manage()}</>;
      case "ended": return <>
        {message(tr("This hosting was removed and can't be restored."), tr("The free plan can be claimed once per account. You can still order a paid plan."))}
        <Button data-kh-track="free_hosting_quick_start.view_plans" onClick={() => props.onPlans?.()}>{tr("View hosting plans")}</Button>
      </>;
      case "inactive": return <>
        {message(tr("It was not used for 30 days, so it is inactive. Its data is kept."), tr("If it stays inactive for 30 more days, it is deleted with its data."))}
        <Button data-kh-track="free_hosting_quick_start.reactivate" renderIcon={Launch} disabled={busy()} onClick={() => void reactivate()}>{busy() ? tr("Reactivating…") : tr("Reactivate")}</Button>
      </>;
      case "suspended": return <>
        {message(tr("This hosting is suspended."), tr("It can't be reactivated from here. Contact support to find out what to do."))}
        <Button data-kh-track="free_hosting_quick_start.contact_support" onClick={() => props.onSupport?.()}>{tr("Contact support")}</Button>
      </>;
      case "setup": return <>{message(tr("Your hosting is being set up."), tr("The control panel will be available as soon as setup finishes."))}{manage()}</>;
      default: return <>{message(tr("The control panel is not available for this service right now."))}{manage()}</>;
    }
  };
  return (
    <Tile class="fh-claimed">
      <div class="fh-claimed__head">
        <Image class={state() === "ended" ? "fh-claimed__logo fh-claimed__logo--ended" : "fh-claimed__logo"} src={props.service.control_panel.toLowerCase().includes("cpanel") ? "/service-logos/cpanel.svg" : "/service-logos/directadmin.svg"} alt="" width={36} height={36} />
        <div class="fh-claimed__copy">
          <h3 class="fh-claimed__domain">{props.service.primary_domain || tr("Temporary KmerHosting subdomain")}</h3>
          <MetaLine items={[tr("Free Hosting"), panelName(props.service.control_panel)]} />
        </div>
        <Tag class="kh-dot" type={tag().type}>{tag().label}</Tag>
      </div>
      <div class="fh-claimed__body">{body()}</div>
    </Tile>
  );
}

export function FreeHostingQuickStart(props: {
  onSetup: (planCode: string) => void;
  onManage: (serviceId: string) => void;
  onPlans?: () => void;
  onSupport?: () => void;
}) {
  const guest = useGuest();
  const dashProduct = useProductApi();
  const [data, setData] = createSignal<HostingBootstrap | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [notice, setNotice] = createSignal<Notice>(null);

  const load = async () => {
    setLoading(true);
    setNotice(null);
    try {
      setData(await dashProduct<HostingBootstrap>("hosting", "management", "/bootstrap", {}));
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to load Free Hosting status"), subtitle: errorMessage(error) });
    } finally {
      setLoading(false);
    }
  };

  createEffect(on([() => load], () => { void load(); }));

  const allFreePlans = createMemo(() => (data()?.plans || [])
      .filter((plan) => Number(plan.monthly_price_micros || 0) === 0)
      .sort((left, right) => left.panel.localeCompare(right.panel)));
  const freePlans = createMemo(() => allFreePlans().filter((plan) => plan.published !== false && plan.active !== false));
  const freeCodes = createMemo(() => new Set(allFreePlans().map((plan) => plan.code)));
  const claimedService = createMemo(() => (data()?.services || []).find((service) => service.current_plan_code.startsWith("free-") || freeCodes().has(service.current_plan_code)) || null);
  const referencePlan = () => freePlans()[0] || allFreePlans()[0] || null;
  const panelLabel = (panel: string) => panel.toLowerCase() === "cpanel"
    ? "cPanel"
    : panel.toLowerCase() === "directadmin"
      ? "DirectAdmin"
      : panel;

  return (
    <Layer withBackground class="dash-section product-workspace free-hosting-quickstart">
      <header class="fh-hero">
        <span class="fh-hero__icons" aria-hidden="true">
          <Image src="/service-logos/directadmin.svg" alt="" width={28} height={28} />
          <Image src="/service-logos/cpanel.svg" alt="" width={28} height={28} />
        </span>
        <div class="fh-hero__copy">
          <p class="product-workspace-header__eyebrow">{tr("Free Shared Hosting")}</p>
          <h2>{tr("Free Shared Hosting")}</h2>
          <p>{tr("One free hosting service per KmerHosting account. Choose a currently available free plan, then finish setup in Shared Hosting.")}</p>
        </div>
        <WorkspaceActions>
          <Button data-kh-track="free_hosting_quick_start.refresh" kind="ghost" size="sm" renderIcon={Renew} onClick={() => void load()} disabled={loading()}>{tr("Refresh")}</Button>
        </WorkspaceActions>
      </header>

      <ul class="fh-facts" aria-label={tr("Free Hosting at a glance")}>
        <li><strong>$0</strong><span>{tr("per month")}</span></li>
        <li><strong>1</strong><span>{tr("per account")}</span></li>
        {guest ? null : <li><strong>{claimedService() ? tr("Claimed") : tr("Not claimed")}</strong><span>{tr("your status")}</span></li>}
      </ul>

      <WorkspaceNotice notice={notice()} onClose={() => setNotice(null)} />

      {loading() ? <WorkspaceSkeleton tabs={0} /> : data() ? (
        claimedService() ? (
          <FreeHostingCard service={claimedService()!} onManage={props.onManage} onPlans={props.onPlans} onSupport={props.onSupport} onNotice={setNotice} onChanged={load} />
        ) : (
          <>
            <Tile class="free-hosting-intro">
              <div>
                <p class="hosting-order-card__eyebrow">{tr("Quick setup")}</p>
                <h3>{tr("Choose your control panel")}</h3>
                <p>{tr("There is no payment step. The next screen only asks for the hosting address before the service is created.")}</p>
              </div>
              <div class="free-hosting-included">
                <span><small>{tr("Storage")}</small><strong>{referencePlan()?.storage_mb ? `${referencePlan().storage_mb} MB` : referencePlan()?.storage_gb ? `${referencePlan().storage_gb} GB` : tr("Included")}</strong></span>
                <span><small>{tr("Website")}</small><strong>1</strong></span>
                <span><small>{tr("Email")}</small><strong>{referencePlan()?.email_accounts ?? tr("Included")}</strong></span>
                <span><small>{tr("Database")}</small><strong>{referencePlan()?.databases ?? tr("Included")}</strong></span>
              </div>
            </Tile>

            <Grid fullWidth class="free-hosting-plan-grid">
              {allFreePlans().map((plan) => {
                const available = plan.published !== false && plan.active !== false;
                return (
                  <Column sm={4} md={4} lg={8}>
                    <Tile class="free-hosting-plan">
                      <div class="free-hosting-plan__brand">
                        <Image
                          src={plan.panel.toLowerCase().includes("cpanel") ? "/service-logos/cpanel.svg" : "/service-logos/directadmin.svg"}
                          alt=""
                          width={36}
                          height={36}
                        />
                        <div>
                          <p class="hosting-order-card__eyebrow">{tr("Free Shared Hosting")}</p>
                          <h3>{panelLabel(plan.panel)}</h3>
                        </div>
                        {!available ? <Tag class="kh-dot" type="red">{tr("Out of stock")}</Tag> : null}
                      </div>
                      <p>{tr("Free KmerHosting subdomains are no longer available. Use your own domain.")}</p>
                      <div class="free-hosting-plan__limits">
                        <span>{plan.storage_mb ? tr("{v0} MB storage", { v0: plan.storage_mb }) : "50 MB storage"}</span>
                        <span>{hostingLimit(plan.email_accounts)} email account{Number(plan.email_accounts || 1) === 1 ? "" : "s"}</span>
                        <span>{hostingLimit(plan.databases)} database{Number(plan.databases || 1) === 1 ? "" : "s"}</span>
                      </div>
                      <Button data-kh-track="free_hosting_quick_start.set_up" size="sm" disabled={!available} onClick={() => props.onSetup(plan.code)}>{available ? tr("Set up {v0}", { v0: panelLabel(plan.panel) }) : tr("Out of stock")}</Button>
                    </Tile>
                  </Column>
                );
              })}
            </Grid>

            {!freePlans().length ? (
              <InlineNotification kind="warning" lowContrast hideCloseButton title={tr("Free Hosting is temporarily unavailable")} subtitle={allFreePlans().length ? tr("All free plans are currently out of stock.") : tr("No free hosting package is currently published.")} />
            ) : null}

            {/* Carbon notifications must not contain links, so the docs link sits below. */}
            <InlineNotification kind="info" lowContrast hideCloseButton title={tr("Free indefinitely.")} />
            <p class="plan-included__free-note">
              <Link data-kh-track="free_hosting_quick_start.learn_about_inactivity_rules" href={FREE_HOSTING_DOCS_URL} target="_blank" rel="noreferrer">{tr("Learn about the inactivity rules")}</Link>
            </p>
          </>
        )
      ) : null}
    </Layer>
  );
}
