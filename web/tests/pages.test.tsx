import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { App } from '@/app/app';
import { accountSummary } from './fixtures';

// The addresses of src/app in KmerHosting/dash, plus a few that must give the 404 page.
const PAGES = [
  '/',
  '/domains/',
  '/email-hosting/',
  '/notifications/',
  '/pricing/',
  '/pricing/domains/',
  '/pricing/email-hosting/',
  '/pricing/lxc/',
  '/pricing/shared-hosting/',
  '/reseller-hosting/',
  '/shared-hosting/',
  '/services/domains/',
  '/services/kvm/',
  '/services/email/',
  '/developer/mcp/',
  '/developer/developer-api/',
  '/custom-services/kvm-vps/',
  '/login/',
  '/register/',
  '/forgot-password/',
  '/forum/sign-in/',
  '/reset-password/',
  '/mfa/',
  '/auth/callback/',
  '/oauth/authorize/',
  '/pay/',
  '/order/pay/',
  '/newsletter/',
  '/newsletter/unsubscribe/',
  '/partner-agreement/',
  '/team-invitation/',
  '/impersonate/',
  '/directadmin-login/',
  '/auth-state/',
  '/complete-registration/',
  '/no-such-page/',
  '/services/unknown/',
];

// Waits for lazy page code (the loading skeleton is up meanwhile), then for pending requests.
const settle = async () => {
  for (let index = 0; index < 300 && document.querySelector('.portal-shell[aria-busy="true"]'); index += 1) await new Promise((resolve) => setTimeout(resolve, 10));
  for (let index = 0; index < 20; index += 1) await new Promise((resolve) => setTimeout(resolve, 10));
};

describe('pages render', () => {
  let errors: unknown[] = [];
  let dispose: (() => void) | undefined;

  beforeEach(() => {
    errors = [];
    // No network: every request fails like an unreachable backend.
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { message: 'offline' } }), { status: 503, headers: { 'content-type': 'application/json' } })));
    vi.spyOn(console, 'error').mockImplementation((...args) => {
      errors.push(args);
    });
    window.addEventListener('error', (event) => errors.push(event.error));
  });

  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  for (const path of PAGES) {
    it(`renders ${path}`, async () => {
      window.history.replaceState(null, '', path);
      const root = document.createElement('div');
      document.body.append(root);
      dispose = render(() => <App />, root);
      await settle();
      const unexpected = errors.filter((entry) => !String(entry).includes('offline'));
      expect(unexpected).toEqual([]);
      if (path !== '/auth-state/') expect(root.textContent?.trim().length ?? 0).toBeGreaterThan(0);
    });
  }
});

// Signed in through a support (impersonation) session, so no Supabase sign-in is needed: the
// account summary answers, every other request fails. Each dashboard page must still render.
describe('dashboard pages render signed in', () => {
  let errors: unknown[] = [];
  let dispose: (() => void) | undefined;

  beforeEach(() => {
    errors = [];
    window.sessionStorage.setItem('kmerhosting_dash_impersonation', 'test-impersonation-token');
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.endsWith('/account/summary') || url.endsWith('?path=%2Faccount%2Fsummary')) return new Response(JSON.stringify(accountSummary), { status: 200, headers: { 'content-type': 'application/json' } });
      return new Response(JSON.stringify({ error: { message: 'offline' } }), { status: 503, headers: { 'content-type': 'application/json' } });
    }));
    vi.spyOn(console, 'error').mockImplementation((...args) => {
      errors.push(args);
    });
  });

  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const dashboardPages = PAGES.filter((page) => page === '/' || /^\/(domains|email-hosting|notifications|pricing|reseller-hosting|shared-hosting|services|developer|custom-services|pay)\//.test(page)).filter((page) => !page.includes('unknown'));
  // Views opened with ?view= (sidebar entries).
  const views = ['getting-started', 'services', 'lxc-services', 'free-hosting', 'renewals', 'billing-documents', 'affiliate', 'referral', 'offers', 'developer-tools', 'notifications', 'credit', 'keys', 'account', 'analytics', 'support-requests'].map((view) => `/?view=${view}`);
  for (const path of [...dashboardPages, ...views]) {
    it(`renders ${path}`, async () => {
      window.history.replaceState(null, '', path);
      const root = document.createElement('div');
      document.body.append(root);
      dispose = render(() => <App />, root);
      await settle();
      expect(window.location.pathname + window.location.search).toBe(path);
      expect(errors.filter((entry) => !String(entry).includes('offline'))).toEqual([]);
      expect(root.textContent).not.toContain('Internal Server Error');
      expect(root.querySelector(path === '/pay/' ? 'main' : '.portal-shell #main-content')).not.toBeNull();
    });
  }
});

describe('dashboard navigation', () => {
  let dispose: (() => void) | undefined;

  beforeEach(() => {
    window.sessionStorage.setItem('kmerhosting_dash_impersonation', 'test-impersonation-token');
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.endsWith('?path=%2Faccount%2Fsummary')) return new Response(JSON.stringify(accountSummary), { status: 200, headers: { 'content-type': 'application/json' } });
      return new Response(JSON.stringify({ error: { message: 'offline' } }), { status: 503, headers: { 'content-type': 'application/json' } });
    }));
  });

  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    window.sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('switches views from the side navigation without leaving the dashboard', async () => {
    window.history.replaceState(null, '', '/');
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
    await settle();
    const shell = root.querySelector('.portal-shell');
    const link = [...root.querySelectorAll<HTMLElement>('#dash-side-nav a, #dash-side-nav button')].find((element) => element.textContent?.trim() === 'Domains');
    expect(link).toBeDefined();
    link!.click();
    await settle();
    expect(window.location.pathname + window.location.search).toMatch(/domains/);
    expect(root.querySelector('.portal-shell')).toBe(shell);
    expect(root.querySelector('#main-content h1, #main-content h2')?.textContent).toContain('Domains');
  });
});

describe('sign-in form', () => {
  let dispose: (() => void) | undefined;

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { message: 'offline' } }), { status: 503, headers: { 'content-type': 'application/json' } })));
  });

  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps the typed email in the same field', async () => {
    window.history.replaceState(null, '', '/login/');
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
    await settle();
    const email = root.querySelector<HTMLInputElement>('input[type="email"], input[autocomplete="email"], input[name="email"]');
    expect(email).not.toBeNull();
    email!.focus();
    email!.value = 'customer@example.com';
    email!.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    const after = root.querySelector<HTMLInputElement>('input[type="email"], input[autocomplete="email"], input[name="email"]');
    expect(after).toBe(email);
    expect(after!.value).toBe('customer@example.com');
  });
});
