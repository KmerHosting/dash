import { createSignal, onMount, onCleanup } from "solid-js";
import { Button, InlineNotification, Layer, Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow, Tag } from "@/carbon";
import { dashAuth } from "@/lib/dash-auth-api";
import { tr } from "@/lib/ui-i18n";
import { WorkspaceSkeleton } from "@/components/loading-skeletons";

type Redemption = { code: string; product: string; amount_micros: number; discount_micros: number; created_at: string; percent: number | null };
type Grant = { id: string; campaign_title: string; product: string; plan_code: string; free_months: number; claim_deadline: string; claimed_at: string | null; status: "available" | "claimed" };
type Offers = { redemptions: Redemption[]; grants: Grant[] };

const productNames: Record<string, string> = { shared: "Shared Hosting", reseller: "Reseller Hosting", lxc: "LXC VPS", kvm: "KVM VPS", domain: "Domains", email: "Email Hosting", dashboard: "Account credit" };

function usd(micros: number) {
  return `${(Number(micros) / 1_000_000).toFixed(2)} USD`;
}

function day(value: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleDateString();
}

// Only these products have an order page that applies a free offer.
function claimable(grant: Grant) {
  return grant.status === "available" && (grant.product === "shared" || grant.product === "lxc") && Date.parse(grant.claim_deadline) > Date.now();
}

// Promo codes the customer has used and free-service offers addressed to their verified email.
export function OffersView(props: { onClaim?: (offer: { product: string; planCode: string; freeMonths: number }) => void; busy?: boolean }) {
  
  const [data, setData] = createSignal<Offers | null>(null);
  const [failed, setFailed] = createSignal(false);

  onMount(() => {
    let active = true;
    dashAuth<Offers>("/account/offers", {})
      .then((result) => { if (active) setData(result); })
      .catch(() => { if (active) setFailed(true); });
    onCleanup(() => { active = false; });
  });

  
  

  return <>{(failed()) ? (<InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load your offers")} subtitle={tr("Try again in a moment.")} />) : (!data()) ? (<WorkspaceSkeleton tabs={0} />) : ((
    <div class="offers-page">
      <Layer withBackground class="dash-section">
        <div class="section-heading"><div><h2>{tr("Free service offers")}</h2><p>{tr("Offers addressed to your verified email address. Claim them from the matching order page before the deadline.")}</p></div></div>
        {data()!.grants.length ? (
          <TableContainer>
            <Table size="sm" aria-label={tr("Free service offers")}>
              <TableHead><TableRow><TableHeader>{tr("Offer")}</TableHeader><TableHeader>{tr("Service")}</TableHeader><TableHeader>{tr("Free period")}</TableHeader><TableHeader>{tr("Status")}</TableHeader><TableHeader>{tr("Date")}</TableHeader><TableHeader aria-label={tr("Use my free offer")} /></TableRow></TableHead>
              <TableBody>
                {data()!.grants.map((grant) => (
                  <TableRow>
                    <TableCell>{grant.campaign_title}</TableCell>
                    <TableCell>{`${tr(productNames[grant.product] || grant.product)} · ${grant.plan_code}`}</TableCell>
                    <TableCell>{tr("{count} months", { count: grant.free_months })}</TableCell>
                    <TableCell><Tag class="kh-dot" size="sm" type={grant.status === "available" ? "blue" : "green"}>{grant.status === "available" ? tr("Available") : tr("Claimed")}</Tag></TableCell>
                    <TableCell>{grant.status === "available" ? tr("Claim before {date}", { date: day(grant.claim_deadline) }) : day(grant.claimed_at)}</TableCell>
                    <TableCell>
                      {props.onClaim && claimable(grant) ? (
                        <Button data-kh-track="offers.use_free_offer" size="sm" disabled={(props.busy ?? false)} onClick={() => props.onClaim!({ product: grant.product, planCode: grant.plan_code, freeMonths: grant.free_months })}>{tr("Use my free offer")}</Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : <InlineNotification kind="info" lowContrast hideCloseButton title={tr("No free service offers")} subtitle={tr("When KmerHosting offers you a free plan, it appears here.")} />}
      </Layer>
      <Layer withBackground class="dash-section">
        <div class="section-heading"><div><h2>{tr("Promo codes used")}</h2><p>{tr("Codes apply to the order they were entered on. Renewals are charged at the normal price.")}</p></div></div>
        {data()!.redemptions.length ? (
          <TableContainer>
            <Table size="sm" aria-label={tr("Promo codes used")}>
              <TableHead><TableRow><TableHeader>{tr("Code")}</TableHeader><TableHeader>{tr("Service")}</TableHeader><TableHeader>{tr("Order amount")}</TableHeader><TableHeader>{tr("Discount")}</TableHeader><TableHeader>{tr("Date")}</TableHeader></TableRow></TableHead>
              <TableBody>
                {data()!.redemptions.map((item) => (
                  <TableRow>
                    <TableCell>{item.percent ? `${item.code} (${item.percent}%)` : item.code}</TableCell>
                    <TableCell>{tr(productNames[item.product] || item.product)}</TableCell>
                    <TableCell>{usd(item.amount_micros)}</TableCell>
                    <TableCell>{usd(item.discount_micros)}</TableCell>
                    <TableCell>{day(item.created_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : <InlineNotification kind="info" lowContrast hideCloseButton title={tr("No promo codes used yet")} subtitle={tr("Enter a promo code on a service order to see it here.")} />}
      </Layer>
    </div>
  ))}</>;
}
