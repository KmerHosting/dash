import { Match, Switch, createSignal, createEffect, on, onCleanup } from "solid-js";
import { ActionableNotification } from "@/carbon";
import { partnerProgramAccount } from "@/lib/dash-auth-api";
import { documentLocale } from "@/lib/language";
import { tr } from "@/lib/ui-i18n";

// Dashboard home: a partner agreement sent to this account's email is waiting for signature.
// Not dismissible: it disappears once the agreement is signed, expires or is withdrawn.

type Pending = { id: string; reference: string; company: string; tier: string; expiresAt: string };

export function PartnerAgreementBanner() {
  const [pending, setPending] = createSignal<Pending | null>(null);
  const [failed, setFailed] = createSignal(false);
  const [attempt, setAttempt] = createSignal(0);

  createEffect(on([attempt], () => {
    let active = true;
    partnerProgramAccount<{ agreements: Pending[] }>({ action: "account_agreements" })
      .then((result) => { if (active) { setPending(result?.agreements[0] || null); setFailed(false); } })
      .catch(() => { if (active) setFailed(true); });
    onCleanup(() => { active = false; });
  }));

  const dateLocale = () => documentLocale() === "en" ? "en-GB" : documentLocale();
  const failTitle = () => tr("Unable to check your partner agreements");
  const until = () => new Date(pending()!.expiresAt).toLocaleDateString(dateLocale(), { day: "numeric", month: "long" });
  const title = () => tr("Your partner agreement is ready to sign");

  return (
    <Switch data-kh-track="partner_agreement_banner.agreement_waiting_signature_may">
      {/* The check failed, so a waiting agreement may be hidden: say so and offer a retry. */}
      <Match when={failed() && !pending()}>
        <ActionableNotification data-kh-track="partner_agreement_banner.try_again"
          class="partner-agreement-banner"
          kind="warning"
          role="status"
          inline
          lowContrast
          hideCloseButton
          title={failTitle()}
          subtitle={tr("An agreement waiting for your signature may not be shown.")}
          actionButtonLabel={tr("Try again")}
          onActionButtonClick={() => setAttempt((value) => value + 1)}
          statusIconDescription={failTitle()}
          aria-label={failTitle()}
        />
      </Match>
      <Match when={pending()}>
        <ActionableNotification data-kh-track="partner_agreement_banner.review_sign"
          class="partner-agreement-banner"
          kind="info"
          role="status"
          inline
          lowContrast
          hideCloseButton
          title={title()}
          subtitle={tr("{company} is approved for the KmerHosting Partner Program ({tier}). Sign agreement {reference} before {date}.", { company: pending()!.company, tier: pending()!.tier, reference: pending()!.reference, date: until() })}
          actionButtonLabel={tr("Review and sign")}
          onActionButtonClick={() => { window.location.href = `/partner-agreement/?agreement=${encodeURIComponent(pending()!.id)}`; }}
          statusIconDescription={title()}
          aria-label={title()}
        />
      </Match>
    </Switch>
  );
}
