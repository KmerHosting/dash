import { createMemo, untrack, type JSX } from "solid-js";

/**
 * Renders its children again from scratch whenever `by` changes (React's `key` on a single
 * element): state held by the children starts over, as in the original dashboard.
 */
export function Keyed(props: { by: unknown; children: JSX.Element }) {
  const key = createMemo(() => props.by);
  return createMemo(() => {
    key();
    return untrack(() => props.children);
  }) as unknown as JSX.Element;
}
