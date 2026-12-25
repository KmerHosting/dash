import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { NotificationProvider } from '@/lib/notifications';

vi.mock('@/lib/dash-auth-api', async (original) => ({
  ...(await original<typeof import('@/lib/dash-auth-api')>()),
  hasDashImpersonationSession: () => false,
  dashTopups: async () => answer,
}));
const one = { topups: [{ id: 't1', retryable: true }] as Record<string, unknown>[], failed: { count: 1, amountUsdMicros: 6_000_000 } };
let answer = one;
const { FailedTopupsReminder } = await import('@/components/billing-tabs');

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));
const visible = () => Boolean(document.querySelector('.topup-reminder.is-visible'));
const press = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.topup-reminder button')].find((button) => button.textContent?.includes(label))!.click();

describe('unpaid recharges reminder', () => {
  let dispose: (() => void) | undefined;
  const onPayNow = vi.fn();
  const onDetails = vi.fn();
  const open = async (otherWindow = () => false, ready = () => true) => {
    dispose?.();
    document.body.innerHTML = '';
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <NotificationProvider><FailedTopupsReminder ready={ready()} otherWindow={otherWindow} onPayNow={onPayNow} onDetails={onDetails} /></NotificationProvider>, root);
    await settle();
  };
  beforeEach(() => { window.localStorage.clear(); answer = one; });
  afterEach(() => { dispose?.(); dispose = undefined; vi.clearAllMocks(); });

  it.each(['Later', 'Pay now', 'View details'])('stays away on the next visit after "%s"', async (label) => {
    await open();
    expect(visible()).toBe(true);
    press(label);
    await settle();
    expect(visible()).toBe(false);
    await open();
    expect(visible()).toBe(false);
    expect(onPayNow).toHaveBeenCalledTimes(label === 'Pay now' ? 1 : 0);
    expect(onDetails).toHaveBeenCalledTimes(label === 'View details' ? 1 : 0);
  });

  const text = (selector: string) => [...document.querySelectorAll(`.topup-reminder ${selector}`)].map((element) => element.textContent);

  it('says that one top-up failed, even when its details are missing', async () => {
    await open();
    expect(text('h2')).toEqual(['Your credit top-up failed']);
    expect(text('.cds--modal-content')[0]).toContain('$6.00 was not added to your balance.');
    expect(text('li')).toEqual([]);
    expect(text('.topup-reminder__more')).toEqual([]);
  });

  it('shows the three latest failed top-ups and how many more there are', async () => {
    const topup = (id: number, extra = {}) => ({ id: `t${id}`, retryable: true, method: 'paypal', amountUsdMicros: id * 1_000_000, createdAt: `2026-12-${20 - id}T12:00:00Z`, ...extra });
    answer = { topups: [topup(1), topup(2, { retryable: false }), topup(3, { method: 'camerpay' }), topup(4), topup(5)], failed: { count: 54, amountUsdMicros: 422_050_000 } };
    await open();
    expect(text('h2')).toEqual(['Your credit top-ups failed']);
    expect(text('.cds--modal-content')[0]).toContain('$422.05 was not added to your balance.');
    expect(text('.topup-reminder__amount')).toEqual(['$1.00', '$3.00', '$4.00']);
    expect(text('.topup-reminder__method')).toEqual(['PayPal', 'Card', 'PayPal']);
    expect(text('.topup-reminder__more')).toEqual(['and 51 more']);
    press('Pay now');
    expect(onPayNow).toHaveBeenCalledExactlyOnceWith('422.05', ['t1', 't3', 't4', 't5']);
  });

  it('gives way to another window, then opens on a later visit', async () => {
    let other = true;
    await open(() => other);
    expect(visible()).toBe(false);
    other = false;
    await settle();
    expect(visible()).toBe(false);
    await open(() => other);
    expect(visible()).toBe(true);
  });

  it('waits for the account before choosing', async () => {
    const [ready, setReady] = createSignal(false);
    await open(() => false, ready);
    expect(visible()).toBe(false);
    setReady(true);
    await settle();
    expect(visible()).toBe(true);
  });
});
