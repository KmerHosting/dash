import { lxcUrl } from "@/lib/app-urls";
import { currentSupabaseAccessToken } from "@/lib/supabase-browser";
import { reportFailure } from "@/lib/dash-auth-api";
import { retryOnce } from "@/lib/retry-once";

// Instant Deploy API, served by the LXC portal under /api/instant/* with the Supabase JWT.
// Contract: /root/instant-deploy/SPEC.md (shared with the backend).

export type InstantStatus = "queued" | "building" | "live" | "failed" | "suspended" | "deleting";
export type InstantEngine = "postgres" | "mysql" | "mongodb" | "redis";

/** `projects` and `projectLimit`: the places an account has for its deployments. */
export type InstantQuota = { usedBytes: number; limitBytes: number; plan: string; projects?: number; projectLimit?: number };

export type InstantDeployment = {
  id: string;
  trigger?: string;
  status: string;
  errorCode?: string | null;
  errorMessage?: string | null;
  fixHint?: string | null;
  detected?: { framework?: string; runtime?: string; databases?: InstantEngine[] } | null;
  startedAt?: string | null;
  finishedAt?: string | null;
};

export type InstantDatabase = { id: string; engine: InstantEngine; sizeBytes?: number; envKeys?: string[]; status: string };

/** The domain a project waits for, or the last one it asked for (server/src/instant/domains.rs in lxc-hosting). */
export type InstantDomainSetup = {
  domain: string;
  status: "remove" | "waiting" | "issuing" | "active" | "expired" | "conflict" | "failed" | "released";
  reason?: string | null;
  /** Where the domain points now, when it is not our server. */
  found: string[];
  /** The value of the A record. */
  ipv4: string;
  checkedAt?: string | null;
  expiresAt?: string | null;
};

export type InstantDomainTarget = { hostId: string; ipv4: string };

export type InstantProject = {
  id: string;
  name: string;
  /** null until the domain is verified. */
  domain: string | null;
  /** A free address from before own domains were required. */
  freeAddress?: boolean;
  domainSetup?: InstantDomainSetup | null;
  sourceType: "zip" | "git";
  gitUrl?: string | null;
  gitBranch?: string | null;
  hasToken?: boolean;
  rootDir?: string | null;
  framework?: string | null;
  runtime?: string | null;
  buildCmd?: string | null;
  startCmd?: string | null;
  env?: Record<string, string> | null;
  status: InstantStatus;
  statusReason?: string | null;
  errorCode?: string | null;
  diskBytes?: number;
  createdAt?: string;
  updatedAt?: string;
};

export type InstantProjectDetail = { project: InstantProject; deployments: InstantDeployment[]; databases: InstantDatabase[]; suggestedDatabases?: InstantEngine[] };

export class InstantApiError extends Error {
  constructor(public code: string, message: string, public hint?: string, public status = 0) { super(message); }
}

const base = () => `${lxcUrl.replace(/\/$/, "")}/api/instant`;

async function headers(extra?: Record<string, string>) {
  const token = await currentSupabaseAccessToken();
  if (!token) throw new InstantApiError("UNAUTHENTICATED", "Your session has expired. Sign in again.");
  return { Authorization: `Bearer ${token}`, ...extra };
}

function toError(status: number, body: unknown): InstantApiError {
  const error = (body as { error?: { code?: string; message?: string; hint?: string } } | null)?.error;
  if (error?.message) return new InstantApiError(error.code || "ERROR", error.message, error.hint, status);
  if (status === 404 || status === 502 || status === 503) return new InstantApiError("UNAVAILABLE", "Instant deploy is not available right now.", "Try again in a few minutes.", status);
  return new InstantApiError("ERROR", `Request failed (${status}).`, undefined, status);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    const json = typeof init.body === "string" ? { "Content-Type": "application/json" } : undefined;
    const answer = await retryOnce(async () => fetch(`${base()}${path}`, { ...init, headers: await headers(json) }), {
      action: `instant${path.split("?")[0]}`,
      // Deploys, changes and deletions are never sent twice.
      repeat: !init.method || init.method === "GET" ? "read" : "never",
      reachable: async () => (await fetch(`${lxcUrl.replace(/\/$/, "")}/healthz`, { mode: "no-cors", cache: "no-store" })).status < 500,
      report: reportFailure,
    });
    if (!answer) throw new TypeError("No answer");
    response = answer;
  } catch (error) {
    if (error instanceof InstantApiError) throw error;
    throw new InstantApiError("NETWORK", "Instant deploy could not be reached.", "Check your connection and try again.");
  }
  const text = await response.text();
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!response.ok) throw toError(response.status, body);
  return body as T;
}

