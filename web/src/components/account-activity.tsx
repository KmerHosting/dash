import { createSignal, createEffect, on, onCleanup } from "solid-js";
import { Button, InlineNotification, Tag, Tile } from "@/carbon";
import { Renew } from "@/carbon/icons";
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
    <Tile class="account-sessions-card account-activity-card">
      <div class="account-sessions-card__heading">
        <div>
          <h4>{tr("Account activity")}</h4>
          <p>{tr("Recent sign-ins, security changes and service events on your account. Only your own activity is shown.")}</p>
        </div>
        <div class="account-sessions-card__heading-actions">
          <Button kind="ghost" size="sm" renderIcon={Renew} disabled={loading()} onClick={() => void load(0)}>{tr("Refresh")}</Button>
        </div>
      </div>
      {(loading() || (props.active && !error())) && !loaded() ? <SectionSkeleton table={{ columns: 4, rows: 5 }} /> : null}
      {error() ? <InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load account activity")} subtitle={error()} /> : null}
      {loaded() && !items().length ? <p class="table-secondary">{tr("No account activity yet.")}</p> : null}
      <div class="account-session-list">
        {items().map((item) => {
          const device = deviceLabel(item.userAgent);
          return (
            <div class="account-session">
              <div class="account-session__head">
                <div>
                  <div class="account-session__title">
                    <strong>{item.source === "security" ? securityTitle(item.type) : item.title}</strong>
                    <Tag size="sm" type={item.source === "security" ? "blue" : "gray"}>{item.source === "security" ? tr("Security event") : tr("Service event")}</Tag>
                  </div>
                  <span>{[new Date(item.createdAt).toLocaleString(), item.ipAddress, device].filter(Boolean).join(" · ")}</span>
                  {item.detail ? <p class="table-secondary">{item.detail}</p> : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {items().length < total() ? (
        <div class="form-action">
          <Button kind="tertiary" size="sm" disabled={loading()} onClick={() => void load(items().length)}>{tr("Load more")}</Button>
          {loading() && loaded() ? <SectionSkeleton lines={2} /> : null}
        </div>
      ) : null}
    </Tile>
  );
}
