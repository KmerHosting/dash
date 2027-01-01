import { createSignal, createMemo, createEffect, on, onMount } from "solid-js";
import {
  Accordion,
  AccordionItem,
  Button,
  CopyButton,
  InlineNotification,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  Tile,
} from "@/carbon";
import { Certificate, Launch, Renew } from "@/carbon/icons";
import { dashAuth, dashProduct } from "@/lib/dash-auth-api";
import { tr } from "@/lib/ui-i18n";
import { useSessionLink } from "@/components/session-link";
import { KpiRowSkeleton, PanelSkeleton, SectionSkeleton } from "@/components/loading-skeletons";

type IpKind = "shared" | "public-shared" | "private" | "dedicated";
type NetworkIp = {
  address: string;
  version: 4 | 6;
  kind: IpKind;
  serviceId: string;
  serviceName: string;
  serviceType: string;
  serviceStatus: string;
  serverName: string | null;
  location: string | null;
  sshPort: number | null;
  panel?: string;
  nameservers?: string[];
  lxcInstanceId?: string;
  hostName?: string | null;
};
type CertSource = "hosting" | "vps-domain" | "registered";
type NetworkCertificate = {
  domain: string;
  source: CertSource;
  serviceId: string;
  serviceName: string;
  serviceType: string;
  issuer: string | null;
  status: string;
  error?: string | null;
  issuedAt?: string | null;
  managedIn?: string;
  serverName?: string | null;
  address?: string | null;
  lxcInstanceId?: string;
  targetPort?: number;
  https: "valid" | "invalid" | "unreachable" | "not_checked";
  httpStatus: number | null;
  checkedAt: string;
};
type NetworkPayload = { ips: NetworkIp[]; certificates: NetworkCertificate[] };

function errorText(error: unknown) {
  return error instanceof Error ? error.message : tr("Try again in a moment.");
}

function createNetwork() {
  const [data, setData] = createSignal<NetworkPayload | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal("");
  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await dashAuth<NetworkPayload>("/account/network", {});
      setData({ ips: result.ips || [], certificates: result.certificates || [] });
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setLoading(false);
    }
  };
  // First load of the page data.
  onMount(() => void load());
  return {
    get data() {
      return data();
    },
    get loading() {
      return loading();
    },
    get error() {
      return error();
    },
    load,
  };
}

const kindLabel: Record<IpKind, string> = {
  shared: "Shared hosting IP",
  "public-shared": "Public IPv4, shared",
  private: "Private",
  dedicated: "Dedicated",
};
const kindTag: Record<IpKind, "blue" | "teal" | "gray" | "purple"> = { shared: "blue", "public-shared": "teal", private: "gray", dedicated: "purple" };

function serviceKindLabel(type: string) {
  if (type === "shared_hosting") return tr("Shared hosting");
  if (type === "lxc_vps") return tr("VPS Server");
  if (type === "kvm_vps") return tr("KVM VPS");
  if (type === "domain") return tr("Domain");
  return tr("Service");
}

// Mono value with Carbon's official CopyButton (inline CodeSnippet overflows inside table cells).
function CopyValue(props: { value: string }) {
  return (
    <span class="network-copy">
      <code>{props.value}</code>
      <CopyButton data-kh-notrack size="sm" align="top" feedback={tr("Copied")} iconDescription={tr("Copy")} onClick={() => void navigator.clipboard?.writeText(props.value)} />
    </span>
  );
}

function Kpis(props: { items: Array<{ label: string; value: string | number }> }) {
  return (
    <div class="network-kpis">
      {props.items.map((item) => (
        <Tile class="network-kpi">
          <span class="network-kpi__label">{item.label}</span>
          <strong class="network-kpi__value">{item.value}</strong>
        </Tile>
      ))}
    </div>
  );
}

