import { ComposedModal, ModalBody, ModalFooter, ModalHeader, Button } from "@/carbon";
import { Gift } from "@/carbon/icons";
import { currentDashCopy } from "@/lib/dash-i18n";

/** A plan given free to this account (free_service_grants, matched on the account email). */
export type FreeGrant = {
  id: string;
  campaign: string;
  campaignTitle: string;
  product: string;
  planCode: string;
  planName?: string;
  freeMonths: number;
  claimDeadline: string;
  claimed: boolean;
  claimedAt: string | null;
};

export function freeGrantPlanName(grant: FreeGrant) {
  return grant.planName || grant.planCode;
}

/** Popup title label: VPS plans read by their size, not their internal plan name. */
const TITLE_PLAN_LABELS: Record<string, string> = {
  "Tiny 4G": "VPS Server (4GB RAM, 2vCPU)",
};

/** Product names stay in English in every language. */
export function freeGrantProductName(grant: FreeGrant) {
  return grant.product === "shared" ? "Shared Hosting" : "VPS Hosting (LXC)";
}

/** First offer still to be claimed, before its deadline. */
export function waitingFreeGrant(grants: FreeGrant[] | undefined): FreeGrant | null {
  return grants?.find((grant) => !grant.claimed && Date.parse(grant.claimDeadline) > Date.now()) ?? null;
}

/** Fills an offer text. Function replacers, so a "$" in a value is never read as a replacement pattern. */
function fillGrantText(text: string, grant: FreeGrant, planName = freeGrantPlanName(grant)) {
  return text
    .replaceAll("{{campaign}}", () => grant.campaignTitle)
    .replaceAll("{{product}}", () => freeGrantProductName(grant))
    .replaceAll("{{plan}}", () => planName)
    .replaceAll("{{months}}", () => String(grant.freeMonths))
    .replaceAll("{{date}}", () => new Date(grant.claimDeadline).toLocaleDateString(currentDashCopy().locale, { dateStyle: "long" }));
}

function grantTitle(text: string, grant: FreeGrant) {
  const plan = freeGrantPlanName(grant);
  return fillGrantText(text, grant, TITLE_PLAN_LABELS[plan] ?? plan);
}

/** Stays on the overview until the offer is claimed, so closing or missing the window loses nothing. */
export function FreeGrantBanner(props: { grant: FreeGrant; busy: boolean; onClaim: () => void }) {
  const ui = () => currentDashCopy().copy.strings;
  return (
    <div class="free-grant-banner">
      <div>
        <strong>{grantTitle(ui().freeGrantTitle, props.grant)}</strong>
        <span>{fillGrantText(ui().freeGrantDeadline, props.grant)}</span>
      </div>
      <Button data-kh-track="free_grant_banner.free_grant_claim" kind="primary" size="sm" disabled={props.busy} onClick={props.onClaim}>{props.busy ? ui().freeGrantOpening : ui().freeGrantClaim}</Button>
    </div>
  );
}

/** Shown after sign-in while a free offer is waiting, with a button to the order page. */
export function FreeGrantModal(props: {
  grant: FreeGrant | null;
  open: boolean;
  busy: boolean;
  onClaim: () => void;
  onClose: () => void;
}) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const fill = (text: string) => fillGrantText(text, props.grant!);
  return <>{(!props.grant) ? (null) : ((
    <ComposedModal data-kh-track="free_grant_modal.free_grant_title" open={props.open} size="sm" onClose={props.onClose} class="free-grant-modal" preventCloseOnClickOutside>
      <ModalHeader label={props.grant.campaignTitle} title={grantTitle(ui().freeGrantTitle, props.grant)} />
      <ModalBody>
        <div class="free-grant-modal__body">
          <span class="free-grant-modal__icon" aria-hidden="true"><Gift size={24} /></span>
          <p>{fill(ui().freeGrantBody)}</p>
          <p class="free-grant-modal__note">
            {fill(props.grant.product === "shared" ? ui().freeGrantSharedNote : ui().freeGrantVpsNote)}
          </p>
          <p class="free-grant-modal__deadline">{fill(ui().freeGrantDeadline)}</p>
        </div>
      </ModalBody>
      <ModalFooter>
        <Button data-kh-track="free_grant_modal.free_grant_later" kind="secondary" onClick={props.onClose}>{ui().freeGrantLater}</Button>
        <Button data-kh-track="free_grant_modal.free_grant_claim" kind="primary" disabled={props.busy} onClick={props.onClaim}>{props.busy ? ui().freeGrantOpening : ui().freeGrantClaim}</Button>
      </ModalFooter>
    </ComposedModal>
  ))}</>;
}
