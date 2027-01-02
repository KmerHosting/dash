import { menuKey } from "@/lib/usage";
import { Match, Switch, createSignal, createMemo, onMount, onCleanup, type JSX } from "solid-js";
import { createClientNav } from "@/lib/client-nav";
import {
  Button,
  Column,
  Grid,
  Layer,
  InlineNotification,
  Link,
  Search,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  Tile,
} from "@/carbon";
import { Application, Checkmark, DataBase, Email, VirtualMachine } from "@/carbon/icons";
import { dashPricing } from "@/lib/dash-auth-api";
import { loadServiceAvailability } from "@/lib/service-availability";
import type { KmerLocale } from "@/lib/locales";
import { tr, trObject } from "@/lib/ui-i18n";
import { WorkspaceSkeleton } from "@/components/loading-skeletons";
import { storageLine } from "@/components/hosting-advice";

export type PricingScope = "all" | "domains" | "email" | "shared" | "reseller" | "lxc" | "databases";

type DomainPrice = {
  tld: string;
  currency: string;
  registration?: number;
  renewal?: number;
  transfer?: number;
  syncedAt?: string | null;
};

type SharedPlan = {
  code: string;
  panel: string;
  service_kind: string;
  name: string;
  description: string;
  monthly_price_micros: number;
  storage_gb?: number | null;
  bandwidth_gb?: number | null;
  account_limit?: number | null;
  storage_mb?: number | null;
  email_accounts?: number | null;
  databases?: number | null;
  ftp_accounts?: number | null;
  cpu_label?: string | null;
  features?: unknown;
  sort_order?: number;
};

type EmailPlan = {
  id: string;
  name: string;
  monthly_price: number;
  mailbox_limit: number | null;
  storage_bytes_per_mailbox: number;
  overage_per_gb_month: number | null;
  description: string;
  features?: unknown;
  domain_limit: number | null;
};

type EmailTerm = { months: number; label: string; discount_percent: number };

type LxcPlan = {
  code: string;
  name: string;
  price: number | string;
  vcpu: number;
  ram_mb: number;
  disk_gb: number;
  traffic_tb: number;
  snapshots: number;
};

type PricingCatalog = {
  currency: "USD";
  sharedHosting: SharedPlan[];
  emailHosting: { plans: EmailPlan[]; terms: EmailTerm[] };
  domains: DomainPrice[];
  lxc: LxcPlan[];
};

type PricingCopy = {
  loading: string;
  unavailable: string;
  liveCatalog: string;
  browseServices: string;
  domainsTitle: string;
  domainsDescription: string;
  searchTld: string;
  registration: string;
  renewal: string;
  transfer: string;
  order: string;
  emailTitle: string;
  emailDescription: string;
  sharedTitle: string;
  sharedDescription: string;
  sharedFamilies: Record<SharedPlanFamily, string>;
  resellerTitle: string;
  resellerDescription: string;
  resellerBenefitNote: string;
  resellerDomainStandard: string;
  resellerDomainAdvanced: string;
  resellerPrivateNameservers: string;
  resellerNoPrivateNameservers: string;
  resellerSsl: string;
  resellerSslAdvanced: string;
  resellerExtraStorage: string;
  resellerChoosePlan: string;
  choosePlan: string;
  perMonth: string;
  mailboxes: string;
  domains: string;
  storage: string;
  databases: string;
  lxcTitle: string;
  lxcDescription: string;
  dbTitle: string;
  dbDescription: string;
  dbDeploy: string;
  deploy: string;
  yearly: string;
  roadmap: string;
  noPublishedPlans: string;
};

type SharedPlanFamily = "general" | "php" | "wordpress" | "nodejs" | "python" | "laravel";

