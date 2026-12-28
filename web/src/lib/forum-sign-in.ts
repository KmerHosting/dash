import { forumUrl } from "@/lib/app-urls";
import { currentSupabaseAccessToken } from "@/lib/supabase-browser";

// The dashboard's half of the sign-in to forum.kmerhosting.com. The forum sends a state and a PKCE
// challenge; the forum-auth function answers with a sealed code that only the forum's server can read,
// and the browser takes it to the forum's one callback address.

const apiUrl = import.meta.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const rememberedKey = "kmerhosting_dash_forum_account";
const SECRET = /^[A-Za-z0-9_-]{43}$/;

export type ForumRequest = { state: string; codeChallenge: string };
/** What the page can say about a failure; the server's own codes, or "failed". */
export type ForumFailure = "own_account_required" | "email_not_verified" | "invalid_request" | "session_expired" | "failed";
const failures = new Set<string>(["own_account_required", "email_not_verified", "invalid_request", "session_expired"]);

export class ForumSignInError extends Error {
  constructor(public code: ForumFailure) {
    super(code);
  }
}

/** The forum's request in the address of the page, or null when a part is missing. */
export function forumRequest(search: string): ForumRequest | null {
  const params = new URLSearchParams(search);
  const state = params.get("state") || "";
  const codeChallenge = params.get("code_challenge") || "";
  return SECRET.test(state) && SECRET.test(codeChallenge) ? { state, codeChallenge } : null;
}

/** The answer is followed only to the callback of the forum, with the state it was asked for. */
export function safeCallback(value: unknown, state: string): string | null {
  if (typeof value !== "string" || !URL.canParse(value)) return null;
  const url = new URL(value);
  const ours = url.origin === new URL(forumUrl).origin && url.pathname === "/auth/callback" && !url.username && !url.password;
  return ours && url.searchParams.get("state") === state && url.searchParams.get("code") ? url.href : null;
}

/**
 * The address to go to. The call carries the person's own session and nothing else: never the header
 * of a customer view or of somebody else's account, so nobody signs in to the forum as another person.
 */
export async function issueForumCode(request: ForumRequest): Promise<string> {
  const accessToken = await currentSupabaseAccessToken().catch(() => null);
  if (!accessToken) throw new ForumSignInError("session_expired");
  let response: Response;
  try {
    response = await fetch(`${apiUrl}/functions/v1/forum-auth/issue`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: publishableKey!, Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new ForumSignInError("failed");
  }
  const payload = await response.json().catch(() => null) as { callbackUrl?: unknown; error?: { code?: unknown } } | null;
  if (!response.ok) {
    const code = String(payload?.error?.code || "");
    throw new ForumSignInError(failures.has(code) ? code as ForumFailure : code === "session_required" ? "session_expired" : "failed");
  }
  const target = safeCallback(payload?.callbackUrl, request.state);
  if (!target) throw new ForumSignInError("failed");
  return target;
}

/** True when this account already went to the forum from this browser: the page does not ask again. */
export function forumRemembered(accountId: string) {
  try {
    return window.localStorage.getItem(rememberedKey) === accountId;
  } catch {
    return false;
  }
}

export function rememberForum(accountId: string) {
  try {
    window.localStorage.setItem(rememberedKey, accountId);
  } catch {
    // Without storage the page asks each time.
  }
}
