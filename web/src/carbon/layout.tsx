import { tr } from "@/lib/ui-i18n";
import { createContext, createEffect, createSignal, For, on, onCleanup, onMount, Show, splitProps, useContext, type JSX } from 'solid-js';
import { Dynamic, Portal } from 'solid-js/web';
import { CopyButton, IconButton } from './button';
import type { CarbonIcon } from './icon';
import { CheckmarkFilled, ChevronLeft, ChevronRight, Close, ErrorFilled, OverflowMenuVertical } from './icons';
import { cx, LayerContext, layerLevels, uid, useLayerLevel, tracked } from './util';

type DivProps = JSX.HTMLAttributes<HTMLDivElement>;

/* ---------- Grid ---------- */

type Span = number | string | boolean | { span?: number | string; offset?: number; start?: number; end?: number };
const breakpointNames = ['sm', 'md', 'lg', 'xlg', 'max'] as const;

function spanClasses(values: Array<Span | undefined>) {
  const out: string[] = [];
  values.forEach((value, index) => {
    if (value === undefined || value === null) return;
    const name = breakpointNames[index];
    if (value === true) out.push(`cds--${name}:col-span-auto`);
    else if (typeof value === 'string') out.push(`cds--${name}:col-span-${value.replace('%', '')}`);
    else if (typeof value === 'number') out.push(`cds--${name}:col-span-${value}`);
    else if (typeof value === 'object') {
      if (typeof value.offset === 'number') out.push(`cds--${name}:col-start-${value.offset > 0 ? value.offset + 1 : 'auto'}`);
      if (typeof value.start === 'number') out.push(`cds--${name}:col-start-${value.start || 'auto'}`);
      if (typeof value.end === 'number') out.push(`cds--${name}:col-end-${value.end}`);
      if (typeof value.span === 'number') out.push(`cds--${name}:col-span-${value.span}`);
      else if (typeof value.span === 'string') out.push(`cds--${name}:col-span-${value.span.slice(0, -1)}`);
    }
  });
  return out.join(' ');
}

export function Grid(props: DivProps & { condensed?: boolean; narrow?: boolean; fullWidth?: boolean; align?: 'start' | 'center' | 'end' }) {
  const [local, rest] = splitProps(props, ['class', 'condensed', 'narrow', 'fullWidth', 'align', 'children']);
  return (
    <div
      {...rest}
      class={cx(local.class, 'cds--css-grid', {
        'cds--css-grid--condensed': !local.narrow && local.condensed,
        'cds--css-grid--narrow': local.narrow,
        'cds--css-grid--full-width': local.fullWidth,
        'cds--css-grid--start': local.align === 'start',
        'cds--css-grid--end': local.align === 'end',
      })}
    >
      {local.children}
    </div>
  );
}

export function Column(props: DivProps & { sm?: Span; md?: Span; lg?: Span; xlg?: Span; max?: Span }) {
  const [local, rest] = splitProps(props, ['class', 'sm', 'md', 'lg', 'xlg', 'max', 'children']);
  return (
    <div {...rest} class={cx(local.class, spanClasses([local.sm, local.md, local.lg, local.xlg, local.max]), 'cds--css-grid-column')}>
      {local.children}
    </div>
  );
}

/** Carbon Layer: sets `cds--layer-<level>` and raises the level for its children. */
export function Layer(props: DivProps & { level?: number; withBackground?: boolean }) {
  const [local, rest] = splitProps(props, ['class', 'level', 'withBackground', 'children']);
  const context = useLayerLevel();
  const level = () => local.level ?? context;
  return (
    <div {...rest} class={cx(`cds--layer-${layerLevels[level()]}`, { 'cds--layer__with-background': local.withBackground }, local.class)}>
      <LayerContext.Provider value={Math.min(2, Math.max(0, level() + 1))}>{local.children}</LayerContext.Provider>
    </div>
  );
}

/** Carbon Content: the `<main>` of the UI shell. */
export function Content(props: JSX.HTMLAttributes<HTMLElement>) {
  const [local, rest] = splitProps(props, ['class', 'children']);
  return (
    <main {...rest} class={cx('cds--content', local.class)}>
      {local.children}
    </main>
  );
}

/* ---------- Tiles ---------- */

export function Tile(props: DivProps & { light?: boolean }) {
  const [local, rest] = splitProps(props, ['class', 'light', 'children']);
  return (
    <div {...rest} class={cx('cds--tile', { 'cds--tile--light': local.light }, local.class)}>
      {local.children}
    </div>
  );
}

export function ClickableTile(
  props: Omit<JSX.AnchorHTMLAttributes<HTMLAnchorElement>, 'onClick'> & {
    href?: string;
    disabled?: boolean;
    clicked?: boolean;
    light?: boolean;
    renderIcon?: CarbonIcon;
    onClick?: (event: MouseEvent | KeyboardEvent) => void;
  },
) {
  const [local, rest] = splitProps(props, ['class', 'href', 'disabled', 'clicked', 'light', 'renderIcon', 'onClick', 'onKeyDown', 'children']);
  return (
    <a
      {...rest}
      class={cx('cds--link', 'cds--tile', 'cds--tile--clickable', { 'cds--tile--is-clicked': local.clicked, 'cds--tile--light': local.light, 'cds--link--disabled': local.disabled }, local.class)}
      href={local.disabled ? undefined : local.href}
      role={local.disabled ? 'link' : undefined}
      aria-disabled={local.disabled ? true : undefined}
      tabIndex={!local.href && !local.disabled ? 0 : undefined}
      onClick={(event) => {
        if (local.disabled) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        local.onClick?.(event);
      }}
      onKeyDown={(event) => {
        if (!local.href && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          if (!local.disabled) local.onClick?.(event);
        }
        if (typeof local.onKeyDown === 'function') (local.onKeyDown as (event: KeyboardEvent) => void)(event);
      }}
    >
      {local.children}
      <Show when={local.renderIcon}>{(icon) => <Dynamic component={icon()} class="cds--tile--icon" aria-hidden="true" />}</Show>
    </a>
  );
}

type TileGroupContextValue = { name: () => string | undefined; selected: () => string | number | undefined; select: (value: string | number, name: string | undefined, event: Event) => void; required: () => boolean | undefined };
const TileGroupContext = createContext<TileGroupContextValue>();

export function TileGroup(props: {
  class?: string;
  legend?: JSX.Element;
  name?: string;
  disabled?: boolean;
  required?: boolean;
  valueSelected?: string | number;
  defaultSelected?: string | number;
  onChange?: (value: string | number, name: string, event: Event) => void;
  children?: JSX.Element;
}) {
  const [internal, setInternal] = createSignal(props.valueSelected ?? props.defaultSelected);
  const selected = () => (props.valueSelected !== undefined ? props.valueSelected : internal());
  return (
    <fieldset class={props.class ?? 'cds--tile-group'} disabled={props.disabled}>
      <Show when={props.legend}>
        <legend class="cds--label">{props.legend}</legend>
      </Show>
      <div>
        <TileGroupContext.Provider
          value={{
            name: () => props.name,
            required: () => props.required,
            selected,
            select: (value, name, event) => {
              if (value === selected()) return;
              setInternal(value);
              props.onChange?.(value, name ?? '', event);
            },
          }}
        >
          {props.children}
        </TileGroupContext.Provider>
      </div>
    </fieldset>
  );
}

