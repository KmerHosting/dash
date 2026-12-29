// Product rules the dashboard must keep: navigation, pricing hand-offs, wording, notifications,
// debt summary. Visual rules live in scripts/audit-design.ts.
// Ported from scripts/audit-dash-rules.mjs of KmerHosting/dash (JSX now uses `class`, signals are
// called, the root layout is src/app/app.tsx and the global styles live in src/styles/).
import { extname } from 'node:path';
import { Violations, collect, read, readSupabase, skippedBackendNote, supabaseDir } from './audit-lib';

const files = collect('src').filter((file) => ['.tsx', '.ts', '.scss'].includes(extname(file)));
const sources: Record<string, string> = Object.fromEntries(files.map((file) => [file, read(file)]));
const styles = sources['src/styles/globals.scss'] || '';
const layout = sources['src/app/app.tsx'] || '';
const dash = sources['src/components/dash-app.tsx'] || '';
const pricing = sources['src/components/pricing-workspace.tsx'] || '';
const serviceWorkspaces = sources['src/components/service-workspaces.tsx'] || '';
const dashI18n = sources['src/lib/dash-i18n.ts'] || '';
const auth = sources['src/components/auth-screen.tsx'] || '';
const creditDebt = sources['src/components/credit-debt-summary.tsx'] || '';
const domainActivity = sources['src/components/domain-activity.tsx'] || '';
const accountActivity = sources['src/components/account-activity.tsx'] || '';
const dashAuthApi = sources['src/lib/dash-auth-api.ts'] || '';
const promoField = sources['src/components/promo-code-field.tsx'] || '';
const pkg = JSON.parse(read('package.json')) as { version?: string };
const v = new Violations();

if (!/^\d+\.\d+\.\d+([.-][0-9A-Za-z.-]+)?$/.test(pkg.version || '')) v.push('Dash package version must be valid semantic versioning.');

