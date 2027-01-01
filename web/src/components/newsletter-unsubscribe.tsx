import { createSignal, onMount } from "solid-js";
import { createRef } from "@/lib/solid-ref";
import { Button, Column, Grid, InlineLoading,  Layer, Link } from "@/carbon";
import { createToastOnChange } from "@/lib/notifications";
import { Launch } from "@/carbon/icons";
import Image from "@/components/next-image";
import { NewsletterApiError, unsubscribeNewsletter } from "@/lib/newsletter-api";
import { currentDashCopy } from "@/lib/dash-i18n";
import { newsletterCopy } from "@/lib/auth-i18n";

export function NewsletterUnsubscribe() {
  const __dashCopy = currentDashCopy;
  const copy = () => newsletterCopy(__dashCopy().locale);
  const started = createRef(false);
  const [working, setWorking] = createSignal(true);
  const [done, setDone] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  createToastOnChange(() => done() ? copy().success : null, (message) => ({ kind: "success", title: message }));
  createToastOnChange(error, (message) => ({ kind: "error", title: message }));

  onMount(() => {
    if (started.current) return;
    started.current = true;

    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const token = String(params.get("token") || "").trim();
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);

    if (!token) {
      queueMicrotask(() => {
        setError(copy().incomplete);
        setWorking(false);
      });
      return;
    }

    void (async () => {
      try {
        await unsubscribeNewsletter(token);
        setDone(true);
      } catch (caught) {
        setError(caught instanceof NewsletterApiError ? caught.message : copy().failure);
      } finally {
        setWorking(false);
      }
    })();
  });

  return (
    <div class="account-auth-shell">
      <main id="auth-main" class="account-auth-main">
        <Grid fullWidth class="account-auth-grid">
          <Column sm={4} md={8} lg={{ span: 12, offset: 2 }}>
            <Layer withBackground class="account-auth-panel">
              <section class="account-auth-intro" aria-label={copy().title}>
                <a data-kh-track="newsletter_unsubscribe.website_aria" class="account-auth-brand" href="https://kmerhosting.com" target="_blank" rel="noreferrer" aria-label={copy().websiteAria}>
                  <Image src="/brand/logo_transparent_blue.png" alt="KmerHosting" width={40} height={40} priority />
                </a>
                <div class="account-auth-heading">
                  <h1>{copy().title}</h1>
                  <p>{copy().description}</p>
                </div>
                <div class="account-auth-footer"><span>{copy().title}</span><Link data-kh-track="newsletter_unsubscribe.privacy" href="https://kmerhosting.com/privacy" target="_blank" rel="noreferrer">{copy().privacy}</Link></div>
              </section>
              <section class="account-auth-controls" aria-label={copy().status}>
                <div class="account-auth-mobile-heading">
                  <h1>{copy().title}</h1>
                  <p>{copy().description}</p>
                </div>
                {working() ? <InlineLoading description={copy().updating} /> : null}
                {!working() ? <Button data-kh-track="newsletter_unsubscribe.return_website" href="https://kmerhosting.com" target="_blank" rel="noreferrer" renderIcon={Launch}>{copy().returnToWebsite}</Button> : null}
              </section>
            </Layer>
          </Column>
        </Grid>
      </main>
    </div>
  );
}
