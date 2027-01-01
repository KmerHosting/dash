import { createSignal, createEffect, on, onMount, onCleanup } from "solid-js";
import { createRef } from "@/lib/solid-ref";
import { Button, IconButton, PasswordInput, SkeletonText } from "@/carbon";
import { Checkmark, Copy, Launch, View, ViewOff } from "@/carbon/icons";
import { useSessionLink } from "@/components/session-link";
import { dashProduct, DashAuthError } from "@/lib/dash-auth-api";
import { useConfirm } from "@/lib/confirm";
import { tr } from "@/lib/ui-i18n";

// "Panel login" block of a Shared Hosting service: panel address, username and password, each
// with a copy button. The password is fetched only when the customer shows or copies it, is
// hidden again after a minute, and is never kept after leaving the service.

type PanelCredentials = {
  username: string | null;
  panelUrl: string | null;
  passwordAvailable: boolean;
  password?: string;
};

const HIDE_AFTER_MS = 60_000;
const MASK = "••••••••••••";

function displayUrl(url: string) {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname}`;
  } catch {
    return url;
  }
}

// The stored password cannot be shown. Signing in through the panel link does not need it.
const unavailableMessage = () => tr("The panel password is not available. Open the panel to sign in without it, or reset it below.");

// Client-side mirror of the server rules for a chosen panel password; the server still decides.
function passwordProblem(value: string, username: string | null) {
  if (value.length < 12 || value.length > 128) return tr("Use 12 to 128 characters.");
  if (/\s/.test(value)) return tr("The password cannot contain spaces.");
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((rule) => rule.test(value)).length;
  if (classes < 3) return tr("Use at least 3 of: lowercase letters, uppercase letters, digits, symbols.");
  if (username && value.toLowerCase().includes(username.toLowerCase())) return tr("The password cannot contain the username.");
  return "";
}

function resetErrorMessage(error: unknown) {
  const code = error instanceof DashAuthError ? error.code : "";
  if (code === "rate_limited") return tr("Too many resets. You can reset the panel password 3 times per hour.");
  if (code === "service_not_active") return tr("The password can only be reset while the service is active.");
  return error instanceof Error ? error.message : tr("The panel password could not be reset.");
}

export function HostingPanelLogin(props: { serviceId: string; panelName: string; active: boolean; settingUp?: boolean }) {
  
  const openLink = useSessionLink();
  const confirm = useConfirm();
  const [resetOpen, setResetOpen] = createSignal(false);
  const [ownPassword, setOwnPassword] = createSignal("");
  const [useOwn, setUseOwn] = createSignal(false);
  const [resetting, setResetting] = createSignal(false);
  const [resetError, setResetError] = createSignal("");
  // A generated password is shown once, kept only in this state and dropped on dismiss.
  const [issued, setIssued] = createSignal<string | null>(null);
  const [issuedCopied, setIssuedCopied] = createSignal(false);
  const [details, setDetails] = createSignal<PanelCredentials | null>(null);
  const [loadError, setLoadError] = createSignal("");
  const [password, setPassword] = createSignal<string | null>(null);
  const [visible, setVisible] = createSignal(false);
  const [revealing, setRevealing] = createSignal(false);
  const [revealError, setRevealError] = createSignal("");
  const [opening, setOpening] = createSignal(false);
  const [copied, setCopied] = createSignal<"" | "url" | "username" | "password">("");
  const hideTimer = createRef<number | null>(null);
  const copiedTimer = createRef<number | null>(null);

  const forgetPassword = () => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = null;
    setVisible(false);
    setPassword(null);
  };

  // The parent remounts this block per service (key), so it only has to load once.
  createEffect(on([() => props.serviceId, () => props.settingUp], () => {
    // While the account is still being set up there are no login details yet: show a calm
    // skeleton instead of asking the panel and printing its "unavailable" error.
    if (props.settingUp) return;
    let current = true;
    dashProduct<PanelCredentials>("hosting", "api", "/service/credentials", { serviceId: props.serviceId })
      .then((result) => { if (current) setDetails(result); })
      .catch((error) => { if (current) setLoadError(error instanceof Error ? error.message : tr("Panel login details are unavailable.")); });
    onCleanup(() => {
      current = false;
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
    });
  }));

  onMount(() => () => { if (copiedTimer.current) window.clearTimeout(copiedTimer.current); });

  const loadPassword = async () => {
    if (password()) return password();
    setRevealing(true);
    setRevealError("");
    try {
      const result = await dashProduct<PanelCredentials>("hosting", "api", "/service/credentials", { serviceId: props.serviceId, reveal: true });
      if (!result.password) throw new Error(unavailableMessage());
      setPassword(result.password);
      // Hide it again after a minute, so it does not stay on screen.
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(forgetPassword, HIDE_AFTER_MS);
      return result.password;
    } catch (error) {
      const code = error instanceof DashAuthError ? error.code : "";
      setRevealError(code === "password_unavailable" || code === "password_unreadable" ? unavailableMessage() : error instanceof Error ? error.message : tr("The panel password could not be loaded."));
      return null;
    } finally {
      setRevealing(false);
    }
  };

  const resetPassword = async () => {
    const own = useOwn() ? ownPassword() : "";
    if (useOwn()) {
      const problem = passwordProblem(own, details()?.username || null);
      if (problem) { setResetError(problem); return; }
    }
    const confirmed = await confirm({
      title: tr("Reset the panel password?"),
      body: <p>{tr("The current panel password stops working. Apps or FTP clients that use it must be updated.")}</p>,
      confirmLabel: tr("Reset password"),
      danger: true,
    });
    if (!confirmed) return;
    setResetting(true);
    setResetError("");
    forgetPassword();
    try {
      const result = await dashProduct<{ ok: boolean; revealed?: boolean; password?: string }>(
        "hosting", "api", "/service/credentials/reset",
        useOwn() ? { serviceId: props.serviceId, password: own } : { serviceId: props.serviceId, showOnce: true },
      );
      setOwnPassword("");
      setResetOpen(false);
      setRevealError("");
      setDetails((current) => (current ? { ...current, passwordAvailable: true } : current));
      if (result.revealed && result.password) {
        setIssued(result.password);
        setIssuedCopied(false);
      } else if (await loadPassword()) {
        setVisible(true);
      }
    } catch (error) {
      setResetError(resetErrorMessage(error));
    } finally {
      setResetting(false);
    }
  };

  const copyIssued = async () => {
    if (!issued()) return;
    try {
      await navigator.clipboard.writeText(issued()!);
      setIssuedCopied(true);
    } catch {
      setResetError(tr("Copy is blocked by the browser. Select the text instead."));
    }
  };

  const openPanel = async () => {
    setOpening(true);
    try {
      const result = await dashProduct<{ url: string }>("hosting", "api", "/service/login", { serviceId: props.serviceId, target: "panel" });
      if (!/^https?:\/\//i.test(result.url)) throw new Error(tr("The hosting panel did not return a valid login URL."));
      openLink({ url: result.url, title: tr("{v0} is ready", { v0: props.panelName }), buttonLabel: tr("Open panel") });
    } catch (error) {
      setRevealError(error instanceof Error ? error.message : tr("Unable to open the hosting panel"));
    } finally {
      setOpening(false);
    }
  };

  const copy = async (field: "url" | "username" | "password", value: string | null | undefined) => {
    const text = field === "password" ? await loadPassword() : value;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(field);
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopied(""), 1600);
    } catch {
      setRevealError(tr("Copy is blocked by the browser. Select the text instead."));
    }
  };

  const toggle = async () => {
    if (visible()) {
      forgetPassword();
      return;
    }
    if (await loadPassword()) setVisible(true);
  };

  const copyButton = (field: "url" | "username" | "password", value: string | null | undefined, label: string) => (
    <IconButton data-kh-notrack
      kind="ghost"
      size="sm"
      align="top"
      label={copied() === field ? tr("Copied") : label}
      disabled={field === "password" ? revealing() || !props.active || !details()?.passwordAvailable : !value}
      onClick={() => void copy(field, value)}
    >
      {copied() === field ? <Checkmark /> : <Copy />}
    </IconButton>
  );

  return (
    <section class="hosting-panel-login" aria-labelledby={`panel-login-${props.serviceId}`}>
      <div class="hosting-panel-login__heading">
        <p class="hosting-order-card__section-title" id={`panel-login-${props.serviceId}`}>{props.panelName} login</p>
        <span>{tr("Use these details in the panel sign-in page, FTP or apps. Keep the password private.")}</span>
      </div>

      {props.settingUp ? (
        <dl class="hosting-panel-login__list hosting-panel-login__list--pending" aria-busy="true">
          {[tr("Panel URL"), tr("Username"), tr("Password")].map((label) => (
            <div class="hosting-panel-login__row">
              <dt>{label}</dt>
              <dd><SkeletonText class="hosting-panel-login__value" width="10rem" /></dd>
            </div>
          ))}
        </dl>
      ) : loadError() ? <p class="hosting-panel-login__error">{loadError()}</p> : !details() ? (
        <SkeletonText paragraph lineCount={3} />
      ) : (
        <dl class="hosting-panel-login__list">
          <div class="hosting-panel-login__row">
            <dt>{tr("Panel URL")}</dt>
            <dd>
              {details()!.panelUrl ? (
                <a data-kh-notrack class="hosting-panel-login__value" href={details()!.panelUrl!} target="_blank" rel="noreferrer" title={details()!.panelUrl!}>{displayUrl(details()!.panelUrl!)}</a>
              ) : <span class="hosting-panel-login__value hosting-panel-login__value--muted">{tr("Shown once the service is set up")}</span>}
              <span class="hosting-panel-login__actions">
                {details()!.panelUrl ? (
                  <IconButton data-kh-notrack kind="ghost" size="sm" align="top" label={tr("Open {v0} sign-in page", { v0: props.panelName })} href={details()!.panelUrl!} target="_blank" rel="noreferrer">
                    <Launch />
                  </IconButton>
                ) : null}
                {copyButton("url", details()!.panelUrl, "Copy panel URL")}
              </span>
            </dd>
          </div>
          <div class="hosting-panel-login__row">
            <dt>{tr("Username")}</dt>
            <dd>
              <code class="hosting-panel-login__value">{details()!.username || "—"}</code>
              <span class="hosting-panel-login__actions">{copyButton("username", details()!.username, "Copy username")}</span>
            </dd>
          </div>
          <div class="hosting-panel-login__row">
            <dt>{tr("Password")}</dt>
            <dd>
              {revealing() && !visible() ? (
                <SkeletonText class="hosting-panel-login__value" width="8rem" />
              ) : (
                <code class={`hosting-panel-login__value${visible() ? "" : " hosting-panel-login__value--masked"}`} aria-label={visible() ? undefined : tr("Hidden password")}>
                  {visible() && password() ? password() : MASK}
                </code>
              )}
              <span class="hosting-panel-login__actions">
                <IconButton data-kh-notrack
                  kind="ghost"
                  size="sm"
                  align="top"
                  label={visible() ? tr("Hide password") : tr("Show password")}
                  aria-pressed={visible()}
                  disabled={revealing() || !props.active || !details()!.passwordAvailable}
                  onClick={() => void toggle()}
                >
                  {visible() ? <ViewOff /> : <View />}
                </IconButton>
                {copyButton("password", password(), "Copy password")}
              </span>
            </dd>
          </div>
        </dl>
      )}
      {!props.active && !props.settingUp ? <p class="hosting-panel-login__note">{tr("The password can be shown while the service is active.")}</p> : null}
      {visible() ? <p class="hosting-panel-login__note">{tr("Hidden again automatically after one minute.")}</p> : null}
      {revealError() ? <p class="hosting-panel-login__error" role="alert">{revealError()}</p> : null}
      {issued() ? (
        <div class="hosting-panel-login__note" role="status">
          <p><strong>{tr("New panel password")}</strong></p>
          <code class="hosting-panel-login__value">{issued()}</code>
          <p>{tr("Copy it now. It is shown only once and cannot be displayed again after you close this.")}</p>
          <div class="button-row">
            <Button data-kh-notrack size="sm" kind="secondary" renderIcon={issuedCopied() ? Checkmark : Copy} onClick={() => void copyIssued()}>{issuedCopied() ? tr("Copied") : tr("Copy password")}</Button>
            <Button data-kh-notrack size="sm" kind="ghost" onClick={() => { setIssued(null); setIssuedCopied(false); }}>{tr("Done")}</Button>
          </div>
        </div>
      ) : null}
      {props.active && details() && !resetOpen() ? (
        <div class="form-action">
          <Button data-kh-notrack size="sm" kind="ghost" onClick={() => { setResetOpen(true); setResetError(""); }}>{tr("Reset panel password")}</Button>
        </div>
      ) : null}
      {resetOpen() ? (
        <div class="hosting-panel-login__reset">
          <p class="hosting-panel-login__note">{useOwn() ? tr("Choose a new panel password.") : tr("A strong password is generated and shown once.")}</p>
          {useOwn() ? (
            <PasswordInput
              id={`panel-reset-${props.serviceId}`}
              labelText={tr("New password")}
              helperText={tr("12 to 128 characters, at least 3 of: lowercase, uppercase, digits, symbols. No spaces or username.")}
              value={ownPassword()}
              autocomplete="new-password"
              onChange={(event) => { setOwnPassword(event.target.value); setResetError(""); }}
            />
          ) : null}
          <div class="button-row">
            <Button data-kh-notrack size="sm" disabled={resetting() || (useOwn() && !ownPassword())} onClick={() => void resetPassword()}>
              {resetting() ? tr("Resetting…") : tr("Reset password")}
            </Button>
            <Button data-kh-notrack size="sm" kind="tertiary" disabled={resetting()} onClick={() => { setUseOwn((value) => !value); setOwnPassword(""); setResetError(""); }}>
              {useOwn() ? tr("Generate one for me") : tr("Choose my own")}
            </Button>
            <Button data-kh-notrack size="sm" kind="ghost" disabled={resetting()} onClick={() => { setResetOpen(false); setUseOwn(false); setOwnPassword(""); setResetError(""); }}>{tr("Cancel")}</Button>
          </div>
          {resetError() ? <p class="hosting-panel-login__error" role="alert">{resetError()}</p> : null}
        </div>
      ) : null}
      {revealError() === unavailableMessage() && props.active ? (
        <div class="form-action">
          <Button data-kh-notrack size="sm" kind="tertiary" renderIcon={Launch} disabled={opening()} onClick={() => void openPanel()}>{tr("Open panel")}</Button>
        </div>
      ) : null}
    </section>
  );
}
