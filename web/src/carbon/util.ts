import { createContext, useContext } from 'solid-js';

export type ClassValue = string | false | null | undefined | 0 | Record<string, unknown>;

/** Joins class names (the `classnames` helper Carbon uses). */
export function cx(...values: ClassValue[]): string {
  const out: string[] = [];
  for (const value of values) {
    if (!value) continue;
    if (typeof value === 'string') out.push(value);
    else for (const [key, on] of Object.entries(value)) if (on) out.push(key);
  }
  return out.join(' ');
}

let sequence = 0;
/** A unique id for labels and ARIA relations (Carbon's useId). */
export function uid(prefix = 'id') {
  sequence += 1;
  return `${prefix}-${sequence}`;
}

/** Layer depth (Carbon's LayerContext): 0, 1 or 2. */
export const LayerContext = createContext(0);
export const layerLevels = ['one', 'two', 'three'] as const;
export function useLayerLevel() {
  return useContext(LayerContext);
}

export const prefix = 'cds';

/** Focusable elements inside a dialog. */
export const tabbable =
  'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Usage key of a control (see docs/tracking-registry.md): a fixed word, or a deliberate exclusion. */
export type Tracked = { 'data-kh-track'?: string; 'data-kh-notrack'?: string | boolean };

/**
 * The usage attributes a component passes on to its interactive element. `part` names one button
 * of a component that has several ("order.confirm", "order.close").
 */
export function tracked(props: object, part?: string): Tracked {
  const given = props as Tracked;
  if (given['data-kh-notrack'] !== undefined && given['data-kh-notrack'] !== false) return { 'data-kh-notrack': '' };
  const key = given['data-kh-track'];
  return key ? { 'data-kh-track': part ? `${key}.${part}` : key } : {};
}
