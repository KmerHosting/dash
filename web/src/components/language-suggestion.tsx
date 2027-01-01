// Small card at the bottom start corner that offers the languages of the visitor's country
// (same card as web/src/components/language-suggestion.tsx of KmerHosting/website, adapted to
// the dashboard). Shown only to signed-in customers who have not chosen their language, so it
// never appears on the sign-in screens (those have their own language menu).
import { createEffect, createSignal, For, on, onCleanup, onMount, Show } from "solid-js";
import { COMMON_MESSAGES, isRtl, LOCALES, type KmerLocale } from "@/lib/locales";
import { IconButton } from "@/carbon";
import { Close } from "@/carbon/icons";
import { LanguageFlag } from "@/components/language-flag";
import { createRef } from "@/lib/solid-ref";
import {
  dismissLanguageHint,
  fetchVisitorCountry,
  languageHintDismissed,
  languageSuggestionIntro,
  suggestedLocales,
} from "@/lib/language-suggestion";

const ATTENTION_CLASS = "language-suggestion--attention";

// Pulse the card border and glow for 5 seconds (5 cycles of 1 s, see language-suggestion.scss),
// then leave it still. Hover, focus or click stops it at once. No pulse with reduced motion.
function startAttention(card: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => undefined;
  const stop = () => {
    card.classList.remove(ATTENTION_CLASS);
    card.removeEventListener("animationend", stop);
    card.removeEventListener("pointerenter", stop);
    card.removeEventListener("focusin", stop);
    card.removeEventListener("pointerdown", stop);
  };
  card.addEventListener("animationend", stop);
  card.addEventListener("pointerenter", stop);
  card.addEventListener("focusin", stop);
  card.addEventListener("pointerdown", stop);
  const frame = requestAnimationFrame(() => card.classList.add(ATTENTION_CLASS));
  return () => {
    cancelAnimationFrame(frame);
    stop();
  };
}

export function LanguageSuggestionCard(props: {
  /** Current dashboard language. */
  locale: KmerLocale;
  /** The customer already chose a language (account settings or this card). */
  userChose: boolean;
  /** Switch the dashboard and save the profile with source `user`. */
  onChoose: (code: KmerLocale) => void | Promise<void>;
  /** Test hook: skip the /geo.json request. */
  country?: string | null;
}) {
  const [country, setCountry] = createSignal<string | null>(props.country ?? null);
  const [dismissed, setDismissed] = createSignal(languageHintDismissed());
  const cardRef = createRef<HTMLElement>(null);
  let stopAttention: (() => void) | undefined;

  onMount(() => {
    if (props.country === undefined && !dismissed() && !props.userChose) {
      void fetchVisitorCountry().then((value) => setCountry(value));
    }
  });
  onCleanup(() => stopAttention?.());

  const options = () => (dismissed() || props.userChose ? [] : suggestedLocales(country(), props.locale));
  const visible = () => options().length > 0;

  // Start the pulse once, when the card first appears.
  createEffect(on(visible, (show, was) => {
    if (show && !was && cardRef.current) stopAttention = startAttention(cardRef.current);
  }));

  const close = () => {
    dismissLanguageHint();
    setDismissed(true);
  };
  const choose = (code: KmerLocale) => {
    dismissLanguageHint();
    setDismissed(true);
    void props.onChoose(code);
  };
  const intro = () => languageSuggestionIntro(props.locale);

  return (
    <Show when={visible()}>
      <aside
        ref={(element) => { cardRef.current = element; }}
        class="language-suggestion"
        aria-label={intro()}
        dir={isRtl(props.locale) ? "rtl" : "ltr"}
      >
        <p class="language-suggestion__intro">{intro()}</p>
        <ul class="language-suggestion__list">
          <For each={options()}>
            {(code) => {
              const item = () => LOCALES.find((entry) => entry.code === code);
              return (
                <li>
                  <button data-kh-track="language_suggestion.accept" type="button" class="language-suggestion__option" lang={code} dir={isRtl(code) ? "rtl" : "ltr"} onClick={() => choose(code)}>
                    <LanguageFlag emoji={item()?.flag} />
                    <span>{item()?.nativeLabel}</span>
                  </button>
                </li>
              );
            }}
          </For>
        </ul>
        <IconButton data-kh-track="language_suggestion.close" class="language-suggestion__close" size="sm" kind="ghost" label={COMMON_MESSAGES[props.locale].close} align="top-end" onClick={close}>
          <Close size={16} />
        </IconButton>
      </aside>
    </Show>
  );
}
