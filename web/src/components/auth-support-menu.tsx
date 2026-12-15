import { createSignal, Show } from "solid-js";
import { Portal } from "solid-js/web";
import { ComposedModal, IconButton, ModalBody, ModalHeader } from "@/carbon";
import { ChevronRight, Chat, Email, Headset, Launch, Phone } from "@/carbon/icons";
import { openLiveChat } from "@/lib/live-chat";
import { tr } from "@/lib/ui-i18n";

export const SUPPORT_EMAIL = "support@kmerhosting.com";
export const SUPPORT_WHATSAPP_DISPLAY = "+237 694 19 34 93";
export const SUPPORT_WHATSAPP_URL = "https://wa.me/237694193493";

// Support icon of the sign-in screens: one headset button that opens a small centred dialog
// with the three ways to reach KmerHosting (email, live chat, WhatsApp).
export function AuthSupportMenu(props: { label: string; liveChat: string; liveChatFailed: string; closeLabel: string; class?: string }) {
  const [open, setOpen] = createSignal(false);
  const [error, setError] = createSignal(false);
  const close = () => setOpen(false);
  const body = (Icon: typeof Email, title: string, detail: string | undefined, End: typeof Email) => (
    <>
      <Icon size={20} aria-hidden="true" class="kh-support-icon" />
      <span class="kh-support-names">
        <span class="kh-support-title">{title}</span>
        {detail ? <span class="kh-support-detail">{detail}</span> : null}
      </span>
      <End size={16} aria-hidden="true" class="kh-support-end" />
    </>
  );
  return (
    <span class={["kh-auth-support", props.class].filter(Boolean).join(" ")}>
      <IconButton
        kind="ghost"
        size="sm"
        class="account-auth-support-trigger"
        label={props.label}
        aria-haspopup="dialog"
        onClick={() => { setError(false); setOpen(true); }}
      >
        <Headset size={16} aria-hidden="true" />
      </IconButton>
      <Show when={error()}>
        <span class="kh-support-error" role="alert">{props.liveChatFailed}</span>
      </Show>
      <Portal>
      <ComposedModal open={open()} size="xs" onClose={close} class="kh-support-dialog" selectorPrimaryFocus=".kh-support-row">
        <ModalHeader title={props.label} iconDescription={props.closeLabel} />
        <ModalBody>
          <ul class="kh-support-list">
            <li>
              <a class="kh-support-row" href={`mailto:${SUPPORT_EMAIL}`} onClick={close}>
                {body(Email, tr("Email"), SUPPORT_EMAIL, Launch)}
              </a>
            </li>
            <li>
              <button
                type="button"
                class="kh-support-row"
                onClick={() => { close(); openLiveChat({ onError: () => setError(true) }); }}
              >
                {body(Chat, props.liveChat, undefined, ChevronRight)}
              </button>
            </li>
            <li>
              <a class="kh-support-row" href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer" onClick={close}>
                {body(Phone, "WhatsApp", SUPPORT_WHATSAPP_DISPLAY, Launch)}
              </a>
            </li>
          </ul>
        </ModalBody>
      </ComposedModal>
      </Portal>
    </span>
  );
}
