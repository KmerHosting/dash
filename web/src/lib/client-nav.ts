import { createNavigator } from './router';

// Same-origin links inside the dash navigate in the app instead of reloading the document.
// Modified clicks, new-tab targets and external links keep the browser's own behaviour.
export function createClientNav() {
  const navigate = createNavigator();
  return (event: MouseEvent, href: string, target?: string) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (target && target !== '_self') return;
    if (!href.startsWith('/') || href.startsWith('//')) return;
    event.preventDefault();
    navigate(href);
  };
}
