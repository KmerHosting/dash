import { createClient, type Session } from "@supabase/supabase-js";
import { syncDashAuthHintFromSession } from "@/lib/dash-auth-hint";

const url = import.meta.env.NEXT_PUBLIC_SUPABASE_URL;
const key = import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) throw new Error("Authentication is not configured.");

export const supabaseBrowser = createClient(url, key, {
  auth: {
    flowType: "pkce",
    persistSession: true,
    autoRefreshToken: true,
    // OAuthCallback exchanges the PKCE code explicitly. Automatic URL
    // detection would race that exchange and consume the code first.
    detectSessionInUrl: false,
  },
});

// Keep the public website's profile affordance in sync without exposing a
// Supabase token. This listener also clears the hint immediately on logout.
supabaseBrowser.auth.onAuthStateChange((_event, session) => {
  syncDashAuthHintFromSession(session);
});

// Supabase serializes access to the persisted auth session with a browser
// lock. Share an in-flight read so dash requests and auth-state updates
// do not compete for that lock during page initialization or payment actions.
let currentSessionPromise: Promise<Session | null> | null = null;

export function currentSupabaseSession() {
  if (currentSessionPromise) return currentSessionPromise;

  currentSessionPromise = supabaseBrowser.auth.getSession()
    .then(({ data, error }) => {
      if (error) throw error;
      return data.session;
    })
    .finally(() => {
      currentSessionPromise = null;
    });

  return currentSessionPromise;
}

export async function currentSupabaseAccessToken() {
  const session = await currentSupabaseSession();
  const expiresAt = Number(session?.expires_at || 0) * 1000;
  if (session?.access_token && (!expiresAt || expiresAt > Date.now() + 30_000)) {
    return session.access_token;
  }

  // A dash tab can stay open longer than the access-token lifetime.
  // Refresh explicitly before protected actions (such as PDF downloads)
  // instead of sending an unauthenticated request.
  const { data, error } = await supabaseBrowser.auth.refreshSession();
  if (error) return null;
  return data.session?.access_token || null;
}
