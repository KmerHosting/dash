import { billingTotals, groupDocuments, isTopup } from "@/lib/billing-groups";
import { adminUrl } from "@/lib/app-urls";
import { ManageCookiesButton, PrivacyCard, allowedList } from "@/components/privacy-choices";
import { openPreferences } from "@/lib/privacy";
import { menuKey, showScreen, showView } from "@/lib/usage";
import { openLiveChat } from "@/lib/live-chat";
import { Keyed } from "@/components/keyed";
import { For, Match, Show, Switch as SolidSwitch, createSignal, createMemo, createEffect, createRenderEffect, lazy, on, onMount, onCleanup, batch, Suspense, type ComponentProps, type JSX } from "solid-js";
import { createRef } from "@/lib/solid-ref";
import type { FieldEvent } from "@/carbon";
import { createClientNav } from "@/lib/client-nav";
import { useSessionLink } from "@/components/session-link";
import { PasswordGenerateButton } from "@/components/password-generator";
import { ConnectedApps } from "@/components/connected-apps";
import { SavedCards, createCardPayments } from "@/components/saved-cards";
import { CommissionsCsvButton } from "@/components/commissions-csv-button";
import { buildCsv, microsToDecimal } from "@/lib/csv";
import { CreditHistory } from "@/components/credit-history";
import { cardCopy } from "@/lib/card-i18n";
import {
  Accordion,
  AccordionItem,
  Breadcrumb,
  BreadcrumbItem,
  Button,
  ClickableTile,
  ContainedList,
  ContainedListItem,
  ButtonSkeleton,
  Checkbox,
  Column,
  ComboBox,
  ComposedModal,
  Content,
  DataTableSkeleton,
  ContentSwitcher,
  Switch,
  Dropdown,
  DismissibleTag,
  FileUploaderButton,
  Form,
  Grid,
  Header,
  HeaderGlobalAction,
  HeaderGlobalBar,
  HeaderMenuButton,
  HeaderPanel,
  IconButton,
  InlineLoading,
  InlineNotification,
  Layer,
  ModalBody,
  Modal,
  Link,
  ModalFooter,
  ModalHeader,
  PasswordInput,
  Search,
  RadioTile,
  Select,
  SelectItem,
  SideNav,
  SideNavDivider,
  SideNavItems,
  SideNavLink,
  SideNavMenu,
  SideNavMenuItem,
  SkeletonPlaceholder,
  SkeletonText,
  SkipToContent,
  StructuredListBody,
  StructuredListCell,
  StructuredListHead,
  StructuredListRow,
  StructuredListWrapper,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  Tag,
  TextArea,
  TextInput,
  Tile,
  Toggle,
  ProgressBar,
} from "@/carbon";
import {
  Add,
  Api,
  Application,
  Home,
  UserAvatar,
  ChartBar,
  Gift,
  Close,
  Asleep,
  Light,
  Copy,
  Dashboard as Dash,
  Development,
  DocumentPdf,
  Download,
  Email,
  Password,
  Help,
  Search as SearchIcon,
  Information,
  Chat,
  Earth,
  Map as MapIcon,
  Document as DocumentIcon,
  Activity,
  DataBase,
  Certificate,
  Network_3,
  Debug as Bug,
  Launch,
  Logout,
  Notification,
  OpenPanelLeft,
  Receipt,
  Renew,
  Time,
  Settings,
  TrashCan,
  View as ViewIcon,
  Share,
  Money,
  Partnership,
  Wallet,
  Checkmark,
  CheckmarkFilled,
  CircleDash,
  ThumbsUp,
  ThumbsUpFilled,
  ThumbsDown,
  ThumbsDownFilled,
  ChevronDown,
  ChevronRight,
  Laptop,
  Locked,
  Mobile,
  Attachment,
  Send,
} from "@/carbon/icons";
import Image from "@/components/next-image";
import { useRouter } from "@/lib/router";
import { BrandHeaderName } from "@/components/brand-header-name";
import { AffiliateLinks, type AffiliateLinkStats } from "@/components/affiliate-links";
import { useDashTheme as useHomeTheme } from "@/components/carbon-theme-provider";

// Charts measure the page: browser only, loaded on first use.
const LazySeriesBar = lazy(() => import("@/components/analytics-charts").then((module) => ({ default: module.SeriesBarChart })));
const LazyCompareBar = lazy(() => import("@/components/analytics-charts").then((module) => ({ default: module.CompareBarChart })));
const LazyDonut = lazy(() => import("@/components/analytics-charts").then((module) => ({ default: module.ShareDonutChart })));
const LazyHomeServicesCharts = lazy(() => import("@/components/home-services-charts"));
const chartSkeleton = () => <SkeletonPlaceholder class="analytics-chart__skeleton" />;
function AnalyticsSeriesBar(props: ComponentProps<typeof LazySeriesBar>) {
  return <Suspense fallback={chartSkeleton()}><LazySeriesBar {...props} /></Suspense>;
}
function AnalyticsCompareBar(props: ComponentProps<typeof LazyCompareBar>) {
  return <Suspense fallback={chartSkeleton()}><LazyCompareBar {...props} /></Suspense>;
}
function AnalyticsDonut(props: ComponentProps<typeof LazyDonut>) {
  return <Suspense fallback={chartSkeleton()}><LazyDonut {...props} /></Suspense>;
}
function HomeServicesCharts(props: ComponentProps<typeof LazyHomeServicesCharts>) {
  return <Suspense fallback={<DataTableSkeleton columnCount={3} rowCount={4} showHeader={false} showToolbar={false} />}><LazyHomeServicesCharts {...props} /></Suspense>;
}
import { FreeGrantBanner, FreeGrantModal, waitingFreeGrant, type FreeGrant } from "@/components/free-grant-modal";
import { ManagedHosting } from "@/components/managed-hosting";
import { NotificationEmailsPanel } from "@/components/notification-emails-panel";
import { OffersView } from "@/components/offers-view";
import { CustomPlanView } from "@/components/custom-plan-view";
import { InstantDeployView } from "@/components/instant-deploy";
import { DomainsWorkspace, EmailHostingWorkspace, FreeHostingQuickStart, ResellerHostingWorkspace, SharedHostingWorkspace, type HostingStack } from "@/components/service-workspaces";
import { PricingWorkspace, type PricingScope } from "@/components/pricing-workspace";
import { CarbonBarChart, CarbonDonutChart, CarbonLineChart } from "@/components/carbon-data-visualization";
import { Renewals } from "@/components/renewals";
import { useDashTheme } from "@/components/carbon-theme-provider";
import {
  dashAuth,
  dashCreditPath,
  dashDownload,
  dashTeam,
  clearImpersonationSession,
  clearDashSession,
  hasDashImpersonationSession,
  DashAuthError,
  isInsufficientCreditMessage,
  type DashAuthResponse,
} from "@/lib/dash-auth-api";
import { CreditRechargeLink } from "@/components/credit-recharge-link";
import { COUNTRY_OPTIONS, countryOptionForValue, flaggedOptionFilter, flaggedOptionText } from "@/lib/locale-country";
import { callingCodeForCountry, callingCodeMatchesCountry, normalizeCallingCode, normalizeCustomerCountry } from "@/lib/phone-country";
import { LanguageFlag } from "@/components/language-flag";
import { isRtl, LOCALES, type KmerLocale } from "@/lib/locales";
import { currentAccountCopy } from "@/lib/account-i18n";
import { affiliateDashCopy, affiliateProgramDescription, developerOtherClientCopy, developerPromptCopy, referralNamesCopy, resellerCopy, currentDashCopy } from "@/lib/dash-i18n";
import { loadPartnerStatus, ResellerProgram, resellerMenuVisible, type PartnerStatus } from "@/components/reseller-program";
const TIME_ZONES = [
  "UTC",
  ...Intl.supportedValuesOf("timeZone").filter((timeZone) => timeZone !== "UTC"),
];
const LANGUAGE_OPTIONS = LOCALES.map(({ code, flag, label, nativeLabel }) => ({ id: code, flag, label, nativeLabel }));
const sideNavModeStorageKey = "kmerhosting_dash_sidenav_mode";

import {
  developerTools,
  services,
  type PortalItem,
} from "@/lib/portal-data";
import { localizedPortalItem } from "@/lib/portal-data-i18n";
import { loadServiceAvailability } from "@/lib/service-availability";
import { RefundRequests } from "@/components/refund-requests";
import { createNoticeToast, useNotifications, createToastWhen, type NoticeKind } from "@/lib/notifications";
import { currentSupabaseSession, supabaseBrowser } from "@/lib/supabase-browser";
import { AccountActivity } from "@/components/account-activity";
import { AccountGroup, AccountListHead, dateAndTime } from "@/components/account-panels";
import { passwordRule } from "@/lib/password-copy";
import { assertSafePassword, isWeakPassword } from "@/lib/password-security";
import { syncDashAuthHintFromSession } from "@/lib/dash-auth-hint";
import { PromoBanner } from "@/components/promo-banner";
import { LanguageSuggestionCard } from "@/components/language-suggestion";
import { localeFromCookie, normalizeLanguageSource, readSyncedLanguage, syncLanguage, writeLocaleCookie, writeSyncedLanguage, type LanguageSource } from "@/lib/language-preference";
import { RenewalCreditBanner } from "@/components/renewal-credit-banner";
import { ReviewInviteCard } from "@/components/review-invite-card";
import { PartnerAgreementBanner } from "@/components/partner-agreement-banner";
import { AffiliatePayouts } from "@/components/affiliate-payouts";
import { notificationTarget } from "@/lib/notification-target";
import { suggestHelpArticles } from "@/lib/help-search";
import { CommandPalette, createCommandPaletteShortcut, type PaletteItem } from "@/components/command-palette";
import { saveBlob } from "@/lib/save-blob";
import { localizeCopy, setUiLocale, tr, trObject } from "@/lib/ui-i18n";
import { FreeVpsBox, LxcServicesWorkspace } from "@/components/lxc-services";
import { createServiceRows, hasEnded, MyServices, ServicePage, serviceNames, serviceTitle, type ServiceTarget } from "@/components/my-services";
import { WorkspaceSkeleton, SectionSkeleton } from "@/components/loading-skeletons";
import { IpAddressesView, SslCertificatesView } from "@/components/network-workspace";
import { rechargeMethods, type RechargeGateway } from "@/lib/payment-methods";
import { supportPrefill, withoutSupportPrefill, type SupportPrefill } from "@/lib/support-prefill";
import { shrinkProfilePhoto } from "@/lib/profile-photo";
import { FailedTopupsReminder, OrdersPanel, TopupsPanel } from "@/components/billing-tabs";
import { TeamInvitations, TeamView, type TeamOverview } from "@/components/team-view";
import { closeMemberAccount, may, mayView, memberAccount, openMemberAccount, roleOf, takeEndedAccount, updateMemberPermissions } from "@/lib/member-account";
import { roleLabel } from "@/lib/team-texts";

export type View =
  | "overview"
  | "getting-started"
  | "services"
  | "lxc-services"
  | "domains"
  | "email-hosting"
  | "shared-hosting"
  | "reseller-hosting"
  | "free-hosting"
  | "pricing"
  | "pricing-free-hosting"
  | "pricing-domains"
  | "pricing-email"
  | "pricing-shared"
  | "pricing-reseller"
  | "pricing-lxc"
  | "renewals"
  | "billing-documents"
  | "affiliate"
  | "referral"
  | "reseller"
  | "offers"
  | "custom-services"
  | "developer-tools"
  | "notifications"
  | "credit"
  | "keys"
  | "account"
  | "analytics"
  | "support-requests"
  | "shared-cpanel"
  | "shared-directadmin"
  | "php-hosting"
  | "wordpress-hosting"
  | "nodejs-hosting"
  | "python-hosting"
  | "laravel-hosting"
  | "account-billing"
  | "account-connected"
  | "account-security"
  | "free-vps"
  | "instant-deploy"
  | "database-hosting"
  | "custom-plan"
  | "ip-addresses"
  | "ssl-certificates"
  | "team"
  | `service:${string}`
  | `account-service:${string}`
  | `custom:${string}`
  | `tool:${string}`;

type Notice = { kind: NoticeKind; title: string; subtitle?: string } | null;
type RechargeStatusValue = "loading" | "completed" | "pending" | "processing" | "failed" | "cancelled" | "refunded" | "unknown" | "not_found";
type RechargeStatusResponse = {
  invoiceId: string;
  status: Exclude<RechargeStatusValue, "loading" | "unknown" | "not_found">;
  failureReason: string | null;
  amountXaf: number;
  amountUsdMicros: number;
  completedAt: string | null;
  continueUrl: string | null;
};
type ApiKey = {
  id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  rate_limit_per_minute: number;
  created_at: string;
  last_used_at: string | null;
  expires_at: string | null;
  disabled_at: string | null;
  revoked_at: string | null;
  allowed_ipv4?: string[];
};

const defaultApiKeyScopes = ["account:read", "services:read", "domains:read", "email:read", "hosting:read", "lxc:read", "kvm:read"];
const apiKeyScopeOptions = [
  ["account:read", "Read account details"],
  ["account:usage:read", "Read API request activity and client IPv4s"],
  ["services:read", "Read all services"],
  ["domains:read", "Read domains and DNS"],
  ["domains:write", "Change domain renewal and nameservers"],
  ["domains:dns:write", "Create, update and delete DNS records"],
  ["email:read", "Read email hosting services"],
  ["email:write", "Provision and sync email service DNS"],
  ["hosting:read", "Read shared hosting services and statistics"],
  ["hosting:panel:access", "Create temporary hosting panel access links"],
  ["lxc:read", "Read LXC instances and snapshots"],
  ["lxc:power:write", "Dangerous: start, stop, restart or freeze LXC instances"],
  ["lxc:snapshots:write", "Dangerous: create, delete or restore LXC snapshots"],
  ["lxc:credentials:write", "Dangerous: change an LXC root password"],
  ["lxc:reinstall", "Dangerous: erase and reinstall an LXC instance"],
  ["lxc:terminal:access", "Dangerous: issue LXC terminal tickets"],
  ["lxc:subscription:write", "Manage LXC auto-renewal"],
  ["kvm:read", "Read KVM instances and snapshots"],
  ["kvm:credentials:write", "Dangerous: reset KVM root credentials"],
  ["kvm:power:write", "Dangerous: control KVM instance power"],
  ["kvm:snapshots:write", "Dangerous: delete or restore KVM snapshots"],
  ["kvm:subscription:write", "Manage KVM auto-renewal"],
  ["account:write", "Update your profile and notifications"],
  ["support:read", "Read support tickets"],
  ["support:write", "Open, answer and close support tickets"],
  ["billing:read", "Read invoices, credit history, refunds and renewals"],
  ["billing:write", "Start credit recharges and manage renewals"],
  ["orders:write", "Dangerous: buy, renew and upgrade services with account credit"],
  ["domains:transfer:write", "Dangerous: lock, unlock and transfer domains, and reveal transfer codes"],
  ["email:credentials:write", "Dangerous: change mailbox passwords"],
  ["hosting:write", "Manage hosting auto-renewal and cancellation"],
  ["hosting:credentials:write", "Dangerous: reveal and reset hosting passwords"],
  ["reseller:read", "Read reseller status, catalog, orders and pools"],
  ["reseller:write", "Manage reseller orders and pool servers"],
  ["affiliate:read", "Read affiliate status"],
  ["affiliate:write", "Apply to the affiliate program"],
  ["affiliate:payouts:write", "Dangerous: request affiliate payouts"],
] as const;
const dangerousApiKeyScopes = new Set(["lxc:power:write", "lxc:snapshots:write", "lxc:credentials:write", "lxc:reinstall", "lxc:terminal:access", "kvm:credentials:write", "kvm:power:write", "kvm:snapshots:write", "orders:write", "domains:transfer:write", "email:credentials:write", "hosting:credentials:write", "affiliate:payouts:write"]);
const apiKeyIpv4Pattern = /^(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const apiKeyExpirationOptions = [
  ["1m", "1 minute"], ["5m", "5 minutes"], ["15m", "15 minutes"], ["30m", "30 minutes"], ["1h", "1 hour"], ["24h", "24 hours"], ["7d", "7 days"], ["1mo", "1 calendar month"], ["custom", "Custom (up to one calendar year)"],
] as const;

function parseApiKeyIpv4Allowlist(value: string) {
  return [...new Set(value.split(/[\n, ]+/).map((item) => item.trim()).filter(Boolean))];
}

function apiKeyExpiryPreview(expiration: string, customMinutes: string, createdAt: number | null) {
  if (!createdAt) return expiration === "custom" && !customMinutes ? tr("Choose a valid duration") : "the selected duration after creation";
  const value = new Date(createdAt);
  if (expiration === "1mo") value.setMonth(value.getMonth() + 1);
  else if (expiration === "custom") value.setMinutes(value.getMinutes() + Number(customMinutes || 0));
  else value.setMilliseconds(value.getMilliseconds() + ({ "1m": 60_000, "5m": 300_000, "15m": 900_000, "30m": 1_800_000, "1h": 3_600_000, "24h": 86_400_000, "7d": 604_800_000 }[expiration] || 0));
  return Number.isNaN(value.getTime()) ? tr("Choose a valid duration") : value.toLocaleString();
}

type DashEvent = DashAccount["events"][number];

// Every view a notification or an address (?view=) may open: the sidebar pages, also those still hidden
// while the account loads, plus the services list and all the shared hosting plans together.
// Built on first use: navigationGroups is declared further down this file.
let notificationViewSet: ReadonlySet<string> | null = null;
function notificationViews(): ReadonlySet<string> {
  notificationViewSet ??= new Set([...navigationGroups.flatMap((group) => group.items.map((item) => item.id)), "custom-services", "shared-hosting"]);
  return notificationViewSet;
}

function NotificationTargetLink(props: { event: DashEvent; onOpen: (event: DashEvent) => void }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const target = () => notificationTarget(props.event, notificationViews());
  const targetView = () => {
    const current = target();
    return current?.kind === "view" ? current.view : undefined;
  };
  const label = () => targetView() === "support-requests" ? ui().viewSupportRequest : ui().openNotification;
  // The recharge link already covers notifications that point to the credit page.
  return <>{(!target() || (eventNeedsRecharge(props.event) && targetView() === "credit")) ? (null) : ((
    <Button data-kh-track="notification_target_link.target"
      class="notification-view-request"
      kind="ghost"
      size="sm"
      renderIcon={target()!.kind === "external" ? Launch : ChevronRight}
      href={target()!.url}
      target={target()!.kind === "external" ? "_blank" : undefined}
      rel={target()!.kind === "external" ? "noopener noreferrer" : undefined}
      onClick={(clickEvent: MouseEvent) => {
        if (target()!.kind === "view") clickEvent.preventDefault();
        props.onOpen(props.event);
      }}
    >
      {label()}
    </Button>
  ))}</>;
}

function eventNeedsRecharge(event: DashAccount["events"][number]) {
  return event.actionUrl === dashCreditPath || isInsufficientCreditMessage(`${event.title} ${event.message}`);
}

type ApiUsage = {
  id: string;
  request_id: string;
  product: string;
  service: string;
  operation: string;
  status: "succeeded" | "rejected" | "refunded";
  billable: boolean;
  cost_usd_micros: number;
  balance_after_usd_micros: number | null;
  occurred_at: string;
  client_ipv4?: string | null;
  http_method?: string;
  route?: string;
  http_status?: number | null;
  request_kind?: "read" | "mutation" | "operation";
  operation_id?: string | null;
};

type ApiKeyUsageDetails = {
  apiKey: ApiKey;
  usage: ApiUsage[];
  totalCostUsdMicros: number;
  nextOffset: number | null;
  summary: { total: number; successful: number; rejected: number; distinctIpv4: number; lastActivityAt: string | null };
  charts: { byRoute: { label: string; value: number }[]; byIpv4: { label: string; value: number }[] };
};

type AffiliateProgramSummary = { status: "none" | "pending" | "active" | "suspended"; code: string | null; link: string | null; bySub?: AffiliateLinkStats[]; commissionRatePercent: number; recurringMonths: number; validationDays: number; referrals: Array<{ referred_user_id: string; attributed_at: string }>; commissions: Array<{ id: string; source_product: string; gross_usd_micros: number; commission_usd_micros: number; status: string; earned_at: string; available_at: string }>; totals: { earnedMicros: number; pendingMicros: number; approvedMicros: number; paidMicros: number } };
type AffiliateSummary = { referralCode: string; referralLink: string; commissionRatePercent: number; approvedUsd?: number; lockedUsd?: number; paidUsd?: number; minPayoutUsd?: number; commissionPurchaseLimit?: number; validationDays: number; welcomeCreditUsd: number; referrals: Array<{ referred_user_id: string; attributed_at: string }>; commissions: Array<{ id: string; source_product: string; gross_usd_micros: number; commission_usd_micros: number; status: string; earned_at: string; available_at: string }>; totals: { earnedMicros: number; pendingMicros: number; approvedMicros: number; paidMicros: number } };

type BillingDocument = {
  id: string;
  kind: "invoice" | "receipt" | "credit_note";
  number: string;
  product: string;
  status: string;
  amount_usd_micros: number;
  currency: "USD";
  description: string;
  issued_at: string;
};

type SpendingCashback = { thresholdUsd: number; percent: number; spentUsd: number; cycleStartedAt: string | null; cycleEndsAt: string | null; earnedUsd: number };
type AccountAnalysisService = {
  id: string;
  product: string;
  category: string;
  name: string;
  plan: string | null;
  status: string;
  renewsAt: string | null;
  activatedAt: string | null;
  autoRenew?: boolean;
  renewalPriceUsd?: number;
  renewalPrice?: number | string | null;
  renewalCurrency?: string | null;
  details: Record<string, unknown>;
};

type AccountAnalysis = {
  account: { id: string; email: string; fullName: string | null; status: string; createdAt: string; lastLoginAt: string | null; creditUsd: number; creditUpdatedAt: string | null; outstandingDebtUsd: number; cashback?: SpendingCashback };
  // The server sends the cashback next to account, not inside it.
  cashback?: SpendingCashback;
  summary: { services: number; activeServices: number; renewalsWithin30Days: number; paidReceiptsUsd: number; apiCalls: number; apiCostUsd: number };
  services: AccountAnalysisService[];
  products: Array<{ product: string; linkedAt: string; lastSeenAt: string | null; serviceCount: number }>;
  charts: {
    servicesByCategory: Array<{ label: string; value: number }>;
    servicesByStatus: Array<{ label: string; value: number }>;
    billingByMonth: Array<{ label: string; valueUsd: number }>;
    renewalsByMonth: Array<{ label: string; value: number }>;
    apiUsageByProduct: Array<{ label: string; calls: number; costUsd: number }>;
  };
};

type CustomServiceRecord = {
  id: string;
  service_type: "kvm_vps" | "tiny_vps" | "shared_hosting" | "custom_hosting" | "custom_domain";
  name: string;
  status: "active" | "pending" | "suspended" | "expired" | "manual_review";
  summary: string;
  details: Record<string, unknown>;
  source_created_at: string | null;
  source_updated_at: string | null;
  created_at: string;
  updated_at: string;
};

type AccountService = {
  id: string;
  name: string;
  plan: string | null;
  status: string;
  category: string;
  features: string[];
  renewsAt: string | null;
  detailView: View;
  autoRenew?: boolean;
  managementMode?: string;
  sourceSystem?: string;
  // LXC servers: their id in the VPS portal.
  instanceId?: string;
  suspensionSource?: string | null;
};

type DashAccount = {
  user: DashAuthResponse["user"];
  profile: {
    fullName: string;
    firstName: string;
    lastName: string;
    username: string;
    email: string;
    phone: string;
    countryCode: string;
    whatsapp: string;
    companyName: string;
    address: string;
    city: string;
    stateRegion: string;
    postalCode: string;
    country: string;
    preferredLanguage: string;
    // Who set the language: `default` (column default), `detected` (cookie or browser) or `user`.
    // Absent until the backend reports it.
    preferredLanguageSource?: LanguageSource;
    timezone: string;
    preferredContactMethod: string;
    customerId: string;
    profilePhotoUrl: string | null;
    bio: string;
    website: string;
    notificationPreferences: {
      securityAlerts: boolean;
      newsletter: boolean;
      marketingOffers?: boolean;
    };
  };
  credit: { balanceCents: number; balanceMicros: number; updatedAt: string | null };
  apiKeys: ApiKey[];
  productIdentities: Array<{
    product: string;
    external_user_id: string;
    linked_at: string;
    last_seen_at: string | null;
  }>;
  customServices: CustomServiceRecord[];
  services: AccountService[];
  events: Array<{
    id: string;
    product: string;
    title: string;
    message: string;
    occurredAt: string;
    readAt: string | null;
    severity: string;
    actionUrl: string | null;
  }>;
  unreadNotificationCount?: number;
  impersonation: { adminUserId: string; expiresAt: string } | null;
  // The signed-in person, when they work on somebody else's account.
  member?: { id: string; email: string; fullName: string; permissions: string[]; role: string } | null;
  freeGrants?: FreeGrant[];
  freeVpsWaitlisted?: boolean;
  freeVpsInvitedUntil?: string | null;
  /** Name of the Free VPS request in progress. */
  freeVpsRequest?: string | null;
};

const pageCopy: Record<
  Exclude<View, `service:${string}` | `account-service:${string}` | `custom:${string}` | `tool:${string}`>,
  { title: string; description: string }
> = {
  overview: { title: "Overview", description: "Your KmerHosting account, credit, services and recent activity." },
  "getting-started": { title: "Getting started", description: "Choose a service, understand what you need, and continue into the right order flow." },
  services: { title: "My services", description: "Open services already attached to your KmerHosting account." },
  "lxc-services": { title: "VPS Server", description: "Linux servers on LXC virtualisation: review your instances and manage them in the LXC portal." },
  domains: { title: "Domains", description: "Register and manage domains, renewal, nameservers and DNS from your central account." },
  "email-hosting": { title: "Email Hosting", description: "Manage professional email services and mailboxes from your central account." },
  "shared-hosting": { title: "Shared Hosting", description: "Order and manage cPanel or DirectAdmin hosting from your central account." },
  "reseller-hosting": { title: "Reseller Hosting", description: "Choose a reseller plan, manage billing and open DirectAdmin from your central Dashboard." },
  "free-hosting": { title: "Free Shared Hosting", description: "Check whether your free hosting service is claimed and start setup quickly." },
  pricing: { title: "Pricing", description: "Compare current KmerHosting service and product pricing from one central catalog." },
  "pricing-free-hosting": { title: "Free Shared Hosting", description: "Review the $0 Free Shared Hosting offer and continue directly to setup." },
  "pricing-domains": { title: "Domain pricing", description: "Compare current registration, renewal and transfer prices." },
  "pricing-email": { title: "Email Hosting pricing", description: "Compare current professional email plans." },
  "pricing-shared": { title: "Shared Hosting pricing", description: "Compare paid DirectAdmin and cPanel plans; annual subscriptions include one first-year .com, .org, .pro or .net domain." },
  "pricing-reseller": { title: "Reseller Hosting pricing", description: "Compare DirectAdmin reseller plans, included annual domain benefits, and account capacity." },
  "pricing-lxc": { title: "LXC VPS pricing", description: "Compare current Linux container plans and resources." },
  renewals: { title: "Renewals", description: "Manage automatic renewal for all supported services from one place." },
  "billing-documents": { title: "Invoices and receipts", description: "Download documents for purchases, renewals and account credit top-ups." },
  affiliate: { title: "Affiliate program", description: "For creators, bloggers and communities: apply, get approved, and earn a share of every purchase and renewal your customers pay." },
  referral: { title: "Referral program", description: "Share your referral link, give new customers a $15 welcome credit after their first eligible paid purchase, and track your commissions." },
  reseller: { title: "Reseller program", description: "Partner prices on Reseller Hosting DirectAdmin and Reseller VPS Server." },
  offers: { title: "My offers", description: "Free service offers addressed to you and the promo codes you have used." },
  "custom-services": { title: "Services", description: "Manage Shared Hosting, KVM VPS and domains attached to your account." },
  "developer-tools": { title: "Developer tools", description: "SDK, CLI, MCP and API entry points for KmerHosting integrations." },
  notifications: { title: "Notifications", description: "Review, mark as read and remove notifications from your connected KmerHosting services." },
  credit: { title: "Account credit", description: "Your shared USD credit balance for supported KmerHosting services." },
  keys: { title: "API keys", description: "Create and revoke credentials used by supported integrations." },
  account: { title: "Account settings", description: "Profile, billing, notifications and security for your central account." },
  analytics: { title: "Account analytics", description: "Useful statistics and detailed insight across your KmerHosting account and services." },
  "support-requests": { title: "Support requests", description: "Follow your requests to the KmerHosting team, read replies and answer them." },
  "shared-cpanel": { title: "Shared Hosting (cPanel)", description: "Order and manage cPanel shared hosting from your central account." },
  "shared-directadmin": { title: "Shared Hosting (DirectAdmin)", description: "Order and manage DirectAdmin shared hosting with LiteSpeed from your central account." },
  "php-hosting": { title: "PHP Hosting", description: "PHP-focused shared hosting on DirectAdmin or cPanel, with selectable PHP versions and databases." },
  "wordpress-hosting": { title: "WordPress Hosting", description: "Shared hosting with WordPress preinstalled, on DirectAdmin or cPanel." },
  "nodejs-hosting": { title: "Node.js Hosting", description: "cPanel hosting for Node.js apps with npm, the Node.js Selector, SSH and Git." },
  "python-hosting": { title: "Python Hosting", description: "cPanel hosting for Python apps with pip, the Python Selector, SSH and Git." },
  "laravel-hosting": { title: "Laravel Hosting", description: "Hosting with Laravel preinstalled, Composer, PHP selection, SSH, Git and cron jobs." },
  "account-billing": { title: "Billing details", description: "The billing address and details used on your invoices." },
  "account-connected": { title: "Connected accounts", description: "Sign-in providers linked to your central account." },
  "account-security": { title: "Security", description: "Password, two-factor authentication, sessions and connected apps." },
  team: { title: "Team", description: "Give other people access to this account, with the permissions you choose." },
  "instant-deploy": { title: "Instant deploy", description: "Drop a project or give a Git URL: we detect the framework, build it and put it online on your domain." },
  "free-vps": { title: "Free VPS Server", description: "A small free Linux server on LXC virtualization to learn, test and run small projects." },
  "ip-addresses": { title: "IP addresses", description: "The IP addresses of your hosting and servers, with the server each one belongs to." },
  "ssl-certificates": { title: "SSL certificates", description: "Free SSL for the domains served by your hosting and servers, with a live HTTPS check." },
  "custom-plan": { title: "Custom plan", description: "Servers built for your account by KmerHosting, with their own size, price and features." },
  "database-hosting": { title: "Database Hosting", description: "Managed PostgreSQL, MariaDB (MySQL compatible), MongoDB, Redis and SQLite, each in its own container with TLS and daily backups." },
};

type NavigationItem = {
  id: Exclude<View, `service:${string}` | `account-service:${string}` | `custom:${string}` | `tool:${string}`>;
  label: string;
  icon?: typeof Dash;
  iconSrc?: string;
  /** A one-colour logo that is inverted in the dark theme. */
  mono?: boolean;
  /** Planned product: the entry opens a page that says what is coming. */
  soon?: boolean;
};

// Groups like a hosting control panel, one product family per group. Per-service pricing
// (pricing-domains, …) stays reachable from the pricing page filters and by URL. Products with a
// real logo show it; mono logos follow the theme. Planned products carry a "Soon" tag.
const navigationGroups: Array<{ key: string; label: string; icon: typeof Dash; items: NavigationItem[] }> = [
  { key: "home", label: "Home", icon: Home, items: [
    { id: "overview", label: "Overview", icon: Dash },
    { id: "getting-started", label: "Getting started", icon: Application },
    { id: "services", label: "My services", icon: Application },
    { id: "renewals", label: "Renewals", icon: Renew },
  ] },
  // Every $0 product in one place.
  { key: "free", label: "Free services", icon: Gift, items: [
    { id: "free-hosting", label: "Free Shared Hosting", icon: Gift },
    { id: "free-vps", label: "Free VPS Server", icon: Gift },
    { id: "instant-deploy", label: "Instant deploy", icon: Launch },
  ] },
  { key: "servers", label: "Servers", icon: Development, items: [
    { id: "lxc-services", label: "VPS Server", icon: Development },
    { id: "custom-plan", label: "Custom plan", icon: Development },
  ] },
  { key: "hosting", label: "Web Hosting", icon: Application, items: [
    { id: "shared-cpanel", label: "Shared Hosting (cPanel)", iconSrc: "/service-logos/cpanel.svg" },
    { id: "shared-directadmin", label: "Shared Hosting (DirectAdmin)", iconSrc: "/service-logos/directadmin.svg" },
    { id: "wordpress-hosting", label: "WordPress Hosting", iconSrc: "/service-logos/wordpress.svg", mono: true },
    { id: "php-hosting", label: "PHP Hosting", iconSrc: "/developer-tools/php.svg" },
    { id: "nodejs-hosting", label: "Node.js Hosting", iconSrc: "/service-logos/nodejs.svg" },
    { id: "python-hosting", label: "Python Hosting", iconSrc: "/developer-tools/python.svg" },
    { id: "laravel-hosting", label: "Laravel Hosting", iconSrc: "/service-logos/laravel.svg" },
    { id: "reseller-hosting", label: "Reseller Hosting", iconSrc: "/service-logos/directadmin.svg" },
  ] },
  { key: "databases", label: "Databases", icon: DataBase, items: [
    { id: "database-hosting", label: "Database Hosting", icon: DataBase },
  ] },
  { key: "domains", label: "Domains and Email", icon: Email, items: [
    { id: "domains", label: "Domains", icon: Application },
    { id: "email-hosting", label: "Email Hosting", icon: Email },
  ] },
  { key: "network", label: "Network and SSL", icon: Network_3, items: [
    { id: "ip-addresses", label: "IP addresses", icon: Network_3 },
    { id: "ssl-certificates", label: "SSL certificates", icon: Certificate },
  ] },
  { key: "billing", label: "Billing", icon: Wallet, items: [
    { id: "credit", label: "Credit and payments", icon: Wallet },
    { id: "billing-documents", label: "Invoices and receipts", icon: DocumentPdf },
    { id: "pricing", label: "Pricing", icon: Wallet },
    { id: "offers", label: "My offers", icon: Gift },
    { id: "analytics", label: "Usage and spending", icon: ChartBar },
  ] },
  { key: "earn", label: "Earn", icon: Share, items: [
    { id: "reseller", label: "Reseller", icon: Partnership },
    { id: "referral", label: "Referral program", icon: Share },
    { id: "affiliate", label: "Affiliate program", icon: ChartBar },
  ] },
  { key: "account", label: "Account", icon: UserAvatar, items: [
    { id: "account", label: "Profile", icon: UserAvatar },
    { id: "team", label: "Team", icon: Partnership },
    { id: "account-billing", label: "Billing details", icon: Wallet },
    { id: "account-connected", label: "Connected accounts", icon: Share },
    { id: "account-security", label: "Security", icon: Settings },
    { id: "notifications", label: "Notifications", icon: Notification },
  ] },
  { key: "developer", label: "Developers", icon: Api, items: [
    { id: "keys", label: "API keys", icon: Api },
    { id: "developer-tools", label: "Developer tools", iconSrc: "/developer-tools/mcp.svg", mono: true },
  ] },
  { key: "support", label: "Support", icon: Email, items: [
    { id: "support-requests", label: "Support requests", icon: Email },
  ] },
];

function currency(cents: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

function usdAmount(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

function currencyFromMicros(micros: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(micros / 1_000_000);
}

function statusType(item: PortalItem) {
  if (item.status === "Available") return "green" as const;
  if (item.status === "Out of stock") return "red" as const;
  if (item.status === "Coming soon") return "gray" as const;
  return "blue" as const;
}

type DeveloperLogo = { src: string; label: string; mono?: boolean };

const developerToolVisuals: Record<string, { logos: DeveloperLogo[] }> = {
  mcp: {
    logos: [
      { src: "/developer-tools/claude.svg", label: "Claude" },
      { src: "/developer-tools/openai.svg", label: "ChatGPT", mono: true },
      { src: "/developer-tools/gemini.svg", label: "Gemini" },
      { src: "/developer-tools/cursor.svg", label: "Cursor", mono: true },
      { src: "/developer-tools/mcp.svg", label: "Others", mono: true },
    ],
  },
  sdk: {
    logos: [
      { src: "/developer-tools/typescript.svg", label: "TypeScript" },
      { src: "/developer-tools/python.svg", label: "Python" },
      { src: "/developer-tools/php.svg", label: "PHP" },
      { src: "/developer-tools/java.svg", label: "Java" },
    ],
  },
  cli: {
    logos: [
      { src: "/developer-tools/bun.svg", label: "Bun" },
    ],
  },
  "developer-api": {
    logos: [
      { src: "/developer-tools/openapi.svg", label: "OpenAPI", mono: true },
    ],
  },
};

function developerEcosystemTitle(id: string, ui: DashUiCopy["strings"]) {
  if (id === "mcp") return ui.compatibleMcpClients;
  if (id === "sdk") return ui.sdkLanguages;
  if (id === "cli") return ui.cliRuntime;
  return ui.apiStandard;
}

function DeveloperToolLogos(props: { itemId: string; compact?: boolean }) {
  const visuals = () => developerToolVisuals[props.itemId];
  

  return <>{(!visuals()) ? (null) : ((
    <div class={`developer-ecosystem${(props.compact ?? false) ? " developer-ecosystem--compact" : ""}`}>
      {visuals().logos.map((logo) => (
        <div class="developer-ecosystem__item">
          <img
            class={`developer-ecosystem__logo${logo.mono ? " developer-ecosystem__logo--mono" : ""}`}
            src={logo.src}
            alt=""
            width="28"
            height="28"
            loading="lazy"
            decoding="async"
          />
          <span>{logo.label}</span>
        </div>
      ))}
    </div>
  ))}</>;
}


const aiPromptClients = ["ChatGPT", "Claude", "Gemini", "Cursor", "Others"] as const;

const CLIENT_FIRST_DEVELOPER_LEADS: Partial<Record<KmerLocale, string>> = {
  en: "{{client}}, Configure the official KmerHosting {{tool}} integration.",
  fr: "{{client}}, Configure l’intégration officielle KmerHosting {{tool}}.",
  es: "{{client}}, Configura la integración oficial {{tool}} de KmerHosting.",
  pt: "{{client}}, Configure a integração oficial KmerHosting {{tool}}.",
  de: "{{client}}, Konfiguriere die offizielle KmerHosting-{{tool}}-Integration.",
  "zh-Hans": "{{client}}，配置官方 KmerHosting {{tool}} 集成。",
  "zh-Hant": "{{client}}，設定官方 KmerHosting {{tool}} 整合。",
  ar: "{{client}}، قم بإعداد تكامل KmerHosting الرسمي {{tool}}.",
  hi: "{{client}}, आधिकारिक KmerHosting {{tool}} एकीकरण कॉन्फ़िगर करें।", pa: "{{client}}, ਅਧਿਕਾਰਤ KmerHosting {{tool}} ਇੰਟੀਗ੍ਰੇਸ਼ਨ ਕੌਂਫਿਗਰ ਕਰੋ.", gu: "{{client}}, સત્તાવાર KmerHosting {{tool}} ઇન્ટિગ્રેશન કન્ફિગર કરો.", mr: "{{client}}, अधिकृत KmerHosting {{tool}} इंटिग्रेशन कॉन्फिगर करा.", te: "{{client}} కోసం అధికారిక KmerHosting {{tool}} ఇంటిగ్రేషన్‌ను కాన్ఫిగర్ చేయండి.", ta: "{{client}}, அதிகாரபூர்வ KmerHosting {{tool}} ஒருங்கிணைப்பை உள்ளமைக்கவும்.",
  bn: "{{client}}, অফিসিয়াল KmerHosting {{tool}} ইন্টিগ্রেশন কনফিগার করুন।",
  id: "{{client}}, konfigurasikan integrasi resmi KmerHosting {{tool}}.",
  ja: "{{client}}、公式 KmerHosting {{tool}} 連携を設定してください。",
  ru: "{{client}}, настрой официальную интеграцию KmerHosting {{tool}}.",
  it: "{{client}}, configura l’integrazione ufficiale KmerHosting {{tool}}.",
  ko: "{{client}}, 공식 KmerHosting {{tool}} 통합을 구성하세요.",
  tr: "{{client}}, resmî KmerHosting {{tool}} entegrasyonunu yapılandır.",
  vi: "{{client}}, cấu hình tích hợp KmerHosting {{tool}} chính thức.",
  ur: "{{client}}، سرکاری KmerHosting {{tool}} انٹیگریشن سیٹ اپ کریں۔",
  nl: "{{client}}, configureer de officiële KmerHosting {{tool}}-integratie.",
  pl: "{{client}}, skonfiguruj oficjalną integrację KmerHosting {{tool}}.",
  fa: "{{client}}، یکپارچه‌سازی رسمی KmerHosting {{tool}} را پیکربندی کن.",
};

function developerAiPrompt(item: PortalItem, client: string, locale: KmerLocale) {
  const copy = developerPromptCopy(locale);
  const otherClient = developerOtherClientCopy(locale);
  const tool = item.id === "developer-api" ? tr("REST API") : item.id.toUpperCase();
  const lead = client === "Others"
    ? otherClient.lead.replace("{{tool}}", tool)
    : (CLIENT_FIRST_DEVELOPER_LEADS[locale] ?? copy.lead).replace("{{tool}}", tool).replace("{{client}}", client);
  if (item.id === "mcp") return `${lead} ${copy.mcp} https://kmerhosting.com/docs/developer/mcp https://github.com/KmerHosting/mcp`;
  if (item.id === "sdk") return `${lead} ${copy.sdk} https://kmerhosting.com/docs/developer/sdk https://kmerhosting.com/docs/developer/api-keys https://github.com/KmerHosting/sdk`;
  if (item.id === "developer-api") return `${lead} ${copy.api} https://kmerhosting.com/docs/developer/rest-api https://kmerhosting.com/docs/developer/api-keys https://api.kmerhosting.com/docs https://api.kmerhosting.com/openapi.json https://github.com/KmerHosting/api`;
  return "";
}

function customStatusType(status: CustomServiceRecord["status"]) {
  if (status === "active") return "green" as const;
  if (status === "suspended" || status === "expired") return "red" as const;
  if (status === "pending") return "warm-gray" as const;
  return "purple" as const;
}

function serviceTypeLabel(type: CustomServiceRecord["service_type"]) {
  return {
    kvm_vps: "VPS (KVM)",
    tiny_vps: "VPS (Tiny)",
    shared_hosting: "Shared hosting",
    custom_hosting: "Custom hosting",
    custom_domain: "Custom domain",
  }[type];
}

function serviceDetailLabel(key: string) {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (value) => value.toUpperCase())
    .replace(/GB|IP|OS|URL/g, (value) => value.toUpperCase());
}

function serviceDetailValue(value: unknown) {
  if (typeof value === "boolean") return value ? "Enabled" : "Disabled";
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

function itemForView(view: View) {
  if (view.startsWith("service:")) return services.find((item) => item.id === view.slice("service:".length));
  if (view.startsWith("tool:")) return developerTools.find((item) => item.id === view.slice("tool:".length));
}

function accountServiceIdForView(view: View) {
  return view.startsWith("account-service:") ? view.slice("account-service:".length) : null;
}

function accountServiceDetailView(item: Pick<AccountService, "id">): View {
  return `account-service:${item.id}` as View;
}

type DashUiCopy = ReturnType<typeof currentDashCopy>["copy"];

/** "Home > Parent > Current" above detail pages. The parents are real links (new tab works too). */
function PageBreadcrumb(props: { trail: Array<{ label: string; href?: string; onClick?: () => void }> }) {
  const home = {
    label: tr("Home"),
    href: "/",
    onClick: () => {
      window.history.pushState({}, "", "/");
      window.dispatchEvent(new PopStateEvent("popstate"));
    },
  };
  const crumbs = (): typeof props.trail => [home, ...props.trail];
  return (
    <Breadcrumb noTrailingSlash class="page-breadcrumb">
      {crumbs().map((crumb, index) => {
        const last = index === crumbs().length - 1;
        return (
          <BreadcrumbItem data-kh-track="page_breadcrumb.on_click"
            isCurrentPage={last}
            href={last ? undefined : crumb.href}
            onClick={last || !crumb.onClick ? undefined : (event: MouseEvent) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
              event.preventDefault();
              crumb.onClick?.();
            }}
          >
            {crumb.label}
          </BreadcrumbItem>
        );
      })}
    </Breadcrumb>
  );
}

function pageForView(view: View, copy?: DashUiCopy, locale = "en") {
  const item = itemForView(view);
  if (item) {
    const localized = localizedPortalItem(item, locale);
    return { title: localized.name, description: localized.description };
  }
  const page = pageCopy[view as keyof typeof pageCopy];
  if (!copy || !page) return page && trObject(page);
  const titleKey: Record<string, keyof DashUiCopy["pages"]> = {
    overview: "overview", "getting-started": "gettingStarted", services: "services", domains: "domains", "email-hosting": "emailHosting", "shared-hosting": "sharedHosting", "free-hosting": "freeHosting",
    pricing: "pricing", "pricing-domains": "pricingDomains", "pricing-email": "pricingEmail", "pricing-shared": "pricingShared", "pricing-reseller": "pricingReseller", "pricing-free-hosting": "pricingFreeHosting", "pricing-lxc": "pricingLxc",
    availability: "availability", renewals: "renewals",
    "billing-documents": "invoices", affiliate: "affiliate", "custom-services": "customServices",
    "developer-tools": "developerTools", notifications: "notifications", credit: "credit", keys: "apiKeys",
    account: "account", analytics: "analytics",
  };
  const key = titleKey[view];
  if (!key) return trObject(page);
  const localizedDescription = copy.pages[String(key) + "Description"];
  return {
    ...page,
    title: copy.pages[key] || page.title,
    description: localizedDescription || page.description,
  };
}

function localizedNavigationGroups(copy: DashUiCopy) {
  const groupLabel = (key: string, fallback: string) => {
    // Older copies only translate the four original group names; new groups use the UI table.
    const known = ["home", "billing", "account", "developer"].includes(key) ? copy.navigation[key as keyof DashUiCopy["navigation"]] : undefined;
    return known || tr(fallback);
  };
  const labels: Record<string, keyof DashUiCopy["navigation"]> = {
    overview: "home", "getting-started": "gettingStarted", analytics: "usage",
    services: "services", domains: "domains", "email-hosting": "emailHosting", "shared-hosting": "sharedHosting", "free-hosting": "freeHosting", availability: "availability", renewals: "renewals",
    pricing: "pricing", "pricing-domains": "pricingDomains", "pricing-email": "pricingEmail", "pricing-shared": "pricingShared", "pricing-reseller": "pricingReseller", "pricing-free-hosting": "pricingFreeHosting", "pricing-lxc": "pricingLxc",
    credit: "credit", "billing-documents": "invoices", affiliate: "affiliate", keys: "apiKeys", "developer-tools": "developerTools",
    notifications: "notifications",
  };
  return navigationGroups.map((group) => ({
    ...group,
    label: groupLabel(group.key, group.label),
    items: group.items.map((item) => {
      const navigationKey = labels[item.id];
      return {
        ...item,
        label: navigationKey ? copy.navigation[navigationKey] || tr(item.label) : tr(item.label),
      };
    }),
  }));
}

const hostingStackViews: Partial<Record<View, HostingStack>> = {
  "shared-cpanel": "cpanel", "shared-directadmin": "directadmin",
  "php-hosting": "php", "wordpress-hosting": "wordpress", "nodejs-hosting": "nodejs", "python-hosting": "python", "laravel-hosting": "laravel",
};
function hostingStackForView(view: View) {
  return hostingStackViews[view];
}

// Settings entries in the menu open the account page on their tab.
const ACCOUNT_TAB = { profile: 0, billing: 1, connected: 2, notifications: 3, security: 4, data: 5, deletion: 6 } as const;
const accountTabViews: Partial<Record<View, number>> = { account: ACCOUNT_TAB.profile, "account-billing": ACCOUNT_TAB.billing, "account-connected": ACCOUNT_TAB.connected, "account-security": ACCOUNT_TAB.security };
function accountTabForView(view: View) {
  return accountTabViews[view];
}

// Planned products: what is coming, with the real logos where the product has one.
const comingSoonProducts: Record<"database-hosting", { points: string[]; logos?: Array<{ src: string; label: string; mono?: boolean }>; related: View; relatedLabel: string }> = {
  "database-hosting": {
    points: ["Managed databases with backups and monitoring", "Connection details ready for your apps", "Pick the engine your project needs"],
    logos: [
      { src: "/service-logos/mongodb.svg", label: "MongoDB" },
      { src: "/service-logos/postgresql.svg", label: "PostgreSQL" },
      { src: "/service-logos/redis.svg", label: "Redis" },
      { src: "/service-logos/mariadb.svg", label: "MariaDB (MySQL compatible)", mono: true },
      { src: "/service-logos/sqlite.svg", label: "SQLite", mono: true },
    ],
    related: "shared-hosting", relatedLabel: "See Shared Hosting",
  },
};

const databaseEngines = [
  { src: "/service-logos/postgresql.svg", name: "PostgreSQL 18 or 19", text: "Relational database with JSON and full-text search." },
  { src: "/service-logos/mariadb.svg", name: "MariaDB 11.8 (MySQL compatible)", text: "Works with MySQL clients, WordPress and Laravel.", mono: true },
  { src: "/service-logos/mongodb.svg", name: "MongoDB 8.0", text: "Document database, from the Standard plan." },
  { src: "/service-logos/redis.svg", name: "Redis 7", text: "Cache, queues and sessions, saved to disk." },
  { src: "/service-logos/sqlite.svg", name: "SQLite (libSQL)", text: "SQLite over HTTPS for edge and serverless apps.", mono: true },
];

const databasePlans = [
  { name: "Starter", price: 3, ram: "256 MB RAM", disk: "2 GB storage" },
  { name: "Standard", price: 6, ram: "512 MB RAM", disk: "10 GB storage" },
  { name: "Pro", price: 12, ram: "1 GB RAM, 2 vCPU", disk: "25 GB storage" },
];

// Database Hosting lives in the LXC portal; this page presents it and opens it with SSO.
// Free VPS: requested in the LXC portal, one per account, free indefinitely while it is used.
export function FreeVpsView(props: { onOpen: (returnPath: string, sameTab?: boolean) => Promise<void>; services: AccountService[]; loading: boolean; waitlisted?: boolean; invitedUntil?: string | null; requested?: string | null }) {
  // The sign-in to the portal takes a few seconds: the button says so and ignores more clicks.
  const [opening, setOpening] = createSignal(false);
  const open = async (returnPath: string) => {
    if (opening()) return;
    setOpening(true);
    try {
      // Same tab: a new one is easy to miss, and the button then seems to do nothing.
      await props.onOpen(returnPath, true);
    } finally {
      setOpening(false);
    }
  };
  const mine = () => props.services.find((service) => /free vps/i.test(service.plan || ""));
  // An open invitation from the waitlist. The end date is only shown on the portal page, next to the
  // request: here it would read as if the VPS itself ended.
  // A request sent and not decided yet: nothing to join or to send again.
  const requested = () => !mine() && Boolean(props.requested);
  const invited = () => !mine() && !requested() && Date.parse(props.invitedUntil || "") > Date.now();
  const waiting = () => Boolean(props.waitlisted) && !mine() && !requested() && !invited();
  const note = () => <p class="fvps__note">{tr("After 7 days without use, your VPS is stopped. Its data is kept, and you can start it again at any time, free of charge.")} {tr("If it stays unused for 30 more days, it is deleted with its data. You can then request a new Free VPS.")}</p>;
  return <>{props.loading ? (
    <div class="vps-boxes" aria-busy="true"><SkeletonPlaceholder class="vps-box-skeleton" /></div>
  ) : mine() ? (
    // The server itself: the same live box as on the VPS Server page.
    <div class="vps-page">
      <LxcServicesWorkspace title={tr("Your Free VPS")} items={[mine()!]} loading={false} onOpen={props.onOpen} onPricing={() => void open("/dashboard/free-vps")} />
      {note()}
    </div>
  ) : (
    <div class="vps-page">
      <div class="vps-page__head">
        <h2>{requested() ? tr("Your request has been received") : invited() ? tr("A place is available for you") : waiting() ? tr("You're on the list") : tr("Get a free VPS")}</h2>
      </div>
      {waiting() && <p class="fvps__lead">{tr("We will email you when a Free VPS is available.")}</p>}
      {requested() && <p class="fvps__lead"><strong>{props.requested}</strong>: {tr("Your request is waiting for approval. You do not need to send it again. We will email you when there is an update.")}</p>}
      {!requested() && !invited() && !waiting() && <p class="fvps__lead">{tr("Places are limited. Join the waitlist and we will email you when a place is available for you.")}</p>}
      <FreeVpsBox available={invited()}>
        {invited()
          ? <Button data-kh-track="free_vps.open_free_vps_page" size="sm" disabled={opening()} onClick={() => void open("/dashboard/free-vps")}>{opening() ? tr("Opening…") : tr("Open the Free VPS page")}</Button>
          : waiting() || requested()
            ? <Button data-kh-track="free_vps.view_details" kind="tertiary" size="sm" disabled={opening()} onClick={() => void open("/dashboard/free-vps")}>{opening() ? tr("Opening…") : tr("View details")}</Button>
            : <Button data-kh-track="free_vps.join_waitlist" size="sm" disabled={opening()} onClick={() => void open("/dashboard/free-vps?join=waitlist")}>{opening() ? tr("Opening…") : tr("Join the waitlist")}</Button>}
      </FreeVpsBox>
      {note()}
    </div>
  )}</>;
}

function DatabaseHostingView(props: { onOpen: (returnPath: string) => void }) {
  return (
    <div class="database-hosting">
      <Tile class="database-hosting__intro">
        <div>
          <h2>{tr("Your databases")}</h2>
          <p>{tr("Each database runs in its own container at db.kmerhosting.com, over TLS, with an IP allowlist and a backup every day (7 kept).")}</p>
        </div>
        <div class="database-hosting__actions">
          <Button data-kh-track="database_hosting.create_database" size="md" renderIcon={Add} onClick={() => props.onOpen("/dashboard/databases/new")}>{tr("Create a database")}</Button>
          <Button data-kh-track="database_hosting.open_databases" kind="tertiary" size="md" renderIcon={Launch} onClick={() => props.onOpen("/dashboard/databases")}>{tr("Open my databases")}</Button>
        </div>
      </Tile>
      <section>
        <h3 class="database-hosting__title">{tr("Engines")}</h3>
        <div class="database-hosting__grid">
          {databaseEngines.map((engine) => (
            <Tile class="database-hosting__engine">
              <img class={`developer-ecosystem__logo${engine.mono ? " developer-ecosystem__logo--mono" : ""}`} src={engine.src} alt="" width="32" height="32" />
              <strong>{engine.name}</strong>
              <span>{tr(engine.text)}</span>
            </Tile>
          ))}
        </div>
      </section>
      <section>
        <h3 class="database-hosting__title">{tr("Plans, the same for every engine")}</h3>
        <div class="database-hosting__grid database-hosting__grid--plans">
          {databasePlans.map((plan) => (
            <Tile class="database-hosting__plan">
              <strong>{tr(plan.name)}</strong>
              <span class="database-hosting__price">${plan.price.toFixed(2)}<small>/{tr("month")}</small></span>
              <span>{tr(plan.ram)}</span>
              <span>{tr(plan.disk)}</span>
              <Button data-kh-notrack kind="ghost" size="sm" renderIcon={Launch} onClick={() => props.onOpen("/dashboard/databases/new")}>{tr("Choose")}</Button>
            </Tile>
          ))}
        </div>
      </section>
    </div>
  );
}

function ComingSoonProduct(props: { view: keyof typeof comingSoonProducts; onNavigate: (view: View) => void }) {
  const product = () => comingSoonProducts[props.view];
  return (
    <Tile class="coming-soon-product">
      <Tag type="gray" size="sm">{tr("Coming soon")}</Tag>
      <ul class="coming-soon-product__points">
        {product().points.map((point) => <li>{tr(point)}</li>)}
      </ul>
      {product().logos ? (
        <div class="developer-ecosystem coming-soon-product__logos">
          {product().logos!.map((logo) => (
            <span class="developer-ecosystem__item">
              <img class={`developer-ecosystem__logo${logo.mono ? " developer-ecosystem__logo--mono" : ""}`} src={logo.src} alt="" width="24" height="24" />
              {logo.label}
            </span>
          ))}
        </div>
      ) : null}
      <div>
        <Button data-kh-track="coming_soon_product.related_label" kind="tertiary" size="sm" onClick={() => props.onNavigate(product().related)}>{tr(product().relatedLabel)}</Button>
      </div>
    </Tile>
  );
}

function pricingScopeForView(view: View): PricingScope {
  if (view === "pricing-domains") return "domains";
  if (view === "pricing-email") return "email";
  if (view === "pricing-shared") return "shared";
  if (view === "pricing-reseller") return "reseller";
  if (view === "pricing-lxc") return "lxc";
  return "all";
}

function profileInitials(value: string | null | undefined) {
  return String(value || "K")
    .split(/[@.\s_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "K";
}

function ProfileAvatar(props: { src: string | null; name?: string | null; email?: string | null; size?: number }) {
  const isTrigger = () => (props.size ?? 24) <= 32;
  const className = () => `profile-avatar ${isTrigger() ? "profile-avatar--trigger" : "profile-avatar--initials"}`;
  return (
    <span class={className()} style={{ "inline-size": `${(props.size ?? 24) / 16}rem`, "block-size": `${(props.size ?? 24) / 16}rem` }}>
      {props.src ? <Image class="profile-avatar__image" src={props.src} alt={tr("Profile picture")} width={(props.size ?? 24)} height={(props.size ?? 24)} unoptimized /> : profileInitials(props.name || props.email)}
    </span>
  );
}

function PageHeading(props: {
  view: View;
  page: { title: string; description: string };
  onCreateKey: () => void;
  onAddCredit: () => void;
  onSeeAllFeatures: () => void;
}) {
  const __dashCopy = currentDashCopy;
  const showServiceActions = () => props.view === "domains" || props.view === "email-hosting" || props.view === "shared-hosting" || props.view === "reseller-hosting";
  // Free Hosting only has its own Refresh action, which the workspace places in the slot below.
  const slotOnly = () => props.view === "free-hosting" || props.view === "pricing-free-hosting";

  // Pages don't repeat their title on screen (the sidebar already shows where you are);
  // the heading stays for screen readers and only the page actions remain.
  const hasActions = () => props.view === "keys" || showServiceActions() || slotOnly();
  return (
    <div class={hasActions() ? "portal-page-head portal-page-head--compact" : "portal-page-head portal-page-head--hidden"}>
      <h1 class="cds--visually-hidden">{props.page.title}</h1>
      {props.view === "keys" ? (
        <Button data-kh-track="page_heading.create_api_key" renderIcon={Add} onClick={props.onCreateKey}>{__dashCopy().copy.strings.createApiKey}</Button>
      ) : showServiceActions() ? (
        <div class="portal-page-head__actions">
          <span id="portal-page-actions" class="portal-page-head__slot" />
          {may("billing.view") ? <Button data-kh-track="page_heading.add_credit" kind="ghost" size="sm" renderIcon={Wallet} onClick={props.onAddCredit}>
            {__dashCopy().copy.strings.addCredit}
          </Button> : null}
          <Button data-kh-track="page_heading.see_all_features" kind="tertiary" size="sm" renderIcon={ViewIcon} onClick={props.onSeeAllFeatures}>
            {__dashCopy().copy.strings.seeAllFeatures}
          </Button>
        </div>
      ) : slotOnly() ? (
        <div class="portal-page-head__actions">
          <span id="portal-page-actions" class="portal-page-head__slot" />
        </div>
      ) : null}
    </div>
  );
}

export function DashApp(props: { initialView?: View }) {
  const openLink = useSessionLink();
  loadServiceAvailability();
  const router = useRouter();
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  // Workspace texts translated with tr() follow the same language as the shell.
  createRenderEffect(() => setUiLocale(__dashCopy().locale));
  
  const affiliateCopy = () => affiliateDashCopy(__dashCopy().locale);
  const referralCopy = () => ({ ...affiliateCopy(), ...referralNamesCopy(__dashCopy().locale) });
  const resellerNames = () => resellerCopy(__dashCopy().locale);
  const affiliateProgramCopy = () => affiliateProgramNames(__dashCopy().locale);
  const __dashTheme = useDashTheme();
  const initialItem = () => itemForView((props.initialView ?? "overview"));
  const initialCatalogView = (): View => initialItem()
    ? initialItem()!.kind === "Developer tool"
      ? "developer-tools"
      : "getting-started"
    : (props.initialView ?? "overview");
  const [view, setView] = createSignal<View>(initialCatalogView());
  createEffect(() => showView(view()));
  onCleanup(() => showScreen(null));
  const [supportRequestsKey, setSupportRequestsKey] = createSignal(0);
  const [paletteOpen, setPaletteOpen] = createSignal(false);
  const [paletteTickets, setPaletteTickets] = createSignal<SupportTicketSummary[]>([]);
  const [paletteShortcut, setPaletteShortcut] = createSignal("Ctrl+K");
  // The search modal is mounted once in the browser (never during static rendering) and then
  // stays mounted: unmounting it while the view changes raced with React's DOM removal.
  const [paletteReady, setPaletteReady] = createSignal(false);
  onMount(() => {
    queueMicrotask(() => {
      setPaletteReady(true);
      if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) setPaletteShortcut("⌘K");
    });
  });
  const openPalette = () => { setActiveHeaderPanel(null); setPaletteOpen(true); };
  createCommandPaletteShortcut(openPalette);
  const [selectedPortalItem, setSelectedPortalItem] = createSignal<PortalItem | null>(initialItem() ?? null);
  const [showKeyModal, setShowKeyModal] = createSignal(false);
  // A product checkout sends the customer here with the amount to add. The address is read
  // after mount: the page is prerendered without it, and state that differs on the first
  // client render is never applied to the prerendered markup, leaving the window closed.
  const [requestedCheckoutAmount, setRequestedCheckoutAmount] = createSignal("");
  const [requestedContinueUrl, setRequestedContinueUrl] = createSignal<string | null>(null);
  const [showRechargeModal, setRechargeModal] = createSignal(false);
  const [showSupportModal, setSupportModal] = createSignal(false);
  // On somebody else's account, a window that needs a permission says so instead of opening.
  const refuseWithout = (permission: Parameters<typeof may>[0]) => {
    if (may(permission)) return false;
    setNotice({ kind: "warning", title: tr("You do not have permission to do this on this account. Ask its owner.") });
    return true;
  };
  const setShowRechargeModal = (open: boolean) => { if (!open || !refuseWithout("billing.view")) setRechargeModal(open); };
  const setShowSupportModal = (open: boolean) => { if (!open || !refuseWithout("support")) setSupportModal(open); };
  // Failed recharges settled by the next recharge (Recharges tab, failed-recharge reminder).
  const [rechargeRetryOf, setRechargeRetryOf] = createSignal<string[]>([]);
  // Billing documents view tabs: invoices, orders, recharges (?tab=orders|topups).
  const billingTabs = ["documents", "orders", "topups"] as const;
  const [billingTab, setBillingTab] = createSignal(Math.max(0, billingTabs.indexOf((typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("tab") || "") as typeof billingTabs[number])));
  const [rechargeStatusInvoice, setRechargeStatusInvoice] = createSignal<string | null>(null);
  const [rechargeReturnStatus, setRechargeReturnStatus] = createSignal<string | null>(null);
  const [rechargeReturnReason, setRechargeReturnReason] = createSignal<string | null>(null);
  const __notifications = useNotifications();
  // Feedback pops up as a toast; null (used when navigating) has nothing to clear.
  const setNotice = (next: Notice) => { if (next) __notifications.notify(next); };
  // Support requests are only fetched when the search opens.
  const loadPaletteTickets = () => {
    if (!may("support")) return;
    void dashAuth<{ tickets: SupportTicketSummary[] }>("/account/support/list", {})
      .then((result) => setPaletteTickets(result.tickets))
      .catch(() => setNotice({ kind: "error", title: tr("Unable to load your support requests"), subtitle: tr("Try again in a moment.") }));
  };
  const [profilePhoto, setProfilePhoto] = createSignal<string | null>(null);
  const [activeHeaderPanel, setActiveHeaderPanel] = createSignal<"create" | "support" | "notifications" | "account" | null>(null);
  const headerPanelRef = createRef<HTMLDivElement | null>(null);
  const quickActionsTriggerRef = createRef<HTMLButtonElement | null>(null);
  const notificationsTriggerRef = createRef<HTMLButtonElement | null>(null);
  const accountTriggerRef = createRef<HTMLButtonElement | null>(null);
  const [showBugReportModal, setShowBugReportModal] = createSignal(false);
  const [account, setAccount] = createSignal<DashAccount | null>(null);
  // The first render (also the static HTML) draws the desktop layout with the sidebar open, so
  // it does not jump from a rail to the open bar once the page is ready. Phones hide the bar until
  // then (dash-sidenav--pending in dash-refine.scss).
  const [sideNavMode, setSideNavMode] = createSignal<"auto" | "pinned">("pinned");
  const [compactSideNav, setCompactSideNav] = createSignal(false);
  const [sideNavReady, setSideNavReady] = createSignal(false);
  // Open state of the sidebar overlay / rail (what Carbon HeaderContainer kept before).
  const [isSideNavExpanded, setIsSideNavExpanded] = createSignal(false);
  const onClickSideNavExpand = () => setIsSideNavExpanded((value) => !value);
  onMount(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setIsSideNavExpanded(false); };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });

  onMount(() => {
    const media = window.matchMedia("(max-width: 65.99rem)");
    const syncMode = () => {
      const compact = media.matches;
      setCompactSideNav(compact);
      // The sidebar stays open on desktop, like the LXC dashboard, unless the customer chose the
      // compact rail.
      setSideNavMode(compact || window.localStorage.getItem(sideNavModeStorageKey) === "auto" ? "auto" : "pinned");
      setSideNavReady(true);
    };
    syncMode();
    media.addEventListener("change", syncMode);
    onCleanup(() => media.removeEventListener("change", syncMode));
  });

  const sideNavPinned = () => sideNavMode() === "pinned" && !compactSideNav();

  // The last choice wins between the profile and the kh_locale cookie shared with the website and
  // the VPS portal (rules in syncLanguage). At most one save per page load.
  let savedCookieLanguage = false;
  createEffect(on([() => account()?.profile.preferredLanguage, () => account()?.profile.preferredLanguageSource], () => {
    const profile = account()?.profile;
    // Account still loading: keep the language the page already uses (the cookie).
    if (!profile) return;
    const sync = syncLanguage({
      profileLanguage: profile.preferredLanguage,
      source: normalizeLanguageSource(profile.preferredLanguageSource),
      cookie: localeFromCookie(document.cookie),
      lastSynced: readSyncedLanguage(),
      // Another person's account: its language is not ours to change.
      impersonating: Boolean(account()?.impersonation || memberAccount()),
    });
    const locale = sync.locale;
    if (sync.save && !savedCookieLanguage) {
      savedCookieLanguage = true;
      void saveLanguage(locale, sync.save).catch(() => undefined);
    }
    if (sync.writeCookie) writeLocaleCookie(locale);
    if (sync.synced) writeSyncedLanguage(locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = isRtl(locale) ? "rtl" : "ltr";
    // Keep every dash surface in sync when the account preference changes.
    // The account panel and the shell use separate copy hooks, so the explicit
    // event is what causes the sidebar and page heading to re-render immediately.
    window.dispatchEvent(new CustomEvent("kmerhosting:language-change", { detail: locale }));
  }));
  // Keep the server and first client render identical; ProtectedDash
  // resolves the browser-only session immediately after hydration.
  const [accountLoading, setAccountLoading] = createSignal(true);
  const [apiKeyName, setApiKeyName] = createSignal("");
  const [apiKeyScopes, setApiKeyScopes] = createSignal<string[]>(defaultApiKeyScopes);
  const [apiKeyExpiration, setApiKeyExpiration] = createSignal("24h");
  const [apiKeyCustomMinutes, setApiKeyCustomMinutes] = createSignal("");
  const [apiKeyPreviewStart, setApiKeyPreviewStart] = createSignal<number | null>(null);
  const [apiKeyCustomConfirmed, setApiKeyCustomConfirmed] = createSignal(false);
  const [apiKeyAllowedIpv4, setApiKeyAllowedIpv4] = createSignal("");
  const [apiKeyCurrentIpv4, setApiKeyCurrentIpv4] = createSignal<string | null>(null);
  const [apiKeyCurrentIpv4Loading, setApiKeyCurrentIpv4Loading] = createSignal(false);
  const [apiKeyDangerAcknowledged, setApiKeyDangerAcknowledged] = createSignal(false);
  const [apiKeyUsageAccepted, setApiKeyUsageAccepted] = createSignal(false);
  const [createdApiKey, setCreatedApiKey] = createSignal<string | null>(null);
  const [apiKeySubmitting, setApiKeySubmitting] = createSignal(false);
  const [apiKeyModalNotice, setApiKeyModalNotice] = createSignal<Notice>(null);
  createNoticeToast(apiKeyModalNotice, () => setApiKeyModalNotice(null));
  const [apiKeyToRevoke, setApiKeyToRevoke] = createSignal<ApiKey | null>(null);
  const [billingDocuments, setBillingDocuments] = createSignal<BillingDocument[]>([]);
  const [affiliate, setAffiliate] = createSignal<AffiliateSummary | null>(null);
  const [affiliateLoading, setAffiliateLoading] = createSignal(false);
  const [affiliateProgram, setAffiliateProgram] = createSignal<AffiliateProgramSummary | null>(null);
  // Reseller partner status: undefined while loading, null when not a partner or not checked.
  const [partnerStatus, setPartnerStatus] = createSignal<PartnerStatus | null | undefined>(undefined);
  const [affiliateProgramLoading, setAffiliateProgramLoading] = createSignal(false);
  const [billingDocumentsLoading, setBillingDocumentsLoading] = createSignal(false);
  const [analysis, setAnalysis] = createSignal<AccountAnalysis | null>(null);
  const [analysisLoading, setAnalysisLoading] = createSignal(false);
  // Home charts: refreshed every 30 seconds while the home page is open and visible.
  const [liveUpdatedAt, setLiveUpdatedAt] = createSignal<Date | null>(null);
  const [liveRefreshing, setLiveRefreshing] = createSignal(false);
  const apiKeyIpv4Values = () => parseApiKeyIpv4Allowlist(apiKeyAllowedIpv4());
  const apiKeyIpv4Invalid = () => apiKeyIpv4Values().length > 20 || apiKeyIpv4Values().some((value) => !apiKeyIpv4Pattern.test(value));
  const apiKeyHasDangerousScopes = () => apiKeyScopes().some((scope) => dangerousApiKeyScopes.has(scope));
  const serviceRows = createServiceRows(() => (view() === "services" || view().startsWith("account-service:")) && Boolean(account()?.services.length));
  const servicesTitle = () => navigationGroups().flatMap((group) => group.items).find((item) => item.id === "services")?.label || tr("My services");
  const selectedAccountServiceId = () => accountServiceIdForView(view());
  const selectedAccountService = () => selectedAccountServiceId()
    ? account()?.services.find((item) => item.id === selectedAccountServiceId()) ?? null
    : null;
  const page = () => selectedAccountService()
    ? {
        title: selectedAccountService()!.name,
        description: [selectedAccountService()!.category, selectedAccountService()!.plan].filter(Boolean).join(", "),
      }
    : view() === "affiliate"
      ? { title: affiliateProgramCopy().title, description: affiliateProgram() ? affiliateProgramDescription(__dashCopy().locale, affiliateProgram()!.commissionRatePercent, affiliateProgram()!.recurringMonths) : "" }
    : view() === "referral"
      ? { title: referralCopy().title, description: affiliate() ? affiliateCopy().description.replace("{{rate}}", String(affiliate()!.commissionRatePercent)).replace("{{count}}", String(affiliate()!.commissionPurchaseLimit ?? 5)).replace("{{days}}", String(affiliate()!.validationDays)) : "" }
    : view() === "reseller"
      ? { title: resellerNames().title, description: resellerNames().description }
      : pageForView(view(), __dashCopy().copy, __dashCopy().locale) || pageForView("services", __dashCopy().copy, __dashCopy().locale)!;
  const navigationGroups = () => localizedNavigationGroups(__dashCopy().copy).map((group) => ({ ...group, items: group.items.map((item) => item.id === "offers" ? { ...item, label: tr("My offers") } : item.id === "referral" ? { ...item, label: referralCopy().navigation } : item.id === "reseller" ? { ...item, label: resellerNames().navigation } : item.id === "affiliate" ? { ...item, label: affiliateProgramCopy().navigation } : item).filter((item) => mayView(item.id) && (item.id !== "reseller" || resellerMenuVisible(partnerStatus() ?? null))) })).filter((group) => group.items.length);
  const unreadNotificationCount = () => Math.max(
    0,
    account()?.unreadNotificationCount ?? account()?.events.filter((event) => !event.readAt).length ?? 0,
  );
  const notificationBadgeLabel = () => unreadNotificationCount() > 99 ? "99+" : String(unreadNotificationCount());

  createEffect(on([activeHeaderPanel], () => {
    if (!activeHeaderPanel()) return;
    const isInHeaderPanel = (target: EventTarget | null) => target instanceof Node && (
      headerPanelRef.current?.contains(target)
      || quickActionsTriggerRef.current?.contains(target)
      || notificationsTriggerRef.current?.contains(target)
      || accountTriggerRef.current?.contains(target)
    );
    const closeOnOutsideInteraction = (event: PointerEvent | FocusEvent) => {
      if (!isInHeaderPanel(event.target)) setActiveHeaderPanel(null);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveHeaderPanel(null);
    };
    document.addEventListener("pointerdown", closeOnOutsideInteraction, true);
    document.addEventListener("focusin", closeOnOutsideInteraction, true);
    document.addEventListener("keydown", closeOnEscape);
    onCleanup(() => {
      document.removeEventListener("pointerdown", closeOnOutsideInteraction, true);
      document.removeEventListener("focusin", closeOnOutsideInteraction, true);
      document.removeEventListener("keydown", closeOnEscape);
    });
  }));

  // Pages open at their very top: the browser must not restore an old scroll position. A link to
  // a section (#id) still lands on that section, at its first line (see scroll-margin in
  // dash-refine.scss).
  onMount(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
  });
  // Every page change (menu, links, notifications) opens the new page at its very top.
  createEffect(on([view], () => {
    if (!window.location.hash) window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }));

  createEffect(on([() => (props.initialView ?? "overview")], () => {
    if ((props.initialView ?? "overview") !== "overview") return;
    const requested = new URLSearchParams(window.location.search).get("view");
    if (requested && notificationViews().has(requested) && mayView(requested)) setView(requested as View);
  }));

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    const amount = params.get("checkout_amount") || "";
    if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) return;
    // A checkout that needs less than the smallest recharge is prefilled with that minimum.
    setRequestedCheckoutAmount(Number(amount) < minRechargeUsd ? minRechargeUsd.toFixed(2) : amount);
    setRequestedContinueUrl(params.get("continue_url") || null);
    setShowRechargeModal(true);
  });

  // A link to a new support request: the form opens filled in, the customer sends it.
  const requestedSupport = typeof window === "undefined" ? null : supportPrefill(window.location.search);
  createEffect(on([() => Boolean(account())], ([signedIn]) => {
    if (!signedIn || !requestedSupport) return;
    window.history.replaceState(window.history.state, "", withoutSupportPrefill(window.location.href));
    setShowSupportModal(true);
  }));

  onMount(() => {
    const params = new URLSearchParams(window.location.search);
    // CamerPay may return the merchant reference under different names
    // depending on the payment method (card vs mobile money). Keep accepting
    // the canonical invoice id and the provider transaction UUID.
    const rawInvoiceId = params.get("topup") || params.get("invoice_id") || params.get("invoice") || params.get("reference") || params.get("transaction_uuid");
    // CamerPay can append "?status=failed" to a return URL that already has
    // query parameters, placing it inside the final parameter's value.
    const embeddedStatus = rawInvoiceId?.match(/[?&]status=(failed|cancelled|refunded|completed|pending|processing)(?:[&#]|$)/i)?.[1]?.toLowerCase();
    const invoiceId = rawInvoiceId?.split(/[?#]/, 1)[0] || null;
    const returnReason = params.get("failure_reason") || params.get("error_description") || params.get("message");
    const rawReturnStatus = params.get("status")?.toLowerCase() || embeddedStatus || null;
    const returnStatus = rawReturnStatus && ["failed", "cancelled", "refunded", "completed", "pending", "processing"].includes(rawReturnStatus)
      ? rawReturnStatus
      : returnReason ? "failed" : null;
    if (returnStatus) setRechargeReturnStatus(returnStatus);
    if (invoiceId || ["failed", "cancelled", "refunded"].includes(returnStatus || "")) setRechargeStatusInvoice(invoiceId || "latest");
    if (returnReason) setRechargeReturnReason(returnReason.slice(0, 500));
  });

  onMount(() => {
    let active = true;
    const loadSummary = () =>
      dashAuth<DashAccount>("/account/summary", {})
        .then((summary) => {
          if (active) setAccount(summary);
          if (summary.member) updateMemberPermissions(summary.member.permissions);
          // The website header shows the signed-in person, not the account they work on.
          if (memberAccount()) return;
          void currentSupabaseSession().then((session) => {
            syncDashAuthHintFromSession(session, {
              fullName: summary.profile.fullName,
              profilePhotoUrl: summary.profile.profilePhotoUrl,
              email: summary.profile.email,
              creditCents: summary.credit.balanceCents,
              creditUpdatedAt: summary.credit.updatedAt,
            });
          }).catch(() => undefined);
        })
        .catch((error) => {
          if (!active) return;
          setNotice({
            kind: "error",
            title: tr("Unable to load your account"),
            subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment."),
          });
        })
        .finally(() => {
          if (active) setAccountLoading(false);
        });

    const refreshVisibleSummary = () => {
      if (document.visibilityState === "visible") void loadSummary();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void loadSummary();
    };

    void loadSummary();
    const refreshTimer = window.setInterval(refreshVisibleSummary, 5 * 60_000);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    onCleanup(() => {
      active = false;
      window.clearInterval(refreshTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    });
  });

  onMount(() => {
    let active = true;
    let channel: ReturnType<typeof supabaseBrowser.channel> | null = null;

    void currentSupabaseSession().then(async (session) => {
      if (!active || !session?.user?.id) return;
      await supabaseBrowser.realtime.setAuth(session.access_token);
      channel = supabaseBrowser
        .channel(`user:${session.user.id}:notifications`, { config: { private: true } })
        .on(
          "broadcast",
          { event: "INSERT" },
          () => {
            void dashAuth<DashAccount>("/account/summary", {})
              .then((summary) => {
                if (active) setAccount(summary);
              })
              // Background refresh on a realtime event: the 5-minute poll and the next visit retry it.
              .catch(() => undefined);
          },
        )
        .subscribe();
    }).catch(() => undefined);

    onCleanup(() => {
      active = false;
      if (channel) void supabaseBrowser.removeChannel(channel);
    });
  });

  createEffect(on([view, () => __dashCopy().locale], () => {
    if (view() !== "affiliate") return;
    let active = true;
    setAffiliateProgramLoading(true);
    dashAuth<AffiliateProgramSummary>("/account/affiliate-program", {})
      .then((result) => { if (active) setAffiliateProgram(result); })
      .catch(() => {
        if (!active) return;
        setAffiliateProgram(null);
        setNotice({ kind: "error", title: affiliateProgramCopy().title });
      })
      .finally(() => { if (active) setAffiliateProgramLoading(false); });
    onCleanup(() => { active = false; });
  }));

  // The Reseller menu entry appears only for an approved or active reseller partner.
  const accountUserId = () => account()?.user.id;
  createEffect(on([() => accountUserId()], () => {
    if (!accountUserId() || memberAccount()) return;
    let active = true;
    loadPartnerStatus()
      .then((result) => { if (active) setPartnerStatus(result); })
      .catch(() => { if (active) setPartnerStatus(null); });
    onCleanup(() => { active = false; });
  }));

  createEffect(on([view, () => __dashCopy().locale], () => {
    if (view() !== "referral") return;
    let active = true;
    setAffiliateLoading(true);
    dashAuth<AffiliateSummary>("/account/referral", {})
      .then((result) => {
        if (!active) return;
        setAffiliate(result);
      })
      .catch(() => {
        if (!active) return;
        setAffiliate(null);
        setNotice({ kind: "error", title: referralCopy().loadError });
      })
      .finally(() => {
        if (active) setAffiliateLoading(false);
      });
    onCleanup(() => { active = false; });
  }));

  createEffect(on([view], () => {
    if (view() !== "billing-documents") return;
    let active = true;
    setBillingDocumentsLoading(true);
    dashAuth<{ documents: BillingDocument[] }>("/account/billing-documents", {})
      .then((result) => { if (active) setBillingDocuments(result.documents); })
      .catch((error) => {
        if (active) setNotice({ kind: "error", title: tr("Unable to load invoices and receipts"), subtitle: error instanceof Error ? error.message : tr("Try again in a moment.") });
      })
      .finally(() => { if (active) setBillingDocumentsLoading(false); });
    onCleanup(() => { active = false; });
  }));

  onMount(() => {
    const onBackOrForward = () => {
      const requested = new URLSearchParams(window.location.search).get("view");
      if (requested && notificationViews().has(requested) && mayView(requested)) setView(requested as View);
      else setView("overview");
    };
    window.addEventListener("popstate", onBackOrForward);
    onCleanup(() => window.removeEventListener("popstate", onBackOrForward));
  });

  createEffect(on([view], () => {
    if (!["analytics", "overview", "credit"].includes(view()) || !may("billing.view")) return;
    let active = true;
    setAnalysisLoading(true);
    dashAuth<AccountAnalysis>("/account/analysis", {})
      .then((result) => { if (active) { setAnalysis(result); setLiveUpdatedAt(new Date()); } })
      .catch((error) => {
        if (active) setNotice({ kind: "error", title: tr("Unable to load account analytics"), subtitle: error instanceof Error ? error.message : tr("Try again in a moment.") });
      })
      .finally(() => { if (active) setAnalysisLoading(false); });
    onCleanup(() => { active = false; });
  }));

  // Plain function (not useCallback): the React compiler memoizes it.
  const refreshLive = async () => {
    setLiveRefreshing(true);
    try {
      const [summary, result] = await Promise.all([
        dashAuth<DashAccount>("/account/summary", {}),
        may("billing.view") ? dashAuth<AccountAnalysis>("/account/analysis", {}) : null,
      ]);
      setAccount(summary);
      if (result) setAnalysis(result);
      setLiveUpdatedAt(new Date());
    } catch {
      // Background refresh: the next tick retries.
    } finally {
      setLiveRefreshing(false);
    }
  };
  const refreshLiveRef = createRef(refreshLive);
  createEffect(() => { refreshLiveRef.current = refreshLive; });

  createEffect(on([view], () => {
    if (view() !== "overview") return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshLiveRef.current();
    }, 30_000);
    const onVisible = () => { if (document.visibilityState === "visible") void refreshLiveRef.current(); };
    document.addEventListener("visibilitychange", onVisible);
    onCleanup(() => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); });
  }));

  // Opens what a notification points to and marks it read. Outside links open in a new tab
  // (the link itself does that); dash views switch in place. Support links remount
  // SupportRequests so it reads the ticket from the URL, even if the view is already open.
  const openNotificationTarget = (event: DashEvent) => {
    const target = notificationTarget(event, notificationViews());
    if (!target) return;
    if (!event.readAt) void markNotificationRead(event.id);
    if (target.kind === "external") return;
    setNotice(null);
    setActiveHeaderPanel(null);
    setSelectedPortalItem(null);
    window.history.pushState({}, "", target.url);
    if (target.view === "support-requests") setSupportRequestsKey((key) => key + 1);
    setView(target.view as View);
  };

  const navigateTo = (nextView: View) => {
    if (!mayView(nextView)) {
      setNotice({ kind: "warning", title: tr("You do not have permission to do this on this account. Ask its owner.") });
      return;
    }
    setNotice(null);
    setActiveHeaderPanel(null);
    setSelectedPortalItem(null);
    setView(nextView);
    if (!nextView.includes(":")) window.history.pushState({}, "", nextView === "overview" ? "/" : `/?view=${encodeURIComponent(nextView)}`);
  };

  // The page that manages one service, opened on that service.
  const openServiceTarget = async (target: ServiceTarget) => {
    if ("portal" in target) return openLxcPath(target.portal);
    navigateTo(target.view);
    if (target.select && mayView(target.view)) window.history.replaceState({}, "", `/?view=${target.view}&service=${encodeURIComponent(target.select)}`);
  };

  const openSupportTicket = (ticketId: string) => {
    setNotice(null);
    setActiveHeaderPanel(null);
    setSelectedPortalItem(null);
    window.history.pushState({}, "", `/?view=support-requests&ticket=${encodeURIComponent(ticketId)}`);
    setSupportRequestsKey((key) => key + 1);
    setView("support-requests");
  };

  const paletteItems = (): PaletteItem[] => [
    ...([
    { id: "action:support", group: "actions", label: ui().supportNewRequest, keywords: "help contact ticket aide", run: () => setShowSupportModal(true) },
    { id: "action:credit", group: "actions", label: ui().addCredit, keywords: "top up recharge payment balance crédit", run: () => setShowRechargeModal(true) },
    { id: "action:key", group: "actions", label: ui().createApiKey, keywords: "api token developer clé", run: () => { navigateTo("keys"); createKey(); } },
    ] satisfies PaletteItem[]).filter((item) => item.id === "action:support" ? may("support") : item.id === "action:credit" ? may("billing.view") : !memberAccount()),
    { id: "action:bug", group: "actions", label: ui().reportBug, keywords: "problem issue error", run: () => setShowBugReportModal(true) },
    { id: "action:theme", group: "actions", label: __dashTheme.isDark ? __dashCopy().copy.useLightTheme : __dashCopy().copy.useDarkTheme, keywords: "dark light theme mode sombre clair", run: __dashTheme.toggleTheme },
    ...(account()?.services ?? []).map((service): PaletteItem => ({
      id: `service:${service.id}`, group: "services", label: service.name,
      hint: [service.category, service.plan].filter(Boolean).join(" · "), keywords: service.status,
      run: () => navigateTo(accountServiceDetailView(service)),
    })),
    ...paletteTickets().map((ticket): PaletteItem => ({
      id: `ticket:${ticket.id}`, group: "support", label: ticket.subject,
      hint: `${ticket.reference} · ${supportStatusLabel(ui(), ticket.status)}`, keywords: ticket.reference,
      run: () => openSupportTicket(ticket.id),
    })),
    ...navigationGroups().flatMap((group) => group.items.map((item): PaletteItem => ({
      id: `page:${item.id}`, group: "pages", label: item.label, hint: group.label,
      run: () => navigateTo(item.id as View),
    }))),
  ];

  const openFreeHostingSetup = (planCode: string) => {
    setNotice(null);
    setActiveHeaderPanel(null);
    setSelectedPortalItem(null);
    setView("shared-hosting");
    const params = new URLSearchParams({ view: "shared-hosting", plan: planCode, months: "1", support: "unmanaged" });
    window.history.pushState({}, "", `/?${params.toString()}`);
  };

  const selectView = (nextView: View) => (event: MouseEvent) => {
    event.preventDefault();
    navigateTo(nextView);
  };

  const createApiKey = async () => {
    setApiKeyModalNotice(null);
    setApiKeySubmitting(true);
    try {
      const dangerousScopes = apiKeyScopes().filter((scope) => dangerousApiKeyScopes.has(scope));
      const result = await dashAuth<{ apiKey: ApiKey; secret: string }>("/account/api-keys/create", {
        name: apiKeyName(),
        scopes: apiKeyScopes(),
        expiration: apiKeyExpiration(),
        customExpirationMinutes: apiKeyCustomMinutes() ? Number(apiKeyCustomMinutes()) : undefined,
        confirmCustomExpiration: apiKeyExpiration() !== "custom" || apiKeyCustomConfirmed(),
        allowedIpv4: apiKeyIpv4Values(),
        dangerousScopeAcknowledgements: apiKeyDangerAcknowledged() ? dangerousScopes : [],
      });
      setAccount((current) => current ? { ...current, apiKeys: [result.apiKey, ...current.apiKeys] } : current);
      setCreatedApiKey(result.secret);
      setApiKeyName("");
      setApiKeyScopes(defaultApiKeyScopes);
      setApiKeyExpiration("24h");
      setApiKeyCustomMinutes("");
      setApiKeyCustomConfirmed(false);
      setApiKeyAllowedIpv4("");
      setApiKeyDangerAcknowledged(false);
      setApiKeyUsageAccepted(false);
    } catch (error) {
      setApiKeyModalNotice({
        kind: "error",
        title: tr("Unable to create the API key"),
        subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment."),
      });
    } finally {
      setApiKeySubmitting(false);
    }
  };

  const revokeApiKey = async (id: string) => {
    try {
      await dashAuth("/account/api-keys/revoke", { id });
      setAccount((current) => current ? {
        ...current,
        apiKeys: current.apiKeys.map((key) => key.id === id ? { ...key, revoked_at: new Date().toISOString() } : key),
      } : current);
      setNotice({ kind: "success", title: tr("API key revoked") });
    } catch (error) {
      setNotice({
        kind: "error",
        title: tr("Unable to revoke the API key"),
        subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment."),
      });
    }
  };

  const setApiKeyDisabled = async (id: string, disabled: boolean) => {
    try {
      const result = await dashAuth<{ disabledAt: string | null }>(`/account/api-keys/${disabled ? "disable" : "enable"}`, { id });
      setAccount((current) => current ? {
        ...current,
        apiKeys: current.apiKeys.map((key) => key.id === id ? { ...key, disabled_at: result.disabledAt } : key),
      } : current);
      setNotice({ kind: "success", title: disabled ? tr("API key disabled") : tr("API key enabled") });
    } catch (error) {
      setNotice({ kind: "error", title: disabled ? tr("Unable to disable the API key") : tr("Unable to enable the API key"), subtitle: error instanceof Error ? error.message : tr("Try again in a moment.") });
    }
  };

  const downloadBillingDocument = async (document: BillingDocument) => {
    try {
      const result = await dashDownload("/account/billing-documents/download", { documentId: document.id });
      const url = URL.createObjectURL(result.blob);
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = result.filename;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to download this document"), subtitle: error instanceof Error ? error.message : tr("Try again in a moment.") });
    }
  };

  const requestPasswordOtp = async () => {
    try {
      const { error } = await supabaseBrowser.auth.reauthenticate();
      if (error) throw error;
      setNotice({ kind: "info", title: tr("Verification code sent"), subtitle: tr("Check your account email for the Supabase reauthentication code.") });
      return true;
    } catch (error) {
      setNotice({
        kind: "error",
        title: tr("Unable to send the verification code"),
        subtitle: error instanceof Error ? error.message : tr("Try again in a moment."),
      });
      return false;
    }
  };

  const changePassword = async (code: string, newPassword: string) => {
    await assertSafePassword(newPassword, currentDashCopy().locale);
    const { error } = await supabaseBrowser.auth.updateUser({ password: newPassword, nonce: code.trim() });
    if (error) throw error;
    const { error: signOutError } = await supabaseBrowser.auth.signOut({ scope: "others" });
    if (signOutError) throw signOutError;
    setNotice({ kind: "success", title: tr("Password changed"), subtitle: tr("Your other sessions have been signed out.") });
  };

  const saveProfile = async (updates: Record<string, unknown>) => {
    const result = await dashAuth<{ profile: DashAccount["profile"] }>("/account/profile/update", updates);
    setAccount((current) => current ? { ...current, profile: result.profile } : current);
    setNotice({ kind: "success", title: tr("Account changes saved") });
  };

  // Saves the profile language with its source. The source is sent only once the backend reports
  // one, so the dash keeps working before that backend change is deployed.
  const saveLanguage = async (language: string, source: LanguageSource) => {
    const reportsSource = account()?.profile.preferredLanguageSource !== undefined;
    const result = await dashAuth<{ profile: DashAccount["profile"] }>("/account/profile/update", {
      preferred_language: language,
      ...(reportsSource ? { preferred_language_source: source } : {}),
    });
    setAccount((current) => current ? { ...current, profile: result.profile } : current);
  };

  // Choice made in the language suggestion card: switch at once, keep it for the website and the
  // dash (shared cookie) and save it to the profile as the customer's own choice.
  const chooseSuggestedLanguage = async (code: KmerLocale) => {
    writeLocaleCookie(code);
    document.documentElement.lang = code;
    document.documentElement.dir = isRtl(code) ? "rtl" : "ltr";
    window.dispatchEvent(new CustomEvent("kmerhosting:language-change", { detail: code }));
    try {
      await saveLanguage(code, "user");
    } catch (error) {
      setNotice({ kind: "error", title: tr("Unable to save changes."), subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment.") });
    }
  };

  const savePhoto = async (photo: string) => {
    const result = await dashAuth<{ profilePhotoUrl: string | null }>("/account/profile/photo", { dataUrl: photo });
    setProfilePhoto(result.profilePhotoUrl);
    setAccount((current) => current ? {
      ...current,
      profile: { ...current.profile, profilePhotoUrl: result.profilePhotoUrl },
    } : current);
    setNotice({ kind: "success", title: tr("Profile picture updated") });
  };

  const removePhoto = async () => {
    const result = await dashAuth<{ profilePhotoUrl: string | null }>("/account/profile/photo", { remove: true });
    setProfilePhoto(result.profilePhotoUrl);
    setAccount((current) => current ? {
      ...current,
      profile: { ...current.profile, profilePhotoUrl: result.profilePhotoUrl },
    } : current);
    setNotice({ kind: "success", title: tr("Profile picture removed") });
  };

  const openRecharge = (amountUsd: string, retryOf: string[]) => {
    setRequestedCheckoutAmount(amountUsd);
    setRechargeRetryOf(retryOf);
    setShowRechargeModal(true);
  };

  const createRechargeLink = async (amountUsd: string, gateway: RechargeGateway, continueUrl: string | null, paymentCountry: string | null, paymentCurrency: string | null, retryOf: string[] = []) => {
    const requestKey = `${Date.now()}-${crypto.randomUUID().replaceAll("-", "")}`;
    if (gateway === "stripe") {
      return dashAuth<{ payUrl: string; invoiceId: string; status: string }>("/account/stripe/topup", { amountUsd, requestKey, ...(continueUrl ? { continueUrl } : {}) });
    }
    return dashAuth<{ payUrl: string; invoiceId: string; transactionUuid: string | null; status: string; amountXaf: number }>(
      "/account/camerpay/initiate",
      { amountUsd, gateway, requestKey, ...(continueUrl ? { continueUrl } : {}), ...(retryOf.length ? { retryOf } : {}), ...(gateway === "notchpay" && paymentCountry && paymentCurrency ? { paymentCountry, paymentCurrency } : {}) },
    );
  };

  const closeRechargeStatus = () => {
    setRechargeStatusInvoice(null);
    setRechargeReturnStatus(null);
    setRechargeReturnReason(null);
    const url = new URL(window.location.href);
    ["topup", "invoice_id", "invoice", "reference", "transaction_uuid"].forEach((key) => url.searchParams.delete(key));
    url.searchParams.delete("status");
    url.searchParams.delete("sandbox");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    void dashAuth<DashAccount>("/account/summary", {}).then(setAccount).catch(() => setNotice({
      kind: "error",
      title: tr("Unable to refresh your balance"),
      subtitle: tr("Reload the page to see your latest balance."),
    }));
  };

  const markNotificationRead = async (id: string) => {
    try {
      const result = await dashAuth<{ id: string; readAt: string }>("/account/notifications/mark-read", { id });
      setAccount((current) => {
        if (!current) return current;
        const wasUnread = current.events.some((event) => event.id === id && !event.readAt);
        const currentUnread = current.unreadNotificationCount ?? current.events.filter((event) => !event.readAt).length;
        return {
          ...current,
          unreadNotificationCount: Math.max(0, currentUnread - (wasUnread ? 1 : 0)),
          events: current.events.map((event) => event.id === id
            ? { ...event, readAt: event.readAt || result.readAt }
            : event),
        };
      });
    } catch (error) {
      setNotice({
        kind: "error",
        title: tr("Unable to update notification"),
        subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment."),
      });
    }
  };

  const markAllNotificationsRead = async () => {
    try {
      const result = await dashAuth<{ readAt: string }>("/account/notifications/mark-all-read", {});
      setAccount((current) => current ? {
        ...current,
        unreadNotificationCount: 0,
        events: current.events.map((event) => ({ ...event, readAt: event.readAt || result.readAt })),
      } : current);
      setNotice({ kind: "success", title: tr("Notifications marked as read") });
    } catch (error) {
      setNotice({
        kind: "error",
        title: tr("Unable to update notifications"),
        subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment."),
      });
    }
  };

  const deleteNotification = async (id: string) => {
    try {
      await dashAuth("/account/notifications/delete", { id });
      setAccount((current) => {
        if (!current) return current;
        const wasUnread = current.events.some((event) => event.id === id && !event.readAt);
        const currentUnread = current.unreadNotificationCount ?? current.events.filter((event) => !event.readAt).length;
        return {
          ...current,
          unreadNotificationCount: Math.max(0, currentUnread - (wasUnread ? 1 : 0)),
          events: current.events.filter((event) => event.id !== id),
        };
      });
    } catch (error) {
      setNotice({
        kind: "error",
        title: tr("Unable to delete notification"),
        subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment."),
      });
    }
  };

  const deleteNotifications = async (ids: string[]) => {
    try {
      const result = await dashAuth<{ deletedIds: string[] }>("/account/notifications/delete-many", { ids });
      const deletedIds = new Set(result.deletedIds);
      setAccount((current) => {
        if (!current) return current;
        const deletedUnread = current.events.filter((event) => deletedIds.has(event.id) && !event.readAt).length;
        const currentUnread = current.unreadNotificationCount ?? current.events.filter((event) => !event.readAt).length;
        return {
          ...current,
          unreadNotificationCount: Math.max(0, currentUnread - deletedUnread),
          events: current.events.filter((event) => !deletedIds.has(event.id)),
        };
      });
      setNotice({
        kind: "success",
        title: `${result.deletedIds.length} notification${result.deletedIds.length === 1 ? "" : "s"} deleted`,
      });
      return true;
    } catch (error) {
      setNotice({
        kind: "error",
        title: tr("Unable to delete selected notifications"),
        subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment."),
      });
      return false;
    }
  };

  // Accounts of other people this person works on, and invitations waiting for an answer.
  const [teamOverview, setTeamOverview] = createSignal<TeamOverview | null>(null);
  const loadTeamOverview = () => {
    if (hasDashImpersonationSession()) return;
    // Nothing is shown without it; the Team page and the next visit ask again.
    void dashTeam<TeamOverview>("/overview").then(setTeamOverview).catch(() => undefined);
  };
  onMount(() => {
    loadTeamOverview();
    const ended = takeEndedAccount();
    if (ended) setNotice({ kind: "warning", title: tr("Your access to the account of {name} has ended", { name: ended }) });
  });
  // A link or a notification can ask for a view that this account does not give.
  createEffect(() => { if (!mayView(view())) setView("overview"); });

  const logOut = async () => {
    await clearDashSession().catch(() => undefined);
    router.push("/login/");
  };

  const stopImpersonation = async () => {
    await dashAuth("/auth/impersonate/stop", {}).catch(() => undefined);
    clearImpersonationSession();
    window.open(adminUrl, "_blank", "noopener,noreferrer");
  };

  const openCatalogItem = (id: string) => {
    const item = services.find((candidate) => candidate.id === id);
    if (!item) return;
    setSelectedPortalItem(item);
  };

  // Free offer waiting on the account (a contest prize such as the Grok Bot Meetup winners; not
  // the promo code banner): shown until the customer closes it, once per browser session (a
  // reload shows it again), and kept as a banner on the overview until it is claimed, revoked
  // (free_grants_for_user leaves revoked grants out) or past its claim deadline.
  const grantClosedKey = (id: string) => `kh-free-grant-closed:${id}`;
  const [grantId, setGrantId] = createSignal<string | null>(null);
  const openGrant = createMemo(() => account()?.freeGrants?.find((grant) => grant.id === grantId() && !grant.claimed) || null);
  const [grantModalOpen, setGrantModalOpen] = createSignal(false);
  const [grantBusy, setGrantBusy] = createSignal(false);
  const waitingGrant = createMemo(() => (account()?.impersonation ? null : waitingFreeGrant(account()?.freeGrants)));
  const grantWindowDue = () => Boolean(waitingGrant() && !window.sessionStorage.getItem(grantClosedKey(waitingGrant()!.id)));
  createEffect(on([() => account()?.freeGrants, () => account()?.impersonation], () => {
    if (account()?.impersonation) return;
    const grant = waitingFreeGrant(account()?.freeGrants);
    if (!grant || !grantWindowDue()) return;
    setGrantId(grant.id);
    setGrantModalOpen(true);
  }));
  const closeGrantModal = () => {
    if (grantId()) window.sessionStorage.setItem(grantClosedKey(grantId()!), "1");
    setGrantModalOpen(false);
  };
  const claimOffer = async (offer: { product: string; planCode: string; freeMonths: number }) => {
    if (offer.product === "shared") {
      setGrantModalOpen(false);
      window.location.assign(`/shared-hosting/?plan=${encodeURIComponent(offer.planCode)}&months=${offer.freeMonths}&support=unmanaged&free=1&order=1`);
      return;
    }
    setGrantBusy(true);
    try {
      const result = await dashAuth<{ authorizeUrl: string }>("/sso/launch", {
        product: "lxc",
        returnPath: `/deploy?plan=${encodeURIComponent(offer.planCode)}&free=1`,
      });
      window.location.assign(result.authorizeUrl);
    } catch (error) {
      setGrantBusy(false);
      setNotice({
        kind: "error",
        title: tr("Unable to open this service"),
        subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment."),
      });
    }
  };

  const claimGrant = async () => {
    const grant = openGrant() ?? waitingGrant();
    if (grant) await claimOffer(grant);
  };

  // Opens a page of the LXC portal (VPS Server and Database Hosting) with single sign-on.
  const openLxcPath = async (returnPath: string, sameTab = false) => {
    try {
      const result = await dashAuth<{ authorizeUrl: string }>("/sso/launch", { product: "lxc", returnPath });
      if (sameTab) window.location.assign(result.authorizeUrl);
      else openLink({ url: result.authorizeUrl });
    } catch (error) {
      setNotice({
        kind: "error",
        title: tr("Unable to open this service"),
        subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment."),
      });
    }
  };

  const launchService = async (service: PortalItem) => {
    if (service.id === "domains") {
      navigateTo("domains");
      return;
    }
    if (service.id === "email") {
      navigateTo("email-hosting");
      return;
    }
    if (service.id === "reseller-hosting") {
      navigateTo("reseller-hosting");
      return;
    }
    if (service.id === "database-hosting" || service.id === "ssl-certificates") {
      navigateTo(service.id);
      return;
    }
    if (service.id.startsWith("shared-") || service.id === "free-hosting") {
      navigateTo("shared-hosting");
      return;
    }

    const product = service.id === "domains"
      ? "domain"
      : service.id === "email"
        ? "emails"
        : service.id === "lxc"
          ? "lxc"
          : service.id.startsWith("shared-") || service.id === "free-hosting"
              ? "hosting"
              : null;

    if (!product) {
      if (service.url.startsWith("mailto:")) window.location.href = service.url;
      else window.open(service.url, "_blank", "noopener,noreferrer");
      return;
    }

    try {
      const returnPath = product === "lxc"
        ? "/dashboard"
        : service.id === "shared-directadmin"
          ? "/?panel=directadmin&category=standard"
          : service.id === "shared-cpanel"
            ? "/?panel=cpanel&category=wordpress"
            : service.id === "free-hosting"
              ? "/?category=free"
              : "/dash";
      const result = await dashAuth<{ authorizeUrl: string }>("/sso/launch", { product, returnPath });
      openLink({ url: result.authorizeUrl });
    } catch (error) {
      setNotice({
        kind: "error",
        title: tr("Unable to open this service"),
        subtitle: error instanceof DashAuthError ? error.message : tr("Try again in a moment."),
      });
    }
  };

  const createKey = () => {
    setCreatedApiKey(null);
    setApiKeyModalNotice(null);
    setApiKeySubmitting(false);
    setApiKeyName("");
    setApiKeyScopes(defaultApiKeyScopes);
    setApiKeyExpiration("24h");
    setApiKeyPreviewStart(Date.now());
    setApiKeyCustomMinutes("");
    setApiKeyCustomConfirmed(false);
    setApiKeyAllowedIpv4("");
    setApiKeyDangerAcknowledged(false);
    setApiKeyUsageAccepted(false);
    setApiKeyCurrentIpv4(null);
    setShowKeyModal(true);
    setApiKeyCurrentIpv4Loading(true);
    void dashAuth<{ clientIpv4: string | null }>("/account/api-key-context", {})
      .then(({ clientIpv4 }) => {
        setApiKeyCurrentIpv4(clientIpv4);
        if (clientIpv4) setApiKeyAllowedIpv4((current) => current.trim() ? current : clientIpv4);
      })
      .catch(() => {
        // IP detection is a convenience; it must never prevent key creation.
        setApiKeyCurrentIpv4(null);
      })
      .finally(() => setApiKeyCurrentIpv4Loading(false));
  };

  return (
    <div class="portal-shell">
      {memberAccount() ? null : <PromoBanner locale={__dashCopy().locale} surface="dash" offers={account()?.profile.notificationPreferences.marketingOffers !== false} onTopUp={() => setShowRechargeModal(true)} />}
      <Show when={account() && !memberAccount()}>
        <LanguageSuggestionCard
          locale={__dashCopy().locale as KmerLocale}
          userChose={account()?.profile.preferredLanguageSource === "user" || Boolean(account()?.impersonation)}
          onChoose={chooseSuggestedLanguage}
        />
      </Show>
      {/* The header and sidebar are rendered directly (not through Carbon HeaderContainer's render
          prop, which remounts them on every render and sent the sidebar back to its top). */}
            <Header aria-label={tr("KmerHosting Dashboard")}>
              <SkipToContent data-kh-track="dash_app.skip_to_content" href="#main-content" />
              <HeaderMenuButton data-kh-track="menu.toggle"
                aria-label={sideNavPinned() ? ui().sideNavUseAuto : isSideNavExpanded() ? tr("Close navigation") : tr("Open navigation")}
                aria-expanded={sideNavPinned() || isSideNavExpanded()}
                aria-controls="dash-side-nav"
                isActive={sideNavPinned() || isSideNavExpanded()}
                onClick={sideNavPinned() ? undefined : onClickSideNavExpand}
              />
              <BrandHeaderName isDark={__dashTheme.isDark} />
              <HeaderGlobalBar>
                {may("billing.spend") ? <Button data-kh-track="header.create"
                  size="sm"
                  kind="primary"
                  renderIcon={Add}
                  class="portal-create-action"
                  aria-expanded={activeHeaderPanel() === "create"}
                  onClick={() => setActiveHeaderPanel((current) => current === "create" ? null : "create")}
                  aria-label={tr("Create")}
                >
                  <span class="portal-create-action__label">{tr("Create")}</span>
                </Button> : null}
                <HeaderGlobalAction data-kh-track="header.search"
                  class="portal-search-action"
                  aria-label={`${ui().searchDashboard} (${paletteShortcut()})`}
                  tooltipAlignment="end"
                  onClick={openPalette}
                >
                  <SearchIcon size={20} />
                </HeaderGlobalAction>
                <HeaderGlobalAction data-kh-track="header.theme"
                  class="portal-theme-action"
                  aria-label={__dashTheme.isDark ? __dashCopy().copy.useLightTheme : __dashCopy().copy.useDarkTheme}
                  tooltipAlignment="end"
                  onClick={__dashTheme.toggleTheme}
                >
                  {__dashTheme.isDark ? <Light size={20} /> : <Asleep size={20} />}
                </HeaderGlobalAction>
                <HeaderGlobalAction data-kh-track="header.support"
                  ref={(element) => { quickActionsTriggerRef.current = element; }}
                  aria-label={tr("Quick actions")}
                  aria-expanded={activeHeaderPanel() === "support"}
                  tooltipAlignment="end"
                  onClick={() => setActiveHeaderPanel((current) => current === "support" ? null : "support")}
                >
                  <Help size={20} />
                </HeaderGlobalAction>
                {memberAccount() ? null : <HeaderGlobalAction data-kh-track="header.notifications"
                  ref={(element) => { notificationsTriggerRef.current = element; }}
                  class="portal-notification-action"
                  aria-label={unreadNotificationCount() > 0 ? `Notifications, ${unreadNotificationCount()} unread` : tr("Notifications")}
                  aria-expanded={activeHeaderPanel() === "notifications"}
                  tooltipAlignment="end"
                  onClick={() => setActiveHeaderPanel((current) => current === "notifications" ? null : "notifications")}
                >
                  <Notification size={20} />
                  {unreadNotificationCount() > 0 ? (
                    <span class="portal-notification-badge" aria-hidden="true">{notificationBadgeLabel()}</span>
                  ) : null}
                </HeaderGlobalAction>}
                <HeaderGlobalAction data-kh-track="header.account"
                  ref={(element) => { accountTriggerRef.current = element; }}
                  aria-label={tr("Account menu")}
                  aria-expanded={activeHeaderPanel() === "account"}
                  tooltipAlignment="end"
                  onClick={() => setActiveHeaderPanel((current) => current === "account" ? null : "account")}
                >
                  <ProfileAvatar src={profilePhoto() || account()?.profile.profilePhotoUrl || null} name={account()?.member?.fullName || account()?.profile.fullName} email={account()?.member?.email || account()?.profile.email} size={32} />
                </HeaderGlobalAction>
              </HeaderGlobalBar>
            </Header>

            <HeaderPanel
              ref={(element) => { headerPanelRef.current = element; }}
              class={`portal-header-panel portal-header-panel--${activeHeaderPanel() || "closed"}`}
              expanded={activeHeaderPanel() !== null}
              aria-label={activeHeaderPanel() === "create" ? tr("Create") : activeHeaderPanel() === "notifications" ? tr("Notifications") : activeHeaderPanel() === "support" ? tr("Quick actions") : tr("Account menu")}
              // Header panels (quick actions, notifications, account) close when the pointer leaves them.
              // HeaderPanel forwards extra props to its element, but its types omit mouse events.
              {...({ onMouseLeave: () => setActiveHeaderPanel(null) } as Record<string, unknown>)}
            >
              {activeHeaderPanel() === "create" ? (
                <CreatePanel
                  onClose={() => setActiveHeaderPanel(null)}
                  onPick={(target) => {
                    setActiveHeaderPanel(null);
                    if (target.kind === "lxc") { void openLxcPath(target.path); return; }
                    navigateTo(target.view);
                    if (target.order) {
                      window.history.replaceState({}, "", `/?view=${encodeURIComponent(target.view)}&order=1`);
                      window.dispatchEvent(new Event("kmerhosting:order-intent"));
                    }
                  }}
                />
              ) : activeHeaderPanel() === "support" ? (
                <SupportPanel
                  onClose={() => setActiveHeaderPanel(null)}
                  onContact={() => { setActiveHeaderPanel(null); setShowSupportModal(true); }}
                  onReportBug={() => { setActiveHeaderPanel(null); setShowBugReportModal(true); }}
                />
              ) : activeHeaderPanel() === "notifications" ? (
                <NotificationsPanel
                  events={account()?.events ?? []}
                  onClose={() => setActiveHeaderPanel(null)}
                  onMarkRead={markNotificationRead}
                  onMarkAllRead={markAllNotificationsRead}
                  onDelete={deleteNotification}
                  onViewAll={() => { setView("notifications"); setActiveHeaderPanel(null); }}
                  onOpenTarget={openNotificationTarget}
                />
              ) : activeHeaderPanel() === "account" ? (
                <AccountPanel
                  account={account()}
                  profilePhoto={profilePhoto()}
                  accounts={teamOverview()?.accounts ?? []}
                  onClose={() => setActiveHeaderPanel(null)}
                  labels={Object.fromEntries(navigationGroups().flatMap((group) => group.items).map((item) => [item.id, item.label]))}
                  onNavigate={navigateTo}
                  onLogOut={logOut}
                />
              ) : null}
            </HeaderPanel>

            <SideNav
              id="dash-side-nav"
              isRail
              expanded={sideNavPinned() || isSideNavExpanded()}
              isChildOfHeader
              aria-label={tr("KmerHosting Dashboard navigation")}
              class={`dash-carbon-sidenav${sideNavReady() ? "" : " dash-sidenav--pending"}`}
              onOverlayClick={isSideNavExpanded() ? onClickSideNavExpand : undefined}
              addMouseListeners={compactSideNav()}
              addFocusListeners={compactSideNav()}
            >
              {!compactSideNav() ? (
                // Open / close button at the top left of the sidebar, with the panel icon used by
                // Claude and ChatGPT. The rail no longer opens on hover: this button decides.
                <div class="dash-sidenav-toggle">
                  <button data-kh-track="menu.close"
                    type="button"
                    class="dash-sidenav-toggle__btn"
                    aria-expanded={sideNavPinned()}
                    aria-label={sideNavPinned() ? tr("Close navigation") : tr("Open navigation")}
                    title={sideNavPinned() ? tr("Close navigation") : tr("Open navigation")}
                    onClick={() => {
                      const nextMode = sideNavMode() === "pinned" ? "auto" : "pinned";
                      setSideNavMode(nextMode);
                      window.localStorage.setItem(sideNavModeStorageKey, nextMode);
                      if (isSideNavExpanded()) onClickSideNavExpand();
                    }}
                  >
                    <OpenPanelLeft size={20} aria-hidden="true" />
                  </button>
                </div>
              ) : null}
              <SideNavItems>
                {navigationGroups().map((group, index) => (
                  <>
                    {index > 0 ? <SideNavDivider /> : null}
                    {!compactSideNav() && !sideNavPinned() && !isSideNavExpanded() ? (
                      // Collapsed rail: the group icon opens the group's first page, since a menu
                      // there would only open a list that the rail hides.
                      <SideNavLink data-kh-track={menuKey(group.items[0].id)}
                        renderIcon={group.icon}
                        href={group.items[0].id === "overview" ? "/" : `/?view=${group.items[0].id}`}
                        title={group.label}
                        isActive={group.items.some((item) => item.id === view())}
                        onClick={(event: MouseEvent) => selectView(group.items[0].id)(event)}
                      >
                        {group.label}
                      </SideNavLink>
                    ) : (
                    <SideNavMenu data-kh-track={menuKey(group.key, "menu.group")} title={group.label} renderIcon={group.icon} defaultExpanded isActive={group.items.some((item) => item.id === view())}>
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        return (
                          <SideNavMenuItem data-kh-track={menuKey(item.id)}
                            href={item.id === "overview" ? "/" : `/?view=${item.id}`}
                            isActive={view() === item.id}
                            aria-current={view() === item.id ? "page" : undefined}
                            onClick={(event: MouseEvent) => {
                              selectView(item.id)(event);
                              if (compactSideNav() && isSideNavExpanded()) onClickSideNavExpand();
                            }}
                          >
                            <span class="dash-sidenav-item">
                              {item.iconSrc ? (
                                <img class={`dash-sidenav-item__image${item.mono ? " dash-sidenav-item__image--mono" : ""}`} src={item.iconSrc} alt="" width="16" height="16" />
                              ) : Icon ? (
                                <Icon class="dash-sidenav-item__icon" size={16} aria-hidden="true" />
                              ) : null}
                              <span>{item.label}</span>
                              {item.soon ? <span class="dash-sidenav-item__soon">{tr("Soon")}</span> : null}
                            </span>
                          </SideNavMenuItem>
                        );
                      })}
                      {group.key === "support" ? (
                        <SideNavMenuItem data-kh-track="menu.status_page" href="https://status.kmerhosting.com" target="_blank" rel="noreferrer">
                          <span class="dash-sidenav-item">
                            <Activity class="dash-sidenav-item__icon" size={16} aria-hidden="true" />
                            <span>{tr("System status")}</span>
                            <Launch class="dash-sidenav-item__icon" size={16} aria-hidden="true" />
                          </span>
                        </SideNavMenuItem>
                      ) : null}
                    </SideNavMenu>
                    )}
                  </>
                ))}
              </SideNavItems>
            </SideNav>



      <Content id="main-content" class="portal-content">
        {account()?.impersonation ? (
          <div class="portal-impersonation">
            <InlineNotification
              class="portal-impersonation-banner"
              kind="warning"
              lowContrast
              hideCloseButton
              title={ui().administratorImpersonation}
              subtitle={ui().impersonationExpires.replace("{{date}}", new Date(account()!.impersonation!.expiresAt).toLocaleString())}
            />
            <Button data-kh-notrack kind="ghost" size="sm" onClick={() => void stopImpersonation()}>{ui().stopImpersonation}</Button>
          </div>
        ) : null}
        <Show when={memberAccount()}>
          <div class="portal-impersonation">
            <InlineNotification
              class="portal-impersonation-banner"
              kind="info"
              lowContrast
              hideCloseButton
              title={tr("You are working on the account of {name}", { name: memberAccount()!.name || memberAccount()!.email })}
              subtitle={tr("Your role: {role}. Your changes are recorded in the activity of this account.", { role: roleLabel(roleOf(memberAccount()!.permissions)) })}
            />
            <Button data-kh-notrack kind="ghost" size="sm" onClick={closeMemberAccount}>{tr("Back to my account")}</Button>
          </div>
        </Show>

        <PageHeading
          view={view()}
          page={page()}
          onCreateKey={createKey}
          onAddCredit={() => setShowRechargeModal(true)}
          onSeeAllFeatures={() => navigateTo("pricing")}
        />

        {account() && may("billing.view") && ["overview", "renewals", "credit", "services"].includes(view()) ? (
          <RenewalCreditBanner
            creditMicros={account()!.credit.balanceMicros}
            onTopUp={(amount) => {
              setRequestedCheckoutAmount(Number(amount) < minRechargeUsd ? minRechargeUsd.toFixed(2) : amount);
              setShowRechargeModal(true);
            }}
          />
        ) : null}

        {["overview", "team"].includes(view()) && !memberAccount() ? <TeamInvitations overview={teamOverview()} onAnswered={loadTeamOverview} /> : null}
        {account() && view() === "overview" && !memberAccount() ? <PartnerAgreementBanner /> : null}
        {account() && view() === "overview" && !account()!.impersonation && !memberAccount() ? <ReviewInviteCard /> : null}
        {view() === "overview" && !account()?.impersonation ? <PrivacyCard /> : null}
        {view() === "overview" && waitingGrant() ? <FreeGrantBanner grant={waitingGrant()!} busy={grantBusy()} onClaim={() => void claimGrant()} /> : null}

        <Keyed by={view()}><div class="portal-view">
          {view() === "overview" && (
            accountLoading()
              ? <OverviewSkeleton />
              : <Overview
                  firstName={account()?.member ? account()!.member!.fullName.split(" ")[0] : greetingName(account()?.profile)}
                  onNavigate={navigateTo}
                  onOrder={() => navigateTo("getting-started")}
                  onRecharge={() => setShowRechargeModal(true)}
                  creditCents={account()?.credit.balanceCents ?? 0}
                  events={account()?.events ?? []}
                  accountServices={account()?.services ?? []}
                  analysis={analysis()}
                  analysisLoading={analysisLoading()}
                  liveUpdatedAt={liveUpdatedAt()}
                  liveRefreshing={liveRefreshing()}
                  onRefreshLive={() => void refreshLive()}
                />
          )}
          {view() === "services" && (accountLoading()
            ? <ServiceBoxesSkeleton count={6} />
            : account()?.services.length
              ? <MyServices title={servicesTitle()} items={account()!.services} rows={serviceRows} onManage={(item) => navigateTo(accountServiceDetailView(item))} />
              : <NoServices onOrder={mayView("getting-started") ? () => navigateTo("getting-started") : undefined} />
          )}
          {view() === "lxc-services" && (
            <LxcServicesWorkspace
              items={account()?.services ?? []}
              loading={accountLoading()}
              onOpen={openLxcPath}
              onPricing={() => navigateTo("pricing-lxc")}
            />
          )}
          {view() === "domains" && <DomainsWorkspace onSupport={() => setShowSupportModal(true)} />}
          {view() === "email-hosting" && <EmailHostingWorkspace />}
          {view() === "shared-hosting" && <><SharedHostingWorkspace />{memberAccount() ? null : <NotificationEmailsPanel />}</>}
          {hostingStackForView(view()) ? <SharedHostingWorkspace stack={hostingStackForView(view())} /> : null}
          {view() === "instant-deploy" && <InstantDeployView />}
          {view() === "free-vps" && <FreeVpsView onOpen={openLxcPath} services={account()?.services || []} loading={accountLoading()} waitlisted={account()?.freeVpsWaitlisted} invitedUntil={account()?.freeVpsInvitedUntil} requested={account()?.freeVpsRequest} />}
          {view() === "database-hosting" && <DatabaseHostingView onOpen={openLxcPath} />}
          {view() === "custom-plan" && <CustomPlanView onOpen={openLxcPath} onAsk={() => setShowSupportModal(true)} />}
          {view() === "ip-addresses" && <IpAddressesView onOpenLxc={openLxcPath} onOrder={() => navigateTo("lxc-services")} />}
          {view() === "ssl-certificates" && <SslCertificatesView onOpenLxc={openLxcPath} onNavigateDomains={() => navigateTo("domains")} />}
          {view() === "reseller-hosting" && <ResellerHostingWorkspace onSupport={() => setShowSupportModal(true)} />}
          {(view() === "free-hosting" || view() === "pricing-free-hosting") && <FreeHostingQuickStart onSetup={openFreeHostingSetup} onManage={(id) => void openServiceTarget({ view: "shared-hosting", select: id })} onPlans={() => navigateTo("pricing-shared")} onSupport={() => setShowSupportModal(true)} />}
          {view().startsWith("pricing") && view() !== "pricing-free-hosting" && (
            <PricingWorkspace
              scope={pricingScopeForView(view())}
              locale={__dashCopy().locale}
              onBrowseServices={() => navigateTo("getting-started")}
              onOpenCatalogItem={openCatalogItem}
            />
          )}
          {view().startsWith("account-service:") && (accountLoading()
            ? <WorkspaceSkeleton tabs={0} />
            : selectedAccountService() ? (
              <>
                <PageBreadcrumb trail={[
                  { label: servicesTitle(), href: "/?view=services", onClick: () => navigateTo("services") },
                  { label: serviceTitle(selectedAccountService()!) },
                ]} />
                <ServicePage item={selectedAccountService()!} rows={serviceRows} canOpen={(target) => "portal" in target || mayView(target.view)} onOpen={openServiceTarget} />
              </>
            ) : (
              <InlineNotification kind="error" lowContrast hideCloseButton title={ui().noAttachedServices} subtitle={ui().noServicesYetDescription} />
            )
          )}
          {view() === "getting-started" && <GettingStarted account={account()} loading={accountLoading()} accountId={account()?.user.id || "anonymous"} onOpen={launchService} onNavigate={navigateTo} onRecharge={() => setShowRechargeModal(true)} />}
          {view() === "renewals" && <Renewals />}
          {view() === "support-requests" && <Keyed by={supportRequestsKey()}><SupportRequests services={account()?.services ?? []} onNew={() => setShowSupportModal(true)} /></Keyed>}
          {view() === "offers" && <OffersView busy={grantBusy()} onClaim={(offer) => void claimOffer(offer)} />}
          {view() === "referral" && <ReferralView data={affiliate()} loading={affiliateLoading()} copy={referralCopy()} locale={__dashCopy().locale} />}
          {view() === "reseller" && <ResellerProgram locale={__dashCopy().locale} status={partnerStatus()} onStatus={setPartnerStatus} onAddFunds={() => setShowRechargeModal(true)} />}
          {view() === "affiliate" && <AffiliateProgramView data={affiliateProgram()} loading={affiliateProgramLoading()} locale={__dashCopy().locale} />}
          {view() === "billing-documents" && (
            <Tabs selectedIndex={billingTab()} onChange={({ selectedIndex }) => {
              setBillingTab(selectedIndex);
              const url = new URL(window.location.href);
              if (selectedIndex) url.searchParams.set("tab", billingTabs[selectedIndex]); else url.searchParams.delete("tab");
              window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
            }}>
              <TabList aria-label={ui().invoicesReceipts} contained={false} class="hosting-manage__tabs">
                <Tab data-kh-track="billing.invoices">{tr("Invoices")}</Tab>
                <Tab data-kh-track="billing.orders">{tr("Orders")}</Tab>
                <Tab data-kh-track="billing.recharges">{tr("Recharges")}</Tab>
              </TabList>
              <TabPanels>
                <TabPanel class="hosting-manage__panel">
                  {memberAccount() ? null : <RefundRequests />}
                  <BillingDocuments
                    documents={billingDocuments()}
                    loading={billingDocumentsLoading()}
                    onDownload={downloadBillingDocument}
                  />
                </TabPanel>
                <TabPanel class="hosting-manage__panel">{billingTab() === 1 ? <OrdersPanel /> : null}</TabPanel>
                <TabPanel class="hosting-manage__panel">{billingTab() === 2 ? <TopupsPanel onRetry={openRecharge} refresh={showRechargeModal() ? 0 : 1} /> : null}</TabPanel>
              </TabPanels>
            </Tabs>
          )}
          {view() === "custom-services" && <ManagedHosting />}
          {view() === "team" && <TeamView overview={teamOverview()} onOverview={loadTeamOverview} />}
          {view() === "developer-tools" && <DeveloperToolsCatalog items={developerTools} onInfo={setSelectedPortalItem} onOpen={launchService} />}
          {view() === "notifications" && (
            <NotificationsView
              events={account()?.events ?? []}
              onMarkRead={markNotificationRead}
              onMarkAllRead={markAllNotificationsRead}
              onDelete={deleteNotification}
              onDeleteMany={deleteNotifications}
              onOpenTarget={openNotificationTarget}
            />
          )}
          {view() === "credit" && (accountLoading() ? <CreditSkeleton /> : (
            <Credit
              cents={account()?.credit.balanceCents ?? 0}
              updatedAt={account()?.credit.updatedAt ?? null}
              analysis={analysis()}
              onRequest={() => setShowRechargeModal(true)}
              onNavigate={navigateTo}
            />
          ))}
          {view() === "keys" && <ApiKeys apiKeys={account()?.apiKeys ?? []} loading={accountLoading()} onCreate={createKey} onRevoke={(id) => setApiKeyToRevoke(account()?.apiKeys.find((key) => key.id === id) || null)} onSetDisabled={setApiKeyDisabled} />}
          {accountTabForView(view()) !== undefined && (
            <AccountSettings
              initialTab={accountTabForView(view())}
              account={account()}
              loading={accountLoading()}
              profilePhoto={profilePhoto()}
              onPhotoSave={savePhoto}
              onPhotoRemove={removePhoto}
              onSaveProfile={saveProfile}
              onContactSupport={() => setShowSupportModal(true)}
              onRequestPasswordOtp={requestPasswordOtp}
              onChangePassword={changePassword}
            />
          )}
          {view() === "analytics" && <AccountAnalytics analysis={analysis()} loading={analysisLoading()} />}
        </div></Keyed>
      </Content>

      <PortalItemModal item={selectedPortalItem()} onClose={() => setSelectedPortalItem(null)} onOpen={launchService} />
      <SupportRequestModal prefill={requestedSupport} services={account()?.services ?? []} open={showSupportModal()} onClose={() => setShowSupportModal(false)} />
      <FreeGrantModal grant={openGrant()} open={grantModalOpen()} busy={grantBusy()} onClaim={() => void claimGrant()} onClose={closeGrantModal} />
      <BugReportModal open={showBugReportModal()} onClose={() => setShowBugReportModal(false)} />
      {paletteReady() ? <CommandPalette open={paletteOpen()} items={paletteItems()} onClose={() => setPaletteOpen(false)} onOpened={loadPaletteTickets} /> : null}
      <Keyed by={`${requestedCheckoutAmount()}|${rechargeRetryOf().join(",")}`}><RechargeModal open={showRechargeModal()} onClose={() => { setShowRechargeModal(false); if (rechargeRetryOf().length) { setRechargeRetryOf([]); setRequestedCheckoutAmount(""); } }} onCreateLink={createRechargeLink} initialAmount={requestedCheckoutAmount()} continueUrl={requestedContinueUrl()} retryOf={rechargeRetryOf()} onSupport={() => { setShowRechargeModal(false); setShowSupportModal(true); }} /></Keyed>
      <FailedTopupsReminder ready={Boolean(account()) && !memberAccount()} otherWindow={grantWindowDue} onPayNow={openRecharge} onDetails={() => { setBillingTab(2); navigateTo("billing-documents"); window.history.replaceState({}, "", "/?view=billing-documents&tab=topups"); }} />
      <RechargeStatusModal open={Boolean(rechargeStatusInvoice())} invoiceId={rechargeStatusInvoice()} returnStatus={rechargeReturnStatus()} returnReason={rechargeReturnReason()} onClose={closeRechargeStatus} />

      <ComposedModal data-kh-notrack open={showKeyModal()} onClose={() => setShowKeyModal(false)} size="sm">
        <ModalHeader
          title={createdApiKey() ? ui().copyApiKey : ui().createApiKey}
          label={ui().centralAccount}
          closeModal={() => setShowKeyModal(false)}
        />
        <ModalBody>
          {createdApiKey() ? (
            <>
              <p>{ui().copyNow}</p>
              <div class="modal-field"><TextInput id="created-api-key" labelText={tr("API key")} value={createdApiKey()!} readOnly /></div>
            </>
          ) : (
            <>
              <p>{ui().chooseAccess}</p>
              <div class="modal-field">
                <TextInput id="api-key-name" labelText={ui().keyName} placeholder={ui().monitoringIntegration} value={apiKeyName()} onChange={(event) => setApiKeyName(event.target.value)} />
              </div>
              <fieldset class="modal-field">
                <legend>{ui().apiAccess}</legend>
                {apiKeyScopeOptions.map(([scope, label]) => (
                  <Checkbox data-kh-notrack
                    id={`api-key-scope-${scope.replaceAll(":", "-")}`}
                    labelText={tr(label)}
                    checked={apiKeyScopes().includes(scope)}
                    onChange={(_event, { checked }) => setApiKeyScopes((current) => {
                      return checked
                        ? current.includes(scope) ? current : [...current, scope]
                        : current.filter((item) => item !== scope);
                    })}
                  />
                ))}
              </fieldset>
              <div class="modal-field">
                <Select data-kh-notrack id="api-key-expiration" labelText={ui().keyExpiration} value={apiKeyExpiration()} onChange={(event) => { setApiKeyExpiration(event.target.value); setApiKeyCustomConfirmed(false); }}>
                  {apiKeyExpirationOptions.map(([value, label]) => <SelectItem value={value} text={tr(label)} />)}
                </Select>
                {apiKeyExpiration() === "custom" ? (
                  <>
                    <TextInput id="api-key-custom-expiration" labelText={ui().customLifetime} value={apiKeyCustomMinutes()} onChange={(event) => setApiKeyCustomMinutes(event.target.value.replace(/[^0-9]/g, ""))} />
                    <InlineNotification kind="warning" lowContrast hideCloseButton title={ui().confirmCustomExpiry} subtitle={tr("{v0} {v1}. You must recreate it if the integration still needs access.", { v0: ui().keyWillExpire, v1: apiKeyExpiryPreview(apiKeyExpiration(), apiKeyCustomMinutes(), apiKeyPreviewStart()) })} />
                    <Checkbox data-kh-notrack id="api-key-custom-expiry-confirm" labelText={ui().understandExpiry} checked={apiKeyCustomConfirmed()} onChange={(_event, data) => setApiKeyCustomConfirmed(Boolean(data.checked))} />
                  </>
                ) : <p class="table-secondary">{ui().keyWillExpire} {apiKeyExpiryPreview(apiKeyExpiration(), apiKeyCustomMinutes(), apiKeyPreviewStart())}.</p>}
              </div>
              <div class="modal-field">
                <TextArea id="api-key-allowed-ipv4" labelText={ui().allowedIpv4} helperText={ui().allowedIpv4Help} value={apiKeyAllowedIpv4()} onChange={(event) => setApiKeyAllowedIpv4(event.target.value)} />
                {apiKeyCurrentIpv4Loading() ? <SectionSkeleton lines={1} /> : apiKeyCurrentIpv4() ? <p class="table-secondary">{ui().currentIpv4Help.replace("{{ip}}", apiKeyCurrentIpv4())}</p> : <p class="table-secondary">{ui().noIpv4}</p>}
                {apiKeyIpv4Invalid() ? <InlineNotification kind="error" lowContrast hideCloseButton title={ui().invalidIpv4} subtitle={ui().invalidIpv4Help} /> : null}
              </div>
              {apiKeyHasDangerousScopes() ? (
                <InlineNotification kind="warning" lowContrast hideCloseButton title={ui().dangerousAccess} subtitle={ui().dangerousAccessHelp} />
              ) : null}
              {apiKeyHasDangerousScopes() ? (
                <Checkbox data-kh-notrack id="api-key-danger-confirm" labelText={ui().understandDangerous} checked={apiKeyDangerAcknowledged()} onChange={(_event, data) => setApiKeyDangerAcknowledged(Boolean(data.checked))} />
              ) : null}
              <Checkbox data-kh-notrack id="api-key-usage-confirm" labelText={ui().acceptApiUsage} checked={apiKeyUsageAccepted()} onChange={(_event, data) => setApiKeyUsageAccepted(Boolean(data.checked))} />
            </>
          )}
        </ModalBody>
        <ModalFooter>
          <Button data-kh-notrack kind="secondary" disabled={apiKeySubmitting()} onClick={() => setShowKeyModal(false)}>{createdApiKey() ? ui().done : ui().cancel}</Button>
          {!createdApiKey() ? <Button data-kh-track="dash_app.create_key" onClick={() => void createApiKey()} disabled={apiKeySubmitting() || !apiKeyUsageAccepted() || !apiKeyName().trim() || !apiKeyScopes().length || apiKeyIpv4Invalid() || (apiKeyExpiration() === "custom" && !apiKeyCustomConfirmed()) || (apiKeyHasDangerousScopes() && (!apiKeyIpv4Values().length || !apiKeyDangerAcknowledged()))}>{apiKeySubmitting() ? ui().creating : ui().createKey}</Button> : null}
        </ModalFooter>
      </ComposedModal>

      <ComposedModal data-kh-notrack open={Boolean(apiKeyToRevoke())} onClose={() => setApiKeyToRevoke(null)} size="sm" danger>
        <ModalHeader title={ui().revokeApiKey} label={ui().permanentAction} closeModal={() => setApiKeyToRevoke(null)} />
        <ModalBody>
          <p>{apiKeyToRevoke() ? ui().revokeApiKeyQuestion.replace("{{name}}", apiKeyToRevoke()!.name) : ""}</p>
        </ModalBody>
        <ModalFooter>
          <Button data-kh-notrack kind="secondary" onClick={() => setApiKeyToRevoke(null)}>{ui().cancel}</Button>
          <Button data-kh-notrack kind="danger" onClick={() => {
            if (!apiKeyToRevoke()) return;
            const id = apiKeyToRevoke()!.id;
            setApiKeyToRevoke(null);
            void revokeApiKey(id);
          }}>{ui().revokeKey}</Button>
        </ModalFooter>
      </ComposedModal>
    </div>
  );
}

function PanelClose(props: { onClose: () => void }) {
  const __dashCopy = currentDashCopy;
  return <Button data-kh-track="panel_close.close" kind="ghost" size="sm" renderIcon={Close} onClick={props.onClose}>{__dashCopy().copy.strings.close}</Button>;
}

type CreateTarget = { kind: "view"; view: View; order: boolean } | { kind: "lxc"; path: string };
type CreateItem = { label: string; note: string; target: CreateTarget; iconSrc?: string; mono?: boolean; icon?: typeof Add };

// Header "Create" menu: every service a customer can order, each opening its order form directly.
function CreatePanel(props: { onClose: () => void; onPick: (target: CreateTarget) => void }) {
  const view = (id: View, order = true): CreateTarget => ({ kind: "view", view: id, order });
  const groups: Array<{ label: string; items: CreateItem[] }> = [
    { label: tr("Web Hosting"), items: [
      { label: tr("Shared Hosting (cPanel)"), note: tr("Websites with cPanel"), iconSrc: "/service-logos/cpanel.svg", target: view("shared-cpanel") },
      { label: tr("Shared Hosting (DirectAdmin)"), note: tr("Websites with DirectAdmin"), iconSrc: "/service-logos/directadmin.svg", target: view("shared-directadmin") },
      { label: tr("WordPress Hosting"), note: tr("Ready for WordPress"), iconSrc: "/service-logos/wordpress.svg", mono: true, target: view("wordpress-hosting") },
      { label: tr("PHP Hosting"), note: tr("PHP sites and apps"), iconSrc: "/developer-tools/php.svg", target: view("php-hosting") },
      { label: tr("Node.js Hosting"), note: tr("Node.js apps"), iconSrc: "/service-logos/nodejs.svg", target: view("nodejs-hosting") },
      { label: tr("Python Hosting"), note: tr("Python apps"), iconSrc: "/developer-tools/python.svg", target: view("python-hosting") },
      { label: tr("Laravel Hosting"), note: tr("Laravel apps"), iconSrc: "/service-logos/laravel.svg", target: view("laravel-hosting") },
      { label: tr("Reseller Hosting"), note: tr("Host your own clients"), iconSrc: "/service-logos/directadmin.svg", target: view("reseller-hosting") },
      { label: tr("Free Shared Hosting"), note: tr("Free indefinitely"), icon: Gift, target: view("free-hosting", false) },
    ] },
    { label: tr("Servers and databases"), items: [
      { label: tr("VPS Server"), note: tr("Linux server with root access"), icon: Development, target: { kind: "lxc", path: "/deploy" } },
      { label: tr("Free VPS Server"), note: tr("Free indefinitely"), icon: Gift, target: { kind: "lxc", path: "/dashboard/free-vps" } },
      { label: tr("Database"), note: tr("PostgreSQL, MariaDB, MongoDB, Redis, SQLite"), icon: DataBase, target: { kind: "lxc", path: "/dashboard/databases/new" } },
    ] },
    { label: tr("Domains and Email"), items: [
      { label: tr("Domain"), note: tr("Register or transfer a domain"), icon: Earth, target: view("domains") },
      { label: tr("Email Hosting"), note: tr("Professional email on your domain"), icon: Email, target: view("email-hosting") },
    ] },
  ];
  return (
    <div class="header-panel-content create-panel">
      <div class="header-panel-heading"><h2>{tr("Create")}</h2><PanelClose onClose={props.onClose} /></div>
      {groups.map((group) => (
        <section class="create-panel__group" aria-label={group.label}>
          <h3 class="create-panel__group-label">{group.label}</h3>
          {group.items.map((item) => {
            const Icon = item.icon;
            return (
              <button data-kh-track={menuKey(item.target.kind === "view" ? item.target.view : item.target.path, "create_panel")} type="button" class="create-panel__item" onClick={() => props.onPick(item.target)}>
                <span class="create-panel__icon" aria-hidden="true">
                  {item.iconSrc ? <Image src={item.iconSrc} alt="" width={20} height={20} class={item.mono ? "create-panel__logo--mono" : undefined} /> : Icon ? <Icon size={20} /> : null}
                </span>
                <span class="create-panel__text"><strong>{item.label}</strong><span>{item.note}</span></span>
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function SupportPanel(props: { onClose: () => void; onContact: () => void; onReportBug: () => void }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const reportBugLabel = () => typeof ui().reportBug === "string" && ui().reportBug.trim() ? ui().reportBug : tr("Report a bug");
  const actions = () => [
    { label: ui().openWebsite, key: "website", href: "https://kmerhosting.com", icon: Earth },
    { label: ui().viewSitemap, key: "sitemap", href: "https://kmerhosting.com/sitemap", icon: MapIcon },
    { label: ui().openDocs, key: "docs", href: "https://kmerhosting.com/docs", icon: DocumentIcon },
    { label: ui().openStatus, key: "status", href: "https://status.kmerhosting.com", icon: Activity },
  ] as const;

  return (
    <div class="header-panel-content">
      <div class="header-panel-heading"><h2>{ui().quickActions}</h2><PanelClose onClose={props.onClose} /></div>
      <div class="support-quick-actions">
        <Button data-kh-track="support_panel.contact_support" kind="ghost" class="quick-action" onClick={props.onContact}>
          <Chat size={32} class="quick-action__icon" aria-hidden="true" />
          <span class="support-quick-action__label">{ui().contactSupport}</span>
        </Button>
        {actions().map(({ key, label, href, icon: Icon }) => (
          <Button data-kh-track={menuKey(key, "support_panel")} kind="ghost" class="quick-action" href={href} target="_blank" rel="noreferrer">
            <Icon size={32} class="quick-action__icon" aria-hidden="true" />
            <span class="support-quick-action__label">{label}</span>
          </Button>
        ))}
        <Button data-kh-track="support_panel.on_report_bug" kind="ghost" class="quick-action" onClick={props.onReportBug}>
          <Bug size={32} class="quick-action__icon" aria-hidden="true" />
          <span class="support-quick-action__label">{reportBugLabel()}</span>
        </Button>
      </div>
    </div>
  );
}

function NotificationsPanel(props: {
  events: DashAccount["events"];
  onClose: () => void;
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onViewAll: () => void;
  onOpenTarget: (event: DashEvent) => void;
}) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const unread = () => props.events.filter((event) => !event.readAt).length;
  return (
    <div class="header-panel-content">
      <div class="header-panel-heading">
        <div><h2>{ui().notifications}</h2><span>{unread() ? `${unread()} ${ui().unread}` : ui().upToDate}</span></div>
        <div class="header-panel-heading__actions"><Button data-kh-track="notifications_panel.mark_all_read" kind="ghost" size="sm" disabled={!unread()} onClick={() => void props.onMarkAllRead()}>{ui().markAllRead}</Button><PanelClose onClose={props.onClose} /></div>
      </div>
      <StructuredListWrapper isCondensed aria-label={ui().recentNotifications}>
        <StructuredListBody>
          {props.events.length ? props.events.slice(0, 8).map((event) => (
            <StructuredListRow>
                <StructuredListCell>
                  <strong>{event.title}</strong>
                  <span class="header-panel-secondary">{event.message}</span>
                  <span class="header-panel-secondary">{new Date(event.occurredAt).toLocaleDateString()}</span>
                  {eventNeedsRecharge(event) ? <CreditRechargeLink /> : null}
                  <NotificationTargetLink event={event} onOpen={props.onOpenTarget} />
                </StructuredListCell>
              <StructuredListCell>
                <div class="notification-row-actions">
                  {!event.readAt ? <Button data-kh-track="notifications_panel.mark_read" kind="ghost" size="sm" hasIconOnly renderIcon={Checkmark} iconDescription={ui().markRead} tooltipPosition="left" onClick={() => void props.onMarkRead(event.id)} /> : null}
                  <Button data-kh-track="notifications_panel.delete" kind="danger--ghost" size="sm" hasIconOnly renderIcon={TrashCan} iconDescription={ui().delete} tooltipPosition="left" onClick={() => void props.onDelete(event.id)} />
                </div>
              </StructuredListCell>
            </StructuredListRow>
          )) : (
            <StructuredListRow>
              <StructuredListCell>{ui().noRecentNotifications}</StructuredListCell>
              <StructuredListCell>—</StructuredListCell>
            </StructuredListRow>
          )}
        </StructuredListBody>
      </StructuredListWrapper>
      <div class="header-panel-footer">
        <Button data-kh-track="notifications_panel.view_all_notifications" kind="ghost" size="sm" onClick={props.onViewAll}>{ui().viewAllNotifications}</Button>
      </div>
    </div>
  );
}


function ReferralView(props: { data: AffiliateSummary | null; loading: boolean; copy: ReturnType<typeof affiliateDashCopy> & ReturnType<typeof referralNamesCopy>; locale: KmerLocale }) {
  const __notifications = useNotifications();
  const copyLink = async () => {
    if (!props.data?.referralLink) return;
    await navigator.clipboard.writeText(props.data.referralLink);
    __notifications.notify({ kind: "success", title: tr("Link copied"), subtitle: props.data.referralLink });
  };
  
  const statusLabel = (status: string) => status === "approved" ? props.copy.approved : status === "paid" ? props.copy.paid : status === "pending" ? props.copy.pending : status === "reversed" ? props.copy.reversed : status;
  const fr = () => props.locale === "fr";
  const purchaseLimit = () => props.data!.commissionPurchaseLimit ?? 5;
  const steps = () => [
    {
      icon: Share,
      title: tr("Share your link"),
      text: tr("Send your link to friends, clients or your audience."),
    },
    {
      icon: Wallet,
      title: fr() ? `Ils reçoivent ${props.data!.welcomeCreditUsd} USD` : tr("They get {v0} USD", { v0: props.data!.welcomeCreditUsd }),
      text: fr()
        ? `Après leur premier achat payant éligible, ils reçoivent ${props.data!.welcomeCreditUsd} USD de crédit KmerHosting. Ce n’est pas une réduction sur la première commande.`
        : tr("After their first eligible paid purchase, they receive {v0} USD in KmerHosting credit. It is not a discount on the first order.", { v0: props.data!.welcomeCreditUsd }),
    },
    {
      icon: Money,
      title: fr() ? `Vous gagnez ${props.data!.commissionRatePercent} %` : tr("You earn {v0}%", { v0: props.data!.commissionRatePercent }),
      text: fr()
        ? `Sur les ${purchaseLimit()} premiers achats éligibles de chaque filleul. Les commissions sont validées pendant ${props.data!.validationDays} jours avant d’être disponibles.`
        : tr("On the first {v0} eligible purchases of each referral. Commissions are validated for {v1} days before they become available.", { v0: purchaseLimit(), v1: props.data!.validationDays }),
    },
  ];
  const kpis = () => [
    { label: props.copy.referrals, value: String(props.data!.referrals.length) },
    { label: props.copy.pending, value: currencyFromMicros(props.data!.totals.pendingMicros) },
    { label: props.copy.approved, value: props.data!.approvedUsd != null ? usdAmount(props.data!.approvedUsd) : currencyFromMicros(props.data!.totals.approvedMicros) },
    ...(props.data!.lockedUsd != null ? [{ label: props.copy.locked, value: usdAmount(props.data!.lockedUsd) }] : []),
    { label: props.copy.paid, value: props.data!.paidUsd != null ? usdAmount(props.data!.paidUsd) : currencyFromMicros(props.data!.totals.paidMicros) },
    { label: props.copy.totalEarned, value: currencyFromMicros(props.data!.totals.earnedMicros) },
  ];
  return <>{(props.loading || !props.data) ? (<AffiliateSkeleton />) : (<div class="affiliate-page">
    <Layer withBackground class="affiliate-hero">
      <div class="affiliate-hero__text">
        <p class="affiliate-hero__eyebrow">{props.copy.referralLink}</p>
        <h2>{fr() ? `Gagnez ${props.data.commissionRatePercent} % sur les ${purchaseLimit()} premiers achats de chaque filleul` : tr("Earn {v0}% on the first {v1} purchases of each referral", { v0: props.data.commissionRatePercent, v1: purchaseLimit() })}</h2>
        <p>{fr() ? `Vos filleuls reçoivent aussi ${props.data.welcomeCreditUsd} USD de crédit de bienvenue.` : tr("Your referrals also get {v0} USD of welcome credit.", { v0: props.data.welcomeCreditUsd })}</p>
      </div>
      <div class="affiliate-hero__link">
        <div class="affiliate-hero__link-row">
          <TextInput id="affiliate-link" labelText={props.copy.yourReferralLink} value={props.data.referralLink} readOnly />
          <Button data-kh-track="referral.copy_link" renderIcon={Copy} onClick={() => void copyLink()}>{props.copy.copyLink}</Button>
        </div>
        <p class="affiliate-hero__code">{`Code: ${props.data.referralCode}`}</p>
      </div>
    </Layer>

    <div class="affiliate-kpis">
      {kpis().map((kpi) => (
        <Tile class="affiliate-kpi">
          <span>{kpi.label}</span>
          <strong>{kpi.value}</strong>
        </Tile>
      ))}
    </div>

    <section class="affiliate-steps" aria-label={tr("How it works")}>
      <h3>{tr("How it works")}</h3>
      <ol>
        {steps().map((step, index) => (
          <li>
            <Tile class="affiliate-step">
              <span class="affiliate-step__number" aria-hidden="true">{index + 1}</span>
              <step.icon size={24} aria-hidden="true" />
              <h4>{step.title}</h4>
              <p>{step.text}</p>
            </Tile>
          </li>
        ))}
      </ol>
    </section>

    <Layer withBackground class="dash-section affiliate-activity">
      <TableContainer title={props.copy.commissionActivity} description={props.copy.commissionDescription}>
      <div class="table-actions"><CommissionsCsvButton rows={props.data.commissions} filename="kmerhosting-referral-commissions.csv" /></div>
      <Table size="lg"><TableHead><TableRow><TableHeader>{props.copy.date}</TableHeader><TableHeader>{props.copy.product}</TableHeader><TableHeader>{props.copy.sale}</TableHeader><TableHeader>{props.copy.commission}</TableHeader><TableHeader>{props.copy.status}</TableHeader></TableRow></TableHead>
      <TableBody>{props.data.commissions.map((item)=><TableRow><TableCell>{new Date(item.earned_at).toLocaleDateString(props.locale)}</TableCell><TableCell>{item.source_product}</TableCell><TableCell>{currencyFromMicros(item.gross_usd_micros)}</TableCell><TableCell>{currencyFromMicros(item.commission_usd_micros)}</TableCell><TableCell><Tag class="kh-dot" size="sm" type={item.status==="approved"||item.status==="paid"?"green":item.status==="pending"?"blue":"gray"}>{statusLabel(item.status)}</Tag></TableCell></TableRow>)}</TableBody></Table>
      </TableContainer>
      <p class="affiliate-activity__note"><strong>{props.copy.monthlySummary}.</strong> {props.copy.monthlySummaryDescription}</p>
    </Layer>
    <AffiliatePayouts locale={props.locale} program="referral" />
  </div>)}</>;
}

function affiliateProgramNames(locale: KmerLocale) {
  return localizeCopy({ title: "Affiliate program", navigation: "Affiliate" }, locale);
}

const AFFILIATE_APPLY_URL = "https://kmerhosting.com/affiliates/apply";

function AffiliateProgramView(props: { data: AffiliateProgramSummary | null; loading: boolean; locale: KmerLocale }) {
  return (
    <Show when={!props.loading && props.data} fallback={<SkeletonPlaceholder class="aff-skeleton" />}>
      <AffiliateProgramBody data={props.data!} locale={props.locale} />
    </Show>
  );
}

function AffiliateProgramBody(props: { data: AffiliateProgramSummary; locale: KmerLocale }) {
  const __notifications = useNotifications();
  const fr = () => props.locale === "fr";
  const copyLink = async () => {
    if (!props.data!.link) return;
    await navigator.clipboard.writeText(props.data!.link);
    __notifications.notify({ kind: "success", title: tr("Link copied"), subtitle: props.data!.link });
  };
  const pending = () => props.data.status === "pending";
  const rate = () => props.data!.commissionRatePercent;
  const months = () => props.data!.recurringMonths;
  const kpis = () => [
    { label: tr("customers referred"), value: String(props.data!.referrals.length) },
    { label: tr("pending"), value: currencyFromMicros(props.data!.totals.pendingMicros) },
    { label: tr("approved"), value: currencyFromMicros(props.data!.totals.approvedMicros) },
    { label: tr("total earned"), value: currencyFromMicros(props.data!.totals.earnedMicros) },
  ];
  const statusLabel = (status: string) => ({ pending: tr("pending"), approved: tr("approved"), paid: tr("paid"), reversed: tr("reversed") } as Record<string, string>)[status] || status;
  return (
    <Show when={props.data.status !== "none" && !pending()} fallback={
      <div class="affiliate-page">
        <section class="aff-intro">
          <span class="aff-intro__icon" aria-hidden="true">{pending() ? <Time size={24} /> : <Partnership size={24} />}</span>
          <h2>{pending()
            ? tr("Your application is under review")
            : tr("Earn {rate}% on every purchase and renewal for {months} months", { rate: rate(), months: months() })}</h2>
          <p>{pending()
            ? tr("We answer within 5 business days. Once approved, your affiliate link appears here.")
            : tr("The affiliate program is for creators, bloggers and communities who recommend KmerHosting to an audience. It is separate from the referral program, which is open to every customer.")}</p>
          <Show when={!pending()}>
            <Button data-kh-track="affiliate_program_body.apply_now" href={AFFILIATE_APPLY_URL} target="_blank" rel="noreferrer" renderIcon={Launch}>{tr("Apply now")}</Button>
          </Show>
        </section>
        <Show when={!pending()}>
          <ol class="aff-steps">
            <For each={[
              { title: tr("Join the affiliate program"), text: tr("We answer within 5 business days. Once approved, your affiliate link appears here.") },
              { title: tr("Share your link"), text: tr("Send your link to friends, clients or your audience.") },
              { title: tr("Payouts"), text: tr("Your approved commissions are paid out on request from $50.") },
            ]}>{(step, index) => (
              <li><span aria-hidden="true">{index() + 1}</span><h3>{step.title}</h3><p>{step.text}</p></li>
            )}</For>
          </ol>
        </Show>
      </div>
    }>
<div class="affiliate-page aff-page">
    <section class="aff-hero">
      <div class="aff-hero__text">
        <Show when={props.data.status === "suspended"}><Tag class="kh-dot" type="red">{tr("Suspended")}</Tag></Show>
        <h2>{tr("{rate}% of what your customers pay in their first {months} months", { rate: rate(), months: months() })}</h2>
        <p>{props.data.status === "suspended"
          ? tr("Your affiliate account is suspended: no new commissions are created. Contact us to learn more.")
          : tr("For {months} months from the day a customer signs up with your link, you earn {rate}% of every purchase and every renewal they pay, whatever the length of the plan they choose (1 month, 1 year or more). Commissions are validated for {days} days, then paid out on request.", { months: months(), rate: rate(), days: props.data.validationDays })}</p>
      </div>
      <Show when={props.data.link}>
        <div class="affiliate-hero__link-row aff-hero__link">
          <TextInput id="affiliate-program-link" labelText={tr("Your affiliate link")} value={props.data.link || ""} readOnly />
          <Button data-kh-track="affiliate_program_body.copy_link" renderIcon={Copy} onClick={() => void copyLink()}>{tr("Copy link")}</Button>
        </div>
        <p class="affiliate-hero__code">{`Code: ${props.data.code}`}</p>
      </Show>
    </section>
    <div class="affiliate-kpis">
      {kpis().map((kpi) => (
        <Tile class="affiliate-kpi"><span>{kpi.label}</span><strong>{kpi.value}</strong></Tile>
      ))}
    </div>
    {props.data.link && <AffiliateLinks link={props.data.link} stats={props.data.bySub || []} />}
    <Layer withBackground class="dash-section affiliate-activity">
      <TableContainer title={tr("Commissions")} description={tr("One row per eligible customer payment.")}>
        <div class="table-actions"><CommissionsCsvButton rows={props.data.commissions} filename="kmerhosting-affiliate-commissions.csv" /></div>
        <Table size="lg">
          <TableHead><TableRow>
            <TableHeader>{tr("Date")}</TableHeader><TableHeader>{tr("Product")}</TableHeader><TableHeader>{tr("Sale")}</TableHeader><TableHeader>{tr("Commission")}</TableHeader><TableHeader>{tr("Status")}</TableHeader>
          </TableRow></TableHead>
          <TableBody>{props.data.commissions.map((item) => <TableRow><TableCell>{new Date(item.earned_at).toLocaleDateString(props.locale)}</TableCell><TableCell>{item.source_product}</TableCell><TableCell>{currencyFromMicros(item.gross_usd_micros)}</TableCell><TableCell>{currencyFromMicros(item.commission_usd_micros)}</TableCell><TableCell><Tag class="kh-dot" size="sm" type={["approved", "paid"].includes(item.status) ? "green" : item.status === "pending" ? "blue" : "gray"}>{statusLabel(item.status)}</Tag></TableCell></TableRow>)}</TableBody>
        </Table>
      </TableContainer>
    </Layer>
    <AffiliatePayouts locale={props.locale} program="affiliate" />
  </div>
    </Show>
  );
}

// Same blocks as the loaded page; every block shares the same left and right edges.
function AffiliateSkeleton() {
  return (
    <div class="affiliate-page" aria-busy="true">
      <Layer withBackground class="affiliate-hero">
        <div class="affiliate-hero__text"><SkeletonText width="30%" /><SkeletonText heading width="85%" /><SkeletonText width="60%" /></div>
        <div class="affiliate-hero__link-skeleton"><SkeletonPlaceholder /><ButtonSkeleton /></div>
      </Layer>
      <div class="affiliate-kpis">{[0, 1, 2, 3].map(() => <Tile class="affiliate-kpi"><SkeletonText width="50%" /><SkeletonText heading width="40%" /></Tile>)}</div>
      <Layer withBackground class="dash-section affiliate-activity">
        <div><SkeletonText heading width="12rem" /><SkeletonText width="20rem" /></div>
        <SectionSkeleton table={{ columns: 5, rows: 3 }} />
      </Layer>
    </div>
  );
}

const NOTIFICATION_PAGE_SIZE = 25;
const notificationProducts = ["hosting", "billing", "domain", "emails", "lxc", "kvm", "ssl", "dashboard"] as const;

function notificationProductLabel(ui: Record<string, string>, product: string) {
  return ui[`notificationProduct_${product}`] || product;
}

function NotificationsView(props: {
  events: DashAccount["events"];
  onMarkRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onDeleteMany: (ids: string[]) => Promise<boolean>;
  onOpenTarget: (event: DashEvent) => void;
}) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const __notifications = useNotifications();
  const [unreadOnly, setUnreadOnly] = createSignal(false);
  const [product, setProduct] = createSignal("");
  const [query, setQuery] = createSignal("");
  // The account summary only carries the latest notifications; this page loads its own pages.
  const [loaded, setLoaded] = createSignal<{ key: string; items: DashEvent[]; hasMore: boolean } | null>(null);
  const [loadingMore, setLoadingMore] = createSignal(false);
  const filterKey = () => `${unreadOnly() ? "unread" : "all"}:${product()}`;
  const [selectedIds, setSelectedIds] = createSignal<string[]>([]);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = createSignal(false);
  const [bulkDeleting, setBulkDeleting] = createSignal(false);

  createEffect(on([() => filterKey(), () => __notifications.notify, product, () => ui().notificationsLoadFailed, unreadOnly], () => {
    let active = true;
    dashAuth<{ events: DashEvent[]; hasMore: boolean }>("/account/notifications/list", { limit: NOTIFICATION_PAGE_SIZE, unreadOnly: unreadOnly(), product: product() })
      .then((result) => { if (active) setLoaded({ key: filterKey(), items: result.events, hasMore: result.hasMore }); })
      .catch((error) => {
        if (!active) return;
        setLoaded({ key: filterKey(), items: [], hasMore: false });
        __notifications.notify({ kind: "error", title: ui().notificationsLoadFailed, subtitle: error instanceof Error ? error.message : undefined });
      });
    onCleanup(() => { active = false; });
  }));

  // Changes made elsewhere (popup, mark all read, deletes) come in through `events`.
  const latest = createMemo(() => new Map(props.events.map((event) => [event.id, event])));
  const loading = () => !loaded() || loaded()!.key !== filterKey();
  const [removedIds, setRemovedIds] = createSignal<string[]>([]);
  const [readIds, setReadIds] = createSignal<string[]>([]);
  const items = createMemo(() => {
    const base = loading() ? [] : loaded()!.items;
    const removed = new Set(removedIds());
    const read = new Set(readIds());
    const needle = query().trim().toLowerCase();
    return base
      .filter((event) => !removed.has(event.id))
      .map((event) => {
        const fresh = latest().get(event.id);
        const readAt = fresh?.readAt || event.readAt || (read.has(event.id) ? new Date().toISOString() : null);
        return { ...event, readAt };
      })
      .filter((event) => !needle || `${event.title} ${event.message}`.toLowerCase().includes(needle));
  });

  const unread = () => items().filter((event) => !event.readAt).length;
  const eventIds = createMemo(() => new Set(items().map((event) => event.id)));
  const selected = createMemo(() => selectedIds().filter((id) => eventIds().has(id)));
  const selectedSet = createMemo(() => new Set(selected()));
  const allSelected = () => items().length > 0 && selected().length === items().length;

  const loadMore = async () => {
    if (!loaded() || loading() || !loaded()!.items.length) return;
    setLoadingMore(true);
    try {
      const before = loaded()!.items[loaded()!.items.length - 1].occurredAt;
      const result = await dashAuth<{ events: DashEvent[]; hasMore: boolean }>("/account/notifications/list", { limit: NOTIFICATION_PAGE_SIZE, unreadOnly: unreadOnly(), product: product(), before });
      setLoaded((current) => current && current.key === filterKey()
        ? { key: filterKey(), items: [...current.items, ...result.events.filter((event) => !current.items.some((item) => item.id === event.id))], hasMore: result.hasMore }
        : current);
    } catch (error) {
      __notifications.notify({ kind: "error", title: ui().notificationsLoadFailed, subtitle: error instanceof Error ? error.message : undefined });
    } finally {
      setLoadingMore(false);
    }
  };

  const markRead = async (id: string) => {
    await props.onMarkRead(id);
    setReadIds((current) => [...current, id]);
  };
  const markAllRead = async () => {
    await props.onMarkAllRead();
    setReadIds((current) => [...current, ...items().map((event) => event.id)]);
  };
  const remove = async (id: string) => {
    await props.onDelete(id);
    setRemovedIds((current) => [...current, id]);
  };

  const toggleAll = (checked: boolean) => {
    setSelectedIds(checked ? items().map((event) => event.id) : []);
  };

  const toggleOne = (id: string, checked: boolean) => {
    setSelectedIds((current) => checked
      ? Array.from(new Set([...current, id]))
      : current.filter((selectedId) => selectedId !== id));
  };

  const confirmBulkDelete = async () => {
    if (!selected().length) return;
    setBulkDeleting(true);
    const deleted = await props.onDeleteMany(selected());
    setBulkDeleting(false);
    if (deleted) {
      setRemovedIds((current) => [...current, ...selected()]);
      setSelectedIds([]);
      setShowDeleteConfirmation(false);
    }
  };

  const productItems = () => [{ id: "", label: ui().notificationProductAll }, ...notificationProducts.map((id) => ({ id, label: notificationProductLabel(ui(), id) }))];

  return (
    <Layer withBackground class="dash-section notifications-view">
      <SectionHeading
        title={ui().notifications}
        description={unread() ? `${unread()} ${ui().unread}` : ui().caughtUp}
        action={(
          <div class="table-actions">
            <Button data-kh-track="notifications.mark_all_read" kind="ghost" size="sm" disabled={!unread()} onClick={() => void markAllRead()}>{ui().markAllRead}</Button>
            <Button data-kh-track="notifications.delete_selected"
              kind="danger--ghost"
              size="sm"
              renderIcon={TrashCan}
              disabled={!selected().length || bulkDeleting()}
              onClick={() => setShowDeleteConfirmation(true)}
            >
              {ui().deleteSelected}{selected().length ? ` (${selected().length})` : ""}
            </Button>
          </div>
        )}
      />
      <div class="notifications-filters">
        <ContentSwitcher
          size="sm"
          selectedIndex={unreadOnly() ? 1 : 0}
          aria-label={ui().notificationsFilter}
          onChange={({ name }) => { setUnreadOnly(name === "unread"); setSelectedIds([]); }}
        >
          <Switch data-kh-track="notifications.notifications_all" name="all" text={ui().notificationsAll} />
          <Switch data-kh-track="notifications.unread_status" name="unread" text={ui().unreadStatus} />
        </ContentSwitcher>
        <Dropdown data-kh-track="notifications.notification_product_all"
          id="notifications-product"
          size="sm"
          titleText={ui().service}
          hideLabel
          label={ui().notificationProductAll}
          items={productItems()}
          itemToString={(item) => item?.label || ""}
          selectedItem={productItems().find((item) => item.id === product()) || productItems()[0]}
          onChange={({ selectedItem }) => { setProduct(selectedItem?.id || ""); setSelectedIds([]); }}
        />
        <Search
          size="sm"
          labelText={ui().notificationsSearch}
          placeholder={ui().notificationsSearch}
          value={query()}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {loading() ? (
        <DataTableSkeleton columnCount={6} rowCount={6} showHeader={false} showToolbar={false} />
      ) : items().length ? (
        <TableContainer>
          <Table aria-label={ui().notifications}>
            <TableHead>
              <TableRow>
                <TableHeader>
                  <Checkbox data-kh-track="notifications.select_all_notifications"
                    id="select-all-notifications"
                    labelText={ui().selectAllNotifications}
                    hideLabel
                    checked={allSelected()}
                    indeterminate={selected().length > 0 && !allSelected()}
                    onChange={(_, { checked }) => toggleAll(checked)}
                  />
                </TableHeader>
                <TableHeader>{ui().status}</TableHeader><TableHeader>{ui().notifications}</TableHeader><TableHeader>{ui().service}</TableHeader><TableHeader>{ui().date}</TableHeader><TableHeader>{ui().action}</TableHeader>
              </TableRow>
            </TableHead>
            <TableBody>
              {items().map((event) => (
                <TableRow>
                  <TableCell>
                    <Checkbox data-kh-track="notifications.select"
                      id={`select-notification-${event.id.replace(/[^a-zA-Z0-9_-]/g, "-")}`}
                      labelText={`Select ${event.title}`}
                      hideLabel
                      checked={selectedSet().has(event.id)}
                      onChange={(_, { checked }) => toggleOne(event.id, checked)}
                    />
                  </TableCell>
                  <TableCell><Tag class="kh-dot" size="sm" type={event.readAt ? "gray" : "blue"}>{event.readAt ? ui().read : ui().unreadStatus}</Tag></TableCell>
                  <TableCell>
                    <strong>{event.title}</strong><span class="table-secondary">{event.message}</span>
                    {eventNeedsRecharge(event) ? <CreditRechargeLink /> : null}
                    <NotificationTargetLink event={event} onOpen={props.onOpenTarget} />
                  </TableCell>
                  <TableCell>{notificationProductLabel(ui(), event.product)}</TableCell>
                  <TableCell>{new Date(event.occurredAt).toLocaleString()}</TableCell>
                  <TableCell>
                    <div class="notification-row-actions">
                      {!event.readAt ? <Button data-kh-track="notifications.mark_read" kind="ghost" size="sm" hasIconOnly renderIcon={Checkmark} iconDescription={ui().markRead} tooltipPosition="left" onClick={() => void markRead(event.id)} /> : null}
                      <Button data-kh-track="notifications.delete" kind="danger--ghost" size="sm" hasIconOnly renderIcon={TrashCan} iconDescription={ui().delete} tooltipPosition="left" onClick={() => void remove(event.id)} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <InlineNotification kind="info" lowContrast hideCloseButton title={ui().noNotifications} subtitle={query() || unreadOnly() || product() ? ui().notificationsNoMatch : ui().notificationEmpty} />
      )}
      {!loading() && loaded()?.hasMore ? (
        <div class="notifications-more">
          <Button data-kh-track="notifications.notifications_load_more" kind="tertiary" size="sm" disabled={loadingMore()} onClick={() => void loadMore()}>{loadingMore() ? ui().loading : ui().notificationsLoadMore}</Button>
        </div>
      ) : null}

      <ComposedModal data-kh-track="notifications.notifications" open={showDeleteConfirmation()} onClose={() => setShowDeleteConfirmation(false)} size="sm">
        <ModalHeader
          label={ui().notifications}
          title={ui().deleteSelectedQuestion}
          closeModal={() => setShowDeleteConfirmation(false)}
        />
        <ModalBody>
          <p>{ui().deleteSelectedBody.replace("{{count}}", String(selected().length))}</p>
        </ModalBody>
        <ModalFooter>
          <Button data-kh-track="notifications.cancel" kind="secondary" disabled={bulkDeleting()} onClick={() => setShowDeleteConfirmation(false)}>{ui().cancel}</Button>
          <Button data-kh-track="notifications.delete_notifications" kind="danger" disabled={bulkDeleting() || !selected().length} onClick={() => void confirmBulkDelete()}>
            {bulkDeleting() ? ui().deleting : ui().deleteNotifications}
          </Button>
        </ModalFooter>
      </ComposedModal>
    </Layer>
  );
}

const supportRecipients = ["support@kmerhosting.com", "billing@kmerhosting.com", "sales@kmerhosting.com", "migrations@kmerhosting.com", "hello@kmerhosting.com"] as const;
const supportAttachmentTypes = ["application/pdf", "image/png", "image/jpeg", "image/webp", "text/plain"];

async function attachmentBase64(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function SupportRequestModal(props: { open: boolean; onClose: () => void; services: AccountService[]; prefill?: SupportPrefill | null }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const __notifications = useNotifications();
  const [channel, setChannel] = createSignal<"email" | "chat">("email");
  const [recipient, setRecipient] = createSignal<string>(supportRecipients[0]);
  // The service the request is about, never required. The account is read again now and then: the
  // list changes only when a service does, and the choice then starts over.
  const [serviceId, setServiceId] = createSignal("");
  const [priority, setPriority] = createSignal<SupportPriority>("medium");
  const services = createMemo(() => [...serviceNames(props.services.filter((item) => !hasEnded(item)))], undefined, { equals: (before, after) => String(before) === String(after) });
  createEffect(on(services, () => setServiceId(""), { defer: true }));
  const [subject, setSubject] = createSignal(props.prefill?.subject ?? "");
  // Once the options are there: a select keeps only a value it already lists.
  onMount(() => { if (props.prefill) setRecipient(props.prefill.recipient); });
  const [message, setMessage] = createSignal("");
  const [files, setFiles] = createSignal<File[]>([]);
  const [submitting, setSubmitting] = createSignal(false);
  const [result, setResult] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  createToastWhen(error, (value) => ({ kind: "error", title: ui().unableContinue, subtitle: value }), () => setError(null));
  const [validationAttempted, setValidationAttempted] = createSignal(false);
  const [subjectTouched, setSubjectTouched] = createSignal(false);
  const [messageTouched, setMessageTouched] = createSignal(false);
  const subjectLength = () => subject().trim().length;
  const messageLength = () => message().trim().length;
  const subjectInvalid = () => subjectLength() < 3;
  const messageInvalid = () => messageLength() < 10;
  const showSubjectError = () => (validationAttempted() || subjectTouched()) && subjectInvalid();
  const showMessageError = () => (validationAttempted() || messageTouched()) && messageInvalid();

  const reset = () => {
    setServiceId("");
    setPriority("medium");
    setSubject("");
    setMessage("");
    setFiles([]);
    setResult(null);
    setError(null);
    setValidationAttempted(false);
    setSubjectTouched(false);
    setMessageTouched(false);
    setChannel("email");
    props.onClose();
  };

  const chooseFiles = (event: FieldEvent<HTMLInputElement>) => {
    const next = Array.from(event.target.files || []);
    if (next.length > 3 || next.some((file) => !supportAttachmentTypes.includes(file.type) || file.size > 10 * 1024 * 1024)) {
      setError(ui().attachmentsInvalid);
      return;
    }
    setError(null);
    setFiles(next);
  };

  const startChat = () => openLiveChat({
    onTicket: () => setChannel("email"),
    onOpen: () => props.onClose(),
    onError: (kind) => setError(kind === "load" ? ui().liveChatLoadFailed : ui().liveChatFailed),
  });

  const submit = async () => {
    setValidationAttempted(true);
    if (subjectInvalid() || messageInvalid()) return;
    setSubmitting(true);
    setError(null);
    try {
      const attachments = await Promise.all(files().map(async (file) => ({
        name: file.name,
        contentType: file.type,
        base64: await attachmentBase64(file),
      })));
      const response = await dashAuth<{ ticketId: string; reference?: string }>("/account/support/tickets", { recipient: recipient(), serviceId: serviceId() || undefined, priority: priority(), subject: subject(), message: message(), attachments });
      __notifications.notify({ kind: "success", title: ui().supportSubmitted, subtitle: ui().requestSubmitted.replace("{{reference}}", response.reference || response.ticketId.slice(0, 8)) });
      window.dispatchEvent(new Event(supportUpdatedEvent));
      reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : ui().unableSubmit);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ComposedModal data-kh-notrack open={props.open} onClose={reset} size="md">
      <ModalHeader title={ui().contactSupport} label={ui().support} closeModal={reset} />
      <ModalBody class="support-request-modal">
        {result() ? (
          <InlineNotification kind="success" lowContrast hideCloseButton title={ui().supportSubmitted} subtitle={result()} />
        ) : (
          <>
            <Select data-kh-notrack id="support-channel" labelText={ui().contactMethod} value={channel()} onChange={(event) => setChannel(event.target.value as "email" | "chat")}>
              <SelectItem value="email" text={ui().byEmail} />
              <SelectItem value="chat" text={ui().liveChat} />
            </Select>
            {channel() === "chat" ? (
              <p>{ui().supportChatIntro}</p>
            ) : (
              <>
                <Select data-kh-notrack id="support-recipient" labelText={ui().department} value={recipient()} onChange={(event) => setRecipient(event.target.value)}>
                  {supportRecipients.map((email) => <SelectItem value={email} text={email} />)}
                </Select>
                <Show when={services().length}>
                  <Select data-kh-notrack id="support-service" labelText={tr("About")} value={serviceId()} onChange={(event) => setServiceId(event.target.value)}>
                    <SelectItem value="" text={tr("No service in particular")} />
                    <For each={services()}>{([id, name]) => <SelectItem value={id} text={name} />}</For>
                  </Select>
                </Show>
                <Select data-kh-notrack id="support-priority" labelText={tr("Priority")} value={priority()} onChange={(event) => setPriority(event.target.value as SupportPriority)}>
                  {(["low", "medium", "high"] as const).map((value) => <SelectItem value={value} text={supportPriorityLabel(value)} />)}
                </Select>
                <TextInput
                  id="support-subject"
                  labelText={ui().subject}
                  value={subject()}
                  required
                  minLength={3}
                  maxLength={200}
                  helperText={ui().requiredSubject}
                  invalid={showSubjectError()}
                  invalidText={subjectLength() === 0 ? ui().subjectRequired : ui().subjectShort}
                  onBlur={() => setSubjectTouched(true)}
                  onChange={(event) => setSubject(event.target.value)}
                />
                <TextArea
                  id="support-message"
                  labelText={ui().message}
                  value={message()}
                  required
                  minLength={10}
                  maxLength={10000}
                  helperText={ui().requiredMessage}
                  invalid={showMessageError()}
                  invalidText={messageLength() === 0 ? ui().messageRequired : ui().messageShort}
                  onBlur={() => setMessageTouched(true)}
                  onChange={(event) => setMessage(event.target.value)}
                  rows={6}
                />
                <SupportHelpSuggestions subject={subject()} message={message()} />
                <FileUploaderButton data-kh-notrack id="support-attachments" labelText={ui().attachments} accept={supportAttachmentTypes} multiple disableLabelChanges onChange={chooseFiles} />
                <p class="table-secondary">{files().length ? files().map((file) => file.name).join(", ") : ui().supportFilesHint}</p>
              </>
            )}
          </>
        )}
      </ModalBody>
      <ModalFooter>
        <Button data-kh-notrack kind="secondary" onClick={reset}>{result() ? ui().done : ui().cancel}</Button>
        {!result() ? channel() === "chat" ? (
          <Button data-kh-notrack onClick={startChat}>{ui().openLiveChat}</Button>
        ) : (
          <Button data-kh-notrack disabled={submitting()} onClick={() => void submit()}>{submitting() ? ui().submitting : ui().submitRequest}</Button>
        ) : null}
      </ModalFooter>
    </ComposedModal>
  );
}

const supportUpdatedEvent = "kh-support-updated";
type SupportStatus = "open" | "answered" | "customer_reply" | "in_progress" | "on_hold" | "closed";
type SupportPriority = "low" | "medium" | "high";
type SupportTicketSummary = { id: string; reference: string; department: string; subject: string; status: SupportStatus; createdAt: string; updatedAt: string; lastReplyAt: string | null; lastReplyBy: "customer" | "staff" | null; rating?: "up" | "down" | null; ratingComment?: string | null; ratedAt?: string | null; serviceId?: string | null; priority?: SupportPriority | null };

/** Thumbs up or down once the team has answered; an optional comment follows the choice. */
function SupportRating(props: { ticket: SupportTicketSummary; onRated: (thread: { ticket: SupportTicketSummary; messages: SupportThreadMessage[] }) => void }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const __notifications = useNotifications();
  const [choice, setChoice] = createSignal<"up" | "down" | null>(props.ticket.rating ?? null);
  const [comment, setComment] = createSignal(props.ticket.ratingComment ?? "");
  const [saving, setSaving] = createSignal(false);
  const saved = () => props.ticket.rating === choice() && (props.ticket.ratingComment ?? "") === comment().trim();

  const save = async (rating: "up" | "down", text: string) => {
    setSaving(true);
    try {
      props.onRated(await dashAuth("/account/support/rate", { ticketId: props.ticket.id, rating, comment: text.trim() }));
      __notifications.notify({ kind: "success", title: ui().supportRatingThanks });
    } catch (cause) {
      __notifications.notify({ kind: "error", title: ui().unableSubmit, subtitle: cause instanceof Error ? cause.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  const pick = (rating: "up" | "down") => {
    setChoice(rating);
    void save(rating, comment());
  };

  return (
    <section class="support-rating" aria-label={ui().supportRatingQuestion}>
      <div class="support-rating__row">
        <span class="support-rating__question">{ui().supportRatingQuestion}</span>
        <div class="support-rating__buttons">
          <IconButton data-kh-notrack kind="ghost" size="sm" label={ui().supportRatingUp} align="top" disabled={saving()} aria-pressed={choice() === "up"} class={choice() === "up" ? "is-selected" : undefined} onClick={() => pick("up")}>
            {choice() === "up" ? <ThumbsUpFilled size={16} /> : <ThumbsUp size={16} />}
          </IconButton>
          <IconButton data-kh-notrack kind="ghost" size="sm" label={ui().supportRatingDown} align="top" disabled={saving()} aria-pressed={choice() === "down"} class={choice() === "down" ? "is-selected" : undefined} onClick={() => pick("down")}>
            {choice() === "down" ? <ThumbsDownFilled size={16} /> : <ThumbsDown size={16} />}
          </IconButton>
        </div>
      </div>
      {choice() ? (
        <form class="support-rating__comment" onSubmit={(event) => { event.preventDefault(); void save(choice()!, comment()); }}>
          <TextInput
            id={`support-rating-comment-${props.ticket.id}`}
            size="sm"
            labelText={choice() === "up" ? ui().supportRatingCommentUp : ui().supportRatingCommentDown}
            placeholder={ui().supportRatingCommentPlaceholder}
            maxLength={1000}
            value={comment()}
            onChange={(event) => setComment(event.target.value)}
          />
          <Button data-kh-notrack type="submit" kind="tertiary" size="sm" disabled={saving() || saved()}>{ui().supportRatingSend}</Button>
        </form>
      ) : null}
    </section>
  );
}

function SupportHelpSuggestions(props: { subject: string; message: string }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const articles = createMemo(() => (props.subject.trim().length >= 3 ? suggestHelpArticles(`${props.subject} ${props.message.slice(0, 400)}`) : []));
  
  return <>{(!articles().length) ? (null) : ((
    <aside class="support-help" aria-label={ui().supportHelpTitle}>
      <p class="support-help__title">{ui().supportHelpTitle}</p>
      <ul class="support-help__list">
        {articles().map((article) => (
          <li>
            <Link data-kh-track="support_help_suggestions.link" href={article.url} target="_blank" rel="noopener noreferrer" renderIcon={Launch}>{article.title}</Link>
            {article.description ? <span class="support-help__description">{article.description}</span> : null}
          </li>
        ))}
      </ul>
    </aside>
  ))}</>;
}
type SupportThreadMessage = { id: string; author: "customer" | "staff"; authorName: string | null; body: string; createdAt: string; attachments: Array<{ id: string; name: string; contentType: string; size: number }> };

const supportStatusTag: Record<SupportStatus, "blue" | "green" | "purple" | "teal" | "warm-gray" | "gray"> = {
  open: "blue", answered: "green", customer_reply: "purple", in_progress: "teal", on_hold: "warm-gray", closed: "gray",
};

const supportPriorityTag: Record<SupportPriority, "gray" | "warm-gray" | "red"> = { low: "gray", medium: "warm-gray", high: "red" };

/** The priority of a request. One sent before the choice existed counts as medium. */
const supportPriority = (ticket: SupportTicketSummary): SupportPriority => ticket.priority && Object.hasOwn(supportPriorityTag, ticket.priority) ? ticket.priority : "medium";

const supportPriorityLabel = (priority: SupportPriority) => priority === "low" ? tr("Low") : priority === "high" ? tr("High") : tr("Medium");

function supportStatusLabel(ui: Record<string, string>, status: SupportStatus) {
  const labels: Record<SupportStatus, string> = {
    open: ui.supportStatusOpen, answered: ui.supportStatusAnswered, customer_reply: ui.supportStatusCustomerReply,
    in_progress: ui.supportStatusInProgress, on_hold: ui.supportStatusOnHold, closed: ui.supportStatusClosed,
  };
  return labels[status] || status;
}

function supportDepartment(email: string) {
  return email.split("@")[0].replace(/^./, (character) => character.toUpperCase());
}

/** Ticket reference that copies itself to the clipboard, with a short "copied" check. */
function SupportReference(props: { reference: string }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const [copied, setCopied] = createSignal(false);
  createEffect(on([copied], () => {
    if (!copied()) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    onCleanup(() => window.clearTimeout(timer));
  }));
  const copyReference = async () => {
    try {
      await navigator.clipboard.writeText(props.reference);
      setCopied(true);
    } catch {
      // Clipboard refused (permissions): the reference stays selectable as text.
    }
  };
  return (
    <Button data-kh-notrack
      kind="ghost"
      size="sm"
      class={`support-reference${copied() ? " is-copied" : ""}`}
      renderIcon={copied() ? Checkmark : Copy}
      iconDescription={copied() ? ui().supportReferenceCopied : ui().supportCopyReference}
      title={copied() ? ui().supportReferenceCopied : ui().supportCopyReference}
      aria-label={`${props.reference}. ${copied() ? ui().supportReferenceCopied : ui().supportCopyReference}`}
      onClick={() => void copyReference()}
    >
      {props.reference}
    </Button>
  );
}

/** Customer view of email support requests: list, thread, reply and close. */
function SupportRequests(props: { services: AccountService[]; onNew: () => void }) {
  const openLink = useSessionLink();
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const __notifications = useNotifications();
  const [tickets, setTickets] = createSignal<SupportTicketSummary[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [selectedId, setSelectedId] = createSignal<string | null>(((typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("ticket"))));
  const [thread, setThread] = createSignal<{ ticket: SupportTicketSummary; messages: SupportThreadMessage[] } | null>(null);
  const [threadLoading, setThreadLoading] = createSignal(false);
  const [reply, setReply] = createSignal("");
  const [files, setFiles] = createSignal<File[]>([]);
  const fileInput = createRef<HTMLInputElement>(null);
  const [sending, setSending] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [statusFilter, setStatusFilter] = createSignal<"all" | "active" | "closed">("all");
  const [query, setQuery] = createSignal("");
  createToastWhen(error, (value) => ({ kind: "error", title: ui().unableContinue, subtitle: value }), () => setError(null));
  const date = (value: string | null) => value ? new Date(value).toLocaleString(__dashCopy().locale, { dateStyle: "medium", timeStyle: "short" }) : "—";

  const loadList = async () => {
    try {
      const response = await dashAuth<{ tickets: SupportTicketSummary[] }>("/account/support/list", {});
      setTickets(response.tickets);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : ui().unableContinue);
    } finally {
      setLoading(false);
    }
  };

  createEffect(on([() => loadList], () => {
    void loadList();
    const refresh = () => void loadList();
    window.addEventListener(supportUpdatedEvent, refresh);
    onCleanup(() => window.removeEventListener(supportUpdatedEvent, refresh));
  }));

  createEffect(on([selectedId, () => ui().unableContinue], () => {
    if (!selectedId()) { setThread(null); return; }
    let active = true;
    setThreadLoading(true);
    dashAuth<{ ticket: SupportTicketSummary; messages: SupportThreadMessage[] }>("/account/support/view", { ticketId: selectedId() })
      .then((response) => { if (active) setThread(response); })
      .catch((cause) => { if (active) { setError(cause instanceof Error ? cause.message : ui().unableContinue); setSelectedId(null); } })
      .finally(() => { if (active) setThreadLoading(false); });
    onCleanup(() => { active = false; });
  }));

  const open = (id: string | null) => {
    setSelectedId(id);
    setReply("");
    setFiles([]);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("ticket", id); else url.searchParams.delete("ticket");
    window.history.replaceState(window.history.state, "", url);
  };

  // Picked files are added to the ones already chosen (3 at most), so a customer can attach
  // files one by one. The input is emptied so the same file can be picked again after removal.
  const chooseFiles = (event: FieldEvent<HTMLInputElement>) => {
    const next = [...files(), ...Array.from(event.target.files || [])];
    event.target.value = "";
    if (next.length > 3 || next.some((file) => !supportAttachmentTypes.includes(file.type) || file.size > 10 * 1024 * 1024)) {
      setError(ui().attachmentsInvalid);
      return;
    }
    setFiles(next);
  };

  const sendReply = async () => {
    if (!thread() || !reply().trim()) return;
    setSending(true);
    try {
      const attachments = await Promise.all(files().map(async (file) => ({ name: file.name, contentType: file.type, base64: await attachmentBase64(file) })));
      const response = await dashAuth<{ ticket: SupportTicketSummary; messages: SupportThreadMessage[] }>("/account/support/reply", { ticketId: thread()!.ticket.id, message: reply(), attachments });
      setThread(response);
      setReply("");
      setFiles([]);
      __notifications.notify({ kind: "success", title: ui().supportReplySent });
      void loadList();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : ui().unableSubmit);
    } finally {
      setSending(false);
    }
  };

  const closeTicket = async () => {
    if (!thread()) return;
    try {
      setThread(await dashAuth("/account/support/close", { ticketId: thread()!.ticket.id }));
      void loadList();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : ui().unableContinue);
    }
  };

  const openAttachment = async (attachmentId: string) => {
    try {
      const response = await dashAuth<{ url: string }>("/account/support/attachment", { attachmentId });
      openLink({ url: response.url });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : ui().unableContinue);
    }
  };

  const ticket = () => thread()!.ticket;
  const messages = () => thread()!.messages;
  const closed = () => ticket().status === "closed";
  const service = () => serviceNames(props.services).get(ticket().serviceId ?? "");

  const needle = () => query().trim().toLowerCase();
  const shown = () => tickets().filter((ticket) => {
    if (statusFilter() === "active" && ticket.status === "closed") return false;
    if (statusFilter() === "closed" && ticket.status !== "closed") return false;
    return !needle() || `${ticket.subject} ${ticket.reference} ${supportDepartment(ticket.department)}`.toLowerCase().includes(needle());
  });
  return (
    <SolidSwitch fallback={
    <Layer withBackground class="dash-section">
      <div class="support-list__head">
        <SectionHeading title={ui().supportRequestsTitle} description={ui().supportRequestsDescription} />
        <Button data-kh-track="support_requests.support_new_request" size="sm" renderIcon={Add} onClick={props.onNew}>{ui().supportNewRequest}</Button>
      </div>
      {tickets().length ? (
        <div class="list-filters">
          <ContentSwitcher
            size="sm"
            selectedIndex={statusFilter() === "active" ? 1 : statusFilter() === "closed" ? 2 : 0}
            aria-label={ui().status}
            onChange={({ name }) => setStatusFilter(name === "active" || name === "closed" ? name : "all")}
          >
            <Switch data-kh-track="support_requests.support_filter_all" name="all" text={ui().supportFilterAll} />
            <Switch data-kh-track="support_requests.support_filter_active" name="active" text={ui().supportFilterActive} />
            <Switch data-kh-track="support_requests.support_status_closed" name="closed" text={ui().supportStatusClosed} />
          </ContentSwitcher>
          <Search size="sm" labelText={ui().supportSearch} placeholder={ui().supportSearch} value={query()} onChange={(event) => setQuery(event.target.value)} />
        </div>
      ) : null}
      {tickets().length && !shown().length ? (
        <InlineNotification kind="info" lowContrast hideCloseButton title={ui().supportNoMatch} />
      ) : tickets().length ? (
        <TableContainer>
          <Table aria-label={ui().supportRequestsTitle}>
            <TableHead><TableRow><TableHeader>{ui().subject}</TableHeader><TableHeader>{ui().department}</TableHeader><TableHeader>{ui().status}</TableHeader><TableHeader>{tr("Priority")}</TableHeader><TableHeader>{ui().supportLastUpdate}</TableHeader><TableHeader>{ui().actions}</TableHeader></TableRow></TableHead>
            <TableBody>
              {shown().map((ticket) => (
                <TableRow>
                  <TableCell><strong>{ticket.subject}</strong><SupportReference reference={ticket.reference} /></TableCell>
                  <TableCell>{supportDepartment(ticket.department)}</TableCell>
                  <TableCell><Tag class="kh-dot" type={supportStatusTag[ticket.status]} size="sm">{supportStatusLabel(ui(), ticket.status)}</Tag></TableCell>
                  <TableCell><Tag class="kh-dot" type={supportPriorityTag[supportPriority(ticket)]} size="sm">{supportPriorityLabel(supportPriority(ticket))}</Tag></TableCell>
                  <TableCell>{date(ticket.lastReplyAt || ticket.updatedAt)}</TableCell>
                  <TableCell><Button data-kh-track="support_requests.support_view" kind="ghost" size="sm" onClick={() => open(ticket.id)}>{ui().supportView}</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <InlineNotification kind="info" lowContrast hideCloseButton title={ui().supportNoRequests} subtitle={ui().supportNoRequestsHint} />
      )}
    </Layer>
    }>
      <Match when={selectedId() && (threadLoading() || !thread())}><Layer withBackground class="dash-section" aria-busy="true"><SkeletonText paragraph lineCount={6} /></Layer></Match>
      <Match when={selectedId()}>
      <Layer withBackground class="dash-section support-thread">
        <div class="support-thread__bar">
          <PageBreadcrumb trail={[{ label: ui().supportRequestsTitle, href: "/?view=support-requests", onClick: () => open(null) }, { label: ticket().reference }]} />
          {!closed() ? <Button data-kh-notrack kind="ghost" size="sm" onClick={() => void closeTicket()}>{ui().supportCloseRequest}</Button> : null}
        </div>
        <header class="support-thread__head">
          <div class="support-thread__heading">
            <h2 class="support-thread__title">{ticket().subject}</h2>
            <div class="support-thread__meta">
              <SupportReference reference={ticket().reference} />
              <span>{supportDepartment(ticket().department)}</span>
              <Show when={service()}>{(name) => <span class="support-thread__detail">{tr("About")} <strong>{name()}</strong></span>}</Show>
              <span class="support-thread__detail">{tr("Priority")} <strong>{supportPriorityLabel(supportPriority(ticket()))}</strong></span>
              <span>{ui().supportOpened.replace("{{date}}", date(ticket().createdAt))}</span>
            </div>
          </div>
          <Tag class="kh-dot" type={supportStatusTag[ticket().status]}>{supportStatusLabel(ui(), ticket().status)}</Tag>
        </header>
        <ol class="support-thread__messages">
          {messages().map((message) => (
            <li class={`support-message support-message--${message.author}`}>
              <span class="support-message__avatar" aria-hidden="true">
                {message.author === "staff" ? "KH" : <UserAvatar size={16} />}
              </span>
              <div class="support-message__bubble">
                <div class="support-message__meta">
                  <strong>{message.author === "staff" ? (message.authorName || ui().supportTeam) : ui().supportYou}</strong>
                  <time dateTime={message.createdAt}>{date(message.createdAt)}</time>
                </div>
                <p class="support-message__body">{message.body}</p>
                {message.attachments.length ? (
                  <div class="support-message__files">
                    {message.attachments.map((file) => (
                      <Button data-kh-notrack kind="ghost" size="sm" renderIcon={Download} onClick={() => void openAttachment(file.id)}>{file.name}</Button>
                    ))}
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
        {ticket().status === "answered" || ticket().status === "closed" ? <Keyed by={thread()?.ticket.id}><SupportRating ticket={ticket()} onRated={setThread} /></Keyed> : null}
        <form class="support-composer" onSubmit={(event) => { event.preventDefault(); void sendReply(); }}>
          {closed() ? <p class="support-composer__notice">{ui().supportClosedReplyHint}</p> : null}
          <div class="support-composer__box">
            <TextArea
              id="support-reply"
              labelText={ui().supportYourReply}
              hideLabel
              placeholder={ui().supportReplyPlaceholder}
              value={reply()}
              maxLength={10000}
              rows={4}
              onChange={(event) => setReply(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault();
                  if (!sending() && reply().trim()) void sendReply();
                }
              }}
            />
            {files().length ? (
              <div class="support-composer__files">
                {files().map((file, index) => (
                  <DismissibleTag data-kh-notrack
                    type="gray"
                    size="sm"
                    text={file.name}
                    dismissTooltipLabel={ui().supportRemoveFile}
                    onClose={() => setFiles((current) => current.filter((_, position) => position !== index))}
                  />
                ))}
              </div>
            ) : null}
            <div class="support-composer__toolbar">
              <IconButton data-kh-notrack kind="ghost" size="sm" label={ui().attachments} align="top-start" disabled={files().length >= 3} onClick={() => fileInput.current?.click()}>
                <Attachment size={16} />
              </IconButton>
              <span class="support-composer__hint">{ui().supportFilesHint}</span>
              <Button data-kh-notrack type="submit" size="sm" renderIcon={Send} disabled={sending() || !reply().trim()}>{sending() ? ui().submitting : ui().supportSendReply}</Button>
            </div>
          </div>
          <span class="support-composer__shortcut">{ui().supportSendShortcut}</span>
          <input data-kh-notrack ref={(element) => { fileInput.current = element; }} type="file" hidden multiple accept={supportAttachmentTypes.join(",")} onChange={chooseFiles} />
        </form>
      </Layer>
      </Match>
      <Match when={loading()}><Layer withBackground class="dash-section" aria-busy="true"><DataTableSkeleton columnCount={6} rowCount={4} showHeader showToolbar={false} /></Layer></Match>
    </SolidSwitch>
  );
}

function BugReportModal(props: { open: boolean; onClose: () => void }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const __notifications = useNotifications();
  const [message, setMessage] = createSignal("");
  const [files, setFiles] = createSignal<File[]>([]);
  const [submitting, setSubmitting] = createSignal(false);
  const [result, setResult] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  createToastWhen(error, (value) => ({ kind: "error", title: ui().unableContinue, subtitle: value }), () => setError(null));
  const [validationAttempted, setValidationAttempted] = createSignal(false);
  const [messageTouched, setMessageTouched] = createSignal(false);
  const messageLength = () => message().trim().length;
  const messageInvalid = () => messageLength() < 10;
  const showMessageError = () => (validationAttempted() || messageTouched()) && messageInvalid();

  const reset = () => {
    setMessage("");
    setFiles([]);
    setResult(null);
    setError(null);
    setValidationAttempted(false);
    setMessageTouched(false);
    props.onClose();
  };

  const chooseFiles = (event: FieldEvent<HTMLInputElement>) => {
    const next = Array.from(event.target.files || []);
    if (next.length > 3 || next.some((file) => !supportAttachmentTypes.includes(file.type) || file.size > 10 * 1024 * 1024)) {
      setError(ui().attachmentsInvalid);
      return;
    }
    setError(null);
    setFiles(next);
  };

  const submit = async () => {
    setValidationAttempted(true);
    if (messageInvalid()) return;
    setSubmitting(true);
    setError(null);
    try {
      const attachments = await Promise.all(files().map(async (file) => ({
        name: file.name,
        contentType: file.type,
        base64: await attachmentBase64(file),
      })));
      const response = await dashAuth<{ ticketId: string }>("/account/support/tickets", {
        recipient: "support@kmerhosting.com",
        subject: "Bug report",
        message: message(),
        attachments,
      });
      __notifications.notify({ kind: "success", title: ui().bugReportSubmitted, subtitle: ui().bugReportSubmittedText.replace("{{reference}}", response.ticketId.slice(0, 8)) });
      props.onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : ui().unableSubmit);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ComposedModal data-kh-notrack open={props.open} onClose={reset} size="md">
      <ModalHeader title={ui().reportBug} label={ui().support} closeModal={reset} />
      <ModalBody class="support-request-modal">
        {result() ? (
          <InlineNotification kind="success" lowContrast hideCloseButton title={ui().bugReportSubmitted} subtitle={result()} />
        ) : (
          <>
            <TextArea
              id="bug-report-message"
              labelText={ui().describeBug}
              placeholder={ui().bugReportPlaceholder}
              value={message()}
              required
              minLength={10}
              maxLength={10000}
              helperText={ui().requiredMessage}
              invalid={showMessageError()}
              invalidText={messageLength() === 0 ? ui().messageRequired : ui().messageShort}
              onBlur={() => setMessageTouched(true)}
              onChange={(event) => setMessage(event.target.value)}
              rows={7}
            />
            <FileUploaderButton data-kh-notrack
              id="bug-report-attachments"
              labelText={ui().attachments}
              accept={supportAttachmentTypes}
              multiple
              disableLabelChanges
              onChange={chooseFiles}
            />
            <p class="table-secondary">{files().length ? files().map((file) => file.name).join(", ") : ui().supportFilesHint}</p>
          </>
        )}
      </ModalBody>
      <ModalFooter>
        <Button data-kh-notrack kind="secondary" onClick={reset}>{result() ? ui().done : ui().cancel}</Button>
        {!result() ? (
          <Button data-kh-notrack disabled={submitting()} onClick={() => void submit()}>{submitting() ? ui().submitting : ui().submitBugReport}</Button>
        ) : null}
      </ModalFooter>
    </ComposedModal>
  );
}

// Same layout as the Help menu: a heading, then a grid of icon tiles.
function AccountPanel(props: {
  account: DashAccount | null;
  profilePhoto: string | null;
  accounts: TeamOverview["accounts"];
  labels: Record<string, string>;
  onClose: () => void;
  onNavigate: (view: View) => void;
  onLogOut: () => Promise<void>;
}) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const actions: { view: View; icon: typeof Add }[] = [
    { view: "account", icon: UserAvatar },
    { view: "account-security", icon: Password },
    { view: "team", icon: Partnership },
    { view: "billing-documents", icon: DocumentPdf },
    { view: "renewals", icon: Renew },
    { view: "keys", icon: Api },
  ];
  const name = () => props.account?.member ? props.account.member.fullName || props.account.member.email : props.account?.profile.fullName || props.account?.user.fullName || ui().customer;
  // Own account first, then the accounts of other people.
  const choices = () => [{ id: "", name: tr("My account"), detail: "", open: closeMemberAccount }, ...props.accounts.map((item) => ({ id: item.id, name: item.name, detail: roleLabel(item.role), open: () => openMemberAccount(item) }))];
  return (
    <div class="header-panel-content">
      <div class="header-panel-heading account-menu__heading">
        <div class="account-menu__identity">
          <ProfileAvatar src={props.profilePhoto || props.account?.profile.profilePhotoUrl || null} name={name()} size={32} />
          <h2>{name()}</h2>
        </div>
        <PanelClose onClose={props.onClose} />
      </div>
      {props.accounts.length || memberAccount() ? (
        <section class="create-panel__group" aria-label={tr("Accounts")}>
          <h3 class="create-panel__group-label">{tr("Accounts")}</h3>
          {choices().map((item) => (
            <button data-kh-notrack type="button" class="create-panel__item" aria-current={(memberAccount()?.id ?? "") === item.id ? "true" : undefined} onClick={() => ((memberAccount()?.id ?? "") === item.id ? props.onClose() : item.open())}>
              <span class="create-panel__icon" aria-hidden="true">{(memberAccount()?.id ?? "") === item.id ? <Checkmark size={20} /> : <UserAvatar size={20} />}</span>
              <span class="create-panel__text"><strong>{item.name}</strong><span>{item.detail}</span></span>
            </button>
          ))}
        </section>
      ) : null}
      {may("billing.view") ? <ClickableTile data-kh-track="account_menu.credit" class="account-menu__credit" onClick={() => props.onNavigate("credit")}>
        <Wallet size={20} aria-hidden="true" />
        <span>{ui().accountCredit}</span>
        <strong>{currency(props.account?.credit.balanceCents ?? 0)}</strong>
      </ClickableTile> : null}
      <div class="support-quick-actions">
        {actions.filter(({ view }) => mayView(view)).map(({ view, icon: Icon }) => (
          <Button data-kh-track={menuKey(view, "account_menu")} kind="ghost" class="quick-action" onClick={() => props.onNavigate(view)}>
            <Icon size={32} class="quick-action__icon" aria-hidden="true" />
            <span class="support-quick-action__label">{props.labels[view]}</span>
          </Button>
        ))}
        <Button data-kh-track="account_menu.log_out" kind="ghost" class="quick-action" onClick={() => void props.onLogOut()}>
          <Logout size={32} class="quick-action__icon" aria-hidden="true" />
          <span class="support-quick-action__label">{ui().logOut}</span>
        </Button>
      </div>
    </div>
  );
}

// Mirrors the home layout: greeting, four KPI tiles, services and the two side lists.
function OverviewSkeleton() {
  const __dashCopy = currentDashCopy;
  return (
    <Grid fullWidth narrow class="home" aria-label={__dashCopy().copy.strings.loadingAccount} aria-busy="true">
      <Column sm={4} md={8} lg={16}>
        <div class="home-hero">
          <div class="home-hero__text--skeleton">
            <SkeletonText heading width="40%" />
            <SkeletonText width="65%" />
          </div>
          <div class="home-hero__actions">
            <ButtonSkeleton />
          </div>
        </div>
      </Column>
      {[0, 1, 2, 3].map((item) => (
        <Column sm={2} md={4} lg={4} class="home-cell">
          <Tile class="home-kpi">
            <SkeletonText width="45%" />
            <SkeletonText heading width="60%" />
            <SkeletonText width="35%" />
          </Tile>
        </Column>
      ))}
      <Column sm={4} md={8} lg={10} class="home-cell">
        <Layer withBackground class="dash-section home-panel">
          <SkeletonText heading width="30%" />
          <SkeletonText width="65%" />
          <div class="home-charts__grid home-charts-skeleton">
            <SkeletonPlaceholder />
            <SkeletonPlaceholder />
            <SkeletonPlaceholder class="home-charts__cell--wide" />
          </div>
        </Layer>
      </Column>
      <Column sm={4} md={8} lg={6} class="home-cell home-side-column">
        {[0, 1].map((panel) => (
          <Layer withBackground class="dash-section home-side">
            <SkeletonText width="40%" />
            {[0, 1, 2].map((row) => (
              <div class="home-list-skeleton">
                <div><SkeletonText width="70%" /><SkeletonText width="45%" /></div>
                <SkeletonText width="4rem" />
              </div>
            ))}
            <ButtonSkeleton size="sm" />
          </Layer>
        ))}
      </Column>
    </Grid>
  );
}

// Same footprint as the service boxes.
function ServiceBoxesSkeleton(props: { count: number }) {
  return (
    <div class="vps-boxes" aria-busy="true">
      {Array.from({ length: props.count }, () => <SkeletonPlaceholder class="vps-box-skeleton" />)}
    </div>
  );
}

// Same layout as the Credit page: the balance strip, the history, then the "how it works" tiles.
function CreditSkeleton() {
  return (
    <Grid fullWidth narrow class="credit-page" aria-busy="true">
      <Column sm={4} md={8} lg={16} class="credit-page__cell">
        <div class="credit-summary">
          {[0, 1].map(() => <div class="credit-summary__item"><SkeletonText width="7rem" /><SkeletonText heading width="5rem" /></div>)}
          <div class="credit-summary__actions"><ButtonSkeleton size="sm" /><ButtonSkeleton size="sm" /></div>
        </div>
      </Column>
      <Column sm={4} md={8} lg={16} class="credit-page__cell">
        <div class="credit-history">
          <SkeletonText heading width="12rem" />
          <SectionSkeleton table={{ columns: 4, rows: 4 }} />
        </div>
      </Column>
      <Column sm={4} md={8} lg={16} class="credit-page__cell">
        <SkeletonText heading width="12rem" />
        <div class="credit-page__how">
          {[0, 1, 2].map(() => (
            <Tile class="credit-how">
              <SkeletonText heading width="50%" />
              <SkeletonText paragraph lineCount={2} width="90%" />
            </Tile>
          ))}
        </div>
      </Column>
    </Grid>
  );
}

function upcomingRenewalPricing(analysis: AccountAnalysis | null) {
  if (!analysis) return { amount: 0, priced: 0, unpriced: 0 };
  const start = Date.now();
  const end = start + 30 * 86_400_000;
  return analysis.services.reduce((summary, service) => {
    if (!service.renewsAt) return summary;
    const renewal = new Date(service.renewsAt).getTime();
    if (renewal < start || renewal > end) return summary;
    if (!Number.isFinite(Number(service.renewalPriceUsd))) return { ...summary, unpriced: summary.unpriced + 1 };
    return { ...summary, amount: summary.amount + Number(service.renewalPriceUsd || 0), priced: summary.priced + 1 };
  }, { amount: 0, priced: 0, unpriced: 0 });
}

const activeStatuses = ["active", "running", "paid", "provisioned"];

function daysUntil(iso: string) {
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
}

// Name for "Hello, ...": the first word of the full name (first name is rarely filled in),
// else the username, else nothing (the greeting then says "there").
function greetingName(profile?: { fullName?: string | null; firstName?: string | null; username?: string | null } | null) {
  const first = (profile?.firstName || "").trim() || (profile?.fullName || "").trim().split(/\s+/)[0] || "";
  return first || (profile?.username || "").trim();
}

function Overview(props: {
  liveUpdatedAt: Date | null;
  liveRefreshing: boolean;
  onRefreshLive: () => void;
  firstName: string;
  onNavigate: (view: View) => void;
  onOrder: () => void;
  onRecharge: () => void;
  creditCents: number;
  events: DashAccount["events"];
  accountServices: AccountService[];
  analysis: AccountAnalysis | null;
  analysisLoading: boolean;
}) {
  const __dashCopy = currentDashCopy;
  const __homeTheme = useHomeTheme();
  const ui = () => __dashCopy().copy.strings;
  const money = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
  const renewalPricing = () => upcomingRenewalPricing(props.analysis);
  const activeCount = () => props.accountServices.filter((service) => activeStatuses.includes(service.status.toLowerCase())).length;
  const upcoming = () => props.accountServices
    .filter((service) => service.renewsAt && daysUntil(service.renewsAt) >= 0)
    .sort((a, b) => new Date(a.renewsAt!).getTime() - new Date(b.renewsAt!).getTime());
  const dueSoon = () => upcoming().filter((service) => daysUntil(service.renewsAt!) <= 30).length;
  const next = () => upcoming()[0];
  const inDays = (days: number) => (days === 0 ? ui().homeToday : days === 1 ? ui().homeTomorrow : ui().homeInDays.replace("{{days}}", String(days)));

  const summary = () => props.accountServices.length
    ? `${ui().homeActiveSummary.replace("{{active}}", String(activeCount())).replace("{{total}}", String(props.accountServices.length))}. ${dueSoon() ? ui().homeDueSummary.replace("{{count}}", String(dueSoon())) : ui().homeNothingDue}`
    : ui().startWith;

  return (
    <Grid fullWidth narrow class="home">
      <Column sm={4} md={8} lg={16}>
        <div class="home-hero">
          <div>
            <h2 class="home-hero__title">{ui().homeGreeting.replace("{{name}}", props.firstName || ui().homeThere)}</h2>
            <p class="home-hero__summary">{summary()}</p>
          </div>
          <div class="home-hero__actions">
            {props.accountServices.length || !may("billing.spend") ? null : <Button data-kh-track="overview.get_started" renderIcon={Add} onClick={props.onOrder}>{ui().getStarted}</Button>}
            {may("billing.view") ? <Button data-kh-track="overview.purchase_credit" kind="tertiary" renderIcon={Wallet} onClick={props.onRecharge}>{ui().purchaseCredit}</Button> : null}
          </div>
        </div>
      </Column>

      {props.accountServices.length === 0 ? (
        <Column sm={4} md={8} lg={16} class="home-cell home-steps">
        {[
          { n: 1, title: ui().purchaseCredit, body: ui().sharedCredit, action: props.onRecharge, icon: Wallet },
          { n: 2, title: ui().chooseService, body: ui().chooseFirst, action: props.onOrder, icon: Add },
          { n: 3, title: ui().manageServices, body: ui().everythingOwn, action: () => props.onNavigate("services"), icon: Application },
        ].map((step) => (
          <ClickableTile data-kh-track={`overview.step_${step.n}`} class="home-step" onClick={step.action}>
            <span class="home-step__number" aria-hidden="true">{step.n}</span>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
            <step.icon size={20} aria-hidden="true" class="home-step__icon" />
          </ClickableTile>
        ))}
        </Column>
      ) : (
        <>
          {[
            { label: ui().availableCredit, value: money(props.creditCents / 100), hint: ui().viewCredit, view: "credit" as View, icon: Wallet },
            { label: ui().homeActiveServices, value: `${activeCount()}/${props.accountServices.length}`, hint: ui().manageServices, view: "services" as View, icon: Application },
            { label: ui().renewals30, value: props.analysisLoading ? "—" : money(renewalPricing().amount), hint: ui().manageRenewals, view: "renewals" as View, icon: Renew },
            { label: ui().homeNextRenewal, value: next() ? inDays(daysUntil(next().renewsAt!)) : "—", hint: next() ? next().name : ui().homeNothingDue, view: "renewals" as View, icon: Time },
          ].filter((kpi) => mayView(kpi.view) && (kpi.icon !== Renew || may("billing.view"))).map((kpi) => (
            <Column sm={2} md={4} lg={4} class="home-cell">
              <ClickableTile data-kh-track={menuKey(kpi.view, "overview")} class="home-kpi" onClick={() => props.onNavigate(kpi.view)}>
                <span class="home-kpi__top">
                  <span class="home-kpi__label">{kpi.label}</span>
                  <kpi.icon size={20} aria-hidden="true" class="home-kpi__icon" />
                </span>
                <strong class="home-kpi__value">{kpi.value}</strong>
                <span class="home-kpi__hint">{kpi.hint}</span>
              </ClickableTile>
            </Column>
          ))}

          <Column sm={4} md={8} lg={10} class="home-cell">
            <Layer withBackground class="dash-section home-panel" id="your-services">
              <SectionHeading
                title={ui().yourServices}
                description={ui().yourServicesDescription}
                action={<Button data-kh-track="overview.manage_services" kind="ghost" size="sm" renderIcon={Application} onClick={() => props.onNavigate("services")}>{ui().manageServices}</Button>}
              />
              <HomeServicesCharts
                services={props.accountServices}
                renewalsByMonth={props.analysis?.charts?.renewalsByMonth || []}
                isDark={__homeTheme.isDark}
                updatedAt={props.liveUpdatedAt}
                refreshing={props.liveRefreshing}
                onRefresh={props.onRefreshLive}
              />
            </Layer>
          </Column>
          <Column sm={4} md={8} lg={6} class="home-cell home-side-column">
            <Layer withBackground class="dash-section home-side">
              <ContainedList label={ui().homeUpcomingRenewals} kind="disclosed" class="home-list">
                {upcoming().slice(0, 4).map((service) => {
                  const days = daysUntil(service.renewsAt!);
                  return (
                    <ContainedListItem data-kh-track="overview.renewal_open"
                      onClick={() => props.onNavigate(accountServiceDetailView(service))}
                      action={<Tag size="sm" type={days <= 7 ? "red" : days <= 30 ? "warm-gray" : "cool-gray"}>{inDays(days)}</Tag>}
                    >
                      <span class="home-list__text"><strong>{service.name}</strong><span>{service.category}</span></span>
                    </ContainedListItem>
                  );
                })}
                {upcoming().length === 0 ? <ContainedListItem data-kh-track="overview.home_nothing_due">{ui().homeNothingDue}</ContainedListItem> : null}
              </ContainedList>
              <div class="section-action"><Button data-kh-track="overview.manage_renewals" kind="ghost" size="sm" renderIcon={Renew} onClick={() => props.onNavigate("renewals")}>{ui().manageRenewals}</Button></div>
            </Layer>
            {memberAccount() ? null : <Layer withBackground class="dash-section home-side">
              <ContainedList label={ui().recentActivity} kind="disclosed" class="home-list">
                {props.events.slice(0, 5).map((item) => (
                  <ContainedListItem data-kh-track="overview.activity_open" onClick={() => props.onNavigate("notifications")}>
                    <span class="home-list__text home-list__text--activity">
                      <span class="home-list__row">
                        <strong>{item.title}</strong>
                        <time class="home-list__time" dateTime={item.occurredAt}>{new Date(item.occurredAt).toLocaleDateString()}</time>
                      </span>
                      <span class="home-list__excerpt">{item.message}</span>
                    </span>
                  </ContainedListItem>
                ))}
                {props.events.length === 0 ? <ContainedListItem data-kh-track="overview.no_activity">{ui().noActivity}</ContainedListItem> : null}
              </ContainedList>
              <div class="section-action"><Button data-kh-track="overview.view_notifications" kind="ghost" size="sm" renderIcon={Notification} onClick={() => props.onNavigate("notifications")}>{ui().viewNotifications}</Button></div>
            </Layer>}
          </Column>
        </>
      )}
    </Grid>
  );
}

function NoServices(props: { onOrder?: () => void }) {
  const ui = () => currentDashCopy().copy.strings;
  return (
    <div class="vps-empty">
      <ServerDrawing />
      <h2>{ui().noServicesYet}</h2>
      {props.onOrder ? <Button data-kh-track="no_services.choose_service" renderIcon={Add} onClick={props.onOrder}>{ui().chooseService}</Button> : null}
    </div>
  );
}

// A small rack server.
function ServerDrawing() {
  return (
    <svg class="server-drawing" viewBox="0 0 96 72" width="96" height="72" aria-hidden="true">
      {[4, 27, 50].map((y) => (
        <g>
          <rect class="server-drawing__unit" x="4" y={y} width="88" height="18" rx="5" />
          <circle class="server-drawing__light" cx="15" cy={y + 9} r="2.5" />
          <path class="server-drawing__line" d={`M24 ${y + 9}h20M66 ${y + 6}v6M72 ${y + 6}v6M78 ${y + 6}v6M84 ${y + 6}v6`} />
        </g>
      ))}
    </svg>
  );
}

function SectionHeading(props: { title: string; description: string; action?: JSX.Element }) {
  return (
    <div class="section-heading">
      <div><h2>{props.title}</h2><p>{props.description}</p></div>
      {props.action ? <div>{props.action}</div> : null}
    </div>
  );
}

function ServiceTable(props: { items: PortalItem[]; onInfo: (item: PortalItem) => void; onOpen?: (item: PortalItem) => void; compact?: boolean }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const openItem = (item: PortalItem) => {
    if (props.onOpen) return props.onOpen(item);
    if (item.url.startsWith("mailto:")) window.location.href = item.url;
    else window.open(item.url, "_blank", "noopener,noreferrer");
  };

  return (
    <TableContainer class="service-table-container">
      <Table size={(props.compact ?? false) ? "sm" : "lg"} aria-label={ui().service}>
        <TableHead>
          <TableRow>
            <TableHeader>{ui().service}</TableHeader>
            {!(props.compact ?? false) ? <TableHeader>{ui().type}</TableHeader> : null}
            <TableHeader>{ui().status}</TableHeader>
            <TableHeader>{ui().actions}</TableHeader>
          </TableRow>
        </TableHead>
        <TableBody>
          {props.items.map((item) => {
            const localized = localizedPortalItem(item, __dashCopy().locale);
            return (
            <TableRow>
              <TableCell><strong>{localized.name}</strong><span class="table-secondary">{localized.description}</span></TableCell>
              {!(props.compact ?? false) ? <TableCell><Tag size="sm" type={item.kind === "Custom" ? "purple" : "blue"}>{item.kind === "Service" ? ui().service : item.kind}</Tag></TableCell> : null}
              <TableCell><Tag class="kh-dot" size="sm" type={statusType(item)}>{item.status === "Available" ? ui().currentlyAvailable : item.status === "Coming soon" ? ui().comingSoon : ui().outOfStock}</Tag></TableCell>
              <TableCell>
                <div class="table-actions">
                  <Button data-kh-track="service_table.info" kind="ghost" size="sm" renderIcon={Information} onClick={() => props.onInfo(item)}>{ui().info}</Button>
                  <Button data-kh-track="service_table.status"
                    kind="ghost"
                    size="sm"
                    renderIcon={item.status === "Available" ? Launch : item.status === "Coming soon" ? Information : Help}
                    onClick={() => openItem(item)}
                  >
                    {item.status === "Available" ? ui().open : item.status === "Coming soon" ? ui().roadmap : ui().talkSupport}
                  </Button>
                </div>
              </TableCell>
            </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function availabilityLogos(item: PortalItem) {
  if (item.id === "shared-directadmin") return [{ src: "/service-logos/directadmin.svg", label: "DirectAdmin" }];
  if (item.id === "shared-cpanel") return [{ src: "/service-logos/cpanel.svg", label: "cPanel" }];
  if (item.id === "free-hosting") return [
    { src: "/service-logos/directadmin.svg", label: "DirectAdmin" },
    { src: "/service-logos/cpanel.svg", label: "cPanel" },
  ];
  if (item.id === "domains") return [{ src: "/globe.svg", label: tr("Domains") }];
  return [{ src: "/brand/logo_transparent_blue.png", label: "KmerHosting" }];
}

function AvailabilitySummaryCard(props: {
  title: string;
  description: string;
  count: number;
  type: "green" | "red" | "gray";
  tone: "available" | "out" | "soon";
}) {
  return (
    <Tile class={`availability-summary-card availability-summary-card--${props.tone}`}>
      <div class="availability-summary-card__top">
        <Tag size="sm" type={props.type}>{props.title}</Tag>
        <strong>{props.count}</strong>
      </div>
      <p>{props.description}</p>
    </Tile>
  );
}

function AvailabilitySection(props: {
  title: string;
  items: PortalItem[];
  type: "green" | "red" | "gray";
  onInfo: (item: PortalItem) => void;
  onOpen: (item: PortalItem) => void;
}) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;

  return (
    <section class="availability-section">
      <div class="availability-section__heading">
        <div>
          <Tag size="sm" type={props.type}>{props.title}</Tag>
          <span>{props.items.length}</span>
        </div>
      </div>

      <div class="availability-grid">
        {props.items.map((item) => {
          const localized = localizedPortalItem(item, __dashCopy().locale);
          const logos = availabilityLogos(item);
          return (
            <Tile class="availability-card">
              <div class="availability-card__top">
                <div class="availability-card__logos" aria-hidden="true">
                  {logos.map((logo) => (
                    <span class="availability-card__logo">
                      <Image src={logo.src} alt="" width={30} height={30} />
                    </span>
                  ))}
                </div>
                <Tag size="sm" type={props.type}>
                  {item.status === "Available" ? ui().currentlyAvailable : item.status === "Coming soon" ? ui().comingSoon : ui().outOfStock}
                </Tag>
              </div>

              <div class="availability-card__body">
                <h3>{localized.name}</h3>
                <p>{localized.description}</p>
              </div>

              <div class="availability-card__actions">
                <Button data-kh-track="availability.info" kind="ghost" size="sm" renderIcon={Information} onClick={() => props.onInfo(item)}>{ui().info}</Button>
                <Button data-kh-track="availability.status"
                  kind={item.status === "Available" ? "tertiary" : "ghost"}
                  size="sm"
                  renderIcon={item.status === "Available" ? Launch : item.status === "Coming soon" ? Information : Help}
                  onClick={() => props.onOpen(item)}
                >
                  {item.status === "Available" ? ui().open : item.status === "Coming soon" ? ui().roadmap : ui().talkSupport}
                </Button>
              </div>
            </Tile>
          );
        })}
      </div>
    </section>
  );
}

// Getting started is a checklist: each step turns green from the account's real data, with the
// action that completes it. Ideas for a first service stay under the list.
function GettingStarted(props: { account: DashAccount | null; loading: boolean; accountId: string; onOpen: (item: PortalItem) => void; onNavigate: (view: View) => void; onRecharge: () => void }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const [skipped, setSkipped] = createSignal(false);
  const storageKey = () => `kmerhosting_dash_onboarding_skipped_${props.accountId}`;
  const gettingStartedChoices = () => [
    { serviceId: "shared-directadmin", title: ui().hostWebsite, description: ui().hostWebsiteDescription, action: ui().viewHostingPlans, logos: [{ src: "/service-logos/directadmin.svg", label: "DirectAdmin" }] },
    { serviceId: "shared-cpanel", title: ui().useWordpress, description: ui().useWordpressDescription, action: ui().chooseCpanelHosting, logos: [{ src: "/service-logos/wordpress.svg", label: "WordPress" }, { src: "/service-logos/cpanel.svg", label: "cPanel" }] },
    { serviceId: "reseller-hosting", title: ui().startHostingCompany, description: ui().startHostingCompanyDescription, action: ui().viewResellerPlans, logos: [{ src: "/service-logos/directadmin.svg", label: tr("DirectAdmin Reseller") }] },
    { serviceId: "lxc", title: ui().runApp, description: ui().runAppDescription, action: ui().viewLxcPlans, logos: [{ src: "/brand/logo_transparent_blue.png", label: tr("VPS Hosting (LXC)") }] },
    { serviceId: "email", title: ui().createBusinessEmail, description: ui().createBusinessEmailDescription, action: ui().viewEmailPlans, logos: [{ src: "/brand/logo_transparent_blue.png", label: tr("KmerHosting Email") }] },
    { serviceId: "domains", title: ui().registerDomain, description: ui().registerDomainDescription, action: ui().findDomain, logos: [{ src: "/globe.svg", label: tr("Domains") }] },
  ];

  const [mfaOn, setMfaOn] = createSignal<boolean | null>(null);
  createEffect(on([() => storageKey()], () => setSkipped(window.localStorage.getItem(storageKey()) === "1")));
  onMount(() => {
    let active = true;
    void supabaseBrowser.auth.mfa.listFactors()
      .then(({ data }) => { if (active) setMfaOn(Boolean(data?.totp?.some((factor) => factor.status === "verified"))); })
      .catch(() => { if (active) setMfaOn(false); });
    onCleanup(() => { active = false; });
  });

  const profile = () => props.account?.profile;
  const services = () => props.account?.services ?? [];
  const steps = (): Array<{ id: string; title: string; description: string; done: boolean; action: string; run: () => void }> => [
    { id: "email", title: tr("Verify your email address"), description: tr("Confirm the address we use for invoices, renewals and security alerts."), done: Boolean(props.account?.user.emailVerifiedAt), action: tr("Open settings"), run: () => props.onNavigate("account") },
    { id: "profile", title: tr("Complete your profile"), description: tr("Add your full name, phone number and country so invoices carry the right details."), done: Boolean(profile()?.fullName?.trim() && profile()?.phone?.trim() && profile()?.country?.trim()), action: tr("Edit profile"), run: () => props.onNavigate("account") },
    { id: "mfa", title: tr("Turn on two-factor authentication"), description: tr("Protect your account with a code from an authenticator app."), done: mfaOn() === true, action: tr("Open security"), run: () => props.onNavigate("account-security") },
    { id: "credit", title: tr("Make your first top-up"), description: tr("Add credit in USD. Every service and renewal is paid from it."), done: (props.account?.credit.balanceCents ?? 0) > 0 || services().length > 0, action: tr("Add credit"), run: props.onRecharge },
    { id: "service", title: tr("Order your first service"), description: tr("Hosting, a VPS Server, email or a domain: pick what you need below."), done: services().length > 0, action: tr("See services"), run: () => document.getElementById("getting-started-ideas")?.scrollIntoView({ behavior: "smooth", block: "start" }) },
    { id: "domain", title: tr("Get a domain"), description: tr("Register a domain or connect one you already own."), done: services().some((service) => service.category.toLowerCase().includes("domain")), action: tr("Find a domain"), run: () => props.onNavigate("domains") },
  ];
  const doneCount = () => steps().filter((step) => step.done).length;

  const skipForNow = () => {
    window.localStorage.setItem(storageKey(), "1");
    setSkipped(true);
    props.onNavigate("overview");
  };

  return (
    <div class="getting-started getting-started--checklist">
      <Tile class="getting-started-checklist">
        <SectionHeading
          title={tr("Set up your account")}
          description={doneCount() === steps().length ? tr("Everything is done. Your account is ready.") : tr("Finish these steps to get the most out of KmerHosting.")}
          action={<Button data-kh-track="getting_started.back_overview" kind="ghost" size="sm" onClick={skipForNow}>{skipped() ? ui().backOverview : ui().skipForNow}</Button>}
        />
        <ProgressBar
          label={tr("{done} of {total} steps done", { done: doneCount(), total: steps().length })}
          value={props.loading ? 0 : doneCount()}
          max={steps().length}
          status={doneCount() === steps().length ? "finished" : "active"}
          size="small"
        />
        <ol class="getting-started-steps">
          {steps().map((step) => (
            <li class={`getting-started-step${step.done ? " is-done" : ""}`}>
              {step.done
                ? <CheckmarkFilled class="getting-started-step__icon" size={20} aria-label={tr("Done")} />
                : <CircleDash class="getting-started-step__icon" size={20} aria-label={tr("To do")} />}
              <div class="getting-started-step__text">
                <strong>{step.title}</strong>
                <span>{step.description}</span>
              </div>
              {step.done ? null : <Button data-kh-track={menuKey(step.id, "getting_started.step")} kind="tertiary" size="sm" onClick={step.run}>{step.action}</Button>}
            </li>
          ))}
        </ol>
      </Tile>

      <section id="getting-started-ideas" class="getting-started-ideas">
        <SectionHeading title={ui().whatToDo} description={ui().gettingStartedDescription} />
        <Grid fullWidth class="getting-started-grid">
          {gettingStartedChoices().map((choice) => {
            const service = serviceCatalogItem(choice.serviceId);
            if (!service) return null;
            return (
              <Column sm={4} md={4} lg={5}>
                <Tile class="getting-started-card">
                  <div class="getting-started-card__logos" aria-label={`${choice.title} technology`}>
                    {choice.logos.map((logo) => <span class="getting-started-card__logo-chip"><img src={logo.src} alt="" width="32" height="32" /><span>{logo.label}</span></span>)}
                  </div>
                  <h3>{choice.title}</h3>
                  <p>{choice.description}</p>
                  <Button data-kh-track={menuKey(choice.serviceId, "getting_started.idea")} kind="ghost" size="sm" renderIcon={Launch} onClick={() => props.onOpen(service)}>{choice.action}</Button>
                </Tile>
              </Column>
            );
          })}
        </Grid>
      </section>
    </div>
  );
}

function serviceCatalogItem(id: string) {
  return services.find((item) => item.id === id);
}

function DeveloperToolsCatalog(props: { items: PortalItem[]; onInfo: (item: PortalItem) => void; onOpen: (item: PortalItem) => void }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;

  return (
    <section class="developer-tools-section">
      <SectionHeading
        title={ui().chooseDeveloperInterface}
        description={ui().chooseDeveloperInterfaceDescription}
      />
      <Grid fullWidth class="developer-tools-grid">
        {props.items.map((item) => {
          const localized = localizedPortalItem(item, __dashCopy().locale);
          return (
            <Column sm={4} md={4} lg={8}>
              <Tile class="developer-tool-card">
                <div class="developer-tool-card__top">
                  <div class="developer-tool-card__brand">
                    <Image src="/brand/logo_transparent_blue.png" alt="" width={44} height={44} />
                  </div>
                  <Tag class="kh-dot" size="sm" type={statusType(item)}>{ui().currentlyAvailable}</Tag>
                </div>

                <div class="developer-tool-card__body">
                  <p class="developer-tool-card__eyebrow">{ui().officialDeveloperTool}</p>
                  <h2>{localized.name}</h2>
                  <p>{localized.description}</p>

                  <div class="developer-tool-card__support">
                    <span>{developerEcosystemTitle(item.id, ui())}</span>
                    <DeveloperToolLogos itemId={item.id} compact />
                  </div>

                  <ul class="developer-tool-card__notes">
                    {localized.notes.slice(0, 2).map((note) => <li>{note}</li>)}
                  </ul>
                </div>

                <div class="developer-tool-card__actions">
                  <Button data-kh-track="developer_tools_catalog.info" kind="secondary" size="sm" renderIcon={Information} onClick={() => props.onInfo(item)}>{ui().info}</Button>
                  <Button data-kh-track="developer_tools_catalog.open_documentation" size="sm" renderIcon={Launch} onClick={() => props.onOpen(item)}>{ui().openDocumentation}</Button>
                </div>
              </Tile>
            </Column>
          );
        })}
      </Grid>
    </section>
  );
}

function Catalog(props: { title: string; description: string; items: PortalItem[]; onInfo: (item: PortalItem) => void; onOpen?: (item: PortalItem) => void }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const [query, setQuery] = createSignal("");
  const filtered = createMemo(() => {
    const normalized = query().trim().toLowerCase();
    if (!normalized) return props.items;
    return props.items.filter((item) => `${item.name} ${item.description} ${item.kind} ${item.status}`.toLowerCase().includes(normalized));
  });

  return (
    <Layer withBackground class="dash-section">
      <SectionHeading title={props.title} description={props.description} />
      <Search
        id={`catalog-search-${props.title.toLowerCase().replaceAll(" ", "-")}`}
        class="catalog-search"
        labelText={`${ui().search} ${props.title}`}
        placeholder={`${ui().search} ${props.title.toLowerCase()}`}
        value={query()}
        onChange={(event) => setQuery(event.target.value)}
      />
      {filtered().length ? <ServiceTable items={filtered()} onInfo={props.onInfo} onOpen={props.onOpen} /> : <InlineNotification kind="info" lowContrast hideCloseButton title={ui().noMatching} subtitle={ui().tryDifferent} />}
    </Layer>
  );
}



export function CustomServices(props: { records: CustomServiceRecord[]; loading: boolean }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  

  return <>{(props.loading) ? (<DataTableSkeleton columnCount={4} rowCount={4} showHeader showToolbar={false} />) : ((
    <Layer withBackground class="dash-section">
      <SectionHeading title={ui().yourServices} description={ui().recentActivityDescription} />
      {!props.records.length ? (
        <InlineNotification kind="info" lowContrast hideCloseButton title={ui().noServicesYet} subtitle={ui().noAttachedServices} />
      ) : (
        <Accordion align="start">
          {props.records.map((record) => {
            const details = Object.entries(record.details || {}).filter(([, value]) => value !== null && value !== undefined && value !== "");
            return (
              <AccordionItem data-kh-track="custom_services.details" title={`${record.name} (${serviceTypeLabel(record.service_type)})`}>
                <div class="custom-service-detail">
                  <div class="custom-service-detail__status">
                    <Tag class="kh-dot" type={customStatusType(record.status)}>{record.status.replace("_", " ")}</Tag>
                    <p>{record.summary}</p>
                  </div>
                  {details.length ? (
                    <StructuredListWrapper isCondensed aria-label={`${record.name} details`}>
                      <StructuredListHead>
                        <StructuredListRow head>
                          <StructuredListCell head>{ui().property}</StructuredListCell>
                          <StructuredListCell head>{ui().value}</StructuredListCell>
                        </StructuredListRow>
                      </StructuredListHead>
                      <StructuredListBody>
                        {details.map(([key, value]) => (
                          <StructuredListRow>
                            <StructuredListCell>{serviceDetailLabel(key)}</StructuredListCell>
                            <StructuredListCell>{serviceDetailValue(value)}</StructuredListCell>
                          </StructuredListRow>
                        ))}
                      </StructuredListBody>
                    </StructuredListWrapper>
                  ) : null}
                </div>
              </AccordionItem>
            );
          })}
        </Accordion>
      )}
    </Layer>
  ))}</>;
}

function PortalItemModal(props: { item: PortalItem | null; onClose: () => void; onOpen: (item: PortalItem) => void }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const promptCopy = () => developerPromptCopy(__dashCopy().locale);
  const [copied, setCopied] = createSignal<string | null>(null);
  
  const localized = () => localizedPortalItem(props.item!, __dashCopy().locale);

  const openItem = () => {
    props.onOpen(props.item!);
    props.onClose();
  };

  const copy = async (label: string, code: string) => {
    await navigator.clipboard?.writeText(code);
    setCopied(label);
  };

  return <>{(!props.item) ? (null) : ((
    <ComposedModal data-kh-track="portal_item_modal.window" open onClose={props.onClose} size="lg">
      <ModalHeader label={`${props.item.kind}, ${props.item.status}`} title={localized().name} />
      <ModalBody class="portal-item-modal">
        {props.item.kind === "Developer tool" ? (
          <div class="portal-item-modal__developer-summary">
            <div class="portal-item-modal__developer-brand">
              <Image src="/brand/logo_transparent_blue.png" alt="" width={52} height={52} />
              <div>
                <span>{ui().officialDeveloperTool}</span>
                <strong>{localized().name}</strong>
              </div>
            </div>
            <div>
              <p class="portal-item-modal__ecosystem-title">{developerEcosystemTitle(props.item.id, ui())}</p>
              <DeveloperToolLogos itemId={props.item.id} />
            </div>
          </div>
        ) : null}
        <p class="portal-item-modal__lead">{localized().preview}</p>
        <h3>{props.item.kind === "Developer tool" ? ui().whatSupports : ui().whatDo}</h3>
        <StructuredListWrapper isCondensed aria-label={`${localized().name} details`}>
          <StructuredListBody>
            {localized().notes.map((note) => <StructuredListRow><StructuredListCell>{note}</StructuredListCell></StructuredListRow>)}
          </StructuredListBody>
        </StructuredListWrapper>
        {["mcp", "sdk", "developer-api"].includes(props.item.id) ? (
          <div class="integration-setup developer-ai-prompts">
            <h3>{promptCopy().heading}</h3>
            <p class="table-secondary">{promptCopy().description}</p>
            <Tabs>
              <TabList aria-label={promptCopy().ariaLabel.replace("{{name}}", localized().name)}>
                {aiPromptClients.map((client) => <Tab data-kh-track="portal_item_modal.ai_client_tab">{client}</Tab>)}
              </TabList>
              <TabPanels>
                {aiPromptClients.map((client) => {
                  const prompt = developerAiPrompt(props.item!, client, __dashCopy().locale);
                  const key = `prompt-${props.item!.id}-${client}`;
                  return <TabPanel><div class="setup-code"><div class="setup-code__block"><pre>{prompt}</pre><Button data-kh-track="portal_item_modal.copy" kind="ghost" size="sm" renderIcon={Copy} onClick={() => void copy(key, prompt)}>{copied() === key ? ui().copied : client === "Others" ? developerOtherClientCopy(__dashCopy().locale).copyLabel : promptCopy().copyFor.replace("{{client}}", client)}</Button></div></div></TabPanel>;
                })}
              </TabPanels>
            </Tabs>
          </div>
        ) : null}
        {props.item.setup?.length ? (
          <div class="integration-setup">
            <h3>{ui().quickSetup}</h3>
            {props.item.setup.length > 1 ? (
              <Tabs>
                <TabList aria-label={ui().setupMethods.replace("{{name}}", localized().name)}>
                  {props.item.setup.map((setup) => <Tab data-kh-track="portal_item_modal.setup_tab">{setup.label}</Tab>)}
                </TabList>
                <TabPanels>
                  {props.item.setup.map((setup) => <TabPanel><SetupCode setup={setup} copied={copied()} onCopy={copy} /></TabPanel>)}
                </TabPanels>
              </Tabs>
            ) : <SetupCode setup={props.item.setup[0]} copied={copied()} onCopy={copy} />}
          </div>
        ) : null}
      </ModalBody>
      <ModalFooter>
        <Button data-kh-track="portal_item_modal.close" kind="secondary" onClick={props.onClose}>{ui().close}</Button>
        {props.item.githubUrl ? <Button data-kh-track="portal_item_modal.github" kind="tertiary" renderIcon={Launch} href={props.item.githubUrl} target="_blank" rel="noreferrer">{ui().github}</Button> : null}
        <Button data-kh-track="portal_item_modal.open" renderIcon={props.item.status === "Available" ? Launch : Information} onClick={openItem}>
          {props.item.status === "Available" ? props.item.kind === "Developer tool" ? ui().openDocumentation : ui().openPortal : props.item.status === "Coming soon" ? ui().roadmap : ui().contactSupport}
        </Button>
      </ModalFooter>
    </ComposedModal>
  ))}</>;
}

function SetupCode(props: { setup: NonNullable<PortalItem["setup"]>[number]; copied: string | null; onCopy: (label: string, code: string) => Promise<void> }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  return (
    <div class="setup-code">
      <p>{props.setup.description}</p>
      {props.setup.code ? <div class="setup-code__block"><pre>{props.setup.code}</pre><Button data-kh-track="portal_item_modal.setup_copy" kind="ghost" size="sm" renderIcon={Copy} onClick={() => void props.onCopy(props.setup.label, props.setup.code!)}>{props.copied === props.setup.label ? ui().copied : ui().copy}</Button></div> : null}
    </div>
  );
}

function RechargeStatusModal(props: { open: boolean; invoiceId: string | null; returnStatus: string | null; returnReason: string | null; onClose: () => void }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const [status, setStatus] = createSignal<RechargeStatusValue>("loading");
  const [failureReason, setFailureReason] = createSignal<string | null>(null);
  const [continueUrl, setContinueUrl] = createSignal<string | null>(null);
  const [refreshKey, setRefreshKey] = createSignal(0);

  createEffect(on([() => props.open, () => props.invoiceId, () => props.returnStatus, () => props.returnReason, refreshKey], () => {
    if (!props.open || !props.invoiceId) return;
    let active = true;
    let timer: number | undefined;
    let attempts = 0;
    setStatus("loading");
    setFailureReason(null);
    setContinueUrl(null);

    const loadStatus = async () => {
      attempts += 1;
      try {
        const result = await dashAuth<RechargeStatusResponse>("/account/camerpay/status", { invoiceId: props.invoiceId, ...(props.returnStatus ? { returnStatus: props.returnStatus } : {}), ...(props.returnReason ? { returnReason: props.returnReason } : {}) });
        if (!active) return;
        setStatus(result.status);
        setFailureReason(result.failureReason);
        setContinueUrl(result.continueUrl);
        if (["pending", "processing"].includes(result.status) && attempts < 13) {
          timer = window.setTimeout(() => void loadStatus(), 5_000);
        }
      } catch (error) {
        if (!active) return;
        const terminalReturnStatus = ["failed", "cancelled", "refunded"].includes(props.returnStatus || "") ? props.returnStatus as RechargeStatusValue : null;
        setStatus(error instanceof DashAuthError && error.code === "topup_not_found" ? "not_found" : terminalReturnStatus || "unknown");
        setFailureReason(error instanceof Error ? error.message : null);
      }
    };

    void loadStatus();
    onCleanup(() => {
      active = false;
      if (timer) window.clearTimeout(timer);
    });
  }));

  const notification = () => status() === "completed"
    ? { kind: "success" as const, title: ui().rechargeStatusSuccess, subtitle: continueUrl() ? tr("The payment was confirmed and added to your balance.") : ui().rechargeStatusSuccessDescription }
    : status() === "pending" || status() === "processing"
      ? { kind: "warning" as const, title: ui().rechargeStatusPending, subtitle: ui().rechargeStatusPendingDescription }
      : status() === "failed"
        ? { kind: "error" as const, title: ui().rechargeStatusFailed, subtitle: failureReason() || ui().rechargeStatusFailedDescription }
        : status() === "cancelled"
          ? { kind: "error" as const, title: ui().rechargeStatusCancelled, subtitle: ui().rechargeStatusCancelledDescription }
          : status() === "refunded"
            ? { kind: "warning" as const, title: ui().rechargeStatusRefunded, subtitle: ui().rechargeStatusRefundedDescription }
            : status() === "not_found"
              ? { kind: "error" as const, title: ui().rechargeStatusNotFound, subtitle: ui().rechargeStatusNotFoundDescription }
              : { kind: "error" as const, title: ui().rechargeStatusUnknown, subtitle: failureReason() || ui().rechargeStatusUnknownDescription };

  return (
    <ComposedModal data-kh-track="recharge_status_modal.recharge_status_title" open={props.open} onClose={props.onClose} size="sm">
      <ModalHeader title={ui().rechargeStatusTitle} label={continueUrl() ? tr("KmerHosting balance") : ui().accountCredit} closeModal={props.onClose} />
      <ModalBody>
        {status() === "loading" ? <SectionSkeleton lines={2} /> : <InlineNotification kind={notification().kind} lowContrast hideCloseButton title={notification().title} subtitle={notification().subtitle} />}
      </ModalBody>
      <ModalFooter>
        <Button data-kh-track="recharge_status_modal.recharge_status_close" kind="secondary" onClick={props.onClose}>{ui().rechargeStatusClose}</Button>
        {status() === "completed" && continueUrl() ? <Button data-kh-track="recharge_status_modal.continue_purchase" onClick={() => window.location.assign(continueUrl()!)}>{tr("Continue purchase")}</Button> : null}
        {status() !== "completed" && status() !== "not_found" ? <Button data-kh-track="recharge_status_modal.recharge_status_refresh" onClick={() => setRefreshKey((value) => value + 1)}>{ui().rechargeStatusRefresh}</Button> : null}
      </ModalFooter>
    </ComposedModal>
  );
}


// The direct KmerHosting Stripe checkout stays wired but is not offered for now:
// the Stripe option in the recharge window goes through CamerPay.
const directStripeRechargeVisible = false;
// Saved cards ("Add a card", automatic card renewals) use the same direct Stripe integration.
// Hidden until the live Stripe keys are in place; the code and backend stay as they are.
const savedCardsVisible = false;
// Smallest recharge accepted, in USD. The payment function enforces the same floor.
const minRechargeUsd = 5;

// One-click amounts in the recharge window; any amount from $5 to $5,000 can still be typed.
const rechargePresetsUsd = [5, 10, 25, 50, 100];

function RechargeModal(props: {
  open: boolean;
  onClose: () => void;
  onCreateLink: (amountUsd: string, gateway: RechargeGateway, continueUrl: string | null, paymentCountry: string | null, paymentCurrency: string | null, retryOf: string[]) => Promise<{ payUrl: string; invoiceId: string; status: string }>;
  onSupport: () => void;
  initialAmount?: string;
  continueUrl?: string | null;
  /** Failed top-ups this recharge settles (Recharges tab, failed top-up reminder). */
  retryOf?: string[];
}) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const cardEnabled = createCardPayments();
  const [amountUsd, setAmountUsd] = createSignal((props.initialAmount ?? ""));
  const [gateway, setGateway] = createSignal<RechargeGateway>("camerpay");
  const [payUrl, setPayUrl] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  createToastWhen(error, (value) => ({ kind: "error", title: ui().rechargeFailed, subtitle: value }), () => setError(null));
  const numericAmount = () => Number(amountUsd());
  const amountInvalid = () => !/^\d+(?:\.\d{1,2})?$/.test(amountUsd().trim()) || !Number.isFinite(numericAmount()) || numericAmount() < minRechargeUsd || numericAmount() > 5000;

  const reset = () => {
    setAmountUsd("");
    setGateway("camerpay");
    setPayUrl(null);
    setSubmitting(false);
    setError(null);
    props.onClose();
  };

  const generateLink = async () => {
    if (amountInvalid()) return;
    setSubmitting(true);
    setError(null);
    try {
      // Mobile Money (NotchPay) only takes payments from Cameroon in XAF, so there is nothing to choose.
      const result = await props.onCreateLink(amountUsd().trim(), gateway(), (props.continueUrl ?? null), gateway() === "stripe" ? null : "CM", gateway() === "stripe" ? null : "XAF", props.retryOf ?? []);
      setPayUrl(result.payUrl);
      // Opened only once the link exists. Creating it can take long enough for the browser to
      // treat the new tab as a pop-up and block it (always the case in Safari): the payment
      // page then opens in this tab, and the provider sends the customer back here afterwards.
      const paymentTab = window.open(result.payUrl, "_blank");
      if (paymentTab) paymentTab.opener = null;
      else window.location.assign(result.payUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : ui().rechargeFailed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ComposedModal data-kh-track="recharge_modal.top_up_balance" open={props.open} onClose={reset} size="md" class="recharge-dialog">
      <ModalHeader title={props.continueUrl ? tr("Top up your balance") : ui().rechargeTitle} label={props.continueUrl ? tr("KmerHosting balance") : ui().accountCredit} closeModal={reset} />
      <ModalBody class="recharge-modal">
        {payUrl() ? (
          <>
            <InlineNotification kind="success" lowContrast hideCloseButton title={ui().paymentLinkReady} />
            <TextInput id="recharge-payment-link" labelText={ui().openPaymentPage} value={payUrl()!} readOnly />
          </>
        ) : (
          <>
            <fieldset class="recharge-section">
              <legend class="recharge-section__label">{ui().rechargeAmountLabel}</legend>
              <div class="recharge-presets" role="group" aria-label={ui().rechargeAmountLabel}>
                {rechargePresetsUsd.map((preset) => (
                  <Button data-kh-notrack
                    size="sm"
                    kind={Number(amountUsd()) === preset ? "primary" : "tertiary"}
                    aria-pressed={Number(amountUsd()) === preset}
                    onClick={() => setAmountUsd(String(preset))}
                  >
                    ${preset}
                  </Button>
                ))}
              </div>
              <div class="recharge-amount">
                <span class="recharge-amount__currency" aria-hidden="true">$</span>
                <TextInput
                  id="recharge-amount-usd"
                  labelText={ui().rechargeAmountLabel}
                  hideLabel
                  helperText={ui().rechargeAmountHelpGeneric}
                  value={amountUsd()}
                  inputMode="decimal"
                  placeholder="25.00"
                  invalid={Boolean(amountUsd()) && amountInvalid()}
                  invalidText={ui().amountRequired}
                  onChange={(event) => setAmountUsd(event.target.value.replace(/[^0-9.]/g, ""))}
                />
              </div>
            </fieldset>
            <fieldset class="recharge-section">
              <legend class="recharge-section__label">{ui().rechargeMethodsGeneric}</legend>
              <div class="recharge-methods" role="radiogroup" aria-label={ui().rechargeMethodsGeneric}>
                {rechargeMethods(ui(), directStripeRechargeVisible && cardEnabled() ? cardCopy(__dashCopy().locale).gateway : null).map((method) => (
                  <RadioTile data-kh-track="recharge_modal.payment_methods_svg"
                    id={`recharge-method-${method.id}`}
                    name="recharge-method"
                    value={method.id}
                    checked={gateway() === method.id}
                    onChange={() => setGateway(method.id)}
                    class="recharge-method"
                  >
                    <span class="recharge-method__body">
                      <span class="recharge-method__text">
                        <strong>{method.title}</strong>
                        {method.detail ? <span>{method.detail}</span> : null}
                      </span>
                      <span class="recharge-method__logos" aria-hidden="true">
                        {method.logos.map((file) => <img src={`/payment-methods/${file}.svg`} alt="" loading="lazy" />)}
                      </span>
                    </span>
                  </RadioTile>
                ))}
              </div>
            </fieldset>
            <p class="recharge-support-note">
              {ui().rechargeSupportBeforeLink}{" "}
              <Button data-kh-track="recharge_modal.recharge_support_email" kind="ghost" size="sm" class="recharge-support-link" onClick={props.onSupport}>{ui().rechargeSupportEmail}</Button>
            </p>
          </>
        )}
      </ModalBody>
      <ModalFooter>
        <Button data-kh-track="recharge_modal.close" kind="secondary" onClick={reset}>{ui().close}</Button>
        {payUrl() ? (
          <Button data-kh-track="recharge_modal.open_payment_page" renderIcon={Launch} onClick={() => window.open(payUrl()!, "_blank", "noopener,noreferrer")}>{ui().openPaymentPage}</Button>
        ) : (
          <Button data-kh-track="recharge_modal.generate_payment_link" disabled={submitting() || amountInvalid()} onClick={() => void generateLink()}>{submitting() ? ui().generatingPaymentLink : amountInvalid() ? ui().generatePaymentLink : `${ui().generatePaymentLink}: $${numericAmount().toFixed(2)}`}</Button>
        )}
      </ModalFooter>
    </ComposedModal>
  );
}

function Credit(props: {
  cents: number;
  updatedAt: string | null;
  analysis: AccountAnalysis | null;
  onRequest: () => void;
  onNavigate: (view: View) => void;
}) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const debt = () => props.analysis?.account.outstandingDebtUsd ?? 0;
  const howItWorks = () => [
    { icon: Wallet, title: ui().creditWorksOne, text: ui().creditWorksOneText },
    { icon: Renew, title: ui().creditWorksTwo, text: ui().creditWorksTwoText },
    { icon: Receipt, title: ui().creditWorksThree, text: ui().creditWorksThreeText },
  ];
  return (
    <Grid fullWidth narrow class="credit-page">
      <Column sm={4} md={8} lg={16} class="credit-page__cell">
        {/* One compact strip: balance, debt and paid total side by side, actions on the right. */}
        <section class="credit-summary" aria-label={ui().availableAccountCredit}>
          <div class="credit-summary__item credit-summary__item--main">
            <span class="credit-summary__label">{ui().availableAccountCredit}</span>
            <strong class="credit-summary__value">{currency(props.cents)}</strong>
          </div>
          <div class={debt() > 0 ? "credit-summary__item credit-summary__item--debt" : "credit-summary__item"}>
            <span class="credit-summary__label">{ui().outstandingDebt}</span>
            <strong class="credit-summary__value">{props.analysis ? currency(Math.round(debt() * 100)) : "—"}</strong>
          </div>
          <div class="credit-summary__actions">
            <Button data-kh-track="credit.purchase_credit" size="sm" renderIcon={Add} onClick={props.onRequest}>{ui().purchaseCredit}</Button>
            <Button data-kh-track="credit.invoices_receipts" size="sm" kind="ghost" renderIcon={Receipt} onClick={() => props.onNavigate("billing-documents")}>{ui().invoicesReceipts}</Button>
          </div>
        </section>
      </Column>
      {savedCardsVisible && !memberAccount() ? (
        <Column sm={4} md={8} lg={16} class="credit-page__cell">
          <SavedCards locale={__dashCopy().locale} />
        </Column>
      ) : null}
      <Column sm={4} md={8} lg={16} class="credit-page__cell">
        <CreditHistory locale={__dashCopy().locale} />
      </Column>
      <Column sm={4} md={8} lg={16} class="credit-page__cell">
        <h2 class="credit-page__heading">{ui().howCreditWorks}</h2>
        <div class="credit-page__how">
          {howItWorks().map((item) => (
            <Tile class="credit-how">
              <item.icon size={24} aria-hidden="true" />
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </Tile>
          ))}
        </div>
      </Column>
      {analysisCashback(props.analysis) ? (
        <Column sm={4} md={8} lg={16} class="credit-page__cell">
          <CashbackProgress cashback={analysisCashback(props.analysis)!} />
        </Column>
      ) : null}
    </Grid>
  );
}

function analysisCashback(analysis: AccountAnalysis | null) {
  return analysis?.cashback ?? analysis?.account.cashback ?? null;
}

/** Quiet progress line at the end of the credit page: 10% back after $200 spent within 12 months. */
function CashbackProgress(props: { cashback: SpendingCashback }) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const money = (value: number) => currency(Math.round(value * 100));
  const ratio = () => Math.min(1, props.cashback.spentUsd / props.cashback.thresholdUsd);
  return (
    <section class="cashback-progress" aria-label={ui().cashbackTitle}>
      <div class="cashback-progress__head">
        <span class="cashback-progress__title">{ui().cashbackTitle}</span>
        <span class="cashback-progress__value">
          {ui().cashbackProgress.replace("{{spent}}", money(props.cashback.spentUsd)).replace("{{threshold}}", money(props.cashback.thresholdUsd))}
        </span>
      </div>
      <div class="cashback-progress__bar" role="progressbar" aria-valuemin={0} aria-valuemax={props.cashback.thresholdUsd} aria-valuenow={Math.round(props.cashback.spentUsd * 100) / 100}>
        <span style={{ "inline-size": `${ratio() * 100}%` }} />
      </div>
      <p class="cashback-progress__note">
        {ui().cashbackRule.replace("{{percent}}", String(props.cashback.percent)).replace("{{threshold}}", money(props.cashback.thresholdUsd))}
        {props.cashback.cycleEndsAt ? ` ${ui().cashbackEnds.replace("{{date}}", new Date(props.cashback.cycleEndsAt).toLocaleDateString(__dashCopy().locale, { year: "numeric", month: "short", day: "numeric" }))}.` : ""}
        {props.cashback.earnedUsd > 0 ? ` ${ui().cashbackEarned.replace("{{amount}}", money(props.cashback.earnedUsd))}.` : ""}
      </p>
    </section>
  );
}

const BILLING_ZIP_MAX = 100;

function BillingDocuments(props: {
  documents: BillingDocument[];
  loading: boolean;
  onDownload: (document: BillingDocument) => Promise<void>;
}) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const __notifications = useNotifications();
  const [query, setQuery] = createSignal("");
  const [kind, setKind] = createSignal<"" | BillingDocument["kind"]>("");
  const [year, setYear] = createSignal("");
  const [product, setProduct] = createSignal("");
  const [status, setStatus] = createSignal("");
  const [dateFrom, setDateFrom] = createSignal("");
  const [dateTo, setDateTo] = createSignal("");
  const [zipProgress, setZipProgress] = createSignal<{ done: number; total: number } | null>(null);

  const years = createMemo(() => Array.from(new Set(props.documents.map((document) => String(new Date(document.issued_at).getFullYear())))).sort().reverse());
  const kinds = createMemo(() => Array.from(new Set(props.documents.map((document) => document.kind))));
  const products = createMemo(() => Array.from(new Set(props.documents.map((document) => document.product).filter(Boolean))).sort());
  const statuses = createMemo(() => Array.from(new Set(props.documents.map((document) => document.status).filter(Boolean))).sort());
  const kindLabel = (value: string) => ui()[`billingKind_${value}`] || value.replace("_", " ");
  const shown = createMemo(() => {
    const needle = query().trim().toLowerCase();
    return props.documents.filter((document) => {
      if (kind() && document.kind !== kind()) return false;
      if (product() && document.product !== product()) return false;
      if (status() && document.status !== status()) return false;
      if (year() && String(new Date(document.issued_at).getFullYear()) !== year()) return false;
      const issued = document.issued_at.slice(0, 10);
      if (dateFrom() && issued < dateFrom()) return false;
      if (dateTo() && issued > dateTo()) return false;
      return !needle || `${document.number} ${document.product} ${document.description}`.toLowerCase().includes(needle);
    });
  });
  const groups = createMemo(() => groupDocuments(shown()));
  const totals = createMemo(() => billingTotals(groups()));
  const groupLabel = (group: BillingDocument[]) => group.length > 1 ? tr("Invoice and receipt") : isTopup(group[0]) ? tr("Account top-up") : kindLabel(group[0].kind);
  const suffix = () => [year(), kind(), product(), status()].filter(Boolean).join("-") || "all";

  const exportCsv = () => {
    const header = ["Number", "Type", "Product", "Description", "Status", "Amount (USD)", "Issued"];
    const rows = shown().map((document) => [
      document.number, document.kind, document.product, document.description, document.status,
      microsToDecimal(document.amount_usd_micros), new Date(document.issued_at).toISOString().slice(0, 10),
    ]);
    const csv = buildCsv(header, rows);
    saveBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `kmerhosting-billing-${suffix()}.csv`);
  };

  const downloadZip = async () => {
    const batch = shown().slice(0, BILLING_ZIP_MAX);
    if (!batch.length) return;
    setZipProgress({ done: 0, total: batch.length });
    try {
      const { buildZip } = await import("@/lib/zip");
      const entries = [];
      for (const [index, document] of batch.entries()) {
        const result = await dashDownload("/account/billing-documents/download", { documentId: document.id });
        entries.push({ name: `${document.number}.pdf`, data: new Uint8Array(await result.blob.arrayBuffer()), date: new Date(document.issued_at) });
        setZipProgress({ done: index + 1, total: batch.length });
      }
      saveBlob(buildZip(entries), `kmerhosting-billing-${suffix()}.zip`);
      if (shown().length > BILLING_ZIP_MAX) __notifications.notify({ kind: "info", title: ui().billingZipLimited.replace("{{count}}", String(BILLING_ZIP_MAX)) });
    } catch (error) {
      __notifications.notify({ kind: "error", title: ui().billingZipFailed, subtitle: error instanceof Error ? error.message : undefined });
    } finally {
      setZipProgress(null);
    }
  };

  
  const kindItems = () => [{ id: "", label: ui().billingAllTypes }, ...kinds().map((id) => ({ id, label: kindLabel(id) }))];
  const yearItems = () => [{ id: "", label: ui().billingAllYears }, ...years().map((id) => ({ id, label: id }))];
  const productItems = () => [{ id: "", label: ui().billingAllProducts }, ...products().map((id) => ({ id, label: id }))];
  const statusItems = () => [{ id: "", label: ui().billingAllStatuses }, ...statuses().map((id) => ({ id, label: id }))];
  return <>{(props.loading) ? (<Layer withBackground class="dash-section" aria-busy="true"><DataTableSkeleton columnCount={6} rowCount={5} showHeader showToolbar={false} /></Layer>) : ((
    <Layer withBackground class="dash-section">
      <SectionHeading
        title={props.documents.length ? ui().billingDocuments.replace("{{count}}", String(props.documents.length)).replace("{{plural}}", props.documents.length === 1 ? "" : "s") : ui().noBillingDocuments}
        description={ui().billingDocumentsDescription}
        action={props.documents.length ? (
          <div class="table-actions">
            <Button data-kh-track="billing_documents.billing_export_csv" kind="ghost" size="sm" renderIcon={Download} disabled={!shown().length} onClick={exportCsv}>{ui().billingExportCsv}</Button>
            <Button data-kh-track="billing_documents.billing_download_zip" kind="ghost" size="sm" renderIcon={Download} disabled={!shown().length || Boolean(zipProgress())} onClick={() => void downloadZip()}>
              {zipProgress() ? ui().billingZipProgress.replace("{{done}}", String(zipProgress()!.done)).replace("{{total}}", String(zipProgress()!.total)) : ui().billingDownloadZip}
            </Button>
          </div>
        ) : undefined}
      />
      {props.documents.length ? (
        <div class="list-filters list-filters--labelled">
          <Dropdown data-kh-track="billing_documents.billing_all_types" id="billing-kind" size="sm" titleText={ui().type} hideLabel label={ui().billingAllTypes} items={kindItems()} itemToString={(item) => item?.label || ""} selectedItem={kindItems().find((item) => item.id === kind()) || kindItems()[0]} onChange={({ selectedItem }) => setKind((selectedItem?.id || "") as ReturnType<typeof kind>)} />
          <Dropdown data-kh-track="billing_documents.billing_all_years" id="billing-year" size="sm" titleText={ui().date} hideLabel label={ui().billingAllYears} items={yearItems()} itemToString={(item) => item?.label || ""} selectedItem={yearItems().find((item) => item.id === year()) || yearItems()[0]} onChange={({ selectedItem }) => setYear(selectedItem?.id || "")} />
          <Dropdown data-kh-track="billing_documents.billing_all_products" id="billing-product" size="sm" titleText={ui().product} hideLabel label={ui().billingAllProducts} items={productItems()} itemToString={(item) => item?.label || ""} selectedItem={productItems().find((item) => item.id === product()) || productItems()[0]} onChange={({ selectedItem }) => setProduct(selectedItem?.id || "")} />
          <Dropdown data-kh-track="billing_documents.billing_all_statuses" id="billing-status" size="sm" titleText={ui().status} hideLabel label={ui().billingAllStatuses} items={statusItems()} itemToString={(item) => item?.label || ""} selectedItem={statusItems().find((item) => item.id === status()) || statusItems()[0]} onChange={({ selectedItem }) => setStatus(selectedItem?.id || "")} />
          <TextInput id="billing-date-from" size="sm" type="date" labelText={ui().billingDateFrom} value={dateFrom()} max={dateTo() || undefined} onChange={(event) => setDateFrom(event.target.value)} />
          <TextInput id="billing-date-to" size="sm" type="date" labelText={ui().billingDateTo} value={dateTo()} min={dateFrom() || undefined} onChange={(event) => setDateTo(event.target.value)} />
          <Search size="sm" labelText={ui().billingSearch} placeholder={ui().billingSearch} value={query()} onChange={(event) => setQuery(event.target.value)} />
        </div>
      ) : null}
      {props.documents.length && !shown().length ? (
        <InlineNotification kind="info" lowContrast hideCloseButton title={ui().billingNoMatch} />
      ) : props.documents.length ? (
        <>
          <TableContainer>
            <Table aria-label={ui().invoicesReceipts}>
              <TableHead><TableRow><TableHeader>{ui().document}</TableHeader><TableHeader>{ui().product}</TableHeader><TableHeader>{ui().description}</TableHeader><TableHeader>{ui().amount}</TableHeader><TableHeader>{ui().date}</TableHeader><TableHeader>{ui().download}</TableHeader></TableRow></TableHead>
              <TableBody>
                {groups().map((group) => { const document = group[0]; return (
                  <TableRow>
                    <TableCell><strong>{document.number}</strong><span class="table-secondary">{groupLabel(group)}</span></TableCell>
                    <TableCell>{isTopup(document) ? ui().accountCredit : document.product}</TableCell>
                    <TableCell>{document.description}</TableCell>
                    <TableCell>{currencyFromMicros(Number(document.amount_usd_micros))}</TableCell>
                    <TableCell>{new Date(document.issued_at).toLocaleDateString()}</TableCell>
                    <TableCell>{group.map((item) => <Button data-kh-track="billing_documents.pdf" kind="ghost" size="sm" renderIcon={Download} onClick={() => void props.onDownload(item)}>{group.length > 1 ? kindLabel(item.kind) : "PDF"}</Button>)}</TableCell>
                  </TableRow>
                ); })}
              </TableBody>
            </Table>
          </TableContainer>
          <p class="list-total">{[
            totals().purchases || !totals().added ? tr("Purchases and renewals: {v0}", { v0: currencyFromMicros(totals().purchases) }) : "",
            totals().added ? tr("Added to your balance: {v0}", { v0: currencyFromMicros(totals().added) }) : "",
          ].filter(Boolean).join(" · ")}</p>
          {totals().purchases && totals().added ? <p class="table-secondary">{tr("A top-up adds money to your balance, and your purchases then use it. It is the same money, not a second payment.")}</p> : null}
        </>
      ) : (
        <InlineNotification kind="info" lowContrast hideCloseButton title={ui().noInvoicesReceipts} subtitle={ui().documentsAppear} />
      )}
    </Layer>
  ))}</>;
}

function analysisLabel(value: string) {
  return value.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replaceAll("_", " ").replace(/^./, (character) => character.toUpperCase());
}

function analysisValue(value: unknown) {
  if (value === null || value === undefined || value === "") return tr("Not set");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.length ? value.map(String).join(", ") : "None";
  if (typeof value === "number") return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return String(value);
}

// Status colours shared with the Home charts: green active, blue pending, then warm to grey.
const ANALYTICS_STATUS_COLORS: Record<string, string> = {
  active: "#24a148", running: "#24a148", paid: "#24a148",
  pending: "#1a73e8", provisioning: "#1a73e8", deploying: "#1a73e8",
  suspended: "#f1c21b", past_due: "#f1c21b", stopped: "#f1c21b",
  cancelled: "#ff832b", cancellation_scheduled: "#ff832b",
  terminated: "#8d8d8d", expired: "#a8a8a8", deleted: "#a8a8a8",
};

function AccountAnalytics(props: { analysis: AccountAnalysis | null; loading: boolean }) {
  const __dashCopy = currentDashCopy;
  const __dashTheme = useDashTheme();
  // Fixed when the page opens: renewals before this moment are no longer "upcoming".
  const [now] = createSignal((Date.now()));
  const ui = () => __dashCopy().copy.strings;
  const money = (value: number) => currency(Math.round(value * 100));
  const statusLabel = (value: string) => analysisLabel(value.toLowerCase());

  const paid = () => props.analysis!.charts.billingByMonth.map((item) => ({ label: item.label, value: item.valueUsd }));
  const paidSixMonths = () => paid().reduce((sum, item) => sum + item.value, 0);
  const paidMonths = () => paid().filter((item) => item.value > 0).length;

  // Expected cost of the coming renewals, month by month, from each service's renewal price.
  const upcoming = () => props.analysis!.services
    .filter((service) => service.renewsAt && new Date(service.renewsAt).getTime() >= now())
    .sort((left, right) => new Date(left.renewsAt || 0).getTime() - new Date(right.renewsAt || 0).getTime());
  const renewalPrice = (service: AccountAnalysisService) => Number(service.renewalPriceUsd ?? service.renewalPrice ?? 0) || 0;
  // A function, not a memo: it must not run while the analysis is loading or missing.
  const renewalCost = () => {
    const costByMonth = new Map<string, number>();
    for (const service of upcoming()) {
      const label = new Date(service.renewsAt || 0).toLocaleDateString("en-US", { month: "short", year: "numeric" });
      costByMonth.set(label, (costByMonth.get(label) || 0) + renewalPrice(service));
    }
    return [...costByMonth.entries()].slice(0, 12).map(([label, value]) => ({ label, value }));
  };
  const renewalCostTotal = () => renewalCost().reduce((sum, item) => sum + item.value, 0);
  const statusItems = () => props.analysis!.charts.servicesByStatus.map((item) => ({ label: statusLabel(item.label), value: item.value }));
  const statusColors = () => Object.fromEntries(props.analysis!.charts.servicesByStatus.map((item) => [statusLabel(item.label), ANALYTICS_STATUS_COLORS[item.label.toLowerCase()] || "#8d8d8d"]));
  const productNames: Record<string, string> = { lxc: tr("VPS (LXC)"), kvm: tr("VPS (KVM)"), hosting: tr("Hosting"), domain: tr("Domains"), emails: tr("Email"), email: tr("Email"), databases: tr("Databases") };
  const apiItems = () => props.analysis!.charts.apiUsageByProduct.map((item) => ({ label: productNames[item.label.toLowerCase()] || analysisLabel(item.label), calls: item.calls, cost: item.costUsd }));

  const kpis = (): Array<{ label: string; value: string; note: string; tone?: "danger" }> => [
    { label: tr("Paid in total"), value: money(props.analysis!.summary.paidReceiptsUsd), note: tr("All paid receipts since you joined") },
    { label: tr("Paid in the last 6 months"), value: money(paidSixMonths()), note: tr("Average {v0} per month", { v0: money(paidSixMonths() / 6) }) },
    { label: tr("Available credit"), value: money(props.analysis!.account.creditUsd), note: tr("Used first for renewals and orders") },
    { label: tr("Amount owed"), value: money(props.analysis!.account.outstandingDebtUsd), note: props.analysis!.account.outstandingDebtUsd > 0 ? tr("Add credit to settle it") : tr("Nothing to pay"), tone: props.analysis!.account.outstandingDebtUsd > 0 ? "danger" : undefined },
    { label: tr("Active services"), value: `${props.analysis!.summary.activeServices} / ${props.analysis!.summary.services}`, note: tr("Active out of all your services") },
    { label: tr("Renewals in 30 days"), value: String(props.analysis!.summary.renewalsWithin30Days), note: tr("Services that renew in the next 30 days") },
  ];

  const chartTile = (title: string, help: string, chart: JSX.Element, empty: boolean) => (
    <Tile class="analytics-chart">
      <h3>{title}</h3>
      <p class="analytics-chart__help">{help}</p>
      {empty ? <p class="analytics-chart__empty">{tr("No data for this period yet.")}</p> : chart}
    </Tile>
  );

  return (
    <SolidSwitch fallback={
    <div class="account-analytics">
      <div class="analytics-kpis" aria-label={tr("Summary")}>
        {kpis().map((item) => (
          <Tile class={`analytics-kpi${item.tone ? ` analytics-kpi--${item.tone}` : ""}`}>
            <span class="analytics-kpi__label">{item.label}</span>
            <strong class="analytics-kpi__value">{item.value}</strong>
            <span class="analytics-kpi__note">{item.note}</span>
          </Tile>
        ))}
      </div>

      <Tabs>
        <TabList aria-label={tr("Usage and spending")} contained={false} class="hosting-manage__tabs">
          <Tab data-kh-track="account_analytics.spending">{tr("Spending")}</Tab>
          <Tab data-kh-track="account_analytics.services">{tr("Services")}</Tab>
          <Tab data-kh-track="account_analytics.renewals">{tr("Renewals")}</Tab>
          <Tab data-kh-track="account_analytics.api_usage">{tr("API usage")}</Tab>
          <Tab data-kh-track="account_analytics.service_details">{tr("Service details")}</Tab>
        </TabList>
        <TabPanels>
          <TabPanel class="hosting-manage__panel">
            {analysisCashback(props.analysis) ? (
              <Tile class="analytics-cashback"><CashbackProgress cashback={analysisCashback(props.analysis)!} /></Tile>
            ) : null}
            <div class="analytics-charts">
              {chartTile(
                tr("Amount paid per month"),
                tr("Each bar is the total of your paid receipts in that month, in USD. {v0} paid over the last 6 months, in {v1} of those months.", { v0: money(paidSixMonths()), v1: String(paidMonths()) }),
                <AnalyticsSeriesBar isDark={__dashTheme.isDark} series={tr("Amount paid (USD)")} items={paid()} xTitle={tr("Month")} yTitle={tr("Amount paid (USD)")} money />,
                !paid().length,
              )}
              {chartTile(
                tr("Credit and amount owed"),
                tr("Green is the credit you can spend now. Red is what you still owe (unpaid renewals or debts)."),
                <AnalyticsCompareBar isDark={__dashTheme.isDark} yTitle={tr("Amount (USD)")} money items={[
                  { label: tr("Available credit"), value: props.analysis!.account.creditUsd, color: "#24a148" },
                  { label: tr("Amount owed"), value: props.analysis!.account.outstandingDebtUsd, color: "#da1e28" },
                ]} />,
                false,
              )}
            </div>
          </TabPanel>
          <TabPanel class="hosting-manage__panel">
            <div class="analytics-charts">
              {chartTile(
                tr("Services by status"),
                tr("How many of your {v0} services are in each state. Hover a part to see the exact number.", { v0: String(props.analysis!.summary.services) }),
                <AnalyticsDonut isDark={__dashTheme.isDark} items={statusItems()} centerLabel={tr("Services")} colors={statusColors()} />,
                !statusItems().some((item) => item.value > 0),
              )}
              {chartTile(
                tr("Services by type"),
                tr("Number of services you have for each product type."),
                <AnalyticsSeriesBar isDark={__dashTheme.isDark} horizontal series={tr("Services")} items={props.analysis!.charts.servicesByCategory} xTitle={tr("Product type")} yTitle={tr("Number of services")} />,
                !props.analysis!.charts.servicesByCategory.length,
              )}
            </div>
          </TabPanel>
          <TabPanel class="hosting-manage__panel">
            <div class="analytics-charts">
              {chartTile(
                tr("Services to renew per month"),
                tr("How many services renew in each of the coming months."),
                <AnalyticsSeriesBar isDark={__dashTheme.isDark} series={tr("Services to renew")} items={props.analysis!.charts.renewalsByMonth} xTitle={tr("Month")} yTitle={tr("Number of services")} color="#8a3ffc" />,
                !props.analysis!.charts.renewalsByMonth.length,
              )}
              {chartTile(
                tr("Expected renewal cost per month"),
                tr("What the coming renewals will cost each month at their current renewal price, in USD. {v0} in total.", { v0: money(renewalCostTotal()) }),
                <AnalyticsSeriesBar isDark={__dashTheme.isDark} series={tr("Renewal cost (USD)")} items={renewalCost()} xTitle={tr("Month")} yTitle={tr("Renewal cost (USD)")} money color="#ff832b" />,
                !renewalCost().some((item) => item.value > 0),
              )}
            </div>
            {upcoming().length ? (
              <TableContainer title={tr("Next renewals")} class="analytics-renewals">
                <Table size="sm">
                  <TableHead><TableRow><TableHeader>{ui().service}</TableHeader><TableHeader>{tr("Renews on")}</TableHeader><TableHeader>{tr("Renewal price")}</TableHeader><TableHeader>{ui().autoRenew}</TableHeader></TableRow></TableHead>
                  <TableBody>
                    {upcoming().slice(0, 10).map((service) => (
                      <TableRow>
                        <TableCell>{service.name}<span class="table-secondary"> {service.category}</span></TableCell>
                        <TableCell>{new Date(service.renewsAt || 0).toLocaleDateString()}</TableCell>
                        <TableCell>{renewalPrice(service) ? money(renewalPrice(service)) : "-"}</TableCell>
                        <TableCell>{typeof service.autoRenew === "boolean" ? (service.autoRenew ? ui().on : ui().off) : "-"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : null}
          </TabPanel>
          <TabPanel class="hosting-manage__panel">
            <div class="analytics-charts">
              {chartTile(
                tr("API calls per product"),
                tr("Number of calls made with your API keys, per product. {v0} calls in total.", { v0: props.analysis!.summary.apiCalls.toLocaleString() }),
                <AnalyticsSeriesBar isDark={__dashTheme.isDark} horizontal series={tr("API calls")} items={apiItems().map((item) => ({ label: item.label, value: item.calls }))} xTitle={tr("Product")} yTitle={tr("Number of calls")} />,
                !apiItems().length,
              )}
              {chartTile(
                tr("API cost per product"),
                tr("What those calls cost, per product, in USD. {v0} in total.", { v0: money(props.analysis!.summary.apiCostUsd) }),
                <AnalyticsSeriesBar isDark={__dashTheme.isDark} horizontal series={tr("API cost (USD)")} items={apiItems().map((item) => ({ label: item.label, value: item.cost }))} xTitle={tr("Product")} yTitle={tr("API cost (USD)")} money color="#007d79" />,
                !apiItems().some((item) => item.cost > 0),
              )}
            </div>
          </TabPanel>
          <TabPanel class="hosting-manage__panel">
            <Layer withBackground class="dash-section analytics-services">
              <SectionHeading title={ui().serviceDetails} description={ui().serviceDetailsDescription} />
              {props.analysis!.services.length ? (
                <Accordion align="start">
                  {props.analysis!.services.map((service) => (
                    <AccordionItem data-kh-track="account_analytics.plan_not_specified" title={<span class="analytics-service__title"><strong>{service.name}</strong><span>{service.category} - {service.plan || ui().planNotSpecified}</span></span>}>
                      <div class="analytics-service__meta">
                        <Tag class="kh-dot" type={["active", "running", "paid"].includes(service.status.toLowerCase()) ? "green" : "warm-gray"}>{service.status}</Tag>
                        {service.renewsAt ? <span>{ui().renews} {new Date(service.renewsAt).toLocaleDateString()}</span> : <span>{ui().noRenewalDate}</span>}
                        {typeof service.autoRenew === "boolean" ? <span>{ui().autoRenew}: {service.autoRenew ? ui().on : ui().off}</span> : null}
                      </div>
                      <dl class="analytics-details">
                        {Object.entries(service.details).filter(([, value]) => value !== null && value !== undefined && value !== "").map(([key, value]) => (
                          <div><dt>{analysisLabel(key)}</dt><dd>{analysisValue(value)}</dd></div>
                        ))}
                      </dl>
                    </AccordionItem>
                  ))}
                </Accordion>
              ) : <p class="body-copy">{ui().noAttachedServices}</p>}
            </Layer>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </div>
    }>
      <Match when={props.loading}>
      <div aria-busy="true">
        <div class="analytics-kpis">{[0, 1, 2, 3, 4, 5].map((item) => <Tile class="analytics-kpi"><SkeletonText width="50%" /><SkeletonText heading width="40%" /><SkeletonText width="70%" /></Tile>)}</div>
        <DataTableSkeleton columnCount={4} rowCount={6} showHeader={false} showToolbar={false} />
      </div>
      </Match>
      <Match when={!props.analysis}><InlineNotification kind="info" lowContrast hideCloseButton title={ui().analyticsEmpty} subtitle={ui().analyticsEmptyDescription} /></Match>
    </SolidSwitch>
  );
}

function ApiKeys(props: {
  apiKeys: ApiKey[];
  loading: boolean;
  onCreate: () => void;
  onRevoke: (id: string) => void;
  onSetDisabled: (id: string, disabled: boolean) => Promise<void>;
}) {
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const [details, setDetails] = createSignal<ApiKeyUsageDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = createSignal(false);
  const [detailsError, setDetailsError] = createSignal<string | null>(null);
  createToastWhen(detailsError, (value) => ({ kind: "error", title: ui().activityUnavailable, subtitle: value }), () => setDetailsError(null));
  const [statusTime, setStatusTime] = createSignal(0);
  onMount(() => {
    const refreshStatusTime = () => setStatusTime(Date.now());
    refreshStatusTime();
    const timer = window.setInterval(refreshStatusTime, 60_000);
    onCleanup(() => window.clearInterval(timer));
  });
  
  const activeKeys = () => props.apiKeys.filter((key) => !key.revoked_at);

  const openDetails = async (key: ApiKey) => {
    setDetailsLoading(true);
    setDetailsError(null);
    try {
      setDetails(await dashAuth<ApiKeyUsageDetails>("/account/api-keys/usage", { id: key.id, limit: 200 }));
    } catch (error) {
      setDetailsError(error instanceof Error ? error.message : tr("Unable to load API key activity."));
      setDetails({ apiKey: key, usage: [], totalCostUsdMicros: 0, nextOffset: null, summary: { total: 0, successful: 0, rejected: 0, distinctIpv4: 0, lastActivityAt: null }, charts: { byRoute: [], byIpv4: [] } });
    } finally {
      setDetailsLoading(false);
    }
  };

  return <>{(props.loading) ? (<DataTableSkeleton columnCount={7} rowCount={3} showHeader showToolbar={false} />) : ((
    <Layer withBackground class="dash-section api-keys-section">
      <SectionHeading title={activeKeys().length ? ui().apiKeysTitle : ui().noApiKeys} description={ui().apiKeysDescription} />
      {activeKeys().length ? (
        <TableContainer>
          <Table aria-label={ui().apiKeysTitle}>
            <TableHead><TableRow><TableHeader>{ui().name}</TableHeader><TableHeader>{ui().prefix}</TableHeader><TableHeader>{ui().status}</TableHeader><TableHeader>{ui().created}</TableHeader><TableHeader>{ui().expires}</TableHeader><TableHeader>{ui().lastUsed}</TableHeader><TableHeader>{ui().action}</TableHeader></TableRow></TableHead>
            <TableBody>
              {activeKeys().map((key) => {
                const expired = Boolean(statusTime() && key.expires_at && new Date(key.expires_at).getTime() <= statusTime());
                const status = expired ? "Expired" : key.disabled_at ? "Disabled" : "Enabled";
                return (
                  <TableRow>
                    <TableCell>{key.name}</TableCell>
                    <TableCell>{key.key_prefix}…</TableCell>
                    <TableCell><Tag class="kh-dot" size="sm" type={expired ? "red" : key.disabled_at ? "gray" : "green"}>{status}</Tag></TableCell>
                    <TableCell>{new Date(key.created_at).toLocaleDateString()}</TableCell>
                    <TableCell>{key.expires_at ? new Date(key.expires_at).toLocaleString() : tr("Not set")}</TableCell>
                    <TableCell>{key.last_used_at ? new Date(key.last_used_at).toLocaleDateString() : tr("Never")}</TableCell>
                    <TableCell>
                      <div class="api-key-actions">
                        <Button data-kh-notrack kind="ghost" size="sm" renderIcon={ViewIcon} onClick={() => void openDetails(key)}>{ui().viewDetails}</Button>
                        <Button data-kh-notrack kind="ghost" size="sm" disabled={expired} onClick={() => void props.onSetDisabled(key.id, !key.disabled_at)}>{expired ? ui().expired : key.disabled_at ? ui().enable : ui().disable}</Button>
                        <Button data-kh-notrack kind="danger--ghost" size="sm" onClick={() => void props.onRevoke(key.id)}>{ui().revoke}</Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <InlineNotification kind="info" lowContrast hideCloseButton title={ui().noActiveApiKeys} subtitle={ui().createKeyWhenNeeded} />
      )}
      <div class="section-action"><Button data-kh-notrack renderIcon={Add} onClick={props.onCreate}>{ui().createApiKey}</Button></div>
      <ComposedModal data-kh-notrack class="api-key-activity-modal" open={Boolean(details())} onClose={() => setDetails(null)} size="md">
        <ModalHeader title={details() ? `${details()!.apiKey.name} ${ui().activity}` : ui().apiKeyActivity} label={ui().developerApi} closeModal={() => setDetails(null)} />
        <ModalBody>
          {detailsLoading() ? <SectionSkeleton lines={4} /> : null}
          {details() ? (
            <>
              <div class="api-key-activity__summary" aria-label={ui().apiActivitySummary}>
                <p class="table-secondary">{ui().totalPaidApi.replace("{{amount}}", currencyFromMicros(details()!.totalCostUsdMicros))}</p>
                <dl>
                  <div><dt>{ui().callsShown}</dt><dd>{details()!.summary.total}</dd></div>
                  <div><dt>{ui().successful}</dt><dd>{details()!.summary.successful}</dd></div>
                  <div><dt>{ui().rejectedErrors}</dt><dd>{details()!.summary.rejected}</dd></div>
                  <div><dt>{ui().sourceIpv4}</dt><dd>{details()!.summary.distinctIpv4}</dd></div>
                </dl>
              </div>
              <Tabs>
                <TabList aria-label={ui().apiActivitySummary} contained={false}>
                  <Tab data-kh-notrack>{tr("Activity")}</Tab><Tab data-kh-notrack>{ui().mostUsedRoutes}</Tab><Tab data-kh-notrack>{ui().sourceIpv4Addresses}</Tab>
                </TabList>
                <TabPanels>
                  <TabPanel>
              {details()!.usage.length ? (
                <TableContainer>
                  <Table aria-label={tr("{v0} API activity", { v0: details()!.apiKey.name })}>
                    <TableHead><TableRow><TableHeader>{ui().date}</TableHeader><TableHeader>{ui().routeType}</TableHeader><TableHeader>IPv4</TableHeader><TableHeader>{ui().operation}</TableHeader><TableHeader>{ui().status}</TableHeader><TableHeader>{ui().cost}</TableHeader></TableRow></TableHead>
                    <TableBody>{details()!.usage.map((entry) => (
                      <TableRow>
                        <TableCell>{new Date(entry.occurred_at).toLocaleString()}</TableCell>
                        <TableCell><strong>{entry.route || entry.product}</strong><span class="table-secondary">{entry.http_method || "API"} {entry.request_kind || "read"}</span></TableCell>
                        <TableCell>{entry.client_ipv4 || tr("Unavailable")}</TableCell>
                        <TableCell>{entry.operation || tr("API request")}</TableCell>
                        <TableCell><Tag class="kh-dot" size="sm" type={entry.status === "succeeded" ? "green" : entry.status === "rejected" ? "red" : "gray"}>{entry.status}{entry.http_status ? ` (${entry.http_status})` : ""}</Tag></TableCell>
                        <TableCell>{entry.billable ? currencyFromMicros(Number(entry.cost_usd_micros)) : "$0.00"}</TableCell>
                      </TableRow>
                    ))}</TableBody>
                  </Table>
                </TableContainer>
              
) : <InlineNotification kind="info" lowContrast hideCloseButton title={ui().noApiCalls} subtitle={ui().apiActivityWillAppear} />}
                  </TabPanel>
                  <TabPanel><CarbonBarChart title={ui().mostUsedRoutes} description={ui().mostUsedRoutesDescription} items={details()!.charts.byRoute} /></TabPanel>
                  <TabPanel><CarbonBarChart title={ui().sourceIpv4Addresses} description={ui().sourceIpv4Description} items={details()!.charts.byIpv4} /></TabPanel>
                </TabPanels>
              </Tabs>
            </>
          ) : null}
        </ModalBody>
        <ModalFooter><Button data-kh-notrack kind="secondary" onClick={() => setDetails(null)}>{ui().close}</Button></ModalFooter>
      </ComposedModal>
    </Layer>
  ))}</>;
}

type AccountDeletionStatus = {
  exists: boolean;
  eligible: boolean;
  minimumAgeDays: number;
  reRegistrationWaitDays: number;
  createdAt?: string;
  eligibleAt?: string;
  accountAgeDays?: number;
  creditMicros?: number;
  outstandingDebtMicros?: number;
  activeServiceCount?: number;
  blockers?: Array<{ source: string; service_type: string; id: string; name: string; status: string }>;
  /** The deletion was requested before the account was old enough, and happens at this moment. */
  scheduledFor?: string;
};

type AccountDataExport = { filename: string; mimeType: string; content: string };

type AccountSession = {
  id: string;
  createdAt: string;
  updatedAt: string | null;
  refreshedAt: string | null;
  lastSeenAt: string;
  expiresAt: string;
  inactivityExpiresAt: string;
  notAfter: string | null;
  userAgent: string | null;
  ipAddress: string | null;
  aal: string;
  current: boolean;
};

type AccountSessionsResponse = {
  currentSessionId: string;
  sessions: AccountSession[];
};

function accountDeletionPhrase(timezone: string) {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
  } catch {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date());
  }
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value || "00";
  return `DELETE MY ACCOUNT NOW ${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}`;
}

function ConnectedAccountsPanel() {
  const pendingLinkProviderKey = "kmerhosting_dash_pending_link_provider";
  const copy = currentAccountCopy;
  type ConnectedIdentity = { id: string; identity_id: string; user_id: string; provider: string };
  const [identities, setIdentities] = createSignal<ConnectedIdentity[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [linking, setLinking] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  createToastWhen(error, (value) => ({ kind: "error", title: value }), () => setError(null));
  const [unlinkTarget, setUnlinkTarget] = createSignal<"google" | "github" | null>(null);

  const loadIdentities = async () => {
    setLoading(true);
    setError(null);
    const { data, error: identityError } = await supabaseBrowser.auth.getUserIdentities();
    if (identityError) setError(tr("Unable to load connected accounts."));
    setIdentities((data?.identities || []).filter((identity) => identity.provider === "email" || identity.provider === "google" || identity.provider === "github"));
    setLoading(false);
  };

  onMount(() => { void loadIdentities(); });

  const linkProvider = async (provider: "google" | "github") => {
    setLinking(provider);
    setError(null);
    // Keep the redirect URL exactly equal to the allow-listed callback. The
    // provider intent is kept in sessionStorage so OAuth redirect validation
    // cannot reject a query-string variant of the callback URL.
    window.sessionStorage.setItem(pendingLinkProviderKey, provider);
    const redirectTo = `${window.location.origin}/auth/callback/`;
    const { error: linkError } = await supabaseBrowser.auth.linkIdentity({ provider, options: { redirectTo } });
    if (linkError) {
      window.sessionStorage.removeItem(pendingLinkProviderKey);
      setError(linkError.message.toLowerCase().includes("already") ? tr("This provider is already linked to another account.") : tr("Unable to link this provider. Please try again."));
      setLinking(null);
    }
  };

  const requestUnlinkProvider = (provider: "google" | "github") => {
    const identity = identities().find((item) => item.provider === provider);
    if (!identity) return;
    if (identities().length < 2) {
      setError(copy().unlinkLastIdentity);
      return;
    }
    setError(null);
    setUnlinkTarget(provider);
  };

  const unlinkProvider = async () => {
    if (!unlinkTarget()) return;
    const provider = unlinkTarget();
    const identity = identities().find((item) => item.provider === provider);
    if (!identity) {
      setUnlinkTarget(null);
      return;
    }
    setLinking(`unlink:${provider}`);
    setUnlinkTarget(null);
    setError(null);
    try {
      const { error: unlinkError } = await supabaseBrowser.auth.unlinkIdentity(identity);
      if (unlinkError) throw unlinkError;
      await loadIdentities();
    } catch (unlinkError) {
      console.error("Unable to unlink provider identity", unlinkError);
      setError(copy().unlinkFailed);
    } finally {
      setLinking(null);
    }
  };

  return (
    <section class="acct-panel">
      <AccountGroup title={tr("Sign-in methods")} text={copy().connectedAccountsIntro}>
        {loading() ? <SectionSkeleton lines={2} /> : (
          <>
            <ul class="acct-list">
              {(["google", "github"] as const).map((provider) => {
                const linked = identities().some((identity) => identity.provider === provider);
                const unlinking = linking() === `unlink:${provider}`;
                return (
                  <li class="acct-row">
                    <div class="acct-row__text">
                      <strong>{provider === "google" ? "Google" : "GitHub"}</strong>
                      {linked ? <Tag class="kh-dot" size="sm" type="green">{copy().linked}</Tag> : <span>{tr("Not linked")}</span>}
                    </div>
                    <div class="acct-row__actions">
                      {linked ? (
                        <Button data-kh-notrack kind="ghost" size="sm" disabled={Boolean(linking()) || identities().length < 2} onClick={() => requestUnlinkProvider(provider)}>
                          {unlinking ? tr("Unlinking…") : provider === "google" ? copy().unlinkGoogle : copy().unlinkGithub}
                        </Button>
                      ) : (
                        <Button data-kh-notrack kind="tertiary" size="sm" disabled={Boolean(linking())} onClick={() => void linkProvider(provider)}>{linking() === provider ? tr("Opening…") : provider === "google" ? copy().linkGoogle : copy().linkGithub}</Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {identities().length < 2 ? <p class="acct-note">{copy().unlinkLastIdentity}</p> : null}
          </>
        )}
      </AccountGroup>
      <ComposedModal data-kh-notrack open={Boolean(unlinkTarget())} onClose={() => !linking() && setUnlinkTarget(null)} size="sm">
        <ModalHeader
          title={copy().unlinkConfirmTitle}
          closeModal={() => !linking() && setUnlinkTarget(null)}
        />
        <ModalBody>
          <p class="body-copy">
            {copy().unlinkConfirm.replace("{{provider}}", unlinkTarget() === "google" ? "Google" : "GitHub")}
          </p>
        </ModalBody>
        <ModalFooter>
          <Button data-kh-notrack kind="secondary" disabled={Boolean(linking())} onClick={() => setUnlinkTarget(null)}>{copy().cancel}</Button>
          <Button data-kh-notrack kind="danger" disabled={Boolean(linking())} onClick={() => void unlinkProvider()}>
            {linking() ? tr("Unlinking…") : copy().unlink}
          </Button>
        </ModalFooter>
      </ComposedModal>
    </section>
  );
}

function sessionClientLabel(userAgent: string | null) {
  const value = userAgent || "";
  const browser = /Edg\//.test(value) ? tr("Microsoft Edge")
    : /Firefox\//.test(value) ? "Firefox"
      : /Chrome\//.test(value) ? "Chrome"
        : /Safari\//.test(value) ? "Safari"
          : tr("Unknown browser");
  const platform = /Windows/i.test(value) ? "Windows"
    : /Android/i.test(value) ? "Android"
      : /iPhone|iPad/i.test(value) ? "iOS / iPadOS"
        : /Mac OS X|Macintosh/i.test(value) ? "macOS"
          : /Linux/i.test(value) ? "Linux"
            : tr("Unknown device");
  return `${browser} on ${platform}`;
}

function sessionDate(value: string | null) {
  if (!value) return tr("Not reported");
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? tr("Not reported") : dateAndTime(value);
}

function SessionManagement(props: { active: boolean }) {
  const copy = currentAccountCopy;
  const [sessions, setSessions] = createSignal<AccountSession[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [loaded, setLoaded] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  createToastWhen(error, (value) => ({ kind: "error", title: copy().sessionsUnavailable, subtitle: value }), () => setError(null));
  const [revoking, setRevoking] = createSignal<string | null>(null);
  const [opened, setOpened] = createSignal<string | null>(null);

  const refreshSessions = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await dashAuth<AccountSessionsResponse>("/account/sessions", {});
      setSessions(result.sessions || []);
      setLoaded(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy().sessionsLoadFailed);
    } finally {
      setLoading(false);
    }
  };

  createEffect(on([() => props.active, () => copy().sessionsLoadFailed], () => {
    if (!props.active) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    dashAuth<AccountSessionsResponse>("/account/sessions", {})
      .then((result) => {
        if (cancelled) return;
        setSessions(result.sessions || []);
        setLoaded(true);
      })
      .catch((reason) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : copy().sessionsLoadFailed);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    onCleanup(() => { cancelled = true; });
  }));

  const revokeSession = async (session: AccountSession) => {
    setRevoking(session.id);
    setError(null);
    try {
      await dashAuth<{ revoked: boolean; current: boolean }>("/account/sessions/revoke", { sessionId: session.id });
      if (session.current) {
        await clearDashSession().catch(() => undefined);
        window.location.assign("/login/?signed_out=1");
        return;
      }
      await refreshSessions();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy().sessionRevokeFailed);
    } finally {
      setRevoking(null);
    }
  };

  const revokeOtherSessions = async () => {
    setRevoking("others");
    setError(null);
    try {
      await dashAuth<{ revoked: boolean }>("/account/sessions/revoke-others", {});
      setSessions((current) => current.filter((session) => session.current));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy().sessionRevokeFailed);
    } finally {
      setRevoking(null);
    }
  };

  const otherSessions = () => sessions().filter((session) => !session.current).length;

  return (
    <section class="acct-panel">
      <AccountListHead title={copy().sessions} text={copy().sessionsIntro} busy={loading() || Boolean(revoking())} onRefresh={() => void refreshSessions()}>
        {otherSessions() > 0 ? (
          <Button data-kh-notrack kind="tertiary" size="sm" renderIcon={Logout} disabled={Boolean(revoking())} onClick={() => void revokeOtherSessions()}>
            {revoking() === "others" ? copy().loggingOut : copy().logoutOtherSessions}
          </Button>
        ) : null}
      </AccountListHead>

      {loading() && !loaded() ? <SectionSkeleton table={{ columns: 4 }} /> : null}
      {!loading() && loaded() && sessions().length === 0 ? <InlineNotification kind="info" lowContrast hideCloseButton title={copy().noActiveSessions} /> : null}

      <ul class="acct-list">
        {sessions().map((session) => (
          <li class="acct-row">
            <span class="team-mark team-mark--quiet" aria-hidden="true">{/Android|iPhone|iPad|Mobile/i.test(session.userAgent || "") ? <Mobile size={16} /> : <Laptop size={16} />}</span>
            <div class="acct-row__text">
              <div class="acct-row__title">
                <strong>{sessionClientLabel(session.userAgent)}</strong>
                {session.current ? <Tag class="kh-dot" size="sm" type="green">{copy().currentSession}</Tag> : null}
              </div>
              <span>{[session.ipAddress || copy().notReported, `${copy().lastActive} ${sessionDate(session.lastSeenAt)}`].join(" · ")}</span>
            </div>
            <div class="acct-row__actions">
              <Button data-kh-notrack
                kind="ghost"
                size="sm"
                class={opened() === session.id ? "acct-toggle acct-toggle--open" : "acct-toggle"}
                renderIcon={ChevronDown}
                aria-expanded={opened() === session.id}
                aria-controls={`session-${session.id}`}
                onClick={() => setOpened((current) => current === session.id ? null : session.id)}
              >
                {tr("Details")}
              </Button>
              <Button data-kh-notrack kind="ghost" size="sm" disabled={Boolean(revoking())} onClick={() => void revokeSession(session)}>
                {revoking() === session.id ? copy().loggingOut : copy().logOutSession}
              </Button>
            </div>
            <dl class="acct-session" id={`session-${session.id}`} hidden={opened() !== session.id}>
              <div><dt>{copy().signedIn}</dt><dd>{sessionDate(session.createdAt)}</dd></div>
              <div><dt>{copy().tokenRefreshed}</dt><dd>{sessionDate(session.refreshedAt)}</dd></div>
              <div><dt>{copy().sessionUpdated}</dt><dd>{sessionDate(session.updatedAt)}</dd></div>
              <div><dt>{copy().sessionExpires}</dt><dd>{sessionDate(session.expiresAt)}</dd></div>
              <div><dt>{copy().inactivityExpires}</dt><dd>{sessionDate(session.inactivityExpiresAt)}</dd></div>
              <div><dt>{copy().assuranceLevel}</dt><dd>{session.aal.toUpperCase()}</dd></div>
              <div class="acct-session__wide"><dt>{copy().sessionId}</dt><dd><code>{session.id}</code></dd></div>
              <div class="acct-session__wide"><dt>{copy().userAgent}</dt><dd><code>{session.userAgent || copy().notReported}</code></dd></div>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AccountSettings(props: {
  initialTab?: number;
  onContactSupport: () => void;
  account: DashAccount | null;
  loading: boolean;
  profilePhoto: string | null;
  onPhotoSave: (photo: string) => Promise<void>;
  onPhotoRemove: () => Promise<void>;
  onSaveProfile: (updates: Record<string, unknown>) => Promise<void>;
  onRequestPasswordOtp: () => Promise<boolean>;
  onChangePassword: (code: string, password: string) => Promise<void>;
}) {
  const copy = currentAccountCopy;
  const __dashCopy = currentDashCopy;
  const ui = () => __dashCopy().copy.strings;
  const profile = () => props.account?.profile;
  const [personal, setPersonal] = createSignal({
    full_name: profile()?.fullName || "",
    username: profile()?.username || "",
    phone: profile()?.phone || "",
    country_code: normalizeCallingCode(profile()?.countryCode),
    whatsapp: profile()?.whatsapp || "",
    company_name: profile()?.companyName || "",
    preferred_contact_method: profile()?.preferredContactMethod || "email",
    preferred_language: profile()?.preferredLanguage || "en",
  });
  const [billing, setBilling] = createSignal({
    address: profile()?.address || "",
    city: profile()?.city || "",
    state_region: profile()?.stateRegion || "",
    postal_code: profile()?.postalCode || "",
    country: profile()?.country || "",
    timezone: profile()?.timezone || "UTC",
    bio: profile()?.bio || "",
    website: profile()?.website || "",
  });
  const [preferences, setPreferences] = createSignal({
    securityAlerts: true,
    newsletter: profile()?.notificationPreferences.newsletter ?? false,
    marketingOffers: profile()?.notificationPreferences.marketingOffers ?? true,
  });
  const wrongCallingCode = () => !callingCodeMatchesCountry(personal().country_code, profile()?.country);
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  createToastWhen(error, (value) => ({ kind: "error", title: copy().unableSave, subtitle: value }), () => setError(null));
  const [contactWarning, setContactWarning] = createSignal<string | null>(null);
  const [accountTab, setAccountTab] = createSignal((typeof window !== "undefined" && new URLSearchParams(window.location.search).has("linked") ? ACCOUNT_TAB.connected : (props.initialTab ?? ACCOUNT_TAB.profile)));
  const [exportingFormat, setExportingFormat] = createSignal<"json" | "csv" | null>(null);
  const [dataError, setDataError] = createSignal<string | null>(null);
  createToastWhen(dataError, (value) => ({ kind: "error", title: copy().dataExportFailed, subtitle: value }), () => setDataError(null));
  const [deletionStatus, setDeletionStatus] = createSignal<AccountDeletionStatus | null>(null);
  const [deletionStatusLoading, setDeletionStatusLoading] = createSignal(false);
  const [deletionError, setDeletionError] = createSignal<string | null>(null);
  createToastWhen(deletionError, (value) => ({ kind: "error", title: copy().deletionUnavailable, subtitle: value }), () => setDeletionError(null));
  const [showDeletionModal, setShowDeletionModal] = createSignal(false);
  const [deletionConfirmation, setDeletionConfirmation] = createSignal("");
  const [deletionPhrase, setDeletionPhrase] = createSignal((accountDeletionPhrase(profile()?.timezone || "UTC")));
  const [deletingAccount, setDeletingAccount] = createSignal(false);
  // Too young to be deleted now: the request waits for the day it is old enough.
  const deletionWaits = () => Boolean(deletionStatus()?.exists) && (deletionStatus()!.accountAgeDays ?? 0) < deletionStatus()!.minimumAgeDays;
  const days = (count: number) => new Intl.NumberFormat(profile()?.preferredLanguage || undefined, { style: "unit", unit: "day", unitDisplay: "long" }).format(count);
  const deletionDate = () => {
    const value = deletionStatus()?.scheduledFor || deletionStatus()?.eligibleAt;
    return value ? new Date(value).toLocaleDateString(profile()?.preferredLanguage || undefined, { dateStyle: "long" }) : "";
  };
  const canDelete = () => Boolean(deletionStatus()?.eligible) || deletionWaits();
  const [removingPhoto, setRemovingPhoto] = createSignal(false);

  createEffect(on([() => profile()], () => {
    if (!profile()) return;
    setPersonal({
      full_name: profile()!.fullName || "",
      username: profile()!.username || "",
      phone: profile()!.phone || "",
      country_code: normalizeCallingCode(profile()!.countryCode),
      whatsapp: profile()!.whatsapp || "",
      company_name: profile()!.companyName || "",
      preferred_contact_method: profile()!.preferredContactMethod || "email",
      preferred_language: profile()!.preferredLanguage || "en",
    });
    setBilling({
      address: profile()!.address || "",
      city: profile()!.city || "",
      state_region: profile()!.stateRegion || "",
      postal_code: profile()!.postalCode || "",
      country: profile()!.country || "",
      timezone: profile()!.timezone || "UTC",
      bio: profile()!.bio || "",
      website: profile()!.website || "",
    });
    setPreferences({
      securityAlerts: true,
      newsletter: profile()!.notificationPreferences.newsletter ?? false,
      marketingOffers: profile()!.notificationPreferences.marketingOffers ?? true,
    });
  }));

  const loadDeletionStatus = async () => {
    if (!props.account?.user?.id) return;
    setDeletionStatusLoading(true);
    setDeletionError(null);
    try {
      const status = await dashAuth<AccountDeletionStatus>("/account/deletion/status", {});
      setDeletionStatus(status);
    } catch (reason) {
      setDeletionError(reason instanceof Error ? reason.message : tr("Unable to check account deletion requirements."));
    } finally {
      setDeletionStatusLoading(false);
    }
  };

  createEffect(on([() => props.account?.user?.id], () => {
    if (!props.account?.user?.id) return;
    let cancelled = false;
    setDeletionStatusLoading(true);
    dashAuth<AccountDeletionStatus>("/account/deletion/status", {})
      .then((status) => { if (!cancelled) setDeletionStatus(status); })
      .catch((reason) => { if (!cancelled) setDeletionError(reason instanceof Error ? reason.message : tr("Unable to check account deletion requirements.")); })
      .finally(() => { if (!cancelled) setDeletionStatusLoading(false); });
    onCleanup(() => { cancelled = true; });
  }));

  createEffect(on([showDeletionModal, () => profile()?.timezone], () => {
    if (!showDeletionModal()) return;
    const updatePhrase = () => setDeletionPhrase(accountDeletionPhrase(profile()?.timezone || "UTC"));
    updatePhrase();
    const timer = window.setInterval(updatePhrase, 1000);
    onCleanup(() => window.clearInterval(timer));
  }));

  

  const save = async (data: Record<string, unknown>) => {
    setSaving(true);
    setError(null);
    try {
      await props.onSaveProfile(data);
    } catch (reason) {
      setError(reason instanceof DashAuthError ? reason.message : tr("Unable to save changes."));
    } finally {
      setSaving(false);
    }
  };

  // A contact method needs its number: block the save and explain in a pop-up.
  const saveProfileDetails = async () => {
    const method = personal().preferred_contact_method;
    const missing = method === "phone" && !String(personal().phone || "").trim()
      ? copy().contactNeedsPhone
      : method === "whatsapp" && !String(personal().whatsapp || "").trim()
        ? copy().contactNeedsWhatsapp
        : null;
    if (missing) {
      setContactWarning(missing);
      return;
    }
    // country_code is the phone calling code, digits only. It is sent only when it changed, so a
    // legacy value is never rewritten behind the customer's back.
    const { country_code: callingCodeInput, ...details } = personal();
    const callingCode = normalizeCallingCode(callingCodeInput);
    const stored = normalizeCallingCode(profile()?.countryCode);
    if (callingCode !== stored) {
      const checked = normalizeCustomerCountry({ country: profile()?.country, callingCode, requireCountry: false });
      if (!checked.ok) {
        setError(tr("Enter a valid country calling code, for example 237."));
        return;
      }
      await save({ ...details, country_code: checked.callingCode });
      return;
    }
    await save(details);
  };

  // Billing country is saved as an ISO alpha-2 code; a legacy label already on the profile is converted.
  const saveBillingDetails = async () => {
    const checked = normalizeCustomerCountry({ country: billing().country, callingCode: "", requireCountry: false });
    await save({ ...billing(), country: checked.ok ? checked.country : billing().country });
  };

  const changeLanguage = async (preferredLanguage: typeof LANGUAGE_OPTIONS[number]["id"]) => {
    const next = LANGUAGE_OPTIONS.find((item) => item.id === preferredLanguage);
    if (!next) return;
    setPersonal((current) => ({ ...current, preferred_language: next.id }));
    // An administrator viewing the account keeps their own language on the website.
    if (!hasDashImpersonationSession()) writeLocaleCookie(next.id);
    window.dispatchEvent(new CustomEvent("kmerhosting:language-change", { detail: next.id }));
    // The source is sent only once the backend reports one (see saveLanguage in DashApp).
    await save({
      preferred_language: next.id,
      ...(profile()?.preferredLanguageSource !== undefined ? { preferred_language_source: "user" } : {}),
    });
  };

  const downloadAccountData = async (format: "json" | "csv") => {
    setExportingFormat(format);
    setDataError(null);
    try {
      const result = await dashAuth<AccountDataExport>("/account/data-export", { format });
      const blob = new Blob([result.content], { type: result.mimeType });
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement("a");
      anchor.href = url;
      anchor.download = result.filename;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (reason) {
      setDataError(reason instanceof Error ? reason.message : tr("Unable to export your account data."));
    } finally {
      setExportingFormat(null);
    }
  };

  const openDeletion = async () => {
    setDeletionConfirmation("");
    setDeletionPhrase(accountDeletionPhrase(profile()?.timezone || "UTC"));
    await loadDeletionStatus();
    setShowDeletionModal(true);
  };

  const deleteAccount = async () => {
    if (!canDelete() || deletionConfirmation() !== deletionPhrase()) return;
    setDeletingAccount(true);
    setDeletionError(null);
    try {
      const result = await dashAuth<{ deleted: boolean; emailSent: boolean }>("/account/delete", { confirmation: deletionConfirmation(), schedule: true });
      if (!result.deleted) {
        setShowDeletionModal(false);
        await loadDeletionStatus();
        return;
      }
      await clearDashSession();
      window.location.assign("/login?account_deleted=1");
    } catch (reason) {
      setDeletionError(reason instanceof Error ? reason.message : tr("Unable to delete your account."));
      setShowDeletionModal(false);
      await loadDeletionStatus();
    } finally {
      setDeletingAccount(false);
    }
  };

  const cancelDeletion = async () => {
    setDeletingAccount(true);
    setDeletionError(null);
    try {
      await dashAuth("/account/deletion/cancel", {});
    } catch (reason) {
      setDeletionError(reason instanceof Error ? reason.message : tr("Try again in a moment."));
    } finally {
      await loadDeletionStatus();
      setDeletingAccount(false);
    }
  };

  const choosePhoto = (event: FieldEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError(tr("Choose a PNG, JPG or WebP image."));
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(tr("Profile pictures must be 5 MB or smaller."));
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        void shrinkProfilePhoto(reader.result).then(props.onPhotoSave).catch((reason) => setError(reason instanceof Error ? reason.message : tr("Unable to save the photo.")));
      }
    };
    reader.readAsDataURL(file);
  };

  const removePhoto = async () => {
    setRemovingPhoto(true);
    setError(null);
    try {
      await props.onPhotoRemove();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : tr("Unable to remove the photo."));
    } finally {
      setRemovingPhoto(false);
    }
  };

  return <>{(props.loading) ? (<AccountSkeleton />) : ((
    <Layer class="account-settings">
      <div class="acct-head">
        <ProfileAvatar src={props.profilePhoto || profile()?.profilePhotoUrl || null} name={profile()?.fullName} email={profile()?.email} size={64} />
        <div class="acct-head__text">
          <h2>{profile()?.fullName || props.account?.user.fullName || copy().centralAccount}</h2>
          <p>
            <span>{profile()?.email}</span>
            {props.account?.user.createdAt ? <span>{ui().accountMemberSince.replace("{{date}}", new Date(props.account.user.createdAt).toLocaleDateString())}</span> : null}
          </p>
        </div>
        <div class="acct-head__photo">
          <div>
            {props.profilePhoto || profile()?.profilePhotoUrl ? <Button data-kh-notrack kind="ghost" size="sm" renderIcon={TrashCan} disabled={removingPhoto()} onClick={() => void removePhoto()}>{removingPhoto() ? tr("Removing…") : copy().removePicture}</Button> : null}
            <FileUploaderButton data-kh-notrack id="account-profile-picture" accept={["image/png", "image/jpeg", "image/webp"]} buttonKind="tertiary" size="sm" labelText={copy().changePicture} disableLabelChanges onChange={choosePhoto} />
          </div>
          <span>{copy().imageFormats}</span>
        </div>
      </div>

      <Modal data-kh-notrack
        open={Boolean(contactWarning())}
        modalHeading={copy().contactMissingTitle}
        primaryButtonText={ui().close}
        onRequestSubmit={() => setContactWarning(null)}
        onRequestClose={() => setContactWarning(null)}
        size="xs"
      >
        <p>{contactWarning()}</p>
      </Modal>
      <Tabs selectedIndex={accountTab()} onChange={({ selectedIndex }) => setAccountTab(selectedIndex)}>
        <TabList aria-label={copy().accountSettings} contained={false}>
          <Tab data-kh-track="account_settings.profile">{copy().profile}</Tab><Tab data-kh-track="account_settings.billing">{copy().billing}</Tab><Tab data-kh-track="account_settings.connected_accounts">{copy().connectedAccounts}</Tab><Tab data-kh-track="account_settings.notifications">{copy().notifications}</Tab><Tab data-kh-track="account_settings.security">{copy().security}</Tab><Tab data-kh-track="account_settings.data">{copy().myData}</Tab><Tab data-kh-track="account_settings.account_deletion">{copy().accountDeletion}</Tab>
        </TabList>
        <TabPanels>
          <TabPanel>
            <Form class="acct-panel">
              <AccountGroup title={tr("Identity")} text={<>{copy().emailSupportReview.split("{{support}}")[0]}<Link data-kh-notrack href="#" inline class="account-support-link" onClick={(event: MouseEvent) => { event.preventDefault(); props.onContactSupport(); }}>{copy().emailSupportWord}</Link>{copy().emailSupportReview.split("{{support}}")[1]}</>}>
                <div class="acct-fields">
                  <TextInput id="as-full-name" labelText={copy().fullName} value={personal().full_name} onChange={(event) => setPersonal({ ...personal(), full_name: event.target.value })} />
                  <TextInput id="as-username" labelText={copy().username} value={personal().username} onChange={(event) => setPersonal({ ...personal(), username: event.target.value })} />
                  <div class="acct-locked">
                    <TextInput id="as-email" labelText={copy().emailAddress} value={profile()?.email || ""} readOnly />
                    <Locked size={16} aria-hidden="true" />
                  </div>
                  <TextInput id="as-company" labelText={copy().company} value={personal().company_name} onChange={(event) => setPersonal({ ...personal(), company_name: event.target.value })} />
                </div>
              </AccountGroup>
              <AccountGroup title={tr("Contact")} text={tr("The calling code must match your country.")}>
                <div class="acct-fields">
                  <div class="acct-phone">
                    <span class="cds--label" aria-hidden="true">{copy().phone}</span>
                    <div>
                      <TextInput id="as-calling-code" labelText={tr("Phone calling code")} hideLabel placeholder="+237" inputMode="numeric" value={personal().country_code ? `+${personal().country_code}` : ""} invalid={wrongCallingCode()} invalidText={tr("This calling code does not match your country.")} onChange={(event) => setPersonal({ ...personal(), country_code: normalizeCallingCode(event.target.value) })} />
                      <TextInput id="as-phone" labelText={copy().phone} hideLabel inputMode="tel" value={personal().phone} onChange={(event) => setPersonal({ ...personal(), phone: event.target.value })} />
                    </div>
                    {wrongCallingCode()
                      ? <p class="acct-danger" aria-hidden="true">{tr("This calling code does not match your country.")}</p>
                      : profile()?.country && !personal().country_code ? <p>{tr("Suggested: +{{code}}").replace("{{code}}", callingCodeForCountry(profile()?.country))}</p> : null}
                  </div>
                  <TextInput id="as-whatsapp" labelText={copy().whatsapp} value={personal().whatsapp} onChange={(event) => setPersonal({ ...personal(), whatsapp: event.target.value })} />
                </div>
              </AccountGroup>
              <AccountGroup title={tr("Preferences")}>
                <div class="acct-fields">
                  <Select data-kh-notrack id="as-contact" labelText={copy().preferredContact} value={personal().preferred_contact_method} onChange={(event) => setPersonal({ ...personal(), preferred_contact_method: event.target.value })}><SelectItem value="email" text={copy().email} /><SelectItem value="phone" text={copy().phone} /><SelectItem value="whatsapp" text={copy().whatsapp} /></Select>
                  <ComboBox data-kh-notrack
                    id="as-language"
                    titleText={copy().preferredLanguage}
                    placeholder={copy().searchLanguages}
                    items={LANGUAGE_OPTIONS}
                    selectedItem={LANGUAGE_OPTIONS.find((item) => item.id === personal().preferred_language) ?? LANGUAGE_OPTIONS.find((item) => item.id === "en") ?? null}
                    itemToString={(item) => item?.label ?? ""}
                    itemToElement={(item) => <span class="kh-language-combo-item"><LanguageFlag emoji={item.flag} />{item.label}</span>}
                    shouldFilterItem={({ item, inputValue }) => !inputValue || `${item.label} ${item.nativeLabel} ${item.id}`.toLowerCase().includes(inputValue.toLowerCase())}
                    onChange={({ selectedItem }) => { if (selectedItem) void changeLanguage(selectedItem.id); }}
                  />
                </div>
                <FormAction saving={saving()} label={copy().saveProfile} onClick={() => void saveProfileDetails()} />
              </AccountGroup>
            </Form>
          </TabPanel>
          <TabPanel>
            <Form class="acct-panel">
              <AccountGroup title={tr("Billing address")}>
                <div class="acct-fields">
                  <div class="acct-fields__wide"><TextInput id="as-address" labelText={copy().address} value={billing().address} onChange={(event) => setBilling({ ...billing(), address: event.target.value })} /></div>
                  <TextInput id="as-city" labelText={copy().city} value={billing().city} onChange={(event) => setBilling({ ...billing(), city: event.target.value })} />
                  <TextInput id="as-state" labelText={copy().stateRegion} value={billing().state_region} onChange={(event) => setBilling({ ...billing(), state_region: event.target.value })} />
                  <TextInput id="as-postal" labelText={copy().postalCode} value={billing().postal_code} onChange={(event) => setBilling({ ...billing(), postal_code: event.target.value })} />
                  <ComboBox data-kh-notrack
                    id="as-country"
                    titleText={copy().country}
                    placeholder={copy().searchCountries}
                    items={COUNTRY_OPTIONS}
                    selectedItem={countryOptionForValue(billing().country)}
                    itemToString={flaggedOptionText}
                    shouldFilterItem={flaggedOptionFilter((item) => item.search)}
                    onChange={({ selectedItem }) => setBilling({ ...billing(), country: selectedItem?.id || "" })}
                  />
                </div>
              </AccountGroup>
              <AccountGroup title={tr("Other information")}>
                <div class="acct-fields">
                  <Select data-kh-notrack id="as-timezone" labelText={copy().timezone} value={billing().timezone} onChange={(event) => setBilling({ ...billing(), timezone: event.target.value })}>{TIME_ZONES.map((timeZone) => <SelectItem value={timeZone} text={timeZone} />)}</Select>
                  <TextInput id="as-website" labelText={copy().website} value={billing().website} onChange={(event) => setBilling({ ...billing(), website: event.target.value })} />
                  <div class="acct-fields__wide"><TextArea id="as-bio" labelText={copy().bio} rows={3} value={billing().bio} onChange={(event) => setBilling({ ...billing(), bio: event.target.value })} /></div>
                </div>
                <FormAction saving={saving()} label={copy().saveBilling} onClick={() => void saveBillingDetails()} />
              </AccountGroup>
            </Form>
          </TabPanel>
          <TabPanel>
            <ConnectedAccountsPanel />
          </TabPanel>
          <TabPanel>
            <section class="acct-panel">
              <AccountGroup title={tr("What you receive")} text={copy().notificationIntro}>
                <ul class="acct-list">
                  <li class="acct-row">
                    <div class="acct-row__text"><strong>{copy().securityAlerts}</strong><span>{copy().alwaysOn}</span></div>
                    <Toggle data-kh-notrack id="as-security-alerts" labelText={copy().securityAlerts} hideLabel labelA={copy().off} labelB={copy().on} toggled disabled />
                  </li>
                  <li class="acct-row">
                    <div class="acct-row__text"><strong>{copy().marketingOffers}</strong><span>{copy().marketingOffersHelp}</span></div>
                    <Toggle data-kh-notrack id="as-marketing-offers" labelText={copy().marketingOffers} hideLabel labelA={copy().off} labelB={copy().on} toggled={preferences().marketingOffers} onToggle={(marketingOffers) => setPreferences((current) => ({ ...current, marketingOffers }))} />
                  </li>
                  <li class="acct-row">
                    <div class="acct-row__text"><strong>{copy().newsletter}</strong></div>
                    <Toggle data-kh-notrack id="as-newsletter" labelText={copy().newsletter} hideLabel labelA={copy().off} labelB={copy().on} toggled={preferences().newsletter} onToggle={(newsletter) => setPreferences((current) => ({ ...current, newsletter }))} />
                  </li>
                </ul>
                <FormAction saving={saving()} label={copy().savePreferences} onClick={() => void save({ notification_preferences: preferences() })} />
              </AccountGroup>
            </section>
          </TabPanel>
          <TabPanel>
            <section class="acct-panel">
              <PasswordSettings onRequestPasswordOtp={props.onRequestPasswordOtp} onChangePassword={props.onChangePassword} />
              <MfaSettings />
            </section>
            <SessionManagement active={accountTab() === ACCOUNT_TAB.security} />
            <ConnectedApps active={accountTab() === ACCOUNT_TAB.security} />
            <AccountActivity active={accountTab() === ACCOUNT_TAB.security} />
          </TabPanel>
          <TabPanel>
            <section class="acct-panel" id="my-data">
              <AccountGroup title={tr("Your privacy choices")} text={tr("Each option is separate and stays off until you turn it on. Your choice is kept in this browser for 180 days, and you can change it at any time.")}>
                <p>{allowedList()}</p>
                <div class="acct-actions">
                  <Button data-kh-notrack size="sm" kind="tertiary" onClick={openPreferences}>{tr("Manage cookies")}</Button>
                </div>
              </AccountGroup>
              <AccountGroup title={tr("Storage and rights")}>
                <p>{copy().myDataIntro}</p>
              </AccountGroup>
              <AccountGroup title={tr("Copy of your data")}>
                <p>{copy().dataExportIntro}</p>
                <div class="acct-actions">
                  <Button data-kh-notrack size="sm" kind="tertiary" renderIcon={Download} disabled={Boolean(exportingFormat())} onClick={() => void downloadAccountData("json")}>{copy().downloadJson}</Button>
                  <Button data-kh-notrack size="sm" kind="tertiary" renderIcon={Download} disabled={Boolean(exportingFormat())} onClick={() => void downloadAccountData("csv")}>{copy().downloadCsv}</Button>
                  {exportingFormat() ? <InlineLoading description={ui().preparingExport.replace("{{format}}", exportingFormat()!.toUpperCase())} /> : null}
                </div>
              </AccountGroup>
              <AccountGroup title={copy().accountDeletion}>
                <p>{copy().accountDeletionNote}</p>
                <div class="acct-actions">
                  <Button data-kh-notrack size="sm" kind="ghost" class="acct-link" onClick={() => setAccountTab(ACCOUNT_TAB.deletion)}>{copy().goToDeletion}</Button>
                </div>
              </AccountGroup>
            </section>
          </TabPanel>
          <TabPanel>
            <section class="acct-panel" id="account-deletion">
              <AccountGroup title={tr("Eligibility")} text={tr("You can request the deletion at any time. The account is deleted 60 days after it was created at the earliest, and only if no service is still active.")}>
                {deletionStatusLoading() && !deletionStatus() ? <SectionSkeleton lines={3} /> : null}
                {deletionStatus() ? (
                  <dl class="acct-figures">
                    <div>
                      <dt>{copy().accountAge}</dt>
                      <dd>{days(deletionStatus()!.accountAgeDays ?? 0)}</dd>
                      <dd>{copy().minimum}: {days(deletionStatus()!.minimumAgeDays)}</dd>
                    </div>
                    <div>
                      <dt>{copy().earliestDeletion}</dt>
                      <dd>{deletionStatus()!.eligibleAt ? new Date(deletionStatus()!.eligibleAt!).toLocaleDateString() : copy().unavailable}</dd>
                      <dd>{deletionStatus()!.eligibleAt ? new Date(deletionStatus()!.eligibleAt!).toLocaleTimeString() : copy().deletionUnavailable}</dd>
                    </div>
                    <div>
                      <dt>{copy().remainingCredit}</dt>
                      <dd>{currencyFromMicros(Number(deletionStatus()!.creditMicros || 0))}</dd>
                      <dd>{copy().outstandingAmount}: {currencyFromMicros(Number(deletionStatus()!.outstandingDebtMicros || 0))}</dd>
                    </div>
                    <div>
                      <dt>{copy().servicesBlocking}</dt>
                      <dd>{deletionStatus()!.activeServiceCount ?? 0}</dd>
                      {(deletionStatus()!.blockers || []).map((blocker) => <dd>{blocker.name} ({blocker.status})</dd>)}
                    </div>
                  </dl>
                ) : null}
                {Number(deletionStatus()?.outstandingDebtMicros || 0) > 0 ? (
                  <InlineNotification
                    kind="warning"
                    lowContrast
                    hideCloseButton
                    title={copy().outstandingAmount}
                    subtitle={tr("{v0}. Deletion does not extinguish amounts legally due.", { v0: currencyFromMicros(Number(deletionStatus()!.outstandingDebtMicros || 0)) })}
                  />
                ) : null}
                <div class="acct-actions">
                  <Button data-kh-notrack size="sm" kind="tertiary" renderIcon={Renew} disabled={deletionStatusLoading()} onClick={() => void loadDeletionStatus()}>{copy().refreshEligibility}</Button>
                </div>
              </AccountGroup>
              <AccountGroup title={tr("What is erased and kept")}>
                {copy().deletionRecords.split("\n").map((paragraph) => <p>{paragraph}</p>)}
                {deletionStatus() ? <p>{copy().deletionWait.replace("{{days}}", String(deletionStatus()!.reRegistrationWaitDays))}</p> : null}
              </AccountGroup>
              <AccountGroup title={copy().deletePermanently} text={deletionStatus()?.scheduledFor ? undefined : <span class="acct-danger">{copy().cannotUndo}</span>}>
                {deletionStatus()?.scheduledFor ? (
                  <InlineNotification
                    kind="info"
                    lowContrast
                    hideCloseButton
                    title={tr("Your account will be deleted on {v0}", { v0: deletionDate() })}
                    subtitle={`${tr("Until then it works as usual, and you can cancel the request.")} ${tr("If a service is still active that day, nothing is deleted.")}`}
                  />
                ) : null}
                <div class="acct-actions">
                  {deletionStatus()?.scheduledFor
                    ? <Button data-kh-notrack size="sm" kind="tertiary" disabled={deletingAccount() || deletionStatusLoading()} onClick={() => void cancelDeletion()}>{tr("Cancel the request")}</Button>
                    : <Button data-kh-notrack size="sm" kind="danger" renderIcon={TrashCan} disabled={!canDelete() || deletionStatusLoading()} onClick={() => void openDeletion()}>{deletionWaits() ? tr("Request deletion") : copy().deleteAccount}</Button>}
                </div>
              </AccountGroup>
            </section>
          </TabPanel>
        </TabPanels>
      </Tabs>
      <ComposedModal data-kh-notrack open={showDeletionModal()} onClose={() => !deletingAccount() && setShowDeletionModal(false)} size="sm">
        <ModalHeader title={copy().deletePermanently} label={copy().deleteModalLabel} closeModal={() => !deletingAccount() && setShowDeletionModal(false)} />
        <ModalBody class="acct-delete">
          {deletionWaits()
            ? <InlineNotification kind="warning" lowContrast hideCloseButton title={tr("Your account will be deleted on {v0}", { v0: deletionDate() })} subtitle={`${tr("Until then it works as usual, and you can cancel the request.")} ${tr("If a service is still active that day, nothing is deleted.")}`} />
            : <InlineNotification kind="error" lowContrast hideCloseButton title={copy().cannotUndo} subtitle={copy().unavailableImmediately} />}
          <ul>
            <li>{ui().deletionRuleProfile}</li>
            <li>{ui().deletionRuleKeys}</li>
            <li>{ui().deletionRuleCredit.replace("{{amount}}", currencyFromMicros(Number(deletionStatus()?.creditMicros || 0)))}</li>
            <li>{ui().deletionRuleWait}</li>
            <li>{ui().deletionRuleRecords}</li>
            <li>{ui().deletionRuleEmail}</li>
          </ul>
          <p class="body-copy">{copy().deletionPhraseHelp}</p>
          <p aria-live="polite"><strong>{deletionPhrase()}</strong></p>
          <TextInput id="account-delete-confirmation" labelText={copy().confirmationPhrase} value={deletionConfirmation()} onChange={(event) => setDeletionConfirmation(event.target.value)} invalid={Boolean(deletionConfirmation()) && deletionConfirmation() !== deletionPhrase()} invalidText={copy().phraseMismatch} autocomplete="off" />
        </ModalBody>
        <ModalFooter>
          <Button data-kh-notrack kind="secondary" disabled={deletingAccount()} onClick={() => setShowDeletionModal(false)}>{copy().cancel}</Button>
          <Button data-kh-notrack kind="danger" disabled={deletingAccount() || !canDelete() || deletionConfirmation() !== deletionPhrase()} onClick={() => void deleteAccount()}>{deletionWaits() ? tr("Request deletion") : deletingAccount() ? copy().deleting : copy().deletePermanently}</Button>
        </ModalFooter>
      </ComposedModal>
    </Layer>
  ))}</>;
}

function AccountSkeleton() {
  const copy = currentAccountCopy;
  return (
    <div class="account-settings" aria-label={copy().loadingAccount} aria-busy="true">
      <div class="acct-head">
        <SkeletonPlaceholder class="acct-head__wait" />
        <div class="acct-head__text"><SkeletonText heading width="12rem" /><SkeletonText width="18rem" /></div>
      </div>
      <div class="kh-skel-tabs">{[0, 1, 2, 3, 4, 5, 6].map(() => <SkeletonText width="5rem" />)}</div>
      <div class="acct-panel">
        {[4, 2, 2].map((fields) => (
          <AccountGroup title={<SkeletonText width="6rem" />}>
            <div class="acct-fields">{Array.from({ length: fields }, () => <SkeletonPlaceholder class="acct-field-wait" />)}</div>
          </AccountGroup>
        ))}
      </div>
    </div>
  );
}

function FormAction(props: { saving: boolean; label: string; onClick: () => void }) {
  const copy = currentAccountCopy;
  return (
    <div class="form-action">
      <Button data-kh-notrack disabled={props.saving} onClick={props.onClick}>{props.label}</Button>
      {props.saving ? <InlineLoading description={copy().saving} /> : null}
    </div>
  );
}

function PasswordSettings(props: {
  onRequestPasswordOtp: () => Promise<boolean>;
  onChangePassword: (code: string, password: string) => Promise<void>;
}) {
  const copy = currentAccountCopy;
  const [requested, setRequested] = createSignal(false);
  const [requesting, setRequesting] = createSignal(false);
  const [saving, setSaving] = createSignal(false);
  const [code, setCode] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [confirm, setConfirm] = createSignal("");
  const [error, setError] = createSignal<string | null>(null);
  createToastWhen(error, (value) => ({ kind: "error", title: copy().passwordChangeFailed, subtitle: value }), () => setError(null));
  const [signInProviders, setSignInProviders] = createSignal<string[] | null>(null);
  const [passwordConfigured, setPasswordConfigured] = createSignal(false);

  onMount(() => {
    let active = true;
    void supabaseBrowser.auth.getUserIdentities().then(({ data }) => {
      if (!active) return;
      const providers = (data?.identities || []).map((identity) => identity.provider);
      setSignInProviders(providers);
      setPasswordConfigured(providers.includes("email"));
    });
    onCleanup(() => { active = false; });
  });

  const requestCode = async () => {
    setRequesting(true);
    setError(null);
    const sent = await props.onRequestPasswordOtp();
    setRequested(sent);
    setRequesting(false);
  };

  const savePassword = async () => {
    if (password() !== confirm()) {
      setError(copy().passwordsMismatch);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await props.onChangePassword(code(), password());
      setPasswordConfigured(true);
      setRequested(false);
      setCode("");
      setPassword("");
      setConfirm("");
    } catch (reason) {
      setError(isWeakPassword(reason) ? passwordRule(currentDashCopy().locale) : reason instanceof Error ? reason.message : copy().passwordChangeFailed);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AccountGroup
      title={tr("Password")}
      text={signInProviders() === null
        ? copy().passwordMethodLoading
        : passwordConfigured()
          ? copy().passwordIntro
          : copy().passwordSetupIntro}
    >
      {!requested() ? (
        <div class="acct-actions">
          <Button data-kh-notrack size="sm" kind="tertiary" disabled={requesting() || signInProviders() === null} onClick={() => void requestCode()}>{passwordConfigured() ? copy().changePassword : copy().setPassword}</Button>
          {requesting() ? <InlineLoading description={copy().sending} /> : null}
        </div>
      ) : (
        <Form class="acct-narrow">
          <TextInput id="as-otp" labelText={copy().sixDigitOtp} hideLabel placeholder={copy().sixDigitOtp} leadingIcon={<Email size={16} />} inputMode="numeric" autocomplete="one-time-code" maxLength={6} value={code()} onChange={(event) => setCode(event.target.value)} />
          <PasswordInput id="as-new-password" labelText={copy().newPassword} hideLabel helperText={passwordRule(currentDashCopy().locale)} placeholder={copy().newPassword} leadingIcon={<Password size={16} />} value={password()} onChange={(event) => setPassword(event.target.value)} autocomplete="new-password" />
          <PasswordInput id="as-confirm-password" labelText={copy().confirmPassword} hideLabel placeholder={copy().confirmPassword} leadingIcon={<Password size={16} />} value={confirm()} onChange={(event) => setConfirm(event.target.value)} autocomplete="new-password" />
          <PasswordGenerateButton onGenerate={(value) => { setPassword(value); setConfirm(value); }} />
          <div class="acct-actions">
            <Button data-kh-notrack size="sm" disabled={saving() || code().length !== 6 || !password() || !confirm()} onClick={() => void savePassword()}>{copy().savePassword}</Button>
            {saving() ? <InlineLoading description={copy().changing} /> : null}
          </div>
        </Form>
      )}
    </AccountGroup>
  );
}

function MfaSettings() {
  const [factors, setFactors] = createSignal<Array<{ id: string; friendly_name?: string | null; status: string }>>([]);
  const [loading, setLoading] = createSignal(true);
  const [enrolling, setEnrolling] = createSignal(false);
  const [factorId, setFactorId] = createSignal<string | null>(null);
  const [challengeId, setChallengeId] = createSignal<string | null>(null);
  const [qrCode, setQrCode] = createSignal<string | null>(null);
  const [secret, setSecret] = createSignal<string | null>(null);
  const [code, setCode] = createSignal("");
  const [removeFactorId, setRemoveFactorId] = createSignal<string | null>(null);
  const [removeChallengeId, setRemoveChallengeId] = createSignal<string | null>(null);
  const [removeCode, setRemoveCode] = createSignal("");
  const [error, setError] = createSignal<string | null>(null);
  createToastWhen(error, (value) => ({ kind: "error", title: tr("Two-factor authentication"), subtitle: value }), () => setError(null));
  const [message, setMessage] = createSignal<string | null>(null);
  createToastWhen(message, (value) => ({ kind: "success", title: value }), () => setMessage(null));

  const verifiedFactors = () => factors().filter((factor) => factor.status === "verified");

  const loadFactors = async () => {
    setLoading(true);
    const { data, error: factorError } = await supabaseBrowser.auth.mfa.listFactors();
    if (factorError) setError(factorError.message);
    setFactors((data?.totp || []).map((factor) => ({ id: factor.id, friendly_name: factor.friendly_name, status: factor.status })));
    setLoading(false);
  };

  onMount(() => { void loadFactors(); });

  const nextFactorName = () => {
    const used = new Set(factors().map((factor) => factor.friendly_name).filter(Boolean));
    const preferred = verifiedFactors().length === 0
      ? ["KmerHosting Primary", "KmerHosting Backup"]
      : ["KmerHosting Backup", "KmerHosting Primary"];
    return preferred.find((name) => !used.has(name)) || "KmerHosting Authenticator " + (factors().length + 1);
  };

  const enroll = async () => {
    if (verifiedFactors().length >= 2) {
      setError(tr("You can keep up to two authenticator apps on your account."));
      return;
    }
    setEnrolling(true);
    setError(null);
    setMessage(null);
    const { data, error: enrollError } = await supabaseBrowser.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: nextFactorName(),
      issuer: "KmerHosting",
    });
    if (enrollError || !data?.id || !data.totp) {
      setError(enrollError?.message || tr("Unable to start two-factor authentication setup."));
      setEnrolling(false);
      return;
    }
    const { data: challenge, error: challengeError } = await supabaseBrowser.auth.mfa.challenge({ factorId: data.id });
    if (challengeError || !challenge?.id) {
      setError(challengeError?.message || tr("Unable to start the verification challenge."));
      setEnrolling(false);
      return;
    }
    setFactorId(data.id);
    setChallengeId(challenge.id);
    setQrCode(data.totp.qr_code);
    setSecret(data.totp.secret);
    setCode("");
    setEnrolling(false);
  };

  const verify = async () => {
    if (!factorId() || !challengeId() || !/^\d{6}$/.test(code().trim())) return;
    setEnrolling(true);
    setError(null);
    const { error: verifyError } = await supabaseBrowser.auth.mfa.verify({ factorId: factorId()!, challengeId: challengeId()!, code: code().trim() });
    if (verifyError) setError(verifyError.message);
    else {
      setMessage(verifiedFactors().length === 0 ? tr("Two-factor authentication is enabled.") : tr("Backup authenticator is enabled."));
      setFactorId(null);
      setChallengeId(null);
      setQrCode(null);
      setSecret(null);
      setCode("");
      await loadFactors();
    }
    setEnrolling(false);
  };

  const remove = async (id: string) => {
    setEnrolling(true);
    setError(null);
    setMessage(null);
    try {
      const { data: assurance, error: assuranceError } = await supabaseBrowser.auth.mfa.getAuthenticatorAssuranceLevel();
      if (assuranceError) throw assuranceError;

      if (assurance?.currentLevel !== "aal2") {
        const { data: challenge, error: challengeError } = await supabaseBrowser.auth.mfa.challenge({ factorId: id });
        if (challengeError || !challenge?.id) throw challengeError || new Error(tr("Unable to start two-factor verification."));
        setRemoveFactorId(id);
        setRemoveChallengeId(challenge.id);
        setRemoveCode("");
        return;
      }

      const { error: removeError } = await supabaseBrowser.auth.mfa.unenroll({ factorId: id });
      if (removeError) throw removeError;
      setMessage(tr("Authenticator removed."));
      await loadFactors();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : tr("Unable to remove two-factor authentication."));
    } finally {
      setEnrolling(false);
    }
  };

  const verifyAndRemove = async () => {
    if (!removeFactorId() || !removeChallengeId() || !/^\d{6}$/.test(removeCode().trim())) return;
    setEnrolling(true);
    setError(null);
    setMessage(null);
    try {
      const { error: verifyError } = await supabaseBrowser.auth.mfa.verify({
        factorId: removeFactorId()!,
        challengeId: removeChallengeId()!,
        code: removeCode().trim(),
      });
      if (verifyError) throw verifyError;

      const { error: removeError } = await supabaseBrowser.auth.mfa.unenroll({ factorId: removeFactorId()! });
      if (removeError) throw removeError;

      setRemoveFactorId(null);
      setRemoveChallengeId(null);
      setRemoveCode("");
      setMessage(tr("Authenticator removed."));
      await loadFactors();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : tr("Unable to remove two-factor authentication."));
      if (removeFactorId()) {
        const { data: challenge } = await supabaseBrowser.auth.mfa.challenge({ factorId: removeFactorId()! });
        if (challenge?.id) setRemoveChallengeId(challenge.id);
      }
    } finally {
      setEnrolling(false);
    }
  };

  return (
    <AccountGroup
      title={tr("Two-factor authentication")}
      text={tr("Protect your KmerHosting account with an authenticator app. You can register up to two authenticators so one can be kept as a backup.")}
    >
      {loading() ? <SectionSkeleton lines={2} /> : null}
      {verifiedFactors().length ? (
        <ul class="acct-list">
          {verifiedFactors().map((factor, index) => (
            <li class="acct-row">
              <span class="team-mark" aria-hidden="true"><Password size={16} /></span>
              <div class="acct-row__text">
                <strong>{factor.friendly_name || (index === 0 ? tr("Primary authenticator") : tr("Backup authenticator"))}</strong>
                <Tag class="kh-dot" size="sm" type={index === 0 ? "green" : "blue"}>{index === 0 ? tr("Primary") : tr("Backup")}</Tag>
              </div>
              <div class="acct-row__actions">
                <Button data-kh-notrack kind="danger--ghost" size="sm" disabled={enrolling()} onClick={() => void remove(factor.id)}>{tr("Remove")}</Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {!loading() && verifiedFactors().length === 2 ? <p class="acct-note">{tr("Two authenticator apps are configured. Keep the backup on a separate device or app.")}</p> : null}
      {!loading() && verifiedFactors().length < 2 && !factorId() ? (
        <div class="acct-actions">
          <Button data-kh-notrack size="sm" kind="tertiary" disabled={enrolling()} onClick={() => void enroll()}>
            {enrolling() ? tr("Preparing…") : verifiedFactors().length === 0 ? tr("Set up authenticator app") : tr("Add backup authenticator")}
          </Button>
        </div>
      ) : null}
      {removeFactorId() && removeChallengeId() ? (
        <div class="acct-narrow">
          <p>{tr("Enter the six-digit code from this authenticator to confirm removal.")}</p>
          <TextInput
            id="mfa-remove-verification-code"
            labelText={tr("Verification code")}
            value={removeCode()}
            onChange={(event) => setRemoveCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autocomplete="one-time-code"
          />
          <div class="acct-actions">
            <Button data-kh-notrack size="sm" kind="danger" disabled={enrolling() || !/^\d{6}$/.test(removeCode())} onClick={() => void verifyAndRemove()}>
              {enrolling() ? tr("Verifying…") : tr("Verify and remove")}
            </Button>
            <Button data-kh-notrack size="sm" kind="ghost" disabled={enrolling()} onClick={() => {
              setRemoveFactorId(null);
              setRemoveChallengeId(null);
              setRemoveCode("");
              setError(null);
            }}>{tr("Cancel")}</Button>
          </div>
        </div>
      ) : null}
      {factorId() && qrCode() ? (
        <div class="acct-narrow">
          <p>{tr("Scan this QR code with your authenticator app, then enter the six-digit code.")}</p>
          <img src={qrCode()!} alt={tr("Authenticator setup QR code")} width={180} height={180} />
          <p class="acct-note">{tr("Manual setup key:")} <code>{secret()}</code></p>
          <TextInput id="mfa-verification-code" labelText={tr("Verification code")} value={code()} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autocomplete="one-time-code" />
          <div class="acct-actions"><Button data-kh-notrack size="sm" disabled={enrolling() || !/^\d{6}$/.test(code())} onClick={() => void verify()}>{enrolling() ? tr("Verifying…") : tr("Verify and enable")}</Button></div>
        </div>
      ) : null}
    </AccountGroup>
  );
}
