import { expect, it } from "vitest";
import { LOCALES, SUPPORTED_LOCALES, isRtl, localeCookie } from "@/lib/locales";
import { translateFor } from "@/lib/ui-i18n";

const modules = import.meta.glob(["../src/lib/*-i18n.ts", "../src/lib/*copy.ts", "../src/lib/status-support.ts"], { eager: true }) as Record<string, Record<string, unknown>>;

function flatten(value: unknown, path = "", out: Record<string, string> = {}) {
  if (typeof value === "string") out[path] = value;
  else if (value && typeof value === "object") for (const [key, entry] of Object.entries(value)) flatten(entry, `${path}/${key}`, out);
  return out;
}

// Brand, product and technical names that stay in English.
const NAMES = /OAuth 2\.1 with PKCE|Orange Money|MTN MoMo|Email Hosting|LXC VPS Hosting|GB NVMe|\bRAM\b|\b[MG]B\b|KmerHosting|WhatsApp|Stripe 2|Stripe|SasPay|GitHub|Visa|Mastercard|Apple Pay|Google Pay|Google|VPS|LXC|KVM|DNS|HTTPS|TTL|PayPal|Mobile Money|Runverse|Reseller Hosting DirectAdmin|Reseller VPS Server|support@kmerhosting\.com|snapshot|vCPU|GB NVMe|\{+\w+\}+/gi;

it("lists Traditional Chinese right after Simplified Chinese", () => {
  expect(LOCALES).toHaveLength(26);
  expect(LOCALES.map((item) => item.code)).toEqual(SUPPORTED_LOCALES);
  expect(SUPPORTED_LOCALES[SUPPORTED_LOCALES.indexOf("zh-Hans") + 1]).toBe("zh-Hant");
  expect(isRtl("zh-Hant")).toBe(false);
  expect(localeCookie("zh-Hant", ".kmerhosting.com")).toBe("kh_locale=zh-Hant; Path=/; Max-Age=31536000; SameSite=Lax; Secure; Domain=.kmerhosting.com");
});

// Short words such as "Plan" or "Status" are the same in many languages that use the Latin alphabet,
// so there only a text of three words or more counts as English.
const LATIN = ["fr", "es", "pt", "de", "id", "it", "tr", "vi", "nl", "pl"];

it.each(SUPPORTED_LOCALES.filter((code) => code !== "en"))("leaves no English text in the %s copy tables", async (locale) => {
  await expect.poll(() => translateFor(locale, "Your requests"), { timeout: 5000 }).not.toBe("Your requests");
  const left: string[] = [];
  for (const table of Object.values(modules)) {
    for (const [name, copy] of Object.entries(table)) {
      if (typeof copy !== "function" || !/copy$/i.test(name) || /^current/.test(name)) continue;
      const read = copy as (code: string) => unknown;
      const english = flatten(read("en"));
      for (const [key, text] of Object.entries(flatten(read(locale)))) {
        const words = text.replace(NAMES, "").match(LATIN.includes(locale) ? /[a-z]{2,}/gi : /[a-z]{3,}/gi)?.length ?? 0;
        if (text === english[key] && words >= (LATIN.includes(locale) ? 3 : 1)) left.push(`${name}${key}: ${text}`);
      }
    }
  }
  expect([...new Set(left)]).toEqual([]);
});

it("keeps snapshot in English in every language", () => {
  const translated = /instantánea|instantâneo|istantanea|migawk|anlık görüntü|снимок|снимк|снапшот|快照|スナップショット|스냅샷|لقطة/i;
  const tables = import.meta.glob("../src/lib/i18n/ui/*.json", { eager: true }) as Record<string, { default: Record<string, string> }>;
  const left = Object.values(tables).flatMap((table) => Object.entries(table.default)).filter(([key, text]) => /snapshot/i.test(key) && translated.test(text));
  expect(left).toEqual([]);
});
