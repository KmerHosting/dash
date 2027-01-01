import { tr } from "@/lib/ui-i18n";
import { children, createEffect, createMemo, createSignal, For, on, onCleanup, onMount, Show, splitProps, type JSX } from 'solid-js';
import { ChevronDown, Close, Search as SearchIcon, View, ViewOff, WarningAltFilled, WarningFilled, Checkmark, Add, Subtract } from './icons';
import { Tooltip } from './button';
import type { ButtonKind, ButtonSize } from './button';
import { cx, tracked, uid } from './util';

/** The event shape ported handlers read: `event.target.value`, `event.currentTarget`. */
export type FieldEvent<T extends HTMLElement> = Event & { target: T; currentTarget: T };

type Validation = {
  invalid?: boolean;
  invalidText?: JSX.Element;
  warn?: boolean;
  warnText?: JSX.Element;
  readOnly?: boolean;
  disabled?: boolean;
};

function normalized(id: string, props: Validation) {
  const disabled = !props.readOnly && Boolean(props.disabled);
  const invalid = !props.readOnly && !props.disabled && Boolean(props.invalid);
  const warn = !props.readOnly && !props.invalid && !props.disabled && Boolean(props.warn);
  return { disabled, invalid, warn, invalidId: `${id}-error-msg`, warnId: `${id}-warn-msg`, helperId: `${id}-helper-text` };
}

function Requirement(props: { id: string; children: JSX.Element }) {
  return (
    <div class="cds--form-requirement" id={props.id}>
      {props.children}
    </div>
  );
}

export function Form(props: JSX.FormHTMLAttributes<HTMLFormElement>) {
  const [local, rest] = splitProps(props, ['class']);
  return <form {...rest} class={cx('cds--form', local.class)} />;
}

export type TextInputProps = Validation &
  Omit<JSX.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'size'> & {
    id: string;
    labelText?: JSX.Element;
    hideLabel?: boolean;
    helperText?: JSX.Element;
    size?: 'sm' | 'md' | 'lg';
    inline?: boolean;
    light?: boolean;
    enableCounter?: boolean;
    maxCount?: number;
    onChange?: (event: FieldEvent<HTMLInputElement>) => void;
    ref?: HTMLInputElement | ((el: HTMLInputElement) => void);
    /** A 16px icon drawn inside the field, before the text (KmerHosting addition). */
    leadingIcon?: JSX.Element;
  };

/** Carbon TextInput. `onChange` fires on every keystroke, like React's. */
export function TextInput(props: TextInputProps) {
  const [local, rest] = splitProps(props, [
    'id',
    'class',
    'labelText',
    'hideLabel',
    'helperText',
    'size',
    'inline',
    'light',
    'enableCounter',
    'maxCount',
    'invalid',
    'invalidText',
    'warn',
    'warnText',
    'readOnly',
    'disabled',
    'onChange',
    'type',
    'leadingIcon',
  ]);
  const state = () => normalized(local.id, local);
  const [count, setCount] = createSignal(String(rest.value ?? '').length);
  createEffect(on(() => rest.value, (value) => setCount(String(value ?? '').length)));
  const helper = () =>
    local.helperText ? (
      <div id={state().helperId} class={cx('cds--form__helper-text', { 'cds--form__helper-text--disabled': state().disabled, 'cds--form__helper-text--inline': local.inline })}>
        {local.helperText}
      </div>
    ) : null;
  const validation = () =>
    state().invalid ? (
      <Requirement id={state().invalidId}>{local.invalidText}</Requirement>
    ) : state().warn ? (
      <Requirement id={state().warnId}>{local.warnText}</Requirement>
    ) : null;
  const labelWrapper = () => (
    <div class="cds--text-input__label-wrapper">
      <Show when={local.labelText !== undefined && local.labelText !== null}>
        <label
          for={local.id}
          class={cx('cds--label', {
            'cds--visually-hidden': local.hideLabel,
            'cds--label--disabled': state().disabled,
            'cds--label--inline': local.inline,
            [`cds--label--inline--${local.size}`]: local.inline && Boolean(local.size),
          })}
        >
          {local.labelText}
        </label>
      </Show>
      <Show when={local.enableCounter && local.maxCount}>
        <div class={cx('cds--label', { 'cds--label--disabled': local.disabled }, 'cds--text-input__label-counter')}>
          {`${count()}/${local.maxCount}`}
        </div>
      </Show>
    </div>
  );
  return (
    <div
      class={cx('cds--form-item', local.class, 'cds--text-input-wrapper', {
        'kh-field--icon': Boolean(local.leadingIcon),
        'cds--text-input-wrapper--readonly': local.readOnly,
        'cds--text-input-wrapper--light': local.light,
        'cds--text-input-wrapper--inline': local.inline,
        'cds--text-input-wrapper--inline--invalid': local.inline && state().invalid,
      })}
    >
      <Show when={local.inline} fallback={labelWrapper()}>
        <div class="cds--text-input__label-helper-wrapper">{labelWrapper()}</div>
      </Show>
      <div class={cx('cds--text-input__field-outer-wrapper', { 'cds--text-input__field-outer-wrapper--inline': local.inline })}>
        <div class={cx('cds--text-input__field-wrapper', { 'cds--text-input__field-wrapper--warning': state().warn })} data-invalid={state().invalid || undefined}>
          <Show when={local.leadingIcon}>
            <span class="kh-field-icon" aria-hidden="true">{local.leadingIcon}</span>
          </Show>
          <input
            {...rest}
            id={local.id}
            type={local.type ?? 'text'}
            title={rest.placeholder}
            disabled={state().disabled}
            readOnly={local.readOnly}
            maxLength={local.enableCounter ? local.maxCount : rest.maxLength}
            class={cx('cds--text-input', {
              'cds--text-input--light': local.light,
              'cds--text-input--invalid': state().invalid,
              'cds--text-input--warning': state().warn,
              [`cds--text-input--${local.size}`]: Boolean(local.size),
              [`cds--layout--size-${local.size}`]: Boolean(local.size),
            })}
            data-invalid={state().invalid || undefined}
            aria-invalid={state().invalid || undefined}
            aria-describedby={state().invalid ? state().invalidId : state().warn ? state().warnId : local.helperText ? state().helperId : rest['aria-describedby']}
            onInput={(event) => {
              if (state().disabled) return;
              setCount(event.currentTarget.value.length);
              local.onChange?.(event as unknown as FieldEvent<HTMLInputElement>);
            }}
          />
          <Show when={state().invalid}>
            <WarningFilled class="cds--text-input__invalid-icon" />
          </Show>
          <Show when={state().warn}>
            <WarningAltFilled class="cds--text-input__invalid-icon cds--text-input__invalid-icon--warning" />
          </Show>
          <span class="cds--text-input__counter-alert" role="alert" aria-live="assertive" aria-atomic="true" />
        </div>
        <Show when={!local.inline}>{validation() || helper()}</Show>
      </div>
      <Show when={local.inline}>
        <div class="cds--text-input__label-helper-wrapper">{validation() || helper()}</div>
      </Show>
    </div>
  );
}

