import { Checkbox, InlineNotification, Modal } from "@/carbon";
import { createContext, createSignal, Show, useContext, type JSX } from "solid-js";

// Carbon replacement for window.confirm(). Charges and other irreversible actions
// show a warning and can require an explicit "I understand" tick before confirming.
export type ConfirmOptions = {
  title: string;
  body?: JSX.Element;
  /** Amount shown prominently, e.g. "$4.99". */
  amount?: string;
  /** Warning shown above the actions, e.g. what will be charged. */
  warning?: string;
  /** When set, the user must tick this before the confirm button enables. */
  acknowledge?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
};

type Pending = ConfirmOptions & { resolve: (value: boolean) => void };

const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(null);

export function ConfirmProvider(props: { children?: JSX.Element }) {
  const [pending, setPending] = createSignal<Pending | null>(null);
  const [acknowledged, setAcknowledged] = createSignal(false);
  let pendingRef: Pending | null = null;

  const confirm = (options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    pendingRef?.resolve(false);
    const next = { ...options, resolve };
    pendingRef = next;
    setAcknowledged(false);
    setPending(next);
  });

  const finish = (value: boolean) => {
    pendingRef?.resolve(value);
    pendingRef = null;
    setPending(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      {props.children}
      <Modal data-kh-track="confirm_dialog"
        open={Boolean(pending())}
        size="sm"
        danger={pending()?.danger}
        modalHeading={pending()?.title ?? ""}
        primaryButtonText={pending()?.confirmLabel ?? "Confirm"}
        secondaryButtonText={pending()?.cancelLabel ?? "Cancel"}
        primaryButtonDisabled={Boolean(pending()?.acknowledge) && !acknowledged()}
        onRequestSubmit={() => finish(true)}
        onRequestClose={() => finish(false)}
        class="confirm-dialog"
      >
        <Show when={pending()}>
          {(current) => (
            <div class="confirm-dialog__body">
              {current().amount ? <p class="confirm-dialog__amount">{current().amount}</p> : null}
              {current().body ? <div class="confirm-dialog__text">{current().body}</div> : null}
              {current().warning ? <InlineNotification kind="warning" lowContrast hideCloseButton title={current().warning} /> : null}
              {current().acknowledge ? (
                <Checkbox data-kh-track="confirm_provider.acknowledge" id="confirm-dialog-acknowledge" labelText={current().acknowledge} checked={acknowledged()} onChange={(_event, { checked }) => setAcknowledged(checked)} />
              ) : null}
            </div>
          )}
        </Show>
      </Modal>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const context = useContext(ConfirmContext);
  if (!context) throw new Error("useConfirm must be used within ConfirmProvider");
  return context;
}
