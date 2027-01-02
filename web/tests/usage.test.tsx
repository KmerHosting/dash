import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The whole path, from the choice on kmerhosting.com to what leaves the browser.
type Sent = { url: string; body: any };
let sent: Sent[] = [];
let server: { decided: boolean; categories: string[] } | 'down';
let dispose: (() => void) | undefined;

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const answer = () => reply({ ...(server as object), expires: server !== 'down' && server.decided ? new Date(Date.now() + 86_400_000).toISOString() : null, purposes_version: 1, notice_version: 1 });

async function start(path = '/login/') {
  vi.resetModules();
  window.history.replaceState(null, '', path);
  const usage = await import('@/lib/usage');
  usage.installUsageStatistics();
  const consent = await import('@/lib/consent');
  await new Promise((resolve) => setTimeout(resolve, 20));
  return { usage, consent, events: () => { window.dispatchEvent(new Event('pagehide')); return sent.filter((item) => item.url.endsWith('/api/events')).flatMap((item) => item.body.events as any[]); } };
}

beforeEach(() => {
  sent = [];
  server = { decided: false, categories: [] };
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (body) sent.push({ url, body });
    if (server === 'down') throw new TypeError('offline');
    if (url.endsWith('/api/consent') && body) server = { decided: true, categories: body.categories };
    return answer();
  }));
});
afterEach(() => { dispose?.(); dispose = undefined; document.body.innerHTML = ''; vi.unstubAllGlobals(); });

const click = (html: string) => {
  const box = document.body.appendChild(document.createElement('div'));
  box.innerHTML = html;
  (box.querySelector('button') as HTMLButtonElement).click();
};

