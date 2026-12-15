import { createSignal, createEffect, on } from "solid-js";
import { Button, Checkbox, Column, Grid, InlineLoading, InlineNotification, Layer, Tag } from "@/carbon";
import { createToastOnChange } from "@/lib/notifications";
import { Checkmark } from "@/carbon/icons";
import { useRouter } from "@/lib/router";
import { dashAuth, hasDashSession } from "@/lib/dash-auth-api";
import { currentDashCopy } from "@/lib/dash-i18n";
import { localizedScopeDefinition, mcpConsentCopy } from "@/lib/mcp-oauth-i18n";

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

type ScopeDefinition = {
  group: string;
  label: string;
  description: string;
};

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
  offline_access: { group: "Connection", label: "Stay connected", description: "Allow ChatGPT to refresh access without asking you to sign in again." },
};
const dangerousOAuthScopes = new Set(["lxc:power:write", "lxc:snapshots:write", "lxc:credentials:write", "lxc:reinstall", "lxc:terminal:access", "kvm:credentials:write", "kvm:power:write", "kvm:snapshots:write"]);

const groupOrder = ["Account", "Domains", "Email", "Hosting", "LXC", "KVM", "Connection"];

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
  return scopeDefinitions[scope] || { group: "Other access", label: scope, description: "Access requested by this client." };
}

