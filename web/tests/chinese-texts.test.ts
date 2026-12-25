import { expect, it } from "vitest";
import { LOCALES, SUPPORTED_LOCALES, isRtl, localeCookie } from "@/lib/locales";
import { chineseCopy, setUiLocale, translateFor } from "@/lib/ui-i18n";

const modules = import.meta.glob(["../src/lib/*-i18n.ts", "../src/lib/*copy.ts", "../src/lib/status-support.ts"], { eager: true }) as Record<string, Record<string, unknown>>;

function flatten(value: unknown, path = "", out: Record<string, string> = {}) {
  if (typeof value === "string") out[path] = value;
  else if (value && typeof value === "object") for (const [key, entry] of Object.entries(value)) flatten(entry, `${path}/${key}`, out);
  return out;
}

// Brand, product and technical names that stay in English.
const NAMES = /KmerHosting|WhatsApp|Stripe 2|Stripe|SasPay|GitHub|Visa|Mastercard|Apple Pay|Google Pay|Google|VPS|LXC|KVM|DNS|HTTPS|TTL|PayPal|Mobile Money|Runverse|Reseller Hosting DirectAdmin|Reseller VPS Server|support@kmerhosting\.com|snapshot|vCPU|GB NVMe|\{+\w+\}+/gi;

it("lists Traditional Chinese right after Simplified Chinese", () => {
  expect(LOCALES).toHaveLength(26);
  expect(LOCALES.map((item) => item.code)).toEqual(SUPPORTED_LOCALES);
  expect(SUPPORTED_LOCALES[SUPPORTED_LOCALES.indexOf("zh-Hans") + 1]).toBe("zh-Hant");
  expect(isRtl("zh-Hant")).toBe(false);
  expect(localeCookie("zh-Hant", ".kmerhosting.com")).toBe("kh_locale=zh-Hant; Path=/; Max-Age=31536000; SameSite=Lax; Secure; Domain=.kmerhosting.com");
});

it("leaves no English text in the Chinese copy tables", async () => {
  for (const locale of ["zh-Hans", "zh-Hant"] as const) {
    await expect.poll(() => translateFor(locale, "Home"), { timeout: 5000 }).not.toBe("Home");
    const left: string[] = [];
    for (const table of Object.values(modules)) {
      for (const [name, copy] of Object.entries(table)) {
        if (typeof copy !== "function" || !/copy$/i.test(name) || /^current/.test(name)) continue;
        const read = copy as (code: string) => unknown;
        const english = flatten(read("en"));
        for (const [key, text] of Object.entries(flatten(read(locale)))) {
          if (text === english[key] && /[a-z]{3}/i.test(text.replace(NAMES, ""))) left.push(`${name}${key}: ${text}`);
        }
      }
    }
    expect(left).toEqual([]);
  }
});

it("translates English-only copy for Chinese and leaves the other languages as they were", async () => {
  setUiLocale("zh-Hant");
  await expect.poll(() => chineseCopy("Refund requests")).toBe("退款申請");
  setUiLocale("de");
  expect(chineseCopy("Refund requests")).toBe("Refund requests");
});
