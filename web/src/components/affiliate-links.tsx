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
export function AffiliateLinks(props: { link: string; stats: AffiliateLinkStats[]; fr: boolean }) {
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
      <h3>{props.fr ? "Un lien par communauté" : "One link per community"}</h3>
      <p>
        {props.fr
          ? "Créez un lien pour chaque groupe, page, pays ou canal (par exemple « cameroun-telegram »). Vous voyez ensuite les inscriptions, les clients et les commissions de chaque lien. La commission est la même pour tous vos liens."
          : "Create a link for each group, page, country or channel (for example \"cameroon-telegram\"). You then see the sign-ups, customers and commissions of each link. The commission is the same for all your links."}
      </p>
      <div class="affiliate-links__builder">
        <TextInput
          id="affiliate-link-name"
          labelText={props.fr ? "Nom du lien" : "Link name"}
          placeholder={props.fr ? "cameroun-telegram" : "cameroon-telegram"}
          helperText={sub() && sub() !== name() ? `${props.fr ? "Utilisé dans le lien" : "Used in the link"} : ${sub()}` : props.fr ? "Lettres, chiffres, - et _ ; 40 caractères au plus." : "Letters, digits, - and _; up to 40 characters."}
          value={name()}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
        />
        <TextInput id="affiliate-link-built" labelText={props.fr ? "Lien à partager" : "Link to share"} value={built()} readOnly placeholder={props.fr ? "Saisissez un nom de lien" : "Enter a link name"} />
        <Button renderIcon={Copy} disabled={!valid()} onClick={() => void copy(built())}>
          {copied() && copied() === built() ? (props.fr ? "Copié" : "Copied") : props.fr ? "Copier" : "Copy"}
        </Button>
      </div>
      <TableContainer title={props.fr ? "Résultats par lien" : "Results per link"}>
        <Table size="lg">
          <TableHead>
            <TableRow>
              <TableHeader>{props.fr ? "Lien" : "Link"}</TableHeader>
              <TableHeader>{props.fr ? "Inscriptions" : "Sign-ups"}</TableHeader>
              <TableHeader>{props.fr ? "Clients payants" : "Paying customers"}</TableHeader>
              <TableHeader>{props.fr ? "Commissions" : "Commissions"}</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {props.stats.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4}>{props.fr ? "Aucune inscription pour le moment." : "No sign-ups yet."}</TableCell>
              </TableRow>
            ) : (
              props.stats.map((item) => (
                <TableRow>
                  <TableCell>{item.sub ? <code>{item.sub}</code> : props.fr ? "Lien principal (sans nom)" : "Main link (no name)"}</TableCell>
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
