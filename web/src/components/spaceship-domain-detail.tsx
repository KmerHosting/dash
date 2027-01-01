// Domains registered at Spaceship, the previous registrar. They are listed in "My domains" next to
// the domains of the current registrar and managed through dashboard-spaceship-provider.
// Spaceship is used for management only: no registration, transfer-in or renewal purchase here.
// Renewal stays on the existing path (automatic renewal from account credit).

import { createSignal, createEffect, on } from "solid-js";
import {
  Button,
  Column,
  CodeSnippet,
  Grid,
  InlineNotification,
  Select,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Tag,
  TextArea,
  TextInput,
  Tile,
} from "@/carbon";
import { TrashCan } from "@/carbon/icons";
import { dashDomainProvider, DashAuthError } from "@/lib/dash-auth-api";
import { createNoticeToast } from "@/lib/notifications";
import { useConfirm } from "@/lib/confirm";
import { MetaLine } from "@/components/meta-line";
import { SectionSkeleton } from "@/components/loading-skeletons";
import { tr } from "@/lib/ui-i18n";

export type SpaceshipDomain = {
  id: string;
  name: string;
  registrar: "spaceship";
  status: string;
  lifecycleStatus: string | null;
  registeredAt: string | null;
  expiresAt: string | null;
  autoRenew: boolean;
  locked: boolean;
  privacyLevel: string | null;
  nameserverProvider: string | null;
  nameservers: string[];
  billingHold: boolean;
  cancellationScheduled: boolean;
  lastSyncedAt: string | null;
};

/** Row id used in the "Managed domains" table, distinct from the current registrar's ids. */
export const spaceshipRowId = (domain: SpaceshipDomain) => `spaceship:${domain.id}`;

export async function loadSpaceshipDomains() {
  const result = await dashDomainProvider<{ domains: SpaceshipDomain[] }>("/list");
  return result.domains || [];
}

type Details = {
  domain: { autoRenew: boolean; renewsAt: string | null; expiresAt: string | null; registeredAt: string | null; billingHold: boolean; cancellationScheduled: boolean };
  registration: {
    lifecycleStatus: string | null;
    expirationDate: string | null;
    registrationDate: string | null;
    eppStatuses: string[];
    privacyProtection: { level?: string; contactForm?: boolean };
    nameservers: { provider?: string; hosts?: string[] };
    contacts: Record<string, unknown>;
  } | null;
};

type ShipRecord = Record<string, unknown> & { type: string; name: string; ttl?: number };
type Notice = { kind: "error" | "info" | "success" | "warning"; title: string; subtitle?: string } | null;

// Record types the form can create or edit, with the Spaceship field that holds the value.
const EDITABLE_TYPES: Record<string, string> = { A: "address", AAAA: "address", CNAME: "cname", MX: "exchange", TXT: "value", NS: "nameserver" };
const CONTACT_ROLES: Array<[string, string]> = [["registrant", "Registrant"], ["admin", "Administrative"], ["tech", "Technical"], ["billing", "Billing"]];

function errorText(error: unknown) {
  return error instanceof DashAuthError || error instanceof Error ? error.message : tr("Unable to complete this request.");
}

