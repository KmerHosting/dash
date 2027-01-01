import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { App } from '@/app/app';
import { accountSummary } from './fixtures';

const domain = (id: string, name: string) => ({
  id, domain_name: name, tld: '.example', status: 'active', contact_id: null, registered_at: '2026-01-10T00:00:00Z', expires_at: '2028-01-10T00:00:00Z',
  auto_renew: true, privacy_enabled: true, locked: true, nameservers: ['ns1.host.example', 'ns2.host.example'], registrar_environment: 'production', last_synced_at: null,
});
const spaceship = (id: string, name: string) => ({
  id, name, registrar: 'spaceship', status: 'active', lifecycleStatus: 'registered', registeredAt: '2025-03-10T00:00:00Z', expiresAt: '2027-03-10T00:00:00Z', autoRenew: false,
  locked: true, privacyLevel: 'high', nameserverProvider: 'basic', nameservers: [], billingHold: false, cancellationScheduled: false, lastSyncedAt: null,
});
const first = domain('d1', 'first.example');
const second = domain('d2', 'second.example');
const shipOne = spaceship('s1', 'ship-one.example');
const shipTwo = spaceship('s2', 'ship-two.example');
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

// "My domains" lists the domains of two registrars, and "Manage" opens either kind in the same place.
describe('switching between managed domains', { timeout: 30_000 }, () => {
  let dispose: (() => void) | undefined;
  let domains: object[] = [];

  const button = (track: string, root: ParentNode = document) => root.querySelector<HTMLButtonElement>(`button[data-kh-track^="${track}"]`);
  const opened = () => [...document.querySelectorAll('.domain-detail__identity h3')].map((title) => title.textContent);
  const showsOnly = async (name: string) => {
    await vi.waitFor(() => {
      expect(document.body.textContent).not.toContain('Internal Server Error');
      expect(opened()).toEqual([name]);
      // Every part of the page has loaded, hidden tabs included: the next switch has to remove them all.
      const page = document.querySelector('.domain-detail')!.textContent!;
      for (const part of name.startsWith('ship') ? ['Registrar: Spaceship', 'Mar 10, 2027', 'Automatic renewal', '198.51.100.20'] : ['Jan 10, 2028', 'Automatic renewal', '192.0.2.10']) expect(page).toContain(part);
    }, { timeout: 5_000 });
  };
  const manage = async (name: string) => {
    const row = [...document.querySelectorAll('tr')].find((item) => item.querySelector('td')?.textContent?.startsWith(name))!;
    button('domains.manage', row)!.click();
    await showsOnly(name);
  };
  const open = async (name: string) => {
    window.history.replaceState(null, '', '/?view=domains');
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
    await vi.waitFor(() => expect(opened()).toEqual([name]), { timeout: 20_000 });
    await showsOnly(name);
  };

  beforeEach(() => {
    domains = [first, second];
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
      if (url.endsWith('?path=%2Faccount%2Fsummary')) return reply(accountSummary);
      // Spaceship domains (dashboard-spaceship-provider).
      if (url.endsWith('?path=%2Flist')) return reply({ domains: [shipOne, shipTwo] });
      if (url.endsWith('?path=%2Fdetails')) return reply({ domain: { autoRenew: false, renewsAt: null, expiresAt: null, registeredAt: null, billingHold: false, cancellationScheduled: false }, registration: null });
      if (url.endsWith('?path=%2Fdns%2Flist')) return reply({ records: [{ type: 'A', name: '@', address: '198.51.100.20', ttl: 3600 }] });
      // Domains of the current registrar (product gateway).
      if (body.product === 'domain') {
        if (body.path === '/dash') return reply({ domains, orders: [], balanceUsd: 12.5, balanceSource: 'dash', registrarEnvironment: 'production', testMode: false });
        if (body.path === '/contacts') return reply({ contacts: [] });
        if (body.path === '/prices') return reply({ prices: [] });
        if (body.path === '/included-domains') return reply({ entitlements: [] });
        if (body.path.endsWith('/forwarding')) return reply({ forwarding: null });
        if (body.path.endsWith('/glue-hosts')) return reply({ glueHosts: [] });
        if (body.path.endsWith('/dns')) {
          const current = body.path.includes('/d2/') ? second : first;
          return reply({ domain: current, records: [{ id: `${current.id}-a`, type: 'A', name: '@', contents: ['192.0.2.10'], ttl: 3600, status: 'active' }], dns: { currentNameservers: current.nameservers }, synced: true, syncError: null });
        }
      }
      return reply({ error: { message: 'offline' } }, 503);
    }));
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

  it('opens a Spaceship domain while another domain is open', async () => {
    await open('first.example');
    await manage('ship-one.example');
  });

  it('opens another domain while a Spaceship domain is open', async () => {
    // Only Spaceship domains at first, so that one of them opens by itself.
    domains = [];
    await open('ship-one.example');
    domains = [first, second];
    button('domains.refresh')!.click();
    await vi.waitFor(() => expect(document.querySelector('.product-workspace')!.textContent).toContain('first.example'), { timeout: 5_000 });
    await showsOnly('ship-one.example');
    await manage('first.example');
    expect(document.querySelector('.domain-detail')!.textContent).not.toContain('Registrar: Spaceship');
  });

  it('goes from one Spaceship domain to another', async () => {
    domains = [];
    await open('ship-one.example');
    await manage('ship-two.example');
    await manage('ship-one.example');
  });

  it('goes back and forth, with the data of the chosen domain each time', async () => {
    await open('first.example');
    for (const name of ['second.example', 'ship-one.example', 'first.example', 'ship-two.example', 'ship-one.example', 'second.example', 'first.example']) {
      await manage(name);
    }
  });
});
