import { createSignal, onMount, onCleanup } from "solid-js";
import { Button, InlineNotification, Tag, Tile } from "@/carbon";
import { Add, Launch } from "@/carbon/icons";
import { WorkspaceSkeleton } from "@/components/loading-skeletons";
import { dashCustomOffers, type CustomOffer } from "@/lib/dash-auth-api";
import { tr } from "@/lib/ui-i18n";

function specs(offer: CustomOffer) {
  return [
    tr("{v0} vCPU", { v0: offer.vcpu }),
    tr("{v0} GB RAM", { v0: Number((offer.ramMb / 1024).toFixed(2)) }),
    tr("{v0} GB NVMe storage", { v0: offer.diskGb }),
    tr("{v0} TB traffic per month", { v0: offer.trafficTb }),
    tr("{v0} snapshots", { v0: offer.snapshots }),
    ...offer.features,
  ];
}

// LXC servers built for this customer. Ordering and managing them happen on the VPS platform.
export function CustomPlanView(props: { onOpen: (returnPath: string) => void; onAsk: () => void }) {
  
  const [offers, setOffers] = createSignal<CustomOffer[] | null>(null);
  const [failed, setFailed] = createSignal(false);

  onMount(() => {
    let active = true;
    dashCustomOffers()
      .then((result) => { if (active) setOffers(result.offers); })
      .catch(() => { if (active) setFailed(true); });
    onCleanup(() => { active = false; });
  });

  
  

  

  return <>{(failed()) ? (<InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load your custom plan")} subtitle={tr("Try again in a moment.")} />) : (!offers()) ? (<WorkspaceSkeleton tabs={0} />) : (!offers()!.length) ? ((
      <div class="database-hosting">
        <Tile class="database-hosting__intro">
          <div>
            <h2>{tr("No custom plan yet")}</h2>
            <p>{tr("Need a server size that is not in our plans? Ask us and your offer will appear here.")}</p>
          </div>
          <div class="database-hosting__actions">
            <Button data-kh-track="custom_plan.ask_custom_plan" size="md" renderIcon={Add} onClick={props.onAsk}>{tr("Ask for a custom plan")}</Button>
          </div>
        </Tile>
      </div>
    )) : ((
    <div class="database-hosting">
      {offers()!.map((offer) => (
        <section class="database-hosting">
          <Tile class="database-hosting__intro">
            <div>
              <h2>{offer.name}</h2>
              <p><strong>${offer.price.toFixed(2)}</strong>/{tr("month")}</p>
              {offer.ordered ? <Tag type="green">{tr("Ordered")}</Tag>
                : offer.expiresAt ? <p>{tr("Offer valid until {date}", { date: new Date(offer.expiresAt).toLocaleDateString() })}</p> : null}
            </div>
            <div class="database-hosting__actions">
              {offer.ordered
                ? <Button data-kh-track="custom_plan.open_server" size="md" renderIcon={Launch} onClick={() => props.onOpen(offer.instanceId ? `/dashboard/instances/${offer.instanceId}` : "/dashboard/instances")}>{tr("Open my server")}</Button>
                : <Button data-kh-track="custom_plan.order_server" size="md" renderIcon={Add} onClick={() => props.onOpen(`/dashboard/custom/${offer.id}`)}>{tr("Order this server")}</Button>}
            </div>
          </Tile>
          <div class="database-hosting__grid">
            {specs(offer).map((item) => <Tile class="database-hosting__engine"><strong>{item}</strong></Tile>)}
          </div>
        </section>
      ))}
    </div>
  ))}</>;
}