function formatDate(value: unknown) {
  if (!value) return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function recordValue(record: ShipRecord) {
  const type = String(record.type || "").toUpperCase();
  if (type === "MX") return `${record.preference ?? ""} ${record.exchange ?? ""}`.trim();
  if (type === "SRV") return [record.priority, record.weight, record.port, record.target].filter((part) => part !== undefined).join(" ");
  if (type === "CAA") return [record.flag, record.tag, record.value].filter((part) => part !== undefined).join(" ");
  const field = EDITABLE_TYPES[type];
  if (field && record[field] !== undefined) return String(record[field]);
  for (const key of ["address", "cname", "value", "nameserver", "aliasName", "pointer", "target", "targetName"]) {
    if (record[key] !== undefined) return String(record[key]);
  }
  return "—";
}

/** The record as Spaceship identifies it, for deletion (no TTL, no group). */
function recordIdentity(record: ShipRecord) {
  return Object.fromEntries(Object.entries(record).filter(([key]) => key !== "ttl" && key !== "group"));
}

function isCustomRecord(record: ShipRecord) {
  const group = record.group as { type?: string } | undefined;
  return !group?.type || group.type === "custom";
}

export function SpaceshipDomainDetail(props: { domain: SpaceshipDomain; onChanged: () => void | Promise<void>; onSupport: () => void }) {
  
  const confirm = useConfirm();
  const domainId = () => props.domain.id;
  const [details, setDetails] = createSignal<Details | null>(null);
  const [detailsLoading, setDetailsLoading] = createSignal(true);
  const [records, setRecords] = createSignal<ShipRecord[] | null>(null);
  const [contacts, setContacts] = createSignal<Record<string, Record<string, unknown> | null> | null>(null);
  const [glue, setGlue] = createSignal<Array<{ host: string; ips: string[] }> | null>(null);
  const [authCode, setAuthCode] = createSignal("");
  const [busy, setBusy] = createSignal("");
  const [notice, setNotice] = createSignal<Notice>(null);
  createNoticeToast(notice, () => setNotice(null));

  const [recordType, setRecordType] = createSignal("A");
  const [recordName, setRecordName] = createSignal("@");
  const [recordContent, setRecordContent] = createSignal("");
  const [recordPriority, setRecordPriority] = createSignal("10");
  const [recordTtl, setRecordTtl] = createSignal("3600");
  const [editing, setEditing] = createSignal<ShipRecord | null>(null);
  const [nsMode, setNsMode] = createSignal<"basic" | "custom">(props.domain.nameserverProvider === "custom" ? "custom" : "basic");
  const [nsHosts, setNsHosts] = createSignal(props.domain.nameservers.join("\n"));
  const [glueHost, setGlueHost] = createSignal("");
  const [glueIps, setGlueIps] = createSignal("");

  const loadDetails = async () => {
    try {
      const next = await dashDomainProvider<Details>("/details", { domainId: domainId() });
      setDetails(next);
      const ns = next.registration?.nameservers;
      if (ns?.provider) setNsMode(String(ns.provider).toLowerCase() === "custom" ? "custom" : "basic");
      if (ns?.hosts?.length) setNsHosts(ns.hosts.join("\n"));
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to load this domain"), subtitle: errorText(error) });
    } finally {
      setDetailsLoading(false);
    }
  };

  const loadRecords = async () => {
    try {
      const next = await dashDomainProvider<{ records: ShipRecord[] }>("/dns/list", { domainId: domainId(), take: 100 });
      setRecords(next.records || []);
    } catch (error) {
      setRecords([]);
      setNotice({ kind: "error", title: tr("Unable to load DNS"), subtitle: errorText(error) });
    }
  };

  const loadGlue = async () => {
    try {
      const next = await dashDomainProvider<{ personalNameservers: unknown }>("/personal-nameservers/list", { domainId: domainId() });
      const items = Array.isArray(next.personalNameservers) ? next.personalNameservers : [];
      setGlue(items.map((item: { host?: string; ips?: string[] }) => ({ host: String(item.host || ""), ips: Array.isArray(item.ips) ? item.ips.map(String) : [] })).filter((item) => item.host));
    } catch {
      setGlue([]);
    }
  };

  // The parent keys this component by domain, so a newly selected domain starts from empty state.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of the domain data
  createEffect(on([() => loadDetails], () => { void loadDetails(); }));
  // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of the DNS records
  createEffect(on([() => loadRecords], () => { void loadRecords(); }));

  const loadContacts = async () => {
    const contactIds = details()?.registration?.contacts
      ?? (await dashDomainProvider<Details>("/details", { domainId: domainId() }).catch(() => null))?.registration?.contacts
      ?? {};
    const ids = new Map<string, string>();
    for (const [role] of CONTACT_ROLES) {
      const id = contactIds[role];
      if (typeof id === "string" && id) ids.set(role, id);
    }
    const unique = Array.from(new Set(ids.values()));
    const read = await Promise.all(unique.map((contactId) =>
      dashDomainProvider<{ contact: Record<string, unknown> }>("/contact/read", { domainId: domainId(), contactId }).then((result) => [contactId, result.contact] as const).catch(() => [contactId, null] as const),
    ));
    const byId = new Map(read);
    setContacts(Object.fromEntries(Array.from(ids.entries()).map(([role, id]) => [role, byId.get(id) || null])));
  };

  const run = async (key: string, action: () => Promise<unknown>, success: string, after?: () => Promise<unknown> | void) => {
    setBusy(key);
    setNotice(null);
    try {
      await action();
      setNotice({ kind: "success", title: success });
      await Promise.all([loadDetails(), after?.(), props.onChanged()]);
    } catch (error) {
      setNotice({ kind: "error", title: tr("Domain operation failed"), subtitle: errorText(error) });
    } finally {
      setBusy("");
    }
  };

  const registration = () => details()?.registration;
  const autoRenew = () => details() ? details()!.domain.autoRenew : props.domain.autoRenew;
  const eppStatuses = () => registration()?.eppStatuses || [];
  const locked = () => registration() ? eppStatuses().some((status) => String(status).toLowerCase() === "clienttransferprohibited") : props.domain.locked;
  const privacyHigh = () => String(registration()?.privacyProtection?.level || props.domain.privacyLevel || "").toLowerCase() === "high";
  const renewalBlocked = () => Boolean(details()?.domain.billingHold || details()?.domain.cancellationScheduled || props.domain.billingHold || props.domain.cancellationScheduled);
  const expiresAt = () => registration()?.expirationDate || details()?.domain.expiresAt || props.domain.expiresAt;
  const currentHosts = () => registration()?.nameservers?.hosts || props.domain.nameservers;
  const usesSpaceshipDns = () => String(registration()?.nameservers?.provider || props.domain.nameserverProvider || "").toLowerCase() === "basic";
  const expired = () => ["expired", "grace1", "grace2", "redemption", "pendingdelete"].includes(String(registration()?.lifecycleStatus || props.domain.lifecycleStatus || props.domain.status).toLowerCase());

  const resetRecordForm = () => {
    setEditing(null);
    setRecordType("A");
    setRecordName("@");
    setRecordContent("");
    setRecordPriority("10");
    setRecordTtl("3600");
  };

  const buildRecord = (): ShipRecord | null => {
    const type = recordType().toUpperCase();
    const field = EDITABLE_TYPES[type];
    const raw = recordContent().trim();
    const content = type === "TXT" ? raw : raw.replace(/\.$/, "");
    if (!field || !content) return null;
    const record: ShipRecord = { type, name: recordName().trim() || "@", ttl: Math.max(60, Number(recordTtl() || 3600)), [field]: content };
    if (type === "MX") record.preference = Math.max(0, Number(recordPriority() || 10));
    return record;
  };

  const saveRecord = async () => {
    const next = buildRecord();
    if (!next) return;
    const previous = editing();
    const sameIdentity = previous
      && JSON.stringify(recordIdentity({ ...previous, ttl: 0 })) === JSON.stringify(recordIdentity({ ...next, ttl: 0 }));
    await run(
      previous ? "dns-edit" : "dns-create",
      async () => {
        // Spaceship identifies a record by its content: an edit saves the new record, then removes the old one.
        await dashDomainProvider("/dns/save", { domainId: domainId(), items: [next] });
        if (previous && !sameIdentity) await dashDomainProvider("/dns/delete", { domainId: domainId(), items: [recordIdentity(previous)] });
      },
      previous ? tr("DNS record updated") : tr("DNS record created"),
      loadRecords,
    );
    resetRecordForm();
  };

  const editRecord = (record: ShipRecord) => {
    const type = String(record.type).toUpperCase();
    setEditing(record);
    setRecordType(type);
    setRecordName(String(record.name || "@"));
    setRecordContent(String(record[EDITABLE_TYPES[type]] ?? ""));
    setRecordPriority(String(record.preference ?? "10"));
    setRecordTtl(String(record.ttl || 3600));
  };

  const saveNameservers = async () => {
    const hosts = nsHosts().split(/[\s,;]+/).map((host) => host.trim().replace(/\.$/, "").toLowerCase()).filter(Boolean);
    if (nsMode() === "custom" && (hosts.length < 2 || hosts.length > 12 || new Set(hosts).size !== hosts.length)) {
      setNotice({ kind: "warning", title: tr("Enter 2 to 12 different nameservers"), subtitle: tr("Use one fully qualified hostname per line, for example ns1.example.com.") });
      return;
    }
    await run("nameservers", () => dashDomainProvider("/nameservers", { domainId: domainId(), provider: nsMode(), hosts: nsMode() === "custom" ? hosts : [] }), tr("Nameservers updated"));
  };

  const saveGlue = async () => {
    const host = glueHost().trim().toLowerCase();
    const ips = glueIps().split(/[\s,;]+/).map((ip) => ip.trim()).filter(Boolean);
    if (!host || !ips.length) return;
    await run("glue-save", () => dashDomainProvider("/personal-nameservers/update", { domainId: domainId(), currentHost: host, host, ips }), tr("Glue host saved"), loadGlue);
    setGlueHost("");
    setGlueIps("");
  };

  return (
    <section class="domain-detail" aria-label={props.domain.name}>
      <header class="domain-detail__header">
        <div class="domain-detail__identity">
          <h3>{props.domain.name}</h3>
          <div class="domain-detail__tags">
            <Tag class="kh-dot" size="sm" type={expired() ? "red" : "green"}>{expired() ? tr("Domain expired") : tr("Domain active")}</Tag>
            <Tag class="kh-dot" size="sm" type="gray">{tr("Registrar: Spaceship")}</Tag>
            <Tag class="kh-dot" size="sm" type={autoRenew() ? "green" : "gray"}>{autoRenew() ? tr("Auto-renew on") : tr("Auto-renew off")}</Tag>
            <Tag class="kh-dot" size="sm" type={locked() ? "green" : "red"}>{locked() ? tr("Transfer lock on") : tr("Transfer lock off")}</Tag>
            <Tag class="kh-dot" size="sm" type={privacyHigh() ? "green" : "gray"}>{privacyHigh() ? tr("Privacy on") : tr("Privacy off")}</Tag>
          </div>
          <MetaLine items={[tr("Expires {v0}", { v0: formatDate(expiresAt()) }), props.domain.lastSyncedAt ? tr("Last synced {v0}", { v0: formatDate(props.domain.lastSyncedAt) }) : null]} />
        </div>
      </header>
      <p class="table-secondary">
        {tr("This domain is registered at Spaceship, our previous registrar. You can manage it here. URL forwarding is not available for it, and new domains are registered with our current registrar.")}
      </p>

      <Tabs>
        <TabList aria-label={tr("{v0} settings", { v0: props.domain.name })} contained={false} class="domain-detail__tabs">
          <Tab data-kh-track="spaceship_domain_detail.overview">{tr("Overview")}</Tab>
          <Tab data-kh-track="spaceship_domain_detail.dns_records">{tr("DNS records")}</Tab>
          <Tab data-kh-track="spaceship_domain_detail.nameservers">{tr("Nameservers")}</Tab>
          <Tab data-kh-track="spaceship_domain_detail.contacts" onClick={() => { if (!contacts()) void loadContacts(); }}>{tr("Contacts")}</Tab>
          <Tab data-kh-track="spaceship_domain_detail.glue_hosts" onClick={() => { if (!glue()) void loadGlue(); }}>{tr("Glue hosts")}</Tab>
          <Tab data-kh-track="spaceship_domain_detail.transfer">{tr("Transfer")}</Tab>
        </TabList>
        <TabPanels>
          <TabPanel class="domain-detail__panel">
            {detailsLoading() && !details() ? <SectionSkeleton /> : (
              <>
                <div class="domain-settings">
                  <Tile class="domain-setting">
                    <span class="domain-setting__label">{tr("Automatic renewal")}</span>
                    <strong>{autoRenew() ? tr("On") : tr("Off")}</strong>
                    <p>{autoRenew() ? tr("The domain renews from your account credit before it expires.") : tr("The domain expires unless automatic renewal is on.")}</p>
                    <Button data-kh-track="spaceship_domain_detail.disable_auto_renew"
                      size="sm"
                      kind="tertiary"
                      disabled={Boolean(busy()) || (renewalBlocked() && !autoRenew())}
                      onClick={() => void run("auto-renew", () => dashDomainProvider("/auto-renew", { domainId: domainId(), enabled: !autoRenew() }), autoRenew() ? tr("Auto-renew disabled") : tr("Auto-renew enabled"))}
                    >
                      {autoRenew() ? tr("Disable auto-renew") : tr("Enable auto-renew")}
                    </Button>
                  </Tile>
                  <Tile class="domain-setting">
                    <span class="domain-setting__label">{tr("Registrar lock")}</span>
                    <strong>{locked() ? tr("Locked") : tr("Unlocked")}</strong>
                    <p>{locked() ? tr("Transfers to another registrar are blocked.") : tr("The domain can be transferred away. Lock it unless you are moving it.")}</p>
                    <Button data-kh-track="spaceship_domain_detail.unlock_domain"
                      size="sm"
                      kind="tertiary"
                      disabled={Boolean(busy())}
                      onClick={() => void run("lock", () => dashDomainProvider("/transfer/lock", { domainId: domainId(), isLocked: !locked() }), locked() ? tr("Domain unlocked") : tr("Domain locked"))}
                    >
                      {locked() ? tr("Unlock domain") : tr("Lock domain")}
                    </Button>
                  </Tile>
                  <Tile class="domain-setting">
                    <span class="domain-setting__label">{tr("WHOIS privacy")}</span>
                    <strong>{privacyHigh() ? tr("On") : tr("Off")}</strong>
                    <p>{privacyHigh() ? tr("Your contact details are hidden from public WHOIS lookups.") : tr("Your contact details are visible in public WHOIS lookups.")}</p>
                    <Button data-kh-track="spaceship_domain_detail.disable_privacy"
                      size="sm"
                      kind="tertiary"
                      disabled={Boolean(busy())}
                      onClick={() => void run("privacy", () => dashDomainProvider("/privacy", { domainId: domainId(), privacyLevel: privacyHigh() ? "public" : "high" }), privacyHigh() ? tr("WHOIS privacy disabled") : tr("WHOIS privacy enabled"))}
                    >
                      {privacyHigh() ? tr("Disable privacy") : tr("Enable privacy")}
                    </Button>
                  </Tile>
                </div>
                {expired() ? (
                  <InlineNotification
                    kind="warning"
                    lowContrast
                    hideCloseButton
                    title={tr("This domain has expired")}
                    subtitle={tr("Contact support to renew or restore it.")}
                  />
                ) : null}
                <Tile class="domain-panel">
                  <h4>{tr("Registration")}</h4>
                  <dl class="domain-facts">
                    <div><dt>{tr("Registrar")}</dt><dd>Spaceship</dd></div>
                    <div><dt>{tr("Registered")}</dt><dd>{formatDate(registration()?.registrationDate || details()?.domain.registeredAt || props.domain.registeredAt)}</dd></div>
                    <div><dt>{tr("Expires")}</dt><dd>{formatDate(expiresAt())}</dd></div>
                    <div><dt>{tr("Nameservers")}</dt><dd>{currentHosts()?.length ? currentHosts().join(", ") : "—"}</dd></div>
                  </dl>
                  <p class="table-secondary">{tr("Renewal is automatic from your account credit when automatic renewal is on. For any other renewal question, contact support.")}</p>
                  <div class="button-row">
                    <Button data-kh-track="spaceship_domain_detail.contact_support" kind="ghost" size="sm" onClick={props.onSupport}>{tr("Contact support")}</Button>
                  </div>
                </Tile>
              </>
            )}
          </TabPanel>

          <TabPanel class="domain-detail__panel">
            {!records() ? <SectionSkeleton table={{ columns: 5, rows: 5 }} /> : (
              <>
                {!usesSpaceshipDns() ? (
                  <InlineNotification
                    kind="info"
                    lowContrast
                    hideCloseButton
                    title={tr("Other nameservers in use")}
                    subtitle={tr("These records only take effect while the domain uses the Spaceship nameservers. The current nameservers answer for it instead.")}
                  />
                ) : null}
                <Tile class="domain-panel">
                  <h4>{editing() ? tr("Edit DNS record") : tr("Add DNS record")}</h4>
                  <Grid>
                    <Column sm={2} md={2} lg={2}>
                      <Select data-kh-track="spaceship_domain_detail.type" id={`ship-dns-type-${domainId()}`} labelText={tr("Type")} value={recordType()} disabled={Boolean(editing())} onChange={(event) => setRecordType(event.target.value)}>
                        {Object.keys(EDITABLE_TYPES).map((type) => <SelectItem value={type} text={type} />)}
                      </Select>
                    </Column>
                    <Column sm={2} md={2} lg={3}>
                      <TextInput id={`ship-dns-name-${domainId()}`} labelText={tr("Name")} value={recordName()} onChange={(event) => setRecordName(event.target.value)} />
                    </Column>
                    {recordType() === "MX" ? (
                      <Column sm={2} md={2} lg={2}>
                        <TextInput id={`ship-dns-priority-${domainId()}`} labelText={tr("Priority")} value={recordPriority()} onChange={(event) => setRecordPriority(event.target.value.replace(/[^0-9]/g, ""))} />
                      </Column>
                    ) : null}
                    <Column sm={4} md={2} lg={recordType() === "MX" ? 4 : 6}>
                      <TextInput id={`ship-dns-value-${domainId()}`} labelText={tr("Value")} value={recordContent()} onChange={(event) => setRecordContent(event.target.value)} />
                    </Column>
                    <Column sm={2} md={2} lg={2}>
                      <TextInput id={`ship-dns-ttl-${domainId()}`} labelText="TTL" value={recordTtl()} onChange={(event) => setRecordTtl(event.target.value.replace(/[^0-9]/g, ""))} />
                    </Column>
                    <Column sm={2} md={2} lg={2}>
                      <Button data-kh-track="spaceship_domain_detail.save_record" size="sm" disabled={!recordContent().trim() || busy() === "dns-create" || busy() === "dns-edit"} onClick={() => void saveRecord()}>
                        {busy() === "dns-create" || busy() === "dns-edit" ? tr("Saving…") : editing() ? tr("Save record") : tr("Add record")}
                      </Button>
                    </Column>
                    {editing() ? (
                      <Column sm={2} md={2} lg={1}>
                        <Button data-kh-track="spaceship_domain_detail.cancel" kind="ghost" size="sm" onClick={resetRecordForm}>{tr("Cancel")}</Button>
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
                        <TableHeader />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {records()!.length ? records()!.map((record, index) => (
                        <TableRow>
                          <TableCell>{record.name}</TableCell>
                          <TableCell>{record.type}</TableCell>
                          <TableCell>{recordValue(record)}</TableCell>
                          <TableCell>{record.ttl ?? "—"}</TableCell>
                          <TableCell>
                            {!isCustomRecord(record) ? <Tag type="gray">{tr("Read only")}</Tag> : (
                              <>
                                {EDITABLE_TYPES[String(record.type).toUpperCase()] ? (
                                  <Button data-kh-track="spaceship_domain_detail.edit" kind="ghost" size="sm" disabled={Boolean(busy())} onClick={() => editRecord(record)}>{tr("Edit")}</Button>
                                ) : null}
                                <Button data-kh-track="spaceship_domain_detail.delete"
                                  kind="danger--ghost"
                                  size="sm"
                                  renderIcon={TrashCan}
                                  disabled={Boolean(busy())}
                                  onClick={async () => {
                                    const confirmed = await confirm({ title: tr("Delete the {v0} record {v1}?", { v0: record.type, v1: record.name }), body: <p>{recordValue(record)}</p>, warning: tr("Services that rely on this record may stop working."), confirmLabel: tr("Delete record"), danger: true });
                                    if (!confirmed) return;
                                    void run("dns-delete", () => dashDomainProvider("/dns/delete", { domainId: domainId(), items: [recordIdentity(record)] }), tr("DNS record deleted"), loadRecords);
                                  }}
                                >
                                  {tr("Delete")}
                                </Button>
                              </>
                            )}
                          </TableCell>
                        </TableRow>
                      )) : (
                        <TableRow><TableCell colSpan={5}>{tr("No DNS records yet.")}</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </>
            )}
          </TabPanel>

          <TabPanel class="domain-detail__panel">
            <Tile class="domain-panel">
              <h4>{tr("Nameservers")}</h4>
              <p class="table-secondary">{tr("Point the domain at the DNS servers that should answer for it.")}</p>
              <Select data-kh-track="spaceship_domain_detail.nameserver_type" id={`ship-ns-mode-${domainId()}`} labelText={tr("Nameserver type")} value={nsMode()} onChange={(event) => setNsMode(event.target.value === "custom" ? "custom" : "basic")}>
                <SelectItem value="basic" text={tr("Spaceship nameservers (DNS records managed here)")} />
                <SelectItem value="custom" text={tr("Custom nameservers")} />
              </Select>
              {nsMode() === "custom" ? (
                <TextArea
                  id={`ship-nameservers-${domainId()}`}
                  labelText={tr("Nameservers")}
                  helperText={tr("Enter one fully qualified nameserver per line.")}
                  rows={4}
                  value={nsHosts()}
                  onChange={(event) => setNsHosts(event.target.value)}
                />
              ) : null}
              <Button data-kh-track="spaceship_domain_detail.save_nameservers" size="sm" disabled={Boolean(busy())} onClick={() => void saveNameservers()}>{busy() === "nameservers" ? tr("Saving…") : tr("Save nameservers")}</Button>
            </Tile>
          </TabPanel>

          <TabPanel class="domain-detail__panel">
            {!contacts() ? <SectionSkeleton /> : (
              <Tile class="domain-panel">
                <h4>{tr("Domain contacts")}</h4>
                <p class="table-secondary">{tr("Contact details on record at the registrar. To change them, contact support.")}</p>
                <TableContainer>
                  <Table size="sm">
                    <TableHead>
                      <TableRow>
                        <TableHeader>{tr("Role")}</TableHeader>
                        <TableHeader>{tr("Contact")}</TableHeader>
                        <TableHeader>{tr("Email")}</TableHeader>
                        <TableHeader>{tr("Location")}</TableHeader>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {CONTACT_ROLES.filter(([role]) => role in contacts()!).map(([role, label]) => {
                        const contact = contacts()![role];
                        const name = contact ? [contact.firstName, contact.lastName].filter(Boolean).join(" ") : "";
                        return (
                          <TableRow>
                            <TableCell>{tr(label)}</TableCell>
                            <TableCell>{contact ? <><strong>{name || "—"}</strong>{contact.organization ? <span class="table-secondary">{String(contact.organization)}</span> : null}</> : "—"}</TableCell>
                            <TableCell>{contact?.email ? String(contact.email) : "—"}</TableCell>
                            <TableCell>{contact ? [contact.city, contact.country].filter(Boolean).join(", ") || "—" : "—"}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
                <div class="button-row">
                  <Button data-kh-track="spaceship_domain_detail.contact_support_2" kind="ghost" size="sm" onClick={props.onSupport}>{tr("Contact support")}</Button>
                </div>
              </Tile>
            )}
          </TabPanel>

          <TabPanel class="domain-detail__panel">
            {!glue() ? <SectionSkeleton /> : (
              <Tile class="domain-panel">
                <h4>{tr("Glue hosts")}</h4>
                <p class="table-secondary">{tr("Nameservers named under this domain, such as ns1.{v0}, with their IP addresses.", { v0: props.domain.name })}</p>
                <Grid>
                  <Column sm={4} md={3} lg={5}>
                    <TextInput id={`ship-glue-host-${domainId()}`} labelText={tr("Host")} placeholder="ns1" value={glueHost()} onChange={(event) => setGlueHost(event.target.value)} />
                  </Column>
                  <Column sm={4} md={3} lg={7}>
                    <TextInput id={`ship-glue-ips-${domainId()}`} labelText={tr("IP addresses")} helperText={tr("Separate several addresses with a comma.")} value={glueIps()} onChange={(event) => setGlueIps(event.target.value)} />
                  </Column>
                  <Column sm={4} md={2} lg={4}>
                    <Button data-kh-track="spaceship_domain_detail.save_glue_host" size="sm" disabled={!glueHost().trim() || !glueIps().trim() || Boolean(busy())} onClick={() => void saveGlue()}>{busy() === "glue-save" ? tr("Saving…") : tr("Save glue host")}</Button>
                  </Column>
                </Grid>
                {glue()!.length ? (
                  <TableContainer>
                    <Table size="sm">
                      <TableHead>
                        <TableRow>
                          <TableHeader>{tr("Host")}</TableHeader>
                          <TableHeader>{tr("IP addresses")}</TableHeader>
                          <TableHeader />
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {glue()!.map((item) => (
                          <TableRow>
                            <TableCell>{item.host}</TableCell>
                            <TableCell>{item.ips.join(", ") || "—"}</TableCell>
                            <TableCell>
                              <Button data-kh-track="spaceship_domain_detail.edit_2" kind="ghost" size="sm" disabled={Boolean(busy())} onClick={() => { setGlueHost(item.host); setGlueIps(item.ips.join(", ")); }}>{tr("Edit")}</Button>
                              <Button data-kh-track="spaceship_domain_detail.delete_2"
                                kind="danger--ghost"
                                size="sm"
                                renderIcon={TrashCan}
                                disabled={Boolean(busy())}
                                onClick={async () => {
                                  const confirmed = await confirm({ title: tr("Delete the glue host {v0}?", { v0: item.host }), warning: tr("Nameservers that use this host may stop working."), confirmLabel: tr("Delete"), danger: true });
                                  if (!confirmed) return;
                                  void run("glue-delete", () => dashDomainProvider("/personal-nameservers/delete", { domainId: domainId(), host: item.host }), tr("Glue host deleted"), loadGlue);
                                }}
                              >
                                {tr("Delete")}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                ) : <p class="table-secondary">{tr("No glue hosts yet.")}</p>}
              </Tile>
            )}
          </TabPanel>

          <TabPanel class="domain-detail__panel">
            <Tile class="domain-panel">
              <h4>{tr("Transfer code")}</h4>
              <p class="table-secondary">
                {locked()
                  ? tr("The domain is locked. Unlock it in Overview before you start a transfer to another registrar.")
                  : tr("Give this code to the registrar that will receive the domain.")}
              </p>
              {authCode() ? <CodeSnippet data-kh-notrack type="single" feedback={tr("Copied")}>{authCode()}</CodeSnippet> : (
                <Button data-kh-notrack
                  size="sm"
                  kind="tertiary"
                  disabled={Boolean(busy())}
                  onClick={async () => {
                    setBusy("auth-code");
                    try {
                      const result = await dashDomainProvider<{ authCode: string | null }>("/transfer/auth-code", { domainId: domainId() });
                      if (result.authCode) setAuthCode(result.authCode);
                      else setNotice({ kind: "warning", title: tr("No transfer code returned"), subtitle: tr("Contact support to get it.") });
                    } catch (error) {
                      setNotice({ kind: "error", title: tr("Unable to get the transfer code"), subtitle: errorText(error) });
                    } finally {
                      setBusy("");
                    }
                  }}
                >
                  {busy() === "auth-code" ? tr("Loading…") : tr("Show transfer code")}
                </Button>
              )}
            </Tile>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </section>
  );
}
