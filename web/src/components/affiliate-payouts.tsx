import { createSignal, createEffect, on, onCleanup } from "solid-js";
import "./affiliate-payouts.scss";

import {
  Button,
  InlineNotification,
  Layer,
  Select,
  SelectItem,
  SkeletonText,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  TextArea,
  TextInput,
  Tile,
} from "@/carbon";
import { affiliatePayoutCall, PayoutRequestError, type PayoutMethodKind, type PayoutOverview } from "@/lib/affiliate-payouts-api";
import { trObject } from "@/lib/ui-i18n";

const usd = (micros: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(micros / 1_000_000);

function copyFor(fr: boolean, program: "affiliate" | "referral") {
  const base = copyText(fr);
  if (program !== "referral") return base;
  return { ...base, description: fr ? "Vos commissions de parrainage approuvées sont versées sur demande à partir de 50 $, par Mobile Money ou Stripe." : "Your approved referral commissions are paid out on request from $50, by Mobile Money or Stripe." };
}

function copyText(fr: boolean) {
  return fr
    ? {
        title: "Versements",
        description: "Vos commissions approuvées sont versées sur demande à partir de 50 $.",
        available: "Disponible pour un versement",
        minimum: "Minimum",
        method: "Moyen de versement",
        kind: "Type",
        bank: "Virement bancaire",
        paypal: "PayPal",
        stripe: "Stripe",
        mobile: "Mobile Money",
        labelBank: "Nom du compte",
        labelStripe: "Libellé (facultatif)",
        detailsStripe: "Adresse e-mail ou identifiant (acct_...) du compte Stripe",
        labelMobile: "Opérateur (Orange Money, MTN MoMo)",
        labelPaypal: "Libellé (facultatif)",
        detailsBank: "Titulaire, banque et IBAN ou numéro de compte",
        detailsMobile: "Numéro de téléphone avec indicatif pays",
        detailsPaypal: "Adresse e-mail du compte PayPal",
        save: "Enregistrer le moyen de versement",
        saved: "Moyen de versement enregistré",
        edit: "Modifier",
        cancel: "Annuler",
        request: "Demander un versement",
        requested: "Demande de versement envoyée",
        needMethod: "Ajoutez un moyen de versement pour demander un versement.",
        below: "Il vous faut au moins 50 $ de commissions approuvées.",
        open: "Une demande de versement est en cours de traitement. Le moyen de versement ne peut pas être modifié.",
        history: "Historique des versements",
        date: "Date",
        reference: "Référence",
        amount: "Montant",
        status: "Statut",
        proof: "Référence du paiement",
        statuses: { requested: "demandé", processing: "en cours", paid: "versé", rejected: "refusé" } as Record<string, string>,
        none: "Aucune demande de versement pour le moment.",
        error: "Impossible de charger les versements.",
      }
    : {
        title: "Payouts",
        description: "Your approved commissions are paid out on request from $50.",
        available: "Available for a payout",
        minimum: "Minimum",
        method: "Payout method",
        kind: "Type",
        bank: "Bank transfer",
        paypal: "PayPal",
        stripe: "Stripe",
        mobile: "Mobile Money",
        labelBank: "Account name",
        labelStripe: "Label (optional)",
        detailsStripe: "Email address or account ID (acct_...) of your Stripe account",
        labelMobile: "Operator (Orange Money, MTN MoMo)",
        labelPaypal: "Label (optional)",
        detailsBank: "Account holder, bank name and IBAN or account number",
        detailsMobile: "Phone number with country code",
        detailsPaypal: "PayPal account email address",
        save: "Save payout method",
        saved: "Payout method saved",
        edit: "Edit",
        cancel: "Cancel",
        request: "Request a payout",
        requested: "Payout request sent",
        needMethod: "Add a payout method to request a payout.",
        below: "You need at least $50 of approved commissions.",
        open: "A payout request is being processed. The payout method cannot be changed.",
        history: "Payout history",
        date: "Date",
        reference: "Reference",
        amount: "Amount",
        status: "Status",
        proof: "Payment reference",
        statuses: { requested: "requested", processing: "processing", paid: "paid", rejected: "rejected" } as Record<string, string>,
        none: "No payout requests yet.",
        error: "Unable to load payouts.",
      };
}

export type PayoutProgram = "affiliate" | "referral";

export function AffiliatePayouts(props: { locale: string; program?: PayoutProgram; onChanged?: () => void }) {
  const fr = () => props.locale === "fr";
  const copy = () => trObject(copyFor(fr(), (props.program ?? "affiliate")));
  const [data, setData] = createSignal<PayoutOverview | null>(null);
  const [error, setError] = createSignal("");
  const [message, setMessage] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [editing, setEditing] = createSignal(false);
  const [kind, setKind] = createSignal<PayoutMethodKind>("mobile_money");
  const [label, setLabel] = createSignal("");
  const [details, setDetails] = createSignal("");

  createEffect(on([() => copy().error, () => (props.program ?? "affiliate")], () => {
    let active = true;
    affiliatePayoutCall({ action: "account_payouts", program: (props.program ?? "affiliate") })
      .then((result) => { if (active) setData(result); })
      .catch((failure) => { if (active) setError(failure instanceof PayoutRequestError ? failure.message : copy().error); });
    onCleanup(() => { active = false; });
  }));

  const run = async (body: Record<string, unknown>, success: string) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      setData(await affiliatePayoutCall({ ...body, program: (props.program ?? "affiliate") }));
      setMessage(success);
      setEditing(false);
      props.onChanged?.();
    } catch (failure) {
      setError(failure instanceof PayoutRequestError ? failure.message : copy().error);
    } finally {
      setBusy(false);
    }
  };

  
  

  const showForm = () => editing() || !data()!.method;
  const kindLabel = (value: string) => value === "bank" ? copy().bank : value === "mobile_money" ? copy().mobile : value === "stripe" ? copy().stripe : copy().paypal;
  const canRequest = () => Boolean(data()!.method) && !data()!.openRequest && data()!.requestableMicros >= data()!.minimumMicros;
  const hint = () => !data()!.method ? copy().needMethod : data()!.openRequest ? copy().open : data()!.requestableMicros < data()!.minimumMicros ? copy().below : "";
  const labelText = () => kind() === "stripe" ? copy().labelStripe : copy().labelMobile;
  const detailsText = () => kind() === "stripe" ? copy().detailsStripe : copy().detailsMobile;

  return <>{(!data() && !error()) ? (<Layer withBackground class="dash-section affiliate-activity"><SkeletonText heading width="30%" /><SkeletonText width="60%" /></Layer>) : (!data()) ? (<InlineNotification kind="error" lowContrast hideCloseButton title={copy().title} subtitle={error()} />) : (<Layer withBackground class="dash-section affiliate-activity affiliate-payouts">
    <h3>{copy().title}</h3>
    <p>{copy().description}</p>
    {error() && <InlineNotification kind="error" lowContrast title={copy().title} subtitle={error()} onCloseButtonClick={() => setError("")} />}
    {message() && <InlineNotification kind="success" lowContrast title={message()} onCloseButtonClick={() => setMessage("")} />}
    <div class="affiliate-kpis">
      <Tile class="affiliate-kpi"><span>{copy().available}</span><strong>{usd(data()!.requestableMicros)}</strong></Tile>
      <Tile class="affiliate-kpi"><span>{copy().minimum}</span><strong>{usd(data()!.minimumMicros)}</strong></Tile>
    </div>
    {data()!.method && !showForm() && <Tile class="affiliate-payout-method">
      <p><strong>{copy().method}</strong></p>
      <p>{kindLabel(data()!.method!.kind)}: {data()!.method!.label}</p>
      <p>{data()!.method!.details}</p>
      {!data()!.openRequest && <Button data-kh-track="affiliate_payouts.edit" kind="ghost" size="sm" onClick={() => { setKind(data()!.method!.kind === "stripe" ? "stripe" : "mobile_money"); setLabel(data()!.method!.label); setDetails(data()!.method!.details); setEditing(true); }}>{copy().edit}</Button>}
    </Tile>}
    {showForm() && !data()!.openRequest && <div class="affiliate-payout-form">
      <Select data-kh-track="affiliate_payouts.mobile" id={`${(props.program ?? "affiliate")}-payout-kind`} labelText={copy().kind} value={kind()} onChange={(event) => setKind(event.target.value as PayoutMethodKind)}>
        <SelectItem value="mobile_money" text={copy().mobile} />
        <SelectItem value="stripe" text={copy().stripe} />
      </Select>
      <TextInput id={`${(props.program ?? "affiliate")}-payout-label`} labelText={labelText()} value={label()} maxLength={80} onChange={(event) => setLabel(event.target.value)} />
      <TextArea id={`${(props.program ?? "affiliate")}-payout-details`} labelText={detailsText()} value={details()} maxLength={500} rows={3} onChange={(event) => setDetails(event.target.value)} />
      <div class="affiliate-payout-actions">
        <Button data-kh-track="affiliate_payouts.save" disabled={busy() || !details().trim()} onClick={() => void run({ action: "account_payout_method_set", kind: kind(), label: label(), details: details() }, copy().saved)}>{copy().save}</Button>
        {data()!.method && <Button data-kh-track="affiliate_payouts.cancel" kind="ghost" onClick={() => setEditing(false)}>{copy().cancel}</Button>}
      </div>
    </div>}
    <div class="affiliate-payout-actions">
      <Button data-kh-track="affiliate_payouts.request" disabled={busy() || !canRequest()} onClick={() => void run({ action: "account_payout_request" }, copy().requested)}>{copy().request}</Button>
      {hint() && <p class="affiliate-activity__note">{hint()}</p>}
    </div>
    <TableContainer title={copy().history}>
      <Table size="lg">
        <TableHead><TableRow>
          <TableHeader>{copy().date}</TableHeader><TableHeader>{copy().reference}</TableHeader><TableHeader>{copy().amount}</TableHeader><TableHeader>{copy().status}</TableHeader><TableHeader>{copy().proof}</TableHeader>
        </TableRow></TableHead>
        <TableBody>
          {data()!.requests.length === 0
            ? <TableRow><TableCell colSpan={5}>{copy().none}</TableCell></TableRow>
            : data()!.requests.map((item) => <TableRow>
              <TableCell>{new Date(item.requested_at).toLocaleDateString(props.locale)}</TableCell>
              <TableCell>{item.reference}</TableCell>
              <TableCell>{usd(item.amount_usd_micros)}</TableCell>
              <TableCell><Tag class="kh-dot" type={item.status === "paid" ? "green" : item.status === "rejected" ? "red" : "blue"} size="sm">{copy().statuses[item.status] || item.status}</Tag></TableCell>
              <TableCell>{item.payout_reference || ""}</TableCell>
            </TableRow>)}
        </TableBody>
      </Table>
    </TableContainer>
  </Layer>)}</>;
}
