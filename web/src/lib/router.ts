import { useNavigate } from '@solidjs/router';

// The address of the last navigation made through `router.push`/`router.replace` (Next's client
// navigation). The page outlet (src/app/app.tsx) remounts the page when such a navigation reaches
// another page, while the dashboard's own `history.pushState` view changes keep it mounted, as in Next.
let pendingTarget: string | null = null;

/** True once for the path a `router.push`/`router.replace` went to. */
export function takeNavigation(pathname: string) {
  const target = pendingTarget;
  pendingTarget = null;
  return target !== null && target === pathname;
}

/** Navigates like Next's App Router: in the app for same-origin paths, a document load otherwise. */
export function createNavigator() {
  const navigate = useNavigate();
  return (href: string, replace = false) => {
    const url = new URL(href, window.location.href);
    // Other origins (and other schemes) leave the app.
    if (url.origin !== window.location.origin) {
      if (replace) window.location.replace(url.href);
      else window.location.assign(url.href);
      return;
    }
    pendingTarget = url.pathname;
    navigate(url.pathname + url.search + url.hash, { replace, scroll: true });
  };
}

// Same calls as Next's App Router (`router.push`, `router.replace`) on top of @solidjs/router.
export function useRouter() {
  const go = createNavigator();
  return {
    push: (href: string) => go(href, false),
    replace: (href: string) => go(href, true),
  };
}
