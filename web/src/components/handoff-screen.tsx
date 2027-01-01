import { type JSX } from "solid-js";
import { Button } from "@/carbon";
import { ErrorFilled } from "@/carbon/icons";
import { useDashTheme } from "@/components/carbon-theme-provider";

type HandoffAction = { label: string; href: string; kind?: "primary" | "tertiary" | "ghost" };

type HandoffScreenProps = {
  /** Short heading: what is happening ("Signing you in") or what went wrong. */
  title: string;
  /** One calm sentence under the heading. */
  text: string;
  /** Live step shown next to the spinner, or the error detail when failed. */
  message?: string;
  failed?: boolean;
  actions?: HandoffAction[];
  children?: JSX.Element;
};

// Temporary full-screen step between two places (provider sign-in, administrator view,
// control panel hand-off). Same look as the platform status screens: brand mark, a soft glow,
// one heading, one line, and either a quiet spinner or the error with a way out.
export function HandoffScreen(props: HandoffScreenProps) {
  const __dashTheme = useDashTheme();
  return (
    <main class="kh-status kh-status--page kh-handoff" aria-labelledby="kh-handoff-title" aria-live="polite" aria-busy={!(props.failed ?? false)}>
      <div class="kh-status__glow" aria-hidden="true" />
      <div class="kh-status__body">
        <a data-kh-track="handoff.kmerhosting" class="kh-status__logo kh-handoff__logo" href="https://kmerhosting.com" target="_blank" rel="noreferrer" aria-label="KmerHosting">
          {/* The stacked mark with the KmerHosting name under it; drawn white in the dark theme. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img class={__dashTheme.isDark ? "kh-handoff__logo-img kh-handoff__logo-img--dark" : "kh-handoff__logo-img"} src="/brand/logo-stacked-blue.png" alt="" width={120} height={98} />
        </a>
        {/* While waiting, only the logo and the spinner with its short line are shown; the title and
            text stay for screen readers. They appear when something went wrong. */}
        <h1 id="kh-handoff-title" class={(props.failed ?? false) ? "kh-status__title" : "cds--visually-hidden"}>{props.title}</h1>
        <p class={(props.failed ?? false) ? "kh-status__text" : "cds--visually-hidden"}>{props.text}</p>
        {(props.failed ?? false) ? (
          <p class="kh-handoff__state kh-handoff__state--error" role="alert">
            <ErrorFilled size={16} aria-hidden="true" />
            <span>{props.message}</span>
          </p>
        ) : (
          <p class="kh-handoff__state">
            <span class="kh-handoff__spinner" aria-hidden="true" />
            <span>{props.message}</span>
          </p>
        )}
        {props.children}
        {(props.actions ?? []).length ? (
          <div class="kh-status__actions">
            {(props.actions ?? []).map((action) => (
              <Button data-kh-track="handoff.button" kind={action.kind ?? "primary"} href={action.href}>{action.label}</Button>
            ))}
          </div>
        ) : null}
      </div>
    </main>
  );
}
