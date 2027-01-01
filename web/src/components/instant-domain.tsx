import { Show, createEffect, createSignal, onCleanup, onMount } from "solid-js";
import { Button, CopyButton, InlineNotification, Tag, TextInput, Tile } from "@/carbon";
import { Information, Renew } from "@/carbon/icons";
import { InstantApiError, type InstantDomainSetup, type InstantProject } from "@/lib/instant-api";
import { tr } from "@/lib/ui-i18n";

// The customer's own domain of an Instant deploy project: the field, its help (behind a discreet
// icon) and what is left to do on the project page. One A record is all the customer creates.

/** What the server refuses about a domain, in the customer's language; null for another error. */
export function domainFailure(error: unknown): string | null {
  if (!(error instanceof InstantApiError)) return null;
  switch (error.code) {
    case "DOMAIN_REQUIRED": return tr("Enter the domain of your project.");
    case "INVALID_DOMAIN": return tr("This domain is not valid. Enter the name only, like example.com or shop.example.com.");
    case "KMERHOSTING_DOMAIN": return tr("This name belongs to KmerHosting. Use a domain or a subdomain you own.");
    case "DOMAIN_IN_USE": return tr("This domain is already used on KmerHosting. Remove it from the other project or server first, or contact support if it is yours.");
    case "DOMAIN_OTHER_ACCOUNT": return tr("This domain belongs to another KmerHosting account. Deploy from that account, or contact support.");
    case "DOMAIN_WILDCARD": return tr("A wildcard record (*) already points this name to our server. Delete it first.");
    case "DOMAIN_LIMIT": return tr("You already have 3 domains waiting for their A record. Finish one of them, or delete its project.");
    default: return null;
  }
}

/** One value of a DNS record with its copy button. */
function Copyable(props: { value: string }) {
  return (
    <span class="instant-record__value">
      <code>{props.value}</code>
      <CopyButton data-kh-notrack size="sm" align="top" feedback={tr("Copied")} iconDescription={tr("Copy")} onClick={() => void navigator.clipboard?.writeText(props.value)} />
    </span>
  );
}

/** The icon next to the field: opens on click, tap, Enter or Space; closes with Escape or outside. */
function DomainHelp(props: { id: string; ipv4?: string }) {
  const [open, setOpen] = createSignal(false);
  let root: HTMLDivElement | undefined;
  let button: HTMLButtonElement | undefined;
  createEffect(() => {
    if (!open()) return;
    const outside = (event: Event) => { if (!root?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); button?.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    onCleanup(() => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    });
  });
  return (
    <div class="instant-domain-help" ref={root}>
      <button data-kh-track="domain_help.how_set_up_domain" ref={button} type="button" class="instant-domain-help__button" aria-label={tr("How to set up your domain")} title={tr("How to set up your domain")}
        aria-expanded={open()} aria-controls={`${props.id}-help`} onClick={() => setOpen(!open())}>
        <Information size={16} />
      </button>
      <Show when={open()}>
        <div id={`${props.id}-help`} class="instant-domain-help__panel" role="region" aria-label={tr("How to set up your domain")}>
          <strong>{tr("How to set up your domain")}</strong>
          <ol>
            <li>{tr("Enter your domain and deploy your project first.")}</li>
            <li>
              {tr("Then create this A record where you manage your domain:")}
              <table class="instant-record">
                <thead><tr><th>{tr("Domain")}</th><th>{tr("Type")}</th><th>{tr("Name")}</th></tr></thead>
                <tbody>
                  <tr><td>example.com</td><td>A</td><td><code>@</code></td></tr>
                  <tr><td>shop.example.com</td><td>A</td><td><code>shop</code></td></tr>
                </tbody>
              </table>
              <span class="instant-record__line">{tr("Value")} <Show when={props.ipv4} fallback={tr("This value appears here after you deploy.")}><Copyable value={props.ipv4!} /></Show></span>
            </li>
            <li>{tr("If your provider offers a proxy (the orange cloud at Cloudflare), turn it off for this record. Delete any AAAA record with the same name.")}</li>
          </ol>
          <p>{tr("The change is often visible within minutes, sometimes after 24 to 48 hours. The HTTPS certificate is then installed and renewed automatically.")}</p>
        </div>
      </Show>
    </div>
  );
}

