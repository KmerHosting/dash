import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { accountSummary } from './fixtures';

// The page asked for before a sign-in (return_to, service): it survives an email confirmation or a
// password reset opened in another tab, is used once, and never leaves this site.
const session = { access_token: 'token', user: { id: 'me', email: 'me@example.com' } };
let signedIn = false;
vi.mock('@/lib/supabase-browser', () => ({
  storedSession: () => (signedIn ? 'current' : 'none'),
  currentSupabaseSession: async () => (signedIn ? session : null),
  currentSupabaseAccessToken: async () => (signedIn ? session.access_token : null),
  supabaseBrowser: {
    auth: {
      getClaims: async () => ({ data: signedIn ? { claims: { sub: 'me' } } : null, error: null }),
      getSession: async () => ({ data: { session: signedIn ? session : null }, error: null }),
      getUserIdentities: async () => ({ data: { identities: [] }, error: null }),
      signOut: async () => ({ error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { nextLevel: 'aal1', currentLevel: 'aal1' }, error: null }), listFactors: async () => ({ data: { all: [], totp: [] }, error: null }) },
    },
    removeChannel: async () => 'ok',
  },
}));

import { App } from '@/app/app';
import { clearDashSession } from '@/lib/dash-auth-api';
import { clearSignInReturn, mayContinueAtOnce, openSignInPage, pendingSignInReturn, rememberSignInReturn, signInHref, validReturnPath } from '@/lib/sign-in-return';

const at = (path: string) => window.history.replaceState(null, '', path);
/** Another tab of the same browser: its own session storage, the same local storage. */
const newTab = () => window.sessionStorage.clear();
const none = { path: '', product: null };
const checkout = '/?view=pricing-hosting&draft=1';
const login = (returnTo: string, service = '') => `/login/?return_to=${encodeURIComponent(returnTo)}${service && `&service=${service}`}`;

