import { createSignal, createContext, useContext, type JSX } from "solid-js";
import { Button, ComposedModal, ModalBody, ModalFooter, ModalHeader } from "@/carbon";
import { Launch } from "@/carbon/icons";
import { currentDashCopy } from "@/lib/dash-i18n";

// Opens a link that the server creates after a click (control-panel sign-in, single sign-on,
// signed file link). The request takes a moment, so browsers often block the new tab as a
// pop-up and the customer thinks nothing happened. We try to open the tab; when the browser
// blocks it, a dialog shows a button that opens the link from a real click, which is never
// blocked, with a short note that the link is temporary.
export type SessionLinkOptions = {
  url: string;
  /** Dialog title, e.g. "DirectAdmin is ready". */
  title?: string;
  /** Button label, e.g. "Open DirectAdmin". */
  buttonLabel?: string;
  /** Single-use or short-lived link (default true): adds the "temporary link" note. */
  temporary?: boolean;
};

const SessionLinkContext = createContext<((options: SessionLinkOptions) => void) | null>(null);

export function SessionLinkProvider(props: { children: JSX.Element }) {
  const [pending, setPending] = createSignal<SessionLinkOptions | null>(null);
  const t = () => currentDashCopy().copy.strings;

  const openLink = (options: SessionLinkOptions) => {
    // A page of the dashboard itself (Shared Hosting, Domains, Email Hosting): same tab.
    if (options.url.startsWith("/") && !options.url.startsWith("//")) {
      window.location.assign(options.url);
      return;
    }
    const tab = typeof window === "undefined" ? null : window.open(options.url, "_blank");
    if (tab) {
      // Same protection as "noopener": the new page cannot reach back into the dashboard.
      try { tab.opener = null; } catch { /* cross-origin: nothing to do */ }
      return;
    }
    setPending(options);
  };

  const close = () => setPending(null);

  return (
    <SessionLinkContext.Provider value={openLink}>
      {props.children}
      <ComposedModal data-kh-notrack open={Boolean(pending())} size="xs" onClose={close} class="session-link-dialog" selectorPrimaryFocus=".session-link-dialog__open">
        <ModalHeader title={pending()?.title || t().sessionLinkReady} />
        <ModalBody>
          <p>{t().sessionLinkBody}</p>
          {pending()?.temporary !== false ? <p class="session-link-dialog__note">{t().sessionLinkTemporary}</p> : null}
        </ModalBody>
        <ModalFooter>
          <Button data-kh-notrack kind="secondary" onClick={close}>{t().close}</Button>
          {pending() ? (
            <Button data-kh-notrack class="session-link-dialog__open" href={pending()!.url} target="_blank" rel="noopener noreferrer" renderIcon={Launch} onClick={close}>
              {pending()!.buttonLabel || t().sessionLinkOpen}
            </Button>
          ) : null}
        </ModalFooter>
      </ComposedModal>
    </SessionLinkContext.Provider>
  );
}

export function useSessionLink() {
  const context = useContext(SessionLinkContext);
  if (!context) throw new Error("useSessionLink must be used within SessionLinkProvider");
  return context;
}
