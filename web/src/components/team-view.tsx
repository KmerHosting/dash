import { createSignal, onMount, Show, type JSX } from "solid-js";
import { ActionableNotification, Button, Checkbox, InlineNotification, Modal, Select, SelectItem, Tag, TextInput, Tile } from "@/carbon";
import { Add, Renew } from "@/carbon/icons";
import { SectionSkeleton } from "@/components/loading-skeletons";
import { dashTeam } from "@/lib/dash-auth-api";
import { closeMemberAccount, may, memberAccount, openMemberAccount, PERMISSIONS, ROLES, roleOf, type MemberAccount, type Permission } from "@/lib/member-account";
import { useNotifications } from "@/lib/notifications";
import { permissionLabel, roleLabel, roleOptions } from "@/lib/team-texts";
import { tr, uiLocale } from "@/lib/ui-i18n";

// People on the account (dashboard-team). The owner, or a member who may manage people, invites
// somebody by email with a role; they sign in with their own account. The lower part is for the
// signed-in person: accounts they work on and invitations they received.

type Person = { id: string; name: string; email: string; role: string; permissions: Permission[]; since: string; canChange: boolean };
type Invitation = { id: string; email: string; role: string; permissions: Permission[]; sentAt: string; expiresAt: string; expired: boolean; canChange: boolean };
type Team = { limit: number; members: Person[]; invitations: Invitation[] };

export type TeamOverview = {
  accounts: Array<MemberAccount & { role: string }>;
  invitations: Array<{ id: string; account: { id: string; name: string; email: string }; role: string; permissions: Permission[]; expiresAt: string }>;
};

const message = (reason: unknown) => (reason instanceof Error ? reason.message : tr("Try again in a moment."));
const day = (value: string) => new Date(value).toLocaleDateString();

/** What this person can give: everything for the owner, their own permissions except managing people for a member. */
function mayGive(permission: Permission) {
  return !memberAccount() || (permission !== "team.manage" && may(permission));
}

type Draft = { member: Person | null; email: string; permissions: Permission[] };

/** Invites somebody, or changes what a member can do. */
function AccessModal(props: { draft: Draft | null; busy: boolean; error: string; onChange: (draft: Draft) => void; onClose: () => void; onSubmit: () => void }) {
  const permissions = () => props.draft?.permissions ?? [];
  const roles = () => roleOptions.filter((role) => ROLES[role].every(mayGive));
  const change = (next: Permission[]) => props.draft && props.onChange({ ...props.draft, permissions: PERMISSIONS.filter((entry) => entry === "services.view" || next.includes(entry)) });
  return (
    <Modal
      open={Boolean(props.draft)}
      modalHeading={props.draft?.member ? tr("Change access") : tr("Invite a person")}
      modalLabel={props.draft?.member ? props.draft.member.name || props.draft.member.email : undefined}
      primaryButtonText={props.draft?.member ? tr("Save") : tr("Send invitation")}
      secondaryButtonText={tr("Cancel")}
      primaryButtonDisabled={props.busy || (!props.draft?.member && !props.draft?.email.trim())}
      onRequestClose={props.onClose}
      onRequestSubmit={props.onSubmit}
      size="sm"
    >
      <Show when={!props.draft?.member}>
        <div class="modal-field">
          <TextInput
            id="team-invite-email"
            type="email"
            autocomplete="off"
            data-modal-primary-focus
            labelText={tr("Email address")}
            helperText={tr("They sign in with this address. If they have no KmerHosting account, they can create one from the invitation.")}
            value={props.draft?.email ?? ""}
            onChange={(event) => props.draft && props.onChange({ ...props.draft, email: event.target.value })}
          />
        </div>
      </Show>
      <div class="modal-field">
        <Select
          id="team-role"
          labelText={tr("Role")}
          value={roleOf(permissions())}
          onChange={(event) => { const role = event.target.value; if (role !== "custom") change([...ROLES[role as keyof typeof ROLES]]); }}
        >
          {roles().map((role) => <SelectItem value={role} text={roleLabel(role)} />)}
          <SelectItem value="custom" text={roleLabel("custom")} disabled={roleOf(permissions()) !== "custom"} />
        </Select>
      </div>
      <fieldset class="modal-field">
        <legend>{tr("What this person can do")}</legend>
        {PERMISSIONS.map((permission) => (
          <Checkbox
            id={`team-permission-${permission.replace(".", "-")}`}
            labelText={permissionLabel(permission)}
            checked={permissions().includes(permission)}
            disabled={permission === "services.view" || !mayGive(permission)}
            onChange={(_event, { checked }) => change(checked ? [...permissions(), permission] : permissions().filter((entry) => entry !== permission))}
          />
        ))}
      </fieldset>
      <Show when={permissions().includes("services.access")}>
        <InlineNotification kind="warning" lowContrast hideCloseButton title={tr("Give this only to people you trust")} subtitle={tr("They see passwords and can keep a copy. Change the passwords of your services when they leave.")} />
      </Show>
      <Show when={permissions().includes("billing.spend")}>
        <InlineNotification kind="warning" lowContrast hideCloseButton title={tr("No spending limit")} subtitle={tr("This person can use all the credit of the account.")} />
      </Show>
      <Show when={props.error}><InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to save changes.")} subtitle={props.error} /></Show>
    </Modal>
  );
}

