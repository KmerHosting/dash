import { createEffect, createSignal, onCleanup, Show, splitProps, type JSX } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import type { CarbonIcon } from './icon';
import { Checkmark, Copy as CopyIcon } from './icons';
import { cx, tracked, uid } from './util';

export type ButtonKind =
  | 'primary'
  | 'secondary'
  | 'danger'
  | 'ghost'
  | 'danger--primary'
  | 'danger--ghost'
  | 'danger--tertiary'
  | 'tertiary';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

type Common = {
  kind?: ButtonKind;
  size?: ButtonSize;
  renderIcon?: CarbonIcon;
  iconDescription?: string;
  hasIconOnly?: boolean;
  isExpressive?: boolean;
  isSelected?: boolean;
  dangerDescription?: string;
  tooltipPosition?: 'top' | 'right' | 'bottom' | 'left';
  tooltipAlignment?: 'start' | 'center' | 'end';
  class?: string;
  children?: JSX.Element;
};

export type ButtonProps = Common &
  Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
    href?: string;
    target?: string;
    rel?: string;
    download?: string | boolean;
    ref?: HTMLButtonElement | ((el: HTMLButtonElement) => void);
  };

function buttonClass(props: Common & { disabled?: boolean }, extra?: string) {
  const size = props.size;
  return cx(extra, props.class, {
    'cds--btn': true,
    'cds--btn--xs': size === 'xs' && !props.isExpressive,
    'cds--btn--sm': size === 'sm' && !props.isExpressive,
    'cds--btn--md': size === 'md' && !props.isExpressive,
    'cds--btn--lg': size === 'lg' && !props.isExpressive,
    'cds--btn--xl': size === 'xl',
    'cds--btn--2xl': size === '2xl',
    [`cds--layout--size-${size}`]: Boolean(size),
    [`cds--btn--${props.kind ?? 'primary'}`]: true,
    'cds--btn--disabled': Boolean(props.disabled),
    'cds--btn--expressive': Boolean(props.isExpressive),
    'cds--btn--icon-only': Boolean(props.hasIconOnly),
    'cds--btn--selected': Boolean(props.hasIconOnly && props.isSelected && props.kind === 'ghost'),
  });
}

/** Carbon Button: a `<button>`, or an `<a>` when `href` is set. Icon-only buttons get a tooltip. */
export function Button(props: ButtonProps) {
  if (props.hasIconOnly) return <IconOnlyButton {...props} />;
  return <ButtonBase {...props} />;
}

function ButtonBase(props: ButtonProps) {
  const [local, rest] = splitProps(props, [
    'kind',
    'size',
    'renderIcon',
    'iconDescription',
    'hasIconOnly',
    'isExpressive',
    'isSelected',
    'dangerDescription',
    'tooltipPosition',
    'tooltipAlignment',
    'class',
    'children',
    'href',
    'type',
    'disabled',
  ]);
  const dangerId = uid('danger-description');
  const hasDanger = () =>
    ['danger', 'danger--tertiary', 'danger--ghost'].includes(local.kind ?? '') && Boolean(local.dangerDescription);
  const content = () => (
    <>
      <Show when={hasDanger()}>
        <span id={dangerId} class="cds--visually-hidden">
          {local.dangerDescription}
        </span>
      </Show>
      {local.children}
      <Show when={local.renderIcon}>
        {(icon) => (
          <Dynamic
            component={icon()}
            aria-label={local.iconDescription}
            class="cds--btn__icon"
            aria-hidden="true"
          />
        )}
      </Show>
    </>
  );
  return (
    <Show
      when={local.href && !local.disabled}
      fallback={
        <button
          {...rest}
          class={buttonClass(local)}
          disabled={local.disabled}
          type={local.type ?? 'button'}
          aria-describedby={hasDanger() ? dangerId : rest['aria-describedby']}
          aria-pressed={rest['aria-pressed'] ?? (local.hasIconOnly && local.kind === 'ghost' ? local.isSelected : undefined)}
        >
          {content()}
        </button>
      }
    >
      <a {...(rest as JSX.AnchorHTMLAttributes<HTMLAnchorElement>)} class={buttonClass(local)} href={local.href}>
        {content()}
      </a>
    </Show>
  );
}

function tooltipAlign(position: Common['tooltipPosition'] = 'top', alignment: Common['tooltipAlignment'] = 'center') {
  if (position === 'left' || position === 'right') return position;
  if (alignment === 'end') return `${position}-end`;
  if (alignment === 'start') return `${position}-start`;
  return position;
}

function IconOnlyButton(props: ButtonProps) {
  const [local, rest] = splitProps(props, ['renderIcon', 'iconDescription', 'tooltipPosition', 'tooltipAlignment', 'children']);
  return (
    <IconButton
      {...rest}
      label={local.iconDescription ?? ''}
      align={tooltipAlign(local.tooltipPosition, local.tooltipAlignment)}
    >
      <Show when={local.renderIcon} fallback={local.children}>
        {(icon) => <Dynamic component={icon()} />}
      </Show>
    </IconButton>
  );
}

export type TooltipProps = {
  label: JSX.Element;
  align?: string;
  class?: string;
  highContrast?: boolean;
  dropShadow?: boolean;
  enterDelayMs?: number;
  leaveDelayMs?: number;
  closeOnActivation?: boolean;
  children: JSX.Element;
};

