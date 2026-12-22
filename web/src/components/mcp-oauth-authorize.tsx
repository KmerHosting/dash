import { SectionSkeleton } from "@/components/loading-skeletons";
import { createSignal, createEffect, on, Show, For } from "solid-js";
import { Button, Checkbox, InlineNotification } from "@/carbon";
import { createToastOnChange } from "@/lib/notifications";
import { Application, Earth, Email, Information, Renew, UserAvatar, VirtualMachine, WarningAltFilled } from "@/carbon/icons";
import { useRouter } from "@/lib/router";
import { clearDashSession, dashAuth, hasDashSession } from "@/lib/dash-auth-api";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { currentDashCopy } from "@/lib/dash-i18n";
import { tr } from "@/lib/ui-i18n";
import { useDashTheme } from "@/components/carbon-theme-provider";

// The consent screen an MCP client (ChatGPT, Claude, an IDE…) opens when it connects to
// mcp.kmerhosting.com. Only the presentation lives here: the request, the scopes sent back, the
// denial redirect and the dangerous-scope acknowledgement are the ones dashboard-mcp-oauth expects.

type AuthorizationInfo = {
  clientId: string;
  clientName: string;
  redirectUri: string;
  /** Host the browser returns to with the authorization code. */
  redirectHost?: string;
  /** True once a KmerHosting administrator has approved this client. */
  verified?: boolean;
  scopes: string[];
  /** Requested but not grantable to an unverified client (terminal, credentials, reinstall). */
  withheldScopes?: string[];
};

type Group = "Account" | "Domains" | "Email" | "Hosting" | "LXC" | "KVM" | "Connection" | "Other";
type ScopeDefinition = { group: Group; label: string; description: string };

