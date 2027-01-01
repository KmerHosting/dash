import { createSignal, onMount, Show, type JSX } from "solid-js";
import { Button, Checkbox, IconButton, InlineNotification, Modal, Select, SelectItem, TextInput } from "@/carbon";
import { Add, Email, Renew, UserAvatar } from "@/carbon/icons";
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
    <Modal data-kh-notrack
      open={Boolean(props.draft)}
      modalHeading={props.draft?.member ? tr("Change access") : tr("Invite a person")}
      modalLabel={props.draft?.member ? props.draft.member.name || props.draft.member.email : undefined}
      primaryButtonText={props.draft?.member ? tr("Save") : tr("Send invitation")}
      secondaryButtonText={tr("Cancel")}
      primaryButtonDisabled={props.busy || (!props.draft?.member && !props.draft?.email.trim())}
      onRequestClose={props.onClose}
      onRequestSubmit={props.onSubmit}
      size="sm"
      class="team-access"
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
        <Select data-kh-notrack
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
          <Checkbox data-kh-notrack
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

/** One person, invitation or account: a mark, who it is, the role, then what can be done. */
function Row(props: { mark: JSX.Element; quiet?: boolean; title: string; role: string; details: string; children?: JSX.Element }) {
  return (
    <li>
      <span class="team-mark" classList={{ "team-mark--quiet": props.quiet }} aria-hidden="true">{props.mark}</span>
      <div class="team-row__who"><strong>{props.title}</strong><span>{props.details}</span></div>
      <span class="team-row__role">{props.role}</span>
      <div class="team-row__actions">{props.children}</div>
    </li>
  );
}

const initial = (text: string) => [...text.trim()][0]?.toUpperCase() ?? "";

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
  const invite = () => open({ member: null, email: "", permissions: [...ROLES.viewer] });

  return (
    <div class="team-view">
      <Show when={team()} fallback={(
        <section class="svc-panel team-panel" aria-busy={!error()}>
          {error()
            ? (
              <>
                <InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load the team")} subtitle={error()} />
                <Button data-kh-notrack kind="tertiary" size="sm" onClick={() => void load()}>{tr("Try again")}</Button>
              </>
            )
            : <SectionSkeleton lines={3} />}
        </section>
      )}>
        <Show when={others()} fallback={(
          <section class="svc-panel team-empty">
            <span class="team-mark" aria-hidden="true"><UserAvatar size={24} /></span>
            <h3>{tr("People on this account")}</h3>
            <p>{tr("Give other people access to this account, with the permissions you choose.")}</p>
            <Button data-kh-notrack size="sm" renderIcon={Add} disabled={busy()} onClick={invite}>{tr("Invite a person")}</Button>
          </section>
        )}>
          <section class="svc-panel team-panel">
            <div class="team-panel__head">
              <div>
                <h3>{tr("People on this account")}</h3>
                <p>{tr("{count} of {limit} places used", { count: others(), limit: team()!.limit })}</p>
              </div>
              <IconButton data-kh-notrack kind="ghost" size="sm" align="bottom" label={tr("Refresh")} class="vps-box__refresh" disabled={busy()} onClick={() => void load()}><Renew size={16} /></IconButton>
              <Button data-kh-notrack size="sm" renderIcon={Add} disabled={busy() || others() >= team()!.limit} onClick={invite}>{tr("Invite a person")}</Button>
            </div>
            {error() ? <InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load the team")} subtitle={error()} /> : null}
            <ul class="team-list">
              {team()!.members.map((person) => (
                <Row mark={initial(person.name || person.email)} title={person.name || person.email} role={roleLabel(person.role)} details={[person.name ? person.email : "", tr("Since {date}", { date: day(person.since) })].filter(Boolean).join(" · ")}>
                  {person.canChange ? (
                    <>
                      <Button data-kh-notrack kind="ghost" size="sm" disabled={busy()} onClick={() => open({ member: person, email: person.email, permissions: person.permissions })}>{tr("Change access")}</Button>
                      <Button data-kh-notrack kind="danger--ghost" size="sm" disabled={busy()} onClick={() => setConfirm({ kind: "remove", person })}>{tr("Remove access")}</Button>
                    </>
                  ) : null}
                </Row>
              ))}
              {team()!.invitations.map((invitation) => (
                <Row mark={<Email size={16} />} quiet title={invitation.email} role={roleLabel(invitation.role)} details={invitation.expired ? tr("Invitation expired") : tr("Invited, expires on {date}", { date: day(invitation.expiresAt) })}>
                  {invitation.canChange ? (
                    <>
                      <Button data-kh-notrack kind="ghost" size="sm" disabled={busy()} onClick={() => void run(() => send(invitation.email, invitation.permissions), notifyError)}>{tr("Send again")}</Button>
                      <Button data-kh-notrack kind="danger--ghost" size="sm" disabled={busy()} onClick={() => void cancelInvitation(invitation)}>{tr("Cancel invitation")}</Button>
                    </>
                  ) : null}
                </Row>
              ))}
            </ul>
          </section>
        </Show>
      </Show>

      <Show when={!memberAccount() && props.overview?.accounts.length}>
        <section class="svc-panel team-panel">
          <div class="team-panel__head">
            <div>
              <h3>{tr("Accounts you work on")}</h3>
              <p>{tr("Other people gave you access to these accounts.")}</p>
            </div>
          </div>
          <ul class="team-list">
            {props.overview!.accounts.map((account) => (
              <Row mark={initial(account.name)} title={account.name} role={roleLabel(account.role)} details={account.email}>
                <Button data-kh-notrack kind="ghost" size="sm" onClick={() => openMemberAccount(account)}>{tr("Open")}</Button>
                <Button data-kh-notrack kind="danger--ghost" size="sm" disabled={busy()} onClick={() => setConfirm({ kind: "leave", account })}>{tr("Leave")}</Button>
              </Row>
            ))}
          </ul>
        </section>
      </Show>

      <AccessModal draft={draft()} busy={busy()} error={draftError()} onChange={setDraft} onClose={() => setDraft(null)} onSubmit={() => void submit()} />
      <Modal data-kh-notrack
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
        <section class="invite-note" role="status">
          <span class="invite-note__mark" aria-hidden="true"><Email size={20} /></span>
          <div class="invite-note__text">
            <p>{tr("Invitation to the account of {name}", { name: invitation.account.name })}</p>
            <p>{tr("Role: {role}. Sent by {email}.", { role: roleLabel(invitation.role), email: invitation.account.email })}</p>
          </div>
          <div class="invite-note__actions">
            <Button data-kh-notrack size="sm" disabled={busy()} onClick={() => void answer(invitation, true)}>{tr("Accept")}</Button>
            <Button data-kh-notrack size="sm" kind="ghost" disabled={busy()} onClick={() => void answer(invitation, false)}>{tr("Decline")}</Button>
          </div>
        </section>
      ))}
    </>
  );
}
