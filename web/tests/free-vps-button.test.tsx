import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { FreeVpsView } from '@/components/dash-app';
import { serverState } from '@/components/lxc-services';
import { NotificationProvider } from '@/lib/notifications';
import { notificationTarget } from '@/lib/notification-target';

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('Free VPS button', () => {
  let dispose: (() => void) | undefined;
  afterEach(() => { dispose?.(); document.body.innerHTML = ''; });

  it('says it is opening and ignores more clicks until the portal opens', async () => {
    let finish = () => {};
    const onOpen = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <FreeVpsView onOpen={onOpen} services={[]} loading={false} />, root);
    const button = () => root.querySelector<HTMLButtonElement>('.vps-box button')!;
    expect(button().textContent).toContain('Join the waitlist');
    button().click();
    button().click();
    await settle();
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith('/dashboard/free-vps?join=waitlist', true);
    expect(button().disabled).toBe(true);
    expect(button().textContent).toContain('Opening…');
    finish();
    await settle();
    expect(button().disabled).toBe(false);
    expect(button().textContent).toContain('Join the waitlist');
  });

  it('shows the server itself to someone who has one', async () => {
    const onOpen = vi.fn(async () => {});
    const root = document.createElement('div');
    document.body.append(root);
    const service = { id: 'lxc:abc', name: 'Free VPS · free-1a2b3c', plan: 'Free VPS', status: 'active', category: 'VPS (LXC)', renewsAt: null } as never;
    dispose = render(() => <NotificationProvider><FreeVpsView onOpen={onOpen} services={[service]} loading={false} /></NotificationProvider>, root);
    expect(root.querySelector('h2')!.textContent).toBe('Your Free VPS');
    expect(root.querySelector('.vps-box h3')!.textContent).toBe('free-1a2b3c');
    expect(root.querySelector('.vps-box--free')).toBeNull();
    [...root.querySelectorAll<HTMLButtonElement>('.vps-box button')].at(-1)!.click();
    await settle();
    expect(onOpen).toHaveBeenCalledWith('/dashboard/instances/abc');
  });

  it('states the rule and shows an unused server as stopped, not suspended', () => {
    const root = document.createElement('div');
    document.body.append(root);
    const service = { id: 'lxc:abc', name: 'Free VPS · free-1a2b3c', plan: 'Free VPS', status: 'suspended', suspensionSource: 'inactivity', category: 'VPS (LXC)', renewsAt: null };
    dispose = render(() => <NotificationProvider><FreeVpsView onOpen={async () => {}} services={[service as never]} loading={false} /></NotificationProvider>, root);
    expect(root.querySelector('.fvps__note')!.textContent).toBe('After 7 days without use, your VPS is stopped. Its data is kept, and you can start it again at any time, free of charge. If it stays unused for 30 more days, it is deleted with its data. You can then request a new Free VPS.');
    expect(serverState(service)).toEqual({ type: 'gray', label: 'Stopped' });
    expect(serverState({ ...service, suspensionSource: 'billing' })).toEqual({ type: 'red', label: 'Suspended' });
  });

  it('has the rule in every language', () => {
    const files = import.meta.glob<Record<string, string>>('../src/lib/i18n/ui/*.json', { eager: true, import: 'default' });
    expect(Object.keys(files)).toHaveLength(25);
    for (const [file, texts] of Object.entries(files)) {
      expect(texts['After 7 days without use, your VPS is stopped. Its data is kept, and you can start it again at any time, free of charge.'], file).toBeTruthy();
      expect(texts['If it stays unused for 30 more days, it is deleted with its data. You can then request a new Free VPS.'], file).toBeTruthy();
    }
  });

  it('shows the waitlist place instead of the request button', () => {
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <FreeVpsView onOpen={async () => {}} services={[]} loading={false} waitlisted />, root);
    expect(root.textContent).toContain("You're on the list");
    expect(root.textContent).toContain('We will email you when a Free VPS is available.');
    expect(root.textContent).not.toContain('Join the waitlist');
  });

  it('shows the request in progress instead of the waitlist', async () => {
    const onOpen = vi.fn(async () => {});
    const root = document.createElement('div');
    document.body.append(root);
    const until = new Date(Date.now() + 3 * 86_400_000).toISOString();
    dispose = render(() => <FreeVpsView onOpen={onOpen} services={[]} loading={false} waitlisted invitedUntil={until} requested="free-1a2b3c" />, root);
    expect(root.querySelector('h2')!.textContent).toBe('Your request has been received');
    expect(root.querySelector('.fvps__lead')!.textContent).toContain('free-1a2b3c');
    expect(root.textContent).not.toContain('Join the waitlist');
    expect(root.textContent).not.toContain("You're on the list");
    expect(root.textContent).not.toContain('A place is available for you');
    root.querySelector<HTMLButtonElement>('.vps-box button')!.click();
    await settle();
    expect(onOpen).toHaveBeenCalledWith('/dashboard/free-vps', true);
  });

  it('shows the reserved place and opens the portal page', async () => {
    const onOpen = vi.fn(async () => {});
    const root = document.createElement('div');
    document.body.append(root);
    const until = new Date(Date.now() + 3 * 86_400_000).toISOString();
    dispose = render(() => <FreeVpsView onOpen={onOpen} services={[]} loading={false} waitlisted invitedUntil={until} />, root);
    expect(root.querySelector('h2')!.textContent).toBe('A place is available for you');
    expect(root.textContent).not.toContain("You're on the list");
    root.querySelector<HTMLButtonElement>('.vps-box button')!.click();
    await settle();
    expect(onOpen).toHaveBeenCalledWith('/dashboard/free-vps', true);
  });

  it.each([null, undefined, '', 'not a date', '2020-01-01T00:00:00Z'])('stays as before without an open invitation (%s)', (until) => {
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => <FreeVpsView onOpen={async () => {}} services={[]} loading={false} waitlisted invitedUntil={until} />, root);
    expect(root.querySelector('h2')!.textContent).toBe("You're on the list");
  });
});

describe('Free VPS notification link', () => {
  it('opens the Free VPS view of the dash, which signs the customer in to the portal', () => {
    const target = notificationTarget({ actionUrl: 'https://lxc.kmerhosting.com/dashboard/free-vps', product: 'lxc' }, new Set(['free-vps']));
    expect(target).toEqual({ kind: 'view', view: 'free-vps', url: '/?view=free-vps' });
  });
});
