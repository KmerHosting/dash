import { describe, expect, it } from "vitest";
import { localeFromBrowser, localeFromCookie, normalizeLanguageSource, syncLanguage } from "@/lib/language-preference";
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

  it("tells Traditional from Simplified Chinese", () => {
    for (const code of ["zh-TW", "zh-HK", "zh-MO", "zh-Hant", "zh-Hant-HK", "zh_TW"]) expect(localeFromBrowser([code])).toBe("zh-Hant");
    for (const code of ["zh", "zh-CN", "zh-SG", "zh-Hans", "zh-Hans-SG", "zh_CN"]) expect(localeFromBrowser([code])).toBe("zh-Hans");
    expect(localeFromCookie("kh_locale=zh-Hant")).toBe("zh-Hant");
  });

  it("validates the source", () => {
    expect(normalizeLanguageSource("user")).toBe("user");
    expect(normalizeLanguageSource("other")).toBeUndefined();
    expect(normalizeLanguageSource(undefined)).toBeUndefined();
  });
});

describe("last language choice wins", () => {
  const sync = (over: Partial<Parameters<typeof syncLanguage>[0]>) =>
    syncLanguage({ profileLanguage: "en", source: "user", cookie: "zh-Hant", lastSynced: "en", impersonating: false, ...over });
  const profileWins = { locale: "en", writeCookie: true, synced: true };

  it("follows the profile when both agree", () => {
    expect(sync({ profileLanguage: "zh-Hant", lastSynced: null })).toEqual({ locale: "zh-Hant", synced: true });
  });

  it("writes the cookie from a chosen or detected profile, not from the default English", () => {
    expect(sync({ cookie: null })).toEqual(profileWins);
    expect(sync({ cookie: null, source: "detected" })).toEqual(profileWins);
    expect(sync({ cookie: null, source: "default" })).toEqual({ locale: "en" });
  });

  it("saves the cookie over a language that was never chosen", () => {
    for (const lastSynced of ["en", "fr", null, undefined] as const) {
      expect(sync({ source: "default", lastSynced })).toEqual({ locale: "zh-Hant", save: "detected" });
    }
  });

  it("saves a later choice made in this browser", () => {
    expect(sync({})).toEqual({ locale: "zh-Hant", save: "user" });
    expect(sync({ source: "detected" })).toEqual({ locale: "zh-Hant", save: "detected" });
    expect(sync({ source: "detected", lastSynced: null })).toEqual({ locale: "zh-Hant", save: "detected" });
  });

  it("keeps the profile on a new device, after a change elsewhere and with blocked storage", () => {
    expect(sync({ lastSynced: null })).toEqual(profileWins);
    expect(sync({ lastSynced: "fr" })).toEqual(profileWins);
    expect(sync({ lastSynced: undefined })).toEqual(profileWins);
    expect(sync({ source: "detected", lastSynced: "fr" })).toEqual(profileWins);
    expect(sync({ source: "detected", lastSynced: undefined })).toEqual(profileWins);
  });

  it("settles after one save: two devices never flip the language back and forth", () => {
    // Device A saved zh-Hant. Device B last synced en and still has the en cookie.
    expect(sync({ profileLanguage: "zh-Hant", source: "detected", cookie: "en", lastSynced: "en" })).toEqual({ locale: "zh-Hant", writeCookie: true, synced: true });
  });

  it("never writes anything for an administrator view or without a source", () => {
    expect(sync({ impersonating: true, source: "default" })).toEqual({ locale: "en" });
    expect(sync({ source: undefined })).toEqual({ locale: "en" });
  });
});

describe("language suggestion", () => {
  it("offers Traditional Chinese in Taiwan, Hong Kong and Macau, Simplified in China and Singapore", () => {
    for (const country of ["TW", "HK", "MO"]) expect(suggestedLocales(country, "en")).toEqual(["zh-Hant"]);
    for (const country of ["CN", "SG"]) expect(suggestedLocales(country, "en")).toEqual(["zh-Hans"]);
  });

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