export type PasswordInputProps = TextInputProps & {
  /** Small icon buttons shown inside the field, before the show/hide eye (two at most). */
  trailingActions?: JSX.Element;
  showPasswordLabel?: string;
  hidePasswordLabel?: string;
  tooltipPosition?: 'top' | 'right' | 'bottom' | 'left';
  tooltipAlignment?: 'start' | 'center' | 'end';
  onTogglePasswordVisibility?: (event: MouseEvent) => void;
};

/** Carbon PasswordInput with its show/hide toggle. */
export function PasswordInput(props: PasswordInputProps) {
  const [local, rest] = splitProps(props, [
    'id',
    'class',
    'labelText',
    'hideLabel',
    'helperText',
    'size',
    'inline',
    'light',
    'invalid',
    'invalidText',
    'warn',
    'warnText',
    'readOnly',
    'disabled',
    'onChange',
    'type',
    'showPasswordLabel',
    'hidePasswordLabel',
    'tooltipPosition',
    'tooltipAlignment',
    'onTogglePasswordVisibility',
    'enableCounter',
    'maxCount',
    'leadingIcon',
    'trailingActions',
  ]);
  const actions = children(() => local.trailingActions);
  const [inputType, setInputType] = createSignal<'password' | 'text'>(local.type === 'text' ? 'text' : 'password');
  const state = () => normalized(local.id, local);
  const visible = () => inputType() === 'text';
  const position = () => local.tooltipPosition ?? 'bottom';
  const alignment = () => local.tooltipAlignment ?? 'end';
  const align = () => {
    const p = position();
    if (p === 'left' || p === 'right') return p;
    return alignment() === 'center' ? p : `${p}-${alignment()}`;
  };
  const helper = () =>
    local.helperText ? (
      <div id={state().helperId} class={cx('cds--form__helper-text', { 'cds--form__helper-text--disabled': local.disabled, 'cds--form__helper-text--inline': local.inline })}>
        {local.helperText}
      </div>
    ) : null;
  const validation = () =>
    state().invalid ? (
      <Requirement id={state().invalidId}>{local.invalidText}</Requirement>
    ) : state().warn ? (
      <Requirement id={state().warnId}>{local.warnText}</Requirement>
    ) : null;
  const label = () => (
    <Show when={local.labelText !== undefined && local.labelText !== null}>
      <label
        for={local.id}
        class={cx('cds--label', {
          'cds--visually-hidden': local.hideLabel,
          'cds--label--disabled': local.disabled,
          'cds--label--inline': local.inline,
          [`cds--label--inline--${local.size}`]: local.inline && Boolean(local.size),
        })}
      >
        {local.labelText}
      </label>
    </Show>
  );
  return (
    <div
      class={cx('cds--form-item', 'cds--text-input-wrapper', 'cds--password-input-wrapper', {
        'kh-field--icon': Boolean(local.leadingIcon),
        'kh-field--actions': Boolean(actions()),
        'cds--text-input-wrapper--readonly': local.readOnly,
        'cds--text-input-wrapper--light': local.light,
        'cds--text-input-wrapper--inline': local.inline,
        'cds--text-input-wrapper--inline--invalid': local.inline && state().invalid,
      })}
    >
      <Show when={local.inline} fallback={label()}>
        <div class="cds--text-input__label-helper-wrapper">{label()}</div>
      </Show>
      <div class={cx('cds--text-input__field-outer-wrapper', { 'cds--text-input__field-outer-wrapper--inline': local.inline })}>
        <div
          class={cx('cds--text-input__field-wrapper', { 'cds--text-input__field-wrapper--warning': state().warn, [`cds--layout--size-${local.size}`]: Boolean(local.size) })}
          data-invalid={state().invalid || undefined}
        >
          <Show when={state().invalid}>
            <WarningFilled class="cds--text-input__invalid-icon" />
          </Show>
          <Show when={state().warn}>
            <WarningAltFilled class="cds--text-input__invalid-icon cds--text-input__invalid-icon--warning" />
          </Show>
          <Show when={local.leadingIcon}>
            <span class="kh-field-icon" aria-hidden="true">{local.leadingIcon}</span>
          </Show>
          <input
            {...rest}
            id={local.id}
            type={inputType()}
            disabled={local.disabled}
            readOnly={local.readOnly}
            data-toggle-password-visibility={inputType() === 'password'}
            class={cx('cds--text-input', 'cds--password-input', local.class, {
              'cds--text-input--light': local.light,
              'cds--text-input--invalid': state().invalid,
              'cds--text-input--warning': state().warn,
              [`cds--text-input--${local.size}`]: Boolean(local.size),
            })}
            data-invalid={state().invalid || undefined}
            aria-invalid={state().invalid || undefined}
            aria-describedby={state().invalid ? state().invalidId : state().warn ? state().warnId : local.helperText ? state().helperId : undefined}
            onInput={(event) => {
              if (!local.disabled) local.onChange?.(event as unknown as FieldEvent<HTMLInputElement>);
            }}
          />
          <Show when={actions()}>
            <span class="kh-field-actions">{actions()}</span>
          </Show>
          <Tooltip align={align()} class="cds--toggle-password-tooltip cds--icon-tooltip" label={visible() ? local.hidePasswordLabel ?? 'Hide password' : local.showPasswordLabel ?? 'Show password'}>
            <button
              type="button"
              data-kh-notrack=""
              class={cx('cds--text-input--password__visibility__toggle', 'cds--btn', 'cds--tooltip__trigger', 'cds--tooltip--a11y', `cds--tooltip--${position()}`, `cds--tooltip--align-${alignment()}`)}
              disabled={local.disabled}
              onClick={(event) => {
                setInputType(visible() ? 'password' : 'text');
                local.onTogglePasswordVisibility?.(event);
              }}
            >
              <Show when={visible()} fallback={<View class="cds--icon-visibility-on" />}>
                <ViewOff class="cds--icon-visibility-off" />
              </Show>
            </button>
          </Tooltip>
        </div>
        <Show when={!local.inline}>{validation() || helper()}</Show>
      </div>
      <Show when={local.inline}>
        <div class="cds--text-input__label-helper-wrapper">{validation() || helper()}</div>
      </Show>
    </div>
  );
}