/** Multipart upload with progress (fetch has no upload progress). */
async function upload<T>(path: string, file: File, onProgress: (ratio: number) => void, fields: Record<string, string> = {}): Promise<T> {
  const auth = await headers();
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${base()}${path}`);
    xhr.setRequestHeader("Authorization", auth.Authorization);
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(event.loaded / event.total); };
    xhr.onerror = () => reject(new InstantApiError("NETWORK", "The upload was interrupted.", "Check your connection and try again."));
    xhr.onload = () => {
      let body: unknown = null;
      try { body = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch { body = null; }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T);
      else reject(toError(xhr.status, body));
    };
    const form = new FormData();
    // The server reads the fields first and stops there when one is missing.
    for (const [name, value] of Object.entries(fields)) form.append(name, value);
    form.append("file", file, file.name);
    xhr.send(form);
  });
}

type Created = { project: InstantProject; deployment?: InstantDeployment };

export const instantApi = {
  quota: () => request<InstantQuota>("/quota"),
  projects: async () => {
    const body = await request<InstantProject[] | { projects: InstantProject[] }>("/projects");
    return Array.isArray(body) ? body : body?.projects || [];
  },
  project: (id: string) => request<InstantProjectDetail>(`/projects/${encodeURIComponent(id)}`),
  /** The address new projects' A records point to. */
  domainTarget: () => request<InstantDomainTarget>("/domain-target"),
  /** Refuses a domain that cannot be used, before anything is uploaded. */
  checkDomain: (domain: string, hostId?: string) =>
    request<InstantDomainTarget & { domain: string }>("/domains/check", { method: "POST", body: JSON.stringify({ domain, hostId }) }),
  /** Another domain for a project; without one, looks at the current one again. */
  setDomain: (id: string, domain?: string) =>
    request<{ project: InstantProject }>(`/projects/${encodeURIComponent(id)}/domain`, { method: "POST", body: JSON.stringify({ domain }) }),
  createFromFile: (file: File, target: { domain: string; hostId: string }, onProgress: (ratio: number) => void) => upload<Created>("/projects", file, onProgress, target),
  createFromGit: (input: { domain: string; hostId?: string; gitUrl: string; branch?: string; token?: string; rootDir?: string; name?: string }) =>
    request<Created>("/projects", { method: "POST", body: JSON.stringify(input) }),
  update: (id: string, patch: { name?: string; env?: Record<string, string>; buildCmd?: string; startCmd?: string; rootDir?: string; branch?: string; token?: string }) =>
    request<InstantProject>(`/projects/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) }),
  redeploy: (id: string) => request<Created>(`/projects/${encodeURIComponent(id)}/redeploy`, { method: "POST" }),
  redeployFile: (id: string, file: File, onProgress: (ratio: number) => void) => upload<Created>(`/projects/${encodeURIComponent(id)}/redeploy`, file, onProgress),
  remove: (id: string) => request<unknown>(`/projects/${encodeURIComponent(id)}`, { method: "DELETE" }),
  logs: async (deploymentId: string) => {
    const response = await fetch(`${base()}/deployments/${encodeURIComponent(deploymentId)}/logs`, { headers: await headers() });
    if (!response.ok) throw toError(response.status, null);
    return response.text();
  },
  addDatabase: (id: string, engine: InstantEngine) =>
    request<InstantDatabase>(`/projects/${encodeURIComponent(id)}/databases`, { method: "POST", body: JSON.stringify({ engine }) }),
  removeDatabase: (id: string, dbId: string) =>
    request<unknown>(`/projects/${encodeURIComponent(id)}/databases/${encodeURIComponent(dbId)}`, { method: "DELETE" }),
};

export const ARCHIVE_PATTERN = /\.(zip|tar|tar\.gz|tgz|tar\.xz|7z|rar)$/i;
export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;

export function formatBytes(bytes: number) {
  if (!bytes) return "0 MB";
  const gb = bytes / 1024 ** 3;
  return gb >= 1 ? `${gb.toFixed(2)} GB` : `${(bytes / 1024 ** 2).toFixed(0)} MB`;
}
