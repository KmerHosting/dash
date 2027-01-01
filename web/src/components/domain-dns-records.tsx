import { createSignal, createMemo, createEffect, on, onCleanup } from "solid-js";
import { createToastWhen } from "@/lib/notifications";
import {
  Button,
  ComposedModal,
  InlineNotification,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
  TextInput,
} from "@/carbon";
import { DashAuthError, dashDomainProvider } from "@/lib/dash-auth-api";
import { currentDnsCopy } from "@/lib/dns-i18n";
import { SectionSkeleton } from "@/components/loading-skeletons";

type DnsRecord = Record<string, unknown> & {
  type?: string;
  name?: string;
  ttl?: number;
  group?: { type?: string };
};

type DraftType = "A" | "AAAA" | "CNAME" | "MX" | "TXT" | "ALIAS";
type Draft = { name: string; type: DraftType; value: string; priority: number; ttl: number };

const TTL_OPTIONS = [60, 300, 900, 1800, 3600];
const EDITABLE_TYPES = new Set<DraftType>(["A", "AAAA", "CNAME", "MX", "TXT", "ALIAS"]);
const META_FIELDS = new Set(["type", "name", "ttl", "group"]);

function errorMessage(error: unknown) {
  return error instanceof DashAuthError || error instanceof Error ? error.message : "Try again in a moment.";
}

function ttlLabel(value: number) {
  if (value < 60) return `${value} sec`;
  if (value < 3600) return `${Math.round(value / 60)} min`;
  return `${Math.round(value / 3600)} hr`;
}

function typeOf(record: DnsRecord) {
  return String(record.type || "").toUpperCase();
}

function sourceOf(record: DnsRecord) {
  return String(record.group?.type || "custom").toLowerCase();
}

function isCustom(record: DnsRecord) {
  return sourceOf(record) === "custom";
}

function recordValue(record: DnsRecord) {
  const type = typeOf(record);
  if ((type === "A" || type === "AAAA") && record.address != null) return String(record.address);
  if (type === "CNAME" && record.cname != null) return String(record.cname);
  if (type === "ALIAS" && record.aliasName != null) return String(record.aliasName);
  if (type === "TXT" && record.value != null) return String(record.value);
  if (type === "MX" && record.exchange != null) return `${Number(record.preference || 0)} ${String(record.exchange)}`;

  const values = Object.entries(record)
    .filter(([key, value]) => !META_FIELDS.has(key) && ["string", "number", "boolean"].includes(typeof value))
    .map(([key, value]) => `${key}=${String(value)}`);
  return values.length ? values.join(", ") : "—";
}

function normalizedValue(record: DnsRecord) {
  const type = typeOf(record);
  if (type === "MX") return String(record.exchange || "");
  return recordValue(record) === "—" ? "" : recordValue(record);
}

function priorityOf(record: DnsRecord) {
  return typeOf(record) === "MX" ? Number(record.preference || 0) : 10;
}

function payloadFor(type: string, name: string, ttl: number, value: string, priority = 10): DnsRecord {
  const base: DnsRecord = { type, name, ttl };
  if (type === "A" || type === "AAAA") return { ...base, address: value };
  if (type === "CNAME") return { ...base, cname: value };
  if (type === "ALIAS") return { ...base, aliasName: value };
  if (type === "TXT") return { ...base, value };
  if (type === "MX") return { ...base, exchange: value, preference: priority };
  return base;
}

function removableRecord(record: DnsRecord) {
  const type = typeOf(record);
  if (EDITABLE_TYPES.has(type as DraftType)) {
    const payload = payloadFor(type, String(record.name || "@"), Number(record.ttl || 1800), normalizedValue(record), priorityOf(record));
    delete payload.ttl;
    return payload;
  }

  const result: DnsRecord = { type, name: String(record.name || "@") };
  for (const [key, value] of Object.entries(record)) {
    if (!META_FIELDS.has(key) && ["string", "number", "boolean"].includes(typeof value)) result[key] = value;
  }
  return result;
}

