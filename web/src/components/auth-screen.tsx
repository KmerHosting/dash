import { createSignal, createEffect, on, onMount, onCleanup } from "solid-js";
import { useSessionLink } from "@/components/session-link";
import { AuthShowcase } from "@/components/auth-showcase";
import { authSocialCopy } from "@/lib/auth-social-i18n";
import { createToastOnChange } from "@/lib/notifications";
import {
  Button,
  Checkbox,
  Modal,
  Column,
  ComboBox,
  Form,
  Grid,
  InlineLoading,
  Layer,
  Link,
  PasswordInput,
  TextInput,
} from "@/carbon";
import { CheckmarkFilled, Dashboard, Email, Login, LogoGithub, Moon, Password, Phone, Sun, UserAvatar } from "@/carbon/icons";
import { authExtraCopy } from "@/lib/auth-extra-i18n";
import Image from "@/components/next-image";
import { useRouter } from "@/lib/router";
import { authSessionCopy } from "@/lib/auth-session-i18n";
import { authConfirmCopy } from "@/lib/auth-confirm-i18n";
import { AuthTurnstile, authCaptchaEnabled } from "@/components/auth-turnstile";
import {
  dashAuth,
  reportLoginAttempt,
  reportSignupFailure,
  captureRequestedReturnPath,
  DashAuthError,
  pendingReturnPath,
  clearPendingReturnPath,
  hasDashSession,
} from "@/lib/dash-auth-api";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { signupEmailErrorFromServer, signupEmailProblem } from "@/lib/signup-email-guard";
import { tr } from "@/lib/ui-i18n";
import { clearMfaContinuation, needsMfaChallenge, readMfaContinuation, saveMfaContinuation } from "@/lib/mfa-auth";
import { AuthLanguageMenu } from "@/components/auth-language-menu";
import { AuthSupportMenu } from "@/components/auth-support-menu";
import { NewPasswordActions } from "@/components/new-password-actions";
import { COMMON_MESSAGES, type KmerLocale } from "@/lib/locales";
import { PromoBanner } from "@/components/promo-banner";
import { COUNTRY_OPTIONS, detectBrowserLocale, flaggedOptionFilter, flaggedOptionText, type CountryOption } from "@/lib/locale-country";
import { callingCodeForCountry, callingCodeMatchesCountry, normalizeCallingCode, normalizeCustomerCountry } from "@/lib/phone-country";
import { currentDashCopy } from "@/lib/dash-i18n";
import { ensureLanguageBody, signupLanguage } from "@/lib/language-preference";
import { authCopy } from "@/lib/auth-i18n";
import { readLastAuthHint, saveLastAuthHint, type LastAuthHint } from "@/lib/last-auth-hint";
import { passwordRule } from "@/lib/password-copy";
import { assertSafePassword, isWeakPassword } from "@/lib/password-security";

// Short reasons to sign in, shown on the brand side of the auth pages.
import { useDashTheme } from "@/components/carbon-theme-provider";
import { pendingReferralSubKey, rememberReferralSub } from "@/components/referral-capture";

type AuthMode = "login" | "register" | "forgot-password" | "reset-password";
type Notice = { kind: "error" | "info" | "success"; text: string } | null;
type Product = "domain" | "emails" | "lxc" | "hosting";

const productContextKey = "kmerhosting_dash_sso_product";
const pendingProviderRecoveryKey = "kmerhosting_dash_pending_provider_recovery";
const pendingOAuthProviderKey = "kmerhosting_dash_pending_oauth_provider";
const pendingReferralKey = "kmerhosting_dash_referral_code";

// Email resend limit (password recovery and sign-up confirmation): each new send waits
// longer (1, 2, 5, 15, 30, then 60 min). Stored in the browser so a refresh does not
// reset it; the count clears after 24 hours.
const recoveryCooldownKey = "kmerhosting_dash_recovery_cooldown";
const signupCooldownKey = "kmerhosting_dash_signup_cooldown";
const signupPendingKey = "kmerhosting_dash_signup_pending_email";
const recoveryCooldownSteps = [60, 120, 300, 900, 1800, 3600];
type RecoveryCooldown = { count: number; until: number; first: number };

function readRecoveryCooldown(key = recoveryCooldownKey): RecoveryCooldown {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) || "null") as RecoveryCooldown | null;
    if (saved && Date.now() - saved.first < 86_400_000) return saved;
  } catch {
    // Storage unavailable: fall back to an in-memory limit for this page.
  }
  return { count: 0, until: 0, first: Date.now() };
}

// Starts the next wait step after an email was sent, and returns it.
function startCooldown(key: string): RecoveryCooldown {
  const previous = readRecoveryCooldown(key);
  const step = recoveryCooldownSteps[Math.min(previous.count, recoveryCooldownSteps.length - 1)];
  const next = { count: previous.count + 1, until: Date.now() + step * 1000, first: previous.count ? previous.first : Date.now() };
  try {
    window.localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // Storage unavailable: the limit still applies until the page is closed.
  }
  return next;
}

function formatCountdown(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}
const pendingNewsletterConsentKey = "kmerhosting_dash_pending_newsletter_opt_in";

function requestedProduct(): Product | null {
  if (typeof window === "undefined") return null;
  const service = new URLSearchParams(window.location.search).get("service");
  return service === "domain" || service === "emails" || service === "lxc" || service === "hosting" ? service : null;
}

function rememberRequestedProduct() {
  captureRequestedReturnPath();
  const product = requestedProduct();
  if (product) window.sessionStorage.setItem(productContextKey, product);
}

function pendingProduct(): Product | null {
  if (typeof window === "undefined") return null;
  const product = window.sessionStorage.getItem(productContextKey);
  return product === "domain" || product === "emails" || product === "lxc" || product === "hosting" ? product : null;
}

// Set when a password reset succeeds in this tab, so coming back to /reset-password/ (Back,
// a reload, a second tab state) shows that the password changed instead of an expired link.
const passwordResetDoneKey = "kmerhosting_dash_password_reset_done";

function markPasswordResetDone() {
  try { window.sessionStorage.setItem(passwordResetDoneKey, String(Date.now())); } catch { /* storage off */ }
}

