import { tr } from "@/lib/ui-i18n";
import { createSignal } from "solid-js";
import { Button, Layer, Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow, TextInput } from "@/carbon";
import { Copy } from "@/carbon/icons";

export type AffiliateLinkStats = { sub: string; signups: number; customers: number; earnedMicros: number };

const SUB_PATTERN = /^[a-z0-9][a-z0-9_-]{0,39}$/;

// Turns "Cameroun Telegram" into "cameroun-telegram": lowercase letters, digits, - and _.
function toSub(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

const usd = (micros: number) => `$${(micros / 1_000_000).toFixed(2)}`;

// One link per community, page or country: the same affiliate code with a link name (?sub=...).
// Sign-ups and commissions are then shown per link name.
export function AffiliateLinks(props: { link: string; stats: AffiliateLinkStats[] }) {
  const [name, setName] = createSignal("");
  const [copied, setCopied] = createSignal("");
  const sub = () => toSub(name());
  const valid = () => SUB_PATTERN.test(sub());
  const built = () => valid() ? `${props.link}&sub=${sub()}` : "";

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      window.setTimeout(() => setCopied(""), 2000);
    } catch {
      // Clipboard can be blocked; the field stays selectable.
    }
  };

  return (
    <Layer withBackground class="dash-section affiliate-activity affiliate-links">
      <h3>{tr("One link per community")}</h3>
      <p>
        {tr("Create a link for each group, page, country or channel (for example \"cameroon-telegram\"). You then see the sign-ups, customers and commissions of each link. The commission is the same for all your links.")}
      </p>
      <div class="affiliate-links__builder">
        <TextInput
          id="affiliate-link-name"
          labelText={tr("Link name")}
          placeholder={"cameroon-telegram"}
          helperText={sub() && sub() !== name() ? `${tr("Used in the link")}: ${sub()}` : tr("Letters, digits, - and _; up to 40 characters.")}
          value={name()}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
        />
        <TextInput id="affiliate-link-built" labelText={tr("Link to share")} value={built()} readOnly placeholder={tr("Link name")} />
        <Button data-kh-track="affiliate_links.copy" renderIcon={Copy} disabled={!valid()} onClick={() => void copy(built())}>
          {copied() && copied() === built() ? tr("Copied") : tr("Copy")}
        </Button>
      </div>
      <TableContainer title={tr("Results per link")}>
        <Table size="lg">
          <TableHead>
            <TableRow>
              <TableHeader>{tr("Link")}</TableHeader>
              <TableHeader>{tr("Sign-ups")}</TableHeader>
              <TableHeader>{tr("Paying customers")}</TableHeader>
              <TableHeader>{tr("Commissions")}</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {props.stats.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4}>{tr("No sign-ups yet.")}</TableCell>
              </TableRow>
            ) : (
              props.stats.map((item) => (
                <TableRow>
                  <TableCell>{item.sub ? <code>{item.sub}</code> : tr("Main link (no name)")}</TableCell>
                  <TableCell>{item.signups}</TableCell>
                  <TableCell>{item.customers}</TableCell>
                  <TableCell>{usd(item.earnedMicros)}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Layer>
  );
}
