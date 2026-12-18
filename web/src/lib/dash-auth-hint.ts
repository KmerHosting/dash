import type { Session, User } from "@supabase/supabase-js";

/**
 * A small cache of the signed-in user's display data (name, avatar, email, credit)
 * for the /auth-state bridge page. It contains no access token and is never used to
 * authorize an API request; Supabase remains the only source of truth.
 *
 * The cookie is host-only (dash.kmerhosting.com). It must never be scoped to
 * `.kmerhosting.com`: other subdomains (for example customer-facing
 * preview or app subdomains that run user code) could read it. The public
 * website gets the same data through the /auth-state iframe and postMessage instead.
 */
export const dashAuthHintCookie = "kmerhosting_auth_hint";

type ProfileHint = {
  fullName?: unknown;
  profilePhotoUrl?: unknown;
  email?: unknown;
  creditCents?: unknown;
  creditUpdatedAt?: unknown;
};

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function cookieOptions(maxAge: number) {
  return `Path=/; Max-Age=${Math.max(0, Math.floor(maxAge))}; SameSite=Lax; Secure`;
}

// Older builds wrote the cookie with Domain=.kmerhosting.com. Expire that copy on
// every sync so the personal data disappears from browsers that still hold it.
export function expireLegacySharedCookie() {
  document.cookie = `${dashAuthHintCookie}=; Path=/; Domain=.kmerhosting.com; Max-Age=0; SameSite=Lax; Secure`;
}

export function syncDashAuthHint(user: User | null | undefined, profile?: ProfileHint, expiresAt?: number | null) {
  if (typeof document === "undefined") return;

  expireLegacySharedCookie();

  if (!user) {
    document.cookie = `${dashAuthHintCookie}=; ${cookieOptions(0)}`;
    return;
  }

  const metadata = user.user_metadata || {};
  const fullName = text(profile?.fullName)
    || text(metadata.full_name)
    || text(metadata.name)
    || text(metadata.user_name)
    || text(user.email)
    || "KmerHosting user";
  const avatarUrl = text(profile?.profilePhotoUrl)
    || text(metadata.avatar_url)
    || text(metadata.picture)
    || null;
  const email = text(profile?.email) || text(user.email) || null;
  const creditCents = typeof profile?.creditCents === "number" && Number.isFinite(profile.creditCents)
    ? Math.max(0, Math.round(profile.creditCents))
    : null;
  const creditUpdatedAt = text(profile?.creditUpdatedAt) || null;
  const remaining = expiresAt ? Math.max(60, expiresAt - Math.floor(Date.now() / 1000)) : 3600;
  const value = encodeURIComponent(JSON.stringify({ authenticated: true, fullName, avatarUrl, email, creditCents, creditUpdatedAt, expiresAt: expiresAt || null }));
  document.cookie = `${dashAuthHintCookie}=${value}; ${cookieOptions(remaining)}`;
}

export function syncDashAuthHintFromSession(session: Session | null | undefined, profile?: ProfileHint) {
  syncDashAuthHint(session?.user, profile, session?.expires_at);
}
