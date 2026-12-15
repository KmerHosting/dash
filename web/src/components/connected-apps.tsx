import { createSignal, createEffect, on } from "solid-js";
import { Button, InlineNotification, Modal, Tag, Tile } from "@/carbon";
import { Renew } from "@/carbon/icons";
import { dashAuth } from "@/lib/dash-auth-api";
import { createToastWhen } from "@/lib/notifications";
import { tr } from "@/lib/ui-i18n";
import { SectionSkeleton } from "@/components/loading-skeletons";

// "Connected apps" (security area): AI assistants and tools the customer authorised through
// the KmerHosting MCP/OAuth flow. One row per app; disconnecting revokes every token of that app.

type Connection = {
  clientId: string;
  clientName: string;
  scopes: string[];
  dangerousScopes: string[];
  connectedAt: string;
  lastUsedAt: string | null;
};

export function ConnectedApps(props: { active: boolean }) {
  
  const [connections, setConnections] = createSignal<Connection[]>([]);
  const [loaded, setLoaded] = createSignal(false);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");
  const [removing, setRemoving] = createSignal<Connection | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [success, setSuccess] = createSignal<string | null>(null);
  createToastWhen(success, (value) => ({ kind: "success", title: value }), () => setSuccess(null));

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await dashAuth<{ connections: Connection[] }>("/oauth/me/connections", {});
      setConnections(result.connections || []);
      setLoaded(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : tr("Try again in a moment."));
    } finally {
      setLoading(false);
    }
  };

  createEffect(on([() => props.active, loaded, () => load], () => {
    if (props.active && !loaded()) queueMicrotask(() => void load());
  }));

  const disconnect = async () => {
    if (!removing()) return;
    setBusy(true);
    try {
      await dashAuth("/oauth/me/revoke", { clientId: removing()!.clientId });
      setSuccess(tr("{name} was disconnected", { name: removing()!.clientName }));
      setRemoving(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : tr("Try again in a moment."));
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Tile class="account-sessions-card connected-apps-card">
      <div class="account-sessions-card__heading">
        <div>
          <h4>{tr("Connected apps")}</h4>
          <p>{tr("AI assistants and tools you allowed to use your KmerHosting account. Disconnect any app you no longer use or do not recognize.")}</p>
        </div>
        <div class="account-sessions-card__heading-actions">
          <Button kind="ghost" size="sm" renderIcon={Renew} disabled={loading()} onClick={() => void load()}>{tr("Refresh")}</Button>
        </div>
      </div>
      {loading() && !loaded() ? <SectionSkeleton table={{ columns: 4 }} /> : null}
      {error() ? <InlineNotification kind="error" lowContrast hideCloseButton title={tr("Unable to load connected apps")} subtitle={error()} /> : null}
      {loaded() && !connections().length ? <p class="table-secondary">{tr("No app is connected to your account.")}</p> : null}
      <div class="account-session-list">
        {connections().map((item) => (
          <div class="account-session">
            <div class="account-session__head">
              <div>
                <div class="account-session__title">
                  <strong>{item.clientName}</strong>
                  {item.dangerousScopes.length ? <Tag size="sm" type="red">{tr("Can change services")}</Tag> : <Tag size="sm" type="gray">{tr("Read access")}</Tag>}
                </div>
                <span>{[
                  tr("Connected {date}", { date: new Date(item.connectedAt).toLocaleDateString() }),
                  item.lastUsedAt ? tr("Last used {date}", { date: new Date(item.lastUsedAt).toLocaleString() }) : tr("Never used"),
                ].join(" · ")}</span>
                {item.scopes.length ? <p class="table-secondary">{item.scopes.join(", ")}</p> : null}
              </div>
              <Button kind="danger--tertiary" size="sm" onClick={() => setRemoving(item)}>{tr("Disconnect")}</Button>
            </div>
          </div>
        ))}
      </div>
      <Modal
        open={Boolean(removing())}
        danger
        modalHeading={tr("Disconnect this app?")}
        primaryButtonText={tr("Disconnect")}
        secondaryButtonText={tr("Cancel")}
        primaryButtonDisabled={busy()}
        onRequestClose={() => setRemoving(null)}
        onRequestSubmit={() => void disconnect()}
        size="sm"
      >
        <p>{tr("{name} will lose access to your account immediately. You can connect it again later from the app.", { name: removing()?.clientName || "" })}</p>
      </Modal>
    </Tile>
  );
}