export type TextAreaProps = Validation &
  Omit<JSX.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> & {
    id: string;
    labelText?: JSX.Element;
    hideLabel?: boolean;
    helperText?: JSX.Element;
    light?: boolean;
    enableCounter?: boolean;
    maxCount?: number;
    onChange?: (event: FieldEvent<HTMLTextAreaElement>) => void;
  };

export function TextArea(props: TextAreaProps) {
  const [local, rest] = splitProps(props, [
    'id',
    'class',
    'labelText',
    'hideLabel',
    'helperText',
    'light',
    'enableCounter',
    'maxCount',
    'invalid',
    'invalidText',
    'warn',
    'warnText',
    'readOnly',
    'disabled',
    'onChange',
    'rows',
    'cols',
  ]);
  const state = () => normalized(local.id, local);
  const [count, setCount] = createSignal(String(rest.value ?? '').length);
  createEffect(on(() => rest.value, (value) => setCount(String(value ?? '').length)));
  return (
    <div class={cx('cds--form-item', local.class)}>
      <div class="cds--text-area__label-wrapper">
        <Show when={local.labelText !== undefined && local.labelText !== null}>
          <label for={local.id} class={cx('cds--label', { 'cds--visually-hidden': local.hideLabel, 'cds--label--disabled': state().disabled })}>
            {local.labelText}
          </label>
        </Show>
        <Show when={local.enableCounter && local.maxCount}>
          <div class={cx('cds--label', { 'cds--label--disabled': state().disabled }, 'cds--text-area__label-counter')}>{`${count()}/${local.maxCount}`}</div>
        </Show>
      </div>
      <div
        class={cx('cds--text-area__wrapper', {
          'cds--text-area__wrapper--cols': Boolean(local.cols),
          'cds--text-area__wrapper--readonly': local.readOnly,
          'cds--text-area__wrapper--warn': state().warn,
        })}
        data-invalid={state().invalid || undefined}
      >
        <Show when={state().invalid}>
          <WarningFilled class="cds--text-area__invalid-icon" />
        </Show>
        <Show when={state().warn}>
          <WarningAltFilled class="cds--text-area__invalid-icon cds--text-area__invalid-icon--warning" />
        </Show>
        <textarea
          {...rest}
          id={local.id}
          rows={local.rows ?? 4}
          cols={local.cols}
          readOnly={local.readOnly}
          disabled={state().disabled}
          maxLength={local.enableCounter ? local.maxCount : rest.maxLength}
          class={cx('cds--text-area', { 'cds--text-area--light': local.light, 'cds--text-area--invalid': state().invalid, 'cds--text-area--warn': state().warn })}
          aria-invalid={state().invalid || undefined}
          aria-describedby={state().invalid ? state().invalidId : state().warn ? state().warnId : local.helperText ? state().helperId : undefined}
          onInput={(event) => {
            if (state().disabled) return;
            setCount(event.currentTarget.value.length);
            local.onChange?.(event as unknown as FieldEvent<HTMLTextAreaElement>);
          }}
        />
        <span class="cds--text-area__counter-alert" role="alert" aria-live="assertive" aria-atomic="true" />
      </div>
      <Show
        when={state().invalid || state().warn}
        fallback={
          <Show when={local.helperText}>
            <div id={state().helperId} class={cx('cds--form__helper-text', { 'cds--form__helper-text--disabled': state().disabled })}>
              {local.helperText}
            </div>
          </Show>
        }
      >
        <Requirement id={state().invalid ? state().invalidId : state().warnId}>{state().invalid ? local.invalidText : local.warnText}</Requirement>
      </Show>
    </div>
  );
}

