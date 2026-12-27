import { tr } from "@/lib/ui-i18n";
import { createEffect, createUniqueId, on, onCleanup } from "solid-js";
import { createRef } from "@/lib/solid-ref";


declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: {
        sitekey: string;
        callback: (token: string) => void;
        "expired-callback": () => void;
        "error-callback": () => void;
        theme?: "light" | "dark" | "auto";
      }) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "0x4AAAAAAFAUaDQvnWWmZ0E1";

export function AuthTurnstile(props: {
  onToken: (token: string | null) => void;
  resetKey: number;
}) {
  const reactId = createUniqueId();
  const containerRef = createRef<HTMLDivElement | null>(null);
  const widgetIdRef = createRef<string | null>(null);
  const appliedResetKeyRef = createRef(props.resetKey);

  createEffect(on([() => props.onToken], () => {
    if (!siteKey) {
      props.onToken(null);
      return;
    }

    let active = true;
    const render = () => {
      if (!active || !containerRef.current || !window.turnstile || widgetIdRef.current) return;
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme: "auto",
        callback: (token) => props.onToken(token),
        "expired-callback": () => props.onToken(null),
        "error-callback": () => props.onToken(null),
      });
    };

    const existing = document.querySelector<HTMLScriptElement>('script[data-kmerhosting-turnstile="true"]');
    if (existing) {
      if (window.turnstile) render();
      else existing.addEventListener("load", render, { once: true });
    } else {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.dataset.kmerhostingTurnstile = "true";
      script.addEventListener("load", render, { once: true });
      document.head.appendChild(script);
    }

    onCleanup(() => {
      active = false;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    });
  }));

  createEffect(on([() => props.onToken, () => props.resetKey], () => {
    if (appliedResetKeyRef.current === props.resetKey) return;
    appliedResetKeyRef.current = props.resetKey;
    if (!siteKey || !window.turnstile || !widgetIdRef.current) return;
    props.onToken(null);
    window.turnstile.reset(widgetIdRef.current);
  }));

  
  return <>{(!siteKey) ? (null) : (<div id={`turnstile-${reactId.replace(/:/g, "")}`} ref={(element) => { containerRef.current = element; }} aria-label={tr("Bot verification")} />)}</>;
}

export const authCaptchaEnabled = Boolean(siteKey);
