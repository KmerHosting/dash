import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { accountSummary } from './fixtures';

const session = { access_token: 'customer-session', user: { id: 'me', email: 'me@example.com' } };
// The browser's session: who is signed in, and what storage says of it before any request.
let user: string | null = null;
let stored: 'none' | 'current' | 'expired' = 'none';
vi.mock('@/lib/supabase-browser', () => ({
  storedSession: () => stored,
  currentSupabaseSession: async () => (user ? session : null),
  currentSupabaseAccessToken: async () => (user ? session.access_token : null),
  supabaseBrowser: {
    auth: {
      // As slow as a real one: prices are already on screen when a kept order is restored.
      getClaims: async () => (await new Promise((resolve) => setTimeout(resolve, 60)), { data: user ? { claims: { sub: user } } : null, error: null }),
      getSession: async () => ({ data: { session: null }, error: null }),
      getUserIdentities: async () => ({ data: { identities: [] }, error: null }),
      signOut: async () => ({ error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { nextLevel: 'aal1', currentLevel: 'aal1' }, error: null }), listFactors: async () => ({ data: { all: [], totp: [] }, error: null }) },
    },
    removeChannel: async () => 'ok',
  },
}));

import { App } from '@/app/app';
import { forgetCatalog, guestProduct } from '@/lib/guest-catalog';
import { guestOrderView } from '@/lib/guest-views';
import { mayFinish } from '@/lib/purchase-draft';
import { setUiLocale } from '@/lib/ui-i18n';

const plan = (code: string, kind: string, price: number, open = true) => ({
  code, panel: 'directadmin', service_kind: kind, name: `Plan ${code}`, description: '', monthly_price_micros: price, storage_gb: 10, bandwidth_gb: null,
  account_limit: 5, storage_mb: null, email_accounts: 10, databases: 5, features: [], sort_order: 1, free: price === 0, open, closedReason: null,
});
const plans = [plan('da-starter', 'shared', 3_000_000), plan('da-old', 'shared', 2_000_000, false), plan('rs-start', 'reseller', 20_000_000)];
const emailHosting = {
  plans: [{ id: 'mail-1', name: 'Mail Basic', monthly_price: 2, mailbox_limit: 5, domain_limit: 1, storage_bytes_per_mailbox: 1e9, features: [] }],
  terms: [{ months: 1, label: '1 month', discount_percent: 0 }, { months: 12, label: '12 months', discount_percent: 10 }],
};
const contact = { firstName: 'Awa', lastName: 'Ngo', email: 'awa@example.com', phoneCountryCode: '237', phone: '600000000', address: 'Rue 1', city: 'Douala', state: 'LT', postalCode: '00237', country: 'CM' };
const token = 'T'.repeat(64);
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const refusal = (requiredMicros: number, balanceMicros: number, order = false) => reply({ error: {
  code: 'insufficient_credit', message: 'Not enough credit.',
  details: { requiredMicros, balanceMicros, missingMicros: requiredMicros - balanceMicros, ...(order ? { order: { id: 'o1', number: 'KH-1', payPath: `/order/pay/?t=${token}`, expiresAt: '2099-01-01T00:00:00Z' } } : {}) },
} }, 409);
type Call = { url: string; auth: string | null; body: Record<string, any> };

