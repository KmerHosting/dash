// API-key and OAuth scopes: the dashboard must offer exactly the scopes the backend accepts, and
// flag the same dangerous ones. Ported from scripts/audit-api-key-security.mjs of KmerHosting/dash.
// Without the backend (DASH_SUPABASE_DIR), the dashboard's API-key and OAuth lists are compared with
// each other (the backend keeps both identical) and the dashboard's IPv4 check is tested.
import { Violations, read, readSupabase, skippedBackendNote, supabaseDir } from './audit-lib';

const dash = read('src/components/dash-app.tsx');
const oauthDash = read('src/components/mcp-oauth-authorize.tsx');

function section(source: string, start: string, end: string) {
  const startAt = source.indexOf(start);
  const endAt = source.indexOf(end, startAt + start.length);
  if (startAt < 0 || endAt < 0) throw new Error(`Unable to inspect ${start}.`);
  return source.slice(startAt, endAt);
}

function scopes(source: string) {
  return new Set([...source.matchAll(/"([a-z]+(?::[a-z-]+)+)"/g)].map((match) => match[1]));
}

function difference(left: Set<string>, right: Set<string>) {
  return [...left].filter((value) => !right.has(value)).sort();
}

const v = new Violations();

function compare(label: string, left: Set<string>, right: Set<string>, leftName: string, rightName: string) {
  const missingRight = difference(left, right);
  const missingLeft = difference(right, left);
  if (missingRight.length) v.push(`${label}s missing from ${rightName}: ${missingRight.join(', ')}`);
  if (missingLeft.length) v.push(`${label}s missing from ${leftName}: ${missingLeft.join(', ')}`);
}

function checkIpv4(name: string, ipv4: RegExp) {
  for (const valid of ['1.1.1.1', '10.0.0.1', '173.212.255.34', '192.168.1.200', '255.255.255.255']) {
    if (!ipv4.test(valid)) v.push(`${name} IPv4 validator rejects valid address ${valid}.`);
  }
  for (const invalid of ['', '1.2.3', '1.2.3.4:443', '1.2.3.256', '2001:db8::1', '1.2.3.4/32']) {
    if (ipv4.test(invalid)) v.push(`${name} IPv4 validator accepts invalid address ${invalid || '<empty>'}.`);
  }
}

const uiScopes = scopes(section(dash, 'const apiKeyScopeOptions', 'const dangerousApiKeyScopes'));
const uiDangerousScopes = scopes(section(dash, 'const dangerousApiKeyScopes', 'const apiKeyIpv4Pattern'));
const oauthUiScopes = scopes(section(oauthDash, 'const scopeDefinitions', 'const dangerousOAuthScopes'));
const oauthUiDangerousScopes = scopes(section(oauthDash, 'const dangerousOAuthScopes', 'const groupOrder'));

compare('API-key/OAuth scope', uiScopes, oauthUiScopes, 'API keys', 'OAuth consent');
compare('API-key/OAuth dangerous scope', uiDangerousScopes, oauthUiDangerousScopes, 'API keys', 'OAuth consent');

const uiIpv4 = /const apiKeyIpv4Pattern = \/(.+)\/;/.exec(dash)?.[1];
if (!uiIpv4) v.push('Unable to inspect the dashboard IPv4 validator.');
else checkIpv4('Dashboard', new RegExp(uiIpv4));

const supabase = supabaseDir();
if (supabase) {
  const backend = readSupabase(supabase, 'functions/dashboard-auth/index.ts');
  const oauthBackend = readSupabase(supabase, 'functions/dashboard-mcp-oauth/index.ts');
  const backendScopes = scopes(section(backend, 'const API_KEY_SCOPES', 'const DEFAULT_API_KEY_SCOPES'));
  const backendDangerousScopes = scopes(section(backend, 'const DANGEROUS_API_KEY_SCOPES', 'const API_KEY_EXPIRATIONS'));
  const oauthBackendScopes = scopes(section(oauthBackend, 'const ALLOWED_SCOPES', 'const DEFAULT_SCOPES'));
  const oauthBackendDangerousScopes = scopes(section(oauthBackend, 'const DANGEROUS_SCOPES', 'class OAuthError'));
  compare('API-key scope', uiScopes, backendScopes, 'dash', 'backend');
  compare('dangerous API-key scope', uiDangerousScopes, backendDangerousScopes, 'dash', 'backend');
  compare('OAuth scope', oauthUiScopes, oauthBackendScopes, 'dash', 'backend');
  compare('public API/OAuth scope', backendScopes, oauthBackendScopes, 'API-key backend', 'OAuth backend');
  compare('dangerous OAuth scope', oauthUiDangerousScopes, oauthBackendDangerousScopes, 'dash', 'backend');
  compare('API-key/OAuth dangerous scope', backendDangerousScopes, oauthBackendDangerousScopes, 'API-key backend', 'OAuth backend');
  const ipv4Literal = /const IPV4 = \/(.+)\/;/.exec(backend)?.[1];
  if (!ipv4Literal) v.push('Unable to inspect the backend IPv4 validator.');
  else checkIpv4('Backend', new RegExp(ipv4Literal));
} else {
  skippedBackendNote('API-key security');
}

v.finish('API-key security audit failed', `API-key security audit passed for ${uiScopes.size} scopes and ${uiDangerousScopes.size} dangerous scopes.`);
