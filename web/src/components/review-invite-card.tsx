// Asks for an honest review, once per account: shown to customers with a paid service that is at
// least 30 days old, and only while the owner has set a link (dashboard_config.review_url in the
// backend; empty = never shown). Either button hides it for good on every device: the answer is
// kept with the account. No reward, no email, same card for happy and unhappy customers.
import { createSignal, onCleanup, onMount, Show } from "solid-js";
import { ActionableNotification, Button } from "@/carbon";
import { dashReviewInvite, dashReviewInviteAnswer } from "@/lib/dash-auth-api";
import { tr } from "@/lib/ui-i18n";

/** The link of the card, or null when it must not be shown. */
export function reviewLink(result: { show?: boolean; url?: string | null } | null | undefined) {
  return result?.show && result.url?.startsWith("https://") ? result.url : null;
}

export function ReviewInviteCard() {
  const [url, setUrl] = createSignal<string | null>(null);

  onMount(() => {
    let active = true;
    dashReviewInvite()
      .then((result) => { if (active) setUrl(reviewLink(result)); })
      .catch(() => undefined);
    onCleanup(() => { active = false; });
  });

  const answer = (value: "opened" | "declined") => {
    setUrl(null);
    // Not saved: the card comes back on the next visit.
    dashReviewInviteAnswer(value).catch(() => undefined);
  };

  return (
    <Show when={url()}>
      {(link) => (
        <ActionableNotification data-kh-track="review_invite.honest_review_helps_us"
          class="review-invite-card"
          kind="info"
          role="status"
          inline
          lowContrast
          hideCloseButton
          title={tr("Your honest review helps us")}
          subtitle={tr("You have used KmerHosting for a month or more. Tell others what you think, good or bad.")}
          closeOnEscape={false}
        >
          <div class="review-invite-card__actions">
            {/* Hidden after the click has opened the link. */}
            <Button data-kh-track="review_invite.write_review" size="sm" href={link()} target="_blank" rel="noopener noreferrer" onClick={() => setTimeout(() => answer("opened"))}>{tr("Write a review")}</Button>
            <Button data-kh-track="review_invite.no_thanks" size="sm" kind="ghost" onClick={() => answer("declined")}>{tr("No thanks")}</Button>
          </div>
        </ActionableNotification>
      )}
    </Show>
  );
}
