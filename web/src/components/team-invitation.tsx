import { createRenderEffect, createSignal, onMount, Show, type JSX } from "solid-js";
import { Button, SkeletonText } from "@/carbon";
import { Checkmark, CheckmarkOutline, CloudOffline, Email, Time, UserAvatar } from "@/carbon/icons";
import { useDashTheme } from "@/components/carbon-theme-provider";
import type { TeamOverview } from "@/components/team-view";
import { clearDashSession, DashAuthError, dashTeam, hasDashImpersonationSession, hasDashSession } from "@/lib/dash-auth-api";
import { openMemberAccount, type MemberAccount } from "@/lib/member-account";
import { currentDashCopy } from "@/lib/dash-i18n";
import { needsMfaChallenge, saveMfaContinuation } from "@/lib/mfa-auth";
import { useRouter } from "@/lib/router";
import { currentSupabaseSession } from "@/lib/supabase-browser";
import { permissionLabel, roleLabel } from "@/lib/team-texts";
import { setUiLocale, tr } from "@/lib/ui-i18n";

// /team-invitation/?token=<token>: the link of the invitation email. The link alone opens nothing:
// the person signs in with the invited address, sees who invites them and answers. One card for every
// state (styles/invitation.scss): the logo, a mark, a title, a sentence, then the buttons.

type Invitation = TeamOverview["invitations"][number];
/** What the answer is sent with: the token of the link, or an invitation found under the person's own address. */
type Target = { token: string } | { invitationId: string };
type State =
  | { kind: "loading" } | { kind: "signed-out" } | { kind: "declined" }
  | { kind: "ready"; invitation: Invitation; target: Target }
  | { kind: "gone"; accounts: MemberAccount[] }
  | { kind: "other"; email: string; signedInAs: string }
  | { kind: "failed"; text: string };

const initial = (text: string) => [...text.trim()][0]?.toUpperCase() ?? "";

function Card(props: { mark: JSX.Element; title: string; text?: string; children?: JSX.Element }) {
  return (
    <>
      <span class="invite-card__mark" aria-hidden="true">{props.mark}</span>
      <h1 id="invite-title">{props.title}</h1>
      <Show when={props.text}><p class="invite-card__text">{props.text}</p></Show>
      {props.children}
    </>
  );
}

