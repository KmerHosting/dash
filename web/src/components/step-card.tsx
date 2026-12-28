import { Show, type JSX } from "solid-js";
import { useDashTheme } from "@/components/carbon-theme-provider";

// The pages outside the dashboard where a person answers one question: an invitation, an app that asks
// for access, a payment an app asks for. One centred card, always in the same order: the logo, a mark,
// a title, a sentence, what there is to read, then the buttons (styles/step-card.scss).

export const initial = (text: string) => [...text.trim()][0]?.toUpperCase() ?? "";

export function StepPage(props: { busy?: boolean; wide?: boolean; after?: JSX.Element; children: JSX.Element }) {
  const theme = useDashTheme();
  return (
    <main class="step-page">
      <section class="step-card" classList={{ "step-card--wide": props.wide }} aria-labelledby="step-title" aria-busy={Boolean(props.busy)}>
        <img class="step-card__logo" src={theme.isDark ? "/brand/logo-inline-white.png" : "/brand/logo-inline-blue.png"} alt="KmerHosting" width={539} height={100} />
        {props.children}
      </section>
      {props.after}
    </main>
  );
}

export function StepHead(props: { mark: JSX.Element; title: string; text?: string; children?: JSX.Element }) {
  return (
    <>
      <span class="step-card__mark" aria-hidden="true">{props.mark}</span>
      <h1 id="step-title">{props.title}</h1>
      <Show when={props.text}><p class="step-card__text">{props.text}</p></Show>
      {props.children}
    </>
  );
}

/** Who is signed in now, with a way to change when the page offers one. */
export function StepPerson(props: { email: string; label: string; children?: JSX.Element }) {
  return (
    <div class="step-card__person">
      <span aria-hidden="true">{initial(props.email)}</span>
      <bdi>{props.label}</bdi>
      {props.children}
    </div>
  );
}

/** A warning the person reads before the buttons. */
export function StepNotice(props: { icon: JSX.Element; title?: string; text?: string; error?: boolean; info?: boolean; children?: JSX.Element }) {
  return (
    <div class="step-card__notice" classList={{ "step-card__notice--error": props.error, "step-card__notice--info": props.info }} role={props.error ? "alert" : "note"}>
      <span aria-hidden="true">{props.icon}</span>
      <div>
        <Show when={props.title}><strong>{props.title}</strong></Show>
        <Show when={props.text}><p>{props.text}</p></Show>
        {props.children}
      </div>
    </div>
  );
}