function Row(props: { title: string; tag: string; details: string; children?: JSX.Element }) {
  return (
    <div class="account-session">
      <div class="account-session__head">
        <div>
          <div class="account-session__title"><strong>{props.title}</strong><Tag size="sm" type="blue">{props.tag}</Tag></div>
          <span>{props.details}</span>
        </div>
        <div class="team-row__actions">{props.children}</div>
      </div>
    </div>
  );
}

export function TeamView(props: { overview: TeamOverview | null; onOverview: () => void }) {
  const notifications = useNotifications();
  const [team, setTeam] = createSignal<Team | null>(null);
  const [error, setError] = createSignal("");
  const [draft, setDraft] = createSignal<Draft | null>(null);
  const [draftError, setDraftError] = createSignal("");
  const [confirm, setConfirm] = createSignal<{ kind: "remove"; person: Person } | { kind: "leave"; account: MemberAccount } | null>(null);
  const [busy, setBusy] = createSignal(false);
  const others = () => (team()?.members.length ?? 0) + (team()?.invitations.length ?? 0);

  const load = async () => {
    setError("");
    try {
      setTeam(await dashTeam<Team>("/members"));
    } catch (reason) {
      setError(message(reason));
    }
  };
  onMount(() => void load());

  /** One change at a time; the lists are read again afterwards. */
  const run = async (work: () => Promise<void>, onError: (text: string) => void) => {
    if (busy()) return;
    setBusy(true);
    try {
      await work();
    } catch (reason) {
      onError(message(reason));
    } finally {
      setBusy(false);
    }
  };
  const notifyError = (text: string) => notifications.notify({ kind: "error", title: tr("Unable to save changes."), subtitle: text });

  const send = async (email: string, permissions: Permission[]) => {
    const result = await dashTeam<{ emailSent: boolean }>("/invite", { email, permissions, language: uiLocale() });
    notifications.notify(result.emailSent
      ? { kind: "success", title: tr("Invitation sent to {email}", { email }) }
      : { kind: "warning", title: tr("The email could not be sent"), subtitle: tr("The invitation is ready. Send it again in a few minutes.") });
    await load();
  };

  const submit = () => run(async () => {
    const current = draft();
    if (!current) return;
    setDraftError("");
    if (current.member) {
      await dashTeam("/members/update", { memberId: current.member.id, permissions: current.permissions });
      notifications.notify({ kind: "success", title: tr("Access updated") });
      await load();
    } else {
      await send(current.email.trim(), current.permissions);
    }
    setDraft(null);
  }, setDraftError);

  const cancelInvitation = (invitation: Invitation) => run(async () => {
    await dashTeam("/invitations/revoke", { invitationId: invitation.id });
    notifications.notify({ kind: "success", title: tr("Invitation cancelled") });
    await load();
  }, notifyError);

  const confirmed = () => run(async () => {
    const current = confirm();
    if (!current) return;
    if (current.kind === "remove") {
      await dashTeam("/members/remove", { memberId: current.person.id });
      notifications.notify({ kind: "success", title: tr("Access removed") });
      await load();
    } else {
      await dashTeam("/leave", { accountId: current.account.id });
      if (memberAccount()?.id === current.account.id) return closeMemberAccount();
      props.onOverview();
    }
    setConfirm(null);
  }, (text) => { setConfirm(null); notifyError(text); });

  const open = (next: Draft) => { setDraftError(""); setDraft(next); };

  return (
    <div class="team-view">
      <Tile class="account-sessions-card">
        <div class="account-sessions-card__heading">
          <div>
            <h4>{tr("People on this account")}</h4>
            <p>{tr("Give other people access without sharing your password. Each person signs in with their own KmerHosting account, and their changes are recorded in the account activity.")}</p>
          </div>
          <div class="account-sessions-card__heading-actions">
            <Button kind="ghost" size="sm" renderIcon={Renew} disabled={busy()} onClick={() => void load()}>{tr("Refresh")}</Button>
            <Button size="sm" renderIcon={Add} disabled={!team() || busy() || others() >= team()!.limit} onClick={() => open({ member: null, email: "", permissions: [...ROLES.viewer] })}>{tr("Invite a person")}</Button>
          </div>
        </div>
        {!team() && !error() ? <SectionSkeleton table={{ columns: 3 }} /> : null}
        {error() ? <InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load the team")} subtitle={error()} /> : null}
        <Show when={team()}>
          <p class="table-secondary">{others() ? tr("{count} of {limit} places used", { count: others(), limit: team()!.limit }) : tr("You are the only person on this account.")}</p>
          <div class="account-session-list">
            {team()!.members.map((person) => (
              <Row title={person.name || person.email} tag={roleLabel(person.role)} details={[person.name ? person.email : "", tr("Since {date}", { date: day(person.since) })].filter(Boolean).join(" · ")}>
                {person.canChange ? (
                  <>
                    <Button kind="ghost" size="sm" disabled={busy()} onClick={() => open({ member: person, email: person.email, permissions: person.permissions })}>{tr("Change access")}</Button>
                    <Button kind="danger--ghost" size="sm" disabled={busy()} onClick={() => setConfirm({ kind: "remove", person })}>{tr("Remove access")}</Button>
                  </>
                ) : null}
              </Row>
            ))}
            {team()!.invitations.map((invitation) => (
              <Row title={invitation.email} tag={roleLabel(invitation.role)} details={invitation.expired ? tr("Invitation expired") : tr("Invited, expires on {date}", { date: day(invitation.expiresAt) })}>
                {invitation.canChange ? (
                  <>
                    <Button kind="ghost" size="sm" disabled={busy()} onClick={() => void run(() => send(invitation.email, invitation.permissions), notifyError)}>{tr("Send again")}</Button>
                    <Button kind="danger--ghost" size="sm" disabled={busy()} onClick={() => void cancelInvitation(invitation)}>{tr("Cancel invitation")}</Button>
                  </>
                ) : null}
              </Row>
            ))}
          </div>
        </Show>
      </Tile>

      <Show when={!memberAccount() && props.overview?.accounts.length}>
        <Tile class="account-sessions-card">
          <div class="account-sessions-card__heading"><div><h4>{tr("Accounts you work on")}</h4><p>{tr("Other people gave you access to these accounts.")}</p></div></div>
          <div class="account-session-list">
            {props.overview!.accounts.map((account) => (
              <Row title={account.name} tag={roleLabel(account.role)} details={account.email}>
                <Button kind="ghost" size="sm" onClick={() => openMemberAccount(account)}>{tr("Open")}</Button>
                <Button kind="danger--ghost" size="sm" disabled={busy()} onClick={() => setConfirm({ kind: "leave", account })}>{tr("Leave")}</Button>
              </Row>
            ))}
          </div>
        </Tile>
      </Show>

      <AccessModal draft={draft()} busy={busy()} error={draftError()} onChange={setDraft} onClose={() => setDraft(null)} onSubmit={() => void submit()} />
      <Modal
        open={Boolean(confirm())}
        danger
        modalHeading={confirm()?.kind === "leave" ? tr("Leave this account?") : tr("Remove access?")}
        primaryButtonText={confirm()?.kind === "leave" ? tr("Leave") : tr("Remove access")}
        secondaryButtonText={tr("Cancel")}
        primaryButtonDisabled={busy()}
        onRequestClose={() => setConfirm(null)}
        onRequestSubmit={() => void confirmed()}
        size="sm"
      >
        <p>{(() => {
          const current = confirm();
          if (current?.kind === "leave") return tr("You will no longer see the services of {name}. Only its owner can invite you again.", { name: current.account.name });
          return tr("{name} loses access to this account immediately. Their own account does not change.", { name: current?.person.name || current?.person.email || "" });
        })()}</p>
      </Modal>
    </div>
  );
}

/** Invitations the signed-in person received, on the overview and on the Team page. */
export function TeamInvitations(props: { overview: TeamOverview | null; onAnswered: () => void }) {
  const notifications = useNotifications();
  const [busy, setBusy] = createSignal(false);
  const answer = async (invitation: TeamOverview["invitations"][number], accept: boolean) => {
    setBusy(true);
    try {
      await dashTeam(accept ? "/invitations/accept" : "/invitations/decline", { invitationId: invitation.id });
      if (accept) return openMemberAccount({ ...invitation.account, permissions: invitation.permissions });
      notifications.notify({ kind: "success", title: tr("Invitation declined") });
    } catch (reason) {
      notifications.notify({ kind: "error", title: tr("Unable to save changes."), subtitle: message(reason) });
    } finally {
      setBusy(false);
    }
    props.onAnswered();
  };
  return (
    <>
      {(props.overview?.invitations ?? []).map((invitation) => (
        <ActionableNotification
          class="review-invite-card"
          kind="info"
          role="status"
          inline
          lowContrast
          hideCloseButton
          title={tr("Invitation to the account of {name}", { name: invitation.account.name })}
          subtitle={tr("Role: {role}. Sent by {email}.", { role: roleLabel(invitation.role), email: invitation.account.email })}
          closeOnEscape={false}
        >
          <div class="review-invite-card__actions">
            <Button size="sm" disabled={busy()} onClick={() => void answer(invitation, true)}>{tr("Accept")}</Button>
            <Button size="sm" kind="ghost" disabled={busy()} onClick={() => void answer(invitation, false)}>{tr("Decline")}</Button>
          </div>
        </ActionableNotification>
      ))}
    </>
  );
}
