import { type JSX } from "solid-js";
import { Dynamic } from "solid-js/web";


// A line of short facts (plan, panel, support, renewal date...) separated by space instead of
// a "·" character. Empty items are skipped, so callers can pass conditional parts directly.
export function MetaLine(props: { items: JSX.Element[]; class?: string; as?: "p" | "span" | "div" }) {
  const parts = () => props.items.filter((item) => item !== null && item !== undefined && item !== false && item !== "");
  
  return <>{(!parts().length) ? (null) : ((
    <Dynamic component={(props.as ?? "p")} class={["kh-meta", props.class].filter(Boolean).join(" ")}>
      {parts().map((part, index) => <span class="kh-meta__item">{part}</span>)}
    </Dynamic>
  ))}</>;
}
