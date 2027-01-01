import { createSignal, onCleanup, onMount } from "solid-js";
import { IconButton } from "@/carbon";
import { Download, MagicWand } from "@/carbon/icons";
import { generateStrongPassword, passwordGeneratorCopy } from "@/components/password-generator";
import { authCopy } from "@/lib/auth-i18n";
import { authExtraCopy } from "@/lib/auth-extra-i18n";
import { currentDashCopy } from "@/lib/dash-i18n";
import { useNotifications } from "@/lib/notifications";
import { saveBlob } from "@/lib/save-blob";

const siteAddress = "https://dash.kmerhosting.com";
const noticeId = "new-password";

/**
 * Generate and download buttons shown inside the "password" field of the sign-up and reset forms.
 * The fields are read from the form itself (names "password", "confirmPassword" and "email").
 * The password stays in the browser: it goes to the clipboard or to a file, never to a request.
 */
export function NewPasswordActions(props: { disabled?: boolean }) {
  const locale = () => currentDashCopy().locale;
  const extra = () => authExtraCopy(locale());
  const { notify } = useNotifications();
  const [filled, setFilled] = createSignal(false);
  let marker: HTMLSpanElement | undefined;

  const field = (name: string) => marker?.closest("form")?.querySelector<HTMLInputElement>(`input[name="${name}"]`) ?? null;

  onMount(() => {
    const form = marker?.closest("form");
    const update = () => setFilled(Boolean(field("password")?.value));
    update();
    form?.addEventListener("input", update);
    onCleanup(() => form?.removeEventListener("input", update));
  });

  const generate = async () => {
    const password = generateStrongPassword();
    for (const name of ["password", "confirmPassword"]) {
      const input = field(name);
      if (!input) continue;
      input.value = password;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    try {
      await navigator.clipboard.writeText(password);
      notify({ id: noticeId, kind: "success", title: passwordGeneratorCopy(locale()).done });
    } catch {
      notify({ id: noticeId, kind: "warning", title: extra().passwordNotCopied });
    }
  };

  const download = () => {
    const password = field("password")?.value;
    if (!password) return;
    const email = field("email")?.value.trim();
    const lines = [
      `KmerHosting: ${siteAddress}`,
      ...(email ? [`${authCopy(locale()).emailAddress}: ${email}`] : []),
      `${authCopy(locale()).password}: ${password}`,
    ];
    saveBlob(new Blob([`${lines.join("\r\n")}\r\n`], { type: "text/plain;charset=utf-8" }), "kmerhosting-password.txt");
    notify({ id: noticeId, kind: "success", title: extra().passwordDownloaded, subtitle: extra().passwordKeepFile });
  };

  return (
    <>
      <span ref={marker} hidden />
      <IconButton data-kh-notrack type="button" kind="ghost" size="sm" align="bottom-end" label={passwordGeneratorCopy(locale()).label} disabled={props.disabled} onClick={() => void generate()}>
        <MagicWand />
      </IconButton>
      <IconButton data-kh-notrack type="button" kind="ghost" size="sm" align="bottom-end" label={extra().downloadPassword} disabled={props.disabled || !filled()} onClick={download}>
        <Download />
      </IconButton>
    </>
  );
}