export function RadioTile(props: {
  id?: string;
  class?: string;
  value: string | number;
  name?: string;
  checked?: boolean;
  disabled?: boolean;
  light?: boolean;
  required?: boolean;
  tabIndex?: number;
  onChange?: (value: string | number, name: string | undefined, event: Event) => void;
  children?: JSX.Element;
}) {
  const group = useContext(TileGroupContext);
  const inputId = props.id ?? uid('radio-tile');
  const checked = () => (group ? group.selected() === props.value : Boolean(props.checked));
  const name = () => (group ? group.name() : props.name);
  const change = (event: Event) => {
    if (group) group.select(props.value, name(), event);
    props.onChange?.(props.value, name(), event);
  };
  return (
    <div>
      <input
        {...tracked(props)}
        checked={checked()}
        class="cds--tile-input"
        disabled={props.disabled}
        id={inputId}
        name={name()}
        onChange={(event) => !props.disabled && change(event)}
        onKeyDown={(event) => {
          if (!props.disabled && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            change(event);
          }
        }}
        tabIndex={!props.disabled ? (props.tabIndex ?? 0) : undefined}
        type="radio"
        value={props.value}
        required={group ? group.required() : props.required}
      />
      <label
        for={inputId}
        class={cx(props.class, 'cds--tile', 'cds--tile--selectable', 'cds--tile--radio', {
          'cds--tile--is-selected': checked(),
          'cds--tile--light': props.light,
          'cds--tile--disabled': props.disabled,
        })}
      >
        <span class="cds--tile__checkmark">
          <CheckmarkFilled />
        </span>
        <span class="cds--tile-content">{props.children}</span>
      </label>
    </div>
  );
}

/* ---------- Tags, links, loading ---------- */

export type TagType = 'red' | 'magenta' | 'purple' | 'blue' | 'cyan' | 'teal' | 'green' | 'gray' | 'cool-gray' | 'warm-gray' | 'high-contrast' | 'outline';

export function Tag(
  props: Omit<JSX.HTMLAttributes<HTMLElement>, 'onClick'> & {
    type?: TagType;
    size?: 'sm' | 'md' | 'lg';
    disabled?: boolean;
    renderIcon?: CarbonIcon;
    onClick?: (event: MouseEvent) => void;
    title?: string;
  },
) {
  const [local, rest] = splitProps(props, ['class', 'type', 'size', 'disabled', 'renderIcon', 'children', 'onClick', 'title']);
  const classes = () =>
    cx('cds--tag', local.class, {
      'cds--tag--disabled': local.disabled,
      [`cds--tag--${local.size}`]: Boolean(local.size),
      [`cds--layout--size-${local.size}`]: Boolean(local.size),
      [`cds--tag--${local.type}`]: Boolean(local.type),
    });
  const body = () => (
    <>
      <Show when={local.renderIcon && local.size !== 'sm'}>
        <div class="cds--tag__custom-icon">
          <Dynamic component={local.renderIcon!} />
        </div>
      </Show>
      <span title={typeof local.children === 'string' ? local.children : local.title} class="cds--tag__label">
        {local.children}
      </span>
    </>
  );
  return (
    <Show when={local.onClick} fallback={<div {...(rest as DivProps)} class={classes()}>{body()}</div>}>
      <button {...(rest as JSX.ButtonHTMLAttributes<HTMLButtonElement>)} type="button" disabled={local.disabled} class={classes()} onClick={(event) => local.onClick?.(event)}>
        {body()}
      </button>
    </Show>
  );
}

export function DismissibleTag(props: {
  class?: string;
  text: string;
  type?: TagType;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  title?: string;
  dismissTooltipLabel?: string;
  renderIcon?: CarbonIcon;
  onClose?: (event: MouseEvent) => void;
}) {
  const label = () => props.title ?? 'Dismiss';
  return (
    <div
      class={cx('cds--tag', 'cds--tag--filter', props.class, {
        'cds--tag--disabled': props.disabled,
        [`cds--tag--${props.size}`]: Boolean(props.size),
        [`cds--layout--size-${props.size}`]: Boolean(props.size),
        [`cds--tag--${props.type}`]: Boolean(props.type),
      })}
    >
      <Show when={props.renderIcon && props.size !== 'sm'}>
        <div class="cds--tag__custom-icon">
          <Dynamic component={props.renderIcon!} />
        </div>
      </Show>
      <div class="cds--interactive--tag-children">
        <span title={props.text} class="cds--tag__label">
          {props.text}
        </span>
        <span class="cds--popover-container cds--popover--caret cds--popover--high-contrast cds--popover--bottom cds--tooltip cds--icon-tooltip cds--tag-label-tooltip">
          <div class="cds--tooltip-trigger__wrapper">
            <button
              type="button"
              class="cds--tag__close-icon"
              {...tracked(props)}
              disabled={props.disabled}
              aria-label={label()}
              onClick={(event) => {
                event.stopPropagation();
                props.onClose?.(event);
              }}
            >
              <Close />
            </button>
          </div>
        </span>
      </div>
    </div>
  );
}

export function Link(
  props: JSX.AnchorHTMLAttributes<HTMLAnchorElement> & {
    disabled?: boolean;
    inline?: boolean;
    visited?: boolean;
    size?: 'sm' | 'md' | 'lg';
    renderIcon?: CarbonIcon;
  },
) {
  const [local, rest] = splitProps(props, ['class', 'href', 'disabled', 'inline', 'visited', 'size', 'renderIcon', 'target', 'children', 'onClick']);
  return (
    <a
      rel={local.target === '_blank' ? 'noopener' : undefined}
      {...rest}
      target={local.target}
      href={local.disabled ? undefined : local.href}
      role={local.disabled ? 'link' : undefined}
      aria-disabled={local.disabled ? true : undefined}
      class={cx('cds--link', local.class, {
        'cds--link--disabled': local.disabled,
        'cds--link--inline': local.inline,
        'cds--link--visited': local.visited,
        [`cds--link--${local.size}`]: Boolean(local.size),
        'cds--link--icon': Boolean(local.renderIcon),
      })}
      onClick={(event) => {
        if (local.disabled) {
          event.preventDefault();
          event.stopPropagation();
        } else if (typeof local.onClick === 'function') (local.onClick as (event: MouseEvent) => void)(event);
      }}
    >
      {local.children}
      <Show when={!local.inline && local.renderIcon}>
        <span class="cds--link__icon">
          <Dynamic component={local.renderIcon!} />
        </span>
      </Show>
    </a>
  );
}

