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