v.requireText(layout, '<CreditDebtSummary />', 'Root layout must mount the compact account debt summary.');
v.requireText(auth, '<nav class="account-auth-switcher"', 'Authentication must expose a clearly labeled navigation region.');
v.requireText(auth, '{ target: "login", href: "/login/", label: __dashCopy().copy.signIn }', 'Authentication must expose both login and registration routes.');
v.requireText(auth, '{ target: "register", href: "/register/", label: __dashCopy().copy.createAccount }', 'Authentication must list sign in first and create account second on both pages.');
v.requireText(auth, 'onClick={switchAuthMode}', 'Authentication navigation must preserve the requested return context.');
v.requireText(auth, 'class="account-auth-provider-button"', 'Social auth buttons must use the neutral provider treatment.');
v.requireText(auth, 'class="account-auth-options-row"', 'Login must keep Remember me and Forgot password on one utility row.');
v.requireText(auth, '© {copyrightYear} KmerHosting', 'Authentication footer must use the current-year KmerHosting copyright label.');
v.requireText(auth, 'class="account-auth-mobile-heading"', 'Authentication must preserve page context below the compact mobile brand strip.');
v.requireText(dash, '`account-service:${item.id}`', 'Account service cards must preserve the selected service id when opening details.');
v.requireText(dash, 'view.startsWith("account-service:")', 'Dash must render account-specific service detail views instead of leaving dynamic service views blank.');
v.requireText(dash, '{ id: "services", label: "My services"', 'Dash service navigation must expose My services.');
v.requireText(dash, '{ id: "domains", label: "Domains"', 'Dash service navigation must expose Domains.');
v.requireText(dash, '{ id: "email-hosting", label: "Email Hosting"', 'Dash service navigation must expose Email Hosting.');
v.requireText(dash, '{ id: "shared-cpanel", label: "Shared Hosting (cPanel)"', 'Dash service navigation must expose Shared Hosting (cPanel).');
v.requireText(dash, '{ id: "shared-directadmin", label: "Shared Hosting (DirectAdmin)"', 'Dash service navigation must expose Shared Hosting (DirectAdmin).');
v.requireText(dash, '{ id: "free-hosting", label: "Free Shared Hosting"', 'Dash service navigation must expose Free Shared Hosting.');
v.requirePattern(dash, /\{ key: "free", label: "Free services"[^\]]*id: "free-hosting"[^\]]*id: "free-vps"[^\]]*id: "instant-deploy", label: "Instant deploy"/, 'Free services must list Free Shared Hosting, Free VPS Server and Instant deploy in that order.');
v.requireText(dash, '{ key: "hosting", label: "Web Hosting",', 'Dash must group hosting stacks in the Web Hosting sidebar group.');
v.requireText(dash, '{ key: "billing", label: "Billing",', 'Dash must expose the Billing sidebar group.');
v.requireText(dash, '{ key: "account", label: "Account",', 'Dash must expose the Account sidebar group.');
v.requireText(dash, '{ key: "support", label: "Support",', 'Dash must expose the Support sidebar group.');
v.requireText(dash, '{ id: "pricing", label: "Pricing"', 'Billing navigation must expose a single Pricing entry.');
v.requireText(dash, 'view().startsWith("pricing")', 'Dash must render the central Pricing workspace.');
v.requireText(pricing, 'dashPricing<PricingCatalog>()', 'Pricing must use the central live pricing API.');
v.requireText(pricing, '/shared-hosting/?plan=', 'Shared Hosting pricing must hand off directly to central checkout.');
v.requireText(pricing, '/email-hosting/?plan=', 'Email Hosting pricing must hand off directly to central checkout.');
v.requireText(pricing, '/domains/?mode=registration', 'Domain pricing must hand off directly to central domain ordering.');
v.requireText(pricing, 'onOpenCatalogItem("lxc")', 'LXC pricing must route through the central service catalog.');
v.requireText(serviceWorkspaces, 'name="bulk" text={tr("Bulk search")}', 'Domains workspace must expose bulk search.');
v.requireText(serviceWorkspaces, '{ domains }', 'Domains workspace bulk search must submit the domain list to the product gateway.');
v.requireText(serviceWorkspaces, 'parseDomainSearchInput', 'Domains workspace must normalize and cap bulk-search input.');
v.requireText(serviceWorkspaces, 'export function FreeHostingQuickStart', 'Free Hosting must keep a focused claim-status and quick-start workspace.');
v.requireText(serviceWorkspaces, 'Usage, login activity, reactivation and all real service controls remain in Shared Hosting.', 'Free Hosting quick start must keep real management in Shared Hosting.');
v.requireText(serviceWorkspaces, '<DomainActivity />', 'Domains workspace must show orders, invoices and notifications.');
v.requireText(domainActivity, 'tr("Orders and invoices")', 'Domain activity must offer the Orders and invoices view.');
v.requireText(dash, '<AccountActivity active={accountTab() === ACCOUNT_TAB.security} />', 'The account security area must show Account activity.');
v.requireText(accountActivity, '"/account/activity"', 'Account activity must read the customer-only /account/activity route.');
v.requireText(pricing, '/service-logos/directadmin.svg', 'DirectAdmin pricing must use the DirectAdmin logo.');
v.requireText(pricing, '/service-logos/cpanel.svg', 'cPanel pricing must use the cPanel logo.');
v.requireText(styles, '.pricing-workspace', 'Pricing workspace styles are missing.');
v.requireText(styles, '.pricing-logo', 'Pricing brand-logo styles are missing.');
v.requireText(dash, 'copy.navigation[navigationKey] || tr(item.label)', 'Dash sidebar labels must fall back to their static label when a locale snapshot is missing a key.');
v.forbidText(dash, '{ id: "availability", label: "Availability"', 'The Availability page was removed from the Dash navigation.');
v.requireText(dash, 'class="dash-sidenav-item"', 'Nested dash sidebar items must render icons.');
v.requireText(dash, 'iconSrc: "/developer-tools/mcp.svg"', 'Developer tools sidebar item must use the MCP icon.');
v.requireText(dash, 'class="support-quick-action__label"', 'Quick Actions entries must render contextual icons.');
v.requireText(dash, 'function DeveloperToolsCatalog(', 'Developer tools must use the dedicated card layout.');
v.requireText(dash, 'DeveloperToolLogos itemId={item.id}', 'Developer tool cards and dialogs must expose ecosystem logos.');
v.requireText(dashI18n, 'currentlyAvailable: "Currently Available"', 'Dash availability label must use Currently Available.');
v.requireText(dashI18n, 'outOfStock: "Out Of Stock"', 'Dash out-of-stock label must use Out Of Stock.');
v.requireText(dash, 'src: "/developer-tools/claude.svg"', 'MCP must show Claude as a compatible client.');
v.requireText(dash, '{ src: "/developer-tools/openai.svg", label: "ChatGPT", mono: true }', 'MCP must show the monochrome ChatGPT/OpenAI mark as a compatible client.');
v.requireText(dash, 'src: "/developer-tools/gemini.svg"', 'MCP must show Gemini as a compatible client.');
v.requireText(dash, '{ src: "/developer-tools/cursor.svg", label: "Cursor", mono: true }', 'MCP must show Cursor as a compatible client.');
v.requireText(dash, '{ src: "/developer-tools/mcp.svg", label: "Others", mono: true }', 'MCP must end compatible client lists with an Others option.');
v.requireText(styles, '.developer-tool-card', 'Developer tool card styles are missing.');
v.requireText(styles, '.portal-item-modal__developer-summary', 'Developer tool modal summary styles are missing.');
v.requireText(styles, '.dash-sidenav-item', 'Sidebar item icon styles are missing.');
v.requireText(styles, '.support-quick-action__label', 'Quick Actions icon styles are missing.');
v.requirePattern(
  dash,
  /label: "Home"[\s\S]*label: "Servers"[\s\S]*label: "Web Hosting"[\s\S]*label: "Databases"[\s\S]*label: "Domains and Email"[\s\S]*label: "Billing"[\s\S]*label: "Earn"[\s\S]*label: "Account"[\s\S]*label: "Developers"[\s\S]*label: "Support"/,
  'Dash sidebar must keep Home, Servers, Web Hosting, Databases, Domains and Email, Billing, Earn, Account, Developers and Support in that order.',
);
v.requireText(dash, '"/account/notifications/mark-read"', 'Notifications must support marking one item as read.');
// Icon-only buttons count too: their iconDescription is the label and the hover tooltip.
v.requirePattern(dash, />Mark as read<\/Button>|\{ui\(\)\.markRead\}<\/Button>|iconDescription=\{ui\(\)\.markRead\}/, 'Notification surfaces must expose a per-item Mark as read action.');
v.requireText(creditDebt, 'class="credit-debt-summary"', 'Account credit must expose the compact debt summary.');