export function Loading(props: { active?: boolean; class?: string; withOverlay?: boolean; small?: boolean; description?: string }) {
  const active = () => props.active ?? true;
  const description = () => props.description ?? 'loading';
  const spinner = () => (
    <div aria-atomic="true" aria-live={active() ? 'assertive' : 'off'} class={cx(props.class, 'cds--loading', { 'cds--loading--small': props.small, 'cds--loading--stop': !active() })}>
      <svg class="cds--loading__svg" viewBox="0 0 100 100" role="img" aria-label={description()}>
        <title>{description()}</title>
        <Show when={props.small}>
          <circle class="cds--loading__background" cx="50%" cy="50%" r="42" />
        </Show>
        <circle class="cds--loading__stroke" cx="50%" cy="50%" r={props.small ? '42' : '44'} />
      </svg>
    </div>
  );
  return (
    <Show when={props.withOverlay ?? true} fallback={spinner()}>
      <div class={cx('cds--loading-overlay', { 'cds--loading-overlay--stop': !active() })}>{spinner()}</div>
    </Show>
  );
}

export function InlineLoading(props: DivProps & { status?: 'inactive' | 'active' | 'finished' | 'error'; description?: JSX.Element; iconDescription?: string; onSuccess?: () => void; successDelay?: number }) {
  const [local, rest] = splitProps(props, ['class', 'status', 'description', 'iconDescription', 'onSuccess', 'successDelay']);
  const status = () => local.status ?? 'active';
  let timer: number | undefined;
  onCleanup(() => window.clearTimeout(timer));
  createEffect(
    on(status, (value) => {
      window.clearTimeout(timer);
      if (value === 'finished') timer = window.setTimeout(() => local.onSuccess?.(), local.successDelay ?? 1500);
    }),
  );
  return (
    <div {...rest} class={cx('cds--inline-loading', local.class)} aria-live={rest['aria-live'] ?? (status() === 'inactive' ? 'off' : 'assertive')}>
      <Show when={status() !== 'inactive'}>
        <div class="cds--inline-loading__animation">
          <Show when={status() === 'error'}>
            <ErrorFilled class="cds--inline-loading--error" title={local.iconDescription ?? status()} />
          </Show>
          <Show when={status() === 'finished'}>
            <CheckmarkFilled class="cds--inline-loading__checkmark-container" title={local.iconDescription ?? status()} />
          </Show>
          <Show when={status() === 'active'}>
            <Loading small description={local.iconDescription ?? 'loading'} withOverlay={false} active />
          </Show>
        </div>
      </Show>
      <Show when={local.description}>
        <div class="cds--inline-loading__text">{local.description}</div>
      </Show>
    </div>
  );
}

const randoms = [0.973051493507435, 0.15334737213558558, 0.5671034553053769];
export function SkeletonText(props: { paragraph?: boolean; lineCount?: number; width?: string; heading?: boolean; class?: string }) {
  const width = () => props.width ?? '100%';
  const lines = () => (props.paragraph ? (props.lineCount ?? 3) : 1);
  const lineWidth = (index: number) => {
    const value = width();
    const number = parseInt(value, 10);
    if (props.paragraph && value.includes('%')) return `calc(${value} - ${Math.floor(randoms[index % 3] * 76)}px)`;
    if (props.paragraph && value.includes('px')) {
      const min = Math.max(number - 75, 0);
      return `${Math.floor(randoms[index % 3] * (number - min + 1)) + min}px`;
    }
    return value;
  };
  const line = (index: number) => <p class={cx('cds--skeleton__text', { 'cds--skeleton__heading': props.heading }, props.class)} style={{ width: lineWidth(index) }} />;
  return (
    <Show when={lines() !== 1} fallback={line(0)}>
      <div>
        <For each={Array.from({ length: lines() }, (_, index) => index)}>{(index) => line(index)}</For>
      </div>
    </Show>
  );
}

export function SkeletonPlaceholder(props: DivProps) {
  const [local, rest] = splitProps(props, ['class']);
  return <div {...rest} class={cx('cds--skeleton__placeholder', local.class)} />;
}

export function ProgressBar(props: {
  class?: string;
  helperText?: JSX.Element;
  hideLabel?: boolean;
  label: JSX.Element;
  max?: number;
  size?: 'small' | 'big';
  status?: 'active' | 'finished' | 'error';
  type?: 'default' | 'inline' | 'indented';
  value?: number;
}) {
  const labelId = uid('progress-bar');
  const helperId = uid('progress-bar-helper');
  const helperTextId = uid('progress-bar-helper-text');
  const max = () => props.max ?? 100;
  const status = () => props.status ?? 'active';
  const finished = () => status() === 'finished';
  const error = () => status() === 'error';
  const indeterminate = () => !finished() && !error() && (props.value === null || props.value === undefined);
  const capped = () => {
    if (error()) return 0;
    if (finished()) return max();
    let value = props.value;
    if (value && value > max()) value = max();
    if (value && value < 0) value = 0;
    return value;
  };
  return (
    <div
      class={cx('cds--progress-bar', `cds--progress-bar--${props.size ?? 'big'}`, `cds--progress-bar--${props.type ?? 'default'}`, {
        'cds--progress-bar--indeterminate': indeterminate(),
        'cds--progress-bar--finished': finished(),
        'cds--progress-bar--error': error(),
      }, props.class)}
    >
      <div class={cx('cds--progress-bar__label', { 'cds--visually-hidden': props.hideLabel })} id={labelId}>
        <span class="cds--progress-bar__label-text">{props.label}</span>
        <Show when={error()}>
          <ErrorFilled size={16} class="cds--progress-bar__status-icon" />
        </Show>
        <Show when={finished()}>
          <CheckmarkFilled size={16} class="cds--progress-bar__status-icon" />
        </Show>
      </div>
      <div
        class="cds--progress-bar__track"
        role="progressbar"
        aria-busy={!finished()}
        aria-invalid={error()}
        aria-labelledby={labelId}
        aria-describedby={props.helperText ? helperTextId : undefined}
        aria-valuemin={!indeterminate() ? 0 : undefined}
        aria-valuemax={!indeterminate() ? max() : undefined}
        aria-valuenow={!indeterminate() ? capped() : undefined}
      >
        <div class="cds--progress-bar__bar" style={{ transform: !finished() && !error() ? `scaleX(${(capped() ?? NaN) / max()})` : undefined }} />
      </div>
      <Show when={props.helperText}>
        <div id={helperTextId} class="cds--progress-bar__helper-text">
          {props.helperText}
          <div class="cds--visually-hidden" aria-live="polite" id={helperId}>
            {finished() ? 'Done' : 'Loading'}
          </div>
        </div>
      </Show>
    </div>
  );
}

/* ---------- Tabs ---------- */

type TabsContextValue = { baseId: string; selected: () => number; select: (index: number) => void; version: () => number; bump: () => void };
const TabsContext = createContext<TabsContextValue>({ baseId: 'tabs', selected: () => 0, select: () => undefined, version: () => 0, bump: () => undefined });

