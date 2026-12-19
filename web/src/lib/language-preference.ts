import { normalizeLocale, type KmerLocale } from "@kmerhosting/i18n";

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

/**
 * The language to keep over the profile one. Only while the language was never chosen
 * (`default`) and a supported kh_locale cookie differs from the profile. Never over a `user`
 * choice, and never when the backend does not report a source yet (source undefined).
 */
export function cookieLocaleToKeep(
  profileLanguage: string | undefined,
  source: LanguageSource | undefined,
  cookieLocale: KmerLocale | null,
): KmerLocale | null {
  if (source !== "default" || !cookieLocale) return null;
  return cookieLocale !== (normalizeLocale(profileLanguage) || "en") ? cookieLocale : null;
}

/**
 * Extra fields for `/auth/profile/ensure`, which creates the profile on first sign-in (email,
 * Google and GitHub): the language the new account should start with and where it came from.
 */
export function ensureLanguageBody(): { preferredLanguage: KmerLocale; preferredLanguageSource: "default" | "detected" } {
  const { language, source } = signupLanguage();
  return { preferredLanguage: language, preferredLanguageSource: source };
}