export type SelectProps = Validation &
  Omit<JSX.SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'size'> & {
    id: string;
    labelText?: JSX.Element;
    hideLabel?: boolean;
    helperText?: JSX.Element;
    inline?: boolean;
    light?: boolean;
    size?: 'sm' | 'md' | 'lg';
    onChange?: (event: FieldEvent<HTMLSelectElement>) => void;
    children?: JSX.Element;
  };

export function Select(props: SelectProps) {
  const [local, rest] = splitProps(props, [
    'id',
    'class',
    'labelText',
    'hideLabel',
    'helperText',
    'inline',
    'light',
    'size',
    'invalid',
    'invalidText',
    'warn',
    'warnText',
    'readOnly',
    'disabled',
    'onChange',
    'children',
  ]);
  const state = () => normalized(local.id, local);
  // The browser keeps only a value that is already listed: the first one is set once the options are there.
  let element: HTMLSelectElement | undefined;
  onMount(() => {
    const chosen = [...(element?.options ?? [])].find((option) => option.value === String(rest.value));
    if (chosen) chosen.selected = true;
  });
  const input = () => (
    <>
      <select
        {...rest}
        ref={element}
        id={local.id}
        class="cds--select-input"
        disabled={state().disabled}
        aria-invalid={state().invalid || undefined}
        aria-describedby={state().invalid ? state().invalidId : state().warn ? state().warnId : local.helperText ? state().helperId : undefined}
        aria-readonly={local.readOnly || undefined}
        onChange={(event) => {
          if (!state().disabled && !local.readOnly) local.onChange?.(event as unknown as FieldEvent<HTMLSelectElement>);
        }}
      >
        {local.children}
      </select>
      <ChevronDown class="cds--select__arrow" />
      <Show when={state().invalid}>
        <WarningFilled class="cds--select__invalid-icon" />
      </Show>
      <Show when={state().warn}>
        <WarningAltFilled class="cds--select__invalid-icon cds--select__invalid-icon--warning" />
      </Show>
    </>
  );
  const message = () =>
    state().invalid ? (
      <Requirement id={state().invalidId}>{local.invalidText}</Requirement>
    ) : state().warn ? (
      <Requirement id={state().warnId}>{local.warnText}</Requirement>
    ) : local.helperText ? (
      <div id={state().helperId} class={cx('cds--form__helper-text', { 'cds--form__helper-text--disabled': state().disabled })}>
        {local.helperText}
      </div>
    ) : null;
  return (
    <div class={cx('cds--form-item', local.class)}>
      <div
        class={cx('cds--select', {
          'cds--select--inline': local.inline,
          'cds--select--light': local.light,
          'cds--select--invalid': state().invalid,
          'cds--select--disabled': state().disabled,
          'cds--select--readonly': local.readOnly,
          'cds--select--warning': state().warn,
          [`cds--select--${local.size}`]: Boolean(local.size),
          [`cds--layout--size-${local.size}`]: Boolean(local.size),
        })}
      >
        <Show when={local.labelText !== undefined && local.labelText !== null}>
          <label for={local.id} class={cx('cds--label', { 'cds--visually-hidden': local.hideLabel, 'cds--label--disabled': state().disabled })}>
            {local.labelText}
          </label>
        </Show>
        <Show
          when={local.inline}
          fallback={
            <>
              <div class="cds--select-input__wrapper" data-invalid={state().invalid || undefined}>
                {input()}
              </div>
              {message()}
            </>
          }
        >
          <div class="cds--select-input--inline__wrapper">
            <div class="cds--select-input__wrapper" data-invalid={state().invalid || undefined}>
              {input()}
            </div>
            {message()}
          </div>
        </Show>
      </div>
    </div>
  );
}

export function SelectItem(props: { value: string | number; text: string; disabled?: boolean; hidden?: boolean; class?: string }) {
  return (
    <option class={cx('cds--select-option', props.class)} value={props.value} disabled={props.disabled} hidden={props.hidden}>
      {props.text}
    </option>
  );
}

export type CheckboxProps = Validation & {
  id: string;
  labelText: JSX.Element;
  hideLabel?: boolean;
  helperText?: JSX.Element;
  checked?: boolean;
  defaultChecked?: boolean;
  indeterminate?: boolean;
  name?: string;
  value?: string;
  title?: string;
  class?: string;
  onChange?: (event: Event, data: { checked: boolean; id: string }) => void;
};

export function Checkbox(props: CheckboxProps) {
  const state = () => normalized(props.id, props);
  let input!: HTMLInputElement;
  createEffect(() => {
    if (input) input.indeterminate = Boolean(props.indeterminate);
  });
  return (
    <div
      class={cx('cds--form-item', 'cds--checkbox-wrapper', props.class, {
        'cds--checkbox-wrapper--readonly': props.readOnly,
        'cds--checkbox-wrapper--invalid': state().invalid,
        'cds--checkbox-wrapper--warning': state().warn,
      })}
    >
      <input
        ref={input}
        type="checkbox"
        class="cds--checkbox"
        {...tracked(props)}
        id={props.id}
        name={props.name}
        value={props.value}
        checked={props.checked ?? props.defaultChecked ?? false}
        disabled={state().disabled}
        aria-readonly={props.readOnly || undefined}
        aria-describedby={props.helperText ? state().helperId : undefined}
        onChange={(event) => {
          if (props.readOnly) {
            event.currentTarget.checked = Boolean(props.checked);
            return;
          }
          props.onChange?.(event, { checked: event.currentTarget.checked, id: props.id });
          // Controlled: keep the box in the state the owner decides.
          if (props.checked !== undefined) event.currentTarget.checked = Boolean(props.checked);
        }}
      />
      <label for={props.id} class="cds--checkbox-label" title={props.title}>
        <span class={cx('cds--checkbox-label-text', { 'cds--visually-hidden': props.hideLabel })}>{props.labelText}</span>
      </label>
      <div class="cds--checkbox__validation-msg">
        <Show when={state().invalid}>
          <WarningFilled class="cds--checkbox__invalid-icon" />
          <div class="cds--form-requirement">{props.invalidText}</div>
        </Show>
        <Show when={state().warn}>
          <WarningAltFilled class="cds--checkbox__invalid-icon cds--checkbox__invalid-icon--warning" />
          <div class="cds--form-requirement">{props.warnText}</div>
        </Show>
      </div>
      <Show when={props.helperText && !state().invalid && !state().warn}>
        <div id={state().helperId} class="cds--form__helper-text">
          {props.helperText}
        </div>
      </Show>
    </div>
  );
}

