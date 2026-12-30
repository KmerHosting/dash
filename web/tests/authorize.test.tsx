import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';

const session = { access_token: 'token', user: { id: 'me', email: 'me@example.com' } };
vi.mock('@/lib/supabase-browser', () => ({
  storedSession: () => 'current',
  currentSupabaseSession: async () => session,
  currentSupabaseAccessToken: async () => session.access_token,
  supabaseBrowser: {
    auth: {
      getClaims: async () => ({ data: { claims: { sub: 'me', email: 'me@example.com' } }, error: null }),
      getSession: async () => ({ data: { session }, error: null }),
      getUserIdentities: async () => ({ data: { identities: [] }, error: null }),
      signOut: async () => ({ error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { nextLevel: 'aal1', currentLevel: 'aal1' }, error: null }), listFactors: async () => ({ data: { all: [], totp: [] }, error: null }) },
    },
    removeChannel: async () => 'ok',
  },
}));

import { App } from '@/app/app';
import { setUiLocale } from '@/lib/ui-i18n';
import { accountSummary } from './fixtures';

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const app = { clientId: 'c', clientName: 'Forge', redirectUri: 'https://forge.example/callback', redirectHost: 'forge.example', verified: true, withheldScopes: [], scopes: ['account:read', 'services:read'] };
const charge = { id: 'r1', status: 'pending', description: 'Pro plan, 1 month', amountMicros: 12_000_000, refundedMicros: 0, returnUrl: 'https://forge.example/back', expiresAt: '2027-01-05T00:00:00Z' };

describe('authorization screens', { timeout: 60_000 }, () => {
  let calls: { url: string; body: Record<string, unknown> }[] = [];
  let answers: Record<string, (body: Record<string, unknown>) => Response> = {};
  let dispose: (() => void) | undefined;
  let assign: ReturnType<typeof vi.spyOn>;

  const open = (path: string) => {
    window.history.replaceState(null, '', path);
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
  };
  const consent = () => open('/oauth/authorize/?client_id=c&state=s1');
  const text = () => document.body.textContent || '';
  const shown = (value: string) => vi.waitFor(() => expect(text()).toContain(value), { timeout: 40_000 });
  const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('button, a')].find((element) => element.textContent?.trim() === label)!;
  const box = (id: string) => document.getElementById(id) as HTMLInputElement;
  const called = (end: string) => calls.filter((call) => call.url.endsWith(end));

  beforeEach(() => {
    calls = [];
    answers = { '?path=%2Faccount%2Fsummary': () => reply({ ...accountSummary, impersonation: null }) };
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
      calls.push({ url, body });
      const answer = Object.entries(answers).find(([end]) => url.endsWith(end))?.[1];
      return answer ? answer(body) : reply({ error: { code: 'not_ready', message: 'offline' } }, 409);
    }));
    assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);
  });
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('names the app, the account and the address, and sends only the permissions kept', async () => {
    answers['/authorize'] = (body) => reply(body.approved ? { redirectUri: 'https://forge.example/callback?code=x' } : app);
    consent();
    await shown('Forge wants to access your KmerHosting account');
    await shown('Signed in as me@example.com');
    expect(text()).toContain('After you allow access, you return to forge.example.');
    expect(text()).not.toContain('Unverified app');
    box('scope-services-read').click();
    button('Allow').click();
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('https://forge.example/callback?code=x'));
    expect(called('/authorize').at(-1)!.body).toMatchObject({ approved: true, scope: 'account:read', dangerousScopeAcknowledged: false });
  });

  it('warns about an app nobody reviewed and asks again before dangerous permissions', async () => {
    answers['/authorize'] = () => reply({ ...app, verified: false, withheldScopes: ['lxc:reinstall'], scopes: ['account:read', 'lxc:power:write'] });
    consent();
    await shown('Unverified app');
    expect(text()).toContain('trust forge.example');
    expect(text()).toContain('Some permissions are not available');
    expect(button('Allow').disabled).toBe(true);
    expect(button('Cancel').disabled).toBe(false);
    box('mcp-dangerous-scope-confirm').click();
    await vi.waitFor(() => expect(button('Allow').disabled).toBe(false));
    // A changed choice asks for the confirmation again.
    box('scope-account-read').click();
    await vi.waitFor(() => expect(button('Allow').disabled).toBe(true));
    box('scope-lxc-power-write').click();
    await shown('Select at least one permission to continue.');
    expect(button('Allow').disabled).toBe(true);
    expect(called('/authorize').filter((call) => call.body.approved)).toEqual([]);
  });

  it('goes back to the app without access after Cancel', async () => {
    answers['/authorize'] = () => reply(app);
    consent();
    await shown('Forge wants to access');
    button('Cancel').click();
    const back = new URL(String(assign.mock.calls[0][0]));
    expect([back.origin + back.pathname, back.searchParams.get('error'), back.searchParams.get('state')]).toEqual(['https://forge.example/callback', 'access_denied', 's1']);
    expect(called('/authorize').filter((call) => call.body.approved)).toEqual([]);
  });

  it('says so when the request cannot be read', async () => {
    answers['/authorize'] = () => reply({ error: { code: 'invalid_client', message: 'This application is not registered.' } }, 400);
    consent();
    await shown('Unable to prepare authorization.');
    expect(button('Try again')).toBeTruthy();
    expect(button('Allow')).toBeUndefined();
  });

  it('speaks the language of the visitor', async () => {
    const language = (locale: string) => window.dispatchEvent(new CustomEvent('kmerhosting:language-change', { detail: locale }));
    answers['/authorize'] = () => reply(app);
    language('fr');
    setUiLocale('en');
    consent();
    await shown('Forge souhaite accéder à votre compte KmerHosting');
    language('en');
  });

  it('shows who is paid and how much, and pays exactly that amount', async () => {
    let status = 'pending';
    answers['/account/charge-requests/view'] = () => reply({ merchantName: 'Forge', balanceMicros: 42_800_000, charge: { ...charge, status } });
    answers['/account/charge-requests/approve'] = () => { status = 'paid'; return reply({ ok: true }); };
    open('/pay/?request=r1');
    await shown('Pay Forge');
    for (const part of ['$12.00', 'Pro plan, 1 month', '$42.80', '$30.80']) expect(text()).toContain(part);
    expect(button('Cancel payment').disabled).toBe(false);
    button('Pay $12.00').click();
    await shown('Return to Forge');
    expect(called('/account/charge-requests/approve').map((call) => call.body)).toEqual([expect.objectContaining({ requestId: 'r1', amountMicros: 12_000_000 })]);
    expect(button('Pay $12.00')).toBeUndefined();
  });

  it('does not offer to pay without enough credit', async () => {
    answers['/account/charge-requests/view'] = () => reply({ merchantName: 'Forge', balanceMicros: 2_500_000, charge });
    open('/pay/?request=r1');
    await shown('Not enough credit');
    expect(text()).toContain('$9.50');
    expect(button('Pay $12.00')).toBeUndefined();
    expect(button('Add credit')).toBeTruthy();
    expect(button('Cancel payment')).toBeTruthy();
  });
});
