import { createSignal } from 'solid-js';
import type { KmerLocale } from '@/lib/locales';
import french from './i18n/ui/fr.json';

// Text-keyed translations for dash workspaces that were written in English:
// tr("English text") returns the text in the account language when a table has it.
// French ships with the bundle; other languages load on demand.
type Table = Record<string, string>;

const tables: Partial<Record<KmerLocale, Table>> = { fr: french as Table };
const loading = new Set<KmerLocale>();
const [current, setCurrent] = createSignal<KmerLocale>('en');
// Bumped when a table arrives, so every tr() read in JSX updates.
const [version, setVersion] = createSignal(0);

const LOADED_EVENT = 'kmerhosting:ui-strings-loaded';
const LANGUAGE_EVENT = 'kmerhosting:language-change';

// The dash shell announces the account language with this event; follow it here too so
// components already read the right table.
if (typeof window !== 'undefined') {
  window.addEventListener(LANGUAGE_EVENT, (event) => {
    const locale = event instanceof CustomEvent ? (event.detail as KmerLocale) : null;
    if (locale) setUiLocale(locale);
  });
  window.addEventListener(LOADED_EVENT, () => setVersion((value) => value + 1));
}

const loaders = import.meta.glob<{ default: Table }>('./i18n/ui/*.json');

function load(locale: KmerLocale) {
  if (locale === 'en' || tables[locale] || loading.has(locale) || typeof window === 'undefined') return;
  const loader = loaders[`./i18n/ui/${locale}.json`];
  if (!loader) return;
  loading.add(locale);
  loader()
    .then((module) => {
      tables[locale] = module.default;
      window.dispatchEvent(new CustomEvent(LOADED_EVENT, { detail: locale }));
    })
    .catch(() => undefined)
    .finally(() => loading.delete(locale));
}

/** Called by the dash shell when the account language is known, before its children read tr(). */
export function setUiLocale(locale: KmerLocale) {
  if (current() !== locale) setCurrent(locale);
  load(locale);
}

/**
 * English copy that has no text yet in most languages (`en`/`fr` tables, untranslated catalog keys):
 * the two Chinese tables translate it, every other language keeps what it shows today.
 */
export function chineseCopy<T>(value: T, locale: KmerLocale = current()): T {
  return locale.startsWith('zh-') ? localizeCopy(value, locale) : value;
}

/** The locale tr() translates to. */
export function uiLocale() {
  return current();
}

/** Like tr() for an explicit locale. */
export function translateFor(locale: KmerLocale, text: string) {
  version();
  load(locale);
  return tables[locale]?.[text] ?? text;
}

/** Replaces every English string of a copy object that the locale table translates. */
export function localizeCopy<T>(value: T, locale: KmerLocale): T {
  if (locale === 'en') return value;
  if (typeof value === 'string') return translateFor(locale, value) as T;
  if (Array.isArray(value)) return value.map((entry) => localizeCopy(entry, locale)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, typeof entry === 'function' ? entry : localizeCopy(entry, locale)])) as T;
  }
  return value;
}

export function tr(text: string, values?: Record<string, string | number>) {
  version();
  const translated = tables[current()]?.[text] ?? text;
  if (!values) return translated;
  return translated.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

/** Changes whenever the language changes or a lazily loaded table arrives. */
export function uiStringsVersion() {
  return `${current()}:${version()}`;
}

/** tr() applied to every string of an English copy object (used where a table only has en/fr). */
export function trObject<T>(value: T): T {
  if (typeof value === 'string') return tr(value) as T;
  if (Array.isArray(value)) return value.map((entry) => trObject(entry)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, typeof entry === 'function' ? entry : trObject(entry)])) as T;
  }
  return value;
}
