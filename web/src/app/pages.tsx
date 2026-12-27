import { tr } from "@/lib/ui-i18n";
import { createSignal, onCleanup, onMount } from "solid-js";
import { HandoffScreen } from "@/components/handoff-screen";
import { useRouter } from "@/lib/router";
import { dashAuth, DashAuthError, saveImpersonationSession, type DashAuthResponse } from "@/lib/dash-auth-api";
import { currentSupabaseSession } from "@/lib/supabase-browser";
import { expireLegacySharedCookie, syncDashAuthHintFromSession } from "@/lib/dash-auth-hint";

/** Retired registration steps (src/app/complete-registration, src/app/verify-email): back to /register/. */
export function LegacyRedirect(props: { to: string }) {
  const router = useRouter();
  onMount(() => router.replace(props.to));
  return null;
}

type ImpersonationExchangeResponse = DashAuthResponse & {
  impersonationSessionToken: string;
  impersonation: { adminUserId: string; adminEmail: string; expiresAt: string };
};

/** src/app/impersonate: exchanges a support ticket for a customer view session. */
export function Impersonation() {
  const router = useRouter();
  const [error, setError] = createSignal<string | null>(null);

  onMount(() => {
    let cancelled = false;

    const exchangeImpersonation = async () => {
      try {
        const ticket = new URLSearchParams(window.location.search).get("ticket");
        if (!ticket) {
          throw new DashAuthError("The impersonation link is missing or invalid.", "invalid_impersonation_ticket");
        }

        const result = await dashAuth<ImpersonationExchangeResponse>("/auth/impersonate/exchange", { ticket });
        if (cancelled) return;

        saveImpersonationSession(result.impersonationSessionToken);
        router.replace("/");
      } catch (reason) {
        if (cancelled) return;
        setError(reason instanceof DashAuthError ? reason.message : "Unable to open the customer view.");
      }
    };

    void exchangeImpersonation();
    onCleanup(() => {
      cancelled = true;
    });
  });

  return (
    <HandoffScreen
      title={error() ? "Customer view unavailable" : "Opening customer view"}
      text={error() ? "The administrator link could not be exchanged." : "Validating the administrator session and customer access."}
      message={error() || "Opening the customer view…"}
      failed={Boolean(error())}
      actions={error() ? [{ label: "Back to sign in", href: "/login/" }] : []}
    />
  );
}

const apiUrl = import.meta.env.NEXT_PUBLIC_SUPABASE_URL;

type ExchangeResponse = {
  url?: string;
  error?: { message?: string };
};

/** src/app/directadmin-login: trades a one-time ticket for a DirectAdmin login URL. */
export function DirectAdminLogin() {
  const [message, setMessage] = createSignal(tr("Your DirectAdmin session is being prepared."));
  const [failed, setFailed] = createSignal(false);

  onMount(() => {
    const run = async () => {
      try {
        const ticket = new URLSearchParams(window.location.search).get("ticket") || "";
        if (!apiUrl || ticket.length < 32) throw new Error(tr("This DirectAdmin login link is invalid or expired."));

        const response = await fetch(
          `${apiUrl}/functions/v1/hosting-panel-access?ticket=${encodeURIComponent(ticket)}&exchange=1`,
          {
            method: "GET",
            headers: { Accept: "application/json" },
            cache: "no-store",
            credentials: "omit",
            referrerPolicy: "no-referrer",
          },
        );
        const payload = (await response.json().catch(() => ({}))) as ExchangeResponse;

        if (!response.ok) {
          throw new Error(payload.error?.message || tr("Unable to open DirectAdmin."));
        }

        const loginUrl = String(payload.url || "");
        const target = new URL(loginUrl);
        if (target.protocol !== "https:") {
          throw new Error(tr("DirectAdmin did not return a valid login URL."));
        }

        setMessage(tr("Opening DirectAdmin"));
        window.location.replace(target.toString());
      } catch (error) {
        setFailed(true);
        setMessage(error instanceof Error ? error.message : tr("Unable to open DirectAdmin."));
      }
    };

    void run();
  });

  return (
    <HandoffScreen
      title={failed() ? tr("DirectAdmin access failed") : tr("Opening DirectAdmin")}
      text={failed() ? tr("You can close this tab and try again from your KmerHosting Dashboard.") : tr("Your DirectAdmin session is being prepared.")}
      message={message()}
      failed={failed()}
    />
  );
}

/* ---------- src/app/auth-state: the sign-in state bridge for kmerhosting.com ---------- */

