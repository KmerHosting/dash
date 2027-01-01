import { createContext, createEffect, createSignal, onCleanup, Show, splitProps, useContext, type JSX } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { Button } from './button';
import type { CarbonIcon } from './icon';
import { ChevronDown, Close, Menu } from './icons';
import { cx, tracked } from './util';

export function Header(props: JSX.HTMLAttributes<HTMLElement>) {
  const [local, rest] = splitProps(props, ['class', 'children']);
  return (
    <header data-kh-zone="header" {...rest} class={cx('cds--header', local.class)}>
      {local.children}
    </header>
  );
}

export function HeaderName(props: JSX.AnchorHTMLAttributes<HTMLAnchorElement> & { prefix?: string }) {
  const [local, rest] = splitProps(props, ['class', 'prefix', 'children']);
  const prefix = () => local.prefix ?? 'IBM';
  return (
    <a {...rest} class={cx('cds--header__name', local.class)}>
      <Show when={prefix()}>
        <span class="cds--header__name--prefix">{prefix()}</span>
        {' '}
      </Show>
      <span>{local.children}</span>
    </a>
  );
}

export function HeaderGlobalBar(props: JSX.HTMLAttributes<HTMLDivElement>) {
  const [local, rest] = splitProps(props, ['class']);
  return <div {...rest} class={cx('cds--header__global', local.class)} />;
}

export function HeaderGlobalAction(
  props: Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
    'aria-label': string;
    isActive?: boolean;
    tooltipAlignment?: 'start' | 'center' | 'end';
    ref?: HTMLButtonElement | ((el: HTMLButtonElement) => void);
    children?: JSX.Element;
  },
) {
  const [local, rest] = splitProps(props, ['class', 'isActive', 'tooltipAlignment', 'children']);
  return (
    <Button
      {...rest}
      class={cx(local.class, 'cds--header__action', { 'cds--header__action--active': local.isActive })}
      type="button"
      hasIconOnly
      size="lg"
      kind="ghost"
      iconDescription={rest['aria-label']}
      tooltipPosition="bottom"
      tooltipAlignment={local.tooltipAlignment}
    >
      {local.children}
    </Button>
  );
}

export function HeaderMenuButton(props: Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { 'aria-label': string; isActive?: boolean; isCollapsible?: boolean }) {
  const [local, rest] = splitProps(props, ['class', 'isActive', 'isCollapsible']);
  return (
    <button
      {...rest}
      class={cx(local.class, 'cds--header__action', 'cds--header__menu-trigger', 'cds--header__menu-toggle', {
        'cds--header__action--active': local.isActive,
        'cds--header__menu-toggle__hidden': !local.isCollapsible,
      })}
      title={rest['aria-label']}
      type="button"
    >
      <Show when={local.isActive} fallback={<Menu size={20} />}>
        <Close size={20} />
      </Show>
    </button>
  );
}

export function SkipToContent(props: JSX.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const [local, rest] = splitProps(props, ['class', 'children', 'href', 'tabIndex']);
  return (
    <a {...rest} class={cx('cds--skip-to-content', local.class)} href={local.href ?? '#main-content'} tabIndex={local.tabIndex ?? 0}>
      {local.children ?? 'Skip to main content'}
    </a>
  );
}

export function HeaderPanel(props: JSX.HTMLAttributes<HTMLDivElement> & { expanded?: boolean; onHeaderPanelFocus?: () => void; ref?: HTMLDivElement | ((el: HTMLDivElement) => void) }) {
  const [local, rest] = splitProps(props, ['class', 'expanded', 'onHeaderPanelFocus', 'children']);
  return (
    <div
      {...rest}
      class={cx('cds--header-panel', { 'cds--header-panel--expanded': local.expanded }, local.class)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null) && local.expanded) local.onHeaderPanelFocus?.();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') local.onHeaderPanelFocus?.();
        if (typeof rest.onKeyDown === 'function') (rest.onKeyDown as (event: KeyboardEvent) => void)(event);
      }}
    >
      {local.children}
    </div>
  );
}

type SideNavContextValue = { isRail: () => boolean; expanded: () => boolean };
const SideNavContext = createContext<SideNavContextValue>({ isRail: () => false, expanded: () => false });

