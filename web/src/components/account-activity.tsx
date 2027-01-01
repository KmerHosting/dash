import { createSignal, createEffect, on, onCleanup } from "solid-js";
import { Button, InlineNotification } from "@/carbon";
import { AccountListHead, dateAndTime } from "@/components/account-panels";
import { dashAuth } from "@/lib/dash-auth-api";
import { tr } from "@/lib/ui-i18n";
import { SectionSkeleton } from "@/components/loading-skeletons";

// "Account activity" (security area): the signed-in customer's own security and service events,
// from the /account/activity route. Newest first, loaded 20 at a time.

type ActivityItem = {
  id: string;
  source: "security" | "service";
  type: string;
  title: string;
  detail: string;
  severity: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
};
type ActivityResponse = { items: ActivityItem[]; total: number; limit: number; offset: number };

const PAGE = 20;

// Security events are stored as codes; known ones are shown as sentences in the account language.
function securityTitle(code: string) {
  switch (code) {
    case "auth.login.password": return tr("Signed in");
    case "auth.password_reset": return tr("Password reset");
    case "auth.registration.completed":
    case "auth.profile.created": return tr("Account created");
    case "account.password_change.requested": return tr("Password change requested");
    case "account.password_change.completed": return tr("Password changed");
    case "account.profile.updated": return tr("Profile updated");
    case "account.session.revoked": return tr("Session signed out");
    case "account.sessions.others_revoked": return tr("Other sessions signed out");
    case "account.api_key.created": return tr("API key created");
    case "account.api_key.revoked": return tr("API key revoked");
    case "account.api_key.enabled":
    case "account.api_key.disabled": return tr("API key updated");
    case "account.data_export.requested": return tr("Data export requested");
    case "account.sso.launched":
    case "account.sso.exchanged": return tr("Signed in to a product");
    case "service.auto_renew_changed": return tr("Auto-renew changed");
    case "service.credential_revealed": return tr("Service password viewed");
    case "service.credential_saved": return tr("Service password saved");
    case "team.member.write": return tr("Change made by a person on the account");
    case "team.sso.launched": return tr("VPS portal opened by a person on the account");
    case "team.invitation.sent": return tr("Invitation sent");
    case "team.invitation.revoked": return tr("Invitation cancelled");
    case "team.invitation.accepted": return tr("Invitation accepted");
    case "team.invitation.declined": return tr("Invitation declined");
    case "team.member.updated": return tr("Access updated");
    case "team.member.removed": return tr("Access removed");
    case "team.member.left": return tr("A person left the account");
    default: return tr("Other account action");
  }
}

function deviceLabel(userAgent: string | null) {
  const value = userAgent || "";
  if (!value) return "";
  const browser = /Edg\//.test(value) ? "Edge" : /Firefox\//.test(value) ? "Firefox" : /Chrome\//.test(value) ? "Chrome" : /Safari\//.test(value) ? "Safari" : "";
  const platform = /Windows/i.test(value) ? "Windows" : /Android/i.test(value) ? "Android" : /iPhone|iPad/i.test(value) ? "iOS" : /Mac OS X|Macintosh/i.test(value) ? "macOS" : /Linux/i.test(value) ? "Linux" : "";
  return [browser, platform].filter(Boolean).join(" / ");
}

export function AccountActivity(props: { active: boolean }) {
  
  const [items, setItems] = createSignal<ActivityItem[]>([]);
  const [total, setTotal] = createSignal(0);
  const [loading, setLoading] = createSignal(false);
  const [loaded, setLoaded] = createSignal(false);
  const [error, setError] = createSignal("");

  const load = async (offset: number) => {
    setLoading(true);
    setError("");
    try {
      const result = await dashAuth<ActivityResponse>("/account/activity", { limit: PAGE, offset });
      setItems((current) => (offset === 0 ? result.items : [...current, ...result.items]));
      setTotal(result.total);
      setLoaded(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : tr("Try again in a moment."));
    } finally {
      setLoading(false);
    }
  };

  createEffect(on([() => props.active, loaded], () => {
    if (!props.active || loaded()) return;
    let cancelled = false;
    dashAuth<ActivityResponse>("/account/activity", { limit: PAGE, offset: 0 })
      .then((result) => {
        if (cancelled) return;
        setItems(result.items);
        setTotal(result.total);
        setLoaded(true);
      })
      .catch((reason) => { if (!cancelled) setError(reason instanceof Error ? reason.message : tr("Try again in a moment.")); });
    onCleanup(() => { cancelled = true; });
  }));

  return (
    <section class="acct-panel">
      <AccountListHead title={tr("Account activity")} text={tr("Recent sign-ins, security changes and service events on your account. Only your own activity is shown.")} busy={loading()} onRefresh={() => void load(0)} />
      {(loading() || (props.active && !error())) && !loaded() ? <SectionSkeleton table={{ columns: 4, rows: 5 }} /> : null}
      {error() ? <InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load account activity")} subtitle={error()} /> : null}
      {loaded() && !items().length ? <p class="acct-note">{tr("No account activity yet.")}</p> : null}
      <ul class="acct-list">
        {items().map((item) => (
          <li class="acct-event">
            <div>
              <strong>{item.source === "security" ? securityTitle(item.type) : item.title}</strong>
              {item.detail ? <span>{item.detail}</span> : null}
            </div>
            <span>{item.source === "security" ? tr("Security event") : tr("Service event")}</span>
            <span>{[item.ipAddress, deviceLabel(item.userAgent)].filter(Boolean).join(" · ")}</span>
            <time datetime={item.createdAt}>{dateAndTime(item.createdAt)}</time>
          </li>
        ))}
      </ul>
      {items().length < total() ? (
        <div class="acct-actions">
          <Button data-kh-track="account_activity.load_more" kind="tertiary" size="sm" disabled={loading()} onClick={() => void load(items().length)}>{tr("Load more")}</Button>
          {loading() && loaded() ? <SectionSkeleton lines={2} /> : null}
        </div>
      ) : null}
    </section>
  );
}
