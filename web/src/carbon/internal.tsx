import type { JSX } from 'solid-js';
import { cx, tracked } from './util';

/** A plain Carbon button (no tooltip), used inside other components. */
export function ButtonBaseLike(props: {
  kind: string;
  size?: string;
  class?: string;
  disabled?: boolean;
  onClick?: (event: MouseEvent) => void;
  children?: JSX.Element;
  type?: 'button' | 'submit';
  ref?: HTMLButtonElement | ((el: HTMLButtonElement) => void);
}) {
  return (
    <button
      ref={props.ref}
      type={props.type ?? 'button'}
      disabled={props.disabled}
      class={cx(props.class, 'cds--btn', `cds--btn--${props.kind}`, {
        [`cds--btn--${props.size}`]: Boolean(props.size),
        [`cds--layout--size-${props.size}`]: Boolean(props.size),
        'cds--btn--disabled': props.disabled,
      })}
      {...tracked(props)}
      onClick={(event) => props.onClick?.(event)}
    >
      {props.children}
    </button>
  );
}
