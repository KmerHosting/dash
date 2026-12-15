import { createContext, createEffect, createSignal, For, on, useContext, type Accessor, type JSX } from "solid-js";
import { ToastNotification } from "@/carbon";

// Transient feedback ("Email copied", "Unable to load invoices", …) shows as a Carbon
// toast in the top-right corner instead of a card pushed into the page, the same
// pattern as wFileManager. Empty states, form validation and persistent warnings
// stay inline next to what they describe.

export type NoticeKind = "error" | "info" | "success" | "warning";

export type NoticeInput = {
  id?: string;
  kind: NoticeKind;
  title: string;
  subtitle?: string;
  timeout?: number;
};

type Notice = Required<Pick<NoticeInput, "id" | "kind" | "title">> & Pick<NoticeInput, "subtitle" | "timeout"> & { revision: number };

type NotificationContextValue = {
  notify: (notice: NoticeInput) => string;
  dismiss: (id: string) => void;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

// Errors stay a little longer than confirmations so there is time to read them.
const defaultTimeout = (kind: NoticeKind) => (kind === "error" || kind === "warning" ? 8000 : 5000);

export function NotificationProvider(props: { children?: JSX.Element }) {
  let sequence = 0;
  let revision = 0;
  const [notices, setNotices] = createSignal<Notice[]>([]);

  const dismiss = (id: string) => {
    setNotices((current) => current.filter((notice) => notice.id !== id));
  };

  const notify = (input: NoticeInput) => {
    const id = input.id ?? `dash-notice-${++sequence}`;
    const next: Notice = {
      id,
      kind: input.kind,
      title: input.title,
      subtitle: input.subtitle,
      timeout: input.timeout ?? defaultTimeout(input.kind),
      revision: ++revision,
    };
    setNotices((current) => {
      const index = current.findIndex((notice) => notice.id === id);
      // Keep at most four on screen; the oldest goes first.
      if (index === -1) return [...current, next].slice(-4);
      const copy = [...current];
      copy[index] = next;
      return copy;
    });
    return id;
  };

  return (
    <NotificationContext.Provider value={{ notify, dismiss }}>
      {props.children}
      <div class="dash-toast-region" aria-live="polite" aria-relevant="additions text">
        <For each={notices()}>
          {(notice) => (
            <ToastNotification
              kind={notice.kind}
              lowContrast
              role={notice.kind === "error" ? "alert" : "status"}
              title={notice.title}
              subtitle={notice.subtitle}
              timeout={notice.timeout}
              aria-label={`Close ${notice.title} notification`}
              onClose={() => dismiss(notice.id)}
            />
          )}
        </For>
      </div>
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) throw new Error("useNotifications must be used within NotificationProvider");
  return context;
}

// Show a toast whenever `value` becomes non-empty, then clear it so the same
// message can pop up again next time.
export function createToastWhen(value: Accessor<string | null | undefined>, build: (value: string) => NoticeInput, clear: () => void) {
  const { notify } = useNotifications();
  createEffect(on(value, (current) => {
    if (!current) return;
    notify(build(current));
    clear();
  }));
}

// Same for notices kept as objects. A notice that carries an inline follow-up
// (e.g. a recharge link) is left in state so the caller can keep rendering it.
export function createNoticeToast<T extends NoticeInput & { showRecharge?: boolean }>(notice: Accessor<T | null>, clear: () => void) {
  const { notify } = useNotifications();
  createEffect(on(notice, (current) => {
    if (!current) return;
    notify({ kind: current.kind, title: current.title, subtitle: current.subtitle });
    if (!current.showRecharge) clear();
  }));
}

// Show a toast each time `value` changes to a new non-empty value, without clearing
// it. Use this when the value also drives the page (e.g. an error that disables a form).
export function createToastOnChange(value: Accessor<string | null | undefined>, build: (value: string) => NoticeInput) {
  const { notify } = useNotifications();
  createEffect(on(value, (current) => {
    if (current) notify(build(current));
  }));
}
