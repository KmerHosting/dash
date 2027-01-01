import { createSignal, onCleanup, onMount, Show, type JSX } from 'solid-js';
import { Dynamic } from 'solid-js/web';
import { ButtonBaseLike } from './internal';
import type { CarbonIcon } from './icon';
import { CheckmarkFilled, Close, ErrorFilled, InformationFilled, InformationSquareFilled, WarningAltFilled, WarningFilled } from './icons';
import { cx, tracked } from './util';

export type NotificationKind = 'error' | 'info' | 'info-square' | 'success' | 'warning' | 'warning-alt';

const kindIcons: Record<NotificationKind, CarbonIcon> = {
  error: ErrorFilled,
  success: CheckmarkFilled,
  warning: WarningFilled,
  'warning-alt': WarningAltFilled,
  info: InformationFilled,
  'info-square': InformationSquareFilled,
};

function NotificationIcon(props: { kind: NotificationKind; class: string; description?: string }) {
  return <Dynamic component={kindIcons[props.kind] ?? InformationFilled} class={props.class} size={20} aria-label={props.description} />;
}

/** Closing a message counts under one key for the whole app, except in excluded ones. */
const closeKey = (props: object) => ('data-kh-notrack' in props ? tracked(props) : { 'data-kh-track': 'notification.close' });

type BaseProps = {
  kind?: NotificationKind;
  title?: JSX.Element;
  subtitle?: JSX.Element;
  lowContrast?: boolean;
  hideCloseButton?: boolean;
  role?: 'alert' | 'log' | 'status' | 'alertdialog';
  class?: string;
  children?: JSX.Element;
  onClose?: (event?: Event) => boolean | void;
  onCloseButtonClick?: (event: MouseEvent) => void;
  statusIconDescription?: string;
  'aria-label'?: string;
};

function useClosable(props: BaseProps) {
  const [open, setOpen] = createSignal(true);
  const close = (event?: Event) => {
    const keep = props.onClose?.(event) === false;
    if (!keep) setOpen(false);
  };
  return { open, close };
}

export function InlineNotification(props: BaseProps) {
  const { open, close } = useClosable(props);
  const kind = () => props.kind ?? 'error';
  return (
    <Show when={open()}>
      <div
        role={props.role ?? 'status'}
        class={cx(props.class, 'cds--inline-notification', `cds--inline-notification--${kind()}`, {
          'cds--inline-notification--low-contrast': props.lowContrast,
          'cds--inline-notification--hide-close-button': props.hideCloseButton,
        })}
      >
        <div class="cds--inline-notification__details">
          <NotificationIcon kind={kind()} class="cds--inline-notification__icon" />
          <div class="cds--inline-notification__text-wrapper">
            <Show when={props.title}>
              <div class="cds--inline-notification__title">{props.title}</div>
            </Show>
            <Show when={props.subtitle}>
              <div class="cds--inline-notification__subtitle">{props.subtitle}</div>
            </Show>
            {props.children}
          </div>
        </div>
        <Show when={!props.hideCloseButton}>
          <button
            type="button"
            class="cds--inline-notification__close-button"
            aria-label={props['aria-label'] ?? 'close notification'}
            title={props['aria-label'] ?? 'close notification'}
            {...closeKey(props)}
            onClick={(event) => {
              props.onCloseButtonClick?.(event);
              close(event);
            }}
          >
            <Close class="cds--inline-notification__close-icon" />
          </button>
        </Show>
      </div>
    </Show>
  );
}

export function ToastNotification(props: BaseProps & { caption?: JSX.Element; timeout?: number }) {
  const { open, close } = useClosable(props);
  const kind = () => props.kind ?? 'error';
  onMount(() => {
    if (!props.timeout) return;
    const timer = window.setTimeout(() => close(), props.timeout);
    onCleanup(() => window.clearTimeout(timer));
  });
  return (
    <Show when={open()}>
      <div
        role={props.role ?? 'status'}
        class={cx(props.class, 'cds--toast-notification', `cds--toast-notification--${kind()}`, {
          'cds--toast-notification--low-contrast': props.lowContrast,
        })}
      >
        <NotificationIcon kind={kind()} class="cds--toast-notification__icon" />
        <div class="cds--toast-notification__details">
          <Show when={props.title}>
            <div class="cds--toast-notification__title">{props.title}</div>
          </Show>
          <Show when={props.subtitle}>
            <div class="cds--toast-notification__subtitle">{props.subtitle}</div>
          </Show>
          <Show when={props.caption}>
            <div class="cds--toast-notification__caption">{props.caption}</div>
          </Show>
          {props.children}
        </div>
        <Show when={!props.hideCloseButton}>
          <button
            type="button"
            class="cds--toast-notification__close-button"
            aria-label={props['aria-label'] ?? 'close notification'}
            title={props['aria-label'] ?? 'close notification'}
            {...closeKey(props)}
            onClick={(event) => {
              props.onCloseButtonClick?.(event);
              close(event);
            }}
          >
            <Close class="cds--toast-notification__close-icon" />
          </button>
        </Show>
      </div>
    </Show>
  );
}

export function ActionableNotification(
  props: BaseProps & { actionButtonLabel?: string; onActionButtonClick?: (event: MouseEvent) => void; inline?: boolean; hasFocus?: boolean; closeOnEscape?: boolean },
) {
  const { open, close } = useClosable(props);
  const kind = () => props.kind ?? 'error';
  return (
    <Show when={open()}>
      <div
        role={props.role ?? 'alertdialog'}
        class={cx(props.class, 'cds--actionable-notification', `cds--actionable-notification--${kind()}`, {
          'cds--actionable-notification--toast': !props.inline,
          'cds--actionable-notification--low-contrast': props.lowContrast,
          'cds--actionable-notification--hide-close-button': props.hideCloseButton,
        })}
        onKeyDown={(event) => {
          if (props.closeOnEscape !== false && event.key === 'Escape') close(event);
        }}
      >
        <div class="cds--actionable-notification__details">
          <NotificationIcon kind={kind()} class="cds--inline-notification__icon" />
          <div class="cds--actionable-notification__text-wrapper">
            <div class="cds--actionable-notification__content">
              <Show when={props.title}>
                <div class="cds--actionable-notification__title">{props.title}</div>
              </Show>
              <Show when={props.subtitle}>
                <div class="cds--actionable-notification__subtitle">{props.subtitle}</div>
              </Show>
              {props.children}
            </div>
          </div>
        </div>
        <div class="cds--actionable-notification__button-wrapper">
          <Show when={props.actionButtonLabel}>
            <ButtonBaseLike kind={props.inline ? 'ghost' : 'tertiary'} size="sm" class="cds--actionable-notification__action-button" {...tracked(props)} onClick={(event) => props.onActionButtonClick?.(event)}>
              {props.actionButtonLabel}
            </ButtonBaseLike>
          </Show>
          <Show when={!props.hideCloseButton}>
            <button
              type="button"
              class="cds--actionable-notification__close-button"
              aria-label={props['aria-label'] ?? 'close notification'}
              title={props['aria-label'] ?? 'close notification'}
              {...closeKey(props)}
              onClick={(event) => {
                props.onCloseButtonClick?.(event);
                close(event);
              }}
            >
              <Close class="cds--actionable-notification__close-icon" />
            </button>
          </Show>
        </div>
      </div>
    </Show>
  );
}