function passwordResetJustDone() {
  try {
    const at = Number(window.sessionStorage.getItem(passwordResetDoneKey) || 0);
    return at > 0 && Date.now() - at < 30 * 60_000;
  } catch {
    return false;
  }
}

// The account whose recovery link was accepted in this tab. Supabase marks a session opened with a
// token hash as "otp", like any other email link, so the session alone does not tell.
const recoveryUserKey = "kmerhosting_dash_recovery_user";
let recoveryUser: { id: string; at: number } | null = null;

function markRecoveryUser(id: string | undefined) {
  recoveryUser = id ? { id, at: Date.now() } : null;
  try {
    if (recoveryUser) window.sessionStorage.setItem(recoveryUserKey, JSON.stringify(recoveryUser));
    else window.sessionStorage.removeItem(recoveryUserKey);
  } catch { /* storage off */ }
}

function isRecoveryUser(id: unknown) {
  let saved = recoveryUser;
  try { saved ??= JSON.parse(window.sessionStorage.getItem(recoveryUserKey) || "null"); } catch { /* storage off */ }
  return Boolean(saved && typeof id === "string" && saved.id === id && Date.now() - saved.at < 60 * 60_000);
}

/** A session opened by a recovery link. The expiry is left to Supabase, not the device clock. */
async function hasRecoverySession() {
  const { data, error } = await supabaseBrowser.auth.getClaims(undefined, { allowExpired: true });
  if (error) return false;
  if (isRecoveryUser(data?.claims?.sub)) return true;
  const amr = Array.isArray(data?.claims?.amr) ? data.claims.amr : [];
  return amr.some((entry) => entry && typeof entry === "object" && "method" in entry && entry.method === "recovery");
}

/** Supabase refused the link itself: expired, already used or unknown. Other errors are shown as they are. */
function recoveryLinkSpent(error: { status?: number; code?: string; message?: string }) {
  if (error.code && ["otp_expired", "otp_disabled", "flow_state_expired", "flow_state_not_found"].includes(error.code)) return true;
  return error.status === 403 || /expired|invalid/i.test(error.message || "");
}

function failure(error: unknown) {
  if (error instanceof DashAuthError) return error.message;
  const message = error instanceof Error ? error.message : "";
  if (isWeakPassword(error)) return passwordRule(currentDashCopy().locale);
  const guard = signupEmailErrorFromServer(message);
  if (guard) return tr(guard);
  if (/captcha|turnstile/i.test(message)) {
    return "Bot verification could not be validated. Complete the verification again and retry.";
  }
  if (/rate.?limit|too many requests/i.test(message)) {
    return "Too many authentication attempts. Wait a moment and try again.";
  }
  if (
    /known breach data|password safety verification/i.test(message)
  ) {
    return message;
  }
  return "Something went wrong. Try again.";
}

function authMethodLabel(method: LastAuthHint["method"], emailLabel: string) {
  return method === "email" ? emailLabel : method === "google" ? "Google" : "GitHub";
}

