import { tr } from "@/lib/ui-i18n";
import { SectionSkeleton } from "@/components/loading-skeletons";
import { createSignal, createEffect, on, onMount } from "solid-js";
import { createRef } from "@/lib/solid-ref";
import { createToastOnChange } from "@/lib/notifications";
import { Button, Column, Form, Grid, InlineLoading, Layer, Link, TextInput } from "@/carbon";
import { Checkmark, Launch } from "@/carbon/icons";
import Image from "@/components/next-image";
import { NewsletterApiError, requestNewsletterOtp, verifyNewsletterOtp } from "@/lib/newsletter-api";
import { currentDashCopy } from "@/lib/dash-i18n";

type Notice = { kind: "error" | "info" | "success"; text: string } | null;

const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;

function errorMessage(error: unknown) {
  return error instanceof NewsletterApiError ? error.message : tr("Unable to complete this request. Please try again.");
}

export function NewsletterVerification() {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const requested = createRef(false);
  const [email, setEmail] = createSignal<string | null>(null);
  const [ready, setReady] = createSignal(false);
  const [notice, setNotice] = createSignal<Notice>(null);
  // Notices pop up as floating toasts.
  createToastOnChange(() => notice()?.text, (text) => ({ kind: notice()?.kind ?? "info", title: text }));
  const [sending, setSending] = createSignal(false);
  const [verifying, setVerifying] = createSignal(false);
  const [subscribed, setSubscribed] = createSignal(false);
  const [confirmationEmailSent, setConfirmationEmailSent] = createSignal(false);

  onMount(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const candidate = String(params.get("email") || "").trim().toLowerCase();
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);

    queueMicrotask(() => {
      if (!validEmail(candidate)) {
        setNotice({ kind: "error", text: tr("Start from the newsletter form on kmerhosting.com.") });
        setReady(true);
        return;
      }
      setEmail(candidate);
      setReady(true);
    });
  });

  const sendCode = async () => {
    if (!email()) return;
    setNotice(null);
    setSending(true);
    try {
      await requestNewsletterOtp(email()!);
      setNotice({ kind: "info", text: tr("A six-digit verification code was sent to {email}.", { email: email()! }) });
    } catch (error) {
      setNotice({ kind: "error", text: errorMessage(error) });
    } finally {
      setSending(false);
    }
  };

  createEffect(on([email, ready, () => sendCode], () => {
    if (!ready() || !email() || requested.current) return;
    requested.current = true;
    void sendCode();
  }));

  const verify = async (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    if (!email()) return;
    const data = new FormData(event.currentTarget);
    const code = String(data.get("code") || "").trim();
    if (!/^\d{6}$/.test(code)) {
      setNotice({ kind: "error", text: tr("Enter the code sent to your email.") });
      return;
    }
    setNotice(null);
    setVerifying(true);
    try {
      const result = await verifyNewsletterOtp(email()!, code);
      setSubscribed(true);
      setConfirmationEmailSent(result.confirmationEmailSent);
      setNotice(result.confirmationEmailSent
        ? { kind: "success", text: tr("Newsletter subscription confirmed") }
        : { kind: "info", text: tr("Your subscription is active, but the confirmation email could not be sent.") });
    } catch (error) {
      setNotice({ kind: "error", text: errorMessage(error) });
    } finally {
      setVerifying(false);
    }
  };

  const title = () => subscribed() ? tr("Newsletter subscription confirmed") : tr("Verify your newsletter subscription");
  const intro = () => subscribed()
    ? confirmationEmailSent()
      ? tr("Your confirmation email contains a personal unsubscribe link.")
      : tr("Your subscription is active, but the confirmation email could not be sent.")
    : email()
      ? tr("Confirm that {email} belongs to you before we add it to the newsletter.", { email: email()! })
      : ready()
        ? tr("Start from the newsletter form on kmerhosting.com.")
        : tr("Preparing email verification…");

  return (
    <div class="account-auth-shell">
      <main id="auth-main" class="account-auth-main">
        <Grid fullWidth class="account-auth-grid">
          <Column sm={4} md={8} lg={{ span: 12, offset: 2 }}>
            <Layer withBackground class="account-auth-panel">
              <section class="account-auth-intro" aria-label={tr("KmerHosting newsletter")}>
                <a data-kh-notrack class="account-auth-brand" href="https://kmerhosting.com" target="_blank" rel="noreferrer" aria-label={tr("KmerHosting website")}>
                  <Image src="/brand/logo_transparent_blue.png" alt="KmerHosting" width={40} height={40} priority />
                </a>
                <div class="account-auth-heading">
                  <h1>{title()}</h1>
                  <p>{intro()}</p>
                </div>
                <div class="account-auth-footer">
                  <span>{ui().newsletterVerification}</span>
                  <Link data-kh-notrack href="https://kmerhosting.com/privacy" target="_blank" rel="noreferrer">{ui().privacy}</Link>
                </div>
              </section>

              <section class="account-auth-controls" aria-label={tr("KmerHosting newsletter")}>
                <div class="account-auth-mobile-heading">
                  <h1>{title()}</h1>
                  <p>{intro()}</p>
                </div>

                {!ready() ? (
                  <SectionSkeleton lines={2} />
                ) : !email() ? (
                  <Button data-kh-notrack href="https://kmerhosting.com" target="_blank" rel="noreferrer" renderIcon={Launch}>{ui().returnToWebsite}</Button>
                ) : subscribed() ? (
                  <Button data-kh-notrack href="https://kmerhosting.com" target="_blank" rel="noreferrer" renderIcon={Launch}>{ui().returnToWebsite}</Button>
                ) : (
                  <Form class="account-auth-form" onSubmit={verify}>
                    <TextInput
                      id="newsletter-code"
                      name="code"
                      labelText={tr("Six-digit verification code")}
                      helperText={tr("Enter the code sent to your email.")}
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      autocomplete="one-time-code"
                      required
                    />
                    <div class="account-auth-submit-row">
                      <Button data-kh-notrack type="submit" size="md" renderIcon={Checkmark} disabled={verifying() || sending()}>{ui().verifySubscribe}</Button>
                      {verifying() ? <InlineLoading description={tr("Verifying…")} /> : null}
                    </div>
                    <Button data-kh-notrack kind="ghost" size="sm" type="button" disabled={sending() || verifying()} onClick={() => void sendCode()}>
                      {sending() ? tr("Sending…") : tr("Send a new code")}
                    </Button>
                  </Form>
                )}
              </section>
            </Layer>
          </Column>
        </Grid>
      </main>
    </div>
  );
}
