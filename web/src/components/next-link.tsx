import { splitProps, type JSX } from "solid-js";
import { createClientNav } from "@/lib/client-nav";

// Next's <Link>: an anchor that navigates inside the app for same-origin paths.
export default function Link(props: JSX.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean }) {
  const [local, rest] = splitProps(props, ["prefetch", "onClick"]);
  const clientNav = createClientNav();
  return (
    <a
      {...rest}
      onClick={(event) => {
        if (typeof local.onClick === "function") (local.onClick as (event: MouseEvent) => void)(event);
        clientNav(event, props.href, props.target);
      }}
    />
  );
}
