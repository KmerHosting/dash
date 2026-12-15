// Supabase Auth security rules. Ported from scripts/audit-auth-security.mjs of KmerHosting/dash:
// the browser checks always run; the checks on Edge Functions, migrations and config.toml run when
// DASH_SUPABASE_DIR names the supabase/ folder of KmerHosting/kmerhosting-supabase.
import { Violations, read, readSupabase, skippedBackendNote, supabaseDir } from './audit-lib';

const v = new Violations();
const authScreen = read('src/components/auth-screen.tsx');
const oauthCallback = read('src/components/oauth-callback.tsx');
const dashApp = read('src/components/dash-app.tsx');
const passwordSecurity = read('src/lib/password-security.ts');
const supabaseBrowser = read('src/lib/supabase-browser.ts');
const sessionApi = read('src/lib/dash-auth-api.ts');
const mfaAuth = read('src/lib/mfa-auth.ts');
const protectedDash = read('src/components/protected-dash.tsx');
const challenge = read('src/components/mfa-challenge.tsx');
const consent = read('src/components/mcp-oauth-authorize.tsx');

v.requireText(supabaseBrowser, 'flowType: "pkce"', 'browser Auth must use PKCE');
v.requireText(supabaseBrowser, 'autoRefreshToken: true', 'Supabase must own refresh-token rotation');
v.requireText(authScreen, 'supabaseBrowser.auth.signUp(', 'email signup must use Supabase Auth');
v.requireText(authScreen, 'checked={newsletterOptIn()}', 'signup must require optional affirmative newsletter consent');
v.requireText(authScreen, 'newsletter_opt_in: newsletterOptIn()', 'email signup must preserve consent across email verification');
v.requireText(oauthCallback, '{ newsletterOptIn }', 'OAuth signup must preserve consent for newly created profiles');
v.requireText(authScreen, 'supabaseBrowser.auth.signInWithPassword(', 'password sign-in must use Supabase Auth');
v.requireText(authScreen, 'supabaseBrowser.auth.resetPasswordForEmail(', 'password recovery must use Supabase Auth');
v.requireText(authScreen, 'supabaseBrowser.auth.updateUser({ password', 'password reset must update through Supabase Auth');
v.requireText(authScreen, 'AuthTurnstile', 'auth forms must remain Turnstile-capable');
v.requireText(authScreen, 'assertSafePassword(password)', 'signup and recovery must reject unsafe passwords');
v.requireText(dashApp, 'assertSafePassword(newPassword)', 'account password changes must reject unsafe passwords');
v.requireText(passwordSecurity, 'api.pwnedpasswords.com/range/', 'Pwned Passwords range check must remain enabled');
v.requireText(passwordSecurity, '"Add-Padding": "true"', 'Pwned Passwords privacy padding must remain enabled');
for (const legacyPath of ['/auth/register/request', '/auth/register/verify', '/auth/register/complete', '/auth/password-reset/request', '/auth/password-reset/verify']) {
  v.forbidText(authScreen, legacyPath, `frontend must not call retired auth endpoint ${legacyPath}`);
}
v.requireText(sessionApi, 'supabaseBrowser.auth.getClaims()', 'browser session checks must verify JWT claims');
v.requireText(dashApp, '<SessionManagement active={accountTab() === 4} />', 'Security tab must expose active-session controls');
v.requireText(mfaAuth, 'nextLevel === "aal2"', 'browser MFA gate must enforce AAL2');
v.requireText(protectedDash, 'needsMfaChallenge()', 'protected dash must gate opted-in MFA');
v.requireText(challenge, 'supabaseBrowser.auth.mfa.verify(', 'MFA challenge must use Supabase verification');
v.requireText(sessionApi, 'legacyAuthFunction = "dashboard-auth"', 'impersonation exchange must use the admin-capable auth authority');
v.requireText(sessionApi, 'if (!accessToken && !impersonationToken)', 'billing downloads must support administrator impersonation without a customer access token');
v.requireText(sessionApi, '"x-kmerhosting-impersonation": impersonationToken', 'billing downloads must forward the impersonation capability');
v.requireText(consent, 'tr("Unverified app")', 'the MCP consent screen must label unverified apps');
v.requireText(consent, '<Show when={!info()!.verified}>', 'the MCP consent screen must warn before an unverified app is allowed');
v.requireText(consent, 'redirectHostOf(info', 'the MCP consent screen must show the redirect host');

