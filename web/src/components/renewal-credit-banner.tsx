// Warns, inside the page, when account credit will not cover the automatic renewals that are close.
// "Close" follows the renewal emails (supabase/migrations/20261209100000_renewal_notice_digest.sql):
// 7 days for a monthly service, 30 days for a period of 3 months or more (yearly services,
// domains), so a service bought today for a month never warns about its renewal next month. No
// email: renewal emails already exist. Free Hosting never renews from credit, so it is left out.
// The campaign banner (PromoBanner) stays the slim strip above the header; this one sits in the
// content, so both can show at once without stacking, and it mentions a running top-up bonus
// instead of competing with it.
import { createSignal, createMemo, onMount, onCleanup } from "solid-js";
import { ActionableNotification } from "@/carbon";
import { dashRenewals } from "@/lib/dash-auth-api";
import { currentDashCopy } from "@/lib/dash-i18n";
import { createTopupBonusCampaign } from "@/components/promo-banner";
import { campaignText } from "@/lib/campaign-text";
import type { RenewalItem } from "@/components/renewals";

const DAY_MS = 24 * 60 * 60 * 1000;
const HIDE_FOR_MS = 3 * DAY_MS;
const HIDDEN_KEY = "kh-renewal-credit-hidden";
const ENDED_STATUS = /cancel|terminat|delet|expired|closed/i;

export type RenewalShortfall = {
  count: number;
  totalUsd: number;
  shortfallUsd: number;
  firstDate: string;
  /** Services in the warning, so a dismissed warning stays dismissed until this list changes. */
  signature: string;
};

/** Days before the renewal date from which a service warns: the first email stage of its period. */
export function renewalWarningDays(billingMonths: number | null | undefined) {
  return Number(billingMonths || 1) >= 3 ? 30 : 7;
}

function usd(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

export function isFreeHostingRenewal(item: Pick<RenewalItem, "plan" | "renewalPriceUsd">) {
  return /^free\b/i.test(item.plan || "") || !item.renewalPriceUsd;
}

/** Automatic renewals inside their warning window that the credit does not cover, or null when it does. */
export function renewalShortfall(items: RenewalItem[], creditMicros: number, now = Date.now()): RenewalShortfall | null {
  const due = items.filter((item) => {
    if (!item.autoRenew || isFreeHostingRenewal(item) || ENDED_STATUS.test(item.status || "")) return false;
    const at = Date.parse(item.renewsAt || "");
    return Number.isFinite(at) && at <= now + renewalWarningDays(item.billingMonths) * DAY_MS;
  }).sort((a, b) => Date.parse(a.renewsAt || "") - Date.parse(b.renewsAt || ""));
  if (!due.length) return null;
  const totalUsd = due.reduce((sum, item) => sum + Number(item.renewalPriceUsd || 0), 0);
  const shortfallUsd = Math.ceil((totalUsd - creditMicros / 1_000_000) * 100) / 100;
  if (shortfallUsd <= 0) return null;
  const signature = due.map((item) => `${item.serviceId}@${item.renewsAt}`).join("|");
  return { count: due.length, totalUsd, shortfallUsd, firstDate: due[0].renewsAt || "", signature };
}

function hiddenFor(shortfall: RenewalShortfall) {
  try {
    const raw = JSON.parse(localStorage.getItem(HIDDEN_KEY) || "null") as { signature?: string; until?: number } | null;
    // Dismissed for 3 days, and only for these services: another service coming close shows it again,
    // a change of the exact amount (a small top-up) does not.
    return Boolean(raw && raw.signature === shortfall.signature && Number(raw.until) > Date.now());
  } catch {
    return false;
  }
}

export function RenewalCreditBanner(props: { creditMicros: number; onTopUp: (amountUsd: string) => void }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const [items, setItems] = createSignal<RenewalItem[] | null>(null);
  const [dismissed, setDismissed] = createSignal(0);
  const campaign = createTopupBonusCampaign("dash");

  onMount(() => {
    let active = true;
    dashRenewals<{ items: RenewalItem[] }>("/summary")
      .then((result) => { if (active) setItems(result.items || []); })
      .catch(() => { if (active) setItems([]); });
    onCleanup(() => { active = false; });
  });

  const shortfall = createMemo(() => (items() ? renewalShortfall(items()!, props.creditMicros) : null));
  // `dismissed` re-reads the stored choice after the close button.
  const hidden = createMemo(() => {
    dismissed();
    return shortfall() ? hiddenFor(shortfall()!) : false;
  });
  

  const date = () => new Date(shortfall()!.firstDate).toLocaleDateString(String(__dashCopy().locale), { month: "short", day: "numeric" });
  const fill = (text: string) => text
    .replaceAll("{{count}}", () => String(shortfall()!.count))
    .replaceAll("{{total}}", () => usd(shortfall()!.totalUsd))
    .replaceAll("{{credit}}", () => usd(props.creditMicros / 1_000_000))
    .replaceAll("{{shortfall}}", () => usd(shortfall()!.shortfallUsd))
    .replaceAll("{{date}}", () => date());
  const bonus = () => campaign() ? campaignText(campaign()!, String(__dashCopy().locale)) : "";

  return <>{(!shortfall() || hidden()) ? (null) : ((
    <ActionableNotification data-kh-track="renewal_credit_banner.renewal_credit_title"
      class="renewal-credit-banner"
      kind="warning"
      // A passive warning, not a dialog: Carbon's default "alertdialog" role moves focus to the
      // action button on every render and traps it, which stole typing from the Ctrl+K search.
      role="status"
      inline
      lowContrast
      title={ui().renewalCreditTitle}
      subtitle={<>{fill(shortfall()!.count === 1 ? ui().renewalCreditBodyOne : ui().renewalCreditBody)}{bonus() ? <span class="renewal-credit-banner__bonus">{bonus()}</span> : null}</>}
      actionButtonLabel={fill(ui().renewalCreditAction)}
      onActionButtonClick={() => props.onTopUp(shortfall()!.shortfallUsd.toFixed(2))}
      statusIconDescription={ui().renewalCreditTitle}
      aria-label={ui().renewalCreditTitle}
      closeOnEscape={false}
      onClose={() => {
        try { localStorage.setItem(HIDDEN_KEY, JSON.stringify({ signature: shortfall()!.signature, until: Date.now() + HIDE_FOR_MS })); } catch {}
        setDismissed((count) => count + 1);
        return false;
      }}
    />
  ))}</>;
}