export type ToggleProps = {
  id: string;
  labelText?: JSX.Element;
  hideLabel?: boolean;
  labelA?: string;
  labelB?: string;
  toggled?: boolean;
  defaultToggled?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  size?: 'sm' | 'md';
  class?: string;
  'aria-labelledby'?: string;
  onToggle?: (checked: boolean) => void;
  onClick?: (event: MouseEvent) => void;
};

export function Toggle(props: ToggleProps) {
  const [inner, setInner] = createSignal(Boolean(props.defaultToggled));
  const checked = () => props.toggled ?? inner();
  const labelId = () => `${props.id}_label`;
  const isSm = () => props.size === 'sm';
  return (
    <div class={cx('cds--toggle', props.class, { 'cds--toggle--disabled': props.disabled, 'cds--toggle--readonly': props.readOnly })}>
      <button
        type="button"
        id={props.id}
        class="cds--toggle__button"
        role="switch"
        {...tracked(props)}
        aria-checked={checked()}
        aria-labelledby={props['aria-labelledby'] ?? (props.labelText ? labelId() : undefined)}
        disabled={props.disabled}
        onClick={(event) => {
          if (props.readOnly) return;
          const next = !checked();
          setInner(next);
          props.onToggle?.(next);
          props.onClick?.(event);
        }}
      />
      <label id={labelId()} for={props.id} class="cds--toggle__label">
        <Show when={props.labelText}>
          <span class={cx('cds--toggle__label-text', { 'cds--visually-hidden': props.hideLabel })}>{props.labelText}</span>
        </Show>
        <div class={cx('cds--toggle__appearance', { 'cds--toggle__appearance--sm': isSm() })}>
          <div class={cx('cds--toggle__switch', { 'cds--toggle__switch--checked': checked() })}>
            <Show when={isSm() && !props.readOnly}>
              <svg aria-hidden="true" version="1.1" viewBox="0 0 6 5" class="cds--toggle__check">
                <path d="M2.2 2.7L5 0 6 1 2.2 5 0 2.7 1 1.5z" />
              </svg>
            </Show>
          </div>
          <Show when={!(props.hideLabel && !props.labelA && !props.labelB) && (props.labelA ?? 'Off') !== ''}>
            <span class="cds--toggle__text" aria-hidden="true">
              {checked() ? props.labelB ?? 'On' : props.labelA ?? 'Off'}
            </span>
          </Show>
        </div>
      </label>
    </div>
  );
}

export type SearchProps = Omit<JSX.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'size'> & {
  labelText: JSX.Element;
  size?: 'sm' | 'md' | 'lg';
  light?: boolean;
  closeButtonLabelText?: string;
  onChange?: (event: FieldEvent<HTMLInputElement> | { target: { value: string } }) => void;
  onClear?: () => void;
};

export function Search(props: SearchProps) {
  const [local, rest] = splitProps(props, ['id', 'class', 'labelText', 'size', 'light', 'closeButtonLabelText', 'onChange', 'onClear', 'disabled', 'placeholder']);
  const id = local.id ?? uid('search');
  let input!: HTMLInputElement;
  const [empty, setEmpty] = createSignal(!String(rest.value ?? ''));
  createEffect(on(() => rest.value, (value) => setEmpty(!String(value ?? ''))));
  return (
    <div
      role="search"
      aria-label={typeof local.placeholder === 'string' ? local.placeholder : undefined}
      class={cx(
        {
          'cds--search': true,
          [`cds--search--${local.size ?? 'md'}`]: true,
          'cds--search--light': local.light,
          'cds--search--disabled': local.disabled,
        },
        local.class,
      )}
    >
      <div class="cds--search-magnifier" data-kh-notrack="" tabIndex={-1} onClick={() => input.focus()}>
        <SearchIcon class="cds--search-magnifier-icon" />
      </div>
      <label id={`${id}-search`} for={id} class="cds--label">
        {local.labelText}
      </label>
      <input
        {...rest}
        ref={input}
        role="searchbox"
        type="text"
        autocomplete="off"
        class="cds--search-input"
        id={id}
        placeholder={local.placeholder}
        disabled={local.disabled}
        onInput={(event) => {
          setEmpty(!event.currentTarget.value);
          local.onChange?.(event as unknown as FieldEvent<HTMLInputElement>);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && event.currentTarget.value) {
            event.stopPropagation();
            event.currentTarget.value = '';
            setEmpty(true);
            local.onChange?.({ target: { value: '' } });
            local.onClear?.();
          }
        }}
      />
      <button
        aria-label={local.closeButtonLabelText ?? 'Clear search input'}
        class={cx('cds--search-close', { 'cds--search-close--hidden': empty() })}
        disabled={local.disabled}
        type="button"
        data-kh-notrack=""
        onClick={() => {
          input.value = '';
          setEmpty(true);
          local.onChange?.({ target: { value: '' } });
          local.onClear?.();
          input.focus();
        }}
      >
        <Close />
      </button>
    </div>
  );
}

