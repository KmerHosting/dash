import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { App } from '@/app/app';
import { vpsPortalPath } from '@/components/lxc-services';
import { accountSummary } from './fixtures';

const GB = 1024 ** 3;
const server = (n: number, extra: object = {}) => ({
  id: `service:s${n}`, name: `LXC VPS · web-${n}`, plan: 'VPS 2', status: 'active', category: 'LXC VPS', features: [],
  renewsAt: '2027-01-10T08:00:00Z', detailView: 'service:lxc', instanceId: `instance-${n}`, ...extra,
});
const usage = (n: number, extra: object = {}) => ({
  serviceId: `service:s${n}`, sampledAt: new Date(Date.now() - 5 * 60_000).toISOString(), status: 'running', cpuPercent: 3, vcpu: 2,
  memoryUsedBytes: 1.6 * GB, memoryLimitBytes: 2 * GB, diskUsedBytes: 38 * GB, diskLimitBytes: 40 * GB,
  trafficUsedBytes: 1.2e9, trafficLimitBytes: 3e9, periodEnd: null, ...extra,
});
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

// The first test also loads the page code, which is slow on a busy machine.
describe('VPS list', { timeout: 30_000 }, () => {
  let dispose: (() => void) | undefined;
  let calls: Array<{ serviceId?: string }> = [];
  let opened: string[] = [];
  let answer: (body: { serviceId?: string }) => Response;

  const open = async (services: object[]) => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
      if (url.endsWith('?path=%2Faccount%2Fsummary')) return reply({ ...accountSummary, services });
      if (url.endsWith('?path=%2Faccount%2Flxc-usage')) { calls.push(body); return answer(body); }
      if (url.endsWith('/sso/launch')) { opened.push(body.returnPath); return reply({ error: { message: 'offline' } }, 409); }
      return reply({ error: { message: 'offline' } }, 503);
    }));
    window.history.replaceState(null, '', '/?view=lxc-services');
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <App />, root);
    await vi.waitFor(() => expect(document.querySelector('.vps-box, .vps-empty')).not.toBeNull(), { timeout: 20_000 });
    await vi.waitFor(() => expect(document.querySelector('.vps-box[aria-busy="true"]')).toBeNull(), { timeout: 20_000 });
  };
  const boxes = () => [...document.querySelectorAll('.vps-box')];
  const refreshButton = (box: Element) => box.querySelector<HTMLButtonElement>('.vps-box__refresh')!;
  const wait = (ms = 50) => new Promise((resolve) => setTimeout(resolve, ms));

  beforeEach(() => {
    calls = [];
    opened = [];
    answer = () => reply({ servers: [usage(1)] });
    window.sessionStorage.setItem('kmerhosting_dash_impersonation', 'test-impersonation-token');
  });
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows four bars per server, and "Not available" without a measure', async () => {
    await open([server(1), server(2)]);
    const [first, second] = boxes();
    expect(first.querySelector('h3')!.textContent).toBe('web-1');
    const values = [...first.querySelectorAll('[role="meter"]')].map((bar) => [bar.getAttribute('aria-label'), bar.getAttribute('aria-valuetext')]);
    expect(values).toEqual([['CPU', '3% of 2 vCPU'], ['RAM', '1.6 GB of 2 GB'], ['Storage', '38 GB of 40 GB'], ['Monthly traffic', '1.2 GB of 3 GB']]);
    expect([...first.querySelectorAll('.vps-meter__fill')].map((bar) => bar.className.split('--')[1])).toEqual(['ok', 'warn', 'high', 'ok']);
    expect(first.querySelector('.kh-dot')!.textContent).toBe('Running');
    expect(first.textContent).toContain('Updated 5 min. ago');
    expect(second.querySelectorAll('[role="meter"]').length).toBe(0);
    expect(second.textContent!.match(/Not available/g)?.length).toBe(4);
    expect(second.textContent).toContain('VPS 2');
    expect(second.querySelector('.kh-dot')!.textContent).toBe('Active');
  });

  it('sends one request when the page opens and none without a click', async () => {
    await open([server(1), server(2)]);
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
    await wait(200);
    expect(calls).toEqual([{}]);
  });

  it('refreshes one server per click, then pauses its button for 30 seconds', async () => {
    await open([server(1), server(2)]);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    answer = () => reply({ servers: [usage(1, { cpuPercent: 41 })] });
    refreshButton(boxes()[0]).click();
    refreshButton(boxes()[0]).click();
    await vi.advanceTimersByTimeAsync(1000);
    expect(calls).toEqual([{}, { serviceId: 'service:s1' }]);
    expect(boxes()[0].textContent).toContain('41% of 2 vCPU');
    expect(refreshButton(boxes()[0]).disabled).toBe(true);
    expect(refreshButton(boxes()[1]).disabled).toBe(false);
    await vi.advanceTimersByTimeAsync(28_000);
    expect(refreshButton(boxes()[0]).disabled).toBe(true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(refreshButton(boxes()[0]).disabled).toBe(false);
    refreshButton(boxes()[0]).click();
    await vi.advanceTimersByTimeAsync(100);
    expect(calls.length).toBe(3);
  });

  it('keeps the old values when a refresh fails, and the plan when nothing loads', async () => {
    await open([server(1)]);
    answer = () => reply({ error: { message: 'offline' } }, 500);
    refreshButton(boxes()[0]).click();
    await wait(200);
    expect(boxes()[0].textContent).toContain('3% of 2 vCPU');
    expect(document.body.textContent).toContain('Unable to refresh this server');
  });

  it('opens the chosen server', async () => {
    await open([server(1), server(2)]);
    boxes()[1].querySelector<HTMLButtonElement>('.vps-box__foot button')!.click();
    await wait();
    expect(opened).toEqual(['/dashboard/instances/instance-2']);
    expect(vpsPortalPath({ id: 'lxc:abc' })).toBe('/dashboard/instances/abc');
    // The function that sends the id is not deployed yet: the list, as before.
    expect(vpsPortalPath({ id: 'service:s1' })).toBe('/dashboard/instances');
  });

  it('shows suspended servers with their state and ended ones without bars', async () => {
    await open([server(1, { status: 'suspended' }), server(2, { status: 'cancelled' })]);
    expect(boxes().map((box) => box.querySelector('.kh-dot')!.textContent)).toEqual(['Suspended', 'Cancelled']);
    expect(boxes().map((box) => box.querySelectorAll('.vps-meter').length)).toEqual([4, 0]);
  });

  it('asks nothing when there is no server', async () => {
    await open([]);
    await wait(200);
    expect(calls).toEqual([]);
    expect(document.querySelector('.vps-empty .server-drawing')).toBeNull();
  });
});