// English source text; tr() translates it (web/src/lib/i18n/ui/*.json, checked for every locale).
const scopeDefinitions: Record<string, ScopeDefinition> = {
  "account:read": { group: "Account", label: "Account details", description: "View your KmerHosting account information." },
  "account:usage:read": { group: "Account", label: "API activity", description: "View API operations, outcomes, and source IPv4 activity." },
  "services:read": { group: "Account", label: "Services", description: "View the services linked to your account." },
  "domains:read": { group: "Domains", label: "Domain details", description: "View your domains and their current status." },
  "domains:write": { group: "Domains", label: "Manage domains", description: "Create and update domain settings." },
  "domains:dns:write": { group: "Domains", label: "Manage DNS", description: "Create, update, and delete DNS records." },
  "email:read": { group: "Email", label: "Email services", description: "View your email hosting services." },
  "email:write": { group: "Email", label: "Manage email", description: "Provision and synchronize email services." },
  "hosting:read": { group: "Hosting", label: "Hosting services", description: "View your shared hosting services and statistics." },
  "hosting:panel:access": { group: "Hosting", label: "Hosting panel access", description: "Open control-panel access for your hosting services." },
  "lxc:read": { group: "LXC", label: "LXC details", description: "View your LXC instances and status." },
  "lxc:power:write": { group: "LXC", label: "Dangerous LXC power control", description: "Start, stop, restart or freeze an LXC instance." },
  "lxc:snapshots:write": { group: "LXC", label: "Dangerous LXC snapshots", description: "Create, delete or restore LXC snapshots." },
  "lxc:credentials:write": { group: "LXC", label: "Dangerous root credentials", description: "Change an LXC root password." },
  "lxc:reinstall": { group: "LXC", label: "Dangerous reinstallation", description: "Erase and reinstall an LXC instance." },
  "lxc:terminal:access": { group: "LXC", label: "Terminal access", description: "Issue a short-lived LXC terminal ticket." },
  "lxc:subscription:write": { group: "LXC", label: "LXC subscription", description: "Manage LXC automatic renewal and billing period." },
  "kvm:read": { group: "KVM", label: "KVM details", description: "View your KVM instances and status." },
  "kvm:credentials:write": { group: "KVM", label: "Dangerous root credentials", description: "Reset KVM root credentials." },
  "kvm:power:write": { group: "KVM", label: "Dangerous KVM power control", description: "Control a KVM instance." },
  "kvm:snapshots:write": { group: "KVM", label: "Dangerous KVM snapshots", description: "Change or delete KVM snapshots." },
  "kvm:subscription:write": { group: "KVM", label: "KVM subscription", description: "Manage KVM automatic renewal." },
  "account:write": { group: "Account", label: "Manage account", description: "Update your profile, notifications and referral" },
  "support:read": { group: "Account", label: "Support tickets", description: "Read support tickets" },
  "support:write": { group: "Account", label: "Manage support tickets", description: "Open, answer, close and rate support tickets" },
  "billing:read": { group: "Account", label: "Billing", description: "Read invoices, credit history, refunds and renewals" },
  "billing:write": { group: "Account", label: "Manage billing", description: "Start credit recharges, request refunds and manage renewals" },
  "orders:write": { group: "Account", label: "Dangerous purchases", description: "Dangerous: buy, renew and upgrade services with account credit" },
  "domains:transfer:write": { group: "Domains", label: "Dangerous domain transfers", description: "Dangerous: lock, unlock and transfer domains, and reveal transfer codes" },
  "email:credentials:write": { group: "Email", label: "Dangerous mailbox passwords", description: "Dangerous: change mailbox passwords" },
  "hosting:write": { group: "Hosting", label: "Manage hosting", description: "Manage hosting auto-renewal and cancellation" },
  "hosting:credentials:write": { group: "Hosting", label: "Dangerous hosting credentials", description: "Dangerous: reveal and reset hosting passwords" },
  "reseller:read": { group: "Account", label: "Reseller program", description: "Read reseller status, catalog, orders and pools" },
  "reseller:write": { group: "Account", label: "Manage reseller program", description: "Manage reseller orders and pool servers" },
  "affiliate:read": { group: "Account", label: "Affiliate program", description: "Read affiliate status and payouts" },
  "affiliate:write": { group: "Account", label: "Join the affiliate program", description: "Apply to the affiliate program" },
  "affiliate:payouts:write": { group: "Account", label: "Dangerous affiliate payouts", description: "Dangerous: request affiliate payouts" },
  offline_access: { group: "Connection", label: "Stay connected", description: "Allow {client} to refresh access without asking you to sign in again." },
};
const dangerousOAuthScopes = new Set(["lxc:power:write", "lxc:snapshots:write", "lxc:credentials:write", "lxc:reinstall", "lxc:terminal:access", "kvm:credentials:write", "kvm:power:write", "kvm:snapshots:write", "orders:write", "domains:transfer:write", "email:credentials:write", "hosting:credentials:write", "affiliate:payouts:write"]);
const groupOrder: Group[] = ["Account", "Domains", "Email", "Hosting", "LXC", "KVM", "Connection", "Other"];
const groupIcons: Record<Group, typeof Information> = {
  Account: UserAvatar,
  Domains: Earth,
  Email,
  Hosting: Application,
  LXC: VirtualMachine,
  KVM: VirtualMachine,
  Connection: Renew,
  Other: Information,
};

function queryObject() {
  return Object.fromEntries(new URLSearchParams(window.location.search).entries());
}

function loginReturnPath() {
  return `/oauth/authorize${window.location.search}`;
}

function redirectHostOf(info: AuthorizationInfo) {
  if (info.redirectHost) return info.redirectHost;
  try { return new URL(info.redirectUri).host; } catch { return info.redirectUri; }
}

function definitionFor(scope: string): ScopeDefinition {
  return scopeDefinitions[scope] || { group: "Other", label: scope, description: "Access requested by this client." };
}

