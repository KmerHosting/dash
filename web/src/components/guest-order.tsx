import { createRenderEffect, onCleanup } from "solid-js";
import { Button, Content, Header, HeaderGlobalAction, HeaderGlobalBar, SkipToContent } from "@/carbon";
import { Asleep, Light } from "@/carbon/icons";
import { AuthLanguageMenu } from "@/components/auth-language-menu";
import { BrandHeaderName } from "@/components/brand-header-name";
import { useDashTheme } from "@/components/carbon-theme-provider";
import { DomainsWorkspace, EmailHostingWorkspace, FreeHostingQuickStart, ResellerHostingWorkspace, SharedHostingWorkspace, type HostingStack } from "@/components/service-workspaces";
import { ManageCookiesButton } from "@/components/privacy-choices";
import { currentDashCopy } from "@/lib/dash-i18n";
import { GuestContext } from "@/lib/guest-catalog";
import type { GuestOrderView } from "@/lib/guest-views";
import { COMMON_MESSAGES, type KmerLocale } from "@/lib/locales";
import { setUiLocale, tr } from "@/lib/ui-i18n";
import { showGuestOrder, showScreen } from "@/lib/usage";

const STACKS: Partial<Record<GuestOrderView, HostingStack>> = {
  "shared-cpanel": "cpanel", "shared-directadmin": "directadmin",
  "php-hosting": "php", "wordpress-hosting": "wordpress", "nodejs-hosting": "nodejs", "python-hosting": "python", "laravel-hosting": "laravel",
};
const TITLES: Partial<Record<GuestOrderView, () => string>> = {
  domains: () => tr("Domains"), "email-hosting": () => tr("Email Hosting"), "reseller-hosting": () => tr("Reseller Hosting"), "free-hosting": () => tr("Free Shared Hosting"),
};

/** An order form for somebody who is not signed in: the same form as in the dashboard, without the account around it. */
export function GuestOrder(props: { view: GuestOrderView }) {
  showGuestOrder(props.view);
  onCleanup(() => showScreen(null));
  const theme = useDashTheme();
  const copy = currentDashCopy;
  createRenderEffect(() => setUiLocale(copy().locale));
  const signIn = () => window.location.assign(`/login/?return_to=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`);
  const form = () => {
    // Support requests need an account: the forms hide these buttons.
    const noSupport = () => undefined;
    if (props.view === "domains") return <DomainsWorkspace onSupport={noSupport} />;
    if (props.view === "email-hosting") return <EmailHostingWorkspace />;
    if (props.view === "reseller-hosting") return <ResellerHostingWorkspace onSupport={noSupport} />;
    if (props.view === "free-hosting") return <FreeHostingQuickStart onSetup={(plan) => window.location.assign(`/?${new URLSearchParams({ view: "shared-hosting", plan, months: "1", support: "unmanaged" })}`)} onManage={signIn} />;
    return <SharedHostingWorkspace stack={STACKS[props.view]} />;
  };
  return (
    <div class="portal-shell portal-shell--guest">
      <Header aria-label={tr("KmerHosting Dashboard")}>
        <SkipToContent data-kh-track="guest_order.skip_to_content" href="#main-content" />
        <BrandHeaderName isDark={theme.isDark} />
        <HeaderGlobalBar>
          <AuthLanguageMenu locale={copy().locale as KmerLocale} label={COMMON_MESSAGES[copy().locale as keyof typeof COMMON_MESSAGES]?.language ?? "Language"} />
          <HeaderGlobalAction data-kh-track="header.theme" aria-label={theme.isDark ? copy().copy.useLightTheme : copy().copy.useDarkTheme} tooltipAlignment="end" onClick={theme.toggleTheme}>
            {theme.isDark ? <Light size={20} /> : <Asleep size={20} />}
          </HeaderGlobalAction>
          <Button data-kh-track="guest_order.sign" size="sm" class="guest-sign-in" onClick={signIn}>{tr("Sign in")}</Button>
        </HeaderGlobalBar>
      </Header>
      <Content id="main-content" class="portal-content">
        <h1 class="cds--visually-hidden">{(TITLES[props.view] ?? (() => tr("Shared Hosting")))()}</h1>
        <div class="portal-view">
          <GuestContext.Provider value={true}>{form()}</GuestContext.Provider>
          <ManageCookiesButton class="manage-cookies--page" />
        </div>
      </Content>
    </div>
  );
}
