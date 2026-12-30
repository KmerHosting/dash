import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { App } from '@/app/app';
import { accountSummary } from './fixtures';

const session = { access_token: 'customer-session', user: { id: 'me' } };
vi.mock('@/lib/supabase-browser', () => ({
  storedSession: () => 'current',
  currentSupabaseSession: async () => null,
  currentSupabaseAccessToken: async () => session.access_token,
  supabaseBrowser: {
    auth: {
      getClaims: async () => ({ data: { claims: { sub: 'me' } }, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      getUserIdentities: async () => ({ data: { identities: [] }, error: null }),
      signOut: async () => ({ error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { nextLevel: 'aal1', currentLevel: 'aal1' }, error: null }), listFactors: async () => ({ data: { all: [], totp: [] }, error: null }) },
    },
    removeChannel: async () => 'ok',
  },
}));

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
let exports: unknown[] = [];
let dispose: (() => void) | undefined;

beforeEach(() => {
  exports = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = decodeURIComponent(String(input instanceof Request ? input.url : input));
    if (url.endsWith('/account/summary')) return reply({ ...accountSummary, impersonation: null });
    if (url.endsWith('/account/data-export')) {
      exports.push(JSON.parse(String(init?.body)));
      return reply({ filename: 'my-data.json', mimeType: 'application/json', content: '{}' });
    }
    return reply({ error: { code: 'not_ready', message: 'offline' } }, 409);
  }));
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  dispose?.();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('shows My Data in its own tab, with its downloads and the way to the deletion', { timeout: 60_000 }, async () => {
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  window.history.replaceState(null, '', '/?view=account');
  const root = document.createElement('div');
  document.body.append(root);
  dispose = render(() => <App />, root);
  const data = await vi.waitFor(() => { const box = document.querySelector<HTMLElement>('#my-data'); expect(box).not.toBeNull(); return box!; }, { timeout: 40_000 });
  const tabs = [...document.querySelectorAll<HTMLElement>('.account-settings [role="tab"]')];
  expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(['Profile', 'Billing', 'Connected accounts', 'Notifications', 'Security', 'My Data', 'Account deletion']);
  const panel = data.closest<HTMLElement>('[role="tabpanel"]')!;
  expect(panel.querySelector('#as-full-name')).toBeNull();
  expect(panel.hidden).toBe(true);
  tabs[5].click();
  await vi.waitFor(() => expect(panel.hidden).toBe(false));
  expect(data.textContent).toContain('EU region');
  const press = (label: string) => [...data.querySelectorAll('button')].find((button) => button.textContent?.trim() === label)!.click();
  press('Download JSON');
  await vi.waitFor(() => expect(exports).toEqual([{ format: 'json' }]));
  await vi.waitFor(() => expect([...data.querySelectorAll('button')].every((button) => !button.disabled)).toBe(true));
  press('Download CSV');
  await vi.waitFor(() => expect(exports).toHaveLength(2));
  expect(exports[1]).toEqual({ format: 'csv' });
  press('Go to Account deletion');
  await vi.waitFor(() => expect(tabs[6].getAttribute('aria-selected')).toBe('true'));
  expect(document.querySelector('#account-deletion')!.closest<HTMLElement>('[role="tabpanel"]')!.hidden).toBe(false);
});

it.each([
  ['account', 0], ['account-billing', 1], ['account-connected', 2], ['account-security', 4], ['account&linked=google', 2],
] as const)('opens /?view=%s on its tab', { timeout: 60_000 }, async (view, index) => {
  window.history.replaceState(null, '', `/?view=${view}`);
  const root = document.createElement('div');
  document.body.append(root);
  dispose = render(() => <App />, root);
  await vi.waitFor(() => {
    const tabs = [...document.querySelectorAll<HTMLElement>('.account-settings [role="tab"]')];
    expect(tabs).toHaveLength(7);
    expect(tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true')).toBe(index);
  }, { timeout: 40_000 });
});
