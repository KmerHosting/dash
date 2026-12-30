import { createSignal, lazy, onMount, Show, type JSX } from "solid-js";
import { PageLoading } from "@/app/loading";
import { hasDashImpersonationSession, hasDashSession } from "@/lib/dash-auth-api";
import { guestOrderView, type GuestOrderView } from "@/lib/guest-views";
import { storedSession } from "@/lib/supabase-browser";

const GuestOrder = lazy(() => import("@/components/guest-order").then((module) => ({ default: module.GuestOrder })));

/**
 * The order pages open without an account: signed out, the order form alone; signed in, the
 * dashboard as everywhere else (props.children, behind ProtectedDash). Any other view of the same
 * address keeps asking to sign in.
 */
export function OrderGate(props: { view?: GuestOrderView; children: JSX.Element }) {
  const view = guestOrderView(props.view, window.location.search);
  const session = hasDashImpersonationSession() ? "current" : storedSession();
  // A session to renew: the placeholders stay until its state is known, so neither page flashes.
  const [show, setShow] = createSignal<"dash" | "guest" | null>(!view || session === "current" ? "dash" : session === "none" ? "guest" : null);
  onMount(() => {
    if (show()) return;
    // Still stored after the check: the network failed, not the session. ProtectedDash says so.
    void hasDashSession().catch(() => false).then((signedIn) => setShow(signedIn || storedSession() !== "none" ? "dash" : "guest"));
  });
  return (
    <Show when={show()} fallback={<PageLoading />}>
      <Show when={show() === "guest"} fallback={props.children}>
        <GuestOrder view={view!} />
      </Show>
    </Show>
  );
}