describe('usage statistics of the dashboard', () => {
  it.each([['no choice', { decided: false, categories: [] }], ['a refusal', { decided: true, categories: [] }], ['no answer', 'down' as const]])('sends and keeps nothing after %s', async (_name, state) => {
    server = state;
    const { usage, events } = await start();
    usage.checkoutStep('open', 'started', 'da-starter');
    click('<button data-kh-track="auth.support">Support</button>');
    expect(events()).toEqual([]);
    expect(Object.keys(window.sessionStorage).filter((name) => name.startsWith('kh_'))).toEqual([]);
  });
  it('counts the screen and each click once, without anything personal', async () => {
    server = { decided: true, categories: ['a'] };
    const { usage, events } = await start('/login/?email=someone%40example.com&return_to=%2Forder%2Fpay%3Ft%3Dsecret');
    click('<button data-kh-track="auth.support">someone@example.com</button>');
    click('<button data-kh-track="auth.password" data-kh-notrack>secret</button>');
    click('<button>Not listed</button>');
    usage.checkoutError('confirm', { code: 'insufficient_credit', message: 'someone@example.com' }, 'da-starter');
    const all = events();
    expect(all.map((event) => [event.event, event.route_key, event.control_key ?? event.code ?? ''])).toEqual([
      ['page_view', 'account.sign_in', ''], ['control_activate', 'account.sign_in', 'auth.support'], ['checkout_error', 'account.sign_in', 'balance_short'],
    ]);
    expect(JSON.stringify(all)).not.toMatch(/someone|secret|example\.com|return_to/);
  });
  it('leaves out addresses that carry a secret, and the views about access', async () => {
    server = { decided: true, categories: ['a'] };
    const { usage } = await start('/order/pay/?t=secret');
    expect(usage.currentRoute()).toBeNull();
    for (const path of ['/reset-password/', '/team-invitation/', '/oauth/authorize/', '/auth/callback/', '/impersonate/']) {
      window.history.replaceState(null, '', path);
      expect(usage.currentRoute()).toBeNull();
    }
    expect(usage.routeOfView('keys')).toBeNull();
    expect(usage.routeOfView('account-service:3f2a')).toBe('service.detail');
    expect(usage.routeOfView('shared-hosting')).toBe('services.hosting');
  });
  it('never counts a team member who opened the account of a customer', async () => {
    server = { decided: true, categories: ['a'] };
    const { usage } = await start();
    expect(usage.currentRoute()).toBe('account.sign_in');
    const api = await import('@/lib/dash-auth-api');
    vi.spyOn(api, 'hasDashImpersonationSession').mockReturnValue(true);
    expect(usage.currentRoute()).toBeNull();
  });
  const order = '/?view=shared-hosting&plan=php-starter&months=12&support=unmanaged&order=1&promo=A%20B';
  it('keeps the source and the guide of a visit that comes from the website, and the order untouched', async () => {
    server = { decided: true, categories: ['a'] };
    const { usage, events } = await start(`${order}&kh_from=chatgpt.da-b01#top`);
    expect(window.location.pathname + window.location.search + window.location.hash).toBe(`${order}#top`);
    usage.showView('shared-hosting');
    usage.checkoutStep('open', 'started', 'php-starter');
    // The pages opened by the tests before this one are still listening.
    const all = events().filter((event) => event.route_key === 'services.hosting');
    expect(all.map((event) => [event.event, event.referrer, event.article_key ?? ''])).toEqual([['page_view', 'chatgpt.com', ''], ['checkout_step', 'chatgpt.com', 'da-b01']]);
    expect(JSON.stringify(all)).not.toContain('kh_from');
  });
  it.each(['someone%40example.com', 'chatgpt.someone', '', '0123456789abcdef', 'google.da-z99'])('believes only the words of its table (%s)', async (word) => {
    server = { decided: true, categories: ['a'] };
    const { usage, events } = await start(`${order}&kh_from=${word}`);
    expect(window.location.search).toBe(order.slice(1));
    usage.showView('shared-hosting');
    usage.checkoutStep('open', 'started', 'php-starter');
    const all = events().filter((event) => event.route_key === 'services.hosting');
    expect(all).toHaveLength(2);
    expect(all.every((event) => !event.article_key && [undefined, 'chatgpt.com', 'google.com'].includes(event.referrer))).toBe(true);
    expect(JSON.stringify(all)).not.toMatch(/someone|0123456789/);
  });
  it('forgets the source without the choice, also when the choice comes later', async () => {
    const { usage, consent, events } = await start(`${order}&kh_from=google`);
    expect(window.location.search).toBe(order.slice(1));
    expect(window.sessionStorage.getItem('kh_origin')).toBeNull();
    await consent.saveConsent(['a']);
    usage.showView('shared-hosting');
    expect(events().every((event) => !event.referrer)).toBe(true);
  });
  it('stops when the choice was withdrawn on another site, and does not count twice', async () => {
    server = { decided: true, categories: ['a'] };
    const { usage, consent, events } = await start();
    usage.showView('shared-hosting');
    usage.showView('shared-hosting');
    expect(events().filter((event) => event.route_key === 'services.hosting')).toHaveLength(1);
    sent = [];
    server = { decided: true, categories: [] };
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(consent.allowed('a')).toBe(false));
    usage.checkoutStep('done', 'ok', 'php-starter');
    click('<button data-kh-track="auth.support">Support</button>');
    expect(events()).toEqual([]);
    expect(Object.keys(window.sessionStorage).filter((name) => name.startsWith('kh_'))).toEqual([]);
  });
  it('turns every refusal into one of the fixed words', async () => {
    const { checkoutCode, menuKey } = await import('@/lib/usage');
    const cases: Record<string, string> = {
      insufficient_balance: 'balance_short', plan_unavailable: 'plan_unavailable', included_domain_unavailable: 'domain_unavailable', domain_already_exists: 'duplicate_domain',
      dns_warning_required: 'dns_unverified', promo_code_expired: 'promo_invalid', out_of_stock: 'out_of_stock', strange: 'other',
    };
    for (const [code, word] of Object.entries(cases)) expect(checkoutCode({ code }), code).toBe(word);
    expect(checkoutCode(new TypeError('Failed to fetch'))).toBe('network');
    expect(menuKey('/dashboard/free-vps', 'create_panel')).toBe('create_panel.dashboard_free_vps');
  });
});