export type NumberInputProps = Validation & {
  id: string;
  label?: JSX.Element;
  hideLabel?: boolean;
  helperText?: JSX.Element;
  value?: number | string;
  min?: number;
  max?: number;
  step?: number;
  size?: 'sm' | 'md' | 'lg';
  hideSteppers?: boolean;
  allowEmpty?: boolean;
  class?: string;
  iconDescription?: string;
  onChange?: (event: Event, state: { value: number | string; direction: 'up' | 'down' | null }) => void;
};

export function NumberInput(props: NumberInputProps) {
  const state = () => normalized(props.id, props);
  let input!: HTMLInputElement;
  const stepBy = (event: Event, direction: 'up' | 'down') => {
    const current = Number(input.value || 0);
    const step = props.step ?? 1;
    let next = direction === 'up' ? current + step : current - step;
    if (props.min !== undefined) next = Math.max(props.min, next);
    if (props.max !== undefined) next = Math.min(props.max, next);
    input.value = String(next);
    props.onChange?.(event, { value: next, direction });
  };
  return (
    <div class={cx('cds--form-item', props.class)}>
      <div
        class={cx('cds--number', {
          'cds--number--helpertext': true,
          'cds--number--readonly': props.readOnly,
          'cds--number--nolabel': !props.label,
          'cds--number--nosteppers': props.hideSteppers,
          [`cds--number--${props.size}`]: Boolean(props.size),
        })}
        data-invalid={state().invalid || undefined}
      >
        <Show when={props.label}>
          <label for={props.id} class={cx('cds--label', { 'cds--label--disabled': state().disabled, 'cds--visually-hidden': props.hideLabel })}>
            {props.label}
          </label>
        </Show>
        <div class={cx('cds--number__input-wrapper', { 'cds--number__input-wrapper--warning': state().warn })}>
          <input
            ref={input}
            id={props.id}
            type="number"
            data-invalid={state().invalid || undefined}
            aria-invalid={state().invalid || undefined}
            disabled={state().disabled}
            readOnly={props.readOnly}
            min={props.min}
            max={props.max}
            step={props.step ?? 1}
            value={props.value ?? ''}
            onInput={(event) => {
              const raw = event.currentTarget.value;
              props.onChange?.(event, { value: raw === '' && props.allowEmpty ? '' : Number(raw), direction: null });
            }}
          />
          <Show when={state().invalid}>
            <WarningFilled class="cds--number__invalid" />
          </Show>
          <Show when={state().warn}>
            <WarningAltFilled class="cds--number__invalid cds--number__invalid--warning" />
          </Show>
          <Show when={!props.hideSteppers}>
            <div class="cds--number__controls">
              <button
                aria-label={props.iconDescription ? `Decrement ${props.iconDescription}` : 'Decrement number'}
                class="cds--number__control-btn down-icon"
                tabIndex={-1}
                type="button"
                data-kh-notrack=""
                disabled={state().disabled || props.readOnly}
                onClick={(event) => stepBy(event, 'down')}
              >
                <Subtract class="down-icon" />
              </button>
              <div class="cds--number__rule-divider" />
              <button
                aria-label={props.iconDescription ? `Increment ${props.iconDescription}` : 'Increment number'}
                class="cds--number__control-btn up-icon"
                tabIndex={-1}
                type="button"
                data-kh-notrack=""
                disabled={state().disabled || props.readOnly}
                onClick={(event) => stepBy(event, 'up')}
              >
                <Add class="up-icon" />
              </button>
              <div class="cds--number__rule-divider" />
            </div>
          </Show>
        </div>
        <Show
          when={state().invalid || state().warn}
          fallback={
            <Show when={props.helperText}>
              <div class={cx('cds--form__helper-text', { 'cds--form__helper-text--disabled': state().disabled })}>{props.helperText}</div>
            </Show>
          }
        >
          <Requirement id={state().invalid ? state().invalidId : state().warnId}>{state().invalid ? props.invalidText : props.warnText}</Requirement>
        </Show>
      </div>
    </div>
  );
}

type ListProps<T> = {
  id: string;
  items: T[];
  itemToString?: (item: T | null) => string;
  selectedItem?: T | null;
  initialSelectedItem?: T | null;
  onChange?: (data: { selectedItem: T | null }) => void;
  titleText?: JSX.Element;
  hideLabel?: boolean;
  helperText?: JSX.Element;
  label?: JSX.Element;
  placeholder?: string;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  invalid?: boolean;
  invalidText?: JSX.Element;
  class?: string;
  type?: 'default' | 'inline';
  direction?: 'top' | 'bottom';
};

function defaultItemToString<T>(item: T | null) {
  if (item === null || item === undefined) return '';
  if (typeof item === 'string' || typeof item === 'number') return String(item);
  const record = item as Record<string, unknown>;
  return String(record.label ?? record.text ?? record.name ?? '');
}

/** Closes a list box when the pointer goes down outside it. */
function useOutside(root: () => HTMLElement | undefined, close: () => void) {
  const handler = (event: PointerEvent) => {
    const element = root();
    if (element && !element.contains(event.target as Node)) close();
  };
  document.addEventListener('pointerdown', handler, true);
  onCleanup(() => document.removeEventListener('pointerdown', handler, true));
}

