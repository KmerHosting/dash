import { createSignal } from 'solid-js';
import { normalizeLocale, type KmerLocale } from '@kmerhosting/i18n';

// The account language, announced by the dash shell with the kmerhosting:language-change
// event. Copy helpers read this signal so text follows the language without a reload.
const LANGUAGE_EVENT = 'kmerhosting:language-change';

const initial = () => (typeof document === 'undefined' ? 'en' : normalizeLocale(document.documentElement.lang) || 'en');
const [documentLocale, setDocumentLocale] = createSignal<KmerLocale>(initial());

if (typeof window !== 'undefined') {
  window.addEventListener(LANGUAGE_EVENT, (event) => {
    setDocumentLocale(normalizeLocale(event instanceof CustomEvent ? event.detail : document.documentElement.lang) || 'en');
  });
}

export { documentLocale };
