import { createSignal, createEffect, on } from "solid-js";
import { ActionableNotification, Layer, Modal, StructuredListBody, StructuredListCell, StructuredListHead, StructuredListRow, StructuredListWrapper, Tag, TextArea } from "@/carbon";
import { dashRefunds } from "@/lib/dash-auth-api";
import { useNotifications } from "@/lib/notifications";
import { trObject, uiLocale } from "@/lib/ui-i18n";

// Invoices and receipts view: refund requests for new Shared Hosting purchases (30 days) and for the
// first paid VPS Hosting (LXC) of the account (72 hours). Refunded to the KmerHosting account credit.

type Eligible = { documentId: string; number: string; product?: string; description: string; amountUsd: number; issuedAt: string; deadline: string };
type RefundRequest = { id: string; reference: string; product?: string; description: string; amountUsd: number; status: "requested" | "approved" | "rejected" | "refunded"; adminNote: string | null; createdAt: string };
type Overview = { windowDays: number; vpsWindowHours?: number; eligible: Eligible[]; requests: RefundRequest[] };

const COPY = {
  en: {
    title: "Refund requests",
    intro: "New Shared Hosting purchases can be refunded within {days} days of activation. Your first paid VPS Hosting (LXC) can be refunded within {hours} hours of payment, once per account, up to 100 GB of traffic. Approved refunds are added to your KmerHosting account credit.",
    request: "Request a refund",
    until: "Request by {date} ({days}-day guarantee)",
    untilVps: "Request by {date} ({hours}-hour guarantee)",
    vps: "VPS Hosting (LXC): {description}",
    modalTitle: "Request a refund",
    modalBody: "{description} ({amount}). The refund is added to your account credit once approved.",
    modalVps: "After approval, the server is stopped and you can no longer start it. An administrator deletes it with its data later. Save your files before you send the request.",
    reason: "Why are you asking for a refund?",
    reasonHelp: "At least 10 characters.",
    submit: "Send request",
    cancel: "Cancel",
    sent: "Refund request sent",
    failed: "Unable to send the request",
    history: "Your requests",
    status: { requested: "In review", approved: "Approved", rejected: "Declined", refunded: "Refunded to credit" },
    columns: ["Reference", "Purchase", "Amount", "Status"],
  },
  fr: {
    title: "Demandes de remboursement",
    intro: "Les nouveaux achats d'hébergement mutualisé peuvent être remboursés dans les {days} jours suivant l'activation. Votre premier hébergement VPS (LXC) payant peut être remboursé dans les {hours} heures suivant le paiement, une fois par compte, jusqu'à 100 Go de trafic. Les remboursements approuvés sont ajoutés à votre crédit KmerHosting.",
    request: "Demander un remboursement",
    until: "Demande possible jusqu'au {date} (garantie de {days} jours)",
    untilVps: "Demande possible jusqu'au {date} (garantie de {hours} heures)",
    vps: "Hébergement VPS (LXC) : {description}",
    modalTitle: "Demander un remboursement",
    modalBody: "{description} ({amount}). Le remboursement est ajouté à votre crédit dès son approbation.",
    modalVps: "Après approbation, le serveur est arrêté et vous ne pouvez plus le démarrer. Un administrateur le supprime plus tard avec ses données. Sauvegardez vos fichiers avant d'envoyer la demande.",
    reason: "Pourquoi demandez-vous un remboursement ?",
    reasonHelp: "10 caractères minimum.",
    submit: "Envoyer la demande",
    cancel: "Annuler",
    sent: "Demande de remboursement envoyée",
    failed: "Impossible d'envoyer la demande",
    history: "Vos demandes",
    status: { requested: "En cours d'examen", approved: "Approuvée", rejected: "Refusée", refunded: "Remboursée en crédit" },
    columns: ["Référence", "Achat", "Montant", "Statut"],
  },
} as const;

const usd = (value: number) => `$${value.toFixed(2)}`;
const tagType = { requested: "blue", approved: "green", rejected: "red", refunded: "green" } as const;