export function Tabs(props: { defaultSelectedIndex?: number; selectedIndex?: number; onChange?: (state: { selectedIndex: number }) => void; children?: JSX.Element }) {
  const [internal, setInternal] = createSignal(props.defaultSelectedIndex ?? 0);
  const [version, setVersion] = createSignal(0);
  const selected = () => (props.selectedIndex !== undefined ? props.selectedIndex : internal());
  const select = (index: number) => {
    if (index === selected()) return;
    setInternal(index);
    props.onChange?.({ selectedIndex: index });
  };
  return (
    <TabsContext.Provider value={{ baseId: uid('ccs'), selected, select, version, bump: () => setVersion((value) => value + 1) }}>
      {props.children}
    </TabsContext.Provider>
  );
}

/** Index of an element among its siblings that have the given role. */
function roleIndex(element: HTMLElement | undefined, role: string) {
  if (!element?.parentElement) return -1;
  return Array.from(element.parentElement.children)
    .filter((child) => child.getAttribute('role') === role)
    .indexOf(element);
}

export function TabList(props: DivProps & { contained?: boolean; fullWidth?: boolean; size?: string; light?: boolean; 'aria-label': string }) {
  const [local, rest] = splitProps(props, ['class', 'contained', 'fullWidth', 'size', 'light', 'children', 'aria-label']);
  const tabs = useContext(TabsContext);
  let list: HTMLDivElement | undefined;
  const [scrollable, setScrollable] = createSignal(false);
  const [scrollLeft, setScrollLeft] = createSignal(0);
  const update = () => {
    if (!list) return;
    setScrollable(list.scrollWidth > list.clientWidth + 1);
    setScrollLeft(list.scrollLeft);
  };
  onMount(() => {
    update();
    tabs.bump();
    const resize = new ResizeObserver(update);
    if (list) resize.observe(list);
    const mutations = new MutationObserver(() => tabs.bump());
    if (list) mutations.observe(list, { childList: true });
    onCleanup(() => {
      resize.disconnect();
      mutations.disconnect();
    });
  });
  const tabElements = () => (list ? Array.from(list.querySelectorAll<HTMLButtonElement>(':scope > [role="tab"]')) : []);
  // On a narrow screen the row scrolls: keep the selected tab in view, also when a link opened it.
  createEffect(on([tabs.selected, tabs.version, scrollable], ([index]) => {
    const tab = tabElements()[index];
    if (!list || !tab) return;
    const row = list.getBoundingClientRect(), box = tab.getBoundingClientRect();
    if (box.left < row.left) list.scrollLeft += box.left - row.left;
    else if (box.right > row.right) list.scrollLeft += box.right - row.right;
  }));
  const onKeyDown = (event: KeyboardEvent) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const all = tabElements();
    const enabled = all.filter((tab) => !tab.disabled);
    const current = enabled.indexOf(all[tabs.selected()]);
    let next = current;
    if (event.key === 'ArrowRight') next = (current + 1) % enabled.length;
    else if (event.key === 'ArrowLeft') next = (current - 1 + enabled.length) % enabled.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = enabled.length - 1;
    const target = enabled[next];
    if (!target) return;
    tabs.select(all.indexOf(target));
    target.focus();
  };
  const scrollBy = (direction: number) => {
    if (!list) return;
    const count = Math.max(1, tabElements().length);
    list.scrollLeft = Math.max(0, Math.min(list.scrollLeft + direction * (list.scrollWidth / count) * 1.5, list.scrollWidth - list.clientWidth));
    update();
  };
  return (
    <div
      class={cx('cds--tabs', {
        'cds--tabs--contained': local.contained,
        'cds--tabs--light': local.light,
        [`cds--layout--size-${local.size}`]: Boolean(local.size) && (local.contained || local.size === 'sm' || local.size === 'md'),
        'cds--tabs--full-width': local.fullWidth && local.contained,
      }, local.class)}
    >
      <button
        aria-hidden="true"
        tabIndex={-1}
        aria-label={tr("Scroll left")}
        class={cx('cds--tab--overflow-nav-button', 'cds--tab--overflow-nav-button--previous', { 'cds--tab--overflow-nav-button--hidden': !(scrollable() && scrollLeft() > 0) })}
        type="button"
        data-kh-notrack=""
        onClick={() => scrollBy(-1)}
      >
        <ChevronLeft />
      </button>
      <div {...rest} aria-label={local['aria-label']} ref={list} role="tablist" data-kh-zone="tabs" class="cds--tab--list" onScroll={update} onKeyDown={onKeyDown}>
        {local.children}
      </div>
      <button
        aria-hidden="true"
        tabIndex={-1}
        aria-label={tr("Scroll right")}
        class={cx('cds--tab--overflow-nav-button', 'cds--tab--overflow-nav-button--next', {
          'cds--tab--overflow-nav-button--hidden': !(scrollable() && list && scrollLeft() + list.clientWidth + 1 < list.scrollWidth),
        })}
        type="button"
        data-kh-notrack=""
        onClick={() => scrollBy(1)}
      >
        <ChevronRight />
      </button>
    </div>
  );
}

export function Tab(props: Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { disabled?: boolean; renderIcon?: CarbonIcon; onClick?: (event: MouseEvent) => void }) {
  const [local, rest] = splitProps(props, ['class', 'disabled', 'renderIcon', 'onClick', 'children']);
  const tabs = useContext(TabsContext);
  let button: HTMLButtonElement | undefined;
  const [index, setIndex] = createSignal(-1);
  onMount(() => setIndex(roleIndex(button, 'tab')));
  createEffect(on(tabs.version, () => setIndex(roleIndex(button, 'tab')), { defer: true }));
  const selected = () => index() >= 0 && index() === tabs.selected();
  return (
    <>
      <button
        {...rest}
        ref={button}
        aria-controls={`${tabs.baseId}-tabpanel-${index()}`}
        aria-disabled={local.disabled}
        aria-selected={selected()}
        id={`${tabs.baseId}-tab-${index()}`}
        role="tab"
        class={cx('cds--tabs__nav-item', 'cds--tabs__nav-link', { 'cds--tabs__nav-item--selected': selected(), 'cds--tabs__nav-item--disabled': local.disabled }, local.class)}
        disabled={local.disabled}
        onClick={(event) => {
          if (local.disabled) return;
          tabs.select(index());
          local.onClick?.(event);
        }}
        tabIndex={selected() ? 0 : -1}
        type="button"
      >
        <div class="cds--tabs__nav-item-label-wrapper">
          <span class="cds--tabs__nav-item-label">{local.children}</span>
          <Show when={local.renderIcon}>
            <div class="cds--tabs__nav-item--icon">
              <Dynamic component={local.renderIcon!} size={16} />
            </div>
          </Show>
        </div>
      </button>
      <div class="cds--tabs__nav-item--close--hidden">
        <button type="button" tabIndex={-1} aria-hidden="true" data-kh-notrack="" class="cds--tabs__nav-item--close-icon">
          <Close aria-hidden="true" />
        </button>
      </div>
    </>
  );
}

export function TabPanels(props: { children?: JSX.Element }) {
  return <>{props.children}</>;
}

