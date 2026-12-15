import { splitProps, type JSX } from 'solid-js';

/** `[viewBox, inner markup]` of one glyph. */
export type IconGlyph = readonly [string, string];
export type IconGlyphs = { default: IconGlyph } & Partial<Record<16 | 20 | 24, IconGlyph>>;

export type IconProps = Omit<JSX.SvgSVGAttributes<SVGSVGElement>, 'children'> & {
  size?: number | string;
  class?: string;
  title?: string;
};

/** A Carbon icon component (same props as @carbon/icons-react: `size`, `class`, `aria-label`, `title`). */
export type CarbonIcon = (props: IconProps) => JSX.Element;

/** Same output as @carbon/icons-react: the glyph drawn for the requested size, `aria-hidden` unless labelled. */
export function createIcon(glyphs: IconGlyphs): CarbonIcon {
  return (props: IconProps) => {
    const [local, rest] = splitProps(props, ['size', 'class', 'aria-label', 'aria-labelledby']);
    const size = () => local.size ?? 16;
    const glyph = () => glyphs[Number(size()) as 16 | 20 | 24] ?? glyphs.default;
    const labelled = () => Boolean(local['aria-label'] || local['aria-labelledby']);
    return (
      <svg
        {...({ focusable: 'false' } as Record<string, string>)}
        preserveAspectRatio="xMidYMid meet"
        fill="currentColor"
        aria-label={local['aria-label']}
        aria-labelledby={local['aria-labelledby']}
        width={size()}
        height={size()}
        viewBox={glyph()[0]}
        aria-hidden={labelled() ? undefined : 'true'}
        role={labelled() ? 'img' : undefined}
        class={local.class}
        xmlns="http://www.w3.org/2000/svg"
        {...rest}
        innerHTML={glyph()[1]}
      />
    );
  };
}
