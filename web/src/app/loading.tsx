import { tr } from "@/lib/ui-i18n";
// Shown at once while a page's code loads: the portal shell as placeholders, same classes as
// the real one so header, sidebar and content keep their size (src/app/loading.tsx).
import { Content, Header, SkeletonText } from "@/carbon";
import { KpiRowSkeleton, PanelSkeleton } from "@/components/loading-skeletons";

export function PageLoading() {
  return (
    <div class="portal-shell" aria-busy="true">
      <Header aria-label="KmerHosting Dashboard" />
      <nav class="cds--side-nav cds--side-nav--rail cds--side-nav--ux dash-carbon-sidenav" aria-hidden="true">
        <div class="kh-skel-tabs">
          {Array.from({ length: 6 }, () => <SkeletonText width="80%" />)}
        </div>
      </nav>
      <Content id="main-content" class="portal-content">
        <SkeletonText heading width="25%" />
        <KpiRowSkeleton count={4} />
        <PanelSkeleton lines={2} table={{ columns: 4, rows: 4 }} />
      </Content>
      <span class="cds--visually-hidden" role="status">{tr("Loading")}</span>
    </div>
  );
}
