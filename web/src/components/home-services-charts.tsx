import { DonutChart, SimpleBarChart, ScaleTypes } from "@/carbon/charts";
import { Button } from "@/carbon";
import { Renew } from "@/carbon/icons";
import { chineseCopy, uiLocale } from "@/lib/ui-i18n";

export type HomeChartService = { status: string; category: string; plan: string | null };
export type HomeChartRenewal = { label: string; value: number };

type Props = {
  services: HomeChartService[];
  renewalsByMonth: HomeChartRenewal[];
  isDark: boolean;
  fr: boolean;
  updatedAt: Date | null;
  refreshing: boolean;
  onRefresh: () => void;
};

const STATUS_LABELS: Record<string, [string, string]> = {
  active: ["Active", "Actif"],
  pending: ["Pending", "En attente"],
  suspended: ["Suspended", "Suspendu"],
  cancelled: ["Cancelled", "Annulé"],
  terminated: ["Terminated", "Résilié"],
  expired: ["Expired", "Expiré"],
};

// Status colours: green for active, then warm to grey for services that stopped.
const STATUS_COLORS: Record<string, string> = {
  Active: "#24a148", Actif: "#24a148",
  Pending: "#1a73e8", "En attente": "#1a73e8",
  Suspended: "#f1c21b", Suspendu: "#f1c21b",
  Cancelled: "#ff832b", Annulé: "#ff832b",
  Terminated: "#8d8d8d", Résilié: "#8d8d8d",
  Expired: "#a8a8a8", Expiré: "#a8a8a8",
};

// A database server is an LXC container on a "Database ..." plan: show it as a database.
export function serviceType(service: HomeChartService) {
  if (/^database\b/i.test(service.plan || "") || /^db-/i.test(service.plan || "")) return "Database";
  return service.category || "Other";
}

function count<T>(items: T[], key: (item: T) => string) {
  const map = new Map<string, number>();
  for (const item of items) map.set(key(item), (map.get(key(item)) || 0) + 1);
  return [...map.entries()].map(([group, value]) => ({ group, value }));
}

export default function HomeServicesCharts(props: Props) {
  const theme = () => props.isDark ? "g100" : "white";
  const statusData = () => count(props.services, (service) => {
    const labels = STATUS_LABELS[service.status.toLowerCase()];
    return labels ? (props.fr ? labels[1] : chineseCopy(labels[0])) : service.status;
  });
  const typeData = () => count(props.services, serviceType)
    .sort((a, b) => b.value - a.value)
    .map((item) => ({ group: chineseCopy(item.group), value: item.value }));
  const renewalData = () => props.renewalsByMonth.slice(0, 12).map((item) => ({ group: item.label, value: item.value }));
  // The chart finds a colour by the label it shows.
  const statusColors = () => Object.fromEntries(Object.entries(STATUS_COLORS).map(([label, color]) => [chineseCopy(label), color]));
  const total = () => props.services.length;

  const common = {
    theme: theme(),
    toolbar: { enabled: false },
    legend: { enabled: true },
    animations: true,
    resizable: true,
  } as const;

  return (
    <div class="home-charts">
      <div class="home-charts__live" aria-live="polite">
        <span class={`home-charts__dot${props.refreshing ? " home-charts__dot--busy" : ""}`} aria-hidden="true" />
        <span>
          {props.fr ? "En direct" : uiLocale().startsWith("zh-") ? chineseCopy("Live data") : "Live"}
          {props.updatedAt ? ` · ${props.fr ? "mis à jour à" : chineseCopy("updated at")} ${props.updatedAt.toLocaleTimeString()}` : ""}
        </span>
        <Button kind="ghost" size="sm" hasIconOnly renderIcon={Renew} iconDescription={props.fr ? "Actualiser" : chineseCopy("Refresh")} disabled={props.refreshing} onClick={props.onRefresh} />
      </div>
      <div class="home-charts__grid">
        <div class="home-charts__cell">
          <DonutChart
            data={statusData()}
            options={{
              ...common,
              title: props.fr ? "Services par statut" : chineseCopy("Services by status"),
              height: "260px",
              donut: { center: { label: props.fr ? "services" : chineseCopy("services"), number: total() }, alignment: "center" },
              pie: { alignment: "center" },
              color: { scale: statusColors() },
              legend: { alignment: "center", position: "bottom" },
            }}
          />
        </div>
        <div class="home-charts__cell">
          <SimpleBarChart
            data={typeData()}
            options={{
              ...common,
              title: props.fr ? "Services par type" : chineseCopy("Services by type"),
              height: "260px",
              legend: { enabled: false },
              axes: {
                left: { mapsTo: "group", scaleType: ScaleTypes.LABELS },
                bottom: { mapsTo: "value", scaleType: ScaleTypes.LINEAR, ticks: { values: undefined }, title: props.fr ? "Nombre" : chineseCopy("Count") },
              },
              color: { scale: Object.fromEntries(typeData().map((item) => [item.group, "#1a73e8"])) },
            }}
          />
        </div>
        <div class="home-charts__cell home-charts__cell--wide">
          <SimpleBarChart
            data={renewalData()}
            options={{
              ...common,
              title: props.fr ? "Renouvellements sur 12 mois" : chineseCopy("Renewals over the next 12 months"),
              height: "220px",
              legend: { enabled: false },
              axes: {
                left: { mapsTo: "value", scaleType: ScaleTypes.LINEAR, title: props.fr ? "Services" : chineseCopy("Services") },
                bottom: { mapsTo: "group", scaleType: ScaleTypes.LABELS },
              },
              color: { scale: Object.fromEntries(renewalData().map((item) => [item.group, "#4589ff"])) },
            }}
          />
        </div>
      </div>
    </div>
  );
}
