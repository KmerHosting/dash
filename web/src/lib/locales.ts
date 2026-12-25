// Language list of the dashboard. `@kmerhosting/i18n` (v0.4.0, repository archived) does not know
// Traditional Chinese, so this module adds `zh-Hant` (Taiwan, Hong Kong and Macau). Import from here,
// never from the package. KEEP IN SYNC with web/src/lib/locales.ts of KmerHosting/website.
import * as base from "@kmerhosting/i18n";
import type { CommonMessages } from "@kmerhosting/i18n";

export type KmerLocale = base.KmerLocale | "zh-Hant";

export const LOCALES: ReadonlyArray<{ code: KmerLocale; flag: string; label: string; nativeLabel: string }> = base.LOCALES.flatMap((entry) =>
  entry.code === "zh-Hans"
    ? [entry, { code: "zh-Hant" as const, flag: "🇹🇼", label: "Chinese Traditional", nativeLabel: "繁體中文" }]
    : [entry],
);

export const SUPPORTED_LOCALES: readonly KmerLocale[] = base.SUPPORTED_LOCALES.flatMap((code): KmerLocale[] =>
  code === "zh-Hans" ? [code, "zh-Hant"] : [code],
);

export const COMMON_MESSAGES: Record<KmerLocale, CommonMessages> = {
  ...base.COMMON_MESSAGES,
  "zh-Hant": { language: "語言", open: "開啟", close: "關閉", save: "儲存", cancel: "取消", loading: "載入中", signIn: "登入", createAccount: "建立帳戶", support: "支援", help: "說明", liveChat: "線上聊天", home: "首頁", services: "服務", products: "產品", contact: "聯絡我們" },
};

/** Chinese codes are matched here (region or script); every other language keeps the package rules. */
export function normalizeLocale(value: unknown): KmerLocale | null {
  const code = String(value || "").trim().toLowerCase().replaceAll("_", "-");
  if (/^zh-(hant|tw|hk|mo)(-|$)/.test(code)) return "zh-Hant";
  if (/^zh-(hans|cn|sg)(-|$)/.test(code)) return "zh-Hans";
  return base.normalizeLocale(value);
}

export function isRtl(locale: unknown) {
  return normalizeLocale(locale) === "zh-Hant" ? false : base.isRtl(locale);
}

export function localeCookie(locale: KmerLocale, domain?: string) {
  // The package only writes the code it is given; its type does not list zh-Hant.
  return base.localeCookie(locale as base.KmerLocale, domain);
}