describe('orders without an account', { timeout: 90_000 }, () => {
  let calls: Call[] = [];
  let balance = 0;
  let hostingPrice = 3_000_000;
  let domainPrice = 12;
  let payAnswer: () => Response;
  // Answers about a promo code: the account's one, and the public one (none on an older function).
  let promo: (order: { code: string; product: string; months: number; amountMicros: number }) => Response | Promise<Response>;
  let publicPromo = false;
  let dispose: (() => void) | undefined;
  let assign: ReturnType<typeof vi.spyOn>;

  const search = (name: string) => ({ results: [{
    domainName: name, registrar: { domainName: name, available: !name.startsWith('taken'), isAvailable: !name.startsWith('taken'), isPremium: false, customerPriceUsd: domainPrice },
    price: { tld: '.com', registration_price_usd: domainPrice, renewal_price_usd: 14, transfer_price_usd: 11, registration_periods: [1, 2], transfer_periods: [1], supports_privacy: true, provider_attributes: [] },
  }] });
  // The gateway: { product, service, path, payload } in the body.
  const product = (body: Record<string, any>) => {
    const { payload = {} } = body;
    const name = `${body.product}/${body.service}${body.path === '/' ? '' : body.path}`;
    const paid = (micros: number, order = false) => (balance < micros ? refusal(micros, balance, order) : reply({ order: { service_id: 's1' } }));
    switch (name) {
      case 'hosting/management/bootstrap': return reply({ freeGrants: [], billingPeriods: [1, 3, 6, 12], managedMarkupPercent: 20, plans: plans.filter((item) => item.service_kind === 'shared').map((item) => ({ ...item, published: true, active: item.open })), services: [], renewalQuotesByService: {} });
      case 'hosting/cancellation/bootstrap': return reply({ services: [] });
      case 'hosting/management/quote': return reply({ amountMicros: hostingPrice * payload.billingMonths, monthlyRateMicros: hostingPrice, billingMonths: payload.billingMonths, supportLevel: payload.supportLevel });
      case 'hosting/management/dns': return reply({ dns: null, check: null });
      case 'hosting/management/purchase': return paid(hostingPrice * payload.billingMonths, true);
      case 'hosting/management/reseller/bootstrap': return reply({ plans: plans.filter((item) => item.service_kind === 'reseller').map((item) => ({ ...item, published: true, active: true })), services: [], renewalQuotesByService: {}, domainEntitlements: [] });
      case 'hosting/management/reseller/quote': return reply({ planCode: payload.planCode, amountMicros: 20_000_000, billingMonths: payload.billingMonths, discountPercent: 0 });
      case 'hosting/management/reseller/purchase': return paid(20_000_000);
      case 'domain/api/dash': return reply({ domains: [], orders: [], balanceUsd: 0, balanceSource: 'credit', testMode: false });
      case 'domain/api/contacts': return body.method === 'GET' ? reply({ contacts: [] }) : reply({ contact: { id: 'c1', label: 'Default', first_name: payload.firstName, last_name: payload.lastName, email: payload.email, is_default: true } }, 201);
      case 'domain/search/prices': return reply({ prices: [] });
      case 'domain/order/included-domains': return reply({ entitlements: [] });
      case 'domain/search': return reply(search(payload.domainName));
      case 'domain/pricing': return reply({ customerPriceUsd: domainPrice });
      case 'domain/order/registration': case 'domain/order/transfer': return paid(domainPrice * 1_000_000, true);
      case 'emails/catalog': return reply(emailHosting);
      case 'emails/api':
        if (payload.action === 'dashboard') return reply({ ok: true, wallet: null, services: [], mailboxes: [], invoices: [], notifications: [] });
        if (payload.action === 'wallet_transactions') return reply({ transactions: [] });
        if (payload.action === 'purchase_service') return reply(balance < 2_000_000 ? { status: 'requires_credit', total: 2, balance: balance / 1e6, amountMissing: 2 - balance / 1e6 } : { status: 'paid' });
    }
    return reply({ error: { code: 'not_ready', message: `no answer for ${name}` } }, 409);
  };

  const open = (path: string) => {
    window.history.replaceState(null, '', path);
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
  };
  const close = () => { dispose?.(); dispose = undefined; document.body.innerHTML = ''; };
  const text = () => document.body.textContent || '';
  const shown = (value: string) => vi.waitFor(() => expect(text()).toContain(value), { timeout: 40_000 });
  const popup = (title: string) => vi.waitFor(() => expect(document.querySelector('.cds--modal.is-visible')?.textContent ?? '').toContain(title), { timeout: 40_000 });
  const pause = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms));
  const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((element) => element.textContent?.trim() === label);
  const press = async (label: string) => { await vi.waitFor(() => { const found = button(label); expect(found, label).toBeTruthy(); expect(found!.disabled, label).toBe(false); }, { timeout: 40_000 }); button(label)!.click(); };
  const input = (id: string) => document.getElementById(id) as HTMLInputElement;
  const type = async (id: string, value: string) => {
    await vi.waitFor(() => expect(input(id), id).toBeTruthy(), { timeout: 40_000 });
    input(id).value = value;
    input(id).dispatchEvent(new Event('input', { bubbles: true }));
    input(id).dispatchEvent(new Event('change', { bubbles: true }));
  };
  const tick = async (id: string) => { await vi.waitFor(() => expect(input(id), id).toBeTruthy(), { timeout: 40_000 }); input(id).click(); };
  const sent = (path: string) => calls.filter((call) => call.body.path === path);
  const paidWithCredit = () => calls.filter((call) => call.url.includes('/pay-with-credit'));
  const drafts = () => Object.keys(window.localStorage).filter((key) => key.startsWith('kmerhosting.purchase.')).map((key) => JSON.parse(window.localStorage.getItem(key)!));
  const signIn = (id = 'me') => { user = id; stored = 'current'; };

  beforeEach(() => {
    user = null;
    stored = 'none';
    calls = [];
    balance = 0;
    hostingPrice = 3_000_000;
    domainPrice = 12;
    payAnswer = () => reply({ order: { status: 'paid' } });
    promo = () => reply({ error: { code: 'promo_invalid', message: 'This promo code has expired.' } }, 400);
    publicPromo = false;
    forgetCatalog();
    setUiLocale('en');
    vi.stubGlobal('fetch', vi.fn(async (request: RequestInfo | URL, init?: RequestInit) => {
      const url = String(request instanceof Request ? request.url : request);
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
      calls.push({ url, auth: new Headers(init?.headers).get('authorization'), body });
      const params = new URL(url, 'https://x.example').searchParams;
      if (url.includes('dashboard-public-catalog')) {
        if (params.get('quote') === 'hosting') return reply({ amountMicros: (params.get('plan') === 'rs-start' ? 20_000_000 : hostingPrice) * Number(params.get('months')), monthlyRateMicros: 1, billingMonths: Number(params.get('months')), supportLevel: params.get('support') });
        if (params.get('quote') === 'domain') return reply({ customerPriceUsd: domainPrice });
        if (params.get('quote') === 'promo' && publicPromo) return promo({ code: params.get('code')!, product: params.get('product')!, months: Number(params.get('months')), amountMicros: Number(params.get('amount')) });
        if (params.has('quote')) return reply({ error: { code: 'invalid_quote', message: 'Use quote=hosting or quote=domain.' } }, 400);
        return reply({ currency: 'USD', sharedHosting: plans, emailHosting, lxc: [], domains: [] });
      }
      if (url.includes('api.kmerhosting.com/domain-search')) return reply(search(params.get('domain')!));
      if (url.includes('/pay-with-credit')) return payAnswer();
      if (url.includes('promo%2Fquote') || url.includes('/promo/quote')) return promo(body as Parameters<typeof promo>[0]);
      if (url.endsWith('?path=%2Faccount%2Fsummary')) return reply({ ...accountSummary, impersonation: null, credit: { balanceMicros: balance, balanceCents: balance / 10_000, updatedAt: null } });
      if (body.product) return product(body);
      if (url.includes('platform-status')) return reply({ maintenance: false });
      return reply({ error: { code: 'not_ready', message: 'offline' } }, 409);
    }));
    assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    close();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('opens only the order pages', () => {
    for (const view of ['shared-hosting', 'wordpress-hosting', 'php-hosting', 'nodejs-hosting', 'free-hosting', 'domains', 'email-hosting', 'reseller-hosting']) expect(guestOrderView(undefined, `?view=${view}`)).toBe(view);
    for (const view of ['', 'overview', 'credit', 'services', 'keys', 'account', 'billing-documents', 'renewals', 'pricing-shared']) expect(guestOrderView(undefined, `?view=${view}`)).toBeNull();
    expect(guestOrderView('domains', '?view=keys')).toBe('domains');
  });

  it.each(['/', '/?view=credit', '/notifications/', '/pricing/', '/services/domains/'])('keeps %s behind the sign-in page', async (path) => {
    open(path);
    await vi.waitFor(() => expect(window.location.pathname).toBe('/login/'), { timeout: 40_000 });
  });

  it.each([
    ['/shared-hosting/', 'Order Shared Hosting'], ['/?view=wordpress-hosting', 'Order Shared Hosting'], ['/domains/', 'Register or transfer a domain'],
    ['/email-hosting/', 'Order Email Hosting'], ['/reseller-hosting/', 'New reseller plan'], ['/?view=free-hosting', 'Free Shared Hosting'],
  ])('shows the form of %s without any request of an account', async (path, heading) => {
    open(path);
    await shown(heading);
    await pause();
    expect(button('Sign in')).toBeTruthy();
    expect(text()).not.toContain('Balance');
    expect(document.querySelector('.dash-carbon-sidenav')).toBeNull();
    expect(calls.filter((call) => call.auth || call.body.product || call.url.includes('dashboard-auth'))).toEqual([]);
    expect(document.querySelector('.dash-toast-region > *')).toBeNull();
  });

  it('never answers an account call and never sends one', async () => {
    await expect(guestProduct('hosting', 'management', '/purchase', {})).rejects.toMatchObject({ code: 'session_required' });
    await expect(guestProduct('domain', 'api', '/contacts', { firstName: 'A' })).rejects.toMatchObject({ code: 'session_required' });
    expect(calls).toEqual([]);
  });

  it('waits for an expired session instead of showing the guest page, then opens the dashboard', async () => {
    user = 'me';
    stored = 'expired';
    open('/shared-hosting/');
    expect(document.querySelector('.portal-shell--guest')).toBeNull();
    await shown('Order Shared Hosting');
    expect(document.querySelector('.portal-shell--guest')).toBeNull();
    expect(document.querySelector('.dash-carbon-sidenav')).toBeTruthy();
  });

  it('hosting: keeps the order, comes back after sign-in without paying, then pays the pending order once', async () => {
    open('/shared-hosting/?plan=da-starter&months=3');
    await type('hosting-order-domain', 'shop.com');
    await tick('hosting-dns-ack');
    await tick('hosting-order-consent');
    await press('Pay $9.00 from balance');
    await popup('Sign in to pay');
    const [draft] = drafts();
    expect(draft).toMatchObject({ kind: 'hosting', resume: 'signin', accountId: null, amountMicros: 9_000_000 });
    expect(calls.some((call) => call.auth)).toBe(false);
    close();

    signIn();
    balance = 1_000_000;
    open(`/shared-hosting/?order=1&draft=${draft.id}`);
    // A low balance opens the pop-up at once; nothing is sent.
    await popup('Not enough balance');
    expect(input('hosting-order-domain').value).toBe('shop.com');
    expect(input('hosting-dns-ack').checked).toBe(true);
    expect(input('hosting-order-consent').checked).toBe(true);
    expect(sent('/purchase')).toHaveLength(0);
    [...document.querySelectorAll<HTMLButtonElement>('.cds--modal.is-visible button')].find((element) => element.textContent?.trim() === 'Cancel')!.click();
    await press('Pay $9.00 from balance');
    await vi.waitFor(() => expect(sent('/purchase')).toHaveLength(1));
    await vi.waitFor(() => expect(drafts().at(-1)?.data.payToken).toBe(token));
    const [topup] = drafts();
    expect(topup).toMatchObject({ resume: 'topup', accountId: 'me', amountMicros: 9_000_000 });
    close();

    balance = 20_000_000;
    open(`/shared-hosting/?order=1&draft=${topup.id}`);
    await shown('Shared Hosting order created');
    await pause();
    expect(paidWithCredit().map((call) => call.body.token)).toEqual([token]);
    expect(sent('/purchase')).toHaveLength(1);
    expect(drafts()).toEqual([]);
    close();

    // Back button or a second tab on the same address: nothing left to send.
    open(`/shared-hosting/?order=1&draft=${topup.id}`);
    await shown('Order Shared Hosting');
    await pause();
    expect(paidWithCredit()).toHaveLength(1);
  });

  const refusedHosting = async () => {
    signIn();
    open('/shared-hosting/?plan=da-starter');
    await type('hosting-order-domain', 'shop.com');
    await tick('hosting-order-consent');
    await press('Pay $3.00 from balance');
    await popup('Not enough balance');
    await vi.waitFor(() => expect(drafts()).toHaveLength(1));
    const [draft] = drafts();
    close();
    balance = 20_000_000;
    return `/shared-hosting/?order=1&draft=${draft.id}`;
  };

  it('does not finish when the price went up', async () => {
    const path = await refusedHosting();
    hostingPrice = 4_000_000;
    open(path);
    await shown('The price has changed. Check the new amount before paying.');
    await pause();
    expect(button('Pay $4.00 from balance')).toBeTruthy();
    expect(paidWithCredit()).toHaveLength(0);
    expect(sent('/purchase')).toHaveLength(1);
  });

  it('does not show or finish the order of another account', async () => {
    const path = await refusedHosting();
    signIn('somebody-else');
    open(path);
    await shown('Order Shared Hosting');
    await pause();
    expect(input('hosting-order-domain').value).toBe('');
    expect(paidWithCredit()).toHaveLength(0);
    expect(sent('/purchase')).toHaveLength(1);
  });

  it('sends a new order only when the server closed the pending one without charging', async () => {
    const path = await refusedHosting();
    payAnswer = () => reply({ order: { status: 'failed' } });
    open(path);
    await shown('Shared Hosting order created');
    expect(paidWithCredit()).toHaveLength(1);
    const keys = sent('/purchase').map((call) => call.body.payload.idempotencyKey);
    expect(new Set(keys).size).toBe(2);
  });

  it('never sends a second order when the pending one is still being processed', async () => {
    const path = await refusedHosting();
    payAnswer = () => reply({ order: { status: 'processing' } });
    open(path);
    await shown('Payment received');
    await pause();
    expect(paidWithCredit()).toHaveLength(1);
    expect(sent('/purchase')).toHaveLength(1);
  });

  it('finishes at a lower price, never at a higher one or for another account', () => {
    const draft = { resume: 'topup' as const, accountId: 'me', amountMicros: 9_000_000 };
    expect(mayFinish(draft, { accountId: 'me', amountMicros: 9_000_000 })).toBe(true);
    expect(mayFinish(draft, { accountId: 'me', amountMicros: 8_000_000 })).toBe(true);
    expect(mayFinish(draft, { accountId: 'me', amountMicros: 9_010_000 })).toBe(false);
    expect(mayFinish(draft, { accountId: 'me', amountMicros: 0 })).toBe(false);
    expect(mayFinish(draft, { accountId: 'other', amountMicros: 9_000_000 })).toBe(false);
    expect(mayFinish({ ...draft, accountId: null }, { accountId: null, amountMicros: 9_000_000 })).toBe(false);
    expect(mayFinish({ ...draft, resume: 'signin' }, { accountId: 'me', amountMicros: 9_000_000 })).toBe(false);
  });

  it.each([['submitted', 'Shared Hosting and included domain submitted'], ['to_claim', 'Hosting created; included domain still claimable']])('included domain: the server registers it with the pending order (%s)', async (includedDomain, message) => {
    open('/shared-hosting/?plan=da-starter&months=12&domain=mine.com&domain_mode=included');
    for (const [key, value] of Object.entries(contact)) await type(`hosting-registrant-${key}`, value);
    await tick('hosting-order-consent');
    await press('Pay $36.00 from balance');
    await popup('Sign in to pay');
    const [guest] = drafts();
    close();

    signIn();
    balance = 1_000_000;
    open(`/shared-hosting/?order=1&draft=${guest.id}`);
    await popup('Not enough balance');
    [...document.querySelectorAll<HTMLButtonElement>('.cds--modal.is-visible button')].find((element) => element.textContent?.trim() === 'Cancel')!.click();
    await press('Pay $36.00 from balance');
    await vi.waitFor(() => expect(sent('/purchase')).toHaveLength(1));
    expect(sent('/purchase')[0].body.payload).toMatchObject({ domainMode: 'included', includedDomainName: 'mine.com', includedDomainContactId: 'c1' });
    await vi.waitFor(() => expect(drafts().at(-1)?.data.payToken).toBe(token));
    const [topup] = drafts();
    close();

    balance = 90_000_000;
    payAnswer = () => reply({ order: { status: 'paid', includedDomain } });
    open(`/shared-hosting/?order=1&draft=${topup.id}`);
    await shown(message);
    expect(paidWithCredit()).toHaveLength(1);
    expect(sent('/purchase')).toHaveLength(1);
    expect(sent('/included-domains/claim')).toHaveLength(0);
  });

  it('keeps a promo code signed out and checks it after signing in', async () => {
    open('/email-hosting/');
    await type('email-order-domain', 'shop.com');
    await type('email-order-promo', 'HELLO');
    await press('Apply');
    await shown('Your code is checked after you sign in.');
    await tick('email-order-consent');
    await press('Pay $2.00 from balance');
    await popup('Sign in to pay');
    const [draft] = drafts();
    close();
    signIn();
    balance = 50_000_000;
    open(`/email-hosting/?order=1&draft=${draft.id}`);
    await shown('This promo code has expired.');
    await pause();
    expect(calls.filter((call) => call.body.payload?.action === 'purchase_service')).toHaveLength(0);
  });

  it('domain transfer: the code stays out of the draft, the contact is created once signed in', async () => {
    open('/domains/?domain=taken.com&mode=transfer');
    await type('domain-transfer-code', 'SECRET-EPP');
    for (const [key, value] of Object.entries(contact)) await type(`domain-registrant-${key}`, value);
    await tick('domain-order-consent');
    await press('Pay $12.00 from balance');
    await popup('Sign in to pay');
    const [draft] = drafts();
    expect(JSON.stringify(draft)).not.toContain('SECRET-EPP');
    expect(draft.data.form.contact.firstName).toBe('Awa');
    close();

    signIn();
    balance = 50_000_000;
    open(`/domains/?order=1&draft=${draft.id}`);
    await vi.waitFor(() => expect(input('domain-transfer-code')?.value).toBe('SECRET-EPP'), { timeout: 40_000 });
    expect(window.sessionStorage.getItem('kmerhosting_dash_transfer_code')).toBeNull();
    await pause();
    expect(sent('/transfer')).toHaveLength(0);
    await press('Pay $12.00 from balance');
    await shown('Domain transfer submitted');
    expect(sent('/transfer')).toHaveLength(1);
    expect(sent('/transfer')[0].body.payload).toMatchObject({ domainName: 'taken.com', contactId: 'c1', authCode: 'SECRET-EPP', expectedPriceUsd: 12 });
  });

  it('asks for a lost transfer code again', async () => {
    signIn();
    balance = 50_000_000;
    window.localStorage.setItem('kmerhosting.purchase.lost', JSON.stringify({ id: 'lost', savedAt: Date.now(), kind: 'domain', resume: 'signin', accountId: null, idempotencyKey: 'k'.repeat(20), amountMicros: 12_000_000, data: { request: null, payToken: null, member: null, fullMicros: 12_000_000, form: { domainName: 'taken.com', mode: 'transfer', years: '1', attributes: {}, contactId: '', contact: null, promoCode: null, offerDeclinedFor: '', consent: false } } }));
    open('/domains/?order=1&draft=lost');
    await shown('Transfer authorization code required');
    expect(input('domain-order-consent').checked).toBe(false);
    expect(sent('/transfer')).toHaveLength(0);
  });

  it.each([
    ['email', '/email-hosting/', 'email-order-domain', 'email-order-consent', 'Pay $2.00 from balance', 'Email Hosting order paid'],
    ['reseller', '/reseller-hosting/', 'reseller-primary-domain', 'reseller-order-consent', 'Pay $20.00 from balance', 'Reseller Hosting order confirmed'],
  ])('%s: tops up and sends the purchase once', async (kind, path, domainId, consentId, pay, done) => {
    signIn();
    open(path);
    await type(domainId, 'shop.com');
    await tick(consentId);
    await press(pay);
    await popup('Not enough balance');
    await vi.waitFor(() => expect(drafts()).toHaveLength(1));
    const [draft] = drafts();
    expect(draft).toMatchObject({ kind, resume: 'topup', accountId: 'me' });
    close();
    calls = [];
    balance = 90_000_000;
    open(`${path}?order=1&draft=${draft.id}`);
    await shown(done);
    await pause();
    const purchases = calls.filter((call) => call.body.path === '/reseller/purchase' || call.body.payload?.action === 'purchase_service');
    expect(purchases).toHaveLength(1);
    if (kind === 'reseller') expect(purchases[0].body.payload.idempotencyKey).toBe(draft.idempotencyKey);
  });

  // Half price from 12 months, as a real code with a minimum period.
  const halfYearly = (order: Parameters<typeof promo>[0]) => (order.months && order.months < 12
    ? reply({ error: { code: 'promo_code_period_too_short', message: 'No.' } }, 409)
    : reply({ ...order, discountMicros: order.amountMicros / 2, totalMicros: order.amountMicros / 2 }));
  const before = () => document.querySelector('s.promo-total-before')?.textContent;
  const askedPromo = () => calls.filter((call) => call.url.includes('quote=promo') || call.url.includes('promo%2Fquote') || call.url.includes('/promo/quote'));

  it.each([
    ['hosting', '/shared-hosting/?months=12&promo=half50', '$36.00', '$18.00'],
    ['reseller', '/reseller-hosting/?months=12&promo=HALF50', '$240.00', '$120.00'],
    ['email', '/email-hosting/?months=12&promo=HALF50', '$21.60', '$10.80'],
    ['domain', '/domains/?domain=shop.com&promo=HALF50', '$12.00', '$6.00'],
  ])('%s: a promo link shows its discount from the first view, signed out', async (_name, path, full, total) => {
    publicPromo = true;
    promo = halfYearly;
    open(path);
    await shown('Discount (HALF50)');
    expect(text()).toContain(`Subtotal${full}`);
    expect(text()).toContain(`−${total}`);
    expect(before()).toBe(full);
    await shown(`Pay ${total} from balance`);
    expect(askedPromo()).toHaveLength(1);
    expect(askedPromo()[0].auth).toBeNull();
  });

  it('a promo link without a plan chooses a paid one, with the period of the link', async () => {
    publicPromo = true;
    promo = halfYearly;
    plans.unshift(plan('da-free', 'shared', 0));
    try {
      open('/shared-hosting/?months=12&promo=HALF50');
      await shown('Pay $18.00 from balance');
      expect(input('hosting-order-plan').value).toBe('da-starter');
      expect(input('hosting-order-period').value).toBe('12');
    } finally {
      plans.shift();
    }
  });

  it('a promo link says when the code does not apply to the period, and never keeps an old discount', async () => {
    publicPromo = true;
    promo = halfYearly;
    open('/email-hosting/?months=12&promo=HALF50');
    await shown('Pay $10.80 from balance');
    const term = document.getElementById('email-order-term') as HTMLSelectElement;
    term.value = '1';
    term.dispatchEvent(new Event('change', { bubbles: true }));
    expect(text()).not.toContain('Discount (HALF50)');
    expect(before()).toBeUndefined();
    await shown('Code HALF50 does not apply to this period. Choose a longer one to get the discount.');
    await shown('Pay $2.00 from balance');
    term.value = '12';
    term.dispatchEvent(new Event('change', { bubbles: true }));
    await shown('Pay $10.80 from balance');
    // The answer for 12 months was known.
    expect(askedPromo()).toHaveLength(2);
  });

  it('an answer that comes after the period changed is not shown', async () => {
    publicPromo = true;
    let late: (() => void) | undefined;
    promo = (order) => (order.months === 12 ? new Promise((resolve) => { late = () => resolve(halfYearly(order) as Response); }) : halfYearly(order));
    open('/email-hosting/?months=12&promo=HALF50');
    await vi.waitFor(() => expect(late).toBeTruthy(), { timeout: 40_000 });
    expect(text()).toContain('Calculating…');
    const term = document.getElementById('email-order-term') as HTMLSelectElement;
    term.value = '1';
    term.dispatchEvent(new Event('change', { bubbles: true }));
    await shown('Pay $2.00 from balance');
    late!();
    await pause();
    expect(text()).not.toContain('Discount (HALF50)');
    expect(text()).toContain('Pay $2.00 from balance');
  });

  it('a promo link says that a code is over, in the language of the page', async () => {
    publicPromo = true;
    promo = () => reply({ error: { code: 'promo_code_expired', message: 'This promo code has expired.' } }, 409);
    const speak = (locale: string) => window.dispatchEvent(new CustomEvent('kmerhosting:language-change', { detail: locale }));
    speak('fr');
    try {
      open('/reseller-hosting/?months=3&promo=OLD');
      await shown('Le code OLD n’est pas valide ou a expiré.');
      expect(before()).toBeUndefined();
    } finally {
      speak('en');
    }
  });

  it('a promo link works with the older public function and survives the sign-in', async () => {
    promo = halfYearly;
    open('/email-hosting/?months=12&promo=HALF50');
    await shown('Your code is checked after you sign in.');
    expect(text()).not.toContain('Discount (HALF50)');
    await type('email-order-domain', 'shop.com');
    await tick('email-order-consent');
    await press('Pay $21.60 from balance');
    await popup('Sign in to pay');
    const [draft] = drafts();
    close();
    signIn();
    balance = 50_000_000;
    open(`/email-hosting/?order=1&draft=${draft.id}`);
    await shown('Discount (HALF50)');
    await press('Pay $10.80 from balance');
    await vi.waitFor(() => expect(calls.find((call) => call.body.payload?.action === 'purchase_service')?.body.payload).toMatchObject({ promoCode: 'HALF50' }), { timeout: 40_000 });
  });

  it('a discount shown before signing in that is gone afterwards is announced, never charged at the full price', async () => {
    publicPromo = true;
    promo = halfYearly;
    open('/shared-hosting/?months=12&promo=HALF50');
    await type('hosting-order-domain', 'shop.com');
    await tick('hosting-order-consent');
    await press('Pay $18.00 from balance');
    await popup('Sign in to pay');
    const [draft] = drafts();
    close();
    signIn();
    balance = 50_000_000;
    promo = () => reply({ error: { code: 'promo_code_already_used', message: 'Used.' } }, 409);
    open(`/shared-hosting/?order=1&draft=${draft.id}`);
    await shown('You have already used this promo code.');
    await pause();
    expect(sent('/purchase')).toHaveLength(0);
  });

  it('signed in: a hosting order sends the code of the link, and none when it does not apply', async () => {
    signIn();
    balance = 50_000_000;
    promo = halfYearly;
    open('/shared-hosting/?months=12&promo=HALF50');
    await shown('Discount (HALF50)');
    await type('hosting-order-domain', 'shop.com');
    await tick('hosting-order-consent');
    await press('Pay $18.00 from balance');
    await vi.waitFor(() => expect(sent('/purchase')[0]?.body.payload).toMatchObject({ promoCode: 'HALF50', billingMonths: 12 }), { timeout: 40_000 });
    close();
    calls = [];
    open('/shared-hosting/?months=3&promo=HALF50');
    await shown('Code HALF50 does not apply to this period.');
    await type('hosting-order-domain', 'shop.com');
    await tick('hosting-order-consent');
    await press('Pay $9.00 from balance');
    await vi.waitFor(() => expect(sent('/purchase')).toHaveLength(1), { timeout: 40_000 });
    expect(sent('/purchase')[0].body.payload.promoCode).toBeUndefined();
  });
});
