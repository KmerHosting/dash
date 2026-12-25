import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { PasswordInput } from '@/carbon';
import { NewPasswordActions } from '@/components/new-password-actions';
import { NotificationProvider } from '@/lib/notifications';
import { meetsPasswordRule } from '@/lib/password-security';

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const input = (name: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('.kh-field-actions button')];
const toast = () => document.querySelector('.dash-toast-region')?.textContent ?? '';

describe('generate and download inside the new password field', () => {
  let dispose: (() => void) | undefined;
  let copy = vi.fn(async (_text: string) => {});
  const submitted = vi.fn((event: Event) => event.preventDefault());

  const open = (disabled = () => false) => {
    const root = document.createElement('div');
    document.body.append(root);
    dispose = render(() => (
      <NotificationProvider>
        <form onSubmit={submitted}>
          <input name="email" value="customer@example.com" />
          <PasswordInput id="password" name="password" labelText="Password" disabled={disabled()} trailingActions={<NewPasswordActions disabled={disabled()} />} />
          <PasswordInput id="confirm-password" name="confirmPassword" labelText="Confirm" />
        </form>
      </NotificationProvider>
    ), root);
  };

  beforeEach(() => {
    copy = vi.fn(async () => {});
    vi.spyOn(window.navigator.clipboard, 'writeText').mockImplementation((text) => copy(text));
  });
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    vi.clearAllMocks();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('fills both fields with a password the server accepts, copies it and says so', async () => {
    open();
    const typed = vi.fn();
    document.querySelector('form')!.addEventListener('input', typed);
    buttons()[0].click();
    await settle();
    const password = input('password').value;
    expect(meetsPasswordRule(password)).toBe(true);
    expect(input('confirmPassword').value).toBe(password);
    expect(typed).toHaveBeenCalledTimes(2);
    expect(copy).toHaveBeenCalledExactlyOnceWith(password);
    expect(toast()).toMatch(/generated and copied/);
    expect(toast()).not.toContain(password);
    expect(submitted).not.toHaveBeenCalled();
  });

  it('says when the browser refuses the copy, and keeps the password in the fields', async () => {
    copy.mockRejectedValueOnce(new Error('denied'));
    open();
    buttons()[0].click();
    await settle();
    expect(meetsPasswordRule(input('password').value)).toBe(true);
    expect(toast()).toMatch(/could not be copied/);
    expect(toast()).not.toMatch(/generated and copied/);
  });

  it('downloads only when there is a password, with the site, the email and the password', async () => {
    let file: Blob | undefined;
    let name = '';
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => { file = blob as Blob; return 'blob:test'; });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { name = this.download; });
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    open();
    expect(buttons()[1].disabled).toBe(true);
    input('password').value = 'Correct-Horse-Battery-9';
    input('password').dispatchEvent(new Event('input', { bubbles: true }));
    expect(buttons()[1].disabled).toBe(false);
    buttons()[1].click();
    expect(name).toBe('kmerhosting-password.txt');
    const text = await file!.text();
    expect(text).toContain('https://dash.kmerhosting.com');
    expect(text).toContain('customer@example.com');
    expect(text).toContain('Correct-Horse-Battery-9');
    expect(toast()).toMatch(/safe place/);
    expect(request).not.toHaveBeenCalled();
    input('password').value = '';
    input('password').dispatchEvent(new Event('input', { bubbles: true }));
    expect(buttons()[1].disabled).toBe(true);
  });

  it('waits for the reset link to be ready', () => {
    const [disabled, setDisabled] = createSignal(true);
    open(disabled);
    expect(buttons().every((button) => button.disabled)).toBe(true);
    setDisabled(false);
    expect(buttons()[0].disabled).toBe(false);
  });

  it('is absent from a field without actions', () => {
    open();
    expect(document.querySelectorAll('.kh-field-actions')).toHaveLength(1);
    expect(document.querySelectorAll('.kh-field--actions')).toHaveLength(1);
  });
});