const MESSAGE_TYPE = "kmerhosting:auth-state";
// The parent page can ask for a fresh state (for example when its tab regains focus).
const REQUEST_TYPE = "kmerhosting:auth-state-request";
const AUTH_HINT_COOKIE = "kmerhosting_auth_hint";
const allowedParentOrigins = new Set([
  "https://kmerhosting.com",
  "https://www.kmerhosting.com",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

type PublicAuthState = {
  authenticated: boolean;
  fullName?: string;
  avatarUrl?: string | null;
  email?: string;
  creditCents?: number | null;
  creditUpdatedAt?: string | null;
};

type AccountSummary = {
  credit?: {
    balanceCents?: number;
    updatedAt?: string | null;
  };
};

function clean(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function cookieState(): PublicAuthState | null {
  const entry = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${AUTH_HINT_COOKIE}=`));
  if (!entry) return null;
  try {
    const value = JSON.parse(decodeURIComponent(entry.slice(AUTH_HINT_COOKIE.length + 1))) as Record<string, unknown>;
    if (value.authenticated !== true) return null;
    const expiresAt = typeof value.expiresAt === "number" ? value.expiresAt : null;
    if (expiresAt && expiresAt <= Math.floor(Date.now() / 1000)) return null;
    return {
      authenticated: true,
      fullName: clean(value.fullName) || undefined,
      avatarUrl: clean(value.avatarUrl) || null,
      email: clean(value.email) || undefined,
      creditCents: typeof value.creditCents === "number" && Number.isFinite(value.creditCents) ? value.creditCents : null,
      creditUpdatedAt: clean(value.creditUpdatedAt) || null,
    };
  } catch {
    return null;
  }
}

function currentParentOrigin() {
  try {
    return document.referrer ? new URL(document.referrer).origin : "";
  } catch {
    return "";
  }
}

function customDashState(): PublicAuthState | null {
  const raw = window.sessionStorage.getItem("kmerhosting_dash_session") || window.localStorage.getItem("kmerhosting_dash_session");
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as {
      user?: Record<string, unknown>;
      session?: { token?: string; expiresAt?: string };
    };
    const token = clean(parsed?.session?.token);
    if (!token) return null;

    const expiresAt = clean(parsed?.session?.expiresAt);
    if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) return null;

    const user = parsed.user || {};
    return {
      authenticated: true,
      fullName: clean(user.fullName) || clean(user.full_name) || clean(user.name) || undefined,
      avatarUrl: clean(user.profilePhotoUrl) || clean(user.profile_photo_url) || clean(user.avatarUrl) || clean(user.avatar_url) || clean(user.picture) || null,
    };
  } catch {
    return null;
  }
}

function supabaseState(): PublicAuthState | null {
  const candidateKeys = Object.keys(window.localStorage).filter((key) => key.startsWith("sb-") && key.endsWith("-auth-token"));
  for (const key of candidateKeys) {
    try {
      const parsed = JSON.parse(window.localStorage.getItem(key) || "{}") as Record<string, unknown>;
      const session = (parsed.currentSession || parsed) as Record<string, unknown>;
      const user = (session.user || parsed.user) as Record<string, unknown> | undefined;
      const accessToken = clean(session.access_token) || clean(parsed.access_token);
      if (!user || !accessToken) continue;

      const expiresAtRaw = session.expires_at ?? parsed.expires_at;
      const expiresAt = typeof expiresAtRaw === "number" ? expiresAtRaw * 1000 : Number(expiresAtRaw || 0) * 1000;
      if (expiresAt && expiresAt <= Date.now()) continue;

      const metadata = (user.user_metadata || {}) as Record<string, unknown>;
      return {
        authenticated: true,
        fullName: clean(metadata.full_name) || clean(metadata.name) || clean(user.email) || undefined,
        avatarUrl: clean(metadata.avatar_url) || clean(metadata.picture) || null,
        email: clean(user.email) || undefined,
      };
    } catch {
      // Ignore malformed or unrelated localStorage entries.
    }
  }
  return null;
}

function baseAuthState(): PublicAuthState {
  const cookie = cookieState();
  const authenticated = supabaseState() || customDashState();
  if (authenticated) {
    return {
      ...cookie,
      ...authenticated,
      authenticated: true,
      email: authenticated.email || cookie?.email,
      creditCents: cookie?.creditCents ?? null,
      creditUpdatedAt: cookie?.creditUpdatedAt || null,
    };
  }
  return cookie || { authenticated: false };
}

async function readAuthState(): Promise<PublicAuthState> {
  const state = baseAuthState();
  if (!state.authenticated || state.creditCents != null) return state;

  try {
    const session = await currentSupabaseSession();
    if (!session) return state;

    const summary = await dashAuth<AccountSummary>("/account/summary", {});
    const creditCents = typeof summary.credit?.balanceCents === "number" && Number.isFinite(summary.credit.balanceCents)
      ? Math.max(0, Math.round(summary.credit.balanceCents))
      : null;
    const creditUpdatedAt = clean(summary.credit?.updatedAt) || null;

    if (creditCents != null) {
      syncDashAuthHintFromSession(session, {
        fullName: state.fullName,
        profilePhotoUrl: state.avatarUrl,
        email: state.email,
        creditCents,
        creditUpdatedAt,
      });
    }

    return { ...state, creditCents, creditUpdatedAt };
  } catch {
    return state;
  }
}

export function AuthStateBridge() {
  onMount(() => {
    const parentOrigin = currentParentOrigin();
    if (!allowedParentOrigins.has(parentOrigin) || window.parent === window) return;

    // Drop the old Domain=.kmerhosting.com copy before reading anything.
    expireLegacySharedCookie();

    let active = true;

    const publish = async () => {
      const state = await readAuthState();
      if (!active) return;
      window.parent.postMessage({ type: MESSAGE_TYPE, ...state }, parentOrigin);
    };

    const onRequest = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== parentOrigin) return;
      const data = event.data as { type?: unknown } | null;
      if (data?.type === REQUEST_TYPE) void publish();
    };

    void publish();
    window.addEventListener("message", onRequest);
    window.addEventListener("storage", publish);
    window.addEventListener("focus", publish);
    document.addEventListener("visibilitychange", publish);

    onCleanup(() => {
      active = false;
      window.removeEventListener("message", onRequest);
      window.removeEventListener("storage", publish);
      window.removeEventListener("focus", publish);
      document.removeEventListener("visibilitychange", publish);
    });
  });

  return null;
}
