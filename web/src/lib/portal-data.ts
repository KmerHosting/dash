import { createMutable } from "solid-js/store";
import { lxcUrl } from "@/lib/app-urls";

export type PortalItem = {
  id: string;
  name: string;
  description: string;
  kind: "Service" | "Custom" | "Developer tool";
  status: "Available" | "Out of stock" | "Coming soon";
  url: string;
  preview: string;
  notes: string[];
  githubUrl?: string;
  roadmapUrl?: string;
  setup?: Array<{ label: string; description: string; code?: string }>;
};

// The account workspace keeps ordering, portal entry points and the public
// roadmap in one discoverable place. A roadmap item never implies it can be
// purchased yet.
// A mutable store: the live labels loaded by service-availability.ts update whatever reads them.
export const services: PortalItem[] = createMutable<PortalItem[]>([
  {
    id: "domains",
    name: "Domain Registration",
    description: "Register, transfer, renew and manage supported domain names.",
    kind: "Service",
    status: "Available",
    url: "https://dash.kmerhosting.com/domains/",
    preview: "Search, register, transfer and manage domains from your central KmerHosting Dashboard.",
    notes: ["Register, renew and transfer domains", "Manage supported DNS zones and records", "Track domain lifecycle from the central Dashboard"],
  },
  {
    id: "email",
    name: "Email Hosting",
    description: "Professional mailboxes with explicit plan limits, Roundcube, IMAP and SMTP.",
    kind: "Service",
    status: "Available",
    url: "https://dash.kmerhosting.com/email-hosting/",
    preview: "Order and manage professional mailboxes, domains and delivery settings from your central Dashboard.",
    notes: ["Mailbox, storage and domain limits follow the selected plan", "Roundcube, IMAP and SMTP access", "Filtering, aliases and delivery controls"],
  },
  {
    id: "lxc",
    name: "LXC VPS Hosting",
    description: "Linux containers with AMD EPYC compute, DDR4 RAM, NVMe storage and snapshots.",
    kind: "Service",
    status: "Available",
    url: lxcUrl,
    preview: "Deploy lightweight Linux containers with root and SSH access.",
    notes: ["CPU, RAM, storage and traffic limits follow the selected plan", "NVMe-backed storage and snapshots", "Root and SSH access"],
  },
  {
    id: "shared-directadmin",
    name: "DirectAdmin Shared Hosting",
    description: "DirectAdmin hosting with NVMe storage, LiteSpeed, backups and developer runtimes.",
    kind: "Service",
    status: "Available",
    url: "https://dash.kmerhosting.com/shared-hosting/",
    preview: "Host websites with DirectAdmin, LiteSpeed, backups and supported developer runtimes.",
    notes: ["Website, email, database and resource limits follow the selected plan", "PHP with supported Node.js and Python access", "SSL, migration assistance and backups where included by plan"],
  },
  {
    id: "shared-cpanel",
    name: "cPanel Shared Hosting",
    description: "cPanel hosting with NVMe storage, backups and developer runtimes.",
    kind: "Service",
    status: "Available",
    url: "https://dash.kmerhosting.com/shared-hosting/",
    preview: "Host websites with cPanel, backups and supported developer runtimes.",
    notes: ["Website, email, database and resource limits follow the selected plan", "PHP, Node.js and Python access where supported", "AutoSSL, migration assistance and backups where included by plan"],
  },
  {
    id: "free-hosting",
    name: "Free Shared Hosting",
    description: "Free shared hosting with a DirectAdmin control panel.",
    kind: "Service",
    status: "Available",
    url: "https://dash.kmerhosting.com/?view=free-hosting",
    preview: "Check whether your free hosting service is already claimed, then continue directly to the live setup flow.",
    notes: ["Current Free Hosting packages come from the live hosting catalog", "One Free Hosting subscription per KmerHosting account", "50 MB storage and one website on the current free offer", "Current mailbox, database and traffic limits are shown during setup", "Free indefinitely"],
  },
  {
    id: "kvm",
    name: "KVM VPS Hosting",
    description: "Fully isolated virtual machines; new capacity is currently unavailable.",
    kind: "Service",
    status: "Out of stock",
    url: "https://kmerhosting.com/services/kvm-vps-hosting",
    preview: "KVM VPS capacity is currently out of stock. Existing KVM services remain managed from your account when assigned.",
    notes: ["Full virtual-machine isolation", "Resources depend on the assigned KVM plan", "Current ordering status is published on the KVM service page"],
  },
  {
    id: "reseller-hosting",
    name: "Reseller Hosting",
    description: "White-label DirectAdmin Reseller Hosting for agencies and hosting providers.",
    kind: "Service",
    status: "Available",
    url: "https://dash.kmerhosting.com/reseller-hosting/",
    preview: "Order and manage a DirectAdmin reseller service, claim an annual domain benefit, and open DirectAdmin from your central Dashboard.",
    notes: ["Launch, Scale, Pro, Agency and Unlimited plans", "Paid orders are activated after payment", "Annual domain benefits are claimed in the Dashboard > Domains", "Private nameservers included on Pro, Agency and Unlimited"],
  },
  {
    id: "bare-metal",
    name: "Bare Metal Servers",
    description: "Dedicated server capacity for workloads that need isolated hardware.",
    kind: "Service",
    status: "Coming soon",
    url: "https://kmerhosting.com/roadmap",
    roadmapUrl: "https://kmerhosting.com/roadmap",
    preview: "Dedicated compute, memory and storage options will be announced with regions and configurations.",
    notes: ["Dedicated hardware planned", "Configuration and region availability will be published before launch", "Use the roadmap to follow release progress"],
  },
  {
    id: "database-hosting",
    name: "Database Hosting",
    description: "Managed PostgreSQL, MariaDB (MySQL compatible), MongoDB, Redis and SQLite, each in its own container with TLS and daily backups.",
    kind: "Service",
    status: "Available",
    url: "https://dash.kmerhosting.com/?view=database-hosting",
    preview: "Each database runs in its own container at db.kmerhosting.com, over TLS, with an IP allowlist and a backup every day (7 kept).",
    notes: ["Automatic daily backup, last 7 kept", "Own container with TLS and IP allowlist"],
  },
  {
    id: "ssl-certificates",
    name: "SSL certificates",
    description: "Free SSL for the domains served by your hosting and servers, with a live HTTPS check.",
    kind: "Service",
    status: "Available",
    url: "https://dash.kmerhosting.com/?view=ssl-certificates",
    preview: "VPS Server: each domain added on the server page gets a free Let's Encrypt certificate, renewed automatically.",
    notes: ["cPanel AutoSSL (free)", "DirectAdmin AutoSSL (free)", "A domain without a service has no certificate. Point it to your hosting or add it to your VPS to secure it."],
  },
]);


