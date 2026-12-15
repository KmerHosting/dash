// Loading placeholders that keep the same footprint as the loaded page, copied from the LXC
// portal (src/components/dashboard/ui.tsx there): figures, panels and tables drawn as Carbon
// skeletons instead of a spinner. Spinners (InlineLoading) stay only for actions in progress.
import { DataTableSkeleton, SkeletonText } from "@/carbon";

export function KpiRowSkeleton(props: { count?: number }) {
  return (
    <div class="kh-skel-kpis" aria-busy="true">
      {Array.from({ length: (props.count ?? 4) }, (_, index) => (
        <div class="kh-skel-kpi">
          <SkeletonText width="45%" />
          <SkeletonText heading width="55%" />
          <SkeletonText width="35%" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton(props: { columns: number; rows?: number }) {
  return (
    <DataTableSkeleton
      class="kd-table-skeleton"
      columnCount={props.columns}
      rowCount={(props.rows ?? 4)}
      showHeader={false}
      showToolbar={false}
    />
  );
}

export function PanelSkeleton(props: {
  lines?: number;
  table?: { columns: number; rows?: number };
}) {
  return (
    <section class="kh-skel-panel" aria-busy="true">
      <SkeletonText heading width="30%" />
      {Array.from({ length: (props.lines ?? 0) }, (_, index) => (
        <SkeletonText width={`${[90, 75, 82, 60, 70, 55][index % 6]}%`} />
      ))}
      {props.table ? <TableSkeleton columns={props.table.columns} rows={props.table.rows} /> : null}
    </section>
  );
}

// A whole service page while it loads: the tabs, the selected service, then its details.
export function WorkspaceSkeleton(props: { kpis?: number; tabs?: number }) {
  return (
    <div aria-busy="true">
      {(props.kpis ?? 0) ? <KpiRowSkeleton count={(props.kpis ?? 0)} /> : null}
      {(props.tabs ?? 4) ? (
        <div class="kh-skel-tabs">
          {Array.from({ length: (props.tabs ?? 4) }, (_, index) => <SkeletonText width="7rem" />)}
        </div>
      ) : null}
      <div class="kh-skel-split">
        <PanelSkeleton lines={4} />
        <PanelSkeleton lines={4} />
      </div>
      <PanelSkeleton table={{ columns: 5, rows: 3 }} />
    </div>
  );
}

// A section inside a page (a list, a table or a few lines of details).
export function SectionSkeleton(props: { table?: { columns: number; rows?: number }; lines?: number }) {
  return props.table ? <TableSkeleton columns={props.table.columns} rows={props.table.rows ?? 3} /> : (
    <div class="kh-skel-section" aria-busy="true">
      {Array.from({ length: (props.lines ?? 3) }, (_, index) => (
        <SkeletonText width={`${[90, 75, 82, 60, 70, 55][index % 6]}%`} />
      ))}
    </div>
  );
}
