import '@carbon/charts/styles.css';
import { DonutChart as VanillaDonut, SimpleBarChart as VanillaSimpleBar, type ChartOptions } from '@carbon/charts';
import { createEffect, on, onCleanup, onMount } from 'solid-js';

export { ScaleTypes } from '@carbon/charts';

type ChartInstance = { model: { setData: (data: unknown) => void; setOptions: (options: unknown) => void }; destroy?: () => void };
type ChartConstructor = new (holder: HTMLDivElement, config: { data: unknown; options: unknown }) => ChartInstance;

function chartComponent(Ctor: ChartConstructor) {
  return (props: { data: unknown[]; options: ChartOptions | Record<string, unknown> }) => {
    let holder!: HTMLDivElement;
    let chart: ChartInstance | undefined;
    onMount(() => {
      chart = new Ctor(holder, { data: props.data, options: props.options });
    });
    createEffect(on(() => props.data, (data) => chart?.model.setData(data), { defer: true }));
    createEffect(on(() => props.options, (options) => chart?.model.setOptions(options), { defer: true }));
    onCleanup(() => chart?.destroy?.());
    return <div ref={holder} class="chart-holder" />;
  };
}

/** Carbon Charts donut, as `@carbon/charts-react` renders it. */
export const DonutChart = chartComponent(VanillaDonut as unknown as ChartConstructor);
/** Carbon Charts simple bar chart, as `@carbon/charts-react` renders it. */
export const SimpleBarChart = chartComponent(VanillaSimpleBar as unknown as ChartConstructor);
