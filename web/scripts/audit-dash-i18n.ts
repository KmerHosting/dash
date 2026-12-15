// Ported from scripts/audit-dash-i18n.mjs of KmerHosting/dash.
import { Violations, read } from './audit-lib';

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

v.finish('Dash i18n audit failed', `Dash navigation/page catalog covers ${locales.length} locales with English fallback.`);
