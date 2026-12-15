/** A mutable holder, the Solid stand-in for React's useRef object. */
export type Ref<T> = { current: T };

export function createRef<T>(value: T): Ref<T>;
export function createRef<T>(value: T | null): Ref<T | null>;
export function createRef<T = undefined>(): Ref<T | undefined>;
export function createRef<T>(value?: T) {
  return { current: value };
}