export function IpAddressesView(props: { onOpenLxc: (path: string) => void; onOrder: () => void }) {
  
  const __network = createNetwork();
  const ips = createMemo(() => __network.data?.ips || []);
  const servers = createMemo(() => new Set(ips().map((ip) => `${ip.serviceId}`)).size);
  const publicCount = () => ips().filter((ip) => ip.kind !== "private").length;

  

  return <>{(__network.loading && !__network.data) ? (<div class="network-page"><KpiRowSkeleton count={3} /><SectionSkeleton table={{ columns: 6, rows: 4 }} lines={1} /></div>) : ((
    <div class="network-page">
      {__network.error ? <InlineNotification kind="error" lowContrast title={tr("Unable to load your IP addresses")} subtitle={__network.error} hideCloseButton /> : null}
      <Kpis items={[
        { label: tr("Servers"), value: servers() },
        { label: tr("Public addresses"), value: publicCount() },
        { label: tr("Private addresses"), value: ips().length - publicCount() },
      ]} />
      <Tile class="network-panel">
        <div class="network-panel__head">
          <div>
            <h3>{tr("IP addresses")}</h3>
            <p>{tr("Every address used by your services, with the server it belongs to. Use the public address in DNS A records and to connect.")}</p>
          </div>
          <Button data-kh-track="ip_addresses.refresh" kind="ghost" size="sm" renderIcon={Renew} disabled={__network.loading} onClick={() => void __network.load()}>{tr("Refresh")}</Button>
        </div>
        {ips().length ? (
          <TableContainer>
            <Table size="md" useZebraStyles={false}>
              <TableHead>
                <TableRow>
                  <TableHeader>{tr("Address")}</TableHeader>
                  <TableHeader>{tr("Type")}</TableHeader>
                  <TableHeader>{tr("Service")}</TableHeader>
                  <TableHeader>{tr("Server")}</TableHeader>
                  <TableHeader>{tr("Actions")}</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {ips().map((ip) => (
                  <TableRow>
                    <TableCell class="network-nowrap">
                      <CopyValue value={ip.address} />
                      <span class="network-muted network-block">
                        IPv{ip.version}
                        {ip.kind === "shared" ? ` · ${tr("A record of your domain")}` : ip.kind === "private" ? ` · ${tr("Inside the server network only")}` : ""}
                      </span>
                      {ip.sshPort && ip.kind !== "private" ? <span class="network-block"><CopyValue value={`ssh -p ${ip.sshPort} root@${ip.address}`} /></span> : null}
                    </TableCell>
                    <TableCell><Tag size="sm" type={kindTag[ip.kind]}>{tr(kindLabel[ip.kind])}</Tag></TableCell>
                    <TableCell>
                      <strong class="network-strong">{ip.serviceName}</strong>
                      <span class="network-muted network-block">{serviceKindLabel(ip.serviceType)}{ip.panel ? ` · ${ip.panel}` : ""}</span>
                    </TableCell>
                    <TableCell>
                      <span>{ip.serverName || "-"}</span>
                      {ip.location || ip.hostName ? <span class="network-muted network-block">{[ip.location, ip.hostName].filter(Boolean).join(" · ")}</span> : null}
                    </TableCell>
                    <TableCell>
                      {ip.lxcInstanceId ? <Button data-kh-track="ip_addresses.open_server" kind="ghost" size="sm" renderIcon={Launch} onClick={() => props.onOpenLxc(`/dashboard/instances/${ip.lxcInstanceId}`)}>{tr("Open server")}</Button> : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : (
          <div class="network-empty">
            <p>{tr("No IP address yet. An address appears here as soon as you have a hosting plan or a server.")}</p>
            <Button data-kh-track="ip_addresses.order_server" size="sm" onClick={props.onOrder}>{tr("Order a server")}</Button>
          </div>
        )}
      </Tile>
      <Tile class="network-panel network-help">
        <h4>{tr("About these addresses")}</h4>
        <ul>
          <li>{tr("Shared hosting: your site uses the server's shared IP. Point your domain's A record to it, or use the nameservers shown in the hosting page.")}</li>
          <li>{tr("VPS Server (LXC): the public IPv4 is shared by the host; your server has its own SSH port and its own private IPv4 and IPv6. Web traffic for your domains reaches it through the domains you add on the server page.")}</li>
          <li>{tr("KVM VPS: the IPv4 and IPv6 addresses are dedicated to your server.")}</li>
        </ul>
      </Tile>
    </div>
  ))}</>;
}

function certStatus(cert: NetworkCertificate): { label: string; type: "green" | "red" | "gray" | "blue" | "warm-gray" } {
  if (cert.source === "registered") return { label: "No certificate", type: "gray" };
  if (cert.status === "error" || cert.status === "failed") return { label: "Error", type: "red" };
  if (cert.status === "pending" || cert.status === "provisioning") return { label: "Being issued", type: "blue" };
  return { label: "Automatic", type: "green" };
}

function httpsTag(cert: NetworkCertificate) {
  if (cert.https === "valid") return <Tag class="kh-dot" size="sm" type="green">{tr("Secure")}</Tag>;
  if (cert.https === "invalid") return <Tag class="kh-dot" size="sm" type="red">{tr("Not secure")}</Tag>;
  if (cert.https === "unreachable") return <Tag class="kh-dot" size="sm" type="warm-gray">{tr("Not reachable")}</Tag>;
  return <Tag class="kh-dot" size="sm" type="gray">{tr("Not checked")}</Tag>;
}

// One status per domain: a certificate problem first, then what the live HTTPS check found.
function rowStatus(cert: NetworkCertificate) {
  const status = certStatus(cert);
  const issue = status.type === "red" || status.type === "blue" || (cert.source === "registered" && cert.https !== "valid");
  return issue ? <Tag class="kh-dot" size="sm" type={status.type}>{tr(status.label)}</Tag> : httpsTag(cert);
}

export function SslCertificatesView(props: { onOpenLxc: (path: string) => void; onNavigateDomains: () => void }) {
  
  const __network = createNetwork();
  const openLink = useSessionLink();
  const [busy, setBusy] = createSignal("");
  const [actionError, setActionError] = createSignal("");
  const certs = createMemo(() => __network.data?.certificates || []);
  const secure = () => certs().filter((cert) => cert.https === "valid").length;

  const openPanel = async (cert: NetworkCertificate) => {
    setBusy(cert.domain);
    setActionError("");
    try {
      const result = await dashProduct<{ url: string }>("hosting", "api", "/service/login", { serviceId: cert.serviceId.replace(/^service:/, ""), target: "panel" });
      if (!/^https?:\/\//i.test(result.url)) throw new Error(tr("The hosting panel did not return a valid login URL."));
      const panel = cert.managedIn || tr("control panel");
      openLink({ url: result.url, title: tr("{v0} is ready", { v0: panel }), buttonLabel: `Open ${panel}` });
    } catch (caught) {
      setActionError(errorText(caught));
    } finally {
      setBusy("");
    }
  };

  

  // Domains grouped by where they are served from; empty groups are left out.
  const groups = createMemo(() => [
    { label: tr("Web Hosting"), items: certs().filter((cert) => cert.source === "hosting") },
    { label: tr("VPS Server"), items: certs().filter((cert) => cert.source === "vps-domain") },
    { label: tr("Not connected to a service"), items: certs().filter((cert) => cert.source === "registered") },
  ].filter((group) => group.items.length));

  const action = (cert: NetworkCertificate) => cert.source === "hosting" ? (
    <Button data-kh-track="ssl_certificates.manage" kind="ghost" size="sm" renderIcon={Launch} disabled={busy() === cert.domain} onClick={() => void openPanel(cert)}>{tr("Manage")}</Button>
  ) : cert.source === "vps-domain" && cert.lxcInstanceId ? (
    <Button data-kh-track="ssl_certificates.manage_2" kind="ghost" size="sm" renderIcon={Launch} onClick={() => props.onOpenLxc(`/dashboard/instances/${cert.lxcInstanceId}`)}>{tr("Manage")}</Button>
  ) : (
    <Button data-kh-track="ssl_certificates.connect_domain" kind="ghost" size="sm" onClick={props.onNavigateDomains}>{tr("Connect domain")}</Button>
  );

  return <>{(__network.loading && !__network.data) ? (<div class="ssl-page"><PanelSkeleton lines={4} /><PanelSkeleton lines={3} /></div>) : ((
    <div class="ssl-page">
      {__network.error ? <InlineNotification kind="error" lowContrast title={tr("Unable to load your certificates")} subtitle={__network.error} hideCloseButton /> : null}
      {actionError() ? <InlineNotification kind="error" lowContrast title={tr("Unable to open the hosting panel")} subtitle={actionError()} onCloseButtonClick={() => setActionError("")} /> : null}
      <div class="ssl-page__head">
        <div>
          <h2>{tr("SSL certificates")}</h2>
          {certs().length ? <p>{tr("Secure right now")}: {secure()} / {certs().length}</p> : null}
        </div>
        <Button data-kh-track="ssl_certificates.check_again" kind="ghost" size="sm" renderIcon={Renew} disabled={__network.loading} onClick={() => void __network.load()}>{__network.loading ? tr("Checking...") : tr("Check again")}</Button>
      </div>
      {groups().map((group) => (
        <section class="ssl-group">
          <h3>{group.label}</h3>
          <ul>
            {group.items.map((cert) => (
              <li class="ssl-row">
                <Certificate size={20} aria-hidden="true" />
                <div class="ssl-row__name">
                  <strong title={cert.domain}>{cert.domain}</strong>
                  {cert.source !== "registered" ? <span>{[cert.serviceName, cert.issuer ? tr(cert.issuer) : null].filter(Boolean).join(" · ")}</span> : null}
                  {cert.error ? <span>{cert.error}</span> : null}
                </div>
                {rowStatus(cert)}
                {action(cert)}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!certs().length && !__network.error ? (
        <div class="vps-empty">
          <Certificate size={48} aria-hidden="true" />
          <p>{tr("No domain yet. Add a domain to your hosting or your VPS and its free certificate appears here.")}</p>
          <Button data-kh-track="ssl_certificates.go_domains" size="sm" onClick={props.onNavigateDomains}>{tr("Go to domains")}</Button>
        </div>
      ) : null}
      <Accordion>
        <AccordionItem data-kh-track="ssl_certificates.how_ssl_works_at" title={tr("How SSL works at KmerHosting")}>
          <ul class="ssl-help">
            <li>{tr("Shared hosting: AutoSSL in cPanel or DirectAdmin issues a free certificate once the domain points to the hosting server. Install your own certificate from the panel if you need one.")}</li>
            <li>{tr("VPS Server: each domain added on the server page gets a free Let's Encrypt certificate, renewed automatically.")}</li>
            <li>{tr("A domain without a service has no certificate. Point it to your hosting or add it to your VPS to secure it.")}</li>
          </ul>
        </AccordionItem>
      </Accordion>
    </div>
  ))}</>;
}
