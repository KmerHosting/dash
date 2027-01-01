import { createSignal, createEffect, on, onCleanup } from "solid-js";
import { Button, InlineNotification, Select, SelectItem, Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "@/carbon";
import { ChevronLeft, ChevronRight } from "@/carbon/icons";
import { SectionSkeleton } from "@/components/loading-skeletons";
import { dashAuth } from "@/lib/dash-auth-api";
import { creditHistoryCopy } from "@/lib/credit-history-i18n";

type Entry = { id: string; type: string; amountMicros: number; balanceAfterMicros: number; product: string; description: string; createdAt: string };
type HistoryResponse = { entries: Entry[]; total: number; page: number; limit: number };

const PAGE_SIZE = 15;
const TYPES = ["manual_credit", "service_debit", "service_refund", "adjustment", "opening_balance", "reseller_hold", "reseller_hold_release"];

function usd(micros: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(micros / 1_000_000);
}

// The customer's own credit ledger, shown on the Credit page under the saved cards.
export function CreditHistory(props: { locale: string }) {
  const copy = () => creditHistoryCopy(props.locale);
  const [type, setType] = createSignal("");
  const [page, setPage] = createSignal(0);
  const [data, setData] = createSignal<HistoryResponse | null>(null);
  const [failed, setFailed] = createSignal(false);

  createEffect(on([type, page], () => {
    let active = true;
    dashAuth<HistoryResponse>("/account/credit/history", { type: type() || undefined, page: page(), limit: PAGE_SIZE })
      .then((result) => { if (active) { setData(result); setFailed(false); } })
      .catch(() => { if (active) setFailed(true); });
    onCleanup(() => { active = false; });
  }));

  const total = () => data()?.total ?? 0;
  const from = () => total() === 0 ? 0 : page() * PAGE_SIZE + 1;
  const to = () => Math.min(total(), page() * PAGE_SIZE + (data()?.entries.length ?? 0));
  const formatDate = (value: string) => new Intl.DateTimeFormat(props.locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

  return (
    <section class="credit-history" aria-labelledby="credit-history-title">
      <div class="credit-history__head">
        <div>
          <h2 id="credit-history-title" class="credit-page__heading">{copy().title}</h2>
          <p class="credit-history__intro">{copy().intro}</p>
        </div>
        <Select data-kh-track="credit_history.filter_label" id="credit-history-type" size="sm" labelText={copy().filterLabel} hideLabel value={type()} onChange={(event) => { setPage(0); setType(event.target.value); }}>
          <SelectItem value="" text={`${copy().filterLabel}: ${copy().all}`} />
          {TYPES.map((item) => <SelectItem value={item} text={copy().types[item] ?? item} />)}
        </Select>
      </div>
      {failed() ? <InlineNotification kind="error" lowContrast hideCloseButton title={copy().failed} /> : null}
      {!data() && !failed() ? <SectionSkeleton table={{ columns: 4, rows: 4 }} /> : null}
      {data() ? (
        <TableContainer>
          <Table size="md" aria-label={copy().title}>
            <TableHead>
              <TableRow>
                <TableHeader>{copy().description}</TableHeader>
                <TableHeader>{copy().date}</TableHeader>
                <TableHeader class="credit-history__number">{copy().amount}</TableHeader>
                <TableHeader class="credit-history__number">{copy().balance}</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {data()!.entries.length === 0 ? (
                <TableRow><TableCell colSpan={4}>{copy().empty}</TableCell></TableRow>
              ) : data()!.entries.map((entry) => (
                <TableRow>
                  <TableCell>
                    <span class="credit-history__what">
                      <strong>{entry.description || copy().products[entry.product] || entry.product}</strong>
                      <span>{copy().types[entry.type] ?? entry.type}</span>
                    </span>
                  </TableCell>
                  <TableCell>{formatDate(entry.createdAt)}</TableCell>
                  <TableCell class={`credit-history__number${entry.amountMicros > 0 ? " credit-history__number--in" : ""}`}>{entry.amountMicros > 0 ? "+" : "-"}{usd(Math.abs(entry.amountMicros))}</TableCell>
                  <TableCell class="credit-history__number">{usd(entry.balanceAfterMicros)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : null}
      {data() && total() > 0 ? (
        <div class="credit-history__pager">
          <span>{copy().range.replace("{{from}}", String(from())).replace("{{to}}", String(to())).replace("{{total}}", String(total()))}</span>
          <Button data-kh-track="credit_history.previous" size="sm" kind="ghost" renderIcon={ChevronLeft} disabled={page() === 0} onClick={() => setPage(page() - 1)}>{copy().previous}</Button>
          <Button data-kh-track="credit_history.next" size="sm" kind="ghost" renderIcon={ChevronRight} disabled={to() >= total()} onClick={() => setPage(page() + 1)}>{copy().next}</Button>
        </div>
      ) : null}
    </section>
  );
}