function normalizeRecord(record: DnsRecord): DnsRecord {
  return {
    ...record,
    type: typeOf(record),
    name: String(record.name || "@"),
    ttl: Number(record.ttl || 1800),
  };
}

function valueLabel(type: DraftType) {
  if (type === "A") return "IPv4 address";
  if (type === "AAAA") return "IPv6 address";
  if (type === "CNAME") return "Target hostname";
  if (type === "ALIAS") return "Alias hostname";
  if (type === "MX") return "Mail server";
  return "Text value";
}

export function DomainDnsRecords(props: { domainId: string }) {
  const copy = currentDnsCopy;
  const [records, setRecords] = createSignal<DnsRecord[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [busy, setBusy] = createSignal<string | null>(null);
  const [error, setError] = createSignal<string | null>(null);
  createToastWhen(error, (value) => ({ kind: "error", title: copy().changeFailed, subtitle: value }), () => setError(null));
  const [success, setSuccess] = createSignal<string | null>(null);
  createToastWhen(success, (value) => ({ kind: "success", title: value }), () => setSuccess(null));
  const [editing, setEditing] = createSignal<number | null>(null);
  const [editName, setEditName] = createSignal("");
  const [editValue, setEditValue] = createSignal("");
  const [editPriority, setEditPriority] = createSignal(10);
  const [editTtl, setEditTtl] = createSignal(1800);
  const [adding, setAdding] = createSignal(false);
  const [deleteTarget, setDeleteTarget] = createSignal<{ index: number; record: DnsRecord } | null>(null);
  const [draft, setDraft] = createSignal<Draft>({ name: "@", type: "A", value: "", priority: 10, ttl: 1800 });

  const load = async () => {
    try {
      const all: DnsRecord[] = [];
      let skip = 0;
      let total = Number.POSITIVE_INFINITY;
      for (let page = 0; page < 50 && all.length < total; page += 1) {
        const result = await dashDomainProvider<{ records: DnsRecord[]; total: number }>("/dns/list", { domainId: props.domainId, take: 100, skip });
        const pageRecords = Array.isArray(result.records) ? result.records : [];
        total = Number.isFinite(Number(result.total)) ? Number(result.total) : pageRecords.length;
        all.push(...pageRecords);
        if (!pageRecords.length) break;
        skip += pageRecords.length;
      }
      setRecords(all.map(normalizeRecord));
      setError(null);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  };

  createEffect(on([() => load], () => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    onCleanup(() => window.clearTimeout(timer));
  }));

  const refresh = async () => {
    setLoading(true);
    await load();
  };

  const sorted = createMemo(() => [...records()].sort((a, b) => `${a.name}|${a.type}|${recordValue(a)}`.localeCompare(`${b.name}|${b.type}|${recordValue(b)}`)));

  const beginEdit = (index: number, record: DnsRecord) => {
    setEditing(index);
    setEditName(String(record.name || "@"));
    setEditValue(normalizedValue(record));
    setEditPriority(priorityOf(record));
    setEditTtl(Number(record.ttl || 1800));
    setError(null);
    setSuccess(null);
  };

  const saveEdit = async (index: number, record: DnsRecord) => {
    const type = typeOf(record);
    if (!EDITABLE_TYPES.has(type as DraftType)) {
      setError(`${type || "This"} record editing is not available in the simplified editor.`);
      return;
    }
    if (!editName().trim() || !editValue().trim()) return;
    setBusy(`edit-${index}`);
    setError(null);
    setSuccess(null);
    try {
      const next = payloadFor(type, editName().trim(), editTtl(), editValue().trim(), editPriority());
      const changedIdentity = editName().trim() !== String(record.name || "@") || editValue().trim() !== normalizedValue(record) || (type === "MX" && editPriority() !== priorityOf(record));
      if (changedIdentity) await dashDomainProvider("/dns/delete", { domainId: props.domainId, items: [removableRecord(record)] });
      await dashDomainProvider("/dns/save", { domainId: props.domainId, force: true, items: [next] });
      setEditing(null);
      setSuccess(copy().recordSaved);
      await load();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (index: number, record: DnsRecord) => {
    if (!isCustom(record)) return;
    setBusy(`delete-${index}`);
    setError(null);
    setSuccess(null);
    try {
      await dashDomainProvider("/dns/delete", { domainId: props.domainId, items: [removableRecord(record)] });
      setSuccess(copy().recordDeleted);
      await load();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(null);
    }
  };

  const requestRemove = (index: number, record: DnsRecord) => {
    if (isCustom(record)) setDeleteTarget({ index, record });
  };

  const confirmRemove = async () => {
    const target = deleteTarget();
    setDeleteTarget(null);
    if (target) await remove(target.index, target.record);
  };

  const add = async () => {
    if (!draft().name.trim() || !draft().value.trim()) return;
    setBusy("add");
    setError(null);
    setSuccess(null);
    try {
      await dashDomainProvider("/dns/save", {
        domainId: props.domainId,
        force: true,
        items: [payloadFor(draft().type, draft().name.trim(), draft().ttl, draft().value.trim(), draft().priority)],
      });
      setDraft({ name: "@", type: "A", value: "", priority: 10, ttl: 1800 });
      setAdding(false);
      setSuccess(copy().recordAdded);
      await load();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div class="section-heading">
        <div><h2>{copy().records}</h2><p>{copy().recordsIntro}</p></div>
        <div class="table-actions">
          <Button data-kh-track="domain_dns_records.refresh" kind="ghost" size="sm" disabled={loading() || busy() !== null} onClick={() => void refresh()}>{copy().refresh}</Button>
          <Button data-kh-track="domain_dns_records.cancel" size="sm" disabled={busy() !== null} onClick={() => setAdding((value) => !value)}>{adding() ? copy().cancel : copy().addRecord}</Button>
        </div>
      </div>


      {adding() ? (
        <div class="domain-dns-editor__add">
          <TextInput id={`dns-new-host-${props.domainId}`} labelText={copy().host} value={draft().name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} />
          <Select data-kh-track="domain_dns_records.type" id={`dns-new-type-${props.domainId}`} labelText={copy().type} value={draft().type} onChange={(event) => setDraft((current) => ({ ...current, type: event.target.value as DraftType, value: "", priority: 10 }))}>
            <SelectItem value="A" text="A" />
            <SelectItem value="AAAA" text="AAAA" />
            <SelectItem value="CNAME" text="CNAME" />
            <SelectItem value="MX" text="MX" />
            <SelectItem value="TXT" text="TXT" />
            <SelectItem value="ALIAS" text="ALIAS" />
          </Select>
          <TextInput id={`dns-new-value-${props.domainId}`} labelText={copy().value} value={draft().value} onChange={(event) => setDraft((current) => ({ ...current, value: event.target.value }))} />
          {draft().type === "MX" ? <TextInput id={`dns-new-priority-${props.domainId}`} type="number" min={0} max={65535} labelText={copy().priority} value={String(draft().priority)} onChange={(event) => setDraft((current) => ({ ...current, priority: Number(event.target.value) }))} /> : null}
          <Select data-kh-track="domain_dns_records.ttl" id={`dns-new-ttl-${props.domainId}`} labelText={copy().ttl} value={String(draft().ttl)} onChange={(event) => setDraft((current) => ({ ...current, ttl: Number(event.target.value) }))}>
            {TTL_OPTIONS.map((ttl) => <SelectItem value={String(ttl)} text={ttlLabel(ttl)} />)}
          </Select>
          <div class="table-actions"><Button data-kh-track="domain_dns_records.add_record" size="sm" disabled={busy() !== null || !draft().name.trim() || !draft().value.trim()} onClick={() => void add()}>{busy() === "add" ? copy().loading : copy().addRecord}</Button></div>
        </div>
      ) : null}

      {loading() ? <SectionSkeleton table={{ columns: 5, rows: 5 }} /> : (
        <TableContainer>
          <Table size="sm" aria-label={copy().records}>
            <TableHead><TableRow><TableHeader>{copy().host}</TableHeader><TableHeader>{copy().type}</TableHeader><TableHeader>{copy().value}</TableHeader><TableHeader>{copy().ttl}</TableHeader><TableHeader>{copy().source}</TableHeader><TableHeader>{copy().actions}</TableHeader></TableRow></TableHead>
            <TableBody>
              {sorted().map((record, index) => {
                const type = typeOf(record);
                const isEditing = editing() === index;
                const editable = isCustom(record) && EDITABLE_TYPES.has(type as DraftType);
                return (
                  <TableRow>
                    <TableCell>{isEditing ? <TextInput id={`dns-host-${props.domainId}-${index}`} hideLabel labelText={copy().host} value={editName()} onChange={(event) => setEditName(event.target.value)} /> : String(record.name || "@")}</TableCell>
                    <TableCell>{type || "—"}</TableCell>
                    <TableCell>{isEditing ? <div><TextInput id={`dns-value-${props.domainId}-${index}`} hideLabel labelText={copy().value} value={editValue()} onChange={(event) => setEditValue(event.target.value)} />{type === "MX" ? <TextInput id={`dns-priority-${props.domainId}-${index}`} type="number" min={0} max={65535} labelText={copy().priority} value={String(editPriority())} onChange={(event) => setEditPriority(Number(event.target.value))} /> : null}</div> : recordValue(record)}</TableCell>
                    <TableCell>{isEditing ? <Select data-kh-track="domain_dns_records.ttl_2" id={`dns-ttl-${props.domainId}-${index}`} hideLabel labelText={copy().ttl} value={String(editTtl())} onChange={(event) => setEditTtl(Number(event.target.value))}>{TTL_OPTIONS.map((ttl) => <SelectItem value={String(ttl)} text={ttlLabel(ttl)} />)}</Select> : ttlLabel(Number(record.ttl || 1800))}</TableCell>
                    <TableCell>{isCustom(record) ? copy().custom : copy().managed}</TableCell>
                    <TableCell>{isEditing ? <div class="table-actions"><Button data-kh-track="domain_dns_records.save" kind="ghost" size="sm" disabled={busy() !== null} onClick={() => void saveEdit(index, record)}>{copy().save}</Button><Button data-kh-track="domain_dns_records.cancel_2" kind="ghost" size="sm" disabled={busy() !== null} onClick={() => setEditing(null)}>{copy().cancel}</Button></div> : <div class="table-actions"><Button data-kh-track="domain_dns_records.edit" kind="ghost" size="sm" disabled={busy() !== null || !editable} onClick={() => beginEdit(index, record)}>{copy().edit}</Button><Button data-kh-track="domain_dns_records.delete_label" kind="danger--ghost" size="sm" disabled={busy() !== null || !isCustom(record)} onClick={() => requestRemove(index, record)}>{copy().deleteLabel}</Button></div>}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {!loading() && !records().length ? <InlineNotification kind="info" lowContrast hideCloseButton title={copy().noRecords} subtitle={copy().noRecordsIntro} /> : null}
      <ComposedModal data-kh-track="domain_dns_records.confirm_title" open={deleteTarget() !== null} onClose={() => busy() === null && setDeleteTarget(null)} size="sm">
        <ModalHeader title={copy().confirmTitle} closeModal={() => busy() === null && setDeleteTarget(null)} />
        <ModalBody>
          <p class="body-copy">
            {deleteTarget() ? copy().confirmDelete
              .replace("{{type}}", typeOf(deleteTarget()!.record) || "DNS")
              .replace("{{name}}", String(deleteTarget()!.record.name || "@")) : ""}
          </p>
        </ModalBody>
        <ModalFooter>
          <Button data-kh-track="domain_dns_records.cancel_3" kind="secondary" disabled={busy() !== null} onClick={() => setDeleteTarget(null)}>{copy().cancel}</Button>
          <Button data-kh-track="domain_dns_records.delete_label_2" kind="danger" disabled={busy() !== null} onClick={() => void confirmRemove()}>{copy().deleteLabel}</Button>
        </ModalFooter>
      </ComposedModal>
    </div>
  );
}
