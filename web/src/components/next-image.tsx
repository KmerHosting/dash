import { splitProps, type JSX } from "solid-js";

// The markup Next.js writes for <Image unoptimized> in a static export, so styles keep matching.
export default function Image(
  props: Omit<JSX.ImgHTMLAttributes<HTMLImageElement>, "width" | "height"> & {
    src: string;
    alt: string;
    width?: number | string;
    height?: number | string;
    priority?: boolean;
    unoptimized?: boolean;
    draggable?: boolean;
  },
) {
  const [local, rest] = splitProps(props, ["priority", "unoptimized", "style", "draggable"]);
  return (
    <img
      {...rest}
      loading={local.priority ? undefined : "lazy"}
      {...({ fetchpriority: local.priority ? "high" : undefined } as Record<string, string | undefined>)}
      decoding="async"
      data-nimg="1"
      draggable={local.draggable === undefined ? undefined : local.draggable}
      style={{ color: "transparent", ...(typeof local.style === "object" ? local.style : {}) }}
    />
  );
}