for (const coloredLogo of [
  '{ src: "/developer-tools/claude.svg", label: "Claude" }',
  '{ src: "/developer-tools/gemini.svg", label: "Gemini" }',
  '{ src: "/developer-tools/bun.svg", label: "Bun" }',
]) {
  v.requireText(dash, coloredLogo, 'Claude, Gemini and Bun must keep their colored brand assets.');
}

if (dashI18n.includes('Capacity watch') || dash.includes('capacityWatch')) v.push('Legacy Capacity watch wording must not return.');
if (dashI18n.includes('Available today') || dash.includes('availableToday')) v.push('Legacy Available today wording must not return.');
if (dash.includes('<SideNavMenu renderIcon=') || dash.includes('<SideNavMenu icon=')) v.push('Sidebar group titles must stay text-only.');
if (auth.includes('<Header') || auth.includes('<HeaderName') || auth.includes('<SkipToContent')) v.push('Authentication pages must not render the redundant dash header bar.');
if (dash.includes('update button') || /update\s+dash/i.test(dash)) v.push('The dash must not expose an in-app update action.');

// Promo codes and error messages: one short message per case, no long support tail.
for (const [source, expected, where] of [
  [dashAuthApi, 'promo_code_invalid: "This promo code is invalid."', 'dash-auth-api promo messages'],
  [dashAuthApi, 'promo_code_expired: "This promo code has expired."', 'dash-auth-api promo messages'],
  [dashAuthApi, 'promoMessage ? tr(promoMessage) : needsSupportGuidance(code, status) ? withDashSupportGuidance(message) : message', 'DashAuthError: support line only for unexplained failures'],
  [dashAuthApi, 'dashSupportGuidance = "Try again. If it keeps happening, contact support@kmerhosting.com."', 'short support line'],
  [dashAuthApi, 'promo_code_not_started: "This promo code is not active yet."', 'dash-auth-api promo messages'],
  [dashAuthApi, 'promo_code_already_used: "You have already used this promo code."', 'dash-auth-api promo messages'],
  [promoField, 'tr("Apply")', 'translated Apply button'],
  [promoField, 'promo-code-field__row', 'Apply button on the input line'],
] as const) {
  v.requireText(source, expected, `Promo code rule missing (${where}): ${expected}`);
}
if (/promo code[^"\n]*No charge was made|promo code is not valid for/i.test(promoField)) {
  v.push('promo-code-field: promo code messages must stay short ("This promo code is invalid.").');
}

// The same rules on the Edge Functions, in KmerHosting/kmerhosting-supabase.
const supabase = supabaseDir();
if (supabase) {
  const dashAuthV2 = readSupabase(supabase, 'functions/dashboard-auth-v2/index.ts');
  const gateway = readSupabase(supabase, 'functions/dashboard-product-gateway/index.ts');
  const authFunction = readSupabase(supabase, 'functions/dashboard-auth/index.ts');
  v.requireText(gateway, '/^\\/invoices$/', 'The product gateway must allow the Domain invoices list.');
  v.requireText(gateway, '/^\\/notifications$/', 'The product gateway must allow the Domain notifications list.');
  if (/\|restore\)/.test(gateway)) v.push('The product gateway must not allow the unsupported domain restore operation.');
  v.requireText(authFunction, 'path === "/account/activity"', 'dashboard-auth must expose /account/activity.');
  for (const route of ['/admin/audit', '/admin/failed-payments', '/admin/account-deletions']) v.requireText(authFunction, `path === "${route}"`, `dashboard-auth must expose ${route}.`);
  v.requireText(dashAuthV2, 'path === "/account/notifications/mark-read"', 'Dash auth v2 must expose the single-notification mark-read endpoint.');
  v.requireText(dashAuthV2, 'path === "/account/summary"', 'Dash auth v2 must enrich account summaries.');
  v.requireText(dashAuthV2, 'from("dashboard_user_debts")', 'Dash auth v2 must read the persisted user debt balance.');
  for (const [source, expected, where] of [
    [gateway, 'message: "This promo code is invalid."', 'product gateway promo messages'],
    [gateway, 'message: "This promo code has expired."', 'product gateway promo messages'],
    [gateway, 'code: "promo_code_not_started", message: "This promo code is not active yet."', 'product gateway promo messages'],
    [authFunction, '"promo_code_not_started", "This promo code is not active yet."', 'promo quote messages'],
    [gateway, 'promoDiscountMicros(payload.promoCode, "domain", requiredMicros, centralUserId, 12)', 'credit shortfall after a promo discount'],
    [gateway, 'code: "promo_code_already_used", message: "You have already used this promo code."', 'product gateway promo messages'],
    [authFunction, '"promo_code_already_used", "You have already used this promo code."', 'promo quote messages'],
    [authFunction, 'db.rpc("promo_discount_micros_for_order"', 'promo quote checks one use per account'],
    [authFunction, '"promo_code_invalid", "This promo code is invalid."', 'promo quote messages'],
    [authFunction, '"promo_code_expired", "This promo code has expired."', 'promo quote messages'],
  ] as const) {
    v.requireText(source, expected, `Promo code rule missing (${where}): ${expected}`);
  }
  for (const [name, source] of [['dashboard-auth', authFunction], ['dashboard-product-gateway', gateway]] as const) {
    if (/promo code[^"\n]*No charge was made|promo code is not valid for/i.test(source)) v.push(`${name}: promo code messages must stay short ("This promo code is invalid.").`);
  }
} else {
  skippedBackendNote('Dash product rules');
}

v.finish('Dash product rules audit failed', `Dash product rules audit passed across ${files.length} source files.`);