export function RefundRequests() {
  const __notifications = useNotifications();
  const fr = typeof document !== "undefined" && document.documentElement.lang.startsWith("fr");
  const copy = () => fr ? COPY.fr : trObject(COPY.en);
  const [data, setData] = createSignal<Overview | null>(null);
  const [target, setTarget] = createSignal<Eligible | null>(null);
  const [reason, setReason] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const locale = fr ? "fr-FR" : uiLocale() === "en" ? "en-GB" : uiLocale();
  const isVps = (item: { product?: string }) => item.product === "lxc";
  const windows = (text: string) => text.replace("{days}", String(data()?.windowDays ?? 30)).replace("{hours}", String(data()?.vpsWindowHours ?? 72));
  const name = (item: { product?: string; description: string }) => isVps(item) ? copy().vps.replace("{description}", () => item.description) : item.description;
  // A 72-hour limit needs the time as well as the day.
  const until = (item: Eligible) => windows(isVps(item) ? copy().untilVps : copy().until).replace("{date}", new Date(item.deadline).toLocaleString(locale, {
    day: "numeric", month: "long", year: "numeric", ...(isVps(item) ? { hour: "2-digit", minute: "2-digit" } as const : {}),
  }));

  const load = () => {
    dashRefunds<Overview>("/account/refunds").then(setData).catch(() => setData(null));
  };
  createEffect(on([() => load], () => { load(); }));

  const submit = async () => {
    if (!target()) return;
    setBusy(true);
    try {
      await dashRefunds("/account/refunds/create", { documentId: target()!.documentId, reason: reason() });
      __notifications.notify({ kind: "success", title: copy().sent });
      setTarget(null);
      setReason("");
      load();
    } catch (error) {
      __notifications.notify({ kind: "error", title: copy().failed, subtitle: error instanceof Error ? error.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  
  return <>{(!data() || (!data()!.eligible.length && !data()!.requests.length)) ? (null) : ((
    <Layer withBackground class="dash-section refund-requests">
      <h3>{copy().title}</h3>
      <p>{windows(copy().intro)}</p>
      {data()!.eligible.map((item) => (
        <ActionableNotification data-kh-track="refund_requests.amount_usd"
          kind="info"
          lowContrast
          hideCloseButton
          inline
          title={`${name(item)} (${usd(item.amountUsd)})`}
          subtitle={until(item)}
          actionButtonLabel={copy().request}
          onActionButtonClick={() => setTarget(item)}
        />
      ))}
      {data()!.requests.length ? (
        <>
          <h4>{copy().history}</h4>
          <StructuredListWrapper aria-label={copy().history}>
            <StructuredListHead>
              <StructuredListRow head>{copy().columns.map((column) => <StructuredListCell head>{column}</StructuredListCell>)}</StructuredListRow>
            </StructuredListHead>
            <StructuredListBody>
              {data()!.requests.map((request) => (
                <StructuredListRow>
                  <StructuredListCell>{request.reference}</StructuredListCell>
                  <StructuredListCell>{name(request)}</StructuredListCell>
                  <StructuredListCell>{usd(request.amountUsd)}</StructuredListCell>
                  <StructuredListCell>
                    <Tag class="kh-dot" type={tagType[request.status]} size="sm">{copy().status[request.status]}</Tag>
                    {request.adminNote ? <span class="table-secondary">{request.adminNote}</span> : null}
                  </StructuredListCell>
                </StructuredListRow>
              ))}
            </StructuredListBody>
          </StructuredListWrapper>
        </>
      ) : null}
      <Modal data-kh-track="refund_requests.modal_title"
        open={Boolean(target())}
        modalHeading={copy().modalTitle}
        primaryButtonText={copy().submit}
        secondaryButtonText={copy().cancel}
        primaryButtonDisabled={busy() || reason().trim().length < 10}
        onRequestClose={() => setTarget(null)}
        onRequestSubmit={() => void submit()}
        size="sm"
      >
        {target() ? <p>{copy().modalBody.replace("{description}", () => name(target()!)).replace("{amount}", usd(target()!.amountUsd))}</p> : null}
        {target() && isVps(target()!) ? <p>{copy().modalVps}</p> : null}
        <TextArea id="refund-reason" labelText={copy().reason} helperText={copy().reasonHelp} value={reason()} maxCount={2000} onChange={(event) => setReason(event.target.value)} />
      </Modal>
    </Layer>
  ))}</>;
}
