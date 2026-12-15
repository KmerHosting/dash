// Ported from scripts/audit-dash-i18n.mjs of KmerHosting/dash.
import { readdirSync } from 'node:fs';
import { SUPPORTED_LOCALES } from '@kmerhosting/i18n';
import { Violations, collect, read } from './audit-lib';
import { AUTH_EXTRA_COPY } from '../src/lib/auth-extra-i18n';

const source = read('src/lib/dash-i18n.ts');
const locales = ['en', 'fr', 'es', 'pt', 'de', 'zh-Hans', 'ar', 'hi', 'bn', 'id', 'ja', 'ru', 'it', 'ko', 'tr', 'vi', 'ur', 'nl', 'pl', 'fa'];
const v = new Violations();
const missing = locales.filter((locale) => locale !== 'en' && !new RegExp(`(^|\\n)\\s*${locale === 'zh-Hans' ? '"zh-Hans"' : locale}: \\{ navigation:`).test(source));
if (missing.length) v.push(`Dash navigation/page catalog is missing locales: ${missing.join(', ')}`);
v.requireText(source, 'COMPLETE_DASH[locale] || COMPLETE_DASH.en', 'Dash i18n must keep English as the final fallback.');

const authScreen = read('src/components/auth-screen.tsx');
const apiKeyAction = read('src/components/api-key-copy-action.tsx');
const dashApp = read('src/components/dash-app.tsx');
const accountCopy = read('src/lib/account-i18n.ts');
const kvmCopy = read('src/lib/kvm-i18n.ts');
for (const [file, expected] of [
  [authScreen, 'authLocaleCopy().legalAcceptTerms'],
  [apiKeyAction, 'ui().copyApiKey'],
  [dashApp, 'ui().notificationEmpty'],
  [source, 'rechargeGatewayHelp: "Choisissez le prestataire de paiement'],
  [accountCopy, 'ACCOUNT_COPY_FIXES'],
  [kvmCopy, 'KVM_COPY_FIXES'],
] as const) {
  v.requireText(file, expected, `Dash i18n regression coverage is incomplete: ${expected}`);
}

// Every supported locale has every short auth text (recovery states, field placeholders).
const extraKeys = Object.keys(AUTH_EXTRA_COPY.en);
for (const locale of SUPPORTED_LOCALES) {
  const entry = (AUTH_EXTRA_COPY as Record<string, Record<string, string> | undefined>)[locale];
  if (!entry) { v.push(`auth-extra-i18n.ts has no ${locale} entry.`); continue; }
  for (const key of extraKeys) if (!entry[key]?.trim()) v.push(`auth-extra-i18n.ts ${locale} is missing ${key}.`);
}

// tr("English text") keys: every locale table under src/lib/i18n/ui must have each key. The keys that
// were already missing when this check was added are listed in scripts/i18n-missing-baseline.json and
// fall back to English; any other missing key fails. Shrink the baseline as tables are completed.
const trKeys = new Set<string>();
for (const file of collect('src').filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))) {
  for (const match of read(file).matchAll(/\btr\(\s*"((?:[^"\\]|\\.)*)"/g)) trKeys.add(JSON.parse(`"${match[1]}"`));
}
const baseline = JSON.parse(read('scripts/i18n-missing-baseline.json')) as Record<string, string[]>;
const tableFiles = readdirSync('src/lib/i18n/ui').filter((name) => name.endsWith('.json'));
for (const locale of SUPPORTED_LOCALES.filter((code) => code !== 'en')) {
  if (!tableFiles.includes(`${locale}.json`)) { v.push(`src/lib/i18n/ui/${locale}.json is missing.`); continue; }
  const table = JSON.parse(read(`src/lib/i18n/ui/${locale}.json`)) as Record<string, string>;
  const allowed = new Set(baseline[locale] ?? []);
  for (const key of trKeys) {
    if (!(key in table) && !allowed.has(key)) v.push(`src/lib/i18n/ui/${locale}.json has no translation for tr(${JSON.stringify(key)}).`);
  }
}

v.finish('Dash i18n audit failed', `Dash navigation/page catalog covers ${locales.length} locales with English fallback.`);
