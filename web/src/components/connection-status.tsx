import { createSignal, onMount, onCleanup } from "solid-js";
import { CheckmarkFilled, CloudOffline } from "@/carbon/icons"
import { retryPending } from "@/lib/retry-once"

// Simple connection state for the whole platform: a pill stays at the bottom of the screen
// while the browser is offline or an action waits for the server, and a short confirmation appears when the connection is back.
export function ConnectionStatus(props: { offlineLabel: string; onlineLabel: string; retryLabel: string }) {
  const [state, setState] = createSignal<'idle' | 'offline' | 'back'>('idle')

  onMount(() => {
    let timer = 0
    const goOffline = () => {
      window.clearTimeout(timer)
      setState('offline')
    }
    const goOnline = () => {
      // Only announce the return if the visitor actually saw the offline state.
      setState((current) => (current === 'offline' ? 'back' : current))
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setState((current) => (current === 'back' ? 'idle' : current)), 4000)
    }
    if (!navigator.onLine) goOffline()
    window.addEventListener('offline', goOffline)
    window.addEventListener('online', goOnline)
    onCleanup(() => {
      window.clearTimeout(timer)
      window.removeEventListener('offline', goOffline)
      window.removeEventListener('online', goOnline)
    });
  })

  
  const offline = () => state() === 'offline' || retryPending()
  return <>{(state() === 'idle' && !retryPending()) ? (null) : ((
    <div class="kh-connection">
      <div class={`kh-connection__pill${offline() ? '' : ' kh-connection__pill--online'}`} role="status" aria-live="polite">
        {offline() ? <CloudOffline size={20} aria-hidden="true" /> : <CheckmarkFilled size={20} aria-hidden="true" />}
        <span>{retryPending() ? props.retryLabel : offline() ? props.offlineLabel : props.onlineLabel}</span>
      </div>
    </div>
  ))}</>;
}
