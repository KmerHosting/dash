import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { NotificationProvider } from '@/lib/notifications';

vi.mock('@/lib/dash-auth-api', async (original) => ({
  ...(await original<typeof import('@/lib/dash-auth-api')>()),
  hasDashImpersonationSession: () => false,
  dashTopups: async () => ({ topups: [{ id: 't1', retryable: true }], failed: { count: 1, amountUsdMicros: 6_000_000 } }),
}));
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
  beforeEach(() => window.localStorage.clear());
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
