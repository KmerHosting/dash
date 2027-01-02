import { For, Show, createSignal, onCleanup, onMount } from "solid-js";
import { Button, InlineNotification, PasswordInput, ProgressBar, Tag, TextInput, Tile, Toggle } from "@/carbon";
import { Add, ChevronLeft, DataBase, Launch, Renew, Settings, TrashCan, Upload } from "@/carbon/icons";
import { WorkspaceSkeleton } from "@/components/loading-skeletons";
import { DomainField, ProjectDomain, WaitingDomainTag, domainFailure, domainPending, waitsForDomain } from "@/components/instant-domain";
import { useConfirm } from "@/lib/confirm";
import { tr } from "@/lib/ui-i18n";
import {
  ARCHIVE_PATTERN, MAX_UPLOAD_BYTES, InstantApiError, formatBytes, instantApi,
  type InstantDomainTarget, type InstantEngine, type InstantProject, type InstantProjectDetail, type InstantQuota,
} from "@/lib/instant-api";

// Instant deploy (free, Vercel-like): drop an archive or give a Git URL; we detect the framework,
// build, run and put it online on the customer's own domain (instant-domain.tsx). The API lives in the LXC portal (/api/instant/*).

type Failure = { message: string; hint?: string };
const asFailure = (error: unknown): Failure => error instanceof InstantApiError
  ? { message: tr(error.message), hint: error.hint ? tr(error.hint) : undefined }
  : { message: tr("Something went wrong. Try again in a moment.") };

const ENGINES: Array<{ id: InstantEngine; label: string }> = [
  { id: "postgres", label: "PostgreSQL" },
  { id: "mysql", label: "MySQL / MariaDB" },
  { id: "mongodb", label: "MongoDB" },
  { id: "redis", label: "Redis" },
];
const engineLabel = (engine: string) => ENGINES.find((item) => item.id === engine)?.label || engine;

const statusType = (status: string) => status === "live" ? "green" : status === "failed" || status === "suspended" ? "red" : status === "deleting" ? "gray" : "blue";
const statusLabel = (status: string) => ({
  queued: tr("Queued"), building: tr("Building"), live: tr("Live"), failed: tr("Failed"), suspended: tr("Suspended"), deleting: tr("Deleting"),
} as Record<string, string>)[status] || status;
export function InstantStatusDot(props: { status: string }) {
  return <Tag class="kh-dot" type={statusType(props.status)} size="sm">{statusLabel(props.status)}</Tag>;
}
function ProjectStatus(props: { project: InstantProject }) {
  return <Show when={waitsForDomain(props.project)} fallback={<InstantStatusDot status={props.project.status} />}><WaitingDomainTag /></Show>;
}
/** The link once the project has an address, the name alone while it waits for it. */
function ProjectAddress(props: { project: InstantProject; onClick?: (event: MouseEvent) => void }) {
  return (
    <Show when={props.project.domain} fallback={<span class="instant-muted">{props.project.domainSetup?.domain}</span>}>
      <a data-kh-notrack href={`https://${props.project.domain}`} target="_blank" rel="noopener noreferrer" onClick={(event) => props.onClick?.(event)}>{props.project.domain}</a>
    </Show>
  );
}
const busy = (status?: string) => status === "queued" || status === "building" || status === "deleting";

