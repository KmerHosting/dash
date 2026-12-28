import { createSignal, createEffect, createRenderEffect, on, Show } from "solid-js";
import { Button } from "@/carbon";
import { UserAvatar } from "@/carbon/icons";
import { StepHead, StepPage } from "@/components/step-card";
import { useSessionLink } from "@/components/session-link";
import { useRouter } from "@/lib/router";
import {
  dashAuth,
  reportLoginAttempt,
  clearPendingReturnPath,
  DashAuthError,
  pendingReturnPath,
} from "@/lib/dash-auth-api";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { signupEmailErrorFromServer } from "@/lib/signup-email-guard";
import { setUiLocale, tr } from "@/lib/ui-i18n";
import { clearMfaContinuation, needsMfaChallenge, readMfaContinuation, saveMfaContinuation } from "@/lib/mfa-auth";
import { currentDashCopy } from "@/lib/dash-i18n";
import { ensureLanguageBody } from "@/lib/language-preference";
import { saveLastAuthHint } from "@/lib/last-auth-hint";
import { HandoffScreen } from "@/components/handoff-screen";
import { pendingReferralSubKey } from "@/components/referral-capture";

const productContextKey = "kmerhosting_dash_sso_product";
const pendingLinkProviderKey = "kmerhosting_dash_pending_link_provider";
const pendingProviderRecoveryKey = "kmerhosting_dash_pending_provider_recovery";
const pendingOAuthProviderKey = "kmerhosting_dash_pending_oauth_provider";
const pendingReferralKey = "kmerhosting_dash_referral_code";
const pendingNewsletterConsentKey = "kmerhosting_dash_pending_newsletter_opt_in";

type OAuthProvider = "google" | "github";

function asOAuthProvider(value: unknown): OAuthProvider | null {
  return value === "google" || value === "github" ? value : null;
}

function callbackParam(search: URLSearchParams, hash: URLSearchParams, name: string) {
  return search.get(name) || hash.get(name) || "";
}

function providerName(provider: OAuthProvider | null) {
  return provider === "google" ? "Google" : provider === "github" ? "GitHub" : "Google / GitHub";
}

// Short, plain failure text; the provider code and description go to the console only.
function socialFailureMessage(code: string, description: string, provider: OAuthProvider | null) {
  const normalizedCode = code.trim().toLowerCase() || "provider_sign_in_failed";
  const normalizedDescription = description.toLowerCase();
  console.warn("Provider sign-in failed", { code: normalizedCode, description });
  const guard = signupEmailErrorFromServer(description);
  if (guard) return tr(guard);
  if (normalizedCode === "identity_already_exists" || normalizedDescription.includes("identity is already linked")) {
    return tr("This {provider} account is already linked to another KmerHosting account.", { provider: providerName(provider) });
  }
  if (normalizedDescription.includes("multiple accounts with the same email")) {
    return tr("This email already has a KmerHosting account. Sign in with email first.");
  }
  if (normalizedCode === "access_denied" || normalizedCode === "user_cancelled") return tr("Sign-in with {provider} was cancelled.", { provider: providerName(provider) });
  return tr("Sign-in with {provider} failed. Try again.", { provider: providerName(provider) });
}

function caughtErrorDetails(error: unknown) {
  if (error && typeof error === "object") {
    const value = error as { code?: unknown; message?: unknown };
    return { code: String(value.code || "provider_sign_in_failed"), description: String(value.message || "") };
  }
  return { code: "provider_sign_in_failed", description: error instanceof Error ? error.message : "" };
}

// The email confirmation link has already verified the address by the time
// it reaches this page. Only the automatic sign-in can still fail, when the
// PKCE verifier saved at signup is gone or belongs to another attempt.
function isLostVerifier(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const value = error as { name?: unknown; code?: unknown };
  return value.name === "AuthPKCECodeVerifierMissingError"
    || value.code === "bad_code_verifier"
    || value.code === "flow_state_not_found"
    || value.code === "flow_state_expired";
}

function pendingProduct() {
  const product = window.sessionStorage.getItem(productContextKey);
  return product === "domain" || product === "emails" || product === "lxc" || product === "hosting" ? product : null;
}