export function AuthScreen(props: { mode: AuthMode }) {
  const openLink = useSessionLink();
  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref")?.trim().toUpperCase();
    if (ref && /^[A-Z0-9]{4,20}$/.test(ref)) {
      window.sessionStorage.setItem(pendingReferralKey, ref);
      rememberReferralSub(params);
    }
  });
  const __dashCopy = currentDashCopy;
  const __dashTheme = useDashTheme();
  const ui = () => __dashCopy().copy.strings;
  const authLocaleCopy = () => authCopy(__dashCopy().locale);
  const [notice, setNotice] = createSignal<Notice>(null);
  // Notices pop up as floating toasts.
  createToastOnChange(() => notice()?.text, (text) => ({ kind: notice()?.kind ?? "info", title: text }));
  const [submitting, setSubmitting] = createSignal(false);
  const [socialSubmitting, setSocialSubmitting] = createSignal<"github" | "google" | null>(null);
  // Email a confirmation link was just sent to. Submitting the form again for
  // the same address would start a new PKCE flow, and a rejected retry deletes
  // the code verifier the link already sent depends on.
  const [confirmationSentTo, setConfirmationSentTo] = createSignal("");
  // Sign-in with an unverified email: send a new link as soon as a fresh bot check is ready.
  const [autoResend, setAutoResend] = createSignal(false);
  const [recoveryCooldown, setRecoveryCooldown] = createSignal<RecoveryCooldown>({ count: 0, until: 0, first: 0 });
  const [nowMs, setNowMs] = createSignal((Date.now()));
  createEffect(on([() => props.mode], () => {
    setAutoResend(false);
    setConfirmationSentTo("");
    if (props.mode !== "forgot-password" && props.mode !== "register") return;
    // Read after hydration so the server-rendered button label stays the same.
    const timer = window.setTimeout(() => {
      setNowMs(Date.now());
      setRecoveryCooldown(readRecoveryCooldown(props.mode === "register" ? signupCooldownKey : recoveryCooldownKey));
      if (props.mode === "register") {
        // Keep the "Check your email" panel after a refresh while the link is still fresh.
        try {
          const pending = window.sessionStorage.getItem(signupPendingKey) || "";
          if (pending) setConfirmationSentTo(pending);
        } catch {
          // Storage unavailable: the form is shown again.
        }
      }
    }, 0);
    onCleanup(() => window.clearTimeout(timer));
  }));
  const recoveryWait = () => Math.max(0, Math.ceil((recoveryCooldown().until - nowMs()) / 1000));
  createEffect(on([() => recoveryCooldown().until], () => {
    if (recoveryCooldown().until <= Date.now()) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    onCleanup(() => window.clearInterval(timer));
  }));
  const router = useRouter();
  const copy = () => authLocaleCopy().modes[props.mode];
  const copyrightYear = new Date().getFullYear();
  const [registrationTimezone, setRegistrationTimezone] = createSignal("UTC");
  const [registrationCountry, setRegistrationCountry] = createSignal<CountryOption | null>(null);
  // Calling code of the phone number, digits only. Follows the selected country until the customer edits it.
  const [registrationCallingCode, setRegistrationCallingCode] = createSignal("");
  const [callingCodeEdited, setCallingCodeEdited] = createSignal(false);
  const selectRegistrationCountry = (country: CountryOption | null) => {
    setRegistrationCountry(country);
    if (!callingCodeEdited()) setRegistrationCallingCode(callingCodeForCountry(country?.id));
  };
  const callingCodeMismatch = () => !callingCodeMatchesCountry(normalizeCallingCode(registrationCallingCode()), registrationCountry()?.id);
  const [registrationExpanded, setRegistrationExpanded] = createSignal(false);
  const [newsletterOptIn, setNewsletterOptIn] = createSignal(false);
  const [lastAuthHint, setLastAuthHint] = createSignal<LastAuthHint | null>(null);
  const [oauthRecoveryProvider, setOAuthRecoveryProvider] = createSignal<"google" | "github" | null>(null);
  const [captchaToken, setCaptchaToken] = createSignal<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = createSignal(0);
  const [recoveryReady, setRecoveryReady] = createSignal(props.mode !== "reset-password");
  // Reset page: the recovery link could not be used (expired, already used or invalid).
  const [recoveryFailed, setRecoveryFailed] = createSignal(false);
  // Once the new password is saved the page never goes back to the expired-link state.
  const [recoveryDone, setRecoveryDone] = createSignal(false);
  const failRecovery = () => {
    if (recoveryDone()) return;
    setRecoveryReady(false);
    setRecoveryFailed(true);
  };
  // Reset page: the link's token hash, used only when the new password is sent.
  let pendingRecoveryHash: string | null = null;
  // Forgot page: the address a recovery link was requested for, shown instead of the form.
  const [recoverySentTo, setRecoverySentTo] = createSignal<string | null>(null);
  const extra = () => authExtraCopy(currentDashCopy().locale);

  createEffect(on([() => props.mode], () => {
  if (props.mode !== "register") return;
  const timer = window.setTimeout(() => {
    const locale = detectBrowserLocale();
    setRegistrationTimezone(locale.timezone);
    selectRegistrationCountry(locale.country);
  }, 0);
  onCleanup(() => window.clearTimeout(timer));
}));

  const [activeSessionPrompt, setActiveSessionPrompt] = createSignal(false);
  // Someone who already has a session is offered the Dashboard, but may stay to use another account.
  createEffect(on([() => props.mode], () => {
    if (props.mode !== "login" && props.mode !== "register") return;
    let active = true;
    void hasDashSession().then((signedIn) => { if (active && signedIn) setActiveSessionPrompt(true); }).catch(() => undefined);
    onCleanup(() => { active = false; });
  }));

  createEffect(on([() => props.mode], () => {
    const timer = window.setTimeout(() => {
      setLastAuthHint(props.mode === "login" ? readLastAuthHint() : null);
    }, 0);
    onCleanup(() => window.clearTimeout(timer));
  }));

  createEffect(on([() => props.mode], () => {
    if (props.mode !== "reset-password" || typeof window === "undefined") return;
    let active = true;
    const prepareRecovery = async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const code = params.get("code");
        // Recovery emails link here with a token hash on dash.kmerhosting.com;
        // older emails still carry a PKCE code.
        const tokenHash = params.get("token_hash");
        if (!tokenHash && !code && passwordResetJustDone()) {
          if (active) setRecoveryDone(true);
          return;
        }
        if (tokenHash) {
          // The link works once. Mail security scanners open links (some run the page), so
          // it is only used when the new password is sent, never when the page opens.
          pendingRecoveryHash = tokenHash;
          if (active) setRecoveryReady(true);
          return;
        }
        if (code) {
          const { data, error } = await supabaseBrowser.auth.exchangeCodeForSession(code);
          if (error) throw error;
          markRecoveryUser(data.user?.id);
          window.history.replaceState({}, "", "/reset-password/");
        }
        if (!(await hasRecoverySession())) throw new Error("This password recovery link is invalid or has expired.");
        if (active) setRecoveryReady(true);
      } catch {
        if (active) failRecovery();
      }
    };
    void prepareRecovery();
    onCleanup(() => { active = false; });
  }));

  createEffect(on([() => props.mode], () => {
    if (props.mode !== "login" || typeof window === "undefined") return;
    const provider = new URLSearchParams(window.location.search).get("oauth_recovery");
    if (provider !== "google" && provider !== "github") return;
    const recoveryProvider = provider as "google" | "github";
    const timer = window.setTimeout(() => setOAuthRecoveryProvider(recoveryProvider), 0);
    onCleanup(() => window.clearTimeout(timer));
  }));

  createEffect(on([() => props.mode], () => {
    if (props.mode !== "login") return;
    if (new URLSearchParams(window.location.search).get("email_confirmed") !== "1") return;
    const timer = window.setTimeout(() => {
      setNotice({
        kind: "success",
        text: "Your email is confirmed. Sign in with your email and password to open your account.",
      });
    }, 0);
    onCleanup(() => window.clearTimeout(timer));
  }));

  createEffect(on([() => props.mode, oauthRecoveryProvider], () => {
    if (props.mode !== "login" || !oauthRecoveryProvider()) return;
    const timer = window.setTimeout(() => {
      setNotice({
        kind: "info",
        text: `This email already has a KmerHosting account. Enter that account's email and password below. ${oauthRecoveryProvider() === "google" ? "Google" : "GitHub"} will open automatically afterwards to finish connecting it.`,
      });
    }, 0);
    onCleanup(() => window.clearTimeout(timer));
  }));

  const attachPendingReferral = async () => {
    const referralCode = window.sessionStorage.getItem(pendingReferralKey);
    if (!referralCode) return;
    const referralSub = window.sessionStorage.getItem(pendingReferralSubKey) || undefined;
    await dashAuth("/account/referral/attach", { referralCode, referralSub });
    window.sessionStorage.removeItem(pendingReferralKey);
    window.sessionStorage.removeItem(pendingReferralSubKey);
  };

  const socialLogin = async (provider: "github" | "google") => {
    setNotice(null);
    if (props.mode === "login" && oauthRecoveryProvider() === provider) {
      setNotice({
        kind: "info",
        text: `Use the existing email and password fields below first. ${provider === "google" ? "Google" : "GitHub"} will be connected automatically after that sign-in.`,
      });
      return;
    }
    setSocialSubmitting(provider);
    try {
      rememberRequestedProduct();
      window.sessionStorage.setItem(pendingOAuthProviderKey, provider);
      if (props.mode === "register") window.sessionStorage.setItem(pendingNewsletterConsentKey, newsletterOptIn() ? "1" : "0");
      else window.sessionStorage.removeItem(pendingNewsletterConsentKey);
      const { data, error } = await supabaseBrowser.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/auth/callback/` },
      });
      if (error || !data.url) throw error || new Error("OAuth is unavailable.");
      window.location.assign(data.url);
    } catch (error) {
      window.sessionStorage.removeItem(pendingOAuthProviderKey);
      setNotice({ kind: "error", text: failure(error) });
      setSocialSubmitting(null);
    }
  };

  const continueProviderRecovery = async () => {
    const provider = window.sessionStorage.getItem(pendingProviderRecoveryKey);
    if (provider !== "github" && provider !== "google") return false;
    window.sessionStorage.setItem("kmerhosting_dash_pending_link_provider", provider);
    const { data, error } = await supabaseBrowser.auth.linkIdentity({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback/` },
    });
    if (error || !data.url) throw error || new Error("Unable to continue provider linking.");
    // Keep the recovery marker until the callback succeeds so a cancelled or
    // failed provider flow can be retried without losing the user's intent.
    window.location.assign(data.url);
    return true;
  };

  const completeSignIn = async (fallback: string, options: { replace?: boolean } = {}) => {
    const go = (path: string) => (options.replace ? router.replace(path) : router.push(path));
    rememberRequestedProduct();
    if (await needsMfaChallenge()) {
      saveMfaContinuation({ kind: "password", fallback });
      go("/mfa/");
      return;
    }
    const product = pendingProduct();
    if (await continueProviderRecovery()) return;
    const returnPath = pendingReturnPath();
    if (!product) {
      if (returnPath) {
        clearPendingReturnPath();
        go(returnPath);
      } else {
        go(fallback);
      }
      return;
    }
    const launch = await dashAuth<{ authorizeUrl: string }>("/sso/launch", { product });
    window.sessionStorage.removeItem(productContextKey);
    openLink({ url: launch.authorizeUrl });
  };

  createEffect(on([() => completeSignIn, () => props.mode], () => {
    if (props.mode !== "login") return;
    const resume = new URLSearchParams(window.location.search).get("mfa_resume");
    const continuation = readMfaContinuation();
    if (resume !== "1" || continuation?.kind !== "password") return;
    const fallback = continuation.fallback || "/";
    clearMfaContinuation();
    void completeSignIn(fallback).catch((error) => {
      setNotice({ kind: "error", text: failure(error) });
    });
  }));

  const submit = async (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email") || "").trim().toLowerCase();
    const password = String(values.get("password") || "");
    const confirmation = String(values.get("confirmPassword") || "");

    setNotice(null);
    setSubmitting(true);
    try {
      rememberRequestedProduct();
      const confirmationNotice = "Check your email and use the confirmation link to finish creating your KmerHosting account.";
      if (props.mode === "register" && confirmationSentTo() && confirmationSentTo() === email) {
        setNotice({ kind: "success", text: confirmationNotice });
        return;
      }
      if (authCaptchaEnabled && !captchaToken() && (props.mode === "login" || props.mode === "register" || props.mode === "forgot-password")) {
        throw new DashAuthError("Complete the bot verification and try again.", "captcha_required");
      }

      if (props.mode === "register") {
        const emailProblem = signupEmailProblem(email);
        if (emailProblem) throw new DashAuthError(tr(emailProblem), "email_rejected");
        if (password !== confirmation) {
          throw new DashAuthError("The passwords do not match.", "password_mismatch");
        }
        await assertSafePassword(password, __dashCopy().locale);
        const locale = detectBrowserLocale();
        // The country is saved explicitly as an ISO code; nothing is guessed from the browser here.
        const normalized = normalizeCustomerCountry({ country: registrationCountry()?.id, callingCode: registrationCallingCode() });
        if (!normalized.ok) {
          throw new DashAuthError(
            tr(normalized.problem === "country_required" ? "Choose your country." : "Enter a valid country calling code, for example 237."),
            normalized.problem,
          );
        }
        const fullName = String(values.get("fullName") || "").trim();
        const phone = String(values.get("phone") || "").trim();
        // The visitor's language (kh_locale cookie, then the browser) becomes the profile language.
        const language = signupLanguage();
        const { data, error } = await supabaseBrowser.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback/`,
            captchaToken: captchaToken() || undefined,
            data: {
              full_name: fullName,
              phone,
              // country: ISO 3166-1 alpha-2 (CM). country_code: phone calling code, digits only (237).
              country_code: normalized.callingCode,
              country: normalized.country,
              timezone: locale.timezone || registrationTimezone(),
              source: "kmerhosting_dash",
              newsletter_opt_in: newsletterOptIn(),
              preferred_language: language.language,
              preferred_language_source: language.source,
            },
          },
        });
        if (error) {
          reportSignupFailure(email, error);
          throw error;
        }
        if (data.session) {
          await dashAuth("/auth/profile/ensure", ensureLanguageBody());
          await attachPendingReferral();
          saveLastAuthHint("email", email);
          await completeSignIn("/?view=getting-started");
        } else {
          setConfirmationSentTo(email);
          try {
            window.sessionStorage.setItem(signupPendingKey, email);
          } catch {
            // Storage unavailable: the panel stays until the page is closed.
          }
          setNowMs(Date.now());
          setRecoveryCooldown(startCooldown(signupCooldownKey));
          setNotice({ kind: "success", text: confirmationNotice });
        }
        return;
      }

      if (props.mode === "forgot-password") {
        const { error } = await supabaseBrowser.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password/`,
          captchaToken: captchaToken() || undefined,
        });
        if (error) throw error;
        setNowMs(Date.now());
        setRecoveryCooldown(startCooldown(recoveryCooldownKey));
        setRecoverySentTo(email);
        return;
      }

      if (props.mode === "reset-password") {
        if (recoveryDone()) return;
        if (!recoveryReady()) throw new DashAuthError("Open the password recovery link sent to your email first.", "recovery_required");
        if (password !== confirmation) {
          throw new DashAuthError("The new passwords do not match.", "password_mismatch");
        }
        await assertSafePassword(password, __dashCopy().locale);
        if (pendingRecoveryHash) {
          const { data: verified, error: verifyError } = await supabaseBrowser.auth.verifyOtp({ token_hash: pendingRecoveryHash, type: "recovery" });
          if (!verifyError && verified.session) markRecoveryUser(verified.user?.id);
          // Already used in this browser (a second try): its recovery session still counts.
          if (verifyError && !(await hasRecoverySession())) {
            if (recoveryLinkSpent(verifyError)) {
              failRecovery();
              return;
            }
            throw verifyError;
          }
          pendingRecoveryHash = null;
          window.history.replaceState({}, "", "/reset-password/");
          if (!(await hasRecoverySession())) {
            failRecovery();
            return;
          }
        }
        const { data, error } = await supabaseBrowser.auth.updateUser({ password });
        if (error) throw error;
        // The password is saved: from here on the page only confirms it, whatever comes next.
        pendingRecoveryHash = null;
        markRecoveryUser(undefined);
        markPasswordResetDone();
        reportLoginAttempt("password_reset", "success", data.user.email || "");
        setRecoveryFailed(false);
        setRecoveryDone(true);
        if (window.location.search) window.history.replaceState({}, "", "/reset-password/");
        saveLastAuthHint("email", data.user.email);
        // Other devices lose their session; a failure here does not undo the new password.
        await supabaseBrowser.auth.signOut({ scope: "others" }).catch(() => undefined);
        await dashAuth("/auth/profile/ensure", ensureLanguageBody()).catch(() => undefined);
        await completeSignIn("/", { replace: true });
        return;
      }

      const { error } = await supabaseBrowser.auth.signInWithPassword({
        email,
        password,
        options: { captchaToken: captchaToken() || undefined },
      });
      reportLoginAttempt("password", error ? "failure" : "success", email, error?.code || "");
      if (error?.code === "email_not_confirmed") {
        // The bot check token was spent by the sign-in and works once, so a link cannot be sent
        // here. The "Check your email" panel runs a new check, sends the link and can resend it.
        setCaptchaToken(null);
        setNowMs(Date.now());
        setRecoveryCooldown(readRecoveryCooldown(signupCooldownKey));
        setConfirmationSentTo(email);
        // A link sent moments ago is still on its way: the panel shows when to ask again.
        setAutoResend(resendWait() <= 0);
        setNotice({ kind: "info", text: "Your email is not verified. Open the confirmation link we send you to finish creating your account." });
        return;
      }
      if (error) throw new DashAuthError("Email or password is invalid.", "invalid_credentials");
      // The confirmation link normally creates the Dash profile in the
      // callback. When that hand-off did not complete (link opened in another
      // browser, verifier lost), this sign-in is the first session the account
      // gets, so the profile is ensured here as well. The call is idempotent.
      await dashAuth("/auth/profile/ensure", ensureLanguageBody());
      await attachPendingReferral();
      saveLastAuthHint("email", email);
      await completeSignIn("/");
    } catch (error) {
      setNotice({ kind: "error", text: failure(error) });
      setCaptchaResetKey((value) => value + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const confirmCopy = () => authConfirmCopy(__dashCopy().locale);
  const showConfirmation = () => (props.mode === "register" || props.mode === "login") && Boolean(confirmationSentTo());
  const resendWait = () => recoveryWait();

  const resendConfirmation = async () => {
    if (!confirmationSentTo() || resendWait() > 0) return;
    setNotice(null);
    setSubmitting(true);
    try {
      if (authCaptchaEnabled && !captchaToken()) {
        throw new DashAuthError("Complete the bot verification and try again.", "captcha_required");
      }
      const { error } = await supabaseBrowser.auth.resend({
        type: "signup",
        email: confirmationSentTo(),
        options: { emailRedirectTo: `${window.location.origin}/auth/callback/`, captchaToken: captchaToken() || undefined },
      });
      if (error) throw error;
      setNowMs(Date.now());
      setRecoveryCooldown(startCooldown(signupCooldownKey));
      setNotice({ kind: "success", text: confirmCopy().resent });
    } catch (error) {
      setNotice({ kind: "error", text: failure(error) });
    } finally {
      setCaptchaResetKey((value) => value + 1);
      setSubmitting(false);
    }
  };

  createEffect(on([autoResend, captchaToken, submitting], () => {
    if (!autoResend() || submitting() || !confirmationSentTo()) return;
    if (authCaptchaEnabled && !captchaToken()) return;
    setAutoResend(false);
    void resendConfirmation();
  }));

  const resendRecovery = async () => {
    const email = recoverySentTo();
    if (!email || recoveryWait() > 0) return;
    setNotice(null);
    setSubmitting(true);
    try {
      if (authCaptchaEnabled && !captchaToken()) {
        throw new DashAuthError("Complete the bot verification and try again.", "captcha_required");
      }
      const { error } = await supabaseBrowser.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password/`,
        captchaToken: captchaToken() || undefined,
      });
      if (error) throw error;
      setNowMs(Date.now());
      setRecoveryCooldown(startCooldown(recoveryCooldownKey));
    } catch (error) {
      setNotice({ kind: "error", text: failure(error) });
    } finally {
      setCaptchaResetKey((value) => value + 1);
      setSubmitting(false);
    }
  };

  const changeConfirmationEmail = () => {
    setAutoResend(false);
    setConfirmationSentTo("");
    setNotice(null);
    try {
      window.sessionStorage.removeItem(signupPendingKey);
    } catch {
      // Storage unavailable: nothing to clear.
    }
  };

  const showSocials = () => (props.mode === "login" || props.mode === "register") && !showConfirmation();
  const showAuthSwitcher = () => props.mode === "login" || props.mode === "register";
  const socialCopy = () => authSocialCopy(__dashCopy().locale);
  const switchAuthMode = (event: MouseEvent) => {
    // Preserve native link behavior for new-tab and modified clicks.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    const query = window.location.search;
    router.push(`${props.mode === "login" ? "/register/" : "/login/"}${query}`);
  };

  return (
    <div class="account-auth-shell">
      <PromoBanner locale={__dashCopy().locale} surface="dash" />
      <AuthLanguageMenu locale={__dashCopy().locale as KmerLocale} label={COMMON_MESSAGES[__dashCopy().locale as keyof typeof COMMON_MESSAGES]?.language ?? "Language"} />
      <Button class="account-auth-theme-toggle" kind="ghost" size="sm" hasIconOnly renderIcon={__dashTheme.isDark ? Sun : Moon} tooltipPosition="bottom" onClick={__dashTheme.toggleTheme} iconDescription={__dashTheme.isDark ? __dashCopy().copy.useLightTheme : __dashCopy().copy.useDarkTheme} />
      <Modal
        open={activeSessionPrompt()}
        size="xs"
        modalHeading={authSessionCopy(__dashCopy().locale).title}
        primaryButtonText={authSessionCopy(__dashCopy().locale).go}
        secondaryButtonText={authSessionCopy(__dashCopy().locale).stay}
        onRequestSubmit={() => router.push("/")}
        onRequestClose={() => setActiveSessionPrompt(false)}
        onSecondarySubmit={() => setActiveSessionPrompt(false)}
      >
        <p>{authSessionCopy(__dashCopy().locale).body}</p>
      </Modal>
      <main id="auth-main" class="account-auth-main">
        <Grid fullWidth class="account-auth-grid">
          <Column sm={4} md={8} lg={{ span: 12, offset: 2 }}>
            <Layer withBackground class="account-auth-panel">
              <section class="account-auth-intro" aria-label={authLocaleCopy().accountAria}>
                <a class="account-auth-brand" href="https://kmerhosting.com" target="_blank" rel="noreferrer" aria-label={authLocaleCopy().websiteAria}>
                  <Image
                    src="/brand/logo_transparent_white.png"
                    alt="KmerHosting"
                    width={40}
                    height={40}
                    priority
                  />
                </a>

                <AuthShowcase />

                <div class="account-auth-footer">
                  <span>© {copyrightYear} KmerHosting</span>
                  <AuthSupportMenu label={__dashCopy().copy.support} liveChat={ui().liveChat} liveChatFailed={ui().liveChatLoadFailed} closeLabel={ui().close} class="account-auth-support-menu--brand" />
                </div>
              </section>

              <section class="account-auth-controls" aria-label={copy().title}>
                <div class="account-auth-mobile-heading">
                  <h1>{props.mode === "reset-password" && recoveryDone() ? extra().passwordChanged : props.mode === "reset-password" && recoveryFailed() ? extra().linkExpired : props.mode === "forgot-password" && recoverySentTo() ? extra().checkEmail : copy().title}</h1>
                </div>

                {showAuthSwitcher() ? (
                  <nav class="account-auth-switcher" aria-label={authLocaleCopy().authenticationMode}>
                    {/* Fixed order on both pages: sign in first, create account second. Only the
                        highlight moves, so the two entries never swap places. */}
                    {([
                      { target: "login", href: "/login/", label: __dashCopy().copy.signIn },
                      { target: "register", href: "/register/", label: __dashCopy().copy.createAccount },
                    ] as const).map((entry) => entry.target === props.mode ? (
                      <span class="account-auth-switcher-current" aria-current="page">
                        {entry.label}
                      </span>
                    ) : (
                      <Link href={entry.href} onClick={switchAuthMode}>
                        {entry.label}
                      </Link>
                    ))}
                  </nav>
                ) : null}


                {props.mode === "register" && !showConfirmation() ? (
                  <div class="account-auth-newsletter-consent">
                    <Checkbox
                      id="register-newsletter-opt-in"
                      checked={newsletterOptIn()}
                      onChange={(_event, { checked }) => setNewsletterOptIn(checked)}
                      labelText={__dashCopy().locale === "fr"
                        ? "Je souhaite recevoir la newsletter et les annonces commerciales de KmerHosting par e-mail (facultatif)."
                        : "I want to receive the KmerHosting newsletter and promotional updates by email (optional)."}
                    />
                  </div>
                ) : null}

                {showSocials() ? (
                  <div class="account-auth-socials">
                    <Button
                      class="account-auth-provider-button"
                      kind="tertiary"
                      size="md"
                      disabled={Boolean(socialSubmitting())}
                      onClick={() => void socialLogin("google")}
                    >
                      {props.mode === "login" && lastAuthHint()?.method === "google" ? <span class="account-auth-last-badge" title={lastAuthHint()!.emailHint || undefined}>{authLocaleCopy().lastUsed}</span> : null}
                      <span class="account-auth-provider-label">
                        <Image
                          src="https://developers.google.com/static/identity/images/g-logo.png"
                          alt=""
                          width={18}
                          height={18}
                          unoptimized
                        />
                        {socialSubmitting() === "google" ? `${authLocaleCopy().opening} Google…` : socialCopy().withProvider("Google", props.mode === "register")}
                      </span>
                    </Button>
                    <Button
                      class="account-auth-provider-button"
                      kind="tertiary"
                      size="md"
                      disabled={Boolean(socialSubmitting())}
                      onClick={() => void socialLogin("github")}
                    >
                      {props.mode === "login" && lastAuthHint()?.method === "github" ? <span class="account-auth-last-badge" title={lastAuthHint()!.emailHint || undefined}>{authLocaleCopy().lastUsed}</span> : null}
                      <span class="account-auth-provider-label">
                        <LogoGithub size={18} aria-hidden="true" />
                        {socialSubmitting() === "github" ? `${authLocaleCopy().opening} GitHub…` : socialCopy().withProvider("GitHub", props.mode === "register")}
                      </span>
                    </Button>
                    {socialSubmitting() ? <InlineLoading description={socialCopy().opening} /> : null}
                    <div class="account-auth-divider">
                      <span>{props.mode === "register" ? `${authLocaleCopy().orEmail.replace("continue", authLocaleCopy().signUp.toLowerCase())}` : authLocaleCopy().orEmail}</span>
                    </div>
                  </div>
                ) : null}

                {showConfirmation() ? (
                  <div class="account-auth-confirmation" role="status" aria-live="polite">
                    <span class="account-auth-confirmation__icon" aria-hidden="true"><Email size={24} /></span>
                    <h2>{confirmCopy().title}</h2>
                    <p>{confirmCopy().sentTo}</p>
                    <p class="account-auth-confirmation__email">{confirmationSentTo()}</p>
                    <p class="account-auth-confirmation__tips">{confirmCopy().tips}</p>
                    {resendWait() <= 0 ? <AuthTurnstile onToken={setCaptchaToken} resetKey={captchaResetKey()} /> : null}
                    <div class="account-auth-submit-row">
                      <Button
                        kind="secondary"
                        size="md"
                        renderIcon={Email}
                        disabled={submitting() || resendWait() > 0 || (authCaptchaEnabled && !captchaToken())}
                        onClick={() => void resendConfirmation()}
                      >
                        {resendWait() > 0 ? `${confirmCopy().resendIn} ${formatCountdown(resendWait())}` : confirmCopy().resend}
                      </Button>
                      {submitting() ? <InlineLoading description={authLocaleCopy().processing} /> : null}
                    </div>
                    <Link href={props.mode === "login" ? "/login/" : "/register/"} onClick={(event) => { event.preventDefault(); changeConfirmationEmail(); }}>{confirmCopy().change}</Link>
                  </div>
                ) : props.mode === "reset-password" && recoveryDone() ? (
                  <div class="account-auth-confirmation account-auth-reset-done" role="status" aria-live="polite">
                    <span class="account-auth-confirmation__icon" aria-hidden="true"><CheckmarkFilled size={24} /></span>
                    <p>{extra().passwordChangedBody}</p>
                    <div class="account-auth-submit-row">
                      <Button size="md" renderIcon={Dashboard} disabled={submitting()} onClick={() => void completeSignIn("/", { replace: true }).catch((error) => setNotice({ kind: "error", text: failure(error) }))}>{extra().continueLabel}</Button>
                      {submitting() ? <InlineLoading description={authLocaleCopy().processing} /> : null}
                    </div>
                  </div>
                ) : props.mode === "reset-password" && recoveryFailed() ? (
                  <div class="account-auth-expired" role="status" aria-live="polite">
                    <div class="account-auth-submit-row">
                      <Button href="/forgot-password/" size="md" renderIcon={Email}>{extra().sendNewLink}</Button>
                    </div>
                  </div>
                ) : props.mode === "forgot-password" && recoverySentTo() ? (
                  <div class="account-auth-confirmation account-auth-recovery" role="status" aria-live="polite">
                    <span class="account-auth-confirmation__icon" aria-hidden="true"><Email size={24} /></span>
                    <p>{extra().recoverySentTo}</p>
                    <p class="account-auth-confirmation__email">{recoverySentTo()}</p>
                    {recoveryWait() <= 0 ? <AuthTurnstile onToken={setCaptchaToken} resetKey={captchaResetKey()} /> : null}
                    <div class="account-auth-submit-row">
                      <Button
                        kind="secondary"
                        size="md"
                        renderIcon={Email}
                        disabled={submitting() || recoveryWait() > 0 || (authCaptchaEnabled && !captchaToken())}
                        onClick={() => void resendRecovery()}
                      >
                        {recoveryWait() > 0 ? `${extra().resendIn} ${formatCountdown(recoveryWait())}` : extra().resendLink}
                      </Button>
                      {submitting() ? <InlineLoading description={authLocaleCopy().processing} /> : null}
                    </div>
                    <Link href="/forgot-password/" onClick={(event) => { event.preventDefault(); setRecoverySentTo(null); setNotice(null); }}>{authLocaleCopy().useAnotherEmail}</Link>
                  </div>
                ) : (
                <Form class="account-auth-form" onSubmit={submit}>
                  {props.mode === "login" || props.mode === "register" || props.mode === "forgot-password" ? (
                    <div class="account-auth-email-field">
                      {props.mode === "login" && lastAuthHint()?.method === "email" ? <span class="account-auth-last-badge" title={lastAuthHint()!.emailHint || undefined}>{authLocaleCopy().lastUsed}</span> : null}
                      <TextInput
                        id="email"
                        name="email"
                        labelText={authLocaleCopy().emailAddress}
                        hideLabel
                        placeholder={authLocaleCopy().emailAddress}
                        leadingIcon={<Email size={16} />}
                        type="email"
                        size="md"
                        autocomplete="email"
                        required
                        onChange={(event) => {
                          if (props.mode === "register" && event.currentTarget.value.length > 0) {
                            setRegistrationExpanded(true);
                          }
                        }}
                      />
                    </div>
                  ) : null}

                  {props.mode === "register" && registrationExpanded() ? (
                    <>
                      <TextInput
                        id="full-name"
                        name="fullName"
                        labelText={authLocaleCopy().fullName}
                        hideLabel
                        placeholder={authLocaleCopy().fullName}
                        leadingIcon={<UserAvatar size={16} />}
                        helperText={authLocaleCopy().billingOnly}
                        size="md"
                        autocomplete="name"
                        required
/>
<ComboBox
  id="registration-country"
                          titleText={authLocaleCopy().country}
  hideLabel
  helperText={registrationTimezone() !== "UTC" ? authLocaleCopy().detectedTimezone.replace("{{timezone}}", registrationTimezone()) : authLocaleCopy().detectedAutomatically}
  placeholder={authLocaleCopy().country}
  items={COUNTRY_OPTIONS}
  selectedItem={registrationCountry()}
  itemToString={flaggedOptionText}
  shouldFilterItem={flaggedOptionFilter((item) => item.search)}
  onChange={({ selectedItem }) => selectRegistrationCountry(selectedItem ?? null)}
/>
<div class="account-auth-phone-row">
                        <TextInput
                          id="country-code"
                          name="countryCode"
                          labelText={extra().callingCode}
                          hideLabel
                          leadingIcon={<Phone size={16} />}
                          type="tel"
                          inputMode="numeric"
                          size="md"
                          autocomplete="tel-country-code"
                          placeholder="+237"
                          value={registrationCallingCode() ? `+${registrationCallingCode()}` : ""}
                          onInput={(event) => { setCallingCodeEdited(true); setRegistrationCallingCode(normalizeCallingCode(event.currentTarget.value)); }}
                          invalid={callingCodeMismatch()}
                          invalidText={tr("This calling code does not match the selected country.")}
                        />
                        <TextInput
                          id="phone"
                          name="phone"
                          labelText={extra().phoneNumber}
                          hideLabel
                          placeholder={`${extra().phoneNumber} (${authLocaleCopy().optional.toLowerCase()})`}
                          type="tel"
                          inputMode="tel"
                          size="md"
                          autocomplete="tel-national"
                        />
                      </div>
                      <PasswordInput
                        id="password"
                        name="password"
                        labelText={authLocaleCopy().password}
                        hideLabel
                        placeholder={authLocaleCopy().password}
                        leadingIcon={<Password size={16} />}
                        showPasswordLabel={tr("Show password")}
                        hidePasswordLabel={tr("Hide password")}
                        helperText={passwordRule(__dashCopy().locale)}
                        trailingActions={<NewPasswordActions />}
                        size="md"
                        autocomplete="new-password"
                        required
                      />
                      <PasswordInput
                        id="confirm-password"
                        name="confirmPassword"
                        labelText={authLocaleCopy().confirmPassword}
                        hideLabel
                        placeholder={authLocaleCopy().confirmPassword}
                        leadingIcon={<Password size={16} />}
                        showPasswordLabel={tr("Show password")}
                        hidePasswordLabel={tr("Hide password")}
                        size="md"
                        autocomplete="new-password"
                        required
                      />
                    </>
                  ) : null}

                  {props.mode === "login" || props.mode === "reset-password" ? (
                    <PasswordInput
                      id="password"
                      name="password"
                      labelText={props.mode === "reset-password" ? authLocaleCopy().newPassword : authLocaleCopy().password}
                      hideLabel
                      placeholder={props.mode === "reset-password" ? authLocaleCopy().newPassword : authLocaleCopy().password}
                      leadingIcon={<Password size={16} />}
                      showPasswordLabel={tr("Show password")}
                      hidePasswordLabel={tr("Hide password")}
                      disabled={props.mode === "reset-password" && !recoveryReady()}
                      helperText={props.mode === "reset-password" ? passwordRule(__dashCopy().locale) : undefined}
                      trailingActions={props.mode === "reset-password" ? <NewPasswordActions disabled={!recoveryReady()} /> : undefined}
                      size="md"
                      autocomplete={props.mode === "login" ? "current-password" : "new-password"}
                      required
                    />
                  ) : null}

                  {props.mode === "login" ? (
                    <div class="account-auth-options-row">
                      <Checkbox id="remember" name="remember" labelText={authLocaleCopy().rememberMe} />
                      <Link href="/forgot-password/">{authLocaleCopy().forgotPassword}</Link>
                    </div>
                  ) : null}

                  {props.mode === "reset-password" ? (
                    <PasswordInput
                      id="confirm-password"
                      name="confirmPassword"
                      labelText={authLocaleCopy().confirmNewPassword}
                      hideLabel
                      placeholder={authLocaleCopy().confirmPassword}
                      leadingIcon={<Password size={16} />}
                      showPasswordLabel={tr("Show password")}
                      hidePasswordLabel={tr("Hide password")}
                      disabled={!recoveryReady()}
                      size="md"
                      autocomplete="new-password"
                      required
                    />
                  ) : null}

                  {props.mode === "login" || props.mode === "register" || props.mode === "forgot-password" ? (
                    <AuthTurnstile onToken={setCaptchaToken} resetKey={captchaResetKey()} />
                  ) : null}

                <div class="account-auth-submit-row">
                    <Button type="submit" size="md" renderIcon={Login} disabled={submitting() || (props.mode === "forgot-password" && recoveryWait() > 0) || (props.mode === "reset-password" && !recoveryReady()) || (authCaptchaEnabled && (props.mode === "login" || props.mode === "register" || props.mode === "forgot-password") && !captchaToken())}>
                      {props.mode === "register"
                        ? authLocaleCopy().signUp
                        : props.mode === "forgot-password" && recoveryWait() > 0
                          ? `${extra().resendIn} ${formatCountdown(recoveryWait())}`
                          : props.mode === "forgot-password" && recoveryCooldown().count > 0
                            ? extra().resendLink
                            : copy().action}
                    </Button>
                    {submitting() ? <InlineLoading description={authLocaleCopy().processing} /> : null}
                  </div>
                </Form>
                )}

                {props.mode === "register" && !showConfirmation() ? (
                  <p class="account-auth-legal">
                    {authLocaleCopy().legalAcceptTerms}{" "}
                    <Link href="https://kmerhosting.com/terms" target="_blank" rel="noreferrer">
                      {authLocaleCopy().terms}
                    </Link>{" "}
                    {authLocaleCopy().legalPrivacyAcknowledgement}{" "}
                    <Link href="https://kmerhosting.com/privacy" target="_blank" rel="noreferrer">
                      {authLocaleCopy().privacyPolicy}
                    </Link>
                    .
                  </p>
                ) : null}

                <div class="account-auth-links">
                  {props.mode !== "login" && props.mode !== "register" ? (
                    <Link href="/login/">{ui().backToSignIn}</Link>
                  ) : null}
                </div>
                <div class="account-auth-support">
                  <AuthSupportMenu label={__dashCopy().copy.support} liveChat={ui().liveChat} liveChatFailed={ui().liveChatLoadFailed} closeLabel={ui().close} />
                </div>
              </section>
            </Layer>
          </Column>
        </Grid>
      </main>
    </div>
  );
}