const supabase = supabaseDir();
if (supabase) {
  const sb = (path: string) => readSupabase(supabase, path);
  const newsletterEdge = sb('functions/dashboard-newsletter/index.ts');
  const newsletterConsentMigration = sb('migrations/20261013183000_newsletter_requires_explicit_opt_in.sql');
  const edgeAuth = sb('functions/_shared/require-supabase-user.ts');
  const authV2 = sb('functions/dashboard-auth-v2/index.ts');
  const authConfig = sb('config.toml');
  const sessionPolicy = sb('migrations/20260922205500_dashboard_session_activity.sql');
  const usageOptimization = sb('migrations/20260926082205_reduce_supabase_usage.sql');
  const sessionManagement = sb('migrations/20260924082000_dashboard_session_management.sql');
  const adminAuth = sb('functions/dashboard-auth/index.ts');
  const adminLogin = adminAuth.split('async function adminLogin(')[1]?.split('async function verifyAdminLogin(')[0] || '';
  const adminSessionHelper = sb('functions/_shared/require-admin-console.ts');
  const serviceAdmin = sb('functions/dashboard-service-admin/index.ts');
  const adminSessionMigration = sb('migrations/20260924114500_admin_session_authority.sql');
  const adminPasswordMigration = sb('migrations/20260924115500_admin_supabase_password_verification.sql');
  const sessionHardening = sb('migrations/20261128233000_auth_session_hardening.sql');
  const gateway = sb('functions/dashboard-product-gateway/index.ts');
  const hostingSso = sb('functions/shared-hosting-central-sso/index.ts');
  const mcpOAuth = sb('functions/dashboard-mcp-oauth/index.ts');
  const adminRenewals = sb('functions/dashboard-admin-renewals-v2/index.ts');

  v.requireText(adminAuth, 'consentMethod: "explicit_registration_checkbox"', 'backend must record newsletter consent source');
  v.requireText(adminAuth, 'if (newsletterOptIn && authUser.email_confirmed_at)', 'unverified accounts must not be subscribed');
  v.requireText(adminAuth, 'notification_preferences: { securityAlerts: true, newsletter: false }', 'new accounts must not default to marketing');
  v.requireText(newsletterConsentMigration, "coalesce((new.notification_preferences ->> 'newsletter')::boolean, false)", 'newsletter DB default must require affirmative consent');
  v.requireText(newsletterEdge, '"unsubscribed"', 'newsletter must preserve an opt-out state');
  v.requireText(edgeAuth, 'db.auth.getClaims(token)', 'Edge API must verify JWT claims');
  v.forbidText(edgeAuth, 'auth.user.id', 'Edge API must use the verified JWT subject');
  v.requireText(edgeAuth, 'p_aal: currentLevel', 'Edge API must pass verified JWT AAL into the session policy');
  v.forbidText(edgeAuth, 'mfa.getAuthenticatorAssuranceLevel', 'Edge API must not add a second Auth API round trip for MFA assurance');
  v.requireText(edgeAuth, 'dashboard_validate_and_touch_auth_session', 'Edge API must enforce the application session policy');
  v.requireText(usageOptimization, 'auth.mfa_factors', 'session policy must enforce enrolled MFA server-side');
  v.requireText(usageOptimization, "last_seen_at < now() - interval '5 minutes'", 'session activity writes must be throttled');
  v.requireText(sessionPolicy, "interval '7 days'", 'session maximum lifetime must remain seven days');
  v.requireText(sessionPolicy, "interval '24 hours'", 'session inactivity timeout must remain twenty-four hours');
  v.requireText(sessionPolicy, 'dashboard_auth_session_activity', 'true inactivity timeout must remain activity-based');
  v.requireText(sessionManagement, 'dashboard_list_auth_sessions', 'account security must list sessions through a service-role-only RPC');
  v.requireText(sessionManagement, 'dashboard_revoke_auth_session', 'account security must support revoking one owned session');
  v.requireText(sessionManagement, 'grant execute on function public.dashboard_revoke_auth_session(uuid, uuid) to service_role', 'session revocation RPC must remain service-role only');
  v.requireText(authV2, 'path === "/account/sessions"', 'dashboard-auth-v2 must expose session listing');
  v.requireText(authV2, 'path === "/account/sessions/revoke"', 'dashboard-auth-v2 must expose per-session revocation');
  v.requireText(authV2, 'db.auth.admin.signOut(current.token, "others")', 'other-session revocation must use Supabase Auth');
  v.forbidText(authV2, 'Rolling-migration fallback', 'legacy password fallback must stay retired');
  v.forbidText(authV2, 'password_hash', 'dashboard-auth-v2 must not depend on legacy password hashes');
  v.forbidText(authV2, 'signInWithPassword', 'dash-auth-v2 must not sign in with passwords: the service key skips the Turnstile captcha');
  v.requireText(authConfig, 'minimum_password_length = 10', 'minimum password length must remain hardened');
  v.requireText(authConfig, 'password_requirements = "lower_upper_letters_digits_symbols"', 'strong password requirements must remain enabled');
  v.requireText(authConfig, 'secure_password_change = true', 'secure password changes must remain enabled');
  v.requireText(authConfig, 'enable_refresh_token_rotation = true', 'refresh-token rotation must remain enabled');
  v.requireText(authConfig, '[auth.mfa.totp]', 'TOTP configuration must remain explicit');
  v.requireText(adminLogin, 'dashboard_admin_verify_auth_password', 'administrator passwords must be verified against Supabase Auth');
  v.forbidText(adminLogin, 'bcrypt.compare(password, user.password_hash)', 'administrator login must not depend on the retired profile password hash');
  v.requireText(adminAuth, 'createAdminSession', 'admin OTP verification must mint an isolated admin session');
  v.requireText(adminAuth, 'ADMIN_SESSION_INACTIVITY_MS = 30 * 60 * 1000', 'admin sessions must expire after thirty minutes of inactivity');
  v.requireText(adminAuth, 'path === "/admin/auth/logout"', 'admin sessions must expose server-side logout');
  v.requireText(adminAuth, 'dashboard_admin_revoke_user_auth_sessions', 'sensitive admin actions must revoke customer Supabase sessions');
  v.requireText(adminSessionHelper, 'dashboard_sessions', 'service administration must validate the isolated admin session');
  v.requireText(serviceAdmin, 'requireAdminConsoleUser', 'service administration must use admin-console session authority');
  v.requireText(adminSessionMigration, 'delete from auth.sessions', 'administrator revocation must delete customer Auth sessions');
  v.requireText(adminPasswordMigration, 'extensions.crypt', 'admin password verification must use the Auth password hash');
  v.requireText(adminPasswordMigration, 'to service_role', 'admin password verification RPC must remain service-role only');
  v.requireText(edgeAuth, 'impersonatedProfile', 'administrator impersonation must be a short-lived standalone capability');
  v.requireText(sessionHardening, 'after update of encrypted_password on auth.users', 'a password change must end product sessions');
  v.requireText(sessionHardening, 'after update of status on public.dashboard_users', 'a suspension must end product sessions');
  for (const table of ['hosting_sessions', 'domain_sessions', 'eh_sessions', 'yts_users', 'domain_users']) {
    v.requireText(sessionHardening, `update public.${table}`, `product session revocation must cover ${table}`);
  }
  v.requireText(authV2, 'dashboard_revoke_product_sessions', 'signing out other sessions must end product sessions');
  v.requireText(gateway, 'is_impersonation: Boolean(impersonation)', 'hosting sessions opened from a customer view must be marked');
  v.requireText(hostingSso, 'is_impersonation: Boolean(impersonation)', 'Shared Hosting SSO from a customer view must be marked');
  v.requireText(edgeAuth, 'if (!impersonationIsRead(request)) await recordImpersonationWrite(db, request, context);', 'every change made from an administrator customer view must be recorded with the administrator id');
  v.requireText(edgeAuth, 'impersonator_user_id: impersonation.adminUserId', 'the impersonation audit row must keep the administrator id');
  v.requireText(gateway, 'await recordImpersonationWrite(db, request, impersonation', 'product changes made from an administrator customer view must be recorded');
  v.requireText(mcpOAuth, 'requireAdminConsoleUser', 'MCP OAuth admin routes must use the admin console session');
  v.requireText(mcpOAuth, 'APPROVAL_REQUIRED_SCOPES', 'unapproved OAuth clients must not receive terminal, credential or reinstall scopes');
  v.requireText(adminRenewals, 'requireAdminConsoleUser', 'the admin renewal queue must use the admin console session');
} else {
  skippedBackendNote('Auth security');
}

v.finish('Auth security audit failed', 'Supabase Auth security audit passed.');
