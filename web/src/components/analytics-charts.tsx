import { DonutChart, SimpleBarChart, ScaleTypes } from "@/carbon/charts";
import { tr } from "@/lib/ui-i18n";

const usd = (value: number) => `$${Number(value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const whole = (value: number) => (Number.isInteger(value) ? String(value) : "");

type Common = { isDark: boolean };

function common(isDark: boolean, height: string) {
  return {
    theme: isDark ? "g100" : "white",
    height,
    toolbar: { enabled: false },
    animations: true,
    resizable: true,
    legend: { enabled: true, alignment: "left", position: "top", clickable: false, truncation: { type: "none" } },
  } as const;
}

// One series over months or categories: the series name is the legend, the axes say what is counted.
export function SeriesBarChart(props: Common & {
  series: string;
  items: Array<{ label: string; value: number }>;
  xTitle: string;
  yTitle: string;
  money?: boolean;
  color?: string;
  horizontal?: boolean;
  height?: string;
}) {
  const data = () => props.items.map((item) => ({ group: props.series, key: item.label, value: Number(item.value) || 0 }));
  const valueAxis = () => ({
    mapsTo: "value",
    scaleType: ScaleTypes.LINEAR,
    title: props.yTitle,
    includeZero: true,
    ticks: { formatter: (props.money ?? false) ? (tick: number | Date) => usd(Number(tick)) : (tick: number | Date) => whole(Number(tick)) },
  });
  const labelAxis = () => ({ mapsTo: "key", scaleType: ScaleTypes.LABELS, title: props.xTitle });
  return (
    <SimpleBarChart
      data={data()}
      options={{
        ...common(props.isDark, (props.height ?? "300px")),
        axes: (props.horizontal ?? false) ? { left: labelAxis(), bottom: valueAxis() } : { left: valueAxis(), bottom: labelAxis() },
        color: { scale: { [props.series]: (props.color ?? "#1a73e8") } },
        tooltip: { valueFormatter: (value: unknown) => ((props.money ?? false) ? usd(Number(value)) : String(value)) },
        bars: { maxWidth: 48 },
      }}
    />
  );
}

// Several named values compared side by side (each bar has its own colour and legend entry).
export function CompareBarChart(props: Common & {
  items: Array<{ label: string; value: number; color: string }>;
  yTitle: string;
  money?: boolean;
  height?: string;
}) {
  return (
    <SimpleBarChart
      data={props.items.map((item) => ({ group: item.label, value: Number(item.value) || 0 }))}
      options={{
        ...common(props.isDark, (props.height ?? "260px")),
        axes: {
          left: { mapsTo: "value", scaleType: ScaleTypes.LINEAR, title: props.yTitle, includeZero: true, ticks: { formatter: (props.money ?? false) ? (tick: number | Date) => usd(Number(tick)) : (tick: number | Date) => whole(Number(tick)) } },
          bottom: { mapsTo: "group", scaleType: ScaleTypes.LABELS },
        },
        color: { scale: Object.fromEntries(props.items.map((item) => [item.label, item.color])) },
        tooltip: { valueFormatter: (value: unknown) => ((props.money ?? false) ? usd(Number(value)) : String(value)) },
        bars: { maxWidth: 64 },
      }}
    />
  );
}

// Share of a whole, with the total in the centre and a legend that lists every part.
export function ShareDonutChart(props: Common & {
  items: Array<{ label: string; value: number }>;
  centerLabel: string;
  colors?: Record<string, string>;
  height?: string;
}) {
  const data = () => props.items.filter((item) => item.value > 0).map((item) => ({ group: item.label, value: item.value }));
  const total = () => data().reduce((sum, item) => sum + item.value, 0);
  return (
    <DonutChart
      data={data()}
      options={{
        ...common(props.isDark, (props.height ?? "300px")),
        legend: { enabled: true, alignment: "center", position: "right", clickable: false, truncation: { type: "none" } },
        donut: { center: { label: props.centerLabel, number: total() }, alignment: "center" },
        pie: { alignment: "center", labels: { enabled: true, formatter: (item: { value: number }) => `${Math.round((item.value / Math.max(1, total())) * 100)}%` } },
        tooltip: { valueFormatter: (value: unknown) => `${value} (${Math.round((Number(value) / Math.max(1, total())) * 100)}%)` },
        ...(props.colors ? { color: { scale: props.colors } } : {}),
      }}
    />
  );
}

export function chartEmptyText() {
  return tr("No data for this period yet.");
}
