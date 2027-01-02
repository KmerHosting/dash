import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { InstantDeployView } from '@/components/instant-deploy';
import { ProjectDomain } from '@/components/instant-domain';
import { ConfirmProvider } from '@/lib/confirm';
import { InstantApiError, instantApi, type InstantProject } from '@/lib/instant-api';

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const ipv4 = '203.0.113.7';

describe('domain of an Instant deploy project', () => {
  let dispose: (() => void) | undefined;
  let root: HTMLDivElement;
  const mount = (view: () => any) => { dispose = render(() => <ConfirmProvider>{view()}</ConfirmProvider>, root); };
  const input = () => root.querySelector<HTMLInputElement>('#instant-domain')!;
  const type = (value: string) => { input().value = value; for (const name of ['input', 'change']) input().dispatchEvent(new Event(name, { bubbles: true })); };
  const drop = () => {
    const picker = root.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(picker, 'files', { value: [new File(['PK'], 'site.zip')], configurable: true });
    picker.dispatchEvent(new Event('change', { bubbles: true }));
  };

  beforeEach(() => {
    root = document.createElement('div');
    document.body.append(root);
    vi.spyOn(instantApi, 'projects').mockResolvedValue([]);
    vi.spyOn(instantApi, 'quota').mockResolvedValue({ usedBytes: 0, limitBytes: 1024 ** 3 } as never);
    vi.spyOn(instantApi, 'domainTarget').mockResolvedValue({ hostId: 'h1', ipv4 });
  });
  afterEach(() => { dispose?.(); document.body.innerHTML = ''; vi.restoreAllMocks(); });

  it('takes no new project when the account has 5', async () => {
    const places = { usedBytes: 0, limitBytes: 1024 ** 3, plan: 'free', projectLimit: 5 };
    vi.spyOn(instantApi, 'quota').mockResolvedValue({ ...places, projects: 5 });
    mount(() => <InstantDeployView />);
    await settle();
    expect(root.textContent).toContain('You have reached the limit of 5 deployments.');
    expect(root.textContent).toContain('5 of 5');
    expect(root.querySelector<HTMLButtonElement>('.instant-drop')!.disabled).toBe(true);
    expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    dispose?.();
    vi.spyOn(instantApi, 'quota').mockResolvedValue({ ...places, projects: 4 });
    mount(() => <InstantDeployView />);
    await settle();
    expect(root.textContent).not.toContain('You have reached the limit');
    expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
  });

  it('sends nothing without a domain and says why next to the field', async () => {
    const check = vi.spyOn(instantApi, 'checkDomain');
    const create = vi.spyOn(instantApi, 'createFromFile');
    mount(() => <InstantDeployView />);
    await settle();
    drop();
    await settle();
    expect(check).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(root.querySelector('.instant-domain')!.textContent).toContain('Enter the domain of your project.');
    expect(document.activeElement).toBe(input());
  });

  it('uploads only once the domain is accepted', async () => {
    const check = vi.spyOn(instantApi, 'checkDomain').mockRejectedValueOnce(new InstantApiError('DOMAIN_IN_USE', 'x', 'y', 409));
    const create = vi.spyOn(instantApi, 'createFromFile').mockReturnValue(new Promise(() => {}));
    mount(() => <InstantDeployView />);
    await settle();
    type('Shop.example.com');
    drop();
    await settle();
    expect(create).not.toHaveBeenCalled();
    expect(root.querySelector('.instant-domain')!.textContent).toContain('already used on KmerHosting');
    check.mockResolvedValueOnce({ domain: 'shop.example.com', hostId: 'h1', ipv4 });
    drop();
    await settle();
    expect(create.mock.calls[0][1]).toEqual({ domain: 'shop.example.com', hostId: 'h1' });
  });

  it('explains the A record behind the icon and closes with Escape', async () => {
    mount(() => <InstantDeployView />);
    await settle();
    const icon = () => root.querySelector<HTMLButtonElement>('.instant-domain-help__button')!;
    expect(root.querySelector('.instant-domain-help__panel')).toBeNull();
    icon().click();
    await settle();
    expect(icon().getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('.instant-domain-help__panel')!.textContent).toContain(ipv4);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle();
    expect(root.querySelector('.instant-domain-help__panel')).toBeNull();
    expect(document.activeElement).toBe(icon());
  });

  it('shows the record to create while a project waits, and starts again after it expired', async () => {
    const project = (status: string) => ({
      id: 'p1', name: 'shop', status: 'live', domain: null, url: null, freeAddress: false,
      domainSetup: { domain: 'shop.example.com', status, reason: null, found: [], ipv4, checkedAt: null, expiresAt: null },
    }) as unknown as InstantProject;
    const onDomain = vi.fn(async () => {});
    mount(() => <ProjectDomain project={project('waiting')} disabled={false} onDomain={onDomain} />);
    expect(root.querySelector('.instant-record-list')!.textContent).toContain(ipv4);
    [...root.querySelectorAll('button')].find((button) => button.textContent!.includes('Check again'))!.click();
    await settle();
    expect(onDomain).toHaveBeenLastCalledWith(undefined);
    dispose!();
    mount(() => <ProjectDomain project={project('expired')} disabled={false} onDomain={onDomain} />);
    [...root.querySelectorAll('button')].find((button) => button.textContent!.includes('Start again'))!.click();
    await settle();
    expect(onDomain).toHaveBeenLastCalledWith('shop.example.com');
  });
});
