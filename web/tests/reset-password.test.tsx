import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { App } from '@/app/app';

// A recovery link works once. Mail security scanners open links (some run the page), so the
// reset page must not use the link when it opens, only when the new password is sent.
const settle = async () => {
  for (let index = 0; index < 300 && document.querySelector('.portal-shell[aria-busy="true"]'); index += 1) await new Promise((resolve) => setTimeout(resolve, 10));
  for (let index = 0; index < 40; index += 1) await new Promise((resolve) => setTimeout(resolve, 10));
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('reset-password link', () => {
  let dispose: (() => void) | undefined;
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    window.localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const open = async (verify: () => Response) => {
    const verifies: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes('/auth/v1/verify')) {
        verifies.push(String(init?.body ?? ''));
        return verify();
      }
      if (url.includes('pwnedpasswords')) return new Response('0000000000000000000000000000000000A:1\n', { status: 200 });
      if (url.includes('platform-status')) return json({ maintenance: false });
      return json({}, 503);
    }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    window.history.replaceState(null, '', '/reset-password/?token_hash=pkce_abc123&type=recovery');
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
    await settle();
    return verifies;
  };

  const submit = async (password: string) => {
    const form = document.querySelector<HTMLFormElement>('form.account-auth-form')!;
    for (const name of ['password', 'confirmPassword']) {
      const input = form.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
      input.value = password;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await settle();
  };

  it('does not use the link when the page opens', async () => {
    const verifies = await open(() => json({ error_code: 'otp_expired', msg: 'Email link is invalid or has expired' }, 403));
    expect(verifies).toHaveLength(0);
    expect(document.querySelector('h1')?.textContent).not.toMatch(/expired/i);
    expect(document.querySelector<HTMLInputElement>('input[name="password"]')?.disabled).toBe(false);
  });

  it('uses the link once, when the new password is sent', async () => {
    const verifies = await open(() => json({ code: 403, error_code: 'otp_expired', msg: 'Email link is invalid or has expired' }, 403));
    await submit('Correct-Horse-Battery-9');
    expect(verifies).toHaveLength(1);
    expect(verifies[0]).toContain('pkce_abc123');
    expect(verifies[0]).toContain('recovery');
    // Supabase refused the link: the page says so, without a boxed icon.
    expect(document.querySelector('h1')?.textContent).toMatch(/expired/i);
    expect(document.querySelector('.account-auth-expired')).not.toBeNull();
    expect(document.querySelector('.account-auth-confirmation__icon')).toBeNull();
  });

  it('keeps the form and shows the error when Supabase fails for another reason', async () => {
    const verifies = await open(() => json({ code: 500, error_code: 'unexpected_failure', msg: 'Database error' }, 500));
    await submit('Correct-Horse-Battery-9');
    expect(verifies.length).toBeGreaterThanOrEqual(1);
    expect(document.querySelector('h1')?.textContent).not.toMatch(/expired/i);
    expect(document.querySelector('input[name="password"]')).not.toBeNull();
  });

  it('does not spend the link when the two passwords differ', async () => {
    const verifies = await open(() => json({}, 403));
    const form = document.querySelector<HTMLFormElement>('form.account-auth-form')!;
    form.querySelector<HTMLInputElement>('input[name="password"]')!.value = 'Correct-Horse-Battery-9';
    form.querySelector<HTMLInputElement>('input[name="confirmPassword"]')!.value = 'Correct-Horse-Battery-8';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await settle();
    expect(verifies).toHaveLength(0);
  });
});

