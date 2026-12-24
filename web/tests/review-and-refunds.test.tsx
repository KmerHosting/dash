import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { NotificationProvider } from '@/lib/notifications';

const invite = vi.fn();
const answer = vi.fn(async () => ({ ok: true }));
const refunds = vi.fn();
vi.mock('@/lib/dash-auth-api', async (original) => ({
  ...(await original<typeof import('@/lib/dash-auth-api')>()),
  dashReviewInvite: invite,
  dashReviewInviteAnswer: answer,
  dashRefunds: refunds,
}));
const { ReviewInviteCard } = await import('@/components/review-invite-card');
const { RefundRequests } = await import('@/components/refund-requests');

let dispose: (() => void) | undefined;
const open = async (view: () => unknown) => {
  document.body.innerHTML = '';
  const root = document.createElement('div');
  document.body.append(root);
  dispose = render(() => <NotificationProvider>{view() as never}</NotificationProvider>, root);
  await new Promise((resolve) => setTimeout(resolve, 60));
};
const card = () => document.querySelector('.review-invite-card');
afterEach(() => { dispose?.(); dispose = undefined; vi.clearAllMocks(); });

describe('review invitation', () => {
  it.each([{ show: false, url: null }, { show: true, url: null }, { show: true, url: 'http://example.com' }])('is not shown for %o', async (result) => {
    invite.mockResolvedValue(result);
    await open(() => <ReviewInviteCard />);
    expect(card()).toBeNull();
  });

  it.each([['No thanks', 'declined'], ['Write a review', 'opened']])('"%s" hides it and saves "%s"', async (label, saved) => {
    invite.mockResolvedValue({ show: true, url: 'https://example.com/review' });
    await open(() => <ReviewInviteCard />);
    const link = card()!.querySelector('a')!;
    expect([link.getAttribute('href'), link.target, link.rel]).toEqual(['https://example.com/review', '_blank', 'noopener noreferrer']);
    link.addEventListener('click', (event) => event.preventDefault());
    [...card()!.querySelectorAll<HTMLElement>('a, button')].find((item) => item.textContent === label)!.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(card()).toBeNull();
    expect(answer).toHaveBeenCalledWith(saved);
  });
});

describe('refund requests', () => {
  it('shows the own deadline of each purchase', async () => {
    refunds.mockResolvedValue({
      windowDays: 30, vpsWindowHours: 72, requests: [],
      eligible: [
        { documentId: 'a', number: 'R1', product: 'hosting', description: 'Starter', amountUsd: 36, issuedAt: '2026-12-01T10:00:00Z', deadline: '2026-12-31T10:00:00Z' },
        { documentId: 'b', number: 'R2', product: 'lxc', description: 'T1G', amountUsd: 0.9, issuedAt: '2026-12-24T10:00:00Z', deadline: '2026-12-27T10:00:00Z' },
      ],
    });
    await open(() => <RefundRequests />);
    const rows = [...document.querySelectorAll('.refund-requests .cds--actionable-notification')].map((row) => row.textContent);
    expect(rows[0]).toContain('Request by 31 December 2026 (30-day guarantee)');
    expect(rows[1]).toContain('VPS Hosting (LXC): T1G ($0.90)');
    expect(rows[1]).toMatch(/Request by 27 December 2026.*\d{2}:\d{2} \(72-hour guarantee\)/);
  });
});