export function OAuthCallback() {
  const openLink = useSessionLink();
  const router = useRouter();
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  createRenderEffect(() => setUiLocale(__dashCopy().locale));
  const [message, setMessage] = createSignal(tr("Signing you in"));
  const [failed, setFailed] = createSignal(false);

  createEffect(on([() => router], () => {
    const complete = async () => {
      const search = new URLSearchParams(window.location.search);
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const resumeMfa = search.get("mfa_resume") === "1";

      const requestedLinkProvider = callbackParam(search, hash, "link_provider") || window.sessionStorage.getItem(pendingLinkProviderKey);
      let linkProvider: OAuthProvider | null = asOAuthProvider(requestedLinkProvider);
      const pendingOAuthProvider = window.sessionStorage.getItem(pendingOAuthProviderKey);
      let pendingProvider: OAuthProvider | null = asOAuthProvider(pendingOAuthProvider);

      const finishSession = async (provider: OAuthProvider | null, linkedProvider: OAuthProvider | null) => {
        const newsletterOptIn = window.sessionStorage.getItem(pendingNewsletterConsentKey) === "1";
        await dashAuth("/auth/profile/ensure", Object.assign({ newsletterOptIn }, ensureLanguageBody()));
        window.sessionStorage.removeItem(pendingNewsletterConsentKey);
        const referralCode = window.sessionStorage.getItem(pendingReferralKey);
        if (referralCode) {
          const referralSub = window.sessionStorage.getItem(pendingReferralSubKey) || undefined;
          await dashAuth("/account/referral/attach", { referralCode, referralSub });
          window.sessionStorage.removeItem(pendingReferralKey);
          window.sessionStorage.removeItem(pendingReferralSubKey);
        }

        const recoveryProvider = window.sessionStorage.getItem(pendingProviderRecoveryKey);
        if ((recoveryProvider === "google" || recoveryProvider === "github") && recoveryProvider !== provider) {
          window.sessionStorage.removeItem(pendingProviderRecoveryKey);
          window.sessionStorage.setItem(pendingLinkProviderKey, recoveryProvider);
          const { data: linkData, error: linkError } = await supabaseBrowser.auth.linkIdentity({
            provider: recoveryProvider,
            options: { redirectTo: `${window.location.origin}/auth/callback/` },
          });
          if (linkError || !linkData.url) throw linkError || new Error(tr("We could not complete the provider sign-in request."));
          window.location.assign(linkData.url);
          return;
        }

        window.sessionStorage.removeItem(pendingProviderRecoveryKey);
        window.sessionStorage.removeItem(pendingLinkProviderKey);
        window.sessionStorage.removeItem(pendingOAuthProviderKey);

        if (linkedProvider) {
          router.replace(`/?view=account&linked=${linkedProvider}`);
          return;
        }

        const product = pendingProduct();
        if (product) {
          const launch = await dashAuth<{ authorizeUrl: string }>("/sso/launch", { product });
          window.sessionStorage.removeItem(productContextKey);
          openLink({ url: launch.authorizeUrl });
          return;
        }

        const returnPath = pendingReturnPath();
        if (returnPath) {
          clearPendingReturnPath();
          router.replace(returnPath);
          return;
        }
        router.replace("/?view=getting-started");
      };

      try {
        if (resumeMfa) {
          const continuation = readMfaContinuation();
          if (continuation?.kind !== "oauth") throw new Error(tr("Your sign-in session has expired."));
          linkProvider = continuation.linkProvider;
          pendingProvider = continuation.pendingOAuthProvider;
          clearMfaContinuation();

          const { data: sessionData, error: sessionError } = await supabaseBrowser.auth.getSession();
          if (sessionError || !sessionData.session) throw sessionError || new Error(tr("Your sign-in session has expired."));

          const rawProvider = linkProvider || sessionData.session.user.app_metadata?.provider || pendingProvider;
          const provider: OAuthProvider | null = asOAuthProvider(rawProvider);
          if (provider) saveLastAuthHint(provider, sessionData.session.user.email);
          await finishSession(provider, linkProvider);
          return;
        }

        const code = search.get("code") || "";
        // Email links (sign-up confirmation, email change, magic link) carry a
        // token hash and open on dash.kmerhosting.com. They work in any browser,
        // unlike a PKCE code that needs the verifier saved at sign-up.
        const tokenHash = search.get("token_hash") || "";
        const otpType = search.get("type") || "";
        const providerError = callbackParam(search, hash, "error");
        const providerErrorCode = callbackParam(search, hash, "error_code") || providerError;
        const providerErrorDescription = callbackParam(search, hash, "error_description");

        if (providerError || (!code && !tokenHash)) {
          const recoveryProvider = linkProvider || pendingProvider;
          const normalizedDescription = providerErrorDescription.toLowerCase();
          const canRecover = normalizedDescription.includes("multiple accounts with the same email")
            || providerErrorCode.toLowerCase() === "multiple_accounts_with_same_email";
          if (canRecover && recoveryProvider) {
            if (linkProvider) {
              setFailed(true);
              setMessage(`We could not connect ${linkProvider === "google" ? "Google" : "GitHub"} to this account. Sign in to the existing account first, then open Account > Connected accounts and try linking it again.`);
              return;
            }
            window.sessionStorage.setItem(pendingProviderRecoveryKey, recoveryProvider);
            router.replace(`/login/?oauth_recovery=${encodeURIComponent(recoveryProvider)}`);
            return;
          }
          if (pendingProvider && !linkProvider) reportLoginAttempt(pendingProvider, "failure", "", providerErrorCode);
          setFailed(true);
          setMessage(socialFailureMessage(providerErrorCode, providerErrorDescription, linkProvider || pendingProvider));
          return;
        }

        if (tokenHash) {
          const type = otpType === "email_change" || otpType === "magiclink" || otpType === "invite" || otpType === "signup" ? otpType : "email";
          const { data: verified, error: verifyError } = await supabaseBrowser.auth.verifyOtp({ token_hash: tokenHash, type });
          if (verifyError || !verified.session) {
            setFailed(true);
            setMessage(tr("This confirmation link is invalid or has expired. Sign in to receive a new one."));
            return;
          }
          window.history.replaceState({}, "", "/auth/callback/");
          saveLastAuthHint("email", verified.session.user.email);
          if (await needsMfaChallenge()) {
            saveMfaContinuation({ kind: "oauth", linkProvider: null, pendingOAuthProvider: null });
            router.replace("/mfa/");
            return;
          }
          await finishSession(null, null);
          return;
        }

        const { data, error } = await supabaseBrowser.auth.exchangeCodeForSession(code);
        if (error && !linkProvider && !pendingProvider && isLostVerifier(error)) {
          router.replace("/login/?email_confirmed=1");
          return;
        }
        if (error || !data.session) throw error || new Error(tr("We could not complete the provider sign-in request."));
        const rawProvider = linkProvider || data.session.user.app_metadata?.provider || pendingProvider;
        const provider: OAuthProvider | null = asOAuthProvider(rawProvider);
        if (provider) saveLastAuthHint(provider, data.session.user.email);
        if (provider && !linkProvider) reportLoginAttempt(provider, "success", data.session.user.email || "");

        if (await needsMfaChallenge()) {
          saveMfaContinuation({
            kind: "oauth",
            linkProvider,
            pendingOAuthProvider: pendingProvider,
          });
          window.sessionStorage.removeItem(pendingLinkProviderKey);
          window.sessionStorage.removeItem(pendingOAuthProviderKey);
          router.replace("/mfa/");
          return;
        }

        await finishSession(provider, linkProvider);
      } catch (error) {
        if (pendingProvider && !linkProvider && !resumeMfa) reportLoginAttempt(pendingProvider, "failure", "", caughtErrorDetails(error).code);
        setFailed(true);
        if (error instanceof DashAuthError) {
          setMessage(socialFailureMessage(error.code || "dash_auth_error", error.message, linkProvider || pendingProvider));
        } else {
          const details = caughtErrorDetails(error);
          setMessage(socialFailureMessage(details.code, details.description, linkProvider || pendingProvider));
        }
      }
    };

    void complete();
  }));

  return (
    <Show when={failed()} fallback={<HandoffScreen title={tr("Signing you in")} text={tr("Your KmerHosting session is being prepared.")} message={message()} />}>
      <StepPage>
        <StepHead mark={<UserAvatar size={24} />} title={tr("Sign-in unavailable")} text={message() || tr("We could not complete the provider sign-in request.")}>
          <div class="step-card__actions">
            <Button href="/login/">{ui().backToSignIn}</Button>
            <Button kind="tertiary" href="/register/">{ui().createAccount}</Button>
          </div>
        </StepHead>
      </StepPage>
    </Show>
  );
}