// After the new password is saved the page must never fall back to "link expired": not while
// it signs the user in, not when the user comes back to /reset-password/ (Back, a reload).
describe('reset-password success', () => {
  let dispose: (() => void) | undefined;
  let observer: MutationObserver | undefined;
  afterEach(() => {
    observer?.disconnect();
    observer = undefined;
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  // As Supabase answers: a session opened with a token hash is marked 'otp', never 'recovery'.
  const b64 = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const now = Math.floor(Date.now() / 1000);
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', email: 'a@b.c', exp: now + 3600, iat: now, aal: 'aal1', amr: [{ method: 'otp', timestamp: now }], session_id: 's1', role: 'authenticated' })}.c2ln`;
  const user = { id: 'u1', email: 'a@b.c', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, factors: [], created_at: new Date().toISOString() };

  const start = async (path: string, options: { logoutStatus?: number; refusePassword?: number } = {}) => {
    let refusals = options.refusePassword ?? 0;
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      calls.push(`${init?.method || 'GET'} ${url.replace(/^https?:\/\/[^/]+/, '')}`);
      if (url.includes('/auth/v1/verify')) return json({ access_token: token, refresh_token: 'r1', expires_in: 3600, expires_at: now + 3600, token_type: 'bearer', user });
      if (init?.method === 'PUT' && url.includes('/auth/v1/user') && refusals-- > 0) return json({ code: 422, error_code: 'same_password', msg: 'New password should be different from the old password.' }, 422);
      if (url.includes('/auth/v1/user')) return json(user);
      if (url.includes('/auth/v1/logout')) return new Response(null, { status: options.logoutStatus ?? 204 });
      if (url.includes('pwnedpasswords')) return new Response('0000000000000000000000000000000000A:1\n', { status: 200 });
      if (url.includes('platform-status')) return json({ maintenance: false });
      if (url.includes('/functions/v1/')) return json({ ok: true });
      return json({}, 503);
    }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    window.history.replaceState(null, '', path);
    const headings: string[] = [];
    observer = new MutationObserver(() => {
      const text = document.querySelector('h1')?.textContent;
      if (text) headings.push(text);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
    await settle();
    return { calls, headings };
  };

  const submit = async (password: string) => {
    const form = document.querySelector<HTMLFormElement>('form.account-auth-form')!;
    for (const name of ['password', 'confirmPassword']) form.querySelector<HTMLInputElement>(`input[name="${name}"]`)!.value = password;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await settle();
    await settle();
  };

  it('saves the password, drops the link from the address and never shows the expired screen', async () => {
    const { calls, headings } = await start('/reset-password/?token_hash=pkce_abc123&type=recovery');
    await submit('Correct-Horse-Battery-9');
    expect(calls.filter((call) => call.includes('/auth/v1/verify'))).toHaveLength(1);
    expect(calls.some((call) => call.startsWith('PUT') && call.includes('/auth/v1/user'))).toBe(true);
    expect(headings.some((text) => /expired/i.test(text))).toBe(false);
    expect(window.location.search).not.toContain('token_hash');
    expect(window.location.pathname).not.toBe('/reset-password/');
    expect(window.sessionStorage.getItem('kmerhosting_dash_password_reset_done')).not.toBeNull();
  });

  it('lets the user try another password after a refused one, without the link', async () => {
    const { calls, headings } = await start('/reset-password/?token_hash=pkce_abc123&type=recovery', { refusePassword: 1 });
    await submit('Correct-Horse-Battery-9');
    expect(headings.some((text) => /expired/i.test(text))).toBe(false);
    expect(document.querySelector('input[name="password"]')).not.toBeNull();
    await submit('Correct-Horse-Battery-10');
    expect(calls.filter((call) => call.includes('/auth/v1/verify'))).toHaveLength(1);
    expect(calls.filter((call) => call.startsWith('PUT') && call.includes('/auth/v1/user'))).toHaveLength(2);
    expect(headings.some((text) => /expired/i.test(text))).toBe(false);
    expect(window.sessionStorage.getItem('kmerhosting_dash_password_reset_done')).not.toBeNull();
  });

  it('does not open the form for an ordinary session without a recovery link', async () => {
    await start('/reset-password/?token_hash=pkce_abc123&type=recovery');
    await submit('Correct-Horse-Battery-9');
    dispose?.();
    document.body.innerHTML = '';
    window.sessionStorage.clear();
    // Still signed in, but the link was spent: the page asks for a new one.
    await start('/reset-password/');
    expect(document.querySelector('h1')?.textContent).toMatch(/expired/i);
  });

  it('still confirms the change when signing out other devices fails', async () => {
    const { headings } = await start('/reset-password/?token_hash=pkce_abc123&type=recovery', { logoutStatus: 500 });
    await submit('Correct-Horse-Battery-9');
    expect(headings.some((text) => /expired/i.test(text))).toBe(false);
    expect(window.location.search).not.toContain('token_hash');
  });

  it('shows "password changed", not an expired link, when the user comes back to the page', async () => {
    window.sessionStorage.setItem('kmerhosting_dash_password_reset_done', String(Date.now()));
    const { calls, headings } = await start('/reset-password/');
    expect(calls.some((call) => call.includes('/auth/v1/verify'))).toBe(false);
    expect(headings.some((text) => /expired/i.test(text))).toBe(false);
    expect(document.querySelector('h1')?.textContent).toMatch(/password changed/i);
    expect(document.querySelector('.account-auth-reset-done')).not.toBeNull();
  });
});
