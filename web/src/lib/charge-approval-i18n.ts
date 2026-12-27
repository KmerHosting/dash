// Wording of the payment approval page. English and French are written, Chinese is in i18n/ui; other languages fall back to English.
import { normalizeLocale } from "./locales";
import { localizeCopy } from "./ui-i18n";

const en = {
  title: "Pay {merchant}",
  loadingTitle: "Payment request",
  loading: "Loading the payment request",
  application: "Application",
  item: "Purchase",
  balance: "Your account credit",
  balanceAfter: "Credit after payment",
  refunded: "Refunded to your credit",
  pay: "Pay {amount}",
  paying: "Paying",
  cancel: "Cancel payment",
  addCredit: "Add credit",
  shortTitle: "Not enough credit",
  shortBody: "Add at least {amount} to pay.",
  note: "Paid once from your KmerHosting account credit. {merchant} wrote the purchase description.",
  status: { pending: "Waiting", paid: "Paid", cancelled: "Cancelled", expired: "Expired", failed: "Not paid" },
  paidBody: "The receipt is in your invoices. Go back to {merchant} to continue.",
  closedBody: "Nothing was charged. Go back to {merchant} to try again.",
  back: "Return to {merchant}",
  missingTitle: "Payment request not found",
  missingBody: "It does not exist or belongs to another KmerHosting account. Sign in with the account you used in the application.",
  dashboard: "Open the dashboard",
  switchAccount: "Use another account",
  failedTitle: "Something went wrong",
};

type ChargeApprovalCopy = typeof en;

const fr: ChargeApprovalCopy = {
  title: "Payer {merchant}",
  loadingTitle: "Demande de paiement",
  loading: "Chargement de la demande de paiement",
  application: "Application",
  item: "Achat",
  balance: "Votre crédit",
  balanceAfter: "Crédit après paiement",
  refunded: "Remboursé sur votre crédit",
  pay: "Payer {amount}",
  paying: "Paiement en cours",
  cancel: "Annuler le paiement",
  addCredit: "Ajouter du crédit",
  shortTitle: "Crédit insuffisant",
  shortBody: "Ajoutez au moins {amount} pour payer.",
  note: "Payé une seule fois avec votre crédit KmerHosting. La description de l'achat est rédigée par {merchant}.",
  status: { pending: "En attente", paid: "Payé", cancelled: "Annulé", expired: "Expiré", failed: "Non payé" },
  paidBody: "Le reçu est dans vos factures. Retournez sur {merchant} pour continuer.",
  closedBody: "Rien n'a été débité. Retournez sur {merchant} pour réessayer.",
  back: "Retourner sur {merchant}",
  missingTitle: "Demande de paiement introuvable",
  missingBody: "Elle n'existe pas ou appartient à un autre compte KmerHosting. Connectez-vous avec le compte utilisé dans l'application.",
  dashboard: "Ouvrir le tableau de bord",
  switchAccount: "Utiliser un autre compte",
  failedTitle: "Une erreur est survenue",
};

export function chargeApprovalCopy(locale: string): ChargeApprovalCopy {
  return locale === "fr" ? fr : localizeCopy(en, normalizeLocale(locale) ?? "en");
}
