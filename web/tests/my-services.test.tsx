import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { App } from '@/app/app';
import { accountSummary } from './fixtures';

const service = (id: string, extra: object) => ({ id: `service:${id}`, name: id, plan: null, status: 'active', category: 'Service', features: [], renewsAt: null, detailView: 'services', ...extra });
const hosting = service('h1', { name: 'Launch · shop.example', plan: 'Launch', category: 'DirectAdmin Shared Hosting', features: ['Launch', 'shop.example', '15 GB storage', '5 email accounts'], renewsAt: '2027-12-26T08:00:00Z', detailView: 'service:shared-directadmin' });
const domain = service('d1', { name: 'shop.example', plan: 'Domain registration', category: 'Domain', renewsAt: '2027-08-28T08:00:00Z', autoRenew: false, sourceSystem: 'domain-store', detailView: 'custom-services' });
const server = service('s1', { name: 'LXC VPS · web-1', plan: 'Free VPS', category: 'LXC VPS', renewsAt: '2027-01-28T08:00:00Z', instanceId: 'i1', detailView: 'service:lxc' });
const gone = service('h2', { name: 'Free Hosting · DirectAdmin · old.example', plan: 'Free Hosting DirectAdmin', status: 'terminated', category: 'DirectAdmin Shared Hosting', features: ['50 MB storage'], detailView: 'service:shared-directadmin' });
const rows = [
  { id: 'h1', source_system: 'shared-hosting', renewal_price: 14.22, renewal_currency: 'USD', billing_months: 3, activated_at: '2026-09-26T08:00:00Z', auto_renew: true, details: { storage_gb: 15, email_accounts: 5, databases: 5, control_panel: 'directadmin', bandwidth_gb: null } },
  { id: 'd1', source_system: 'domain-store', renewal_price: null, billing_months: 12, activated_at: '2026-08-28T08:00:00Z', auto_renew: false, details: null },
];
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('My services', { timeout: 30_000 }, () => {
  let dispose: (() => void) | undefined;
  let calls: string[] = [];
  let details: () => Response | Promise<Response>;

  const open = async (services: object[]) => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
      if (url.endsWith('?path=%2Faccount%2Fsummary')) return reply({ ...accountSummary, services });
      if (url.endsWith('?path=%2Fhosting%2Fsummary')) { calls.push('details'); return details(); }
      if (url.endsWith('?path=%2Faccount%2Flxc-usage')) { calls.push('vps'); return reply({ servers: [] }); }
      if (body.path === '/service/stats') { calls.push('stats'); return reply({ account: { diskUsedMb: 512, diskLimitMb: 15360, emailsUsed: 0, emailsLimit: 5, databasesUsed: 1, databasesLimit: 'unlimited' } }); }
      return reply({ error: { message: 'offline' } }, 503);
    }));
    window.history.replaceState(null, '', '/?view=services');
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
    await vi.waitFor(() => expect(document.querySelector('.vps-page, .vps-empty')).not.toBeNull(), { timeout: 20_000 });
    await vi.waitFor(() => expect(document.querySelector('.svc-facts__wait')).toBeNull(), { timeout: 20_000 });
  };
  const facts = (root: Element) => Object.fromEntries([...root.querySelectorAll('.svc-facts > *')].map((fact) => [fact.querySelector('.vps-meter__label')!.textContent, fact.querySelector('.vps-meter__value')!.textContent]));
  const box = (name: string) => [...document.querySelectorAll('.vps-box')].find((item) => item.querySelector('h3')!.textContent === name)!;
  const manage = async (name: string) => {
    ([...document.querySelectorAll<HTMLButtonElement>('.vps-box__foot button, .svc-ended button')].find((button) => button.getAttribute('aria-label')!.endsWith(name)))!.click();
    await vi.waitFor(() => expect(document.querySelector('.svc-page')).not.toBeNull());
  };

  beforeEach(() => {
    calls = [];
    details = () => reply({ services: rows });
    window.sessionStorage.setItem('kmerhosting_dash_impersonation', 'test-impersonation-token');
  });
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows the specs that suit each service, with one request for all of them', async () => {
    await open([hosting, service('h3', { ...hosting, id: 'service:h3', name: 'Launch · blog.example' }), domain, server, gone]);
    expect(document.querySelectorAll('.vps-box').length).toBe(4);
    expect(facts(box('shop.example'))).toEqual({ Storage: '15 GB', 'Email accounts': '5', Databases: '5', Panel: 'DirectAdmin' });
    const names = [...document.querySelectorAll('.vps-box')];
    expect(facts(names[2])).toEqual({ 'Expiration date': 'Aug 28, 2027', 'Auto-renew': 'Off', 'Registration date': 'Aug 28, 2026' });
    expect(names[3].querySelectorAll('.vps-meter').length).toBe(4);
    expect(calls.sort()).toEqual(['details', 'vps']);
  });

  it('keeps ended services apart, without specs', async () => {
    await open([hosting, gone]);
    const ended = document.querySelector('.svc-ended')!;
    expect(ended.textContent).toContain('old.example');
    expect(ended.textContent).toContain('Terminated');
    expect(ended.textContent).not.toContain('50 MB');
    expect(document.querySelectorAll('.vps-box').length).toBe(1);
  });

  it('keeps what the account summary says when the details fail, and never shows a zero', async () => {
    details = () => reply({ error: { message: 'offline' } }, 500);
    await open([hosting, domain]);
    expect(facts(document.querySelectorAll('.vps-box')[0])).toEqual({ Storage: '15 GB', 'Email accounts': '5', Panel: 'DirectAdmin' });
    expect(facts(document.querySelectorAll('.vps-box')[1])).toEqual({ 'Expiration date': 'Aug 28, 2027', 'Auto-renew': 'Off' });
  });

  it('says each fact once on the page of a service', async () => {
    await open([hosting]);
    await manage('shop.example');
    await vi.waitFor(() => expect(document.querySelector('.svc-page [role="meter"]')).not.toBeNull());
    const page = document.querySelector('.svc-page')!;
    expect(page.querySelectorAll('.kh-dot').length).toBe(1);
    expect(page.textContent!.match(/Active/g)?.length).toBe(1);
    expect(page.textContent!.match(/shop\.example/g)?.length).toBe(1);
    expect(facts(page)).toEqual({ Storage: '512 MB of 15 GB', 'Email accounts': '0 of 5', Databases: '1', 'Renews on': 'Dec 26, 2027', 'Auto-renew': 'On', 'Renewal price': '$14.22 / 3 months', Created: 'Sep 26, 2026', Panel: 'DirectAdmin' });
  });

  it('offers nothing to open on an ended service', async () => {
    await open([gone]);
    await manage('old.example');
    const page = document.querySelector('.svc-page')!;
    expect(page.querySelectorAll('button, a').length).toBe(0);
    expect(page.textContent).not.toContain('50 MB');
    expect(calls).not.toContain('stats');
  });

  it('opens the workspace on the chosen service', async () => {
    await open([domain]);
    await manage('shop.example');
    document.querySelector<HTMLButtonElement>('.svc-head button')!.click();
    await vi.waitFor(() => expect(window.location.search).toBe('?view=domains&service=shop.example'));
  });

  it('invites to choose a service when there is none', async () => {
    await open([]);
    expect(document.querySelector('.vps-empty')).not.toBeNull();
    expect(calls).toEqual([]);
  });
});