export function TabPanel(props: DivProps) {
  const [local, rest] = splitProps(props, ['class', 'children']);
  const tabs = useContext(TabsContext);
  let panel: HTMLDivElement | undefined;
  const [index, setIndex] = createSignal(-1);
  onMount(() => setIndex(roleIndex(panel, 'tabpanel')));
  createEffect(on(tabs.version, () => setIndex(roleIndex(panel, 'tabpanel')), { defer: true }));
  const hidden = () => index() !== tabs.selected();
  return (
    <div {...rest} ref={panel} aria-labelledby={`${tabs.baseId}-tab-${index()}`} id={`${tabs.baseId}-tabpanel-${index()}`} class={cx('cds--tab-content', local.class)} role="tabpanel" hidden={hidden()}>
      {local.children}
    </div>
  );
}

/* ---------- ContentSwitcher ---------- */

type SwitchEvent = { index: number; name?: string | number; text?: string; key?: string };
type SwitcherContextValue = { selected: () => number; choose: (event: SwitchEvent, fromKey: boolean) => void; count: () => number };
const SwitcherContext = createContext<SwitcherContextValue>();

export function ContentSwitcher(props: Omit<DivProps, 'onChange'> & { selectedIndex?: number; size?: 'sm' | 'md' | 'lg'; light?: boolean; lowContrast?: boolean; onChange: (event: SwitchEvent) => void }) {
  const [local, rest] = splitProps(props, ['class', 'selectedIndex', 'size', 'light', 'lowContrast', 'onChange', 'children']);
  const [selected, setSelected] = createSignal(local.selectedIndex ?? 0);
  createEffect(on(() => local.selectedIndex ?? 0, (value) => setSelected(value), { defer: true }));
  const current = selected;
  let container: HTMLDivElement | undefined;
  const buttons = () => (container ? Array.from(container.querySelectorAll<HTMLButtonElement>(':scope > .cds--content-switcher-btn')) : []);
  const choose = (event: SwitchEvent, fromKey: boolean) => {
    const all = buttons();
    if (fromKey && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      const next = event.key === 'ArrowRight' ? (event.index + 1) % all.length : (event.index - 1 + all.length) % all.length;
      const target = all[next];
      target?.focus();
      setSelected(next);
      local.onChange({ ...event, index: next, name: target?.dataset.switchName, text: target?.dataset.switchText });
      return;
    }
    if (current() !== event.index && (!fromKey || event.key === 'Enter' || event.key === ' ')) {
      setSelected(event.index);
      all[event.index]?.focus();
      local.onChange(event);
    }
  };
  return (
    <div
      {...rest}
      ref={container}
      class={cx('cds--content-switcher', local.class, {
        'cds--content-switcher--light': local.light,
        [`cds--content-switcher--${local.size}`]: Boolean(local.size),
        [`cds--layout--size-${local.size}`]: Boolean(local.size),
        'cds--content-switcher--low-contrast': local.lowContrast,
      })}
      role="tablist"
    >
      <SwitcherContext.Provider value={{ selected: current, choose, count: () => buttons().length }}>{local.children}</SwitcherContext.Provider>
    </div>
  );
}

export function Switch(props: { name?: string | number; text?: string; disabled?: boolean; class?: string; children?: JSX.Element; onClick?: (event: SwitchEvent) => void }) {
  const switcher = useContext(SwitcherContext);
  let button: HTMLButtonElement | undefined;
  const [index, setIndex] = createSignal(-1);
  onMount(() => {
    if (button?.parentElement) setIndex(Array.from(button.parentElement.querySelectorAll(':scope > .cds--content-switcher-btn')).indexOf(button));
  });
  const selected = () => index() >= 0 && switcher?.selected() === index();
  return (
    <button
      ref={button}
      type="button"
      role="tab"
      tabIndex={selected() ? 0 : -1}
      aria-selected={selected()}
      {...tracked(props)}
      data-switch-name={props.name === undefined ? undefined : String(props.name)}
      data-switch-text={props.text}
      class={cx(props.class, 'cds--content-switcher-btn', { 'cds--content-switcher--selected': selected() })}
      disabled={props.disabled}
      onClick={(event) => {
        event.preventDefault();
        const detail = { index: index(), name: props.name, text: props.text };
        switcher?.choose(detail, false);
        props.onClick?.(detail);
      }}
      onKeyDown={(event) => switcher?.choose({ index: index(), name: props.name, text: props.text, key: event.key }, true)}
    >
      <span class="cds--content-switcher__label" title={props.text}>
        {props.text !== undefined ? props.text : props.children}
      </span>
    </button>
  );
}

/* ---------- Data table ---------- */

type TableContextValue = { titleId?: string; descriptionId?: string };
const TableContext = createContext<TableContextValue>({});

export function TableContainer(props: JSX.HTMLAttributes<HTMLElement> & { title?: JSX.Element; description?: JSX.Element; stickyHeader?: boolean; useStaticWidth?: boolean }) {
  const [local, rest] = splitProps(props, ['class', 'title', 'description', 'stickyHeader', 'useStaticWidth', 'children']);
  const base = uid('tc');
  return (
    <TableContext.Provider value={{ get titleId() { return local.title ? `${base}-title` : undefined; }, get descriptionId() { return local.description ? `${base}-description` : undefined; } }}>
      <section {...rest} class={cx(local.class, 'cds--data-table-container', { 'cds--data-table--max-width': local.stickyHeader, 'cds--data-table-container--static': local.useStaticWidth })}>
        <Show when={local.title || local.description}>
          <div class="cds--data-table-header">
            <div class="cds--data-table-header__content">
              <Show when={local.title}>
                <h2 class="cds--data-table-header__title" id={`${base}-title`}>
                  {local.title}
                </h2>
              </Show>
              <Show when={local.description}>
                <p class="cds--data-table-header__description" id={`${base}-description`}>
                  {local.description}
                </p>
              </Show>
            </div>
          </div>
        </Show>
        {local.children}
      </section>
    </TableContext.Provider>
  );
}

