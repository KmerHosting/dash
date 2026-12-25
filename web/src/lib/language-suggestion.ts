import { SUPPORTED_LOCALES, type KmerLocale } from "@/lib/locales";

// Languages to suggest from the visitor's country (Cloudflare CF-IPCountry).
// KEEP IN SYNC with `byCountry` in KmerHosting/website (web/src/lib/language-suggestion.ts):
// the website and the dashboard offer the same languages for the same country.
export const byCountry: Record<string, readonly string[]> = {
  IN: ["hi", "ta", "te", "bn", "mr", "gu", "pa"],
  BD: ["bn"], PK: ["ur"], IR: ["fa"], AF: ["fa"],
  FR: ["fr"], BE: ["fr", "nl"], CH: ["fr", "de", "it"], LU: ["fr", "de"], MC: ["fr"], CA: ["fr"],
  CM: ["fr"], CI: ["fr"], SN: ["fr"], CD: ["fr"], CG: ["fr"], GA: ["fr"], BJ: ["fr"], TG: ["fr"], BF: ["fr"], ML: ["fr"], NE: ["fr"], GN: ["fr"], TD: ["fr"], CF: ["fr"], MG: ["fr"], HT: ["fr"],
  ES: ["es"], MX: ["es"], AR: ["es"], CO: ["es"], CL: ["es"], PE: ["es"], VE: ["es"], EC: ["es"], GT: ["es"], BO: ["es"], DO: ["es"], UY: ["es"], PY: ["es"], CR: ["es"], PA: ["es"], SV: ["es"], HN: ["es"], NI: ["es"], CU: ["es"], GQ: ["es"],
  PT: ["pt"], BR: ["pt"], AO: ["pt"], MZ: ["pt"], CV: ["pt"],
  DE: ["de"], AT: ["de"], LI: ["de"],
  CN: ["zh-Hans"], SG: ["zh-Hans"], TW: ["zh-Hant"], HK: ["zh-Hant"], MO: ["zh-Hant"],
  SA: ["ar"], AE: ["ar"], EG: ["ar"], MA: ["ar", "fr"], DZ: ["ar", "fr"], TN: ["ar", "fr"], QA: ["ar"], KW: ["ar"], JO: ["ar"], LB: ["ar", "fr"], IQ: ["ar"], OM: ["ar"], BH: ["ar"], LY: ["ar"], SD: ["ar"], YE: ["ar"], SY: ["ar"],
  ID: ["id"], JP: ["ja"], RU: ["ru"], BY: ["ru"], KZ: ["ru"], KG: ["ru"], IT: ["it"], SM: ["it"], KR: ["ko"], TR: ["tr"], VN: ["vi"], NL: ["nl"], SR: ["nl"], PL: ["pl"],
};

// Same shared cookie as the website: once dismissed or chosen, the card stays hidden on both.
export const LANGUAGE_HINT_COOKIE = "kh_lang_hint";
const HINT_MAX_AGE = 15552000; // 6 months, like the website

export function suggestedLocales(country: string | null | undefined, current: KmerLocale): KmerLocale[] {
  const supported = new Set<string>(SUPPORTED_LOCALES);
  const list = byCountry[(country || "").toUpperCase()] ?? [];
  if (list.includes(current)) return [];
  return list.filter((code) => supported.has(code) && code !== current) as KmerLocale[];
}

// "This dashboard is also available in:" in the language of the dashboard being used.
const intro: Record<string, string> & { en: string } = {
  en: "This dashboard is also available in:",
  fr: "Ce tableau de bord existe aussi en :",
  es: "Este panel también está disponible en:",
  pt: "Este painel também está disponível em:",
  de: "Dieses Dashboard gibt es auch auf:",
  "zh-Hans": "本控制台还提供以下语言版本：",
  "zh-Hant": "本控制台還提供以下語言版本：",
  ar: "لوحة التحكم هذه متاحة أيضًا بهذه اللغات:",
  hi: "यह डैशबोर्ड इन भाषाओं में भी उपलब्ध है:",
  bn: "এই ড্যাশবোর্ডটি এই ভাষাগুলিতেও পাওয়া যায়:",
  id: "Dasbor ini juga tersedia dalam:",
  ja: "このダッシュボードは次の言語でもご利用いただけます：",
  ru: "Эта панель также доступна на языках:",
  it: "Questa dashboard è disponibile anche in:",
  ko: "이 대시보드는 다음 언어로도 제공됩니다:",
  tr: "Bu panel şu dillerde de var:",
  vi: "Bảng điều khiển này cũng có bằng:",
  ur: "یہ ڈیش بورڈ ان زبانوں میں بھی دستیاب ہے:",
  nl: "Dit dashboard is ook beschikbaar in:",
  pl: "Ten panel jest dostępny także w językach:",
  fa: "این داشبورد به این زبان‌ها هم در دسترس است:",
  ta: "இந்த டாஷ்போர்டு இந்த மொழிகளிலும் உள்ளது:",
  te: "ఈ డాష్‌బోర్డ్ ఈ భాషల్లో కూడా అందుబాటులో ఉంది:",
  mr: "हा डॅशबोर्ड या भाषांमध्येही उपलब्ध आहे:",
  gu: "આ ડેશબોર્ડ આ ભાષાઓમાં પણ ઉપલબ્ધ છે:",
  pa: "ਇਹ ਡੈਸ਼ਬੋਰਡ ਇਨ੍ਹਾਂ ਭਾਸ਼ਾਵਾਂ ਵਿੱਚ ਵੀ ਉਪਲਬਧ ਹੈ:",
};

export function languageSuggestionIntro(locale: KmerLocale) {
  return intro[locale] ?? intro.en;
}

function sharedDomain() {
  return window.location.hostname.endsWith("kmerhosting.com") ? ".kmerhosting.com" : undefined;
}

export function languageHintDismissed() {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((part) => part.trim() === `${LANGUAGE_HINT_COOKIE}=dismissed`);
}

export function dismissLanguageHint() {
  const domain = sharedDomain();
  document.cookie = `${LANGUAGE_HINT_COOKIE}=dismissed; Path=/; Max-Age=${HINT_MAX_AGE}; SameSite=Lax; Secure${domain ? `; Domain=${domain}` : ""}`;
}

/** Visitor country from the dashboard server (Cloudflare CF-IPCountry), or null. */
export async function fetchVisitorCountry(): Promise<string | null> {
  try {
    const response = await fetch("/geo.json", { cache: "no-store" });
    if (!response.ok) return null;
    const data = await response.json() as { country?: unknown };
    return typeof data.country === "string" && /^[A-Za-z]{2}$/.test(data.country) ? data.country.toUpperCase() : null;
  } catch {
    return null;
  }
}