export function DomainField(props: { id: string; value: string; error?: string; ipv4?: string; disabled?: boolean; onInput: (value: string) => void; ref?: (el: HTMLInputElement) => void }) {
  return (
    <div class="instant-domain">
      <div class="instant-domain__label">
        <label class="cds--label" for={props.id}>{tr("Your domain")}</label>
        <DomainHelp id={props.id} ipv4={props.ipv4} />
      </div>
      <TextInput id={props.id} ref={props.ref} placeholder="shop.example.com" autocomplete="off" autocapitalize="none" spellcheck={false} inputmode="url"
        helperText={tr("The domain or subdomain where this project goes online.")}
        invalid={Boolean(props.error)} invalidText={props.error} disabled={props.disabled}
        value={props.value} onChange={(event) => props.onInput(event.currentTarget.value)} />
    </div>
  );
}

/** Whether the page still has something to learn about the domain. */
export const domainPending = (setup?: InstantDomainSetup | null) => ["remove", "waiting", "issuing"].includes(setup?.status || "");
const domainOver = (setup?: InstantDomainSetup | null) => ["expired", "conflict", "failed", "released"].includes(setup?.status || "");

/** A project that runs but has no address yet is not "Live". */
export const waitsForDomain = (project: InstantProject) => project.status === "live" && !project.domain;
export function WaitingDomainTag() {
  return <Tag class="kh-dot" type="blue" size="sm">{tr("Waiting for your domain")}</Tag>;
}

function overText(setup: InstantDomainSetup) {
  switch (setup.status) {
    case "expired": return tr("The A record was not found in time. Start again when you are ready.");
    case "conflict": return tr("This domain is already used, or another account asked for it. Contact support if it is yours.");
    case "failed": return tr("The HTTPS certificate could not be installed. Check the A record, then start again.");
    default: return tr("This domain no longer leads here: its A record was deleted and another account asked for it.");
  }
}

function waitText(setup: InstantDomainSetup) {
  const found = setup.found.join(", ");
  if (setup.status === "remove") {
    return setup.reason === "wildcard"
      ? tr("A wildcard record (*) answers for this name. Delete it, then create the A record.")
      : tr("To confirm that it is yours, delete its A record, wait until this page asks for it, then create it again.");
  }
  if (setup.reason === "elsewhere" && found) return tr("{domain} points to {found} for now. Replace it with the value below.", { domain: setup.domain, found });
  if (setup.reason === "ipv6" && found) return tr("{domain} also has an AAAA record ({found}). Delete it.", { domain: setup.domain, found });
  if (setup.reason === "spreading") return tr("The change is spreading. Nothing to do on your side.");
  return tr("Create this A record where you manage your domain. We look for it automatically.");
}

