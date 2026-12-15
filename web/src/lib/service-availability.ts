import { PLATFORM_STATUS_URL } from "./platform-status";
import { services, type PortalItem } from "./portal-data";

// The catalog in portal-data.ts is the built-in fallback. The labels that change over time
// (KVM stock, roadmap products) come from the public dashboard-platform-status function; when
// it cannot be read, the built-in values stay.

type Row = { status?: unknown; description?: unknown; message?: unknown };
const STATUSES: PortalItem["status"][] = ["Available", "Out of stock", "Coming soon"];

export function applyServiceAvailability(rows: Record<string, Row> | null | undefined) {
  if (!rows) return false;
  let changed = false;
  for (const item of services) {
    const row = rows[item.id];
    if (!row) continue;
    const status = STATUSES.find((candidate) => candidate === row.status);
    if (!status) continue;
    const description = typeof row.description === "string" && row.description.trim() ? row.description.trim() : item.description;
    const preview = typeof row.message === "string" && row.message.trim() ? row.message.trim() : item.preview;
    if (item.status !== status || item.description !== description || item.preview !== preview) {
      item.status = status;
      item.description = description;
      item.preview = preview;
      changed = true;
    }
  }
  return changed;
}

let loaded: Promise<boolean> | null = null;

function load() {
  loaded ??= fetch(PLATFORM_STATUS_URL, { signal: AbortSignal.timeout(4000) })
    .then((response) => (response.ok ? response.json() : null))
    .then((payload: { services?: Record<string, Row> } | null) => applyServiceAvailability(payload?.services))
    .catch(() => false);
  return loaded;
}

/** Starts loading the live labels once. `services` is a store, so whatever reads them updates. */
export function loadServiceAvailability() {
  void load();
}
