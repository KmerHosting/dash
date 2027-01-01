import { createSignal, createEffect, on, onCleanup, type JSX } from "solid-js";
import { MetaLine } from "@/components/meta-line";
import { PasswordGenerateButton } from "@/components/password-generator";
import { useConfirm } from "@/lib/confirm";
import { createPaidActions, payLabel, type PaidAction } from "@/lib/paid-action";
import { createNoticeToast } from "@/lib/notifications";
import {
  Button,
  Column,
  ComposedModal,
  Grid,
  InlineLoading,
  InlineNotification,
  Layer,
  ModalBody,
  ModalFooter,
  ModalHeader,
  PasswordInput,
  StructuredListBody,
  StructuredListCell,
  StructuredListHead,
  StructuredListRow,
  StructuredListWrapper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  TextArea,
  TextInput,
  Tile,
  Toggle,
} from "@/carbon";
import { DashAuthError, dashKvm, isInsufficientCreditError } from "@/lib/dash-auth-api";
import { CreditRechargeLink } from "@/components/credit-recharge-link";
import { currentDashCopy } from "@/lib/dash-i18n";
import { kvmCopy } from "@/lib/kvm-i18n";
import { tr } from "@/lib/ui-i18n";
import { WorkspaceSkeleton, SectionSkeleton } from "@/components/loading-skeletons";

type Notice = { kind: "error" | "info" | "success" | "warning"; title: string; subtitle?: string; showRecharge?: boolean } | null;

type KvmSnapshot = {
  snapshotId: string;
  name: string;
  description?: string | null;
  createdDate?: string | null;
  autoDeleteDate?: string | null;
  imageName?: string | null;
};

type KvmJob = { id: string; action: string; source: string; status: string; createdAt: string; finishedAt: string | null; failed: boolean };

type KvmDetails = {
  service: {
    id: string;
    name: string;
    plan: string | null;
    status: string;
    renewalPriceUsd: number;
    renewalCurrency: string;
    billingMonths: number;
    renewsAt: string | null;
    paymentDeadlineAt: string | null;
    providerCancelAt: string | null;
    autoRenew: boolean;
    billingHold: boolean;
    billingHoldReason: string | null;
    cancellationScheduled: boolean;
    terminationLocked: boolean;
    cancelAt: string | null;
    suspensionSource: string | null;
    recoveryWindowOpen: boolean;
  };
  instance: {
    connected: boolean;
    status: string | null;
    hostname: string | null;
    displayName: string | null;
    defaultUser: string | null;
    cpuCores: number | null;
    ramGb: number | null;
    diskGb: number | null;
    osType: string | null;
    dataCenter: string | null;
    region: string | null;
    ipv4: string | null;
    ipv6: string | null;
    createdAt: string | null;
  };
  actions: {
    start: boolean;
    shutdown: boolean;
    restart: boolean;
    stop: boolean;
    resetPassword: boolean;
    snapshots: boolean;
    cancel: boolean;
    keepService: boolean;
    autoRenew: boolean;
    renew: boolean;
  };
};

type Confirmation =
  | { kind: "cancel" }
  | { kind: "delete"; snapshot: KvmSnapshot }
  | { kind: "rollback"; snapshot: KvmSnapshot };