function when(value?: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

function readProjectParam() {
  return new URLSearchParams(window.location.search).get("project");
}
function writeProjectParam(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("project", id); else url.searchParams.delete("project");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

/** Drop zone used for new projects and for redeploying a zip project. */
function ArchiveDrop(props: { disabled?: boolean; compact?: boolean; onFile: (file: File) => void }) {
  const [over, setOver] = createSignal(false);
  const [error, setError] = createSignal("");
  let input: HTMLInputElement | undefined;
  const take = (file?: File | null) => {
    setError("");
    if (!file) return;
    if (!ARCHIVE_PATTERN.test(file.name)) return setError(tr("Use a .zip, .tar.gz, .tgz, .tar.xz, .7z or .rar archive."));
    if (file.size > MAX_UPLOAD_BYTES) return setError(tr("The archive is larger than 500 MB."));
    props.onFile(file);
  };
  return (
    <div>
      <button data-kh-notrack
        type="button"
        class={`instant-drop${over() ? " instant-drop--over" : ""}${props.compact ? " instant-drop--compact" : ""}`}
        disabled={props.disabled}
        onClick={() => input?.click()}
        onDragOver={(event) => { event.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => { event.preventDefault(); setOver(false); if (!props.disabled) take(event.dataTransfer?.files?.[0]); }}
      >
        <Upload size={32} />
        <strong>{tr("Drop your project archive here")}</strong>
        <span>{tr("or click to choose a file. ZIP, TAR.GZ, 7Z or RAR, up to 500 MB.")}</span>
      </button>
      <input data-kh-notrack ref={input} type="file" hidden accept=".zip,.tar,.gz,.tgz,.xz,.7z,.rar" onChange={(event) => { take(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
      <Show when={error()}><p class="instant-error-text">{error()}</p></Show>
    </div>
  );
}

function QuotaBar(props: { quota: InstantQuota }) {
  const ratio = () => props.quota.limitBytes ? Math.min(1, props.quota.usedBytes / props.quota.limitBytes) : 0;
  return (
    <ProgressBar
      label={tr("Storage used")}
      value={Math.round(ratio() * 100)}
      status={ratio() >= 1 ? "error" : "active"}
      helperText={tr("{used} of {limit}", { used: formatBytes(props.quota.usedBytes), limit: formatBytes(props.quota.limitBytes) })}
    />
  );
}

export function ProUpsell() {
  return (
    <Tile class="database-hosting__intro instant-upsell">
      <div>
        <h2>{tr("Pro — $5/month, 20 GB")}</h2>
        <p>{tr("Your free 1 GB is full. Delete a project or a database to free space, or move to Pro when it opens.")}</p>
      </div>
      <div class="database-hosting__actions"><Button data-kh-track="pro_upsell.coming_soon" size="md" disabled>{tr("Coming soon")}</Button></div>
    </Tile>
  );
}

export function InstantDeployView() {
  const [projectId, setProjectId] = createSignal<string | null>(readProjectParam());
  const open = (id: string | null) => { writeProjectParam(id); setProjectId(id); window.scrollTo({ top: 0 }); };
  return (
    <Show when={projectId()} keyed fallback={<InstantHome onOpen={open} />}>
      {(id) => <InstantProjectPage id={id} onBack={() => open(null)} />}
    </Show>
  );
}

function InstantHome(props: { onOpen: (id: string) => void }) {
  const [quota, setQuota] = createSignal<InstantQuota | null>(null);
  const [projects, setProjects] = createSignal<InstantProject[] | null>(null);
  const [loadError, setLoadError] = createSignal<Failure | null>(null);
  const [progress, setProgress] = createSignal<number | null>(null);
  const [failure, setFailure] = createSignal<Failure | null>(null);
  const [domain, setDomain] = createSignal("");
  const [domainError, setDomainError] = createSignal("");
  const [target, setTarget] = createSignal<InstantDomainTarget | null>(null);
  const [gitUrl, setGitUrl] = createSignal("");
  const [branch, setBranch] = createSignal("");
  const [rootDir, setRootDir] = createSignal("");
  const [isPrivate, setPrivate] = createSignal(false);
  const [token, setToken] = createSignal("");
  const [submitting, setSubmitting] = createSignal(false);

  const load = () => Promise.all([instantApi.quota(), instantApi.projects()])
    .then(([q, list]) => { setQuota(q); setProjects(list); setLoadError(null); })
    .catch((error) => setLoadError(asFailure(error)));
  onMount(() => {
    void load();
    instantApi.domainTarget().then(setTarget).catch(() => undefined);
    const timer = window.setInterval(() => { if (projects()?.some((item) => busy(item.status))) void load(); }, 5000);
    onCleanup(() => window.clearInterval(timer));
  });
  const full = () => Boolean(quota() && quota()!.usedBytes >= quota()!.limitBytes);
  const noPlace = () => Boolean(quota()?.projectLimit && (quota()!.projects ?? 0) >= quota()!.projectLimit!);

  let domainInput: HTMLInputElement | undefined;
  const refuseDomain = (message: string) => { setDomainError(message); setTimeout(() => domainInput?.focus()); };
  /** The domain goes first: a refusal comes before the upload, next to the field. */
  const checkedDomain = async () => {
    setFailure(null); setDomainError("");
    if (!domain().trim()) { refuseDomain(tr("Enter the domain of your project.")); return null; }
    const checked = await instantApi.checkDomain(domain().trim(), target()?.hostId);
    setTarget({ hostId: checked.hostId, ipv4: checked.ipv4 });
    return { domain: checked.domain, hostId: checked.hostId };
  };
  const refuse = (error: unknown) => { const refused = domainFailure(error); if (refused) refuseDomain(refused); else setFailure(asFailure(error)); };

  const uploadFile = async (file: File) => {
    setSubmitting(true);
    try {
      const checked = await checkedDomain();
      if (!checked) return;
      setProgress(0);
      const created = await instantApi.createFromFile(file, checked, setProgress);
      props.onOpen(created.project.id);
    } catch (error) { refuse(error); } finally { setProgress(null); setSubmitting(false); }
  };
  const deployGit = async (event: Event) => {
    event.preventDefault();
    if (!/^https?:\/\/\S+$/i.test(gitUrl().trim())) return setFailure({ message: tr("Enter the HTTPS URL of your Git repository.") });
    setSubmitting(true);
    try {
      const checked = await checkedDomain();
      if (!checked) return;
      const created = await instantApi.createFromGit({
        ...checked,
        gitUrl: gitUrl().trim(),
        branch: branch().trim() || undefined,
        rootDir: rootDir().trim() || undefined,
        token: isPrivate() && token().trim() ? token().trim() : undefined,
      });
      props.onOpen(created.project.id);
    } catch (error) { refuse(error); } finally { setSubmitting(false); }
  };

  return (
    <div class="database-hosting instant-deploy">
      <Show when={loadError()}>
        <InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load Instant deploy")} subtitle={loadError()!.hint ? `${loadError()!.message} ${loadError()!.hint}` : loadError()!.message} />
      </Show>
      <Show when={full()}><ProUpsell /></Show>
      <Show when={noPlace()}>
        <InlineNotification kind="warning" lowContrast hideCloseButton title={tr("You have reached the limit of 5 deployments. Delete one to deploy another project.")} />
      </Show>
      <Tile class="instant-panel">
        <h2>{tr("Deploy a project")}</h2>
        <p class="instant-muted">{tr("Drop your project and we detect the framework, build it and put it online on your domain, with HTTPS included. Node.js, Python, PHP, Go, Rust, Ruby, Java, .NET, Docker and static sites.")}</p>
        <DomainField id="instant-domain" ref={(el) => { domainInput = el; }} value={domain()} error={domainError()} ipv4={target()?.ipv4} disabled={submitting()} onInput={(value) => { setDomain(value); setDomainError(""); }} />
        <ArchiveDrop disabled={submitting() || full() || noPlace()} onFile={(file) => void uploadFile(file)} />
        <Show when={progress() !== null}>
          <ProgressBar label={tr("Uploading")} value={Math.round((progress() || 0) * 100)} helperText={`${Math.round((progress() || 0) * 100)}%`} />
        </Show>
        <Show when={failure()}>
          <InlineNotification kind="error" lowContrast title={failure()!.message} subtitle={failure()!.hint} onClose={() => { setFailure(null); }} />
        </Show>
      </Tile>

      <Tile class="instant-panel">
        <h3>{tr("Deploy from Git")}</h3>
        <form class="instant-form" onSubmit={(event) => void deployGit(event)}>
          <TextInput id="instant-git-url" labelText={tr("Repository URL")} placeholder="https://github.com/user/project" value={gitUrl()} onChange={(event) => setGitUrl(event.currentTarget.value)} />
          <div class="instant-form__row">
            <TextInput id="instant-git-branch" labelText={tr("Branch (optional)")} placeholder="main" value={branch()} onChange={(event) => setBranch(event.currentTarget.value)} />
            <TextInput id="instant-git-root" labelText={tr("Root folder (optional)")} placeholder="apps/web" value={rootDir()} onChange={(event) => setRootDir(event.currentTarget.value)} />
          </div>
          <Toggle data-kh-track="instant_home.private_repository" id="instant-git-private" labelText={tr("Private repository")} labelA={tr("Off")} labelB={tr("On")} toggled={isPrivate()} onToggle={setPrivate} />
          <Show when={isPrivate()}>
            <PasswordInput id="instant-git-token" labelText={tr("Personal access token")} value={token()} onChange={(event) => setToken(event.currentTarget.value)} autocomplete="off" />
            <TokenHelp />
          </Show>
          <div><Button data-kh-track="instant_home.deploy" type="submit" size="md" renderIcon={Launch} disabled={submitting() || full() || noPlace()}>{tr("Deploy")}</Button></div>
        </form>
      </Tile>

      <Show when={quota()}><Tile class="instant-panel"><QuotaBar quota={quota()!} /></Tile></Show>

      <section>
        <h3 class="database-hosting__title">{tr("My deployments")}</h3>
        <Show when={quota()?.projectLimit}>
          <p class="instant-muted">{tr("{used} of {limit}", { used: String(quota()!.projects ?? 0), limit: String(quota()!.projectLimit) })}</p>
        </Show>
        <Show when={projects()} fallback={<Show when={!loadError()}><WorkspaceSkeleton tabs={0} /></Show>}>
          <Show when={projects()!.length} fallback={<p class="instant-muted">{tr("No project yet. Drop an archive or give a Git URL to deploy your first one.")}</p>}>
            <div class="instant-list">
              <For each={projects()!}>{(item) => (
                <div data-kh-track="instant_home.framework" class="instant-row" role="button" tabIndex={0} onClick={() => props.onOpen(item.id)} onKeyDown={(event) => { if (event.key === "Enter") props.onOpen(item.id); }}>
                  <strong class="instant-row__name">{item.name}</strong>
                  <span class="instant-muted">{item.framework || tr("Detecting")}</span>
                  <ProjectStatus project={item} />
                  <ProjectAddress project={item} onClick={(event) => event.stopPropagation()} />
                  <span class="instant-muted">{when(item.updatedAt || item.createdAt)}</span>
                </div>
              )}</For>
            </div>
          </Show>
        </Show>
      </section>
    </div>
  );
}

function TokenHelp() {
  return (
    <ul class="instant-help">
      <li><strong>GitHub</strong> — {tr("Settings > Developer settings > Fine-grained tokens: choose only this repository, with read-only access to Contents.")}</li>
      <li><strong>GitLab</strong> — {tr("Project > Settings > Access tokens: role Reporter, scope read_repository.")}</li>
      <li><strong>Bitbucket</strong> — {tr("Repository settings > Access tokens: scope Repositories Read.")}</li>
      <li>{tr("The token is stored encrypted and is only used to fetch your code.")}</li>
    </ul>
  );
}

function InstantProjectPage(props: { id: string; onBack: () => void }) {
  const confirm = useConfirm();
  const [detail, setDetail] = createSignal<InstantProjectDetail | null>(null);
  const [loadError, setLoadError] = createSignal<Failure | null>(null);
  const [logs, setLogs] = createSignal("");
  const [action, setAction] = createSignal<Failure | null>(null);
  const [working, setWorking] = createSignal(false);
  const [progress, setProgress] = createSignal<number | null>(null);
  const [quota, setQuota] = createSignal<InstantQuota | null>(null);
  let logBox: HTMLPreElement | undefined;

  const project = () => detail()?.project;
  const latest = () => detail()?.deployments?.[0];
  const load = () => instantApi.project(props.id)
    .then((value) => { setDetail(value); setLoadError(null); })
    .catch((error) => setLoadError(asFailure(error)));
  const loadLogs = async () => {
    const deployment = latest();
    if (!deployment) return;
    try {
      const text = await instantApi.logs(deployment.id);
      const stick = logBox ? logBox.scrollTop + logBox.clientHeight >= logBox.scrollHeight - 24 : true;
      setLogs(text);
      if (stick && logBox) queueMicrotask(() => { logBox!.scrollTop = logBox!.scrollHeight; });
    } catch { /* logs are optional; keep the last copy */ }
  };
  onMount(() => {
    void load().then(loadLogs);
    instantApi.quota().then(setQuota).catch(() => undefined);
    let tick = 0;
    const timer = window.setInterval(() => {
      if (busy(project()?.status) || busy(latest()?.status)) void load().then(loadLogs);
      else if (domainPending(project()?.domainSetup) && (tick = (tick + 1) % 3) === 0) void load();
    }, 3000);
    onCleanup(() => window.clearInterval(timer));
  });

  const run = async (task: () => Promise<unknown>) => {
    setAction(null); setWorking(true);
    try { await task(); await load(); await loadLogs(); } catch (error) { setAction(asFailure(error)); } finally { setWorking(false); }
  };
  const redeployFile = (file: File) => run(async () => {
    setProgress(0);
    try { await instantApi.redeployFile(props.id, file, setProgress); } finally { setProgress(null); }
  });
  const remove = async () => {
    const ok = await confirm({
      title: tr("Delete this project?"),
      body: tr("The site, its files and its databases are deleted for good. This cannot be undone."),
      confirmLabel: tr("Delete project"),
      danger: true,
    });
    if (!ok) return;
    setWorking(true);
    try { await instantApi.remove(props.id); props.onBack(); } catch (error) { setAction(asFailure(error)); setWorking(false); }
  };

  return (
    <div class="database-hosting instant-deploy">
      <div><Button data-kh-track="instant_project_page.all_deployments" kind="ghost" size="sm" renderIcon={ChevronLeft} onClick={props.onBack}>{tr("All deployments")}</Button></div>
      <Show when={loadError()}>
        <InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load this project")} subtitle={loadError()!.hint ? `${loadError()!.message} ${loadError()!.hint}` : loadError()!.message} />
      </Show>
      <Show when={project()} fallback={<Show when={!loadError()}><WorkspaceSkeleton tabs={0} /></Show>}>
        <Tile class="database-hosting__intro">
          <div>
            <h2>{project()!.name}</h2>
            <p class="instant-meta">
              <ProjectStatus project={project()!} />
              <span>{project()!.framework || latest()?.detected?.framework || tr("Detecting")}</span>
              <ProjectAddress project={project()!} />
            </p>
          </div>
          <div class="database-hosting__actions">
            <Show when={project()!.sourceType === "git"}>
              <Button data-kh-track="instant_project_page.redeploy" size="md" renderIcon={Renew} disabled={working() || busy(project()!.status)} onClick={() => void run(() => instantApi.redeploy(props.id))}>{tr("Redeploy")}</Button>
            </Show>
            <Button data-kh-track="instant_project_page.delete_project" kind="danger--tertiary" size="md" renderIcon={TrashCan} disabled={working()} onClick={() => void remove()}>{tr("Delete project")}</Button>
          </div>
        </Tile>

        <Show when={quota() && quota()!.usedBytes >= quota()!.limitBytes}><ProUpsell /></Show>
        <Show when={action()}>
          <InlineNotification kind="error" lowContrast title={action()!.message} subtitle={action()!.hint} onClose={() => { setAction(null); }} />
        </Show>
        <Show when={project()!.status === "failed" || latest()?.status === "failed"}>
          <InlineNotification kind="error" lowContrast hideCloseButton
            title={latest()?.errorMessage || project()!.statusReason || tr("The deployment failed.")}
            subtitle={latest()?.fixHint ? `${tr("How to fix it:")} ${latest()!.fixHint}` : undefined} />
        </Show>
        <Show when={project()!.status === "suspended"}>
          <InlineNotification kind="warning" lowContrast hideCloseButton title={tr("This project is suspended.")} subtitle={project()!.statusReason || undefined} />
        </Show>

        <ProjectDomain project={project()!} disabled={working()} onDomain={async (domain) => { await instantApi.setDomain(props.id, domain); await load(); }} />

        <Show when={project()!.sourceType === "zip"}>
          <Tile class="instant-panel">
            <h3>{tr("Redeploy")}</h3>
            <p class="instant-muted">{tr("Drop a new archive to replace the code and deploy again.")}</p>
            <ArchiveDrop compact disabled={working() || busy(project()!.status)} onFile={(file) => void redeployFile(file)} />
            <Show when={progress() !== null}>
              <ProgressBar label={tr("Uploading")} value={Math.round((progress() || 0) * 100)} helperText={`${Math.round((progress() || 0) * 100)}%`} />
            </Show>
          </Tile>
        </Show>

        <Tile class="instant-panel">
          <h3>{tr("Build logs")}</h3>
          <p class="instant-muted">{latest() ? tr("Started {date}", { date: when(latest()!.startedAt) }) : tr("No deployment yet.")}</p>
          <pre class="instant-logs" ref={logBox}>{logs() || tr("Waiting for logs…")}</pre>
        </Tile>

        <ProjectSettings project={project()!} disabled={working()} onSave={(patch) => run(() => instantApi.update(props.id, patch))} />
        <ProjectDatabases detail={detail()!} disabled={working()}
          onAdd={(engine) => run(() => instantApi.addDatabase(props.id, engine))}
          onRemove={async (dbId) => {
            const ok = await confirm({ title: tr("Delete this database?"), body: tr("All its data is deleted for good."), confirmLabel: tr("Delete database"), danger: true });
            if (ok) await run(() => instantApi.removeDatabase(props.id, dbId));
          }} />
      </Show>
    </div>
  );
}

type EnvRow = { key: string; value: string; shown: boolean };

function ProjectSettings(props: { project: InstantProject; disabled: boolean; onSave: (patch: Parameters<typeof instantApi.update>[1]) => Promise<void> }) {
  const p = props.project;
  const [name, setName] = createSignal(p.name);
  const [buildCmd, setBuildCmd] = createSignal(p.buildCmd || "");
  const [startCmd, setStartCmd] = createSignal(p.startCmd || "");
  const [rootDir, setRootDir] = createSignal(p.rootDir || "");
  const [branch, setBranch] = createSignal(p.gitBranch || "");
  const [token, setToken] = createSignal("");
  const [env, setEnv] = createSignal<EnvRow[]>(Object.entries(p.env || {}).map(([key, value]) => ({ key, value, shown: false })));
  const setRow = (index: number, patch: Partial<EnvRow>) => setEnv(env().map((row, i) => i === index ? { ...row, ...patch } : row));

  const save = (event: Event) => {
    event.preventDefault();
    const values: Record<string, string> = {};
    for (const row of env()) if (row.key.trim()) values[row.key.trim()] = row.value;
    void props.onSave({
      name: name().trim() || undefined,
      env: values,
      buildCmd: buildCmd().trim(),
      startCmd: startCmd().trim(),
      rootDir: rootDir().trim(),
      ...(p.sourceType === "git" ? { branch: branch().trim(), ...(token().trim() ? { token: token().trim() } : {}) } : {}),
    });
  };

  return (
    <Tile class="instant-panel">
      <h3><Settings /> {tr("Settings")}</h3>
      <form class="instant-form" onSubmit={save}>
        <TextInput id="instant-name" labelText={tr("Project name")} value={name()} onChange={(event) => setName(event.currentTarget.value)} />
        <div class="instant-form__row">
          <TextInput id="instant-build" labelText={tr("Build command")} placeholder={tr("Detected automatically")} value={buildCmd()} onChange={(event) => setBuildCmd(event.currentTarget.value)} />
          <TextInput id="instant-start" labelText={tr("Start command")} placeholder={tr("Detected automatically")} value={startCmd()} onChange={(event) => setStartCmd(event.currentTarget.value)} />
        </div>
        <div class="instant-form__row">
          <TextInput id="instant-root" labelText={tr("Root folder")} placeholder="/" value={rootDir()} onChange={(event) => setRootDir(event.currentTarget.value)} />
          <Show when={p.sourceType === "git"}>
            <TextInput id="instant-branch" labelText={tr("Branch")} placeholder="main" value={branch()} onChange={(event) => setBranch(event.currentTarget.value)} />
          </Show>
        </div>
        <Show when={p.sourceType === "git"}>
          <PasswordInput id="instant-token" labelText={tr("Personal access token")} helperText={p.hasToken ? tr("A token is saved. Enter a new one to replace it.") : tr("Only for private repositories.")} value={token()} onChange={(event) => setToken(event.currentTarget.value)} autocomplete="off" />
        </Show>
        <fieldset class="instant-env">
          <legend>{tr("Environment variables")}</legend>
          <For each={env()}>{(row, index) => (
            <div class="instant-env__row">
              <TextInput id={`instant-env-k-${index()}`} hideLabel labelText={tr("Name")} placeholder="KEY" value={row.key} onChange={(event) => setRow(index(), { key: event.currentTarget.value })} />
              <PasswordInput id={`instant-env-v-${index()}`} hideLabel labelText={tr("Value")} placeholder={tr("Value")} value={row.value} onChange={(event) => setRow(index(), { value: event.currentTarget.value })} autocomplete="off" />
              <Button data-kh-notrack kind="ghost" size="md" hasIconOnly renderIcon={TrashCan} iconDescription={tr("Remove")} onClick={() => setEnv(env().filter((_, i) => i !== index()))} />
            </div>
          )}</For>
          <div><Button data-kh-notrack kind="ghost" size="sm" renderIcon={Add} onClick={() => setEnv([...env(), { key: "", value: "", shown: false }])}>{tr("Add variable")}</Button></div>
        </fieldset>
        <div><Button data-kh-notrack type="submit" size="md" disabled={props.disabled}>{tr("Save and redeploy")}</Button></div>
      </form>
    </Tile>
  );
}

function ProjectDatabases(props: { detail: InstantProjectDetail; disabled: boolean; onAdd: (engine: InstantEngine) => void; onRemove: (id: string) => void }) {
  const suggested = (): InstantEngine[] => {
    const have = new Set(props.detail.databases.map((db) => db.engine));
    const found = props.detail.suggestedDatabases || props.detail.deployments?.[0]?.detected?.databases || [];
    return found.filter((engine) => !have.has(engine));
  };
  return (
    <Tile class="instant-panel">
      <h3><DataBase /> {tr("Databases")}</h3>
      <Show when={suggested().length}>
        <InlineNotification kind="info" lowContrast hideCloseButton
          title={tr("Your project seems to use {list}.", { list: suggested().map(engineLabel).join(", ") })}
          subtitle={tr("Add it below and the connection variables are injected into your project.")} />
      </Show>
      <Show when={props.detail.databases.length} fallback={<p class="instant-muted">{tr("No database attached.")}</p>}>
        <div class="instant-list">
          <For each={props.detail.databases}>{(db) => (
            <div class="instant-row instant-row--static">
              <strong class="instant-row__name">{engineLabel(db.engine)}</strong>
              <InstantStatusDot status={db.status} />
              <code class="instant-muted">{(db.envKeys || []).join(", ") || "—"}</code>
              <span class="instant-muted">{db.sizeBytes ? formatBytes(db.sizeBytes) : ""}</span>
              <Button data-kh-track="project_databases.delete" kind="danger--ghost" size="sm" renderIcon={TrashCan} disabled={props.disabled} onClick={() => props.onRemove(db.id)}>{tr("Delete")}</Button>
            </div>
          )}</For>
        </div>
      </Show>
      <div class="database-hosting__actions">
        <For each={ENGINES}>{(engine) => (
          <Button data-kh-track="project_databases.on_add" kind={suggested().includes(engine.id) ? "primary" : "tertiary"} size="sm" renderIcon={Add} disabled={props.disabled} onClick={() => props.onAdd(engine.id)}>{engine.label}</Button>
        )}</For>
      </div>
    </Tile>
  );
}


