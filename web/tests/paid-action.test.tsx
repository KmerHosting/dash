import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';

// A paid action that met a low balance finishes by itself after the top-up: once, for the same person,
// account and service, and never for more than the amount confirmed.
let person: string | null = 'me';
vi.mock('@/lib/supabase-browser', () => ({
  currentSupabaseSession: async () => null,
  currentSupabaseAccessToken: async () => 'token',
  supabaseBrowser: { auth: { getClaims: async () => ({ data: person ? { claims: { sub: person } } : null, error: null }) } },
}));

import { createPaidActions, type PaidAction } from '@/lib/paid-action';
import { PurchaseProvider } from '@/lib/purchase';
import { DashAuthError } from '@/lib/dash-auth-api';
import { reloadMemberAccount } from '@/lib/member-account';

const OWNER = '11111111-1111-4111-8111-111111111111';
const memberKey = 'kmerhosting_dash_member_account';
const impersonationKey = 'kmerhosting_dash_impersonation';
const low = () => new DashAuthError('Not enough credit.', 'insufficient_credit', { requiredMicros: 9_000_000, balanceMicros: 1_000_000, missingMicros: 8_000_000 }, 402);

describe('paid action', () => {
  let dispose: (() => void) | undefined;
  let paid: ReturnType<typeof createPaidActions>;
  let notices: Array<{ kind: string; title: string } | null> = [];
  const send = vi.fn<(key: string) => Promise<unknown>>();

  const action = (overrides: Partial<PaidAction> = {}): PaidAction => ({
    kind: 'hosting-renew', target: 'svc-1', state: () => '2027-01-10', amountMicros: 9_000_000, returnPath: '/?view=shared-hosting&service=svc-1',
    send, busy: 'renew', success: { title: 'Hosting renewed' }, failure: 'Renewal failed', ...overrides,
  });
  const drafts = () => Object.keys(window.localStorage).filter((key) => key.startsWith('kmerhosting.purchase.'));
  const dialog = () => document.querySelector('.balance-dialog');
  /** Pays with a low balance, then comes back from the top-up with the kept order in the address. */
  const topUpAndReturn = async (overrides: Partial<PaidAction> = {}) => {
    send.mockRejectedValueOnce(low());
    expect(await paid.pay(action(overrides))).toBe(false);
    send.mockReset().mockResolvedValue({});
    notices = [];
    const id = drafts()[0]?.slice('kmerhosting.purchase.'.length) ?? 'none';
    window.history.replaceState(null, '', `/?view=shared-hosting&service=svc-1&draft=${encodeURIComponent(id)}`);
  };
  const resume = (overrides: Partial<PaidAction> = {}) => paid.resume({ 'hosting-renew': (target) => (target === 'svc-1' ? action(overrides) : null) });
  const last = () => notices.at(-1);

  beforeEach(() => {
    person = 'me';
    notices = [];
    send.mockReset().mockResolvedValue({});
    window.history.replaceState(null, '', '/?view=shared-hosting');
    const Page = () => { paid = createPaidActions({ setBusy: () => undefined, setNotice: (notice) => notices.push(notice), reload: async () => undefined }); return null; };
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <PurchaseProvider><Page /></PurchaseProvider>, root);
  });
  afterEach(() => {
    dispose?.();
    document.body.innerHTML = '';
    window.localStorage.clear();
    window.sessionStorage.clear();
    reloadMemberAccount();
  });

  it('charges once and keeps nothing when the balance is enough', async () => {
    expect(await paid.pay(action())).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(last()).toEqual({ kind: 'success', title: 'Hosting renewed' });
    expect(drafts()).toEqual([]);
    expect(dialog()).toBeNull();
  });

  it('shows the balance, the amount and what is missing when it is too low', async () => {
    send.mockRejectedValueOnce(low());
    await paid.pay(action());
    expect(dialog()?.textContent).toContain('$1.00');
    expect(dialog()?.textContent).toContain('$9.00');
    expect(dialog()?.textContent).toContain('$8.00');
    expect(drafts()).toHaveLength(1);
  });

  it('keeps one order per service', async () => {
    send.mockRejectedValue(low());
    await paid.pay(action());
    await paid.pay(action());
    await paid.pay(action({ target: 'svc-2' }));
    expect(drafts()).toHaveLength(2);
  });

  it('finishes once after the top-up, with the key kept', async () => {
    await topUpAndReturn();
    const kept = JSON.parse(window.localStorage.getItem(drafts()[0])!).idempotencyKey;
    const address = window.location.href;
    await resume();
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(kept);
    expect(last()).toEqual({ kind: 'success', title: 'Hosting renewed' });
    expect(window.location.search).not.toContain('draft');
    // Reloading, or opening the same address again, charges nothing.
    await resume();
    window.history.replaceState(null, '', address);
    await resume();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('charges once when two pages load the service at the same time', async () => {
    await topUpAndReturn();
    await Promise.all([resume(), resume()]);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('charges nothing when the price went up, and says so', async () => {
    await topUpAndReturn();
    await resume({ amountMicros: 9_010_000 });
    expect(send).not.toHaveBeenCalled();
    expect(last()).toEqual({ kind: 'warning', title: 'The price has changed. Check the new amount before paying.' });
    expect(drafts()).toEqual([]);
  });

  it('uses the price asked again, and accepts a lower one', async () => {
    await topUpAndReturn();
    await resume({ price: async () => 12_000_000 });
    expect(send).not.toHaveBeenCalled();
    await topUpAndReturn();
    await resume({ price: async () => 8_500_000 });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('charges nothing when the price is not known or cannot be read', async () => {
    await topUpAndReturn();
    await resume({ amountMicros: 0 });
    await topUpAndReturn();
    await resume({ price: async () => { throw new Error('offline'); } });
    expect(send).not.toHaveBeenCalled();
    expect(last()).toMatchObject({ kind: 'error' });
  });

  it('does nothing when the service was renewed in the meantime, or is gone', async () => {
    await topUpAndReturn();
    await resume({ state: () => '2028-01-10' });
    await topUpAndReturn();
    await paid.resume({ 'hosting-renew': () => null });
    expect(send).not.toHaveBeenCalled();
  });

  it('does nothing for another account', async () => {
    await topUpAndReturn();
    person = 'somebody-else';
    await resume();
    expect(send).not.toHaveBeenCalled();
    expect(drafts()).toEqual([]);
  });

  it('keeps the owner account of somebody working on another account, and never crosses accounts', async () => {
    const enter = () => { window.sessionStorage.setItem(memberKey, JSON.stringify({ id: OWNER, name: 'Ngo SARL', email: 'o@example.com', permissions: ['billing.spend', 'billing.view'] })); reloadMemberAccount(); };
    const leave = () => { window.sessionStorage.removeItem(memberKey); reloadMemberAccount(); };
    enter();
    await topUpAndReturn();
    expect(JSON.parse(window.localStorage.getItem(drafts()[0])!).accountId).toBe(OWNER);
    await resume();
    expect(send).toHaveBeenCalledTimes(1);
    // Confirmed for the owner, back on the own account.
    await topUpAndReturn();
    leave();
    await resume();
    expect(send).not.toHaveBeenCalled();
    // Confirmed on the own account, back on the owner's.
    await topUpAndReturn();
    enter();
    await resume();
    expect(send).not.toHaveBeenCalled();
    // Confirmed by one member, back as another person on the same account.
    await topUpAndReturn();
    person = 'other-member';
    await resume();
    expect(send).not.toHaveBeenCalled();
  });

  it('never runs or keeps an order for an administrator who opened the account', async () => {
    await topUpAndReturn();
    window.sessionStorage.setItem(impersonationKey, 'x');
    await resume();
    expect(send).not.toHaveBeenCalled();
    // The order of the customer stays where it is.
    expect(drafts()).toHaveLength(1);
    window.localStorage.clear();
    send.mockRejectedValueOnce(low());
    await paid.pay(action());
    expect(drafts()).toEqual([]);
  });

  it('keeps nothing when the server asks for more than the amount confirmed', async () => {
    send.mockRejectedValueOnce(low());
    await paid.pay(action({ amountMicros: 5_000_000 }));
    expect(drafts()).toEqual([]);
    expect(dialog()?.textContent).toContain('$9.00');
  });

  it('shows the pop-up again, without trying again, when the top-up was too small', async () => {
    await topUpAndReturn();
    send.mockReset().mockRejectedValue(low());
    await resume();
    expect(send).toHaveBeenCalledTimes(1);
    expect(dialog()).not.toBeNull();
    expect(window.location.search).not.toContain('draft');
  });

  it('shows another error as before', async () => {
    send.mockRejectedValueOnce(new Error('Registrar offline'));
    await paid.pay(action());
    expect(last()).toEqual({ kind: 'error', title: 'Renewal failed', subtitle: 'Registrar offline' });
    expect(drafts()).toEqual([]);
  });
});