function usd(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${value.toFixed(2)} USD`;
}

function date(value: string | null | undefined) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleString();
}

function statusType(status: string | null | undefined) {
  const value = String(status || "").toLowerCase();
  if (["active", "running", "succeeded"].includes(value)) return "green" as const;
  if (["expired", "cancelled", "suspended", "stopped", "failed"].includes(value)) return "red" as const;
  if (["pending", "queued", "processing"].includes(value)) return "warm-gray" as const;
  return "gray" as const;
}

function errorNotice(error: unknown, title: string): Notice {
  return {
    kind: "error",
    title,
    subtitle: error instanceof DashAuthError || error instanceof Error ? error.message : tr("Try again in a moment."),
    showRecharge: isInsufficientCreditError(error),
  };
}

function PropertyList(props: { rows: Array<[string, JSX.Element]>; label: string }) {
  const __dashCopy = currentDashCopy;
  const copy = () => kvmCopy(__dashCopy().locale);
  return (
    <StructuredListWrapper isCondensed aria-label={props.label}>
      <StructuredListHead>
        <StructuredListRow head>
          <StructuredListCell head>{copy().property}</StructuredListCell>
          <StructuredListCell head>{copy().value}</StructuredListCell>
        </StructuredListRow>
      </StructuredListHead>
      <StructuredListBody>
        {props.rows.map(([key, value]) => (
          <StructuredListRow>
            <StructuredListCell>{key}</StructuredListCell>
            <StructuredListCell>{value}</StructuredListCell>
          </StructuredListRow>
        ))}
      </StructuredListBody>
    </StructuredListWrapper>
  );
}

export function KvmServiceDetail(props: { serviceId: string }) {
  
  const confirm = useConfirm();
  const __dashCopy = currentDashCopy;
  const kvm = () => kvmCopy(__dashCopy().locale);
  const [details, setDetails] = createSignal<KvmDetails | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [busy, setBusy] = createSignal<string | null>(null);
  const [notice, setNotice] = createSignal<Notice>(null);
  createNoticeToast(notice, () => setNotice(null));
  const [rootPassword, setRootPassword] = createSignal("");
  const [rootPasswordConfirm, setRootPasswordConfirm] = createSignal("");
  const [snapshots, setSnapshots] = createSignal<KvmSnapshot[]>([]);
  const [jobs, setJobs] = createSignal<KvmJob[] | null>(null);
  const [snapshotsLoading, setSnapshotsLoading] = createSignal(false);
  const [snapshotName, setSnapshotName] = createSignal("");
  const [snapshotDescription, setSnapshotDescription] = createSignal("");
  const [editingSnapshotId, setEditingSnapshotId] = createSignal<string | null>(null);
  const [editingSnapshotName, setEditingSnapshotName] = createSignal("");
  const [editingSnapshotDescription, setEditingSnapshotDescription] = createSignal("");
  const [confirmation, setConfirmation] = createSignal<Confirmation | null>(null);

  const load = async () => {
    try {
      const result = await dashKvm<KvmDetails>("/details", { serviceId: props.serviceId });
      setDetails(result);
      void paid.resume({ "kvm-renew": (id) => id === props.serviceId && result.actions.renew ? renewal(result) : null });
    } catch (error) {
      setNotice(errorNotice(error, kvm().unableLoad));
    } finally {
      setLoading(false);
    }
  };

  const paid = createPaidActions({ setBusy: (key) => setBusy(key || null), setNotice, reload: async () => { window.setTimeout(() => void load(), 1_000); } });
  const renewal = (current: KvmDetails): PaidAction => ({
    kind: "kvm-renew",
    target: props.serviceId,
    state: () => current.service.renewsAt ?? "",
    amountMicros: Math.round(Number(current.service.renewalPriceUsd || 0) * 1_000_000),
    returnPath: `/?view=custom-services&service=${encodeURIComponent(props.serviceId)}`,
    send: (idempotencyKey) => dashKvm("/renew", { serviceId: props.serviceId, idempotencyKey }),
    busy: "renew",
    success: { title: kvm().renewalAccepted },
    failure: kvm().unableAction,
  });

  const loadSnapshots = async () => {
    setSnapshotsLoading(true);
    try {
      const result = await dashKvm<{ snapshots: KvmSnapshot[] }>("/snapshots/list", { serviceId: props.serviceId });
      setSnapshots(Array.isArray(result.snapshots) ? result.snapshots : []);
    } catch (error) {
      setNotice(errorNotice(error, kvm().unableSnapshots));
    } finally {
      setSnapshotsLoading(false);
    }
  };

  createEffect(on([() => load], () => { void load(); }));
  createEffect(on([() => props.serviceId, () => details()?.service.status], () => {
    let active = true;
    dashKvm<{ jobs: KvmJob[] }>("/jobs", { serviceId: props.serviceId })
      .then((result) => { if (active) setJobs(Array.isArray(result.jobs) ? result.jobs : []); })
      .catch(() => { if (active) setJobs([]); });
    onCleanup(() => { active = false; });
  }));
  createEffect(on([() => details()?.instance.connected, () => details()?.actions.snapshots, () => loadSnapshots], () => {
    if (details()?.instance.connected && details()!.actions.snapshots) void loadSnapshots();
  }));

  const run = async (key: string, path: string, body: Record<string, unknown> = {}, reload = true) => {
    setBusy(key);
    setNotice(null);
    try {
      await dashKvm(path, { serviceId: props.serviceId, ...body });
      const title = key === "cancel" ? kvm().cancellationQueued : kvm().requestAccepted;
      setNotice({ kind: "success", title });
      if (reload) window.setTimeout(() => void load(), 1_000);
      return true;
    } catch (error) {
      setNotice(errorNotice(error, kvm().unableAction));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const scheduleCancellation = async () => {
    await run("cancel", "/cancel");
  };

  const requestCancellation = () => setConfirmation({ kind: "cancel" });

  const resetRootPassword = async () => {
    if (!rootPassword() || rootPassword() !== rootPasswordConfirm()) {
      setNotice({ kind: "error", title: kvm().passwordMismatch });
      return;
    }
    const accepted = await run("reset-password", "/reset-password", { password: rootPassword() }, false);
    if (accepted) {
      setRootPassword("");
      setRootPasswordConfirm("");
      setNotice({ kind: "success", title: kvm().passwordResetAccepted });
    }
  };

  const createSnapshot = async () => {
    if (!snapshotName().trim()) return;
    const accepted = await run("snapshot-create", "/snapshots/create", { name: snapshotName().trim(), description: snapshotDescription().trim() }, false);
    if (accepted) {
      setSnapshotName("");
      setSnapshotDescription("");
      await loadSnapshots();
      setNotice({ kind: "success", title: kvm().snapshotCreationAccepted });
    }
  };

  const beginEditSnapshot = (snapshot: KvmSnapshot) => {
    setEditingSnapshotId(snapshot.snapshotId);
    setEditingSnapshotName(snapshot.name || "");
    setEditingSnapshotDescription(snapshot.description || "");
  };

  const updateSnapshot = async () => {
    if (!editingSnapshotId() || !editingSnapshotName().trim()) return;
    const accepted = await run("snapshot-update", "/snapshots/update", {
      snapshotId: editingSnapshotId(),
      name: editingSnapshotName().trim(),
      description: editingSnapshotDescription().trim(),
    }, false);
    if (accepted) {
      setEditingSnapshotId(null);
      await loadSnapshots();
      setNotice({ kind: "success", title: kvm().snapshotUpdated });
    }
  };

  const deleteSnapshot = async (snapshot: KvmSnapshot) => {
    const accepted = await run("snapshot-delete", "/snapshots/delete", { snapshotId: snapshot.snapshotId }, false);
    if (accepted) {
      await loadSnapshots();
      setNotice({ kind: "success", title: kvm().snapshotDeleted });
    }
  };

  const rollbackSnapshot = async (snapshot: KvmSnapshot) => {
    const accepted = await run("snapshot-rollback", "/snapshots/rollback", { snapshotId: snapshot.snapshotId }, false);
    if (accepted) setNotice({ kind: "warning", title: kvm().snapshotRollbackAccepted, subtitle: kvm().snapshotRollbackBody });
  };

  const confirmPendingAction = async () => {
    const pending = confirmation();
    setConfirmation(null);
    if (!pending) return;
    if (pending.kind === "cancel") return void scheduleCancellation();
    if (pending.kind === "delete") return void deleteSnapshot(pending.snapshot);
    return void rollbackSnapshot(pending.snapshot);
  };

  
  
  const service = () => (details())!.service, instance = () => (details())!.instance, actions = () => (details())!.actions;

  return <>{(loading()) ? (<WorkspaceSkeleton kpis={4} tabs={0} />) : (!details()) ? (notice() ? <>{<InlineNotification kind={notice()!.kind} lowContrast title={notice()!.title} subtitle={notice()!.subtitle} />}{notice()!.showRecharge ? <CreditRechargeLink /> : null}</> : null) : ((
    <div class="provider-service-detail">
      {notice()?.showRecharge ? <CreditRechargeLink /> : null}
      {service().recoveryWindowOpen ? <InlineNotification class="page-notification" kind="warning" lowContrast hideCloseButton title={tr("Termination window")} subtitle={`The paid period has ended and this service is suspended. The instance remains recoverable until ${date(service().providerCancelAt)}. Use the remaining time to recover important data.`} /> : null}

      <Grid fullWidth class="summary-grid">
        <Column sm={4} md={4} lg={4}><Tile class="summary-tile"><span class="summary-tile__label">{__dashCopy().copy.instance}</span><strong class="summary-tile__value">{instance().hostname || service().name}</strong><Tag class="kh-dot" type={statusType(instance().status || service().status)}>{instance().status || service().status}</Tag></Tile></Column>
        <Column sm={4} md={4} lg={4}><Tile class="summary-tile"><span class="summary-tile__label">{__dashCopy().copy.renewal}</span><strong class="summary-tile__value">{usd(service().renewalPriceUsd)} / {service().billingMonths === 1 ? kvm().month : service().billingMonths === 12 ? kvm().year : `${service().billingMonths} ${kvm().months}`}</strong><p class="summary-tile__body">{date(service().renewsAt)}</p></Tile></Column>
        <Column sm={4} md={8} lg={8}><Tile class="summary-tile"><span class="summary-tile__label">{__dashCopy().copy.network}</span><strong class="summary-tile__value">{instance().ipv4 || kvm().noIpv4}</strong><p class="summary-tile__body">{instance().ipv6 || kvm().noIpv6}</p></Tile></Column>
      </Grid>

      <Layer withBackground class="dash-section">
        <div class="section-heading"><div><h2>{__dashCopy().copy.power}</h2><p>{kvm().commandDescription}</p></div><Button data-kh-track="kvm_service_detail.refresh" kind="ghost" size="sm" onClick={() => void load()} disabled={busy() !== null}>{__dashCopy().copy.refresh}</Button></div>
        {!instance().connected ? <InlineNotification kind="warning" lowContrast hideCloseButton title={kvm().instanceNotConnected} subtitle={kvm().instanceNotConnectedBody} /> : (
          <div class="table-actions">
            <Button data-kh-track="kvm_service_detail.copy" size="sm" disabled={!actions().start || busy() !== null} onClick={() => void run("start", "/action", { action: "start" })}>{busy() === "start" ? `${__dashCopy().copy.loading}…` : __dashCopy().copy.start}</Button>
            <Button data-kh-track="kvm_service_detail.copy_2" size="sm" kind="secondary" disabled={!actions().shutdown || busy() !== null} onClick={() => void run("shutdown", "/action", { action: "shutdown" })}>{busy() === "shutdown" ? `${__dashCopy().copy.loading}…` : __dashCopy().copy.shutdown}</Button>
            <Button data-kh-track="kvm_service_detail.copy_3" size="sm" kind="secondary" disabled={!actions().restart || busy() !== null} onClick={() => void run("restart", "/action", { action: "restart" })}>{busy() === "restart" ? `${__dashCopy().copy.loading}…` : __dashCopy().copy.restart}</Button>
            <Button data-kh-track="kvm_service_detail.copy_4" size="sm" kind="danger--tertiary" disabled={!actions().stop || busy() !== null} onClick={() => void run("stop", "/action", { action: "stop" })}>{busy() === "stop" ? `${__dashCopy().copy.loading}…` : __dashCopy().copy.forceStop}</Button>
          </div>
        )}
        <InlineNotification class="service-action-note" kind="info" lowContrast hideCloseButton title={__dashCopy().copy.forceStop} subtitle={kvm().forceStopHelp} />
      </Layer>

      <Grid fullWidth class="detail-grid">
        <Column sm={4} md={8} lg={10}>
          <Layer withBackground class="dash-section">
            <div class="section-heading"><div><h2>{kvm().liveDetails}</h2><p>{kvm().liveDetailsBody}</p></div></div>
            <PropertyList label={tr("VPS instance details")} rows={[
              [tr("Status"), <Tag class="kh-dot" type={statusType(instance().status)}>{instance().status || service().status || tr("Unknown")}</Tag>],
              [tr("Hostname"), instance().hostname || "—"],
              [tr("Privileged user"), instance().defaultUser || "root"],
              ["vCPU", instance().cpuCores ?? "—"],
              [tr("Memory"), instance().ramGb == null ? "—" : `${instance().ramGb} GB`],
              [tr("Storage"), instance().diskGb == null ? "—" : `${instance().diskGb} GB`],
              [tr("Operating system"), instance().osType || "—"],
              [tr("Location"), instance().dataCenter || instance().region || "—"],
              ["IPv4", instance().ipv4 || "—"],
              ["IPv6", instance().ipv6 || "—"],
              [tr("Created"), date(instance().createdAt)],
              [tr("Termination date"), date(service().providerCancelAt)],
            ]} />
          </Layer>
        </Column>
        <Column sm={4} md={8} lg={6}>
          <Layer withBackground class="dash-section">
            <div class="section-heading"><div><h2>{__dashCopy().copy.billing}</h2><p>{kvm().billingBody}</p></div></div>
            <Toggle data-kh-track="kvm_service_detail.auto_renew" id={`kvm-auto-renew-${props.serviceId}`} labelText={kvm().autoRenew} labelA={kvm().off} labelB={kvm().on} toggled={service().autoRenew} disabled={!actions().autoRenew || busy() !== null} onToggle={(enabled) => void run("auto-renew", "/auto-renew", { enabled })} />
            <MetaLine items={[<>{kvm().nextCharge}: <strong>{usd(service().renewalPriceUsd)} / {service().billingMonths === 1 ? kvm().month : service().billingMonths === 12 ? kvm().year : `${service().billingMonths} ${kvm().months}`}</strong></>, date(service().renewsAt)]} />
            <p>{kvm().paymentDeadline}: <strong>{date(service().paymentDeadlineAt)}</strong></p>
            <div class="table-actions">
              <Button data-kh-track="kvm_service_detail.renew_now" size="sm" disabled={!actions().renew || busy() !== null} onClick={async () => {
                const charge = usd(service().renewalPriceUsd);
                const confirmed = await confirm({
                  title: tr("Renew this KVM VPS?"),
                  amount: charge,
                  acknowledge: tr("I understand that this charge is taken from my balance now and cannot be undone."),
                  confirmLabel: payLabel(charge),
                });
                if (confirmed) void paid.pay(renewal(details()!));
              }}>{__dashCopy().copy.renewNow}</Button>
              {!service().cancellationScheduled ? <Button data-kh-track="kvm_service_detail.schedule_cancellation" size="sm" kind="danger--tertiary" disabled={!actions().cancel || busy() !== null} onClick={requestCancellation}>{kvm().scheduleCancellation}</Button> : null}
            </div>
            {!service().cancellationScheduled ? <InlineNotification kind="info" lowContrast hideCloseButton title={kvm().paymentDeadline} subtitle={kvm().paymentDeadlineBody} /> : null}
            {service().cancellationScheduled ? <InlineNotification kind="warning" lowContrast hideCloseButton title={kvm().cancellationScheduled} subtitle={`Automatic renewal is locked. Service end: ${date(service().cancelAt)}. Termination date: ${date(service().providerCancelAt)}. Use the remaining time to back up important data.`} /> : null}
          </Layer>
        </Column>
      </Grid>

      <Grid fullWidth class="detail-grid">
        <Column sm={4} md={8} lg={6}>
          <Layer withBackground class="dash-section">
            <div class="section-heading"><div><h2>{kvm().rootPassword}</h2><p>{kvm().rootPasswordHelp}</p></div></div>
            <PasswordInput id={`kvm-root-password-${props.serviceId}`} labelText={tr("New password")} value={rootPassword()} onChange={(event) => setRootPassword(event.target.value)} disabled={!actions().resetPassword || busy() !== null} />
            <PasswordInput id={`kvm-root-password-confirm-${props.serviceId}`} labelText={tr("Confirm new password")} value={rootPasswordConfirm()} onChange={(event) => setRootPasswordConfirm(event.target.value)} disabled={!actions().resetPassword || busy() !== null} />
            <PasswordGenerateButton disabled={!actions().resetPassword || busy() !== null} onGenerate={(value) => { setRootPassword(value); setRootPasswordConfirm(value); }} />
            <div class="table-actions"><Button data-kh-track="kvm_service_detail.reset_password" size="sm" disabled={!actions().resetPassword || !rootPassword() || !rootPasswordConfirm() || busy() !== null} onClick={() => void resetRootPassword()}>{busy() === "reset-password" ? kvm().resetting : kvm().resetPassword}</Button></div>
          </Layer>
        </Column>

        <Column sm={4} md={8} lg={10}>
          <Layer withBackground class="dash-section">
            <div class="section-heading"><div><h2>{kvm().snapshots}</h2><p>{kvm().snapshotsHelp}</p></div><Button data-kh-track="kvm_service_detail.refresh_2" kind="ghost" size="sm" disabled={!actions().snapshots || snapshotsLoading() || busy() !== null} onClick={() => void loadSnapshots()}>{__dashCopy().copy.refresh}</Button></div>
            <TextInput id={`snapshot-name-${props.serviceId}`} labelText={kvm().snapshotName} maxLength={30} placeholder={tr("Before-upgrade")} value={snapshotName()} onChange={(event) => setSnapshotName(event.target.value)} disabled={!actions().snapshots || busy() !== null} />
            <TextArea id={`snapshot-description-${props.serviceId}`} labelText={kvm().description} maxLength={255} rows={3} value={snapshotDescription()} onChange={(event) => setSnapshotDescription(event.target.value)} disabled={!actions().snapshots || busy() !== null} />
            <div class="table-actions"><Button data-kh-track="kvm_service_detail.create_snapshot" size="sm" disabled={!actions().snapshots || !snapshotName().trim() || busy() !== null} onClick={() => void createSnapshot()}>{busy() === "snapshot-create" ? kvm().creating : kvm().createSnapshot}</Button></div>
          </Layer>
        </Column>
      </Grid>

      <Layer withBackground class="dash-section">
        <div class="section-heading"><div><h2>{kvm().snapshotInventory}</h2><p>{kvm().snapshotInventoryHelp}</p></div></div>
        {snapshotsLoading() ? <SectionSkeleton table={{ columns: 4 }} /> : snapshots().length ? (
          <TableContainer>
            <Table size="sm" aria-label={tr("KVM snapshots")}>
              <TableHead><TableRow><TableHeader>{kvm().snapshot}</TableHeader><TableHeader>{kvm().created}</TableHeader><TableHeader>{kvm().autoDelete}</TableHeader><TableHeader>{kvm().actions}</TableHeader></TableRow></TableHead>
              <TableBody>
                {snapshots().map((snapshot) => (
                  <TableRow>
                    <TableCell>
                      {editingSnapshotId() === snapshot.snapshotId ? (
                        <>
                          <TextInput id={`snapshot-edit-name-${snapshot.snapshotId}`} labelText={kvm().snapshotName} maxLength={30} value={editingSnapshotName()} onChange={(event) => setEditingSnapshotName(event.target.value)} />
                          <TextArea id={`snapshot-edit-description-${snapshot.snapshotId}`} labelText={kvm().description} maxLength={255} rows={2} value={editingSnapshotDescription()} onChange={(event) => setEditingSnapshotDescription(event.target.value)} />
                        </>
                      ) : (
                        <><strong>{snapshot.name || snapshot.snapshotId}</strong>{snapshot.description ? <span class="table-secondary">{snapshot.description}</span> : null}</>
                      )}
                    </TableCell>
                    <TableCell>{date(snapshot.createdDate)}</TableCell>
                    <TableCell>{date(snapshot.autoDeleteDate)}</TableCell>
                    <TableCell>
                      {editingSnapshotId() === snapshot.snapshotId ? (
                        <div class="table-actions"><Button data-kh-track="kvm_service_detail.update" kind="ghost" size="sm" disabled={busy() !== null || !editingSnapshotName().trim()} onClick={() => void updateSnapshot()}>{kvm().update}</Button><Button data-kh-track="kvm_service_detail.cancel" kind="ghost" size="sm" disabled={busy() !== null} onClick={() => setEditingSnapshotId(null)}>{kvm().cancel}</Button></div>
                      ) : (
                        <div class="table-actions">
                          <Button data-kh-track="kvm_service_detail.edit" kind="ghost" size="sm" disabled={busy() !== null} onClick={() => beginEditSnapshot(snapshot)}>{kvm().edit}</Button>
                          <Button data-kh-track="kvm_service_detail.rollback" kind="ghost" size="sm" disabled={busy() !== null} onClick={() => setConfirmation({ kind: "rollback", snapshot })}>{kvm().rollback}</Button>
                          <Button data-kh-track="kvm_service_detail.delete" kind="danger--ghost" size="sm" disabled={busy() !== null} onClick={() => setConfirmation({ kind: "delete", snapshot })}>{kvm().delete}</Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : <InlineNotification kind="info" lowContrast hideCloseButton title={kvm().noSnapshots} subtitle={kvm().noSnapshotsBody} />}
      </Layer>
      <Layer withBackground class="dash-section">
        <div class="section-heading"><div><h2>{tr("Server history")}</h2><p>{tr("Actions run on this server, by you or by automatic billing.")}</p></div></div>
        {jobs() && jobs()!.length ? (
          <TableContainer>
            <Table size="sm" aria-label={tr("Server history")}>
              <TableHead><TableRow><TableHeader>{tr("Action")}</TableHeader><TableHeader>{tr("Requested by")}</TableHeader><TableHeader>{tr("Result")}</TableHeader><TableHeader>{kvm().created}</TableHeader></TableRow></TableHead>
              <TableBody>
                {jobs()!.map((job) => (
                  <TableRow>
                    <TableCell>{job.action}</TableCell>
                    <TableCell>{job.source === "user" ? tr("You") : tr("Automatic billing")}</TableCell>
                    <TableCell><Tag class="kh-dot" size="sm" type={job.failed ? "red" : statusType(job.status)}>{job.failed ? tr("Failed") : job.status}</Tag></TableCell>
                    <TableCell>{date(job.createdAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : jobs() ? <InlineNotification kind="info" lowContrast hideCloseButton title={tr("No actions yet")} subtitle={tr("Start, stop and reset actions appear here.")} /> : <InlineLoading description={__dashCopy().copy.loading} />}
      </Layer>
      <ComposedModal data-kh-track="kvm_service_detail.confirm_title" open={confirmation() !== null} onClose={() => busy() === null && setConfirmation(null)} size="sm">
        <ModalHeader title={kvm().confirmTitle} closeModal={() => busy() === null && setConfirmation(null)} />
        <ModalBody>
          <p class="body-copy">
            {confirmation()?.kind === "cancel"
              ? kvm().confirmCancel
              : confirmation()?.kind === "delete"
                ? kvm().confirmDelete.replace("{{name}}", (confirmation() as { snapshot: { name: string } }).snapshot.name)
                : confirmation()?.kind === "rollback"
                  ? kvm().confirmRollback.replace("{{name}}", (confirmation() as { snapshot: { name: string } }).snapshot.name)
                  : ""}
          </p>
        </ModalBody>
        <ModalFooter>
          <Button data-kh-track="kvm_service_detail.cancel_2" kind="secondary" disabled={busy() !== null} onClick={() => setConfirmation(null)}>{kvm().cancel}</Button>
          <Button data-kh-track="kvm_service_detail.confirm" kind="danger" disabled={busy() !== null} onClick={() => void confirmPendingAction()}>{kvm().confirm}</Button>
        </ModalFooter>
      </ComposedModal>
    </div>
  ))}</>;
}
