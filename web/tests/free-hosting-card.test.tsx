import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { App } from '@/app/app';
import { accountSummary } from './fixtures';

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const service = {
  id: 'svc-1', status: 'active', suspension_source: null, plan_name: 'Free Hosting DirectAdmin', billing_months: 1, renewal_price: 0, renews_at: null, current_plan_code: 'free-directadmin',
  support_level: 'unmanaged', control_panel: 'directadmin', primary_domain: 'site.example', storage_gb: null, storage_mb: 50, email_accounts: 2, databases: 1, dns: null,
};

describe('the claimed free hosting card', { timeout: 30_000 }, () => {
  let dispose: (() => void) | undefined;
  const logins: unknown[] = [];

  const open = async (over: Partial<Record<keyof typeof service, unknown>>) => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
      if (url.endsWith('?path=%2Faccount%2Fsummary')) return reply(accountSummary);
      if (body.product === 'hosting' && body.path === '/bootstrap') return reply({ plans: [], services: [{ ...service, ...over }], billingPeriods: [1, 12], freeGrants: [] });
      if (body.product === 'hosting' && body.path === '/service/login') { logins.push(body); return reply({ error: { message: 'offline' } }, 503); }
      return reply({ error: { message: 'offline' } }, 503);
    }));
    window.sessionStorage.setItem('kmerhosting_dash_impersonation', 'test-impersonation-token');
    window.history.replaceState(null, '', '/?view=free-hosting');
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
    await vi.waitFor(() => expect(document.querySelector('.fh-claimed')).not.toBeNull(), { timeout: 20_000 });
    return document.querySelector<HTMLElement>('.fh-claimed')!;
  };
  const address = () => window.location.pathname + window.location.search;

  afterEach(() => {
    dispose?.();
    dispose = undefined;
    logins.length = 0;
    document.body.innerHTML = '';
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([{ storage_mb: 1024, storage_gb: null }, { storage_mb: null, storage_gb: 1 }])('shows 1 GB of storage for %o', async (storage) => {
    const card = await open(storage);
    expect(card.textContent).toContain('1 GB storage');
  });

  it.each([
    [{ status: 'active' }, 'green', 'Active', 'at least once every 30 days', 'Manage hosting'],
    [{ status: 'terminated', suspension_source: 'inactivity' }, 'red', 'Terminated', "can't be restored", 'View hosting plans'],
    [{ status: 'suspended', suspension_source: 'inactivity' }, 'warm-gray', 'Inactive', 'Its data is kept', 'Reactivate'],
    [{ status: 'suspended', suspension_source: 'provider' }, 'red', 'Suspended', "can't be reactivated from here", 'Contact support'],
    [{ status: 'provisioning' }, 'purple', 'pending', 'being set up', 'Manage hosting'],
  ])('shows one state, one message and one button for %o', async (over, color, label, message, action) => {
    const card = await open(over);
    const states = card.querySelectorAll('.cds--tag');
    expect(states).toHaveLength(1);
    expect(states[0].className).toContain('kh-dot');
    expect(states[0].className).toContain(`cds--tag--${color}`);
    expect(states[0].textContent).toBe(label);
    expect(card.textContent).toContain(message);
    expect([...card.querySelectorAll('button')].map((button) => button.textContent)).toEqual([action]);
  });

  it('opens the service itself in Shared Hosting', async () => {
    const card = await open({});
    card.querySelector('button')!.click();
    await vi.waitFor(() => expect(address()).toBe('/?view=shared-hosting&service=svc-1'));
  });

  it('leads to the paid plans once the service is gone', async () => {
    const card = await open({ status: 'terminated' });
    card.querySelector('button')!.click();
    await vi.waitFor(() => expect(address()).toBe('/?view=pricing-shared'));
  });

  it('reactivates through a control panel session', async () => {
    const card = await open({ status: 'suspended', suspension_source: 'inactivity' });
    card.querySelector('button')!.click();
    await vi.waitFor(() => expect(logins).toMatchObject([{ path: '/service/login', payload: { serviceId: 'svc-1', target: 'panel' } }]));
    await vi.waitFor(() => expect(card.querySelector('button')!.disabled).toBe(false));
  });
});
