import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetReports, retryOnce, retryPending, type Failure, type Repeat } from '@/lib/retry-once';
import { actionName, repeatOf } from '@/lib/request-safety';
import { retryCopy } from '@/lib/retry-copy';

const KEY = '123e4567-e89b-12d3-a456-426614174000';
const down = () => Promise.reject(new TypeError('Failed to fetch'));
const answer = (status: number, body: unknown = {}) => () => Promise.resolve(new Response(JSON.stringify(body), { status }));
const proxy = (status: number) => () => Promise.resolve(new Response('<html></html>', { status }));

async function run(repeat: Repeat, answers: Array<() => Promise<Response>>, reachable: boolean[] = [true], action = 'a') {
  let sent = 0;
  let probes = 0;
  const reports: Failure[] = [];
  const pending: boolean[] = [];
  const response = await retryOnce(() => { sent += 1; return (answers[sent - 1] ?? down)(); }, {
    action, repeat,
    wait: () => { pending.push(retryPending()); return Promise.resolve(); },
    reachable: () => Promise.resolve(reachable[Math.min(probes++, reachable.length - 1)]),
    report: (failure) => { reports.push(failure); return Promise.resolve(); },
  });
  await vi.waitFor(() => undefined);
  await new Promise((resolve) => setTimeout(resolve, 5));
  return { sent, status: response?.status ?? null, reports, pending };
}

describe('one automatic retry', () => {
  beforeEach(() => forgetReports());

  it('sends once when the server answers, even to refuse', async () => {
    expect(await run('write', [answer(200)])).toMatchObject({ sent: 1, status: 200, reports: [] });
    expect(await run('write', [answer(409, { error: { code: 'insufficient_credit' } })])).toMatchObject({ sent: 1, status: 409, reports: [] });
    expect(await run('write', [answer(502, { error: { code: 'provider_failed' } })])).toMatchObject({ sent: 1, status: 502, reports: [] });
  });

  it('reads again after a short pause, without the message', async () => {
    const result = await run('read', [down, answer(200)]);
    expect(result).toMatchObject({ sent: 2, status: 200, reports: [], pending: [false] });
  });

  it('waits for the server before repeating an action, and says so', async () => {
    const result = await run('write', [proxy(502), answer(200)], [false, false, true]);
    expect(result).toMatchObject({ sent: 2, status: 200, reports: [], pending: [true, true, true] });
    expect(retryPending()).toBe(false);
  });

  it('repeats one time only, then reports once', async () => {
    expect(await run('write', [down, down, answer(200)])).toMatchObject({ sent: 2, status: null, reports: [{ action: 'a', code: 'network_error', attempts: 2 }] });
    expect((await run('write', [down, down])).reports).toEqual([]);
  });

  it('never repeats the rest, but reports it', async () => {
    expect(await run('never', [proxy(503), answer(200)])).toMatchObject({ sent: 1, status: 503, reports: [{ action: 'a', code: 'http_503', attempts: 1 }] });
  });

  it('gives up when the server stays down', async () => {
    expect(await run('write', [down, answer(200)], [false])).toMatchObject({ sent: 1, status: null, reports: [] });
  });

  it('leaves a cancelled request alone', async () => {
    await expect(run('read', [() => Promise.reject(new DOMException('left', 'AbortError'))])).rejects.toThrow('left');
  });
});

describe('what the Dashboard may send twice', () => {
  const gateway = (service: string, path: string, payload: object = {}, product = 'hosting') => repeatOf('dashboard-product-gateway', '', { product, service, path, payload, method: 'POST' });

  it('names calls without their content', () => {
    expect(actionName('dashboard-kvm-provider', '?path=%2Frenew', { idempotencyKey: KEY })).toBe('dashboard-kvm-provider/renew');
    expect(actionName('dashboard-product-gateway', '', { product: 'emails', service: 'api', path: '/', payload: { action: 'dashboard', password: 'x' } })).toBe('emails/api:dashboard');
  });
  it('repeats a payment only with its key', () => {
    expect(gateway('management', '/purchase', { idempotencyKey: KEY })).toBe('write');
    expect(gateway('management', '/purchase')).toBe('never');
    expect(repeatOf('dashboard-stripe', '/topup', { requestKey: `1-${KEY}` })).toBe('write');
    expect(repeatOf('dashboard-kvm-provider', '?path=%2Frenew', { idempotencyKey: KEY })).toBe('write');
  });
  it('never repeats what the server would do again', () => {
    for (const path of ['/storage', '/upgrade', '/downgrade']) expect(gateway('management', path, { idempotencyKey: KEY })).toBe('never');
    expect(gateway('storage', '/add', { idempotencyKey: KEY }, 'emails')).toBe('never');
    expect(gateway('api', '/', { action: 'create_mailbox' }, 'emails')).toBe('never');
    expect(repeatOf('dashboard-kvm-provider', '?path=%2Faction', { action: 'restart' })).toBe('never');
    expect(repeatOf('dashboard-auth-v2', '/account/delete', {})).toBe('never');
    expect(repeatOf('dashboard-auth-v2', '/account/support/reply', {})).toBe('never');
  });
  it('knows reads', () => {
    expect(repeatOf('dashboard-service-inventory-v2', '?path=%2Faccount%2Fsummary', {})).toBe('read');
    expect(repeatOf('dashboard-product-gateway', '', { product: 'domain', service: 'api', path: '/orders', method: 'GET', payload: {} })).toBe('read');
  });
  it('has the message in every language', () => {
    expect(new Set(['en', 'fr', 'es', 'pt', 'de', 'zh-Hans', 'ar', 'hi', 'bn', 'id', 'ja', 'ru', 'it', 'ko', 'tr', 'vi', 'ur', 'nl', 'pl', 'fa'].map(retryCopy)).size).toBe(20);
  });
});
