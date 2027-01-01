import { createSignal, createMemo, onMount, onCleanup } from "solid-js";
import { createClientNav } from "@/lib/client-nav";
import { MetaLine } from "@/components/meta-line";
import { Button, Column, Grid, InlineNotification, Layer, Tag, Tile } from "@/carbon";
import { dashAuth, DashAuthError } from "@/lib/dash-auth-api";
import { DomainServiceDetail } from "@/components/provider-service-details";
import { KvmServiceDetail } from "@/components/kvm-service-detail";
import { currentManagedHostingCopy, type ManagedHostingCopy } from "@/lib/managed-hosting-i18n";
import { WorkspaceSkeleton } from "@/components/loading-skeletons";

type ManagedItem = {
  id: string;
  managementId?: string;
  name: string;
  plan: string | null;
  status: string;
  category: string;
  features: string[];
  renewsAt: string | null;
  autoRenew?: boolean;
  renewalPriceUsd?: number | null;
  managementMode?: string;
  sourceSystem?: string;
  billingHold?: boolean;
};

type AccountSummary = { services: ManagedItem[] };
type Selection = { type: "kvm" | "domain"; id: string; name: string } | null;

function statusType(status: string) {
  const value = status.toLowerCase();
  if (["active", "running", "registered"].includes(value)) return "green" as const;
  if (["expired", "suspended", "cancelled", "terminated"].includes(value)) return "red" as const;
  if (["pending", "provisioning"].includes(value)) return "warm-gray" as const;
  return "gray" as const;
}

function date(value: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleDateString();
}

function isDomainPortalService(item: ManagedItem) {
  return item.category === "Domain" && item.sourceSystem === "domain-store";
}

function hasLiveProviderControls(item: ManagedItem) {
  if (isDomainPortalService(item)) return false;
  return item.managementMode === "provider_managed";
}

function managementLabel(item: ManagedItem, copy: ManagedHostingCopy) {
  if (isDomainPortalService(item)) return copy.domainPortal;
  return hasLiveProviderControls(item) ? copy.providerControls : copy.supportManaged;
}

/** Id the pages of a managed service work with, also used as ?service= in the address. */
const serviceKey = (item: ManagedItem) => item.category === "Domain" ? item.managementId : (item.managementId || item.id).replace(/^service:/, "");

export function ManagedHosting() {
  const clientNav = createClientNav();
  const copy = currentManagedHostingCopy;
  const [items, setItems] = createSignal<ManagedItem[]>([]);
  const [selection, setSelection] = createSignal<Selection>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  onMount(() => {
    let active = true;
    dashAuth<AccountSummary>("/account/summary", {})
      .then((result) => {
        if (!active) return;
        setItems((result.services || []).filter((item) => (item.category === "KVM VPS" && !item.id.startsWith("lxc:") && !/^LXC VPS\s·/.test(item.name)) || item.category === "Domain"));
        setError(null);
        // ?service= opens one of them at once (back from a top-up).
        const requested = new URLSearchParams(window.location.search).get("service");
        const item = requested ? items().find((entry) => hasLiveProviderControls(entry) && serviceKey(entry) === requested) : null;
        if (item) setSelection({ type: item.category === "Domain" ? "domain" : "kvm", id: requested!, name: item.name });
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError instanceof DashAuthError ? requestError.message : "Unable to load managed services.");
      })
      .finally(() => { if (active) setLoading(false); });
    onCleanup(() => { active = false; });
  });

  const kvm = createMemo(() => items().filter((item) => item.category === "KVM VPS"));
  const domains = createMemo(() => items().filter((item) => item.category === "Domain"));

  

  

  
  

  return <>{(selection()?.type === "kvm") ? ((
      <>
        <div class="section-action"><Button data-kh-track="managed_hosting.back" kind="ghost" size="sm" onClick={() => setSelection(null)}>{copy().back}</Button></div>
        <KvmServiceDetail serviceId={selection()!.id.replace(/^service:/, "")} />
      </>
    )) : (selection()?.type === "domain") ? ((
      <>
        <div class="section-action"><Button data-kh-track="managed_hosting.back_2" kind="ghost" size="sm" onClick={() => setSelection(null)}>{copy().back}</Button></div>
        <DomainServiceDetail domainId={selection()!.id} />
      </>
    )) : (loading()) ? (<WorkspaceSkeleton tabs={0} />) : (error()) ? (<InlineNotification kind="error" lowContrast title={copy().loadError} subtitle={error()} />) : ((
    <>
      <Layer withBackground class="dash-section">
        <div class="section-heading"><div><h2>{copy().kvmTitle}</h2><p>{copy().kvmIntro}</p></div></div>
        {kvm().length ? (
          <Grid fullWidth narrow class="account-service-grid">
            {kvm().map((item) => (
              <Column sm={4} md={4} lg={5}>
                <Tile class="account-service-card">
                  <div class="service-preview__status"><Tag class="kh-dot" size="sm" type={statusType(item.status)}>{item.status}</Tag></div>
                  <span class="account-service-card__category">{copy().kvmTitle}</span>
                  <h3>{item.name}</h3>
                  {item.plan ? <p class="account-service-card__plan">{item.plan}</p> : null}
                  {item.features.length ? <MetaLine class="account-service-card__renewal" items={item.features} /> : null}
                  <MetaLine class="account-service-card__renewal" items={[managementLabel(item, copy()), `${copy().nextRenewal} ${date(item.renewsAt)}`]} />
                  {hasLiveProviderControls(item) ? <Button data-kh-track="managed_hosting.manage_vps" kind="ghost" size="sm" onClick={() => setSelection({ type: "kvm", id: item.managementId || item.id, name: item.name })}>{copy().manageVps}</Button> : null}
                </Tile>
              </Column>
            ))}
          </Grid>
        ) : <InlineNotification kind="info" lowContrast hideCloseButton title={copy().noKvm} subtitle={copy().noKvmBody} />}
      </Layer>

      <Layer withBackground class="dash-section">
        <div class="section-heading"><div><h2>{copy().domainsTitle}</h2><p>{copy().domainsIntro}</p></div></div>
        {domains().length ? (
          <Grid fullWidth narrow class="account-service-grid">
            {domains().map((item) => (
              <Column sm={4} md={4} lg={5}>
                <Tile class="account-service-card">
                  <div class="service-preview__status"><Tag class="kh-dot" size="sm" type={statusType(item.status)}>{item.status}</Tag></div>
                  <span class="account-service-card__category">{copy().domainsTitle}</span>
                  <h3>{item.name}</h3>
                  <MetaLine class="account-service-card__renewal" items={[managementLabel(item, copy()), `${copy().expires} ${date(item.renewsAt)}`]} />
                  {isDomainPortalService(item) ? (
                    <Button data-kh-track="managed_hosting.manage_domain" kind="ghost" size="sm" href="/domains/" onClick={(event: MouseEvent) => clientNav(event, "/domains/")}>{copy().manageDomain}</Button>
                  ) : hasLiveProviderControls(item) ? (
                  <Button data-kh-track="managed_hosting.manage_domain_2" kind="ghost" size="sm" disabled={!item.managementId} onClick={() => item.managementId && setSelection({ type: "domain", id: item.managementId, name: item.name })}>{copy().manageDomain}</Button>
                  ) : null}
                </Tile>
              </Column>
            ))}
          </Grid>
        ) : <InlineNotification kind="info" lowContrast hideCloseButton title={copy().noDomains} subtitle={copy().noDomainsBody} />}
      </Layer>
    </>
  ))}</>;
}
