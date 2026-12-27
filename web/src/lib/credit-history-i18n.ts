// Wording for the credit history table. English and French are written, Chinese is in i18n/ui; other languages fall back to English.
import { normalizeLocale } from "./locales";
import { localizeCopy } from "./ui-i18n";

export type CreditHistoryCopy = {
  title: string; intro: string; empty: string; failed: string; date: string; type: string; description: string; amount: string; balance: string;
  filterLabel: string; all: string; previous: string; next: string; range: string;
  types: Record<string, string>; products: Record<string, string>;
};

const en: CreditHistoryCopy = {
  title: "Credit history", intro: "Every change to your account credit: top-ups, purchases, renewals and refunds.", empty: "No credit movement yet.", failed: "Unable to load your credit history.",
  date: "Date", type: "Type", description: "Description", amount: "Amount", balance: "Balance after",
  filterLabel: "Type", all: "All", previous: "Previous", next: "Next", range: "{{from}}-{{to}} of {{total}}",
  types: { opening_balance: "Opening balance", manual_credit: "Credit added", service_debit: "Purchase", service_refund: "Refund", adjustment: "Adjustment", reseller_hold: "Reserved", reseller_hold_release: "Reservation released" },
  products: { dashboard: "Account", domain: "Domains", emails: "Email Hosting", lxc: "LXC VPS Hosting", runverse: "Runverse" },
};

const fr: CreditHistoryCopy = {
  title: "Historique du crédit", intro: "Chaque mouvement de votre crédit : recharges, achats, renouvellements et remboursements.", empty: "Aucun mouvement de crédit pour le moment.", failed: "Impossible de charger l’historique du crédit.",
  date: "Date", type: "Type", description: "Description", amount: "Montant", balance: "Solde après",
  filterLabel: "Type", all: "Tous", previous: "Précédent", next: "Suivant", range: "{{from}}-{{to}} sur {{total}}",
  types: { opening_balance: "Solde initial", manual_credit: "Crédit ajouté", service_debit: "Achat", service_refund: "Remboursement", adjustment: "Ajustement", reseller_hold: "Réservé", reseller_hold_release: "Réservation libérée" },
  products: { dashboard: "Compte", domain: "Domaines", emails: "Hébergement e-mail", lxc: "Hébergement VPS LXC", runverse: "Runverse" },
};

export function creditHistoryCopy(locale: string): CreditHistoryCopy {
  return locale === "fr" ? fr : localizeCopy(en, normalizeLocale(locale) ?? "en");
}
