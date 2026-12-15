import { Button } from "@/carbon";
import { Download } from "@/carbon/icons";
import { downloadCsv, microsToDecimal } from "@/lib/csv";

export type CommissionCsvRow = {
  id: string;
  source_product: string;
  gross_usd_micros: number;
  commission_usd_micros: number;
  status: string;
  earned_at: string;
  available_at: string;
};

// Exports the commissions table of the Referral and Affiliate views as CSV.
export function CommissionsCsvButton(props: { rows: CommissionCsvRow[]; filename: string; fr: boolean }) {
  const header = () => props.fr
    ? ["Date", "Produit", "Vente (USD)", "Commission (USD)", "Statut", "Disponible le"]
    : ["Date", "Product", "Sale (USD)", "Commission (USD)", "Status", "Available on"];
  const exportRows = () => downloadCsv(
    props.filename,
    header(),
    props.rows.map((item) => [
      item.earned_at.slice(0, 10), item.source_product, microsToDecimal(item.gross_usd_micros),
      microsToDecimal(item.commission_usd_micros), item.status, item.available_at.slice(0, 10),
    ]),
  );
  return <Button kind="ghost" size="sm" renderIcon={Download} disabled={!props.rows.length} onClick={exportRows}>{props.fr ? "Exporter en CSV" : "Export CSV"}</Button>;
}
