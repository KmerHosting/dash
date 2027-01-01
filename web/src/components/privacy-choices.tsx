import { createEffect, createSignal, For, on, onCleanup, Show } from "solid-js";
import { Portal } from "solid-js/web";
import { Button, ComposedModal, IconButton, InlineNotification, Link, ModalBody, ModalFooter, ModalHeader, Toggle } from "@/carbon";
import { Close } from "@/carbon/icons";
import { privacySignal, saveConsent, type ConsentCategory } from "@/lib/consent";
import { allowChat, onChatQuestion, type LiveChatHandlers } from "@/lib/live-chat";
import { cardClosed, choice, closeCard, closePreferences, openPreferences, preferencesOpen } from "@/lib/privacy";
import { tr } from "@/lib/ui-i18n";
import { WEBSITE } from "@/lib/usage";

// Every button here is left out of the statistics: a refusal is never counted.

const ALL: readonly ConsentCategory[] = ["a", "i", "c", "m"];
const CATEGORIES: ReadonlyArray<{ id: ConsentCategory; title: () => string; text: () => string }> = [
  { id: "a", title: () => tr("Audience measurement"), text: () => tr("We count the pages viewed, the buttons used and where visits come from. Provider: KmerHosting. A random key stays in this tab and expires after 30 minutes without activity. Daily totals are kept for 13 months. These statistics contain no IP address and no account.") },
  { id: "i", title: () => tr("Interactions"), text: () => tr("On public pages, your device adds up which areas are hovered over and how far the page is scrolled, then sends the totals. We never record your screen, your keystrokes or what you type in forms. Provider: KmerHosting. Daily totals are kept for 13 months.") },
  { id: "c", title: () => tr("Live chat"), text: () => tr("Loads the chat of our provider Brevo, which receives your IP address, details of your browser, the page you are on and the messages you write. You can open a ticket without it.") },
  { id: "m", title: () => tr("Affiliation"), text: () => tr("If you arrive through a partner's link, its code is kept for up to 60 days so that the partner is credited. Provider: KmerHosting.") },
];

function CookiePolicyLink() {
  return <Link data-kh-notrack inline href={`${WEBSITE}/cookies`} target="_blank" rel="noopener">{tr("Cookie Policy")}</Link>;
}

/** The question of the home page, until there is an answer. It never covers the page or blocks it. */
export function PrivacyCard() {
  const [failed, setFailed] = createSignal(false);
  const [saving, setSaving] = createSignal(false);
  const save = async (categories: readonly ConsentCategory[]) => {
    setSaving(true);
    setFailed(!(await saveConsent(categories)));
    setSaving(false);
  };
  return (
    <Show when={choice().known && !choice().decided && !cardClosed() && !preferencesOpen()}>
      <section class="privacy-card" aria-labelledby="privacy-card-title" data-kh-notrack>
        <div class="privacy-card__head">
          <h2 id="privacy-card-title">{tr("Your privacy choices")}</h2>
          <IconButton kind="ghost" size="sm" label={tr("Close without accepting")} align="top-end" onClick={closeCard}><Close size={16} /></IconButton>
        </div>
        <p>{tr("We use essential cookies to run and secure KmerHosting. With your permission, we can also measure visits and interactions, enable live chat and credit the partner who sent you. You can decline all optional cookies or choose which ones to allow.")} <CookiePolicyLink /></p>
        <Show when={failed()}><p class="privacy-card__error" role="alert">{tr("Your choice could not be saved. Please try again.")}</p></Show>
        <div class="privacy-card__actions">
          <Button size="sm" kind="tertiary" disabled={saving()} onClick={() => void save(ALL)}>{tr("Accept all")}</Button>
          <Button size="sm" kind="tertiary" disabled={saving()} onClick={() => void save([])}>{tr("Reject all")}</Button>
          <Button size="sm" kind="ghost" class="privacy-card__manage" onClick={openPreferences}>{tr("Manage preferences")}</Button>
        </div>
      </section>
    </Show>
  );
}

