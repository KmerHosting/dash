import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'solid-js/web';
import { LanguageSuggestionCard } from '@/components/language-suggestion';

function clearHint() {
  document.cookie = 'kh_lang_hint=; Max-Age=0; Path=/';
}

const text = () => document.body.textContent || '';
const click = (selector: string) => (document.querySelector(selector) as HTMLElement).click();

describe('LanguageSuggestionCard', () => {
  let dispose: (() => void) | undefined;
  const mount = (props: { locale: 'en' | 'fr'; userChose: boolean; onChoose?: (code: string) => void }) => {
    dispose = render(
      () => <LanguageSuggestionCard locale={props.locale} userChose={props.userChose} country="CM" onChoose={props.onChoose ?? (() => undefined)} />,
      document.body,
    );
  };

  beforeEach(() => {
    clearHint();
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), addEventListener() {}, removeEventListener() {} }));
  });
  afterEach(() => {
    dispose?.();
    dispose = undefined;
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
    clearHint();
  });

  it('offers Français to an English dashboard in Cameroon and saves the choice', () => {
    const onChoose = vi.fn();
    mount({ locale: 'en', userChose: false, onChoose });
    expect(text()).toContain('This dashboard is also available in:');
    expect(text()).toContain('Français');
    click('.language-suggestion__option');
    expect(onChoose).toHaveBeenCalledWith('fr');
    expect(document.cookie).toContain('kh_lang_hint=dismissed');
    expect(document.querySelector('.language-suggestion')).toBeNull();
  });

  it('is hidden after the close button and does not come back', () => {
    mount({ locale: 'en', userChose: false });
    click('.language-suggestion__close');
    expect(document.cookie).toContain('kh_lang_hint=dismissed');
    expect(document.querySelector('.language-suggestion')).toBeNull();
    dispose?.();
    document.body.innerHTML = '';
    mount({ locale: 'en', userChose: false });
    expect(document.querySelector('.language-suggestion')).toBeNull();
  });

  it('stays hidden when the customer chose a language or the language already fits', () => {
    mount({ locale: 'en', userChose: true });
    expect(document.querySelector('.language-suggestion')).toBeNull();
    dispose?.();
    mount({ locale: 'fr', userChose: false });
    expect(document.querySelector('.language-suggestion')).toBeNull();
  });
});