const en: PricingCopy = {
  loading: "Loading current pricing",
  unavailable: "Current pricing could not be loaded.",
  liveCatalog: "Live pricing from the KmerHosting service catalog.",
  browseServices: "All services",
  domainsTitle: "Domain pricing",
  domainsDescription: "Current one-year registration, renewal and transfer prices. Premium domains are quoted during search.",
  searchTld: "Filter TLDs",
  registration: "Registration",
  renewal: "Renewal",
  transfer: "Transfer",
  order: "Search / order",
  emailTitle: "Email Hosting",
  emailDescription: "Professional email plans and their current monthly rates.",
  sharedTitle: "Shared Hosting",
  sharedDescription: "Published DirectAdmin and cPanel plans. Paid 12-month subscriptions include one first-year .com, .org, .pro or .net domain. The live catalog controls availability; normal domain renewal pricing applies after year one.",
  sharedFamilies: {
    general: "General Shared Hosting",
    php: "PHP Hosting",
    wordpress: "WordPress Hosting",
    nodejs: "Node.js Hosting",
    python: "Python Hosting",
    laravel: "Laravel Hosting",
  },
  resellerTitle: "Reseller Hosting",
  resellerDescription: "Build your own white-label hosting business with DirectAdmin Reseller Hosting.",
  resellerBenefitNote: "Quarterly billing saves 5%, semi-annual billing saves 10%, and annual billing saves 15%. Annual plans include one free domain that can be claimed when ordering or later from the Dashboard > Domains. Using a domain you already own does not remove this benefit. Want a demo account before purchasing? Contact KmerHosting Support.",
  resellerDomainStandard: "One free .com domain with annual billing",
  resellerDomainAdvanced: "One free .com, .net, or .org domain with annual billing",
  resellerPrivateNameservers: "Private nameservers included",
  resellerNoPrivateNameservers: "Private nameservers are not included",
  resellerSsl: "Free SSL certificates",
  resellerSslAdvanced: "Free SSL certificates",
  resellerExtraStorage: "Additional storage: $0.033 per GB per month. Contact KmerHosting Support",
  resellerChoosePlan: "Choose reseller plan",
  choosePlan: "Choose plan",
  perMonth: "/ month",
  mailboxes: "mailboxes",
  domains: "domains",
  storage: "storage",
  databases: "databases",
  lxcTitle: "LXC VPS",
  lxcDescription: "Linux container plans with AMD EPYC compute, DDR4 RAM and NVMe storage.",
  dbTitle: "Database Hosting",
  dbDescription: "Managed PostgreSQL, MariaDB, MongoDB, Redis and SQLite, each in its own container with TLS and a daily backup.",
  dbDeploy: "Create a database",
  deploy: "View LXC service",
  yearly: "year",
  roadmap: "View in catalog",
  noPublishedPlans: "No current plan is published for this panel.",
};