function Preferences() {
  const [wanted, setWanted] = createSignal<readonly ConsentCategory[]>([]);
  const [failed, setFailed] = createSignal(false);
  const [saving, setSaving] = createSignal(false);
  // Only what was really accepted is on: nothing is suggested.
  createEffect(on(preferencesOpen, (open) => {
    if (!open) return;
    setFailed(false);
    setWanted(choice().categories);
  }));
  const save = async (categories: readonly ConsentCategory[]) => {
    setSaving(true);
    const saved = await saveConsent(categories);
    setSaving(false);
    setFailed(!saved);
    if (saved) closePreferences();
  };
  return (
    <ComposedModal open={preferencesOpen()} size="sm" onClose={closePreferences} data-kh-notrack aria-label={tr("Your privacy choices")}>
      <ModalHeader title={tr("Your privacy choices")} iconDescription={tr("Close")} />
      <ModalBody class="privacy-choices">
        <p>{tr("Each option is separate and stays off until you turn it on. Your choice is kept in this browser for 180 days, and you can change it at any time.")} <CookiePolicyLink /></p>
        <ul class="privacy-choices__list">
          <li>
            <div class="privacy-choices__text">
              <h3>{tr("Strictly necessary")}</h3>
              <p>{tr("Sign-in, security, language, theme, your order and this choice. Provider: KmerHosting.")}</p>
            </div>
            <span class="privacy-choices__always">{tr("Always on")}</span>
          </li>
          <For each={CATEGORIES}>
            {(category) => {
              const blocked = () => category.id === "m" && privacySignal();
              return (
                <li>
                  <div class="privacy-choices__text">
                    <h3 id={`privacy-${category.id}-title`}>{category.title()}</h3>
                    <p>{category.text()}</p>
                    <Show when={blocked()}><p>{tr("Your browser sends a Global Privacy Control signal: this option stays off.")}</p></Show>
                  </div>
                  <Toggle
                    id={`privacy-${category.id}`}
                    size="sm"
                    hideLabel
                    labelA=""
                    labelB=""
                    aria-labelledby={`privacy-${category.id}-title`}
                    toggled={wanted().includes(category.id)}
                    disabled={blocked() || saving()}
                    onToggle={(on) => setWanted(on ? [...wanted(), category.id] : wanted().filter((id) => id !== category.id))}
                  />
                </li>
              );
            }}
          </For>
        </ul>
        <Show when={failed()}>
          <InlineNotification kind="error" lowContrast hideCloseButton role="alert" title={tr("Your choice could not be saved. Please try again.")} />
        </Show>
      </ModalBody>
      <ModalFooter class="privacy-choices__actions">
        <Button kind="secondary" disabled={saving()} onClick={() => void save([])}>{tr("Reject all")}</Button>
        <Button kind="secondary" disabled={saving()} onClick={() => void save(ALL)}>{tr("Accept all")}</Button>
        <Button disabled={saving()} onClick={() => void save(wanted())}>{tr("Save my choices")}</Button>
      </ModalFooter>
    </ComposedModal>
  );
}

function ChatQuestion() {
  const [handlers, setHandlers] = createSignal<LiveChatHandlers | null>(null);
  const [failed, setFailed] = createSignal(false);
  const [saving, setSaving] = createSignal(false);
  const close = () => setHandlers(null);
  onCleanup(onChatQuestion((next) => { setFailed(false); setHandlers(next); }));
  const start = async () => {
    const asked = handlers();
    if (!asked) return;
    setSaving(true);
    const started = await allowChat(choice().categories, asked);
    setSaving(false);
    setFailed(!started);
    if (started) close();
  };
  const ticket = () => {
    const open = handlers()?.onTicket;
    close();
    if (open) open();
    else window.location.assign(`${WEBSITE}/support`);
  };
  return (
    <ComposedModal open={Boolean(handlers())} size="xs" onClose={close} data-kh-notrack aria-label={tr("Start the live chat?")}>
      <ModalHeader title={tr("Start the live chat?")} iconDescription={tr("Close")} />
      <ModalBody>
        <p>{tr("The chat is provided by Brevo. Starting it allows this service only: your other choices do not change.")}</p>
        <Show when={failed()}><p class="privacy-card__error" role="alert">{tr("Your choice could not be saved. Please try again.")}</p></Show>
      </ModalBody>
      <ModalFooter>
        <Button kind="secondary" onClick={ticket}>{tr("Open a ticket")}</Button>
        <Button disabled={saving()} onClick={() => void start()}>{tr("Start the chat")}</Button>
      </ModalFooter>
    </ComposedModal>
  );
}

/** The dialogs, once for the whole app. */
export function PrivacyCenter() {
  return (
    <Portal>
      <Preferences />
      <ChatQuestion />
    </Portal>
  );
}

/** "Manage cookies" of the sign-in screens, the order pages and the menus. */
export function ManageCookiesButton(props: { class?: string }) {
  return <button type="button" class={`manage-cookies ${props.class ?? ""}`.trim()} data-kh-notrack onClick={openPreferences}>{tr("Manage cookies")}</button>;
}

/** What is allowed now, in words, for the account settings. */
export function allowedList(): string {
  const names = CATEGORIES.filter((category) => choice().categories.includes(category.id)).map((category) => category.title());
  return names.length ? tr("Allowed now: {v0}", { v0: names.join(", ") }) : tr("Everything optional is off.");
}
