import { createSignal, createEffect, on, onCleanup } from "solid-js";
import { Button, Select, SelectItem, TextInput, Tile, Toggle, Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow, Checkbox } from "@/carbon";
import { Add, TrashCan } from "@/carbon/icons";
import { dashProduct } from "@/lib/dash-auth-api";
import { useConfirm } from "@/lib/confirm";
import { createPaidActions, payLabel, type PaidAction } from "@/lib/paid-action";
import { tr } from "@/lib/ui-i18n";
import { SectionSkeleton } from "@/components/loading-skeletons";

export type EmailExtrasNotice = { kind: "error" | "info" | "success" | "warning"; title: string; subtitle?: string };
type OnNotice = (notice: EmailExtrasNotice) => void;

type Alias = { email: string; destination: string[]; comment?: string };

function usd(value: unknown) {
  const amount = Number(value || 0);
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number.isFinite(amount) ? amount : 0);
}

function day(value: unknown) {
  const date = new Date(String(value || ""));
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

function message(error: unknown) {
  return error instanceof Error ? error.message : tr("Try again in a moment.");
}

const emailApi = <T,>(payload: Record<string, unknown>) => dashProduct<T>("emails", "api", "/", payload);

// Aliases of one Email Hosting domain: an address that delivers to up to 10 other addresses.
export function EmailAliasesCard(props: { serviceId: string; domain: string; onNotice: OnNotice }) {
  
  const confirm = useConfirm();
  const [aliases, setAliases] = createSignal<Alias[]>([]);
  const [limit, setLimit] = createSignal(50);
  const [loading, setLoading] = createSignal(true);
  const [busy, setBusy] = createSignal("");
  const [localPart, setLocalPart] = createSignal("");
  const [destinations, setDestinations] = createSignal("");

  const load = async () => {
    setLoading(true);
    try {
      const result = await emailApi<{ aliases?: Alias[]; limit?: number }>({ action: "list_aliases", serviceId: props.serviceId });
      setAliases(result.aliases || []);
      if (result.limit) setLimit(result.limit);
    } catch (error) {
      setAliases([]);
      props.onNotice({ kind: "error", title: tr("Unable to load aliases"), subtitle: message(error) });
    } finally {
      setLoading(false);
    }
  };

  // eslint-disable-next-line react-hooks/set-state-in-effect
  createEffect(on([() => load], () => { void load(); }));

  const parsed = () => destinations().split(/[\s,;]+/).map((value) => value.trim().toLowerCase()).filter(Boolean);

  const create = async () => {
    setBusy("create");
    try {
      await emailApi({ action: "create_alias", serviceId: props.serviceId, localPart: localPart().trim().toLowerCase(), destinations: parsed() });
      setLocalPart("");
      setDestinations("");
      props.onNotice({ kind: "success", title: tr("Alias created") });
      await load();
    } catch (error) {
      props.onNotice({ kind: "error", title: tr("Unable to create the alias"), subtitle: message(error) });
    } finally {
      setBusy("");
    }
  };

  const remove = async (alias: Alias) => {
    const confirmed = await confirm({
      title: tr("Delete the alias {v0}?", { v0: alias.email }),
      body: <p>{tr("Mail sent to this address will no longer be delivered to {v0}.", { v0: alias.destination.join(", ") })}</p>,
      confirmLabel: tr("Delete alias"),
      danger: true,
    });
    if (!confirmed) return;
    setBusy(`delete:${alias.email}`);
    try {
      await emailApi({ action: "delete_alias", serviceId: props.serviceId, email: alias.email });
      props.onNotice({ kind: "success", title: tr("Alias deleted") });
      await load();
    } catch (error) {
      props.onNotice({ kind: "error", title: tr("Unable to delete the alias"), subtitle: message(error) });
    } finally {
      setBusy("");
    }
  };

  return (
    <Tile>
      <h3>{tr("Aliases")}</h3>
      <p class="table-secondary">{tr("An alias is an extra address that delivers to other addresses. Up to {v0} aliases per domain, with up to 10 destinations each.", { v0: limit() })}</p>
      <div class="hosting-order-card__fields">
        <TextInput id="email-alias-local" labelText={tr("Alias address")} value={localPart()} onChange={(event) => setLocalPart(event.target.value)} helperText={`@${props.domain}`} />
        <TextInput id="email-alias-destinations" labelText={tr("Deliver to")} value={destinations()} onChange={(event) => setDestinations(event.target.value)} placeholder="name@example.com" helperText={tr("Separate several addresses with commas.")} />
      </div>
      <div class="button-row">
        <Button data-kh-notrack size="sm" renderIcon={Add} disabled={!localPart().trim() || !parsed().length || parsed().length > 10 || busy() === "create"} onClick={() => void create()}>
          {busy() === "create" ? tr("Creating…") : tr("Create alias")}
        </Button>
      </div>
      {loading() ? <SectionSkeleton table={{ columns: 3 }} /> : aliases().length ? (
        <TableContainer>
          <Table size="sm">
            <TableHead><TableRow><TableHeader>{tr("Alias")}</TableHeader><TableHeader>{tr("Deliver to")}</TableHeader><TableHeader /></TableRow></TableHead>
            <TableBody>
              {aliases().map((alias) => (
                <TableRow>
                  <TableCell><strong>{alias.email}</strong></TableCell>
                  <TableCell>{alias.destination.join(", ")}</TableCell>
                  <TableCell>
                    <Button data-kh-notrack kind="danger--ghost" size="sm" renderIcon={TrashCan} disabled={busy() === `delete:${alias.email}`} onClick={() => void remove(alias)}>{tr("Delete")}</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : <p class="table-secondary">{tr("No aliases yet.")}</p>}
    </Tile>
  );
}

type ForwarderState = { enabled: boolean; destinations: string[]; keepCopy: boolean; limit?: number };

// Forwarding of one mailbox: copies or redirects incoming mail to other addresses (max 10).
export function EmailForwardersCard(props: { mailboxes: Array<{ id: string; email: string }>; onNotice: OnNotice }) {
  
  const [mailboxId, setMailboxId] = createSignal("");
  const [state, setState] = createSignal<ForwarderState | null>(null);
  const [loading, setLoading] = createSignal(false);
  const [busy, setBusy] = createSignal("");
  const [destination, setDestination] = createSignal("");
  const [keepCopy, setKeepCopy] = createSignal(true);

  const activeId = () => props.mailboxes.some((mailbox) => mailbox.id === mailboxId()) ? mailboxId() : props.mailboxes[0]?.id || "";

  createEffect(on([() => activeId(), () => props.onNotice], () => {
    if (!activeId()) { setState(null); return; } // eslint-disable-line react-hooks/set-state-in-effect
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    emailApi<ForwarderState>({ action: "list_forwarders", mailboxId: activeId() })
      .then((result) => { if (!cancelled) { setState(result); setKeepCopy(result.destinations.length ? result.keepCopy : true); } })
      .catch((error) => { if (!cancelled) { setState(null); props.onNotice({ kind: "error", title: tr("Unable to load forwarding"), subtitle: message(error) }); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    onCleanup(() => { cancelled = true; });
  }));

  const add = async () => {
    setBusy("add");
    try {
      const result = await emailApi<ForwarderState>({ action: "add_forwarder", mailboxId: activeId(), destination: destination().trim().toLowerCase(), keepCopy: keepCopy() });
      setState(result);
      setDestination("");
      props.onNotice({ kind: "success", title: tr("Forwarding address added") });
    } catch (error) {
      props.onNotice({ kind: "error", title: tr("Unable to add the forwarding address"), subtitle: message(error) });
    } finally {
      setBusy("");
    }
  };

  const remove = async (address: string) => {
    setBusy(`remove:${address}`);
    try {
      setState(await emailApi<ForwarderState>({ action: "remove_forwarder", mailboxId: activeId(), destination: address }));
      props.onNotice({ kind: "success", title: tr("Forwarding address removed") });
    } catch (error) {
      props.onNotice({ kind: "error", title: tr("Unable to remove the forwarding address"), subtitle: message(error) });
    } finally {
      setBusy("");
    }
  };

  
  const full = () => Boolean(state() && state()!.destinations.length >= (state()!.limit ?? 10));

  return <>{(!props.mailboxes.length) ? (null) : ((
    <Tile>
      <h3>{tr("Forwarders")}</h3>
      <p class="table-secondary">{tr("Forward the mail received by a mailbox to other addresses. Up to 10 addresses per mailbox.")}</p>
      <Select data-kh-notrack id="email-forwarder-mailbox" labelText={tr("Mailbox")} value={activeId()} onChange={(event) => setMailboxId(event.target.value)}>
        {props.mailboxes.map((mailbox) => <SelectItem value={mailbox.id} text={mailbox.email} />)}
      </Select>
      <div class="hosting-order-card__fields">
        <TextInput id="email-forwarder-destination" labelText={tr("Forward to")} value={destination()} onChange={(event) => setDestination(event.target.value)} placeholder="name@example.com" />
      </div>
      <Checkbox data-kh-notrack id="email-forwarder-keep" labelText={tr("Keep a copy in this mailbox")} checked={keepCopy()} onChange={(_, { checked }) => setKeepCopy(checked)} />
      <div class="button-row">
        <Button data-kh-notrack size="sm" renderIcon={Add} disabled={!destination().trim() || full() || busy() === "add" || loading()} onClick={() => void add()}>
          {busy() === "add" ? tr("Adding…") : tr("Add forwarding address")}
        </Button>
      </div>
      {loading() ? <SectionSkeleton table={{ columns: 3 }} /> : state()?.destinations.length ? (
        <TableContainer>
          <Table size="sm">
            <TableHead><TableRow><TableHeader>{tr("Forwarded to")}</TableHeader><TableHeader /></TableRow></TableHead>
            <TableBody>
              {state()!.destinations.map((address) => (
                <TableRow>
                  <TableCell>{address}</TableCell>
                  <TableCell>
                    <Button data-kh-notrack kind="danger--ghost" size="sm" renderIcon={TrashCan} disabled={busy() === `remove:${address}`} onClick={() => void remove(address)}>{tr("Remove")}</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : <p class="table-secondary">{tr("This mailbox does not forward its mail.")}</p>}
      {state()?.destinations.length ? <p class="table-secondary">{state()!.keepCopy ? tr("A copy of each message stays in this mailbox.") : tr("Messages are not kept in this mailbox.")}</p> : null}
    </Tile>
  ))}</>;
}

export type EmailLifecycleService = {
  id: string;
  domain_name: string;
  status: string;
  renews_at: string | null;
  auto_renew?: boolean;
  cancellation_requested_at?: string | null;
  cancel_at?: string | null;
};

/** Renewal of an Email Hosting service. The Email Hosting page builds it again after a top-up. */
export function emailRenewal(service: EmailLifecycleService, renewalPrice: number): PaidAction {
  return {
    kind: "email-renew",
    target: service.id,
    state: () => service.renews_at ?? "",
    amountMicros: Math.round(renewalPrice * 1_000_000),
    returnPath: `/?view=email-hosting&service=${encodeURIComponent(service.domain_name)}`,
    // This call has no request key: the renewal date is what stops a second one.
    send: () => emailApi({ action: "renew_service", serviceId: service.id }),
    busy: "renew",
    success: { title: tr("Email Hosting renewed") },
    failure: tr("Unable to renew Email Hosting"),
  };
}

// Renewal and cancellation of an Email Hosting service. `renewalPrice` is the amount the renewal debits.
export function EmailLifecycleCard(props: {
  service: EmailLifecycleService;
  renewalPrice: number;
  onNotice: OnNotice;
  onChanged: () => Promise<void> | void;
}) {
  
  const confirm = useConfirm();
  const [busy, setBusy] = createSignal("");
  const paid = createPaidActions({ setBusy, setNotice: (notice) => { if (notice) props.onNotice(notice); }, reload: async () => { await props.onChanged(); } });
  const cancelling = () => Boolean(props.service.cancellation_requested_at) && props.service.status === "active";
  const renewsAt = () => props.service.renews_at ? Date.parse(props.service.renews_at) : NaN;
  const renewable = () => ["active", "past_due", "suspended"].includes(props.service.status)
    && !cancelling()
    // eslint-disable-next-line react-hooks/purity
    && (props.service.status !== "active" || (Number.isFinite(renewsAt()) && renewsAt() <= Date.now() + 30 * 86_400_000));

  const run = async (key: string, payload: Record<string, unknown>, success: string, failure: string) => {
    setBusy(key);
    try {
      await emailApi(payload);
      props.onNotice({ kind: "success", title: success });
      await props.onChanged();
    } catch (error) {
      props.onNotice({ kind: "error", title: failure, subtitle: message(error) });
    } finally {
      setBusy("");
    }
  };

  const renew = async () => {
    const confirmed = await confirm({
      title: tr("Renew {v0}?", { v0: props.service.domain_name }),
      amount: usd(props.renewalPrice),
      body: <p>{tr("The service is renewed for its current billing period.")}</p>,
      acknowledge: tr("I understand that this charge is taken from my balance now and cannot be undone."),
      confirmLabel: payLabel(usd(props.renewalPrice)),
    });
    if (confirmed) await paid.pay(emailRenewal(props.service, props.renewalPrice));
  };

  const cancel = async () => {
    const confirmed = await confirm({
      title: tr("Cancel {v0} at the end of the period?", { v0: props.service.domain_name }),
      body: <p>{tr("The service and its mailboxes stay active until {v0}, then they are removed. Automatic renewal is turned off. You can keep the service until that date.", { v0: day(props.service.renews_at) })}</p>,
      acknowledge: tr("I understand that my mailboxes and their mail will be removed at the end of the period."),
      confirmLabel: tr("Cancel at period end"),
      danger: true,
    });
    if (confirmed) await run("cancel", { action: "request_service_cancellation", serviceId: props.service.id }, tr("Cancellation scheduled"), tr("Unable to schedule the cancellation"));
  };

  return (
    <Tile>
      <h3>{tr("Renewal and cancellation")}</h3>
      <p class="table-secondary">
        {cancelling()
          ? tr("Cancellation scheduled for {v0}.", { v0: day(props.service.cancel_at || props.service.renews_at) })
          : tr("Renews {v0} for {v1}.", { v0: day(props.service.renews_at), v1: usd(props.renewalPrice) })}
      </p>
      <Toggle data-kh-track="email_lifecycle.automatic_renewal"
        id={`email-auto-renew-${props.service.id}`}
        labelText={tr("Automatic renewal")}
        labelA={tr("Off")}
        labelB={tr("On")}
        toggled={Boolean(props.service.auto_renew)}
        disabled={Boolean(busy()) || cancelling() || !["active", "past_due", "suspended"].includes(props.service.status)}
        onToggle={(enabled) => void run(
          "auto-renew",
          { action: "set_service_auto_renew", serviceId: props.service.id, enabled },
          enabled ? tr("Automatic renewal enabled") : tr("Automatic renewal disabled"),
          tr("Unable to change automatic renewal"),
        )}
      />
      <div class="button-row">
        {renewable() ? (
          <Button data-kh-track="email_lifecycle.renew_now" size="sm" disabled={Boolean(busy())} onClick={() => void renew()}>
            {busy() === "renew" ? tr("Renewing…") : tr("Renew now")}
          </Button>
        ) : null}
        {props.service.status === "active" ? (cancelling() ? (
          <Button data-kh-track="email_lifecycle.keep_service" kind="secondary" size="sm" disabled={Boolean(busy())} onClick={() => void run("revoke", { action: "revoke_service_cancellation", serviceId: props.service.id }, tr("Cancellation revoked"), tr("Unable to revoke the cancellation"))}>
            {tr("Keep service")}
          </Button>
        ) : (
          <Button data-kh-track="email_lifecycle.cancel_at_period_end" kind="danger--tertiary" size="sm" disabled={Boolean(busy())} onClick={() => void cancel()}>
            {tr("Cancel at period end")}
          </Button>
        )) : null}
      </div>
    </Tile>
  );
}