const fr: PricingCopy = {
  ...en,
  loading: "Chargement des tarifs actuels",
  unavailable: "Impossible de charger les tarifs actuels.",
  liveCatalog: "Tarifs en direct depuis le catalogue de services KmerHosting.",
  browseServices: "Tous les services",
  domainsTitle: "Tarifs des domaines",
  domainsDescription: "Tarifs actuels pour un an : enregistrement, renouvellement et transfert. Les domaines premium sont cotés pendant la recherche.",
  searchTld: "Filtrer les extensions",
  registration: "Enregistrement",
  renewal: "Renouvellement",
  transfer: "Transfert",
  order: "Rechercher / commander",
  emailTitle: "Hébergement e-mail",
  emailDescription: "Plans e-mail professionnels et tarifs mensuels actuels.",
  sharedTitle: "Hébergement web",
  sharedDescription: "Plans DirectAdmin et cPanel publiés. Les abonnements payants de 12 mois incluent un domaine .com, .org, .pro ou .net pour la première année. Le catalogue live détermine la disponibilité ; le renouvellement du domaine est ensuite facturé au tarif normal.",
  sharedFamilies: {
    general: "Hébergement web général",
    php: "Hébergement PHP",
    wordpress: "Hébergement WordPress",
    nodejs: "Hébergement Node.js",
    python: "Hébergement Python",
    laravel: "Hébergement Laravel",
  },
  resellerTitle: "Hébergement revendeur DirectAdmin",
  resellerDescription: "Lancez votre propre activité d’hébergement en marque blanche avec des plans revendeur DirectAdmin.",
  resellerBenefitNote: "La facturation trimestrielle économise 5 %, semestrielle 10 % et annuelle 15 %. Les plans annuels incluent un domaine gratuit, à réclamer lors de la commande ou plus tard depuis Tableau de bord > Domaines. Utiliser un domaine existant ne supprime pas cet avantage. Pour demander un compte de démonstration avant l'achat, contactez l'assistance KmerHosting.",
  resellerDomainStandard: "Un domaine .com gratuit avec la facturation annuelle",
  resellerDomainAdvanced: "Un domaine .com, .net ou .org gratuit avec la facturation annuelle",
  resellerPrivateNameservers: "Serveurs de noms privés inclus",
  resellerNoPrivateNameservers: "Les serveurs de noms privés ne sont pas inclus",
  resellerSsl: "Certificats SSL gratuits",
  resellerSslAdvanced: "Certificats SSL gratuits",
  resellerExtraStorage: "Stockage supplémentaire : 0,033 $ par Go et par mois. Contactez le support KmerHosting",
  resellerChoosePlan: "Choisir un plan revendeur",
  choosePlan: "Choisir ce plan",
  perMonth: "/ mois",
  mailboxes: "boîtes mail",
  domains: "domaines",
  storage: "stockage",
  databases: "bases de données",
  lxcTitle: "VPS LXC",
  lxcDescription: "Plans de conteneurs Linux avec CPU AMD EPYC, RAM DDR4 et stockage NVMe.",
  dbTitle: "Hébergement de bases de données",
  dbDescription: "PostgreSQL, MariaDB, MongoDB, Redis et SQLite gérés, chacun dans son propre conteneur avec TLS et une sauvegarde quotidienne.",
  dbDeploy: "Créer une base de données",
  deploy: "Voir le service LXC",
  yearly: "an",
  roadmap: "Voir dans le catalogue",
  noPublishedPlans: "Aucun plan n'est actuellement publié pour ce panneau.",
};

const bareTld = (tld: string) => tld.trim().toLowerCase().replace(/^\.+/, "");

/** Splits the pricing search into the name (if a full domain was typed) and the extension filter. */
export function parseDomainPricingQuery(input: string) {
  const value = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "").replace(/\s+/g, "");
  const dot = value.indexOf(".");
  if (dot <= 0) return { name: "", extension: value.replace(/^\.+/, "") };
  const name = value.slice(0, dot);
  return /^[a-z0-9-]+$/.test(name) ? { name, extension: value.slice(dot + 1) } : { name: "", extension: value.slice(dot + 1) };
}

/** Order link for one extension: the Domains page prefills it, or searches the full name right away. */
export function domainOrderHref(tld: string, name = "") {
  const extension = bareTld(tld);
  return name
    ? `/domains/?mode=registration&domain=${encodeURIComponent(`${name}.${extension}`)}`
    : `/domains/?mode=registration&tld=${encodeURIComponent(extension)}`;
}

function pricingCopy(locale: KmerLocale): PricingCopy {
  return locale === "fr" ? fr : trObject(en);
}

function usd(value: unknown) {
  const amount = Number(value || 0);
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number.isFinite(amount) ? amount : 0);
}

function micros(value: unknown) {
  return usd(Number(value || 0) / 1_000_000);
}

function bytes(value: unknown) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount) || amount <= 0) return "—";
  if (amount >= 1024 ** 3) return `${(amount / 1024 ** 3).toFixed(amount >= 10 * 1024 ** 3 ? 0 : 1)} GB`;
  if (amount >= 1024 ** 2) return `${(amount / 1024 ** 2).toFixed(0)} MB`;
  return `${Math.round(amount / 1024)} KB`;
}

function ram(value: number) {
  return value >= 1024 ? `${value / 1024} GB` : `${value} MB`;
}

