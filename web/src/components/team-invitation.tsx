import { createSignal, onMount } from "solid-js";
import { Button, InlineNotification, Layer } from "@/carbon";
import { SectionSkeleton } from "@/components/loading-skeletons";
import { clearDashSession, DashAuthError, dashTeam, hasDashSession } from "@/lib/dash-auth-api";
import { openMemberAccount, type Permission } from "@/lib/member-account";
import { needsMfaChallenge, saveMfaContinuation } from "@/lib/mfa-auth";
import { useRouter } from "@/lib/router";
import { permissionLabel, roleLabel } from "@/lib/team-texts";
import { tr } from "@/lib/ui-i18n";

// /team-invitation/?token=<token>: the link of the invitation email. The link alone opens nothing:
// the person signs in with the invited address, sees who invites them and answers.

type Invitation = { id: string; account: { id: string; name: string; email: string }; role: string; permissions: Permission[]; expiresAt: string };
type State =
  | { kind: "loading" } | { kind: "signed-out" } | { kind: "declined" }
  | { kind: "ready"; invitation: Invitation }
  | { kind: "gone"; text: string } | { kind: "other"; text: string } | { kind: "failed"; text: string };

export function TeamInvitation() {
  const router = useRouter();
  const token = typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("token") || "";
  const here = () => `${window.location.pathname}${window.location.search}`;
  const signIn = (page: "login" | "register") => `/${page}/?return_to=${encodeURIComponent(here())}`;
  const [state, setState] = createSignal<State>({ kind: "loading" });
  const [busy, setBusy] = createSignal(false);

  const failed = (reason: unknown): State => {
    const text = reason instanceof Error ? reason.message : tr("Try again in a moment.");
    if (!(reason instanceof DashAuthError)) return { kind: "failed", text };
    if (reason.status === 401) return { kind: "signed-out" };
    if (reason.code === "invitation_other_address") return { kind: "other", text: tr("This invitation was sent to {email}. Sign in with that address.", { email: String(reason.details?.email || "") }) };
    return reason.code === "invitation_not_found" ? { kind: "gone", text } : { kind: "failed", text };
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
      setState({ kind: "ready", invitation });
    } catch (reason) {
      setState(failed(reason));
    }
  };
  onMount(() => void load());

  const answer = async (accept: boolean) => {
    setBusy(true);
    try {
      const result = await dashTeam<{ account?: { id: string; name: string; email: string; permissions: Permission[] } }>(accept ? "/invitations/accept" : "/invitations/decline", { token });
      if (accept && result.account) return openMemberAccount(result.account);
      setState({ kind: "declined" });
    } catch (reason) {
      setState(failed(reason));
    } finally {
      setBusy(false);
    }
  };

  const switchAccount = async () => {
    await clearDashSession().catch(() => undefined);
    router.replace(signIn("login"));
  };

  return (
    <main class="charge-page">
      <Layer withBackground class="charge-panel">
        <p class="charge-brand">KmerHosting</p>
        {(() => {
          const current = state();
          switch (current.kind) {
            case "loading":
              return <SectionSkeleton lines={4} />;
            case "signed-out":
              return (
                <>
                  <h1>{tr("You are invited to a KmerHosting account")}</h1>
                  <p>{tr("Sign in with the address that received the invitation. If it has no KmerHosting account yet, create one with that address.")}</p>
                  <div class="charge-actions">
                    <Button kind="secondary" href={signIn("register")}>{tr("Create an account")}</Button>
                    <Button href={signIn("login")}>{tr("Sign in")}</Button>
                  </div>
                </>
              );
            case "ready":
              return (
                <>
                  <h1>{tr("Invitation to the account of {name}", { name: current.invitation.account.name })}</h1>
                  <dl class="charge-details">
                    <div><dt>{tr("Sent by")}</dt><dd>{current.invitation.account.email}</dd></div>
                    <div><dt>{tr("Role")}</dt><dd>{roleLabel(current.invitation.role)}</dd></div>
                  </dl>
                  <h2 class="charge-note">{tr("What you can do there")}</h2>
                  <ul class="team-permissions">{current.invitation.permissions.map((permission) => <li>{permissionLabel(permission)}</li>)}</ul>
                  <div class="charge-actions">
                    <Button kind="secondary" disabled={busy()} onClick={() => void answer(false)}>{tr("Decline")}</Button>
                    <Button disabled={busy()} onClick={() => void answer(true)}>{tr("Accept")}</Button>
                  </div>
                  <p class="charge-note">{tr("Your own account does not change. The owner sees your name, your email address and the changes you make.")}</p>
                </>
              );
            case "declined":
              return <><h1>{tr("Invitation declined")}</h1><div class="charge-actions"><Button href="/">{tr("Open the dashboard")}</Button></div></>;
            case "other":
              return (
                <>
                  <InlineNotification kind="warning" lowContrast hideCloseButton title={tr("This invitation is for another address")} subtitle={current.text} />
                  <div class="charge-actions">
                    <Button kind="secondary" href="/">{tr("Open the dashboard")}</Button>
                    <Button onClick={() => void switchAccount()}>{tr("Use another account")}</Button>
                  </div>
                </>
              );
            default:
              return (
                <>
                  <InlineNotification kind="error" lowContrast hideCloseButton title={current.kind === "gone" ? tr("This invitation is not valid") : tr("Unable to open the invitation")} subtitle={current.text} />
                  <div class="charge-actions">
                    {current.kind === "failed" ? <Button kind="secondary" onClick={() => void load()}>{tr("Refresh")}</Button> : null}
                    <Button href="/">{tr("Open the dashboard")}</Button>
                  </div>
                </>
              );
          }
        })()}
      </Layer>
    </main>
  );
}
