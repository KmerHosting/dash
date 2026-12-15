import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'solid-js/web';
import { Button, PasswordInput } from '@/carbon';

// Carbon names an icon-only trigger with its tooltip (aria-labelledby), so screen readers say
// "Use light theme" or "Show password" for the buttons that have only an icon.
describe('tooltip triggers', () => {
  let dispose: (() => void) | undefined;
  afterEach(() => {
    dispose?.();
    document.body.innerHTML = '';
  });

  function mount(view: () => any) {
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(view, root);
    return root;
  }

  function nameOf(button: Element) {
    const id = button.getAttribute('aria-labelledby');
    return id ? document.getElementById(id)?.textContent : null;
  }

  it('name an icon-only button with its description', () => {
    const root = mount(() => <Button kind="ghost" hasIconOnly iconDescription="Use light theme" />);
    const button = root.querySelector('button')!;
    expect(nameOf(button)).toBe('Use light theme');
    expect(button.hasAttribute('aria-describedby')).toBe(false);
    expect(root.querySelector('.cds--tooltip-trigger__wrapper')!.hasAttribute('aria-describedby')).toBe(false);
  });

  it('name the password visibility toggle', () => {
    const root = mount(() => <PasswordInput id="password" labelText="Password" />);
    const toggle = root.querySelector('.cds--text-input--password__visibility__toggle')!;
    expect(nameOf(toggle)).toBe('Show password');
  });

  it('keep a name the trigger brings', () => {
    const root = mount(() => <Button kind="ghost" hasIconOnly iconDescription="Copy" aria-labelledby="own" />);
    expect(root.querySelector('button')!.getAttribute('aria-labelledby')).toBe('own');
  });
});