function featureStrings(value: unknown) {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(
    value
      .map((item) => String(item ?? "").trim())
      .filter(Boolean),
  ));
}

function sharedPlanFeatures(plan: SharedPlan) {
  const quota = [
    // A free plan uses the same words as its feature list, so the line is not shown twice.
    plan.storage_mb || !(Number(plan.monthly_price_micros || 0) > 0) ? storageLine(plan) ?? "" : plan.storage_gb ? tr("{v0} GB NVMe SSD storage", { v0: plan.storage_gb }) : "",
    plan.email_accounts != null ? tr("{v0} email accounts", { v0: plan.email_accounts }) : "",
    plan.databases != null ? `${plan.databases} databases` : "",
    plan.ftp_accounts != null ? tr("{v0} FTP accounts", { v0: plan.ftp_accounts }) : "",
  ].filter(Boolean);
  const annualDomain = Number(plan.monthly_price_micros || 0) > 0
    ? ["Free first-year .com, .org, .pro or .net domain with annual billing"]
    : [];
  return Array.from(new Set([...quota, ...annualDomain, ...featureStrings(plan.features)]));
}

function sharedPlanFamily(code: string): SharedPlanFamily {
  const normalized = code.trim().toLowerCase();
  if (/^(?:php-|cp-php-)/.test(normalized)) return "php";
  if (/^(?:wordpress-|wp-|cp-wordpress-)/.test(normalized)) return "wordpress";
  if (/^(?:nodejs-|node-|cp-nodejs-)/.test(normalized)) return "nodejs";
  if (/^(?:python-|cp-python-)/.test(normalized)) return "python";
  if (/^(?:laravel-|cp-laravel-)/.test(normalized)) return "laravel";
  return "general";
}

const sharedFamilyOrder: SharedPlanFamily[] = ["general", "php", "wordpress", "nodejs", "python", "laravel"];

function resellerPlanFeatures(plan: SharedPlan, copy: PricingCopy) {
  const sourceFeatures = featureStrings(plan.features);
  const advancedDomainBenefit = /-(?:pro|agency)$/.test(plan.code.toLowerCase());
  const privateNameservers = /-(?:pro|agency|unlimited)$/.test(plan.code.toLowerCase());
  const storage = plan.storage_gb ? tr("{v0} GB NVMe storage", { v0: plan.storage_gb }) : "";
  const accountLimit = plan.account_limit == null ? tr("Unlimited DirectAdmin accounts") : tr("{v0} DirectAdmin accounts", { v0: plan.account_limit });
  const bandwidth = plan.bandwidth_gb == null
    ? tr("Unlimited bandwidth")
    : tr("{v0} monthly bandwidth", { v0: plan.bandwidth_gb >= 1024 && plan.bandwidth_gb % 1024 === 0 ? `${plan.bandwidth_gb / 1024} TB` : `${plan.bandwidth_gb} GB` });
  const details = sourceFeatures.filter((feature) =>
    !/storage/i.test(feature)
      && !/DirectAdmin accounts/i.test(feature)
      && !/bandwidth/i.test(feature)
      && !/(free.*domain|domain.*free|nameservers?|\bSSL\b)/i.test(feature),
  );
  return Array.from(new Set([
    storage,
    accountLimit,
    bandwidth,
    advancedDomainBenefit ? copy.resellerDomainAdvanced : copy.resellerDomainStandard,
    privateNameservers ? copy.resellerPrivateNameservers : copy.resellerNoPrivateNameservers,
    advancedDomainBenefit ? copy.resellerSslAdvanced : copy.resellerSsl,
    ...details,
  ].filter(Boolean)));
}

function emailPlanFeatures(plan: EmailPlan) {
  const quota = [
    tr("{v0} professional email accounts", { v0: plan.mailbox_limit == null ? "Unlimited" : plan.mailbox_limit }),
    tr("{v0} storage per mailbox", { v0: bytes(plan.storage_bytes_per_mailbox) }),
    tr("{v0} managed domains", { v0: plan.domain_limit == null ? "Unlimited" : plan.domain_limit }),
    plan.overage_per_gb_month != null ? tr("{v0} per additional GB per month", { v0: usd(plan.overage_per_gb_month) }) : "",
  ].filter(Boolean);
  return Array.from(new Set([...quota, ...featureStrings(plan.features)]));
}