/** Carbon Tooltip: a popover that opens on hover and keyboard focus of its trigger. */
export function Tooltip(props: TooltipProps) {
  const [open, setOpen] = createSignal(false);
  const id = uid('tooltip');
  let timer: number | undefined;
  const later = (value: boolean, delay: number) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => setOpen(value), delay);
  };
  onCleanup(() => window.clearTimeout(timer));
  // As Carbon does on the cloned trigger: a label names it (aria-labelledby), no label leaves a
  // description (aria-describedby), unless the trigger brings its own.
  let wrapper: HTMLDivElement | undefined;
  createEffect(() => {
    const trigger = wrapper?.firstElementChild;
    if (!trigger) return;
    const [attribute, other] = props.label ? ['aria-labelledby', 'aria-describedby'] : ['aria-describedby', 'aria-labelledby'];
    if (trigger.getAttribute(other) === id) trigger.removeAttribute(other);
    if (!trigger.hasAttribute(attribute)) trigger.setAttribute(attribute, id);
  });
  return (
    <span
      class={cx(
        'cds--popover-container',
        'cds--popover--caret',
        {
          'cds--popover--drop-shadow': Boolean(props.dropShadow),
          'cds--popover--high-contrast': props.highContrast !== false,
          'cds--popover--open': open(),
        },
        `cds--popover--${props.align ?? 'top'}`,
        'cds--tooltip',
        props.class,
      )}
      onMouseLeave={() => later(false, props.leaveDelayMs ?? 100)}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open()) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <div
        ref={wrapper}
        class="cds--tooltip-trigger__wrapper"
        onMouseEnter={() => later(true, props.enterDelayMs ?? 100)}
        onFocusIn={() => setOpen(true)}
        onFocusOut={() => setOpen(false)}
        onClick={() => {
          if (props.closeOnActivation !== false) setOpen(false);
        }}
      >
        {props.children}
      </div>
      <span aria-hidden={open() ? 'false' : 'true'} class="cds--popover" id={id} role="tooltip" onMouseEnter={() => window.clearTimeout(timer)}>
        <span class="cds--popover-content cds--tooltip-content">{props.label}</span>
        <span class="cds--popover-caret" />
      </span>
    </span>
  );
}

export type IconButtonProps = Omit<ButtonProps, 'hasIconOnly'> & {
  label: string;
  align?: string;
  wrapperClasses?: string;
  highContrast?: boolean;
  dropShadow?: boolean;
  enterDelayMs?: number;
  leaveDelayMs?: number;
  closeOnActivation?: boolean;
  badgeCount?: number;
};

/** Carbon IconButton: an icon-only button with its label as tooltip. */
export function IconButton(props: IconButtonProps) {
  const [local, rest] = splitProps(props, [
    'label',
    'align',
    'wrapperClasses',
    'highContrast',
    'dropShadow',
    'enterDelayMs',
    'leaveDelayMs',
    'closeOnActivation',
    'badgeCount',
    'children',
    'kind',
  ]);
  return (
    <Tooltip
      label={local.label}
      align={local.align}
      class={cx(local.wrapperClasses, 'cds--icon-tooltip', { 'cds--icon-tooltip--disabled': Boolean(rest.disabled) })}
      highContrast={local.highContrast}
      dropShadow={local.dropShadow}
      enterDelayMs={local.enterDelayMs}
      leaveDelayMs={local.leaveDelayMs}
      closeOnActivation={local.closeOnActivation}
    >
      <ButtonBase {...rest} kind={local.kind ?? 'primary'} hasIconOnly>
        {local.children}
        <Show when={!rest.disabled && local.badgeCount !== undefined}>
          <div class="cds--badge-indicator">{local.badgeCount && local.badgeCount > 0 ? local.badgeCount : ''}</div>
        </Show>
      </ButtonBase>
    </Tooltip>
  );
}

/** Carbon CopyButton: icon button that shows "Copied!" for a moment. */
export function CopyButton(props: {
  iconDescription?: string;
  feedback?: string;
  feedbackTimeout?: number;
  onClick?: (event: MouseEvent) => void;
  class?: string;
  align?: string;
  kind?: ButtonKind;
  size?: ButtonSize;
}) {
  const [copied, setCopied] = createSignal(false);
  let timer: number | undefined;
  onCleanup(() => window.clearTimeout(timer));
  return (
    <IconButton
      class={cx(props.class, 'cds--copy-btn', { 'cds--copy-btn--animating': copied(), 'cds--copy-btn--fade-in': copied() })}
      label={copied() ? props.feedback ?? 'Copied!' : props.iconDescription ?? 'Copy to clipboard'}
      align={props.align ?? 'bottom'}
      kind={props.kind ?? 'ghost'}
      size={props.size}
      closeOnActivation={false}
      {...tracked(props)}
      onClick={(event) => {
        setCopied(true);
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setCopied(false), props.feedbackTimeout ?? 2000);
        props.onClick?.(event);
      }}
    >
      <Show when={copied()} fallback={<CopyIcon class="cds--snippet__icon" />}>
        <Checkmark class="cds--snippet__icon" />
      </Show>
    </IconButton>
  );
}

export function ButtonSkeleton(props: { size?: ButtonSize; small?: boolean; class?: string; href?: string }) {
  return (
    <div
      class={cx(props.class, 'cds--skeleton', 'cds--btn', {
        'cds--btn--sm': props.small || props.size === 'sm',
        'cds--btn--md': props.size === 'md',
        'cds--btn--lg': props.size === 'lg',
        'cds--btn--xl': props.size === 'xl',
        'cds--btn--2xl': props.size === '2xl',
      })}
    />
  );
}
