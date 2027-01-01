// Dashboard-wide search, opened with Ctrl+K / ⌘K or the header search button. It lists pages,
// the customer's services, support requests and common actions; arrow keys move, Enter opens.
import { createSignal, createMemo, createEffect, on, onMount, onCleanup } from "solid-js";
import { createRef } from "@/lib/solid-ref";
import { ComposedModal, ModalBody, Search, Tag } from "@/carbon";
import { ChevronRight } from "@/carbon/icons";
import { currentDashCopy } from "@/lib/dash-i18n";

export type PaletteItem = {
  id: string;
  group: "pages" | "services" | "support" | "actions";
  label: string;
  hint?: string;
  keywords?: string;
  run: () => void;
};

const GROUP_ORDER: PaletteItem["group"][] = ["actions", "services", "support", "pages"];
const MAX_PER_GROUP = 6;

function normalize(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function score(item: PaletteItem, terms: string[]) {
  const label = normalize(item.label);
  const rest = normalize(`${item.hint || ""} ${item.keywords || ""}`);
  let total = 0;
  for (const term of terms) {
    if (label.startsWith(term)) total += 4;
    else if (label.includes(term)) total += 3;
    else if (rest.includes(term)) total += 1;
    else return 0;
  }
  return total;
}

export function createCommandPaletteShortcut(onOpen: () => void) {
  onMount(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpen();
      }
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });
}

export function CommandPalette(props: { open: boolean; items: PaletteItem[]; onClose: () => void; onOpened?: () => void }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const [query, setQuery] = createSignal("");
  const [active, setActive] = createSignal(0);
  const listRef = createRef<HTMLUListElement>(null);

  createEffect(on([() => props.open, () => props.onOpened], () => { if (props.open) props.onOpened?.(); }));

  const results = createMemo(() => {
    const terms = normalize(query()).split(/\s+/).filter(Boolean);
    const scored = props.items
      .map((item) => ({ item, score: terms.length ? score(item, terms) : 1 }))
      .filter((entry) => entry.score > 0);
    // Without a query, show actions and services first; pages stay reachable by typing.
    const groups = GROUP_ORDER.map((group) => ({
      group,
      items: scored.filter((entry) => entry.item.group === group)
        .sort((left, right) => right.score - left.score)
        .slice(0, terms.length ? MAX_PER_GROUP : group === "pages" ? 0 : MAX_PER_GROUP)
        .map((entry) => entry.item),
    })).filter((group) => group.items.length);
    return groups;
  });
  const flat = createMemo(() => results().flatMap((group) => group.items));
  const positions = createMemo(() => new Map(flat().map((item, position) => [item.id, position])));
  const current = () => Math.min(active(), Math.max(0, flat().length - 1));

  createEffect(on([() => current()], () => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${current()}"]`)?.scrollIntoView({ block: "nearest" });
  }));

  const close = () => {
    setQuery("");
    setActive(0);
    props.onClose();
  };
  const choose = (item: PaletteItem | undefined) => {
    if (!item) return;
    close();
    item.run();
  };
  const groupLabel = (): Record<PaletteItem["group"], string> => ({
    pages: ui().searchGroupPages, services: ui().searchGroupServices, support: ui().searchGroupSupport, actions: ui().searchGroupActions,
  });

  return (
    <ComposedModal data-kh-track="command_palette.search_dashboard" open={props.open} onClose={close} size="sm" class="command-palette" aria-label={ui().searchDashboard} preventCloseOnClickOutside={false}>
      <ModalBody class="command-palette__body">
        <Search
          id="command-palette-search"
          size="lg"
          labelText={ui().searchDashboard}
          placeholder={ui().searchDashboardPlaceholder}
          value={query()}
          autocomplete="off"
          data-modal-primary-focus
          role="combobox"
          aria-expanded={flat().length > 0}
          aria-controls="command-palette-results"
          aria-activedescendant={flat().length ? `command-palette-item-${current()}` : undefined}
          onChange={(event) => { setQuery(event.target.value); setActive(0); }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") { event.preventDefault(); setActive((value) => Math.min(flat().length - 1, value + 1)); }
            else if (event.key === "ArrowUp") { event.preventDefault(); setActive((value) => Math.max(0, value - 1)); }
            else if (event.key === "Enter") { event.preventDefault(); choose(flat()[current()]); }
          }}
        />
        {flat().length ? (
          <ul id="command-palette-results" ref={(element) => { listRef.current = element; }} class="command-palette__results" role="listbox" aria-label={ui().searchDashboard}>
            {results().map((group) => (
              <li role="presentation">
                <p class="command-palette__group">{groupLabel()[group.group]}</p>
                <ul role="presentation">
                  {group.items.map((item) => {
                    const position = positions().get(item.id) ?? 0;
                    return (
                      <li data-kh-track="command_palette.choose"
                        id={`command-palette-item-${position}`}
                        data-index={position}
                        role="option"
                        aria-selected={position === current()}
                        class={position === current() ? "command-palette__item is-active" : "command-palette__item"}
                        onMouseMove={() => setActive(position)}
                        onClick={() => choose(item)}
                      >
                        <span class="command-palette__label">{item.label}</span>
                        {item.hint ? <span class="command-palette__hint">{item.hint}</span> : null}
                        {position === current() ? <ChevronRight size={16} aria-hidden="true" /> : null}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        ) : (
          <p class="command-palette__empty">{query() ? ui().searchNoResults : ui().searchStartTyping}</p>
        )}
        <p class="command-palette__keys" aria-hidden="true">
          <Tag size="sm" type="gray">↑</Tag><Tag size="sm" type="gray">↓</Tag> {ui().searchKeysMove}
          <Tag size="sm" type="gray">Enter</Tag> {ui().searchKeysOpen}
          <Tag size="sm" type="gray">Esc</Tag> {ui().searchKeysClose}
        </p>
      </ModalBody>
    </ComposedModal>
  );
}