/** Delayed state like Carbon's useDelayedState. */
function createDelayedSignal(initial: boolean) {
  const [value, setValue] = createSignal(initial);
  let timer: number | undefined;
  onCleanup(() => window.clearTimeout(timer));
  const set = (next: boolean, delay = 0) => {
    window.clearTimeout(timer);
    if (delay === 0) setValue(next);
    else timer = window.setTimeout(() => setValue(next), delay);
  };
  return [value, set] as const;
}

export function SideNav(
  props: JSX.HTMLAttributes<HTMLElement> & {
    expanded?: boolean;
    defaultExpanded?: boolean;
    isChildOfHeader?: boolean;
    isFixedNav?: boolean;
    isRail?: boolean;
    isPersistent?: boolean;
    addFocusListeners?: boolean;
    addMouseListeners?: boolean;
    onToggle?: (event: unknown, value: boolean) => void;
    onOverlayClick?: (event: MouseEvent) => void;
    onSideNavBlur?: () => void;
    enterDelayMs?: number;
  },
) {
  const [local, rest] = splitProps(props, [
    'class',
    'expanded',
    'defaultExpanded',
    'isChildOfHeader',
    'isFixedNav',
    'isRail',
    'isPersistent',
    'addFocusListeners',
    'addMouseListeners',
    'onToggle',
    'onOverlayClick',
    'onSideNavBlur',
    'enterDelayMs',
    'children',
  ]);
  const controlled = local.expanded !== undefined;
  const [expandedState, setExpandedState] = createDelayedSignal(Boolean(local.defaultExpanded));
  const [hoverState, setHoverState] = createDelayedSignal(Boolean(local.defaultExpanded));
  const expanded = () => (controlled ? Boolean(local.expanded) : expandedState());
  const delay = () => local.enterDelayMs ?? 100;
  const toggle = (event: unknown, value = !expanded()) => {
    if (!controlled) setExpandedState(value, delay());
    local.onToggle?.(event, value);
    if (controlled || local.isRail) setHoverState(value, delay());
  };
  const focusListeners = () => local.addFocusListeners ?? true;
  const mouseListeners = () => (local.addMouseListeners ?? true) && local.isRail;
  const currentExpansion = () => (controlled ? hoverState() || expanded() : expanded());
  const [isLg, setIsLg] = createSignal(window.matchMedia('(min-width: 66rem)').matches);
  const media = window.matchMedia('(min-width: 66rem)');
  const onMedia = (event: MediaQueryListEvent) => setIsLg(event.matches);
  media.addEventListener('change', onMedia);
  onCleanup(() => media.removeEventListener('change', onMedia));
  const inert = () => (!local.isRail ? !(expanded() || isLg()) : false);
  return (
    <SideNavContext.Provider value={{ isRail: () => Boolean(local.isRail), expanded: currentExpansion }}>
      <Show when={!local.isFixedNav}>
        <div class={cx('cds--side-nav__overlay', { 'cds--side-nav__overlay-active': expanded() || hoverState() })} data-kh-notrack="" onClick={(event) => local.onOverlayClick?.(event)} />
      </Show>
      <nav
        data-kh-zone="sidebar"
        tabIndex={-1}
        inert={inert() || undefined}
        class={`cds--side-nav__navigation ${cx(local.class, {
          'cds--side-nav': true,
          'cds--side-nav--expanded': expanded() || hoverState(),
          'cds--side-nav--collapsed': !expanded() && local.isFixedNav,
          'cds--side-nav--rail': local.isRail,
          'cds--side-nav--ux': local.isChildOfHeader ?? true,
          'cds--side-nav--hidden': local.isPersistent === false,
        })}`}
        onFocus={(event) => {
          if (focusListeners() && !event.currentTarget.contains(event.relatedTarget as Node | null) && local.isRail) toggle(event, true);
        }}
        onBlur={(event) => {
          if (!focusListeners()) return;
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) toggle(event, false);
          if (!event.currentTarget.contains(event.relatedTarget as Node | null) && expanded() && !local.isFixedNav) local.onSideNavBlur?.();
        }}
        onKeyDown={(event) => {
          if (focusListeners() && event.key === 'Escape') toggle(event, false);
        }}
        onMouseEnter={() => mouseListeners() && toggle(true, true)}
        onMouseLeave={() => {
          if (!mouseListeners()) return;
          setExpandedState(false);
          setHoverState(false);
          toggle(false, false);
        }}
        onClick={() => {
          if (!mouseListeners()) return;
          setExpandedState(true);
          setHoverState(true);
          toggle(true, true);
        }}
        {...rest}
      >
        {local.children}
      </nav>
    </SideNavContext.Provider>
  );
}

