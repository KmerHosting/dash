import { createContext, createEffect, on, onCleanup, Show, splitProps, useContext, type JSX } from 'solid-js';
import { IconButton } from './button';
import { ButtonBaseLike } from './internal';
import { Close } from './icons';
import { cx, LayerContext, layerLevels, tabbable, tracked, uid, useLayerLevel, type Tracked } from './util';

type ModalSize = 'xs' | 'sm' | 'md' | 'lg';

let openModals = 0;
function trackBodyClass(open: () => boolean) {
  let counted = false;
  createEffect(() => {
    const now = open();
    if (now && !counted) {
      openModals += 1;
      counted = true;
    } else if (!now && counted) {
      openModals -= 1;
      counted = false;
    }
    document.body.classList.toggle('cds--body--with-modal-open', openModals > 0);
  });
  onCleanup(() => {
    if (counted) openModals -= 1;
    document.body.classList.toggle('cds--body--with-modal-open', openModals > 0);
  });
}

/** Focus trap and initial focus shared by Modal and ComposedModal. */
function useDialogFocus(options: {
  open: () => boolean;
  container: () => HTMLElement | undefined;
  primaryFocus: () => string | undefined;
  fallback: () => HTMLElement | null | undefined;
  onEscape: (event: KeyboardEvent) => void;
}) {
  let launcher: Element | null = null;
  createEffect(
    on(options.open, (open, wasOpen) => {
      if (open) {
        launcher = document.activeElement;
        requestAnimationFrame(() => {
          const container = options.container();
          if (!container) return;
          const target =
            (options.primaryFocus() ? container.querySelector<HTMLElement>(options.primaryFocus()!) : null) ?? options.fallback() ?? container.querySelector<HTMLElement>(tabbable);
          target?.focus();
        });
      } else if (wasOpen && launcher instanceof HTMLElement) {
        const element = launcher;
        setTimeout(() => element.focus());
      }
    }),
  );
  const keydown = (event: KeyboardEvent) => {
    if (!options.open()) return;
    const container = options.container();
    if (!container) return;
    // Only the topmost visible modal reacts.
    const visible = Array.from(document.querySelectorAll('.cds--modal.is-visible'));
    if (visible[visible.length - 1] !== container.closest('.cds--modal')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      options.onEscape(event);
      return;
    }
    if (event.key === 'Tab') {
      const items = Array.from(container.querySelectorAll<HTMLElement>(tabbable)).filter((element) => element.offsetParent !== null || element === document.activeElement);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };
  document.addEventListener('keydown', keydown);
  onCleanup(() => document.removeEventListener('keydown', keydown));
}

export type ModalProps = {
  open?: boolean;
  modalHeading?: JSX.Element;
  modalLabel?: JSX.Element;
  primaryButtonText?: JSX.Element;
  secondaryButtonText?: JSX.Element;
  secondaryButtons?: Array<{ buttonText: JSX.Element; onClick: (event: MouseEvent) => void }>;
  onRequestSubmit?: (event: MouseEvent) => void;
  onRequestClose?: (event: Event) => void;
  onSecondarySubmit?: (event: MouseEvent) => void;
  primaryButtonDisabled?: boolean;
  passiveModal?: boolean;
  danger?: boolean;
  alert?: boolean;
  size?: ModalSize;
  class?: string;
  hasScrollingContent?: boolean;
  preventCloseOnClickOutside?: boolean;
  selectorPrimaryFocus?: string;
  closeButtonLabel?: string;
  'aria-label'?: string;
  modalAriaLabel?: string;
  isFullWidth?: boolean;
  children?: JSX.Element;
};

/** Carbon Modal (always rendered, shown with `is-visible`, like the React component). */
export function Modal(props: ModalProps) {
  const headingId = uid('modal-heading');
  const labelId = uid('modal-label');
  const bodyId = uid('modal-body');
  let container: HTMLDivElement | undefined;
  let primary: HTMLButtonElement | undefined;
  let closeButton: HTMLButtonElement | undefined;
  const open = () => Boolean(props.open);
  trackBodyClass(open);
  const close = (event: Event) => props.onRequestClose?.(event);
  useDialogFocus({
    open,
    container: () => container,
    primaryFocus: () => props.selectorPrimaryFocus ?? '[data-modal-primary-focus]',
    fallback: () => (props.danger ? container?.querySelector<HTMLElement>('.cds--btn--secondary') : null) ?? (props.passiveModal ? closeButton : primary),
    onEscape: close,
  });
  const ariaLabel = () =>
    props['aria-label'] ?? (typeof props.modalLabel === 'string' ? props.modalLabel : undefined) ?? props.modalAriaLabel ?? (typeof props.modalHeading === 'string' ? props.modalHeading : undefined);
  const closeButtonEl = (
    <div class="cds--modal-close-button">
      <IconButton
        ref={(el: HTMLButtonElement) => (closeButton = el)}
        class="cds--modal-close"
        label={props.closeButtonLabel ?? 'Close'}
        aria-label={props.closeButtonLabel ?? 'Close'}
        align="left"
        kind="ghost"
        {...tracked(props, 'close')}
        onClick={(event) => close(event)}
      >
        <Close size={20} aria-hidden="true" tabIndex={-1} class="cds--modal-close__icon" />
      </IconButton>
    </div>
  );
  return (
    <div
      role="presentation"
      class={cx(
        'cds--layer-one',
        'cds--modal',
        { 'cds--modal-tall': !props.passiveModal, 'is-visible': open(), 'cds--modal--danger': props.danger },
        props.class,
      )}
      onClick={(event) => {
        const outside = container && event.target instanceof Node && !container.contains(event.target);
        if (outside && ((props.passiveModal && !props.preventCloseOnClickOutside) || (!props.passiveModal && props.preventCloseOnClickOutside === false))) close(event);
      }}
    >
      <LayerContext.Provider value={1}>
        <div
          ref={container}
          role={props.alert ? (props.passiveModal ? 'alert' : 'alertdialog') : 'dialog'}
          aria-describedby={props.alert && !props.passiveModal ? bodyId : undefined}
          class={cx('cds--modal-container', { [`cds--modal-container--${props.size}`]: Boolean(props.size), 'cds--modal-container--full-width': props.isFullWidth })}
          aria-label={ariaLabel()}
          aria-modal="true"
          data-kh-zone="dialog"
          tabIndex={-1}
          data-kh-notrack={tracked(props)['data-kh-notrack']}
        >
          <div class="cds--modal-header">
            <Show when={props.passiveModal}>{closeButtonEl}</Show>
            <Show when={props.modalLabel}>
              <h2 id={labelId} class="cds--modal-header__label">
                {props.modalLabel}
              </h2>
            </Show>
            <h2 id={headingId} class="cds--modal-header__heading">
              {props.modalHeading}
            </h2>
            <Show when={!props.passiveModal}>{closeButtonEl}</Show>
          </div>
          <div
            id={bodyId}
            class={cx('cds--layer-two', 'cds--modal-content', { 'cds--modal-scroll-content': props.hasScrollingContent })}
            tabIndex={props.hasScrollingContent ? 0 : undefined}
            role={props.hasScrollingContent ? 'region' : undefined}
            aria-label={props.hasScrollingContent ? ariaLabel() : undefined}
            aria-labelledby={props.hasScrollingContent ? (props.modalLabel ? labelId : headingId) : undefined}
          >
            <LayerContext.Provider value={2}>{props.children}</LayerContext.Provider>
          </div>
          <Show when={!props.passiveModal}>
            <div class={cx('cds--btn-set', 'cds--modal-footer', { 'cds--modal-footer--three-button': props.secondaryButtons?.length === 2 })}>
              <Show
                when={props.secondaryButtons && props.secondaryButtons.length <= 2}
                fallback={
                  <Show when={props.secondaryButtonText}>
                    <ButtonBaseLike kind="secondary" {...tracked(props, 'cancel')} onClick={(event) => (props.onSecondarySubmit ? props.onSecondarySubmit(event) : close(event))}>
                      {props.secondaryButtonText}
                    </ButtonBaseLike>
                  </Show>
                }
              >
                {props.secondaryButtons!.map((button, index) => (
                  <ButtonBaseLike kind="secondary" {...tracked(props, `choice_${index + 1}`)} onClick={button.onClick}>
                    {button.buttonText}
                  </ButtonBaseLike>
                ))}
              </Show>
              <ButtonBaseLike
                ref={(el) => (primary = el)}
                kind={props.danger ? 'danger' : 'primary'}
                disabled={props.primaryButtonDisabled}
                {...tracked(props, 'confirm')}
                onClick={(event) => props.onRequestSubmit?.(event)}
              >
                {props.primaryButtonText}
              </ButtonBaseLike>
            </div>
          </Show>
        </div>
      </LayerContext.Provider>
    </div>
  );
}

type ComposedContext = { close: (event: Event) => void; danger: () => boolean; tracked: (part: string) => Tracked };
const ComposedModalContext = createContext<ComposedContext>({ close: () => undefined, danger: () => false, tracked: () => ({}) });

export type ComposedModalProps = {
  open?: boolean;
  onClose?: (event: Event) => unknown;
  size?: ModalSize;
  danger?: boolean;
  class?: string;
  containerClassName?: string;
  preventCloseOnClickOutside?: boolean;
  selectorPrimaryFocus?: string;
  isFullWidth?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  children?: JSX.Element;
};

/** Carbon ComposedModal: a modal built from ModalHeader, ModalBody and ModalFooter. */
export function ComposedModal(props: ComposedModalProps) {
  let container: HTMLDivElement | undefined;
  const open = () => Boolean(props.open);
  trackBodyClass(open);
  const close = (event: Event) => {
    props.onClose?.(event);
  };
  useDialogFocus({
    open,
    container: () => container,
    primaryFocus: () => props.selectorPrimaryFocus ?? '[data-modal-primary-focus]',
    fallback: () =>
      (props.danger ? container?.querySelector<HTMLElement>('.cds--btn--secondary') : null) ??
      container?.querySelector<HTMLElement>('.cds--modal-footer .cds--btn--primary, .cds--modal-footer .cds--btn--danger') ??
      container?.querySelector<HTMLElement>('.cds--modal-close'),
    onEscape: close,
  });
  let downTarget: EventTarget | null = null;
  return (
    <div
      role="presentation"
      class={cx('cds--layer-one', 'cds--modal', { 'is-visible': open(), 'cds--modal--danger': props.danger }, props.class)}
      onMouseDown={(event) => (downTarget = event.target)}
      onClick={(event) => {
        if (!container || !(event.target instanceof Node)) return;
        const passive = !container.querySelector('.cds--modal-footer');
        const outside = !container.contains(event.target) && !(downTarget instanceof Node && container.contains(downTarget));
        if (outside && ((passive && !props.preventCloseOnClickOutside) || (!passive && props.preventCloseOnClickOutside === false))) close(event);
      }}
    >
      <LayerContext.Provider value={1}>
        <ComposedModalContext.Provider value={{ close, danger: () => Boolean(props.danger), tracked: (part) => tracked(props, part) }}>
          <div
            ref={container}
            role="dialog"
            aria-modal="true"
            data-kh-zone="dialog"
            aria-label={props['aria-label']}
            aria-labelledby={props['aria-labelledby']}
            tabIndex={-1}
            data-kh-notrack={tracked(props)['data-kh-notrack']}
            class={cx('cds--modal-container', props.containerClassName, {
              [`cds--modal-container--${props.size}`]: Boolean(props.size),
              'cds--modal-container--full-width': props.isFullWidth,
            })}
          >
            {props.children}
          </div>
        </ComposedModalContext.Provider>
      </LayerContext.Provider>
    </div>
  );
}

export function ModalHeader(props: {
  title?: JSX.Element;
  label?: JSX.Element;
  class?: string;
  iconDescription?: string;
  closeModal?: (event: Event) => void;
  buttonOnClick?: (event: MouseEvent) => void;
  children?: JSX.Element;
}) {
  const context = useContext(ComposedModalContext);
  return (
    <div class={cx('cds--modal-header', props.class)}>
      <Show when={props.label}>
        <h2 class="cds--modal-header__label cds--type-delta">{props.label}</h2>
      </Show>
      <Show when={props.title}>
        <h2 class="cds--modal-header__heading cds--type-beta">{props.title}</h2>
      </Show>
      {props.children}
      <div class="cds--modal-close-button">
        <IconButton
          class="cds--modal-close"
          label={props.iconDescription ?? 'Close'}
          aria-label={props.iconDescription ?? 'Close'}
          align="left"
          kind="ghost"
          {...context.tracked('close')}
          onClick={(event) => {
            (props.closeModal ?? context.close)(event);
            props.buttonOnClick?.(event);
          }}
        >
          <Close size={20} aria-hidden="true" tabIndex={-1} class="cds--modal-close__icon" />
        </IconButton>
      </div>
    </div>
  );
}

export function ModalBody(props: JSX.HTMLAttributes<HTMLDivElement> & { hasScrollingContent?: boolean; hasForm?: boolean }) {
  const [local, rest] = splitProps(props, ['class', 'hasScrollingContent', 'hasForm', 'children']);
  const level = useLayerLevel();
  return (
    <div
      {...rest}
      class={cx(`cds--layer-${layerLevels[level]}`, 'cds--modal-content', { 'cds--modal-content--with-form': local.hasForm, 'cds--modal-scroll-content': local.hasScrollingContent }, local.class)}
      tabIndex={local.hasScrollingContent ? 0 : undefined}
      role={local.hasScrollingContent ? 'region' : undefined}
    >
      <LayerContext.Provider value={Math.min(2, level + 1)}>{local.children}</LayerContext.Provider>
    </div>
  );
}

export function ModalFooter(props: {
  class?: string;
  primaryButtonText?: JSX.Element;
  secondaryButtonText?: JSX.Element;
  primaryButtonDisabled?: boolean;
  danger?: boolean;
  onRequestSubmit?: (event: MouseEvent) => void;
  onRequestClose?: (event: MouseEvent) => void;
  children?: JSX.Element;
}) {
  const context = useContext(ComposedModalContext);
  return (
    <div class={cx('cds--btn-set', 'cds--modal-footer', props.class)}>
      <Show when={props.secondaryButtonText}>
        <ButtonBaseLike
          kind="secondary"
          {...context.tracked('cancel')}
          onClick={(event) => {
            props.onRequestClose?.(event);
            context.close(event);
          }}
        >
          {props.secondaryButtonText}
        </ButtonBaseLike>
      </Show>
      <Show when={props.primaryButtonText}>
        <ButtonBaseLike kind={props.danger || context.danger() ? 'danger' : 'primary'} disabled={props.primaryButtonDisabled} {...context.tracked('confirm')} onClick={(event) => props.onRequestSubmit?.(event)}>
          {props.primaryButtonText}
        </ButtonBaseLike>
      </Show>
      {props.children}
    </div>
  );
}