afterEach(() => {
  vi.useRealTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe('page asked for before the sign-in', () => {
  it('is found again in a new tab for 24 hours', () => {
    vi.useFakeTimers({ now: new Date('2026-12-30T08:00:00Z') });
    at(login(checkout, 'lxc'));
    expect(openSignInPage()).toBe(true);
    newTab();
    expect(pendingSignInReturn()).toEqual({ path: checkout, product: 'lxc' });
    vi.setSystemTime(new Date('2026-12-31T07:59:00Z'));
    expect(pendingSignInReturn().path).toBe(checkout);
    vi.setSystemTime(new Date('2026-12-31T08:00:00Z'));
    expect(pendingSignInReturn()).toEqual(none);
    expect(window.localStorage.length).toBe(0);
  });

  it('is forgotten by a plain visit to the sign-in page, kept by the steps of the same sign-in', () => {
    at(login(checkout));
    openSignInPage();
    newTab();
    for (const step of ['/login/?email_confirmed=1', '/login/?mfa_resume=1', '/login/?oauth_recovery=1']) {
      at(step);
      openSignInPage();
      expect(pendingSignInReturn().path, step).toBe(checkout);
    }
    at('/login/');
    expect(openSignInPage()).toBe(false);
    expect(pendingSignInReturn()).toEqual(none);
  });

  it('is replaced as a whole by a new one', () => {
    at(login('/?view=domains', 'lxc'));
    openSignInPage();
    at(login('/?view=billing'));
    openSignInPage();
    expect(pendingSignInReturn()).toEqual({ path: '/?view=billing', product: null });
    newTab();
    expect(pendingSignInReturn()).toEqual({ path: '/?view=billing', product: null });
  });

  it('stays on the links between the sign-in pages', () => {
    at(login(checkout, 'lxc'));
    openSignInPage();
    expect(signInHref()).toBe(`/login/?return_to=${encodeURIComponent(checkout)}&service=lxc`);
    clearSignInReturn();
    expect(signInHref()).toBe('/login/');
  });

  it('is only read on the sign-in pages', () => {
    at(`/?return_to=${encodeURIComponent(checkout)}`);
    expect(rememberSignInReturn()).toBe(false);
    expect(pendingSignInReturn()).toEqual(none);
  });

  it('is removed on sign-out', async () => {
    at(login(checkout));
    openSignInPage();
    await clearDashSession();
    expect(pendingSignInReturn()).toEqual(none);
    newTab();
    expect(pendingSignInReturn()).toEqual(none);
  });

  it('never leaves this site', () => {
    for (const bad of ['https://evil.example/', '//evil.example', '/\\evil.example', '/\t/evil.example', '/\n/evil.example', 'javascript:alert(1)', 'evil', '', `/${'a'.repeat(500)}`]) {
      expect(validReturnPath(bad), JSON.stringify(bad)).toBe(false);
      at(login(bad));
      openSignInPage();
      expect(pendingSignInReturn(), JSON.stringify(bad)).toEqual(none);
      // Written by something else in the storage: checked again when read.
      window.localStorage.setItem('kmerhosting_dash_sign_in_return', JSON.stringify({ path: bad, product: 'evil', at: Date.now() }));
      window.sessionStorage.setItem('kmerhosting_dash_sso_return_to', bad);
      expect(pendingSignInReturn(), JSON.stringify(bad)).toEqual(none);
      window.localStorage.clear();
      window.sessionStorage.clear();
    }
    expect(validReturnPath('/order/pay/?t=abc&draft=1')).toBe(true);
  });

  it('is not followed twice in a minute, so two pages never send to each other for ever', () => {
    vi.useFakeTimers({ now: new Date('2026-12-30T08:00:00Z') });
    at(login(checkout));
    expect(mayContinueAtOnce()).toBe(true);
    expect(mayContinueAtOnce()).toBe(false);
    at(login('/?view=domains'));
    expect(mayContinueAtOnce()).toBe(true);
    vi.setSystemTime(new Date('2026-12-30T08:01:01Z'));
    expect(mayContinueAtOnce()).toBe(true);
  });
});

describe('sign-in page of somebody already signed in', { timeout: 60_000 }, () => {
  let dispose: (() => void) | undefined;
  let assign: ReturnType<typeof vi.spyOn>;
  let openWindow: ReturnType<typeof vi.spyOn>;
  let launches: Array<Record<string, unknown>> = [];
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const open = (path: string) => {
    at(path);
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
  };
  const promptOpen = () => [...document.querySelectorAll('[role="dialog"]')].some((dialog) => dialog.closest('.is-visible, [open]') && /already signed in|active session/i.test(dialog.textContent || ''));

  beforeEach(() => {
    signedIn = true;
    launches = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes('sso') && url.includes('launch')) {
        launches.push(JSON.parse(String(init?.body)));
        return reply({ authorizeUrl: 'https://lxc.kmerhosting.com/api/auth/callback?code=abc' });
      }
      if (url.endsWith('?path=%2Faccount%2Fsummary')) return reply({ ...accountSummary, impersonation: null });
      if (url.includes('platform-status')) return reply({ maintenance: false });
      return reply({ error: { code: 'not_ready', message: 'offline' } }, 409);
    }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);
    openWindow = vi.spyOn(window, 'open').mockImplementation(() => null);
  });
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    signedIn = false;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('continues directly to the page asked for', async () => {
    open(login('/?view=domains'));
    await vi.waitFor(() => expect(window.location.pathname + window.location.search).toBe('/?view=domains'), { timeout: 40_000 });
    expect(pendingSignInReturn()).toEqual(none);
    expect(openWindow).not.toHaveBeenCalled();
  });

  it('opens the VPS portal in the same tab, at the page asked for', async () => {
    open(login('/order?draft=1', 'lxc'));
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('https://lxc.kmerhosting.com/api/auth/callback?code=abc'), { timeout: 40_000 });
    expect(launches).toHaveLength(1);
    expect(launches[0]).toMatchObject({ product: 'lxc', returnPath: '/order?draft=1' });
    expect(openWindow).not.toHaveBeenCalled();
    expect(pendingSignInReturn()).toEqual(none);
  });

  it('still asks when the address asks for nothing', async () => {
    window.localStorage.setItem('kmerhosting_dash_sign_in_return', JSON.stringify({ path: '/?view=domains', product: null, at: Date.now() }));
    open('/login/');
    await vi.waitFor(() => expect(promptOpen()).toBe(true), { timeout: 40_000 });
    expect(window.location.pathname).toBe('/login/');
    expect(pendingSignInReturn()).toEqual(none);
  });

  it('opens every page a payment comes back to by its address', async () => {
    for (const view of ['domains', 'email-hosting', 'shared-hosting', 'reseller-hosting', 'custom-services', 'reseller']) {
      open(`/?view=${view}`);
      await vi.waitFor(() => expect(document.querySelector('.portal-shell:not([aria-busy="true"]) main, .portal-shell:not([aria-busy="true"])'), view).not.toBeNull(), { timeout: 40_000 });
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(document.body.textContent, view).not.toContain('Hello, Test');
      dispose?.();
      document.body.innerHTML = '';
    }
    open('/');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Hello, Test'), { timeout: 40_000 });
  });
});