export const developerTools: PortalItem[] = [
  {
    id: "mcp",
    name: "MCP",
    description: "Connect KmerHosting tools to compatible AI clients through MCP.",
    kind: "Developer tool",
    status: "Available",
    url: "https://kmerhosting.com/docs/developer/mcp",
    preview: "Recommended: use hosted OAuth 2.1 + PKCE for the fastest remote MCP setup. Use local stdio only when the client needs to launch the server on your machine.",
    notes: ["Hosted MCP endpoint with OAuth 2.1 and PKCE", "Local stdio for clients that can launch MCP servers", "Scope-based access with explicit confirmation for sensitive actions"],
    githubUrl: "https://github.com/KmerHosting/mcp",
    setup: [
      { label: "Hosted OAuth (recommended)", description: "Fast setup: connect an OAuth 2.1-compatible MCP client to the hosted endpoint, then sign in and approve only the scopes it needs.", code: "https://mcp.kmerhosting.com/mcp" },
      { label: "Local stdio", description: "Install the server locally and keep the API key in your MCP client's protected environment.", code: "cargo install --locked --git https://github.com/KmerHosting/mcp\n\n{\n  \"mcpServers\": {\n    \"kmerhosting\": {\n      \"command\": \"kmerhosting-mcp\",\n      \"env\": { \"KMERHOSTING_API_KEY\": \"kh_live_...\" }\n    }\n  }\n}" },
    ],
  },
  {
    id: "sdk",
    name: "KmerHosting SDK",
    description: "Use official client libraries for KmerHosting API workflows in TypeScript, Python, PHP, Java and Rust.",
    kind: "Developer tool",
    status: "Available",
    url: "https://kmerhosting.com/docs/developer/sdk",
    preview: "Choose the SDK that matches your application stack and keep API authentication server-side.",
    notes: ["TypeScript, Python, PHP, Java and Rust packages", "Shared resource model across account, domains, hosting, email, LXC and KVM", "API-key authentication with idempotent writes"],
    githubUrl: "https://github.com/KmerHosting/sdk",
    setup: [
      { label: "TypeScript", description: "Install the official TypeScript SDK.", code: "npm install @kmerhosting/sdk" },
      { label: "Python", description: "Install the official Python SDK.", code: "pip install kmerhosting-sdk" },
      { label: "PHP", description: "Install the official PHP SDK.", code: "composer require kmerhosting/sdk" },
      { label: "Java", description: "Add the KmerHosting SDK dependency to your Maven project.", code: "<dependency>\n  <groupId>com.kmerhosting</groupId>\n  <artifactId>kmerhosting-sdk</artifactId>\n</dependency>" },
    ],
  },
  {
    id: "cli",
    name: "KmerHosting CLI",
    description: "Run supported KmerHosting account and infrastructure workflows from a terminal or CI.",
    kind: "Developer tool",
    status: "Available",
    url: "https://kmerhosting.com/docs/developer/cli",
    preview: "Use the CLI for repeatable terminal and CI workflows without writing a full API client.",
    notes: ["Account, domain, hosting, LXC and KVM commands", "JSON output for automation and CI", "Scoped API-key authentication"],
    githubUrl: "https://github.com/KmerHosting/cli",
    setup: [
      { label: "Install and authenticate", description: "Install the CLI, then set the key only in your shell or secret manager.", code: "cargo install --locked --git https://github.com/KmerHosting/cli\nexport KMERHOSTING_API_KEY='kh_live_...'\nkmerhosting account get" },
    ],
  },
  {
    id: "developer-api",
    name: "Developer API",
    description: "Call the KmerHosting REST API directly with scoped API keys and documented endpoints.",
    kind: "Developer tool",
    status: "Available",
    url: "https://kmerhosting.com/docs/developer/rest-api",
    preview: "Use direct HTTPS requests when you need full control over requests, responses and integration behavior.",
    notes: ["Versioned REST endpoints under /v1", "Scoped API keys and idempotency for supported writes", "OpenAPI reference is authoritative for request and response shapes"],
    githubUrl: "https://github.com/KmerHosting/api",
    setup: [
      { label: "Make a first request", description: "Use a scoped API key and the documented REST endpoint.", code: "curl --fail-with-body \\\n  https://api.kmerhosting.com/v1/account \\\n  -H \"Authorization: Bearer $KMERHOSTING_API_KEY\"" },
    ],
  },
];

export function findPortalItem(collection: PortalItem[], id: string) {
  return collection.find((item) => item.id === id);
}
