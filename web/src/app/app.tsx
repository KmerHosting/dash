import { tr } from "@/lib/ui-i18n";
import { ErrorBoundary, Suspense, createEffect, createMemo, type JSX } from "solid-js";
import { Route, Router, useLocation } from "@solidjs/router";
import { ApiKeyCopyAction } from "@/components/api-key-copy-action";
import { CarbonThemeProvider } from "@/components/carbon-theme-provider";
import { CreditDebtSummary } from "@/components/credit-debt-summary";
import { Keyed } from "@/components/keyed";
import { DashStatusScreen, PlatformGate } from "@/components/platform-gate";
import { PrivacyCenter } from "@/components/privacy-choices";
import { SessionLinkProvider } from "@/components/session-link";
import { SwitcherThumbs } from "@/components/switcher-thumbs";
import { ConfirmProvider } from "@/lib/confirm";
import { PurchaseProvider } from "@/lib/purchase";
import { NotificationProvider } from "@/lib/notifications";
import { takeNavigation } from "@/lib/router";
import { PageLoading } from "./loading";
import { pageFor, type Page } from "./routes";

const ROOT_TITLE = "KmerHosting Dashboard | One account for every service";

/**
 * The page for the current address. Like Next's App Router, a navigation made with
 * `router.push`/`router.replace` (or the back button) to another page mounts that page afresh,
 * while the dashboard's own `history.pushState` view changes keep the dashboard mounted.
 */
function PageOutlet() {
  const location = useLocation();
  let mounted: Page | undefined;
  let generation = 0;

  const entry = createMemo(() => {
    const page = pageFor(location.pathname);
    const navigated = takeNavigation(location.pathname);
    const keep = mounted !== undefined && (mounted.id === page.id || (mounted.dash && page.dash && !navigated));
    if (!keep) {
      mounted = page;
      generation += 1;
    }
    return { generation, page: mounted ?? page, current: page };
  });

  createEffect(() => {
    const title = entry().current.title;
    document.title = title ? `${title} | KmerHosting Dashboard` : ROOT_TITLE;
  });

  return (
    <Suspense fallback={<PageLoading />}>
      <Keyed by={entry().generation}>{entry().page.render()}</Keyed>
    </Suspense>
  );
}

/** src/app/error.tsx: an error inside a page, with a retry. */
function PageError(props: { children: JSX.Element }) {
  return (
    <ErrorBoundary
      fallback={(error, reset) => {
        console.error(error);
        return <DashStatusScreen kind="error" onRetry={reset} />;
      }}
    >
      {props.children}
    </ErrorBoundary>
  );
}

/** src/app/global-error.tsx: last resort when the layout itself fails; it brings its own styles. */
function GlobalError(props: { error: unknown }) {
  console.error(props.error);
  return (
    <main style={{ display: "grid", "min-height": "100dvh", "place-items": "center", padding: "2rem", "text-align": "center", "font-family": "'IBM Plex Sans', system-ui, sans-serif", background: "Canvas", color: "CanvasText" }}>
      <div style={{ display: "grid", gap: "1rem", "max-width": "34rem", "justify-items": "center" }}>
        <h1 style={{ margin: 0, "font-size": "2rem", "font-weight": 300 }}>Internal Server Error</h1>
        <p style={{ margin: 0, opacity: 0.75, "line-height": 1.5 }}>{tr("The page could not be displayed. Try again in a moment.")}</p>
        <a data-kh-track="global_error.try_again"
          href="#retry"
          onClick={(event) => {
            event.preventDefault();
            window.location.reload();
          }}
          style={{ padding: "0.875rem 1.5rem", "border-radius": "0.75rem", background: "LinkText", color: "Canvas", "text-decoration": "none", "font-weight": 600 }}
        >{tr("Try again")}</a>
      </div>
    </main>
  );
}

/** src/app/layout.tsx: the providers around every page, in the same order. */
function Layout(props: { children?: JSX.Element }) {
  return (
    <ErrorBoundary fallback={(error) => <GlobalError error={error} />}>
      <SwitcherThumbs />
      <CarbonThemeProvider>
        <NotificationProvider>
          <ConfirmProvider>
            <PurchaseProvider>
              <SessionLinkProvider>
                <PlatformGate>
                  <PageError>{props.children}</PageError>
                  <ApiKeyCopyAction />
                  <CreditDebtSummary />
                  <PrivacyCenter />
                </PlatformGate>
              </SessionLinkProvider>
            </PurchaseProvider>
          </ConfirmProvider>
        </NotificationProvider>
      </CarbonThemeProvider>
    </ErrorBoundary>
  );
}

export function App() {
  // Plain links load the next document, as the links of the static Next.js export did; only
  // `router.push`/`router.replace` navigate inside the app.
  return (
    <Router root={Layout} explicitLinks>
      <Route path="*" component={PageOutlet} />
    </Router>
  );
}
