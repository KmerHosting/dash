import { createSignal, Show } from "solid-js";
import { Portal } from "solid-js/web";
import { Button, ComposedModal, IconButton, ModalBody, ModalHeader } from "@/carbon";
import { ChevronRight, Chat, Email, Headset, Launch, Phone } from "@/carbon/icons";
import { openLiveChat } from "@/lib/live-chat";
import { statusSupportCopy } from "@/lib/status-support";
import { tr } from "@/lib/ui-i18n";

export const SUPPORT_EMAIL = "support@kmerhosting.com";
export const SUPPORT_WHATSAPP_DISPLAY = "+237 694 19 34 93";
export const SUPPORT_WHATSAPP_URL = "https://wa.me/237694193493";

// Small centred dialog with the three ways to reach KmerHosting (email, live chat, WhatsApp).
// Opened from the sign-in screens and from the status screens (404, 403, 503).
export function SupportDialog(props: { open: boolean; label: string; liveChat: string; closeLabel: string; onClose: () => void; onLiveChatError: () => void }) {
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
    <Portal>
    <ComposedModal data-kh-track="support_dialog" open={props.open} size="xs" onClose={props.onClose} class="kh-support-dialog" selectorPrimaryFocus=".kh-support-row">
      <ModalHeader title={props.label} iconDescription={props.closeLabel} />
      <ModalBody>
        <ul class="kh-support-list">
          <li>
            <a data-kh-track="support_dialog.email" class="kh-support-row" href={`mailto:${SUPPORT_EMAIL}`} onClick={props.onClose}>
              {body(Email, tr("Email"), SUPPORT_EMAIL, Launch)}
            </a>
          </li>
          <li>
            <button data-kh-track="support_dialog.live_chat"
              type="button"
              class="kh-support-row"
              onClick={() => { props.onClose(); openLiveChat({ onError: props.onLiveChatError }); }}
            >
              {body(Chat, props.liveChat, undefined, ChevronRight)}
            </button>
          </li>
          <li>
            <a data-kh-track="support_dialog.whatsapp" class="kh-support-row" href={SUPPORT_WHATSAPP_URL} target="_blank" rel="noopener noreferrer" onClick={props.onClose}>
              {body(Phone, "WhatsApp", SUPPORT_WHATSAPP_DISPLAY, Launch)}
            </a>
          </li>
        </ul>
      </ModalBody>
    </ComposedModal>
    </Portal>
  );
}

// Support icon of the sign-in screens: one headset button that opens the support dialog.
export function AuthSupportMenu(props: { label: string; liveChat: string; liveChatFailed: string; closeLabel: string; class?: string }) {
  const [open, setOpen] = createSignal(false);
  const [error, setError] = createSignal(false);
  const close = () => setOpen(false);
  return (
    <span class={["kh-auth-support", props.class].filter(Boolean).join(" ")}>
      <IconButton data-kh-track="auth.support"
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
      <SupportDialog open={open()} label={props.label} liveChat={props.liveChat} closeLabel={props.closeLabel} onClose={close} onLiveChatError={() => setError(true)} />
    </span>
  );
}

// "Contact support" button of the status screens.
export function StatusSupportButton(props: { label: string; locale: string }) {
  const [open, setOpen] = createSignal(false);
  const [error, setError] = createSignal(false);
  const copy = () => statusSupportCopy(props.locale);
  return (
    <>
      <Button data-kh-track="status.support" kind="tertiary" renderIcon={Headset} aria-haspopup="dialog" onClick={() => { setError(false); setOpen(true); }}>{props.label}</Button>
      <Show when={error()}>
        <span class="kh-support-error" role="alert">{copy().liveChatFailed}</span>
      </Show>
      <SupportDialog open={open()} label={props.label} liveChat={copy().liveChat} closeLabel={copy().close} onClose={() => setOpen(false)} onLiveChatError={() => setError(true)} />
    </>
  );
}
