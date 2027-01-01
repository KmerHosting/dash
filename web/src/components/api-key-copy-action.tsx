import { Show, createSignal, onMount, onCleanup } from "solid-js";
import { Button } from "@/carbon";
import { Checkmark, Copy } from "@/carbon/icons";
import { Portal } from "solid-js/web";
import { currentDashCopy } from "@/lib/dash-i18n";

export function ApiKeyCopyAction() {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const [footer, setFooter] = createSignal<HTMLElement | null>(null);
  const [copied, setCopied] = createSignal(false);

  onMount(() => {
    const syncTarget = () => {
      const input = document.querySelector<HTMLInputElement>("#created-api-key");
      const nextFooter = input
        ?.closest(".cds--modal-container")
        ?.querySelector<HTMLElement>(".cds--modal-footer") ?? null;

      setFooter((current) => current === nextFooter ? current : nextFooter);
      if (!nextFooter) setCopied(false);
    };

    syncTarget();
    const observer = new MutationObserver(syncTarget);
    observer.observe(document.body, { childList: true, subtree: true });
    onCleanup(() => observer.disconnect());
  });

  

  const copyApiKey = async () => {
    const input = document.querySelector<HTMLInputElement>("#created-api-key");
    const secret = input?.value;
    if (!secret) return;

    await navigator.clipboard.writeText(secret);
    setCopied(true);
  };

  return (
    <Show when={footer()} keyed>
      {(mount) => <Portal mount={mount}>{<Button data-kh-notrack
      renderIcon={copied() ? Checkmark : Copy}
      onClick={() => void copyApiKey()}
    >
      {copied() ? ui().copied : ui().copyApiKey}
    </Button>}</Portal>}
    </Show>
  );
}