function PricingFeatures(props: { features: string[] }) {
  return (
    <ul class="pricing-card__features">
      {props.features.map((feature) => (
        <li><Checkmark size={16} aria-hidden="true" /><span>{feature}</span></li>
      ))}
    </ul>
  );
}

function panelLogo(panel: string) {
  if (panel.toLowerCase() === "cpanel") return "/service-logos/cpanel.svg";
  if (panel.toLowerCase() === "directadmin") return "/service-logos/directadmin.svg";
  return "";
}

function PricingLogo(props: { src: string; alt: string }) {
  return (
    <span class="pricing-logo">
      <img src={props.src} alt={props.alt} loading="lazy" decoding="async" />
    </span>
  );
}

function SectionIntro(props: { title: string; description: string }) {
  return (
    <div class="section-heading">
      <div>
        <h2>{props.title}</h2>
        <p>{props.description}</p>
      </div>
    </div>
  );
}

export function PricingWorkspace(props: {
  scope?: PricingScope;
  locale: KmerLocale;
  onBrowseServices: () => void;
  onOpenCatalogItem: (id: string) => void;
}) {
  loadServiceAvailability();
  const clientNav = createClientNav();
  const copy = () => pricingCopy(props.locale);
  const [catalog, setCatalog] = createSignal<PricingCatalog | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal("");
  const [domainSearch, setDomainSearch] = createSignal("");

  onMount(() => {
    let active = true;
    dashPricing<PricingCatalog>()
      .then((result) => { if (active) setCatalog(result); })
      .catch((cause) => {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : tr("Unable to load current KmerHosting pricing."));
      })
      .finally(() => { if (active) setLoading(false); });
    onCleanup(() => { active = false; });
  });

  // "com", ".com" and "mysite.com" all work: a full name filters by its extension and is carried
  // to the order form, so the customer does not type it twice.
  const domainQuery = createMemo(() => parseDomainPricingQuery(domainSearch()));
  const domains = createMemo(() => {
    const query = domainQuery().extension;
    const rows = catalog()?.domains || [];
    const filtered = query
      ? rows.filter((item) => (domainQuery().name ? bareTld(item.tld) === query : bareTld(item.tld).includes(query)))
      : rows;
    return filtered;
  });

  const sharedByPanel = createMemo(() => {
    const byPanel = new Map<string, SharedPlan[]>();
    for (const plan of catalog()?.sharedHosting.filter((item) => String(item.service_kind || "shared").toLowerCase() !== "reseller") ?? []) {
      const panel = String(plan.panel || "other").toLowerCase();
      byPanel.set(panel, [...(byPanel.get(panel) || []), plan]);
    }
    return byPanel;
  });
  const resellerPlans = () => catalog()!.sharedHosting
    .filter((plan) => String(plan.service_kind || "shared").toLowerCase() === "reseller")
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

  const domainsSection = () => (
    <Layer withBackground class="dash-section">
      <SectionIntro title={copy().domainsTitle} description={copy().domainsDescription} />
      <Search
        id="pricing-domain-search"
        labelText={copy().searchTld}
        placeholder=".com or mysite.com"
        value={domainSearch()}
        onChange={(event) => setDomainSearch(event.target.value)}
        onKeyDown={(event) => {
          // Enter on a full name ("mysite.com") with a priced extension opens the order form.
          if (event.key !== "Enter" || !domainQuery().name || domains().length !== 1) return;
          event.preventDefault();
          window.location.assign(domainOrderHref(domains()[0].tld, domainQuery().name));
        }}
        size="lg"
      />
      <TableContainer>
        <Table size="lg">
          <TableHead>
            <TableRow>
              <TableHeader>TLD</TableHeader>
              <TableHeader>{copy().registration}</TableHeader>
              <TableHeader>{copy().renewal}</TableHeader>
              <TableHeader>{copy().transfer}</TableHeader>
              <TableHeader />
            </TableRow>
          </TableHead>
          <TableBody>
            {domains().map((item) => (
              <TableRow>
                <TableCell><strong>{item.tld}</strong></TableCell>
                <TableCell>{item.registration != null ? usd(item.registration) : "—"}</TableCell>
                <TableCell>{item.renewal != null ? usd(item.renewal) : "—"}</TableCell>
                <TableCell>{item.transfer != null ? usd(item.transfer) : "—"}</TableCell>
                <TableCell><Button data-kh-track="pricing.order" kind="ghost" size="sm" href={domainOrderHref(item.tld, domainQuery().name)} onClick={(event: MouseEvent) => clientNav(event, domainOrderHref(item.tld, domainQuery().name))}>{copy().order}</Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Layer>
  );
  const emailSection = () => (
    <Layer withBackground class="dash-section">
      <SectionIntro title={copy().emailTitle} description={copy().emailDescription} />
      <Grid fullWidth>
        {catalog()!.emailHosting.plans.map((plan) => (
          <Column sm={4} md={4} lg={4}>
            <Tile class="pricing-card">
              <div class="pricing-card__head">
                <Email size={24} aria-hidden="true" />
                <div><strong>{plan.name}</strong><p class="table-secondary">{plan.description}</p></div>
              </div>
              <div class="pricing-card__price">{usd(plan.monthly_price)} <span>{copy().perMonth}</span></div>
              <PricingFeatures features={emailPlanFeatures(plan)} />
              <Button data-kh-track="pricing.email_choose_plan" size="sm" href={`/email-hosting/?plan=${encodeURIComponent(plan.id)}&term=1`} onClick={(event: MouseEvent) => clientNav(event, `/email-hosting/?plan=${encodeURIComponent(plan.id)}&term=1`)}>{copy().choosePlan}</Button>
            </Tile>
          </Column>
        ))}
      </Grid>
    </Layer>
  );
  const resellerSection = () => (
    <Layer withBackground class="dash-section">
      <SectionIntro title={copy().resellerTitle} description={copy().resellerDescription} />
      <InlineNotification
        kind="info"
        lowContrast
        hideCloseButton
        title={copy().resellerBenefitNote}
        subtitle={copy().resellerExtraStorage}
      />
      {resellerPlans().length ? (
        <Grid fullWidth>
          {resellerPlans().map((plan) => (
            <Column sm={4} md={4} lg={4}>
              <Tile class="pricing-card">
                <div class="pricing-card__head">
                  <PricingLogo src={panelLogo("directadmin")} alt="DirectAdmin" />
                  <strong>{plan.name}</strong>
                </div>
                <p class="table-secondary">{plan.description}</p>
                <div class="pricing-card__price">{micros(plan.monthly_price_micros)} <span>{copy().perMonth}</span></div>
                <PricingFeatures features={resellerPlanFeatures(plan, copy())} />
                <Button data-kh-track="pricing.reseller_choose_plan" data-kh-event="plan_select" data-kh-plan={plan.code} data-kh-period="1" size="sm" href={`/reseller-hosting/?plan=${encodeURIComponent(plan.code)}`} onClick={(event: MouseEvent) => clientNav(event, `/reseller-hosting/?plan=${encodeURIComponent(plan.code)}`)}>{copy().resellerChoosePlan}</Button>
              </Tile>
            </Column>
          ))}
        </Grid>
      ) : (
        <Tile class="pricing-card pricing-card--unavailable">
          <Tag type="gray">{tr("Unavailable")}</Tag>
          <p>{copy().noPublishedPlans}</p>
        </Tile>
      )}
    </Layer>
  );
  const sharedSection = () => (
    <Layer withBackground class="dash-section">
      <SectionIntro title={copy().sharedTitle} description={copy().sharedDescription} />
      {["directadmin", "cpanel"].map((panel) => {
        const plans = sharedByPanel().get(panel) || [];
        const families = sharedFamilyOrder
          .map((family) => ({ family, plans: plans.filter((plan) => sharedPlanFamily(plan.code) === family) }))
          .filter((family) => family.plans.length > 0);
        return (
          <div class="pricing-panel-group">
            <div class="pricing-panel-group__heading">
              <PricingLogo src={panelLogo(panel)} alt={panel === "cpanel" ? "cPanel" : "DirectAdmin"} />
              <h3>{panel === "cpanel" ? "cPanel" : "DirectAdmin"}</h3>
            </div>
            {families.length ? (
              <div class="pricing-panel-families">
                {families.map(({ family, plans: familyPlans }) => (
                  <section class="pricing-plan-family">
                    <h4>{copy().sharedFamilies[family]}</h4>
                    <Grid fullWidth>
                      {familyPlans.map((plan) => (
                        <Column sm={4} md={4} lg={4}>
                          <Tile class="pricing-card">
                            <strong>{plan.name}</strong>
                            <p class="table-secondary">{plan.description}</p>
                            <div class="pricing-card__price">{micros(plan.monthly_price_micros)} <span>{copy().perMonth}</span></div>
                            <PricingFeatures features={sharedPlanFeatures(plan)} />
                            {Number(plan.monthly_price_micros || 0) === 0 ? (
                              <p class="pricing-card__free-note">
                                {tr("Free indefinitely.")}{" "}
                                <Link data-kh-track="pricing.learn_about_inactivity_rules"
                                  href="https://kmerhosting.com/docs/services/free-hosting#inactivity-lifecycle"
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  {tr("Learn about the inactivity rules")}
                                </Link>
                              </p>
                            ) : null}
                            <Button data-kh-track="pricing.hosting_choose_plan" data-kh-event="plan_select" data-kh-plan={plan.code} data-kh-period="1" size="sm" href={`/shared-hosting/?plan=${encodeURIComponent(plan.code)}&months=1&support=unmanaged`} onClick={(event: MouseEvent) => clientNav(event, `/shared-hosting/?plan=${encodeURIComponent(plan.code)}&months=1&support=unmanaged`)}>{copy().choosePlan}</Button>
                          </Tile>
                        </Column>
                      ))}
                    </Grid>
                  </section>
                ))}
              </div>
            ) : (
              <Tile class="pricing-card pricing-card--unavailable">
                <Tag type="gray">{tr("Unavailable")}</Tag>
                <p>{copy().noPublishedPlans}</p>
                <Button data-kh-track="pricing.open_shared_hosting" kind="ghost" size="sm" href="/shared-hosting/" onClick={(event: MouseEvent) => clientNav(event, "/shared-hosting/")}>{tr("Open Shared Hosting")}</Button>
              </Tile>
            )}
          </div>
        );
      })}
    </Layer>
  );
  // Database plans live in the same catalog table as the VPS plans; their codes start with "db-".
  const paidPlans = () => catalog()!.lxc.filter((plan) => plan.code !== "free" && Number(plan.price) > 0);
  const vpsPlans = () => paidPlans().filter((plan) => !plan.code.startsWith("db-"));
  const databasePlans = () => paidPlans().filter((plan) => plan.code.startsWith("db-"));
  const lxcSection = () => (
    <Layer withBackground class="dash-section">
      <SectionIntro title={copy().lxcTitle} description={copy().lxcDescription} />
      <Grid fullWidth>
        {vpsPlans().map((plan) => (
          <Column sm={4} md={4} lg={4}>
            <Tile class="pricing-card">
              <div class="pricing-card__head">
                <VirtualMachine size={32} aria-hidden="true" />
                <strong>{plan.name}</strong>
              </div>
              <div class="pricing-card__price">{usd(plan.price)} <span>{copy().perMonth}</span></div>
              <PricingFeatures features={[
                `${plan.vcpu} vCPU AMD EPYC`,
                `${ram(plan.ram_mb)} DDR4 RAM`,
                `${plan.disk_gb} GB NVMe-backed SSD`,
                tr("{v0} TB traffic", { v0: plan.traffic_tb }),
                `${plan.snapshots} snapshot${plan.snapshots === 1 ? "" : "s"}`,
                tr("Full root and SSH"),
              ]} />
              <Button data-kh-track="pricing.deploy" size="sm" renderIcon={Application} onClick={() => props.onOpenCatalogItem("lxc")}>{copy().deploy}</Button>
            </Tile>
          </Column>
        ))}
      </Grid>
    </Layer>
  );
  const databasesSection = () => (
    <Layer withBackground class="dash-section">
      <SectionIntro title={copy().dbTitle} description={copy().dbDescription} />
      <Grid fullWidth>
        {databasePlans().map((plan) => (
          <Column sm={4} md={4} lg={4}>
            <Tile class="pricing-card">
              <div class="pricing-card__head">
                <DataBase size={32} aria-hidden="true" />
                <strong>{plan.name}</strong>
              </div>
              <div class="pricing-card__price">{usd(plan.price)} <span>{copy().perMonth}</span></div>
              <PricingFeatures features={[
                `${plan.vcpu} vCPU`,
                `${ram(plan.ram_mb)} RAM`,
                tr("{v0} GB storage", { v0: plan.disk_gb }),
                tr("Automatic daily backup, last 7 kept"),
                tr("Own container with TLS and IP allowlist"),
              ]} />
              <Button data-kh-track="pricing.db_deploy" size="sm" renderIcon={Application} onClick={() => props.onOpenCatalogItem("database-hosting")}>{copy().dbDeploy}</Button>
            </Tile>
          </Column>
        ))}
      </Grid>
    </Layer>
  );
  // The full price list: one product family per tab, so a customer opens straight to what they want.
  const tabs: Array<{ id: Exclude<PricingScope, "all">; label: () => string; content: () => JSX.Element }> = [
    { id: "shared", label: () => tr("Shared Hosting"), content: sharedSection },
    { id: "reseller", label: () => tr("Reseller Hosting"), content: resellerSection },
    { id: "lxc", label: () => tr("VPS Servers"), content: lxcSection },
    { id: "databases", label: () => tr("Databases"), content: databasesSection },
    { id: "domains", label: () => tr("Domains"), content: domainsSection },
    { id: "email", label: () => tr("Email Hosting"), content: emailSection },
  ];

  return (
    <Switch fallback={
    <div class="pricing-workspace">
      {(props.scope ?? "all") === "all" ? (
        // The page header above already shows the "Pricing" title, so keep only the action.
        <div class="pricing-directory-intro">
          <p>{copy().liveCatalog}</p>
          <Button data-kh-track="pricing.browse_services" kind="tertiary" size="md" renderIcon={Application} onClick={props.onBrowseServices}>{copy().browseServices}</Button>
        </div>
      ) : null}
      <Tabs>
        <TabList aria-label={tr("Pricing")} contained={false} class="hosting-manage__tabs pricing-tabs">
          {tabs.map((tab) => <Tab data-kh-track={menuKey(tab.id, "pricing.tab")}>{tab.label()}</Tab>)}
        </TabList>
        <TabPanels>
          {tabs.map((tab) => <TabPanel class="hosting-manage__panel">{tab.content()}</TabPanel>)}
        </TabPanels>
      </Tabs>
    </div>
    }>
      <Match when={loading()}><WorkspaceSkeleton tabs={0} /></Match>
      <Match when={error() || !catalog()}><InlineNotification kind="error" lowContrast hideCloseButton title={copy().unavailable} subtitle={error() || undefined} /></Match>
      <Match when={(props.scope ?? "all") !== "all"}><div class="pricing-workspace">{tabs.find((tab) => tab.id === (props.scope ?? "all"))?.content()}</div></Match>
    </Switch>
  );
}