export function McpOAuthAuthorize() {
  const router = useRouter();
  const theme = useDashTheme();
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const [info, setInfo] = createSignal<AuthorizationInfo | null>(null);
  const [selectedScopes, setSelectedScopes] = createSignal<string[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [submitting, setSubmitting] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [accountEmail, setAccountEmail] = createSignal("");
  createToastOnChange(error, (message) => ({ kind: "error", title: ui().authorizationFailed, subtitle: message }));
  const [dangerousAcknowledged, setDangerousAcknowledged] = createSignal(false);

  createEffect(on([() => router, () => ui().unablePrepareAuthorization], () => {
    void hasDashSession().then((session) => {
      if (!session) {
        router.replace(`/login/?return_to=${encodeURIComponent(loginReturnPath())}`);
        return;
      }
      void supabaseBrowser.auth.getClaims().then(({ data }) => {
        const email = data?.claims?.email;
        if (typeof email === "string") setAccountEmail(email);
      }).catch(() => undefined);
      const values = queryObject();
      return dashAuth<AuthorizationInfo>("/oauth/authorize", values)
      .then((value) => {
        setInfo(value);
        setSelectedScopes(value.scopes);
        setDangerousAcknowledged(false);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : ui().unablePrepareAuthorization))
      .finally(() => setLoading(false));
    });
  }));

  const clientName = () => info()?.clientName || "";

  const toggleScope = (scope: string, checked: boolean) => {
    setDangerousAcknowledged(false);
    setSelectedScopes((current) => checked ? [...new Set([...current, scope])] : current.filter((item) => item !== scope));
  };

  const deny = () => {
    if (!info()) return;
    const destination = new URL(info()!.redirectUri);
    destination.searchParams.set("error", "access_denied");
    destination.searchParams.set("error_description", ui().declinedConnection);
    const state = new URLSearchParams(window.location.search).get("state");
    if (state) destination.searchParams.set("state", state);
    window.location.assign(destination.toString());
  };

  const approve = async () => {
    if (!info() || selectedScopes().length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await dashAuth<{ redirectUri: string }>("/oauth/authorize", {
        ...queryObject(),
        scope: selectedScopes().join(" "),
        approved: true,
        dangerousScopeAcknowledged: dangerousAcknowledged(),
      });
      window.location.assign(result.redirectUri);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : ui().unableAuthorize);
      setSubmitting(false);
    }
  };

  // Signs out here and comes back to this same request after the other account signs in.
  const useAnotherAccount = async () => {
    await clearDashSession().catch(() => undefined);
    router.replace(`/login/?return_to=${encodeURIComponent(loginReturnPath())}`);
  };

  const orderedScopes = () => [...(info()?.scopes || [])].sort((a, b) => groupOrder.indexOf(definitionFor(a).group) - groupOrder.indexOf(definitionFor(b).group));
  const selectedCount = () => selectedScopes().length;
  const totalCount = () => info()?.scopes.length || 0;
  const allSelected = () => totalCount() > 0 && selectedCount() === totalCount();
  const selectedDangerousScopes = () => selectedScopes().filter((scope) => dangerousOAuthScopes.has(scope));
  const canAllow = () => Boolean(info()) && !submitting() && selectedCount() > 0 && (selectedDangerousScopes().length === 0 || dangerousAcknowledged());

  return (
    <main class="mcp-consent">
      <div class="mcp-consent__column">
        <a class="mcp-consent__brand" href="/" aria-label="KmerHosting">
          <img src={theme.isDark ? "/brand/logo-inline-white.png" : "/brand/logo-inline-blue.png"} alt="" width={539} height={100} />
        </a>

        <section class="mcp-consent__panel" aria-labelledby="mcp-consent-title" aria-busy={loading()}>
          <Show when={info()} fallback={
            <div class="mcp-consent__loading">
              <Show when={loading()} fallback={<p class="mcp-consent__muted">{ui().unablePrepareAuthorization}</p>}>
                <SectionSkeleton lines={6} />
              </Show>
            </div>
          }>
            <header class="mcp-consent__header">
              <span class="mcp-consent__app-mark" aria-hidden="true">{clientName().trim().charAt(0).toUpperCase() || "?"}</span>
              <h1 id="mcp-consent-title">{tr("{client} wants to access your KmerHosting account", { client: clientName() })}</h1>
              <Show when={accountEmail()}>
                <p class="mcp-consent__account">
                  <span>{tr("Signed in as {email}", { email: accountEmail() })}</span>
                  <button type="button" class="mcp-consent__link" onClick={() => void useAnotherAccount()}>{tr("Use another account")}</button>
                </p>
              </Show>
            </header>

            <Show when={!info()!.verified}>
              <InlineNotification kind="warning" lowContrast hideCloseButton class="mcp-consent__notice" title={tr("Unverified app")} subtitle={tr("KmerHosting has not reviewed this app. Only continue if you started this connection yourself and trust {host}.", { host: redirectHostOf(info()!) })} />
            </Show>
            <Show when={info()!.withheldScopes?.length}>
              <InlineNotification
                kind="info"
                lowContrast
                hideCloseButton
                class="mcp-consent__notice"
                title={tr("Some permissions are not available")}
                subtitle={tr("Terminal, root credential and reinstall access are only granted to apps reviewed by KmerHosting. Not granted: {scopes}.", { scopes: info()!.withheldScopes!.map((scope) => tr(definitionFor(scope).label)).join(", ") })}
              />
            </Show>

            <div class="mcp-consent__list-head">
              <h2>{tr("{client} will be able to", { client: clientName() })}</h2>
              <button type="button" class="mcp-consent__link" onClick={() => { setSelectedScopes(allSelected() ? [] : info()!.scopes); setDangerousAcknowledged(false); }}>
                {allSelected() ? ui().clearAll : ui().selectAll}
              </button>
            </div>

            <ul class="mcp-consent__scopes">
              <For each={orderedScopes()}>
                {(scope) => {
                  const definition = definitionFor(scope);
                  const id = `scope-${scope.replaceAll(":", "-")}`;
                  const dangerous = dangerousOAuthScopes.has(scope);
                  const Icon = dangerous ? WarningAltFilled : groupIcons[definition.group];
                  const checked = () => selectedScopes().includes(scope);
                  return (
                    <li class="mcp-consent__scope" classList={{ "is-off": !checked(), "is-dangerous": dangerous }}>
                      <span class="mcp-consent__scope-icon"><Icon size={16} aria-hidden="true" /></span>
                      <label class="mcp-consent__scope-text" for={id}>
                        <span class="mcp-consent__scope-label">{tr(definition.label)}</span>
                        <span class="mcp-consent__scope-description">{tr(definition.description, { client: clientName() })}</span>
                      </label>
                      <Checkbox id={id} hideLabel labelText={tr(definition.label)} checked={checked()} onChange={(_event, data) => toggleScope(scope, data.checked)} class="mcp-consent__scope-check" />
                    </li>
                  );
                }}
              </For>
            </ul>

            <Show when={selectedCount() === 0}>
              <p class="mcp-consent__hint" aria-live="polite">{ui().selectPermission}</p>
            </Show>

            <Show when={selectedDangerousScopes().length}>
              <div class="mcp-consent__danger">
                <p>{ui().dangerousPermissionsBody}</p>
                <Checkbox id="mcp-dangerous-scope-confirm" labelText={ui().dangerousPermissionsConfirm} checked={dangerousAcknowledged()} onChange={(_event, data) => setDangerousAcknowledged(Boolean(data.checked))} />
              </div>
            </Show>

            <footer class="mcp-consent__footer">
              <div class="mcp-consent__actions">
                <Button kind="secondary" onClick={deny} disabled={submitting()}>{ui().cancel}</Button>
                <Button kind="primary" onClick={() => void approve()} disabled={!canAllow()}>
                  {submitting() ? ui().submitting : tr("Allow")}
                </Button>
              </div>
              <p class="mcp-consent__muted">{tr("After you allow access, you return to {host}.", { host: redirectHostOf(info()!) })}</p>
            </footer>
          </Show>
        </section>

        <p class="mcp-consent__after">
          <span>{tr("You can remove this access at any time.")}</span>
          <a href="/?view=account-security">{tr("Manage connected apps")}</a>
        </p>
      </div>
    </main>
  );
}
