import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { FreeVpsView } from '@/components/dash-app';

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
    const button = () => root.querySelector<HTMLButtonElement>('.fvps button')!;
    expect(button().textContent).toContain('Request my Free VPS');
    button().click();
    button().click();
    await settle();
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith('/dashboard/free-vps');
    expect(button().disabled).toBe(true);
    expect(button().textContent).toContain('Opening…');
    finish();
    await settle();
    expect(button().disabled).toBe(false);
    expect(button().textContent).toContain('Request my Free VPS');
  });
});
