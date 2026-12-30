import { lazy, type JSX } from "solid-js";
import { OrderGate } from "@/components/order-gate";
import { ProtectedDash } from "@/components/protected-dash";
import { DashStatusScreen } from "@/components/platform-gate";
import type { View } from "@/components/dash-app";
import type { GuestOrderView } from "@/lib/guest-views";
import { developerTools, services } from "@/lib/portal-data";
import { AuthStateBridge, DirectAdminLogin, Impersonation, LegacyRedirect } from "./pages";

// The pages of src/app in KmerHosting/dash. Every address keeps its path (with or without the
// trailing slash); the server sends unknown ones with a 404 status.

const AuthScreen = lazy(() => import("@/components/auth-screen").then((module) => ({ default: module.AuthScreen })));
const DashApp = lazy(() => import("@/components/dash-app").then((module) => ({ default: module.DashApp })));
const ChargeApproval = lazy(() => import("@/components/charge-approval").then((module) => ({ default: module.ChargeApproval })));
const ForumSignIn = lazy(() => import("@/components/forum-sign-in").then((module) => ({ default: module.ForumSignIn })));
const McpOAuthAuthorize = lazy(() => import("@/components/mcp-oauth-authorize").then((module) => ({ default: module.McpOAuthAuthorize })));
const OAuthCallback = lazy(() => import("@/components/oauth-callback").then((module) => ({ default: module.OAuthCallback })));
const MfaChallenge = lazy(() => import("@/components/mfa-challenge").then((module) => ({ default: module.MfaChallenge })));
const NewsletterVerification = lazy(() => import("@/components/newsletter-verification").then((module) => ({ default: module.NewsletterVerification })));
const NewsletterUnsubscribe = lazy(() => import("@/components/newsletter-unsubscribe").then((module) => ({ default: module.NewsletterUnsubscribe })));
const OrderPay = lazy(() => import("@/components/order-pay").then((module) => ({ default: module.OrderPay })));
const TeamInvitation = lazy(() => import("@/components/team-invitation").then((module) => ({ default: module.TeamInvitation })));
const PartnerAgreement = lazy(() => import("@/components/partner-agreement").then((module) => ({ default: module.PartnerAgreement })));

export type Page = {
  /** Same value for the addresses of one page (a page with a parameter includes it). */
  id: string;
  /** Dashboard pages keep the mounted dashboard when only the address changes. */
  dash: boolean;
  /** Page title before the " | KmerHosting Dashboard" suffix (Next.js metadata); none: the root title. */
  title?: string;
  render: () => JSX.Element;
};

const dash = (id: string, initialView?: View): Page => ({
  id,
  dash: true,
  render: () => (
    <ProtectedDash>
      <DashApp initialView={initialView} />
    </ProtectedDash>
  ),
});

// An order page: signed out, the order form alone. "/" is one only with ?view= of an order page.
const order = (id: string, view?: GuestOrderView): Page => {
  const signedIn = dash(id, view);
  return { ...signedIn, render: () => <OrderGate view={view}>{signedIn.render()}</OrderGate> };
};

const page = (id: string, render: () => JSX.Element, title?: string): Page => ({ id, dash: false, title, render });

const STATIC: Record<string, Page> = {
  "/": order("/"),
  "/domains": order("/domains", "domains"),
  "/email-hosting": order("/email-hosting", "email-hosting"),
  "/notifications": dash("/notifications", "notifications"),
  "/pricing": dash("/pricing", "pricing"),
  "/pricing/domains": dash("/pricing/domains", "pricing-domains"),
  "/pricing/email-hosting": dash("/pricing/email-hosting", "pricing-email"),
  "/pricing/lxc": dash("/pricing/lxc", "pricing-lxc"),
  "/pricing/shared-hosting": dash("/pricing/shared-hosting", "pricing-shared"),
  "/reseller-hosting": order("/reseller-hosting", "reseller-hosting"),
  "/shared-hosting": order("/shared-hosting", "shared-hosting"),
  "/login": page("/login", () => <AuthScreen mode="login" />),
  "/register": page("/register", () => <AuthScreen mode="register" />),
  "/forgot-password": page("/forgot-password", () => <AuthScreen mode="forgot-password" />),
  "/reset-password": page("/reset-password", () => <AuthScreen mode="reset-password" />),
  "/complete-registration": page("/complete-registration", () => <LegacyRedirect to="/register/" />),
  "/verify-email": page("/verify-email", () => <LegacyRedirect to="/register/" />),
  "/mfa": page("/mfa", () => <MfaChallenge />),
  "/auth/callback": page("/auth/callback", () => <OAuthCallback />),
  "/oauth/authorize": page("/oauth/authorize", () => <McpOAuthAuthorize />),
  "/pay": page("/pay", () => (
    <ProtectedDash>
      <ChargeApproval />
    </ProtectedDash>
  )),
  // forum.kmerhosting.com signs in with this account.
  "/forum/sign-in": page("/forum/sign-in", () => (
    <ProtectedDash>
      <ForumSignIn />
    </ProtectedDash>
  ), "Sign in to the community"),
  // Public on purpose: anyone with the link can pay a pending order (credit needs the owner signed in).
  "/order/pay": page("/order/pay", () => <OrderPay />, "Pay an order"),
  "/newsletter": page("/newsletter", () => <NewsletterVerification />, "Newsletter verification"),
  "/newsletter/unsubscribe": page("/newsletter/unsubscribe", () => <NewsletterUnsubscribe />, "Newsletter preferences"),
  "/partner-agreement": page("/partner-agreement", () => <PartnerAgreement />, "Sign your partner agreement"),
  "/team-invitation": page("/team-invitation", () => <TeamInvitation />, "Invitation"),
  "/impersonate": page("/impersonate", () => <Impersonation />),
  "/directadmin-login": page("/directadmin-login", () => <DirectAdminLogin />),
  "/auth-state": page("/auth-state", () => <AuthStateBridge />),
};

// Historical deep links: they open the services list.
const CUSTOM_SERVICES = new Set(["shared-hosting", "domains", "kvm-vps"]);

export const NOT_FOUND: Page = page("404", () => <DashStatusScreen kind="notFound" />, "404 Not Found");

/** The page for an address (`/login`, `/login/` and `/login/index.html` alike), or the 404 page. */
export function pageFor(pathname: string): Page {
  let path = pathname.replace(/\/index\.html$/, "/");
  if (path.length > 1) path = path.replace(/\/+$/, "");
  if (path === "") path = "/";
  const known = STATIC[path];
  if (known) return known;
  const [, section, id, extra] = path.split("/");
  if (extra === undefined && id) {
    if (section === "services" && services.some((item) => item.id === id)) return dash(path, `service:${id}` as View);
    if (section === "developer" && developerTools.some((item) => item.id === id)) return dash(path, `tool:${id}` as View);
    if (section === "custom-services" && CUSTOM_SERVICES.has(id)) return dash(path, "services");
  }
  return NOT_FOUND;
}