/** The domain of a project: what is left to do, the current address, and how to change it. */
export function ProjectDomain(props: { project: InstantProject; disabled: boolean; onDomain: (domain?: string) => Promise<unknown> }) {
  const setup = () => props.project.domainSetup;
  const [editing, setEditing] = createSignal(false);
  const [domain, setDomain] = createSignal("");
  const [error, setError] = createSignal("");
  const [saving, setSaving] = createSignal(false);
  const save = async (value?: string) => {
    setError(""); setSaving(true);
    try { await props.onDomain(value); setEditing(false); } catch (failure) {
      setError(domainFailure(failure) || (failure instanceof Error ? tr(failure.message) : tr("Something went wrong. Try again in a moment.")));
    } finally { setSaving(false); }
  };
  const edit = () => { setDomain(props.project.freeAddress ? "" : setup()?.domain || props.project.domain || ""); setError(""); setEditing(true); };
  onMount(() => { if (!setup() && !props.project.domain) setEditing(true); });
  const locked = () => props.disabled || saving() || ["suspended", "deleting"].includes(props.project.status);

  return (
    <Tile class="instant-panel">
      <h3>{tr("Domain")}</h3>
      <Show when={props.project.domain}>
        <p><a data-kh-notrack href={`https://${props.project.domain}`} target="_blank" rel="noopener noreferrer">{props.project.domain}</a></p>
        <Show when={props.project.freeAddress && !setup()}><p class="instant-muted">{tr("Your project is online on a free address. You can move it to your own domain.")}</p></Show>
      </Show>
      <Show when={domainPending(setup()) && !editing()}>
        <Show when={setup()!.status !== "issuing"} fallback={
          <InlineNotification kind={setup()!.reason === "certificate" ? "warning" : "info"} lowContrast hideCloseButton title={setup()!.domain}
            subtitle={setup()!.reason === "certificate" ? tr("The certificate could not be installed yet. We try again automatically.") : tr("Domain verified. The HTTPS certificate is being installed.")} />
        }>
          <InlineNotification kind={setup()!.status === "remove" || setup()!.found.length ? "warning" : "info"} lowContrast hideCloseButton
            title={setup()!.status === "remove" ? tr("{domain} already points to our server", { domain: setup()!.domain }) : tr("Waiting for your domain")} subtitle={waitText(setup()!)} />
          <dl class="instant-record-list">
            <div><dt>{tr("Type")}</dt><dd><code>A</code></dd></div>
            <div><dt>{tr("Name")}</dt><dd><Copyable value={setup()!.domain} /></dd></div>
            <div><dt>{tr("Value")}</dt><dd><Copyable value={setup()!.ipv4} /></dd></div>
          </dl>
          <p class="instant-muted instant-small">{tr("Some providers only ask for the part before your domain: shop for shop.example.com, @ for example.com.")}</p>
        </Show>
        <Show when={props.project.domain}><p class="instant-muted instant-small">{tr("The current address stays online until the new domain is ready.")}</p></Show>
      </Show>
      <Show when={domainOver(setup()) && !editing()}>
        <InlineNotification kind="warning" lowContrast hideCloseButton title={setup()!.domain} subtitle={overText(setup()!)} />
      </Show>
      <Show when={editing()} fallback={
        <>
          <Show when={error()}><p class="instant-error-text">{error()}</p></Show>
          <div class="database-hosting__actions instant-domain-actions">
            <Show when={domainPending(setup()) && setup()!.status !== "issuing"}>
              <Button data-kh-track="project_domain.check_again" size="sm" renderIcon={Renew} disabled={locked()} onClick={() => void save()}>{tr("Check again")}</Button>
            </Show>
            <Show when={domainOver(setup())}>
              <Button data-kh-track="project_domain.start_again" size="sm" renderIcon={Renew} disabled={locked()} onClick={() => void save(setup()!.domain)}>{tr("Start again")}</Button>
            </Show>
            <Button data-kh-track="project_domain.change_domain" kind="tertiary" size="sm" disabled={locked()} onClick={edit}>{tr("Change domain")}</Button>
            <Show when={domainPending(setup()) && setup()!.checkedAt}><span class="instant-muted instant-small">{tr("Last check: {date}", { date: new Date(setup()!.checkedAt!).toLocaleTimeString() })}</span></Show>
          </div>
        </>
      }>
        <form class="instant-form" onSubmit={(event) => { event.preventDefault(); if (domain().trim()) void save(domain().trim()); else setError(tr("Enter the domain of your project.")); }}>
          <DomainField id="instant-project-domain" value={domain()} error={error()} ipv4={setup()?.ipv4} disabled={saving()} onInput={setDomain} />
          <Show when={props.project.domain}><p class="instant-muted instant-small">{tr("The current address stays online until the new domain is ready.")}</p></Show>
          <div class="database-hosting__actions">
            <Button data-kh-track="project_domain.use_domain" type="submit" size="sm" disabled={locked()}>{tr("Use this domain")}</Button>
            <Show when={props.project.domain || setup()}><Button data-kh-track="project_domain.cancel" kind="ghost" size="sm" onClick={() => { setEditing(false); setError(""); }}>{tr("Cancel")}</Button></Show>
          </div>
        </form>
      </Show>
    </Tile>
  );
}