describe('privacy card and chat question', () => {
  const show = async (ui: () => any) => { const { render } = await import('solid-js/web'); dispose = render(ui, document.body.appendChild(document.createElement('div'))); await new Promise((resolve) => setTimeout(resolve, 20)); };
  const button = (label: string, inside: ParentNode = document) => [...inside.querySelectorAll('button')].find((item) => item.textContent?.trim() === label || item.getAttribute('aria-label') === label);

  it('asks while nothing is decided, and closing it accepts nothing', async () => {
    const { consent } = await start();
    const { PrivacyCard } = await import('@/components/privacy-choices');
    await show(() => <PrivacyCard />);
    expect(document.querySelector('.privacy-card')).not.toBeNull();
    (document.querySelector('.privacy-card__head button') as HTMLButtonElement).click();
    expect(document.querySelector('.privacy-card')).toBeNull();
    expect(sent).toEqual([]);
    expect(consent.allowed('a')).toBe(false);
  });
  it('does not ask when the choice cannot be read', async () => {
    server = 'down';
    await start();
    const { PrivacyCard } = await import('@/components/privacy-choices');
    await show(() => <PrivacyCard />);
    expect(document.querySelector('.privacy-card')).toBeNull();
  });
  it('saves a refusal as an empty choice and goes away', async () => {
    await start();
    const { PrivacyCard } = await import('@/components/privacy-choices');
    await show(() => <PrivacyCard />);
    button('Reject all')!.click();
    await vi.waitFor(() => expect(document.querySelector('.privacy-card')).toBeNull());
    expect(sent.filter((item) => item.url.endsWith('/api/consent')).map((item) => item.body)).toEqual([{ categories: [] }]);
  });
  it('loads the chat only after "Start the chat", which allows nothing else, and removes it on withdrawal', async () => {
    const { consent } = await start();
    const { PrivacyCenter } = await import('@/components/privacy-choices');
    const { openLiveChat } = await import('@/lib/live-chat');
    await show(() => <PrivacyCenter />);
    openLiveChat({ onError: () => undefined });
    expect(document.getElementById('brevo-conversations-loader')).toBeNull();
    button('Start the chat')!.click();
    await vi.waitFor(() => expect(document.getElementById('brevo-conversations-loader')).not.toBeNull());
    expect(sent.filter((item) => item.url.endsWith('/api/consent')).map((item) => item.body)).toEqual([{ categories: ['c'] }]);
    window.localStorage.setItem('BrevoConversations.x', '1');
    await consent.saveConsent([]);
    expect(document.getElementById('brevo-conversations-loader')).toBeNull();
    expect(window.localStorage.getItem('BrevoConversations.x')).toBeNull();
  });
});

describe('partner code', () => {
  const load = async (path: string, categories: string[], decided = true) => {
    server = { decided, categories };
    vi.resetModules();
    window.history.replaceState(null, '', path);
    const consent = await import('@/lib/consent');
    const referral = await import('@/lib/referral');
    referral.installReferral();
    await consent.installConsent('https://kmerhosting.com');
    return { referral, consent };
  };
  const kept = () => window.sessionStorage.getItem('kmerhosting_dash_referral_code');

  it('serves the sign-up opened with it, without being written', async () => {
    const { referral } = await load('/register/?ref=abcd1234&sub=news', [], false);
    expect(kept()).toBeNull();
    expect(referral.pendingReferral()).toEqual({ code: 'ABCD1234', sub: 'news' });
    const nested = await load('/register/?return_to=%2F%3Fview%3Dshared-hosting%26ref%3Dabcd1234', [], false);
    expect(nested.referral.pendingReferral()?.code).toBe('ABCD1234');
  });
  it('is kept with the affiliation choice and erased when it is withdrawn', async () => {
    const { consent } = await load('/?ref=abcd1234', ['m']);
    expect(kept()).toBe('ABCD1234');
    await consent.saveConsent(['a']);
    expect(kept()).toBeNull();
  });
  it('comes back from the sign-up with Google once', async () => {
    const { referral } = await load('/register/?ref=abcd1234', []);
    referral.carryReferralToSignUp();
    const back = await load('/auth/callback/?code=x', []);
    expect(back.referral.returnedReferral()?.code).toBe('ABCD1234');
    expect(back.referral.returnedReferral()).toBeNull();
  });
  it('is removed from an address that is kept', async () => {
    const { referral } = await load('/', []);
    expect(referral.withoutReferral('/?view=shared-hosting&ref=ABCD1234&sub=x&plan=da-starter#a')).toBe('/?view=shared-hosting&plan=da-starter#a');
    expect(referral.withoutReferral('/?ref=ABCD1234')).toBe('/');
  });
});
