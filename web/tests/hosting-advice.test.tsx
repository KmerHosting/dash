import { render } from 'solid-js/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HostingNeeds, PlanComparison, StorageAdvice } from '@/components/hosting-advice';
import { adviceHidden, hideAdvice, knownQuota, roomFor, storageAlert, type Quota, type Reading } from '@/lib/hosting-advice';

const now = Date.parse('2027-01-01T12:00:00Z');
const quota = (used: number | null, limit: number | null, state: Quota['state'] = 'known'): Quota => ({ state, used, limit, percent: used !== null && limit ? (used / limit) * 100 : null });
const reading = (quotas: Reading['quotas'], at = new Date(now).toISOString()): Reading => ({ quotas, refreshedAt: at });

describe('when a hosting account needs more room', () => {
  it('speaks from 80% of the storage, with the real figures', () => {
    expect(storageAlert(reading({ disk: quota(39.5, 50) }), now)).toBeNull();
    expect(storageAlert(reading({ disk: quota(40, 50) }), now)).toMatchObject({ used: 40, limit: 50, percent: 80 });
    expect(storageAlert(reading({ disk: quota(52, 50) }), now)?.percent).toBeGreaterThan(100);
  });
  it('says nothing when the figures are missing, unlimited, unknown or old', () => {
    for (const missing of [null, {}, reading({}), reading({ disk: quota(null, 50) }), reading({ disk: quota(49, null, 'no_limit') }), reading({ disk: quota(49, 50, 'unknown') }),
      reading({ disk: quota(49, 50) }, '2027-01-01T10:59:00Z'), reading({ disk: quota(49, 50) }, 'soon'), { quotas: { disk: quota(49, 50) } }]) expect(storageAlert(missing, now)).toBeNull();
  });
  it('tells a plan at its limit from one with room, and a plan that includes none', () => {
    expect(roomFor(reading({ databases: quota(1, 1) }), 'databases', now)?.state).toBe('full');
    expect(roomFor(reading({ databases: quota(1, 5) }), 'databases', now)?.state).toBe('room');
    expect(roomFor(reading({ mailboxes: quota(0, 0) }), 'mailboxes', now)?.state).toBe('full');
    expect(roomFor(reading({ sites: quota(null, null, 'unknown') }), 'sites', now)).toBeNull();
    expect(knownQuota(reading({ disk: quota(1, 0) }), 'disk', now)?.percent).toBeNull();
  });
  it('stays away for 30 days after "Not now", but comes back once when the storage is full', () => {
    window.localStorage.clear();
    hideAdvice('s1', 85, now);
    expect(adviceHidden('s1', 92, now)).toBe(true);
    expect(adviceHidden('s2', 92, now)).toBe(false);
    expect(adviceHidden('s1', 100, now)).toBe(false);
    hideAdvice('s1', 100, now);
    expect(adviceHidden('s1', 100, now)).toBe(true);
    expect(adviceHidden('s1', 100, now + 31 * 86_400_000)).toBe(false);
  });
});

describe('what the customer sees', () => {
  let dispose: (() => void) | undefined;
  const show = (ui: () => any) => { const root = document.body.appendChild(document.createElement('div')); dispose = render(ui, root); };
  const button = (label: string) => [...document.querySelectorAll('button')].find((item) => item.textContent?.trim() === label);
  const fresh = (quotas: Reading['quotas']) => reading(quotas, new Date().toISOString());
  beforeEach(() => window.localStorage.clear());
  afterEach(() => { dispose?.(); document.body.innerHTML = ''; });

  it('shows the figures, explains how to free space, and closes for good', () => {
    const compare = vi.fn();
    const ui = () => <StorageAdvice serviceId="s1" reading={fresh({ disk: quota(40, 50) })} onCompare={compare} />;
    show(ui);
    expect(document.body.textContent).toContain('You use 40 MB of 50 MB.');
    expect(document.body.textContent).toContain('UTC');
    button('How to free space')!.click();
    expect(document.querySelectorAll('.hosting-advice__help li')).toHaveLength(4);
    button('Compare plans')!.click();
    expect(compare).toHaveBeenCalledOnce();
    button('Not now')!.click();
    expect(document.body.textContent).toBe('');
    dispose?.();
    show(ui);
    expect(document.body.textContent).toBe('');
  });
  it('offers a larger plan only to somebody who asks for more than what is left', () => {
    const compare = vi.fn();
    show(() => <HostingNeeds reading={fresh({ sites: quota(1, 1), databases: quota(0, 1), mailboxes: quota(null, null, 'unknown') })} panel="DirectAdmin" canCompare onCompare={compare} />);
    expect(button('Compare plans')).toBeUndefined();
    expect(button('Another mailbox')).toBeUndefined();
    button('Another database')!.click();
    expect(document.body.textContent).toContain('There is room left: add it in DirectAdmin.');
    expect(button('Compare plans')).toBeUndefined();
    button('Another site')!.click();
    expect(document.body.textContent).toContain('Your plan is at its limit.');
    button('Compare plans')!.click();
    expect(compare).toHaveBeenCalledWith('sites');
  });
  it('compares only limits known for both plans', () => {
    show(() => <PlanComparison current={{ name: 'Free', monthly_price_micros: 0, storage_mb: 50, site_limit: null, databases: 1 }} target={{ name: 'Starter', monthly_price_micros: 2_990_000, storage_gb: 10, site_limit: 2, databases: 5 }} price={(micros) => `$${micros / 1e6}`} />);
    const rows = [...document.querySelectorAll('tbody tr')].map((row) => row.textContent);
    expect(rows).toEqual(['Plan price$0$2.99', 'Storage50 MB10 GB', 'Databases15']);
  });
});