export function TeamInvitation() {
  const router = useRouter();
  const theme = useDashTheme();
  createRenderEffect(() => setUiLocale(currentDashCopy().locale));
  const token = typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("token") || "";
  const here = () => `${window.location.pathname}${window.location.search}`;
  const signIn = (page: "login" | "register") => `/${page}/?return_to=${encodeURIComponent(here())}`;
  const [state, setState] = createSignal<State>({ kind: "loading" });
  const [busy, setBusy] = createSignal(false);

  // The server says only that the link does not work. What the person can do next is on their own
  // overview: an invitation sent again under a new link, or the accounts they already work on.
  const gone = async (): Promise<State> => {
    const overview = await dashTeam<TeamOverview>("/overview").catch(() => null);
    const waiting = overview?.invitations ?? [];
    if (waiting.length === 1) return { kind: "ready", invitation: waiting[0], target: { invitationId: waiting[0].id } };
    return { kind: "gone", accounts: overview?.accounts ?? [] };
  };

  const failed = async (reason: unknown): Promise<State> => {
    const text = reason instanceof Error ? reason.message : tr("Try again in a moment.");
    if (!(reason instanceof DashAuthError)) return { kind: "failed", text };
    if (reason.status === 401) return { kind: "signed-out" };
    if (reason.code === "invitation_not_found") return gone();
    if (reason.code !== "invitation_other_address") return { kind: "failed", text };
    const session = hasDashImpersonationSession() ? null : await currentSupabaseSession().catch(() => null);
    return { kind: "other", email: String(reason.details?.email || ""), signedInAs: session?.user.email || "" };
  };

  const load = async () => {
    setState({ kind: "loading" });
    try {
      if (!(await hasDashSession())) return setState({ kind: "signed-out" });
      if (await needsMfaChallenge()) {
        saveMfaContinuation({ kind: "dash", returnTo: here() });
        return router.replace("/mfa/");
      }
      const { invitation } = await dashTeam<{ invitation: Invitation }>("/invitations/view", { token });
      setState({ kind: "ready", invitation, target: { token } });
    } catch (reason) {
      setState(await failed(reason));
    }
  };
  onMount(() => void load());

  const answer = async (target: Target, accept: boolean) => {
    setBusy(true);
    try {
      const result = await dashTeam<{ account?: MemberAccount }>(accept ? "/invitations/accept" : "/invitations/decline", target);
      if (accept && result.account) return openMemberAccount(result.account);
      setState({ kind: "declined" });
    } catch (reason) {
      setState(await failed(reason));
    } finally {
      setBusy(false);
    }
  };

  const switchAccount = async () => {
    await clearDashSession().catch(() => undefined);
    router.replace(signIn("login"));
  };

  return (
    <main class="invite-page">
      <section class="invite-card" aria-labelledby="invite-title" aria-busy={state().kind === "loading"} aria-live="polite">
        <img class="invite-card__logo" src={theme.isDark ? "/brand/logo-inline-white.png" : "/brand/logo-inline-blue.png"} alt="KmerHosting" width={539} height={100} />
        {(() => {
          const current = state();
          switch (current.kind) {
            case "loading":
              return (
                <div class="invite-card__loading" aria-hidden="true"><SkeletonText heading width="70%" /><SkeletonText width="90%" /><SkeletonText width="60%" /></div>
              );
            case "signed-out":
              return (
                <Card
                  mark={<Email size={24} />}
                  title={tr("You are invited to a KmerHosting account")}
                  text={tr("Sign in with the address that received the invitation. If it has no KmerHosting account yet, create one with that address.")}
                >
                  <div class="invite-card__actions">
                    <Button href={signIn("login")}>{tr("Sign in")}</Button>
                    <Button kind="tertiary" href={signIn("register")}>{tr("Create an account")}</Button>
                  </div>
                </Card>
              );
            case "ready":
              return (
                <Card mark={initial(current.invitation.account.name)} title={tr("Invitation to the account of {name}", { name: current.invitation.account.name })}>
                  <div class="invite-card__panel">
                    <dl>
                      <div><dt>{tr("Sent by")}</dt><dd>{current.invitation.account.email}</dd></div>
                      <div><dt>{tr("Role")}</dt><dd>{roleLabel(current.invitation.role)}</dd></div>
                    </dl>
                    <h2>{tr("What you can do there")}</h2>
                    <ul>{current.invitation.permissions.map((permission) => <li><Checkmark size={16} aria-hidden="true" /><span>{permissionLabel(permission)}</span></li>)}</ul>
                  </div>
                  <div class="invite-card__actions">
                    <Button disabled={busy()} onClick={() => void answer(current.target, true)}>{tr("Accept")}</Button>
                    <Button kind="ghost" disabled={busy()} onClick={() => void answer(current.target, false)}>{tr("Decline")}</Button>
                  </div>
                  <p class="invite-card__note">{tr("Your own account does not change. The owner sees your name, your email address and the changes you make.")}</p>
                </Card>
              );
            case "declined":
              return (
                <Card mark={<CheckmarkOutline size={24} />} title={tr("Invitation declined")} text={tr("Nothing changes on your account.")}>
                  <div class="invite-card__actions"><Button href="/">{tr("Open the dashboard")}</Button></div>
                </Card>
              );
            case "other":
              return (
                <Card
                  mark={<UserAvatar size={24} />}
                  title={tr("This invitation is for another address")}
                  text={tr("This invitation was sent to {email}. Sign in with that address.", { email: current.email })}
                >
                  <Show when={current.signedInAs}>
                    <p class="invite-card__person">
                      <span aria-hidden="true">{initial(current.signedInAs)}</span>
                      <bdi>{tr("Signed in as {email}", { email: current.signedInAs })}</bdi>
                    </p>
                  </Show>
                  <div class="invite-card__actions">
                    <Button onClick={() => void switchAccount()}>{tr("Use another account")}</Button>
                    <Button kind="ghost" href="/">{tr("Open the dashboard")}</Button>
                  </div>
                </Card>
              );
            case "gone":
              return (
                <Card
                  mark={<Time size={24} />}
                  title={tr("This invitation is not valid")}
                  text={tr("It has expired, was already answered, cancelled or replaced, or the link is incomplete. Open the link of the latest email, or ask for a new invitation.")}
                >
                  <Show when={current.accounts.length}>
                    <div class="invite-card__panel">
                      <h2>{tr("Accounts you work on")}</h2>
                      <ul class="invite-card__accounts">
                        {current.accounts.map((account) => (
                          <li><bdi>{account.name}</bdi><Button kind="ghost" size="sm" onClick={() => openMemberAccount(account)}>{tr("Open")}</Button></li>
                        ))}
                      </ul>
                    </div>
                  </Show>
                  <div class="invite-card__actions"><Button href="/">{tr("Open the dashboard")}</Button></div>
                </Card>
              );
            default:
              return (
                <Card mark={<CloudOffline size={24} />} title={tr("Unable to open the invitation")} text={current.text}>
                  <div class="invite-card__actions">
                    <Button onClick={() => void load()}>{tr("Try again")}</Button>
                    <Button kind="ghost" href="/">{tr("Open the dashboard")}</Button>
                  </div>
                </Card>
              );
          }
        })()}
      </section>
    </main>
  );
}