export function Dropdown<T>(props: ListProps<T>) {
  const [open, setOpen] = createSignal(false);
  const [inner, setInner] = createSignal<T | null>(props.initialSelectedItem ?? null);
  const [highlight, setHighlight] = createSignal(-1);
  const selected = () => (props.selectedItem !== undefined ? props.selectedItem : inner());
  const label = (item: T | null) => (props.itemToString ?? defaultItemToString)(item);
  let root: HTMLDivElement | undefined;
  useOutside(() => root, () => setOpen(false));
  const choose = (item: T) => {
    setInner(() => item);
    setOpen(false);
    props.onChange?.({ selectedItem: item });
  };
  const labelId = `${props.id}-label`;
  return (
    <div
      ref={root}
      class={cx('cds--dropdown__wrapper', 'cds--list-box__wrapper', props.class, {
        'cds--dropdown__wrapper--inline': props.type === 'inline',
        'cds--list-box__wrapper--inline': props.type === 'inline',
      })}
    >
      <Show when={props.titleText}>
        <label id={labelId} class={cx('cds--label', { 'cds--label--disabled': props.disabled, 'cds--visually-hidden': props.hideLabel })}>
          {props.titleText}
        </label>
      </Show>
      <div
        class={cx('cds--dropdown', 'cds--list-box', {
          'cds--dropdown--open': open(),
          'cds--list-box--expanded': open(),
          'cds--dropdown--disabled': props.disabled,
          'cds--list-box--disabled': props.disabled,
          'cds--dropdown--invalid': props.invalid,
          'cds--dropdown--inline': props.type === 'inline',
          'cds--list-box--inline': props.type === 'inline',
          [`cds--dropdown--${props.size}`]: Boolean(props.size),
          [`cds--list-box--${props.size}`]: Boolean(props.size),
          'cds--list-box--up': props.direction === 'top',
        })}
        data-invalid={props.invalid || undefined}
      >
        <button
          type="button"
          id={props.id}
          class="cds--list-box__field"
          aria-haspopup="listbox"
          {...tracked(props)}
          aria-expanded={open()}
          aria-labelledby={props.titleText ? labelId : undefined}
          disabled={props.disabled}
          onClick={() => setOpen(!open())}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false);
            else if (event.key === 'ArrowDown') {
              event.preventDefault();
              setOpen(true);
              setHighlight(Math.min(props.items.length - 1, highlight() + 1));
            } else if (event.key === 'ArrowUp') {
              event.preventDefault();
              setHighlight(Math.max(0, highlight() - 1));
            } else if (event.key === 'Enter' && open() && highlight() >= 0) {
              event.preventDefault();
              choose(props.items[highlight()]);
            }
          }}
        >
          <span class="cds--list-box__label">{selected() !== null && selected() !== undefined ? label(selected() as T) : props.label}</span>
          <div class={cx('cds--list-box__menu-icon', { 'cds--list-box__menu-icon--open': open() })}>
            <ChevronDown />
          </div>
        </button>
        <ul class="cds--list-box__menu" role="listbox" aria-labelledby={props.titleText ? labelId : undefined}>
          <Show when={open()}>
            <For each={props.items}>
              {(item, index) => (
                <li
                  role="option"
                  data-kh-notrack=""
                  aria-selected={item === selected()}
                  class={cx('cds--list-box__menu-item', {
                    'cds--list-box__menu-item--active': item === selected(),
                    'cds--list-box__menu-item--highlighted': index() === highlight(),
                  })}
                  onMouseEnter={() => setHighlight(index())}
                  onClick={() => choose(item)}
                >
                  <div class="cds--list-box__menu-item__option">
                    {label(item)}
                    <Show when={item === selected()}>
                      <Checkmark class="cds--list-box__menu-item__selected-icon" />
                    </Show>
                  </div>
                </li>
              )}
            </For>
          </Show>
        </ul>
      </div>
      <Show when={props.invalid} fallback={<Show when={props.helperText}><div class="cds--form__helper-text">{props.helperText}</div></Show>}>
        <div class="cds--form-requirement">{props.invalidText}</div>
      </Show>
    </div>
  );
}

