import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { App } from '@/app/app';
import { accountSummary } from './fixtures';

vi.mock('@/lib/supabase-browser', () => ({
  storedSession: () => 'current',
  currentSupabaseSession: async () => null,
  currentSupabaseAccessToken: async () => 'customer-session',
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
const DAY = '2027-02-18T07:00:00Z';
let scheduled = false;
let sent: unknown[] = [];
let dispose: (() => void) | undefined;

beforeEach(() => {
  scheduled = false;
  sent = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = decodeURIComponent(String(input instanceof Request ? input.url : input));
    if (url.endsWith('/account/summary')) return reply({ ...accountSummary, impersonation: null });
    if (url.endsWith('/account/deletion/status')) {
      return reply({ exists: true, eligible: false, minimumAgeDays: 60, reRegistrationWaitDays: 90, eligibleAt: DAY, accountAgeDays: 10, creditMicros: 0, activeServiceCount: 0, blockers: [], ...(scheduled ? { scheduledFor: DAY } : {}) });
    }
    if (url.endsWith('/account/delete')) {
      sent.push(JSON.parse(String(init?.body)));
      scheduled = true;
      return reply({ deleted: false, scheduled: true, scheduledFor: DAY, emailSent: true });
    }
    if (url.endsWith('/account/deletion/cancel')) {
      scheduled = false;
      return reply({ cancelled: true });
    }
    return reply({ error: { code: 'not_ready', message: 'offline' } }, 409);
  }));
});
afterEach(() => {
  dispose?.();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('keeps the deletion of a young account for its 60th day, and takes it back', { timeout: 60_000 }, async () => {
  window.history.replaceState(null, '', '/?view=account');
  const root = document.createElement('div');
  document.body.append(root);
  dispose = render(() => <App />, root);
  const page = await vi.waitFor(() => { const box = document.querySelector<HTMLElement>('#account-deletion'); expect(box).not.toBeNull(); return box!; }, { timeout: 40_000 });
  const button = (label: string, within: ParentNode = page) => [...within.querySelectorAll('button')].find((item) => item.textContent?.trim() === label);
  await vi.waitFor(() => expect(button('Request deletion')?.disabled).toBe(false));
  button('Request deletion')!.click();
  const input = await vi.waitFor(() => {
    const field = document.querySelector<HTMLInputElement>('#account-delete-confirmation');
    expect(field?.closest('.cds--modal')?.textContent).toContain('Your account will be deleted on February 18, 2027');
    return field!;
  });
  const modal = input.closest<HTMLElement>('.cds--modal')!;
  const phrase = modal.querySelector('strong')!.textContent!;
  expect(phrase).toMatch(/^DELETE MY ACCOUNT NOW /);
  input.value = phrase;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await vi.waitFor(() => expect(button('Request deletion', modal)?.disabled).toBe(false));
  button('Request deletion', modal)!.click();
  await vi.waitFor(() => expect(button('Cancel the request')?.disabled).toBe(false));
  expect(sent).toEqual([{ confirmation: phrase, schedule: true }]);
  expect(page.textContent).toContain('Your account will be deleted on February 18, 2027');
  expect(window.location.pathname).toBe('/');
  button('Cancel the request')!.click();
  await vi.waitFor(() => expect(button('Request deletion')?.disabled).toBe(false));
  expect(page.textContent).not.toContain('will be deleted on');
});
