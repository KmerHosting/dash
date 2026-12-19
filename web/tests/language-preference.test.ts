import { describe, expect, it } from "vitest";
import { cookieLocaleToKeep, localeFromBrowser, localeFromCookie, normalizeLanguageSource } from "@/lib/language-preference";
import { languageSuggestionIntro, suggestedLocales } from "@/lib/language-suggestion";

describe("language preference at sign-up", () => {
  it("reads a supported kh_locale cookie", () => {
    expect(localeFromCookie("a=1; kh_locale=fr; b=2")).toBe("fr");
    expect(localeFromCookie("kh_locale=zh-Hans")).toBe("zh-Hans");
    expect(localeFromCookie("kh_locale=xx")).toBeNull();
    expect(localeFromCookie("a=1")).toBeNull();
    expect(localeFromCookie("kh_locale=%E0%A4")).toBeNull();
  });

  it("takes the first supported browser language", () => {
    expect(localeFromBrowser(["xx-YY", "fr-CM", "en"])).toBe("fr");
    expect(localeFromBrowser(["xx"])).toBeNull();
    expect(localeFromBrowser([])).toBeNull();
  });

  it("keeps the cookie language only while the language was never chosen", () => {
    expect(cookieLocaleToKeep("en", "default", "fr")).toBe("fr");
    expect(cookieLocaleToKeep("en", "default", "en")).toBeNull();
    expect(cookieLocaleToKeep("en", "default", null)).toBeNull();
    expect(cookieLocaleToKeep("en", "user", "fr")).toBeNull();
    expect(cookieLocaleToKeep("en", "detected", "fr")).toBeNull();
    // The backend does not report a source yet: nothing changes.
    expect(cookieLocaleToKeep("en", undefined, "fr")).toBeNull();
  });

  it("validates the source", () => {
    expect(normalizeLanguageSource("user")).toBe("user");
    expect(normalizeLanguageSource("other")).toBeUndefined();
    expect(normalizeLanguageSource(undefined)).toBeUndefined();
  });
});

describe("language suggestion", () => {
  it("offers French to an English dashboard in Cameroon", () => {
    expect(suggestedLocales("CM", "en")).toEqual(["fr"]);
    expect(suggestedLocales("cm", "en")).toEqual(["fr"]);
  });

  it("offers nothing when the dashboard already uses a language of the country", () => {
    expect(suggestedLocales("CM", "fr")).toEqual([]);
    expect(suggestedLocales("BE", "nl")).toEqual([]);
    expect(suggestedLocales("ZZ", "en")).toEqual([]);
    expect(suggestedLocales(null, "en")).toEqual([]);
  });

  it("writes the intro for the dashboard", () => {
    expect(languageSuggestionIntro("en")).toBe("This dashboard is also available in:");
    expect(languageSuggestionIntro("fr")).toContain("tableau de bord");
  });
});