export function Table(props: JSX.HTMLAttributes<HTMLTableElement> & { size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'; useZebraStyles?: boolean; isSortable?: boolean; useStaticWidth?: boolean; stickyHeader?: boolean; overflowMenuOnHover?: boolean }) {
  const [local, rest] = splitProps(props, ['class', 'size', 'useZebraStyles', 'isSortable', 'useStaticWidth', 'stickyHeader', 'overflowMenuOnHover', 'children']);
  const context = useContext(TableContext);
  const table = () => (
    <div class="cds--data-table-content">
      <table
        aria-labelledby={context.titleId}
        aria-describedby={context.descriptionId}
        {...rest}
        class={cx('cds--data-table', local.class, {
          [`cds--data-table--${local.size ?? 'lg'}`]: true,
          'cds--data-table--sort': local.isSortable,
          'cds--data-table--zebra': local.useZebraStyles,
          'cds--data-table--static': local.useStaticWidth,
          'cds--data-table--sticky-header': local.stickyHeader,
          'cds--data-table--visible-overflow-menu': local.overflowMenuOnHover === false,
        })}
      >
        {local.children}
      </table>
    </div>
  );
  return (
    <Show when={local.stickyHeader} fallback={table()}>
      <section class="cds--data-table_inner-container">{table()}</section>
    </Show>
  );
}

export function TableHead(props: JSX.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead {...props} />;
}

export function TableBody(props: JSX.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody aria-live={props['aria-live'] ?? 'polite'} {...props} />;
}

export function TableRow(props: JSX.HTMLAttributes<HTMLTableRowElement> & { isSelected?: boolean }) {
  const [local, rest] = splitProps(props, ['class', 'isSelected']);
  return <tr {...rest} class={cx(local.class, { 'cds--data-table--selected': local.isSelected }) || undefined} />;
}

export function TableHeader(props: JSX.ThHTMLAttributes<HTMLTableCellElement>) {
  const [local, rest] = splitProps(props, ['children', 'scope']);
  return (
    <th {...rest} scope={local.scope ?? 'col'}>
      <Show when={local.children}>
        <div class="cds--table-header-label">
          {local.children}
          <div class="cds--table-header-label--decorator-inner" />
        </div>
      </Show>
    </th>
  );
}

export function TableCell(props: JSX.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td {...props} />;
}

export function DataTableSkeleton(props: { headers?: Array<{ header: JSX.Element }>; rowCount?: number; columnCount?: number; zebra?: boolean; class?: string; showHeader?: boolean; showToolbar?: boolean; size?: string }) {
  const columns = () => Array.from({ length: props.columnCount ?? 5 }, (_, index) => index);
  const rows = () => Array.from({ length: props.rowCount ?? 5 }, (_, index) => index);
  return (
    <div class="cds--skeleton cds--data-table-container">
      <Show when={props.showHeader ?? true}>
        <div class="cds--data-table-header">
          <div class="cds--data-table-header__title" />
          <div class="cds--data-table-header__description" />
        </div>
      </Show>
      <Show when={props.showToolbar ?? true}>
        <section aria-label="data table toolbar" class="cds--table-toolbar">
          <div class="cds--toolbar-content">
            <span class="cds--skeleton cds--btn cds--btn--sm" />
          </div>
        </section>
      </Show>
      <table class={cx(props.class, 'cds--skeleton', 'cds--data-table', `cds--data-table--${props.size ?? 'lg'}`, { 'cds--data-table--zebra': props.zebra })}>
        <thead>
          <tr>
            <For each={columns()}>
              {(index) => (
                <th>
                  <Show when={props.headers} fallback={<span />}>
                    <div class="cds--table-header-label">{props.headers?.[index]?.header}</div>
                  </Show>
                </th>
              )}
            </For>
          </tr>
        </thead>
        <tbody>
          <For each={rows()}>
            {() => (
              <tr>
                <For each={columns()}>
                  {() => (
                    <td>
                      <span />
                    </td>
                  )}
                </For>
              </tr>
            )}
          </For>
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Structured list ---------- */

const StructuredListContext = createContext<{ selected: () => string | null; select: (id: string) => void }>();

export function StructuredListWrapper(props: DivProps & { selection?: boolean; isCondensed?: boolean; isFlush?: boolean }) {
  const [local, rest] = splitProps(props, ['class', 'selection', 'isCondensed', 'isFlush', 'children', 'aria-label']);
  const [selected, setSelected] = createSignal<string | null>(null);
  return (
    <StructuredListContext.Provider value={{ selected, select: setSelected }}>
      <div
        role="table"
        class={cx('cds--structured-list', { 'cds--structured-list--selection': local.selection, 'cds--structured-list--condensed': local.isCondensed, 'cds--structured-list--flush': local.isFlush && !local.selection }, local.class)}
        {...rest}
        aria-label={local['aria-label'] ?? 'Structured list section'}
      >
        {local.children}
      </div>
    </StructuredListContext.Provider>
  );
}

export function StructuredListHead(props: DivProps) {
  const [local, rest] = splitProps(props, ['class']);
  return <div role="rowgroup" class={cx('cds--structured-list-thead', local.class)} {...rest} />;
}

export function StructuredListBody(props: DivProps) {
  const [local, rest] = splitProps(props, ['class']);
  return <div class={cx('cds--structured-list-tbody', local.class)} role="rowgroup" {...rest} />;
}

export function StructuredListRow(props: DivProps & { head?: boolean }) {
  const [local, rest] = splitProps(props, ['class', 'head', 'onClick', 'children']);
  const list = useContext(StructuredListContext);
  const rowId = rest.id ?? uid('grid-input');
  const [focused, setFocused] = createSignal(false);
  return (
    <Show
      when={!local.head}
      fallback={
        <div role="row" {...rest} class={cx('cds--structured-list-row', 'cds--structured-list-row--header-row', local.class)}>
          {local.children}
        </div>
      }
    >
      <div
        {...rest}
        role="row"
        class={cx('cds--structured-list-row', { 'cds--structured-list-row--focused-within': focused(), 'cds--structured-list-row--selected': list?.selected() === rowId }, local.class)}
        onClick={(event) => {
          list?.select(rowId);
          if (typeof local.onClick === 'function') (local.onClick as (event: MouseEvent) => void)(event);
        }}
        onFocus={(event) => event.currentTarget === event.target && setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        {local.children}
      </div>
    </Show>
  );
}

export function StructuredListCell(props: JSX.HTMLAttributes<HTMLElement> & { head?: boolean; noWrap?: boolean }) {
  const [local, rest] = splitProps(props, ['class', 'head', 'noWrap', 'children']);
  const classes = () => cx({ 'cds--structured-list-th': local.head, 'cds--structured-list-td': !local.head, 'cds--structured-list-content--nowrap': local.noWrap }, local.class);
  return (
    <Show
      when={local.head}
      fallback={
        <div class={classes()} role="cell" {...(rest as DivProps)}>
          {local.children}
        </div>
      }
    >
      <span class={classes()} role="columnheader" {...rest}>
        {local.children}
      </span>
    </Show>
  );
}

/* ---------- Accordion ---------- */

const AccordionContext = createContext<{ disabled: () => boolean }>({ disabled: () => false });

export function Accordion(props: JSX.HTMLAttributes<HTMLUListElement> & { align?: 'start' | 'end'; disabled?: boolean; isFlush?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const [local, rest] = splitProps(props, ['class', 'align', 'disabled', 'isFlush', 'size', 'children']);
  const align = () => local.align ?? 'end';
  return (
    <AccordionContext.Provider value={{ disabled: () => Boolean(local.disabled) }}>
      <ul
        {...rest}
        class={cx('cds--accordion', local.class, {
          [`cds--accordion--${align()}`]: true,
          [`cds--accordion--${local.size}`]: Boolean(local.size),
          [`cds--layout--size-${local.size}`]: Boolean(local.size),
          'cds--accordion--flush': local.isFlush && align() !== 'start',
        })}
      >
        {local.children}
      </ul>
    </AccordionContext.Provider>
  );
}

export function AccordionItem(props: { class?: string; open?: boolean; title?: JSX.Element; disabled?: boolean; onHeadingClick?: (state: { isOpen: boolean; event: MouseEvent }) => void; children?: JSX.Element; 'aria-label'?: string }) {
  const accordion = useContext(AccordionContext);
  const [open, setOpen] = createSignal(Boolean(props.open));
  createEffect(on(() => Boolean(props.open), (value) => setOpen(value), { defer: true }));
  const isOpen = open;
  const disabled = () => (typeof props.disabled === 'boolean' ? props.disabled : accordion.disabled());
  const id = uid('accordion-item');
  return (
    <li class={cx('cds--accordion__item', { 'cds--accordion__item--active': isOpen() && !disabled(), 'cds--accordion__item--disabled': disabled() }, props.class)}>
      <button
        disabled={disabled()}
        aria-controls={id}
        aria-expanded={isOpen()}
        aria-label={props['aria-label']}
        class="cds--accordion__heading"
        {...tracked(props)}
        type="button"
        onClick={(event) => {
          const next = !isOpen();
          setOpen(next);
          props.onHeadingClick?.({ isOpen: next, event });
        }}
        onKeyDown={(event) => {
          if (isOpen() && event.key === 'Escape') setOpen(false);
        }}
      >
        <ChevronRight class="cds--accordion__arrow" />
        <div class="cds--accordion__title">{props.title ?? 'title'}</div>
      </button>
      <div class="cds--accordion__wrapper">
        <div id={id} class="cds--accordion__content">
          {props.children}
        </div>
      </div>
    </li>
  );
}

/* ---------- Code snippet ---------- */

export function CodeSnippet(props: { type?: 'single' | 'inline'; class?: string; feedback?: string; feedbackTimeout?: number; copyText?: string; 'aria-label'?: string; disabled?: boolean; hideCopyButton?: boolean; wrapText?: boolean; children?: JSX.Element }) {
  let code: HTMLElement | undefined;
  const copy = () => {
    const text = props.copyText ?? code?.innerText ?? '';
    void navigator.clipboard?.writeText(text).catch(() => undefined);
  };
  return (
    <div class={cx(props.class, 'cds--snippet', `cds--snippet--${props.type ?? 'single'}`, { 'cds--snippet--disabled': props.disabled, 'cds--snippet--no-copy': props.hideCopyButton, 'cds--snippet--wraptext': props.wrapText })}>
      <div role="textbox" tabIndex={!props.disabled ? 0 : undefined} class="cds--snippet-container" aria-label={props['aria-label'] ?? 'Copy to clipboard'} aria-readonly="true">
        <pre>
          <code ref={code}>{props.children}</code>
        </pre>
      </div>
      <Show when={!props.hideCopyButton}>
        <CopyButton size="md" align="bottom" feedback={props.feedback} feedbackTimeout={props.feedbackTimeout} {...tracked(props)} onClick={copy} />
      </Show>
    </div>
  );
}

/* ---------- Breadcrumb ---------- */

export function Breadcrumb(props: JSX.HTMLAttributes<HTMLElement> & { noTrailingSlash?: boolean; size?: 'sm' | 'md' }) {
  const [local, rest] = splitProps(props, ['class', 'noTrailingSlash', 'size', 'children', 'aria-label']);
  return (
    <nav class={local.class} aria-label={local['aria-label'] ?? 'Breadcrumb'} {...rest}>
      <ol class={cx('cds--breadcrumb', { 'cds--breadcrumb--no-trailing-slash': local.noTrailingSlash, 'cds--breadcrumb--sm': local.size === 'sm' })}>{local.children}</ol>
    </nav>
  );
}

export function BreadcrumbItem(props: Omit<JSX.LiHTMLAttributes<HTMLLIElement>, 'onClick'> & { href?: string; isCurrentPage?: boolean; onClick?: (event: MouseEvent) => void }) {
  const [local, rest] = splitProps(props, ['class', 'href', 'isCurrentPage', 'children', 'aria-current', 'onClick']);
  return (
    <li
      class={cx('cds--breadcrumb-item', { 'cds--breadcrumb-item--current': local.isCurrentPage && local['aria-current'] !== 'page' }, local.class)}
      {...rest}
      onClick={(event) => local.onClick?.(event)}
    >
      <Show
        when={local.href}
        fallback={
          <span aria-current={local['aria-current'] ?? (local.isCurrentPage ? 'true' : undefined)} class="cds--link">
            {local.children}
          </span>
        }
      >
        <Link href={local.href} aria-current={local['aria-current'] ?? (local.isCurrentPage ? 'true' : undefined)}>
          {local.children}
        </Link>
      </Show>
    </li>
  );
}

/* ---------- Contained list ---------- */

export function ContainedList(props: DivProps & { label?: JSX.Element; kind?: 'on-page' | 'disclosed'; size?: 'sm' | 'md' | 'lg' | 'xl'; isInset?: boolean; action?: JSX.Element }) {
  const [local, rest] = splitProps(props, ['class', 'label', 'kind', 'size', 'isInset', 'action', 'children']);
  const labelId = `${uid('contained-list')}-header`;
  return (
    <div {...rest} class={cx('cds--contained-list', { 'cds--contained-list--inset-rulers': local.isInset, [`cds--contained-list--${local.size}`]: Boolean(local.size), [`cds--layout--size-${local.size}`]: Boolean(local.size) }, `cds--contained-list--${local.kind ?? 'on-page'}`, local.class)}>
      <Show when={local.label}>
        <div class="cds--contained-list__header">
          <div id={labelId} class="cds--contained-list__label">
            {local.label}
          </div>
          <div class="cds--contained-list__action">{local.action}</div>
        </div>
      </Show>
      <ul role="list" aria-labelledby={local.label ? labelId : undefined}>
        {local.children}
      </ul>
    </div>
  );
}

export function ContainedListItem(props: { class?: string; disabled?: boolean; onClick?: (event: MouseEvent) => void; renderIcon?: CarbonIcon; action?: JSX.Element; children?: JSX.Element }) {
  const content = () => (
    <>
      <Show when={props.renderIcon}>
        <div class="cds--contained-list-item__icon">
          <Dynamic component={props.renderIcon!} />
        </div>
      </Show>
      <div>{props.children}</div>
    </>
  );
  return (
    <li class={cx('cds--contained-list-item', props.class, { 'cds--contained-list-item--clickable': Boolean(props.onClick), 'cds--contained-list-item--with-icon': Boolean(props.renderIcon), 'cds--contained-list-item--with-action': Boolean(props.action) })}>
      <Show when={props.onClick} fallback={<div class="cds--contained-list-item__content">{content()}</div>}>
        <button class="cds--contained-list-item__content" type="button" disabled={props.disabled} {...tracked(props)} onClick={(event) => props.onClick?.(event)}>
          {content()}
        </button>
      </Show>
      <Show when={props.action}>
        <div class="cds--contained-list-item__action">{props.action}</div>
      </Show>
    </li>
  );
}

/* ---------- Overflow menu ---------- */

const OverflowMenuContext = createContext<{ close: (focusTrigger: boolean) => void; menu: () => HTMLUListElement | undefined }>();

export function OverflowMenu(props: {
  class?: string;
  flipped?: boolean;
  size?: 'sm' | 'md' | 'lg';
  iconDescription?: string;
  'aria-label'?: string;
  menuOptionsClass?: string;
  renderIcon?: CarbonIcon;
  iconClass?: string;
  align?: string;
  onOpen?: () => void;
  onClose?: () => void;
  children?: JSX.Element;
}) {
  const [open, setOpen] = createSignal(false);
  const [position, setPosition] = createSignal({ top: 0, left: 0 });
  let trigger: HTMLButtonElement | undefined;
  let wrapper: HTMLSpanElement | undefined;
  let menu: HTMLUListElement | undefined;
  const menuId = `${uid('overflow-menu')}__menu-body`;
  const place = () => {
    if (!trigger || !menu) return;
    const rect = trigger.getBoundingClientRect();
    const width = menu.offsetWidth;
    setPosition({ top: rect.bottom + window.scrollY, left: (props.flipped ? rect.right - width : rect.left) + window.scrollX });
  };
  const close = (focusTrigger: boolean) => {
    if (!open()) return;
    setOpen(false);
    props.onClose?.();
    if (focusTrigger) trigger?.focus();
  };
  const outside = (event: PointerEvent) => {
    if (!open() || !(event.target instanceof Node)) return;
    if (wrapper?.contains(event.target) || menu?.contains(event.target)) return;
    close(false);
  };
  document.addEventListener('pointerdown', outside);
  window.addEventListener('resize', place);
  onCleanup(() => {
    document.removeEventListener('pointerdown', outside);
    window.removeEventListener('resize', place);
  });
  const label = () => props.iconDescription ?? 'Options';
  return (
    <span class="cds--overflow-menu__wrapper" aria-owns={open() ? menuId : undefined} ref={wrapper}>
      <IconButton
        ref={(el: HTMLButtonElement) => (trigger = el)}
        align={props.align}
        type="button"
        aria-haspopup="true"
        aria-expanded={open()}
        aria-controls={open() ? menuId : undefined}
        aria-label={props['aria-label'] ?? undefined}
        class={cx(props.class, 'cds--overflow-menu', { 'cds--overflow-menu--open': open(), [`cds--overflow-menu--${props.size}`]: Boolean(props.size), [`cds--layout--size-${props.size}`]: Boolean(props.size) })}
        size={props.size}
        label={label()}
        kind="ghost"
        {...tracked(props)}
        onClick={() => {
          const next = !open();
          setOpen(next);
          if (next) {
            props.onOpen?.();
            requestAnimationFrame(() => {
              place();
              menu?.querySelector<HTMLElement>('[data-floating-menu-primary-focus]') ? menu.querySelector<HTMLElement>('[data-floating-menu-primary-focus]')!.focus() : menu?.querySelector<HTMLElement>('.cds--overflow-menu-options__btn:not([disabled])')?.focus();
            });
          } else props.onClose?.();
        }}
      >
        <Dynamic component={props.renderIcon ?? OverflowMenuVertical} class={cx('cds--overflow-menu__icon', props.iconClass)} aria-label={label()} />
      </IconButton>
      <Show when={open()}>
        <Portal>
          <OverflowMenuContext.Provider value={{ close, menu: () => menu }}>
            <ul
              ref={menu}
              class={cx(props.menuOptionsClass, 'cds--overflow-menu-options', { 'cds--overflow-menu--flip': props.flipped, 'cds--overflow-menu-options--open': open(), [`cds--overflow-menu-options--${props.size}`]: Boolean(props.size), [`cds--layout--size-${props.size}`]: Boolean(props.size) })}
              tabIndex={-1}
              role="menu"
              aria-label={props['aria-label']}
              id={menuId}
              data-floating-menu-direction="bottom"
              style={{ position: 'absolute', margin: '0', opacity: 1, top: `${position().top}px`, left: `${position().left}px`, right: 'auto' }}
              onKeyDown={(event) => {
                if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
                if (event.key === 'Escape' || event.key === 'Tab') {
                  event.stopPropagation();
                  event.preventDefault();
                  close(true);
                }
              }}
            >
              {props.children}
            </ul>
          </OverflowMenuContext.Provider>
        </Portal>
      </Show>
    </span>
  );
}

export function OverflowMenuItem(props: {
  class?: string;
  wrapperClassName?: string;
  itemText: JSX.Element;
  href?: string;
  disabled?: boolean;
  isDelete?: boolean;
  hasDivider?: boolean;
  requireTitle?: boolean;
  title?: string;
  onClick?: (event: MouseEvent) => void;
}) {
  const context = useContext(OverflowMenuContext);
  const move = (event: KeyboardEvent, direction: number) => {
    const items = Array.from(context?.menu()?.querySelectorAll<HTMLElement>('.cds--overflow-menu-options__btn:not([disabled])') ?? []);
    const index = items.indexOf(event.currentTarget as HTMLElement);
    items[(index + direction + items.length) % items.length]?.focus();
  };
  const content = () =>
    typeof props.itemText === 'string' ? <div class="cds--overflow-menu-options__option-content">{props.itemText}</div> : props.itemText;
  const handlers = {
    onClick: (event: MouseEvent) => {
      props.onClick?.(event);
      context?.close(true);
    },
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown') move(event, 1);
      if (event.key === 'ArrowUp') move(event, -1);
    },
  };
  return (
    <li
      class={cx('cds--overflow-menu-options__option', { 'cds--overflow-menu--divider': props.hasDivider, 'cds--overflow-menu-options__option--danger': props.isDelete, 'cds--overflow-menu-options__option--disabled': props.disabled }, props.wrapperClassName)}
      role="none"
    >
      <Show
        when={props.href}
        fallback={
          <button class={cx('cds--overflow-menu-options__btn', props.class)} disabled={props.disabled} role="menuitem" tabIndex={-1} title={props.requireTitle ? (props.title ?? (typeof props.itemText === 'string' ? props.itemText : undefined)) : undefined} {...tracked(props)} {...handlers}>
            {content()}
          </button>
        }
      >
        <a class={cx('cds--overflow-menu-options__btn', props.class)} href={props.href} role="menuitem" tabIndex={-1} {...tracked(props)} {...handlers}>
          {content()}
        </a>
      </Show>
    </li>
  );
}

const ThemeContext = createContext<{ theme: () => string | undefined }>({ theme: () => undefined });

/** Carbon GlobalTheme: only provides the current theme name to the components below (no markup). */
export function GlobalTheme(props: { theme?: string; children?: JSX.Element }) {
  return <ThemeContext.Provider value={{ theme: () => props.theme }}>{props.children}</ThemeContext.Provider>;
}

/** Carbon useTheme(): the theme given by the nearest GlobalTheme. */
export function useTheme() {
  return useContext(ThemeContext);
}