export function McpOAuthAuthorize() {
  const router = useRouter();
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const consent = () => mcpConsentCopy(__dashCopy().locale);
  const [info, setInfo] = createSignal<AuthorizationInfo | null>(null);
  const [selectedScopes, setSelectedScopes] = createSignal<string[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [submitting, setSubmitting] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  createToastOnChange(error, (message) => ({ kind: "error", title: ui().authorizationFailed, subtitle: message }));
  const [dangerousAcknowledged, setDangerousAcknowledged] = createSignal(false);

  createEffect(on([() => router, () => ui().unablePrepareAuthorization], () => {
    void hasDashSession().then((session) => {
      if (!session) {
        router.replace(`/login/?return_to=${encodeURIComponent(loginReturnPath())}`);
        return;
      }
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

  const groups = () => groupOrder
    .map((group) => ({ group, scopes: info()?.scopes.filter((scope) => definitionFor(scope).group === group) || [] }))
    .filter(({ scopes }) => scopes.length > 0);
  const selectedCount = () => selectedScopes().length;
  const totalCount = () => info()?.scopes.length || 0;
  const selectedDangerousScopes = () => selectedScopes().filter((scope) => dangerousOAuthScopes.has(scope));

  return (
    <main class="mcp-oauth-page">
      <Grid fullWidth class="mcp-oauth-grid">
        <Column sm={4} md={3} lg={4} class="mcp-oauth-intro-column">
          <section class="mcp-oauth-intro" aria-labelledby="mcp-oauth-title">
            <p class="mcp-oauth-brand">KmerHosting</p>
            <h1 id="mcp-oauth-title">{ui().connectAccount}</h1>
            <p>{ui().mcpIntro}</p>
            <div class="mcp-oauth-security-note">
              <Checkmark size={20} aria-hidden="true" />
              <span>{ui().oauthPkce}</span>
            </div>
          </section>
        </Column>

        <Column sm={4} md={5} lg={8} class="mcp-oauth-panel-column">
          <Layer withBackground class="mcp-oauth-panel">
            <header class="mcp-oauth-panel-header">
              <p class="mcp-oauth-kicker">{ui().secureConnection}</p>
              <h2>{ui().authorizeMcp}</h2>
              {info() ? <p>{ui().oauthClientRequest.replace("{{client}}", info()!.clientName)}</p> : null}
              {info() ? (
                <div class="mcp-oauth-client-identity">
                  <Tag type={info()!.verified ? "green" : "warm-gray"} size="sm">{info()!.verified ? consent().verifiedApp : consent().unverifiedApp}</Tag>
                  <p class="mcp-oauth-redirect-host">{consent().redirectsTo.replace("{{host}}", redirectHostOf(info()!))}</p>
                </div>
              ) : null}
            </header>

            <div class="mcp-oauth-panel-body">
              {loading() ? <InlineLoading description={ui().loadingAccount} /> : null}
              {info() ? (
                <>
                  {!info()!.verified ? (
                    <InlineNotification kind="warning" lowContrast hideCloseButton title={consent().unverifiedApp} subtitle={consent().unverifiedAppBody.replace("{{host}}", redirectHostOf(info()!))} />
                  ) : null}
                  {info()!.withheldScopes?.length ? (
                    <InlineNotification
                      kind="info"
                      lowContrast
                      hideCloseButton
                      title={consent().withheldTitle}
                      subtitle={consent().withheldBody.replace("{{scopes}}", info()!.withheldScopes!.map((scope) => localizedScopeDefinition(scope, definitionFor(scope), __dashCopy().locale).label).join(", "))}
                    />
                  ) : null}
                  <div class="mcp-oauth-permissions-heading">
                    <div>
                      <h3>{ui().choosePermissions}</h3>
                      <p>{ui().permissionsNotIncluded}</p>
                    </div>
                    <div class="mcp-oauth-selection-actions">
                      <Button kind="ghost" size="sm" onClick={() => { setSelectedScopes(info()!.scopes); setDangerousAcknowledged(false); }}>{ui().selectAll}</Button>
                      <Button kind="ghost" size="sm" onClick={() => { setSelectedScopes([]); setDangerousAcknowledged(false); }}>{ui().clearAll}</Button>
                    </div>
                  </div>

                  <div class="mcp-oauth-groups">
                    {groups().map(({ group, scopes }) => (
                      <section class="mcp-oauth-scope-group" aria-labelledby={`scope-group-${group}`}>
                        <h4 id={`scope-group-${group}`}>{localizedScopeDefinition(group, { group }, __dashCopy().locale).group}</h4>
                        <div class="mcp-oauth-scope-list">
                          {scopes.map((scope) => {
                            const definition = localizedScopeDefinition(scope, definitionFor(scope), __dashCopy().locale);
                            const checked = selectedScopes().includes(scope);
                            return (
                              <div class={`mcp-oauth-scope-option${checked ? " is-selected" : ""}`}>
                                <Checkbox
                                  id={`scope-${scope.replaceAll(":", "-")}`}
                                  labelText={definition.label}
                                  checked={checked}
                                  onChange={(_event, data) => toggleScope(scope, data.checked)}
                                />
                                <p>{definition.description}</p>
                              </div>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </div>

                  {selectedDangerousScopes().length ? (
                    <div class="mcp-oauth-dangerous-confirmation">
                      <InlineNotification kind="warning" lowContrast hideCloseButton title={ui().dangerousPermissions} subtitle={ui().dangerousPermissionsBody} />
                      <Checkbox id="mcp-dangerous-scope-confirm" labelText={ui().dangerousPermissionsConfirm} checked={dangerousAcknowledged()} onChange={(_event, data) => setDangerousAcknowledged(Boolean(data.checked))} />
                    </div>
                  ) : null}

                  <p class="mcp-oauth-selection-summary" aria-live="polite">
                    {ui().selectedPermissions.replace("{{selected}}", String(selectedCount())).replace("{{total}}", String(totalCount()))}
                  </p>
                  {selectedCount() === 0 ? <p class="mcp-oauth-selection-warning">{ui().selectPermission}</p> : null}
                </>
              ) : null}
            </div>

            <footer class="mcp-oauth-panel-footer">
              <Button kind="secondary" onClick={deny} disabled={!info() || submitting()}>{ui().cancel}</Button>
              <Button renderIcon={Checkmark} onClick={() => void approve()} disabled={!info() || submitting() || selectedCount() === 0 || (selectedDangerousScopes().length > 0 && !dangerousAcknowledged())}>
                {submitting() ? ui().submitting : ui().allowPermissions}
              </Button>
            </footer>
          </Layer>
        </Column>
      </Grid>
    </main>
  );
}
