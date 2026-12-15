import { createSignal, Show } from "solid-js";
import { OverflowMenu, OverflowMenuItem } from "@/carbon";
import { Chat, Email, Headset, Phone } from "@/carbon/icons";
import { openLiveChat } from "@/lib/live-chat";
import { tr } from "@/lib/ui-i18n";

export const SUPPORT_EMAIL = "support@kmerhosting.com";
export const SUPPORT_WHATSAPP_DISPLAY = "+237 694 19 34 93";
export const SUPPORT_WHATSAPP_URL = "https://wa.me/237694193493";

// Support icon of the sign-in screens: one headset button whose menu lists the three ways to
// reach KmerHosting (email, live chat, WhatsApp). Same menu pattern as the language menu.
export function AuthSupportMenu(props: { label: string; liveChat: string; liveChatFailed: string; class?: string; flipped?: boolean }) {
  const [error, setError] = createSignal(false);
  const row = (Icon: typeof Email, title: string, detail?: string) => (
    <span class="kh-support-row">
      <Icon size={16} aria-hidden="true" class="kh-support-icon" />
      <span class="kh-support-names">
        <span class="kh-support-title">{title}</span>
        {detail ? <span class="kh-support-detail">{detail}</span> : null}
      </span>
    </span>
  );
  return (
    <span class={["kh-auth-support", props.class].filter(Boolean).join(" ")}>
      <OverflowMenu
        flipped={props.flipped}
        class="account-auth-support-trigger"
        aria-label={props.label}
        iconDescription={props.label}
        menuOptionsClass="kh-support-options"
        renderIcon={Headset}
        size="sm"
        onOpen={() => setError(false)}
      >
        <OverflowMenuItem href={`mailto:${SUPPORT_EMAIL}`} itemText={row(Email, tr("Email"), SUPPORT_EMAIL)} />
        <OverflowMenuItem
          itemText={row(Chat, props.liveChat)}
          onClick={() => openLiveChat({ onError: () => setError(true) })}
        />
        <OverflowMenuItem
          itemText={row(Phone, "WhatsApp", SUPPORT_WHATSAPP_DISPLAY)}
          onClick={() => { window.open(SUPPORT_WHATSAPP_URL, "_blank", "noopener,noreferrer"); }}
        />
      </OverflowMenu>
      <Show when={error()}>
        <span class="kh-support-error" role="alert">{props.liveChatFailed}</span>
      </Show>
    </span>
  );
}