export function ComboBox<T>(props: ListProps<T> & { shouldFilterItem?: (data: { item: T; inputValue: string }) => boolean; onInputChange?: (value: string) => void; itemToElement?: (item: T) => JSX.Element }) {
  const [open, setOpen] = createSignal(false);
  const [inner, setInner] = createSignal<T | null>(props.initialSelectedItem ?? null);
  const selected = () => (props.selectedItem !== undefined ? props.selectedItem : inner());
  const label = (item: T | null) => (props.itemToString ?? defaultItemToString)(item);
  const [text, setText] = createSignal(label(selected() ?? null));
  const [typing, setTyping] = createSignal(false);
  const [highlight, setHighlight] = createSignal(-1);
  createEffect(on(selected, (item) => { if (!typing()) setText(label(item ?? null)); }));
  const visible = createMemo(() => {
    const query = typing() ? text() : '';
    if (!query) return props.items;
    return props.items.filter((item) =>
      props.shouldFilterItem ? props.shouldFilterItem({ item, inputValue: query }) : label(item).toLowerCase().includes(query.toLowerCase()),
    );
  });
  let root: HTMLDivElement | undefined;
  useOutside(() => root, () => {
    setOpen(false);
    setTyping(false);
    setText(label(selected() ?? null));
  });
  const choose = (item: T | null) => {
    setInner(() => item);
    setTyping(false);
    setText(label(item));
    setOpen(false);
    props.onChange?.({ selectedItem: item });
  };
  const labelId = `${props.id}-label`;
  return (
    <div ref={root} class={cx('cds--list-box__wrapper', props.class)}>
      <Show when={props.titleText}>
        <label id={labelId} for={props.id} class={cx('cds--label', { 'cds--label--disabled': props.disabled, 'cds--visually-hidden': props.hideLabel })}>
          {props.titleText}
        </label>
      </Show>
      <div
        class={cx('cds--combo-box', 'cds--list-box', {
          'cds--list-box--expanded': open(),
          'cds--combo-box--invalid': props.invalid,
          'cds--list-box--disabled': props.disabled,
          [`cds--list-box--${props.size}`]: Boolean(props.size),
          'cds--list-box--up': props.direction === 'top',
        })}
        data-invalid={props.invalid || undefined}
      >
        <div class="cds--list-box__field">
          <input
            id={props.id}
            role="combobox"
            aria-autocomplete="list"
            {...tracked(props)}
            aria-expanded={open()}
            aria-haspopup="listbox"
            autocomplete="off"
            class={cx('cds--text-input', { 'cds--text-input--empty': !text() })}
            placeholder={props.placeholder}
            disabled={props.disabled}
            value={text()}
            // Opening the menu always lists every item: the filter only applies to what the user
            // types after opening, never to the selected item's label already in the field.
            onFocus={(event) => { setTyping(false); setOpen(true); event.currentTarget.select(); }}
            onClick={() => setOpen(true)}
            onBlur={() => {
              setOpen(false);
              setTyping(false);
              setText(label(selected() ?? null));
            }}
            onInput={(event) => {
              setTyping(true);
              setText(event.currentTarget.value);
              setOpen(true);
              setHighlight(0);
              props.onInputChange?.(event.currentTarget.value);
            }}
            onKeyDown={(event) => {
              const items = visible();
              if (event.key === 'Escape') {
                setOpen(false);
              } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                setOpen(true);
                setHighlight(Math.min(items.length - 1, highlight() + 1));
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setHighlight(Math.max(0, highlight() - 1));
              } else if (event.key === 'Enter' && open() && items[highlight()] !== undefined) {
                event.preventDefault();
                choose(items[highlight()]);
              }
            }}
          />
          <Show when={props.invalid}>
            <WarningFilled class="cds--list-box__invalid-icon" />
          </Show>
          <Show when={selected() !== null && selected() !== undefined && !props.disabled}>
            <div
              role="button"
              class="cds--list-box__selection"
              data-kh-notrack=""
              tabIndex={0}
              title={tr("Clear selected item")}
              aria-label={tr("Clear selected item")}
              onClick={() => choose(null)}
            >
              <Close />
            </div>
          </Show>
          <button type="button" class={cx('cds--list-box__menu-icon', { 'cds--list-box__menu-icon--open': open() })} aria-label={open() ? 'Close' : 'Open'} {...tracked(props)} tabIndex={-1} disabled={props.disabled} onClick={() => setOpen(!open())}>
            <ChevronDown />
          </button>
        </div>
        <ul class="cds--list-box__menu" role="listbox" aria-labelledby={props.titleText ? labelId : undefined}>
          <Show when={open()}>
            <For each={visible()}>
              {(item, index) => (
                <li
                  role="option"
                  data-kh-notrack=""
                  aria-selected={item === selected()}
                  class={cx('cds--list-box__menu-item', {
                    'cds--list-box__menu-item--active': item === selected(),
                    'cds--list-box__menu-item--highlighted': index() === highlight(),
                  })}
                  onMouseEnter={() => setHighlight(index())}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(item)}
                >
                  <div class="cds--list-box__menu-item__option">
                    {props.itemToElement ? props.itemToElement(item) : label(item)}
                    <Show when={item === selected()}>
                      <Checkmark class="cds--list-box__menu-item__selected-icon" />
                    </Show>
                  </div>
                </li>
              )}
            </For>
          </Show>
        </ul>
      </div>
      <Show when={props.invalid} fallback={<Show when={props.helperText}><div class="cds--form__helper-text">{props.helperText}</div></Show>}>
        <div class="cds--form-requirement">{props.invalidText}</div>
      </Show>
    </div>
  );
}

export function FileUploaderButton(props: {
  id?: string;
  labelText?: JSX.Element;
  accept?: string[];
  multiple?: boolean;
  disabled?: boolean;
  disableLabelChanges?: boolean;
  buttonKind?: ButtonKind;
  size?: ButtonSize;
  class?: string;
  name?: string;
  onChange?: (event: FieldEvent<HTMLInputElement>) => void;
}) {
  const id = props.id ?? uid('file-uploader');
  const [label, setLabel] = createSignal<JSX.Element>(props.labelText ?? 'Add file');
  createEffect(on(() => props.labelText, (value) => setLabel(value ?? 'Add file'), { defer: true }));
  let input!: HTMLInputElement;
  return (
    <>
      <button
        type="button"
        class={cx(props.class, 'cds--btn', `cds--btn--${props.buttonKind ?? 'primary'}`, {
          'cds--btn--disabled': props.disabled,
          [`cds--btn--${props.size}`]: Boolean(props.size),
          [`cds--layout--size-${props.size}`]: Boolean(props.size),
        })}
        disabled={props.disabled}
        {...tracked(props)}
        onClick={() => input.click()}
      >
        {label()}
      </button>
      <input
        ref={input}
        class="cds--visually-hidden"
        data-kh-notrack=""
        type="file"
        tabIndex={-1}
        id={id}
        name={props.name}
        disabled={props.disabled}
        multiple={props.multiple}
        accept={props.accept?.join(',')}
        onChange={(event) => {
          const files = event.currentTarget.files;
          if (!props.disableLabelChanges && files && files.length) {
            setLabel(files.length > 1 ? `${files.length} files` : files[0].name);
          }
          props.onChange?.(event as unknown as FieldEvent<HTMLInputElement>);
        }}
        onClick={(event) => {
          event.currentTarget.value = '';
        }}
      />
    </>
  );
}
