import { localeCookie, normalizeLocale, type KmerLocale } from "@/lib/locales";

// Where the profile language came from. Only `user` is a choice the customer made: the account
// settings or the language suggestion card. `default` is the column default, `detected` comes
// from the shared kh_locale cookie or the browser language.
export type LanguageSource = "default" | "detected" | "user";

export function normalizeLanguageSource(value: unknown): LanguageSource | undefined {
  return value === "default" || value === "detected" || value === "user" ? value : undefined;
}

/** The language of the shared kh_locale cookie (website and dashboard), if it holds a supported one. */
export function localeFromCookie(cookie: string): KmerLocale | null {
  const raw = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("kh_locale="))?.slice("kh_locale=".length);
  if (!raw) return null;
  try {
    return normalizeLocale(decodeURIComponent(raw)) || null;
  } catch {
    return null;
  }
}

/** First supported language of the browser (`navigator.languages`, then `navigator.language`). */
export function localeFromBrowser(languages: readonly string[]): KmerLocale | null {
  for (const language of languages) {
    const locale = normalizeLocale(language);
    if (locale) return locale;
  }
  return null;
}

/**
 * Language for a new account: the kh_locale cookie, else the first supported browser language,
 * else English. `source` is `detected` when one of the first two gave the answer.
 */
export function signupLanguage(): { language: KmerLocale; source: "default" | "detected" } {
  const cookie = typeof document === "undefined" ? null : localeFromCookie(document.cookie);
  if (cookie) return { language: cookie, source: "detected" };
  const browser = typeof navigator === "undefined" ? null : localeFromBrowser([...(navigator.languages || []), navigator.language].filter(Boolean));
  if (browser) return { language: browser, source: "detected" };
  return { language: "en", source: "default" };
}

// The profile language this browser last had in step with the cookie. If it still equals the profile,
// a different cookie is a newer choice made in this browser (website, sign-in screen or VPS portal).
const SYNCED_LANGUAGE_KEY = "kh-synced-language";

/** `null`: nothing synced yet in this browser. `undefined`: the storage is blocked. */
export function readSyncedLanguage(): KmerLocale | null | undefined {
  try {
    return normalizeLocale(window.localStorage.getItem(SYNCED_LANGUAGE_KEY));
  } catch {
    return undefined;
  }
}

export function writeSyncedLanguage(locale: KmerLocale) {
  try {
    window.localStorage.setItem(SYNCED_LANGUAGE_KEY, locale);
  } catch {
    // Storage blocked: the profile language simply keeps winning.
  }
}

/** The kh_locale cookie shared with the website and the VPS portal. */
export function writeLocaleCookie(locale: KmerLocale) {
  document.cookie = localeCookie(locale, window.location.hostname.endsWith("kmerhosting.com") ? ".kmerhosting.com" : undefined);
}

export type LanguageSync = {
  /** Language to show. */
  locale: KmerLocale;
  /** Save `locale` to the profile with this source. */
  save?: LanguageSource;
  /** Write `locale` to the shared cookie. */
  writeCookie?: boolean;
  /** Cookie and profile are in step: remember it in this browser. */
  synced?: boolean;
};

/**
 * The last choice wins between the profile and the shared cookie, when the account loads.
 * - `default` (never chosen): the cookie wins.
 * - `detected` and `user`: the cookie wins only when it changed in this browser after the last sync.
 *   On another device, or after a change made elsewhere, the profile wins and corrects the cookie.
 *   A `detected` language also follows the cookie of a browser that never synced.
 * An administrator viewing a customer account, or a backend that reports no source, changes nothing.
 */
export function syncLanguage(input: {
  profileLanguage: string | undefined;
  source: LanguageSource | undefined;
  cookie: KmerLocale | null;
  lastSynced: KmerLocale | null | undefined;
  impersonating: boolean;
}): LanguageSync {
  const { source, cookie, lastSynced } = input;
  const profile = normalizeLocale(input.profileLanguage) || "en";
  if (input.impersonating || !source) return { locale: profile };
  if (cookie === profile) return { locale: profile, synced: true };
  // English was never chosen here: do not turn it into a choice for the website.
  if (!cookie) return source === "default" ? { locale: profile } : { locale: profile, writeCookie: true, synced: true };
  const cookieIsNewer = source === "default" || lastSynced === profile || (source === "detected" && lastSynced === null);
  if (cookieIsNewer) return { locale: cookie, save: source === "user" ? "user" : "detected" };
  return { locale: profile, writeCookie: true, synced: true };
}

/**
 * Extra fields for `/auth/profile/ensure`, which creates the profile on first sign-in (email,
 * Google and GitHub): the language the new account should start with and where it came from.
 */
export function ensureLanguageBody(): { preferredLanguage: KmerLocale; preferredLanguageSource: "default" | "detected" } {
  const { language, source } = signupLanguage();
  return { preferredLanguage: language, preferredLanguageSource: source };
}
