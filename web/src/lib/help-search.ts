import { HELP_ARTICLES, type HelpArticle } from "@/lib/help-articles";

// Articles are in English; French (and common short) words are mapped to the English terms
// used in the docs so suggestions also work for French requests.
const SYNONYMS: Record<string, string[]> = {
  paiement: ["payment", "billing"], payer: ["payment"], facture: ["invoice", "billing"], factures: ["invoice", "billing"],
  credit: ["credit"], crédit: ["credit"], recharge: ["credit", "payment"], recharger: ["credit", "payment"],
  renouvellement: ["renewal", "renewals"], renouveler: ["renewal"], expire: ["renewal"], expiré: ["renewal"],
  annulation: ["cancellation"], annuler: ["cancellation"], rembourser: ["billing"], remboursement: ["billing"],
  domaine: ["domain", "domains"], domaines: ["domains"], transfert: ["transfer", "domains"], dns: ["dns"],
  serveurs: ["nameserver"], propagation: ["dns", "propagation"],
  mail: ["email", "mailbox"], courriel: ["email"], messagerie: ["email", "mailbox"], boîte: ["mailbox"], boite: ["mailbox"],
  hébergement: ["hosting"], hebergement: ["hosting"], site: ["hosting"], wordpress: ["hosting"], cpanel: ["hosting", "cpanel"], directadmin: ["hosting", "directadmin"],
  gratuit: ["free"], gratuite: ["free"], suspendu: ["suspended", "inactivity"], suspension: ["suspended", "inactivity"],
  vps: ["vps", "lxc", "kvm"], serveur: ["vps", "server"], redémarrer: ["vps"], ssh: ["vps", "terminal"],
  clé: ["api", "key"], cle: ["api", "key"], api: ["api", "keys"], cli: ["cli", "command-line"], mcp: ["mcp"],
  connexion: ["access", "credentials"], mot: ["password"], passe: ["password"], password: ["credentials", "access"],
  parrainage: ["referral"], affiliation: ["affiliate"], sécurité: ["security"], securite: ["security"],
  ip: ["ip", "networking"], réseau: ["networking"], reseau: ["networking"], erreur: ["troubleshooting", "errors"],
  bug: ["troubleshooting"], panne: ["troubleshooting", "operations"], lent: ["troubleshooting"],
};

const STOP = new Set(["the", "and", "for", "with", "my", "is", "a", "an", "to", "of", "in", "on", "it", "i", "can", "not", "le", "la", "les", "de", "des", "du", "un", "une", "mon", "ma", "mes", "et", "pour", "avec", "est", "pas", "je", "ne", "sur", "dans", "how", "what", "why", "does"]);

function words(text: string) {
  return text.toLowerCase().normalize("NFC").split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 1 && !STOP.has(word));
}

function stem(word: string) {
  return word.replace(/(ing|es|s)$/, "");
}

const INDEX = HELP_ARTICLES.map((article) => ({
  article,
  title: new Set(words(article.title).map(stem)),
  body: new Set(words(`${article.title} ${article.description} ${article.url.replace(/[/-]/g, " ")}`).map(stem)),
}));

/** Up to `limit` docs articles that match what the customer is typing, best first. */
export function suggestHelpArticles(text: string, limit = 3): HelpArticle[] {
  const terms = new Set<string>();
  for (const word of words(text)) {
    terms.add(stem(word));
    for (const synonym of SYNONYMS[word] || []) terms.add(stem(synonym));
  }
  if (!terms.size) return [];
  return INDEX
    .map(({ article, title, body }) => {
      let score = 0;
      for (const term of terms) {
        if (title.has(term)) score += 3;
        else if (body.has(term)) score += 1;
      }
      // Generic landing pages only win when nothing specific matches.
      if (/\/docs$|\/quickstart$|\/overview$/.test(article.url)) score -= 0.5;
      return { article, score };
    })
    .filter((item) => item.score >= 1)
    .sort((left, right) => right.score - left.score)
    .slice(0, limit)
    .map((item) => item.article);
}