export function SideNavItems(props: { class?: string; children?: JSX.Element }) {
  return <ul class={cx('cds--side-nav__items', props.class)}>{props.children}</ul>;
}

function SideNavIcon(props: { class?: string; small?: boolean; children?: JSX.Element }) {
  return <div class={cx('cds--side-nav__icon', { 'cds--side-nav__icon--small': props.small }, props.class)}>{props.children}</div>;
}

export function SideNavLink(props: JSX.AnchorHTMLAttributes<HTMLAnchorElement> & { renderIcon?: CarbonIcon; isActive?: boolean; large?: boolean }) {
  const [local, rest] = splitProps(props, ['class', 'renderIcon', 'isActive', 'large', 'tabIndex', 'children']);
  const nav = useContext(SideNavContext);
  return (
    <li class={cx('cds--side-nav__item', { 'cds--side-nav__item--large': local.large })}>
      <a {...rest} class={cx('cds--side-nav__link', { 'cds--side-nav__link--current': local.isActive }, local.class)} tabIndex={local.tabIndex ?? (!nav.expanded() && !nav.isRail() ? -1 : 0)}>
        <Show when={local.renderIcon}>
          <SideNavIcon small>
            <Dynamic component={local.renderIcon!} />
          </SideNavIcon>
        </Show>
        <span class="cds--side-nav__link-text">{local.children}</span>
      </a>
    </li>
  );
}

export function SideNavMenu(props: { class?: string; title: JSX.Element; renderIcon?: CarbonIcon; defaultExpanded?: boolean; isActive?: boolean; large?: boolean; tabIndex?: number; children?: JSX.Element }) {
  const nav = useContext(SideNavContext);
  const [expanded, setExpanded] = createSignal(Boolean(props.defaultExpanded));
  let reopen = false;
  // A rail closes its menus when it collapses and reopens them when it expands again.
  const track = () => {
    if (!nav.isRail()) return;
    if (!nav.expanded() && expanded()) {
      setExpanded(false);
      reopen = true;
    } else if (nav.expanded() && reopen) {
      setExpanded(true);
      reopen = false;
    }
  };
  createEffect(track);
  return (
    <li
      class={cx('cds--side-nav__item', { 'cds--side-nav__item--active': props.isActive, 'cds--side-nav__item--icon': Boolean(props.renderIcon), 'cds--side-nav__item--large': props.large }, props.class)}
      onKeyDown={(event) => event.key === 'Escape' && setExpanded(false)}
    >
      <button aria-expanded={expanded()} class="cds--side-nav__submenu" {...tracked(props)} onClick={() => setExpanded(!expanded())} type="button" tabIndex={props.tabIndex ?? (!nav.expanded() && !nav.isRail() ? -1 : 0)}>
        <Show when={props.renderIcon}>
          <SideNavIcon>
            <Dynamic component={props.renderIcon!} />
          </SideNavIcon>
        </Show>
        <span class="cds--side-nav__submenu-title">{props.title}</span>
        <SideNavIcon class="cds--side-nav__submenu-chevron" small>
          <ChevronDown size={20} />
        </SideNavIcon>
      </button>
      <ul class="cds--side-nav__menu">{props.children}</ul>
    </li>
  );
}

export function SideNavMenuItem(props: JSX.AnchorHTMLAttributes<HTMLAnchorElement> & { isActive?: boolean }) {
  const [local, rest] = splitProps(props, ['class', 'isActive', 'children']);
  return (
    <li class={cx('cds--side-nav__menu-item', local.class)}>
      <a {...rest} class={cx('cds--side-nav__link', { 'cds--side-nav__link--current': local.isActive })}>
        <span class="cds--side-nav__link-text">{local.children}</span>
      </a>
    </li>
  );
}

export function SideNavDivider(props: { class?: string }) {
  return (
    <li class={cx('cds--side-nav__divider', props.class)}>
      <hr />
    </li>
  );
}
