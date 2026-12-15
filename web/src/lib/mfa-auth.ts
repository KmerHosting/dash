import { supabaseBrowser } from "@/lib/supabase-browser";

export type MfaContinuation =
  | { kind: "password"; fallback: string }
  | { kind: "oauth"; linkProvider: "google" | "github" | null; pendingOAuthProvider: "google" | "github" | null }
  | { kind: "dash"; returnTo: string };

const continuationKey = "kmerhosting_dash_mfa_continuation";

export async function needsMfaChallenge() {
  const { data, error } = await supabaseBrowser.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw error;
  return data?.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

export function saveMfaContinuation(value: MfaContinuation) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(continuationKey, JSON.stringify(value));
}

export function readMfaContinuation(): MfaContinuation | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(continuationKey);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as MfaContinuation;
    if (value?.kind === "password" || value?.kind === "oauth" || value?.kind === "dash") return value;
  } catch {
    // Ignore invalid session state.
  }
  return null;
}

export function clearMfaContinuation() {
  if (typeof window !== "undefined") window.sessionStorage.removeItem(continuationKey);
}
