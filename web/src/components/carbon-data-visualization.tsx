import { Layer } from "@/carbon";
import { currentDashCopy } from "@/lib/dash-i18n";

export type CarbonChartDatum = {
  label: string;
  value: number;
};

type ChartProps = {
  title: string;
  description: string;
  items: CarbonChartDatum[];
  valueFormatter?: (value: number) => string;
};

const paletteSize = 6;

function usable(items: CarbonChartDatum[]) {
  return items
    .map((item) => ({ label: String(item.label || "Other"), value: Number(item.value) }))
    .filter((item) => Number.isFinite(item.value));
}

function shortLabel(label: string) {
  return label.length > 22 ? `${label.slice(0, 21)}…` : label;
}

function valueText(value: number, formatter?: (value: number) => string) {
  return formatter ? formatter(value) : value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function ChartHeader(props: { title: string; description: string }) {
  return (
    <div class="carbon-viz__header">
      <h2>{props.title}</h2>
      <p>{props.description}</p>
    </div>
  );
}

export function CarbonDonutChart(props: ChartProps & { centerLabel?: string; centerValue?: string | number }) {
  const __dashCopy = currentDashCopy;
  const data = () => usable(props.items).filter((item) => item.value > 0);
  const total = () => data().reduce((sum, item) => sum + item.value, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const segments = () => data().map((item, index) => {
    const offset = data().slice(0, index).reduce((sum, previous) => sum + (previous.value / total()) * circumference, 0);
    const length = (item.value / total()) * circumference;
    return { item, index, offset, length };
  });

  return (
    <Layer withBackground class="carbon-viz-card">
      <ChartHeader title={props.title} description={props.description} />
      {!data().length ? <p class="carbon-viz__empty">{__dashCopy().copy.noData}</p> : (
        <div class="carbon-viz-donut-layout">
          <svg class="carbon-viz-donut" viewBox="0 0 140 140" role="img" aria-label={`${props.title}. ${data().map((item) => `${item.label}: ${valueText(item.value, props.valueFormatter)}`).join(", ")}`}>
            <circle class="carbon-viz-donut__track" cx="70" cy="70" r={radius} />
            {segments().map(({ item, index, offset, length }) => (
              <circle
                class={`carbon-viz-donut__segment carbon-viz-color-${index % paletteSize}`}
                cx="70"
                cy="70"
                r={radius}
                stroke-dasharray={`${length} ${Math.max(0, circumference - length)}`}
                stroke-dashoffset={-offset}
                transform="rotate(-90 70 70)"
              />
            ))}
            <text class="carbon-viz-donut__value" x="70" y="66" text-anchor="middle">{props.centerValue ?? valueText(total(), props.valueFormatter)}</text>
            <text class="carbon-viz-donut__label" x="70" y="83" text-anchor="middle">{(props.centerLabel ?? "Total")}</text>
          </svg>
          <div class="carbon-viz-legend" aria-label={`${props.title} legend`}>
            {data().map((item, index) => (
              <div class="carbon-viz-legend__row">
                <span class={`carbon-viz-legend__swatch carbon-viz-color-${index % paletteSize}`} aria-hidden="true" />
                <span class="carbon-viz-legend__label">{item.label}</span>
                <strong>{valueText(item.value, props.valueFormatter)}</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </Layer>
  );
}

export function CarbonBarChart(props: ChartProps) {
  const __dashCopy = currentDashCopy;
  const data = () => usable(props.items);
  const min = () => Math.min(0, ...data().map((item) => item.value));
  const max = () => Math.max(0, ...data().map((item) => item.value));
  const width = 560;
  const left = 156;
  const right = 76;
  const rowHeight = 42;
  const chartHeight = () => Math.max(150, data().length * rowHeight + 20);
  const drawable = width - left - right;
  const range = () => Math.max(1, max() - min());
  const xFor = (value: number) => left + ((value - min()) / range()) * drawable;
  const zeroX = xFor(0);

  return (
    <Layer withBackground class="carbon-viz-card">
      <ChartHeader title={props.title} description={props.description} />
      {!data().length ? <p class="carbon-viz__empty">{__dashCopy().copy.noData}</p> : (
        <svg class="carbon-viz-bar" viewBox={`0 0 ${width} ${chartHeight()}`} role="img" aria-label={`${props.title}. ${data().map((item) => `${item.label}: ${valueText(item.value, props.valueFormatter)}`).join(", ")}`}>
          <line class="carbon-viz-gridline" x1={zeroX} x2={zeroX} y1="0" y2={chartHeight()} />
          {data().map((item, index) => {
            const y = 8 + index * rowHeight;
            const valueX = xFor(item.value);
            const barX = Math.min(zeroX, valueX);
            const barWidth = Math.abs(valueX - zeroX);
            return (
              <g>
                <text class="carbon-viz-axis-label" x="0" y={y + 16}>{shortLabel(item.label)}</text>
                <rect class="carbon-viz-bar__track" x={left} y={y + 4} width={drawable} height="14" />
                <rect class={`carbon-viz-bar__value carbon-viz-color-${index % paletteSize}`} x={barX} y={y + 4} width={barWidth ? Math.max(2, barWidth) : 0} height="14" />
                <text class="carbon-viz-value-label" x={width - 2} y={y + 16} text-anchor="end">{valueText(item.value, props.valueFormatter)}</text>
              </g>
            );
          })}
        </svg>
      )}
    </Layer>
  );
}

export function CarbonLineChart(props: ChartProps) {
  const __dashCopy = currentDashCopy;
  const data = () => usable(props.items);
  const width = 560;
  const height = 230;
  const left = 34;
  const right = 16;
  const top = 18;
  const bottom = 42;
  const min = () => Math.min(0, ...data().map((item) => item.value));
  const max = () => Math.max(0, ...data().map((item) => item.value));
  const range = () => Math.max(1, max() - min());
  const drawableWidth = width - left - right;
  const drawableHeight = height - top - bottom;
  const coordinates = () => data().map((item, index) => ({
    ...item,
    x: data().length === 1 ? left + drawableWidth / 2 : left + (index / (data().length - 1)) * drawableWidth,
    y: top + drawableHeight - ((item.value - min()) / range()) * drawableHeight,
  }));
  const points = () => coordinates().map((item) => `${item.x},${item.y}`).join(" ");

  return (
    <Layer withBackground class="carbon-viz-card">
      <ChartHeader title={props.title} description={props.description} />
      {!data().length ? <p class="carbon-viz__empty">{__dashCopy().copy.noData}</p> : (
        <>
          <svg class="carbon-viz-line" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${props.title}. ${data().map((item) => `${item.label}: ${valueText(item.value, props.valueFormatter)}`).join(", ")}`}>
            {[0, 1, 2, 3].map((step) => {
              const y = top + (step / 3) * drawableHeight;
              const value = max() - (step / 3) * range();
              return <g><line class="carbon-viz-gridline" x1={left} x2={width - right} y1={y} y2={y} /><text class="carbon-viz-axis-label" x={left - 5} y={y + 4} text-anchor="end">{valueText(value, props.valueFormatter)}</text></g>;
            })}
            <polyline class="carbon-viz-line__path" points={points()} />
            {coordinates().map((item, index) => (
              <g>
                <circle class={`carbon-viz-line__point carbon-viz-color-${index % paletteSize}`} cx={item.x} cy={item.y} r="4" />
                <text class="carbon-viz-line__label" x={item.x} y={height - 16} text-anchor="middle">{shortLabel(item.label)}</text>
              </g>
            ))}
          </svg>
          <div class="carbon-viz-line-values" aria-label={`${props.title} values`}>
            {data().map((item) => <span><strong>{valueText(item.value, props.valueFormatter)}</strong><small>{item.label}</small></span>)}
          </div>
        </>
      )}
    </Layer>
  );
}
