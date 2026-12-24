import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { App } from '@/app/app';

// Supabase refuses to resend a confirmation link without a bot check token, and a token works
// once. Signing in with an unverified email must therefore run a new check before the resend.
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('sign-in with an unverified email', () => {
  let dispose: (() => void) | undefined;
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    window.localStorage.clear();
    window.sessionStorage.clear();
    delete window.turnstile;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const signIn = async (resend: () => Response) => {
    let issued = 0;
    const spent: string[] = [];
    const resends: string[] = [];
    const callbacks = new Map<string, (token: string) => void>();
    const issue = (id: string) => setTimeout(() => callbacks.get(id)?.(`token-${++issued}`), 5);
    window.turnstile = {
      render: (_element, options) => { const id = `w${callbacks.size + 1}`; callbacks.set(id, options.callback); issue(id); return id; },
      reset: (id) => { if (id) issue(id); },
      remove: (id) => { callbacks.delete(id); },
    };
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes('/auth/v1/token') || url.includes('/auth/v1/resend')) {
        const token = JSON.parse(String(init?.body)).gotrue_meta_security?.captcha_token as string | undefined;
        if (!token || spent.includes(token)) return json({ code: 400, error_code: 'captcha_failed', msg: 'captcha protection: request disallowed' }, 400);
        spent.push(token);
        if (url.includes('/auth/v1/token')) return json({ code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' }, 400);
        resends.push(String(init?.body));
        return resend();
      }
      if (url.includes('platform-status')) return json({ maintenance: false });
      return json({}, 503);
    }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    window.history.replaceState(null, '', '/login/');
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
    for (let index = 0; index < 300 && !document.querySelector('form.account-auth-form'); index += 1) await wait(10);
    await wait(100);
    const form = document.querySelector<HTMLFormElement>('form.account-auth-form')!;
    for (const [name, value] of [['email', 'customer@example.com'], ['password', 'Correct-Horse-Battery-9']]) {
      const input = form.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await wait(500);
    return resends;
  };

  it('sends one new link with a fresh bot check and shows the panel', async () => {
    const resends = await signIn(() => json({}));
    expect(resends).toHaveLength(1);
    expect(resends[0]).toContain('customer@example.com');
    expect(document.querySelector('.account-auth-confirmation__email')?.textContent).toBe('customer@example.com');
    expect(document.querySelector('form.account-auth-form')).toBeNull();
  });

  it('keeps a working resend button when the link could not be sent', async () => {
    const resends = await signIn(() => json({ code: 500, error_code: 'unexpected_failure', msg: 'Error sending email' }, 500));
    expect(resends.length).toBeGreaterThanOrEqual(1);
    const before = resends.length;
    const button = document.querySelector<HTMLButtonElement>('.account-auth-confirmation button')!;
    expect(button.disabled).toBe(false);
    button.click();
    await wait(200);
    expect(resends.length).toBeGreaterThan(before);
  });

  it('goes back to the sign-in form to use another email', async () => {
    await signIn(() => json({}));
    document.querySelector<HTMLAnchorElement>('.account-auth-confirmation a')!.click();
    await wait(50);
    expect(document.querySelector('form.account-auth-form')).not.toBeNull();
  });
});
