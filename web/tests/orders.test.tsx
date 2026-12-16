import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { App } from '@/app/app';
import { retryAmountUsd } from '@/components/billing-tabs';
import { externalChargeMicros } from '@/components/order-pay';
import { DashAuthError, pendingOrderPayPath } from '@/lib/dash-auth-api';

// Pending orders (public /order/pay/ page) and failed recharges retried from the dashboard.
const token = 'A'.repeat(64);
const settle = async () => {
  for (let index = 0; index < 300 && document.querySelector('.portal-shell[aria-busy="true"]'); index += 1) await new Promise((resolve) => setTimeout(resolve, 10));
  for (let index = 0; index < 40; index += 1) await new Promise((resolve) => setTimeout(resolve, 10));
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const order = (overrides: Record<string, unknown> = {}) => ({
  number: 'KH-ORD-20261216-AB12CD',
  product: 'hosting',
  kind: 'hosting_purchase',
  title: 'Shared Hosting Starter',
  summary: { plan: 'starter', billingMonths: 12, domain: 'example.com' },
  amountUsdMicros: 3_500_000,
  currency: 'USD',
  status: 'pending',
  failureReason: null,
  createdAt: '2026-12-16T08:00:00Z',
  expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  paidAt: null,
  ...overrides,
});

describe('order and recharge amounts', () => {
  it('retries a recharge for at least $5 and at most $5,000, rounded up to the cent', () => {
    expect(retryAmountUsd(3_200_000)).toBe('5.00');
    expect(retryAmountUsd(12_345_678)).toBe('12.35');
    expect(retryAmountUsd(9_000_000_000)).toBe('5000.00');
  });

  it('charges at least $5 for an order paid by card, PayPal or Mobile Money', () => {
    expect(externalChargeMicros(2_000_000)).toBe(5_000_000);
    expect(externalChargeMicros(12_345_000)).toBe(12_350_000);
  });

  it('only follows a payment path of the order payment page', () => {
    const error = (payPath: unknown) => new DashAuthError('Not enough credit.', 'insufficient_credit', { order: { payPath } }, 409);
    expect(pendingOrderPayPath(error(`/order/pay/?t=${token}`))).toBe(`/order/pay/?t=${token}`);
    expect(pendingOrderPayPath(error('https://evil.example/order/pay/?t=x'))).toBeNull();
    expect(pendingOrderPayPath(error(`/order/pay/?t=${token}&next=//evil`))).toBeNull();
    expect(pendingOrderPayPath(new Error('Not enough credit.'))).toBeNull();
  });
});

describe('order payment page', () => {
  let dispose: (() => void) | undefined;
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const open = async (path: string, view: () => Response) => {
    const calls: Array<{ url: string; body: string; auth: string | null }> = [];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      calls.push({ url, body: String(init?.body ?? ''), auth: new Headers(init?.headers).get('authorization') });
      if (url.includes('/dashboard-orders/public/view')) return view();
      if (url.includes('platform-status')) return json({ maintenance: false });
      return json({ error: { message: 'offline' } }, 503);
    }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    window.history.replaceState(null, '', path);
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
    await settle();
    return { root, calls };
  };

  it('shows a pending order to a signed-out visitor, with card, PayPal and Mobile Money', async () => {
    const { root, calls } = await open(`/order/pay/?t=${token}`, () => json({ order: order(), viewer: { signedIn: false, isOwner: false, creditUsdMicros: null } }));
    expect(root.querySelector('h1')?.textContent).toBe('Shared Hosting Starter');
    expect(root.textContent).toContain('KH-ORD-20261216-AB12CD');
    expect(root.textContent).toContain('PayPal');
    expect(root.textContent).toContain('Mobile Money');
    // The order costs $3.50; an external payment charges the $5 minimum.
    expect(root.textContent).toContain('$5.00');
    const view = calls.find((call) => call.url.includes('/public/view'))!;
    expect(JSON.parse(view.body)).toEqual({ token });
    expect(view.auth).toBeNull();
  });

  it('sends a signed-out visitor to sign in and back to this page to pay with credit', async () => {
    const { root } = await open(`/order/pay/?t=${token}`, () => json({ order: order(), viewer: { signedIn: false, isOwner: false, creditUsdMicros: null } }));
    const credit = root.querySelector<HTMLInputElement>('#order-method-credit');
    credit!.click();
    await settle();
    const signIn = Array.from(root.querySelectorAll<HTMLAnchorElement>('a')).find((link) => link.getAttribute('href')?.startsWith('/login/'));
    expect(signIn?.getAttribute('href')).toBe(`/login/?return_to=${encodeURIComponent(`/order/pay/?t=${token}`)}`);
  });

  it('says a closed order can no longer be paid', async () => {
    const { root } = await open(`/order/pay/?t=${token}`, () => json({ order: order({ status: 'failed', failureReason: 'expired' }), viewer: { signedIn: false, isOwner: false, creditUsdMicros: null } }));
    expect(root.querySelector('#order-method-camerpay')).toBeNull();
    expect(root.textContent).toContain('Expired');
  });

  it('refuses a link without a valid token without asking the server', async () => {
    const { root, calls } = await open('/order/pay/?t=short', () => json({}, 500));
    expect(calls.some((call) => call.url.includes('/public/view'))).toBe(false);
    expect(root.textContent).toContain('This payment link is not valid');
  });
});
