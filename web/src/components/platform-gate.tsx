import { createSignal, onMount, onCleanup, type Accessor, type JSX } from "solid-js";
import { Button } from "@/carbon";
import { Home, Launch, Moon, Renew, Sun } from "@/carbon/icons";
import { StatusSupportButton } from "@/components/auth-support-menu";
import { useDashTheme } from "@/components/carbon-theme-provider";
import Image from "@/components/next-image";
import { ConnectionStatus } from "@/components/connection-status";
import { StatusScreen } from "@/components/status-screen";
import { hasDashImpersonationSession } from "@/lib/dash-auth-api";
import { fetchPlatformState, formatExpectedEnd, type PlatformState } from "@/lib/platform-status";
import { statusCopy, statusTitle } from "@/lib/status-copy";
import { STATUS_HOME_URL, STATUS_PAGE_URL, statusSupportCopy } from "@/lib/status-support";
import { createRetry } from "@/lib/error-retry";
import { retryCopy } from "@/lib/retry-copy";

// Language of the status screens. They render outside the Dashboard shell (and when it has
// crashed), so they read the saved language themselves instead of going through its copy.
export function createStatusLocale(): Accessor<string> {
  const [locale, setLocale] = createSignal("en");
  onMount(() => {
    const read = (event?: Event) => {
      const saved = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("kh_locale="))?.slice("kh_locale=".length);
      const detail = event instanceof CustomEvent && typeof event.detail === "string" ? event.detail : null;
      setLocale(detail || (saved ? decodeURIComponent(saved) : document.documentElement.lang) || "en");
    };
    read();
    window.addEventListener("kmerhosting:language-change", read);
    onCleanup(() => window.removeEventListener("kmerhosting:language-change", read));
  });
  return locale;
}

export function StatusLogo() {
  return <Image src="/brand/logo_transparent_blue.png" alt="KmerHosting" width={40} height={40} />;
}

// Top corner of the maintenance screen: the KmerHosting home page and the light/dark switch.
function StatusTools(props: { locale: string; homeLabel: string }) {
  const dashTheme = useDashTheme();
  const copy = () => statusSupportCopy(props.locale);
  return (
    <>
      <Button data-kh-track="status_tools.button" kind="ghost" hasIconOnly renderIcon={Home} href={STATUS_HOME_URL} iconDescription={props.homeLabel} tooltipPosition="bottom" />
      <Button data-kh-track="status_tools.light_theme" kind="ghost" hasIconOnly renderIcon={dashTheme.isDark ? Sun : Moon} iconDescription={dashTheme.isDark ? copy().lightTheme : copy().darkTheme} tooltipPosition="bottom" onClick={dashTheme.toggleTheme} />
    </>
  );
}

type StatusKind = "notFound" | "forbidden" | "error";

// 404, 403 and 500 screens of the Dashboard.
export function DashStatusScreen(props: { kind: StatusKind; onRetry?: () => void; fullPage?: boolean }) {
  const locale = createStatusLocale();
  const copy = () => statusCopy(locale());
  const retry = createRetry(() => props.onRetry);
  const home = () => ({ label: copy().home, href: "/", icon: Home });
  const support = () => <StatusSupportButton label={copy().support} locale={locale()} />;
  return <>{(props.kind === "notFound") ? (<StatusScreen fullPage={(props.fullPage ?? true)} logo={<StatusLogo />} code="404" title={statusTitle(404)} text={copy().notFoundBody} actions={[home()]} support={support()} />) : (props.kind === "forbidden") ? (<StatusScreen fullPage={(props.fullPage ?? true)} logo={<StatusLogo />} code="403" title={statusTitle(403)} text={copy().forbiddenBody} actions={[home()]} support={support()} />) : ((
    <StatusScreen
      fullPage={(props.fullPage ?? true)}
      logo={<StatusLogo />}
      code="500"
      title={statusTitle(500)}
      text={copy().errorBody}
      actions={[{ label: copy().retry, onClick: retry, icon: Renew }, { ...home(), kind: "tertiary" }]}
    />
  ))}</>;
}

// Wraps the whole Dashboard: shows the maintenance screen when an administrator has switched
// it on, and the connection state (offline pill, "back online" confirmation) at all times.
export function PlatformGate(props: { children: JSX.Element }) {
  const locale = createStatusLocale();
  const copy = () => statusCopy(locale());
  const [state, setState] = createSignal<PlatformState | null>(null);

  onMount(() => {
    let active = true;
    const check = () => {
      // Support staff viewing a customer account keep access during a maintenance.
      if (hasDashImpersonationSession()) return;
      void fetchPlatformState("dash").then((next) => { if (active) setState(next); });
    };
    check();
    const timer = window.setInterval(check, 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", check);
    onCleanup(() => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", check);
    });
  });

  return (
    <>
      {state()?.maintenance ? (
        <StatusScreen
          fullPage
          loading
          statusLink={<a data-kh-track="platform_gate.a" class="kh-status__status-link" href={STATUS_PAGE_URL} target="_blank" rel="noopener noreferrer">{statusSupportCopy(locale()).status}<Launch size={16} aria-hidden="true" /></a>}
          tools={<StatusTools locale={locale()} homeLabel={copy().home} />}
          logo={<StatusLogo />}
          code="503"
          title={statusTitle(503)}
          text={state()!.reason || copy().maintenanceBody}
          meta={(() => {
            const end = formatExpectedEnd(state()!.expectedEnd, locale());
            return end ? copy().maintenanceBack.replace("{{time}}", end) : copy().maintenanceSoon;
          })()}
          actions={[{ label: copy().reload, onClick: () => window.location.reload(), icon: Renew }]}
          support={<StatusSupportButton label={copy().support} locale={locale()} />}
        />
      ) : props.children}
      <ConnectionStatus offlineLabel={copy().offlineTitle} onlineLabel={copy().backOnline} retryLabel={retryCopy(locale())} />
    </>
  );
}
